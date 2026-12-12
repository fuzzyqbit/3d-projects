// The heartbeat, as plain maths of time (no three.js, no audio): one cycle is a "lub-dub". Everything that moves with the heart
// (the valves, the squeeze of the walls, the electric glint, the sound) reads the same clock, so they cannot drift apart.
//
// One cycle, as a fraction `p` of BEAT_PERIOD:
//   0.00  the pacemaker (sinoatrial node) fires; a wave of electricity spreads over the atria; the atria squeeze (0.02 to 0.14)
//   0.12  the signal reaches the atrioventricular node; the ventricles' wave spreads (0.12 to 0.22)
//   0.16  LUB: the valves between atria and ventricles (tricuspid, mitral) shut; the ventricles squeeze (0.16 to 0.46)
//   0.19  the exit valves (pulmonary, aortic) open and blood leaves
//   0.46  DUB: the exit valves shut; the ventricles relax
//   0.56  the valves between atria and ventricles open again and the ventricles fill
// The two kinds of valve are never open together, which is what keeps blood going one way (tested).

export const BEAT_PERIOD = 1.2; // seconds: a calm, slow beat (50 a minute) so the lub-dub is easy to see and hear

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const bump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x)); // 0, rises over a..b, holds to c, falls over c..d

/** The fraction of the way through the current cycle, 0 up to (not including) 1. Never NaN. */
export function beatPhase(time) {
  if (!Number.isFinite(time)) return 0;
  const p = (time / BEAT_PERIOD) % 1;
  return p < 0 ? p + 1 : p;
}

/** How open each kind of valve is, 0 (shut) to 1 (wide): av = tricuspid and mitral, sl = pulmonary and aortic. */
export function valveOpen(time) {
  const p = beatPhase(time);
  const av = 1 - bump(0.14, 0.185, 0.5, 0.6, p);   // open, shuts at the lub, stays shut while the ventricles squeeze, reopens
  const sl = bump(0.19, 0.25, 0.43, 0.48, p);      // shut, opens once the av valves have shut, shuts again at the dub
  return { av, sl };
}

/** How hard each pair of chambers is squeezing, 0 (relaxed) to 1: atria first, then ventricles. */
export function contraction(time) {
  const p = beatPhase(time);
  return { atria: bump(0.02, 0.07, 0.1, 0.15, p), ventricles: bump(0.16, 0.22, 0.43, 0.5, p) };
}

/** A single thump strength, 0 to 1: a strong one at the lub and a softer one at the dub. Drives the glow and the gentle shake. */
export function pulse(time) {
  const p = beatPhase(time);
  const g = (c, w) => Math.exp(-Math.pow((p - c) / w, 2));
  return Math.min(1, g(0.17, 0.045) + 0.6 * g(0.47, 0.04));
}

/** The electric wave: {sa, av} each -1 while idle, else how far it has spread, 0 to 1 (the atria's wave, then the ventricles'). */
export function spark(time) {
  const p = beatPhase(time);
  return { sa: p < 0.14 ? p / 0.14 : -1, av: p >= 0.12 && p < 0.24 ? (p - 0.12) / 0.12 : -1 };
}

const SOUNDS = [{ type: 'lub', at: 0.16 }, { type: 'dub', at: 0.46 }];
/**
 * The heart sounds that fall in the time span (t0, t1]: [{type: 'lub'|'dub', time}]. A caller that asks for each frame's span in
 * turn hears every sound exactly once, however long the frames are.
 */
export function soundsBetween(t0, t1) {
  const out = [];
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return out;
  const c0 = Math.floor(t0 / BEAT_PERIOD) - 1, c1 = Math.floor(t1 / BEAT_PERIOD);
  for (let c = c0; c <= c1; c++) for (const s of SOUNDS) {
    const when = (c + s.at) * BEAT_PERIOD;
    if (when > t0 && when <= t1) out.push({ type: s.type, time: when });
  }
  return out;
}
