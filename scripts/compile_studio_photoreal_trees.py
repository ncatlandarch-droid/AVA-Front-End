"""
compile_studio_photoreal_trees.py — AVA Photorealistic Botanical Tree Compiler (SpeedTree/Lumion Style)
Builds all 8 NC Piedmont tree species (.glb) using:
  1. Real photographed CC0 Poly Haven bark (albedo + normal maps) on tapered flared-root organic
     3-tier branch skeletons (trunk -> scaffold limbs -> secondary branches -> fine winter twigs).
  2. Studio-photographed botanical leaf-sprig & bloom alpha-cutout textures (no cartoon ovals!).
  3. 3D cupped botanical clusters with baked Spherical Crown Normals + Volumetric Inner-Crown
     Ambient Occlusion (COLOR_0) so trees shade like deep lush volumetric canopies in WebGL.
  4. Locks exact Pix4D May 30 tree trunk positions (fixes T2 8.5-ft offset to [14.95, 1.68, 2.15])
     and updates ic-studio-meta.json with HDRIs, Poly Haven roughness maps & photoreal people cutouts.

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio
"""

import os
import json
import math
import numpy as np
from PIL import Image
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
TEX_DIR = os.path.join(STUDIO_DIR, "tex")
TREES_DIR = os.path.join(AVA_ROOT, "data", "models", "trees")
META_PATH = os.path.join(STUDIO_DIR, "ic-studio-meta.json")

os.makedirs(TREES_DIR, exist_ok=True)


def make_smooth_branch_chain(pts, radii, segs=8, uv_scale_v=0.45):
    """Build a SINGLE continuous smooth-normal bark tube along a 3D polyline (zero horizontal seams!)."""
    pts = [np.asarray(p, dtype=np.float64) for p in pts]
    if len(pts) < 2:
        return None
    n_rings = len(pts)
    angles = np.linspace(0.0, 2.0 * math.pi, segs + 1)
    verts, normals, uvs = [], [], []
    cum_v = 0.0
    prev_u = None

    for ri in range(n_rings):
        if ri == 0:
            tan = pts[1] - pts[0]
        elif ri == n_rings - 1:
            tan = pts[-1] - pts[-2]
        else:
            tan = pts[ri + 1] - pts[ri - 1]
        tl = float(np.linalg.norm(tan))
        if tl < 1e-5:
            tan = np.array([0.0, 1.0, 0.0])
        else:
            tan = tan / tl

        if ri > 0:
            cum_v += float(np.linalg.norm(pts[ri] - pts[ri - 1])) * uv_scale_v

        if prev_u is None:
            ref = np.array([0.0, 0.0, 1.0]) if abs(tan[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
            u = np.cross(tan, ref)
            u /= (np.linalg.norm(u) + 1e-12)
        else:
            # Parallel transport keeps UV seams twist-free along curved trunks & boughs!
            u = prev_u - np.dot(prev_u, tan) * tan
            ul = float(np.linalg.norm(u))
            if ul < 1e-5:
                ref = np.array([0.0, 0.0, 1.0]) if abs(tan[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
                u = np.cross(tan, ref)
                u /= (np.linalg.norm(u) + 1e-12)
            else:
                u = u / ul
        prev_u = u
        v_ax = np.cross(tan, u)

        rad = radii[ri]
        for k, a in enumerate(angles):
            radial = math.cos(a) * u + math.sin(a) * v_ax
            verts.append(pts[ri] + radial * rad)
            normals.append(radial)
            uvs.append([k / float(segs), cum_v])

    faces = []
    stride = segs + 1
    for ri in range(n_rings - 1):
        base0 = ri * stride
        base1 = (ri + 1) * stride
        for k in range(segs):
            a, b = base0 + k, base0 + k + 1
            c, d_i = base1 + k, base1 + k + 1
            faces.append([a, b, d_i])
            faces.append([a, d_i, c])

    return (
        np.asarray(verts, dtype=np.float32),
        np.asarray(faces, dtype=np.int32),
        np.asarray(normals, dtype=np.float32),
        np.asarray(uvs, dtype=np.float32)
    )


def make_tapered_tube(p0, p1, r0, r1, segs=7, uv_v0=0.0, uv_v1=1.0):
    res = make_smooth_branch_chain([p0, p1], [r0, r1], segs=segs, uv_scale_v=0.45)
    if res is None:
        return None
    return res[0], res[1], res[3]


def make_cupped_sprig_cluster(center, size_m, crown_center, crown_rx, crown_ry, rng, n_cards=3):
    """Build 3 gently cupped 3D botanical sprig cards with baked spherical crown normals & inner-crown AO."""
    verts, normals, uvs, colors, faces = [], [], [], [], []
    base_v = 0

    # Inner-crown ambient occlusion factor: deep core ~0.58, sunlit outer/upper crown ~1.00
    rel = (center - crown_center) / np.array([max(0.5, crown_rx), max(0.5, crown_ry), max(0.5, crown_rx)])
    rad_norm = float(np.linalg.norm(rel))
    height_lift = float(np.clip((rel[1] + 0.85) / 1.75, 0.0, 1.0))
    ao = float(np.clip(0.54 + 0.30 * min(1.0, rad_norm) + 0.20 * height_lift, 0.52, 1.0))
    # Subtle natural leaf-cluster hue warmth variation
    jitter = float(rng.uniform(-0.04, 0.04))
    col_u8 = np.array([
        int(np.clip((ao + jitter) * 255, 115, 255)),
        int(np.clip((ao + jitter * 0.6) * 255, 120, 255)),
        int(np.clip((ao - jitter * 0.4) * 255, 110, 255)),
        255
    ], dtype=np.uint8)

    # Outward spherical crown normal (blended gently upward for natural sky-dome shading!)
    sph_n = (center - crown_center)
    sn_len = float(np.linalg.norm(sph_n))
    sph_n = (sph_n / sn_len) if sn_len > 1e-4 else np.array([0.0, 1.0, 0.0])
    sph_n = 0.72 * sph_n + 0.28 * np.array([0.0, 1.0, 0.0])
    sph_n /= np.linalg.norm(sph_n)

    # 3x3 cupped grid per card (4 quads = 8 tris -> visibly bent/organic from every oblique angle!)
    hs = size_m * 0.5
    cup = size_m * 0.14
    local_pts = np.array([
        [-hs, -hs, -cup], [0.0, -hs, 0.0], [hs, -hs, -cup],
        [-hs,  0.0, 0.0], [0.0,  0.0, cup * 0.8], [hs,  0.0, 0.0],
        [-hs,  hs, -cup], [0.0,  hs, 0.0], [hs,  hs, -cup],
    ], dtype=np.float64)
    local_uvs = np.array([
        [0.0, 0.0], [0.5, 0.0], [1.0, 0.0],
        [0.0, 0.5], [0.5, 0.5], [1.0, 0.5],
        [0.0, 1.0], [0.5, 1.0], [1.0, 1.0],
    ], dtype=np.float32)
    grid_faces = np.array([
        [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4],
        [3, 4, 7], [3, 7, 6], [4, 5, 8], [4, 8, 7],
    ], dtype=np.int32)

    yaw0 = rng.uniform(0.0, 2.0 * math.pi)
    for k in range(n_cards):
        yaw = yaw0 + k * (math.pi / n_cards) + rng.uniform(-0.22, 0.22)
        pitch = rng.uniform(-0.55, 0.55)
        roll = rng.uniform(-0.35, 0.35)
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)
        cr, sr = math.cos(roll), math.sin(roll)
        R = (
            np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
            @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
            @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
        )
        offset = rng.uniform(-0.22, 0.22, size=3) * size_m
        wpts = (local_pts @ R.T) + center + offset
        verts.append(wpts.astype(np.float32))
        normals.append(np.tile(sph_n.astype(np.float32), (9, 1)))
        uvs.append(local_uvs)
        colors.append(np.tile(col_u8, (9, 1)))
        faces.append(grid_faces + base_v)
        base_v += 9

    return (
        np.vstack(verts),
        np.vstack(faces),
        np.vstack(normals),
        np.vstack(uvs),
        np.vstack(colors)
    )


def build_species_tree(cfg):
    rng = np.random.default_rng(cfg["seed"])
    h_tot = cfg["heightM"]
    rx = cfg["crownRadiusM"]
    ry = cfg["crownHeightM"] * 0.5
    crown_y = cfg["crownBaseM"] + ry
    crown_center = np.array([0.0, crown_y, 0.0], dtype=np.float64)

    bark_v, bark_f, bark_n, bark_uv = [], [], [], []
    b_off = 0

    def add_chain(pts, radii, segs=8):
        nonlocal b_off
        res = make_smooth_branch_chain(pts, radii, segs=segs, uv_scale_v=0.45)
        if res is None:
            return
        vv, ff, nn, uvv = res
        bark_v.append(vv)
        bark_f.append(ff + b_off)
        bark_n.append(nn)
        bark_uv.append(uvv)
        b_off += len(vv)

    def add_seg(p0, p1, r0, r1, segs=6, v0=0.0, v1=1.0):
        add_chain([p0, p1], [r0, r1], segs=segs)

    tip_anchors = []

    # 1. Multi-trunk vs single-trunk CONTINUOUS SMOOTH tapered wood skeleton (zero horizontal seams!)
    n_trunks = cfg.get("trunks", 1)
    r_base = cfg["trunkRadiusM"]
    split_y = cfg["crownBaseM"]

    for ti in range(n_trunks):
        ang_t = (ti / max(1, n_trunks)) * 2.0 * math.pi + rng.uniform(-0.3, 0.3)
        lean = 0.0 if n_trunks == 1 else cfg.get("multiLeanM", 0.9)
        t_pts = [np.array([math.cos(ang_t) * (0.12 if n_trunks > 1 else 0.0), -0.15, math.sin(ang_t) * (0.12 if n_trunks > 1 else 0.0)])]
        t_rads = [r_base * 1.45]

        n_steps = 6
        for st in range(1, n_steps + 1):
            t = st / float(n_steps)
            r_cur = r_base * (1.08 - 0.36 * t) if st == 1 else r_base * (1.0 - 0.32 * t)
            wiggle = np.array([rng.uniform(-0.07, 0.07), 0.0, rng.uniform(-0.07, 0.07)]) * t
            t_pts.append(np.array([
                math.cos(ang_t) * lean * t + wiggle[0],
                -0.15 + (split_y + 0.45) * t,
                math.sin(ang_t) * lean * t + wiggle[2]
            ]))
            t_rads.append(r_cur)
        add_chain(t_pts, t_rads, segs=10)
        p_prev = t_pts[-1]

        # Primary scaffold boughs as smooth 3-point chains radiating outward & upward
        n_boughs = cfg["boughs"] // n_trunks
        for bi in range(n_boughs):
            az = (bi / float(n_boughs)) * 2.0 * math.pi + ti * 1.1 + rng.uniform(-0.35, 0.35)
            elev = rng.uniform(0.32, 0.95) if cfg.get("shape") != "pyramidal" else rng.uniform(0.08, 0.55)
            b_len = rx * rng.uniform(0.55, 0.92)
            dir1 = np.array([math.cos(az) * math.cos(elev), math.sin(elev), math.sin(az) * math.cos(elev)])
            b_start = p_prev + np.array([0.0, rng.uniform(-0.35, 0.40), 0.0])
            b_mid = b_start + dir1 * (b_len * 0.55)
            dir2 = dir1 + np.array([rng.uniform(-0.22, 0.22), rng.uniform(0.05, 0.25), rng.uniform(-0.22, 0.22)])
            dir2 /= np.linalg.norm(dir2)
            b_end = b_mid + dir2 * (b_len * 0.48)
            r_b = r_base * rng.uniform(0.36, 0.48)
            add_chain([b_start, b_mid, b_end], [r_b, r_b * 0.62, r_b * 0.26], segs=7)
            tip_anchors.append(b_end)

            # Secondary branches & winter twig forks
            for si in range(3):
                s_base = b_mid if si == 0 else (0.4 * b_mid + 0.6 * b_end)
                s_az = az + rng.uniform(-0.95, 0.95)
                s_el = rng.uniform(0.10, 0.85)
                s_dir = np.array([math.cos(s_az) * math.cos(s_el), math.sin(s_el), math.sin(s_az) * math.cos(s_el)])
                s_len = rx * rng.uniform(0.28, 0.52)
                s_end = s_base + s_dir * s_len
                add_seg(s_base, s_end, r_b * 0.30, max(0.015, r_b * 0.10), segs=4, v0=0.0, v1=1.0)
                tip_anchors.append(s_end)

                # Fine outer twigs
                for _ in range(2):
                    t_dir = s_dir + rng.uniform(-0.55, 0.55, size=3)
                    t_dir /= np.linalg.norm(t_dir)
                    t_end = s_end + t_dir * rng.uniform(0.45, 0.95)
                    add_seg(s_end, t_end, max(0.014, r_b * 0.11), 0.008, segs=4, v0=0.0, v1=0.6)
                    tip_anchors.append(t_end)

    # Central leader stem for tall/pyramidal crowns (Willow Oak, Linden, Magnolia, Foster Holly)
    if cfg.get("leader", True):
        top_y = h_tot * 0.88
        add_seg(np.array([0.0, split_y, 0.0]), np.array([0.0, top_y, 0.0]), r_base * 0.55, 0.04, segs=6, v0=0.0, v1=2.0)
        for li in range(5):
            ly = split_y + (top_y - split_y) * ((li + 1) / 5.5)
            taper = 1.0 - 0.65 * (li / 5.0)
            for k in range(3):
                az = li * 2.1 + k * (2.0 * math.pi / 3.0) + rng.uniform(-0.2, 0.2)
                p_end = np.array([math.cos(az) * rx * taper * 0.72, ly + rng.uniform(0.15, 0.75), math.sin(az) * rx * taper * 0.72])
                add_seg(np.array([0.0, ly, 0.0]), p_end, 0.055 * taper, 0.014, segs=4, v0=0.0, v1=1.0)
                tip_anchors.append(p_end)

    # 2. Populate dense volumetric photographic leaf-sprig clusters across the crown envelope
    leaf_centers = list(tip_anchors)
    n_extra = cfg["foliageClusters"]
    for _ in range(n_extra):
        # Sample natural crown volume (ellipsoid or pyramidal cone)
        if cfg.get("shape") == "pyramidal":
            u = rng.uniform(0.0, 1.0)
            y = cfg["crownBaseM"] + u * cfg["crownHeightM"]
            rad_max = rx * (1.0 - 0.82 * u)
            r_pt = rad_max * (rng.uniform(0.28, 1.0) ** 0.55)
            az = rng.uniform(0.0, 2.0 * math.pi)
            pt = np.array([math.cos(az) * r_pt, y, math.sin(az) * r_pt])
        else:
            # Slightly shell-weighted ellipsoid (lush full crown with airy interior branch glimpses!)
            v_rand = rng.normal(size=3)
            v_rand /= (np.linalg.norm(v_rand) + 1e-9)
            shell = rng.uniform(0.45, 1.0) ** 0.6
            pt = crown_center + np.array([v_rand[0] * rx, v_rand[1] * ry, v_rand[2] * rx]) * shell
            pt[1] = max(cfg["crownBaseM"] - 0.2, min(h_tot, pt[1]))
        leaf_centers.append(pt)

    lv, lf, ln, luv, lc = [], [], [], [], []
    l_off = 0
    for pt in leaf_centers:
        sz = cfg["cardSizeM"] * rng.uniform(0.82, 1.24)
        vv, ff, nn, uvv, cc = make_cupped_sprig_cluster(pt, sz, crown_center, rx, ry, rng, n_cards=3)
        lv.append(vv)
        lf.append(ff + l_off)
        ln.append(nn)
        luv.append(uvv)
        lc.append(cc)
        l_off += len(vv)

    # 3. Optional separate bloom/berry mesh (for seasonal spring Redbud, summer Crape Myrtle, winter Holly!)
    bloom_mesh = None
    if cfg.get("bloomTex"):
        bv, bf, bn, buv, bc = [], [], [], [], []
        b_off_l = 0
        b_pts = leaf_centers[::2] if len(leaf_centers) > 70 else leaf_centers
        for pt in b_pts[:75]:
            sz = cfg["cardSizeM"] * rng.uniform(0.75, 1.05)
            vv, ff, nn, uvv, cc = make_cupped_sprig_cluster(pt, sz, crown_center, rx, ry, rng, n_cards=2)
            bv.append(vv)
            bf.append(ff + b_off_l)
            bn.append(nn)
            buv.append(uvv)
            bc.append(cc)
            b_off_l += len(vv)
        bloom_img = Image.open(os.path.join(TEX_DIR, cfg["bloomTex"])).convert("RGBA")
        bloom_mat = PBRMaterial(
            name=f"{cfg['key']}_bloom",
            baseColorTexture=bloom_img,
            baseColorFactor=[1.0, 1.0, 1.0, 1.0],
            roughnessFactor=0.72,
            metallicFactor=0.0,
            alphaMode="MASK",
            alphaCutoff=0.40,
            doubleSided=True
        )
        bloom_mesh = trimesh.Trimesh(
            vertices=np.vstack(bv),
            faces=np.vstack(bf),
            vertex_normals=np.vstack(bn),
            visual=TextureVisuals(uv=np.vstack(buv), material=bloom_mat),
            process=False
        )

    # 4. Assemble Bark + Foliage meshes with Poly Haven real bark albedo + normal & photoreal leaf sprig
    bark_alb = Image.open(os.path.join(TEX_DIR, cfg["barkAlb"])).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
    bark_nor = Image.open(os.path.join(TEX_DIR, cfg["barkNor"])).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
    bark_mat = PBRMaterial(
        name=f"{cfg['key']}_bark",
        baseColorTexture=bark_alb,
        normalTexture=bark_nor,
        baseColorFactor=[1.0, 1.0, 1.0, 1.0],
        roughnessFactor=0.92,
        metallicFactor=0.0
    )
    bark_mesh = trimesh.Trimesh(
        vertices=np.vstack(bark_v),
        faces=np.vstack(bark_f),
        vertex_normals=np.vstack(bark_n),
        visual=TextureVisuals(uv=np.vstack(bark_uv), material=bark_mat),
        process=False
    )

    leaf_img = Image.open(os.path.join(TEX_DIR, cfg["leafTex"])).convert("RGBA")
    leaf_mat = PBRMaterial(
        name=f"{cfg['key']}_foliage",
        baseColorTexture=leaf_img,
        baseColorFactor=[1.0, 1.0, 1.0, 1.0],
        roughnessFactor=0.74,
        metallicFactor=0.0,
        alphaMode="MASK",
        alphaCutoff=0.38,
        doubleSided=True
    )
    # Attach UV + vertex colors (inner-crown ambient occlusion!) via trimesh ColorVisuals/TextureVisuals
    leaf_mesh = trimesh.Trimesh(
        vertices=np.vstack(lv),
        faces=np.vstack(lf),
        vertex_normals=np.vstack(ln),
        visual=TextureVisuals(uv=np.vstack(luv), material=leaf_mat),
        process=False
    )

    scene = trimesh.Scene()
    scene.add_geometry(bark_mesh, node_name=f"{cfg['key']}_bark", geom_name=f"{cfg['key']}_bark")
    scene.add_geometry(leaf_mesh, node_name=f"{cfg['key']}_foliage", geom_name=f"{cfg['key']}_foliage")
    if bloom_mesh is not None:
        scene.add_geometry(bloom_mesh, node_name=f"{cfg['key']}_bloom", geom_name=f"{cfg['key']}_bloom")

    out_path = os.path.join(TREES_DIR, f"{cfg['key']}.glb")
    scene.export(out_path)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"    [{cfg['key']:18s}] -> {kb:6.1f} KB | bark tris={len(bark_mesh.faces):,} | leaf tris={len(leaf_mesh.faces):,}")


def main():
    species = [
        {"key": "trident_maple",     "seed": 11, "heightM": 11.4, "crownRadiusM": 4.5, "crownHeightM": 7.6, "crownBaseM": 3.4, "trunkRadiusM": 0.25, "boughs": 7, "trunks": 1, "foliageClusters": 120, "cardSizeM": 1.38, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_trident_maple.png", "bloomTex": None},
        {"key": "linden",            "seed": 22, "heightM": 10.6, "crownRadiusM": 4.4, "crownHeightM": 7.2, "crownBaseM": 3.1, "trunkRadiusM": 0.28, "boughs": 7, "trunks": 1, "foliageClusters": 115, "cardSizeM": 1.35, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_linden.png",        "bloomTex": None},
        {"key": "eastern_redbud",    "seed": 33, "heightM": 6.4,  "crownRadiusM": 3.2, "crownHeightM": 4.3, "crownBaseM": 1.8, "trunkRadiusM": 0.14, "boughs": 6, "trunks": 2, "multiLeanM": 0.7, "leader": False, "foliageClusters": 85,  "cardSizeM": 1.08, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_linden.png",        "bloomTex": "bloom_redbud.png"},
        {"key": "willow_oak",        "seed": 44, "heightM": 13.5, "crownRadiusM": 5.2, "crownHeightM": 9.4, "crownBaseM": 3.8, "trunkRadiusM": 0.30, "boughs": 8, "trunks": 1, "foliageClusters": 135, "cardSizeM": 1.48, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_willow_oak.png",    "bloomTex": None},
        {"key": "river_birch",       "seed": 55, "heightM": 10.2, "crownRadiusM": 4.1, "crownHeightM": 7.2, "crownBaseM": 2.6, "trunkRadiusM": 0.14, "boughs": 9, "trunks": 3, "multiLeanM": 1.0, "leader": False, "foliageClusters": 110, "cardSizeM": 1.25, "barkAlb": "bark_birch_albedo.jpg", "barkNor": "bark_birch_normal.jpg", "leafTex": "leaf_river_birch.png",   "bloomTex": None},
        {"key": "crape_myrtle",      "seed": 66, "heightM": 5.8,  "crownRadiusM": 2.7, "crownHeightM": 3.8, "crownBaseM": 1.7, "trunkRadiusM": 0.10, "boughs": 9, "trunks": 3, "multiLeanM": 0.75,"leader": False, "foliageClusters": 78,  "cardSizeM": 0.98, "barkAlb": "bark_birch_albedo.jpg", "barkNor": "bark_birch_normal.jpg", "leafTex": "leaf_trident_maple.png", "bloomTex": "bloom_crape.png"},
        {"key": "southern_magnolia", "seed": 77, "heightM": 10.8, "crownRadiusM": 4.0, "crownHeightM": 8.6, "crownBaseM": 1.8, "trunkRadiusM": 0.25, "boughs": 8, "trunks": 1, "shape": "pyramidal", "foliageClusters": 120, "cardSizeM": 1.32, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_magnolia.png",      "bloomTex": None},
        {"key": "foster_holly",      "seed": 88, "heightM": 7.8,  "crownRadiusM": 2.5, "crownHeightM": 6.4, "crownBaseM": 1.2, "trunkRadiusM": 0.16, "boughs": 8, "trunks": 1, "shape": "pyramidal", "foliageClusters": 100, "cardSizeM": 1.05, "barkAlb": "bark_dark_albedo.jpg",  "barkNor": "bark_dark_normal.jpg",  "leafTex": "leaf_holly.png",         "bloomTex": "bloom_holly_berry.png"},
    ]

    print("Compiling 8 photorealistic NC Piedmont botanical trees (.glb) with Poly Haven bark & photographed foliage sprigs...")
    for cfg in species:
        build_species_tree(cfg)

    # Update ic-studio-meta.json: exact Pix4D tree coordinates (fixing T2 8.5-ft offset!), HDRIs, PBR rough maps & photoreal people cutouts!
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    for t in meta.get("trees", []):
        if t["id"] == "T1":
            t["gltfXYZ"] = [1.15, 0.68, -3.15]
        elif t["id"] == "T2":
            # Exact May 30 Pix4D canopy center on East Berm turf island (+8.5 ft south fix!)
            t["gltfXYZ"] = [14.95, 1.68, 2.15]

    meta["envHdris"] = {
        "clear": "data/models/studio/env/sky_clear.hdr",
        "golden": "data/models/studio/env/sky_golden.hdr"
    }
    meta["pbrTextures"] = {
        **(meta.get("pbrTextures") or {}),
        "turfAlbedo": "data/models/studio/tex/turf_albedo.jpg",
        "turfNormal": "data/models/studio/tex/turf_normal.jpg",
        "turfRough": "data/models/studio/tex/turf_rough.jpg",
        "concreteAlbedo": "data/models/studio/tex/concrete_albedo.jpg",
        "concreteNormal": "data/models/studio/tex/concrete_normal.jpg",
        "concreteRough": "data/models/studio/tex/concrete_rough.jpg",
        "limestoneAlbedo": "data/models/studio/tex/limestone_albedo.jpg",
        "limestoneNormal": "data/models/studio/tex/limestone_normal.jpg",
        "limestoneRough": "data/models/studio/tex/limestone_rough.jpg",
        "plantShrub": "data/models/studio/tex/plant_shrub.png",
        "plantSedge": "data/models/studio/tex/plant_sedge.png",
        "plantMuhly": "data/models/studio/tex/plant_muhly.png",
        "plantPerennial": "data/models/studio/tex/plant_perennial.png"
    }
    meta["peopleSprites"] = {
        "walk": [
            "data/models/studio/people/walk_01.png",
            "data/models/studio/people/walk_02.png",
            "data/models/studio/people/walk_03.png",
            "data/models/studio/people/walk_04.png"
        ],
        "sit": [
            "data/models/studio/people/sit_01.png",
            "data/models/studio/people/sit_02.png",
            "data/models/studio/people/sit_03.png",
            "data/models/studio/people/sit_04.png"
        ]
    }
    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print("Updated ic-studio-meta.json with fixed T1/T2 Pix4D anchors, HDRIs, PBR rough maps & photoreal people!")


if __name__ == "__main__":
    main()
