(function (root) {
  'use strict';

  function mount(section, format) {
    const byId = (id) => section.querySelector('#spectral-cases-' + id);
    const checks = root.EspectraSpectralChecks;
    const status = byId('status'),
      output = byId('output'),
      form = byId('controls');
    const story = byId('floor'),
      member = byId('member'),
      end = byId('end'),
      regime = byId('regime');
    let worker, source, active, recipe, review;

    function showStatus(text, note = 'normal') {
      status.dataset.note = note;
      status.textContent = text;
    }

    function show() {
      const index = Number(member.value),
        sectionEnd = Number(end.value);
      const r = source.regimes[regime.value].r;
      end.options[0].text = 'A · ' + active.members[index].a;
      end.options[1].text = 'B · ' + active.members[index].b;
      byId('r').textContent =
        `R = ${format(r, 3)} · ajuste espectral al ${review.threshold} %. ${review.basis}.`;
      const floor = review.floors[Number(story.value) - 1];
      const warning = byId('stability');
      warning.hidden = floor.q <= 0.1;
      warning.dataset.note = floor.q > 0.3 ? 'irregular' : 'warning';
      warning.textContent =
        floor.q > 0.3
          ? `⚠ Q = ${format(floor.q, 3)} · inestabilidad potencial. Envolvente de primer orden.`
          : `⚠ Q = ${format(floor.q, 3)} · requiere incorporar P–Δ. Envolvente de primer orden.`;
      const rows = checks.endEnvelopes(active, index, sectionEnd, r, review.threshold);
      byId('table').tBodies[0].replaceChildren(
        ...rows.map(({ label, unit, e, withLive, deadOnly }) => {
          const row = document.createElement('tr');
          const title = document.createElement('th');
          title.scope = 'row';
          title.textContent = `${label} (${unit})`;
          row.append(title);
          const values = [e, withLive.min, withLive.max, deadOnly.min, deadOnly.max];
          const patterns = [null, withLive.minCase, withLive.maxCase, null, null];
          values.forEach((value, i) => {
            const cell = document.createElement('td');
            cell.textContent = format(value, 2);
            if (patterns[i]) {
              const pattern = document.createElement('small');
              pattern.textContent = patterns[i];
              cell.append(pattern);
            }
            row.append(cell);
          });
          return row;
        }),
      );
    }

    function selectStory() {
      const current = active.members[Number(member.value)];
      member.replaceChildren(
        ...active.members.flatMap((record, index) => {
          if (record.floor !== Number(story.value)) return [];
          const title =
            record.kind === 'column' ? 'Columna ' + record.a : 'Viga ' + record.a + '–' + record.b;
          const option = new Option(
            title,
            index,
            false,
            current?.kind === record.kind && current.a === record.a && current.b === record.b,
          );
          return [option];
        }),
      );
      show();
    }
    form.addEventListener('change', (event) => {
      if (event.target === story) selectStory();
      else show();
    });

    function calculate() {
      const button = byId('calculate');
      if (section.closest('.stale-results')) {
        showStatus('Actualiza el cálculo del pórtico para usar los datos editados.', 'warning');
        return;
      }
      if (worker) worker.terminate();
      output.hidden = true;
      button.disabled = true;
      showStatus('Recuperando las fuerzas espectrales y gravitacionales por elemento…');
      let running;
      function finish(error, data) {
        running?.terminate();
        worker = null;
        button.disabled = false;
        if (error || !data?.sufficient) {
          showStatus(
            error || 'Se requiere al menos el 90 % de masa participante en ambos ejes.',
            'warning',
          );
          return;
        }
        active = data;
        const flexible = recipe.model === 'flexible';
        review = checks.driftReview(active, source.storeys, source.configuration, flexible);
        const planIssues = source.configuration.criteria
          .filter(({ code, state }) => ['2P', '3P'].includes(code) && state === 'detected')
          .map(({ code }) => code);
        const invalidRigid = !flexible && planIssues.length > 0;
        const label = flexible ? 'Diafragma flexible' : 'Diafragma rígido';
        showStatus(
          `${label} · ${active.count} modos · envolventes de primer orden.` +
            (recipe.illustrative ? ' Rigidez ilustrativa.' : '') +
            (invalidRigid
              ? ' ⚠ Resultado de referencia por irregularidad ' + planIssues.join(' y ') + '.'
              : ''),
          invalidRigid ? 'irregular' : recipe.illustrative ? 'warning' : 'normal',
        );
        const previous = Number(story.value) || source.project.selectedFloor;
        story.replaceChildren(
          ...Array.from({ length: source.project.floors }, (_, i) => new Option(i + 1)),
        );
        story.value = String(Math.min(previous, source.project.floors));
        selectStory();
        output.hidden = false;
      }
      try {
        worker = running = new Worker(root.EspectraProjectReview.workerUrl);
        running.onmessage = ({ data }) => {
          if (worker === running) finish(data.error, data.result);
        };
        running.onerror = () => {
          if (worker === running) finish('No se pudo iniciar el cálculo espectral local.');
        };
        running.postMessage({
          kind: 'spectral-response',
          project: source.project,
          count: recipe.count,
          model: recipe.model,
          properties: recipe.properties,
          includeGravity: true,
        });
      } catch {
        finish('No se pudo iniciar el cálculo espectral local.');
      }
    }

    byId('calculate').addEventListener('click', calculate);
    return (result) => {
      worker?.terminate();
      worker = null;
      source = result;
      output.hidden = true;
      const transferred = checks.readRecipe(result.project);
      recipe = transferred || { model: 'rigid', count: result.modal?.selected };
      byId('calculate').disabled = !recipe.count;
      showStatus(
        recipe.count
          ? transferred
            ? 'Configuración espectral recibida del Título A.'
            : 'Configuración disponible · diafragma rígido.'
          : 'Calcula una respuesta modal con cobertura suficiente en el Título A.',
        recipe.count ? 'normal' : 'warning',
      );
      if (recipe.count && location.hash === '#combinaciones-espectrales') calculate();
    };
  }

  root.EspectraSpectralCasesView = Object.freeze({ mount });
})(globalThis);
