// Measuring the sounds without hearing them: each cue, room and loop is rendered through the whole
// mix (bus, glue, limiter, master) into an OfflineAudioContext, which never reaches the speakers,
// and its peak and loudness are read off the samples. Used by docs/sound-peaks.html to set the
// trims in sound.js. Browser only (node has no OfflineAudioContext).
import { createSound, SOUND_NAMES, AMBIENCE, LOOPS, TRIM, FIGHT_BEDS } from './sound.js';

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
export async function render(secs, setup, room = 'hq') {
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
      const m = await render(3, (s) => { s.setSpace('hq'); s.play({ name, gain: probe, pan: 0, rate: 1 }); }, null);
      out[name] = m.peakDb - 20 * Math.log10(probe);
    }
  } finally { setTrims(was); }
  return out;
}

/** Every cue at full gain, alone: headquarters' reverb (the longest) but no ambience under it. */
export async function measureCues(names = SOUND_NAMES) {
  const out = {};
  for (const name of names) {
    out[name] = await render(3, (s) => { s.setSpace('hq'); s.play({ name, gain: 1, pan: 0, rate: 1 }); }, null);
  }
  return out;
}

/** The same cue played six times at once, as loud as the limiter allows. */
export async function measureStack(name, n = 6) {
  return render(3, (s) => { s.setSpace('hq'); for (let i = 0; i < n; i++) s.play({ name, gain: 1, pan: 0 }); }, null);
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
  for (const name of Object.keys(LOOPS)) out[name] = await render(secs, (s) => { s.setLoop(name, 1, 1); s.tickAmbience(secs); }, 'steam');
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

// Everything a boss fight can do in one instant, close round the agent (the listener is at the
// origin): seven blasters, nine lances, hits, shields, three flashing out, rifts, the Curator's blink
// and escape, the agent hurt and recalled, a mate down, the radio.
function fightBurst() {
  const at = (x, z) => ({ x, y: 1.2, z });
  const agent = { kind: 'player' }, mate = { kind: 'mate' }, foe = { kind: 'grunt' };
  const out = [{ type: 'shot', team: 'guard', owner: agent, pos: at(0, 0) }];
  for (let i = 0; i < 6; i++) out.push({ type: 'shot', team: 'guard', owner: mate, pos: at(1 + i, 1) });
  for (let i = 0; i < 9; i++) out.push({ type: 'shot', team: 'collector', owner: foe, pos: at(i - 4, -3), heavy: i < 3 });
  for (let i = 0; i < 4; i++) out.push({ type: 'boltHitEntity', pos: at(i - 2, -2), target: foe }, { type: 'boltHitWall', pos: at(i - 2, 2) }, { type: 'boltHitGround', pos: at(i - 2, 1) });
  for (let i = 0; i < 3; i++) out.push({ type: 'stunned', target: foe, pos: at(i, -2), byPlayer: true }, { type: 'shieldBlock', pos: at(i, -3) }, { type: 'riftOpen', pos: at(i * 2, -4) });
  out.push({ type: 'hurt', target: agent, amount: 40 }, { type: 'down', target: mate }, { type: 'riftOpen', pos: at(0, -3), blink: true }, { type: 'bossEscapes', pos: at(0, -3) },
    { type: 'recalled' }, { type: 'callout', who: 'Idris', text: '', pos: at(1, 1) }, { type: 'reload' });
  return out;
}

/**
 * The loudest moment of the game: the Curator's fight over the engine house. The engine running
 * (in the mission it stands stopped, so this is louder than the real thing), the boiler, the
 * fight's bed fully in, and then the whole burst at once, three times half a second apart.
 */
export async function measureFight() {
  return render(8, (s, ctx) => {
    s.setListener({ pos: { x: 0, y: 1.6, z: 0 }, yaw: 0 });
    s.play({ type: 'startEncounter', id: 'curator' });
    s.setLoop('boiler', 1);
    s.tickAmbience(8);
    [2.5, 3, 3.5].forEach((dt) => ctx.suspend(START + dt).then(() => { s.play(fightBurst()); ctx.resume(); }));
  }, 'steam');
}

/** Each world's fight bed over its own room, 12 s (the bed is fully in after 2). */
export async function measureBeds(secs = 12) {
  const out = {};
  for (const id of Object.keys(FIGHT_BEDS)) out[id] = await render(secs, (s) => { s.play({ type: 'startEncounter', id: 'x' }); s.tickAmbience(secs); }, id);
  return out;
}
