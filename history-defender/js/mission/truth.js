// The truth check: what is wrong with a mission record, as messages ([] when it is sound). Pure
// (it reads what it is handed). It holds the truthfulness rule by the build, not by care alone:
// tests/mission-truth.test.js runs it over the fixture and over every mission that is not a stub.
//
//   checkMission(def, {lore, worldDef, rooms, content, missions}) -> string[]
//       missions: the mission records by id (for the Vault, whose words are the five missions')
//       lore:     every world's lore ({[id]: file}, core/lore.js's loadLore()) or this world's file
//       worldDef: the world's data (docs/js/worlds/<id>.js)
//       rooms:    core/rooms.js's ROOMS (the mission's room, with its world, ground and solids)
//       content:  core/content.js's content (the guided inventions and experiments)
//
// WHAT IT HOLDS
// - Shape: exactly five anomalies; 2 or 3 sneaks; 2 or 3 encounters and then the boss, last; ids
//   unique; the first gate needs at least two finds; nothing needs more finds than there are.
// - Every anomaly's truth resolves to a lore entry of its world ('sight:<id>', 'person:<id>' or
//   'era') and carries that entry's source line word for word, and refs taken from that entry's own.
//   The same for each slip's truth, for `lost`, and for each of the casebook's sources (a source line
//   of some entry of the world).
// - Every `needs` names a lore id that has an anchor in the world (a sight with a place, a person
//   someone speaks for), so the player can really find it.
// - A sneak imitates a lore person of its world and carries that entry's role; the line that is not
//   its slip is word for word one of that person's lines; the slip line is `slip.says` exactly.
// - No slip sentence appears in any lore file (the false statement is nowhere in what is true), and
//   it appears nowhere in the record except that sneak's own slip line and `slip.says`.
// - Every position (anomalies, sneaks, encounters, rallies, rifts, the boss's posts) is inside the
//   world's bounds, not inside a solid, and can be walked to from the world's spawn.
// - The restore bench exists in that room, its piece is in the content, `from` leaves something to
//   do, and everything it needs is won back in some encounter.
import { roomCollider, groundAt, reachable } from '../core/rooms.js';
import { sentences as countSentences } from '../core/lore.js';

const KINDS = ['intruder', 'caged', 'swap', 'gone', 'wrong'];
const str = (s) => typeof s === 'string' && s.trim().length > 0;
const isObj = (o) => o != null && typeof o === 'object' && !Array.isArray(o);
const xz = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
/** Text as compared: lower case, one kind of quote, no punctuation, single spaces. */
export const plain = (t) => String(t ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** The sentences of a text, each plain (short interjections under three words are left out). */
export function slipSentences(text) {
  const parts = String(text ?? '').match(/[^.!?]+[.!?]+["'’”)]*|[^.!?]+$/g) ?? [];
  const out = parts.map(plain).filter((s) => s.split(' ').length >= 3);
  return out.length ? out : [plain(text)].filter(Boolean);
}
/** Every string in a value, with its path. */
function strings(v, path = '', out = []) {
  if (typeof v === 'string') out.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) strings(x, path ? `${path}.${k}` : k, out);
  return out;
}

function loreEntry(L, ref) {
  if (!L || !str(ref)) return null;
  if (ref === 'era') return L.era ?? null;
  const [kind, id] = ref.split(':');
  if (kind === 'sight') return L.sights?.find((s) => s.id === id) ?? null;
  if (kind === 'person') return L.people?.find((p) => p.id === id) ?? null;
  return null;
}

/**
 * The Vault's own list (a mission whose anomalies are returns and whose restore is a shutdown):
 * - Shape: eight to twelve things, all of kind 'return'; no sneaks; two or three fights and then the
 *   boss, last, held (`escapes: false`); the first fight waits for two returns or more; ids unique.
 * - Every thing has three or four choices with one `home` among them, a `clue`, a `why`, a label, and
 *   a truth that names a world, a lore entry of that world and that entry's source line.
 * - NOTHING NEW: every sentence of a `why`, a `clue`, a choice's `no` and a label's `truth` is word
 *   for word (without case or punctuation) a sentence of that world's lore or of that world's own
 *   mission record (`missions`); every year in the right choice is one that world's lore or record gives.
 * - A wrong label's `says` is nowhere in any lore, and nowhere in the record but on that label.
 * - Every place (plinths, fights, rallies, rifts, posts, stations) is in bounds, clear and can be
 *   walked to from the spawn; a rally is inside its own fight.
 * - The shutdown has two stations or more, each with its steps, and the casebook's sources are source
 *   lines of the lore, every thing's own among them, with a closing word.
 */
function checkVault(def, { lore = null, worldDef = null, rooms = null, missions = null } = {}) {
  const out = [];
  const bad = (m) => out.push(`${def?.id ?? '?'}: ${m}`);
  const allLore = lore && !Array.isArray(lore.sights) ? lore : {};
  for (const k of ['id', 'world', 'title', 'when', 'brief']) if (!str(def[k])) bad(`${k} is missing`);
  if (!Number.isInteger(def.n) || def.n < 1) bad('n is not a mission number');
  if (!Number.isFinite(def.par) || def.par <= 0) bad('par is not a time');
  const things = Array.isArray(def.anomalies) ? def.anomalies : [], encounters = Array.isArray(def.encounters) ? def.encounters : [];
  if (things.length < 8 || things.length > 12) bad(`${things.length} things to send home, not about ten`);
  if ((def.sneaks ?? []).length) bad('the Vault has no locals to imitate, so no sneaks');
  const bosses = encounters.filter((e) => e?.boss);
  if (bosses.length !== 1 || encounters[encounters.length - 1] !== bosses[0]) bad('the boss is not the one last encounter');
  const ordinary = encounters.filter((e) => !e?.boss);
  if (ordinary.length < 2 || ordinary.length > 3) bad(`${ordinary.length} encounters before the boss, not 2 or 3`);
  const seen = new Set();
  for (const x of [...things, ...encounters, ...(def.restore?.stations ?? [])]) {
    if (!str(x?.id)) bad('something has no id');
    else if (seen.has(x.id)) bad(`the id "${x.id}" is used twice`);
    else seen.add(x.id);
  }
  // What a world's own words are: its lore, and its mission's record.
  const wordsOf = new Map();
  const words = (world) => {
    if (!wordsOf.has(world)) wordsOf.set(world, [...strings(allLore[world] ?? {}), ...strings(missions?.[world] ?? {})].map(([, t]) => plain(t)));
    return wordsOf.get(world);
  };
  const said = (world, text, what) => {
    for (const m of slipSentences(text)) if (!words(world).some((t) => t.includes(m))) bad(`${what}: "${m}" is not in the lore or the record of ${world}`);
  };
  for (const [i, a] of things.entries()) {
    const what = `thing ${a?.id}`;
    if (!isObj(a)) { bad('a thing is not a record'); continue; }
    if (a.kind !== 'return') bad(`${what}: kind "${a.kind}"`);
    if (!str(a.title) || !str(a.why) || !str(a.clue)) bad(`${what}: title, why or clue is missing`);
    if ('scan' in a) bad(`${what}: has a scan switch, and the scanner shows every thing that does not belong`);
    if (!xz(a.at) || !(a.r > 0)) bad(`${what}: no place`);
    if (!Array.isArray(a.look) || a.look.length !== 3 || !a.look.every(Number.isFinite)) bad(`${what}: look is not [x, y, z]`);
    const t = a.truth, L = isObj(t) ? allLore[t.world] : null, e = L ? loreEntry(L, t.lore) : null;
    if (!isObj(t) || !str(t.world)) { bad(`${what} has no truth with a world`); continue; }
    if (!L) bad(`${what}: no lore for the world "${t.world}"`);
    else if (!e) bad(`${what}: "${t.lore}" is no lore entry of ${t.world}`);
    else if (t.source !== e.source) bad(`${what}: its source is not the source line of ${t.lore}`);
    const cs = Array.isArray(a.choices) ? a.choices : [];
    if (cs.length < 3 || cs.length > 4) bad(`${what}: ${cs.length} choices, not three or four`);
    if (new Set(cs.map((c) => c?.id)).size !== cs.length || new Set(cs.map((c) => plain(c?.text))).size !== cs.length) bad(`${what}: two choices are the same`);
    for (const c of cs) if (!str(c?.id) || !str(c?.text)) bad(`${what}: a choice without an id and words`);
    const home = cs.find((c) => c?.id === a.home);
    if (!home) bad(`${what}: its home is none of its choices`);
    else {
      if (home.no !== undefined) bad(`${what}: the right choice carries a "no"`);
      for (const y of String(home.text).match(/\d{3,4}/g) ?? []) if (!words(t.world).some((w) => w.includes(y))) bad(`${what}: the year ${y} of its home is not one ${t.world} gives`);
    }
    said(t.world, a.why, `${what}'s why`);
    said(t.world, a.clue, `${what}'s clue`);
    for (const c of cs) if (c?.no !== undefined) { if (!str(c.no)) bad(`${what}: an empty "no"`); else said(t.world, c.no, `${what}'s answer to "${c.id}"`); }
    const lb = a.label;
    if (!isObj(lb) || !str(lb.text)) { bad(`${what}: no label`); continue; }
    if (lb.wrong) {
      if (!str(lb.says) || !str(lb.truth)) { bad(`${what}: a wrong label without what it says and what is so`); continue; }
      said(t.world, lb.truth, `${what}'s label put right`);
      const mine = slipSentences(lb.says);
      for (const [id, file] of Object.entries(allLore)) for (const [path, text] of strings(file ?? {})) for (const m of mine) if (plain(text).includes(m)) bad(`${what}: its label "${m}" appears in the lore of ${id} (${path})`);
      const own = new Set([`anomalies[${i}].label.says`, `anomalies[${i}].label.text`]);
      for (const [path, text] of strings(def)) { if (own.has(path)) continue; for (const m of mine) if (plain(text).includes(m)) bad(`${what}: its label "${m}" appears again at ${path}`); }
    } else if (lb.says !== undefined || lb.truth !== undefined) bad(`${what}: a label that is right carries a correction`);
  }
  // ── Encounters ──
  for (const [i, e] of encounters.entries()) {
    const what = `encounter ${e?.id}`;
    if (!isObj(e)) { bad('an encounter is not a record'); continue; }
    if (!str(e.name)) bad(`${what}: no name`);
    if (!xz(e.at) || !(e.r > 0)) bad(`${what}: no place`);
    if (!Array.isArray(e.rally) || e.rally.length !== 3 || !e.rally.every(Number.isFinite)) bad(`${what}: rally is not [x, z, yaw]`);
    if (!Array.isArray(e.rifts) || !e.rifts.length || !e.rifts.every(xz)) bad(`${what}: no rifts`);
    if (!Array.isArray(e.waves) || !e.waves.length) bad(`${what}: no waves`);
    for (const w of e.waves ?? []) if (!isObj(w) || !((w.grunt ?? 0) + (w.sneak ?? 0) + (w.heavy ?? 0) > 0) || !(w.delay >= 0)) bad(`${what}: a wave with nobody in it, or no delay`);
    const t = e.trigger;
    if (!isObj(t) || (!Number.isFinite(t.found) && !Array.isArray(t.after))) bad(`${what}: its trigger is neither {found} nor {after}`);
    else {
      if (t.found !== undefined && (!Number.isInteger(t.found) || t.found < 2 || t.found > things.length)) bad(`${what}: it waits for ${t.found} returns`);
      for (const id of t.after ?? []) if (!encounters.slice(0, i).some((x) => x.id === id)) bad(`${what}: it comes after "${id}", which is no earlier encounter`);
    }
    if (e.boss) {
      if (!Array.isArray(e.boss.posts) || !e.boss.posts.length || !e.boss.posts.every(xz)) bad(`${what}: the boss has no posts`);
      if (e.boss.escapes !== false) bad(`${what}: at the Vault the Curator is held, and does not escape`);
      if (e.boss.hp !== undefined && !(e.boss.hp > 0)) bad(`${what}: the boss's strength is not a number`);
    }
    if (e.yields !== undefined) bad(`${what}: nothing is won back at the Vault; things are sent home from their plinths`);
  }
  // ── The shutdown ──
  const r = def.restore, stations = Array.isArray(r?.stations) ? r.stations : [];
  if (!isObj(r) || r.kind !== 'shutdown' || !str(r.title) || !str(r.brief)) bad('no shutdown with a title and a brief');
  if (stations.length < 2) bad(`${stations.length} stations: nothing to work in order`);
  for (const q of stations) {
    const what = `station ${q?.id}`;
    if (!isObj(q) || !str(q.name) || !str(q.go) || !str(q.done) || !str(q.early)) { bad(`${what}: name, go, done or early is missing`); continue; }
    if (!xz(q.at) || !(q.r > 0) || !Array.isArray(q.look) || q.look.length !== 3) bad(`${what}: no place to work it from`);
    if (!Array.isArray(q.steps) || !q.steps.length || !q.steps.every(str)) bad(`${what}: no steps`);
  }
  // ── Places ──
  const room = rooms?.[def.world] ?? null;
  if (rooms && !room) bad(`no room "${def.world}"`);
  const bounds = worldDef?.bounds ?? room?.world?.bounds ?? null, collider = room ? roomCollider(room) : null;
  const place = (p, what) => {
    if (!xz(p)) return;
    const [x, z] = p;
    if (bounds && (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1)) return bad(`${what} (${x}, ${z}) is outside the world's bounds`);
    if (!room) return;
    if (collider.blockedAt(x, groundAt(room, x, z), z, 0.32)) return bad(`${what} (${x}, ${z}) is inside something solid`);
    if (!reachable(room, { x: room.spawn.x, z: room.spawn.z }, { x, z })) bad(`${what} (${x}, ${z}) cannot be walked to from the spawn`);
  };
  for (const a of things) place(a?.at, `thing ${a?.id}`);
  for (const q of stations) place(q?.at, `station ${q?.id}`);
  for (const e of encounters) {
    place(e?.at, `encounter ${e?.id}`);
    place(e?.rally, `encounter ${e?.id}'s rally`);
    for (const p of e?.rifts ?? []) place(p, `encounter ${e?.id}'s rift`);
    for (const p of e?.boss?.posts ?? []) place(p, `encounter ${e?.id}'s boss post`);
    if (xz(e?.rally) && xz(e?.at) && Math.hypot(e.rally[0] - e.at[0], e.rally[1] - e.at[1]) > e.r) bad(`encounter ${e.id}: its rally is outside its own r`);
  }
  // ── The card of the healing, and the casebook ──
  if (!isObj(def.lost) || !str(def.lost.title) || !str(def.lost.text)) bad('nothing says what would have been lost');
  const lines = new Set(Object.values(allLore).flatMap((L) => [L?.era?.source, ...(L?.sights ?? []).map((q) => q.source), ...(L?.people ?? []).map((q) => q.source)]).filter(str));
  if (!isObj(def.casebook) || !str(def.casebook.story) || !str(def.casebook.closing)) bad('the casebook has no story and closing word');
  else if (!Array.isArray(def.casebook.sources) || !def.casebook.sources.length) bad('the casebook has no sources');
  else {
    for (const q of def.casebook.sources) if (!lines.has(q)) bad(`the casebook source "${q}" is not the source line of a lore entry`);
    for (const a of things) if (str(a?.truth?.source) && !def.casebook.sources.includes(a.truth.source)) bad(`thing ${a.id}: its source is not among the casebook's`);
  }
  return out;
}

export function checkMission(def, { lore = null, worldDef = null, rooms = null, content = null, missions = null } = {}) {
  const out = [];
  const bad = (m) => out.push(`${def?.id ?? '?'}: ${m}`);
  if (!isObj(def) || def.stub) return [`${def?.id ?? '?'}: a stub, not a mission`];
  if (def.restore?.kind === 'shutdown') return checkVault(def, { lore, worldDef, rooms, missions });
  const allLore = lore && !Array.isArray(lore.sights) ? lore : lore ? { [lore.id ?? def.world]: lore } : {};
  const L = allLore[def.world] ?? null;
  if (!L) bad(`no lore for the world "${def.world}"`);

  // ── Shape ──
  for (const k of ['id', 'world', 'title', 'when', 'brief']) if (!str(def[k])) bad(`${k} is missing`);
  if (!Number.isInteger(def.n) || def.n < 1) bad('n is not a mission number');
  if (!Number.isFinite(def.par) || def.par <= 0) bad('par is not a time');
  const anomalies = Array.isArray(def.anomalies) ? def.anomalies : [], sneaks = Array.isArray(def.sneaks) ? def.sneaks : [], encounters = Array.isArray(def.encounters) ? def.encounters : [];
  if (anomalies.length !== 5) bad(`${anomalies.length} anomalies, not exactly five`);
  if (sneaks.length < 2 || sneaks.length > 3) bad(`${sneaks.length} sneaks, not 2 or 3`);
  const bosses = encounters.filter((e) => e?.boss);
  if (bosses.length !== 1 || encounters[encounters.length - 1] !== bosses[0]) bad('the boss is not the one last encounter');
  const ordinary = encounters.filter((e) => !e?.boss);
  if (ordinary.length < 2 || ordinary.length > 3) bad(`${ordinary.length} encounters before the boss, not 2 or 3`);
  const seen = new Set();
  for (const x of [...anomalies, ...sneaks, ...encounters]) {
    if (!str(x?.id)) bad('something has no id');
    else if (seen.has(x.id)) bad(`the id "${x.id}" is used twice`);
    else seen.add(x.id);
  }

  // ── Anchors: what the player can find in this world ──
  const anchored = new Set();
  for (const s of worldDef?.lore?.sights ?? []) if (str(s?.id)) anchored.add(s.id);
  for (const p of worldDef?.lore?.people ?? []) if (str(p?.id)) anchored.add(p.id);
  for (const p of worldDef?.people ?? []) if (str(p?.talk)) anchored.add(p.talk);
  const inLore = (id) => !!L && (L.sights?.some((s) => s.id === id) || L.people?.some((p) => p.id === id));

  /** A truth ({lore, source, refs}) rests on a lore entry and carries its source line. */
  const grounded = (t, what) => {
    if (!isObj(t)) return bad(`${what} has no truth`);
    const e = loreEntry(L, t.lore);
    if (!e) return bad(`${what}: "${t.lore}" is no lore entry of ${def.world}`);
    if (t.source !== e.source) bad(`${what}: its source is not the source line of ${t.lore}`);
    if (!Array.isArray(t.refs) || !t.refs.length) bad(`${what}: no refs`);
    else for (const r of t.refs) if (!(e.refs ?? []).includes(r)) bad(`${what}: the ref "${r}" is not one of ${t.lore}'s`);
    return e;
  };

  // ── Anomalies ──
  for (const a of anomalies) {
    const what = `anomaly ${a?.id}`;
    if (!isObj(a)) { bad('an anomaly is not a record'); continue; }
    if (!KINDS.includes(a.kind)) bad(`${what}: kind "${a.kind}"`);
    if (!str(a.title) || !str(a.why) || !str(a.prop)) bad(`${what}: title, why or prop is missing`);
    if (str(a.why) && countSentences(a.why) > 3) bad(`${what}: its why runs past three sentences`);
    if ('scan' in a) bad(`${what}: has a scan switch, and the scanner shows every thing that does not belong`);
    if (!xz(a.at) || !(a.r > 0)) bad(`${what}: no place`);
    if (!Array.isArray(a.look) || a.look.length !== 3 || !a.look.every(Number.isFinite)) bad(`${what}: look is not [x, y, z]`);
    else if (xz(a.at) && Math.hypot(a.look[0] - a.at[0], a.look[2] - a.at[1]) > 12) bad(`${what}: it is looked at from more than 12 m away`);
    if (!Array.isArray(a.needs) || !a.needs.length) bad(`${what}: needs no lore, so nothing teaches it`);
    for (const id of a.needs ?? []) {
      if (!inLore(id)) bad(`${what}: needs "${id}", which is no lore entry of ${def.world}`);
      else if (worldDef && !anchored.has(id)) bad(`${what}: needs "${id}", which has no anchor in the world`);
    }
    grounded(a.truth, what);
  }

  // ── Sneaks ──
  for (const s of sneaks) {
    const what = `sneak ${s?.id}`;
    if (!isObj(s)) { bad('a sneak is not a record'); continue; }
    const person = L?.people?.find((p) => p.id === s.imitates) ?? null;
    if (!person) bad(`${what}: imitates "${s.imitates}", who is no lore person of ${def.world}`);
    else if (s.role !== person.role) bad(`${what}: its role is not the role of ${s.imitates}`);
    if (!Array.isArray(s.lines) || s.lines.length !== 2 || !s.lines.every(str)) bad(`${what}: not two lines`);
    if (s.slipAt !== 0 && s.slipAt !== 1) bad(`${what}: slipAt is not 0 or 1`);
    if (!isObj(s.slip) || !str(s.slip.says) || !str(s.slip.truth)) { bad(`${what}: no slip with says and truth`); continue; }
    if (Array.isArray(s.lines) && (s.slipAt === 0 || s.slipAt === 1)) {
      if (s.lines[s.slipAt] !== s.slip.says) bad(`${what}: its slip line is not slip.says`);
      if (person && !person.lines.includes(s.lines[1 - s.slipAt])) bad(`${what}: its true line is not word for word a line of ${s.imitates}`);
    }
    if (plain(s.slip.truth) === plain(s.slip.says)) bad(`${what}: its truth is its slip`);
    if (s.slip.lore === 'era') bad(`${what}: a slip is corrected by a sight or a person, not the era`);
    grounded(s.slip, `${what}'s slip`);
    if (!isObj(s.person) || !str(s.person.who) || !str(s.person.act) || (!xz(s.person.at) && !(Array.isArray(s.person.path) && s.person.path.length && s.person.path.every(xz)))) bad(`${what}: no person to stand in the world`);
    if (s.person?.talk !== undefined) bad(`${what}: its person carries a talk of its own`);

    // The false statement is nowhere in what is true, and nowhere else in this record.
    const mine = slipSentences(s.slip.says);
    for (const [id, file] of Object.entries(allLore)) {
      if (!file) continue;
      for (const [path, text] of strings(file)) {
        const t = plain(text);
        for (const m of mine) if (t.includes(m)) bad(`${what}: its slip "${m}" appears in the lore of ${id} (${path})`);
      }
    }
    const i = def.sneaks.indexOf(s);
    const own = new Set([`sneaks[${i}].lines[${s.slipAt}]`, `sneaks[${i}].slip.says`]);
    for (const [path, text] of strings(def)) {
      if (own.has(path)) continue;
      const t = plain(text);
      for (const m of mine) if (t.includes(m)) bad(`${what}: its slip "${m}" appears again at ${path}`);
    }
  }

  // ── Encounters ──
  const yields = new Set();
  for (const [i, e] of encounters.entries()) {
    const what = `encounter ${e?.id}`;
    if (!isObj(e)) { bad('an encounter is not a record'); continue; }
    if (!str(e.name)) bad(`${what}: no name`);
    if (!xz(e.at) || !(e.r > 0)) bad(`${what}: no place`);
    if (!Array.isArray(e.rally) || e.rally.length !== 3 || !e.rally.every(Number.isFinite)) bad(`${what}: rally is not [x, z, yaw]`);
    if (!Array.isArray(e.rifts) || !e.rifts.length || !e.rifts.every(xz)) bad(`${what}: no rifts`);
    if (!Array.isArray(e.waves) || !e.waves.length) bad(`${what}: no waves`);
    for (const w of e.waves ?? []) {
      const n = (w?.grunt ?? 0) + (w?.sneak ?? 0) + (w?.heavy ?? 0);
      if (!isObj(w) || !(n > 0 || (e.boss && i === encounters.length - 1)) || !(w.delay >= 0)) bad(`${what}: a wave with nobody in it, or no delay`);
    }
    const t = e.trigger;
    if (!isObj(t)) bad(`${what}: no trigger`);
    else if (Number.isFinite(t.found)) {
      if (!Number.isInteger(t.found) || t.found < 2 || t.found > anomalies.length) bad(`${what}: it waits for ${t.found} finds`);
    } else if (Array.isArray(t.after)) {
      for (const id of t.after) if (!encounters.slice(0, i).some((x) => x.id === id)) bad(`${what}: it comes after "${id}", which is no earlier encounter`);
    } else bad(`${what}: its trigger is neither {found} nor {after}`);
    if (e.boss) {
      if (!Array.isArray(e.boss.posts) || !e.boss.posts.length || !e.boss.posts.every(xz)) bad(`${what}: the boss has no posts`);
      if (typeof e.boss.escapes !== 'boolean') bad(`${what}: the boss neither escapes nor is held`);
    }
    if (e.yields !== undefined) {
      if (!isObj(e.yields) || !str(e.yields.id) || !str(e.yields.name)) bad(`${what}: its yield has no id and name`);
      else if (yields.has(e.yields.id)) bad(`${what}: "${e.yields.id}" is won back twice`);
      else yields.add(e.yields.id);
    }
  }
  const gates = ordinary.map((e) => e?.trigger?.found).filter(Number.isFinite);
  if (gates.length && Math.min(...gates) !== 2) bad('the first fight does not start at two finds');
  if (gates.length && Math.max(...gates) > 4) bad('a fight waits for all five finds: the boss would need every anomaly found');

  // ── Places ──
  const room = rooms?.[def.world] ?? null;
  if (rooms && !room) bad(`no room "${def.world}"`);
  const bounds = worldDef?.bounds ?? room?.world?.bounds ?? null;
  const collider = room ? roomCollider(room) : null;
  const place = (p, what) => {
    if (!xz(p)) return;
    const [x, z] = p;
    if (bounds && (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1)) return bad(`${what} (${x}, ${z}) is outside the world's bounds`);
    if (!room) return;
    const y = groundAt(room, x, z);
    if (collider.blockedAt(x, y, z, 0.32)) return bad(`${what} (${x}, ${z}) is inside something solid`);
    if (!reachable(room, { x: room.spawn.x, z: room.spawn.z }, { x, z })) bad(`${what} (${x}, ${z}) cannot be walked to from the spawn`);
  };
  for (const a of anomalies) place(a?.at, `anomaly ${a?.id}`);
  for (const s of sneaks) for (const p of s?.person?.path ?? [s?.person?.at]) place(p, `sneak ${s?.id}`);
  for (const e of encounters) {
    place(e?.at, `encounter ${e?.id}`);
    place(e?.rally, `encounter ${e?.id}'s rally`);
    for (const p of e?.rifts ?? []) place(p, `encounter ${e?.id}'s rift`);
    for (const p of e?.boss?.posts ?? []) place(p, `encounter ${e?.id}'s boss post`);
    if (xz(e?.rally) && xz(e?.at) && Math.hypot(e.rally[0] - e.at[0], e.rally[1] - e.at[1]) > e.r) bad(`encounter ${e.id}: its rally is outside its own r`);
  }

  // ── The restore job ──
  const r = def.restore;
  if (!isObj(r) || !str(r.title) || !str(r.brief)) bad('no restore job with a title and a brief');
  else {
    if (room && !(room.benches ?? []).some((b) => b.id === r.bench && !b.kind)) bad(`the restore bench "${r.bench}" is no working bench of ${def.world}`);
    const record = r.kind === 'invention' ? content?.invention?.(r.id) : r.kind === 'experiment' ? content?.experiment?.(r.id) : null;
    if (r.kind !== 'invention' && r.kind !== 'experiment') bad(`the restore job's kind is "${r.kind}"`);
    else if (content && !record) bad(`the restore piece "${r.id}" is not in the content`);
    else if (record && record.room !== def.world) bad(`the restore piece "${r.id}" belongs to ${record.room}, not ${def.world}`);
    if (!Number.isInteger(r.from) || r.from < 0) bad('the restore job has no `from`');
    else if (r.from > 0 && r.kind !== 'invention') bad('only an invention can start part-built');
    else if (record && r.from >= record.steps.length) bad(`the restore job starts at step ${r.from + 1} of ${record.steps.length}: nothing is left to do`);
    if (!Array.isArray(r.needs) || !r.needs.length) bad('the restore job needs nothing won back');
    for (const id of r.needs ?? []) if (!yields.has(id)) bad(`the restore job needs "${id}", which no encounter yields`);
  }

  // ── What would have been lost, and the casebook ──
  const sourceLines = new Set([L?.era?.source, ...(L?.sights ?? []).map((s) => s.source), ...(L?.people ?? []).map((p) => p.source)].filter(str));
  const allRefs = new Set([...(L?.era?.refs ?? []), ...(L?.sights ?? []).flatMap((s) => s.refs ?? []), ...(L?.people ?? []).flatMap((p) => p.refs ?? [])]);
  if (!isObj(def.lost) || !str(def.lost.title) || !str(def.lost.text)) bad('nothing says what would have been lost');
  else {
    if (!sourceLines.has(def.lost.source)) bad('`lost` does not carry the source line of a lore entry');
    if (!Array.isArray(def.lost.refs) || !def.lost.refs.length) bad('`lost` has no refs');
    else for (const ref of def.lost.refs) if (!allRefs.has(ref)) bad(`\`lost\`: the ref "${ref}" is in no lore entry of ${def.world}`);
  }
  if (!isObj(def.casebook) || !str(def.casebook.story)) bad('the casebook has no story');
  else if (!Array.isArray(def.casebook.sources) || !def.casebook.sources.length) bad('the casebook has no sources');
  else for (const s of def.casebook.sources) if (!sourceLines.has(s)) bad(`the casebook source "${s}" is not the source line of a lore entry`);

  return out;
}
