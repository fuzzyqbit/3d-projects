// The germs, drawn: one instanced mesh per kind (so the whole crowd is four draw calls at most: bacterium, virus, spore, boss),
// cartoon-plausible rather than gory. Each is built of simple solids merged into one geometry with vertex colours, with big
// friendly-fierce eyes so you can tell which way it is looking:
//   bacterium  a plump green rod with a darker band and three wavy tails (flagella);
//   virus      a small purple ball bristling with knobbed spikes, like a coronavirus;
//   spore      a round, studded orange seed pod that swells and glows red when its fuse is lit;
//   boss       a giant H. pylori: a thick corkscrew body with a tuft of tails at the back, two big eyes at the front.
// A small shader draws them (instanced, no lights): hemisphere + one lamp, wet glint, a fresnel rim, a white flash when hit,
// a red glow when priming or winding up, fog. Per instance the view sets a matrix, a tint, and aFx {hit flash, phase, glow}.
//
//   createGermArt({cap, fog, fogDen}) -> {group, sync(germs, ctx), bossSlam(), dispose()}
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ───────────────────────── geometry ─────────────────────────
const M = new THREE.Matrix4(), V3 = new THREE.Vector3(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3();

/** One solid for the merge: its geometry moved by `at`, painted `rgb`, with a tail value (0 = rigid). */
function part(geo, rgb, at = [0, 0, 0], tail = null, rot = null, scale = null) {
  let g = geo.clone();
  if (rot || scale) {
    Q4.setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0])));
    S3.set(...(scale ?? [1, 1, 1]));
    M.compose(V3.set(...at), Q4, S3);
  } else M.makeTranslation(...at);
  g.applyMatrix4(M);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = rgb[0]; col[i * 3 + 1] = rgb[1]; col[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aTail', new THREE.BufferAttribute(tail ? Float32Array.from({ length: n }, (_, i) => tail(i)) : new Float32Array(n), 1)); // by vertex order, while still indexed
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const WHITE = [0.97, 0.97, 0.94], BLACK = [0.07, 0.04, 0.06];

/** A pair of eyes: white balls with dark pupils pushed forward (+z), at height y, spread x, z forward, radius r. */
function eyes(x, y, z, r, look = 0.45) {
  const out = [];
  for (const s of [-1, 1]) {
    out.push(part(new THREE.SphereGeometry(r, 12, 9), WHITE, [s * x, y, z]));
    out.push(part(new THREE.SphereGeometry(r * 0.58, 10, 8), BLACK, [s * x * (1 - 0.12), y - r * 0.05, z + r * look]));
  }
  return out;
}

/** A flagellum: a thin tube from `from` going back along `dir`, curling, with the tail value rising along it (so the shader waves it). */
function flagellum(from, dir, len, radius, rgb, curl = 0.25) {
  const pts = [];
  for (let s = 0; s <= 6; s++) {
    const k = s / 6;
    pts.push(new THREE.Vector3(from[0] + dir[0] * len * k + Math.sin(k * 5) * curl * k, from[1] + dir[1] * len * k + Math.cos(k * 4) * curl * 0.5 * k, from[2] + dir[2] * len * k));
  }
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, radius, 5, false);
  const rings = 12, per = 6; // (tubular + 1 rings) x (radial + 1 verts)
  return part(tube, rgb, [0, 0, 0], (i) => Math.min(1, Math.floor(i / per) / rings));
}

function bacteriumGeometry() {
  const body = new THREE.CapsuleGeometry(0.3, 0.52, 5, 12); body.rotateX(Math.PI / 2);
  const parts = [part(body, hex(0x74c244)), part(new THREE.TorusGeometry(0.3, 0.05, 6, 16), hex(0x4f9a30), [0, 0, -0.08], null, [0, 0, 0], null)];
  parts.push(...eyes(0.14, 0.12, 0.42, 0.115));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    parts.push(flagellum([Math.cos(a) * 0.08, Math.sin(a) * 0.08, -0.56], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, -1], 0.75, 0.022, hex(0x9fd86a)));
  }
  return mergeGeometries(parts);
}

function virusGeometry() {
  const parts = [part(new THREE.SphereGeometry(0.19, 14, 10), hex(0xa93fcf))];
  const N = 16, ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { // spikes spread evenly over the ball (a Fibonacci spiral), none in the face
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
    const d = [Math.cos(th) * r, y, Math.sin(th) * r];
    if (d[2] > 0.55 && Math.abs(d[0]) < 0.8 && d[1] > -0.2 && d[1] < 0.75) continue;
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(...d), q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    const e = new THREE.Euler().setFromQuaternion(q);
    parts.push(part(new THREE.CylinderGeometry(0.022, 0.03, 0.15, 5), hex(0x7d2a9c), d.map((v) => v * 0.23), null, [e.x, e.y, e.z]));
    parts.push(part(new THREE.SphereGeometry(0.05, 8, 6), hex(0xf08ad0), d.map((v) => v * 0.325)));
  }
  parts.push(...eyes(0.075, 0.05, 0.155, 0.06));
  return mergeGeometries(parts);
}

function sporeGeometry() {
  const parts = [part(new THREE.SphereGeometry(0.4, 16, 12), hex(0xe8b04a))];
  const N = 22, ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
    parts.push(part(new THREE.SphereGeometry(0.085, 8, 6), hex(0xc47a2a), [Math.cos(th) * r * 0.42, y * 0.42, Math.sin(th) * r * 0.42]));
  }
  parts.push(part(new THREE.SphereGeometry(0.15, 10, 8), hex(0xf6d684), [0, 0.42, 0], null, null, [1, 0.7, 1])); // the fuse's cap
  parts.push(...eyes(0.12, 0.06, 0.37, 0.085, 0.4));
  return mergeGeometries(parts);
}

/** The giant H. pylori: a thick corkscrew along +z (head at +z), a tuft of tails behind. */
function bossGeometry(rings = 40, sides = 14) {
  const L = 4.2, A = 0.8, turns = 1.4;
  const spine = (s) => new THREE.Vector3(Math.cos(s * turns * Math.PI * 2) * A, Math.sin(s * turns * Math.PI * 2) * A, (s - 0.5) * L);
  const rad = (s) => 0.98 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 6)));
  const frame = (s) => {
    const a = spine(Math.max(0, s - 0.01)), b = spine(Math.min(1, s + 0.01));
    const T = b.sub(a).normalize(), B = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 1, 0)).normalize(), N = new THREE.Vector3().crossVectors(B, T);
    return { T, B, N };
  };
  const pos = [], nor = [], col = [], tail = [], idx = [];
  const base = hex(0xd45f1c), pale = hex(0xeea45e), spot = hex(0xf9d890);
  for (let i = 0; i <= rings; i++) {
    const s = i / rings, P = spine(s), { B, N } = frame(s), r = rad(s);
    for (let j = 0; j <= sides; j++) {
      const ph = (j / sides) * Math.PI * 2, c = Math.cos(ph), sn = Math.sin(ph);
      const nx = N.x * c + B.x * sn, ny = N.y * c + B.y * sn, nz = N.z * c + B.z * sn;
      pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r); nor.push(nx, ny, nz); tail.push(0);
      const belly = Math.max(0, -c) * 0.55, dots = Math.pow(Math.max(0, Math.sin(s * 38) * Math.sin(ph * 4)), 3);
      for (let a = 0; a < 3; a++) col.push(base[a] + (pale[a] - base[a]) * belly + (spot[a] - base[a]) * dots * 0.8);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 1));
  body.setIndex(idx);
  const parts = [body.toNonIndexed()];
  // eyes on the head, either side of the top, and heavy brows for a boss's scowl
  const hs = 0.84, hf = frame(hs), hp = spine(hs), hr = rad(hs);
  for (const side of [-1, 1]) {
    const ph = side * 0.62, dir = hf.N.clone().multiplyScalar(Math.cos(ph)).addScaledVector(hf.B, Math.sin(ph));
    const at = hp.clone().addScaledVector(dir, hr * 0.93);
    parts.push(part(new THREE.SphereGeometry(0.34, 14, 10), WHITE, at.toArray()));
    const pu = at.clone().addScaledVector(dir, 0.07).addScaledVector(hf.T, 0.19);
    parts.push(part(new THREE.SphereGeometry(0.2, 12, 9), BLACK, pu.toArray()));
    const brow = at.clone().addScaledVector(dir, 0.2).addScaledVector(hf.N, 0.14).addScaledVector(hf.T, 0.05);
    parts.push(part(new THREE.CapsuleGeometry(0.06, 0.4, 3, 6), hex(0x7a2a12), brow.toArray(), null, [0.2, 0, side * -0.95], [1, 1, 1]));
  }
  const tp = spine(0.02);
  for (let k = 0; k < 6; k++) { // the tuft of flagella at the back
    const a = (k / 6) * Math.PI * 2;
    parts.push(flagellum([tp.x + Math.cos(a) * 0.3, tp.y + Math.sin(a) * 0.3, tp.z - 0.1], [Math.cos(a) * 0.35, Math.sin(a) * 0.35, -1], 2.4, 0.045, hex(0xf4b36a), 0.5));
  }
  return mergeGeometries(parts);
}

// The heart's germs.
/** Streptococcus: a chain of four coral-pink balls along z, the lead one with eyes. */
function strepGeometry() {
  const parts = [];
  [[0.38, 0.27, 0xf08aa0], [0.0, 0.24, 0xe07090], [-0.34, 0.23, 0xf08aa0], [-0.66, 0.2, 0xe07090]].forEach(([z, r, c], i) => {
    parts.push(part(new THREE.SphereGeometry(r, 12, 9), hex(c), [0, Math.sin(i * 1.3) * 0.03, z]));
    if (i) parts.push(part(new THREE.TorusGeometry(r * 0.7, 0.035, 5, 12), hex(0xb04a68), [0, 0, z + r * 0.9], null, [0, 0, 0]));
  });
  parts.push(...eyes(0.12, 0.09, 0.58, 0.1, 0.45));
  return mergeGeometries(parts);
}
/** Staphylococcus: a golden cluster like a bunch of grapes, with eyes; it spits toxin. */
function staphGeometry() {
  const parts = [part(new THREE.SphereGeometry(0.27, 12, 9), hex(0xf2c63a))];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 9; i++) {
    const y = 1 - (i / 8) * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), th = ga * i + 0.4;
    const d = [Math.cos(th) * r, y, Math.sin(th) * r];
    if (d[2] > 0.5 && Math.abs(d[0]) < 0.7 && d[1] > -0.2) continue;
    parts.push(part(new THREE.SphereGeometry(0.2 + 0.02 * (i % 3), 10, 8), hex(i % 2 ? 0xe8a824 : 0xf8d85a), d.map((v) => v * 0.27)));
  }
  parts.push(part(new THREE.SphereGeometry(0.1, 8, 6), hex(0x8ae030), [0, 0.38, -0.1]));   // a droplet of toxin on top
  parts.push(...eyes(0.13, 0.08, 0.27, 0.095, 0.45));
  return mergeGeometries(parts);
}
/** A blood clot: a dark crimson lump held together by pale fibrin threads, glowering. */
function clotGeometry() {
  const parts = [part(new THREE.SphereGeometry(0.58, 16, 12), hex(0x6a0c1a), [0, 0, 0], null, null, [1.1, 0.85, 1.1])];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 9; i++) {
    const y = 0.8 - (i / 8) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), th = ga * i;
    const d = [Math.cos(th) * r, y, Math.sin(th) * r];
    if (d[2] > 0.55 && Math.abs(d[0]) < 0.7 && d[1] > -0.1) continue;
    parts.push(part(new THREE.SphereGeometry(0.27, 10, 8), hex(i % 2 ? 0x84101f : 0x4e0814), d.map((v, q) => v * (q === 1 ? 0.5 : 0.62))));
  }
  for (let i = 0; i < 9; i++) { // fibrin threads, criss-crossing the lump
    const th = i * 2.1, y = ((i * 0.37) % 1) * 0.8 - 0.3, a = [Math.cos(th) * 0.5, y, Math.sin(th) * 0.5], b = [Math.cos(th + 2.3) * 0.5, y * 0.5 + 0.1, Math.sin(th + 2.3) * 0.5];
    const mid = a.map((v, q) => (v + b[q]) / 2), len = Math.hypot(...a.map((v, q) => v - b[q]));
    const dir = new THREE.Vector3(...b.map((v, q) => v - a[q])).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    parts.push(part(new THREE.CylinderGeometry(0.018, 0.018, len * 1.3, 4), hex(0xf4e2cc), mid, null, [e.x, e.y, e.z]));
  }
  parts.push(...eyes(0.2, 0.14, 0.48, 0.14, 0.45));
  return mergeGeometries(parts);
}
/** The valve colony: a cauliflower of golden bacteria growing on a pale pink valve flap, with a scowl and fibrin strands. */
function colonyGeometry() {
  const parts = [part(new THREE.SphereGeometry(1.9, 22, 8), hex(0xe9a0aa), [0, -0.78, 0], null, null, [1, 0.12, 1]), part(new THREE.TorusGeometry(1.8, 0.12, 6, 28), hex(0xc87888), [0, -0.7, 0], null, [Math.PI / 2, 0, 0])];
  const ga = Math.PI * (3 - Math.sqrt(5)), pal = [0xf0c030, 0xe89a20, 0xf8de60, 0xd0a428, 0x9cc030];
  for (let i = 0; i < 46; i++) {
    const y = 0.15 + (i / 45) * 0.85, rr = Math.sqrt(1 - y * y) * 1.25, th = ga * i * 2.3, rad = 0.46 - 0.14 * y + 0.06 * Math.sin(i * 2.9);
    parts.push(part(new THREE.SphereGeometry(rad, 12, 9), hex(pal[i % pal.length]), [Math.cos(th) * rr, -0.45 + y * 1.55, Math.sin(th) * rr]));
  }
  for (let k = 0; k < 7; k++) { // fibrin strands waving at the edge
    const a = (k / 7) * Math.PI * 2;
    parts.push(flagellum([Math.cos(a) * 1.3, -0.6, Math.sin(a) * 1.3], [Math.cos(a), 0.12, Math.sin(a)], 1.5, 0.035, hex(0xfbeedd), 0.4));
  }
  parts.push(...eyes(0.55, 0.45, 1.18, 0.32, 0.5));
  for (const side of [-1, 1]) parts.push(part(new THREE.CapsuleGeometry(0.07, 0.55, 3, 6), hex(0x7a4a12), [side * 0.55, 0.9, 1.22], null, [0.2, 0, side * -0.95]));
  return mergeGeometries(parts);
}

// ───────────────────────── material ─────────────────────────
const VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aTail;
  attribute vec3 aFx;
  uniform float uTime, uWobble, uTailAmp, uSwell;
  varying vec3 vN, vW, vC;
  varying vec3 vFx;
  void main() {
    vec3 p = position, n = normal;
    float ph = aFx.y;
    p += n * sin(uTime * 3.1 + ph * 6.28 + p.y * 5.0 + p.x * 4.0) * uWobble;   // a soft quiver
    p *= 1.0 + aFx.z * uSwell * (0.5 + 0.5 * sin(uTime * 26.0 + ph * 6.28));   // swells when primed
    p += vec3(sin(aTail * 7.0 - uTime * 9.0 + ph * 6.28), cos(aTail * 6.0 - uTime * 8.0) * 0.6, 0.0) * uTailAmp * aTail; // tails wave
    mat4 im = modelMatrix * instanceMatrix;
    vec4 w = im * vec4(p, 1.0);
    vN = normalize(mat3(im) * n);
    vW = w.xyz;
    vC = color;
    #ifdef USE_INSTANCING_COLOR
      vC *= instanceColor;
    #endif
    vFx = aFx;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uRim, uGlow, uFog;
  uniform float uFogDen, uTime;
  varying vec3 vN, vW, vC;
  varying vec3 vFx;
  void main() {
    vec3 V = cameraPosition - vW;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = max(dot(N, V), 0.0);
    vec3 L = normalize(vec3(0.35, 1.0, 0.25));
    float diff = max(dot(N, L), 0.0), hemi = 0.5 + 0.5 * N.y;
    vec3 col = vC * (0.28 + 0.38 * hemi + 0.42 * diff);
    col += vC * 0.12 * (1.0 - nv);                                              // light through the skin at the edges
    col += uRim * pow(1.0 - nv, 2.6) * 0.8;
    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(N, normalize(L + V)), 0.0), 42.0) * 0.4; // a wet glint
    col = mix(col, vec3(1.0, 0.96, 0.9), vFx.x * 0.7);                         // hit flash
    col += uGlow * vFx.z * (0.45 + 0.55 * sin(uTime * 16.0 + vFx.y * 6.28));   // primed / winding up
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

function germMaterial({ rim, glow, wobble = 0.02, tail = 0.12, swell = 0, fog, fogDen }) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 }, uWobble: { value: wobble }, uTailAmp: { value: tail }, uSwell: { value: swell },
      uRim: { value: new THREE.Color(rim) }, uGlow: { value: new THREE.Color(glow) }, uFog: { value: new THREE.Color(fog) }, uFogDen: { value: fogDen },
    },
  });
}

// ───────────────────────── the crowd ─────────────────────────
// baseR: the geometry's own radius, so an instance can be scaled to the germ's collision radius; lift: height of its middle over the acid.
// The brain's germs.
/** Meningococcus: two round bacteria stuck together (a diplococcus), the front one with eyes, a fringe of fine hairs (pili) round the join. */
function meningoGeometry() {
  const parts = [];
  parts.push(part(new THREE.SphereGeometry(0.3, 14, 10), hex(0x5ab0e8), [0, 0, 0.2], null, null, [1, 1, 1]));
  parts.push(part(new THREE.SphereGeometry(0.28, 14, 10), hex(0x4a8ad8), [0, 0, -0.3], null, null, [1, 1, 1]));
  parts.push(part(new THREE.TorusGeometry(0.22, 0.045, 6, 16), hex(0x3a64b0), [0, 0, -0.04]));
  parts.push(...eyes(0.13, 0.1, 0.42, 0.105, 0.45));
  for (let k = 0; k < 10; k++) { // pili: short bristles
    const a = (k / 10) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    parts.push(flagellum([c * 0.24, sn * 0.24, -0.45], [c * 0.5, sn * 0.5, -0.6], 0.34, 0.014, hex(0xa8d8ff), 0.1));
  }
  return mergeGeometries(parts);
}

/** A prion clump: a heap of angular, misshapen crystals of misfolded protein, a sickly grey-violet, with two small mean eyes. */
function prionGeometry(big = true) {
  const parts = [], R = big ? 1 : 0.42, bodies = big ? 9 : 3;
  const ga = Math.PI * (3 - Math.sqrt(5));
  parts.push(part(new THREE.IcosahedronGeometry(0.4 * R, 0), hex(0x8a7aa8), [0, 0, 0], null, [0.3, 0.4, 0.1], [1.1, 0.9, 1]));
  for (let i = 0; i < bodies; i++) {
    const y = 1 - ((i + 0.5) / bodies) * 2, rr = Math.sqrt(1 - y * y), th = ga * i, k = 0.55 + 0.4 * ((i * 7) % 5) / 4;
    const d = [Math.cos(th) * rr, y, Math.sin(th) * rr];
    const c = [0x9a88b8, 0x7a6a98, 0xb0a0c8][i % 3];
    parts.push(part(new THREE.OctahedronGeometry(0.26 * R * k, 0), hex(c), d.map((v) => v * 0.36 * R), null, [th, y, i], [1, 1.5, 1]));
  }
  parts.push(...eyes(0.12 * R, 0.08 * R, 0.33 * R, 0.1 * R, 0.4));
  return mergeGeometries(parts);
}
const seedGeometry = () => prionGeometry(false);

/** Toxoplasma: a crescent, fat at the head (+z, with eyes) and tapering to a point, in amber with a green-grey back. */
function toxoGeometry() {
  const parts = [], N = 8;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), a = (k - 0.5) * 1.5, r = 0.27 * (1 - 0.72 * Math.pow(1 - k, 1.6)) ;  // head end is at k = 1
    const z = Math.sin(a) * 0.55, y = (1 - Math.cos(a)) * 0.3 - 0.05;
    parts.push(part(new THREE.SphereGeometry(Math.max(0.05, r), 10, 8), hex(i > N - 3 ? 0xf0b848 : 0xd8a040), [0, y, z]));
    if (i % 2 === 0) parts.push(part(new THREE.SphereGeometry(Math.max(0.04, r * 0.55), 8, 6), hex(0x5a8a8a), [0, y + r * 0.62, z]));
  }
  parts.push(...eyes(0.12, 0.17, 0.5, 0.1, 0.45));
  parts.push(part(new THREE.ConeGeometry(0.06, 0.2, 6), hex(0xffd878), [0, 0.12, 0.74], null, [Math.PI / 2, 0, 0]));   // the pointed end it glides on
  return mergeGeometries(parts);
}

/** The giant meningococcus: two big fused balls (a plump diplococcus), eyes and brows on the front one, a tuft of pili all round the waist. */
function meningitisGeometry() {
  const parts = [];
  const body = (z, r, c, c2) => {
    const g = new THREE.SphereGeometry(r, 26, 18);
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i) / r, belly = Math.max(0, -y) * 0.5, dots = Math.pow(Math.max(0, Math.sin(pos.getX(i) * 6) * Math.sin(pos.getZ(i) * 6 + z)), 3);
      for (let a = 0; a < 3; a++) col[i * 3 + a] = c[a] + (c2[a] - c[a]) * belly + 0.2 * dots;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aTail', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.translate(0, 0, z);
    g.deleteAttribute('uv');
    return g.toNonIndexed();
  };
  parts.push(body(0.95, 1.35, hex(0x5a78e0), hex(0xa8b8ff)), body(-1.05, 1.28, hex(0x4a64c8), hex(0x98a8f0)));
  parts.push(part(new THREE.TorusGeometry(1.0, 0.16, 8, 28), hex(0x3a4aa0), [0, 0, -0.05]));
  const eyeZ = 1.9, hs = 0.5;
  for (const side of [-1, 1]) {
    parts.push(part(new THREE.SphereGeometry(0.4, 14, 10), WHITE, [side * 0.55, 0.62, eyeZ - 0.05]));
    parts.push(part(new THREE.SphereGeometry(0.23, 12, 9), BLACK, [side * 0.5, 0.6, eyeZ + 0.3]));
    parts.push(part(new THREE.CapsuleGeometry(0.07, 0.5, 3, 6), hex(0x1c2058), [side * 0.55, 1.05, eyeZ + 0.1], null, [0.2, 0, side * -0.95], [1, 1, 1]));
  }
  void hs;
  for (let k = 0; k < 14; k++) { // pili all round the join
    const a = (k / 14) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    parts.push(flagellum([c * 1.0, sn * 1.0, -0.1], [c * 0.8, sn * 0.8, -0.5], 1.6, 0.04, hex(0xb8c8ff), 0.4));
  }
  return mergeGeometries(parts);
}

const KINDS = {
  bacterium: { make: bacteriumGeometry, baseR: 0.56, lift: 0.34, rim: 0xd8ff80, glow: 0xff6040, wobble: 0.02, tail: 0.12 },
  virus: { make: virusGeometry, baseR: 0.36, lift: 0.34, rim: 0xff9af0, glow: 0xff5080, wobble: 0.012, tail: 0 },
  spore: { make: sporeGeometry, baseR: 0.5, lift: 0.42, rim: 0xffe08a, glow: 0xff3a20, wobble: 0.012, tail: 0, swell: 0.16 },
  boss: { make: bossGeometry, baseR: 1.7, lift: 1.0, rim: 0xffd4a0, glow: 0xff2a18, wobble: 0.015, tail: 0.32, boss: true },
  strep: { make: strepGeometry, baseR: 0.55, lift: 0.3, rim: 0xffb0c0, glow: 0xff6040, wobble: 0.02, tail: 0 },
  staph: { make: staphGeometry, baseR: 0.5, lift: 0.34, rim: 0xfff090, glow: 0x7aff2a, wobble: 0.02, tail: 0 },
  clot: { make: clotGeometry, baseR: 0.85, lift: 0.5, rim: 0xff8090, glow: 0xff2a30, wobble: 0.014, tail: 0 },
  meningo: { make: meningoGeometry, baseR: 0.5, lift: 0.34, rim: 0xa8e0ff, glow: 0xff7a30, wobble: 0.02, tail: 0 },
  prion: { make: prionGeometry, baseR: 0.75, lift: 0.5, rim: 0xd8c8ff, glow: 0xc060ff, wobble: 0.012, tail: 0, swell: 0.14 },
  seed: { make: seedGeometry, baseR: 0.3, lift: 0.28, rim: 0xd8c8ff, glow: 0xc060ff, wobble: 0.02, tail: 0 },
  toxo: { make: toxoGeometry, baseR: 0.5, lift: 0.36, rim: 0xffe0a0, glow: 0xc060ff, wobble: 0.02, tail: 0.08 },
  meningitis: { make: meningitisGeometry, baseR: 2.0, lift: 1.25, rim: 0xc8d8ff, glow: 0xff3a30, wobble: 0.012, tail: 0.3, boss: true },
  colony: { make: colonyGeometry, baseR: 2.0, lift: 1.05, rim: 0xffe0a0, glow: 0xff2a18, wobble: 0.01, tail: 0.28, boss: true },
};
export const KIND_COLOURS = { bacterium: [0.5, 0.85, 0.3], virus: [0.8, 0.35, 0.85], spore: [0.95, 0.7, 0.3], boss: [0.95, 0.55, 0.25], strep: [0.95, 0.5, 0.62], staph: [0.95, 0.8, 0.22], clot: [0.55, 0.08, 0.14], colony: [0.92, 0.7, 0.25], meningo: [0.4, 0.7, 0.95], prion: [0.65, 0.55, 0.8], seed: [0.7, 0.6, 0.85], toxo: [0.95, 0.72, 0.3], meningitis: [0.45, 0.55, 0.95] };

export function createGermArt({ cap = 24, fog = 0x3a0c10, fogDen = 0.024 } = {}) {
  const group = new THREE.Group();
  const kinds = {};
  for (const [name, k] of Object.entries(KINDS)) {
    const geo = k.make();
    const mat = germMaterial({ ...k, fog, fogDen });
    const capacity = k.boss ? 2 : cap;
    const mesh = new THREE.InstancedMesh(geo, mat, capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    fx.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFx', fx);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    kinds[name] = { mesh, mat, k, fx, capacity };
  }

  const hpSeen = new Map();   // germ id -> hp last frame, to see a hit
  const flash = new Map();    // germ id -> hit flash 0..1
  let slamKick = 0;
  const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const tint = new THREE.Color();
  const ease = (x) => x * x * (3 - 2 * x);

  return {
    group, kinds,
    /** The boss has just slammed: squash it for a moment. */
    bossSlam() { slamKick = 1; },
    /**
     * Pose every instance from the arena's germs. ctx: {time, dt, player {pos}, engulf {id, k 0..1} | null}.
     * Returns how many germs were drawn (the draw count per kind is the mesh's `count`).
     */
    sync(germs, { time, dt, player, engulf = null }) {
      slamKick = Math.max(0, slamKick - dt * 2.2);
      const n = {};
      for (const name of Object.keys(kinds)) { n[name] = 0; kinds[name].mat.uniforms.uTime.value = time; }
      const alive = new Set();
      let drawn = 0;
      for (const g of germs) {
        const K = kinds[g.kind];
        if (!K) continue;
        const i = n[g.kind];
        if (i >= K.capacity) continue;
        n[g.kind] = i + 1; drawn++;
        alive.add(g.id);
        const prev = hpSeen.get(g.id);
        if (prev !== undefined && g.hp < prev) flash.set(g.id, 1);
        hpSeen.set(g.id, g.hp);
        const fl = flash.get(g.id) ?? 0;
        if (fl > 0) flash.set(g.id, Math.max(0, fl - dt * 4));

        const dx = player.pos.x - g.pos.x, dz = player.pos.z - g.pos.z;
        let yaw = Math.atan2(dx, dz), pitch = 0, roll = 0;
        const sc = (g.r / K.k.baseR) * ease(Math.min(1, 0.15 + g.age / 0.45)); // rises into being over its first moments
        const base = g.r / K.k.baseR, rise = ease(Math.min(1, g.age / 0.45));
        let sx = sc, sy = sc, sz = sc, y = K.k.lift * base - (1 - rise) * 0.7 * base + 0.04 * Math.sin(time * 2 + g.id);
        let glow = 0, tr = 1, tg = 1, tb = 1;
        if (g.kind === 'bacterium') roll = Math.sin(time * 5 + g.id) * 0.1;
        if (g.kind === 'virus') { yaw += Math.sin(time * 4 + g.phase) * 0.3; y += 0.1 + 0.1 * Math.sin(time * 6 + g.phase); }
        if (g.kind === 'spore') { if (g.priming && g.fuse !== null) { glow = 1; const k = 1 + 0.18 * Math.sin(time * 30); sx *= k; sy *= k; sz *= k; } y += 0.12 * Math.sin(time * 1.6 + g.id); }
        if (g.kind === 'meningo') {   // winds up (crouches, glows) and then dashes (stretches out)
          if (g.telegraph) { const w = 1 - g.telegraph.t / (g.telegraph.dur ?? 0.55); glow = 0.3 + 0.7 * w; sy *= 1 - 0.28 * w; sx *= 1 + 0.15 * w; sz *= 1 + 0.15 * w; y -= 0.06 * w; roll = Math.sin(time * 45) * 0.05 * w; }
          else if (g.lob?.state === 'dash') { sz *= 1.45; sx *= 0.85; sy *= 0.85; glow = 0.4; }
          else roll = Math.sin(time * 6 + g.id) * 0.08;
        }
        if (g.kind === 'prion') { y += 0.05 * Math.sin(time * 1.2 + g.id); if (g.priming) { glow = 1; const k = 1 + 0.2 * Math.sin(time * 26); sx *= k; sy *= k; sz *= k; } }
        if (g.kind === 'seed') { y += 0.1 + 0.08 * Math.sin(time * 5 + g.id); roll = Math.sin(time * 7 + g.id) * 0.2; }
        if (g.kind === 'toxo') {
          y += 0.06 * Math.sin(time * 3 + g.id); roll = Math.sin(time * 3 + g.id) * 0.08;
          if (g.telegraph) { const w = 1 - g.telegraph.t / (g.telegraph.dur ?? 1); glow = 0.3 + 0.7 * w; pitch = -0.5 * ease(Math.min(1, w * 1.5)); sy *= 1 + 0.12 * w; }   // rears back to spit
        }
        if (g.kind === 'strep') roll = Math.sin(time * 4 + g.id) * 0.12;
        if (g.kind === 'clot') { roll = Math.sin(time * 1.5 + g.id) * 0.1; sy *= 1 + 0.05 * Math.sin(time * 3 + g.id); }
        if (g.kind === 'staph') {
          y += 0.1 + 0.08 * Math.sin(time * 3 + g.id);
          if (g.telegraph) { const w = 1 - g.telegraph.t / (g.telegraph.dur ?? 1); glow = 0.3 + 0.7 * w; pitch = -0.35 * ease(Math.min(1, w * 1.5)); sy *= 1 + 0.1 * w; } // rears back to spit
        }
        if (K.k.boss) {
          roll = Math.sin(time * 1.2) * 0.05; if (g.kind === 'boss') yaw += 0.75; else if (g.kind === 'meningitis') yaw += 0.35; // three-quarter on, so the corkscrew shows
          if (g.raged) { sx *= 1.1; sy *= 1.1; sz *= 1.1; tr = 1.15; tg = 0.78; tb = 0.7; glow = Math.max(glow, 0.35 + 0.15 * Math.sin(time * 9)); } // enraged: swollen and flushed
          if (g.state === 'telegraph' && g.telegraph) { // rears up as the circle fills
            const w = 1 - g.telegraph.t / (g.telegraph.dur ?? 1.1);
            pitch = -0.3 * ease(Math.min(1, w * 1.4)); sy *= 1 + 0.12 * w; y += 0.5 * w; glow = 0.4 + 0.6 * w;
            roll += Math.sin(time * 40) * 0.03 * w;
          } else if (g.state === 'recover') { sy *= 0.84; sx *= 1.08; sz *= 1.08; y -= 0.15; tr = 1.1; tg = 1.0; tb = 0.7; } // dazed
          if (slamKick > 0) { const k = ease(slamKick); sy *= 1 - 0.22 * k; sx *= 1 + 0.12 * k; sz *= 1 + 0.12 * k; y -= 0.3 * k; }
        }
        let px = g.pos.x, pz = g.pos.z;
        if (g.held && engulf && engulf.id === g.id) { // being swallowed: slides into the cell and shrinks away
          const k = ease(Math.min(1, engulf.k));
          px += (player.pos.x - px) * k; pz += (player.pos.z - pz) * k;
          y += (0.75 - y) * k;
          const sh = 1 - 0.8 * k; sx *= sh; sy *= sh; sz *= sh;
          glow = 0.35;
        }
        _q.setFromAxisAngle(Y, yaw);
        if (pitch) _q.multiply(_qp.setFromAxisAngle(X, pitch));
        if (roll) _q.multiply(_qp.setFromAxisAngle(Z, roll));
        _m.compose(_p.set(px, y, pz), _q, _s.set(sx, sy, sz));
        K.mesh.setMatrixAt(i, _m);
        tint.setRGB(tr, tg, tb);
        K.mesh.setColorAt(i, tint);
        K.fx.setXYZ(i, fl, (g.id * 0.6180339) % 1, glow);
      }
      for (const name of Object.keys(kinds)) {
        const K = kinds[name];
        K.mesh.count = n[name]; K.mesh.visible = n[name] > 0; // a kind with none on screen is not drawn
        K.mesh.instanceMatrix.needsUpdate = true;
        K.mesh.instanceColor.needsUpdate = true;
        K.fx.needsUpdate = true;
      }
      for (const id of hpSeen.keys()) if (!alive.has(id)) { hpSeen.delete(id); flash.delete(id); }
      return drawn;
    },
    reset() { hpSeen.clear(); flash.clear(); slamKick = 0; for (const K of Object.values(kinds)) K.mesh.count = 0; },
    dispose() {
      for (const K of Object.values(kinds)) { K.mesh.geometry.dispose(); K.mat.dispose(); K.mesh.dispose?.(); }
      group.removeFromParent();
    },
  };
}
