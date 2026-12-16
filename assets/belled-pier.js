(function (root) {
  'use strict';

  const circle = (diameter) => (Math.PI / 4) * diameter ** 2;
  const theoreticalDiameter = (load, pressure) => Math.sqrt((4 * load) / (Math.PI * pressure));

  function analyze(data) {
    const {
      load,
      adjustment,
      pressure,
      factor,
      shaft,
      wall,
      tip,
      length,
      rim,
      angle,
      lower,
      fc,
      ductility,
      dead,
      live,
      seismic,
      bar,
    } = data;
    if (
      [load, pressure, shaft, tip, rim, fc].some(
        (value) => !Number.isFinite(value) || value <= 0,
      ) ||
      !Number.isFinite(adjustment) ||
      load + adjustment <= 0 ||
      !Number.isFinite(factor) ||
      factor < 1 ||
      !Number.isFinite(angle) ||
      angle <= 0 ||
      angle >= 90 ||
      !Number.isFinite(lower) ||
      lower < 0 ||
      tip <= shaft ||
      (wall !== null && (!Number.isFinite(wall) || wall <= 0 || 2 * wall >= shaft)) ||
      (length !== null && (!Number.isFinite(length) || length <= 0)) ||
      !['DMI', 'DMO', 'DES'].includes(ductility)
    )
      throw new Error(
        'Verifica las dimensiones, las cargas, el ángulo y la presión admisible de punta.',
      );

    const tipLoad = load + adjustment;
    const baseArea = circle(tip);
    const bore = wall === null ? 0 : shaft - 2 * wall;
    const shaftArea = circle(shaft) - circle(bore);
    const run = (tip - shaft) / 2;
    const taper = run * Math.tan((angle * Math.PI) / 180);
    const tension = 630 * Math.sqrt(fc);
    const teachingHeight = Math.sqrt((factor * pressure * run ** 2) / tension);
    const baseExtension = Math.max(0, teachingHeight - rim - taper, lower);
    const height = rim + taper + baseExtension;
    const bellVolume =
      (rim + baseExtension) * baseArea +
      (taper / 3) * (baseArea + circle(shaft) + Math.sqrt(baseArea * circle(shaft)));
    const totalLength = length === null ? null : length + height;
    const rho = ductility === 'DMI' ? 0.0025 : 0.005;
    const standardArea = 1e6 * rho * shaftArea;
    const limits = [
      ['C.15-2', dead === null || live === null ? null : dead + live, 0.25],
      ['C.15-3', dead === null || live === null ? null : 1.2 * dead + 1.6 * live, 0.35],
      ['C.15-4', [dead, live, seismic].includes(null) ? null : dead + live + 0.7 * seismic, 0.33],
      ['C.15-5', [dead, live, seismic].includes(null) ? null : 1.2 * dead + live + seismic, 0.35],
    ].map(([code, demand, multiplier]) => ({
      code,
      demand,
      capacity: multiplier * fc * 1000 * shaftArea,
    }));
    if (
      limits.some(({ demand }) => demand !== null && (!Number.isFinite(demand) || demand < 0)) ||
      [dead, live, seismic].some(
        (value) => value !== null && (!Number.isFinite(value) || value < 0),
      )
    )
      throw new Error('Ingresa D, L y |E| de compresión como magnitudes no negativas.');
    const dmi = ductility === 'DMI';
    const barData = root.EspectraProject.BARS[bar];
    if (!barData) throw new Error('Selecciona una barra longitudinal.');
    const [barDiameter, barArea] = barData;
    return {
      tipLoad,
      baseArea,
      bore,
      shaftArea,
      taper,
      teachingHeight,
      baseExtension,
      height,
      bellVolume,
      totalVolume: length === null ? null : bellVolume + length * shaftArea,
      straightDiameter: theoreticalDiameter(tipLoad, pressure),
      minimumTip: theoreticalDiameter(factor * tipLoad, pressure),
      workingPressure: tipLoad / baseArea,
      designPressure: (factor * tipLoad) / baseArea,
      limits,
      rho,
      standardArea,
      minimumBars: Math.max(4, Math.ceil(standardArea / barArea)),
      reinforcedLength:
        totalLength === null
          ? null
          : Math.min(totalLength, Math.max(dmi ? 4 : 6, totalLength * (dmi ? 1 / 3 : 1 / 2))),
      tieBar: dmi ? (shaft <= 0.5 ? 2 : 3) : shaft <= 0.75 ? 3 : 4,
      tieZone: dmi ? 0.6 : 1.2,
      tieMaximum: 16 * barDiameter,
      tieHeadMaximum: Math.min(dmi ? 100 : 75, 16 * barDiameter),
    };
  }

  root.EspectraBelledPier = Object.freeze({ analyze, theoreticalDiameter });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EspectraBelledPier;
})(typeof globalThis === 'undefined' ? this : globalThis);
