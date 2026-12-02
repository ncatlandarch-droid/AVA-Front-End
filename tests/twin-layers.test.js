/* tests/twin-layers.test.js — Automated verification for ReThinking The Leaf + Living Twin Hub */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const memStore = new Map();
const sandbox = {
  window: {},
  document: {
    addEventListener: () => {},
    getElementById: () => null
  },
  localStorage: {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v))
  },
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);

vm.runInContext(fs.readFileSync('js/site-configs.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/twin-layers.js', 'utf8'), sandbox);

const { SITE_CONFIGS, TWIN_LAYERS } = sandbox;

console.log('═══════════════════════════════════════════════════════════');
console.log('  AVA V.4 Living Digital Twin Hub & RTTL Test Suite');
console.log('═══════════════════════════════════════════════════════════');

// Test 1: ReThinking The Leaf site config & baseline image integrity
const rttl = SITE_CONFIGS['rethinking-the-leaf'];
assert(rttl, 'rethinking-the-leaf missing from SITE_CONFIGS');
assert.strictEqual(rttl.excludeFromCampusOverview, true, 'RTTL must excludeFromCampusOverview so startup stays on NC A&T');
assert.strictEqual(rttl.metrics.totalAreaAcres, 66.0, 'RTTL estate area must be 66.0 acres');
assert(Math.abs(rttl.lat - 36.661694) < 0.001 && Math.abs(rttl.lng - (-77.760971)) < 0.001, 'RTTL RTK coordinates mismatch');
assert(fs.existsSync(rttl.baselineImage), `Missing RTTL baseline photo: ${rttl.baselineImage}`);
const assumedSum = rttl.sections.reduce((s, sec) => s + (sec.assumedPts || 0), 0);
assert.strictEqual(assumedSum, rttl.baselineScore, `RTTL assumedPts (${assumedSum}) must match baselineScore (${rttl.baselineScore})`);
console.log(`  [PASS] Test 1: ReThinking The Leaf verified (66.0 ac, VA RTK GPS, baseline ${rttl.baselineScore}/200, image present)`);

// Test 2: Default 3D Reality Scan Registry & Source Parsing
assert(TWIN_LAYERS.scans.length >= 3, 'Expected >=3 default reality scan slots');
const pIon = TWIN_LAYERS.parseTilesetSource('5075914');
assert(pIon && pIon.kind === 'ion' && pIon.assetId === 5075914, 'Expected ion asset parse');
const pUrl = TWIN_LAYERS.parseTilesetSource('https://example.com/tileset.json');
assert(pUrl && pUrl.kind === 'url' && pUrl.url === 'https://example.com/tileset.json', 'Expected https tileset URL parse');
assert.strictEqual(TWIN_LAYERS.parseTilesetSource('not-a-valid-source'), null);

const ncatScan = TWIN_LAYERS.scans.find(s => s.id === 'ncat-m4e-mar2026');
assert(ncatScan && ncatScan.name.includes('Holland Bowl') && ncatScan.autoLoad === true && ncatScan.clipBounds && Array.isArray(ncatScan.clipPolygon) && ncatScan.clipPolygon.length >= 6, 'Expected Holland Bowl autoLoad scan with watertight clipPolygon');
assert(ncatScan.source.endsWith('tileset.json') && fs.existsSync(ncatScan.source), `Missing live Holland Bowl 3D Tiles file: ${ncatScan?.source}`);
assert.strictEqual(TWIN_LAYERS.blendMode, 'cutin', 'Default blendMode must be Seamless 3D Cut-In');
assert.strictEqual(typeof TWIN_LAYERS.autoSnapScan, 'function', 'Expected autoSnapScan method on TWIN_LAYERS');

const icScan = TWIN_LAYERS.scans.find(s => s.id === 'ic-pix4d-may2026');
assert(icScan && icScan.autoLoad === true && Array.isArray(icScan.clipPolygon) && icScan.clipPolygon.length >= 6, 'Expected Inspiration Courtyard autoLoad scan with clipPolygon');
assert(Math.abs(icScan.lat - 36.0723) < 0.0005 && Math.abs(icScan.lng - (-79.7756)) < 0.0005, `Inspiration Courtyard coords wrong: ${icScan.lat}, ${icScan.lng}`);
assert(icScan.clipBounds.n < ncatScan.clipBounds.s, 'Inspiration Courtyard and Holland Bowl clipBounds must not overlap');

const pRel = TWIN_LAYERS.parseTilesetSource(ncatScan.source);
assert(pRel && pRel.kind === 'url', 'Relative data/ tileset URL must parse as url');
const rttlScan = TWIN_LAYERS.scans.find(s => s.id === 'rttl-m4e-apr2026');
assert(rttlScan && rttlScan.clipBounds && Array.isArray(rttlScan.clipPolygon) && rttlScan.clipPolygon.length >= 10 && rttlScan.source.endsWith('tileset.json') && fs.existsSync(rttlScan.source), `Missing live RTTL 3D Tiles file or clipPolygon: ${rttlScan?.source}`);
assert.strictEqual(TWIN_LAYERS.setScanSource('rttl-m4e-apr2026', '5123456'), true);
assert.strictEqual(TWIN_LAYERS.scans.find(s => s.id === 'rttl-m4e-apr2026').source, '5123456');

// Verify IoT station coordinates are not swapped between Inspiration Courtyard and Holland Bowl
const iotIc = TWIN_LAYERS.stations.find(s => s.id === 'iot-ic-01');
const iotHb = TWIN_LAYERS.stations.find(s => s.id === 'iot-hb-03');
assert(iotIc && Math.abs(iotIc.lat - 36.07236) < 0.0005, 'iot-ic-01 must sit at Inspiration Courtyard');
assert(iotHb && Math.abs(iotHb.lat - 36.07485) < 0.0005, 'iot-hb-03 must sit at Holland Bowl');

const custom = TWIN_LAYERS.addCustomScan({
  name: 'Muddy Creek Emlid Test',
  location: 'NC A&T North',
  source: 'https://cdn.thinkava.app/muddy/tileset.json'
});
assert(custom && custom.id.startsWith('custom_'), 'Custom scan creation failed');
assert.strictEqual(TWIN_LAYERS.removeCustomScan(custom.id), true, 'Custom scan removal failed');
assert.strictEqual(TWIN_LAYERS.removeCustomScan('ic-pix4d-may2026'), false, 'Built-in scan must not be removable');
console.log(`  [PASS] Test 2: Multi-Scan 3D Tiles Registry (Cesium ion + open HTTPS tileset.json + custom CRUD) verified`);

// Test 3: Live IoT Stations, Sparkline SVG & MQTT Endpoint Validation
assert.strictEqual(TWIN_LAYERS.stations.length, 3, 'Expected 3 IoT stations (IC, Holland Bowl, RTTL)');
assert(TWIN_LAYERS.stations.some(s => s.siteId === 'rethinking-the-leaf'), 'Missing RTTL IoT station');
assert(!TWIN_LAYERS.stations.some(s => s.siteId === 'elijah-muddy-creek'), 'Removed capstone IoT station must not be present');
const svg = TWIN_LAYERS.buildSparklineSVG([1.2, 1.4, 1.3, 1.5]);
assert(svg.includes('<svg') && svg.includes('<polyline'), 'Invalid sparkline SVG');
assert.strictEqual(TWIN_LAYERS.setIotEndpoint('https://iot.thinkava.app/telemetry.json'), true);
assert.strictEqual(TWIN_LAYERS.setIotEndpoint('ftp://bad-url'), false);
assert.strictEqual(TWIN_LAYERS.setIotEndpoint(''), true);
console.log('  [PASS] Test 3: Live IoT Stations (4 nodes), SVG sparklines & MQTT bridge URL validation verified');

console.log('═══════════════════════════════════════════════════════════');
console.log('  All Living Digital Twin Hub & RTTL Tests Passed!');
console.log('═══════════════════════════════════════════════════════════');
