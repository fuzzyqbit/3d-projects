// The Collectors in the field: grunts in numbers, sneaks who always come round the side, heavies
// behind a front shield, and the Curator. Each looks for the nearest of the time-guard it can see
// and fights it; out of sight, it finds its way over the world's real ground (combat/navgrid.js)
// to where it last saw one, or to the player. They target only `team: 'guard'`: the people of the
// place are not in the fight at all. (Adapted from Boarding Party's droids.js.)
//
// Each has a role. Grunts hold a line and fan out as they come ('line'). A sneak works round to
// the side before it fights, and round again after a while ('flank'). A heavy pushes in close
// ('push') behind a shield that stops bolts from its front and drops for 3 s after each burst. The
// Curator keeps to its posts ('guard'), blinks from one to the next, and calls two grunts each
// time its strength passes a mark; at nothing it escapes to its own time (or, the last time, is held).
import { yawTo, forwardOf, rightOf } from '../core/geom.js';
import { stepBody } from '../core/movement.js';
import { nextStep, dropAhead, nearestWalkable, regionAt, navFor, feetAt } from './navgrid.js';
import { spawnBolt } from './blaster.js';
import { makeEntity } from './entity.js';
import { canSee, eyeOf, chestOf } from './los.js';
import { STRENGTH } from './difficulty.js';

const DEG = Math.PI / 180;
export const RANKS = Object.freeze({
  grunt: { hp: 40, radius: 0.35, height: 1.85, speed: 3.4, range: 16, burst: 3, burstGap: 0.18, cooldown: 1.5, spread: 5 * DEG, damage: 6 },
  sneak: { hp: 30, radius: 0.35, height: 1.8, speed: 4.6, range: 11, burst: 2, burstGap: 0.14, cooldown: 1.1, spread: 6 * DEG, damage: 5 },
  heavy: { hp: 160, radius: 0.55, height: 2.0, speed: 1.9, range: 13, burst: 5, burstGap: 0.13, cooldown: 2.4, spread: 3.5 * DEG, damage: 8, shield: { arc: 60 * DEG, downFor: 3 } },
  curator: { hp: [800, 800, 800, 800, 1100], radius: 0.5, height: 2.0, speed: 3.0, range: 20, burst: 4, burstGap: 0.12, cooldown: 1.6, spread: 3 * DEG, damage: 9, blinkEvery: 12, summonAt: [0.66, 0.33] },
});
export const CURATOR = Object.freeze({ name: 'the Curator', summons: 2 });
/** How many times over the agent counts when a Collector picks which of the guard to fire on. */
export const LEADER = 2;
const SIGHT = 40, LOOK_EVERY = 0.25, PUSH_TO = 7, SPACING = 1.3, FLANK_AGAIN = 7;
const ROLE = { grunt: 'line', sneak: 'flank', heavy: 'push', curator: 'guard' };
const xz = (p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z });

/**
 * A Collector standing at (x, z) on the ground there. opts: {role, posts: [[x, z], ...] (the
 * Curator's), boss, escapes (the Curator's: false the last time, when it is captured), hp (a
 * strength of its own, in place of its rank's: the Curator's last stand)}. Its HP is that strength
 * times the field's `diff.strength` (difficulty.js STRENGTH).
 */
export function spawnCollector(field, rank, x, z, yaw = 0, opts = {}) {
  const s = RANKS[rank], boss = opts.boss ?? rank === 'curator';
  const own = opts.hp > 0 ? opts.hp : Array.isArray(s.hp) ? s.hp[Math.max(1, Math.min(5, field.diff?.n ?? 1)) - 1] : s.hp;
  const hp = Math.round(own * (field.diff?.strength ?? STRENGTH)); // its rank's strength, weighed against the guard's fire (difficulty.js)
  const d = makeEntity('collector', rank, x, feetAt(field.collider, x, z), z, yaw, { hp, maxHp: hp, radius: s.radius, height: s.height });
  d.onGround = true;
  d.role = opts.role ?? ROLE[rank];
  const rng = field.rng;
  d.ai = { target: null, visible: false, lastSeen: null, look: rng() * LOOK_EVERY, burstLeft: 0, burstTimer: 0, cooldown: 0.6 + rng(), strafe: rng() < 0.5 ? 1 : -1, strafeT: 0, avoid: 0, avoidT: 0, stuck: 0,
    lane: rng() * 2 - 1, side: rng() < 0.5 ? 1 : -1, post: null, postUntil: 0, flanked: false, flankAt: 0, way: null, direct: true };
  if (s.shield) d.shield = { up: true, arc: s.shield.arc, downFor: s.shield.downFor, downUntil: 0 };
  if (boss) {
    d.boss = true; d.name = CURATOR.name; d.escapes = opts.escapes ?? true;
    d.posts = (opts.posts?.length ? opts.posts : [[x, z]]).map(xz); d.postI = 0;
    d.blinkAt = field.time + (s.blinkEvery ?? 12); d.marks = [...(s.summonAt ?? [])]; d.phase = 0; d.summons = 0;
  }
  field.entities.push(d);
  return d;
}

/**
 * One of the guard within sight that this Collector can see: one of those about as near as the
 * nearest (within 4 m of it), picked at random and kept while it stays in that set, so the fire
 * spreads along the squad rather than all falling on whoever leads. Null if it sees none.
 */
function look(field, d) {
  const o = eyeOf(d), seen = [];
  let nearest = SIGHT;
  for (const e of field.entities) {
    if (e.team !== 'guard' || !e.alive || e.down) continue;
    const dd = Math.hypot(e.pos.x - d.pos.x, e.pos.z - d.pos.z);
    if (dd < SIGHT && dd < nearest + 4 && canSee(field, o, chestOf(e))) { seen.push({ e, dd }); nearest = Math.min(nearest, dd); }
  }
  const near = seen.filter((s) => s.dd <= nearest + 4);
  if (!near.length) return null;
  if (near.some((s) => s.e === d.ai.target)) return d.ai.target;
  // (the agent, who leads, counts LEADER times: with six at his side he would otherwise draw a seventh of the fire, where with three he drew a quarter)
  const lead = near.find((s) => s.e === field.player);
  if (lead && !d.boss) for (let i = 1; i < LEADER; i++) near.push(lead);
  return near[Math.floor(field.rng() * near.length)].e;
}

/** Where a Collector is going: its post, or whoever it sees, else where it last saw one, else the player. */
function goalOf(field, d) {
  const ai = d.ai, t = ai.target;
  if (d.posts) return d.posts[d.postI];
  if (ai.post && field.time < ai.postUntil) return ai.post;
  return ai.visible && t ? t.pos : ai.lastSeen ?? (field.player.alive ? field.player.pos : null);
}

function think(field, d, dt) {
  const ai = d.ai;
  ai.look -= dt;
  if (ai.look > 0) return;
  ai.look = LOOK_EVERY;
  const t = look(field, d);
  ai.visible = !!t;
  if (t) { ai.target = t; ai.lastSeen = { x: t.pos.x, z: t.pos.z }; }
  else if (ai.target && (!ai.target.alive || ai.target.down)) ai.target = null;
  const goal = goalOf(field, d);
  if (goal) { const st = nextStep(field, d.pos, goal, d.radius); ai.way = st.point; ai.direct = st.direct; }
  else ai.way = null;
}

/**
 * A flanker in sight of its target works round to the side first: a place well off the line
 * between them, on its own side, that it can walk to. Null if there is none.
 */
function flankPost(field, d, t) {
  const dx = d.pos.x - t.pos.x, dz = d.pos.z - t.pos.z, l = Math.hypot(dx, dz);
  if (l < 6) return null;
  const r = Math.max(7, Math.min(12, l * 0.8)), nav = field.nav ?? navFor(field.room), region = regionAt(nav, d.pos);
  for (const a of [1.2, 0.8]) {
    const c = Math.cos(a * d.ai.side), s = Math.sin(a * d.ai.side);
    const p = nearestWalkable(nav, t.pos.x + ((dx * c - dz * s) / l) * r, t.pos.z + ((dx * s + dz * c) / l) * r, 2, region);
    if (p && Math.hypot(p.x - d.pos.x, p.z - d.pos.z) > 3) return p;
  }
  return null;
}

/** Keep apart: a push (world x, z) away from Collectors standing within SPACING. */
function apart(field, d) {
  let px = 0, pz = 0;
  for (const o of field.entities) {
    if (o === d || o.team !== 'collector' || !o.alive) continue;
    const dx = d.pos.x - o.pos.x, dz = d.pos.z - o.pos.z, min = SPACING + (d.radius + o.radius - 0.7) * 0.6, d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-6) continue;
    const l = Math.sqrt(d2), k = (min - l) / min;
    px += (dx / l) * k; pz += (dz / l) * k;
  }
  return [px, pz];
}

/** Stop short of walking off a drop; returns the intent to use. */
function guardDrop(field, d, mx, mz) {
  if (!mx && !mz) return [mx, mz];
  const f = forwardOf(d.yaw), r = rightOf(d.yaw);
  return dropAhead(field.collider, d.pos, f.x * mz + r.x * mx, f.z * mz + r.z * mx) ? [0, 0] : [mx, mz];
}

const MUZZLE = { grunt: 1.35, sneak: 1.3, heavy: 1.2, curator: 1.45 };
function shoot(field, d, s, dt) {
  const ai = d.ai, t = ai.target;
  ai.cooldown -= dt;
  if (ai.burstLeft > 0) {
    ai.burstTimer -= dt;
    if (ai.burstTimer <= 0) {
      if (ai.visible && t && t.alive && !t.down) {
        const f = forwardOf(d.yaw), big = d.kind === 'heavy' || d.kind === 'curator';
        const muzzle = { x: d.pos.x + f.x * 0.5, y: d.pos.y + MUZZLE[d.kind], z: d.pos.z + f.z * 0.5 };
        spawnBolt(field, muzzle, chestOf(t), 'collector', s.damage, s.spread * field.diff.spread, big ? 40 : 34, d, big);
        d.lastFire = field.time;
      }
      ai.burstLeft--;
      ai.burstTimer = s.burstGap;
      if (ai.burstLeft === 0) {
        ai.cooldown = s.cooldown * (0.8 + field.rng() * 0.4) * field.diff.cooldown;
        // The heavy's shield drops as its burst ends: the moment to answer it.
        if (d.shield) { d.shield.up = false; d.shield.downUntil = field.time + d.shield.downFor; }
      }
    }
    return;
  }
  // (a heavy waits for its shield to be back up before it fires again)
  if (ai.visible && t && ai.cooldown <= 0 && (!d.shield || d.shield.up) && Math.hypot(t.pos.x - d.pos.x, t.pos.z - d.pos.z) < s.range * 1.4) { ai.burstLeft = s.burst; ai.burstTimer = 0; }
}

function move(field, d, s, dt) {
  const ai = d.ai, t = ai.target, boss = !!d.posts;
  let mz = 0, mx = 0;
  const speed = s.speed;
  // A flanker that has the guard in sight goes round to the side of them first, then fights; and
  // after a while goes round again.
  if (d.role === 'flank' && ai.flanked && field.time > ai.flankAt) ai.flanked = false;
  if (d.role === 'flank' && ai.visible && t && !ai.flanked && !ai.post) {
    const p = flankPost(field, d, t);
    if (p) { ai.post = p; ai.postUntil = field.time + 7; ai.side = -ai.side; ai.look = 0; } else { ai.flanked = true; ai.flankAt = field.time + FLANK_AGAIN; }
  }
  if (ai.post && (field.time >= ai.postUntil || Math.hypot(ai.post.x - d.pos.x, ai.post.z - d.pos.z) < 1.5)) { ai.post = null; ai.flanked = true; ai.flankAt = field.time + FLANK_AGAIN; ai.look = 0; }
  const goal = goalOf(field, d);
  if (goal) {
    const dist = Math.hypot(goal.x - d.pos.x, goal.z - d.pos.z);
    const way = ai.way ?? goal;
    // Heavies push in close; the Curator keeps to its post; the rest stop at their range.
    const stopAt = boss ? 0.8 : d.role === 'push' ? PUSH_TO : s.range;
    if (ai.post) {
      d.yaw = yawTo(d.pos, way); mz = 1;
    } else if (boss) {
      d.yaw = yawTo(d.pos, way);
      if (dist > stopAt) mz = 1;
      else if (ai.visible && t) { // at its post it will not stand to be shot at: a step this way, a step that
        ai.strafeT -= dt;
        if (ai.strafeT <= 0) { ai.strafeT = 1 + field.rng() * 1.5; ai.strafe = -ai.strafe; }
        d.yaw = yawTo(d.pos, t.pos); mx = ai.strafe * 0.5;
      }
    } else if (!ai.visible) {
      d.yaw = yawTo(d.pos, way);
      if (dist > 2) mz = 1; else ai.lastSeen = null;
    } else if (dist > stopAt) {
      d.yaw = yawTo(d.pos, way); mz = 1;
      if (d.kind === 'grunt' && ai.direct) mx = ai.lane * 0.55; // grunts fan out as they come on, each to its own side
    } else {
      d.yaw = yawTo(d.pos, goal);
      if (d.kind !== 'heavy') {
        ai.strafeT -= dt;
        if (ai.strafeT <= 0) { ai.strafeT = 1.5 + field.rng() * 1.5; ai.strafe = -ai.strafe; }
        mx = ai.strafe * 0.4;
      }
    }
    // Close to a corner on its way: look for the next one straight away.
    if (!ai.direct && ai.way && Math.hypot(way.x - d.pos.x, way.z - d.pos.z) < 0.7) ai.look = 0;
  }
  const [ax, az] = apart(field, d);
  if (ax || az) {
    const f = forwardOf(d.yaw), r = rightOf(d.yaw);
    mx += (ax * r.x + az * r.z) * 1.2; mz += (ax * f.x + az * f.z) * 1.2;
  }
  // Walk round whatever has held it up for a moment (sliding along a wall is not being held up).
  if (ai.avoidT > 0) { ai.avoidT -= dt; d.yaw += ai.avoid; }
  else if (ai.stuck > 0.25 && mz > 0) { ai.avoid = (field.rng() < 0.5 ? 1 : -1) * 1.1; ai.avoidT = 0.7; ai.stuck = 0; }
  const [gx, gz] = guardDrop(field, d, mx, mz);
  if (mx && !gx) ai.strafe = -ai.strafe;
  const px0 = d.pos.x, pz0 = d.pos.z;
  stepBody(d, { mx: gx, mz: gz, speed }, dt, field.collider);
  const want = speed * dt * Math.hypot(gx, gz);
  if (want > 0) ai.stuck = d.blocked && Math.hypot(d.pos.x - px0, d.pos.z - pz0) < want * 0.35 ? ai.stuck + dt : 0;
  else if (mz > 0 && !gz) ai.stuck += dt; // held at the edge of a drop: that is held up too
  if (mx && d.blocked) ai.strafe = -ai.strafe;
  if (ai.avoidT > 0) d.yaw -= ai.avoid;
  if (ai.visible && t && (ai.post || boss)) d.yaw = yawTo(d.pos, t.pos);
  d.aiming = ai.visible;
}

/** The Curator's own tricks: the blink to its next post, and the call for help at each mark. */
function curate(field, d, s) {
  while (d.marks.length && d.hp <= d.maxHp * d.marks[0]) {
    d.marks.shift(); d.phase++;
    d.summons += CURATOR.summons; // the encounter brings them in by its rifts (combat/encounter.js)
    field.events.push({ type: 'bossPhase', n: d.phase });
  }
  if (field.time < d.blinkAt || d.posts.length < 2 || d.ai.burstLeft > 0) return;
  d.blinkAt = field.time + s.blinkEvery;
  d.postI = (d.postI + 1) % d.posts.length;
  const nav = field.nav ?? navFor(field.room), q = d.posts[d.postI], at = nearestWalkable(nav, q.x, q.z, 4, regionAt(nav, field.player.pos)) ?? nearestWalkable(nav, q.x, q.z, 4);
  if (!at) return;
  const from = { ...d.pos };
  d.pos.x = at.x; d.pos.z = at.z; d.pos.y = at.y; d.vel.x = d.vel.y = d.vel.z = 0; d.onGround = true;
  d.ai.look = 0; d.ai.way = null; d.blinkedAt = field.time;
  field.events.push({ type: 'riftOpen', pos: { ...d.pos }, blink: true, from, target: d });
}

export function updateCollector(field, d, dt) {
  if (!d.alive) return;
  const s = RANKS[d.kind];
  if (d.shield && !d.shield.up && field.time >= d.shield.downUntil && d.ai.burstLeft === 0) d.shield.up = true;
  if (d.posts) curate(field, d, s);
  think(field, d, dt);
  move(field, d, s, dt);
  shoot(field, d, s, dt);
  if (d.fell) { d.alive = false; d.diedAt = field.time; field.events.push({ type: 'stunned', target: d, pos: { ...d.pos }, byPlayer: false }); }
}
