// The Defenders arena: a widened bowl of stomach, separate from the Journey's ride tube but dressed like it (same tissue
// shader, same glands, mucus and drifting specks). The floor is the pool of acid, a real basin: deep in the middle, rising to a
// shoreline at SHORE_R where the wall climbs out of the liquid, folded into rugae (wobbly ridges) and glossy with mucus.
//
//   buildArena(quality) -> {group, update(time, dt), ripple(x, z, strength), dispose()}
//
// The group sits far above the ride (ARENA_Y), so nothing overlaps; its surface of acid is at local y = 0, the arena's floor.
// Draw calls: the bowl (its gel coat and gastric pits are in its shader), the acid, the specks: three in all.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, tickTissue, smooth } from './tissue.js';
import { createStomachWallMaterial } from './stomach-wall.js';
import { createMotes } from './motes.js';
import { createAcidSurface } from './acid.js';

export const ARENA_Y = 1200;
export const SHORE_R = 16;     // where the acid meets the wall: the pool's edge (the fight is inside 14)
export const POOL_DEPTH = 2.2; // deepest point of the basin, in the middle
export const CAMERA_LIMIT = 17.4; // the camera stays inside this distance from the middle (the wall rises beyond it)
const FOG = 0x3a0c10, FOG_DEN = 0.024;

// The wall's profile as [radius, height]: from just under the waterline, out along the shore, up the wall and over the dome.
const PROFILE = [[14.5, -0.5], [16, 0], [17.0, 0.7], [18.2, 2.2], [19.6, 4.4], [21.2, 7.4], [22.8, 10.6], [23.5, 13.6], [22.4, 17.8], [19, 21.8], [13, 24.6], [6.5, 26.2], [0, 26.8]];

const spline = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
const _p = new THREE.Vector2();

/** The rugae: soft rolled ridges running up the wall, 0 in a valley to 1 on a crest (a sine and a little of its second harmonic: broad crests, narrow creases, nothing pointed). */
const ridgeAt = (th, y) => {
  const ph = 13 * th + 1.8 * Math.sin(0.4 * y + 2 * th) + 0.12 * y;
  return 0.5 + 0.5 * (0.86 * Math.sin(ph) + 0.14 * Math.sin(2 * ph + 1.1));
};

/** A point on the bowl's wall: u along the profile (0 at the waterline end, 1 at the top of the dome), th round it. */
export function wallAt(u, th) {
  spline.getPointAt(Math.min(1, Math.max(0, u)), _p);
  let r = _p.x, y = _p.y;
  const ridge = ridgeAt(th, y);
  const fold = 2.5 * smooth(0.2, 2.6, y) * (1 - smooth(13, 20, y)); // folds stand out from the shore up to the high wall
  r -= fold * ridge;                                                // ridges push inward
  y += 0.45 * ridge * smooth(-0.1, 0.5, y) * (1 - smooth(0.8, 3.5, y)); // and the shore buckles into little hills
  r *= 1 + 0.025 * Math.sin(3 * th + y * 0.2);
  return { x: Math.sin(th) * r, y, z: Math.cos(th) * r, r, ridge };
}

function bowlGeometry(segs, rows) {
  const per = rows + 1, n = (segs + 1) * per;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), fold = new Float32Array(n);
  const shore = new THREE.Color(0xeb9482), wall = new THREE.Color(0x96303c), dome = new THREE.Color(0x5a1626), crest = new THREE.Color(0xf6b09c), tmp = new THREE.Color();
  const tileU = 36;
  let arc = 0, lastP = null;
  const arcs = [];
  for (let j = 0; j <= rows; j++) {
    spline.getPointAt(j / rows, _p);
    if (lastP) arc += Math.hypot(_p.x - lastP[0], _p.y - lastP[1]);
    lastP = [_p.x, _p.y]; arcs.push(arc);
  }
  for (let i = 0; i <= segs; i++) {
    const th = (i % segs) / segs * Math.PI * 2;
    for (let j = 0; j <= rows; j++) {
      const w = wallAt(j / rows, th), k = i * per + j;
      pos[k * 3] = w.x; pos[k * 3 + 1] = w.y; pos[k * 3 + 2] = w.z;
      tmp.copy(shore).lerp(wall, smooth(0.5, 5, w.y)).lerp(dome, smooth(14, 26, w.y)).lerp(crest, w.ridge * 0.42 * (1 - smooth(14, 22, w.y)));
      tmp.multiplyScalar(0.55 + 0.6 * w.ridge); // valleys between folds are darker
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
      uv[k * 2] = (i / segs) * tileU; uv[k * 2 + 1] = arcs[j] * 0.3;
      fold[k] = 1 - w.ridge * (1 - smooth(14, 22, w.y)); // 1 in a crease (the shader's pits, gel and shading read it)
    }
  }
  const idx = [];
  for (let i = 0; i < segs; i++) for (let j = 0; j < rows; j++) {
    const a = i * per + j, b = a + 1, c = a + per, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aValley', new THREE.BufferAttribute(fold, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nm = geo.attributes.normal.array; // one normal across the seam
  for (let j = 0; j <= rows; j++) {
    const a = j * 3, b = (segs * per + j) * 3;
    const x = nm[a] + nm[b], y = nm[a + 1] + nm[b + 1], z = nm[a + 2] + nm[b + 2], l = Math.hypot(x, y, z) || 1;
    nm[a] = nm[b] = x / l; nm[a + 1] = nm[b + 1] = y / l; nm[a + 2] = nm[b + 2] = z / l;
  }
  const probe = Math.floor(segs / 3) * per + Math.floor(rows * 0.6); // a wall vertex: its normal must point in, toward the axis
  const toAxis = [-pos[probe * 3], 8 - pos[probe * 3 + 1], -pos[probe * 3 + 2]];
  if (nm[probe * 3] * toAxis[0] + nm[probe * 3 + 1] * toAxis[1] + nm[probe * 3 + 2] * toAxis[2] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.setIndex(idx);
  }
  geo.computeBoundingSphere();
  return geo;
}

export function buildArena(quality = 'low') {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(4242);
  const group = new THREE.Group();
  group.name = 'defenders-arena';
  group.position.set(0, ARENA_Y, 0);
  const tex = makeTissueTexture(tier === 'high' ? 512 : 256, 4242);
  const materials = [];

  const style = { tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, rim: 0xffa08a, glow: 0xffb070, veinCol: 0x70142a, veins: 0.2, glowK: 1.1, gloss: 60, bump: 0.32, breath: 0.03, patchK: [2 / 36, 0.16], tile: 36, valleyAttr: true, gel: 0.9, pits: 0.6, pitK: 6, pitFar: 36, sheen: 0.3, crease: 0.12, fold: { amp: 0.08, lobes: 13 }, pool: { y: ARENA_Y, color: 0xa9b83c } };
  const wallMat = createStomachWallMaterial(style);
  const bowl = new THREE.Mesh(bowlGeometry({ high: 128, low: 96, pi: 80 }[tier], { high: 48, low: 38, pi: 28 }[tier]), wallMat);
  bowl.frustumCulled = false;
  group.add(bowl); materials.push(wallMat);

  // The acid: the floor of the arena, a real basin.
  const acid = createAcidSurface({
    y: 0, box: { min: [-SHORE_R, 0, -SHORE_R], max: [SHORE_R, 0, SHORE_R] }, margin: 1.5, tex, fog: FOG, fogDen: FOG_DEN,
    depth: POOL_DEPTH, basin: { x: 0, z: 0, radius: SHORE_R }, ripples: { high: 8, low: 6, pi: 4 }[tier], opaque: true, fancy: tier !== 'pi',
  });
  group.add(acid.mesh); // the group sits at x = z = 0, so the shader's world x and z are the arena's own

  // Specks drifting in the air (the acid's bubbles are in its own shader).
  const dust = [], nd = Math.round(Q.motes * 0.55);
  for (let i = 0; i < nd; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 19; dust.push({ pos: [Math.sin(a) * r, 0.3 + rand() * 12, Math.cos(a) * r], dir: [0, 1, 0] }); }
  const motes = createMotes({ spots: dust, size: 0.1, colour: 0xffc8a8, flow: 0.3, cycle: 7, fogDen: FOG_DEN, seed: 9 });
  group.add(motes.points);

  return {
    group,
    /** The look of the world around the fight is on the same clock as the ride's tissue. */
    update(time) {
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4);
      tickTissue(materials, time, undefined, pulse);
      acid.tick(time, pulse);
      motes.update(time);
    },
    /** A splash ring on the acid at arena coordinates (x, z). */
    ripple(x, z, strength = 1) { acid.ripple(x, z, strength); },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
