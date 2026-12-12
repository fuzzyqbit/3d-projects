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
  murmur: 3, bird: 3, clockTick: 2, watch: 1, pour: 2, pourMetal: 1, grind: 1, jam: 1, snap: 2,
};
// The least gap (s) between two starts of the same sound; closer than this they are one sound.
export const CUE_GAP = { step: 0.06, treadStep: 0.12, gearWood: 0.03, gearIron: 0.03, wrong: 0.25, finished: 1, failed: 1, click: 0.04, fizz: 0.3, bubbles: 0.3, pump: 0.3, buzz: 0.4 };

/**
 * Decides whether a sound may start, at what gain, and which ringing sound (if any) it cuts off.
 * admit(name, now, gain) -> {gain, steal} or null. When a kind is full, a clearly louder sound
 * cuts the quietest one (`steal`, the handle given to `started`); otherwise it is dropped. Sounds
 * of one name stack more quietly (1/sqrt of how many ring), so a dozen gear clacks at once are a
 * rattle, not a roar.
 */
export function createVoiceLimiter({ total = 28, caps = CUE_CAP, gaps = CUE_GAP, defaultCap = 4, merge = 0.02 } = {}) {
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
        const quiet = pool.reduce((a, v) => (v.gain < a.gain || (v.gain === a.gain && v.start < a.start) ? v : a));
        if (gain < quiet.gain * 1.25) return null;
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
