const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../assets/project.js');
require('../assets/reinforcement.js');
const S = require('../assets/section.js');
const splices = require('../assets/column-splice.js');

const p = P.santaMarta();
const geometry = P.geometry(p);
const node = geometry.nodes.find((item) => item.id === p.selectedColumn);
const steel = S.bars(p.section, P.BARS);
const detail = S.detailing(p, 'DES', steel);
const result = { project: p, regimes: { DES: { detail } } };
const section = splices.context(result, node, 'DES');
const input = {
  node: node.key,
  floor: 1,
  regime: 'DES',
  demand: 'tension',
  basis: section.basis,
  confirmed: true,
  compressionConfirmed: false,
  source: 'Detalle de prueba',
  start: 575,
  length: 1150,
  closedHoops: true,
  spacing: 100,
};
const run = (edit = {}, profile = section, project = p) =>
  splices.verify(project, profile, { ...input, ...edit });
const pass = (item, id) => item.checks.find((check) => check.id === id).pass;

test('Santa Marta DES class B length exceeds the model’s central half', () => {
  const verified = run();
  assert.equal(section.span, 2300);
  assert.deepEqual(verified.allowed, [575, 1725]);
  assert.ok(Math.abs(verified.lap - 1625.5051) < 0.01);
  assert.equal(section.spacingLimit, 100);
  assert.equal(verified.fits, false);
  assert.deepEqual(
    verified.checks.map((check) => check.pass),
    [false, true, true, true, true],
  );
  assert.equal(pass(run({ start: 574.99 }), 'location'), false);
  assert.equal(pass(run({ length: 1150.01 }), 'location'), false);
  assert.equal(pass(run({ spacing: 100.01 }), 'spacing'), false);
  assert.equal(pass(run({ closedHoops: false }), 'hoops'), false);
  assert.equal(pass(run({}, { ...section, hx: 350.01 }), 'hx'), false);
  assert.equal(pass(run({ start: null }), 'location'), null);
  assert.equal(pass(run({ spacing: null }), 'spacing'), null);
  assert.equal(pass(run({ closedHoops: null }), 'hoops'), null);
});

test('a taller DES column can fit the required length entirely in its central half', () => {
  const tall = { ...p, storyHeight: 4 };
  const tallDetail = S.detailing(tall, 'DES', steel);
  const profile = splices.context(
    { project: tall, regimes: { DES: { detail: tallDetail } } },
    node,
    'DES',
  );
  const verified = run({ basis: profile.basis, start: 875, length: 1700 }, profile, tall);
  assert.equal(verified.fits, true);
  assert.ok(verified.checks.every((check) => check.pass === true));
});

test('DMO compression uses C.12.16.1 and requires bar-level confirmation', () => {
  const edit = { regime: 'DMO', demand: 'compression', start: 0, length: 570 };
  assert.ok(Math.abs(run(edit).lap - 569.562) < 1e-9);
  assert.equal(pass(run(edit), 'length'), null);
  assert.equal(pass(run({ ...edit, compressionConfirmed: true }), 'length'), true);
  assert.deepEqual(run(edit).allowed, [0, 2300]);
  assert.equal(pass(run({ ...edit, start: -1 }), 'location'), false);
  assert.ok(Math.abs(run(edit, section, { ...p, fy: 500 }).lap - 783.1) < 1e-9);
  assert.equal(run(edit, { ...section, bar: 3 }, { ...p, fy: 280 }).lap, 300);
});

test('changes to design inputs require reconfirmation while unrelated records do not', () => {
  const nonStructural = { ...p, selectedFloor: 2, columnSplices: [input] };
  assert.equal(
    splices.context({ ...result, project: nonStructural }, node, 'DES').basis,
    section.basis,
  );
  for (const project of [
    { ...p, beamH: 0.55 },
    { ...p, section: { ...p.section, bar: 7 } },
    { ...p, dead: p.dead + 1 },
  ]) {
    const current = splices.context({ ...result, project }, node, 'DES');
    assert.ok(run({}, current, project).checks.every((check) => check.pass === null));
  }
  assert.ok(run({ confirmed: false }).checks.every((check) => check.pass === null));
});

test('project JSON preserves DMO and DES details independently and validates their scope', () => {
  const dmo = P.validateColumnSplice({
    ...input,
    regime: 'DMO',
    demand: 'compression',
    compressionConfirmed: true,
  });
  assert.equal(dmo.spacing, null);
  assert.equal(dmo.closedHoops, null);
  assert.equal(dmo.compressionConfirmed, true);
  const validated = P.validate(JSON.parse(JSON.stringify({ ...p, columnSplices: [input, dmo] })));
  assert.deepEqual(validated.columnSplices, [input, dmo]);
  assert.throws(() => P.validate({ ...p, columnSplices: [input, input] }), /repetido/);
  assert.throws(() => P.validateColumnSplice({ ...input, demand: 'compression' }), /Régimen/);
  assert.throws(() => P.validateColumnSplice({ ...input, length: -5 }), /Longitud/);
  const old = { ...p };
  delete old.columnSplices;
  assert.deepEqual(P.validate(old).columnSplices, []);
});
