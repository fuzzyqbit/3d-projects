// The check page for guided builds: one invention in its room's stage, with the workbench's
// shelf, panel and ghost. ?inv=<id> ?room=<id> ?mute ?quality=low|high ?pi (a Raspberry Pi: render/pi.js) ?auto=<n> (do the first n
// steps) ?run (run it when built). Silent: this page makes no sound.
import * as THREE from 'three';
import { chooseQuality } from './render/quality.js';
import { createRenderer } from './render/renderer.js';
import { pi, createPacer } from './render/pi.js';
import { loadContent } from './core/content.js';
import { createWorkbench, buildStage } from './scene/workbench.js';
import { guideAttempt, guideTick, currentStep, skipStep } from './core/guide.js';

const params = new URLSearchParams(location.search);
const content = await loadContent();
const invId = content.invention(params.get('inv')) ? params.get('inv') : 'shaduf';
const inv = content.invention(invId);
const room = params.get('room') && params.get('room') !== inv.room && content.invention(invId) ? params.get('room') : inv.room;
const view = createRenderer(document.getElementById('game'), chooseQuality(location.search, matchMedia('(pointer: coarse)').matches));
const { scene, camera, lighting } = view;
camera.near = 0.03; camera.updateProjectionMatrix();

const stage = buildStage(room, inv, { quality: chooseQuality(location.search, matchMedia('(pointer: coarse)').matches) });
scene.add(stage.group);
lighting.setRoom(stage.light);
if (stage.sky) scene.background = new THREE.Color(stage.sky);

const wb = createWorkbench({ scene, renderer: view.renderer, camera, room, mode: 'guided', inventionId: invId, avoid: stage.yard?.solids ?? [] });
window.__wb = wb;
await wb.ready;
document.getElementById('load').remove();

// The invention picker.
const sel = document.getElementById('inv');
for (const i of content.inventions) { const o = document.createElement('option'); o.value = i.id; o.textContent = `${i.name}`; if (i.id === invId) o.selected = true; sel.appendChild(o); }
sel.onchange = () => { const q = new URLSearchParams(location.search); q.set('inv', sel.value); q.delete('room'); q.delete('auto'); q.delete('run'); location.search = q.toString(); };

// Checking: follow the first n steps as the panel would (heat steps let the fire run).
const auto = params.has('auto') ? Number(params.get('auto') || 999) : 0;
const skips = (params.get('skip') || '').split(',').filter(Boolean).map(Number); // step numbers to leave out
if (auto) {
  const w = wb.world;
  for (let n = 0; currentStep(w) && w.guide.step < auto && n < 300; n++) {
    const st = currentStep(w);
    if (skips.includes(w.guide.step + 1) && skipStep(w).ok) continue;
    if (st.needs.joint === 'heat-to') { for (let t = 0; currentStep(w) === st && t < 7200; t += 5) guideTick(w, 5); continue; }
    if (!guideAttempt(w, null, { kind: 'ghost' }).ok) break;
  }
}
if (params.has('run') && wb.world.guide.ready) wb.handleInput({ type: 'run' });
else if (auto) wb.handleInput({ type: 'stop' });

// Mouse: click to pick and place, drag to look round, wheel to come closer.
const canvas = view.renderer.domElement;
const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
let down = null, moved = 0;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy); if (moved > 4) wb.handleInput({ type: 'drag', dx, dy }); down = { x: e.clientX, y: e.clientY }; }
  else wb.handleInput({ type: 'pointer', ...ndc(e) });
});
canvas.addEventListener('pointerup', (e) => { if (down && moved <= 4) wb.handleInput({ type: 'click', ...ndc(e) }); down = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); wb.handleInput({ type: 'zoom', delta: e.deltaY }); }, { passive: false });
addEventListener('keydown', (e) => { if (e.target.tagName === 'SELECT') return; wb.handleInput({ type: 'key', key: e.key }); });
addEventListener('resize', () => view.resize());

let last = performance.now();
const pace = pi() ? createPacer(pi().fps) : null; // ?pi draws at most 30 times a second (render/pi.js)
function frame(now) {
  requestAnimationFrame(frame);
  if (pace && !pace.due(now)) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  wb.update(dt);
  stage.update(now / 1000);
  view.render(dt);
}
requestAnimationFrame(frame);
// Checking in a background tab (where frames are held back): step time on by hand.
window.__step = (seconds = 1) => { for (let t = 0; t < seconds; t += 1 / 30) wb.update(1 / 30); stage.update(performance.now() / 1000); view.render(1 / 30); };
window.__stage = stage;
window.__hidePanel = () => { const p = document.querySelector('.ihg'); if (p) p.style.display = 'none'; document.querySelector('.wb-pick').style.display = 'none'; };
