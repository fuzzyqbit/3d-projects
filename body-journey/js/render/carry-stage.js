// The villi stop's stage: a clearing on the floor of the small intestine to walk about in, ringed by a forest of swaying villi, with
// six tall villi to deliver to, glowing nutrients drifting about, and the ship parked at the edge. Drawn from a carry field
// (journey/carry-field.js). It sits far off from the ride (STAGE_Y up, like the stomach's stage) and is on only while stepped out.
// Draw calls: the floor, the forest (a few chunks), the delivery villi, 6 nutrients, the ship, specks and sparks.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, smooth } from './tissue.js';
import { createJellyMaterial } from './jelly.js';
import { createMotes } from './motes.js';
import { createParticles } from './particles.js';
import { createVilliMaterial, villusGeometry, instanceVilli } from './villi.js';
import { STAGE_Y } from './stage.js';

const FOG = 0x2a0626, FOG_DEN = 0.045;
const PROFILE = [[0, 0], [8, 0.02], [16, 0], [24, 0.1], [29, 0.9], [32, 3.5], [32, 8], [28, 14], [20, 19], [10, 22], [0, 23]];
const KIND_COLOUR = { sugar: { c: 0xfff0b0, rim: 0xffffff, glow: 0xffe08a }, amino: { c: 0xff9ac8, rim: 0xffd0e8, glow: 0xff80b8 }, fat: { c: 0xffe070, rim: 0xfff4c0, glow: 0xffd040 } };
const VILLUS_SCALE = [3.6, 4.6, 3.6];                    // base radius 0.31*3.6 ~ 1.1, matching the field's villus radius, about 5.5 tall

function floorGeometry(segs) {
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = geo.attributes.position, n = pos.count, per = PROFILE.length;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color(), a = new THREE.Color(0x8a2650), b = new THREE.Color(0xc86a78);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z), j = i % per;
    pos.setY(i, pos.getY(i) + 0.06 * Math.sin(x * 0.7) * Math.sin(z * 0.6) * (1 - smooth(14, 26, r)));
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.4 + z * 0.3));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    uv[i * 2] = Math.floor(i / per) / segs * 14; uv[i * 2 + 1] = PROFILE[j][0] * 0.3 + PROFILE[j][1] * 0.2;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const nm = geo.attributes.normal.array;
  for (let j = 0; j < per; j++) { // one normal across the seam
    const p = j * 3, q = (segs * per + j) * 3, x = nm[p] + nm[q], y = nm[p + 1] + nm[q + 1], zz = nm[p + 2] + nm[q + 2], l = Math.hypot(x, y, zz) || 1;
    nm[p] = nm[q] = x / l; nm[p + 1] = nm[q + 1] = y / l; nm[p + 2] = nm[q + 2] = zz / l;
  }
  const probe = 4 * per + 2;  // a floor vertex: its normal should point up (into the chamber)
  if (nm[probe * 3 + 1] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.index.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  return geo;
}

/** buildCarryStage(quality) -> {group, ship, update(time, dt, field), burst(x, z), reset(), dispose()} */
export function buildCarryStage(quality = 'low', { nutrients = 6, villi = 6 } = {}) {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(91);
  const group = new THREE.Group();
  group.position.set(0, STAGE_Y, 0);
  group.visible = false;
  const tex = makeTissueTexture(256, 91);
  const materials = [];

  const floorMat = createTissueMaterial({ tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, rim: 0xff9a9a, glow: 0xff6a8a, veinCol: 0x60102e, glowK: 0.5, rimK: 0.5, bump: 0.12, lit: 0.6, gloss: 60, breath: 0.02, patchK: [2 / 14, 0.16] });
  const floor = new THREE.Mesh(floorGeometry({ high: 64, low: 48, pi: 36 }[tier]), floorMat);
  floor.frustumCulled = false;
  group.add(floor); materials.push(floorMat);

  // The forest: villi on the floor beyond the clearing, and a low fuzz of small ones in it, all swaying.
  const kq = { high: 1, low: 0.55, pi: 0.25 }[tier];
  const mat = createVilliMaterial({ fog: FOG, fogDen: FOG_DEN, rim: 0xff9a8c, rimK: 0.45, core: 0xff3550, sway: 0.13 });
  materials.push(mat);
  const forest = [];
  for (let i = 0, n = Math.round(900 * kq); i < n; i++) {
    const a = rand() * 6.283, r = 11.5 + Math.sqrt(rand()) * 17, k = 2.2 + rand() * 2.6;
    forest.push({ pos: [Math.sin(a) * r, -0.05, Math.cos(a) * r], n: [0, 1, 0], scale: [k * 0.6, k * 1.05, k * 0.6], spin: rand() * 6.28, tilt: (rand() - 0.5) * 0.25, colour: [0.9 + 0.2 * rand(), 0.95 + 0.1 * rand(), 0.95 + 0.1 * rand()], key: Math.atan2(Math.sin(a), Math.cos(a)) });
  }
  forest.sort((p, q) => p.key - q.key);
  for (let i = 0, n = Math.round(500 * kq); i < n; i++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 11, k = 0.35 + rand() * 0.35;
    forest.push({ pos: [Math.sin(a) * r, -0.04, Math.cos(a) * r], n: [0, 1, 0], scale: [k, k, k], spin: rand() * 6.28, colour: [1, 1, 1] });
  }
  for (const m of instanceVilli(villusGeometry({ high: 8, low: 6, pi: 5 }[tier]), mat, forest, { chunks: 1 })) group.add(m);

  // The villi to deliver to: tall, with a bright capillary, and an instanced glow that rises each time they take something in.
  const heroMat = createVilliMaterial({ fog: FOG, fogDen: FOG_DEN, rim: 0xffb0a0, rimK: 0.5, core: 0xff3550, coreK: 0.85, sway: 0.03, glow: true });
  materials.push(heroMat);
  const tallSpots = Array.from({ length: villi }, () => ({ pos: [0, -0.05, 0], n: [0, 1, 0], scale: VILLUS_SCALE, spin: rand() * 6, colour: [1, 1, 1] }));
  const tall = instanceVilli(villusGeometry(12, [0.45, 0.08, 0.2], [0.9, 0.5, 0.5]), heroMat, tallSpots, { glow: true })[0];
  tall.frustumCulled = false;
  group.add(tall);
  const glowAttr = tall.geometry.attributes.aGlow, glowLevel = new Float32Array(villi), glowKick = new Float32Array(villi);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(...VILLUS_SCALE), _p = new THREE.Vector3(), _o = new THREE.Quaternion();
  let placed = false;

  // Specks drifting up, and food-coloured sparks.
  const mSpots = [];
  for (let i = 0; i < Q.motes * 0.5; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 26; mSpots.push({ pos: [Math.sin(a) * r, 0.4 + rand() * 14, Math.cos(a) * r], dir: [0, 1, 0] }); }
  const motes = createMotes({ spots: mSpots, size: 0.09, colour: 0xffd8b0, flow: 0.25, cycle: 4, fogDen: FOG_DEN, seed: 31 });
  group.add(motes.points);
  const sparks = createParticles(80, { additive: true, soft: 1.5, maxPx: 90, rise: 0.6, drag: 1.2, alpha: (k) => k, color: (k, o) => { o[0] = 1; o[1] = 0.8 + 0.2 * k; o[2] = 0.55 + 0.3 * k; } });
  group.add(sparks.points);

  // Nutrients: glowing blobs, coloured by what they are (sugar, amino acid, fat).
  const kinds = ['sugar', 'amino', 'fat'];
  const nutGeo = new THREE.SphereGeometry(0.46, 20, 14); nutGeo.deleteAttribute('uv');
  const nutMats = [], nutMeshes = [];
  for (let i = 0; i < nutrients; i++) {
    const k = KIND_COLOUR[kinds[i % 3]];
    const m = createJellyMaterial({ color: k.c, rim: k.rim, alpha: 0.85, wobble: 0.05, seed: i * 1.3, glowColor: k.glow, fog: FOG, fogDen: FOG_DEN });
    m.uniforms.uGlow.value = 0.35;
    const mesh = new THREE.Mesh(nutGeo, m); mesh.frustumCulled = false; mesh.renderOrder = 3;
    group.add(mesh); nutMats.push(m); nutMeshes.push(mesh);
  }

  // The ship, parked at the edge behind where you step out.
  const shipMat = createJellyMaterial({ color: 0xcfeaf0, rim: 0x9ff0ff, alpha: 1, wobble: 0, fog: FOG, fogDen: FOG_DEN });
  const hull = new THREE.CapsuleGeometry(0.7, 1.6, 6, 14); hull.rotateZ(Math.PI / 2); hull.deleteAttribute('uv');
  const ship = new THREE.Mesh(hull, shipMat); ship.position.set(0, 0.8, 10.7); ship.frustumCulled = false;
  const lampMat = createJellyMaterial({ color: 0xfff0b0, rim: 0xffffff, alpha: 1, wobble: 0, fog: FOG, fogDen: FOG_DEN });
  lampMat.uniforms.uGlow.value = 0.8;
  const lampGeo = new THREE.SphereGeometry(0.45, 12, 9); lampGeo.deleteAttribute('uv');
  const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(0, 0.25, -0.35); ship.add(lamp);
  group.add(ship);

  const rising = new Array(nutrients).fill(null);
  const jelly = [...nutMats, shipMat, lampMat];
  const TOP = VILLUS_SCALE[1] * 1.19 * 0.8;

  return {
    group, ship,
    burst(x, z, y = 1) {
      for (let i = 0; i < 16; i++) { const a = rand() * 6.283, s = 0.5 + rand() * 1.4; sparks.emit(x, y, z, Math.cos(a) * s, 0.8 + rand() * 1.4, Math.sin(a) * s, 0.3 + rand() * 0.2, 0.9 + rand() * 0.5, [1, 1, 1]); }
    },
    update(time, dt, field) {
      if (!placed) { // the delivery villi stand where the field put them (the field's layout is chosen when the stop starts)
        field.villi.forEach((v, i) => { _m.compose(_p.set(v.x, -0.05, v.z), _o.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), _s); tall.setMatrixAt(i, _m); });
        tall.instanceMatrix.needsUpdate = true; placed = true;
      }
      tickTissue(materials, time, undefined, Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4));
      motes.update(time);
      for (const m of jelly) m.uniforms.uTime.value = time;
      field.villi.forEach((v, i) => {
        glowKick[i] = Math.max(0, glowKick[i] - dt * 0.8);
        glowLevel[i] = Math.min(1, v.fed * 0.3) * (0.8 + 0.2 * Math.sin(time * 3 + i)) + glowKick[i];
        glowAttr.array[i] = glowLevel[i];
      });
      glowAttr.needsUpdate = true;
      field.nutrients.forEach((n, i) => {
        const mesh = nutMeshes[i]; if (!mesh) return;
        if (n.state === 'absorbed') {
          rising[i] ??= { t0: time, v: field.villi[n.by] };
          const r = rising[i], k = Math.min(1, (time - r.t0) / 1.6);
          if (k >= 1) { if (mesh.visible) { mesh.visible = false; this.burst(r.v.x, r.v.z, TOP); glowKick[n.by] = 1; } return; }
          // slides into the villus and climbs its capillary, shrinking as it goes
          mesh.position.set(r.v.x + Math.sin(k * 14) * 0.12 * (1 - k), 0.6 + k * TOP, r.v.z + Math.cos(k * 14) * 0.12 * (1 - k));
          mesh.scale.setScalar(0.7 * (1 - 0.4 * k));
          nutMats[i].uniforms.uGlow.value = 0.8;
          return;
        }
        mesh.visible = true;
        const carried = n.state === 'carried';
        mesh.position.set(n.x, (carried ? 0.7 : 0.7) + 0.08 * Math.sin(time * 2 + i), n.z);
        mesh.scale.setScalar(carried ? 0.42 : 1);
        nutMats[i].uniforms.uGlow.value = carried ? 0.35 : 0.3 + 0.1 * Math.sin(time * 3 + i);
      });
      sparks.update(dt);
    },
    reset() { rising.fill(null); glowKick.fill(0); nutMeshes.forEach((m) => { m.visible = true; }); sparks.clear(); placed = false; },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
