// The ground of a world as meshes: the walkable land on a fine grid (the same heights the walker
// stands on, from core/terrain.js), cut into tiles along the world builder's chunks, and a coarse
// apron out to the horizon under the distant scenery. Smooth normals from the heights themselves.
import * as THREE from 'three';


/**
 * A grid of the ground over {x0, x1, z0, z1}, `cell` metres apart: an indexed BufferGeometry in
 * world coordinates with smooth normals and UVs in metres / tile. drop lowers it (an apron's edge
 * tucked under the fine ground).
 */
export function groundGeometry(ground, { x0, x1, z0, z1 }, cell = 1, { tile = 3, drop = 0, skip = null } = {}) {
  const nx = Math.max(1, Math.round((x1 - x0) / cell)), nz = Math.max(1, Math.round((z1 - z0) / cell));
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, e = Math.min(dx, dz) * 0.5;
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((nx + 1) * (nz + 1) * 2);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, x = x0 + i * dx, z = z0 + j * dz, y = ground.heightAt(x, z) - drop;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    const gx = (ground.heightAt(x + e, z) - ground.heightAt(x - e, z)) / (2 * e), gz = (ground.heightAt(x, z + e) - ground.heightAt(x, z - e)) / (2 * e);
    const l = Math.hypot(gx, 1, gz);
    nor[k * 3] = -gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -gz / l;
    uv[k * 2] = x / tile; uv[k * 2 + 1] = -z / tile;
  }
  const idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (skip && skip(x0 + (i + 0.5) * dx, z0 + (j + 0.5) * dz)) continue;
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * The whole ground into a world builder `wb` under material `key`: the fine grid over `area`
 * (tiles along the far band's chunks) and, if `apron` is given (metres), a coarse ring out to that
 * distance, its inner edge tucked under the fine grid. paint(x, y, z) -> colour factor, as the dresser's.
 */
export function addGround(wb, ground, area, { key = 'earth', cell = 1, apron = 0, apronCell = 10, paint = null, color = 0xffffff, tile = 3 } = {}) {
  const C = wb.chunk?.far ?? 128;
  for (let x = Math.floor(area.x0 / C) * C; x < area.x1; x += C) for (let z = Math.floor(area.z0 / C) * C; z < area.z1; z += C) {
    const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + C), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + C) };
    if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
    wb.add(key, groundGeometry(ground, t, cell, { tile }), {}, { paint, color });
  }
  if (apron > 0) {
    const inner = { x0: area.x0 + apronCell, x1: area.x1 - apronCell, z0: area.z0 + apronCell, z1: area.z1 - apronCell };
    const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2;
    const out = { x0: cx - apron, x1: cx + apron, z0: cz - apron, z1: cz + apron };
    const g = groundGeometry(ground, out, apronCell, { tile: tile * 4, drop: 0.06, skip: (x, z) => x > inner.x0 && x < inner.x1 && z > inner.z0 && z < inner.z1 });
    wb.add(key, g, {}, { paint, color });
  }
}
