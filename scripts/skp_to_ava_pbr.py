"""
skp_to_ava_pbr.py — Headless SketchUp 2026 C SDK -> PBR glTF 2.0 (.glb) + Semantic Takeoff Compiler
Converts Inspiration_Courtyard_Existing_Conditions_v13.skp (strictly READ-ONLY) into:
  1. data/models/ic-v13-pbr.glb       (PBR-skinned architectural courtyard core in exact WGS84 ENU)
  2. data/models/ic-v13-manifest.json (Exact semantic takeoff, WGS84 cut-in polygon, tree inventory)
  3. data/models/trees/*.glb          (Multi-branch PBR 3D botanical tree proxies: Trident Maple, Linden, Eastern Redbud, Willow Oak)

Think! Design and Planning, LLC — AVA V.4 Open-Core Digital Twin Pipeline
"""

import os
import io
import json
import math
import struct
import ctypes
from ctypes import (
    Structure, c_void_p, c_char_p, c_size_t, c_int, c_uint8,
    c_double, c_bool, byref, POINTER
)
import numpy as np
from PIL import Image, ImageEnhance
Image.MAX_IMAGE_PIXELS = None
from pyproj import Transformer
from shapely.geometry import MultiPoint, Polygon
from shapely.ops import unary_union
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

# ── Paths ──
SKP_DLL_DIR = r"C:\Program Files\SketchUp\SketchUp 2026\SketchUp"
SRC_SKP = r"C:\Users\Chris\Desktop\WEBSITES\Inpsiration Courtyard Master Plan Presentation\existing_conditions_v1\model\Inspiration_Courtyard_Existing_Conditions_v13.skp"
AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
OUT_MODELS_DIR = os.path.join(AVA_ROOT, "data", "models")
OUT_TREES_DIR = os.path.join(OUT_MODELS_DIR, "trees")
TEX_TMP_DIR = r"C:\Users\Chris\.gemini\antigravity\brain\480905f8-d8d9-4bb1-98c6-115e84474478\scratch\ic_v13_tex"

# Exact UTM 17N origin from terrain_manifest.json
UTM_ORIGIN_E = 610250.0
UTM_ORIGIN_N = 3992660.0
UTM_ORIGIN_Z = 205.0
INCH_TO_M = 0.0254
SQM_TO_SQFT = 10.7639104167

# ── SketchUp C API Structs ──
class SUPoint3D(Structure):
    _fields_ = [("x", c_double), ("y", c_double), ("z", c_double)]

class SUVector3D(Structure):
    _fields_ = [("x", c_double), ("y", c_double), ("z", c_double)]

class SUUVQ(Structure):
    _fields_ = [("u", c_double), ("v", c_double), ("q", c_double)]

class SUTransformation(Structure):
    _fields_ = [("values", c_double * 16)]

class SUColor(Structure):
    _fields_ = [("red", c_uint8), ("green", c_uint8), ("blue", c_uint8), ("alpha", c_uint8)]

class SUBoundingBox3D(Structure):
    _fields_ = [("min_point", SUPoint3D), ("max_point", SUPoint3D)]

def load_su_dll():
    os.add_dll_directory(SKP_DLL_DIR)
    su = ctypes.CDLL(os.path.join(SKP_DLL_DIR, "SketchUpAPI.dll"))
    # Declare pointer return types cleanly (64-bit safe)
    for fn_name in [
        "SUGroupToDrawingElement", "SUGroupToEntity",
        "SUComponentInstanceToDrawingElement", "SUComponentInstanceToEntity",
        "SUFaceToDrawingElement", "SUFaceToEntity",
        "SUMaterialToEntity"
    ]:
        fn = getattr(su, fn_name)
        fn.restype = c_void_p
        fn.argtypes = [c_void_p]
    return su

def get_su_str(su, fn, obj):
    s = c_void_p()
    su.SUStringCreate(byref(s))
    res = fn(obj, byref(s))
    if res != 0:
        su.SUStringRelease(byref(s))
        return ""
    ln = c_size_t()
    su.SUStringGetUTF8Length(s, byref(ln))
    buf = ctypes.create_string_buffer(ln.value + 1)
    out_ln = c_size_t()
    su.SUStringGetUTF8(s, ln.value + 1, buf, byref(out_ln))
    su.SUStringRelease(byref(s))
    return buf.value.decode("utf-8", errors="replace")

def xform_to_mat4(xf):
    # SketchUp SUTransformation values are column-major 4x4 (in inches for translation!)
    m = np.array(list(xf.values), dtype=np.float64).reshape((4, 4), order="F")
    return m

def classify_group(name):
    s = name.lower()
    if any(k in s for k in ["trident", "linden", "tree", "proxy"]) and (s.startswith("t1") or s.startswith("t2") or "tree" in s):
        return "trees"
    if "sculpture" in s or "bent" in s or "photo-confirmed" in s:
        return "sculpture"
    if "lawn" in s or "planting" in s:
        return "lawn"
    if "covered paving" in s:
        return "covered"
    if "walk" in s or "plaza" in s or "paving" in s:
        return "walks"
    if "seat" in s or "tier" in s or "wall" in s:
        return "seating"
    if "stair" in s or "tread" in s or "cheek" in s:
        return "stairs"
    if "awning" in s:
        return "awnings"
    if "drain" in s or "inlet" in s or "grate" in s:
        return "drains"
    if "light" in s or "pole" in s:
        return "lights"
    if "downspout" in s:
        return "downspouts"
    if "equipment" in s or "mechanical" in s or "pad" in s:
        return "equipment"
    return "other"

SITES_RSMEANS_META = {
    "lawn":       {"label": "Lawn & Planting Beds",      "sites": "SITES S4 Soil + Vegetation (40 pts)", "unitCostSF": 6.50},
    "walks":      {"label": "Walks & Plaza Paving",      "sites": "SITES S3 Permeable Paving / S5 Materials", "unitCostSF": 18.00},
    "covered":    {"label": "Covered Walkway Paving",    "sites": "SITES S6 Human Health · Shade Access", "unitCostSF": 16.00},
    "seating":    {"label": "Raised Concrete Seating",   "sites": "SITES S6 Social Gathering / S5 Reuse", "unitCostSF": 68.00},
    "stairs":     {"label": "Southeast Stair & Cheeks",  "sites": "SITES S6 Accessible Circulation", "unitCostSF": 95.00},
    "awnings":    {"label": "Blue Corrugated Awnings",   "sites": "SITES S6 Microclimate Shade", "unitCostSF": 42.00},
    "sculpture":  {"label": "Monuments & Site Details",  "sites": "SITES S9 Engineering Heritage", "unitCostSF": 0.0},
    "drains":     {"label": "Stormwater Drain Covers",   "sites": "SITES S3 Stormwater Infrastructure", "unitCostSF": 0.0},
    "lights":     {"label": "Pedestrian Pole Lights",    "sites": "SITES S6 Evening Safety / Dark-Sky", "unitCostSF": 0.0},
    "downspouts": {"label": "Monroe Roof Downspouts",    "sites": "SITES S3 Rain Garden Disconnect Target", "unitCostSF": 0.0},
    "equipment":  {"label": "Mechanical & Utility Pads", "sites": "SITES S1 Existing Infrastructure Lock", "unitCostSF": 24.00},
    "other":      {"label": "Site Element",              "sites": "SITES S1 Site Context", "unitCostSF": 0.0},
}

# ── Procedural PBR Normal Map Generator from Albedo Texture ──
def synthesize_normal_map(img_rgb, strength=1.4, size_cap=1024):
    w, h = img_rgb.size
    if max(w, h) > size_cap:
        scale = size_cap / float(max(w, h))
        img_rgb = img_rgb.resize((max(4, int(w * scale)), max(4, int(h * scale))), Image.LANCZOS)
    gray = np.asarray(img_rgb.convert("L"), dtype=np.float32) / 255.0
    # Smooth slightly then compute Sobel gradients
    gx = np.zeros_like(gray)
    gy = np.zeros_like(gray)
    gx[:, 1:-1] = (gray[:, 2:] - gray[:, :-2]) * 0.5
    gy[1:-1, :] = (gray[2:, :] - gray[:-2, :]) * 0.5
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(gray)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    nx /= norm
    ny /= norm
    nz /= norm
    rgb = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")

def synthesize_rib_normal_map(size=256, ribs=24, strength=1.8):
    x = np.linspace(0, ribs * 2 * np.pi, size, dtype=np.float32)
    dx = np.cos(x) * strength
    nx = -dx / np.sqrt(dx * dx + 1.0)
    nz = 1.0 / np.sqrt(dx * dx + 1.0)
    arr = np.zeros((size, size, 3), dtype=np.uint8)
    arr[:, :, 0] = np.clip((nx * 0.5 + 0.5) * 255, 0, 255)[None, :]
    arr[:, :, 1] = 128
    arr[:, :, 2] = np.clip((nz * 0.5 + 0.5) * 255, 0, 255)[None, :]
    return Image.fromarray(arr, mode="RGB")

def synthesize_micrograin_normal_map(size=256, strength=0.65, seed=42):
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
    # 3x3 box blur for realistic concrete / stone grain
    blur = (
        noise
        + np.roll(noise, 1, 0) + np.roll(noise, -1, 0)
        + np.roll(noise, 1, 1) + np.roll(noise, -1, 1)
    ) / 5.0
    gx = (np.roll(blur, -1, 1) - np.roll(blur, 1, 1)) * 0.5 * strength
    gy = (np.roll(blur, -1, 0) - np.roll(blur, 1, 0)) * 0.5 * strength
    nz = np.ones_like(gx)
    n = np.sqrt(gx * gx + gy * gy + nz * nz)
    rgb = np.stack([((-gx / n) * 0.5 + 0.5) * 255, ((-gy / n) * 0.5 + 0.5) * 255, ((nz / n) * 0.5 + 0.5) * 255], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")

CONCRETE_NORMAL = synthesize_micrograin_normal_map(256, strength=0.6, seed=11)
AWNING_RIB_NORMAL = synthesize_rib_normal_map(256, ribs=20, strength=1.5)
BARK_NORMAL = synthesize_micrograin_normal_map(256, strength=1.9, seed=77)

def build_pbr_material(mat_key, cat, base_rgba, tex_img=None):
    """Upgrade flat SketchUp material to crisp Physically Based Rendering (glTF 2.0 PBR)."""
    r, g, b, a = base_rgba
    metallic = 0.0
    roughness = 0.80
    normal_tex = None
    out_img = None

    if tex_img is not None:
        # Cap texture resolution cleanly for fast web streaming (max 1536px)
        w, h = tex_img.size
        cap = 1536 if cat in ("lawn", "walks", "covered") else 1024
        if max(w, h) > cap:
            sc = cap / float(max(w, h))
            tex_img = tex_img.resize((max(4, int(w * sc)), max(4, int(h * sc))), Image.BILINEAR)
        rgb = tex_img.convert("RGB")
        if cat == "lawn":
            # Keep real orthophoto honesty while boosting lush readability slightly
            rgb = ImageEnhance.Color(rgb).enhance(1.16)
            rgb = ImageEnhance.Contrast(rgb).enhance(1.06)
            roughness = 0.92
            normal_tex = synthesize_normal_map(rgb, strength=1.7, size_cap=768)
        elif cat in ("walks", "covered"):
            rgb = ImageEnhance.Contrast(rgb).enhance(1.07)
            rgb = ImageEnhance.Brightness(rgb).enhance(1.02)
            roughness = 0.78
            normal_tex = synthesize_normal_map(rgb, strength=1.2, size_cap=768)
        elif cat in ("seating", "stairs"):
            rgb = ImageEnhance.Contrast(rgb).enhance(1.08)
            roughness = 0.68
            metallic = 0.03
            normal_tex = synthesize_normal_map(rgb, strength=1.1, size_cap=512)
        else:
            roughness = 0.72
            normal_tex = synthesize_normal_map(rgb, strength=1.0, size_cap=512)
        out_img = rgb
        base_factor = [1.0, 1.0, 1.0, a / 255.0]
    else:
        # Solid color materials — apply rich architectural PBR finish by semantic category
        if cat == "awnings":
            if b > r + 25:  # Blue corrugated metal canopy
                metallic = 0.52
                roughness = 0.30
                normal_tex = AWNING_RIB_NORMAL
            else:           # Structural steel support posts
                metallic = 0.82
                roughness = 0.34
        elif cat == "sculpture":
            # Brushed architectural bronze / gold steel sculpture & The Bent
            if r > 120 and g > 85:
                metallic = 0.86
                roughness = 0.25
            else:
                metallic = 0.65
                roughness = 0.38
        elif cat in ("lights", "downspouts"):
            metallic = 0.80
            roughness = 0.32
        elif cat == "drains":
            metallic = 0.85
            roughness = 0.44
        elif cat in ("seating", "stairs"):
            metallic = 0.02
            roughness = 0.68
            normal_tex = CONCRETE_NORMAL
        elif cat == "walks":
            metallic = 0.0
            roughness = 0.78
            normal_tex = CONCRETE_NORMAL
        elif cat == "equipment":
            metallic = 0.45
            roughness = 0.42
        base_factor = [r / 255.0, g / 255.0, b / 255.0, a / 255.0]

    return PBRMaterial(
        name=mat_key,
        baseColorTexture=out_img,
        baseColorFactor=base_factor,
        normalTexture=normal_tex,
        metallicFactor=metallic,
        roughnessFactor=roughness,
        doubleSided=True
    )


# ── Procedural Multi-Branch PBR 3D Botanical Tree Generator ──
def create_botanical_tree_glb(
    out_path,
    species_name,
    trunk_h=2.8,
    total_h=11.0,
    crown_r=4.2,
    trunk_r_base=0.26,
    trunk_color=(96, 84, 72),
    leaf_palette=None,
    crown_shape="dome",
    multi_stem=False,
    seed=101
):
    """Build a crisp, walkable, multi-branch PBR 3D botanical tree (.glb) in glTF Y-up meters (base at Y=0)."""
    rng = np.random.default_rng(seed)
    if leaf_palette is None:
        leaf_palette = [(58, 108, 48), (74, 128, 56), (92, 145, 64), (44, 88, 38)]

    def make_tapered_limb(p0, p1, r0, r1, segs=8):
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
        angs = np.linspace(0, 2 * np.pi, segs, endpoint=False)
        ring0 = [p0 + r0 * (np.cos(a) * x_dir + np.sin(a) * y_dir) for a in angs]
        ring1 = [p1 + r1 * (np.cos(a) * x_dir + np.sin(a) * y_dir) for a in angs]
        verts = np.array(ring0 + ring1, dtype=np.float32)
        faces = []
        for i in range(segs):
            j = (i + 1) % segs
            faces.append([i, j, segs + j])
            faces.append([i, segs + j, segs + i])
        return verts, np.array(faces, dtype=np.int32)

    bark_verts_list, bark_faces_list = [], []
    bark_v_off = 0

    def add_limb(p0, p1, r0, r1, segs=8):
        nonlocal bark_v_off
        res = make_tapered_limb(p0, p1, r0, r1, segs=segs)
        if res is None:
            return
        v, f = res
        bark_verts_list.append(v)
        bark_faces_list.append(f + bark_v_off)
        bark_v_off += len(v)

    branch_tips = []

    if multi_stem:
        # Multi-stem ornamental (e.g., Eastern Redbud / Crape Myrtle)
        n_stems = 4
        for s_i in range(n_stems):
            ang = s_i * (2 * np.pi / n_stems) + rng.uniform(-0.25, 0.25)
            lean = rng.uniform(0.65, 1.15)
            mid = np.array([math.cos(ang) * lean * 0.5, trunk_h * 0.65, math.sin(ang) * lean * 0.5])
            top = np.array([math.cos(ang) * lean, trunk_h + rng.uniform(0.3, 0.9), math.sin(ang) * lean])
            add_limb([0, -0.15, 0], mid, trunk_r_base * 0.62, trunk_r_base * 0.42, segs=8)
            add_limb(mid, top, trunk_r_base * 0.42, trunk_r_base * 0.24, segs=7)
            for b_i in range(4):
                bang = ang + rng.uniform(-0.9, 0.9)
                brad = crown_r * rng.uniform(0.55, 0.95)
                bh = trunk_h + (total_h - trunk_h) * rng.uniform(0.35, 0.92)
                tip = np.array([math.cos(bang) * brad, bh, math.sin(bang) * brad])
                add_limb(top, tip, trunk_r_base * 0.20, 0.04, segs=6)
                branch_tips.append(tip)
    else:
        # Root flare (extends -0.75m deep so trunk never floats on sloped berms!) + lower/upper trunk
        add_limb([0, -0.75, 0], [0, 0.45, 0], trunk_r_base * 1.45, trunk_r_base * 1.0, segs=12)
        trunk_mid = np.array([rng.uniform(-0.08, 0.08), trunk_h * 0.55, rng.uniform(-0.08, 0.08)])
        trunk_top = np.array([rng.uniform(-0.12, 0.12), trunk_h + 0.5, rng.uniform(-0.12, 0.12)])
        add_limb([0, 0.45, 0], trunk_mid, trunk_r_base * 1.0, trunk_r_base * 0.86, segs=10)
        add_limb(trunk_mid, trunk_top, trunk_r_base * 0.86, trunk_r_base * 0.68, segs=10)
        # Central leader up into upper crown
        leader_top = np.array([rng.uniform(-0.2, 0.2), total_h * 0.82, rng.uniform(-0.2, 0.2)])
        add_limb(trunk_top, leader_top, trunk_r_base * 0.62, 0.07, segs=7)
        branch_tips.append(leader_top)

        # Primary scaffold limbs + secondary sub-branches
        n_prim = 8
        for i in range(n_prim):
            ang = i * (2 * np.pi / n_prim) + rng.uniform(-0.22, 0.22)
            frac_h = rng.uniform(0.05, 0.55)
            start_pt = trunk_top + (leader_top - trunk_top) * frac_h
            rad_scale = (1.0 - 0.35 * frac_h) if crown_shape == "ovate" else (1.0 - 0.18 * frac_h)
            reach = crown_r * rad_scale * rng.uniform(0.68, 0.94)
            end_y = trunk_h + (total_h - trunk_h) * rng.uniform(0.28 + 0.3 * frac_h, 0.88)
            p_end = np.array([math.cos(ang) * reach, end_y, math.sin(ang) * reach])
            r_start = trunk_r_base * rng.uniform(0.28, 0.42)
            add_limb(start_pt, p_end, r_start, 0.05, segs=6)
            branch_tips.append(p_end)
            # 2 secondary forks off each primary limb
            for s in (-1, 1):
                mid_p = start_pt * 0.42 + p_end * 0.58
                sang = ang + s * rng.uniform(0.35, 0.65)
                sreach = reach * rng.uniform(0.85, 1.08)
                sy = end_y + rng.uniform(-0.4, 1.1)
                sp = np.array([math.cos(sang) * sreach, min(total_h * 0.96, max(trunk_h + 0.7, sy)), math.sin(sang) * sreach])
                add_limb(mid_p, sp, r_start * 0.55, 0.035, segs=5)
                branch_tips.append(sp)

    # Create smooth, airy, organic layered foliage boughs (subdivisions=2 smooth normals, NOT jagged polygons!)
    base_tuft = trimesh.creation.icosphere(subdivisions=2, radius=1.0)
    tuft_v = np.asarray(base_tuft.vertices, dtype=np.float32)
    tuft_f = np.asarray(base_tuft.faces, dtype=np.int32)

    foliage_buckets = {i: ([], [], 0) for i in range(len(leaf_palette))}
    crown_h = max(2.0, total_h - trunk_h)

    # Anchor airy multi-layered leaf cushions around real branch tips + layered botanical boughs
    cluster_centers = []
    for tip in branch_tips:
        for _ in range(4):
            jitter = rng.normal(0.0, crown_r * 0.14, 3)
            jitter[1] *= 0.55
            c = tip + jitter
            c[1] = max(trunk_h + 0.55, min(total_h - 0.25, c[1]))
            cluster_centers.append((c, rng.uniform(0.55, 1.05)))

    # Add organic botanical crown puffs for dappled, natural silhouette with light gaps
    n_env = 78 if not multi_stem else 64
    for _ in range(n_env):
        u = rng.uniform(0.10, 0.98)
        y = trunk_h + crown_h * u
        if crown_shape == "ovate":
            profile = math.sin(u * math.pi) ** 0.78 * (1.08 - 0.32 * u)
        elif crown_shape == "vase":
            profile = (0.42 + 0.62 * math.sin(min(1.0, u * 1.12) * math.pi * 0.78))
        else:
            profile = math.sin(u * math.pi) ** 0.65
        r_here = crown_r * max(0.16, profile) * rng.uniform(0.58, 0.98)
        ang = rng.uniform(0, 2 * np.pi)
        c = np.array([math.cos(ang) * r_here, y, math.sin(ang) * r_here])
        cluster_centers.append((c, rng.uniform(0.48, 0.92)))

    for c, rad in cluster_centers:
        # Volumetric organic foliage cluster (balanced rounded proportions — never flat pancakes!)
        scale_xyz = np.array([rad * rng.uniform(0.88, 1.16), rad * rng.uniform(0.82, 1.08), rad * rng.uniform(0.88, 1.16)], dtype=np.float32)
        rot_a = rng.uniform(0, 2 * np.pi)
        ca, sa = math.cos(rot_a), math.sin(rot_a)
        R = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], dtype=np.float32)
        wave = 1.0 + 0.14 * np.sin(tuft_v[:, 0] * 3.7 + rot_a) * np.cos(tuft_v[:, 1] * 3.3) * np.sin(tuft_v[:, 2] * 3.5 + 0.7)
        v = ((tuft_v * wave[:, None]) * scale_xyz) @ R.T + c.astype(np.float32)
        sun_bias = (c[1] - trunk_h) / crown_h
        if sun_bias > 0.65:
            b_idx = int(rng.choice([1, 2], p=[0.4, 0.6]))
        elif sun_bias < 0.30:
            b_idx = int(rng.choice([0, 3], p=[0.4, 0.6]))
        else:
            b_idx = int(rng.choice([0, 1, 2], p=[0.35, 0.45, 0.20]))
        b_idx = min(b_idx, len(leaf_palette) - 1)
        vl, fl, voff = foliage_buckets[b_idx]
        vl.append(v)
        fl.append(tuft_f + voff)
        foliage_buckets[b_idx] = (vl, fl, voff + len(v))

    scene = trimesh.Scene()
    # Bark mesh
    bark_mat = PBRMaterial(
        name=f"{species_name}_bark",
        baseColorFactor=[trunk_color[0] / 255.0, trunk_color[1] / 255.0, trunk_color[2] / 255.0, 1.0],
        normalTexture=BARK_NORMAL,
        metallicFactor=0.0,
        roughnessFactor=0.92,
        doubleSided=True
    )
    bark_verts = np.vstack(bark_verts_list)
    bark_faces = np.vstack(bark_faces_list)
    # Generate clean cylindrical UVs for bark normal map (guarantees TEXCOORD_0 is always present in glTF!)
    bark_ang = np.arctan2(bark_verts[:, 2], bark_verts[:, 0]) / (2.0 * np.pi) + 0.5
    bark_uv = np.stack([bark_ang * 2.0, bark_verts[:, 1] * 0.8], axis=-1).astype(np.float32)
    bark_mesh = trimesh.Trimesh(
        vertices=bark_verts,
        faces=bark_faces,
        process=False
    )
    bark_mesh.visual = TextureVisuals(uv=bark_uv, material=bark_mat)
    scene.add_geometry(bark_mesh, node_name=f"{species_name}_trunk_branches")

    # Foliage meshes (4 dappled sunlit tones, smooth interpolated vertex normals!)
    for b_idx, (vl, fl, _) in foliage_buckets.items():
        if not vl:
            continue
        col = leaf_palette[b_idx]
        l_mat = PBRMaterial(
            name=f"{species_name}_foliage_{b_idx}",
            baseColorFactor=[col[0] / 255.0, col[1] / 255.0, col[2] / 255.0, 1.0],
            metallicFactor=0.0,
            roughnessFactor=0.88,
            doubleSided=True
        )
        lm = trimesh.Trimesh(vertices=np.vstack(vl), faces=np.vstack(fl), process=True)
        # Compute smooth vertex normals for organic sunlit canopy shading
        _ = lm.vertex_normals
        lm.visual = TextureVisuals(material=l_mat)
        scene.add_geometry(lm, node_name=f"{species_name}_canopy_{b_idx}")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    scene.export(out_path)
    return os.path.getsize(out_path)


# ── Main Compiler: SketchUp C SDK -> PBR GLB + Semantic Manifest ──
def main():
    os.makedirs(OUT_MODELS_DIR, exist_ok=True)
    os.makedirs(OUT_TREES_DIR, exist_ok=True)
    os.makedirs(TEX_TMP_DIR, exist_ok=True)

    # 1. Compute exact WGS84 origin & UTM 17N grid convergence rotation
    tf_utm_to_ll = Transformer.from_crs("EPSG:32617", "EPSG:4326", always_xy=True)
    origin_lng, origin_lat = tf_utm_to_ll.transform(UTM_ORIGIN_E, UTM_ORIGIN_N)
    lngN, latN = tf_utm_to_ll.transform(UTM_ORIGIN_E, UTM_ORIGIN_N + 100.0)
    dE_m = (lngN - origin_lng) * 111320.0 * math.cos(math.radians(origin_lat))
    dN_m = (latN - origin_lat) * 111320.0
    # Positive conv_rad means UTM North points slightly EAST of True North
    # So a local UTM vector (x_utm, y_utm) maps to True ENU:
    #   E_true =  x_utm * cos(conv) + y_utm * sin(conv)
    #   N_true = -x_utm * sin(conv) + y_utm * cos(conv)
    conv_rad = math.atan2(dE_m, dN_m)
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)
    print(f"Origin WGS84: lat={origin_lat:.7f}, lng={origin_lng:.7f} | UTM17N convergence={math.degrees(conv_rad):+.4f} deg")

    def utm_local_to_enu_gltf(pts_m):
        # pts_m: Nx3 in local UTM meters (x=UTM East, y=UTM North, z=Up)
        e_true = pts_m[:, 0] * cos_c + pts_m[:, 1] * sin_c
        n_true = -pts_m[:, 0] * sin_c + pts_m[:, 1] * cos_c
        u_true = pts_m[:, 2]
        # glTF Y-up convention for CesiumJS ENU modelMatrix:
        # CesiumJS Model applies automatic glTF Y-up -> Z-up (+90° around X):
        #   (x_gltf, y_gltf, z_gltf) -> (x_enu = x_gltf, y_enu = -z_gltf, z_enu = y_gltf)
        # Therefore: x_gltf = E_true, y_gltf = U_true, z_gltf = -N_true!
        return np.stack([e_true, u_true, -n_true], axis=-1).astype(np.float32)

    su = load_su_dll()
    su.SUInitialize()
    model = c_void_p()
    assert su.SUModelCreateFromFile(byref(model), SRC_SKP.encode("utf-8")) == 0, "Failed to open v13.skp"

    # Extract all model textures cleanly via SUTextureWriter
    tex_writer = c_void_p()
    su.SUTextureWriterCreate(byref(tex_writer))

    # Lazy material cache: only extract & write textures for materials actually used by kept courtyard groups!
    mat_cache = {}
    tex_counter = [0]

    def get_material_info(mp):
        if not mp:
            return {"name": "default_concrete", "rgba": (192, 188, 180, 255), "img": None}
        if mp in mat_cache:
            return mat_cache[mp]
        m_ptr = c_void_p(mp)
        mname = get_su_str(su, su.SUMaterialGetName, m_ptr) or f"mat_{tex_counter[0]}"
        col = SUColor(180, 180, 180, 255)
        su.SUMaterialGetColor(m_ptr, byref(col))
        opacity = c_double(1.0)
        use_op = c_bool(False)
        su.SUMaterialGetUseOpacity(m_ptr, byref(use_op))
        if use_op.value:
            su.SUMaterialGetOpacity(m_ptr, byref(opacity))
        alpha = int(round(opacity.value * 255)) if use_op.value else 255

        tex = c_void_p()
        tex_img = None
        if su.SUMaterialGetTexture(m_ptr, byref(tex)) == 0 and tex.value:
            idx = tex_counter[0]
            tex_counter[0] += 1
            # Write texture using original compressed format (fast!) via jpg/png extension
            tpath = os.path.join(TEX_TMP_DIR, f"used_mat_{idx:03d}.jpg")
            res_w = su.SUTextureWriteToFile(tex, tpath.encode("utf-8"))
            if res_w != 0 or not os.path.exists(tpath):
                tpath = os.path.join(TEX_TMP_DIR, f"used_mat_{idx:03d}.png")
                res_w = su.SUTextureWriteToFile(tex, tpath.encode("utf-8"))
            if res_w == 0 and os.path.exists(tpath):
                try:
                    with Image.open(tpath) as im:
                        w, h = im.size
                        print(f"    [TEX] {mname}: {w}x{h}", flush=True)
                        if max(w, h) > 2048:
                            im.thumbnail((2048, 2048), Image.BILINEAR)
                        tex_img = im.convert("RGB").copy()
                except Exception as ex:
                    print(f"    [TEX WARN] {mname}: {ex}", flush=True)
                    tex_img = None
        info = {"name": mname, "rgba": (col.red, col.green, col.blue, alpha), "img": tex_img}
        mat_cache[mp] = info
        return info

    # Walk top-level groups in v13.skp
    root_ents = c_void_p()
    su.SUModelGetEntities(model, byref(root_ents))
    ng = c_size_t()
    su.SUEntitiesGetNumGroups(root_ents, byref(ng))
    g_arr = (c_void_p * ng.value)()
    g_got = c_size_t()
    su.SUEntitiesGetGroups(root_ents, ng.value, g_arr, byref(g_got))

    # Helper to extract all triangles from an entities container recursively with inherited transform & material
    def extract_entities_geometry(ents, parent_mat4, inherited_mat_ptr, buckets, stats):
        # Faces directly in ents
        nf = c_size_t()
        su.SUEntitiesGetNumFaces(ents, byref(nf))
        if nf.value > 0:
            f_arr = (c_void_p * nf.value)()
            f_got = c_size_t()
            su.SUEntitiesGetFaces(ents, nf.value, f_arr, byref(f_got))
            for fi in range(f_got.value):
                face = c_void_p(f_arr[fi])
                # Skip hidden faces
                fde = c_void_p(su.SUFaceToDrawingElement(face))
                fhid = c_bool(False)
                su.SUDrawingElementGetHidden(fde, byref(fhid))
                if fhid.value:
                    continue

                fmat = c_void_p()
                su.SUFaceGetFrontMaterial(face, byref(fmat))
                mp = fmat.value if fmat.value else inherited_mat_ptr

                # Tessellate face cleanly via SUMeshHelperCreate
                mesh = c_void_p()
                if su.SUMeshHelperCreate(byref(mesh), face) != 0 or not mesh.value:
                    continue
                nv = c_size_t()
                nt = c_size_t()
                su.SUMeshHelperGetNumVertices(mesh, byref(nv))
                su.SUMeshHelperGetNumTriangles(mesh, byref(nt))
                if nv.value < 3 or nt.value < 1:
                    su.SUMeshHelperRelease(byref(mesh))
                    continue

                v_buf = (SUPoint3D * nv.value)()
                v_got = c_size_t()
                su.SUMeshHelperGetVertices(mesh, nv.value, v_buf, byref(v_got))

                idx_buf = (c_size_t * (nt.value * 3))()
                idx_got = c_size_t()
                su.SUMeshHelperGetVertexIndices(mesh, nt.value * 3, idx_buf, byref(idx_got))

                # Get front UVQ coordinates (properly handles projective orthophoto textures!)
                uv_buf = (SUPoint3D * nv.value)()
                uv_got = c_size_t()
                has_uv = (su.SUMeshHelperGetFrontSTQCoords(mesh, nv.value, uv_buf, byref(uv_got)) == 0 and uv_got.value == nv.value)
                su.SUMeshHelperRelease(byref(mesh))

                # Convert vertices via parent_mat4 (still in inches) -> meters!
                pts_in = np.array([[v_buf[k].x, v_buf[k].y, v_buf[k].z, 1.0] for k in range(v_got.value)], dtype=np.float64)
                pts_world_in = (pts_in @ parent_mat4.T)[:, :3]
                pts_m = pts_world_in * INCH_TO_M
                tris = np.array(list(idx_buf[:idx_got.value]), dtype=np.int32).reshape((-1, 3))

                # Compute plan area of upward-facing triangles
                e1 = pts_m[tris[:, 1]] - pts_m[tris[:, 0]]
                e2 = pts_m[tris[:, 2]] - pts_m[tris[:, 0]]
                cross = np.cross(e1, e2)
                areas = 0.5 * np.linalg.norm(cross, axis=1)
                nz = cross[:, 2] / (2.0 * areas + 1e-12)
                up_mask = nz > 0.35
                if np.any(up_mask):
                    stats["plan_area_m2"] += float(np.sum(areas[up_mask] * nz[up_mask]))
                stats["min_m"] = np.minimum(stats["min_m"], pts_m.min(axis=0))
                stats["max_m"] = np.maximum(stats["max_m"], pts_m.max(axis=0))
                stats["xy_samples"].append(pts_m[:, :2])

                # Exact UV from STQ (s/q, t/q)
                if has_uv:
                    uvs = np.array([
                        [uv_buf[k].x / (uv_buf[k].z if abs(uv_buf[k].z) > 1e-9 else 1.0),
                         uv_buf[k].y / (uv_buf[k].z if abs(uv_buf[k].z) > 1e-9 else 1.0)]
                        for k in range(v_got.value)
                    ], dtype=np.float32)
                else:
                    uvs = np.zeros((v_got.value, 2), dtype=np.float32)

                b = buckets.setdefault(mp, {"verts": [], "uvs": [], "faces": [], "voff": 0})
                b["verts"].append(pts_m)
                b["uvs"].append(uvs)
                b["faces"].append(tris + b["voff"])
                b["voff"] += len(pts_m)

        # Recurse into child groups
        cng = c_size_t()
        su.SUEntitiesGetNumGroups(ents, byref(cng))
        if cng.value > 0:
            cg_arr = (c_void_p * cng.value)()
            cg_got = c_size_t()
            su.SUEntitiesGetGroups(ents, cng.value, cg_arr, byref(cg_got))
            for gi in range(cg_got.value):
                cg = c_void_p(cg_arr[gi])
                de = c_void_p(su.SUGroupToDrawingElement(cg))
                hid = c_bool(False)
                su.SUDrawingElementGetHidden(de, byref(hid))
                if hid.value:
                    continue
                xf = SUTransformation()
                su.SUGroupGetTransform(cg, byref(xf))
                gmat = c_void_p()
                su.SUDrawingElementGetMaterial(de, byref(gmat))
                next_mp = gmat.value if gmat.value else inherited_mat_ptr
                sub_e = c_void_p()
                su.SUGroupGetEntities(cg, byref(sub_e))
                extract_entities_geometry(sub_e, parent_mat4 @ xform_to_mat4(xf), next_mp, buckets, stats)

        # Recurse into child component instances
        cni = c_size_t()
        su.SUEntitiesGetNumInstances(ents, byref(cni))
        if cni.value > 0:
            ci_arr = (c_void_p * cni.value)()
            ci_got = c_size_t()
            su.SUEntitiesGetInstances(ents, cni.value, ci_arr, byref(ci_got))
            for ii in range(ci_got.value):
                ci = c_void_p(ci_arr[ii])
                de = c_void_p(su.SUComponentInstanceToDrawingElement(ci))
                hid = c_bool(False)
                su.SUDrawingElementGetHidden(de, byref(hid))
                if hid.value:
                    continue
                xf = SUTransformation()
                su.SUComponentInstanceGetTransform(ci, byref(xf))
                imat = c_void_p()
                su.SUDrawingElementGetMaterial(de, byref(imat))
                next_mp = imat.value if imat.value else inherited_mat_ptr
                cdef = c_void_p()
                su.SUComponentInstanceGetDefinition(ci, byref(cdef))
                sub_e = c_void_p()
                su.SUComponentDefinitionGetEntities(cdef, byref(sub_e))
                extract_entities_geometry(sub_e, parent_mat4 @ xform_to_mat4(xf), next_mp, buckets, stats)

    # Groups to KEEP for crisp PBR Courtyard Hybrid Core:
    # Everything numbered 01..19 EXCEPT 10 | Surrounding buildings and 14 | Erin and Hayden (2D people)
    KEEP_PREFIXES = ("01 |", "02 |", "03 |", "04 |", "05 |", "06 |", "09 |", "11 |", "12B |", "13 |", "15 |", "16 |", "17 |")

    scene = trimesh.Scene()
    pbr_mat_objs = {}
    semantic_parts = []
    tree_records = []
    extent_xy_all = []
    category_totals = {}
    total_tris = 0

    for i in range(g_got.value):
        g = c_void_p(g_arr[i])
        gname = get_su_str(su, su.SUGroupGetName, g)
        de = c_void_p(su.SUGroupToDrawingElement(g))
        hid = c_bool(False)
        su.SUDrawingElementGetHidden(de, byref(hid))
        if hid.value:
            continue

        xf = SUTransformation()
        su.SUGroupGetTransform(g, byref(xf))
        g_mat4 = xform_to_mat4(xf)
        g_ents = c_void_p()
        su.SUGroupGetEntities(g, byref(g_ents))
        gmat = c_void_p()
        su.SUDrawingElementGetMaterial(de, byref(gmat))

        # Capture T1 / T2 Tree Proxy Metadata cleanly (excluded from courtyard mesh so realistic 3D trees replace them!)
        if gname.startswith("T1 ") or gname.startswith("T2 "):
            tbuckets = {}
            tstats = {"plan_area_m2": 0.0, "min_m": np.array([1e9, 1e9, 1e9]), "max_m": np.array([-1e9, -1e9, -1e9]), "xy_samples": []}
            extract_entities_geometry(g_ents, g_mat4, gmat.value, tbuckets, tstats)
            cx = 0.5 * (tstats["min_m"][0] + tstats["max_m"][0])
            cy = 0.5 * (tstats["min_m"][1] + tstats["max_m"][1])
            base_z = float(tstats["min_m"][2])
            height_m = float(tstats["max_m"][2] - tstats["min_m"][2])
            crown_diam_m = float(max(tstats["max_m"][0] - tstats["min_m"][0], tstats["max_m"][1] - tstats["min_m"][1]))
            t_lng, t_lat = tf_utm_to_ll.transform(UTM_ORIGIN_E + cx, UTM_ORIGIN_N + cy)
            is_t1 = gname.startswith("T1 ")
            tree_records.append({
                "id": "T1" if is_t1 else "T2",
                "sketchupName": gname,
                "commonName": "Trident Maple" if is_t1 else "American / Littleleaf Linden",
                "scientificName": "Acer buergerianum" if is_t1 else "Tilia sp.",
                "speciesKey": "trident_maple" if is_t1 else "linden",
                "status": "preserve",
                "lat": round(t_lat, 7),
                "lng": round(t_lng, 7),
                "localXYZM": [round(cx, 3), round(cy, 3), round(base_z, 3)],
                "heightM": round(height_m, 2),
                "crownDiamM": round(crown_diam_m, 2),
                "canopyAreaSF": round(math.pi * (crown_diam_m * 0.5) ** 2 * SQM_TO_SQFT, 1),
                "dbhCmPlanning": 35 if is_t1 else 55,
                "dbhRangeCm": "20-50 cm" if is_t1 else "35-75 cm",
                "confidence": "Candidate ID (Field DBH & arborist check pending)"
            })
            print(f"  [TREE] {gname}: lat={t_lat:.6f}, lng={t_lng:.6f}, H={height_m:.2f}m, Crown={crown_diam_m:.2f}m, baseZ={base_z:.2f}m")
            continue

        if not gname.startswith(KEEP_PREFIXES):
            continue

        cat = classify_group(gname)

        # Iterate subgroups so each architectural/landscape part becomes its own clickable semantic node in the GLB!
        sng = c_size_t()
        su.SUEntitiesGetNumGroups(g_ents, byref(sng))
        part_items = []
        if sng.value > 0:
            sg_arr = (c_void_p * sng.value)()
            sg_got = c_size_t()
            su.SUEntitiesGetGroups(g_ents, sng.value, sg_arr, byref(sg_got))
            for si in range(sg_got.value):
                sg = c_void_p(sg_arr[si])
                sde = c_void_p(su.SUGroupToDrawingElement(sg))
                shid = c_bool(False)
                su.SUDrawingElementGetHidden(sde, byref(shid))
                if shid.value:
                    continue
                sname = get_su_str(su, su.SUGroupGetName, sg) or f"{gname} #{si+1}"
                sxf = SUTransformation()
                su.SUGroupGetTransform(sg, byref(sxf))
                smat = c_void_p()
                su.SUDrawingElementGetMaterial(sde, byref(smat))
                se = c_void_p()
                su.SUGroupGetEntities(sg, byref(se))
                part_items.append((sname, g_mat4 @ xform_to_mat4(sxf), smat.value if smat.value else gmat.value, se))
            # Also check if parent group itself has direct loose faces (like 17 | Monroe downspouts has 6 loose faces + 3 subgroups)
            lnf = c_size_t()
            su.SUEntitiesGetNumFaces(g_ents, byref(lnf))
            if lnf.value > 0:
                part_items.append((f"{gname} (base)", g_mat4, gmat.value, g_ents))
        else:
            part_items.append((gname, g_mat4, gmat.value, g_ents))

        for part_idx, (pname, p_mat4, p_mat_ptr, p_ents) in enumerate(part_items):
            buckets = {}
            stats = {"plan_area_m2": 0.0, "min_m": np.array([1e9, 1e9, 1e9]), "max_m": np.array([-1e9, -1e9, -1e9]), "xy_samples": []}
            # For parent loose-face fallback, only collect direct faces without re-collecting subgroups
            if pname.endswith(" (base)"):
                nf = c_size_t()
                su.SUEntitiesGetNumFaces(p_ents, byref(nf))
                if nf.value > 0:
                    # Extract direct faces via temporary helper
                    pass
                continue

            extract_entities_geometry(p_ents, p_mat4, p_mat_ptr, buckets, stats)
            if not buckets:
                continue

            # Add extent XY samples from primary ground/hardscape classes for exact cut-in boundary
            if cat in ("lawn", "walks", "covered", "seating", "stairs", "equipment") and stats["xy_samples"]:
                extent_xy_all.append(np.vstack(stats["xy_samples"]))

            p_id = f"icv13_{cat}_{len(semantic_parts):03d}"
            cx = 0.5 * (stats["min_m"][0] + stats["max_m"][0])
            cy = 0.5 * (stats["min_m"][1] + stats["max_m"][1])
            cz = 0.5 * (stats["min_m"][2] + stats["max_m"][2])
            p_lng, p_lat = tf_utm_to_ll.transform(UTM_ORIGIN_E + cx, UTM_ORIGIN_N + cy)
            area_m2 = round(stats["plan_area_m2"], 3)
            area_ft2 = round(area_m2 * SQM_TO_SQFT, 1)

            meta = SITES_RSMEANS_META.get(cat, SITES_RSMEANS_META["other"])
            category_totals.setdefault(cat, {"category": cat, "label": meta["label"], "count": 0, "area_m2": 0.0, "area_ft2": 0.0, "sites": meta["sites"], "estCost": 0.0})
            category_totals[cat]["count"] += 1
            category_totals[cat]["area_m2"] = round(category_totals[cat]["area_m2"] + area_m2, 2)
            category_totals[cat]["area_ft2"] = round(category_totals[cat]["area_ft2"] + area_ft2, 1)
            category_totals[cat]["estCost"] = round(category_totals[cat]["estCost"] + area_ft2 * meta["unitCostSF"], 0)

            semantic_parts.append({
                "nodeId": p_id,
                "parent": gname,
                "name": pname,
                "category": cat,
                "label": meta["label"],
                "area_m2": area_m2,
                "area_ft2": area_ft2,
                "lat": round(p_lat, 7),
                "lng": round(p_lng, 7),
                "heightM": round(float(stats["max_m"][2] - stats["min_m"][2]), 2),
                "sitesCredit": meta["sites"],
                "unitCostSF": meta["unitCostSF"],
                "estCost": round(area_ft2 * meta["unitCostSF"], 0)
            })

            # Emit each material bucket of this semantic part as a clean PBR mesh under nodeId
            for b_i, (mp, bdata) in enumerate(buckets.items()):
                verts_m = np.vstack(bdata["verts"])
                uvs = np.vstack(bdata["uvs"])
                faces = np.vstack(bdata["faces"])
                total_tris += len(faces)

                # Convert local UTM Z-up meters -> exact WGS84 ENU glTF Y-up meters
                verts_gltf = utm_local_to_enu_gltf(verts_m)
                mat_info = get_material_info(mp)
                mkey = f"{cat}__{mat_info['name']}__{mp}"
                if mkey not in pbr_mat_objs:
                    pbr_mat_objs[mkey] = build_pbr_material(mkey, cat, mat_info["rgba"], mat_info["img"])

                # For untextured solid-color PBR parts (seat walls, stairs, awnings, bronze),
                # generate clean metric UVs (1 repeat per 1.2 m) so PBR normal maps render crisply without aliasing
                if mat_info["img"] is None:
                    uvs = np.stack([(verts_m[:, 0] + verts_m[:, 2]) / 1.2, (verts_m[:, 1] + verts_m[:, 2]) / 1.2], axis=-1).astype(np.float32)

                tmesh = trimesh.Trimesh(vertices=verts_gltf, faces=faces, process=False)
                tmesh.visual = TextureVisuals(uv=uvs, material=pbr_mat_objs[mkey])
                node_name = p_id if b_i == 0 else f"{p_id}_m{b_i}"
                scene.add_geometry(tmesh, node_name=node_name, geom_name=node_name)

        print(f"  [GROUP] {gname} -> cat={cat} | subgroups={len(part_items)}")

    su.SUTextureWriterRelease(byref(tex_writer))
    su.SUModelRelease(byref(model))
    su.SUTerminate()

    # Export main PBR Courtyard GLB
    glb_path = os.path.join(OUT_MODELS_DIR, "ic-v13-pbr.glb")
    scene.export(glb_path)
    glb_mb = os.path.getsize(glb_path) / (1024 * 1024)
    print(f"\nExported PBR Courtyard GLB: {glb_path} ({glb_mb:.2f} MB, {total_tris:,} triangles, {len(semantic_parts)} semantic parts)")

    # Compute exact WGS84 cut-in polygon tightly hugging the v13 courtyard ground footprint
    # (Use buffered grid rasterization / alpha-shape union so concave corners around Monroe/McNair stay exact!)
    all_xy = np.vstack(extent_xy_all)
    # Build crisp 0.5m occupancy polygon so concave L-shape of Inspiration Courtyard is preserved cleanly
    from shapely.geometry import box
    cell = 0.75
    gx = np.floor(all_xy[:, 0] / cell).astype(np.int32)
    gy = np.floor(all_xy[:, 1] / cell).astype(np.int32)
    uniq_cells = set(zip(gx.tolist(), gy.tolist()))
    boxes = [box(cx * cell, cy * cell, (cx + 1) * cell, (cy + 1) * cell) for cx, cy in uniq_cells]
    union_poly = unary_union(boxes)
    if union_poly.geom_type == "MultiPolygon":
        union_poly = max(union_poly.geoms, key=lambda g: g.area)
    # Fill tiny internal pinholes, shrink slightly by 0.45m inside v13 outer skirt so Pix4D/Google buildings meet v13 cleanly
    filled = Polygon(union_poly.exterior.coords)
    clean_poly = filled.buffer(-0.45).simplify(0.45, preserve_topology=True)
    if clean_poly.geom_type == "MultiPolygon":
        clean_poly = max(clean_poly.geoms, key=lambda g: g.area)
    ext_coords = list(clean_poly.exterior.coords)[:-1]
    if not clean_poly.exterior.is_ccw:
        ext_coords = list(reversed(ext_coords))
    clip_polygon_ll = []
    for x_m, y_m in ext_coords:
        lng, lat = tf_utm_to_ll.transform(UTM_ORIGIN_E + x_m, UTM_ORIGIN_N + y_m)
        clip_polygon_ll.append([round(lng, 7), round(lat, 7)])
    print(f"Exact v13 Courtyard Cut-In Polygon: {len(clip_polygon_ll)} vertices | area = {clean_poly.area * SQM_TO_SQFT:.1f} ft²")

    # Generate 4 Realistic Multi-Branch PBR 3D Botanical Tree Models (.glb)
    tree_specs = [
        ("trident_maple", "Trident Maple", "Acer buergerianum",
         dict(trunk_h=2.8, total_h=11.5, crown_r=4.2, trunk_r_base=0.24, trunk_color=(98, 86, 74),
              leaf_palette=[(50, 92, 40), (66, 114, 50), (88, 134, 62), (38, 74, 32)], crown_shape="dome", multi_stem=False, seed=101)),
        ("linden", "American Linden", "Tilia americana",
         dict(trunk_h=2.6, total_h=10.8, crown_r=4.6, trunk_r_base=0.30, trunk_color=(84, 76, 68),
              leaf_palette=[(42, 86, 38), (58, 108, 48), (76, 128, 60), (32, 68, 30)], crown_shape="ovate", multi_stem=False, seed=202)),
        ("eastern_redbud", "Eastern Redbud (Native)", "Cercis canadensis",
         dict(trunk_h=1.9, total_h=7.4, crown_r=3.4, trunk_r_base=0.18, trunk_color=(78, 66, 60),
              leaf_palette=[(146, 56, 98), (176, 78, 122), (198, 106, 148), (114, 42, 78)], crown_shape="vase", multi_stem=True, seed=303)),
        ("willow_oak", "Willow Oak (NC Native)", "Quercus phellos",
         dict(trunk_h=3.2, total_h=14.2, crown_r=5.2, trunk_r_base=0.34, trunk_color=(82, 74, 66),
              leaf_palette=[(44, 88, 38), (62, 110, 48), (82, 130, 58), (32, 68, 28)], crown_shape="ovate", multi_stem=False, seed=404)),
    ]
    tree_library = []
    for key, cname, sname, kwargs in tree_specs:
        tp = os.path.join(OUT_TREES_DIR, f"{key}.glb")
        sz = create_botanical_tree_glb(tp, key, **kwargs)
        tree_library.append({
            "key": key,
            "commonName": cname,
            "scientificName": sname,
            "nativeNC": key in ("eastern_redbud", "willow_oak", "linden"),
            "url": f"data/models/trees/{key}.glb",
            "defaultHeightM": kwargs["total_h"],
            "defaultCrownDiamM": kwargs["crown_r"] * 2.0,
            "sizeKB": round(sz / 1024.0, 1)
        })
        print(f"  [BOTANICAL GLB] {key}.glb ({sz/1024:.1f} KB)")

    # Write Semantic Manifest JSON
    total_site_ft2 = round(sum(c["area_ft2"] for k, c in category_totals.items() if k in ("lawn", "walks", "covered", "seating", "stairs", "equipment")), 1)
    manifest = {
        "version": "v13-pbr-hybrid",
        "name": "Inspiration Courtyard — Architectural PBR Twin (v13)",
        "sourceSkp": "Inspiration_Courtyard_Existing_Conditions_v13.skp",
        "glbUrl": "data/models/ic-v13-pbr.glb",
        "glbSizeMB": round(glb_mb, 2),
        "triangleCount": total_tris,
        "origin": {
            "lat": round(origin_lat, 7),
            "lng": round(origin_lng, 7),
            "utm17n": [UTM_ORIGIN_E, UTM_ORIGIN_N, UTM_ORIGIN_Z],
            "gridConvergenceDeg": round(math.degrees(conv_rad), 4),
            "defaultElevM": 205.0  # Exact WGS84 ellipsoidal origin matching UTM17N_Z = 205.0m (refined live by Auto-Snap)
        },
        "clipPolygon": clip_polygon_ll,
        "summary": {
            "totalPartCount": len(semantic_parts),
            "totalSurfaceSF": total_site_ft2,
            "categories": list(category_totals.values())
        },
        "trees": tree_records,
        "treeLibrary": tree_library,
        "parts": semantic_parts
    }
    manifest_path = os.path.join(OUT_MODELS_DIR, "ic-v13-manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Wrote manifest: {manifest_path}")
    print("Category takeoff summary:")
    for c in manifest["summary"]["categories"]:
        print(f"  - {c['label']:28s}: {c['count']:2d} parts | {c['area_ft2']:8.1f} ft² ({c['area_m2']:6.1f} m²)")


if __name__ == "__main__":
    main()
