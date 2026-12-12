// How deep a pool of liquid is at every spot of a hollow: the pool's surface is the plane y = poolY, and the floor of the
// hollow is the part of its wall that faces up. The wall's triangles are rasterised looking straight down into a grid,
// keeping the lowest floor at each cell; depth = poolY - floor, or 0 where the wall is above the surface (the shore is
// exactly where this reaches 0). Pure arithmetic, so it can be tested without a graphics card.
//
//   bakeFloorDepth(positions, index, poolY, {res, pad, blur}) -> {data (Float32Array w*h), w, h, x0, z0, cell, max, at(x, z)}
//   `index` winds the triangles so that the face seen from inside the hollow is the front (as buildTube makes them).

export function bakeFloorDepth(positions, index, poolY, { res = 192, pad = 1.2, blur = 1, minUp = 0.02 } = {}) {
  const tris = [];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const ay = positions[a + 1], by = positions[b + 1], cy = positions[c + 1];
    if (Math.min(ay, by, cy) >= poolY) continue; // wholly above the surface: no part of the floor
    // the face's normal from its winding (front = inside the hollow); only upward-facing faces are floor
    const ux = positions[b] - positions[a], uy = by - ay, uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = cy - ay, vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    if (ny / len < minUp) continue;
    tris.push(a, b, c);
    for (const k of [a, b, c]) { x0 = Math.min(x0, positions[k]); x1 = Math.max(x1, positions[k]); z0 = Math.min(z0, positions[k + 2]); z1 = Math.max(z1, positions[k + 2]); }
  }
  if (!tris.length) return { data: new Float32Array(1), w: 1, h: 1, x0: 0, z0: 0, cell: 1, max: 0, at: () => 0 };
  x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
  const cell = Math.max(x1 - x0, z1 - z0) / res;
  const w = Math.ceil((x1 - x0) / cell), h = Math.ceil((z1 - z0) / cell);
  const floor = new Float32Array(w * h).fill(Infinity);
  for (let t = 0; t < tris.length; t += 3) {
    const A = tris[t], B = tris[t + 1], C = tris[t + 2];
    const ax = (positions[A] - x0) / cell, az = (positions[A + 2] - z0) / cell, ay = positions[A + 1];
    const bx = (positions[B] - x0) / cell, bz = (positions[B + 2] - z0) / cell, by = positions[B + 1];
    const cx = (positions[C] - x0) / cell, cz = (positions[C + 2] - z0) / cell, cy = positions[C + 1];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx) - 0.5));
    const j0 = Math.max(0, Math.floor(Math.min(az, bz, cz) - 0.5)), j1 = Math.min(h - 1, Math.ceil(Math.max(az, bz, cz) - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i + 0.5, pz = j + 0.5;
      const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den, l3 = 1 - l1 - l2;
      const e = -0.02; // a hair of overlap so no crack opens between neighbours
      if (l1 < e || l2 < e || l3 < e) continue;
      const y = l1 * ay + l2 * by + l3 * cy;
      if (y < floor[j * w + i]) floor[j * w + i] = y;
    }
  }
  let data = new Float32Array(w * h);
  for (let k = 0; k < data.length; k++) data[k] = Math.max(0, poolY - floor[k]); // Infinity (no floor) -> 0 via max(0, -Infinity)
  for (let pass = 0; pass < blur; pass++) { // one soft pass so the shore is not a staircase
    const src = data; data = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
        const wt = (di === 0 ? 2 : 1) * (dj === 0 ? 2 : 1);
        s += src[jj * w + ii] * wt; n += wt;
      }
      data[j * w + i] = s / n;
    }
  }
  let max = 0;
  for (let k = 0; k < data.length; k++) if (data[k] > max) max = data[k];
  const at = (x, z) => { // bilinear, as the graphics card will read it
    const fx = (x - x0) / cell - 0.5, fz = (z - z0) / cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const g = (a, b) => (a < 0 || b < 0 || a >= w || b >= h ? 0 : data[b * w + a]);
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  };
  return { data, w, h, x0, z0, cell, max, at };
}
