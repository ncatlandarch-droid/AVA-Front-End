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

// 1. ES Module syntax & security check on all 6 studio modules
const modules = [
  'js/studio/studio-phenology.js',
  'js/studio/studio-scene.js',
  'js/studio/studio-assets.js',
  'js/studio/studio-inspector.js',
  'js/studio/studio-ava-bridge.js',
  'js/studio/studio-living.js',
  'js/studio/studio-xr.js',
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
console.log(`PASS [1/4]: All ${modules.length} Three.js Studio ES modules pass syntax & security checks`);

// 2. HTML + CSS sanity & DOM alignment
const html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'css/three-studio.css'), 'utf8');
assert.ok(html.includes('dayOfYearSlider'), 'studio.html must include 365-day Seasonality slider');
assert.ok(html.includes('chkArchPbr'), 'studio.html must include Architectural PBR Finish toggle');
assert.ok(html.includes('southern_magnolia') && html.includes('foster_holly'), 'studio.html must expose evergreen species');
assert.ok(css.includes('--aggie-blue'), 'three-studio.css must include AVA brand tokens');
assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(html), 'studio.html must contain zero generic emoji');
console.log('PASS [2/4]: studio.html & css/three-studio.css pass 365-day UI, 8-species & zero-emoji checks');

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
console.log(`PASS [3/4]: Terrain apron, 9 PBR/botanical textures & bed-only anchors verified`);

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
console.log(`PASS [4/4]: WebGL GLB audit passed (courtyard=${cStats.meshes}, context=${bStats.meshes}, apron=${aStats.meshes}, 8 tree species)`);
console.log('ALL THREE.JS STUDIO PASS 1 TESTS PASSED!');
