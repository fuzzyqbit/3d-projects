// A check page (viewer-fight.html): the combat field's three encounters on the Nile, with the
// actors, the effects and the HUD, and no mission round them. It is how a whole fight is seen
// before the page proper wires one in (plan Task 7; Task 10 does the wiring).
//
// It makes no sound at all (no audio is loaded), saves nothing, and reads no save.
// URL options: ?auto (a pilot plays: it walks to each fight and fires at what it can see)
//   ?enc=gardens|village|threshing (start there)  ?n=1..5 (the mission's difficulty)  ?seed=3
//   ?speed=2 (steps a frame, with ?auto)  ?tough (the pilot is never recalled)  ?quality=low|high
//   ?pi (a Raspberry Pi: low quality, 30 fps drawn, fewer draw calls; render/pi.js)  ?clean (no help line)  ?save=port (shot(name) posts a PNG to 127.0.0.1:port; nothing else is sent anywhere)
// For checking, window.__fight: {field, actors, effects, hud, advance(secs), pause(on), recall(),
//   eye(from, to) | eye(null), shot(name), state()}.
import * as THREE from 'three';
import { yawTo, forwardOf, rightOf, clamp } from './core/geom.js';
import { cameraPose } from './core/camera.js';
import { createField, stepField, drainEvents, idleCommand, setPeople, recall } from './combat/field.js';
import { startEncounter } from './combat/encounter.js';
import { canSee, chestOf, eyeOf } from './combat/los.js';
import { nextStep } from './combat/navgrid.js';
import { BOSS_NAME } from './ui/hud-model.js';
import { pi, createPacer } from './render/pi.js';

// The two encounters and the boss of tests/fixtures/encounters-nile.js (the test holds them the
// same): the gardens by the shadufs, the lanes of the village, the Curator on the threshing floor.
export const FIGHTS = [
  { id: 'gardens', name: 'The gardens by the shadufs', at: [34, -3], r: 26, rally: [22, 0, -Math.PI / 2],
    trigger: { found: 2 }, rifts: [[45, -5], [41, 7], [52, 3]],
    waves: [{ grunt: 3, sneak: 0, heavy: 0, delay: 0 }, { grunt: 3, sneak: 1, heavy: 0, delay: 2 }],
    yields: { id: 'sweep', name: "the shaduf's sweep and bucket" } },
  { id: 'village', name: 'The lanes of the village', at: [1.6, 17.5], r: 26, rally: [0, 4, Math.PI],
    trigger: { found: 4 }, rifts: [[-10, 30], [13, 31], [1, 42]],
    waves: [{ grunt: 4, sneak: 0, heavy: 1, delay: 0 }, { grunt: 3, sneak: 1, heavy: 1, delay: 2 }],
    yields: { id: 'statuettes', name: 'the offering statuettes' } },
  { id: 'threshing', name: 'The threshing floor', at: [39.5, 42.5], r: 26, rally: [33, 28, Math.PI],
    trigger: { after: ['gardens', 'village'] }, rifts: [[30, 46], [49, 40]],
    waves: [{ grunt: 2, sneak: 0, heavy: 0, delay: 4 }],
    boss: { posts: [[37, 41], [45, 47], [41, 36]], escapes: true } },
];

const DT = 1 / 60;

/** The yaw and pitch that put the crosshair on a point, seen from the shoulder. */
function aimOnto(field, point) {
  const p = field.player;
  let yaw = yawTo(p.pos, point), pitch = 0;
  for (let it = 0; it < 4; it++) {
    const pv = cameraPose(p, yaw, pitch, 'walk', field.collider).pivot;
    yaw = yawTo(pv, point);
    pitch = Math.atan2(point.y - pv.y, Math.hypot(point.x - pv.x, point.z - pv.z));
  }
  return { yaw, pitch };
}

/**
 * A pilot for the page (after tests/field-pilot.js): pilot(field, goTo) gives the command for the
 * next step. It fires at the nearest Collector it can see, backs off one on top of it, moves up
 * when its shots are not landing, and otherwise walks to `goTo` ({x, z} or null) by the navigator.
 */
export function createPilot() {
  let foe = null, fd = 0, track = {}, moveUntil = -1, yaw = null, pitch = 0, turn = 0, turnT = 0, stuck = 0, way = null, wayAt = -1, k = 0, last = null;
  const up = (f) => f.entities.filter((e) => e.team === 'collector' && e.alive);
  return function pilot(f, goTo = null) {
    const p = f.player;
    yaw ??= p.yaw;
    // Held up against something on the last step: turn aside for a moment.
    if (last && last.mz > 0 && !last.fire) {
      stuck = p.blocked && Math.hypot(p.pos.x - last.x, p.pos.z - last.z) < 6.2 * DT * 0.35 ? stuck + DT : 0;
      if (turnT > 0) turnT -= DT; else if (stuck > 0.25) { turn = 1.1; turnT = 0.7; stuck = 0; }
    }
    if (k++ % 6 === 0) {
      foe = null; fd = 32;
      for (const e of up(f)) {
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (d < fd && canSee(f, eyeOf(p), chestOf(e))) { fd = d; foe = e; }
      }
    }
    if (foe && !foe.alive) foe = null;
    if (foe && foe === track.foe && foe.hp < track.hp - 0.1) { track.hp = foe.hp; track.t = f.time; }
    if (foe && foe !== track.foe) track = { foe, hp: foe.hp, t: f.time };
    if (foe && f.time - track.t > 3 && fd > 5) { moveUntil = f.time + 1.5; track.t = f.time + 1.5; }
    const cmd = { ...idleCommand(), yaw, pitch };
    if (foe && f.time > moveUntil) {
      ({ yaw, pitch } = aimOnto(f, chestOf(foe)));
      Object.assign(cmd, { yaw, pitch, fire: true });
      if (fd < 2.5) {
        const by = yawTo(p.pos, foe.pos), fw = forwardOf(by), rt = rightOf(by);
        const free = ([mx, mz]) => !f.collider.blockedAt(p.pos.x + (rt.x * mx + fw.x * mz) * 1.5, p.pos.y, p.pos.z + (rt.z * mx + fw.z * mz) * 1.5, 0.45);
        const w = [[0, -1], [-0.7, -0.7], [0.7, -0.7], [-1, 0], [1, 0]].find(free);
        if (w) Object.assign(cmd, { mx: w[0], mz: w[1] });
      }
    } else {
      const all = up(f);
      let tg = foe ? foe.pos : null;
      if (!tg && all.length) tg = all.reduce((a, e) => (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) ? e : a)).pos;
      tg ??= goTo;
      if (tg && Math.hypot(tg.x - p.pos.x, tg.z - p.pos.z) > 1.2) {
        if (f.time - wayAt > 0.2 || !way) { way = nextStep(f, p.pos, tg, p.radius).point; wayAt = f.time; }
        yaw = yawTo(p.pos, way) + (turnT > 0 ? turn : 0); pitch = 0;
        Object.assign(cmd, { yaw, pitch, mz: 1, run: true });
      }
    }
    if (f.blaster.ammo <= 0) cmd.reload = true;
    // A mate down close by: bring them round when nothing is in sight.
    if (!foe && f.useHint) cmd.use = true;
    last = { mz: cmd.mz, fire: cmd.fire, x: p.pos.x, z: p.pos.z };
    return cmd;
  };
}

/**
 * The page's own little story: walk to each fight in turn, start it on coming within its reach,
 * and say what is going on. scenario.step(field, events) after each step of the field.
 */
export function createScenario(fights = FIGHTS, from = 0) {
  const s = { i: from, phase: 'approach', wonAt: 0, won: [], fights };
  s.current = () => s.fights[s.i] ?? null;
  s.goal = () => { const e = s.current(); return e && s.phase !== 'fight' ? { x: e.at[0], z: e.at[1] } : null; };
  s.step = (field, events) => {
    const e = s.current(), p = field.player;
    for (const ev of events) if (ev.type === 'encounterWon' && e && ev.id === e.id) { s.won.push(e.id); s.phase = 'won'; s.wonAt = field.time; }
    if (!e) return;
    if (s.phase === 'approach' && Math.hypot(p.pos.x - e.at[0], p.pos.z - e.at[1]) < e.r * 0.8) { startEncounter(field, e, field.diff?.n ?? 1); s.phase = 'fight'; }
    else if (s.phase === 'won' && field.time - s.wonAt > 3) { s.i++; s.phase = s.current() ? 'approach' : 'done'; }
  };
  s.view = (field) => {
    const e = s.current(), p = field.player;
    const d = e ? Math.hypot(p.pos.x - e.at[0], p.pos.z - e.at[1]) : Infinity;
    const objective = !e ? 'The Nile is quiet. Every Collector is back in its own time.'
      : s.phase === 'fight' ? (e.boss ? `${e.name}: drive off the Curator` : `${e.name}: send the Collectors back`)
        : s.phase === 'won' ? (e.yields ? `Won back: ${e.yields.name}` : 'The Curator has gone')
          : `Go to ${e.name.replace(/^The /, 'the ')}`;
    // On this page the scanner's ring only shows itself: it brightens toward the next fight's ground.
    return { objective, act: e ? 'fight' : 'done', scanner: { strength: s.phase === 'approach' ? clamp(1 - (d - e.r * 0.8) / 30, 0, 1) : 0 },
      found: Math.min(5, 2 + s.won.length * 2 - (s.won.length > 1 ? 1 : 0)), of: 5, time: field.time, par: 1200, prompt: '' };
  };
  return s;
}

if (globalThis.document && globalThis.location) start().catch((err) => { console.error(err); document.getElementById('help').textContent = `The check page did not start: ${err.message}`; });

async function start() {
  const [{ chooseQuality }, { createRenderer }, { buildRoomShell }, { dressShell, shellOptions }, { ROOMS }, { createActors }, { createEffects }, { createHud }, { createCamFx }, { GUARD_FILL }] = await Promise.all([
    import('./render/quality.js'), import('./render/renderer.js'), import('./render/room-shell.js'), import('./render/rooms/index.js'), import('./core/rooms.js'),
    import('./render/actors.js'), import('./render/effects.js'), import('./ui/hud.js'), import('./render/camfx.js'), import('./art/guard.js')]);
  const q = new URLSearchParams(location.search);
  const AUTO = q.has('auto'), TOUGH = q.has('tough'), SPEED = clamp(Number(q.get('speed')) || 1, 1, 8), SENS = 0.0022;
  document.body.classList.toggle('clean', q.has('clean'));
  const quality = chooseQuality(location.search, false);
  const view = createRenderer(document.getElementById('game'), quality);
  const { scene, camera, lighting } = view;
  const room = ROOMS.nile;
  const place = dressShell('nile', buildRoomShell(room, { motes: Math.round(lighting.Q.motes * 0.5), ...shellOptions('nile') }), quality);
  scene.add(place.group);
  camera.far = place.far ?? 400; camera.updateProjectionMatrix();
  lighting.setRoom(place.light);
  GUARD_FILL.value.copy(lighting.fill);

  const n = clamp(Math.round(Number(q.get('n')) || 1), 1, 5);
  const field = createField(room, { seed: Number(q.get('seed')) || 1, n });
  setPeople(field, place.world?.people ?? null);
  const first = Math.max(0, FIGHTS.findIndex((e) => e.id === q.get('enc')));
  const scenario = createScenario(FIGHTS, first);
  if (first > 0 || q.has('enc')) { // start at that fight's rally point
    const r = FIGHTS[first].rally, p = field.player;
    field.rally = { x: r[0], z: r[1], yaw: r[2] };
    recall(field); field.recalls = 0; drainEvents(field);
    p.yaw = r[2];
  }
  const actors = createActors(scene), effects = createEffects(scene), hud = createHud(document.getElementById('ui')), camfx = createCamFx();
  const pilot = createPilot();
  const player = field.player;
  let yaw = player.yaw, pitch = -0.06, paused = false, eye = null, fov = camera.fov, last = performance.now(), acc = 0;
  const BASE_FOV = camera.fov;
  const keys = new Set(), mouse = { fire: false, ads: false };
  const canvas = view.renderer.domElement;

  // ── Mouse and keys (this page's own: the page proper has input/desktop.js).
  canvas.addEventListener('click', () => { if (!AUTO && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });
  addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas) return; yaw -= e.movementX * SENS; pitch = clamp(pitch - e.movementY * SENS, -1.2, 1.2); });
  addEventListener('mousedown', (e) => { if (document.pointerLockElement !== canvas) return; if (e.button === 0) mouse.fire = true; if (e.button === 2) mouse.ads = true; });
  addEventListener('mouseup', (e) => { if (e.button === 0) mouse.fire = false; if (e.button === 2) mouse.ads = false; });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyP' && !e.repeat) paused = !paused;
    if (e.code === 'KeyK' && !e.repeat) beRecalled();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.fire = mouse.ads = false; });
  addEventListener('resize', () => view.resize());
  let orderHeld = false;
  function manual() {
    const k = (c) => keys.has(c), order = k('KeyG');
    const cmd = { ...idleCommand(), yaw, pitch, mx: (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0), mz: (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0), run: k('ShiftLeft') || k('ShiftRight'),
      fire: mouse.fire, ads: mouse.ads, reload: k('KeyR'), use: k('KeyE'), squad: k('KeyF'), order: order && !orderHeld };
    orderHeld = order;
    return cmd;
  }
  /** The check for a recall: the agent is brought to nothing by a Collector's bolt, as in a fight. */
  function beRecalled() { field.damage(player, 1e6, { team: 'collector', owner: null }); }

  function step() {
    const cmd = AUTO ? pilot(field, scenario.goal()) : manual();
    if (AUTO && TOUGH) player.hp = Math.max(player.hp, 80);
    stepField(field, cmd, DT);
    if (AUTO) { yaw = player.yaw; pitch = player.pitch; }
    const events = drainEvents(field);
    for (const ev of events) {
      effects.handle(ev, field);
      hud.event(ev, field);
      if (ev.type === 'shot' && ev.owner === player) camfx.recoil(player.ads ? 0.5 : 1);
      if (ev.type === 'hurt' && ev.target === player) camfx.addTrauma(Math.min(0.35, 0.1 + ev.amount / 60));
      if (ev.type === 'recalled') { camfx.reset(); yaw = player.yaw; pitch = player.pitch; }
    }
    scenario.step(field, events);
  }
  function draw(dt) {
    const v = scenario.view(field);
    actors.sync(field, { scanner: v.scanner.strength });
    effects.update(dt, camera, field);
    const pose = cameraPose(player, yaw, pitch, 'walk', field.collider), fx = camfx.update(dt);
    fov += ((player.ads ? BASE_FOV * 0.74 : BASE_FOV) - fov) * Math.min(1, dt * 12);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const d = pose.dir, r = rightOf(yaw);
    camera.position.set(pose.pos.x + fx.dx - d.x * fx.back, pose.pos.y + fx.dy, pose.pos.z + fx.dz - d.z * fx.back);
    camera.lookAt(camera.position.x + d.x + r.x * fx.yaw, camera.position.y + d.y + fx.pitch, camera.position.z + d.z + r.z * fx.yaw);
    camera.rotateZ(fx.roll);
    if (eye) { camera.position.set(...eye.from); camera.lookAt(...eye.to); }
    hud.update(field, { ...v, boss: field.encounter?.boss ?? null });
    place.update(view.time + dt, camera, player.pos);
    view.render(dt);
  }
  const pace = pi() ? createPacer(pi().fps) : null; // ?pi draws at most 30 times a second; the field still steps at 1/60 (render/pi.js)
  function frame(now) {
    requestAnimationFrame(frame);
    if (pace && !pace.due(now)) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += dt * (AUTO ? SPEED : 1);
      for (let k = 0; acc >= DT && k < 6 * SPEED; k++) { step(); acc -= DT; }
      if (acc > DT) acc = 0;
    }
    draw(paused ? 0 : dt);
  }

  /** The HUD as a picture, to lay over the frame in a shot (the canvas alone has none of it). */
  async function hudPicture(w, h) {
    const css = await (await fetch('style.css')).text();
    const html = new XMLSerializer().serializeToString(hud.el);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${w}px;height:${h}px;color:#f1e8d8;font:15px/1.45 Georgia,serif"><style><![CDATA[${css} .fhud * { animation: none !important; transition: none !important; }]]></style>${html}</div></foreignObject></svg>`;
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('the HUD would not draw')); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
    return img;
  }

  window.__fight = {
    field, actors, effects, hud, scenario, camera,
    BOSS_NAME,
    pause(on = true) { paused = !!on; },
    recall: beRecalled,
    /** Play `secs` of the fight at once (a pilot's, with ?auto), then draw one frame. With the tab hidden, frames do not come by themselves. */
    advance(secs = 1, until = null) {
      const n = Math.round(secs / DT);
      let k = 0;
      for (; k < n; k++) { step(); effects.update(DT, camera, field); if (until && until(field, scenario)) break; }
      draw(DT);
      return this.state(k * DT);
    },
    eye(from, to) { eye = from ? { from, to } : null; draw(0); },
    look(y, p = pitch) { yaw = y; pitch = p; player.yaw = y; player.pitch = p; draw(0); },
    state(ran) {
      const up = field.entities.filter((e) => e.team === 'collector' && e.alive);
      return { ran, time: +field.time.toFixed(1), fight: scenario.current()?.id ?? null, phase: scenario.phase, won: [...scenario.won], state: field.state, recalls: field.recalls,
        at: [+player.pos.x.toFixed(1), +player.pos.z.toFixed(1)], hp: Math.round(player.hp), up: up.map((e) => `${e.kind}@${e.pos.x.toFixed(0)},${e.pos.z.toFixed(0)}`),
        down: field.entities.filter((e) => e.down).map((e) => e.name), figures: actors.count, live: effects.live, calls: view.renderer.info.render.calls };
    },
    /** One frame with the HUD laid over it, as a PNG: posted to the receiver of ?save=port, or returned as a data URL. */
    async shot(name = 'fight') {
      draw(0);
      const out = document.createElement('canvas'), k = Math.min(1, 1280 / canvas.width); // 1280 across at most: a shot is a record, not a poster
      out.width = Math.round(canvas.width * k); out.height = Math.round(canvas.height * k);
      const ctx = out.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      view.render(0);
      ctx.drawImage(canvas, 0, 0, out.width, out.height);
      let withHud = true;
      try { ctx.drawImage(await hudPicture(innerWidth, innerHeight), 0, 0, out.width, out.height); } catch { withHud = false; }
      const data = out.toDataURL('image/png'), port = q.get('save');
      if (!port) return data;
      const r = await fetch(`http://127.0.0.1:${port}/save?dir=shots&name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
      return { name, ok: r.ok, withHud, bytes: data.length };
    },
  };
  document.title = 'History Defender: a fight on the Nile';
  requestAnimationFrame(frame);
}
