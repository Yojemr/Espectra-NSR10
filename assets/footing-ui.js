(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('footing-form');
  const inputs = $('footing-inputs');
  const cases = $('footing-cases');
  const status = $('footing-status');
  const results = $('footing-results');
  const diagramCase = $('footing-diagram-case');
  const bars = Object.keys(EspectraProject.BARS).map((n) => [n, 'No. ' + n]);
  const definitions = [
    ['b', 'Base B en X (m)'],
    ['l', 'Longitud L en Y (m)'],
    ['h', 'Espesor h (m)'],
    ['cx', 'Columna en X (m)'],
    ['cy', 'Columna en Y (m)'],
    ['fc', 'f′c (MPa)'],
    ['cover', 'Recubrimiento (mm)'],
    ['aggregate', 'Agregado (mm)'],
    ['barx', 'Barra en X', bars],
    ['bary', 'Barra en Y', bars],
    ['spacingx', 'Separación en X (mm)'],
    ['spacingy', 'Separación en Y (mm)'],
    ['weight', 'Peso unitario concreto (kN/m³)'],
    ['fill', 'Carga encima de zapata (kPa)'],
    [
      'basis',
      'Presión admisible',
      [
        ['net', 'Neta'],
        ['gross', 'Bruta'],
      ],
    ],
    ['allowable', 'Valor admisible (kPa)'],
    ['overburden', 'Presión vertical inicial (kPa)'],
    ['hookbar', 'Pasador con gancho de 90°', [['', 'Sin seleccionar'], ...bars]],
    ['hooklen', 'Gancho · longitud disponible (mm)'],
  ];
  const loadFields = [
    ['label', 'Nombre del caso', 'text'],
    [
      'type',
      'Combinación',
      [
        ['service', 'Servicio'],
        ['strength', 'Mayorada'],
      ],
    ],
    ['p', 'P (kN)'],
    ['mx', 'Mx (kN·m)'],
    ['my', 'My (kN·m)'],
    ['vx', 'Vx (kN)'],
    ['vy', 'Vy (kN)'],
    ['fd', 'Factor D adicional'],
  ];
  const fmt = (n, digits = 2) =>
    Number.isFinite(n) ? n.toLocaleString('es-CO', { maximumFractionDigits: digits }) : '—';
  let current;

  function field([name, title, options], value, prefix) {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement(Array.isArray(options) ? 'select' : 'input');
    input.name = name;
    if (prefix) input.id = prefix + name;
    if (Array.isArray(options)) {
      for (const [key, text] of options) input.append(new Option(text, key));
    } else {
      input.type = options || 'number';
      input.required = !['allowable', 'hooklen'].includes(name);
      if (input.type === 'number') input.step = 'any';
      else input.maxLength = 80;
    }
    if (value !== undefined && value !== null) input.value = value;
    label.append(input);
    return label;
  }

  for (const def of definitions) inputs.append(field(def, undefined, 'footing-'));
  function addCase(values = {}) {
    const group = document.createElement('fieldset');
    group.className = 'footing-case';
    const legend = document.createElement('legend');
    legend.textContent = 'Solicitaciones';
    group.append(legend);
    for (const def of loadFields)
      group.append(field(def, values[def[0]] ?? (['vx', 'vy'].includes(def[0]) ? 0 : undefined)));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Quitar caso';
    remove.addEventListener('click', () => {
      group.remove();
      delete cases.dataset.example;
      markEdited();
    });
    group.append(remove);
    cases.append(group);
  }
  function markEdited() {
    results.hidden = true;
    status.dataset.tone = '';
    status.textContent = 'Datos editados. Calcula para actualizar los resultados.';
  }
  function table(id, rows) {
    $(id).tBodies[0].replaceChildren(
      ...rows.map(({ values, tone }) => {
        const tr = document.createElement('tr');
        values.forEach((v, i) => {
          const cell = document.createElement(i ? 'td' : 'th');
          if (!i) cell.scope = 'row';
          if (i === values.length - 1 && tone) cell.dataset.tone = tone;
          cell.textContent = v;
          tr.append(cell);
        });
        return tr;
      }),
    );
  }
  function verdict(ratio) {
    return ratio > 1 + 1e-9 ? ['Excede', 'fail'] : ['Dentro del límite', ''];
  }
  function coreIndex(c, result, data) {
    const total = c.p + c.fd * result.uniform * result.area;
    return 6 * (Math.abs(c.my / (total * data.b)) + Math.abs(c.mx / (total * data.l)));
  }
  function render(result, data) {
    const hook = $('footing-hook');
    hook.hidden = !data.hookbar;
    if (data.hookbar) {
      const { ld, bend } = EspectraFooting.hookedDowel(Number(data.hookbar), data.fc);
      const checkLength =
        data.hooklen === null
          ? 'Falta la longitud disponible del detalle.'
          : data.hooklen >= ld
            ? 'La longitud ingresada alcanza el desarrollo básico.'
            : 'La longitud ingresada es menor que el desarrollo básico.';
      hook.textContent = `Pasador No. ${data.hookbar} · ℓdh básico ${fmt(ld)} mm · doblez interior mínimo ${fmt(bend)} mm. ${checkLength}`;
    }
    const expandedPressure = $('footing-pressure').tHead.rows[0].cells.length === 10;
    table(
      'footing-pressure',
      result.results.map((c) => {
        const state = c.state;
        if (state.error)
          return {
            values: [c.label, ...Array(expandedPressure ? 8 : 3).fill('—'), state.error],
            tone: 'fail',
          };
        const pending = c.type === 'service' && data.allowable === null;
        const comparison =
          c.type !== 'service'
            ? 'Caso mayorado'
            : pending
              ? 'Falta presión admisible'
              : verdict(c.netMax / data.allowable)[0] + ' · q comparada ' + fmt(c.netMax) + ' kPa';
        const color = pending
          ? 'review'
          : c.type === 'service' && c.netMax > data.allowable
            ? 'fail'
            : '';
        return {
          values: [
            c.label,
            ...(expandedPressure ? state.pressure.map((pressure) => fmt(pressure)) : []),
            fmt(Math.min(...state.linearCorners)),
            fmt(Math.max(...state.pressure)),
            ...(expandedPressure ? [fmt(coreIndex(c, result, data), 3)] : []),
            fmt(100 * state.fraction) + ' %',
            comparison,
          ],
          tone: color,
        };
      }),
    );
    const strength = [];
    const governing = new Map();
    const check = (label, checkName, demand, capacity, unit) => {
      const ratio = demand / capacity;
      const [value, tone] = verdict(ratio);
      if (ratio > (governing.get(checkName)?.ratio ?? -1))
        governing.set(checkName, { label, ratio });
      strength.push({
        values: [
          label,
          checkName,
          fmt(demand) + ' ' + unit,
          fmt(capacity) + ' ' + unit,
          value + ' · ' + fmt(ratio, 3),
        ],
        tone,
      });
    };
    const pending = (label, name, description) =>
      strength.push({
        values: [label, name, '—', '—', description],
        tone: 'review',
      });
    for (const c of result.results.filter((c) => c.type === 'strength')) {
      if (!c.cuts) {
        pending(c.label, 'Resistencia', 'Contacto sin solución');
        continue;
      }
      c.cuts.forEach((cut, i) => {
        const axis = i ? 'Y' : 'X',
          reinforcement = result.steel[i];
        for (const [side, name] of [
          [0, '−'],
          [1, '+'],
        ]) {
          check(c.label, 'Cortante ' + axis + name, cut.shear[side], cut.vc, 'kN');
        }
        if (cut.required === null || reinforcement.resistance === null)
          pending(
            c.label,
            'Flexión ' + axis,
            'La sección o el acero quedan fuera del cálculo controlado por tracción',
          );
        else {
          for (const [side, name] of [
            [0, '−'],
            [1, '+'],
          ])
            check(
              c.label,
              'Flexión inferior ' + axis + name,
              Math.max(0, cut.moments[side]),
              reinforcement.resistance,
              'kN·m',
            );
          check(c.label, 'Acero ' + axis, cut.required, reinforcement.as, 'mm²');
          if (!cut.bandOK)
            pending(
              c.label,
              'Distribución ' + axis,
              'Revisar franja central y franjas laterales C.15.4.4',
            );
        }
        if (cut.top > 1e-7)
          pending(c.label, 'Flexión superior ' + axis, 'Demanda ' + fmt(cut.top) + ' kN·m');
      });
      if (c.punch) {
        check(c.label, 'Punzonamiento directo', Math.abs(c.punch.shear), c.punch.vc, 'kN');
        check(c.label, 'Esfuerzo máximo de punzonamiento', c.punch.stress, c.punch.limit, 'kPa');
      } else pending(c.label, 'Punzonamiento', 'Perímetro de cuatro lados intercepta el borde');
      if (c.p >= 0) check(c.label, 'Aplastamiento sobre la zapata', c.p, c.bearing, 'kN');
      pending(
        c.label,
        'Transferencia columna–zapata',
        'Requiere verificar el concreto de la columna y el refuerzo de la interfaz según C.15.8',
      );
    }
    table('footing-strength', strength);
    const worst = [...governing].sort((a, b) => b[1].ratio - a[1].ratio)[0];
    $('footing-governing').textContent = worst
      ? `Mayor relación demanda/capacidad · ${worst[0]} · ${worst[1].label} · ${fmt(worst[1].ratio, 3)}`
      : '';
    table(
      'footing-rebar',
      result.steel.map((r, i) => {
        const pass = r.spacingOK && r.available >= r.ld;
        return {
          values: [
            i ? 'Y' : 'X',
            fmt(r.d),
            r.count + ' No. ' + (i ? data.bary : data.barx),
            fmt(r.spacing),
            fmt(r.as),
            fmt(r.available) + ' / ' + fmt(r.ld),
            pass ? 'Dentro del límite' : 'Revisar separación o longitud recta',
          ],
          tone: pass ? '' : 'fail',
        };
      }),
    );
    const previous = diagramCase.selectedIndex;
    diagramCase.replaceChildren(...result.results.map((c, i) => new Option(c.label, i)));
    if (previous >= 0 && previous < result.results.length) diagramCase.selectedIndex = previous;
    drawCase();
    const view = results.querySelector('[data-foundation-view]');
    if (view) {
      view.foundationModel = { kind: 'footing', data, steel: result.steel };
      view.querySelector('[data-view-caption]').textContent =
        fmt(data.b) +
        ' × ' +
        fmt(data.l) +
        ' × ' +
        fmt(data.h) +
        ' m · ' +
        result.steel
          .map(
            (steel, i) =>
              steel.count + ' No. ' + (i ? data.bary : data.barx) + ' en ' + (i ? 'Y' : 'X'),
          )
          .join(' · ') +
        ' · Recubrimiento ' +
        fmt(data.cover) +
        ' mm. El tramo de columna es ilustrativo.';
      view.dispatchEvent(new Event('foundation-model'));
    }
  }

  function drawStrengthDetail(c) {
    const detail = $('footing-detail');
    if (!detail) return;
    detail.hidden = !c.cuts;
    if (detail.hidden) return;
    $('footing-punch-detail').textContent = c.punch
      ? 'Punzonamiento C.11.11 · Límites nominales de esfuerzo (C.11-31 a C.11-33) ' +
        c.punch.nominal.map((value) => fmt(value / 1000, 3)).join(' / ') +
        ' MPa · Esfuerzo de diseño gobernante ' +
        fmt(c.punch.limit / 1000, 3) +
        ' MPa.'
      : 'El perímetro crítico de cuatro lados intercepta un borde de la zapata.';
    const { loadedArea, supportArea, bearingFactor, basicBearing, interfaceSteel } =
      c.bearingDetail;
    $('footing-bearing-detail').textContent =
      'Aplastamiento en la zapata · A₁ ' +
      fmt(loadedArea, 3) +
      ' m² · A₂ ' +
      fmt(supportArea, 3) +
      ' m² · Factor ' +
      fmt(bearingFactor, 3) +
      ' · Resistencia básica / confinada ' +
      fmt(basicBearing) +
      ' / ' +
      fmt(c.bearing) +
      ' kN · Acero mínimo en la interfaz ' +
      fmt(interfaceSteel) +
      ' mm².';
    table(
      'footing-strips',
      c.cuts.flatMap((cut, axis) =>
        cut.strips.map((strip, side) => ({
          values: [
            (axis ? 'Y' : 'X') + (side ? '+' : '−'),
            ...(strip
              ? [
                  fmt(strip.area, 3),
                  strip.pressures.map((value) => fmt(value)).join(' / '),
                  fmt(strip.average),
                  fmt(strip.force),
                ]
              : ['—', '—', '—', 'Fuera de la base']),
          ],
        })),
      ),
    );
  }

  function svg(tag, attributes, content) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    return node;
  }
  function drawCase() {
    const { result, data } = current;
    const c = result.results[Number(diagramCase.value)],
      state = c.state;
    drawStrengthDetail(c);
    $('footing-case-title').textContent = c.label;
    $('footing-case-detail').textContent =
      state.error ||
      (state.fraction < 1 - 1e-9
        ? 'Contacto parcial. La zona sin presión queda fuera del área comprimida.'
        : 'Contacto completo. La presión varía linealmente entre las esquinas.');
    const scale = Math.min(278 / data.b, 226 / data.l);
    const x = (v) => 230 + v * scale,
      y = (v) => 164 - v * scale;
    const draw = $('footing-plan');
    const color = 'var(--topic)';
    const rect = (w, l, extra) =>
      svg('rect', {
        x: x(-w / 2),
        y: y(l / 2),
        width: w * scale,
        height: l * scale,
        fill: 'none',
        stroke: 'currentColor',
        ...extra,
      });
    const text = (a, b, label, textAnchor = 'middle') =>
      svg(
        'text',
        { x: a, y: b, fill: 'currentColor', 'font-size': 12, 'text-anchor': textAnchor },
        label,
      );
    draw.replaceChildren();
    if (!state.error)
      draw.append(
        svg('polygon', {
          points: state.polygon.map(([a, b]) => x(a) + ',' + y(b)).join(' '),
          fill: color,
          'fill-opacity': 0.25,
        }),
      );
    draw.append(
      rect(data.b, data.l, { 'stroke-width': 2 }),
      svg('path', {
        d:
          'M ' +
          x(-data.b / 2) +
          ' ' +
          y(0) +
          ' H ' +
          x(data.b / 2) +
          ' M ' +
          x(0) +
          ' ' +
          y(data.l / 2) +
          ' V ' +
          y(-data.l / 2),
        stroke: color,
        'stroke-dasharray': '5 5',
      }),
      rect(data.cx, data.cy, { fill: 'var(--surface-muted)', 'stroke-width': 2 }),
    );
    if (c.punch) draw.append(rect(c.punch.wx, c.punch.wy, { 'stroke-dasharray': '4 4' }));
    draw.append(
      text(x(data.b / 2) + 12, y(0) + 4, '+X', 'start'),
      text(x(0), y(data.l / 2) - 23, '+Y'),
      text(x(0), y(-data.l / 2) + 40, 'B = ' + fmt(data.b) + ' m · L = ' + fmt(data.l) + ' m'),
    );
    if (!state.error) {
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].forEach(([i, j], k) =>
        draw.append(
          text(
            x((i * data.b) / 2),
            y((j * data.l) / 2) + (j > 0 ? -7 : 15),
            fmt(state.pressure[k]) + ' kPa',
          ),
        ),
      );
    }
    const facts = [
      ['Área', fmt(result.area) + ' m²'],
      ['Ix / Iy', fmt(result.ix) + ' / ' + fmt(result.iy) + ' m⁴'],
    ];
    if (!state.error) {
      const total = c.p + c.fd * result.uniform * result.area;
      const ex = c.my / total,
        ey = c.mx / total;
      facts.push(
        ['Presión media bruta', fmt(total / result.area) + ' kPa'],
        ['eₓ / eᵧ', fmt(ex * 1000) + ' / ' + fmt(ey * 1000) + ' mm'],
        ['6(|eₓ|/B + |eᵧ|/L)', fmt(coreIndex(c, result, data), 3)],
        ['Área comprimida', fmt(100 * state.fraction) + ' %'],
      );
      if (c.punch)
        facts.push(
          ['d medio / b₀', fmt(c.punch.d * 1000) + ' / ' + fmt(c.punch.b0 * 1000) + ' mm'],
          ['Reacción dentro del perímetro', fmt(c.punch.inner) + ' kN'],
        );
    }
    $('footing-facts').replaceChildren(
      ...facts.flatMap(([term, value]) => {
        const dt = document.createElement('dt'),
          dd = document.createElement('dd');
        dt.textContent = term;
        dd.textContent = value;
        return [dt, dd];
      }),
    );
  }

  function calculate(square = false) {
    if (!form.reportValidity()) {
      results.hidden = true;
      return;
    }
    try {
      const read = (scope, [name, , kind]) => {
        const input = scope.querySelector('[name="' + name + '"]');
        return kind === 'text' || Array.isArray(kind)
          ? input.value
          : input.value === '' && ['allowable', 'hooklen'].includes(name)
            ? null
            : input.valueAsNumber;
      };
      const data = Object.fromEntries(definitions.map((def) => [def[0], read(inputs, def)]));
      data.barx = Number(data.barx);
      data.bary = Number(data.bary);
      data.net = data.basis === 'net';
      const load = Array.from(cases.children, (group) =>
        Object.fromEntries(loadFields.map((def) => [def[0], read(group, def)])),
      );
      if (!load.some((c) => c.type === 'service') || !load.some((c) => c.type === 'strength'))
        throw new Error('Agrega al menos un caso de servicio y uno mayorado.');
      if (square) data.b = data.l = EspectraFooting.squareTrial(data, load);
      current = { data, result: EspectraFooting.analyze(data, load) };
      if (square) $('footing-b').value = $('footing-l').value = data.b;
      results.hidden = false;
      render(current.result, data);
      status.dataset.tone = '';
      status.textContent = square
        ? 'Tanteo de servicio · Lado ' + fmt(data.b) + ' m · ' + load.length + ' casos evaluados.'
        : 'Cálculo actualizado para ' + load.length + ' casos.';
    } catch (error) {
      results.hidden = true;
      status.dataset.tone = 'alert';
      status.textContent = error.message;
    }
  }

  function example() {
    $('footing-import-status').textContent = '';
    const sample = {
      b: 3.3,
      l: 3.3,
      h: 0.6,
      cx: 0.5,
      cy: 0.5,
      fc: 21,
      cover: 75,
      aggregate: 19,
      barx: 8,
      bary: 8,
      spacingx: 150,
      spacingy: 150,
      weight: 0,
      fill: 0,
      basis: 'net',
      allowable: 198.4,
      overburden: 0,
      hookbar: 8,
      hooklen: '',
    };
    for (const [key, value] of Object.entries(sample)) $('footing-' + key).value = value;
    cases.replaceChildren();
    cases.dataset.example = 'true';
    addCase({ label: 'Notas · servicio', type: 'service', p: 850, mx: 280, my: 175, fd: 1 });
    addCase({ label: 'Notas · mayorada', type: 'strength', p: 1300, mx: 450, my: 300, fd: 1.2 });
    status.dataset.tone = '';
    status.textContent =
      'Ejemplo de clase. Presión neta 198,4 kPa = 220 − 18 × 1,20. Espesor inicial de 600 mm y pesos adicionales en cero, según el cálculo de presiones de las notas. Parrilla editable.';
    results.hidden = true;
  }

  function connectProject() {
    const support = $('footing-support'),
      button = $('footing-import'),
      note = $('footing-import-status');
    let project, active;
    try {
      const saved = sessionStorage.getItem('espectra.building.active.v1');
      if (saved) project = EspectraProject.validate(JSON.parse(saved));
    } catch {}
    if (!project) {
      note.textContent =
        'Para traer cargas gravitacionales, calcula primero el edificio en Concreto en esta pestaña.';
      return;
    }
    for (const node of EspectraProject.geometry(project).nodes)
      support.append(new Option(node.label, node.id, false, node.id === project.selectedColumn));
    support.disabled = false;
    button.disabled = false;
    $('footing-example').addEventListener('click', () => {
      active?.terminate();
      active = null;
      button.disabled = false;
    });
    button.addEventListener('click', () => {
      active?.terminate();
      const column = Number(support.value),
        label = support.selectedOptions[0].textContent;
      try {
        const worker = new Worker('assets/structure-worker.js?v=0.7.1');
        active = worker;
        note.textContent = 'Calculando acciones gravitacionales en la base…';
        button.disabled = true;
        function finish(error, data) {
          worker.terminate();
          if (active !== worker) return;
          active = null;
          button.disabled = false;
          if (error) {
            note.textContent = error;
            return;
          }
          for (const key of ['cx', 'cy', 'fc']) $('footing-' + key).value = data[key];
          const replaceExample = cases.dataset.example === 'true';
          if (replaceExample) cases.replaceChildren();
          delete cases.dataset.example;
          for (const c of data.cases)
            addCase({ ...c, label: (label + ' · ' + c.label).slice(0, 80) });
          note.textContent =
            (replaceExample ? 'Casos del ejemplo reemplazados. ' : '') +
            'Casos gravitacionales añadidos para la columna ' +
            label +
            '. Agrega las combinaciones sísmicas aplicables como casos concurrentes.';
          markEdited();
        }
        worker.onmessage = ({ data }) => finish(data.error, data.result);
        worker.onerror = () => finish('No se pudo iniciar el cálculo del pórtico en el navegador.');
        worker.postMessage({ kind: 'footing-base', project, column });
      } catch (error) {
        note.textContent = error.message;
      }
    });
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    calculate();
  });
  form.addEventListener('input', markEdited);
  cases.addEventListener('input', () => {
    delete cases.dataset.example;
  });
  $('footing-example').addEventListener('click', example);
  $('footing-square')?.addEventListener('click', () => calculate(true));
  $('footing-add').addEventListener('click', () => {
    delete cases.dataset.example;
    addCase();
    markEdited();
  });
  diagramCase.addEventListener('change', drawCase);
  example();
  connectProject();
})();
