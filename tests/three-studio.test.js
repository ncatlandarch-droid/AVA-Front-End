// tests/three-studio.test.js
// Automated integrity & WebGL safety audit for Phase A Three.js Architectural Studio.

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function auditGlbTexcoords(relPath) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Missing GLB: ${relPath}`);
  const buf = fs.readFileSync(full);
  assert.strictEqual(buf.readUInt32LE(0), 0x46546C67, `Invalid GLB magic in ${relPath}`);
  const jLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jLen).toString('utf8'));
  const mats = gltf.materials || [];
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

// 1. ES Module syntax check on all studio modules
const modules = [
  'js/studio/studio-scene.js',
  'js/studio/studio-assets.js',
  'js/studio/studio-inspector.js',
  'js/studio/studio-ava-bridge.js',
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

// 2. HTML + CSS sanity & DOM ID alignment
const html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'css/three-studio.css'), 'utf8');
assert.ok(html.includes('js/studio/studio-main.js'), 'studio.html must load studio-main.js');
assert.ok(html.includes('three@0.172.0'), 'studio.html must pin Three.js 0.172.0 import map');
assert.ok(css.includes('--aggie-blue'), 'three-studio.css must include AVA brand tokens');
assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(html), 'studio.html must contain zero generic emoji');
console.log('PASS [2/4]: studio.html & css/three-studio.css pass DOM, brand & zero-emoji checks');

// 3. Compiled studio assets & metadata
const metaPath = path.join(ROOT, 'data/models/studio/ic-studio-meta.json');
assert.ok(fs.existsSync(metaPath), 'Missing ic-studio-meta.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
assert.ok(meta.buildings && meta.buildings.length >= 10, 'Expected >=10 Monroe/McNair building groups');
assert.ok(meta.plantingBedPoints && meta.plantingBedPoints.length >= 150, 'Expected >=150 planting bed anchors');
assert.ok(fs.existsSync(path.join(ROOT, meta.orthoApron.jpgUrl)), 'Missing Pix4D campus ortho JPG');
assert.ok(fs.existsSync(path.join(ROOT, meta.orthoApron.alphaUrl)), 'Missing Pix4D ortho alpha mask');
console.log(`PASS [3/4]: Studio metadata verified (${meta.buildings.length} buildings, ${meta.plantingBedPoints.length} flora anchors)`);

// 4. WebGL TEXCOORD_0 GLB integrity audit
const cStats = auditGlbTexcoords(meta.courtyardGlbUrl);
const bStats = auditGlbTexcoords(meta.contextGlbUrl);
for (const t of ['trident_maple', 'linden', 'eastern_redbud', 'willow_oak']) {
  auditGlbTexcoords(`data/models/trees/${t}.glb`);
}
console.log(`PASS [4/4]: WebGL GLB TEXCOORD_0 audit passed (courtyard=${cStats.meshes} meshes, context=${bStats.meshes} meshes, 4 trees)`);
console.log('ALL THREE.JS STUDIO TESTS PASSED!');
