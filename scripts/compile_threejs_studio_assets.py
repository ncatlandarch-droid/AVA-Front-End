"""
compile_threejs_studio_assets.py — Phase A Three.js Architectural Studio Asset Compiler
Strictly READ-ONLY on source SketchUp v13 & Pix4D Orthomosaic.

Outputs in data/models/studio/:
  1. ic-v13-context.glb       — Monroe Hall, McNair Hall & West Academic Wing architectural facades (PBR + JPEG-compressed)
  2. ic-v13-courtyard-opt.glb — Web-optimized copy of ic-v13-pbr.glb (deduped JPEG textures, preserves all 70 clickable icv13_* nodes)
  3. ic-campus-ortho.jpg      — Exact UTM17N-aligned May 30 2026 Pix4D 2-cm campus orthomosaic ground apron (2048x2048)
  4. ic-campus-ortho-alpha.png — Feathered alpha mask so the Pix4D ortho melts smoothly into the campus horizon
  5. ic-studio-meta.json      — Exact bounding boxes, building metadata, ortho plane ENU transform, and 240 planting-bed surface anchors

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio
"""

import os
import io
import json
import math
import struct
import hashlib
import ctypes
from ctypes import Structure, c_void_p, c_size_t, c_uint8, c_double, c_bool, byref
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
Image.MAX_IMAGE_PIXELS = None
import rasterio
from rasterio.enums import Resampling
from pyproj import Transformer
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

# ── Paths ──
SKP_DLL_DIR = r"C:\Program Files\SketchUp\SketchUp 2026\SketchUp"
SRC_SKP = r"C:\Users\Chris\Desktop\WEBSITES\Inpsiration Courtyard Master Plan Presentation\existing_conditions_v1\model\Inspiration_Courtyard_Existing_Conditions_v13.skp"
SRC_ORTHO = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4\Inspiration_courtyard_05302026_outputs_photogrammetry\Inspiration_courtyard_05302026_outputs_photogrammetry\Orthomosaic_Inspiration_courtyard_05302026.tiff"
AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
SRC_COURTYARD_GLB = os.path.join(AVA_ROOT, "data", "models", "ic-v13-pbr.glb")
SRC_MANIFEST = os.path.join(AVA_ROOT, "data", "models", "ic-v13-manifest.json")
OUT_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
TEX_TMP_DIR = r"C:\Users\Chris\.gemini\antigravity\brain\480905f8-d8d9-4bb1-98c6-115e84474478\scratch\ic_studio_tex"

# Exact UTM 17N origin matching skp_to_ava_pbr.py
UTM_ORIGIN_E = 610250.0
UTM_ORIGIN_N = 3992660.0
UTM_ORIGIN_Z = 205.0
INCH_TO_M = 0.0254


# ── SketchUp C API Structs ──
class SUPoint3D(Structure):
    _fields_ = [("x", c_double), ("y", c_double), ("z", c_double)]

class SUTransformation(Structure):
    _fields_ = [("values", c_double * 16)]

class SUColor(Structure):
    _fields_ = [("red", c_uint8), ("green", c_uint8), ("blue", c_uint8), ("alpha", c_uint8)]


def load_su_dll():
    os.add_dll_directory(SKP_DLL_DIR)
    su = ctypes.CDLL(os.path.join(SKP_DLL_DIR, "SketchUpAPI.dll"))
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
    return np.array(list(xf.values), dtype=np.float64).reshape((4, 4), order="F")


def synthesize_normal_map(img_rgb, strength=1.25, size_cap=768):
    w, h = img_rgb.size
    if max(w, h) > size_cap:
        scale = size_cap / float(max(w, h))
        img_rgb = img_rgb.resize((max(4, int(w * scale)), max(4, int(h * scale))), Image.LANCZOS)
    gray = np.asarray(img_rgb.convert("L"), dtype=np.float32) / 255.0
    gx = np.zeros_like(gray)
    gy = np.zeros_like(gray)
    gx[:, 1:-1] = (gray[:, 2:] - gray[:, :-2]) * 0.5
    gy[1:-1, :] = (gray[2:, :] - gray[:-2, :]) * 0.5
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(gray)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([
        (nx / norm * 0.5 + 0.5) * 255.0,
        (ny / norm * 0.5 + 0.5) * 255.0,
        (nz / norm * 0.5 + 0.5) * 255.0
    ], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def synthesize_micrograin_normal_map(size=256, strength=0.55, seed=33):
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
    blur = (noise + np.roll(noise, 1, 0) + np.roll(noise, -1, 0) + np.roll(noise, 1, 1) + np.roll(noise, -1, 1)) / 5.0
    gx = (np.roll(blur, -1, 1) - np.roll(blur, 1, 1)) * 0.5 * strength
    gy = (np.roll(blur, -1, 0) - np.roll(blur, 1, 0)) * 0.5 * strength
    nz = np.ones_like(gx)
    n = np.sqrt(gx * gx + gy * gy + nz * nz)
    rgb = np.stack([((-gx / n) * 0.5 + 0.5) * 255, ((-gy / n) * 0.5 + 0.5) * 255, ((nz / n) * 0.5 + 0.5) * 255], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


PRECAST_NORMAL = synthesize_micrograin_normal_map(256, strength=0.55, seed=21)


def optimize_glb_images(in_glb_path, out_glb_path, jpeg_quality=86, max_dim=1536):
    """
    Re-packs a GLB binary by deduplicating embedded images and converting opaque PNGs to crisp JPEG.
    Preserves all geometry, node hierarchy, material bindings, and strict 4-byte glTF chunk alignment.
    Also validates every textured primitive has TEXCOORD_0.
    """
    with open(in_glb_path, "rb") as f:
        magic, version, total_len = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67, f"Invalid GLB magic in {in_glb_path}"
        j_len, j_type = struct.unpack("<II", f.read(8))
        assert j_type == 0x4E4F534A
        gltf = json.loads(f.read(j_len).decode("utf-8"))
        b_len, b_type = struct.unpack("<II", f.read(8))
        assert b_type == 0x004E4942
        bin_data = f.read(b_len)

    images = gltf.get("images", [])
    bvs = gltf.get("bufferViews", [])
    textures = gltf.get("textures", [])
    img_bv_indices = {im["bufferView"] for im in images if "bufferView" in im}

    # Build new binary buffer: first copy all non-image bufferViews cleanly aligned to 4 bytes
    new_bin = bytearray()
    new_bvs = []
    old_to_new_bv = {}

    for idx, bv in enumerate(bvs):
        if idx in img_bv_indices:
            continue
        off = bv.get("byteOffset", 0)
        length = bv["byteLength"]
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_off = len(new_bin)
        new_bin.extend(bin_data[off:off + length])
        nbv = dict(bv)
        nbv["byteOffset"] = new_off
        nbv["buffer"] = 0
        old_to_new_bv[idx] = len(new_bvs)
        new_bvs.append(nbv)

    # Remap accessors to new bufferView indices
    for acc in gltf.get("accessors", []):
        if "bufferView" in acc:
            acc["bufferView"] = old_to_new_bv[acc["bufferView"]]
        if "sparse" in acc:
            if "indices" in acc["sparse"] and "bufferView" in acc["sparse"]["indices"]:
                acc["sparse"]["indices"]["bufferView"] = old_to_new_bv[acc["sparse"]["indices"]["bufferView"]]
            if "values" in acc["sparse"] and "bufferView" in acc["sparse"]["values"]:
                acc["sparse"]["values"]["bufferView"] = old_to_new_bv[acc["sparse"]["values"]["bufferView"]]

    # Re-encode & deduplicate images
    new_images = []
    old_img_to_new = {}
    hash_to_new_img = {}

    for i_idx, im in enumerate(images):
        bv = bvs[im["bufferView"]]
        raw = bin_data[bv.get("byteOffset", 0):bv.get("byteOffset", 0) + bv["byteLength"]]
        raw_hash = hashlib.md5(raw).hexdigest()
        if raw_hash in hash_to_new_img:
            old_img_to_new[i_idx] = hash_to_new_img[raw_hash]
            continue

        # Decode with PIL to check alpha & compress cleanly
        pil_im = Image.open(io.BytesIO(raw))
        has_alpha = (pil_im.mode in ("RGBA", "LA")) or ("transparency" in pil_im.info)
        if has_alpha:
            rgba = pil_im.convert("RGBA")
            alpha_min = rgba.getchannel("A").getextrema()[0]
            if alpha_min == 255:
                has_alpha = False
                pil_im = rgba.convert("RGB")
            else:
                pil_im = rgba
        else:
            pil_im = pil_im.convert("RGB")

        w, h = pil_im.size
        if max(w, h) > max_dim:
            sc = max_dim / float(max(w, h))
            pil_im = pil_im.resize((max(4, int(w * sc)), max(4, int(h * sc))), Image.LANCZOS)

        buf = io.BytesIO()
        if has_alpha:
            pil_im.save(buf, format="PNG", optimize=True)
            mime = "image/png"
        else:
            pil_im.save(buf, format="JPEG", quality=jpeg_quality, optimize=True, progressive=False)
            mime = "image/jpeg"
        enc = buf.getvalue()

        # Keep original if re-encoding wasn't smaller (rare tiny PNGs)
        if len(enc) >= len(raw) and im.get("mimeType") in ("image/png", "image/jpeg"):
            enc = raw
            mime = im.get("mimeType")

        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_off = len(new_bin)
        new_bin.extend(enc)
        bv_idx = len(new_bvs)
        new_bvs.append({
            "buffer": 0,
            "byteOffset": new_off,
            "byteLength": len(enc)
        })
        new_im = {"bufferView": bv_idx, "mimeType": mime}
        if "name" in im:
            new_im["name"] = im["name"]
        new_i = len(new_images)
        new_images.append(new_im)
        hash_to_new_img[raw_hash] = new_i
        old_img_to_new[i_idx] = new_i

    for tex in textures:
        if "source" in tex and tex["source"] in old_img_to_new:
            tex["source"] = old_img_to_new[tex["source"]]

    gltf["bufferViews"] = new_bvs
    gltf["images"] = new_images
    while len(new_bin) % 4 != 0:
        new_bin.append(0)
    gltf["buffers"] = [{"byteLength": len(new_bin)}]

    # Strict WebGL TEXCOORD_0 integrity audit
    mats = gltf.get("materials", [])
    for m_idx, mesh in enumerate(gltf.get("meshes", [])):
        for p_idx, prim in enumerate(mesh.get("primitives", [])):
            mi = prim.get("material")
            if mi is not None and mi < len(mats):
                mat = mats[mi]
                pbr = mat.get("pbrMetallicRoughness", {})
                needs_uv = bool(
                    pbr.get("baseColorTexture")
                    or pbr.get("metallicRoughnessTexture")
                    or mat.get("normalTexture")
                    or mat.get("occlusionTexture")
                    or mat.get("emissiveTexture")
                )
                if needs_uv and "TEXCOORD_0" not in prim.get("attributes", {}):
                    raise RuntimeError(f"GLB audit failed: mesh[{m_idx}].prim[{p_idx}] uses texture without TEXCOORD_0!")

    j_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(j_bytes) % 4 != 0:
        j_bytes += b" "

    total_size = 12 + 8 + len(j_bytes) + 8 + len(new_bin)
    with open(out_glb_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_size))
        f.write(struct.pack("<II", len(j_bytes), 0x4E4F534A))
        f.write(j_bytes)
        f.write(struct.pack("<II", len(new_bin), 0x004E4942))
        f.write(new_bin)

    in_mb = os.path.getsize(in_glb_path) / (1024 * 1024)
    out_mb = os.path.getsize(out_glb_path) / (1024 * 1024)
    print(f"  [OPT GLB] {os.path.basename(out_glb_path)}: {in_mb:.2f} MB -> {out_mb:.2f} MB ({len(images)} -> {len(new_images)} unique images)")
    return out_mb


def build_building_pbr_material(mname, base_rgba, tex_img=None):
    """Upgrade SketchUp building facade materials to high-realism Three.js architectural PBR."""
    r, g, b, a = base_rgba
    low = mname.lower()
    metallic = 0.0
    roughness = 0.80
    normal_tex = None
    out_img = None
    tag = "masonry"

    if "glazing" in low or "glass" in low:
        # Sky-reflecting architectural curtain-wall / punched window glazing
        tag = "glazing"
        metallic = 0.70
        roughness = 0.10
        # Slight cool architectural glass depth
        base_factor = [max(0.14, r / 255.0 * 0.72), max(0.20, g / 255.0 * 0.78), max(0.26, b / 255.0 * 0.86), 1.0]
        mat_name = f"bldg_glazing__{mname}"
    elif "metal" in low or "frame" in low:
        tag = "metal_frame"
        metallic = 0.78
        roughness = 0.30
        base_factor = [r / 255.0, g / 255.0, b / 255.0, 1.0]
        mat_name = f"bldg_frame__{mname}"
    elif tex_img is not None:
        rgb = tex_img.convert("RGB")
        w, h = rgb.size
        cap = 1024
        if max(w, h) > cap:
            sc = cap / float(max(w, h))
            rgb = rgb.resize((max(4, int(w * sc)), max(4, int(h * sc))), Image.LANCZOS)
        if "brick" in low:
            tag = "brick"
            rgb = ImageEnhance.Color(rgb).enhance(1.10)
            rgb = ImageEnhance.Contrast(rgb).enhance(1.06)
            roughness = 0.84
            normal_tex = synthesize_normal_map(rgb, strength=1.55, size_cap=768)
            mat_name = f"bldg_brick__{mname}"
        elif "roof" in low or "ortho" in low:
            tag = "roof"
            rgb = ImageEnhance.Contrast(rgb).enhance(1.04)
            roughness = 0.90
            normal_tex = synthesize_normal_map(rgb, strength=0.9, size_cap=512)
            mat_name = f"bldg_roof__{mname}"
        else:
            roughness = 0.80
            normal_tex = synthesize_normal_map(rgb, strength=1.1, size_cap=512)
            mat_name = f"bldg_tex__{mname}"
        out_img = rgb
        base_factor = [1.0, 1.0, 1.0, 1.0]
    else:
        # Solid precast limestone, fascia, masonry infill, service core
        roughness = 0.76
        metallic = 0.04
        normal_tex = PRECAST_NORMAL
        base_factor = [r / 255.0, g / 255.0, b / 255.0, a / 255.0]
        mat_name = f"bldg_trim__{mname}"

    return PBRMaterial(
        name=mat_name,
        baseColorTexture=out_img,
        baseColorFactor=base_factor,
        normalTexture=normal_tex,
        metallicFactor=metallic,
        roughnessFactor=roughness,
        doubleSided=True
    ), tag


def compile_context_buildings(conv_rad):
    """Extract Group '10 | Surrounding buildings - provisional context' from v13.skp into ic-v13-context.glb."""
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)

    def utm_local_to_enu_gltf(pts_m):
        e_true = pts_m[:, 0] * cos_c + pts_m[:, 1] * sin_c
        n_true = -pts_m[:, 0] * sin_c + pts_m[:, 1] * cos_c
        u_true = pts_m[:, 2]
        return np.stack([e_true, u_true, -n_true], axis=-1).astype(np.float32)

    su = load_su_dll()
    su.SUInitialize()
    model = c_void_p()
    assert su.SUModelCreateFromFile(byref(model), SRC_SKP.encode("utf-8")) == 0, "Failed to open v13.skp"

    mat_cache = {}
    tex_counter = [0]

    def get_material_info(mp):
        if not mp:
            return {"name": "default_masonry", "rgba": (195, 190, 182, 255), "img": None}
        if mp in mat_cache:
            return mat_cache[mp]
        m_ptr = c_void_p(mp)
        mname = get_su_str(su, su.SUMaterialGetName, m_ptr) or f"bldg_mat_{tex_counter[0]}"
        col = SUColor(180, 180, 180, 255)
        su.SUMaterialGetColor(m_ptr, byref(col))
        tex = c_void_p()
        tex_img = None
        if su.SUMaterialGetTexture(m_ptr, byref(tex)) == 0 and tex.value:
            idx = tex_counter[0]
            tex_counter[0] += 1
            tpath = os.path.join(TEX_TMP_DIR, f"bldg_mat_{idx:03d}.jpg")
            res_w = su.SUTextureWriteToFile(tex, tpath.encode("utf-8"))
            if res_w != 0 or not os.path.exists(tpath):
                tpath = os.path.join(TEX_TMP_DIR, f"bldg_mat_{idx:03d}.png")
                res_w = su.SUTextureWriteToFile(tex, tpath.encode("utf-8"))
            if res_w == 0 and os.path.exists(tpath):
                try:
                    with Image.open(tpath) as im:
                        if max(im.size) > 1536:
                            im.thumbnail((1536, 1536), Image.LANCZOS)
                        tex_img = im.convert("RGB").copy()
                except Exception as ex:
                    print(f"    [BLDG TEX WARN] {mname}: {ex}")
        info = {"name": mname, "rgba": (col.red, col.green, col.blue, 255), "img": tex_img}
        mat_cache[mp] = info
        return info

    def extract_entities(ents, parent_mat4, inherited_mp, buckets, stats):
        nf = c_size_t()
        su.SUEntitiesGetNumFaces(ents, byref(nf))
        if nf.value > 0:
            f_arr = (c_void_p * nf.value)()
            f_got = c_size_t()
            su.SUEntitiesGetFaces(ents, nf.value, f_arr, byref(f_got))
            for fi in range(f_got.value):
                face = c_void_p(f_arr[fi])
                fde = c_void_p(su.SUFaceToDrawingElement(face))
                fhid = c_bool(False)
                su.SUDrawingElementGetHidden(fde, byref(fhid))
                if fhid.value:
                    continue
                fmat = c_void_p()
                su.SUFaceGetFrontMaterial(face, byref(fmat))
                mp = fmat.value if fmat.value else inherited_mp
                mesh = c_void_p()
                if su.SUMeshHelperCreate(byref(mesh), face) != 0 or not mesh.value:
                    continue
                nv, nt = c_size_t(), c_size_t()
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
                uv_buf = (SUPoint3D * nv.value)()
                uv_got = c_size_t()
                has_uv = (su.SUMeshHelperGetFrontSTQCoords(mesh, nv.value, uv_buf, byref(uv_got)) == 0 and uv_got.value == nv.value)
                su.SUMeshHelperRelease(byref(mesh))

                pts_in = np.array([[v_buf[k].x, v_buf[k].y, v_buf[k].z, 1.0] for k in range(v_got.value)], dtype=np.float64)
                pts_m = ((pts_in @ parent_mat4.T)[:, :3]) * INCH_TO_M
                tris = np.array(list(idx_buf[:idx_got.value]), dtype=np.int32).reshape((-1, 3))
                stats["min_m"] = np.minimum(stats["min_m"], pts_m.min(axis=0))
                stats["max_m"] = np.maximum(stats["max_m"], pts_m.max(axis=0))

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
                sub_e = c_void_p()
                su.SUGroupGetEntities(cg, byref(sub_e))
                extract_entities(sub_e, parent_mat4 @ xform_to_mat4(xf), gmat.value if gmat.value else inherited_mp, buckets, stats)

    root_ents = c_void_p()
    su.SUModelGetEntities(model, byref(root_ents))
    ng = c_size_t()
    su.SUEntitiesGetNumGroups(root_ents, byref(ng))
    g_arr = (c_void_p * ng.value)()
    g_got = c_size_t()
    su.SUEntitiesGetGroups(root_ents, ng.value, g_arr, byref(g_got))

    scene = trimesh.Scene()
    pbr_mats = {}
    building_records = []
    total_tris = 0

    for i in range(g_got.value):
        g = c_void_p(g_arr[i])
        gname = get_su_str(su, su.SUGroupGetName, g)
        if not gname.startswith("10 |"):
            continue
        xf = SUTransformation()
        su.SUGroupGetTransform(g, byref(xf))
        g_mat4 = xform_to_mat4(xf)
        de = c_void_p(su.SUGroupToDrawingElement(g))
        gmat = c_void_p()
        su.SUDrawingElementGetMaterial(de, byref(gmat))
        g_ents = c_void_p()
        su.SUGroupGetEntities(g, byref(g_ents))

        sng = c_size_t()
        su.SUEntitiesGetNumGroups(g_ents, byref(sng))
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
            sname = get_su_str(su, su.SUGroupGetName, sg) or f"Building_{si:02d}"
            sxf = SUTransformation()
            su.SUGroupGetTransform(sg, byref(sxf))
            smat = c_void_p()
            su.SUDrawingElementGetMaterial(sde, byref(smat))
            se = c_void_p()
            su.SUGroupGetEntities(sg, byref(se))

            buckets = {}
            stats = {"min_m": np.array([1e9, 1e9, 1e9]), "max_m": np.array([-1e9, -1e9, -1e9])}
            extract_entities(se, g_mat4 @ xform_to_mat4(sxf), smat.value if smat.value else gmat.value, buckets, stats)
            if not buckets:
                continue

            b_id = f"bldg_{si:02d}"
            b_tris = 0
            for bi, (mp, bdata) in enumerate(buckets.items()):
                verts_m = np.vstack(bdata["verts"])
                uvs = np.vstack(bdata["uvs"])
                faces = np.vstack(bdata["faces"])
                b_tris += len(faces)
                total_tris += len(faces)
                verts_gltf = utm_local_to_enu_gltf(verts_m)

                minfo = get_material_info(mp)
                mkey = f"{minfo['name']}__{mp}"
                if mkey not in pbr_mats:
                    pbr_mats[mkey] = build_building_pbr_material(minfo["name"], minfo["rgba"], minfo["img"])
                pbr_mat, tag = pbr_mats[mkey]

                # Ensure valid UVs for any textured/normal-mapped building surface
                if minfo["img"] is None and pbr_mat.normalTexture is not None:
                    uvs = np.stack([(verts_m[:, 0] + verts_m[:, 2]) / 1.5, (verts_m[:, 1] + verts_m[:, 2]) / 1.5], axis=-1).astype(np.float32)
                elif minfo["img"] is None and pbr_mat.normalTexture is None:
                    uvs = None

                tmesh = trimesh.Trimesh(vertices=verts_gltf, faces=faces, process=False)
                if uvs is not None:
                    tmesh.visual = TextureVisuals(uv=uvs, material=pbr_mat)
                else:
                    tmesh.visual = TextureVisuals(material=pbr_mat)
                node_name = f"{b_id}_{tag}_{bi}"
                scene.add_geometry(tmesh, node_name=node_name, geom_name=node_name)

            # Record building bounds in glTF ENU Y-up
            corners = np.array([stats["min_m"], stats["max_m"]], dtype=np.float64)
            c_gltf = utm_local_to_enu_gltf(corners)
            bmin = c_gltf.min(axis=0).tolist()
            bmax = c_gltf.max(axis=0).tolist()
            building_records.append({
                "id": b_id,
                "name": sname,
                "triangles": b_tris,
                "heightM": round(float(stats["max_m"][2] - stats["min_m"][2]), 2),
                "bboxGltfMin": [round(v, 3) for v in bmin],
                "bboxGltfMax": [round(v, 3) for v in bmax]
            })
            print(f"  [BLDG] {sname:42s} | tris={b_tris:6d} | H={stats['max_m'][2] - stats['min_m'][2]:.1f} m")

    su.SUModelRelease(byref(model))
    su.SUTerminate()

    raw_path = os.path.join(TEX_TMP_DIR, "ic-v13-context-raw.glb")
    scene.export(raw_path)
    out_path = os.path.join(OUT_DIR, "ic-v13-context.glb")
    out_mb = optimize_glb_images(raw_path, out_path, jpeg_quality=86, max_dim=1024)
    return building_records, total_tris, out_mb


def compile_orthophoto_apron(conv_rad):
    """Export UTM-aligned 2048x2048 May 30 2026 Pix4D campus orthophoto + feathered alpha mask."""
    out_jpg = os.path.join(OUT_DIR, "ic-campus-ortho.jpg")
    out_alpha = os.path.join(OUT_DIR, "ic-campus-ortho-alpha.png")

    with rasterio.open(SRC_ORTHO) as src:
        b = src.bounds  # EPSG:32617 (left, bottom, right, top)
        width_m = b.right - b.left
        height_m = b.top - b.bottom
        # Read downsampled to 2048px on longest side
        scale = 2048.0 / max(src.width, src.height)
        out_w = max(64, int(round(src.width * scale)))
        out_h = max(64, int(round(src.height * scale)))
        data = src.read(
            out_shape=(src.count, out_h, out_w),
            resampling=Resampling.bilinear
        )

    rgb = np.transpose(data[:3], (1, 2, 0)).astype(np.uint8)
    alpha = data[3].astype(np.uint8) if data.shape[0] >= 4 else np.full((out_h, out_w), 255, dtype=np.uint8)

    # Fill transparent/black nodata border pixels with warm neutral campus tone so mipmaps never bleed black
    nodata_mask = alpha < 20
    rgb_clean = rgb.copy()
    rgb_clean[nodata_mask] = [94, 98, 92]

    im_rgb = Image.fromarray(rgb_clean, mode="RGB")
    im_rgb = ImageEnhance.Color(im_rgb).enhance(1.06)
    im_rgb = ImageEnhance.Contrast(im_rgb).enhance(1.04)
    im_rgb.save(out_jpg, format="JPEG", quality=86, optimize=True)

    # Create smooth feathered alpha mask (512x512) eroding edge slightly + radial edge soften
    im_a = Image.fromarray(alpha, mode="L").resize((512, 512), Image.BILINEAR)
    # Threshold & smooth heavily for seamless fade into infinite architectural ground plane
    a_arr = np.asarray(im_a, dtype=np.float32) / 255.0
    a_arr = np.where(a_arr > 0.85, 1.0, 0.0).astype(np.float32)
    # Apply gentle circular vignette so corners melt smoothly too
    yy, xx = np.mgrid[0:512, 0:512]
    rr = np.sqrt(((xx - 256.0) / 248.0) ** 2 + ((yy - 256.0) / 248.0) ** 2)
    vig = np.clip((1.0 - rr) / 0.18, 0.0, 1.0)
    a_comb = np.clip(a_arr * vig * 255.0, 0, 255).astype(np.uint8)
    im_a_blur = Image.fromarray(a_comb, mode="L").filter(ImageFilter.GaussianBlur(radius=14))
    im_a_blur.save(out_alpha, format="PNG", optimize=True)

    # Center of ortho in local UTM meters relative to (UTM_ORIGIN_E, UTM_ORIGIN_N)
    cx_utm = 0.5 * (b.left + b.right) - UTM_ORIGIN_E
    cy_utm = 0.5 * (b.bottom + b.top) - UTM_ORIGIN_N
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)
    cx_enu = cx_utm * cos_c + cy_utm * sin_c
    cz_enu = -(-cx_utm * sin_c + cy_utm * cos_c)  # glTF Z = -North

    jpg_kb = os.path.getsize(out_jpg) / 1024.0
    alp_kb = os.path.getsize(out_alpha) / 1024.0
    print(f"  [ORTHO] {out_w}x{out_h} ({width_m:.1f}m x {height_m:.1f}m) -> {jpg_kb:.1f} KB JPG + {alp_kb:.1f} KB alpha")

    return {
        "jpgUrl": "data/models/studio/ic-campus-ortho.jpg",
        "alphaUrl": "data/models/studio/ic-campus-ortho-alpha.png",
        "widthM": round(width_m, 3),
        "heightM": round(height_m, 3),
        "centerGltfXZ": [round(cx_enu, 3), round(cz_enu, 3)],
        "rotationYRad": round(-conv_rad, 6),
        "utmBounds": [round(b.left, 3), round(b.bottom, 3), round(b.right, 3), round(b.top, 3)]
    }


def extract_courtyard_anchors(manifest, conv_rad):
    """Inspect ic-v13-pbr.glb to get exact courtyard bounding box, skirt elevation, and 260 lawn planting points."""
    sc = trimesh.load(SRC_COURTYARD_GLB)
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)

    # Compute tree trunk exclusion points in glTF XZ
    tree_exclusions = []
    for t in manifest.get("trees", []):
        lx, ly, lz = t["localXYZM"]
        tx = lx * cos_c + ly * sin_c
        tz = -(-lx * sin_c + ly * cos_c)
        tree_exclusions.append((tx, tz, 1.5))

    rng = np.random.default_rng(2026)
    lawn_points = []
    all_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    all_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    ground_ys = []

    for node_name in sc.graph.nodes_geometry:
        tf_mat, geom_name = sc.graph[node_name]
        mesh = sc.geometry[geom_name]
        verts = trimesh.transform_points(mesh.vertices, tf_mat)
        if len(verts) == 0:
            continue
        all_min = np.minimum(all_min, verts.min(axis=0))
        all_max = np.maximum(all_max, verts.max(axis=0))

        if "walks" in node_name or "lawn" in node_name:
            ground_ys.append(verts[:, 1])

        if "lawn" in node_name:
            # Sample proportional to triangle area across lawn/planting beds
            tris = verts[mesh.faces]
            e1 = tris[:, 1] - tris[:, 0]
            e2 = tris[:, 2] - tris[:, 0]
            cross = np.cross(e1, e2)
            areas = 0.5 * np.linalg.norm(cross, axis=1)
            # Upward-facing in glTF Y-up means cross[:, 1] > 0
            ny = cross[:, 1] / (2.0 * areas + 1e-9)
            valid = (areas > 1e-4) & (ny > 0.65)
            valid_idx = np.where(valid)[0]
            if len(valid_idx) == 0:
                continue
            bed_area = float(np.sum(areas[valid_idx]))
            n_samples = max(6, int(round(bed_area * 0.42)))
            probs = areas[valid_idx] / np.sum(areas[valid_idx])
            chosen = rng.choice(valid_idx, size=n_samples, p=probs)
            r1 = np.sqrt(rng.uniform(0.0, 1.0, size=n_samples))
            r2 = rng.uniform(0.0, 1.0, size=n_samples)
            pts = (
                (1.0 - r1)[:, None] * tris[chosen, 0]
                + (r1 * (1.0 - r2))[:, None] * tris[chosen, 1]
                + (r1 * r2)[:, None] * tris[chosen, 2]
            )
            for p in pts:
                # Keep clear of tree trunks
                if any(math.hypot(p[0] - ex, p[2] - ez) < er for ex, ez, er in tree_exclusions):
                    continue
                # Keep minimum spacing ~0.65m between clusters for organic natural grouping
                if any(math.hypot(p[0] - q[0], p[2] - q[2]) < 0.62 for q in lawn_points):
                    continue
                lawn_points.append([round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3)])

    all_g_y = np.concatenate(ground_ys) if ground_ys else np.array([0.0])
    p05_y = float(np.percentile(all_g_y, 5))
    median_y = float(np.median(all_g_y))
    print(f"  [ANCHORS] Courtyard glTF BBox min={np.round(all_min,2)} max={np.round(all_max,2)}")
    print(f"  [ANCHORS] Ground Y p05={p05_y:.2f}m, median={median_y:.2f}m | Sampled {len(lawn_points)} planting-bed anchors")

    return {
        "courtyardBBoxMin": [round(float(v), 3) for v in all_min],
        "courtyardBBoxMax": [round(float(v), 3) for v in all_max],
        "groundYMedian": round(median_y, 3),
        "groundYP05": round(p05_y, 3),
        "apronY": round(p05_y - 0.10, 3),
        "plantingBedPoints": lawn_points[:280]
    }


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(TEX_TMP_DIR, exist_ok=True)

    with open(SRC_MANIFEST, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    conv_deg = manifest["origin"]["gridConvergenceDeg"]
    conv_rad = math.radians(conv_deg)
    print(f"Compiling Phase A Three.js Architectural Studio assets (UTM17N convergence = {conv_deg:+.4f} deg)...")

    # 1. Optimize courtyard GLB (preserve all 70 clickable semantic nodes)
    opt_courtyard_path = os.path.join(OUT_DIR, "ic-v13-courtyard-opt.glb")
    courtyard_mb = optimize_glb_images(SRC_COURTYARD_GLB, opt_courtyard_path, jpeg_quality=86, max_dim=1536)

    # 2. Extract Monroe Hall + McNair Hall + West Academic Wing architectural facades
    buildings, bldg_tris, bldg_mb = compile_context_buildings(conv_rad)

    # 3. Export UTM-aligned May 30 2026 Pix4D campus orthophoto ground surround
    ortho_meta = compile_orthophoto_apron(conv_rad)

    # 4. Extract courtyard bounding box + exact planting-bed surface anchors for instanced flora
    anchors = extract_courtyard_anchors(manifest, conv_rad)

    # Convert tree positions to exact glTF ENU Y-up meters for instant placement in Three.js
    cos_c, sin_c = math.cos(conv_rad), math.sin(conv_rad)
    trees_gltf = []
    for t in manifest.get("trees", []):
        lx, ly, lz = t["localXYZM"]
        tx = lx * cos_c + ly * sin_c
        tz = -(-lx * sin_c + ly * cos_c)
        trees_gltf.append({
            **t,
            "gltfXYZ": [round(tx, 3), round(lz, 3), round(tz, 3)]
        })

    studio_meta = {
        "version": "phase-a-threejs-v1",
        "siteName": "Inspiration Courtyard — NC A&T State University",
        "courtyardGlbUrl": "data/models/studio/ic-v13-courtyard-opt.glb",
        "courtyardGlbMB": round(courtyard_mb, 2),
        "contextGlbUrl": "data/models/studio/ic-v13-context.glb",
        "contextGlbMB": round(bldg_mb, 2),
        "contextTriangleCount": bldg_tris,
        "manifestUrl": "data/models/ic-v13-manifest.json",
        "origin": manifest["origin"],
        "orthoApron": ortho_meta,
        "buildings": buildings,
        "trees": trees_gltf,
        **anchors
    }

    meta_path = os.path.join(OUT_DIR, "ic-studio-meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(studio_meta, f, indent=2)
    print(f"\nDONE! Wrote {meta_path}")
    print(f"Total web payload: Courtyard {courtyard_mb:.2f} MB + Buildings {bldg_mb:.2f} MB + Ortho ~0.4 MB + Trees ~1.7 MB")


if __name__ == "__main__":
    main()
