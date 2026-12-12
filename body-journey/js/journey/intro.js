// The opening scene's timeline: the camera shows the whole person, the ship shrinks, the camera pushes in to the face, the
// mouth opens, and it flows into the ride at the mouth. Pure maths (no three.js), so it is tested in node.
//
// Everything is a function of u, 0..1 along the intro. The path is built in the mouth's own frame (x right, y up, z out of
// the mouth toward whoever looks at the face), and carried into the world by the ride's frame at t=0, so it works wherever the
// mouth is. At u=1 it returns the ride camera's pose exactly and arrives at the ride's own speed, so the hand-over is a
// continuation, not a cut.
//
//   introPose(u, end, frame)  -> {pos, forward, up, fov}     end: the ride camera {pos, forward, up}; frame: the ride frame at t=0
//   introState(u)             -> {open, shrink, ringFx, sizeMetres, sizeText, caption, tag}
//   shipPlacement(u)          -> {pos (mouth frame), scale, visible}
//   createIntro({seconds})    -> {u, done, update(dt), skip(), seek(u), hold}

export const INTRO_SECONDS = 11;
export const RIDE_FOV = 70;
const FOV_START = 44; // a narrower lens to frame the whole person
const RIDE_SPEED = 2.6; // units per second, the ride's DEFAULT_SPEED

const clamp01 = (x) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : x === Infinity ? 1 : 0);
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, -1]; };

// Key moments of the camera in the mouth's frame: where it stands (P) and what it looks at (T).
const KEYS = [
  { u: 0, P: [78, -36, 140], T: [0, -48, -8] },     // the whole person, three-quarter view, a little from the side
  { u: 0.2, P: [70, -33, 130], T: [0, -46, -8] },    // a slow drift while the ship shrinks
  { u: 0.4, P: [24, -14, 80], T: [0, -12, -6] },   // swinging round to the face
  { u: 0.6, P: [4, -2.5, 40], T: [0, -0.5, -4] },    // the face fills the view, the mouth opening
  { u: 0.82, P: [0.8, 0.3, 13], T: [0, 0, -6] },    // straight at the open mouth
];
const LOOK_AHEAD = 12;                              // the final look-at is this far along the ride's direction

/** A point in the mouth's frame (x right, y up, z out of the mouth) as a world point. */
function local(frame, p) {
  const out = new Array(3);
  for (let a = 0; a < 3; a++) out[a] = frame.pos[a] + frame.right[a] * p[0] + frame.up[a] * p[1] - frame.dir[a] * p[2];
  return out;
}

function hermite(p0, m0, p1, m1, du, s) {
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const out = new Array(3);
  for (let a = 0; a < 3; a++) out[a] = h00 * p0[a] + h10 * du * m0[a] + h01 * p1[a] + h11 * du * m1[a];
  return out;
}

/** A path through (u, point) knots, a cubic Hermite spline: at rest at the start, with the given velocity (per unit u) at the end. */
function spline(knots, endVel, u) {
  const n = knots.length;
  const m = knots.map((k, i) => {
    if (i === 0) return [0, 0, 0];
    if (i === n - 1) return endVel;
    return mul(sub(knots[i + 1].p, knots[i - 1].p), 1 / (knots[i + 1].u - knots[i - 1].u));
  });
  let i = 0;
  while (i < n - 2 && u > knots[i + 1].u) i++;
  const du = knots[i + 1].u - knots[i].u;
  return hermite(knots[i].p, m[i], knots[i + 1].p, m[i + 1], du, clamp01((u - knots[i].u) / du));
}

export function introPose(u, end, frame, { speed = RIDE_SPEED, seconds = INTRO_SECONDS } = {}) {
  u = clamp01(u);
  if (u >= 1) return { pos: [...end.pos], forward: [...end.forward], up: [...end.up], fov: RIDE_FOV };
  const vel = mul(end.forward, speed * seconds); // the ride's velocity, per unit u
  const lookEnd = add(end.pos, mul(end.forward, LOOK_AHEAD));
  const P = KEYS.map((k) => ({ u: k.u, p: local(frame, k.P) })).concat([{ u: 1, p: end.pos }]);
  const T = KEYS.map((k) => ({ u: k.u, p: local(frame, k.T) })).concat([{ u: 1, p: lookEnd }]);
  const pos = spline(P, vel, u), target = spline(T, vel, u);
  const forward = norm(sub(target, pos));
  // The camera's up is the ride frame's, squared to the way it looks, and eases to the ride camera's own up (a hair of roll) at the end.
  const w = smooth(0.8, 1, u);
  const base = frame.up;
  const blended = [lerp(base[0], end.up[0], w), lerp(base[1], end.up[1], w), lerp(base[2], end.up[2], w)];
  const d = dot(blended, forward);
  const up = norm(sub(blended, mul(forward, d)));
  const fov = FOV_START + (RIDE_FOV - FOV_START) * smooth(0.15, 0.85, u);
  return { pos, forward, up, fov };
}

/** A length in metres as a short word: "14 cm", "1.4 cm", "5.2 mm", "0.14 mm". */
export function formatLength(m) {
  if (!Number.isFinite(m) || m <= 0) return '0 mm';
  if (m >= 1) return `${m.toFixed(1)} m`;
  if (m >= 0.01) { const v = m * 100; return `${v >= 9.995 ? v.toFixed(0) : v.toFixed(1)} cm`; }
  const mm = m * 1000;
  return `${mm >= 0.995 ? mm.toFixed(1) : mm.toFixed(2)} mm`;
}

const SHIP_FROM = 0.14 /* metres: a ship the size of your hand */, SHIP_TO = 0.00014 /* a thousand times smaller */;

const CAPTIONS = [
  [0.14, { title: 'Meet a person', text: 'Inside every body is a busy world of tiny places. Today you ride through one.' }],
  [0.52, { title: 'Shrink ray!', text: 'Your ship shrinks from the size of your hand down to a speck.' }],
  [0.84, { title: 'Open wide!', text: 'The little ship zooms in toward the mouth.' }],
  [Infinity, { title: 'In we go', text: 'Past the lips, over the tongue, and down the food pipe.' }],
];

export function introState(u) {
  u = clamp01(u);
  const shrink = smooth(0.14, 0.4, u);
  const sizeMetres = Math.exp(lerp(Math.log(SHIP_FROM), Math.log(SHIP_TO), shrink));
  return {
    open: smooth(0.6, 0.78, u),
    shrink,
    /** 0 outside the shrinking, a hump inside it: how strong the shrink-ray rings are. */
    ringFx: u > 0.14 && u < 0.4 ? Math.sin(Math.PI * (u - 0.14) / 0.26) : 0,
    sizeMetres, sizeText: formatLength(sizeMetres),
    caption: CAPTIONS.find(([end]) => u < end)[1],
    tag: u < 0.42,
  };
}

const SHIP_HOME = [-6, -26, 46], SHIP_GOAL = [0, -0.2, -5];

/** The ship, in the mouth's frame: hovering beside the person at full size, then shrinking and flying in through the mouth. */
export function shipPlacement(u) {
  u = clamp01(u);
  const s = smooth(0.4, 0.93, u);
  return { pos: [lerp(SHIP_HOME[0], SHIP_GOAL[0], s), lerp(SHIP_HOME[1], SHIP_GOAL[1], s), lerp(SHIP_HOME[2], SHIP_GOAL[2], s)], scale: lerp(1, 0.06, introState(u).shrink), visible: u < 0.93 };
}
export const SHIP_FRAME = { home: SHIP_HOME, goal: SHIP_GOAL };

/** The running clock of the intro. `hold` pauses it (for checking by hand). */
export function createIntro({ seconds = INTRO_SECONDS } = {}) {
  let t = 0, done = false;
  const api = {
    seconds, hold: false,
    get u() { return t / seconds; },
    get done() { return done; },
    update(dt) {
      if (done || api.hold) return;
      if (!(dt > 0)) return;
      t = Math.min(seconds, t + dt);
      if (t >= seconds) done = true;
    },
    skip() { t = seconds; done = true; },
    seek(u) { t = clamp01(u) * seconds; done = t >= seconds; },
  };
  return api;
}
