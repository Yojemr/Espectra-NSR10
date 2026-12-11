(function (root) {
  'use strict';
  const coverageTarget = 0.9;

  function symmetricModes(matrix) {
    const n = matrix.length;
    const a = matrix.map((row) => Float64Array.from(row));
    const vectors = Array.from({ length: n }, (_, i) =>
      Float64Array.from({ length: n }, (__, j) => +(i === j)),
    );
    const tolerance = 1e-13 * Math.max(...a.map((row, i) => Math.abs(row[i])));
    for (let sweep = 0; sweep < 60; sweep++) {
      let changed = false;
      for (let i = 0; i < n - 1; i++)
        for (let j = i + 1; j < n; j++) {
          const entry = a[i][j];
          if (Math.abs(entry) <= tolerance) continue;
          changed = true;
          const tau = (a[j][j] - a[i][i]) / (2 * entry);
          const t = (tau < 0 ? -1 : 1) / (Math.abs(tau) + Math.hypot(1, tau));
          const c = 1 / Math.hypot(1, t),
            s = t * c;
          a[i][i] -= t * entry;
          a[j][j] += t * entry;
          a[i][j] = a[j][i] = 0;
          for (let k = 0; k < n; k++) {
            if (k !== i && k !== j) {
              const x = a[k][i],
                y = a[k][j];
              a[k][i] = a[i][k] = c * x - s * y;
              a[k][j] = a[j][k] = s * x + c * y;
            }
            const x = vectors[k][i],
              y = vectors[k][j];
            vectors[k][i] = c * x - s * y;
            vectors[k][j] = s * x + c * y;
          }
        }
      if (!changed)
        return a
          .map((row, i) => ({ value: row[i], vector: vectors.map((v) => v[i]) }))
          .sort((x, y) => y.value - x.value);
    }
    throw new Error('El cálculo de los modos superó el límite de convergencia.');
  }

  function massWeightedCompliance(compliance, floors) {
    const blocks = floors.map(({ mass, dx, dy, inertia }) => {
      const scale = Math.sqrt(mass);
      return [
        [scale, 0, -dy * scale],
        [0, scale, dx * scale],
        [0, 0, Math.sqrt(inertia)],
      ];
    });
    const n = compliance.length;
    const result = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        const row = i - (i % 3),
          column = j - (j % 3);
        const left = blocks[row / 3][i % 3],
          right = blocks[column / 3][j % 3];
        let entry = 0;
        for (let k = 0; k < 3; k++)
          for (let l = 0; l < 3; l++) entry += left[k] * compliance[row + k][column + l] * right[l];
        result[i][j] = result[j][i] = entry;
      }
    return result;
  }

  function correlation(periodA, periodB, damping = 0.05) {
    const r = Math.min(periodA, periodB) / Math.max(periodA, periodB);
    const z = damping ** 2;
    return (8 * z * (1 + r) * r ** 1.5) / ((1 - r * r) ** 2 + 4 * z * r * (1 + r) ** 2);
  }

  function properties(compliance, floors, spectrumAt) {
    const eigensystem = symmetricModes(massWeightedCompliance(compliance, floors));
    const mass = floors.reduce((sum, level) => sum + level.mass, 0);
    const at = (eigenvector, axis) =>
      floors.reduce((sum, { mass }, i) => sum + Math.sqrt(mass) * eigenvector[3 * i + axis], 0);
    const modes = eigensystem.map(({ value, vector }, i) => {
      if (!(value > 0) || !Number.isFinite(value))
        throw new Error('El modelo presenta un período modal indeterminado.');
      const period = 2 * Math.PI * Math.sqrt(value);
      const sa = spectrumAt(period);
      const gammaX = at(vector, 0),
        gammaY = at(vector, 1);
      const shapes = floors.map(({ mass, inertia, dx, dy }, i) => {
        const rz = vector[3 * i + 2] / Math.sqrt(inertia);
        return {
          ux: vector[3 * i] / Math.sqrt(mass) + dy * rz,
          uy: vector[3 * i + 1] / Math.sqrt(mass) - dx * rz,
          rz,
        };
      });
      return {
        index: i + 1,
        period,
        sa,
        shapes,
        x: { effective: gammaX ** 2, gamma: gammaX },
        y: { effective: gammaY ** 2, gamma: gammaY },
      };
    });
    const selected = combine(modes, mass);
    for (const axis of ['x', 'y'])
      if (Math.abs(modes.at(-1)[axis].accumulated - 1) > 1e-8)
        throw new Error(
          'La suma de masas modales efectivas no cierra en el eje ' + axis.toUpperCase(),
        );
    return { modes, selected, mass };
  }

  function combine(modes, mass) {
    for (const axis of ['x', 'y']) {
      let accumulated = 0,
        sumCqc = 0;
      modes.forEach((mode, i) => {
        const data = mode[axis];
        data.part = data.effective / mass;
        accumulated += data.part;
        data.accumulated = accumulated;
        data.shear = data.effective * mode.sa * root.NSR.G;
        sumCqc += data.shear * data.shear;
        for (let j = 0; j < i; j++)
          sumCqc +=
            2 * correlation(mode.period, modes[j].period) * data.shear * modes[j][axis].shear;
        data.combined = Math.sqrt(sumCqc);
      });
    }
    let selected =
      modes.findIndex(
        ({ x, y }) => x.accumulated >= coverageTarget && y.accumulated >= coverageTarget,
      ) + 1;
    while (
      selected > 0 &&
      selected < modes.length &&
      Math.abs(modes[selected].period / modes[selected - 1].period - 1) < 1e-8
    )
      selected++;
    return selected;
  }

  function analyze(model, geometry, spectrum, cap, includeMotion = false, tangent = null) {
    const floors = model.floorMass.map((level) => {
      const mass = level.w / root.NSR.G,
        dx = level.cx - geometry.center.x,
        dy = level.cy - geometry.center.y;
      const inertia = level.j / root.NSR.G - mass * (dx * dx + dy * dy);
      if (!(mass > 0 && inertia > 0))
        throw new Error('La masa o inercia del diafragma no es positiva.');
      return { mass, dx, dy, inertia };
    });
    const spectrumAt = (period) => root.NSR.atPeriod(period, spectrum).sa;
    const stiffness = tangent ?? model;
    const result = properties(stiffness.diaphragmCompliance(), floors, spectrumAt);
    if (includeMotion)
      for (const mode of result.modes) {
        const weights = mode.shapes.map(({ ux, uy, rz }, i) => {
          const { mass, inertia, dx, dy } = floors[i];
          const fx = mass * (ux - dy * rz),
            fy = mass * (uy + dx * rz);
          return [fx, fy, dx * fy - dy * fx + inertia * rz];
        });
        mode.motion = { floors: weights, displacement: stiffness.diaphragmMotion(weights) };
      }
    const period = Math.min(result.modes[0].period, cap);
    const reference = { period, shear: spectrumAt(period) * model.totalWeight };
    return {
      ...result,
      reference,
      coverageTarget,
      ...(tangent && { geometric: tangent.geometric }),
    };
  }

  const api = Object.freeze({ analyze, properties, correlation, symmetricModes, combine });
  root.EspectraModal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
