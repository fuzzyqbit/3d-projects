// Encounters: the fights of a mission. Collectors do not walk in from anywhere: a rift opens (1.2 s
// of warning) and one steps out, on ground it can walk from to the player. Wave follows wave as
// each is cleared, never more up at once than the mission's difficulty allows, and when the last
// is stunned the encounter is won and gives back what was stolen (`yields`). The last encounter of
// a mission has the Curator. A skirmish is the small fight round an exposed sneak. (After Boarding
// Party's objectives.js, which ran stages of a ship; here a mission's record names the encounters.)
import { yawTo } from '../core/geom.js';
import { spawnCollector, RANKS } from './collectors.js';
import { diffFor } from './difficulty.js';
import { navFor, nearestWalkable, regionAt } from './navgrid.js';

export const RIFT_LEAD = 1.2, ARRIVE_GAP = 0.45, RESET_GRACE = 3, SUMMON_REACH = 7, SKIRMISH_MORE_AFTER = 2.5;
const xz = (p) => ({ x: p[0], z: p[1] });
const alive = (field) => field.entities.filter((e) => e.team === 'collector' && e.alive);

/** The Collectors of one wave, in the order they come: grunts first, a sneak among them, heavies last. */
function waveList(w) {
  const out = [];
  for (let i = 0; i < (w.grunt ?? 0); i++) out.push('grunt');
  for (let i = 0; i < (w.sneak ?? 0); i++) out.splice(Math.min(out.length, 1 + i * 2), 0, 'sneak');
  for (let i = 0; i < (w.heavy ?? 0); i++) out.push('heavy');
  return out;
}

const fresh = (field, def, grace = 0) => ({ def, id: def.id, wave: -1, waveAt: field.time + grace + (def.waves?.[0]?.delay ?? 0), queue: [], opening: [], riftI: 0, gap: grace, boss: null, bossQueued: false, won: false, startedAt: field.time });

/**
 * Begin encounter `enc` (a mission record's encounter: {id, name, at, r, rally, rifts, waves,
 * boss?, yields?}) of mission `n`. The field is in a fight until it is won, reset or cleared.
 */
export function startEncounter(field, enc, n = field.diff?.n ?? 1) {
  field.diff = diffFor(n, { easy: field.easy });
  field.encounter = fresh(field, enc);
  field.rally = enc.rally ? { x: enc.rally[0], z: enc.rally[1], yaw: enc.rally[2] ?? 0 } : { x: field.player.pos.x, z: field.player.pos.z, yaw: field.player.yaw };
  field.state = 'fight';
  field.coverCache = null;
  return field.encounter;
}

/** A place to arrive near (x, z): ground the player can walk to, with room, not on top of anyone. */
function arrivalSpot(field, x, z, reach = 6, wide = false) {
  const nav = field.nav ?? navFor(field.room), region = regionAt(nav, field.player.pos) || 1, E = field.encounter;
  const crowd = [...field.entities.filter((e) => e.alive), ...(E ? E.opening.map((o) => ({ pos: o.at })) : [])];
  const free = (p) => p && !crowd.some((e) => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2 < 1.2 * 1.2);
  let last = null;
  for (let i = 0; i < 8; i++) {
    const a = field.rng() * Math.PI * 2, r = i === 0 ? 0 : 0.8 + field.rng() * Math.min(reach, 1.2 + i * 0.6);
    const p = nearestWalkable(nav, x + Math.cos(a) * r, z + Math.sin(a) * r, reach, region, wide);
    if (p) last = p;
    if (free(p)) return p;
  }
  return last ?? nearestWalkable(nav, x, z, 14, region, wide) ?? nearestWalkable(nav, field.player.pos.x, field.player.pos.z - 10, 12, region, wide);
}

/** Open a rift for `item` ({rank, at?: [x, z], opts?}): the arrival follows RIFT_LEAD later. */
function openRift(field, E, item) {
  const rifts = E.def.rifts?.length ? E.def.rifts : [E.def.at ?? [field.player.pos.x, field.player.pos.z - 12]];
  const near = item.at ?? rifts[E.riftI++ % rifts.length];
  const at = arrivalSpot(field, near[0], near[1], item.reach ?? 6, (RANKS[item.rank]?.radius ?? 0) > 0.45);
  if (!at) return false;
  E.opening.push({ ...item, at: { x: at.x, y: at.y, z: at.z }, t: field.time + RIFT_LEAD });
  field.events.push({ type: 'riftOpen', pos: { x: at.x, y: at.y, z: at.z } });
  return true;
}

function win(field, E) {
  E.won = true;
  field.encounter = null;
  field.state = 'calm';
  field.lastWon = E.id;
  field.events.push({ type: 'encounterWon', id: E.id, yields: E.def.yields ?? null });
}

/** Once a step: the Curator's arrival and calls, the waves, the rifts and who steps out of them, and the winning. */
export function updateEncounter(field, dt) {
  const E = field.encounter;
  if (!E || E.won) return;
  const def = E.def, waves = def.waves ?? [], up = alive(field);
  // The Curator comes first, at its first post.
  if (def.boss && !E.bossQueued) { E.bossQueued = true; E.queue.unshift({ rank: 'curator', at: def.boss.posts?.[0] ?? def.at, reach: 3, opts: { posts: def.boss.posts, escapes: def.boss.escapes !== false, hp: def.boss.hp } }); }
  // Gone (escaped or held): what is left of its company flashes out after it, and the field is won.
  if (E.boss && !E.boss.alive) {
    for (const e of up) { e.alive = false; e.diedAt = field.time; e.fled = true; field.events.push({ type: 'stunned', target: e, pos: { ...e.pos }, byPlayer: false, fled: true }); }
    E.queue.length = 0; E.opening.length = 0;
    return win(field, E);
  }
  // Its calls for help come in beside it.
  if (E.boss && E.boss.summons > 0) {
    for (let i = 0; i < E.boss.summons; i++) E.queue.push({ rank: 'grunt', at: [E.boss.pos.x, E.boss.pos.z], reach: SUMMON_REACH, aside: true });
    E.boss.summons = 0;
  }
  // The next wave, once the last is cleared (the Curator, those it called and a skirmish's few aside).
  const waveUp = up.some((e) => !e.boss && !e.aside) || E.queue.some((q) => q.rank !== 'curator' && !q.aside) || E.opening.some((q) => q.rank !== 'curator' && !q.aside);
  if (E.wave < waves.length - 1 && !waveUp) {
    if (E.waveAt === null) E.waveAt = field.time + (waves[E.wave + 1].delay ?? 0);
    if (field.time >= E.waveAt) {
      E.wave++; E.waveAt = null;
      for (const rank of waveList(waves[E.wave])) E.queue.push({ rank });
      field.events.push({ type: 'waveStart', id: E.id, index: E.wave });
    }
  }
  // Rifts open one at a time, a moment apart, and never for more than may be up at once.
  E.gap -= dt;
  if (E.queue.length && E.gap <= 0 && up.length + E.opening.length < field.diff.maxUp) {
    const item = E.queue.shift();
    if (openRift(field, E, item)) E.gap = ARRIVE_GAP;
  }
  // Out of the rift.
  for (let i = E.opening.length - 1; i >= 0; i--) {
    const o = E.opening[i];
    if (field.time < o.t) continue;
    E.opening.splice(i, 1);
    const e = spawnCollector(field, o.rank, o.at.x, o.at.z, yawTo(o.at, field.player.pos), o.opts ?? {});
    e.pos.y = o.at.y;
    if (o.aside) e.aside = true;
    if (e.boss) E.boss = e;
    field.events.push({ type: 'arrives', target: e });
  }
  const bossPending = def.boss && !E.boss;
  if (E.wave >= waves.length - 1 && !E.queue.length && !E.opening.length && !bossPending && !def.boss && !alive(field).length) win(field, E);
}

/**
 * The small fight round an exposed sneak: the false local, where it stood (`at`: [x, z]), is a
 * Collector at once (returned, so the page can put it in the person's place), and `grunts` warp in
 * beside it, and `more` after them. With another fight already on, they join it. opts: {sneak = true, grunts = 2, more = 0, id}.
 */
export function skirmish(field, at, { sneak = true, grunts = 2, more = 0, id = 'skirmish' } = {}) {
  let E = field.encounter;
  if (!E || E.won) {
    const p = field.player;
    E = startEncounter(field, { id, name: 'A Collector among the people', at, r: 26, rally: [p.pos.x, p.pos.z, p.yaw], rifts: [at], waves: [] }, field.diff?.n ?? 1);
    E.skirmish = true; E.wave = -1;
    // (`more`: that many more come for it SKIRMISH_MORE_AFTER seconds on, so it is a fight and not a flash)
    E.def.waves = more > 0 ? [{ grunt: 0 }, { grunt: more, delay: SKIRMISH_MORE_AFTER }] : [{ grunt: 0 }]; E.waveAt = field.time;
  }
  let out = null;
  if (sneak) {
    out = spawnCollector(field, 'sneak', at[0], at[1], yawTo(xz(at), field.player.pos));
    out.exposed = true; out.aside = true;
  }
  for (let i = 0; i < grunts; i++) E.queue.push({ rank: 'grunt', at, reach: 5, aside: true });
  return out;
}

/** Take every Collector, rift and bolt out of the field, stunning nobody and scoring nothing. */
function sweep(field) {
  field.entities = field.entities.filter((e) => e.team !== 'collector');
  field.bolts = [];
  field.focus = null; field.called = null;
  for (const e of field.entities) if (e.ai) e.ai.target = null;
}

/** The fight starts again from nothing (a recall): the same encounter, its first wave, after a breath. */
export function resetEncounter(field) {
  const E = field.encounter;
  sweep(field);
  if (!E) { field.state = 'calm'; return; }
  const next = fresh(field, E.def, RESET_GRACE);
  next.recalled = (E.recalled ?? 0) + 1; // each time he is pulled out of it, it comes at him a little less hard (combat/field.js damage)
  if (E.skirmish) { next.skirmish = true; next.def = { ...E.def, waves: [{ grunt: 2, sneak: 1 }] }; }
  field.encounter = next;
  field.state = 'fight';
}

/** No fight: the encounter is dropped (leaving the world, a mission abandoned). Nothing is won. */
export function clearEncounter(field) {
  sweep(field);
  field.encounter = null;
  field.state = 'calm';
  field.cowering = new Set();
}
