(function () {
  'use strict';

  function mount(panel, { updateFace, openJoint }) {
    const $ = (id) => panel.querySelector('#face-' + id);
    const fmt = EspectraView.fmt;
    const form = $('form');
    const number = (id) => Number($(id).value || NaN);
    const reinforcementFields = [
      'cover',
      'tie',
      'top-count',
      'top-bar',
      'bottom-count',
      'bottom-bar',
    ];
    let project, edge, saved, spanSection, wantedNode;

    function reinforcement(values) {
      for (const [i, id] of reinforcementFields.entries()) $(id).value = values[i] ?? '';
    }

    function slabFields() {
      const flange = $('shape').value === 'slab';
      $('slab').hidden = !flange;
      $('slab-steel').hidden = !flange || number('slab-count') === 0;
    }

    function show(savedFace) {
      $('result').hidden = !savedFace?.capacity;
      if (!savedFace?.capacity) return;
      const { capacity, record } = savedFace;
      for (const field of ['mn', 'mpr'])
        for (const side of ['positive', 'negative']) {
          const value = capacity[side][field];
          $(field + '-' + side).textContent = value === null ? 'No disponible' : fmt(value, 3);
        }
      const shape = capacity.slab
        ? `Ala eficaz: ${fmt(capacity.slab.width)} × ${fmt(capacity.slab.thickness)} mm`
        : 'Sección rectangular';
      $('result-source').textContent = `${shape} · ${record.source}`;
      $('mpr-status').hidden = capacity.positive.mpr !== null && capacity.negative.mpr !== null;
    }

    function load() {
      const node = $('node').value;
      saved = EspectraBeamFlexure.savedFace(project, edge, node);
      const item = saved?.record;
      form.reset();
      $('node').value = node;
      if (item) {
        reinforcement([
          item.cover,
          item.tie,
          item.top.count,
          item.top.bar,
          item.bottom.count,
          item.bottom.bar,
        ]);
        $('shape').value = item.slab ? 'slab' : 'rectangular';
        $('source').value = item.source;
        $('confirmed').checked = true;
        if (item.slab)
          for (const key of ['width', 'thickness', 'count', 'bar', 'depth'])
            $('slab-' + key).value = item.slab[key] ?? '';
      }
      slabFields();
      $('remove').hidden = !item;
      $('status').textContent =
        saved?.error ||
        (item ? 'Armado guardado en el proyecto activo.' : 'Cara sin armado guardado.');
      show(saved);
    }

    function input() {
      if (!$('shape').value) throw new Error('Selecciona la sección eficaz de la cara.');
      if (!$('confirmed').checked)
        throw new Error('Confirma la geometría y el refuerzo desarrollado de la cara.');
      return EspectraProject.validateBeamFace({
        beam: edge.id,
        node: $('node').value,
        floor: project.selectedFloor,
        cover: number('cover'),
        tie: number('tie'),
        top: { count: number('top-count'), bar: number('top-bar') },
        bottom: { count: number('bottom-count'), bar: number('bottom-bar') },
        source: $('source').value,
        slab:
          $('shape').value === 'rectangular'
            ? null
            : {
                width: number('slab-width'),
                thickness: number('slab-thickness'),
                count: number('slab-count'),
                bar: number('slab-bar'),
                depth: number('slab-depth'),
              },
      });
    }

    $('node').addEventListener('change', load);
    $('joint').addEventListener('click', () => openJoint($('node').value));
    $('copy').addEventListener('click', () => {
      if (!spanSection) return;
      reinforcement([
        spanSection.cover,
        spanSection.tie,
        spanSection.top.count,
        spanSection.top.bar,
        spanSection.bottom.count,
        spanSection.bottom.bar,
      ]);
      $('confirmed').checked = false;
      $('status').textContent = 'Armado del tramo copiado a los campos de esta cara.';
    });
    form.addEventListener('input', (event) => {
      if (event.target === $('node')) return;
      if (event.target !== $('confirmed')) $('confirmed').checked = false;
      slabFields();
      $('status').textContent = 'Campos editados. La tabla muestra el último armado guardado.';
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const record = input();
        EspectraBeamFlexure.faceCapacity(project, record);
        updateFace(record, false);
      } catch (error) {
        $('status').textContent = error.message;
      }
    });
    $('remove').addEventListener('click', () => {
      try {
        if (saved) updateFace(saved.record, true);
      } catch (error) {
        $('status').textContent = error.message;
      }
    });

    return {
      select(node) {
        wantedNode = node;
      },
      render(nextProject, nextEdge) {
        const previous = wantedNode ?? (edge?.id === nextEdge.id ? $('node').value : null);
        wantedNode = null;
        project = nextProject;
        edge = nextEdge;
        const endpoints = [edge.a, edge.b];
        $('node').replaceChildren(
          ...endpoints.map((entry, i) => {
            const stored = EspectraProject.beamFace(project, edge, entry.key);
            const label = i === 0 ? 'Inicial' : 'Final';
            return new Option(
              `${label} · ${entry.label}${stored ? ' · guardado' : ''}`,
              entry.key,
              i === 0,
            );
          }),
        );
        if (endpoints.some((entry) => entry.key === previous)) $('node').value = previous;
        $('identity').textContent =
          `Viga ${edge.a.label}–${edge.b.label} · Piso ${project.selectedFloor}`;
        load();
      },
      setSection(verification) {
        spanSection = verification?.section;
        $('copy').disabled = !spanSection;
      },
      clear() {
        edge = null;
        wantedNode = null;
        spanSection = null;
      },
    };
  }

  globalThis.EspectraBeamFacesView = Object.freeze({ mount });
})();
