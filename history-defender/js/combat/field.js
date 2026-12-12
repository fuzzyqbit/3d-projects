// The combat field: everyone in a fight, stepped at a fixed rate on the same collider and ground as
// walking. No drawing, no DOM. (Adapted from Boarding Party's world.js: a field stands in one of
// the worlds, has no ship, doors or stages, and nobody in it is ever killed.)
//
// Nobody is hurt. A Collector at 0 is stunned and flashes out to its own time; a squadmate at 0
// goes down and is revived; the player at 0 is recalled to the rally point, whole, and the
// encounter starts again. The people of the place are not in the field at all (combat/bystanders.js).
import { mulberry32 } from '../core/geom.js';
import { roomCollider } from '../core/rooms.js';
import { stepBody } from '../core/movement.js';
import { cameraPose } from '../core/camera.js';
import { makeEntity } from './entity.js';
import { diffFor } from './difficulty.js';
import { navFor, feetAt, nearestWalkable } from './navgrid.js';
import { aimPoint } from './los.js';
import { BLASTER, createBlaster, tryFire, startReload, tickBlaster, spawnBolt, stepBolts, muzzleOf } from './blaster.js';
import { updateCollector } from './collectors.js';
import { spawnSquad, placeSquad, updateSquad, updateMate, toggleSquadMode, squadOrder, reviveCandidate, revive } from './squad.js';
import { updateEncounter, resetEncounter } from './encounter.js';
import { alarmed } from './bystanders.js';

export const PLAYER = Object.freeze({ hp: 250, regen: 25, regenDelay: 4, walk: 3.6, run: 6.2 });
/** What the upgrades give at nothing bought (the shape of mission/upgrades.js upgradeStats). */
export const DEFAULT_STATS = Object.freeze({ blaster: Object.freeze({ damage: 20, mag: 45 }), scanner: Object.freeze({ level: 0, range: 14 }), squad: Object.freeze({ hp: 100, damageMult: 0.2, reviveTime: 1.5 }) });
/** A fight he has been recalled from does him this much of the harm it did, each time, for as many as RECALL_EASE_MOST times: nobody is recalled over and over. */
export const RECALL_EASE = 0.7, RECALL_EASE_MOST = 3;
const ADS_SLOW = 0.6, GONE_AFTER = 1.2, ALARM_R = 40, FOCUS_CALL = 3;

export const idleCommand = () => ({ mx: 0, mz: 0, run: false, fire: false, ads: false, reload: false, squad: false, order: false, use: false });

/**
 * A field in `room` (one of core/rooms.js ROOMS, or anything with {id, spawn, boxes, ground}).
 * n: the mission number, 1 to 5 (its difficulty, the Curator's strength); easy: the easier-fights
 * setting; stats: what the upgrades give; squad: false for a field with the player alone (tests).
 */
export function createField(room, { seed = 1, n = 1, easy = false, stats = DEFAULT_STATS, squad = true } = {}) {
  const collider = roomCollider(room), s = room.spawn ?? { x: 0, z: 0, yaw: 0 };
  const field = {
    room, collider, ground: room.ground, nav: navFor(room), time: 0, rng: mulberry32(seed), easy: !!easy, diff: diffFor(n, { easy }), stats,
    entities: [], bolts: [], events: [], player: null, squadMode: 'follow', encounter: null, people: null, cowering: new Set(), talkingAt: null,
    state: 'calm', allowFire: false, blaster: createBlaster(stats.blaster), rally: { x: s.x, z: s.z, yaw: s.yaw ?? 0 }, use: null, useHint: null, recalls: 0, alarmT: 0, dry: false,
  };
  field.player = makeEntity('guard', 'player', s.x, feetAt(collider, s.x, s.z), s.z, s.yaw ?? 0, { hp: PLAYER.hp, maxHp: PLAYER.hp, radius: 0.32, height: 1.78, name: 'the agent' });
  field.player.onGround = true;
  field.entities.push(field.player);
  field.damage = (e, amount, source) => damage(field, e, amount, source);
  if (squad) spawnSquad(field);
  return field;
}

/** The world's people, for the field to keep its bolts and its squad's fire off: {positions(): [{x, y, z}]} or null. */
export function setPeople(field, people) {
  field.people = people ?? null;
  if (!people) field.cowering = new Set();
}

/**
 * Harm to someone in the field. `source`: a bolt ({team, owner, origin}) or {team, owner}.
 * A Collector at 0 is stunned and gone; a mate goes down; the player is recalled.
 */
export function damage(field, e, amount, source) {
  if (!e.alive || e.down) return;
  const amt = amount * (e === field.player && source?.team === 'collector' ? field.diff.damageTaken * RECALL_EASE ** Math.min(RECALL_EASE_MOST, field.encounter?.recalled ?? 0) : 1);
  e.hp -= amt;
  e.lastHit = field.time;
  // The squad turns on whoever the player is firing at.
  if (e.team === 'collector' && source?.owner === field.player) field.called = { target: e, until: field.time + FOCUS_CALL };
  const from = source?.origin ?? source?.owner?.pos;
  field.events.push({ type: 'hurt', target: e, amount: amt, from: from ? { x: from.x, y: from.y, z: from.z } : null });
  if (e.hp > 0) return;
  e.hp = 0;
  if (e.team === 'collector') {
    e.alive = false; e.diedAt = field.time;
    const pos = { ...e.pos };
    if (e.boss) { e.escaped = e.escapes !== false; field.events.push({ type: e.escaped ? 'bossEscapes' : 'bossCaptured', pos, target: e }); }
    else field.events.push({ type: 'stunned', target: e, pos, byPlayer: !!source && source.owner === field.player });
  } else if (e === field.player) recall(field);
  else { e.down = true; e.downAt = field.time; e.coverAt = null; field.events.push({ type: 'down', target: e }); }
}

/**
 * The player is pulled back to the rally point, whole; the squad with them, on their feet; the
 * encounter (if one is on) starts again from nothing. Never a death.
 */
export function recall(field) {
  const p = field.player, r = field.rally, nav = field.nav;
  const at = nearestWalkable(nav, r.x, r.z, 6) ?? { x: r.x, z: r.z, y: feetAt(field.collider, r.x, r.z) };
  p.pos.x = at.x; p.pos.y = at.y; p.pos.z = at.z; p.vel.x = p.vel.y = p.vel.z = 0; p.onGround = true;
  p.yaw = r.yaw ?? p.yaw; p.pitch = 0;
  Object.assign(p, { alive: true, down: false, fell: false, hp: p.maxHp, lastHit: -99 });
  field.blaster = createBlaster(field.stats.blaster);
  for (const t of field.entities) if (t.kind === 'mate') Object.assign(t, { alive: true, down: false, fell: false, hp: t.maxHp, lastHit: -99, holdPos: null });
  field.squadMode = 'follow'; field.squadYaw = p.yaw; field.squadOrder = null; field.use = null;
  resetEncounter(field);
  placeSquad(field);
  field.recalls++;
  field.events.push({ type: 'recalled' });
}

function updatePlayer(field, cmd, dt) {
  const p = field.player, B = field.blaster;
  if (cmd.yaw !== undefined) p.yaw = cmd.yaw;
  if (cmd.pitch !== undefined) p.pitch = cmd.pitch;
  const armed = field.state === 'fight' || field.allowFire;
  p.ads = !!cmd.ads && armed;
  p.aiming = armed;
  stepBody(p, { mx: cmd.mx, mz: cmd.mz, speed: (cmd.run && !p.ads ? PLAYER.run : PLAYER.walk) * (p.ads ? ADS_SLOW : 1) }, dt, field.collider);
  if (p.fell) return recall(field);

  tickBlaster(B, dt);
  p.reloading = B.reloading > 0;
  if (cmd.reload && armed && startReload(B)) field.events.push({ type: 'reload' });
  if (cmd.fire && armed) {
    if (tryFire(B)) {
      const pose = cameraPose(p, p.yaw, p.pitch, 'walk', field.collider), aim = aimPoint(field, pose, 120), from = muzzleOf(p);
      // Something right against the muzzle (a wall the player leans on): fire along the look instead.
      const to = aim.t > 1.2 ? aim.point : { x: from.x + pose.dir.x * 30, y: from.y + pose.dir.y * 30, z: from.z + pose.dir.z * 30 };
      spawnBolt(field, from, to, 'guard', B.damage, p.ads ? BLASTER.spreadAds : BLASTER.spreadHip, BLASTER.speed, p);
      p.lastFire = field.time;
      field.dry = false;
    } else if (B.ammo <= 0 && B.reloading <= 0) {
      // Empty: say so once, and recharge.
      if (!field.dry) { field.dry = true; field.events.push({ type: 'dryFire' }); }
      if (startReload(B)) field.events.push({ type: 'reload' });
    }
  } else field.dry = false;
  if (cmd.squad) { if (!field.squadHeld) toggleSquadMode(field); field.squadHeld = true; } else field.squadHeld = false;
  if (cmd.order) squadOrder(field, cameraPose(p, p.yaw, p.pitch, 'walk', field.collider));

  if (field.time - p.lastHit > PLAYER.regenDelay && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regen * dt);
}

/** Holding use beside a downed mate brings them round: field.use = {target, progress (0..1), label, kind} while it lasts. */
function updateUse(field, cmd, dt) {
  const mate = reviveCandidate(field);
  field.useHint = mate && !cmd.use ? `Hold E: revive ${mate.name}` : null;
  if (!mate || !cmd.use) { field.use = null; return; }
  if (!field.use || field.use.target !== mate) field.use = { target: mate, progress: 0, label: `Reviving ${mate.name}`, kind: 'revive' };
  field.use.progress += dt / (field.stats.squad?.reviveTime ?? 1.5);
  if (field.use.progress >= 1) { field.use = null; revive(field, mate); }
}

/** cmd = {mx, mz, yaw, pitch, run, fire, ads, reload, squad, order, use}. Firing is ignored while calm unless `field.allowFire`. */
export function stepField(field, cmd, dt) {
  field.time += dt;
  updatePlayer(field, cmd, dt);
  updateUse(field, cmd, dt);
  updateSquad(field, dt);
  for (const e of field.entities) {
    if (e.team === 'collector') updateCollector(field, e, dt);
    else if (e.kind === 'mate') updateMate(field, e, dt);
  }
  stepBolts(field, dt);
  updateEncounter(field, dt);
  // A stunned Collector whites out where it stood for a moment, then is gone.
  if (field.entities.some((e) => !e.alive && e.team === 'collector' && field.time - e.diedAt > GONE_AFTER))
    field.entities = field.entities.filter((e) => e.alive || e.team !== 'collector' || field.time - e.diedAt <= GONE_AFTER);
  const fight = !!field.encounter || field.entities.some((e) => e.team === 'collector' && e.alive);
  field.state = fight ? 'fight' : 'calm';
  // The people near a fight duck while it lasts.
  field.alarmT -= dt;
  if (field.alarmT <= 0) {
    field.alarmT = 0.25;
    if (!fight || !field.people) { if (field.cowering.size) field.cowering = new Set(); }
    else {
      const E = field.encounter, foe = field.entities.find((e) => e.team === 'collector' && e.alive);
      field.cowering = alarmed(field.people.positions(), E?.def.at ?? foe?.pos ?? field.player.pos, ALARM_R);
    }
  }
}

export function drainEvents(field) {
  const ev = field.events;
  field.events = [];
  return ev;
}
