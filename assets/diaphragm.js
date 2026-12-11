(function (root) {
  'use strict';

  const gauss = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const target = 0.9;
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

  function validate(input) {
    const properties = {};
    for (const key of ['a11', 'a22', 'a12', 'a66']) {
      const value = input?.[key];
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value > 100000 ||
        (key === 'a12' ? value < 0 : value <= 0)
      )
        throw new Error('Ingresa rigideces de membrana válidas en MN/m.');
      properties[key] = value;
    }
    const { a11, a22, a12, a66 } = properties;
    if (a12 >= Math.sqrt(a11 * a22))
      throw new Error('A₁₂ debe ser menor que √(A₁₁ × A₂₂) para una membrana estable.');
    return { a11, a22, a12, a66 };
  }

  function example(project) {
    const thickness = 0.06;
    const modulus = 4700 * Math.sqrt(project.fc);
    const v = project.poisson;
    const a11 = (modulus * thickness) / (1 - v * v);
    return { thickness, a11, a22: a11, a12: v * a11, a66: (modulus * thickness) / (2 * (1 + v)) };
  }

  function panelMatrices(lx, ly, properties, surfaceMass) {
    const { a11, a22, a12, a66 } = properties;
    const k = Array.from({ length: 8 }, () => new Float64Array(8));
    const m = Array.from({ length: 4 }, () => new Float64Array(4));
    const jacobian = (lx * ly) / 4;
    for (const r of gauss)
      for (const s of gauss) {
        const shape = corners.map(([x, y]) => ((1 + x * r) * (1 + y * s)) / 4);
        const strains = corners.flatMap(([x, y]) => {
          const dx = (x * (1 + y * s)) / (2 * lx);
          const dy = (y * (1 + x * r)) / (2 * ly);
          return [
            [dx, 0, dy],
            [0, dy, dx],
          ];
        });
        for (const [i, [ex, ey, gxy]] of strains.entries())
          for (const [j, [fx, fy, hxy]] of strains.entries())
            k[i][j] +=
              1000 *
              jacobian *
              (a11 * ex * fx + a22 * ey * fy + a12 * (ex * fy + ey * fx) + a66 * gxy * hxy);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) m[i][j] += surfaceMass * jacobian * shape[i] * shape[j];
      }
    return { k, m };
  }

  function band(size, width) {
    const stride = width + 1;
    const values = new Float64Array(size * stride);
    const position = (i, j) => i * stride + i - j;
    function add(i, j, value) {
      if (i < 0 || j < 0 || i < j) return;
      if (i - j > width) throw new Error('Índices incompatibles en la matriz del diafragma.');
      values[position(i, j)] += value;
    }
    function multiply(u) {
      const v = new Float64Array(size);
      for (let i = 0; i < size; i++) {
        const row = position(i, i);
        v[i] += values[row] * u[i];
        for (let offset = 1; offset <= Math.min(width, i); offset++) {
          const value = values[row + offset];
          const j = i - offset;
          v[i] += value * u[j];
          v[j] += value * u[i];
        }
      }
      return v;
    }
    function factor(allowNonPositive = false) {
      const triangular = values.slice();
      for (let i = 0; i < size; i++)
        for (let j = Math.max(0, i - width); j <= i; j++) {
          const entry = position(i, j);
          let value = triangular[entry];
          for (let k = Math.max(0, i - width); k < j; k++)
            value -= triangular[position(i, k)] * triangular[position(j, k)];
          if (i !== j) triangular[entry] = value / triangular[position(j, j)];
          else {
            if (!(value > 1e-8) || !Number.isFinite(value)) {
              if (allowNonPositive) return null;
              throw new Error('La rigidez del modelo flexible no es definida positiva.');
            }
            triangular[entry] = Math.sqrt(value);
          }
        }
      return (load) => {
        const u = Float64Array.from(load);
        for (let i = 0; i < size; i++) {
          for (let j = Math.max(0, i - width); j < i; j++)
            u[i] -= triangular[position(i, j)] * u[j];
          u[i] /= triangular[position(i, i)];
        }
        for (let i = size - 1; i >= 0; i--) {
          for (let j = i + 1; j < Math.min(size, i + width + 1); j++)
            u[i] -= triangular[position(j, i)] * u[j];
          u[i] /= triangular[position(i, i)];
        }
        return u;
      };
    }
    return { add, multiply, factor };
  }

  function assemble(project, geometry, rigid, properties) {
    const { G } = root.NSR;
    const per = 6 * geometry.nodes.length;
    const size = per * project.floors;
    const k = band(size, per + 5);
    const m = band(size, per - 1);
    const dof = (floor, id, axis = 0) => (floor - 1) * per + (id - 1) * 6 + axis;
    const nodes = new Map(geometry.nodes.map(({ key, id }) => [key, id]));
    const surfaceMass = (project.dead + project.seismicLive * project.live) / G;
    for (const panel of geometry.panels) {
      const membrane = panelMatrices(panel.lx, panel.ly, properties, surfaceMass);
      const ids = panel.keys.map((key) => nodes.get(key));
      for (let floor = 1; floor <= project.floors; floor++) {
        const offsets = ids.map((id) => dof(floor, id));
        offsets.forEach((a, i) =>
          offsets.forEach((b, j) => {
            for (let x = 0; x < 2; x++) {
              m.add(a + x, b + x, membrane.m[i][j]);
              for (let y = 0; y < 2; y++) k.add(a + x, b + y, membrane.k[2 * i + x][2 * j + y]);
            }
          }),
        );
      }
    }
    function addElement({ a, b, R }, local) {
      const offsets = [dof(a.floor, a.id), dof(b.floor, b.id)];
      for (let i = 0; i < 12; i++) {
        const first = Math.floor(i / 6);
        const aDof = offsets[first] + (i % 6);
        for (let j = 0; j < 12; j++) {
          const second = Math.floor(j / 6);
          const bDof = offsets[second] + (j % 6);
          if (aDof < bDof || bDof < 0) continue;
          let value = 0;
          const row = i - (i % 3),
            column = j - (j % 3);
          for (let u = 0; u < 3; u++)
            for (let v = 0; v < 3; v++)
              value += R[u][i % 3] * local[row + u][column + v] * R[v][j % 3];
          k.add(aDof, bDof, value);
        }
      }
    }
    for (const e of rigid.elements) {
      const { a, b, kind, L } = e;
      addElement(e, e.k);
      const offsets = [dof(a.floor, a.id), dof(b.floor, b.id)];
      if (kind === 'column') {
        const half = (project.gamma * project.section.b * project.section.h * L) / (2e6 * G);
        for (const offset of offsets)
          if (offset >= 0)
            for (let axis = 0; axis < 2; axis++) m.add(offset + axis, offset + axis, half);
      } else {
        const sixth =
          (project.gamma * project.beamB * (project.beamH - project.slabEquivalent) * L) / (6 * G);
        for (let axis = 0; axis < 2; axis++) {
          const [left, right] = offsets.map((offset) => offset + axis);
          m.add(left, left, 2 * sixth);
          m.add(right, right, 2 * sixth);
          m.add(Math.max(left, right), Math.min(left, right), sixth);
        }
      }
    }
    return { size, per, mass: m.multiply, factor: k.factor, addElement };
  }

  function gravityMotion(elements, caseIndex, size, per, solve) {
    const load = new Float64Array(size);
    for (const e of elements)
      [e.a, e.b].forEach(({ floor, id }, end) => {
        if (!floor) return;
        const offset = (floor - 1) * per + (id - 1) * 6;
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 3; j++)
            load[offset + i - (i % 3) + j] += e.R[i % 3][j] * e.loads[caseIndex][6 * end + i];
      });
    return solve(load);
  }

  function analyze(
    project,
    geometry,
    rigid,
    spectrum,
    cap,
    input,
    includeMotion = false,
    includeGravity = false,
    secondOrder = false,
    minimumModes = 0,
  ) {
    const properties = validate(input);
    const { G, atPeriod } = root.NSR;
    const M = root.EspectraModal;
    const { size, per, mass, factor, addElement } = assemble(project, geometry, rigid, properties);
    const elastic = factor();
    const gravity =
      includeGravity || secondOrder
        ? Array.from({ length: includeGravity ? rigid.solutions.length : 2 }, (_, i) =>
            gravityMotion(rigid.elements, i, size, per, elastic),
          )
        : null;
    let solve = elastic,
      geometric;
    if (secondOrder) {
      const { fullEndForces, geometricFromGravity } = root.EspectraFrame;
      geometric = rigid.elements.map((e) => {
        const kg = geometricFromGravity(
          e,
          fullEndForces(e, gravity[0], per, 0),
          fullEndForces(e, gravity[1], per, 1),
        );
        addElement(e, kg);
        return kg;
      });
      solve = factor(true);
      if (!solve) return { nonPositive: true };
    }
    const ux = Float64Array.from({ length: size }, (_, i) => +(i % 6 === 0));
    const uy = Float64Array.from({ length: size }, (_, i) => +(i % 6 === 1));
    const mx = mass(ux),
      my = mass(uy);
    const centerWeights = includeMotion
      ? Array.from({ length: project.floors }, (_, floor) =>
          geometry.nodes.map(
            ({ id }) => (mx[floor * per + (id - 1) * 6] * G) / rigid.floorMass[floor].w,
          ),
        )
      : null;
    const referenceMass = rigid.totalWeight / G;
    const inertia = Float64Array.from({ length: size }, (_, i) => {
      const node = geometry.nodes[Math.floor((i % per) / 6)];
      return i % 6 === 0
        ? geometry.center.y - node.y
        : i % 6 === 1
          ? node.x - geometry.center.x
          : 0;
    });
    const rotational = mass(inertia);
    for (let floor = 0; floor < project.floors; floor++) {
      const start = floor * per,
        end = start + per;
      const wx = mx.slice(start, end);
      const actual = [
        wx.reduce((sum, w) => sum + w, 0),
        0,
        0,
        dot(inertia.subarray(start, end), rotational.subarray(start, end)),
      ];
      wx.forEach((w, i) => {
        const node = geometry.nodes[Math.floor(i / 6)];
        actual[1] += w * node.x;
        actual[2] += w * node.y;
      });
      const { w, cx, cy, j } = rigid.floorMass[floor];
      const expected = [w / G, (w * cx) / G, (w * cy) / G, j / G];
      if (
        actual.some((value, i) => Math.abs(value - expected[i]) > 1e-9 * Math.max(1, expected[i]))
      )
        throw new Error('La masa, su centro o su inercia difieren entre los dos modelos.');
    }
    if (Math.abs(dot(uy, my) / referenceMass - 1) > 1e-9)
      throw new Error('La masa de traslación en Y difiere del pórtico.');
    const basis = [],
      weighted = [],
      images = [];
    function append(vector) {
      for (let pass = 0; pass < 2; pass++)
        basis.forEach((mode, j) => {
          const scale = dot(vector, weighted[j]);
          for (let i = 0; i < size; i++) vector[i] -= scale * mode[i];
        });
      const mv = mass(vector);
      const norm = Math.sqrt(dot(vector, mv));
      if (!(norm > 1e-11)) return;
      basis.push(vector.map((v) => v / norm));
      weighted.push(mv.map((v) => v / norm));
    }
    append(solve(mx));
    append(solve(my));
    append(solve(mass(ux.map((_, i) => (i % 6 < 2 ? Math.sin((i + 1) * 2.39) : 0)))));
    const rms = (v) => Math.sqrt(Math.max(0, dot(v, mass(v))));
    const maxDimension = Math.min(size / 3, 120);
    for (let step = 0; step < maxDimension && step < basis.length; step++) {
      images.push(solve(weighted[step]));
      if (basis.length < maxDimension) append(images[step].slice());
      const n = images.length;
      if (n < basis.length && n < maxDimension && n % 18 !== 0) continue;
      const reduced = Array.from({ length: n }, (_, i) =>
        Float64Array.from({ length: n }, (_, j) =>
          i <= j ? dot(weighted[i], images[j]) : dot(weighted[j], images[i]),
        ),
      );
      const modes = [],
        converged = [];
      for (const { value, vector } of M.symmetricModes(reduced)) {
        if (!(value > 0)) break;
        const shape = new Float64Array(size),
          residual = new Float64Array(size);
        vector.forEach((weight, j) => {
          for (let i = 0; i < size; i++) {
            shape[i] += weight * basis[j][i];
            residual[i] += weight * (images[j][i] - value * basis[j][i]);
          }
        });
        if (rms(residual) / value > 1e-6) break;
        const period = 2 * Math.PI * Math.sqrt(value);
        const gammaX = dot(shape, mx),
          gammaY = dot(shape, my);
        if (includeMotion) converged.push(shape);
        modes.push({
          index: modes.length + 1,
          period,
          sa: atPeriod(period, spectrum).sa,
          x: { effective: gammaX ** 2, gamma: gammaX },
          y: { effective: gammaY ** 2, gamma: gammaY },
          shapes: Array.from({ length: project.floors }, (_, floor) =>
            geometry.nodes.map(({ id }) => {
              const i = floor * per + (id - 1) * 6;
              return { ux: shape[i], uy: shape[i + 1] };
            }),
          ),
        });
      }
      const selected = M.combine(modes, referenceMass);
      if (!selected || (modes.length < minimumModes && n < maxDimension && n < basis.length))
        continue;
      converged.forEach((shape, i) => {
        const weightedShape = mass(shape);
        const floors = Array.from({ length: project.floors }, (_, floor) => {
          const offset = floor * per;
          const force = [0, 0];
          for (let j = offset; j < offset + per; j += 6) {
            force[0] += weightedShape[j];
            force[1] += weightedShape[j + 1];
          }
          return force;
        });
        modes[i].motion = { floors, displacement: solve(weightedShape) };
      });
      const period = Math.min(modes[0].period, cap);
      return {
        modes,
        selected,
        properties,
        mass: referenceMass,
        coverageTarget: target,
        ...(includeMotion && { centerWeights }),
        ...(includeGravity && { gravity }),
        ...(geometric && { geometric }),
        reference: { period, shear: atPeriod(period, spectrum).sa * rigid.totalWeight },
      };
    }
    throw new Error(
      'La extracción de modos no verificó el 90 % de masa en ambos ejes con estas rigideces.',
    );
  }

  const api = Object.freeze({ analyze, validate, example, panelMatrices });
  root.EspectraDiaphragm = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
