// Small helpers every world uses: a ribbon along a polyline (a canal's water, a path, a wall's top),
// a turned frame for building a house or a shrine in its own coordinates, a broad-crowned tree
// (sycomore fig, oak, olive), and the colour a piece needs on a painted surface to look a colour.
import * as THREE from 'three';
import { boxGeo, cylGeo, latheGeo, clumpGeo, lin, mixc2, ATLAS } from '../rooms/workshop-kit.js';

/** A colour (sRGB hex) as the vertex-colour factor that makes a painted surface whose own average is `base` look it. */
export function tintFor(hex, base) {
  const c = lin(hex), b = lin(base ?? 0xffffff);
  return [c[0] / b[0], c[1] / b[1], c[2] / b[2]];
}

/**
 * A flat ribbon `width` wide along a polyline [[x, z], ...], at height y(x, z), facing up; UVs in
 * metres / tile (u along it if uvAlong, for water that flows along). step: extra points every so
 * many metres so it can follow the ground.
 */
export function strip(points, width, y, { tile = 1, uvAlong = false, step = 0 } = {}) {
  let pts = points;
  if (step > 0) {
    pts = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * (k / n), az + (bz - az) * (k / n)]);
    }
    pts.push(points[points.length - 1]);
  }
  const pos = [], uv = [], idx = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
    if (i > 0) run += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    for (const s of [-1, 1]) {
      const px = x + nx * s * width / 2, pz = z + nz * s * width / 2;
      pos.push(px, y(px, pz), pz);
      uv.push(...(uvAlong ? [run / tile, (s * width / 2) / tile] : [px / tile, -pz / tile]));
    }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // a ribbon laid either way round faces up
  const n = g.attributes.normal;
  if (n.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

/**
 * Build in a turned frame: its origin at (x, y0, z), turned ry about the vertical (as the world's
 * solids turn: core/geom.js obox). Positions are local (lx along its own x, lz along its own z).
 * {box(key, w, h, d, lx, ly, lz, opt), add(key, geo, lx, ly, lz, opt), rod(key, a, b, r, opt), pot(key, profile, lx, ly, lz, opt), toWorld(lx, lz)}
 * opt.cut = [a, b] on a box leaves a gap from a to b along its own x (a gateway in a wall).
 */
export function localFrame(wb, x, z, ry, y0 = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const toWorld = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const f = {
    toWorld, y0,
    add(key, geo, lx, ly, lz, opt = {}) {
      const [wx, wz] = toWorld(lx, lz);
      return wb.add(key, geo, { x: wx, y: y0 + ly, z: wz, rx: opt.rx, ry: ry + (opt.ry ?? 0), rz: opt.rz, sx: opt.sx, sy: opt.sy, sz: opt.sz, order: opt.order ?? (opt.rx || opt.rz ? 'YXZ' : 'XYZ') }, opt);
    },
    box(key, w, h, d, lx, ly, lz, opt = {}) {
      if (opt.cut) {
        const [a, b] = opt.cut, x0 = lx - w / 2, x1 = lx + w / 2, rest = { ...opt, cut: undefined };
        if (a > x0) f.box(key, a - x0, h, d, (x0 + a) / 2, ly, lz, rest);
        if (b < x1) f.box(key, x1 - b, h, d, (b + x1) / 2, ly, lz, rest);
        return null;
      }
      return f.add(key, boxGeo(w, h, d, opt.tile ?? wb.tile(key), opt.segs, key === 'timber'), lx, ly + h / 2, lz, opt);
    },
    rod(key, a, b, r, opt = {}) {
      const [ax, az] = toWorld(a[0], a[2]), [bx, bz] = toWorld(b[0], b[2]);
      return wb.rod(key, [ax, y0 + a[1], az], [bx, y0 + b[1], bz], r, opt);
    },
    pot(key, profile, lx, ly, lz, opt = {}) {
      return f.add(key, latheGeo(profile, opt.seg ?? 16, wb.tile(key)), lx, ly, lz, opt);
    },
  };
  return f;
}

/**
 * A broad-crowned tree into a world builder: a short thick trunk forking into limbs, a crown of
 * many leafy clumps (the canopy atlas), darker underneath. s scales it (1: about 9 m tall, 12 across).
 */
export function canopyTree(wb, x, y, z, s, r, { trunk = 0x5a4a3a, leaf = 0x6a7a48, low = false, lod = 'far' } = {}) {
  const h = 3.2 * s;
  wb.rod('timber', [x, y - 0.2, z], [x + 0.2 * s, y + h, z - 0.1 * s], 0.42 * s, { r1: 0.3 * s, color: trunk, seg: 10, lod });
  const limbs = 4 + Math.floor(r() * 2);
  const tips = [];
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + r() * 0.6, L = (2.6 + r() * 1.6) * s;
    const tip = [x + Math.cos(a) * L, y + h + (1.4 + r() * 1.6) * s, z + Math.sin(a) * L];
    wb.rod('timber', [x + 0.2 * s, y + h - 0.2, z - 0.1 * s], tip, 0.2 * s, { r1: 0.09 * s, color: trunk, lod });
    tips.push(tip);
  }
  // the crown: many smaller leafy clumps round each limb's end and between, tilted every way, so no
  // flat card shows; the lower ones darker, in their own shade
  const n = low ? 16 : 38;
  for (let i = 0; i < n; i++) {
    const t = tips[i % tips.length], a = r() * Math.PI * 2, d = r() * 2.6 * s;
    const cx = t[0] + Math.cos(a) * d, cz = t[2] + Math.sin(a) * d, cy = t[1] + (r() - 0.35) * 1.8 * s;
    const w = (1.8 + r() * 1.4) * s, under = cy < y + h + 1.2 * s ? 0.7 : 1;
    const lc = Array.isArray(leaf) ? leaf.map((v) => v * (0.8 + r() * 0.35) * under) : lin(mixc2(leaf, 0x8a9a60, r() * 0.4), under);
    wb.add('foliage', clumpGeo(w, w * 0.8, ATLAS.canopy, 3, 0.25), { x: cx, y: cy - w * 0.35, z: cz, ry: r() * 3, rx: (r() - 0.5) * 0.6, rz: (r() - 0.5) * 0.6 }, { color: lc, lod });
  }
}

export { cylGeo };
