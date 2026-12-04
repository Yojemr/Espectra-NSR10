const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../assets/project.js');
require('../assets/beam-flexure.js');
const Anchorage = require('../assets/beam-anchorage.js');

const p = P.santaMarta();
p.fc = 25;
p.section.h = 500;
const record = {
  beam: '0:1|1:1',
  node: '1:1',
  floor: 1,
  source: 'Armado de comprobación',
  cover: 40,
  tie: 3,
  top: { count: 2, bar: 4 },
  bottom: { count: 2, bar: 9 },
  slab: null,
};
p.beamFaces = [record];
const beam = P.geometry(p).beams.find((edge) => edge.id === record.beam);
const context = Anchorage.context(p, beam, record.node);
const verify = (top, bottom = { type: '' }, confirmed = true) =>
  Anchorage.verify(p, context, { top, bottom, confirmed });
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);

test('DES hook checks development, bend, straight extension and explicit placement', () => {
  const hook = { type: 'hook', length: 200, placement: true, bend: 80, tail: 155 };
  const result = verify(hook, { ...hook, length: 350, placement: false, bend: 230, tail: 350 });
  const top = result.top.checks;
  const bottom = result.bottom.checks;
  near(top[0].required, (420 * 12.7) / 27);
  near(top[1].required, 6 * 12.7);
  near(top[2].required, 12 * 12.7);
  assert.ok(top.slice(0, 4).every((entry) => entry.pass));
  assert.equal(top[4].pass, null);
  near(bottom[1].required, 8 * 28.7);
  assert.equal(bottom[0].pass, false);
  assert.equal(bottom[3].pass, false);
  assert.match(verify({ ...hook, length: 361 }).top.error, /tangente/);
  assert.ok(
    verify(hook, { type: 'through' }, false).top.checks.every((entry) => entry.pass === null),
  );
});

test('Compression development counts only the available straight portion and preserves the original tension checks', () => {
  const hook = {
    type: 'hook',
    length: 320,
    bend: 80,
    tail: 155,
    placement: true,
    compression: 260,
  };
  const compression = verify(hook).top.checks.find((entry) => entry.id === 'compression');
  near(compression.required, (0.24 * 420 * 12.7) / 5);
  assert.equal(compression.pass, true);
  assert.match(verify({ ...hook, compression: 270 }).top.error, /antes del doblez/);
  const straight = {
    type: 'straight',
    length: 600,
    inside: 320,
    pour: 300,
    placement: true,
    compression: 235,
  };
  assert.equal(verify(straight).top.checks.find((entry) => entry.id === 'compression').pass, false);
  assert.match(verify({ ...straight, compression: 601 }).top.error, /disponible/);
  const min = Anchorage.verify({ ...p, fy: 280, fc: 80 }, context, {
    confirmed: true,
    top: straight,
    bottom: { type: '' },
  });
  near(min.top.checks.find((entry) => entry.id === 'compression').required, 200);
});

test('Straight bars increase only the required segment outside the confined core', () => {
  const straight = { type: 'straight', length: 700, inside: 320, pour: 300, placement: true };
  const base = (420 * 12.7) / 27;
  near(verify(straight).top.checks[0].required, 320 + 1.6 * (2.5 * base - 320));
  const upper = verify({ ...straight, pour: 300.1 }).top.checks[0];
  near(upper.required, 320 + 1.6 * (3.25 * base - 320));
  assert.equal(upper.pass, false);
  assert.match(verify({ ...straight, inside: 321 }).top.error, /núcleo/);
  assert.match(verify({ ...straight, length: 200 }).top.error, /disponible/);
  assert.equal(verify({ ...straight, pour: null }).top.checks[0].pass, null);
});

test('Through bars use the column dimension along the beam and follow the saved face and floor', () => {
  const result = verify({ type: 'through' }, { type: 'through' });
  near(result.top.checks[0].provided, 400);
  near(result.top.checks[0].required, 20 * 12.7);
  near(result.bottom.checks[0].required, 20 * 28.7);
  assert.equal(result.bottom.checks[0].pass, false);
  assert.equal(Anchorage.context({ ...p, selectedFloor: 2 }, beam, record.node), null);
  assert.equal(Anchorage.context(p, beam, '0:1'), null);
  const revised = Anchorage.context({ ...p, section: { ...p.section, b: 420 } }, beam, record.node);
  assert.notEqual(context.basis, revised.basis);
  const data = {
    beam: beam.id,
    floor: 1,
    node: record.node,
    basis: context.basis,
    confirmed: true,
    source: 'Detalle de comprobación',
    top: { type: 'through' },
    bottom: { type: '' },
  };
  assert.deepEqual(P.validate({ ...p, beamAnchorages: [data] }).beamAnchorages, [data]);
  assert.throws(() => P.validate({ ...p, beamAnchorages: [data, data] }), /repetido/);
  const older = structuredClone(p);
  delete older.beamAnchorages;
  assert.deepEqual(P.validate(older).beamAnchorages, []);
});
