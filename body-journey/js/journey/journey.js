// The Journey mode: ride the ship through the mouth and into the stomach, free look, tap sparkles to learn, dock at stops,
// and step out at the stomach's stop to help three white cells trap bacteria. It cannot fail: nothing hurts you, nothing
// runs out, and there is always a way back to the ship or the hub. Registered with the app as 'journey'.
import * as THREE from 'three';
import { createRide } from './ride.js';
import { createIntro, introPose, introState, RIDE_FOV } from './intro.js';
import { createIntroView } from '../render/intro-view.js';
import { createIntroUi } from '../ui/intro-ui.js';
import { createStopTask } from './stop-task.js';
import { createTrapField } from './trap-field.js';
import { createCarryField, CARRY_FACTS } from './carry-field.js';
import { createValveField } from './valve-field.js';
import { createSynapseField, SYNAPSE_FACTS } from './synapse-field.js';
import { chapterCard } from '../core/chapters.js';
import { soundsBetween } from '../core/heartbeat.js';
import { createHud } from './hud.js';
import { createCaptions } from '../ui/captions.js';
import { ensureWorldSet } from '../render/world-set.js';
import { placeCamera } from '../render/camera-rig.js';
import { buildStage, STAGE_Y } from '../render/stage.js';
import { buildCarryStage } from '../render/carry-stage.js';
import { buildValveStage } from '../render/valve-stage.js';
import { buildSynapseStage } from '../render/synapse-stage.js';

const LOOK = 0.0025;
// A line to show as the ship enters each of the later worlds (the mouth opens the Journey, so it has none).
const INTROS = {
  stomach: 'The food pipe ends here. The stomach is a stretchy bag of muscle that mixes food with acid.',
  'small-intestine': 'Welcome to the small intestine. Look for the golden bile, the swaying villi, and the stops ahead.',
  'large-intestine': 'The large intestine is wide and pouched. Look for the friendly bacteria and the water being soaked up.',
  bloodstream: 'You are in a tiny blood vessel, a capillary. Red cells squeeze past one by one. Look for the wound further on.',
  heart: 'The heart. Blood arrives in the right atrium. Listen for the beat, and watch the valves swing with it.',
  carotid: 'Out of the heart and up the neck: a carotid artery. Feel the pulse wave swell the wall with every beat.',
  barrier: 'A capillary inside the brain. Its wall is packed tight: only some things are allowed through.',
  brain: 'You are in the brain. Glowing neurons all around, with star-shaped helper cells. Look for the signal leaping along an axon.',
};
const EYE = 1.55;
const DOCK_LOOK = { 'swallow-watch': { yaw: 0, pitch: -0.6 }, 'villus-watch': { yaw: -0.58, pitch: 0 }, 'gut-garden': { yaw: -0.7, pitch: -0.1 }, 'wound-watch': { yaw: -0.9, pitch: -0.05 }, 'pulse-watch': { yaw: -0.5, pitch: 0.1 }, 'barrier-watch': { yaw: -0.85, pitch: 0 }, 'axon-watch': { yaw: -0.85, pitch: 0.05 }, 'synapse-carry': { yaw: 0, pitch: 0 } };
const INTRO_FAR = 500, RIDE_FAR = 200; // the camera's far plane in the opening scene and everywhere else (main.js)
const PICK_FOV_PX = 0.09; // how close (share of the short screen side) a tap must be to a sparkle

// What the white cells teach as they work (each one plain sentence, at most 160 characters).
export const TRAP_FACTS = [
  { title: 'Phagocytosis', text: 'A white blood cell swallows a germ whole. This is called phagocytosis, which means "cell eating".' },
  { title: 'Inside the cell', text: 'The germ ends up in a bubble inside the cell. Chemicals in the bubble break the germ into harmless bits.' },
  { title: 'Helicobacter pylori', text: 'Some bacteria, like H. pylori, can live in stomach acid. They make a chemical that cancels the acid around them.' },
];

export function startJourney(env) {
  const { scene, camera, actions, sfx, mixer, touchUi, desktop, ui, renderer } = env;
  const set = ensureWorldSet(env);
  const hud = createHud(ui);
  const captions = createCaptions(ui);
  const names = set.worlds.map((w) => w.name);
  const totalFacts = set.worlds.reduce((n, w) => n + w.facts.length, 0);
  const learned = new Set();
  const touch = document.body.classList.contains('touch');
  touchUi?.setButtons(['interact']);

  const newRide = (i) => createRide(set.worlds[i], { speed: set.worlds[i].speed });
  let wi = 0, ride = newRide(0);
  let mode = 'ride';          // intro | ride | toStage | stage | fromStage | finale
  let clock = 0, modeTime = 0, hintTime = 0, ambientOn = false;
  let prevInteract = false, dockedAt = -1;
  const stageLook = { yaw: 0, pitch: 0 };
  let stage = null, field = null, task = null, stageStop = null, finishedAt = -1, trapCount = 0;
  let trapStage = null, carryStage = null, valveStage = null, synapseStage = null, stageKind = 'trap', beatClock = 0;

  hud.setFacts(0, totalFacts);
  hud.setRoute(names[0], 0);
  hud.onBack(() => env.exit());
  hud.onReturn(() => { if (mode === 'stage') leaveStage(); });

  const view = () => set.views[wi];
  const interactKey = touch ? 'the hand button' : 'F';

  // ── the opening scene ──
  // The person, the shrinking ship, the push-in to the open mouth. It ends on the ride's own first camera pose, so the hand-over
  // is seamless. Skippable: the button, a click or tap anywhere, or any key.
  const scratch = new THREE.PerspectiveCamera();
  const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _b = new THREE.Vector3(), _basis = new THREE.Matrix4();
  let intro = null, introView = null, introUi = null, introAge = 0, tubeOn = false;
  const frame0 = set.views[0].frames.at(0);
  /** The ride camera's pose at the start of the ride, from the very same camera rig. */
  function ridePose() {
    const v = set.views[0];
    placeCamera(scratch, frame0, { offset: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, time: clock, scale: v.radiusAt(0) / set.worlds[0].tubeRadius });
    _f.set(0, 0, -1).applyQuaternion(scratch.quaternion); _u.set(0, 1, 0).applyQuaternion(scratch.quaternion);
    return { pos: scratch.position.toArray(), forward: _f.toArray(), up: _u.toArray() };
  }
  function putCamera(p) {
    _f.set(...p.forward); _u.set(...p.up); _r.crossVectors(_f, _u).normalize(); _b.copy(_f).negate();
    camera.position.set(...p.pos);
    camera.quaternion.setFromRotationMatrix(_basis.makeBasis(_r, _u, _b));
    // A phone held upright sees less sideways: widen the lens while it frames the person, easing back to the ride's own lens at the end.
    const ease = Math.min(1, Math.max(0, (p.fov - 44) / (RIDE_FOV - 44)));
    const fov = p.fov >= RIDE_FOV ? RIDE_FOV : 2 * Math.atan(Math.tan(p.fov * Math.PI / 360) * (1 + (Math.max(1, 0.75 / camera.aspect) - 1) * (1 - ease))) * 180 / Math.PI;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);
  }
  const skipKey = (e) => { if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && e.code !== 'KeyM') skipIntro(); };
  const skipPointer = () => skipIntro();
  function startIntro() {
    intro = createIntro();
    introView ??= createIntroView({ scene, tier: env.qualityName, frame: frame0 });
    introUi ??= createIntroUi(ui, { onSkip: () => skipIntro(true) });
    introView.show();
    introUi.el.hidden = false;
    hud.el.classList.add('intro-on');
    touchUi?.setButtons([]);
    camera.far = INTRO_FAR; camera.updateProjectionMatrix(); // the whole person and their stage are far off
    set.hideAll(); tubeOn = false;
    captions.hide();
    mode = 'intro'; introAge = 0;
    addEventListener('keydown', skipKey);
    addEventListener('pointerdown', skipPointer);
  }
  function skipIntro(force = false) {
    if (mode !== 'intro' || !intro) return;
    if (!force && introAge < 0.3) return; // the tap that started the journey must not skip it
    intro.skip();
  }
  function endIntro() {
    removeEventListener('keydown', skipKey);
    removeEventListener('pointerdown', skipPointer);
    introView?.hide();
    if (introUi) introUi.el.hidden = true;
    hud.el.classList.remove('intro-on');
    camera.far = RIDE_FAR; camera.fov = RIDE_FOV; camera.updateProjectionMatrix();
    touchUi?.setButtons(['interact']);
    set.show(0, 0);
    hintTime = 0; mode = 'ride'; intro = null;
  }
  function updateIntro(dt) {
    actions.consumeLook();
    introAge += dt;
    intro.update(dt);
    const u = intro.u, st = introState(u);
    putCamera(introPose(u, ridePose(), frame0));
    // the mouth tube is drawn only once the camera is in front of the face (from the side it would show behind the head)
    const wantTube = u >= 0.6;
    if (wantTube !== tubeOn) { tubeOn = wantTube; if (tubeOn) set.show(0, 0); else set.hideAll(); }
    set.update(dt);
    introView.apply(u, clock, camera);
    introUi.setCaption(st.caption);
    introUi.setProgress(u);
    const w = renderer.domElement.clientWidth || innerWidth, h = renderer.domElement.clientHeight || innerHeight, sp = introView.shipOnScreen(camera, w, h);
    introUi.setTag(st.tag && sp.on, sp.x, sp.y, st.sizeText);
    if (intro.done) endIntro();
  }

  // ── learning ──
  function learn(fact) {
    if (!fact) return;
    captions.show(fact);
    view().setLearned(fact, true);
    if (!learned.has(fact)) { learned.add(fact); hud.setFacts(learned.size, totalFacts); }
    sfx.play('chime', 0.55);
  }
  /** The sparkle nearest a screen point (within a generous reach), or null. */
  function pick(px, py) {
    const w = renderer.domElement.clientWidth || innerWidth, h = renderer.domElement.clientHeight || innerHeight;
    const reach = Math.max(52, Math.min(w, h) * PICK_FOV_PX);
    let best = null, bd = Infinity;
    camera.updateMatrixWorld(true);
    for (const hs of view().hotspots) {
      _p.copy(hs.pos).applyMatrix4(camera.matrixWorldInverse);
      if (-_p.z < 0.3 || -_p.z > 48) continue;
      _p.applyMatrix4(camera.projectionMatrix);
      const sx = (_p.x * 0.5 + 0.5) * w, sy = (1 - (_p.y * 0.5 + 0.5)) * h, d = Math.hypot(sx - px, sy - py);
      if (d < reach && d < bd) { bd = d; best = hs; }
    }
    return best?.fact ?? null;
  }
  const _p = new THREE.Vector3();
  function tapAt(px, py) {
    if (mode !== 'ride') return;
    const f = pick(px, py);
    if (f) learn(f);
  }

  // Desktop: a click reads the sparkle under the crosshair (or the pointer, if the mouse is not locked). Touch: a quick tap.
  const el = renderer.domElement;
  const onClick = (e) => {
    const rect = el.getBoundingClientRect();
    if (desktop?.locked?.()) tapAt(rect.width / 2, rect.height / 2);
    else tapAt(e.clientX - rect.left, e.clientY - rect.top);
  };
  el.addEventListener('click', onClick);
  let down = null;
  const layer = document.getElementById('touch');
  const onTS = (e) => { const t = e.changedTouches[0]; down = { id: t.identifier, x: t.clientX, y: t.clientY, at: performance.now() }; };
  const onTE = (e) => {
    for (const t of e.changedTouches) {
      if (down && t.identifier === down.id && Math.hypot(t.clientX - down.x, t.clientY - down.y) < 14 && performance.now() - down.at < 400) {
        const hit = touchUi?.tracker.buttons.some((b) => Math.hypot(t.clientX - b.x, t.clientY - b.y) <= b.r * 1.15);
        if (!hit) tapAt(t.clientX, t.clientY);
      }
    }
  };
  layer?.addEventListener('touchstart', onTS, { passive: true });
  layer?.addEventListener('touchend', onTE, { passive: true });

  // ── the ride ──
  function onRideEvent(e) {
    if (e.type === 'arrived') {
      dockedAt = clock;
      view().setDocked(e.stop.id);
      captions.show({ title: e.stop.title, text: e.stop.task }, 14);
      sfx.play('pickup', 0.6);
    } else if (e.type === 'depart') {
      view().setDocked(null);
      captions.hide();
    } else if (e.type === 'stepOut') {
      beginStage(e.stop);
    } else if (e.type === 'end') {
      const card = chapterCard(set.worlds[wi].id, { learned: learned.size, total: totalFacts });
      if (card) chapterBreak(card);
      else if (wi + 1 < set.worlds.length) advance();
      else finale();
    }
  }
  /** On into the next world. */
  function advance() {
    wi++; ride = newRide(wi); beatClock = set.time;
    hud.setRoute(names[wi], wi / set.worlds.length);
    captions.show({ title: names[wi], text: INTROS[set.worlds[wi].id] ?? '' }, 7);
  }
  /** The card at the end of a chapter: carry on into the next one if there is one, ride again, or back to the hub. */
  function chapterBreak(card) {
    mode = 'finale';
    captions.hide();
    sfx.play('chime', 0.9);
    const buttons = [];
    if (card.continueLabel && wi + 1 < set.worlds.length) buttons.push({ label: card.continueLabel, fn: () => { hud.showFinale(null); advance(); mode = 'ride'; } });
    buttons.push({ label: 'Ride again', fn: restart }, { label: 'Back to the hub', fn: () => env.exit() });
    const recap = card.finale ? set.worlds.map((w) => ({ name: w.name, got: w.facts.filter((f) => learned.has(f)).length, of: w.facts.length })) : null;
    hud.showFinale({ title: card.title, text: card.text, buttons, recap });
  }
  function finale() { chapterBreak({ title: 'The end of the road', text: 'You learned ' + learned.size + ' of ' + totalFacts + ' facts.', continueLabel: null }); }
  function restart() {
    hud.showFinale(null);
    learned.clear(); hud.setFacts(0, totalFacts);
    set.views.forEach((v) => v.hotspots.forEach((h) => v.setLearned(h.fact, false)));
    wi = 0; ride = newRide(0); mode = 'ride'; clock = 0;
    hud.setRoute(names[0], 0);
    startIntro();
  }

  // ── stepping out ──
  function beginStage(stop) {
    if (mode !== 'ride') return;
    mode = 'toStage'; modeTime = 0; stageStop = stop;
    hud.fade(true);
    captions.hide();
  }
  function enterStage() {
    stageKind = stageStop.id === 'villi-carry' ? 'carry' : stageStop.id === 'heart-valve' ? 'valve' : stageStop.id === 'synapse-carry' ? 'synapse' : 'trap';
    const seed = 1 + Math.floor(Math.random() * 9999);
    if (stageKind === 'synapse') { synapseStage ??= buildSynapseStage(env.qualityName); stage = synapseStage; field = createSynapseField({ radius: 10, seed }); }
    else if (stageKind === 'valve') { valveStage ??= buildValveStage(env.qualityName); stage = valveStage; field = createValveField({ radius: 10, seed }); }
    else if (stageKind === 'carry') { carryStage ??= buildCarryStage(env.qualityName); stage = carryStage; field = createCarryField({ radius: 10, seed }); }
    else { trapStage ??= buildStage(env.qualityName); stage = trapStage; field = createTrapField({ radius: 10, seed }); }
    scene.add(stage.group);
    stage.group.visible = true;
    set.hideAll();
    stage.reset();
    task = createStopTask(stageStop);
    trapCount = 0; valveCount = 0; finishedAt = -1;
    stageLook.yaw = 0; stageLook.pitch = -0.08;
    touchUi?.setButtons(['interact']);
    hud.showReturn(true);
    hud.setTask(taskText(), 0);
    hud.setHint(stageKind === 'synapse' ? 'Walk into a glowing packet to pick it up' : stageKind === 'valve' ? 'Walk into red cells to shove them up to the valve' : stageKind === 'carry' ? 'Walk into a glowing nutrient to pick it up' : 'Walk into a white cell to push it onto a green germ');
    captions.show({ title: stageStop.title, text: stageKind === 'synapse'
      ? 'A signal has arrived at the end of the neuron. Pick up a packet of neurotransmitter and carry it to a release site: it floats across the gap to the next cell.'
      : stageKind === 'valve'
      ? 'The tricuspid valve is shut. Shove at least three red cells into the glowing ring in front of it: the weight of the blood pushes the flaps open.'
      : stageKind === 'carry'
      ? 'Digested food floats between the villi. Pick up a nutrient, then walk into a villus: it takes the food into its blood vessel.'
      : 'Bacteria have landed on the stomach lining. Walk into a white cell to shove it onto one, and it will swallow the germ.' }, 12);
    mode = 'stage'; modeTime = 0;
    hud.fade(false);
  }
  function leaveStage() {
    if (mode !== 'stage') return;
    mode = 'fromStage'; modeTime = 0;
    hud.fade(true);
  }
  function exitStage() {
    stage.group.visible = false;
    hud.showReturn(false); hud.setTask(null);
    ride.finishStop();
    view().setDocked(null);
    set.show(wi, ride.t);
    captions.hide();
    mode = 'ride'; modeTime = 0;
    hud.fade(false);
    sfx.play('chime', 0.7);
  }

  const taskText = () => stageKind === 'synapse' ? `Packets sent across the gap: ${task.count} / ${task.needed}` : stageKind === 'valve' ? `Valve opened: ${task.count} / ${task.needed}` : stageKind === 'carry' ? `Nutrients delivered: ${task.count} / ${task.needed}` : `Push white cells onto the bacteria: ${task.count} / ${task.needed}`;
  function carryEvents(events) {
    for (const e of events) {
      if (e.type === 'pickedUp') { sfx.play('pickup', 0.5); hud.setHint('Now walk into a villus to deliver it'); }
      else if (e.type === 'nutrientCarried') {
        task.feed('nutrientCarried');
        sfx.play('chime', 0.7); sfx.play('pop', 0.5);
        captions.show(CARRY_FACTS[e.kind] ?? CARRY_FACTS.sugar, 10);
        hud.setTask(taskText(), task.progress);
        hud.setHint(task.done ? '' : 'Pick up another nutrient');
      }
    }
  }
  function synapseEvents(events) {
    for (const e of events) {
      if (e.type === 'pickedUp') { sfx.play('pickup', 0.5); hud.setHint('Now walk into a glowing release site to send it across'); }
      else if (e.type === 'transmitterCarried') {
        task.feed('transmitterCarried');
        stage.burst(field.sites[e.site].x, field.sites[e.site].z);
        sfx.play('chime', 0.7); sfx.play('pop', 0.5);
        captions.show(SYNAPSE_FACTS[e.kind] ?? SYNAPSE_FACTS.glutamate, 10);
        hud.setTask(taskText(), task.progress);
        hud.setHint(task.done ? '' : 'Pick up another packet');
      }
    }
  }
  const VALVE_FACTS = [
    { title: 'Valves are one-way doors', text: 'Pressure on one side pushes the flaps open. When the pressure drops, blood pushing back snaps them shut, so blood only goes forward.' },
    { title: 'Why atria squeeze', text: 'The atrium squeezes at the end of each beat to top up the ventricle below. Most of the filling, though, happens on its own.' },
    { title: 'Three flaps', text: 'The tricuspid valve means "three points". Its flaps are held by thin cords so they cannot fold backwards into the atrium.' },
  ];
  let valveCount = 0;
  function valveEvents(events) {
    for (const e of events) {
      if (e.type === 'valveOpened') {
        task.feed('valveOpened');
        stage.burst(field.zone.x, field.zone.z);
        sfx.play('chime', 0.7); sfx.play('pop', 0.5);
        captions.show(VALVE_FACTS[Math.min(valveCount, VALVE_FACTS.length - 1)], 10);
        valveCount++;
        hud.setTask(taskText(), task.progress);
        hud.setHint(task.done ? '' : 'Shove more red cells up to the valve');
      }
    }
  }
  function updateStage(dt) {
    const l = actions.consumeLook();
    stageLook.yaw -= (Number.isFinite(l.x) ? l.x : 0) * LOOK;
    stageLook.pitch = Math.min(1.2, Math.max(-1.2, stageLook.pitch - (Number.isFinite(l.y) ? l.y : 0) * LOOK));
    const events = field.step(dt, { moveX: actions.state.moveX, moveY: actions.state.moveY, yaw: stageLook.yaw });
    if (stageKind === 'synapse') synapseEvents(events);
    else if (stageKind === 'valve') valveEvents(events);
    else if (stageKind === 'carry') carryEvents(events);
    else for (const e of events) {
      if (e.type !== 'cellTrapped') continue;
      task.feed('cellTrapped');
      const c = field.cells[e.cell], b = field.bacteria[e.bacterium];
      stage.burst(b.x, b.z); stage.flash(e.cell);
      sfx.play('engulf', 0.8); sfx.play('pop', 0.6);
      captions.show(TRAP_FACTS[Math.min(trapCount, TRAP_FACTS.length - 1)], 10);
      trapCount++;
      void c;
      hud.setTask(taskText(), task.progress);
    }
    stage.update(clock, dt, field);
    // eye on the floor, a little walking bob
    const bob = Math.sin(clock * 7) * 0.035 * Math.min(1, field.player.speed / 3.4);
    camera.position.set(field.player.x, STAGE_Y + EYE + bob, field.player.z);
    camera.rotation.set(0, 0, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = stageLook.yaw; camera.rotation.x = stageLook.pitch;
    camera.updateMatrixWorld(true);
    if (modeTime > 14 && !task.done) hud.setHint('');
    if (task.done) {
      if (finishedAt < 0) {
        finishedAt = modeTime;
        hud.setHint(stageKind === 'synapse' ? 'The signal got across! Heading back to the ship...' : stageKind === 'valve' ? 'The valve is working! Heading back to the ship...' : stageKind === 'carry' ? 'All delivered! Heading back to the ship...' : 'All trapped! Heading back to the ship...');
        sfx.play('pickup', 0.9);
      } else if (modeTime - finishedAt > 3.2) leaveStage();
    }
  }

  // The heart's own sound: a lub and a dub for each beat, timed by the same clock the walls and valves beat to. (sfx.play is silent
  // when the page is muted or hidden.)
  function heartSounds() {
    const now = set.time;
    if (set.worlds[wi].id === 'heart' && now - beatClock < 1) for (const b of soundsBetween(beatClock, now)) sfx.play(b.type, b.type === 'lub' ? 0.5 : 0.38);
    beatClock = now;
  }

  // ── each frame ──
  function update(dt) {
    dt = Math.min(dt, 0.1);
    clock += dt; modeTime += dt; hintTime += dt;
    captions.update(dt);
    if (!ambientOn && mixer.ctx) { sfx.setAmbient(true); ambientOn = true; } // the audio context only exists after the first gesture

    const interact = !!actions.state.interact, pressed = interact && !prevInteract;
    prevInteract = interact;

    let rideDt = dt; // the frame the intro ends on shows the ride's first pose exactly, so the ride has not moved yet
    if (mode === 'intro') { updateIntro(dt); if (mode === 'intro') return; rideDt = 0; }

    if (mode === 'ride' || mode === 'finale') {
      if (mode === 'ride') {
        const rideEvents = ride.update(rideDt, actions);
        // On docking, the view eases toward what the stop is about (the swallow: down at the flap), then is free again.
        const aim = ride.holding && clock - dockedAt < 2.5 ? DOCK_LOOK[ride.atStop()?.id] : null;
        if (aim) { const k = 1 - Math.exp(-dt * 1.6); ride.look.yaw += (aim.yaw - ride.look.yaw) * k; ride.look.pitch += (aim.pitch - ride.look.pitch) * k; }
        for (const e of rideEvents) onRideEvent(e);
        // F (or the hand button) away from a stop reads the nearest fact.
        if (mode === 'ride' && pressed && !ride.holding) { const f = ride.nearestFact(); if (f) learn(f); }
      } else actions.consumeLook();
      if (mode === 'ride' || mode === 'finale') {
        const v = view();
        set.show(wi, ride.t);
        v.setRide?.(ride.t);
        set.update(dt);
        heartSounds();
        placeCamera(camera, v.frames.at(ride.t), { offset: ride.offset, look: ride.look, time: clock, scale: v.radiusAt(ride.t) / set.worlds[wi].tubeRadius });
      }
      hud.setRoute(names[wi], (wi + ride.t) / set.worlds.length);
      let hint = '';
      if (ride.holding) {
        const s = ride.atStop();
        hint = s?.stepOut ? `Press ${interactKey} to step out and help` : `Press ${interactKey} to carry on`;
        if (touch) hint = s?.stepOut ? 'Tap the hand to step out and help' : 'Tap the hand to carry on';
      } else if (mode === 'ride') {
        const near = ride.nearestFact();
        if (near && !learned.has(near)) hint = touch ? 'Tap the glowing sparkle to learn' : 'Click the glowing sparkle to learn';
        else if (learned.size === 0 && hintTime > 3 && hintTime < 40) hint = touch ? 'Drag to look around. Tap sparkles to learn.' : (desktop && !desktop.locked() ? 'Click the view, then move the mouse to look around' : 'Look around with the mouse. Click sparkles to learn.');
      }
      hud.setHint(hint);
    } else if (mode === 'toStage') {
      actions.consumeLook();
      set.update(dt);
      if (modeTime > 0.5) enterStage();
    } else if (mode === 'stage') {
      set.update(dt);
      heartSounds();
      if (pressed && task?.done) leaveStage();
      updateStage(dt);
    } else if (mode === 'fromStage') {
      actions.consumeLook();
      updateStage(dt);
      if (modeTime > 0.5) exitStage();
    }
  }

  startIntro();

  return {
    update,
    /** For checking by hand (?debug): jump the ship to world `i`, fraction `t`, or read the state. */
    debug: {
      jumpTo(i, t) { if (mode === 'intro') endIntro(); wi = i; ride = newRide(i); ride.jumpTo?.(t); mode = 'ride'; hud.showFinale(null); },
      get ride() { return ride; }, get mode() { return mode; }, get field() { return field; }, learned,
      get stage() { return stage; }, beginStage: (stop) => beginStage(stop ?? set.worlds[1].stops[0]),
      get intro() { return intro; }, get introView() { return introView; }, skipIntro: () => skipIntro(true), startIntro,
    },
    dispose() {
      removeEventListener('keydown', skipKey);
      removeEventListener('pointerdown', skipPointer);
      introView?.dispose(); introUi?.dispose();
      camera.far = RIDE_FAR; camera.fov = RIDE_FOV; camera.updateProjectionMatrix();
      el.removeEventListener('click', onClick);
      layer?.removeEventListener('touchstart', onTS);
      layer?.removeEventListener('touchend', onTE);
      sfx.setAmbient(false);
      touchUi?.setButtons(null);
      hud.dispose();
      captions.el.remove();
      trapStage?.dispose(); carryStage?.dispose(); valveStage?.dispose(); synapseStage?.dispose();
      set.hideAll();
      actions.consumeLook();
    },
  };
}
