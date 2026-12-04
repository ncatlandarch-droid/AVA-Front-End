"""
compile_studio_phase_c_prep.py — AVA Phase C 3D Gaussian Splatting Dataset Preparer
Prepares William's 108 continuous overcast May 1, 2026 Pixel 10 Pro walk-around photos
of Inspiration Courtyard into a clean, EXIF-baked 1600px COLMAP + Brush v0.3.0 workspace
on D:\\3DGS_Workspace\\IC_20260501, plus metric AVA ENU GPS priors for exact alignment
with ic-v13-courtyard-opt.glb.

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio (Phase C: 3DGS)
"""

import os
import glob
import json
import math
from PIL import Image, ImageOps

SRC_DIR = r"C:\Users\Chris\Desktop\WEBSITES\_ARCHIVE\Aggie Virtual Architect Application\0-Inspiration Courtyard"
META_PATH = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4\data\models\studio\ic-studio-meta.json"
OUT_WS = r"D:\3DGS_Workspace\IC_20260501"
OUT_IMG_DIR = os.path.join(OUT_WS, "images")
MAX_SIDE = 1600


def extract_gps_lat_lon_alt(img):
    ex = img.getexif()
    gps = ex.get_ifd(0x8825) if ex else None
    if not gps or 2 not in gps or 4 not in gps:
        return None
    dms = lambda v: float(v[0]) + float(v[1]) / 60.0 + float(v[2]) / 3600.0
    lat = dms(gps[2]) * (-1.0 if gps.get(1) == "S" else 1.0)
    lon = dms(gps[4]) * (-1.0 if gps.get(3) == "W" else 1.0)
    alt = float(gps[6]) if 6 in gps else 206.5
    if gps.get(5) == 1:
        alt = -alt
    return (lat, lon, alt)


def latlon_to_ava_enu(lat, lon, alt, origin):
    """Convert WGS84 lat/lon/alt to local ENU meters matching ic-v13-courtyard-opt.glb (+X East, +Y Up, -Z North)."""
    lat0 = origin["lat"]
    lon0 = origin["lng"]
    m_per_deg_lat = 110959.0
    m_per_deg_lon = 111320.0 * math.cos(math.radians(lat0))
    east_m = (lon - lon0) * m_per_deg_lon
    north_m = (lat - lat0) * m_per_deg_lat
    # Standard right-handed ENU for COLMAP model_aligner: (East, North, Up_local)
    up_local_m = 2.2  # Eye-level ~1.5m above ~0.7m courtyard floor (Pixel GPS altitude has +-10m noise!)
    return (east_m, north_m, up_local_m)


def main():
    os.makedirs(OUT_IMG_DIR, exist_ok=True)
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)
    origin = meta["origin"]

    # Strict filter: continuous overcast May 1 12:27..12:34 Inspiration Courtyard walk-around session
    src_files = sorted(glob.glob(os.path.join(SRC_DIR, "PXL_20260501_12*.jpg")))
    print(f"Found {len(src_files)} continuous overcast courtyard photos.")

    priors = []
    geo_lines = []
    sizes = set()

    for idx, src_path in enumerate(src_files, start=1):
        fname = f"ic_{idx:04d}.jpg"
        dst_path = os.path.join(OUT_IMG_DIR, fname)

        with Image.open(src_path) as im:
            gps = extract_gps_lat_lon_alt(im)
            # Bake EXIF orientation cleanly into pixel buffer so COLMAP/Brush share identical geometry
            im_rot = ImageOps.exif_transpose(im).convert("RGB")
            w, h = im_rot.size
            if max(w, h) > MAX_SIDE:
                scale = MAX_SIDE / float(max(w, h))
                nw, nh = int(round(w * scale)), int(round(h * scale))
                im_rot = im_rot.resize((nw, nh), Image.Resampling.LANCZOS)
            sizes.add(im_rot.size)
            im_rot.save(dst_path, "JPEG", quality=94, optimize=True)

        if gps:
            e_m, n_m, u_m = latlon_to_ava_enu(gps[0], gps[1], gps[2], origin)
            priors.append({
                "image": fname,
                "src": os.path.basename(src_path),
                "lat": round(gps[0], 7),
                "lon": round(gps[1], 7),
                "enu": [round(e_m, 3), round(n_m, 3), round(u_m, 3)]
            })
            # COLMAP model_aligner line: IMAGE_NAME X Y Z (East, North, Up)
            geo_lines.append(f"{fname} {e_m:.4f} {n_m:.4f} {u_m:.4f}")

    with open(os.path.join(OUT_WS, "gps_priors.json"), "w", encoding="utf-8") as f:
        json.dump({"origin": origin, "count": len(priors), "cameras": priors}, f, indent=2)
    with open(os.path.join(OUT_WS, "geo_enu_priors.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(geo_lines) + "\n")

    print(f"Prepared {len(src_files)} EXIF-baked images in {OUT_IMG_DIR}")
    print(f"Image dimensions: {sorted(sizes)} | GPS priors written: {len(priors)}")


if __name__ == "__main__":
    main()
