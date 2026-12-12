// Blood cells: red cells, white cells and platelets, thousands of them for a handful of draw calls, all moving on the graphics chip.
//   - red cells are biconcave discs (a dent in each face, a thin middle that light shines through, so they glow warmly from within).
//     They tumble, wobble, bend like a taco and are carried along the flow; in the narrowest vessels they are squeezed into the
//     bullet and parachute shapes real capillary cells take. Their colour is how much oxygen they carry: dark burgundy (after the
//     body) to bright scarlet (after the lungs),
//   - white cells are big, clear, pale-blue blobs with a lobed purple nucleus inside (two draws that share their instances),
//   - platelets are small pale lilac discs.
// One shader, one geometry per kind, one InstancedMesh each. Each instance has a place (its matrix), a flow direction and a phase
// (aMove), a tumble axis and rate (aSpin) and its oxygen and squeeze (aInfo); position over time is a pure function of the clock, so
// the CPU does nothing per frame. A cell slides along its flow direction over `cycle` units and grows in and shrinks out at the ends of
// that slide (so none pops), and a cell very close to the camera dissolves away in a screen-door pattern (so none fills the view).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const VERT = /* glsl */ `
  attribute vec4 aMove;   // xyz: flow direction (unit), w: phase 0..1
  attribute vec4 aSpin;   // xyz: tumble axis (unit), w: radians per second
  attribute vec2 aInfo;   // x: oxygen 0..1, y: squeeze 0..1 (a capillary cell)
  uniform float uTime, uFlow, uCycle, uTumble, uSwirl, uStill;
  varying vec3 vN, vWorld, vLocal;
  varying float vOx, vK;
  vec3 rot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  void main() {
    float ph = aMove.w;
    float c = uStill > 0.5 ? 0.5 : fract(uTime * uFlow / uCycle + ph);
    float grow = smoothstep(0.0, 0.12, c) * (1.0 - smoothstep(0.88, 1.0, c));
    vec3 p = position, n = normal;
    vLocal = position;
    // soft deformation: a slow wobble in each axis, a bend like a taco, and the capillary squeeze (a bullet, with a cupped rear)
    float t = uTime;
    float sq = aInfo.y;
    p *= vec3(1.0 + 0.07 * sin(t * 1.9 + ph * 40.0), 1.0 + 0.09 * sin(t * 2.3 + ph * 70.0), 1.0 + 0.07 * sin(t * 1.5 + ph * 25.0));
    p.y += (1.0 - sq) * 0.45 * sin(t * 0.9 + ph * 60.0) * p.x * p.x;
    p.xz *= mix(1.0, 0.7, sq);
    p.y *= mix(1.0, 1.25, sq);
    p.y += sq * 0.55 * (p.x * p.x + p.z * p.z);
    // tumble about its own axis
    float ang = t * aSpin.w * uTumble * (1.0 - sq) + ph * 6.2831;
    p = rot(p, aSpin.xyz, ang); n = rot(n, aSpin.xyz, ang);
    mat4 im = modelMatrix * instanceMatrix;
    vec4 wp = im * vec4(p * grow, 1.0);
    vec3 drift = aMove.xyz * (c - 0.5) * uCycle;
    wp.xyz += drift + vec3(sin(t * 0.7 + ph * 31.0), cos(t * 0.6 + ph * 53.0), sin(t * 0.5 + ph * 17.0)) * 0.12;
    if (uSwirl != 0.0) { // a slow whirl round the middle of the world's y axis (the blood bowl of the Defenders arena)
      float rr = length(wp.xz), ang2 = uSwirl * uTime / (1.0 + 0.12 * rr), cs = cos(ang2), sn = sin(ang2);
      wp.xz = vec2(wp.x * cs - wp.z * sn, wp.x * sn + wp.z * cs);
    }
    vN = normalize(mat3(im) * n);
    vWorld = wp.xyz;
    vOx = aInfo.x;
    vK = ph;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  uniform vec3 uDeoxy, uOxy, uRim, uGlowCol, uFog;
  uniform float uTime, uPulse, uFogDen, uAlpha, uThin, uGloss, uNear;
  varying vec3 vN, vWorld, vLocal;
  varying float vOx, vK;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    if (dist < uNear && hash(gl_FragCoord.xy + vK * 17.0) > dist / uNear) discard; // too close to the lens: dissolve
    vec3 N = normalize(vN);
    if (dot(N, V) < 0.0) N = -N;
    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 2.6);
    float atten = 1.0 / (1.0 + 0.012 * dist * dist);
    vec3 base = mix(uDeoxy, uOxy, vOx);
    float r = clamp(length(vLocal.xz) / 0.55, 0.0, 1.0);
    float thin = (1.0 - smoothstep(0.05, 0.62, r)) * uThin;                     // the dent: thin, so light shines through
    vec3 col = base * (0.34 + 0.95 * nv * atten);
    col += uGlowCol * thin * (0.55 + 0.45 * uPulse) * (0.5 + 0.5 * nv);
    col += uRim * fres * 0.75;
    col += vec3(1.0, 0.9, 0.84) * pow(nv, uGloss) * 0.45 * atten;                // a wet glint
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(uAlpha + fres * 0.5, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

/** kind: 'rbc' | 'wbc' (the clear shell) | 'nucleus' | 'platelet'. fog: hex; fogDen: number; flow: units/second of drift; cycle: units each cell slides. */
export function createCellMaterial(kind, { fog = 0x2a0610, fogDen = 0.04, flow = 1, cycle = 6, tumble = 1, swirl = 0, still = false } = {}) {
  const P = {
    rbc: { deoxy: 0x6a0a20, oxy: 0xe21a1c, rim: 0xff7a78, glow: 0xff7a40, thin: 0.5, alpha: 1, gloss: 34 },
    wbc: { deoxy: 0xb8c4f0, oxy: 0xb8c4f0, rim: 0xe6ecff, glow: 0xfff0c0, thin: 0.0, alpha: 0.3, gloss: 40 },
    nucleus: { deoxy: 0x7a4ac8, oxy: 0x7a4ac8, rim: 0xc8a8ff, glow: 0xb890ff, thin: 0.25, alpha: 1, gloss: 50 },
    platelet: { deoxy: 0xa88ad0, oxy: 0xa88ad0, rim: 0xe0c8ff, glow: 0xd0b0ff, thin: 0.2, alpha: 1, gloss: 40 },
  }[kind];
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: P.alpha < 1, depthWrite: P.alpha >= 1,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, uFlow: { value: flow }, uCycle: { value: cycle }, uTumble: { value: tumble }, uSwirl: { value: swirl }, uStill: { value: still ? 1 : 0 },
      uDeoxy: { value: new THREE.Color(P.deoxy) }, uOxy: { value: new THREE.Color(P.oxy) }, uRim: { value: new THREE.Color(P.rim) }, uGlowCol: { value: new THREE.Color(P.glow) },
      uFog: { value: new THREE.Color(fog) }, uFogDen: { value: fogDen }, uAlpha: { value: P.alpha }, uThin: { value: P.thin }, uGloss: { value: P.gloss },
      uNear: { value: 0.9 },
    },
  });
  mat.userData.tissue = true; // the world view ticks uTime / uPulse on everything marked like this
  return mat;
}

// ───────────────────────── geometry ─────────────────────────
const strip = (g) => { g.deleteAttribute('uv'); return g; };

/** A red cell: a biconcave disc about 1.1 across, axis +y (the Evans-Fung profile of a real one). */
export function rbcGeometry(segs = 12) {
  const R = 0.55, pts = [];
  const h = (x) => 0.5 * 0.2 * R * Math.sqrt(Math.max(0, 1 - x * x)) * (0.2072 + 2.0026 * x * x - 1.1228 * x * x * x * x) * 5.2; // half thickness
  const N = segs >= 10 ? 4 : 3;
  for (let i = 0; i <= N; i++) { const x = i / N; pts.push([R * x, -h(x)]); } // bottom, middle to rim
  for (let i = N - 1; i >= 0; i--) { const x = i / N; pts.push([R * x, h(x)]); } // top, rim to middle
  pts[0][0] = 0.0001; pts[pts.length - 1][0] = 0.0001;
  return strip(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs));
}

/** A white cell's clear body, radius 0.9; and its lobed nucleus (three or four joined lumps) and a few granules. */
export function wbcGeometry(seg = 18) { return strip(new THREE.SphereGeometry(0.9, seg, Math.round(seg * 0.7))); }
export function nucleusGeometry(seg = 10) {
  const lobe = (r, x, y, z) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)); g.translate(x, y, z); return strip(g); };
  const parts = [lobe(0.3, 0.0, 0.05, 0.12), lobe(0.26, 0.34, -0.04, -0.05), lobe(0.25, -0.33, 0.02, -0.08), lobe(0.22, 0.02, -0.02, -0.34)];
  for (let i = 0; i < 9; i++) { const a = i * 2.399, y = ((i * 0.37) % 1) * 0.9 - 0.45, rr = 0.55 + 0.1 * ((i * 0.61) % 1); parts.push(lobe(0.05, Math.cos(a) * rr * 0.9, y, Math.sin(a) * rr * 0.9)); }
  return mergeGeometries(parts);
}
/** A platelet: a small flat lens about 0.55 across. */
export function plateletGeometry(seg = 8) {
  const g = new THREE.SphereGeometry(0.28, seg, Math.max(4, seg - 3));
  g.scale(1, 0.38, 1);
  return strip(g);
}

// ───────────────────────── instances ─────────────────────────
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);

/**
 * Cells for `spots` [{pos:[x,y,z], dir:[x,y,z] (flow, unit), scale?, ox?, squeeze?, axis?}]. `meshes` are the InstancedMeshes (add them to
 * a group); the extra attribute arrays are shared between a white cell's shell and its nucleus. The cell's disc axis is random (a
 * tumbling cell), or along the flow for a squeezed one.
 */
export function makeCells({ geometries, materials, spots, rand, sizeJitter = 0.18 }) {
  const n = spots.length;
  const move = new Float32Array(n * 4), spin = new Float32Array(n * 4), info = new Float32Array(n * 2);
  const matrices = [];
  spots.forEach((s, i) => {
    const d = _v.set(...s.dir).normalize();
    if (s.squeeze > 0.5) _q.setFromUnitVectors(Y, d); // the disc's axis along the flow
    else _q.setFromEuler(_e.set(rand() * 6.283, rand() * 6.283, rand() * 6.283));
    const k = (s.scale ?? 1) * (1 + (rand() - 0.5) * 2 * sizeJitter);
    _m.compose(_p.set(s.pos[0], s.pos[1], s.pos[2]), _q, _s.set(k, k, k));
    matrices.push(_m.clone());
    move.set([d.x, d.y, d.z, rand()], i * 4);
    _u.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    spin.set([_u.x, _u.y, _u.z, (0.35 + rand() * 1.1) * (rand() < 0.5 ? -1 : 1)], i * 4);
    info.set([s.ox ?? 0, s.squeeze ?? 0], i * 2);
  });
  const attrs = {
    aMove: new THREE.InstancedBufferAttribute(move, 4), aSpin: new THREE.InstancedBufferAttribute(spin, 4), aInfo: new THREE.InstancedBufferAttribute(info, 2),
  };
  const meshes = geometries.map((geo, k) => {
    const g = geo.clone();
    for (const [name, a] of Object.entries(attrs)) g.setAttribute(name, a);
    const mesh = new THREE.InstancedMesh(g, materials[k], n);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = materials[k].transparent ? 3 : 0;
    return mesh;
  });
  return meshes;
}

/**
 * A crowd of blood cells over a world's tube: red cells everywhere (more where the tube is wide, so the density stays about
 * the same), white cells and platelets in smaller numbers. `where(rand) -> {t, th, k}` is not used: cells are scattered through
 * the lumen by arc length, with `radiusAt(t, th)`. ox(t) gives the oxygen at t, squeezeAt(t) how squeezed.
 * Returns {meshes, materials, update(time, pulse)}.
 */
export function bloodCrowd({ frames, length, radiusAt, rand, tier, counts, ox = () => 0, squeezeAt = () => 0, flow = 1, cycle = 6, fog, fogDen, still = false, refArea = 36, tRange = [0, 1], keepOut = 0.42, flowDirAt = null }) {
  const place = (n, kind) => {
    const out = [];
    let guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * Math.PI * 2, f = frames.at(t), r0 = radiusAt(t, th);
      const meanR = radiusAt(t, 0);
      if (rand() > Math.min(1, (meanR * meanR) / refArea)) continue; // thin where the tube is narrow, so the density stays about the same
      const k = keepOut + (0.93 - keepOut) * Math.sqrt(rand()), rr = r0 * k - (kind === 'wbc' ? 0.5 : 0.2);
      const up = f.up, right = f.right;
      const pos = [0, 1, 2].map((a) => f.pos[a] + (up[a] * Math.cos(th) + right[a] * Math.sin(th)) * rr);
      const dir = flowDirAt ? flowDirAt(t, th, f) : f.dir;
      out.push({ pos, dir, ox: ox(t), squeeze: squeezeAt(t), t });
    }
    return out;
  };
  const common = { fog, fogDen, flow, cycle, still };
  const mats = {
    rbc: createCellMaterial('rbc', common), wbc: createCellMaterial('wbc', common), nucleus: createCellMaterial('nucleus', common), platelet: createCellMaterial('platelet', common),
  };
  const seg = { high: 10, low: 8, pi: 6 }[tier];
  const meshes = [];
  const rbcSpots = place(counts.rbc, 'rbc');
  if (rbcSpots.length) meshes.push(...makeCells({ geometries: [rbcGeometry(seg)], materials: [mats.rbc], spots: rbcSpots, rand }));
  const wbcSpots = place(counts.wbc, 'wbc').map((s) => ({ ...s, scale: 1, squeeze: 0 }));
  if (wbcSpots.length) meshes.push(...makeCells({ geometries: [nucleusGeometry({ high: 10, low: 8, pi: 6 }[tier]), wbcGeometry({ high: 20, low: 14, pi: 10 }[tier])], materials: [mats.nucleus, mats.wbc], spots: wbcSpots, rand, sizeJitter: 0.1 }));
  const pltSpots = place(counts.platelet, 'platelet').map((s) => ({ ...s, squeeze: 0 }));
  if (pltSpots.length) meshes.push(...makeCells({ geometries: [plateletGeometry(seg)], materials: [mats.platelet], spots: pltSpots, rand }));
  return { meshes, materials: Object.values(mats), spots: { rbc: rbcSpots, wbc: wbcSpots, platelet: pltSpots } };
}
