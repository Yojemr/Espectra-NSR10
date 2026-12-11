(function (root) {
  'use strict';
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const livePatterns = [
    ['Uniforme', () => true],
    ['Vanos X impares', (panel) => panel.i % 2 === 0],
    ['Vanos X pares', (panel) => panel.i % 2 === 1],
    ['Vanos Y impares', (panel) => panel.j % 2 === 0],
    ['Vanos Y pares', (panel) => panel.j % 2 === 1],
    ['Pisos pares', (_, floor) => floor % 2 === 0],
    ['Pisos impares', (_, floor) => floor % 2 === 1],
  ];
  const gravityCases = [
    { id: 'G1', fd: 1.4, fl: 0, pattern: 0, family: '1.4D', reference: 'B.2.4-1' },
    ...livePatterns.map((_, pattern) => ({
      id: `G2-${pattern}`,
      fd: 1.2,
      fl: 1.6,
      pattern,
      family: '1.2D+1.6L',
      reference: 'B.2.4-2',
    })),
  ];
  function stiffness(E, G, A, Iy, Iz, J, L) {
    const k = Array.from({ length: 12 }, () => new Float64Array(12));
    function block(ids, m, s) {
      ids.forEach((a, i) =>
        ids.forEach((b, j) => {
          k[a][b] += m[i][j] * s;
        }),
      );
    }
    block(
      [0, 6],
      [
        [1, -1],
        [-1, 1],
      ],
      (E * A) / L,
    );
    block(
      [3, 9],
      [
        [1, -1],
        [-1, 1],
      ],
      (G * J) / L,
    );
    block(
      [1, 5, 7, 11],
      [
        [12, 6 * L, -12, 6 * L],
        [6 * L, 4 * L * L, -6 * L, 2 * L * L],
        [-12, -6 * L, 12, -6 * L],
        [6 * L, 2 * L * L, -6 * L, 4 * L * L],
      ],
      (E * Iz) / L ** 3,
    );
    block(
      [2, 4, 8, 10],
      [
        [12, -6 * L, -12, -6 * L],
        [-6 * L, 4 * L * L, 6 * L, 2 * L * L],
        [-12, 6 * L, 12, 6 * L],
        [-6 * L, 2 * L * L, 6 * L, 4 * L * L],
      ],
      (E * Iy) / L ** 3,
    );
    return k;
  }
  function factor(matrix, n, allowNonPositive = false) {
    const l = new Float64Array(matrix);
    for (let i = 0; i < n; i++) {
      const row = i * n;
      for (let j = 0; j <= i; j++) {
        let s = l[row + j],
          jr = j * n;
        for (let m = 0; m < j; m++) s -= l[row + m] * l[jr + m];
        if (i === j) {
          if (!(s > 1e-8) || !Number.isFinite(s)) {
            if (allowNonPositive) return null;
            throw new Error(
              'Matriz de rigidez singular: revisa continuidad, apoyos y dimensiones.',
            );
          }
          l[row + j] = Math.sqrt(s);
        } else l[row + j] = s / l[jr + j];
      }
    }
    return l;
  }
  function solve(l, b, n) {
    const u = new Float64Array(b);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) u[i] -= l[i * n + j] * u[j];
      u[i] /= l[i * n + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) u[i] -= l[j * n + i] * u[j];
      u[i] /= l[i * n + i];
    }
    return u;
  }
  const GAUSS = [
    [-0.906179845938664, 0.236926885056189],
    [-0.538469310105683, 0.478628670499366],
    [0, 0.568888888888889],
    [0.538469310105683, 0.478628670499366],
    [0.906179845938664, 0.236926885056189],
  ];
  function geometricStiffness(length, compressionA, compressionB) {
    const kg = Array.from({ length: 12 }, () => new Float64Array(12));
    const planes = [
      { ids: [1, 5, 7, 11], rotation: 1 },
      { ids: [2, 4, 8, 10], rotation: -1 },
    ];
    for (const [point, weight] of GAUSS) {
      const t = (1 + point) / 2,
        scale = (-weight * length * ((1 - t) * compressionA + t * compressionB)) / 2,
        slope = (6 * t * (t - 1)) / length;
      for (const { ids, rotation } of planes) {
        const gradient = [
          slope,
          rotation * (1 - t) * (1 - 3 * t),
          -slope,
          rotation * t * (3 * t - 2),
        ];
        for (let i = 0; i < ids.length; i++)
          for (let j = 0; j < ids.length; j++)
            kg[ids[i]][ids[j]] += scale * gradient[i] * gradient[j];
      }
    }
    return kg;
  }
  function geometricFromGravity(element, deadActions, liveActions, dead = 1, live = 1) {
    const compressionA = dead * deadActions[0] + live * liveActions[0];
    const compressionB = -(dead * deadActions[6] + live * liveActions[6]);
    return geometricStiffness(element.L, compressionA, compressionB);
  }
  function localEndForces(element, motion, loadIndex, geometric) {
    return element.k.map(
      (row, i) =>
        row.reduce((sum, value, j) => sum + (value + (geometric?.[i][j] ?? 0)) * motion[j], 0) -
        (element.loads[loadIndex]?.[i] ?? 0),
    );
  }
  function fullEndForces(element, u, per, loadIndex = -1, geometric) {
    const d = [element.a, element.b].flatMap(({ floor, id }) => {
      const base = (floor - 1) * per + (id - 1) * 6;
      return [0, 3].flatMap((offset) =>
        element.R.map((row) =>
          floor ? row.reduce((sum, value, j) => sum + value * u[base + offset + j], 0) : 0,
        ),
      );
    });
    return localEndForces(element, d, loadIndex, geometric);
  }
  function maxResidual(matrix, u, load) {
    let residual = 0;
    for (let i = 0; i < u.length; i++) {
      let sum = -load[i];
      for (let j = 0; j < u.length; j++) sum += matrix[i * u.length + j] * u[j];
      residual = Math.max(residual, Math.abs(sum));
    }
    return residual;
  }
  function transverseLoad(L, load, breaks = [0, L]) {
    const f = new Float64Array(12);
    for (let j = 1; j < breaks.length; j++) {
      const a = breaks[j - 1],
        b = breaks[j];
      if (b - a < 1e-10) continue;
      for (const [t, w] of GAUSS) {
        const x = (a + b) / 2 + (t * (b - a)) / 2,
          z = x / L,
          q = (load(x) * w * (b - a)) / 2;
        f[2] += q * (1 - 3 * z * z + 2 * z ** 3);
        f[4] -= q * L * (z - 2 * z * z + z ** 3);
        f[8] += q * (3 * z * z - 2 * z ** 3);
        f[10] -= q * L * (-z * z + z ** 3);
      }
    }
    return f;
  }
  function beamLoads(p, edge) {
    const { a, b, length } = edge;
    const alongX = a.y === b.y;
    const own = p.gamma * p.beamB * (p.beamH - p.slabEquivalent);
    const panels = edge.panels.map((panel) => {
      const transverse = alongX ? panel.ly : panel.lx;
      const depth = Math.min(length, transverse) / 2;
      const breaks = [0, depth, length - depth, length].filter(
        (distance, i, values) => i === 0 || distance - values[i - 1] > 1e-9,
      );
      const side = alongX
        ? Math.sign(panel.y + panel.ly / 2 - a.y)
        : Math.sign(panel.x + panel.lx / 2 - a.x);
      return {
        panel,
        side,
        breaks,
        width: (x) => Math.min(x, length - x, transverse / 2),
        area: depth * (length - depth),
      };
    });
    return { own, panels, alongX };
  }
  function beamLoadPoints(p, profile, { pattern = 0, floor = 1 } = {}) {
    const breaks = profile.panels.flatMap((share) => share.breaks).sort((a, b) => a - b);
    const active = livePatterns[pattern][1];
    const livePanels = profile.panels.filter((share) => active(share.panel, floor));
    return breaks
      .filter((x, i) => i === 0 || x - breaks[i - 1] > 1e-9)
      .map((x) => {
        const width = profile.panels.reduce((sum, share) => sum + share.width(x), 0);
        const liveWidth = livePanels.reduce((sum, share) => sum + share.width(x), 0);
        return {
          x,
          dead: p.dead * width + profile.own,
          live: p.live * liveWidth,
          own: profile.own,
        };
      });
  }
  function beamResponse(points, ends, load) {
    function advance({ x, q, slope, v, m }, at) {
      const dx = at - x;
      return {
        x: at,
        v: v - q * dx - (slope * dx ** 2) / 2,
        m: m + v * dx - (q * dx ** 2) / 2 - (slope * dx ** 3) / 6,
      };
    }
    let state = { x: 0, v: ends.reactionA, m: ends.momentA };
    const segments = [];
    for (let i = 1; i < points.length; i++) {
      const q = points[i - 1][load],
        next = points[i];
      const segment = { ...state, q, slope: (next[load] - q) / (next.x - state.x), right: next.x };
      segments.push(segment);
      state = advance(segment, segment.right);
    }
    const at = (x) => advance(segments.find((segment) => x <= segment.right) ?? segments.at(-1), x);
    const end = state;
    let maxMomentAt = end.x;
    if (ends.reactionA <= 0) maxMomentAt = 0;
    else if (end.v < 0) {
      let left = 0,
        right = end.x;
      for (let i = 0; i < 45; i++) {
        const middle = (left + right) / 2;
        if (at(middle).v > 0) left = middle;
        else right = middle;
      }
      maxMomentAt = (left + right) / 2;
    }
    return {
      at,
      maxMoment: at(maxMomentAt),
      loadTotal: ends.reactionA - end.v,
      shearError: end.v + ends.reactionB,
      momentError: end.m - ends.momentB,
    };
  }
  function beamResponseBalanced(response, ends, length) {
    const shearScale = Math.max(1, Math.abs(ends.reactionA), Math.abs(ends.reactionB));
    const momentScale = Math.max(
      shearScale * length,
      Math.abs(ends.momentA),
      Math.abs(ends.momentB),
    );
    return (
      Math.abs(response.shearError) <= 1e-8 * shearScale &&
      Math.abs(response.momentError) <= 1e-8 * momentScale
    );
  }
  function beamCombinations(
    p,
    edge,
    profile,
    floor,
    ends,
    { schedules = gravityCases, r = 1 } = {},
  ) {
    const deadPoints = beamLoadPoints(p, profile);
    const dead = beamResponse(deadPoints, ends.dead, 'dead');
    const byPattern = ends.patterns.map((liveEnds, pattern) => {
      const points = pattern === 0 ? deadPoints : beamLoadPoints(p, profile, { pattern, floor });
      return { points, response: beamResponse(points, liveEnds, 'live') };
    });
    const zeroLoad = [
      { x: 0, q: 0 },
      { x: edge.length, q: 0 },
    ];
    const cases = schedules.map((combination) => {
      const { fd, fl, pattern, sx, sy, tx, ty } = combination;
      const { points, response: live } = byPattern[pattern];
      const liveEnds = ends.patterns[pattern];
      const elasticEnds =
        sx || sy
          ? Object.fromEntries(
              Object.keys(ends.dead).map((key) => [
                key,
                sx * ends.ex[tx][key] + sy * ends.ey[ty][key],
              ]),
            )
          : null;
      const weightedEnds = Object.fromEntries(
        Object.entries(ends.dead).map(([key, value]) => [
          key,
          fd * value + fl * liveEnds[key] + (elasticEnds ? elasticEnds[key] / r : 0),
        ]),
      );
      const response = beamResponse(
        points.map(({ x, dead, live }) => ({ x, q: fd * dead + fl * live })),
        weightedEnds,
        'q',
      );
      const a = response.at(0),
        b = response.at(edge.length);
      return {
        ...combination,
        patternName: fl ? livePatterns[pattern][0] : 'Sin L',
        loadPoints: points,
        response,
        live: fl ? live : null,
        elastic: elasticEnds ? beamResponse(zeroLoad, elasticEnds, 'q') : null,
        balanced: beamResponseBalanced(response, weightedEnds, edge.length),
        extremes: { maxM: response.maxMoment, minM: a.m <= b.m ? a : b, maxV: a, minV: b },
      };
    });
    const envelope = Object.fromEntries(
      [
        ['maxM', 'm', 1],
        ['minM', 'm', -1],
        ['maxV', 'v', 1],
        ['minV', 'v', -1],
      ].map(([key, component, sign]) => {
        const winner = cases.reduce((best, current) =>
          sign * current.extremes[key][component] > sign * best.extremes[key][component]
            ? current
            : best,
        );
        return [key, { id: winner.id, ...winner.extremes[key] }];
      }),
    );
    return { cases, envelope, dead };
  }
  function build(p, g) {
    const per = 3 + 3 * g.nodes.length,
      n = per * p.floors;
    if (n > 900)
      throw new Error(
        'Este análisis admite hasta 900 grados de libertad reducidos. Reduce pisos o ejes.',
      );
    const K = new Float64Array(n * n),
      vectors = Array.from({ length: livePatterns.length + 1 }, () => new Float64Array(n));
    const elements = [],
      E = 4700 * Math.sqrt(p.fc) * 1000,
      G = E / (2 * (1 + p.poisson));
    const floorMass = Array.from({ length: p.floors }, () => ({ w: 0, x: 0, y: 0, j: 0 }));
    const planBounds = Object.fromEntries(
      ['x', 'y'].map((axis) => {
        const values = g.nodes.map((node) => node[axis]);
        return [axis, [Math.min(...values), Math.max(...values)]];
      }),
    );
    const beamProfiles = g.beams.map((edge) => ({ edge, ...beamLoads(p, edge) }));
    function map(node, d) {
      if (node.floor === 0) return [];
      const base = (node.floor - 1) * per;
      if (d === 0)
        return [
          [base, 1],
          [base + 2, -(node.y - g.center.y)],
        ];
      if (d === 1)
        return [
          [base + 1, 1],
          [base + 2, node.x - g.center.x],
        ];
      if (d === 5) return [[base + 2, 1]];
      return [[base + 3 + (node.id - 1) * 3 + d - 2, 1]];
    }
    function mass(f, w, x, y, j = 0) {
      if (f < 1) return;
      const m = floorMass[f - 1];
      m.w += w;
      m.x += w * x;
      m.y += w * y;
      m.j += j + w * ((x - g.center.x) ** 2 + (y - g.center.y) ** 2);
    }
    function assemble(matrix, local, maps) {
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 12; j++)
          if (local[i][j])
            for (const [ii, ci] of maps[i])
              for (const [jj, cj] of maps[j]) matrix[ii * n + jj] += ci * cj * local[i][j];
    }
    function element(a, b, kind, section) {
      const dx = [b.x - a.x, b.y - a.y, b.z - a.z],
        L = Math.hypot(...dx),
        x = dx.map((v) => v / L);
      const y = kind === 'column' ? [1, 0, 0] : cross([0, 0, 1], x),
        z = cross(x, y),
        R = [x, y, z];
      const bb = section.b,
        hh = section.h,
        large = Math.max(bb, hh),
        small = Math.min(bb, hh);
      const J =
        large *
        small ** 3 *
        (1 / 3 - ((0.21 * small) / large) * (1 - small ** 4 / (12 * large ** 4)));
      const k = stiffness(
        E,
        G,
        bb * hh,
        ((bb * hh ** 3) / 12) * section.factor,
        ((hh * bb ** 3) / 12) * section.factor,
        J * section.factor,
        L,
      );
      const maps = [];
      for (const node of [a, b])
        for (let i = 0; i < 6; i++) {
          const row = [];
          for (let j = 0; j < 3; j++)
            for (const [id, c] of map(node, (i < 3 ? 0 : 3) + j))
              if (Math.abs(R[i % 3][j] * c) > 1e-14) row.push([id, R[i % 3][j] * c]);
          maps.push(row);
        }
      assemble(K, k, maps);
      const e = {
        a,
        b,
        kind,
        L,
        R,
        k,
        maps,
        loads: Array.from({ length: vectors.length }, () => new Float64Array(12)),
      };
      elements.push(e);
      return e;
    }
    function apply(e, index, fl) {
      for (let i = 0; i < 12; i++) {
        e.loads[index][i] += fl[i];
        for (const [id, c] of e.maps[i]) vectors[index][id] += c * fl[i];
      }
    }
    for (let f = 1; f <= p.floors; f++) {
      for (const v of g.nodes) {
        const a = { ...v, z: (f - 1) * p.storyHeight, floor: f - 1 },
          b = { ...v, z: f * p.storyHeight, floor: f };
        const e = element(a, b, 'column', {
          b: p.section.b / 1000,
          h: p.section.h / 1000,
          factor: p.columnFactor,
        });
        const w = ((p.gamma * p.section.b * p.section.h) / 1e6) * e.L,
          fl = new Float64Array(12);
        fl[0] = fl[6] = -w / 2;
        apply(e, 0, fl);
        mass(f, w / 2, v.x, v.y);
        mass(f - 1, w / 2, v.x, v.y);
      }
      for (const { edge, own: w, panels } of beamProfiles) {
        const a = { ...edge.a, z: f * p.storyHeight, floor: f },
          b = { ...edge.b, z: f * p.storyHeight, floor: f };
        const e = element(a, b, 'beam', { b: p.beamB, h: p.beamH, factor: p.beamFactor });
        e.edge = edge;
        apply(
          e,
          0,
          transverseLoad(e.L, () => -w),
        );
        mass(f, w * e.L, (a.x + b.x) / 2, (a.y + b.y) / 2, (w * e.L ** 3) / 12);
        for (const { panel, breaks, width } of panels) {
          apply(
            e,
            0,
            transverseLoad(e.L, (s) => -p.dead * width(s), breaks),
          );
          livePatterns.forEach(([, active], i) => {
            if (active(panel, f))
              apply(
                e,
                i + 1,
                transverseLoad(e.L, (s) => -p.live * width(s), breaks),
              );
          });
        }
      }
      for (const v of g.panels)
        mass(
          f,
          (p.dead + p.seismicLive * p.live) * v.area,
          v.x + v.lx / 2,
          v.y + v.ly / 2,
          ((p.dead + p.seismicLive * p.live) * v.area * (v.lx * v.lx + v.ly * v.ly)) / 12,
        );
    }
    const l = factor(K, n),
      solutions = vectors.map((v) => solve(l, v, n));
    const totalWeight = floorMass.reduce((s, m) => s + m.w, 0);
    floorMass.forEach((m) => {
      m.cx = m.x / m.w;
      m.cy = m.y / m.w;
    });
    function lateral(forces, axis, sign = 1, ax = 1) {
      const f = new Float64Array(n),
        [min, max] = planBounds[axis === 'x' ? 'y' : 'x'],
        dim = max - min;
      floorMass.forEach((m, i) => {
        const o = i * per,
          F = forces[i];
        f[o + (axis === 'x' ? 0 : 1)] = F;
        f[o + 2] =
          F * ((axis === 'x' ? -(m.cy - g.center.y) : m.cx - g.center.x) + sign * 0.05 * dim * ax);
      });
      return { load: f, u: solve(l, f, n) };
    }
    function period(axis) {
      const forces = floorMass.map((m, i) => (m.w * (i + 1)) / p.floors),
        a = lateral(forces, axis, 0, 0);
      let msum = 0;
      floorMass.forEach((m, i) => {
        const k = i * per,
          ux = a.u[k],
          uy = a.u[k + 1],
          r = a.u[k + 2],
          dx = m.cx - g.center.x,
          dy = m.cy - g.center.y;
        msum += (m.w * (ux * ux + uy * uy + 2 * r * (uy * dx - ux * dy)) + m.j * r * r) / 9.80665;
      });
      return 2 * Math.PI * Math.sqrt(msum / dot(a.u, a.load));
    }
    function diaphragmCompliance(cholesky = l) {
      const size = 3 * p.floors;
      const dofs = Array.from({ length: size }, (_, i) => Math.floor(i / 3) * per + (i % 3));
      const matrix = Array.from({ length: size }, () => new Float64Array(size));
      const load = new Float64Array(n);
      for (const [column, dof] of dofs.entries()) {
        load[dof] = 1;
        const u = solve(cholesky, load, n);
        load[dof] = 0;
        for (let row = column; row < size; row++)
          matrix[row][column] = matrix[column][row] = u[dofs[row]];
      }
      return matrix;
    }
    function diaphragmMotion(floorActions, cholesky = l) {
      const load = new Float64Array(n);
      floorActions.forEach((force, i) => load.set(force, i * per));
      return solve(cholesky, load, n);
    }
    function recover(e, u, loadIndex = -1, geometric) {
      const d = e.maps.map((m) => m.reduce((s, [i, c]) => s + c * u[i], 0));
      return localEndForces(e, d, loadIndex, geometric);
    }
    function tangentModel(dead = 1, live = 1) {
      const tangent = new Float64Array(K);
      const geometric = elements.map((e) => {
        const kg = geometricFromGravity(
          e,
          recover(e, solutions[0], 0),
          recover(e, solutions[1], 1),
          dead,
          live,
        );
        assemble(tangent, kg, e.maps);
        return kg;
      });
      const cholesky = factor(tangent, n, true);
      return cholesky ? { tangent, cholesky, geometric } : null;
    }
    function modalTangent() {
      const state = tangentModel();
      return (
        state && {
          geometric: state.geometric,
          diaphragmCompliance: () => diaphragmCompliance(state.cholesky),
          diaphragmMotion: (floorActions) => diaphragmMotion(floorActions, state.cholesky),
        }
      );
    }
    function secondOrderLateral(cases, dead = 1, live = 1) {
      const state = tangentModel(dead, live);
      if (!state) return { status: 'nonPositive' };
      const { tangent, cholesky } = state;
      const responses = [];
      for (const { load } of cases) {
        const u = solve(cholesky, load, n);
        const residual = maxResidual(tangent, u, load);
        const tolerance = 1e-8 * Math.max(1, ...load.map(Math.abs));
        if (!Number.isFinite(residual) || residual > tolerance) return { status: 'equilibrium' };
        responses.push({ u, residual });
      }
      return { status: 'solved', responses };
    }
    function actions(e, u, loadIndex = -1, end = 0) {
      const v = recover(e, u, loadIndex),
        off = end * 6;
      const fg = Array.from({ length: 3 }, (_, j) =>
        e.R.reduce((s, row, k) => s + row[j] * v[off + k], 0),
      );
      const mg = Array.from({ length: 3 }, (_, j) =>
        e.R.reduce((s, row, k) => s + row[j] * v[off + 3 + k], 0),
      );
      return [v[off] * (end ? -1 : 1), mg[0], mg[1], fg[0], fg[1]];
    }
    function beamEnds(lateral) {
      const levels = Array.from({ length: p.floors }, () => ({}));
      for (const e of elements) {
        if (e.kind !== 'beam') continue;
        const actions = (u, index) => {
          const v = recover(e, u, index);
          return {
            reactionA: v[2],
            reactionB: v[8],
            momentA: v[4],
            momentB: -v[10],
          };
        };
        const [dead, ...patterns] = solutions.map(actions);
        levels[e.a.floor - 1][e.edge.id] = {
          dead,
          live: patterns[0],
          patterns,
          ...(lateral && {
            ex: lateral.x.map(({ u }) => actions(u)),
            ey: lateral.y.map(({ u }) => actions(u)),
          }),
        };
      }
      return levels;
    }
    const residual = maxResidual(K, solutions[0], vectors[0]);
    const gravityBase = elements
      .filter((e) => e.kind === 'column' && e.a.floor === 0)
      .reduce((s, e) => s + actions(e, solutions[0], 0)[0], 0);
    const surfaceDead = g.area * p.dead,
      floorLive = g.area * p.live,
      beamDead = beamProfiles.reduce((sum, { edge, own }) => sum + edge.length * own, 0),
      columnStorey = ((g.nodes.length * p.gamma * p.section.b * p.section.h) / 1e6) * p.storyHeight,
      expectedDead = p.floors * (surfaceDead + beamDead + columnStorey);
    const gravity = {
      surfaceDead,
      beamDead,
      floorLive,
      liveForSeismicWeight: p.seismicLive * floorLive,
      baseColumnWeight: columnStorey / 2,
      totalDead: expectedDead,
      totalLive: p.floors * floorLive,
      levels: floorMass.map(({ w }, index) => ({
        floor: index + 1,
        columnWeight: index === p.floors - 1 ? columnStorey / 2 : columnStorey,
        seismicWeight: w,
      })),
    };
    return {
      n,
      per,
      elements,
      floorMass,
      planBounds,
      totalWeight,
      gravity,
      solutions,
      period,
      diaphragmCompliance,
      diaphragmMotion,
      modalTangent,
      recover,
      lateral,
      secondOrderLateral,
      actions,
      beamEnds,
      checks: { residual, gravityBase, expectedDead, gravityError: gravityBase - expectedDead },
    };
  }
  const api = Object.freeze({
    stiffness,
    geometricStiffness,
    geometricFromGravity,
    fullEndForces,
    factor,
    solve,
    transverseLoad,
    beamLoads,
    beamLoadPoints,
    beamResponse,
    beamResponseBalanced,
    beamCombinations,
    gravityCases,
    livePatterns,
    build,
  });
  root.EspectraFrame = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
