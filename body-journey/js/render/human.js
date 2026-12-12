// A friendly stylised child, built from code only: round head with big eyes, a smile that opens into a wide "Aah", hair, a
// yellow shirt and blue shorts, waving one hand. Standing in the mouth's own frame: the mouth is at the origin, +x is to the
// right, +y up, +z out of the face toward whoever looks at it; the ride's mouth tube starts at the origin and runs into -z.
//
// The one clever part is the mouth. The head is a round surface with a real hole in front, and the hole's rim is lined by a ring of
// lips. setOpen(0..1) moves the rim: shut, it is a smiling line; open, it is a round opening exactly as wide as the mouth tube,
// so the camera can fly through it into the ride with nothing in between. Everything else is merged into one mesh (one draw
// call); the head, the lips and the waving forearm are three more.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shade } from './tissue.js';
import { createToyMaterial } from './toy.js';

export const MOUTH_RADIUS = 2.7;      // half the opening's width, a little over the tube's 2.64 at its start
const OPEN_Y = MOUTH_RADIUS;         // half its height when wide open
const Rx = 9, Rz = 9, Rym = 9;        // the head's radii
const TH0 = Math.asin(MOUTH_RADIUS / Rx);
const CZ = -Rz * Math.cos(TH0);       // the head's centre: the rim of the hole sits in the plane z = 0
// Height of the head above and below the mouth: taller above (forehead), shallower below (chin): 1.4 up, 0.85 down.
// Near the mouth it is a plain circle (so the shut-to-open morph there is small); the stretch grows with the distance from it.
const stretch = (phi) => { const s = Math.sin(phi); return 1.125 + 0.1 * s + 0.175 * s * Math.abs(s); };
const grow = (th) => { const k = Math.min(1, Math.max(0, (th - TH0) / 0.8)); return k * k * (3 - 2 * k); };
const natural = (th, phi) => [Rx * Math.sin(th) * Math.cos(phi), Rym * (1 + (stretch(phi) - 1) * grow(th)) * Math.sin(th) * Math.sin(phi), CZ + Rz * Math.cos(th)];

const SKIN = 0xe3a984, SKIN_DARK = 0xd4906c, HAIR = 0x3b2417, SHIRT = 0xf5b834, SHORTS = 0x3b78c8, SHOE = 0xd8433a, SOCK = 0xf4f4f8;
const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

let detail = 1; // 1 on a Mac; fewer segments on a phone and on the Pi
const lod = (n, min = 5) => Math.max(min, Math.round(n * detail));
const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function placed(geo, color, pos, scale = [1, 1, 1], quat = null) {
  shade(geo, rgb(color));
  _q.copy(quat ?? _q.identity()); _s.set(...scale); _p.set(...pos);
  geo.applyMatrix4(_m.compose(_p, _q, _s));
  return geo;
}
const sphere = (color, pos, r, scale = [1, 1, 1], quat) => placed(new THREE.SphereGeometry(r, lod(16), lod(12, 4)), color, pos, scale, quat);
/** A rounded limb from a to b. */
function limb(a, b, r, color, segs = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), lod(4, 2), lod(segs, 6));
  return placed(geo, color, A.clone().add(B).multiplyScalar(0.5).toArray(), [1, 1, 1], new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()));
}

/** The point of the head's front where (x, y) lies (search the grid), with its outward normal. For placing features. */
function surfaceAt(x, y) {
  let best = null, bd = Infinity;
  for (let th = 0.2; th < 1.5; th += 0.01) for (let phi = 0; phi < Math.PI * 2; phi += 0.02) {
    const p = natural(th, phi), d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (d < bd) { bd = d; best = [th, phi, p]; }
  }
  const [th, phi, p] = best, e = 1e-3;
  const a = natural(th + e, phi), b = natural(th, phi + e);
  const du = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], dv = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
  let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
  const l = Math.hypot(...n) || 1; n = n.map((c) => c / l);
  if (n[0] * (p[0]) + n[1] * p[1] + n[2] * (p[2] - CZ) < 0) n = n.map((c) => -c);
  return { pos: p, normal: n };
}

const SEG = { high: { lon: 48, rings: 30 }, low: { lon: 40, rings: 26 }, pi: { lon: 32, rings: 20 } };

export function buildHuman(tier = 'low') {
  detail = { high: 1, low: 0.8, pi: 0.6 }[tier] ?? 0.8;
  const { lon: M, rings: N } = SEG[tier] ?? SEG.low;
  const group = new THREE.Group();
  group.name = 'human';
  const toy = createToyMaterial({ rim: 0.3, gloss: 30 });
  const lipToy = createToyMaterial({ rim: 0.4, gloss: 50 });
  const skinToy = createToyMaterial({ rim: 0.28, gloss: 22 });

  // ── the head: a grid of rings around the mouth, with a hole at the front ──
  const ringTh = (i) => TH0 + (Math.PI - TH0) * Math.pow(i / N, 1.25);
  const base = new Float32Array((N + 1) * M * 3);
  for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) base.set(natural(ringTh(i), (j / M) * Math.PI * 2), (i * M + j) * 3);
  const pos = Float32Array.from(base);
  const col = new Float32Array(pos.length);
  const skin = rgb(SKIN);
  for (let k = 0; k < pos.length / 3; k++) col.set(skin, k * 3);
  const idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M;
    idx.push(a, c, b, b, c, d);
  }
  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  headGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  headGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((N + 1) * M * 2), 2));
  headGeo.setIndex(idx);
  const head = new THREE.Mesh(headGeo, skinToy);
  head.frustumCulled = false;
  group.add(head);

  // ── the lips: a soft ring swept along the hole's rim ──
  const CROSS = 8, lipPos = new Float32Array(M * CROSS * 3), lipCol = new Float32Array(M * CROSS * 3);
  const lipRgb = rgb(0xe0687a);
  for (let k = 0; k < M * CROSS; k++) lipCol.set(lipRgb, k * 3);
  const lipIdx = [];
  for (let j = 0; j < M; j++) for (let c = 0; c < CROSS; c++) {
    const a = j * CROSS + c, b = j * CROSS + ((c + 1) % CROSS), a2 = ((j + 1) % M) * CROSS + c, b2 = ((j + 1) % M) * CROSS + ((c + 1) % CROSS);
    lipIdx.push(a, a2, b, b, a2, b2);
  }
  const lipGeo = new THREE.BufferGeometry();
  lipGeo.setAttribute('position', new THREE.BufferAttribute(lipPos, 3));
  lipGeo.setAttribute('color', new THREE.BufferAttribute(lipCol, 3));
  lipGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(M * CROSS * 2), 2));
  lipGeo.setIndex(lipIdx);
  const lips = new THREE.Mesh(lipGeo, lipToy);
  lips.frustumCulled = false;
  group.add(lips);

  const fall = (i) => { const k = Math.min(1, Math.max(0, (ringTh(i) - TH0) / 0.9)); return 1 - k * k * (3 - 2 * k); }; // how far a ring follows the rim
  const ring0 = new Float32Array(M * 2);
  let currentOpen = -1;
  function setOpen(open) {
    open = Math.min(1, Math.max(0, Number.isFinite(open) ? open : 0));
    if (Math.abs(open - currentOpen) < 1e-6) return;
    currentOpen = open;
    const e = open * open * (3 - 2 * open);
    // the rim's target: shut, a smiling line; open, an ellipse as wide as the mouth tube
    for (let j = 0; j < M; j++) {
      const phi = (j / M) * Math.PI * 2, c = Math.cos(phi), s = Math.sin(phi);
      ring0[j * 2] = MOUTH_RADIUS * c;
      ring0[j * 2 + 1] = (0.1 + (OPEN_Y - 0.1) * e) * s + (1 - e) * 0.55 * c * c;
    }
    for (let i = 0; i <= N; i++) {
      const f = fall(i);
      if (f <= 0) { if (i > 0) break; }
      for (let j = 0; j < M; j++) {
        const k = (i * M + j) * 3, b0 = j * 3;
        pos[k] = base[k] + f * (ring0[j * 2] - base[b0]);
        pos[k + 1] = base[k + 1] + f * (ring0[j * 2 + 1] - base[b0 + 1]);
      }
    }
    headGeo.attributes.position.needsUpdate = true;
    headGeo.computeVertexNormals();
    // lips along the rim
    const T = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), O = new THREE.Vector3(), P = new THREE.Vector3();
    for (let j = 0; j < M; j++) {
      const a = ((j + 1) % M) * 2, b = ((j + M - 1) % M) * 2;
      T.set(ring0[a] - ring0[b], ring0[a + 1] - ring0[b + 1], 0).normalize();
      O.crossVectors(T, Z); // outward from the opening
      const thick = 0.42 + 0.12 * (1 - e), fat = 0.8;
      P.set(ring0[j * 2], ring0[j * 2 + 1], 0).addScaledVector(O, 0.12);
      for (let c = 0; c < CROSS; c++) {
        const ang = (c / CROSS) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        const k = (j * CROSS + c) * 3;
        lipPos[k] = P.x + O.x * ca * thick; lipPos[k + 1] = P.y + O.y * ca * thick; lipPos[k + 2] = sa * thick * fat;
      }
    }
    lipGeo.attributes.position.needsUpdate = true;
    lipGeo.computeVertexNormals();
  }
  setOpen(0);

  // ── everything else, merged ──
  const parts = [];
  const eyeDir = (n) => new THREE.Vector3(0.4 * n[0], 0.4 * n[1] + 0.05, 0.4 * n[2] + 0.6).normalize();
  for (const sx of [-1, 1]) {
    const s = surfaceAt(sx * 3.5, 7.4), d = eyeDir(s.normal);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    const at = (o) => new THREE.Vector3(...s.pos).addScaledVector(d, o).toArray();
    parts.push(sphere(0xffffff, at(0.15), 2.0, [1, 1.1, 0.55], q));              // white of the eye
    parts.push(sphere(0x6a3b22, at(0.85), 1.38, [1, 1, 0.4], q));                // iris
    parts.push(sphere(0x140a08, at(1.1), 0.78, [1, 1, 0.4], q));                 // pupil
    parts.push(sphere(0xffffff, new THREE.Vector3(...s.pos).addScaledVector(d, 1.3).add(new THREE.Vector3(-0.5 * sx, 0.6, 0)).toArray(), 0.4, [1, 1, 0.6], q)); // sparkle
    const b = surfaceAt(sx * 3.9, 9.8);
    parts.push(placed(new THREE.CapsuleGeometry(0.4, 2.8, 2, lod(8, 5)), HAIR, [b.pos[0], b.pos[1], b.pos[2] + 0.5], [1, 1, 0.7], new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - sx * 0.14)))); // eyebrow, raised
    const ch = surfaceAt(sx * 6.3, 4.3);
    parts.push(sphere(0xf08a86, [ch.pos[0], ch.pos[1], ch.pos[2] + 0.1], 1.6, [1, 0.8, 0.14])); // blush
    // ear
    parts.push(sphere(SKIN_DARK, [sx * 9.0, 3.6, CZ + 0.2], 1.0, [0.55, 1.9, 1.5]));
    parts.push(sphere(0xd47f6a, [sx * 9.3, 3.6, CZ + 0.3], 0.62, [0.4, 1.2, 0.9]));
  }
  const nose = surfaceAt(0, 5.0);
  parts.push(sphere(SKIN_DARK, [0, 4.9, nose.pos[2] + 0.75], 1.1, [1, 0.9, 0.85]));
  // hair: the back and top of the head, a little proud of the skin, with a fringe of tufts along the hairline
  {
    const hp = [], hi = [], keep = (i, j) => {
      const k = (i * M + j) * 3, x = base[k], y = base[k + 1], z = base[k + 2];
      return (y > 10.2 - 0.02 * x * x) || (z < -9.6 && y > -0.5 && Math.abs(x) < 8.7);
    };
    const map = new Map();
    const vert = (i, j) => {
      const key = i * M + j;
      if (!map.has(key)) {
        const k = key * 3, nx = base[k], ny = base[k + 1], nz = base[k + 2] - CZ;
        const l = Math.hypot(nx / Rx, ny / 12, nz / Rz) || 1;
        const o = 0.55;
        map.set(key, hp.length / 3);
        hp.push(base[k] + (nx / (Rx * Rx)) / l * o * 1.5, base[k + 1] + (ny / 144) / l * o * 1.5, base[k + 2] + (nz / (Rz * Rz)) / l * o * 1.5);
      }
      return map.get(key);
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const b = (j + 1) % M;
      if (keep(i, j) && keep(i, b) && keep(i + 1, j) && keep(i + 1, b)) hi.push(vert(i, j), vert(i + 1, j), vert(i, b), vert(i, b), vert(i + 1, j), vert(i + 1, b));
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    hg.setIndex(hi);
    hg.computeVertexNormals();
    hg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(hp.length / 3 * 2), 2));
    parts.push(shade(hg, rgb(HAIR)));
    for (let k = -2; k <= 2; k++) {
      const x = k * 3.2, s = surfaceAt(x, 10.2 - 0.02 * x * x);
      const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, -k * 0.2));
      parts.push(placed(new THREE.CapsuleGeometry(1.0, 1.6, 2, lod(8, 5)), HAIR, [s.pos[0], s.pos[1] + 0.2, s.pos[2] + 0.1], [1, 1, 0.8], lean));
    }
  }

  // neck, torso, shorts, legs, shoes
  parts.push(placed(new THREE.CylinderGeometry(3.7, 4.2, 9, lod(16)), SKIN, [0, -8, -8.8]));
  parts.push(placed(new THREE.CapsuleGeometry(8.3, 24, lod(6, 3), lod(18, 8)), SHIRT, [0, -33, -8.8], [1.07, 1, 0.74]));
  parts.push(placed(new THREE.CapsuleGeometry(8.5, 5, lod(6, 3), lod(18, 8)), SHORTS, [0, -56, -8.8], [1.07, 1, 0.78]));
  for (const sx of [-1, 1]) {
    parts.push(limb([sx * 4.5, -58, -8.8], [sx * 4.8, -69, -8.8], 3.7, SHORTS));
    parts.push(limb([sx * 4.8, -66, -8.8], [sx * 4.9, -96, -8.8], 3.0, SKIN));
    parts.push(limb([sx * 4.9, -92, -8.8], [sx * 4.9, -99, -8.8], 3.1, SOCK));
    parts.push(sphere(SHOE, [sx * 4.9, -100.6, -6.4], 3.3, [1, 0.72, 1.55]));
  }
  // left arm (the person's left is +x here, nearer the first camera)... hanging; right one waves in its own mesh
  parts.push(limb([-10.4, -17, -8.8], [-13.4, -30, -8.2], 2.7, SHIRT));
  parts.push(limb([-13.4, -27.5, -8.2], [-13.2, -43, -6.8], 2.3, SKIN));
  parts.push(sphere(SKIN, [-13.1, -46, -6.4], 2.6));
  // the waving arm: upper arm out to the side (nearer the first camera), then a forearm that swings
  const sh = [10.4, -17, -8.8], el = [19.6, -22, -7.2];
  parts.push(limb(sh, el, 2.7, SHIRT));
  parts.push(sphere(SHIRT, sh, 3.3, [1, 1, 1]));
  // the floor: a round stage, with a soft darker patch under the feet
  const floorY = -103.9;
  parts.push(placed(new THREE.CylinderGeometry(58, 60, 1.2, lod(40, 16)), 0x9a8fc4, [0, floorY - 0.6, -8]));
  parts.push(placed(new THREE.CylinderGeometry(20, 20, 0.2, lod(32, 14)), 0x7d72ab, [0, floorY + 0.05, -8], [1, 1, 0.75]));
  const body = new THREE.Mesh(mergeGeometries(parts, false), toy);
  body.frustumCulled = false;
  group.add(body);

  // the forearm and hand, hinged at the elbow so it can wave
  const wave = new THREE.Group();
  wave.position.set(...el);
  const fore = [limb([0, 0, 0], [0.8, 12.5, 0.8], 2.3, SKIN), sphere(SKIN, [1.0, 14.8, 1.0], 2.9, [1, 1.05, 0.8])];
  for (let k = 0; k < 4; k++) fore.push(sphere(SKIN, [-1.7 + k * 1.15, 17.6 - (k === 1 || k === 2 ? 0.5 : 0), 1.1], 0.78, [1, 1.7, 0.8]));
  fore.push(sphere(SKIN, [-2.9, 15.6, 1.2], 0.8, [1, 1.5, 0.8]));
  const forearm = new THREE.Mesh(mergeGeometries(fore, false), toy);
  forearm.frustumCulled = false;
  wave.add(forearm);
  group.add(wave);

  return {
    group, head, lips, body, forearm, setOpen,
    /** Where the head's front is, for the camera and the ship to aim at. */
    mouth: new THREE.Vector3(0, 0, 0),
    update(time, open) {
      setOpen(open);
      wave.rotation.z = -0.25 + Math.sin(time * 5.2) * 0.42;
    },
    dispose() {
      for (const o of [head, lips, body, forearm]) o.geometry.dispose();
      toy.dispose(); lipToy.dispose(); skinToy.dispose();
    },
  };
}
