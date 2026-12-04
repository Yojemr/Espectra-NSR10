(function () {
  'use strict';

  function mount(panel) {
    const $ = (id) => panel.querySelector('#' + id);
    const { fmt } = EspectraView;
    const form = $('shear-inputs');
    const momentInputs = (kind) => [...form.querySelectorAll('[data-shear-moment="' + kind + '"]')];
    const values = (inputs) =>
      inputs.map((input) =>
        input.readOnly ? Number(input.dataset.faceMoment) : input.valueAsNumber,
      );
    let context, section, regions, selection, hasCentralSpacing;

    function showRows(table, rows) {
      table.tBodies[0].replaceChildren(
        ...rows.map((values) => {
          const row = document.createElement('tr');
          values.forEach((value, i) => {
            const cell = document.createElement(i === 0 ? 'th' : 'td');
            if (cell.tagName === 'TH') cell.scope = 'row';
            cell.textContent = value;
            row.append(cell);
          });
          return row;
        }),
      );
    }

    function render() {
      const status = $('shear-status');
      $('shear-capacity').hidden = true;
      $('shear-results').hidden = true;
      if (!regions) {
        status.textContent = 'Envolvente de cortante no disponible.';
        return;
      }
      const { project, regime, r, cases } = context;
      const seismic = regime !== 'gravity';
      const readMoments = (kind) => {
        const moments = values(momentInputs(kind));
        return moments.every(Number.isFinite) ? moments : null;
      };
      const nominal = seismic ? readMoments('nominal') : null;
      const probable = regime === 'DES' && nominal ? readMoments('probable') : null;
      const ready = !seismic || Boolean(nominal && (regime !== 'DES' || probable));
      try {
        const validProbable = probable && probable.every((m, i) => m >= nominal[i]);
        const demands = EspectraBeamShear.demands(
          cases,
          regions,
          regime,
          r,
          nominal,
          validProbable ? probable : null,
        );
        const format = (v) => (v === null ? '—' : fmt(v, 2));
        for (const heading of panel.querySelectorAll('[data-shear-regime]')) {
          const show = heading.dataset.shearRegime.split(' ').includes(regime);
          heading.hidden = !show;
        }
        const sources = demands.map(({ name, analysis, mn, mpr, twiceE, design }) => [
          name,
          `${fmt(analysis.value, 2)} · x = ${fmt(analysis.x, 3)} m · ${analysis.id}`,
          ...(seismic ? [format(mn), format(regime === 'DMO' ? twiceE : mpr)] : []),
          ready && (regime !== 'DES' || validProbable) ? format(design) : '—',
        ]);
        showRows($('shear-demand'), sources);
        $('shear-results').hidden = false;

        const input = (id) => $(id).valueAsNumber;
        const endSpacing = seismic ? input('shear-ends') : null;
        const first = seismic ? input('shear-first') : null;
        const centralSpacing = hasCentralSpacing ? input('shear-spacing') : null;
        const fyt = input('shear-fyt');
        if (probable && !validProbable)
          throw new Error('Cada Mpr debe ser al menos igual al Mn de la misma cara y sentido.');
        if (!ready) {
          status.textContent = 'Ingresa los momentos resistentes requeridos en ambas caras.';
          return;
        }
        if (!section) {
          status.textContent = 'Define el estribo y las barras en Flexión para obtener Av y d.';
          return;
        }
        if (!$('shear-applicability').checked) {
          status.textContent =
            'Confirma las condiciones de aplicación para evaluar la resistencia.';
          return;
        }
        if ([endSpacing, centralSpacing, first, fyt].some(Number.isNaN)) {
          status.textContent = 'Ingresa fyt y las distancias del armado transversal.';
          return;
        }
        if (seismic && !(first > 0))
          throw new Error('La distancia al primer estribo debe ser positiva.');
        const saved = context.faces.flatMap((entry) => (entry?.capacity ? [entry.capacity] : []));
        const geometries = [section, ...saved.map((entry) => entry.section)];
        const d = Math.min(
          section.bottom.depth,
          section.h - section.top.depth,
          ...saved.map((entry) => entry.d),
        );
        const db = Math.min(
          ...geometries.flatMap((entry) => [entry.top.diameter, entry.bottom.diameter]),
        );
        const tieSection = geometries.reduce((min, entry) => (entry.tie < min.tie ? entry : min));
        const checks = demands.map((zone) => {
          const spacing = zone.end ? endSpacing : centralSpacing;
          const result = EspectraBeamShear.resistance(project, tieSection, zone, {
            regime,
            d,
            fyt,
            spacing,
            db,
          });
          const messages = [];
          if (!result.strengthOk) messages.push('Resistencia');
          if (!result.minimumOk) messages.push('Acero mínimo');
          if (!result.spacingOk) messages.push('Separación');
          if (zone.end && first > 50) messages.push('Primer estribo');
          return {
            deficient: messages.length > 0,
            values: [
              `${fmt(spacing, 2)} / ${fmt(result.spacingLimit, 2)}`,
              `${fmt(result.av, 1)} / ${result.minAv === null ? '—' : fmt(result.minAv, 1)}`,
              `${fmt(result.vc, 2)} + ${fmt(result.vs, 2)}`,
              fmt(result.phi, 2),
              fmt(result.design, 2),
              fmt(zone.design / result.design, 3),
              messages.join(' · ') || 'Satisface controles',
            ],
          };
        });
        const table = $('shear-checks');
        table.tHead.rows[0].replaceChildren(
          ...['Control', ...demands.map((zone) => zone.name)].map((label) => {
            const cell = document.createElement('th');
            cell.scope = 'col';
            cell.textContent = label;
            return cell;
          }),
        );
        const labels = [
          's / límite (mm)',
          'Av / mínimo (mm²)',
          'Vc + Vs (kN)',
          'Factor φ',
          'φVn (kN)',
          'Demanda / capacidad',
          'Controles',
        ];
        showRows(
          table,
          labels.map((label, i) => [label, ...checks.map((zone) => zone.values[i])]),
        );
        const controls = [...table.tBodies[0].rows[labels.length - 1].cells].slice(1);
        controls.forEach((cell, i) =>
          cell.classList.toggle('shear-deficient', checks[i].deficient),
        );
        $('shear-rebar').textContent =
          `d = ${fmt(d, 2)} mm · Estribo No. ${tieSection.tie} · 2 ramas` +
          (seismic ? ` · Primer estribo: ${fmt(first, 2)} / 50 mm` : '');
        $('shear-capacity').hidden = false;
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message;
      }
    }

    function useFaceMoments(faces, regime) {
      const seismic = regime !== 'gravity';
      const types = [
        ['nominal', 'mn'],
        ['probable', 'mpr'],
      ];
      let automatic = 0;
      for (const [kind, key] of types) {
        const use = seismic && (kind === 'nominal' || regime === 'DES');
        const stored = faces.flatMap((face) => [
          use ? face?.capacity?.positive[key] : null,
          use ? face?.capacity?.negative[key] : null,
        ]);
        for (const [i, input] of momentInputs(kind).entries()) {
          if (stored[i] != null) {
            input.value = String(Number(stored[i].toFixed(3)));
            input.dataset.faceMoment = String(stored[i]);
            input.readOnly = true;
            automatic++;
          } else if (input.readOnly) {
            input.readOnly = false;
            input.value = '';
            delete input.dataset.faceMoment;
          }
        }
      }
      $('shear-face-source').textContent = seismic
        ? `${automatic} de ${regime === 'DES' ? 8 : 4} momentos proceden de caras guardadas. Los campos editables admiten valores de otra fuente.`
        : '';
    }

    form.addEventListener('submit', (event) => event.preventDefault());
    form.addEventListener('input', render);
    return {
      render(analysis, edge, regime, r, combination, faces) {
        const { project, fheAllowed, maxAx } = analysis;
        const selected = [
          edge.id,
          project.selectedFloor,
          regime,
          edge.length,
          project.beamB,
          project.beamH,
          project.section.b,
          project.section.h,
          project.fc,
          project.fy,
          project.es,
        ].join('/');
        if (selected !== selection) form.reset();
        selection = selected;
        context = { project, regime, r, cases: combination.cases, faces };
        $('shear-source').textContent =
          `Viga ${edge.a.label}–${edge.b.label} · Piso ${project.selectedFloor} · ` +
          (regime === 'gravity' ? 'Gravitacional' : `${regime} · R = ${fmt(r, 6)}`);
        const conditions = [];
        if (regime !== 'gravity') {
          if (!fheAllowed)
            conditions.push(
              'El proyecto queda fuera de los criterios de aplicabilidad de FHE evaluados.',
            );
          if (maxAx > 1.001)
            conditions.push(
              `Aₓ máximo estimado = ${fmt(maxAx, 2)}. La envolvente de B.2 usa Aₓ = 1.`,
            );
        }
        $('shear-model-status').textContent = conditions.join(' ');
        $('shear-span').textContent = '';
        $('shear-zones').replaceChildren();
        regions = null;
        try {
          if (!combination.cases.every((c) => c.balanced))
            throw new Error('La envolvente supera la tolerancia de equilibrio.');
          regions = EspectraBeamShear.zones(
            edge,
            project.section,
            project.beamH * 1000,
            regime !== 'gravity',
          );
        } catch (error) {
          $('shear-status').textContent = error.message;
          $('shear-capacity').hidden = true;
          $('shear-results').hidden = true;
          $('shear-inputs').hidden = true;
          return;
        }
        $('shear-inputs').hidden = false;
        const left = regions[0].a,
          right = regions.at(-1).b;
        $('shear-span').textContent =
          `Luz libre = ${fmt(right - left, 3)} m · x desde el eje de ${edge.a.label}`;
        for (const region of regions) {
          const item = document.createElement('li');
          const length = region.b - region.a;
          item.classList.toggle('confined', region.end);
          item.style.setProperty('--zone-weight', length);
          item.textContent = `${region.name} · ${fmt(length, 3)} m`;
          $('shear-zones').append(item);
        }
        hasCentralSpacing = regions.some((entry) => !entry.end);
        $('shear-nominal-inputs').hidden = regime === 'gravity';
        $('shear-probable-inputs').hidden = regime !== 'DES';
        $('shear-end-fields').hidden = regime === 'gravity';
        $('shear-spacing-field').hidden = !hasCentralSpacing;
        $('shear-spacing-label').textContent =
          regime === 'gravity' ? 'Separación uniforme s (mm)' : 'Separación central s (mm)';
        useFaceMoments(faces, regime);
        render();
      },
      setSection(verification) {
        section = verification?.section;
        render();
      },
      clear() {
        form.reset();
        selection = null;
        section = null;
        regions = null;
      },
    };
  }
  globalThis.EspectraBeamShearView = Object.freeze({ mount });
})();
