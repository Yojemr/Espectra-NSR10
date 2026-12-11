(function () {
  'use strict';
  const $ = (id) => document.getElementById(id),
    P = globalThis.EspectraProject,
    V = globalThis.EspectraView,
    fmt = V.fmt;
  const topic = document.body.dataset.topic,
    loadsPage = topic === 'cargas',
    concretePage = topic === 'concreto',
    responsePage = topic === 'sismo';
  const renderModal = responsePage ? EspectraModalView.mount($('analisis-modal'), fmt) : null;
  const renderSpectralCases = loadsPage
    ? EspectraSpectralCasesView.mount($('combinaciones-espectrales'), fmt)
    : null;
  const movedSections = new Map([
    ['#cargas-proyecto', 'cargas.html'],
    ['#desglose-gravitacional', 'cargas.html'],
    ['#combinaciones-columna', 'cargas.html'],
    ['#fuerzas-sismicas', 'respuesta-sismica.html'],
  ]);
  function redirectMovedSection() {
    const page = concretePage && movedSections.get(location.hash);
    if (!page) return false;
    location.replace(page + location.search + location.hash);
    return true;
  }
  if (redirectMovedSection()) return;
  const review = globalThis.EspectraProjectReview,
    sessionKey = review.sessionKey;
  function sessionProject() {
    try {
      const saved = sessionStorage.getItem(sessionKey);
      if (!saved) return null;
      const p = P.validate(JSON.parse(saved));
      const g = P.geometry(p);
      return p.selectedFloor <= p.floors && g.nodes.some((n) => n.id === p.selectedColumn)
        ? p
        : null;
    } catch {
      return null;
    }
  }
  function saveSessionProject() {
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(project));
      return true;
    } catch {
      return false;
    }
  }
  const restored = sessionProject();
  let project = restored || P.santaMarta(),
    result = null,
    worker = null,
    request = 0,
    plan = false,
    page = 0;
  const linkedSite = new URLSearchParams(window.location.search);
  const linkedCity = NSR_CATALOG.records.find((city) => city.code === linkedSite.get('site'));
  const linkedSoil = linkedSite.get('soil');
  const linkedGroup = linkedSite.get('group');
  if (
    linkedCity &&
    ['A', 'B', 'C', 'D', 'E'].includes(linkedSoil) &&
    ['I', 'II', 'III', 'IV'].includes(linkedGroup)
  ) {
    if (!restored) project.name = 'Pórtico de referencia · ' + linkedCity.name;
    project.site = {
      code: linkedCity.code,
      aa: linkedCity.aa,
      av: linkedCity.av,
      soil: linkedSoil,
      group: linkedGroup,
    };
  }
  const controls = new Map();
  let jointEditAt = null;
  const jointDES = concretePage
    ? EspectraJointDESView.mount($('nudo-des'), (entry, remove) =>
        saveDesignRecord('jointDES', P.jointKey, entry, remove),
      )
    : null;
  const jointDMO = concretePage
    ? EspectraJointDMOView.mount($('nudo-dmo'), (entry, remove) =>
        saveDesignRecord('jointDMO', P.jointKey, entry, remove),
      )
    : null;
  const splice = concretePage
    ? EspectraBeamSpliceView.mount($('empalmes-vigas'), (entry, remove) =>
        saveDesignRecord('beamSplices', P.beamSpliceKey, entry, remove),
      )
    : null;
  const columnSplice = concretePage
    ? EspectraColumnSpliceView.mount($('empalmes-columnas'), (entry, remove) =>
        saveDesignRecord('columnSplices', P.columnSpliceKey, entry, remove),
      )
    : null;
  const anchorage = concretePage
    ? EspectraBeamAnchorageView.mount($('anclaje-vigas'), {
        save: (entry, remove) => saveDesignRecord('beamAnchorages', P.beamFaceKey, entry, remove),
        openFace: (beam, node) => beamFlexure.selectFace(beam, node),
        onFace: splice.setFace,
      })
    : null;
  const beamFlexure = concretePage
    ? EspectraBeamFlexureView.mount(
        $('flexion-vigas'),
        EspectraBeamShearView.mount($('cortante-vigas')),
        EspectraBeamFacesView.mount($('caras-viga'), {
          updateFace: updateBeamFace,
          openJoint: openBeamJoint,
        }),
      )
    : null;
  let viewerModule = null,
    buildingViewer = null,
    columnViewer = null,
    lastBuilding = '',
    lastColumn = '';
  function loadViewer() {
    if (!viewerModule) viewerModule = import('./structure-3d.js');
    return viewerModule;
  }
  async function building3D() {
    if (plan) {
      $('building-webgl').hidden = true;
      $('building-3d-tools').hidden = true;
      $('building-model').removeAttribute('hidden');
      $('building-3d-status').hidden = true;
      return;
    }
    try {
      const module = await loadViewer();
      if (plan) return;
      $('building-3d-status').hidden = false;
      $('building-webgl').hidden = false;
      if (!buildingViewer)
        buildingViewer = module.create($('building-webgl'), {
          kind: 'building',
          onStatus: (text) => ($('building-3d-status').textContent = text),
          onSelect: ({ column, floor }) => {
            $('column-select').value = column;
            $('floor-select').value = floor;
            calculate();
          },
        });
      const key = JSON.stringify([
        project.x,
        project.y,
        project.omitted,
        project.floors,
        project.storyHeight,
        project.section,
        project.beamB,
        project.beamH,
        project.slabEquivalent,
        project.selectedColumn,
        project.selectedFloor,
      ]);
      if (key !== lastBuilding) {
        buildingViewer.update(project, P.geometry(project));
        lastBuilding = key;
      }
      buildingViewer.configure({ slabs: $('building-slabs').checked });
      buildingViewer.render();
      $('building-model').setAttribute('hidden', '');
      $('building-3d-tools').hidden = false;
    } catch {
      $('building-webgl').hidden = true;
      $('building-model').removeAttribute('hidden');
      $('building-3d-status').hidden = false;
      $('building-3d-status').textContent =
        'El visor interactivo necesita WebGL 2. La vista SVG y el cálculo siguen disponibles.';
    }
  }
  async function column3D() {
    try {
      const module = await loadViewer();
      if (!columnViewer)
        columnViewer = module.create($('column-webgl'), {
          kind: 'column',
          onStatus: (text) => ($('column-3d-status').textContent = text),
        });
      if (!result) return;
      const regime = $('detail-regime').value,
        p = result.project,
        key = JSON.stringify([p.section, p.storyHeight, p.beamH, regime]);
      if (key !== lastColumn) {
        columnViewer.update(p, null, result.regimes[regime].detail, result.steel);
        lastColumn = key;
      }
      columnViewer.configure({
        concrete: $('column-concrete').value,
        bars: $('column-bars').checked,
        ties: $('column-ties').checked,
      });
    } catch {
      $('column-webgl').hidden = true;
      for (const e of document.querySelectorAll(
        '.column-3d-panel button,.column-3d-panel input,.column-3d-panel select',
      ))
        e.disabled = true;
      $('column-3d-status').textContent =
        'El visor interactivo necesita WebGL 2. Los esquemas SVG y las comprobaciones siguen disponibles.';
    }
  }
  const groups = [
    [
      'Proyecto y sitio',
      'Aa y Av: catálogo NSR-10. Perfil de suelo y grupo de uso: entradas del proyecto.',
      [
        ['name', 'Nombre del proyecto', 'text'],
        ['site.code', 'Municipio', 'city'],
        ['site.soil', 'Perfil de suelo', ['A', 'B', 'C', 'D', 'E']],
        ['site.group', 'Grupo de uso', ['I', 'II', 'III', 'IV']],
      ],
    ],
    [
      'Planta y elevación',
      'Coordenadas en metros, separadas por punto y coma, desde 0. Paneles omitidos: vano X:fila Y, contando desde 1; por ejemplo, 1:3. Se aplica una sección uniforme a todas las columnas.',
      [
        ['floors', 'Número de pisos'],
        ['storyHeight', 'Altura de piso (m)'],
        ['x', 'Ejes X (m)', 'coords'],
        ['y', 'Ejes Y (m)', 'coords'],
        ['omitted', 'Paneles omitidos', 'panels'],
      ],
    ],
    [
      'Cargas y vigas',
      'D superficial incluye losa y acabados. Vigas y columnas aportan peso propio adicional; el espesor equivalente evita duplicar concreto de losa en las vigas.',
      [
        ['dead', 'D superficial (kN/m²)'],
        ['live', 'L superficial (kN/m²)'],
        ['seismicLive', 'Fracción de L en W'],
        ['slabEquivalent', 'Losa equivalente (m)'],
        ['beamB', 'Ancho de viga (m)'],
        ['beamH', 'Altura de viga (m)'],
      ],
    ],
    [
      'Materiales y rigidez',
      'Concreto de peso normal y rigideces efectivas editables. La torsión de las barras utiliza el factor de su sección.',
      [
        ['fc', 'f′c (MPa)'],
        ['fy', 'fy longitudinal (MPa)'],
        ['fyt', 'fyt estribos (MPa)'],
        ['es', 'Es (MPa)'],
        ['gamma', 'Peso concreto (kN/m³)'],
        ['poisson', 'Poisson ν'],
        ['columnFactor', 'I efectiva / Ig columna'],
        ['beamFactor', 'I efectiva / Ig viga'],
      ],
    ],
    [
      'Sección y barras',
      'Dimensiones en mm. nx y ny cuentan barras por cara, incluidas las esquinas. Un cerco exterior y ganchos suplementarios: ramas X ≤ ny y ramas Y ≤ nx. Las barras de esquina se ajustan al radio de doblado.',
      [
        ['section.b', 'b, dirección X (mm)'],
        ['section.h', 'h, dirección Y (mm)'],
        ['section.cover', 'Recubrimiento al estribo (mm)'],
        ['section.bar', 'Barra longitudinal', 'bar'],
        ['section.nx', 'Barras por cara X'],
        ['section.ny', 'Barras por cara Y'],
        ['section.tie', 'Barra de estribo', 'tie'],
        ['section.legsX', 'Ramas paralelas X'],
        ['section.legsY', 'Ramas paralelas Y'],
        ['section.sEnd', 's extremos (mm)'],
        ['section.sMid', 's central (mm)'],
      ],
    ],
    [
      'Disipación e irregularidades',
      'Pórticos de concreto resistentes a momento: R0 DMO = 5, R0 DES = 7 y Ω0 = 3. R = φa φp φr R0. Los coeficientes de irregularidad y redundancia son entradas; no se certifican automáticamente.',
      [
        ['phiA', 'φa, irregularidad en altura'],
        ['phiP', 'φp, irregularidad en planta'],
        ['phiR', 'φr, redundancia'],
      ],
    ],
    [
      'Confirmaciones del proyecto',
      'Registro de las hipótesis adoptadas. El cálculo mantiene los apoyos y diafragmas indicados; las casillas no sustituyen verificaciones técnicas.',
      [
        ['assumptions.fixedBase', 'Bases empotradas justificadas', 'checkbox'],
        ['assumptions.rigidDiaphragm', 'Diafragma rígido justificado', 'checkbox'],
        ['assumptions.tributary45', 'Transferencia a 45° aplicable', 'checkbox'],
        ['assumptions.siteConfirmed', 'Suelo y grupo de uso confirmados', 'checkbox'],
      ],
    ],
  ];
  const get = (p, path) => path.split('.').reduce((v, k) => v[k], p);
  function set(p, path, value) {
    const keys = path.split('.'),
      key = keys.pop();
    keys.reduce((v, k) => v[k], p)[key] = value;
  }
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function field(path, label, type = 'number', parent) {
    const wrap = el('label'),
      id = 'input-' + path.replaceAll('.', '-');
    wrap.htmlFor = id;
    const input = el(
      Array.isArray(type) || ['city', 'bar', 'tie'].includes(type) ? 'select' : 'input',
    );
    input.id = id;
    if (input.tagName === 'SELECT') {
      const entries =
        type === 'city'
          ? NSR_CATALOG.records.map((v) => [v.code, `${v.name} · ${v.department}`])
          : type === 'bar' || type === 'tie'
            ? Object.keys(P.BARS)
                .filter((v) => type === 'bar' || +v <= 8)
                .map((v) => [v, `No. ${v} · ${P.BARS[v][0]} mm`])
            : type.map((v) => [v, v]);
      for (const [value, name] of entries) {
        const o = el('option', name);
        o.value = value;
        input.append(o);
      }
    } else {
      input.type = ['text', 'checkbox'].includes(type)
        ? type
        : type === 'number'
          ? 'number'
          : 'text';
      if (input.type === 'number') {
        input.step = 'any';
        input.inputMode = 'decimal';
      }
      if (input.type === 'text') input.maxLength = path === 'joints.source' ? 200 : 100;
    }
    if (type === 'checkbox') {
      wrap.className = 'checkbox-field wide-field';
      wrap.append(input, el('span', label));
    } else {
      wrap.append(el('span', label), input);
      if (['text', 'city', 'coords', 'panels'].includes(type)) wrap.className = 'wide-field';
    }
    input.dataset.kind = Array.isArray(type)
      ? 'text'
      : type === 'checkbox'
        ? 'checkbox'
        : type === 'text'
          ? 'text'
          : type === 'city'
            ? 'city'
            : type === 'coords'
              ? 'coords'
              : type === 'panels'
                ? 'panels'
                : 'number';
    controls.set(path, input);
    parent.append(wrap);
    return input;
  }
  for (const [i, [title, help, fields]] of groups.entries()) {
    const loadsGroup = title === 'Cargas y vigas';
    if (loadsPage !== loadsGroup || (responsePage && title !== 'Proyecto y sitio')) continue;
    const details = el('details');
    details.open = loadsGroup || i < 2;
    details.append(el('summary', title), el('p', help, 'building-help'));
    if (loadsGroup) {
      for (const [hash, label] of [
        ['#desglose-gravitacional', 'Ver desglose por piso'],
        ['#cargas-vigas', 'Ver áreas aferentes y cargas de vigas'],
        ['#cargas-muertas', 'Componer carga muerta superficial'],
        ['#cargas-vivas', 'Consultar mínimo por ocupación'],
      ]) {
        const link = el('a', label, 'gravity-link');
        link.href = hash;
        details.append(link);
      }
    }
    if (title === 'Materiales y rigidez')
      details.append(el('p', 'Ec = 4700√f′c (MPa)', 'result-formula'));
    if (title === 'Disipación e irregularidades')
      details.append(el('p', 'R = φa · φp · φr · R₀', 'result-formula'));
    const grid = el('div', undefined, 'building-field-grid');
    for (const args of fields) field(...[args[0], args[1], args[2] || 'number', grid]);
    details.append(grid);
    $('building-form').append(details);
  }
  // Joint values share the same validated project schema as the main form.
  if (concretePage)
    for (const axis of ['x', 'y']) {
      const fs = el('fieldset');
      fs.append(el('legend', `Dirección ${axis.toUpperCase()} · Mnb (kN·m)`));
      const grid = el('div', undefined, 'building-field-grid');
      for (const [key, name] of [
        ['leftPositive', 'Izquierda +'],
        ['leftNegative', 'Izquierda −'],
        ['rightPositive', 'Derecha +'],
        ['rightNegative', 'Derecha −'],
      ])
        field(`joints.${axis}.${key}`, name, 'number', grid);
      fs.append(grid);
      $('joint-inputs').append(fs);
    }
  if (concretePage)
    field(
      'joints.source',
      'Fuente de las capacidades nominales de viga',
      'text',
      $('joint-inputs'),
    );
  const refreshLiveReference = loadsPage ? liveLoadReference(controls.get('live')) : null;
  const resetDeadLoads = loadsPage
    ? EspectraDeadLoads.mount($('cargas-muertas'), {
        format: fmt,
        limit: P.DEAD_LOAD_MAX,
        adopt: (total) => {
          const input = controls.get('dead');
          showPreciseInput(input, total);
          dirty();
          input.focus();
        },
      })
    : null;
  function liveLoadReference(input) {
    const select = $('live-occupancy'),
      apply = $('live-apply'),
      comparison = $('live-comparison'),
      minimums = [];
    for (const [category, entries] of NSR_LIVE_LOADS) {
      const group = el('optgroup');
      group.label = category;
      for (const [use, minimum] of entries) {
        const option = el('option', use);
        option.value = minimums.length;
        minimums.push(minimum);
        group.append(option);
      }
      select.append(group);
    }
    function update() {
      const minimum = minimums[select.value],
        entered = input.valueAsNumber,
        hasChoice = minimum !== undefined,
        hasInput = Number.isFinite(entered);
      $('live-minimum').textContent = hasChoice ? `${fmt(minimum, 1)} kN/m²` : '—';
      $('live-entered').textContent = hasInput ? `${input.value.replace('.', ',')} kN/m²` : '—';
      apply.disabled = !hasChoice || entered === minimum;
      comparison.dataset.below = String(hasChoice && hasInput && entered < minimum);
      comparison.textContent =
        hasChoice && hasInput
          ? entered < minimum
            ? 'La L ingresada está por debajo del mínimo de este uso.'
            : entered === minimum
              ? 'La L ingresada coincide con el mínimo de este uso.'
              : 'La L ingresada supera el mínimo de este uso.'
          : '';
    }
    select.addEventListener('change', update);
    input.addEventListener('input', update);
    apply.addEventListener('click', () => {
      input.value = String(minimums[select.value]);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    });
    return update;
  }
  function showPreciseInput(input, value) {
    input.value = String(Number(value.toFixed(6)));
    input.dataset.preciseValue = String(value);
    input.title = `Valor completo: ${value.toString().replace('.', ',')}`;
  }
  function put(p) {
    jointEditAt = null;
    beamFlexure?.clear();
    jointDES?.clear();
    jointDMO?.clear();
    anchorage?.clear();
    for (const [path, input] of controls) {
      const value = get(p, path),
        kind = input.dataset.kind;
      if (kind === 'checkbox') input.checked = value;
      else if (loadsPage && (path === 'dead' || path === 'slabEquivalent'))
        showPreciseInput(input, value);
      else
        input.value =
          kind === 'coords'
            ? value.join('; ')
            : kind === 'panels'
              ? value.map((v) => `${v[0] + 1}:${v[1] + 1}`).join('; ')
              : value === null
                ? ''
                : value;
    }
    project = structuredClone(p);
    refreshLiveReference?.();
    resetDeadLoads?.();
    if (!responsePage) selectors(p);
    drawModel();
  }
  function read() {
    const p = structuredClone(project);
    for (const [path, input] of controls) {
      if (path.startsWith('joints.') && !jointEditAt) continue;
      const text = input.value.trim(),
        kind = input.dataset.kind;
      let value;
      if (kind === 'checkbox') value = input.checked;
      else if (['text', 'city'].includes(kind)) value = text;
      else if (kind === 'coords') value = text.split(';').map((v) => (v.trim() ? Number(v) : NaN));
      else if (kind === 'panels')
        value = text
          ? text.split(';').map((v) => {
              const parts = v.trim().split(':');
              if (parts.length !== 2 || parts.some((a) => !a.trim()))
                throw new Error('Paneles omitidos: usa pares como 1:3 separados por punto y coma.');
              return parts.map((a) => Number(a) - 1);
            })
          : [];
      else
        value = !text
          ? path.startsWith('joints.')
            ? null
            : NaN
          : Number(input.dataset.preciseValue ?? text);
      set(p, path, value);
    }
    if (jointEditAt) p.joints.at = jointEditAt;
    const city = NSR_CATALOG.records.find((v) => v.code === p.site.code);
    if (!city) throw new Error('Selecciona un municipio del catálogo.');
    p.site.aa = city.aa;
    p.site.av = city.av;
    if (!responsePage) {
      p.selectedColumn = Number($('column-select').value);
      p.selectedFloor = Number($('floor-select').value);
    }
    const valid = P.validate(p),
      g = P.geometry(valid);
    if (!g.nodes.some((v) => v.id === valid.selectedColumn))
      throw new Error(
        'La columna elegida ya no existe. Selecciona otra columna antes de calcular.',
      );
    return valid;
  }
  function selectors(p) {
    const g = P.geometry(p);
    $('column-select').replaceChildren(
      ...g.nodes.map((n) => {
        const o = el('option', `${n.label} · columna ${n.id}`);
        o.value = n.id;
        return o;
      }),
    );
    $('floor-select').replaceChildren(
      ...Array.from({ length: p.floors }, (_, i) => {
        const o = el('option', `Piso ${i + 1}`);
        o.value = i + 1;
        return o;
      }),
    );
    $('column-select').value = p.selectedColumn;
    $('floor-select').value = p.selectedFloor;
  }
  function status(text, stale = false) {
    $('building-status').textContent = text;
    $('building-status').dataset.stale = String(stale);
  }
  function dirty() {
    request++;
    if (worker) {
      worker.terminate();
      worker = null;
    }
    $('calculate').disabled = false;
    $('calculated-results').classList.add('stale-results');
    if (loadsPage) $('export-cases').disabled = true;
    status(
      `Hay cambios sin calcular. Los resultados corresponden al último cálculo. Pulsa ${$('calculate').textContent} para actualizarlos.`,
      true,
    );
  }
  let loadPickerGeometry = '';
  function drawLoadPicker(p, geometry) {
    const plan = $('load-plan'),
      elevation = $('load-elevation');
    const key = JSON.stringify([p.x, p.y, p.omitted, p.floors]);
    if (key !== loadPickerGeometry) {
      loadPickerGeometry = key;
      V.columnPicker(plan, p, geometry);
      elevation.replaceChildren(
        ...Array.from({ length: p.floors }, (_, index) => {
          const floor = p.floors - index;
          const button = el('button', undefined, 'load-storey');
          const frame = el('span', undefined, 'load-storey-frame');
          button.type = 'button';
          button.dataset.floor = String(floor);
          frame.setAttribute('aria-hidden', 'true');
          button.append(frame, el('span', `Piso ${floor}`));
          return button;
        }),
      );
    }
    for (const button of plan.querySelectorAll('[data-column]'))
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.column) === p.selectedColumn),
      );
    for (const button of elevation.children)
      button.setAttribute('aria-pressed', String(Number(button.dataset.floor) === p.selectedFloor));
    const selected = elevation.querySelector('[aria-pressed="true"]');
    $('load-elevation-hint').hidden = elevation.scrollHeight <= elevation.clientHeight;
    if (selected.offsetTop < elevation.scrollTop) elevation.scrollTop = selected.offsetTop;
    else if (
      selected.offsetTop + selected.offsetHeight >
      elevation.scrollTop + elevation.clientHeight
    )
      elevation.scrollTop = selected.offsetTop + selected.offsetHeight - elevation.clientHeight;
    const column = geometry.nodes.find((node) => node.id === p.selectedColumn);
    $('load-selection').textContent = `Columna ${column.label} · Piso ${p.selectedFloor}`;
  }
  function drawModel() {
    const g = P.geometry(project);
    if (concretePage) {
      V.model($('building-model'), project, g, plan);
      building3D();
    }
    const city = NSR_CATALOG.records.find((v) => v.code === project.site.code);
    if (loadsPage) {
      $('load-project-name').textContent = project.name;
      drawLoadPicker(project, g);
    }
    $('model-caption').textContent =
      `${city.name} · Aa ${fmt(project.site.aa, 2)} · Av ${fmt(project.site.av, 2)} · ${g.nodes.length} columnas/piso · ${g.beams.length} vigas/piso · ${fmt(g.area, 2)} m²/piso`;
    const site = new URLSearchParams({
      site: project.site.code,
      soil: project.site.soil,
      group: project.site.group,
    });
    $('site-spectrum').href = 'espectros.html?' + site;
  }
  function error(e) {
    $('building-error').hidden = false;
    $('building-error').textContent = e.message || String(e);
    status('No se pudo completar el cálculo. Revisa los datos.', true);
    $('calculate').disabled = false;
  }
  function updateBeamFace(record, remove) {
    if (!result || $('calculated-results').classList.contains('stale-results'))
      throw new Error('Actualiza el cálculo del edificio para editar esta cara.');
    const key = P.beamFaceKey(record);
    const faces = project.beamFaces.filter((entry) => P.beamFaceKey(entry) !== key);
    const next = P.validate({ ...project, beamFaces: remove ? faces : [...faces, record] });
    project.beamFaces = next.beamFaces;
    if (location.hash === '#caras-viga') pendingResultAnchor = location.hash;
    calculate();
  }
  function saveDesignRecord(kind, keyFor, record, remove) {
    if (!result || $('calculated-results').classList.contains('stale-results'))
      throw new Error('Actualiza el cálculo del edificio para guardar la comprobación.');
    const key = keyFor(record);
    const entries = project[kind].filter((entry) => keyFor(entry) !== key);
    const next = P.validate({ ...project, [kind]: remove ? entries : [...entries, record] });
    project[kind] = next[kind];
    result.project[kind] = next[kind];
    return saveSessionProject();
  }
  function openBeamJoint(key) {
    const node = result?.geometry.nodes.find((entry) => entry.key === key);
    const select = $('column-select');
    if (!node || Number(select.value) === node.id) return;
    select.value = String(node.id);
    pendingResultAnchor = '#nudo';
    calculate();
  }
  function calculate() {
    $('building-error').hidden = true;
    let p;
    try {
      const floor = $('floor-select'),
        previousFloor = floor?.value;
      if (concretePage && Number(controls.get('floors').value) < Number(previousFloor))
        floor.value = '1';
      try {
        p = read();
      } catch (e) {
        if (floor) floor.value = previousFloor;
        throw e;
      }
      project = p;
      jointEditAt = null;
      if (!responsePage) selectors(p);
      drawModel();
    } catch (e) {
      if (loadsPage) {
        $('column-select').value = project.selectedColumn;
        $('floor-select').value = project.selectedFloor;
      }
      error(e);
      return;
    }
    const id = ++request;
    if (worker) worker.terminate();
    $('calculate').disabled = true;
    if (loadsPage) $('export-cases').disabled = true;
    $('calculated-results').hidden = true;
    status(
      loadsPage
        ? 'Calculando cargas y combinaciones…'
        : responsePage
          ? 'Calculando fuerzas y derivas…'
          : 'Calculando el pórtico y la resistencia de la sección…',
    );
    try {
      worker = new Worker(review.workerUrl);
      worker.onmessage = (event) => {
        if (event.data.id !== request) return;
        worker.terminate();
        worker = null;
        $('calculate').disabled = false;
        if (event.data.error) {
          error(new Error(event.data.error));
          return;
        }
        result = event.data.result;
        page = 0;
        render();
        const shared = saveSessionProject();
        if (pendingResultAnchor && location.hash === pendingResultAnchor) moveToSection();
        pendingResultAnchor = '';
        status(
          `Cálculo actualizado · ${responsePage ? `${p.floors} niveles · direcciones X e Y` : `${result.regimes.DMO.cases.length * 2} filas DMO/DES`} · equilibrio gravitacional verificado.${shared ? '' : ' Guarda el proyecto en JSON para abrirlo en otra página.'}`,
        );
      };
      worker.onerror = () => {
        if (id !== request) return;
        worker.terminate();
        worker = null;
        error(
          new Error(
            'No se pudo iniciar el cálculo local. Abre la página desde GitHub Pages o un servidor HTTP local; los navegadores pueden bloquear Workers al abrir archivos directamente.',
          ),
        );
      };
      worker.postMessage({
        id,
        project: p,
        includeBeamEnds: loadsPage || concretePage,
        includeSecondOrder: true,
        includeModal: true,
      });
    } catch (e) {
      error(e);
    }
  }
  function badge(text, kind) {
    return el('span', text, `check-badge ${kind || ''}`);
  }
  function facts() {
    const maxDrift =
        Math.max(
          ...Object.values(result.storeys)
            .flat()
            .map((v) => v.drift),
        ) * 100,
      maxQ = Math.max(
        ...Object.values(result.storeys)
          .flat()
          .map((v) => v.q),
      );
    factCards([
      [
        'Peso sísmico W',
        fmt(result.weight, 1) + ' kN',
        'No incluye la mitad inferior de columnas de base',
      ],
      [
        'Área por nivel',
        fmt(result.geometry.area, 2) + ' m²',
        `${project.floors} niveles · H ${fmt(project.floors * project.storyHeight, 1)} m`,
      ],
      [
        'Deriva elástica máxima',
        fmt(maxDrift, 2) + ' %',
        'Demanda de primer orden; no se reduce con R',
      ],
      [
        'Q máximo',
        fmt(maxQ, 3),
        maxQ > 0.3
          ? 'Supera 0,30 · revisión adicional'
          : maxQ > 0.1
            ? 'Requiere considerar P–Δ'
            : 'Índice de estabilidad global con D + L',
      ],
      [
        'T adoptado X / Y',
        fmt(result.used.x, 3) + ' / ' + fmt(result.used.y, 3) + ' s',
        'Estimación Rayleigh limitada por Cu·Ta',
      ],
      ['Ax estimado máximo', fmt(result.maxAx, 2), 'El análisis mostrado usa Ax = 1'],
    ]);
  }
  function factCards(data) {
    $('building-facts').replaceChildren(
      ...data.map(([label, value, help]) => {
        const d = el('div', undefined, 'building-fact');
        d.append(el('span', label), el('strong', value), el('span', help));
        return d;
      }),
    );
  }
  function gravity() {
    const {
      surfaceDead,
      beamDead,
      floorLive,
      liveForSeismicWeight,
      baseColumnWeight,
      totalDead,
      totalLive,
      levels,
    } = result.gravity;
    const totals = [
      ['Carga muerta D total', totalDead],
      ['Carga viva L uniforme total', totalLive],
      ['Peso sísmico W', result.weight],
    ];
    $('gravity-totals').replaceChildren(
      ...totals.map(([label, value]) => {
        const box = el('div');
        box.append(el('dt', label), el('dd', fmt(value, 2) + ' kN'));
        return box;
      }),
    );
    $('gravity-formula').textContent =
      `W = D − columnas en la base + αL · α = ${fmt(project.seismicLive, 3)} · columnas en la base = ${fmt(baseColumnWeight, 2)} kN`;
    $('gravity-table').tBodies[0].replaceChildren(
      ...levels.map(({ floor, columnWeight, seismicWeight }) => {
        const row = el('tr');
        const heading = el('th', String(floor));
        heading.scope = 'row';
        row.append(heading);
        for (const value of [
          surfaceDead,
          beamDead,
          columnWeight,
          floorLive,
          liveForSeismicWeight,
          seismicWeight,
        ])
          row.append(el('td', fmt(value, 2)));
        return row;
      }),
    );
  }
  function cards() {
    $('regime-cards').replaceChildren(
      ...['DMO', 'DES'].map((name) => {
        const r = result.regimes[name],
          c = r.governing,
          d = c.d,
          card = el('article', undefined, 'regime-card');
        card.append(el('h3', name), badge(`R = ${fmt(r.r, 3)}`));
        const dl = el('dl');
        for (const [key, value] of [
          ['Pu', fmt(d[0]) + ' kN'],
          ['Mx', fmt(d[1]) + ' kN·m'],
          ['My', fmt(d[2]) + ' kN·m'],
          ['Pu / φPn máx.', fmt(c.axial, 3)],
          ['Demanda biaxial / cap.', fmt(c.ratio, 3)],
          ['Ve X / Y', r.ve.map((v) => (v === null ? 'Pendiente' : fmt(v))).join(' / ') + ' kN'],
          ['φVs X / Y', r.shearResistance.map((v) => fmt(v)).join(' / ') + ' kN'],
        ])
          dl.append(el('dt', key), el('dd', value));
        card.append(
          dl,
          badge(
            c.ratio <= 1 && c.axial <= 1
              ? 'Sección: comprobación satisfecha'
              : 'Sección: insuficiente',
            '' + (c.ratio <= 1 && c.axial <= 1 ? '' : 'fail'),
          ),
        );
        card.append(
          el(
            'p',
            `${c.family} · ${c.patternName} · extremo ${c.end.toLowerCase()} · ${c.id}`,
            'building-caption',
          ),
        );
        card.append(
          el(
            'p',
            r.ve.some((v) => v === null)
              ? 'Cortante por capacidad pendiente: existen axiales fuera del intervalo resistente.'
              : r.ve.every((v, i) => v <= r.shearResistance[i])
                ? 'Cortante: resistencia conservadora satisfecha.'
                : 'Cortante: resistencia insuficiente.',
            'building-caption',
          ),
        );
        return card;
      }),
    );
  }
  function checkDescription({ label, value }) {
    if (label.startsWith('Cuantía')) return 'ρ = ' + fmt(value * 100, 2) + ' %';
    if (label.includes('Separación en') || label === 'Separación central')
      return 's máx. = ' + fmt(value, 1) + ' mm';
    if (label === 'Proporción de la sección') return 'Relación mínima = ' + fmt(value, 2);
    if (label === 'Diámetro mínimo de estribo') return 'Diámetro mín. = ' + fmt(value, 1) + ' mm';
    return 'Valor = ' + fmt(value, 2) + ' mm';
  }
  function accidental(c, axis) {
    if (!c.sx && !c.sy) return 0;
    return c[axis] ? 0.05 : -0.05;
  }
  function detail() {
    const name = $('detail-regime').value,
      r = result.regimes[name];
    V.section($('column-section'), project, result.steel);
    V.elevation($('column-elevation'), project, r.detail);
    column3D();
    $('section-caption').textContent =
      `As = ${fmt(r.detail.As, 0)} mm² · ρ = ${fmt(r.detail.rho * 100, 2)} % · sección común a todas las columnas.`;
    $('ties-caption').textContent =
      `${name} · lo ≥ ${fmt(r.detail.lo, 0)} mm · ${r.detail.ties.length} niveles de estribos en el tramo libre. Ramas de amarre adicionales según sección.`;
    const body = $('detail-checks').tBodies[0];
    body.replaceChildren();
    const a = result.regimes.DMO.detail.checks,
      b = result.regimes.DES.detail.checks;
    for (const label of new Set([...a, ...b].map((v) => v.label))) {
      const checks = [a.find((v) => v.label === label), b.find((v) => v.label === label)],
        tr = el('tr');
      tr.append(el('td', label));
      for (const c of checks) {
        const td = el('td');
        if (c) {
          td.append(badge(c.pass ? 'Satisface' : 'No satisface', c.pass ? '' : 'fail'));
          td.append(el('small', checkDescription(c)));
        } else td.textContent = 'No aplica';
        tr.append(td);
      }
      tr.append(
        el(
          'td',
          checks
            .filter(Boolean)
            .map((v) => v.ref)
            .join(' / '),
        ),
      );
      body.append(tr);
    }
  }
  function interaction(reset = false) {
    const name = $('interaction-regime').value,
      rows = result.regimes[name].cases,
      selector = $('interaction-case');
    if (reset || selector.dataset.regime !== name) {
      selector.replaceChildren(
        ...rows.map((c, i) => {
          const option = el(
            'option',
            `${i === 0 ? 'Gobernante · ' : ''}${c.id} · ${c.end} · ${c.patternName}`,
          );
          option.value = i;
          return option;
        }),
      );
      selector.dataset.regime = name;
      selector.value = '0';
      $('interaction-cut-mode').value = 'case';
    }
    const caseIndex = Number(selector.value),
      selected = rows[caseIndex],
      d = selected.d;
    const manual = $('interaction-cut-mode').value === 'manual';
    $('interaction-axial').disabled = !manual;
    if (!manual) $('interaction-axial').value = String(d[0]);
    const axial =
      $('interaction-axial').value.trim() === '' ? NaN : Number($('interaction-axial').value);
    const view = V.interaction(
      $('interaction-pm'),
      $('interaction-pmy'),
      $('interaction-mm'),
      result,
      name,
      { caseIndex, window: $('interaction-window').value, axial },
    );
    for (const [i, id] of ['interaction-pm-caption', 'interaction-pmy-caption'].entries()) {
      const v = view.pmResults[i];
      $(id).textContent =
        `${name} · ${v.total - v.outside} de ${v.total} proyecciones visibles${v.outside ? ` · ${v.outside} fuera de esta ventana` : ''}. ${v.selectedVisible ? 'Diamante: combinación destacada.' : 'Combinación destacada fuera de esta ventana.'}`;
    }
    const column = result.geometry.nodes.find((n) => n.id === project.selectedColumn);
    $('interaction-summary').replaceChildren(
      ...[
        ['Compresión nominal P₀', fmt(result.sectionSurface.po, 0) + ' kN'],
        ['Límite de diseño · 0,75 φP₀', fmt(result.interaction.pmax, 0) + ' kN'],
        [
          `Columna ${column.label} · piso ${project.selectedFloor} · Pu destacado`,
          fmt(d[0], 0) + ' kN',
        ],
      ].map(([label, value]) => {
        const box = el('div');
        box.append(el('span', label), el('strong', value));
        return box;
      }),
    );
    $('interaction-axial-range').textContent =
      `Intervalo resistente: ${fmt(result.interaction.pmin, 0)} a ${fmt(result.interaction.pmax, 0)} kN. X e Y usan la misma escala en el corte.`;
    $('interaction-caption').textContent = !Number.isFinite(axial)
      ? 'Axial sin valor numérico.'
      : `${name} · Pu del corte = ${fmt(axial)} kN. ${!view.available ? 'Sin corte resistente a este axial.' : view.sameAxial ? 'Punto: Mux y Muy concurrentes de la combinación destacada.' : 'Corte de exploración; sin demanda de otro axial.'}`;
    $('interaction-demand').replaceChildren(
      ...[
        ['Pu destacado', fmt(d[0]) + ' kN'],
        ['Mux', fmt(d[1]) + ' kN·m'],
        ['Muy', fmt(d[2]) + ' kN·m'],
      ].map(([label, value]) => {
        const box = el('div');
        box.append(el('dt', label), el('dd', value));
        return box;
      }),
    );
    const states = result.interaction.diagrams;
    const ratio = d[0] >= 0 ? d[0] / result.interaction.pmax : d[0] / result.interaction.pmin;
    $('interaction-axial-check').textContent =
      ratio > 1
        ? `La demanda axial destacada equivale a ${fmt(ratio, 2)} veces el límite de ${d[0] >= 0 ? 'compresión' : 'tracción'}. El axial por sí solo supera la resistencia de la sección.`
        : 'El axial destacado está dentro del intervalo resistente. Los momentos concurrentes se evalúan en el corte biaxial.';
    $('interaction-states').tBodies[0].replaceChildren(
      ...['x', 'y'].flatMap((axis) =>
        states[axis].states.map((v) => {
          const row = el('tr');
          [axis.toUpperCase(), v.label, fmt(v.p, 0), fmt(v.m, 1), fmt(v.phi, 2)].forEach((value) =>
            row.append(el('td', value)),
          );
          return row;
        }),
      ),
    );
  }
  function joints() {
    const { selectedFloor, selectedColumn, joints: manual } = result.project;
    const node = result.geometry.nodes.find((entry) => entry.id === selectedColumn);
    const at = manual.at;
    const same = at?.node === node.key && at.floor === selectedFloor;
    for (const [path, input] of controls)
      if (path.startsWith('joints.')) input.value = same ? (get(result.project, path) ?? '') : '';
    $('joint-identity').textContent = `Nudo ${node.label} · Piso ${selectedFloor}`;
    $('joint-manual-status').textContent =
      at && !same
        ? 'El juego manual guardado corresponde a otro nudo. Registrar datos aquí sustituye ese juego.'
        : 'Los valores manuales se aplican a las caras sin armado calculado en este nudo.';
    const faceRows = Object.entries(result.faceMoments).flatMap(([axis, faces]) =>
      faces.map((face) => {
        const tr = el('tr');
        const link = el('a', face.label);
        link.href = '#caras-viga';
        link.addEventListener('click', () => beamFlexure.selectFace(face.beam, node.key));
        const beam = el('th');
        beam.scope = 'row';
        beam.append(link);
        const method = {
          calculated: 'Armado guardado',
          manual: 'Ingreso manual',
          pending: 'Sin datos',
          invalid: 'Sección inválida',
        }[face.method];
        tr.append(
          beam,
          el('td', axis.toUpperCase()),
          el('td', face.positive === null ? '—' : fmt(face.positive, 3)),
          el('td', face.negative === null ? '—' : fmt(face.negative, 3)),
          el('td', [method, face.source, face.error].filter(Boolean).join(' · ')),
        );
        return tr;
      }),
    );
    $('joint-face-table').tBodies[0].replaceChildren(...faceRows);
    const table = el('table', undefined, 'shear-table joint-summary'),
      caption = el('caption', 'Verificación por eje y disipación'),
      head = el('thead'),
      row = el('tr');
    ['Disipación / eje', 'ΣMnc (kN·m)', 'ΣMnb (kN·m)', 'Relación', 'Estado'].forEach((v) => {
      const label = el('th', v);
      label.scope = 'col';
      row.append(label);
    });
    head.append(row);
    table.append(caption, head);
    const body = el('tbody');
    for (const name of ['DMO', 'DES'])
      for (const axis of ['x', 'y']) {
        const j = result.regimes[name].joint[axis],
          tr = el('tr');
        const label = el('th', `${name} · ${axis.toUpperCase()}`);
        label.scope = 'row';
        tr.append(label);
        for (const v of [
          j.columnSum === null ? 'Pendiente' : fmt(j.columnSum),
          j.beamSum === null ? 'Pendiente' : fmt(j.beamSum),
          j.ratio === null ? '—' : fmt(j.ratio, 3),
        ])
          tr.append(el('td', v));
        const td = el('td');
        td.append(
          badge(
            j.ratio === null ? 'Pendiente' : j.ratio >= 1 ? 'Satisface' : 'No satisface',
            j.ratio === null ? 'pending' : j.ratio >= 1 ? '' : 'fail',
          ),
        );
        tr.append(td);
        body.append(tr);
      }
    table.append(body);
    const wrap = el('div', undefined, 'table-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Verificación columna fuerte viga débil');
    wrap.append(table);
    $('joint-results').replaceChildren(wrap);
  }
  function stabilityResults(levels) {
    const choice = $('stability-case').value;
    const scale = Math.max(
      0.3,
      ...Object.values(result.storeys)
        .flat()
        .map((level) => level.q),
    );
    const rows = levels.map((level) => {
      const index =
        choice === 'max' ? Number(level.stability[1].q > level.stability[0].q) : Number(choice);
      return { level, index, ...level.stability[index] };
    });
    const worst = rows.reduce((a, b) => (b.q > a.q ? b : a));
    const zone = (item) => (item.factor === null ? 'review' : item.factor > 1 ? 'amplify' : 'low');
    const labels = {
      review: 'Revisión adicional',
      amplify: 'Considerar P–Δ',
      low: 'Sin amplificación por Q',
    };
    const section = $('estabilidad');
    section.style.setProperty('--q-trigger', `${(100 * 0.1) / scale}%`);
    section.style.setProperty('--q-limit', `${(100 * 0.3) / scale}%`);
    $('stability-summary').textContent =
      `Q máximo = ${fmt(worst.q, 4)} · piso ${worst.level.floor} · altura de entrepiso ${fmt(result.project.storyHeight, 2)} m. ` +
      labels[zone(worst)] +
      '.';
    $('stability-fhe').hidden = result.fheAllowed;
    $('stability-profile').replaceChildren(
      ...rows.map((item) => {
        const row = el('li');
        const track = el('span', undefined, 'response-track stability-track');
        const bar = el('span');
        track.setAttribute('aria-hidden', 'true');
        track.dataset.zone = zone(item);
        bar.style.inlineSize = `${(100 * item.q) / scale}%`;
        track.append(bar);
        row.append(el('span', `Piso ${item.level.floor}`), track, el('strong', fmt(item.q, 4)));
        return row;
      }),
    );
    $('stability-results').tBodies[0].replaceChildren(
      ...rows.map((item) => {
        const tr = el('tr');
        const floor = el('th', item.level.floor);
        floor.scope = 'row';
        tr.append(floor);
        const available = item.factor !== null && result.fheAllowed;
        for (const value of [
          item.index ? '+5 %' : '−5 %',
          fmt(item.level.vertical, 2),
          fmt(item.level.shear, 2),
          fmt(item.cmDrift * 1000, 2),
          fmt(item.cmDisplacement * 1000, 2),
          fmt(item.q, 4),
          available ? fmt(item.factor, 4) : '—',
          available ? fmt(item.additional * 1000, 2) : '—',
        ])
          tr.append(el('td', value));
        const state = el('td', result.fheAllowed ? labels[zone(item)] : 'FHE referencial');
        state.dataset.zone = zone(item);
        tr.append(state);
        return tr;
      }),
    );
  }
  function secondOrderResults() {
    const analysis = result.secondOrder,
      summary = $('second-order-summary'),
      output = $('second-order-output'),
      axis = $('second-order-axis').value,
      sign = Number($('second-order-case').value);
    output.hidden = analysis.status !== 'solved';
    $('second-order-fhe').hidden = result.fheAllowed;
    $('second-order-q').hidden =
      !result.fheAllowed || !result.storeys[axis].some(({ stability }) => stability[sign].q > 0.3);
    if (analysis.status === 'nonPositive') {
      summary.textContent = 'La matriz tangente pierde rigidez positiva con D + L.';
      return;
    }
    if (analysis.status === 'equilibrium') {
      summary.textContent = 'El cálculo no alcanzó la tolerancia de equilibrio numérico.';
      return;
    }
    const height = result.project.storyHeight;
    const rows = analysis[axis]
      .map((after, i) => ({
        floor: i + 1,
        before: result.storeys[axis][i].stability[sign],
        after: after[sign],
      }))
      .reverse();
    const roof = rows[0],
      maxDrift = rows.reduce((a, b) => (b.after.cmDrift > a.after.cmDrift ? b : a));
    summary.textContent =
      `Cubierta: ${fmt(1000 * roof.before.cmDisplacement, 2)} → ${fmt(1000 * roof.after.cmDisplacement, 2)} mm. ` +
      `Deriva máxima del centro de masa en segundo orden: ${fmt((100 * maxDrift.after.cmDrift) / height, 3)} % · piso ${maxDrift.floor}.`;
    const scale = Math.max(
      Number.EPSILON,
      ...['x', 'y'].flatMap((dir) =>
        result.storeys[dir].flatMap((level, i) =>
          level.stability.flatMap((entry, j) => [
            entry.cmDisplacement,
            analysis[dir][i][j].cmDisplacement,
          ]),
        ),
      ),
    );
    $('second-order-profile').replaceChildren(
      ...rows.map(({ floor, before, after }) => {
        const row = el('li'),
          track = el('span', undefined, 'second-order-tracks'),
          firstBar = el('span', undefined, 'second-order-first'),
          secondBar = el('span', undefined, 'second-order-second');
        firstBar.style.inlineSize = `${(100 * before.cmDisplacement) / scale}%`;
        secondBar.style.inlineSize = `${(100 * after.cmDisplacement) / scale}%`;
        track.append(firstBar, secondBar);
        row.append(
          el('span', `Piso ${floor}`),
          track,
          el('strong', fmt(1000 * after.cmDisplacement, 2)),
        );
        return row;
      }),
    );
    $('second-order-results').tBodies[0].replaceChildren(
      ...rows.map(({ floor, before, after }) => {
        const tr = el('tr'),
          heading = el('th', floor);
        heading.scope = 'row';
        tr.append(heading);
        for (const value of [
          fmt(1000 * before.cmDisplacement, 2),
          fmt(1000 * after.cmDisplacement, 2),
          fmt((100 * before.cmDrift) / height, 3),
          fmt((100 * after.cmDrift) / height, 3),
        ])
          tr.append(el('td', value));
        return tr;
      }),
    );
  }
  function forces() {
    const axis = $('force-axis').value,
      levels = [...result.storeys[axis]].reverse(),
      maxDrift = Math.max(...levels.map((level) => level.drift));
    $('stability-axis').value = axis;
    factCards([
      ['Cortante basal Vₛ', fmt(levels.at(-1).shear, 2) + ' kN', 'ΣFᵢ de la dirección elegida'],
      ['Período adoptado T', fmt(result.used[axis], 3) + ' s', 'Mínimo entre Rayleigh y CᵤTₐ'],
      [
        'Deriva de borde máxima',
        fmt(maxDrift * 100, 3) + ' %',
        'Envolvente elástica por dirección',
      ],
    ]);
    for (const [id, key, factor, decimals] of [
      ['force-profile', 'force', 1, 2],
      ['drift-profile', 'drift', 100, 3],
    ]) {
      const max = Math.max(
        ...Object.values(result.storeys)
          .flat()
          .map((level) => level[key]),
      );
      $(id).replaceChildren(
        ...levels.map((level) => {
          const row = el('li');
          const track = el('span', undefined, 'response-track');
          const bar = el('span');
          track.setAttribute('aria-hidden', 'true');
          bar.style.inlineSize = `${max > 0 ? (100 * level[key]) / max : 0}%`;
          track.append(bar);
          row.append(
            el('span', `Piso ${level.floor}`),
            track,
            el('strong', fmt(level[key] * factor, decimals)),
          );
          return row;
        }),
      );
    }
    $('floor-forces').tBodies[0].replaceChildren(
      ...levels.map((s) => {
        const tr = el('tr');
        const heading = el('th', s.floor);
        heading.scope = 'row';
        tr.append(heading);
        [
          fmt(s.w, 2),
          fmt(s.force, 2),
          fmt(s.shear, 2),
          fmt(s.drift * 100, 3),
          fmt(s.q, 3),
          fmt(s.ax, 2),
        ].forEach((v) => tr.append(el('td', v)));
        return tr;
      }),
    );
    $('period-caption').textContent =
      `Dirección ${axis.toUpperCase()} · T Rayleigh = ${fmt(result.periods[axis], 3)} s · Tₐ = ${fmt(result.ta, 3)} s · Cᵤ = ${fmt(result.cu, 3)} · CᵤTₐ = ${fmt(result.cu * result.ta, 3)} s`;
    const applicability = $('fhe-eligibility');
    applicability.hidden = result.fheAllowed;
    applicability.textContent =
      'El proyecto queda fuera de los criterios de aplicabilidad de FHE evaluados en el modelo (A.3.4.2).';
    stabilityResults(levels);
    secondOrderResults();
  }
  function cases() {
    const rows = result.regimes[$('cases-regime').value].cases,
      start = page * 20,
      body = $('column-cases').tBodies[0];
    body.replaceChildren();
    for (const c of rows.slice(start, start + 20)) {
      const tr = el('tr'),
        first = el('td', c.family);
      first.append(
        el(
          'small',
          `${c.id} · ${c.patternName} · ${c.sx || c.sy ? `Ex ${c.sx}, Ey ${c.sy}, e de Ex ${c.tx ? '+5%' : '−5%'}, e de Ey ${c.ty ? '+5%' : '−5%'}` : 'Sin componente sísmica'}`,
        ),
      );
      tr.append(first, el('td', c.end));
      c.d.forEach((v) => tr.append(el('td', fmt(v, 2))));
      tr.append(el('td', fmt(c.ratio, 3)));
      body.append(tr);
    }
    $('cases-page').textContent =
      `${start + 1}–${Math.min(start + 20, rows.length)} de ${rows.length}`;
    $('cases-prev').disabled = page === 0;
    $('cases-next').disabled = start + 20 >= rows.length;
  }
  function beamForces() {
    const select = $('beam-load-select');
    const { project: p, geometry } = result;
    const edge = geometry.beams.find((beam) => beam.id === select.value);
    const profile = EspectraFrame.beamLoads(p, edge);
    const area = profile.panels.reduce((sum, share) => sum + share.area, 0);
    const own = profile.own * edge.length;
    $('beam-load-source').textContent =
      `D superficial = ${fmt(p.dead, 6)} kN/m² · L superficial = ${fmt(p.live, 6)} kN/m² · Peso propio neto = ${fmt(profile.own, 3)} kN/m`;
    $('beam-load-totals').replaceChildren(
      ...[
        ['Longitud entre ejes', edge.length, 'm'],
        ['Área aferente', area, 'm²'],
        ['Peso propio neto', own, 'kN'],
        ['D total · losa y viga', area * p.dead + own, 'kN'],
        ['L total · paneles completos', area * p.live, 'kN'],
      ].map(([label, value, unit]) => {
        const card = el('div');
        card.append(el('dt', label), el('dd', `${fmt(value, 3)} ${unit}`));
        return card;
      }),
    );
    $('beam-panel-table').tBodies[0].replaceChildren(
      ...profile.panels.map(({ panel, area }) => {
        const row = el('tr');
        const heading = el('th', `Vano X${panel.i + 1} · Y${panel.j + 1}`);
        heading.scope = 'row';
        row.append(
          heading,
          el('td', fmt(area, 3)),
          el('td', fmt(area * p.dead, 3)),
          el('td', fmt(area * p.live, 3)),
        );
        return row;
      }),
    );
    const points = EspectraFrame.beamLoadPoints(p, profile);
    $('beam-profile-table').tBodies[0].replaceChildren(
      ...points.map(({ x, dead, live }) => {
        const row = el('tr');
        const heading = el('th', fmt(x, 3));
        heading.scope = 'row';
        row.append(heading, el('td', fmt(dead, 3)), el('td', fmt(live, 3)));
        return row;
      }),
    );
    $('beam-load-origin').textContent =
      `Distancia x desde ${edge.a.label} (0 m) hasta ${edge.b.label} (${fmt(edge.length, 3)} m).`;
    V.beamPlan($('beam-plan'), geometry, edge, profile);
    V.beamLoadChart($('beam-profile'), edge.length, points);
    beamEfforts(edge, points);
    beamCombinations(edge, profile);
  }
  function beamEfforts(edge, loads) {
    const floor = result.project.selectedFloor;
    const load = $('beam-action-case').value;
    const ends = result.beamEnds[floor - 1][edge.id][load];
    const response = EspectraFrame.beamResponse(loads, ends, load);
    const balanced = EspectraFrame.beamResponseBalanced(response, ends, edge.length);
    $('beam-action-selection').textContent = `Viga ${edge.a.label}–${edge.b.label} · Piso ${floor}`;
    $('beam-action-results').hidden = !balanced;
    $('beam-action-balance').textContent = balanced
      ? `Equilibrio del tramo · Suma de reacciones = carga vertical aplicada = ${fmt(response.loadTotal, 3)} kN.`
      : 'Los esfuerzos del tramo superan la tolerancia de equilibrio numérico.';
    if (!balanced) return;
    $('beam-action-table').tBodies[0].replaceChildren(
      ...[
        [edge.a.label, ends.reactionA, ends.reactionA, ends.momentA],
        [edge.b.label, ends.reactionB, -ends.reactionB, ends.momentB],
      ].map(([label, reaction, shear, moment]) => {
        const row = el('tr');
        const heading = el('th', label);
        heading.scope = 'row';
        row.append(
          heading,
          el('td', fmt(reaction, 3)),
          el('td', fmt(shear, 3)),
          el('td', fmt(moment, 3)),
        );
        return row;
      }),
    );
    const max = response.maxMoment;
    $('beam-action-maximum').textContent =
      `M máximo = ${fmt(max.m, 3)} kN·m en x = ${fmt(max.x, 3)} m desde ${edge.a.label}.`;
    const sampled = sampleBeamResponse(response, loads, edge.length);
    V.beamActionChart($('beam-shear'), edge.length, sampled, 'v');
    V.beamActionChart($('beam-moment'), edge.length, sampled, 'm');
  }
  function sampleBeamResponse(response, loads, length) {
    const locations = [
      ...loads.map((point) => point.x),
      response.maxMoment.x,
      ...Array.from({ length: 49 }, (_, i) => (length * i) / 48),
    ];
    return [...new Set(locations)].sort((a, b) => a - b).map(response.at);
  }
  let beamCombinationResult;
  function beamCombinations(edge, profile) {
    const p = result.project;
    const select = $('beam-gravity-case');
    const regime = $('beam-envelope-regime').value;
    const seismic = regime !== 'gravity';
    const previous = seismic && beamCombinationResult?.regime === 'gravity' ? '' : select.value;
    const r = seismic ? result.regimes[regime].r : 1;
    const ends = result.beamEnds[p.selectedFloor - 1][edge.id];
    const calculation = EspectraFrame.beamCombinations(p, edge, profile, p.selectedFloor, ends, {
      schedules: seismic ? result.beamSchedules : EspectraFrame.gravityCases,
      r,
    });
    beamCombinationResult = { ...calculation, length: edge.length, regime, r };
    $('beam-gravity-selection').textContent =
      `Viga ${edge.a.label}–${edge.b.label} · Piso ${p.selectedFloor}`;
    const beamLink = new URLSearchParams({ viga: edge.id, envolvente: regime });
    $('beam-design-link').href = 'estructura.html?' + beamLink + '#flexion-vigas';
    $('beam-envelope-summary').textContent = seismic
      ? `${regime} · R = ${fmt(r, 6)} · Aₓ aplicado = 1 · ${calculation.cases.length} casos`
      : `Gravedad · ${calculation.cases.length} casos`;
    const conditions = $('beam-seismic-status');
    conditions.hidden = !seismic || (result.fheAllowed && result.maxAx <= 1.001);
    conditions.textContent = [
      !result.fheAllowed
        ? 'El proyecto queda fuera de los criterios de aplicabilidad de FHE evaluados en el modelo.'
        : '',
      result.maxAx > 1.001
        ? `Aₓ máximo estimado = ${fmt(result.maxAx, 2)}. Las fuerzas de esta vista usan Aₓ = 1.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    const balanced = calculation.cases.every((c) => c.balanced);
    $('beam-gravity-results').hidden = !balanced;
    $('beam-gravity-error').hidden = balanced;
    if (!balanced) return;
    const groups = new Map();
    for (const c of calculation.cases) {
      if (!groups.has(c.reference)) {
        const group = el('optgroup');
        group.label = `${c.reference} · ${c.family.replaceAll('.', ',')}`;
        groups.set(c.reference, group);
      }
      const option = el('option', `${c.id} · ${c.patternName}`);
      option.value = c.id;
      groups.get(c.reference).append(option);
    }
    select.replaceChildren(...groups.values());
    const { envelope } = calculation;
    const absoluteShear = Math.abs(envelope.minV.v) > Math.abs(envelope.maxV.v) ? 'minV' : 'maxV';
    $('beam-gravity-envelope').tBodies[0].replaceChildren(
      ...[
        ['Momento máximo', 'maxM', 'm', 'kN·m'],
        ['Momento mínimo', 'minM', 'm', 'kN·m'],
        ['Cortante máximo', 'maxV', 'v', 'kN'],
        ['Cortante mínimo', 'minV', 'v', 'kN'],
      ].map(([label, key, component, unit]) => {
        const critical = envelope[key];
        const c = calculation.cases.find((entry) => entry.id === critical.id);
        const row = el('tr');
        const heading = el('th', label);
        heading.scope = 'row';
        if (key === absoluteShear) heading.append(el('small', 'Mayor magnitud de V'));
        const button = el('button', c.elastic ? c.reference : c.id);
        button.type = 'button';
        button.dataset.beamCase = c.id;
        button.setAttribute('aria-label', `Ver ${c.id} para ${label.toLowerCase()}`);
        const combination = el('td');
        combination.append(button, el('small', c.patternName));
        row.append(
          heading,
          el('td', `${fmt(critical[component], 3)} ${unit}`),
          el('td', fmt(critical.x, 3)),
          combination,
        );
        return row;
      }),
    );
    select.value = calculation.cases.some((entry) => entry.id === previous)
      ? previous
      : envelope.maxM.id;
    showBeamGravityCase();
  }
  function showBeamGravityCase() {
    const { cases, envelope, dead, length, r } = beamCombinationResult;
    const c = cases.find((entry) => entry.id === $('beam-gravity-case').value);
    const { maxM, minM, maxV, minV } = c.extremes;
    $('beam-gravity-factors').textContent =
      `${c.reference} · ${c.family.replaceAll('.', ',')} · ${c.patternName}`;
    const lateral = $('beam-case-lateral');
    lateral.hidden = !c.elastic;
    if (c.elastic) {
      const signedPercent = (ratio) =>
        `${ratio >= 0 ? '+' : '−'}${fmt(Math.abs(ratio * 100), 0)} %`;
      lateral.textContent = `${c.id} · X ${signedPercent(c.sx)} · Y ${signedPercent(c.sy)} · Excentricidades Ex ${signedPercent(accidental(c, 'tx'))}, Ey ${signedPercent(accidental(c, 'ty'))}`;
    }
    for (const [target, notation, point, component, unit] of [
      ['beam-gravity-maxm', 'Mu', maxM, 'm', 'kN·m'],
      ['beam-gravity-minm', 'Mu', minM, 'm', 'kN·m'],
      ['beam-gravity-maxv', 'Vu', maxV, 'v', 'kN'],
      ['beam-gravity-minv', 'Vu', minV, 'v', 'kN'],
    ]) {
      const effectD = dead.at(point.x)[component];
      const effectL = c.live ? ` + ${fmt(c.fl)} × (${fmt(c.live.at(point.x)[component], 6)})` : '';
      const effectE = c.elastic
        ? ` + (${fmt(c.elastic.at(point.x)[component], 6)}) / ${fmt(r, 6)}`
        : '';
      $(target).textContent =
        `${notation} en x = ${fmt(point.x, 6)} m · ${fmt(c.fd)} × (${fmt(effectD, 6)})${effectL}${effectE} = ${fmt(point[component], 3)} ${unit}`;
    }
    const sampled = sampleBeamResponse(c.response, c.loadPoints, length);
    V.beamActionChart($('beam-gravity-shear'), length, sampled, 'v', [
      envelope.minV.v,
      envelope.maxV.v,
    ]);
    V.beamActionChart($('beam-gravity-moment'), length, sampled, 'm', [
      envelope.minM.m,
      envelope.maxM.m,
    ]);
  }
  function reviewTarget(href, { axis, sign }) {
    if (href === '#segundo-orden') {
      $('second-order-axis').value = axis;
      if (sign !== undefined) $('second-order-case').value = String(sign);
      if (result) secondOrderResults();
    } else {
      $('force-axis').value = axis;
      if (href === '#estabilidad') $('stability-case').value = 'max';
      if (result) forces();
    }
  }
  function render() {
    $('calculated-results').hidden = false;
    $('calculated-results').classList.remove('stale-results');
    review.render(result, responsePage ? reviewTarget : undefined);
    if (loadsPage) {
      $('export-cases').disabled = false;
      gravity();
      cases();
      renderSpectralCases(result);
      const select = $('beam-load-select');
      const previous = select.value || linkedSite.get('viga');
      select.replaceChildren(
        ...result.geometry.beams.map((beam) => {
          const option = el(
            'option',
            `${beam.a.label}–${beam.b.label} · ${beam.a.y === beam.b.y ? 'X' : 'Y'} · ${fmt(beam.length, 2)} m`,
          );
          option.value = beam.id;
          return option;
        }),
      );
      if (result.geometry.beams.some((beam) => beam.id === previous)) select.value = previous;
      beamForces();
      return;
    }
    if (responsePage) {
      forces();
      renderModal(result);
      return;
    }
    facts();
    cards();
    detail();
    columnSplice.render(result);
    interaction(true);
    joints();
    jointDES.render(result);
    jointDMO.render(result);
    anchorage.render(result);
    beamFlexure.render(result);
    $('model-issues').replaceChildren(...result.issues.map((v) => el('li', v)));
  }
  function download(text, name, type) {
    const url = URL.createObjectURL(new Blob([text], { type })),
      link = el('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  $('calculate').addEventListener('click', calculate);
  $('joint-apply')?.addEventListener('click', () => {
    pendingResultAnchor = location.hash;
    calculate();
  });
  if (concretePage) {
    for (const [prefix, getViewer] of [
      ['building', () => buildingViewer],
      ['column', () => columnViewer],
    ]) {
      $(prefix + '-fit').addEventListener('click', () => getViewer()?.fit());
      $(prefix + '-turn').addEventListener('click', () => getViewer()?.turn());
      $(prefix + '-zoom-in').addEventListener('click', () => getViewer()?.zoom(0.8));
      $(prefix + '-zoom-out').addEventListener('click', () => getViewer()?.zoom(1.25));
    }
    $('building-slabs').addEventListener('change', () =>
      buildingViewer?.configure({ slabs: $('building-slabs').checked }),
    );
    for (const id of ['column-concrete', 'column-bars', 'column-ties'])
      $(id).addEventListener('change', column3D);
    window.addEventListener('pagehide', () => {
      buildingViewer?.dispose();
      columnViewer?.dispose();
      buildingViewer = null;
      columnViewer = null;
      lastBuilding = '';
      lastColumn = '';
    });
  }
  window.addEventListener('pageshow', (event) => {
    const saved = event.persisted && sessionProject();
    if (saved && JSON.stringify(saved) !== JSON.stringify(project)) {
      put(saved);
      calculate();
    } else if (concretePage) {
      building3D();
      if (result) column3D();
    }
  });
  $('building-form').addEventListener('submit', (e) => {
    e.preventDefault();
    calculate();
  });
  for (const [path, input] of controls)
    input.addEventListener('input', () => {
      if (path.startsWith('joints.') && result) {
        const node = result.geometry.nodes.find(
          (entry) => entry.id === result.project.selectedColumn,
        );
        jointEditAt = { node: node.key, floor: result.project.selectedFloor };
      }
      if (input.dataset.preciseValue !== undefined) {
        delete input.dataset.preciseValue;
        input.removeAttribute('title');
      }
      dirty();
    });
  $('column-select')?.addEventListener('change', calculate);
  $('floor-select')?.addEventListener('change', calculate);
  if (concretePage) {
    for (const [id, value] of [
      ['view-3d', false],
      ['view-plan', true],
    ])
      $(id).addEventListener('click', () => {
        plan = value;
        $('view-plan').setAttribute('aria-pressed', String(plan));
        $('view-3d').setAttribute('aria-pressed', String(!plan));
        drawModel();
      });
    $('interaction-window').addEventListener('change', () => {
      if (result) interaction();
    });
    $('interaction-case').addEventListener('change', () => {
      if (result) {
        $('interaction-cut-mode').value = 'case';
        interaction();
      }
    });
    $('interaction-cut-mode').addEventListener('change', () => {
      if (result) {
        if ($('interaction-cut-mode').value === 'manual') $('interaction-axial').value = '0';
        interaction();
      }
    });
    $('interaction-axial').addEventListener('input', () => {
      if (result) interaction();
    });
    for (const [id, callback] of [
      ['detail-regime', detail],
      ['interaction-regime', () => interaction(true)],
    ])
      $(id).addEventListener('change', () => {
        if (result) callback();
      });
  } else if (loadsPage) {
    const preferredRegime = linkedSite.get('envolvente');
    if (['gravity', 'DMO', 'DES'].includes(preferredRegime))
      $('beam-envelope-regime').value = preferredRegime;
    function choose(selectId, value) {
      const select = $(selectId);
      if (select.value === value) return;
      select.value = value;
      calculate();
    }
    const loadPlan = $('load-plan');
    loadPlan.addEventListener('click', (event) => {
      const button = event.target.closest('[data-column]');
      if (button) choose('column-select', button.dataset.column);
    });
    loadPlan.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const button = event.target.closest('[data-column]');
      if (!button) return;
      event.preventDefault();
      choose('column-select', button.dataset.column);
    });
    $('load-elevation').addEventListener('click', (event) => {
      const button = event.target.closest('[data-floor]');
      if (button) choose('floor-select', button.dataset.floor);
    });
    $('beam-load-select').addEventListener('change', beamForces);
    $('beam-action-case').addEventListener('change', beamForces);
    $('beam-envelope-regime').addEventListener('change', beamForces);
    $('beam-gravity-case').addEventListener('change', showBeamGravityCase);
    $('beam-gravity-envelope').addEventListener('click', (event) => {
      const button = event.target.closest('[data-beam-case]');
      if (!button) return;
      const select = $('beam-gravity-case');
      select.value = button.dataset.beamCase;
      showBeamGravityCase();
      select.focus();
    });
    $('beam-plan').addEventListener('click', (event) => {
      if (!event.target.dataset.beam) return;
      $('beam-load-select').value = event.target.dataset.beam;
      beamForces();
    });
    $('cases-regime').addEventListener('change', () => {
      if (!result) return;
      page = 0;
      cases();
    });
    $('cases-prev').addEventListener('click', () => {
      page--;
      cases();
    });
    $('cases-next').addEventListener('click', () => {
      page++;
      cases();
    });
  }
  $('force-axis')?.addEventListener('change', () => {
    if (result) forces();
  });
  $('stability-axis')?.addEventListener('change', (event) => {
    $('force-axis').value = event.target.value;
    if (result) forces();
  });
  $('stability-case')?.addEventListener('change', () => {
    if (result) stabilityResults([...result.storeys[$('force-axis').value]].reverse());
  });
  for (const id of ['second-order-axis', 'second-order-case'])
    $(id)?.addEventListener('change', () => {
      if (result) secondOrderResults();
    });
  $('save-project').addEventListener('click', () => {
    try {
      const p = read();
      download(JSON.stringify(p, null, 2) + '\n', 'espectra-edificio.json', 'application/json');
      status('Proyecto descargado. El JSON conserva las entradas y se recalcula al abrirlo.');
    } catch (e) {
      error(e);
    }
  });
  $('open-project').addEventListener('click', () => $('project-file').click());
  $('project-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 12000000) throw new Error('El proyecto supera 12 MB.');
      const p = P.validate(JSON.parse(await file.text()));
      const g = P.geometry(p);
      if (!g.nodes.some((n) => n.id === p.selectedColumn) || p.selectedFloor > p.floors)
        throw new Error('El proyecto contiene una selección de columna o piso inexistente.');
      put(p);
      calculate();
    } catch (err) {
      error(err);
    }
    e.target.value = '';
  });
  $('reset-project').addEventListener('click', () => {
    put(P.santaMarta());
    calculate();
  });
  if (loadsPage)
    $('export-cases').addEventListener('click', () => {
      if (!result || $('export-cases').disabled) return;
      const rows = [
        [
          'Proyecto',
          'Columna',
          'Piso',
          'Disipación',
          'R',
          'Caso',
          'Familia',
          'Patrón L',
          'Extremo',
          'fd',
          'fl',
          'Ex',
          'Ey',
          'e accidental Ex / Ly',
          'e accidental Ey / Lx',
          'Pu kN',
          'Mx kN m',
          'My kN m',
          'Vx kN',
          'Vy kN',
          'Demanda biaxial/cap',
          'Pu/cap axial',
        ],
      ];
      for (const name of ['DMO', 'DES'])
        for (const c of result.regimes[name].cases)
          rows.push([
            project.name,
            project.selectedColumn,
            project.selectedFloor,
            name,
            result.regimes[name].r,
            c.id,
            c.family,
            c.patternName,
            c.end,
            c.fd,
            c.fl,
            c.sx,
            c.sy,
            accidental(c, 'tx'),
            accidental(c, 'ty'),
            ...c.d,
            Number.isFinite(c.ratio) ? c.ratio : 'Fuera de capacidad',
            c.axial,
          ]);
      download(
        '\uFEFF' +
          rows
            .map((row) =>
              row
                .map((v) => (typeof v === 'number' ? String(v) : EspectraCases.csvCell(v)))
                .join(';'),
            )
            .join('\r\n'),
        'espectra-combinaciones.csv',
        'text/csv;charset=utf-8',
      );
    });
  let pendingResultAnchor = location.hash;
  function moveToSection() {
    if (redirectMovedSection()) return;
    const id = location.hash.slice(1);
    const section = $(id);
    if (!section || !section.matches('section, aside')) return;
    if (section.closest('[hidden]')) pendingResultAnchor = location.hash;
    else section.scrollIntoView();
  }
  window.addEventListener('hashchange', moveToSection);
  if (responsePage && ['x', 'y'].includes(linkedSite.get('eje'))) {
    const sign = linkedSite.get('caso');
    reviewTarget(location.hash, {
      axis: linkedSite.get('eje'),
      sign: ['0', '1'].includes(sign) ? Number(sign) : undefined,
    });
  }
  put(project);
  moveToSection();
  calculate();
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawModel, 100);
  });
})();
