// Body Defenders combat: a white blood cell against waves of germs in one circular arena. Pure logic, no rendering.
//
//   const arena = createArena({ radius, germCap, waves, rng });
//   arena.step(dt, actions);   // actions: {moveX, moveY, dash, slam, engulf} (the Task 3 `state` object works as is)
//
// Coordinates: positions are {x, z} on the floor, the arena is a disc of `radius` around {0,0}. moveX is +x, moveY is -z
// ("forward"); the view rotates the stick by the camera yaw before it calls step. dash/slam fire on the press edge; engulf
// is held (letting go releases the germ).
//   dash: an instant burst with a cooldown, and a moment of invulnerability.
//   slam: after a short windup, damages every germ in range and shoves it back. Leaves tough germs weak.
//   clouds: lingering poison (a toxo parasite's spit, the brain boss's breath): a ring marks the place for a moment, then it hurts anyone in it.
//   pulses: in an arena whose world asks for them (the brain's), neural signals run down lit lanes; they zap germs and charge you.
//   engulf: grab a weakened germ (hp at or below its `weak` line) and eat it over half a second. Heals 1. Phagocytosis.
import { createRng } from '../rng.js';
import { GERM_KINDS, createGerm, updateGerm, isBoss } from './germs.js';
import { makeWaves } from './waves.js';
import { applyUpgrade, UPGRADES } from './upgrades.js';
import { createPulses } from './pulses.js';

const MAX_DT = 0.25; // one step call never simulates more than this
const SUB = 1 / 30; // simulation substep
const WAVE_BREAK = 1.5;
const SPAWN_GAP = 0.5;

export function createArena({ radius = 14, germCap = 18, waves, world, rng = createRng(1), intro = 1, holdForUpgrade = false, pulses: pulseOpts = world?.arena?.pulses ?? null } = {}) {
  waves = waves || makeWaves(world || { id: 'stomach' });
  const player = {
    pos: { x: 0, z: 0 }, facing: { x: 0, z: 1 }, r: 0.6, hp: 6, maxHp: 6,
    dashCd: 0, slamCd: 0, slamWindup: 0, iframes: 0, engulfing: null, charged: 0,
    stats: { speed: 5.5, dashDist: 4.5, dashCd: 1.2, slamRadius: 3, slamDamage: 2, slamDelay: 0.2, slamCd: 0.9, engulfRange: 1.4, engulfTime: 0.5, engulfBonus: 0 },
  };
  const arena = {
    radius, germCap, waves, player, germs: [], score: 0, status: 'playing', events: [], clouds: [], pulses: pulseOpts ? createPulses({ radius, rng, ...pulseOpts }) : null,
    wave: -1, waveCount: waves.length, waiting: false, owned: {}, time: 0,
    spawn, step, resume() { arena.waiting = false; },
    applyUpgrade(id) {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u || (arena.owned[id] || 0) >= u.max) return false;
      applyUpgrade(player, id);
      arena.owned[id] = (arena.owned[id] || 0) + 1;
      return true;
    },
  };
  let nextId = 1, nextCloud = 1;
  let queue = [];
  let spawnTimer = 0;
  let timer = intro; // counts down to the next wave start (intro, then the break between waves)
  let fighting = false;
  let prev = { dash: false, slam: false };
  const boss = { seen: false }; // true once a boss has appeared, so an empty boss wave cannot win before it spawns

  function clampPos(p, lim = radius) {
    if (!Number.isFinite(p.x)) p.x = 0;
    if (!Number.isFinite(p.z)) p.z = 0;
    const d = Math.hypot(p.x, p.z);
    if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
  }

  function spawn(kind, x, z) {
    if (arena.germs.length >= germCap) return null;
    const g = createGerm(kind, x, z, nextId++);
    clampPos(g.pos);
    arena.germs.push(g);
    return g;
  }

  function spawnAtEdge(kind) {
    let a = rng() * Math.PI * 2;
    const at = (ang) => [Math.cos(ang) * radius * 0.92, Math.sin(ang) * radius * 0.92];
    let [x, z] = at(a);
    if (Math.hypot(x - player.pos.x, z - player.pos.z) < 6) [x, z] = at(a + Math.PI);
    return spawn(kind, x, z);
  }

  function hurtPlayer(amount) {
    if (arena.status !== 'playing' || player.iframes > 0) return;
    player.hp -= amount;
    player.iframes = 0.7;
    cancelEngulf();
    arena.events.push({ type: 'hurt', amount });
    if (player.hp <= 0) { player.hp = 0; arena.status = 'lost'; arena.events.push({ type: 'lost' }); }
  }

  function cancelEngulf() {
    if (!player.engulfing) return;
    const g = arena.germs.find((x) => x.id === player.engulfing.id);
    if (g) g.held = false;
    player.engulfing = null;
  }

  function kill(g, why) {
    const i = arena.germs.indexOf(g);
    if (i >= 0) arena.germs.splice(i, 1);
    if (why !== 'burst') arena.score += GERM_KINDS[g.kind].score;
    arena.events.push({ type: why || 'kill', kind: g.kind, x: g.pos.x, z: g.pos.z });
  }

  function doSlam() {
    const boost = player.charged > 0; // standing in a neural pulse charges the next slams
    const slamRadius = player.stats.slamRadius + (boost ? 0.8 : 0), slamDamage = player.stats.slamDamage + (boost ? 1 : 0);
    arena.events.push({ type: 'slam', x: player.pos.x, z: player.pos.z, radius: slamRadius });
    for (const g of [...arena.germs]) {
      if (g.held) continue;
      const dx = g.pos.x - player.pos.x; const dz = g.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > slamRadius + g.r) continue;
      g.hp -= slamDamage;
      arena.events.push({ type: 'hit', kind: g.kind, x: g.pos.x, z: g.pos.z });
      if (g.hp <= 0) { kill(g); continue; }
      if (!isBoss(g.kind)) { // shove back and daze
        const [ux, uz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
        g.pos.x += ux * 1.2; g.pos.z += uz * 1.2; g.stun = 0.4;
      }
    }
  }

  function playerAct(dt, a, edges) {
    const st = player.stats;
    let mx = Number(a.moveX) || 0; let my = Number(a.moveY) || 0;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    if (m > 0.05) { player.facing.x = mx / Math.min(1, m); player.facing.z = -my / Math.min(1, m); }
    const dirx = m > 0.05 ? mx / Math.max(m, 1e-9) : player.facing.x;
    const dirz = m > 0.05 ? -my / Math.max(m, 1e-9) : player.facing.z;

    if (edges.dash && player.dashCd <= 0) {
      cancelEngulf();
      const d = Math.hypot(dirx, dirz) || 1;
      player.pos.x += (dirx / d) * st.dashDist; player.pos.z += (dirz / d) * st.dashDist;
      clampPos(player.pos);
      player.dashCd = st.dashCd;
      player.iframes = Math.max(player.iframes, 0.25);
      arena.events.push({ type: 'dash' });
    }
    if (edges.slam && player.slamCd <= 0 && player.slamWindup <= 0 && !player.engulfing) {
      player.slamWindup = st.slamDelay; player.slamCd = st.slamCd;
    }

    if (player.engulfing) {
      const e = player.engulfing;
      const g = arena.germs.find((x) => x.id === e.id);
      if (!a.engulf || !g) { cancelEngulf(); } else {
        e.t += dt;
        if (e.t >= st.engulfTime) {
          kill(g, 'engulf');
          player.engulfing = null;
          player.hp = Math.min(player.maxHp, player.hp + 1);
          arena.events.push({ type: 'heal', amount: 1 });
        }
      }
    } else {
      if (a.engulf && player.slamWindup <= 0) {
        let best = null; let bd = Infinity;
        for (const g of arena.germs) {
          if (g.held || g.weak <= 0 || g.hp > g.weak + st.engulfBonus) continue;
          const d = Math.hypot(g.pos.x - player.pos.x, g.pos.z - player.pos.z) - g.r - player.r;
          if (d <= st.engulfRange && d < bd) { bd = d; best = g; }
        }
        if (best) { best.held = true; player.engulfing = { id: best.id, t: 0 }; arena.events.push({ type: 'engulfStart', id: best.id }); }
      }
      const slow = player.slamWindup > 0 ? 0.35 : 1;
      player.pos.x += mx * st.speed * slow * dt;
      player.pos.z -= my * st.speed * slow * dt;
    }
    if (player.slamWindup > 0) {
      player.slamWindup -= dt;
      if (player.slamWindup <= 0) { player.slamWindup = 0; doSlam(); }
    }
  }

  function startWave() {
    arena.wave += 1;
    fighting = true;
    queue = [];
    for (const g of waves[arena.wave].germs) for (let i = 0; i < g.count; i++) queue.push(g.kind);
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    spawnTimer = 0;
    arena.events.push({ type: 'waveStart', wave: arena.wave });
  }

  function waveLogic(dt) {
    if (!fighting) {
      if (arena.waiting) return;
      timer -= dt;
      if (timer <= 0 && arena.wave + 1 < waves.length) startWave();
      return;
    }
    spawnTimer -= dt;
    while (queue.length && arena.germs.length < germCap && (spawnTimer <= 0 || arena.germs.length === 0)) {
      if (!spawnAtEdge(queue[0])) break;
      queue.shift();
      spawnTimer = SPAWN_GAP;
      if (arena.germs.length > 0 && spawnTimer > 0) break; // one at a time
    }
    if (queue.length === 0 && arena.germs.length === 0) {
      arena.events.push({ type: 'waveCleared', wave: arena.wave });
      fighting = false;
      if (arena.wave + 1 >= waves.length) { arena.status = 'won'; arena.events.push({ type: 'won' }); return; }
      timer = WAVE_BREAK;
      arena.waiting = holdForUpgrade;
    }
  }

  const ctx = {
    player, rng, spawn: (k, x, z) => spawn(k, x, z), hurtPlayer,
    bossSlam: (g, t) => arena.events.push({ type: 'bossSlam', kind: g.kind, x: t.x, z: t.z, radius: t.radius }),
    lobLand: (g, t) => arena.events.push({ type: 'lobLand', kind: g.kind, x: t.x, z: t.z, radius: t.radius }),
    pounceLand: (g, t) => arena.events.push({ type: 'pounceLand', kind: g.kind, x: t.x, z: t.z, radius: t.radius }),
    seeded: (g) => arena.events.push({ type: 'seeded', kind: g.kind, x: g.pos.x, z: g.pos.z }),
    cloud: (x, z, r, { warm = 0, life = 4.5 } = {}) => {
      const c = { id: nextCloud++, x, z, radius: r, warm, warmDur: warm, life, state: warm > 0 ? 'warm' : 'on', tick: 0 };
      const d = Math.hypot(x, z); if (d > radius) { c.x *= radius / d; c.z *= radius / d; }
      arena.clouds.push(c);
      arena.events.push({ type: 'cloudDrop', x: c.x, z: c.z, radius: r, warm });
      return c;
    },
    rage: (g) => arena.events.push({ type: 'rage', kind: g.kind, x: g.pos.x, z: g.pos.z }),
  };

  const CLOUD_TICK = 1.1;
  function cloudsAndPulses(dt) {
    for (let i = arena.clouds.length - 1; i >= 0; i--) {
      const c = arena.clouds[i];
      if (c.state === 'warm') { c.warm -= dt; if (c.warm <= 0) { c.state = 'on'; arena.events.push({ type: 'cloudOn', x: c.x, z: c.z, radius: c.radius }); } continue; }
      c.life -= dt; c.tick = Math.max(0, c.tick - dt);
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) <= c.radius + player.r * 0.5 && c.tick <= 0 && arena.status === 'playing') { hurtPlayer(1); if (player.iframes > 0.65) c.tick = CLOUD_TICK; }
      if (c.life <= 0) { arena.clouds.splice(i, 1); arena.events.push({ type: 'cloudEnd', x: c.x, z: c.z }); }
    }
    player.charged = Math.max(0, player.charged - dt);
    const P = arena.pulses;
    if (!P) return;
    for (const e of P.step(dt)) arena.events.push({ type: e.type, id: e.pulse.id });
    for (const p of P.list) {
      if (p.state !== 'run') continue;
      for (const g of [...arena.germs]) {
        if (p.hit.has(g.id) || !P.inside(p, g.pos.x, g.pos.z, g.r)) continue;
        p.hit.add(g.id);
        g.hp -= isBoss(g.kind) ? 3 : 2;
        arena.events.push({ type: 'pulseHit', kind: g.kind, x: g.pos.x, z: g.pos.z });
        if (g.hp <= 0) { if (player.engulfing?.id === g.id) cancelEngulf(); kill(g); }
      }
      if (!p.charged && P.inside(p, player.pos.x, player.pos.z, player.r)) { p.charged = true; player.charged = 5; arena.events.push({ type: 'charged' }); }
    }
  }

  function sub(dt, a, edges) {
    arena.time += dt;
    player.dashCd = Math.max(0, player.dashCd - dt);
    player.slamCd = Math.max(0, player.slamCd - dt);
    player.iframes = Math.max(0, player.iframes - dt);
    waveLogic(dt);
    if (arena.status !== 'playing') return;
    playerAct(dt, a, edges);
    clampPos(player.pos);
    cloudsAndPulses(dt);
    if (arena.status !== 'playing') return;
    for (const g of [...arena.germs]) {
      if (arena.status !== 'playing') break;
      if (!arena.germs.includes(g)) continue;
      if (updateGerm(g, ctx, dt) === 'burst') kill(g, 'burst');
    }
    for (const g of arena.germs) clampPos(g.pos);
    clampPos(player.pos);
    if (arena.status === 'playing' && fighting && waves[arena.wave].boss && !arena.germs.some((g) => isBoss(g.kind)) && boss.seen) {
      arena.germs.length = 0; // the boss falling takes its brood with it
      arena.status = 'won';
      arena.events.push({ type: 'waveCleared', wave: arena.wave }, { type: 'won' });
    }
    if (arena.germs.some((g) => isBoss(g.kind))) boss.seen = true;
  }

  function step(dt, actions = {}) {
    arena.events = [];
    const edges = { dash: !!actions.dash && !prev.dash, slam: !!actions.slam && !prev.slam };
    prev = { dash: !!actions.dash, slam: !!actions.slam };
    if (!Number.isFinite(dt) || dt <= 0 || arena.status !== 'playing') { clampPos(player.pos); return; }
    dt = Math.min(dt, MAX_DT);
    const n = Math.max(1, Math.ceil(dt / SUB));
    const h = dt / n;
    for (let i = 0; i < n && arena.status === 'playing'; i++) sub(h, actions, i === 0 ? edges : { dash: false, slam: false });
  }

  return arena;
}
