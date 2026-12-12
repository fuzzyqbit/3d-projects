// Imported first by the entry, so it runs before any material is made: in Pi mode every material is drawn in one
// pass. three.js draws a transparent two-sided material twice (back faces, then front), each with a program lookup and
// its uniforms; the membranes, glows and particles here are additive or faint, so the one pass looks the same.
import * as THREE from 'three';
import { isPi } from './pi.js';

/** Make `Material.forceSinglePass` always true (the constructor's own assignment is ignored). */
export function forceSinglePass(Material) {
  Object.defineProperty(Material.prototype, 'forceSinglePass', { get: () => true, set: () => {}, configurable: true });
}

if (isPi()) forceSinglePass(THREE.Material);
