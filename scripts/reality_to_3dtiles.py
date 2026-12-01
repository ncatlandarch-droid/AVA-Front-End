"""
reality_to_3dtiles.py — Reusable Survey-Grade RTK Drone -> Open 3D Tiles Pipeline
Uses ArcGIS Pro 3.8+ + ArcGIS Reality Pro (arcpy.rm / nFrames SURE engine) on GPU
to reconstruct RTK DJI drone imagery into:
  - Open OGC 3D Tiles (Results/Mesh/3d_tiles/tileset.json -> streams natively in AVA/CesiumJS)
  - Textured OBJ Mesh (Results/Mesh/obj -> SketchUp / Blender / Cesium ion)
  - ArcGIS SLPK Mesh  (Results/Mesh/slpk -> ncat.maps.arcgis.com Scene Viewer)
  - Dense Point Cloud (Results/Point_Cloud)
  - True Orthomosaic  (Results/True_Ortho)
  - Digital Surface Model (Results/DSM)

Usage (via ArcGIS Pro Python):
  "C:\\Program Files\\ArcGIS\\Pro\\bin\\Python\\Scripts\\propy.bat" scripts/reality_to_3dtiles.py ^
      --name NCAT_Central_Campus_20260311 ^
      --photos "C:\\Users\\Chris\\Desktop\\Drone Footage" ^
      --out "D:\\AVA_Reality_Twins\\NCAT_Central_Campus_20260311" ^
      --epsg 32617 --quality High

Think! Design and Planning, LLC — Open-Core + Federated Reality Pipeline
"""
import argparse
import glob
import json
import os
import sys
import time
import datetime as _dt
from pathlib import Path

import arcpy


def log(msg: str) -> None:
    ts = _dt.datetime.now().strftime("%H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def run_pipeline(args) -> dict:
    t0 = time.time()
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    recon_dir = out_dir / "recon"
    recon_dir.mkdir(parents=True, exist_ok=True)
    gdb_path = out_dir / "workspace.gdb"

    log(f"=== AVA Reality-to-3D-Tiles Pipeline: {args.name} ===")
    log(f"Photos source : {args.photos}")
    log(f"Output folder : {out_dir}")
    log(f"Target EPSG   : {args.epsg} | Quality: {args.quality} | GPS: {args.gps_accuracy}")

    # 1. Check out required ArcGIS Pro extensions
    for ext in ("Reality", "ImageAnalyst", "3D"):
        status = arcpy.CheckExtension(ext)
        log(f"Extension {ext}: {status}")
        if status == "Available":
            arcpy.CheckOutExtension(ext)
        elif ext == "Reality":
            raise RuntimeError(f"ArcGIS Reality Pro extension is required but status={status}")

    arcpy.env.overwriteOutput = True
    arcpy.env.parallelProcessingFactor = "100%"

    # 2. Create File Geodatabase + Mosaic Dataset in WGS84 UTM (ellipsoidal heights for CesiumJS alignment)
    if not gdb_path.exists():
        log("Step 1/4: Creating workspace.gdb...")
        arcpy.management.CreateFileGDB(str(out_dir), "workspace.gdb")

    md_path = str(gdb_path / "drone_ic")
    sr = arcpy.SpatialReference(int(args.epsg))

    if not arcpy.Exists(md_path):
        log(f"Step 1/4: Creating Mosaic Dataset ({sr.name})...")
        arcpy.management.CreateMosaicDataset(
            in_workspace=str(gdb_path),
            in_mosaicdataset_name="drone_ic",
            coordinate_system=sr,
        )

        # 3. Ingest all drone photos with UAV/UAS raster type (auto-reads DJI M4E RTK XMP/EXIF/gimbal)
        for photo_dir in args.photos:
            pdir = str(Path(photo_dir).resolve())
            jpg_count = len({p.resolve() for p in Path(pdir).rglob("*") if p.suffix.lower() in (".jpg", ".jpeg")})
            log(f"Step 2/4: Ingesting {jpg_count} UAV/UAS photos from {pdir}...")
            arcpy.management.AddRastersToMosaicDataset(
                in_mosaic_dataset=md_path,
                raster_type="UAV/UAS",
                input_path=pdir,
                update_cellsize_ranges="UPDATE_CELL_SIZES",
                update_boundary="UPDATE_BOUNDARY",
                update_overviews="NO_OVERVIEWS",
                sub_folder="SUBFOLDERS",
                duplicate_items_action="EXCLUDE_DUPLICATES",
                build_pyramids="NO_PYRAMIDS",
                calculate_statistics="NO_STATISTICS",
                filter="*.JPG",
            )
    else:
        log("Step 1-2/4: Reusing existing Mosaic Dataset drone_ic")

    row_count = int(arcpy.management.GetCount(md_path)[0])
    log(f"Mosaic Dataset loaded: {row_count} calibrated camera frames.")
    if row_count < 3:
        raise RuntimeError(f"Expected >= 3 drone photos in Mosaic Dataset, found {row_count}.")

    # 4. Run RTK Camera Model & Bundle Block Adjustment
    adj_dsm = str(gdb_path / "adj_dsm")
    out_cps = str(gdb_path / "tie_points")
    out_sol = str(gdb_path / "solution_table")
    out_sol_pts = str(gdb_path / "solution_points")
    out_fp = str(gdb_path / "flight_path")

    if not arcpy.Exists(out_sol) or args.force_adjust:
        t_adj = time.time()
        log(f"Step 3/4: Running ComputeCameraModel (RTK bundle adjustment, accuracy='{args.gps_accuracy}')...")
        arcpy.rm.ComputeCameraModel(
            in_mosaic_dataset=md_path,
            out_dsm=adj_dsm,
            gps_accuracy=args.gps_accuracy,
            estimate="ESTIMATE",
            refine="REFINE",
            apply_adjustment="APPLY",
            maximum_residual=5,
            initial_tiepoint_resolution=4,
            out_control_points=out_cps,
            out_solution_table=out_sol,
            out_solution_point_table=out_sol_pts,
            out_flight_path=out_fp,
        )
        log(f"Bundle adjustment complete in {(time.time() - t_adj) / 60:.1f} min.")
    else:
        log("Step 3/4: Reusing completed bundle adjustment (solution_table exists).")

    # 5. Run 3D Surface Reconstruction (SURE engine -> 3D Tiles + OBJ + SLPK + DSM + True Ortho + Point Cloud)
    recon_options = json.dumps({"meshFormats": args.mesh_formats})
    t_rec = time.time()
    log(f"Step 4/4: Running ReconstructSurface (products='{args.products}', meshFormats='{args.mesh_formats}', quality='{args.quality}')...")
    arcpy.rm.ReconstructSurface(
        in_mosaic_dataset=md_path,
        recon_folder=str(recon_dir),
        recon_options=recon_options,
        scenario="DRONE",
        fwd_overlap=60,
        swd_overlap=30,
        quality=args.quality.upper(),
        products=args.products,
    )
    log(f"ReconstructSurface complete in {(time.time() - t_rec) / 60:.1f} min.")

    # 6. Inventory generated deliverables & write manifest.json
    tilesets = [str(p) for p in recon_dir.rglob("tileset.json")]
    slpks = [str(p) for p in recon_dir.rglob("*.slpk")]
    objs = [str(p) for p in recon_dir.rglob("*.obj")]
    vrts = [str(p) for p in recon_dir.rglob("*.vrt")]
    las_files = [str(p) for p in recon_dir.rglob("*.las")] + [str(p) for p in recon_dir.rglob("*.laz")]

    manifest = {
        "name": args.name,
        "completedAt": _dt.datetime.now().isoformat(),
        "elapsedMinutes": round((time.time() - t0) / 60, 2),
        "photoCount": row_count,
        "epsg": int(args.epsg),
        "quality": args.quality,
        "products": args.products,
        "meshFormats": args.mesh_formats,
        "outputs": {
            "tilesetJson": tilesets,
            "slpk": slpks,
            "objCount": len(objs),
            "objSample": objs[:5],
            "rasterVrts": vrts,
            "pointCloudCount": len(las_files),
        },
    }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    log(f"SUCCESS! Manifest saved to {manifest_path}")
    log(json.dumps(manifest["outputs"], indent=2))
    return manifest


def main():
    parser = argparse.ArgumentParser(description="AVA RTK Drone -> Open 3D Tiles Reality Pipeline")
    parser.add_argument("--name", required=True, help="Project/scan name")
    parser.add_argument("--photos", nargs="+", required=True, help="One or more drone photo directories")
    parser.add_argument("--out", required=True, help="Output workspace directory (e.g. D:\\AVA_Reality_Twins\\...)")
    parser.add_argument("--epsg", type=int, default=32617, help="Projected WGS84 UTM EPSG (32617=NC A&T, 32618=VA RTTL)")
    parser.add_argument("--quality", default="HIGH", choices=["ULTRA", "HIGH", "RAPID", "Ultra", "High", "Rapid"])
    parser.add_argument("--gps-accuracy", default="Very high GPS accuracy")
    parser.add_argument("--products", default="DSM;TRUE_ORTHO;POINT_CLOUD;MESH")
    parser.add_argument("--mesh-formats", default="3D_TILES;OBJ;SLPK")
    parser.add_argument("--force-adjust", action="store_true")
    args = parser.parse_args()
    run_pipeline(args)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        log(f"FATAL ERROR: {exc}")
        try:
            msgs = arcpy.GetMessages()
            if msgs:
                print("--- ArcPy Messages ---\n" + msgs, flush=True)
        except Exception:
            pass
        sys.exit(1)
