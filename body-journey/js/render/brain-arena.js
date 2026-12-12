// The Defenders arena for the brain: a widened clearing among the neurons, separate from the ride, with the same API as arena.js's
// buildArena and heart-arena.js's buildHeartArena.
//   buildBrainArena(quality) -> {group, update(time, dt), ripple(x, z, strength), pulses(list), cameraLimit, dispose()}
// The floor is a still, glowing pool of the fluid between brain cells (the acid shader recoloured indigo, with ripples) ringed by a low
// wall of soft, lumpy tissue; neurons crowd round the edge with their dendrites reaching in, astrocytes stand on the wall, restless
// microglia drift above the floor, and long myelinated axons arch overhead with their signals leaping from gap to gap. Neural signal
// lanes light up across the floor (see core/defenders/pulses.js): `pulses(list)` draws the lanes the combat core has made.
// The group sits far above the ride and the other arenas (ARENA_Y). Draw calls: the wall, the pool, neurons, glia, axons, 2 signal
// lanes, the specks.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, smooth } from './tissue.js';
import { createMotes } from './motes.js';
import { createAcidSurface } from './acid.js';
import { neuronGeometry, astrocyteGeometry, microgliaGeometry, createCellMaterial, instanceCells, axonGeometry, createAxonMaterial } from './neuro.js';
import { ARENA_Y } from './arena.js';
import { BRAIN_FOG, BRAIN_WALL } from './look-brain.js';

export const SHORE_R = 16;
export const CAMERA_LIMIT = 17.6;
const FOG = BRAIN_FOG, FOG_DEN = 0.021;
const PROFILE = [[14.5, -0.5], [16, 0], [17.5, 0.7], [19.4, 2.2], [21.6, 4.6], [23.6, 8], [24.6, 12.2], [23.8, 16.8], [20.6, 21.4], [14.5, 25], [7.5, 27], [0, 27.6]];
const spline = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
const _p = new THREE.Vector2();
const TAU = Math.PI * 2;

/** Soft lobes of tissue: 0 in a hollow to 1 on a swell. */
const lobeAt = (th, y) => 0.5 + 0.5 * Math.sin(4 * th + 0.3 * y + 1.4 * Math.sin(2 * th - 0.2 * y));
export function wallAt(u, th) {
  spline.getPointAt(Math.min(1, Math.max(0, u)), _p);
  let r = _p.x; const y = _p.y;
  const lobe = lobeAt(th, y);
  r -= 1.2 * smooth(0.4, 3, y) * (1 - smooth(14, 22, y)) * lobe;
  r *= 1 + 0.025 * Math.sin(3 * th + y * 0.18);
  return { x: Math.sin(th) * r, y, z: Math.cos(th) * r, r, lobe };
}
function wallAtY(y, th) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; spline.getPointAt(m, _p); if (_p.y < y) lo = m; else hi = m; }
  return wallAt((lo + hi) / 2, th);
}

function bowlGeometry(segs, rows) {
  const per = rows + 1, n = (segs + 1) * per;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const shore = new THREE.Color(0x7a64d8), wall = new THREE.Color(BRAIN_WALL.soft), dome = new THREE.Color(0x120a40), gold = new THREE.Color(BRAIN_WALL.gold), tmp = new THREE.Color();
  const arcs = [0];
  for (let j = 1; j <= rows; j++) { spline.getPointAt((j - 1) / rows, _p); const a = _p.clone(); spline.getPointAt(j / rows, _p); arcs.push(arcs[j - 1] + a.distanceTo(_p)); }
  for (let i = 0; i <= segs; i++) {
    const th = (i % segs) / segs * TAU;
    for (let j = 0; j <= rows; j++) {
      const w = wallAt(j / rows, th), k = i * per + j;
      pos[k * 3] = w.x; pos[k * 3 + 1] = w.y; pos[k * 3 + 2] = w.z;
      tmp.copy(shore).lerp(wall, smooth(0.5, 5, w.y)).lerp(dome, smooth(14, 26, w.y)).lerp(gold, w.lobe * 0.18 * (1 - smooth(10, 20, w.y)));
      tmp.multiplyScalar(0.55 + 0.5 * w.lobe);
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
      uv[k * 2] = (i / segs) * 36; uv[k * 2 + 1] = arcs[j] * 0.3;
    }
  }
  const idx = [];
  for (let i = 0; i < segs; i++) for (let j = 0; j < rows; j++) { const a = i * per + j, b = a + 1, c = a + per, d = c + 1; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nm = geo.attributes.normal.array;
  for (let j = 0; j <= rows; j++) {
    const a = j * 3, b = (segs * per + j) * 3;
    const x = nm[a] + nm[b], y = nm[a + 1] + nm[b + 1], z = nm[a + 2] + nm[b + 2], l = Math.hypot(x, y, z) || 1;
    nm[a] = nm[b] = x / l; nm[a + 1] = nm[b + 1] = y / l; nm[a + 2] = nm[b + 2] = z / l;
  }
  const probe = Math.floor(segs / 3) * per + Math.floor(rows * 0.6), toAxis = [-pos[probe * 3], 8 - pos[probe * 3 + 1], -pos[probe * 3 + 2]];
  if (nm[probe * 3] * toAxis[0] + nm[probe * 3 + 1] * toAxis[1] + nm[probe * 3 + 2] * toAxis[2] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.setIndex(idx);
  }
  geo.computeBoundingSphere();
  return geo;
}

// A signal lane: a strip on the floor. Warning: a faint blinking strip with dashes running along it that brightens until the pulse starts.
// Running: a bright pulse with a short tail sweeps down it. Both are additive and clipped to the clearing.
const LANE_VERT = /* glsl */ `
  varying vec2 vP; varying vec2 vW;
  void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LANE_FRAG = /* glsl */ `
  uniform float uMode, uAge, uS, uHalf, uPL, uTime;
  uniform vec3 uColor;
  varying vec2 vP; varying vec2 vW;
  void main() {
    float rr = length(vW);
    if (rr > 16.2) discard;
    float along = vP.x * uHalf, ac = abs(vP.y);
    float edge = 1.0 - smoothstep(0.78, 1.0, ac), core = exp(-pow(vP.y * 1.7, 2.0));
    float fade = 1.0 - smoothstep(14.5, 16.2, rr);
    float a;
    if (uMode < 0.5) {
      float blink = 0.5 + 0.5 * sin(uTime * 11.0 - along * 0.5);
      a = (0.05 + 0.07 * blink) * edge * (0.4 + 0.6 * uAge);
      a += smoothstep(0.8, 0.94, ac) * (1.0 - smoothstep(0.94, 1.0, ac)) * (0.35 + 0.5 * blink) * uAge;
      a += 0.16 * step(0.5, fract(along * 0.3 - uTime * 2.4)) * core * uAge;
    } else {
      float d = (along - uS) / (uPL * 0.5);
      a = 0.08 * edge + exp(-d * d) * (0.95 * core + 0.4 * edge);
      a += exp(-pow((along - uS + uPL * 1.3) / (uPL * 1.6), 2.0)) * 0.3 * core;
    }
    a *= fade;
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }`;

export function buildBrainArena(quality = 'low') {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(7788);
  const group = new THREE.Group();
  group.name = 'defenders-brain-arena';
  group.position.set(0, ARENA_Y, 0);
  const tex = makeTissueTexture(tier === 'high' ? 512 : 256, 7788);
  const materials = [];

  const style = { tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, rim: 0x8a9cff, glow: 0xb070ff, veinCol: 0x5a3ac0, veins: 0.3, glowK: 1.0, gloss: 50, spec: 0.5, bump: 0.2, breath: 0.012, lit: 0.55, patchK: [2 / 36, 0.16], tile: 36 };
  const wallMat = createTissueMaterial(style);
  const bowl = new THREE.Mesh(bowlGeometry({ high: 110, low: 84, pi: 64 }[tier], { high: 44, low: 34, pi: 26 }[tier]), wallMat);
  bowl.frustumCulled = false;
  group.add(bowl); materials.push(wallMat);

  // The floor: still, glowing fluid with the same ripples as the other arenas' liquids.
  const pool = createAcidSurface({
    y: 0, box: { min: [-SHORE_R, 0, -SHORE_R], max: [SHORE_R, 0, SHORE_R] }, margin: 1.5, tex, fog: FOG, fogDen: FOG_DEN,
    depth: 2.2, basin: { x: 0, z: 0, radius: SHORE_R }, ripples: { high: 8, low: 6, pi: 4 }[tier], opaque: true, fancy: tier !== 'pi',
  });
  const U = pool.material.uniforms;
  U.uDeep.value.set(0x05021c); U.uShallow.value.set(0x2a1c9a); U.uShaft.value.set(0.22, 0.2, 0.6);
  U.uAbsorb.value.set(0.5, 0.9, 0.15); U.uCaus.value.set(0.4, 0.45, 1.0);
  group.add(pool.mesh);

  // Cells round the edge, standing in front of the wall at the height they are placed.
  const wallRAt = (y, th) => wallAtY(y, th).r;
  const quat = new THREE.Quaternion(), roll = new THREE.Quaternion(), dv = new THREE.Vector3(), Zax = new THREE.Vector3(0, 0, 1);
  const orient = (dir, jitter) => {
    dv.set(dir[0] + (rand() - 0.5) * jitter, dir[1] + (rand() - 0.5) * jitter, dir[2] + (rand() - 0.5) * jitter).normalize();
    quat.setFromUnitVectors(Zax, dv); roll.setFromAxisAngle(Zax, rand() * TAU);
    return quat.clone().multiply(roll);
  };
  const cellStyle = { fog: FOG, fogDen: FOG_DEN };
  const neuronMat = createCellMaterial({ ...cellStyle, rim: 0x8aa0ff, glow: 0xd070ff, sig: 0xffd878, glowK: 1.1, sweep: 1, wiggle: 1, breath: 0.03, maxD: 9, base: 0.22 });
  const nVar = { high: 3, low: 2, pi: 2 }[tier], nTotal = { high: 22, low: 16, pi: 9 }[tier];
  const spotsByVar = Array.from({ length: nVar }, () => []);
  for (let i = 0; i < nTotal; i++) {
    const th = (i / nTotal) * TAU + (rand() - 0.5) * 0.25, y = 7 + rand() * 9, r = wallRAt(y, th) - 1.0 - rand() * 2.2, inward = [-Math.sin(th), 0.1, -Math.cos(th)];
    spotsByVar[i % nVar].push({ pos: [Math.sin(th) * r, y, Math.cos(th) * r], scale: 0.9 + rand() * 0.55, quat: orient(inward, 1.6), key: th, colour: [0.9 + 0.2 * rand(), 0.9, 1] });
  }
  spotsByVar.forEach((spots, i) => instanceCells(neuronGeometry(21 + i * 5, { depth: 2, sides: tier === 'pi' ? 4 : 5, seg: 10, spines: false }), neuronMat, spots, { chunks: 1 }).forEach((m) => group.add(m)));
  materials.push(neuronMat);

  const astroMat = createCellMaterial({ ...cellStyle, rim: 0xffd890, glow: 0xffb860, sig: 0xffe0a0, glowK: 0.55, sweep: 0, wiggle: 0.5, breath: 0.02, base: 0.28 });
  const astros = [];
  for (let i = 0, n = { high: 7, low: 5, pi: 3 }[tier]; i < n; i++) {
    const th = (i / n) * TAU + 0.4, y = 1 + rand() * 4, r = wallRAt(y, th) + 0.2;   // low on the wall, out past where the camera can go
    astros.push({ pos: [Math.sin(th) * r, y, Math.cos(th) * r], scale: 1.7 + rand() * 0.8, quat: orient([-Math.sin(th), 0.2, -Math.cos(th)], 1.2), key: th });
  }
  instanceCells(astrocyteGeometry(5, { sides: tier === 'pi' ? 4 : 5, seg: 8 }), astroMat, astros, { chunks: 1 }).forEach((m) => group.add(m));
  materials.push(astroMat);

  const microMat = createCellMaterial({ ...cellStyle, rim: 0x90f0ff, glow: 0x60d8ff, sig: 0xc0ffff, glowK: 0.9, sweep: 0, wiggle: 3.2, breath: 0.05, base: 0.3 });
  const micros = [];
  for (let i = 0, n = { high: 7, low: 5, pi: 3 }[tier]; i < n; i++) {
    const th = rand() * TAU, r = 14 + rand() * 4, y = 8.5 + rand() * 5;
    micros.push({ pos: [Math.sin(th) * r, y, Math.cos(th) * r], scale: 1.5 + rand() * 0.8, quat: orient([rand() - 0.5, rand() - 0.5, rand() - 0.5], 2), key: th });
  }
  instanceCells(microgliaGeometry(7, { sides: 4, seg: 7 }), microMat, micros, { chunks: 1 }).forEach((m) => group.add(m));
  materials.push(microMat);

  // Axons arching overhead along the dome, signals leaping from gap to gap.
  const cables = [];
  for (let i = 0, n = { high: 7, low: 5, pi: 3 }[tier]; i < n; i++) {
    const a0 = rand() * TAU, span = 1.4 + rand() * 1.0, y0 = 5 + rand() * 9, y1 = y0 + (rand() - 0.5) * 8, pts = [];
    for (let k = 0; k <= 12; k++) {
      const f = k / 12, th = a0 + span * f, y = y0 + (y1 - y0) * f + 1.4 * Math.sin(f * 6 + i), r = wallRAt(y, th) - 1.3 - 0.8 * Math.sin(f * 5);
      pts.push([Math.sin(th) * r, y, Math.cos(th) * r]);
    }
    cables.push({ pts, r: 0.5 + 0.2 * rand(), phase: rand() * 10, speed: 0.8 + 0.6 * rand() });
  }
  const axonMat = createAxonMaterial({ fog: FOG, fogDen: FOG_DEN, hop: 6.5 });
  const axons = new THREE.Mesh(axonGeometry(cables, { hop: 6.5, step: 0.8, sides: tier === 'pi' ? 5 : 7 }), axonMat);
  axons.frustumCulled = false;
  group.add(axons); materials.push(axonMat);

  // Signal lanes
  const laneGeo = new THREE.PlaneGeometry(2, 2); laneGeo.rotateX(-Math.PI / 2);
  const lanes = [0, 1].map(() => {
    const m = new THREE.ShaderMaterial({
      vertexShader: LANE_VERT, fragmentShader: LANE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMode: { value: 0 }, uAge: { value: 0 }, uS: { value: 0 }, uHalf: { value: 20 }, uPL: { value: 4 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(0xffd878) } },
    });
    const mesh = new THREE.Mesh(laneGeo, m);
    mesh.renderOrder = 4; mesh.visible = false; mesh.frustumCulled = false; mesh.position.y = 0.08;
    group.add(mesh);
    return { mesh, m };
  });

  // Specks hanging in the air: ions and sparks of gold.
  const dust = [], nd = Math.round(Q.motes * 0.55);
  for (let i = 0; i < nd; i++) { const a = rand() * TAU, r = Math.sqrt(rand()) * 19; dust.push({ pos: [Math.sin(a) * r, 0.3 + rand() * 14, Math.cos(a) * r], dir: [0, 1, 0] }); }
  const motes = createMotes({ spots: dust, size: 0.11, colour: 0xb8c0ff, flow: 0.3, cycle: 7, fogDen: FOG_DEN, seed: 29 });
  group.add(motes.points);
  const gold = createMotes({ spots: dust.slice(0, Math.round(nd * 0.4)).map((d) => ({ pos: [d.pos[0] * 0.8, d.pos[1], d.pos[2] * 0.8], dir: [0.2, 1, 0.1] })), size: 0.13, colour: 0xffd878, flow: 0.5, cycle: 5, fogDen: FOG_DEN, seed: 30 });
  group.add(gold.points);

  return {
    group, cameraLimit: CAMERA_LIMIT,
    update(time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.7);
      tickTissue(materials, time, undefined, 0.2 + 0.6 * pulse);
      axonMat.uniforms.uPhase.value = time * 0.9;
      pool.tick(time, 0.2 + 0.6 * pulse);
      motes.update(time); gold.update(time);
      for (const l of lanes) l.m.uniforms.uTime.value = time;
    },
    ripple(x, z, strength = 1) { pool.ripple(x, z, strength); },
    /** Draw the neural signal lanes the combat core has made (core/defenders/pulses.js), or hide them (null). */
    pulses(P) {
      const list = P?.list ?? [];
      lanes.forEach((l, i) => {
        const p = list[i];
        if (!p) { l.mesh.visible = false; return; }
        l.mesh.visible = true;
        l.mesh.position.x = p.nx * p.offset; l.mesh.position.z = p.nz * p.offset;
        l.mesh.rotation.y = -Math.atan2(p.dz, p.dx);
        l.mesh.scale.set(p.end, 1, p.width / 2);
        const u = l.m.uniforms;
        u.uMode.value = p.state === 'warn' ? 0 : 1; u.uAge.value = p.state === 'warn' ? 1 - p.t / p.dur : 1; u.uS.value = p.s; u.uHalf.value = p.end; u.uPL.value = p.length;
      });
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
