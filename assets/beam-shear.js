(function (root) {
  'use strict';

  function zones(edge, column, depth, seismic) {
    const support = (edge.a.y === edge.b.y ? column.b : column.h) / 2000;
    const a = support,
      b = edge.length - support;
    if (!(b > a)) throw new Error('Las caras de apoyo dejan una luz libre nula o negativa.');
    if (!seismic) return [{ name: 'Luz libre', a, b, end: false }];
    const length = (2 * depth) / 1000;
    if (b - a <= 2 * length) return [{ name: 'Confinamiento continuo', a, b, end: true }];
    return [
      { name: 'Extremo inicial', a, b: a + length, end: true },
      { name: 'Tramo central', a: a + length, b: b - length, end: false },
      { name: 'Extremo final', a: b - length, b, end: true },
    ];
  }

  function analysisDemand(cases, positions, extra = 0) {
    let maximum = { value: -Infinity };
    for (const c of cases) {
      if (extra && !c.elastic) continue;
      for (const x of positions) {
        const v = c.response.at(x).v + (extra ? extra * c.elastic.at(x).v : 0);
        if (Math.abs(v) > maximum.value) maximum = { value: Math.abs(v), v, x, id: c.id };
      }
    }
    if (!Number.isFinite(maximum.value)) throw new Error('Envolvente de cortante no disponible.');
    return maximum;
  }

  function gravitySegments(points, left, right, fd, fl) {
    const segments = [];
    const load = (point) => fd * point.dead + fl * point.live;
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1],
        q = points[i];
      const a = Math.max(p.x, left),
        b = Math.min(q.x, right);
      if (b <= a) continue;
      const slope = (load(q) - load(p)) / (q.x - p.x);
      segments.push({ a, b, q: load(p) + slope * (a - p.x), slope });
    }
    return segments;
  }

  function mechanism(cases, left, right, moments) {
    const [aPositive, aNegative, bPositive, bNegative] = moments;
    if (moments.length !== 4 || moments.some((m) => !Number.isFinite(m) || m <= 0))
      throw new Error('Ingresa cuatro magnitudes positivas de momento en las caras de nudo.');
    const span = right - left;
    const directions = [(aNegative + bPositive) / span, -(aPositive + bNegative) / span];
    const patterns = new Map();
    for (const c of cases) {
      if (!c.elastic) continue;
      patterns.set([c.fd, c.fl, c.pattern].join('/'), c);
    }
    const gravity = [...patterns.values()].map(({ loadPoints, fd, fl }) => {
      const segments = gravitySegments(loadPoints, left, right, fd, fl);
      const reactionA = segments.reduce((sum, { a, b, q, slope }) => {
        const dx = b - a;
        const force = q * dx + (slope * dx ** 2) / 2;
        const first = (q * dx ** 2) / 2 + (slope * dx ** 3) / 3;
        return sum + (force * (right - a) - first) / span;
      }, 0);
      return (x) =>
        segments.reduce((v, { a, b, q, slope }) => {
          const dx = Math.max(0, Math.min(b, x) - a);
          return v - q * dx - (slope * dx ** 2) / 2;
        }, reactionA);
    });
    if (gravity.length === 0) throw new Error('Cargas mayoradas concurrentes no disponibles.');
    return (positions) => {
      let maximum = 0;
      for (const vGravity of gravity)
        for (const x of positions) {
          const v = vGravity(x);
          for (const shift of directions) maximum = Math.max(maximum, Math.abs(v + shift));
        }
      return maximum;
    };
  }

  function demands(cases, regions, regime, r, nominal, probable) {
    const left = regions[0].a,
      right = regions.at(-1).b;
    const isDmo = regime === 'DMO';
    const fromNominal = nominal && mechanism(cases, left, right, nominal);
    const fromProbable = probable && mechanism(cases, left, right, probable);
    return regions.map((region) => {
      const positions = [region.a, region.b];
      const analysis = analysisDemand(cases, positions);
      const mn = fromNominal?.(positions) ?? null;
      const mpr = fromProbable?.(positions) ?? null;
      const twiceE = isDmo ? analysisDemand(cases, positions, 1 / r).value : null;
      const seismic = isDmo && mn !== null ? Math.min(mn, twiceE) : mpr;
      const design =
        regime === 'gravity' || seismic === null
          ? analysis.value
          : Math.max(analysis.value, seismic);
      return {
        ...region,
        analysis,
        mn,
        mpr,
        twiceE,
        design,
      };
    });
  }

  function resistance(p, section, demand, { regime, d, fyt, spacing, db }) {
    if (!(Number.isFinite(fyt) && fyt > 0 && fyt <= 420 && Number.isFinite(spacing) && spacing > 0))
      throw new Error('Usa una separación positiva y un fyt mayor que 0 y hasta 420 MPa.');
    const { b, hoop } = section;
    const av = 2 * section.tieArea;
    const f = Math.sqrt(p.fc);
    const fShear = Math.min(f, 8.3);
    const minAv = (Math.max(0.062 * f, 0.35) * b * spacing) / fyt;
    const fConcrete = av >= minAv ? f : fShear;
    const vc = regime === 'DES' && demand.end ? 0 : (0.17 * fConcrete * b * d) / 1000;
    const vsLimit = (0.66 * fShear * b * d) / 1000;
    const vsProvided = (av * fyt * d) / spacing / 1000;
    const vs = Math.min(vsProvided, vsLimit);
    const vn = vc + vs;
    const phi = demand.mn !== null && vn < demand.mn ? 0.6 : 0.75;
    const requiredVs = Math.max(0, demand.design / phi - vc);
    const highShear = Math.max(vs, requiredVs) > (0.33 * fShear * b * d) / 1000;
    const ordinaryLimit = Math.min(d / 2, 600) / (highShear ? 2 : 1);
    let spacingLimit = ordinaryLimit;
    if (demand.end) {
      const endLimit =
        regime === 'DMO'
          ? Math.min(d / 4, 8 * db, 24 * hoop.dt, 300)
          : Math.min(d / 4, 6 * db, 150);
      spacingLimit = Math.min(ordinaryLimit, endLimit);
    }
    const needsMin = regime !== 'gravity' || demand.design > (phi * vc) / 2;
    return {
      av,
      minAv: needsMin ? minAv : null,
      vc,
      vs,
      phi,
      design: phi * vn,
      spacingLimit,
      strengthOk: demand.design <= phi * vn,
      minimumOk: !needsMin || av >= minAv,
      spacingOk: spacing <= spacingLimit,
    };
  }

  const api = Object.freeze({ zones, demands, resistance });
  root.EspectraBeamShear = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
