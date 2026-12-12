// Era lore: in each world the player can walk up to a person and press E to hear a line or two about
// their work and life, or walk up to a sight (a landmark, a building, a machine at work) and press E
// to read a short blurb, with a line on how we know. What has been found is kept in the save
// (progress.lore) and listed in the notebook, world by world ("What I learned on the Nile").
// Pure: no drawing. ui/lore.js draws the card, the prompt and the markers; main.js wires them.
//
// THE CONTENT, one file per world: docs/data/lore/<id>.json
//   { id, era: {name, in, summary, source, refs},
//     sights: [{id, title, text, source, certainty, refs, place?, hint?}],
//     people: [{id, role, lines: [first, second?], source, certainty, refs, fits?}] }
// Every fact comes from the fact-checked research (refs name where); people's lines are invented
// speech for a typical person of the time and say only what the research supports.
//
// THE ANCHORS, in a world's own data (docs/js/worlds/<id>.js), so a world can take its lore a few
// lines at a time and a world with none simply has nothing to find:
//   lore: {
//     sights: [{id, x, z, r?, at?: [x, y, z] | [x, z]}],   stand within r (3.5 m) of (x, z); `at` is
//                                                          what he looks at and the marker's place
//                                                          (default: (x, z), 1.8 m above the ground)
//     people: [{id, act?, item?, who?, team?, near?: [x, z, r]}],  every background person who
//                                                          matches says this role's lines
//   }
// and a person in the world's `people` may carry `talk: '<lore person id>'` itself, which wins.
// The anchoring rules, in full, are in docs/superpowers/plans/2026-11-28-worlds.md ("Attaching lore").

/** The worlds that have lore, in the notebook's order. */
export const LORE_ROOMS = Object.freeze(['smithy', 'nile', 'classical', 'lab1660', 'lab1700', 'lab1800', 'steam']);
export const CERTAINTY = Object.freeze(['high', 'medium', 'low']);
/** How close one must stand: to a sight's anchor (its own r, or this) and to a person. */
export const SIGHT_REACH = 3.5, PERSON_REACH = 2.6;
const FACING = Math.cos((75 * Math.PI) / 180), BESIDE = 1.2;

const isObj = (o) => o != null && typeof o === 'object' && !Array.isArray(o);
const str = (s) => typeof s === 'string' && s.trim().length > 0;
/** Sentences in a line of text (a rough count: full stops, question and exclamation marks ending a word). */
export const sentences = (t) => (String(t).match(/[^.!?]+[.!?]+["'’”)]*(?=\s|$)/g) ?? []).length;

// ── Loading ──────────────────────────────────────────────────────────────────────────────────────

async function readLore(id) {
  const url = new URL(`../../data/lore/${id}.json`, import.meta.url);
  if (typeof window === 'undefined' && url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    try { return JSON.parse(await readFile(url, 'utf8')); } catch { return null; }
  }
  try { const res = await fetch(url); return res.ok ? await res.json() : null; } catch { return null; }
}
let cached = null;
/** Every world's lore: {[id]: file | null}. A missing or unreadable file is null (that world has none). */
export async function loadLore({ reload = false } = {}) {
  if (cached && !reload) return cached;
  const files = await Promise.all(LORE_ROOMS.map(readLore));
  cached = Object.fromEntries(LORE_ROOMS.map((id, i) => [id, files[i] && checkLore(files[i]).length === 0 ? files[i] : files[i] ? (console.warn?.(`lore ${id}:`, checkLore(files[i])), files[i]) : null]));
  return cached;
}

/** What is wrong with a lore file, as messages ([] when it is sound). */
export function checkLore(L) {
  const out = [];
  if (!isObj(L)) return ['not an object'];
  if (!isObj(L.era) || !str(L.era.summary) || !str(L.era.in) || !str(L.era.source)) out.push('era: needs summary, in and source');
  const seen = new Set();
  const common = (e, where) => {
    if (!str(e.id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id)) out.push(`${where}: id "${e.id}" is not kebab-case`);
    if (seen.has(e.id)) out.push(`${where}: id "${e.id}" used twice`);
    seen.add(e.id);
    if (!str(e.source)) out.push(`${where}: no source line`);
    else if (e.source.length > 200) out.push(`${where}: source line too long`);
    if (!Array.isArray(e.refs) || !e.refs.length || !e.refs.every(str)) out.push(`${where}: no research refs`);
    if (!CERTAINTY.includes(e.certainty)) out.push(`${where}: certainty "${e.certainty}" is not high, medium or low`);
  };
  for (const [i, s] of (L.sights ?? []).entries()) {
    const where = `sight ${s?.id ?? i}`;
    if (!isObj(s)) { out.push(`${where}: not an object`); continue; }
    common(s, where);
    if (!str(s.title)) out.push(`${where}: no title`);
    if (!str(s.text)) out.push(`${where}: no text`);
    else {
      const n = sentences(s.text);
      if (n < 2 || n > 4) out.push(`${where}: ${n} sentences (2 to 4)`);
      if (s.text.length > 520) out.push(`${where}: text too long (${s.text.length})`);
    }
  }
  for (const [i, p] of (L.people ?? []).entries()) {
    const where = `person ${p?.id ?? i}`;
    if (!isObj(p)) { out.push(`${where}: not an object`); continue; }
    common(p, where);
    if (!str(p.role)) out.push(`${where}: no role`);
    if (!Array.isArray(p.lines) || !p.lines.length) { out.push(`${where}: no lines`); continue; }
    if (p.lines.length > 2) out.push(`${where}: more than two lines`);
    for (const l of p.lines) {
      const n = sentences(l);
      if (!str(l) || n < 1 || n > 3) out.push(`${where}: a line of ${n} sentences (1 to 3)`);
      else if (l.length > 300) out.push(`${where}: a line too long (${l.length})`);
    }
  }
  if (!Array.isArray(L.sights) || !Array.isArray(L.people)) out.push('needs sights and people lists');
  return out;
}

/** "a reaper" → "the reaper", for "talk to the reaper". */
export function theRole(role) {
  const r = String(role ?? '').trim();
  if (!r) return 'them';
  return r.replace(/^(a|an)\s+/i, 'the ');
}

// ── Anchors ──────────────────────────────────────────────────────────────────────────────────────

/** A room's lore anchors, read from its world's data: {sights: [{id, x, z, r, at}], people: [match]}. */
export function loreAnchors(room) {
  const def = room?.world?.def, L = def?.lore;
  const ground = room?.world?.ground;
  const h = (x, z) => (ground ? ground.heightAt(x, z) : 0);
  const sights = (Array.isArray(L?.sights) ? L.sights : []).filter((s) => isObj(s) && str(s.id) && Number.isFinite(s.x) && Number.isFinite(s.z)).map((s) => {
    const a = Array.isArray(s.at) ? s.at : null;
    const at = a?.length === 3 ? { x: a[0], y: a[1], z: a[2] } : a?.length === 2 ? { x: a[0], y: h(a[0], a[1]) + 1.8, z: a[1] } : { x: s.x, y: h(s.x, s.z) + 1.8, z: s.z };
    return { kind: 'sight', id: s.id, x: s.x, z: s.z, r: s.r ?? SIGHT_REACH, at };
  });
  const people = (Array.isArray(L?.people) ? L.people : []).filter((p) => isObj(p) && str(p.id)).map((p) => ({ ...p }));
  // People who carry their own `talk` anchor their role too.
  for (const d of def?.people ?? []) if (str(d?.talk) && !people.some((p) => p.id === d.talk)) people.push({ id: d.talk, own: true });
  return { sights, people };
}

/**
 * Everyone a world's people list puts in it, in the order render/world-kit/people.js makes them:
 * [{i, who, act, item, team, talk}]. A team ({team: 'sledge', n}) is n haulers, a man pouring water
 * before the runners and an overseer with a staff.
 */
export function rosterOf(defs = []) {
  const out = [];
  for (const d of defs ?? []) {
    if (!isObj(d)) continue;
    if (d.team) {
      const n = d.n ?? 6;
      for (let k = 0; k < n; k++) out.push({ who: 'man', act: 'haul', item: null, team: true, talk: null, at: null });
      out.push({ who: 'man', act: 'pour', item: 'pot', team: true, talk: null, at: null });
      out.push({ who: 'man', act: 'walk', item: 'staff', team: true, talk: null, at: null });
      continue;
    }
    out.push({ who: d.who ?? 'man', act: d.act ?? 'stand', item: d.item ?? null, team: false, talk: str(d.talk) ? d.talk : null, at: d.at ?? d.path?.[0] ?? null });
  }
  return out.map((p, i) => ({ i, ...p }));
}

/** Who says which role's lines: Map(roster index → lore person id). The first matching anchor wins. */
export function matchRoster(roster, people) {
  const m = new Map();
  for (const r of roster) {
    if (r.talk) { m.set(r.i, r.talk); continue; }
    const hit = people.find((p) => !p.own
      && (p.act === undefined || p.act === r.act)
      && (p.item === undefined || (p.item ?? null) === r.item)
      && (p.who === undefined || p.who === r.who)
      && (p.team === undefined || !!p.team === !!r.team)
      && (!Array.isArray(p.near) || !r.at || Math.hypot(r.at[0] - p.near[0], r.at[1] - p.near[1]) <= (p.near[2] ?? 10)));
    if (hit) m.set(r.i, hit.id);
  }
  return m;
}

// ── Reach ────────────────────────────────────────────────────────────────────────────────────────

/**
 * What E would talk to or read from where the walker stands, or null. candidates: [{kind: 'sight' |
 * 'person', id, x, z, r, at: {x, y, z}, ...}]. A bench in reach (opts.bench) takes E first. A
 * candidate counts when he stands within its r of (x, z) and faces its `at` (within 75 degrees), or
 * stands right beside it. Of several, the nearest and most nearly ahead wins; a person beats a sight
 * at the same place (he is the one in front of you).
 */
export function loreTarget({ pos, yaw }, candidates, { bench = null } = {}) {
  if (bench || !candidates?.length) return null;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bs = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(pos.x - c.x, pos.z - c.z), r = c.r ?? (c.kind === 'person' ? PERSON_REACH : SIGHT_REACH);
    if (d > r) continue;
    const ax = (c.at?.x ?? c.x) - pos.x, az = (c.at?.z ?? c.z) - pos.z, al = Math.hypot(ax, az);
    const cos = al < 1e-6 ? 1 : (ax * fx + az * fz) / al;
    if (cos < FACING && d > BESIDE) continue;
    const score = d / r + (1 - cos) * 0.9 - (c.kind === 'person' ? 0.25 : 0);
    if (score < bs) { bs = score; best = c; }
  }
  return best;
}

// ── What has been found (progress.lore: {[room]: [ids]}) ─────────────────────────────────────────

/** Note an entry found. Returns true the first time. */
export function markFound(progress, room, id) {
  if (!str(room) || !str(id)) return false;
  progress.lore ??= {};
  const list = (progress.lore[room] ??= []);
  if (list.includes(id)) return false;
  list.push(id);
  return true;
}
export const isFound = (progress, room, id) => !!progress?.lore?.[room]?.includes(id);

/** The entries a room's anchors make findable: the sights with a place and the roles someone says. */
export function findable(L, anchors) {
  if (!L || !anchors) return [];
  const s = new Set(anchors.sights.map((a) => a.id)), p = new Set(anchors.people.map((a) => a.id));
  return [...L.sights.filter((e) => s.has(e.id)).map((e) => ({ kind: 'sight', e })), ...L.people.filter((e) => p.has(e.id)).map((e) => ({ kind: 'person', e }))];
}
/** {found, total}: of what can be found in this world. */
export function loreTally(progress, L, anchors) {
  const all = findable(L, anchors);
  const room = L?.id;
  return { found: all.filter(({ e }) => isFound(progress, room, e.id)).length, total: all.length };
}

/** The save's lore made sound: {[room]: [unique string ids]}. */
export function cleanLore(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [room, ids] of Object.entries(raw)) {
    if (!str(room) || !Array.isArray(ids)) continue;
    const list = [...new Set(ids.filter((x) => str(x)).map((x) => x.slice(0, 80)))].slice(0, 400);
    if (list.length) out[room] = list;
  }
  return out;
}
