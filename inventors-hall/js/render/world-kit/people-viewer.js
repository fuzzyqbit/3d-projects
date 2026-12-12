// The people check page (viewer-people.html): every costume of a world stood in a row in daylight, to
// be looked at up close. URL options: ?set=nile&act=stand&item=jar&view=face&n=4&far=1&still=1&who=man
// For screenshots: window.viewer.set({set, act, item, view, who, i, orbit: [x, y, z], target: [x, y, z]})
// and window.viewer.shot(name, port, dir) renders one frame and posts it as a PNG to a local receiver
// on 127.0.0.1 (nothing else is sent anywhere).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPeople, ACTS, ITEMS } from './people.js';
import { COSTUME_SETS, PALETTES } from './costumes.js';
import { faceAtlas } from './face-atlas.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9cbd8);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// Daylight: a sky to reflect, the sun from the left, the sky's fill.
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: 0xa8c4de, side: THREE.BackSide })));
  const g = new THREE.Mesh(new THREE.CircleGeometry(20, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa89878 })); g.position.y = -0.5; env.add(g);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 0.55;
}
scene.add(new THREE.HemisphereLight(0x9ec2e8, 0xb89a70, 1.0));
const sun = new THREE.DirectionalLight(0xfff1d8, 3.2);
sun.position.set(4, 8, -5);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -4, near: 1, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa89878, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(floor);

const state = { set: q.get('set') ?? 'nile', act: q.get('act') ?? 'stand', item: q.get('item') ?? '', view: q.get('view') ?? 'row', n: +(q.get('n') ?? 4), far: q.has('far'), still: q.has('still'), who: q.get('who') ?? '', i: +(q.get('i') ?? 0), t: +(q.get('t') ?? 0), seed: +(q.get('seed') ?? 7), quality: q.get('quality') ?? 'high' };
let people = null, defs = [], clock = 0;
const SPACING = 0.95;

function build() {
  if (people) { scene.remove(people.group); people.dispose(); }
  const kinds = (state.who ? [state.who] : COSTUME_SETS[state.set] ?? COSTUME_SETS.nile);
  defs = [];
  const total = kinds.length * state.n, walking = ['walk', 'carry', 'haul', 'tread'].includes(state.act);
  kinds.forEach((who, k) => {
    for (let j = 0; j < state.n; j++) {
      const x = ((k * state.n + j) - (total - 1) / 2) * SPACING;
      const d = { who, act: state.act, item: state.item || null, phase: (j * 0.37 + k * 0.21) % 1 };
      if (walking && state.act !== 'tread') Object.assign(d, { path: [[x, 14], [x, -14]], speed: 0.8 + 0.15 * j, start: 14 + j * 0.3, loop: false });
      else Object.assign(d, { at: [x, 0], yaw: 0 });
      defs.push(d);
    }
  });
  people = createPeople(defs, { ground: { heightAt: () => 0 }, quality: state.quality, seed: state.seed, ...(PALETTES[state.set] ?? {}) });
  scene.add(people.group);
  if (state.act === 'tread') defs.forEach((d, i) => people.drive(i, { act: 'tread', moving: true, speed: 0.75 }));
  frameView();
}
function frameView() {
  const total = defs.length, i = Math.min(total - 1, Math.max(0, state.i)), w = people.where(i), h = w.eye - 0.05;
  const v = state.view;
  if (state.orbit) { camera.position.set(...state.orbit); controls.target.set(...(state.target ?? [0, 1, 0])); }
  else if (v === 'face') { camera.fov = 22; camera.position.set(w.x - 0.25, w.y + h + 0.03, w.z - 1.15); controls.target.set(w.x, w.y + h - 0.01, w.z); }
  else if (v === 'figure') { camera.fov = 30; camera.position.set(w.x - 0.7, w.y + 1.25, w.z - 3.9); controls.target.set(w.x, w.y + 0.88, w.z); }
  else if (v === 'side') { camera.fov = 30; camera.position.set(w.x - 3.9, w.y + 1.2, w.z - 0.4); controls.target.set(w.x, w.y + 0.88, w.z); }
  else if (v === 'back') { camera.fov = 30; camera.position.set(w.x + 0.7, w.y + 1.3, w.z + 3.9); controls.target.set(w.x, w.y + 0.88, w.z); }
  else { camera.fov = 30; const half = (total * SPACING) / 2 + 0.4, d = Math.max(4, half / Math.tan((15 * Math.PI) / 180) / Math.max(1, innerWidth / innerHeight) + 1.2); camera.position.set(-0.5, 1.35, -d); controls.target.set(0, 0.9, 0); }
  camera.updateProjectionMatrix();
  controls.update();
}

function fill(sel, list, value) { sel.innerHTML = ''; for (const v of list) { const o = document.createElement('option'); o.textContent = v; sel.append(o); } sel.value = value; }
fill($('set'), Object.keys(COSTUME_SETS), state.set);
fill($('act'), Object.keys(ACTS), state.act);
fill($('item'), ['', ...Object.keys(ITEMS)], state.item);
$('view').value = state.view; $('far').checked = state.far; $('still').checked = state.still;
$('set').onchange = () => { state.set = $('set').value; state.who = ''; state.orbit = null; build(); };
$('act').onchange = () => { state.act = $('act').value; build(); };
$('item').onchange = () => { state.item = $('item').value; build(); };
$('view').onchange = () => { state.view = $('view').value; state.orbit = null; frameView(); };
$('far').onchange = () => { state.far = $('far').checked; };
$('still').onchange = () => { state.still = $('still').checked; };

function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
resize();
build();

const farCam = { position: new THREE.Vector3() };
function draw(dt) {
  if (!state.still) clock += dt;
  const t = state.still ? state.t : clock;
  // the far figures are what the camera sees from thirty metres: look at them up close with "far detail"
  const cam = state.far ? (farCam.position.copy(camera.position).add(new THREE.Vector3(0, 0, -40)), farCam) : camera;
  people.update(t, cam, state.player ?? null);
  controls.update();
  renderer.render(scene, camera);
}
let last = performance.now();
function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!document.hidden) draw(dt); requestAnimationFrame(loop); }
requestAnimationFrame(loop);

window.viewer = {
  THREE, scene, camera, renderer, get people() { return people; }, state, faceAtlas,
  set(o) { const rebuild = ['set', 'act', 'item', 'n', 'who', 'seed', 'quality'].some((k) => k in o && o[k] !== state[k]); Object.assign(state, o); if (rebuild) build(); else frameView(); draw(0); },
  step(secs, dt = 1 / 60) { const was = state.still; state.still = false; for (let s = 0; s < secs; s += dt) { clock += dt; people.update(clock, camera, state.player ?? null); } state.still = was; state.t = clock; draw(0); },
  async shot(name, port, dir = 'tmp', w = 1600, h = 1000) {
    const pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    draw(0);
    const data = renderer.domElement.toDataURL('image/png');
    renderer.setPixelRatio(pr); resize();
    const res = await fetch(`http://127.0.0.1:${port}/save?dir=${dir}&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return res.status;
  },
  /** Several views in one picture: specs are what set() takes, tiled `cols` across, each w x h. */
  async sheet(name, port, specs, cols = 3, w = 600, h = 600, dir = 'tmp') {
    const pr = renderer.getPixelRatio(), sheet = document.createElement('canvas'), g = sheet.getContext('2d');
    sheet.width = cols * w; sheet.height = Math.ceil(specs.length / cols) * h;
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    specs.forEach((o, k) => {
      const rebuild = ['set', 'act', 'item', 'n', 'who', 'seed', 'quality'].some((key) => key in o && o[key] !== state[key]);
      state.orbit = null; Object.assign(state, o); if (rebuild) build(); else frameView();
      camera.aspect = w / h; camera.updateProjectionMatrix();
      draw(0);
      g.drawImage(renderer.domElement, (k % cols) * w, Math.floor(k / cols) * h);
    });
    renderer.setPixelRatio(pr); resize();
    const res = await fetch(`http://127.0.0.1:${port}/save?dir=${dir}&name=${encodeURIComponent(name)}`, { method: 'POST', body: sheet.toDataURL('image/png'), headers: { 'Content-Type': 'text/plain' } });
    return res.status;
  },
  /** The painted faces as a picture (the portrait before it is made a map), posted like a shot. */
  async atlas(name, port, dir = 'tmp') {
    const data = faceAtlas().portrait.toDataURL('image/png');
    const res = await fetch(`http://127.0.0.1:${port}/save?dir=${dir}&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return res.status;
  },
};
