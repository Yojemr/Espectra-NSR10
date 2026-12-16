import * as T from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

function concrete(group, geometry, mode, y = 0) {
  const surface = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      color: 0xa7a8a4,
      roughness: 0.9,
      side: T.DoubleSide,
      transparent: mode === 'transparent',
      opacity: mode === 'transparent' ? 0.22 : 1,
      depthWrite: mode !== 'transparent',
    }),
  );
  surface.position.y = y;
  surface.renderOrder = mode === 'transparent' ? 2 : 0;
  group.add(surface);
  return surface;
}

function footing(group, { data, steel }, mode) {
  const { b, l, h, cx, cy, cover } = data;
  const columnHeight = Math.max(cx, cy) * 1.35;
  concrete(group, new T.BoxGeometry(b, h, l), mode, h / 2);
  concrete(group, new T.BoxGeometry(cx, columnHeight, cy), mode, h + columnHeight / 2);
  const material = new T.MeshStandardMaterial({
    color: 0xb86b31,
    metalness: 0.35,
    roughness: 0.57,
  });
  steel.forEach(({ count, spacing, diameter, d }, axis) => {
    const rod = new T.CylinderGeometry(
      diameter / 2000,
      diameter / 2000,
      (axis ? l : b) - cover / 500,
      10,
    );
    rod.rotateZ(Math.PI / 2);
    if (axis) rod.rotateY(Math.PI / 2);
    const grid = new T.InstancedMesh(rod, material, count);
    for (let i = 0; i < count; i++) {
      const offset = ((i - (count - 1) / 2) * spacing) / 1000;
      grid.setMatrixAt(
        i,
        new T.Matrix4().makeTranslation(axis ? offset : 0, h - d / 1000, axis ? 0 : -offset),
      );
    }
    grid.visible = mode === 'transparent';
    group.add(grid);
  });
  return { height: h + columnHeight, width: Math.max(b, l) };
}

function pier(group, { data, result }, mode) {
  const shaftLength = data.length ?? data.shaft;
  const { bore, height, taper, baseExtension } = result;
  const width = data.tip;
  const total = shaftLength + height;
  const radius = width / 2;
  const shaftRadius = data.shaft / 2;
  const bevelStart = data.rim + baseExtension;
  const profile = [
    [0, 0],
    [radius, 0],
    [radius, bevelStart],
    [shaftRadius, bevelStart + taper],
    [shaftRadius, total],
    [bore / 2, total],
    [bore / 2, height],
    [0, height],
  ].map(([x, y]) => new T.Vector2(x, y));
  const cut = mode === 'cut';
  for (let i = 1; i < profile.length; i++) {
    const edge = [profile[i - 1], profile[i]];
    if (edge.every((point) => point.x === 0)) continue;
    concrete(
      group,
      new T.LatheGeometry(edge, 80, cut ? Math.PI / 2 : 0, cut ? 1.5 * Math.PI : 2 * Math.PI),
      mode,
    );
  }
  if (cut) {
    for (const rotation of [0, Math.PI / 2]) {
      const face = concrete(group, new T.ShapeGeometry(new T.Shape(profile)), mode);
      face.rotation.y = -rotation;
    }
  }
  return { width, height: total };
}

function create(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x212930);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute(
    'aria-label',
    'Modelo 3D. Flechas para girar, más y menos para acercar o alejar, Inicio para encuadrar.',
  );
  host.replaceChildren(canvas);
  const scene = new T.Scene();
  const model = new T.Group();
  const camera = new T.PerspectiveCamera(36, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.zoomToCursor = true;
  scene.add(model, new T.HemisphereLight(0xf0f5ff, 0x6c665b, 2.55));
  const light = new T.DirectionalLight(0xfff2dd, 3);
  light.position.set(4, 8, 5);
  scene.add(light);
  let dimensions;
  let needsFit = true;

  function render() {
    if (host.clientWidth && host.clientHeight && dimensions) renderer.render(scene, camera);
  }

  function fit() {
    if (!dimensions) return;
    const { width, height } = dimensions;
    const radius = Math.hypot(width / Math.SQRT2, height / 2);
    const halfVertical = T.MathUtils.degToRad(camera.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
    const distance = (radius / Math.sin(Math.min(halfHorizontal, halfVertical))) * 1.08;
    controls.target.set(0, height / 2, 0);
    camera.position.copy(controls.target).add(new T.Vector3(1.2, 0.82, 1.45).setLength(distance));
    camera.near = distance / 1000;
    camera.far = distance * 8;
    camera.updateProjectionMatrix();
    controls.minDistance = distance / 12;
    controls.maxDistance = distance * 3;
    controls.update();
    render();
  }

  new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    const aspect = host.clientWidth / host.clientHeight;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    const changed = Math.abs(aspect - camera.aspect) > 0.1;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (changed) fit();
    render();
  }).observe(host);
  controls.addEventListener('change', render);
  canvas.addEventListener('keydown', (event) => {
    const turn = {
      ArrowLeft: [-0.12, 0],
      ArrowRight: [0.12, 0],
      ArrowUp: [0, -0.12],
      ArrowDown: [0, 0.12],
    }[event.key];
    const offset = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (turn) {
      offset.theta += turn[0];
      offset.phi += turn[1];
      offset.makeSafe();
    } else if (event.key === '+' || event.key === '=') offset.radius *= 0.88;
    else if (event.key === '-') offset.radius /= 0.88;
    else if (event.key === 'Home') {
      event.preventDefault();
      fit();
      return;
    } else return;
    event.preventDefault();
    camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(offset));
    controls.update();
  });
  canvas.addEventListener('webglcontextrestored', render);
  return {
    fit,
    update(spec, mode) {
      const geometries = new Set(),
        materials = new Set();
      model.traverse((item) => {
        if (item.geometry) geometries.add(item.geometry);
        if (item.material) materials.add(item.material);
        if (item.isInstancedMesh) item.dispose();
      });
      geometries.forEach((item) => item.dispose());
      materials.forEach((item) => item.dispose());
      model.clear();
      const next = (spec.kind === 'pier' ? pier : footing)(model, spec, mode);
      if (dimensions?.height !== next.height || dimensions?.width !== next.width) needsFit = true;
      dimensions = next;
      if (needsFit) fit();
      needsFit = false;
      render();
    },
  };
}

for (const section of document.querySelectorAll('[data-foundation-view]')) {
  const host = section.querySelector('.foundation-canvas');
  const mode = section.querySelector('select');
  const open = section.querySelector('[data-view-open]');
  const reset = section.querySelector('[data-view-reset]');
  const status = section.querySelector('[data-view-status]');
  let viewer;
  function update() {
    if (viewer && section.foundationModel) viewer.update(section.foundationModel, mode.value);
  }
  open.addEventListener('click', () => {
    if (!section.foundationModel || viewer) return;
    try {
      host.hidden = false;
      viewer = create(host);
      update();
      mode.disabled = reset.disabled = false;
      open.hidden = true;
      status.textContent = 'Arrastra para girar. Usa la rueda o dos dedos para cambiar el zoom.';
    } catch {
      host.hidden = true;
      status.textContent = 'Vista 3D no disponible en este navegador.';
    }
  });
  reset.addEventListener('click', () => viewer?.fit());
  mode.addEventListener('change', update);
  section.addEventListener('foundation-model', update);
}
