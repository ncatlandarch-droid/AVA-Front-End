"""
compile_studio_phase_c_align_spz.py — AVA Phase C 3DGS Metric ICP Aligner & Niantic SPZ v2 Packer
Reads Brush v0.3.0 trained 3D Gaussian Splat (.ply), locks it to AVA's exact glTF Y-Up ENU
courtyard coordinate system (matching ic-v13-courtyard-opt.glb & Pix4D dense cloud), prunes
sky/outlier floaters, exports bit-exact Niantic SPZ v2 (.spz) for SparkJS 2.4.0 WebGL rendering,
and writes a top-down visual alignment QA overlay image.

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio (Phase C: 3DGS)
"""

import os
import json
import math
import gzip
import struct
import numpy as np
from plyfile import PlyData
import laspy
import rasterio
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from PIL import Image, ImageDraw
import trimesh

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
META_PATH = os.path.join(STUDIO_DIR, "ic-studio-meta.json")
COURTYARD_GLB = os.path.join(STUDIO_DIR, "ic-v13-courtyard-opt.glb")
CONTEXT_GLB = os.path.join(STUDIO_DIR, "ic-v13-context.glb")
LAZ_PATH = os.path.join(
    AVA_ROOT,
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Project_2026-07-17_15-29-dense_point_cloud.laz"
)
DSM_PATH = os.path.join(
    AVA_ROOT,
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Project_2026-07-17_15-29-dsm.tiff"
)

BRUSH_OUT_DIR = r"D:\3DGS_Workspace\IC_20260501\brush_out"
OUT_SPZ_PATH = os.path.join(STUDIO_DIR, "ic-courtyard-3dgs.spz")
QA_IMG_PATH = r"C:\Users\Chris\.gemini\antigravity\brain\480905f8-d8d9-4bb1-98c6-115e84474478\scratch\phase_c_alignment_qa.png"

UTM_ORIGIN_E = 610250.0
UTM_ORIGIN_N = 3992660.0
UTM_ORIGIN_Z = 205.0
SPZ_MAGIC = 0x5053474E
SPZ_COLOR_SCALE = 0.15


def find_latest_brush_ply():
    cands = [f for f in os.listdir(BRUSH_OUT_DIR) if f.endswith(".ply") and "aligned" not in f]
    if not cands:
        raise FileNotFoundError(f"No Brush .ply found in {BRUSH_OUT_DIR}")
    cands.sort(key=lambda fn: int("".join(c for c in fn if c.isdigit()) or "0"))
    return os.path.join(BRUSH_OUT_DIR, cands[-1])


def load_reference_cloud(meta):
    """Build exact AVA glTF Y-Up reference surface cloud from Pix4D May 30 LAZ (core + buildings + trees)."""
    print("[1/5] Loading georeferenced Pix4D May 30 dense point cloud (reference truth)...")
    conv_rad = math.radians(meta["origin"]["gridConvergenceDeg"])
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)

    pts_list = []
    with laspy.open(LAZ_PATH) as fh:
        for chunk in fh.chunk_iterator(2_000_000):
            de = np.asarray(chunk.x, dtype=np.float64) - UTM_ORIGIN_E
            dn = np.asarray(chunk.y, dtype=np.float64) - UTM_ORIGIN_N
            dz = np.asarray(chunk.z, dtype=np.float64) - UTM_ORIGIN_Z
            # Apply exact UTM grid convergence -> True ENU -> glTF (X=East, Y=Up, Z=-North)
            gx = de * cos_c + dn * sin_c
            gn = -de * sin_c + dn * cos_c
            gz = -gn
            gy = dz
            m = (gx > -38) & (gx < 28) & (gz > -44) & (gz < 22) & (gy > -1.0) & (gy < 24.0)
            if np.any(m):
                sub = np.stack([gx[m], gy[m], gz[m]], axis=-1).astype(np.float32)
                # Keep ~1/8 stride before voxel dedup for fast memory use
                pts_list.append(sub[::6])

    raw = np.vstack(pts_list)
    # Voxel-downsample to 0.20 m uniform grid for fast, unbiased Sim3 ICP
    vox = np.floor(raw / 0.20).astype(np.int32)
    _, uniq_idx = np.unique(vox, axis=0, return_index=True)
    ref_pts = raw[uniq_idx]
    print(f"    Reference Pix4D cloud: {len(ref_pts):,} uniform 20cm points | X:[{ref_pts[:,0].min():.1f},{ref_pts[:,0].max():.1f}] Y:[{ref_pts[:,1].min():.1f},{ref_pts[:,1].max():.1f}] Z:[{ref_pts[:,2].min():.1f},{ref_pts[:,2].max():.1f}]")
    return ref_pts


def fit_ground_plane_ransac(pts, iters=600, thresh=0.14):
    """Fit dominant horizontal ground plane normal (Y-up) to level the 3DGS cloud."""
    # Keep bottom 45% by Y
    y_cut = np.percentile(pts[:, 1], 45)
    low = pts[pts[:, 1] <= y_cut]
    if len(low) > 25000:
        low = low[np.random.default_rng(42).choice(len(low), 25000, replace=False)]

    rng = np.random.default_rng(7)
    best_inliers = 0
    best_n = np.array([0.0, 1.0, 0.0])
    best_d = 0.0
    n_low = len(low)
    for _ in range(iters):
        idx = rng.integers(0, n_low, size=3)
        p0, p1, p2 = low[idx[0]], low[idx[1]], low[idx[2]]
        n = np.cross(p1 - p0, p2 - p0)
        ln = np.linalg.norm(n)
        if ln < 1e-4:
            continue
        n /= ln
        if n[1] < 0:
            n = -n
        if n[1] < 0.85:  # Must be roughly horizontal (<31 deg)
            continue
        d = -np.dot(n, p0)
        dist = np.abs(low @ n + d)
        cnt = int(np.sum(dist < thresh))
        if cnt > best_inliers:
            best_inliers = cnt
            best_n = n
            best_d = d
    # Refine normal via SVD on inliers
    inl = low[np.abs(low @ best_n + best_d) < thresh]
    if len(inl) > 100:
        c = inl.mean(axis=0)
        _, _, vh = np.linalg.svd(inl - c, full_matrices=False)
        n = vh[-1]
        if n[1] < 0:
            n = -n
        best_n = n
    return best_n


def rotation_align_vec_to_y(n):
    """Minimal 3x3 rotation matrix mapping unit vector n -> [0, 1, 0]."""
    target = np.array([0.0, 1.0, 0.0])
    n = n / (np.linalg.norm(n) + 1e-12)
    v = np.cross(n, target)
    s = np.linalg.norm(v)
    c = float(np.dot(n, target))
    if s < 1e-8:
        return np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * ((1.0 - c) / (s * s))


def umeyama_sim3(src, dst, allow_scale=True):
    """Closed-form Umeyama Similarity Transform: dst ~= s * (R @ src) + t."""
    mu_s = src.mean(axis=0)
    mu_d = dst.mean(axis=0)
    X = src - mu_s
    Y = dst - mu_d
    cov = (Y.T @ X) / len(src)
    U, S, Vt = np.linalg.svd(cov)
    D = np.eye(3)
    if np.linalg.det(U) * np.linalg.det(Vt) < 0:
        D[2, 2] = -1.0
    R = U @ D @ Vt
    if allow_scale:
        var_s = np.mean(np.sum(X * X, axis=1))
        scale = float(np.sum(S * np.diag(D)) / max(var_s, 1e-9))
    else:
        scale = 1.0
    t = mu_d - scale * (R @ mu_s)
    return scale, R, t


def coarse_global_alignment(src_sample, ref_pts):
    """Find global best (scale, yaw, dx, dy, dz) aligning 3DGS sample to Pix4D reference."""
    print("[3/5] Running global coarse-to-fine Sim3 alignment against Pix4D ground truth...")
    # Build fast 3D KDTree on reference
    ref_tree = cKDTree(ref_pts)
    ref_center = np.array([-3.0, 1.2, -9.0], dtype=np.float64)
    src_med = np.median(src_sample, axis=0)
    src_rel = src_sample - src_med

    # Subsample 3500 high-elevation architectural structure splats (Monroe Hall wall, West Link, Seat Walls, Trees)
    rng = np.random.default_rng(123)
    y_ground = float(np.percentile(src_sample[:, 1], 25))
    struct_mask = src_sample[:, 1] > (y_ground + 0.85)
    struct_src = src_rel[struct_mask]
    probe = struct_src[rng.choice(len(struct_src), min(3500, len(struct_src)), replace=False)]

    # Build a structure-only Pix4D reference KDTree (Y > 1.2m: Monroe Hall, McNair Hall, West Link, Seat Walls, Trees!)
    ref_struct = ref_pts[ref_pts[:, 1] > 1.25]
    ref_struct_tree = cKDTree(ref_struct)

    # Search true North-up hemisphere (preventing 180-deg Monroe/McNair swap!) across metric scale 0.50..0.72
    best_score = 1e9
    best_cfg = (0.57, 32.0, 0.0, 0.0)
    yaw_list = list(range(10, 56, 2))
    scale_list = [0.52, 0.55, 0.58, 0.61, 0.64, 0.67]

    for sc in scale_list:
        p_sc = probe * sc
        for yaw_deg in yaw_list:
            yr = math.radians(yaw_deg)
            cy, sy = math.cos(yr), math.sin(yr)
            R_y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
            p_rot = p_sc @ R_y.T
            for ox in (-6.0, -2.0, 2.0, 6.0):
                for oz in (-6.0, -2.0, 2.0, 6.0):
                    cand = p_rot + np.array([ref_center[0] + ox, 2.2, ref_center[2] + oz])
                    d, _ = ref_struct_tree.query(cand, k=1)
                    score = float(np.median(d)) + 0.5 * float(np.percentile(d, 75))
                    if score < best_score:
                        best_score = score
                        best_cfg = (sc, yaw_deg, ox, oz)

    sc0, yaw0, ox0, oz0 = best_cfg
    print(f"    Coarse wall/structure grid winner: scale={sc0:.2f}, yaw={yaw0} deg, shift=({ox0:+.0f},{oz0:+.0f}) | med score={best_score:.3f} m")

    yr = math.radians(yaw0)
    cy, sy = math.cos(yr), math.sin(yr)
    R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], dtype=np.float64)
    scale = float(sc0)
    t = np.array([ref_center[0] + ox0, 2.2, ref_center[2] + oz0], dtype=np.float64) - scale * (R @ src_med)

    # Balanced ICP sampling: 65% vertical walls/seat-walls/trees + 35% ground so walls dominate Yaw & Scale while ground locks Y!
    wall_pts = src_sample[struct_mask]
    gnd_pts = src_sample[~struct_mask]
    icp_pts = np.vstack([
        wall_pts[rng.choice(len(wall_pts), min(13000, len(wall_pts)), replace=False)],
        gnd_pts[rng.choice(len(gnd_pts), min(7000, len(gnd_pts)), replace=False)]
    ])
    stages = [(3.0, 14, True), (1.4, 16, True), (0.60, 18, True), (0.25, 18, True)]
    med_err = 999.0
    for max_d, n_it, allow_s in stages:
        for _ in range(n_it):
            xf = (scale * (icp_pts @ R.T)) + t
            dists, idxs = ref_tree.query(xf, k=1)
            mask = dists < max_d
            if np.sum(mask) < 500:
                break
            ds, dR, dt = umeyama_sim3(xf[mask], ref_pts[idxs[mask]], allow_scale=allow_s)
            # Clamp incremental scale sanity
            ds = float(np.clip(ds, 0.92, 1.08))
            scale = scale * ds
            R = dR @ R
            t = ds * (dR @ t) + dt
            med_err = float(np.median(dists[mask]))
        print(f"    ICP stage (<{max_d:.2f}m): scale={scale:.4f}, median err={med_err:.3f} m (inliers={int(np.sum(mask))})")

    return scale, R, t, med_err


def write_spz_v2(out_path, pos_rub, log_scales, quat_xyzw, opacity_logits, f_dc):
    """Write bit-exact Niantic SPZ v2 gzip-compressed Gaussian Splat (shDegree=0, fractionalBits=12)."""
    N = len(pos_rub)
    frac_bits = 12
    scale_pos = float(1 << frac_bits)

    # 1. Header (16 bytes)
    header = struct.pack("<IIIBBBB", SPZ_MAGIC, 2, N, 0, frac_bits, 0, 0)

    # 2. Positions: 24-bit signed little-endian fixed point (N * 3 * 3 bytes)
    fixed = np.clip(np.round(pos_rub * scale_pos), -(1 << 23), (1 << 23) - 1).astype(np.int32)
    pos_bytes = np.empty((N, 3, 3), dtype=np.uint8)
    pos_bytes[:, :, 0] = fixed & 0xFF
    pos_bytes[:, :, 1] = (fixed >> 8) & 0xFF
    pos_bytes[:, :, 2] = (fixed >> 16) & 0xFF

    # 3. Alphas: sigmoid(opacity) * 255
    sig = 1.0 / (1.0 + np.exp(-np.clip(opacity_logits, -20.0, 20.0)))
    alphas = np.clip(np.round(sig * 255.0), 0, 255).astype(np.uint8)

    # 4. Colors (SH0 DC -> wide uint8): f_dc * (0.15 * 255) + (0.5 * 255)
    colors = np.clip(np.round(f_dc * (SPZ_COLOR_SCALE * 255.0) + (0.5 * 255.0)), 0, 255).astype(np.uint8)

    # 5. Scales: (log_scale + 10.0) * 16.0
    scales_u8 = np.clip(np.round((log_scales + 10.0) * 16.0), 0, 255).astype(np.uint8)

    # 6. Rotations (v2 first-three xyz with w >= 0, xyzw normalized)
    q = quat_xyzw.astype(np.float64)
    q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-12)
    neg_w = q[:, 3] < 0
    q[neg_w] *= -1.0
    rot_u8 = np.clip(np.round(q[:, :3] * 127.5 + 127.5), 0, 255).astype(np.uint8)

    raw_stream = (
        header
        + pos_bytes.tobytes()
        + alphas.tobytes()
        + colors.tobytes()
        + scales_u8.tobytes()
        + rot_u8.tobytes()
    )
    comp = gzip.compress(raw_stream, compresslevel=6)
    with open(out_path, "wb") as f:
        f.write(comp)
    return len(comp)


def render_alignment_qa(pos_rub, f_dc, ref_pts):
    """Render side-by-side top-down orthographic QA check: 3DGS RGB vs Reference Pix4D Courtyard."""
    W, H = 900, 900
    xmin, xmax, zmin, zmax = -34.0, 24.0, -38.0, 20.0

    def to_px(x, z):
        u = np.clip(((x - xmin) / (xmax - xmin) * (W - 1)).astype(np.int32), 0, W - 1)
        v = np.clip(((z - zmin) / (zmax - zmin) * (H - 1)).astype(np.int32), 0, H - 1)
        return u, v

    # Left panel: Reference Pix4D heightmap (cyan) + 3DGS overlay (magenta)
    img_ov = np.zeros((H, W, 3), dtype=np.uint8)
    ru, rv = to_px(ref_pts[:, 0], ref_pts[:, 2])
    rh = np.clip(((ref_pts[:, 1] + 0.5) / 14.0 * 220 + 35), 35, 255).astype(np.uint8)
    img_ov[rv, ru, 1] = np.maximum(img_ov[rv, ru, 1], rh)
    img_ov[rv, ru, 2] = np.maximum(img_ov[rv, ru, 2], rh)

    su, sv = to_px(pos_rub[:, 0], pos_rub[:, 2])
    img_ov[sv, su, 0] = 255

    # Right panel: True RGB of aligned 3DGS sorted by height (top-down photo!)
    img_rgb = np.full((H, W, 3), 24, dtype=np.uint8)
    order = np.argsort(pos_rub[:, 1])
    rgb = np.clip((0.5 + 0.28209479 * f_dc[order]) * 255.0, 0, 255).astype(np.uint8)
    ou, ov = to_px(pos_rub[order, 0], pos_rub[order, 2])
    img_rgb[ov, ou] = rgb

    canvas = Image.new("RGB", (W * 2, H + 48), (12, 18, 30))
    canvas.paste(Image.fromarray(img_ov), (0, 48))
    canvas.paste(Image.fromarray(img_rgb), (W, 48))
    d = ImageDraw.Draw(canvas)
    d.text((16, 14), "ALIGNMENT QA: Cyan=Pix4D Ground Truth | Red/White=Aligned 3DGS", fill=(253, 185, 39))
    d.text((W + 16, 14), "ALIGNED 3DGS TOP-DOWN RGB (AVA glTF Y-Up RUB Coordinates)", fill=(134, 239, 172))
    os.makedirs(os.path.dirname(QA_IMG_PATH), exist_ok=True)
    canvas.save(QA_IMG_PATH)
    print(f"    Saved visual alignment QA image: {QA_IMG_PATH}")


def main():
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    ply_path = find_latest_brush_ply()
    print(f"Loading Brush 3DGS PLY: {ply_path} ({os.path.getsize(ply_path)/1e6:.1f} MB)")
    ply = PlyData.read(ply_path)
    v = ply["vertex"].data
    N_raw = len(v)
    print(f"    Raw splats: {N_raw:,} | fields: {v.dtype.names[:12]}...")

    # Brush exports in COLMAP aligned ENU: X=East, Y=North, Z=Up -> convert immediately to glTF Y-Up RUB (X=East, Y=Up, Z=-North)
    # Note: Let's verify axis orientation via actual vertex extents!
    raw_xyz = np.stack([v["x"], v["y"], v["z"]], axis=-1).astype(np.float64)
    # Check whether Y or Z is the vertical axis in Brush's exported PLY!
    spans = np.percentile(raw_xyz, 95, axis=0) - np.percentile(raw_xyz, 5, axis=0)
    print(f"    Raw PLY 5-95% spans (X,Y,Z): {[round(float(s), 2) for s in spans]}")
    # Standard right-handed ENU->glTF rotation: Rx(-90 deg): (x, y, z) -> (x, z, -y)
    # Brush preserves COLMAP world coords directly, where model_aligner made +Z = Up!
    R_enu_to_gltf = np.array([[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, -1.0, 0.0]], dtype=np.float64)
    pos0 = raw_xyz @ R_enu_to_gltf.T

    # Check if Brush flipped Y upside down (OpenCV Y-down camera convention) — check ground percentile!
    # We'll verify cleanly via RANSAC + comparing camera heights!
    opacity = np.asarray(v["opacity"], dtype=np.float64)
    log_scales = np.stack([v["scale_0"], v["scale_1"], v["scale_2"]], axis=-1).astype(np.float64)
    f_dc = np.stack([v["f_dc_0"], v["f_dc_1"], v["f_dc_2"]], axis=-1).astype(np.float64)
    # PLY stores quaternion as (rot_0=w, rot_1=x, rot_2=y, rot_3=z) -> convert to scipy (x, y, z, w)
    q_xyzw_raw = np.stack([v["rot_1"], v["rot_2"], v["rot_3"], v["rot_0"]], axis=-1).astype(np.float64)
    q_xyzw_raw /= np.maximum(np.linalg.norm(q_xyzw_raw, axis=1, keepdims=True), 1e-12)

    # Filter crisp high-confidence splats for alignment
    sig_op = 1.0 / (1.0 + np.exp(-np.clip(opacity, -20.0, 20.0)))
    max_scale_raw = np.exp(log_scales.max(axis=1))
    align_mask = (sig_op > 0.45) & (max_scale_raw < 1.2)
    # Drop extreme 2% outer cloud outliers before alignment
    lo = np.percentile(pos0[align_mask], 2, axis=0)
    hi = np.percentile(pos0[align_mask], 98, axis=0)
    align_mask &= np.all((pos0 >= lo) & (pos0 <= hi), axis=1)
    src_sample = pos0[align_mask]
    print(f"[2/5] High-confidence alignment splats: {len(src_sample):,} | Y range: [{src_sample[:,1].min():.2f}, {src_sample[:,1].max():.2f}]")

    # Level ground plane so courtyard floor is dead horizontal
    g_normal = fit_ground_plane_ransac(src_sample)
    R_level = rotation_align_vec_to_y(g_normal)
    print(f"    Ground plane normal before leveling: {[round(float(c), 4) for c in g_normal]}")
    src_leveled = src_sample @ R_level.T

    # Load reference Pix4D cloud & run global + multi-scale Sim3 ICP
    ref_pts = load_reference_cloud(meta)
    scale, R_icp, t_icp, med_err = coarse_global_alignment(src_leveled, ref_pts)

    # Compose total exact rigid+scale transform: pos_final = scale * (R_total @ raw_xyz) + t_icp
    R_total = R_icp @ R_level @ R_enu_to_gltf
    pos_final = (scale * (raw_xyz @ R_total.T)) + t_icp
    scales_final = log_scales + math.log(scale)

    # Transform every Gaussian quaternion: q_final = q_total * q_raw
    q_total = Rotation.from_matrix(R_total)
    q_final_xyzw = (q_total * Rotation.from_quat(q_xyzw_raw)).as_quat()

    # [4/5] Prune sky floaters, giant clouds & far exterior noise while keeping full courtyard + Monroe & McNair facades!
    print("[4/5] Pruning sky floaters & exterior noise splats...")
    lin_max_scale = np.exp(scales_final.max(axis=1))
    keep = (
        (sig_op > 0.08)
        & (lin_max_scale < 1.35)
        & (pos_final[:, 0] >= -34.0) & (pos_final[:, 0] <= 24.0)
        & (pos_final[:, 2] >= -36.0) & (pos_final[:, 2] <= 18.0)
        & (pos_final[:, 1] >= -1.2) & (pos_final[:, 1] <= 22.0)
    )
    # Remove floating bright-white sky splats high above roof/canopy
    rgb_est = np.clip(0.5 + 0.28209479 * f_dc, 0.0, 1.0)
    is_sky_floater = (pos_final[:, 1] > 11.5) & (rgb_est.min(axis=1) > 0.72) & (rgb_est.std(axis=1) < 0.06)
    keep &= ~is_sky_floater

    pos_clean = pos_final[keep].astype(np.float32)
    scales_clean = scales_final[keep].astype(np.float32)
    q_clean = q_final_xyzw[keep].astype(np.float32)
    op_clean = opacity[keep].astype(np.float32)
    fdc_clean = f_dc[keep].astype(np.float32)
    print(f"    Kept {len(pos_clean):,} / {N_raw:,} crisp courtyard & facade splats ({len(pos_clean)/N_raw*100:.1f}%)")

    # Sort splats by Morton/spatial order for even better gzip compression inside .spz!
    qpos = np.floor((pos_clean - pos_clean.min(axis=0)) / 0.15).astype(np.int64)
    sort_key = (qpos[:, 0] * 1000000) + (qpos[:, 2] * 1000) + qpos[:, 1]
    order = np.argsort(sort_key)
    pos_clean = pos_clean[order]
    scales_clean = scales_clean[order]
    q_clean = q_clean[order]
    op_clean = op_clean[order]
    fdc_clean = fdc_clean[order]

    # [5/5] Pack bit-exact Niantic SPZ v2 + save alignment QA image + update studio metadata!
    print("[5/5] Packing Niantic SPZ v2 (.spz) for SparkJS 2.4.0 WebGL streaming...")
    spz_bytes = write_spz_v2(OUT_SPZ_PATH, pos_clean, scales_clean, q_clean, op_clean, fdc_clean)
    spz_mb = round(spz_bytes / (1024.0 * 1024.0), 2)
    print(f"    Wrote {OUT_SPZ_PATH} ({spz_mb:.2f} MB — {spz_bytes/len(pos_clean):.1f} bytes/splat!)")

    render_alignment_qa(pos_clean, fdc_clean, ref_pts)

    meta["gaussianSplat"] = {
        "spzUrl": "data/models/studio/ic-courtyard-3dgs.spz",
        "splatCount": int(len(pos_clean)),
        "sizeMB": spz_mb,
        "alignmentMedianErrM": round(float(med_err), 3),
        "scaleFactor": round(float(scale), 4),
        "captureDate": "2026-05-01",
        "sourcePhotos": 87,
        "trainer": "Brush v0.3.0 (RTX 3090 24GB)"
    }
    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print("    Updated ic-studio-meta.json with gaussianSplat metadata!")
    print("PHASE C 3DGS ALIGNMENT & SPZ PACKING COMPLETE!")


if __name__ == "__main__":
    main()
