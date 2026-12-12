// Inventors' Hall: the page. Builds the hall and the period rooms, runs the fixed-step walking,
// draws it, and moves between the title, play and pause. Walking into a portal's arch fades
// through to the room beyond; its way back returns to the hall in front of that arch. (The shape
// follows Boarding Party's main.js.) Checking options: ?mute ?stats ?room=<id> ?touch ?quality=low|high ?pi (Pi mode, render/pi.js).
//
// THE BENCHES. E at a bench steps the inventor up to it and the camera eases in over the work. A
// room's bench offers that room's guided pieces (ticked when finished, "Step 4 of 9" when left half
// done) and, in a lab, the free lab; a hall bench opens the free workshop. A guided invention is
// built full size in its own yard (the room's floor and walls with the river or pit it needs: a
// shaduf stands over the Nile, an engine over its shaft); an experiment is set out on the room's own
// bench. At the bench the mouse is free: click to pick up and place or to work, drag to look round,
// the wheel to come closer; E does the step in front, Esc (or walking away) steps back. Every step
// is kept as it is made, so leaving, a portal or a reload never loses the work.
//
// THE ERA LORE (core/lore.js, ui/lore.js). Out in a world, E by a person talks to them (a line or
// two about their work and life; E again for the second line) and E by a sight reads it (what it is,
// and how we know). A bench in reach takes E first. The person spoken to stops and turns to you. E,
// Esc, a click or a tap closes the card, and so does walking off. What was found goes in the save and
// in the notebook under "What I learned ..."; faint diamonds mark the sights not yet read.
import * as THREE from 'three';
import { chooseQuality } from './render/quality.js';
import { isPi, pi, frameDue } from './render/pi.js';
import { createRenderer } from './render/renderer.js';
import { createStats } from './render/stats.js';
import { buildHall } from './render/hall.js';
import { buildRoomShell } from './render/room-shell.js';
import { releaseSurfaces } from './render/surfaces.js';
import { dressShell, shellOptions } from './render/rooms/index.js';
import { createSound, muteFromSearch } from './audio/sound.js';
import { clamp, rightOf } from './core/geom.js';
import { stepBody, strideFor, gaitFor } from './core/movement.js';
import { cameraPose, easePose, benchPoint, keepClear } from './core/camera.js';
import { ROOMS, createWorld, enterRoom, portalAt, standPoint, groundAt } from './core/rooms.js';
import { createCommandState, takeCommand, clearPresses } from './input/state.js';
import { attachDesktop } from './input/desktop.js';
import { attachTouch } from './input/touch.js';
import { inventor, INVENTOR_FILL } from './art/inventor.js';
import { load as loadSave, save as writeSave, startAfresh } from './core/save.js';
import { loadContent } from './core/content.js';
import { benchMenu, mountSpec, benchAt } from './core/bench-flow.js';
import { notebookTally } from './core/notebook.js';
import { furnishHall, createDisplay } from './render/display.js';
import { createNotebookUI } from './ui/notebook.js';
import { createChooser } from './ui/chooser.js';
import { mountBench } from './scene/bench-session.js';
import { createCurtain } from './core/curtain.js';
import { placeCache } from './core/place-cache.js';
import { loadLore, loreAnchors, rosterOf, matchRoster, loreTarget, theRole, markFound, isFound, PERSON_REACH } from './core/lore.js';
import { createLoreUI, MARK_FAR } from './ui/lore.js';

const DT = 1 / 60, MAX_STEPS = 6, SENS = 0.0022, FADE = 0.35;
const params = new URLSearchParams(location.search);
const TOUCH = matchMedia('(pointer: coarse)').matches || params.has('touch');
document.body.classList.toggle('touch', TOUCH);
// The save: what has been finished, the notebook, the benches' work, the last room and settings.
const progress = loadSave();
const PI_MODE = isPi(); // ?pi: for a Raspberry Pi in a kiosk (render/pi.js); low quality, and not kept as the setting
if (params.has('quality') && !PI_MODE) progress.settings.quality = chooseQuality(location.search, TOUCH);
const QUALITY_NAME = PI_MODE ? 'low' : chooseQuality(params.has('quality') || !progress.settings.quality ? location.search : `?quality=${progress.settings.quality}`, TOUCH);
const FPS_CAP = PI_MODE ? pi().fps : 0; // frames a second at most (0: as the screen comes)
const view = createRenderer(document.getElementById('game'), QUALITY_NAME);
const { scene, camera, lighting } = view;
const Q = lighting.Q;
const stats = params.has('stats') ? createStats(view.renderer, { quality: QUALITY_NAME, sceneCalls: () => view.post.sceneCalls }) : null;
if (stats) view.mark = stats.mark;

// Sound: silent from ?mute, silent whenever the tab is hidden, M toggles.
const sound = createSound({ startMuted: muteFromSearch(location.search) || progress.settings.muted });
sound.setHidden(document.hidden);
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));
for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, () => sound.unlock(), { passive: true });
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !chooser?.shown) { sound.setMuted(!sound.muted); progress.settings.muted = sound.muted; persist(); } });

// ── The places: built the first time they are visited, one in the scene at a time. A guided
// build's yard stands in for its room while the build is on. The hall is kept, and so are the place
// you are in and the one you came from; any other is freed (a world is tens of megabytes) before the
// next is built, and built afresh if you go back (core/place-cache.js).
const built = placeCache({
  build: (id) => (id === 'hall' ? buildHall(ROOMS.hall, { motes: Q.motes }) : dressShell(id, buildRoomShell(ROOMS[id], { motes: Math.round(Q.motes * 0.5), ...shellOptions(id) }), QUALITY_NAME)),
  pinned: ['hall'],
});
let loreUI = null, loreHere = null, loreOpen = null; // era lore: the card, this world's lore and who says what, the card up {entry, kind, page, from, i?}
let place = null, stage = null, dim = 1, dimWant = 1, lightDirty = true;
const background = scene.background;
function showRoom(id) {
  if (place) scene.remove(place.group);
  place = built.get(id); // frees the places neither here nor just left, then builds this one if need be
  releaseSurfaces(); // and the painted surfaces only a freed place used
  setFar(place.far);
  if (id === 'hall') attachDisplay();
  scene.add(place.group);
  lightDirty = true;
  sound.setAmbience(id);
  closeLore();
  loreHere = null;
}
/** How far the camera sees: a world's horizon is far off; a room's or a yard's walls are near. */
function setFar(far = 400) {
  if (camera.far === far) return;
  camera.far = far;
  camera.updateProjectionMatrix();
}
/** The yard of a guided build in place of the room (or the room back, with null). */
function useStage(s) {
  if (s) { scene.remove(place.group); scene.add(s.group); stage = s; setFar(s.far); }
  else { if (stage) scene.remove(stage.group); stage = null; scene.add(place.group); setFar(place.far); }
  scene.background = background;
  lightDirty = true;
}
/** The light now: the room's or the yard's, the lab bench's own lamps, dimmed for the prism. */
function applyLight() {
  const base = stage ? stage.light : place.light;
  const extra = session?.labBench?.lamps ?? session?.shop?.lamps ?? [];
  const k = dim;
  const lamps = [...base.lamps.map((l) => (k < 0.999 ? { ...l, power: l.power * k } : l)), ...extra.map((l) => (k < 0.999 && !l.flicker ? { ...l, power: l.power * (0.3 + 0.7 * k) } : l))];
  lighting.setRoom({ ...base, lamps, sun: base.sun ? { ...base.sun, intensity: base.sun.intensity * k } : null, hemi: base.hemi ? { ...base.hemi, intensity: base.hemi.intensity * k } : null });
  if (k < 0.999) scene.environmentIntensity *= 0.12 + 0.88 * k;
  INVENTOR_FILL.value.copy(lighting.fill).multiplyScalar(0.15 + 0.85 * k); // dimmed with the room for the prism
  lightDirty = false;
}

const startRoom = ROOMS[params.get('room')] ? params.get('room') : ROOMS[progress.room] ? progress.room : 'hall';
furnishHall(ROOMS.hall); // the display cases are solid: before the hall's collider is made
const world = createWorld({ room: startRoom });
const persist = () => writeSave({ progress, roomId: world.roomId });

// ── The display in the hall and the notebook, once the content is in.
let display = null, notebook = null, content = null;
function attachDisplay() {
  const hall = built.peek('hall');
  if (display && hall && display.group.parent !== hall.group) { hall.group.add(display.group); hall.light.lamps.push(...display.lamps); lightDirty = true; }
  display?.sync(progress);
}
const contentReady = Promise.all([loadContent(), loadLore().catch((err) => { console.warn('lore:', err); return {}; })]).then(([c, L]) => {
  content = c;
  c.lore = L; // the notebook's "What I learned" pages read it from the content
  loreHere = null;
  display = createDisplay({ content });
  attachDisplay();
  notebook = createNotebookUI({ progress, content, display, renderer: view.renderer, onClose: () => { input.press.clear(); if (mode === 'notebook') enterPlay(); } });
}).catch((err) => console.warn('notebook and display:', err));
function openNotebook(at = null) {
  if (!notebook) return;
  closeLore();
  mode = 'notebook';
  desktop.unlock();
  touch?.show(false);
  hud.hidden = true;
  notebook.open(at);
}
addEventListener('pagehide', () => persist());
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
const body = world.player;
showRoom(startRoom);

const hero = inventor();
scene.add(hero.object3D);
let yaw = body.yaw, pitch = -0.08, acc = 0, stride = 0, gait = 'idle', gaitT = 0, mode = 'title', camMode = 'walk', camEase = 0;
let cam = null, bench = null, fade = 0, going = null, stepAcc = 0, shake = 0;
let eyeAt = null, eyeFov = null; // __game.eye: a checking view from anywhere
// The fade that mounts and dismounts a yard (core/curtain.js): queued, and a mount still to come is called off by leaving.
const curtain = createCurtain({ fade: FADE });
let session = null, pose = null, freshPage = null; // the work mounted at the bench; the inventor's last pose there {action, t}; a page just earned

// ── The interface: a dot to aim with, the place's name on arrival, hints, a fade between rooms.
const ui = document.getElementById('ui');
ui.innerHTML = '<div class="hud" hidden><div class="dot"></div><div class="place"><div class="name"></div><div class="when"></div><div class="rule"></div></div><div class="toast"><div class="t1"></div><div class="t2"></div></div><div class="hint"></div></div><div class="fade"></div>';
const hud = ui.querySelector('.hud'), placeEl = ui.querySelector('.place'), hintEl = ui.querySelector('.hint'), fadeEl = ui.querySelector('.fade'), toastEl = ui.querySelector('.toast');
let placeTimer = 0, toastTimer = 0;
function announce(id) {
  const r = ROOMS[id];
  placeEl.querySelector('.name').textContent = r.name;
  placeEl.querySelector('.when').textContent = r.id === 'hall' ? 'seven doorways into the past' : r.period;
  placeEl.classList.add('on');
  clearTimeout(placeTimer);
  placeTimer = setTimeout(() => placeEl.classList.remove('on'), 3800);
}
function hint(html) { if (hintEl.innerHTML !== html) hintEl.innerHTML = html; hintEl.classList.toggle('on', !!html); }
/** A note at the top of the screen for a few seconds: a page earned, something to know. */
function toast(title, sub = '', secs = 5) {
  toastEl.querySelector('.t1').textContent = title;
  toastEl.querySelector('.t2').innerHTML = sub;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), secs * 1000);
}

const input = createCommandState();
// Esc (or the pointer let go) with a lore card up closes the card rather than pausing.
const desktop = attachDesktop(view.renderer.domElement, input, { onPause: () => { if (loreUI?.shown) { closeLore(); return; } if (camMode === 'bench' || chooser?.shown) return; pause(); } });
const touch = TOUCH ? attachTouch(document.getElementById('touch'), { onPause: () => pause() }) : null;
touch?.show(false);
view.renderer.domElement.addEventListener('click', () => { if (mode === 'play' && camMode === 'walk' && !TOUCH && !desktop.locked()) desktop.lock(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !window.__game?.stayAwake) pause(); });

const overlay = document.getElementById('overlay');
function card(html) { overlay.innerHTML = `<div class="card">${html}</div>`; overlay.hidden = false; }
const CONTROLS = TOUCH
  ? '<div class="controls"><b>Left thumb</b><span>walk</span><b>Drag</b><span>look</span><b>Use</b><span>step up to a bench, do the step; talk to someone, read what you find</span><b>Tap</b><span>pick up, place, pour</span><b>✕</b><span>step back from the bench</span><b>✎</b><span>the notebook</span></div>'
  : '<div class="controls"><b>W A S D</b><span>walk (Shift to run)</span><b>Mouse</b><span>look</span><b>E</b><span>step up to a bench; there, do the step</span><b>E</b><span>out in a world: talk to someone, read what you find</span><b>Click</b><span>pick up and place, pour, turn</span><b>Drag · Wheel</b><span>look round the work, come closer</span><b>U</b><span>undo</span><b>Esc</b><span>step back from the bench, or pause</span><b>Tab</b><span>the notebook</span><b>M</b><span>sound on or off</span></div>';
function showTitle() {
  mode = 'title';
  hud.hidden = true;
  const first = !progress.cards.length && !Object.keys(progress.benches).length;
  const where = first
    ? '<p class="start">Start with the <b>Nile\'s shaduf</b>: through the second doorway on the left, at either bench.</p>'
    : `<p class="start">${content ? `${notebookTally(progress, content).found} of ${notebookTally(progress, content).total} pages in your notebook. ` : ''}Your half-built work waits at the benches.</p>`;
  if (!content && !first) contentReady.then(() => { if (mode === 'title') showTitle(); });
  card(`<h1>Inventors' Hall</h1><p class="story">A great workshop whose doorways open onto the workshops and laboratories of the past.<br>Walk through one, build what was built there with your own hands, and see why it worked.</p>${where}<div class="buttons"><button class="primary" id="go">${first ? 'Begin' : 'Carry on'}</button></div>${CONTROLS}`);
  document.getElementById('go').onclick = () => { enterPlay(); announce(world.roomId); if (first && world.roomId === 'hall') setTimeout(() => toast('Seven doorways', 'The Nile is the second on the left. Walk through its arch.', 6), 2600); };
}
function pause(again = false) {
  if (mode !== 'play' && !again) return;
  closeLore();
  mode = 'pause';
  touch?.show(false);
  card(`<h2>Paused</h2><p class="story">${ROOMS[world.roomId].name}</p><div class="buttons"><button class="primary" id="go">Carry on</button><button id="afresh">Start a new notebook</button></div>${CONTROLS}`);
  document.getElementById('go').onclick = () => enterPlay();
  document.getElementById('afresh').onclick = () => askAfresh();
}
/** Start a new notebook, once the player has said yes: everything made is cleared, the settings kept. */
function askAfresh() {
  const n = progress.cards.length, kept = Object.values(progress.benches).filter((w) => (w.kind === 'invention' ? w.log?.length > 0 && !w.finished : w.kind === 'experiment' ? w.index > 0 || w.sub > 0 : true)).length;
  card(`<h2>Start a new notebook?</h2><p class="story">This clears ${n === 1 ? 'the one page' : `all ${n} pages`} in your notebook${kept ? `, the half-built work at ${kept === 1 ? 'one bench' : `${kept} benches`}` : ''} and the machines on display, and starts again in the hall. It cannot be undone.</p><div class="buttons"><button id="no" class="primary">Keep my notebook</button><button id="yes">Clear it and start again</button></div>`);
  document.getElementById('no').onclick = () => pause(true);
  document.getElementById('yes').onclick = () => {
    if (camMode === 'bench') leaveBench({ now: true });
    startAfresh(progress);
    enterRoom(world, 'hall'); // so the save made as the page unloads agrees: a new notebook starts in the hall
    persist();
    location.reload();
  };
}
function enterPlay() {
  mode = 'play';
  clearPresses(input); // what was pressed while paused or reading does not fire now
  overlay.hidden = true;
  hud.hidden = false;
  touch?.show(true);
  if (!TOUCH && camMode === 'walk') desktop.lock();
  last = performance.now();
}
addEventListener('resize', () => view.resize());

// ── Benches ─────────────────────────────────────────────────────────────────────────────────────

/** The bench the inventor is standing at (within reach of where one works at it), or null. */
function benchHere() { return benchAt(world.room, body.pos); }
const chooser = createChooser({ touch: TOUCH, onChoose: (item) => begin(item), onClose: () => leaveBench() });

/** Step up to a bench and offer what can be made there. */
function stepUp(b) {
  bench = b; camMode = 'bench'; camEase = 0.9;
  body.bench = benchPoint(b);
  yaw = b.yaw ?? 0; pitch = 0;
  desktop.unlock();
  touch?.setMode('bench');
  input.mx = input.mz = 0;
  if (!content) { contentReady.then(() => { if (bench === b && !session) offer(b); }); return; }
  offer(b);
}
function offer(b) {
  const menu = benchMenu(world.roomId, b, { progress, content });
  if (menu.direct && menu.items.length === 1) begin(menu.items[0]);
  else chooser.show(menu);
}
/** Mount the chosen piece: a guided build in its yard (through a short fade), lab work on the bench. */
function begin(item) {
  if (!bench) return;
  const spec = mountSpec(world.roomId, bench, item);
  const b = bench;
  const go = () => {
    // Stepped back (Esc, ✕, walking off) while the curtain fell: nothing is mounted.
    if (bench !== b || camMode !== 'bench' || session) return;
    session = mountBench(spec, {
      scene, renderer: view.renderer, camera, quality: QUALITY_NAME, progress, content, sound, panelParent: document.body, touch: TOUCH,
      useStage, player: () => ({ x: body.pos.x, y: body.pos.y, z: body.pos.z }), on: benchEvent,
    });
    const s = session;
    pose = null; dimWant = 1;
    touch?.setMode(spec.kind === 'experiment' || spec.kind === 'free-lab' ? 'lab' : 'bench');
    hint('');
    s.ready?.then(() => { if (session !== s) return; lightDirty = true; if (s.placeholder) leaveBench(); }).catch((err) => { console.error(err); toast('That bench could not be set out', String(err.message ?? err)); leaveBench(); });
  };
  if (spec.stage) curtain.run(go, 'mount', fade); else go();
}
function benchEvent(name, detail) {
  if (name === 'pose') pose = { action: detail, t: 0 };
  else if (name === 'dark') dimWant = detail ? 0.12 : 1;
  else if (name === 'shake') shake = Math.max(shake, detail === 'large' ? 0.012 : detail === 'medium' ? 0.007 : 0.004);
  else if (name === 'say') toast(detail, '', 7);
  else if (name === 'saved') persist();
  else if (name === 'machinePage') { persist(); notebook?.refresh(); freshPage = detail.id; toast(`Written in your notebook: ${detail.name}`, TOUCH ? 'Tap ✎ to read it, under "Machines you built".' : 'Step back and press <b>Tab</b> to read it, under "Machines you built".', 7); }
  else if (name === 'displayed') { display?.sync(progress); toast('It stands on display in the hall', 'On a plinth down the nave, with its name on a brass plate.', 6); }
  else if (name === 'finished') {
    persist();
    display?.sync(progress);
    notebook?.refresh();
    pose = { action: 'cheer', t: 0 };
    if (detail.added) freshPage = detail.id; // the notebook opens on it next time
    if (detail.added) toast(`A new page in your notebook: ${detail.name}`, TOUCH ? 'Tap ✎ to read it.' : 'Press <b>Tab</b> to read it; it stands on display in the hall.', 7);
  }
}
/** Step back from the bench; the work stays kept there. */
function leaveBench({ relock = false, now = false } = {}) {
  if (camMode !== 'bench') return;
  chooser.hide();
  curtain.cancel('mount'); // a yard still waiting to be mounted is not
  const end = () => {
    if (camMode !== 'bench') return;
    if (session) { session.dispose(); session = null; }
    camMode = 'walk'; camEase = 0.9; bench = null; body.bench = null; pose = null;
    dim = dimWant = 1; lightDirty = true;
    camera.clearViewOffset();
    touch?.setMode('walk');
    input.lookDX = input.lookDY = input.edgeTurn = 0;
    persist();
    if (!TOUCH && mode === 'play' && relock) desktop.lock();
  };
  if (session?.spec.stage && !now) { if (!curtain.pending('dismount')) curtain.run(end, 'dismount', fade); } else { curtain.cancel('dismount'); end(); }
}

// ── The mouse at a bench: free of pointer lock, clicks in device coordinates, drag to look round.
const canvas = view.renderer.domElement;
const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
let down = null, moved = 0, hoverAt = null, hoverT = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!session || TOUCH) return;
  if (e.button === 2) { session.input({ type: 'rotate' }); return; } // right-click turns what is held
  if (e.button !== 0) return;
  down = { x: e.clientX, y: e.clientY }; moved = 0;
});
addEventListener('pointermove', (e) => {
  if (!session || TOUCH) return;
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) lookAround(dx, dy);
    down = { x: e.clientX, y: e.clientY };
  } else if (e.target === canvas) hoverAt = e;
});
addEventListener('pointerup', (e) => {
  if (!session || TOUCH || e.button !== 0) return;
  if (down && moved <= 4 && e.target === canvas) session.input({ type: 'click', ...ndc(e) });
  down = null;
});
canvas.addEventListener('wheel', (e) => { if (!session) return; e.preventDefault(); zoom(e.deltaY); }, { passive: false });
function lookAround(dx, dy) {
  if (session?.camera === 'lab') { const l = session.look; l.yaw = clamp(l.yaw - dx * 0.004, -0.9, 1.3); l.pitch = clamp(l.pitch + dy * 0.003, 0.2, 1.2); }
  else session?.input({ type: 'drag', dx, dy });
}
function zoom(delta) {
  if (session?.camera === 'lab') session.look.dist = clamp(session.look.dist * Math.exp(delta * 0.0012), 0.55, 3.2);
  else session?.input({ type: 'zoom', delta });
}
// Keys at a bench (the chooser's, then the work's); everything else goes on to the walking keys.
addEventListener('keydown', (e) => {
  if (mode !== 'play') return;
  if (loreUI.shown && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeLore(); return; }
  if (chooser.shown) { if (chooser.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
  if (camMode !== 'bench') return;
  if (e.code === 'Escape') {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!session?.escape?.()) leaveBench();
    return;
  }
  if (!session) return;
  // The free workshop has more keys of its own: Q turn, F stand up, T tip, Tab another fit, Enter
  // leave a rope's end free, Backspace take back.
  const own = session.shop ? ['KeyU', 'KeyR', 'KeyZ', 'Space', 'KeyQ', 'KeyF', 'KeyT', 'Tab', 'Enter', 'Backspace'] : ['KeyU', 'KeyR', 'KeyZ', 'Space'];
  if (own.includes(e.code)) { e.preventDefault(); if (e.code === 'Tab') e.stopImmediatePropagation(); session.input({ type: 'key', key: e.key }); }
}, true);

// ── Era lore: who and what is in reach, the card, the marks ─────────────────────────────────────

loreUI = createLoreUI({ parent: ui, hud, touch: TOUCH });
loreUI.onClick = () => closeLore();
/** This world's lore: its file, its sights' places, and which background people say which role. */
function loreOfRoom() {
  if (loreHere) return loreHere;
  const L = content?.lore?.[world.roomId];
  if (!L || !place) return null;
  const anchors = loreAnchors(world.room);
  const people = place.world?.people;
  const roles = new Map(L.people.map((p) => [p.id, p]));
  const talkers = people?.where ? [...matchRoster(rosterOf(world.room.world?.def?.people ?? []), anchors.people)].filter(([, id]) => roles.has(id)).map(([i, id]) => ({ i, id })) : [];
  const sights = anchors.sights.filter((a) => L.sights.some((s) => s.id === a.id));
  loreHere = { room: world.roomId, L, sights, talkers, people, roles };
  return loreHere;
}
/** Everyone and everything one might talk to or read, with where they are now. */
function loreCandidates(H, near = 40) {
  const out = [];
  for (const s of H.sights) if (Math.hypot(s.x - body.pos.x, s.z - body.pos.z) < near) out.push(s);
  for (const t of H.talkers) {
    const w = H.people.where(t.i);
    if (!w || Math.hypot(w.x - body.pos.x, w.z - body.pos.z) > near) continue;
    out.push({ kind: 'person', id: t.id, i: t.i, x: w.x, z: w.z, r: PERSON_REACH, at: { x: w.x, y: w.y + (w.eye ?? 1.5), z: w.z } });
  }
  return out;
}
/** What E would talk to or read here (null at a bench, in the hall, or with nothing in reach). */
function loreNear(bench = null) {
  const H = camMode === 'walk' && !stage ? loreOfRoom() : null;
  return H ? loreTarget({ pos: body.pos, yaw }, loreCandidates(H, 8), { bench }) : null;
}
const lowerThe = (t) => String(t ?? '').replace(/^(The|A|An)\s/, (m) => m.toLowerCase());
function loreHint(t) {
  const H = loreHere, k = TOUCH ? '<b>Use</b>' : '<b>E</b>';
  if (t.kind === 'person') return `${k} talk to ${theRole(H.roles.get(t.id)?.role)}`;
  return `${k} read: ${lowerThe(H.L.sights.find((s) => s.id === t.id)?.title)}`;
}
function openLore(t) {
  const H = loreHere;
  const entry = t.kind === 'person' ? H.roles.get(t.id) : H.L.sights.find((s) => s.id === t.id);
  if (!entry) return;
  const isNew = markFound(progress, H.room, entry.id);
  if (isNew) { persist(); notebook?.refresh(); }
  loreOpen = { entry, kind: t.kind, page: 0, from: { x: body.pos.x, z: body.pos.z }, i: t.i ?? null, isNew };
  showLorePage();
  if (t.kind === 'person') H.people.attend(t.i, body.pos);
}
function showLorePage() {
  const o = loreOpen, e = o.entry, H = loreHere;
  const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
  if (o.kind === 'person') loreUI.show({ kind: 'person', key: e.id, kicker: cap(e.role), text: e.lines[o.page], source: e.source, certainty: e.certainty, more: o.page < e.lines.length - 1, isNew: o.isNew && o.page === 0 });
  else loreUI.show({ kind: 'sight', key: e.id, kicker: cap(H.L.era?.name ?? ROOMS[H.room].name), title: e.title, text: e.text, source: e.source, certainty: e.certainty, more: false, isNew: o.isNew });
}
/** E with the card up: the next line, or close. */
function loreNext() {
  const o = loreOpen;
  if (o?.kind === 'person' && o.page < o.entry.lines.length - 1) { o.page++; showLorePage(); return; }
  closeLore();
}
function closeLore() {
  if (!loreOpen && !loreUI?.shown) return;
  if (loreOpen?.i != null) loreHere?.people?.attend(loreOpen.i, null);
  loreOpen = null;
  loreUI.hide();
}
/** The marks over the sights not yet read and, close by, the people not yet spoken to. */
function loreMarks() {
  const H = mode === 'play' && camMode === 'walk' && !stage && !going ? loreOfRoom() : null;
  if (!H) { loreUI.marks([], camera); return; }
  const items = [];
  for (const c of loreCandidates(H, MARK_FAR.sight)) {
    if (isFound(progress, H.room, c.id) || (loreOpen && c.i === loreOpen.i && c.i != null)) continue;
    const d = Math.hypot(c.x - body.pos.x, c.z - body.pos.z);
    if (c.kind === 'person' && d > MARK_FAR.person) continue;
    const y = c.kind === 'person' ? c.at.y + 0.55 : c.at.y;
    items.push({ key: c.id, kind: c.kind, x: c.at.x, y, z: c.at.z, d });
  }
  loreUI.marks(items, camera);
}

// ── The game's step ─────────────────────────────────────────────────────────────────────────────

function stepGame(dt) {
  if (touch) touch.apply(input);
  if (camMode === 'bench') {
    // At the bench the mouse and fingers work the bench, not the view: drags look round the work.
    if (TOUCH && (input.lookDX || input.lookDY)) lookAround(input.lookDX, input.lookDY);
    input.lookDX = input.lookDY = input.edgeTurn = 0;
  }
  yaw -= input.lookDX * SENS;
  yaw -= ((input.turn || 0) + clamp((input.edgeTurn || 0) * 1.5, -1, 1)) * 2.4 * dt;
  pitch = clamp(pitch - input.lookDY * SENS, -1.1, 0.9);
  input.lookDX = input.lookDY = 0;
  const cmd = takeCommand(input, yaw, pitch);
  if (going) return; // fading through a doorway
  if (curtain.busy) { if (camMode === 'bench' && cmd.leave) leaveBench(); return; } // fading into or out of a yard: only ✕ counts
  const here = camMode === 'walk' ? benchHere() : bench;
  // Era lore: the card up takes E (the next line, or close) and a click or tap (close); walking off closes it.
  if (loreOpen) {
    if (loreOpen.i != null) loreHere?.people?.attend(loreOpen.i, body.pos);
    if (Math.hypot(body.pos.x - loreOpen.from.x, body.pos.z - loreOpen.from.z) > 1.8 || camMode !== 'walk') closeLore();
  }
  const talk = camMode === 'walk' && !here && !chooser.shown && !loreOpen ? loreNear(here) : null;
  if (chooser.shown) { /* the chooser has the keys */ }
  else if (loreOpen && !cmd.notebook) { if (cmd.use) loreNext(); else if (cmd.act || cmd.tap) closeLore(); }
  else if (cmd.notebook) { openNotebook(freshPage); freshPage = null; return; }
  else if (camMode === 'bench') {
    if (cmd.leave) { leaveBench(); return; }
    if (cmd.use) { if (session) session.use(); else offer(bench); }
    if (session && cmd.rotate && TOUCH) session.input({ type: 'rotate' });
    if (session && cmd.tap) session.input({ type: 'click', x: cmd.tap.x, y: cmd.tap.y });
    if (session && cmd.reach) zoom(-cmd.reach * 160);
    if ((cmd.pour || cmd.heat) && session?.labBench) labButton(cmd.pour ? 'pour' : 'heat');
    if (Math.abs(cmd.mx) + Math.abs(cmd.mz) > 0.2) { leaveBench({ relock: true }); return; }
  } else if (cmd.use && here) {
    if (here.kind === 'desk') { openNotebook(); return; }
    stepUp(here);
  } else if (cmd.use && talk) openLore(talk);
  if (camMode === 'bench') hint(session && !TOUCH && session.camera === 'lab' ? (session.labBench?.world?.exp?.finished ? 'Done. <b>Esc</b> to step back' : session.labBench?.world?.free ? 'Click a jar, then a vessel · drag to look round · <b>Esc</b> step back' : '<b>E</b> the next step · <b>Z</b> undo · drag to look round · <b>Esc</b> step back') : '');
  else if (loreOpen) hint('');
  else if (talk) hint(loreHint(talk));
  else hint(here ? (here.kind === 'desk' ? '<b>E</b> read the notebook' : world.roomId === 'hall' ? '<b>E</b> the free workshop' : '<b>E</b> choose what to make here') : !TOUCH && !desktop.locked() && !desktop.free ? 'Click to look around' : '');
  let intent = cmd;
  if (camMode === 'bench') {
    // Step up to the bench's working place and face it (at a lab bench, a little to the left of
    // its middle, so the view over his right shoulder has the bench clear).
    const s = standPoint(bench);
    if (session?.camera === 'lab') { const r = rightOf(bench.yaw ?? 0); s.x -= r.x * 0.5; s.z -= r.z * 0.5; }
    const dx = s.x - body.pos.x, dz = s.z - body.pos.z;
    body.pos.x += dx * Math.min(1, dt * 6); body.pos.z += dz * Math.min(1, dt * 6);
    intent = { mx: 0, mz: 0 };
    body.yaw = bench.yaw ?? 0;
  } else body.yaw = yaw;
  acc += dt;
  let steps = 0;
  while (acc >= DT && steps < MAX_STEPS) {
    stepBody(body, intent, DT, world.collider);
    acc -= DT; steps++;
    const to = camMode === 'walk' ? portalAt(world, body.pos) : null;
    if (to && !going) { closeLore(); going = { to, t: 0 }; sound.play({ name: 'portal', gain: 0.8, pan: 0 }); break; }
  }
  if (steps === MAX_STEPS) acc = 0;
  // Footsteps on the boards, about every half stride.
  const v = Math.hypot(body.vel.x, body.vel.z);
  stepAcc += v * dt;
  if (v > 0.5 && stepAcc > (v > 4.5 ? 0.95 : 0.75)) { stepAcc = 0; sound.play({ name: 'step', gain: 0.35, pan: 0 }); }
}
/** The phone's Pour and Heat at a lab bench: they do the next step when it is a pour or a heating. */
function labButton(kind) {
  const lw = session.labBench.world, st = session.labBench.step;
  const a = st?.actions?.[st.sub];
  const k = a?.kind ?? a?.type;
  const fits = kind === 'pour' ? ['pour', 'add', 'transfer', 'fill'].includes(k) : ['heat', 'setTemp'].includes(k);
  if (lw?.exp && fits) session.use();
  else toast(kind === 'pour' ? 'Nothing to pour just now' : 'Nothing to heat just now', lw?.exp ? 'Tap <b>Use</b> for the next step.' : 'Tap a vessel, then the panel’s buttons.', 3);
}

/** Fading through a doorway or into a yard: out to black, change, back in. */
function stepFade(dt) {
  if (going) {
    going.t += dt;
    fade = Math.min(1, going.t / FADE);
    if (going.t >= FADE && !going.done) {
      going.done = true;
      enterRoom(world, going.to);
      showRoom(going.to);
      persist();
      yaw = body.yaw; pitch = -0.08; cam = null; camMode = 'walk'; bench = null;
      announce(going.to);
    }
    if (going.t >= FADE * 2.2) going = null;
  } else if (curtain.busy) {
    const was = curtain.pending('mount') || curtain.pending('dismount');
    fade = curtain.step(dt) ?? fade;
    if (was && !(curtain.pending('mount') || curtain.pending('dismount'))) cam = null; // the view changed in the dark
  } else fade = Math.max(0, fade - dt / FADE);
  fadeEl.style.opacity = String(fade);
  fadeEl.style.background = '#000';
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (!frameDue(now, last, FPS_CAP)) return; // a capped frame rate: the frames in between are not drawn, and the next one's dt covers them
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  draw(dt, now);
}
function draw(dt, now) {
  stats?.begin();
  if (mode === 'play') stepGame(dt);
  stepFade(mode === 'play' ? dt : 0);
  stats?.mark('game');
  if (session && mode === 'play') {
    // At a capped frame rate each drawn frame is two of the screen's: the work's sums (the fire, the
    // river, the boiler, the pours) are run in the steps they would have had at 60, so they come out the same.
    const n = PI_MODE ? Math.min(4, Math.max(1, Math.round(dt * 60))) : 1;
    for (let i = 0; i < n; i++) session.update(dt / n);
  }
  stats?.mark('session');
  // The room's light: dimmed while the prism's shutter is closed.
  if (Math.abs(dim - dimWant) > 0.004) { dim += (dimWant - dim) * Math.min(1, dt * 1.6); if (Math.abs(dim - dimWant) <= 0.004) dim = dimWant; lightDirty = true; }
  if (lightDirty) applyLight();
  // The inventor: placed on the body, his legs turned toward the way he moves; at a bench, the
  // pose the work asks for (reaching, pouring, turning), easing back to standing.
  let g = gaitFor(body);
  if (camMode === 'bench') {
    if (pose) { pose.t += dt; if (pose.t > (pose.action === 'cheer' ? 3 : 2.6) && pose.action !== 'hold') pose = null; }
    g = pose?.action ?? (session?.held ? 'hold' : 'idle');
  }
  if (g !== gait) { gait = g; gaitT = 0; }
  gaitT += dt;
  stride += (strideFor(body) - stride) * Math.min(1, dt * 10);
  hero.object3D.position.set(body.pos.x, body.pos.y, body.pos.z);
  hero.object3D.rotation.y = body.yaw;
  hero.setPose(gait, gaitT, stride);
  stats?.mark('hero');
  // The camera: behind the shoulder, or over the bench; easing between them. On the title, a slow
  // look round the inventor where he stands. A guided build or the free workshop drives it itself.
  const own = session?.camera === 'own' && !curtain.busy;
  if (own) {
    hero.object3D.visible = false;
    cam = null;
  } else if (mode === 'title') {
    const a = now / 12000;
    camera.position.set(body.pos.x + Math.sin(a) * 3.4, 1.75, body.pos.z - 2.6 + Math.cos(a) * 1.6);
    camera.lookAt(body.pos.x, 1.35, body.pos.z);
    hero.object3D.visible = true;
  } else {
    // Choosing at a bench: from behind the shoulder, looking down at it; working at it: over it.
    let target = camMode === 'bench' && !session ? cameraPose(body, bench?.yaw ?? yaw, -0.32, 'walk', world.collider) : cameraPose(body, yaw, pitch, camMode, world.collider);
    const lv = session?.camera === 'lab' ? session.labView(mode === 'play' ? dt : 0) : null;
    if (lv) {
      // Over his shoulder at the lab bench, but never into his head or his raised arms.
      const p = keepClear(lv.pos, body.pos);
      const d = lv.target.clone().sub(p).normalize();
      target = { pos: p, dir: { x: d.x, y: d.y, z: d.z }, dist: 2 };
    }
    camEase = Math.max(0, camEase - dt);
    cam = cam && (camEase > 0 || lv) ? easePose(cam, target, dt, lv ? 3 : 6) : { pos: { ...target.pos }, dir: { ...target.dir } };
    camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
    camera.lookAt(cam.pos.x + cam.dir.x, cam.pos.y + cam.dir.y, cam.pos.z + cam.dir.z);
    hero.object3D.visible = target.dist > 0.5 && !stage;
  }
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 0.03); }
  if (eyeAt) { camera.position.set(...eyeAt.from); camera.lookAt(...eyeAt.to); hero.object3D.visible = !eyeAt.hide; }
  // Hovering names things on the lab bench and lights the part under the mouse on a workbench.
  hoverT -= dt;
  if (session && hoverAt && hoverT <= 0 && !down) { session.input({ type: 'pointer', ...ndc(hoverAt), px: hoverAt.clientX, py: hoverAt.clientY }); hoverT = 0.08; hoverAt = null; }
  sound.setListener({ pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, yaw: Math.atan2(-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10]) });
  hud.classList.toggle('bench', camMode === 'bench');
  hud.classList.toggle('working', !!session);
  hud.classList.toggle('shop', !!session?.shop);
  stats?.mark('camera');
  if (stage) stage.update?.(view.time + dt); else place.update(view.time + dt, camera, body.pos);
  stats?.mark('world');
  loreMarks();
  stats?.mark('marks');
  view.render(dt);
  stats?.frame();
}

showTitle();
requestAnimationFrame(frame);

// For checking by hand and by script: __game.play() starts without pointer lock.
window.__game = {
  view, sound, scene, camera, world, hero, input, quality: QUALITY_NAME, pi: PI_MODE, stats,
  progress, persist, get display() { return display; }, get notebook() { return notebook; }, openNotebook,
  get body() { return world.player; }, get mode() { return mode; }, get camMode() { return camMode; }, get room() { return world.roomId; },
  get session() { return session; }, get chooser() { return chooser; }, get bench() { return bench; },
  /** The places built and kept just now (core/place-cache.js): the hall, here and the place before. */
  get places() { return built.ids(); },
  play() { mode = 'play'; overlay.hidden = true; hud.hidden = false; touch?.show(true); last = performance.now(); },
  look(dy, dp) { yaw += dy; pitch = clamp(pitch + dp, -1.1, 0.9); },
  /** Face a yaw and pitch. */
  face(y, p = pitch) { yaw = y; pitch = p; },
  /** Stand somewhere in the current room. */
  put(x, z, y = yaw) { body.pos.x = x; body.pos.z = z; body.pos.y = groundAt(world.room, x, z); body.vel.x = body.vel.z = 0; yaw = y; cam = null; },
  /** Go straight to a room. */
  go(id) { if (camMode === 'bench') leaveBench({ now: true }); enterRoom(world, id); showRoom(id); yaw = body.yaw; cam = null; announce(id); },
  /** Step up to a bench of this room by id (as walking to it and pressing E would). */
  benchUp(id) { const b = world.room.benches.find((q) => q.id === id); if (!b) return false; const s = standPoint(b); this.put(s.x, s.z, b.yaw ?? 0); stepUp(b); return true; },
  /** Choose an item in the open chooser by id. */
  choose(id) { const m = benchMenu(world.roomId, bench, { progress, content }); const it = m.items.find((i) => i.id === id); if (!it) return false; chooser.hide(); begin(it); return true; },
  leave() { leaveBench(); },
  /** Run the game on for some seconds with these controls held (checking only; works in a hidden tab). */
  step(secs, held = {}) {
    Object.assign(input, held);
    for (let t = 0; t < secs; t += DT) draw(DT, performance.now());
    for (const k of Object.keys(held)) input[k] = typeof input[k] === 'boolean' ? false : 0;
    return { ...body.pos };
  },
  /** Draw one frame now. */
  frame() { draw(0, performance.now()); },
  /** Look from one point at another instead of over the inventor's shoulder (checking only); eye() gives the view back. */
  eye(from = null, to = null, { fov = 0, hide = false } = {}) {
    eyeAt = from && to ? { from, to, hide } : null;
    eyeFov ??= camera.fov;
    camera.fov = eyeAt && fov ? fov : eyeFov; camera.updateProjectionMatrix();
  },
  /** Render a still at w x h and post it as a PNG to a local receiver on 127.0.0.1:port (checking only). */
  async shot(name, port, dir = 'screens', w = 1600, h = 1000) {
    const r = view.renderer, pr = r.getPixelRatio();
    r.setPixelRatio(1); r.setSize(w, h, false); view.post.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    draw(0, performance.now());
    const data = r.domElement.toDataURL('image/png');
    r.setPixelRatio(pr); view.resize();
    const res = await fetch(`http://127.0.0.1:${port}/save?dir=${dir}&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return res.status;
  },
  /** Era lore: what E would talk to or read here, open it, the card up, close it. */
  loreNear: () => loreNear(benchHere()),
  talk() { const t = loreNear(benchHere()); if (t) openLore(t); return t; },
  get loreCard() { return loreUI.card; },
  /** The world's background people (render/world-kit/people.js), for checking who stands where. */
  get people() { return place?.world?.people ?? null; },
  closeLore,
  stayAwake: false,
  THREE,
};
