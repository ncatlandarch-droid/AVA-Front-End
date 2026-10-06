// tests/baseline.test.js — Automated test harness for Inspiration Courtyard baseline scoring
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

// 1. Setup Sandbox Environment matching browser globals
const sandbox = {
  window: {},
  document: {
    getElementById: () => null,
    createElement: () => ({ style: {} }),
    addEventListener: () => {},
    removeEventListener: () => {}
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  console: console,
  location: { protocol: 'https:', hostname: 'thinkava.app' },
  state: {
    activeSite: 'inspiration-courtyard',
    iterationCount: 0,
    sectionScores: null,
    currentScore: 0,
    currentTier: 'none',
    cumulativePrompts: []
  },
  METRICS_SYSTEMS: {
    sites: { name: 'SITES v2', maxPts: 200 }
  }
};
sandbox.window = sandbox;

// 2. Load keyword-match.js, site-configs.js, and design-engine.js
const kmPath = path.join(__dirname, '../js/keyword-match.js');
const siteConfigsPath = path.join(__dirname, '../js/site-configs.js');
const designEnginePath = path.join(__dirname, '../js/design-engine.js');

vm.runInNewContext(fs.readFileSync(kmPath, 'utf8'), sandbox);
vm.runInNewContext(fs.readFileSync(siteConfigsPath, 'utf8'), sandbox);
vm.runInNewContext(fs.readFileSync(designEnginePath, 'utf8'), sandbox);

const SITE_CONFIGS = sandbox.SITE_CONFIGS || sandbox.window.SITE_CONFIGS;
const DE = sandbox.DESIGN_ENGINE || sandbox.window.DESIGN_ENGINE || {
  scoreSITESv2: sandbox.scoreSITESv2,
  computePenalties: sandbox.computePenalties,
  getTier: sandbox.getTier
};

console.log('═══════════════════════════════════════════════════════════');
console.log('  AVA V.4 Inspiration Courtyard Baseline Test Runner');
console.log('═══════════════════════════════════════════════════════════\n');

const config = SITE_CONFIGS['inspiration-courtyard'];
assert(config, 'Inspiration Courtyard config not found');

// Test 1: Baseline Assumed Points sum
const assumedSum = config.sections.reduce((sum, s) => sum + (s.assumedPts || 0), 0);
console.log(`[Test 1] Sum of Assumed Points: ${assumedSum} (Expected: 63)`);
assert.strictEqual(assumedSum, 63, 'Assumed points must sum to 63');

// Test 2: Empty Prompt SITES v2 score
const emptyScores = sandbox.scoreSITESv2('');
const emptyTotal = emptyScores.reduce((a, b) => a + b, 0);
console.log(`[Test 2] Empty Prompt Score: ${emptyTotal} (Expected: 63)`);
assert.strictEqual(emptyTotal, 63, 'Empty prompt must evaluate to baseline 63');

// Test 3: Benchmark Prompt: "add shaded seating and rain gardens"
const benchmarkPrompt = 'add shaded seating and rain gardens';
const benchmarkScores = sandbox.scoreSITESv2(benchmarkPrompt);
const benchmarkTotal = benchmarkScores.reduce((a, b) => a + b, 0);

console.log(`\n[Test 3] Benchmark Prompt: "${benchmarkPrompt}"`);
console.log(`Total Score: ${benchmarkTotal}`);
console.log('Section Breakdown:');
config.sections.forEach((s, idx) => {
  console.log(`  Section ${s.id} (${s.name}): ${benchmarkScores[idx]} / ${s.maxPts} (Floor: ${s.assumedPts || 0})`);
});

// Test 4: Verify metrics match Studio Model if updated
if (config.metrics.totalArea === 14845) {
  console.log('\n[Test 4] Verifying Studio Baseline Metrics:');
  assert.strictEqual(config.metrics.totalArea, 14845, 'totalArea must be 14845');
  assert.strictEqual(config.metrics.totalAreaAcres, 0.34, 'totalAreaAcres must be 0.34');
  assert.strictEqual(config.metrics.elevationDrop, 3, 'elevationDrop must be 3');
  assert.strictEqual(config.metrics.existingHardscapeSF, 7121, 'existingHardscapeSF must be 7121');
  assert.strictEqual(config.metrics.existingPlazaSF, 5828, 'existingPlazaSF must be 5828');
  assert.strictEqual(config.metrics.existingSoftscapeSF, 5624, 'existingSoftscapeSF must be 5624');
  assert.strictEqual(config.metrics.existingTrees, 3, 'existingTrees must be 3');
  assert.strictEqual(config.metrics.seedGift, 140000, 'seedGift must be 140000');
  
  // Boundary conservation check: hardscape + softscape + north strip == totalArea
  const totalSum = config.metrics.existingHardscapeSF + config.metrics.existingSoftscapeSF + config.metrics.northStripUnclassifiedSF;
  console.log(`  Hardscape (${config.metrics.existingHardscapeSF}) + Softscape (${config.metrics.existingSoftscapeSF}) + North Strip (${config.metrics.northStripUnclassifiedSF}) = ${totalSum} SF (Total: ${config.metrics.totalArea} SF)`);
  assert(Math.abs(totalSum - config.metrics.totalArea) <= 1, 'Sum of classes must equal totalArea within 1 SF');
  console.log('  ✅ Studio Model boundary conservation confirmed.');

  // Test 5: Verify legacy literals do not appear as active code values
  const rawCode = fs.readFileSync(siteConfigsPath, 'utf8');
  const icBlock = rawCode.substring(rawCode.indexOf("'inspiration-courtyard':"), rawCode.indexOf("'woodland-garden':"));
  // Strip comments
  const codeNoComments = icBlock.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ['12196', '9292', '2904', '8236'].forEach(legacyVal => {
    const hasActiveLiteral = new RegExp(`:\\s*${legacyVal}\\b`).test(codeNoComments);
    assert(!hasActiveLiteral, `Legacy value ${legacyVal} must not remain as an active code assignment`);
  });
  console.log('  ✅ No un-commented legacy numbers (12196, 9292, 2904, 8236) in courtyard metrics.');
} else {
  console.log(`\n[Current Legacy Metrics] totalArea: ${config.metrics.totalArea}, hardscape: ${config.metrics.existingHardscapeSF}, softscape: ${config.metrics.existingSoftscapeSF}`);
}

console.log('\n✅ All Baseline Assertions Passed Successfully.\n');
