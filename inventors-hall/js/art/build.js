// The kit the part and glassware models are built with: small geometry makers, and a builder that
// gathers pieces by material family and by moving group, gives them metre-scaled UVs and vertex
// colours, and merges each family in each group into one mesh. A part made of an oak wheel,
// hornbeam cogs and an iron hoop is two draw calls.
//
// Pieces are given in the part's own frame. Groups are pivots: a group's pieces are re-centred on
// its origin, so turning the group's Object3D turns them about that point.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOKS, TILE, familyMaterial } from './materials.js';

/** The quaternion [x,y,z,w] that stands a spin-about-x part with its axis upright (x → y). */
export const AXIS_UP = [0, 0, Math.SQRT1_2, Math.SQRT1_2];

const PI = Math.PI, TAU = PI * 2;
export { PI, TAU };
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1), NX = v3(-1, 0, 0), NY = v3(0, -1, 0), NZ = v3(0, 0, -1);

// ── Geometry makers. Each returns a BufferGeometry; `userData.uv` says how to lay its UVs.
const tag = (g, uv, extra = {}) => { g.userData.uv = uv; Object.assign(g.userData, extra); return g; };
/** A box, w x h x d, centred. */
export const box = (w, h, d) => tag(new THREE.BoxGeometry(w, h, d), 'box');
/** A box with its edges chamfered by c (real timber and castings are never knife-edged). */
export function slab(w, h, d, c = Math.min(w, h, d) * 0.08) {
  c = Math.min(c, w / 2.2, h / 2.2, d / 2.2);
  const s = new THREE.Shape();
  const a = w / 2 - c, b = h / 2 - c;
  s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * c), bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * c) / 2);
  return tag(g, 'box');
}
/** A cylinder along y. */
export const cyl = (rTop, rBot, h, seg = 16, open = false, hs = 1) => tag(new THREE.CylinderGeometry(rTop, rBot, h, seg, hs, open), 'wrap', { len: h, r: Math.max(rTop, rBot) });
/** A turned shape along y from [radius, y] points (bottom to top). */
export function lathe(pts, seg = 24, phi0 = 0, phiLen = TAU) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg, phi0, phiLen);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return tag(g, 'wrap', { len, r: Math.max(...pts.map((p) => p[0])) });
}
/** A ring round y: outer radius R, the bar's half-sizes along r (a) and y (b), as a rectangle lathed. */
export function ring(R, a, b, seg = 32) {
  const g = lathe([[R - a, -b], [R + a, -b], [R + a, b], [R - a, b], [R - a, -b]], seg);
  g.userData.around = true; // a felloe's or a hoop's grain runs round it
  return g;
}
export const torus = (R, r, radial = 8, tubular = 24, arc = TAU) => tag(new THREE.TorusGeometry(R, r, radial, tubular, arc), 'tube', { len: R * arc, r });
export const sphere = (r, w = 16, h = 10) => tag(new THREE.SphereGeometry(r, w, h), 'wrap', { len: PI * r, r });
/** A flat outline (points [x, y]) extruded d along z, centred on z. */
export function extrude(pts, d, holes = [], bevel = 0) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return tag(g, 'box');
}
/** A tube along a path of points (a rope, a wire, a pipe). Its UVs run along it in metres. */
export function tubeAlong(points, r, radial = 6, closed = false, segs = null, tension = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))), closed, 'catmullrom', tension);
  const len = curve.getLength();
  const g = new THREE.TubeGeometry(curve, segs ?? Math.max(4, Math.ceil(len / (r * 3))), r, radial, closed);
  return tag(g, 'tube', { len, r });
}
/** A circle of n points round the origin in the x-y plane. */
export const circle = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.cos(a0 + (i / n) * TAU) * r, Math.sin(a0 + (i / n) * TAU) * r]);

// Re-orient a geometry made along y (cylinders, lathes) to lie along x or z.
export const alongX = (g) => { g.rotateZ(-PI / 2); g.userData.axis = 'x'; return g; };
export const alongZ = (g) => { g.rotateX(PI / 2); g.userData.axis = 'z'; return g; };

/** Bend a geometry's vertices with fn(Vector3) in place (for sag, taper and wear). */
export function warp(g, fn) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}

// ── UVs, in metres / TILE, with the grain along u. `grain` is the local axis the grain runs along.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function layUVs(g, family, grain, off) {
  const tile = TILE[family] ?? 0.5, mode = g.userData.uv;
  let uv = g.attributes.uv;
  if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2); g.setAttribute('uv', uv); }
  if (mode === 'wrap') {
    // The maker's own u goes round, v along: put along on u (brick courses run round, so not for brick).
    const len = g.userData.len ?? 1, circ = TAU * (g.userData.r ?? 0.1);
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (family === 'brick' || g.userData.around) uv.setXY(i, (u * circ) / tile + off[0], (v * len) / tile + off[1]);
      else uv.setXY(i, (v * len) / tile + off[0], (u * circ) / tile + off[1]);
    }
    return;
  }
  if (mode === 'tube') {
    // Tube u runs along, v round once. Fibre keeps one lay round the rope; others scale in metres.
    const len = g.userData.len ?? 1, circ = TAU * (g.userData.r ?? 0.01);
    const along = family === 'fibre' ? len / (circ * 1.0) : len / tile, round = family === 'fibre' ? 1 : circ / tile;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * along + off[0], uv.getY(i) * round + off[1]);
    return;
  }
  if (mode === 'own') return;
  // Box projection per triangle, along its strongest normal axis, grain on u.
  const p = g.attributes.position, gi = { x: 0, y: 1, z: 2 }[grain] ?? 0;
  for (let i = 0; i < p.count; i += 3) {
    _a.fromBufferAttribute(p, i); _b.fromBufferAttribute(p, i + 1); _c.fromBufferAttribute(p, i + 2);
    _c.sub(_a).cross(_b.sub(_a));
    const n = [Math.abs(_c.x), Math.abs(_c.y), Math.abs(_c.z)];
    const axis = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
    for (let k = 0; k < 3; k++) {
      _a.fromBufferAttribute(p, i + k);
      const q = [_a.x, _a.y, _a.z];
      let s, t;
      if (family === 'brick') { if (axis === 1) { s = q[0]; t = q[2]; } else { s = q[axis === 0 ? 2 : 0]; t = q[1]; } } // courses level
      else if (axis === gi) { const o = [0, 1, 2].filter((j) => j !== axis); s = q[o[0]]; t = q[o[1]]; } // end grain
      else { const o = [0, 1, 2].find((j) => j !== axis && j !== gi); s = q[gi]; t = q[o]; }
      uv.setXY(i + k, s / tile + off[0], t / tile + off[1]);
    }
  }
}

// ── Vertex colour: the look's colour, a little different on every piece, darker underneath and
// in the low parts of the part, with a slow mottle so nothing is flat.
const _col = new THREE.Color();
function paintColours(g, look, n, opts) {
  const pos = g.attributes.position, nor = g.attributes.normal, col = new Float32Array(pos.count * 3);
  _col.set(look[1]);
  const tint = 1 + (opts.tint ?? 0.07) * Math.sin(n * 12.9898 + 4.1);
  const warm = 1 + 0.03 * Math.sin(n * 7.31 + 1.7);
  const dirt = opts.dirt ?? 1, { y0, y1 } = opts.span;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = nor ? nor.getY(i) : 0;
    const mottle = 1 + 0.06 * Math.sin(x * 9.1 + y * 5.3 + n) * Math.sin(y * 7.7 - z * 8.9 + n * 1.3);
    const under = 1 - 0.18 * dirt * Math.max(0, -ny);
    const low = y1 > y0 ? 1 - 0.12 * dirt * Math.max(0, 1 - (y - y0) / Math.max(0.05, (y1 - y0) * 0.25)) : 1;
    const k = tint * mottle * under * low;
    col[i * 3] = _col.r * k * warm; col[i * 3 + 1] = _col.g * k; col[i * 3 + 2] = _col.b * k / warm;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
let uvSeed = 7;
const urnd = () => ((uvSeed = (uvSeed * 16807) % 2147483647) / 2147483647);

/**
 * kit(): gather pieces, then build().
 *   k.group(name, origin)      a pivot group (default 'static' at the part's origin)
 *   k.add(look, geo, at)       at: {at: [x,y,z], rot: [rx,ry,rz], scale, group, grain, dirt, tint, material}
 *   k.build(name)              → { root, groups: {name: Object3D}, meshes }
 * look is a LOOKS key; `material` overrides the family material (for glass and liquids).
 */
export function kit() {
  const groups = new Map([['static', { origin: new THREE.Vector3(), pieces: [] }]]);
  const extraMats = new Map();
  let count = 0;
  const k = {
    group(name, origin = [0, 0, 0]) {
      if (!groups.has(name)) groups.set(name, { origin: new THREE.Vector3(...origin), pieces: [] });
      return k;
    },
    add(look, geo, o = {}) {
      const L = LOOKS[look];
      if (!L && !o.material) throw new Error(`no look ${look}`);
      const family = o.material ? (o.key ?? o.material.name ?? 'custom') : L[0];
      if (o.material) extraMats.set(family, o.material);
      const at = o.at ?? [0, 0, 0], rot = o.rot ?? [0, 0, 0], sc = o.scale ?? 1;
      const scl = Array.isArray(sc) ? sc : [sc, sc, sc];
      if (geo.index) { const f = geo.toNonIndexed(); f.userData = geo.userData; geo.dispose(); geo = f; }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      layUVs(geo, o.material ? 'cuprous' : family, o.grain ?? geo.userData.axisGrain ?? 'x', [urnd() * 3, urnd() * 3]);
      _m.compose(_p.set(...at), _q.setFromEuler(_e.set(...rot)), _s.set(...scl));
      geo.applyMatrix4(_m);
      const gname = o.group ?? 'static';
      if (!groups.has(gname)) k.group(gname);
      groups.get(gname).pieces.push({ family, look: L ?? ['custom', o.colour ?? '#ffffff'], geo, n: ++count, dirt: o.dirt, tint: o.tint, glass: !!o.material });
      return geo;
    },
    /** Merge into a Group: one mesh per family per group. */
    build(name = 'part') {
      const root = new THREE.Group();
      root.name = name;
      // The part's height span, for darkening its low parts.
      let y0 = Infinity, y1 = -Infinity;
      for (const g of groups.values()) for (const p of g.pieces) { p.geo.computeBoundingBox(); y0 = Math.min(y0, p.geo.boundingBox.min.y); y1 = Math.max(y1, p.geo.boundingBox.max.y); }
      const out = { root, groups: {}, meshes: [] };
      for (const [gname, g] of groups) {
        const holder = new THREE.Group();
        holder.name = gname;
        holder.position.copy(g.origin);
        root.add(holder);
        out.groups[gname] = holder;
        const byFamily = new Map();
        for (const p of g.pieces) {
          if (!p.glass) paintColours(p.geo, p.look, p.n, { dirt: p.dirt, tint: p.tint, span: { y0, y1 } });
          else p.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.geo.attributes.position.count * 3).fill(1), 3));
          p.geo.translate(-g.origin.x, -g.origin.y, -g.origin.z);
          for (const key of Object.keys(p.geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(key)) p.geo.deleteAttribute(key);
          if (!byFamily.has(p.family)) byFamily.set(p.family, []);
          byFamily.get(p.family).push(p.geo);
        }
        for (const [family, list] of byFamily) {
          const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
          if (list.length > 1) for (const x of list) x.dispose();
          geo.computeBoundingBox(); geo.computeBoundingSphere();
          const mat = extraMats.get(family) ?? familyMaterial(family);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.name = `${gname}:${family}`;
          mesh.castShadow = !extraMats.has(family) || !mat.userData?.glass;
          mesh.receiveShadow = true;
          holder.add(mesh);
          out.meshes.push(mesh);
        }
      }
      // Drop empty pivots' meshes only; keep the pivots so movers exist.
      return out;
    },
  };
  return k;
}

/**
 * A moving piece the solver can drive: kind 'spin' | 'swing' | 'turn' (radians about axis through
 * origin), 'slide' (metres along axis) or 'rise' (metres; a custom set). set(v) poses it.
 */
export function mover(kind, object3D, axis, { origin = null, set = null, range = null } = {}) {
  const ax = new THREE.Vector3(axis.x, axis.y, axis.z).normalize();
  const base = object3D.position.clone(), q0 = object3D.quaternion.clone();
  const m = {
    kind, object3D, axis: { x: ax.x, y: ax.y, z: ax.z }, origin: origin ?? { x: base.x, y: base.y, z: base.z }, range, value: 0,
    set(v) {
      m.value = v;
      if (set) set(v);
      else if (kind === 'slide' || kind === 'rise') object3D.position.copy(base).addScaledVector(ax, v);
      else object3D.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(ax, v));
      return m;
    },
  };
  return m;
}

/** Free a built model's geometries (materials are shared and stay). */
export function disposeTree(root, keep = new Set()) {
  root.traverse((o) => { if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
}

// ── Swept shapes.
/**
 * A helical ridge round the x axis: a thread, a worm, an Archimedes blade. From radius rIn to rOut,
 * axial thickness tIn at the root and tOut at the tip, advancing `pitch` per turn over `length`
 * (centred on x = 0), starting at angle a0. seg steps per turn.
 */
export function helix(rIn, rOut, pitch, length, tIn, tOut, { a0 = 0, seg = 24, x0 = null } = {}) {
  const turns = length / pitch, n = Math.max(2, Math.ceil(turns * seg));
  const pos = [], idx = [], uv = [];
  const start = x0 ?? -length / 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + t * turns * TAU, x = start + t * length;
    const c = Math.cos(a), s = Math.sin(a);
    // Corners: root-back, tip-back, tip-front, root-front.
    for (const [r, dx] of [[rIn, -tIn / 2], [rOut, -tOut / 2], [rOut, tOut / 2], [rIn, tIn / 2]]) { pos.push(x + dx, c * r, s * r); uv.push((t * length) / 0.3, r / 0.3); }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (const [p, q] of [[0, 1], [1, 2], [2, 3]]) idx.push(a + p, b + p, b + q, a + p, b + q, a + q);
  }
  // Close the two ends.
  for (const e of [0, n * 4]) idx.push(e, e + 1, e + 2, e, e + 2, e + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tag(g, 'own');
}
/** A flat band swept along a closed or open path in the y-z plane (a belt): width along x. */
export function ribbon(pts, width, thick, closed = true) {
  const n = pts.length, pos = [], idx = [], uv = [];
  let run = 0;
  for (let i = 0; i <= (closed ? n : n - 1); i++) {
    const p = pts[i % n], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n];
    const ty = q[0] - o[0], tz = q[1] - o[1], l = Math.hypot(ty, tz) || 1;
    const ny = tz / l, nz = -ty / l; // outward for a clockwise loop
    if (i > 0) run += Math.hypot(p[0] - pts[(i - 1) % n][0], p[1] - pts[(i - 1) % n][1]);
    for (const [dx, k] of [[-width / 2, 0], [width / 2, 0], [width / 2, 1], [-width / 2, 1]]) { pos.push(dx, p[0] + ny * thick * k, p[1] + nz * thick * k); uv.push(run / 0.3, (dx + width / 2) / 0.3); }
  }
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0]]) idx.push(a + p, a + q, b + q, a + p, b + q, b + p);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tag(g, 'own');
}

// ── Liquids: a volume inside a vessel whose level the lab renderer sets.
/**
 * liquid({ profile, box, material, seg, inset, name }) → Liquid.
 *   profile: the inner surface as [radius, y] points, bottom to top (a turned vessel), or
 *   box: { w, d, y0, y1 } (a tank or trough), in the vessel's frame.
 * Liquid: { mesh, capacity_mL, level, volume_mL, setVolume(mL), setFraction(f), volumeAt(y),
 *   levelAt(mL), setMaterial(m) }. An empty liquid is hidden.
 */
export function liquid({ profile = null, box: bx = null, material, seg = 32, inset = 0.0008, name = 'liquid', at = [0, 0, 0], heap = false }) {
  const empty = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  const mesh = new THREE.Mesh(empty(), material);
  mesh.name = name;
  mesh.position.set(...at);
  mesh.renderOrder = 2;
  mesh.visible = false;
  let prof = null, y0, y1;
  if (profile) {
    prof = profile.map(([r, y]) => [Math.max(0, r - inset), y]);
    y0 = prof[0][1]; y1 = prof[prof.length - 1][1];
  } else { y0 = bx.y0; y1 = bx.y1; }
  const rAt = (y) => {
    for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const [ra, ya] = prof[i - 1], [rb, yb] = prof[i]; return ra + ((rb - ra) * (y - ya)) / ((yb - ya) || 1); }
    return prof[prof.length - 1][0];
  };
  const volumeAt = (h) => {
    h = Math.min(Math.max(h, y0), y1);
    if (!prof) return (bx.w - 2 * inset) * (bx.d - 2 * inset) * (h - y0) * 1e6;
    let v = 0;
    for (let i = 1; i < prof.length; i++) {
      const [ra, ya] = prof[i - 1];
      if (ya >= h) break;
      const yb = Math.min(prof[i][1], h), rb = rAt(yb);
      v += (Math.PI / 3) * (yb - ya) * (ra * ra + ra * rb + rb * rb);
    }
    return v * 1e6;
  };
  const capacity = volumeAt(y1);
  const levelAt = (mL) => {
    if (mL <= 0) return y0;
    if (mL >= capacity) return y1;
    let lo = y0, hi = y1;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (volumeAt(m) < mL) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const L = {
    mesh, capacity_mL: capacity, level: y0, volume_mL: 0, volumeAt, levelAt, heap,
    setVolume(mL) {
      mL = Math.max(0, Math.min(capacity, mL));
      L.volume_mL = mL;
      const h = levelAt(mL);
      L.level = h;
      mesh.geometry.dispose();
      if (mL <= capacity * 1e-4) { mesh.visible = false; mesh.geometry = empty(); return L; }
      if (prof) {
        const pts = [[0, y0]];
        for (const p of prof) { if (p[1] >= h) break; pts.push(p); }
        // A powder lies in a low heap, not flat (the heap is not counted in the volume).
        const rh = rAt(h);
        if (L.heap) pts.push([rh, h], [rh * 0.7, h + rh * 0.12], [rh * 0.3, h + rh * 0.24], [0, h + rh * 0.27]);
        else pts.push([rh, h], [0, h]);
        mesh.geometry = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
      } else {
        const g = new THREE.BoxGeometry(bx.w - 2 * inset, h - y0, bx.d - 2 * inset);
        g.translate(0, (h + y0) / 2, 0);
        mesh.geometry = g;
      }
      mesh.geometry.computeBoundingSphere();
      mesh.visible = true;
      return L;
    },
    setFraction(f) { return L.setVolume(f * capacity); },
    setMaterial(m) { mesh.material = m; return L; },
  };
  return L;
}
