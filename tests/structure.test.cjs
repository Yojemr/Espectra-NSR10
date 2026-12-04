const test = require('node:test');
const assert = require('node:assert/strict');
require('../data/municipios.js');
const N = require('../assets/engine.js');
const P = require('../assets/project.js');
const F = require('../assets/frame.js');
const S = require('../assets/section.js');
const B = require('../assets/building.js');
const near = (a, b, t = 1e-7) =>
  assert.ok(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const original = P.santaMarta();
const geometry = P.geometry(original);
const baseline = B.analyze(original);

test('Santa Marta: panel area, nodes and independent rectangle subtraction', () => {
  assert.equal(geometry.nodes.length, 19);
  assert.equal(geometry.beams.length, 29);
  near(geometry.area, 28 * 21.5 - 7 * 6.5);
  near(geometry.area, 556.5);
  assert.equal(geometry.nodes.find((n) => n.id === 9).label, '4B');
  assert.equal(P.validate(original).floors, 12);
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
