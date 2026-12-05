"""
compile_studio_phase_b.py — AVA Phase B DD/CD Vector CAD & 1-ft Contour Compiler
Extracts exact true-scale 2D plan-view CAD polylines & 1-ft topographic contours from:
  - data/models/studio/ic-v13-courtyard-opt.glb (all 70 semantic parts)
  - data/models/studio/ic-v13-context.glb       (Monroe Hall, McNair Hall, West Academic Wing)
  - data/models/ic-v13-manifest.json            (part categories & metadata)

Outputs:
  data/models/studio/ic-cad-vectors.json — Lightweight (<150 KB) exact ENU metric 2D CAD layers
  ready for:
    1. Live 3D/2D 1-ft Topographic Contours overlay in Three.js
    2. Layered AutoCAD R12/2000 .DXF export at exact 1:1 US Survey Feet
    3. Crisp 24"x36" ARCH D Multi-Sheet DD/CD Drawing Set (L-101, L-201, L-301)

Think! Design and Planning, LLC — AVA V.4 Architectural 3D & DD/CD Studio
"""

import os
import json
import math
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, MultiPolygon, MultiPoint, LineString, box
from shapely.ops import unary_union
import trimesh

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
COURTYARD_GLB = os.path.join(STUDIO_DIR, "ic-v13-courtyard-opt.glb")
CONTEXT_GLB = os.path.join(STUDIO_DIR, "ic-v13-context.glb")
MANIFEST_PATH = os.path.join(AVA_ROOT, "data", "models", "ic-v13-manifest.json")
META_PATH = os.path.join(STUDIO_DIR, "ic-studio-meta.json")
OUT_CAD_JSON = os.path.join(STUDIO_DIR, "ic-cad-vectors.json")

M_TO_FT = 3.280839895
UTM_ORIGIN_Z_M = 205.0  # Real Greensboro elevation datum (~672.6 ft NAVD88/WGS84)


def raster_footprint_polygons(xz_pts, cell=0.45, simplify_tol=0.22, min_area=0.4):
    """Build crisp 2D plan footprint polygon(s) in glTF XZ meters from surface sample points."""
    if len(xz_pts) < 3:
        return []
    gx = np.floor(xz_pts[:, 0] / cell).astype(np.int32)
    gz = np.floor(xz_pts[:, 1] / cell).astype(np.int32)
    uniq = set(zip(gx.tolist(), gz.tolist()))
    boxes = [box(cx * cell, cz * cell, (cx + 1) * cell, (cz + 1) * cell) for cx, cz in uniq]
    u = unary_union(boxes)
    if u.is_empty:
        return []
    # Smooth stair-stepping gently while keeping sharp architectural corners
    u = u.buffer(cell * 0.25, join_style=2).buffer(-cell * 0.25, join_style=2).simplify(simplify_tol, preserve_topology=True)
    polys = list(u.geoms) if u.geom_type == "MultiPolygon" else ([u] if u.geom_type == "Polygon" else [])
    rings = []
    for p in polys:
        if p.area < min_area:
            continue
        ext = [[round(float(x), 3), round(float(z), 3)] for x, z in list(p.exterior.coords)[:-1]]
        if len(ext) >= 3:
            rings.append(ext)
    return rings


def marching_squares_contours(grid_z, xs, zs, valid_mask, levels):
    """Pure numpy Marching Squares extracting clean continuous contour polylines (zero matplotlib dependency!)."""
    nz, nx = grid_z.shape
    results = []

    for lvl in levels:
        segs = []
        for r in range(nz - 1):
            for c in range(nx - 1):
                if not (valid_mask[r, c] and valid_mask[r, c + 1] and valid_mask[r + 1, c + 1] and valid_mask[r + 1, c]):
                    continue
                v0 = grid_z[r, c]
                v1 = grid_z[r, c + 1]
                v2 = grid_z[r + 1, c + 1]
                v3 = grid_z[r + 1, c]
                mask = (1 if v0 >= lvl else 0) | (2 if v1 >= lvl else 0) | (4 if v2 >= lvl else 0) | (8 if v3 >= lvl else 0)
                if mask == 0 or mask == 15:
                    continue

                def interp(x1, z1, a, x2, z2, b):
                    t = (lvl - a) / (b - a + 1e-12)
                    t = max(0.0, min(1.0, float(t)))
                    return (x1 + t * (x2 - x1), z1 + t * (z2 - z1))

                x0, x1_c = float(xs[c]), float(xs[c + 1])
                z0, z1_r = float(zs[r]), float(zs[r + 1])
                e_pts = {}
                if (mask & 1) != ((mask >> 1) & 1):
                    e_pts[0] = interp(x0, z0, v0, x1_c, z0, v1)
                if ((mask >> 1) & 1) != ((mask >> 2) & 1):
                    e_pts[1] = interp(x1_c, z0, v1, x1_c, z1_r, v2)
                if ((mask >> 2) & 1) != ((mask >> 3) & 1):
                    e_pts[2] = interp(x1_c, z1_r, v2, x0, z1_r, v3)
                if ((mask >> 3) & 1) != (mask & 1):
                    e_pts[3] = interp(x0, z1_r, v3, x0, z0, v0)

                keys = list(e_pts.keys())
                if len(keys) == 2:
                    segs.append((e_pts[keys[0]], e_pts[keys[1]]))
                elif len(keys) == 4:
                    segs.append((e_pts[0], e_pts[1]))
                    segs.append((e_pts[2], e_pts[3]))

        # Stitch segments into continuous polylines cleanly
        def qkey(pt):
            return (round(pt[0], 3), round(pt[1], 3))

        adj = {}
        for idx, (a, b) in enumerate(segs):
            adj.setdefault(qkey(a), []).append((idx, b))
            adj.setdefault(qkey(b), []).append((idx, a))

        used = [False] * len(segs)
        polylines = []
        for idx, (a, b) in enumerate(segs):
            if used[idx]:
                continue
            used[idx] = True
            chain = [a, b]
            # Extend forward
            while True:
                k = qkey(chain[-1])
                nxt = None
                for si, pt in adj.get(k, []):
                    if not used[si]:
                        used[si] = True
                        nxt = pt
                        break
                if nxt is None:
                    break
                chain.append(nxt)
            # Extend backward
            while True:
                k = qkey(chain[0])
                prv = None
                for si, pt in adj.get(k, []):
                    if not used[si]:
                        used[si] = True
                        prv = pt
                        break
                if prv is None:
                    break
                chain.insert(0, prv)

            if len(chain) >= 4:
                # Gently smooth & subsample polyline for crisp architectural CAD lines
                arr = np.array(chain, dtype=np.float64)
                if len(arr) >= 6:
                    arr[1:-1] = 0.25 * arr[:-2] + 0.5 * arr[1:-1] + 0.25 * arr[2:]
                sub = arr[::2] if len(arr) > 10 else arr
                if not np.allclose(sub[-1], arr[-1]):
                    sub = np.vstack([sub, arr[-1]])
                polylines.append([[round(float(p[0]), 3), round(float(p[1]), 3)] for p in sub])

        if polylines:
            elev_m_local = round((lvl / M_TO_FT) - UTM_ORIGIN_Z_M, 3)
            results.append({
                "elevFt": int(lvl),
                "elevLocalM": elev_m_local,
                "major": (int(lvl) % 2 == 0),
                "polylines": polylines
            })
    return results


def main():
    print("Compiling Phase B 2D CAD vector layers & 1-ft topographic contours...")
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)

    part_by_id = {p["nodeId"]: p for p in manifest.get("parts", [])}
    c_scene = trimesh.load(COURTYARD_GLB)
    b_scene = trimesh.load(CONTEXT_GLB)

    cat_xy = {
        "walks": [], "covered": [], "lawn": [], "seating": [],
        "stairs": [], "awnings": [], "sculpture": [], "equipment": [], "lights": {}
    }
    ground_pts_3d = []

    for n in c_scene.graph.nodes_geometry:
        base_id = n.split("_m")[0] if "_m" in n else n
        pinfo = part_by_id.get(base_id)
        if not pinfo:
            continue
        tf, g = c_scene.graph[n]
        m = c_scene.geometry[g]
        v = trimesh.transform_points(m.vertices, tf)
        cat = pinfo["category"]

        # Dense triangle centroids + vertices for clean polygon footprint reconstruction
        tris = v[m.faces]
        cross = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        areas = 0.5 * np.linalg.norm(cross, axis=1)
        ny = cross[:, 1] / (2.0 * areas + 1e-9)
        up = tris[(areas > 1e-4) & (ny > 0.45)]

        if cat in ("walks", "covered", "lawn") and len(up):
            centers = up.mean(axis=1)
            ground_pts_3d.append(centers)
            cat_xy[cat].append(np.vstack([up.reshape(-1, 3)[:, [0, 2]], centers[:, [0, 2]]]))
        elif cat in ("seating", "stairs", "awnings"):
            cat_xy[cat].append(v[:, [0, 2]])
        elif cat == "lights":
            cat_xy["lights"].setdefault(base_id, {"name": pinfo["name"], "pts": []})["pts"].append(v[:, [0, 2]])
        elif cat == "sculpture":
            cat_xy["sculpture"].append(v[:, [0, 2]])
        elif cat == "equipment":
            cat_xy["equipment"].append(v[:, [0, 2]])

    # 1. Extract 2D CAD polygons for each courtyard layer
    layers = {}
    layers["L-SITE-PAVE"] = raster_footprint_polygons(
        np.vstack(cat_xy["walks"] + cat_xy["covered"]), cell=0.45, simplify_tol=0.22, min_area=1.5
    )
    layers["L-PLNT-BEDS"] = raster_footprint_polygons(
        np.vstack(cat_xy["lawn"]), cell=0.45, simplify_tol=0.22, min_area=1.5
    )
    layers["L-SITE-WALL"] = raster_footprint_polygons(
        np.vstack(cat_xy["seating"] + cat_xy["stairs"]), cell=0.35, simplify_tol=0.16, min_area=0.6
    )
    layers["L-SITE-AWNG"] = raster_footprint_polygons(
        np.vstack(cat_xy["awnings"]), cell=0.40, simplify_tol=0.18, min_area=1.0
    )
    all_ground_xy = np.vstack(cat_xy["walks"] + cat_xy["covered"] + cat_xy["lawn"] + cat_xy["seating"])
    layers["L-SITE-BNDY"] = raster_footprint_polygons(all_ground_xy, cell=0.75, simplify_tol=0.35, min_area=20.0)

    # 2. Extract 2D architectural footprints for Monroe Hall, McNair Hall & West Academic Wing
    bldg_lookup = {b["id"]: b["name"] for b in meta.get("buildings", [])}
    bldg_pts = {}
    for n in b_scene.graph.nodes_geometry:
        bid = "_".join(n.split("_")[:2])
        tf, g = b_scene.graph[n]
        v = trimesh.transform_points(b_scene.geometry[g].vertices, tf)
        bldg_pts.setdefault(bid, []).append(v[:, [0, 2]])

    bldg_outlines = []
    for bid, pts_list in sorted(bldg_pts.items()):
        if bid in ("bldg_09", "bldg_10"):  # Skip rooftop mechanical penthouses on plan
            continue
        arr_all = np.vstack(pts_list)
        # Architectural plan footprint via convex hull of projected wall/roof vertices (razor-sharp CAD rect/L outlines)
        hull = MultiPoint(arr_all[::max(1, len(arr_all) // 2500)]).convex_hull
        if hull.geom_type != "Polygon" or hull.area < 6.0:
            continue
        hull = hull.simplify(0.25, preserve_topology=True)
        ring = [[round(float(x), 3), round(float(z), 3)] for x, z in list(hull.exterior.coords)[:-1]]
        arr = np.array(ring)
        bldg_outlines.append({
            "id": bid,
            "name": bldg_lookup.get(bid, bid),
            "centroid": [round(float(arr[:, 0].mean()), 2), round(float(arr[:, 1].mean()), 2)],
            "ring": ring
        })
    layers["A-BLDG-OUTL"] = bldg_outlines

    lights_clean = []
    for lid, info in sorted(cat_xy["lights"].items()):
        c = np.vstack(info["pts"]).mean(axis=0)
        lights_clean.append({"id": lid, "name": info["name"], "xz": [round(float(c[0]), 3), round(float(c[1]), 3)]})

    sculpture_polys = raster_footprint_polygons(
        np.vstack(cat_xy["sculpture"]), cell=0.25, simplify_tol=0.12, min_area=0.3
    ) if cat_xy["sculpture"] else []
    if sculpture_polys:
        layers["L-SITE-SCUL"] = sculpture_polys

    # 3. Extract Real 1-ft Topographic Contours (in real NAVD88/WGS84 feet = (205.0 + y_local) * 3.28084!)
    g_pts = np.vstack(ground_pts_3d)
    res = 0.65
    xmin, xmax = -25.0, 20.0
    zmin, zmax = -25.5, 8.5
    nx = int(round((xmax - xmin) / res)) + 1
    nz = int(round((zmax - zmin) / res)) + 1
    xs = np.linspace(xmin, xmax, nx)
    zs = np.linspace(zmin, zmax, nz)
    XX, ZZ = np.meshgrid(xs, zs)

    gtree = cKDTree(g_pts[:, [0, 2]])
    dists, idxs = gtree.query(np.stack([XX.ravel(), ZZ.ravel()], axis=-1), k=8)
    H_local = np.median(g_pts[idxs, 1], axis=1).reshape((nz, nx))
    valid_mask = (dists[:, 0] < 1.25).reshape((nz, nx))
    H_smooth = gaussian_filter(H_local, sigma=1.4, mode="nearest")
    H_ft = (UTM_ORIGIN_Z_M + H_smooth) * M_TO_FT

    min_ft = int(math.ceil(float(H_ft[valid_mask].min())))
    max_ft = int(math.floor(float(H_ft[valid_mask].max())))
    levels = list(range(min_ft, max_ft + 1))
    raw_contours = marching_squares_contours(H_ft, xs, zs, valid_mask, levels)

    # 3b. Architectural Grading-Plan Clipping: break 1-ft contours cleanly at the faces of
    #     seat walls, stairs, sculpture plinth, HVAC pads, and building footprints so contours
    #     NEVER roll across or climb over architectural elements — strictly bare landform!
    obstacle_shapes = []
    for ring in layers.get("L-SITE-WALL", []):
        if len(ring) >= 3:
            obstacle_shapes.append(Polygon(ring).buffer(0.32, join_style=2))
    for ring in layers.get("L-SITE-SCUL", []):
        if len(ring) >= 3:
            obstacle_shapes.append(Polygon(ring).buffer(0.42, join_style=2))
    if cat_xy["equipment"]:
        eq_polys = raster_footprint_polygons(np.vstack(cat_xy["equipment"]), cell=0.25, simplify_tol=0.12, min_area=0.15)
        for ring in eq_polys:
            if len(ring) >= 3:
                obstacle_shapes.append(Polygon(ring).buffer(0.42, join_style=2))
    for b in layers.get("A-BLDG-OUTL", []):
        if len(b.get("ring", [])) >= 3:
            obstacle_shapes.append(Polygon(b["ring"]).buffer(0.35, join_style=2))

    arch_obstacles = unary_union(obstacle_shapes) if obstacle_shapes else None

    contours = []
    for lvl_obj in raw_contours:
        clipped_polys = []
        for poly in lvl_obj.get("polylines", []):
            if len(poly) < 2:
                continue
            ls = LineString(poly)
            geom = ls.difference(arch_obstacles) if arch_obstacles is not None else ls
            if geom.is_empty:
                continue
            pieces = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
            for piece in pieces:
                if piece.geom_type != "LineString" or piece.length < 0.90:
                    continue
                coords = [[round(float(x), 3), round(float(z), 3)] for x, z in piece.coords]
                if len(coords) >= 2:
                    clipped_polys.append(coords)
        if clipped_polys:
            contours.append({
                "elevFt": lvl_obj["elevFt"],
                "elevLocalM": lvl_obj["elevLocalM"],
                "major": lvl_obj["major"],
                "polylines": clipped_polys
            })

    # Sample 12 clean spot elevations across plaza, corners & drains for Sheet L-101 & DXF
    spot_queries = [
        ("East Entry Curb", 17.5, -1.5),
        ("SE Stair Top", 11.8, 5.4),
        ("Central Plaza", -3.0, -7.5),
        ("Monroe North Walk", 2.0, -19.5),
        ("West Arcade", -20.5, -9.0),
        ("SW Courtyard", -17.5, 4.0),
        ("NE Lawn", 12.5, -16.5),
        ("NW Monroe Entry", -14.5, -20.0)
    ]
    spots = []
    for label, sx, sz in spot_queries:
        d_s, idx_s = gtree.query([sx, sz], k=5)
        y_m = float(np.median(g_pts[idx_s, 1]))
        spots.append({
            "label": label,
            "xz": [sx, sz],
            "elevLocalM": round(y_m, 3),
            "elevFt": round((UTM_ORIGIN_Z_M + y_m) * M_TO_FT, 1)
        })

    cad_data = {
        "version": "phase-b-cad-v2-landform-clipped",
        "units": "meters_enu_gltf",
        "feetFactor": M_TO_FT,
        "datumElevM": UTM_ORIGIN_Z_M,
        "siteBoundsXZ": [-26.0, 21.0, -26.5, 9.5],
        "layers": layers,
        "lights": lights_clean,
        "contours": contours,
        "spotElevations": spots
    }

    with open(OUT_CAD_JSON, "w", encoding="utf-8") as f:
        json.dump(cad_data, f, separators=(",", ":"))
    kb = os.path.getsize(OUT_CAD_JSON) / 1024.0
    print(f"  [CAD VECTORS] {OUT_CAD_JSON} ({kb:.1f} KB)")
    print(f"    Pave polys={len(layers['L-SITE-PAVE'])}, Bed polys={len(layers['L-PLNT-BEDS'])}, Wall polys={len(layers['L-SITE-WALL'])}, Buildings={len(bldg_outlines)}")
    print(f"    1-ft Contours: {min_ft}' .. {max_ft}' ({sum(len(c['polylines']) for c in contours)} polylines) | {len(spots)} spot elevations")


if __name__ == "__main__":
    main()
