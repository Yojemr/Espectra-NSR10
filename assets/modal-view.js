(function (root) {
  'use strict';

  function mount(section, format) {
    const select = (id) => section.querySelector('#' + id);
    const analyzeSpectral = root.EspectraSpectralView.mount(select('respuesta-espectral'), format);
    const count = select('modal-count'),
      shown = select('modal-shape'),
      view = select('modal-view');
    const status = select('modal-status'),
      controls = select('modal-output'),
      play = select('modal-play');
    const canvas = select('modal-canvas'),
      pen = canvas.getContext('2d');
    const shapeCaption = select('modal-shape-caption');
    const scheme = select('modal-model');
    const schemeControl = select('modal-model-control');
    let current,
      base,
      flexible,
      points = [],
      connections = [],
      animation = 0;

    function item(tag, value) {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    }
    const percent = (value, digits = 2) => format(value * 100, digits) + ' %';
    function row(values) {
      const tr = document.createElement('tr'),
        title = item('th', values[0]);
      title.scope = 'row';
      tr.append(title, ...values.slice(1).map((value) => item('td', value)));
      return tr;
    }

    function draw(factor = 1) {
      if (!pen || !current || controls.hidden) return;
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (width < 1 || height < 1) return;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      if (
        canvas.width !== Math.round(width * density) ||
        canvas.height !== Math.round(height * density)
      ) {
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
      }
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, height);
      const { geometry, modal } = current;
      const mode = modal.modes[Number(shown.value) - 1];
      const moved = points.map(({ x, y, z, level, index }) => {
        const motion = mode.shapes[level - 1];
        const node = Array.isArray(motion) ? motion[index] : null;
        return {
          x,
          y,
          z,
          dx: node ? node.ux : motion ? motion.ux - motion.rz * (y - geometry.center.y) : 0,
          dy: node ? node.uy : motion ? motion.uy + motion.rz * (x - geometry.center.x) : 0,
        };
      });
      const maximum = Math.max(...moved.map(({ dx, dy }) => Math.hypot(dx, dy)));
      const amplify = (0.16 * Math.max(geometry.width, geometry.depth)) / Math.max(1e-12, maximum);
      const project = (x, y, z) => {
        if (view.value === 'x') return [x, -z];
        if (view.value === 'y') return [y, -z];
        return [0.866 * (x - y), 0.38 * (x + y) - z];
      };
      const at = (phase) =>
        moved.map(({ x, y, z, dx, dy }) =>
          project(x + phase * amplify * dx, y + phase * amplify * dy, z),
        );
      const limits = [...at(-1), ...at(1)];
      const minX = Math.min(...limits.map(([x]) => x)),
        maxX = Math.max(...limits.map(([x]) => x));
      const minY = Math.min(...limits.map(([, y]) => y)),
        maxY = Math.max(...limits.map(([, y]) => y));
      const scale = Math.min(
        (width - 30) / Math.max(0.01, maxX - minX),
        (height - 30) / Math.max(0.01, maxY - minY),
      );
      const place = ([x, y]) => [
        width / 2 + (x - (minX + maxX) / 2) * scale,
        height / 2 + (y - (minY + maxY) / 2) * scale,
      ];
      const colors = getComputedStyle(section);
      const trace = (phase, color, lineWidth) => {
        const projected = at(phase).map(place);
        pen.beginPath();
        for (const [a, b] of connections) {
          pen.moveTo(...projected[a]);
          pen.lineTo(...projected[b]);
        }
        pen.strokeStyle = color;
        pen.lineWidth = lineWidth;
        pen.stroke();
      };
      trace(0, colors.getPropertyValue('--line').trim(), 1);
      trace(factor, colors.getPropertyValue('--topic').trim(), 1.55);
    }

    function stop() {
      if (animation) cancelAnimationFrame(animation);
      animation = 0;
      play.setAttribute('aria-pressed', 'false');
      play.textContent = 'Animar modo';
    }
    play.addEventListener('click', () => {
      if (animation) {
        stop();
        draw();
        return;
      }
      play.setAttribute('aria-pressed', 'true');
      play.textContent = 'Pausar animación';
      const start = performance.now();
      const animate = (now) => {
        draw(Math.sin(((now - start) * 2 * Math.PI) / 2100));
        animation = requestAnimationFrame(animate);
      };
      animation = requestAnimationFrame(animate);
    });
    view.addEventListener('change', () => draw());
    new ResizeObserver(() => draw()).observe(canvas);
    new MutationObserver(() => draw()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    function updateShape() {
      const mode = current.modal.modes[Number(shown.value) - 1];
      const description = `Modo ${mode.index} · T = ${format(mode.period, 3)} s · participación X ${percent(mode.x.part)} · Y ${percent(mode.y.part)}`;
      shapeCaption.textContent =
        description +
        '. El pórtico en reposo se dibuja en gris y la forma modal amplificada, en azul.';
      canvas.setAttribute('aria-label', description);
      draw();
    }
    shown.addEventListener('change', updateShape);

    function updateCoverage() {
      const { modes, reference, coverageTarget } = current.modal;
      const n = Number(count.value);
      const included = modes[n - 1];
      const sufficient = ['x', 'y'].every((axis) => included[axis].accumulated >= coverageTarget);
      status.dataset.note = sufficient ? 'normal' : 'warning';
      status.textContent = sufficient
        ? 'La selección alcanza el 90 % de masa participante en X e Y.'
        : '⚠ La selección queda por debajo del 90 % de masa participante en al menos una dirección.';
      select('modal-facts').replaceChildren(
        ...[
          ['Período del primer modo', format(modes[0].period, 3) + ' s'],
          ['Masa participante X', percent(included.x.accumulated)],
          ['Masa participante Y', percent(included.y.accumulated)],
        ].map(([label, value]) => {
          const li = item('li', '');
          li.append(item('span', label), item('strong', value));
          return li;
        }),
      );
      select('modal-results').tBodies[0].replaceChildren(
        ...modes.map((mode) => {
          const tr = row([
            mode.index,
            format(mode.period, 4),
            format(mode.sa, 4),
            format(100 * mode.x.part, 3),
            format(100 * mode.x.accumulated, 3),
            format(100 * mode.y.part, 3),
            format(100 * mode.y.accumulated, 3),
          ]);
          if (mode.index > n) tr.dataset.omitted = 'true';
          return tr;
        }),
      );
      select('modal-shear').tBodies[0].replaceChildren(
        ...['x', 'y'].map((axis) => {
          const value = included[axis].combined;
          const tr = row([
            axis.toUpperCase(),
            format(value, 2),
            format(reference.shear, 2),
            percent(value / reference.shear),
          ]);
          for (const limit of [0.8, 0.9]) {
            const adjusted = Math.max(value, limit * reference.shear);
            const cell = item('td', sufficient && value > 0 ? format(adjusted, 2) : '—');
            if (sufficient && value > 0)
              cell.append(item('small', 'Factor ×' + format(adjusted / value, 4)));
            tr.append(cell);
          }
          return tr;
        }),
      );
      select('modal-reference').textContent =
        `La referencia de A.5.4.5 usa min(T₁, CᵤTₐ) = ${format(reference.period, 3)} s. Los factores se muestran cuando la selección alcanza la cobertura de masa en ambos ejes.`;
      analyzeSpectral(current, n);
    }
    count.addEventListener('change', updateCoverage);

    function render(result) {
      stop();
      const { modal, geometry, project, configuration } = result;
      controls.hidden = !modal || Boolean(modal.error);
      const planIssues = configuration.criteria.filter(
        ({ code, state }) => ['2P', '3P'].includes(code) && state === 'detected',
      );
      const diaphragm = select('modal-diaphragm');
      diaphragm.hidden = !planIssues.length;
      diaphragm.textContent = planIssues.length
        ? `⚠ La planta presenta ${planIssues.map(({ code }) => code).join(' y ')}. A.5.2.1.2 requiere un modelo con diafragma flexible para los tipos 2P y 3P. Los resultados del modelo rígido son referenciales.`
        : '';
      if (controls.hidden) {
        current = null;
        analyzeSpectral(null);
        status.dataset.note = 'warning';
        status.textContent = modal?.error || 'El cálculo modal está pendiente.';
        return;
      }
      current = result;
      points = [];
      connections = [];
      const length = geometry.nodes.length;
      for (let level = 0; level <= project.floors; level++) {
        points.push(
          ...geometry.nodes.map(({ x, y }, index) => ({
            x,
            y,
            z: level * project.storyHeight,
            level,
            index,
          })),
        );
        if (!level) continue;
        const offset = level * length;
        connections.push(
          ...geometry.beams.map(({ a, b }) => [offset + a.id - 1, offset + b.id - 1]),
        );
        connections.push(...geometry.nodes.map((_, i) => [offset - length + i, offset + i]));
      }
      for (const input of [count, shown]) {
        input.replaceChildren(...modal.modes.map(({ index }) => item('option', index)));
      }
      count.value = String(modal.selected);
      shown.value = '1';
      updateCoverage();
      updateShape();
    }
    function choose() {
      render(scheme.value === 'flexible' && flexible ? { ...base, modal: flexible } : base);
    }
    scheme.addEventListener('change', choose);
    select('diaphragm-view-modes').addEventListener('click', () => {
      scheme.value = 'flexible';
      choose();
      scheme.focus({ preventScroll: true });
    });

    const resetComparison = mountComparison(select, format, row, (result) => {
      flexible = result;
      schemeControl.hidden = !result;
      if (!result && scheme.value === 'flexible') {
        scheme.value = 'rigid';
        choose();
      }
    });
    return (result) => {
      base = result;
      resetComparison(
        result,
        () =>
          base === result &&
          !document.getElementById('calculated-results').classList.contains('stale-results'),
      );
      choose();
    };
  }

  function mountComparison(select, format, row, setFlexible) {
    const ids = ['a11', 'a22', 'a12', 'a66'];
    const form = select('diaphragm-form');
    const fields = ids.map((key) => select('diaphragm-' + key));
    const source = select('diaphragm-source');
    const status = select('diaphragm-status');
    const submit = select('diaphragm-calculate');
    const output = select('diaphragm-output');
    let active, isCurrent, worker, illustrative, projectKey;

    function message(text, warning = false) {
      status.hidden = !text;
      status.textContent = text;
      status.dataset.note = warning ? 'warning' : 'normal';
    }

    function invalidate() {
      worker?.terminate();
      worker = null;
      submit.disabled = false;
      output.hidden = true;
      setFlexible(null);
      message('');
    }

    function label() {
      source.textContent = illustrative
        ? 'Ejemplo ilustrativo · membrana isotrópica de 60 mm con el módulo del concreto y el coeficiente de Poisson del proyecto.'
        : 'Los cuatro valores definen la rigidez efectiva en el plano. Las rigideces ingresadas deben corresponder al sistema de losa y a su condición de fisuración.';
    }

    select('diaphragm-example').addEventListener('click', () => {
      if (!isCurrent?.()) {
        message('Actualiza el cálculo del edificio antes de comparar los diafragmas.', true);
        return;
      }
      invalidate();
      const example = root.EspectraDiaphragm.example(active.project);
      fields.forEach((field, i) => (field.value = example[ids[i]].toPrecision(10)));
      illustrative = true;
      label();
    });
    form.addEventListener('input', () => {
      illustrative = false;
      invalidate();
      label();
    });

    function compare(rigid, flexible) {
      const value = (mode, axis, key) => mode.modes[mode.selected - 1][axis][key];
      const rows = [
        ['Período T₁ (s)', ...[rigid, flexible].map(({ modes }) => format(modes[0].period, 6))],
        ['Modos incluidos', rigid.selected, flexible.selected],
      ];
      for (const axis of ['x', 'y']) {
        const suffix = axis.toUpperCase();
        rows.push(
          [
            `Masa participante ${suffix} (%)`,
            ...[rigid, flexible].map((mode) => format(100 * value(mode, axis, 'accumulated'), 3)),
          ],
          [
            `Cortante CQC ${suffix} (kN)`,
            ...[rigid, flexible].map((mode) => format(value(mode, axis, 'combined'), 2)),
          ],
        );
      }
      select('diaphragm-results').tBodies[0].replaceChildren(...rows.map(row));
      output.hidden = false;
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      invalidate();
      if (!isCurrent?.() || !active.modal?.modes) {
        message('Actualiza el cálculo del edificio antes de comparar los diafragmas.', true);
        return;
      }
      try {
        const properties = root.EspectraDiaphragm.validate(
          Object.fromEntries(fields.map((field, i) => [ids[i], field.valueAsNumber])),
        );
        const running = new Worker(root.EspectraProjectReview.workerUrl);
        worker = running;
        submit.disabled = true;
        message('Calculando los modos de las membranas…');
        function finish(error, result) {
          if (worker !== running) return;
          invalidate();
          if (!isCurrent()) return;
          if (error) {
            message(error, true);
            return;
          }
          compare(active.modal, result);
          setFlexible({ ...result, illustrative });
          message(
            illustrative
              ? 'Comparación ilustrativa con el ejemplo de rigidez.'
              : 'Comparación con las rigideces de membrana ingresadas.',
          );
        }
        running.onmessage = ({ data }) => finish(data.error, data.result);
        running.onerror = () => finish('No se pudo iniciar el análisis local del diafragma.');
        running.postMessage({ kind: 'flexible-diaphragm', project: active.project, properties });
      } catch (error) {
        invalidate();
        message(error.message, true);
      }
    });

    return (result, current) => {
      active = result;
      isCurrent = current;
      invalidate();
      const { geometry, project } = result;
      const key = JSON.stringify(project);
      if (key !== projectKey) {
        fields.forEach((field) => (field.value = ''));
        illustrative = false;
        if (projectKey !== undefined) label();
        projectKey = key;
      }
      const mesh = select('diaphragm-mesh');
      const margin = Math.max(geometry.width, geometry.depth) * 0.035;
      mesh.setAttribute(
        'viewBox',
        [-margin, -margin, geometry.width + 2 * margin, geometry.depth + 2 * margin].join(' '),
      );
      mesh.replaceChildren(
        ...geometry.panels.map(({ x, y, lx, ly }) => {
          const panel = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          Object.entries({ x, y: geometry.depth - y - ly, width: lx, height: ly }).forEach(
            ([name, value]) => panel.setAttribute(name, value),
          );
          return panel;
        }),
      );
      select('diaphragm-mesh-caption').textContent =
        `${geometry.panels.length} membranas por nivel · ${format(geometry.area, 2)} m² · ${geometry.nodes.length} nudos`;
    };
  }
  root.EspectraModalView = Object.freeze({ mount });
})(globalThis);
