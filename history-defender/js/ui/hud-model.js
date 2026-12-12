// The HUD's words and numbers, kept apart from the DOM so they can be tested. Pure.
// (After Boarding Party's ui/model.js: its squad line and clock; the rest is this game's.)

export const BOSS_NAME = 'THE CURATOR';

export function formatTime(s) {
  s = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Where a hit came from, as a screen angle (radians, 0 ahead, clockwise) for a player at pos facing yaw. */
export function hurtAngle(from, pos, yaw) {
  const dx = from.x - pos.x, dz = from.z - pos.z;
  return Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw));
}

/**
 * The scanner's ring for a strength 0..1: how bright it is and how fast it ticks (a second).
 * Dark and silent at 0; brighter and quicker as the thing that does not belong comes nearer;
 * steady (lit, no tick) at 1, on top of it.
 */
export function scannerRing(strength) {
  const k = Math.max(0, Math.min(1, Number(strength) || 0));
  if (k <= 0) return { opacity: 0, rate: 0, steady: false };
  if (k >= 1) return { opacity: 1, rate: 0, steady: true };
  return { opacity: 0.18 + 0.72 * k, rate: 0.8 + 5.2 * k * k, steady: false };
}

/** How far each arm of the "+" stands off the centre (px): wider moving, widest running, closed down the sights. */
export function crosshairGap(p) {
  const v = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0);
  return Math.min(22, (p.ads ? 2 : 5) + v * (p.ads ? 0.6 : 1.6));
}

export const foundText = (found, of) => (of ? `Out of place ${found ?? 0}/${of}` : '');
/** Where the things are sent home (the Vault): how many have gone, and the time engine's overload as it rises with them. */
export const overloadText = (found, of, load) => (of ? `Sent home ${found ?? 0}/${of} · engine overload ${Math.round(Math.max(0, Math.min(1, Number(load) || 0)) * 100)}%` : '');

/** The mission clock: {text, over (past par)} or null when there is none. */
export const clockOf = (time, par) => (time == null ? null : { text: formatTime(time), over: par != null && time > par });

/** The blaster's charge: {text, low, recharging}. */
export function ammoOf(b) {
  if (b.reloading > 0) return { text: 'recharging', low: true, recharging: true };
  return { text: `${b.ammo}/${b.mag}`, low: b.ammo <= b.mag * 0.2, recharging: false };
}

/**
 * The squad line: how many are up of how many, follow / hold / moving, whether they are all on
 * one target, a pip each in slot order (true: up), and the names of those down. Null with no squad.
 */
export function squadSummary(field) {
  const mates = field.entities.filter((e) => e.kind === 'mate').sort((a, b) => a.slot - b.slot);
  if (!mates.length) return null;
  const moving = field.squadMode === 'hold' && field.squadOrder?.kind === 'move' &&
    mates.some((m) => !m.down && m.holdPos && Math.hypot(m.holdPos.x - m.pos.x, m.holdPos.z - m.pos.z) > 2);
  return {
    up: mates.filter((m) => !m.down).length, total: mates.length,
    mode: moving ? 'MOVING' : field.squadMode === 'hold' ? 'HOLD' : 'FOLLOW',
    focus: !!(field.focus && field.focus.target.alive && field.focus.until > field.time),
    pips: mates.map((m) => !m.down), down: mates.filter((m) => m.down).map((m) => m.name),
  };
}

/** The squad line's words for those down: three names at most, and how many more (six can be down at once). */
export function downLine(names) {
  if (!names?.length) return '';
  const more = names.length - 3;
  return `${names.slice(0, 3).join(', ')}${more > 0 ? ` and ${more} more` : ''} down: hold E beside them`;
}

/** The line a field event puts among the callouts, or null. Nobody is hurt, and the words say so. */
export function calloutOf(ev) {
  switch (ev.type) {
    case 'callout': return ev.who ? `${ev.who}: ${ev.text}` : ev.text;
    case 'message': return ev.text;
    case 'down': return ev.target?.kind === 'mate' ? `${ev.target.name} is down. Hold E beside them.` : null;
    case 'recalled': return 'Recalled to the rally point. The fight starts again.';
    case 'bystanderBrushed': return 'Mind the people: your bolt stopped short of one. No harm done.';
    case 'bossEscapes': return 'The Curator is gone, back to its own time.';
    case 'bossCaptured': return 'The Curator is held.';
    default: return null;
  }
}

/** The Mac's keys, as the title and the pause card list them (the phone's are its buttons' own: input/touch.js TOUCH_HELP). */
export const CONTROLS = Object.freeze({
  mac: [['WASD', 'walk'], ['Shift', 'run'], ['Mouse', 'look'],
    ['E', 'talk to someone, read what you find, work the bench; hold to bring a squadmate round'],
    ['X', '“this does not belong” at a thing or a sight; with someone’s card up, “you are no local”'],
    ['Click', 'in a fight: fire the stun blaster'], ['Right-click', 'in a fight: aim'], ['R', 'recharge the blaster'],
    ['F', 'the squad: follow or hold'], ['G', 'the squad: go there, or all on my target'], ['Tab', 'the casebook'],
    ['Esc', 'step back, close a card, or pause'], ['M', 'sound on or off']],
});
