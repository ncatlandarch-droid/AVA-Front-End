/* tests/geometry-lock.test.js — Automated verification for AVA Geometry Lock & Spatial Dossiers */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const sandbox = {
  window: {},
  document: { addEventListener: () => {} },
  console,
  location: { protocol: 'https:', hostname: 'thinkava.app' },
  localStorage: { getItem: () => '', setItem: () => {}, removeItem: () => {} },
  state: {
    activeSite: 'elijah-muddy-creek',
    iterationCount: 0,
    cumulativePrompts: [],
    sectionScores: new Array(10).fill(0)
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);

vm.runInContext(fs.readFileSync('js/site-configs.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/site-dossiers.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/design-engine.js', 'utf8'), sandbox);

const { SITE_DOSSIERS, buildGeminiPrompt, getAutoDesignPrompt } = sandbox;

console.log('═══════════════════════════════════════════════════════════');
console.log('  AVA V.4 Geometry Lock & Spatial Dossier Test Suite');
console.log('═══════════════════════════════════════════════════════════');

// Test 1: Muddy Creek dossier & waterway-aware prompt
const mcPrompt = buildGeminiPrompt('Add a wooden footbridge, boardwalk along the right bank, and native riparian sedges', false);
assert(mcPrompt.includes('CAMERA & GEOMETRY LOCK'), 'Missing camera/geometry lock');
assert(mcPrompt.includes('tan-brick two-story student apartment'), 'Missing Muddy Creek right-horizon anchor');
assert(mcPrompt.includes('STREAM & RIPARIAN RESTORATION RULES'), 'Missing waterway-aware stream rule');
assert(!mcPrompt.includes('NO open water of any kind'), 'Dry-plaza water ban leaked onto Muddy Creek!');
assert(!mcPrompt.includes('85mm f/1.4'), 'Telephoto 85mm override still present!');
assert(!mcPrompt.includes('lens flare'), 'Synthetic lens flare override still present!');
assert(mcPrompt.includes('ASLA / Landezine / ArchDaily'), 'Missing high-craft photographic beauty directive');
console.log('  [PASS] Test 1: Muddy Creek geometry lock, waterway rule & photographic craft verified');

// Test 2: Complex structural prompts auto-route to Gemini Pro Image
assert.strictEqual(SITE_DOSSIERS.isComplexGeometryPrompt('Add a pedestrian footbridge and boardwalk with terraced stone walls'), true);
assert.strictEqual(SITE_DOSSIERS.isComplexGeometryPrompt('Add native wildflowers'), false);
console.log('  [PASS] Test 2: Complex structural geometry routing to Pro verified');

// Test 3: Iteration 2 strips raw [QUANTITIES: ...] from cumulative history
sandbox.state.iterationCount = 1;
sandbox.state.cumulativePrompts = [
  'Add native shrubs [QUANTITIES: 39,060 SF Topsoil & Soil Amendment, 12 Native Shrubs]',
  'Add solar LED bollard lighting'
];
const iterPrompt = buildGeminiPrompt('Add solar LED bollard lighting', true);
assert(!iterPrompt.includes('[QUANTITIES:'), 'Raw [QUANTITIES: ...] leaked into iteration image prompt!');
assert(iterPrompt.includes('IMMUTABLE GEOMETRIC & ARCHITECTURAL GROUND TRUTH'), 'Missing geometric baseline anchor on iteration');
console.log('  [PASS] Test 3: Iterative geometric anchor & [QUANTITIES] stripping verified');

// Test 4: Inspiration Courtyard keeps dry-plaza rule + Monroe/McNair anchors
sandbox.state.activeSite = 'inspiration-courtyard';
sandbox.state.iterationCount = 0;
sandbox.state.cumulativePrompts = [];
const icPrompt = buildGeminiPrompt('Add permeable brick pavers and rain gardens', false);
assert(icPrompt.includes('MONROE HALL'), 'Missing Monroe Hall architectural anchor');
assert(icPrompt.includes('STORMWATER RULES (DRY CAMPUS PLAZA)'), 'Missing dry-plaza stormwater rule');
console.log('  [PASS] Test 4: Inspiration Courtyard anchors & dry-plaza rules verified');

// Test 5: Muddy Creek Auto-Design returns dedicated riparian prompt
sandbox.state.activeSite = 'elijah-muddy-creek';
const autoMc = getAutoDesignPrompt();
assert(autoMc.includes('Muddy Creek') && autoMc.includes('rock cross-vane riffles'), 'Muddy Creek Auto-Design prompt missing');
console.log('  [PASS] Test 5: Muddy Creek custom Auto-Design prompt verified');

console.log('═══════════════════════════════════════════════════════════');
console.log('  All 5 Geometry Lock & Spatial Dossier Tests Passed!');
console.log('═══════════════════════════════════════════════════════════');
