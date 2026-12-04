(function (root) {
  'use strict';
  const groups = ['top', 'bottom'];

  function context(project, beam, node) {
    const saved = root.EspectraBeamFlexure.savedFace(project, beam, node);
    if (!saved?.capacity) return null;
    const { record } = saved;
    const depth = beam.a.y === beam.b.y ? project.section.b : project.section.h;
    const { cover } = project.section;
    const core = depth - 2 * cover;
    const bars = Object.fromEntries(groups.map((group) => [group, record[group].bar]));
    const basis = JSON.stringify([
      depth,
      cover,
      project.beamB,
      project.beamH,
      project.fy,
      project.fc,
      record.cover,
      record.tie,
      record.top,
      record.bottom,
    ]);
    return { depth, core, cover, bars, basis };
  }

  function groupChecks({ fc, fy }, context, bar, input) {
    const [db] = root.EspectraProject.BARS[bar];
    const baseHook = Math.max(8 * db, 150, (fy * db) / (5.4 * Math.sqrt(fc)));
    const check = (id, provided, required) => ({
      id,
      provided,
      required,
      pass: provided === null || required === null ? null : provided >= required - 1e-9,
    });
    if (input.type === 'through') return [check('through', context.depth, 20 * db)];
    const dc = input.compression ?? null;
    const compression = check(
      'compression',
      dc,
      Math.max(200, (0.24 * fy * db) / Math.min(Math.sqrt(fc), 8.3), 0.043 * fy * db),
    );
    const placement = {
      id: input.type === 'hook' ? 'hook-placement' : 'straight-placement',
      provided: input.placement,
      required: null,
      pass: input.placement === null ? null : input.placement,
    };
    if (input.type === 'hook') {
      if (input.length !== null && input.length > context.depth - context.cover + 1e-9)
        throw new Error(
          'La longitud hasta la tangente del gancho supera el espacio de la columna hasta el núcleo.',
        );
      const straightLimit =
        input.length === null
          ? context.depth - context.cover
          : input.length - (input.bend === null ? 0 : input.bend / 2 + db);
      if (dc !== null && dc > straightLimit + 1e-9)
        throw new Error(
          'La longitud recta en compresión supera el tramo disponible antes del doblez.',
        );
      return [
        check('hook', input.length, baseHook),
        check('bend', input.bend, (bar >= 9 ? 8 : 6) * db),
        check('tail', input.tail, 12 * db),
        placement,
        compression,
      ];
    }
    if (input.type !== 'straight') return [];
    if (dc !== null && input.length !== null && dc > input.length + 1e-9)
      throw new Error('La longitud en compresión supera la longitud recta disponible.');
    const inside = input.inside;
    if (
      inside !== null &&
      (inside > context.core + 1e-9 || (input.length !== null && inside > input.length + 1e-9))
    )
      throw new Error(
        'La longitud dentro del núcleo no puede superar la dimensión confinada ni la longitud disponible.',
      );
    const factor = input.pour === null ? null : input.pour <= 300 ? 2.5 : 3.25;
    const base = factor === null ? null : factor * baseHook;
    const required =
      base === null || inside === null ? null : base + 0.6 * Math.max(0, base - inside);
    return [check('straight', input.length, required), placement, compression];
  }

  function verify(project, context, input) {
    return Object.fromEntries(
      groups.map((group) => {
        try {
          const checks = groupChecks(project, context, context.bars[group], input[group]);
          return [
            group,
            {
              checks: checks.map((check) => ({
                ...check,
                pass: input.confirmed ? check.pass : null,
              })),
              error: '',
            },
          ];
        } catch (error) {
          return [group, { checks: [], error: error.message }];
        }
      }),
    );
  }

  const api = Object.freeze({ context, verify });
  root.EspectraBeamAnchorage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
