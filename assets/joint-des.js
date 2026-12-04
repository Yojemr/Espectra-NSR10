(function (root) {
  'use strict';

  const phi = 0.85;
  const signs = [
    ['negative', 'positive'],
    ['positive', 'negative'],
  ];

  function geometry(project, layout) {
    const node = layout.nodes.find((entry) => entry.id === project.selectedColumn);
    const { b, h } = project.section;
    const beamWidth = project.beamB * 1000;
    const columnWidth = { x: h, y: b };
    const columnDepth = { x: b, y: h };
    const faces = { x: [null, null], y: [null, null] };
    for (const edge of layout.beams) {
      if (edge.a.key !== node.key && edge.b.key !== node.key) continue;
      const other = edge.a.key === node.key ? edge.b : edge.a;
      const axis = other.x === node.x ? 'y' : 'x';
      const side = other[axis] < node[axis] ? 0 : 1;
      const saved = root.EspectraBeamFlexure.savedFace(project, edge, node.key);
      const capacity = saved?.capacity;
      const force = (area) => (1.25 * project.fy * area) / 1000;
      faces[axis][side] = {
        label: other.label,
        covers: beamWidth >= 0.75 * columnWidth[axis],
        positive: capacity ? force(capacity.section.bottom.area) : null,
        negative: capacity
          ? force(capacity.section.top.area + (capacity.slab?.row?.area ?? 0))
          : null,
      };
    }
    const covered = Object.values(faces)
      .flat()
      .filter((face) => face?.covers).length;
    const opposite = Object.values(faces).some((pair) => pair.every((face) => face?.covers));
    const coefficient = covered === 4 ? 1.7 : covered === 3 || opposite ? 1.2 : 1;
    const axes = Object.fromEntries(
      ['x', 'y'].map((axis) => {
        const depth = columnDepth[axis];
        const width = Math.min(columnWidth[axis], beamWidth + depth);
        const area = width * depth;
        const nominal = (coefficient * Math.sqrt(project.fc) * area) / 1000;
        const pair = faces[axis];
        const beamForces = signs.map(([left, right]) => {
          const forces = [pair[0] ? pair[0][left] : 0, pair[1] ? pair[1][right] : 0];
          return forces.some((value) => value === null) ? null : forces[0] + forces[1];
        });
        return [axis, { width, depth, area, nominal, design: phi * nominal, beamForces }];
      }),
    );
    return { node, faces, covered, coefficient, axes };
  }

  function check(model, detail, input) {
    const { confirmsGeometry, confirmsHoops, spacing, shear, source } = input;
    const axes = Object.fromEntries(
      Object.entries(model.axes).map(([axis, section]) => {
        const cases = section.beamForces.map((beamForce, i) => {
          const column = shear[axis][i];
          const demand =
            confirmsGeometry && source && Number.isFinite(beamForce) && Number.isFinite(column)
              ? Math.abs(beamForce - column)
              : null;
          return {
            beamForce,
            column,
            demand,
            ratio: demand === null ? null : demand / section.design,
          };
        });
        return [axis, { ...section, cases }];
      }),
    );
    const full = model.covered === 4;
    const factor = full ? 0.5 : 1;
    const spacingLimit = full ? 150 : detail.endLimit;
    const ready = confirmsGeometry && confirmsHoops && spacing >= 1 && spacing <= 2000;
    const limits = [
      { key: 'spacing', provided: spacing, limit: spacingLimit, pass: spacing <= spacingLimit },
      { key: 'hx', provided: detail.hx, limit: 350, pass: detail.hx <= 350 },
      ...['X', 'Y'].map((axis) => {
        const limit = ready ? detail['required' + axis] * factor * spacing : null;
        const provided = detail['av' + axis];
        return { key: 'ash' + axis, provided, limit, pass: limit !== null && provided >= limit };
      }),
    ].map((entry) => ({ ...entry, pass: ready ? entry.pass : null }));
    return { axes, full, factor, limits };
  }

  const api = Object.freeze({ geometry, check, phi });
  root.EspectraJointDES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
