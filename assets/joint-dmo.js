(function (root) {
  'use strict';

  function check(project, input) {
    const { b, h, bar, tie, legsX, legsY } = project.section;
    const { fc, fyt, beamH } = project;
    const { BARS } = root.EspectraProject;
    const { confirmsDetail, spacing, depth, axes, source } = input;
    const [dt, area] = BARS[tie];
    const db = BARS[bar][0];
    const minTie = bar >= 11 ? 4 : 3;
    const connectionDepth = beamH * 1000;
    const tieSpacingLimit = Math.min(16 * db, 48 * dt, b, h);
    const spacingKnown = Number.isFinite(spacing) && spacing >= 1 && spacing <= 2000;
    const phi = 0.6;
    const c = Math.min(Math.sqrt(fc), 8.3);
    const minimum = Math.max(0.062 * Math.sqrt(fc), 0.35);
    const directions = [
      ['x', h, b, legsX],
      ['y', b, h, legsY],
    ].map(([axis, bw, height, legs]) => {
      const av = legs * area;
      const areaMin = spacingKnown ? (minimum * bw * spacing) / fyt : null;
      const { vu, d } = axes[axis];
      const validDepth = d === null || (Number.isFinite(d) && d >= 1 && d < height);
      const hasCapacity = confirmsDetail && spacingKnown && d !== null && validDepth;
      const nominal = hasCapacity ? (av * fyt * d) / spacing / 1000 : null;
      const strength =
        nominal === null ? null : phi * Math.min(nominal, (0.66 * c * bw * d) / 1000);
      const comparison =
        strength !== null && source && Number.isFinite(vu) && vu >= 0 && vu <= 100000;
      const requiredVs = comparison ? vu / phi : 0;
      const highShear = hasCapacity && Math.max(nominal, requiredVs) > (0.33 * c * bw * d) / 1000;
      const spacingLimit = hasCapacity ? Math.min(d / 2, 600) / (highShear ? 2 : 1) : null;
      const spacingPass = spacingLimit === null ? null : spacing <= spacingLimit;
      return {
        axis,
        bw,
        height,
        av,
        areaMin,
        areaPass: confirmsDetail && areaMin !== null ? av >= areaMin : null,
        vu,
        d,
        validDepth,
        strength,
        ratio: comparison ? vu / strength : null,
        spacingLimit,
        spacingPass,
      };
    });
    return {
      directions,
      minTie,
      tiePass: confirmsDetail ? tie >= minTie : null,
      connectionDepth,
      depthPass:
        confirmsDetail && Number.isFinite(depth) && depth >= 1 && depth <= 2000
          ? depth >= connectionDepth
          : null,
      tieSpacingLimit,
      tieSpacingPass: confirmsDetail && spacingKnown ? spacing <= tieSpacingLimit : null,
    };
  }

  const api = Object.freeze({ check });
  root.EspectraJointDMO = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
