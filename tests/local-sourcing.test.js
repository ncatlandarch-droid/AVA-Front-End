/* tests/local-sourcing.test.js — Automated verification for AVA Local & Diverse Sourcing */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Sandbox browser globals
const sandbox = { window: {}, console };
sandbox.window = sandbox;
vm.createContext(sandbox);

vm.runInContext(fs.readFileSync('js/site-configs.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/cost-module.js', 'utf8'), sandbox);
vm.runInContext(fs.readFileSync('js/local-sourcing.js', 'utf8'), sandbox);

const { COST_MODULE, LOCAL_SOURCING } = sandbox;

console.log('═══════════════════════════════════════════════════════════');
console.log('  AVA V.4 Local, Small & Diverse Sourcing Test Suite');
console.log('═══════════════════════════════════════════════════════════');

// Test 1: Vendor registry integrity
assert(Array.isArray(LOCAL_SOURCING.VENDORS) && LOCAL_SOURCING.VENDORS.length >= 12, 'Expected >=12 verified NC vendors');
LOCAL_SOURCING.VENDORS.forEach(v => {
  assert(v.id && v.name && v.city && typeof v.distanceMi === 'number', `Invalid vendor metadata: ${v.id}`);
  assert(Array.isArray(v.badges) && v.badges.length > 0, `Vendor missing badges: ${v.id}`);
  v.badges.forEach(b => assert(LOCAL_SOURCING.BADGE_META[b], `Unknown badge ${b} on ${v.id}`));
});
console.log(`  [PASS] Test 1: ${LOCAL_SOURCING.VENDORS.length} verified Piedmont/NC suppliers validated`);

// Test 2: Full multi-discipline Inspiration Courtyard takeoff matching
const prompts = [
  'Add reclaimed brick pathways, 4 willow oak shade trees, rain garden with swamp milkweed and black-eyed susan, stone seat wall, recycled steel arbor, solar LED pathway lighting, and interpretive signage'
];
const est = COST_MODULE.calculate(prompts, 'inspiration-courtyard');
assert(est && est.items.length >= 8, 'Expected multi-category takeoff items');

const analysis = LOCAL_SOURCING.analyzeEstimate(est);
assert(analysis.addressablePct >= 80, `Expected >=80% local/diverse addressable scope, got ${analysis.addressablePct}%`);
assert(analysis.mbeWbeDbeCount >= 5, `Expected >=5 MBE/WBE/DBE contractors matched, got ${analysis.mbeWbeDbeCount}`);
assert(analysis.growerCount >= 2, `Expected >=2 Piedmont native growers matched, got ${analysis.growerCount}`);

est.items.forEach(item => {
  const matched = LOCAL_SOURCING.matchItem(item);
  assert(matched.length >= 1, `No local supplier matched for item: ${item.name}`);
});
console.log(`  [PASS] Test 2: ${est.items.length} line items matched -> ${analysis.addressablePct}% addressable (${COST_MODULE.formatCurrency(analysis.addressableTotal)}), ${analysis.uniqueVendors.length} Triad firms`);

// Test 3: Takeoff CSV includes supplier columns & Sourcing Plan CSV exports cleanly
const takeoffCsv = COST_MODULE.toCSV(est);
assert(takeoffCsv.includes('Matched Local & Diverse Suppliers (<50 mi)'), 'Takeoff CSV missing supplier header');
assert(takeoffCsv.includes('Moore Masonry'), 'Takeoff CSV missing matched masonry vendor');

const sourcingCsv = LOCAL_SOURCING.toSourcingCSV(est);
assert(sourcingCsv.includes('SITES v2 Credit 6.10'), 'Sourcing CSV missing SITES v2 C6.10 header');
assert(sourcingCsv.includes('Session Law 2026-41'), 'Sourcing CSV missing 2026 governance notice');
console.log('  [PASS] Test 3: Both Takeoff CSV and Sourcing Plan CSV validated');

console.log('═══════════════════════════════════════════════════════════');
console.log('  All Local & Diverse Sourcing Tests Passed!');
console.log('═══════════════════════════════════════════════════════════');
