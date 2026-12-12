// The inventor, built to the art interface: inventor({ apron }) returns
// { object3D, setPose(action, t, stride), dispose() }.
//
// THE DESIGN (our own): a working inventor of the nineteenth-century kind, a man of about forty,
// 1.78 m, built to human proportions and dressed for the bench, not for show:
// - Head: a sculpted face (brow, eye sockets with lids round real eyeballs, a straight nose with
//   nostril wings, cheekbones, lips, a chin) under short dark-brown hair, longer on top, with a
//   close-trimmed beard and moustache greying a little at the chin, and ears.
// - An unbleached linen shirt, collarless, the sleeves rolled to below the elbow to show the
//   forearms; a charcoal-brown wool waistcoat with a darker satin back and its little buckle strap.
// - A heavy tan leather bib apron from the chest to the knee, on a neck strap, tied at the back in
//   a bow, with a pocket holding a pencil and a steel rule. (inventor({ apron }) recolours it.)
// - A dark leather tool belt slung low on the hips: a brass buckle, a pouch of screwdrivers and a
//   file on the right, a claw hammer through a loop on the left, pliers in a pouch at the back.
// - Brown-grey wool trousers over laced leather ankle boots with a welted sole and a heel.
//
// HOW IT IS MADE (after Boarding Party's clone.js)
// - Every surface is a smooth grid laid over a parametric surface: stacked super-elliptic cross
//   sections for the body and limbs, the head as cross sections from the chin to the crown with
//   the face's features pushed out of it; hair and beard are shells over the same grid, thick
//   where the hair grows and meeting the skin at the hairline. The grids are densest at the face.
// - Five materials are shared by every inventor (skin, hair, eyes, cloth, leather, metal) plus the
//   apron's own. Cloth, leather, skin and hair carry canvas-made normal and roughness maps (weave
//   and creases, pebbled leather grain, pores, strands), made once in the browser; in node there is
//   no canvas and they are skipped. Vertex colours tell the paints apart and shade the hollows.
// - A small rig of groups; every piece on one bone in one material is merged into one geometry,
//   built once and shared. The arms are solved for their hands' targets every pose, so the hands
//   go where the work is. Each hand has three baked shapes (relaxed, open, gripping), one shown.
// - Pi mode (render/pi.js; inventor({ merge: true })): the bodies' pieces, one a bone and a material
//   (some thirty draws), are merged into one skinned mesh a material bound to the same bones (seven
//   draws, the hands apart), and the physical materials are plain standard ones (no sheen, no clear coat).
// - setPose(action, t, stride): t is seconds since the action began. idle, walk, run, turn,
//   crank, hammer and cheer loop; reach, hold, place and pour ease in and hold. stride turns the
//   legs toward the way the body moves (walking sideways steps sideways).
// - The inventor stands at (0, 0, 0) facing -z, his right hand at +x, a metre a unit.
//   userData.points: handR, handL (the palms; the game parents held things to handR) and head.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isPi, pi } from '../render/pi.js';

export const INVENTOR_ACTIONS = Object.freeze(['idle', 'walk', 'run', 'reach', 'hold', 'place', 'turn', 'pour', 'crank', 'hammer', 'cheer']);
export const APRON = '#8a5a34';

const PI = Math.PI, TAU = PI * 2;
const sm = (a, b, x) => { let u = (x - a) / (b - a); u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const spow = (x, e) => (x < 0 ? -1 : 1) * Math.abs(x) ** e;
const G = (dx, dy, sx, sy) => Math.exp(-((dx / sx) ** 2) - ((dy / sy) ** 2));
const V3 = THREE.Vector3;
const TILE = 0.25; // metres of surface one repeat of the detail maps covers

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
// Piecewise-linear lookup in rows sorted by their first number.
function table(rows, v, k) {
  if (v <= rows[0][0]) return rows[0][k];
  for (let i = 1; i < rows.length; i++) if (v <= rows[i][0]) { const a = rows[i - 1], b = rows[i]; return a[k] + ((b[k] - a[k]) * (v - a[0])) / (b[0] - a[0] || 1); }
  return rows[rows.length - 1][k];
}
// n + 1 values from lo to hi, packed closer where density(x) is high.
function warp(n, lo, hi, density) {
  const S = 400, cum = [0];
  for (let i = 1; i <= S; i++) cum.push(cum[i - 1] + density(lo + ((hi - lo) * (i - 0.5)) / S));
  const out = [];
  for (let k = 0; k <= n; k++) {
    const target = (cum[S] * k) / n;
    let i = 1; while (i < S && cum[i] < target) i++;
    const f = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    out.push(lo + ((hi - lo) * (i - 1 + f)) / S);
  }
  return out;
}
const even = (n, lo, hi) => Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);

// ---------------------------------------------------------------- surfaces
// A grid over fn(u, v, out) at the given u and v values: positions, normals from the surface
// itself (so seams stay smooth), and UVs in metres along the grid. Outward is cross(dS/dv, dS/du).
function sample(fn, us, vs) {
  const W = us.length, H = vs.length, P = [], N = [], a = new V3(), b = new V3(), du = new V3(), dv = new V3(), e = 1e-4;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = us[i], v = vs[j];
    const p = fn(u, v, new V3());
    fn(u + e, v, a); fn(u - e, v, b); du.subVectors(a, b);
    fn(u, v + e, a); fn(u, v - e, b); dv.subVectors(a, b);
    const n = new V3().crossVectors(dv, du);
    if (n.lengthSq() < 1e-22) {
      // a pole: look a little way off it
      const v2 = v + (j === 0 ? 3e-3 : -3e-3);
      fn(u + e, v2, a); fn(u - e, v2, b); du.subVectors(a, b);
      fn(u, v2 + e, a); fn(u, v2 - e, b); dv.subVectors(a, b);
      n.crossVectors(dv, du);
    }
    P.push(p); N.push(n.normalize());
  }
  return { P, N, W, H };
}
// Geometry from a sampled grid; keep(i, j) chooses which quads to make (all by default).
function gridGeo(S, { offset = null, keep = null, flip = false } = {}) {
  const { P, N, W, H } = S, n = W * H;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const q = new V3();
  for (let k = 0; k < n; k++) {
    q.copy(P[k]);
    if (offset) q.addScaledVector(N[k], offset(k));
    pos[k * 3] = q.x; pos[k * 3 + 1] = q.y; pos[k * 3 + 2] = q.z;
    nor[k * 3] = N[k].x * (flip ? -1 : 1); nor[k * 3 + 1] = N[k].y * (flip ? -1 : 1); nor[k * 3 + 2] = N[k].z * (flip ? -1 : 1);
  }
  // UVs: distance along each row from its middle, and along each column from its middle.
  const mi = W >> 1, mj = H >> 1;
  for (let j = 0; j < H; j++) {
    for (let i = mi + 1; i < W; i++) uv[(j * W + i) * 2] = uv[(j * W + i - 1) * 2] + P[j * W + i].distanceTo(P[j * W + i - 1]) / TILE;
    for (let i = mi - 1; i >= 0; i--) uv[(j * W + i) * 2] = uv[(j * W + i + 1) * 2] - P[j * W + i].distanceTo(P[j * W + i + 1]) / TILE;
  }
  for (let i = 0; i < W; i++) {
    for (let j = mj + 1; j < H; j++) uv[(j * W + i) * 2 + 1] = uv[((j - 1) * W + i) * 2 + 1] + P[j * W + i].distanceTo(P[(j - 1) * W + i]) / TILE;
    for (let j = mj - 1; j >= 0; j--) uv[(j * W + i) * 2 + 1] = uv[((j + 1) * W + i) * 2 + 1] - P[j * W + i].distanceTo(P[(j + 1) * W + i]) / TILE;
  }
  const idx = [];
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    if (keep && !keep(i, j)) continue;
    const a0 = j * W + i, b0 = a0 + 1, c0 = a0 + W, d0 = c0 + 1;
    if (flip) idx.push(a0, b0, d0, a0, d0, c0); else idx.push(a0, d0, b0, a0, c0, d0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.uv = 'own';
  return g;
}
const surface = (fn, us, vs, o) => gridGeo(sample(fn, us, vs), o);

// A stack of super-elliptic cross sections up the y axis: rows [y, halfWidth, frontDepth,
// backDepth, e?]. u is the angle round (0 in front at -z, PI/2 at +x). bump(u, y) pushes out.
const stack = (rows, { x = 0, z = 0, e = 1, bump = null } = {}) => (u, y, o) => {
  const hw = table(rows, y, 1), zf = table(rows, y, 2), zb = table(rows, y, 3), ee = rows[0][4] !== undefined ? table(rows, y, 4) : e;
  const s = Math.sin(u), c = Math.cos(u), k = bump ? bump(Math.atan2(s, c), y) : 0;
  return o.set(x + (hw + k) * spow(s, ee), y, z - ((c > 0 ? zf : zb) + k) * spow(c, ee));
};
// A closed tube round the y axis from y0 to y1 (open at the ends).
const tube = (rows, y0, y1, nu, nv, o = {}) => surface(stack(rows, o), even(nu, -PI, PI), even(nv, y0, y1));
// A tube with rounded ends: rows run to zero width at both ends.
function capsule(r, len, nu = 7) {
  const h = len / 2, k = 0.72;
  const g = new THREE.LatheGeometry([[0, -h - r], [r * k, -h - r * k], [r, -h], [r * 1.04, 0], [r, h], [r * k, h + r * k], [0, h + r]].map(([x, y]) => new THREE.Vector2(x, y)), nu);
  g.userData.uv = 'wrap';
  return g;
}
// A loft along -z for boots and feet: rows [z, halfWidth, top, bottom, e].
const loftZ = (rows) => (u, t, o) => {
  const z = t, hw = table(rows, z, 1), top = table(rows, z, 2), bot = table(rows, z, 3), e = table(rows, z, 4);
  const mid = (top + bot) / 2, half = (top - bot) / 2, s = Math.sin(u), c = Math.cos(u);
  return o.set(hw * spow(s, e), mid + half * spow(c, e), z);
};
// A thin slab over a surface: the outer face, an inner face `t` beneath it, and the edges.
function slabOver(fn, us, vs, t) {
  const S = sample(fn, us, vs), { P, N, W, H } = S;
  const outer = gridGeo(S);
  const inner = gridGeo(S, { offset: () => -t, flip: true });
  // the four edges as strips between the faces
  const edge = [];
  const ring = [];
  for (let i = 0; i < W; i++) ring.push(i);
  for (let j = 1; j < H; j++) ring.push(j * W + W - 1);
  for (let i = W - 2; i >= 0; i--) ring.push((H - 1) * W + i);
  for (let j = H - 2; j >= 1; j--) ring.push(j * W);
  const pos = [];
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length];
    const pa = P[a], pb = P[b], ia = pa.clone().addScaledVector(N[a], -t), ib = pb.clone().addScaledVector(N[b], -t);
    pos.push(pa.x, pa.y, pa.z, ia.x, ia.y, ia.z, pb.x, pb.y, pb.z, pb.x, pb.y, pb.z, ia.x, ia.y, ia.z, ib.x, ib.y, ib.z);
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  eg.computeVertexNormals();
  eg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  edge.push(eg);
  const parts = [outer.toNonIndexed(), inner.toNonIndexed(), ...edge];
  outer.dispose(); inner.dispose();
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.userData.uv = 'own';
  return g;
}
// A flat ribbon along a smooth curve through pts, `w` wide and `t` thick, lying against a body
// whose axis is the y axis (its flat side faces away from the axis, or along `face`).
function ribbon(pts, w, t, { seg = 24, face = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)));
  const S = { P: [], N: [], W: 2, H: seg + 1 };
  const T = new V3(), O = new V3(), side = new V3();
  for (let j = 0; j <= seg; j++) {
    const u = j / seg, p = curve.getPointAt(u);
    curve.getTangentAt(u, T);
    if (face) O.set(...face); else O.set(p.x, 0, p.z);
    O.addScaledVector(T, -O.dot(T)).normalize();
    side.crossVectors(T, O).normalize();
    for (const s of [-0.5, 0.5]) { S.P.push(p.clone().addScaledVector(side, s * w)); S.N.push(O.clone()); }
  }
  const outer = gridGeo(S), inner = gridGeo(S, { offset: () => -t, flip: true });
  const g = mergeGeometries([outer, inner], false);
  outer.dispose(); inner.dispose();
  g.userData.uv = 'own';
  return g;
}
const lathe = (pts, seg = 16) => () => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.userData.uv = 'wrap'; return g; };
const ball = (w = 12, h = 8) => () => { const g = new THREE.SphereGeometry(1, w, h); g.userData.uv = 'wrap'; return g; };
const cyl = (rt, rb, h, s = 10) => () => { const g = new THREE.CylinderGeometry(rt, rb, h, s, 1); g.userData.uv = 'wrap'; return g; };
const boxG = (w, h, d) => () => { const g = new THREE.BoxGeometry(w, h, d); g.userData.uv = 'box'; return g; };
// A box w x h x d with its edges rounded by r.
function roundBox(w, h, d, r = 0.004, seg = 2) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.attributes.position, v = new V3(), c = new V3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const d2 = v.sub(c);
    if (d2.lengthSq() > 0) d2.setLength(r);
    p.setXYZ(i, c.x + d2.x, c.y + d2.y, c.z + d2.z);
  }
  g.computeVertexNormals();
  g.userData.uv = 'box';
  return g;
}
const rbox = (w, h, d, r) => () => roundBox(w, h, d, r);
const P = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => ({ mat, geo, x, y, z, rx, ry, rz, sx, sy, sz });

// ---------------------------------------------------------------- the head
// Head space: the origin at the base of the neck; the eyes at y = EYE_Y.
const EYE_Y = 0.165, EYE_X = 0.031, HEAD_SCALE = 1.06;
// Cross sections from the jaw's underside to the crown: [y, halfWidth, frontDepth, backDepth, e].
const HEAD_ROWS = [
  [0.035, 0.043, 0.04, 0.040, 1.12], [0.05, 0.05, 0.074, 0.048, 1.16], [0.062, 0.055, 0.086, 0.056, 1.14],
  [0.08, 0.059, 0.093, 0.068, 1.08], [0.1, 0.064, 0.097, 0.080, 1.02], [0.12, 0.0685, 0.099, 0.091, 0.97],
  [0.14, 0.072, 0.098, 0.099, 0.94], [0.16, 0.0735, 0.097, 0.104, 0.92], [0.18, 0.0745, 0.096, 0.107, 0.9], [0.2, 0.0745, 0.093, 0.108, 0.88],
];
const CROWN = 0.298;
function headRadii(y) {
  if (y <= 0.2) return [table(HEAD_ROWS, y, 1), table(HEAD_ROWS, y, 2), table(HEAD_ROWS, y, 3), table(HEAD_ROWS, y, 4)];
  const k = Math.sqrt(Math.max(0, 1 - ((y - 0.2) / (CROWN - 0.2)) ** 2));
  return [0.0745 * k ** 0.95, 0.093 * k ** 1.25, 0.108 * k ** 0.85, 0.86 + 0.1 * (1 - k)];
}
// The face's features, as metres forward of the cross sections, in face coordinates (X across,
// Y up from the eye line). The almond of each eye is pushed deep, behind the eyeball, so the
// eyeball shows through it and the surface round it makes the lids.
function features(X, Y, opening = true) {
  let f = 0;
  const ax = Math.abs(X);
  // eye sockets, the brow ridge and the glabella between the brows
  f -= 0.010 * G(ax - EYE_X, Y - 0.001, 0.016, 0.012);
  f += 0.0055 * G(ax - 0.029, Y - 0.021, 0.026, 0.0075);
  f += 0.003 * G(X, Y - 0.016, 0.01, 0.01);
  // the nose: a bridge rising from between the eyes to the tip, wings either side, the base
  const ny = -Y; // down from the eye line
  const prof = ny < -0.008 ? 0 : ny < 0.036 ? mix(0.004, 0.0185, sm(-0.008, 0.036, ny)) : ny < 0.05 ? mix(0.0185, 0.004, sm(0.036, 0.05, ny)) : mix(0.004, 0, sm(0.05, 0.056, ny));
  const nw = mix(0.0062, 0.0105, sm(0.0, 0.04, ny));
  f += prof * Math.exp(-((X / nw) ** 2));
  f += 0.006 * G(X, Y + 0.037, 0.011, 0.009); // the tip's bulb
  f += 0.0065 * G(ax - 0.0135, Y + 0.044, 0.0062, 0.0068); // the wings
  f -= 0.0011 * G(ax - 0.0075, Y + 0.0505, 0.0032, 0.0022); // nostrils
  f -= 0.0016 * G(ax - 0.026 - 0.004 * (Y + 0.05) / 0.02, Y + 0.052, 0.0035, 0.013); // the folds from nose to mouth
  // cheekbones and the cheeks' fullness
  f += 0.0062 * G(ax - 0.051, Y + 0.013, 0.015, 0.011);
  f += 0.0035 * G(ax - 0.042, Y + 0.04, 0.016, 0.02);
  // lips: the upper with its philtrum, the line between them, the lower, the corners
  f += 0.0048 * G(X, Y + 0.066, 0.02, 0.007) - 0.0014 * G(X, Y + 0.062, 0.0028, 0.006);
  f += 0.0028 * G(X, Y + 0.0715, 0.021, 0.003);
  f -= 0.0038 * G(X, Y + 0.0748, 0.022, 0.0014);
  f += 0.0052 * G(X, Y + 0.0795, 0.018, 0.0045);
  f -= 0.002 * G(ax - 0.0235, Y + 0.075, 0.004, 0.004);
  // the hollow under the lower lip, and the chin
  f -= 0.0022 * G(X, Y + 0.0905, 0.014, 0.0035);
  f += 0.0062 * G(X, Y + 0.107, 0.016, 0.012);
  // temples
  f -= 0.004 * G(ax - 0.068, Y - 0.03, 0.01, 0.02);
  if (opening) {
    // upper lid fold, and the eye's opening
    f += 0.0018 * G(ax - EYE_X, Y - 0.0085, 0.013, 0.0028);
    const r = Math.hypot((ax - EYE_X + 0.001 * Math.sign(ax - EYE_X)) / 0.0136, (Y + 0.0012 - 0.001 * (1 - ((ax - EYE_X) / 0.014) ** 2)) / 0.0046);
    f -= 0.022 * sm(1.05, 0.72, r);
  }
  return f;
}
const headFn = (opening = true) => (u, y, o) => {
  const [hw, zf, zb, e] = headRadii(y);
  const s = Math.sin(u), c = Math.cos(u);
  const x = hw * spow(s, e);
  let z = -(c > 0 ? zf : zb) * spow(c, e);
  const front = sm(0.15, 0.85, c);
  if (front > 0) z -= front * features(x, y - EYE_Y, opening);
  // the back of the skull rounds into the nape
  return o.set(x, y, z + 0.004);
};
// Masks for the hair, the beard and the brows, from the angle round (u) and face coordinates.
const HAIRLINE = [[0, 0.07], [0.3, 0.069], [0.55, 0.074], [0.78, 0.07], [0.98, 0.056], [1.12, 0.036], [1.22, 0.0], [1.3, -0.03], [1.43, -0.032], [1.48, 0.036], [1.76, 0.034], [1.88, -0.03], [2.25, -0.082], [PI, -0.09]];
const BEARDLINE = [[0, -0.055], [0.2, -0.057], [0.36, -0.054], [0.55, -0.05], [0.8, -0.042], [1.05, -0.03], [1.26, -0.028], [1.42, -0.032], [1.52, -0.1], [1.62, -0.3], [PI, -0.3]];
function hairMask(u, X, Y) {
  const au = Math.abs(u), hl = table(HAIRLINE, au, 1) + 0.006 * (vnoise(u * 9, 3) - 0.5) + 0.004 * (vnoise(u * 37, 5) - 0.5);
  return sm(hl - 0.004, hl + 0.012, Y);
}
function beardMask(u, X, Y, y) {
  const au = Math.abs(u), bl = table(BEARDLINE, au, 1) + 0.003 * (vnoise(u * 11, 7) - 0.5);
  let m = sm(bl + 0.008, bl - 0.007, Y);
  // the lips stay bare
  const lips = Math.hypot(X / 0.0235, (Y + 0.0758) / 0.0086);
  m *= sm(0.85, 1.12, lips);
  // and the beard ends under the jaw, at the neck
  m *= sm(0.032, 0.045, y);
  return au < 1.6 ? m : 0;
}
function browMask(X, Y) {
  const ax = Math.abs(X), t = (ax - 0.034) / 0.023;
  const yc = 0.0175 + 0.0055 * (1 - t * t) - 0.002 * Math.max(0, -t);
  return sm(0.0046, 0.0018, Math.abs(Y - yc) * (1 + 1.3 * Math.max(0, t))) * sm(0.008, 0.019, ax) * sm(0.059, 0.045, ax);
}

function headParts() {
  const us = warp(72, -PI, PI, (u) => 1 + 3.2 * Math.exp(-((u / 0.62) ** 2)));
  const ys = warp(62, 0.03, CROWN, (y) => 1 + 2.4 * Math.exp(-(((y - 0.115) / 0.07) ** 2)));
  const S = sample(headFn(true), us, ys);
  const W = S.W;
  const uOf = (k) => us[k % W], yOf = (k) => ys[Math.floor(k / W)];
  const face = gridGeo(S);
  face.userData.paint = 'skin';
  // Hair: a shell over the scalp, thick on top, short at the sides and back, a little tousled.
  const hairAt = new Float32Array(S.P.length), beardAt = new Float32Array(S.P.length), browAt = new Float32Array(S.P.length);
  for (let k = 0; k < S.P.length; k++) {
    const u = uOf(k), y = yOf(k), X = S.P[k].x, Y = y - EYE_Y;
    hairAt[k] = hairMask(u, X, Y);
    beardAt[k] = beardMask(u, X, Y, y) * (1 - hairAt[k]);
    browAt[k] = Math.cos(u) > 0.3 ? browMask(X, Y) : 0;
  }
  // A shell where a mask is at least a half: its edge is slid onto the half-way contour, so the
  // hairline and the beard's edge are smooth curves, not the grid's steps; it thins to nothing there.
  const shell = (mask, thick) => {
    const P2 = S.P.map((p) => p.clone()), N2 = S.N.map((n) => n.clone()), m2 = Float32Array.from(mask);
    const H = S.H;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (mask[k] >= 0.5) continue;
      let best = -1, bm = 0.5;
      for (const [di, dj, pref] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0]]) {
        const ii = (i + di + W) % W, jj = j + dj;
        if (jj < 0 || jj >= H) continue;
        const kk = jj * W + ii, m = mask[kk] + pref * 0.001;
        if (mask[kk] >= 0.5 && m > bm) { bm = m; best = kk; }
      }
      if (best < 0) continue;
      const t = (0.5 - mask[k]) / Math.max(1e-6, mask[best] - mask[k]);
      P2[k].lerp(S.P[best], t); N2[k].lerp(S.N[best], t).normalize(); m2[k] = 0.5;
    }
    const keep = (i, j) => mask[j * W + i] >= 0.5 || mask[j * W + i + 1] >= 0.5 || mask[(j + 1) * W + i] >= 0.5 || mask[(j + 1) * W + i + 1] >= 0.5;
    return gridGeo({ P: P2, N: N2, W, H }, { keep, offset: (k) => 0.0006 + thick(k) * sm(0.5, 1.0, m2[k]) ** 1.4 });
  };
  const hair = shell(hairAt, (k) => {
    const y = yOf(k), u = uOf(k), top = sm(0.17, 0.27, y) * (1 - 0.4 * sm(1.4, 2.6, Math.abs(u)));
    const front = sm(0.6, 0.0, Math.abs(u)) * sm(0.19, 0.24, y);
    return 0.0045 + 0.0092 * top + 0.003 * front + 0.0035 * vnoise(u * 8 + 1.3, y * 55) * (0.4 + top) + 0.0025 * vnoise(u * 23, y * 150) + 0.0012 * vnoise(u * 61, y * 300);
  });
  hair.userData.paint = 'hair';
  const beard = shell(beardAt, (k) => {
    const u = uOf(k), Y = yOf(k) - EYE_Y, X = S.P[k].x, au = Math.abs(u);
    const chin = sm(-0.085, -0.125, Y) * (1 - sm(0.5, 1.3, au)), stache = G(X, Y + 0.061, 0.026, 0.006) * (1 - sm(0.6, 0.9, au));
    return 0.0055 + 0.005 * chin + 0.0028 * stache + 0.0022 * vnoise(u * 14, yOf(k) * 80) + 0.0016 * vnoise(u * 41, yOf(k) * 260) + 0.0008 * vnoise(u * 97, yOf(k) * 500);
  });
  beard.userData.paint = 'beard';
  const brows = shell(browAt, (k) => 0.0003 + 0.0008 * browAt[k] + 0.0004 * vnoise(uOf(k) * 90, yOf(k) * 400));
  brows.userData.paint = 'brow';

  // The eyes: where the face is before the opening is cut, so each eyeball sits just behind its lids.
  const fn = headFn(false), q = new V3();
  let best = null;
  for (let u = 0.05; u < 0.8; u += 0.004) {
    for (const y of [EYE_Y]) {
      fn(u, y, q);
      if (!best || Math.abs(q.x - EYE_X) < Math.abs(best.x - EYE_X)) best = q.clone();
    }
  }
  const R = 0.0121, cz = best.z + R + 0.0012;
  const eyeGeo = () => {
    const g = new THREE.SphereGeometry(R, 22, 12);
    g.rotateX(-PI / 2); // the pole looks forward, so the iris is round
    g.userData.uv = 'wrap';
    g.userData.paint = 'eye';
    return g;
  };
  // The ears: a flattened shell with a hollow, set on behind the cheek.
  const earGeo = (s) => () => {
    const g = new THREE.SphereGeometry(1, 16, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // dish the outer side (the concha) and roll the rim (the helix)
      const r = Math.hypot(y, z);
      if (x > 0) x *= 0.25 + 0.75 * sm(0.45, 0.95, r);
      y *= 1 + 0.15 * Math.max(0, y);
      p.setXYZ(i, x * 0.0105, y * 0.031, z * 0.0175 * (1 - 0.25 * y));
    }
    g.computeVertexNormals();
    g.scale(s, 1, 1);
    g.userData.uv = 'wrap';
    g.userData.paint = 'skin';
    return g;
  };
  return [
    { mat: 'skin', geo: () => face, x: 0, y: 0, z: 0 },
    { mat: 'hair', geo: () => hair, x: 0, y: 0, z: 0 },
    { mat: 'hair', geo: () => beard, x: 0, y: 0, z: 0 },
    { mat: 'hair', geo: () => brows, x: 0, y: 0, z: 0 },
    P('eye', eyeGeo, EYE_X, EYE_Y, cz), P('eye', eyeGeo, -EYE_X, EYE_Y, cz),
    P('skin', earGeo(1), 0.073, EYE_Y - 0.006, 0.012, 0, -0.18, 0.08), P('skin', earGeo(-1), -0.073, EYE_Y - 0.006, 0.012, 0, 0.18, -0.08),
  ];
}

// ---------------------------------------------------------------- the body
// The rig: [name, parent, x, y, z] (from Boarding Party's clone, which is built to a 1.8 m man).
const BONES = [
  ['hips', null, 0, 0.97, 0], ['apron', 'hips', 0, 0.085, -0.115], ['torso', 'hips', 0, 0.06, 0], ['chest', 'torso', 0, 0.22, 0], ['head', 'chest', 0, 0.255, 0.012],
  ['armL', 'chest', -0.177, 0.19, 0.005], ['foreL', 'armL', 0, -0.29, 0], ['handL', 'foreL', 0, -0.255, 0],
  ['armR', 'chest', 0.177, 0.19, 0.005], ['foreR', 'armR', 0, -0.29, 0], ['handR', 'foreR', 0, -0.255, 0],
  ['thighL', 'hips', -0.095, -0.03, 0], ['shinL', 'thighL', 0, -0.44, 0], ['footL', 'shinL', 0, -0.43, 0],
  ['thighR', 'hips', 0.095, -0.03, 0], ['shinR', 'thighR', 0, -0.44, 0], ['footR', 'shinR', 0, -0.43, 0],
];
const UPPER = 0.29, FORE = 0.255;
const REST = new Float32Array(BONES.flatMap((b) => [b[2], b[3], b[4]]));

// Paints: several share one material, told apart by vertex colour.
const MAT_OF = { skin: 'skin', hand: 'skin', lip: 'skin', hair: 'hair', beard: 'hair', brow: 'hair', eye: 'eye', shirt: 'fabric', waistcoat: 'fabric', satin: 'fabric', trousers: 'fabric', apron: 'apron', belt: 'leather', boot: 'leather', sole: 'leather', wood: 'leather', lace: 'leather', steel: 'metal', brass: 'metal', pencil: 'leather' };
const PAINT = {
  skin: 0xc4937a, hand: 0xc4937a, lip: 0x9e6058, hair: 0x33241a, beard: 0x3e2c1e, brow: 0x3a2a1e, eye: 0xffffff, shirt: 0xd4cab4, waistcoat: 0x5a4f44, satin: 0x2e2924,
  trousers: 0x6a5e4e, apron: 0xffffff, belt: 0x3f2818, boot: 0x3a2418, sole: 0x1a1210, wood: 0x8a6440, lace: 0x2a1c12, steel: 0x8e9092, brass: 0xb48c4a, pencil: 0x9a7a2c,
};
const _c = new THREE.Color(), _t = new THREE.Color();

// Vertex colours: the paint, darker on undersides and in hollows, with a faint mottle; skin gets
// warmer on the nose, cheeks, ears and lips and a shade in the eye sockets; the eyes get irises.
function paint(g, key, dirt, n) {
  const pos = g.attributes.position, nor = g.attributes.normal, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    _c.setHex(PAINT[key]);
    const noise = Math.sin(x * 61 + y * 23 + n) * Math.sin(y * 47 - z * 59 + n * 1.7) * Math.sin(z * 37 + x * 53 - n);
    let k = 1 + 0.06 * noise;
    if (key === 'eye') {
      // in eye space: the pole looks along -z; irises hazel-brown with a darker ring
      const lz = -z, ang = Math.acos(Math.max(-1, Math.min(1, lz / Math.hypot(x, y, z))));
      if (ang < 0.17) _c.setHex(0x060404);
      else if (ang < 0.5) { _c.setHex(0x7a5530); _c.lerp(_t.setHex(0x3a2412), sm(0.36, 0.5, ang) + 0.4 * sm(0.24, 0.17, ang)); k = 1 + 0.18 * Math.sin(Math.atan2(y, x) * 31); }
      else if (ang < 0.55) _c.setHex(0x2a1c10);
      else { _c.setHex(0xcfc4b6); _c.lerp(_t.setHex(0xb88478), 0.45 * sm(0.8, 1.5, ang)); }
    } else if (key === 'skin' || key === 'lip') {
      const Y = y - EYE_Y, ax = Math.abs(x);
      if (g.userData.face) {
        const front = sm(0.0, -0.05, z);
        // warmth on the nose, cheeks and ears, lips redder, sockets and nostrils shaded
        _c.lerp(_t.setHex(0xc06a58), 0.32 * front * (G(x, Y + 0.03, 0.012, 0.02) + G(ax - 0.045, Y + 0.022, 0.018, 0.016)));
        // a paler, yellower forehead, a cool shade under the eyes, a weathered mottle
        _c.lerp(_t.setHex(0xd0aa88), 0.25 * sm(0.02, 0.06, Y));
        _c.lerp(_t.setHex(0x9a7a78), 0.22 * front * G(ax - EYE_X, Y + 0.016, 0.014, 0.006));
        _c.lerp(_t.setHex(0xb0705e), 0.12 * vnoise(x * 160, y * 160));
        _c.lerp(_t.setHex(0x9e6058), front * 0.7 * (G(x, Y + 0.0715, 0.02, 0.004) + G(x, Y + 0.0795, 0.017, 0.0045)) * (ax < 0.022 ? 1 : 0.3));
        k *= 1 - 0.2 * front * G(ax - EYE_X, Y, 0.018, 0.011) - 0.22 * front * G(ax - 0.0075, Y + 0.0505, 0.003, 0.0025) - 0.3 * front * G(x, Y + 0.0748, 0.022, 0.0016);
        // a shadow of stubble where the beard thins on the cheeks and neck
        // the roots of the hair darken the skin just under the hairline, softening its edge
        const u = Math.atan2(x, -(z - 0.004)), hl = table(HAIRLINE, Math.abs(u), 1);
        _c.lerp(_t.setHex(0x5a4232), 0.75 * sm(hl - 0.02, hl + 0.003, Y) * (Math.abs(u) < 1.5 ? 1 : 0.6));
        // the brows painted in, feathered, under their thin shell
        if (front > 0.3) _c.lerp(_t.setHex(0x4a3426), 0.6 * Math.min(1, browMask(x, Y) * 1.3 + 0.4 * browMask(x * 0.96, Y - 0.0015)));
        const stubble = sm(-0.03, -0.07, Y);
        _c.lerp(_t.setHex(0x8a7672), 0.3 * stubble);
        k *= 1 - 0.1 * stubble;
      }
      k *= 1 + 0.18 * Math.min(0, nor.getY(i));
    } else if (key === 'hand') {
      // warmer at the knuckles and finger ends, paler nails with a pink bed and a pale tip
      const nail = g.attributes.nail ? g.attributes.nail.getX(i) : 0;
      _c.lerp(_t.setHex(0xc26a5c), 0.18 * sm(-0.09, -0.15, y));
      if (nail > 0) _c.lerp(_t.setHex(0xd8a898), 0.75 * nail);
      k *= 1 + 0.15 * Math.min(0, nor.getY(i)) + 0.04 * noise;
    } else if (key === 'hair' || key === 'beard' || key === 'brow') {
      const grey = key === 'beard' ? (0.25 + 0.45 * sm(-0.09, -0.13, y - EYE_Y)) * sm(0.45, 0.9, hash(x * 900, y * 900)) : key === 'hair' ? 0.35 * sm(0.75, 0.98, hash(x * 700, z * 700)) * sm(0.02, -0.03, y - EYE_Y) : 0;
      _c.lerp(_t.setHex(0x8a8580), grey);
      k *= 0.85 + 0.3 * hash(x * 1300 + y * 11, z * 1700);
      k *= 1 + 0.25 * Math.min(0, nor.getY(i));
    } else {
      k *= 1 + 0.22 * Math.min(0, nor.getY(i)) - dirt * 0.12 * sm(0.4, 0.0, y);
    }
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// UVs: grids bring their own; turned shapes stretch theirs round and along; the rest are
// projected per triangle along its strongest axis. Each part gets its own offset.
function uvs(g, mode) {
  const ox = rnd() * 4, oy = rnd() * 4;
  let uv = g.attributes.uv;
  if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2); g.setAttribute('uv', uv); mode = 'box'; }
  if (mode === 'wrap') {
    g.computeBoundingBox();
    const s = g.boundingBox.getSize(new V3()), sx = (PI * Math.max(s.x, s.z, 0.01)) / TILE, sy = Math.max(s.y, 0.01) / TILE;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx + ox, uv.getY(i) * sy + oy);
  } else if (mode === 'box') {
    const p = g.attributes.position, a = new V3(), b = new V3(), c = new V3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      c.sub(a).cross(b.sub(a));
      const ax = Math.abs(c.x), ay = Math.abs(c.y), az = Math.abs(c.z);
      for (let k = 0; k < 3; k++) {
        a.fromBufferAttribute(p, i + k);
        const [s, t] = ax >= ay && ax >= az ? [a.z, a.y] : ay >= az ? [a.x, a.z] : [a.x, a.y];
        uv.setXY(i + k, s / TILE + ox, t / TILE + oy);
      }
    }
  } else for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + ox, uv.getY(i) + oy);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
function bake(parts, dirt) {
  const out = {};
  parts.forEach((p, n) => {
    let g = p.geo();
    const mode = g.userData.uv;
    const paintKey = g.userData.paint ?? p.mat;
    const isFace = !!g.userData.isFace;
    _m.compose(_p.set(p.x ?? 0, p.y ?? 0, p.z ?? 0), _q.setFromEuler(_e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)), _s.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1));
    if (g.userData.shared) g = g.clone();
    if (g.index) { const f = g.toNonIndexed(); g.dispose(); g = f; }
    if (paintKey === 'eye') { paint(g, 'eye', 0, n + 1); g.applyMatrix4(_m); }
    else { g.applyMatrix4(_m); g.userData.face = isFace; paint(g, paintKey, dirt, n + 1); }
    if (!g.attributes.normal) g.computeVertexNormals();
    uvs(g, mode);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    (out[MAT_OF[paintKey] ?? MAT_OF[p.mat]] ??= []).push(g);
  });
  for (const k in out) {
    const gs = out[k];
    out[k] = mergeGeometries(gs, false);
    for (const g of gs) g.dispose();
  }
  return out;
}

// The body's surfaces, in each bone's own space.
function bodyParts() {
  const SH = 'shirt', WC = 'waistcoat', SA = 'satin', TR = 'trousers', AP = 'apron', BE = 'belt', BO = 'boot', SO = 'sole', WO = 'wood', ST = 'steel', BR = 'brass', SK = 'skin', LA = 'lace', PE = 'pencil';
  // Cloth hangs in soft folds: a gentle ripple round and along. Both ripples go a whole number of
  // times round, so a tube's ends meet at its back seam: a ripple that did not would open a slit
  // there and tip the seam's normals sideways, which showed as dark stripes down the sleeves and
  // trouser legs.
  const folds = (amp, fu, fy, ph = 0) => { const fu2 = Math.round(fu * 2.3); return (u, y) => amp * (Math.sin(u * fu + y * fy + ph) * 0.6 + Math.sin(u * fu2 - y * fy * 1.7 + ph * 2) * 0.4); };
  // The chest under the shirt, from BP's clone, and the waistcoat over it.
  const chestRows = [[-0.06, 0.146, 0.112, 0.112], [0.0, 0.156, 0.118, 0.116], [0.08, 0.172, 0.124, 0.118], [0.15, 0.178, 0.122, 0.12], [0.2, 0.166, 0.112, 0.112], [0.245, 0.13, 0.09, 0.094], [0.275, 0.085, 0.07, 0.072], [0.3, 0.062, 0.058, 0.062]];
  const pecs = (u, y) => 0.012 * Math.exp(-(((Math.abs(u) - 0.5) / 0.32) ** 2)) * Math.exp(-(((y - 0.12) / 0.07) ** 2));
  const blades = (u, y) => 0.008 * Math.exp(-(((Math.abs(u) - 2.5) / 0.3) ** 2)) * Math.exp(-(((y - 0.15) / 0.06) ** 2));
  const chestFn = (off, wrinkle = 0) => stack(chestRows.map(([y, a, b, c]) => [y, a + off, b + off, c + off]), { e: 0.72, bump: (u, y) => pecs(u, y) + blades(u, y) + folds(wrinkle, 7, 30)(u, y) });
  const bellyRows = [[-0.06, 0.15, 0.112, 0.105], [0.04, 0.142, 0.11, 0.1], [0.12, 0.142, 0.112, 0.104], [0.2, 0.152, 0.118, 0.11], [0.26, 0.158, 0.12, 0.114]];
  const bellyFn = (off, wrinkle = 0) => stack(bellyRows.map(([y, a, b, c]) => [y, a + off, b + off, c + off]), { e: 0.75, bump: folds(wrinkle, 6, 40, 1) });
  const hipRows = [[-0.15, 0.11, 0.07, 0.1], [-0.1, 0.152, 0.104, 0.124], [-0.04, 0.163, 0.112, 0.128], [0.02, 0.16, 0.112, 0.118], [0.08, 0.154, 0.114, 0.11]];
  const hipFn = (off) => stack(hipRows.map(([y, a, b, c]) => [y, a + off, b + off, c + off]), { e: 0.8, bump: folds(0.002, 8, 50) });
  // The bib's outline over the chest: [y, from u, to u].
  const bibChest = (u, y, o) => chestFn(0.017)(u, y, o);
  const parts = {
    hips: [
      // the seat of the trousers and the waistband
      { mat: TR, geo: () => surface(hipFn(0.0), even(40, -PI, PI), even(10, -0.15, 0.085)) },
      // the tool belt: slung low, a brass buckle a little off centre, a pouch of tools on the right,
      // a claw hammer through a loop on the left, pliers in a pouch at the back
      { mat: BE, geo: () => slabOver(stack(hipRows.map(([y, a, b, c]) => [y, a + 0.012, b + 0.022, c + 0.012]), { e: 0.8 }), even(48, -PI, PI), even(2, -0.035, 0.012), 0.005) },
      P(BR, rbox(0.05, 0.042, 0.007, 0.002), 0.035, -0.012, -0.142, 0, 0.25, 0),
      P(BE, rbox(0.022, 0.03, 0.009, 0.002), 0.035, -0.012, -0.14, 0, 0.25, 0),
      P(BE, rbox(0.075, 0.12, 0.04, 0.008), 0.168, -0.075, -0.035, 0.04, 0.15, -0.05),
      P(BE, rbox(0.08, 0.03, 0.046, 0.006), 0.168, -0.02, -0.035, 0.04, 0.15, -0.05),
      P(WO, cyl(0.0085, 0.0095, 0.085, 8), 0.155, 0.02, -0.042, 0.05, 0, -0.08),
      P(WO, cyl(0.0075, 0.0085, 0.075, 8), 0.178, 0.015, -0.03, 0.12, 0, -0.04),
      P(ST, cyl(0.004, 0.004, 0.06, 6), 0.19, 0.03, -0.02, 0.2, 0, 0.05),
      // the hammer: a hickory handle hanging through a leather loop, the steel head on top
      P(BE, rbox(0.03, 0.035, 0.02, 0.004), -0.178, -0.02, -0.03, 0, -0.25, 0),
      P(WO, cyl(0.011, 0.0135, 0.3, 8), -0.198, -0.13, -0.03, 0.06, 0, 0.06),
      P(ST, rbox(0.024, 0.026, 0.11, 0.004), -0.19, 0.03, -0.04, 0, 0, 0.06),
      P(ST, cyl(0.013, 0.012, 0.03, 8), -0.19, 0.03, -0.1, PI / 2, 0, 0),
      // pliers in a pouch at the back right
      P(BE, rbox(0.06, 0.09, 0.03, 0.006), 0.1, -0.06, 0.135, -0.05, -0.4, 0),
      P(ST, rbox(0.012, 0.06, 0.008, 0.002), 0.093, 0.0, 0.14, -0.05, -0.4, 0.12),
      P(ST, rbox(0.012, 0.06, 0.008, 0.002), 0.108, 0.0, 0.135, -0.05, -0.4, -0.12),
      // the apron's ties round the waist, over the shirt, and the bow at the back
      { mat: AP, geo: () => slabOver(stack(bellyRows.map(([y, a, b, c]) => [y, a + 0.012, b + 0.012, c + 0.012]), { e: 0.75 }), even(24, 1.2, PI - 0.05), even(1, 0.095, 0.115), 0.003), x: 0, y: 0, z: 0 },
      { mat: AP, geo: () => slabOver(stack(bellyRows.map(([y, a, b, c]) => [y, a + 0.012, b + 0.012, c + 0.012]), { e: 0.75 }), even(24, -PI + 0.05, -1.2), even(1, 0.095, 0.115), 0.003), x: 0, y: 0, z: 0 },
      { mat: AP, geo: () => ribbon([[-0.005, 0.1, 0.12], [-0.045, 0.13, 0.13], [-0.06, 0.1, 0.135], [-0.035, 0.09, 0.128], [-0.005, 0.104, 0.124]], 0.022, 0.003, { face: [0, 0, 1] }) },
      { mat: AP, geo: () => ribbon([[0.005, 0.1, 0.12], [0.045, 0.13, 0.13], [0.06, 0.1, 0.135], [0.035, 0.09, 0.128], [0.005, 0.104, 0.124]], 0.022, 0.003, { face: [0, 0, 1] }) },
      { mat: AP, geo: () => ribbon([[-0.004, 0.1, 0.125], [-0.02, 0.04, 0.132], [-0.028, -0.03, 0.134]], 0.02, 0.003, { face: [0, 0, 1] }) },
      { mat: AP, geo: () => ribbon([[0.004, 0.1, 0.125], [0.016, 0.03, 0.133], [0.03, -0.05, 0.135]], 0.02, 0.003, { face: [0, 0, 1] }) },
      P(AP, rbox(0.022, 0.024, 0.012, 0.005), 0, 0.102, 0.126),
    ],
    // The apron's skirt, on its own bone so it sways forward with the knees: from the waist to
    // just below the knee, wrapping round the front of the legs, with a pocket of tools.
    apron: [
      { mat: AP, geo: () => slabOver((u, y, o) => {
        const hw = mix(0.17, 0.215, sm(0, -0.5, y)), d = mix(0.012, 0.06, sm(0, -0.5, y));
        const wob = 0.004 * Math.sin(u * 5 + y * 9) * sm(-0.05, -0.4, y);
        return o.set(hw * Math.sin(u) * 1.0 + wob * Math.sin(u), y, -d * Math.cos(u) + 0.115 - 0.125 * Math.cos(u) * (1 - 0.15 * Math.abs(u)) + wob * Math.cos(u));
      }, even(30, -1.32, 1.32), even(12, -0.54, 0.0), 0.004) },
      // the pocket across its top, stitched on
      { mat: AP, geo: () => slabOver((u, y, o) => {
        const hw = mix(0.17, 0.215, sm(0, -0.5, y)) + 0.0, d = mix(0.012, 0.06, sm(0, -0.5, y));
        return o.set(hw * Math.sin(u), y, -d * Math.cos(u) + 0.115 - 0.125 * Math.cos(u) * (1 - 0.15 * Math.abs(u)) - 0.006);
      }, even(14, -0.75, 0.75), even(3, -0.2, -0.07), 0.003) },
      P(PE, cyl(0.0042, 0.0042, 0.16, 6), -0.06, -0.08, -0.025, 0.05, 0, 0.1),
      P(WO, cyl(0.0012, 0.0042, 0.018, 6), -0.068, 0.0, -0.025, 0.05, 0, 0.1),
      P(ST, rbox(0.018, 0.15, 0.002, 0.0008), 0.045, -0.085, -0.028, 0.06, 0.05, -0.04),
    ],
    torso: [
      { mat: SH, geo: () => surface(bellyFn(0.0, 0.0015), even(40, -PI, PI), even(8, -0.06, 0.26)) },
      // the waistcoat: wool in front and at the sides, a darker satin back with its buckle strap
      { mat: WC, geo: () => surface(bellyFn(0.007), even(30, -1.75, 1.75), even(8, -0.04, 0.26)) },
      { mat: SA, geo: () => surface(bellyFn(0.0065), even(22, 1.7, TAU - 1.7), even(8, -0.04, 0.26)) },
      P(SA, rbox(0.12, 0.02, 0.004, 0.002), 0, 0.04, 0.112),
      P(BR, rbox(0.016, 0.02, 0.006, 0.002), 0, 0.04, 0.115),
      // the bib's lower half, from the waist up under the chest
      { mat: AP, geo: () => slabOver(bellyFn(0.016), even(16, -0.98, 0.98), even(6, 0.04, 0.27), 0.004) },
    ],
    chest: [
      { mat: SH, geo: () => surface(chestFn(0.0, 0.0012), even(40, -PI, PI), even(11, -0.07, 0.3)) },
      // the waistcoat's fronts either side of a V opening, its back, and its armholes' edge
      { mat: WC, geo: () => surface((u, y, o) => chestFn(0.007)(u, y, o), even(18, 0.22, 1.85), even(10, -0.08, 0.235)), x: 0 },
      { mat: WC, geo: () => surface((u, y, o) => chestFn(0.007)(u, y, o), even(18, -1.85, -0.22), even(10, -0.08, 0.235)) },
      { mat: SA, geo: () => surface(chestFn(0.0065), even(26, 1.8, TAU - 1.8), even(10, -0.08, 0.255)) },
      // the shirt's band collar
      { mat: SH, geo: () => slabOver(stack([[0.0, 0.066, 0.062, 0.066], [0.03, 0.064, 0.06, 0.064]], { e: 0.9 }), even(28, -PI + 0.2, PI - 0.2).map((u) => u + PI), even(2, 0.275, 0.305), 0.003) },
      // the neck
      { mat: SK, geo: () => tube([[0.2, 0.062, 0.06, 0.064], [0.28, 0.056, 0.054, 0.058], [0.33, 0.054, 0.05, 0.056], [0.36, 0.05, 0.045, 0.05]], 0.2, 0.36, 24, 6, { e: 0.95, bump: (u, y) => 0.006 * Math.exp(-((u / 0.25) ** 2)) * Math.exp(-(((y - 0.3) / 0.012) ** 2)) }) },
      // the bib over the chest and its neck strap, riveted at the corners
      { mat: AP, geo: () => slabOver(bibChest, even(16, -0.8, 0.8).map((u) => u), even(8, -0.075, 0.175), 0.004) },
      { mat: AP, geo: () => ribbon([[0.1, 0.168, -0.118], [0.098, 0.215, -0.09], [0.085, 0.262, -0.05], [0.07, 0.29, 0.0], [0.035, 0.295, 0.048], [0, 0.29, 0.064]], 0.024, 0.003) },
      { mat: AP, geo: () => ribbon([[-0.1, 0.168, -0.118], [-0.098, 0.215, -0.09], [-0.085, 0.262, -0.05], [-0.07, 0.29, 0.0], [-0.035, 0.295, 0.048], [0, 0.29, 0.064]], 0.024, 0.003) },
      P(BR, cyl(0.005, 0.005, 0.004, 8), 0.1, 0.155, -0.137, PI / 2 - 0.15), P(BR, cyl(0.005, 0.005, 0.004, 8), -0.1, 0.155, -0.137, PI / 2 - 0.15),
    ],
  };
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'L' : 'R';
    // the sleeve, full and creased, from the shoulder to the elbow
    parts['arm' + k] = [
      P(SH, ball(14, 10), -s * 0.004, -0.022, 0, 0, 0, 0, 0.058, 0.064, 0.058),
      { mat: SH, geo: () => tube([[-0.31, 0.052, 0.054, 0.052], [-0.22, 0.056, 0.058, 0.057], [-0.12, 0.062, 0.062, 0.063], [-0.03, 0.064, 0.064, 0.066], [0.02, 0.058, 0.058, 0.06]], -0.31, 0.02, 20, 10, { bump: folds(0.002, 5, 45, s) }) },
    ];
    // the rolled cuff below the elbow, and the bare forearm to the wrist
    parts['fore' + k] = [
      { mat: SH, geo: () => tube([[-0.085, 0.049, 0.05, 0.05], [-0.07, 0.056, 0.057, 0.057], [-0.04, 0.059, 0.06, 0.06], [-0.012, 0.057, 0.058, 0.058], [0.02, 0.052, 0.054, 0.054]], -0.085, 0.02, 20, 8, { bump: (u, y) => 0.003 * Math.sin(y * 260) + 0.002 * Math.sin(u * 4 + s) }) },
      { mat: SK, geo: () => tube([[-0.264, 0.0165, 0.025, 0.025], [-0.25, 0.019, 0.027, 0.027], [-0.21, 0.023, 0.029, 0.029], [-0.14, 0.031, 0.033, 0.034], [-0.07, 0.04, 0.037, 0.037]], -0.264, -0.065, 20, 12, { bump: (u, y) => 0.004 * Math.exp(-(((u - s * 0.9) / 0.6) ** 2)) * Math.exp(-(((y + 0.1) / 0.05) ** 2)) }) },
    ];
    parts['hand' + k] = handParts(s);
    // the trouser leg, roomy, creased at the hip and the knee
    parts['thigh' + k] = [
      { mat: TR, geo: () => tube([[-0.47, 0.062, 0.064, 0.064], [-0.36, 0.07, 0.072, 0.072], [-0.15, 0.086, 0.088, 0.088], [-0.04, 0.094, 0.095, 0.098], [0.06, 0.084, 0.088, 0.09]], -0.47, 0.06, 22, 12, { bump: folds(0.0016, 4, 25, s) }) },
    ];
    parts['shin' + k] = [
      P(TR, ball(12, 8), 0, 0, 0, 0, 0, 0, 0.064),
      { mat: TR, geo: () => tube([[-0.355, 0.06, 0.062, 0.062], [-0.3, 0.06, 0.062, 0.064], [-0.16, 0.064, 0.066, 0.07], [-0.05, 0.064, 0.066, 0.068], [0.03, 0.062, 0.064, 0.064]], -0.355, 0.03, 20, 10, { bump: folds(0.0015, 3, 30, 2 * s) }) },
      // the boot's shaft and its laces up the front
      { mat: BO, geo: () => tube([[-0.44, 0.044, 0.05, 0.05], [-0.38, 0.045, 0.05, 0.051], [-0.32, 0.05, 0.054, 0.055], [-0.3, 0.054, 0.058, 0.058]], -0.44, -0.3, 20, 6) },
      ...[-0.42, -0.4, -0.38, -0.36, -0.34, -0.32].map((y) => P(LA, boxG(0.03, 0.004, 0.004), 0, y, -0.052 - (y + 0.42) * 0.04, 0, 0, (y * 37) % 2 > 1 ? 0.3 : -0.3)),
    ];
    parts['foot' + k] = [
      { mat: BO, geo: () => surface(loftZ([[-0.205, 0.0, -0.04, -0.06, 1], [-0.196, 0.028, -0.025, -0.064, 0.9], [-0.17, 0.042, -0.018, -0.066, 0.85], [-0.12, 0.05, -0.006, -0.066, 0.8], [-0.06, 0.047, 0.018, -0.066, 0.8], [0.0, 0.044, 0.05, -0.066, 0.85], [0.04, 0.043, 0.06, -0.066, 0.85], [0.07, 0.036, 0.04, -0.066, 0.9], [0.085, 0.0, 0.0, -0.06, 1]]), even(18, -PI, PI), even(14, -0.205, 0.085)) },
      // the welted sole and the heel
      { mat: SO, geo: () => surface(loftZ([[-0.209, 0.0, -0.058, -0.072, 1], [-0.198, 0.03, -0.058, -0.073, 0.6], [-0.12, 0.052, -0.058, -0.073, 0.5], [-0.06, 0.048, -0.058, -0.073, 0.5], [0.04, 0.045, -0.058, -0.073, 0.5], [0.08, 0.038, -0.058, -0.073, 0.6], [0.09, 0.0, -0.058, -0.072, 1]]), even(18, -PI, PI), even(10, -0.211, 0.092)) },
      P(SO, rbox(0.074, 0.022, 0.07, 0.006), 0, -0.062, 0.045),
    ];
  }
  return parts;
}

// A hand: a palm with the heel of the thumb and the knuckles in it, four fingers of three joints
// each and the thumb, each finger one smooth tapering tube swept along its bent line, with the
// joints a little fuller, a rounded tip and a nail. Three shapes (relaxed, open, gripping). Hand
// space: the wrist at the origin, the hand down -y, the palm facing -x * s (toward the body when
// the arm hangs), the thumb forward (-z).
const HAND_SHAPES = { relaxed: [0.32, 0.42, 0.3], open: [0.06, 0.05, 0.08], grip: [1.25, 1.35, 0.9] };
// knuckle [z, y], finger length, base radius: index, middle, ring, little
const FINGERS = [[-0.026, -0.094, 0.07, 0.0093], [-0.0085, -0.097, 0.077, 0.0095], [0.0085, -0.095, 0.072, 0.009], [0.0245, -0.088, 0.057, 0.008]];
/**
 * A finger as a tube swept along a polyline of joints pts ([x, y, z]), radius r at the base
 * tapering to rTip, fuller at the joints, closed in a round tip. The nail is on the side `back`
 * (a unit vector, the back of the hand). Paints with the 'hand' paint; nails marked per vertex.
 */
function fingerGeo(pts, r, rTip, back, { ring = 9, steps = 19 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'centripetal');
  const n = steps, W = ring + 1, P = [], N = [], nail = [];
  const T = new V3(), B = new V3(...back), S = new V3(), U = new V3(), p = new V3();
  const L = curve.getLength(), joints = [];
  { let acc = 0; for (let i = 1; i < pts.length - 1; i++) { acc += new V3(...pts[i]).distanceTo(new V3(...pts[i - 1])); joints.push(acc / L); } }
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    curve.getPointAt(Math.min(t, 0.999), p);
    curve.getTangentAt(Math.min(t, 0.999), T);
    U.copy(B).addScaledVector(T, -B.dot(T)).normalize(); // toward the back of the finger
    S.crossVectors(T, U).normalize();
    // the radius: taper, joints fuller, the pad under the tip, the tip rounded off
    let rad = mix(r, rTip, t);
    for (const jt of joints) rad *= 1 + 0.09 * Math.exp(-(((t - jt) / 0.05) ** 2));
    const end = 1 - t, cap = end < 0.15 ? Math.sqrt(Math.max(0, 1 - ((0.15 - end) / 0.15) ** 2)) : 1;
    for (let i = 0; i <= ring; i++) {
      const a = -(i / ring) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      // a little flatter on the back, fuller on the pad
      const k = rad * cap * (ca > 0 ? 0.9 : 1.04) * (1 + 0.06 * sa * sa);
      const q = p.clone().addScaledVector(U, ca * k).addScaledVector(S, sa * k);
      if (cap < 1) q.addScaledVector(T, -(1 - cap) * rad * 0.25);
      P.push(q);
      N.push(new V3().addScaledVector(U, ca).addScaledVector(S, sa).multiplyScalar(cap).addScaledVector(T, 1 - cap).normalize());
      nail.push(t > 0.8 && t < 0.985 && ca > 0.55 ? sm(0.55, 0.8, ca) * sm(0.8, 0.86, t) : 0);
    }
  }
  const g = gridGeo({ P, N, W, H: n + 1 });
  g.setAttribute('nail', new THREE.BufferAttribute(new Float32Array(nail), 1));
  g.userData.paint = 'hand';
  return g;
}
function handParts(s) {
  const out = {};
  const back = [s, 0, 0]; // the back of the hand faces +x * s
  for (const [shape, [c1, c2, th]] of Object.entries(HAND_SHAPES)) {
    const list = [];
    // the palm: rounded, flatter toward the knuckles, the heel of the thumb full on the palm side,
    // the knuckles standing a little on the back
    list.push({ mat: 'hand', geo: () => {
      const g = surface((u, y, o) => {
        const t = -y / 0.1, w = mix(0.0215, 0.0415, sm(0.02, 0.62, t)) * (t > 0.92 ? Math.sqrt(Math.max(0.15, 1 - ((t - 0.92) / 0.14) ** 2)) : 1);
        const thick = (t < 0.18 ? mix(0.0145, 0.017, sm(-0.1, 0.18, t)) : mix(0.017, 0.0125, sm(0.18, 0.9, t))) * (t > 0.95 ? Math.max(0.3, 1 - (t - 0.95) * 6) : 1);
        const uu = s > 0 ? u : -u, cu = Math.cos(uu), su = Math.sin(uu); // the left hand runs the other way round, so it faces out too
        let x = thick * spow(cu, 0.7), z = w * spow(su, 0.75);
        // palm side is -x*s: the thenar mound toward the thumb (-z), the hypothenar opposite
        if (cu < 0) {
          x -= 0.0075 * G(z + 0.022, t - 0.35, 0.014, 0.22) * -cu + 0.004 * G(z - 0.026, t - 0.45, 0.01, 0.25) * -cu;
        } else {
          for (const [fz, , , ] of FINGERS) x += 0.0028 * G(z - fz, t - 0.93, 0.006, 0.05) * cu;
        }
        return o.set(x * s, y, z);
      }, even(18, -PI, PI), even(12, -0.108, 0.012));
      g.setAttribute('nail', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      g.userData.paint = 'hand';
      return g;
    } });
    // the fingers: each bends at its three joints toward the palm
    FINGERS.forEach(([fz, fy, len, r], i) => {
      const spread = (i - 1.5) * (shape === 'open' ? 0.09 : shape === 'grip' ? 0.01 : 0.035);
      const a1 = c1 * (1 + i * 0.08), a2 = c2 * (1 + i * 0.06), a3 = a2 * 0.72;
      const seg = [len * 0.45, len * 0.3, len * 0.25];
      const pts = [[0, fy + 0.012, fz]];
      let x = 0, y = fy, z = fz, a = 0;
      pts.push([x, y, z]);
      for (const [k, da] of [[0, a1], [1, a2], [2, a3]]) {
        a += da;
        x += -s * Math.sin(a) * seg[k]; y += -Math.cos(a) * seg[k] * Math.cos(spread); z += Math.sin(spread) * seg[k];
        pts.push([x, y, z]);
      }
      list.push({ mat: 'hand', geo: () => fingerGeo(pts, r * 1.07, r * 0.86, back) });
    });
    // the thumb: from the heel of the hand, forward and down, across the palm as it grips
    {
      const b = [-s * 0.006, -0.042, -0.033];
      const d1 = new V3(-s * (0.3 + th * 0.55), -0.8 + th * 0.1, -0.5 + th * 0.3).normalize();
      const p1 = [b[0] + d1.x * 0.03, b[1] + d1.y * 0.03, b[2] + d1.z * 0.03];
      const d2 = new V3(-s * (0.35 + th * 0.7), -0.88, -0.3 + th * 0.5).normalize();
      const p2 = [p1[0] + d2.x * 0.03, p1[1] + d2.y * 0.03, p1[2] + d2.z * 0.03];
      const d3 = new V3(-s * (0.4 + th * 0.8), -0.88, -0.15 + th * 0.55).normalize();
      const p3 = [p2[0] + d3.x * 0.026, p2[1] + d3.y * 0.026, p2[2] + d3.z * 0.026];
      list.push({ mat: 'hand', geo: () => fingerGeo([[-s * 0.002, -0.022, -0.022], b, p1, p2, p3], 0.0135, 0.0098, [s * 0.5, 0, -0.85]) });
    }
    out[shape] = list;
  }
  return out;
}

// ---------------------------------------------------------------- the detail maps
// Made with a canvas in the browser: a height map turned into a normal map, and an ORM map
// (red the occlusion, green the roughness) drawn alongside it. All tile.
function canvas(n) {
  if (typeof document !== 'undefined' && document.createElement) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(n, n);
  return null;
}
function tiled(ctx, n, fn) { for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { ctx.save(); ctx.translate(dx, dy); fn(ctx); ctx.restore(); } }
function normalFrom(hc, n, strength) {
  const h = hc.getContext('2d').getImageData(0, 0, n, n).data, out = canvas(n), g = out.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  const at = (x, y) => h[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * n + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
function blobs(ctx, n, count, rmin, rmax, colour) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * n, y = rnd() * n, r = rmin + rnd() * (rmax - rmin), sx = 0.6 + rnd() * 0.8, a = rnd() * PI;
    tiled(ctx, n, (c) => { c.translate(x, y); c.rotate(a); c.scale(sx, 1); const gr = c.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, colour(true)); gr.addColorStop(1, colour(false)); c.fillStyle = gr; c.fillRect(-r, -r, 2 * r, 2 * r); });
  }
}

/** Woven cloth: a twill weave, soft creases and wear. */
function fabricMaps(n = 512) {
  const hc = canvas(n), oc = canvas(n);
  if (!hc || !oc) return null;
  const h = hc.getContext('2d'), o = oc.getContext('2d');
  h.fillStyle = grey(128); h.fillRect(0, 0, n, n);
  o.fillStyle = 'rgb(255,232,0)'; o.fillRect(0, 0, n, n);
  for (let i = 0; i < 300; i++) {
    const x = rnd() * n, y = rnd() * n, len = 20 + rnd() * 110, w = 2 + rnd() * 7, a = (rnd() - 0.5) * 0.8, up = rnd() < 0.55;
    tiled(h, n, (c) => { c.translate(x, y); c.rotate(a); c.scale(len, w); const gr = c.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, up ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.24)'); gr.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); });
    if (!up) tiled(o, n, (c) => { c.translate(x, y); c.rotate(a); c.scale(len, w); c.fillStyle = 'rgba(200,245,0,0.2)'; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); });
  }
  blobs(o, n, 30, 20, 80, (inner) => (inner ? 'rgba(235,215,0,0.4)' : 'rgba(235,215,0,0)'));
  const img = h.getImageData(0, 0, n, n), d = img.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, k = ((x + (y >> 1)) & 3) < 2 ? 12 : -12, v = d[i] + k + (rnd() - 0.5) * 10;
    d[i] = d[i + 1] = d[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  h.putImageData(img, 0, 0);
  return { normal: texture(normalFrom(hc, n, 1.5)), orm: texture(oc) };
}
/** Leather: a pebbled grain, creases where it bends, scuffs and polish where it is handled. */
function leatherMaps(n = 512) {
  const hc = canvas(n), oc = canvas(n);
  if (!hc || !oc) return null;
  const h = hc.getContext('2d'), o = oc.getContext('2d');
  h.fillStyle = grey(140); h.fillRect(0, 0, n, n);
  o.fillStyle = 'rgb(255,150,0)'; o.fillRect(0, 0, n, n);
  // the grain: thousands of small soft pebbles with darker cracks between them
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * n, y = rnd() * n, r = 1.2 + rnd() * 2.2, v = 150 + rnd() * 50;
    tiled(h, n, (c) => { c.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},0.5)`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); });
  }
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * TAU, l = 2 + rnd() * 6;
    tiled(h, n, (c) => { c.strokeStyle = 'rgba(70,70,70,0.45)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); });
  }
  // creases: long soft folds across, rougher in their valleys
  for (let i = 0; i < 40; i++) {
    const x = rnd() * n, y = rnd() * n, len = 40 + rnd() * 160, a = (rnd() - 0.5) * 0.6;
    tiled(h, n, (c) => { c.translate(x, y); c.rotate(a); c.scale(len, 3 + rnd() * 4); const gr = c.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(40,40,40,0.5)'); gr.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); });
    tiled(o, n, (c) => { c.translate(x, y); c.rotate(a); c.scale(len, 4); c.fillStyle = 'rgba(200,200,0,0.4)'; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); });
  }
  // polish and scuffs
  blobs(o, n, 24, 30, 90, (inner) => (inner ? 'rgba(255,95,0,0.5)' : 'rgba(255,95,0,0)'));
  for (let i = 0; i < 160; i++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * TAU, l = 4 + rnd() * 30;
    tiled(o, n, (c) => { c.strokeStyle = 'rgba(230,215,0,0.6)'; c.lineWidth = 1 + rnd(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); });
    tiled(h, n, (c) => { c.strokeStyle = 'rgba(100,100,100,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); });
  }
  return { normal: texture(normalFrom(hc, n, 1.8)), orm: texture(oc) };
}
/** Skin: fine pores and the faintest creases; a little shinier in places. */
function skinMaps(n = 512) {
  const hc = canvas(n), oc = canvas(n);
  if (!hc || !oc) return null;
  const h = hc.getContext('2d'), o = oc.getContext('2d');
  h.fillStyle = grey(140); h.fillRect(0, 0, n, n);
  o.fillStyle = 'rgb(255,135,0)'; o.fillRect(0, 0, n, n);
  for (let i = 0; i < 14000; i++) {
    const x = rnd() * n, y = rnd() * n, r = 0.5 + rnd() * 0.9;
    tiled(h, n, (c) => { c.fillStyle = 'rgba(60,60,60,0.55)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); });
  }
  for (let i = 0; i < 500; i++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * TAU, l = 3 + rnd() * 10;
    tiled(h, n, (c) => { c.strokeStyle = 'rgba(90,90,90,0.35)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); });
  }
  blobs(o, n, 40, 20, 70, (inner) => (inner ? 'rgba(255,110,0,0.4)' : 'rgba(255,110,0,0)'));
  blobs(o, n, 30, 20, 70, (inner) => (inner ? 'rgba(255,165,0,0.4)' : 'rgba(255,165,0,0)'));
  return { normal: texture(normalFrom(hc, n, 1.1)), orm: texture(oc) };
}
/** Hair: fine strands running one way, with clumps. */
function hairMaps(n = 512) {
  const hc = canvas(n), oc = canvas(n);
  if (!hc || !oc) return null;
  const h = hc.getContext('2d'), o = oc.getContext('2d');
  h.fillStyle = grey(128); h.fillRect(0, 0, n, n);
  o.fillStyle = 'rgb(255,120,0)'; o.fillRect(0, 0, n, n);
  for (let i = 0; i < 5000; i++) {
    const x = rnd() * n, y = rnd() * n, l = 20 + rnd() * 60, bend = (rnd() - 0.5) * 10, v = rnd() < 0.5 ? 70 : 200;
    tiled(h, n, (c) => { c.strokeStyle = `rgba(${v},${v},${v},0.35)`; c.lineWidth = 0.6 + rnd() * 0.8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + bend, y + l / 2, x + bend * 0.5, y + l); c.stroke(); });
  }
  blobs(o, n, 40, 10, 40, (inner) => (inner ? 'rgba(180,90,0,0.5)' : 'rgba(180,90,0,0)'));
  return { normal: texture(normalFrom(hc, n, 2.2)), orm: texture(oc) };
}

// ---------------------------------------------------------------- the shared kit
// Built with the first inventor and freed with the last one.
let kit = null, users = 0;

/**
 * The inventor's fill and rim: the soft light a room's walls and air bounce back onto a person,
 * which a figure standing against a window or a lamp keeps even on the side away from it. Its
 * colour is the room's ambient (the game sets it with each room's light); it lifts his unlit side a
 * little and brightens his outline where the surface turns away from the camera. Zero turns it off.
 */
export const INVENTOR_FILL = { value: new THREE.Color(0.1, 0.095, 0.09) };
function withFill(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFill = INVENTOR_FILL;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uFill;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {
          float facing = saturate(dot(normal, geometryViewDir));
          float rim = pow(1.0 - facing, 3.0);
          reflectedLight.indirectDiffuse += uFill * diffuseColor.rgb * (1.0 + rim * 2.5);
        }`);
  };
  m.customProgramCacheKey = () => `inventor-fill-${m.name}`;
  return m;
}
/** The materials' class: physical (sheen, clear coat) for the picture; plain standard where draws are dear (Pi mode). */
const plain = () => isPi() && pi().merge;
const SHEEN_KEYS = ['sheen', 'sheenRoughness', 'sheenColor', 'clearcoat', 'clearcoatRoughness', 'specularIntensity'];
function physical(params) {
  if (!plain()) return new THREE.MeshPhysicalMaterial(params);
  const q = { ...params };
  for (const k of SHEEN_KEYS) delete q[k];
  return new THREE.MeshStandardMaterial(q);
}
function takeKit() {
  if (!kit) {
    seed = 18511851;
    const fm = fabricMaps(), lm = leatherMaps(), km = skinMaps(), hm = hairMaps();
    const maps = (m, ns, ao = 1) => (m ? { normalMap: m.normal, normalScale: new THREE.Vector2(ns, ns), roughnessMap: m.orm, aoMap: m.orm, aoMapIntensity: ao } : {});
    const named = (name, m) => { m.name = name; return withFill(m); };
    const mat = {
      skin: named('skin', physical({ color: 0xffffff, vertexColors: true, roughness: km ? 1 : 0.55, metalness: 0, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xff8a6a), specularIntensity: 0.55, ...maps(km, 0.32, 0.6) })),
      hair: named('hair', physical({ color: 0xffffff, vertexColors: true, roughness: hm ? 1.15 : 0.75, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x5a4636), ...maps(hm, 1.0, 1.0) })),
      eye: named('eye', physical({ color: 0xffffff, vertexColors: true, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 })),
      fabric: named('fabric', physical({ color: 0xffffff, vertexColors: true, roughness: fm ? 1 : 0.9, metalness: 0, sheen: 0.45, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x605a50), ...maps(fm, 0.5, 0.9) })),
      leather: named('leather', physical({ color: 0xffffff, vertexColors: true, roughness: lm ? 1.1 : 0.6, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.5, ...maps(lm, 0.7, 0.8) })),
      metal: named('metal', new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, metalness: 1 })),
    };
    const geo = {};
    seed = 4242;
    const body = bodyParts();
    for (const bone in body) {
      if (bone.startsWith('hand')) { geo[bone] = {}; for (const shape in body[bone]) geo[bone][shape] = bake(body[bone][shape], 0.6); }
      else geo[bone] = bake(body[bone], DIRT[bone] ?? 0.5);
    }
    // The head is baked on its own so the face is painted as a face.
    const hp = headParts();
    hp[0].geo().userData.isFace = true;
    geo.head = bake(hp, 0.2);
    for (const m in geo.head) geo.head[m].scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE);
    kit = { mat, geo, maps: [fm, lm, km, hm], aprons: new Map() };
  }
  users++;
  return kit;
}
const DIRT = { hips: 0.7, apron: 0.9, torso: 0.4, chest: 0.3, head: 0, armL: 0.4, armR: 0.4, foreL: 0.4, foreR: 0.4, thighL: 0.8, thighR: 0.8, shinL: 1.1, shinR: 1.1, footL: 1.2, footR: 1.2 };
function apronMaterial(k, colour) {
  const key = new THREE.Color(colour).getHexString();
  if (!k.aprons.has(key)) {
    const lm = k.maps[1];
    const m = physical({
      color: new THREE.Color(colour), vertexColors: true, roughness: lm ? 1.05 : 0.62, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.45, sheen: 0.2, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x3a2a1a),
      ...(lm ? { normalMap: lm.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: lm.orm, aoMap: lm.orm, aoMapIntensity: 0.8 } : {}),
    });
    m.name = 'apron';
    withFill(m);
    k.aprons.set(key, m);
  }
  return k.aprons.get(key);
}
function giveKit() {
  if (--users > 0 || !kit) return;
  for (const b in kit.geo) for (const m in kit.geo[b]) {
    const v = kit.geo[b][m];
    if (v.isBufferGeometry) v.dispose(); else for (const k2 in v) v[k2].dispose();
  }
  for (const m of Object.values(kit.mat)) m.dispose();
  for (const m of kit.aprons.values()) m.dispose();
  for (const set of kit.maps) if (set) { set.normal.dispose(); set.orm.dispose(); }
  kit = null;
}

const NAMES = { head: { skin: 'face', hair: 'hair', eye: 'eyes' }, hips: { leather: 'belt' } };
function buildRig(k, apron) {
  const root = new THREE.Group(), bones = {}, list = [], shapes = {};
  for (const [name, parent, x, y, z] of BONES) {
    const g = new THREE.Group();
    g.name = name; g.position.set(x, y, z);
    g.matrixAutoUpdate = false;
    (parent ? bones[parent] : root).add(g);
    bones[name] = g; list.push(g);
    const byMat = k.geo[name];
    const add = (geo, m, into) => {
      const mesh = new THREE.Mesh(geo, m === 'apron' ? apron : k.mat[m]);
      mesh.name = NAMES[name]?.[m] ?? (m === 'apron' ? 'apron' : `${name}-${m}`);
      mesh.castShadow = true;
      into.add(mesh);
      return mesh;
    };
    if (name.startsWith('hand')) {
      shapes[name] = {};
      for (const shape in byMat) for (const m in byMat[shape]) { const mesh = add(byMat[shape][m], m, g); mesh.name = `${name}-${shape}`; mesh.visible = shape === 'relaxed'; shapes[name][shape] = mesh; }
    } else for (const m in byMat) add(byMat[m], m, g);
  }
  // The groups for the hands are named for the hand points the tests and the game look for.
  return { root, bones, list, shapes };
}

/**
 * The rig's body pieces merged into one skinned mesh a material (the hands, whose shapes are swapped,
 * stay as they are): the vertices are weighted wholly to the bone they were on, so the picture is the
 * same and the thirty-odd draws are about seven. Returns {meshes, geometries} to free.
 */
function mergeRig(rig, into) {
  const rest = new Map(), restW = [];
  BONES.forEach(([name, parent, x, y, z], i) => {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (parent) m.premultiply(rest.get(parent));
    rest.set(name, m); restW.push(m);
  });
  const by = new Map();
  rig.list.forEach((bone, i) => {
    if (bone.name.startsWith('hand')) return;
    for (const mesh of [...bone.children]) {
      if (!mesh.isMesh) continue;
      bone.remove(mesh);
      if (!by.has(mesh.material)) by.set(mesh.material, { name: mesh.name, parts: [] });
      by.get(mesh.material).parts.push({ geo: mesh.geometry, bone: i, name: mesh.name });
    }
  });
  const skeleton = new THREE.Skeleton(rig.list, restW.map((m) => m.clone().invert()));
  const meshes = [], geometries = [];
  for (const [material, { parts }] of by) {
    const gs = parts.map(({ geo, bone }) => {
      const g = geo.clone();
      g.applyMatrix4(restW[bone]);
      const n = g.attributes.position.count, idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) { idx[v * 4] = bone; wt[v * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
      return g;
    });
    const geo = mergeGeometries(gs, false);
    for (const g of gs) g.dispose();
    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.name = `body-${material.name}`;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // he is where the camera is, and his bounds are his rest pose's
    mesh.bind(skeleton, new THREE.Matrix4());
    into.add(mesh);
    meshes.push(mesh); geometries.push(geo);
  }
  return { meshes, geometries, skeleton };
}

// ---------------------------------------------------------------- the builder
export function inventor({ apron = APRON, merge = plain() } = {}) {
  const k = takeKit();
  const rig = buildRig(k, apronMaterial(k, apron));
  const b = rig.bones;
  const point = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); return o; };
  // The palms: where a held thing sits (the game parents it to handR).
  const points = {
    handR: point('handR', b.handR, -0.022, -0.075, -0.01),
    handL: point('handL', b.handL, 0.022, -0.075, -0.01),
    head: point('head', b.head, 0, (EYE_Y + 0.01) * HEAD_SCALE, 0),
  };
  const root = new THREE.Group();
  root.name = 'inventor';
  root.add(rig.root);
  const skinned = merge ? mergeRig(rig, root) : null;
  root.userData.points = points;
  root.userData.kind = 'inventor';
  const state = { b, list: rig.list, shapes: rig.shapes };
  const setPose = (action, t, stride) => poseInventor(state, action, t, stride);
  setPose('idle', 0);
  let gone = false;
  return {
    object3D: root,
    setPose,
    dispose() {
      if (gone) return;
      gone = true;
      root.removeFromParent();
      if (skinned) { for (const g of skinned.geometries) g.dispose(); skinned.skeleton.dispose(); }
      giveKit();
    },
  };
}

// ---------------------------------------------------------------- posing
// Each call fills six numbers a bone (turns about x, y and z, then where it sits) in a typed
// array, writes each bone's matrix once, then solves each arm for its hand's target (in the
// chest's space). Nothing is allocated.
const NB = BONES.length;
const IDX = Object.fromEntries(BONES.map((b, i) => [b[0], i * 6]));
const { hips: HIPS, apron: APR, torso: TORSO, chest: CHEST, head: HEAD, armL: ARML, armR: ARMR, handL: HANDL, handR: HANDR, thighL: THL, shinL: SHL, footL: FTL, thighR: THR, shinR: SHR, footR: FTR } = IDX;
const X = 0, Y = 1, Z = 2, PX = 3, PY = 4, PZ = 5;
const Q = new Float64Array(NB * 6);
const W = new Float64Array(4); // 0 the moment, 1 the stride's turn
const L = new Float64Array(3), R = new Float64Array(3), S3 = new Float64Array(4);
let shapeL = 'relaxed', shapeR = 'relaxed';
const POLE_R = new V3(0.5, -0.8, 0.35), POLE_L = new V3(-0.5, -0.8, 0.35);
const _v = new V3(), _w = new V3(), _u = new V3(), _E = new V3(), _d = new V3(), _S = new V3();
const _qi = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qh = new THREE.Quaternion();
const QA = new THREE.Quaternion(), QF = new THREE.Quaternion();
const DOWN = new V3(0, -1, 0), ONE = new V3(1, 1, 1), ELBOW = new V3(0, -UPPER, 0), WRIST = new V3(0, -FORE, 0);

// Lay an arm from shoulder _S so its wrist reaches T (in the chest's space), the elbow drawn
// toward the pole: the upper arm's turn is left in QA, the forearm's in QF.
function reach(T, pole) {
  const S = _S;
  _u.set(T[0] - S.x, T[1] - S.y, T[2] - S.z);
  let d = _u.length();
  _u.multiplyScalar(1 / (d || 1));
  d = Math.min(Math.max(d, Math.abs(UPPER - FORE) + 1e-3), UPPER + FORE - 1e-3);
  const c = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  _w.copy(pole);
  _w.addScaledVector(_u, -_w.dot(_u)).normalize();
  _E.copy(S).addScaledVector(_u, UPPER * c).addScaledVector(_w, UPPER * s);
  _d.subVectors(_E, S).normalize();
  QA.setFromUnitVectors(DOWN, _d);
  _v.copy(S).addScaledVector(_u, d).sub(_E).normalize();
  _qi.copy(QA).invert();
  QF.setFromUnitVectors(DOWN, _v.applyQuaternion(_qi));
}
function place(g, p, q) { g.matrix.compose(p, q, ONE); g.matrixWorldNeedsUpdate = true; }
const setT = (T, x, y, z) => { T[0] = x; T[1] = y; T[2] = z; };

// The stride (S3: phase, swing, knee bend, knee lift), as Boarding Party's clone walks: the left
// leg swings forward while sin(phase) > 0; the pelvis rides over the planted leg.
function legs() {
  const p = S3[0], amp = S3[1], bend = S3[2], lift = S3[3];
  const kL = Math.max(0, Math.cos(p)), kR = Math.max(0, -Math.cos(p));
  Q[THL + X] += amp * Math.sin(p);
  Q[THR + X] -= amp * Math.sin(p);
  Q[SHL + X] -= lift + bend * kL * kL;
  Q[SHR + X] -= lift + bend * kR * kR;
  Q[FTL + X] -= Q[THL + X] + Q[SHL + X] + Q[HIPS + X];
  Q[FTR + X] -= Q[THR + X] + Q[SHR + X] + Q[HIPS + X];
}
function shift(sway, roll, turn) {
  const p = S3[0], c = Math.cos(p), s = Math.sin(p);
  Q[HIPS + PX] += sway * c;
  Q[HIPS + Z] += roll * c;
  Q[THL + Z] -= roll * c; Q[THR + Z] -= roll * c;
  Q[TORSO + Z] -= 0.6 * roll * c; Q[CHEST + Z] -= 0.4 * roll * c;
  Q[HIPS + Y] -= turn * s;
  Q[TORSO + Y] += 0.55 * turn * s; Q[CHEST + Y] += 0.45 * turn * s;
}
// Weight on the right leg, the left a little forward and out: a relaxed stand.
function stance(c) {
  Q[HIPS + PX] += 0.012 * c;
  Q[HIPS + Z] = 0.03 * c;
  Q[THL + X] = 0.08 * c; Q[THL + Z] = -0.06 * c; Q[SHL + X] = -0.1 * c; Q[FTL + Y] = -0.15 * c; Q[FTL + X] = 0.02 * c;
  Q[THR + Z] = -0.03 * c; Q[FTR + Y] = 0.08 * c;
  Q[TORSO + Z] = -0.02 * c; Q[CHEST + Z] = -0.012 * c;
}
// A bench stance: feet apart, leaning a little over the work.
function atBench(lean) {
  Q[THL + Z] = -0.05; Q[THR + Z] = 0.05; Q[FTL + Z] = 0.05; Q[FTR + Z] = -0.05;
  Q[HIPS + X] = -0.1 * lean; Q[THL + X] = 0.1 * lean; Q[THR + X] = 0.1 * lean;
  Q[TORSO + X] = -0.16 * lean; Q[CHEST + X] = -0.1 * lean; Q[HEAD + X] = 0.4 * lean;
}
// Arms hanging, swinging by `sw` (forward on the right while sw > 0).
function hang(sw, bend = 0) {
  setT(R, 0.205, -0.33 + 0.05 * Math.abs(sw) + bend * 0.12, -0.03 - 0.17 * sw - bend * 0.12);
  setT(L, -0.205, -0.33 + 0.05 * Math.abs(sw) + bend * 0.12, -0.03 + 0.17 * sw - bend * 0.12);
}

function idle() {
  const t = W[0], b = Math.sin(t * 1.4), w = Math.sin(t * 0.29);
  stance(1);
  Q[HIPS + PX] += 0.008 * w; Q[HIPS + Z] += 0.012 * w;
  Q[CHEST + X] = 0.012 * b; Q[TORSO + X] = -0.02;
  Q[HEAD + Y] = 0.18 * Math.sin(t * 0.33) + 0.05 * Math.sin(t * 0.91); Q[HEAD + X] = 0.04 * Math.sin(t * 0.5) - 0.02;
  hang(0.03 * Math.sin(t * 0.7));
  R[1] += 0.004 * b; L[1] += 0.004 * b;
}
function walk() {
  const p = (W[0] / 1.1) * TAU, s = Math.sin(p);
  S3[0] = p; S3[1] = 0.42; S3[2] = 0.85; S3[3] = 0.05; legs();
  shift(0.018, 0.045, 0.1);
  Q[HIPS + PY] += 0.008 - 0.026 * s * s;
  Q[TORSO + X] = -0.03;
  Q[HEAD + X] = 0.015 * Math.cos(2 * p);
  hang(s * 0.9);
}
function run() {
  const p = (W[0] / 0.7) * TAU, s = Math.sin(p);
  Q[HIPS + X] = -0.16;
  Q[THL + X] = 0.16; Q[THR + X] = 0.16;
  S3[0] = p; S3[1] = 0.7; S3[2] = 1.2; S3[3] = 0.2; legs();
  shift(0.025, 0.05, 0.16);
  Q[HIPS + PY] += -0.05 + 0.055 * Math.abs(s);
  Q[TORSO + X] = -0.08; Q[HEAD + X] = 0.2;
  hang(s * 1.1, 1);
  shapeR = shapeL = 'grip';
}
// Reaching out over a bench with the right hand; the left hand rests on the bench's edge.
function reachOut() {
  const u = sm(0, 0.5, W[0]);
  atBench(u);
  setT(R, mix(0.205, 0.1, u), mix(-0.33, -0.17, u), mix(-0.03, -0.52, u));
  setT(L, mix(-0.205, -0.2, u), mix(-0.33, -0.4, u), mix(-0.03, -0.3, u));
  shapeR = u > 0.5 ? 'open' : 'relaxed';
}
// Holding something in both hands in front, at the waist.
function holding() {
  const u = sm(0, 0.4, W[0]), b = Math.sin(W[0] * 1.4);
  stance(0.5);
  Q[TORSO + X] = -0.04 * u; Q[HEAD + X] = 0.2 * u;
  setT(R, mix(0.205, 0.075, u), mix(-0.33, -0.2 + 0.003 * b, u), mix(-0.03, -0.3, u));
  setT(L, mix(-0.205, -0.075, u), mix(-0.33, -0.2 + 0.003 * b, u), mix(-0.03, -0.3, u));
  shapeR = shapeL = u > 0.5 ? 'grip' : 'relaxed';
}
// Setting something down on the bench and letting go.
function placing() {
  const t = W[0], down = sm(0, 0.5, t), up = sm(0.65, 1.1, t);
  atBench(down * (1 - 0.5 * up));
  setT(R, 0.1, mix(-0.2, -0.4, down) + 0.12 * up, mix(-0.3, -0.45, down) + 0.1 * up);
  setT(L, mix(-0.075, -0.2, down), mix(-0.2, -0.38, down), mix(-0.3, -0.32, down));
  shapeR = t < 0.55 ? 'grip' : 'open';
}
// Turning a handle or a knob before him: the wrist rolls to and fro.
function turning() {
  const t = W[0];
  atBench(sm(0, 0.4, t));
  setT(R, 0.09, -0.3, -0.42);
  setT(L, -0.2, -0.38, -0.3);
  Q[HANDR + Y] = 0.9 * Math.sin(t * 2.4);
  shapeR = 'grip';
}
// Pouring from a vessel in the right hand; the left steadies the glass below.
function pouring() {
  const t = W[0], u = sm(0, 0.5, t), tip = sm(0.4, 1.4, t);
  atBench(u * 0.8);
  setT(R, 0.11, mix(-0.3, -0.14, u), mix(-0.1, -0.36, u));
  setT(L, mix(-0.2, -0.04, u), mix(-0.33, -0.33, u), mix(-0.03, -0.4, u));
  Q[HANDR + Y] = -1.3 * tip;
  shapeR = shapeL = 'grip';
}
// Turning a crank: the right hand round a circle across his front.
function cranking() {
  const t = W[0], a = (t / 1.4) * TAU;
  atBench(0.6);
  setT(R, 0.17, -0.32 + 0.13 * Math.sin(a), -0.42 - 0.13 * Math.cos(a));
  setT(L, -0.2, -0.36, -0.28);
  Q[TORSO + X] += 0.04 * Math.sin(a); Q[HIPS + PZ] += 0.015 * Math.sin(a);
  shapeR = 'grip';
}
// Hammering: the right arm rises and strikes; the left hand holds the work.
function hammering() {
  const t = W[0] % 0.9, up = sm(0, 0.5, t), strike = sm(0.55, 0.68, t), back = sm(0.7, 0.9, t);
  const k = up * (1 - strike) + 0 * back;
  atBench(0.8);
  setT(R, 0.15, mix(-0.4, 0.06, k), mix(-0.42, -0.18, k));
  setT(L, -0.08, -0.4, -0.42);
  Q[CHEST + X] += -0.05 * strike * (1 - back); Q[CHEST + Y] = -0.08 * k;
  shapeR = 'grip';
}
// Cheering: both arms thrown up, pumping, the head up.
function cheering() {
  const t = W[0], u = sm(0, 0.35, t), pump = Math.sin(Math.max(0, t - 0.35) * 7) * sm(0.35, 0.6, t);
  stance(0.5);
  Q[HEAD + X] = -0.25 * u; Q[CHEST + X] = 0.08 * u;
  setT(R, mix(0.205, 0.27, u), mix(-0.33, 0.6 + 0.04 * pump, u), mix(-0.03, -0.06, u));
  setT(L, mix(-0.205, -0.27, u), mix(-0.33, 0.6 - 0.04 * pump, u), mix(-0.03, -0.06, u));
  shapeR = shapeL = u > 0.6 ? 'grip' : 'relaxed';
}
const ACTIONS = { idle, walk, run, reach: reachOut, hold: holding, place: placing, turn: turning, pour: pouring, crank: cranking, hammer: hammering, cheer: cheering };

function reset() {
  for (let i = 0; i < NB; i++) {
    const o = i * 6;
    Q[o] = 0; Q[o + 1] = 0; Q[o + 2] = 0;
    Q[o + 3] = REST[i * 3]; Q[o + 4] = REST[i * 3 + 1]; Q[o + 5] = REST[i * 3 + 2];
  }
  shapeL = shapeR = 'relaxed';
}

function finish(st) {
  const b = st.b, list = st.list;
  // The apron's skirt swings forward with whichever knee is further forward, and back a little.
  Q[APR + X] = Math.max(0, Q[THL + X], Q[THR + X]) * 0.75 + Math.min(0, Q[THL + X], Q[THR + X]) * 0.1 - Q[HIPS + X] * 0.6;
  for (let i = 0; i < NB; i++) {
    const o = i * 6;
    _qt.setFromEuler(_e.set(Q[o], Q[o + 1], Q[o + 2], 'XYZ'));
    place(list[i], _p.set(Q[o + 3], Q[o + 4], Q[o + 5]), _qt);
  }
  // The arms, solved for their hands; the hands keep their own turn on top.
  _S.set(Q[ARML + PX], Q[ARML + PY], Q[ARML + PZ]);
  reach(L, POLE_L);
  place(b.armL, _S, QA); place(b.foreL, ELBOW, QF);
  _qh.setFromEuler(_e.set(Q[HANDL + X], Q[HANDL + Y], Q[HANDL + Z], 'XYZ'));
  place(b.handL, WRIST, _qh);
  _S.set(Q[ARMR + PX], Q[ARMR + PY], Q[ARMR + PZ]);
  reach(R, POLE_R);
  place(b.armR, _S, QA); place(b.foreR, ELBOW, QF);
  _qh.setFromEuler(_e.set(Q[HANDR + X], Q[HANDR + Y], Q[HANDR + Z], 'XYZ'));
  place(b.handR, WRIST, _qh);
  const sh = st.shapes;
  for (const k in sh.handL) sh.handL[k].visible = k === shapeL;
  for (const k in sh.handR) sh.handR[k].visible = k === shapeR;
}

function poseInventor(st, action, t, stride) {
  reset();
  W[0] = t >= 0 ? t : 0;
  W[1] = stride || 0;
  (ACTIONS[action] || idle)();
  if (W[1] && (action === 'walk' || action === 'run')) { Q[HIPS + Y] += W[1]; Q[TORSO + Y] -= W[1]; }
  finish(st);
}
