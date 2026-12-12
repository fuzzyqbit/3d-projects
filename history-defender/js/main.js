// History Defender: the page. It only wires: the room's session (mission/session.js: the combat
// field and the mission, pure) is stepped at a fixed rate and drawn; what the session says happened
// goes to the actors, the effects, the HUD, the mission's cards and the sound.
//
// HEADQUARTERS (render/hq.js). E at the great table opens the map of history (choose a mission,
// read its brief), at the desk the casebook, at the rack the armoury. A portal is shut until its
// mission is open; walking into an open one fades through to its world.
//
// A MISSION, three acts (mission/mission.js has the rules):
//   investigate   walk, talk (E) and read (E). X says "this does not belong" at a thing or a sight,
//                 and "you are no local" with a person's card up. The scanner on the agent's forearm
//                 (and the ring on the HUD) glows nearer the things that do not belong, every one
//                 of which shows violet with a beacon over it until it is found (render/mission-kit.js).
//   fight         the Collectors warp in; click fires, right-click aims, R recharges, F squad follow
//                 or hold, G an order, hold E by a downed mate. The people duck and are never hurt;
//                 nobody talks or reads in a fight. At 0 HP the agent is recalled, never killed.
//   restore       at the mission's bench, E mounts the real build or experiment (scene/bench-session.js).
//                 While it is mounted the field and both clocks are frozen; Esc steps back with the
//                 work kept. `finished` heals the mission, once: the Collectors' things fade under a
//                 ripple, then "what would have been lost", then the debrief.
// A healed world is free to walk and talk in (sources back on people's cards); its benches do nothing.
//
// THE SIXTH, THE VAULT (docs/js/missions/vault.js), has its own three acts on the same engine:
//   send it home  at a return plinth E opens the thing's card: three choices of where and when it
//                 belongs (1, 2, 3, or a tap). Right: it flashes home and the engine's overload on
//                 the HUD rises. Wrong: the choice is struck out, the card says what is so, and the
//                 clock is charged. There is nobody to talk to and nothing for X.
//   fight         as everywhere; the Curator, at the engine, is held and does not escape.
//   shut it down  E at the engine's three stations, in order, a step an E; a station out of order
//                 is undone. The last step folds the Vault out of time: the screen whites out, the
//                 squad is at headquarters, and there the card, the debrief and the casebook follow.
//                 Its portal is not in the wall at all until the mine is healed, and once the
//                 Vault is gone it stands gold and shut (a replay, chosen at the map, opens it).
//
// Checking options: ?mute ?nosave ?room=<id> ?touch ?quality=low|high ?stats
//   ?pi (a Raspberry Pi: low quality, 30 fps drawn, fewer draw calls; render/pi.js)  ?fps=20..60 with ?pi
//   ?mission=<id> (go straight to that mission's world; with ?nosave a locked one is opened)
//   ?mission=fixture (the test fixture stands in for the Nile's mission: docs/js/missions/fixture.js)
//   ?fight=<encounter id> (with ?mission: that fight begins at once)
// window.__game is for checking by hand and by script (see the foot of this file).
import * as THREE from 'three';
import { chooseQuality } from './render/quality.js';
import { pi, createPacer } from './render/pi.js';
import { createRenderer } from './render/renderer.js';
import { createStats } from './render/stats.js';
import { buildRoomShell } from './render/room-shell.js';
import { releaseSurfaces } from './render/surfaces.js';
import { dressShell, shellOptions } from './render/rooms/index.js';
import { buildHQ } from './render/hq.js';
import { createActors } from './render/actors.js';
import { createEffects } from './render/effects.js';
import { createCamFx } from './render/camfx.js';
import { dressByRecord } from './render/mission-kit.js';
import { MISSION_ART } from './render/missions/index.js';
import { createSound, muteFromSearch } from './audio/sound.js';
import { clamp, rightOf, wrapAngle } from './core/geom.js';
import { cameraPose, easePose, benchPoint, keepClear, caseView } from './core/camera.js';
import { ROOMS, HUB, VAULT, createWorld, enterRoom, portalAt, standPoint, groundAt, sealPortal } from './core/rooms.js';
import { createCommandState, takeCommand, clearPresses } from './input/state.js';
import { attachDesktop } from './input/desktop.js';
import { attachTouch, TOUCH_HELP } from './input/touch.js';
import { guard, GUARD_FILL } from './art/guard.js';
import { load as loadSave, save as writeSave, startAfresh, missionRecord, replay as replayMission } from './core/save.js';
import { loadContent } from './core/content.js';
import { benchAt } from './core/bench-flow.js';
import { guideGhost } from './core/guide.js';
import { mountBench } from './scene/bench-session.js';
import { createCurtain } from './core/curtain.js';
import { placeCache } from './core/place-cache.js';
import { loadLore, loreAnchors, rosterOf, matchRoster, loreTarget, theRole, isFound, PERSON_REACH } from './core/lore.js';
import { createLoreUI, MARK_FAR } from './ui/lore.js';
import { createHud } from './ui/hud.js';
import { CONTROLS as MAC_KEYS } from './ui/hud-model.js';
import { createMissionUI, personCard, sightCard } from './ui/mission.js';
import { createCasebookUI } from './ui/casebook.js';
import { createHistoryMap, portalOpen, portalStates, PLACES, tearNews } from './ui/history-map.js';
import { createArmoury } from './ui/armoury.js';
import { MISSIONS, isMission } from './missions/index.js';
import { WORLD_DEFS } from './worlds/index.js';
import { createSession, stepSession, sessionAct, beginRestore, endRestore, sessionView, missionPeople, forceEncounter, returnTarget, stationTarget } from './mission/session.js';
import { wrongHere } from './mission/anomalies.js';
import { hasReturns, isShutdown } from './mission/mission.js';
import { sneakRole, SNEAK_TALK } from './mission/sneaks.js';
import { casebookPages } from './mission/casebook.js';
import { buy } from './mission/upgrades.js';
import { setPeople } from './combat/field.js';
import { diffFor } from './combat/difficulty.js';
import { aimAssist } from './combat/aim-assist.js';

const DT = 1 / 60, MAX_STEPS = 6, SENS = 0.0022, FADE = 0.35, HEAL_WAIT = 3.4;
/** The Vault folding out of time: how long the white takes to come up, and how long it takes to clear at headquarters before the card. */
const FOLD_SECS = 5.4, FOLD_CLEAR = 1.6;
const params = new URLSearchParams(location.search);
const TOUCH = matchMedia('(pointer: coarse)').matches || params.has('touch');
document.body.classList.toggle('touch', TOUCH);
// The save. ?nosave (every checking tab) reads it but never writes it, so a check cannot blank a real save.
const NOSAVE = params.has('nosave');
const progress = loadSave();
if (params.has('quality')) progress.settings.quality = chooseQuality(location.search, TOUCH);
// ?pi (Pi mode, render/pi.js) is always low, whatever the save says.
const PI = pi();
const QUALITY_NAME = PI ? 'low' : chooseQuality(params.has('quality') || !progress.settings.quality ? location.search : `?quality=${progress.settings.quality}`, TOUCH);
const view = createRenderer(document.getElementById('game'), QUALITY_NAME);
const { scene, camera, lighting } = view;
const Q = lighting.Q;
const stats = params.has('stats') ? createStats(view.renderer, { quality: PI ? `${QUALITY_NAME} pi` : QUALITY_NAME, sceneCalls: () => view.post.sceneCalls }) : null;

// Sound: silent from ?mute, silent whenever the tab is hidden, M toggles.
const sound = createSound({ startMuted: muteFromSearch(location.search) || progress.settings.muted });
/** A portal is red (the Collectors are in some world, or the work there is unfinished): headquarters' quiet alarm. */
const struck = () => Object.values(portalStates(progress)).some((st) => st === 'open' || st === 'active');
sound.setHidden(document.hidden);
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));
for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, () => sound.unlock(), { passive: true });

// ── The content (the guided pieces), the era lore and the missions. The fixture, asked for, stands
// in for the mission of its world (it is a small whole mission on the Nile, for checking the page).
let content = null;
try {
  const [c, L] = await Promise.all([loadContent(), loadLore().catch((err) => { console.warn('lore:', err); return {}; })]);
  content = c; c.lore = L;
} catch (err) { console.warn('content:', err); }
const WANT = params.get('mission');
const FIXTURE = WANT === 'fixture' ? (await import('./missions/fixture.js')).default : null;
const MISSIONS_HERE = FIXTURE ? Object.freeze({ ...MISSIONS, [FIXTURE.id]: FIXTURE }) : MISSIONS;
const defOf = (id) => (isMission(MISSIONS_HERE[id]) ? MISSIONS_HERE[id] : null);
if (WANT && NOSAVE) { const r = missionRecord(progress, FIXTURE?.id ?? WANT); if (r?.state === 'locked') r.state = 'open'; }

// ── The places: built the first time they are visited, one in the scene at a time. Headquarters is
// kept, and so are the place you are in and the one you came from (core/place-cache.js). A world
// whose people have changed (a mission's sneaks come or gone) is dropped and built as it now is.
const built = placeCache({
  build: (id) => (id === HUB
    ? buildHQ(ROOMS[HUB], { quality: QUALITY_NAME, motes: Math.round(Q.motes * 0.5), portals: portalStates(progress) })
    : dressShell(id, buildRoomShell(ROOMS[id], { motes: Math.round(Q.motes * 0.5), ...shellOptions(id) }), QUALITY_NAME)),
  pinned: [HUB],
});
const peopleKeys = new Map(); // world id → who stood there when it was built
const actors = createActors(scene), effects = createEffects(scene), camfx = createCamFx();
let place = null, stage = null, dress = null, S = null, body = null, people = null, cowerSet = null;
let loreUI = null, loreHere = null, loreOpen = null; // era lore: the card, this world's lore and who says what, the card up {entry, kind, page, from, i?}
let dim = 1, dimWant = 1, lightDirty = true;
const background = scene.background;

const startRoom = ROOMS[params.get('room')] ? params.get('room') : WANT && ROOMS[WANT] ? WANT : FIXTURE && params.has('fight') ? FIXTURE.world : ROOMS[progress.room] && !FIXTURE ? progress.room : HUB;
const world = createWorld({ room: startRoom });
const persist = () => (NOSAVE ? false : writeSave({ progress, roomId: world.roomId }));
addEventListener('pagehide', () => persist());
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

/** How far the camera sees: a world's horizon is far off; a room's or a yard's walls are near. */
function setFar(far = 400) {
  if (camera.far === far) return;
  camera.far = far;
  camera.updateProjectionMatrix();
}
/** The yard of a guided build in place of the room (or the room back, with null). The room goes with everything in it: its people, the mission's dressing. */
function useStage(s) {
  if (s) { scene.remove(place.group); scene.add(s.group); stage = s; setFar(s.far); actors.clear(); effects.clear(); }
  else { if (stage) scene.remove(stage.group); stage = null; scene.add(place.group); setFar(place.far); }
  scene.background = background;
  lightDirty = true;
}
/** The light now: the room's or the yard's, the lab bench's own lamps, dimmed for the prism. */
function applyLight() {
  const base = stage ? stage.light : place.light;
  const extra = session?.labBench?.lamps ?? [];
  const k = dim;
  const lamps = [...base.lamps.map((l) => (k < 0.999 ? { ...l, power: l.power * k } : l)), ...extra.map((l) => (k < 0.999 && !l.flicker ? { ...l, power: l.power * (0.3 + 0.7 * k) } : l))];
  lighting.setRoom({ ...base, lamps, sun: base.sun ? { ...base.sun, intensity: base.sun.intensity * k } : null, hemi: base.hemi ? { ...base.hemi, intensity: base.hemi.intensity * k } : null });
  if (k < 0.999) scene.environmentIntensity *= 0.12 + 0.88 * k;
  GUARD_FILL.value.copy(lighting.fill).multiplyScalar(0.15 + 0.85 * k); // dimmed with the room for the prism
  lightDirty = false;
}

/** Headquarters as the save has it: each portal's state, and the sixth's place in the wall solid until it can be walked through. */
function syncHub() {
  built.peek(HUB)?.setPortals(portalStates(progress));
  sealPortal(ROOMS[HUB], VAULT, !portalOpen(progress, VAULT));
}
/**
 * Stand in room `id` (world.player is already placed there by enterRoom): its place in the scene,
 * its session (a new field, the agent the field's player; the mission if one is on there), the
 * mission's people and dressing, and the mission told he has arrived.
 */
function showRoom(id) {
  if (place) scene.remove(place.group);
  closeLore();
  dress?.dispose(); dress = null;
  actors.clear(); effects.clear(); hud?.reset(); camfx.reset(); missionUI?.close();
  const room = ROOMS[id], def = defOf(id), rec = def ? missionRecord(progress, id) : null;
  // Who stands there: the world's own people, then the mission's sneaks. Changed since it was built: build it afresh.
  const key = missionPeople(room, def, rec);
  if (built.has(id) && peopleKeys.get(id) !== key) built.drop(id);
  peopleKeys.set(id, key);
  place = built.get(id); // frees the places neither here nor just left, then builds this one if need be
  releaseSurfaces(); // and the painted surfaces only a freed place used
  setFar(place.far);
  scene.add(place.group);
  if (id === HUB) syncHub();
  lightDirty = true;
  sound.setAmbience(id);
  sound.setAlarm(struck());
  loreHere = null;
  people = place.world?.people ?? null; cowerSet = null;
  // The session: the field's player is the agent, standing where the doorway put him.
  const was = rec?.state ?? null;
  S = createSession({ progress, def, room, content, lore: content?.lore?.[id] ?? null, seed: (Date.now() % 100000) + 1 });
  const p = S.field.player, w = world.player;
  Object.assign(p.pos, w.pos); p.vel.x = p.vel.y = p.vel.z = 0; p.yaw = w.yaw; p.onGround = true;
  world.player = body = p;
  setPeople(S.field, people);
  if (S.M) {
    const art = def.fixture ? null : MISSION_ART[id]?.dressMission;
    const healed = rec.state === 'healed';
    dress = art ? art(place.group, room, def, QUALITY_NAME) : dressByRecord(place.group, room, def, { quality: QUALITY_NAME, healed });
    if (healed) dress.setHealed(true, true);
    else {
      for (const f of rec.found) dress.setFound(f);
      for (const e of rec.won) dress.encounter(e, 'won');
      // the Vault part way through its shutdown (a reload): the Curator still held at its post, the stations done
      if (rec.act === 'restore' && isShutdown(def)) { const post = def.encounters.at(-1).boss?.posts?.[0]; if (post) dress.hold?.(post, 0); for (const q of rec.stations ?? []) dress.station?.(q); }
    }
  }
  lastAct = null;
  route(sessionAct(S, { type: 'arrive' }), { quiet: true });
  if (S.M) {
    missionUI?.arrival(def);
    // Walked in without the brief (the map was not read): it is given now, before anything happens.
    if (was === 'open' && !briefed.has(id) && !params.has('fight')) { briefed.add(id); missionUI.brief(def, () => missionUI.act('investigate', def)); }
  }
  if (params.has('fight') && S.live && !fought) { fought = true; startFight(params.get('fight')); }
}

// ── The interface: the page's own standing lines (a dot to aim with, the place's name on arrival,
// a hint, a note), the fight's HUD, the mission's cards, the lore card, and the three books of
// headquarters (the map, the casebook, the armoury).
const ui = document.getElementById('ui');
ui.innerHTML = '<div class="hud" hidden><div class="dot"></div><div class="place"><div class="name"></div><div class="when"></div><div class="rule"></div></div><div class="toast"><div class="t1"></div><div class="t2"></div></div><div class="hint"></div></div><div class="fade"></div>';
const hudEl = ui.querySelector('.hud'), dotEl = ui.querySelector('.dot'), placeEl = ui.querySelector('.place'), hintEl = ui.querySelector('.hint'), fadeEl = ui.querySelector('.fade'), toastEl = ui.querySelector('.toast');
const hud = createHud(ui);
hud.el.style.display = 'none';
let placeTimer = 0, toastTimer = 0, lastAct = null, fought = false, healing = null, owed = null;
const briefed = new Set(); // missions whose brief has been read this visit to the game
function announce(id) {
  const r = ROOMS[id];
  placeEl.querySelector('.name').textContent = PLACES[id] ?? r.name;
  placeEl.querySelector('.when').textContent = id === HUB ? r.period : defOf(id) && S?.M ? '' : r.period;
  placeEl.classList.toggle('on', id === HUB || !S?.M); // a mission's world is announced by the mission's own banner
  clearTimeout(placeTimer);
  placeTimer = setTimeout(() => placeEl.classList.remove('on'), 3800);
}
function hint(html) { if (hintEl.innerHTML !== html) hintEl.innerHTML = html; hintEl.classList.toggle('on', !!html); }
/** A note at the top of the screen for a few seconds: something to know. */
function toast(title, sub = '', secs = 5) {
  toastEl.querySelector('.t1').textContent = title;
  toastEl.querySelector('.t2').innerHTML = sub;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), secs * 1000);
}

const missionUI = createMissionUI({ parent: ui, touch: TOUCH });
const casebook = createCasebookUI({ parent: ui, touch: TOUCH });
/** The casebook, over whatever else is up (the debrief opens it and is still there when it is shut). */
function openCasebook(at) {
  casebook.open(casebookPages(progress, MISSIONS_HERE, { room: world.roomId }), at);
  if (casebook.el) ui.appendChild(casebook.el);
}
const map = createHistoryMap({
  parent: ui, touch: TOUCH, missions: MISSIONS_HERE,
  onChoose: (id, { replay: again } = {}) => {
    if (again) { replayMission(progress, id); persist(); syncHub(); sound.setAlarm(struck()); lightDirty = true; }
    map.close();
    briefed.add(id);
    missionUI.brief(MISSIONS_HERE[id], () => toast(PLACES[id] ?? ROOMS[id].name, 'Its portal stands open. Walk through.', 7), () => map.open(progress, id));
  },
});
const armoury = createArmoury({ parent: ui, touch: TOUCH, onBuy: (track) => { if (buy(progress, track)) persist(); } });
/** A card that waits is up (the brief, the debrief, a book): the game holds still for it and the mouse is free. */
const waiting = () => missionUI.shown || casebook.shown || map.shown || armoury.shown;

/**
 * What the mission says happened, shown: its notices and banners, the dressing, the people, the
 * save. (The session has already done what the field must do about it.) quiet: on arriving, no banner.
 */
function route(list, { quiet = false, accused = null } = {}) {
  let save = false;
  for (const e of list) {
    switch (e.type) {
      case 'act': if (e.act !== lastAct) { if (lastAct !== null && !quiet && e.act !== 'done') missionUI.act(e.act, S.def); lastAct = e.act; } break;
      // The Vault: a thing sent home (its case empties in a flash, the card goes), a wrong choice (the card says why), the engine's stations.
      case 'returned': dress?.setFound(e.id); missionUI.returnAnswer(e); missionUI.returned(e); break;
      case 'wrongReturn': missionUI.returnAnswer(e); break;
      case 'stationDone': dress?.station?.(e.id); missionUI.station(e); break;
      case 'stationWrong': missionUI.station(e); break;
      case 'found': dress?.setFound(e.id); missionUI.found(e); break;
      case 'wrongMark': missionUI.wrongMark(e); break;
      case 'exposed': {
        const sneak = S.def.sneaks.find((q) => q.id === e.sneak);
        hideSneak(e.sneak);
        closeLore();
        missionUI.exposed({ ...e.correction, role: sneak?.role }, { later: true }); // (its skirmish has the screen: the whole correction when it is over)
        break;
      }
      case 'wrongAccusation': closeLore(); missionUI.wrongAccusation({ role: e.role, source: accused?.source ?? null, penalty: e.penalty }); break;
      case 'startEncounter': closeLore(); missionUI.hush(); dress?.encounter(e.id, 'rifts'); break; // (what a notice said is in the debrief and the casebook; a fight needs the whole picture)
      case 'yield': missionUI.yielded(e.name); break;
      case 'hint': missionUI.hint(e.text); break;
      case 'corrections': owed = e.corrections; break;
      case 'healed': healing = { t: 0, def: S.def, debrief: null, fold: world.roomId === VAULT }; break;
      case 'debrief': if (healing) healing.debrief = e.debrief; break;
      case 'save': save = true; break;
      default: break;
    }
    sound.play(e);
  }
  if (save) persist();
}
/** A sneak's figure leaves the world (exposed: a Collector stands there instead; healed: it is gone with the rest). */
function hideSneak(id) {
  const H = loreOfRoom(), talk = `${SNEAK_TALK}${id}`;
  const t = H?.talkers.find((q) => q.id === talk);
  if (!t) return;
  people?.hide?.(t.i);
  H.talkers = H.talkers.filter((q) => q !== t);
}
/** The timeline heals: the Collectors' things fade under a ripple, the sneaks never caught go with them. */
function healWorld() {
  sound.play({ name: 'heal', gain: 0.8, pan: 0 });
  dress?.setHealed(true);
  for (const s of S.def?.sneaks ?? []) hideSneak(s.id);
  closeLore();
}

const input = createCommandState();
// Esc (or the pointer let go) with a lore card up closes the card rather than pausing; a waiting card and the bench have the mouse free anyway.
const desktop = attachDesktop(view.renderer.domElement, input, { onPause: () => { if (loreUI?.shown) { closeLore(); return; } if (camMode === 'bench' || waiting() || freed) return; pause(); } });
const touch = TOUCH ? attachTouch(document.getElementById('touch'), { onPause: () => pause() }) : null;
touch?.show(false);
view.renderer.domElement.addEventListener('click', () => { if (mode === 'play' && camMode === 'walk' && !TOUCH && !waiting() && !desktop.locked()) desktop.lock(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !window.__game?.stayAwake) pause(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyM' && mode === 'play') { sound.setMuted(!sound.muted); progress.settings.muted = sound.muted; persist(); } });

const overlay = document.getElementById('overlay');
function card(html) { overlay.innerHTML = `<div class="card">${html}</div>`; overlay.hidden = false; }
const CONTROLS = TOUCH
  ? `<div class="controls">${TOUCH_HELP.map(([touch, does]) => `<b>${touch}</b><span>${does}</span>`).join('')}</div>`
  : `<div class="controls">${MAC_KEYS.mac.map(([key, does]) => `<b>${key}</b><span>${does}</span>`).join('')}</div>`;
function showTitle() {
  mode = 'title';
  hudEl.hidden = true;
  card(`<h1>History Defender</h1><p class="story">Thieves from the far future are stealing the past and changing it.<br>Step through a portal, learn what is true there, and put history right.</p><p class="start">Nobody is hurt: a stunned thief flashes back to its own time. Begin at the great table, with the map of history.</p><div class="buttons"><button class="primary" id="go">Begin</button></div>${CONTROLS}`);
  document.getElementById('go').onclick = () => { enterPlay(); announce(world.roomId); };
}
function pause(again = false) {
  if (mode !== 'play' && !again) return;
  closeLore();
  mode = 'pause';
  touch?.show(false);
  const easy = !!progress.settings.easy;
  card(`<h2>Paused</h2><p class="story">${PLACES[world.roomId] ?? ROOMS[world.roomId].name}</p><div class="buttons"><button class="primary" id="go">Carry on</button><button id="easy">Easier fights: ${easy ? 'on' : 'off'}</button><button id="afresh">Start afresh</button></div>${CONTROLS}`);
  document.getElementById('go').onclick = () => enterPlay();
  document.getElementById('easy').onclick = () => {
    progress.settings.easy = !easy;
    S.field.easy = !easy; S.field.diff = diffFor(S.def?.n ?? 1, { easy: !easy });
    persist(); pause(true);
  };
  document.getElementById('afresh').onclick = () => askAfresh();
}
/** Start afresh, once the player has said yes: everything done is cleared, the settings kept. */
function askAfresh() {
  card('<h2>Start afresh?</h2><p class="story">This clears every mission, commendation and upgrade, everything you have found, and the half-built work at the benches, and starts again at headquarters. It cannot be undone.</p><div class="buttons"><button id="no" class="primary">Keep it</button><button id="yes">Clear it and start again</button></div>');
  document.getElementById('no').onclick = () => pause(true);
  document.getElementById('yes').onclick = () => {
    if (camMode === 'bench') leaveBench({ now: true });
    startAfresh(progress);
    enterRoom(world, HUB); // so the save made as the page unloads agrees: a fresh start is at headquarters
    persist();
    location.reload();
  };
}
function enterPlay() {
  mode = 'play';
  clearPresses(input); // what was pressed while paused or reading does not fire now
  overlay.hidden = true;
  hudEl.hidden = false;
  touch?.show(!waiting()); // a card that waits is under the phone's buttons: with them up it could not be answered
  if (!TOUCH && camMode === 'walk' && !waiting()) desktop.lock();
  last = performance.now();
}
addEventListener('resize', () => view.resize());

// ── The benches. Headquarters' three open its books. A world's benches do nothing but the
// mission's own, and that only when every stolen thing is won back: then E mounts the restore.

let yaw = 0, pitch = -0.08, acc = 0, orderDue = false, mode = 'title', camMode = 'walk', camEase = 0, fov = camera.fov;
const BASE_FOV = camera.fov;
let cam = null, bench = null, fade = 0, fold = 0, going = null, stepAcc = 0, shake = 0, freed = false;
let eyeAt = null, eyeFov = null; // __game.eye: a checking view from anywhere
// The fade that mounts and dismounts a yard (core/curtain.js): queued, and a mount still to come is called off by leaving.
const curtain = createCurtain({ fade: FADE });
let session = null, pose = null; // the work mounted at the bench; the agent's last pose there {action, t}
// The agent as he stands at a lab bench (the field's own figure is its actor; at a bench the work poses him).
const benchHero = guard({ who: 'agent' });
benchHero.object3D.visible = false;
scene.add(benchHero.object3D);

const DESKS = { map: 'the map of history', desk: 'the casebook', armoury: 'the armoury' };
/** What E would do at the bench he stands at: {bench, kind: 'map' | 'desk' | 'armoury' | 'restore'}, or null. */
function benchHere() {
  const b = benchAt(world.room, body.pos);
  if (!b) return null;
  if (b.kind) return DESKS[b.kind] ? { bench: b, kind: b.kind } : null;
  const o = S.live && S.M.rec.act === 'restore' && S.field.state !== 'fight' ? S.def.restore : null;
  return o && o.bench === b.id ? { bench: b, kind: 'restore' } : null;
}
function useBench(h) {
  if (h.kind === 'map') map.open(progress);
  else if (h.kind === 'desk') openCasebook();
  else if (h.kind === 'armoury') armoury.open(progress);
  else if (h.kind === 'restore') {
    const spec = beginRestore(S);
    if (!spec) { toast('Not yet', 'Something stolen is still to be won back.', 4); return; }
    missionUI.close(); // the bench's own panel has the screen now
    stepUp(h.bench);
    begin(spec);
  }
}
/** Step up to a bench: the camera over it, the mouse free, the walking stopped. */
function stepUp(b) {
  closeLore();
  bench = b; camMode = 'bench'; camEase = 0.9;
  body.bench = benchPoint(b);
  yaw = b.yaw ?? 0; pitch = 0;
  desktop.unlock();
  touch?.setMode('bench');
  input.mx = input.mz = 0;
}
/** Mount the restore: a guided build in its yard (through a short fade), an experiment on the bench. */
function begin(spec) {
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
    touch?.setMode(spec.kind === 'experiment' ? 'lab' : 'bench');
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
  else if (name === 'finished') {
    // The work is done as it was really done: the mission heals, once. He may stand and look at it.
    route(endRestore(S, { finished: true, stay: true }));
    persist();
    pose = { action: 'cheer', t: 0 };
    toast(`Done: ${detail.name}`, TOUCH ? 'Tap ✕ to step back.' : '<b>Esc</b> to step back.', 9);
  }
}
/** Step back from the bench; the work stays kept there. */
function leaveBench({ relock = false, now = false } = {}) {
  if (camMode !== 'bench') return;
  curtain.cancel('mount'); // a yard still waiting to be mounted is not
  const end = () => {
    if (camMode !== 'bench') return;
    if (session) { session.dispose(); session = null; }
    route(endRestore(S, { finished: false })); // the field and the clocks run again
    toastEl.classList.remove('on');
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
// Keys: a card that waits has them first (the brief, the debrief, a book), then the lore card's
// Esc, then the bench's; everything else goes on to the walking keys.
addEventListener('keydown', (e) => {
  if (mode !== 'play') return;
  const book = casebook.shown ? casebook : map.shown ? map : armoury.shown ? armoury : missionUI.shown ? missionUI : null;
  if (book) { book.key(e); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (loreUI.shown && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeLore(); return; }
  if (camMode !== 'bench') return;
  if (e.code === 'Escape') {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!session?.escape?.()) leaveBench();
    return;
  }
  if (!session) return;
  if (['KeyU', 'KeyR', 'KeyZ', 'Space'].includes(e.code)) { e.preventDefault(); session.input({ type: 'key', key: e.key }); }
}, true);

// ── Era lore: who and what is in reach, the card, the marks ─────────────────────────────────────

loreUI = createLoreUI({ parent: ui, hud: hudEl, touch: TOUCH });
loreUI.onClick = () => closeLore();
loreUI.onAction = () => pressX();
/** This world's lore: its file, its sights' places, and which of the people there say which role (a sneak says its own). */
function loreOfRoom() {
  if (loreHere) return loreHere;
  const L = content?.lore?.[world.roomId];
  if (!L || !place) return null;
  const anchors = loreAnchors(world.room);
  const roles = new Map(L.people.map((p) => [p.id, p]));
  if (S.live) for (const s of S.def.sneaks) if (!S.M.rec.caught.includes(s.id)) roles.set(`${SNEAK_TALK}${s.id}`, sneakRole(S.def, `${SNEAK_TALK}${s.id}`));
  const talkers = people?.where ? [...matchRoster(rosterOf(world.room.world?.people ?? []), anchors.people)].filter(([, id]) => roles.has(id)).map(([i, id]) => ({ i, id })) : [];
  const sights = anchors.sights.filter((a) => L.sights.some((s) => s.id === a.id));
  loreHere = { room: world.roomId, L, sights, talkers, roles };
  return loreHere;
}
/** Everyone and everything one might talk to or read, with where they are now. */
function loreCandidates(H, near = 40) {
  const out = [];
  for (const s of H.sights) if (Math.hypot(s.x - body.pos.x, s.z - body.pos.z) < near) out.push(s);
  for (const t of H.talkers) {
    const w = people.where(t.i);
    if (!w || Math.hypot(w.x - body.pos.x, w.z - body.pos.z) > near) continue;
    out.push({ kind: 'person', id: t.id, i: t.i, x: w.x, z: w.z, r: PERSON_REACH, at: { x: w.x, y: w.y + (w.eye ?? 1.5), z: w.z } });
  }
  return out;
}
/** What E would talk to or read here (null at a bench, in a fight, in headquarters, or with nothing in reach). */
function loreNear() {
  const H = camMode === 'walk' && !stage && S.field.state !== 'fight' ? loreOfRoom() : null;
  return H ? loreTarget({ pos: body.pos, yaw }, loreCandidates(H, 8)) : null;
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
  // The session notes real lore found (never a sneak) and tells the mission; a slip shown is heard.
  route(sessionAct(S, { type: 'talk', kind: t.kind, id: t.id, at: [t.x, t.z] }));
  if (!S.talk) return; // a fight began
  loreOpen = { entry, kind: t.kind, page: 0, from: { x: body.pos.x, z: body.pos.z }, i: t.i ?? null, isNew: S.talk.isNew };
  showLorePage();
  if (t.kind === 'person') people.attend(t.i, body.pos);
}
function showLorePage() {
  const o = loreOpen, H = loreHere;
  const ctx = { mission: S.live ? S.def : null, healed: !S.live, isNew: o.isNew };
  loreUI.show(o.kind === 'person' ? personCard(o.entry, o.page, ctx) : sightCard(o.entry, { ...ctx, kicker: H.L.era?.name ?? ROOMS[H.room].name }));
}
/** E with the card up: the next line, or close. */
function loreNext() {
  const o = loreOpen;
  if (o?.kind === 'person' && o.page < o.entry.lines.length - 1) { o.page++; route(sessionAct(S, { type: 'page', page: o.page })); showLorePage(); return; }
  closeLore();
}
function closeLore() {
  if (!loreOpen && !loreUI?.shown) return;
  if (loreOpen?.i != null) people?.attend?.(loreOpen.i, null);
  loreOpen = null;
  if (S) sessionAct(S, { type: 'close' });
  loreUI.hide();
}
/**
 * While a return card is up: the view of its case, the thing where the card leaves the picture
 * clear (the card stands aside, at the right; on a window too narrow for that the view is the
 * walker's own). Null when no such card is up.
 */
let returning = null;
function caseViewNow() {
  if (!returning || missionUI.kind !== 'return' || camMode !== 'walk') return null;
  const left = missionUI.asideLeft; // where the card's left edge is, of the window's width
  if (!(left > 0.3)) return null;
  return caseView(returning.at, returning.look, { fov: BASE_FOV, aspect: camera.aspect, at: clamp(left / 2, 0.14, 0.34) });
}
/** E at a return plinth: the thing's card, which waits; a choice is the mission's to answer (route shows what it says). */
function openReturn(thing) {
  closeLore();
  returning = thing;
  missionUI.returnCard(thing, { onChoose: (choice) => route(sessionAct(S, { type: 'return', id: thing.id, choice })), onClose: () => {} });
}
/** X: "you are no local" with a person's card up; else "this does not belong" at the thing or the sight in reach. */
function pressX() {
  if (!S.live || camMode !== 'walk' || S.field.state === 'fight') return;
  const H = loreOfRoom(), accused = loreOpen?.kind === 'person' ? loreOpen.entry : null;
  const out = sessionAct(S, { type: 'x', walker: { pos: body.pos, yaw }, sights: H?.sights ?? [] });
  if (!out.length) {
    if (loreOpen) return;
    if (hasReturns(S.def)) toast('Nothing to call out here', `Stand at a plinth and press ${TOUCH ? '<b>Use</b>' : '<b>E</b>'} to send the thing home.`, 4);
    else toast('Nothing here to call out', 'Stand at the thing and face it, then <b>X</b>.', 3);
    return;
  }
  if (out.some((e) => e.type === 'found' || e.type === 'wrongMark')) closeLore();
  route(out, { accused });
}
/** The marks over the sights not yet read and, close by, the people not yet spoken to. In a mission the people carry none (a sneak could not). */
function loreMarks() {
  const H = mode === 'play' && camMode === 'walk' && !stage && !going && S.field.state !== 'fight' ? loreOfRoom() : null;
  if (!H) { loreUI.marks([], camera); return; }
  const items = [];
  for (const c of loreCandidates(H, MARK_FAR.sight)) {
    if (c.kind === 'person' && S.live) continue;
    if (isFound(progress, H.room, c.id) || (loreOpen && c.i === loreOpen.i && c.i != null)) continue;
    const d = Math.hypot(c.x - body.pos.x, c.z - body.pos.z);
    if (c.kind === 'person' && d > MARK_FAR.person) continue;
    const y = c.kind === 'person' ? c.at.y + 0.55 : c.at.y;
    items.push({ key: c.id, kind: c.kind, x: c.at.x, y, z: c.at.z, d });
  }
  loreUI.marks(items, camera);
}

// ── The game's step ─────────────────────────────────────────────────────────────────────────────

/** A field event, shown and heard. */
function fieldEvent(ev) {
  const f = S.field;
  effects.handle(ev, f);
  hud.event(ev, f);
  if (ev.type === 'shot' && ev.owner === body) camfx.recoil(body.ads ? 0.5 : 1);
  else if (ev.type === 'hurt' && ev.target === body) camfx.addTrauma(Math.min(0.35, 0.1 + ev.amount / 60));
  else if (ev.type === 'recalled') { camfx.reset(); yaw = body.yaw; pitch = body.pitch; cam = null; }
  else if (ev.type === 'bystanderBrushed') people?.flinch?.(ev.i);
  else if (ev.type === 'encounterWon') dress?.encounter(ev.id, 'won');
  else if (ev.type === 'bossCaptured') { dress?.hold?.(ev.pos, ev.target?.yaw ?? 0); missionUI.held(); } // it stays, on its knees, while the engine is shut down
  sound.play(ev);
}
/** Begin a fight of this mission now, from its rally point (checking: ?fight, __game.startEncounter). */
function startFight(id) {
  if (!forceEncounter(S, id)) return false;
  closeLore();
  dress?.encounter(id, 'rifts');
  yaw = body.yaw; pitch = 0; cam = null; lastAct = 'fight';
  return true;
}

function stepGame(dt) {
  if (touch) touch.apply(input);
  const atBench = camMode === 'bench';
  if (atBench) {
    // At the bench the mouse and fingers work the bench, not the view: drags look round the work.
    if (TOUCH && (input.lookDX || input.lookDY)) lookAround(input.lookDX, input.lookDY);
    input.lookDX = input.lookDY = input.edgeTurn = 0;
  }
  // A card that waits holds the game still, and has the mouse free.
  const held = waiting();
  if (held !== freed) {
    freed = held;
    if (held) { desktop.unlock(); touch?.show(false); } else { clearPresses(input); touch?.show(true); if (!TOUCH && camMode === 'walk') desktop.lock(); }
  }
  if (held) { clearPresses(input); hint(''); return; }
  yaw -= input.lookDX * SENS;
  yaw -= ((input.turn || 0) + clamp((input.edgeTurn || 0) * 1.5, -1, 1)) * 2.4 * dt;
  pitch = clamp(pitch - input.lookDY * SENS, -1.1, 0.9);
  input.lookDX = input.lookDY = 0;
  const fighting = S.field.state === 'fight';
  if (TOUCH && fighting && !atBench) ({ yaw, pitch } = aimAssist(S.field, yaw, pitch, dt));
  const cmd = takeCommand(input, yaw, pitch, atBench ? 'bench' : 'field');
  if (going) return; // fading through a doorway
  if (curtain.busy) { if (atBench && cmd.leave) leaveBench(); return; } // fading into or out of a yard: only ✕ counts
  if (atBench) return stepBench(cmd, dt);

  if (!fighting && missionUI.kept) missionUI.calm(); // what a fight kept back (a sneak's correction) is told now
  touch?.setMode(fighting ? 'fight' : 'walk');
  touch?.setMark(S.live && !fighting && !hasReturns(S.def)); // (the Vault has nothing to call out: its things are sent home with Use)
  // wherever X would be heard (a sight can be called out too); at a thing not yet found X has a prompt of its own now (the ruling "Purple finds")
  const here = fighting ? null : benchHere();
  // Era lore: the card up takes E (the next line, or close), X (call it out) and a click or tap (close); walking off closes it, and so does a fight.
  if (loreOpen) {
    if (loreOpen.i != null) people?.attend?.(loreOpen.i, body.pos);
    if (fighting || Math.hypot(body.pos.x - loreOpen.from.x, body.pos.z - loreOpen.from.z) > 1.8) closeLore();
  }
  const talk = !fighting && !here && !loreOpen ? loreNear() : null;
  // The Vault: the thing under glass in front of him, or the engine's station he stands at.
  const walker = { pos: body.pos, yaw };
  const plinth = !fighting && !healing ? returnTarget(S, walker) : null, stn = !fighting && !healing ? stationTarget(S, walker) : null;
  // A thing that does not belong, not yet found, that X would find from here: X says so (the scanner has shown it already).
  const wrong = S.live && !fighting && !healing && !hasReturns(S.def) && wrongHere(S.M, walker) ? `${TOUCH ? '<b>Mark</b>' : '<b>X</b>'} this does not belong` : '';
  let fire = cmd.fire;
  if (loreOpen) {
    fire = false;
    if (cmd.mark) pressX(); else if (cmd.use) loreNext(); else if (cmd.click || cmd.tap) closeLore();
  } else if (cmd.casebook && !fighting) openCasebook(S.def?.id);
  else if (cmd.use && here) useBench(here);
  else if (cmd.use && talk && !S.field.useHint) openLore(talk);
  else if (cmd.use && plinth && !S.field.useHint) openReturn(plinth);
  else if (cmd.use && stn && !S.field.useHint) route(sessionAct(S, { type: 'station', id: stn.station.id }));
  else if (cmd.mark) pressX();
  if (camMode !== 'walk') return; // stepped up to the bench
  // What E or X would do here.
  const k = TOUCH ? '<b>Use</b>' : '<b>E</b>';
  if (loreOpen || fighting) hint('');
  else if (here) hint(here.kind === 'restore' ? `${k} ${lowerThe(S.def.restore.title)}` : `${k} ${DESKS[here.kind]}`);
  else if (talk) hint(wrong ? `${loreHint(talk)} · ${wrong}` : loreHint(talk));
  else if (wrong) hint(wrong);
  else if (plinth) hint(`${k} send it home: ${lowerThe(plinth.title)}`);
  else if (stn) hint(`${k} ${stn.prompt}`);
  else hint(!TOUCH && !desktop.locked() && !desktop.free ? 'Click to look around' : '');

  // The field, at its fixed step: the agent walks and fires in it, everyone else is stepped with him.
  // An order is one press (G, or the phone's button): it waits for the next fixed step, which may not fall in this frame.
  orderDue ||= cmd.order;
  const fc = { mx: cmd.mx, mz: cmd.mz, yaw, pitch, run: cmd.run, fire, ads: cmd.ads, reload: cmd.reload, squad: cmd.squad, order: orderDue, use: cmd.useHeld };
  acc += dt;
  let steps = 0;
  while (acc >= DT && steps < MAX_STEPS) {
    const r = stepSession(S, fc, DT, { clock: !loreOpen });
    fc.order = orderDue = false;
    acc -= DT; steps++;
    for (const ev of r.fieldEvents) fieldEvent(ev);
    if (r.effects.length) route(r.effects);
    const to = portalAt(world, body.pos);
    if (to && !going && (world.roomId !== HUB || portalOpen(progress, to))) { leaveFor(to); break; }
  }
  if (steps === MAX_STEPS) acc = 0;
  if (cowerSet !== S.cowering) { cowerSet = S.cowering; people?.setCower?.(cowerSet); }
  // Footsteps, about every half stride.
  const v = Math.hypot(body.vel.x, body.vel.z);
  stepAcc += v * dt;
  if (v > 0.5 && stepAcc > (v > 4.5 ? 0.95 : 0.75)) { stepAcc = 0; sound.play({ name: 'step', gain: 0.35, pan: 0 }); }
}
/** At the bench: E does the step in front, the mouse and fingers work it, walking away or ✕ steps back. Nothing of the field moves. */
function stepBench(cmd, dt) {
  if (cmd.leave) { leaveBench(); return; }
  if (cmd.use && session) session.use();
  if (session && cmd.rotate && TOUCH) session.input({ type: 'rotate' });
  if (session && cmd.tap) session.input({ type: 'click', x: cmd.tap.x, y: cmd.tap.y });
  if (session && cmd.reach) zoom(-cmd.reach * 160);
  if ((cmd.pour || cmd.heat) && session?.labBench) labButton(cmd.pour ? 'pour' : 'heat');
  if (Math.abs(cmd.mx) + Math.abs(cmd.mz) > 0.2) { leaveBench({ relock: true }); return; }
  hint(session && !TOUCH && session.camera === 'lab' ? (session.labBench?.world?.exp?.finished ? 'Done. <b>Esc</b> to step back' : '<b>E</b> the next step · <b>Z</b> undo · drag to look round · <b>Esc</b> step back') : '');
  // Step up to the bench's working place and face it (at a lab bench, a little to the left of its
  // middle, so the view over his right shoulder has the bench clear).
  const s = standPoint(bench);
  if (session?.camera === 'lab') { const r = rightOf(bench.yaw ?? 0); s.x -= r.x * 0.5; s.z -= r.z * 0.5; }
  body.pos.x += (s.x - body.pos.x) * Math.min(1, dt * 6); body.pos.z += (s.z - body.pos.z) * Math.min(1, dt * 6);
  body.vel.x = body.vel.z = 0;
  body.yaw = bench.yaw ?? 0;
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

/** Through a doorway: the mission is told he is leaving (a fight is dropped; what he was told and not corrected is owed), then the fade. */
function leaveFor(to) {
  closeLore();
  route(sessionAct(S, { type: 'leave' }));
  going = { to, t: 0 };
  sound.play({ name: 'portal', gain: 0.8, pan: 0 });
}
let tearTold = false;
/** Arrive in a room: the place, its session, its name; and at headquarters whatever is owed from the world just left. */
function arriveIn(id) {
  enterRoom(world, id);
  showRoom(id);
  yaw = body.yaw; pitch = -0.08; cam = null; camMode = 'walk'; bench = null; acc = 0;
  announce(id);
  if (owed?.length) { const list = owed; owed = null; missionUI.corrected(list, () => {}); } else owed = null;
  // The sixth portal, the first time headquarters is seen with it there (it is behind whoever comes in from the mine).
  // (after the hall's own name has gone from the top of the screen)
  if (id === HUB && !tearTold && tearNews(progress)) { tearTold = true; setTimeout(() => { if (world.roomId === HUB && tearNews(progress)) toast('A sixth portal', 'The Curator’s rift, traced: a tear in the wall by the way in, behind the casebook shelves.', 10); }, 4200); }
}
/** Fading through a doorway or into a yard: out to black, change, back in. */
function stepFade(dt) {
  if (going) {
    going.t += dt;
    fade = Math.min(1, going.t / FADE);
    if (going.t >= FADE && !going.done) {
      going.done = true;
      arriveIn(going.to);
      persist();
    }
    if (going.t >= FADE * 2.2) going = null;
  } else if (curtain.busy) {
    const was = curtain.pending('mount') || curtain.pending('dismount');
    fade = curtain.step(dt) ?? fade;
    if (was && !(curtain.pending('mount') || curtain.pending('dismount'))) cam = null; // the view changed in the dark
  } else fade = Math.max(0, fade - dt / FADE);
  // the Vault's folding is a white of its own, over any fade
  fadeEl.style.opacity = String(Math.max(fade, fold));
  fadeEl.style.background = fold > 0 ? '#f3efff' : '#000';
}
/** Once healed and back in the field: the ripple runs, then "what would have been lost", then the debrief. */
function stepHealing(dt) {
  if (!healing || camMode !== 'walk' || going || curtain.busy || waiting()) return;
  if (healing.t === 0) healWorld();
  healing.t += dt;
  if (healing.fold) return stepFold(dt);
  if (healing.t < HEAL_WAIT) return;
  const h = healing;
  healing = null;
  missionUI.healed(h.def.lost, () => { sound.play({ name: 'debrief', gain: 0.7, pan: 0 }); missionUI.debrief(h.debrief, { onCasebook: () => openCasebook(h.def.id), onClose: () => toast('History runs true again', 'Go back through the arch when you are ready.', 7) }); });
}
/**
 * The Vault folds out of time: the engine stands, the Curator is flashed home, the light comes up
 * white over everything, and the squad is at headquarters, where all six portals stand gold; then
 * the card of what the Vault held, the debrief, and the casebook's last page.
 */
function stepFold(dt) {
  const h = healing;
  if (!h.home) {
    // The collapse is the dressing's to draw (creases of light closing on the engine, the city and
    // the rift drawn in after them); the deck shakes harder as it comes, and the white is the last third of it.
    const k = Math.min(1, h.t / FOLD_SECS), w = clamp((k - 0.58) / 0.42, 0, 1);
    if (world.roomId === VAULT) { dress?.fold?.(k); camfx.addTrauma(1.3 * (0.16 + 0.5 * k) * dt); }
    fold = w * w * (3 - 2 * w);
    if (h.t < FOLD_SECS && world.roomId === VAULT) return;
    h.home = true; h.t = 1e-4; // (not 0: the healing has begun)
    if (world.roomId !== HUB) { // (he may have walked out through the arch while it went)
      closeLore(); missionUI.close();
      route(sessionAct(S, { type: 'leave' }));
      arriveIn(HUB);
    }
    persist();
    return;
  }
  fold = Math.max(0, 1 - h.t / FOLD_CLEAR);
  if (h.t < FOLD_CLEAR + 0.6) return;
  healing = null; fold = 0;
  missionUI.healed(h.def.lost, () => { sound.play({ name: 'debrief', gain: 0.7, pan: 0 }); missionUI.debrief(h.debrief, { onCasebook: () => openCasebook(h.def.id), onClose: () => toast('History is safe', 'All six portals stand gold.', 9) }); });
}

const DIRS = ['ahead', 'to your right', 'behind you', 'to your left'];
/** Where the objective is from here, in words: "120 m, to your left". */
function whereIs(at) {
  const dx = at[0] - body.pos.x, dz = at[1] - body.pos.z, d = Math.hypot(dx, dz);
  if (d < 12) return '';
  const a = wrapAngle(Math.atan2(-dx, -dz) - yaw); // + is to the left
  return ` (${Math.round(d / 5) * 5} m, ${DIRS[((Math.round(-a / (Math.PI / 2)) % 4) + 4) % 4]})`;
}

let last = performance.now();
// Pi mode draws at most PI.fps a second; the field steps at its own fixed step in stepGame whatever the
// frame's length, so a frame that is skipped is simply two steps in the next (render/pi.js).
const pace = PI ? createPacer(PI.fps) : null;
function frame(now) {
  requestAnimationFrame(frame);
  if (pace && !pace.due(now)) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  draw(dt, now);
}
function draw(dt, now) {
  const playing = mode === 'play';
  if (playing) { stepGame(dt); stepHealing(dt); }
  stepFade(playing ? dt : 0);
  if (session && playing) session.update(dt);
  // The room's light: dimmed while the prism's shutter is closed.
  if (Math.abs(dim - dimWant) > 0.004) { dim += (dimWant - dim) * Math.min(1, dt * 1.6); if (Math.abs(dim - dimWant) <= 0.004) dim = dimWant; lightDirty = true; }
  if (lightDirty) applyLight();
  const f = S.field, v = sessionView(S), atBench = camMode === 'bench';
  // The figures: everyone in the field is an actor. In a yard there is nobody (the build has its
  // own worker); at a lab bench the agent is posed by the work, and the rest stand as they were.
  const lab = atBench && session?.camera === 'lab';
  if (!stage) actors.sync(f, { scanner: v.scanner.strength, hidePlayer: lab || !!caseViewNow(), lit: WORLD_DEFS[world.roomId]?.collectorsLit ?? 0 });
  benchHero.object3D.visible = lab && !eyeAt?.hide;
  if (lab) {
    if (pose) { pose.t += dt; if (pose.t > (pose.action === 'cheer' ? 3 : 2.6) && pose.action !== 'hold') pose = null; }
    benchHero.object3D.position.set(body.pos.x, body.pos.y, body.pos.z);
    benchHero.object3D.rotation.y = body.yaw;
    benchHero.setPose(pose?.action ?? (session?.held ? 'hold' : 'idle'), pose?.t ?? view.time, 0);
  }
  effects.update(playing ? dt : 0, camera, f);
  // The camera: behind the shoulder (with the fight's kick and shake), or over the bench; easing
  // between them. On the title, a slow look round the agent where he stands. A guided build drives it itself.
  const own = session?.camera === 'own' && !curtain.busy;
  const want = body.ads ? BASE_FOV * 0.74 : BASE_FOV;
  if (!eyeAt && Math.abs(fov - want) > 0.01) { fov += (want - fov) * Math.min(1, dt * 12); camera.fov = fov; camera.updateProjectionMatrix(); }
  if (own) cam = null;
  else if (mode === 'title') {
    const a = now / 12000;
    camera.position.set(body.pos.x + Math.sin(a) * 3.4, body.pos.y + 1.75, body.pos.z - 2.6 + Math.cos(a) * 1.6);
    camera.lookAt(body.pos.x, body.pos.y + 1.35, body.pos.z);
  } else {
    let target = cameraPose(body, yaw, pitch, camMode, world.collider);
    const lv = session?.camera === 'lab' ? session.labView(playing ? dt : 0) : null;
    // A return card up: the thing under glass stands beside the card, the agent out of the way (core/camera.js caseView).
    const cv = caseViewNow();
    if (cv) { target = cv; camEase = 0.6; }
    if (lv) {
      // Over his shoulder at the lab bench, but never into his head or his raised arms.
      const p = keepClear(lv.pos, body.pos);
      const d = lv.target.clone().sub(p).normalize();
      target = { pos: p, dir: { x: d.x, y: d.y, z: d.z }, dist: 2 };
    }
    camEase = Math.max(0, camEase - dt);
    cam = cam && (camEase > 0 || lv) ? easePose(cam, target, dt, lv ? 3 : cv ? 5 : 6) : { pos: { ...target.pos }, dir: { ...target.dir } };
    const fx = camfx.update(playing ? dt : 0), d = cam.dir, r = rightOf(yaw);
    camera.position.set(cam.pos.x + fx.dx - d.x * fx.back, cam.pos.y + fx.dy, cam.pos.z + fx.dz - d.z * fx.back);
    camera.lookAt(camera.position.x + d.x + r.x * fx.yaw, camera.position.y + d.y + fx.pitch, camera.position.z + d.z + r.z * fx.yaw);
    if (fx.roll) camera.rotateZ(fx.roll);
  }
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 0.03); }
  if (eyeAt) { camera.position.set(...eyeAt.from); camera.lookAt(...eyeAt.to); }
  // Hovering names things on the lab bench and lights the part under the mouse on a workbench.
  hoverT -= dt;
  if (session && hoverAt && hoverT <= 0 && !down) { session.input({ type: 'pointer', ...ndc(hoverAt), px: hoverAt.clientX, py: hoverAt.clientY }); hoverT = 0.08; hoverAt = null; }
  sound.setListener({ pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, yaw: Math.atan2(-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10]) });
  // The HUD: the fight's in a world (not at the bench, where only the bench's hint shows), the page's dot when no crosshair is up.
  const showHud = playing && world.roomId !== HUB && !atBench;
  hud.el.style.display = showHud ? '' : 'none';
  sound.setScanner(showHud ? v.scanner.strength : 0); // its tick, by how near a thing is; never at the bench, in a fight or with the game held
  if (TOUCH && f.useHint) f.useHint = f.useHint.replace(/^Hold E\b/, 'Hold Use'); // a phone has no E
  if (showHud) hud.update(f, { ...v, objective: v.objective && v.at ? `${v.objective}${whereIs(v.at)}` : v.objective, prompt: f.useHint ?? '', boss: f.encounter?.boss ?? null });
  dotEl.style.display = showHud && hud.armed ? 'none' : '';
  hudEl.classList.toggle('bench', atBench);
  hudEl.classList.toggle('working', !!session);
  if (stage) stage.update?.(view.time + dt);
  else { place.update(view.time + dt, camera, body.pos); dress?.update(view.time + dt, camera, body.pos, v.scanner); }
  loreMarks();
  view.render(dt);
  stats?.frame();
}

showRoom(startRoom);
yaw = body.yaw;
showTitle();
requestAnimationFrame(frame);

// For checking by hand and by script: __game.play() starts without pointer lock.
window.__game = {
  view, sound, scene, camera, world, input, quality: QUALITY_NAME, actors, effects, hud, missionUI, casebookUI: casebook, map, armoury,
  progress, persist, nosave: NOSAVE, missions: MISSIONS_HERE,
  get body() { return body; }, get mode() { return mode; }, get camMode() { return camMode; }, get room() { return world.roomId; },
  get session() { return session; }, get bench() { return bench; }, get place() { return place; }, get dress() { return dress; },
  /** The room's session (mission/session.js), its mission (or null) and its field. */
  get S() { return S; }, get mission() { return S.M; }, get field() { return S.field; },
  get waiting() { return waiting(); }, get healing() { return healing; },
  /** The places built and kept just now (core/place-cache.js): headquarters, here and the place before. */
  get places() { return built.ids(); },
  play() { mode = 'play'; overlay.hidden = true; hudEl.hidden = false; touch?.show(true); last = performance.now(); },
  look(dy, dp) { yaw += dy; pitch = clamp(pitch + dp, -1.1, 0.9); },
  /** Face a yaw and pitch. */
  face(y, p = pitch) { yaw = y; pitch = p; },
  /** Stand somewhere in the current room. */
  put(x, z, y = yaw) { body.pos.x = x; body.pos.z = z; body.pos.y = groundAt(world.room, x, z); body.vel.x = body.vel.z = 0; yaw = y; cam = null; },
  /** Go straight to a room (as through its doorway, without the fade). */
  go(id) { if (camMode === 'bench') leaveBench({ now: true }); route(sessionAct(S, { type: 'leave' })); arriveIn(id); },
  /** Run the game on for some seconds with these controls held (checking only; works in a hidden tab). */
  step(secs, held = {}) {
    Object.assign(input, held);
    for (let t = 0; t < secs; t += DT) draw(DT, performance.now());
    for (const k of Object.keys(held)) input[k] = typeof input[k] === 'boolean' ? false : 0;
    return { ...body.pos };
  },
  /** Draw one frame now. */
  frame() { draw(0, performance.now()); },
  /** Look from one point at another instead of over the agent's shoulder (checking only); eye() gives the view back. */
  eye(from = null, to = null, { fov: f = 0, hide = false } = {}) {
    eyeAt = from && to ? { from, to, hide } : null;
    eyeFov ??= camera.fov;
    camera.fov = eyeAt && f ? f : eyeFov; camera.updateProjectionMatrix();
  },
  /** Render a still at w x h and post it as a PNG to a local receiver on 127.0.0.1:port (checking only). */
  async shot(name, port, dir = 'screens', w = 1600, h = 1000, { ui: withUI = false } = {}) {
    const r = view.renderer, pr = r.getPixelRatio();
    r.setPixelRatio(1); r.setSize(w, h, false); view.post.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    draw(0, performance.now());
    let data = r.domElement.toDataURL('image/png');
    r.setPixelRatio(pr); view.resize();
    // ui: the cards, notices and HUD laid over the frame as they stand (a picture of the page's own
    // markup and styles; the canvas alone has none of them), and the bench's own panel of
    // instructions with them (it is the bench's, outside #ui). Best at the window's own size.
    if (withUI) {
      const css = `${await (await fetch('style.css')).text()}\n${[...document.querySelectorAll('style')].map((q) => q.textContent).join('\n')}`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${w}px;height:${h}px;color:#f1e8d8;font:15px/1.45 Georgia,serif"><style><![CDATA[${css} * { animation: none !important; transition: none !important; }]]></style>${[ui, ...document.querySelectorAll('.ihg, .labp')].map((q) => new XMLSerializer().serializeToString(q)).join('')}</div></foreignObject></svg>`;
      const load = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('the picture would not draw')); im.src = src; });
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g2 = c.getContext('2d');
      g2.drawImage(await load(data), 0, 0, w, h); g2.drawImage(await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`), 0, 0, w, h);
      data = c.toDataURL('image/png');
    }
    const res = await fetch(`http://127.0.0.1:${port}/save?dir=${dir}&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return res.status;
  },
  // ── A mission, by script (each does what the keys would, from where the keys would be pressed).
  /** Stand at an anomaly, face it and press X. Returns what the mission said. */
  mark(id) {
    const a = S.def?.anomalies.find((q) => q.id === id);
    if (!a) return null;
    this.put(a.at[0], a.at[1], Math.atan2(-(a.look[0] - a.at[0]), -(a.look[2] - a.at[1])));
    const n = S.M.rec.found.length;
    pressX();
    return { found: S.M.rec.found.length > n, n: S.M.rec.found.length, act: S.M.rec.act };
  },
  /** The Vault: stand at a thing's plinth, face it and press E (its card opens); with `choice` (an id, or 'home' for the right one) answer it too. */
  giveBack(id, choice = null) {
    const a = S.def?.anomalies.find((q) => q.id === id && q.kind === 'return');
    if (!a) return null;
    this.put(a.at[0], a.at[1], Math.atan2(-(a.look[0] - a.at[0]), -(a.look[2] - a.at[1])));
    const t = returnTarget(S, { pos: body.pos, yaw });
    if (t?.id !== a.id) return { opened: false };
    openReturn(t);
    if (choice) route(sessionAct(S, { type: 'return', id: a.id, choice: choice === 'home' ? a.home : choice }));
    return { opened: true, card: missionUI.kind, found: S.M.rec.found.includes(a.id), n: S.M.rec.found.length, wrong: S.M.rec.wrongMarks };
  },
  /** The Vault: stand at a station of the engine, face it and press E `n` times. */
  workStation(id, n = 1) {
    const q = S.def?.restore?.stations?.find((t) => t.id === id);
    if (!q) return null;
    this.put(q.at[0], q.at[1], Math.atan2(-(q.look[0] - q.at[0]), -(q.look[2] - q.at[1])));
    const out = [];
    for (let k = 0; k < n; k++) { const t = stationTarget(S, { pos: body.pos, yaw }); if (!t) break; const fx = sessionAct(S, { type: 'station', id: t.station.id }); out.push(...fx.map((e) => e.type)); route(fx); }
    return { effects: out, stations: [...(S.M.rec.stations ?? [])], state: S.M.rec.state };
  },
  /** Who can be spoken to here: [{i, id, role, at}] (a sneak's id begins 'sneak:'). */
  talkers() { const H = loreOfRoom(); return (H?.talkers ?? []).map((t) => { const w = people.where(t.i); return { i: t.i, id: t.id, role: H.roles.get(t.id)?.role, at: w ? [+w.x.toFixed(1), +w.z.toFixed(1)] : null }; }); },
  /** Walk up to person `i` of the roster (or the one saying `i`, an id) and press E. Returns the card. */
  talkTo(i) {
    const H = loreOfRoom(), t = H?.talkers.find((q) => q.i === i || q.id === i), w = t && people.where(t.i);
    if (!w) return null;
    closeLore();
    this.put(w.x, w.z + 1.4, 0);
    const c = loreCandidates(H, 8).find((q) => q.i === t.i);
    if (c) openLore(c);
    return loreUI.card;
  },
  /** E with the card up (the next line, or close); X with it up ("you are no local"). */
  next() { loreNext(); return loreUI.card; },
  challenge() { const n = S.M?.rec.caught.length; pressX(); return { caught: S.M?.rec.caught.length > n, wrong: S.M?.rec.wrongAccusations }; },
  /** Begin one of the mission's fights now, at its rally point. */
  startEncounter(id) { return startFight(id); },
  /** Stun every Collector as it comes until the fight in progress is won (the agent's own bolts would do the same, slower). */
  winEncounter(maxSecs = 90) {
    const f = S.field, id = f.encounter?.id;
    if (!id) return false;
    for (let t = 0; t < maxSecs && f.encounter?.id === id; t += DT) {
      for (const e of f.entities) if (e.team === 'collector' && e.alive) f.damage(e, 1e6, { team: 'guard', owner: body });
      draw(DT, performance.now());
    }
    return f.encounter?.id !== id;
  },
  /** Stand at the mission's bench and press E (the restore mounts), or with it mounted do n steps of it. */
  restoreStep(n = 0) {
    if (!session) {
      const b = world.room.benches.find((q) => q.id === S.def?.restore.bench), h = b && (this.put(standPoint(b).x, standPoint(b).z, b.yaw ?? 0), benchHere());
      if (h?.kind !== 'restore') return false;
      useBench(h);
      return true;
    }
    const wb = session.workbench, run = (secs) => { for (let t = 0; t < secs; t += DT) draw(DT, performance.now()); };
    for (let k = 0; k < n; k++) {
      const gh = wb?.world?.guide ? guideGhost(wb.world) : null;
      if (gh?.ref) { // a yard: click the part wanted, then its ghost (or E, for a step that is worked, not placed)
        session.input({ type: 'click', ...wb.screenOf(gh.ref) }); run(0.3);
        if (wb.held) session.input({ type: 'click', ...wb.screenOf(gh.ref, true) }); else session.use();
      } else session.use();
      run(0.6);
    }
    return wb?.world?.guide ? { step: wb.world.guide.step, ready: !!wb.world.guide.ready, finished: !!wb.world.guide.finished } : { step: session.labBench?.world?.exp?.index, finished: !!session.labBench?.world?.exp?.finished };
  },
  leave() { leaveBench(); },
  /** Open the casebook (at a mission's page). */
  casebook(at) { openCasebook(at); return casebook.shown; },
  /** Era lore: what E would talk to or read here, the card up, close it. */
  loreNear: () => loreNear(),
  get loreCard() { return loreUI.card; },
  /** The world's background people (render/world-kit/people.js), for checking who stands where. */
  get people() { return people; },
  closeLore,
  stayAwake: false,
  THREE,
};
