(function () {
  'use strict';

  function mount(panel, save) {
    const $ = (key) => panel.querySelector('#joint-dmo-' + key);
    const fmt = EspectraView.fmt;
    const axes = ['x', 'y'];
    const form = $('form');
    let project, node, currentKey, saved;

    function rows(table, data) {
      table.tBodies[0].replaceChildren(
        ...data.map(([label, ...values]) => {
          const tr = document.createElement('tr');
          const heading = document.createElement('th');
          heading.scope = 'row';
          heading.textContent = label;
          tr.append(heading);
          for (const value of values) {
            const cell = tr.insertCell();
            cell.textContent = value;
            cell.classList.toggle('shear-deficient', value === 'No satisface');
          }
          return tr;
        }),
      );
    }

    function number(key) {
      const value = $(key).valueAsNumber;
      return Number.isFinite(value) ? value : null;
    }

    function read() {
      return {
        node: node.key,
        floor: project.selectedFloor,
        confirmsDetail: $('detail').checked,
        spacing: number('spacing'),
        depth: number('depth'),
        axes: Object.fromEntries(
          axes.map((axis) => [axis, { vu: number('vu-' + axis), d: number('d-' + axis) }]),
        ),
        source: $('source').value.trim(),
      };
    }

    function render() {
      const input = read();
      const result = EspectraJointDMO.check(project, input);
      const value = (x, digits = 2) => (x === null ? '—' : fmt(x, digits));
      const state = (pass) => (pass === null ? 'Pendiente' : pass ? 'Satisface' : 'No satisface');
      rows($('minimum-table'), [
        [
          'Profundidad de estribos (mm)',
          value(input.depth),
          value(result.connectionDepth),
          'Mínima',
          state(result.depthPass),
        ],
        [
          'Estribo No.',
          fmt(project.section.tie, 0),
          fmt(result.minTie, 0),
          'Mínimo',
          state(result.tiePass),
        ],
        [
          'Separación s (mm)',
          value(input.spacing),
          value(result.tieSpacingLimit),
          'Máxima',
          state(result.tieSpacingPass),
        ],
        ...result.directions.map((d) => [
          `Aᵥ · ramas ${d.axis.toUpperCase()} (mm²)`,
          value(d.av),
          value(d.areaMin),
          'Mínima',
          state(d.areaPass),
        ]),
      ]);
      rows($('shear-table'), [
        ['Ancho transversal (mm)', ...result.directions.map((d) => value(d.bw))],
        ['Peralte efectivo d (mm)', ...result.directions.map((d) => value(d.d))],
        ['Cortante mayorado Vᵤ (kN)', ...result.directions.map((d) => value(d.vu))],
        ['Resistencia conservadora φVₛ (kN)', ...result.directions.map((d) => value(d.strength))],
        ['Vᵤ / φVₛ', ...result.directions.map((d) => value(d.ratio, 3))],
        [
          'Resistencia',
          ...result.directions.map((d) => state(d.ratio === null ? null : d.ratio <= 1)),
        ],
        [
          'Separación máxima por cortante (mm)',
          ...result.directions.map((d) => value(d.spacingLimit)),
        ],
        ['Separación por cortante', ...result.directions.map((d) => state(d.spacingPass))],
      ]);
      const invalid = result.directions.find((entry) => !entry.validDepth);
      $('scope-status').textContent = invalid
        ? `En ${invalid.axis.toUpperCase()}, d debe ser menor que ${fmt(invalid.height, 1)} mm.`
        : !input.confirmsDetail
          ? 'Confirma la disposición del refuerzo para emitir estados de verificación.'
          : result.directions.some((entry) => entry.ratio === null)
            ? 'La comparación por cortante requiere s, d, Vᵤ y la referencia de demanda en el eje correspondiente.'
            : '';
      $('remove').hidden = !saved;
      $('state').textContent =
        JSON.stringify(saved) === JSON.stringify(input)
          ? 'Datos guardados en el proyecto activo.'
          : '';
    }

    form.addEventListener('input', () => {
      $('status').textContent = '';
      render();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const input = EspectraProject.validateJointDMO(read());
        const { directions } = EspectraJointDMO.check(project, input);
        if (directions.some((entry) => !entry.validDepth))
          throw new Error('Corrige el peralte efectivo fuera de la sección.');
        const inSession = save(input, false);
        saved = input;
        render();
        $('status').textContent = inSession
          ? ''
          : 'El JSON permite conservar el nudo fuera de esta pestaña.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });
    $('remove').addEventListener('click', () => {
      try {
        if (!saved) return;
        save(saved, true);
        saved = null;
        form.reset();
        render();
        $('status').textContent = 'Datos del nudo retirados del proyecto activo.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });

    return {
      render(analysis) {
        project = analysis.project;
        node = analysis.geometry.nodes.find((entry) => entry.id === project.selectedColumn);
        const key = EspectraProject.jointKey({ node: node.key, floor: project.selectedFloor });
        saved = project.jointDMO.find((entry) => EspectraProject.jointKey(entry) === key) ?? null;
        if (key !== currentKey) {
          form.reset();
          $('detail').checked = saved?.confirmsDetail ?? false;
          $('spacing').value = saved?.spacing ?? '';
          $('depth').value = saved?.depth ?? '';
          $('source').value = saved?.source ?? '';
          for (const axis of axes) {
            $('vu-' + axis).value = saved?.axes[axis].vu ?? '';
            $('d-' + axis).value = saved?.axes[axis].d ?? '';
          }
          $('status').textContent = '';
        }
        currentKey = key;
        $('identity').textContent = `Nudo ${node.label} · Piso ${project.selectedFloor} · DMO`;
        render();
      },
      clear() {
        currentKey = null;
      },
    };
  }
  globalThis.EspectraJointDMOView = Object.freeze({ mount });
})();
