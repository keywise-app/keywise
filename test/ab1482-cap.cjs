// End-to-end calculator inputs for both published statewide periods.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename,
);
const { calculateAB1482 } = require('../lib/compliance/ca/ab1482-calculator.ts');
const input = { zipCode: '92501', yearBuilt: 1995, propertyType: 'multifamily', ownerType: 'individual', currentRent: 2000, effectiveDate: '2026-12-15' };
const run = (changes = {}) => calculateAB1482({ ...input, ...changes });
const regions = [
  ['92501', 7.5, 8.1], // Riverside
  ['92401', 7.5, 8.1], // San Bernardino
  ['92101', 8.8, 8.2], // San Diego
  ['92866', 8, 8.7],   // Orange
  ['94401', 6.3, 8.8], // San Mateo
  ['93001', 7.7, 8.6], // Ventura, not Los Angeles area
];
for (const [zipCode, previous, current] of regions) {
  for (const effectiveDate of ['2025-08-01', '2026-07-31']) {
    assert.equal(run({ zipCode, effectiveDate }).applicableCap, previous);
  }
  for (const effectiveDate of ['2026-08-01', '2026-12-15', '2027-07-31']) {
    const result = run({ zipCode, effectiveDate });
    assert.equal(result.applicableCap, current);
    assert.equal(result.maxIncreaseDollars, current * 20);
    assert.equal(result.maxNewRent, 2000 + current * 20);
  }
}
for (const changes of [
  { effectiveDate: '2025-07-31' }, { effectiveDate: '2027-08-01' }, { effectiveDate: '2026-02-30' },
  { zipCode: '00000' }, { zipCode: '93501' }, { zipCode: '94102' }, { zipCode: '92701' },
  { yearBuilt: 2011 }, { currentRent: 0 },
]) {
  const result = run(changes);
  assert.ok(result.unavailableReason, JSON.stringify(changes));
  assert.equal(result.applicableCap, undefined, JSON.stringify(changes));
  assert.equal(result.maxNewRent, undefined, JSON.stringify(changes));
}
const prior = run({ currentRent: 2100, lastIncreaseDate: '2026-01-01', lastIncreaseAmount: 100 });
assert.equal(prior.doubleIncreaseWarning.remainingDollars, 62);
assert.equal(prior.maxIncreaseDollars, 62);
assert.equal(prior.maxNewRent, 2162);
assert.equal(run({ lastIncreaseDate: '2026-12-16', lastIncreaseAmount: 100 }).maxNewRent, undefined);
assert.equal(run({ currentRent: 1999.99 }).maxIncreaseDollars, 161.99);
console.log('AB 1482: official periods, postcode regions, safe unavailable states and cumulative amounts passed');
