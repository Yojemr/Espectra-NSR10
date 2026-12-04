const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../assets/project.js');
const Joint = require('../assets/joint-dmo.js');

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const p = P.santaMarta();
p.fc = 25;
p.section.h = 500;
p.section.legsY = 2;
const input = {
  node: '1:1',
  floor: 1,
  confirmsDetail: true,
  spacing: 100,
  depth: 500,
  axes: { x: { vu: 100, d: 350 }, y: { vu: 180, d: 420 } },
  source: 'Test transfer actions',
};

test('DMO minimum is mandatory in both directions, with depth governed by the highest connection', () => {
  const result = Joint.check(p, input);
  assert.equal(result.connectionDepth, 500);
  assert.equal(result.depthPass, true);
  assert.equal(Joint.check(p, { ...input, depth: 499 }).depthPass, false);
  near(result.tieSpacingLimit, 16 * 19.1);
  assert.equal(result.tieSpacingPass, true);
  const [x, y] = result.directions;
  assert.equal(x.av, 213);
  assert.equal(y.av, 142);
  near(x.areaMin, (0.35 * 500 * 100) / 420);
  near(y.areaMin, (0.35 * 400 * 100) / 420);
  const thin = { ...p, fc: 64, section: { ...p.section, legsX: 2 } };
  const spaced = Joint.check(thin, { ...input, spacing: 300 });
  near(spaced.directions[0].areaMin, (0.062 * 8 * 500 * 300) / 420);
  assert.equal(spaced.directions[0].areaPass, false);
});

test('DMO shear check uses actual transverse widths, zero concrete credit and reduced spacing for high shear', () => {
  const [x, y] = Joint.check(p, input).directions;
  near(x.strength, (0.6 * (213 * 420 * 350)) / 100000);
  near(y.strength, (0.6 * (142 * 420 * 420)) / 100000);
  near(x.ratio, 100 / x.strength);
  near(y.ratio, 180 / y.strength);
  near(x.spacingLimit, 87.5);
  near(y.spacingLimit, 105);
  assert.equal(x.spacingPass, false);
  assert.equal(y.spacingPass, true);
  const capped = Joint.check(p, { ...input, spacing: 40 }).directions[0];
  near(capped.strength, (0.6 * (0.66 * 5 * 500 * 350)) / 1000);
  assert.equal(Joint.check(p, { ...input, source: '' }).directions[0].ratio, null);
  assert.equal(
    Joint.check(p, { ...input, axes: { ...input.axes, x: { vu: 0, d: 400 } } }).directions[0]
      .validDepth,
    false,
  );
  assert.ok(
    Joint.check(p, { ...input, confirmsDetail: false }).directions.every(
      (d) => d.areaPass === null && d.ratio === null,
    ),
  );
});

test('DMO records round-trip with independent floor and node keys and preserve old projects', () => {
  const copy = P.validate(
    JSON.parse(JSON.stringify({ ...p, jointDMO: [input, { ...input, floor: 2 }] })),
  );
  assert.deepEqual(copy.jointDMO, [input, { ...input, floor: 2 }]);
  assert.deepEqual(copy.jointDES, []);
  assert.throws(() => P.validate({ ...p, jointDMO: [input, input] }), /repetido/);
  assert.throws(() => P.validateJointDMO({ ...input, source: '' }), /fuente/);
  const legacy = structuredClone(p);
  delete legacy.jointDMO;
  assert.deepEqual(P.validate(legacy).jointDMO, []);
});
