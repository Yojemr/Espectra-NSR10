const assert = require('node:assert/strict');
const test = require('node:test');
const shear = require('../assets/beam-shear.js');

const edge = { a: { y: 0 }, b: { y: 0 }, length: 6 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9);

test('shear starts at column faces and merges overlapping confinement regions', () => {
  const column = { b: 400, h: 600 };
  const x = shear.zones(edge, column, 500, true);
  assert.deepEqual(
    x.map(({ a, b, end }) => [a, b, end]),
    [
      [0.2, 1.2, true],
      [1.2, 4.8, false],
      [4.8, 5.8, true],
    ],
  );
  const y = { ...edge, b: { y: 1 }, length: 2 };
  assert.deepEqual(
    shear.zones(y, column, 500, true).map(({ a, b, end }) => [a, b, end]),
    [[0.3, 1.7, true]],
  );
  assert.throws(() => shear.zones(y, { b: 400, h: 2100 }, 500, false), /luz libre/);
});

test('mechanism clips distributed load at the faces and considers both moment directions', () => {
  const region = [{ a: 1, b: 5, end: true }];
  const gravity = {
    id: 'G',
    response: { at: (x) => ({ v: 24 - 2 * x - x ** 2 }) },
  };
  const lateral = {
    id: 'E',
    fd: 1,
    fl: 0,
    pattern: 0,
    loadPoints: [
      { x: 0, dead: 2, live: 0 },
      { x: 6, dead: 14, live: 0 },
    ],
    response: { at: (x) => ({ v: 29 - 2 * x - x ** 2 }) },
    elastic: { at: () => ({ v: 15 }) },
  };
  const nominal = [40, 60, 20, 80];
  const [dmo] = shear.demands([gravity, lateral], region, 'DMO', 3, nominal, null);
  near(dmo.mn, 120 / 4 + (4 * 4) / 2 + (8 * 4) / 3);
  near(dmo.twiceE, 31);
  near(dmo.design, 31);
  assert.deepEqual(dmo.analysis, { value: 26, v: 26, x: 1, id: 'E' });
  const [des] = shear.demands(
    [gravity, lateral],
    region,
    'DES',
    3,
    nominal,
    nominal.map((m) => 1.25 * m),
  );
  near(des.design, des.mpr);
  near(des.mpr - des.mn, (0.25 * 120) / 4);
  const [gravityOnly] = shear.demands([gravity], region, 'gravity', 1, null, null);
  near(gravityOnly.design, 21);
});

test('shear strength converts N to kN and applies DES confinement and conditional phi', () => {
  const section = { b: 300, tieArea: 71, hoop: { dt: 9.5 } };
  const input = { regime: 'DMO', d: 450, fyt: 420, spacing: 100, db: 12.7 };
  const check = shear.resistance({ fc: 25 }, section, { end: true, mn: 500, design: 100 }, input);
  near(check.vc, (0.17 * 5 * 300 * 450) / 1000);
  near(check.vs, (142 * 420 * 450) / 100 / 1000);
  near(check.minAv, (0.35 * 300 * 100) / 420);
  near(check.design, 0.6 * (check.vc + check.vs));
  near(check.spacingLimit, 8 * 12.7);
  assert.ok(check.strengthOk && check.minimumOk && check.spacingOk);
  const des = shear.resistance(
    { fc: 25 },
    section,
    { end: true, mn: 100, design: 250 },
    { ...input, regime: 'DES' },
  );
  assert.equal(des.vc, 0);
  assert.equal(des.phi, 0.75);
  near(des.spacingLimit, 6 * 12.7);
  assert.equal(des.spacingOk, false);
  assert.equal(des.strengthOk, false);
});
