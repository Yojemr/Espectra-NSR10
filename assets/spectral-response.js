(function (root) {
  'use strict';

  const axes = ['x', 'y'];
  function combiner(periods) {
    const weights = periods.map((period, i) =>
      periods.slice(0, i).map((other) => 2 * root.EspectraModal.correlation(period, other)),
    );
    return (values) => {
      let result = 0;
      for (let i = 0; i < values.length; i++) {
        let cross = 0;
        for (let j = 0; j < i; j++) cross += weights[i][j] * values[j];
        result += values[i] * (values[i] + cross);
      }
      return Math.sqrt(Math.max(0, result));
    };
  }

  function spatial(project, geometry, frame, modal, count, flexible, includeGravity = false) {
    if (!Number.isInteger(count) || count < 1 || count > modal.modes.length)
      throw new Error('El número de modos está fuera del intervalo calculado.');
    const modes = modal.modes.slice(0, count);
    const combine = combiner(modes.map(({ period }) => period));
    const active = modes.at(-1);
    const sufficient = axes.every((axis) => active[axis].accumulated >= modal.coverageTarget);
    const per = flexible ? 6 * geometry.nodes.length : frame.per;
    const index = (floor, id, dof) => (floor - 1) * per + (id - 1) * 6 + dof;

    function displacement(u, node, floor, axis) {
      if (!floor) return 0;
      if (flexible) return u[index(floor, node.id, axis)];
      const offset = (floor - 1) * per;
      const lever = axis ? node.x - geometry.center.x : geometry.center.y - node.y;
      return u[offset + axis] + u[offset + 2] * lever;
    }

    const endForces = flexible
      ? (e, u, loadIndex, geometric) =>
          root.EspectraFrame.fullEndForces(e, u, per, loadIndex, geometric)
      : frame.recover;

    function center(u, floor, axis) {
      if (!floor) return 0;
      if (!flexible) {
        const level = frame.floorMass[floor - 1];
        return displacement(u, { x: level.cx, y: level.cy }, floor, axis);
      }
      return geometry.nodes.reduce(
        (sum, point, i) =>
          sum + modal.centerWeights[floor - 1][i] * displacement(u, point, floor, axis),
        0,
      );
    }

    const loadCases = modes.map((mode) => {
      const u = mode.motion.displacement;
      const forces = frame.elements.map((e, i) => endForces(e, u, -1, modal.geometric?.[i]));
      const inertial = [0, 0];
      for (const floor of mode.motion.floors) {
        inertial[0] += floor[0];
        inertial[1] += floor[1];
      }
      const reactions = [0, 0];
      frame.elements.forEach((e, i) => {
        if (e.a.floor !== 0) return;
        for (let j = 0; j < 3; j++) {
          reactions[0] += e.R[j][0] * forces[i][j];
          reactions[1] += e.R[j][1] * forces[i][j];
        }
      });
      if (
        reactions.some(
          (v, i) =>
            Math.abs(v + inertial[i]) > 1e-7 * Math.max(1, Math.abs(v), Math.abs(inertial[i])),
        )
      )
        throw new Error('La suma de reacciones no equilibra las fuerzas de inercia modal.');
      const shear = mode.motion.floors.map(() => [0, 0]);
      const sum = [0, 0];
      for (let i = shear.length - 1; i >= 0; i--)
        for (const j of [0, 1]) {
          sum[j] += mode.motion.floors[i][j];
          shear[i][j] = sum[j];
        }
      return { mode, u, forces, shear };
    });

    const results = Object.fromEntries(
      axes.map((axis, j) => {
        const scale = modes.map((mode) => mode[axis].gamma * mode.sa * root.NSR.G);
        const response = (value) => combine(loadCases.map((c, i) => scale[i] * value(c)));
        const floors = Array.from({ length: project.floors }, (_, i) => {
          const floor = i + 1;
          let maximumDisplacement = 0,
            drift = 0,
            node = geometry.nodes[0].label;
          for (const point of geometry.nodes) {
            const at = (c) => displacement(c.u, point, floor, j);
            const delta = response((c) => at(c) - displacement(c.u, point, floor - 1, j));
            maximumDisplacement = Math.max(maximumDisplacement, response(at));
            if (delta > drift) {
              drift = delta;
              node = point.label;
            }
          }
          return {
            floor,
            node,
            displacement: maximumDisplacement,
            drift: drift / project.storyHeight,
            centerDrift:
              response(({ u }) => center(u, floor, j) - center(u, floor - 1, j)) /
              project.storyHeight,
            force: response(({ mode }) => mode.motion.floors[i][j]),
            shear: response((c) => c.shear[i][j]),
          };
        });
        const base = active[axis].combined;
        if (Math.abs(floors[0].shear - base) > 1e-8 * Math.max(1, base))
          throw new Error('El cortante combinado en la base no coincide con las fuerzas por piso.');
        const factors = Object.fromEntries(
          [80, 90].map((threshold) => [
            threshold,
            sufficient && base > 0
              ? Math.max(1, (modal.reference.shear * threshold) / (100 * base))
              : null,
          ]),
        );
        return [
          axis,
          {
            floors,
            base,
            factors,
            coverage: active[axis].accumulated,
            ends: frame.elements.map((_, i) =>
              Array.from({ length: 12 }, (__, k) => response((c) => c.forces[i][k])),
            ),
          },
        ];
      }),
    );
    const members = frame.elements.map((e) => ({
      floor: e.b.floor,
      kind: e.kind,
      a: e.a.label,
      b: e.b.label,
    }));
    const gravity = includeGravity
      ? (flexible ? modal.gravity : frame.solutions).map((u, loadIndex) =>
          frame.elements.map((e) => endForces(e, u, loadIndex)),
        )
      : null;
    if (gravity) {
      const supports = frame.elements.flatMap((e, i) => (e.a.floor === 0 ? [[e, i]] : []));
      gravity.forEach((forces, loadIndex) => {
        let sum = 0,
          expected = 0;
        for (const [element, i] of supports) {
          sum += forces[i][0];
          expected += frame.recover(element, frame.solutions[loadIndex], loadIndex)[0];
        }
        if (Math.abs(sum - expected) > 1e-8 * Math.max(1, Math.abs(expected)))
          throw new Error(
            'La respuesta gravitacional no satisface el equilibrio de las reacciones.',
          );
      });
    }
    return {
      count,
      sufficient,
      results,
      members,
      period: modal.modes[0].period,
      reference: modal.reference.shear,
      ...(gravity && { gravity, patterns: root.EspectraFrame.livePatterns.map(([name]) => name) }),
    };
  }

  const api = Object.freeze({ spatial, combiner });
  root.EspectraSpectralResponse = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
