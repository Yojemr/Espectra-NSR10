'use strict';
importScripts(
  '../data/municipios.js?v=0.6.0',
  'engine.js?v=0.6.0',
  'project.js?v=0.6.0',
  'frame.js?v=0.6.0',
  'reinforcement.js?v=0.6.0',
  'section.js?v=0.6.0',
  'beam-flexure.js?v=0.6.0',
  'building.js?v=0.6.0',
);
self.onmessage = ({ data }) => {
  try {
    const result = EspectraBuilding.analyze(data.project, {
      includeBeamEnds: data.includeBeamEnds === true,
    });
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({ id: data.id, error: error.message });
  }
};
