// The lab bench's own check page (docs/lab-bench.html): the bench module mounted in a plain
// period room, so each experiment can be run end to end without the hall.
//   ?room=lab1660|lab1700|lab1800  ?exp=<experiment id> (else the free lab)  ?free  ?quality=low|high  ?pi (a Raspberry Pi: render/pi.js)  ?mute
// The page makes no sound at all; ?mute is accepted for the house rule that every check is silent.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer } from '../render/renderer.js';
import { chooseQuality } from '../render/quality.js';
import { pi, createPacer } from '../render/pi.js';
import { createBuilder } from '../render/kit.js';
import { surfaceMaterial } from '../render/surfaces.js';
import { loadContent } from '../core/content.js';
import { createLabBench, TOP } from './lab-bench.js';

const q = new URLSearchParams(location.search);
const room = q.get('room') ?? 'lab1700';
const exp = q.has('free') ? null : q.get('exp');
const quality = chooseQuality(location.search, matchMedia('(pointer: coarse)').matches);
const R = createRenderer(document.getElementById('game'), quality, { fov: 50 });
const { scene, camera, renderer, lighting } = R;

// ── A plain period room around the bench.
const LOOK = {
  lab1660: { floor: 'planks', wall: 'panel', tint: 0xb89870, area: 'lamp', fog: 0x130e09 },
  lab1700: { floor: 'flags', wall: 'plaster', tint: 0xd8c8a8, area: 'fire', fog: 0x1a120a },
  lab1800: { floor: 'planks', wall: 'plaster', tint: 0x7a9484, area: 'lamp', fog: 0x10120e },
}[room] ?? { floor: 'flags', wall: 'plaster', tint: 0xd8c8a8, area: 'lamp', fog: 0x130e09 };
{
  const mats = { [LOOK.wall]: surfaceMaterial(LOOK.wall, { color: LOOK.tint }, `${LOOK.wall}-check-${room}`) };
  const b = createBuilder(mats);
  const X0 = -3.2, X1 = 3.2, Z0 = -1.6, Z1 = 3.2, H = 3.6;
  b.box(LOOK.floor, X1 - X0, 0.1, Z1 - Z0, 0, -0.1, (Z0 + Z1) / 2);
  b.box(LOOK.wall, X1 - X0, H, 0.2, 0, 0, Z0 - 0.1);
  b.box(LOOK.wall, 0.2, H, Z1 - Z0, X0 - 0.1, 0, (Z0 + Z1) / 2);
  // The right-hand wall, with a shuttered window (the prism's sunbeam comes through it).
  b.box(LOOK.wall, 0.2, H, 1.0, X1 + 0.1, 0, Z0 + 0.5);
  b.box(LOOK.wall, 0.2, H, Z1 - Z0 - 2.2, X1 + 0.1, 0, Z0 + 2.2 + (Z1 - Z0 - 2.2) / 2);
  b.box(LOOK.wall, 0.2, 1.0, 1.2, X1 + 0.1, 0, Z0 + 1.6);
  b.box(LOOK.wall, 0.2, H - 2.3, 1.2, X1 + 0.1, 2.3, Z0 + 1.6);
  b.box('timber', 0.24, 0.08, 1.3, X1 + 0.06, 0.96, Z0 + 1.6);
  b.box(LOOK.wall, X1 - X0, H, 0.2, 0, 0, Z1 + 0.1);
  b.box('planks', X1 - X0 + 0.4, 0.06, Z1 - Z0 + 0.4, 0, H, (Z0 + Z1) / 2);
  for (let z = Z0 + 0.6; z < Z1; z += 1.4) b.box('timber', X1 - X0, 0.26, 0.2, 0, H - 0.26, z);
  scene.add(b.build('check-room'));
  // The shutter over the window, closed but for its small hole.
  const shut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.3, 1.2), new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.8 }));
  shut.position.set(X1 - 0.02, 1.65, Z0 + 1.6);
  scene.add(shut);
}

const select = document.getElementById('choose');
let bench = createLabBench({ scene, renderer, camera, room, mode: exp ? 'guided' : 'free', experimentId: exp, quality, onEvent });
window.__lab = bench;
window.__camera = camera;
// For checks: put a different experiment on the bench without reloading.
window.__swap = async (r, id) => { bench.dispose(); bench = createLabBench({ scene, renderer, camera, room: r, mode: id ? 'guided' : 'free', experimentId: id, quality, onEvent }); window.__lab = bench; await bench.ready; lamps = bench.lamps; setLight(1); return bench; };

let dim = 1, dimWant = 1, shake = 0;
function onEvent(name, detail) {
  if (name === 'dark') dimWant = detail ? 0.12 : 1;
  if (name === 'shake') shake = detail?.size === 'large' ? 0.012 : detail?.size === 'medium' ? 0.007 : 0.004;
  if (name === 'flinch') shake = Math.max(shake, 0.004 * (detail?.strength ?? 1));
}

// ── The camera: standing at the bench, looking down at the work; drag to look round.
camera.position.set(0.1, 1.5, 0.95);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.12, TOP + 0.12, -0.1);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 0.35; controls.maxDistance = 3.4;
controls.maxPolarAngle = Math.PI * 0.6; controls.enablePan = true; controls.screenSpacePanning = true;
controls.update();

let lamps = [];
bench.ready.then(async () => {
  lamps = bench.lamps;
  setLight(1);
  const content = await loadContent();
  for (const r of ['lab1660', 'lab1700', 'lab1800']) {
    const g = document.createElement('optgroup');
    g.label = { lab1660: 'The 1660s', lab1700: 'The 1700s', lab1800: 'The early 1800s' }[r];
    const free = new Option('Free lab', `room=${r}&free`); g.append(free);
    for (const e of content.experimentsFor(r)) g.append(new Option(e.name.length > 60 ? e.name.slice(0, 58) + '…' : e.name, `room=${r}&exp=${e.id}`));
    select.append(g);
  }
  select.value = exp ? `room=${room}&exp=${exp}` : `room=${room}&free`;
  select.onchange = () => { location.search = `?${select.value}&mute${q.has('quality') ? `&quality=${q.get('quality')}` : ''}${pi() ? '&pi' : ''}`; };
}).catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;top:40px;left:10px;color:#f88">${e.message}</pre>`); });

function setLight(k) {
  const room = [
    { x: 2.6, y: 2.9, z: 1.6, color: 0xffb466, power: 90 * k, range: 8 },
    { x: -2.5, y: 2.6, z: 0.4, color: 0xffa858, power: 60 * k, range: 7, flicker: 0.05 },
    { x: 0.2, y: 3.0, z: 2.6, color: 0xffc27a, power: 50 * k, range: 7 },
  ];
  lighting.setRoom({ lamps: [...lamps.map(l => ({ ...l, power: l.power * (l.flicker ? 1 : k) })), ...room], area: LOOK.area, hemi: { sky: 0x6a7080, ground: 0x2a1a0e, intensity: 0.08 * k } });
  scene.environmentIntensity *= 0.6 + 0.4 * k;
  scene.fog.density = 0.02;
}

// ── Pointer: a click that did not drag acts at the bench; hovering names things.
let down = null;
const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) bench.handleInput({ type: 'click', ...ndc(e) });
  down = null;
});
let hoverAt = null;
renderer.domElement.addEventListener('pointermove', (e) => { hoverAt = e; });
addEventListener('keydown', (e) => {
  if (e.key === 'e' || e.key === 'E') bench.handleInput({ type: 'use' });
  if (e.key === 'z' || e.key === 'Z') bench.handleInput({ type: 'undo' });
});
addEventListener('resize', () => R.resize());

// ── The frame.
let last = performance.now(), hoverT = 0;
const camFocus = new THREE.Vector3().copy(controls.target);
// For checks from a hidden tab (where the browser stops animation frames): run the bench forward.
window.__advance = (seconds, fps = 30) => { window.__hold = true; const n = Math.round(seconds * fps); for (let i = 0; i < n; i++) tick(1 / fps, i === n - 1); return bench.busy; };
window.__view = (pos, target) => { camera.position.set(...pos); controls.target.set(...target); camFocus.copy(controls.target); controls.update(); tick(0.001); };
const pace = pi() ? createPacer(pi().fps) : null; // ?pi draws at most 30 times a second (render/pi.js)
function frame(now) {
  requestAnimationFrame(frame);
  if (pace && !pace.due(now)) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!window.__hold) tick(dt);   // a check driving the clock itself holds the page's own
}
function tick(dt, draw = true) {
  bench.update(dt);
  if (Math.abs(dim - dimWant) > 0.005) { dim += (dimWant - dim) * Math.min(1, dt * 1.5); setLight(dim); }
  hoverT -= dt;
  if (hoverAt && hoverT <= 0) { bench.handleInput({ type: 'hover', ...ndc(hoverAt), px: hoverAt.clientX, py: hoverAt.clientY }); hoverT = 0.08; }
  // Ease the look towards where the work is, gently, unless the player is dragging.
  if (!down && bench.world && !q.has('still')) { camFocus.lerp(bench.focus, Math.min(1, dt * 0.6)); controls.target.lerp(camFocus, Math.min(1, dt * 0.5)); }
  controls.update();
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 0.03); }
  if (draw) R.render(dt); else R.time += dt;
}
requestAnimationFrame(frame);

// For checks: save what is on screen (the 3-D view with the panel drawn over it) through a local
// receiver on port 8149, if one is listening. Only a check calls this; the page never saves by itself.
window.__shot = (name) => new Promise((resolve) => {
  tick(0.001);
  const src = renderer.domElement;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const k = src.width / innerWidth;
  const panel = document.querySelector('.labp');
  if (panel && !panel.hidden) {
    const r = panel.getBoundingClientRect();
    g.save(); g.scale(k, k);
    g.fillStyle = 'rgba(20,14,9,0.88)'; g.strokeStyle = 'rgba(212,164,90,0.45)';
    g.fillRect(r.left, r.top, r.width, r.height); g.strokeRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1);
    for (const n of panel.querySelectorAll('.name, .count, .step, .watch, .result.on, .why.on, .safety.on, .flag.on span, .card h3, .card .meta, .card p, .small')) {
      const b = n.getBoundingClientRect(), cs = getComputedStyle(n);
      if (!b.width) continue;
      if (n.matches('.result, .why, .safety')) { g.fillStyle = n.matches('.why') ? 'rgba(180,110,40,0.2)' : n.matches('.safety') ? 'rgba(150,40,25,0.25)' : 'rgba(255,240,210,0.06)'; g.fillRect(b.left, b.top, b.width, b.height); g.fillStyle = n.matches('.why') ? '#c98a3a' : n.matches('.safety') ? '#b5462e' : '#d4a45a'; g.fillRect(b.left, b.top, 2, b.height); }
      g.fillStyle = cs.color; g.font = `${cs.fontStyle} ${cs.fontVariant === 'small-caps' ? 'small-caps ' : ''}${cs.fontSize} ${cs.fontFamily}`;
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, pad = n.matches('.result, .why, .safety') ? 9 : 0;
      const words = n.textContent.split(/\s+/); let line = '', y = b.top + pad * 0.8 + lh * 0.78;
      for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > b.width - pad * 2 && line) { g.fillText(line, b.left + pad, y); line = w; y += lh; } else line = t; }
      g.fillText(line, b.left + pad, y);
    }
    g.restore();
  }
  c.toBlob((blob) => fetch(`http://127.0.0.1:8149/save?name=${name}`, { method: 'POST', body: blob }).then(() => resolve('saved'), () => resolve('no receiver')), 'image/png');
});
