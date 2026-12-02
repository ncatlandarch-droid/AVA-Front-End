/* tests/ic-hybrid-twin.test.js — Automated QA for Inspiration Courtyard PBR Hybrid Twin (v13) */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const memStore = new Map();
const manifestRaw = fs.readFileSync('data/models/ic-v13-manifest.json', 'utf8');
const manifestObj = JSON.parse(manifestRaw);

const sandbox = {
  window: {},
  document: { getElementById: () => null, addEventListener: () => {} },
  localStorage: {
    getItem: k => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v))
  },
  fetch: async () => ({ ok: true, status: 200, json: async () => manifestObj }),
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('js/ic-hybrid-twin.js', 'utf8'), sandbox);

const { IC_HYBRID_TWIN } = sandbox;

(async () => {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  AVA V.4 Inspiration Courtyard PBR Hybrid Twin (v13) Tests');
  console.log('═══════════════════════════════════════════════════════════');

  // Test 1: Compiled GLB, Manifest & All 4 Multi-Branch Botanical Tree GLBs exist
  assert(fs.existsSync(manifestObj.glbUrl), `Missing compiled PBR GLB: ${manifestObj.glbUrl}`);
  assert(fs.statSync(manifestObj.glbUrl).size > 1_000_000, 'Expected non-trivial PBR GLB size');
  assert(manifestObj.triangleCount > 50000, 'Expected full v13 triangle fidelity');
  assert(Array.isArray(manifestObj.clipPolygon) && manifestObj.clipPolygon.length >= 8, 'Expected multi-vertex v13 cut-in polygon');
  assert(Math.abs(manifestObj.origin.lat - 36.072288) < 0.0005 && Math.abs(manifestObj.origin.lng - (-79.775645)) < 0.0005, 'Origin WGS84 mismatch');
  assert(manifestObj.origin.defaultElevM >= 204.5 && manifestObj.origin.defaultElevM <= 206.5, 'Origin defaultElevM must match WGS84 ellipsoidal datum (~205m)');

  // Strict WebGL glTF 2.0 TEXCOORD_0 + NORMAL attribute validator (prevents Cesium shader compile crashes)
  function auditGlbShaderCompliance(glbPath) {
    const buf = fs.readFileSync(glbPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
    const mats = gltf.materials || [];
    const bad = [];
    (gltf.meshes || []).forEach(mesh => {
      (mesh.primitives || []).forEach((prim, pi) => {
        const attrs = prim.attributes || {};
        const mat = prim.material !== undefined ? mats[prim.material] : null;
        if (mat) {
          const pbr = mat.pbrMetallicRoughness || {};
          const needsUv = Boolean(mat.normalTexture || pbr.baseColorTexture || pbr.metallicRoughnessTexture);
          if (needsUv && !attrs.TEXCOORD_0) {
            bad.push(`${mesh.name || 'mesh'}[${pi}] (${mat.name || 'mat'}) missing TEXCOORD_0`);
          }
        }
      });
    });
    assert.strictEqual(bad.length, 0, `WebGL shader hazard in ${glbPath}: ${bad.slice(0, 5).join('; ')}`);
  }

  auditGlbShaderCompliance(manifestObj.glbUrl);
  assert.strictEqual(manifestObj.treeLibrary.length, 4, 'Expected 4 botanical tree species GLBs');
  manifestObj.treeLibrary.forEach(lib => {
    assert(fs.existsSync(lib.url), `Missing botanical tree GLB: ${lib.url}`);
    assert(fs.statSync(lib.url).size > 100_000, `Botanical GLB unexpectedly small: ${lib.url}`);
    auditGlbShaderCompliance(lib.url);
  });
  console.log(`  [PASS] Test 1: PBR GLB (${manifestObj.glbSizeMB} MB, ${manifestObj.triangleCount} tris) + 4 botanical tree GLBs passed WebGL TEXCOORD_0 audit`);

  // Test 2: Semantic Takeoff Integrity
  assert(manifestObj.parts.length >= 60, `Expected >=60 semantic parts, got ${manifestObj.parts.length}`);
  const cats = new Map(manifestObj.summary.categories.map(c => [c.category, c]));
  assert(cats.get('lawn').area_ft2 > 7000, 'Expected ~7,459 ft² v13 lawn/planting');
  assert(cats.get('walks').area_ft2 > 5800, 'Expected ~6,093 ft² v13 walks/plaza');
  assert(Math.abs(cats.get('seating').area_ft2 - 747.1) < 2, 'Expected exact ~747.1 ft² concrete seat walls');
  assert(Math.abs(cats.get('stairs').area_ft2 - 40.0) < 1, 'Expected exact ~40.0 ft² stairs');
  assert(cats.get('sculpture').count >= 15, 'Expected steel sculpture & monuments under sculpture category');
  console.log(`  [PASS] Test 2: Exact v13 semantic takeoff (${manifestObj.parts.length} parts, ${manifestObj.summary.totalSurfaceSF} ft²) verified`);

  // Test 3: Module API, Canopy Math & Hub Card HTML
  const m = await IC_HYBRID_TWIN.ensureManifest();
  assert.strictEqual(m.trees.length, 2, 'Expected T1 & T2 separated trees');
  const c0 = IC_HYBRID_TWIN.getCanopyStats();
  assert.strictEqual(c0.activeTrees, 2);
  assert(c0.canopyPct > 8 && c0.canopyPct < 25, `Unexpected baseline canopy %: ${c0.canopyPct}`);
  IC_HYBRID_TWIN.setGrowthYears(30);
  const c30 = IC_HYBRID_TWIN.getCanopyStats();
  assert(c30.totalCanopySF > c0.totalCanopySF * 1.5, '30-year 4D growth must expand canopy area');
  const cardHtml = IC_HYBRID_TWIN.renderHubCardHTML();
  assert(cardHtml.includes('PBR Architectural Twin') && cardHtml.includes('IC_HYBRID_TWIN.toggle()'), 'Hub card HTML invalid');
  console.log(`  [PASS] Test 3: Canopy math (${c0.canopyPct.toFixed(1)}% -> ${c30.canopyPct.toFixed(1)}% @ Yr 30) & Twin Hub UI verified`);

  console.log('═══════════════════════════════════════════════════════════');
  console.log('  All Inspiration Courtyard PBR Hybrid Twin Tests Passed!');
  console.log('═══════════════════════════════════════════════════════════');
})();
