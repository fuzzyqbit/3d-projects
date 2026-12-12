// Finding the way in open country. Boarding Party's navigator walked a graph of rectangular rooms;
// a world has none: it has a river bank, a village mound, lanes between houses set at angles, a
// crag, a quay, a door 0.95 m wide. So the way is found on a grid: every half metre of the walk
// area that someone could stand on, reached from the room's spawn exactly as the walker's own
// movement would reach it (the collider's `blockedAt`, `tooSteep` and a 1 m drop limit, as
// `reachable` in core/rooms.js does), with which of its eight neighbours can be stepped to.
// Boarding Party's interface is kept (`nextStep`, `clearWalk`, `steerAround`, `dropAhead`), so its
// droids' and squad's thinking copies across. Pure: no drawing.
//
// nav = {cell, x0, z0, nx, nz, walk, y, region, wide, mask}: `walk[k]` 1 where a body 0.35 m round
// can stand and the spawn can walk to it; `y[k]` the height of its feet there; `region[k]` a number
// shared by cells that can walk to each other AND back (0: nowhere to stand), the spawn's being 1;
// `wide[k]` 1 where a heavy (0.55 m round) fits too; `mask[k]` the neighbours it can step to.
import { roomCollider, walkBounds } from '../core/rooms.js';

export const NAV_CELL = 0.5, NAV_R = 0.35;
const WIDE_R = 0.6, DROP = 1, LEVEL = 0.05, SQRT2 = Math.SQRT2;
// The eight neighbours: east, west, south, north, then the diagonals (each with the two straight steps it is made of).
const DI = [1, -1, 0, 0, 1, -1, 1, -1], DJ = [0, 0, 1, -1, 1, 1, -1, -1];
const BACK = [1, 0, 3, 2, 7, 6, 5, 4], PARTS = [null, null, null, null, [0, 2], [1, 2], [0, 3], [1, 3]];
const STEP_COST = [1, 1, 1, 1, SQRT2, SQRT2, SQRT2, SQRT2];
const MAX_NODES = 6000, WEIGHT = 1.2, AVOID_COST = 6, REPLAN = 1;

const cache = new WeakMap();
/** A room's grid, built once (well under 2 s for the largest world) and kept. */
export function navFor(room, { collider = roomCollider(room) } = {}) {
  let nav = cache.get(room);
  if (!nav) cache.set(room, (nav = build(room, collider)));
  return nav;
}

/** Where feet stand at (x, z): the ground, or a floor or step lying on it. */
export function feetAt(c, x, z) {
  const g = c.ground ? c.ground.heightAt(x, z) : 0, h = c.groundHeight(x, g, z, 0.1);
  return Number.isFinite(h) ? h : g;
}

function build(room, c) {
  const b = walkBounds(room), S = NAV_CELL, R = NAV_R;
  const x0 = b.x0, z0 = b.z0, nx = Math.floor((b.x1 - b.x0) / S) + 1, nz = Math.floor((b.z1 - b.z0) / S) + 1, N = nx * nz;
  const walk = new Uint8Array(N), wide = new Uint8Array(N), mask = new Uint8Array(N), y = new Float32Array(N), region = new Int32Array(N), q = new Int32Array(N);
  const nav = { cell: S, x0, z0, nx, nz, walk, y, region, wide, mask, room, collider: c, g: null, from: null, mark: null, gen: 0 };
  // The seed: the spawn's cell, or the nearest to it with room to stand.
  const sp = room.spawn ?? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
  const si = Math.max(0, Math.min(nx - 1, Math.round((sp.x - x0) / S))), sj = Math.max(0, Math.min(nz - 1, Math.round((sp.z - z0) / S)));
  let seed = -1;
  for (let ring = 0; ring < 8 && seed < 0; ring++) for (let dj = -ring; dj <= ring && seed < 0; dj++) for (let di = -ring; di <= ring; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
    const i = si + di, j = sj + dj;
    if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
    const x = x0 + i * S, z = z0 + j * S, h = feetAt(c, x, z);
    if (!c.blockedAt(x, h, z, R)) { seed = j * nx + i; y[seed] = h; break; }
  }
  if (seed < 0) return nav;
  let head = 0, tail = 0;
  walk[seed] = 1; q[tail++] = seed;
  while (head < tail) {
    const k = q[head++], i = k % nx, j = (k - i) / nx, yk = y[k], x = x0 + i * S, z = z0 + j * S;
    for (let d = 0; d < 4; d++) {
      const ii = i + DI[d], jj = j + DJ[d];
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const kk = jj * nx + ii, xx = x0 + ii * S, zz = z0 + jj * S;
      if (c.ground && c.tooSteep(x, z, xx, zz, yk, R)) continue;
      const yy = c.groundHeight(xx, yk, zz, R * 0.5);
      if (!Number.isFinite(yy) || yy < yk - DROP) continue;
      if (walk[kk]) { if (Math.abs(yy - y[kk]) <= LEVEL) mask[k] |= 1 << d; continue; }
      if (c.blockedAt(xx, yy, zz, R)) continue;
      walk[kk] = 1; y[kk] = yy; q[tail++] = kk; mask[k] |= 1 << d;
    }
  }
  // A diagonal step is good only where both ways round its corner are (no cutting a house's corner).
  for (let n = 0; n < tail; n++) {
    const k = q[n], m = mask[k];
    wide[k] = c.blockedAt(x0 + (k % nx) * S, y[k], z0 + ((k / nx) | 0) * S, WIDE_R) ? 0 : 1;
    for (let d = 4; d < 8; d++) {
      const [a, e] = PARTS[d];
      if (!(m & (1 << a)) || !(m & (1 << e))) continue;
      const ka = k + DI[a], ke = k + DJ[e] * nx;
      if ((mask[ka] & (1 << e)) && (mask[ke] & (1 << a))) mask[k] |= 1 << d;
    }
  }
  // Regions: cells that can walk to each other and back. The spawn's is 1.
  let next = 0;
  for (let n = 0; n < tail; n++) {
    if (region[q[n]]) continue;
    const id = ++next, stack = [q[n]];
    region[q[n]] = id;
    while (stack.length) {
      const k = stack.pop();
      for (let d = 0; d < 4; d++) {
        if (!(mask[k] & (1 << d))) continue;
        const kk = k + DI[d] + DJ[d] * nx;
        if (region[kk] || !(mask[kk] & (1 << BACK[d]))) continue;
        region[kk] = id; stack.push(kk);
      }
    }
  }
  return nav;
}

const cellI = (nav, x) => Math.round((x - nav.x0) / nav.cell), cellJ = (nav, z) => Math.round((z - nav.z0) / nav.cell);
const pointOf = (nav, k) => ({ x: nav.x0 + (k % nav.nx) * nav.cell, z: nav.z0 + ((k / nav.nx) | 0) * nav.cell });
/** The cell (x, z) is in, or -1 outside the grid. */
export function cellAt(nav, x, z) {
  const i = cellI(nav, x), j = cellJ(nav, z);
  return i < 0 || j < 0 || i >= nav.nx || j >= nav.nz ? -1 : j * nav.nx + i;
}

/** The nearest cell to (x, z) that can be stood on, within maxR: its index or -1. `ok(k)` narrows the choice. */
function nearCell(nav, x, z, maxR, ok = null) {
  const ci = cellI(nav, x), cj = cellJ(nav, z), rings = Math.ceil(maxR / nav.cell);
  let best = -1, bd = maxR * maxR + 1e-9;
  for (let ring = 0; ring <= rings; ring++) {
    // nothing on this ring or beyond can beat what a nearer ring gave
    if (best >= 0 && ((ring - 0.5) * nav.cell) ** 2 > bd) break;
    for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= nav.nx || j >= nav.nz) continue;
      const k = j * nav.nx + i;
      if (!nav.walk[k] || (ok && !ok(k))) continue;
      const d = (nav.x0 + i * nav.cell - x) ** 2 + (nav.z0 + j * nav.cell - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
  }
  return best;
}

/**
 * The nearest place to (x, z) someone can stand, within maxR metres: {x, z, y} or null.
 * `region` (a number) keeps to that region: arrivals come in where they can walk to the player.
 * `wide`: with room for a heavy (0.55 m round).
 */
export function nearestWalkable(nav, x, z, maxR = 6, region = 0, wide = false) {
  const k = nearCell(nav, x, z, maxR, region || wide ? (c) => (!region || nav.region[c] === region) && (!wide || nav.wide[c] === 1) : null);
  return k < 0 ? null : { ...pointOf(nav, k), y: nav.y[k] };
}

/** The region a point stands in (that of the nearest cell within a metre), or 0. */
export function regionAt(nav, p) {
  const k = nearCell(nav, p.x, p.z, 1);
  return k < 0 ? 0 : nav.region[k];
}
/** Whether two points can walk to each other. */
export function sameRegion(nav, a, b) {
  if (!a || !b) return false;
  const r = regionAt(nav, a);
  return r !== 0 && r === regionAt(nav, b);
}

/** Whether (x, z) lies in any of the discs to keep out of. */
function inAvoid(avoid, x, z) {
  if (!avoid) return false;
  if (Array.isArray(avoid)) return avoid.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < a.r * a.r);
  return (x - avoid.x) ** 2 + (z - avoid.z) ** 2 < avoid.r * avoid.r;
}

/** Whether the straight line between two points stays on cells that step one to the next. */
function gridLine(nav, a, b, wide, avoid) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / (nav.cell * 0.5)));
  let pi = cellI(nav, a.x), pj = cellJ(nav, a.z);
  for (let s = 1; s <= n; s++) {
    const x = a.x + (dx * s) / n, z = a.z + (dz * s) / n, i = cellI(nav, x), j = cellJ(nav, z);
    if (i === pi && j === pj) continue;
    const di = i - pi, dj = j - pj;
    let d = -1;
    for (let e = 0; e < 8; e++) if (DI[e] === di && DJ[e] === dj) { d = e; break; }
    const k = pj * nav.nx + pi, kk = j * nav.nx + i;
    if (d < 0 || !(nav.mask[k] & (1 << d)) || (wide && !nav.wide[kk]) || (avoid && inAvoid(avoid, x, z))) return false;
    pi = i; pj = j;
  }
  return true;
}

/**
 * The way from `from` to `to`: points to walk through in turn, ending at the nearest standable cell
 * to `to` (within 6 m). A*, eight ways, the corners pulled straight, at most `maxNodes` (6000) cells
 * looked at: past that it gives the way to the cell nearest the goal it found, marked `partial`.
 * Null when there is nowhere to start or end. `avoid`: a disc {x, z, r} (or several) made dear to
 * cross, so a way round is taken if there is one: a flanker's way. `wide`: for a heavy.
 */
export function findPath(nav, from, to, { avoid = null, wide = false, maxNodes = MAX_NODES } = {}) {
  const start = nearCell(nav, from.x, from.z, 2);
  if (start < 0) return null;
  let goal = nearCell(nav, to.x, to.z, 6, wide ? (k) => nav.wide[k] === 1 && nav.region[k] === nav.region[start] : (k) => nav.region[k] === nav.region[start]);
  if (goal < 0) goal = nearCell(nav, to.x, to.z, 6, wide ? (k) => nav.wide[k] === 1 : null);
  if (goal < 0) return null;
  const { nx, mask } = nav, N = nx * nav.nz;
  if (!nav.g) { nav.g = new Float32Array(N); nav.from = new Int32Array(N); nav.mark = new Uint32Array(N); nav.shut = new Uint32Array(N); }
  const G = nav.g, P = nav.from, mark = nav.mark, shut = nav.shut, gen = ++nav.gen;
  const gi = goal % nx, gj = (goal / nx) | 0;
  const h = (k) => { const di = Math.abs((k % nx) - gi), dj = Math.abs(((k / nx) | 0) - gj); return di > dj ? di + 0.4142 * dj : dj + 0.4142 * di; };
  // a binary heap of [f, cell] pairs
  const heapF = [], heapK = [];
  const push = (f, k) => {
    let i = heapF.length;
    heapF.push(f); heapK.push(k);
    while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapK[i] = heapK[p]; i = p; }
    heapF[i] = f; heapK[i] = k;
  };
  const pop = () => {
    const k = heapK[0], f = heapF.pop(), kk = heapK.pop(), n = heapF.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapK[i] = heapK[c]; i = c; }
      heapF[i] = f; heapK[i] = kk;
    }
    return k;
  };
  G[start] = 0; P[start] = -1; mark[start] = gen;
  push(h(start) * WEIGHT, start);
  let best = start, bestH = h(start), looked = 0, found = false;
  while (heapF.length) {
    const k = pop();
    if (shut[k] === gen) continue;
    shut[k] = gen;
    if (k === goal) { found = true; break; }
    const hk = h(k);
    if (hk < bestH) { bestH = hk; best = k; }
    if (++looked > maxNodes) break;
    const m = mask[k], gk = G[k];
    for (let d = 0; d < 8; d++) {
      if (!(m & (1 << d))) continue;
      const kk = k + DI[d] + DJ[d] * nx;
      if (shut[kk] === gen || (wide && !nav.wide[kk] && kk !== goal)) continue;
      let c = gk + STEP_COST[d];
      if (avoid && inAvoid(avoid, nav.x0 + (kk % nx) * nav.cell, nav.z0 + ((kk / nx) | 0) * nav.cell)) c += AVOID_COST;
      if (mark[kk] === gen && G[kk] <= c) continue;
      G[kk] = c; P[kk] = k; mark[kk] = gen;
      push(c + h(kk) * WEIGHT, kk);
    }
  }
  const cells = [];
  for (let k = found ? goal : best; k >= 0; k = P[k]) cells.push(k);
  cells.reverse();
  const pts = cells.map((k) => pointOf(nav, k));
  // Pull the corners straight: keep a point only where the line past it would leave the grid.
  const out = [];
  let a = 0;
  for (let i = 2; i < pts.length; i++) if (!gridLine(nav, pts[a], pts[i], wide, avoid)) { out.push(pts[i - 1]); a = i - 1; }
  out.push(pts[pts.length - 1]);
  if (!found) out.partial = true;
  return out;
}

/** The length of a way from `from` through its points, in metres. */
export function pathLength(from, path) {
  let l = 0, p = from;
  for (const q of path) { l += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
  return l;
}

/**
 * Can a body of radius r walk straight from a to b? Nothing knee-high or above in the way (boxes,
 * the river's `edge` included), and ground it can walk all along: no bank too steep, no drop of
 * more than a metre. Tried every half metre, as the walker's own movement would meet it.
 */
export function clearWalk(collider, a, b, r = NAV_R) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
  if (l < 0.05) return true;
  let y = a.y ?? feetAt(collider, a.x, a.z), px = a.x, pz = a.z;
  const n = Math.ceil(l / 0.5);
  for (let i = 1; i <= n; i++) {
    const x = a.x + (dx * i) / n, z = a.z + (dz * i) / n;
    if (collider.ground && collider.tooSteep(px, pz, x, z, y, r)) return false;
    const yy = collider.groundHeight(x, y, z, r * 0.5);
    if (!Number.isFinite(yy) || yy < y - DROP || collider.blockedAt(x, yy, z, r)) return false;
    y = yy; px = x; pz = z;
  }
  return true;
}

/**
 * Something stands between `from` and `to` and no way is known: the nearest corner of it, stood
 * off by the body's radius, that can be walked to and leads on towards `to`. Returns `to` when
 * nothing is in the way or no corner helps. (Boarding Party's; the grid's ways come first.)
 */
export function steerAround(collider, from, to, r = NAV_R) {
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz);
  if (l < 0.05) return to;
  const ux = dx / l, uz = dz / l, y = (from.y ?? feetAt(collider, from.x, from.z)) + 0.6;
  let hit = null;
  for (const off of [0, -r, r]) {
    const h = collider.raycast({ x: from.x - uz * off, y, z: from.z + ux * off }, { x: ux, y: 0, z: uz }, l);
    if (h && (!hit || h.t < hit.t)) hit = h;
  }
  if (!hit) return to;
  const b = hit.box, m = r + 0.3;
  const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  // A wall, not an obstacle: slide along it.
  if (w > 14 || d > 14 || (Math.min(w, d) <= 0.55 && Math.max(w, d) >= 3)) return to;
  let best = to, bc = Infinity;
  for (const [cx, cz] of [[b.min.x - m, b.min.z - m], [b.max.x + m, b.min.z - m], [b.min.x - m, b.max.z + m], [b.max.x + m, b.max.z + m]]) {
    const c = { x: cx, y: from.y, z: cz };
    if (Math.hypot(cx - from.x, cz - from.z) < 0.3 || !clearWalk(collider, from, c, r)) continue;
    const cost = Math.hypot(cx - from.x, cz - from.z) + Math.hypot(to.x - cx, to.z - cz) + (clearWalk(collider, c, to, r) ? 0 : 1000);
    if (cost < bc) { bc = cost; best = c; }
  }
  return best;
}

// The way each walker is on, kept by its own `pos` object and looked up again only when it is
// stale: a second old, or its goal has moved. (A* forty times a second for a dozen Collectors
// would be the frame.)
const ways = new WeakMap();

/**
 * Where to head next on the way from `from` to `to`: straight there if the way is clear, else the
 * furthest of the next few points of the way that can be walked to directly. {point, direct}.
 * `avoid`: discs to go round if there is a way (findPath). `field` needs {collider, room} (and
 * `nav`, `time` if it has them).
 */
export function nextStep(field, from, to, r = NAV_R, avoid = null) {
  const C = field.collider;
  if (!avoid && clearWalk(C, from, to, r)) return { point: to, direct: true };
  const nav = field.nav ?? navFor(field.room), now = field.time ?? 0;
  let w = ways.get(from);
  const far = Math.hypot(to.x - from.x, to.z - from.z);
  if (!w || w.nav !== nav || w.avoid !== avoid || now - w.at > REPLAN || now < w.at || Math.hypot(w.to.x - to.x, w.to.z - to.z) > Math.max(1, 0.15 * far)) {
    w = { nav, avoid, at: now, to: { x: to.x, z: to.z }, path: findPath(nav, from, to, { avoid, wide: r > 0.45 }), i: 0 };
    ways.set(from, w);
  }
  const P = w.path;
  if (!P) return { point: steerAround(C, from, to, r), direct: false };
  while (w.i < P.length - 1 && Math.hypot(P[w.i].x - from.x, P[w.i].z - from.z) < 0.7) w.i++;
  let pick = P[w.i];
  for (let k = Math.min(P.length - 1, w.i + 2); k > w.i; k--) if (!inAvoid(avoid, P[k].x, P[k].z) && clearWalk(C, from, P[k], r)) { pick = P[k]; w.i = k; break; }
  // at the end of the way, the goal itself if it can be stepped to
  if (pick === P[P.length - 1] && !P.partial && Math.hypot(pick.x - from.x, pick.z - from.z) < 0.7 && Math.hypot(to.x - pick.x, to.z - pick.z) < 1.5) pick = to;
  return { point: pick, direct: false };
}

/** Would a step of about a metre in world direction (wx, wz) go off a drop? */
export function dropAhead(collider, pos, wx, wz) {
  const l = Math.hypot(wx, wz);
  if (l < 1e-6) return false;
  return collider.groundHeight(pos.x + (wx / l) * 0.9, pos.y, pos.z + (wz / l) * 0.9, 0.05) < pos.y - DROP;
}

/**
 * Whether a body of radius r can stand at (x, z): a cell of the grid someone can walk to, about
 * level with y (not the far side of a bank, not another floor), and room round it.
 */
export function standable(field, x, z, y = null, r = 0.45) {
  const nav = field.nav ?? navFor(field.room), k = cellAt(nav, x, z);
  if (k < 0 || !nav.walk[k]) return false;
  if (y !== null && Math.abs(nav.y[k] - y) > 2.5) return false;
  const c = field.collider, h = c.groundHeight(x, nav.y[k] + 0.1, z, 0.1);
  return !c.blockedAt(x, Number.isFinite(h) ? h : nav.y[k], z, r);
}
