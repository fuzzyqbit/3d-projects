// Measuring the sounds without hearing them: each cue, room and loop is rendered through the whole
// mix (bus, glue, limiter, master) into an OfflineAudioContext, which never reaches the speakers,
// and its peak and loudness are read off the samples. Used by docs/sound-peaks.html to set the
// trims in sound.js. Browser only (node has no OfflineAudioContext).
import { createSound, SOUND_NAMES, AMBIENCE, LOOPS, TRIM } from './sound.js';

// Chrome's compressors start clamped and let go over the first second, so a sound measured at
// t = 0 reads far too quiet: everything here is played from t = 1 s.
const SR = 44100, START = 1;
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

function measure(buf) {
  let peak = 0, sum = 0, n = 0, nan = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (!Number.isFinite(v)) { nan++; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sum += v * v; n++;
    }
  }
  return { peak, peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, n))), nan };
}

/** Render one setup for `secs` seconds after START; setup(sound) plays whatever is to be measured. */
export async function render(secs, setup, room = 'hall') {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const ctx = new OAC(2, Math.ceil(SR * (secs + START)), SR);
  const s = createSound({ context: ctx });
  s.unlock();
  if (room) s.setAmbience(room);
  ctx.suspend(START).then(() => { setup(s, ctx); ctx.resume(); });
  return measure(await ctx.startRendering());
}

/** The trims as they stand, and a way to switch them off for raw measurements. */
export function setTrims(t) { for (const k of Object.keys(TRIM)) delete TRIM[k]; Object.assign(TRIM, t); }
export const trims = () => ({ ...TRIM });

/** Each cue's raw peak at gain 1, measured quietly (at `probe`) so no compressor bends it. */
export async function measureRaw(names = SOUND_NAMES, probe = 0.02) {
  const was = trims(), out = {};
  setTrims({});
  try {
    for (const name of names) {
      const m = await render(3, (s) => { s.setSpace('hall'); s.play({ name, gain: probe, pan: 0, rate: 1 }); }, null);
      out[name] = m.peakDb - 20 * Math.log10(probe);
    }
  } finally { setTrims(was); }
  return out;
}

/** Every cue at full gain, alone: the hall's reverb (the longest) but no ambience under it. */
export async function measureCues(names = SOUND_NAMES) {
  const out = {};
  for (const name of names) {
    out[name] = await render(3, (s) => { s.setSpace('hall'); s.play({ name, gain: 1, pan: 0, rate: 1 }); }, null);
  }
  return out;
}

/** The same cue played six times at once, as loud as the limiter allows. */
export async function measureStack(name, n = 6) {
  return render(3, (s) => { s.setSpace('hall'); for (let i = 0; i < n; i++) s.play({ name, gain: 1, pan: 0 }); }, null);
}

/** Each room's ambience, 20 s of it (beds and its own events). */
export async function measureRooms(secs = 20) {
  const out = {};
  for (const id of Object.keys(AMBIENCE)) out[id] = await render(secs, (s) => s.tickAmbience(secs), id);
  return out;
}

/** Each loop at full level, in the lab, over the lab's own ambience. */
export async function measureLoops(secs = 8) {
  const out = {};
  for (const name of Object.keys(LOOPS)) out[name] = await render(secs, (s) => { s.setLoop(name, 1, 1); s.tickAmbience(secs); }, 'lab1700');
  return out;
}

/** The worst case: the loudest room, two loops and a burst of the loudest cues together. */
export async function measureWorst() {
  return render(6, (s) => {
    s.setLoop('furnace', 1, 1); s.setLoop('boiler', 1);
    for (const name of ['bang', 'piston', 'hammerBronze', 'pop', 'spark', 'valve', 'snap', 'bellows', 'jam']) s.play({ name, gain: 1, pan: 0 });
    s.tickAmbience(6);
  }, 'steam');
}
