// The step-out stage: a small chamber of stomach lining to walk about in, with white cells, bacteria and the ship, drawn from
// a trap field (journey/trap-field.js). It sits far off from the ride (STAGE_Y up), so it never overlaps the tube, and is
// switched on only while stepped out. Everything is the same cheap material family as the ride: tissue shader for the
// chamber, jelly shader for the creatures; one draw call for the glands, a handful for the creatures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, instanceOnWall, lathe, smooth } from './tissue.js';
import { createJellyMaterial } from './jelly.js';
import { createMotes } from './motes.js';
import { createParticles } from './particles.js';

export const STAGE_Y = 600;
const FOG = 0x3a0a10;
// The chamber's profile, floor then wall then dome, as [radius, height].
const PROFILE = [[0, 0], [3, 0.02], [6, 0], [10, 0.05], [12.2, 0.6], [13.4, 2.2], [14, 4.4], [13.4, 7.2], [11.4, 10], [8, 12.2], [4, 13.4], [0, 13.8]];
const GLAND = [[0, 0], [0.5, 0], [0.54, 0.08], [0.44, 0.24], [0.24, 0.34], [0, 0.37]];

function chamberGeometry(segs) {
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = geo.attributes.position, n = pos.count, per = PROFILE.length;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const floor = new THREE.Color(0xe0806e), wall = new THREE.Color(0x9a2c3a), crest = new THREE.Color(0xf0a090), tmp = new THREE.Color();
  // arc length along the profile, so the texture is not stretched where the wall climbs
  const arc = [0];
  for (let j = 1; j < per; j++) arc.push(arc[j - 1] + Math.hypot(PROFILE[j][0] - PROFILE[j - 1][0], PROFILE[j][1] - PROFILE[j - 1][1]));
  for (let i = 0; i < n; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z), th = Math.atan2(x, z), j = i % per;
    const up = smooth(9, 13, r) + smooth(0.5, 6, y);
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(10 * th + 0.5 * Math.sin(0.35 * y + th * 3)), 1.4);
    const k = 1 - 0.09 * Math.min(1, up) * ridge;
    x *= k; z *= k;
    if (r < 12) y += 0.07 * Math.sin(x * 0.9) * Math.sin(z * 0.8) + 0.04 * Math.sin(x * 2.3 + z * 1.7); // gentle lumps in the floor
    pos.setXYZ(i, x, y, z);
    tmp.copy(floor).lerp(wall, Math.min(1, up * 0.9)).lerp(crest, ridge * 0.35 * Math.min(1, up));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    uv[i * 2] = Math.floor(i / per) / segs * 12; // from the column, not the angle (atan2 jumps at the back) uv[i * 2 + 1] = arc[j] * 0.28;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  // one normal across the seam, and make them point inward (toward the axis)
  const nm = geo.attributes.normal.array;
  for (let j = 0; j < per; j++) {
    const a = j * 3, b = (segs * per + j) * 3;
    const x = nm[a] + nm[b], y = nm[a + 1] + nm[b + 1], z = nm[a + 2] + nm[b + 2], l = Math.hypot(x, y, z) || 1;
    nm[a] = nm[b] = x / l; nm[a + 1] = nm[b + 1] = y / l; nm[a + 2] = nm[b + 2] = z / l;
  }
  const probe = 5 * per + 6; // a wall vertex
  const toAxis = [-pos.getX(probe), 6 - pos.getY(probe), -pos.getZ(probe)];
  if (nm[probe * 3] * toAxis[0] + nm[probe * 3 + 1] * toAxis[1] + nm[probe * 3 + 2] * toAxis[2] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.index.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  return geo;
}

function bacteriumGeometry() {
  const body = new THREE.CapsuleGeometry(0.16, 0.5, 4, 10); body.rotateZ(Math.PI / 2);
  const parts = [body];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map((s) => new THREE.Vector3(-0.4 - s * 0.16, Math.sin(a) * 0.05 * s, Math.cos(a) * 0.05 * s)));
    const tube = new THREE.TubeGeometry(curve, 14, 0.018, 4, false);
    const tail = new Float32Array(tube.attributes.position.count);
    for (let i = 0; i < tail.length; i++) tail[i] = Math.floor(i / 5) / 14; // 5 vertices per ring (4 sides + seam)
    tube.setAttribute('aTail', new THREE.BufferAttribute(tail, 1));
    parts.push(tube);
  }
  for (const g of parts) if (!g.attributes.aTail) g.setAttribute('aTail', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  for (const g of parts) { g.deleteAttribute('uv'); }
  return mergeGeometries(parts);
}

/** buildStage(quality, {cells, bacteria}) -> {group, update(time, dt, field), burst(x, z), flash(cellIndex), reset(), dispose()} */
export function buildStage(quality = 'low', { cells = 5, bacteria = 3 } = {}) {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(77);
  const group = new THREE.Group();
  group.position.set(0, STAGE_Y, 0);
  group.visible = false;
  const tex = makeTissueTexture(256, 77);
  const materials = [];

  const style = { tex, fancy: tier !== 'pi', fog: FOG, fogDen: 0.034, rim: 0xffa08a, glow: 0xffb070, veinCol: 0x70142a, glowK: 1.0, gloss: 60, breath: 0.02, patchK: [2 / 12, 0.16] };
  const wallMat = createTissueMaterial(style);
  const chamber = new THREE.Mesh(chamberGeometry({ high: 64, low: 48, pi: 36 }[tier]), wallMat);
  chamber.frustumCulled = false;
  group.add(chamber); materials.push(wallMat);

  // Glands dotted over the floor.
  const glandMat = createTissueMaterial({ ...style, veins: 0.15, bump: 0.35, gloss: 70, spec: 0.9, rimK: 0.6, rim: 0xffb09c, breath: 0, patchK: undefined });
  const spots = [], nGl = { high: 300, low: 200, pi: 90 }[tier];
  for (let i = 0; i < nGl; i++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 11.4, k = 0.14 + rand() * 0.16;
    spots.push({ pos: [Math.sin(a) * r, -0.03, Math.cos(a) * r], n: [0, 1, 0], scale: [k, k * (0.5 + rand() * 0.4), k], spin: rand() * 6.28, colour: [0.95, 0.66 + rand() * 0.14, 0.62 + rand() * 0.12] });
  }
  group.add(instanceOnWall(lathe(GLAND, 9), glandMat, spots)); materials.push(glandMat);

  // Specks drifting up through the chamber.
  const mSpots = [];
  for (let i = 0; i < Q.motes * 0.5; i++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 12;
    mSpots.push({ pos: [Math.sin(a) * r, 0.4 + rand() * 11, Math.cos(a) * r], dir: [0, 1, 0] });
  }
  const motes = createMotes({ spots: mSpots, size: 0.08, colour: 0xffd0b8, flow: 0.25, cycle: 4, fogDen: 0.034, seed: 31 });
  group.add(motes.points);

  // White cells: clear blue-white jelly with a purple, lobed nucleus inside.
  const cellMats = [], cellMeshes = [], flashes = new Float32Array(cells);
  const cellGeo = new THREE.SphereGeometry(0.9, 26, 18);
  const nucGeo = mergeGeometries([[0.28, 0, 0.1, 0.05], [0.24, 0.3, -0.05, -0.1], [0.22, -0.28, 0.0, -0.18]].map(([r, x, y, z]) => { const g = new THREE.SphereGeometry(r, 12, 9); g.translate(x, y, z); g.deleteAttribute('uv'); return g; }));
  cellGeo.deleteAttribute('uv');
  for (let i = 0; i < cells; i++) {
    const m = createJellyMaterial({ color: 0xd8ecff, rim: 0xcfe9ff, alpha: 0.32, wobble: 0.05, seed: i * 1.7, glowColor: 0xffe08a, fog: FOG, fogDen: 0.034 });
    const mesh = new THREE.Mesh(cellGeo, m); mesh.renderOrder = 2; mesh.frustumCulled = false;
    const nm = createJellyMaterial({ color: 0x7a56c8, rim: 0xb090ff, alpha: 1, wobble: 0.03, seed: i, fog: FOG, fogDen: 0.034 });
    const nuc = new THREE.Mesh(nucGeo, nm); nuc.renderOrder = 1; nuc.frustumCulled = false;
    mesh.add(nuc);
    group.add(mesh); cellMats.push(m, nm); cellMeshes.push(mesh);
  }

  // Bacteria: green rods with waving tails. When engulfed they slide into the cell that caught them and shrink away.
  const bacGeo = bacteriumGeometry();
  const bacMeshes = [];
  for (let i = 0; i < bacteria; i++) {
    const m = createJellyMaterial({ color: 0x9aa830, rim: 0xe8f070, alpha: 1, wobble: 0.02, seed: i * 2.3, fog: FOG, fogDen: 0.034 });
    const mesh = new THREE.Mesh(bacGeo, m); mesh.frustumCulled = false;
    mesh.scale.setScalar(1.7);
    group.add(mesh); cellMats.push(m); bacMeshes.push(mesh);
  }
  const dying = new Array(bacteria).fill(null);

  // The ship, parked at the edge behind where you step out.
  const shipMat = createJellyMaterial({ color: 0xcfeaf0, rim: 0x9ff0ff, alpha: 1, wobble: 0, fog: FOG, fogDen: 0.034 });
  const hull = new THREE.CapsuleGeometry(0.7, 1.6, 6, 14); hull.rotateZ(Math.PI / 2); hull.deleteAttribute('uv');
  const ship = new THREE.Mesh(hull, shipMat); ship.position.set(0, 0.8, 10.7); ship.frustumCulled = false;
  const lampMat = createJellyMaterial({ color: 0xfff0b0, rim: 0xffffff, alpha: 1, wobble: 0, fog: FOG, fogDen: 0.034 });
  lampMat.uniforms.uGlow.value = 0.8;
  const lampGeo = new THREE.SphereGeometry(0.45, 12, 9); lampGeo.deleteAttribute('uv');
  const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(0, 0.25, -0.35); ship.add(lamp);
  group.add(ship); cellMats.push(shipMat, lampMat);

  const sparks = createParticles(80, { additive: true, soft: 1.5, maxPx: 90, rise: 0.6, drag: 1.2, alpha: (k) => k, color: (k, o) => { o[0] = 1; o[1] = 0.8 + 0.2 * k; o[2] = 0.55 + 0.3 * k; } });
  group.add(sparks.points);

  const _tmp = new THREE.Vector3();
  return {
    group, ship,
    /** A puff of sparkles at (x, z) on the floor: a germ engulfed. */
    burst(x, z) {
      for (let i = 0; i < 18; i++) {
        const a = rand() * 6.283, s = 0.6 + rand() * 1.6;
        sparks.emit(x, 0.9, z, Math.cos(a) * s, 0.8 + rand() * 1.4, Math.sin(a) * s, 0.28 + rand() * 0.2, 0.9 + rand() * 0.5, [1, 1, 1]);
      }
    },
    flash(i) { flashes[i] = 1; },
    update(time, dt, field) {
      tickTissue(materials, time, undefined, Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4));
      motes.update(time);
      for (const m of cellMats) m.uniforms.uTime.value = time;
      field.cells.forEach((c, i) => {
        const mesh = cellMeshes[i];
        if (!mesh) return;
        const sp = Math.hypot(c.vx, c.vz), bob = 0.9 + 0.05 * Math.sin(time * 1.6 + i * 2);
        mesh.position.set(c.x, bob, c.z);
        const sq = 1 + Math.min(0.18, sp * 0.04);
        mesh.scale.set(sq, 1 / Math.sqrt(sq), sq);
        flashes[i] = Math.max(0, flashes[i] - dt * 1.4);
        cellMats[i * 2].uniforms.uGlow.value = flashes[i] * 0.9;
      });
      field.bacteria.forEach((b, i) => {
        const mesh = bacMeshes[i];
        if (!mesh) return;
        if (b.alive) {
          mesh.visible = true;
          mesh.position.set(b.x, 0.28, b.z);
          mesh.rotation.y = Math.atan2(-b.dz, b.dx) + Math.sin(time * 0.8 + i) * 0.4;
          mesh.scale.setScalar(1.7);
        } else if (mesh.visible) {
          dying[i] ??= { t0: time, x: b.x, z: b.z };
          const d = dying[i], k = Math.min(1, (time - d.t0) / 0.8), cell = field.cells[b.by];
          if (k >= 1 || !cell) { mesh.visible = false; return; }
          _tmp.set(d.x + (cell.x - d.x) * k, 0.28 + 0.6 * k, d.z + (cell.z - d.z) * k);
          mesh.position.copy(_tmp);
          mesh.scale.setScalar(1.7 * (1 - k * 0.85));
        }
      });
      sparks.update(dt);
    },
    reset() { dying.fill(null); flashes.fill(0); bacMeshes.forEach((m) => { m.visible = true; }); sparks.clear(); },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
