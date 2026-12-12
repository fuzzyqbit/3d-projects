// Geometry helpers for building rooms out of painted surfaces: boxes, cylinders and arches with UVs
// in metres (divided by each surface's tile size), gathered per material and merged into one mesh
// a material, so a whole room is a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILE_M, surfaceMaterial } from './surfaces.js';

/**
 * Scale a geometry's UVs so one unit is `tile` metres, per face of a box (w x h x d). With
 * `along`, each face's u runs along its longer side, so wood grain (painted along u) follows a
 * post up and a rail along, as sawn timber's does, instead of crossing a leg like rungs.
 */
export function uvBox(w, h, d, tile = 1, along = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // BoxGeometry faces, four vertices each: +x, -x, +y, -y, +z, -z.
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k, [a, b] = dims[f], u = uv.getX(i), v = uv.getY(i);
    if (along && b > a) uv.setXY(i, (v * b) / tile, (u * a) / tile);
    else uv.setXY(i, (u * a) / tile, (v * b) / tile);
  }
  return g;
}
/** Surfaces with a grain, whose boxes turn their UVs to run along each face's length. */
export const GRAINED = new Set(['timber']);
/** A cylinder with UVs in metres round and along it. */
export function uvCylinder(rTop, rBottom, h, seg = 16, tile = 1, open = false) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open);
  const uv = g.attributes.uv, circ = Math.PI * 2 * Math.max(rTop, rBottom);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / tile, (uv.getY(i) * h) / tile);
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/**
 * Gathers pieces per material key and merges them. key is a surface name (planks, brick, ...) or
 * any key given its own material through `materials`. at: {x, y, z, rx, ry, rz, sx, sy, sz}.
 */
export function createBuilder(materials = {}) {
  const parts = new Map();
  const mats = { ...materials };
  return {
    add(key, geo, at = {}) {
      _m.compose(_p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)), _s.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1));
      geo.applyMatrix4(_m);
      if (geo.index) { const f = geo.toNonIndexed(); geo.dispose(); geo = f; }
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(geo);
      return geo;
    },
    /** A box w x h x d whose bottom centre sits at (x, y, z), turned ry about y. */
    box(key, w, h, d, x, y, z, ry = 0, extra = {}) {
      return this.add(key, uvBox(w, h, d, TILE_M[key] ?? 1, GRAINED.has(key)), { x, y: y + h / 2, z, ry, ...extra });
    },
    /** Merge into a Group: one mesh per material. */
    build(name = 'built') {
      const group = new THREE.Group();
      group.name = name;
      for (const [key, list] of parts) {
        const geo = mergeGeometries(list, false);
        for (const g of list) g.dispose();
        geo.computeBoundingSphere();
        const mat = mats[key] ?? (mats[key] = surfaceMaterial(key));
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = key;
        group.add(mesh);
      }
      parts.clear();
      return group;
    },
    materials: mats,
  };
}
