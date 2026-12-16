const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../assets/project');
const { analyze, theoreticalDiameter } = require('../assets/belled-pier');

const n7 = {
  load: 3496,
  adjustment: 0,
  pressure: 200,
  factor: 1.25,
  shaft: 4.8,
  wall: null,
  tip: 5.3,
  length: null,
  rim: 0.3,
  angle: 60,
  lower: 0,
  fc: 21,
  ductility: 'DMO',
  dead: null,
  live: null,
  seismic: null,
  bar: 6,
};

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
}

test('The N7 teaching example reproduces the bell height and the independent pressure check', () => {
  const result = analyze(n7);
  close(result.minimumTip, 5.274494, 0.00001);
  close(result.workingPressure, 158.467021, 0.05);
  close(result.height, 0.7330127);
  close(result.teachingHeight, 0.073568, 0.001);
  close((result.minimumTip ** 2 * Math.PI * n7.pressure) / 4, n7.load * n7.factor);
  close(theoreticalDiameter(1543, 1600), 1.108117, 0.0001);
  assert.equal(result.totalVolume, null);
  assert.equal(result.reinforcedLength, null);
  assert.ok(result.limits.every((check) => check.demand === null));
});

test('A hollow shaft changes volume, gross concrete area and the four axial limits', () => {
  const data = {
    ...n7,
    shaft: 1,
    wall: 0.1,
    tip: 1.2,
    length: 10,
    ductility: 'DMI',
    bar: 5,
    dead: 800,
    live: 200,
    seismic: 300,
  };
  const result = analyze(data);
  close(result.shaftArea, 0.09 * Math.PI);
  close(result.totalVolume - result.bellVolume, 0.9 * Math.PI);
  close(result.rho, 0.0025);
  close(result.reinforcedLength, 4);
  assert.equal(result.tieBar, 3);
  assert.deepEqual(
    result.limits.map(({ demand }) => demand),
    [1000, 1280, 1210, 1460],
  );
  close(result.limits[0].capacity, 0.25 * 21000 * 0.09 * Math.PI);
  assert.throws(() => analyze({ ...data, wall: 0.5 }), /dimensiones/);
  assert.throws(() => analyze({ ...data, tip: 0.9 }), /dimensiones/);
});
