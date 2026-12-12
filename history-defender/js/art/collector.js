// The Collectors and the Curator, built to the art interface: collector(rank) returns
// { object3D (LOD), setPose(action, t, stride), setShield(up), setFlash(k), dispose(), userData }.
//
// THE DESIGN (our own): thieves from the far future, made to look wrong in every century they rob.
// A Collector wears a sleek, close, near-black suit with no seam left unlit: thin cold-violet trim
// runs down the outside of each limb, in a V from the collar to the belt, down the spine, and in
// rings at the collar, the belt, the cuffs and the boot tops. The head is a smooth cowl with a
// glossy oval mask and no face at all, only one mark of light that tells the rank:
//   - grunt:   one upright line.
//   - sneak:   a broken ring; a slighter, shorter figure that stoops as it goes.
//   - heavy:   one wide bar; a broad, tall figure with smooth shoulder caps, carrying a tall curved
//              shield of dark glass on its left arm (setShield drops it to the side).
//   - curator: a full halo round the mask; tall and narrow, in a long coat split front and back
//              with a standing collar, a catalogue slate in the left hand.
// Their weapon is a slim stun lance: a tapered dark rod with two grips, two tines and a lit needle.
// Stunned (flashOut), a Collector whites out from the trim, then all over, thins to a line and is
// gone: sent back to its own time, unhurt.
//
// HOW IT IS MADE (the rig and plate technique of Boarding Party's clone; none of its shapes)
// - The body is smooth skins: rings of an elliptic column round each bone, closed at both ends.
//   Trim, mask, coat and shield are plates laid over the same surfaces by panel(), so a seam's
//   light hugs the limb it runs down. Nothing is textured: paint is vertex colour.
// - A small rig of groups (hips, torso, chest, head, arms, legs, the lance, the off-hand thing and
//   the two coat tails). Every piece on one bone in one material is merged into one geometry,
//   built once for each rank and shared by every Collector of that rank; freed with the last one.
// - Materials are each Collector's own (four small ones), so one can white out alone.
// - object3D is a THREE.LOD: the full figure near, a plain one beyond LOD_DISTANCE[rank] metres.
//   Both are posed together. Inside each level is a 'body' group that carries the rank's scale and
//   is what is hidden when the figure is gone (the LOD shows and hides the levels themselves).
// - setPose(action, t, stride): t is seconds since the action began; idle, walk, run and aim
//   loop; fire repeats every TIMING.fire; hit, flashOut, blink and escape play once (TIMING);
//   brace, summon and captured ease in and hold. stride (radians) turns the legs to step the way
//   the body moves while the chest stays on its aim. It allocates nothing.
// - The hands are solved onto what they hold, so the lance can be carried, levelled and raised.
// - A Collector stands on the ground at the origin, facing -z, its right hand at +x, a metre a
//   unit. userData.points: muzzle (the lance's needle), head (the middle of the mask's cowl),
//   chest, and on the heavy shield (the middle of the glass).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatSkin, dropCache } from './flat-skin.js';
import { pi } from '../render/pi.js';

export const COLLECTOR_RANKS = Object.freeze(['grunt', 'sneak', 'heavy', 'curator']);
const COMMON = ['idle', 'walk', 'run', 'aim', 'fire', 'hit', 'flashOut'];
export const COLLECTOR_ACTIONS = Object.freeze({
  grunt: Object.freeze([...COMMON]),
  sneak: Object.freeze([...COMMON]),
  heavy: Object.freeze([...COMMON, 'brace']),
  curator: Object.freeze([...COMMON, 'blink', 'summon', 'escape', 'captured']),
});
export const TIMING = Object.freeze({ fire: 0.4, hit: 0.4, flashOut: 0.6, blink: 0.5, escape: 1.6 });
export const LOD_DISTANCE = Object.freeze({ grunt: 28, sneak: 28, heavy: 36, curator: 45 });
/** The trim's light: a cold violet. */
export const TRIM = 0x7a44ff;

const GLOW = 1.9;   // the trim's emissive strength, standing
// tall: metres, standing idle (the fight's body heights); top: the same before scaling; sh, hip:
// half the width at the shoulders and the hips; g: girth; head: the cowl's girth.
const RANK = {
  grunt: { tall: 1.85, top: 1.7913, sh: 0.178, hip: 0.088, g: 1.0, head: 1.0 },
  sneak: { tall: 1.8, top: 1.788, sh: 0.162, hip: 0.082, g: 0.9, head: 0.97 },
  heavy: { tall: 2.0, top: 1.7878, sh: 0.23, hip: 0.105, g: 1.24, head: 1.06 },
  curator: { tall: 2.0, top: 1.7948, sh: 0.172, hip: 0.086, g: 0.93, head: 0.98 },
};

const PI = Math.PI, TAU = PI * 2;
const sm = (a, b, x) => { let u = (x - a) / (b - a); u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const V3 = THREE.Vector3;

// ---------------------------------------------------------------- surfaces
// A surface maps (u, v) to a point; its outward side is the one cross(dS/dv, dS/du) points to.
function table(rows, v, k) {
  if (v <= rows[0][0]) return rows[0][k];
  for (let i = 1; i < rows.length; i++) {
    if (v <= rows[i][0]) { const a = rows[i - 1], b = rows[i]; return a[k] + ((b[k] - a[k]) * (v - a[0])) / (b[0] - a[0] || 1); }
  }
  return rows[rows.length - 1][k];
}
// An upright elliptic column: u the angle round it (0 in front, at -z; PI/2 at +x), v the height;
// rows [y, rx, rz, cx, cz] give its radii and its middle at each height. `out` stands it off.
const col = (rows, out = 0) => (u, v, o) => o.set(table(rows, v, 3) + (table(rows, v, 1) + out) * Math.sin(u), v, table(rows, v, 4) - (table(rows, v, 2) + out) * Math.cos(u));
// An ellipsoid by azimuth u (0 in front, PI/2 at +x) and elevation v.
const dome = (c, r) => (u, v, o) => o.set(c[0] + r[0] * Math.cos(v) * Math.sin(u), c[1] + r[1] * Math.sin(v), c[2] - r[2] * Math.cos(v) * Math.cos(u));

// A closed skin round a column: one ring of nu points at each row, a fan closing each end.
function skin(rows, nu) {
  const n = rows.length, pos = [], idx = [];
  for (const [y, rx, rz, cx, cz] of rows) for (let i = 0; i < nu; i++) { const u = (i / nu) * TAU; pos.push(cx + rx * Math.sin(u), y, cz - rz * Math.cos(u)); }
  const lo = n * nu, hi = lo + 1, top = (n - 1) * nu;
  pos.push(rows[0][3], rows[0][0], rows[0][4], rows[n - 1][3], rows[n - 1][0], rows[n - 1][4]);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu;
    idx.push(a, c, b, b, c, d);
  }
  for (let i = 0; i < nu; i++) { const k = (i + 1) % nu; idx.push(lo, i, k, hi, top + k, top + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A plate over a surface (after Boarding Party's panel()): rows [v, uFrom, uTo] outline it (v
// rising), nu x nv the grid, t its thickness, c the chamfer round its face, sink how far its wall
// goes below the surface. A 'zone' attribute marks the face (0), the chamfer (1) and the wall (2).
function panel(surf, rows, o = {}) {
  const nu = o.nu ?? 3, nv = o.nv ?? 2, t = o.t ?? 0.006, c = o.c ?? 0, sink = o.sink ?? 0.003;
  const W = nu + 1, H = nv + 1, n = W * H;
  const v0 = rows[0][0], v1 = rows[rows.length - 1][0];
  const S = [], N = [], a = new V3(), b = new V3(), du = new V3(), dv = new V3(), e = 1e-4;
  for (let j = 0; j < H; j++) {
    const v = v0 + ((v1 - v0) * j) / nv, uL = table(rows, v, 1), uR = table(rows, v, 2);
    for (let i = 0; i < W; i++) {
      const u = uL + ((uR - uL) * i) / nu;
      const p = surf(u, v, new V3());
      surf(u + e, v, a); surf(u - e, v, b); du.subVectors(a, b);
      surf(u, v + e, a); surf(u, v - e, b); dv.subVectors(a, b);
      const nn = new V3().crossVectors(dv, du);
      if (nn.lengthSq() < 1e-24) nn.copy(N[N.length - 1] ?? new V3(0, 1, 0));
      S.push(p); N.push(nn.normalize());
    }
  }
  const per = [];
  for (let i = 0; i < W; i++) per.push(i);
  for (let j = 1; j < H; j++) per.push(j * W + nu);
  for (let i = nu - 1; i >= 0; i--) per.push(nv * W + i);
  for (let j = nv - 1; j >= 1; j--) per.push(j * W);
  const P = per.length, rings = c > 0 ? 4 : 2, total = n + rings * P;
  const pos = new Float32Array(total * 3), zone = new Float32Array(total);
  const put = (k, p, z) => { pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; zone[k] = z; };
  const q = new V3(), O = new V3(), T = new V3();
  for (let k = 0; k < n; k++) put(k, q.copy(S[k]).addScaledVector(N[k], t), 0);
  for (let k = 0; k < P; k++) {
    const g = per[k], s = S[g], nn = N[g];
    T.subVectors(S[per[(k + 1) % P]], S[per[(k + P - 1) % P]]);
    O.crossVectors(nn, T).normalize();
    if (c > 0) {
      put(n + k, q.copy(s).addScaledVector(nn, t), 1);
      put(n + P + k, q.copy(s).addScaledVector(O, c).addScaledVector(nn, t - c), 1);
      put(n + 2 * P + k, q, 2);
      put(n + 3 * P + k, q.copy(s).addScaledVector(O, c).addScaledVector(nn, -sink), 2);
    } else {
      put(n + k, q.copy(s).addScaledVector(nn, t), 2);
      put(n + P + k, q.copy(s).addScaledVector(nn, -sink), 2);
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a0 = j * W + i, b0 = a0 + 1, c0 = a0 + W, d0 = c0 + 1;
    idx.push(a0, d0, b0, a0, c0, d0);
  }
  const strip = (X, Y) => { for (let k = 0; k < P; k++) { const k1 = (k + 1) % P; idx.push(X + k, X + k1, Y + k1, X + k, Y + k1, Y + k); } };
  if (c > 0) { strip(n, n + P); strip(n + 2 * P, n + 3 * P); } else strip(n, n + P);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('zone', new THREE.BufferAttribute(zone, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
// The same plate with a lining: a second face turned the other way, for cloth seen from inside.
function lined(g) {
  const back = g.clone(), ix = back.index.array;
  for (let i = 0; i < ix.length; i += 3) { const k = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = k; }
  back.computeVertexNormals();
  const both = mergeGeometries([g, back], false);
  g.dispose(); back.dispose();
  return both;
}
// A flat ribbon of light on a surface, along part of an ellipse in (u, v) about (cu, cv):
// a from a0 to a1 (0 at the top, turning towards +u), half-width w as a share of the radius.
function arc(surf, cu, cv, ru, rv, w, a0, a1, n) {
  const pos = [], idx = [], p = new V3();
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    for (const s of [1 - w, 1 + w]) { surf(cu + ru * s * Math.sin(a), cv + rv * s * Math.cos(a), p); pos.push(p.x, p.y, p.z); }
  }
  for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const box = (w, h, d) => () => new THREE.BoxGeometry(w, h, d);
const ball = (w, h) => () => new THREE.SphereGeometry(1, w, h);
const cap = (w, h) => () => new THREE.SphereGeometry(1, w, h, 0, TAU, 0, PI * 0.56);
const lathe = (pts, seg) => () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const P = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => ({ mat, geo, x, y, z, rx, ry, rz, sx, sy, sz });

// ---------------------------------------------------------------- paint
// Paints that share a material are told apart by vertex colour.
const MAT_OF = { suit: 'suit', cloth: 'suit', shell: 'shell', trim: 'trim', glass: 'glass' };
const PAINT = { suit: 0x15161b, cloth: 0x1d1f27, shell: 0x07070a, trim: 0xffffff, glass: 0xffffff };
const _c = new THREE.Color();
function paint(g, key) {
  const nor = g.attributes.normal, zone = g.attributes.zone, n = g.attributes.position.count, colour = new Float32Array(n * 3);
  _c.setHex(PAINT[key]);
  const dark = key === 'suit' || key === 'cloth' || key === 'shell';
  for (let i = 0; i < n; i++) {
    const k = dark ? (1 + 0.3 * Math.min(0, nor.getY(i))) * (zone && zone.getX(i) === 1 ? 1.5 : 1) : 1;
    colour[i * 3] = _c.r * k; colour[i * 3 + 1] = _c.g * k; colour[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
/** One bone's parts, merged into one geometry a material: {suit, trim, shell, glass}. */
function bake(parts) {
  const out = {};
  for (const p of parts) {
    let g = p.geo();
    _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.rx, p.ry, p.rz, 'XYZ')), _s.set(p.sx, p.sy, p.sz));
    g.applyMatrix4(_m);
    if (g.index) { const f = g.toNonIndexed(); g.dispose(); g = f; }
    paint(g, p.mat);
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'color') g.deleteAttribute(a);
    (out[MAT_OF[p.mat]] ??= []).push(g);
  }
  for (const k in out) {
    const gs = out[k];
    out[k] = mergeGeometries(gs, false);
    for (const g of gs) g.dispose();
  }
  return out;
}

// ---------------------------------------------------------------- the rig
// [name, parent]; where each sits at rest depends on the rank (restOf).
const BONES = [
  ['hips', null], ['torso', 'hips'], ['chest', 'torso'], ['head', 'chest'],
  ['armL', 'chest'], ['foreL', 'armL'], ['armR', 'chest'], ['foreR', 'armR'],
  ['lance', 'chest'], ['off', 'chest'],
  ['thighL', 'hips'], ['shinL', 'thighL'], ['footL', 'shinL'],
  ['thighR', 'hips'], ['shinR', 'thighR'], ['footR', 'shinR'],
  ['tailL', 'hips'], ['tailR', 'hips'],
];
const NB = BONES.length;
const UPPER = 0.29, FORE = 0.3;
function restOf(r) {
  return new Float32Array([
    0, 0.97, 0, 0, 0.06, 0, 0, 0.22, 0, 0, 0.27, 0,
    -r.sh, 0.19, 0, 0, -UPPER, 0, r.sh, 0.19, 0, 0, -UPPER, 0,
    0.1, -0.1, -0.2, -0.1, -0.1, -0.3,
    -r.hip, -0.03, 0, 0, -0.44, 0, 0, -0.43, 0,
    r.hip, -0.03, 0, 0, -0.44, 0, 0, -0.43, 0,
    0, 0.06, 0, 0, 0.06, 0,
  ]);
}

// The body's columns, each in its bone's space: [y, rx, rz, cx, cz].
const ROWS = {
  hips: [[-0.13, 0.03, 0.045], [-0.1, 0.09, 0.08], [-0.04, 0.138, 0.1], [0.03, 0.13, 0.097], [0.075, 0.122, 0.092], [0.1, 0.09, 0.07]],
  torso: [[-0.03, 0.095, 0.072], [0.02, 0.112, 0.085], [0.08, 0.112, 0.084], [0.15, 0.12, 0.089], [0.24, 0.138, 0.096]],
  chest: [[-0.03, 0.13, 0.092], [0.05, 0.158, 0.106, 0, -0.004], [0.13, 0.17, 0.108, 0, -0.004], [0.19, 0.168, 0.098], [0.222, 0.135, 0.082], [0.245, 0.07, 0.064], [0.3, 0.054, 0.056]],
  arm: [[0.058, 0.012, 0.012], [0.04, 0.042, 0.044], [0, 0.056, 0.058], [-0.1, 0.049, 0.052], [-0.22, 0.042, 0.045], [-0.29, 0.039, 0.042], [-0.318, 0.027, 0.029], [-0.33, 0.008, 0.008]],
  fore: [[0.04, 0.008, 0.008], [0.028, 0.027, 0.029], [0, 0.039, 0.042], [-0.07, 0.042, 0.044], [-0.2, 0.032, 0.034], [-0.262, 0.027, 0.029], [-0.275, 0.015, 0.015]],
  fist: [[-0.255, 0.02, 0.016], [-0.27, 0.03, 0.025], [-0.3, 0.036, 0.031], [-0.335, 0.032, 0.028], [-0.35, 0.016, 0.014]],
  thigh: [[0.06, 0.02, 0.03], [0.03, 0.06, 0.072], [-0.04, 0.082, 0.09], [-0.2, 0.07, 0.076], [-0.4, 0.054, 0.058], [-0.45, 0.05, 0.054], [-0.478, 0.04, 0.043], [-0.492, 0.012, 0.012]],
  shin: [[0.045, 0.012, 0.012], [0.03, 0.04, 0.043], [0, 0.05, 0.054], [-0.1, 0.054, 0.059, 0, 0.008], [-0.3, 0.038, 0.041], [-0.44, 0.034, 0.038], [-0.455, 0.02, 0.02]],
  foot: [[-0.07, 0.03, 0.1, 0, -0.045], [-0.062, 0.043, 0.125, 0, -0.045], [-0.03, 0.045, 0.128, 0, -0.045], [0, 0.04, 0.07, 0, -0.015], [0.035, 0.036, 0.04], [0.045, 0.02, 0.02]],
  tail: [[-0.68, 0.215, 0.2, 0, 0.02], [-0.3, 0.176, 0.152, 0, 0.01], [0, 0.142, 0.108]],
  neck: [[0.2, 0.09, 0.095, 0, 0.012], [0.38, 0.105, 0.11, 0, 0.02]],
};
const HC = [0, 0.155, 0], HR = [0.094, 0.124, 0.106];   // the cowl: its middle and radii, in the head's space
const SHIELD = [[-0.8, 0.5, 0.5, 0, 0.5], [0.47, 0.5, 0.5, 0, 0.5]];   // the glass: part of a column half a metre in radius
const T = 0.0035;   // how far a seam's light stands off the suit

/** Every part of a rank, by bone: the full figure, or the plain far one. */
function figure(rank, far) {
  const r = RANK[rank], K = COLLECTOR_RANKS.indexOf(rank);
  const nb = far ? 6 : 20, nl = far ? 4 : 16;
  const thin = (rows) => (rows.length < 5 ? rows : [0, Math.round((rows.length - 1) / 3), Math.round(((rows.length - 1) * 2) / 3), rows.length - 1].map((i) => rows[i]));
  const rw = (rows, g = r.g) => { const out = rows.map(([y, rx, rz, cx = 0, cz = 0]) => [y, rx * g, rz * g, cx, cz]); return far ? thin(out) : out; };
  const R = Object.fromEntries(Object.entries(ROWS).map(([k, rows]) => [k, rw(rows)]));
  const S = (rows, n, mat = 'suit') => P(mat, () => skin(rows, n));
  // a seam's light from (v0, ua) to (v1, ub), w radians to each side; a ring of it round a column
  const seam = (rows, v0, v1, ua, ub, w, nv = 4) => P('trim', () => panel(col(rows), [[v0, ua - w, ua + w], [v1, ub - w, ub + w]], { nu: 1, nv, t: T }));
  const band = (rows, v0, v1, nu = 10) => P('trim', () => panel(col(rows), [[v0, -PI, PI], [v1, -PI, PI]], { nu, nv: 1, t: T }));
  const B = Object.fromEntries(BONES.map(([name]) => [name, []]));

  B.hips.push(S(R.hips, nb));
  B.torso.push(S(R.torso, nb));
  B.chest.push(S(R.chest, nb));
  // the V from the collar to the belt
  B.chest.push(seam(R.chest, -0.03, 0.18, 0.2, 0.56, 0.035, far ? 1 : 3), seam(R.chest, -0.03, 0.18, -0.2, -0.56, 0.035, far ? 1 : 3));
  if (!far) {
    B.hips.push(band(R.hips, 0.05, 0.064, 12));
    B.torso.push(seam(R.torso, 0.03, 0.24, 0.09, 0.2, 0.035, 3), seam(R.torso, 0.03, 0.24, -0.09, -0.2, 0.035, 3), seam(R.torso, 0.03, 0.24, PI, PI, 0.04, 3));
    B.chest.push(seam(R.chest, -0.03, 0.19, PI, PI, 0.035, 3), band(R.chest, 0.262, 0.274));
  }
  for (const [s, side] of [['L', -1], ['R', 1]]) {
    const out = (side * PI) / 2;
    B['arm' + s].push(S(R.arm, nl));
    B['thigh' + s].push(S(R.thigh, nl));
    B['shin' + s].push(S(R.shin, nl));
    B['foot' + s].push(S(R.foot, nl));
    B['fore' + s].push(S(R.fore, nl));
    if (!far) B['fore' + s].push(S(R.fist, 10));
    if (!far) {
      B['arm' + s].push(seam(R.arm, -0.28, 0, out, out, 0.09));
      B['fore' + s].push(seam(R.fore, -0.24, 0, out, out, 0.11), band(R.fore, -0.256, -0.244, 8));
      B['thigh' + s].push(seam(R.thigh, -0.44, -0.02, out, out, 0.06));
      B['shin' + s].push(seam(R.shin, -0.37, 0, out, out, 0.085), band(R.shin, -0.392, -0.378, 8));
    }
    if (K === 2) B['arm' + s].push(P('shell', cap(far ? 6 : 12, far ? 3 : 5), side * 0.012, 0.012, 0, 0, 0, 0, 0.118, 0.092, 0.124));
  }

  // The head: a smooth cowl, a glossy oval mask with no face, and the rank's one mark of light.
  const hg = r.head, hr = (d) => [HR[0] * hg + d, HR[1] + d, HR[2] * hg + d];
  B.head.push(P('suit', ball(far ? 7 : 16, far ? 5 : 12), HC[0], HC[1], HC[2], 0, 0, 0, HR[0] * hg, HR[1], HR[2] * hg));
  B.head.push(P('shell', () => panel(dome(HC, hr(0.001)), [[-0.9, -0.3, 0.3], [-0.5, -0.75, 0.75], [0.1, -0.95, 0.95], [0.6, -0.8, 0.8], [0.95, -0.35, 0.35]], { nu: far ? 3 : 8, nv: far ? 3 : 8, t: 0.007, c: far ? 0 : 0.004, sink: 0.004 })));
  const face = dome(HC, hr(0.0095));
  if (K === 0) B.head.push(P('trim', () => panel(face, [[-0.7, -0.05, 0.05], [0.8, -0.05, 0.05]], { nu: 1, nv: far ? 2 : 8, t: 0.002 })));
  if (K === 1) B.head.push(P('trim', () => mergeGeometries([arc(face, 0, 0.08, 0.52, 0.45, 0.09, 0.55, 2.75, far ? 5 : 10), arc(face, 0, 0.08, 0.52, 0.45, 0.09, 3.6, 5.85, far ? 5 : 10)], false)));
  if (K === 2) B.head.push(P('trim', () => panel(face, [[0.08, -0.82, 0.82], [0.32, -0.82, 0.82]], { nu: far ? 3 : 8, nv: 1, t: 0.002 })));
  if (K === 3) B.head.push(P('trim', () => arc(face, 0, 0.05, 0.84, 0.74, 0.055, 0, TAU, far ? 9 : 24)));

  // The stun lance, along -z: the right hand at z = 0.1, the left at z = -0.22, the needle at -0.83.
  if (far) B.lance.push(P('shell', box(0.03, 0.03, 1.2), 0, 0, -0.2), P('trim', box(0.012, 0.012, 0.16), 0, 0, -0.75));
  else {
    B.lance.push(P('shell', lathe([[0, -0.42], [0.011, -0.415], [0.013, -0.3], [0.01, -0.17], [0.017, -0.15], [0.017, -0.05], [0.01, -0.03], [0.009, 0.16], [0.014, 0.18], [0.014, 0.26], [0.009, 0.28], [0.008, 0.56], [0.014, 0.6], [0.014, 0.64], [0, 0.66]], 8), 0, 0, 0, -PI / 2));
    for (const x of [-0.013, 0.013]) B.lance.push(P('shell', box(0.005, 0.02, 0.18), x, 0, -0.74));
    B.lance.push(P('trim', box(0.004, 0.004, 0.19), 0, 0, -0.735), P('trim', lathe([[0.0105, -0.006], [0.0155, -0.006], [0.0155, 0.006], [0.0105, 0.006]], 8), 0, 0, -0.62, -PI / 2),
      P('trim', lathe([[0.0105, -0.004], [0.012, -0.004], [0.012, 0.004], [0.0105, 0.004]], 8), 0, 0, -0.14, -PI / 2), P('trim', box(0.003, 0.003, 0.24), 0, 0.0095, -0.42));
  }

  // The heavy's shield, on the off-hand bone: its face's middle at the origin, bowed towards -z.
  if (K === 2) {
    B.off.push(P('glass', () => panel(col(SHIELD), [[-0.8, -0.3, 0.3], [-0.55, -0.6, 0.6], [0.25, -0.66, 0.66], [0.42, -0.5, 0.5], [0.47, -0.3, 0.3]], { nu: far ? 3 : 8, nv: far ? 3 : 12, t: 0.012, c: far ? 0 : 0.004, sink: 0 })));
    const edge = col(SHIELD, 0.0125);
    for (const s of [-1, 1]) B.off.push(P('trim', () => panel(edge, [[-0.55, s * 0.57 - 0.018, s * 0.57 + 0.018], [0.25, s * 0.63 - 0.018, s * 0.63 + 0.018]], { nu: 1, nv: far ? 1 : 5, t: 0.002 })));
    if (!far) B.off.push(P('trim', () => panel(edge, [[0.2, -0.3, 0.3], [0.222, -0.3, 0.3]], { nu: 4, nv: 1, t: 0.002 })),
      P('shell', box(0.035, 0.17, 0.03), 0, 0, 0.09), P('shell', box(0.02, 0.02, 0.085), 0, 0.075, 0.05), P('shell', box(0.02, 0.02, 0.085), 0, -0.075, 0.05));
  }
  // The Curator: the split coat's two tails, a standing collar, and the catalogue slate.
  if (K === 3) {
    const tail = col(R.tail), hem = col(R.tail, 0.009);
    for (const [s, side] of [['L', -1], ['R', 1]]) {
      const span = (a, b) => (side < 0 ? [-b, -a] : [a, b]);   // from the front edge round to the split at the back
      const rows = (v0, v1, a0, b0, a1, b1) => [[v0, ...span(a0, b0)], [v1, ...span(a1, b1)]];
      B['tail' + s].push(P('cloth', () => lined(panel(tail, rows(-0.68, 0, 0.5, PI - 0.09, 0.3, PI - 0.04), { nu: far ? 2 : 6, nv: far ? 2 : 5, t: 0.008, c: 0, sink: 0 }))));
      if (!far) B['tail' + s].push(P('trim', () => panel(hem, rows(-0.675, -0.655, 0.5, PI - 0.09, 0.5, PI - 0.09), { nu: 6, nv: 1, t: 0.002 })),
        P('trim', () => panel(hem, rows(-0.655, 0, 0.5, 0.54, 0.3, 0.35), { nu: 1, nv: 4, t: 0.002 })));
    }
    if (!far) B.chest.push(P('cloth', () => lined(panel(col(rw(ROWS.neck, 1)), [[0.2, PI - 2.0, PI + 2.0], [0.38, PI - 1.55, PI + 1.55]], { nu: 8, nv: 2, t: 0.005, sink: 0 }))));
    B.off.push(P('shell', box(0.19, 0.27, 0.012)));
    if (!far) for (const [x, y, w] of [[0, 0.085, 0.13], [-0.015, 0.05, 0.1], [0.01, 0.015, 0.12], [-0.045, -0.055, 0.04]]) B.off.push(P('trim', box(w, y < 0 ? 0.04 : 0.012, 0.002), x, y, 0.007));
  }
  return B;
}

// ---------------------------------------------------------------- the shared kit
// Each rank's geometry is built with its first Collector; all of it is freed with the last one.
let kit = null, users = 0;
function takeKit(rank) {
  kit ??= {};
  users++;
  if (!kit[rank]) {
    kit[rank] = { near: {}, far: {} };
    for (const level of ['near', 'far']) { const parts = figure(rank, level === 'far'); for (const bone in parts) kit[rank][level][bone] = bake(parts[bone]); }
  }
  return kit[rank];
}
const FLAT = new Map(); // the merged skins of Pi mode's flat figures, by rank and level (art/flat-skin.js)
function giveKit() {
  if (--users > 0 || !kit) return;
  dropCache(FLAT);
  for (const rank in kit) for (const level in kit[rank]) for (const bone in kit[rank][level]) for (const m in kit[rank][level][bone]) kit[rank][level][bone][m].dispose();
  kit = null;
}
function materials(rank) {
  const mat = {
    suit: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0.15, clearcoat: 0.3, clearcoatRoughness: 0.4, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x2a2440), emissive: 0x000000 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x120c22, roughness: 0.35, metalness: 0, emissive: TRIM, emissiveIntensity: GLOW }),
    shell: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.07, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0x000000 }),
  };
  if (rank === 'heavy') mat.glass = new THREE.MeshPhysicalMaterial({ color: 0x07060f, transparent: true, opacity: 0.58, roughness: 0.06, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false, emissive: TRIM });
  for (const k in mat) mat[k].name = k;
  return mat;
}
const GLASS_UP = 0.07, GLASS_DOWN = 0.01;

function buildRig(geo, mat, rest, scale) {
  const root = new THREE.Group(), body = new THREE.Group(), bones = {}, list = [];
  body.name = 'body';
  body.scale.setScalar(scale);
  root.add(body);
  BONES.forEach(([name, parent], i) => {
    const g = new THREE.Group();
    g.name = name; g.position.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
    g.matrixAutoUpdate = false;
    (parent ? bones[parent] : body).add(g);
    bones[name] = g; list.push(g);
    for (const m in geo[name]) {
      const mesh = new THREE.Mesh(geo[name][m], mat[m]);
      mesh.castShadow = m !== 'glass';
      if (m === 'glass') mesh.renderOrder = 2;
      g.add(mesh);
    }
  });
  return { root, body, bones, list };
}

// ---------------------------------------------------------------- the builder
/**
 * opts.flat: the bones carry one skinned mesh a material, not one mesh a bone and a material
 * (art/flat-skin.js: 5 draw calls, not 29).
 * opts.lodScale: the distance of the plain figure is scaled by this. Both default to Pi mode's (render/pi.js), else off.
 */
export function collector(rank = 'grunt', { flat = pi()?.flatFigures ?? false, lodScale = pi()?.lodScale ?? 1 } = {}) {
  if (!RANK[rank]) rank = 'grunt';
  const r = RANK[rank], scale = r.tall / r.top, rest = restOf(r);
  const geo = takeKit(rank), mat = materials(rank);
  const near = buildRig(geo.near, mat, rest, scale), far = buildRig(geo.far, mat, rest, scale);
  const b = near.bones;
  const flats = flat ? [near, far].map((lv, i) => flatSkin(lv.root, lv.list, {
    into: lv.body, cache: FLAT, key: `${rank}:${i}`, centre: [0, 1, 0], radius: 1.8,
    own: (mesh, bone) => lv.list[bone] === lv.bones.lance || lv.list[bone] === lv.bones.off, // these two are shown and hidden by themselves (skinned in place)
  })) : [];

  const point = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = 'point:' + name; o.position.set(x, y, z); parent.add(o); return o; };
  const points = { muzzle: point('muzzle', b.lance, 0, 0, -0.83), head: point('head', b.head, 0, 0.14, 0), chest: point('chest', b.chest, 0, 0.08, 0) };
  if (rank === 'heavy') points.shield = point('shield', b.off, 0, 0, 0);

  const lod = new THREE.LOD();
  lod.name = 'collector';
  lod.addLevel(near.root, 0);
  lod.addLevel(far.root, LOD_DISTANCE[rank] * lodScale);
  lod.userData.points = points;
  lod.userData.kind = 'collector';
  lod.userData.rank = rank;

  // n: 0 the flash asked for, 1 the shield up, 2 the pose's own flash, 3 how bright the trim burns, 4 the rank's scale, 5 lit (a dark place)
  const st = { K: COLLECTOR_RANKS.indexOf(rank), rest, near, far, mat, n: new Float64Array([0, 1, 0, 1, scale, 0]) };
  const setPose = (action, t, stride) => pose(st, action, t, stride);
  setPose('idle', 0);
  let gone = false;
  return {
    object3D: lod,
    userData: lod.userData,
    setPose,
    /** The heavy's shield up before it, or dropped to its side (the other ranks have none). Seen at the next pose. */
    setShield(up) { st.n[1] = up ? 1 : 0; },
    /** White this Collector out by k (0 its own colours, 1 white all over), from the trim first. It stays until set back. */
    setFlash(k) { st.n[0] = k > 0 ? (k < 1 ? k : 1) : 0; light(st); },
    /**
     * Lit by k (0 the near-black suit of every sunlit world, 1 at home in the dark of the Vault): the
     * suit and the shell carry a faint cold light of their own and the trim burns brighter, so a
     * dark suit against a dark deck is still a figure to be seen. It stays until set back.
     */
    setLit(k) { st.n[5] = k > 0 ? (k < 1 ? k : 1) : 0; light(st); },
    dispose() {
      if (gone) return;
      gone = true;
      lod.removeFromParent();
      for (const f of flats) f.dispose();
      for (const k in mat) mat[k].dispose();
      giveKit();
    },
  };
}

// The Collector's light: whited out by the greater of the flash asked for and the pose's own.
// Only the emissive colours are written (three small numbers each, in place): a material has too
// many fields for the engine to keep a number in one without boxing it, and a pose allocates nothing.
const E = new THREE.Color(TRIM);
/** The suit's own light where the place is dark (setLit), and how much brighter the trim burns there. */
export const LIT = Object.freeze({ r: 0.05, g: 0.055, b: 0.15, trim: 0.6 });
function light(st) {
  const n = st.n, k = n[0] > n[2] ? n[0] : n[2], w = sm(0, 0.55, k), s = 1.5 * sm(0.35, 1, k), m = st.mat, L = n[5], b = n[3] * (1 + 1.2 * k) * (1 + LIT.trim * L);
  let e = m.trim.emissive;
  e.r = (E.r + (1 - E.r) * w) * b; e.g = (E.g + (1 - E.g) * w) * b; e.b = (E.b + (1 - E.b) * w) * b;
  e = m.suit.emissive; e.r = s + LIT.r * L; e.g = s + LIT.g * L; e.b = s + LIT.b * L;
  e = m.shell.emissive; e.r = s + LIT.r * L; e.g = s + LIT.g * L; e.b = s + LIT.b * L;
  if (m.glass) { const g = (n[1] ? GLASS_UP : GLASS_DOWN) * n[3]; e = m.glass.emissive; e.r = E.r * g + s; e.g = E.g * g + s; e.b = E.b * g + s; }
}

// ---------------------------------------------------------------- posing
// Each call fills six numbers a bone (turns about x, y and z, then where it sits) in a typed
// array, writes each bone's matrix once, solves the arms onto what the hands hold and copies the
// result to the far model. Nothing is allocated: numbers pass between the small functions below
// through typed arrays (W holds the moment and the blends), never as arguments.
const [HIPS, TORSO, CHEST, HEAD, ARML, , ARMR, , LANCE, OFF, THL, SHL, FTL, THR, SHR, FTR, TAILL, TAILR] = BONES.map((_, i) => i * 6);
const X = 0, Y = 1, Z = 2, PX = 3, PY = 4, PZ = 5;
const Q = new Float64Array(NB * 6);
// 0 the moment, 2 the lance's kick, 3 a blend, 4 the pose's flash, 5 how bright the trim burns, 6 how thin the body is drawn, 7 the stride's turn
const W = new Float64Array(8);
const F = (a) => Float64Array.from(a);
const GONE = 1, NO_LANCE = 2, NO_OFF = 4, FREE_L = 8, FREE_R = 16;
let flags = 0, K = 0, UP = 1;

// Where the lance and the off-hand thing are held: x, y, z from the chest's pivot in the figure's
// own facing (so a turned stance does not turn them), then pitch and yaw.
const READY = F([0.07, -0.08, -0.16, -0.5, 0.4]), PORT = F([0.05, 0, -0.18, -0.15, 0.6]), LEVEL = F([0.12, 0.03, -0.2, 0, 0]);
const COUCH = F([0.3, -0.2, -0.1, -0.1, 0]), COUCHED = F([0.28, -0.04, -0.16, 0, 0]);
const CANE = F([0.27, -0.3, -0.06, -0.75, 0.1]), POINTED = F([0.2, 0.08, -0.5, 0, 0]), RAISED = F([0.36, -0.05, -0.1, 1.2, 0]);
const WALL = F([-0.1, -0.1, -0.42, 0, 0]), SIDE = F([-0.42, -0.3, 0.04, 0, PI / 2]);
const SLATE = F([-0.14, -0.14, -0.26, -0.9, -0.25]), SLATE_UP = F([-0.1, 0.34, -0.3, -0.2, 0]), TUCKED = F([-0.2, -0.2, -0.1, -0.3, 0.9]);
// Grips, in the held thing's own space; where free hands go, in the chest's.
const GRIP = F([0, 0, 0.1]), FOREGRIP = F([0, 0, -0.22]), SHIELD_GRIP = F([0, 0, 0.09]), SLATE_GRIP = F([0, -0.1, -0.005]);
const BOUND_L = F([-0.04, -0.3, -0.17]), BOUND_R = F([0.04, -0.3, -0.17]);
const POLE_R = F([0.45, -0.85, 0.3]), POLE_L = F([-0.4, -0.9, 0.1]);

const _v = new V3(), _w = new V3(), _u = new V3(), _E = new V3(), _d = new V3(), _S = new V3();
const _qi = new THREE.Quaternion(), _qt = new THREE.Quaternion();
const QA = new THREE.Quaternion(), QF = new THREE.Quaternion();
const DOWN = new V3(0, -1, 0), ONE = new V3(1, 1, 1), ELBOW = new V3(0, -UPPER, 0);
const L = new Float64Array(3), R = new Float64Array(3);

// Hold bone o as h says, or between h and h2 by W[3].
function front(o, h) { W[3] = 0; frontMix(o, h, h); }
function frontMix(o, h, h2) {
  const u = W[3], a = Q[HIPS + Y] + Q[TORSO + Y] + Q[CHEST + Y], c = Math.cos(a), s = Math.sin(a);
  const x = mix(h[0], h2[0], u), z = mix(h[2], h2[2], u);
  Q[o + PX] = x * c - z * s; Q[o + PY] = mix(h[1], h2[1], u); Q[o + PZ] = x * s + z * c;
  Q[o + X] = mix(h[3], h2[3], u) - Q[CHEST + X] - Q[TORSO + X] - Q[HIPS + X]; Q[o + Y] = mix(h[4], h2[4], u) - a; Q[o + Z] = 0;
}
// Draw the lance back along the figure's facing by W[2] (the kick).
function kick() {
  const a = Q[HIPS + Y] + Q[TORSO + Y] + Q[CHEST + Y], d = 0.05 * W[2];
  Q[LANCE + PX] -= d * Math.sin(a); Q[LANCE + PZ] += d * Math.cos(a); Q[LANCE + X] += 0.05 * W[2];
}
function face() { Q[HEAD + Y] = -(Q[HIPS + Y] + Q[TORSO + Y] + Q[CHEST + Y]); }
function held(bone, p, out) {
  _v.set(p[0], p[1], p[2]).applyMatrix4(bone.matrix);
  out[0] = _v.x; out[1] = _v.y; out[2] = _v.z;
}
// Lay an arm from shoulder _S so its hand reaches T (in the chest's space), the elbow drawn
// towards the pole: the upper arm's turn is left in QA, the forearm's in QF.
function reach(T, pole) {
  const S = _S;
  _u.set(T[0] - S.x, T[1] - S.y, T[2] - S.z);
  let d = _u.length();
  _u.multiplyScalar(1 / (d || 1));
  d = Math.min(Math.max(d, Math.abs(UPPER - FORE) + 1e-3), UPPER + FORE - 1e-3);
  const c = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  _w.set(pole[0], pole[1], pole[2]);
  _w.addScaledVector(_u, -_w.dot(_u)).normalize();
  _E.copy(S).addScaledVector(_u, UPPER * c).addScaledVector(_w, UPPER * s);
  _d.subVectors(_E, S).normalize();
  QA.setFromUnitVectors(DOWN, _d);
  _v.copy(S).addScaledVector(_u, d).sub(_E).normalize();
  _qi.copy(QA).invert();
  QF.setFromUnitVectors(DOWN, _v.applyQuaternion(_qi));
}
function place(g, p, q) {
  g.matrix.compose(p, q, ONE);
  g.matrixWorldNeedsUpdate = true;
}

// The stride: S4 holds phase, swing, knee bend and knee lift. The left leg swings forward while
// cos(phase) > 0; the pelvis rides over the planted leg and turns with the stride while the
// chest turns back against it, so what is carried stays pointed ahead.
const S4 = new Float64Array(4);
function legs() {
  const p = S4[0], amp = S4[1], bend = S4[2], lift = S4[3];
  const kL = Math.max(0, Math.cos(p)), kR = Math.max(0, -Math.cos(p));
  Q[THL + X] += amp * Math.sin(p);
  Q[THR + X] -= amp * Math.sin(p);
  Q[SHL + X] -= lift + bend * kL * kL;
  Q[SHR + X] -= lift + bend * kR * kR;
  Q[FTL + X] -= Q[THL + X] + Q[SHL + X] + Q[HIPS + X];
  Q[FTR + X] -= Q[THR + X] + Q[SHR + X] + Q[HIPS + X];
}
function sway(side, roll, turn) {
  const p = S4[0], c = Math.cos(p), s = Math.sin(p);
  Q[HIPS + PX] += side * c;
  Q[HIPS + Z] += roll * c;
  Q[THL + Z] -= roll * c; Q[THR + Z] -= roll * c;
  Q[TORSO + Z] -= 0.6 * roll * c; Q[CHEST + Z] -= 0.4 * roll * c;
  Q[HIPS + Y] -= turn * s;
  Q[TORSO + Y] += 0.55 * turn * s; Q[CHEST + Y] += 0.45 * turn * s;
}
// Standing ready: the left foot leading, the body turned a little to the right, by c.
function stance(c) {
  Q[HIPS + PY] -= 0.014 * c;
  Q[HIPS + Y] = -0.22 * c; Q[TORSO + Y] = -0.08 * c;
  Q[THL + X] = 0.2 * c; Q[THL + Y] = 0.22 * c; Q[THL + Z] = -0.05 * c; Q[SHL + X] = -0.22 * c;
  Q[THR + X] = -0.12 * c; Q[THR + Y] = 0.22 * c; Q[THR + Z] = 0.07 * c; Q[SHR + X] = -0.2 * c;
  Q[FTL + X] = 0.02 * c; Q[FTR + X] = 0.32 * c;
  if (K === 2) { Q[THL + Z] -= 0.08 * c; Q[THR + Z] += 0.08 * c; }
}
// What each rank carries, and how, going about (W[3]: 0 at a walk to 1 at a run).
function carry() {
  if (K < 2) frontMix(LANCE, READY, PORT);
  else if (K === 2) { front(LANCE, COUCH); front(OFF, UP ? WALL : SIDE); }
  else { front(LANCE, CANE); front(OFF, SLATE); }
}
// The lance levelled at what is ahead (W[2] the kick).
function level() {
  stance(1);
  Q[CHEST + X] = -0.03;
  if (K < 2) front(LANCE, LEVEL);
  else if (K === 2) { front(LANCE, COUCHED); front(OFF, UP ? WALL : SIDE); }
  else { front(LANCE, POINTED); front(OFF, TUCKED); }
  kick();
  face();
  Q[HEAD + X] = -0.06;
}

function idle() {
  const t = W[0], b = Math.sin(t * 1.4), w = Math.sin(t * 0.33);
  stance(K === 2 ? 0.8 : K === 3 ? 0.3 : K === 1 ? 0.7 : 0.55);
  if (K === 1) { Q[TORSO + X] = -0.12; Q[HEAD + X] = 0.1; }
  Q[HIPS + PX] += 0.01 * w; Q[TORSO + Z] = -0.02 * w;
  Q[CHEST + X] += 0.012 * b;
  face();
  Q[HEAD + Y] += 0.12 * Math.sin(t * 0.4);
  W[3] = 0; carry();
  Q[LANCE + PY] += 0.005 * b;
  Q[TAILL + Z] = -0.02 - 0.015 * w; Q[TAILR + Z] = 0.02 - 0.015 * w;
}
function walk() {
  const p = (W[0] / (K === 2 ? 1.2 : 1.05)) * TAU, s = Math.sin(p);
  S4[0] = p; S4[1] = 0.4; S4[2] = 0.8; S4[3] = 0.06; legs();
  sway(0.02, K === 2 ? 0.07 : 0.045, 0.09);
  Q[HIPS + PY] += 0.004 - 0.026 * s * s;
  Q[HIPS + X] -= 0.03;
  Q[TORSO + X] = K === 1 ? -0.16 : -0.05;
  if (K === 1) Q[HEAD + X] = 0.12;
  W[3] = 0; carry();
  Q[LANCE + PY] += 0.008 * Math.cos(2 * p);
}
function run() {
  const p = (W[0] / (K === 2 ? 0.76 : 0.66)) * TAU, s = Math.sin(p);
  Q[HIPS + X] = -0.2;
  Q[THL + X] = 0.2; Q[THR + X] = 0.2;
  S4[0] = p; S4[1] = 0.72; S4[2] = 1.15; S4[3] = 0.2; legs();
  sway(0.03, 0.06, 0.16);
  Q[HIPS + PY] += -0.06 + 0.06 * Math.abs(s);
  Q[TORSO + X] = -0.08; Q[CHEST + X] = -0.04;
  Q[HEAD + X] = 0.26;
  W[3] = 1; carry();
  Q[LANCE + PY] += 0.012 * Math.cos(2 * p);
}
function aim() {
  W[2] = 0; level();
  Q[CHEST + X] += 0.006 * Math.sin(W[0] * 1.7);
}
function fire() {
  W[2] = Math.exp(-(W[0] % TIMING.fire) / 0.07); level();
}
function hit() {
  let u = W[0] / TIMING.hit; u = u > 1 ? 1 : u;
  const k = Math.sin(PI * u) * (1 - 0.4 * u);
  stance(0.5);
  Q[TORSO + X] = 0.26 * k; Q[CHEST + Z] = 0.14 * k;
  Q[HEAD + X] = 0.36 * k; Q[HEAD + Z] = -0.2 * k;
  Q[HIPS + PY] -= 0.03 * k; Q[HIPS + PZ] += 0.05 * k;
  Q[THR + X] -= 0.2 * k; Q[SHL + X] -= 0.2 * k; Q[FTL + X] += 0.2 * k; Q[FTR + X] += 0.2 * k;
  W[3] = 0; carry();
  Q[LANCE + PY] += 0.05 * k; Q[LANCE + X] += 0.35 * k;
  W[4] = 0.3 * k;
}
// Stunned: arched back and lifted, white from the trim, then all over, thinned to a line, gone.
function flashOut() {
  const t = W[0], u = sm(0, 0.3, t);
  stance(0.5);
  Q[TORSO + X] = 0.22 * u; Q[CHEST + X] = 0.14 * u; Q[HEAD + X] = 0.35 * u;
  Q[HIPS + PY] += 0.05 * sm(0.1, 0.5, t);
  Q[FTL + X] -= 0.35 * u; Q[FTR + X] -= 0.35 * u;
  W[3] = 0; carry();
  Q[LANCE + X] += 0.5 * u; Q[LANCE + PY] += 0.06 * u;
  W[4] = t / 0.45 < 1 ? t / 0.45 : 1;
  W[6] = 1 - 0.95 * sm(0.42, TIMING.flashOut, t);
  if (t >= TIMING.flashOut) flags |= GONE;
}
// The heavy goes down behind its glass.
function brace() {
  const u = sm(0, 0.25, W[0]);
  stance(1);
  Q[HIPS + PY] -= 0.24 * u;
  Q[THL + X] = 0.2 + 0.8 * u; Q[SHL + X] = -0.22 - 1.28 * u; Q[FTL + X] = -(Q[THL + X] + Q[SHL + X]);
  Q[THR + X] = -0.12 + 0.47 * u; Q[SHR + X] = -0.2 - 1.2 * u; Q[FTR + X] = -(Q[THR + X] + Q[SHR + X]);
  Q[TORSO + X] = -0.18 * u; Q[HEAD + X] = 0.14 * u;
  W[2] = 0;
  if (K === 2) { front(LANCE, COUCHED); front(OFF, UP ? WALL : SIDE); if (UP) Q[OFF + PX] += 0.06 * u * Math.cos(Q[HIPS + Y] + Q[TORSO + Y]); } else carry();
  face();
}
// The Curator steps out of sight and back: white, a line, nothing, and the same again in turn.
function blink() {
  const t = W[0];
  idle();
  if (t < 0.2) { W[4] = t / 0.2; W[6] = 1 - 0.9 * sm(0.08, 0.2, t); }
  else if (t < 0.3) flags |= GONE;
  else if (t < TIMING.blink) { W[4] = 1 - sm(0.3, TIMING.blink, t); W[6] = 0.1 + 0.9 * sm(0.3, 0.42, t); }
}
// The Curator calls more of them: the slate held high, the lance swept out, the trim burning.
function summon() {
  const t = W[0], u = sm(0, 0.35, t);
  stance(0.4);
  Q[TORSO + X] = 0.06 * u; Q[HEAD + X] = 0.2 * u;
  face();
  W[3] = u; frontMix(LANCE, K < 2 ? READY : K === 2 ? COUCH : CANE, RAISED);
  if (K === 2) front(OFF, UP ? WALL : SIDE); else { W[3] = u; frontMix(OFF, SLATE, SLATE_UP); }
  W[5] = 1 + u * (0.5 + 0.22 * Math.sin(t * 9));
  Q[TAILL + Z] = -0.12 * u; Q[TAILR + Z] = 0.12 * u;
}
// The Curator gets away: the slate up, a turn on the heel, the coat flung wide, white, gone.
function escape() {
  const t = W[0], u = sm(0, 0.45, t), turn = sm(0.3, 1.3, t);
  stance(0.4);
  face();
  W[3] = u; frontMix(OFF, K === 2 ? WALL : SLATE, K === 2 ? WALL : SLATE_UP);
  front(LANCE, K < 2 ? READY : K === 2 ? COUCH : CANE);
  Q[HIPS + Y] += 2.6 * turn;
  Q[HEAD + X] = 0.15 * u;
  Q[TAILL + Z] = -0.4 * Math.sin(PI * turn) - 0.05; Q[TAILR + Z] = 0.4 * Math.sin(PI * turn) + 0.05;
  W[5] = 1 + 0.6 * sm(0.2, 0.8, t);
  W[4] = sm(0.8, 1.4, t);
  W[6] = 1 - 0.95 * sm(1.35, TIMING.escape, t);
  if (t >= TIMING.escape) flags |= GONE;
}
// Caught at last: on its knees, head bowed, hands held together, lance and slate gone, the light low.
function captured() {
  const u = sm(0, 0.7, W[0]), s = Math.sin(W[0] * 0.9);
  Q[HIPS + PY] -= 0.45 * u; Q[HIPS + PZ] += 0.05 * u;
  Q[THL + X] = 0.12 * u; Q[SHL + X] = -1.75 * u; Q[FTL + X] = -0.9 * u; Q[THL + Z] = -0.1 * u;
  Q[THR + X] = 0.12 * u; Q[SHR + X] = -1.75 * u; Q[FTR + X] = -0.9 * u; Q[THR + Z] = 0.1 * u;
  Q[TORSO + X] = -0.12 * u; Q[CHEST + X] = -0.1 * u;
  Q[HEAD + X] = -0.42 * u + 0.03 * s;
  Q[TAILL + X] = -1.1 * u; Q[TAILR + X] = -1.1 * u;
  carry();
  flags |= NO_LANCE | NO_OFF | FREE_L | FREE_R;
  for (let i = 0; i < 3; i++) { L[i] = BOUND_L[i]; R[i] = BOUND_R[i]; }
  W[5] = 1 - 0.7 * u;
}
const ACTIONS = { idle, walk, run, aim, fire, hit, flashOut, brace, blink, summon, escape, captured };

function pose(st, action, t, stride) {
  const rest = st.rest;
  for (let i = 0; i < NB; i++) {
    const o = i * 6;
    Q[o] = 0; Q[o + 1] = 0; Q[o + 2] = 0;
    Q[o + 3] = rest[i * 3]; Q[o + 4] = rest[i * 3 + 1]; Q[o + 5] = rest[i * 3 + 2];
  }
  W[0] = t >= 0 ? t : 0; W[2] = 0; W[3] = 0; W[4] = 0; W[5] = 1; W[6] = 1;
  W[7] = stride || 0;
  flags = 0; K = st.K; UP = st.n[1];
  (ACTIONS[action] || idle)();
  if (W[7] && (action === 'walk' || action === 'run')) { Q[HIPS + Y] += W[7]; Q[TORSO + Y] -= W[7]; }
  if (K === 3) {   // the coat's tails swing with the legs and hang plumb from a leaning body
    Q[TAILL + X] += 0.45 * Q[THL + X] - Q[HIPS + X]; Q[TAILR + X] += 0.45 * Q[THR + X] - Q[HIPS + X];
  }
  finish(st);
}

// Lay the numbers on the bones, then the hands on what they hold; show, hide and light the figure.
function finish(st) {
  const near = st.near, far = st.far, list = near.list, b = near.bones, farList = far.list;
  for (let i = 0; i < NB; i++) {
    const o = i * 6;
    _qt.setFromEuler(_e.set(Q[o], Q[o + 1], Q[o + 2], o === LANCE || o === OFF ? 'YXZ' : 'XYZ'));
    place(list[i], _p.set(Q[o + 3], Q[o + 4], Q[o + 5]), _qt);
  }
  if (!(flags & FREE_R)) held(b.lance, GRIP, R);
  if (!(flags & FREE_L)) { if (K < 2) held(b.lance, FOREGRIP, L); else held(b.off, K === 2 ? SHIELD_GRIP : SLATE_GRIP, L); }
  _S.set(Q[ARML + PX], Q[ARML + PY], Q[ARML + PZ]);
  reach(L, POLE_L);
  place(b.armL, _S, QA); place(b.foreL, ELBOW, QF);
  _S.set(Q[ARMR + PX], Q[ARMR + PY], Q[ARMR + PZ]);
  reach(R, POLE_R);
  place(b.armR, _S, QA); place(b.foreR, ELBOW, QF);
  for (let i = 0; i < NB; i++) {
    farList[i].matrix.copy(list[i].matrix);
    farList[i].matrixWorldNeedsUpdate = true;
  }
  show(st, near); show(st, far);
  st.n[2] = W[4]; st.n[3] = W[5];
  light(st);
}
// (Reads the scale and the thinning from typed arrays: a number handed over as an argument is boxed.)
function show(st, m) {
  const body = m.body.scale, s = st.n[4];
  m.body.visible = (flags & GONE) === 0; m.bones.lance.visible = (flags & NO_LANCE) === 0; m.bones.off.visible = (flags & NO_OFF) === 0;
  body.x = s * W[6]; body.y = s * (1 + 0.25 * (1 - W[6])); body.z = s * W[6];
}
