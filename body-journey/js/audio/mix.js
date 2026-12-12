// The mix: one master that is shut whenever the page is muted (?mute, or the M key) OR hidden, and reopened when the
// page is shown again. Ported in spirit from Boarding Party (audio/mix.js + the hidden/mute handling in app.js): never
// make a sound from a hidden tab, and ?mute starts silent. Bus -> glue compressor -> limiter -> master -> speakers.
// Everything that decides things is plain data, so it is testable in node with a stub AudioContext.

const MASTER = 0.8;
const HEADROOM = 0.25; // everything into the bus is turned down 12 dB before the glue

/**
 * createMixer({muted, context}): context is an AudioContext (or a stub), null for none, or left out to make one on the
 * first user gesture (unlock). Returns {setMuted, setHidden, isAudible, unlock, ctx, master, bus}.
 */
export function createMixer({ muted = false, context } = {}) {
  let ctx = context ?? null, master = null, bus = null;
  let isMuted = !!muted, hidden = false;
  const audible = () => !isMuted && !hidden;

  function build() {
    master = ctx.createGain();
    master.gain.value = audible() ? MASTER : 0;
    bus = ctx.createGain();
    bus.gain.value = HEADROOM;
    if (ctx.createDynamicsCompressor) {
      const glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -18; glue.knee.value = 10; glue.ratio.value = 3; glue.attack.value = 0.005; glue.release.value = 0.25;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.09;
      bus.connect(glue); glue.connect(limit); limit.connect(master);
    } else bus.connect(master);
    master.connect(ctx.destination);
    if (hidden) ctx.suspend?.();
  }
  if (ctx) build();

  function apply() {
    if (!ctx || !master) return;
    const target = audible() ? MASTER : 0;
    // A hidden page goes silent at once (no ramp: the context is suspended next); otherwise a short fade avoids clicks.
    if (hidden || !master.gain.setTargetAtTime) master.gain.value = target;
    else master.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
    if (hidden) { if (ctx.state === 'running') ctx.suspend?.(); }
    else if (ctx.state === 'suspended') ctx.resume?.();
  }

  return {
    get ctx() { return ctx; },
    get master() { return master; },
    get bus() { return bus; },
    get muted() { return isMuted; },
    get hidden() { return hidden; },
    isAudible: audible,
    setMuted(m) { isMuted = !!m; apply(); },
    setHidden(h) { hidden = !!h; apply(); },
    /** Make the context on the first user gesture (browsers refuse earlier); a hidden page stays suspended. */
    unlock() {
      if (!ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        build();
      }
      apply();
    },
  };
}

/**
 * Wire a mixer to the page: ?mute starts silent, the M key toggles the user's mute, visibilitychange shuts the sound
 * while the page is hidden and reopens it when shown (unless muted), and the first gesture unlocks the audio.
 */
export function bindPageAudio(mixer, { doc = globalThis.document, win = null, search = globalThis.location?.search ?? '' } = {}) {
  let userMuted = new URLSearchParams(search).has('mute');
  mixer.setMuted(userMuted);
  mixer.setHidden(!!doc?.hidden);
  doc?.addEventListener('visibilitychange', () => mixer.setHidden(!!doc.hidden));
  if (win) {
    for (const t of ['pointerdown', 'keydown', 'touchstart']) win.addEventListener(t, () => mixer.unlock(), { passive: true });
    win.addEventListener('keydown', (e) => { if (e.code === 'KeyM') { userMuted = !userMuted; mixer.setMuted(userMuted); } });
  }
  return { get userMuted() { return userMuted; } };
}

// ── Voice limiting (ported from Boarding Party) ─────────────────────────────
// Rough lengths (s) of each sound, for bookkeeping; anything unlisted counts as 0.3 s.
export const CUE_LEN = { dash: 0.35, slam: 0.9, engulf: 0.6, pop: 0.25, hurt: 0.3, pickup: 0.5, chime: 1.2, splash: 0.5, bossSlam: 1.2, wave: 0.8, win: 1.5, lose: 1.4, lub: 0.3, dub: 0.25 };
// How many of each may ring together, and the least gap between two starts of the same sound.
export const CUE_CAP = { dash: 2, slam: 2, engulf: 2, pop: 5, hurt: 2, pickup: 2, chime: 1, splash: 3, bossSlam: 1, wave: 1, win: 1, lose: 1, lub: 1, dub: 1 };
export const CUE_GAP = { pop: 0.04, splash: 0.08 };

/**
 * Decides whether a sound may start, at what gain, and which ringing sound (if any) it cuts off.
 * admit(name, now, gain) -> {gain, steal} or null. When a kind is full, a clearly louder sound cuts the quietest;
 * otherwise it is dropped. Sounds of one name stack more quietly (1/sqrt of how many ring), so thirty pops at once
 * are a handful of pops, not noise.
 */
export function createVoiceLimiter({ total = 24, caps = CUE_CAP, gaps = CUE_GAP, lens = CUE_LEN, defaultCap = 4, merge = 0.02 } = {}) {
  let active = []; // {name, start, end, gain, handle}
  const prune = (now) => { if (active.some((v) => v.end <= now)) active = active.filter((v) => v.end > now); };
  return {
    get count() { return active.length; },
    admit(name, now, gain) {
      prune(now);
      if (gain <= 0.001) return null;
      const same = active.filter((v) => v.name === name);
      const latest = same.reduce((a, v) => (!a || v.start > a.start ? v : a), null);
      if (latest && now - latest.start < Math.max(merge, gaps[name] ?? 0) && gain <= latest.gain * 1.5) return null;
      let steal = null;
      const cap = caps[name] ?? defaultCap;
      const pool = same.length >= cap ? same : active.length >= total ? active : null;
      if (pool) {
        const quiet = pool.reduce((a, v) => (v.gain < a.gain || (v.gain === a.gain && v.start < a.start) ? v : a));
        if (gain < quiet.gain * 1.25) return null;
        steal = quiet;
        active = active.filter((v) => v !== quiet);
      }
      const stack = active.filter((v) => v.name === name).length;
      return { gain: gain / Math.sqrt(1 + 0.35 * stack), steal: steal ? steal.handle : null, stolen: steal };
    },
    /** Record a sound that did start (after admit said yes), with the gain it asked for (before stacking). */
    started(name, now, gain, handle = null) {
      active.push({ name, start: now, end: now + (lens[name] ?? 0.3), gain, handle });
    },
  };
}
