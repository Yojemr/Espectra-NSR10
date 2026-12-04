(function () {
  'use strict';

  function mount(panel, save) {
    const $ = (key) => panel.querySelector('#splice-' + key);
    const P = EspectraProject;
    const fmt = EspectraView.fmt;
    const form = $('form');
    const regime = $('regime'),
      layer = $('layer');
    const geometryFields = ['start', 'length', 'pour', 'effectiveDepth', 'hoopSpacing'];
    const flags = ['awayFromYield', 'closedHoops'];
    const labels = {
      length: 'Longitud de traslapo (mm)',
      location: 'Intervalo desde la cara (mm)',
      yield: 'Fuera de zonas de fluencia',
      hoops: 'Estribos de confinamiento en todo el traslapo',
      spacing: 'Separación de estribos (mm)',
    };
    let project, beam, node, section, saved;

    function read() {
      const values = Object.fromEntries(
        geometryFields.map((key) => [key, $(key).value === '' ? null : $(key).valueAsNumber]),
      );
      const checks = Object.fromEntries(
        flags.map((key) => [key, $(key).value === '' ? null : $(key).value === 'yes']),
      );
      return {
        beam: beam.id,
        node: node.key,
        floor: project.selectedFloor,
        regime: regime.value,
        layer: layer.value,
        basis: section.basis,
        confirmed: $('confirmed').checked,
        source: $('source').value.trim(),
        start: values.start,
        length: values.length,
        pour: values.pour,
        ...(regime.value === 'DES' && {
          ...checks,
          effectiveDepth: values.effectiveDepth,
          hoopSpacing: values.hoopSpacing,
        }),
      };
    }

    function value(x) {
      if (x === null) return '—';
      if (typeof x === 'boolean') return x ? 'Sí' : 'No';
      if (Array.isArray(x))
        return x[1] < x[0] ? 'Sin intervalo' : x.map((v) => fmt(v, 2)).join(' a ');
      return fmt(x, 2);
    }

    function row(entry) {
      const tr = document.createElement('tr');
      const header = document.createElement('th');
      header.scope = 'row';
      header.textContent = labels[entry.id];
      tr.append(header);
      const values = [
        value(entry.provided),
        value(entry.required),
        entry.pass === null ? 'Pendiente' : entry.pass ? 'Satisface' : 'No satisface',
      ];
      for (const text of values) {
        const cell = tr.insertCell();
        cell.textContent = text;
        cell.classList.toggle('shear-deficient', text === 'No satisface');
      }
      return tr;
    }

    function render() {
      if (!section) return;
      const input = read();
      $('detail').textContent =
        `Luz libre = ${fmt(section.span, 1)} mm · Barra No. ${section.bars[input.layer]} · Clase B`;
      $('diagnostic').textContent = '';
      $('results').hidden = true;
      try {
        const result = EspectraBeamSplice.verify(project, section, input);
        $('table').tBodies[0].replaceChildren(...result.checks.map(row));
        $('results').hidden = false;
        $('diagnostic').textContent = result.noRoom
          ? 'La luz libre no deja un intervalo disponible después de las franjas de 2h.'
          : '';
        const bar = $('diagram');
        const restriction = Math.min(50, (result.exclusion / section.span) * 100);
        bar.style.setProperty('--splice-exclusion', restriction + '%');
        const position = $('segment');
        position.hidden =
          result.finish === null || result.finish <= 0 || input.start >= section.span;
        if (!position.hidden) {
          const start = Math.max(0, input.start),
            finish = Math.min(section.span, result.finish);
          position.style.left = (start / section.span) * 100 + '%';
          position.style.width = ((finish - start) / section.span) * 100 + '%';
          position.classList.toggle('splice-outside', result.checks[1].pass === false);
        }
        $('interval').textContent =
          result.finish === null
            ? 'Ingresa inicio y longitud para ubicar el traslapo en el esquema.'
            : `Traslapo: ${fmt(input.start, 1)} a ${fmt(result.finish, 1)} mm desde la cara seleccionada.` +
              (input.regime === 'DES' ? ' Las franjas sombreadas indican los 2h excluidos.' : '');
      } catch (error) {
        $('diagnostic').textContent = error.message;
      }
      $('state').textContent =
        saved && saved.basis !== section.basis
          ? 'La geometría o el armado cambió. Revisa el detalle y confirma de nuevo.'
          : JSON.stringify(saved) === JSON.stringify(input)
            ? 'Traslapo guardado en el proyecto activo.'
            : '';
    }

    function load() {
      const key = P.beamSpliceKey({
        beam: beam.id,
        node: node.key,
        floor: project.selectedFloor,
        regime: regime.value,
        layer: layer.value,
      });
      saved = project.beamSplices.find((entry) => P.beamSpliceKey(entry) === key) ?? null;
      const choices = [regime.value, layer.value];
      form.reset();
      [regime.value, layer.value] = choices;
      $('status').textContent = '';
      $('confirmed').checked = saved?.confirmed === true && saved.basis === section.basis;
      $('source').value = saved?.source ?? '';
      for (const key of geometryFields) $(key).value = saved?.[key] ?? '';
      for (const key of flags) $(key).value = saved?.[key] == null ? '' : saved[key] ? 'yes' : 'no';
      $('des').hidden = regime.value !== 'DES';
      $('remove').hidden = !saved;
      render();
    }

    regime.addEventListener('change', load);
    layer.addEventListener('change', load);
    form.addEventListener('input', (event) => {
      if (event.target === regime || event.target === layer) return;
      $('status').textContent = '';
      render();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const input = P.validateBeamSplice(read());
        EspectraBeamSplice.verify(project, section, input);
        const inSession = save(input, false);
        saved = input;
        $('remove').hidden = false;
        render();
        $('status').textContent = inSession
          ? ''
          : 'El JSON permite conservar el detalle fuera de esta pestaña.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });
    $('remove').addEventListener('click', () => {
      try {
        if (!saved) return;
        save(saved, true);
        load();
        $('status').textContent = 'Traslapo retirado del proyecto activo.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });

    return {
      setFace(nextProject, nextBeam, nextNode, anchorage) {
        project = nextProject;
        beam = nextBeam;
        node = nextNode;
        section = null;
        $('identity').textContent =
          `Viga ${beam.a.label}–${beam.b.label} · Desde ${node.label} · Piso ${project.selectedFloor}`;
        $('detail').textContent = '';
        $('status').textContent = '';
        $('state').textContent = '';
        $('diagnostic').textContent = '';
        $('results').hidden = true;
        $('missing').hidden = Boolean(anchorage);
        try {
          if (anchorage) section = EspectraBeamSplice.context(project, beam, anchorage);
        } catch (error) {
          $('diagnostic').textContent = error.message;
        }
        form.hidden = !section;
        if (section) load();
      },
    };
  }
  globalThis.EspectraBeamSpliceView = Object.freeze({ mount });
})();
