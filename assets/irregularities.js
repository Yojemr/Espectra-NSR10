(function (root) {
  'use strict';

  function torsionType(ratio) {
    if (ratio > 1.4) return '1bP';
    if (ratio > 1.2) return '1aP';
    return null;
  }

  function footprint(panels, x, y) {
    const i0 = Math.min(...panels.map(({ i }) => i)),
      i1 = Math.max(...panels.map(({ i }) => i)) + 1,
      j0 = Math.min(...panels.map(({ j }) => j)),
      j1 = Math.max(...panels.map(({ j }) => j)) + 1;
    const occupied = new Set(panels.map(({ i, j }) => `${i}:${j}`));
    const gaps = [];
    for (let i = i0; i < i1; i++)
      for (let j = j0; j < j1; j++) if (!occupied.has(`${i}:${j}`)) gaps.push({ i, j });
    const gross = (x[i1] - x[i0]) * (y[j1] - y[j0]);
    const gapFraction =
      gaps.reduce((sum, { i, j }) => sum + (x[i + 1] - x[i]) * (y[j + 1] - y[j]), 0) / gross;
    if (gaps.every(({ i, j }) => i > i0 && i < i1 - 1 && j > j0 && j < j1 - 1))
      return { gapFraction, corner: null, complex: false };
    const a = Math.min(...gaps.map(({ i }) => i)),
      b = Math.max(...gaps.map(({ i }) => i)) + 1,
      c = Math.min(...gaps.map(({ j }) => j)),
      d = Math.max(...gaps.map(({ j }) => j)) + 1;
    if (
      gaps.length !== (b - a) * (d - c) ||
      (a !== i0 && b !== i1) ||
      (c !== j0 && d !== j1) ||
      (a === i0 && b === i1) ||
      (c === j0 && d === j1)
    )
      return { gapFraction: null, corner: null, complex: true };
    const dx = x[b] - x[a],
      dy = y[d] - y[c];
    return {
      gapFraction,
      corner: {
        dx,
        dy,
        rx: dx / (x[i1] - x[i0]),
        ry: dy / (y[j1] - y[j0]),
        grid: `${(a === i0 ? b : a) + 1}${String.fromCharCode(65 + (c === j0 ? d : c))}`,
      },
      complex: false,
    };
  }

  function adjacentMass(weights) {
    let greatest = null;
    for (let i = 0; i < weights.length; i++)
      for (const neighbor of [i - 1, i + 1]) {
        if (neighbor < 0 || neighbor >= weights.length) continue;
        if (neighbor === weights.length - 1 && weights[neighbor] < weights[i]) continue;
        const ratio = weights[i] / weights[neighbor];
        if (greatest === null || ratio > greatest.ratio)
          greatest = { ratio, floor: i + 1, neighbor: neighbor + 1 };
      }
    return greatest;
  }

  function assess(p, g, storeys, hazard, periods, tc) {
    const plan = footprint(g.panels, p.x, p.y);
    const torsion = ['x', 'y'].flatMap((axis) =>
      storeys[axis].map(({ floor, torsion }) => {
        const governing = torsion.reduce((a, b) => (b.ratio > a.ratio ? b : a));
        return { axis, floor, ...governing, code: torsionType(governing.ratio) };
      }),
    );
    const mass = adjacentMass(storeys.x.map(({ w }) => w));
    const no = 'clear',
      yes = 'detected',
      pending = 'pending',
      partial = 'partial',
      na = 'na';
    const corner = plan.corner;
    const getTorsion = (code) => torsion.filter((row) => row.code === code);
    const multi = p.floors > 1;
    const floorCheck = multi ? pending : na;
    const limitedLow = hazard === 'Baja' && ['I', 'II'].includes(p.site.group);
    const limitedMid = hazard === 'Intermedia' && p.site.group === 'I';
    const low = new Set(['1aP', '1bP', '5aA', '5bA']);
    const intermediate = new Set(['1aP', '1bP', '3P', '4P', '4A', '5aA', '5bA']);
    const criteria = [
      ['1aP', 'Irregularidad torsional', 0.9, getTorsion('1aP').length ? yes : no],
      ['1bP', 'Irregularidad torsional extrema', 0.8, getTorsion('1bP').length ? yes : no],
      [
        '2P',
        'Retrocesos en esquinas',
        0.9,
        plan.complex ? pending : corner?.rx > 0.15 && corner.ry > 0.15 ? yes : no,
      ],
      [
        '3P',
        'Discontinuidades del diafragma',
        0.9,
        plan.gapFraction === null ? pending : plan.gapFraction > 0.5 ? yes : partial,
      ],
      ['4P', 'Desplazamiento fuera del plano de acción', 0.8, no],
      ['5P', 'Sistemas no paralelos', 0.9, no],
      ['1aA', 'Piso flexible', 0.9, floorCheck],
      ['1bA', 'Piso flexible extremo', 0.8, floorCheck],
      ['2A', 'Distribución irregular de masas', 0.9, !mass ? na : mass.ratio > 1.5 ? yes : no],
      ['3A', 'Irregularidad geométrica en altura', 0.9, multi ? no : na],
      ['4A', 'Desplazamiento dentro del plano de acción', 0.8, multi ? no : na],
      ['5aA', 'Piso débil', 0.9, floorCheck],
      ['5bA', 'Piso débil extremo', 0.8, floorCheck],
    ].map(([code, title, phi, state]) => ({
      code,
      title,
      phi,
      state,
      review: limitedLow ? low.has(code) : !limitedMid || intermediate.has(code),
    }));
    const detected = criteria.filter(({ state }) => state === yes);
    const partialPhi = (category) =>
      Math.min(
        1,
        ...detected
          .filter(({ code, review }) => review && code.endsWith(category))
          .map(({ phi }) => phi),
      );
    const extendedSoil =
      ['D', 'E', 'F'].includes(p.site.soil) && Math.max(periods.x, periods.y) > 2 * tc;
    const tall = p.floors > 20 || p.floors * p.storyHeight > 60;
    const higherIrregular = detected.some(
      ({ code, review }) => review && ['1aA', '1bA', '2A', '3A'].includes(code),
    );
    const small = p.floors <= 6 && p.floors * p.storyHeight <= 18;
    const classified = criteria.every(
      ({ review, state }) => !review || [no, yes, na].includes(state),
    );
    const hasApplicableIrregularity = detected.some(({ review }) => review);
    let method;
    if (extendedSoil) method = 'soil';
    else if (hazard === 'Baja') method = 'low';
    else if (limitedMid) method = 'intermediate';
    else if (tall || (hasApplicableIrregularity && !small)) method = 'dynamic';
    else if (!classified || higherIrregular) method = 'review';
    else method = hasApplicableIrregularity ? 'small' : 'regular';
    return { criteria, torsion, plan, mass, method, phiP: partialPhi('P'), phiA: partialPhi('A') };
  }

  const api = Object.freeze({ assess, adjacentMass, footprint, torsionType });
  root.EspectraIrregularities = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
