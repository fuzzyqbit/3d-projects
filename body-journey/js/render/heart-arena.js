// The Defenders arena for the heart: a widened chamber, separate from the ride, with the same API as arena.js's buildArena.
//   buildHeartArena(quality) -> {group, update(time, dt), ripple(x, z, strength), cameraLimit, dispose()}
// The floor is a bowl of blood (the acid shader, recoloured, with ripples) with red cells whirling slowly in it; the wall climbs out of it
// as muscle, folded into braided ridges (trabeculae), with pegs of papillary muscle, two valves in the wall that swing open and shut with
// the heartbeat, a pale electric wave spreading from the pacemaker, and the whole wall squeezing in on each beat. The group sits far above
// the ride and the stomach arena (ARENA_Y), the blood's surface at local y = 0. Draw calls: the wall, the blood, the valves, the pegs, the
// pits, the cells (two, with their nuclei), the specks.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, smooth, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { createAcidSurface } from './acid.js';
import { createCellMaterial, rbcGeometry, makeCells } from './blood-cells.js';
import { createMorphMaterial, createMorphBuilder, addLeaflets, addRing, ringFrame } from './morph.js';
import { valveOpen, contraction, pulse as heartPulse, spark } from '../core/heartbeat.js';
import { ARENA_Y } from './arena.js';

export const SHORE_R = 16;
export const CAMERA_LIMIT = 17.6;
const FOG = 0x2a0610, FOG_DEN = 0.022;
const PROFILE = [[14.5, -0.5], [16, 0], [17.2, 0.8], [18.6, 2.6], [20.2, 5.2], [21.6, 8.4], [22.4, 11.8], [21.8, 15.6], [19, 19.6], [13.5, 22.8], [7, 24.6], [0, 25.2]];
const spline = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
const _p = new THREE.Vector2();

/** Braided ridges of muscle: 0 in a groove to 1 on a ridge. */
const ridgeAt = (th, y) => {
  const a = 1 - Math.abs(Math.sin(5 * th + 0.35 * y + 1.3 * Math.sin(2 * th - 0.22 * y)));
  const b = 1 - Math.abs(Math.sin(8 * th - 0.3 * y + 1.9 * Math.sin(th + 0.17 * y) + 1.7));
  return Math.max(Math.pow(a, 3.5), 0.75 * Math.pow(b, 4.5));
};
export function wallAt(u, th) {
  spline.getPointAt(Math.min(1, Math.max(0, u)), _p);
  let r = _p.x, y = _p.y;
  const ridge = ridgeAt(th, y);
  r -= 2.3 * smooth(0.3, 3, y) * (1 - smooth(13, 20, y)) * ridge;
  r *= 1 + 0.02 * Math.sin(3 * th + y * 0.2);
  return { x: Math.sin(th) * r, y, z: Math.cos(th) * r, r, ridge };
}
/** The wall point at height y (the profile rises all the way). */
function wallAtY(y, th) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; spline.getPointAt(m, _p); if (_p.y < y) lo = m; else hi = m; }
  return wallAt((lo + hi) / 2, th);
}

function bowlGeometry(segs, rows) {
  const per = rows + 1, n = (segs + 1) * per;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const shore = new THREE.Color(0xd8707e), wall = new THREE.Color(0x902a40), dome = new THREE.Color(0x4a1024), crest = new THREE.Color(0xf09aa0), tmp = new THREE.Color();
  const arcs = [0];
  for (let j = 1; j <= rows; j++) { spline.getPointAt((j - 1) / rows, _p); const a = _p.clone(); spline.getPointAt(j / rows, _p); arcs.push(arcs[j - 1] + a.distanceTo(_p)); }
  for (let i = 0; i <= segs; i++) {
    const th = (i % segs) / segs * Math.PI * 2;
    for (let j = 0; j <= rows; j++) {
      const w = wallAt(j / rows, th), k = i * per + j;
      pos[k * 3] = w.x; pos[k * 3 + 1] = w.y; pos[k * 3 + 2] = w.z;
      tmp.copy(shore).lerp(wall, smooth(0.5, 5, w.y)).lerp(dome, smooth(14, 26, w.y)).lerp(crest, w.ridge * 0.5 * (1 - smooth(14, 22, w.y)));
      tmp.multiplyScalar(0.5 + 0.62 * w.ridge);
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

export function buildHeartArena(quality = 'low') {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(5151);
  const group = new THREE.Group();
  group.name = 'defenders-heart-arena';
  group.position.set(0, ARENA_Y, 0);
  const wallGroup = new THREE.Group();     // everything that squeezes with the beat
  group.add(wallGroup);
  const tex = makeTissueTexture(tier === 'high' ? 512 : 256, 5151);
  const materials = [];

  const style = { tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, rim: 0xff9aa0, glow: 0xff6a78, veinCol: 0x6a1030, veins: 0.25, glowK: 1.0, gloss: 62, bump: 0.3, breath: 0, patchK: [2 / 36, 0.16], tile: 36, heart: true, sparkReach: [30, 26], sparkCol: 0xbfe8ff };
  const wallMat = createTissueMaterial(style);
  const bowl = new THREE.Mesh(bowlGeometry({ high: 120, low: 90, pi: 72 }[tier], { high: 48, low: 38, pi: 28 }[tier]), wallMat);
  bowl.frustumCulled = false;
  wallGroup.add(bowl); materials.push(wallMat);

  // The blood: the acid shader, red, with the same churn currents, ripples and shore.
  const blood = createAcidSurface({
    y: 0, box: { min: [-SHORE_R, 0, -SHORE_R], max: [SHORE_R, 0, SHORE_R] }, margin: 1.5, tex, fog: FOG, fogDen: FOG_DEN,
    depth: 2.2, basin: { x: 0, z: 0, radius: SHORE_R }, ripples: { high: 8, low: 6, pi: 4 }[tier], opaque: true, fancy: tier !== 'pi',
  });
  const U = blood.material.uniforms;
  U.uDeep.value.set(0x3a0208); U.uShallow.value.set(0xc01c2a); U.uShaft.value.set(0.9, 0.3, 0.28);
  U.uAbsorb.value.set(0.06, 1.0, 1.2); U.uCaus.value.set(1.0, 0.45, 0.35);   // blood takes the green and blue out of the light, leaving it red
  group.add(blood.mesh);

  // Papillary muscles: pegs of muscle standing on the wall low down, leaning in.
  const pegMat = createTissueMaterial({ ...style, heart: false, veins: 0.2, bump: 0.16, gloss: 72, spec: 0.8, rimK: 1.1, rim: 0xff8a90, glowK: 0.9, glow: 0xff4a5a, patchK: undefined });
  const pegs = [], nPeg = { high: 9, low: 7, pi: 5 }[tier];
  for (let i = 0; i < nPeg; i++) {
    const th = (i / nPeg) * Math.PI * 2 + 0.3 * Math.sin(i * 2.3), w = wallAtY(2.2 + 1.5 * rand(), th), l = Math.hypot(w.x, w.z) || 1;
    const k = 0.8 + 0.5 * rand();
    pegs.push({ pos: [w.x, w.y, w.z], n: [-w.x / l, 0.55, -w.z / l], scale: [2.0 * k, 3.2 * k, 2.0 * k], spin: rand() * 6, colour: [1.0, 0.3, 0.38] });
  }
  wallGroup.add(instanceOnWall(lathe([[0.62, 0], [0.56, 0.3], [0.4, 0.8], [0.24, 1.2], [0.001, 1.35]], 10), pegMat, pegs)); materials.push(pegMat);

  // Two valves in the wall (the ones blood leaves by): a pale ring and three flaps set into a dark pit, swinging open and shut on the beat.
  const pitMat = createTissueMaterial({ ...style, heart: false, veins: 0, bump: 0.1, gloss: 20, spec: 0.2, rimK: 0.8, rim: 0xff6070, glowK: 1.0, glow: 0xff4050, patchK: undefined });
  const pits = [], mb = createMorphBuilder();
  [[0.75, 8.6], [-2.2, 9.4]].forEach(([th, y], gi) => {
    const w = wallAtY(y, th), l = Math.hypot(w.x, w.z) || 1, out = [w.x / l, 0, w.z / l];
    pits.push({ pos: [w.x, w.y, w.z], n: [-out[0], 0, -out[2]], scale: [1.7, 1.6, 1.7], spin: 0, colour: [0.35, 0.05, 0.08] });
    const at = [w.x - out[0] * 1.2, w.y, w.z - out[2] * 1.2], F = ringFrame(at, out, [0, 1, 0]);
    addLeaflets(mb, F, { n: 3, R: 3.4, group: gi, col: [0.9, 0.58, 0.62], hang: 0.7, bulge: 0.14 });
    addRing(mb, F, { R: 3.55, r: 0.4, group: gi });
  });
  wallGroup.add(instanceOnWall(lathe([[1.3, 0], [1.1, 0.1], [0.8, -0.3], [0.45, -0.8], [0.001, -1.2]], 14), pitMat, pits)); materials.push(pitMat);
  const valveMat = createMorphMaterial({ fog: FOG, fogDen: FOG_DEN, rim: 0xffb0b0, glow: 0xff7a80, glowK: 0.5 });
  const valves = new THREE.Mesh(mb.join(), valveMat);
  valves.frustumCulled = false;
  wallGroup.add(valves); materials.push(valveMat);

  // Red cells whirling slowly round the bowl.
  const nCells = { high: 80, low: 52, pi: 26 }[tier], spots = [];
  for (let i = 0; i < nCells; i++) {
    const a = rand() * 6.283, r = 3 + Math.sqrt(rand()) * 12, y = 0.05 + 0.18 * rand();
    spots.push({ pos: [Math.sin(a) * r, y, Math.cos(a) * r], dir: [0, 1, 0], scale: 1.5, ox: 0.5 + 0.4 * rand(), squeeze: 0 });
  }
  const cellMat = createCellMaterial('rbc', { fog: FOG, fogDen: FOG_DEN, still: true, swirl: 0.08 });
  const cells = makeCells({ geometries: [rbcGeometry({ high: 10, low: 8, pi: 6 }[tier])], materials: [cellMat], spots, rand })[0];
  cells.renderOrder = 4;
  group.add(cells); materials.push(cellMat);

  // Specks hanging in the air of the chamber.
  const dust = [], nd = Math.round(Q.motes * 0.55);
  for (let i = 0; i < nd; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 19; dust.push({ pos: [Math.sin(a) * r, 0.3 + rand() * 12, Math.cos(a) * r], dir: [0, 1, 0] }); }
  const motes = createMotes({ spots: dust, size: 0.1, colour: 0xffb0a0, flow: 0.3, cycle: 7, fogDen: FOG_DEN, seed: 19 });
  group.add(motes.points);

  const sa = wallAtY(15, 1.2), avn = wallAtY(10, -0.4);
  const saPos = [sa.x, sa.y, sa.z], avPos = [avn.x, avn.y, avn.z];
  const amt = [0, 0];
  return {
    group, cameraLimit: CAMERA_LIMIT,
    update(time) {
      const bp = heartPulse(time), vo = valveOpen(time), ct = contraction(time);
      tickTissue(materials, time, undefined, 0.15 + 0.85 * bp);
      blood.tick(time, 0.15 + 0.85 * bp);
      motes.update(time);
      amt[0] = amt[1] = vo.sl;
      valveMat.userData.setAmounts(amt);
      const sp = spark(time);
      wallMat.userData.setSpark(0, saPos, sp.sa); wallMat.userData.setSpark(1, avPos, sp.av);
      const s = 1 - 0.03 * ct.ventricles - 0.012 * ct.atria; // the wall squeezes in on each beat
      wallGroup.scale.set(s, 1 - 0.015 * ct.ventricles, s);
    },
    ripple(x, z, strength = 1) { blood.ripple(x, z, strength); },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
