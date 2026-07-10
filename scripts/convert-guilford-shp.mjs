#!/usr/bin/env node
/**
 * convert-guilford-shp.mjs
 * Converts Guilford County shapefile data to optimized GeoJSON for AVA.
 *
 * Usage:
 *   node scripts/convert-guilford-shp.mjs
 *
 * Prereqs:
 *   - npm install -g mapshaper  (already done)
 *   - Drop your SHP files into:  data/guilford/raw/
 *
 * Output (data/guilford/processed/):
 *   parcels.geojson   — simplified parcel polygons (~5-10 MB)
 *   zoning.geojson    — zoning district polygons
 *   contours.geojson  — elevation contour lines
 *   roads.geojson     — road centerlines
 */

import { execSync } from 'child_process';
import { existsSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT     = path.resolve(__dirname, '..');
const RAW_DIR  = path.join(ROOT, 'data', 'guilford', 'raw');
const OUT_DIR  = path.join(ROOT, 'data', 'guilford', 'processed');

// Guilford County rough bounding box (we clip to this just in case)
const GUILFORD_BBOX = '-80.12,35.87,-79.53,36.24';

// Layer conversion config: { inputName, outputName, simplify, keepFields }
const LAYERS = [
  {
    // Parcel polygons — biggest file, needs most simplification
    inputName: ['parcels', 'parcel', 'Parcels', 'Parcel'],
    outputName: 'parcels',
    simplify: '12%',   // keeps boundary accuracy while cutting 88% of vertices
    keepFields: [
      // Common Guilford County parcel field names — adjust if yours differ
      'PIN', 'PARCELID', 'PARNO',
      'OWNER', 'OWNNAME', 'OwnName',
      'ADDR', 'SITEADDR', 'SiteAddr', 'SITEADD',
      'ACRES', 'GISACRES', 'GISAcres',
      'TAXVALUE', 'PARVAL', 'ParcelVal',
      'LANDUSE', 'LNDUSEDESC', 'UseDesc',
      'ZONING', 'ZONE', 'ZoneCode',
      'SUBDIV', 'SUBDIVISIO',
    ].join(','),
  },
  {
    inputName: ['zoning', 'Zoning', 'ZONING', 'ZoningDistricts'],
    outputName: 'zoning',
    simplify: '20%',
    keepFields: 'ZONE,ZONE_CODE,ZONECODE,ZoneCode,DISTRICT,DISTRICTNA,DESCRIPTION,DESC',
  },
  {
    inputName: ['contours', 'Contours', 'CONTOURS', 'ElevContours', 'topo'],
    outputName: 'contours',
    simplify: '8%',   // contours need more precision
    keepFields: 'ELEV,ELEVATION,ContourEle,CONTOUR,Shape_Leng',
  },
  {
    inputName: ['roads', 'Roads', 'ROADS', 'Centerline', 'Street', 'streets'],
    outputName: 'roads',
    simplify: '15%',
    keepFields: 'FULLNAME,StreetName,STREETNAME,FNAME,ROADTYPE,SPEED,SPEED_LIMI',
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function findShp(names) {
  if (!existsSync(RAW_DIR)) return null;
  const files = readdirSync(RAW_DIR);
  for (const name of names) {
    const match = files.find(f =>
      f.toLowerCase().endsWith('.shp') &&
      path.basename(f, '.shp').toLowerCase() === name.toLowerCase()
    );
    if (match) return path.join(RAW_DIR, match);
  }
  // fuzzy: find any .shp containing the first name
  const fuzzy = files.find(f =>
    f.toLowerCase().endsWith('.shp') &&
    f.toLowerCase().includes(names[0].toLowerCase())
  );
  return fuzzy ? path.join(RAW_DIR, fuzzy) : null;
}

function mb(bytes) { return (bytes / 1024 / 1024).toFixed(1) + ' MB'; }

function convert(layer) {
  const shpPath = findShp(layer.inputName);
  if (!shpPath) {
    console.warn(`⚠️  No SHP found for "${layer.outputName}" (tried: ${layer.inputName.join(', ')})`);
    return false;
  }

  const outPath = path.join(OUT_DIR, `${layer.outputName}.geojson`);
  const beforeSize = statSync(shpPath).size;

  console.log(`\n📦 Converting: ${path.basename(shpPath)}  (${mb(beforeSize)})`);
  console.log(`   → ${layer.outputName}.geojson  [simplify ${layer.simplify}]`);

  const cmd = [
    'mapshaper',
    `"${shpPath}"`,
    'name=' + layer.outputName,
    '-proj crs=wgs84',                  // reproject to WGS84 (required for Cesium)
    `-simplify ${layer.simplify} keep-shapes`,  // simplify, preserving small shapes
    `-filter-fields ${layer.keepFields}`,       // drop unneeded attributes
    `-clip bbox=${GUILFORD_BBOX}`,              // safety clip to county
    `-o "${outPath}" format=geojson ndjson=false`,
  ].join(' ');

  try {
    execSync(cmd, { stdio: 'inherit' });
    const afterSize = statSync(outPath).size;
    console.log(`   ✅ Done: ${mb(afterSize)}  (${Math.round((1 - afterSize/beforeSize)*100)}% smaller)`);
    return true;
  } catch (e) {
    console.error(`   ❌ Failed: ${e.message}`);
    return false;
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

console.log('🗺️  AVA Guilford County SHP → GeoJSON Converter');
console.log('================================================');
console.log(`Raw input:  ${RAW_DIR}`);
console.log(`Output:     ${OUT_DIR}\n`);

if (!existsSync(RAW_DIR) || readdirSync(RAW_DIR).filter(f => f.endsWith('.shp')).length === 0) {
  console.error('❌  No .shp files found in data/guilford/raw/');
  console.error('   Drop your Guilford County shapefiles there and re-run.\n');
  process.exit(1);
}

const results = LAYERS.map(convert);
const succeeded = results.filter(Boolean).length;

console.log(`\n================================================`);
console.log(`✅ Converted ${succeeded}/${LAYERS.length} layers`);
if (succeeded > 0) {
  console.log(`\nNext step: run  node scripts/build-guilford-tiles.mjs`);
  console.log('to split large layers into bbox-queryable tiles.\n');
}
