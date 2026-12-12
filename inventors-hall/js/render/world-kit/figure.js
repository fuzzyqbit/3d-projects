// The body of a background person: a human figure built in code to the skeleton of core/pose.js, at
// rest (standing, arms straight down), with every vertex bound to up to four bones so that elbows,
// knees, waists and skirts bend smoothly when the people shader moves them.
//
// A figure is a list of pieces (createBody(...).add(...)), each a small geometry carrying:
//   position, normal, color (a shade of its tone, or its own colour), uv (the face's painted map:
//   u, v and how strongly it applies), skinA (four bones), skinB (three weights and tone + 8 x option).
// Tones take a person's own colours: skin, cloth, hair, cloth2 (a second garment), cloth3 (hat or
// trim); 'own' keeps the vertex colour. An option is a group of vertices only some people show (a
// hair style, a beard, a hat, the thing carried): see OPTION_BITS.
//
// Everything here is surfaces laid over cross sections (after art/inventor.js): the trunk, limbs and
// clothes as stacked super-elliptic rings, the head as rings from the jaw to the crown with the
// face's features pushed out of it, hair and caps as shells over the head.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skeleton, BONE } from '../../core/pose.js';

export const TONE = Object.freeze({ skin: 0, cloth: 1, hair: 2, own: 3, cloth2: 4, cloth3: 5 });
/** How many option groups a figure may have (bits of a float the shader can test exactly). */
export const OPTION_BITS = 22;

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const spow = (x, e) => (x < 0 ? -1 : 1) * Math.abs(x) ** e;
const G = (dx, dy, sx, sy) => Math.exp(-((dx / sx) ** 2) - ((dy / sy) ** 2));
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** Piecewise-linear lookup in rows sorted by their first number: column k at v. */
function table(rows, v, k) {
  if (v <= rows[0][0]) return rows[0][k];
  for (let i = 1; i < rows.length; i++) if (v <= rows[i][0]) { const a = rows[i - 1], b = rows[i]; return a[k] + ((b[k] - a[k]) * (v - a[0])) / (b[0] - a[0] || 1); }
  return rows[rows.length - 1][k];
}
/** n + 1 values from lo to hi, closer together where density(x) is high. */
function warp(n, lo, hi, density) {
  const N = 300, cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + density(lo + ((hi - lo) * (i - 0.5)) / N));
  const out = [];
  for (let k = 0; k <= n; k++) {
    const target = (cum[N] * k) / n;
    let i = 1; while (i < N && cum[i] < target) i++;
    out.push(lo + ((hi - lo) * (i - 1 + (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))) / N);
  }
  return out;
}
const sLin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// ── Surfaces ────────────────────────────────────────────────────────────────────────────────────
/**
 * A grid of points as an indexed geometry. pts: W x H arrays [x, y, z, shade?] (row by row); wrap joins
 * the last column to the first (a closed tube shares its seam, so its normals are smooth there).
 */
function gridGeo(pts, W, H, { wrap = false, keep = null } = {}) {
  const n = W * H, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const p = pts[k], c = p[3] ?? 1;
    pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2];
    if (Array.isArray(c)) { col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2]; } else { col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = c; }
  }
  const idx = [], cols = wrap ? W : W - 1;
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < cols; i++) {
    if (keep && !keep(i, j)) continue;
    const a = j * W + i, b = j * W + ((i + 1) % W), c = a + W, d = b + W;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A surface fn(u, v) -> [x, y, z, shade?] sampled at the given us and vs. */
function surface(fn, us, vs, o = {}) {
  const pts = [];
  for (const v of vs) for (const u of us) pts.push(fn(u, v));
  return gridGeo(pts, us.length, vs.length, o);
}
const span = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const ringU = (n) => Array.from({ length: n }, (_, i) => -PI + (TAU * i) / n);

/**
 * A tube standing up the y axis from cross sections: sec(y) -> {w, f, b, e, x, z} (half-width, front and
 * back depths, squareness, centre). u is the angle round: 0 in front (-z), PI/2 at +x. off(u, y) pushes
 * the surface out (cloth over a body, folds); shade(u, y) tints it. u0..u1 makes an open sheet.
 */
function tube(sec, y0, y1, nu, nv, { off = null, shade = null, u0 = null, u1 = null, ys = null } = {}) {
  const open = u0 !== null, us = open ? span(nu, u0, u1) : ringU(nu), vs = ys ?? span(nv, y0, y1);
  return surface((u, y) => {
    const s = sec(y), o = off ? off(u, y) : 0, e = s.e ?? 1, sn = Math.sin(u), cs = Math.cos(u);
    return [(s.x ?? 0) + (s.w + o) * spow(sn, e), y, (s.z ?? 0) - ((cs > 0 ? s.f : s.b) + o) * spow(cs, e), shade ? shade(u, y) : 1];
  }, us, vs, { wrap: !open });
}
/** A round tube along a path of points, with a radius at each: fingers, straps, cords, plaits. */
function sweep(path, radii, sides = 5, { flat = 1, cap = true } = {}) {
  const P = path.map((p) => new THREE.Vector3(...p)), n = P.length, pts = [];
  let up = new THREE.Vector3(1, 0, 0);
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    T.copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
    if (Math.abs(T.dot(up)) > 0.95) up = new THREE.Vector3(0, 0, 1);
    A.copy(up).addScaledVector(T, -up.dot(T)).normalize(); B.crossVectors(A, T);
    up = A.clone();
    const r = typeof radii === 'number' ? radii : radii[i];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU; pts.push([P[i].x + (A.x * Math.cos(a) + B.x * Math.sin(a) * flat) * r, P[i].y + (A.y * Math.cos(a) + B.y * Math.sin(a) * flat) * r, P[i].z + (A.z * Math.cos(a) + B.z * Math.sin(a) * flat) * r]); }
  }
  const g = gridGeo(pts, sides, n, { wrap: true });
  if (!cap) return g;
  // close the far end with a point
  const tip = P[n - 1].clone().addScaledVector(T, (typeof radii === 'number' ? radii : radii[n - 1]) * 0.7);
  const pos = Array.from(g.attributes.position.array), col = Array.from(g.attributes.color.array), idx = Array.from(g.index.array), t = pos.length / 3;
  pos.push(tip.x, tip.y, tip.z); col.push(1, 1, 1);
  for (let k = 0; k < sides; k++) idx.push((n - 1) * sides + k, (n - 1) * sides + ((k + 1) % sides), t);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setIndex(idx);
  out.computeVertexNormals(); g.dispose();
  return out;
}
/** A turned shape: points [radius, y] round the y axis; squash z; an arc of it from a0 for `arc`. */
function lathe(pts, seg = 12, { z = 1, arc = TAU, a0 = 0 } = {}) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg, a0, arc);
  if (z !== 1) g.scale(1, 1, z);
  return g;
}

// ── Pieces: a geometry with its bones, tone and option ──────────────────────────────────────────
const _n = new THREE.Vector3();
/**
 * Finish a geometry as a piece of a figure.
 *   bone: a bone id, or fn(x, y, z) -> a bone id or {bone: weight, ...} (the four heaviest are kept);
 *   tone: TONE.*; color: a hex for 'own' (or to tint a tone's shade); opt: its option group (0: always);
 *   ao: darken what faces down (default 0.2); out: [x, z] or [x, y, z]: the middle its faces turn away from.
 */
export function piece(g, { bone = BONE.chest, tone = TONE.cloth, opt = 0, color = null, ao = 0.2, out = null, face = null } = {}) {
  if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, nm = g.attributes.normal, n = p.count;
  // faces outward: turn the surface over if its normals point at its own middle
  if (out !== false) {
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    if (out) { c.x = out[0]; if (out.length > 2) { c.y = out[1]; c.z = out[2]; } else c.z = out[1]; }
    let s = 0;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 60))) s += (p.getX(i) - c.x) * nm.getX(i) + (out && out.length === 2 ? 0 : (p.getY(i) - c.y) * nm.getY(i)) + (p.getZ(i) - c.z) * nm.getZ(i);
    if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (let i = 0; i < nm.array.length; i++) nm.array[i] = -nm.array[i]; }
  }
  const had = g.attributes.color, col = new Float32Array(n * 3), tint = color === null ? [1, 1, 1] : sLin(color);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4), uv = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + ao * Math.min(0, nm.getY(i));
    for (let c = 0; c < 3; c++) col[i * 3 + c] = (had ? had.getComponent(i, c) : 1) * tint[c] * k;
    let b = typeof bone === 'function' ? bone(x, y, z) : bone;
    if (typeof b === 'number') { A[i * 4] = b; }
    else {
      const top = Object.entries(b).filter(([, w]) => w > 0.004).sort((u, v) => v[1] - u[1]).slice(0, 4), sum = top.reduce((s2, e) => s2 + e[1], 0) || 1;
      top.forEach(([id, w], k2) => { A[i * 4 + k2] = +id; if (k2 > 0) B[i * 4 + k2 - 1] = w / sum; });
    }
    B[i * 4 + 3] = tone + 8 * opt;
    if (face) { const f = face(x, y, z); uv[i * 3] = f[0]; uv[i * 3 + 1] = f[1]; uv[i * 3 + 2] = f[2]; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 3));
  g.setAttribute('skinA', new THREE.BufferAttribute(A, 4));
  g.setAttribute('skinB', new THREE.BufferAttribute(B, 4));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv', 'skinA', 'skinB'].includes(k)) g.deleteAttribute(k);
  void _n;
  return g;
}
/** Merge pieces into one figure geometry (disposing them). */
export function mergePieces(list) {
  const g = mergeGeometries(list, false);
  for (const q of list) q.dispose();
  g.computeBoundingSphere();
  g.boundingSphere.radius += 1.2; // limbs and tools reach beyond the rest pose
  return g;
}

// ── The body's cross sections ───────────────────────────────────────────────────────────────────
// Rows by height (metres on a 1.72 m man; scaled by the skeleton's k): [y, half-width, front, back].
const TORSO_M = [[0.795, 0.05, 0.06, 0.07], [0.83, 0.15, 0.088, 0.105], [0.87, 0.176, 0.098, 0.12], [0.93, 0.18, 0.102, 0.124], [1.0, 0.164, 0.106, 0.108], [1.08, 0.144, 0.102, 0.092],
  [1.17, 0.151, 0.108, 0.1], [1.27, 0.16, 0.12, 0.11], [1.345, 0.168, 0.112, 0.114], [1.395, 0.182, 0.094, 0.106], [1.422, 0.176, 0.08, 0.096], [1.44, 0.14, 0.072, 0.088], [1.452, 0.092, 0.066, 0.078], [1.458, 0.07, 0.062, 0.07], [1.485, 0.057, 0.056, 0.06], [1.53, 0.054, 0.055, 0.058], [1.58, 0.054, 0.056, 0.058]];
const TORSO_W = [[0.795, 0.05, 0.06, 0.07], [0.83, 0.16, 0.09, 0.11], [0.87, 0.19, 0.1, 0.126], [0.93, 0.194, 0.104, 0.13], [1.0, 0.17, 0.104, 0.11], [1.09, 0.128, 0.094, 0.086],
  [1.17, 0.134, 0.1, 0.092], [1.27, 0.142, 0.112, 0.1], [1.345, 0.148, 0.104, 0.104], [1.395, 0.158, 0.088, 0.098], [1.422, 0.152, 0.075, 0.09], [1.44, 0.122, 0.066, 0.082], [1.452, 0.08, 0.06, 0.072], [1.458, 0.062, 0.056, 0.064], [1.485, 0.05, 0.05, 0.054], [1.53, 0.047, 0.048, 0.051], [1.58, 0.047, 0.049, 0.051]];
// The arm by its length down from the shoulder joint (0..1 to the wrist): [t, across (x), deep (z)].
const ARM_M = [[-0.046, 0.0, 0.0], [-0.044, 0.012, 0.014], [-0.039, 0.023, 0.027], [-0.031, 0.033, 0.038], [-0.019, 0.041, 0.047], [-0.002, 0.048, 0.054], [0.03, 0.052, 0.058], [0.09, 0.051, 0.057], [0.2, 0.047, 0.054], [0.36, 0.042, 0.047], [0.5, 0.038, 0.041], [0.56, 0.04, 0.043], [0.68, 0.041, 0.044], [0.82, 0.033, 0.036], [0.95, 0.025, 0.03], [1.02, 0.024, 0.031]];
// The leg by its length down from the hip joint (0..1 to the ankle): [t, across, deep, the centre's push back].
const LEG_M = [[-0.1, 0.07, 0.085, 0.01], [0.0, 0.086, 0.098, 0.008], [0.15, 0.084, 0.094, 0.004], [0.32, 0.072, 0.08, 0], [0.46, 0.056, 0.06, -0.004], [0.5, 0.054, 0.058, -0.006], [0.56, 0.052, 0.056, 0.0],
  [0.68, 0.052, 0.06, 0.012], [0.8, 0.042, 0.048, 0.008], [0.92, 0.033, 0.039, 0.004], [1.0, 0.034, 0.042, 0.0]];

/** The sections of a body on a skeleton: what the skin and every garment are laid over. */
function sections(S) {
  const k = S.k, woman = S.sex === 'woman', TR = woman ? TORSO_W : TORSO_M;
  const thin = woman ? 0.9 : 1;
  const torso = (y) => {
    const h = y / k, bust = woman ? 0.03 * Math.exp(-(((h - 1.268) / 0.05) ** 2)) : 0.012 * Math.exp(-(((h - 1.275) / 0.05) ** 2));
    return { w: table(TR, h, 1) * k, f: (table(TR, h, 2) + bust * 0.4) * k, b: table(TR, h, 3) * k, e: 0.82, x: 0, z: 0.012 * k * sm(1.0, 1.4, h) - 0.024 * k * sm(1.42, 1.58, h), bust: bust * k };
  };
  const arm = (side) => (y) => {
    const t = (S.shoulderY - y) / (S.upper + S.fore);
    return { w: table(ARM_M, t, 1) * k * thin, f: table(ARM_M, t, 2) * k * thin, b: table(ARM_M, t, 2) * k * thin, e: 1, x: side * (S.shoulder - 0.016 * k * sm(-0.01, -0.09, t)), z: 0.004 * k };
  };
  const leg = (side) => (y) => {
    const t = (S.hipY - y) / (S.thigh + S.shin), wide = woman ? 1 + 0.06 * sm(0.4, 0, t) : 1;
    return { w: table(LEG_M, t, 1) * k * wide * (woman ? 0.96 : 1), f: table(LEG_M, t, 2) * k * (woman ? 0.95 : 1), b: table(LEG_M, t, 2) * k * (woman ? 0.95 : 1), e: 1, x: side * S.hip * (1 + 0.04 * sm(0.5, 0, t)), z: table(LEG_M, t, 3) * k };
  };
  const neck = (y) => { const t = (y - 1.44 * k) / (0.14 * k); return { w: (woman ? 0.046 : 0.054) * k, f: (woman ? 0.046 : 0.054) * k, b: (woman ? 0.05 : 0.058) * k, e: 1, x: 0, z: (0.014 - 0.024 * t) * k }; };
  return { torso, arm, leg, neck };
}

// ── Which bones carry what ──────────────────────────────────────────────────────────────────────
function binds(S) {
  const k = S.k;
  const trunk = (x, y) => {
    const c = sm(S.waist[1] - 0.1 * k, S.waist[1] + 0.1 * k, y), h = sm(S.neck[1] - 0.005 * k, S.neck[1] + 0.07 * k, y);
    if (h > 0) return { [BONE.chest]: 1 - h, [BONE.head]: h };
    // the shoulders' caps go with the arms a little, so a raised arm lifts its shoulder
    const a = sm(S.shoulder - 0.07 * k, S.shoulder + 0.02 * k, Math.abs(x)) * sm(S.shoulderY - 0.1 * k, S.shoulderY - 0.02 * k, y) * 0.35;
    // below the hips' joints the buttocks and groin go with the thighs a little
    const t = sm(S.hipY + 0.02 * k, S.hipY - 0.1 * k, y) * 0.5, r = sm(-0.05 * k, 0.05 * k, x);
    return { [BONE.hips]: (1 - c) * (1 - t), [BONE.legL]: (1 - c) * t * (1 - r), [BONE.legR]: (1 - c) * t * r, [BONE.chest]: c * (1 - a), [x < 0 ? BONE.armL : BONE.armR]: c * a };
  };
  const arm = (side) => (x, y) => {
    const U = side < 0 ? BONE.armL : BONE.armR, F = side < 0 ? BONE.foreL : BONE.foreR, Hd = side < 0 ? BONE.handL : BONE.handR;
    const f = sm(S.elbowY + 0.05 * k, S.elbowY - 0.05 * k, y), h = sm(S.wristY + 0.025 * k, S.wristY - 0.02 * k, y);
    // the top of the shoulder stays with the chest where it meets the neck
    const c = sm(S.shoulderY - 0.035 * k, S.shoulderY + 0.05 * k, y) * sm(S.shoulder + 0.045 * k, S.shoulder - 0.05 * k, Math.abs(x)) * 0.85 + sm(S.shoulderY + 0.02 * k, S.shoulderY + 0.07 * k, y) * 0.3;
    const cc = Math.min(1, c);
    return { [BONE.chest]: cc, [U]: (1 - cc) * (1 - f), [F]: (1 - cc) * f * (1 - h), [Hd]: (1 - cc) * f * h };
  };
  const leg = (side) => (x, y) => {
    const T = side < 0 ? BONE.legL : BONE.legR, N = side < 0 ? BONE.shinL : BONE.shinR, Ft = side < 0 ? BONE.footL : BONE.footR;
    const h = sm(S.hipY - 0.1 * k, S.hipY + 0.06 * k, y), n = sm(S.kneeY + 0.06 * k, S.kneeY - 0.06 * k, y), f = sm(S.ankle + 0.05 * k, S.ankle + 0.0 * k, y);
    return { [BONE.hips]: h * 0.9, [T]: (1 - h * 0.9) * (1 - n), [N]: (1 - h * 0.9) * n * (1 - f), [Ft]: (1 - h * 0.9) * n * f };
  };
  /** Cloth hanging from the hips: with the hips at the top, with each leg lower down (the shins below the knee), shared between the legs in the middle. */
  const skirt = (x, y) => {
    const a = sm(S.hipY + 0.05 * k, S.hipY - 0.2 * k, y) * 0.96, r = sm(-0.04 * k, 0.04 * k, x), s = sm(S.kneeY + 0.05 * k, S.kneeY - 0.16 * k, y) * 0.85;
    const c = sm(S.waist[1] - 0.1 * k, S.waist[1] + 0.1 * k, y);
    if (c > 0.02) return { [BONE.hips]: 1 - c, [BONE.chest]: c };
    // (toward the hem it hangs from the hips a little more than it follows the legs, so a stride does not fling it out)
    const a2 = a * (1 - 0.3 * sm(S.kneeY + 0.1 * k, S.kneeY - 0.25 * k, y));
    return { [BONE.hips]: 1 - a2, [BONE.legL]: a2 * (1 - r) * (1 - s), [BONE.legR]: a2 * r * (1 - s), [BONE.shinL]: a2 * (1 - r) * s, [BONE.shinR]: a2 * r * s };
  };
  /** A full skirt, a coat's skirts, an apron over them: as `skirt`, but by the skirt's own bones, which follow the legs only part of the way while standing and walking. */
  const fullSkirt = (x, y) => {
    const w = skirt(x, y), out = {};
    const swap = { [BONE.legL]: BONE.skirtL, [BONE.legR]: BONE.skirtR, [BONE.shinL]: BONE.hemL, [BONE.shinR]: BONE.hemR };
    for (const [b, v] of Object.entries(w)) out[swap[b] ?? b] = v;
    return out;
  };
  /** Cloth over the shoulders (a cloak, a shawl): with the chest, and with the upper arms where it covers them. */
  const drape = (x, y) => {
    const a = sm(S.shoulder - 0.05 * k, S.shoulder + 0.05 * k, Math.abs(x)) * sm(S.shoulderY + 0.02 * k, S.shoulderY - 0.08 * k, y) * 0.55;
    const c = sm(S.waist[1] - 0.1 * k, S.waist[1] + 0.1 * k, y);
    return { [BONE.hips]: 1 - c, [BONE.chest]: c * (1 - a), [x < 0 ? BONE.armL : BONE.armR]: c * a };
  };
  return { trunk, arm, leg, skirt, fullSkirt, drape };
}

// ── The head ────────────────────────────────────────────────────────────────────────────────────
// Head space (after art/inventor.js): the origin at the top of the neck, the eyes at y = EYE_Y, the
// crown at CROWN; cross sections from the jaw's underside up: [y, half-width, front, back, squareness].
const EYE_Y = 0.165, EYE_X = 0.031, CROWN = 0.298, CHIN = 0.045;
const HEAD_ROWS = [[0.035, 0.043, 0.04, 0.040, 1.12], [0.05, 0.05, 0.074, 0.048, 1.16], [0.062, 0.055, 0.086, 0.056, 1.14], [0.08, 0.059, 0.093, 0.068, 1.08], [0.1, 0.064, 0.097, 0.080, 1.02],
  [0.12, 0.0685, 0.099, 0.091, 0.97], [0.14, 0.072, 0.098, 0.099, 0.94], [0.16, 0.0735, 0.097, 0.104, 0.92], [0.18, 0.0745, 0.096, 0.107, 0.9], [0.2, 0.0745, 0.093, 0.108, 0.88]];
function headRadii(y, F) {
  let r;
  if (y <= 0.2) r = [table(HEAD_ROWS, y, 1), table(HEAD_ROWS, y, 2), table(HEAD_ROWS, y, 3), table(HEAD_ROWS, y, 4)];
  else { const q = Math.sqrt(Math.max(0, 1 - ((y - 0.2) / (CROWN - 0.2)) ** 2)); r = [0.0745 * q ** 0.8, 0.093 * q ** 1.1, 0.108 * q ** 0.8, 0.86 + 0.1 * (1 - q)]; }
  // the jaw: narrower and finer on a woman, heavier on a broad-faced man
  const jaw = sm(0.13, 0.05, y);
  r[0] *= 1 + jaw * F.jaw; r[1] *= 1 + jaw * F.chin * 0.5;
  return r;
}
/** The face's features, metres forward of the cross sections, at X across and Y up from the eye line. */
function features(X, Y, F) {
  let f = 0;
  const ax = Math.abs(X), ny = -Y;
  // the eye sockets, the eyeballs under their lids, the brow ridge and between the brows
  f -= 0.0092 * G(ax - EYE_X, Y - 0.001, 0.017, 0.0125);
  f += 0.0046 * G(ax - EYE_X, Y + 0.0005, 0.0125, 0.0068);
  f += 0.0055 * F.brow * G(ax - 0.029, Y - 0.021, 0.026, 0.0075);
  f += 0.003 * F.brow * G(X, Y - 0.016, 0.01, 0.01);
  // the nose: a bridge rising from between the eyes to the tip, wings either side, the base
  const prof = ny < -0.008 ? 0 : ny < 0.036 ? mix(0.004, 0.0185, sm(-0.008, 0.036, ny)) : ny < 0.05 ? mix(0.0185, 0.004, sm(0.036, 0.05, ny)) : mix(0.004, 0, sm(0.05, 0.056, ny));
  const nw = mix(0.0062, 0.0105, sm(0.0, 0.04, ny)) * F.noseW;
  f += prof * F.nose * Math.exp(-((X / nw) ** 2));
  f += 0.006 * F.nose * G(X, Y + 0.037, 0.011 * F.noseW, 0.009);
  f += 0.0065 * F.nose * G(ax - 0.0135 * F.noseW, Y + 0.044, 0.0062, 0.0068);
  f -= 0.0011 * G(ax - 0.0075, Y + 0.0505, 0.0032, 0.0022);
  f -= 0.0016 * F.age * G(ax - 0.026 - 0.004 * (Y + 0.05) / 0.02, Y + 0.052, 0.0035, 0.013);
  // cheekbones and the cheeks' fullness (hollower with age)
  f += 0.0062 * G(ax - 0.051, Y + 0.013, 0.015, 0.011);
  f += (0.0035 + 0.002 * F.cheek) * G(ax - 0.042, Y + 0.04, 0.016, 0.02);
  // lips: the upper with its dip, the line between, the lower, the corners
  f += 0.0048 * F.lips * G(X, Y + 0.066, 0.02, 0.007) - 0.0014 * G(X, Y + 0.062, 0.0028, 0.006);
  f += 0.0028 * F.lips * G(X, Y + 0.0715, 0.021, 0.003);
  f -= 0.0036 * G(X, Y + 0.0748, 0.022, 0.0015);
  f += 0.0052 * F.lips * G(X, Y + 0.0795, 0.018, 0.0045);
  f -= 0.002 * G(ax - 0.0235, Y + 0.075, 0.004, 0.004);
  // the hollow under the lower lip, the chin, the temples
  f -= 0.0022 * G(X, Y + 0.0905, 0.014, 0.0035);
  f += 0.0062 * (1 + F.chin) * G(X, Y + 0.107, 0.016, 0.012);
  f -= 0.004 * G(ax - 0.068, Y - 0.03, 0.01, 0.02);
  return f;
}
const headPoint = (u, y, F) => {
  const [hw, zf, zb, e] = headRadii(y, F), s = Math.sin(u), c = Math.cos(u);
  const x = hw * spow(s, e);
  let z = -(c > 0 ? zf : zb) * spow(c, e);
  const front = sm(0.15, 0.85, c);
  if (front > 0) z -= front * features(x, y - EYE_Y, F);
  return [x, y, z + 0.004];
};
/** The face's shape by sex and age (0 young .. 1 old). */
function faceShape(woman, age = 0.4) {
  return woman
    ? { brow: 0.4, nose: 0.82, noseW: 0.88, lips: 1.15, jaw: -0.13, chin: -0.3, cheek: 0.7 - age, age: 0.3 + age }
    : { brow: 1.0, nose: 1.0, noseW: 1.0, lips: 0.95, jaw: 0.02, chin: 0, cheek: 0.2 - age * 0.6, age: 0.5 + age };
}
// Where the hair grows: the hairline's height above the eye line by the angle round from the front.
const HAIRLINES = {
  full: [[0, 0.07], [0.3, 0.069], [0.55, 0.074], [0.78, 0.07], [0.98, 0.056], [1.12, 0.036], [1.22, 0.0], [1.3, -0.03], [1.43, -0.032], [1.48, 0.036], [1.76, 0.034], [1.88, -0.03], [2.25, -0.082], [PI, -0.09]],
  high: [[0, 0.086], [0.3, 0.088], [0.55, 0.098], [0.78, 0.09], [0.98, 0.066], [1.12, 0.04], [1.22, 0.004], [1.3, -0.028], [1.43, -0.03], [1.48, 0.036], [1.76, 0.034], [1.88, -0.03], [2.25, -0.082], [PI, -0.09]],
  low: [[0, 0.058], [0.3, 0.058], [0.55, 0.062], [0.78, 0.058], [0.98, 0.046], [1.12, 0.03], [1.22, -0.004], [1.3, -0.034], [1.43, -0.036], [1.48, 0.03], [1.76, 0.03], [1.88, -0.034], [2.25, -0.084], [PI, -0.09]],
  // a cap or a cloth: straight across the brow and behind the ears
  band: [[0, 0.062], [0.9, 0.06], [1.2, 0.05], [1.45, 0.03], [1.75, 0.0], [2.2, -0.06], [PI, -0.075]],
  // over the ears and the nape too
  hood: [[0, 0.062], [0.8, 0.058], [1.0, 0.03], [1.15, -0.02], [1.3, -0.07], [1.6, -0.1], [PI, -0.11]],
};
const BEARDLINE = [[0, -0.055], [0.2, -0.057], [0.36, -0.054], [0.55, -0.05], [0.8, -0.042], [1.05, -0.03], [1.26, -0.028], [1.42, -0.032], [1.52, -0.1], [1.62, -0.3], [PI, -0.3]];

/**
 * A head's grid and what is made from it: the skin, and shells over it (hair, beards, caps).
 * q: the level of detail (1 near .. 0.4 far).
 */
function headKit(S, q, woman) {
  const F = faceShape(woman), hs = (S.crown - S.chin) / (CROWN - CHIN), at = [0, S.crown - CROWN * hs, -0.002 * S.k];
  const nu = Math.max(14, Math.round(46 * q)), nv = Math.max(12, Math.round(40 * q));
  const us = warp(nu, -PI, PI, (u) => 1 + 3.0 * Math.exp(-((u / 0.62) ** 2))).slice(0, nu);
  const ys = warp(nv, 0.03, CROWN, (y) => 1 + 2.2 * Math.exp(-(((y - 0.115) / 0.07) ** 2)) + 2.6 * sm(0.24, 0.295, y));
  const L = [];
  for (const y of ys) for (const u of us) L.push(headPoint(u, y, F));
  const W = us.length, H = ys.length;
  const place = (p) => [at[0] + p[0] * hs, at[1] + p[1] * hs, at[2] + p[2] * hs];
  // the local normals (for shells): from the grid itself
  const g0 = gridGeo(L, W, H, { wrap: true }), N = g0.attributes.normal.array.slice();
  {
    // outward: away from the head's middle
    let s = 0;
    for (let k = 0; k < L.length; k += 7) s += L[k][0] * N[k * 3] + (L[k][1] - 0.17) * N[k * 3 + 1] + L[k][2] * N[k * 3 + 2];
    if (s < 0) for (let k = 0; k < N.length; k++) N[k] = -N[k];
    // the crown's and the chin's rows are points: straight up and down
    for (let i = 0; i < W; i++) { const t = (H - 1) * W + i; N[t * 3] = 0; N[t * 3 + 1] = 1; N[t * 3 + 2] = 0; N[i * 3] = 0; N[i * 3 + 1] = -1; N[i * 3 + 2] = 0; }
  }
  g0.dispose();
  const uOf = (k) => us[k % W], yOf = (k) => ys[Math.floor(k / W)];
  /** The skin of the head: its vertices shaded, and mapped to the painted face. */
  const skin = () => {
    const pts = L.map((p, k) => {
      const Y = p[1] - EYE_Y, ax = Math.abs(p[0]), front = sm(0.0, -0.05, p[2]);
      // a shade in the sockets, under the nose and the lower lip and the jaw; warmth is painted in the face's map
      let c = 1 - 0.1 * front * G(ax - EYE_X, Y, 0.02, 0.012) - 0.12 * front * G(p[0], Y + 0.052, 0.012, 0.004) - 0.1 * front * G(p[0], Y + 0.09, 0.016, 0.005);
      c *= 1 - 0.14 * sm(0.07, 0.035, p[1]);
      const q2 = place(p); q2[3] = c;
      return q2;
    });
    const g = gridGeo(pts, W, H, { wrap: true });
    return piece(g, { bone: BONE.head, tone: TONE.skin, ao: 0.16, out: [0, at[1] + 0.17 * hs, 0], face: (x, y, z) => {
      const X = (x - at[0]) / hs, Y = (y - at[1]) / hs - EYE_Y, zz = (z - at[2]) / hs;
      const w = sm(-0.012, -0.06, zz) * sm(0.092, 0.07, Y) * sm(-0.132, -0.118, Y);
      return [X / FACE_W + 0.5, (Y - FACE_Y0) / FACE_H, w];
    } });
  };
  /**
   * A shell over the head where mask(u, X, Y, y) is at least a half, `thick(u, y, m)` proud of it: its
   * edge is slid onto the half-way line, so a hairline is a smooth curve, and thins to nothing there.
   */
  const shell = (mask, thick, { tone = TONE.hair, opt = 0, color = null, shade = null, lift = 0.0008 } = {}) => {
    const M = new Float32Array(L.length);
    for (let k = 0; k < L.length; k++) M[k] = mask(uOf(k), L[k][0], L[k][1] - EYE_Y, L[k][1]);
    const P2 = L.map((p) => p.slice()), N2 = N.slice(), m2 = Float32Array.from(M);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (M[k] >= 0.5) continue;
      let best = -1, bm = 0.5;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const jj = j + dj; if (jj < 0 || jj >= H) continue;
        const kk = jj * W + ((i + di + W) % W);
        if (M[kk] >= 0.5 && M[kk] > bm) { bm = M[kk]; best = kk; }
      }
      if (best < 0) continue;
      const t = (0.5 - M[k]) / Math.max(1e-6, M[best] - M[k]);
      for (let c = 0; c < 3; c++) { P2[k][c] = mix(L[k][c], L[best][c], t); N2[k * 3 + c] = mix(N[k * 3 + c], N[best * 3 + c], t); }
      m2[k] = 0.5;
    }
    const on = (k) => M[k] >= 0.5;
    const keep = (i, j) => { const a = j * W + i, b = j * W + ((i + 1) % W); return on(a) || on(b) || on(a + W) || on(b + W); };
    const pts = P2.map((p, k) => {
      const t = lift + thick(uOf(k), yOf(k), m2[k]) * sm(0.5, 1.0, m2[k]) ** 1.3;
      const l = Math.hypot(N2[k * 3], N2[k * 3 + 1], N2[k * 3 + 2]) || 1;
      const q2 = place([p[0] + (N2[k * 3] / l) * t, p[1] + (N2[k * 3 + 1] / l) * t, p[2] + (N2[k * 3 + 2] / l) * t]);
      q2[3] = shade ? shade(uOf(k), yOf(k)) : 1;
      return q2;
    });
    return piece(gridGeo(pts, W, H, { wrap: true, keep }), { bone: BONE.head, tone, opt, color, ao: 0.25, out: [0, at[1] + 0.17 * hs, 0] });
  };
  /** A point of head space (metres, before the head's scale) in the figure's. */
  return { F, hs, at, place, skin, shell, us, ys, radii: (y) => headRadii(y, F), q };
}
// The painted face's window on the head: X across (m), Y up from the eye line (m).
export const FACE_W = 0.17, FACE_H = 0.22, FACE_Y0 = -0.135;

// ── A body under construction ───────────────────────────────────────────────────────────────────
/**
 * Start a figure: createBody({sex: 'man' | 'woman', lod: 'near' | 'far'}) -> the builder B, with
 * B.S (the skeleton), B.add(piece), B.option(group, name) (the option id for a group's alternative),
 * and the wardrobe (B.skin, B.wear, B.hair, B.hat, B.shoes ...). B.finish() -> the merged geometry,
 * with geometry.userData.figure = {sex, options: {group: [{name, bit}]}, items: {name: {bit, hold, ...}}}.
 */
export function createBody({ sex = 'man', lod = 'near' } = {}) {
  const S = skeleton(sex), k = S.k, woman = S.sex === 'woman', q = lod === 'far' ? 0.4 : 1, near = q > 0.7;
  const sec = sections(S), bind = binds(S), list = [];
  const meta = { sex: S.sex, options: {}, items: {} };
  let bits = 0;
  const seg = (n, min = 5) => Math.max(min, Math.round(n * q));
  const B = { S, k, woman, q, near, sec, bind, meta, list, seg };
  B.add = (...gs) => { for (const g of gs.flat()) if (g) list.push(g); return B; };
  /** The option id for alternative `name` of `group` (each a bit; an alternative named '' or 'none' shows nothing). */
  B.option = (group, name) => {
    const G2 = (meta.options[group] ??= []);
    let o = G2.find((e) => e.name === name);
    if (!o) {
      if (!name || name === 'none') o = { name: name || 'none', bit: 0 };
      else { if (bits >= OPTION_BITS) throw new Error(`figure: more than ${OPTION_BITS} options`); o = { name, bit: ++bits }; }
      G2.push(o);
    }
    return o.bit;
  };
  /** Something carried: its option id, and how it is held (core/pose.js: 'hand', 'head', 'shoulder', 'back', 'both', 'stick', 'tool', 'inhand', 'arm'). */
  B.item = (name, hold, extra = {}) => { const bit = B.option('item', name); meta.items[name] = { bit, hold, ...extra }; return bit; };
  B.finish = () => { const g = mergePieces(list); g.userData.figure = meta; g.userData.skeleton = S; return g; };
  B.head = headKit(S, q, woman);

  // ── skin ──
  const SK = { tone: TONE.skin };
  /** The neck and head (always), with the ears near to. */
  B.skinHead = (neck = true) => {
    B.add(B.head.skin());
    if (neck) B.add(piece(tube(sec.torso, 1.4 * k, 1.575 * k, seg(12, 6), seg(5, 2), { shade: (u, y) => 1 - 0.16 * sm(1.51 * k, 1.57 * k, y) * sm(0.2, 0.9, Math.cos(u)) }), { ...SK, bone: bind.trunk }));
    if (near) for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(1, 10, 8), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i); const z = p.getZ(i), r = Math.hypot(y, z);
        if (x > 0) x *= 0.25 + 0.75 * sm(0.45, 0.95, r);
        y *= 1 + 0.15 * Math.max(0, y);
        p.setXYZ(i, x * 0.0105 * s, y * 0.031, z * 0.0175 * (1 - 0.25 * y));
      }
      g.computeVertexNormals();
      g.rotateY(-0.2 * s).rotateZ(0.08 * s);
      const c = B.head.place([s * 0.0735, EYE_Y - 0.008, 0.012]);
      g.scale(B.head.hs, B.head.hs, B.head.hs).translate(c[0], c[1], c[2]);
      B.add(piece(g, { ...SK, bone: BONE.head, color: 0xf6e4dc }));
    }
    return B;
  };
  /** The bare trunk from y0 up to y1 (metres on the 1.72 m man): the chest and its muscles, collar bones, the belly and navel, the back's hollow. */
  B.skinTorso = (y0 = 0.8, y1 = 1.575) => {
    const m = woman ? 0.5 : 1;
    // out of the surface, by the angle round and the height (in the man's metres)
    const relief = (u, h) => {
      const au = Math.abs(u), front = Math.cos(u) > 0 ? 1 : 0, back = 1 - front, ab = Math.abs(u - Math.sign(u) * PI);
      let r = 0;
      r += front * 0.011 * m * G(au - 0.5, h - 1.292, 0.3, 0.052);            // the breast muscles
      r -= front * 0.006 * m * G(au, h - 1.3, 0.1, 0.08);                      // the hollow between them
      r -= front * 0.004 * m * G(au, h - 1.12, 0.07, 0.11);                    // the line down the belly
      r += front * 0.004 * m * G(au - 0.33, h - 1.13, 0.2, 0.1);               // the belly's muscles either side
      r -= front * 0.006 * G(au, h - 1.015, 0.05, 0.012);                      // the navel
      r += front * 0.005 * G(au - 0.5, h - 1.432, 0.42, 0.01);                 // the collar bones
      r -= front * 0.006 * G(au, h - 1.44, 0.09, 0.016);                       // the hollow of the throat
      r -= back * 0.007 * G(ab, h - 1.2, 0.08, 0.2);                           // the spine's furrow
      r += back * 0.006 * m * G(ab - 0.5, h - 1.3, 0.25, 0.07);                // the shoulder blades
      return r * k * 1.7;
    };
    // the chest broad enough at the armpits, and the shoulders' shelf over the arms' caps, that the arms grow out of it
    const sect = (y) => { const s = { ...sec.torso(y) }, h = y / k; s.w += (0.014 * G(h - 1.36, 0, 0.05, 1) + 0.02 * G(h - 1.412, 0, 0.022, 1)) * k; return s; };
    const shade = (u, y) => {
      const h = y / k, au = Math.abs(u), front = Math.cos(u) > 0 ? 1 : 0;
      return 1 - 0.16 * sm(1.51, 1.57, h) * sm(0.2, 0.9, Math.cos(u)) - front * (0.2 * m * G(au - 0.5, h - 1.24, 0.34, 0.018) + 0.16 * m * G(au, h - 1.3, 0.07, 0.07) + 0.12 * m * G(au, h - 1.12, 0.05, 0.1) + 0.4 * G(au, h - 1.015, 0.045, 0.01) + 0.1 * G(au - 0.5, h - 1.42, 0.4, 0.008))
        + front * 0.1 * m * G(au - 0.52, h - 1.268, 0.035, 0.007) * -1.6 - (1 - front) * 0.09 * G(Math.abs(u - Math.sign(u) * PI), h - 1.2, 0.06, 0.2);
    };
    const ys = warp(seg(30, 10), y0 * k, y1 * k, (y) => 1 + 1.2 * G(y / k - 1.3, 0, 0.12, 1) + 1.5 * G(y / k - 1.02, 0, 0.04, 1));
    return B.add(piece(tube(sect, 0, 0, seg(30, 10), 0, { ys, off: (u, y) => relief(u, y / k), shade }), { ...SK, bone: bind.trunk }));
  };
  /** The bare arms from t0 down (0 the shoulder, 0.54 the elbow, 1 the wrist), and the hands. */
  B.skinArms = (t0 = -0.046, t1 = 1.02) => {
    const Lr = S.upper + S.fore;
    for (const s of [-1, 1]) {
      const ys = warp(seg(20, 7), S.shoulderY - t1 * Lr, S.shoulderY - t0 * Lr, (y) => 1 + 1.6 * Math.exp(-(((y - S.elbowY) / (0.06 * k)) ** 2)) + (t0 < 0 ? 5 * sm(S.shoulderY - 0.012 * k, S.shoulderY + 0.022 * k, y) : 0));
      B.add(piece(tube(sec.arm(s), 0, 0, seg(12, 6), 0, { ys, shade: (u, y) => 1 + 0.02 * Math.cos(u * 2) - 0.04 * G(y - S.elbowY, 0, 0.03 * k, 1) * sm(0, -1, Math.cos(u)) }), { ...SK, bone: bind.arm(s), out: [s * S.shoulder, 0] }));
    }
    return B;
  };
  /** The hands: a palm, a thumb, and near to four fingers a little curled (far off, one mass of them). */
  B.hands = (o = {}) => {
    for (const s of [-1, 1]) {
      const bone = s < 0 ? BONE.handL : BONE.handR, wx = s * S.shoulder, wy = S.wristY, K = k * (woman ? 0.92 : 1);
      const at = (x, y, z) => [wx + s * x * K, wy + y * K, 0.004 * k + z * K];
      // the palm: a flattened pad from the wrist to the knuckles, the heel of the thumb fuller (the palm faces the thigh: -x for the right hand)
      const palm = surface((u, v) => {
        const t = v, w = mix(0.027, 0.043, sm(0.0, 0.7, t)) * (t > 0.9 ? Math.sqrt(Math.max(0.2, 1 - ((t - 0.9) / 0.14) ** 2)) : 1), th = mix(0.015, 0.012, t);
        const cu = Math.cos(u), su = Math.sin(u);
        const x = th * spow(cu, 0.8) - (cu < 0 ? 0.006 * G(w * su + 0.02, t - 0.35, 0.016, 0.25) : 0), z = w * spow(su, 0.8);
        return [...at(x, -t * 0.098, z), 1 - 0.05 * (cu < 0 ? 1 : 0)];
      }, ringU(seg(10, 5)), span(seg(6, 3), -0.05, 1.0), { wrap: true });
      B.add(piece(palm, { ...SK, bone, out: at(0, -0.05, 0), color: 0xfff2ec, ...o }));
      // fingers: from the knuckles, each bending a little more than the last toward the palm
      const curl = 0.32, fing = [[-0.03, 0.074, 0.0085], [-0.0105, 0.084, 0.009], [0.0095, 0.079, 0.0086], [0.028, 0.062, 0.0076]];
      if (near) {
        fing.forEach(([fz, len, r], i) => {
          const pts = [], rad = [];
          let x = 0.001, y = -0.094 + Math.abs(i - 1.3) * -0.001 + (i === 3 ? 0.006 : 0), a = 0.1;
          const segs = [0, len * 0.45, len * 0.3, len * 0.25];
          for (let j2 = 0; j2 < 4; j2++) { a += j2 ? curl * (1 + i * 0.12) * (j2 === 1 ? 0.8 : 1) : 0; x -= Math.sin(a) * segs[j2]; y -= Math.cos(a) * segs[j2]; pts.push(at(x, y, fz + (i - 1.5) * 0.0012 * j2)); rad.push(r * K * (1 - 0.1 * j2)); }
          B.add(piece(sweep(pts, rad, 5), { ...SK, bone, color: 0xfdeee6, out: false, ...o }));
        });
      } else {
        const mass = surface((u, v) => { const a = 0.2 + v * 0.7, cu = Math.cos(u), su = Math.sin(u); return at(0.011 * cu * (1 - 0.3 * v) - 0.03 * Math.sin(a) * v, -0.094 - 0.075 * v * Math.cos(a * 0.6), 0.036 * su * (1 - 0.25 * v)); }, ringU(6), span(2, 0, 1), { wrap: true });
        B.add(piece(mass, { ...SK, bone, out: at(0, -0.13, 0), ...o }));
      }
      // the thumb: from the heel of the hand, forward and down
      B.add(piece(sweep([at(-0.002, -0.022, -0.02), at(-0.008, -0.045, -0.036), at(-0.014, -0.072, -0.046), at(-0.02, -0.094, -0.05)], [0.013 * K, 0.0125 * K, 0.0105 * K, 0.009 * K], near ? 6 : 4), { ...SK, bone, color: 0xfdeee6, out: false, ...o }));
    }
    return B;
  };
  /** The bare legs from t0 down (0 the hip, 0.5 the knee, 1 the ankle). */
  B.skinLegs = (t0 = -0.08, t1 = 1.0) => {
    const Lr = S.thigh + S.shin;
    for (const s of [-1, 1]) {
      const ys = warp(seg(18, 6), S.hipY - t1 * Lr, S.hipY - t0 * Lr, (y) => 1 + 1.4 * Math.exp(-(((y - S.kneeY) / (0.07 * k)) ** 2)));
      B.add(piece(tube(sec.leg(s), 0, 0, seg(12, 6), 0, { ys, shade: (u, y) => 1 - 0.05 * G(y - S.kneeY + 0.01 * k, 0, 0.035 * k, 1) * sm(0.3, 1, Math.cos(u)) + 0.02 * Math.cos(u * 2) }), { ...SK, bone: bind.leg(s), out: [s * S.hip, 0] }));
    }
    return B;
  };
  // A foot, or a shoe over it: a loft along z from the heel to the toes. grow: how much bigger than the bare foot.
  const footLoft = (s, grow = 0, { toe = 1, tone = TONE.skin, color = null, lift = 0, opt = 0 } = {}) => {
    const R = [[-0.202 * toe, 0.014, 0.014, 0.005], [-0.19 * toe, 0.036, 0.022, 0.002], [-0.16, 0.046, 0.03, 0.0], [-0.115, 0.048, 0.043, 0.0], [-0.06, 0.043, 0.07, 0.0], [0.0, 0.037, 0.098, 0.0], [0.05, 0.03, 0.072, 0.0], [0.062, 0.016, 0.04, 0.012]];
    const g = surface((u, z) => {
      const hw = table(R, z, 1) + grow, top = table(R, z, 2) + grow * 1.2, bot = table(R, z, 3), mid = (top + bot) / 2, half = (top - bot) / 2, sn = Math.sin(u), cs = Math.cos(u);
      // the inner side straighter, the outer rounder; the sole flat
      return [s * S.hip + (hw * spow(sn, 0.85) + 0.004 * s * sm(-0.05, -0.18, z)) * k, lift + (mid + half * spow(cs, cs < 0 ? 0.35 : 0.9)) * k, (z + 0.004) * k, 1 - 0.45 * sm(-0.55, -0.9, cs)];
    }, ringU(seg(12, 6)), [0.062, 0.05, 0.0, -0.06, -0.115, -0.16, -0.19 * toe, -0.202 * toe], { wrap: true });
    return piece(g, { bone: s < 0 ? BONE.footL : BONE.footR, tone, color, opt, out: [s * S.hip, 0.04, -0.07] });
  };
  B.footLoft = footLoft;
  /** Bare feet. */
  B.skinFeet = () => { for (const s of [-1, 1]) B.add(footLoft(s, 0, { color: 0xfbece4 })); return B; };

  wardrobe(B);
  return B;
}

// ── The wardrobe ────────────────────────────────────────────────────────────────────────────────
// Cloth hangs in soft folds: ripples round and along, a whole number of times round a closed tube.
const folds = (amp, n, ky = 0, ph = 0) => (u, y) => amp * (Math.sin(u * n + y * ky + ph) * 0.62 + Math.sin(u * Math.round(n * 2.3) - y * ky * 1.6 + ph * 2.1) * 0.38);

function wardrobe(B) {
  const { S, k, sec, bind, seg, woman, near } = B;
  const armLen = S.upper + S.fore, legLen = S.thigh + S.shin;
  const tn = (o) => ({ tone: o.tone ?? TONE.cloth, color: o.color ?? null, opt: o.opt ?? 0 });

  /**
   * Cloth over the trunk from `top` down to `hem` (metres on the 1.72 m man): `off` proud of the body;
   * below the hips it hangs as a skirt, `flare` wider at the hem (and `back` deeper behind), in `pleats`
   * folds. open: [a0, a1] leaves the front open between those angles (a coat). waist: drawn in there.
   */
  B.robe = (o = {}) => {
    const { top = 1.44, hem = 0.55, off = 0.012, flare = 0.06, back = 0, pleats = 9, fold = 0.006, open = null, waist = 0, bone = null, neck = 0, bustOff = 0, hang = 0.92, yoke = 0.03 } = o;
    const hipLine = hang * k;
    const sect = (y) => {
      const yy = Math.max(y, hipLine), s = { ...sec.torso(yy) };
      if (y < hipLine) {
        const t = (hipLine - y) / Math.max(0.01, hipLine - hem * k), e = t ** 0.8, clear = sm(0, 0.25, t);
        // clear of the thighs within, then wider to the hem
        s.w = Math.max(s.w, mix(s.w, 0.186 * k, clear)) + flare * k * e; s.f = Math.max(s.f, mix(s.f, 0.118 * k, clear)) + flare * k * e * 0.75; s.b = Math.max(s.b, mix(s.b, 0.126 * k, clear)) + (flare + back) * k * e * 0.9; s.e = mix(0.82, 1, sm(0, 0.4, t));
      }
      if (waist) { const g2 = waist * k * G(y / k - S.waist[1] / k, 0, 0.07, 1); s.w -= g2; s.f -= g2 * 0.6; s.b -= g2 * 0.6; }
      // closing in to the neck
      if (neck && y > 1.4 * k) { const c = sm(1.4 * k, top * k, y) * neck * k; s.w -= c * 0.2; }
      // over the points of the shoulders, so a sleeve grows out of the body's cloth
      if (yoke) s.w += yoke * k * sm(S.shoulderY - 0.075 * k, S.shoulderY - 0.01 * k, y) * sm(S.shoulderY + 0.06 * k, S.shoulderY + 0.02 * k, y);
      return s;
    };
    const rip = folds(1, pleats, 2.5, o.ph ?? 0.7);
    const offs = (u, y) => {
      const lower = sm(hipLine + 0.02 * k, hem * k, y), upper = sm(1.36 * k, 1.1 * k, y) * (1 - lower);
      return (off + bustOff * G(y / k, 0, 99, 1)) * k + fold * k * rip(u, y) * (0.25 * upper + 1.6 * lower + 0.12);
    };
    const shade = (u, y) => { const lower = sm(hipLine + 0.02 * k, hem * k, y); return 1 + 0.3 * rip(u, y) * (0.25 + 0.75 * lower) - 0.1 * sm(hem * k + 0.03 * k, hem * k, y) - 0.06 * G(y - S.waist[1], 0, 0.04 * k, 1); };
    const ys = warp(seg(26, 9), hem * k, top * k, (y) => 1 + 1.2 * Math.exp(-(((y - S.waist[1]) / (0.12 * k)) ** 2)));
    let g;
    if (o.openAt) {
      // open in front by half an angle that changes with height (a coat cut away, a V at the breast)
      const us = span(seg(24, 10), 0, 1);
      g = surface((t, y) => {
        const h = Math.max(0.002, o.openAt(y / k)), u = h + t * (TAU - 2 * h), s = sect(y), o2 = offs(u, y), e = s.e ?? 1, sn = Math.sin(u), cs = Math.cos(u);
        return [(s.x ?? 0) + (s.w + o2) * spow(sn, e), y, (s.z ?? 0) - ((cs > 0 ? s.f : s.b) + o2) * spow(cs, e), shade(u, y) * (1 - 0.12 * sm(0.94, 1, Math.abs(2 * t - 1)))];
      }, us, ys);
    } else g = tube(sect, 0, 0, seg(open ? 22 : 26, 10), 0, { ys, off: offs, shade, ...(open ? { u0: open[1], u1: open[0] + TAU } : {}) });
    const hung = (o.full ?? (flare >= 0.06 && hem < 0.7)) ? bind.fullSkirt : bind.skirt; // a full or long garment hangs; a close one goes with the legs
    return B.add(piece(g, { ...tn(o), bone: bone ?? ((x, y) => (y > S.waist[1] - 0.1 * k ? bind.trunk(x, y) : hung(x, y))), out: [0, 0] }));
  };
  /** A skirt from the waist (or `top`) to `hem`: full, in pleats, over whatever is under it. */
  B.skirt = (o = {}) => B.robe({ top: 1.06, hem: 0.08, off: 0.016, flare: 0.13, back: 0.02, pleats: 12, fold: 0.011, ...o, fold: (o.fold ?? 0.011) * 1.5 });
  /** Sleeves from the shoulder to `to` (0.3 a short sleeve, 0.54 the elbow, 1 the wrist): `off` proud, `wide` wider at the end, a `cuff` turned back. */
  B.sleeves = (o = {}) => {
    const { to = 1, off = 0.011, wide = 0, cuff = 0, fold = 0.004, from = -0.046, puff = 0 } = o;
    for (const s of [-1, 1]) {
      const y1 = S.shoulderY - from * armLen, y0 = S.shoulderY - to * armLen, rip = folds(1, 4, 60, s);
      const offs = (u, y) => { const t = (S.shoulderY - y) / armLen; return (off * (0.45 + 0.55 * sm(-0.03, 0.12, t)) * Math.min(1, (t - from) / 0.012) + wide * sm(0.2, to, t) + puff * G(t - 0.1, 0, 0.12, 1)) * k + fold * k * rip(u, y) * sm(-0.02, 0.1, t) * (0.5 + 1.5 * G(y - S.elbowY, 0, 0.07 * k, 1)); };
      const ys = warp(seg(18, 6), y0, y1, (y) => 1 + 1.5 * Math.exp(-(((y - S.elbowY) / (0.06 * k)) ** 2)) + 5 * sm(S.shoulderY - 0.012 * k, S.shoulderY + 0.022 * k, y));
      B.add(piece(tube(sec.arm(s), 0, 0, seg(12, 6), 0, { ys, off: offs, shade: (u, y) => 1 + 0.16 * rip(u, y) * (0.4 + G(y - S.elbowY, 0, 0.07 * k, 1)) - 0.12 * sm(y0 + 0.02 * k, y0, y) }), { ...tn(o), bone: bind.arm(s), out: [s * S.shoulder, 0] }));
      if (cuff) B.add(piece(tube(sec.arm(s), y0 - 0.004 * k, y0 + cuff * k, seg(12, 6), 2, { off: () => (off + wide + 0.012) * k }), { ...tn({ ...o, tone: o.cuffTone ?? o.tone, color: o.cuffColor ?? o.color }), bone: bind.arm(s), out: [s * S.shoulder, 0] }));
    }
    return B;
  };
  /** Legs' cloth from `from` down to `to` (0 the hip, 0.5 the knee, 1 the ankle): breeches, trousers, hose, stockings. */
  B.legs = (o = {}) => {
    const { from = -0.1, to = 1, off = 0.01, wide = 0, fold = 0.004, band = 0 } = o;
    for (const s of [-1, 1]) {
      const y1 = S.hipY - from * legLen, y0 = S.hipY - to * legLen, rip = folds(1, 5, 40, s * 2);
      const offs = (u, y) => { const t = (S.hipY - y) / legLen; return (off + wide * sm(0.3, to, t)) * k + fold * k * rip(u, y) * (0.6 + 1.6 * G(y - S.kneeY, 0, 0.09 * k, 1)); };
      const ys = warp(seg(16, 5), y0, y1, (y) => 1 + 1.4 * Math.exp(-(((y - S.kneeY) / (0.07 * k)) ** 2)));
      B.add(piece(tube(sec.leg(s), 0, 0, seg(12, 6), 0, { ys, off: offs, shade: (u, y) => 1 + 0.15 * rip(u, y) * (0.4 + G(y - S.kneeY, 0, 0.09 * k, 1)) - 0.1 * sm(y0 + 0.02 * k, y0, y) }), { ...tn(o), bone: bind.leg(s), out: [s * S.hip, 0] }));
      if (band) B.add(piece(tube(sec.leg(s), y0 - 0.003 * k, y0 + band * k, seg(12, 6), 1, { off: () => (off + wide + 0.006) * k }), { ...tn({ ...o, tone: o.bandTone ?? o.tone, color: o.bandColor ?? o.color }), bone: bind.leg(s), out: [s * S.hip, 0] }));
    }
    // the seat and the fork, joining the legs to the waist
    if (from <= 0 && !o.noSeat) B.add(piece(tube(sec.torso, 0.8 * k, (o.rise ?? 1.06) * k, seg(20, 8), seg(6, 3), { off: () => off * k }), { ...tn(o), bone: bind.trunk }));
    return B;
  };
  /** A band round the trunk at height y (a belt, a sash, a waistband): `h` high, `off` proud. */
  B.band = (o = {}) => {
    const { y = 1.04, h = 0.035, off = 0.02, sect = sec.torso, bone = bind.trunk } = o;
    return B.add(piece(tube(sect, (y - h / 2) * k, (y + h / 2) * k, seg(22, 10), 2, { off: (u, yy) => off * k - 0.004 * k * ((2 * (yy / k - y)) / h) ** 2 }), { ...tn({ tone: TONE.own, ...o }), bone, out: [0, 0] }));
  };
  /** A front panel hanging before the body from y1 down to y0, `half` wide in angle: an apron, a kilt's flap, a bib. */
  B.panel = (o = {}) => {
    const { y1 = 1.04, y0 = 0.45, half = 0.75, off = 0.03, flare = 0.03, fold = 0.004, under = null, hang = 0.92, pleats = 5 } = o;
    const hipLine = hang * k;
    const sect = (y) => { const s = { ...sec.torso(Math.max(y, hipLine)) }; if (y < hipLine) { const t0 = (hipLine - y) / Math.max(0.01, hipLine - y0 * k), t = t0 ** 0.8, clear = sm(0, 0.25, t0); s.w = Math.max(s.w, mix(s.w, 0.186 * k, clear)) + (under?.flare ?? flare) * k * t; s.f = Math.max(s.f, mix(s.f, 0.118 * k, clear)) + (under?.flare ?? flare) * k * t * 0.75; } return s; };
    const rip = folds(1, pleats, 3, 1.9);
    const g = tube(sect, y0 * k, y1 * k, seg(10, 4), seg(12, 4), { u0: -half, u1: half, off: (u, y) => off * k + fold * k * rip(u, y) * sm(y1 * k, y0 * k, y) * 1.5, shade: (u, y) => 1 + 0.1 * rip(u, y) - 0.08 * sm(y0 * k + 0.03 * k, y0 * k, y) - 0.1 * sm(half * 0.86, half, Math.abs(u)) });
    const hangs = (o.full ?? flare >= 0.06) ? bind.fullSkirt : bind.skirt;
    return B.add(piece(g, { ...tn({ tone: TONE.own, ...o }), bone: (x, y) => (y > S.waist[1] - 0.1 * k ? bind.trunk(x, y) : hangs(x, y)), out: [0, 0] }));
  };
  /** Cloth round the shoulders from `top` down to `hem`, covering angles a0..a1 round the body (0 the front): a cloak, a shawl, a cape, a kerchief. */
  B.cape = (o = {}) => {
    const { top = 1.47, hem = 1.0, off = 0.03, a0 = 0.5, a1 = TAU - 0.5, flare = 0.03, fold = 0.008, pleats = 7, reach = 0.05, dip = 0, edge = 0 } = o;
    const full = a1 - a0 >= TAU - 1e-3;
    const sect = (y) => {
      const s = { ...sec.torso(y) }, t = sm(top * k, hem * k, y);
      // over the shoulders' points and the upper arms
      const sh = G(y - (S.shoulderY - 0.03 * k), 0, 0.09 * k, 1);
      s.w += reach * k * sh + flare * k * t; s.f += flare * k * t * 0.5; s.b += flare * k * t;
      if (y > 1.4 * k) { const c = sm(1.4 * k, 1.5 * k, y); s.w = mix(s.w, 0.07 * k, c * 0.6); }
      return s;
    };
    const rip = folds(1, pleats, 2, 0.4);
    // the hem: lower behind by `dip`, drawn up toward the front edges by `edge`
    const hemAt = (u) => { const mid = (a0 + a1) / 2, t = Math.abs(u - mid) / ((a1 - a0) / 2); return hem - dip * Math.cos(u - PI) * 0.5 - dip * 0.5 + edge * sm(0.55, 1, t) ** 1.5; };
    const us = full ? ringU(seg(22, 9)) : span(seg(22, 9), a0, a1), vs = span(seg(12, 4), 0, 1);
    const g = surface((u, v) => {
      const y = mix(top, hemAt(u), v) * k, s = sect(y), t = sm(top * k, hem * k, y), o2 = off * k + fold * k * rip(u, y) * t * 1.4, e = s.e ?? 1, sn = Math.sin(u), cs = Math.cos(u);
      return [(s.x ?? 0) + (s.w + o2) * spow(sn, e), y, (s.z ?? 0) - ((cs > 0 ? s.f : s.b) + o2) * spow(cs, e), 1 + 0.16 * rip(u, y) * t - 0.08 * sm(0.85, 1, v)];
    }, us, vs, { wrap: full });
    return B.add(piece(g, { ...tn(o), bone: bind.drape, out: [0, 0] }));
  };
  /** A cloth wound round the neck: a neckerchief, a cravat, a stock, bands. */
  B.neckcloth = (o = {}) => {
    const { y = 1.455, h = 0.05, off = 0.012, knot = 0, fall = 0 } = o;
    B.add(piece(tube((yy) => { const a = sec.neck(yy), b = sec.torso(yy), t = sm(1.47 * k, 1.42 * k, yy); return { w: mix(a.w, b.w * 0.75, t), f: mix(a.f, b.f * 0.9, t), b: mix(a.b, b.b * 0.9, t), e: 1, x: 0, z: mix(a.z, b.z, t) }; }, (y - h / 2) * k, (y + h / 2) * k, seg(18, 8), 3, { off: (u) => off * k + knot * k * G(u, 0, 0.35, 1) }), { ...tn({ tone: TONE.own, ...o }), bone: bind.trunk, out: [0, 0] }));
    if (fall) { const t = sec.torso((y - 0.03) * k); B.add(piece(new THREE.BoxGeometry(0.07 * k, fall * k, 0.012 * k).translate(0, (y - 0.02 - fall / 2) * k, t.z - t.f - (off + 0.012) * k), { ...tn({ tone: TONE.own, ...o }), bone: BONE.chest, out: false })); }
    return B;
  };
  /** Shoes over the feet: 'shoe' (a low leather shoe), 'boot' (to above the ankle), 'sandal' (a sole and straps on the bare foot), 'hide' (a soft hide shoe drawn up round the ankle). */
  B.shoes = (kind = 'shoe', o = {}) => {
    const color = o.color ?? 0x2a1e16, own = { tone: o.tone ?? TONE.own, color, opt: o.opt ?? 0 };
    for (const s of [-1, 1]) {
      const fb = s < 0 ? BONE.footL : BONE.footR;
      if (kind === 'sandal') {
        B.add(B.footLoft(s, 0, { color: 0xfbece4 }));
        B.add(piece(new THREE.BoxGeometry(0.094 * k, 0.012 * k, 0.262 * k).translate(s * S.hip, 0.004 * k, -0.068 * k), { ...own, bone: fb, out: false }));
        for (const z of [-0.12, -0.02]) B.add(piece(new THREE.TorusGeometry(0.045 * k, 0.005 * k, 4, 8, PI).scale(1, z < -0.1 ? 0.75 : 1.5, 1).translate(s * S.hip, 0.012 * k, z * k), { ...own, bone: fb, out: false }));
        continue;
      }
      const grow = kind === 'boot' ? 0.008 : kind === 'hide' ? 0.006 : 0.005;
      B.add(B.footLoft(s, grow, { tone: own.tone, color, toe: kind === 'boot' ? 1.04 : 1.0, lift: (kind === 'hide' ? 0.004 : 0.012) * k, opt: own.opt }));
      // a heel under a made shoe
      if (kind !== 'hide') B.add(piece(new THREE.BoxGeometry(0.07 * k, 0.016 * k, 0.062 * k).translate(s * S.hip, 0.008 * k, 0.03 * k), { tone: TONE.own, color: o.sole ?? 0x18120e, bone: fb, out: false, opt: own.opt }));
      // the quarters round the ankle, or the boot's leg
      const topY = kind === 'boot' ? (o.top ?? 0.2) : kind === 'hide' ? 0.13 : 0.1;
      B.add(piece(tube(sec.leg(s), 0.07 * k, topY * k, seg(10, 6), seg(3, 2), { off: () => (kind === 'boot' ? 0.012 : 0.008) * k }), { ...own, bone: bind.leg(s), out: [s * S.hip, 0] }));
      if (o.buckle && near) B.add(piece(new THREE.BoxGeometry(0.04 * k, 0.006 * k, 0.03 * k).rotateX(0.5).translate(s * S.hip, 0.092 * k, -0.07 * k), { tone: TONE.own, color: o.buckle, bone: fb, out: false }));
    }
    return B;
  };

  // ── hair, beards and what is worn on the head ──
  const H = B.head, hsk = H.hs;
  const HP = (x, y, z) => H.place([x, y, z]);
  /**
   * Hair as a shell over the scalp. o: {line: 'full' | 'high' | 'low', top, side, back (thickness, m),
   * bald (0..1: the crown bare), rough}; then what falls from it: fall {to (head y, may be below the
   * chin: -0.12 the shoulders), from (the angle it starts behind, rad), thick, curl}, bun, tail, plait.
   */
  B.hair = (o = {}) => {
    const { line = 'full', top = 0.012, side = 0.006, back = 0.008, bald = 0, rough = 0.004, opt = 0, tone = TONE.hair, color = null } = o;
    const HL = HAIRLINES[line];
    const mask = (u, X, Y, y) => {
      const au = Math.abs(u), hl = table(HL, au, 1) + 0.005 * (vnoise(u * 9, 3) - 0.5);
      let m = sm(hl - 0.004, hl + 0.012, Y);
      if (bald) m *= 1 - bald * sm(0.215, 0.25, y) * sm(2.7, 1.6, au) - bald * sm(0.25, 0.275, y);
      return m;
    };
    const thick = (u, y) => {
      const au = Math.abs(u), t = sm(0.17, 0.27, y), bk = sm(1.3, 2.4, au);
      return side + (top - side) * t * (1 - 0.3 * bk) + (back - side) * bk * (1 - t) + rough * (vnoise(u * 8 + 1.3, y * 55) - 0.3) + rough * 0.5 * vnoise(u * 23, y * 150);
    };
    const shade = (u, y) => 0.82 + 0.3 * vnoise(u * 30 + 3, y * 40) * 0.6 + 0.12 * Math.sin(u * 40 + y * 30);
    B.add(H.shell(mask, thick, { tone, opt, color, shade }));
    if (o.fall) B.hairFall({ opt, tone, color, ...o.fall });
    if (o.bun) { const b = o.bun === true ? {} : o.bun; B.add(piece(new THREE.SphereGeometry((b.r ?? 0.042) * hsk, seg(10, 6), seg(8, 5)).scale(1, 0.85, 0.9).translate(...HP(0, b.y ?? 0.225, b.z ?? 0.105)), { bone: BONE.head, tone, opt, color, ao: 0.3 })); }
    if (o.tail) {
      // a queue tied at the nape, hanging between the shoulders
      const t = o.tail === true ? {} : o.tail, L = t.len ?? 0.16, p0 = HP(0, 0.085, 0.092);
      B.add(piece(sweep([p0, [0, p0[1] - 0.04 * k, p0[2] + 0.02 * k], [0, p0[1] - L * 0.6 * k, p0[2] + 0.015 * k], [0, p0[1] - L * k, p0[2] + 0.02 * k]], [0.02 * k, 0.019 * k, 0.016 * k, 0.008 * k], 6), { bone: (x, y) => ({ [BONE.head]: sm(p0[1] - 0.08 * k, p0[1], y), [BONE.chest]: 1 - sm(p0[1] - 0.08 * k, p0[1], y) }), tone, opt, color, out: false }));
      if (t.bow) B.add(piece(new THREE.BoxGeometry(0.07 * k, 0.022 * k, 0.012 * k).translate(0, p0[1] - 0.035 * k, p0[2] + 0.028 * k), { bone: BONE.head, tone: TONE.own, color: t.bow, opt, out: false }));
    }
    if (o.plait) {
      const L = o.plait.len ?? 0.4, p0 = HP(0, 0.1, 0.098), n = 7, pts = [], rad = [];
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0.012 * k * Math.sin(t * 9), p0[1] - t * L * k, p0[2] + (0.03 * Math.sin(Math.min(1, t * 2.2) * PI * 0.5) + 0.006 * Math.cos(t * 9)) * k]); rad.push((0.024 - 0.012 * t) * k * (1 + 0.15 * Math.sin(t * 28))); }
      B.add(piece(sweep(pts, rad, 6), { bone: (x, y) => ({ [BONE.head]: sm(p0[1] - 0.1 * k, p0[1], y), [BONE.chest]: 1 - sm(p0[1] - 0.1 * k, p0[1], y) }), tone, opt, color, out: false }));
    }
    return B;
  };
  /** Hair (or a wig, or a veil) hanging round the back and sides of the head from ear height down. */
  B.hairFall = (o = {}) => {
    const { to = -0.06, from = 1.15, thick = 0.014, curl = 0, opt = 0, tone = TONE.hair, color = null, y1 = 0.2, wave = 0.004, flare = 0.0, strands = 26 } = o;
    const us = span(seg(28, 10), from, TAU - from), vs = span(seg(10, 3), 0, 1);
    const jawY = 0.07;
    const g = surface((u, v) => {
      const y = mix(y1, to, v), yy = Math.max(y, jawY), r = H.radii(yy), sn = Math.sin(u), cs = Math.cos(u), below = sm(jawY, to, y);
      // down the head's side, then hanging clear of the neck, out a little over the shoulders
      const grow = thick * (0.4 + 0.6 * sm(0, 0.25, v)) + flare * below + curl * 0.012 * Math.sin(v * 9 + u * 3) + wave * Math.sin(u * 7 + v * 5);
      const x = (r[0] * (1 - 0.1 * below) + grow) * spow(sn, r[3]), z = -((cs > 0 ? r[1] : r[2] * (1 - 0.16 * below)) + grow) * spow(cs, r[3]) + 0.004;
      return [...H.place([x, y, z]), 0.8 + 0.2 * Math.sin(u * strands) * 0.5 + 0.12 * vnoise(u * 20, v * 6) - 0.1 * v];
    }, us, vs);
    const c = H.place([0, 0.06, 0]);
    return B.add(piece(g, { bone: (x, y) => { const h = sm(c[1] - 0.09 * k, c[1] + 0.01 * k, y); return { [BONE.head]: h, [BONE.chest]: 1 - h }; }, tone, opt, color, ao: 0.3, out: [0, 0.01] }));
  };
  /** A beard: 'full', 'short', 'chin' (a tuft), 'moustache', 'whiskers' (down the cheeks). */
  B.beard = (kind = 'short', o = {}) => {
    const { opt = 0, tone = TONE.hair, color = null } = o, T = kind === 'full' ? 1.9 : 1;
    const mask = (u, X, Y, y) => {
      const au = Math.abs(u);
      const lips = Math.hypot(X / 0.0235, (Y + 0.0758) / 0.0086), mouth = sm(0.85, 1.12, lips);
      if (kind === 'moustache') return G(X, Y + 0.0615, 0.03, 0.0062) * 1.6 * mouth;
      if (kind === 'whiskers') return sm(0.86, 1.02, au) * sm(1.42, 1.3, au) * sm(-0.082, -0.062, Y) * sm(0.04, 0.01, Y) * 1.2;
      if (kind === 'chin') return (G(X, Y + 0.1, 0.022, 0.022) * 1.5 + G(X, Y + 0.0615, 0.028, 0.006) * 1.4) * mouth;
      const bl = table(BEARDLINE, au, 1) + 0.003 * (vnoise(u * 11, 7) - 0.5);
      return au < 1.6 ? sm(bl + 0.008, bl - 0.007, Y) * mouth * sm(0.032, 0.045, y) : 0;
    };
    const thick = (u, y) => { const Y = y - EYE_Y, au = Math.abs(u); return (kind === 'whiskers' ? 0.0035 : 0.0045 + 0.006 * sm(-0.085, -0.125, Y) * (1 - sm(0.5, 1.3, au))) * T + 0.002 * vnoise(u * 14, y * 80) + 0.0015 * vnoise(u * 40, y * 240); };
    return B.add(H.shell(mask, thick, { tone, opt, color, shade: (u, y) => 0.8 + 0.3 * vnoise(u * 40, y * 200) }));
  };
  /** A close cap or cloth over the scalp: line 'band' (clear of the ears) or 'hood' (over them and the nape), `thick` proud. */
  B.cap = (o = {}) => {
    const { line = 'band', thick = 0.007, puff = 0, opt = 0, tone = TONE.own, color = 0xe8e2d4 } = o;
    const HL = HAIRLINES[line];
    return B.add(H.shell((u, X, Y) => { const hl = table(HL, Math.abs(u), 1) + (o.drop ?? 0); return sm(hl - 0.004, hl + 0.01, Y); }, (u, y) => thick + puff * sm(0.15, 0.26, y) * (0.7 + 0.3 * Math.cos(u * 9) * sm(0.296, 0.27, y)) + (o.backPuff ?? 0) * sm(1.4, 2.6, Math.abs(u)) * sm(0.1, 0.2, y), { tone, opt, color, shade: (u, y) => 0.92 + 0.08 * Math.sin(u * 14 + y * 60), lift: 0.004 }));
  };
  /** A turned hat set on the head: profile points [radius, height] (metres) from the brim's edge to the crown's top, at head height y (0.2 sits it on the brow line), tilted back by `tilt`. */
  B.hatLathe = (pts, o = {}) => {
    const { y = 0.215, z = 0.0105, tilt = 0.06, oval = 1.26, opt = 0, tone = TONE.cloth3, color = null, segs = 18, wave = null, tiltZ = 0 } = o;
    let g = lathe(pts.map(([r, h]) => [r * hsk, h * hsk]), seg(segs, 8));
    // a head is longer than it is wide: the crown is drawn out front to back, a wide brim hardly at all
    { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)) / hsk; p.setZ(i, p.getZ(i) * (1 + (oval - 1) * Math.min(1, 0.09 / Math.max(0.02, r)))); } g.computeVertexNormals(); }
    if (wave) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), zz = p.getZ(i), d = wave(Math.atan2(x, -zz), Math.hypot(x, zz) / hsk, yy / hsk); p.setXYZ(i, x + (d[0] ?? 0) * hsk, yy + (d[1] ?? 0) * hsk, zz + (d[2] ?? 0) * hsk); } g.computeVertexNormals(); }
    g.rotateX(tilt); if (tiltZ) g.rotateZ(tiltZ);
    g.translate(...HP(0, y, z));
    return B.add(piece(g, { bone: BONE.head, tone, opt, color, ao: 0.3, out: false }));
  };
  B.headPoint = HP;
  B.TONE = TONE; B.BONE = BONE; B.THREE = THREE;
  B.lathe = lathe; B.sweep = sweep; B.surface = surface; B.tube = tube; B.piece = piece; B.span = span; B.ringU = ringU;
  /** A thing carried, built at the origin (its grip there) and bound to a prop bone: an item's geometry. */
  B.held = (g, o = {}) => B.add(piece(g, { bone: o.left ? BONE.propL : BONE.prop, tone: TONE.own, out: false, ...o }));
}
