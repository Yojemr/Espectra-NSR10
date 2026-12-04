const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../assets/project.js');
require('../assets/beam-flexure.js');
const S = require('../assets/section.js');
const joint = require('../assets/joint-des.js');

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
const p = P.santaMarta();
p.fc = 25;
p.beamB = 0.375;
p.section.h = 500;
const layout = P.geometry(p);
function model(key, scope = p) {
  const selectedColumn = layout.nodes.find((node) => node.key === key).id;
  return joint.geometry({ ...scope, selectedColumn }, layout);
}

test('Centered rectangular DES joints classify covered faces and use the effective area in each plane', () => {
  const interior = model('1:1');
  assert.equal(interior.covered, 4);
  assert.equal(interior.coefficient, 1.7);
  near(interior.axes.x.area, 200000);
  near(interior.axes.y.area, 200000);
  near(interior.axes.x.design, 1445);
  assert.equal(model('1:0').coefficient, 1.2);
  assert.equal(model('0:0').coefficient, 1);
  const oppositeOnly = model('1:1', { ...p, beamB: 0.3 });
  assert.equal(oppositeOnly.covered, 2);
  assert.equal(oppositeOnly.coefficient, 1.2);
  const narrow = model('1:1', { ...p, beamB: 0.3, section: { ...p.section, b: 250, h: 1000 } });
  near(narrow.axes.x.width, 550);
  near(narrow.axes.x.area, 137500);
  near(narrow.axes.y.area, 250000);
});

test('Both horizontal equilibria use developed steel by face and opposite moment sign', () => {
  const record = {
    beam: '0:1|1:1',
    node: '1:1',
    floor: 1,
    cover: 40,
    tie: 3,
    top: { count: 2, bar: 4 },
    bottom: { count: 4, bar: 6 },
    slab: { width: 850, thickness: 120, count: 4, bar: 4, depth: 25 },
    source: 'Test section',
  };
  const scope = { ...p, beamFaces: [record, { ...record, beam: '1:1|2:1', slab: null }] };
  const geometry = model('1:1', scope);
  const detail = S.detailing(scope, 'DES', S.bars(scope.section, P.BARS));
  const input = {
    node: '1:1',
    floor: 1,
    confirmsGeometry: true,
    confirmsHoops: true,
    spacing: 120,
    shear: { x: [200, -20], y: [0, 0] },
    source: 'Test mechanism',
  };
  const result = joint.check(geometry, detail, input);
  const [a, b] = result.axes.x.cases;
  near(a.beamForce, 1002.75);
  near(a.demand, 802.75);
  near(a.ratio, 802.75 / 1445);
  near(b.beamForce, 731.85);
  near(b.demand, 751.85);
  assert.ok(result.axes.y.cases.every((v) => v.demand === null));
  assert.equal(
    joint.check(geometry, detail, { ...input, source: '' }).axes.x.cases[0].demand,
    null,
  );
  assert.equal(
    joint.check(geometry, detail, { ...input, confirmsGeometry: false }).axes.x.cases[0].demand,
    null,
  );
  const saved = P.validate({ ...scope, jointDES: [input] }).jointDES;
  assert.deepEqual(saved, [input]);
  assert.throws(() => P.validate({ ...scope, jointDES: [input, input] }), /repetido/);
  assert.throws(() => P.validateJointDES({ ...input, source: '' }), /fuente/);
});

test('Joint hoops use full or half of both independent confinement area equations', () => {
  const detail = S.detailing(p, 'DES', S.bars(p.section, P.BARS));
  const input = {
    confirmsGeometry: true,
    confirmsHoops: true,
    spacing: 120,
    shear: { x: [null, null], y: [null, null] },
    source: '',
  };
  const full = joint.check(model('1:1'), detail, input);
  const partial = joint.check(model('1:0'), detail, input);
  assert.ok(full.full);
  assert.equal(full.limits[0].limit, 150);
  assert.equal(full.limits[0].pass, true);
  assert.equal(partial.limits[0].limit, 100);
  assert.equal(partial.limits[0].pass, false);
  const ag = 400 * 500;
  const ach = 320 * 420;
  const required = (bc) => (120 * bc * 25 * Math.max(0.3 * (ag / ach - 1), 0.09)) / 420;
  near(partial.limits[2].limit, required(420));
  near(partial.limits[3].limit, required(320));
  near(full.limits[2].limit, required(420) / 2);
  near(full.limits[3].limit, required(320) / 2);
  assert.equal(full.limits[2].provided, 213);
  assert.ok(
    joint
      .check(model('1:1'), detail, { ...input, spacing: null })
      .limits.every((entry) => entry.pass === null),
  );
});
