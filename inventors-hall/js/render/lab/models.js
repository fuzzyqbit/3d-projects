// The bench's link to the glassware models (art/glassware.js, built by the art helper): each piece
// of glass and apparatus comes from there, and this file reads what the bench needs out of each
// model (its inner profile, its mouth, its moving parts) so the bench's own liquids, heaps,
// bubbles, flames and sparks fit inside it exactly.
//
// The bench draws its own liquid inside the model's glass (with a meniscus, clouding, and refraction
// in the transmission pass), shaped from the model's own liquid: its profile is read back from the
// model's volumeAt(y), so the two agree to the millilitre.
import * as THREE from 'three';
import { glassware, vesselModel, pointIn } from '../../art/glassware.js';
import { ORDER, glassMaterial } from './glass.js';

export { vesselModel, pointIn };

/** Build a model, its glass drawn before the bench's liquids. */
export function model(id, opts = {}) {
  const m = glassware(id, opts);
  prepare(m);
  // The model's own liquids stay hidden: the bench draws its liquids itself.
  for (const L of Object.values(m.liquids ?? {})) if (L?.mesh) L.mesh.visible = false;
  return m;
}

/**
 * Mark a model's meshes as the model's own, its glass drawn before the bench's liquids. Again after
 * the model rebuilds itself in place (the pile's setPairs), for its new meshes; `pick` tags them too.
 */
export function prepare(m, pick = null) {
  m.object3D.traverse((o) => {
    o.userData.modelOwned = true;   // its geometry and shared materials are the model's to free (m.dispose())
    if (!o.isMesh) return;
    if (pick) o.userData.pick = pick;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((x) => x?.userData?.glass)) { o.renderOrder = ORDER.back; o.userData.noShadow = true; }
  });
  return m;
}

/**
 * The inner profile [[r, y], ...] of one of a model's liquids, read back from its volume: the
 * radius at each height is sqrt(dV/dy / pi). From the bottom's centre up to the brim.
 */
export function profileOf(L, steps = 48) {
  const y0 = L.levelAt(0), y1 = L.levelAt(L.capacity_mL);
  const out = [[0, y0]];
  const d = (y1 - y0) / steps;
  for (let i = 0; i <= steps; i++) {
    const y = y0 + i * d;
    const a = Math.max(y0, y - d * 0.5), b = Math.min(y1, y + d * 0.5);
    const dv = (L.volumeAt(b) - L.volumeAt(a)) * 1e-6;
    const r = b > a ? Math.sqrt(Math.max(0, dv / (Math.PI * (b - a)))) : out[out.length - 1][0];
    out.push([r, y]);
  }
  return out;
}

/** The same profile turned upside down about its top (a jar lifted out of the trough, mouth up). */
export function flipProfile(prof) {
  const top = prof[prof.length - 1][1];
  const body = prof.slice(1).map(([r, y]) => [r, top - y]).reverse();
  return [[0, body[0][1]], ...body];
}

/** Every mesh of a model, for picking. */
export function meshesOf(m) {
  const out = [];
  m.object3D.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}

export const V3 = (p) => new THREE.Vector3(p.x, p.y, p.z);

/**
 * Turn a model's glass from transmissive to the bench's blended glass. Three.js's transmission pass
 * sees only opaque things, so glass inside transmissive glass vanishes (a retort on the balance in
 * its glazed case, a Torricelli tube in the air pump's receiver). An enclosure's glass is therefore
 * drawn blended, after everything inside it.
 */
let blended = null;
export function blendGlass(m) {
  blended ??= glassMaterial({ side: THREE.DoubleSide, edge: 0.5, base: 0.04 });
  m.object3D.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material) ? o.material.some((x) => x?.userData?.glass) : o.material?.userData?.glass) {
      o.material = blended; o.renderOrder = ORDER.front;
    }
  });
  return m;
}
