(function (root) {
  'use strict';
  const irregularities =
    typeof module !== 'undefined' && module.exports
      ? require('./irregularities.js')
      : root.EspectraIrregularities;
  const modalAnalysis =
    typeof module !== 'undefined' && module.exports ? require('./modal.js') : root.EspectraModal;
  function jointBeamCapacities(p, g, node) {
    const Beam =
      root.EspectraBeamFlexure ??
      (typeof require === 'function' ? require('./beam-flexure.js') : null);
    const manualHere = p.joints.at?.node === node.key && p.joints.at.floor === p.selectedFloor;
    const axes = { x: [], y: [] };
    for (const beam of g.beams.filter((edge) => edge.a.id === node.id || edge.b.id === node.id)) {
      const other = beam.a.id === node.id ? beam.b : beam.a;
      const axis = other.x !== node.x ? 'x' : 'y';
      const side = other[axis] < node[axis] ? 'left' : 'right';
      const saved = Beam.savedFace(p, beam, node.key);
      const positive = saved ? saved.capacity?.positive.mn : p.joints[axis][side + 'Positive'];
      const negative = saved ? saved.capacity?.negative.mn : p.joints[axis][side + 'Negative'];
      const usable = Boolean(
        saved?.capacity ||
          (!saved && manualHere && p.joints.source && (positive !== null || negative !== null)),
      );
      axes[axis].push({
        beam: beam.id,
        label: `${beam.a.label}–${beam.b.label}`,
        side,
        positive: usable ? (positive ?? null) : null,
        negative: usable ? (negative ?? null) : null,
        source: saved ? saved.record.source : usable ? p.joints.source : '',
        method: saved ? (saved.error ? 'invalid' : 'calculated') : usable ? 'manual' : 'pending',
        error: saved?.error,
      });
    }
    return axes;
  }

  function pDelta(vertical, shear, height, cmDrift, cmDisplacement) {
    const q = (vertical * cmDrift) / (shear * height);
    const factor = q > 0.3 ? null : q > 0.1 ? 1 / (1 - q) : 1;
    const additional = factor === null ? null : factor === 1 ? 0 : (cmDisplacement * q) / (1 - q);
    return { q, factor, additional, cmDrift, cmDisplacement };
  }

  function centerMotion(u, floor, model, geometry, axis) {
    const x = axis === 'x',
      mass = model.floorMass[floor],
      lever = x ? geometry.center.y - mass.cy : mass.cx - geometry.center.x;
    const translation = (i) => {
      if (i < 0) return 0;
      const offset = i * model.per;
      return u[offset + Number(!x)] + u[offset + 2] * lever;
    };
    const current = translation(floor);
    return {
      cmDisplacement: Math.abs(current),
      cmDrift: Math.abs(current - translation(floor - 1)),
    };
  }

  function periodLimit(project, spectrum) {
    const height = project.floors * project.storyHeight;
    return {
      ta:
        project.floors <= 12 && project.storyHeight <= 3
          ? 0.1 * project.floors
          : 0.047 * height ** 0.9,
      cu: Math.max(1.2, 1.75 - 1.2 * project.site.av * spectrum.fv),
    };
  }

  function analyze(
    input,
    { includeBeamEnds = false, includeSecondOrder = false, includeModal = false } = {},
  ) {
    const P = root.EspectraProject,
      F = root.EspectraFrame,
      S = root.EspectraSection,
      N = root.NSR;
    const p = P.validate(input),
      g = P.geometry(p);
    if (!g.nodes.some((v) => v.id === p.selectedColumn) || p.selectedFloor > p.floors)
      throw new Error('Selecciona una columna y un piso existentes.');
    const spectrum = N.parameters({ ...p.site, higher: false }),
      model = F.build(p, g),
      steel = S.bars(p.section, P.BARS);
    const tolerance = 1e-8 * Math.max(1, model.checks.expectedDead);
    if (
      !Number.isFinite(model.checks.residual) ||
      Math.abs(model.checks.gravityError) > tolerance ||
      model.checks.residual > tolerance
    )
      throw new Error('La solución no satisface la comprobación de equilibrio numérico.');
    const design = S.surface(p.section, steel, p.fc, p.fy, p.es),
      nominal = S.surface(p.section, steel, p.fc, p.fy, p.es, false),
      probable = S.surface(p.section, steel, p.fc, 1.25 * p.fy, p.es, false);
    const height = p.floors * p.storyHeight,
      { ta, cu } = periodLimit(p, spectrum);
    const periods = { x: model.period('x'), y: model.period('y') },
      used = { x: Math.min(periods.x, cu * ta), y: Math.min(periods.y, cu * ta) };
    let modal;
    if (includeModal) {
      try {
        modal = modalAnalysis.analyze(model, g, spectrum, cu * ta);
      } catch (error) {
        modal = { error: error.message };
      }
    }
    const lateral = {},
      storeys = {},
      gravityPerFloor = (model.gravity.totalDead + model.gravity.totalLive) / p.floors;
    for (const axis of ['x', 'y']) {
      const ortho = axis === 'x' ? 'y' : 'x',
        extrem = model.planBounds[ortho].map((v) => v - g.center[ortho]);
      const sa = N.atPeriod(used[axis], spectrum).sa,
        vs = sa * model.totalWeight,
        k = used[axis] <= 0.5 ? 1 : used[axis] >= 2.5 ? 2 : 0.75 + 0.5 * used[axis];
      const weights = model.floorMass.map((v, i) => v.w * ((i + 1) * p.storyHeight) ** k),
        sum = weights.reduce((a, v) => a + v, 0),
        forces = weights.map((v) => (v / sum) * vs);
      lateral[axis] = [-1, 1].map((sign) => model.lateral(forces, axis, sign));
      let shear = 0;
      storeys[axis] = Array(p.floors);
      for (let i = p.floors - 1; i >= 0; i--) {
        shear += forces[i];
        const vertical = (p.floors - i) * gravityPerFloor,
          stability = [],
          torsion = [];
        let drift = 0,
          ax = 1;
        for (const [index, caseData] of lateral[axis].entries()) {
          const o = i * model.per,
            u = caseData.u,
            prev = i ? o - model.per : -1,
            ix = axis === 'x' ? 0 : 1;
          const du = u[o + ix] - (i ? u[prev + ix] : 0),
            dr = u[o + 2] - (i ? u[prev + 2] : 0),
            theta = u[o + 2];
          const { cmDrift, cmDisplacement } = centerMotion(u, i, model, g, axis);
          stability.push(pDelta(vertical, shear, p.storyHeight, cmDrift, cmDisplacement));
          const drifts = extrem.map((v) => Math.abs(du + (axis === 'x' ? -dr : dr) * v));
          drift = Math.max(drift, ...drifts);
          const avg = (drifts[0] + drifts[1]) / 2;
          torsion.push({ ratio: avg > 1e-12 ? Math.max(...drifts) / avg : 1, drifts, index });
          const disp = extrem.map((v) => Math.abs(u[o + ix] + (axis === 'x' ? -theta : theta) * v)),
            dav = (disp[0] + disp[1]) / 2;
          if (dav > 1e-12) ax = Math.max(ax, Math.min(3, (Math.max(...disp) / (1.2 * dav)) ** 2));
        }
        storeys[axis][i] = {
          floor: i + 1,
          height: (i + 1) * p.storyHeight,
          w: model.floorMass[i].w,
          force: forces[i],
          shear,
          drift: drift / p.storyHeight,
          q: Math.max(...stability.map((entry) => entry.q)),
          vertical,
          stability,
          ax,
          torsion,
        };
      }
    }
    let secondOrder;
    if (includeSecondOrder) {
      const analysis = model.secondOrderLateral([...lateral.x, ...lateral.y]);
      secondOrder = { status: analysis.status };
      if (analysis.status === 'solved') {
        for (const [axis, start] of [
          ['x', 0],
          ['y', 2],
        ]) {
          secondOrder[axis] = storeys[axis].map((_, i) =>
            analysis.responses
              .slice(start, start + 2)
              .map(({ u }) => centerMotion(u, i, model, g, axis)),
          );
        }
      }
    }
    const column = model.elements.find(
        (e) => e.kind === 'column' && e.b.floor === p.selectedFloor && e.b.id === p.selectedColumn,
      ),
      upper = model.elements.find(
        (e) => e.kind === 'column' && e.a.floor === p.selectedFloor && e.a.id === p.selectedColumn,
      );
    function bases(e, end) {
      return {
        gravity: model.solutions.map((u, i) => model.actions(e, u, i, end)),
        ex: lateral.x.map((v) => model.actions(e, v.u, -1, end)),
        ey: lateral.y.map((v) => model.actions(e, v.u, -1, end)),
      };
    }
    const basesEnds = [bases(column, 0), bases(column, 1)],
      upperBase = upper ? bases(upper, 0) : null;
    const patterns = F.livePatterns;
    const schedules = F.gravityCases.map((c) => ({ ...c, sx: 0, sy: 0, tx: 0, ty: 0 }));
    for (const major of ['X', 'Y'])
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          for (let tx = 0; tx < 2; tx++)
            for (let ty = 0; ty < 2; ty++) {
              const a = major === 'X' ? sx : 0.3 * sx,
                b = major === 'Y' ? sy : 0.3 * sy;
              patterns.forEach((name, i) =>
                schedules.push({
                  id: `E-${major}-${sx}-${sy}-${tx}-${ty}-${i}`,
                  fd: 1.2,
                  fl: 1,
                  pattern: i,
                  sx: a,
                  sy: b,
                  tx,
                  ty,
                  family: '1.2D+L+E',
                  reference: 'B.2.4-5',
                }),
              );
              schedules.push({
                id: `E09-${major}-${sx}-${sy}-${tx}-${ty}`,
                fd: 0.9,
                fl: 0,
                pattern: 0,
                sx: a,
                sy: b,
                tx,
                ty,
                family: '0.9D+E',
                reference: 'B.2.4-7',
              });
            }
    function vector(base, c, r, omega = 1) {
      const grav = base.gravity[0],
        live = base.gravity[c.pattern + 1];
      return grav.map(
        (v, i) =>
          c.fd * v +
          c.fl * live[i] +
          (omega * (c.sx * base.ex[c.tx][i] + c.sy * base.ey[c.ty][i])) / r,
      );
    }
    function moments(sf, pu) {
      const contour = S.cut(sf, pu);
      return contour ? [S.radius(contour, 1, 0), S.radius(contour, 0, 1)] : null;
    }
    const node = g.nodes.find((v) => v.id === p.selectedColumn);
    const faceMoments = jointBeamCapacities(p, g, node);
    const regimes = {};
    for (const regime of ['DMO', 'DES']) {
      const r = (regime === 'DMO' ? p.r0DMO : p.r0DES) * p.phiA * p.phiP * p.phiR,
        detail = S.detailing(p, regime, steel),
        cases = [];
      let shearByCapacity = [0, 0],
        shearOmega = [0, 0],
        maxShear = [0, 0],
        jointMin = [Infinity, Infinity],
        capacityAvailable = true;
      for (const c of schedules) {
        const ds = basesEnds.map((base) => vector(base, c, r));
        ds.forEach((d, end) => {
          const u = S.utilization(design, d);
          cases.push({
            ...c,
            patternName: patterns[c.pattern][0],
            end: end ? 'Superior' : 'Inferior',
            d,
            ratio: u.ratio,
            axial: u.axial,
          });
          for (let j = 0; j < 2; j++) {
            maxShear[j] = Math.max(maxShear[j], Math.abs(d[j + 3]));
            shearOmega[j] = Math.max(
              shearOmega[j],
              Math.abs(vector(basesEnds[end], c, r, p.omega)[j + 3]),
            );
          }
        });
        const caps = ds.map((d) => moments(regime === 'DES' ? probable : nominal, d[0]));
        if (caps.every(Boolean))
          for (let j = 0; j < 2; j++) {
            const m = j === 0 ? 1 : 0;
            shearByCapacity[j] = Math.max(
              shearByCapacity[j],
              (caps[0][m] + caps[1][m]) / (detail.clearLength / 1000),
            );
          }
        else capacityAvailable = false;
        const below = moments(nominal, ds[1][0]),
          above = upperBase ? moments(nominal, vector(upperBase, c, r)[0]) : [0, 0];
        if (below && above)
          for (let j = 0; j < 2; j++) jointMin[j] = Math.min(jointMin[j], below[j] + above[j]);
        else jointMin = [NaN, NaN];
      }
      cases.sort((a, b) => {
        const score = (c) =>
          Number.isFinite(c.ratio) ? Math.max(c.ratio, c.axial) : 1e6 + c.axial;
        return score(b) - score(a);
      });
      const ve = capacityAvailable
        ? shearByCapacity.map((v, j) =>
            Math.max(maxShear[j], regime === 'DES' ? v : Math.min(v, shearOmega[j])),
          )
        : [null, null];
      const spacing = Math.max(p.section.sEnd, p.section.sMid);
      const shearResistance = [
        (0.6 * detail.avX * p.fyt * detail.dX) / spacing / 1000,
        (0.6 * detail.avY * p.fyt * detail.dY) / spacing / 1000,
      ];
      const joint = {};
      for (const [axis, index] of [
        ['x', 1],
        ['y', 0],
      ]) {
        const faces = faceMoments[axis];
        const left = faces.find((face) => face.side === 'left');
        const right = faces.find((face) => face.side === 'right');
        const complete =
          faces.length > 0 &&
          faces.every((face) => face.positive !== null && face.negative !== null);
        const beamSum = complete
          ? Math.max(
              (left?.positive ?? 0) + (right?.negative ?? 0),
              (left?.negative ?? 0) + (right?.positive ?? 0),
            )
          : null;
        joint[axis] = {
          left: Boolean(left),
          right: Boolean(right),
          columnSum: Number.isFinite(jointMin[index]) ? jointMin[index] : null,
          beamSum,
          ratio:
            complete && Number.isFinite(jointMin[index]) && beamSum > 0
              ? jointMin[index] / (1.2 * beamSum)
              : null,
        };
      }
      regimes[regime] = {
        r,
        cases,
        governing: cases[0],
        detail,
        ve,
        shearResistance,
        maxShear,
        joint,
      };
    }
    const hazard = N.hazard(p.site.aa, p.site.av),
      configuration = irregularities.assess(p, g, storeys, hazard, periods, spectrum.tc),
      fheAllowed = ['low', 'intermediate', 'small', 'regular'].includes(configuration.method);
    const issues = [];
    if (!fheAllowed)
      issues.push(
        'Aplicabilidad FHE: caso fuera de la comprobación de elegibilidad implementada (A.3.4.2).',
      );
    if (Object.values(p.assumptions).some((v) => !v))
      issues.push('Registro de hipótesis: confirmación incompleta.');
    const maxAx = Math.max(
      ...Object.values(storeys)
        .flat()
        .map((v) => v.ax),
    );
    if (maxAx > 1.001)
      issues.push(
        `Torsión accidental: Ax estimado = ${maxAx.toFixed(2)}; esfuerzos calculados con Ax = 1, sin amplificación adicional.`,
      );
    issues.push(
      'Modelo del pórtico de primer orden. Esbeltez local, durabilidad y anclajes quedan fuera de su alcance.',
    );
    if (configuration.plan.corner || configuration.plan.complex)
      issues.push(
        'Planta con entrantes; diafragma idealizado como rígido, sin verificación de flexibilidad en su plano.',
      );
    return {
      project: p,
      hazard,
      geometry: g,
      steel,
      periods,
      used,
      ta,
      cu,
      weight: model.totalWeight,
      gravity: model.gravity,
      ...(includeBeamEnds && { beamEnds: model.beamEnds(lateral), beamSchedules: schedules }),
      faceMoments,
      spectrum,
      storeys,
      ...(includeSecondOrder && { secondOrder }),
      ...(includeModal && { modal }),
      regimes,
      checks: model.checks,
      configuration,
      issues,
      fheAllowed,
      maxAx,
      interaction: {
        diagrams: { x: S.diagram(design, 'x'), y: S.diagram(design, 'y') },
        curves: [design.curves[24], design.curves[0]],
        pmax: design.pmax,
        pmin: design.pmin,
      },
      sectionSurface: design,
    };
  }
  const api = Object.freeze({ analyze, pDelta, periodLimit });
  root.EspectraBuilding = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
