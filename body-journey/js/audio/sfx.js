// Sounds, all made with Web Audio (oscillators, filtered noise, envelopes): nothing recorded, nothing downloaded.
// Everything goes through the mixer's bus, so a muted or hidden page makes no sound. The context starts on the first
// gesture (mixer.unlock). Cues are a few seconds at most; a slow body drone and a heartbeat sit under the Journey.
import { createVoiceLimiter } from './mix.js';

export function createSfx(mixer) {
  const limiter = createVoiceLimiter();
  let noise = null, drone = null;

  const ready = () => mixer.ctx && mixer.bus && mixer.isAudible();
  const noiseBuf = (ctx) => {
    if (noise) return noise;
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  };
  const env = (ctx, g, t, a, peak, dur) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  };
  const tone = (ctx, out, t, f0, f1, dur, peak, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(ctx, g, t, 0.01, peak, dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  };
  const hiss = (ctx, out, t, f0, f1, dur, peak) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf(ctx); f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    env(ctx, g, t, 0.02, peak, dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
  };

  // name -> (ctx, out, t) draws the sound into `out` starting at time t.
  const CUES = {
    dash: (c, o, t) => hiss(c, o, t, 2400, 500, 0.3, 0.5),
    slam: (c, o, t) => { tone(c, o, t, 140, 38, 0.8, 0.9); hiss(c, o, t, 900, 120, 0.4, 0.4); },
    engulf: (c, o, t) => { tone(c, o, t, 180, 520, 0.25, 0.5); tone(c, o, t + 0.2, 520, 140, 0.35, 0.4); },
    pop: (c, o, t) => { tone(c, o, t, 600, 150, 0.15, 0.4); hiss(c, o, t, 3000, 800, 0.1, 0.25); },
    hurt: (c, o, t) => tone(c, o, t, 260, 90, 0.25, 0.5, 'triangle'),
    pickup: (c, o, t) => { tone(c, o, t, 520, 780, 0.15, 0.3); tone(c, o, t + 0.12, 780, 1040, 0.3, 0.3); },
    chime: (c, o, t) => { tone(c, o, t, 660, 660, 1.1, 0.25); tone(c, o, t + 0.01, 990, 990, 0.9, 0.12); },
    // the heartbeat: a soft low thump ("lub": the valves between chambers closing) and a sharper, higher one a beat later ("dub": the exit valves)
    lub: (c, o, t) => { tone(c, o, t, 78, 42, 0.22, 0.85); tone(c, o, t + 0.02, 150, 60, 0.12, 0.25, 'triangle'); },
    dub: (c, o, t) => { tone(c, o, t, 108, 56, 0.17, 0.6); tone(c, o, t + 0.01, 210, 80, 0.09, 0.2, 'triangle'); },
    splash: (c, o, t) => hiss(c, o, t, 1400, 300, 0.4, 0.3),
    bossSlam: (c, o, t) => { tone(c, o, t, 90, 28, 1.1, 1.0); tone(c, o, t, 180, 40, 0.6, 0.5, 'triangle'); hiss(c, o, t, 700, 80, 0.7, 0.55); },
    wave: (c, o, t) => { tone(c, o, t, 220, 330, 0.5, 0.3, 'triangle'); tone(c, o, t + 0.18, 330, 495, 0.6, 0.3, 'triangle'); },
    win: (c, o, t) => { [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.13, f, f, 0.9, 0.28)); },
    lose: (c, o, t) => { [392, 330, 262, 196].forEach((f, i) => tone(c, o, t + i * 0.2, f, f * 0.96, 0.8, 0.28, 'triangle')); },
  };

  return {
    /** Play a cue by name at `gain` (0..1). Does nothing if the page is muted or hidden or the audio is not unlocked. */
    play(name, gain = 1) {
      if (!ready() || !CUES[name]) return false;
      const ctx = mixer.ctx, now = ctx.currentTime;
      const a = limiter.admit(name, now, gain);
      if (!a) return false;
      const out = ctx.createGain();
      out.gain.value = a.gain;
      out.connect(mixer.bus);
      CUES[name](ctx, out, now);
      limiter.started(name, now, gain, out);
      if (a.steal?.gain) a.steal.gain.setTargetAtTime?.(0, now, 0.03);
      return true;
    },
    /** A slow low body drone (blood, breath); on while the Journey runs. */
    setAmbient(on) {
      const ctx = mixer.ctx;
      if (!ctx || !mixer.bus) return;
      if (on && !drone) {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.frequency.value = 55; o2.frequency.value = 55.7; lp.type = 'lowpass'; lp.frequency.value = 160; g.gain.value = 0.05;
        o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(mixer.bus); o.start(); o2.start();
        drone = { stop() { try { o.stop(); o2.stop(); } catch { /* already stopped */ } g.disconnect(); } };
      } else if (!on && drone) { drone.stop(); drone = null; }
    },
    cues: Object.keys(CUES),
  };
}
