(function () {
  'use strict';
  const gravity = 9.8;
  const densities = [
    ['Acero', 7800],
    ['Arena limpia y seca', 1440],
    ['Baldosa cerámica', 2400],
    ['Caliza, mármol o cuarzo', 2700],
    ['Concreto reforzado', 2400],
    ['Concreto simple', 2300],
    ['Grava seca', 1660],
    ['Madera laminada', 600],
    ['Mortero de pega (mampostería)', 2100],
    ['Tablero de madera aglutinada', 750],
    ['Vidrio', 2600],
  ];
  function mount(panel, { format, limit, adopt }) {
    const rows = [],
      list = panel.querySelector('#dead-components'),
      template = panel.querySelector('#dead-component-template'),
      add = panel.querySelector('#dead-add'),
      apply = panel.querySelector('#dead-apply'),
      output = panel.querySelector('#dead-total'),
      message = panel.querySelector('#dead-message');
    let total = null;
    const show = (v) => `${format(v, 6)} kN/m²`;
    const positive = (v) => Number.isFinite(v) && v > 0;

    function refresh() {
      const loads = rows.map(({ basis, thickness, density, ownLoad, subtotal, legend }, i) => {
        const layer = basis.value !== 'area',
          h = thickness.valueAsNumber,
          rho = density.valueAsNumber,
          value = layer
            ? positive(h) && positive(rho)
              ? rho * (gravity / 1000) * (h / 1000)
              : NaN
            : ownLoad.valueAsNumber;
        legend.textContent = `Componente ${i + 1}`;
        subtotal.textContent = positive(value) ? show(value) : '—';
        return value;
      });
      const complete = loads.length > 0 && loads.every(positive),
        sum = complete ? loads.reduce((acc, value) => acc + value, 0) : NaN;
      total = Number.isFinite(sum) ? Number(sum.toPrecision(15)) : null;
      const exceeds = total !== null && total > limit;
      output.textContent = total === null ? '—' : show(total);
      apply.disabled = total === null || exceeds;
      message.textContent = exceeds
        ? `El total supera el límite de entrada de este pórtico (${limit} kN/m²).`
        : complete && total === null
          ? 'El total está fuera del rango numérico.'
          : rows.length && !complete
            ? 'Completa cada componente con valores mayores que cero.'
            : '';
    }

    function addRow() {
      const item = template.content.firstElementChild.cloneNode(true),
        basis = item.querySelector('.dead-basis'),
        thickness = item.querySelector('.dead-thickness'),
        density = item.querySelector('.dead-density'),
        ownLoad = item.querySelector('.dead-own-load'),
        subtotal = item.querySelector('.dead-subtotal');
      const group = item.querySelector('optgroup');
      densities.forEach(([label], index) => group.append(new Option(label, index)));
      const row = {
        basis,
        thickness,
        density,
        ownLoad,
        subtotal,
        legend: item.querySelector('legend'),
      };
      rows.push(row);
      list.append(item);
      basis.addEventListener('change', () => {
        const direct = basis.value === 'area',
          material = densities[basis.value];
        thickness.closest('label').hidden = direct;
        density.closest('label').hidden = direct;
        ownLoad.closest('label').hidden = !direct;
        if (!direct) {
          density.value = material ? material[1] : '';
          density.readOnly = Boolean(material);
        }
        refresh();
      });
      for (const field of [thickness, density, ownLoad]) field.addEventListener('input', refresh);
      item.querySelector('.dead-remove').addEventListener('click', () => {
        rows.splice(rows.indexOf(row), 1);
        item.remove();
        refresh();
        add.focus();
      });
      refresh();
      return item;
    }

    add.addEventListener('click', () => addRow().querySelector('.dead-name').focus());
    apply.addEventListener('click', () => {
      if (total !== null && total <= limit) adopt(total);
    });
    return () => {
      rows.length = 0;
      list.replaceChildren();
      addRow();
    };
  }
  globalThis.EspectraDeadLoads = Object.freeze({ mount });
})();
