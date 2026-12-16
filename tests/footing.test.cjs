const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../assets/project');
const F = require('../assets/footing');

function close(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

test('The class No. 8 hook reproduces the amended C.12.5.2 basic length', () => {
  close(F.hookedDowel(8, 21).ld, (0.24 * 420 * 25.4) / Math.sqrt(21));
  close(F.hookedDowel(8, 21).bend, 6 * 25.4);
});

test('The class footing reproduces both service trials and restores equilibrium under factored biaxial loads', () => {
  const small = F.contact(2.1, 2.1, 850, 280, 175);
  close(Math.min(...small.linearCorners), -102.0408163265);
  close(Math.max(...small.linearCorners), 487.5283446712);
  assert.ok(small.fraction < 1);
  const service = F.contact(3.3, 3.3, 850, 280, 175);
  close(Math.min(...service.pressure), 2.0869855581);
  close(Math.max(...service.pressure), 154.0195341848);
  close(service.fraction, 1);
  const ultimate = F.contact(3.3, 3.3, 1300, 450, 300);
  close(Math.min(...ultimate.linearCorners), -5.8435595626);
  assert.ok(ultimate.fraction < 1);
  F.resultant(ultimate, -1.65, 1.65, -1.65, 1.65, 0).forEach((v, i) =>
    close(v, [1300, 300, 450][i]),
  );
});

test('Compression-only contact matches the analytic triangular pressure distribution', () => {
  const pressure = F.contact(3, 3, 900, 0, 675);
  close(pressure.fraction, 0.75);
  close(Math.max(...pressure.pressure), (2 * 900) / (3 * 2.25));
  assert.ok(F.contact(3, 3, 900, 0, 1350).error);
});

test('The square trial sizes for the governing full-contact service load', () => {
  const result = F.squareTrial(
    {
      cx: 0.5,
      cy: 0.5,
      h: 0.6,
      weight: 0,
      fill: 0,
      allowable: 198.4,
      net: false,
    },
    [{ type: 'service', p: 850, mx: 280, my: 175, fd: 1 }],
  );
  close(result, 3.22);
  close(F.contact(result, result, 850, 280, 175).fraction, 1);
  assert.ok(F.contact(result - 0.01, result - 0.01, 850, 280, 175).linearCorners[0] < 0);
});

test('A rectangular base uses the matching inertia for each moment and corner', () => {
  const b = 4,
    l = 3,
    p = 1200,
    mx = 120,
    my = 200;
  const state = F.contact(b, l, p, mx, my);
  const ix = (b * l ** 3) / 12,
    iy = (l * b ** 3) / 12;
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].forEach(([x, y], i) =>
    close(state.pressure[i], p / (b * l) + (mx * y * l) / (2 * ix) + (my * x * b) / (2 * iy)),
  );
});

test('Centered uniform pressure reproduces the footing cuts and the code minimum steel', () => {
  const data = {
    b: 3.3,
    l: 3.3,
    h: 0.62,
    cx: 0.5,
    cy: 0.5,
    fc: 21,
    cover: 75,
    aggregate: 19,
    barx: 8,
    bary: 8,
    spacingx: 150,
    spacingy: 150,
    weight: 24,
    fill: 8,
    overburden: 0,
    net: false,
    allowable: 250,
  };
  const result = F.analyze(data, [
    { label: 'Pu', type: 'strength', p: 1300, mx: 0, my: 0, fd: 1.2 },
    { label: 'Pu y Mux', type: 'strength', p: 1300, mx: 140, my: 0, fd: 1.2 },
  ]);
  const c = result.results[0],
    q = 1300 / 3.3 ** 2;
  close(c.cuts[0].moment, (q * 3.3 * 1.4 ** 2) / 2);
  close(c.cuts[0].shear[0], q * 3.3 * (1.4 - result.steel[0].d / 1000));
  close(c.punch.b0, 4 * (0.5 + c.punch.d));
  close(c.punch.shear, 1300 - q * (0.5 + c.punch.d) ** 2);
  close(result.steel[0].min, 0.0018 * 3300 * 620);
  close(c.punch.stress, c.punch.shear / (c.punch.d * c.punch.b0));
  const eccentric = result.results[1].punch;
  const { d, wx } = eccentric;
  const j = (2 / 3) * d * wx ** 3 + (wx * d ** 3) / 6;
  const residualMoment = 140 * (1 - (wx / 3.3) ** 4);
  close(eccentric.stress, c.punch.stress + (0.4 * residualMoment * wx) / (2 * j));
  close(c.bearingDetail.bearingFactor, 2);
  close(c.bearing, 0.65 * 0.85 * 21 * 0.25 * 2000);
  close(c.bearingDetail.interfaceSteel, 1250);
  for (const cut of c.cuts) {
    for (const strip of cut.strips) {
      close(strip.average, q);
      close(strip.force, q * strip.area);
      strip.pressures.forEach((value) => close(value, q));
    }
  }
});
