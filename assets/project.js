(function (root) {
  'use strict';
  const BARS = {
    3: [9.5, 71],
    4: [12.7, 129],
    5: [15.9, 199],
    6: [19.1, 284],
    7: [22.2, 387],
    8: [25.4, 510],
    9: [28.7, 645],
    10: [32.3, 819],
    11: [35.8, 1006],
  };
  function santaMarta() {
    return {
      schema: 'espectra-building',
      version: 1,
      name: 'Santa Marta · edificio del proyecto',
      site: { code: '47001', aa: 0.15, av: 0.1, soil: 'C', group: 'I' },
      floors: 12,
      storyHeight: 2.8,
      x: [0, 7, 15, 22, 28],
      y: [0, 7.5, 15, 21.5],
      omitted: [[0, 2]],
      fc: 21,
      fy: 420,
      fyt: 420,
      es: 200000,
      gamma: 24,
      poisson: 0.2,
      dead: 6.328164665523156,
      live: 5,
      seismicLive: 0,
      slabEquivalent: 0.12181818181818181,
      beamB: 0.3,
      beamH: 0.5,
      columnFactor: 0.7,
      beamFactor: 0.35,
      phiA: 1,
      phiP: 0.9,
      phiR: 1,
      r0DMO: 5,
      r0DES: 7,
      omega: 3,
      section: {
        b: 400,
        h: 400,
        cover: 40,
        bar: 6,
        nx: 3,
        ny: 3,
        tie: 3,
        legsX: 3,
        legsY: 3,
        sEnd: 100,
        sMid: 150,
      },
      selectedColumn: 9,
      selectedFloor: 1,
      beamFaces: [],
      beamAnchorages: [],
      beamSplices: [],
      columnSplices: [],
      jointDES: [],
      jointDMO: [],
      joints: {
        x: { leftPositive: null, leftNegative: null, rightPositive: null, rightNegative: null },
        y: { leftPositive: null, leftNegative: null, rightPositive: null, rightNegative: null },
        source: '',
        at: null,
      },
      assumptions: {
        fixedBase: false,
        rigidDiaphragm: false,
        tributary45: false,
        siteConfirmed: false,
      },
    };
  }
  function number(x, name, min, max, integer = false) {
    if (
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      x < min ||
      x > max ||
      (integer && !Number.isInteger(x))
    )
      throw new Error(`${name}: valor fuera del intervalo ${min}–${max}.`);
    return x;
  }
  const DEAD_LOAD_MAX = 30;
  const NODE_KEY = /^[0-5]:[0-5]$/;
  function jointKey({ node, floor }) {
    return `${floor}/${node}`;
  }
  function columnSpliceKey(record) {
    return `${jointKey(record)}/${record.regime}`;
  }
  function validateColumnSplice(record) {
    if (!record || typeof record.node !== 'string' || !NODE_KEY.test(record.node))
      throw new Error('Referencia de columna inválida.');
    if (
      !['DMO', 'DES'].includes(record.regime) ||
      !['tension', 'compression'].includes(record.demand) ||
      (record.regime === 'DES' && record.demand !== 'tension')
    )
      throw new Error('Régimen o condición de esfuerzo de traslapo inválidos.');
    if (typeof record.basis !== 'string' || !record.basis.length || record.basis.length > 2000)
      throw new Error('Referencia a la geometría y al modelo inválida.');
    if (typeof record.confirmed !== 'boolean' || typeof record.compressionConfirmed !== 'boolean')
      throw new Error('Las confirmaciones del detalle deben ser explícitas.');
    if (typeof record.source !== 'string' || !record.source.trim() || record.source.length > 160)
      throw new Error('Indica la referencia del detalle de traslapo.');
    const metric = (value, label, min) =>
      value === null ? null : number(value, label, min, 12000);
    if (record.closedHoops !== null && typeof record.closedHoops !== 'boolean')
      throw new Error('Declara el confinamiento del traslapo.');
    return {
      node: record.node,
      floor: number(record.floor, 'Piso de traslapo', 1, 20, true),
      regime: record.regime,
      demand: record.demand,
      basis: record.basis,
      confirmed: record.confirmed,
      compressionConfirmed: record.demand === 'compression' && record.compressionConfirmed,
      source: record.source.trim(),
      start: metric(record.start, 'Inicio del traslapo', -12000),
      length: metric(record.length, 'Longitud del traslapo', 1),
      closedHoops: record.regime === 'DES' ? record.closedHoops : null,
      spacing: record.regime === 'DES' ? metric(record.spacing, 'Separación de estribos', 1) : null,
    };
  }
  function validateJointDMO(input) {
    if (!input || typeof input.node !== 'string' || !NODE_KEY.test(input.node))
      throw new Error('Referencia de nudo inválida.');
    if (typeof input.confirmsDetail !== 'boolean')
      throw new Error('La confirmación del detalle debe ser explícita.');
    if (typeof input.source !== 'string' || input.source.length > 160)
      throw new Error('Referencia de demanda inválida.');
    const optional = (value, label, first, last) =>
      value === null ? null : number(value, label, first, last);
    const axes = Object.fromEntries(
      ['x', 'y'].map((axis) => [
        axis,
        {
          vu: optional(input.axes?.[axis]?.vu, 'Cortante mayorado (kN)', 0, 100000),
          d: optional(input.axes?.[axis]?.d, 'Peralte efectivo (mm)', 1, 2000),
        },
      ]),
    );
    const source = input.source.trim();
    if (!source && Object.values(axes).some(({ vu }) => vu !== null))
      throw new Error('Indica la fuente del cortante mayorado que incluye la transferencia.');
    return {
      node: input.node,
      floor: number(input.floor, 'Piso del nudo', 1, 20, true),
      confirmsDetail: input.confirmsDetail,
      spacing: optional(input.spacing, 'Separación de estribos (mm)', 1, 2000),
      depth: optional(input.depth, 'Profundidad del refuerzo (mm)', 1, 2000),
      axes,
      source,
    };
  }
  function validateJointDES(input) {
    if (!input || typeof input.node !== 'string' || !NODE_KEY.test(input.node))
      throw new Error('Referencia de nudo inválida.');
    if (typeof input.confirmsGeometry !== 'boolean' || typeof input.confirmsHoops !== 'boolean')
      throw new Error('Las condiciones del nudo deben ser explícitas.');
    if (typeof input.source !== 'string' || input.source.length > 160)
      throw new Error('Referencia de cortante de columna inválida.');
    const shear = Object.fromEntries(
      ['x', 'y'].map((axis) => {
        const pair = input.shear?.[axis];
        if (!Array.isArray(pair) || pair.length !== 2)
          throw new Error('Se requieren dos sentidos por eje.');
        return [
          axis,
          pair.map((value) =>
            value === null ? null : number(value, 'Cortante de columna (kN)', -100000, 100000),
          ),
        ];
      }),
    );
    const source = input.source.trim();
    if (!source && Object.values(shear).flat().some(Number.isFinite))
      throw new Error('Indica la fuente del cortante concurrente de columna.');
    return {
      node: input.node,
      floor: number(input.floor, 'Piso del nudo', 1, 20, true),
      confirmsGeometry: input.confirmsGeometry,
      confirmsHoops: input.confirmsHoops,
      spacing:
        input.spacing === null
          ? null
          : number(input.spacing, 'Separación en el nudo (mm)', 1, 2000),
      shear,
      source,
    };
  }
  function beamFaceKey({ beam, floor, node }) {
    return `${floor}/${beam}/${node}`;
  }
  function beamFace(p, edge, node) {
    const key = beamFaceKey({ beam: edge.id, floor: p.selectedFloor, node });
    return p.beamFaces?.find((entry) => beamFaceKey(entry) === key);
  }
  function faceLocation(face) {
    if (!face || typeof face.beam !== 'string' || typeof face.node !== 'string')
      throw new Error('Referencia de cara de viga inválida.');
    const nodes = face.beam.split('|');
    if (
      nodes.length !== 2 ||
      !nodes.every((key) => NODE_KEY.test(key)) ||
      !(nodes[0] < nodes[1]) ||
      !nodes.includes(face.node)
    )
      throw new Error('Referencia de cara de viga inválida.');
    const [a, b] = nodes.map((key) => key.split(':').map(Number));
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1)
      throw new Error('Los extremos de la viga deben ser nudos contiguos.');
    return {
      beam: face.beam,
      node: face.node,
      floor: number(face.floor, 'Piso de la cara', 1, 20, true),
    };
  }
  function validateBeamAnchorage(record) {
    const location = faceLocation(record);
    if (typeof record.confirmed !== 'boolean')
      throw new Error('La confirmación del detalle debe ser explícita.');
    if (typeof record.basis !== 'string' || !record.basis.length || record.basis.length > 300)
      throw new Error('Referencia a geometría y armado inválida.');
    if (typeof record.source !== 'string' || !record.source.trim() || record.source.length > 160)
      throw new Error('Indica la referencia del detalle de anclaje.');
    const metric = (value, label, min = 1) =>
      value === null ? null : number(value, label, min, 30000);
    const group = (data) => {
      if (!data || !['', 'hook', 'straight', 'through'].includes(data.type))
        throw new Error('Tipo de anclaje inválido.');
      const { type } = data;
      if (!type || type === 'through') return { type };
      if (data.placement !== null && typeof data.placement !== 'boolean')
        throw new Error('La posición de la barra debe declararse expresamente.');
      const end = {
        type,
        length: metric(data.length, 'Longitud disponible'),
        compression: metric(data.compression ?? null, 'Longitud recta en compresión'),
        placement: data.placement,
      };
      if (type === 'hook')
        return {
          ...end,
          bend: metric(data.bend, 'Diámetro interior'),
          tail: metric(data.tail, 'Extensión recta'),
        };
      return {
        ...end,
        inside: metric(data.inside, 'Tramo en el núcleo', 0),
        pour: metric(data.pour, 'Concreto fresco bajo la barra', 0),
      };
    };
    return {
      ...location,
      basis: record.basis,
      confirmed: record.confirmed,
      source: record.source.trim(),
      top: group(record.top),
      bottom: group(record.bottom),
    };
  }
  function beamSpliceKey(record) {
    return `${beamFaceKey(record)}/${record.regime}/${record.layer}`;
  }
  function validateBeamSplice(record) {
    const location = faceLocation(record);
    if (!['DMO', 'DES'].includes(record.regime) || !['top', 'bottom'].includes(record.layer))
      throw new Error('Régimen o capa de traslapo inválidos.');
    if (typeof record.confirmed !== 'boolean')
      throw new Error('La confirmación del detalle debe ser explícita.');
    if (typeof record.basis !== 'string' || !record.basis.length || record.basis.length > 500)
      throw new Error('Referencia a geometría y armado inválida.');
    if (typeof record.source !== 'string' || !record.source.trim() || record.source.length > 160)
      throw new Error('Indica la referencia del detalle de traslapo.');
    const metric = (value, label, min) =>
      value === null ? null : number(value, label, min, 30000);
    const flags = {};
    if (record.regime === 'DES')
      for (const key of ['awayFromYield', 'closedHoops']) {
        if (record[key] !== null && typeof record[key] !== 'boolean')
          throw new Error('Declara las condiciones del traslapo DES.');
        flags[key] = record[key];
      }
    return {
      ...location,
      regime: record.regime,
      layer: record.layer,
      basis: record.basis,
      confirmed: record.confirmed,
      source: record.source.trim(),
      start: metric(record.start, 'Inicio del traslapo', -30000),
      length: metric(record.length, 'Longitud de traslapo', 1),
      pour: metric(record.pour, 'Concreto fresco bajo la barra', 0),
      ...(record.regime === 'DES' && {
        ...flags,
        effectiveDepth: metric(record.effectiveDepth, 'Peralte efectivo', 1),
        hoopSpacing: metric(record.hoopSpacing, 'Separación de estribos', 1),
      }),
    };
  }
  function validateBeamFace(face) {
    const location = faceLocation(face);
    const layer = (row) => ({
      count: number(row?.count, 'Cantidad de barras', 1, 60, true),
      bar: number(row?.bar, 'Barra longitudinal', 3, 11, true),
    });
    if (typeof face.source !== 'string' || !face.source.trim() || face.source.length > 160)
      throw new Error('Indica la referencia del armado de la cara.');
    const slab =
      face.slab === null
        ? null
        : {
            width: number(face.slab?.width, 'Ancho eficaz', 1, 100000),
            thickness: number(face.slab?.thickness, 'Espesor real de losa', 1, 2000),
            count: number(face.slab?.count, 'Barras desarrolladas fuera del alma', 0, 400, true),
          };
    if (slab) {
      slab.bar = slab.count ? number(face.slab?.bar, 'Barra de losa', 3, 11, true) : null;
      slab.depth = slab.count
        ? number(face.slab?.depth, 'Centroide del acero de losa', 1, slab.thickness)
        : null;
    }
    return {
      ...location,
      source: face.source.trim(),
      cover: number(face.cover, 'Recubrimiento de viga', Number.MIN_VALUE, 1000),
      tie: number(face.tie, 'Estribo de viga', 3, 8, true),
      top: layer(face.top),
      bottom: layer(face.bottom),
      slab,
    };
  }
  function validate(p) {
    if (!p || p.schema !== 'espectra-building' || p.version !== 1)
      throw new Error('Formato de proyecto no compatible.');
    const q = santaMarta();
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100)
      throw new Error('Nombre de proyecto inválido.');
    q.name = p.name.trim();
    const fields = {
      floors: [1, 20, true],
      storyHeight: [2, 6],
      fc: [21, 80],
      fy: [280, 550],
      fyt: [280, 420],
      es: [180000, 210000],
      gamma: [15, 28],
      poisson: [0.1, 0.3],
      dead: [0, DEAD_LOAD_MAX],
      live: [0, 30],
      seismicLive: [0, 1],
      slabEquivalent: [0, 0.5],
      beamB: [0.2, 1.5],
      beamH: [0.25, 2],
      columnFactor: [0.1, 1],
      beamFactor: [0.1, 1],
      phiA: [0.1, 1],
      phiP: [0.1, 1],
      phiR: [0.1, 1],
      r0DMO: [5, 5],
      r0DES: [7, 7],
      omega: [3, 3],
      selectedColumn: [1, 100, true],
      selectedFloor: [1, 20, true],
    };
    for (const [key, bounds] of Object.entries(fields)) q[key] = number(p[key], key, ...bounds);
    if (q.slabEquivalent >= q.beamH)
      throw new Error('La altura de viga debe superar el espesor macizo equivalente.');
    if (q.beamH >= q.storyHeight)
      throw new Error('La altura de viga debe ser menor que la altura de piso.');
    for (const axis of ['x', 'y']) {
      if (!Array.isArray(p[axis]) || p[axis].length < 2 || p[axis].length > 6)
        throw new Error('Cada dirección requiere entre 2 y 6 ejes.');
      q[axis] = p[axis].map((v) => number(v, 'Coordenada', 0, 100));
      if (
        q[axis][0] !== 0 ||
        q[axis].some((v, i, a) => i && (v - a[i - 1] < 2 || v - a[i - 1] > 12))
      )
        throw new Error('Los ejes deben iniciar en cero y definir luces entre 2 y 12 m.');
    }
    if ((q.x.length * q.y.length - 1) * q.floors > 500)
      throw new Error('El modelo supera 500 nudos elevados.');
    if (!Array.isArray(p.omitted) || p.omitted.length > 25)
      throw new Error('Lista de paneles inválida.');
    q.omitted = p.omitted.map((v) => {
      if (!Array.isArray(v) || v.length !== 2) throw new Error('Panel omitido inválido.');
      return [
        number(v[0], 'Panel X', 0, q.x.length - 2, true),
        number(v[1], 'Panel Y', 0, q.y.length - 2, true),
      ];
    });
    const s = p.section;
    if (!s) throw new Error('Falta la sección.');
    const sf = {
      b: [250, 2000],
      h: [250, 2000],
      cover: [25, 100],
      bar: [3, 11, true],
      tie: [3, 8, true],
      nx: [2, 12, true],
      ny: [2, 12, true],
      legsX: [2, 12, true],
      legsY: [2, 12, true],
      sEnd: [40, 300],
      sMid: [40, 500],
    };
    for (const [key, bounds] of Object.entries(sf)) q.section[key] = number(s[key], key, ...bounds);
    if (!BARS[s.bar] || !BARS[s.tie]) throw new Error('Barra no incluida en el catálogo.');
    const offset = s.cover + BARS[s.tie][0] + BARS[s.bar][0] / 2;
    if (2 * offset >= Math.min(s.b, s.h))
      throw new Error('El recubrimiento y las barras no caben en la sección.');
    if (!p.site || typeof p.site.code !== 'string' || !/^\d{5}$/.test(p.site.code))
      throw new Error('Municipio inválido.');
    q.site = {
      code: p.site.code,
      aa: number(p.site.aa, 'Aa', 0.01, 1),
      av: number(p.site.av, 'Av', 0.01, 1),
      soil: p.site.soil,
      group: p.site.group,
    };
    if (root.NSR_CATALOG) {
      const city = root.NSR_CATALOG.records.find((v) => v.code === q.site.code);
      if (!city || city.aa !== q.site.aa || city.av !== q.site.av)
        throw new Error('Los parámetros del sitio no coinciden con el catálogo normativo.');
    }
    if (
      !['A', 'B', 'C', 'D', 'E'].includes(q.site.soil) ||
      !['I', 'II', 'III', 'IV'].includes(q.site.group)
    )
      throw new Error('Suelo o grupo inválido.');
    for (const key of Object.keys(q.assumptions)) {
      if (typeof p.assumptions?.[key] !== 'boolean')
        throw new Error('Confirmación del modelo inválida.');
      q.assumptions[key] = p.assumptions[key];
    }
    for (const axis of ['x', 'y'])
      for (const key of Object.keys(q.joints[axis]))
        q.joints[axis][key] =
          p.joints?.[axis]?.[key] === null
            ? null
            : number(p.joints?.[axis]?.[key], 'Capacidad nominal de viga', 0, 100000);
    if (typeof p.joints?.source !== 'string' || p.joints.source.length > 200)
      throw new Error('Fuente de capacidades inválida.');
    q.joints.source = p.joints.source.trim();
    if (p.joints.at != null) {
      if (typeof p.joints.at.node !== 'string' || !NODE_KEY.test(p.joints.at.node))
        throw new Error('Ubicación de capacidades manuales inválida.');
      q.joints.at = {
        node: p.joints.at.node,
        floor: number(p.joints.at.floor, 'Piso de capacidades manuales', 1, 20, true),
      };
    } else if (
      q.joints.source &&
      ['x', 'y'].some((axis) => Object.values(q.joints[axis]).some((v) => v !== null))
    ) {
      const node = geometry(q).nodes.find((entry) => entry.id === q.selectedColumn);
      if (node && q.selectedFloor <= q.floors)
        q.joints.at = { node: node.key, floor: q.selectedFloor };
    }
    if (Object.hasOwn(p, 'beamFaces')) {
      if (!Array.isArray(p.beamFaces) || p.beamFaces.length > 2400)
        throw new Error('Lista de caras de viga inválida.');
      q.beamFaces = p.beamFaces.map(validateBeamFace);
      if (new Set(q.beamFaces.map(beamFaceKey)).size !== q.beamFaces.length)
        throw new Error('El proyecto contiene una cara de viga repetida.');
    }
    if (Object.hasOwn(p, 'beamAnchorages')) {
      if (!Array.isArray(p.beamAnchorages) || p.beamAnchorages.length > 2400)
        throw new Error('Lista de anclajes de viga inválida.');
      q.beamAnchorages = p.beamAnchorages.map(validateBeamAnchorage);
      if (new Set(q.beamAnchorages.map(beamFaceKey)).size !== q.beamAnchorages.length)
        throw new Error('El proyecto contiene un anclaje de cara repetido.');
    }
    if (Object.hasOwn(p, 'beamSplices')) {
      if (!Array.isArray(p.beamSplices) || p.beamSplices.length > 9600)
        throw new Error('Lista de traslapos de viga inválida.');
      q.beamSplices = p.beamSplices.map(validateBeamSplice);
      if (new Set(q.beamSplices.map(beamSpliceKey)).size !== q.beamSplices.length)
        throw new Error('El proyecto contiene un traslapo de cara repetido.');
    }
    if (Object.hasOwn(p, 'columnSplices')) {
      if (!Array.isArray(p.columnSplices) || p.columnSplices.length > 1440)
        throw new Error('Lista de traslapos de columna inválida.');
      q.columnSplices = p.columnSplices.map(validateColumnSplice);
      if (new Set(q.columnSplices.map(columnSpliceKey)).size !== q.columnSplices.length)
        throw new Error('El proyecto contiene un traslapo de columna repetido.');
    }
    for (const [key, validateFace, regime] of [
      ['jointDES', validateJointDES, 'DES'],
      ['jointDMO', validateJointDMO, 'DMO'],
    ]) {
      if (!Object.hasOwn(p, key)) continue;
      if (!Array.isArray(p[key]) || p[key].length > 500)
        throw new Error(`Lista de nudos ${regime} inválida.`);
      q[key] = p[key].map(validateFace);
      if (new Set(q[key].map(jointKey)).size !== q[key].length)
        throw new Error(`El proyecto contiene un nudo ${regime} repetido.`);
    }
    return q;
  }
  function geometry(p) {
    const panels = [],
      points = new Map(),
      edges = new Map();
    for (let j = 0; j < p.y.length - 1; j++)
      for (let i = 0; i < p.x.length - 1; i++) {
        if (p.omitted.some((v) => v[0] === i && v[1] === j)) continue;
        const keys = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ].map(([a, b]) => `${a}:${b}`);
        const panel = {
          i,
          j,
          x: p.x[i],
          y: p.y[j],
          lx: p.x[i + 1] - p.x[i],
          ly: p.y[j + 1] - p.y[j],
          keys,
        };
        panel.area = panel.lx * panel.ly;
        panels.push(panel);
        for (const key of keys) {
          const [a, b] = key.split(':').map(Number);
          points.set(key, {
            key,
            x: p.x[a],
            y: p.y[b],
            label: `${a + 1}${String.fromCharCode(65 + b)}`,
          });
        }
        keys.forEach((key, k) => {
          const next = keys[(k + 1) % 4],
            id = [key, next].sort().join('|');
          if (!edges.has(id)) edges.set(id, { id, keys: [key, next], panels: [] });
          edges.get(id).panels.push(panel);
        });
      }
    if (!panels.length) throw new Error('El modelo no tiene paneles activos.');
    const nodes = [...points.values()]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((v, i) => ({ ...v, id: i + 1 }));
    const area = panels.reduce((a, v) => a + v.area, 0);
    const center = {
      x: panels.reduce((a, v) => a + v.area * (v.x + v.lx / 2), 0) / area,
      y: panels.reduce((a, v) => a + v.area * (v.y + v.ly / 2), 0) / area,
    };
    const beams = [...edges.values()].map((e) => {
      const a = nodes.find((v) => v.key === e.keys[0]),
        b = nodes.find((v) => v.key === e.keys[1]);
      return { ...e, a, b, length: Math.hypot(a.x - b.x, a.y - b.y) };
    });
    // Connectivity is required; disconnected islands are outside the diaphragm model.
    const seen = new Set([nodes[0].key]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const e of beams)
        if (e.keys.some((k) => seen.has(k)))
          for (const k of e.keys)
            if (!seen.has(k)) {
              seen.add(k);
              changed = true;
            }
    }
    if (seen.size !== nodes.length) throw new Error('La planta contiene paneles desconectados.');
    return { panels, nodes, beams, area, center, width: p.x.at(-1), depth: p.y.at(-1) };
  }
  const api = Object.freeze({
    BARS,
    DEAD_LOAD_MAX,
    santaMarta,
    validate,
    geometry,
    beamFaceKey,
    beamFace,
    validateBeamFace,
    validateBeamAnchorage,
    beamSpliceKey,
    validateBeamSplice,
    columnSpliceKey,
    validateColumnSplice,
    jointKey,
    validateJointDES,
    validateJointDMO,
  });
  root.EspectraProject = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
