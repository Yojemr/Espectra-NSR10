const test = require('node:test');
const assert = require('node:assert/strict');
require('../data/municipios.js');
const N = require('../assets/engine.js');
const P = require('../assets/project.js');
const F = require('../assets/frame.js');
const S = require('../assets/section.js');
const B = require('../assets/building.js');
const I = require('../assets/irregularities.js');
const M = require('../assets/modal.js');
const D = require('../assets/diaphragm.js');
const R = require('../assets/spectral-response.js');
const Checks = require('../assets/spectral-checks.js');
const near = (a, b, t = 1e-7) =>
  assert.ok(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const original = P.santaMarta();
const geometry = P.geometry(original);
const baseline = B.analyze(original);

test('Modal P–Δ changes the periods and center-of-mass drift without changing the mass model', () => {
  const frame = F.build(original, geometry);
  const spectrum = N.parameters(original.site);
  const { ta, cu } = B.periodLimit(original, spectrum);
  const cap = ta * cu;
  const tangent = frame.modalTangent();
  assert.ok(tangent);
  const flexibleProperties = D.example(original);
  const rigid = M.analyze(frame, geometry, spectrum, cap, true, tangent);
  const flex = D.analyze(
    original,
    geometry,
    frame,
    spectrum,
    cap,
    flexibleProperties,
    true,
    false,
    true,
    7,
  );
  const elastic = D.analyze(original, geometry, frame, spectrum, cap, flexibleProperties, true);
  near(rigid.mass, frame.totalWeight / N.G);
  near(flex.mass, elastic.mass);
  near(rigid.modes[0].period, 5.171844123153652);
  near(flex.modes[0].period, 5.172049169159732);
  const second = R.spatial(original, geometry, frame, flex, 7, true);
  const first = R.spatial(original, geometry, frame, elastic, 7, true);
  assert.ok(second.sufficient);
  near(first.reference, second.reference);
  const review = Checks.driftReview(second, baseline.storeys, baseline.configuration, true);
  near(review.floors[2].details.y.drift, 0.046349012661323484);
  assert.ok(second.results.y.floors[2].centerDrift > first.results.y.floors[2].centerDrift);
});

test('The modal tangent rejects loss of positive definiteness for both diaphragm models', () => {
  const project = { ...original, columnFactor: 0.1 };
  const frame = F.build(project, geometry);
  const spectrum = N.parameters(project.site);
  const { ta, cu } = B.periodLimit(project, spectrum);
  assert.equal(frame.modalTangent(), null);
  assert.deepEqual(
    D.analyze(
      project,
      geometry,
      frame,
      spectrum,
      ta * cu,
      D.example(project),
      true,
      false,
      true,
      7,
    ),
    { nonPositive: true },
  );
});

test('A.6 separates the first-order drift limit, cracking option and stability limits', () => {
  const criteria = { criteria: [{ code: '1aP', state: 'clear', review: true }] };
  const motion = {
    floors: [{ centerDrift: 0.012 }, { centerDrift: 0.01 }, { centerDrift: 0.01 }],
    factors: { 80: 1, 90: 1.1 },
  };
  const response = { sufficient: true, results: { x: motion, y: motion } };
  const loads = [
    { vertical: 500, shear: 100 },
    { vertical: 2000, shear: 100 },
    { vertical: 3200, shear: 100 },
  ];
  const staticResults = { x: loads, y: loads };
  const normal = Checks.driftReview(response, staticResults, criteria, false);
  assert.equal(normal.threshold, 80);
  assert.deepEqual(
    normal.floors.map(({ status }) => status),
    ['over', 'pdelta', 'unstable'],
  );
  const cracked = Checks.driftReview(response, staticResults, criteria, false, 0.7);
  assert.deepEqual(
    cracked.floors.map(({ status }) => status),
    ['within', 'pdelta', 'unstable'],
  );
  near(cracked.floors[1].q, 0.2);
  const torsional = { criteria: [{ code: '1aP', state: 'detected', review: true }] };
  const special = Checks.driftReview(response, staticResults, torsional, false);
  assert.equal(special.threshold, 90);
  assert.equal(special.floors[0].status, 'torsion');
  assert.equal(special.floors[0].above, false);
  assert.equal(
    Checks.driftReview({ ...response, sufficient: false }, staticResults, criteria, true).status,
    'coverage',
  );
});

test('Spectral envelopes keep signs and pattern extrema independently for both section ends', () => {
  const values = (a, b) => Array.from({ length: 12 }, (_, i) => (i < 6 ? a : b));
  const spectral = {
    sufficient: true,
    members: [{}],
    patterns: ['Uniforme', 'Vanos pares'],
    gravity: [[values(100, -100)], [values(40, -40)], [values(-10, 10)]],
    results: {
      x: { ends: [values(12, 12)], factors: { 90: 2 } },
      y: { ends: [values(32, 32)], factors: { 90: 1 } },
    },
  };
  const [a] = Checks.endEnvelopes(spectral, 0, 0, 4, 90);
  near(a.e, 10);
  assert.deepEqual(a.withLive, { min: 100, max: 170, minCase: 'Vanos pares', maxCase: 'Uniforme' });
  assert.deepEqual(a.deadOnly, { min: 80, max: 100 });
  const [b] = Checks.endEnvelopes(spectral, 0, 1, 4, 90);
  assert.deepEqual(b.withLive, {
    min: -170,
    max: -100,
    minCase: 'Uniforme',
    maxCase: 'Vanos pares',
  });
  assert.deepEqual(b.deadOnly, { min: -100, max: -80 });
});

test('Santa Marta membrane gravity reactions close and the center-of-mass review flags instability', () => {
  const frame = F.build(original, geometry);
  const spectrum = N.parameters(original.site);
  const { ta, cu } = B.periodLimit(original, spectrum);
  const modal = D.analyze(
    original,
    geometry,
    frame,
    spectrum,
    ta * cu,
    D.example(original),
    true,
    true,
  );
  for (const weights of modal.centerWeights)
    near(
      weights.reduce((sum, v) => sum + v, 0),
      1,
    );
  const response = R.spatial(original, geometry, frame, modal, modal.selected, true, true);
  const supports = response.members.flatMap((record, i) =>
    record.kind === 'column' && record.floor === 1 ? [i] : [],
  );
  const sum = (caseIndex) =>
    supports.reduce((total, i) => total + response.gravity[caseIndex][i][0], 0);
  near(sum(0), frame.gravity.totalDead);
  near(sum(1), frame.gravity.totalLive);
  const review = Checks.driftReview(response, baseline.storeys, baseline.configuration, true);
  assert.deepEqual(
    review.floors.filter(({ status }) => status === 'unstable').map(({ floor }) => floor),
    [2, 3, 4],
  );
  near(Math.max(...review.floors.map(({ comparison }) => comparison)), 0.0281358567830926);
  near(
    Checks.endEnvelopes(response, 0, 0, baseline.regimes.DMO.r, review.threshold)[0].e,
    293.659886867,
  );
});

test('CQC combines the signed interstory difference rather than the combined displacements', () => {
  const periods = [1, 0.93];
  const combine = R.combiner(periods);
  const rho = M.correlation(...periods);
  const upper = [5, -2],
    lower = [2, 3];
  near(combine([3, -5]), Math.sqrt(9 + 25 - 30 * rho));
  assert.ok(Math.abs(combine([3, -5]) - Math.abs(combine(upper) - combine(lower))) > 0.2);
  near(combine([3, 5]), Math.sqrt(9 + 25 + 30 * rho));
});

test('Spectral story shears, scaling and member forces are recovered for both diaphragms', () => {
  const frame = F.build(original, geometry);
  const spectrum = N.parameters(original.site);
  const { ta, cu } = B.periodLimit(original, spectrum);
  const cap = ta * cu;
  const models = [
    M.analyze(frame, geometry, spectrum, cap, true),
    D.analyze(original, geometry, frame, spectrum, cap, D.example(original), true),
  ];
  for (const [i, modal] of models.entries()) {
    const data = R.spatial(original, geometry, frame, modal, modal.selected, Boolean(i));
    const x = data.results.x,
      y = data.results.y;
    assert.equal(data.count, 7);
    assert.ok(data.sufficient);
    assert.equal(data.members.length, frame.elements.length);
    for (const { floors, base, factors, ends } of [x, y]) {
      near(base, floors[0].shear);
      near(0.9 * modal.reference.shear, base * factors[90]);
      near(floors.at(-1).shear, floors.at(-1).force);
      near(ends[0][0], ends[0][6]);
      assert.ok(ends[0][5] > ends[0][11]);
    }
    near(
      Math.max(...y.floors.map(({ drift }) => drift)),
      i ? 0.01350247822983 : 0.01350134758365,
      1e-8,
    );
    const one = R.spatial(original, geometry, frame, modal, 1, Boolean(i));
    assert.equal(one.sufficient, false);
    assert.equal(one.results.y.factors[90], null);
  }
});

test('A rectangular diaphragm reproduces affine membrane energy and consistent mass', () => {
  const lx = 3,
    ly = 5,
    density = 0.75;
  const a = { a11: 90, a22: 70, a12: 20, a66: 30 };
  const { k, m } = D.panelMatrices(lx, ly, a, density);
  const points = [
    [0, 0],
    [lx, 0],
    [lx, ly],
    [0, ly],
  ];
  const ax = 0.003,
    ay = -0.001,
    shear = 0.002;
  const field = points.flatMap(([x, y]) => [ax * x + shear * y, ay * y]);
  const quadratic = (u) =>
    k.reduce(
      (sum, vector, i) => sum + vector.reduce((s, value, j) => s + u[i] * value * u[j], 0),
      0,
    );
  near(
    quadratic(field),
    1000 * lx * ly * (a.a11 * ax ** 2 + a.a22 * ay ** 2 + 2 * a.a12 * ax * ay + a.a66 * shear ** 2),
  );
  near(quadratic(points.flatMap(([x, y]) => [2 - y, x + 3])), 0);
  near(m[0][0], (lx * ly * density) / 9);
  near(m[0][1], (lx * ly * density) / 18);
  near(m[0][2], (lx * ly * density) / 36);
});

test('Santa Marta flexible modes respond to the supplied membrane stiffness at the same seismic mass', () => {
  const frame = F.build(original, geometry);
  const spectrum = N.parameters(original.site);
  const { ta, cu } = B.periodLimit(original, spectrum);
  const cap = ta * cu;
  const rigid = M.analyze(frame, geometry, spectrum, cap);
  const example = D.validate(D.example(original));
  const first = D.analyze(original, geometry, frame, spectrum, cap, example);
  const reduced = Object.fromEntries(Object.entries(example).map(([key, v]) => [key, v * 0.02]));
  const softer = D.analyze(original, geometry, frame, spectrum, cap, reduced);
  near(first.mass, rigid.mass);
  near(softer.mass, rigid.mass);
  assert.equal(first.selected, 7);
  assert.ok(first.modes.length >= first.selected);
  near(first.modes[0].period, 4.158187228894, 1e-8);
  assert.ok(softer.modes[0].period > first.modes[0].period);
  for (const model of [first, softer])
    for (const axis of ['x', 'y'])
      assert.ok(model.modes[model.selected - 1][axis].accumulated >= 0.9);
  assert.equal(first.modes[0].shapes[0].length, geometry.nodes.length);
  assert.throws(() => D.validate({ ...example, a12: example.a11 }), /estable/);
});

test('Modal solver recovers the periods and effective mass of a two-story shear building', () => {
  const mass = 10,
    stiffness = 1000,
    golden = (1 + Math.sqrt(5)) / 2;
  const compliance = Array.from({ length: 6 }, () => new Float64Array(6));
  compliance[0][0] = compliance[0][3] = compliance[3][0] = 1 / stiffness;
  compliance[3][3] = 2 / stiffness;
  for (const i of [1, 2, 4, 5]) compliance[i][i] = 1 / (10 * stiffness);
  const floors = Array.from({ length: 2 }, () => ({ mass, inertia: 2, dx: 0, dy: 0 }));
  const solved = M.properties(compliance, floors, () => 0.5);
  const [first, second] = solved.modes;
  near(first.period, 2 * Math.PI * Math.sqrt((mass / stiffness) * golden ** 2));
  near(second.period, 2 * Math.PI * Math.sqrt(mass / stiffness / golden ** 2));
  near(first.shapes[1].ux / first.shapes[0].ux, golden);
  near(first.x.part, (1 + golden) ** 2 / (2 * (1 + golden ** 2)));
  near(first.x.shear, 0.5 * N.G * first.x.part * 2 * mass);
  near(second.x.accumulated, 1);
  near(solved.modes.at(-1).y.accumulated, 1);
  near(M.correlation(1, 1), 1);
  near(M.correlation(1, 2), M.correlation(2, 1));
});

test('Santa Marta modes close both translational masses and retain the existing static solution', () => {
  const result = B.analyze(original, { includeModal: true });
  assert.deepEqual(result.storeys, baseline.storeys);
  assert.equal(result.modal.modes.length, 36);
  assert.equal(result.modal.selected, 7);
  const selected = result.modal.modes[result.modal.selected - 1];
  assert.ok(selected.x.accumulated >= 0.9 && selected.y.accumulated >= 0.9);
  assert.ok(result.modal.modes[result.modal.selected - 2].y.accumulated < 0.9);
  near(result.modal.mass * N.G, result.weight);
  near(result.modal.reference.shear, baseline.storeys.x[0].shear);
  for (const axis of ['x', 'y']) {
    near(result.modal.modes.at(-1)[axis].accumulated, 1);
    assert.ok(
      selected[axis].combined >=
        Math.hypot(...result.modal.modes.slice(0, 7).map((mode) => mode[axis].shear)),
    );
  }
});

test('Santa Marta: panel area, nodes and independent rectangle subtraction', () => {
  assert.equal(geometry.nodes.length, 19);
  assert.equal(geometry.beams.length, 29);
  near(geometry.area, 28 * 21.5 - 7 * 6.5);
  near(geometry.area, 556.5);
  assert.equal(geometry.nodes.find((n) => n.id === 9).label, '4B');
  assert.equal(P.validate(original).floors, 12);
});
test('A.6 stability: boundaries, lateral force factor and additional center displacement', () => {
  const at = (vertical) => B.pDelta(vertical, 100, 1, 1, 0.18);
  assert.equal(at(10).q, 0.1);
  assert.equal(at(10).factor, 1);
  assert.equal(at(10).additional, 0);
  assert.equal(at(30).q, 0.3);
  near(at(30).factor, 10 / 7);
  near(at(30).additional, (0.18 * 3) / 7);
  assert.equal(at(31).factor, null);
  assert.equal(at(100).additional, null);
  const benchmark = B.pDelta(4000, 400, 3, 0.06, 0.18);
  near(benchmark.q, 0.2);
  near(benchmark.factor, 1.25);
  near(benchmark.additional, 0.045);
});

test('A.3 classification uses strict limits and the light-roof mass exception', () => {
  assert.equal(I.torsionType(1.2), null);
  assert.equal(I.torsionType(1.2001), '1aP');
  assert.equal(I.torsionType(1.4), '1aP');
  assert.equal(I.torsionType(1.4001), '1bP');
  assert.deepEqual(I.adjacentMass([300, 200, 50]), { ratio: 1.5, floor: 1, neighbor: 2 });
  assert.deepEqual(I.adjacentMass([200, 300, 600]), { ratio: 2, floor: 3, neighbor: 2 });
  assert.equal(I.adjacentMass([300]), null);
  const panels = Array.from({ length: 9 }, (_, index) => ({
    i: index % 3,
    j: Math.floor(index / 3),
  }));
  const hole = panels.filter(({ i, j }) => i !== 1 || j !== 1);
  near(I.footprint(hole, [0, 1, 9, 10], [0, 1, 7.25, 10]).gapFraction, 0.5);
  assert.equal(I.footprint(hole, [0, 1, 9, 10], [0, 1, 8, 10]).corner, null);
  const twoNotches = panels.filter(({ i, j }) => !(i === 0 && j === 0) && !(i === 2 && j === 2));
  assert.equal(I.footprint(twoNotches, [0, 4, 8, 12], [0, 4, 8, 12]).complex, true);
  const shape = { ...original, x: [0, 3, 10, 20], y: [0, 8, 20], omitted: [[0, 0]] };
  const boxed = I.assess(
    shape,
    P.geometry(shape),
    baseline.storeys,
    'Intermedia',
    baseline.periods,
    baseline.spectrum.tc,
  );
  assert.equal(boxed.criteria.find(({ code }) => code === '2P').state, 'clear');
  const largerHole = { ...original, x: [0, 1, 9, 10], y: [0, 1, 8, 10] };
  const interrupted = I.assess(
    largerHole,
    { panels: hole },
    baseline.storeys,
    'Alta',
    baseline.periods,
    baseline.spectrum.tc,
  );
  assert.equal(interrupted.criteria.find(({ code }) => code === '3P').state, 'detected');
  assert.equal(interrupted.phiP, 0.9);
});

test('A.3 Santa Marta distinguishes a detected 2P from its complementary status and pending data', () => {
  const { criteria, plan, torsion, method } = baseline.configuration;
  assert.equal(criteria.length, 13);
  assert.deepEqual(
    criteria.filter(({ state }) => state === 'detected').map(({ code }) => code),
    ['2P'],
  );
  assert.equal(criteria.find(({ code }) => code === '2P').review, false);
  assert.equal(criteria.find(({ code }) => code === '3P').state, 'partial');
  assert.equal(criteria.find(({ code }) => code === '5bA').state, 'pending');
  near(plan.corner.rx, 7 / 28);
  near(plan.corner.ry, 6.5 / 21.5);
  assert.equal(plan.corner.grid, '2C');
  assert.equal(torsion.length, 24);
  assert.equal(method, 'intermediate');
  assert.equal(baseline.project.phiP, original.phiP);
  const model = F.build(original, geometry);
  const levels = baseline.storeys.x;
  const forces = levels.map(({ force }) => force);
  const index = 2;
  const ratios = [-1, 1].map((sign) => {
    const { u } = model.lateral(forces, 'x', sign, 1);
    const at = (i, y) => u[i * model.per] - (y - geometry.center.y) * u[i * model.per + 2];
    const edges = [0, 21.5].map((y) => Math.abs(at(index, y) - at(index - 1, y)));
    return (2 * Math.max(...edges)) / (edges[0] + edges[1]);
  });
  near(torsion.find(({ axis, floor }) => axis === 'x' && floor === 3).ratio, Math.max(...ratios));
  const extended = B.analyze({ ...original, site: { ...original.site, soil: 'D' } });
  assert.ok(Math.max(extended.periods.x, extended.periods.y) > 2 * extended.spectrum.tc);
  assert.equal(extended.configuration.method, 'soil');
  assert.equal(extended.fheAllowed, false);
});

test('A.6 uses gravity at each storey cut and concurrent center-of-mass displacements', () => {
  const model = F.build(original, geometry);
  const [dead, live] = model.solutions;
  const withLiveMass = B.analyze({ ...original, seismicLive: 0.25 });
  assert.ok(withLiveMass.weight > baseline.weight);
  for (const [axis, side, slot, orthogonal] of [
    ['x', -1, 0, 'y'],
    ['y', 1, 1, 'x'],
  ]) {
    const levels = baseline.storeys[axis];
    const solved = [-1, 1].map(
      (sign) =>
        model.lateral(
          levels.map((level) => level.force),
          axis,
          sign,
        ).u,
    );
    levels.forEach((level, i) => {
      const cut = model.elements.filter(
        (element) => element.kind === 'column' && element.a.floor === i,
      );
      const gravity = cut.reduce(
        (sum, element) =>
          sum + model.actions(element, dead, 0)[0] + model.actions(element, live, 1)[0],
        0,
      );
      near(level.vertical, gravity);
      near(withLiveMass.storeys[axis][i].vertical, gravity);
      const centroid =
        model.floorMass[i][orthogonal === 'x' ? 'cx' : 'cy'] - geometry.center[orthogonal];
      const floorDisplacement = (u, floor) =>
        u[floor * model.per + slot] + side * centroid * u[floor * model.per + 2];
      const checks = solved.map((u) => {
        const current = floorDisplacement(u, i);
        const previous = i ? floorDisplacement(u, i - 1) : 0;
        return { displacement: Math.abs(current), drift: Math.abs(current - previous) };
      });
      checks.forEach((expected, index) => {
        const actual = level.stability[index];
        near(actual.cmDisplacement, expected.displacement);
        near(actual.cmDrift, expected.drift);
        near(actual.q, (gravity * expected.drift) / (level.shear * original.storyHeight));
      });
      near(level.q, Math.max(...level.stability.map((check) => check.q)));
    });
  }
  assert.ok(baseline.storeys.y.some((level) => level.q > 0.3));
  assert.ok(baseline.storeys.x.some((level) => 0.1 < level.q && level.q <= 0.3));
});

test('Geometric stiffness reproduces elastic cantilever amplification in both planes', () => {
  const length = 3,
    E = 25e6,
    Iy = 0.004,
    Iz = 0.006,
    load = 100;
  const elastic = F.stiffness(E, E / 2.4, 0.2, Iy, Iz, 0.005, length);
  for (const [translation, rotation, inertia, sign] of [
    [7, 11, Iz, 1],
    [8, 10, Iy, -1],
  ]) {
    const compression = ((Math.PI / (2 * length)) ** 2 * E * inertia) / 4;
    for (const axial of [compression, -compression]) {
      const geometric = F.geometricStiffness(length, axial, axial);
      near(geometric[translation][translation], (-6 * axial) / (5 * length));
      near(geometric[translation][rotation], (sign * axial) / 10);
      const dofs = [translation, rotation];
      const tangent = dofs.flatMap((i) => dofs.map((j) => elastic[i][j] + geometric[i][j]));
      const calculated = F.solve(F.factor(tangent, 2), [load, 0], 2)[0];
      const k = Math.sqrt(Math.abs(axial) / (E * inertia));
      const fn = axial > 0 ? Math.tan : Math.tanh;
      const exact = (load * (fn(k * length) - k * length)) / (axial * k);
      assert.ok(Math.abs(calculated / exact - 1) < 0.005);
    }
  }
});

test('Second-order lateral solution preserves the zero-gravity limit and detects loss of stiffness', () => {
  const model = F.build(original, geometry);
  const cases = ['x', 'y'].flatMap((axis) =>
    [-1, 1].map((sign) =>
      model.lateral(
        baseline.storeys[axis].map(({ force }) => force),
        axis,
        sign,
      ),
    ),
  );
  const unloaded = model.secondOrderLateral(cases, 0, 0);
  assert.equal(unloaded.status, 'solved');
  cases.forEach(({ u }, i) => assert.deepEqual(unloaded.responses[i].u, u));
  const nominal = model.secondOrderLateral(cases);
  assert.equal(nominal.status, 'solved');
  for (const { residual } of nominal.responses) assert.ok(residual < 1e-7);
  assert.deepEqual(model.secondOrderLateral(cases, 10, 10), { status: 'nonPositive' });
  const comparison = B.analyze(original, { includeSecondOrder: true });
  assert.deepEqual(comparison.storeys, baseline.storeys);
  assert.deepEqual(comparison.regimes, baseline.regimes);
  for (const axis of ['x', 'y']) {
    for (const [i, sign] of [0, 1].entries()) {
      const roof = comparison.secondOrder[axis].at(-1)[sign];
      const caseIndex = (axis === 'x' ? 0 : 2) + i;
      const u = nominal.responses[caseIndex].u;
      const offset = (original.floors - 1) * model.per;
      const mass = model.floorMass.at(-1);
      const ux = u[offset] - (mass.cy - geometry.center.y) * u[offset + 2];
      const uy = u[offset + 1] + (mass.cx - geometry.center.x) * u[offset + 2];
      near(roof.cmDisplacement, Math.abs(axis === 'x' ? ux : uy));
      assert.ok(roof.cmDisplacement > baseline.storeys[axis].at(-1).stability[sign].cmDisplacement);
    }
  }
});

test('Project imports have a closed shape and validate all numeric prerequisites', () => {
  const p = structuredClone(original);
  p.__extra = 'untrusted';
  assert.equal(P.validate(p).__extra, undefined);
  for (const mutation of [
    (p) => (p.fc = NaN),
    (p) => (p.x = [0, 5, 4]),
    (p) => (p.section.bar = 12),
    (p) => (p.site.aa = 0.4),
    (p) => (p.assumptions.fixedBase = 'yes'),
    (p) => (p.joints.x.leftPositive = -1),
  ]) {
    const p = structuredClone(original);
    mutation(p);
    assert.throws(() => P.validate(p));
  }
  const zero = structuredClone(original);
  zero.live = 0;
  assert.equal(P.validate(zero).live, 0);
});
test('Saved beam faces follow their beam, end and floor and feed both moment reversals at the joint', () => {
  const p = { ...P.santaMarta(), floors: 2 };
  const node = geometry.nodes.find((entry) => entry.key === '1:1');
  p.selectedColumn = node.id;
  const record = {
    beam: '0:1|1:1',
    node: node.key,
    floor: 1,
    cover: 40,
    tie: 3,
    top: { count: 2, bar: 4 },
    bottom: { count: 4, bar: 6 },
    source: 'Cuadro de armado de referencia',
    slab: null,
  };
  p.beamFaces = [
    record,
    { ...record, beam: '1:1|2:1', top: { count: 3, bar: 6 } },
    { ...record, node: '0:1', top: { count: 3, bar: 4 } },
  ];
  const imported = P.validate(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(imported.beamFaces, p.beamFaces);
  const result = B.analyze(imported);
  const [left, right] = ['left', 'right'].map((side) =>
    result.faceMoments.x.find((entry) => entry.side === side),
  );
  assert.equal(left.method, 'calculated');
  assert.equal(right.beam, '1:1|2:1');
  assert.ok(right.negative > left.negative);
  near(
    result.regimes.DES.joint.x.beamSum,
    Math.max(left.positive + right.negative, left.negative + right.positive),
  );
  assert.equal(result.regimes.DES.joint.y.beamSum, null);
  assert.ok(
    B.analyze({ ...imported, selectedFloor: 2 }).faceMoments.x.every(
      (entry) => entry.method === 'pending',
    ),
  );
  assert.throws(() => P.validate({ ...p, beamFaces: [record, record] }), /repetida/);
  assert.throws(() => P.validate({ ...p, beamFaces: [{ ...record, node: '3:1' }] }), /inválida/);
});
test('Legacy manual joint values are preserved and remain scoped to the original node and floor', () => {
  const p = { ...P.santaMarta(), floors: 2 };
  delete p.beamFaces;
  delete p.joints.at;
  p.joints.source = 'Memoria de cálculo';
  p.joints.x.leftPositive = 125;
  p.joints.x.leftNegative = 150;
  const migrated = P.validate(p);
  assert.deepEqual(migrated.beamFaces, []);
  assert.equal(migrated.joints.at.node, '3:1');
  assert.equal(
    B.analyze(migrated).faceMoments.x.find((entry) => entry.side === 'left').negative,
    150,
  );
  const other = B.analyze({ ...migrated, selectedFloor: 2 });
  assert.ok(other.faceMoments.x.every((entry) => entry.method === 'pending'));
});
test('Cholesky agrees with a known two-equation system; singular input is rejected', () => {
  const u = F.solve(F.factor(new Float64Array([4, 1, 1, 3]), 2), [1, 2], 2);
  near(u[0], 1 / 11);
  near(u[1], 7 / 11);
  assert.throws(() => F.factor(new Float64Array([0, 0, 0, 0]), 2));
});
test('3D element reproduces analytical axial, bending and torsion cantilever solutions', () => {
  const E = 2e7,
    G = E / 2.4,
    A = 0.16,
    Iy = 0.003,
    Iz = 0.004,
    J = 0.002,
    L = 3,
    Pload = 10;
  const k = F.stiffness(E, G, A, Iy, Iz, J, L),
    free = new Float64Array(36);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) free[i * 6 + j] = k[i + 6][j + 6];
  const l = F.factor(free, 6);
  for (const [index, expected] of [
    [0, (Pload * L) / (E * A)],
    [1, (Pload * L ** 3) / (3 * E * Iz)],
    [2, (Pload * L ** 3) / (3 * E * Iy)],
    [3, (Pload * L) / (G * J)],
  ]) {
    const f = Array(6).fill(0);
    f[index] = Pload;
    const u = F.solve(l, f, 6);
    near(u[index], expected, 1e-10);
  }
});
test('Consistent distributed load reproduces fixed-end beam equilibrium and moment', () => {
  const L = 5,
    q = -12,
    f = F.transverseLoad(L, () => q);
  near(f[2] + f[8], q * L);
  near(f[4], (-q * L * L) / 12);
  near(f[10], (q * L * L) / 12);
  const lx = 7,
    ly = 7.5;
  const integrate = (a, b) => {
    const v = F.transverseLoad(a, (x) => Math.min(x, a - x, b / 2), [
      0,
      Math.min(a / 2, b / 2),
      Math.max(a / 2, a - b / 2),
      a,
    ]);
    return v[2] + v[8];
  };
  near(2 * integrate(lx, ly) + 2 * integrate(ly, lx), lx * ly);
});
test('Frame reactions independently reconcile all applied dead load', () => {
  near(baseline.checks.gravityBase, baseline.checks.expectedDead, 1e-9);
  assert.ok(baseline.checks.residual < 1e-6);
  const columnWeight = geometry.nodes.length * original.gamma * 0.4 * 0.4 * original.storyHeight;
  near(baseline.weight, baseline.checks.expectedDead - columnWeight / 2);
  for (const axis of ['x', 'y']) {
    const rows = baseline.storeys[axis],
      vs = N.atPeriod(baseline.used[axis], baseline.spectrum).sa * baseline.weight;
    near(
      rows.reduce((a, v) => a + v.force, 0),
      vs,
    );
    near(rows[0].shear, vs);
    near(baseline.used[axis], Math.min(baseline.periods[axis], baseline.cu * baseline.ta));
  }
});
test('Beam load profiles partition the floor and match the loads integrated by the frame', () => {
  const p = { ...original, x: [0, 8], y: [0, 6, 10], omitted: [] };
  const g = P.geometry(p);
  const interior = g.beams.find(({ a, b }) => a.y === 6 && b.y === 6);
  const profile = F.beamLoads(p, interior);
  assert.equal(profile.alongX, true);
  assert.deepEqual(
    profile.panels.map(({ breaks }) => breaks),
    [
      [0, 3, 5, 8],
      [0, 2, 6, 8],
    ],
  );
  assert.deepEqual(
    profile.panels.map(({ side, area }) => [side, area]),
    [
      [-1, 15],
      [1, 12],
    ],
  );
  near(
    profile.panels.reduce((sum, share) => sum + share.width(4), 0),
    5,
  );
  const model = F.build(p, g);
  const element = model.elements.find(
    (e) => e.kind === 'beam' && e.a.floor === 1 && e.edge === interior,
  );
  near(-(element.loads[0][2] + element.loads[0][8]), 27 * p.dead + 8 * profile.own);
  near(-(element.loads[1][2] + element.loads[1][8]), 27 * p.live);
  near(
    g.beams
      .flatMap((edge) => F.beamLoads(p, edge).panels)
      .reduce((sum, share) => sum + share.area, 0),
    80,
  );
});
test('Beam response closes vertical and moment equilibrium for known uniform and triangular loads', () => {
  const uniform = F.beamResponse(
    [
      { x: 0, dead: 12 },
      { x: 5, dead: 12 },
    ],
    { reactionA: 30, reactionB: 30, momentA: -25, momentB: -25 },
    'dead',
  );
  near(uniform.loadTotal, 60);
  near(uniform.maxMoment.x, 2.5);
  near(uniform.maxMoment.m, 12.5);
  near(uniform.shearError, 0);
  near(uniform.momentError, 0);
  const triangular = F.beamResponse(
    [
      { x: 0, live: 0 },
      { x: 6, live: 6 },
    ],
    { reactionA: 6, reactionB: 12, momentA: 0, momentB: 0 },
    'live',
  );
  near(triangular.loadTotal, 18);
  near(triangular.maxMoment.x, Math.sqrt(12));
  near(triangular.maxMoment.m, 4 * Math.sqrt(12));
  near(triangular.shearError, 0);
  near(triangular.momentError, 0);
});
test('Recovered beam ends reconcile with the load profiles in both frame axes', () => {
  const p = {
    ...original,
    floors: 2,
    x: [0, 8],
    y: [0, 6, 10],
    omitted: [],
    selectedFloor: 1,
    selectedColumn: 1,
  };
  const result = B.analyze(p, { includeBeamEnds: true });
  for (const edge of result.geometry.beams) {
    const profile = F.beamLoads(result.project, edge);
    const points = F.beamLoadPoints(result.project, profile);
    const area = profile.panels.reduce((sum, share) => sum + share.area, 0);
    for (const ends of result.beamEnds) {
      for (const [kind, expected] of [
        ['dead', area * p.dead + profile.own * edge.length],
        ['live', area * p.live],
      ]) {
        const response = F.beamResponse(points, ends[edge.id][kind], kind);
        near(response.loadTotal, expected);
        near(response.shearError, 0);
        near(response.momentError, 0);
      }
    }
  }
  assert.equal(Object.hasOwn(baseline, 'beamEnds'), false);
});
test('Beam gravity combinations preserve load patterns, superposition and signed governing effects', () => {
  const p = {
    ...original,
    floors: 2,
    x: [0, 8, 14],
    y: [0, 6, 10],
    omitted: [],
    selectedFloor: 1,
    selectedColumn: 1,
  };
  const g = P.geometry(p);
  const edge = g.beams.find((beam) => beam.id === '0:1|1:1');
  const profile = F.beamLoads(p, edge);
  const model = F.build(p, g);
  const casesByFloor = model
    .beamEnds()
    .map((ends, index) => F.beamCombinations(p, edge, profile, index + 1, ends[edge.id]));
  const deadTotal = 27 * p.dead + 8 * p.gamma * p.beamB * (p.beamH - p.slabEquivalent);
  for (const [i, { cases, envelope, dead }] of casesByFloor.entries()) {
    assert.equal(cases.length, 8);
    assert.equal(cases[1].reference, 'B.2.4-2');
    assert.equal(cases[2].patternName, 'Vanos X impares');
    assert.equal(cases[3].patternName, 'Vanos X pares');
    assert.equal(cases[4].patternName, 'Vanos Y impares');
    assert.equal(cases[5].patternName, 'Vanos Y pares');
    const activeAreas = [27, 27, 0, 15, 12, i === 0 ? 0 : 27, i === 0 ? 27 : 0];
    near(cases[0].response.loadTotal, 1.4 * deadTotal);
    for (const [j, area] of activeAreas.entries())
      near(cases[j + 1].response.loadTotal, 1.2 * deadTotal + 1.6 * area * p.live);
    assert.ok(cases.every((c) => c.balanced));
    const sections = [];
    for (const c of cases) {
      for (let k = 0; k <= 80; k++) {
        const x = k / 10;
        const point = c.response.at(x);
        const d = dead.at(x);
        const l = c.live?.at(x) ?? { m: 0, v: 0 };
        near(point.m, c.fd * d.m + c.fl * l.m);
        near(point.v, c.fd * d.v + c.fl * l.v);
        sections.push(point);
      }
    }
    near(envelope.minM.m, Math.min(...sections.map((s) => s.m)));
    near(envelope.maxV.v, Math.max(...sections.map((s) => s.v)));
    near(envelope.minV.v, Math.min(...sections.map((s) => s.v)));
    const winning = cases.find((c) => c.id === envelope.maxM.id);
    near(envelope.maxM.m, winning.response.at(envelope.maxM.x).m);
    assert.ok(envelope.maxM.m >= Math.max(...sections.map((s) => s.m)) - 1e-9);
    if (envelope.maxM.x > 0 && envelope.maxM.x < edge.length)
      near(winning.response.at(envelope.maxM.x).v, 0);
  }
});
test('Beam seismic combinations close equilibrium and reduce only the orthogonal elastic effects', () => {
  const result = B.analyze(original, { includeBeamEnds: true });
  const p = result.project;
  assert.equal(result.beamSchedules.length, 264);
  assert.equal(result.beamSchedules.filter((c) => c.reference === 'B.2.4-5').length, 224);
  assert.equal(result.beamSchedules.filter((c) => c.reference === 'B.2.4-7').length, 32);
  for (const id of ['0:0|1:0', '1:0|1:1']) {
    const edge = result.geometry.beams.find((beam) => beam.id === id);
    const profile = F.beamLoads(p, edge);
    const ends = result.beamEnds[0][id];
    for (const end of [...ends.ex, ...ends.ey]) {
      near(end.reactionA + end.reactionB, 0);
      near(end.momentA + edge.length * end.reactionA, end.momentB);
    }
    const calculations = {};
    for (const regime of ['DMO', 'DES']) {
      const r = result.regimes[regime].r;
      const calculation = F.beamCombinations(p, edge, profile, 1, ends, {
        schedules: result.beamSchedules,
        r,
      });
      const { cases, dead, envelope } = calculation;
      assert.ok(cases.every((c) => c.balanced));
      const gravity = F.beamCombinations(p, edge, profile, 1, ends);
      assert.ok(envelope.maxM.m >= gravity.envelope.maxM.m);
      assert.ok(envelope.minM.m <= gravity.envelope.minM.m);
      assert.ok(envelope.maxV.v >= gravity.envelope.maxV.v);
      assert.ok(envelope.minV.v <= gravity.envelope.minV.v);
      for (const caseId of ['E-X-1--1-0-1-0', 'E09-Y--1-1-1-0']) {
        const c = cases.find((entry) => entry.id === caseId);
        const ex = ends.ex[c.tx],
          ey = ends.ey[c.ty];
        const x = edge.length * 0.43;
        const d = dead.at(x);
        const l = c.live?.at(x) ?? { m: 0, v: 0 };
        const vE = c.sx * ex.reactionA + c.sy * ey.reactionA;
        const mE = c.sx * ex.momentA + c.sy * ey.momentA + vE * x;
        const total = c.response.at(x);
        near(total.v, c.fd * d.v + c.fl * l.v + vE / r);
        near(total.m, c.fd * d.m + c.fl * l.m + mE / r);
        near(c.response.loadTotal, c.fd * dead.loadTotal + c.fl * (c.live?.loadTotal ?? 0));
        if (caseId.startsWith('E09')) assert.equal(c.live, null);
      }
      calculations[regime] = calculation;
    }
    near(calculations.DMO.cases[1].extremes.maxM.m, calculations.DES.cases[1].extremes.maxM.m);
    const a = calculations.DMO.cases.find((c) => c.id === 'E-X-1--1-0-1-0');
    const b = calculations.DES.cases.find((c) => c.id === a.id);
    const mx = edge.length / 2;
    const expectedDifference =
      a.elastic.at(mx).m * (1 / result.regimes.DMO.r - 1 / result.regimes.DES.r);
    near(a.response.at(mx).m - b.response.at(mx).m, expectedDifference);
  }
});
test('Two-storey gravity breakdown has full dead loads and the correct elevated seismic weights', () => {
  const p = {
    ...original,
    floors: 2,
    storyHeight: 3,
    x: [0, 4],
    y: [0, 6],
    omitted: [],
    selectedColumn: 1,
    selectedFloor: 1,
    dead: 4,
    live: 2,
    seismicLive: 0.25,
    slabEquivalent: 0.12,
  };
  const result = B.analyze(p);
  const { gravity } = result;
  near(gravity.surfaceDead, 96);
  near(gravity.beamDead, 54.72);
  near(gravity.floorLive, 48);
  near(gravity.liveForSeismicWeight, 12);
  near(gravity.baseColumnWeight, 23.04);
  near(gravity.totalDead, 393.6);
  near(gravity.totalLive, 96);
  near(gravity.levels[0].columnWeight, 46.08);
  near(gravity.levels[1].columnWeight, 23.04);
  near(gravity.levels[0].seismicWeight, 208.8);
  near(gravity.levels[1].seismicWeight, 185.76);
  near(result.weight, 394.56);
  near(gravity.totalDead - gravity.baseColumnWeight + 0.25 * gravity.totalLive, result.weight);
  near(gravity.totalDead, result.checks.gravityBase);
});
test('Concrete displacement subtracts steel volume and gives independent pure axial capacity', () => {
  const bars = S.bars(original.section, P.BARS),
    As = 8 * 284,
    po = (0.85 * 21 * (400 * 400 - As) + 420 * As) / 1000;
  assert.equal(bars.length, 8);
  near(baseline.interaction.pmax, 0.65 * 0.75 * po);
  near(baseline.interaction.pmax, 1837.72134);
  const v = S.point(original.section, bars, 21, 420, 200000, 1e8, 0);
  near(v.p, po);
  const tension = S.point(original.section, bars, 21, 420, 200000, 1e-8, 0);
  near(tension.p, (-420 * As) / 1000);
  near(tension.phi, 0.9);
});
test('Independent lateral reactions balance shear, vertical force and overturning moment', () => {
  const model = F.build(original, geometry),
    forces = Array.from({ length: original.floors }, (_, i) => 100 * (i + 1));
  const sum = forces.reduce((a, v) => a + v, 0),
    overturn = forces.reduce((a, v, i) => a + v * (i + 1) * original.storyHeight, 0);
  const bases = model.elements.filter((e) => e.kind === 'column' && e.a.floor === 0);
  for (const axis of ['x', 'y']) {
    const lateral = model.lateral(forces, axis, 1);
    const reactions = bases.map((e) => ({ e, d: model.actions(e, lateral.u) }));
    near(
      reactions.reduce((a, { d }) => a + d[axis === 'x' ? 3 : 4], 0),
      -sum,
      1e-8,
    );
    near(
      reactions.reduce((a, { d }) => a + d[0], 0),
      0,
      1e-7,
    );
    near(
      reactions.reduce(
        (a, { e, d }) => a + (axis === 'x' ? d[2] - e.a.x * d[0] : d[1] + e.a.y * d[0]),
        0,
      ),
      axis === 'x' ? -overturn : overturn,
      1e-8,
    );
  }
});
test('Strength factor follows the actual extreme steel strain', () => {
  const s = original.section,
    bars = S.bars(s, P.BARS),
    d = 400 - (40 + 9.5 + 19.1 / 2),
    ey = 420 / 200000;
  near(S.point(s, bars, 21, 420, 200000, d / (1 + ey / 0.003), Math.PI / 2).phi, 0.65);
  near(S.point(s, bars, 21, 420, 200000, d / (1 + 0.005 / 0.003), Math.PI / 2).phi, 0.9);
});
test('Biaxial check rejects a demand that passes both independent uniaxial cuts', () => {
  const contour = S.cut(baseline.sectionSurface, 0),
    cap = S.radius(contour, 1, 0);
  assert.ok(S.utilization(baseline.sectionSurface, [0, 0.8 * cap, 0]).ratio < 1);
  assert.ok(S.utilization(baseline.sectionSurface, [0, 0, 0.8 * cap]).ratio < 1);
  assert.ok(S.utilization(baseline.sectionSurface, [0, 0.8 * cap, 0.8 * cap]).ratio > 1);
});
test('Biaxial contour is symmetric and converges when angular resolution is doubled', () => {
  const s = original.section,
    bars = S.bars(s, P.BARS),
    fine = S.surface(s, bars, 21, 420, 200000, true, 192);
  const a = S.cut(baseline.sectionSurface, 500),
    b = S.cut(fine, 500);
  for (const angle of [0.2, 0.6, 1, 1.4]) {
    const x = Math.cos(angle),
      y = Math.sin(angle),
      r = S.radius(a, x, y);
    near(r, S.radius(a, -x, -y), 1e-6);
    near(r, S.radius(b, x, y), 0.003);
  }
});
test('Each regime preserves gravity and only reduces the elastic seismic response', () => {
  const a = baseline.regimes.DMO,
    b = baseline.regimes.DES;
  near(a.r, 4.5);
  near(b.r, 6.3);
  assert.equal(a.cases.length, 528);
  assert.equal(b.cases.length, 528);
  const c = a.cases.find((c) => c.id.startsWith('E09-') && c.end === 'Inferior'),
    d = b.cases.find((v) => v.id === c.id && v.end === c.end);
  const gravity = a.cases.find((v) => v.id === 'G1' && v.end === c.end).d.map((v) => v / 1.4);
  for (let i = 0; i < 5; i++)
    near((c.d[i] - 0.9 * gravity[i]) * a.r, (d.d[i] - 0.9 * gravity[i]) * b.r);
  for (const c of a.cases.filter((v) => v.family === '1.4D' || v.family === '1.2D+1.6L')) {
    const d = b.cases.find((v) => v.id === c.id && v.end === c.end);
    c.d.forEach((v, i) => near(v, d.d[i]));
  }
});
test('Lateral loads have both signs, both accidental eccentricities, 100/30 and the 0.9D family', () => {
  const cases = baseline.regimes.DMO.cases;
  assert.ok(cases.some((v) => v.sx === 1 && v.sy === 0.3));
  assert.ok(cases.some((v) => v.sx === -0.3 && v.sy === -1));
  assert.ok(cases.some((v) => v.tx === 1 && v.ty === 0));
  assert.ok(cases.some((v) => v.fd === 0.9 && v.fl === 0));
  assert.equal(new Set(cases.map((v) => v.patternName)).size, 7);
});
test('Insufficient section is exposed, and missing beam capacities stay unavailable', () => {
  assert.ok(baseline.regimes.DMO.governing.axial > 4);
  assert.equal(baseline.regimes.DMO.governing.ratio, Infinity);
  assert.equal(baseline.regimes.DES.joint.x.ratio, null);
  assert.equal(baseline.regimes.DES.ve[0], null);
});
test('Regression: No.7 longitudinal bars do not allow a 150 mm central DES spacing', () => {
  const p = structuredClone(original);
  p.section.bar = 7;
  p.section.b = p.section.h = 650;
  p.section.tie = 4;
  const d = S.detailing(p, 'DES', S.bars(p.section, P.BARS));
  near(d.centerLimit, 133.2);
  assert.equal(d.checks.find((v) => v.label === 'Separación central').pass, false);
  near(d.ties[0], 0);
  near(d.ties.at(-1), d.clearLength);
  assert.ok(d.ties.every((v, i, a) => Number.isFinite(v) && (!i || v > a[i - 1])));
});
test('Changing dimensions recomputes weight, stiffness and capacities', () => {
  const p = structuredClone(original);
  p.section.b = p.section.h = 900;
  const result = B.analyze(p);
  assert.ok(result.weight > baseline.weight);
  assert.ok(result.periods.x < baseline.periods.x);
  assert.ok(result.interaction.pmax > baseline.interaction.pmax);
  assert.ok(result.checks.residual < 1e-6);
});
test('Displayed uniaxial reference curves follow the global bending axes', () => {
  const [x, y] = baseline.interaction.curves;
  assert.ok(Math.max(...x.map((v) => Math.abs(v.mx))) > 100);
  assert.ok(Math.max(...y.map((v) => Math.abs(v.my))) > 100);
  assert.ok(Math.max(...x.map((v) => Math.abs(v.my))) < 1e-8);
  assert.ok(Math.max(...y.map((v) => Math.abs(v.mx))) < 1e-8);
});
test('Zero clear column height is rejected and No.11 bars require No.4 ties', () => {
  const p = structuredClone(original);
  p.storyHeight = 2;
  p.beamH = 2;
  assert.throws(() => P.validate(p), /menor/);
  p.storyHeight = 2.8;
  p.beamH = 0.5;
  p.section.bar = 11;
  const check = () =>
    S.detailing(p, 'DES', S.bars(p.section, P.BARS)).checks.find((v) => v.ref === 'C.7.10.5.1');
  assert.equal(check().pass, false);
  p.section.tie = 4;
  assert.equal(check().pass, true);
});
