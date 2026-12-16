(function () {
  'use strict';
  const url = new URL(window.location.href);
  if (
    url.searchParams.has('site') ||
    ['#workspace', '#fundamento', '#chart-sa', '#chart-sv', '#chart-sd'].includes(url.hash)
  ) {
    window.location.replace('espectros.html' + url.search + url.hash);
    return;
  }
  const $ = (id) => document.getElementById(id);
  const chapters = [
    [
      'A.2',
      'Espectros del sitio',
      'Consulta la ordenada que corresponde al período de vibración del pórtico.',
      'sismo',
      'espectros.html',
    ],
    [
      'A.4',
      'Fuerza horizontal equivalente',
      'Sigue la distribución del cortante basal en fuerzas laterales por piso.',
      'sismo',
      'respuesta-sismica.html#fuerzas-sismicas',
    ],
    [
      'A.5',
      'Análisis modal',
      'Explora los modos del edificio y su contribución a la respuesta en X e Y.',
      'sismo',
      'respuesta-sismica.html#analisis-modal',
    ],
    [
      'A.6',
      'Derivas de piso',
      'Compara los desplazamientos de dos pisos consecutivos del pórtico.',
      'sismo',
      'respuesta-sismica.html#derivas',
    ],
    [
      'A.6.2.3',
      'Estabilidad y P–Δ',
      'Compara los índices de estabilidad de entrepiso y localiza los niveles que requieren revisión.',
      'sismo',
      'respuesta-sismica.html#estabilidad',
    ],
    [
      'Apéndice A-4',
      'Catálogo municipal',
      'Selecciona el municipio para consultar los valores normativos de Aa y Av.',
      'a-4',
      'espectros.html#city-fields',
    ],
    [
      'B.1.4',
      'Trayectoria de cargas',
      'Selecciona una viga y sigue los aportes de sus paneles y de su peso propio.',
      'cargas',
      'cargas.html#cargas-vigas',
    ],
    [
      'B.2',
      'Combinaciones de carga',
      'Identifica los esfuerzos concurrentes de una combinación en el extremo de la columna.',
      'cargas',
      'cargas.html#combinaciones-columna',
    ],
    [
      'B.2.4',
      'Combinaciones de vigas',
      'Compara momentos y cortantes mayorados bajo gravedad y sismo para una viga del pórtico.',
      'cargas',
      'cargas.html#combinaciones-viga',
    ],
    [
      'B.3',
      'Cargas muertas',
      'Suma los aportes de la losa y sus componentes permanentes para obtener D superficial.',
      'cargas',
      'cargas.html#cargas-muertas',
    ],
    [
      'B.4',
      'Cargas vivas',
      'Consulta la carga mínima según el uso del piso y compárala con L del modelo.',
      'cargas',
      'cargas.html#cargas-vivas',
    ],
    [
      'C.10',
      'Interacción axial–flexión',
      'Compara los esfuerzos de diseño con las curvas de capacidad del armado seleccionado.',
      'concreto',
      'estructura.html#interaction-panel',
    ],
    [
      'C.10.2',
      'Flexión de vigas',
      'Compara el momento de la envolvente con la resistencia de una sección rectangular armada.',
      'concreto',
      'estructura.html#flexion-vigas',
    ],
    [
      'C.11',
      'Cortante de vigas',
      'Revisa el cortante de diseño, la resistencia y la separación de estribos por zona.',
      'concreto',
      'estructura.html#cortante-vigas',
    ],
    [
      'C.15 · H.4',
      'Zapatas aisladas',
      'Comprueba las presiones de contacto, el cortante, el punzonamiento y la parrilla inferior.',
      'concreto',
      'zapatas.html',
    ],
    [
      'C.15.11 · H.4.4',
      'Pilas con campana',
      'Dimensiona la punta y consulta los límites axiales y el refuerzo mínimo del fuste.',
      'concreto',
      'pilas.html',
    ],
    [
      'C.21.5',
      'Momentos en caras de nudo',
      'Registra el armado por extremo y calcula su resistencia nominal y probable.',
      'concreto',
      'estructura.html#caras-viga',
    ],
    [
      'C.21',
      'Detallado y nudos',
      'Inspecciona el confinamiento y revisa la relación columna fuerte–viga débil.',
      'concreto',
      'estructura.html#nudo',
    ],
    [
      'C.11.10',
      'Refuerzo transversal del nudo DMO',
      'Comprueba el acero mínimo en la conexión y los estribos frente al cortante mayorado.',
      'concreto',
      'estructura.html#nudo-dmo',
    ],
    [
      'C.21.7',
      'Cortante y confinamiento del nudo',
      'Compara la demanda del nudo DES con su resistencia y revisa los estribos.',
      'concreto',
      'estructura.html#nudo-des',
    ],
    [
      'C.21.7.5',
      'Anclaje de vigas en nudos DES',
      'Comprueba el desarrollo en tracción y la dimensión de paso por grupo de barras.',
      'concreto',
      'estructura.html#anclaje-vigas',
    ],
    [
      'C.12.15',
      'Empalmes de vigas',
      'Verifica el traslapo clase B y su ubicación dentro de la luz libre en DMO y DES.',
      'concreto',
      'estructura.html#empalmes-vigas',
    ],
    [
      'C.12.17',
      'Empalmes de columnas',
      'Revisa la longitud de traslapo y, en DES, el intervalo central y las separaciones de confinamiento.',
      'concreto',
      'estructura.html#empalmes-columnas',
    ],
    [
      'Apéndice C-A',
      'Modelos puntal–tensor',
      'Ejemplo de aplicación: trazar los puntales y el tensor de una viga de gran altura.',
      'c-a',
    ],
    [
      'Apéndice C-D',
      'Anclaje al concreto',
      'Ejemplo de aplicación: localizar el anclaje y su proximidad al borde.',
      'c-d',
    ],
  ];
  const track = $('chapter-track');
  const stage = $('chapter-example');
  const carousel = $('portal-carousel');
  const prev = $('previous-chapter');
  const next = $('next-chapter');
  const canvas = $('chapter-drawing');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selected = -1;
  const buttons = chapters.map(([code, name, , topic], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.topic = topic;
    button.setAttribute('aria-controls', stage.id);
    const reference = document.createElement('strong');
    reference.textContent = code;
    const title = document.createElement('span');
    title.textContent = name;
    button.append(reference, title);
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') select(index);
    });
    button.addEventListener('focus', () => select(index));
    button.addEventListener('click', () => select(index));
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const neighbor = buttons[index + (event.key === 'ArrowRight' ? 1 : -1)];
      if (neighbor) {
        event.preventDefault();
        neighbor.focus();
      }
    });
    return button;
  });
  function select(index, scroll = false) {
    if (index === selected || !chapters[index]) return;
    selected = index;
    const [code, name, copy, topic, href] = chapters[index];
    carousel.dataset.topic = topic;
    $('chapter-code').textContent = code;
    $('chapter-name').textContent = name;
    $('chapter-copy').textContent = copy;
    const link = $('chapter-link');
    link.textContent = href ? 'Abrir herramienta' : '';
    link.hidden = !href;
    if (href) link.href = href;
    else link.removeAttribute('href');
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    $('chapter-position').textContent = `${index + 1} / ${chapters.length}`;
    drawExample(code, topic, name);
    if (!reduceMotion.matches) {
      stage.classList.remove('is-changing');
      void stage.offsetWidth;
      stage.classList.add('is-changing');
    }
    if (scroll) {
      const card = buttons[index].getBoundingClientRect();
      const viewport = track.getBoundingClientRect();
      if (card.left < viewport.left || card.right > viewport.right) {
        const offset = index === 0 ? -track.scrollLeft : card.left - viewport.left - 4;
        track.scrollBy({ left: offset, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      }
    }
  }
  function drawExample(code, topic, name) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setAttribute('aria-label', 'Esquema ilustrativo · ' + name);
    const ink = getComputedStyle(carousel).getPropertyValue('--topic').trim();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    function line(points, width = 2, close = false) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      points.slice(1).forEach((point) => ctx.lineTo(...point));
      if (close) ctx.closePath();
      ctx.lineWidth = width;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    if (code === 'A.2' || code === 'C.10') {
      line([
        [65, 38],
        [65, 175],
        [375, 175],
      ]);
      const curve =
        code === 'A.2'
          ? [
              [65, 120],
              [110, 59],
              [189, 59],
              [223, 99],
              [270, 126],
              [365, 154],
            ]
          : [
              [65, 50],
              [148, 50],
              [255, 76],
              [302, 111],
              [249, 138],
              [65, 169],
            ];
      line(curve, 4);
    } else if (code === 'A.5') {
      for (const [origin, shift] of [
        [80, [0, 14, 34, 53]],
        [260, [0, -27, -19, 16]],
      ]) {
        const elevations = shift.map((dx, i) => [origin + dx, 169 - 42 * i]);
        line(elevations, 3);
        line(
          elevations.map(([x, y]) => [x + 58, y]),
          3,
        );
        for (const [x, y] of elevations)
          line([
            [x, y],
            [x + 58, y],
          ]);
      }
    } else if (code === 'A.4' || code === 'A.6' || code === 'A.6.2.3') {
      line([
        [145, 169],
        [145, 41],
        [240, 41],
        [240, 169],
      ]);
      [41, 84, 126, 169].forEach((y) =>
        line([
          [145, y],
          [240, y],
        ]),
      );
      if (code === 'A.4')
        [126, 84, 41].forEach((y, i) => {
          const x = 292 + i * 28;
          line([
            [246, y],
            [x, y],
            [x - 8, y - 6],
            [x, y],
            [x - 8, y + 6],
          ]);
        });
      else
        line(
          [
            [240, 169],
            [264, 126],
            [293, 84],
            [330, 41],
          ],
          4,
        );
    } else if (topic === 'cargas') {
      line(
        [
          [76, 121],
          [365, 121],
          [365, 137],
          [76, 137],
        ],
        2,
        true,
      );
      line(
        [
          [82, 137],
          [71, 160],
          [93, 160],
        ],
        2,
        true,
      );
      line(
        [
          [359, 137],
          [348, 160],
          [370, 160],
        ],
        2,
        true,
      );
      line([
        [84, 55],
        [357, 55],
      ]);
      for (let x = 84; x <= 357; x += 39)
        line([
          [x, 55],
          [x, 113],
          [x - 6, 104],
          [x, 113],
          [x + 6, 104],
        ]);
    } else if (topic === 'a-4') {
      [59, 90, 121, 152].forEach((y) =>
        line([
          [95, y],
          [345, y],
        ]),
      );
      [95, 214, 276, 345].forEach((x) =>
        line([
          [x, 59],
          [x, 152],
        ]),
      );
      ctx.fillStyle = ink;
      ctx.font = '16px monospace';
      ctx.fillText('Municipio', 103, 81);
      ctx.fillText('Aa', 228, 81);
      ctx.fillText('Av', 290, 81);
      ctx.fillText('Santa Marta', 103, 111);
      ctx.fillText('0,15', 227, 111);
      ctx.fillText('0,10', 289, 111);
    } else if (topic === 'c-a') {
      line(
        [
          [92, 47],
          [347, 47],
          [347, 161],
          [92, 161],
        ],
        2,
        true,
      );
      line(
        [
          [220, 61],
          [108, 148],
          [330, 148],
        ],
        4,
      );
      line(
        [
          [330, 148],
          [220, 61],
        ],
        4,
      );
    } else if (topic === 'c-d') {
      line(
        [
          [85, 85],
          [360, 85],
          [360, 161],
          [85, 161],
        ],
        2,
        true,
      );
      line(
        [
          [220, 45],
          [220, 130],
          [247, 130],
        ],
        6,
      );
      line([
        [220, 129],
        [177, 85],
      ]);
      line([
        [241, 129],
        [282, 85],
      ]);
    } else {
      line(
        [
          [157, 42],
          [285, 42],
          [285, 170],
          [157, 170],
        ],
        2,
        true,
      );
      line(
        [
          [173, 58],
          [268, 58],
          [268, 153],
          [173, 153],
        ],
        3,
        true,
      );
      ctx.fillStyle = ink;
      for (const x of [179, 221, 262])
        for (const y of [64, 106, 147]) {
          if (x === 221 && y === 106) continue;
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, 2 * Math.PI);
          ctx.fill();
        }
    }
  }
  function drawMap() {
    const map = $('mapa-amenaza');
    const ctx = map.getContext('2d');
    if (!ctx || !globalThis.ESPECTRA_HAZARD) return;
    ctx.clearRect(0, 0, map.width, map.height);
    const colors = { Baja: '#aabf88', Intermedia: '#d8a64c', Alta: '#b45c4d' };
    const point = ([lon, lat]) => [280 + 16.5 * (lon + 73.2), 160 - 16.5 * (lat - 4.1)];
    ctx.strokeStyle = getComputedStyle(map).getPropertyValue('--line').trim();
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const x of [-80, -76, -72, -68]) {
      ctx.moveTo(...point([x, -4.6]));
      ctx.lineTo(...point([x, 12.8]));
    }
    for (const y of [-4, 0, 4, 8, 12]) {
      ctx.moveTo(...point([-80.4, y]));
      ctx.lineTo(...point([-66.2, y]));
    }
    ctx.stroke();
    for (const [zone, polygons] of Object.entries(globalThis.ESPECTRA_HAZARD)) {
      ctx.fillStyle = colors[zone];
      for (const polygon of polygons) {
        ctx.beginPath();
        for (const ring of polygon) {
          ctx.moveTo(...point(ring[0]));
          ring.slice(1).forEach((position) => ctx.lineTo(...point(position)));
          ctx.closePath();
        }
        ctx.fill('evenodd');
        ctx.stroke();
      }
    }
  }
  prev.addEventListener('click', () =>
    select((selected - 1 + chapters.length) % chapters.length, true),
  );
  next.addEventListener('click', () => select((selected + 1) % chapters.length, true));
  track.append(...buttons);
  $('chapter-controls').hidden = track.hidden = stage.hidden = false;
  select(0);
  drawMap();
  window.addEventListener('espectra:theme-change', () => {
    drawMap();
    const [code, name, , topic] = chapters[selected];
    drawExample(code, topic, name);
  });
})();
