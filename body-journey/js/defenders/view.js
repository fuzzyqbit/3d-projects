// Body Defenders: you are a white blood cell in the stomach. The combat rules are core/defenders (pure logic); this file is the
// third-person view of them: a camera behind your cell, the arena bowl with its pool of acid, the germs, the effects, the
// controls, the upgrade pick between waves, the health bar and the win / lose card. Registered with the app as 'defenders'.
//
// The stick is turned by the camera's yaw into the arena's own directions (defenders/camera.js). The cell auto-aims: it locks
// on to the nearest germ (defenders/aim.js), turns to face it when you are not steering (so a dash goes at it), and on a phone
// the camera also swings gently round to keep it in view.
import { createArena } from '../core/defenders/combat.js';
import { offerUpgrades } from '../core/defenders/upgrades.js';
import { createRng } from '../core/rng.js';
import { ensureWorldSet } from '../render/world-set.js';
import { buildArena, ARENA_Y, CAMERA_LIMIT } from '../render/arena.js';
import { buildHeartArena } from '../render/heart-arena.js';
import { buildBrainArena } from '../render/brain-arena.js';
import { createGermArt, KIND_COLOURS } from '../render/germ-art.js';
import { isBoss } from '../core/defenders/germs.js';
import { organById } from '../core/defenders/organs.js';
import { loadProgress, saveProgress, recordWin, browserStorage } from '../core/defenders/progress.js';
import { createCellArt } from '../render/cell-art.js';
import { createFx } from '../render/fx.js';
import { cameraGoal, followStep, stickToArena, stepYaw, shakeOffset } from './camera.js';
import { pickTarget, applyAimAssist } from './aim.js';
import { resultCard } from './status.js';
import { createDefendersHud } from '../ui/defenders-hud.js';
import { createUpgradePicker } from '../ui/upgrade.js';

const LOOK = 0.0028;
const FOV = 64;
const CAM = { dist: 6.2, height: 3.5, lookHeight: 1.3, rate: 9 };

export function startDefenders(env) {
  const { scene, camera, actions, sfx, mixer, touchUi, desktop, ui, Q, renderer } = env;
  const touch = !!env.touch;
  const set = ensureWorldSet(env);
  set.hideAll();

  // Which organ this is (the hub's organ picker says; the stomach if nobody did).
  const organ = organById(env.options?.organ) ?? organById('stomach');
  const BOSS_BLURB = organ.bossHint;
  // The looks of the arenas are built once each and kept (hidden) between visits; the germs, the cell and the effects are shared,
  // and move into whichever arena is being played.
  const shared = (env.shared.defenders ??= { arenas: {} });
  const parts = (shared.parts ??= (() => {
    const germs = createGermArt({ cap: Q.germCap }), cell = createCellArt(), fx = createFx();
    return { germs, cell, fx };
  })());
  const arenaFor = (o) => (shared.arenas[o.id] ??= (() => {
    const a = o.id === 'heart' ? buildHeartArena(env.qualityName) : o.id === 'brain' ? buildBrainArena(env.qualityName) : buildArena(env.qualityName);
    a.group.visible = false;
    scene.add(a.group);
    return a;
  })());
  const kit = { arena: arenaFor(organ), germs: parts.germs, cell: parts.cell, fx: parts.fx };
  const { arena: look, germs: germArt, cell, fx } = kit;
  for (const a of Object.values(shared.arenas)) a.group.visible = false;
  look.group.add(germArt.group, cell.group, fx.group);
  cell.addGhosts(look.group); // (moves the dash ghosts into this arena)
  look.group.visible = true;
  germArt.reset(); cell.reset(); fx.clear();
  const camLimit = look.cameraLimit ?? CAMERA_LIMIT;
  const storage = browserStorage();

  const world = set.worlds.find((w) => w.id === organ.world) ?? set.worlds[set.worlds.length - 1];
  const hud = createDefendersHud(ui);
  const picker = createUpgradePicker(ui, { onPick: (u) => { sim.applyUpgrade(u.id); sfx.play('pickup', 0.8); sim.resume(); phase = 'fight'; if (desktop && !desktop.locked()) desktop.lock(); } });
  touchUi?.setButtons(['dash', 'slam', 'engulf']);

  // ── the fight ──
  let sim, phase = 'fight';           // fight | pick | over
  let simOpts = {};
  const upgradeRng = createRng((Math.random() * 1e9) | 0);
  const seen = new Set();
  let clock = 0, lockOn = null, hintTime = 0, ambientOn = false, weakHints = 0;
  let yaw = 0, pitchAdj = 0, lookIdle = 9, shake = 0, kick = 0, stepT = 0;
  let cam = null;

  function newSim(extra = {}) {
    simOpts = extra;
    sim = createArena({ radius: world.arena.radius, germCap: Q.germCap, world, rng: createRng((Math.random() * 1e9) | 0), holdForUpgrade: true, intro: 1.6, ...extra });
    seen.clear(); lockOn = null; phase = 'fight';
    germArt.reset(); cell.reset(); fx.clear();
    hud.showResult(null); picker.hide(); hud.setBoss(null);
    yaw = 0; pitchAdj = 0; hintTime = 0; weakHints = 0; cam = null;
    hud.setWave(-1, sim.waveCount, false); hud.setScore(0); hud.setHp(sim.player.hp, sim.player.maxHp);
    hud.banner(organ.intro[0], organ.intro[1]);
  }
  newSim();
  hud.onBack(() => env.exit());

  const onKey = (e) => { if (picker.key(e.code)) e.preventDefault?.(); };
  addEventListener('keydown', onKey);

  const keyHint = touch
    ? 'Stick moves you. Dash, slam, engulf buttons. Auto-aim is on.'
    : 'WASD move · Space dash · click or Q slam · hold E to engulf a weak germ · mouse turns the camera';

  // ── events from the combat core become sights and sounds ──
  const colourOf = (kind) => KIND_COLOURS[kind] ?? [1, 1, 1];
  function onEvents(events, before, after) {
    const P = sim.player;
    for (const e of events) {
      switch (e.type) {
        case 'dash': {
          cell.dash(before.x, before.z, after.x, after.z);
          for (let i = 0; i <= 8; i++) { const k = i / 8; fx.puff(before.x + (after.x - before.x) * k, 0.7, before.z + (after.z - before.z) * k, 2, 0.8, [0.7, 0.95, 1], 0.26, 0.45, 0.4); }
          look.ripple(before.x, before.z, 0.9); look.ripple(after.x, after.z, 0.7);
          sfx.play('dash', 0.7); kick = Math.max(kick, 1);
          break;
        }
        case 'slam':
          fx.shock(e.x, e.z, e.radius, 0xa8ecff, 0.55);
          fx.puff(e.x, 0.5, e.z, 26, e.radius * 0.9, [0.7, 0.95, 1], 0.22, 0.5, 1.2);
          look.ripple(e.x, e.z, 1.5); cell.slamBounce(); shake = Math.max(shake, 0.16);
          sfx.play('slam', 0.8);
          break;
        case 'hit': fx.puff(e.x, 0.7, e.z, 5, 1.4, [1, 0.95, 0.8], 0.16, 0.3, 1.5); sfx.play('pop', 0.35); break;
        case 'kill': fx.puff(e.x, 0.7, e.z, 16, 2.2, colourOf(e.kind), 0.24, 0.55, 2); look.ripple(e.x, e.z, 0.8); sfx.play('pop', 0.6); break;
        case 'burst':
          fx.shock(e.x, e.z, 2.6, 0xff8a3a, 0.5);
          fx.puff(e.x, 0.6, e.z, 22, 2.8, [1, 0.6, 0.25], 0.26, 0.55, 2); look.ripple(e.x, e.z, 1.2); shake = Math.max(shake, 0.1);
          sfx.play('splash', 0.7);
          break;
        case 'engulfStart': sfx.play('engulf', 0.7); break;
        case 'engulf': fx.puff(P.pos.x, 0.9, P.pos.z, 18, 1.8, [1, 0.92, 0.5], 0.22, 0.6, 2.2); look.ripple(P.pos.x, P.pos.z, 0.6); sfx.play('pop', 0.5); break;
        case 'heal': cell.heal(); sfx.play('pickup', 0.6); break;
        case 'hurt': cell.hurt(); hud.hurtFlash(); shake = Math.max(shake, 0.22); sfx.play('hurt', 0.9); break;
        case 'bossSlam':
          fx.shock(e.x, e.z, e.radius, 0xff5030, 0.7);
          fx.puff(e.x, 0.5, e.z, 40, e.radius * 1.1, [1, 0.45, 0.25], 0.32, 0.7, 2); look.ripple(e.x, e.z, 2.2);
          germArt.bossSlam(); shake = Math.max(shake, 0.55);
          sfx.play('bossSlam', 1);
          break;
        case 'lobLand':
          fx.shock(e.x, e.z, e.radius, 0x7aff2a, 0.45);
          fx.puff(e.x, 0.4, e.z, 14, e.radius * 0.9, [0.55, 1, 0.2], 0.2, 0.5, 1.2); look.ripple(e.x, e.z, 0.9);
          sfx.play('splash', 0.6);
          break;
        case 'pounceLand':
          fx.shock(e.x, e.z, e.radius * 1.4, 0xff9a2a, 0.35);
          fx.puff(e.x, 0.4, e.z, 8, e.radius * 1.2, [1, 0.7, 0.3], 0.18, 0.4, 1.2); look.ripple(e.x, e.z, 0.6);
          sfx.play('pop', 0.45);
          break;
        case 'cloudDrop':
          fx.shock(e.x, e.z, e.radius, 0xc86aff, 0.5); look.ripple(e.x, e.z, 0.8);
          fx.puff(e.x, 0.4, e.z, 10, e.radius * 0.8, [0.78, 0.45, 1], 0.2, 0.5, 1);
          break;
        case 'cloudOn': sfx.play('splash', 0.4); break;
        case 'seeded': fx.puff(e.x, 0.8, e.z, 12, 1.6, [0.75, 0.6, 0.95], 0.18, 0.45, 1.6); sfx.play('pop', 0.4); break;
        case 'pulseWarn': sfx.play('wave', 0.35); break;
        case 'pulseHit': fx.puff(e.x, 0.8, e.z, 14, 2.2, [1, 0.9, 0.5], 0.2, 0.5, 2); sfx.play('pop', 0.5); break;
        case 'charged': hud.banner('Charged!', 'Your next slams hit harder and reach further', 1.6); fx.puff(P.pos.x, 0.9, P.pos.z, 22, 2.4, [1, 0.88, 0.4], 0.22, 0.6, 2.4); sfx.play('pickup', 0.8); break;
        case 'rage':
          hud.banner('Enraged!', 'It is angrier and faster', 2.2); shake = Math.max(shake, 0.4); sfx.play('bossSlam', 0.7);
          break;
        case 'waveStart': {
          const w = sim.waves[e.wave];
          if (w?.boss) { hud.banner('Boss!', organ.bossName, 2.6); hud.setHint(BOSS_BLURB); hintTime = 0; }
          else hud.banner(`Wave ${e.wave + 1}`, e.wave === 0 ? 'Here they come' : '', 1.6);
          sfx.play('wave', 0.7);
          break;
        }
        case 'waveCleared':
          if (sim.status === 'playing' && sim.waiting) {
            const offers = offerUpgrades(upgradeRng, sim.owned);
            if (offers.length) { phase = 'pick'; picker.show(offers, sim.owned); desktop?.unlock?.(); sfx.play('chime', 0.8); }
            else sim.resume();
          }
          break;
        case 'won': endFight('won'); break;
        case 'lost': endFight('lost'); break;
        default: break;
      }
    }
  }
  function endFight(status) {
    phase = 'over';
    hud.setHint('');
    if (status === 'won') saveProgress(storage, recordWin(loadProgress(storage), organ.id, sim.score));
    hud.showResult(resultCard(status, { score: sim.score, wave: sim.wave, waveCount: sim.waveCount, organ: organ.id }), (id) => {
      if (id === 'retry') { newSim(simOpts); desktop?.lock?.(); } else env.exit();
    });
    sfx.play(status === 'won' ? 'win' : 'lose', 0.9);
    desktop?.unlock?.();
  }

  // ── each frame ──
  const act = { moveX: 0, moveY: 0, dash: false, slam: false, engulf: false };
  const before = { x: 0, z: 0 };
  function update(dt) {
    dt = Math.min(dt, 0.1);
    clock += dt; hintTime += dt;
    if (!ambientOn && mixer.ctx) { sfx.setAmbient(true); ambientOn = true; }
    const S = actions.state, P = sim.player;

    const l = actions.consumeLook();
    const lx = Number.isFinite(l.x) ? l.x : 0, ly = Number.isFinite(l.y) ? l.y : 0;
    yaw -= lx * LOOK; pitchAdj = Math.min(0.6, Math.max(-0.5, pitchAdj + ly * LOOK));
    lookIdle = Math.abs(lx) + Math.abs(ly) > 0.5 ? 0 : lookIdle + dt;

    // aim: lock on to the nearest germ; turn to it when the stick is idle
    const stickMag = Math.hypot(S.moveX, S.moveY);
    lockOn = phase === 'over' ? null : pickTarget(P, sim.germs, { range: 16, current: lockOn });
    if (phase === 'fight') applyAimAssist(P, lockOn, stickMag);

    if (phase === 'fight') {
      const mv = stickToArena(S.moveX, S.moveY, yaw);
      act.moveX = mv.moveX; act.moveY = mv.moveY; act.dash = !!S.dash; act.slam = !!S.slam; act.engulf = !!S.engulf;
      before.x = P.pos.x; before.z = P.pos.z;
      sim.step(dt, act);
    } else if (phase === 'pick') {
      sim.step(dt, { moveX: 0, moveY: 0 }); // nothing to fight; the arena waits for the pick
    }
    onEvents(sim.events, before, { x: P.pos.x, z: P.pos.z });

    // new germs rise out of the acid with a ripple
    for (const g of sim.germs) if (!seen.has(g.id)) { seen.add(g.id); look.ripple(g.pos.x, g.pos.z, isBoss(g.kind) ? 1.6 : 0.5); fx.puff(g.pos.x, 0.3, g.pos.z, isBoss(g.kind) ? 24 : 6, 1.4, colourOf(g.kind), 0.18, 0.5, 1.4); }
    // a wake behind a moving cell
    stepT -= dt;
    if (stepT <= 0 && stickMag > 0.3 && phase === 'fight') { stepT = 0.26; look.ripple(P.pos.x, P.pos.z, 0.3); }

    // ── pose everything ──
    const eng = P.engulfing, prey = eng ? sim.germs.find((g) => g.id === eng.id) : null;
    const k = eng ? Math.min(1, eng.t / P.stats.engulfTime) : 0;
    germArt.sync(sim.germs, { time: clock, dt, player: P, engulf: eng && prey ? { id: prey.id, k } : null });
    cell.update({ player: P, face: P.facing, time: clock, dt, prey, preyK: k });
    fx.glow(P.pos.x, P.pos.z, P.charged > 0 ? 2.5 : 1.9, 0.55 + 0.15 * Math.sin(clock * 3) + (P.charged > 0 ? 0.3 : 0), P.charged > 0 ? 0xffd070 : 0x9fe8ff);
    if (lockOn && phase === 'fight') fx.lock(lockOn.pos.x, lockOn.pos.z, lockOn.r * 1.5 + 0.7); else fx.lock(null);
    const boss = sim.germs.find((g) => isBoss(g.kind));
    const warns = [];
    for (const g of sim.germs) if (g.telegraph) warns.push({ x: g.telegraph.x, z: g.telegraph.z, radius: g.telegraph.radius, progress: 1 - g.telegraph.t / (g.telegraph.dur ?? 1.1), tone: isBoss(g.kind) ? 'boss' : g.telegraph.tone === 'pounce' ? 'pounce' : g.kind === 'toxo' ? 'cloud' : 'toxin' });
    fx.warnings(warns);
    fx.clouds(sim.clouds.map((c) => ({ x: c.x, z: c.z, radius: c.radius, state: c.state, progress: c.warmDur > 0 ? 1 - c.warm / c.warmDur : 1, fade: Math.min(1, c.life / 1.2) })));
    look.pulses?.(sim.pulses);
    look.update(clock);
    fx.update(dt, clock);

    // ── the camera ──
    if (touch && phase === 'fight' && lockOn && lookIdle > 0.9) { // keep the action in view on a phone
      const dx = lockOn.pos.x - P.pos.x, dz = lockOn.pos.z - P.pos.z;
      yaw = stepYaw(yaw, Math.atan2(-dx, -dz), dt, 1.1);
    }
    if (phase === 'over') yaw += dt * 0.15;
    const wide = (boss ? 1.3 : 1) * (camera.aspect < 1 ? 1.12 : 1); // the boss is big: stand back a little
    const goal = cameraGoal({ pos: P.pos, yaw, dist: CAM.dist * wide, height: (CAM.height + pitchAdj * 5) * wide, lookHeight: CAM.lookHeight, limit: camLimit });
    cam = cam ? followStep(cam, goal, dt, CAM.rate) : goal;
    shake = Math.max(0, shake - dt * 1.4);
    const [sx, sy] = shakeOffset(clock, shake);
    camera.position.set(cam.pos[0] + sx, cam.pos[1] + ARENA_Y + sy, cam.pos[2]);
    camera.lookAt(cam.look[0], cam.look[1] + ARENA_Y, cam.look[2]);
    kick = Math.max(0, kick - dt * 3.5);
    const tall = camera.aspect < 1 ? Math.min(1.5, 0.75 / camera.aspect) : 1; // a phone held upright sees little sideways: open the lens up
    const fov = 2 * Math.atan(Math.tan(FOV * Math.PI / 360) * tall) * 180 / Math.PI + 7 * kick * kick;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }

    // ── the HUD ──
    hud.setHp(P.hp, P.maxHp);
    hud.setWave(sim.wave, sim.waveCount, !!sim.waves[Math.max(0, sim.wave)]?.boss && sim.wave >= 0);
    hud.setScore(sim.score);
    hud.setBoss(boss ? boss.hp / boss.maxHp : null, organ.bossName);
    if (phase === 'fight') {
      let hint = '';
      if (hintTime < 9 && !boss) hint = keyHint;
      else if (hintTime < 7 && boss) hint = BOSS_BLURB;
      else if (!eng && weakHints < 4 && sim.germs.some((g) => g.weak > 0 && g.hp <= g.weak + P.stats.engulfBonus && Math.hypot(g.pos.x - P.pos.x, g.pos.z - P.pos.z) < 5)) hint = touch ? 'A germ is weak. Hold the engulf button next to it!' : 'A germ is weak. Hold E next to it to swallow it!';
      hud.setHint(hint);
    }
    hud.update(dt);
    set.hideAll();
  }

  return {
    update,
    /** For checking by hand (?debug): the running fight and the pieces of its look. */
    debug: {
      get sim() { return sim; }, get phase() { return phase; }, kit, organ, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get lockOn() { return lockOn; },
      restart: (opts) => newSim(opts), hud, picker,
      stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, germs: sim.germs.length }),
    },
    dispose() {
      removeEventListener('keydown', onKey);
      sfx.setAmbient(false);
      touchUi?.setButtons(null);
      hud.dispose(); picker.dispose();
      look.group.visible = false;
      germArt.reset(); cell.reset(); fx.clear();
      camera.fov = 70; camera.updateProjectionMatrix();
      actions.consumeLook();
      desktop?.unlock?.();
    },
  };
}
