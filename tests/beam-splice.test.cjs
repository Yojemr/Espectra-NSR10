const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../assets/project.js');
require('../assets/reinforcement.js');
require('../assets/beam-shear.js');
const splice = require('../assets/beam-splice.js');

const p = { ...P.santaMarta(), fc: 25, beamH: 0.5 };
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const edge = { id: '0:1|1:1', length: 7, a: { y: 7.5 }, b: { y: 7.5 } };
const section = splice.context(p, edge, { bars: { top: 4, bottom: 8 }, basis: 'armado' });
const input = {
  beam: edge.id,
  node: '1:1',
  floor: 1,
  basis: section.basis,
  confirmed: true,
  source: 'Detalle de comprobación',
  regime: 'DES',
  layer: 'top',
  start: 1000,
  length: 1000,
  pour: 300,
  awayFromYield: true,
  closedHoops: true,
  effectiveDepth: 360,
  hoopSpacing: 90,
};
const check = (change) => splice.verify(p, section, { ...input, ...change });

test('Class B lap length uses the C.12.2.2 other-cases factors and the 300 mm code minimum', () => {
  close(section.span, 6600);
  const regular = check({});
  close(regular.checks[0].required, (1.3 * 420 * 12.7) / (1.4 * 5));
  close(check({ pour: 300.1 }).checks[0].required, regular.checks[0].required * 1.3);
  close(check({ layer: 'bottom' }).checks[0].required, (1.3 * 420 * 25.4) / (1.1 * 5));
  const small = splice.verify({ ...p, fc: 80, fy: 280 }, { ...section, bars: { top: 3 } }, input);
  close(small.checks[0].required, 300);
  assert.equal(check({ pour: null }).checks[0].pass, null);
});

test('DES requires the whole lap outside both 2h zones, closed hoops and allowed spacing', () => {
  assert.ok(check({}).checks.every((entry) => entry.pass));
  assert.equal(check({ start: 999.9 }).checks[1].pass, false);
  assert.equal(check({ start: 4800, length: 801 }).checks[1].pass, false);
  assert.equal(check({ awayFromYield: false }).checks[2].pass, false);
  assert.equal(check({ closedHoops: null }).checks[3].pass, null);
  assert.equal(check({ hoopSpacing: 91 }).checks[4].pass, false);
  assert.throws(() => check({ effectiveDepth: 500 }), /altura/);
  const short = splice.verify(p, { ...section, span: 1900 }, input);
  assert.ok(short.noRoom);
  assert.equal(short.checks[1].pass, false);
});

test('DMO bars may lap within the 2h band and stay outside both nodes; JSON separates the regimes', () => {
  const dmo = { ...input, regime: 'DMO', start: 100 };
  const result = splice.verify(p, section, dmo);
  assert.equal(result.checks.length, 2);
  assert.equal(result.checks[1].pass, true);
  assert.equal(check({ regime: 'DMO', start: -1 }).checks[1].pass, false);
  assert.ok(check({ confirmed: false }).checks.every((entry) => entry.pass === null));
  const record = P.validateBeamSplice(dmo);
  assert.equal(Object.hasOwn(record, 'closedHoops'), false);
  const imported = P.validate(JSON.parse(JSON.stringify({ ...p, beamSplices: [record, input] })));
  assert.deepEqual(imported.beamSplices, [record, P.validateBeamSplice(input)]);
  assert.throws(() => P.validate({ ...p, beamSplices: [input, input] }), /repetido/);
});
