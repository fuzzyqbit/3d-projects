// The heart-valve stop's stage: a floor of right-atrium muscle to walk on, red blood cells to shove, and at the far side the tricuspid
// valve, three flaps that stay shut until enough cells are pressed against them. Drawn from a valve field (journey/valve-field.js).
// It sits far off from the ride (STAGE_Y up) and is switched on only while stepped out. The cells are one instanced mesh whose
// matrices are written each frame (a few dozen at most); the valve is the same morphing mesh the ride uses, so it is one more draw call.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, smooth } from './tissue.js';
import { createJellyMaterial } from './jelly.js';
import { createMotes } from './motes.js';
import { createParticles } from './particles.js';
import { createCellMaterial, rbcGeometry } from './blood-cells.js';
import { createMorphBuilder, createMorphMaterial, addLeaflets, addRing, ringFrame } from './morph.js';
import { STAGE_Y } from './stage.js';

const FOG = 0x3a0612;
const PROFILE = [[0, 0], [3, 0.02], [6, 0], [10, 0.05], [12.2, 0.6], [13.4, 2.2], [14, 4.4], [13.4, 7.2], [11.4, 10], [8, 12.2], [4, 13.4], [0, 13.8]];
const CAP = 56;

function chamberGeometry(segs) {
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = geo.attributes.position, n = pos.count, per = PROFILE.length;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const floor = new THREE.Color(0xc05a6c), wall = new THREE.Color(0x8a2a46), crest = new THREE.Color(0xe08a98), tmp = new THREE.Color();
  const arc = [0];
  for (let j = 1; j < per; j++) arc.push(arc[j - 1] + Math.hypot(PROFILE[j][0] - PROFILE[j - 1][0], PROFILE[j][1] - PROFILE[j - 1][1]));
  for (let i = 0; i < n; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z), th = Math.atan2(x, z), j = i % per;
    const up = smooth(9, 13, r) + smooth(0.5, 6, y);
    const comb = Math.pow(Math.abs(Math.sin(7 * th + 0.4 * Math.sin(0.4 * y))), 3);     // the atrium's comb-like ridges
    const k = 1 - 0.07 * Math.min(1, up) * comb;
    x *= k; z *= k;
    if (r < 12) y += 0.06 * Math.sin(x * 0.8) * Math.sin(z * 0.7);
    pos.setXYZ(i, x, y, z);
    tmp.copy(floor).lerp(wall, Math.min(1, up * 0.9)).lerp(crest, comb * 0.3 * Math.min(1, up));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    uv[i * 2] = Math.floor(i / per) / segs * 12; uv[i * 2 + 1] = arc[j] * 0.28;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const nm = geo.attributes.normal.array;
  for (let j = 0; j < per; j++) {
    const a = j * 3, b = (segs * per + j) * 3;
    const x = nm[a] + nm[b], y = nm[a + 1] + nm[b + 1], z = nm[a + 2] + nm[b + 2], l = Math.hypot(x, y, z) || 1;
    nm[a] = nm[b] = x / l; nm[a + 1] = nm[b + 1] = y / l; nm[a + 2] = nm[b + 2] = z / l;
  }
  const probe = 5 * per + 6, toAxis = [-pos.getX(probe), 6 - pos.getY(probe), -pos.getZ(probe)];
  if (nm[probe * 3] * toAxis[0] + nm[probe * 3 + 1] * toAxis[1] + nm[probe * 3 + 2] * toAxis[2] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.index.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  return geo;
}

/** buildValveStage(quality) -> {group, ship, update(time, dt, field), burst(x, z), reset(), dispose()} */
export function buildValveStage(quality = 'low') {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(91);
  const group = new THREE.Group();
  group.position.set(0, STAGE_Y, 0);
  group.visible = false;
  const tex = makeTissueTexture(256, 91);
  const materials = [];

  const style = { tex, fancy: tier !== 'pi', fog: FOG, fogDen: 0.036, rim: 0xff9a9a, glow: 0xff7080, veinCol: 0x60102e, glowK: 0.95, gloss: 60, breath: 0.02, patchK: [2 / 12, 0.16] };
  const wallMat = createTissueMaterial(style);
  const chamber = new THREE.Mesh(chamberGeometry({ high: 64, low: 48, pi: 36 }[tier]), wallMat);
  chamber.frustumCulled = false;
  group.add(chamber); materials.push(wallMat);

  // The valve: a ring and three flaps in the far side of the room, facing down the room (-z), opening toward -z. Behind it the
  // ventricle glows a deeper red.
  const valveZ = -9.4, valveY = 3.4, R = 3.3;
  const F = ringFrame([0, valveY, valveZ], [0, 0, -1], [0, 1, 0]);
  const mb = createMorphBuilder();
  addLeaflets(mb, F, { n: 3, R, group: 0, col: [0.78, 0.42, 0.58], hang: 0.75, bulge: 0.12 });
  addRing(mb, F, { R: R * 1.04, r: 0.4, group: 0 });
  const valveMat = createMorphMaterial({ fog: FOG, fogDen: 0.036, rim: 0xffb0b0, glow: 0xff7a80, glowK: 0.55 });
  const valve = new THREE.Mesh(mb.join(), valveMat);
  valve.frustumCulled = false;
  group.add(valve); materials.push(valveMat);
  const beyondMat = createJellyMaterial({ color: 0xb02030, rim: 0xff6070, alpha: 1, wobble: 0, fog: FOG, fogDen: 0.02 });
  beyondMat.uniforms.uGlow.value = 0.7;
  const beyond = new THREE.Mesh(new THREE.CircleGeometry(R * 1.05, 28), beyondMat);
  beyond.position.set(0, valveY, valveZ - 1.2);
  group.add(beyond);
  const jellies = [beyondMat];

  // The pressure zone: a ring of light on the floor in front of the valve that brightens as cells gather in it.
  const zoneMat = new THREE.MeshBasicMaterial({ color: 0xffb0a0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const zone = new THREE.Mesh(new THREE.RingGeometry(3.0, 3.4, 48), zoneMat);
  zone.rotation.x = -Math.PI / 2; zone.position.set(0, 0.06, -6.2);
  zone.renderOrder = 2;
  group.add(zone);

  // Red cells: one instanced mesh; the same shader as the ride's cells, held still, with the matrices written each frame.
  const cellMat = createCellMaterial('rbc', { fog: FOG, fogDen: 0.036, still: true });
  const rg = rbcGeometry({ high: 14, low: 12, pi: 8 }[tier]);
  const move = new Float32Array(CAP * 4), spin = new Float32Array(CAP * 4), info = new Float32Array(CAP * 2);
  for (let i = 0; i < CAP; i++) { move.set([0, 0, 1, rand()], i * 4); spin.set([0, 1, 0, 0.0], i * 4); info.set([0.12, 0], i * 2); }
  rg.setAttribute('aMove', new THREE.InstancedBufferAttribute(move, 4));
  rg.setAttribute('aSpin', new THREE.InstancedBufferAttribute(spin, 4));
  rg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2));
  const cells = new THREE.InstancedMesh(rg, cellMat, CAP);
  cells.frustumCulled = false;
  group.add(cells); materials.push(cellMat);

  const motes = (() => {
    const spots = [];
    for (let i = 0; i < Q.motes * 0.5; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 12; spots.push({ pos: [Math.sin(a) * r, 0.4 + rand() * 11, Math.cos(a) * r], dir: [0.2, 1, -0.6] }); }
    return createMotes({ spots, size: 0.08, colour: 0xffc8a8, flow: 0.4, cycle: 4, fogDen: 0.036, seed: 41 });
  })();
  group.add(motes.points);

  const shipMat = createJellyMaterial({ color: 0xcfeaf0, rim: 0x9ff0ff, alpha: 1, wobble: 0, fog: FOG, fogDen: 0.036 });
  const hull = new THREE.CapsuleGeometry(0.7, 1.6, 6, 14); hull.rotateZ(Math.PI / 2); hull.deleteAttribute('uv');
  const ship = new THREE.Mesh(hull, shipMat); ship.position.set(0, 0.8, 10.7); ship.frustumCulled = false;
  const lampMat = createJellyMaterial({ color: 0xfff0b0, rim: 0xffffff, alpha: 1, wobble: 0, fog: FOG, fogDen: 0.036 });
  lampMat.uniforms.uGlow.value = 0.8;
  const lampGeo = new THREE.SphereGeometry(0.45, 12, 9); lampGeo.deleteAttribute('uv');
  const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(0, 0.25, -0.35); ship.add(lamp);
  group.add(ship); jellies.push(shipMat, lampMat);

  const sparks = createParticles(80, { additive: true, soft: 1.5, maxPx: 90, rise: 0.6, drag: 1.2, alpha: (k) => k, color: (k, o) => { o[0] = 1; o[1] = 0.7 + 0.2 * k; o[2] = 0.5 + 0.3 * k; } });
  group.add(sparks.points);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    group, ship,
    burst(x, z) {
      for (let i = 0; i < 22; i++) {
        const a = rand() * 6.283, s = 0.6 + rand() * 1.8;
        sparks.emit(x, 1.0, z, Math.cos(a) * s, 0.8 + rand() * 1.6, Math.sin(a) * s, 0.3 + rand() * 0.25, 0.9 + rand() * 0.5, [1, 1, 1]);
      }
    },
    flash() {},
    update(time, dt, field) {
      tickTissue(materials, time, undefined, Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4));
      motes.update(time);
      for (const m of jellies) m.uniforms.uTime.value = time;
      valveMat.userData.setAmounts([field.open]);
      valveMat.uniforms.uGlow.value = 0.55 + 1.2 * field.pressure * (1 - field.open);
      zoneMat.opacity = 0.14 + 0.5 * field.pressure + 0.12 * Math.sin(time * 4);
      zone.scale.setScalar(1 + 0.04 * Math.sin(time * 3) + 0.08 * field.pressure);
      let n = 0;
      for (const c of field.cells) {
        if (n >= CAP) break;
        if (c.state === 'gone') continue;
        const sp = Math.hypot(c.vx ?? 0, c.vz ?? 0), tilt = 0.12 * Math.sin(time * 1.3 + n * 1.7) + Math.min(0.5, sp * 0.12);
        _e.set(tilt, n * 1.3 + time * 0.2, 0.1 * Math.cos(time + n));
        _q.setFromEuler(_e);
        const lift = c.state === 'passing' ? 0.6 + 1.6 * (1 - Math.min(1, (field.valve.z + 2.5 - c.z) / 3 + 1)) : 0;
        _p.set(c.x, 0.62 + 0.06 * Math.sin(time * 1.6 + n) + lift * 0.5, c.z);
        const k = 1.4, sq = 1 + Math.min(0.2, sp * 0.05);
        _s.set(k * sq, k / sq, k * sq);
        cells.setMatrixAt(n++, _m.compose(_p, _q, _s));
      }
      for (let i = n; i < CAP; i++) cells.setMatrixAt(i, ZERO);
      cells.instanceMatrix.needsUpdate = true;
      sparks.update(dt);
    },
    reset() { sparks.clear(); },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
