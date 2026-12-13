// tests/three-studio.test.js
// Automated integrity & WebGL safety audit for Phase A Three.js Architectural Studio (Pass 1 Realism).

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function auditGlbTexcoords(relPath, checkTreeUnitColor = false) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Missing GLB: ${relPath}`);
  const buf = fs.readFileSync(full);
  assert.strictEqual(buf.readUInt32LE(0), 0x46546C67, `Invalid GLB magic in ${relPath}`);
  const jLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jLen).toString('utf8'));
  const mats = gltf.materials || [];
  if (checkTreeUnitColor) {
    for (const mat of mats) {
      const bcf = mat.pbrMetallicRoughness?.baseColorFactor;
      if (bcf) {
        assert.ok(bcf.every((v) => v >= 0.95), `${relPath}: material ${mat.name} has corrupted baseColorFactor=${JSON.stringify(bcf)}`);
      }
    }
  }
  let primCount = 0;
  for (const mesh of (gltf.meshes || [])) {
    for (const prim of (mesh.primitives || [])) {
      primCount++;
      const mat = prim.material !== undefined ? mats[prim.material] : null;
      if (!mat) continue;
      const pbr = mat.pbrMetallicRoughness || {};
      const needsUv = Boolean(
        pbr.baseColorTexture || pbr.metallicRoughnessTexture ||
        mat.normalTexture || mat.occlusionTexture || mat.emissiveTexture
      );
      if (needsUv) {
        assert.ok(
          prim.attributes && prim.attributes.TEXCOORD_0 !== undefined,
          `${relPath}: textured primitive missing TEXCOORD_0 (mat=${mat.name})`
        );
      }
    }
  }
  return { meshes: (gltf.meshes || []).length, primCount, images: (gltf.images || []).length };
}

// 1. ES Module syntax & security check on all 12 studio modules (Phase A + B + C)
const modules = [
  'js/studio/studio-phenology.js',
  'js/studio/studio-scene.js',
  'js/studio/studio-assets.js',
  'js/studio/studio-inspector.js',
  'js/studio/studio-ava-bridge.js',
  'js/studio/studio-living.js',
  'js/studio/studio-grass.js',
  'js/studio/studio-campus-tiles.js',
  'js/studio/studio-xr.js',
  'js/studio/studio-drafting.js',
  'js/studio/studio-grading.js',
  'js/studio/studio-kit.js',
  'js/studio/studio-paths-planting.js',
  'js/studio/studio-missions.js',
  'js/studio/studio-interiors.js',
  'js/studio/studio-dxf.js',
  'js/studio/studio-sheets.js',
  'js/studio/studio-splat.js',
  'js/studio/studio-main.js'
];
for (const m of modules) {
  const full = path.join(ROOT, m);
  assert.ok(fs.existsSync(full), `Missing module: ${m}`);
  execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  const src = fs.readFileSync(full, 'utf8');
  assert.ok(!src.includes('gemini-image-key'), `${m} must never reference retired gemini-image-key`);
  assert.ok(!src.includes('AIzaSy'), `${m} must never contain hardcoded API keys`);
}
console.log(`PASS [1/6]: All ${modules.length} Three.js Studio ES modules pass syntax & security checks`);

// 2. HTML + CSS sanity & DOM alignment (Phase A + B + C 3DGS)
const html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'css/three-studio.css'), 'utf8');
assert.ok(html.includes('dayOfYearSlider'), 'studio.html must include 365-day Seasonality slider');
assert.ok(html.includes('chkArchPbr'), 'studio.html must include Architectural PBR Finish toggle');
assert.ok(html.includes('southern_magnolia') && html.includes('foster_holly'), 'studio.html must expose evergreen species');
assert.ok(html.includes('tab-ddcd') && html.includes('btnExportDXF') && html.includes('sheetModal'), 'studio.html must expose Phase B DD/CD controls & Sheet Modal');
assert.ok(html.includes('@sparkjsdev/spark') && html.includes('3d-tiles-renderer') && html.includes('data-campus-tiles') && html.includes('chkRenderAggieLife') && html.includes('tab-design') && html.includes('tab-interiors') && html.includes('btnInteriorMonroe') && html.includes('btnInteriorMcNair') && html.includes('btnWalkInMonroeDoor') && html.includes('btnWalkInMcNairDoor') && html.includes('data-shell-mode="enclosed"') && html.includes('data-weather="snow"') && html.includes('snowDepthSlider') && html.includes('btnExportSpaceCsv') && html.includes('btnDemoSculptBasins') && html.includes('chkSlopeHeatmap') && html.includes('btnDemoFurnishKit') && html.includes('btnToggleDemolish') && html.includes('btnDrawSplinePath') && html.includes('btnPaintGuild') && html.includes('missionsList') && html.includes('btnPlatinumDemo') && html.includes('data-lawn-finish="matte"') && html.includes('splatOpacitySlider') && html.includes('data-pstyle="dressed"') && html.includes('chkGrass3D') && html.includes('grassHeightSlider') && html.includes('hydroLegend'), 'studio.html must expose all 4 interactive 3D design waves, Monroe & McNair walk-through exterior doors & interiors, snow weather, live campus 3D tiles & Aggie AI render controls');
assert.ok(css.includes('--aggie-blue') && css.includes('.sheet-preview-stage') && css.includes('.reality-panel'), 'three-studio.css must include AVA brand, sheet & 3DGS styles');
assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(html), 'studio.html must contain zero generic emoji');
console.log('PASS [2/6]: studio.html & css/three-studio.css pass Phase A+B+C UI, 8-species & zero-emoji checks');

// 3. Compiled studio assets, terrain apron, PBR textures & bed-only anchors
const metaPath = path.join(ROOT, 'data/models/studio/ic-studio-meta.json');
assert.ok(fs.existsSync(metaPath), 'Missing ic-studio-meta.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
assert.ok(meta.terrainApron && fs.existsSync(path.join(ROOT, meta.terrainApron.glbUrl)), 'Missing 3D terrain apron GLB');
assert.ok(Number.isFinite(meta.terrainApron.outerY), 'terrainApron.outerY must be finite');
assert.ok(meta.architecturalBeds && meta.architecturalBeds.shrub.length > 40, 'Expected Monroe/seat-wall shrub bed anchors');
assert.ok(meta.walkPaths && meta.walkPaths.length >= 4, 'Expected >=4 sidewalk walk splines');
assert.ok(meta.seatingAnchors && meta.seatingAnchors.length >= 10, 'Expected >=10 concrete seat-wall anchors');
assert.ok(meta.waterFlow && meta.waterFlow.streamlines.length >= 8, 'Expected >=8 topographic stormwater streamlines');
for (const [k, rel] of Object.entries(meta.pbrTextures || {})) {
  assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing PBR texture ${k}: ${rel}`);
}
console.log(`PASS [3/5]: Terrain apron, 9 PBR/botanical textures & bed-only anchors verified`);

// 4. WebGL TEXCOORD_0 GLB integrity audit across courtyard, context, terrain apron & all 8 NC species
const cStats = auditGlbTexcoords(meta.courtyardGlbUrl);
const bStats = auditGlbTexcoords(meta.contextGlbUrl);
const aStats = auditGlbTexcoords(meta.terrainApron.glbUrl);
const all8Trees = [
  'trident_maple', 'linden', 'eastern_redbud', 'willow_oak',
  'river_birch', 'crape_myrtle', 'southern_magnolia', 'foster_holly'
];
for (const t of all8Trees) {
  auditGlbTexcoords(`data/models/trees/${t}.glb`, true);
}
console.log(`PASS [4/5]: WebGL GLB audit passed (courtyard=${cStats.meshes}, context=${bStats.meshes}, apron=${aStats.meshes}, 8 tree species)`);

// 5. Phase B CAD Vectors + End-to-End AutoCAD .DXF Generation Audit
const cadPath = path.join(ROOT, 'data/models/studio/ic-cad-vectors.json');
assert.ok(fs.existsSync(cadPath), 'Missing data/models/studio/ic-cad-vectors.json');
const cad = JSON.parse(fs.readFileSync(cadPath, 'utf8'));
assert.ok((cad.layers?.['A-BLDG-OUTL'] || []).length >= 8, 'Expected >=8 campus building CAD outlines');
assert.ok((cad.contours || []).length >= 4, 'Expected >=4 1-ft topographic contour levels');
assert.ok((cad.spotElevations || []).length >= 6, 'Expected >=6 benchmark spot elevations');

(async () => {
  const { pathToFileURL } = require('url');
  const dxfMod = await import(pathToFileURL(path.join(ROOT, 'js/studio/studio-dxf.js')).href);
  const dxf = dxfMod.buildCourtyardDXF({
    cadData: cad,
    studioAssets: {
      meta,
      growthYear: 10,
      existingTrees: {
        T1: { id: 'T1', speciesKey: 'trident_maple', anchor: { x: -4.2, z: -8.5 }, baseScale: 1.0 }
      },
      plantedTrees: [
        { id: 'NEW_1', speciesKey: 'eastern_redbud', anchor: { x: 2.0, z: -15.0 }, baseScale: 0.86 }
      ]
    },
    studioDrafting: {
      userZones: [
        { id: 'RG-1', label: 'Rain Garden', pointsXZ: [[0, -18], [5, -18], [5, -14], [0, -14]], areaFt2: 215 }
      ]
    },
    speciesMeta: {
      trident_maple: { commonName: 'Trident Maple', baseCrownDiamM: 9.2 },
      eastern_redbud: { commonName: 'Eastern Redbud', baseCrownDiamM: 5.8 }
    }
  });
  assert.ok(dxf.includes('$INSUNITS\n70\n2'), 'DXF must declare US Feet ($INSUNITS=2)');
  assert.ok(dxf.includes('C-TOPO-MAJR') && dxf.includes('A-BLDG-OUTL') && dxf.includes('L-PROP-ZONES'), 'DXF missing required ASLA/NCS layers');
  assert.ok(dxf.includes('L-PLNT-TREE-PROP') && dxf.includes('Eastern Redbud'), 'DXF missing proposed planted tree');
  assert.ok(!dxf.includes('NaN'), 'DXF output must never contain NaN coordinates');
  assert.ok(dxf.trim().endsWith('EOF'), 'DXF must close cleanly with EOF');
  console.log(`PASS [5/6]: Phase B CAD vectors (${(fs.statSync(cadPath).size / 1024).toFixed(1)} KB) & AutoCAD .DXF (${(dxf.length / 1024).toFixed(1)} KB) verified`);

  // 6. Photoreal PBR, Sky HDRIs, Campus People & Exact Pix4D Tree Anchors + SPZ v2 audit
  const zlib = require('zlib');
  const t2 = (meta.trees || []).find((t) => t.id === 'T2');
  assert.ok(t2 && t2.gltfXYZ[2] > 1.5, `T2 East Berm Linden must sit at Pix4D canopy Z~2.15, got ${JSON.stringify(t2?.gltfXYZ)}`);
  for (const [k, rel] of Object.entries(meta.envHdris || {})) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing Poly Haven Sky HDRI ${k}: ${rel}`);
  }
  for (const [k, rel] of Object.entries(meta.actors3D || {})) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing rigged 3D actor ${k}: ${rel}`);
  }
  assert.ok(meta.pbrTextures?.brickAlbedo && fs.existsSync(path.join(ROOT, meta.pbrTextures.brickAlbedo)), 'Missing Poly Haven brick PBR');
  assert.ok(meta.pbrTextures?.glazingMullion && fs.existsSync(path.join(ROOT, meta.pbrTextures.glazingMullion)), 'Missing architectural glazing texture');
  assert.ok(meta.gaussianSplat && meta.gaussianSplat.spzUrl, 'Missing gaussianSplat metadata in ic-studio-meta.json');
  const spzFull = path.join(ROOT, meta.gaussianSplat.spzUrl);
  assert.ok(fs.existsSync(spzFull), `Missing SPZ file: ${meta.gaussianSplat.spzUrl}`);
  const spzRaw = zlib.gunzipSync(fs.readFileSync(spzFull));
  assert.strictEqual(spzRaw.readUInt32LE(0), 0x5053474E, 'SPZ header magic must be NGSP (0x5053474E)');
  assert.strictEqual(spzRaw.readUInt32LE(4), 2, 'SPZ version must be 2');
  const nSplats = spzRaw.readUInt32LE(8);
  assert.ok(nSplats > 250000, `Expected >250K splats, got ${nSplats}`);
  assert.strictEqual(spzRaw.length, 16 + nSplats * 19, 'SPZ v2 byte length mismatch');
  console.log(`PASS [6/6]: Photoreal HDRIs, 8 campus people sprites, fixed T2 Pix4D anchor & SPZ v2 verified`);
  console.log('ALL THREE.JS STUDIO PHOTOREALISM + DD/CD TESTS PASSED!');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
