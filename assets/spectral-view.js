(function (root) {
  'use strict';

  const axes = ['x', 'y'];
  const components = [
    'Axial N',
    'Cortante Vy',
    'Cortante Vz',
    'Torsión T',
    'Momento My',
    'Momento Mz',
  ];

  function mount(section, format) {
    const byId = (id) => section.querySelector('#spectral-' + id);
    const axis = byId('axis'),
      adjust = byId('adjust'),
      floor = byId('floor'),
      member = byId('member');
    const status = byId('status'),
      content = byId('results');
    const driftTable = byId('drift-review');
    const cracked = byId('cracked');
    const checks = root.EspectraSpectralChecks;
    const renderPDelta = root.EspectraSpectralPDeltaView.mount(
      section.querySelector('#pdelta-espectral'),
      format,
    );
    let worker, active, source;
    let pendingAnchor = ['#verificacion-derivas', '#pdelta-espectral'].includes(location.hash)
      ? location.hash
      : '';
    function item(tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      return el;
    }
    function populate(table, rows) {
      table.tBodies[0].replaceChildren(
        ...rows.map(([title, ...values]) => {
          const tr = item('tr', '');
          const th = item('th', title);
          th.scope = 'row';
          tr.append(th, ...values.map((value) => item('td', value)));
          return tr;
        }),
      );
    }
    function message(text, note = 'normal') {
      status.textContent = text;
      status.dataset.note = note;
    }
    const factor = (direction) =>
      adjust.value === 'unscaled' ? 1 : active.results[direction].factors[adjust.value];
    const valueText = (value, digits = 2) => format(value, digits);

    function showMember() {
      const i = Number(member.value);
      const record = active.members[i];
      if (!record) return;
      populate(
        byId('ends'),
        [0, 1].flatMap((end) =>
          components.map((label, dof) => {
            const due = axes.map((dir) => active.results[dir].ends[i][6 * end + dof] * factor(dir));
            return [
              label + (dof < 3 ? ' (kN)' : ' (kN·m)'),
              end === 0 ? 'A · ' + record.a : 'B · ' + record.b,
              ...due.map((value) => valueText(value)),
              valueText(Math.hypot(...due)),
            ];
          }),
        ),
      );
    }

    function pickFloor() {
      const previous = active.members[Number(member.value)];
      const options = active.members.flatMap((record, index) => {
        if (record.floor !== Number(floor.value)) return [];
        const name =
          record.kind === 'column' ? 'Columna ' + record.a : 'Viga ' + record.a + '–' + record.b;
        const option = item('option', name);
        option.value = index;
        option.selected =
          previous?.kind === record.kind && previous.a === record.a && previous.b === record.b;
        return [option];
      });
      member.replaceChildren(...options);
      showMember();
    }

    function showAxis() {
      const dir = axis.value,
        response = active.results[dir],
        scale = factor(dir);
      const peak = response.floors.reduce((max, row) => (row.drift > max.drift ? row : max));
      byId('facts').replaceChildren(
        ...[
          ['Cortante basal', valueText(response.base * scale) + ' kN'],
          ['Deriva máxima · piso ' + peak.floor, valueText(100 * peak.drift * scale, 3) + ' %'],
          ['Factor de escala · eje ' + dir.toUpperCase(), '× ' + valueText(scale, 4)],
        ].map(([label, value]) => {
          const li = item('li', '');
          li.append(item('span', label), item('strong', value));
          return li;
        }),
      );
      populate(
        byId('floors'),
        response.floors
          .map((row, i) => [
            row.floor,
            valueText(row.force * scale),
            valueText(row.shear * scale),
            valueText(1000 * row.displacement * scale),
            valueText(100 * row.drift * scale, 3),
            row.node,
            valueText(100 * source.storeys[dir][i].drift, 3),
          ])
          .reverse(),
      );
      showMember();
    }
    axis.addEventListener('change', showAxis);
    adjust.addEventListener('change', showAxis);
    floor.addEventListener('change', pickFloor);
    member.addEventListener('change', showMember);
    cracked.addEventListener('change', showDriftReview);

    function showDriftReview() {
      const flexible = Boolean(source.modal.properties);
      const review = checks.driftReview(
        active,
        source.storeys,
        source.configuration,
        flexible,
        cracked.checked ? 0.7 : 1,
      );
      const summary = byId('drift-summary');
      driftTable.parentElement.hidden = !review.floors.length;
      if (!review.floors.length) {
        summary.dataset.note = 'warning';
        summary.textContent =
          '⚠ La selección debe alcanzar el 90 % de masa participante en X e Y para evaluar la deriva ajustada.';
        return;
      }
      const unstable = review.floors.filter(({ status }) => status === 'unstable').length;
      const above = review.floors.filter((row) => row.above).length;
      const planReference =
        !flexible &&
        source.configuration.criteria.some(
          ({ code, state }) => ['2P', '3P'].includes(code) && state === 'detected',
        );
      summary.dataset.note = unstable || above || planReference ? 'irregular' : 'normal';
      const lines = [
        `Ajuste al ${review.threshold} % · ${review.basis}.`,
        ...(review.torsional
          ? [
              'La deriva en el centro de masa es referencial. La planta requiere revisión vectorial según A.6.3.1.2.',
            ]
          : [
              `${above} de ${review.floors.length} pisos sobre el límite del 1,00 % en primer orden.`,
            ]),
        ...(unstable ? [`${unstable} pisos con Q > 0,30.`] : []),
        ...(planReference ? ['Resultado de referencia del diafragma rígido.'] : []),
        ...(source.modal.illustrative ? ['Rigidez de membrana ilustrativa.'] : []),
      ];
      summary.textContent = (unstable || above || planReference ? '⚠ ' : '') + lines.join(' ');
      const statuses = {
        unstable: '⚠ Q > 0,30',
        pdelta: '⚠ Requiere P–Δ',
        torsion: 'Revisión vectorial',
        over: '⚠ Supera el límite',
        within: 'Dentro del límite',
      };
      populate(
        driftTable,
        review.floors
          .slice()
          .reverse()
          .map((row) => [
            row.floor,
            valueText(100 * row.details.x.drift, 3),
            valueText(100 * row.details.y.drift, 3),
            row.axis,
            review.torsional ? '—' : valueText(100 * row.comparison, 3),
            valueText(row.q, 3),
            statuses[row.status],
          ]),
      );
      Array.from(driftTable.tBodies[0].rows).forEach((tr, i) => {
        const row = review.floors[review.floors.length - 1 - i];
        tr.dataset.note =
          row.status === 'unstable' || row.above
            ? 'irregular'
            : ['pdelta', 'torsion'].includes(row.status)
              ? 'warning'
              : 'normal';
      });
    }

    return function analyze(result, count) {
      worker?.terminate();
      worker = null;
      content.hidden = true;
      renderPDelta(null, null);
      if (!result) {
        message('La respuesta espectral se obtiene a partir de los modos del edificio.');
        return;
      }
      source = result;
      const { project, modal } = result;
      checks.saveRecipe(project, null);
      const flexible = Boolean(modal.properties);
      let running;
      message('Calculando derivas y fuerzas a partir de los modos seleccionados…');
      try {
        worker = running = new Worker(root.EspectraProjectReview.workerUrl);
      } catch {
        message('No se pudo iniciar el cálculo espectral local.', 'warning');
        return;
      }
      function finish(error, data) {
        if (worker !== running) return;
        running.terminate();
        worker = null;
        if (error) {
          message(error, 'warning');
          return;
        }
        active = data;
        if (data.sufficient)
          checks.saveRecipe(project, {
            model: flexible ? 'flexible' : 'rigid',
            properties: modal.properties,
            count,
            illustrative: Boolean(modal.illustrative),
          });
        const scheme = flexible ? 'Diafragma flexible' : 'Diafragma rígido';
        const origin = modal.illustrative ? ' · rigidez ilustrativa' : '';
        const coverage = data.sufficient
          ? ''
          : ' · masa menor al 90 % en al menos un eje. Ajuste no disponible';
        const planIssues = result.configuration.criteria
          .filter(({ code, state }) => ['2P', '3P'].includes(code) && state === 'detected')
          .map(({ code }) => code);
        const rigidReference = !flexible && planIssues.length > 0;
        const reference = rigidReference
          ? ' · resultado de referencia por irregularidad ' + planIssues.join(' y ')
          : '';
        message(
          `${rigidReference ? '⚠ ' : ''}${scheme}${origin} · ${count} modos${reference}${coverage}.`,
          rigidReference ? 'irregular' : !data.sufficient ? 'warning' : 'normal',
        );
        for (const option of [...adjust.options].slice(1)) option.disabled = !data.sufficient;
        if (!data.sufficient) adjust.value = 'unscaled';
        const previous = Number(floor.value) || project.selectedFloor;
        floor.replaceChildren(
          ...Array.from({ length: project.floors }, (_, i) => item('option', i + 1)),
        );
        floor.value = String(Math.min(previous, project.floors));
        pickFloor();
        showAxis();
        showDriftReview();
        renderPDelta(result, data);
        content.hidden = false;
        if (pendingAnchor && location.hash === pendingAnchor)
          section.querySelector(pendingAnchor).scrollIntoView();
        pendingAnchor = '';
      }
      running.onerror = () => finish('No se pudo iniciar el cálculo espectral local.');
      running.onmessage = ({ data }) => finish(data.error, data.result);
      running.postMessage({
        kind: 'spectral-response',
        project,
        count,
        model: flexible ? 'flexible' : 'rigid',
        properties: modal.properties,
      });
    };
  }
  root.EspectraSpectralView = Object.freeze({ mount });
})(globalThis);
