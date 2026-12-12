// How each organ looks: the wall's shape (radius around the path at each t and angle), its colours, the pieces set
// on it (teeth, papillae, glands, the epiglottis...) and the drifting specks. World records stay plain data
// (core/worlds); this is the art direction for them. theta 0 is the ride frame's "up", growing toward its right.
import * as THREE from 'three';
import { createRng, curve, smooth, gauss, angDist, lathe, shade, instanceOnWall, createTissueMaterial } from './tissue.js';
import { createMotes } from './motes.js';
import { createAcidSurface, createBubbles } from './acid.js';
import { createStomachWallMaterial } from './stomach-wall.js';
import { bakeFloorDepth } from '../core/floor-depth.js';
import { buildDentition } from './dentition.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };

/** Scatter specks inside a tube: n spots of {pos, dir (the way the tube runs there)}, all within the lumen. */
function scatter(frames, n, radiusAt, rand, tRange = [0, 1]) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = tRange[0] + rand() * (tRange[1] - tRange[0]), f = frames.at(t), th = rand() * 6.283, k = Math.sqrt(rand()) * 0.92, r = radiusAt(t, th) * k;
    out.push({
      pos: [0, 1, 2].map((a) => f.pos[a] + (f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)) * r),
      dir: f.dir,
    });
  }
  return out;
}

const PAPILLA = [[0, 0], [0.18, 0], [0.16, 0.5], [0.4, 0.7], [0.36, 0.95], [0.15, 1.1], [0, 1.1]];
const GLAND = [[0, 0], [0.5, 0], [0.54, 0.08], [0.44, 0.24], [0.24, 0.34], [0, 0.37]];

/** A matrix whose axes are the ride frame's right, up and back, so local +y is "up" there and local -z is the way on. */
const frameBasis = (f) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.right), new THREE.Vector3(...f.up), new THREE.Vector3(...f.dir).negate());

// ───────────────────────── the mouth and food pipe ─────────────────────────
/** Where along the mouth (t) the soft palate's arch and the uvula hang. */
export const SOFT_PALATE = 0.335;
const mouthProfile = curve([[0, 1.1], [0.08, 1.25], [0.24, 1.2], [0.36, 1.0], [0.44, 0.72], [0.5, 0.9], [0.58, 0.66], [0.7, 0.62], [0.9, 0.56], [1, 0.5]]);

function mouthLook(world, frames, length) {
  const R = world.tubeRadius;
  const radius = (t, th) => {
    const s = t * length;
    let r = R * mouthProfile(t);
    const cavity = smooth(0, 0.05, t) * (1 - smooth(0.3, 0.42, t));
    const tongue = smooth(2.2, 6.5, s) * (1 - smooth(0.3, 0.42, t)); // starts behind the lower front teeth and rises toward the throat
    const down = gauss(angDist(th, Math.PI), 0.85), up = gauss(angDist(th, 0), 0.9);
    r *= 1 - 0.4 * tongue * down;                                   // the tongue
    r *= 1 + 0.05 * tongue * gauss(angDist(th, Math.PI), 0.12);     // its central groove
    r -= 0.14 * cavity * up * (0.5 + 0.5 * Math.sin(s * 5));         // ridges on the roof of the mouth (the hard palate)
    r *= 1 - 0.2 * gauss(t - SOFT_PALATE, 0.024) * (0.55 + 0.45 * Math.cos(th)) * (1 - 0.7 * gauss(angDist(th, Math.PI), 0.7)); // the soft palate's arch narrows the way to the throat
    r *= 1 - 0.16 * gauss(t - 0.425, 0.025) * (gauss(angDist(th, Math.PI / 2), 0.4) + gauss(angDist(th, -Math.PI / 2), 0.4)); // tonsils
    r *= 1 - smooth(0.52, 0.6, t) * 0.16 * (0.5 + 0.5 * Math.cos(5 * th + 0.4 * s)); // the food pipe's folds
    return r * (1 + 0.03 * Math.sin(3 * th + s * 0.3) + 0.02 * Math.sin(7 * th - s * 0.5));
  };
  const C = { cheek: col(0xc45a66), tongue: col(0xdc5a72), palate: col(0xb04c5e), throat: col(0x7c2438), pipe: col(0x93303f), crest: col(0xc8707a) };
  const colour = (t, th, out) => {
    const cavity = smooth(0, 0.05, t) * (1 - smooth(0.3, 0.42, t));
    mixInto(out, C.cheek, C.palate, gauss(angDist(th, 0), 0.9) * cavity);
    towards(out, C.tongue, gauss(angDist(th, Math.PI), 0.8) * smooth(1.8, 5, t * length) * (1 - smooth(0.3, 0.42, t)));
    const thr = smooth(0.34, 0.46, t), pipe = smooth(0.52, 0.62, t);
    towards(out, C.throat, thr * (1 - pipe));
    const crest = 0.5 + 0.5 * Math.cos(5 * th + 0.4 * t * length);
    const pc = mixInto([0, 0, 0], C.pipe, C.crest, crest * 0.6);
    out[0] += (pc[0] - out[0]) * pipe; out[1] += (pc[1] - out[1]) * pipe; out[2] += (pc[2] - out[2]) * pipe;
    return out;
  };

  return {
    radius, colour,
    meanRadius: (t) => R * mouthProfile(t),
    style: { fog: 0x3a0a16, fogDen: 0.05, rim: 0xff8d88, glow: 0xff9d78, veinCol: 0x6a1226, glowK: 0.9, wave: { amp: 0.55, width: 0.035, from: 0.56 }, breath: 0.025 },
    waveAt: (time) => 0.56 + ((time / 5.5) % 1) * 0.5,
    dress({ tube, add, tier, rand, tissue }) {
      const kq = { high: 1, low: 0.65, pi: 0.4 }[tier];
      // The ring of small teeth, with gums, just behind the lips; and the uvula at the back of the roof of the mouth.
      buildDentition({ tube, tier, tissue, add, rand });

      // Tiny mushroom-shaped bumps on the tongue (papillae).
      const papMat = createTissueMaterial({ ...tissue.base, veins: 0.1, bump: 0.3, gloss: 30, spec: 0.2, rimK: 0.3, rim: 0xff8a8a, lit: 0.8, breath: 0, wave: undefined });
      const pap = [];
      const nPap = Math.round(420 * kq);
      for (let i = 0; i < nPap; i++) {
        const t = 0.05 + rand() * 0.28, th = Math.PI + (rand() - 0.5) * 1.5, w = tube.wall(t, th);
        const k = 0.1 + rand() * 0.07;
        pap.push({ pos: w.pos, n: w.n, scale: k, spin: rand() * 6.28, colour: [0.78, 0.3 + rand() * 0.08, 0.4 + rand() * 0.06] });
      }
      add(instanceOnWall(lathe(PAPILLA, 7), papMat, pap), papMat);
    },
    /** The epiglottis (a leaf of cartilage) above the windpipe; it folds shut over the opening while the ship docks to watch. */
    extras({ tube, add, tissue }) {
      const tFlap = 0.495, tHole = 0.535, base = tube.wall(tFlap, Math.PI), f = base.frame;
      const flapMat = createTissueMaterial({ ...tissue.base, veins: 0.5, bump: 0.15, uvK: 0.4, gloss: 60, spec: 0.6, rimK: 0.8, rim: 0xff9a98, lit: 0.8, translucent: true, breath: 0, wave: undefined });
      const leaf = new THREE.SphereGeometry(1, 16, 12); leaf.scale(0.5, 0.85, 0.12); leaf.translate(0, 0.8, 0);
      shade(leaf, [0.85, 0.42, 0.46]);
      const holder = new THREE.Group(), flap = new THREE.Group();
      const leafMesh = new THREE.Mesh(leaf, flapMat); leafMesh.frustumCulled = false;
      flap.add(leafMesh); holder.add(flap);
      holder.position.set(base.pos[0], base.pos[1], base.pos[2]);
      holder.quaternion.setFromRotationMatrix(frameBasis(f));
      add(holder, flapMat);

      // The windpipe's opening: a dark mouth ringed with ribs of cartilage.
      const hole = tube.wall(tHole, Math.PI);
      const hg = new THREE.Group();
      hg.position.set(hole.pos[0], hole.pos[1], hole.pos[2]);
      hg.quaternion.setFromRotationMatrix(frameBasis(hole.frame));
      const ribMat = createTissueMaterial({ ...tissue.base, veins: 0.2, bump: 0.35, gloss: 70, spec: 0.9, rimK: 1.1, rim: 0xffe0d0, breath: 0, wave: undefined });
      const dark = createTissueMaterial({ ...tissue.base, veins: 0, bump: 0, gloss: 4, spec: 0, rimK: 0, glowK: 0, lit: 0.04, breath: 0, wave: undefined });
      for (let i = 0; i < 4; i++) {
        const torus = new THREE.TorusGeometry(0.85 - i * 0.1, 0.09, 8, 28); shade(torus, [0.95, 0.78, 0.74]);
        torus.rotateX(Math.PI / 2); torus.translate(0, 0.05 + i * 0.1, 0);
        const rib = new THREE.Mesh(torus, ribMat); rib.frustumCulled = false; hg.add(rib);
      }
      const disc = new THREE.CircleGeometry(0.72, 20); shade(disc, [0.08, 0.01, 0.02]); disc.rotateX(-Math.PI / 2); disc.translate(0, 0.08, 0);
      const d = new THREE.Mesh(disc, dark); d.frustumCulled = false; hg.add(d);
      add(hg, ribMat, dark);
      return { flap, closeAngle: -1.35 };
    },
    makeMotes({ frames, n, rand }) {
      return [createMotes({ spots: scatter(frames, n, radius, rand), size: 0.075, colour: 0xffd2bc, flow: 0.45, cycle: 5, fogDen: 0.05 })];
    },
  };
}

// ───────────────────────── the stomach ─────────────────────────
const stomachProfile = curve([[0, 0.17], [0.08, 0.5], [0.2, 1.0], [0.4, 1.45], [0.55, 1.5], [0.7, 1.2], [0.85, 0.75], [0.96, 0.4], [1, 0.3]]);

function stomachLook(world, frames, length, poolY) {
  const R = world.tubeRadius;
  let floorMap = null; // the pool's baked depth, made when the tube exists
  // Rugae: soft rolled ridges (a sine and a little of its second harmonic, so the crests are broad and the creases narrow, and
  // nothing is ever pointed). Their pattern drifts slowly along the bag and their height swells and fades, so no two are alike.
  const ridgeAt = (t, th) => {
    const s = t * length;
    const ph = 11 * th + 1.6 * Math.sin(0.13 * s) + 0.7 * Math.sin(3 * th + 0.17 * s);
    return 0.5 + 0.5 * (0.86 * Math.sin(ph) + 0.14 * Math.sin(2 * ph + 1.1)) * (0.8 + 0.2 * Math.sin(0.31 * s + 2 * th));
  };
  const radius = (t, th) => {
    const s = t * length;
    let r = R * stomachProfile(t);
    // Rugae: ridges that run the length of the bag and flatten out at both ends.
    const env = smooth(0.1, 0.3, t) * (1 - smooth(0.82, 0.96, t));
    r *= 1 - 0.15 * env * ridgeAt(t, th);
    r *= 1 + 0.035 * Math.sin(2 * th + s * 0.11) + 0.025 * Math.sin(5 * th - s * 0.21);
    // the pinched ends (cardia and pylorus) pucker like a purse
    r *= 1 + 0.05 * Math.cos(7 * th) * (gauss(t, 0.05) + gauss(t - 1, 0.05));
    return r;
  };
  const C = { top: col(0xe88a74), valley: col(0x8a2630), crest: col(0xf6ac96), end: col(0xa03a44) };
  const colour = (t, th, out) => {
    const ridge = ridgeAt(t, th);
    mixInto(out, C.valley, C.crest, ridge);
    const mid = smooth(0.1, 0.3, t) * (1 - smooth(0.82, 0.96, t));
    const tint = mixInto([0, 0, 0], C.end, C.top, mid), k = 0.6 + 0.8 * ridge;
    for (let a = 0; a < 3; a++) out[a] = out[a] * 0.55 + tint[a] * 0.45 * k;
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => R * stomachProfile(t),
    style: {
      fog: 0x3a0c10, fogDen: 0.032, rim: 0xffa08a, glow: 0xffb070, veinCol: 0x70142a, glowK: 1.0, gloss: 60,
      pool: { y: poolY, color: 0xa9b83c }, wave: { amp: 0.9, width: 0.07, from: 0.08 }, breath: 0.05,
    },
    waveAt: (time) => 0.08 + ((time / 14) % 1) * 1.0,
    // Soft folds need a finer tube to stay round at the silhouette (pi: still only a few thousand triangles).
    density: { high: { spacing: 0.5, sides: 112 }, low: { spacing: 0.65, sides: 88 }, pi: { spacing: 0.9, sides: 80 } },
    /** The lining: a mucus gel coat, gastric pits and slowly stirring folds in one shader, so no instanced bumps are needed. */
    wallMaterial: (style) => createStomachWallMaterial({ ...style, gel: 0.9, pits: 1, pitK: 12, bump: 0.32, veins: 0.18, fold: { amp: 0.09, lobes: 11 } }),
    dress() {},
    extras({ tube, add, box, tex, tier }) {
      // The pool takes the true floor of the stomach: its depth at every spot, and so its shoreline, are read off the wall.
      floorMap = bakeFloorDepth(tube.geometry.attributes.position.array, tube.geometry.index.array, poolY, { res: { high: 224, low: 176, pi: 160 }[tier] ?? 176, blur: tier === 'pi' ? 2 : 1 });
      const acid = createAcidSurface({ y: poolY, box, tex, depthMap: floorMap, fogDen: 0.032, ripples: { high: 6, low: 4, pi: 3 }[tier] ?? 4, fancy: tier !== 'pi' });
      add(acid.mesh);
      // The far end (the pylorus) is a hole to nowhere from inside: close it with a dim, deep-red glow, until the ship is close
      // enough to see what lies beyond (the next organ is drawn then).
      const end = frames.at(0.992), mouthR = radius(0.992, 0) * 1.3;
      const capMat = new THREE.ShaderMaterial({
        uniforms: { uHide: { value: 0 }, uCol: { value: new THREE.Color(0x4a1216) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uCol; uniform float uHide; varying vec2 vUv; void main() { if (uHide > 0.5) discard; float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uCol * mix(0.45, 1.0, smoothstep(0.0, 0.9, r)), 1.0);\n#include <colorspace_fragment>\n}',
        side: THREE.DoubleSide,
      });
      const cap = new THREE.Mesh(new THREE.CircleGeometry(mouthR, 24), capMat);
      cap.position.set(...end.pos);
      cap.quaternion.setFromRotationMatrix(frameBasis(end));
      cap.frustumCulled = false;
      cap.onBeforeRender = (renderer, scene, camera) => { capMat.uniforms.uHide.value = camera.position.distanceTo(cap.position) < 15 ? 1 : 0; };
      add(cap); // (its material is not a tissue one: the world's clock does not drive it)
      return { tick: acid.tick };
    },
    makeMotes({ frames, n, rand }) {
      const dust = createMotes({ spots: scatter(frames, n, radius, rand), size: 0.1, colour: 0xffc8a8, flow: 0.3, cycle: 7, fogDen: 0.032, seed: 9 });
      // Bubbles rising out of the depths of the pool, popping at the surface.
      const spots = [], nb = Math.round(n * 0.2), m = floorMap;
      for (let tries = 0; spots.length < nb && m && tries < nb * 40; tries++) {
        const x = m.x0 + rand() * m.w * m.cell, z = m.z0 + rand() * m.h * m.cell, d = m.at(x, z);
        if (d > 0.8) spots.push({ x, z, h: Math.min(d * 0.9, 3.5) * (0.4 + 0.6 * rand()) });
      }
      const bubbles = createBubbles({ spots, surfaceY: poolY, size: 0.13, fogDen: 0.032, seed: 12 });
      return [dust, bubbles];
    },
  };
}

/** The look for a world record (by id); anything unknown gets the stomach's, plain. */
export function lookFor(world, frames, length, extra = {}) {
  if (world.id === 'mouth') return mouthLook(world, frames, length);
  return stomachLook(world, frames, length, extra.poolY ?? -1e5);
}
export { col, createRng, scatter };
