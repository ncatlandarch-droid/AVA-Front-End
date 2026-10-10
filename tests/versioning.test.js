// tests/versioning.test.js — Automated test harness for AVA V.4 Design Versioning & Iteration
const assert = require('assert');

console.log('═══════════════════════════════════════════════════════════');
console.log('  AVA V.4 Design Versioning & Iteration Test Runner');
console.log('═══════════════════════════════════════════════════════════\n');

// 1. Mock State
const state = {
  activeSite: 'inspiration-courtyard',
  generatedImageBase64: null,
  workingBaselineBase64: null,
  currentScore: 63,
  currentTier: 'none',
  sectionScores: [14, 4, 2, 5, 6, 4, 8, 18, 2, 0],
  cumulativePrompts: [],
  iterationCount: 0,
  designHistory: [],
  currentHistoryIndex: -1,
  iterateMode: true
};

const dom = {
  iterationBadge: { textContent: '' },
  navScoreVal: { textContent: '' },
  versionsCount: { textContent: '' },
  versionsBarStatus: { textContent: '' },
  iterContextLabel: { innerHTML: '' },
  btnUndo: { style: { display: 'none' } },
  versionsBar: { style: { display: 'none' } },
  historyTimeline: { style: { display: 'none' }, innerHTML: '', querySelector: () => null }
};

// 2. Logic matching app.js
function pushHistory() {
  if (!state.generatedImageBase64) return;
  const iterNum = state.designHistory.length + 1;
  const parentIter = (typeof state.currentHistoryIndex === 'number' && state.currentHistoryIndex >= 0 && state.designHistory[state.currentHistoryIndex])
    ? state.designHistory[state.currentHistoryIndex].iteration
    : (state.designHistory.length > 0 ? state.designHistory[state.designHistory.length - 1].iteration : 0);

  state.designHistory.push({
    imageBase64: state.generatedImageBase64,
    scores: [...state.sectionScores],
    tier: state.currentTier,
    score: state.currentScore,
    prompts: [...state.cumulativePrompts],
    iteration: iterNum,
    parentIteration: parentIter
  });
  state.currentHistoryIndex = state.designHistory.length - 1;
  state.iterationCount = iterNum;
  dom.iterationBadge.textContent = `Iteration ${iterNum} of ${state.designHistory.length}`;
}

function selectHistory(index) {
  if (index < 0 || index >= state.designHistory.length) return;
  state.currentHistoryIndex = index;
  const entry = state.designHistory[index];
  state.generatedImageBase64 = entry.imageBase64;
  state.workingBaselineBase64 = entry.imageBase64;
  state.sectionScores = [...entry.scores];
  state.currentScore = entry.score;
  state.currentTier = entry.tier;
  state.cumulativePrompts = [...entry.prompts];
  state.iterationCount = entry.iteration;
  dom.iterationBadge.textContent = `Iteration ${entry.iteration} of ${state.designHistory.length}`;
}

function selectBaseline() {
  state.currentHistoryIndex = -1;
  state.workingBaselineBase64 = null;
  state.currentScore = 63;
  dom.iterationBadge.textContent = 'Baseline (Original Site)';
}

function undoDesign() {
  if (state.designHistory.length < 1) return;
  const currentIdx = (typeof state.currentHistoryIndex === 'number')
    ? state.currentHistoryIndex
    : state.designHistory.length - 1;
  if (currentIdx > 0) {
    selectHistory(currentIdx - 1);
  } else if (currentIdx === 0) {
    selectBaseline();
  }
}

// ── Test 1: Generate Version 1 ──
state.generatedImageBase64 = 'image_v1_base64';
state.cumulativePrompts = ['add native rain gardens'];
state.currentScore = 73;
state.currentTier = 'certified';
pushHistory();

console.log('[Test 1] Initial Version Creation:');
assert.strictEqual(state.designHistory.length, 1, 'History must contain 1 entry');
assert.strictEqual(state.designHistory[0].iteration, 1, 'First entry must be iteration 1');
assert.strictEqual(state.currentHistoryIndex, 0, 'Current history index must be 0');
assert.strictEqual(dom.iterationBadge.textContent, 'Iteration 1 of 1');
console.log('  ✅ Version 1 created successfully with iteration: 1');

// ── Test 2: Generate Version 2 building on Version 1 ──
state.generatedImageBase64 = 'image_v2_base64';
state.cumulativePrompts.push('add pergola with solar lighting');
state.currentScore = 85;
state.currentTier = 'silver';
pushHistory();

console.log('[Test 2] Second Version (Linear Iteration):');
assert.strictEqual(state.designHistory.length, 2, 'History must contain 2 entries');
assert.strictEqual(state.designHistory[1].iteration, 2, 'Second entry must be iteration 2');
assert.strictEqual(state.designHistory[1].parentIteration, 1, 'Second entry parent must be 1');
assert.strictEqual(state.currentHistoryIndex, 1, 'Current history index must be 1');
assert.strictEqual(dom.iterationBadge.textContent, 'Iteration 2 of 2');
console.log('  ✅ Version 2 created with iteration: 2 (parent: 1)');

// ── Test 3: Generate Version 3 building on Version 2 ──
state.generatedImageBase64 = 'image_v3_base64';
state.cumulativePrompts.push('add accessible timber boardwalk');
state.currentScore = 95;
state.currentTier = 'gold';
pushHistory();

console.log('[Test 3] Third Version:');
assert.strictEqual(state.designHistory.length, 3, 'History must contain 3 entries');
assert.strictEqual(state.designHistory[2].iteration, 3, 'Third entry must be iteration 3');
assert.strictEqual(dom.iterationBadge.textContent, 'Iteration 3 of 3');
console.log('  ✅ Version 3 created with iteration: 3');

// ── Test 4: Non-Destructive Navigation to Version 1 ──
console.log('[Test 4] Non-Destructive Navigation to Past Version:');
selectHistory(0); // Select Version 1
assert.strictEqual(state.currentHistoryIndex, 0, 'Active index must be 0');
assert.strictEqual(state.generatedImageBase64, 'image_v1_base64', 'Must restore image v1');
assert.strictEqual(state.currentScore, 73, 'Must restore score 73');
assert.strictEqual(state.designHistory.length, 3, 'MUST NOT truncate future history versions (length remains 3)');
assert.strictEqual(dom.iterationBadge.textContent, 'Iteration 1 of 3');
console.log('  ✅ Navigating to Version 1 preserves all 3 versions in history');

// ── Test 5: Branching Iteration from Version 1 ──
console.log('[Test 5] Branching from Version 1:');
// User generates while viewing Version 1
state.generatedImageBase64 = 'image_v4_branched_from_v1';
state.cumulativePrompts = ['add native rain gardens', 'add stone amphitheater'];
state.currentScore = 88;
state.currentTier = 'silver';
pushHistory();

assert.strictEqual(state.designHistory.length, 4, 'History now has 4 entries');
assert.strictEqual(state.designHistory[3].iteration, 4, 'Branched entry gets next monotonic iteration 4');
assert.strictEqual(state.designHistory[3].parentIteration, 1, 'Parent iteration correctly linked to 1');
assert.strictEqual(dom.iterationBadge.textContent, 'Iteration 4 of 4');
console.log('  ✅ Branch created Version 4 linked to parent Version 1 without ID collision');

// ── Test 6: Baseline Selection ──
console.log('[Test 6] Baseline Selection:');
selectBaseline();
assert.strictEqual(state.currentHistoryIndex, -1, 'Baseline index is -1');
assert.strictEqual(state.currentScore, 63, 'Baseline score restored to 63');
assert.strictEqual(dom.iterationBadge.textContent, 'Baseline (Original Site)');
assert.strictEqual(state.designHistory.length, 4, 'All 4 designs preserved');
console.log('  ✅ Baseline successfully viewable without touching design history');

// ── Test 7: Undo Stepping ──
console.log('[Test 7] Step-by-Step Undo:');
selectHistory(1); // At Version 2
undoDesign(); // Should go to Version 1 (idx 0)
assert.strictEqual(state.currentHistoryIndex, 0, 'Undo from 1 goes to 0');
assert.strictEqual(state.currentScore, 73);

undoDesign(); // Should go to Baseline (-1)
assert.strictEqual(state.currentHistoryIndex, -1, 'Undo from 0 goes to baseline (-1)');
assert.strictEqual(state.currentScore, 63);

undoDesign(); // Should stay at Baseline (-1) without crashing
assert.strictEqual(state.currentHistoryIndex, -1, 'Undo from baseline stays at baseline');
console.log('  ✅ Undo navigates cleanly from any version down to baseline floor');

console.log('\n═══════════════════════════════════════════════════════════');
console.log('  ✅ All 7 Versioning & Iteration Tests Passed Successfully!');
console.log('═══════════════════════════════════════════════════════════\n');
