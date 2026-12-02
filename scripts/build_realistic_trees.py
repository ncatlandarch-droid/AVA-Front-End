"""
build_realistic_trees.py — Photorealistic Alpha-Cutout Botanical 3D Tree Generator (.glb)
Replaces solid-sphere proxies with real architectural Lumion/Twinmotion-style glTF 2.0 trees:
  - Furrowed bark photographic texture + normal map on organic branching trunks & limbs
  - 512x512 RGBA botanical leaf-branchlet sprites (alphaMode="MASK", alphaCutoff=0.45)
    with individually drawn species-accurate leaves, veins, twigs, and open sky gaps
  - Crossed, gently curved 3D foliage cards arranged along real scaffold & secondary branches

Think! Design and Planning, LLC — AVA V.4 Open-Core Digital Twin Pipeline
"""

import os
import json
import math
import struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
OUT_TREES_DIR = os.path.join(AVA_ROOT, "data", "models", "trees")
PREVIEW_DIR = r"C:\Users\Chris\.gemini\antigravity\brain\480905f8-d8d9-4bb1-98c6-115e84474478\scratch\tree_sprites"


def make_bark_textures(base_rgb=(82, 70, 58), size=256, seed=17):
    """Synthesize realistic vertically furrowed tree bark diffuse + normal maps."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    # Vertical bark fissures (high X frequency, low Y frequency with organic meander)
    meander = 0.04 * np.sin(y * 12.0 + x * 6.0) + 0.02 * np.cos(y * 25.0 - x * 10.0)
    ridges = (
        0.45 * np.sin((x + meander) * 44.0)
        + 0.30 * np.sin((x - meander * 1.4) * 92.0 + 1.3)
        + 0.25 * np.cos((x + meander * 0.7) * 165.0 + y * 14.0)
    )
    fine = rng.normal(0.0, 0.18, (size, size)).astype(np.float32)
    hmap = np.clip(0.5 + 0.32 * ridges + fine, 0.0, 1.0)

    # Diffuse RGB with dark fissures and warm sunlit bark ridges
    r = np.clip(base_rgb[0] * (0.55 + 0.85 * hmap), 0, 255)
    g = np.clip(base_rgb[1] * (0.55 + 0.85 * hmap), 0, 255)
    b = np.clip(base_rgb[2] * (0.55 + 0.85 * hmap), 0, 255)
    diffuse = Image.fromarray(np.stack([r, g, b], axis=-1).astype(np.uint8), mode="RGB")

    # Sobel normal map
    gx = (np.roll(hmap, -1, 1) - np.roll(hmap, 1, 1)) * 2.2
    gy = (np.roll(hmap, -1, 0) - np.roll(hmap, 1, 0)) * 1.2
    nz = np.ones_like(gx)
    n = np.sqrt(gx * gx + gy * gy + nz * nz) + 1e-8
    nrgb = np.stack([((-gx / n) * 0.5 + 0.5) * 255, ((-gy / n) * 0.5 + 0.5) * 255, ((nz / n) * 0.5 + 0.5) * 255], axis=-1)
    normal = Image.fromarray(np.clip(nrgb, 0, 255).astype(np.uint8), mode="RGB")
    return diffuse, normal


def draw_leaf_shape(draw, cx, cy, length, width, angle, color_rgb, species="maple", vein_rgb=None):
    """Draw a crisp species-accurate botanical leaf with central midrib."""
    ca, sa = math.cos(angle), math.sin(angle)

    def rot(px, py):
        return (cx + px * ca - py * sa, cy + px * sa + py * ca)

    if species == "maple":
        # Authentic 3-lobed Trident Maple leaf silhouette
        pts_local = [
            (0.0, 0.0),
            (length * 0.25, -width * 0.42),
            (length * 0.58, -width * 0.62),  # left lobe tip
            (length * 0.50, -width * 0.26),
            (length * 1.00, 0.0),            # center lobe tip
            (length * 0.50, width * 0.26),
            (length * 0.58, width * 0.62),   # right lobe tip
            (length * 0.25, width * 0.42),
        ]
    elif species == "linden":
        # Heart-shaped (cordate) Linden leaf silhouette
        pts_local = [
            (0.0, 0.0),
            (-length * 0.08, -width * 0.34),
            (length * 0.20, -width * 0.56),
            (length * 0.58, -width * 0.48),
            (length * 1.00, 0.0),
            (length * 0.58, width * 0.48),
            (length * 0.20, width * 0.56),
            (-length * 0.08, width * 0.34),
        ]
    elif species == "redbud":
        # Delicate Eastern Redbud blossom cluster + tiny heart-leaf buds
        pts_local = [
            (0.0, 0.0),
            (length * 0.25, -width * 0.55),
            (length * 0.72, -width * 0.52),
            (length * 1.00, -width * 0.12),
            (length * 0.85, 0.0),
            (length * 1.00, width * 0.12),
            (length * 0.72, width * 0.52),
            (length * 0.25, width * 0.55),
        ]
    else:
        # Slender lance-shaped Willow Oak leaf
        pts_local = [
            (0.0, 0.0),
            (length * 0.25, -width * 0.22),
            (length * 0.60, -width * 0.20),
            (length * 1.00, 0.0),
            (length * 0.60, width * 0.20),
            (length * 0.25, width * 0.22),
        ]

    poly = [rot(px, py) for px, py in pts_local]
    draw.polygon(poly, fill=(color_rgb[0], color_rgb[1], color_rgb[2], 255))
    # Subtle darker botanical midrib vein
    if vein_rgb is None:
        vein_rgb = (max(0, color_rgb[0] - 24), max(0, color_rgb[1] - 24), max(0, color_rgb[2] - 20))
    draw.line([rot(0.0, 0.0), rot(length * 0.86, 0.0)], fill=(vein_rgb[0], vein_rgb[1], vein_rgb[2], 220), width=1)


def make_leaf_spray_sprite(species_key, palette, twig_rgb=(74, 58, 44), size=512, seed=42):
    """Paint a rich, airy, photorealistic RGBA botanical branchlet sprite with 70-110 individual leaves & twigs."""
    rng = np.random.default_rng(seed)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    # Draw delicate woody central stem & 5 radiating side twigs
    cx, cy_base = size * 0.50, size * 0.90
    stem_pts = [
        (cx, cy_base),
        (cx + rng.uniform(-14, 14), size * 0.64),
        (cx + rng.uniform(-18, 18), size * 0.38),
        (cx + rng.uniform(-14, 14), size * 0.16),
    ]
    for k in range(len(stem_pts) - 1):
        draw.line([stem_pts[k], stem_pts[k + 1]], fill=(twig_rgb[0], twig_rgb[1], twig_rgb[2], 255), width=max(2, 6 - k))

    twig_segments = []
    for k in range(len(stem_pts) - 1):
        twig_segments.append((stem_pts[k], stem_pts[k + 1]))

    # Side branchlets spreading out organically inside a circular/oval airy spray
    for side in (-1, 1):
        for frac, reach, lift in [(0.25, 0.34, 0.14), (0.48, 0.38, 0.22), (0.72, 0.28, 0.20)]:
            sx = cx + rng.uniform(-8, 8)
            sy = cy_base - frac * (size * 0.72)
            ex = sx + side * reach * size * rng.uniform(0.85, 1.1)
            ey = sy - lift * size * rng.uniform(0.8, 1.2)
            mx = (sx + ex) * 0.5 + rng.uniform(-10, 10)
            my = (sy + ey) * 0.5 + rng.uniform(-10, 10)
            draw.line([(sx, sy), (mx, my), (ex, ey)], fill=(twig_rgb[0], twig_rgb[1], twig_rgb[2], 255), width=3)
            twig_segments.append(((sx, sy), (mx, my)))
            twig_segments.append(((mx, my), (ex, ey)))

    shape_mode = {
        "trident_maple": "maple",
        "linden": "linden",
        "eastern_redbud": "redbud",
        "willow_oak": "willow",
    }.get(species_key, "maple")

    n_leaves = 135 if shape_mode == "willow" else (115 if shape_mode == "redbud" else 92)
    # Paint leaves back-to-front (darker shaded leaves first, sunlit brighter leaves on top!)
    for i in range(n_leaves):
        (p0, p1) = twig_segments[int(rng.integers(0, len(twig_segments)))]
        t = rng.uniform(0.08, 1.0)
        bx = p0[0] + (p1[0] - p0[0]) * t + rng.normal(0.0, size * 0.055)
        by = p0[1] + (p1[1] - p0[1]) * t + rng.normal(0.0, size * 0.055)
        # Keep cleanly inside texture borders so edge alpha is always 0 (no rectangular card box!)
        if bx < 42 or bx > size - 42 or by < 42 or by > size - 42:
            continue
        ang = math.atan2(by - cy_base, bx - cx) + rng.uniform(-1.1, 1.1)
        if shape_mode == "willow":
            L = rng.uniform(44, 68)
            W = rng.uniform(18, 28)
        elif shape_mode == "redbud":
            L = rng.uniform(26, 44)
            W = rng.uniform(22, 36)
        else:
            L = rng.uniform(42, 68)
            W = rng.uniform(34, 56)

        # Pick shaded-to-sunlit color progression (back -> front)
        layer_frac = i / float(n_leaves)
        if layer_frac < 0.30:
            col = palette[0]  # deep shade green
        elif layer_frac < 0.72:
            col = palette[1]  # natural midtone
        else:
            col = palette[2]  # sunlit outer leaves
        # Natural per-leaf organic variation
        jitter = rng.integers(-10, 11, 3)
        c_rgb = tuple(int(np.clip(col[k] + jitter[k], 12, 245)) for k in range(3))
        draw_leaf_shape(draw, bx, by, L, W, ang, c_rgb, species=shape_mode)

    # Dilate RGB color outward into transparent pixels (alpha bleed) so bilinear mipmaps NEVER get black fringes!
    arr = np.asarray(img, dtype=np.uint8).copy()
    alpha = arr[:, :, 3]
    # Compute mean foliage color for transparent background bleed
    opaque = alpha > 128
    if np.any(opaque):
        mean_rgb = arr[opaque][:, :3].mean(axis=0).astype(np.uint8)
        mask_empty = alpha == 0
        arr[mask_empty, 0] = mean_rgb[0]
        arr[mask_empty, 1] = mean_rgb[1]
        arr[mask_empty, 2] = mean_rgb[2]
    return Image.fromarray(arr, mode="RGBA")


def build_realistic_botanical_tree_glb(
    out_path,
    species_key,
    trunk_h=2.8,
    total_h=11.0,
    crown_r=4.2,
    trunk_r_base=0.25,
    trunk_color=(82, 70, 58),
    leaf_palette=None,
    crown_shape="dome",
    multi_stem=False,
    seed=101
):
    """Build a photorealistic alpha-cutout crossed-card botanical 3D tree (.glb) in glTF Y-up meters."""
    rng = np.random.default_rng(seed)
    if leaf_palette is None:
        leaf_palette = [(36, 68, 28), (54, 96, 40), (80, 124, 54)]

    bark_diff, bark_norm = make_bark_textures(trunk_color, size=256, seed=seed)
    leaf_sprite = make_leaf_spray_sprite(species_key, leaf_palette, twig_rgb=trunk_color, size=512, seed=seed + 5)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    leaf_sprite.save(os.path.join(PREVIEW_DIR, f"{species_key}_sprite.png"))

    def make_tapered_limb(p0, p1, r0, r1, segs=9, v0=0.0, v1=1.0):
        p0 = np.asarray(p0, dtype=np.float64)
        p1 = np.asarray(p1, dtype=np.float64)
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
        uv0 = np.stack([u_vals, np.full_like(u_vals, v0)], axis=-1)
        uv1 = np.stack([u_vals, np.full_like(u_vals, v1)], axis=-1)
        uvs = np.vstack([uv0, uv1])
        faces = []
        stride = segs + 1
        for i in range(segs):
            faces.append([i, i + 1, stride + i + 1])
            faces.append([i, stride + i + 1, stride + i])
        return verts, uvs, np.array(faces, dtype=np.int32)

    bark_v, bark_uv, bark_f = [], [], []
    bark_off = 0

    def add_limb(p0, p1, r0, r1, segs=8):
        nonlocal bark_off
        L = float(np.linalg.norm(np.asarray(p1) - np.asarray(p0)))
        res = make_tapered_limb(p0, p1, r0, r1, segs=segs, v0=0.0, v1=max(0.4, L * 0.7))
        if res is None:
            return
        v, uv, f = res
        bark_v.append(v); bark_uv.append(uv); bark_f.append(f + bark_off)
        bark_off += len(v)

    branch_anchors = []

    if multi_stem:
        n_stems = 4
        for s_i in range(n_stems):
            ang = s_i * (2 * np.pi / n_stems) + rng.uniform(-0.25, 0.25)
            lean = rng.uniform(0.55, 1.05)
            mid = np.array([math.cos(ang) * lean * 0.48, trunk_h * 0.62, math.sin(ang) * lean * 0.48])
            top = np.array([math.cos(ang) * lean, trunk_h + rng.uniform(0.3, 0.9), math.sin(ang) * lean])
            add_limb([0, -0.75, 0], mid, trunk_r_base * 0.68, trunk_r_base * 0.44, segs=8)
            add_limb(mid, top, trunk_r_base * 0.44, trunk_r_base * 0.24, segs=7)
            for b_i in range(5):
                bang = ang + rng.uniform(-0.95, 0.95)
                brad = crown_r * rng.uniform(0.42, 0.92)
                bh = trunk_h + (total_h - trunk_h) * rng.uniform(0.22, 0.92)
                tip = np.array([math.cos(bang) * brad, bh, math.sin(bang) * brad])
                add_limb(top, tip, trunk_r_base * 0.18, 0.035, segs=6)
                branch_anchors.append((top * 0.45 + tip * 0.55, rng.uniform(1.2, 1.8)))
                branch_anchors.append((tip, rng.uniform(1.3, 2.0)))
    else:
        # Organic curved trunk with deep root flare (-0.85m so slopes never leave floating trunks)
        p_root = np.array([0.0, -0.85, 0.0])
        p_base = np.array([0.0, 0.45, 0.0])
        p_mid  = np.array([rng.uniform(-0.10, 0.10), trunk_h * 0.55, rng.uniform(-0.10, 0.10)])
        p_fork = np.array([rng.uniform(-0.14, 0.14), trunk_h + 0.45, rng.uniform(-0.14, 0.14)])
        p_lead = np.array([rng.uniform(-0.25, 0.25), total_h * 0.80, rng.uniform(-0.25, 0.25)])
        add_limb(p_root, p_base, trunk_r_base * 1.48, trunk_r_base * 1.0, segs=10)
        add_limb(p_base, p_mid,  trunk_r_base * 1.0,  trunk_r_base * 0.86, segs=9)
        add_limb(p_mid,  p_fork, trunk_r_base * 0.86, trunk_r_base * 0.68, segs=9)
        add_limb(p_fork, p_lead, trunk_r_base * 0.58, 0.06, segs=7)
        branch_anchors.append((p_lead, rng.uniform(1.8, 2.5)))

        # 9 primary scaffold branches + 18 secondary sub-branches reaching cleanly out into crown
        n_prim = 9
        for i in range(n_prim):
            ang = i * (2 * np.pi / n_prim) + rng.uniform(-0.22, 0.22)
            frac_h = rng.uniform(0.0, 0.62)
            start_pt = p_fork + (p_lead - p_fork) * frac_h
            rad_scale = (1.0 - 0.35 * frac_h) if crown_shape == "ovate" else (1.0 - 0.20 * frac_h)
            reach = crown_r * rad_scale * rng.uniform(0.62, 0.90)
            end_y = trunk_h + (total_h - trunk_h) * rng.uniform(0.24 + 0.32 * frac_h, 0.86)
            mid_bend = np.array([
                start_pt[0] + (math.cos(ang) * reach - start_pt[0]) * 0.52,
                start_pt[1] + (end_y - start_pt[1]) * 0.58 + rng.uniform(0.1, 0.45),
                start_pt[2] + (math.sin(ang) * reach - start_pt[2]) * 0.52,
            ])
            p_end = np.array([math.cos(ang) * reach, end_y, math.sin(ang) * reach])
            r_start = trunk_r_base * rng.uniform(0.26, 0.38)
            add_limb(start_pt, mid_bend, r_start, r_start * 0.62, segs=6)
            add_limb(mid_bend, p_end, r_start * 0.62, 0.045, segs=5)
            branch_anchors.append((mid_bend, rng.uniform(1.5, 2.2)))
            branch_anchors.append((p_end, rng.uniform(1.6, 2.4)))

            for s in (-1, 1):
                sang = ang + s * rng.uniform(0.32, 0.65)
                sreach = reach * rng.uniform(0.82, 1.05)
                sy = min(total_h * 0.94, max(trunk_h + 0.85, end_y + rng.uniform(-0.35, 1.05)))
                sp = np.array([math.cos(sang) * sreach, sy, math.sin(sang) * sreach])
                add_limb(mid_bend, sp, r_start * 0.50, 0.03, segs=5)
                branch_anchors.append((sp, rng.uniform(1.4, 2.2)))

    # Add crown volume anchors for natural airy silhouette (never a solid wall — sky peeks through!)
    crown_h = max(2.0, total_h - trunk_h)
    n_extra = 95 if not multi_stem else 78
    for _ in range(n_extra):
        u = rng.uniform(0.10, 0.96)
        y = trunk_h + crown_h * u
        if crown_shape == "ovate":
            prof = math.sin(u * math.pi) ** 0.78 * (1.06 - 0.32 * u)
        elif crown_shape == "vase":
            prof = 0.45 + 0.58 * math.sin(min(1.0, u * 1.12) * math.pi * 0.78)
        else:
            prof = math.sin(u * math.pi) ** 0.66
        r_here = crown_r * max(0.14, prof) * rng.uniform(0.38, 0.96)
        ang = rng.uniform(0, 2 * np.pi)
        c = np.array([math.cos(ang) * r_here, y, math.sin(ang) * r_here])
        branch_anchors.append((c, rng.uniform(1.35, 2.15)))

    # Build crossed, gently cupped 3D alpha-cutout botanical leaf cards (3 intersecting planes per cluster!)
    # Each card is a 2x2 slightly curved quad (9 verts, 8 tris) so sunlight catches gentle 3D curvature!
    card_v_base = np.array([
        [-0.5, -0.5,  0.00], [ 0.0, -0.5,  0.08], [ 0.5, -0.5,  0.00],
        [-0.5,  0.0,  0.08], [ 0.0,  0.0,  0.14], [ 0.5,  0.0,  0.08],
        [-0.5,  0.5,  0.00], [ 0.0,  0.5,  0.08], [ 0.5,  0.5,  0.00],
    ], dtype=np.float32)
    card_uv_base = np.array([
        [0.0, 0.0], [0.5, 0.0], [1.0, 0.0],
        [0.0, 0.5], [0.5, 0.5], [1.0, 0.5],
        [0.0, 1.0], [0.5, 1.0], [1.0, 1.0],
    ], dtype=np.float32)
    card_f_base = np.array([
        [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4],
        [3, 4, 7], [3, 7, 6], [4, 5, 8], [4, 8, 7],
    ], dtype=np.int32)

    leaf_v, leaf_uv, leaf_f = [], [], []
    leaf_off = 0

    def rot_matrix(rx, ry, rz):
        cx, sx = math.cos(rx), math.sin(rx)
        cy, sy = math.cos(ry), math.sin(ry)
        cz, sz = math.cos(rz), math.sin(rz)
        Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], dtype=np.float32)
        Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], dtype=np.float32)
        Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], dtype=np.float32)
        return Ry @ Rx @ Rz

    for c_pt, card_sz in branch_anchors:
        c_arr = np.asarray(c_pt, dtype=np.float32)
        base_yaw = rng.uniform(0, 2 * np.pi)
        # 3 crossed planes (2 vertical-tilted + 1 canopy-horizontal umbrella) -> lush from side AND top-down!
        orientations = [
            (rng.uniform(-0.42, 0.42), base_yaw, rng.uniform(-0.35, 0.35)),
            (rng.uniform(-0.42, 0.42), base_yaw + 1.15 + rng.uniform(-0.2, 0.2), rng.uniform(-0.35, 0.35)),
            (math.pi * 0.46 + rng.uniform(-0.25, 0.25), base_yaw + 2.2, rng.uniform(-0.3, 0.3)),
        ]
        for rx, ry, rz in orientations:
            R = rot_matrix(rx, ry, rz)
            sc = card_sz * rng.uniform(0.85, 1.15)
            v = (card_v_base * sc) @ R.T + c_arr
            leaf_v.append(v)
            leaf_uv.append(card_uv_base)
            leaf_f.append(card_f_base + leaf_off)
            leaf_off += len(v)

    scene = trimesh.Scene()

    # Bark mesh (textured furrowed bark + normal map + proper UVs)
    bark_mat = PBRMaterial(
        name=f"{species_key}_bark",
        baseColorTexture=bark_diff,
        baseColorFactor=[1.0, 1.0, 1.0, 1.0],
        normalTexture=bark_norm,
        metallicFactor=0.0,
        roughnessFactor=0.92,
        doubleSided=True
    )
    bm = trimesh.Trimesh(vertices=np.vstack(bark_v), faces=np.vstack(bark_f), process=False)
    bm.visual = TextureVisuals(uv=np.vstack(bark_uv), material=bark_mat)
    scene.add_geometry(bm, node_name=f"{species_key}_trunk_branches")

    # Alpha-cutout crossed-card botanical foliage mesh (alphaMode="MASK", alphaCutoff=0.45)
    leaf_mat = PBRMaterial(
        name=f"{species_key}_foliage_cards",
        baseColorTexture=leaf_sprite,
        baseColorFactor=[1.0, 1.0, 1.0, 1.0],
        metallicFactor=0.0,
        roughnessFactor=0.86,
        alphaMode="MASK",
        alphaCutoff=0.45,
        doubleSided=True
    )
    lm = trimesh.Trimesh(vertices=np.vstack(leaf_v), faces=np.vstack(leaf_f), process=False)
    lm.visual = TextureVisuals(uv=np.vstack(leaf_uv), material=leaf_mat)
    scene.add_geometry(lm, node_name=f"{species_key}_canopy_cards")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    scene.export(out_path)
    return os.path.getsize(out_path)


def restore_tight_v13_clip_polygon():
    """Ensure ic-v13-manifest.json clipPolygon stays strictly INSIDE ic-v13-pbr.glb (zero uncovered sunken holes!)."""
    from shapely.geometry import box, Polygon
    from shapely.ops import unary_union
    from pyproj import Transformer

    mf_path = os.path.join(AVA_ROOT, "data", "models", "ic-v13-manifest.json")
    mf = json.load(open(mf_path, "r", encoding="utf-8"))
    s = trimesh.load(os.path.join(AVA_ROOT, mf["glbUrl"]))

    # Collect ground/walk/seating/lawn/covered vertices in glTF ENU (X=East, Z=-North)
    xy_pts = []
    for gname, geom in s.geometry.items():
        if any(k in gname for k in ("lawn", "walks", "covered", "seating", "stairs", "equipment")):
            v = np.asarray(geom.vertices, dtype=np.float64)
            # glTF X=East, -Z=North
            xy_pts.append(np.stack([v[:, 0], -v[:, 2]], axis=-1))
    all_en = np.vstack(xy_pts)

    # Convert back to exact WGS84 (lat, lng) using origin + ENU
    o = mf["origin"]
    o_lat, o_lng = o["lat"], o["lng"]
    cos_lat = math.cos(math.radians(o_lat))

    cell = 0.60
    gx = np.floor(all_en[:, 0] / cell).astype(np.int32)
    gy = np.floor(all_en[:, 1] / cell).astype(np.int32)
    boxes = [box(cx * cell, cy * cell, (cx + 1) * cell, (cy + 1) * cell) for cx, cy in set(zip(gx.tolist(), gy.tolist()))]
    u = unary_union(boxes)
    if u.geom_type == "MultiPolygon":
        u = max(u.geoms, key=lambda g: g.area)
    # Inset strictly -0.40 m INSIDE v13 outer ground edge so ZERO uncovered ground gap can ever show!
    tight = Polygon(u.exterior.coords).buffer(-0.40).simplify(0.40, preserve_topology=True)
    if tight.geom_type == "MultiPolygon":
        tight = max(tight.geoms, key=lambda g: g.area)
    coords = list(tight.exterior.coords)[:-1]
    if not tight.exterior.is_ccw:
        coords = list(reversed(coords))

    clip_ll = []
    for e_m, n_m in coords:
        lat = o_lat + n_m / 111320.0
        lng = o_lng + e_m / (111320.0 * cos_lat)
        clip_ll.append([round(lng, 7), round(lat, 7)])

    mf["clipPolygon"] = clip_ll
    # Lift defaultElevM slightly (+0.45 m) so v13 walkways sit crisp and flush with surrounding Pix4D curb
    mf["origin"]["defaultElevM"] = 205.45
    with open(mf_path, "w", encoding="utf-8") as f:
        json.dump(mf, f, indent=2)
    print(f"Restored strict tight v13 clipPolygon ({len(clip_ll)} vertices, area={tight.area * 10.7639:.1f} ft², defaultElevM=205.45m)")


def main():
    specs = [
        ("trident_maple", dict(
            trunk_h=2.8, total_h=11.5, crown_r=4.1, trunk_r_base=0.24,
            trunk_color=(86, 74, 62),
            leaf_palette=[(38, 72, 30), (58, 102, 44), (86, 130, 58)],
            crown_shape="dome", multi_stem=False, seed=101
        )),
        ("linden", dict(
            trunk_h=2.6, total_h=10.8, crown_r=4.4, trunk_r_base=0.28,
            trunk_color=(78, 68, 58),
            leaf_palette=[(32, 66, 28), (50, 94, 40), (74, 122, 54)],
            crown_shape="ovate", multi_stem=False, seed=202
        )),
        ("eastern_redbud", dict(
            trunk_h=1.9, total_h=7.4, crown_r=3.3, trunk_r_base=0.17,
            trunk_color=(72, 58, 52),
            leaf_palette=[(124, 46, 82), (164, 72, 114), (198, 108, 148)],
            crown_shape="vase", multi_stem=True, seed=303
        )),
        ("willow_oak", dict(
            trunk_h=3.2, total_h=14.0, crown_r=5.0, trunk_r_base=0.33,
            trunk_color=(76, 68, 60),
            leaf_palette=[(34, 70, 30), (52, 98, 42), (76, 124, 54)],
            crown_shape="ovate", multi_stem=False, seed=404
        )),
    ]
    for key, kw in specs:
        out_p = os.path.join(OUT_TREES_DIR, f"{key}.glb")
        sz = build_realistic_botanical_tree_glb(out_p, key, **kw)
        print(f"  [REALISTIC TREE GLB] {key}.glb ({sz / 1024:.1f} KB)")
    restore_tight_v13_clip_polygon()


if __name__ == "__main__":
    main()
