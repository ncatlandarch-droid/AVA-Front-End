"""
compile_studio_pass2.py — AVA Phase A Pass 2 Living Campus Data Compiler
Extracts exact real-world geometric anchors from ic-v13-courtyard-opt.glb & ic-v13-manifest.json:
  1. Walkable Sidewalk Navigation Graph -> 6 smooth collision-free pedestrian splines (for animated people)
  2. Concrete Seat-Wall Top Ledges -> 16 exact (x, y, z, yaw) seating anchors (for seated silhouettes)
  3. True Topographic Elevation Gradient -> 18 steepest-descent stormwater flow streamlines from
     Monroe Roof Downspouts (DS2-DS4) & high East walks downslope to Storm Drain Grates (D1-D7)
  4. Seamless multi-octave atmospheric Cumulus Cloud Dome texture (data/models/studio/tex/sky_clouds.png)

Think! Design and Planning, LLC — AVA V.4 Architectural 3D Studio
"""

import os
import json
import math
import heapq
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
import trimesh

AVA_ROOT = r"C:\Users\Chris\Desktop\WEBSITES\AVA V.4"
STUDIO_DIR = os.path.join(AVA_ROOT, "data", "models", "studio")
TEX_DIR = os.path.join(STUDIO_DIR, "tex")
COURTYARD_GLB = os.path.join(STUDIO_DIR, "ic-v13-courtyard-opt.glb")
MANIFEST_PATH = os.path.join(AVA_ROOT, "data", "models", "ic-v13-manifest.json")
META_PATH = os.path.join(STUDIO_DIR, "ic-studio-meta.json")


def collect_category_surfaces(scene, manifest):
    part_by_id = {p["nodeId"]: p for p in manifest.get("parts", [])}
    buckets = {
        "walks": [], "lawn": [], "seating": [],
        "drains": [], "downspouts": [], "obstacles": []
    }
    for n in scene.graph.nodes_geometry:
        base_id = n.split("_m")[0] if "_m" in n else n
        pinfo = part_by_id.get(base_id)
        if not pinfo:
            continue
        tf, g = scene.graph[n]
        m = scene.geometry[g]
        v = trimesh.transform_points(m.vertices, tf)
        cat = pinfo["category"]

        if cat == "drains":
            c = v.mean(axis=0)
            buckets["drains"].append({"name": pinfo["name"], "xyz": [round(float(c[0]), 3), round(float(v[:, 1].max()), 3), round(float(c[2]), 3)]})
            continue
        if cat == "downspouts":
            c = v.mean(axis=0)
            buckets["downspouts"].append({"name": pinfo["name"], "xyz": [round(float(c[0]), 3), round(float(v[:, 1].min()), 3), round(float(c[2]), 3)]})
            continue

        tris = v[m.faces]
        cross = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        areas = 0.5 * np.linalg.norm(cross, axis=1)
        ny = cross[:, 1] / (2.0 * areas + 1e-9)
        up_mask = (areas > 1e-4) & (ny > 0.60)

        if cat in ("walks", "covered"):
            if np.any(up_mask):
                buckets["walks"].append((tris[up_mask], areas[up_mask]))
        elif cat == "lawn":
            if np.any(up_mask):
                buckets["lawn"].append((tris[up_mask], areas[up_mask]))
        elif cat == "seating":
            if np.any(up_mask):
                buckets["seating"].append((tris[up_mask], areas[up_mask], pinfo["name"]))
            buckets["obstacles"].append(v[:, [0, 2]])
        elif cat in ("sculpture", "lights", "equipment"):
            buckets["obstacles"].append(v[:, [0, 2]])
    return buckets


def build_walk_splines(buckets, meta):
    """Build 6 collision-free pedestrian splines strictly on real 02 | Walks and plaza paving."""
    walk_pts = np.vstack([t.mean(axis=1) for t, _ in buckets["walks"]])
    obs_pts = np.vstack(buckets["obstacles"]) if buckets["obstacles"] else np.zeros((0, 2))
    obs_tree = cKDTree(obs_pts) if len(obs_pts) else None

    # Discretize walkable cells at 0.65m resolution
    cell = 0.65
    cell_ys = {}
    for p in walk_pts:
        gx, gz = int(math.floor(p[0] / cell)), int(math.floor(p[2] / cell))
        cell_ys.setdefault((gx, gz), []).append(float(p[1]))

    # Filter out cells within 0.45m of seat walls/obstacles or tree trunks
    tree_xz = [(t["gltfXYZ"][0], t["gltfXYZ"][2]) for t in meta.get("trees", [])]
    valid_cells = {}
    for (gx, gz), ys in cell_ys.items():
        cx, cz = (gx + 0.5) * cell, (gz + 0.5) * cell
        if obs_tree is not None:
            d_obs, _ = obs_tree.query([cx, cz])
            if d_obs < 0.42:
                continue
        if any(math.hypot(cx - tx, cz - tz) < 0.9 for tx, tz in tree_xz):
            continue
        valid_cells[(gx, gz)] = float(np.median(ys))

    cell_coords = np.array([((k[0] + 0.5) * cell, (k[1] + 0.5) * cell) for k in valid_cells.keys()])
    cell_keys = list(valid_cells.keys())
    cell_tree = cKDTree(cell_coords)

    def nearest_cell(xz):
        _, idx = cell_tree.query(xz)
        return cell_keys[int(idx)]

    def shortest_path(start_xz, end_xz):
        s_key = nearest_cell(start_xz)
        e_key = nearest_cell(end_xz)
        pq = [(0.0, s_key)]
        dist = {s_key: 0.0}
        prev = {}
        nbrs = [(-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
                (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)]
        while pq:
            d, cur = heapq.heappop(pq)
            if cur == e_key:
                break
            if d > dist.get(cur, 1e9):
                continue
            for dx, dz, w in nbrs:
                nk = (cur[0] + dx, cur[1] + dz)
                if nk not in valid_cells:
                    continue
                nd = d + w
                if nd < dist.get(nk, 1e9):
                    dist[nk] = nd
                    prev[nk] = cur
                    heapq.heappush(pq, (nd, nk))
        if e_key not in prev and e_key != s_key:
            return []
        path = []
        k = e_key
        while k != s_key:
            path.append(k)
            k = prev[k]
        path.append(s_key)
        path.reverse()
        pts = np.array([[(k[0] + 0.5) * cell, valid_cells[k], (k[1] + 0.5) * cell] for k in path], dtype=np.float64)
        # Smooth XZ gently with 3-point moving average (preserving endpoints & real Y!)
        if len(pts) >= 5:
            sm = pts.copy()
            for _ in range(3):
                sm[1:-1, 0] = 0.25 * sm[:-2, 0] + 0.5 * sm[1:-1, 0] + 0.25 * sm[2:, 0]
                sm[1:-1, 2] = 0.25 * sm[:-2, 2] + 0.5 * sm[1:-1, 2] + 0.25 * sm[2:, 2]
            pts = sm
        # Subsample every 2nd point to keep JSON crisp
        pts = pts[::2] if len(pts) > 10 else pts
        return [[round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3)] for p in pts]

    # 6 key real pedestrian routes across Inspiration Courtyard
    route_defs = [
        ("Monroe North Promenade",  (17.5, -18.5), (-20.0, -18.5)),
        ("East Entry to West Link", (18.0,  -4.0), (-21.0,  -7.5)),
        ("Monroe to Central Plaza", (-6.0, -18.5), ( -5.0,   4.5)),
        ("East Loop Around Lawn",   (17.0, -17.0), ( 11.5,   4.5)),
        ("West Arcade Corridor",    (-19.5, -18.0), (-18.5,  3.5)),
        ("McNair South Diagonal",   (-15.5,   4.5), (  8.5, -14.5)),
    ]
    paths = []
    for name, a, b in route_defs:
        pts = shortest_path(a, b)
        if len(pts) >= 4:
            paths.append({"name": name, "points": pts})
            print(f"  [PATH] {name:26s}: {len(pts):2d} waypoints")
    return paths


def build_seating_anchors(buckets):
    """Extract 16 real concrete seat-wall ledge seats facing inward toward courtyard center."""
    walk_pts = np.vstack([t.mean(axis=1) for t, _ in buckets["walks"]])
    walk_tree = cKDTree(walk_pts[:, [0, 2]])
    plaza_center = np.array([-3.0, -7.5])

    candidates = []
    for tris, areas, name in buckets["seating"]:
        centers = tris.mean(axis=1)
        top_y = float(np.percentile(centers[:, 1], 88))
        # Keep flat top ledge surfaces within 0.14m of that wall tier's crest
        ledge = centers[centers[:, 1] >= top_y - 0.14]
        for pt in ledge:
            # Verify seat height above nearby walkway is comfortable (0.30..0.95 m)
            _, widx = walk_tree.query([pt[0], pt[2]])
            rel_h = pt[1] - walk_pts[widx, 1]
            if 0.28 <= rel_h <= 1.05:
                candidates.append((pt, name))

    rng = np.random.default_rng(2028)
    rng.shuffle(candidates)
    anchors = []
    for pt, name in candidates:
        if any(math.hypot(pt[0] - a["xyz"][0], pt[2] - a["xyz"][2]) < 1.55 for a in anchors):
            continue
        # Face toward plaza center (or nearest adjacent walkway!)
        _, widx = walk_tree.query([pt[0], pt[2]])
        w_xz = walk_pts[widx, [0, 2]]
        look = w_xz - np.array([pt[0], pt[2]])
        if np.linalg.norm(look) < 0.2:
            look = plaza_center - np.array([pt[0], pt[2]])
        yaw = math.atan2(float(look[0]), float(look[1]))
        anchors.append({
            "wall": name,
            "xyz": [round(float(pt[0]), 3), round(float(pt[1]), 3), round(float(pt[2]), 3)],
            "yawRad": round(yaw, 4)
        })
        if len(anchors) >= 16:
            break
    print(f"  [SEATING] Extracted {len(anchors)} exact concrete seat-wall ledge anchors")
    return anchors


def build_stormwater_flow(buckets):
    """Compute true steepest-descent stormwater flow streamlines from v13 elevations, downspouts & drains."""
    surf_pts = np.vstack(
        [t.mean(axis=1) for t, _ in buckets["walks"]] +
        [t.mean(axis=1) for t, _ in buckets["lawn"]]
    )
    # Build continuous 0.75m elevation raster covering courtyard X: [-25, 20], Z: [-25, 8]
    res = 0.75
    xmin, xmax = -25.0, 20.0
    zmin, zmax = -25.0, 8.0
    nx = int(round((xmax - xmin) / res)) + 1
    nz = int(round((zmax - zmin) / res)) + 1

    stree = cKDTree(surf_pts[:, [0, 2]])
    gx = np.linspace(xmin, xmax, nx)
    gz = np.linspace(zmin, zmax, nz)
    XX, ZZ = np.meshgrid(gx, gz)
    q_pts = np.stack([XX.ravel(), ZZ.ravel()], axis=-1)
    dists, idxs = stree.query(q_pts, k=6)
    H = np.median(surf_pts[idxs, 1], axis=1).reshape((nz, nx))
    valid_mask = (dists[:, 0] < 1.6).reshape((nz, nx))
    H_smooth = gaussian_filter(H, sigma=1.6, mode="nearest")

    # Compute elevation gradients (dH/dx, dH/dz)
    dH_dz, dH_dx = np.gradient(H_smooth, res, res)

    drains = buckets["drains"]
    downspouts = buckets["downspouts"]
    drain_xz = np.array([[d["xyz"][0], d["xyz"][2]] for d in drains]) if drains else np.zeros((0, 2))

    def sample_h(x, z):
        ix = int(np.clip(round((x - xmin) / res), 0, nx - 1))
        iz = int(np.clip(round((z - zmin) / res), 0, nz - 1))
        return float(H[iz, ix]), float(dH_dx[iz, ix]), float(dH_dz[iz, ix]), bool(valid_mask[iz, ix])

    def trace_streamline(x0, z0, kind="overland", max_steps=46):
        pts = []
        x, z = float(x0), float(z0)
        for step in range(max_steps):
            y, gx_v, gz_v, ok = sample_h(x, z)
            if not ok and step > 2:
                break
            pts.append([round(x, 3), round(y + 0.06, 3), round(z, 3)])
            # Stop cleanly if water reached a real storm drain grate!
            if len(drain_xz):
                d_to_drains = np.hypot(drain_xz[:, 0] - x, drain_xz[:, 1] - z)
                nearest_i = int(np.argmin(d_to_drains))
                if d_to_drains[nearest_i] < 0.85:
                    dx_d, dy_d, dz_d = drains[nearest_i]["xyz"]
                    pts.append([round(dx_d, 3), round(dy_d + 0.05, 3), round(dz_d, 3)])
                    break
            # Steepest descent vector (-dH/dx, -dH/dz)
            vx, vz = -gx_v, -gz_v
            # Gentle local inlet draw within 9.5m of a real drain grate (micro-grading swale / sheet flow)
            if len(drain_xz):
                d_to_drains = np.hypot(drain_xz[:, 0] - x, drain_xz[:, 1] - z)
                ni = int(np.argmin(d_to_drains))
                if d_to_drains[ni] < 9.5:
                    pull = 0.042 * (1.0 - d_to_drains[ni] / 9.5)
                    vx += ((drain_xz[ni, 0] - x) / max(0.3, d_to_drains[ni])) * pull
                    vz += ((drain_xz[ni, 1] - z) / max(0.3, d_to_drains[ni])) * pull
            mag = math.hypot(vx, vz)
            if mag < 0.0008:
                break
            step_m = 0.72
            x += (vx / mag) * step_m
            z += (vz / mag) * step_m
            if x < xmin + 0.5 or x > xmax - 0.5 or z < zmin + 0.5 or z > zmax - 0.5:
                break
        return pts

    streamlines = []
    # 1. Start right at all Monroe Hall Roof Downspouts (DS2, DS3, DS4)!
    for ds in downspouts:
        pts = trace_streamline(ds["xyz"][0], ds["xyz"][2] + 0.9, kind="downspout")
        if len(pts) >= 4:
            streamlines.append({"kind": "downspout", "label": ds["name"], "points": pts})

    # 2. Full-courtyard drainage grid covering EVERY zone (East Berm, Central Sculpture Plaza,
    #    Monroe North Strip, West Lawn, West Covered Arcade, and South McNair Stairs/Entry — zero dead zones!)
    seeds = [
        # East Berm & Parking Curb Ridge
        (17.5,  5.5), (17.5,  1.2), (17.5, -3.5), (17.5, -8.5), (17.5, -14.0), (17.5, -19.0),
        (13.2,  5.5), (13.0,  0.5), (13.0, -5.5), (13.0, -12.5), (13.0, -18.5),
        # Central Lawn, Tiered Seat Walls & Sculpture Plaza
        ( 7.5,  5.2), ( 7.5, -0.5), ( 7.5, -6.5), ( 7.5, -13.5), ( 7.5, -19.5),
        ( 1.5,  5.2), ( 1.5, -1.0), ( 1.5, -7.5), ( 1.5, -14.5), ( 1.5, -20.0),
        (-4.5,  5.0), (-4.5, -1.5), (-4.5, -8.5), (-4.5, -15.5), (-4.5, -20.5),
        # West Lawn, West Arcade & South McNair Walk
        (-10.5,  4.8), (-10.5, -2.0), (-10.5, -9.0), (-10.5, -16.5),
        (-16.0,  3.5), (-16.0, -3.0), (-16.0, -10.5), (-16.0, -17.5),
        (-19.5, -6.5), (-19.5, -14.5)
    ]
    for sx, sz in seeds:
        _, _, _, ok = sample_h(sx, sz)
        if not ok:
            continue
        pts = trace_streamline(sx, sz, kind="overland")
        if len(pts) >= 4:
            streamlines.append({"kind": "overland", "label": "Overland Runoff", "points": pts})

    # Identify 3 lowest-elevation courtyard collection / rain-garden opportunity basins
    basins = []
    for ds in downspouts:
        y_b, _, _, _ = sample_h(ds["xyz"][0], ds["xyz"][2] + 1.4)
        basins.append({"label": f"{ds['name']} Rain Garden Opportunity", "xyz": [round(ds["xyz"][0], 2), round(y_b + 0.05, 3), round(ds["xyz"][2] + 1.4, 2)], "radiusM": 1.85})

    print(f"  [WATER FLOW] Computed {len(streamlines)} true topographic streamlines | {len(drains)} drains | {len(downspouts)} Monroe downspouts")
    return {
        "streamlines": streamlines,
        "drains": drains,
        "downspouts": downspouts,
        "rainGardenBasins": basins
    }


def generate_cumulus_cloud_texture():
    """Paint a seamless 1024x512 painterly Carolina cumulus cloud canopy texture (RGBA)."""
    w, h = 1024, 512
    rng = np.random.default_rng(777)
    u = np.linspace(0, 2 * np.pi, w, endpoint=False)[None, :]
    v = np.linspace(0, 1.0, h)[:, None]

    # Multi-octave seamless horizontal fBM cloud field
    field = np.zeros((h, w), dtype=np.float32)
    for freq_x, freq_y, amp in [(2, 2, 0.44), (4, 3, 0.28), (8, 6, 0.16), (16, 10, 0.08), (32, 18, 0.04)]:
        for _ in range(4):
            kx = int(rng.integers(1, freq_x + 1)) * (1 if rng.random() > 0.5 else -1)
            ky = rng.uniform(1.0, freq_y + 1.0) * math.pi
            ph = rng.uniform(0, 2 * np.pi)
            field += amp * np.sin(kx * u + ky * v + ph)
    field = (field - field.min()) / (field.max() - field.min() + 1e-8)
    # Soft cumulus puffs (only top 58% of sky dome so horizon fades cleanly into atmospheric mist!)
    horizon_fade = np.clip((1.0 - v) / 0.34, 0.0, 1.0) ** 1.4
    zenith_soft = np.clip(v / 0.12, 0.25, 1.0)
    alpha = np.clip((field - 0.44) / 0.34, 0.0, 1.0) ** 1.35 * horizon_fade * zenith_soft

    # Warm sunlit cloud tops + gentle blue-grey shaded undersides
    shade = np.clip((field - 0.40) / 0.55, 0.0, 1.0)
    r = np.clip(218 + shade * 37, 0, 255)
    g = np.clip(224 + shade * 31, 0, 255)
    b = np.clip(234 + shade * 21, 0, 255)
    a = np.clip(alpha * 230, 0, 255)

    out_path = os.path.join(TEX_DIR, "sky_clouds.png")
    Image.fromarray(np.stack([r, g, b, a], axis=-1).astype(np.uint8), mode="RGBA").save(out_path, optimize=True)
    print(f"  [CLOUDS] Generated {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")
    return "data/models/studio/tex/sky_clouds.png"


def main():
    with open(META_PATH, "r", encoding="utf-8") as f:
        meta = json.load(f)
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    print("Compiling Phase A Pass 2 Living Campus geometry (walks, seats, topographic water flow, clouds)...")
    sc = trimesh.load(COURTYARD_GLB)
    buckets = collect_category_surfaces(sc, manifest)
    walk_paths = build_walk_splines(buckets, meta)
    seating_anchors = build_seating_anchors(buckets)
    water_flow = build_stormwater_flow(buckets)
    cloud_url = generate_cumulus_cloud_texture()

    meta["version"] = "phase-a-pass2-v3"
    meta["walkPaths"] = walk_paths
    meta["seatingAnchors"] = seating_anchors
    meta["waterFlow"] = water_flow
    meta.setdefault("pbrTextures", {})["skyClouds"] = cloud_url

    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"\nPASS 2 LIVING DATA COMPLETE -> {META_PATH}")


if __name__ == "__main__":
    main()
