(function (root) {
  'use strict';
  const S =
    root.EspectraSection ?? (typeof require === 'function' ? require('./section.js') : null);
  const R =
    root.EspectraRebar ?? (typeof require === 'function' ? require('./reinforcement.js') : null);
  const C =
    root.EspectraProject?.BARS ??
    (typeof require === 'function' ? require('./project.js').BARS : null);

  function layout(p, input) {
    const b = p.beamB * 1000,
      h = p.beamH * 1000;
    const { cover, tie, top, bottom } = input;
    for (const layer of [top, bottom])
      if (
        !Number.isInteger(layer.count) ||
        layer.count < 1 ||
        layer.count > 60 ||
        !Object.hasOwn(C, layer.bar)
      )
        throw new Error('Cada cara requiere entre 1 y 60 barras de un diámetro del catálogo.');
    if (!Number.isFinite(cover) || cover <= 0 || !Number.isInteger(tie) || tie < 3 || tie > 8)
      throw new Error('Ingresa un recubrimiento positivo y un estribo del No. 3 al No. 8.');
    const hoop = R.parameters({ b, h, cover, tie, bar: Math.max(top.bar, bottom.bar) }, C);
    const layer = ({ count, bar }, upper) => {
      const [diameter, barArea] = C[bar];
      const inset = cover + hoop.dt + diameter / 2;
      const side = Math.max(inset, cover + hoop.dt / 2 + hoop.radius);
      const pitch = count > 1 ? (b - 2 * side) / (count - 1) : 0;
      if (count > 1 && pitch < diameter)
        throw new Error('Las barras de una cara se superponen dentro del estribo.');
      const depth = upper ? inset : h - inset;
      return {
        count,
        bar,
        diameter,
        depth,
        area: count * barArea,
        xs: Array.from({ length: count }, (_, i) => (count === 1 ? b / 2 : side + i * pitch)),
        clear: count > 1 ? pitch - diameter : null,
        clearMin: Math.max(25, diameter),
      };
    };
    const upper = layer(top, true),
      lower = layer(bottom, false);
    if (lower.depth - upper.depth <= (upper.diameter + lower.diameter) / 2)
      throw new Error('Las capas superior e inferior se superponen.');
    return { b, h, cover, tie, tieArea: C[tie][1], hoop, top: upper, bottom: lower };
  }

  function flexure(p, section, positive, { slab = null, fy = p.fy } = {}) {
    const { b, h, top, bottom } = section;
    const layers = positive ? [top, bottom] : [bottom, top];
    const depth = ({ depth }) => (positive ? depth : h - depth);
    const tension = layers[1],
      d = depth(tension),
      beta = S.beta1(p.fc);
    const rows = slab?.row ? [...layers, slab.row] : layers;
    const stress = 0.85 * p.fc;
    function equilibrium(c) {
      const a = Math.min(h, beta * c),
        concrete = stress * b * a;
      const start = slab && !positive ? Math.min(a, h - slab.thickness) : 0;
      const end = slab && positive ? Math.min(a, slab.thickness) : a;
      const extra = slab ? stress * (slab.width - b) * (end - start) : 0;
      let sum = concrete + extra,
        moment = (concrete * a + extra * (start + end)) / 2;
      for (const row of rows) {
        const z = depth(row),
          radius = row.diameter / 2;
        const eps = 0.003 * (1 - z / c);
        const steel = row.area * Math.max(-fy, Math.min(fy, p.es * eps));
        const t = Math.max(-1, Math.min(1, (a - z) / radius));
        const chord = Math.sqrt(1 - t * t);
        const included = (row.area * (Math.asin(t) + Math.PI / 2 + t * chord)) / Math.PI;
        const firstMoment = included * z - (2 * row.area * radius * chord ** 3) / (3 * Math.PI);
        sum += steel - stress * included;
        moment += steel * z - stress * firstMoment;
      }
      return { force: sum, moment, a };
    }
    let low = 0,
      high = h;
    for (let i = 0; i < 60; i++) {
      const c = (low + high) / 2;
      if (equilibrium(c).force > 0) high = c;
      else low = c;
    }
    const c = (low + high) / 2;
    const { a, force, moment } = equilibrium(c);
    if (Math.abs(force) > 1e-8 * stress * b * h)
      throw new Error('No se cerró el equilibrio axial de la sección.');
    const epsT = Math.max(0, 0.003 * (d / c - 1));
    const phi = S.strainPhi(epsT, p.fy, p.es);
    const mn = -moment / 1e6;
    const asMin = (Math.max(0.25 * Math.sqrt(p.fc), 1.4) * b * d) / p.fy;
    return {
      c,
      a,
      beta,
      d,
      epsT,
      phi,
      mn,
      design: phi * mn,
      as: tension.area,
      asMin,
      axialResidual: force / 1000,
      probableStressReached: [tension, ...(!positive && slab?.row ? [slab.row] : [])].every(
        (row) => 0.003 * p.es * (depth(row) / c - 1) >= fy,
      ),
    };
  }
  function verify(p, input) {
    const section = layout(p, input);
    return { section, positive: flexure(p, section, true), negative: flexure(p, section, false) };
  }
  function faceCapacity(p, input) {
    const section = layout(p, input);
    const slab = input.slab && { ...input.slab };
    if (slab) {
      if (!(slab.width > section.b && slab.thickness < section.h))
        throw new Error('El ala debe superar el ancho del alma y ser más delgada que la viga.');
      if (slab.count) {
        const [diameter, area] = C[slab.bar];
        if (
          slab.depth <= diameter / 2 ||
          slab.depth >= slab.thickness - diameter / 2 ||
          slab.count * diameter > slab.width - section.b
        )
          throw new Error('El acero de losa desarrollado no cabe dentro del ala indicada.');
        slab.row = { area: slab.count * area, depth: slab.depth, diameter };
      }
    }
    const capacity = (positive) => {
      const nominal = flexure(p, section, positive, { slab });
      const probable = flexure(p, section, positive, { slab, fy: 1.25 * p.fy });
      return {
        mn: nominal.mn,
        mpr: probable.probableStressReached && probable.mn >= nominal.mn ? probable.mn : null,
      };
    };
    const top = section.top;
    const dNegative = slab?.row
      ? section.h -
        (top.area * top.depth + slab.row.area * slab.row.depth) / (top.area + slab.row.area)
      : section.h - top.depth;
    return {
      section,
      slab,
      d: Math.min(section.bottom.depth, dNegative),
      positive: capacity(true),
      negative: capacity(false),
    };
  }

  function savedFace(project, edge, node) {
    const record = root.EspectraProject.beamFace(project, edge, node);
    if (!record) return null;
    try {
      return { record, capacity: faceCapacity(project, record), error: null };
    } catch (error) {
      return { record, capacity: null, error: error.message };
    }
  }

  const api = Object.freeze({ verify, faceCapacity, savedFace });
  root.EspectraBeamFlexure = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
