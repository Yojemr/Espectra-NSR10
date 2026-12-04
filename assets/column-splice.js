(function (root) {
  'use strict';

  function context(result, node, regime) {
    const p = result.project;
    const detail = result.regimes[regime].detail;
    const basis = JSON.stringify([
      node.x,
      node.y,
      p.x,
      p.y,
      p.omitted,
      p.floors,
      p.storyHeight,
      p.beamB,
      p.beamH,
      p.section,
      p.fc,
      p.fy,
      p.fyt,
      p.es,
      p.gamma,
      p.poisson,
      p.dead,
      p.live,
      p.seismicLive,
      p.slabEquivalent,
      p.columnFactor,
      p.beamFactor,
      p.site,
      p.phiA,
      p.phiP,
      p.phiR,
      p.r0DMO,
      p.r0DES,
      p.omega,
      p.assumptions,
    ]);
    return {
      basis,
      span: detail.clearLength,
      bar: p.section.bar,
      hx: detail.hx,
      spacingLimit: detail.endLimit,
    };
  }

  function verify(project, section, input) {
    const { span, bar, hx, spacingLimit } = section;
    const { fc, fy } = project;
    const { start, length } = input;
    const [diameter] = root.EspectraProject.BARS[bar];
    const des = input.regime === 'DES';
    const compression = !des && input.demand === 'compression';
    const confirmed = input.confirmed && input.basis === section.basis;
    const development = compression
      ? null
      : root.EspectraRebar.tensionDevelopmentOtherCases(fy, fc, bar, diameter);
    const baseCompressionLap = Math.max(300, (fy <= 420 ? 0.071 * fy : 0.13 * fy - 24) * diameter);
    const lap = compression
      ? baseCompressionLap * (fc < 21 ? 4 / 3 : 1)
      : Math.max(300, 1.3 * development);
    const exclusion = des ? span / 4 : 0;
    const allowed = [exclusion, span - exclusion];
    const finish = start === null || length === null ? null : start + length;
    const placed =
      finish === null ? null : start >= allowed[0] - 1e-9 && finish <= allowed[1] + 1e-9;
    const check = (id, provided, required, pass) => ({
      id,
      provided,
      required,
      pass: confirmed ? pass : null,
    });
    const checks = [
      check(
        'length',
        length,
        lap,
        length === null || (compression && !input.compressionConfirmed)
          ? null
          : length >= lap - 1e-9,
      ),
      check('location', finish === null ? null : [start, finish], allowed, placed),
    ];
    if (des)
      checks.push(
        check('hoops', input.closedHoops, true, input.closedHoops),
        check('hx', hx, 350, hx <= 350 + 1e-9),
        check(
          'spacing',
          input.spacing,
          spacingLimit,
          input.spacing === null ? null : input.spacing <= spacingLimit + 1e-9,
        ),
      );
    return {
      lap,
      allowed,
      finish,
      checks,
      fits: lap <= allowed[1] - allowed[0] + 1e-9,
    };
  }

  const api = Object.freeze({ context, verify });
  root.EspectraColumnSplice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
