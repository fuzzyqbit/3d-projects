// The art viewer: the inventor on a lamplit workshop floor, with a picker for the action and the
// view. URL options: ?action=walk&t=0.4&view=three&turning=1&apron=%233b5a6a
// For screenshots, window.viewer.set({action, t, view, orbit: [x, y, z], target: [x, y, z]}) and
// window.viewer.shot(name) renders one frame and posts it as a PNG to a local receiver
// (?save=port, on 127.0.0.1; nothing else is sent anywhere).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { inventor, INVENTOR_ACTIONS } from './inventor.js';
import { setSurfaceRenderer, surfaceMaterial } from '../render/surfaces.js';
import { uvBox } from '../render/kit.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
setSurfaceRenderer(renderer, 'high');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f0b08);
scene.fog = new THREE.Fog(0x0f0b08, 9, 26);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotateSpeed = 1.2;

// A workshop round the figure for the skin, leather and eyes to reflect: warm walls, a window, lamps.
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(24, 10, 24), new THREE.MeshBasicMaterial({ color: 0x2a2018, side: THREE.BackSide })));
  const patch = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); env.add(m); };
  patch(-11.8, 4, -2, 0.1, 4, 6, 0xdfe8f2);
  patch(0, 4.9, 0, 6, 0.1, 6, 0x9a8a72);
  for (const x of [-5, 5]) patch(x, 3, -11.8, 0.6, 0.6, 0.1, 0xffc070);
  patch(0, -4.9, 0, 24, 0.1, 24, 0x3a2a1c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 0.7;
}
const floor = new THREE.Mesh(uvBox(14, 0.1, 14, 2.4), surfaceMaterial('planks'));
floor.position.y = -0.05; floor.receiveShadow = true;
scene.add(floor);
const wall = new THREE.Mesh(uvBox(0.3, 6, 14, 1.8), surfaceMaterial('brick'));
wall.position.set(-3.6, 3, 0); wall.receiveShadow = true;
scene.add(wall);

scene.add(new THREE.HemisphereLight(0xb8c4d0, 0x3a2a1c, 0.25));
// Daylight from a high window on the left; a warm lamp on the right; a cool rim behind.
const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
key.position.set(-3.2, 6, -3.8);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
scene.add(key);
const lamp = new THREE.PointLight(0xffb060, 8, 8, 2);
lamp.position.set(2.2, 2.2, 1.2);
scene.add(lamp);
const rim = new THREE.DirectionalLight(0xa8c0e0, 1.3);
rim.position.set(2.5, 3.5, 5);
scene.add(rim);

const state = {
  action: q.get('action') ?? 'idle', t: q.has('t') ? Number(q.get('t')) : null, view: q.get('view') ?? 'three',
  turning: q.get('turning') === '1', apron: q.get('apron') ?? undefined, stride: Number(q.get('stride') ?? 0),
};
let fig = inventor({ apron: state.apron });
fig.object3D.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
scene.add(fig.object3D);

const VIEWS = {
  front: { orbit: [0, 1.15, -4.6], target: [0, 0.95, 0] },
  three: { orbit: [2.6, 1.5, -3.6], target: [0, 0.95, 0] },
  side: { orbit: [4.4, 1.2, 0], target: [0, 0.95, 0] },
  back: { orbit: [-1.2, 1.7, 4.4], target: [0, 1.0, 0] },
  over: { orbit: [0.75, 1.95, 2.6], target: [0.1, 1.4, -2] },
  face: { orbit: [0.35, 1.68, -0.85], target: [0, 1.65, 0] },
  hands: { orbit: [0.9, 1.4, -1.2], target: [0, 0.95, -0.35] },
};
function placeCamera() {
  const v = VIEWS[state.view] ?? VIEWS.three;
  camera.position.set(...v.orbit);
  controls.target.set(...v.target);
  controls.update();
}
for (const a of INVENTOR_ACTIONS) $('action').add(new Option(a, a, false, a === state.action));
$('action').onchange = (e) => { state.action = e.target.value; start = performance.now(); };
$('view').value = state.view;
$('view').onchange = (e) => { state.view = e.target.value; placeCamera(); };
$('turning').checked = state.turning;
$('turning').onchange = (e) => { state.turning = e.target.checked; };

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
let start = performance.now();
function frame(once = false) {
  if (!once) requestAnimationFrame(() => frame());
  const t = state.t ?? (performance.now() - start) / 1000;
  fig.setPose(state.action, t, state.stride);
  if (state.turning) fig.object3D.rotation.y += 0.006;
  controls.update();
  renderer.render(scene, camera);
}

window.viewer = {
  set(opts) {
    Object.assign(state, opts);
    if (opts.view) placeCamera();
    if (opts.orbit) camera.position.set(...opts.orbit);
    if (opts.target) { controls.target.set(...opts.target); controls.update(); }
    if (opts.yaw !== undefined) fig.object3D.rotation.y = opts.yaw;
    if (opts.apron) { scene.remove(fig.object3D); fig.dispose(); fig = inventor({ apron: opts.apron }); scene.add(fig.object3D); }
    frame(true);
    return true;
  },
  async shot(name, w = 1400, h = 1400) {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    frame(true);
    const data = renderer.domElement.toDataURL('image/png');
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    resize();
    const port = q.get('save');
    if (!port) return data.length;
    const r = await fetch(`http://127.0.0.1:${port}/save?dir=art-review&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return r.status;
  },
  state, camera, controls, scene,
};
resize();
placeCamera();
requestAnimationFrame(() => frame());
