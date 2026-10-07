const KM = require('../js/keyword-match.js');
const assert = require('assert');

// Test 1: Word boundary checks
assert.strictEqual(KM.buildRegex('AI').test('add shaded seating and rain gardens'), false, 'AI must not match rain');
assert.strictEqual(KM.buildRegex('AI').test('the plain was dry'), false, 'AI must not match plain');
assert.strictEqual(KM.buildRegex('AI').test('maintain the drainage'), false, 'AI must not match maintain/drainage');
assert.strictEqual(KM.buildRegex('AI').test('an AI monitoring system'), true, 'AI must match standalone AI');
assert.strictEqual(KM.buildRegex('AI').test('integrated A.I. technology'), true, 'AI must match A.I.');

// Test 2: 'rain' boundary checks
assert.strictEqual(KM.buildRegex('rain').test('drain the ditch'), false, 'rain must not match drain');
assert.strictEqual(KM.buildRegex('rain').test('it will rain tomorrow'), true, 'rain must match rain');
assert.strictEqual(KM.buildRegex('rain').test('rain gardens in the plaza'), true, 'rain must match rain in rain gardens');

// Test 3: 'art' boundary checks
assert.strictEqual(KM.buildRegex('art').test('planting native plants'), false, 'art must not match plant');
assert.strictEqual(KM.buildRegex('art').test('public art sculpture'), true, 'art must match public art');

// Test 4: 'shade' inflections
assert.strictEqual(KM.buildRegex('shade').test('add shaded seating'), true, 'shade must match shaded');
assert.strictEqual(KM.buildRegex('shade').test('shading the walkway'), true, 'shade must match shading');
assert.strictEqual(KM.buildRegex('shade').test('deep shade trees'), true, 'shade must match shade');

// Test 5: Benchmark prompt evaluation
const prompt = 'add shaded seating and rain gardens';
const matchesSec3 = KM.findMatches(prompt, ['rain garden', 'rain', 'permeable paver']);
const matchesSec6 = KM.findMatches(prompt, ['seating', 'shade', 'bench']);
const matchesSec10 = KM.findMatches(prompt, ['AI', 'IoT', 'sensor']);

console.log('Sec 3 matches:', matchesSec3);
console.log('Sec 6 matches:', matchesSec6);
console.log('Sec 10 matches:', matchesSec10);

assert(matchesSec3.includes('rain garden'), 'Sec 3 must match rain garden');
assert(matchesSec6.includes('seating'), 'Sec 6 must match seating');
assert(matchesSec6.includes('shade'), 'Sec 6 must match shade');
assert.strictEqual(matchesSec10.length, 0, 'Sec 10 must have ZERO matches (no false AI hit!)');

// Test 6: Courtyard keyword full-word stems
assert.strictEqual(KM.buildRegex('meditation').test('a quiet meditation nook'), true, 'meditation must match');
assert.strictEqual(KM.buildRegex('walkway').test('paved walkways connecting plazas'), true, 'walkway must match walkways');
assert.strictEqual(KM.buildRegex('socializing').test('space for socializing'), true, 'socializing must match');
assert.strictEqual(KM.buildRegex('drip irrigation').test('install drip irrigation'), true, 'drip irrigation must match');
assert.strictEqual(KM.buildRegex('water storage').test('cistern for water storage'), true, 'water storage must match');
assert.strictEqual(KM.buildRegex('water recycling').test('greywater and water recycling'), true, 'water recycling must match');
assert.strictEqual(KM.buildRegex('sustainable').test('sustainable materials and pavers'), true, 'sustainable must match');
assert.strictEqual(KM.buildRegex('smart irrigation').test('smart irrigation controllers'), true, 'smart irrigation must match');

console.log('\n✅ All Word Boundary and Acronym Tests Passed!\n');

