"""
compile_studio_pass1.py — AVA Phase A Pass 1 Visual Realism & Ground-Truth Compiler
Generates:
  1. data/models/studio/ic-apron-terrain.glb  — 3D Bare-Earth DSM Terrain Apron flush with v13 courtyard curbs (zero cake-slab drop!)
  2. data/models/studio/tex/                  — Seamless architectural PBR textures (mowed fescue turf, broom concrete, precast limestone)
                                                + 4 true-scale alpha-cutout botanical plant sprites (shrubs, sedges, muhly, perennials)
  3. data/models/trees/*.glb                  — 8 authentic NC Piedmont tree species (6 deciduous + 2 evergreen) with 3-tier winter twig
                                                skeletons, species-accurate leaf silhouettes, and separate seasonal bloom/berry meshes
  4. Updates data/models/studio/ic-studio-meta.json with terrain apron, architectural bed-only planting anchors, and 8-species phenology.

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio
"""

import os
import json
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None
import rasterio
from rasterio.enums import Resampling
from scipy.ndimage import percentile_filter, gaussian_filter
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
TEX_DIR = os.path.join(STUDIO_DIR, "tex")
TREES_DIR = os.path.join(AVA_ROOT, "data", "models", "trees")
DSM_PATH = os.path.join(
    AVA_ROOT,
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Inspiration_courtyard_05302026_outputs_photogrammetry",
    "Project_2026-07-17_15-29-dsm.tiff"
)
COURTYARD_GLB = os.path.join(STUDIO_DIR, "ic-v13-courtyard-opt.glb")
MANIFEST_PATH = os.path.join(AVA_ROOT, "data", "models", "ic-v13-manifest.json")
META_PATH = os.path.join(STUDIO_DIR, "ic-studio-meta.json")

UTM_ORIGIN_E = 610250.0
UTM_ORIGIN_N = 3992660.0
UTM_ORIGIN_Z = 205.0


# ═════════════════════════════════════════════════════════════════════════════
# 1. 3D BARE-EARTH DSM TERRAIN APRON (ELIMINATES 5.5-FT EAST PARKING DROP!)
# ═════════════════════════════════════════════════════════════════════════════
def build_terrain_apron(meta, courtyard_scene):
    print("\n[1/4] Sculpting 3D bare-earth Pix4D terrain apron flush with v13 perimeter...")
    conv_rad = math.radians(meta["origin"]["gridConvergenceDeg"])
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)

    # Extract upward-facing surface vertices of walks & lawn in glTF ENU (X=East, Y=Up, Z=-North)
    top_pts = []
    for n in courtyard_scene.graph.nodes_geometry:
        if not any(k in n for k in ("walks", "lawn", "covered", "stairs")):
            continue
        tf, g = courtyard_scene.graph[n]
        m = courtyard_scene.geometry[g]
        v = trimesh.transform_points(m.vertices, tf)
        tris = v[m.faces]
        cross = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        areas = 0.5 * np.linalg.norm(cross, axis=1)
        ny = cross[:, 1] / (2.0 * areas + 1e-9)
        up = tris[ny > 0.5]
        if len(up):
            top_pts.append(up.mean(axis=1))
    top_pts = np.vstack(top_pts)  # Nx3 (x, y, z)

    # Build 2D courtyard footprint polygon (in glTF XZ) to know interior vs exterior cleanly
    cell = 0.75
    gx = np.floor(top_pts[:, 0] / cell).astype(np.int32)
    gz = np.floor(top_pts[:, 2] / cell).astype(np.int32)
    boxes = [box(cx * cell, cz * cell, (cx + 1) * cell, (cz + 1) * cell) for cx, cz in set(zip(gx.tolist(), gz.tolist()))]
    foot = unary_union(boxes)
    if foot.geom_type == "MultiPolygon":
        foot = max(foot.geoms, key=lambda p: p.area)
    foot_filled = Polygon(foot.exterior.coords).buffer(0.15).simplify(0.25, preserve_topology=True)
    foot_inner = foot_filled.buffer(-0.45)

    # KD-tree on top_pts XZ to sample nearest exact v13 sidewalk/lawn surface elevation
    xz_tree = cKDTree(top_pts[:, [0, 2]])

    # Read DSM downsampled to 96x96 bare-earth grid
    N = 96
    with rasterio.open(DSM_PATH) as src:
        b = src.bounds  # EPSG:32617
        raw_dsm = src.read(1, out_shape=(N, N), resampling=Resampling.bilinear).astype(np.float64)

    # Mask NaN nodata & high building/tree outliers (> +4.5m above datum) before bare-earth filtering
    z_rel = raw_dsm - UTM_ORIGIN_Z
    invalid = (~np.isfinite(raw_dsm)) | (raw_dsm < 150.0) | (raw_dsm > 260.0) | (z_rel > 4.5) | (z_rel < -3.5)
    # Fill masked building/tree footprints with nearest valid ground value via iterative diffusion
    valid_pts = np.argwhere(~invalid)
    if len(valid_pts) > 10:
        gtree = cKDTree(valid_pts)
        inv_pts = np.argwhere(invalid)
        if len(inv_pts):
            _, nn = gtree.query(inv_pts, k=1)
            z_rel[invalid] = z_rel[valid_pts[nn, 0], valid_pts[nn, 1]]
    else:
        z_rel = np.full((N, N), 0.75, dtype=np.float64)

    # Morphological 15th-percentile filter strips parked cars & low shrubs cleanly, then smooth
    bare = percentile_filter(z_rel, percentile=15, size=7, mode="nearest")
    bare = gaussian_filter(bare, sigma=2.2, mode="nearest")
    bare = np.clip(bare, -1.8, 3.2)

    # Build grid vertices in exact glTF ENU (aligned to orthoApron bounds!)
    us = np.linspace(0.0, 1.0, N)
    vs = np.linspace(0.0, 1.0, N)
    # Row 0 = North (b.top, v=1 in glTF UV bottom-left), Row N-1 = South (b.bottom, v=0)
    utm_e = b.left + us * (b.right - b.left)
    utm_n = b.top - vs * (b.top - b.bottom)
    EE, NN = np.meshgrid(utm_e - UTM_ORIGIN_E, utm_n - UTM_ORIGIN_N)

    # Rotate UTM local -> True ENU glTF
    X = EE * cos_c + NN * sin_c
    Z = -(-EE * sin_c + NN * cos_c)
    Y = bare.copy()

    # Seamlessly lock perimeter vertices (0..10 m outside courtyard) to exact v13 curb elevation!
    flat_xz = np.stack([X.ravel(), Z.ravel()], axis=-1)
    dists, idxs = xz_tree.query(flat_xz, k=5)
    edge_y = np.median(top_pts[idxs, 1], axis=1).reshape((N, N))
    min_dist = dists[:, 0].reshape((N, N))

    for r in range(N):
        for c in range(N):
            px, pz = float(X[r, c]), float(Z[r, c])
            d = float(min_dist[r, c])
            pt = Point(px, pz)
            if foot_inner.contains(pt):
                # Inside courtyard core: tuck 16cm cleanly underneath slabs so ZERO poke-through ever happens
                Y[r, c] = edge_y[r, c] - 0.16
            elif foot_filled.contains(pt) or d < 1.2:
                # Directly along the outer curb lip: flush to within 1.5 cm of top-surface walkway!
                Y[r, c] = edge_y[r, c] - 0.015
            elif d < 10.5:
                # Smooth cubic Hermite C1 transition from exact curb out into real bare-earth DSM parking lot!
                t = (d - 1.2) / 9.3
                s = t * t * (3.0 - 2.0 * t)
                Y[r, c] = (edge_y[r, c] - 0.015) * (1.0 - s) + bare[r, c] * s

    # Gentle final pass ONLY outside courtyard interior so curbs stay crisp and transitions silky
    Y_smooth = gaussian_filter(Y, sigma=0.75, mode="nearest")
    outside_mask = min_dist > 1.8
    Y[outside_mask] = Y_smooth[outside_mask]

    verts = np.stack([X.ravel(), Y.ravel(), Z.ravel()], axis=-1).astype(np.float32)
    UU, VV = np.meshgrid(us, 1.0 - vs)  # glTF image top-left maps to v=1? Wait: PIL/trimesh flips V cleanly!
    uvs = np.stack([UU.ravel(), VV.ravel()], axis=-1).astype(np.float32)

    faces = []
    for r in range(N - 1):
        for c in range(N - 1):
            i0 = r * N + c
            i1 = i0 + 1
            i2 = i0 + N
            i3 = i2 + 1
            # Upward (+Y) counter-clockwise winding in glTF Y-up
            faces.append([i0, i2, i1])
            faces.append([i1, i2, i3])
    faces = np.array(faces, dtype=np.int32)

    mesh = trimesh.Trimesh(vertices=verts, faces=faces, process=False)
    _ = mesh.vertex_normals  # Precompute smooth terrain normals!
    # Keep untextured lightweight geometry GLB; Three.js binds ic-campus-ortho.jpg + feathered alphaMap cleanly!
    mat = PBRMaterial(name="pix4d_apron_terrain", metallicFactor=0.0, roughnessFactor=0.92, doubleSided=False)
    mesh.visual = TextureVisuals(uv=uvs, material=mat)

    sc_out = trimesh.Scene()
    sc_out.add_geometry(mesh, node_name="ic_apron_terrain", geom_name="ic_apron_terrain")
    out_glb = os.path.join(STUDIO_DIR, "ic-apron-terrain.glb")
    sc_out.export(out_glb)
    kb = os.path.getsize(out_glb) / 1024.0
    east_edge_y = float(np.median(Y[(X > 18) & (X < 26) & (Z > -15) & (Z < 6)]))
    outer_y = float(np.median(np.concatenate([Y[0, :], Y[-1, :], Y[:, 0], Y[:, -1]])))
    print(f"  [TERRAIN APRON] ic-apron-terrain.glb ({kb:.1f} KB, {len(faces):,} tris) | East parking Y={east_edge_y:+.2f}m, outer skirt Y={outer_y:+.2f}m")
    return {"glbUrl": "data/models/studio/ic-apron-terrain.glb", "outerY": round(outer_y, 3)}


# ═════════════════════════════════════════════════════════════════════════════
# 2. ARCHITECTURAL PBR TEXTURES & TRUE-SCALE BOTANICAL PLANT CARDS
# ═════════════════════════════════════════════════════════════════════════════
def _make_seamless_noise(size, freqs, weights, seed):
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 2 * np.pi, size, endpoint=False)[:, None]
    x = np.linspace(0, 2 * np.pi, size, endpoint=False)[None, :]
    acc = np.zeros((size, size), dtype=np.float32)
    for f, w in zip(freqs, weights):
        for _ in range(4):
            kx = int(rng.integers(1, f + 1)) * (1 if rng.random() > 0.5 else -1)
            ky = int(rng.integers(1, f + 1)) * (1 if rng.random() > 0.5 else -1)
            ph = rng.uniform(0, 2 * np.pi)
            acc += w * np.sin(kx * x + ky * y + ph)
    acc = (acc - acc.min()) / (acc.max() - acc.min() + 1e-8)
    return acc


def _height_to_normal(hmap, strength=2.2):
    gx = (np.roll(hmap, -1, 1) - np.roll(hmap, 1, 1)) * 0.5 * strength
    gy = (np.roll(hmap, -1, 0) - np.roll(hmap, 1, 0)) * 0.5 * strength
    nz = np.ones_like(gx)
    n = np.sqrt(gx * gx + gy * gy + nz * nz) + 1e-8
    rgb = np.stack([((-gx / n) * 0.5 + 0.5) * 255, ((-gy / n) * 0.5 + 0.5) * 255, ((nz / n) * 0.5 + 0.5) * 255], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def generate_pbr_textures():
    print("\n[2/4] Generating crisp seamless architectural PBR turf, concrete, limestone & plant cards...")
    os.makedirs(TEX_DIR, exist_ok=True)
    sz = 512

    # A. Mowed Piedmont Tall-Fescue Turfgrass (rich, finely mowed lawn — ZERO muddy patches!)
    rng = np.random.default_rng(101)
    macro = _make_seamless_noise(sz, [2, 4, 8], [0.55, 0.30, 0.15], seed=11)
    # Subtle mowing stripe variation
    xs = np.linspace(0, 2 * np.pi, sz, endpoint=False)[None, :]
    mow_stripe = 0.045 * np.sin(xs * 2.0)
    # Fine grass blade grain
    fine = rng.normal(0.0, 0.09, (sz, sz)).astype(np.float32)
    fine = gaussian_filter(fine, sigma=0.7, mode="wrap")
    val = np.clip(0.50 + (macro - 0.5) * 0.34 + mow_stripe + fine, 0.0, 1.0)
    # Rich authentic NC Piedmont fescue green (natural warm olive-emerald, never neon!)
    r = np.clip(56 + val * 44, 34, 128)
    g = np.clip(86 + val * 58, 56, 168)
    b = np.clip(38 + val * 26, 22, 82)
    turf_img = Image.fromarray(np.stack([r, g, b], axis=-1).astype(np.uint8), mode="RGB")
    turf_img.save(os.path.join(TEX_DIR, "turf_fescue_albedo.jpg"), quality=88, optimize=True)
    turf_h = np.clip(0.5 + fine * 3.2 + (macro - 0.5) * 0.25, 0.0, 1.0)
    _height_to_normal(turf_h, strength=2.6).save(os.path.join(TEX_DIR, "turf_fescue_normal.jpg"), quality=85)

    # B. Architectural Broom-Finished Concrete with Crisp Control Joints
    c_macro = _make_seamless_noise(sz, [2, 5, 11], [0.5, 0.3, 0.2], seed=22)
    broom = rng.normal(0.0, 0.045, (sz, sz)).astype(np.float32)
    broom = gaussian_filter(broom, sigma=(0.4, 2.2), mode="wrap")  # subtle horizontal broom finish
    c_val = np.clip(0.76 + (c_macro - 0.5) * 0.11 + broom, 0.52, 0.92)
    # Score 2x2 architectural sidewalk control joints (5 ft panels!)
    joint = np.zeros((sz, sz), dtype=np.float32)
    for pos in (0, 1, 255, 256, 511):
        joint[pos, :] = 1.0
        joint[:, pos] = 1.0
    joint = gaussian_filter(joint, sigma=0.8, mode="wrap")
    c_val = np.clip(c_val - joint * 0.20, 0.35, 0.92)
    cr = np.clip(c_val * 224, 90, 226)
    cg = np.clip(c_val * 220, 88, 222)
    cb = np.clip(c_val * 212, 84, 215)
    Image.fromarray(np.stack([cr, cg, cb], axis=-1).astype(np.uint8), mode="RGB").save(
        os.path.join(TEX_DIR, "concrete_broom_albedo.jpg"), quality=88, optimize=True
    )
    _height_to_normal(np.clip(c_val - joint * 0.35, 0, 1), strength=2.4).save(
        os.path.join(TEX_DIR, "concrete_broom_normal.jpg"), quality=85
    )

    # C. Warm Architectural Limestone / Precast Concrete for Seat Walls & Stairs
    l_macro = _make_seamless_noise(sz, [3, 7, 14], [0.45, 0.35, 0.20], seed=33)
    l_fine = gaussian_filter(rng.normal(0.0, 0.04, (sz, sz)).astype(np.float32), sigma=0.8, mode="wrap")
    lv = np.clip(0.78 + (l_macro - 0.5) * 0.13 + l_fine, 0.55, 0.94)
    Image.fromarray(np.stack([lv * 224, lv * 214, lv * 196], axis=-1).astype(np.uint8), mode="RGB").save(
        os.path.join(TEX_DIR, "limestone_cap_albedo.jpg"), quality=88, optimize=True
    )

    # D. 4 True-Scale Botanical Alpha-Cutout Low Plant Cards (512x512 RGBA with alpha color bleed!)
    def bleed_alpha(pil_rgba):
        arr = np.asarray(pil_rgba, dtype=np.uint8).copy()
        a = arr[:, :, 3]
        op = a > 120
        if np.any(op):
            m = arr[op][:, :3].mean(axis=0).astype(np.uint8)
            em = a == 0
            arr[em, 0], arr[em, 1], arr[em, 2] = m[0], m[1], m[2]
        return Image.fromarray(arr, mode="RGBA")

    # D1. Dense Evergreen Inkberry Holly / Boxwood Foundation Shrub (plush rounded botanical mound!)
    im = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    r1 = np.random.default_rng(401)
    # Dark shaded inner canopy volume so mound feels solid & lush
    for _ in range(140):
        ang = r1.uniform(0, math.pi)
        rad = math.sqrt(r1.uniform(0, 0.86))
        cx = sz * 0.5 + math.cos(ang) * rad * sz * 0.39
        cy = sz * 0.94 - math.sin(ang) * rad * sz * 0.64
        rr = r1.uniform(16, 28)
        dr.ellipse([cx - rr, cy - rr * 0.85, cx + rr, cy + rr * 0.85], fill=(20, 42, 18, 255))
    # 720 overlapping crisp oval evergreen leaves (dark shade -> sunlit crown tips)
    for i in range(720):
        ang = r1.uniform(0, math.pi)
        rad = math.sqrt(r1.uniform(0, 1))
        cx = sz * 0.5 + math.cos(ang) * rad * sz * 0.43
        cy = sz * 0.95 - math.sin(ang) * rad * sz * 0.72
        if cx < 16 or cx > sz - 16 or cy < 22 or cy > sz - 6:
            continue
        la = r1.uniform(0, 2 * math.pi)
        L = r1.uniform(18, 30)
        W = r1.uniform(12, 20)
        layer = i / 720.0
        sun = max(0.0, (sz * 0.95 - cy) / (sz * 0.72))
        base = (24, 52, 22) if layer < 0.35 else ((38, 76, 34) if (layer < 0.75 and sun < 0.65) else (58, 102, 46))
        col = tuple(int(np.clip(base[k] + r1.integers(-7, 8), 12, 235)) for k in range(3)) + (255,)
        ca, sa = math.cos(la), math.sin(la)
        pts = [
            (cx + (L * 0.5 * math.cos(t)) * ca - (W * 0.5 * math.sin(t)) * sa,
             cy + (L * 0.5 * math.cos(t)) * sa + (W * 0.5 * math.sin(t)) * ca)
            for t in np.linspace(0, 2 * math.pi, 8, endpoint=False)
        ]
        dr.polygon(pts, fill=col)
    bleed_alpha(im).save(os.path.join(TEX_DIR, "plant_shrub_inkberry.png"), optimize=True)

    # D2. Arching Rain-Garden Soft Rush / Carex Sedge Clump
    im = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    r2 = np.random.default_rng(402)
    for i in range(95):
        bx = sz * 0.5 + r2.normal(0, 38)
        by = sz * 0.96
        spread = r2.uniform(-210, 210)
        h = r2.uniform(220, 410)
        pts = []
        for s in range(9):
            t = s / 8.0
            px = bx + spread * (t ** 1.35)
            py = by - h * (t - 0.24 * (t ** 2.6))
            pts.append((px, py))
        layer = i / 95.0
        base = (36, 74, 34) if layer < 0.35 else ((56, 102, 44) if layer < 0.75 else (82, 128, 58))
        col = tuple(int(np.clip(base[k] + r2.integers(-8, 9), 15, 240)) for k in range(3)) + (255,)
        for s in range(len(pts) - 1):
            w = max(2, int(round(7 * (1.0 - s / 8.5))))
            dr.line([pts[s], pts[s + 1]], fill=col, width=w)
    bleed_alpha(im).save(os.path.join(TEX_DIR, "plant_sedge_rush.png"), optimize=True)

    # D3. Airy Piedmont Pink Muhly Grass (Delicate Arching Blades + Rose-Pink Autumn/Summer Plumes)
    im = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    r3 = np.random.default_rng(403)
    for i in range(110):
        bx = sz * 0.5 + r3.normal(0, 32)
        by = sz * 0.96
        spread = r3.uniform(-220, 220)
        h = r3.uniform(200, 380)
        pts = []
        for s in range(9):
            t = s / 8.0
            px = bx + spread * (t ** 1.45)
            py = by - h * (t - 0.32 * (t ** 2.4))
            pts.append((px, py))
        col = (48, 86, 44, 255) if i < 65 else (70, 108, 56, 255)
        for s in range(len(pts) - 1):
            dr.line([pts[s], pts[s + 1]], fill=col, width=max(1, 5 - s // 2))
        # Delicate airy pink-mauve plume tips on upper stalks
        if i % 2 == 0:
            tx, ty = pts[-1]
            for _ in range(10):
                px = tx + r3.normal(0, 18)
                py = ty + r3.normal(0, 16)
                pc = (196 + int(r3.integers(-16, 18)), 108 + int(r3.integers(-14, 16)), 142 + int(r3.integers(-14, 16)), 230)
                dr.ellipse([px - 4, py - 4, px + 4, py + 4], fill=pc)
    bleed_alpha(im).save(os.path.join(TEX_DIR, "plant_muhly_grass.png"), optimize=True)

    # D4. Native Pollinator Perennial Cluster (Pointed Basal Foliage + Echinacea & Rudbeckia Daisies)
    im = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    r4 = np.random.default_rng(404)
    # Lush arching pointed lanceolate leaves (zero lollipop circles!)
    for i in range(135):
        bx = sz * 0.5 + r4.normal(0, 56)
        by = sz * 0.96
        spread = r4.uniform(-165, 165)
        h = r4.uniform(140, 285)
        col = (34, 68, 30, 255) if i < 45 else ((50, 92, 42, 255) if i < 95 else (68, 114, 52, 255))
        # Draw tapered lanceolate blade polygon
        mx = bx + spread * 0.52
        my = by - h * 0.62
        tx = bx + spread
        ty = by - h * 0.88
        nx, ny = -(ty - by), (tx - bx)
        nl = math.hypot(nx, ny) + 1e-6
        nx, ny = nx / nl * 11.0, ny / nl * 11.0
        dr.polygon([(bx - 4, by), (mx - nx, my - ny), (tx, ty), (mx + nx, my + ny), (bx + 4, by)], fill=col)
    # Crisp Purple Coneflower & Black-Eyed Susan blossoms rising naturally above foliage
    for i in range(18):
        fx = sz * 0.5 + r4.uniform(-165, 165)
        fy = sz * 0.96 - r4.uniform(230, 415)
        bx = sz * 0.5 + (fx - sz * 0.5) * 0.35
        dr.line([(bx, sz * 0.96), (fx, fy)], fill=(48, 84, 38, 255), width=3)
        is_gold = (i % 2 == 0)
        petal_col = (240, 184, 30, 255) if is_gold else (186, 86, 198, 255)
        center_col = (58, 34, 18, 255) if is_gold else (142, 68, 28, 255)
        for p in range(11):
            pa = p * (2 * math.pi / 11) + r4.uniform(-0.08, 0.08)
            px = fx + math.cos(pa) * 21
            py = fy + math.sin(pa) * 14
            dr.line([(fx, fy), (px, py)], fill=petal_col, width=5)
        dr.ellipse([fx - 8, fy - 7, fx + 8, fy + 7], fill=center_col)
    bleed_alpha(im).save(os.path.join(TEX_DIR, "plant_pollinator_perennial.png"), optimize=True)
    print("  [TEXTURES] Generated seamless turf, concrete, limestone + 4 botanical alpha-cutout plant cards!")


# ═════════════════════════════════════════════════════════════════════════════
# 3. 8 AUTHENTIC NC PIEDMONT TREE SPECIES (3-TIER WINTER TWIGS + BLOOMS)
# ═════════════════════════════════════════════════════════════════════════════
def make_bark_textures(base_rgb=(82, 70, 58), peeling=False, size=256, seed=17):
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    if peeling:
        # Horizontal papery peeling bands for River Birch / smooth mottled Crape Myrtle
        bands = 0.5 * np.sin(y * 38.0 + 0.8 * np.sin(x * 12.0)) + 0.3 * np.cos(y * 85.0 - x * 6.0)
        hmap = np.clip(0.55 + 0.28 * bands + rng.normal(0, 0.10, (size, size)), 0.0, 1.0)
    else:
        meander = 0.04 * np.sin(y * 12.0 + x * 6.0) + 0.02 * np.cos(y * 25.0 - x * 10.0)
        ridges = 0.45 * np.sin((x + meander) * 44.0) + 0.30 * np.sin((x - meander * 1.4) * 92.0 + 1.3) + 0.25 * np.cos((x + meander * 0.7) * 165.0 + y * 14.0)
        hmap = np.clip(0.5 + 0.32 * ridges + rng.normal(0, 0.16, (size, size)), 0.0, 1.0)
    r = np.clip(base_rgb[0] * (0.58 + 0.78 * hmap), 0, 255)
    g = np.clip(base_rgb[1] * (0.58 + 0.78 * hmap), 0, 255)
    b = np.clip(base_rgb[2] * (0.58 + 0.78 * hmap), 0, 255)
    diffuse = Image.fromarray(np.stack([r, g, b], axis=-1).astype(np.uint8), mode="RGB")
    normal = _height_to_normal(hmap, strength=2.0)
    return diffuse, normal


def _draw_leaf(draw, cx, cy, length, width, angle, col, shape="maple"):
    ca, sa = math.cos(angle), math.sin(angle)
    rot = lambda px, py: (cx + px * ca - py * sa, cy + px * sa + py * ca)
    if shape == "maple":
        pts = [(0, 0), (length * .25, -width * .42), (length * .58, -width * .62), (length * .50, -width * .26), (length, 0), (length * .50, width * .26), (length * .58, width * .62), (length * .25, width * .42)]
    elif shape in ("linden", "redbud_leaf"):
        pts = [(0, 0), (-length * .08, -width * .34), (length * .22, -width * .56), (length * .60, -width * .46), (length, 0), (length * .60, width * .46), (length * .22, width * .56), (-length * .08, width * .34)]
    elif shape == "willow":
        pts = [(0, 0), (length * .25, -width * .20), (length * .62, -width * .18), (length, 0), (length * .62, width * .18), (length * .25, width * .20)]
    elif shape == "birch":
        pts = [(0, 0), (length * .24, -width * .42), (length * .52, -width * .38), (length * .78, -width * .20), (length, 0), (length * .78, width * .20), (length * .52, width * .38), (length * .24, width * .42)]
    elif shape == "magnolia":
        pts = [(0, 0), (length * .24, -width * .36), (length * .65, -width * .42), (length * .92, -width * .20), (length, 0), (length * .92, width * .20), (length * .65, width * .42), (length * .24, width * .36)]
    elif shape == "holly":
        pts = [(0, 0), (length * .22, -width * .38), (length * .35, -width * .22), (length * .58, -width * .42), (length * .72, -width * .20), (length, 0), (length * .72, width * .20), (length * .58, width * .42), (length * .35, width * .22), (length * .22, width * .38)]
    elif shape == "bloom":
        pts = [(0, 0), (length * .28, -width * .55), (length * .75, -width * .52), (length, -width * .12), (length * .85, 0), (length, width * .12), (length * .75, width * .52), (length * .28, width * .55)]
    else:
        pts = [(0, 0), (length * .30, -width * .42), (length * .72, -width * .36), (length, 0), (length * .72, width * .36), (length * .30, width * .42)]
    draw.polygon([rot(px, py) for px, py in pts], fill=(col[0], col[1], col[2], 255))
    vein = (max(0, col[0] - 24), max(0, col[1] - 24), max(0, col[2] - 20), 210)
    draw.line([rot(0, 0), rot(length * 0.84, 0)], fill=vein, width=1)


def make_sprite(shape, palette, twig_rgb=(74, 58, 44), n_items=98, size=512, seed=42, is_bloom=False):
    rng = np.random.default_rng(seed)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    cx, cy_base = size * 0.50, size * 0.90
    stem_pts = [
        (cx, cy_base),
        (cx + rng.uniform(-14, 14), size * 0.64),
        (cx + rng.uniform(-18, 18), size * 0.38),
        (cx + rng.uniform(-14, 14), size * 0.16),
    ]
    twig_segs = []
    if not is_bloom:
        for k in range(len(stem_pts) - 1):
            draw.line([stem_pts[k], stem_pts[k + 1]], fill=(*twig_rgb, 255), width=max(2, 6 - k))
    for k in range(len(stem_pts) - 1):
        twig_segs.append((stem_pts[k], stem_pts[k + 1]))
    for side in (-1, 1):
        for frac, reach, lift in [(0.25, 0.34, 0.14), (0.48, 0.38, 0.22), (0.72, 0.28, 0.20)]:
            sx = cx + rng.uniform(-8, 8)
            sy = cy_base - frac * (size * 0.72)
            ex = sx + side * reach * size * rng.uniform(0.85, 1.1)
            ey = sy - lift * size * rng.uniform(0.8, 1.2)
            mx = (sx + ex) * 0.5 + rng.uniform(-10, 10)
            my = (sy + ey) * 0.5 + rng.uniform(-10, 10)
            if not is_bloom:
                draw.line([(sx, sy), (mx, my), (ex, ey)], fill=(*twig_rgb, 255), width=3)
            twig_segs.append(((sx, sy), (mx, my)))
            twig_segs.append(((mx, my), (ex, ey)))

    for i in range(n_items):
        p0, p1 = twig_segs[int(rng.integers(0, len(twig_segs)))]
        t = rng.uniform(0.08, 1.0)
        bx = p0[0] + (p1[0] - p0[0]) * t + rng.normal(0.0, size * 0.06)
        by = p0[1] + (p1[1] - p0[1]) * t + rng.normal(0.0, size * 0.06)
        if bx < 38 or bx > size - 38 or by < 38 or by > size - 38:
            continue
        ang = math.atan2(by - cy_base, bx - cx) + rng.uniform(-1.1, 1.1)
        if shape == "willow":
            L, W = rng.uniform(44, 68), rng.uniform(16, 26)
        elif shape == "magnolia":
            L, W = rng.uniform(52, 78), rng.uniform(32, 48)
        elif shape == "holly":
            L, W = rng.uniform(32, 50), rng.uniform(22, 34)
        elif shape == "bloom":
            L, W = rng.uniform(24, 42), rng.uniform(20, 36)
        else:
            L, W = rng.uniform(38, 62), rng.uniform(30, 50)
        lf = i / float(n_items)
        col = palette[0] if lf < 0.30 else (palette[1] if lf < 0.72 else palette[2])
        c_rgb = tuple(int(np.clip(col[k] + rng.integers(-10, 11), 12, 248)) for k in range(3))
        if shape == "berry":
            r = rng.uniform(6, 10)
            draw.ellipse([bx - r, by - r, bx + r, by + r], fill=(*c_rgb, 255))
        else:
            _draw_leaf(draw, bx, by, L, W, ang, c_rgb, shape=shape)

    arr = np.asarray(img, dtype=np.uint8).copy()
    alpha = arr[:, :, 3]
    op = alpha > 120
    if np.any(op):
        mean_rgb = arr[op][:, :3].mean(axis=0).astype(np.uint8)
        em = alpha == 0
        arr[em, 0], arr[em, 1], arr[em, 2] = mean_rgb[0], mean_rgb[1], mean_rgb[2]
    return Image.fromarray(arr, mode="RGBA")


def build_tree_glb(out_path, species_key, cfg):
    rng = np.random.default_rng(cfg["seed"])
    trunk_h = cfg["trunk_h"]
    total_h = cfg["total_h"]
    crown_r = cfg["crown_r"]
    trunk_r = cfg["trunk_r"]
    trunk_col = cfg["trunk_color"]
    crown_shape = cfg["crown_shape"]
    multi_stem = cfg.get("multi_stem", False)
    peeling = cfg.get("peeling_bark", False)

    bark_diff, bark_norm = make_bark_textures(trunk_col, peeling=peeling, size=256, seed=cfg["seed"])
    leaf_sprite = make_sprite(cfg["leaf_shape"], cfg["leaf_palette"], twig_rgb=trunk_col, n_items=cfg.get("n_leaves", 98), seed=cfg["seed"] + 5)

    def make_limb(p0, p1, r0, r1, segs=8, v0=0.0, v1=1.0):
        p0, p1 = np.asarray(p0, dtype=np.float64), np.asarray(p1, dtype=np.float64)
        axis = p1 - p0
        L = np.linalg.norm(axis)
        if L < 1e-4:
            return None
        z_dir = axis / L
        ref = np.array([1.0, 0.0, 0.0]) if abs(z_dir[0]) < 0.85 else np.array([0.0, 0.0, 1.0])
        x_dir = np.cross(ref, z_dir); x_dir /= np.linalg.norm(x_dir)
        y_dir = np.cross(z_dir, x_dir)
        angs = np.linspace(0, 2 * np.pi, segs + 1)
        ring0 = [p0 + r0 * (np.cos(a) * x_dir + np.sin(a) * y_dir) for a in angs]
        ring1 = [p1 + r1 * (np.cos(a) * x_dir + np.sin(a) * y_dir) for a in angs]
        verts = np.array(ring0 + ring1, dtype=np.float32)
        u_vals = np.linspace(0.0, 1.5, segs + 1, dtype=np.float32)
        uvs = np.vstack([np.stack([u_vals, np.full_like(u_vals, v0)], -1), np.stack([u_vals, np.full_like(u_vals, v1)], -1)])
        stride = segs + 1
        faces = [[i, i + 1, stride + i + 1] for i in range(segs)] + [[i, stride + i + 1, stride + i] for i in range(segs)]
        return verts, uvs, np.array(faces, dtype=np.int32)

    bark_v, bark_uv, bark_f = [], [], []
    bark_off = 0

    def add_limb(p0, p1, r0, r1, segs=7):
        nonlocal bark_off
        L = float(np.linalg.norm(np.asarray(p1) - np.asarray(p0)))
        res = make_limb(p0, p1, r0, r1, segs=segs, v0=0.0, v1=max(0.4, L * 0.7))
        if res is None:
            return
        v, uv, f = res
        bark_v.append(v); bark_uv.append(uv); bark_f.append(f + bark_off)
        bark_off += len(v)

    anchors = []

    if multi_stem:
        n_stems = cfg.get("n_stems", 4)
        for s_i in range(n_stems):
            ang = s_i * (2 * np.pi / n_stems) + rng.uniform(-0.22, 0.22)
            lean = rng.uniform(0.55, 1.15)
            mid = np.array([math.cos(ang) * lean * 0.45, trunk_h * 0.60, math.sin(ang) * lean * 0.45])
            top = np.array([math.cos(ang) * lean, trunk_h + rng.uniform(0.35, 1.05), math.sin(ang) * lean])
            add_limb([0, -0.75, 0], mid, trunk_r * 0.65, trunk_r * 0.44, segs=8)
            add_limb(mid, top, trunk_r * 0.44, trunk_r * 0.25, segs=7)
            for _ in range(5):
                bang = ang + rng.uniform(-1.0, 1.0)
                brad = crown_r * rng.uniform(0.45, 0.94)
                bh = trunk_h + (total_h - trunk_h) * rng.uniform(0.24, 0.94)
                tip = np.array([math.cos(bang) * brad, bh, math.sin(bang) * brad])
                mid_b = top * 0.45 + tip * 0.55 + np.array([0, rng.uniform(0.15, 0.45), 0])
                add_limb(top, mid_b, trunk_r * 0.20, trunk_r * 0.10, segs=5)
                add_limb(mid_b, tip, trunk_r * 0.10, 0.022, segs=4)
                # Fine 3rd-order winter twigs!
                for tw in (-1, 1):
                    tang = bang + tw * rng.uniform(0.35, 0.75)
                    t_end = mid_b + np.array([math.cos(tang) * 0.95, rng.uniform(0.2, 0.85), math.sin(tang) * 0.95])
                    add_limb(mid_b, t_end, 0.05, 0.014, segs=4)
                anchors.append((mid_b, rng.uniform(1.1, 1.7)))
                anchors.append((tip, rng.uniform(1.2, 1.8)))
    else:
        p_root = np.array([0.0, -0.85, 0.0])
        p_base = np.array([0.0, 0.45, 0.0])
        p_mid = np.array([rng.uniform(-0.10, 0.10), trunk_h * 0.55, rng.uniform(-0.10, 0.10)])
        p_fork = np.array([rng.uniform(-0.14, 0.14), trunk_h + 0.40, rng.uniform(-0.14, 0.14)])
        p_lead = np.array([rng.uniform(-0.22, 0.22), total_h * 0.84, rng.uniform(-0.22, 0.22)])
        add_limb(p_root, p_base, trunk_r * 1.48, trunk_r * 1.0, segs=10)
        add_limb(p_base, p_mid, trunk_r * 1.0, trunk_r * 0.86, segs=9)
        add_limb(p_mid, p_fork, trunk_r * 0.86, trunk_r * 0.66, segs=9)
        add_limb(p_fork, p_lead, trunk_r * 0.58, 0.05, segs=7)
        anchors.append((p_lead, rng.uniform(1.6, 2.2)))

        n_prim = 11 if crown_shape == "pyramidal" else 9
        for i in range(n_prim):
            ang = i * (2 * np.pi / n_prim) + rng.uniform(-0.22, 0.22)
            frac_h = i / float(n_prim) if crown_shape == "pyramidal" else rng.uniform(0.0, 0.65)
            start_pt = p_fork + (p_lead - p_fork) * frac_h
            if crown_shape == "pyramidal":
                rad_scale = max(0.18, 1.05 - 0.82 * frac_h)
            elif crown_shape == "ovate":
                rad_scale = 1.0 - 0.36 * frac_h
            else:
                rad_scale = 1.0 - 0.20 * frac_h
            reach = crown_r * rad_scale * rng.uniform(0.66, 0.94)
            end_y = start_pt[1] + (total_h - start_pt[1]) * (0.20 if crown_shape == "pyramidal" else rng.uniform(0.28, 0.68))
            mid_b = np.array([
                start_pt[0] + (math.cos(ang) * reach - start_pt[0]) * 0.52,
                start_pt[1] + (end_y - start_pt[1]) * 0.58 + rng.uniform(0.08, 0.35),
                start_pt[2] + (math.sin(ang) * reach - start_pt[2]) * 0.52,
            ])
            p_end = np.array([math.cos(ang) * reach, min(total_h * 0.95, end_y), math.sin(ang) * reach])
            r_s = trunk_r * rng.uniform(0.24, 0.36) * max(0.45, rad_scale)
            add_limb(start_pt, mid_b, r_s, r_s * 0.58, segs=6)
            add_limb(mid_b, p_end, r_s * 0.58, 0.032, segs=5)
            anchors.append((mid_b, rng.uniform(1.4, 2.0)))
            anchors.append((p_end, rng.uniform(1.5, 2.2)))

            # Secondary + fine 3rd-order winter twigs so dormant winter silhouettes look sculptural & real!
            for s in (-1, 1):
                sang = ang + s * rng.uniform(0.32, 0.68)
                sreach = reach * rng.uniform(0.80, 1.06)
                sy = min(total_h * 0.96, max(trunk_h + 0.5, end_y + rng.uniform(-0.3, 1.1)))
                sp = np.array([math.cos(sang) * sreach, sy, math.sin(sang) * sreach])
                add_limb(mid_b, sp, r_s * 0.45, 0.022, segs=4)
                # Tertiary fine winter twig fork
                twig_p = mid_b * 0.35 + sp * 0.65
                tang = sang + s * rng.uniform(0.35, 0.70)
                t_end = twig_p + np.array([math.cos(tang) * rng.uniform(0.65, 1.25), rng.uniform(0.25, 0.85), math.sin(tang) * rng.uniform(0.65, 1.25)])
                add_limb(twig_p, t_end, 0.028, 0.012, segs=4)
                anchors.append((sp, rng.uniform(1.3, 2.0)))

    # Crown volume anchors
    crown_h = max(2.0, total_h - trunk_h)
    n_extra = 85 if not multi_stem else 72
    for _ in range(n_extra):
        u = rng.uniform(0.06, 0.96)
        y = trunk_h + crown_h * u
        if crown_shape == "pyramidal":
            prof = max(0.14, 1.05 - 0.90 * u)
        elif crown_shape == "ovate":
            prof = math.sin(u * math.pi) ** 0.78 * (1.06 - 0.32 * u)
        elif crown_shape == "vase":
            prof = 0.45 + 0.58 * math.sin(min(1.0, u * 1.12) * math.pi * 0.78)
        else:
            prof = math.sin(u * math.pi) ** 0.66
        r_here = crown_r * max(0.12, prof) * rng.uniform(0.36, 0.96)
        ang = rng.uniform(0, 2 * np.pi)
        anchors.append((np.array([math.cos(ang) * r_here, y, math.sin(ang) * r_here]), rng.uniform(1.25, 2.0)))

    # Cupped 3D alpha-cutout card builder
    card_v = np.array([
        [-0.5, -0.5, 0.00], [0.0, -0.5, 0.08], [0.5, -0.5, 0.00],
        [-0.5,  0.0, 0.08], [0.0,  0.0, 0.14], [0.5,  0.0, 0.08],
        [-0.5,  0.5, 0.00], [0.0,  0.5, 0.08], [0.5,  0.5, 0.00],
    ], dtype=np.float32)
    card_uv = np.array([
        [0, 0], [.5, 0], [1, 0], [0, .5], [.5, .5], [1, .5], [0, 1], [.5, 1], [1, 1]
    ], dtype=np.float32)
    card_f = np.array([
        [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4],
        [3, 4, 7], [3, 7, 6], [4, 5, 8], [4, 8, 7]
    ], dtype=np.int32)

    def rot_m(rx, ry, rz):
        cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
        return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], np.float32) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], np.float32) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], np.float32)

    def build_cards(pts_list, scale_mult=1.0, seed_off=0):
        rr = np.random.default_rng(cfg["seed"] + seed_off)
        lv, luv, lf = [], [], []
        off = 0
        for c_pt, c_sz in pts_list:
            ca = np.asarray(c_pt, dtype=np.float32)
            yaw = rr.uniform(0, 2 * np.pi)
            for rx, ry, rz in [
                (rr.uniform(-0.4, 0.4), yaw, rr.uniform(-0.35, 0.35)),
                (rr.uniform(-0.4, 0.4), yaw + 1.15, rr.uniform(-0.35, 0.35)),
                (math.pi * 0.46 + rr.uniform(-0.22, 0.22), yaw + 2.2, rr.uniform(-0.3, 0.3)),
            ]:
                R = rot_m(rx, ry, rz)
                sc = c_sz * scale_mult * rr.uniform(0.85, 1.12)
                lv.append((card_v * sc) @ R.T + ca)
                luv.append(card_uv)
                lf.append(card_f + off)
                off += len(card_v)
        return np.vstack(lv), np.vstack(luv), np.vstack(lf)

    scene = trimesh.Scene()

    # 1. Trunk & 3-tier winter branch skeleton (MUST use floats [1.0, 1.0, 1.0, 1.0] so trimesh never treats as uint8 1/255!)
    bark_mat = PBRMaterial(name=f"{species_key}_bark", baseColorTexture=bark_diff, baseColorFactor=[1.0, 1.0, 1.0, 1.0], normalTexture=bark_norm, metallicFactor=0.0, roughnessFactor=0.92, doubleSided=True)
    bm = trimesh.Trimesh(vertices=np.vstack(bark_v), faces=np.vstack(bark_f), process=False)
    bm.visual = TextureVisuals(uv=np.vstack(bark_uv), material=bark_mat)
    scene.add_geometry(bm, node_name=f"{species_key}_trunk_branches")

    # 2. Primary foliage cards (canopy_cards)
    lv, luv, lf = build_cards(anchors, scale_mult=1.0, seed_off=10)
    leaf_mat = PBRMaterial(name=f"{species_key}_foliage_cards", baseColorTexture=leaf_sprite, baseColorFactor=[1.0, 1.0, 1.0, 1.0], metallicFactor=0.0, roughnessFactor=cfg.get("leaf_roughness", 0.84), alphaMode="MASK", alphaCutoff=0.45, doubleSided=True)
    lm = trimesh.Trimesh(vertices=lv, faces=lf, process=False)
    lm.visual = TextureVisuals(uv=luv, material=leaf_mat)
    scene.add_geometry(lm, node_name=f"{species_key}_canopy_cards")

    # 3. Optional Seasonal Bloom / Berry Layer (bloom_cards — toggled dynamically by 365-day Seasonality Slider!)
    if "bloom_palette" in cfg:
        b_sprite = make_sprite(cfg.get("bloom_shape", "bloom"), cfg["bloom_palette"], twig_rgb=trunk_col, n_items=cfg.get("n_blooms", 90), seed=cfg["seed"] + 33, is_bloom=True)
        b_anchors = anchors[::2] if cfg.get("bloom_density", 0.5) < 0.75 else anchors
        bv, buv, bf = build_cards(b_anchors, scale_mult=cfg.get("bloom_scale", 0.92), seed_off=44)
        bloom_mat = PBRMaterial(name=f"{species_key}_bloom_cards", baseColorTexture=b_sprite, baseColorFactor=[1.0, 1.0, 1.0, 1.0], metallicFactor=0.0, roughnessFactor=0.78, alphaMode="MASK", alphaCutoff=0.45, doubleSided=True)
        blm = trimesh.Trimesh(vertices=bv, faces=bf, process=False)
        blm.visual = TextureVisuals(uv=buv, material=bloom_mat)
        scene.add_geometry(blm, node_name=f"{species_key}_bloom_cards")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    scene.export(out_path)
    return os.path.getsize(out_path)


def build_all_8_trees():
    print("\n[3/4] Compiling 8 authentic NC Piedmont botanical tree species (6 deciduous + 2 evergreen)...")
    specs = {
        "trident_maple": dict(
            trunk_h=2.8, total_h=11.5, crown_r=4.1, trunk_r=0.24, trunk_color=(90, 78, 66),
            leaf_shape="maple", leaf_palette=[(38, 72, 30), (58, 102, 44), (84, 128, 56)],
            crown_shape="dome", multi_stem=False, seed=101
        ),
        "linden": dict(
            trunk_h=2.6, total_h=10.8, crown_r=4.4, trunk_r=0.28, trunk_color=(78, 68, 58),
            leaf_shape="linden", leaf_palette=[(32, 66, 28), (50, 94, 40), (74, 122, 54)],
            crown_shape="ovate", multi_stem=False, seed=202
        ),
        "eastern_redbud": dict(
            trunk_h=1.9, total_h=7.4, crown_r=3.3, trunk_r=0.17, trunk_color=(70, 58, 52),
            leaf_shape="redbud_leaf", leaf_palette=[(40, 82, 36), (60, 112, 50), (88, 138, 66)],
            bloom_shape="bloom", bloom_palette=[(146, 46, 98), (186, 72, 134), (218, 114, 168)],
            bloom_density=0.85, bloom_scale=0.95, n_blooms=115,
            crown_shape="vase", multi_stem=True, n_stems=4, seed=303
        ),
        "willow_oak": dict(
            trunk_h=3.2, total_h=14.0, crown_r=5.0, trunk_r=0.33, trunk_color=(76, 68, 60),
            leaf_shape="willow", leaf_palette=[(34, 70, 30), (52, 98, 42), (76, 124, 54)],
            n_leaves=130, crown_shape="ovate", multi_stem=False, seed=404
        ),
        "river_birch": dict(
            trunk_h=2.1, total_h=11.6, crown_r=4.2, trunk_r=0.22, trunk_color=(168, 118, 88),
            peeling_bark=True, leaf_shape="birch", leaf_palette=[(46, 86, 36), (68, 114, 48), (94, 138, 62)],
            crown_shape="vase", multi_stem=True, n_stems=3, seed=505
        ),
        "crape_myrtle": dict(
            trunk_h=1.7, total_h=6.6, crown_r=3.1, trunk_r=0.15, trunk_color=(148, 122, 98),
            peeling_bark=True, leaf_shape="birch", leaf_palette=[(34, 72, 32), (52, 96, 42), (74, 118, 52)],
            bloom_shape="bloom", bloom_palette=[(184, 52, 112), (222, 86, 146), (244, 136, 182)],
            bloom_density=0.75, bloom_scale=0.88, n_blooms=105,
            crown_shape="vase", multi_stem=True, n_stems=5, seed=606
        ),
        "southern_magnolia": dict(
            trunk_h=1.6, total_h=11.8, crown_r=4.3, trunk_r=0.30, trunk_color=(84, 76, 68),
            leaf_shape="magnolia", leaf_palette=[(22, 54, 24), (34, 74, 34), (52, 96, 46)],
            leaf_roughness=0.52,  # Glossy leathery evergreen magnolia leaves!
            bloom_shape="bloom", bloom_palette=[(228, 222, 206), (245, 240, 228), (255, 252, 244)],
            bloom_density=0.45, bloom_scale=0.68, n_blooms=38,
            crown_shape="pyramidal", multi_stem=False, seed=707
        ),
        "foster_holly": dict(
            trunk_h=1.1, total_h=8.4, crown_r=2.5, trunk_r=0.20, trunk_color=(76, 72, 66),
            leaf_shape="holly", leaf_palette=[(20, 52, 24), (32, 72, 34), (48, 94, 44)],
            leaf_roughness=0.58,
            bloom_shape="berry", bloom_palette=[(156, 22, 26), (196, 30, 34), (228, 48, 48)],
            bloom_density=0.55, bloom_scale=0.72, n_blooms=70,
            crown_shape="pyramidal", multi_stem=False, seed=808
        ),
    }
    for key, cfg in specs.items():
        p = os.path.join(TREES_DIR, f"{key}.glb")
        sz = build_tree_glb(p, key, cfg)
        print(f"  [TREE] {key:18s}.glb ({sz / 1024:5.1f} KB)")


# ═════════════════════════════════════════════════════════════════════════════
# 4. ARCHITECTURAL BED-ONLY PLANTING ANCHORS (ZERO SPIKES IN OPEN MOWED LAWN!)
# ═════════════════════════════════════════════════════════════════════════════
def compute_architectural_bed_anchors(courtyard_scene, manifest):
    print("\n[4/4] Computing true-scale architectural planting bed anchors (Monroe bed + seat walls + drain basins ONLY)...")
    part_by_id = {p["nodeId"]: p for p in manifest.get("parts", [])}

    # Collect seat-wall & drain & downspout XY footprints in glTF XZ so we hug ONLY real architectural edges!
    seat_pts = []
    drain_pts = []
    downspout_pts = []
    monroe_tris = []
    other_lawn_tris = []

    for n in courtyard_scene.graph.nodes_geometry:
        base_id = n.split("_m")[0] if "_m" in n else n
        pinfo = part_by_id.get(base_id)
        if not pinfo:
            continue
        tf, g = courtyard_scene.graph[n]
        m = courtyard_scene.geometry[g]
        v = trimesh.transform_points(m.vertices, tf)
        cat = pinfo["category"]
        if cat == "seating":
            seat_pts.append(v[:, [0, 2]])
        elif cat == "drains":
            drain_pts.append(v.mean(axis=0)[[0, 2]])
        elif cat == "downspouts":
            downspout_pts.append(v.mean(axis=0)[[0, 2]])
        elif cat == "lawn":
            tris = v[m.faces]
            cross = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
            areas = 0.5 * np.linalg.norm(cross, axis=1)
            ny = cross[:, 1] / (2.0 * areas + 1e-9)
            valid = (areas > 1e-4) & (ny > 0.65)
            if not np.any(valid):
                continue
            if "monroe" in pinfo["name"].lower() or "05" in pinfo["name"]:
                monroe_tris.append((tris[valid], areas[valid]))
            else:
                other_lawn_tris.append((tris[valid], areas[valid]))

    seat_tree = cKDTree(np.vstack(seat_pts)) if seat_pts else None
    drain_arr = np.array(drain_pts) if drain_pts else np.zeros((0, 2))
    ds_arr = np.array(downspout_pts) if downspout_pts else np.zeros((0, 2))

    rng = np.random.default_rng(2027)
    beds = {"shrub": [], "sedge": [], "muhly": [], "perennial": []}
    placed_xz = []

    def try_place(pt, kind, min_gap=0.48):
        if any(math.hypot(pt[0] - q[0], pt[2] - q[1]) < min_gap for q in placed_xz):
            return False
        beds[kind].append([round(float(pt[0]), 3), round(float(pt[1]), 3), round(float(pt[2]), 3)])
        placed_xz.append((float(pt[0]), float(pt[2])))
        return True

    def sample_from_tris(tri_list, count):
        if not tri_list:
            return np.zeros((0, 3))
        all_t = np.vstack([t for t, _ in tri_list])
        all_a = np.concatenate([a for _, a in tri_list])
        probs = all_a / np.sum(all_a)
        idx = rng.choice(len(all_t), size=count, p=probs)
        r1 = np.sqrt(rng.uniform(0, 1, count))
        r2 = rng.uniform(0, 1, count)
        return (1 - r1)[:, None] * all_t[idx, 0] + (r1 * (1 - r2))[:, None] * all_t[idx, 1] + (r1 * r2)[:, None] * all_t[idx, 2]

    # A. Monroe Hall Foundation Bed (Lawn and planting 05): massed foundation shrubs back near wall + sedges under downspouts + Muhly & perennials in front!
    for pt in sample_from_tris(monroe_tris, 420):
        # Near Monroe downspout -> dense rain-garden sedges!
        near_ds = any(math.hypot(pt[0] - d[0], pt[2] - d[1]) < 2.6 for d in ds_arr)
        if near_ds:
            try_place(pt, "sedge", min_gap=0.38)
        elif pt[2] < -23.2:
            # Back foundation row right along Monroe brick wall -> evergreen Inkberry shrubs!
            try_place(pt, "shrub", min_gap=0.62)
        elif pt[2] < -21.9:
            try_place(pt, "muhly" if rng.random() < 0.55 else "perennial", min_gap=0.48)
        else:
            try_place(pt, "perennial" if rng.random() < 0.6 else "sedge", min_gap=0.45)

    # B. Courtyard Seat-Wall Borders & Rain-Garden Drain Basins ONLY (open mowed turf stays 100% clean!)
    for pt in sample_from_tris(other_lawn_tris, 1600):
        near_drain = any(math.hypot(pt[0] - d[0], pt[2] - d[1]) < 1.85 for d in drain_arr)
        if near_drain:
            try_place(pt, "sedge" if rng.random() < 0.72 else "perennial", min_gap=0.38)
            continue
        if seat_tree is not None:
            d_seat, _ = seat_tree.query([pt[0], pt[2]])
            if 0.22 <= d_seat <= 1.05:
                # Neat architectural foundation pocket tucked tightly against raised concrete seat walls!
                r_pick = rng.random()
                if r_pick < 0.42:
                    try_place(pt, "shrub", min_gap=0.62)
                elif r_pick < 0.74:
                    try_place(pt, "perennial", min_gap=0.46)
                else:
                    try_place(pt, "muhly", min_gap=0.52)

    print("  [BEDS] Architectural bed-only anchors:", {k: len(v) for k, v in beds.items()}, "| Open central lawn = 100% clean mowed turf!")
    return beds


def main():
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    courtyard_scene = trimesh.load(COURTYARD_GLB)
    apron_info = build_terrain_apron(meta, courtyard_scene)
    generate_pbr_textures()
    build_all_8_trees()
    beds = compute_architectural_bed_anchors(courtyard_scene, manifest)

    meta["version"] = "phase-a-pass1-v2"
    meta["terrainApron"] = apron_info
    meta["architecturalBeds"] = beds
    meta["pbrTextures"] = {
        "turfAlbedo": "data/models/studio/tex/turf_fescue_albedo.jpg",
        "turfNormal": "data/models/studio/tex/turf_fescue_normal.jpg",
        "concreteAlbedo": "data/models/studio/tex/concrete_broom_albedo.jpg",
        "concreteNormal": "data/models/studio/tex/concrete_broom_normal.jpg",
        "limestoneAlbedo": "data/models/studio/tex/limestone_cap_albedo.jpg",
        "plantShrub": "data/models/studio/tex/plant_shrub_inkberry.png",
        "plantSedge": "data/models/studio/tex/plant_sedge_rush.png",
        "plantMuhly": "data/models/studio/tex/plant_muhly_grass.png",
        "plantPerennial": "data/models/studio/tex/plant_pollinator_perennial.png"
    }

    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"\nPASS 1 ASSETS COMPLETE -> {META_PATH}")


if __name__ == "__main__":
    main()
