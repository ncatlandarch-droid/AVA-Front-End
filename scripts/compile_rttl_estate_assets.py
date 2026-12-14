"""Compile 66.1-acre ReThinking The Leaf (Parcel 84-33, 240 Halifax Rd) GIS data,
interpolated USGS contour elevation grid, 4 co-registered 3D terrain drape textures,
and the clean whole-parcel AVA Design Studio baseline.
"""
import json
import math
import os
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC_ROOT = r"c:\Users\Chris\Desktop\WEBSITES\ReThinking the Leaf Farm Website"
AVA_ROOT = r"c:\Users\Chris\Desktop\WEBSITES\AVA V.4"
OUT_DIR = os.path.join(AVA_ROOT, "data", "rttl")
os.makedirs(OUT_DIR, exist_ok=True)

FT_TO_M = 0.3048

# Exact inner map frame inside the 4800x7201 map-01..04 plates (verified from pixels)
# Crop Y bottom slightly above the scale bar / legend box while retaining 100% of parcel + southern creek!
CROP_U0, CROP_U1 = 192 / 4800.0, 4608 / 4800.0   # 0.0400 .. 0.9600
CROP_V0, CROP_V1 = 396 / 7201.0, 6445 / 7201.0   # 0.0550 .. 0.8950 (clears legend box cleanly, keeps 100% of parcel!)


def load_site_base():
    raw = open(os.path.join(SRC_ROOT, "js", "site-base-data.js"), encoding="latin-1").read()
    m = re.search(r"window\.SITE_BASE\s*=\s*(\{.*\})\s*;?\s*$", raw, re.S)
    if not m:
        raise RuntimeError("Could not parse window.SITE_BASE")
    return json.loads(m.group(1))


def flatten_polylines(obj):
    """Return list of polylines [[x,y], ...] from arbitrary nested line/polygon arrays."""
    out = []
    if not isinstance(obj, list) or not obj:
        return out
    # Check if obj is a single polyline [[x,y], [x,y], ...]
    if isinstance(obj[0], list) and len(obj[0]) == 2 and isinstance(obj[0][0], (int, float)):
        return [obj]
    for item in obj:
        out.extend(flatten_polylines(item))
    return out


def build_elevation_grid(site_base, x0, x1, y0, y1, nx=96, ny=136):
    """Interpolate smooth rolling Piedmont elevation field (in feet) from the 25 USGS contours
    and drainage stream valleys using vectorized IDW + Gaussian smoothing.
    """
    sample_pts = []
    sample_z = []

    for c in site_base.get("contours", []):
        elev = float(c.get("elev", 295))
        lines = flatten_polylines(c.get("line", []))
        for line in lines:
            # Subsample along polyline every ~25 ft for uniform weighting
            prev = None
            for pt in line:
                px, py = float(pt[0]), float(pt[1])
                if prev is None or math.hypot(px - prev[0], py - prev[1]) >= 22.0:
                    sample_pts.append((px, py))
                    sample_z.append(elev)
                    prev = (px, py)

    # Add gentle creek-bottom anchors along the lowest southern & western drainage channels
    # (map-01 shows southern creek around 255-262 ft, western stream around 265-272 ft)
    for d in site_base.get("drainage", []):
        for line in flatten_polylines(d):
            for i in range(0, len(line), max(1, len(line) // 8)):
                px, py = float(line[i][0]), float(line[i][1])
                # Southern creek (y > 3050) drops to ~258 ft; western mid-creek ~270 ft
                if py > 3050:
                    sample_pts.append((px, py))
                    sample_z.append(258.0)
                elif px < 750 and 1600 < py < 2300:
                    sample_pts.append((px, py))
                    sample_z.append(268.0)

    pts = np.array(sample_pts, dtype=np.float64)   # (M, 2)
    zs = np.array(sample_z, dtype=np.float64)      # (M,)

    gx = np.linspace(x0, x1, nx)
    gy = np.linspace(y0, y1, ny)
    XX, YY = np.meshgrid(gx, gy)  # (ny, nx)
    grid = np.zeros((ny, nx), dtype=np.float64)

    # K-nearest IDW (k=14, power=2.2) for accurate, artifact-free Piedmont terrain
    K = 14
    for row in range(ny):
        q = np.stack([XX[row], YY[row]], axis=1)  # (nx, 2)
        dx = q[:, None, 0] - pts[None, :, 0]
        dy = q[:, None, 1] - pts[None, :, 1]
        d2 = dx * dx + dy * dy + 64.0  # 8 ft softening radius
        idx = np.argpartition(d2, K, axis=1)[:, :K]
        near_d2 = np.take_along_axis(d2, idx, axis=1)
        near_z = zs[idx]
        w = 1.0 / (near_d2 ** 1.15)
        grid[row] = np.sum(w * near_z, axis=1) / np.sum(w, axis=1)

    # Gentle 2-pass separable box/Gaussian smoothing for organic landform flow
    kernel = np.array([1, 4, 6, 4, 1], dtype=np.float64) / 16.0
    for _ in range(2):
        # Smooth X
        pad_x = np.pad(grid, ((0, 0), (2, 2)), mode="edge")
        grid = sum(kernel[k] * pad_x[:, k:k + nx] for k in range(5))
        # Smooth Y
        pad_y = np.pad(grid, ((2, 2), (0, 0)), mode="edge")
        grid = sum(kernel[k] * pad_y[k:k + ny, :] for k in range(5))

    return grid


def compile_textures():
    """Crop the 4800x7201 co-registered GIS map plates cleanly inside the map frame
    (excluding paper margins, title header, and bottom legend/scale bar).
    """
    plates = [
        ("map-04.png", "rttl_drape_composite.jpg", 1536, 86),
        ("map-01.png", "rttl_drape_topo.jpg", 1536, 84),
        ("map-02.png", "rttl_drape_hydro.jpg", 1536, 84),
        ("map-03.png", "rttl_drape_soils.jpg", 1536, 84),
    ]
    for src_name, dst_name, target_w, qual in plates:
        im = Image.open(os.path.join(SRC_ROOT, "images", src_name)).convert("RGB")
        w, h = im.size
        box = (int(round(w * CROP_U0)), int(round(h * CROP_V0)),
               int(round(w * CROP_U1)), int(round(h * CROP_V1)))
        cropped = im.crop(box)
        target_h = int(round(target_w * (cropped.height / cropped.width)))
        resized = cropped.resize((target_w, target_h), Image.LANCZOS)
        out_path = os.path.join(OUT_DIR, dst_name)
        resized.save(out_path, "JPEG", quality=qual, optimize=True)
        print(f"Saved {dst_name}: {resized.size} ({os.path.getsize(out_path)//1024} KB)")

    # Also build clean Whole-Parcel AVA Design Studio baseline (1200 px wide, crisp parcel outline!)
    im4 = Image.open(os.path.join(SRC_ROOT, "images", "map-04.png")).convert("RGB")
    w, h = im4.size
    box = (int(round(w * CROP_U0)), int(round(h * CROP_V0)),
           int(round(w * CROP_U1)), int(round(h * CROP_V1)))
    estate_im = im4.crop(box)
    tw = 1152
    th = int(round(tw * (estate_im.height / estate_im.width)))
    estate_im = estate_im.resize((tw, th), Image.LANCZOS)
    baseline_path = os.path.join(AVA_ROOT, "baselines", "rethinking-the-leaf-estate.jpg")
    estate_im.save(baseline_path, "JPEG", quality=88, optimize=True)
    print(f"Saved baselines/rethinking-the-leaf-estate.jpg: {estate_im.size} ({os.path.getsize(baseline_path)//1024} KB)")


def round_nested(obj, digits=1):
    if isinstance(obj, float):
        return round(obj, digits)
    if isinstance(obj, list):
        return [round_nested(v, digits) for v in obj]
    if isinstance(obj, dict):
        return {k: round_nested(v, digits) for k, v in obj.items()}
    return obj


def main():
    B = load_site_base()
    wf = float(B["image"]["widthFt"])
    hf = float(B["image"]["heightFt"])

    x0, x1 = wf * CROP_U0, wf * CROP_U1
    y0, y1 = hf * CROP_V0, hf * CROP_V1
    cw_ft = x1 - x0
    ch_ft = y1 - y0
    cx_ft = (x0 + x1) * 0.5
    cy_ft = (y0 + y1) * 0.5

    print(f"Board: {wf:.1f} x {hf:.1f} ft | Cropped 3D world: {cw_ft:.1f} x {ch_ft:.1f} ft ({cw_ft*FT_TO_M:.1f} x {ch_ft*FT_TO_M:.1f} m)")

    grid = build_elevation_grid(B, x0, x1, y0, y1, nx=96, ny=136)
    z_min = float(np.min(grid))
    z_max = float(np.max(grid))
    print(f"Interpolated Piedmont terrain elevation: {z_min:.1f} ft .. {z_max:.1f} ft (relief: {z_max - z_min:.1f} ft)")

    # Store quantized height grid in tenths of a foot above z_min for ultra-compact JSON (~55 KB)
    q_grid = np.round((grid - z_min) * 10.0).astype(int).tolist()

    out_data = {
        "name": "ReThinking The Leaf — 66.1-Acre Agrotherapy & Agritourism Estate",
        "address": "240 Halifax Road, Lawrenceville, VA 23868 (Parcel 84-33, Brunswick County)",
        "acres": 66.1,
        "ftToM": FT_TO_M,
        "board": {"widthFt": round(wf, 1), "heightFt": round(hf, 1)},
        "cropFt": {
            "x0": round(x0, 2), "x1": round(x1, 2),
            "y0": round(y0, 2), "y1": round(y1, 2),
            "widthFt": round(cw_ft, 2), "heightFt": round(ch_ft, 2),
            "centerXFt": round(cx_ft, 2), "centerYFt": round(cy_ft, 2)
        },
        "terrain": {
            "nx": 96,
            "ny": 136,
            "zMinFt": round(z_min, 2),
            "zMaxFt": round(z_max, 2),
            "scaleDiv": 10.0,
            "grid": q_grid
        },
        "parcel": round_nested(B.get("parcel", []), 1),
        "pines": round_nested(B.get("pines", []), 1),
        "vegetation": round_nested(B.get("vegetation", {}), 1),
        "homestead": round_nested(B.get("homestead", {}), 1),
        "roads": round_nested(B.get("roads", []), 1),
        "drainage": round_nested(B.get("drainage", []), 1),
        "contours": round_nested(B.get("contours", []), 1),
        "analysis": round_nested(B.get("analysis", {}), 1),
        "zones": round_nested(B.get("zones", {}), 1),
        "drapes": {
            "composite": "data/rttl/rttl_drape_composite.jpg",
            "topo": "data/rttl/rttl_drape_topo.jpg",
            "hydro": "data/rttl/rttl_drape_hydro.jpg",
            "soils": "data/rttl/rttl_drape_soils.jpg"
        }
    }

    json_path = os.path.join(OUT_DIR, "rttl_site_data.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(out_data, f, separators=(",", ":"))
    print(f"Saved data/rttl/rttl_site_data.json ({os.path.getsize(json_path)//1024} KB)")

    compile_textures()
    print("RTTL 66.1-acre asset compilation complete!")


if __name__ == "__main__":
    main()
