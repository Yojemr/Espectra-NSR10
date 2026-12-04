(function () {
  'use strict';
  function mount(panel, shear, faces) {
    const $ = (id) => panel.querySelector('#' + id);
    const { fmt, beamSection } = EspectraView;
    const beam = $('flexure-beam'),
      regime = $('flexure-regime');
    const form = $('flexure-reinforcement');
    const fields = [
      'flexure-cover',
      'flexure-tie',
      'flexure-top-count',
      'flexure-top-bar',
      'flexure-bottom-count',
      'flexure-bottom-bar',
    ];
    const query = new URLSearchParams(location.search);
    let result,
      demand,
      preferredBeam = query.get('viga');
    const preferredRegime = query.get('envolvente');
    if (['gravity', 'DMO', 'DES'].includes(preferredRegime)) regime.value = preferredRegime;

    function renderDemand() {
      const { project, geometry, beamEnds, beamSchedules, regimes } = result;
      const floor = project.selectedFloor;
      const edge = geometry.beams.find((entry) => entry.id === beam.value);
      const profile = EspectraFrame.beamLoads(project, edge);
      const seismic = regime.value !== 'gravity';
      const r = seismic ? regimes[regime.value].r : 1;
      const combination = EspectraFrame.beamCombinations(
        project,
        edge,
        profile,
        floor,
        beamEnds[floor - 1][edge.id],
        {
          r,
          schedules: seismic ? beamSchedules : EspectraFrame.gravityCases,
        },
      );
      const suffix = seismic ? `${regime.value} · R = ${fmt(r, 6)}` : 'Gravitacional';
      $('flexure-source').textContent =
        `Viga ${edge.a.label}–${edge.b.label} · Piso ${floor} · ${suffix}`;
      $('flexure-section-data').textContent =
        `b = ${fmt(project.beamB * 1000, 2)} mm · h = ${fmt(project.beamH * 1000, 2)} mm · f′c = ${fmt(project.fc)} MPa · fy = ${fmt(project.fy)} MPa`;
      const loads = new URLSearchParams({ viga: edge.id, envolvente: regime.value });
      $('flexure-loads').href = 'cargas.html?' + loads + '#combinaciones-viga';
      const saved = [edge.a, edge.b].map((node) =>
        EspectraBeamFlexure.savedFace(project, edge, node.key),
      );
      shear.render(result, edge, regime.value, r, combination, saved);
      faces.render(project, edge);
      if (!combination.cases.every((c) => c.balanced)) {
        demand = null;
        $('flexure-demand-status').textContent =
          'La envolvente supera la tolerancia de equilibrio.';
        $('flexure-demand-positive').textContent = '—';
        $('flexure-demand-negative').textContent = '—';
        renderCapacity();
        return;
      }
      const { maxM, minM } = combination.envelope;
      demand = [maxM.m > 0 ? maxM : { m: 0 }, minM.m < 0 ? minM : { m: 0 }];
      for (const [i, id] of ['flexure-demand-positive', 'flexure-demand-negative'].entries()) {
        const point = demand[i];
        $(id).textContent =
          point.m === 0
            ? '0 kN·m'
            : `${fmt(point.m, 3)} kN·m · x = ${fmt(point.x, 3)} m · ${point.id}`;
      }
      $('flexure-demand-status').textContent =
        seismic && !result.fheAllowed
          ? 'El proyecto queda fuera de los criterios de aplicabilidad de FHE evaluados en el modelo.'
          : '';
      renderCapacity();
    }

    function renderCapacity() {
      const status = $('flexure-status'),
        content = $('flexure-capacity'),
        drawing = $('flexure-drawing');
      content.hidden = true;
      drawing.setAttribute('hidden', '');
      if (!demand) {
        setSection(null);
        status.textContent = 'Demanda del tramo no disponible.';
        return;
      }
      if (fields.some((id) => $(id).value === '')) {
        setSection(null);
        status.textContent = 'Ingresa el recubrimiento, el estribo y el armado de ambas caras.';
        return;
      }
      const [cover, tie, topCount, topBar, bottomCount, bottomBar] = fields.map((id) =>
        Number($(id).value),
      );
      let verification;
      try {
        verification = EspectraBeamFlexure.verify(result.project, {
          cover,
          tie,
          top: { count: topCount, bar: topBar },
          bottom: { count: bottomCount, bar: bottomBar },
        });
      } catch (error) {
        setSection(null);
        status.textContent = error.message;
        return;
      }
      const { section, positive, negative } = verification;
      setSection(verification);
      const verify = (v, row, i) => {
        const issues = [];
        if (Math.abs(demand[i].m) > v.design) issues.push('capacidad a flexión');
        if (v.epsT < 0.004) issues.push('deformación mínima');
        if (v.as < v.asMin) issues.push('acero mínimo general');
        if (row.clear !== null && row.clear < row.clearMin) issues.push('separación libre');
        return issues.length
          ? `Insuficiente · ${issues.join(', ')}`
          : 'Satisface los controles mostrados';
      };
      const rows = [
        [
          'Acero a tracción · As / As mínimo (mm²)',
          ...[positive, negative].map((v) => `${fmt(v.as, 2)} / ${fmt(v.asMin, 2)}`),
        ],
        [
          'Separación libre / mínima (mm)',
          ...[section.bottom, section.top].map((row) =>
            row.clear === null ? 'Una barra' : `${fmt(row.clear, 2)} / ${fmt(row.clearMin, 2)}`,
          ),
        ],
        ['Peralte efectivo d (mm)', ...[positive, negative].map((v) => fmt(v.d, 2))],
        [
          'Eje neutro c y bloque a (mm)',
          ...[positive, negative].map((v) => `${fmt(v.c, 3)} / ${fmt(v.a, 3)}`),
        ],
        ['Deformación εt', ...[positive, negative].map((v) => fmt(v.epsT, 6))],
        ['Factor φ', ...[positive, negative].map((v) => fmt(v.phi, 4))],
        ['Resistencia nominal |Mn| (kN·m)', ...[positive, negative].map((v) => fmt(v.mn, 3))],
        [
          'Resistencia de diseño φ|Mn| (kN·m)',
          ...[positive, negative].map((v) => fmt(v.design, 3)),
        ],
        [
          'Demanda / capacidad',
          ...[positive, negative].map((v, i) => fmt(Math.abs(demand[i].m) / v.design, 3)),
        ],
        ['Controles', verify(positive, section.bottom, 0), verify(negative, section.top, 1)],
      ];
      $('flexure-table').tBodies[0].replaceChildren(
        ...rows.map(([label, ...values]) => {
          const row = document.createElement('tr');
          const heading = document.createElement('th');
          heading.scope = 'row';
          heading.textContent = label;
          row.append(heading);
          values.forEach((value) => {
            const cell = row.insertCell();
            cell.textContent = value;
          });
          return row;
        }),
      );
      beamSection(drawing, section);
      drawing.removeAttribute('hidden');
      status.textContent = '';
      content.hidden = false;
    }
    function setSection(verification) {
      shear.setSection(verification);
      faces.setSection(verification);
    }

    beam.addEventListener('change', renderDemand);
    regime.addEventListener('change', renderDemand);
    form.addEventListener('submit', (event) => event.preventDefault());
    form.addEventListener('input', renderCapacity);
    return {
      render(analysis) {
        result = analysis;
        const previous = beam.value || preferredBeam;
        beam.replaceChildren(
          ...analysis.geometry.beams.map(
            (edge) =>
              new Option(`${edge.a.label}–${edge.b.label} · ${fmt(edge.length, 2)} m`, edge.id),
          ),
        );
        if (analysis.geometry.beams.some((edge) => edge.id === previous)) beam.value = previous;
        preferredBeam = null;
        renderDemand();
      },
      clear() {
        form.reset();
        shear.clear();
        faces.clear();
      },
      selectFace(edge, node) {
        if (!result.geometry.beams.some((entry) => entry.id === edge)) return;
        beam.value = edge;
        faces.select(node);
        renderDemand();
      },
    };
  }
  globalThis.EspectraBeamFlexureView = Object.freeze({ mount });
})();
