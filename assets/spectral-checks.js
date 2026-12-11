(function (root) {
  'use strict';

  const axes = ['x', 'y'];
  const fields = [
    'site',
    'floors',
    'storyHeight',
    'x',
    'y',
    'omitted',
    'fc',
    'gamma',
    'poisson',
    'dead',
    'live',
    'seismicLive',
    'slabEquivalent',
    'beamB',
    'beamH',
    'columnFactor',
    'beamFactor',
  ];
  const components = [
    'Axial N',
    'Cortante Vy',
    'Cortante Vz',
    'Torsión T',
    'Momento My',
    'Momento Mz',
  ];
  const fingerprint = (project) =>
    JSON.stringify([...fields.map((key) => project[key]), project.section.b, project.section.h]);
  const recipeKey = 'espectra.spectral.recipe.v1';

  function saveRecipe(project, recipe) {
    try {
      if (recipe)
        sessionStorage.setItem(recipeKey, JSON.stringify({ ...recipe, key: fingerprint(project) }));
      else sessionStorage.removeItem(recipeKey);
    } catch {}
  }

  function readRecipe(project) {
    try {
      const record = JSON.parse(sessionStorage.getItem(recipeKey));
      return record?.key === fingerprint(project) ? record : null;
    } catch {
      return null;
    }
  }

  function adjustment(configuration) {
    if (configuration.criteria.some(({ state }) => state === 'detected'))
      return { threshold: 90, basis: 'Irregularidad detectada' };
    if (
      configuration.criteria.some(({ state, review }) => review && !['clear', 'na'].includes(state))
    )
      return { threshold: 90, basis: 'Supuesto conservador con clasificación parcial' };
    return { threshold: 80, basis: 'Configuración regular según los criterios evaluados' };
  }

  function driftReview(spectral, storeys, configuration, flexible, firstOrderFactor = 1) {
    const { threshold, basis } = adjustment(configuration);
    const limit = 0.01;
    const torsional =
      !flexible &&
      configuration.criteria.some(
        ({ code, state }) => ['1aP', '1bP'].includes(code) && state !== 'clear' && state !== 'na',
      );
    if (!spectral.sufficient) return { status: 'coverage', threshold, basis, limit, floors: [] };
    const floors = spectral.results.x.floors.map((_, i) => {
      const details = Object.fromEntries(
        axes.map((axis) => {
          const { floors, factors } = spectral.results[axis];
          const { vertical, shear } = storeys[axis][i];
          const adjusted = floors[i].centerDrift * factors[threshold];
          return [axis, { drift: adjusted, q: (vertical * adjusted) / shear }];
        }),
      );
      const axis = details.x.drift >= details.y.drift ? 'X' : 'Y';
      const comparison = Math.max(details.x.drift, details.y.drift) * firstOrderFactor;
      const q = Math.max(details.x.q, details.y.q);
      const status =
        q > 0.3
          ? 'unstable'
          : torsional
            ? 'torsion'
            : q > 0.1
              ? 'pdelta'
              : comparison > limit
                ? 'over'
                : 'within';
      return {
        floor: i + 1,
        axis,
        details,
        q,
        comparison,
        above: comparison > limit && !torsional,
        status,
      };
    });
    return { status: 'calculated', threshold, basis, limit, torsional, floors };
  }

  function endEnvelopes(spectral, member, end, r, threshold) {
    if (
      !spectral.sufficient ||
      !spectral.gravity ||
      ![0, 1].includes(end) ||
      !Number.isInteger(member) ||
      !spectral.members[member] ||
      !(r > 0) ||
      ![80, 90].includes(threshold)
    )
      throw new Error(
        'Se requieren la respuesta modal, un extremo válido y un coeficiente R positivo.',
      );
    return components.map((label, i) => {
      const component = end * 6 + i;
      const effects = axes.map(
        (axis) =>
          (spectral.results[axis].ends[member][component] *
            spectral.results[axis].factors[threshold]) /
          r,
      );
      const e = Math.hypot(...effects);
      const d = spectral.gravity[0][member][component];
      const live = spectral.patterns.map((name, j) => ({
        name,
        gravity: 1.2 * d + spectral.gravity[j + 1][member][component],
      }));
      const lower = live.reduce((a, b) => (a.gravity <= b.gravity ? a : b));
      const upper = live.reduce((a, b) => (a.gravity >= b.gravity ? a : b));
      return {
        label,
        unit: i < 3 ? 'kN' : 'kN·m',
        e,
        withLive: {
          min: lower.gravity - e,
          max: upper.gravity + e,
          minCase: lower.name,
          maxCase: upper.name,
        },
        deadOnly: { min: 0.9 * d - e, max: 0.9 * d + e },
      };
    });
  }

  const api = Object.freeze({ saveRecipe, readRecipe, adjustment, driftReview, endEnvelopes });
  root.EspectraSpectralChecks = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
