(function (root) {
  'use strict';

  function context(project, beam, anchorage) {
    const clear = root.EspectraBeamShear.zones(beam, project.section, 0, false)[0];
    return {
      span: (clear.b - clear.a) * 1000,
      depth: 1000 * project.beamH,
      basis: JSON.stringify([anchorage.basis, beam.length]),
      bars: anchorage.bars,
    };
  }

  function verify(project, section, input) {
    const { span, depth, bars } = section;
    const { start, length, pour, effectiveDepth, hoopSpacing } = input;
    const des = input.regime === 'DES';
    const intervals = [
      [start, -30000],
      [length, 1],
      [pour, 0],
    ];
    if (des) intervals.push([effectiveDepth, 1], [hoopSpacing, 1]);
    if (intervals.some(([v, min]) => v !== null && (!Number.isFinite(v) || v < min || v > 30000)))
      throw new Error('Hay una dimensión fuera del intervalo indicado en el formulario.');
    const exclusion = des ? 2 * depth : 0;
    const finish = start === null || length === null ? null : start + length;
    const bar = bars[input.layer];
    const [diameter] = root.EspectraProject.BARS[bar];
    const positionFactor = pour === null ? null : pour > 300 ? 1.3 : 1;
    const development =
      positionFactor === null
        ? null
        : root.EspectraRebar.tensionDevelopmentOtherCases(
            project.fy,
            project.fc,
            bar,
            diameter,
            positionFactor,
          );
    const lap = development === null ? null : Math.max(300, 1.3 * development);
    if (des && effectiveDepth !== null && effectiveDepth >= depth)
      throw new Error('El peralte efectivo d debe ser menor que la altura de la viga.');
    const spacingLimit = des && effectiveDepth !== null ? Math.min(effectiveDepth / 4, 100) : null;
    const checks = [
      {
        id: 'length',
        provided: length,
        required: lap,
        pass: length === null || lap === null ? null : length >= lap - 1e-9,
      },
      {
        id: 'location',
        provided: finish === null ? null : [start, finish],
        required: [exclusion, span - exclusion],
        pass:
          finish === null ? null : start >= exclusion - 1e-9 && finish <= span - exclusion + 1e-9,
      },
    ];
    if (des)
      checks.push(
        { id: 'yield', provided: input.awayFromYield, required: true, pass: input.awayFromYield },
        { id: 'hoops', provided: input.closedHoops, required: true, pass: input.closedHoops },
        {
          id: 'spacing',
          provided: hoopSpacing,
          required: spacingLimit,
          pass:
            hoopSpacing === null || spacingLimit === null
              ? null
              : hoopSpacing <= spacingLimit + 1e-9,
        },
      );
    return {
      exclusion,
      finish,
      development,
      noRoom: span - 2 * exclusion <= 0,
      checks: checks.map((entry) => ({ ...entry, pass: input.confirmed ? entry.pass : null })),
    };
  }

  const api = Object.freeze({ context, verify });
  root.EspectraBeamSplice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
