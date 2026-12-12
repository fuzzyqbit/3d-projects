// Things that change shape on the graphics chip: the heart's valve flaps swinging open and shut, the cords that hold them, and the
// fibrin threads that grow across a wound. One geometry carries two poses (position and aTarget, with their normals) and a group
// number; one uniform array says how far each group has moved from the first pose to the second (0..1). aDelay staggers a part so a
// mesh of threads grows one after another. So a whole heart's valves are a single draw call, and nothing is done by the CPU
// but writing four numbers a frame.
//
// The look is "pearl": a pale, slightly see-through tissue that is lit from within and glows pink at its edges, with fine fibres
// along each flap, in the same single pass as the rest of the world (no lights, no bloom).
import * as THREE from 'three';

export const MORPH_GROUPS = 8;

const VERT = /* glsl */ `
  attribute vec3 aTarget, aTargetN, color;
  attribute float aGroup, aDelay;
  uniform float uAmt[${MORPH_GROUPS}];
  uniform float uTime;
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vMid;
  void main() {
    int gi = int(aGroup + 0.5);
    float a = clamp((uAmt[gi] - aDelay) / max(1.0 - aDelay, 0.05), 0.0, 1.0);
    a = a * a * (3.0 - 2.0 * a);
    vMid = sin(a * 3.14159);                                   // how far through the swing: the flap flutters most mid-swing
    vec3 p = mix(position, aTarget, a);
    vec3 n = normalize(mix(normal, aTargetN, a));
    p += n * sin(uTime * 7.0 + position.x * 3.1 + position.z * 2.3 + aDelay * 9.0) * 0.045 * vMid;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * n);
    vWorld = wp.xyz;
    vColor = color;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  uniform float uTime, uPulse, uFogDen, uGlow;
  uniform vec3 uFog, uRim, uGlowCol;
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vMid;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    if (dot(N, V) < 0.0) N = -N;                              // a flap is lit from either side
    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 2.2);
    float atten = 1.0 / (1.0 + 0.016 * dist * dist);
    float fibre = 0.5 + 0.5 * sin(vUv.x * 46.0 + sin(vUv.y * 7.0) * 1.6);            // fine fibres along the flap
    vec3 base = vColor * (0.86 + 0.2 * fibre) * (1.0 - 0.5 * smoothstep(0.05, 1.0, vUv.y));   // darker toward the free edge, so a shut valve looks like a cup with depth
    vec3 col = base * (0.3 + 0.85 * nv * atten);
    col += uGlowCol * uGlow * (0.45 + 0.55 * uPulse) * (0.35 + 0.65 * (1.0 - nv)) * (0.6 + 0.4 * fibre); // lit through, from behind
    col += uRim * fres * 0.9;
    col += vec3(1.0, 0.92, 0.86) * pow(nv, 30.0) * 0.5 * atten;
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** style: fog (hex), fogDen, rim, glow (colour lit through it), glowK. Group amounts are set with setAmounts. */
export function createMorphMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, uAmt: { value: new Array(MORPH_GROUPS).fill(0) },
      uFogDen: { value: style.fogDen ?? 0.04 }, uFog: { value: c(style.fog, 0x2a0612) },
      uRim: { value: c(style.rim, 0xffb0b0) }, uGlowCol: { value: c(style.glow, 0xff8a80) }, uGlow: { value: style.glowK ?? 0.7 },
    },
  });
  mat.userData.tissue = true;
  mat.userData.setAmounts = (a) => { for (let i = 0; i < MORPH_GROUPS; i++) mat.uniforms.uAmt.value[i] = a[i] ?? 0; };
  return mat;
}

/**
 * A growing list of morphing pieces. add(pieces) takes {pos: [[x,y,z]...] (pose 0), tgt: [[x,y,z]...] (pose 1), uv: [[u,v]...], col: [r,g,b] or per vertex,
 * index: [...], group, delay} and join() makes one BufferGeometry from all of them (normals computed from each pose).
 */
export function createMorphBuilder() {
  const P = [], T = [], U = [], C = [], G = [], D = [], I = [];
  const tri = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  return {
    add({ pos, tgt, uv = null, col = [1, 1, 1], index, group = 0, delay = 0 }) {
      const base = P.length;
      const lin = (c) => c.map((v) => Math.pow(v, 2.2));   // colours are written as they should look on screen
      pos.forEach((p, i) => { P.push(p); T.push(tgt[i]); U.push(uv ? uv[i] : [0, 0]); C.push(lin(Array.isArray(col[0]) ? col[i] : col)); G.push(group); D.push(delay); });
      for (const i of index) I.push(base + i);
    },
    join() {
      const n = P.length, normals = (V) => {
        const out = Array.from({ length: n }, () => [0, 0, 0]);
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i], b = I[i + 1], c = I[i + 2], nn = tri(V[a], V[b], V[c]);
          for (const k of [a, b, c]) { out[k][0] += nn[0]; out[k][1] += nn[1]; out[k][2] += nn[2]; }
        }
        return out.map((v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; });
      };
      const g = new THREE.BufferGeometry(), flat = (A, w) => { const f = new Float32Array(n * w); A.forEach((v, i) => f.set(v, i * w)); return f; };
      g.setAttribute('position', new THREE.BufferAttribute(flat(P, 3), 3));
      g.setAttribute('aTarget', new THREE.BufferAttribute(flat(T, 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(flat(normals(P), 3), 3));
      g.setAttribute('aTargetN', new THREE.BufferAttribute(flat(normals(T), 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(flat(U, 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(flat(C, 3), 3));
      g.setAttribute('aGroup', new THREE.BufferAttribute(Float32Array.from(G), 1));
      g.setAttribute('aDelay', new THREE.BufferAttribute(Float32Array.from(D), 1));
      g.setIndex(I);
      g.computeBoundingSphere();
      return g;
    },
  };
}

// ───────────────────────── pieces ─────────────────────────
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const norm3 = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A valve's frame: ring centre `at`, flow axis `axis`, and two unit vectors across it. */
export function ringFrame(at, axis, up = [0, 1, 0]) {
  const a = norm3(axis);
  let side = cross3(a, up);
  if (Math.hypot(...side) < 1e-3) side = cross3(a, [1, 0, 0]);
  side = norm3(side);
  const other = norm3(cross3(side, a)); // (side, axis, other) is right-handed enough for our use
  return { at, axis: a, side, other };
}
const ringPoint = (F, rho, phi, y) => add3(add3(add3(F.at, F.side, rho * Math.cos(phi)), F.other, rho * Math.sin(phi)), F.axis, y);

/**
 * The flaps of a valve: `n` leaflets round a ring of radius R. Pose 0 is shut (the flaps meet in the middle, downstream), pose 1
 * open (they lie back along the wall). Returns the free-edge points too, for the cords: {closedEdge(k, u), openEdge(k, u)}.
 */
export function addLeaflets(builder, F, { n = 3, R = 4, group = 0, col = [0.95, 0.78, 0.76], tint = 0.1, seg = 7, bulge = 0.14, hang = 0.95 }) {
  const w = (Math.PI / n) * 0.96, H = 0.62 * R;
  const closed = (k, u, v) => {
    const phi = (k / n) * Math.PI * 2 + u * w * (1 - 0.1 * v), rho = R * (1 - v * 0.97);
    const y = H * Math.pow(v, 0.8) - bulge * R * Math.sin(Math.PI * v) * (1 - u * u);
    return ringPoint(F, rho, phi, y);
  };
  const open = (k, u, v) => {
    const phi = (k / n) * Math.PI * 2 + u * w * (1 - 0.04 * v), rho = R * (0.99 - 0.1 * Math.sin(Math.PI * v * 0.5)) ;
    const y = hang * R * v * 0.95 + 0.04 * R * Math.sin(Math.PI * v) * (1 - u * u);
    return ringPoint(F, rho, phi, y);
  };
  for (let k = 0; k < n; k++) {
    const pos = [], tgt = [], uv = [], colv = [], index = [], nu = seg, nv = Math.max(3, Math.round(seg * 0.7));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1, v = j / nv;
      pos.push(closed(k, u, v)); tgt.push(open(k, u, v)); uv.push([u * 0.5 + 0.5, v]);
      const shade = 1 - tint * v * 0.8; colv.push([col[0] * shade, col[1] * shade, col[2] * shade]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; index.push(a, c, b, b, c, d); }
    builder.add({ pos, tgt, uv, col: colv, index, group, delay: 0.05 * k });
  }
  return { closedEdge: (k, u) => closed(k, u, 1), openEdge: (k, u) => open(k, u, 0.98), closedAt: closed, openAt: open };
}

/** A tapered tube from `a` to `b` bending by `sag` (a vector) in the middle, as a morph piece: the same tube in two poses. */
function tubePiece(a0, b0, sag0, a1, b1, sag1, r0, r1, sides = 4, segs = 6) {
  const pos = [], tgt = [], index = [], uv = [];
  const at = (a, b, sag, s) => { const p = mix3(a, b, s), k = Math.sin(Math.PI * s); return [p[0] + sag[0] * k, p[1] + sag[1] * k, p[2] + sag[2] * k]; };
  for (let j = 0; j <= segs; j++) {
    const s = j / segs, c0 = at(a0, b0, sag0, s), c1 = at(a1, b1, sag1, s), r = r0 + (r1 - r0) * s;
    const t0 = norm3(add3(at(a0, b0, sag0, Math.min(1, s + 0.05)), at(a0, b0, sag0, Math.max(0, s - 0.05)), -1));
    const u0 = norm3(cross3(t0, Math.abs(t0[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v0 = cross3(t0, u0);
    const t1 = norm3(add3(at(a1, b1, sag1, Math.min(1, s + 0.05)), at(a1, b1, sag1, Math.max(0, s - 0.05)), -1));
    const u1 = norm3(cross3(t1, Math.abs(t1[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v1 = cross3(t1, u1);
    for (let i = 0; i <= sides; i++) {
      const th = (i / sides) * Math.PI * 2, cs = Math.cos(th) * r, sn = Math.sin(th) * r;
      pos.push(add3(add3(c0, u0, cs), v0, sn)); tgt.push(add3(add3(c1, u1, cs), v1, sn)); uv.push([i / sides, s]);
    }
  }
  for (let j = 0; j < segs; j++) for (let i = 0; i < sides; i++) { const a = j * (sides + 1) + i, b = a + 1, c = a + sides + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  return { pos, tgt, uv, index };
}

/**
 * Cords (chordae tendineae) from a muscle tip `from` to points on a valve's flaps: taut when the valve is shut, slack and bowed when
 * it is open. `edges` is [{closed: [x,y,z], open: [x,y,z]}], one per cord.
 */
export function addCords(builder, from, edges, { group = 0, col = [0.96, 0.9, 0.86], r = 0.045 }) {
  edges.forEach((e, i) => {
    const slackSag = [Math.sin(i * 2.1) * 1.3, Math.cos(i * 1.3) * 0.9, Math.sin(i * 3.7) * 1.3];
    const piece = tubePiece(from, e.closed, [0, 0, 0], from, e.open, slackSag, r * 1.5, r * 0.7);
    builder.add({ ...piece, col, group, delay: 0.05 * (i % 3) });
  });
}

/** A ring (the fibrous valve annulus) as a static piece: a torus in the plane of the frame. */
export function addRing(builder, F, { R, r = 0.3, col = [0.94, 0.8, 0.78], group = 0, sides = 6, segs = 24 }) {
  const pos = [], index = [], uv = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= sides; j++) {
    const a = (i / segs) * Math.PI * 2, b = (j / sides) * Math.PI * 2, rho = R + Math.cos(b) * r;
    pos.push(ringPoint(F, rho, a, Math.sin(b) * r * 0.8)); uv.push([i / segs * 4, j / sides]);
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  builder.add({ pos, tgt: pos, uv, col, index, group });
}

/**
 * A thread that grows from `a` to `b` (bowing by `sag`): pose 0 is a point at `a`, pose 1 the whole thread. `delay` staggers the growth.
 */
export function addThread(builder, a, b, { sag = [0, 0, 0], r = 0.035, col = [1, 0.96, 0.9], group = 4, delay = 0 }) {
  const piece = tubePiece(a, mix3(a, b, 0.002), [0, 0, 0], a, b, sag, r, r * 0.7, 4, 7);
  builder.add({ ...piece, col, group, delay });
}
