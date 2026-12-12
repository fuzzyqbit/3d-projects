// Glass and the bench's shared materials. Period glass is thin, faintly green and full of
// reflections, and it reads by its edges: where you look through it straight on it almost
// vanishes; where you look along it (the rim, the sides of a jar) it thickens and catches the
// light. That is drawn cheaply, without a refraction pass: a transparent physical material whose
// opacity rises with a Fresnel term at grazing angles, with its reflections kept at full strength
// (premultiplied alpha), drawn as a back shell and a front shell so a liquid can sit between.
//
// Draw order (renderOrder): back glass 1, liquids 2, bubbles and gas 2.5, front glass 3, flames,
// smoke and sparks 4. Shared materials are cached, so the whole bench is a handful of programs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isPi, pi } from '../pi.js';
import { surfaceMaterial, TILE_M } from '../surfaces.js';
import { uvBox, uvCylinder } from '../kit.js';

export const ORDER = { back: 1, liquid: 2, inside: 2.5, front: 3, air: 4 };

const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

/**
 * A glass material: side BackSide or FrontSide. tint: the glass's colour; dew: a uniform (0..1)
 * that fogs the glass with condensed water (after a pop or a spark), shared by both shells.
 */
export function glassMaterial({ side = THREE.FrontSide, tint = 0xe4efe6, edge = 0.55, base = 0.06, dew = null, rough = 0.04 } = {}) {
  edge *= 0.5;
  const uniforms = { uEdge: { value: edge }, uDew: dew ?? { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial({
    color: tint, roughness: rough, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.35,
    transparent: true, opacity: base, depthWrite: false, side, premultipliedAlpha: true,
  });
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uEdge, uDew;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, uDew);')
      .replace('#include <opaque_fragment>', `
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        float fres = pow(1.0 - saturate(facing), 3.0);
        float a = clamp(diffuseColor.a + fres * uEdge + uDew * 0.22, 0.0, 1.0);
        vec3 dewCol = vec3(0.7, 0.74, 0.76) * (totalDiffuse * 0.6 + 0.03);
        gl_FragColor = vec4(mix(totalDiffuse * a * 0.16, dewCol * a, uDew) + totalSpecular * (1.0 - uDew * 0.5) + totalEmissiveRadiance, a);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => `lab-glass-${side}`;
  return m;
}

/** Back and front shells of one vessel's glass, sharing a dew uniform. */
export function glassPair(opts = {}) {
  const dew = { value: 0 };
  return { back: glassMaterial({ ...opts, side: THREE.BackSide, dew }), front: glassMaterial({ ...opts, side: THREE.FrontSide, dew }), dew };
}

/**
 * A lathe shell from an inner profile [[r, y], ...] (centre of the bottom first, the lip last) and
 * a wall thickness: up the outside, round the lip, down the inside. mouthDown turns it over (a
 * jar upturned in the trough).
 */
export function shellGeometry(inner, t = 0.0022, seg = 48, { open = true } = {}) {
  const outer = inner.map(([r, y], i) => {
    if (i === 0) return [0, y - t];
    return [r + t, i === 1 ? y - t : y];
  });
  const pts = [];
  for (const [r, y] of outer) pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  const [lr, ly] = inner.at(-1);
  if (open) {
    // A rounded, fire-polished lip.
    for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; pts.push(new THREE.Vector2(lr + t / 2 + Math.cos(a) * t * 0.7, ly + Math.sin(a) * t * 0.9)); }
    for (let i = inner.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(Math.max(inner[i][0], 0.0001), inner[i][1]));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return g;
}

/** Two meshes (back and front shells) for a glass geometry, in a group. */
export function glassMeshes(geo, pair = glassPair()) {
  const group = new THREE.Group();
  const back = new THREE.Mesh(geo, pair.back), front = new THREE.Mesh(geo, pair.front);
  back.renderOrder = ORDER.back; front.renderOrder = ORDER.front;
  for (const m of [back, front]) { m.userData.noShadow = true; group.add(m); }
  group.userData.glass = pair;
  return group;
}

/** The radius of a profile at a height (linear between points); 0 outside it. */
export function radiusAt(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && y1 !== y0) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 0;
}

/** A table of [y, volume below y in mL] for a profile, to turn millilitres into a level. */
export function volumeTable(profile, steps = 96) {
  const y0 = profile[0][1], y1 = profile.at(-1)[1];
  const out = [[y0, 0]];
  let v = 0;
  for (let i = 1; i <= steps; i++) {
    const ya = y0 + (y1 - y0) * (i - 1) / steps, yb = y0 + (y1 - y0) * i / steps;
    const r = radiusAt(profile, (ya + yb) / 2);
    v += Math.PI * r * r * (yb - ya) * 1e6;
    out.push([yb, v]);
  }
  return out;
}
/** The height (m) at which `ml` millilitres stand in a profile's table. */
export function levelOf(table, ml) {
  if (ml <= 0) return table[0][0];
  for (let i = 1; i < table.length; i++) {
    if (table[i][1] >= ml) {
      const [ya, va] = table[i - 1], [yb, vb] = table[i];
      return ya + (yb - ya) * (ml - va) / Math.max(1e-9, vb - va);
    }
  }
  return table.at(-1)[0];
}

// ── Other materials of the bench, shared.
export const brass = () => once('brass', () => new THREE.MeshStandardMaterial({ color: 0xb48a4a, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 }));
export const brassDark = () => once('brassDark', () => new THREE.MeshStandardMaterial({ color: 0x7a5a30, metalness: 1, roughness: 0.48 }));
export const iron = () => once('iron', () => new THREE.MeshStandardMaterial({ color: 0x3a3836, metalness: 0.85, roughness: 0.62 }));
export const copper = () => once('copper', () => new THREE.MeshStandardMaterial({ color: 0xb8704a, metalness: 1, roughness: 0.34 }));
export const zincMetal = () => once('zincMetal', () => new THREE.MeshStandardMaterial({ color: 0x9aa2a6, metalness: 1, roughness: 0.42 }));
export const cork = () => once('cork', () => new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 }));
export const clay = () => once('clay', () => new THREE.MeshStandardMaterial({ color: 0x8e5a3c, roughness: 0.92 }));
export const stoneware = () => once('stoneware', () => new THREE.MeshStandardMaterial({ color: 0x9a8a6e, roughness: 0.6 }));
export const cloth = () => once('cloth', () => new THREE.MeshStandardMaterial({ color: 0x5a4a36, roughness: 1 }));
export const paper = () => once('paper', () => new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9, side: THREE.DoubleSide }));
export const blackLac = () => once('blackLac', () => new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 0.4, metalness: 0.1 }));
export const mercuryMat = () => once('mercury', () => new THREE.MeshStandardMaterial({ color: 0xe2e6ec, metalness: 1, roughness: 0.1, envMapIntensity: 2.6 }));
export const wood = () => once('wood', () => surfaceMaterial('timber', { color: 0xb08868 }, 'timber-labbench'));
export const woodDark = () => once('woodDark', () => surfaceMaterial('timber', { color: 0x6a4a30 }, 'timber-labdark'));
export const plank = () => once('plank', () => surfaceMaterial('planks', { color: 0xc8a888 }, 'planks-labbench'));
export const stoneSlab = () => once('stoneSlab', () => surfaceMaterial('stone', { color: 0x6a6660 }, 'stone-labslab'));
export const brick = () => once('brick', () => surfaceMaterial('brick', {}, 'brick-lab'));

/**
 * Static meshes made of woodBox and woodCyl (a bench's top and legs, a rack), as they are, or, in Pi
 * mode (render/pi.js), merged into one mesh a material: ten draws of timber become one. Give each
 * mesh its final place before this; they are not moved afterwards. Returns the meshes to add.
 */
export function packStatic(meshes) {
  if (!(isPi() && pi().merge)) return meshes;
  const by = new Map();
  for (const m of meshes) {
    m.updateMatrix();
    const g = m.geometry.clone().applyMatrix4(m.matrix);
    if (!by.has(m.material)) by.set(m.material, []);
    by.get(m.material).push(g);
    m.geometry.dispose();
  }
  return [...by].map(([material, gs]) => {
    const geometry = mergeGeometries(gs, false);
    for (const g of gs) g.dispose();
    return new THREE.Mesh(geometry, material);
  });
}

/** A box of a surface material with UVs in metres, bottom centre at (x, y, z). */
export function woodBox(mat, w, h, d, x = 0, y = 0, z = 0, key = 'timber') {
  const m = new THREE.Mesh(uvBox(w, h, d, TILE_M[key] ?? 2, true), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
export function woodCyl(mat, r, h, x = 0, y = 0, z = 0, seg = 16, key = 'timber') {
  const m = new THREE.Mesh(uvCylinder(r, r, h, seg, TILE_M[key] ?? 2), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}

/** Dispose every geometry under a root, and the non-shared materials (those not in the cache). */
export function disposeTree(root) {
  const shared = new Set(cache.values());
  root.traverse((o) => {
    if (o.userData.modelOwned) return;   // a glassware model frees its own
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) if (!shared.has(m) && !m.userData?.shared) { m.map?.dispose?.(); m.dispose(); }
  });
}
