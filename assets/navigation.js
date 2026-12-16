(function () {
  'use strict';

  const response = 'respuesta-sismica.html';
  const topics = {
    sismo: [
      ['Espectros del sitio', 'A.2', 'espectros.html'],
      ['Resumen del proyecto', 'TÍTULOS A · B · C', response + '#resumen-proyecto'],
      ['Análisis de resultados', 'TÍTULOS A · B · C', response + '#analisis-proyecto'],
      ['Irregularidades en planta y altura', 'A.3.3', response + '#irregularidades'],
      ['Fuerzas sísmicas y derivas', 'A.4 · A.6', response + '#fuerzas-sismicas'],
      ['Análisis modal', 'A.5', response + '#analisis-modal'],
      ['Fuerzas y derivas modales', 'A.5 · A.6', response + '#respuesta-espectral'],
      ['Verificación de derivas', 'A.6.4', response + '#verificacion-derivas'],
      ['P–Δ en análisis espectral', 'A.6.2.3', response + '#pdelta-espectral'],
      ['Estabilidad y P–Δ', 'A.6.2.3', response + '#estabilidad'],
      ['Respuesta elástica de segundo orden', 'A.6.2.3 · C.10.10.4', response + '#segundo-orden'],
    ],
    cargas: [
      ['Resumen del proyecto', 'TÍTULOS A · B · C', 'cargas.html#resumen-proyecto'],
      ['Análisis de resultados', 'TÍTULO B', 'cargas.html#analisis-proyecto'],
      ['Irregularidades en planta y altura', 'A.3.3', 'cargas.html#irregularidades'],
      ['Modelo y cargas del edificio', 'Título B', 'cargas.html#cargas-proyecto'],
      ['Carga muerta superficial', 'B.3', 'cargas.html#cargas-muertas'],
      ['Carga viva por ocupación', 'B.4', 'cargas.html#cargas-vivas'],
      ['Cargas gravitacionales por piso', 'B.3 · B.4', 'cargas.html#desglose-gravitacional'],
      ['Cargas de losa a vigas', 'B.3 · B.4', 'cargas.html#cargas-vigas'],
      ['Reacciones, cortante y momento', 'Título B', 'cargas.html#esfuerzos-viga'],
      ['Combinaciones de la columna', 'B.2.4', 'cargas.html#combinaciones-columna'],
      ['Combinaciones de la viga', 'B.2.4', 'cargas.html#combinaciones-viga'],
      ['Combinaciones espectrales', 'B.2.4', 'cargas.html#combinaciones-espectrales'],
    ],
    concreto: [
      ['Resumen del proyecto', 'TÍTULOS A · B · C', 'estructura.html#resumen-proyecto'],
      ['Análisis de resultados', 'TÍTULO C', 'estructura.html#analisis-proyecto'],
      ['Irregularidades en planta y altura', 'A.3.3', 'estructura.html#irregularidades'],
      ['Resistencia axial y flexión', 'C.10', 'estructura.html#interaction-panel'],
      ['Sección y confinamiento de columna', 'C.7 · C.21', 'estructura.html#seccion-columna'],
      ['Flexión de vigas', 'C.10', 'estructura.html#flexion-vigas'],
      ['Cortante de vigas', 'C.11 · C.21', 'estructura.html#cortante-vigas'],
      ['Momentos resistentes en caras de nudo', 'C.10 · C.21', 'estructura.html#caras-viga'],
      ['Columna fuerte · viga débil', 'C.21.6', 'estructura.html#nudo'],
      ['Refuerzo del nudo DMO', 'C.21.3', 'estructura.html#nudo-dmo'],
      ['Cortante y confinamiento del nudo DES', 'C.21.7', 'estructura.html#nudo-des'],
      ['Anclaje de vigas', 'C.21.7', 'estructura.html#anclaje-vigas'],
      ['Empalmes de columnas', 'C.12 · C.21', 'estructura.html#empalmes-columnas'],
      ['Empalmes de vigas', 'C.12 · C.21', 'estructura.html#empalmes-vigas'],
      ['Zapatas aisladas', 'C.15 · H.4', 'zapatas.html'],
      ['Pilas con campana', 'C.15.11 · H.4.4', 'pilas.html'],
    ],
  };

  function destination(path) {
    const [page, hash] = path.split('#');
    if (location.pathname.endsWith('/' + page)) return hash ? '#' + hash : page + location.search;
    const handoffId = {
      [response]: 'spectra-response',
      'cargas.html': 'spectra-building',
      'espectros.html': 'site-spectrum',
    }[page];
    const handoff = handoffId ? document.getElementById(handoffId) : null;
    if (handoff?.hasAttribute('href') && !handoff.hidden) {
      const url = new URL(handoff.href);
      if (url.pathname.endsWith('/' + page)) return page + url.search + (hash ? '#' + hash : '');
    }
    return path;
  }

  let closeOpenMenu;
  const hover = window.matchMedia('(hover: hover) and (pointer: fine)');
  for (const fallback of document.querySelectorAll('.module-nav [data-module-menu]')) {
    const topic = fallback.dataset.moduleMenu;
    const wrapper = document.createElement('div');
    wrapper.className = 'module-dropdown';
    wrapper.dataset.topic = topic;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'module-toggle';
    toggle.dataset.moduleMenu = topic;
    toggle.dataset.topic = fallback.dataset.topic;
    toggle.toggleAttribute('data-active', fallback.hasAttribute('aria-current'));
    toggle.textContent = fallback.textContent;
    toggle.setAttribute('aria-expanded', 'false');
    const list = document.createElement('ul');
    list.className = 'module-options';
    list.id = 'module-options-' + topic;
    list.hidden = true;
    toggle.setAttribute('aria-controls', list.id);
    const entries = topics[topic].map(([name, reference, path]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const code = document.createElement('small');
      code.textContent = reference;
      link.append(document.createTextNode(name), code);
      item.append(link);
      list.append(item);
      return { link, path };
    });
    wrapper.append(toggle, list);
    fallback.replaceWith(wrapper);

    let pinned = false;
    function close(restoreFocus = false) {
      list.hidden = true;
      pinned = false;
      toggle.setAttribute('aria-expanded', 'false');
      if (closeOpenMenu === close) closeOpenMenu = undefined;
      if (restoreFocus) toggle.focus();
    }
    function open() {
      if (closeOpenMenu && closeOpenMenu !== close) closeOpenMenu();
      closeOpenMenu = close;
      for (const { link, path } of entries) {
        link.href = destination(path);
        const url = new URL(path, location.href);
        const current =
          url.pathname === location.pathname &&
          (url.hash ? url.hash === location.hash : topic === 'sismo');
        if (current) link.setAttribute('aria-current', url.hash ? 'location' : 'page');
        else link.removeAttribute('aria-current');
      }
      list.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      list.style.setProperty('--module-shift', '0px');
      const overflow =
        list.getBoundingClientRect().right - document.documentElement.clientWidth + 12;
      if (overflow > 0) list.style.setProperty('--module-shift', `-${overflow}px`);
    }

    wrapper.addEventListener('pointerenter', (event) => {
      if (hover.matches && event.pointerType === 'mouse') open();
    });
    wrapper.addEventListener('pointerleave', () => {
      if (!pinned && !list.contains(document.activeElement)) close();
    });
    toggle.addEventListener('click', () => {
      if (pinned) close();
      else {
        open();
        pinned = true;
      }
    });
    wrapper.addEventListener('focusout', (event) => {
      if (!wrapper.contains(event.relatedTarget)) close();
    });
    list.addEventListener('click', (event) => {
      if (event.target.closest('a')) close();
    });
    document.addEventListener('click', (event) => {
      if (!list.hidden && !wrapper.contains(event.target)) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !list.hidden) close(wrapper.contains(document.activeElement));
    });
  }
  window.addEventListener('resize', () => closeOpenMenu?.());
})();
