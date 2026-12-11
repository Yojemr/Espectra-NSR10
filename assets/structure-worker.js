'use strict';
importScripts(
  '../data/municipios.js?v=0.6.0',
  'engine.js?v=0.6.0',
  'project.js?v=0.6.0',
  'frame.js?v=0.6.0-pdelta-modal',
  'reinforcement.js?v=0.6.0',
  'section.js?v=0.6.0',
  'beam-flexure.js?v=0.6.0',
  'irregularities.js?v=0.6.0-configuracion',
  'modal.js?v=0.6.0-pdelta-modal',
  'diaphragm.js?v=0.6.0-pdelta-modal',
  'spectral-response.js?v=0.6.0-pdelta-modal',
  'building.js?v=0.6.0-diafragma',
);
self.onmessage = ({ data }) => {
  try {
    if (['flexible-diaphragm', 'spectral-response', 'spectral-second-order'].includes(data.kind)) {
      const project = EspectraProject.validate(data.project);
      const geometry = EspectraProject.geometry(project);
      const frame = EspectraFrame.build(project, geometry);
      const spectrum = NSR.parameters({ ...project.site, higher: false });
      const { ta, cu } = EspectraBuilding.periodLimit(project, spectrum);
      const spatial = data.kind !== 'flexible-diaphragm';
      const secondOrder = data.kind === 'spectral-second-order';
      const gravity = spatial && data.includeGravity === true;
      const flexible = !spatial || data.model === 'flexible';
      const tangent = secondOrder && !flexible ? frame.modalTangent() : null;
      const modal =
        secondOrder && !flexible && !tangent
          ? { nonPositive: true }
          : flexible
            ? EspectraDiaphragm.analyze(
                project,
                geometry,
                frame,
                spectrum,
                ta * cu,
                data.properties,
                spatial,
                gravity,
                secondOrder,
                secondOrder ? data.count : 0,
              )
            : EspectraModal.analyze(frame, geometry, spectrum, ta * cu, spatial, tangent);
      if (modal.nonPositive) {
        self.postMessage({ result: { status: 'nonPositive' } });
        return;
      }
      const count = secondOrder
        ? Math.min(modal.modes.length, Math.max(data.count, modal.selected))
        : data.count;
      const result = spatial
        ? EspectraSpectralResponse.spatial(
            project,
            geometry,
            frame,
            modal,
            count,
            flexible,
            gravity,
          )
        : modal;
      self.postMessage({ result });
      return;
    }
    const result = EspectraBuilding.analyze(data.project, {
      includeBeamEnds: data.includeBeamEnds === true,
      includeSecondOrder: data.includeSecondOrder === true,
      includeModal: data.includeModal === true,
    });
    result.siteName = NSR_CATALOG.records.find(
      ({ code }) => code === result.project.site.code,
    )?.name;
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({ id: data.id, error: error.message });
  }
};
