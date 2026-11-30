/* tests/twin-3d.test.js — Automated verification for AVA 3D Semantic Twin Builder */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Sandbox browser globals (with fetch mock so generate3DFromPrompt exercises deterministic fallback cleanly)
const sandbox = {
  window: {},
  document: {
    addEventListener: () => {},
    getElementById: () => null
  },
  console,
  fetch: async () => { throw new Error('offline test mode'); }
};
sandbox.window = sandbox;
vm.createContext(sandbox);

vm.runInContext(fs.readFileSync('js/site-configs.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/cost-module.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/local-sourcing.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/twin-3d-builder.js', 'utf8'), sandbox);

const { TWIN_3D, COST_MODULE, LOCAL_SOURCING } = sandbox;

(async () => {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  AVA V.4 3D Semantic Twin Builder Test Suite');
  console.log('═══════════════════════════════════════════════════════════');

  // Test 1: Deterministic spatial parser covers all 12 parametric 3D asset types
  const fullPrompt = [
    'Design a 1,600 SF permeable brick plaza, 120 ft elevated FSC cedar boardwalk, timber footbridge,',
    'solar shade pergola, 2 native rain gardens, 1 vegetated bioswale, 50 LF stone seat wall,',
    '6 Willow Oak shade trees, 4 timber benches, 6 solar LED bollard lights,',
    '2 interpretive signage totems, and 2 IoT soil moisture sensors.'
  ].join(' ');

  const rawObjects = TWIN_3D.parsePromptDeterministic(fullPrompt);
  const foundTypes = new Set(rawObjects.map(o => o.type));
  const expectedTypes = [
    'plaza', 'boardwalk', 'bridge', 'pergola', 'rain_garden',
    'bioswale', 'seat_wall', 'tree', 'bench', 'light', 'signage', 'sensor'
  ];
  expectedTypes.forEach(t => {
    assert(foundTypes.has(t), `Missing parsed 3D asset type: ${t}`);
  });
  const plaza = rawObjects.find(o => o.type === 'plaza');
  assert.strictEqual(plaza.widthFt * plaza.lengthFt, 1600, `Expected 1600 SF plaza, got ${plaza.widthFt * plaza.lengthFt}`);
  const wall = rawObjects.find(o => o.type === 'seat_wall');
  assert.strictEqual(wall.lengthFt, 50, `Expected 50 LF seat wall, got ${wall.lengthFt}`);
  const trees = rawObjects.filter(o => o.type === 'tree');
  assert.strictEqual(trees.length, 6, `Expected 6 Willow Oak trees, got ${trees.length}`);
  const sensors = rawObjects.filter(o => o.type === 'sensor');
  assert.strictEqual(sensors.length, 2, `Expected 2 IoT sensors, got ${sensors.length}`);
  assert(sensors[0].iotTelemetry && sensors[0].iotTelemetry.protocol.includes('MQTT'), 'IoT sensor missing MQTT telemetry schema');
  console.log(`  [PASS] Test 1: Parsed all 12 parametric 3D asset types (${rawObjects.length} objects with exact dimensions & IoT schema)`);

  // Test 2: Anchor at Muddy Creek (exact Pixel EXIF) + generate3DFromPrompt + RS Means + Local Sourcing
  TWIN_3D.setAnchor({ lat: 36.0797444, lng: -79.7739806, heightM: 248.5 }, 'Muddy Creek Riparian Stop');
  await TWIN_3D.generate3DFromPrompt(fullPrompt);

  assert.strictEqual(TWIN_3D.objects.length, rawObjects.length, 'Enriched 3D object count mismatch');
  const takeoff = TWIN_3D.computeTakeoff(TWIN_3D.objects);
  assert(takeoff && takeoff.grandTotal > 100000, `Expected institutional RS Means takeoff > $100k, got ${takeoff?.grandTotal}`);
  assert(takeoff.items.some(i => i.id === 'mobilization'), 'Missing auto-added contractor mobilization from COST_MODULE._buildFullTakeoff');
  assert(takeoff.items.some(i => i.id === 'electrical-conduit'), 'Missing auto-added electrical conduit for 3D lights');

  const sourcing = LOCAL_SOURCING.analyzeEstimate(takeoff);
  assert(sourcing.addressablePct >= 80, `Expected >=80% Piedmont local/diverse addressable scope, got ${sourcing.addressablePct}%`);
  console.log(`  [PASS] Test 2: Quantified 3D RS Means Takeoff = ${takeoff.formattedTotal} (${takeoff.items.length} line items, ${sourcing.addressablePct}% Triad local/diverse addressable)`);

  // Test 3: Semantic 3D GeoJSON+Z export integrity (QGIS / ArcGIS Pro / CityEngine / SketchUp)
  const fc = TWIN_3D.toSemanticGeoJSON();
  assert.strictEqual(fc.type, 'FeatureCollection', 'GeoJSON must be FeatureCollection');
  assert.strictEqual(fc.features.length, TWIN_3D.objects.length, 'GeoJSON feature count mismatch');
  assert(fc.metadata.crs.includes('EPSG:4326'), 'GeoJSON metadata missing CRS');

  fc.features.forEach(f => {
    assert.strictEqual(f.type, 'Feature');
    assert(f.properties.assetId && f.properties.sitesV2Credit, `Missing semantic metadata on ${f.id}`);
    assert(typeof f.properties.quantity === 'number' && f.properties.quantity > 0, `Invalid quantity on ${f.id}`);
    if (f.geometry.type === 'Point') {
      assert.strictEqual(f.geometry.coordinates.length, 3, 'Point geometry must include [lng, lat, Z]');
      const [lng, lat, z] = f.geometry.coordinates;
      assert(Math.abs(lat - 36.0797444) < 0.01 && Math.abs(lng - (-79.7739806)) < 0.01, 'Point coordinates out of anchor bounds');
      assert(Math.abs(z - 248.5) < 0.1, 'Point elevation Z mismatch');
    } else {
      assert.strictEqual(f.geometry.type, 'Polygon');
      const ring = f.geometry.coordinates[0];
      assert.strictEqual(ring.length, 5, 'Closed rectangular Polygon ring must have 5 vertices');
      assert.deepStrictEqual(ring[0], ring[4], 'Polygon ring must be closed (first vertex === last vertex)');
      assert.strictEqual(ring[0].length, 3, 'Polygon vertices must include [lng, lat, Z]');
    }
  });
  console.log(`  [PASS] Test 3: Valid WGS84 3D GeoJSON+Z FeatureCollection (${fc.features.length} semantic features verified)`);

  // Test 4: Clean reset
  TWIN_3D.clear3DGeometry();
  assert.strictEqual(TWIN_3D.objects.length, 0, 'clear3DGeometry should reset objects to empty');
  console.log('  [PASS] Test 4: clear3DGeometry cleanly resets 3D scene state');

  // Test 5: Working Farm + More High Tunnels + Preserve Existing Home & Structures (Full Site Scale)
  TWIN_3D.setAnchor({ lat: 36.661694, lng: -77.760971, heightM: 75 }, 'ReThinking The Leaf (66 ac · VA)');
  await TWIN_3D.generate3DFromPrompt('Design a full-site working farm keeping the existing home and barn structures intact and implementing 6 high tunnels, lavender crop rows, productive orchard, and 2 rainwater cisterns');
  assert.strictEqual(TWIN_3D.scaleMode, 'farm', 'Farm prompt must auto-switch to Working Farm scale');
  const tunnels = TWIN_3D.objects.filter(o => o.type === 'high_tunnel');
  const keeps = TWIN_3D.objects.filter(o => o.type === 'preserve_zone');
  const crops = TWIN_3D.objects.filter(o => o.type === 'crop_rows');
  const cisterns = TWIN_3D.objects.filter(o => o.type === 'cistern');
  assert.strictEqual(tunnels.length, 6, `Expected 6 high tunnels, got ${tunnels.length}`);
  assert(keeps.length >= 1 && keeps[0].unitCost === 0, 'Expected zero-cost preserve_zone for existing home & structures');
  assert(crops.length >= 3, `Expected multi-zone full-site crop blocks, got ${crops.length}`);
  assert.strictEqual(cisterns.length, 2, `Expected 2 rainwater cisterns, got ${cisterns.length}`);
  const farmTakeoff = TWIN_3D.computeTakeoff(TWIN_3D.objects);
  assert(farmTakeoff.items.some(i => i.id === 'high-tunnel'), 'Takeoff missing RS Means high-tunnel line item');
  assert(!farmTakeoff.items.some(i => i.id === 'preserve-existing'), 'Preserved existing home must NOT be billed as new construction');
  const farmSourcing = LOCAL_SOURCING.analyzeEstimate(farmTakeoff);
  assert(farmSourcing.addressablePct >= 90, `Expected >=90% supplier match on working farm takeoff, got ${farmSourcing.addressablePct}%`);
  console.log(`  [PASS] Test 5: Full-Site Working Farm (6 high tunnels, ${crops.length} crop blocks, preserved home lock, ${farmTakeoff.formattedTotal} RS Means, ${farmSourcing.addressablePct}% local match)`);

  console.log('═══════════════════════════════════════════════════════════');
  console.log('  All 3D Semantic Twin Builder Tests Passed!');
  console.log('═══════════════════════════════════════════════════════════');
})().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
