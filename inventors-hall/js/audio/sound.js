// Every sound in the game is made here with Web Audio: filtered noise, oscillators and envelopes,
// and a room sound (convolution reverb) whose impulse responses are generated in code too.
// Nothing is recorded or downloaded. (The mix follows Boarding Party's sfx.js: voice -> pan ->
// bus (+ a send to the room) -> glue compressor -> limiter -> master -> speakers.)
//
// Silence comes first. The game is silent whenever its tab is hidden (the master drops to zero and
// the context is suspended), ?mute starts it silent, M toggles, and a tab left alone for five
// minutes with no key, click or touch falls silent too, until the next one. While muted from the
// start no AudioContext is even made, so a page opened for checking can never make a sound. While
// silent nothing new is started: no cue, no loop, none of a room's own events.
//
//   play(eventOrCue)       a cue {name, gain, pan, rate?}, or a game event (audio/cues.js), or a list
//   playLab(out, action)   every sound of one labAct outcome
//   hearMachine(report, parts, dt)   the solver's moving bodies, frame by frame
//   setAmbience(roomId)    the room's own sound and its reverb, crossfaded
//   setLoop(name, level, rate?)      a sound that runs while something does (the lab furnace, a fizz)
//   setListener({pos, yaw})          where the player hears from
import rooms from '../../data/rooms.json' with { type: 'json' };
import { createVoiceLimiter, reverbFor } from './mix.js';
import { cueFor, labCues, createMachineEar } from './cues.js';

// MASTER 0.6 keeps the loudest moment of all (every loud cue at once over the engine house) near -6 dBFS.
const MASTER = 0.6, HEADROOM = 0.3;
export const IDLE_SECS = 300;
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const clamp01 = (x) => Math.max(0, Math.min(1, fin(x)));

/** True when nothing may be heard: a hidden tab, the player has muted, or nobody is at the keys. */
export function soundShouldBeSilent({ hidden = false, userMuted = false, idle = false } = {}) {
  return !!(hidden || userMuted || idle);
}

/** ?mute in the page's query string starts the game silent. */
export function muteFromSearch(search = '') {
  return new URLSearchParams(search).has('mute');
}

/** Each room's reverb, from its size and surfaces (audio/mix.js reverbFor). */
export const ROOM_REVERB = Object.fromEntries(rooms.rooms.map((r) => [r.id, reverbFor(r)]));

// ── The building blocks, made for one context ────────────────────────────────────────────────
function makeKit(ctx, noise, curve) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const vary = (a = 0.06) => 1 - a + Math.random() * 2 * a;
  function env(node, t0, peak, attack, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.max(0.0005, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + Math.max(0.002, decay));
    node.connect(g);
    return g;
  }
  function tone(type, f0, f1, t0, dur, peak, dest, attack = 0.004) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    env(o, t0, peak, attack, dur).connect(dest);
    o.start(t0); o.stop(t0 + attack + dur + 0.05);
    return o;
  }
  function hiss(t0, dur, peak, dest, filter = 'bandpass', f0 = 2000, f1 = f0, q = 1, attack = 0.003) {
    const s = ctx.createBufferSource();
    s.buffer = noise; s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bq = ctx.createBiquadFilter();
    bq.type = filter; bq.Q.value = q;
    bq.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) bq.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + attack + dur);
    s.connect(bq);
    env(bq, t0, peak, attack, dur).connect(dest);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + attack + dur + 0.05);
  }
  function filt(type, f, q, dest, t0, f1 = f, dur = 0) {
    const b = ctx.createBiquadFilter();
    b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t0);
    if (f1 !== f) b.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    b.connect(dest);
    return b;
  }
  function crunch(dest) { const w = ctx.createWaveShaper(); w.curve = curve; w.oversample = '2x'; w.connect(dest); return w; }
  /** A struck metal body: inharmonic partials, the high ones dying first. */
  function metal(t, f, dur, peak, dest, parts = 5) {
    const R = [1, 2.32, 4.25, 6.63, 9.38], A = [1, 0.7, 0.5, 0.35, 0.22];
    for (let i = 0; i < parts; i++) tone('sine', f * R[i] * (0.99 + Math.random() * 0.02), f * R[i] * 0.985, t, dur * (1 - i * 0.16), (peak * A[i]) / 2, dest, 0.001);
  }
  /** Stick-slip: a pulse train through the wood's resonances (a creak), its pitch drifting. */
  function creak(t, f0, f1, dur, peak, dest, bands) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f1, t + dur * 0.6);
    o.frequency.linearRampToValueAtTime(f0 * 0.9, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.25);
    g.gain.setValueAtTime(peak, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest);
    for (const [f, q, k] of bands) {
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
      const kg = ctx.createGain(); kg.gain.value = k;
      o.connect(b).connect(kg).connect(g);
    }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const click = (t, f, peak, dest, q = 3, dur = 0.006) => hiss(t, dur, peak, dest, 'bandpass', f, f, q, 0.0005);
  const blip = (t, f, peak, dest, dur = 0.03, up = 1.8) => tone('sine', f, f * up, t, dur, peak, dest, 0.002);
  return { ctx, rnd, vary, env, tone, hiss, filt, crunch, metal, creak, click, blip };
}

// ── The sounds ───────────────────────────────────────────────────────────────────────────────
// Each is (kit, t, out, cue) -> how long it rings (s). out is the voice's input.
const SOUNDS = {
  // The interface and walking.
  step(k, t, o) {
    const r = k.vary(0.12);
    k.hiss(t, 0.09, 0.5, o, 'bandpass', 550 * r, 550 * r, 1.2, 0.004);
    k.tone('sine', 95 * r, 60, t, 0.07, 0.35, o, 0.003);
    return 0.2;
  },
  portal(k, t, o) {
    k.hiss(t, 0.9, 0.6, o, 'bandpass', 300, 2400, 3, 0.35);
    for (const [hz, a] of [[392, 0.05], [587, 0.035], [784, 0.025]]) k.tone('sine', hz, hz, t + 0.15, 1.4, a, o, 0.2);
    return 2;
  },
  click(k, t, o) { k.tone('sine', 1400, 1400, t, 0.03, 0.15, o, 0.002); k.click(t, 2400, 0.1, o); return 0.1; },

  // Handling: wood, iron, bronze, stone and clay, rope and leather, glass.
  knock(k, t, o) {
    const r = k.vary(0.1);
    k.tone('sine', 220 * r, 150 * r, t, 0.06, 0.5, o, 0.001);
    k.tone('triangle', 520 * r, 500 * r, t, 0.08, 0.12, o, 0.001);
    k.hiss(t, 0.04, 0.3, o, 'bandpass', 900 * r, 900 * r, 2.5, 0.0008);
    return 0.2;
  },
  clank(k, t, o) {
    const r = k.vary(0.08);
    k.metal(t, 420 * r, 0.45, 0.4, o, 5);
    k.hiss(t, 0.015, 0.3, o, 'highpass', 2500, 2500, 0.7, 0.0005);
    k.tone('sine', 140 * r, 90, t, 0.06, 0.3, o, 0.001);
    return 0.55;
  },
  clink(k, t, o) {
    const r = k.vary(0.08);
    k.metal(t, 1250 * r, 0.5, 0.25, o, 4);
    k.hiss(t, 0.008, 0.15, o, 'highpass', 4000, 4000, 0.7, 0.0005);
    return 0.55;
  },
  thud(k, t, o) {
    const r = k.vary(0.1);
    k.tone('sine', 95 * r, 55, t, 0.12, 0.7, o, 0.002);
    k.hiss(t, 0.1, 0.35, o, 'lowpass', 900, 300, 0.7, 0.002);
    k.hiss(t, 0.012, 0.12, o, 'bandpass', 2200, 2200, 1.5, 0.0005);
    return 0.25;
  },
  rustle(k, t, o) {
    for (let i = 0; i < 3; i++) k.hiss(t + i * 0.09 + k.rnd(0, 0.04), k.rnd(0.06, 0.12), 0.12, o, 'bandpass', k.rnd(2500, 4500), k.rnd(2000, 3500), 1.5, 0.01);
    return 0.45;
  },
  glassClink(k, t, o) {
    const f = 2600 * k.vary(0.12);
    k.tone('sine', f, f, t, 0.5, 0.2, o, 0.0008);
    k.tone('sine', f * 2.71, f * 2.7, t, 0.25, 0.1, o, 0.0008);
    k.tone('sine', f * 5.2, f * 5.18, t, 0.12, 0.05, o, 0.0008);
    k.hiss(t, 0.004, 0.12, o, 'highpass', 6000, 6000, 0.7, 0.0003);
    return 0.6;
  },

  // The guide: a soft "not that", taking a step back, the machine done, the run that failed.
  wrong(k, t, o) {
    for (const [dt, f] of [[0, 180], [0.16, 140]]) {
      k.tone('sine', f, f * 0.75, t + dt, 0.09, 0.45, o, 0.002);
      k.hiss(t + dt, 0.03, 0.12, o, 'bandpass', 700, 700, 2, 0.001);
    }
    return 0.35;
  },
  undo(k, t, o) {
    k.hiss(t, 0.25, 0.12, o, 'bandpass', 700, 400, 1.5, 0.05);
    k.tone('sine', 200, 150, t + 0.22, 0.05, 0.3, o, 0.002);
    return 0.35;
  },
  /** Three notes on a small bronze bell, rising (G, B, D), the last left to ring. */
  finished(k, t, o) {
    [392, 494, 587].forEach((f, i) => {
      const at = t + i * 0.18, d = i === 2 ? 2 : 0.9;
      k.tone('sine', f, f, at, d, 0.18, o, 0.002);
      k.tone('sine', f * 2, f * 2, at, d * 0.5, 0.06, o, 0.002);
      k.tone('sine', f * 2.76, f * 2.75, at, d * 0.3, 0.035, o, 0.002);
      k.hiss(at, 0.006, 0.05, o, 'highpass', 3000, 3000, 0.7, 0.0005);
    });
    return 2.6;
  },
  /** A dull clunk and a falling note: it did not work, but nothing is lost. */
  failed(k, t, o) {
    k.tone('sine', 160, 100, t, 0.1, 0.45, o, 0.002);
    k.hiss(t, 0.05, 0.15, o, 'lowpass', 900, 400, 0.7, 0.002);
    k.tone('triangle', 247, 240, t + 0.12, 0.6, 0.08, o, 0.01);
    k.tone('triangle', 196, 190, t + 0.4, 0.9, 0.08, o, 0.01);
    return 1.4;
  },

  // The workshop.
  /** The fire roaring up under a blast: a swell of low noise with crackles in it. */
  furnace(k, t, o) {
    k.hiss(t, 2.2, 0.5, o, 'lowpass', 380, 520, 0.7, 0.5);
    k.hiss(t, 2.2, 0.35, o, 'bandpass', 160, 140, 0.8, 0.4);
    for (let i = 0; i < 6; i++) k.click(t + k.rnd(0.2, 2.2), k.rnd(1500, 4000), k.rnd(0.08, 0.15), o);
    return 2.8;
  },
  crackle(k, t, o) {
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) k.click(t + k.rnd(0, 0.4), k.rnd(1800, 5000), k.rnd(0.2, 0.45), o, k.rnd(2, 4), k.rnd(0.005, 0.014));
    if (Math.random() < 0.4) k.tone('sine', 600, 300, t + k.rnd(0, 0.3), 0.015, 0.1, o, 0.001);
    return 0.5;
  },
  /** A foot on the hide pot: the thump, the flap, the air rushing through the pipe, the fire answering. */
  bellows(k, t, o) {
    const r = k.vary(0.08);
    k.tone('sine', 85 * r, 60, t, 0.08, 0.4, o, 0.003);
    k.hiss(t, 0.05, 0.2, o, 'bandpass', 300, 300, 2, 0.003);
    k.hiss(t + 0.02, 0.45, 0.5, o, 'bandpass', 350 * r, 900 * r, 1.2, 0.12);
    k.hiss(t + 0.25, 0.6, 0.25, o, 'lowpass', 600, 300, 0.7, 0.1);
    return 1.1;
  },
  /** Bronze struck with a hammer: a hard click, a thump, a bright ring. */
  hammerBronze(k, t, o) {
    const r = k.vary(0.05);
    k.hiss(t, 0.006, 0.6, o, 'highpass', 3000, 3000, 0.7, 0.0003);
    k.tone('sine', 180 * r, 100, t, 0.06, 0.4, o, 0.001);
    k.metal(t, 980 * r, 0.9, 0.5, o, 5);
    return 1;
  },
  /** A hammerstone on stone (or a mallet driving a peg): a sharp crack and a thump, no ring. */
  hammerStone(k, t, o) {
    const r = k.vary(0.1);
    k.hiss(t, 0.03, 0.6, o, 'bandpass', 2800 * r, 2400 * r, 1.6, 0.0005);
    k.hiss(t, 0.06, 0.3, o, 'bandpass', 900, 700, 1, 0.001);
    k.tone('sine', 140 * r, 80, t, 0.07, 0.5, o, 0.001);
    for (let i = 0; i < 3; i++) k.click(t + k.rnd(0.03, 0.15), k.rnd(3000, 6000), 0.06, o);
    return 0.3;
  },
  /** Water running: a stream with bubbles in it. */
  water(k, t, o) {
    k.hiss(t, 1.4, 0.25, o, 'bandpass', 700, 650, 0.6, 0.2);
    k.hiss(t, 1.3, 0.12, o, 'highpass', 2500, 2500, 0.7, 0.2);
    for (let i = 0; i < 12; i++) k.blip(t + k.rnd(0.05, 1.4), k.rnd(500, 1100), k.rnd(0.08, 0.15), o);
    return 1.8;
  },
  splash(k, t, o) {
    k.hiss(t, 0.45, 0.5, o, 'lowpass', 4000, 700, 0.7, 0.004);
    k.hiss(t, 0.25, 0.25, o, 'bandpass', 1200, 900, 1, 0.003);
    k.tone('sine', 120, 60, t, 0.08, 0.25, o, 0.002);
    for (let i = 0; i < 6; i++) k.blip(t + k.rnd(0.1, 0.5), k.rnd(900, 2200), 0.08, o, 0.02);
    return 0.7;
  },
  /** Molten bronze into a stone mould: it hisses and spits as the mould's damp and air burn off. */
  pourMetal(k, t, o) {
    k.hiss(t, 1.4, 0.25, o, 'highpass', 3500, 3500, 0.7, 0.1);
    k.hiss(t, 0.8, 0.1, o, 'bandpass', 300, 250, 0.8, 0.1);
    k.hiss(t + 0.2, 0.6, 0.1, o, 'bandpass', 1500, 1500, 3, 0.05);
    for (let i = 0; i < 10; i++) k.click(t + k.rnd(0.1, 1.5), k.rnd(2000, 5000), k.rnd(0.1, 0.25), o);
    return 1.7;
  },
  creak(k, t, o) {
    const r = k.vary(0.2), d = 0.4 + Math.random() * 0.5;
    k.creak(t, 30 * r, 46 * r, d, 1, o, [[650 * r, 6, 1], [1400 * r, 8, 0.6]]);
    return d + 0.1;
  },
  ropeCreak(k, t, o) {
    const r = k.vary(0.15), d = 0.3 + Math.random() * 0.3;
    k.creak(t, 55 * r, 75 * r, d, 1, o, [[1500 * r, 7, 1], [2600 * r, 9, 0.5]]);
    k.hiss(t, d, 0.05, o, 'bandpass', 3000, 3000, 2, d * 0.3);
    return d + 0.1;
  },
  gearWood(k, t, o) {
    const r = k.vary(0.08);
    k.hiss(t, 0.02, 0.5, o, 'bandpass', 1100 * r, 1100 * r, 2, 0.0005);
    k.tone('sine', 380 * r, 260 * r, t, 0.03, 0.3, o, 0.001);
    return 0.08;
  },
  gearIron(k, t, o) {
    const r = k.vary(0.06);
    k.tone('sine', 2200 * r, 2200 * r, t, 0.05, 0.12, o, 0.0008);
    k.tone('sine', 3300 * r, 3300 * r, t, 0.03, 0.06, o, 0.0008);
    k.hiss(t, 0.008, 0.35, o, 'highpass', 3500, 3500, 0.7, 0.0004);
    k.tone('sine', 300 * r, 220, t, 0.02, 0.2, o, 0.001);
    return 0.1;
  },
  /** Walking inside a great wooden drum: a footfall and the wheel's hollow boom. */
  treadStep(k, t, o) {
    const r = k.vary(0.1);
    k.tone('sine', 110 * r, 70, t, 0.08, 0.5, o, 0.002);
    k.tone('triangle', 240 * r, 236 * r, t, 0.25, 0.12, o, 0.004);
    k.hiss(t, 0.04, 0.2, o, 'bandpass', 600 * r, 600 * r, 1.5, 0.001);
    return 0.35;
  },
  steamHiss(k, t, o) {
    k.hiss(t, 1.2, 0.4, o, 'highpass', 2500, 2500, 0.7, 0.04);
    k.hiss(t, 1, 0.25, o, 'bandpass', 5500, 5000, 1, 0.04);
    return 1.3;
  },
  /** The snifting valve: air blown out under water, a sneeze and a flap. */
  snift(k, t, o) {
    k.hiss(t, 0.18, 0.4, o, 'bandpass', 1800, 1400, 2, 0.01);
    k.tone('sine', 420, 300, t + 0.02, 0.03, 0.12, o, 0.001);
    k.hiss(t + 0.14, 0.1, 0.2, o, 'bandpass', 1600, 1300, 2, 0.01);
    return 0.35;
  },
  /** The injection cock opening: a rush of cold water into the cylinder. */
  injection(k, t, o) {
    k.hiss(t, 0.7, 0.4, o, 'bandpass', 1100, 700, 0.9, 0.05);
    k.hiss(t, 0.5, 0.12, o, 'highpass', 3000, 3000, 0.7, 0.05);
    return 0.8;
  },
  /** The piston dropping hard: a deep thump and the chains' clank. */
  piston(k, t, o) {
    const r = k.vary(0.05);
    k.tone('sine', 62 * r, 36, t, 0.35, 0.9, o, 0.003);
    k.hiss(t, 0.25, 0.5, o, 'lowpass', 500, 150, 0.7, 0.003);
    k.metal(t + 0.01, 260 * r, 0.4, 0.12, o, 3);
    return 0.5;
  },
  /** A valve or regulator clanking open or shut. */
  valve(k, t, o) {
    const r = k.vary(0.06);
    k.metal(t, 520 * r, 0.3, 0.35, o, 4);
    k.hiss(t, 0.02, 0.4, o, 'bandpass', 2500, 2500, 2, 0.0005);
    k.tone('sine', 160 * r, 110, t, 0.05, 0.3, o, 0.001);
    return 0.4;
  },
  /** The great beam groaning on its trunnions, and the chains tightening. */
  beamGroan(k, t, o) {
    const r = k.vary(0.1);
    k.creak(t, 22 * r, 30 * r, 1, 1, o, [[320 * r, 5, 1], [780 * r, 6, 0.5]]);
    for (let i = 0; i < 4; i++) k.metal(t + 0.1 + i * 0.07 + k.rnd(0, 0.03), k.rnd(900, 1600), 0.08, 0.05, o, 2);
    return 1.1;
  },
  /** Water spilling out of the pump into the drain, heard through the wall. */
  gush(k, t, o) {
    k.hiss(t, 1.4, 0.4, o, 'lowpass', 900, 500, 0.7, 0.2);
    k.hiss(t, 1.2, 0.2, o, 'bandpass', 400, 380, 0.8, 0.2);
    return 1.7;
  },
  /** A millstone grinding grain: a low stony rumble with grit in it. */
  grind(k, t, o) {
    k.hiss(t, 0.9, 0.35, o, 'bandpass', 250, 230, 0.8, 0.1);
    k.tone('sine', 45, 44, t, 0.9, 0.15, o, 0.1);
    for (let i = 0; i < 8; i++) k.click(t + k.rnd(0, 0.9), k.rnd(2000, 4000), 0.12, o);
    return 1.1;
  },
  /** A machine jams: a clunk and a strained creak. */
  jam(k, t, o) {
    k.tone('sine', 120, 70, t, 0.1, 0.6, o, 0.002);
    k.hiss(t, 0.03, 0.4, o, 'bandpass', 1200, 1000, 1.5, 0.0005);
    k.creak(t + 0.08, 60, 90, 0.35, 0.8, o, [[900, 6, 1], [1800, 7, 0.5]]);
    return 0.5;
  },
  /** A rope parts: a whip-crack and the fibres going. */
  snap(k, t, o) {
    k.hiss(t, 0.02, 0.7, o, 'highpass', 1800, 1800, 0.7, 0.0003);
    k.hiss(t, 0.15, 0.3, o, 'bandpass', 900, 600, 1, 0.001);
    for (let i = 0; i < 4; i++) k.click(t + k.rnd(0.01, 0.08), k.rnd(2000, 4000), 0.2, o);
    return 0.3;
  },

  // The lab.
  /** Fizzing: many tiny bursting bubbles, more of them the faster the reaction (cue.rate 0..1). */
  fizz(k, t, o, c) {
    const rate = clamp01(c?.rate ?? 0.5), d = 2.2, n = Math.round(20 + 80 * rate);
    k.hiss(t, d, 0.03 + 0.08 * rate, o, 'highpass', 6000, 6000, 0.7, 0.1);
    for (let i = 0; i < n; i++) k.click(t + d * Math.pow(Math.random(), 1.4), k.rnd(3000, 8000), k.rnd(0.05, 0.15), o, 4, 0.004);
    return d + 0.2;
  },
  /** Pouring into glass: the stream's note rising as the vessel fills. */
  pour(k, t, o) {
    k.hiss(t, 0.05, 0.15, o, 'highpass', 3000, 3000, 0.7, 0.002);
    k.hiss(t, 1.1, 0.35, o, 'bandpass', 500, 1400, 3, 0.08);
    for (let i = 0; i < 8; i++) k.blip(t + k.rnd(0.05, 1.1), k.rnd(400, 900), 0.08, o, 0.03, 1.6);
    return 1.3;
  },
  /** A lamp or furnace lit: a soft whoosh, then the burning. */
  flame(k, t, o) {
    k.hiss(t, 0.35, 0.5, o, 'lowpass', 250, 1800, 0.7, 0.06);
    k.hiss(t + 0.1, 1, 0.15, o, 'bandpass', 600, 400, 0.7, 0.1);
    return 1.2;
  },
  /** A glowing splint bursting into flame (in oxygen). */
  flare(k, t, o) {
    k.hiss(t, 0.3, 0.6, o, 'lowpass', 400, 3000, 0.7, 0.03);
    k.hiss(t + 0.05, 1, 0.25, o, 'bandpass', 800, 600, 0.8, 0.05);
    for (let i = 0; i < 5; i++) k.click(t + k.rnd(0.05, 0.8), k.rnd(2000, 5000), 0.15, o);
    return 1.2;
  },
  /** A flame going out: a soft puff. */
  puff(k, t, o) {
    k.hiss(t, 0.18, 0.35, o, 'lowpass', 900, 200, 0.7, 0.01);
    k.tone('sine', 140, 80, t, 0.06, 0.1, o, 0.003);
    return 0.3;
  },
  /** A smoulder: faint crackles. */
  ember(k, t, o) {
    k.hiss(t, 0.8, 0.05, o, 'bandpass', 400, 400, 0.8, 0.1);
    const n = 4 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) k.click(t + k.rnd(0, 1), k.rnd(1500, 4000), k.rnd(0.06, 0.15), o);
    return 1.1;
  },
  /** Hydrogen's squeaky pop at the mouth of a tube. */
  pop(k, t, o) {
    const r = k.vary(0.08);
    k.hiss(t, 0.008, 0.9, o, 'highpass', 1500, 1500, 0.7, 0.0003);
    k.tone('sine', 900 * r, 350 * r, t, 0.05, 0.45, o, 0.0005);
    k.tone('sine', 180 * r, 70, t, 0.06, 0.5, o, 0.001);
    k.hiss(t, 0.08, 0.3, o, 'bandpass', 1500, 900, 1, 0.0005);
    return 0.3;
  },
  /** A bigger explosion in a vessel (Cavendish's "very loud noise"): a crack, a thump, a roar, the glassware rattling. */
  bang(k, t, o) {
    k.hiss(t, 0.02, 0.8, o, 'highpass', 1000, 1000, 0.7, 0.0003);
    k.tone('sine', 75, 28, t, 0.9, 0.9, o, 0.002);
    k.tone('sine', 160, 45, t, 0.25, 0.5, o, 0.001);
    k.hiss(t, 1, 0.6, k.crunch(o), 'lowpass', 2000, 120, 0.7, 0.002);
    for (let i = 0; i < 4; i++) { const f = k.rnd(2400, 4200); k.tone('sine', f, f, t + k.rnd(0.15, 0.5), 0.2, 0.05, o, 0.001); }
    return 1.4;
  },
  /** An electric spark: a sharp snap. */
  spark(k, t, o) {
    k.hiss(t, 0.004, 0.9, o, 'highpass', 2500, 2500, 0.7, 0.0002);
    k.hiss(t, 0.025, 0.4, o, 'bandpass', 5000, 4000, 1.5, 0.0003);
    k.tone('sine', 1800, 600, t, 0.012, 0.15, o, 0.0003);
    k.click(t + 0.03, 4000, 0.1, o);
    return 0.15;
  },
  /** A coil, an interrupter or a spinning globe: an electric buzz with a beat in it. */
  buzz(k, t, o) {
    const { ctx } = k;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
    g.gain.setValueAtTime(0.18, t + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
    bp.connect(g).connect(o);
    for (const [type, f] of [['sawtooth', 100], ['sawtooth', 100.7], ['square', 200]]) { const x = ctx.createOscillator(); x.type = type; x.frequency.value = f; x.connect(bp); x.start(t); x.stop(t + 1.3); }
    k.hiss(t, 1.1, 0.03, o, 'highpass', 4000, 4000, 0.7, 0.03);
    return 1.35;
  },
  /** Gas bubbling up into the jar in the trough: glugs, more for a faster flow. */
  bubbles(k, t, o, c) {
    const rate = clamp01(c?.rate ?? 0.5), n = Math.round(6 + 14 * rate);
    const lp = k.filt('lowpass', 1500, 0.7, o, t);
    for (let i = 0; i < n; i++) k.blip(t + k.rnd(0, 1.5), k.rnd(250, 600), k.rnd(0.15, 0.3), lp, k.rnd(0.04, 0.07), 2.2);
    k.hiss(t, 1.5, 0.05, o, 'bandpass', 900, 900, 0.8, 0.1);
    return 1.8;
  },
  /** Boyle's air pump: the rack clicking, the barrel's wheeze, a valve, the wheeze back. */
  pump(k, t, o) {
    for (let i = 0; i < 6; i++) { const at = t + i * 0.08; k.tone('sine', 1800, 1800, at, 0.02, 0.08, o, 0.0008); k.click(at, 3200, 0.15, o, 0.7, 0.005); }
    k.hiss(t, 0.5, 0.35, o, 'bandpass', 600, 1500, 2.5, 0.12);
    k.metal(t + 0.6, 1500, 0.15, 0.12, o, 2);
    k.hiss(t + 0.7, 0.5, 0.25, o, 'bandpass', 1300, 600, 2.5, 0.1);
    k.creak(t + 0.2, 300, 420, 0.15, 0.3, o, [[900, 6, 1]]);
    return 1.4;
  },
  gasHiss(k, t, o) {
    k.hiss(t, 0.9, 0.25, o, 'highpass', 3000, 3000, 0.7, 0.05);
    k.hiss(t, 0.6, 0.1, o, 'bandpass', 1800, 1800, 1, 0.05);
    return 1;
  },
  /** Air rushing back in through an opened stopcock. */
  airIn(k, t, o) {
    k.hiss(t, 0.8, 0.45, o, 'bandpass', 700, 2500, 1.4, 0.03);
    k.tone('sine', 90, 80, t, 0.1, 0.1, o, 0.003);
    return 0.9;
  },
  drip(k, t, o) {
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { const at = t + i * k.rnd(0.2, 0.4); k.blip(at, k.rnd(1200, 2200), 0.25, o, 0.03, 1.5); k.click(at, 5000, 0.05, o, 0.7, 0.003); }
    return n * 0.4 + 0.1;
  },
  /** Powder, crumbling calx, a crust: a grainy rustle. */
  grit(k, t, o) {
    k.hiss(t, 0.35, 0.15, o, 'bandpass', 3000, 3000, 1, 0.02);
    for (let i = 0; i < 10; i++) k.click(t + k.rnd(0, 0.35), k.rnd(2500, 6000), k.rnd(0.05, 0.12), o, 3, 0.003);
    return 0.45;
  },
  /** Frost and ice crackling. */
  frost(k, t, o) {
    k.hiss(t, 0.5, 0.03, o, 'highpass', 7000, 7000, 0.7, 0.05);
    for (let i = 0; i < 8; i++) k.click(t + k.rnd(0, 0.6), k.rnd(5000, 9000), k.rnd(0.04, 0.1), o, 4, 0.002);
    return 0.7;
  },
  /** A flask swirled: a liquid slosh (for a colour change). */
  swirl(k, t, o) {
    k.hiss(t, 0.4, 0.2, o, 'bandpass', 500, 800, 2.5, 0.12);
    k.hiss(t + 0.25, 0.4, 0.15, o, 'bandpass', 800, 550, 2.5, 0.1);
    return 0.8;
  },
  /** Something hot meeting water, or a drop on hot metal. */
  sizzle(k, t, o) {
    k.hiss(t, 0.9, 0.3, o, 'highpass', 4000, 4000, 0.7, 0.01);
    for (let i = 0; i < 6; i++) k.click(t + k.rnd(0, 0.7), k.rnd(2500, 6000), 0.12, o);
    return 1;
  },
  /** A brass balance: the pan set down, the beam swinging, a touch at the stop. */
  balance(k, t, o) {
    k.metal(t, 1500, 0.5, 0.15, o, 3);
    k.click(t + 0.25, 3000, 0.1, o);
    k.metal(t + 0.45, 1700, 0.3, 0.08, o, 2);
    return 0.8;
  },
  /** The window shutter opened to let a beam in for the prism: wood sliding, a knock. */
  shutter(k, t, o) {
    k.hiss(t, 0.3, 0.15, o, 'bandpass', 500, 300, 1.5, 0.05);
    k.creak(t, 40, 55, 0.25, 0.5, o, [[700, 6, 1]]);
    k.tone('sine', 300, 220, t + 0.3, 0.05, 0.4, o, 0.001);
    k.hiss(t + 0.3, 0.03, 0.2, o, 'bandpass', 900, 900, 2, 0.0008);
    return 0.5;
  },
  /** A watch ticking (in the air pump's receiver): five ticks a second. */
  watch(k, t, o) {
    for (let i = 0; i < 10; i++) { const at = t + i * 0.2; k.click(at, 3500, 0.25, o, 3, 0.003); k.tone('sine', 4200, 4200, at, 0.006, 0.06, o, 0.0005); }
    return 2.1;
  },

  // The rooms' own sounds.
  /** A long-case clock somewhere across the hall: tick, then tock. */
  clockTick(k, t, o, c) {
    const tock = !!c?.alt;
    k.click(t, tock ? 1700 : 2100, 0.5, o, 4, 0.012);
    k.tone('sine', tock ? 900 : 1100, tock ? 880 : 1080, t, 0.03, 0.12, o, 0.001);
    return 0.1;
  },
  bird(k, t, o) {
    const n = 2 + Math.floor(Math.random() * 5), up = Math.random() < 0.5, base = k.rnd(2600, 3400);
    let at = t;
    for (let i = 0; i < n; i++) {
      const d = k.rnd(0.04, 0.09), f = base * k.vary(0.1);
      k.tone('sine', up ? f : f * 1.4, up ? f * 1.45 : f, at, d, 0.15, o, 0.005);
      at += d + k.rnd(0.03, 0.12);
    }
    return at - t + 0.1;
  },
  reedRustle(k, t, o) {
    k.hiss(t, 1.4, 0.2, o, 'bandpass', 4500, 4000, 0.8, 0.6);
    k.hiss(t + 0.2, 1, 0.1, o, 'bandpass', 2500, 2800, 1.5, 0.4);
    return 2;
  },
  lap(k, t, o) {
    k.hiss(t, 0.5, 0.3, o, 'lowpass', 900, 400, 0.7, 0.12);
    k.tone('sine', 90, 70, t, 0.2, 0.08, o, 0.05);
    k.blip(t + k.rnd(0.1, 0.4), k.rnd(500, 900), 0.06, o);
    k.blip(t + k.rnd(0.2, 0.5), k.rnd(500, 900), 0.06, o);
    return 0.8;
  },
  /** Voices far off across the courtyard: vowels with no consonants, so there are no words to hear. */
  murmur(k, t, o) {
    const { ctx } = k, d = k.rnd(1.5, 3), f0 = k.rnd(100, 190);
    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(f0, t);
    const lp = k.filt('lowpass', 850, 0.7, o, t);
    const am = ctx.createGain();
    am.gain.setValueAtTime(0.0001, t);
    am.connect(lp);
    const V = [[730, 1090], [530, 1840], [570, 840], [300, 870], [640, 1190], [490, 1350]];
    const bands = [0, 1].map((i) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = [6, 9][i]; b.frequency.setValueAtTime(V[0][i], t); src.connect(b).connect(am); return b; });
    let at = t;
    while (at < t + d) {
      const v = V[Math.floor(Math.random() * V.length)], s = k.rnd(0.12, 0.3);
      bands.forEach((b, i) => b.frequency.linearRampToValueAtTime(v[i], at + 0.05));
      src.frequency.linearRampToValueAtTime(f0 * k.vary(0.12), at + s);
      am.gain.setTargetAtTime(Math.random() < 0.2 ? 0.0001 : 0.5, at, 0.04);
      at += s;
    }
    am.gain.setTargetAtTime(0.0001, at, 0.08);
    src.start(t); src.stop(at + 0.5);
    return at - t + 0.5;
  },
  raindrop(k, t, o) {
    const f = k.rnd(2500, 6000);
    k.tone('sine', f, f * 0.8, t, 0.01, 0.2, o, 0.0005);
    k.hiss(t, 0.004, 0.12, o, 'highpass', 4000, 4000, 0.7, 0.0003);
    return 0.05;
  },
  gust(k, t, o) {
    k.hiss(t, 1.8, 0.3, o, 'bandpass', 300, 600, 0.9, 1.2);
    return 3.1;
  },
};
export const SOUND_NAMES = Object.keys(SOUNDS);

// Per-sound level trims, set by rendering each sound offline through the whole mix and measuring
// its peak (docs/sound-peaks.html). 1 if unlisted. (Exported so the measuring page can zero them.)
export const TRIM = {
  step: 0.26, portal: 1.59, click: 0.52, knock: 0.46, clank: 0.43, clink: 0.59, thud: 0.38,
  rustle: 2.02, glassClink: 0.5, wrong: 0.44, undo: 0.39, finished: 1.03, failed: 0.45,
  furnace: 1.41, crackle: 1.51, bellows: 0.71, hammerBronze: 0.49, hammerStone: 0.52, water: 0.94,
  splash: 0.47, pourMetal: 0.69, creak: 0.67, ropeCreak: 0.66, gearWood: 0.56, gearIron: 0.37,
  treadStep: 0.48, steamHiss: 0.36, snift: 1.19, injection: 0.86, piston: 0.43, valve: 0.57,
  beamGroan: 0.69, gush: 0.98, grind: 1.12, jam: 0.48, snap: 0.38, fizz: 1.46, pour: 1.55,
  flame: 2.75, flare: 2.12, puff: 1.31, ember: 3.05, pop: 0.29, bang: 0.42, spark: 0.32,
  buzz: 0.77, bubbles: 0.66, pump: 1.71, gasHiss: 0.55, airIn: 1.76, drip: 0.61, grit: 1.39,
  frost: 2.68, swirl: 3.87, sizzle: 0.46, balance: 1.03, shutter: 0.53, watch: 1.17,
  clockTick: 1.64, bird: 1.57, reedRustle: 1.37, lap: 2.37, murmur: 1.08, raindrop: 0.97,
  gust: 2.59,
};
// How much of each goes to the room (0.6 if unlisted): the player's own handling is mostly dry.
const SEND = { click: 0.05, wrong: 0.1, undo: 0.1, finished: 0.35, failed: 0.2, step: 0.3, knock: 0.4, glassClink: 0.4, clink: 0.5, rustle: 0.3, fizz: 0.3, pour: 0.35, watch: 0.2, bang: 1, pop: 0.8, piston: 0.9, hammerBronze: 0.8, valve: 0.8 };

// ── Each room's own sound ────────────────────────────────────────────────────────────────────
// beds: noise (lp/hp or a band bp,q; gain; a slow swell of the filter) or a hum (a low tone).
// events: a sound every `every` [min, max] seconds (or every `period`, alternating `alt`), at a
// gain and pan drawn from their ranges; a `sequence` repeats [offset s, sound, gain, pan] each period.
export const AMBIENCE = {
  // The hall: a big timber room's soft dark air, and a long-case clock ticking somewhere across it.
  hall: {
    beds: [{ lp: 380, hp: 40, gain: 0.05, swell: 0.12, swellHz: 0.07 }, { hum: 55, gain: 0.004 }],
    events: [
      { period: 1, sound: 'clockTick', alt: true, gain: [0.16, 0.18], pan: [0.55, 0.6] },
      { every: [10, 24], sound: 'creak', gain: [0.06, 0.12], pan: [-0.8, 0.8] },
      { every: [14, 30], sound: 'knock', gain: [0.03, 0.06], pan: [-0.9, 0.9] },
    ],
  },
  // The smithy: the hearth's low fire, crackling, and the wind round the hut.
  smithy: {
    beds: [{ lp: 240, hp: 30, gain: 0.09, swell: 0.35, swellHz: 0.11 }, { bp: 420, q: 0.8, gain: 0.035, swell: 0.5, swellHz: 0.05 }],
    events: [
      { every: [0.15, 0.8], sound: 'crackle', gain: [0.12, 0.3], pan: [-0.3, 0.3] },
      { every: [7, 16], sound: 'gust', gain: [0.3, 0.55], pan: [-0.8, 0.8] },
    ],
  },
  // The Nile: the river running and lapping at the bank, birds, the reeds in the wind.
  nile: {
    beds: [{ bp: 700, q: 0.5, gain: 0.05, swell: 0.25, swellHz: 0.13 }, { bp: 4500, q: 0.7, gain: 0.012, swell: 0.6, swellHz: 0.09 }],
    events: [
      { every: [1.2, 3], sound: 'lap', gain: [0.2, 0.4], pan: [0.2, 0.8] },
      { every: [3, 9], sound: 'bird', gain: [0.12, 0.3], pan: [-0.9, 0.9] },
      { every: [5, 12], sound: 'reedRustle', gain: [0.2, 0.4], pan: [-0.6, 0.9] },
    ],
  },
  // The Greek and Roman courtyard: water in its channel, voices far off (no words), the wind.
  classical: {
    beds: [{ bp: 1800, q: 0.7, gain: 0.02, swell: 0.3, swellHz: 0.2 }, { bp: 380, q: 0.8, gain: 0.03, swell: 0.5, swellHz: 0.06 }],
    events: [
      { every: [3, 6], sound: 'water', gain: [0.1, 0.2], pan: [-0.5, 0.5] },
      { every: [2.5, 6], sound: 'murmur', gain: [0.1, 0.2], pan: [-0.9, 0.9] },
      { every: [9, 20], sound: 'gust', gain: [0.2, 0.4], pan: [-0.8, 0.8] },
    ],
  },
  // Boyle's room: candle-quiet, the panelling creaking now and then, a candle sputtering.
  lab1660: {
    beds: [{ lp: 320, hp: 50, gain: 0.022, swell: 0.08, swellHz: 0.05 }],
    events: [
      { every: [9, 24], sound: 'creak', gain: [0.07, 0.15], pan: [-0.9, 0.9] },
      { every: [14, 30], sound: 'ember', gain: [0.04, 0.08], pan: [-0.4, 0.4] },
    ],
  },
  // The chemist's room: the brick furnace roaring under its hood, crackling, worked by the bellows.
  lab1700: {
    beds: [{ lp: 260, hp: 35, gain: 0.08, swell: 0.25, swellHz: 0.09 }, { hum: 46, gain: 0.004 }],
    events: [
      { every: [0.2, 1.1], sound: 'crackle', gain: [0.08, 0.22], pan: [-0.6, -0.1] },
      { every: [10, 22], sound: 'bellows', gain: [0.15, 0.3], pan: [-0.6, -0.2] },
    ],
  },
  // The electrical lecture room: the gaslight's hiss, and rain on the window.
  lab1800: {
    beds: [{ hp: 4500, lp: 9000, gain: 0.008 }, { bp: 2600, q: 0.6, gain: 0.025, swell: 0.2, swellHz: 0.15 }],
    events: [
      { every: [0.03, 0.14], sound: 'raindrop', gain: [0.04, 0.15], pan: [0.3, 0.9] },
      { every: [12, 30], sound: 'creak', gain: [0.05, 0.1], pan: [-0.9, 0.9] },
    ],
  },
  // The engine house: the boiler fire roaring, and the engine's stroke every five seconds (twelve a
  // minute, docs/research/workshops-steam-and-parts.md): the regulator clanks open and steam hisses
  // in, the snifting valve sneezes, the regulator shuts, the injection rushes, the piston drops
  // hard, the beam groans, and outside the water spills into the drain.
  steam: {
    beds: [{ lp: 200, hp: 25, gain: 0.1, swell: 0.2, swellHz: 0.08 }, { hum: 38, gain: 0.008 }],
    events: [
      { period: 5, sequence: [[0, 'valve', 0.45, 0.3], [0.05, 'steamHiss', 0.3, 0.3], [1.6, 'snift', 0.3, 0.4], [2.2, 'valve', 0.35, 0.3], [2.3, 'injection', 0.35, 0.3], [2.65, 'piston', 0.55, 0.2], [2.8, 'beamGroan', 0.3, 0], [3.6, 'gush', 0.25, -0.6]] },
      { every: [0.4, 1.5], sound: 'crackle', gain: [0.06, 0.15], pan: [-0.3, 0.3] },
    ],
  },
};

// Sounds that run while something does: the lab furnace by its heat, a fizz by its rate, a coil
// while current flows, running water, the boiler, steam escaping.
export const LOOPS = {
  furnace: { beds: [{ lp: 300, hp: 30, gain: 0.12, swell: 0.3, swellHz: 0.13 }, { bp: 150, q: 0.8, gain: 0.08 }], grains: { sound: 'crackle', every: [0.15, 0.7], gain: 0.25 } },
  fizz: { beds: [{ hp: 6000, lp: 12000, gain: 0.05 }], grains: { sound: 'fizz', every: [1.6, 2], gain: 0.5 } },
  coil: { beds: [{ buzz: 100, gain: 0.05 }] },
  water: { beds: [{ bp: 800, q: 0.6, gain: 0.08, swell: 0.3, swellHz: 0.3 }], grains: { sound: 'lap', every: [0.6, 1.5], gain: 0.3 } },
  boiler: { beds: [{ lp: 180, hp: 25, gain: 0.12, swell: 0.2, swellHz: 0.08 }, { hum: 40, gain: 0.01 }] },
  steam: { beds: [{ hp: 2500, lp: 9000, gain: 0.05 }] },
};

/**
 * opts.context: an AudioContext, an OfflineAudioContext or a stand-in to use instead of making one.
 * opts.startMuted: start silent (from ?mute). opts.now: a clock in seconds (for the idle check).
 */
export function createSound(opts = {}) {
  let ctx = null, master = null, bus = null, verbIn = null, verb = null, noise = null, curve = null, kit = null;
  let muted = !!opts.startMuted, hidden = false, idle = false, ambience = null, amb = null, space = null;
  let listener = null, offline = false;
  const now = opts.now ?? (() => (globalThis.performance?.now?.() ?? Date.now()) / 1000);
  let lastInput = now();
  const limiter = createVoiceLimiter();
  const ear = createMachineEar();
  const loops = new Map(); // name -> {g, nodes, gens, level, rate}
  const irs = {};

  const silent = () => soundShouldBeSilent({ hidden, userMuted: muted, idle });
  // Clean-up timers: none when rendering offline (the render runs faster than the clock).
  const later = (fn, ms) => { if (offline) return; const h = setTimeout(fn, ms); h?.unref?.(); };

  function build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!opts.context && !AC) return false;
    ctx = opts.context ?? new AC();
    offline = typeof ctx.startRendering === 'function';
    bus = ctx.createGain();
    bus.gain.value = HEADROOM;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18; glue.knee.value = 10; glue.ratio.value = 3; glue.attack.value = 0.005; glue.release.value = 0.25;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.09;
    master = ctx.createGain();
    master.master = true;
    master.gain.value = silent() ? 0 : MASTER;
    bus.connect(glue).connect(limit).connect(master).connect(ctx.destination);
    verbIn = ctx.createGain();
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
    kit = makeKit(ctx, noise, curve);
    if (!offline) {
      // The room's events are scheduled a little ahead; and every few seconds, the idle check.
      setInterval(() => schedule(0.6), 200)?.unref?.();
      setInterval(checkIdle, 5000)?.unref?.();
    }
    return true;
  }

  /** Called on every key, click and touch: makes the context the first time, if sound is allowed. */
  function unlock() {
    lastInput = now();
    if (idle) { idle = false; apply(); return; }
    if (silent()) return;
    if (!ctx && !build()) return;
    if (ctx.state === 'suspended' && !offline) ctx.resume?.();
    if (ambience && !amb) startAmbience(ambience);
  }

  function apply() {
    if (!ctx) { if (!silent()) unlock(); return; }
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues?.(t);
    master.gain.setValueAtTime(silent() ? 0 : MASTER, t);
    if (offline) return;
    if (silent()) ctx.suspend?.();
    else { ctx.resume?.(); if (ambience && !amb) startAmbience(ambience); }
  }

  /** Nobody has touched a key, the mouse or the screen for IDLE_SECS: fall silent until they do. */
  function checkIdle() {
    if (!idle && now() - lastInput > IDLE_SECS) { idle = true; apply(); }
  }

  // ── the room ──────────────────────────────────────────────────────────────────────────────
  /** A stereo impulse response: decaying noise that darkens as it dies, with early reflections. */
  function makeImpulse(p) {
    const sr = ctx.sampleRate, pre = Math.floor(p.pre * sr), len = pre + Math.ceil((p.decay * 1.05 + 0.05) * sr);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let y = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr;
        const fc = Math.min(sr * 0.45, 250 + p.bright * 9000 * Math.exp((-4 * t) / p.decay));
        const a = Math.exp((-2 * Math.PI * fc) / sr);
        y = (1 - a) * (Math.random() * 2 - 1) + a * y;
        d[i] = y * Math.exp((-6.9 * t) / p.decay) * Math.sqrt(Math.sqrt((1 + a) / (1 - a)));
      }
      for (let k = 0; k < 8; k++) {
        const i = pre + Math.floor((0.002 + Math.random() * (0.012 + p.decay * 0.015)) * sr);
        if (i < len) d[i] += (Math.random() < 0.5 ? -1 : 1) * 3 * (1 - k / 10);
      }
    }
    return buf;
  }
  function setSpace(id) {
    const p = ROOM_REVERB[id];
    if (!p || space === id || !ctx) return;
    space = id;
    irs[id] ??= makeImpulse(p);
    const c = ctx.createConvolver();
    c.buffer = irs[id];
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(p.wet, t + 0.7);
    verbIn.connect(c);
    c.connect(g).connect(bus);
    if (verb) {
      const old = verb;
      old.g.gain.cancelScheduledValues?.(t);
      old.g.gain.setValueAtTime(old.g.gain.value, t);
      old.g.gain.linearRampToValueAtTime(0, t + 0.7);
      later(() => { try { verbIn.disconnect(old.c); old.g.disconnect(); } catch { /* gone already */ } }, 900 + old.decay * 1000);
    }
    verb = { c, g, decay: p.decay };
  }

  // ── voices ────────────────────────────────────────────────────────────────────────────────
  function voiceOut(gain, pan, send, dest = bus) {
    const g = ctx.createGain();
    g.gain.value = gain;
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
    node.connect(dest);
    if (send > 0) { const s = ctx.createGain(); s.gain.value = send; node.connect(s).connect(verbIn); }
    return g;
  }
  function playCue(c) {
    const fn = SOUNDS[c?.name];
    if (!fn) return false;
    const t = ctx.currentTime;
    const ok = limiter.admit(c.name, t, clamp01(c.gain ?? 1));
    if (!ok) return false;
    if (ok.steal) { try { ok.steal.gain.cancelScheduledValues?.(t); ok.steal.gain.setTargetAtTime(0, t, 0.02); } catch { /* gone */ } }
    const g = voiceOut(ok.gain * (TRIM[c.name] ?? 1), fin(c.pan), SEND[c.name] ?? 0.6);
    const len = fin(fn(kit, t + 0.002, g, c), 0.5);
    limiter.started(c.name, t, clamp01(c.gain ?? 1), g, len);
    later(() => { try { g.disconnect(); } catch { /* gone */ } }, len * 1000 + 3000);
    return true;
  }

  // ── beds, events and loops ────────────────────────────────────────────────────────────────
  function startBeds(beds, out, t) {
    const nodes = [];
    for (const b of beds) {
      const g = ctx.createGain();
      g.gain.value = b.gain;
      g.connect(out);
      if (b.hum || b.buzz) {
        const o = ctx.createOscillator();
        o.type = b.buzz ? 'sawtooth' : 'sine';
        o.frequency.value = b.hum || b.buzz;
        if (b.buzz) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2; o.connect(f).connect(g); } else o.connect(g);
        o.start(t); nodes.push(o);
        continue;
      }
      const s = ctx.createBufferSource();
      s.buffer = noise; s.loop = true;
      let f;
      if (b.bp) { f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = b.bp; f.Q.value = b.q ?? 0.7; s.connect(f).connect(g); }
      else {
        const lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = b.lp ?? 8000; hp.type = 'highpass'; hp.frequency.value = b.hp ?? 20;
        s.connect(hp).connect(lp).connect(g); f = lp;
      }
      s.start(t, Math.random() * 1.5); nodes.push(s);
      if (b.swell) {
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = b.swellHz ?? 0.07; lg.gain.value = f.frequency.value * b.swell;
        lfo.connect(lg).connect(f.frequency);
        lfo.start(t); nodes.push(lfo);
      }
    }
    return nodes;
  }
  const pick = (r) => (Array.isArray(r) ? r[0] + Math.random() * (r[1] - r[0]) : fin(r, 0));
  /** An event generator for a room or a loop: when it next fires, and what it plays. */
  function generator(e, out) {
    let n = 0;
    const fire = (t, name, gain, pan, extra) => {
      if (!SOUNDS[name]) return;
      const g = voiceOut(gain * (TRIM[name] ?? 1), pan, 0, out);
      const len = fin(SOUNDS[name](kit, t, g, extra), 1);
      later(() => { try { g.disconnect(); } catch { /* gone */ } }, (t - ctx.currentTime + len) * 1000 + 2000);
    };
    return {
      next: ctx.currentTime + (e.period ? 0.3 : pick(e.every)),
      fire(t) {
        if (e.sequence) for (const [dt, name, gain, pan] of e.sequence) fire(t + dt, name, gain, pan ?? 0);
        else fire(t, e.sound, pick(e.gain), pick(e.pan), { alt: !!e.alt && n % 2 === 1, rate: e.rate?.() });
        n++;
      },
      step: () => (e.period ? e.period : pick(e.every)),
    };
  }
  /** Schedule every running generator's events up to `horizon` seconds ahead. Nothing while silent. */
  function schedule(horizon = 0.6) {
    if (!ctx || silent() || (!offline && ctx.state !== 'running')) return;
    const t0 = ctx.currentTime, until = t0 + horizon;
    const gens = [...(amb?.gens ?? []), ...[...loops.values()].flatMap((l) => l.gens)];
    for (const g of gens) {
      if (g.next < t0) g.next = t0 + 0.02;
      let n = 0;
      while (g.next < until && n++ < 400) { g.fire(g.next); g.next += Math.max(0.02, g.step()); }
    }
  }

  function startAmbience(id) {
    const p = AMBIENCE[id];
    if (!p || !ctx) return;
    setSpace(id);
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 2);
    g.connect(bus);
    const send = ctx.createGain(); send.gain.value = 0.8; g.connect(send).connect(verbIn);
    amb = { id, g, nodes: startBeds(p.beds, g, t), gens: p.events.map((e) => generator(e, g)) };
  }
  function fadeOut(old, secs = 1.5) {
    const t = ctx.currentTime;
    old.g.gain.cancelScheduledValues?.(t);
    old.g.gain.setValueAtTime(old.g.gain.value, t);
    old.g.gain.linearRampToValueAtTime(0, t + secs);
    old.gens = [];
    later(() => { for (const n of old.nodes) { try { n.stop(); } catch { /* stopped */ } } try { old.g.disconnect(); } catch { /* gone */ } }, secs * 1000 + 200);
  }
  function stopAmbience() { if (amb && ctx) fadeOut(amb); amb = null; }
  function stopLoops() { for (const l of loops.values()) fadeOut(l, 0.8); loops.clear(); }

  function setLoop(name, level, rate) {
    const p = LOOPS[name];
    if (!p) return;
    level = clamp01(level);
    const l = loops.get(name);
    if (level <= 0.001) { if (l) { fadeOut(l, 0.8); loops.delete(name); } return; }
    if (l) {
      if (rate != null) l.rate = clamp01(rate);
      l.level = level; l.g.gain.setTargetAtTime(level, ctx.currentTime, 0.3);
      return;
    }
    if (!ctx || silent()) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(level, t, 0.3);
    g.connect(bus);
    const send = ctx.createGain(); send.gain.value = 0.5; g.connect(send).connect(verbIn);
    const loop = { g, nodes: startBeds(p.beds, g, t), level, rate: clamp01(rate ?? 0.5), gens: [] };
    if (p.grains) loop.gens.push(generator({ ...p.grains, gain: [p.grains.gain, p.grains.gain], pan: [-0.2, 0.2], rate: () => loop.rate }, g));
    loops.set(name, loop);
  }

  function play(x) {
    if (Array.isArray(x)) { let any = false; for (const y of x) any = play(y) || any; return any; }
    if (!x || silent() || !ctx) return false;
    const c = typeof x.name === 'string' && x.type == null ? x : cueFor(x, listener);
    return c ? playCue(c) : false;
  }

  return {
    unlock,
    setMuted(b) { muted = !!b; apply(); },
    get muted() { return muted; },
    /** The page's visibility: hidden means silent, whatever the mute says. */
    setHidden(b) { hidden = !!b; apply(); },
    get hidden() { return hidden; },
    /** True while silent because nobody has touched anything for IDLE_SECS. */
    get idle() { return idle; },
    checkIdle,
    /** Note a key, click or touch (the same as unlock: it never makes a sound by itself). */
    noteInput: unlock,
    /** A cue {name, gain, pan, rate?}, a game event, or a list of either. True if anything started. */
    play,
    /** Every sound of one labAct outcome ({results, notes}), after the action's own. How many started. */
    playLab(out, action) { return labCues(out, action).filter((c) => play(c)).length; },
    /** The solver's report for this frame: its gears, steps, ropes and strokes. How many started. */
    hearMachine(report, parts, dt) { return ear.hear(report, parts, dt, listener).filter((c) => play(c)).length; },
    resetMachine() { ear.reset(); },
    setListener(l) { listener = l && l.pos ? l : null; },
    /** The place's background sound and its room, crossfaded. Unknown places are ignored. */
    setAmbience(id) {
      if (!AMBIENCE[id] || id === ambience) return;
      ambience = id;
      if (ctx) stopLoops();
      stopAmbience();
      if (ctx && !silent()) startAmbience(id);
    },
    get ambience() { return ambience; },
    get space() { return space; },
    /** Just the room's reverb, without its ambience. */
    setSpace(id) { if (ctx) setSpace(id); },
    /** A running sound, 0..1 (0 stops it); rate 0..1 for those that have one (fizz, furnace crackle). */
    setLoop,
    get loops() { return [...loops.keys()]; },
    /** Schedule the room's own events `horizon` seconds ahead (for offline rendering and tests). */
    tickAmbience(horizon) { schedule(fin(horizon, 0.6)); },
    /** How many of one sound are ringing. */
    voices(name) { return limiter.countOf(name); },
    get context() { return ctx; },
  };
}
