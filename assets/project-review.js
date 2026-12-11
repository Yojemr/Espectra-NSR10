(function (root) {
  'use strict';
  const sessionKey = 'espectra.building.active.v1';
  const workerUrl = 'assets/structure-worker.js?v=0.6.0-pdelta-modal';
  const $ = (id) => document.getElementById(id);
  const fmt = (n, digits = 1) => n.toLocaleString('es-CO', { maximumFractionDigits: digits });
  function el(tag, content, cssClass) {
    const element = document.createElement(tag);
    if (content !== undefined) element.textContent = content;
    if (cssClass) element.className = cssClass;
    return element;
  }
  const markup = {
    overview: `<section
              class="panel configuration-panel"
              id="resumen-proyecto"
              aria-labelledby="project-overview-heading"
            >
              <h2 id="project-overview-heading">Resumen del proyecto</h2>
              <p id="project-overview-name" class="project-overview-name"></p>
              <p id="project-overview-context" class="building-caption"></p>
              <p id="project-overview-method" class="configuration-callout"></p>
              <dl id="project-overview-metrics" class="project-overview-metrics"></dl>
            </section>`,
    analysis: `<section class="panel configuration-panel" id="analisis-proyecto" aria-labelledby="project-analysis-heading">
              <h2 id="project-analysis-heading">Análisis de resultados</h2>
              <ul id="project-overview-analysis" class="configuration-summary" aria-label="Interpretación de los resultados"></ul>
            </section>`,
    configuration: `<section
              class="panel configuration-panel"
              id="irregularidades"
              aria-labelledby="configuration-heading"
            >
              <p class="eyebrow">A.3.3 · CONFIGURACIÓN ESTRUCTURAL</p>
              <h2 id="configuration-heading">Irregularidades en planta y altura</h2>
              <p id="configuration-overview" class="configuration-callout" role="status"></p>
              <p id="configuration-scope" class="reading-guide"></p>
              <div class="configuration-factors" id="configuration-factors"></div>
              <details open>
                <summary>Planta · tabla A.3-6</summary>
                <ul class="configuration-list" id="configuration-plan"></ul>
              </details>
              <details id="configuration-height-details">
                <summary>Altura · tabla A.3-7</summary>
                <ul class="configuration-list" id="configuration-height"></ul>
              </details>
              <details>
                <summary>Torsión accidental por piso y dirección</summary>
                <p class="reading-guide">
                  Para cada piso y eje se muestra el caso de excentricidad ±5 % con el mayor
                  cociente. Ambos extremos son del mismo caso y se leen de menor a mayor coordenada
                  transversal, con Aₓ = 1.
                </p>
                <div
                  class="table-scroll stability-table"
                  role="region"
                  aria-label="Torsión accidental por piso"
                  tabindex="0"
                >
                  <table id="configuration-torsion">
                    <thead>
                      <tr>
                        <th scope="col">Piso</th>
                        <th scope="col">Eje</th>
                        <th scope="col">Excentricidad</th>
                        <th scope="col">Δ extremo inicial (mm)</th>
                        <th scope="col">Δ extremo final (mm)</th>
                        <th scope="col">Δ máx. / promedio</th>
                        <th scope="col">Tipo</th>
                      </tr>
                    </thead>
                    <tbody></tbody>
                  </table>
                </div>
              </details>
              <div class="beam-action-links">
                <a
                  href="https://idrd.gov.co/sites/default/files/documentos/Construcciones/titulo-a-nsr-100.pdf#page=71"
                  target="_blank"
                  rel="noopener noreferrer"
                  >Tablas A.3-6 y A.3-7 ↗</a
                >
                <a
                  href="https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0092_2011.htm"
                  target="_blank"
                  rel="noopener noreferrer"
                  >Decreto 092 de 2011 ↗</a
                >
              </div>
            </section>`,
  };
  function configurationState(text, state) {
    const label = el('span', undefined, 'configuration-state');
    label.dataset.state = state;
    if (state === 'detected') {
      const icon = el('span', '⚠︎', 'configuration-icon');
      icon.setAttribute('aria-hidden', 'true');
      label.append(icon);
    }
    label.append(text);
    return label;
  }
  function projectOverview(result, detected, onExplore) {
    const {
      project: p,
      geometry: g,
      hazard,
      weight,
      gravity,
      regimes,
      storeys,
      secondOrder,
    } = result;
    $('project-overview-name').textContent = p.name;
    $('project-overview-context').textContent =
      `${result.siteName ?? p.site.code} · amenaza ${hazard.toLowerCase()} · suelo ${p.site.soil} · uso ${p.site.group} · ${p.floors} pisos · ${fmt(p.floors * p.storyHeight, 2)} m de altura`;
    const methods = {
      low: 'A.3.4.2.1(a) admite FHE en amenaza baja.',
      intermediate: 'A.3.4.2.1(b) admite FHE para amenaza intermedia y grupo de uso I.',
      regular: 'El pórtico cumple los criterios evaluados para FHE de A.3.4.2.1(c).',
      small: 'El pórtico cumple los criterios evaluados para FHE de A.3.4.2.1(d).',
      dynamic:
        'La configuración evaluada requiere análisis dinámico según A.3.4.2.2. Los resultados FHE son referenciales.',
      review:
        'La aplicabilidad de FHE requiere confirmar la configuración estructural. Los resultados son referenciales.',
      soil: 'El período estimado supera dos veces Tc para el perfil de suelo. A.3.4.2.2(e) requiere evaluar análisis dinámico e interacción suelo–estructura.',
    };
    $('project-overview-method').replaceChildren(
      configurationState('Método de análisis', result.fheAllowed ? 'clear' : 'detected'),
      el('span', methods[result.configuration.method]),
    );
    $('project-overview-metrics').replaceChildren(
      ...[
        ['Planta modelada por piso', fmt(g.area, 2) + ' m²'],
        ['Peso sísmico', fmt(weight, 2) + ' kN'],
        [
          'Columna activa',
          `${g.nodes.find(({ id }) => id === p.selectedColumn).label} · piso ${p.selectedFloor}`,
        ],
      ].map(([label, value]) => {
        const item = el('div');
        item.append(el('dt', label), el('dd', value));
        return item;
      }),
    );
    const flatten = (levels) =>
      ['x', 'y'].flatMap((axis) => levels[axis].map((level) => ({ axis, ...level })));
    const ordered = flatten(storeys);
    const max = (values, key) => values.reduce((a, b) => (b[key] > a[key] ? b : a));
    const drift = max(ordered, 'drift'),
      q = max(ordered, 'q');
    const where = ({ floor, axis }) => `piso ${floor} en ${axis.toUpperCase()}`;
    const second =
      secondOrder?.status === 'solved'
        ? max(
            ['x', 'y'].flatMap((axis) =>
              secondOrder[axis].flatMap((cases, i) =>
                cases.map(({ cmDrift }, sign) => ({ floor: i + 1, axis, cmDrift, sign })),
              ),
            ),
            'cmDrift',
          )
        : null;
    const column = g.nodes.find(({ id }) => id === p.selectedColumn);
    const usage = (regime) => {
      const { axial, ratio } = regimes[regime].governing;
      return Number.isFinite(ratio) ? fmt(Math.max(axial, ratio), 2) : 'fuera de capacidad';
    };
    const columnExceeds = ['DMO', 'DES'].some((regime) => {
      const { axial, ratio } = regimes[regime].governing;
      return Math.max(axial, ratio) > 1;
    });
    const steps = [
      [
        'Cargas y masa sísmica',
        `D = ${fmt(gravity.totalDead, 2)} kN y L = ${fmt(gravity.totalLive, 2)} kN. La reacción vertical por D es ${fmt(result.checks.gravityBase, 2)} kN y equilibra la carga muerta.`,
        'cargas.html#desglose-gravitacional',
      ],
      [
        'Configuración estructural',
        detected.length
          ? `Se identificaron ${detected.map(({ code }) => code).join(', ')}. La revisión distingue los criterios aplicables de las comprobaciones complementarias.`
          : 'Los criterios calculados no detectaron irregularidades. Los criterios parciales y pendientes siguen visibles.',
        '#irregularidades',
        detected.length > 0,
      ],
      [
        'Fuerzas y derivas de primer orden',
        `Cortante basal X / Y de ${fmt(storeys.x[0].shear, 2)} / ${fmt(storeys.y[0].shear, 2)} kN. La deriva de borde máxima es ${fmt(100 * drift.drift, 3)} % en el ${where(drift)}.`,
        '#fuerzas-sismicas',
        false,
        drift,
      ],
      [
        'Estabilidad P–Δ',
        `Q máximo de ${fmt(q.q, 4)} en el ${where(q)}.${q.q > 0.3 ? ' Supera 0,30 y requiere revisión adicional.' : q.q > 0.1 ? ' Supera 0,10 y requiere considerar efectos de segundo orden.' : ''}`,
        '#estabilidad',
        q.q > 0.3,
        q,
      ],
      [
        'Respuesta de segundo orden',
        second
          ? `Con D + L nominales, la deriva máxima del centro de masa es ${fmt((100 * second.cmDrift) / p.storyHeight, 3)} % en el ${where(second)}.`
          : 'El cálculo de segundo orden no produjo resultados utilizables para el caso.',
        '#segundo-orden',
        !second,
        second,
      ],
      [
        'Verificación de la columna activa',
        `Columna ${column.label} · piso ${p.selectedFloor}. Máxima relación demanda/capacidad en primer orden: DMO ${usage('DMO')} · DES ${usage('DES')}.`,
        'estructura.html#interaction-panel',
        columnExceeds,
      ],
    ];
    if (result.modal && !result.modal.error) {
      const { modes, selected } = result.modal;
      const { x, y } = modes[selected - 1];
      steps.splice(3, 0, [
        'Análisis modal',
        `El primer modo tiene un período de ${fmt(modes[0].period, 3)} s. Con ${selected} modos se acumula ${fmt(100 * x.accumulated, 2)} % en X y ${fmt(100 * y.accumulated, 2)} % en Y.`,
        '#analisis-modal',
      ]);
    }
    const topic = document.body.dataset.topic;
    if (topic === 'cargas') {
      const combo = (mode) => {
        const { family, patternName, end } = regimes[mode].governing;
        return `${mode} ${family} · ${patternName.toLowerCase()}, extremo ${end.toLowerCase()}`;
      };
      steps.splice(1, 0, [
        'Combinaciones de la columna',
        `Para ${column.label} en el piso ${p.selectedFloor}, las combinaciones que gobiernan la interacción son ${combo('DMO')} y ${combo('DES')}.`,
        'cargas.html#combinaciones-columna',
      ]);
    }
    if (topic === 'concreto') {
      steps.unshift(steps.pop());
      const joint = (mode) =>
        ['x', 'y']
          .map((axis) => {
            const { ratio } = regimes[mode].joint[axis];
            return `${axis.toUpperCase()} ${ratio === null ? 'pendiente' : fmt(ratio, 2)}`;
          })
          .join(' · ');
      steps.splice(1, 0, [
        'Columna fuerte · viga débil',
        `Relación de capacidades en el nudo activo. DMO ${joint('DMO')}. DES ${joint('DES')}.`,
        'estructura.html#nudo',
      ]);
    }
    $('project-overview-analysis').replaceChildren(
      ...steps.map(([title, description, href, alert, controlling]) => {
        const row = el('li');
        const link = el('a');
        const seismic = [
          '#fuerzas-sismicas',
          '#estabilidad',
          '#segundo-orden',
          '#analisis-modal',
        ].includes(href);
        const url = new URL(seismic ? 'respuesta-sismica.html' + href : href, location.href);
        if (seismic && controlling && !onExplore) {
          url.searchParams.set('eje', controlling.axis);
          if (href === '#segundo-orden') url.searchParams.set('caso', String(controlling.sign));
        }
        link.href = url.pathname === location.pathname && !url.search ? url.hash : url.href;
        link.append(configurationState(title, alert ? 'detected' : 'clear'));
        if (controlling && onExplore)
          link.addEventListener('click', () => onExplore(href, controlling));
        row.append(link, el('p', description));
        return row;
      }),
    );
  }
  function render(result, onExplore) {
    const configuration = result.configuration,
      { criteria, torsion, plan, mass, phiP, phiA } = configuration;
    const detected = criteria.filter(({ state }) => state === 'detected');
    const unresolved = criteria.filter(
      ({ review, state }) => review && ['pending', 'partial'].includes(state),
    );
    $('configuration-overview').replaceChildren(
      configurationState(
        detected.length ? 'Irregularidades detectadas' : 'Resultados por criterio',
        detected.length ? 'detected' : 'clear',
      ),
      el(
        'span',
        `${detected.length ? detected.map(({ code }) => code).join(' · ') + '. ' : ''}${unresolved.length ? `Revisión aplicable por completar: ${unresolved.map(({ code }) => code).join(', ')}.` : 'Revisión dentro del alcance del modelo.'}`,
      ),
    );
    $('configuration-scope').textContent = criteria.some(({ review }) => !review)
      ? 'La amenaza y el grupo de uso permiten una revisión reducida según A.3.3.6 o A.3.3.7. Los demás criterios se muestran como comprobaciones complementarias.'
      : 'Los criterios se evalúan con la geometría, el peso sísmico y la respuesta del pórtico modelado.';
    const { project: p } = result;
    const factors = $('configuration-factors');
    factors.replaceChildren(
      el('strong', 'Coeficientes de diseño ingresados'),
      el('span', `φp = ${fmt(p.phiP, 2)} · φa = ${fmt(p.phiA, 2)} · φr = ${fmt(p.phiR, 2)}`),
    );
    if (detected.some(({ review }) => review))
      factors.append(
        el(
          'p',
          `Entre las detecciones aplicables, los menores factores son φp = ${fmt(phiP, 2)} y φa = ${fmt(phiA, 2)}. La revisión de configuración no modifica las entradas de R.`,
        ),
      );
    const corner = plan.corner;
    const torsionAt = (code) => {
      const matching = torsion.filter((row) => (code ? row.code === code : true));
      if (!matching.length) return '';
      const peak = matching.reduce((a, b) => (b.ratio > a.ratio ? b : a));
      return ` Máximo observado${code ? ' del tipo' : ''}: ${fmt(peak.ratio, 3)} en el piso ${peak.floor}, eje ${peak.axis.toUpperCase()}.`;
    };
    const detail = {
      '1aP':
        'Umbral del cociente entre deriva máxima de borde y promedio: más de 1,20 y hasta 1,40.' +
        torsionAt(detected.some(({ code }) => code === '1aP') ? '1aP' : undefined),
      '1bP':
        'Umbral del cociente entre deriva máxima de borde y promedio: más de 1,40.' +
        torsionAt(detected.some(({ code }) => code === '1bP') ? '1bP' : undefined),
      '2P': plan.complex
        ? 'El contorno requiere medir las proyecciones de cada retroceso.'
        : corner
          ? `Entrante en ${corner.grid}: ${fmt(corner.dx, 2)} m en X (${fmt(100 * corner.rx, 1)} %) y ${fmt(corner.dy, 2)} m en Y (${fmt(100 * corner.ry, 1)} %). El umbral es más del 15 % en ambos sentidos.`
          : 'El perímetro de la planta modelada es rectangular.',
      '3P':
        (plan.gapFraction === null
          ? 'La planta requiere confirmar el área bruta y las aberturas.'
          : `La superficie omitida representa el ${fmt(100 * plan.gapFraction, 1)} % del rectángulo bruto modelado. Umbral geométrico: más del 50 %.`) +
        ' La idealización rígida no evalúa variaciones de rigidez efectiva ni discontinuidades locales.',
      '4P': 'El pórtico modelado conserva los mismos ejes verticales en todos los pisos.',
      '5P': 'Los pórticos modelados son paralelos a los ejes ortogonales X e Y.',
      '1aA':
        'Requiere rigidez lateral por piso y eje o sustentar la excepción de derivas de A.3.3.5.1.',
      '1bA':
        'Requiere rigidez lateral por piso y eje. Límites extremos: menos del 60 % del piso superior o del 70 % del promedio de los tres superiores.',
      '2A': mass
        ? `Mayor razón de peso sísmico: ${fmt(mass.ratio, 3)} entre los pisos ${mass.floor} y ${mass.neighbor}. Umbral: más de 1,50. Se excluye la cubierta más liviana en la comparación con el piso inferior.`
        : 'La comparación requiere pisos adyacentes.',
      '3A': 'Las dimensiones del sistema sísmico son iguales en todos los pisos del modelo.',
      '4A': 'La geometría modelada conserva el alineamiento de las columnas dentro de cada plano.',
      '5aA':
        'Requiere la resistencia lateral de todos los elementos del piso. Umbral: desde 65 % hasta menos de 80 % de la resistencia del piso superior.',
      '5bA':
        'Requiere la resistencia lateral de todos los elementos del piso. Umbral: menos del 65 % de la resistencia del piso superior.',
    };
    const labels = {
      detected: 'Detectada',
      clear: 'No detectada en el modelo',
      partial: 'Revisión parcial',
      pending: 'Requiere datos',
      na: 'Sin pisos comparables',
    };
    const listItem = ({ code, title, phi, state, review }) => {
      const row = el('li');
      row.dataset.state = state;
      const heading = el('div', undefined, 'configuration-item-heading');
      heading.append(el('h3', `${code} · ${title}`), configurationState(labels[state], state));
      row.append(heading, el('p', state === 'na' ? 'El modelo tiene un solo piso.' : detail[code]));
      if (state === 'detected' || !review)
        row.append(
          el(
            'small',
            [
              !review && 'Comprobación complementaria',
              state === 'detected' &&
                `φ${code.endsWith('P') ? 'p' : 'a'} de tabla = ${fmt(phi, 2)}`,
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        );
      return row;
    };
    $('configuration-plan').replaceChildren(
      ...criteria.filter(({ code }) => code.endsWith('P')).map(listItem),
    );
    $('configuration-height').replaceChildren(
      ...criteria.filter(({ code }) => code.endsWith('A')).map(listItem),
    );
    if (detected.some(({ code }) => code.endsWith('A')))
      $('configuration-height-details').open = true;
    $('configuration-torsion').tBodies[0].replaceChildren(
      ...[...torsion]
        .sort((a, b) => b.floor - a.floor)
        .map((entry) => {
          const { floor, axis, index, drifts, ratio, code } = entry,
            tr = el('tr'),
            th = el('th', floor);
          th.scope = 'row';
          tr.append(th);
          [
            axis.toUpperCase(),
            index ? '+5 %' : '−5 %',
            ...drifts.map((v) => fmt(1000 * v, 2)),
            fmt(ratio, 3),
          ].forEach((v) => tr.append(el('td', v)));
          const td = el('td');
          td.append(configurationState(code ?? '—', code ? 'detected' : 'clear'));
          tr.append(td);
          return tr;
        }),
    );
    projectOverview(result, detected, onExplore);
  }
  const template = document.createElement('template');
  for (const slot of document.querySelectorAll('[data-project-review]')) {
    template.innerHTML = markup[slot.dataset.projectReview];
    slot.replaceWith(template.content.cloneNode(true));
  }

  const preview = document.querySelector('[data-project-review-preview]');
  if (preview) {
    const status = preview.querySelector('[role="status"]');
    const output = preview.querySelector('[data-project-review-output]');
    let lastSource = null,
      worker = null;
    const refresh = () => {
      if (!preview.open) return;
      let source;
      try {
        source = sessionStorage.getItem(sessionKey);
      } catch {
        source = null;
      }
      if (source && source === lastSource) return;
      worker?.terminate();
      worker = null;
      lastSource = source;
      output.hidden = true;
      status.hidden = false;
      if (!source) {
        status.textContent =
          'Abre o calcula un edificio en Sismo, Cargas o Concreto para ver su revisión en esta pestaña.';
        return;
      }
      const unavailable = () => {
        lastSource = null;
        worker?.terminate();
        worker = null;
        status.textContent =
          'La revisión del edificio no está disponible. Abre el proyecto estructural y vuelve a calcular.';
      };
      try {
        status.textContent = 'Calculando la revisión del edificio activo…';
        const active = new Worker(workerUrl);
        worker = active;
        active.onmessage = ({ data }) => {
          if (worker !== active) return;
          active.terminate();
          worker = null;
          if (data.error) return unavailable();
          render(data.result);
          status.hidden = true;
          output.hidden = false;
        };
        active.onerror = () => {
          if (worker === active) unavailable();
        };
        active.postMessage({
          id: 1,
          project: JSON.parse(source),
          includeSecondOrder: true,
          includeModal: true,
        });
      } catch {
        unavailable();
      }
    };
    preview.addEventListener('toggle', refresh);
    window.addEventListener('pageshow', refresh);
  }
  root.EspectraProjectReview = Object.freeze({ render, sessionKey, workerUrl });
})(globalThis);
