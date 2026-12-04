(function () {
  'use strict';

  function mount(panel, save) {
    const $ = (key) => panel.querySelector('#joint-des-' + key);
    const fmt = EspectraView.fmt;
    const axes = ['x', 'y'];
    const checks = {
      spacing: ['Separación s (mm)', 'Máxima'],
      hx: ['Separación entre ramas hₓ (mm)', 'Máxima'],
      ashX: ['Aₛₕ · ramas X (mm²)', 'Mínima'],
      ashY: ['Aₛₕ · ramas Y (mm²)', 'Mínima'],
    };
    let project, model, detail, currentKey, saved;

    function row(values) {
      const tr = document.createElement('tr');
      for (const [i, value] of values.entries()) {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = value;
        tr.append(cell);
      }
      return tr;
    }

    function number(key) {
      const value = $(key).valueAsNumber;
      return Number.isFinite(value) ? value : null;
    }

    function read() {
      return {
        node: model.node.key,
        floor: project.selectedFloor,
        confirmsGeometry: $('geometry').checked,
        confirmsHoops: $('hoops').checked,
        spacing: number('spacing'),
        shear: Object.fromEntries(
          axes.map((axis) => [axis, [number(axis + '-0'), number(axis + '-1')]]),
        ),
        source: $('source').value.trim(),
      };
    }

    function currentMessage(input) {
      if (!input.confirmsGeometry)
        return 'Confirma las condiciones del modelo para emitir estados de verificación.';
      if (Object.values(model.axes).some((axis) => axis.beamForces.includes(null)))
        return 'Las filas sin fuerza de viga requieren el armado guardado de las caras del eje.';
      if (
        Object.values(input.shear)
          .flat()
          .some((value) => value === null) ||
        !input.source
      )
        return 'La demanda requiere el cortante concurrente de columna para cada sentido y su referencia.';
      return '';
    }

    function render() {
      const input = read();
      const output = EspectraJointDES.check(model, detail, input);
      const format = (value, digits = 2) => (value === null ? '—' : fmt(value, digits));
      $('geometry-table').tBodies[0].replaceChildren(
        ...axes.map((axis) => {
          const { width, depth, area, design } = output.axes[axis];
          return row([
            axis.toUpperCase(),
            format(width, 1),
            format(depth, 1),
            format(area, 1),
            format(design),
          ]);
        }),
      );
      const iterations = axes.flatMap((axis) =>
        output.axes[axis].cases.map((data, i) => {
          const reversal = i === 0 ? '− / +' : '+ / −';
          const tr = row([
            `${axis.toUpperCase()} · ${reversal}`,
            format(data.beamForce),
            format(data.column),
            format(data.demand),
            format(data.ratio, 3),
            data.ratio === null ? 'Pendiente' : data.ratio <= 1 ? 'Satisface' : 'No satisface',
          ]);
          tr.lastElementChild.classList.toggle('shear-deficient', data.ratio > 1);
          return tr;
        }),
      );
      $('shear-table').tBodies[0].replaceChildren(...iterations);
      $('hoops-table').tBodies[0].replaceChildren(
        ...output.limits.map((entry) => {
          const [label, type] = checks[entry.key];
          const tr = row([
            label,
            format(entry.provided),
            format(entry.limit),
            type,
            entry.pass === null ? 'Pendiente' : entry.pass ? 'Satisface' : 'No satisface',
          ]);
          tr.lastElementChild.classList.toggle('shear-deficient', entry.pass === false);
          return tr;
        }),
      );
      $('method').textContent = output.full
        ? 'Cuatro caras confinadas · 50 % de Aₛₕ dentro de la altura de viga · separación máxima 150 mm.'
        : 'Confinamiento parcial · 100 % de Aₛₕ · separación límite de C.21.6.4.3.';
      $('scope-status').textContent = currentMessage(input);
      const dirty = JSON.stringify(saved) !== JSON.stringify(input);
      $('remove').hidden = !saved;
      $('state').textContent = !dirty ? 'Verificación guardada en el proyecto activo.' : '';
    }

    $('form').addEventListener('input', () => {
      $('status').textContent = '';
      render();
    });
    $('form').addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const record = EspectraProject.validateJointDES(read());
        const inSession = save(record, false);
        saved = record;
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
        $('form').reset();
        render();
        $('status').textContent = 'Datos del nudo retirados del proyecto activo.';
      } catch (error) {
        $('status').textContent = error.message;
      }
    });

    return {
      render(analysis) {
        project = analysis.project;
        detail = analysis.regimes.DES.detail;
        model = EspectraJointDES.geometry(project, analysis.geometry);
        const key = EspectraProject.jointKey({
          node: model.node.key,
          floor: project.selectedFloor,
        });
        saved = project.jointDES.find((entry) => EspectraProject.jointKey(entry) === key) ?? null;
        if (currentKey !== key) {
          $('form').reset();
          $('geometry').checked = saved?.confirmsGeometry ?? false;
          $('hoops').checked = saved?.confirmsHoops ?? false;
          $('spacing').value = saved?.spacing ?? '';
          $('source').value = saved?.source ?? '';
          for (const axis of axes)
            for (const i of [0, 1]) $(axis + '-' + i).value = saved?.shear[axis][i] ?? '';
          $('status').textContent = '';
        }
        currentKey = key;
        $('identity').textContent =
          `Nudo ${model.node.label} · Piso ${project.selectedFloor} · DES`;
        $('column').textContent = model.node.label;
        for (const axis of axes)
          for (const side of [0, 1]) {
            const position = $(`face-${axis}-${side}`);
            const face = model.faces[axis][side];
            position.textContent = `${axis.toUpperCase()}${side ? '+' : '−'} · ${face?.label ?? 'Sin viga'}`;
            position.dataset.covered = String(face?.covers ?? false);
          }
        $('factor').textContent =
          `${model.covered} caras confinadas según la planta · γ = ${fmt(model.coefficient, 1)} · φ = 0,85`;
        render();
      },
      clear() {
        currentKey = null;
      },
    };
  }
  globalThis.EspectraJointDESView = Object.freeze({ mount });
})();
