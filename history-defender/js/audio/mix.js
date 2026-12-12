// The pure parts of the sound (after Boarding Party's mix.js): how loud from how far, how many of
// one sound may ring at once, and how much each room rings. No Web Audio here, so all of it is
// testable in node.

const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Gain 0..1 for a sound `d` metres away: full inside `near`, silent past `far`, a squared ramp between. */
export function falloff(d, near = 2, far = 30) {
  d = fin(d, 0);
  if (d <= near) return 1;
  if (!(far > near) || d >= far) return 0;
  const k = 1 - (d - near) / (far - near);
  return k * k;
}

/** -1 (left) .. 1 (right) for a sound at (dx, dz) from a listener facing `yaw` (0 faces -z). */
export function panFor(dx, dz, yaw = 0) {
  dx = fin(dx); dz = fin(dz); yaw = fin(yaw);
  const d = Math.hypot(dx, dz);
  if (d < 0.5) return 0;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return clamp(((dx * rx + dz * rz) / d) * 0.85, -1, 1);
}

// ── Voice limiting ──────────────────────────────────────────────────────────────────────────
// No sound may ring more than six times at once (the plan's limit); the busy ones fewer.
export const MAX_PER_CUE = 6;
export const CUE_CAP = {
  step: 4, treadStep: 3, gearWood: 4, gearIron: 4, crackle: 4, raindrop: 6, fizz: 2, bubbles: 2,
  bang: 2, pop: 3, spark: 4, buzz: 1, pump: 1, furnace: 2, bellows: 2, water: 2, steamHiss: 3,
  piston: 2, valve: 3, creak: 3, ropeCreak: 3, wrong: 1, finished: 1, failed: 1, portal: 1, click: 2,
  murmur: 3, bird: 3, watch: 1, pour: 2, pourMetal: 1, grind: 1, jam: 1, snap: 2,
  // The fight and the mission: seven blasters and nine lances at most, so a few of each at once.
  guardShot: 4, mateShot: 5, lanceShot: 5, impact: 4, groundHit: 3, stunOut: 3, shieldBlock: 2, bystanderRipple: 2,
  hurt: 2, down: 1, revived: 1, recall: 1, riftOpen: 3, curatorBlink: 1, curatorEscape: 1, scannerTick: 2,
  found: 1, wrongCall: 1, exposed: 1, yield: 1, heal: 1, debrief: 1, portalAlarm: 1, radio: 2, recharge: 1, shimmer: 2,
};
// The least gap (s) between two starts of the same sound; closer than this they are one sound.
export const CUE_GAP = {
  step: 0.06, treadStep: 0.12, gearWood: 0.03, gearIron: 0.03, wrong: 0.25, finished: 1, failed: 1, click: 0.04, fizz: 0.3, bubbles: 0.3, pump: 0.3, buzz: 0.4,
  guardShot: 0.05, mateShot: 0.04, lanceShot: 0.04, impact: 0.03, groundHit: 0.05, stunOut: 0.05, shieldBlock: 0.08, bystanderRipple: 0.2, hurt: 0.12,
  riftOpen: 0.1, scannerTick: 0.1, found: 0.3, wrongCall: 0.3, exposed: 0.5, yield: 0.5, heal: 2, debrief: 2, portalAlarm: 2, radio: 0.5, recharge: 0.4,
};

// Sounds that come faster than they die away (the agent's blaster fires every 0.09 s and rings for
// half a second; six mates fire nine times a second between them): when one of these is full the
// newest takes the place of the oldest, whose tail is all that is lost, so every shot is heard.
export const CUE_ROLL = new Set(['guardShot', 'mateShot']);

// ── The fight in open country ───────────────────────────────────────────────────────────────
// A bench is heard across a room (30 m); a fight is fought at twenty to forty metres and heard
// further: how far each of its sounds carries (m). Full within FIGHT_NEAR.
export const FIGHT_NEAR = 3;
export const CUE_RANGE = {
  guardShot: 90, mateShot: 90, lanceShot: 90, impact: 60, groundHit: 45, stunOut: 70, shieldBlock: 60, bystanderRipple: 40,
  riftOpen: 80, curatorBlink: 80, curatorEscape: 120,
};

/** Seconds between the scanner's ticks at a strength 0..1: slow far off, a quick patter on top of the thing. */
export function scannerGap(strength) {
  const k = clamp(fin(strength), 0, 1);
  return k < 0.03 ? Infinity : 1.6 * Math.pow(0.11, k);
}

// ── The mix's ceiling ───────────────────────────────────────────────────────────────────────
// The chain every sound goes down (sound.js builds it from these numbers): the bus turned down by
// `headroom`, a glue compressor, a limiter, the master. staticPeakDb is that chain's steady output
// for a given sum of peaks at the bus: Chrome's and Safari's compressor curve (a knee above the
// threshold, the ratio beyond it) and the make-up gain they add by themselves (the curve's gain at
// full scale, to the power 0.6). It knows nothing of attack times: what gets through in the first
// millisecond is measured in the browser (docs/sound-peaks.html), not here. The master is 0.55 so
// that this ceiling is under -6 dBFS for any sum a fight can come to (at 0.6, Inventors' Hall's,
// it was -5.4); rendered, the boss fight over the engine house peaks at -9.3 dBFS.
export const MIX = {
  master: 0.55, headroom: 0.3,
  glue: { threshold: -18, knee: 10, ratio: 3, attack: 0.005, release: 0.25 },
  limit: { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.09 },
};
// The most any one cue peaks at where it enters the bus, at gain 1 with its trim (sound.js TRIM):
// the explosion in a vessel, `bang`, at 1.42; the loudest of the fight's, a heavy's lance, is at 1.0.
// Measured in docs/sound-peaks.html (peaks.js measureRaw, scaled by the trim, over headroom x master).
export const UNIT_PEAK = 1.45;

const toDb = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const toLin = (db) => Math.pow(10, db / 20);
/** One compressor's steady curve, linear in and out, make-up gain and all. */
function compressor({ threshold, knee, ratio }) {
  const lin = toLin(threshold), kneeLin = toLin(threshold + knee), want = 1 / ratio;
  const kneeCurve = (x, k) => (x < lin ? x : lin + (1 - Math.exp(-k * (x - lin))) / k);
  const slopeAt = (x, k) => (x < lin ? 1 : (toDb(kneeCurve(x * 1.001, k)) - toDb(kneeCurve(x, k))) / (toDb(x * 1.001) - toDb(x)));
  // The knee's sharpness, found as the browsers find it: the k whose slope at the knee's end is 1/ratio.
  let lo = 0.1, hi = 10000, k = 5;
  for (let i = 0; i < 15; i++) { if (slopeAt(kneeLin, k) < want) hi = k; else lo = k; k = Math.sqrt(lo * hi); }
  const yKneeDb = toDb(kneeCurve(kneeLin, k));
  const curve = (x) => (x < kneeLin ? kneeCurve(x, k) : toLin(yKneeDb + want * (toDb(x) - (threshold + knee))));
  const makeup = Math.pow(1 / curve(1), 0.6);
  return (x) => curve(x) * makeup;
}
let chain = null;
/** The steady peak (dBFS) the whole mix gives for a sum of peaks at the bus (linear, 1 = full scale). */
export function staticPeakDb(sum) {
  chain ??= [compressor(MIX.glue), compressor(MIX.limit)];
  const x = Math.max(0, fin(sum)) * MIX.headroom;
  return toDb(chain[1](chain[0](x)) * MIX.master);
}

/**
 * Decides whether a sound may start, at what gain, and which ringing sound (if any) it cuts off.
 * admit(name, now, gain) -> {gain, steal} or null. When a kind is full, a clearly louder sound
 * cuts the quietest one (`steal`, the handle given to `started`); otherwise it is dropped, unless
 * it is one of `roll` (CUE_ROLL), which cuts the oldest of its own kind instead. Sounds
 * of one name stack more quietly (1/sqrt of how many ring), so a dozen gear clacks at once are a
 * rattle, not a roar.
 */
export function createVoiceLimiter({ total = 28, caps = CUE_CAP, gaps = CUE_GAP, roll = CUE_ROLL, defaultCap = 4, merge = 0.02 } = {}) {
  let active = []; // {name, start, end, gain, handle}
  const capOf = (name) => Math.min(MAX_PER_CUE, Math.max(1, caps[name] ?? defaultCap));
  const prune = (now) => { if (active.some((v) => v.end <= now)) active = active.filter((v) => v.end > now); };
  return {
    get count() { return active.length; },
    countOf(name) { return active.filter((v) => v.name === name).length; },
    capOf,
    admit(name, now, gain) {
      now = fin(now); gain = fin(gain);
      prune(now);
      if (gain <= 0.001) return null;
      const same = active.filter((v) => v.name === name);
      const latest = same.reduce((a, v) => (!a || v.start > a.start ? v : a), null);
      if (latest && now - latest.start < Math.max(merge, gaps[name] ?? 0) && gain <= latest.gain * 1.5) return null;
      let steal = null;
      const pool = same.length >= capOf(name) ? same : active.length >= total ? active : null;
      if (pool) {
        let quiet = pool.reduce((a, v) => (v.gain < a.gain || (v.gain === a.gain && v.start < a.start) ? v : a));
        if (gain < quiet.gain * 1.25) {
          if (pool !== same || !roll.has(name)) return null;
          quiet = same.reduce((a, v) => (v.start < a.start ? v : a)); // a rolling sound: the oldest of its kind gives way
        }
        steal = quiet;
        active = active.filter((v) => v !== quiet);
      }
      const stack = active.filter((v) => v.name === name).length;
      return { gain: gain / Math.sqrt(1 + 0.35 * stack), steal: steal ? steal.handle : null };
    },
    /** Record a sound that did start, with the gain it asked for and how long it rings (s). */
    started(name, now, gain, handle = null, len = 0.3) {
      now = fin(now);
      active.push({ name, start: now, end: now + Math.max(0.02, fin(len, 0.3)), gain: fin(gain), handle });
    },
    /** A sound ended early (stolen, or cut by a room change). */
    ended(handle) { active = active.filter((v) => v.handle !== handle); },
    clear() { active = []; },
  };
}

// ── Rooms ───────────────────────────────────────────────────────────────────────────────────
// Each room rings by its size and what it is made of: Sabine's RT60 = 0.161 V / (S a), with the
// absorption a of each surface (rough textbook values at mid frequencies), plus the clutter of
// benches, tools and people. An open sky absorbs everything that reaches it.
export const ABSORB = { planks: 0.1, timber: 0.12, brick: 0.04, mud: 0.1, flags: 0.02, stone: 0.03, panel: 0.14, plaster: 0.05, sky: 1 };
export const CLUTTER = 0.12;

/** room: {size: {x0, x1, z0, z1, height}, surfaces: {floor, wall, roof}, sky?} -> {decay, wet, bright, pre}. */
export function reverbFor(room) {
  const s = room?.size ?? {};
  const w = clamp(fin(Math.abs((s.x1 ?? 6) - (s.x0 ?? 0)), 6), 1, 200);
  const d = clamp(fin(Math.abs((s.z1 ?? 6) - (s.z0 ?? 0)), 6), 1, 200);
  const h = clamp(fin(s.height, 3), 1.5, 60);
  const sf = room?.surfaces ?? {};
  const a = (k) => ABSORB[k] ?? 0.1;
  const floor = w * d, roof = w * d, walls = 2 * (w + d) * h;
  const roofA = sf.roof == null && (room?.sky || sf.roof === null) ? ABSORB.sky : a(sf.roof);
  const S = floor + roof + walls, V = w * d * h;
  const alpha = (floor * a(sf.floor) + roof * roofA + walls * a(sf.wall)) / S + CLUTTER;
  const decay = clamp((0.161 * V) / (S * alpha), 0.25, 3.2);
  // The return: a big room is mostly what you hear; the brightness falls as the surfaces soften.
  const wet = clamp(0.06 + 0.1 * decay, 0.06, 0.34);
  const bright = clamp(0.75 - 1.4 * (alpha - CLUTTER), 0.2, 0.75);
  // The gap before the first echoes: a mean free path (4V/S) at the speed of sound.
  const pre = clamp((4 * V) / S / 343, 0.002, 0.03);
  return { decay, wet, bright, pre };
}

/** How quickly something happens, 0..1, from how much of it there is (litres of gas, say). */
export const rateFrom = (x, full = 1) => clamp(fin(x) / (full > 0 ? full : 1), 0, 1);
