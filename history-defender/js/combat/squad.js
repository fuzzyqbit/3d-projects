// The squad: six of the time-guard (Idris, Maren, Tobe, Kesi, Bram, Lorne) who follow or hold, take
// cover behind what stands in the world, fire at the Collector the player is firing on, call out
// what they see, and can be knocked down and revived. (Adapted from Boarding Party's squad.js: six,
// not fourteen; open country, not corridors; cover found, not listed.)
//
// Formation. A loose wedge round and behind the player, three to each side of him, kept off the
// line of fire and out of the camera. A spot that cannot be stood on (a house, the river, a bank)
// or is taken is swapped for the nearest that can: in a narrow street the wings fall in behind. No two spots are closer than 1.4 m. Out of a fight they walk with blasters
// lowered and keep 2.5 m back from whoever the player is talking to (`field.talkingAt`).
//
// Orders. F toggles follow and hold. G is "go there": the squad goes to the ground under the
// crosshair, spreads out round it and holds; aimed at a Collector, G is "focus my target" instead.
//
// They never fire past one of the local people: a line of fire within 0.6 m of anyone is not taken.
import { yawTo, forwardOf, rightOf, wrapAngle } from '../core/geom.js';
import { stepBody } from '../core/movement.js';
import { spawnBolt, muzzleOf, BLASTER } from './blaster.js';
import { makeEntity } from './entity.js';
import { canSee, eyeOf, chestOf, aimPoint } from './los.js';
import { nextStep, dropAhead, standable, navFor, nearestWalkable, regionAt, cellAt, feetAt } from './navgrid.js';
import { coverSpots, coverFrom } from './cover.js';
import { lineNearBystander } from './bystanders.js';

const DEG = Math.PI / 180;
export const SQUAD = Object.freeze({
  names: Object.freeze(['Idris', 'Maren', 'Tobe', 'Kesi', 'Bram', 'Lorne']),
  // Six at a fifth of the blaster's stun each, against Collectors half as strong again
  // (difficulty.js STRENGTH), do what three at a quarter did, and a little more.
  hp: 100, damageMult: 0.2, spread: 5 * DEG, interval: 0.7,
  reviveTime: 1.5, reviveRange: 2.2, selfReviveDelay: 6, sight: 30, coverReach: 8, keep: 1.4, talkKeep: 2.5,
  focusTime: 15, orderRange: 70, rejoin: 45,
});
// The wedge, in the player's frame: [right, back]. Two out to the sides a step behind, where the
// camera sees them, and one well back; then a wing beyond each of the two, further back, and a
// second at the rear. Nobody on the line of fire ahead, nobody between the shoulder camera
// (0.5 right, 2.7 back) and the player, no two closer than `keep`.
export const SLOTS = Object.freeze([[-2.8, 0.8], [3.4, 1.0], [0.6, 4.2], [-4.6, 2.4], [5.2, 2.6], [-1.8, 4.0]]);
const REFORM = 0.25, CALLOUT_GAP = 4, DUCK_EVERY = 6, DUCK_FOR = 2.4, THREAT_KEPT = 5;
const CALLS = { grunt: 'Collectors, ahead!', sneak: 'One coming round the side!', heavy: 'Shield-bearer! Wait out its burst, or get behind it!', curator: 'The Curator! Everything on it!' };

const matesOf = (field) => field.entities.filter((e) => e.kind === 'mate');
const standing = (field) => field.entities.filter((e) => e.kind === 'mate' && e.alive && !e.down);
const navOf = (field) => field.nav ?? navFor(field.room);
const peopleOf = (field) => (field.people ? field.people.positions() : null);
const statsOf = (field) => field.stats?.squad ?? SQUAD;

export function spawnSquad(field) {
  const p = field.player, st = statsOf(field);
  field.squadMode = 'follow';
  field.formation = null; field.formationAt = -99; field.formationFrom = null; field.squadYaw = p.yaw;
  field.focus = null; field.called = null; field.squadOrder = null; field.lastOrderAt = -99;
  const mates = SQUAD.names.map((name, i) => makeEntity('guard', 'mate', p.pos.x, p.pos.y, p.pos.z, p.yaw, { name, slot: i, hp: st.hp ?? SQUAD.hp, maxHp: st.hp ?? SQUAD.hp, radius: 0.35, height: 1.8 }));
  for (const t of mates) {
    t.ai = { target: null, look: field.rng() * 0.3, fire: field.rng() * SQUAD.interval, safeFor: 0, threat: null, threatAt: -99, stuck: 0, avoid: 0, avoidT: 0, way: null, navT: 0 };
    t.onGround = true; t.aiming = false; t.lowered = true; t.coverAt = null;
    field.entities.push(t);
  }
  placeSquad(field);
  return mates;
}

/** Put every standing mate on its spot in the formation at once (the start, a recall). */
export function placeSquad(field) {
  field.formation = null;
  const f = formation(field), nav = navOf(field);
  for (const t of matesOf(field)) {
    const s = f.get(t);
    if (!s) continue;
    const k = cellAt(nav, s.x, s.z);
    t.pos.x = s.x; t.pos.z = s.z; t.pos.y = k >= 0 && nav.walk[k] ? nav.y[k] : feetAt(field.collider, s.x, s.z);
    t.vel.x = t.vel.y = t.vel.z = 0; t.onGround = true; t.yaw = field.player.yaw; t.coverAt = null; t.ai.way = null;
  }
  field.formationAt = field.time; field.formationFrom = { x: field.player.pos.x, z: field.player.pos.z };
}

// ── Where everyone stands.

/** Keep-out round the player's line of fire and the camera, in the player's frame (right, back). */
export function inCameraLine(r, b) {
  if (b < 0 && Math.abs(r - 0.5) < 1.4) return true; // ahead, on the line of fire
  return b >= -0.5 && b < 3.9 && Math.abs(r - 0.5) < 1.1; // between the player and the camera
}

const taken = (list, s, keep = SQUAD.keep) => list.some((o) => (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < keep * keep);

/** Spots on a hexagonal grid round `c` out to `radius`, nearest to `want` first, that pass `ok`. */
function spreadAround(c, radius, want, ok) {
  const out = [], step = 1.45, rows = Math.ceil(radius / (step * 0.866)), cols = Math.ceil(radius / step) + 1;
  for (let j = -rows; j <= rows; j++) {
    const z = j * step * 0.866, off = (j & 1) * step * 0.5;
    for (let i = -cols; i <= cols; i++) {
      const x = i * step + off;
      if (Math.hypot(x, z) > radius) continue;
      const s = { x: c.x + x, z: c.z + z };
      out.push({ s, d: (s.x - want.x) ** 2 + (s.z - want.z) ** 2 });
    }
  }
  out.sort((a, b) => a.d - b.d);
  for (const o of out) if (ok(o.s)) return o.s;
  return null;
}

/**
 * Everyone's spot as a Map mate → {x, z}: the wedge round the player, or where each holds. Every
 * spot can be stood on, is in the player's own region (not across the river), off the line of fire
 * and out of the camera, clear of whoever the player is talking to, and 1.4 m from the next.
 */
export function formation(field) {
  const p = field.player, mates = standing(field).sort((a, b) => a.slot - b.slot);
  const out = new Map(), used = [];
  const put = (t, s) => { out.set(t, s); used.push(s); };
  if (field.squadMode === 'hold') {
    for (const t of mates) put(t, t.holdPos ?? { x: t.pos.x, z: t.pos.z });
    return out;
  }
  const yaw = field.squadYaw ?? p.yaw, f = forwardOf(yaw), r = rightOf(yaw), nav = navOf(field), region = regionAt(nav, p.pos);
  const at = (sr, sb) => ({ x: p.pos.x + r.x * sr - f.x * sb, z: p.pos.z + r.z * sr - f.z * sb });
  const talk = field.talkingAt, people = peopleOf(field);
  const good = (s) => {
    if (taken(used, s)) return false;
    if (talk && (s.x - talk.x) ** 2 + (s.z - talk.z) ** 2 < SQUAD.talkKeep * SQUAD.talkKeep) return false;
    const dx = s.x - p.pos.x, dz = s.z - p.pos.z;
    if (inCameraLine(dx * r.x + dz * r.z, -(dx * f.x + dz * f.z))) return false;
    if (people && people.some((q) => q && (q.x - s.x) ** 2 + (q.z - s.z) ** 2 < 0.81)) return false;
    if (!standable(field, s.x, s.z, p.pos.y)) return false;
    const k = cellAt(nav, s.x, s.z);
    return !region || nav.region[k] === region;
  };
  for (const t of mates) {
    const [sr, sb] = SLOTS[t.slot % SLOTS.length], want = at(sr, sb);
    let s = null;
    for (const k of [1, 0.65]) { const c = k === 1 ? want : at(sr * k, sb * k); if (good(c)) { s = c; break; } }
    // Not there (a wall, the bank, a villager): the nearest spot round the player that will do.
    s ??= spreadAround(p.pos, 8, want, good);
    put(t, s ?? { x: p.pos.x - f.x * (2 + t.slot * 0.5), z: p.pos.z - f.z * (2 + t.slot * 0.5) });
  }
  return out;
}

/** Where a mate is headed: its spot in the formation (worked out a few times a second). */
export function slotOf(field, t) {
  if (field.squadMode === 'hold' && t.holdPos) return t.holdPos;
  if (!field.formation || !field.formation.has(t)) field.formation = formation(field);
  return field.formation.get(t) ?? { x: field.player.pos.x, z: field.player.pos.z };
}

/** Once a step, before the mates: the formation, the focus running out. */
export function updateSquad(field, dt) {
  const p = field.player;
  // The wedge turns with the player, but eases round rather than swinging at once.
  const dy = wrapAngle(p.yaw - (field.squadYaw ?? p.yaw));
  field.squadYaw = wrapAngle((field.squadYaw ?? p.yaw) + Math.max(-2.5 * dt, Math.min(2.5 * dt, dy)));
  const moved = field.formationFrom ? Math.hypot(p.pos.x - field.formationFrom.x, p.pos.z - field.formationFrom.z) : Infinity;
  if (!field.formation || field.time - field.formationAt > REFORM || moved > 0.8) {
    field.formation = formation(field);
    field.formationAt = field.time; field.formationFrom = { x: p.pos.x, z: p.pos.z };
  }
  if (field.focus && (!field.focus.target.alive || field.time > field.focus.until)) {
    if (!field.focus.target.alive) say(field, 'Stunned! It is gone.');
    field.focus = null;
  }
}

/** A line on the squad's channel from whoever is standing nearest the player. */
function say(field, text) {
  const p = field.player.pos;
  let who = null, bd = Infinity;
  for (const t of standing(field)) { const d = (t.pos.x - p.x) ** 2 + (t.pos.z - p.z) ** 2; if (d < bd) { bd = d; who = t; } }
  if (who) field.events.push({ type: 'callout', who: who.name, text, pos: { ...who.pos } });
}

// ── Orders.

export function toggleSquadMode(field) {
  field.squadMode = field.squadMode === 'hold' ? 'follow' : 'hold';
  field.squadOrder = null;
  if (field.squadMode === 'hold') {
    // Hold where they stand, nudged apart where two stand too close.
    const used = [];
    for (const t of matesOf(field).sort((a, b) => a.slot - b.slot)) {
      let s = { x: t.pos.x, z: t.pos.z };
      if (taken(used, s)) s = spreadAround(t.pos, 4, s, (c) => !taken(used, c) && standable(field, c.x, c.z, t.pos.y)) ?? s;
      t.holdPos = s; used.push(s);
    }
  }
  field.formation = null;
  field.events.push({ type: 'squadOrder', kind: field.squadMode, pos: { ...field.player.pos } });
  field.events.push({ type: 'message', text: field.squadMode === 'hold' ? 'Squad: holding here.' : 'Squad: with you.' });
}

/**
 * G: aimed at a Collector, the whole squad fires on it; aimed anywhere else, the squad goes there
 * and holds. `pose` is the player's camera (core/camera.js cameraPose).
 */
export function squadOrder(field, pose) {
  if (field.time - (field.lastOrderAt ?? -99) < 0.3 || !standing(field).length) return;
  field.lastOrderAt = field.time;
  const aim = aimPoint(field, pose, SQUAD.orderRange);
  if (aim.entity) {
    const target = aim.entity;
    field.focus = { target, until: field.time + SQUAD.focusTime };
    for (const t of matesOf(field)) t.ai.look = 0;
    field.squadOrder = { kind: 'focus', target, at: field.time };
    field.events.push({ type: 'squadOrder', kind: 'focus', pos: { ...target.pos }, target });
    say(field, 'On it!');
    return;
  }
  const p = field.player, nav = navOf(field);
  const spot = aim.hit ? nearestWalkable(nav, aim.point.x, aim.point.z, 3, regionAt(nav, p.pos)) : null;
  if (!spot) { say(field, 'No way there.'); return; }
  const pos = { x: spot.x, y: spot.y, z: spot.z }, used = [];
  field.squadMode = 'hold';
  // spots round it, the nearest mate to each
  const left = new Set(standing(field));
  while (left.size) {
    const s = spreadAround(pos, 6, pos, (c) => !taken(used, c) && standable(field, c.x, c.z, pos.y)) ?? { x: pos.x, z: pos.z };
    let best = null, bd = Infinity;
    for (const t of left) { const d = (t.pos.x - s.x) ** 2 + (t.pos.z - s.z) ** 2; if (d < bd) { bd = d; best = t; } }
    left.delete(best); best.holdPos = s; used.push(s);
  }
  field.squadOrder = { kind: 'move', pos, at: field.time };
  field.formation = null;
  field.events.push({ type: 'squadOrder', kind: 'move', pos: { ...pos } });
  say(field, 'Moving!');
}

// ── Fighting.

function chooseTarget(field, t) {
  const o = eyeOf(t), near = (e, k = 1) => (e.pos.x - t.pos.x) ** 2 + (e.pos.z - t.pos.z) ** 2 < (SQUAD.sight * k) ** 2;
  // An order to focus wins over everything while it lasts, for whoever can see the Collector;
  // then the one the player is firing on; then the nearest in sight.
  const focus = field.focus && field.focus.until > field.time && field.focus.target.alive ? field.focus.target : null;
  if (focus && near(focus, 1.5) && canSee(field, o, chestOf(focus))) return focus;
  const called = field.called && field.called.until > field.time && field.called.target.alive ? field.called.target : null;
  if (called && near(called, 1.2) && canSee(field, o, chestOf(called))) return called;
  let best = null, bd = SQUAD.sight * SQUAD.sight;
  for (const e of field.entities) {
    if (e.team !== 'collector' || !e.alive) continue;
    const d = (e.pos.x - t.pos.x) ** 2 + (e.pos.z - t.pos.z) ** 2;
    if (d < bd && canSee(field, o, chestOf(e))) { bd = d; best = e; }
  }
  return best;
}

function callout(field, t, target) {
  if (field.time - (field.lastCallout ?? -99) < CALLOUT_GAP) return;
  if (field.calledKinds?.[target.kind] > field.time - 20) return;
  field.lastCallout = field.time;
  (field.calledKinds ||= {})[target.kind] = field.time;
  field.events.push({ type: 'callout', who: t.name, text: CALLS[target.kind] ?? 'Collectors!', pos: { ...t.pos } });
}

/**
 * A place near the player from which a mate could see a Collector it cannot see now: the nearest
 * to it of the spots round the player (3, 5 and 7 m out) that can be stood on, are off the line
 * of fire, not another mate's, and have a clear look at the Collector the player is on (or the
 * nearest one up). Null if there is none.
 */
function vantageFor(field, t) {
  const p = field.player, nav = navOf(field), region = regionAt(nav, p.pos);
  let want = field.called && field.called.target.alive ? field.called.target : null;
  if (!want) {
    let bd = 50 * 50;
    for (const e of field.entities) {
      if (e.team !== 'collector' || !e.alive) continue;
      const d = (e.pos.x - p.pos.x) ** 2 + (e.pos.z - p.pos.z) ** 2;
      if (d < bd) { bd = d; want = e; }
    }
  }
  if (!want) return null;
  const aim = chestOf(want), f = forwardOf(p.yaw), r = rightOf(p.yaw);
  const others = matesOf(field).filter((o) => o !== t).map((o) => o.ai.vantage ?? o.coverAt ?? o.pos);
  let best = null, bd = Infinity;
  for (const rad of [3, 5, 7]) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, s = { x: p.pos.x + Math.cos(a) * rad, z: p.pos.z + Math.sin(a) * rad };
    const d = (s.x - t.pos.x) ** 2 + (s.z - t.pos.z) ** 2;
    if (d >= bd || taken(others, s)) continue;
    const dx = s.x - p.pos.x, dz = s.z - p.pos.z, k = cellAt(nav, s.x, s.z);
    if (k < 0 || !nav.walk[k] || (region && nav.region[k] !== region) || inCameraLine(dx * r.x + dz * r.z, -(dx * f.x + dz * f.z))) continue;
    if (!standable(field, s.x, s.z, p.pos.y) || !canSee(field, { x: s.x, y: nav.y[k] + 1.55, z: s.z }, aim)) continue;
    bd = d; best = s;
  }
  return best;
}

export function updateMate(field, t, dt) {
  const ai = t.ai, p = field.player;
  if (!t.alive) return;
  if (t.down) {
    // A mate left down gets up again once no Collector has been close for a while.
    const threat = field.entities.some((e) => e.team === 'collector' && e.alive && (e.pos.x - t.pos.x) ** 2 + (e.pos.z - t.pos.z) ** 2 < 100);
    ai.safeFor = threat ? 0 : ai.safeFor + dt;
    if (ai.safeFor > SQUAD.selfReviveDelay) revive(field, t);
    t.coverAt = null; t.aiming = false;
    stepBody(t, {}, dt, field.collider);
    return;
  }

  ai.look -= dt;
  if (ai.look <= 0) {
    ai.look = 0.3;
    const prev = ai.target;
    ai.target = chooseTarget(field, t);
    if (ai.target && ai.target !== prev) callout(field, t, ai.target);
  }
  const target = ai.target && ai.target.alive ? ai.target : null;
  if (target) { ai.threat = { x: target.pos.x, z: target.pos.z }; ai.threatAt = field.time; }
  const threat = field.time - ai.threatAt < THREAT_KEPT && field.state === 'fight' ? ai.threat : null;

  const slot = slotOf(field, t);
  let dest = slot;
  // In a fight each ducks behind something near its spot for a couple of seconds in every six
  // (each in its own turn, a second after the last, so most are always firing), and whenever it is badly hurt.
  const moving = field.squadOrder?.kind === 'move' && Math.hypot(slot.x - t.pos.x, slot.z - t.pos.z) > 2;
  const duck = threat && !moving && ((field.time + t.slot * (DUCK_EVERY / SQUAD.names.length)) % DUCK_EVERY < DUCK_FOR || t.hp < t.maxHp * 0.35);
  if (duck) {
    const others = matesOf(field).filter((o) => o !== t && o.coverAt).map((o) => o.coverAt);
    const spots = coverSpots(field, { x: Math.round(p.pos.x / 4) * 4, z: Math.round(p.pos.z / 4) * 4 }, 16);
    const c = coverFrom(spots, threat, slot, others);
    t.coverAt = c && (c.x - slot.x) ** 2 + (c.z - slot.z) ** 2 < SQUAD.coverReach ** 2 ? c : null;
  } else t.coverAt = null;
  if (t.coverAt) dest = t.coverAt;
  // In a fight with nothing in sight (a house in the way, a bank) while Collectors are up: move to
  // where one can be seen from, near the player, and fight from there.
  ai.blind = target || field.state !== 'fight' ? 0 : (ai.blind ?? 0) + dt;
  if (field.state !== 'fight' || field.squadMode !== 'follow' || (ai.vantage && (ai.vantage.x - p.pos.x) ** 2 + (ai.vantage.z - p.pos.z) ** 2 > 81)) ai.vantage = null;
  if (ai.blind > 2 && field.squadMode === 'follow' && field.time - (ai.vantageAt ?? -99) > 1) { ai.vantageAt = field.time; ai.vantage = vantageFor(field, t) ?? ai.vantage; }
  if (ai.vantage && !t.coverAt) dest = ai.vantage;

  // Round corners and banks: the next point of the way, looked up a few times a second.
  ai.navT -= dt;
  if (ai.navT <= 0) { ai.navT = 0.2; const st = nextStep(field, t.pos, dest, t.radius); ai.way = st.direct ? null : st.point; }
  const way = ai.way && Math.hypot(ai.way.x - t.pos.x, ai.way.z - t.pos.z) > 0.6 ? ai.way : dest;
  if (way === dest && ai.way) ai.navT = Math.min(ai.navT, 0.05); // that point is reached: the next one
  const dist = Math.hypot(dest.x - t.pos.x, dest.z - t.pos.z);
  let mz = 0, speed = 4.5;
  if (dist > 0.25) {
    t.yaw = yawTo(t.pos, way);
    mz = way === dest ? Math.min(1, 0.15 + dist / 1.5) : 1;
    // Fallen behind: run, and a little faster than the player can, to catch up.
    if (dist > 6) speed = 8.2; else if (dist > 2.5) speed = 7;
  }
  if (ai.avoidT > 0) { ai.avoidT -= dt; t.yaw += ai.avoid; }
  else if (ai.stuck > 0.3 && mz > 0) { ai.avoid = (field.rng() < 0.5 ? 1 : -1) * 1.1; ai.avoidT = 0.6; ai.stuck = 0; }
  const f = forwardOf(t.yaw);
  if (dropAhead(field.collider, t.pos, f.x * mz, f.z * mz)) mz = 0;
  const px0 = t.pos.x, pz0 = t.pos.z;
  stepBody(t, { mz, speed }, dt, field.collider);
  ai.stuck = mz > 0.5 && t.blocked && Math.hypot(t.pos.x - px0, t.pos.z - pz0) < speed * mz * dt * 0.35 ? ai.stuck + dt : 0;
  if (ai.avoidT > 0) t.yaw -= ai.avoid;
  if (target) t.yaw = yawTo(t.pos, target.pos);
  else if (dist <= 0.25) t.yaw = field.squadMode === 'hold' ? t.yaw : p.yaw;
  t.aiming = !!target;
  t.lowered = !target; // out of a fight the blaster is carried low

  // A mate who fell or was left far behind rejoins the player.
  const far = (t.pos.x - p.pos.x) ** 2 + (t.pos.z - p.pos.z) ** 2 > SQUAD.rejoin * SQUAD.rejoin;
  if (t.fell || (far && field.squadMode === 'follow')) {
    const nav = navOf(field), k = cellAt(nav, slot.x, slot.z);
    t.fell = false; t.pos.x = slot.x; t.pos.z = slot.z; t.pos.y = k >= 0 && nav.walk[k] ? nav.y[k] : p.pos.y;
    t.vel.x = t.vel.y = t.vel.z = 0; t.onGround = true; ai.way = null; ai.navT = 0;
  }

  ai.fire -= dt;
  if (target && ai.fire <= 0) {
    ai.fire = SQUAD.interval * (0.8 + field.rng() * 0.4);
    const muzzle = muzzleOf(t), aim = chestOf(target), people = peopleOf(field);
    // Never past one of the local people: the shot is simply not taken.
    if (people && lineNearBystander(people, muzzle, aim, 0.6)) { t.heldFire = field.time; return; }
    const st = statsOf(field);
    spawnBolt(field, muzzle, aim, 'guard', BLASTER.damage * (st.damageMult ?? SQUAD.damageMult), SQUAD.spread, BLASTER.speed, t);
    t.lastFire = field.time;
  }
}

export function revive(field, t) {
  t.down = false;
  t.hp = t.maxHp * 0.5;
  t.ai.safeFor = 0;
  t.lastHit = -99;
  field.formation = null;
  field.events.push({ type: 'revived', target: t });
  field.events.push({ type: 'message', text: `${t.name} is back up.` });
}

/** The downed mate the player could revive from here, or null. */
export function reviveCandidate(field) {
  const p = field.player;
  let best = null, bd = SQUAD.reviveRange * SQUAD.reviveRange;
  for (const e of field.entities) {
    if (e.kind !== 'mate' || !e.down) continue;
    const d = (e.pos.x - p.pos.x) ** 2 + (e.pos.z - p.pos.z) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
