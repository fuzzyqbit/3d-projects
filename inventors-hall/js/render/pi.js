// Pi mode: ?pi. For a small computer (a Raspberry Pi 5 in a kiosk, an 800x480 screen) whose one busy
// thread is the page's own JavaScript: the time to hand each frame to the graphics card, not the card
// itself, is the limit. So Pi mode keeps what is drawn the same but hands over far less of it: low
// quality (no shadows, no post), a smaller picture stretched to the screen, fewer and coarser draws
// (the hero in a few skinned draws, the world in bigger chunks seen less far, one shader program for
// every painted surface), fewer lights, less dust, smaller painted textures, far-off people posed less
// often, and a steady 30 frames a second instead of a ragged 60. Gameplay and lab results are not touched.
//
// Every number is here, and `?pi&scale=0.6&fps=45` (and so on, the keys of PI below) tries others.
// Pages ask isPi() when they build; nothing in Pi mode is switched on without the flag.

/** The settings of Pi mode. */
export const PI = Object.freeze({
  scale: 0.75, // the drawing's size against the screen's (device pixels at most 1)
  fps: 30, // frames a second drawn at most (0: no cap)
  points: 3, // the pool of point lights (low quality has 5)
  motes: 0.3, // the share of dust motes kept
  texture: 256, // the side of a painted surface tile (low quality has 512)
  chunk: 3, // world chunks this many times as wide (a whole world fits in one, and the grid is centred on it)
  bands: 1, // a world's distance bands (3 in low quality): 1 draws all its detail always, 2 draws near and mid detail together out to one distance
  near: 1, // the share of the mean of a world's 'near' and 'mid' detail distances (34 and 100 m) that its one detail band is drawn to
  density: 0.7, // the share of a world's scattered detail (crops, bushes, litter) kept, of low quality's own
  peopleEvery: 3, // beyond 18 m, a person is posed every this many frames
  merge: true, // the hero as a few skinned draws, one program for every painted surface, plain standard materials
  blend: true, // glass, liquids and wax drawn blended, not through the transmission pass (which draws everything opaque a second time)
});

/** Whether a query string asks for Pi mode (?pi, ?pi=1; ?pi=0 / off / false is a way to say no). Pure. */
export function piFromSearch(search = '') {
  const p = new URLSearchParams(search);
  if (!p.has('pi')) return false;
  return !['0', 'off', 'false', 'no'].includes(p.get('pi').toLowerCase());
}

/** PI with the numeric keys the query string overrides (?scale=0.6&fps=45&points=2). Pure. */
export function piSettings(search = '') {
  const p = new URLSearchParams(search), out = { ...PI };
  for (const k of Object.keys(PI)) {
    if (!p.has(k)) continue;
    const v = p.get(k);
    if (typeof PI[k] === 'boolean') out[k] = !['0', 'off', 'false', 'no'].includes(v.toLowerCase());
    else if (Number.isFinite(Number(v)) && v !== '') out[k] = Number(v);
  }
  return out;
}

let on = false, cfg = PI;
/** Turn Pi mode on or off, with the settings of this query string (the page does it once, from its own; tests call it too). */
export function setPi(value, search = '') { on = !!value; cfg = on ? piSettings(search) : PI; }
/** Whether Pi mode is on. */
export const isPi = () => on;
/** The settings now (PI's, or the query's overrides). */
export const pi = () => cfg;
// A page that imports this module is in Pi mode if its address says so.
if (typeof location !== 'undefined' && piFromSearch(location.search)) setPi(true, location.search);

/** A world's scatter density k (low quality's own, 0.45 and so on), thinned in Pi mode. */
export function thinned(k) { return isPi() ? k * pi().density : k; }

/**
 * Whether a frame is due at `now` (ms), `last` (ms) after the last one, for a cap of `fps` (0: always).
 * A frame is let through a little early (a 60 Hz screen's frames come every 16.7 ms: for 30 a second
 * the second one after the last is wanted, not the first at 16.7 < 33.3 nor a third at 50). Pure.
 */
export function frameDue(now, last, fps) {
  if (!fps) return true;
  return now - last >= 1000 / fps - 4;
}
