(function (root) {
  'use strict';

  const axes = ['x', 'y'];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const quadrature = [
    [2 / 3, 1 / 6, 1 / 6],
    [1 / 6, 2 / 3, 1 / 6],
    [1 / 6, 1 / 6, 2 / 3],
  ];
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const row = ([x, y]) => [1, x, y];

  function clip(polygon, value) {
    const points = [];
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length],
        va = value(a),
        vb = value(b);
      if (va >= 0) points.push(a);
      if (va >= 0 !== vb >= 0) {
        const t = va / (va - vb);
        points.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    });
    return points;
  }

  function integrate(polygon, visit) {
    const a = polygon[0];
    for (let i = 1; i < polygon.length - 1; i++) {
      const b = polygon[i],
        c = polygon[i + 1];
      const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      for (const w of quadrature)
        visit([dot(w, [a[0], b[0], c[0]]), dot(w, [a[1], b[1], c[1]])], area / 3);
    }
  }

  function solve3(matrix, target) {
    const a = matrix.map((r, i) => [...r, target[i]]);
    for (let i = 0; i < 3; i++) {
      let pivot = i;
      for (let j = i + 1; j < 3; j++) if (Math.abs(a[j][i]) > Math.abs(a[pivot][i])) pivot = j;
      if (Math.abs(a[pivot][i]) < 1e-13) return null;
      [a[i], a[pivot]] = [a[pivot], a[i]];
      const v = a[i][i];
      a[i] = a[i].map((x) => x / v);
      for (let j = 0; j < 3; j++) {
        if (j === i) continue;
        const f = a[j][i];
        a[j] = a[j].map((x, k) => x - f * a[i][k]);
      }
    }
    return a.map((r) => r[3]);
  }

  function contact(b, l, p, mx, my) {
    const hx = b / 2,
      hy = l / 2;
    if (!(p > 0) || Math.abs(my / p) >= hx || Math.abs(mx / p) >= hy)
      return { error: 'La resultante queda en el borde o fuera de la base de apoyo.' };
    const target = [1, my / (p * hx), mx / (p * hy)];
    const mean = p / (b * l);
    const linear = [1, 3 * target[1], 3 * target[2]];
    const linearCorners = corners.map((xy) => mean * dot(linear, row(xy)));
    function evaluate(plane) {
      const gradient = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      const polygon = clip(corners, (xy) => dot(plane, row(xy)));
      let area = 0;
      integrate(polygon, (xy, w) => {
        const basis = row(xy);
        area += w;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) gradient[i][j] += (w / 4) * basis[i] * basis[j];
      });
      const residual = gradient.map((r, i) => dot(r, plane) - target[i]);
      return { polygon, gradient, area: area / 4, residual, error: Math.hypot(...residual) };
    }
    let plane = linear,
      next = evaluate(plane);
    for (let i = 0; i < 60 && next.error > 1e-10; i++) {
      const change = solve3(next.gradient, next.residual);
      if (!change) break;
      let accepted = false;
      for (let step = 1; step > 1e-7; step /= 2) {
        const trial = plane.map((v, j) => v - step * change[j]);
        const state = evaluate(trial);
        if (state.error >= next.error) continue;
        plane = trial;
        next = state;
        accepted = true;
        break;
      }
      if (!accepted) break;
    }
    if (next.error > 1e-8)
      return { error: 'El modelo de contacto no cerró el equilibrio de fuerzas y momentos.' };
    const read = ([x, y]) => Math.max(0, dot(plane, [1, x / hx, y / hy]) * mean);
    const pressure = corners.map(([x, y]) => read([x * hx, y * hy]));
    const polygon = next.polygon.map(([x, y]) => [x * hx, y * hy]);
    return {
      polygon,
      pressure,
      linearCorners,
      read,
      fraction: Math.min(1, next.area),
      errorRatio: next.error,
    };
  }

  function resultant(contactState, x0, x1, y0, y1, uniform) {
    if (x1 <= x0 || y1 <= y0) return [0, 0, 0];
    let polygon = contactState.polygon;
    for (const boundary of [([x]) => x - x0, ([x]) => x1 - x, ([, y]) => y - y0, ([, y]) => y1 - y])
      polygon = clip(polygon, boundary);
    const area = (x1 - x0) * (y1 - y0);
    const force = [
      -uniform * area,
      (-uniform * area * (x0 + x1)) / 2,
      (-uniform * area * (y0 + y1)) / 2,
    ];
    integrate(polygon, (xy, w) => {
      const p = contactState.read(xy) * w;
      row(xy).forEach((v, i) => {
        force[i] += p * v;
      });
    });
    return force;
  }

  function reinforcement(data, direction) {
    const bars = root.EspectraProject.BARS;
    const axis = direction === 'x' ? 0 : 1;
    const [diameter, barArea] = bars[data['bar' + direction]];
    const [bottom] = bars[data.barx];
    const width = (axis ? data.b : data.l) * 1000;
    const d = data.h * 1000 - data.cover - diameter / 2 - (axis ? bottom : 0);
    const span = width - 2 * data.cover - diameter;
    const count = Math.ceil(span / data['spacing' + direction]) + 1;
    const spacing = span / (count - 1);
    const as = count * barArea;
    const beta1 = Math.max(0.65, Math.min(0.85, 0.85 - (0.05 * (data.fc - 28)) / 7));
    const nominal = (steel) => {
      const a = (steel * 420) / (0.85 * data.fc * width);
      return (0.9 * steel * 420 * (d - a / 2)) / 1e6;
    };
    const limit = (0.85 * data.fc * width * beta1 * d * 0.003) / (0.008 * 420);
    const min = 0.0018 * width * data.h * 1000;
    const cb = Math.min(data.cover + diameter / 2, spacing / 2);
    const ld = Math.max(
      300,
      (420 * (diameter <= 19.1 ? 0.8 : 1) * diameter) /
        (1.1 * Math.sqrt(Math.min(data.fc, 69)) * Math.min(2.5, cb / diameter)),
    );
    const available = ((axis ? data.l - data.cy : data.b - data.cx) / 2) * 1000 - data.cover;
    const clearMin = Math.max(diameter, 25, (4 * data.aggregate) / 3);
    const spacingOK = spacing - diameter >= clearMin && spacing <= Math.min(3 * data.h * 1000, 450);
    const widthShort = Math.min(data.b, data.l) * 1000;
    let bands;
    if (width > widthShort) {
      const positions = Array.from({ length: count }, (_, i) => -span / 2 + spacing * i);
      const middle = positions.filter((x) => Math.abs(x) <= widthShort / 2 + 1e-8).length;
      const left = positions.filter((x) => x < -widthShort / 2 - 1e-8).length;
      bands = {
        central: middle * barArea,
        side: Math.min(left, count - middle - left) * barArea,
        fraction: 2 / (1 + width / widthShort),
      };
    }
    return {
      diameter,
      width,
      d,
      count,
      spacing,
      as,
      min,
      limit,
      ld,
      available,
      spacingOK,
      bands,
      resistance: as <= limit ? nominal(as) : null,
      required(moment) {
        if (nominal(limit) < moment) return null;
        let low = 0,
          high = limit;
        for (let i = 0; i < 45; i++) {
          const a = (low + high) / 2;
          if (nominal(a) < moment) low = a;
          else high = a;
        }
        return Math.max(min, high);
      },
    };
  }

  function strength(data, designCase, state, uniform, steel) {
    const { b, l, cx, cy } = data;
    const hx = [b / 2, l / 2],
      face = [cx / 2, cy / 2];
    const cuts = axes.map((direction, axis) => {
      const rebar = steel[axis],
        depth = rebar.d / 1000;
      const side = (offset, sign) => {
        const cut = sign * offset;
        const bounds = hx.flatMap((h, i) =>
          i !== axis ? [-h, h] : sign > 0 ? [cut, h] : [-h, cut],
        );
        const action = resultant(state, ...bounds, uniform);
        const [x0, x1, y0, y1] = bounds;
        const area = (x1 - x0) * (y1 - y0);
        return {
          force: action[0],
          moment: sign * (action[axis + 1] - cut * action[0]),
          area,
          pressures: [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ].map((xy) => state.read(xy) - uniform),
          average: action[0] / area,
        };
      };
      const moments = [-1, 1].map((sign) => side(face[axis], sign).moment);
      const strips =
        face[axis] + depth < hx[axis]
          ? [-1, 1].map((sign) => side(face[axis] + depth, sign))
          : [null, null];
      const moment = Math.max(0, ...moments),
        top = Math.max(0, ...moments.map((v) => -v));
      const required = rebar.required(moment);
      const bandOK =
        !rebar.bands ||
        (required !== null &&
          rebar.bands.central >= rebar.bands.fraction * required &&
          rebar.bands.side >= ((1 - rebar.bands.fraction) * required) / 2);
      return {
        moments,
        shear: strips.map((strip) => Math.abs(strip?.force ?? 0)),
        strips,
        moment,
        top,
        required,
        bandOK,
        vc: (0.75 * 0.17 * Math.sqrt(data.fc) * rebar.width * rebar.d) / 1000,
      };
    });
    const d = (steel[0].d + steel[1].d) / 2000;
    const wx = cx + d,
      wy = cy + d;
    const b0 = 2 * (wx + wy);
    let punch;
    if (wx < b && wy < l) {
      const [inner, ix, iy] = resultant(state, -wx / 2, wx / 2, -wy / 2, wy / 2, uniform);
      const shear = designCase.p - inner;
      const beta = Math.max(cx, cy) / Math.min(cx, cy);
      const nominal = [0.17 * (1 + 2 / beta), 0.083 * ((40 * d) / b0 + 2), 0.33].map(
        (v) => v * Math.sqrt(data.fc) * 1000,
      );
      const vc = 0.75 * Math.min(...nominal) * b0 * d;
      const fraction = (span, width) => 1 - 1 / (1 + (2 / 3) * Math.sqrt(span / width));
      const jx = d * ((wx * wy ** 2) / 2 + wy ** 3 / 6) + (wx * d ** 3) / 6;
      const jy = d * ((wy * wx ** 2) / 2 + wx ** 3 / 6) + (wy * d ** 3) / 6;
      const mx = designCase.mx - iy,
        my = designCase.my - ix;
      const stress =
        Math.abs(shear) / (b0 * d) +
        (fraction(wy, wx) * Math.abs(mx) * wy) / (2 * jx) +
        (fraction(wx, wy) * Math.abs(my) * wx) / (2 * jy);
      punch = {
        inner,
        d,
        b0,
        wx,
        wy,
        shear,
        vc,
        stress,
        limit: vc / (b0 * d),
        nominal,
        mx,
        my,
        jx,
        jy,
      };
    }
    const loadedArea = cx * cy;
    const spread = Math.min(2 * data.h, (b - cx) / 2, (l - cy) / 2);
    const supportArea = (cx + 2 * spread) * (cy + 2 * spread);
    const bearingFactor = Math.min(2, Math.sqrt(supportArea / loadedArea));
    const basicBearing = 0.65 * 0.85 * data.fc * loadedArea * 1000;
    return {
      cuts,
      punch,
      bearing: basicBearing * bearingFactor,
      bearingDetail: {
        loadedArea,
        supportArea,
        bearingFactor,
        basicBearing,
        interfaceSteel: 0.005 * loadedArea * 1e6,
      },
    };
  }

  function squareTrial(data, cases) {
    const service = cases.filter((load) => load.type === 'service');
    if (!(data.allowable > 0) || !service.length || service.some((load) => !(load.p > 0)))
      throw new Error(
        'El tanteo requiere presión admisible y casos de servicio con axial de compresión.',
      );
    const uniform = data.h * data.weight + data.fill;
    const offset = data.net ? data.overburden : 0;
    function fits(side) {
      return service.every((load) => {
        const mean = load.p / side ** 2 + load.fd * uniform;
        const edge = (6 * (Math.abs(load.mx) + Math.abs(load.my))) / side ** 3;
        return mean >= edge && mean + edge - offset <= data.allowable;
      });
    }
    let min = Math.max(data.cx, data.cy) + 0.001;
    let max = 50;
    if (min > max || !fits(max))
      throw new Error(
        'El tanteo no encuentra una base con contacto completo y presión admisible dentro del intervalo de cálculo.',
      );
    for (let i = 0; i < 40; i++) {
      const side = (min + max) / 2;
      if (fits(side)) max = side;
      else min = side;
    }
    return Math.ceil(max * 100) / 100;
  }

  function analyze(data, cases) {
    const required = [
      'b',
      'l',
      'h',
      'cx',
      'cy',
      'fc',
      'cover',
      'barx',
      'bary',
      'spacingx',
      'spacingy',
      'aggregate',
      'weight',
      'fill',
      'overburden',
    ];
    if (
      required.some((k) => !Number.isFinite(data[k]) || data[k] < 0) ||
      data.b <= data.cx ||
      data.l <= data.cy ||
      data.b > 50 ||
      data.l > 50 ||
      data.h > 10 ||
      data.cx <= 0 ||
      data.cy <= 0 ||
      data.fc < 17 ||
      data.fc > 69 ||
      data.cover < 75 ||
      data.aggregate < 10 ||
      data.spacingx < 25 ||
      data.spacingy < 25 ||
      !root.EspectraProject.BARS[data.barx] ||
      !root.EspectraProject.BARS[data.bary] ||
      (data.allowable !== null && (!Number.isFinite(data.allowable) || data.allowable <= 0))
    ) {
      throw new Error(
        'Revisa dimensiones, materiales y recubrimiento mínimo de 75 mm para concreto contra el terreno.',
      );
    }
    const steel = axes.map((axis) => reinforcement(data, axis));
    if (
      steel.some((r) => !(r.d > 0) || !Number.isFinite(r.spacing)) ||
      data.h * 1000 - data.cover - steel[0].diameter < 150
    )
      throw new Error(
        'La altura sobre el refuerzo inferior debe ser de al menos 150 mm y los peraltes deben ser positivos.',
      );
    const area = data.b * data.l;
    const uniform = data.h * data.weight + data.fill;
    const results = cases.map((c) => {
      if (
        !['service', 'strength'].includes(c.type) ||
        [c.p, c.mx, c.my, c.fd].some((v) => !Number.isFinite(v)) ||
        c.fd < 0
      )
        throw new Error(
          'Cada caso necesita carga axial, dos momentos y un factor para los pesos adicionales.',
        );
      const weight = c.fd * uniform;
      const state = contact(data.b, data.l, c.p + area * weight, c.mx, c.my);
      if (state.error) return { ...c, state };
      const netMax = Math.max(...state.pressure) - (data.net ? data.overburden : 0);
      return {
        ...c,
        state,
        netMax,
        ...(c.type === 'strength' && strength(data, c, state, weight, steel)),
      };
    });
    return {
      steel,
      results,
      uniform,
      area,
      ix: (data.b * data.l ** 3) / 12,
      iy: (data.l * data.b ** 3) / 12,
    };
  }

  function hookedDowel(bar, fc) {
    const [db] = root.EspectraProject.BARS[bar];
    return {
      ld: Math.max(150, 8 * db, (0.24 * 420 * db) / Math.sqrt(fc)),
      bend: (bar <= 8 ? 6 : 8) * db,
    };
  }

  root.EspectraFooting = Object.freeze({ analyze, contact, resultant, hookedDowel, squareTrial });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EspectraFooting;
})(globalThis);
