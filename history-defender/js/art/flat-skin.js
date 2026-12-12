// Flat skin: a figure's bones carry one skinned mesh a material in place of one mesh a bone and a
// material (Pi mode, render/pi.js: a Collector's 29 draw calls become 5, a guard's 39 become 14).
//
// The figures are rigs of Groups (bones), each carrying meshes of merged, shared geometry. Here
// every mesh that never shows or hides alone is baked, in the pose the rig stands in, into the
// space of one parent, given its bone's index as a rigid skin (weight 1), and merged with the others
// of its material into one SkinnedMesh bound to a Skeleton of the same Groups. Posing is not
// touched: it still moves the Groups, and the skeleton follows them. What the figure shows and hides
// by itself (a blaster, a hand's shapes, a lance) is not merged but skinned where it stands: one
// SkinnedMesh each, the same geometry, in the same parent, taking the old mesh's place (the map
// `replaced` says which is which). Every mesh of a figure is skinned, so a material shared by two
// of them never has to change its program between a skinned draw and a plain one (three.js
// recompiles-or-looks-up the program on every such change, every frame).
//
// The merged geometry is the same for every figure built the same way, so it is made once and kept
// in a cache the caller owns (and frees, with its own kit: dropCache).
import * as THREE from 'three';

const sigOf = (parts, slots) => parts.map((p) => `${p.bone}|${p.mesh.geometry.uuid}|${slots.get(p.mesh.material)}`).join(';');
/** What a geometry's attributes are (names, sizes and types): pieces merge only when these are the same. */
const names = (g) => Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return `${k}:${a.itemSize}:${a.array.constructor.name}:${a.normalized}`; }).join(',');

/**
 * flatSkin(root, bones, { into, own, cache, key, centre, radius })
 *   root   the figure's level (updated in place: its meshes are taken out, skinned ones put in)
 *   bones  the Groups that are bones, in a fixed order (the skin index is the place in this list)
 *   into   the Object3D the skinned meshes are added to (default root); hiding it hides them
 *   own    (mesh, boneIndex) => true for a mesh the figure shows or hides by itself (skinned in place, not merged)
 *   cache  a Map holding the merged geometry between figures; key says which figure this is
 *   centre, radius   a sphere (in `into`'s space) holding the figure in any pose, for culling
 * Returns { meshes, skeleton, flattened (the meshes taken out), replaced (Map: a mesh that is its own -> its SkinnedMesh), dispose() }.
 */
export function flatSkin(root, bones, { into = root, own = () => false, cache = null, key = '', centre = [0, 1, 0], radius = 1.8 } = {}) {
  root.updateMatrixWorld(true);
  const boneIndex = new Map(bones.map((b, i) => [b, i]));
  // The meshes to merge, each with the bone it rides.
  const parts = [], alone = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    let b = o.parent;
    while (b && !boneIndex.has(b)) b = b.parent;
    if (!b) return;
    const bone = boneIndex.get(b);
    (own(o, bone) ? alone : parts).push({ mesh: o, bone });
  });
  const slots = new Map();
  for (const p of parts) if (!slots.has(p.mesh.material)) slots.set(p.mesh.material, slots.size);
  const sig = sigOf(parts, slots);

  const P0 = into.matrixWorld.clone(), inv = P0.clone().invert();
  let cached = cache?.get(key);
  if (!cached || cached.sig !== sig) {
    if (cached) for (const g of cached.geos) g?.dispose();
    const geos = [];
    for (const [, slot] of slots) {
      const mine = parts.filter((p) => slots.get(p.mesh.material) === slot);
      const first = names(mine[0].mesh.geometry);
      // Pieces that do not share their attributes cannot be merged: that material's meshes stay.
      if (mine.some((p) => names(p.mesh.geometry) !== first || !p.mesh.geometry.index !== !mine[0].mesh.geometry.index)) { geos[slot] = null; continue; }
      const baked = mine.map((p) => {
        const g = p.mesh.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, p.mesh.matrixWorld));
        const n = g.attributes.position.count, skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { skinIndex[i * 4] = p.bone; skinWeight[i * 4] = 1; }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
        g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
        return g;
      });
      geos[slot] = mergeBaked(baked);
      for (const g of baked) g.dispose();
    }
    cached = { sig, geos };
    cache?.set(key, cached);
  }

  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()));
  const meshes = [], flattened = [], replaced = new Map();
  // What is its own: the same geometry (given its bone's skin once), where it stood.
  for (const { mesh, bone } of alone) {
    let g = mesh.geometry;
    if (g.userData.skinBone !== undefined && g.userData.skinBone !== bone) g = g.clone();
    if (g.userData.skinBone !== bone) {
      const n = g.attributes.position.count, skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { skinIndex[i * 4] = bone; skinWeight[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
      g.userData.skinBone = bone;
    }
    if (!g.boundingSphere) g.computeBoundingSphere();
    const sm = new THREE.SkinnedMesh(g, mesh.material);
    sm.name = mesh.name; sm.castShadow = mesh.castShadow; sm.receiveShadow = mesh.receiveShadow; sm.renderOrder = mesh.renderOrder; sm.visible = mesh.visible;
    sm.position.copy(mesh.position); sm.quaternion.copy(mesh.quaternion); sm.scale.copy(mesh.scale);
    sm.boundingSphere = g.boundingSphere.clone();
    mesh.parent.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(skeleton, sm.matrixWorld.clone());
    mesh.removeFromParent();
    replaced.set(mesh, sm); meshes.push(sm); flattened.push(mesh);
  }
  for (const [material, slot] of slots) {
    const geo = cached.geos[slot];
    if (!geo) continue;
    const mine = parts.filter((p) => p.mesh.material === material);
    const sm = new THREE.SkinnedMesh(geo, material);
    sm.name = `flat-${material.name || slot}`;
    sm.castShadow = mine[0].mesh.castShadow; sm.receiveShadow = mine[0].mesh.receiveShadow;
    sm.renderOrder = mine[0].mesh.renderOrder;
    sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(...centre), radius);
    into.add(sm);
    sm.bind(skeleton, P0);
    meshes.push(sm);
    for (const p of mine) { p.mesh.removeFromParent(); flattened.push(p.mesh); }
  }
  return {
    meshes, skeleton, flattened, replaced,
    dispose() { skeleton.dispose(); },
  };
}

function mergeBaked(gs) {
  // (BufferGeometryUtils.mergeGeometries, without its group handling: every piece here is one draw.)
  const indexed = !!gs[0].index;
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(gs[0].attributes)) {
    const a = gs[0].attributes[name], size = a.itemSize, Type = a.array.constructor;
    let count = 0;
    for (const g of gs) count += g.attributes[name].count;
    const arr = new Type(count * size);
    let o = 0;
    for (const g of gs) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size, a.normalized));
  }
  if (indexed) {
    let n = 0, vertex = 0;
    for (const g of gs) n += g.index.count;
    const idx = new (gs.reduce((s, g) => s + g.attributes.position.count, 0) > 65535 ? Uint32Array : Uint16Array)(n);
    let o = 0;
    for (const g of gs) { for (let i = 0; i < g.index.count; i++) idx[o++] = g.index.array[i] + vertex; vertex += g.attributes.position.count; }
    out.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return out;
}

/** Free the merged geometry a cache holds (with the kit it was made for). */
export function dropCache(cache) {
  for (const c of cache.values()) for (const g of c.geos) g?.dispose();
  cache.clear();
}
