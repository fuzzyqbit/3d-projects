// The world builder: the room dressers' builder (rooms/workshop-kit.js createDresser, one mesh per
// material, InstancedMeshes for repeats, a colour per piece) spread over a grid of chunks and three
// bands of distance, so a world 200 m across is drawn in a hundred-odd calls and only what is near
// carries its small detail:
//   lod 'far'  (the default): always drawn (terrain, buildings' masses, big trees): 128 m chunks;
//   lod 'mid':  drawn within LOD[quality].mid of the camera (houses' detail, shadufs, crops): 64 m chunks;
//   lod 'near': drawn within LOD[quality].near (clutter, tools, pots, the smallest things): 32 m chunks.
// (On low quality the chunks are half as big again: CHUNKS.)
// Each chunk is one mesh per material, so three.js culls the chunks out of view; update(camera)
// hides the bands beyond their distance. Everything is drawn in code; nothing is downloaded.
//
//   const wb = createWorldBuilder(mats, {quality});
//   wb.box('mud', w, h, d, x, y, z, {color, lod: 'mid'});     // every createDresser helper, plus opt.lod
//   wb.inst('foliage', geo, [{x, y, z, ry, s, color}], {lod: 'mid'});
//   const lod = wb.build('nile-world');  // {group, update(camera), meshes}
import * as THREE from 'three';
import { createDresser } from '../rooms/workshop-kit.js';
import { isPi, pi } from '../pi.js';

/** How far each band is drawn, by quality (metres from the camera to the chunk's edge). */
export const LOD = Object.freeze({
  high: Object.freeze({ near: 60, mid: 165 }),
  low: Object.freeze({ near: 34, mid: 100 }),
});
/** The chunks' sizes (metres) per band and quality: bigger on low, so fewer, larger draws. */
export const CHUNKS = Object.freeze({
  high: Object.freeze({ near: 32, mid: 64, far: 128 }),
  low: Object.freeze({ near: 48, mid: 96, far: 192 }),
});
export const CHUNK = CHUNKS.high;
const BANDS = ['near', 'mid', 'far'];

/** The chunk sizes in force: Pi mode's are wider (render/pi.js), so a view is fewer, larger draws. */
export function chunksFor(quality = 'high') {
  const c = CHUNKS[quality] ?? CHUNKS.high;
  if (!isPi()) return c;
  const k = pi().chunk;
  return { near: c.near * k, mid: c.mid * k, far: c.far * k };
}
/**
 * The distances each band is drawn to. Pi mode has fewer bands (PI.bands: two, a 'mid' piece drawn with
 * the 'near' ones to one distance between theirs; or one, everything always drawn), so a view's draws are
 * not three sets of chunks.
 */
export function lodFor(quality = 'high') {
  const l = LOD[quality] ?? LOD.high;
  if (!isPi()) return l;
  const d = (l.near + l.mid) / 2 * pi().near;
  return { near: d, mid: d };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const place = (at) => _m.compose(_p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, at.order ?? 'XYZ')), _s.set(at.sx ?? at.s ?? 1, at.sy ?? at.s ?? 1, at.sz ?? at.s ?? 1));

/** createWorldBuilder(mats, {quality}) -> the dresser's API (add, box, block, post, cyl, beam, rod, inst, tile) + build(name). */
export function createWorldBuilder(mats, { quality = 'high' } = {}) {
  const bins = new Map(), chunk = chunksFor(quality);
  // The grid is laid with a cell's middle on the origin in Pi mode (the worlds are centred there: a wide cell then holds a whole world, not four corners of it).
  const shift = isPi() ? 0.5 : 0;
  const bin = (band, x, z) => {
    const c = chunk[band], i = Math.floor(x / c + shift), j = Math.floor(z / c + shift), k = `${band}:${i}:${j}`;
    if (!bins.has(k)) bins.set(k, { band, d: createDresser(mats) });
    return bins.get(k).d;
  };
  const band = (opt) => {
    const b = opt?.lod ?? 'far';
    if (!BANDS.includes(b)) throw new Error(`no lod band ${b}`);
    if (!isPi()) return b;
    return pi().bands <= 1 ? 'far' : b === 'mid' ? 'near' : b;
  };
  // The front: a dresser whose own add is routed to the chunk the piece stands in. Its helpers
  // (box, post, rod, ...) build their geometry and call add, so they route too.
  const front = createDresser(mats);
  const box3 = new THREE.Box3(), mid = new THREE.Vector3();
  front.add = (key, geo, at = {}, opt = {}) => {
    if (!mats[key]) throw new Error(`no material ${key}`);
    geo.applyMatrix4(place(at));
    geo.computeBoundingBox();
    box3.copy(geo.boundingBox).getCenter(mid);
    return bin(band(opt), mid.x, mid.z).add(key, geo, {}, opt);
  };
  front.inst = (key, geo, list, opt = {}) => {
    if (!list.length) { geo.dispose(); return null; }
    const b = band(opt), groups = new Map();
    for (const at of list) {
      const c = chunk[b], k = `${Math.floor((at.x ?? 0) / c + shift)}:${Math.floor((at.z ?? 0) / c + shift)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(at);
    }
    for (const g of groups.values()) bin(b, g[0].x ?? 0, g[0].z ?? 0).inst(key, groups.size > 1 ? geo.clone() : geo, g, opt);
    if (groups.size > 1) geo.dispose();
    return true;
  };
  front.chunk = chunk;
  front.build = (name = 'world') => {
    const group = new THREE.Group();
    group.name = name;
    const lods = lodFor(quality);
    for (const [k, { band: b, d }] of bins) {
      const g = d.build(`${name}:${k}`);
      for (const mesh of [...g.children]) {
        mesh.userData.lod = b === 'far' ? Infinity : lods[b];
        mesh.userData.band = b;
        group.add(mesh);
      }
    }
    bins.clear();
    return lodGroup(group);
  };
  return front;
}

/**
 * A group whose meshes carry userData.lod (metres): update(camera) shows each only while the
 * camera is within that distance of its bounds. Returns {group, update(camera), meshes}.
 */
export function lodGroup(group) {
  const meshes = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
    const s = (o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
    o.userData.sphere = s;
    meshes.push(o);
  });
  return {
    group, meshes,
    update(camera) {
      const p = camera.position;
      for (const o of meshes) {
        const lod = o.userData.lod;
        if (lod === undefined || lod === Infinity) continue;
        const s = o.userData.sphere;
        o.visible = s.center.distanceTo(p) - s.radius < lod;
      }
    },
  };
}

const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sph = new THREE.Sphere();
/**
 * What a camera would draw of a scene graph: {calls, triangles}, counting only visible meshes in
 * its view (three.js's own frustum test on bounding spheres). For the budget tests and ?stats.
 */
export function drawStats(root, camera) {
  camera.updateMatrixWorld(true);
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_pv);
  root.updateMatrixWorld(true);
  let calls = 0, triangles = 0;
  const walk = (o) => {
    if (!o.visible) return;
    if (o.isMesh) {
      let inView = true;
      if (o.frustumCulled) {
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); _sph.copy(o.boundingSphere); }
        else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sph.copy(o.geometry.boundingSphere); }
        _sph.applyMatrix4(o.matrixWorld);
        inView = _frustum.intersectsSphere(_sph);
      }
      if (inView) {
        const n = Array.isArray(o.material) ? o.material.length : 1;
        calls += n;
        const g = o.geometry, per = (g.index ? g.index.count : g.attributes.position.count) / 3;
        triangles += per * (o.isInstancedMesh ? o.count : 1);
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return { calls, triangles };
}

/** Every triangle the group holds (instances counted), drawn or not. */
export function builtTriangles(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) { const g = o.geometry; n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); } });
  return n;
}
