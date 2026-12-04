(function () {
  'use strict';

  function mount(panel, save) {
    const $ = (id) => panel.querySelector('#column-splice-' + id);
    const { fmt } = EspectraView;
    const P = EspectraProject;
    const form = $('form');
    const regime = $('regime');
    const demand = $('demand');
    const labels = {
      length: 'Longitud de traslapo (mm)',
      location: 'Intervalo desde la cara inferior (mm)',
      hoops: 'Confinamiento en todo el traslapo',
      hx: 'Separación máxima transversal hₓ (mm)',
      spacing: 'Separación vertical de estribos (mm)',
    };
    let result, project, node, section, saved;

    function read() {
      const metric = (key) => ($(key).value === '' ? null : $(key).valueAsNumber);
      const des = regime.value === 'DES';
      const hoops = $('closed-hoops').value;
      return {
        node: node.key,
        floor: project.selectedFloor,
        regime: regime.value,
        demand: des ? 'tension' : demand.value,
        basis: section.basis,
        confirmed: $('confirmed').checked,
        compressionConfirmed:
          !des && demand.value === 'compression' && $('compression-confirmed').checked,
        source: $('source').value.trim(),
        start: metric('start'),
        length: metric('length'),
        closedHoops: !des || !hoops ? null : hoops === 'yes',
        spacing: des ? metric('spacing') : null,
      };
    }

    function display(value) {
      if (value === null) return '—';
      if (typeof value === 'boolean') return value ? 'Sí' : 'No';
      if (Array.isArray(value)) return value.map((item) => fmt(item, 2)).join(' a ');
      return fmt(value, 2);
    }

    function row(check) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = labels[check.id];
      tr.append(th);
      tr.insertCell().textContent = display(check.provided);
      tr.insertCell().textContent = display(check.required);
      const state = tr.insertCell();
      state.textContent =
        check.pass === null ? 'Pendiente' : check.pass ? 'Satisface' : 'No satisface';
      state.classList.toggle('shear-deficient', check.pass === false);
      return tr;
    }

    function render() {
      $('dmo').hidden = regime.value !== 'DMO';
      $('des').hidden = regime.value !== 'DES';
      const input = read();
      const compression = input.demand === 'compression';
      $('compression').hidden = !compression;
      $('state').textContent = '';
      if (saved && saved.basis !== section.basis && !input.confirmed)
        $('state').textContent = 'El modelo cambió. Revisa y confirma las condiciones del detalle.';
      else if (JSON.stringify(input) === JSON.stringify(saved))
        $('state').textContent = 'Traslapo guardado en el proyecto activo.';
      const invalid = [...form.querySelectorAll('input[type=number]')].find(
        (field) => !field.closest('[hidden]') && !field.validity.valid,
      );
      $('results').hidden = Boolean(invalid);
      $('diagnostic').textContent = invalid
        ? 'Hay una dimensión fuera del intervalo del formulario.'
        : '';
      if (invalid) return;

      const verification = EspectraColumnSplice.verify(project, section, input);
      const { allowed, finish } = verification;
      $('detail').textContent =
        `Luz libre del modelo = ${fmt(section.span, 2)} mm · Barra No. ${section.bar} · ${compression ? 'Compresión' : 'Tracción clase B'}`;
      $('table').tBodies[0].replaceChildren(...verification.checks.map(row));
      $('diagnostic').textContent = verification.fits
        ? ''
        : 'La longitud requerida supera el intervalo disponible para el detalle evaluado.';
      $('interval').textContent =
        `Intervalo disponible: ${display(allowed)} mm · ` +
        (finish === null
          ? 'Posición del traslapo sin definir.'
          : `Traslapo propuesto: ${display([input.start, finish])} mm.`);
      $('diagram').style.setProperty('--splice-exclusion', (allowed[0] / section.span) * 100 + '%');
      const segment = $('segment');
      segment.hidden = finish === null || finish <= 0 || input.start >= section.span;
      if (!segment.hidden) {
        const start = Math.max(0, input.start);
        const end = Math.min(section.span, finish);
        segment.style.left = (start / section.span) * 100 + '%';
        segment.style.width = ((end - start) / section.span) * 100 + '%';
        segment.classList.toggle('splice-outside', verification.checks[1].pass === false);
      }
    }

    function load() {
      section = EspectraColumnSplice.context(result, node, regime.value);
      const key = P.columnSpliceKey({
        node: node.key,
        floor: project.selectedFloor,
        regime: regime.value,
      });
      saved = project.columnSplices.find((item) => P.columnSpliceKey(item) === key) ?? null;
      const previous = regime.value;
      form.reset();
      regime.value = previous;
      demand.value = saved?.demand ?? 'tension';
      $('status').textContent = '';
      $('confirmed').checked = saved?.confirmed === true && saved.basis === section.basis;
      $('compression-confirmed').checked =
        saved?.compressionConfirmed === true && saved.basis === section.basis;
      $('source').value = saved?.source ?? '';
      for (const id of ['start', 'length', 'spacing']) $(id).value = saved?.[id] ?? '';
      $('closed-hoops').value = saved?.closedHoops == null ? '' : saved.closedHoops ? 'yes' : 'no';
      $('remove').hidden = !saved;
      render();
    }

    regime.addEventListener('change', load);
    form.addEventListener('input', (event) => {
      if (event.target === regime) return;
      if ([demand, $('start'), $('length')].includes(event.target))
        $('compression-confirmed').checked = false;
      $('status').textContent = '';
      render();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        if ($('results').hidden) throw new Error($('diagnostic').textContent);
        const input = P.validateColumnSplice(read());
        const inSession = save(input, false);
        saved = input;
        $('remove').hidden = false;
        render();
        $('status').textContent = inSession
          ? ''
          : 'El JSON conserva el detalle fuera de esta pestaña.';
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
      render(nextResult) {
        result = nextResult;
        project = result.project;
        node = result.geometry.nodes.find((item) => item.id === project.selectedColumn);
        $('identity').textContent = `Columna ${node.label} · Piso ${project.selectedFloor}`;
        load();
      },
    };
  }

  globalThis.EspectraColumnSpliceView = Object.freeze({ mount });
})();
