(function () {
  'use strict';

  function mount(panel, { save, openFace, onFace }) {
    const $ = (key) => panel.querySelector('#anchorage-' + key);
    const P = EspectraProject;
    const fmt = EspectraView.fmt;
    const form = $('form');
    const beamSelect = $('beam');
    const groups = ['top', 'bottom'];
    const labels = {
      through: 'Dimensión paralela a la barra (mm)',
      hook: 'Longitud de desarrollo del gancho (mm)',
      bend: 'Diámetro interior de doblez (mm)',
      tail: 'Extensión recta del gancho (mm)',
      'hook-placement': 'Gancho dentro del núcleo y hasta su cara opuesta',
      straight: 'Longitud de desarrollo de la barra recta (mm)',
      'straight-placement': 'Barra recta atraviesa el núcleo y llega a la cara opuesta',
      compression: 'Desarrollo en compresión (mm)',
    };
    const names = { top: 'Superior', bottom: 'Inferior' };
    let project, node, beams, beam, context, saved;
    const groupField = (group, name) => $(group + '-' + name);
    function row(values) {
      const tr = document.createElement('tr');
      values.forEach((value, i) => {
        const cell = document.createElement(i === 0 ? 'th' : 'td');
        if (!i) cell.scope = 'row';
        cell.textContent = value;
        cell.classList.toggle('shear-deficient', value === 'No satisface');
        tr.append(cell);
      });
      return tr;
    }

    function readGroup(group) {
      const get = (key) => groupField(group, key).value;
      const number = (key) => (get(key) === '' ? null : groupField(group, key).valueAsNumber);
      const type = get('type');
      if (!type || type === 'through') return { type };
      const shared = {
        type,
        length: number('length'),
        compression: number('compression'),
        placement: get('placement') === '' ? null : get('placement') === 'yes',
      };
      return type === 'hook'
        ? { ...shared, bend: number('bend'), tail: number('tail') }
        : { ...shared, inside: number('inside'), pour: number('pour') };
    }
    function read() {
      return {
        beam: beam.id,
        node: node.key,
        floor: project.selectedFloor,
        basis: context.basis,
        confirmed: $('confirmed').checked,
        source: $('source').value.trim(),
        top: readGroup('top'),
        bottom: readGroup('bottom'),
      };
    }

    function fields(group) {
      const type = groupField(group, 'type').value;
      const terminates = type === 'hook' || type === 'straight';
      groupField(group, 'common').hidden = !terminates;
      groupField(group, 'hook').hidden = type !== 'hook';
      groupField(group, 'straight').hidden = type !== 'straight';
      groupField(group, 'length-label').textContent =
        type === 'hook'
          ? 'Longitud hasta la tangente del gancho (mm)'
          : 'Longitud recta desde la cara (mm)';
      groupField(group, 'placement-label').textContent =
        type === 'hook'
          ? 'Gancho dentro del núcleo y hasta su cara opuesta'
          : 'Barra recta atraviesa el núcleo y llega a la cara opuesta';
    }

    function render() {
      if (!context) return;
      groups.forEach(fields);
      const input = read();
      const result = EspectraBeamAnchorage.verify(project, context, input);
      const text = (value) =>
        value === null ? '—' : typeof value === 'boolean' ? (value ? 'Sí' : 'No') : fmt(value, 2);
      $('table').tBodies[0].replaceChildren(
        ...groups.flatMap((group) =>
          result[group].checks.map((check) =>
            row([
              names[group],
              labels[check.id],
              text(check.provided),
              text(check.required),
              check.pass === null ? 'Pendiente' : check.pass ? 'Satisface' : 'No satisface',
            ]),
          ),
        ),
      );
      $('results').hidden = !Object.values(result).some((value) => value.checks.length);
      $('check-status').textContent = groups
        .filter((group) => result[group].error)
        .map((group) => names[group] + ': ' + result[group].error)
        .join(' ');
      $('state').textContent =
        saved?.basis !== undefined && saved.basis !== context.basis
          ? 'La geometría o el armado cambió. Revisa las dimensiones y guarda el detalle actualizado.'
          : JSON.stringify(saved) === JSON.stringify(input)
            ? 'Detalle guardado en el proyecto activo.'
            : '';
    }

    function load() {
      beam = beams.find((entry) => entry.id === beamSelect.value);
      const selection = P.beamFaceKey({
        beam: beam.id,
        node: node.key,
        floor: project.selectedFloor,
      });
      context = EspectraBeamAnchorage.context(project, beam, node.key);
      onFace(project, beam, node, context);
      saved = project.beamAnchorages.find((entry) => P.beamFaceKey(entry) === selection) ?? null;
      form.reset();
      $('status').textContent = '';
      $('state').textContent = '';
      $('check-status').textContent = '';
      $('missing').hidden = Boolean(context);
      $('results').hidden = true;
      form.hidden = !context;
      $('remove').hidden = !saved;
      if (!context) {
        $('geometry').textContent = '';
        return;
      }
      $('geometry').textContent =
        `Dimensión paralela = ${fmt(context.depth, 1)} mm · Núcleo = ${fmt(context.core, 1)} mm`;
      $('confirmed').checked = Boolean(saved?.confirmed && saved.basis === context.basis);
      $('source').value = saved?.source ?? '';
      for (const group of groups) {
        groupField(group, 'bar').textContent = 'Barra No. ' + context.bars[group];
        for (const key of ['type', 'length', 'bend', 'tail', 'inside', 'pour', 'compression'])
          groupField(group, key).value = saved?.[group][key] ?? '';
        const placement = saved?.[group].placement;
        groupField(group, 'placement').value = placement == null ? '' : placement ? 'yes' : 'no';
      }
      render();
    }

    beamSelect.addEventListener('change', load);
    $('open-face').addEventListener('click', () => openFace(beam.id, node.key));
    for (const group of groups)
      groupField(group, 'type').addEventListener('change', () => {
        for (const field of [
          'length',
          'placement',
          'bend',
          'tail',
          'inside',
          'pour',
          'compression',
        ])
          groupField(group, field).value = '';
        render();
      });
    form.addEventListener('input', () => {
      $('status').textContent = '';
      render();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const input = P.validateBeamAnchorage(read());
        if (groups.every((group) => !input[group].type))
          throw new Error('Selecciona al menos un tipo de anclaje.');
        if (
          Object.values(EspectraBeamAnchorage.verify(project, context, input)).some(
            (entry) => entry.error,
          )
        )
          throw new Error('Corrige las dimensiones incompatibles antes de guardar.');
        const inSession = save(input, false);
        saved = input;
        $('remove').hidden = false;
        render();
        $('status').textContent = inSession
          ? ''
          : 'El archivo JSON permite conservar este detalle fuera de la pestaña.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });
    $('remove').addEventListener('click', () => {
      try {
        if (!saved) return;
        save(saved, true);
        load();
        $('status').textContent = 'Detalle retirado del proyecto activo.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });

    return {
      render(analysis) {
        const previous = beam?.id;
        project = analysis.project;
        const next = analysis.geometry.nodes.find((entry) => entry.id === project.selectedColumn);
        beams = analysis.geometry.beams.filter(
          (edge) => edge.a.key === next.key || edge.b.key === next.key,
        );
        const desired =
          node?.key === next.key && beams.some((edge) => edge.id === previous)
            ? previous
            : beams[0].id;
        node = next;
        beamSelect.replaceChildren(
          ...beams.map((edge) => new Option(edge.a.label + '–' + edge.b.label, edge.id)),
        );
        beamSelect.value = desired;
        $('identity').textContent = `Nudo ${node.label} · Piso ${project.selectedFloor} · DES`;
        load();
      },
      clear() {
        beam = null;
        node = null;
      },
    };
  }
  globalThis.EspectraBeamAnchorageView = Object.freeze({ mount });
})();
