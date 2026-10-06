const fs = require('fs');
const vm = require('vm');

const ctx = {
  console,
  Math,
  Object,
  Array,
  RegExp,
  Set,
  String,
  parseInt,
  parseFloat,
  isNaN
};
ctx.window = ctx;
vm.createContext(ctx);

const sc = fs.readFileSync('js/site-configs.js', 'utf8');
vm.runInContext(sc, ctx);
ctx.window.SITE_CONFIGS = ctx.SITE_CONFIGS;

const cm = fs.readFileSync('js/cost-module.js', 'utf8');
vm.runInContext(cm, ctx);

console.log('Testing calculate with "add two benches":');
const estBenches = ctx.window.COST_MODULE.calculate('add two benches', 'inspiration-courtyard');
console.log('Total for 2 benches:', estBenches.formattedTotal, 'Items:', estBenches.items.length);
estBenches.items.forEach(i => console.log(' -', i.name, i.qty, i.unit, '$' + i.total));

console.log('\nTesting calculate with benchmark prompt: "add shaded seating and rain gardens"');
const estBench = ctx.window.COST_MODULE.calculate('add shaded seating and rain gardens', 'inspiration-courtyard');
console.log('Total for benchmark:', estBench.formattedTotal, 'Items:', estBench.items.length);

console.log('\nTesting calculate with explicit paving: "replace paving with permeable pavers"');
const estPaving = ctx.window.COST_MODULE.calculate('replace paving with permeable pavers', 'inspiration-courtyard');
console.log('Total for paving:', estPaving.formattedTotal, 'Items:', estPaving.items.length);
estPaving.items.forEach(i => console.log(' -', i.name, i.qty, i.unit, '$' + i.total));

console.log('\nTesting calculate with empty prompt (baseline full site takeoff):');
const estBaseline = ctx.window.COST_MODULE.calculate('', 'inspiration-courtyard');
console.log('Total for baseline full takeoff:', estBaseline.formattedTotal, 'Items:', estBaseline.items.length);
estBaseline.items.forEach(i => console.log(' -', i.name, i.qty, i.unit, '$' + i.total));
