// The parts and glassware viewer (docs/viewer-parts.html): every catalogue part and every piece of
// lab apparatus on a slowly turning oak turntable under workshop light, with a picker.
// URL options: ?id=spur-gear-wood (or ?glass=retort), &turning=0, &animate=0, &sockets=1, &mute.
// The page makes no sound. For screenshots, window.viewer.show(kind, id), window.viewer.set({yaw,
// elev, dist}) and window.viewer.shot(name) render one frame and post it as a PNG to a local
// receiver (?save=port, on 127.0.0.1 only; nothing is sent anywhere else).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { partModel, loadParts, catalogueSize } from './parts.js';
import { glassware, GLASSWARE_IDS } from './glassware.js';
import { liquidMaterial } from './materials.js';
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
scene.background = new THREE.Color(0x120d09);
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// A workshop round the turntable for the metals and glass to reflect: warm walls, a tall window, lamps.
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(24, 10, 24), new THREE.MeshBasicMaterial({ color: 0x2c2218, side: THREE.BackSide })));
  const patch = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); env.add(m); };
  patch(-11.8, 4.5, -2, 0.1, 5, 4, 0xeef2f6);
  patch(-11.8, 4.5, 4, 0.1, 5, 2, 0xc8d4e0);
  patch(0, 4.9, 0, 8, 0.1, 6, 0x8a7a62);
  for (const x of [-6, 6]) patch(x, 3, -11.8, 0.8, 0.8, 0.1, 0xffc070);
  patch(11.8, 2.5, 0, 0.1, 1.2, 1.2, 0xff9a50);
  patch(0, -4.9, 0, 24, 0.1, 24, 0x3a2a1c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 1.15;
}
const floor = new THREE.Mesh(uvBox(40, 0.1, 40, 2.4), surfaceMaterial('planks'));
floor.position.y = -0.05; floor.receiveShadow = true;
scene.add(floor);
const table = new THREE.Group();
scene.add(table);
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 64), surfaceMaterial('timber', { color: 0x8a6a4a }));
disc.position.y = 0.02; disc.receiveShadow = true;
table.add(disc);

scene.add(new THREE.HemisphereLight(0xc8d2dc, 0x3a2a1c, 0.35));
const key = new THREE.DirectionalLight(0xfff0dc, 2.8);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
scene.add(key, key.target);
const lamp = new THREE.PointLight(0xffb070, 6, 0, 2);
scene.add(lamp);
const rim = new THREE.DirectionalLight(0xa8c0e0, 1.4);
scene.add(rim);

const PARTS = await loadParts();
const ITEMS = [...PARTS.map((p) => ({ kind: 'part', id: p.id, name: p.name })), ...GLASSWARE_IDS.map((id) => ({ kind: 'glass', id, name: id.replace(/-/g, ' ') }))];
const pick = $('pick');
for (const [label, kind] of [['Parts', 'part'], ['Glassware and apparatus', 'glass']]) {
  const g = document.createElement('optgroup'); g.label = label;
  ITEMS.forEach((it, i) => { if (it.kind === kind) g.append(new Option(`${it.name}`, String(i))); });
  pick.append(g);
}

const state = { turning: q.get('turning') !== '0', animate: q.get('animate') !== '0', sockets: q.get('sockets') === '1', yaw: 0.6, elev: 0.42, dist: null, index: 0 };
$('turning').checked = state.turning; $('animate').checked = state.animate; $('sockets').checked = state.sockets;
let current = null, holder = null, markers = null, radius = 1, centre = new THREE.Vector3();

// What each vessel shows on the turntable, so its liquids and hooks can be seen working.
function dress(id, m) {
  const L = m.liquids || {};
  const set = (n, f, mat) => { if (L[n]) { if (mat) L[n].setMaterial(mat); L[n].setFraction(f); } };
  switch (id) {
    case 'flask': set('solid', 0.06, liquidMaterial('powder', '#f2f0ea')); set('main', 0.35); break;
    case 'retort': set('solid', 0.08, liquidMaterial('powder', '#b8402a')); break;
    case 'sealed-retort': set('solid', 0.05, liquidMaterial('powder', '#d6d8d4')); break;
    case 'gas-jar': m.gas?.setFraction(0.35); break;
    case 'phial': set('main', 0.6); break;
    case 'spark-globe': set('main', 0.02); break;
    case 'j-tube': m.setLevels?.(0.0, 0.75); break;
    case 'torricelli-tube': L.column?.setVolume(L.column.volumeAt(0.012 + 29 * 0.0254)); break;
    case 'water-trough': m.gas?.setFraction(0.3); break;
    case 'mercury-trough': m.gas?.setFraction(0.4); break;
    case 'electrolysis-cell': L.phialMinus?.setFraction(0.62); L.phialPlus?.setFraction(0.81); break;
    case 'boyle-air-pump': m.set?.('inside', 'bladder'); m.inside?.moving?.set(0.5); break;
    case 'candle': case 'spirit-lamp': m.setFlame(1); break;
    case 'splint': m.setGlow(1); break;
    case 'furnace': m.setGlow(0.8); break;
    case 'crucible': set('melt', 0.5); break;
    case 'charcoal': case 'firebox': m.setGlow?.(0.7); break;
    case 'bucket': case 'water-jar': case 'cistern': case 'hot-well': case 'trough-chute': set('water', 0.7); break;
    default:
  }
}

function show(index) {
  state.index = (index + ITEMS.length) % ITEMS.length;
  const it = ITEMS[state.index];
  pick.value = String(state.index);
  if (current) { holder.removeFromParent(); current.dispose(); }
  current = it.kind === 'part' ? partModel(it.id, it.id === 'pot-bellows' ? { withLeather: true } : {}) : glassware(it.id, it.id === 'substance-jar' ? { substance: 'Chalk', state: 'solid' } : {});
  dress(it.id, current);
  current.object3D.traverse((o) => { if (o.isMesh && !o.material.userData?.glass && !o.material.userData?.liquid) { o.castShadow = true; o.receiveShadow = true; } });
  holder = new THREE.Group();
  holder.add(current.object3D);
  if (it.kind === 'part' && current.rest) current.object3D.quaternion.set(current.rest.x, current.rest.y, current.rest.z, current.rest.w);
  // Stand it on the turntable.
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3();
  current.object3D.traverse((o) => { if (o.isMesh && o.visible && !o.userData.noBounds) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  const size = box.getSize(new THREE.Vector3());
  current.object3D.position.set(-(box.min.x + box.max.x) / 2, 0.04 - box.min.y, -(box.min.z + box.max.z) / 2);
  table.add(holder);
  radius = Math.max(0.05, size.length() / 2);
  fitSize.copy(size);
  centre.set(0, 0.04 + size.y / 2, 0);
  disc.scale.set(Math.max(0.12, Math.hypot(size.x, size.z) * 0.62), 1, Math.max(0.12, Math.hypot(size.x, size.z) * 0.62));
  disc.scale.y = Math.min(1, radius * 2);
  disc.position.y = 0.02 * disc.scale.y;
  // Light and shadow fitted to the piece.
  const r = radius;
  key.position.set(-2.4 * r, 3.6 * r, 2.2 * r); key.target.position.copy(centre);
  Object.assign(key.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: r * 0.5, far: r * 9 });
  key.shadow.camera.updateProjectionMatrix();
  // The lamp keeps the same light on the piece whatever its size (inverse-square from 2.9 r away).
  lamp.position.set(2.0 * r, 1.6 * r, 1.4 * r); lamp.distance = 0; lamp.intensity = 1.5 * (2.9 * r) ** 2;
  rim.position.set(1.6 * r, 2.2 * r, -3 * r);
  camera.near = r * 0.02; camera.far = r * 40; camera.updateProjectionMatrix();
  state.dist = null;
  place();
  if (markers) markers.removeFromParent();
  markers = new THREE.Group();
  for (const s of current.sockets || []) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * 0.025, 10, 8), new THREE.MeshBasicMaterial({ color: 0x40ff90, depthTest: false }));
    m.position.set(s.pos.x, s.pos.y, s.pos.z); m.renderOrder = 9; markers.add(m);
  }
  current.object3D.add(markers);
  markers.visible = state.sockets;
  info(it, size);
}
function info(it, size) {
  let n = 0, tris = 0;
  current.object3D.traverse((o) => { if (o.isMesh && o.parent !== markers) { n++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position?.count ?? 0) / 3; } });
  const def = it.kind === 'part' ? PARTS.find((p) => p.id === it.id) : null;
  const how = def ? catalogueSize(def).how : '';
  $('info').innerHTML = def
    ? `<b>${def.name}</b> <span class="small">(${def.id})</span><br>${def.material}<br><span class="small">Catalogue size: ${def.size || '—'}<br>Sized: ${how}<br>${size.x.toFixed(3)} × ${size.y.toFixed(3)} × ${size.z.toFixed(3)} m · ${n} draw calls · ${Math.round(tris)} triangles · ${current.sockets.length} sockets${current.moving ? ` · moves: ${current.moving.kind}` : ''}</span>`
    : `<b>${it.name}</b><br><span class="small">${size.x.toFixed(3)} × ${size.y.toFixed(3)} × ${size.z.toFixed(3)} m · ${n} draw calls · ${Math.round(tris)} triangles · liquids: ${Object.keys(current.liquids || {}).join(', ') || 'none'}</span>`;
}
let fitSize = new THREE.Vector3(1, 1, 1);
function place() {
  // Far enough back that the whole piece fits the frame, whichever way the table has turned it.
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), across = Math.hypot(fitSize.x, fitSize.z);
  const fit = Math.max(fitSize.y / 2 / half, across / 2 / (half * camera.aspect)) * 1.18 + across / 2;
  const d = state.dist ?? fit;
  camera.position.set(centre.x + Math.sin(state.yaw) * Math.cos(state.elev) * d, centre.y + Math.sin(state.elev) * d, centre.z + Math.cos(state.yaw) * Math.cos(state.elev) * d);
  controls.target.copy(centre);
  controls.update();
}

pick.onchange = () => show(Number(pick.value));
$('prev').onclick = () => show(state.index - 1);
$('next').onclick = () => show(state.index + 1);
$('turning').onchange = (e) => { state.turning = e.target.checked; };
$('animate').onchange = (e) => { state.animate = e.target.checked; };
$('sockets').onchange = (e) => { state.sockets = e.target.checked; if (markers) markers.visible = state.sockets; };
addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') show(state.index + 1); if (e.key === 'ArrowLeft') show(state.index - 1); });

function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
let t0 = performance.now(), last = t0;
function frame(once = false, t = null) {
  if (!once) requestAnimationFrame(() => frame());
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  const time = t ?? (now - t0) / 1000;
  if (state.turning && !once) table.rotation.y += dt * 0.25;
  const mv = current?.moving;
  if (mv && state.animate) {
    const k = mv.kind, s = Math.sin(time * 1.3);
    if (k === 'spin') mv.set(time * 0.8);
    else if (k === 'slide' || k === 'rise') { const [a, b] = mv.range ?? (k === 'rise' ? [0, 0.125] : [-radius * 0.15, radius * 0.15]); mv.set(a + (b - a) * (0.5 + 0.5 * s)); }
    else { const [a, b] = mv.range ?? [-0.25, 0.25]; mv.set(a + (b - a) * (0.5 + 0.5 * s)); }
  }
  controls.update();
  renderer.render(scene, camera);
}

const byId = (kind, id) => ITEMS.findIndex((it) => it.kind === kind && it.id === id);
window.viewer = {
  ITEMS,
  show(kind, id) { const i = byId(kind, id); if (i < 0) return false; show(i); frame(true); return true; },
  set(opts) { Object.assign(state, opts); if (opts.yaw !== undefined || opts.elev !== undefined || opts.dist !== undefined) place(); if (opts.table !== undefined) table.rotation.y = opts.table; frame(true, opts.t ?? null); return true; },
  async shot(name, w = 1400, h = 1100) {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    frame(true, 1.2);
    const data = renderer.domElement.toDataURL('image/png');
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    resize();
    const port = q.get('save');
    if (!port) return data.length;
    const r = await fetch(`http://127.0.0.1:${port}/save?dir=art-review&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return r.status;
  },
  get current() { return current; }, scene, camera, controls, state,
};
resize();
const start = q.get('glass') ? byId('glass', q.get('glass')) : q.get('id') ? byId('part', q.get('id')) : 0;
show(Math.max(0, start));
requestAnimationFrame(() => frame());
