// The free workshop's check page: the workshop mounted in the hall's nave, between the benches.
// ?build=<example> puts a known machine together through the same calls a player's clicks make;
// ?run runs it. ?nosave keeps "Put it on display" in memory. Silent: this page makes no sound.
import * as THREE from 'three';
import { chooseQuality } from './render/quality.js';
import { isPi, pi, frameDue } from './render/pi.js';
import { createRenderer } from './render/renderer.js';
import { buildHall } from './render/hall.js';
import { ROOMS } from './core/rooms.js';
import { loadContent } from './core/content.js';
import { createFreeWorkshop } from './scene/freeshop.js';
import * as EX from './core/free-examples.js';

const params = new URLSearchParams(location.search);
const quality = chooseQuality(location.search, matchMedia('(pointer: coarse)').matches);
const view = createRenderer(document.getElementById('game'), quality, { fov: 50 });
const { scene, camera, lighting } = view;
camera.near = 0.05; camera.updateProjectionMatrix();

const hall = buildHall(ROOMS.hall, { motes: isPi() ? Math.round(600 * pi().motes) : quality === 'low' ? 600 : 1600 });
scene.add(hall.group);
const origin = { x: 0, y: 0, z: -22 };
const memory = {};
const storage = params.has('nosave') ? { getItem: (k) => memory[k] ?? null, setItem: (k, v) => { memory[k] = String(v); }, removeItem: (k) => { delete memory[k]; } } : undefined;
const content = await loadContent();
const shop = createFreeWorkshop({
  scene, renderer: view.renderer, camera, origin, content, storage,
  surfaces: [{ id: 'floor', min: { x: -4.6, y: -0.3, z: -4.6 }, max: { x: 4.6, y: 0, z: 4.6 } }],
  onEvent: (e) => { if (e.type === 'recognised') console.info('free workshop: made', e.machine.machineId, e.headline); },
});
lighting.setRoom({ ...hall.light, lamps: [...hall.light.lamps, ...shop.lamps] });
window.__shop = shop;
await shop.ready;
document.getElementById('load').remove();

// Examples, as a player builds them (for checks).
const EXAMPLES = { tackle: EX.blockAndTackle, windlass: (S) => EX.windlass(S, { workers: 2 }), lever: EX.lever, gears: EX.gearTrain, mill: EX.waterMill };
window.__build = (name, opts = {}) => {
  const S = shop.session;
  EXAMPLES[name]?.(S, opts);
  shop.refresh();
};
if (params.get('build')) window.__build(params.get('build'));
if (params.has('run')) shop.handleInput({ type: 'run' });

// Mouse: click to put down or take up, drag to look round, wheel to come closer, right-click turns.
const canvas = view.renderer.domElement;
const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
let down = null, moved = 0;
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); shop.handleInput({ type: 'rotate', axis: 'y', steps: 1 }); });
canvas.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; down = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  shop.handleInput({ type: 'pointer', ...ndc(e) });
  if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) shop.handleInput({ type: 'drag', dx, dy }); down = { x: e.clientX, y: e.clientY }; }
});
canvas.addEventListener('pointerup', (e) => { if (down && moved <= 5) shop.handleInput({ type: 'click', ...ndc(e), shift: e.shiftKey }); down = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); shop.handleInput({ type: 'zoom', delta: e.deltaY }); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (e.key === 'Tab') e.preventDefault();
  shop.handleInput({ type: 'key', key: e.key });
});
addEventListener('resize', () => view.resize());

let last = performance.now();
const FPS_CAP = isPi() ? pi().fps : 0; // Pi mode: a steady 30 frames a second (render/pi.js)
function frame(now) {
  requestAnimationFrame(frame);
  if (!frameDue(now, last, FPS_CAP)) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  hall.update(view.time);
  shop.update(dt);
  view.render(dt);
}
requestAnimationFrame(frame);
// Checking in a background tab (where frames are held back): step time on by hand.
window.__step = (seconds = 1) => { for (let t = 0; t < seconds; t += 1 / 30) { shop.update(1 / 30); } hall.update(view.time); view.render(1 / 30); };
window.__THREE = THREE;
