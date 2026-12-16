(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('pier-form');
  const results = $('pier-results');
  const status = $('pier-status');
  const fmt = (n, digits = 2) =>
    Number.isFinite(n) ? n.toLocaleString('es-CO', { maximumFractionDigits: digits }) : '—';
  const geometry = [
    ['load', 'Carga de servicio Pₛ (kN)'],
    ['adjustment', 'Ajuste axial de servicio (kN)'],
    ['pressure', 'q admisible de punta (kPa)'],
    ['factor', 'Factor docente Ω'],
    ['shaft', 'Diámetro exterior del fuste (m)'],
    ['wall', 'Pared de fuste hueco (m)', false],
    ['tip', 'Diámetro de campana (m)'],
    ['length', 'Longitud recta del fuste (m)', false],
    ['rim', 'Altura del borde h₁ (m)'],
    ['angle', 'Pendiente desde la horizontal (°)'],
    ['lower', 'Altura adicional mínima (m)'],
  ];
  const shaft = [
    ['fc', 'f′c (MPa)'],
    [
      'ductility',
      'Disipación de energía',
      [
        ['DMI', 'DMI'],
        ['DMO', 'DMO'],
        ['DES', 'DES'],
      ],
    ],
    [
      'bar',
      'Barra longitudinal',
      Object.keys(EspectraProject.BARS).map((value) => [value, 'No. ' + value]),
    ],
    ['dead', 'D en el fuste (kN)', false],
    ['live', 'L en el fuste (kN)', false],
    ['seismic', '|E| en el fuste (kN)', false],
  ];
  const defaults = { adjustment: 0, factor: 1, lower: 0, ductility: 'DMO', bar: 6 };
  const sample = {
    ...defaults,
    load: 3496,
    pressure: 200,
    factor: 1.25,
    shaft: 4.8,
    tip: 5.3,
    rim: 0.3,
    angle: 60,
    fc: 21,
  };

  for (const [container, fields] of [
    [$('pier-geometry'), geometry],
    [$('pier-shaft'), shaft],
  ]) {
    for (const [name, title, kind] of fields) {
      const label = document.createElement('label');
      label.textContent = title;
      const input = document.createElement(Array.isArray(kind) ? 'select' : 'input');
      input.name = name;
      if (Array.isArray(kind)) {
        for (const [value, text] of kind) input.append(new Option(text, value));
      } else {
        input.type = 'number';
        input.step = 'any';
        input.required = kind !== false;
      }
      input.value = defaults[name] ?? '';
      label.append(input);
      container.append(label);
    }
  }

  function facts(id, values) {
    $(id).replaceChildren(
      ...values.flatMap(([term, value]) => {
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = term;
        dd.textContent = value;
        return [dt, dd];
      }),
    );
  }

  function row(values, tone = '') {
    const tr = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement(index ? 'td' : 'th');
      if (!index) cell.scope = 'row';
      if (index === values.length - 1) cell.dataset.tone = tone;
      cell.textContent = value;
      tr.append(cell);
    });
    return tr;
  }

  function render(data, r) {
    const pass = r.designPressure <= data.pressure;
    facts('pier-tip', [
      ['Carga de servicio en punta', fmt(r.tipLoad) + ' kN'],
      ['Área de punta', fmt(r.baseArea, 3) + ' m²'],
      ['Diámetro teórico sin Ω', fmt(r.straightDiameter, 3) + ' m'],
      ['Diámetro teórico con Ω', fmt(r.minimumTip, 3) + ' m'],
      ['Presión P/A', fmt(r.workingPressure) + ' kPa'],
      ['Presión ΩP/A', fmt(r.designPressure) + ' kPa'],
      ['Estado', pass ? 'Dentro del límite de punta' : 'Excede el límite de punta'],
    ]);
    $('pier-tip').lastElementChild.dataset.tone = pass ? '' : 'fail';
    facts('pier-shape', [
      ['Diámetro exterior de fuste', fmt(data.shaft, 3) + ' m'],
      ['Diámetro interior de fuste', fmt(r.bore, 3) + ' m'],
      ['Diámetro de campana', fmt(data.tip, 3) + ' m'],
      ['Base h₁ / tramo inclinado h₂', fmt(data.rim, 3) + ' / ' + fmt(r.taper, 3) + ' m'],
      ['Altura H del criterio docente', fmt(r.teachingHeight, 3) + ' m'],
      ['Altura adicional h₃', fmt(r.baseExtension, 3) + ' m'],
      ['Altura total de campana', fmt(r.height, 3) + ' m'],
      ['Volumen de campana', fmt(r.bellVolume, 3) + ' m³'],
      [
        'Volumen total',
        r.totalVolume === null ? 'Longitud sin definir' : fmt(r.totalVolume, 3) + ' m³',
      ],
    ]);
    $('pier-sensitivity').replaceChildren(
      ...[1, 2, 4, 6].map((ratio) => {
        const q = data.pressure * ratio;
        return row([
          fmt(q),
          fmt(EspectraBelledPier.theoreticalDiameter(r.tipLoad * data.factor, q), 3),
        ]);
      }),
    );
    $('pier-checks').replaceChildren(
      ...r.limits.map(({ code, demand, capacity }) => {
        const fail = demand !== null && demand > capacity;
        return row(
          [
            code,
            fmt(demand),
            fmt(capacity),
            demand === null ? 'Sin solicitación ingresada' : fail ? 'Excede' : 'Dentro del límite',
          ],
          demand === null ? 'review' : fail ? 'fail' : '',
        );
      }),
    );
    facts('pier-steel', [
      ['f′c ≥ 17,5 MPa', data.fc >= 17.5 ? 'Dentro del límite' : 'f′c inferior al mínimo'],
      ['Área de sección de concreto', fmt(r.shaftArea, 3) + ' m²'],
      ['Cuantía mínima longitudinal', fmt(r.rho * 100, 3) + ' %'],
      ['Acero longitudinal mínimo', fmt(r.standardArea, 0) + ' mm²'],
      ['Número de barras por cuantía', r.minimumBars + ' No. ' + data.bar],
      [
        'Longitud mínima armada',
        r.reinforcedLength === null ? 'Longitud sin definir' : fmt(r.reinforcedLength, 3) + ' m',
      ],
      ['Estribo mínimo', 'No. ' + r.tieBar],
      [
        'Separación máxima en cabeza',
        fmt(r.tieHeadMaximum, 0) + ' mm · primeros ' + fmt(r.tieZone) + ' m',
      ],
      ['Separación máxima en resto armado', fmt(r.tieMaximum, 0) + ' mm'],
    ]);
    $('pier-steel').children[1].dataset.tone = data.fc < 17.5 ? 'fail' : '';
    const view = results.querySelector('[data-foundation-view]');
    view.foundationModel = { kind: 'pier', data, result: r };
    const reach =
      data.length === null
        ? 'Tramo de fuste ilustrativo. Longitud por definir.'
        : 'Fuste recto ' + fmt(data.length, 3) + ' m.';
    view.querySelector('[data-view-caption]').textContent =
      'Fuste Ø ' +
      fmt(data.shaft) +
      ' m · Campana Ø ' +
      fmt(data.tip) +
      ' m · Altura de campana ' +
      fmt(r.height, 3) +
      ' m. ' +
      reach +
      ' Geometría de concreto.';
    view.dispatchEvent(new Event('foundation-model'));
  }

  function calculate() {
    const data = {};
    for (const [name, , kind] of [...geometry, ...shaft]) {
      const field = form.elements.namedItem(name);
      data[name] = Array.isArray(kind)
        ? field.value
        : field.value === ''
          ? null
          : field.valueAsNumber;
    }
    try {
      const result = EspectraBelledPier.analyze(data);
      results.hidden = false;
      render(data, result);
      status.dataset.tone = '';
      status.textContent = 'Resultados actualizados.';
    } catch (error) {
      results.hidden = true;
      status.dataset.tone = 'alert';
      status.textContent = error.message;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    calculate();
  });
  form.addEventListener('input', () => {
    results.hidden = true;
    status.textContent = 'Calcula para actualizar los resultados.';
    status.dataset.tone = '';
  });
  $('pier-example').addEventListener('click', () => {
    for (const [name] of [...geometry, ...shaft])
      form.elements.namedItem(name).value = sample[name] ?? '';
    $('pier-origin').hidden = false;
    calculate();
  });
})();
