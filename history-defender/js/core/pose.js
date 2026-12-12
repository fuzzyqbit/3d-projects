// The pose of a background person (render/world-kit/people.js), worked out on the CPU: a small skeleton,
// what each joint does in each kind of work, and the bone matrices the figure's vertices are moved by.
// Pure: no three.js, no drawing, so the walking and the work loops are tested in node.
//
// A figure stands at the origin of its own space, facing -z, its right hand at +x, a metre a unit; the
// ground is y = 0 under its hips. Its bones (BONES) each carry the vertices built round them in the rest
// pose (standing, arms straight down); a bone's matrix takes a rest-pose point to where it is now.
//
// A pose is a flat Float64Array (POSE_SIZE numbers) so that two poses can be blended by a plain lerp:
//   hips   [x, y, z offset from rest, pitch (leaning forward), yaw, roll]
//   chest  [pitch, yaw, roll] about the waist, on top of the hips
//   head   [pitch (nodding down), yaw, roll] about the neck, on top of the chest
//   armL/R [wrist x, y, z, elbow-pole x, y, z (both in the chest's rest space), hand pitch, yaw, roll]
//   legL/R [ankle x, y, z, knee-pole x, y, z (figure space), foot pitch (heel up), foot yaw (toe out)]
//   (the bones skirtL/R and hemL/R are worked out from the hips and legs: what a full skirt hangs by)
//   prop/propL [x, y, z, pitch, yaw, roll, mode]: what is held: mode 0 hangs plumb from the hand,
//          1 is placed in figure space (a staff, a hoe: the hands go to it), 2 is rigid in the hand.
// Arms and legs are solved from their wrist and ankle: hands go where the work is, feet stay where they
// are planted. Walking is driven by the distance walked, not by the clock, so feet do not slide.

export const BONES = Object.freeze(['hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'prop', 'propL', 'skirtL', 'skirtR', 'hemL', 'hemR']);
export const BONE = Object.freeze(Object.fromEntries(BONES.map((n, i) => [n, i])));
/** Floats a bone's matrix takes (three rows of four: a 3 x 4 affine matrix, row by row). */
export const BONE_FLOATS = 12;

const O = { hips: 0, chest: 6, head: 9, armL: 12, armR: 21, legL: 30, legR: 38, prop: 46, propL: 53 };
export const POSE = Object.freeze(O);
export const POSE_SIZE = 60;

export const ACTS = Object.freeze({ stand: 0, walk: 1, carry: 2, haul: 3, shaduf: 4, hoe: 5, reap: 6, sit: 7, grind: 8, pour: 9, winnow: 10, bellows: 11, pound: 12, sweep: 13, chisel: 14, tread: 15, talk: 16, cower: 17 });

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const fract = (x) => x - Math.floor(x);

// ── The skeleton ────────────────────────────────────────────────────────────────────────────────
/**
 * The joints of a figure at rest: a man of 1.72 m or a woman of 1.60 m (about seven and a half heads).
 * Heights follow the usual proportions of the body: hip joint 0.53 of the height, knee 0.285, shoulder
 * 0.81, elbow 0.63, wrist 0.49.
 */
export function skeleton(sex = 'man') {
  const woman = sex === 'woman', k = woman ? 0.93 : 1;
  const sh = woman ? 0.158 : 0.184, hp = woman ? 0.09 : 0.088;
  const S = {
    sex: woman ? 'woman' : 'man', k, height: 1.72 * k,
    hips: [0, 0.93 * k, 0], waist: [0, 1.08 * k, 0.004], neck: [0, 1.462 * k, 0.012],
    crown: 1.72 * k, chin: 1.497 * k, eye: [0, 1.61 * k, -0.085 * k],
    shoulder: sh, shoulderY: 1.398 * k, upper: 0.292 * k, fore: 0.25 * k, hand: 0.185 * k,
    hip: hp, hipY: 0.905 * k, thigh: 0.415 * k, shin: 0.42 * k, ankle: 0.07 * k, footLen: 0.25 * k, ball: 0.135 * k, heel: 0.05 * k,
  };
  S.elbowY = S.shoulderY - S.upper; S.wristY = S.elbowY - S.fore; S.kneeY = S.hipY - S.thigh;
  S.leg = S.thigh + S.shin;
  return Object.freeze(S);
}
/** Where each bone's pivot is at rest: [x, y, z] by bone index. */
export function restPivots(S) {
  const P = [];
  P[BONE.hips] = S.hips; P[BONE.chest] = S.waist; P[BONE.head] = S.neck;
  for (const [s, a, f, h, l, n, t] of [[-1, 'armL', 'foreL', 'handL', 'legL', 'shinL', 'footL'], [1, 'armR', 'foreR', 'handR', 'legR', 'shinR', 'footR']]) {
    P[BONE[a]] = [s * S.shoulder, S.shoulderY, 0]; P[BONE[f]] = [s * S.shoulder, S.elbowY, 0]; P[BONE[h]] = [s * S.shoulder, S.wristY, 0];
    P[BONE[l]] = [s * S.hip, S.hipY, 0]; P[BONE[n]] = [s * S.hip, S.kneeY, 0]; P[BONE[t]] = [s * S.hip, S.ankle, 0];
  }
  P[BONE.prop] = [0, 0, 0]; P[BONE.propL] = [0, 0, 0];
  P[BONE.skirtL] = P[BONE.legL]; P[BONE.skirtR] = P[BONE.legR]; P[BONE.hemL] = P[BONE.shinL]; P[BONE.hemR] = P[BONE.shinR];
  return P;
}

// ── Small matrices: 3 x 4, row by row ───────────────────────────────────────────────────────────
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
function mul(a, b) {
  const o = new Array(12);
  for (let i = 0; i < 12; i += 4) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    o[i] = x * b[0] + y * b[4] + z * b[8]; o[i + 1] = x * b[1] + y * b[5] + z * b[9]; o[i + 2] = x * b[2] + y * b[6] + z * b[10];
    o[i + 3] = x * b[3] + y * b[7] + z * b[11] + a[i + 3];
  }
  return o;
}
const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const turn = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
/** A rotation (and scale) R about `pivot`, the pivot then carried to `to`. */
function about(R, pivot, to = pivot) {
  const o = R.slice();
  o[3] = to[0] - (R[0] * pivot[0] + R[1] * pivot[1] + R[2] * pivot[2]);
  o[7] = to[1] - (R[4] * pivot[0] + R[5] * pivot[1] + R[6] * pivot[2]);
  o[11] = to[2] - (R[8] * pivot[0] + R[9] * pivot[1] + R[10] * pivot[2]);
  return o;
}
/** The inverse of a rigid matrix (rotation and translation only). */
function inverse(m) {
  const o = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
  o[3] = -(o[0] * m[3] + o[1] * m[7] + o[2] * m[11]); o[7] = -(o[4] * m[3] + o[5] * m[7] + o[6] * m[11]); o[11] = -(o[8] * m[3] + o[9] * m[7] + o[10] * m[11]);
  return o;
}
const euler = (pitch, yaw, roll) => mul(rotY(yaw), mul(rotX(pitch), rotZ(roll)));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const MAT = Object.freeze({ rotX, rotY, rotZ, mul, apply, turn, about, inverse, euler });

/**
 * A limb of two bones from `root` reaching for `target`, its middle joint (knee, elbow) toward `pole`:
 * {mid, end, hinge}. The reach is kept just short of straight and no shorter than the bones allow.
 */
export function twoBone(root, target, l1, l2, pole, soft = false) {
  let d = sub(target, root), dl = len(d);
  const L = l1 + l2, max = L * 0.9995, min = Math.abs(l1 - l2) + 0.02;
  if (dl < 1e-6) { d = [0, -1, 0]; dl = 1; }
  const n = scl(d, 1 / dl);
  let r = clamp(dl, min, max);
  // an arm eases out to its full length rather than snapping straight (its elbow would jump)
  if (soft && dl > 0.88 * L) r = Math.min(max, L * (0.88 + 0.115 * (1 - Math.exp(-(dl - 0.88 * L) / (0.115 * L)))));
  const a = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let p = sub(pole, scl(n, dot(pole, n)));
  if (len(p) < 1e-5) p = sub([0.3, 0.2, -1], scl(n, dot([0.3, 0.2, -1], n)));
  p = unit(p);
  const mid = add(root, add(scl(n, a), scl(p, h)));
  return { mid, end: add(root, scl(n, r)), hinge: unit(cross(n, p)) };
}
/** A bone lying from `from` toward `to`, turned about its length so its rest x axis lies along `x`. */
function frameRot(from, to, x) {
  const Y = unit(sub(from, to)), X = unit(sub(x, scl(Y, dot(x, Y)))), Z = cross(X, Y);
  return [X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0];
}
function boneFrame(from, to, x, restPivot, scale = null) {
  const R = frameRot(from, to, x);
  if (scale) { R[0] *= scale[0]; R[4] *= scale[0]; R[8] *= scale[0]; R[1] *= scale[1]; R[5] *= scale[1]; R[9] *= scale[1]; R[2] *= scale[2]; R[6] *= scale[2]; R[10] *= scale[2]; }
  return about(R, restPivot, from);
}
const scaled = (R, s) => { const o = R.slice(); for (let i = 0; i < 12; i += 4) { o[i] *= s[0]; o[i + 1] *= s[1]; o[i + 2] *= s[2]; } return o; };

// ── A person's build: how the bones are scaled about their pivots ───────────────────────────────
/**
 * A build from a few numbers near 1: girth (the trunk's and limbs' thickness), shoulders (their
 * breadth), head ([across, up, deep]), hips (their breadth).
 */
export function buildOf({ girth = 1, shoulders = 1, hips = 1, head = [1, 1, 1], limbs = null } = {}) {
  const l = limbs ?? 1 + (girth - 1) * 0.7;
  return { chest: [shoulders * (1 + (girth - 1) * 0.35), 1, girth], hips: [hips * (1 + (girth - 1) * 0.5), 1, 1 + (girth - 1) * 1.15], head, arm: [l, 1, l], leg: [l, 1, l], shoulders: shoulders * (1 + (girth - 1) * 0.35), hipW: hips * (1 + (girth - 1) * 0.3) };
}
const PLAIN = buildOf();

// ── From a pose to the bones' matrices ──────────────────────────────────────────────────────────
/** The hips' and chest's matrices of a pose (no build): what an act needs to place hands in the chest's space. */
export function trunk(S, P) {
  const hips = about(euler(-P[3], P[4], P[5]), S.hips, [S.hips[0] + P[0], S.hips[1] + P[1], S.hips[2] + P[2]]);
  const chest = mul(hips, about(euler(-P[6], P[7], P[8]), S.waist));
  return { hips, chest };
}
/** A point of the figure's space, in the chest's rest space of this pose (so a hand can be sent to it). */
export function toChest(S, P, pt) { return apply(inverse(trunk(S, P).chest), pt); }
/** A direction of the figure's space, in the chest's rest space. */
export function dirToChest(S, P, v) { return turn(inverse(trunk(S, P).chest), v); }

/**
 * The bones' matrices of a pose, written into `out` from `at` (BONES.length x 12 floats).
 * Returns the joints it found on the way ({shoulderL, elbowL, wristL, ..., kneeL, ankleL, ...}) for tests.
 */
export function solve(S, P, build = PLAIN, out = new Float32Array(BONES.length * BONE_FLOATS), at = 0) {
  const B = build ?? PLAIN, R = restPivots(S), J = {};
  const put = (i, m) => { for (let k = 0; k < 12; k++) out[at + i * 12 + k] = m[k]; };
  const { hips, chest } = trunk(S, P);
  const hipsM = mul(hips, about(scaled(rotX(0), B.hips), S.hips));
  put(BONE.hips, hipsM);
  // a full skirt hangs from the hips and is only pushed by the legs as they stride; kneeling or sitting, it lies with them
  const follow = 0.5 + 0.5 * sm(0.14, 0.36, -P[1] / S.k);
  const between = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  put(BONE.chest, mul(chest, about(scaled(rotX(0), B.chest), S.waist)));
  const head = mul(chest, about(euler(-P[9], P[10], P[11]), S.neck));
  put(BONE.head, mul(head, about(scaled(rotX(0), B.head), S.neck)));
  J.head = head; J.hips = hips; J.chest = chest;
  for (const [s, o, a, f, h, pr] of [[-1, O.armL, BONE.armL, BONE.foreL, BONE.handL, O.propL], [1, O.armR, BONE.armR, BONE.foreR, BONE.handR, O.prop]]) {
    // the shoulder moves out with a broad build; the wrist's target is given in the chest's rest space
    const sh0 = [s * S.shoulder * B.shoulders, S.shoulderY, 0], shoulder = apply(chest, sh0);
    const target = apply(chest, [P[o] + s * S.shoulder * (B.shoulders - 1), P[o + 1], P[o + 2]]), pole = turn(chest, [P[o + 3], P[o + 4], P[o + 5]]);
    const k = twoBone(shoulder, target, S.upper, S.fore, pole, true);
    const x = scl(k.hinge, -1); // an elbow folds the forearm forward of the pole: the rest x axis is against the hinge
    put(a, boneFrame(shoulder, k.mid, x, R[a], B.arm));
    put(f, boneFrame(k.mid, k.end, x, R[f], B.arm));
    // the hand: on the forearm's end, turned at the wrist by its own three angles
    const hand = about(mul(frameRot(k.mid, k.end, x), euler(P[o + 6], P[o + 7], P[o + 8])), R[h], k.end);
    put(h, hand);
    const side = s < 0 ? 'L' : 'R';
    J['shoulder' + side] = shoulder; J['elbow' + side] = k.mid; J['wrist' + side] = k.end; J['hand' + side] = hand;
    // what the hand holds
    const grip = apply(hand, [R[h][0] - s * 0.012, R[h][1] - 0.085 * S.k, R[h][2] - 0.01]);
    J['grip' + side] = grip;
    const mode = P[pr + 6];
    let pm;
    if (mode > 1.5) pm = mul(hand, about(rotX(0), [0, 0, 0], [R[h][0] - s * 0.012, R[h][1] - 0.085 * S.k, R[h][2] - 0.01]));
    else if (mode > 0.5) pm = about(euler(P[pr + 3], P[pr + 4], P[pr + 5]), [0, 0, 0], [P[pr], P[pr + 1], P[pr + 2]]);
    else pm = about(euler(P[pr + 3], P[4] + P[pr + 4], P[pr + 5]), [0, 0, 0], grip);
    put(s < 0 ? BONE.propL : BONE.prop, pm);
    J['prop' + side] = pm;
  }
  for (const [s, o, t, n, f] of [[-1, O.legL, BONE.legL, BONE.shinL, BONE.footL], [1, O.legR, BONE.legR, BONE.shinR, BONE.footR]]) {
    const hip = apply(hips, [s * S.hip * B.hipW, S.hipY, 0]), ankle = [P[o], P[o + 1], P[o + 2]];
    const k = twoBone(hip, ankle, S.thigh, S.shin, [P[o + 3], P[o + 4], P[o + 5]]);
    const thighM = boneFrame(hip, k.mid, k.hinge, R[t], B.leg), shinM = boneFrame(k.mid, k.end, k.hinge, R[n], B.leg);
    put(t, thighM); put(n, shinM);
    put(s < 0 ? BONE.skirtL : BONE.skirtR, between(hipsM, thighM, follow)); put(s < 0 ? BONE.hemL : BONE.hemR, between(hipsM, shinM, follow));
    // the foot: flat to the ground unless pitched, turned with the hips and its own toe-out
    put(f, about(euler(-P[o + 6], P[4] + P[o + 7], 0), R[f], k.end));
    const side = s < 0 ? 'L' : 'R';
    J['hip' + side] = hip; J['knee' + side] = k.mid; J['ankle' + side] = k.end;
  }
  return J;
}

// ── Building a pose ─────────────────────────────────────────────────────────────────────────────
/** An arm by its angles: swing (forward), out (from the side), bend (the elbow), twist (the forearm turned in across the body). */
export function armByAngles(S, P, side, swing, out, bend, twist = 0, hand = [0, 0, 0]) {
  const s = side < 0 ? -1 : 1, o = s < 0 ? O.armL : O.armR;
  const up = mul(rotZ(s * out), mul(rotX(swing), rotY(s * twist)));
  const d1 = turn(up, [0, -1, 0]), d2 = turn(mul(up, rotX(bend)), [0, -1, 0]), pole = turn(up, [0, 0, 1]);
  P[o] = s * S.shoulder + d1[0] * S.upper + d2[0] * S.fore; P[o + 1] = S.shoulderY + d1[1] * S.upper + d2[1] * S.fore; P[o + 2] = d1[2] * S.upper + d2[2] * S.fore;
  P[o + 3] = pole[0]; P[o + 4] = pole[1]; P[o + 5] = pole[2];
  P[o + 6] = hand[0]; P[o + 7] = hand[1]; P[o + 8] = hand[2];
}
/** An arm by where its wrist should be in the figure's space (after the trunk is set), its elbow toward `pole` (figure space). */
export function armTo(S, P, side, pt, pole = null, hand = [0, 0, 0]) {
  const s = side < 0 ? -1 : 1, o = s < 0 ? O.armL : O.armR;
  const inv = inverse(trunk(S, P).chest), c = apply(inv, pt), q = turn(inv, pole ?? [s * 0.6, -0.5, 0.7]);
  P[o] = c[0]; P[o + 1] = c[1]; P[o + 2] = c[2]; P[o + 3] = q[0]; P[o + 4] = q[1]; P[o + 5] = q[2];
  P[o + 6] = hand[0]; P[o + 7] = hand[1]; P[o + 8] = hand[2];
}
function leg(P, side, x, y, z, pitch = 0, yaw = 0, pole = null) {
  const o = side < 0 ? O.legL : O.legR;
  P[o] = x; P[o + 1] = y; P[o + 2] = z;
  P[o + 3] = pole ? pole[0] : side * 0.12; P[o + 4] = pole ? pole[1] : 0; P[o + 5] = pole ? pole[2] : -1;
  P[o + 6] = pitch; P[o + 7] = -side * yaw; // yaw: the toe turned out
}
function prop(P, left, x, y, z, pitch = 0, yaw = 0, roll = 0, mode = 1) {
  const o = left ? O.propL : O.prop;
  P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = pitch; P[o + 4] = yaw; P[o + 5] = roll; P[o + 6] = mode;
}
/** The rest pose: standing straight, the arms straight down, as the figure is built (every bone's matrix the identity). */
export function restPose(S, P = new Float64Array(POSE_SIZE)) {
  P.fill(0);
  for (const s of [-1, 1]) {
    const o = s < 0 ? O.armL : O.armR;
    P[o] = s * S.shoulder; P[o + 1] = S.wristY; P[o + 2] = 0; P[o + 3] = 0; P[o + 4] = 0; P[o + 5] = 1;
    leg(P, s, s * S.hip, S.ankle, 0, 0, 0, [0, 0, -1]);
  }
  P[O.prop + 6] = 1; P[O.propL + 6] = 1;
  return P;
}
/** Blend pose a toward b by u into out (the props' modes are taken from the nearer). */
export function mixPose(a, b, u, out = new Float64Array(POSE_SIZE)) {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * u;
  out[O.prop + 6] = u < 0.5 ? a[O.prop + 6] : b[O.prop + 6]; out[O.propL + 6] = u < 0.5 ? a[O.propL + 6] : b[O.propL + 6];
  return out;
}

// ── Walking ─────────────────────────────────────────────────────────────────────────────────────
/** The length of a whole stride (two steps), metres, at a walking speed: short steps when slow. */
export function strideAt(speed, S = null) {
  const k = S ? S.k : 1;
  return clamp(1.2 * Math.sqrt(Math.max(0.01, speed) / 1.3), 0.3, 1.45) * k;
}
const STANCE = 0.62;
/**
 * A foot through one stride: phase 0 is its heel striking ahead. Returns [forward of the hip (m), ankle
 * height, pitch (heel up positive)]. Through the stance it goes back exactly as fast as the body goes
 * forward (so it stays put on the ground), its heel rising about the ball of the foot at the end.
 */
export function footAt(S, phase, stride) {
  const ph = fract(phase), amp = clamp(stride / (1.1 * S.k), 0.2, 1), h = S.ankle;
  const front = Math.min(0.5 * STANCE * stride, 0.3 * S.k), back = front - STANCE * stride;
  const rise = 0.95 * amp, strike = -0.3 * amp; // the foot's pitch as it leaves the ground, and as its heel lands
  // the ankle of a foot whose sole is planted at f: about the heel when the toes are up, about the ball when the heel is
  const planted = (f, p) => (p >= 0
    ? [f + S.ball * (1 - Math.cos(p)) + h * Math.sin(p), h + S.ball * Math.sin(p) - h * (1 - Math.cos(p)), p]
    : [f - h * Math.sin(-p) - S.heel * (1 - Math.cos(p)), h + S.heel * Math.sin(-p) - h * (1 - Math.cos(p)), p]);
  if (ph < STANCE) {
    const u = ph / STANCE;
    return planted(mix(front, back, u), u < 0.14 ? strike * (1 - u / 0.14) : rise * sm(0.62, 1, u) ** 1.3);
  }
  const v = (ph - STANCE) / (1 - STANCE), e = v * v * (3 - 2 * v);
  const a = planted(back, rise), b = planted(front, strike);
  const lift = (0.03 + 0.05 * amp) * S.k * Math.sin(PI * Math.min(1, v * 1.08)) ** 1.2;
  return [mix(a[0], b[0], e), mix(a[1], b[1], sm(0, 0.6, v)) + lift, mix(rise, strike, sm(0, 0.85, v))];
}
/** The highest the hip joints may ride with both ankles where they are (legs never quite straight). */
function hipHeight(S, ankles, reach = 0) {
  // a soft least of the heights each leg allows, so the hips ride smoothly from one leg onto the other
  const top = S.hipY - 0.012 * S.k, r = S.leg * 0.99, K = 70;
  let sum = 0;
  for (const [f, ay] of ankles) {
    const d = f - reach, h = Math.min(top, ay + Math.sqrt(Math.max(0.05, r * r - d * d)));
    sum += Math.exp(-(h - top) * K);
  }
  return top - Math.log(sum / ankles.length) / K;
}

// ── The acts ────────────────────────────────────────────────────────────────────────────────────
// c: {S, t (seconds), ph (the person's own phase 0..1), gait (strides walked), stride (m), speed (m/s),
//     hold ('' | 'hand' | 'head' | 'shoulder' | 'back' | 'both' | 'stick' | 'tool' | 'inhand'), tool: {len, grip, swing},
//     age (0 young .. 1 old), lift (a shaduf's bucket, 0 down .. 1 up), woman}

/** Standing at ease: the weight shifting from foot to foot, breathing, the head wandering a little. */
function stand(P, c) {
  const { S, t, ph } = c, k = S.k, old = c.age > 0.75 ? 1 : 0;
  const sway = Math.sin(t * 0.43 + ph * TAU), sway2 = Math.sin(t * 0.19 + ph * 11), br = Math.sin(t * 1.5 + ph * 9);
  P[0] = 0.014 * sway * k; P[1] = -0.014 * k - 0.004 * Math.abs(sway) - 0.02 * old; P[2] = 0.004 * sway2;
  P[3] = 0.01 + 0.03 * old; P[4] = 0.03 * sway2; P[5] = -0.022 * sway;
  P[6] = 0.025 + 0.007 * br + 0.14 * old; P[7] = -0.02 * sway2; P[8] = 0.03 * sway;
  P[9] = -0.02 - 0.1 * old + 0.02 * Math.sin(t * 0.27 + ph * 5); P[10] = 0.09 * Math.sin(t * 0.21 + ph * 17) + 0.05 * Math.sin(t * 0.53 + ph * 3); P[11] = -0.012 * sway;
  for (const s of [-1, 1]) {
    armByAngles(S, P, s, 0.04 + 0.012 * br - 0.02 * s * sway2, 0.125 + 0.006 * br, 0.2 + 0.03 * s * sway, 0.35);
    leg(P, s, s * 0.098 * k, S.ankle, 0.012 * s * k, 0, 0.14);
  }
  prop(P, false, 0, 0, 0, 0, 0, 0, 0); prop(P, true, 0, 0, 0, 0, 0, 0, 0);
}

/** Walking: the feet placed by the distance walked, the hips riding over them, shoulders against hips, arms against legs. */
function walk(P, c, { lean = 0, armSwing = 1, sway = 1, reach = 0 } = {}) {
  const { S, gait, stride } = c, k = S.k, amp = clamp(stride / (1.1 * k), 0.2, 1);
  const phL = fract(gait), phR = fract(gait + 0.5);
  const fl = footAt(S, phL, stride), fr = footAt(S, phR, stride);
  const w = TAU * phL;
  // the hips: as high as the legs allow, toward the standing leg, forward on the side of the leading leg
  P[0] = -0.02 * k * amp * sway * Math.sin(w - 0.4);
  P[1] = hipHeight(S, [fl, fr], reach) - S.hipY - 0.006 * k;
  P[2] = -reach;
  P[3] = lean * 0.5; P[4] = -0.1 * amp * sway * Math.cos(w); P[5] = -0.04 * amp * sway * Math.sin(w - 0.4);
  P[6] = 0.03 + 0.035 * clamp(c.speed / 1.3, 0, 1.3) + lean * 0.5 + 0.1 * (c.age > 0.75 ? 1 : 0); P[7] = 0.2 * amp * sway * Math.cos(w); P[8] = 0.03 * amp * sway * Math.sin(w - 0.4);
  P[9] = -0.02 - lean * 0.6; P[10] = -0.1 * amp * sway * Math.cos(w); P[11] = 0.006 * Math.sin(w);
  // the feet a little apart, turned out a little (and not turning with the hips), the knees forward
  for (const [s, f] of [[-1, fl], [1, fr]]) { leg(P, s, s * 0.075 * k, f[1], -f[0], f[2], 0.1); P[(s < 0 ? O.legL : O.legR) + 7] -= P[4]; }
  // arms against the legs: the left arm is back when the left foot is forward
  const a = 0.46 * amp * armSwing * Math.cos(w);
  armByAngles(S, P, -1, -a + 0.03, 0.115, 0.24 + 0.28 * Math.max(0, -a) + 0.06 * amp, 0.3);
  armByAngles(S, P, 1, a + 0.03, 0.115, 0.24 + 0.28 * Math.max(0, a) + 0.06 * amp, 0.3);
  prop(P, false, 0, 0, 0, 0, 0, 0, 0); prop(P, true, 0, 0, 0, 0, 0, 0, 0);
}

/** What the hands do with what is carried, on top of standing or walking. */
function carrying(P, c, moving) {
  const { S, hold } = c, k = S.k, w = TAU * fract(c.gait);
  const T = trunk(S, P);
  if (hold === 'head') {
    // a load on the head: the head and shoulders ride level, one hand up to steady it
    P[7] *= 0.35; P[8] *= 0.3; P[10] = -P[4] - P[7]; P[9] = -0.04; P[11] = 0; P[5] *= 0.5;
    const side = c.left ? -1 : 1;
    const top = apply(trunk(S, P).chest, [side * (c.tool?.half ?? 0.16) * k, S.crown + (c.tool?.up ?? 0.15) * k, 0.0]);
    armTo(S, P, side, top, [side * 1, -0.1, -0.25], [0.2, 0, side * 0.3]);
  } else if (hold === 'shoulder') {
    // a sack, a sheaf or a jar on the right shoulder, the hand up holding it
    P[8] += 0.05; P[7] *= 0.5;
    armTo(S, P, 1, apply(trunk(S, P).chest, [S.shoulder * 0.88, S.shoulderY + 0.03 * k, -0.23 * k]), [1, -0.6, 0.1], [0.3, 0, 0]);
  } else if (hold === 'both') {
    // held before the body in both hands (the prop is placed, the hands on its sides)
    const y = S.elbowY + 0.0 * k, z = -0.34 * k, tilt = c.tilt ?? 0;
    const at = apply(T.chest, [0, y, z]);
    prop(P, false, at[0], at[1], at[2], tilt, P[4] + P[7], 0, 1);
    const hw = (c.tool?.half ?? 0.16) * k;
    for (const s of [-1, 1]) armTo(S, P, s, apply(T.chest, [s * hw, y + 0.03 * k, z + 0.05 * k]), [s * 0.9, -0.5, 0.4], [0.5, 0, 0]);
  } else if (hold === 'hand') {
    // a pail or a jug hanging from the right hand: the arm straighter, swinging less
    armByAngles(S, P, 1, 0.02 + (moving ? 0.1 * Math.cos(w) : 0), 0.13, 0.08, 0.2);
    P[8] -= 0.035;
  } else if (hold === 'arm') {
    // a basket in the crook of the left arm
    armByAngles(S, P, -1, 0.25, 0.1, 1.5, 0.75, [0, 0, 0]);
    prop(P, true, 0, 0, 0, 0, 0, 0, 0);
  } else if (hold === 'stick') {
    stick(P, c, moving);
  } else if (hold === 'inhand') {
    prop(P, false, 0, 0, 0, 0, 0, 0, 2); prop(P, true, 0, 0, 0, 0, 0, 0, 2);
    if (c.tool?.swing === 'write') {
      // tablets held up in the left hand, the right hand writing on them
      const w = Math.sin(c.t * 2.7 + c.ph * 9) * sm(0.0, 0.6, Math.sin(c.t * 0.4 + c.ph * 5));
      P[9] += 0.22; P[10] += 0.12;
      armByAngles(S, P, -1, 0.42, 0.06, 1.5, 0.5, [0, 0, 0.3]);
      armByAngles(S, P, 1, 0.5 + 0.02 * w, 0.02, 1.45, 0.72 + 0.04 * w, [0.2, 0, 0]);
    }
  } else if (hold === 'tool' && !moving) {
    // standing: the tool's head on the ground before him, a hand on the end of its handle
    const L = (c.tool?.len ?? 1.2), top = [S.shoulder + 0.07 * k, Math.min(L * 0.97, S.shoulderY - 0.08 * k), -0.26 * k], foot = [S.shoulder + 0.02 * k, 0.03, -0.34 * k - 0.1 * Math.max(0, L - 1.0)];
    const g = apply(T.hips, top), d = unit(sub(foot, g));
    armTo(S, P, 1, [g[0] + 0.02, g[1] + 0.05 * k, g[2] + 0.02], [0.8, -0.5, 0.5]);
    prop(P, false, g[0], g[1], g[2], Math.asin(clamp(d[1], -1, 1)), Math.atan2(-d[0], -d[2]), 0, 1);
  } else if (hold === 'tool') {
    // a tool carried at the trail: held by the middle in the right hand, its head forward and down a little
    const g = apply(T.chest, [S.shoulder + 0.05 * k, S.wristY + 0.03 * k, -0.04 * k]);
    armTo(S, P, 1, g, [0.7, -0.2, 0.8]);
    prop(P, false, g[0] + 0.02, g[1] - 0.085 * k, g[2] + (c.tool?.len ?? 1.2) * 0.4, 0.14 + (moving ? 0.03 * Math.cos(w) : 0), P[4], 0, 1);
  }
}

/**
 * A staff or a cane in the right hand: its foot planted on the ground while the body passes, then
 * swung forward; the hand rides on it at the grip. c.tool: {len, grip (up the staff from its foot)}.
 */
function stick(P, c, moving) {
  const { S } = c, k = S.k, L = c.tool?.len ?? 1.7, grip = Math.min(c.tool?.grip ?? 1.2, L) * k;
  const T = trunk(S, P), x = (S.shoulder + 0.13) * k;
  let foot;
  if (moving) {
    // planted as the left foot lands, carried forward while the left foot swings (once a stride)
    const ph = fract(c.gait), reach = Math.min(0.42, c.stride * 0.42);
    if (ph < 0.56) foot = [x, 0, -(reach - (ph / 0.56) * c.stride * 0.56)];
    else { const v = (ph - 0.56) / 0.44, e = v * v * (3 - 2 * v); foot = [x, 0.07 * Math.sin(PI * v), -mix(reach - c.stride * 0.56, reach, e)]; }
  } else foot = [x + 0.03, 0, -0.26 * k];
  // the hand's rest place: before the shoulder; the staff runs from its foot up through it
  const anchor = apply(T.chest, [S.shoulder + 0.08 * k, Math.min(S.shoulderY - 0.05, grip * 0.98) - 0.02, -0.2 * k]);
  const d = unit(sub(anchor, foot)), g = add(foot, scl(d, grip));
  armTo(S, P, 1, add(g, [0.03, 0.06 * k, 0.02]), [0.8, -0.5, 0.5], [0.0, 0, 0]);
  // the prop's origin is the staff's foot, its length up its own y
  prop(P, false, foot[0], foot[1], foot[2], Math.atan2(d[2], d[1]), 0, -Math.asin(clamp(d[0], -1, 1)), 1);
}

/**
 * Hauling: leaning well into it with short heavy steps; on a rope (c.rope) it runs over the inner
 * shoulder in both hands, otherwise both hands push a bar before the chest (a capstan's).
 */
function haul(P, c) {
  const { S } = c, k = S.k;
  walk(P, c, { lean: 0.5, armSwing: 0, sway: 0.6, reach: 0.16 * k });
  P[3] = 0.3; P[6] = c.rope ? 0.3 : 0.22; P[9] = -0.42;
  const T = trunk(S, P);
  if (!c.rope) { for (const s of [-1, 1]) armTo(S, P, s, apply(T.chest, [s * 0.2 * k, S.shoulderY - 0.16 * k, -0.4 * k]), [s * 0.9, -0.4, 0.4], [0.6, 0, 0]); return; }
  const side = c.left ? 1 : -1; // a man in the left file has the rope on his right
  const sh = apply(T.chest, [side * S.shoulder * 0.76, S.shoulderY + 0.05 * k, -0.02]);
  armTo(S, P, side, add(sh, [side * 0.02, -0.07 * k, -0.2 * k]), [side * 0.8, -0.6, 0.2], [0.3, 0, 0]);
  armTo(S, P, -side, add(sh, [-side * 0.05, -0.14 * k, -0.36 * k]), [-side * 0.9, -0.5, 0.1], [0.3, 0, 0]);
}

/** Working a shaduf: both hands on the bucket's rope before him, hauling it down into the water and letting it rise. */
function shaduf(P, c) {
  const { S } = c, k = S.k, lift = c.lift ?? 0.5, pull = 1 - lift;
  stand(P, c);
  P[1] = -0.03 * k - 0.15 * k * pull; P[2] = -0.05 * pull; P[3] = 0.1 + 0.3 * pull; P[6] = 0.06 + 0.28 * pull; P[9] = -0.1 - 0.28 * pull - 0.25 * lift;
  leg(P, -1, -0.12 * k, S.ankle, -0.2 * k, 0, 0.1); leg(P, 1, 0.12 * k, S.ankle, 0.16 * k, 0.1 + 0.25 * pull, 0.25);
  // hand over hand on the rope: from the knees up to the full reach of the arms before the face
  const y = mix(0.66, 1.58, lift) * k, z = -mix(0.46, 0.38, lift) * k;
  armTo(S, P, 1, [0.045, y + 0.1 * k, z], [0.9, -0.5, 0.3], [0.2, 0, 0]);
  armTo(S, P, -1, [-0.045, y - 0.08 * k, z - 0.01], [-0.9, -0.5, 0.3], [0.2, 0, 0]);
}

/**
 * Swinging a long tool in both hands (a hoe, a pick, a maul, a rake): up, down hard into the ground
 * ahead, a drag back. The tool is placed; the hands hold it at its end and part-way down.
 */
function chop(P, c) {
  const { S, t, ph } = c, k = S.k, L = (c.tool?.len ?? 1.2) * k, high = c.tool?.swing === 'maul' ? 1 : 0;
  const cyc = fract(t * (c.rate ?? 0.62) + ph);
  // up 0..0.4, down 0.4..0.6, at the ground and dragging back 0.6..0.86, recover 0.86..1
  const up = cyc < 0.4 ? sm(0, 0.4, cyc) : cyc < 0.6 ? 1 - sm(0.4, 0.6, cyc) ** 1.5 : 0;
  const drag = cyc > 0.6 && cyc < 0.86 ? sm(0.6, 0.86, cyc) : cyc >= 0.86 ? 1 - sm(0.86, 1, cyc) : 0;
  stand(P, c);
  const short = clamp((1.25 - L / k) / 0.4, 0, 1), bend = 0.5 + 0.34 * short - (0.28 + 0.1 * high) * up;
  P[0] = 0; P[1] = (-0.07 - 0.08 * short) * k + 0.035 * k * up; P[2] = -0.02 - 0.03 * (1 - up); P[3] = bend * 0.55; P[4] = 0.12; P[5] = 0;
  P[6] = bend * 0.55; P[7] = 0.1 - 0.1 * up; P[8] = 0; P[9] = -bend * 0.55; P[10] = -0.2; P[11] = 0;
  leg(P, -1, -0.13 * k, S.ankle, -0.24 * k, 0, 0.05); leg(P, 1, 0.12 * k, S.ankle, 0.2 * k, 0.12 * (1 - up), 0.35);
  // the tool's head: at the ground ahead, raised over the right shoulder
  const down = [0.03, 0.03, -(0.95 - 0.12 * short) * k + 0.22 * drag * k], top = [0.2 * k, (1.55 + 0.45 * high - 0.4 * short) * k, -(0.42 - 0.5 * high + 0.25 * short) * k];
  const head = [mix(down[0], top[0], up), mix(down[1], top[1], up) + 0.2 * k * Math.sin(PI * up) * (1 - high), mix(down[2], top[2], up)];
  // the end of the shaft in the right hand: by the hip when the head is down, up by the shoulder when raised
  const end = [mix(0.16, 0.24, up) * k, mix(0.86 - 0.26 * short, 1.3 + 0.2 * high - 0.36 * short, up) * k, mix(-0.12 - 0.22 * short, 0.02 + 0.1 * high - 0.2 * short, up) * k + 0.1 * drag * k];
  const d = unit(sub(head, end)), g0 = add(end, scl(d, 0.08 * k)), g1 = add(end, scl(d, Math.min(L * 0.5, 0.52 * k)));
  armTo(S, P, 1, g0, [0.8, -0.2, 0.6], [0.4, 0, 0]);
  armTo(S, P, -1, g1, [-0.8, -0.5, 0.3], [0.4, 0, 0]);
  // the prop's origin is the shaft's end, its length along its own -z
  prop(P, false, end[0], end[1], end[2], Math.asin(clamp(d[1], -1, 1)), Math.atan2(-d[0], -d[2]), 0, 1);
}

/** Ramming with a paviour's rammer: lifted upright in both hands and let fall on the stones before the feet. */
function tamp(P, c) {
  const { S, t, ph } = c, k = S.k, L = (c.tool?.len ?? 1.2) * k, cyc = fract(t * (c.rate ?? 0.55) + ph);
  const up = cyc < 0.55 ? sm(0, 0.55, cyc) : 1 - sm(0.55, 0.72, cyc) ** 1.6;
  stand(P, c);
  P[1] = -0.05 * k + 0.03 * k * up; P[3] = 0.12 - 0.06 * up; P[6] = 0.16 - 0.1 * up; P[9] = 0.2 - 0.1 * up; P[4] = 0; P[7] = 0; P[10] = 0;
  leg(P, -1, -0.15 * k, S.ankle, 0.02 * k, 0, 0.2); leg(P, 1, 0.15 * k, S.ankle, 0.06 * k, 0, 0.25);
  // the rammer stands plumb before him: its head on the ground, lifted a hand's breadth or two
  const foot = [0, 0.02 + 0.3 * up * k, -0.36 * k], top = [0, foot[1] + L, foot[2] + 0.02];
  const d = unit(sub(foot, top));
  armTo(S, P, 1, [0.06, Math.min(top[1] - 0.1 * k, (1.2 + 0.3 * up) * k), top[2] + 0.02], [0.9, -0.4, 0.4], [0.4, 0, 0]);
  armTo(S, P, -1, [-0.06, Math.min(top[1] - 0.3 * k, (0.98 + 0.3 * up) * k), top[2] + 0.02], [-0.9, -0.4, 0.4], [0.4, 0, 0]);
  prop(P, false, top[0], top[1], top[2], Math.asin(clamp(d[1], -1, 1)), Math.atan2(-d[0], -d[2]), 0, 1);
}

/** Sweeping or raking: a long handle in both hands, drawn across the ground before the feet and back. */
function sweep(P, c) {
  const { S, t, ph } = c, k = S.k;
  const w = Math.sin(TAU * (t * (c.rate ?? 0.55) + ph)), w2 = Math.cos(TAU * (t * (c.rate ?? 0.55) + ph));
  stand(P, c);
  P[0] = 0.015 * w; P[1] = -0.04 * k; P[3] = 0.16; P[4] = 0.1 * w; P[5] = 0; P[6] = 0.2; P[7] = 0.16 * w; P[8] = 0; P[9] = -0.05; P[10] = -0.2 * w; P[11] = 0;
  leg(P, -1, -0.12 * k, S.ankle, -0.1 * k, 0, 0.1); leg(P, 1, 0.12 * k, S.ankle, 0.1 * k, 0, 0.3);
  const head = [(0.1 + 0.4 * w) * k, 0.04 + 0.03 * Math.max(0, w2), -(0.72 - 0.1 * Math.abs(w)) * k];
  const end = [(0.2 - 0.1 * w) * k, 1.2 * k, -0.08 * k];
  const d = unit(sub(head, end));
  armTo(S, P, 1, add(end, scl(d, 0.06 * k)), [0.9, -0.2, 0.4], [0.4, 0, 0]);
  armTo(S, P, -1, add(end, scl(d, 0.5 * k)), [-0.9, -0.4, 0.2], [0.4, 0, 0]);
  prop(P, false, end[0], end[1], end[2], Math.asin(clamp(d[1], -1, 1)), Math.atan2(-d[0], -d[2]), 0, 1);
}

/** Reaping: bent low, the left hand gathering the stalks, the sickle in the right drawn through them; small steps on. */
function reap(P, c) {
  const { S, t, ph } = c, k = S.k, cyc = fract(t * (c.rate ?? 0.5) + ph);
  const cut = cyc < 0.5 ? sm(0.05, 0.5, cyc) : 1 - sm(0.5, 0.95, cyc), w = Math.sin(TAU * cyc);
  if (c.moving > 0.5) walk(P, c, { armSwing: 0, sway: 0.4, reach: 0.1 * k }); else stand(P, c);
  P[1] += -0.1 * k; P[2] = -0.1 * k; P[3] = 0.62; P[6] = 0.42 + 0.06 * w; P[7] = -0.25 + 0.3 * cut; P[8] = 0; P[9] = -0.5; P[10] = 0.1; P[11] = 0;
  const y = 0.42 * k;
  armTo(S, P, -1, [-0.16 * k, y + 0.06 * k, -0.62 * k], [-0.8, -0.2, 0.5], [0.4, 0, 0]);
  armTo(S, P, 1, [mix(0.42, -0.02, cut) * k, y - 0.04 * k, -mix(0.42, 0.6, Math.sin(PI * cut)) * k], [0.9, 0.1, 0.4], [0.5, -0.6, 0]);
  prop(P, false, 0, 0, 0, 0, 0, 0, 2);
}

/** Sitting cross-legged on the ground: writing on the knee, or mending, the head bent to the work. */
function sit(P, c) {
  const { S, t, ph } = c, k = S.k, br = Math.sin(t * 1.4 + ph * 9), wr = Math.sin(t * 3.1 + ph * 5);
  stand(P, c);
  P[0] = 0; P[1] = 0.115 * k - S.hipY + 0.02; P[2] = 0.06 * k; P[3] = -0.06; P[4] = 0; P[5] = 0;
  P[6] = 0.24 + 0.012 * br; P[7] = 0.03 * Math.sin(t * 0.3 + ph); P[8] = 0; P[9] = 0.26 + 0.04 * Math.sin(t * 0.37 + ph * 3); P[10] = 0.12 * Math.sin(t * 0.23 + ph * 13); P[11] = 0;
  leg(P, -1, 0.13 * k, 0.1 * k, -0.3 * k, 0.9, -1.2, [-1, 0.25, -0.55]);
  leg(P, 1, -0.11 * k, 0.07 * k, -0.2 * k, 0.9, 1.2, [1, 0.25, -0.55]);
  armTo(S, P, -1, [-0.15 * k, 0.42 * k, -0.32 * k], [-0.9, -0.3, 0.3], [0.5, 0, 0]);
  armTo(S, P, 1, [(0.08 + 0.02 * wr) * k, 0.4 * k, -(0.34 + 0.01 * Math.cos(t * 3.1 + ph * 5)) * k], [0.9, -0.3, 0.3], [0.6, 0, 0]);
  prop(P, false, 0, 0, 0, 0, 0, 0, 2); prop(P, true, 0, 0, 0, 0, 0, 0, 2);
}

/** Kneeling on both knees, the shins flat behind: the base of grinding, pounding and working the bellows. */
function kneel(P, c, lean, up = 0) {
  const { S } = c, k = S.k;
  stand(P, c);
  P[0] = 0; P[1] = (0.4 + up) * k - S.hipY; P[2] = 0.02; P[3] = lean * 0.45; P[4] = 0; P[5] = 0;
  P[6] = lean * 0.55; P[7] = 0; P[8] = 0; P[9] = -lean * 0.5 + 0.1; P[10] = 0; P[11] = 0;
  for (const s of [-1, 1]) leg(P, s, s * 0.11 * k, 0.065 * k, 0.36 * k, 1.35, 0, [s * 0.25, -0.5, -1]);
}
/** Grinding at a saddle quern: both hands on the rubbing stone, the whole body rocking it away and back. */
function grind(P, c) {
  const { S, t, ph } = c, k = S.k, w = Math.sin(TAU * (t * (c.rate ?? 0.6) + ph));
  kneel(P, c, 0.72 + 0.2 * w, 0.03 * w);
  P[2] = -0.03 * w;
  const z = -(0.6 + 0.14 * w) * k;
  for (const s of [-1, 1]) armTo(S, P, s, [s * 0.1 * k, 0.24 * k, z], [s * 0.9, 0.1, 0.5], [0.9, 0, 0]);
}
/** Working a pair of bag bellows: kneeling upright, pressing one bag down as the other is drawn up. */
function bellows(P, c) {
  const { S, t, ph } = c, k = S.k, w = Math.sin(TAU * (t * (c.rate ?? 0.75) + ph));
  kneel(P, c, 0.36, 0.02);
  P[5] = 0.05 * w; P[8] = 0.07 * w; P[7] = 0.06 * w;
  for (const s of [-1, 1]) armTo(S, P, s, [s * 0.22 * k, (0.5 + 0.13 * s * w) * k, -0.5 * k], [s * 0.9, 0.2, 0.5], [0.9, 0, 0]);
}
/** Pounding with a hammer or a stone on an anvil stone: kneeling, the left hand steadying the work, the right striking. */
function pound(P, c) {
  const { S, t, ph } = c, k = S.k, cyc = fract(t * (c.rate ?? 1.1) + ph);
  const up = cyc < 0.6 ? sm(0, 0.6, cyc) : 1 - sm(0.6, 0.78, cyc) ** 2;
  kneel(P, c, 0.5 - 0.1 * up, 0.0);
  P[7] = 0.1 * up; P[9] += 0.1;
  armTo(S, P, -1, [-0.12 * k, 0.26 * k, -0.52 * k], [-0.9, 0.1, 0.5], [0.9, 0, 0]);
  // the hammer hand: from before the shoulder down onto the stone
  const hi = apply(trunk(S, P).chest, [S.shoulder + 0.06 * k, S.shoulderY - 0.02 * k, -0.34 * k]), lo = [0.12 * k, 0.34 * k, -0.5 * k];
  armTo(S, P, 1, [mix(lo[0], hi[0], up), mix(lo[1], hi[1], up), mix(lo[2], hi[2], up)], [0.9, -0.1, 0.6], [0.6 - 1.0 * up, 0, 0]);
  prop(P, false, 0, 0, 0, 0, 0, 0, 2);
}
/** A mason at a block: the chisel held to the stone in the left hand, the mallet in the right tapping it. */
function chisel(P, c) {
  const { S, t, ph } = c, k = S.k, cyc = fract(t * (c.rate ?? 1.3) + ph), up = cyc < 0.65 ? sm(0, 0.65, cyc) : 1 - sm(0.65, 0.8, cyc) ** 2;
  stand(P, c);
  P[1] = -0.05 * k; P[3] = 0.2; P[6] = 0.22; P[7] = -0.12; P[9] = 0.12; P[10] = 0.05;
  leg(P, -1, -0.12 * k, S.ankle, -0.14 * k, 0, 0.1); leg(P, 1, 0.13 * k, S.ankle, 0.12 * k, 0, 0.3);
  armTo(S, P, -1, [-0.07 * k, 0.98 * k, -0.47 * k], [-0.9, -0.4, 0.3], [0.2, 0.5, 0]);
  armTo(S, P, 1, [(0.16 + 0.08 * up) * k, (1.02 + 0.2 * up) * k, -(0.36 - 0.1 * up) * k], [0.9, -0.3, 0.5], [0.3 - 0.9 * up, 0, 0]);
  prop(P, false, 0, 0, 0, 0, 0, 0, 2); prop(P, true, 0, 0, 0, 0, 0, 0, 2);
}
/** Winnowing or sieving: a tray in both hands tossed up and caught, the body rising with it. */
function winnow(P, c) {
  const { S, t, ph } = c, k = S.k, cyc = fract(t * (c.rate ?? 0.45) + ph), up = Math.max(0, Math.sin(TAU * cyc)) ** 0.8;
  stand(P, c);
  P[1] = -0.05 * k + 0.04 * k * up; P[3] = 0.1 - 0.06 * up; P[6] = 0.16 - 0.14 * up; P[9] = -0.05 - 0.2 * up;
  leg(P, -1, -0.14 * k, S.ankle, -0.08 * k, 0, 0.15); leg(P, 1, 0.14 * k, S.ankle, 0.08 * k, 0, 0.3);
  const y = (1.0 + 0.36 * up) * k, z = -(0.36 + 0.06 * up) * k, hw = (c.tool?.half ?? 0.2) * k;
  for (const s of [-1, 1]) armTo(S, P, s, [s * hw, y, z + 0.04], [s * 0.9, -0.5, 0.4], [0.5, 0, 0]);
  prop(P, false, 0, y - 0.03, z, -0.25 * up, 0, 0, 1);
}
/** Pouring from a pot held in both hands, standing or walking slowly on. */
function pour(P, c) {
  const { S, t, ph } = c;
  if (c.moving > 0.5) walk(P, c, { armSwing: 0, sway: 0.5 }); else stand(P, c);
  P[6] += 0.16; P[9] += 0.12;
  carrying(P, { ...c, hold: 'both', tilt: -0.75 - 0.12 * Math.sin(t * 1.3 + ph * 7) }, c.moving > 0.5);
}
/** Treading a wheel: walking on the spot, the hands on a rail before the chest. */
function tread(P, c) {
  const { S } = c, k = S.k;
  walk(P, c, { armSwing: 0, sway: 0.7, lean: 0.12 });
  for (const s of [-1, 1]) armTo(S, P, s, [s * 0.17 * k, 1.06 * k, -0.4 * k], [s * 0.9, -0.5, 0.4], [0.7, 0, 0]);
}
/** Talking with someone: standing, the weight easy, a hand lifting now and then, a small nod. */
function talk(P, c) {
  const { S, t, ph } = c;
  stand(P, c);
  const g = sm(0.55, 0.95, Math.sin(t * 0.5 + ph * 23)) * (0.8 + 0.2 * Math.sin(t * 2.3)), nod = Math.sin(t * 1.9 + ph * 3) * sm(0.2, 0.9, Math.sin(t * 0.33 + ph * 9));
  P[9] += 0.035 * nod; P[11] += 0.04 * Math.sin(t * 0.41 + ph * 5);
  if (!c.hold || c.hold === 'back' || c.hold === 'head') armByAngles(S, P, c.left ? 1 : -1, 0.18 + 0.3 * g, 0.1 + 0.08 * g, 0.5 + 1.0 * g, 0.5 - 0.3 * g, [0.3 * g, 0, 0]);
}

/**
 * Ducked down while a fight goes on near by (History Defender): a low crouch on the balls of the
 * feet, folded over the knees, the head tucked and both arms over it, breathing fast. What he was
 * carrying is put down or kept close: a staff or a tool lies beside him, a pot stands before him, a
 * pail stays in the hand on the ground, a basket stays in the crook of the arm; under a load on the
 * head he squats upright with both hands to it.
 */
function cower(P, c) {
  const { S, t, ph, hold } = c, k = S.k, br = Math.sin(t * 4.1 + ph * 9), sh = Math.sin(t * 9.7 + ph * 31) * Math.sin(t * 1.3 + ph * 7);
  stand(P, c);
  const loaded = hold === 'head', fold = loaded ? 0.12 : 1;
  P[0] = 0; P[1] = 0.31 * k - S.hipY + 0.004 * br; P[2] = (loaded ? 0.1 : 0.19) * k; P[3] = 0.08 + 0.27 * fold; P[4] = 0; P[5] = 0;
  P[6] = 0.06 + 0.44 * fold + 0.012 * br; P[7] = 0.012 * sh; P[8] = 0;
  P[9] = loaded ? -(P[3] + P[6]) + 0.03 : 0.36 + 0.015 * sh; P[10] = 0.02 * sh; P[11] = 0;
  for (const s of [-1, 1]) leg(P, s, s * 0.125 * k, S.ankle + 0.04 * k, -0.07 * k, 0.72, 0.22, [s * 0.34, 0.25, -1]);
  // the hands: laced over the top of the head, the elbows forward round the face
  const over = (s) => {
    const o = s < 0 ? O.armL : O.armR;
    P[o] = s * 0.1 * k; P[o + 1] = S.crown - (0.05 - 0.004 * sh) * k; P[o + 2] = -0.085 * k;
    P[o + 3] = s * 0.75; P[o + 4] = 0.05; P[o + 5] = -0.65;
    P[o + 6] = 0.35; P[o + 7] = 0; P[o + 8] = s * 0.25;
  };
  if (loaded) {
    const h = (c.tool?.half ?? 0.16) * k, up = (c.tool?.up ?? 0.15) * k, C = trunk(S, P).chest;
    for (const s of [-1, 1]) armTo(S, P, s, apply(C, [s * h, S.crown + up, 0]), [s, -0.1, -0.25], [0.2, 0, s * 0.3]);
    return;
  }
  if (hold === 'hand') armTo(S, P, 1, [(S.shoulder + 0.13) * k, 0.38 * k, -0.02 * k], [0.9, 0.2, 0.5]); else over(1);
  if (hold === 'arm') { armByAngles(S, P, -1, 0.25, 0.1, 1.5, 0.75, [0, 0, 0]); prop(P, true, 0, 0, 0, 0, 0, 0, 0); } else over(-1);
  if (hold === 'stick') prop(P, false, 0.4 * k, 0.03, 0.5 * k, -PI / 2, 0, 0, 1);
  else if (hold === 'tool') prop(P, false, 0.4 * k, 0.04, 0.55 * k, 0, 0, 0, 1);
  else if (hold === 'both') prop(P, false, 0, 0.16, -0.62 * k, 0, 0, 0, 1);
  else if (hold === 'inhand') { prop(P, false, 0, 0, 0, 0, 0, 0, 2); prop(P, true, 0, 0, 0, 0, 0, 0, 2); }
}

const BY_ACT = [];
BY_ACT[ACTS.stand] = (P, c) => { stand(P, c); carrying(P, c, false); };
BY_ACT[ACTS.talk] = (P, c) => { talk(P, c); halted(P, c); carrying(P, c, false); };
BY_ACT[ACTS.walk] = (P, c) => { walk(P, c, { armSwing: c.hold === 'back' ? 0.6 : 1 }); carrying(P, c, true); };
BY_ACT[ACTS.carry] = (P, c) => { walk(P, c, { armSwing: 0.7, sway: 0.7 }); carrying(P, c, true); };
BY_ACT[ACTS.haul] = haul;
BY_ACT[ACTS.shaduf] = shaduf;
BY_ACT[ACTS.hoe] = (P, c) => (c.tool?.swing === 'sweep' ? sweep(P, c) : c.tool?.swing === 'chisel' ? chisel(P, c) : c.tool?.swing === 'tamp' ? tamp(P, c) : chop(P, c));
BY_ACT[ACTS.reap] = reap;
BY_ACT[ACTS.sit] = sit;
BY_ACT[ACTS.grind] = grind;
BY_ACT[ACTS.pour] = pour;
BY_ACT[ACTS.winnow] = winnow;
BY_ACT[ACTS.bellows] = bellows;
BY_ACT[ACTS.pound] = pound;
BY_ACT[ACTS.sweep] = sweep;
BY_ACT[ACTS.chisel] = chisel;
BY_ACT[ACTS.tread] = tread;
BY_ACT[ACTS.cower] = cower;

/** A walker who has stopped keeps his feet where his last steps put them (so nothing slides as he stops and starts). */
function halted(P, c) {
  if (!c.halt || !(c.stride > 0)) return;
  const { S } = c, k = S.k, fl = footAt(S, c.gait, c.stride), fr = footAt(S, c.gait + 0.5, c.stride);
  const mid = (fl[0] + fr[0]) / 2;
  P[2] += -mid * 0.5; P[1] = Math.min(P[1], hipHeight(S, [[fl[0], S.ankle], [fr[0], S.ankle]], mid * 0.5) - S.hipY - 0.004 * k);
  leg(P, -1, -0.08 * k, S.ankle, -fl[0], 0, 0.12); leg(P, 1, 0.08 * k, S.ankle, -fr[0], 0, 0.12);
}
/** The pose of an act (an ACTS id) in context c, into P. A walker who is not moving stands. */
export function poseOf(act, c, P = new Float64Array(POSE_SIZE)) {
  P.fill(0);
  const walking = act === ACTS.walk || act === ACTS.carry || act === ACTS.haul || act === ACTS.tread;
  if (walking && !(c.moving > 0.5)) {
    stand(P, c); halted(P, c); carrying(P, c, false);
    if (act === ACTS.tread) for (const s of [-1, 1]) armTo(c.S, P, s, [s * 0.17 * c.S.k, 1.06 * c.S.k, -0.4 * c.S.k], [s * 0.9, -0.5, 0.4], [0.7, 0, 0]);
    return P;
  }
  (BY_ACT[act] ?? BY_ACT[0])(P, c);
  // someone working his way slowly along (a sweeper down a street) takes small steps as he goes
  if ((act === ACTS.hoe || act === ACTS.sweep) && c.moving > 0.5 && c.stride > 0) {
    const fl = footAt(c.S, c.gait, c.stride), fr = footAt(c.S, c.gait + 0.5, c.stride), k = c.S.k;
    leg(P, -1, -0.11 * k, fl[1], -fl[0] - 0.06 * k, fl[2], 0.12); leg(P, 1, 0.11 * k, fr[1], -fr[0] + 0.06 * k, fr[2], 0.2);
    P[1] = Math.min(P[1], hipHeight(c.S, [[fl[0] + 0.06 * k, fl[1]], [fr[0] - 0.06 * k, fr[1]]], -P[2]) - c.S.hipY - 0.004 * k);
  }
  return P;
}

/**
 * Turn the head (and a little of the chest) of a pose toward a point of the figure's space, by `much`
 * (0..1): the head as far as a neck goes, the rest left to the body's own turning.
 */
export function lookToward(S, P, pt, much = 1) {
  if (much <= 0) return P;
  const T = trunk(S, P), local = apply(inverse(T.chest), pt), e = [0, S.eye[1], 0];
  const dx = local[0] - e[0], dy = local[1] - e[1], dz = local[2] - e[2];
  const yaw = clamp(Math.atan2(-dx, -dz), -1.15, 1.15), pitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.45, 0.5);
  P[7] += yaw * 0.22 * much;
  P[10] = mix(P[10], yaw * 0.78, much); P[9] = mix(P[9], pitch, much); P[11] *= 1 - much;
  return P;
}
