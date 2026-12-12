// The little ship: a rounded white-and-teal submarine with a glass dome, two fins and a glowing engine, built from code and merged
// into one mesh (one draw call). Built with its nose along -z and about 14 units long; scale it to shrink it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shade } from './tissue.js';
import { createToyMaterial } from './toy.js';

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function put(geo, color, pos, scale = [1, 1, 1], rot = [0, 0, 0]) {
  shade(geo, rgb(color));
  geo.applyMatrix4(_m.compose(new THREE.Vector3(...pos), _q.setFromEuler(_e.set(...rot)), new THREE.Vector3(...scale)));
  return geo;
}

export function buildShip() {
  const parts = [];
  const hull = new THREE.CapsuleGeometry(3.4, 7.2, 6, 20); // along y; turned onto -z below
  parts.push(put(hull, 0xf2f6fa, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  parts.push(put(new THREE.TorusGeometry(3.45, 0.45, 8, 28), 0xe6504a, [0, 0, 1.6], [1, 1, 1], [0, 0, 0]));          // red stripe
  parts.push(put(new THREE.SphereGeometry(2.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x74d6e8, [0, 2.6, -1.4], [1, 1, 1.5], [0, 0, 0])); // glass dome
  parts.push(put(new THREE.SphereGeometry(0.9, 10, 8), 0x74d6e8, [-2.9, 0.4, -4.4], [1, 1, 0.5], [0, 0.5, 0])); // portholes
  parts.push(put(new THREE.SphereGeometry(0.9, 10, 8), 0x74d6e8, [2.9, 0.4, -4.4], [1, 1, 0.5], [0, -0.5, 0]));
  for (const sx of [-1, 1]) parts.push(put(new THREE.SphereGeometry(1, 12, 8), 0x2fa8b8, [sx * 4.6, -0.6, 3.2], [2.6, 0.32, 2.2], [0, sx * 0.4, sx * 0.1])); // fins
  parts.push(put(new THREE.SphereGeometry(1, 12, 8), 0x2fa8b8, [0, 3.9, 4.4], [0.3, 2.0, 1.8]));                      // tail fin
  parts.push(put(new THREE.SphereGeometry(1.7, 12, 10), 0xffb347, [0, 0, 7.4], [1, 1, 0.8]));                          // engine glow
  const mat = createToyMaterial({ rim: 0.55, rimCol: 0xcdf4ff, gloss: 60, glow: 0.04 });
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.frustumCulled = false;
  return { mesh, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}
