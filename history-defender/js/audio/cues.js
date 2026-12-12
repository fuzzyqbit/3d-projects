// Which sound each game event makes, how loud and from which side. Pure: no Web Audio here.
//
//   cueFor(event, listener?) -> {name, gain, pan, rate?} | null
//
// Events (all have a `type`):
//   the guide (core/guide.js):  stepDone {joint?, material?}, wrong, undo, skipped, finished, failedRun
//   the hands:                  pickup / place / snap {material?}
//   the lab (core/lab/lab.js):  lab {result, action?}   one of labAct's results
//                               labAction {action}       the doing: pour, heat, collect, pump...
//   the workshop's processes:   bellows, hammer {on: 'bronze'|'stone'}, pourMetal, fire, water,
//                               splash, steam, valve, quench
//   the interface:              click, portal, step
//   the fight (combat/field.js drainEvents):  FIELD_CUES, one entry for every type the field makes
//   the mission (mission/mission.js effects): MISSION_CUES, one entry for every effect
// An event with a `pos` is placed for the listener ({pos, yaw}): quieter further off, and panned.
// null means silent on purpose (a lab result where nothing visible happens is silent too); in the
// fight's and the mission's tables a type whose entry is null is silent on purpose, and a type
// with no entry at all is a mistake the tests catch.
//
// Four sounds are timed by the page, not by an event: the scanner's tick (scannerCue, by its
// strength), the alarm in headquarters (part of that room's own sound while a portal is red), and
// 'heal' and 'debrief', played when the ripple runs and when the debrief's card opens (the mission's
// `healed` and `debrief` effects arrive earlier, at the bench, while its own bell is ringing).
//
// The machine's own noise (gears, treadwheel, ropes, the engine's strokes) comes from the solver's
// moving bodies, frame by frame: createMachineEar().hear(report, parts, dt, listener).
import { falloff, panFor, rateFrom, CUE_RANGE, FIGHT_NEAR } from './mix.js';

const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const clamp01 = (x) => Math.max(0, Math.min(1, fin(x)));
const cue = (name, gain = 1, pan = 0, extra) => ({ name, gain: clamp01(gain), pan: Math.max(-1, Math.min(1, fin(pan))), ...extra });

// ── Materials ───────────────────────────────────────────────────────────────────────────────
// A part's material is free text in parts.json ("oak or elm", "cast iron; hemp packing"): the
// first word we know decides how it sounds when it is handled.
const MATERIAL_WORDS = [
  ['glass', 'glass'], ['iron', 'iron'], ['steel', 'iron'], ['lead', 'iron'], ['bronze', 'bronze'], ['brass', 'bronze'], ['soapstone', 'stone'], ['sandstone', 'stone'], ['limestone', 'stone'],
  ['copper', 'bronze'], ['tin', 'bronze'], ['stone', 'stone'], ['basalt', 'stone'], ['granite', 'stone'], ['pebble', 'stone'],
  ['brick', 'stone'], ['masonry', 'stone'], ['clay', 'clay'], ['pottery', 'clay'], ['mud', 'clay'], ['sand', 'clay'],
  ['earth', 'clay'], ['charcoal', 'clay'], ['rope', 'rope'], ['hemp', 'rope'], ['cord', 'rope'], ['flax', 'rope'],
  ['leather', 'rope'], ['hide', 'rope'], ['reed', 'rope'], ['withies', 'rope'], ['withy', 'rope'], ['cloth', 'rope'],
  ['oak', 'wood'], ['elm', 'wood'], ['ash', 'wood'], ['fir', 'wood'], ['pine', 'wood'], ['wood', 'wood'],
  ['timber', 'wood'], ['plank', 'wood'], ['beam', 'wood'], ['pole', 'wood'],
];
/** 'wood' | 'iron' | 'bronze' | 'stone' | 'clay' | 'rope' | 'glass' from a material's description. */
export function materialOf(text) {
  const s = String(text ?? '').toLowerCase();
  let best = null, at = Infinity;
  for (const [w, m] of MATERIAL_WORDS) {
    const re = new RegExp(`\\b${w}(?:s|es|en|y)?\\b`);
    const i = s.search(re);
    if (i >= 0 && i < at) { at = i; best = m; }
  }
  return best ?? 'wood';
}
const HANDLE = { wood: 'knock', iron: 'clank', bronze: 'clink', stone: 'thud', clay: 'thud', rope: 'rustle', glass: 'glassClink' };
const handled = (e) => HANDLE[e.material && HANDLE[e.material] ? e.material : materialOf(e.material)] ?? 'knock';

// ── The guide's steps: how each kind of join sounds as it is made ───────────────────────────
// (The joint names are the guide's JOINT_WORDS.)
export const JOINT_CUES = {
  fixed: 'hammerStone', 'rest-on': 'thud', hinge: 'creak', fulcrum: 'thud', bearing: 'knock', axle: 'knock',
  crank: 'knock', mesh: 'gearWood', belt: 'rustle', 'rope-attach': 'ropeCreak', 'rope-over': 'ropeCreak',
  slider: 'grind', pipe: 'clank', 'place-in': 'thud', pour: 'pour', 'heat-to': 'furnace', fill: 'water',
  operate: 'creak',
};
function stepCue(e) {
  const j = e.joint ?? e.step?.needs?.joint ?? e.needs?.joint;
  // A metal part is fixed with a hammer on metal; anything else is set fast with a mallet or a stone.
  if (j === 'fixed' && e.material) { const m = materialOf(e.material); return m === 'iron' || m === 'bronze' ? 'hammerBronze' : m === 'wood' ? 'knock' : 'hammerStone'; }
  if (j && JOINT_CUES[j]) return JOINT_CUES[j];
  return e.material ? handled(e) : 'knock';
}

// ── The lab ─────────────────────────────────────────────────────────────────────────────────
// By the lab's cue (core/lab/lab.js CUE_KINDS), then by the result's kind.
export const LAB_CUES = {
  bubbles: 'fizz', spring: 'airIn', hiss: 'gasHiss',
  drip: 'drip', crumble: 'grit', calx: 'grit', powder: 'grit', frost: 'frost', snow: 'frost', mist: 'gasHiss', globules: 'drip',
  milky: 'swirl', brown: 'swirl', violet: 'swirl', smoke: 'ember',
  burn: 'flame', flare: 'flare', out: 'puff', glow: 'ember',
  pop: 'pop', bang: 'bang', dew: 'bang',
  clear: 'swirl', weighed: 'balance', lines: 'shutter',
  table: 'click', gap: 'click', row: 'click', placed: 'glassClink',
  fumes: 'gasHiss', 'flame-colour': 'flame', indicator: 'swirl', hot: 'sizzle', cold: 'frost', precipitate: 'swirl',
  amalgam: 'swirl', dissolve: 'swirl', crust: 'grit', tarnish: 'swirl', crackle: 'crackle', settle: 'grit',
  'goes-out': 'puff', 'keeps-glowing': 'ember', 'smoky-flame': 'flame', 'fumes-powder': 'gasHiss', steamy: 'sizzle',
  smell: 'swirl', yellows: 'swirl',
};
export const RESULT_KIND_CUES = { gas: 'fizz', solid: 'grit', colour: 'swirl', flame: 'flame', explosion: 'bang', spark: 'spark', mass: 'balance', spectrum: 'shutter', heat: 'flame' };
// The apparatus outcomes (lab.js APPARATUS_KINDS and the overlay's own): by cue, then by apparatus.
export const APPARATUS_CUES = {
  'jar-charged': 'crackle', shock: 'spark', 'small-shock': 'spark', 'arm-shock': 'spark', 'keeps-going': 'spark',
  sparks: 'crackle', 'sky-sparks': 'spark', 'sky-jar': 'crackle', 'purple-glow': 'buzz',
  band: 'shutter', white: 'shutter', colours: 'shutter', 'dark-lines': 'shutter', 'many-lines': 'shutter',
  'bladder-swells': 'pump', 'candle-out': 'puff', 'watch-silent': 'pump', 'mercury-falls': 'pump',
  'air-in': 'airIn', 'watch-heard': 'watch', 'mercury-rises': 'airIn',
  holds: 'clank', drops: 'thud', 'needle-swings': 'click', 'needle-north': 'click', 'steel-keeps': 'clank',
  pull: 'click', repel: 'click', attract: 'click', 'charged-glass': 'rustle', 'charged-resin': 'rustle',
};
export const APPARATUS_DEFAULT = {
  'boyle-air-pump': 'pump', 'newton-prism': 'shutter', 'wollaston-slit': 'shutter', 'electromagnet-bench': 'buzz',
  'voltaic-pile': 'spark', 'leyden-experiment': 'crackle', 'hauksbee-globe': 'crackle', 'marly-rod': 'spark',
  'florentine-thermometer': 'glassClink', 'fahrenheit-thermometer': 'glassClink', 'celsius-thermometer': 'glassClink',
  'black-globes': 'swirl', 'paddle-wheel': 'water', 'dufay-rods': 'rustle', 'gray-line': 'click',
};
const SIZE_GAIN = { small: 0.55, medium: 0.7, large: 1 };

function labResultCue(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.kind === 'none' && !r.apparatus) return r.cue && LAB_CUES[r.cue] ? cue(LAB_CUES[r.cue], 0.5) : null; // nothing visible happens: nothing heard
  if (r.apparatus) {
    const name = APPARATUS_CUES[r.cue] ?? (r.kind === 'spark' ? 'spark' : r.kind === 'spectrum' ? 'shutter' : null) ?? APPARATUS_DEFAULT[r.apparatus] ?? 'click';
    return cue(name, name === 'spark' && /shock/.test(r.cue ?? '') ? 0.8 : 0.7);
  }
  if (r.kind === 'explosion') {
    const size = r.size ?? 'medium';
    return cue(size === 'small' ? 'pop' : 'bang', SIZE_GAIN[size] ?? 0.7);
  }
  if (r.kind === 'heat' && !r.cue) return fin(r.temp) >= fin(r.from) ? cue('flame', 0.5) : cue('glassClink', 0.4);
  if (r.kind === 'gas') {
    // Fizz faster for more gas: a litre or so is a brisk effervescence.
    const rate = rateFrom(fin(r.litres, 0.3), 1.2);
    const name = r.cue && LAB_CUES[r.cue] && r.cue !== 'bubbles' ? LAB_CUES[r.cue] : 'fizz';
    return cue(name, 0.45 + 0.4 * rate, 0, { rate: Math.max(0.15, rate) });
  }
  if (r.kind === 'flame' && r.out) return cue('puff', 0.6);
  const name = (r.cue && LAB_CUES[r.cue]) || RESULT_KIND_CUES[r.kind];
  return name ? cue(name, 0.65) : null;
}

const ACTION_CUES = {
  pour: 'pour', add: 'pour', heat: 'flame', cool: 'glassClink', collect: 'bubbles', 'test-splint': 'flame',
  'test-flame': 'flame', spark: 'spark', electrolyse: 'clink', weigh: 'balance', pump: 'pump', prism: 'shutter',
  squeeze: 'creak', release: 'airIn', set: 'click', use: 'click', place: 'glassClink',
};
function labActionCue(a) {
  if (!a || typeof a !== 'object') return null;
  const k = a.kind ?? a.type;
  if (k === 'use' && APPARATUS_DEFAULT[a.apparatus]) return cue(APPARATUS_DEFAULT[a.apparatus], 0.6);
  if ((k === 'heat' || k === 'setTemp') && fin(a.temp, 100) < 30) return cue('glassClink', 0.4);
  if (k === 'collect') return cue('bubbles', 0.6, 0, { rate: 0.5 });
  if (k === 'test-splint') return cue('flame', 0.35);
  const name = ACTION_CUES[k];
  return name ? cue(name, 0.6) : null;
}

/** All the cues for one labAct outcome ({results, notes}), the action's own first; distinct names, at most four. */
export function labCues(out, action) {
  const list = [];
  const a = action ? labActionCue(action) : null;
  if (a) list.push(a);
  for (const r of out?.results ?? []) {
    const c = labResultCue(r);
    if (c && !list.some((x) => x.name === c.name)) list.push(c);
  }
  return list.slice(0, 4);
}

// ── Everything else ─────────────────────────────────────────────────────────────────────────
const PROCESS = {
  bellows: () => cue('bellows', 0.8),
  hammer: (e) => cue(e.on === 'stone' || materialOf(e.on) === 'stone' ? 'hammerStone' : 'hammerBronze', 0.9),
  pourMetal: () => cue('pourMetal', 0.8),
  fire: (e) => cue('furnace', 0.4 + 0.5 * clamp01(e.level ?? 0.6)),
  water: () => cue('water', 0.7),
  splash: () => cue('splash', 0.7),
  steam: () => cue('steamHiss', 0.7),
  valve: () => cue('valve', 0.8),
  quench: () => cue('sizzle', 0.9),
};

export const EVENT_CUES = {
  stepDone: (e) => cue(stepCue(e), 0.75),
  wrong: () => cue('wrong', 0.6),
  undo: () => cue('undo', 0.55),
  skipped: () => cue('click', 0.5),
  finished: () => cue('finished', 0.75),
  failedRun: () => cue('failed', 0.7),
  pickup: (e) => cue(handled(e), 0.45),
  place: (e) => cue(handled(e), 0.7),
  snap: (e) => cue(e.material ? handled(e) : 'knock', 0.6),
  lab: (e) => labResultCue(e.result),
  labAction: (e) => labActionCue(e.action),
  click: () => cue('click', 0.6),
  portal: () => cue('portal', 0.8),
  step: () => cue('step', 0.35),
  ...PROCESS,
};
// ── The fight and the mission ───────────────────────────────────────────────────────────────
// `ear`: heard in the agent's own ear or hand (the radio, his blaster, a card's chime): no side, no distance.
const ear = (name, gain, extra) => ({ ...cue(name, gain, 0, extra), here: true });

/** Every event the field makes (combat/*.js): its sound, or null where it is silent on purpose. */
export const FIELD_CUES = {
  // The agent's blaster, a squadmate's, a Collector's lance (a heavy's is the same weapon, heavier).
  shot: (e) => (e.team === 'guard'
    ? (e.owner?.kind === 'player' ? ear('guardShot', 0.85) : cue('mateShot', 0.6))
    : cue('lanceShot', e.heavy ? 0.85 : 0.6, 0, e.heavy ? { heavy: true } : undefined)),
  boltHitEntity: () => cue('impact', 0.6),
  boltHitWall: () => cue('impact', 0.45),
  boltHitGround: () => cue('groundHit', 0.45),
  shieldBlock: () => cue('shieldBlock', 0.7),
  // A bolt that met one of the people: a soft ripple, nothing struck (nobody is hurt).
  bystanderBrushed: () => cue('bystanderRipple', 0.5),
  // Only the agent's own: a Collector's or a mate's is the impact on them.
  hurt: (e) => (e.target?.kind === 'player' ? ear('hurt', 0.45 + 0.5 * clamp01(fin(e.amount) / 40)) : null),
  // Flashed out to their own time; those swept off with the Curator go quietly.
  stunned: (e) => cue('stunOut', e.fled ? 0.3 : 0.75),
  down: () => ear('down', 0.7),
  revived: () => ear('revived', 0.6),
  recalled: () => ear('recall', 0.8),
  riftOpen: (e) => (e.blink ? cue('curatorBlink', 0.7) : cue('riftOpen', 0.6)),
  arrives: null, // the rift it steps out of is heard
  waveStart: null, // the fight's bed (sound.js) is what a fight beginning sounds like
  encounterWon: null, // the bed dies away; what was won back rings as the mission's `yield`
  bossPhase: null, // its calls are the rifts that answer
  bossEscapes: () => cue('curatorEscape', 0.9),
  bossCaptured: () => ear('yield', 0.8),
  callout: () => ear('radio', 0.5),
  message: null, // a line on the HUD; the order or the fall it tells of has its own sound
  squadOrder: () => ear('radio', 0.4),
  reload: () => ear('recharge', 0.5),
  dryFire: () => ear('click', 0.3),
};

/** Every effect the mission engine gives (mission/mission.js): its sound, or null where it is silent on purpose. */
export const MISSION_CUES = {
  act: null,
  objective: null,
  found: () => ear('found', 0.7),
  // A real sight called out: the soft "not that" (quieter when its card is only shown again, uncharged).
  wrongMark: (e) => ear('wrongCall', e.charged === false ? 0.3 : 0.6),
  wrongAccusation: () => ear('wrongCall', 0.65),
  exposed: () => ear('exposed', 0.8),
  startEncounter: null, // the fight's bed
  yield: () => ear('yield', 0.7),
  hint: () => ear('radio', 0.35),
  corrections: null,
  // The Vault's own. A thing sent home: the chime of something won back (the flash itself is seen,
  // and the engine's rising note is its room's). A wrong choice: the soft "not that", as a wrong call.
  returned: () => ear('yield', 0.7),
  wrongReturn: (e) => ear('wrongCall', e.charged === false ? 0.3 : 0.6),
  // The engine's stations: a step is the interface's click, a station done the find's chime, one
  // worked out of order the soft "not that".
  stationStep: () => ear('click', 0.5),
  stationDone: () => ear('found', 0.7),
  stationWrong: () => ear('wrongCall', 0.45),
  healed: null, // heard when the ripple runs: the page plays 'heal' then
  debrief: null, // and 'debrief' when its card opens
  save: null,
};

/** The sounds this game adds to the bench's and the worlds': the fight's, the mission's, headquarters'. */
export const COMBAT_SOUNDS = [
  'guardShot', 'mateShot', 'lanceShot', 'impact', 'groundHit', 'stunOut', 'shieldBlock', 'bystanderRipple', 'hurt', 'down', 'revived',
  'recall', 'riftOpen', 'curatorBlink', 'curatorEscape', 'scannerTick', 'found', 'wrongCall', 'exposed', 'yield', 'heal', 'debrief',
  'portalAlarm', 'radio', 'recharge', 'shimmer',
];

/** The scanner's tick at a strength 0..1 (higher and a little louder the nearer), or null with nothing near. */
export function scannerCue(strength) {
  const k = clamp01(strength);
  return k < 0.03 ? null : cue('scannerTick', 0.2 + 0.3 * k, 0, { rate: k });
}

/** The guide's own event types (core/guide.js): every one of them makes a sound. */
export const GUIDE_EVENTS = ['stepDone', 'wrong', 'undo', 'skipped', 'finished', 'failedRun'];

/** listener = {pos, yaw}. A named sound at a point: how loud and from which side, or null out of range. */
export function placeCue(c, pos, listener, near = 2, far = 30) {
  if (!c) return null;
  if (!pos || !listener?.pos) return c;
  const dx = fin(pos.x) - fin(listener.pos.x), dz = fin(pos.z) - fin(listener.pos.z), dy = fin(pos.y) - fin(listener.pos.y);
  const d = Math.hypot(dx, dy, dz);
  const g = falloff(d, near, far);
  if (g <= 0.001) return null;
  return { ...c, gain: clamp01(c.gain * g), pan: panFor(dx, dz, listener.yaw) };
}

/** The sound for a game event (see the top of this file), or null. Never NaN. */
export function cueFor(event, listener) {
  if (!event || typeof event !== 'object') return null;
  if (typeof event.name === 'string' && event.type == null) return cue(event.name, event.gain ?? 1, event.pan ?? 0, event.rate != null ? { rate: clamp01(event.rate) } : undefined);
  const f = EVENT_CUES[event.type] ?? FIELD_CUES[event.type] ?? MISSION_CUES[event.type];
  const c = f ? f(event) : null;
  if (!c) return null;
  if (event.gain != null) c.gain = clamp01(c.gain * fin(event.gain, 1));
  if (c.here) { delete c.here; return c; }
  // The fight's sounds carry across open country; a fall or a rising is placed where its subject is.
  const far = CUE_RANGE[c.name];
  return far ? placeCue(c, event.pos ?? event.target?.pos, listener, FIGHT_NEAR, far) : placeCue(c, event.pos, listener);
}

// ── The machine: the solver's moving bodies, heard ──────────────────────────────────────────
// Gears clack once a tooth (capped, beyond that it is a rattle at the cap), a treadwheel's walker
// steps every 0.35 m of rim, a water wheel splashes as its paddles dip, a millstone grinds, a
// turning axle creaks now and then under load, ropes creak as their pull changes or they are
// hauled, and an engine's piston clanks its valve as steam is let in and thumps at the end of
// each power stroke. A new jam, slip, broken rope or tipped frame is heard once.
const TICKS_MAX = 14; // clacks a second from one gear, at most
const TREAD_STEP_M = 0.35, HAUL_CREAK_M = 0.6;
const kindOf = (p) => p?.def?.kind ?? p?.kind ?? p?.mech?.kind;
const defOf = (p) => p?.def ?? p?.mech ?? p;

export function createMachineEar({ random = Math.random } = {}) {
  let acc = new Map(), ropes = new Map(), phases = new Map(), problems = new Set(), dirs = new Map();
  const reset = () => { acc = new Map(); ropes = new Map(); phases = new Map(); problems = new Set(); dirs = new Map(); };
  return {
    reset,
    /**
     * report: solve()'s result. parts: a Map or object of part id -> its def (or {def}).
     * Returns this frame's cues (placed for the listener when given), loudest first, at most six.
     */
    hear(report, parts, dt, listener) {
      const out = [];
      dt = Math.max(0, Math.min(0.25, fin(dt)));
      if (!report || !report.bodies) return out;
      const get = (id) => (parts instanceof Map ? parts.get(id) : parts?.[id]);
      const put = (c, pos) => { const p = placeCue(c, pos, listener); if (p && p.gain > 0.01) out.push(p); };
      for (const [id, b] of Object.entries(report.bodies)) {
        const p = get(id), def = defOf(p), kind = kindOf(p);
        if (!def || !b) continue;
        const w = Math.abs(fin(b.omega));
        const a = acc.get(id) ?? 0;
        if (b.motion === 'rotate' && w > 0.05) {
          const rev = w / (2 * Math.PI);
          if (kind === 'gear' || kind === 'worm' || kind === 'rack') {
            const teeth = Math.max(4, fin(def.teeth, kind === 'worm' ? 1 : 12));
            const rate = Math.min(TICKS_MAX, rev * teeth);
            const next = a + rate * dt;
            if (next >= 1) put(cue(materialOf(def.material) === 'iron' ? 'gearIron' : 'gearWood', 0.25 + 0.35 * Math.min(1, rate / TICKS_MAX), 0), b.pos);
            acc.set(id, next % 1);
          } else if (kind === 'treadwheel') {
            const next = a + w * fin(def.radius_m, 2) * dt;
            if (next >= TREAD_STEP_M) put(cue('treadStep', 0.55), b.pos);
            acc.set(id, next % TREAD_STEP_M);
          } else if (kind === 'waterwheel') {
            const next = a + rev * 8 * dt; // eight paddles or buckets dip a turn
            if (next >= 1) put(cue('splash', 0.25 + 0.3 * Math.min(1, rev)), b.pos);
            acc.set(id, next % 1);
          } else if (kind === 'millstone') {
            const next = a + dt / 0.9;
            if (next >= 1) put(cue('grind', 0.3 + 0.4 * Math.min(1, rev)), b.pos);
            acc.set(id, next % 1);
          } else if (kind === 'axle' || kind === 'wheel' || kind === 'pulley' || kind === 'screw' || kind === 'beam' || kind === 'lever') {
            const load = Math.min(1, Math.abs(fin(b.force)) / 2000);
            if (random() < dt * (0.15 + 0.5 * load) * Math.min(1, w)) put(cue('creak', 0.25 + 0.35 * load), b.pos);
          }
        }
        if (b.motion === 'linear' && (kind === 'pump' || kind === 'piston' || kind === 'rod' || kind === 'rods')) {
          // The bucket's valve claps at each reversal of the stroke.
          const v = fin(b.vel?.y) || fin(b.vel?.x) || fin(b.vel?.z);
          const dir = Math.abs(v) > 0.01 ? Math.sign(v) : dirs.get(id) ?? 0;
          const was = dirs.get(id);
          if (was && dir && dir !== was && kind === 'pump') put(cue('valve', 0.5), b.pos);
          dirs.set(id, dir);
        }
      }
      // Ropes: a creak as the pull changes sharply or the rope is hauled through the sheaves.
      for (const [id, r] of Object.entries(report.ropes ?? {})) {
        const was = ropes.get(id) ?? { T: 0, hauled: 0, broken: false };
        const T = Math.max(0, fin(r.tension_N));
        const pos = report.bodies[id]?.pos ?? r.points?.[0];
        if (r.broken && !was.broken) put(cue('snap', 0.9), pos);
        else if (Math.abs(T - was.T) > Math.max(60, 0.25 * was.T) && T > 40) put(cue('ropeCreak', 0.3 + 0.4 * Math.min(1, T / 3000)), pos);
        const hauled = was.hauled + Math.abs(fin(r.hauled_m_s)) * dt;
        if (hauled >= HAUL_CREAK_M && r.taut) put(cue('ropeCreak', 0.35), pos);
        ropes.set(id, { T, hauled: hauled % HAUL_CREAK_M, broken: !!r.broken });
      }
      // The engine: steam let in (the regulator's clank and a hiss), the power stroke's end (a thump).
      (report.sources ?? []).forEach((s, i) => {
        if (s.kind !== 'steam') return;
        const key = `${s.at ?? i}`, was = phases.get(key);
        const pos = report.bodies[s.at]?.pos;
        if (was && s.phase !== was) {
          if (s.phase === 'admit') { put(cue('valve', 0.7), pos); put(cue('steamHiss', 0.55), pos); }
          if (s.phase === 'wait') put(cue('piston', 0.85), pos);
        }
        phases.set(key, s.phase);
      });
      // Trouble, heard once when it starts.
      const now = new Set();
      for (const pr of report.problems ?? []) {
        const key = `${pr.kind}|${[...(pr.partIds ?? [])].sort().join(',')}`;
        now.add(key);
        if (problems.has(key)) continue;
        const pos = report.bodies[pr.partIds?.[0]]?.pos;
        const name = { jam: 'jam', stall: 'creak', slip: 'ropeCreak', slack: null, unsupported: 'thud', overload: 'creak', tip: 'thud' }[pr.kind];
        if (name) put(cue(name, 0.8), pos);
      }
      problems = now;
      out.sort((x, y) => y.gain - x.gain);
      return out.slice(0, 6);
    },
  };
}
