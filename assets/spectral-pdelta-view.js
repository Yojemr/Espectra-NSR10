(function (root) {
  'use strict';

  function mount(section, format) {
    const byId = (name) => section.querySelector('#spectral-pdelta-' + name);
    const button = byId('calculate'),
      status = byId('status'),
      output = byId('output');
    const axis = byId('axis');
    let worker, input, first, second;

    function message(text, note = 'normal') {
      status.textContent = text;
      status.dataset.note = note;
    }
    function fillTable(id, rows) {
      byId(id).tBodies[0].replaceChildren(
        ...rows.map(({ values, note }) => {
          const row = document.createElement('tr');
          if (note) row.dataset.note = note;
          values.forEach((value, i) => {
            const cell = document.createElement(i ? 'td' : 'th');
            if (!i) cell.scope = 'row';
            cell.textContent = value;
            row.append(cell);
          });
          return row;
        }),
      );
    }
    const percent = (value) => format(100 * value, 3) + ' %';

    function show() {
      const dir = axis.value;
      const { threshold } = first.review;
      const firstResult = first.spatial.results[dir];
      const secondResult = second.spatial.results[dir];
      const baseAt = (result) => format(result.base * result.factors[threshold], 2) + ' kN';
      const maxAt = (review) =>
        review.floors.reduce((a, b) => (a.details[dir].drift >= b.details[dir].drift ? a : b));
      const peakText = (review) => {
        const peak = maxAt(review);
        return percent(peak.details[dir].drift) + ' · piso ' + peak.floor;
      };
      fillTable('summary', [
        {
          values: [
            'Primer período',
            format(first.spatial.period, 4) + ' s',
            format(second.spatial.period, 4) + ' s',
          ],
        },
        { values: ['Modos incluidos', first.spatial.count, second.spatial.count] },
        { values: ['Cortante basal ajustado', baseAt(firstResult), baseAt(secondResult)] },
        {
          values: [
            'Deriva máxima del centro de masa',
            peakText(first.review),
            peakText(second.review),
          ],
        },
      ]);
      fillTable(
        'floors',
        first.review.floors
          .map((start, i) => {
            const before = start.details[dir],
              after = second.review.floors[i].details[dir];
            const q = before.q;
            return {
              values: [
                start.floor,
                percent(before.drift),
                percent(after.drift),
                before.drift > 1e-10 ? '× ' + format(after.drift / before.drift, 3) : '—',
                format(q, 3),
                q > 0.3 ? '⚠ Q > 0,30' : q > 0.1 ? '⚠ P–Δ requerido' : 'Q ≤ 0,10',
              ],
              note: q > 0.3 ? 'irregular' : q > 0.1 ? 'warning' : '',
            };
          })
          .reverse(),
      );
    }
    axis.addEventListener('change', show);

    button.addEventListener('click', () => {
      if (!first || !input || section.closest('.stale-results')) {
        message('Actualiza la respuesta espectral antes de comparar.', 'warning');
        return;
      }
      if (worker) worker.terminate();
      button.disabled = true;
      output.hidden = true;
      message('Calculando los modos con la rigidez tangente de D + L…');
      let running;
      function finish(error, result) {
        running?.terminate();
        worker = null;
        button.disabled = false;
        if (error || !result?.sufficient) {
          if (result?.status === 'nonPositive')
            message(
              '⚠ La rigidez tangente con D + L no es definida positiva. El cálculo se detiene por pérdida de estabilidad.',
              'irregular',
            );
          else
            message(
              error ||
                'La respuesta con P–Δ no alcanzó el 90 % de masa participante en ambos ejes.',
              'warning',
            );
          return;
        }
        const { project, modal, storeys, configuration } = input;
        const flexible = Boolean(modal.properties);
        second = {
          spatial: result,
          review: root.EspectraSpectralChecks.driftReview(result, storeys, configuration, flexible),
        };
        const unstable = first.review.floors.filter(({ q }) => q > 0.3).map(({ floor }) => floor);
        const reference = flexible
          ? modal.illustrative
            ? 'Rigidez de membrana ilustrativa.'
            : ''
          : configuration.criteria.some(
                ({ code, state }) => ['2P', '3P'].includes(code) && state === 'detected',
              )
            ? 'Diafragma rígido de referencia para esta planta.'
            : '';
        const qualifier = first.review.torsional
          ? 'Las derivas del centro de masa requieren revisión vectorial para esta planta.'
          : '';
        const details = [
          `Rigidez tangente definida positiva bajo D + L · ajuste al ${first.review.threshold} %.`,
        ];
        if (unstable.length)
          details.push(
            `⚠ Q > 0,30 en los pisos ${unstable.join(', ')}. Se mantiene el aviso de inestabilidad potencial.`,
          );
        if (reference) details.push(reference);
        if (qualifier) details.push(qualifier);
        message(
          details.join(' '),
          unstable.length ? 'irregular' : reference || qualifier ? 'warning' : 'normal',
        );
        show();
        output.hidden = false;
      }
      try {
        worker = running = new Worker(root.EspectraProjectReview.workerUrl);
        running.onmessage = ({ data }) => {
          if (worker === running) finish(data.error, data.result);
        };
        running.onerror = () => {
          if (worker === running) finish('No se pudo iniciar el cálculo espectral con P–Δ.');
        };
        running.postMessage({
          kind: 'spectral-second-order',
          project: input.project,
          count: first.spatial.count,
          model: input.modal.properties ? 'flexible' : 'rigid',
          properties: input.modal.properties,
        });
      } catch {
        finish('No se pudo iniciar el cálculo espectral con P–Δ.');
      }
    });

    return (source, spatial) => {
      worker?.terminate();
      worker = null;
      input = source;
      first = spatial?.sufficient
        ? {
            spatial,
            review: root.EspectraSpectralChecks.driftReview(
              spatial,
              source.storeys,
              source.configuration,
              Boolean(source.modal.properties),
            ),
          }
        : null;
      second = null;
      output.hidden = true;
      button.disabled = !first;
      message(
        first
          ? 'La comparación usa el diafragma seleccionado en el análisis modal.'
          : 'Se requiere una respuesta espectral con al menos 90 % de masa participante en X e Y.',
        first ? 'normal' : 'warning',
      );
    };
  }

  root.EspectraSpectralPDeltaView = Object.freeze({ mount });
})(globalThis);
