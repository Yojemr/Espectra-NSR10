const test = require('node:test');
const assert = require('node:assert/strict');
const Beam = require('../assets/beam-flexure.js');
const P = require('../assets/project.js');

const near = (a, b) =>
  assert.ok(Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const input = {
  cover: 40,
  tie: 3,
  top: { count: 2, bar: 4 },
  bottom: { count: 4, bar: 8 },
};

test('Beam flexure agrees with the closed-form rectangular section with elastic compression steel', () => {
  const p = { ...P.santaMarta(), beamB: 0.4, beamH: 0.5, fc: 28, fy: 420, es: 200000 };
  const { positive } = Beam.verify(p, input);
  const d = 500 - 40 - 9.5 - 25.4 / 2;
  const dc = 40 + 9.5 + 12.7 / 2;
  const as = 4 * 510,
    asc = 2 * 129,
    fcBlock = 0.85 * 28;
  const a2 = fcBlock * 400 * 0.85;
  const a1 = asc * (600 - fcBlock) - as * 420;
  const a0 = -asc * 600 * dc;
  const c = (-a1 + Math.sqrt(a1 ** 2 - 4 * a2 * a0)) / (2 * a2);
  const a = 0.85 * c;
  const fs = 600 * (1 - dc / c);
  assert.ok(a > dc + 12.7 / 2 && fs > 0 && fs < 420);
  const mn = (as * 420 * d - (fcBlock * 400 * a ** 2) / 2 - asc * (fs - fcBlock) * dc) / 1e6;
  near(positive.d, d);
  near(positive.c, c);
  near(positive.mn, mn);
  near(positive.design, 0.9 * mn);
  near(positive.asMin, (1.4 * 400 * d) / 420);
  near(positive.axialResidual, 0);
});

test('Reversing beam layers exchanges both capacities and invalid placement is rejected', () => {
  const p = { ...P.santaMarta(), beamB: 0.34 };
  const a = Beam.verify(p, input);
  const b = Beam.verify(p, { ...input, top: input.bottom, bottom: input.top });
  assert.ok(a.positive.mn > a.negative.mn);
  near(a.positive.mn, b.negative.mn);
  near(a.negative.mn, b.positive.mn);
  near(a.positive.epsT, b.negative.epsT);
  near(a.negative.axialResidual, 0);
  const congested = Beam.verify(p, { ...input, bottom: { count: 6, bar: 8 } });
  assert.ok(congested.section.bottom.clear < congested.section.bottom.clearMin);
  assert.throws(() => Beam.verify(p, { ...input, bottom: { count: 8, bar: 11 } }), /superponen/);
});

test('Joint face moments include the concrete flange and developed slab bars in their respective senses', () => {
  const p = { ...P.santaMarta(), beamB: 0.4, fc: 28 };
  const web = Beam.faceCapacity(p, { ...input, slab: null });
  const flange = { width: 1000, thickness: 120, count: 0 };
  const unreinforcedFlange = Beam.faceCapacity(p, { ...input, slab: flange });
  const reinforcedFlange = Beam.faceCapacity(p, {
    ...input,
    slab: { ...flange, count: 4, bar: 4, depth: 25 },
  });
  const as = 2040,
    asc = 258,
    d = 437.8,
    dc = 55.85,
    q = 0.85 * 28;
  function flangeMoment(fy) {
    const k = q * 1000 * 0.85;
    const t = as * fy - asc * 600;
    const c = (t + Math.sqrt(t ** 2 + 4 * k * asc * 600 * dc)) / (2 * k);
    const a = 0.85 * c;
    const fsc = 600 * (1 - dc / c);
    assert.ok(a < dc - 6.35 && a < 120 && Math.abs(fsc) < fy);
    return (as * fy * d - (q * 1000 * a ** 2) / 2 - asc * fsc * dc) / 1e6;
  }
  near(unreinforcedFlange.positive.mn, flangeMoment(420));
  near(unreinforcedFlange.positive.mpr, flangeMoment(525));
  near(unreinforcedFlange.negative.mn, web.negative.mn);
  const t = 420 * (258 + 4 * 129) - 2040 * 600;
  const k = q * 400 * 0.85;
  const c = (t + Math.sqrt(t ** 2 + 4 * k * 2040 * 600 * 62.2)) / (2 * k);
  const a = 0.85 * c;
  assert.ok(a < 62.2 - 12.7);
  near(
    reinforcedFlange.negative.mn,
    (420 * (258 * 444.15 + 4 * 129 * 475) -
      (q * 400 * a ** 2) / 2 -
      2040 * 600 * (1 - 62.2 / c) * 62.2) /
      1e6,
  );
  near(web.positive.mpr, Beam.verify({ ...p, fy: 525 }, input).positive.mn);
  assert.throws(
    () => Beam.faceCapacity(p, { ...input, slab: { ...flange, width: 350 } }),
    /ancho del alma/,
  );
});

test('Nominal joint capacity remains available when the model cannot reach probable stress', () => {
  const p = { ...P.santaMarta(), beamB: 0.4 };
  const { negative } = Beam.faceCapacity(p, {
    ...input,
    top: { count: 6, bar: 11 },
    bottom: { count: 2, bar: 4 },
    slab: null,
  });
  assert.ok(negative.mn > 0);
  assert.equal(negative.mpr, null);
});
