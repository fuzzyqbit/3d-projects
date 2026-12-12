// The brain's cast, as geometry and shaders: neurons (a glowing cell body with branching dendrites, tiny spines and the start of an
// axon), astrocytes (stars with flat end-feet), microglia (small, restless, ramified), myelinated axons (white sausage-shaped
// sheaths with golden bare gaps, the nodes of Ranvier, and a signal that leaps from node to node), and the pieces of a synapse.
// All of it is one fresnel/emissive pass, no lights, vertex colours, instancing, with everything that moves worked out on the graphics
// chip from the clock. Cool blue and violet with gold electricity, so it is unlike the warm red worlds before it.
import * as THREE from 'three';
import { createRng } from './tissue.js';

const TAU = Math.PI * 2;
const hexRgb = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const _v = new THREE.Vector3();

// ───────────────────────── a little geometry builder ─────────────────────────
/**
 * Collects tubes and balls into one BufferGeometry with the attributes the shaders read: position, normal, color,
 * aD (distance along the branch from the cell body: what a travelling signal is measured in) and aKind (0 body, 1 branch, 2 spine/foot).
 */
export function createBuilder() {
  const P = [], N = [], C = [], D = [], K = [], I = [];
  const frameOf = (pts) => { // a ring frame carried along a polyline
    const out = [];
    let nrm = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!nrm) { nrm = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); nrm.addScaledVector(t, -nrm.dot(t)).normalize(); }
      else nrm.addScaledVector(t, -nrm.dot(t)).normalize();
      out.push({ t, n: nrm.clone(), b: new THREE.Vector3().crossVectors(t, nrm) });
    }
    return out;
  };
  const api = {
    /** A tube through `pts` (each [x,y,z]) with a radius at each point and a colour at each (or one for all). d0 is aD at the start. */
    tube(pts, rads, { sides = 5, col = [1, 1, 1], colEnd = null, d0 = 0, kind = 1, cap = true, flat = false } = {}) {
      const fr = frameOf(pts), base = P.length;
      let d = d0;
      for (let i = 0; i < pts.length; i++) {
        if (i && !flat) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        const c = colEnd ? mix3(col, colEnd, i / (pts.length - 1)) : col;
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * TAU, cs = Math.cos(a), sn = Math.sin(a);
          const nx = fr[i].n.x * cs + fr[i].b.x * sn, ny = fr[i].n.y * cs + fr[i].b.y * sn, nz = fr[i].n.z * cs + fr[i].b.z * sn;
          P.push([pts[i][0] + nx * rads[i], pts[i][1] + ny * rads[i], pts[i][2] + nz * rads[i]]); N.push([nx, ny, nz]); C.push(c); D.push(d); K.push(kind);
        }
      }
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
        const a = base + i * (sides + 1) + j, b = a + 1, c = a + sides + 1, e = c + 1;
        I.push(a, c, b, b, c, e);
      }
      void cap;
      return d;
    },
    /** A slightly lumpy ball. squash scales its axes; bump is how lumpy (0 is smooth). */
    ball(at, r, col, { seg = 8, kind = 0, d = 0, squash = [1, 1, 1], bump = 0, seed = 1, colEnd = null, hole = null } = {}) {
      const rand = createRng(seed), ph = [rand() * 6, rand() * 6, rand() * 6], base = P.length, rows = Math.max(4, Math.round(seg * 0.75));
      for (let i = 0; i <= rows; i++) {
        const v = i / rows, pol = v * Math.PI;
        for (let j = 0; j <= seg; j++) {
          const u = (j / seg) * TAU, x = Math.sin(pol) * Math.cos(u), y = Math.cos(pol), z = Math.sin(pol) * Math.sin(u);
          const k = 1 + bump * (Math.sin(x * 3 + ph[0]) * Math.sin(y * 3 + ph[1]) + Math.sin(z * 4 + ph[2]) * 0.5);
          P.push([at[0] + x * r * squash[0] * k, at[1] + y * r * squash[1] * k, at[2] + z * r * squash[2] * k]);
          N.push([x / squash[0], y / squash[1], z / squash[2]]);
          C.push(colEnd ? mix3(col, colEnd, v) : col); D.push(d); K.push(kind);
        }
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, e = c + 1;
        if (hole && [a, b, c, e].every((q) => N[q][0] * hole[0] + N[q][1] * hole[1] + N[q][2] * hole[2] > hole[3])) continue;   // a window cut into the side
        I.push(a, b, c, b, e, c);
      }
    },
    build() {
      const g = new THREE.BufferGeometry(), n = P.length;
      const flat = (A, w) => { const f = new Float32Array(n * w); A.forEach((v, i) => { if (w === 1) f[i] = v; else f.set(v, i * w); }); return f; };
      g.setAttribute('position', new THREE.BufferAttribute(flat(P, 3), 3));
      const nn = N.map((v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; });
      g.setAttribute('normal', new THREE.BufferAttribute(flat(nn, 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(flat(C, 3), 3));
      g.setAttribute('aD', new THREE.BufferAttribute(flat(D, 1), 1));
      g.setAttribute('aKind', new THREE.BufferAttribute(flat(K, 1), 1));
      g.setIndex(I);
      g.computeBoundingSphere();
      return g;
    },
    get count() { return P.length; },
  };
  return api;
}

// ───────────────────────── the cell material ─────────────────────────
const CELL_VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aD, aKind;
  uniform float uTime, uWiggle, uBreath;
  varying vec3 vN, vWorld, vColor;
  varying float vD, vKind, vPh;
  void main() {
    vec3 p = position;
    float ph = instanceMatrix[3].x * 0.61 + instanceMatrix[3].y * 0.53 + instanceMatrix[3].z * 0.47;
    float sw = uWiggle * aD * 0.012;
    p += vec3(sin(uTime * 0.9 + ph + aD * 0.7), cos(uTime * 0.8 + ph * 1.3 + aD * 0.9), sin(uTime * 0.7 + ph * 0.7 + aD * 0.5)) * sw * min(aD, 6.0);
    if (aKind < 0.5) p += normal * uBreath * sin(uTime * 1.7 + ph + position.y * 3.0);   // the cell body swells and settles
    mat4 im = modelMatrix * instanceMatrix;
    vec4 wp = im * vec4(p, 1.0);
    vN = normalize(mat3(im) * normal);
    vWorld = wp.xyz;
    vColor = color;
    #ifdef USE_INSTANCING_COLOR
      vColor *= instanceColor;
    #endif
    vD = aD; vKind = aKind; vPh = fract(ph * 0.37);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const CELL_FRAG = /* glsl */ `
  uniform float uTime, uPulse, uFogDen, uMaxD, uGlow, uSweep, uBase;
  uniform vec3 uRim, uGlowCol, uSigCol, uFog;
  varying vec3 vN, vWorld, vColor;
  varying float vD, vKind, vPh;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = abs(dot(N, V));
    float fres = pow(1.0 - nv, 2.3);
    float atten = 1.0 / (1.0 + 0.004 * dist * dist);
    float soma = 1.0 - step(0.5, vKind);
    vec3 col = vColor * (uBase + 0.62 * nv * atten);
    // lit from within: the cell body most of all, flickering softly
    float flick = 0.72 + 0.28 * sin(uTime * 1.3 + vPh * 40.0);
    col += uGlowCol * uGlow * (soma * 0.75 + 0.14) * flick * (0.45 + 0.55 * (1.0 - nv * 0.7));
    // a signal leaves the cell body now and then and runs out along the branches
    float cyc = 5.0 + vPh * 6.0, u = fract(uTime / cyc + vPh * 3.0);
    float front = u * uMaxD * 1.5;
    float sig = exp(-pow((vD - front) / 1.2, 2.0)) * (1.0 - u) * step(0.5, vKind);
    col += uSigCol * sig * uSweep * (0.55 + fres);
    col += uSigCol * soma * pow(1.0 - u, 7.0) * uSweep * 0.9;
    col += uRim * fres * (0.9 + 0.25 * uPulse) * mix(1.0, 0.5, step(0.5, vKind));   // the thin branches glow less at their edges than the cell body
    col += vec3(1.0, 0.96, 0.92) * pow(nv, 36.0) * 0.35 * atten * (1.0 - 0.6 * step(0.5, vKind));
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** style: rim, glow (colour lit from within), sig (the travelling signal's colour), fog, fogDen, glowK, sweep (0 none .. 1), wiggle, breath, maxD, base. */
export function createCellMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const mat = new THREE.ShaderMaterial({
    vertexShader: CELL_VERT, fragmentShader: CELL_FRAG,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 },
      uWiggle: { value: style.wiggle ?? 1 }, uBreath: { value: style.breath ?? 0.03 }, uMaxD: { value: style.maxD ?? 9 },
      uRim: { value: c(style.rim, 0x8a9cff) }, uGlowCol: { value: c(style.glow, 0xc27aff) }, uSigCol: { value: c(style.sig, 0xffd878) }, uFog: { value: c(style.fog, 0x07051a) },
      uFogDen: { value: style.fogDen ?? 0.02 }, uGlow: { value: style.glowK ?? 0.7 }, uSweep: { value: style.sweep ?? 1 }, uBase: { value: style.base ?? 0.22 },
    },
  });
  mat.userData.tissue = true;
  return mat;
}

// ───────────────────────── neurons ─────────────────────────
/**
 * A neuron, centred on its cell body (radius about 1.5). Dendrites branch out in all directions (`depth` levels of forks), dotted
 * with spines, and a short thick stub of axon leaves one side (+z). `seed` makes each variant different. Colours: a pink-violet body
 * fading to cool blue branches with pale tips.
 */
export function neuronGeometry(seed = 1, { depth = 3, sides = 5, seg = 12, spines = true } = {}) {
  const rand = createRng(seed), B = createBuilder();
  const body = hexRgb(0xd870f0), body2 = hexRgb(0x9a5af0), stem = hexRgb(0x4a62d8), tip = hexRgb(0x8ab4ff), axonC = hexRgb(0xd8d0ff);
  const R = 1.35 + rand() * 0.35;
  B.ball([0, 0, 0], R, body, { seg, kind: 0, squash: [1, 0.92 + rand() * 0.2, 1.05], bump: 0.07, seed: seed * 7 + 1, colEnd: body2 });
  B.ball([0, 0, 0], R * 0.001, body, { seg: 4, kind: 0 }); // (keeps the kind-0 range non-empty for tiny tiers)
  // the nucleus peeks through as a paler glow: drawn as a slightly smaller, brighter ball just under the skin
  B.ball([R * 0.12, R * 0.05, 0], R * 0.62, hexRgb(0xffe0ff), { seg: Math.max(6, seg - 4), kind: 0, bump: 0.05, seed: seed * 3 });
  const grow = (p, dir, r, d, lev, len) => {
    const pts = [p], rads = [r], n = 4;
    let q = [...p], dd = [...dir];
    for (let i = 1; i <= n; i++) {
      const j = 0.22;
      dd = norm([dd[0] + (rand() - 0.5) * j, dd[1] + (rand() - 0.5) * j, dd[2] + (rand() - 0.5) * j]);
      q = [q[0] + dd[0] * len / n, q[1] + dd[1] * len / n, q[2] + dd[2] * len / n];
      pts.push(q); rads.push(r * (1 - 0.38 * (i / n)));
    }
    const k = lev / depth;
    const end = B.tube(pts, rads, { sides, col: mix3(stem, tip, k), colEnd: mix3(stem, tip, (lev + 1) / depth), d0: d, kind: 1 });
    if (spines && lev >= 1) for (let s = 0; s < 3; s++) {
      const m = 1 + Math.floor(rand() * n), a = rand() * TAU, o = [Math.cos(a), Math.sin(a), (rand() - 0.5)];
      const at = [pts[m][0] + o[0] * rads[m], pts[m][1] + o[1] * rads[m], pts[m][2] + o[2] * rads[m]];
      B.ball(at, 0.1, tip, { seg: 4, kind: 2, d: end });
    }
    if (lev < depth) {
      const nb = lev === 0 && rand() < 0.5 ? 3 : 2;
      for (let b = 0; b < nb; b++) {
        const spread = 0.6 + rand() * 0.35, a = (b / nb) * TAU + rand();
        const perp = norm(cross(dd, Math.abs(dd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), perp2 = cross(dd, perp);
        const nd = norm([dd[0] + (perp[0] * Math.cos(a) + perp2[0] * Math.sin(a)) * spread, dd[1] + (perp[1] * Math.cos(a) + perp2[1] * Math.sin(a)) * spread, dd[2] + (perp[2] * Math.cos(a) + perp2[2] * Math.sin(a)) * spread]);
        grow(q, nd, r * 0.72, end, lev + 1, len * (0.74 + rand() * 0.12));
      }
    }
  };
  const nPrim = depth >= 3 ? 6 + Math.floor(rand() * 2) : 5;
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < nPrim; i++) {
    const y = 1 - ((i + 0.5) / nPrim) * 2 * 0.86, rr = Math.sqrt(1 - y * y), th = ga * i + seed;
    const d = norm([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    if (d[2] > 0.6) continue; // the axon's side stays clear
    grow([d[0] * R * 0.9, d[1] * R * 0.9, d[2] * R * 0.9], d, 0.3, 0.3, 0, 2.6 + rand() * 1.0);
  }
  // the axon stub: a thick pale hillock tapering away
  B.tube([[0, 0, R * 0.8], [0, 0.05, R + 1.2], [0.1, 0.1, R + 2.6], [0.2, 0.1, R + 4.2]], [0.5, 0.3, 0.22, 0.18], { sides, col: axonC, colEnd: hexRgb(0xffffff), d0: 0, kind: 2 });
  return B.build();
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** An astrocyte: a pale gold-violet star with forked arms ending in flat feet. */
export function astrocyteGeometry(seed = 3, { sides = 5, seg = 10 } = {}) {
  const rand = createRng(seed), B = createBuilder();
  const body = hexRgb(0xe8c878), arm = hexRgb(0xd8a8ff), foot = hexRgb(0xfff0c0);
  B.ball([0, 0, 0], 1.0, body, { seg, kind: 0, bump: 0.08, seed, colEnd: hexRgb(0xd8a0e8) });
  const ga = Math.PI * (3 - Math.sqrt(5));
  const N = 9;
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 2, rr = Math.sqrt(1 - y * y), th = ga * i + seed;
    const d = norm([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    const pts = [[d[0] * 0.8, d[1] * 0.8, d[2] * 0.8]], rads = [0.2];
    let q = pts[0], dd = d;
    const len = 2.4 + rand() * 1.4;
    for (let k = 1; k <= 3; k++) {
      dd = norm([dd[0] + (rand() - 0.5) * 0.5, dd[1] + (rand() - 0.5) * 0.5, dd[2] + (rand() - 0.5) * 0.5]);
      q = [q[0] + dd[0] * len / 3, q[1] + dd[1] * len / 3, q[2] + dd[2] * len / 3];
      pts.push(q); rads.push(0.2 * (1 - 0.45 * k / 3));
    }
    const end = B.tube(pts, rads, { sides, col: arm, colEnd: foot, kind: 1 });
    const nrm = dd;
    // a fork and a flat foot (an end-foot) at the tip
    for (const s of [-1, 1]) {
      const side = norm(cross(nrm, [0.3, 1, 0.2])), f = [q[0] + side[0] * 0.55 * s + nrm[0] * 0.4, q[1] + side[1] * 0.55 * s + nrm[1] * 0.4, q[2] + side[2] * 0.55 * s + nrm[2] * 0.4];
      B.tube([q, [(q[0] + f[0]) / 2, (q[1] + f[1]) / 2, (q[2] + f[2]) / 2], f], [0.11, 0.09, 0.07], { sides: 4, col: arm, colEnd: foot, d0: end, kind: 1 });
      B.ball(f, 0.36, foot, { seg: 6, kind: 2, d: end + 0.6, squash: [1, 0.35, 1] });
    }
  }
  return B.build();
}

/** A microglia: a small bright cell body with thin, branching, restless arms. */
export function microgliaGeometry(seed = 5, { sides = 4, seg = 8 } = {}) {
  const rand = createRng(seed), B = createBuilder();
  const body = hexRgb(0x9ff0ff), arm = hexRgb(0x6ad0ff), tip = hexRgb(0xe8ffff);
  B.ball([0, 0, 0], 0.5, body, { seg, kind: 0, bump: 0.1, seed, squash: [1.1, 0.9, 1] });
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 7; i++) {
    const y = 1 - ((i + 0.5) / 7) * 2, rr = Math.sqrt(1 - y * y), th = ga * i + seed * 2;
    let d = norm([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    const pts = [[d[0] * 0.4, d[1] * 0.4, d[2] * 0.4]], rads = [0.1];
    let q = pts[0];
    for (let k = 1; k <= 3; k++) {
      d = norm([d[0] + (rand() - 0.5) * 0.7, d[1] + (rand() - 0.5) * 0.7, d[2] + (rand() - 0.5) * 0.7]);
      q = [q[0] + d[0] * 0.8, q[1] + d[1] * 0.8, q[2] + d[2] * 0.8];
      pts.push(q); rads.push(0.1 * (1 - 0.55 * k / 3));
    }
    const end = B.tube(pts, rads, { sides, col: arm, colEnd: tip, kind: 1 });
    // two small twigs off the end
    for (const s of [-1, 1]) {
      const side = norm(cross(d, [0.2, 1, 0.3]));
      B.tube([q, [q[0] + side[0] * 0.3 * s + d[0] * 0.3, q[1] + side[1] * 0.3 * s + d[1] * 0.3, q[2] + side[2] * 0.3 * s + d[2] * 0.3]], [0.045, 0.02], { sides: 3, col: tip, d0: end, kind: 1 });
    }
  }
  return B.build();
}

/** Chunks of debris and dead-cell scraps for the microglia to find: small angular lumps, dull and cool. */
export function debrisGeometry() {
  const g = new THREE.IcosahedronGeometry(0.28, 0);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), D = new Float32Array(n), K = new Float32Array(n).fill(2);
  for (let i = 0; i < n; i++) { col.set(hexRgb(0x5a4a78), i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aD', new THREE.BufferAttribute(D, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 1));
  g.deleteAttribute('uv');
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
/**
 * Instance `spots` [{pos, scale, quat?, colour?: [r,g,b], key}] of a geometry, sorted by `key` and cut into `chunks` InstancedMeshes so the
 * ones behind the ship are culled by the camera. Returns the meshes.
 */
export function instanceCells(geometry, material, spots, { chunks = 4 } = {}) {
  const sorted = [...spots].sort((a, b) => (a.key ?? 0) - (b.key ?? 0)), out = [];
  const per = Math.max(1, Math.ceil(sorted.length / chunks));
  for (let c = 0; c < sorted.length; c += per) {
    const part = sorted.slice(c, c + per), mesh = new THREE.InstancedMesh(geometry, material, part.length);
    part.forEach((s, i) => {
      _q.copy(s.quat ?? _q.identity());
      _m.compose(_p.set(...s.pos), _q, _s.setScalar(s.scale ?? 1));
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, _c.setRGB(...(s.colour ?? [1, 1, 1])));
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  return out;
}

// ───────────────────────── axons ─────────────────────────
const AXON_VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aS, aNode;
  attribute vec3 aInfo;            // x: start offset in hops, y: hops along this axon, z: speed in hops per phase unit
  uniform float uPhase, uHop;
  varying vec3 vN, vWorld, vColor;
  varying float vNode, vPulse, vHit;
  void main() {
    float hops = mod(uPhase * aInfo.z + aInfo.x, aInfo.y + 3.0);   // where the signal is, in hops, then a rest before it comes again
    float h = floor(hops), f = fract(hops);
    float leap = smoothstep(0.38, 0.8, f);                         // it waits at a node, then leaps to the next
    float at = (h + leap) * uHop;
    vPulse = exp(-pow((aS - at) / (uHop * 0.26), 2.0));
    vHit = exp(-pow((aS - h * uHop) / (uHop * 0.1), 2.0)) * (1.0 - leap) * smoothstep(0.0, 0.2, f);   // the node it is resting on flares
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vWorld = wp.xyz;
    vColor = color;
    vNode = aNode;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const AXON_FRAG = /* glsl */ `
  uniform float uTime, uFogDen, uGlow;
  uniform vec3 uRim, uSig, uNodeCol, uFog;
  varying vec3 vN, vWorld, vColor;
  varying float vNode, vPulse, vHit;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = abs(dot(N, V));
    float fres = pow(1.0 - nv, 2.2);
    float atten = 1.0 / (1.0 + 0.004 * dist * dist);
    vec3 col = vColor * (0.26 + 0.6 * nv * atten);
    col += vColor * 0.18 * (1.0 - nv);                                               // pearly: a little light through the wrapping
    col += uNodeCol * vNode * (0.45 + 0.25 * sin(uTime * 2.0 + vWorld.x));            // the bare gaps glow gold
    col += uSig * vPulse * uGlow * (0.55 + 0.8 * fres);                              // the signal
    col += uSig * vHit * vNode * 1.1;                                                // flaring at the node
    col += uRim * fres * 0.8;
    col += vec3(1.0, 0.97, 0.93) * pow(nv, 40.0) * 0.4 * atten * (1.0 - vNode);
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export function createAxonMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const mat = new THREE.ShaderMaterial({
    vertexShader: AXON_VERT, fragmentShader: AXON_FRAG,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, uPhase: { value: 0 }, uHop: { value: style.hop ?? 6.5 },
      uFogDen: { value: style.fogDen ?? 0.02 }, uGlow: { value: style.glowK ?? 1.0 }, uFog: { value: c(style.fog, 0x07051a) },
      uRim: { value: c(style.rim, 0x9cb0ff) }, uSig: { value: c(style.sig, 0xffd070) }, uNodeCol: { value: c(style.node, 0xc89030) },
    },
  });
  mat.userData.tissue = true;
  return mat;
}

/**
 * Myelinated axons. `cables` is [{pts: [[x,y,z]...] (a path to follow), r (the sheath radius), phase, speed}]. Each is cut into internodes
 * `hop` long: a white sausage-shaped sheath that pinches to a thin golden gap (a node of Ranvier) at each end. All in one geometry.
 */
export function axonGeometry(cables, { hop = 6.5, step = 0.6, sides = 7 } = {}) {
  const P = [], N = [], C = [], S = [], ND = [], INFO = [], I = [];
  const sheath = hexRgb(0xe8eaff), sheath2 = hexRgb(0xb8c4ff), bare = hexRgb(0xffd070);
  for (const cab of cables) {
    const curve = new THREE.CatmullRomCurve3(cab.pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const L = curve.getLength(), n = Math.max(8, Math.ceil(L / step));
    const hops = Math.max(1, Math.floor(L / hop));
    const base = P.length;
    let nrm = null, last = null;
    for (let i = 0; i <= n; i++) {
      const u = i / n, c = curve.getPointAt(u), t = curve.getTangentAt(u), s = u * L;
      if (!nrm) { nrm = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); }
      nrm = nrm.clone().addScaledVector(t, -nrm.dot(t)).normalize();
      const bn = new THREE.Vector3().crossVectors(t, nrm);
      const f = (s % hop) / hop, e = Math.min(f, 1 - f), nodeK = 1 - smooth(0.0, 0.07, e);
      const sh = Math.pow(smooth(0.0, 0.17, e), 0.6), tip = smooth(0, 3.0, Math.min(s, L - s)), rad = cab.r * (0.34 + 0.66 * sh) * (0.94 + 0.06 * Math.sin(s * 0.9)) * (0.05 + 0.95 * tip);   // the ends taper away
      const col = mix3(sheath2, sheath, sh);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU, cs = Math.cos(a), sn = Math.sin(a);
        const nx = nrm.x * cs + bn.x * sn, ny = nrm.y * cs + bn.y * sn, nz = nrm.z * cs + bn.z * sn;
        P.push([c.x + nx * rad, c.y + ny * rad, c.z + nz * rad]); N.push([nx, ny, nz]);
        C.push(mix3(col, bare, nodeK)); S.push(s); ND.push(nodeK); INFO.push([cab.phase ?? 0, hops, cab.speed ?? 1]);
      }
      last = c;
    }
    void last;
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) {
      const a = base + i * (sides + 1) + j, b = a + 1, c2 = a + sides + 1, e = c2 + 1;
      I.push(a, c2, b, b, c2, e);
    }
  }
  const g = new THREE.BufferGeometry(), nv = P.length;
  const flat = (A, w) => { const f = new Float32Array(nv * w); A.forEach((v, i) => { if (w === 1) f[i] = v; else f.set(v, i * w); }); return f; };
  g.setAttribute('position', new THREE.BufferAttribute(flat(P, 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(flat(N, 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(flat(C, 3), 3));
  g.setAttribute('aS', new THREE.BufferAttribute(flat(S, 1), 1));
  g.setAttribute('aNode', new THREE.BufferAttribute(flat(ND, 1), 1));
  g.setAttribute('aInfo', new THREE.BufferAttribute(flat(INFO, 3), 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}
function smooth(a, b, x) { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); }
export { smooth as smoothstep, hexRgb, norm as norm3, cross as cross3 };

// ───────────────────────── the synapse ─────────────────────────
const SYN_VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aD, aKind;
  uniform float uGrow;
  varying vec3 vN, vWorld, vColor;
  varying float vGroup, vThresh, vSwell;
  void main() {
    vec3 p = position;
    float head = step(4.5, aKind);                              // 5: the spine head, which swells as the synapse is strengthened
    p += normal * head * uGrow * 0.55;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vWorld = wp.xyz;
    vColor = color;
    vGroup = aD;
    vThresh = (aKind > 2.5 && aKind < 4.5) ? aKind - 3.0 : -1.0;  // 3..4: a receptor, which lights once the synapse is strong enough
    vSwell = head;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const SYN_FRAG = /* glsl */ `
  uniform float uTime, uFogDen, uGrow;
  uniform vec3 uFlash, uRim, uSig, uFog;      // uFlash: how lit the sending side, the receiving side and the receptors are (0..1)
  varying vec3 vN, vWorld, vColor;
  varying float vGroup, vThresh, vSwell;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = abs(dot(N, V));
    float fres = pow(1.0 - nv, 2.2);
    float atten = 1.0 / (1.0 + 0.004 * dist * dist);
    vec3 col = vColor * (0.24 + 0.7 * nv * atten);
    float fl = vGroup < 0.5 ? uFlash.x : (vGroup < 1.5 ? uFlash.y : uFlash.z);
    float on = 1.0;
    if (vThresh >= 0.0) on = smoothstep(vThresh - 0.04, vThresh + 0.04, uGrow);   // an unlit receptor stays a dull grey
    col = mix(col, vec3(dot(col, vec3(0.33))) * 0.8, (1.0 - on) * 0.8);
    col += uSig * fl * on * (0.22 + 1.1 * fres + 0.35 * nv);
    col += uRim * fres * 0.75;
    col += vec3(1.0, 0.97, 0.93) * pow(nv, 36.0) * 0.3 * atten;
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export function createSynapseMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const mat = new THREE.ShaderMaterial({
    vertexShader: SYN_VERT, fragmentShader: SYN_FRAG,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, uGrow: { value: style.grow ?? 1 },
      uFlash: { value: new THREE.Vector3() }, uFogDen: { value: style.fogDen ?? 0.02 },
      uRim: { value: c(style.rim, 0x9cb0ff) }, uSig: { value: c(style.sig, 0xffd070) }, uFog: { value: c(style.fog, 0x07051a) },
    },
  });
  mat.userData.tissue = true;
  return mat;
}

/**
 * One synapse in its own frame: +z is the way the ship travels, the sending bouton is at -x and the receiving spine head at +x, with
 * a gap `cleft` wide between them. The bouton has a window cut into its face so its vesicles, mitochondria and the inside of the
 * cell show; the receiving head carries receptors that light as the signal arrives. Group ids in aD: 0 sending, 1 receiving, 2 receptors.
 */
export function synapseGeometry({ cleft = 6, seed = 4, detail = 1, vesicles = 16, receptors = 16 } = {}) {
  const rand = createRng(seed), B = createBuilder();
  const preC = hexRgb(0xb88aff), preC2 = hexRgb(0x7a5ae0), postC = hexRgb(0xff9ac8), postC2 = hexRgb(0xc86ae8), vesC = hexRgb(0xffe08a), mitoC = hexRgb(0xffb070), recC = hexRgb(0xfff2c8), axC = hexRgb(0xe8e0ff);
  const seg = detail >= 1 ? 16 : 10, h = cleft / 2;
  const R = 4.6, sq = 0.62, cx = -(h + sq * R);
  B.ball([cx, 0, 0], R, preC, { seg, kind: 0, d: 0, squash: [sq, 1, 1], bump: 0.04, seed, colEnd: preC2, hole: [1, 0, 0, 0.74] });
  // the sending axon, thin, running off into the dark
  B.tube([[cx - 1.8, 0.3, -0.5], [cx - 4, 1.2, -3], [cx - 8, 2.4, -9], [cx - 12, 3.4, -17], [cx - 15, 4, -28]], [1.1, 0.9, 0.8, 0.75, 0.7], { sides: 6, col: axC, colEnd: preC2, kind: 0, d0: 0, flat: true });
  // vesicles, each a small bubble of neurotransmitter, crowded by the window; and a few at the very edge, fusing
  for (let i = 0; i < vesicles; i++) {
    const a = rand() * TAU, rr = Math.sqrt(rand()) * 2.3, depth = i < vesicles * 0.3 ? 0.2 : 0.5 + rand() * 1.6;
    B.ball([-h - depth, Math.cos(a) * rr, Math.sin(a) * rr], 0.2 + rand() * 0.08, vesC, { seg: 7, kind: 0, d: 0 });
  }
  B.ball([cx - 0.6, 1.0, 1.2], 1.0, mitoC, { seg: 9, kind: 0, d: 0, squash: [0.8, 0.9, 1.9] });
  B.ball([cx - 0.4, -1.3, -1.5], 0.8, mitoC, { seg: 8, kind: 0, d: 0, squash: [0.8, 0.9, 1.7] });
  // the receiving spine head, with its neck, and the receptors on its face
  const hx = h + 0.7 * 2.8;
  B.ball([hx, 0, 0], 2.8, postC, { seg, kind: 5, d: 1, squash: [0.7, 1, 1], bump: 0.05, seed: seed + 3, colEnd: postC2 });
  B.tube([[hx + 1.2, 0, 0.4], [hx + 3, 0.6, 2.5], [hx + 5, 1.6, 6], [hx + 7, 2.6, 12], [hx + 9, 3.2, 22]], [1.0, 0.7, 0.6, 0.66, 0.8], { sides: 6, col: postC, colEnd: postC2, kind: 0, d0: 1, flat: true });
  for (let i = 0; i < receptors; i++) {
    const a = (i / receptors) * TAU * 2.4 + rand(), rr = 0.35 + Math.sqrt((i + 0.5) / receptors) * 2.0, y = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const th = 3 + (i + rand() * 0.6) / receptors * 0.95;     // the first few light at once, the last only once the synapse is strong
    const face = h - 0.02 + (1 - Math.min(1, Math.hypot(y, z) / 2.8) ** 2) * 0.0;
    B.tube([[face + 0.05, y, z], [face - 0.45, y, z], [face - 0.8, y, z]], [0.1, 0.07, 0.07], { sides: 4, col: recC, kind: th, d0: 2, flat: true });
    B.ball([face - 0.95, y, z], 0.22, recC, { seg: 6, kind: th, d: 2 });
  }
  const g = B.build();
  // the tubes and balls took their group id from d0/d; make sure aD holds it exactly
  return g;
}
