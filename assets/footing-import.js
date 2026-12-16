(function (root) {
  'use strict';

  function gravityCases(project, selected) {
    const geometry = root.EspectraProject.geometry(project);
    const frame = root.EspectraFrame.build(project, geometry);
    const base = frame.elements.find(
      (element) => element.kind === 'column' && element.a.floor === 0 && element.a.id === selected,
    );
    if (!base) throw new Error('La columna seleccionada no tiene un tramo de base en el modelo.');
    const action = (index) => {
      const forces = frame.recover(base, frame.solutions[index], index);
      const at = (offset, axis) =>
        base.R.reduce((sum, vector, i) => sum + vector[axis] * forces[offset + i], 0);
      return [at(0, 2), at(3, 0), -at(3, 1), at(0, 0), at(0, 1)];
    };
    const dead = action(0);
    const make = (label, type, fd, fl, pattern) => {
      const live = action(pattern + 1);
      const [p, mx, my, vx, vy] = dead.map((value, i) => fd * value + fl * live[i]);
      return { label, type, fd, p, mx, my, vx, vy };
    };
    return {
      cx: project.section.b / 1000,
      cy: project.section.h / 1000,
      fc: project.fc,
      cases: [
        make('D + L uniforme', 'service', 1, 1, 0),
        ...root.EspectraFrame.gravityCases.map((c) =>
          make(
            c.fl ? c.family + ' · ' + root.EspectraFrame.livePatterns[c.pattern][0] : c.family,
            'strength',
            c.fd,
            c.fl,
            c.pattern,
          ),
        ),
      ],
    };
  }
  root.EspectraFootingImport = Object.freeze({ gravityCases });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EspectraFootingImport;
})(globalThis);
