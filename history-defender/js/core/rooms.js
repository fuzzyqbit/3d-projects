// Headquarters (`hq`, the hub), the five period rooms and the Vault as data (docs/data/rooms.json), the solid boxes each is made of,
// walking through a portal, and whether a room's benches can be reached on foot. Pure: no drawing.
//
// A room spans size.x0..x1 and size.z0..z1 on a floor at y = 0. Its walls stand just outside
// that, with a gap and a recess (an arched doorway 0.9 m deep) for each portal. A portal is
// {to, x, z, yaw, w, h}: (x, z) the middle of the doorway at the wall, yaw the way someone coming
// out of it faces (into the room). Stepping into the recess, past the wall's face, goes through.
// A bench is {id, x, z, yaw, w?, d?, top?}: yaw is the way the inventor faces working at it; he
// stands at standPoint(bench), just off its front edge.
//
// A room may stand in a world (core/world.js, docs/js/worlds/<id>.js): the world's ground, gates
// through the room's walls, solids and edges join the room's boxes, and walking follows the ground.
import data from '../../data/rooms.json' with { type: 'json' };
import { box, forwardOf } from './geom.js';
import { Collider } from './collision.js';
import { makeBody } from './movement.js';
import { makeWorld, worldBoxes, walkBounds } from './world.js';
import { FLAT } from './terrain.js';
import { WORLD_DEFS } from '../worlds/index.js';

export { walkBounds };

/** The hub the portals stand in. */
export const HUB = 'hq';
/** The Collectors' base, the sixth world: a room and a world like the others, but not a place in the past (no lore, no benches). */
export const VAULT = 'vault';
export const ROOM_IDS = Object.freeze([HUB, 'nile', 'smithy', 'classical', 'lab1660', 'steam', VAULT]);
/** The five rooms in the past, in mission order (headquarters' five portals, the lore, the benches). */
export const PERIOD_ROOMS = Object.freeze(ROOM_IDS.slice(1, 6));
/** Every room that stands in a world and has a way back to the hub: the five, and the Vault. */
export const WORLD_ROOMS = Object.freeze([...PERIOD_ROOMS, VAULT]);
const WALL = 0.4, RECESS = 0.9, BENCH = { w: 2.0, d: 0.8, top: 0.92 }, IN_DEPTH = 0.2;

/** The way a portal or bench faces as a unit vector on the floor. */
const fwd = (yaw) => forwardOf(yaw);
/** Which wall a portal is in: 'x0' (west), 'x1' (east), 'z0' (far), 'z1' (near), from its facing. */
function sideOf(p) {
  const f = fwd(p.yaw);
  if (Math.abs(f.x) > Math.abs(f.z)) return f.x > 0 ? 'x0' : 'x1';
  return f.z > 0 ? 'z0' : 'z1';
}

const sealId = (to) => `seal-${to}`;
/**
 * Seal or open the doorway to `to` in a room (one of its portals marked `sealed`: the hub's way to
 * the Vault, which is not there at all until the mine is healed). Sealed, as it is built, its recess
 * is solid; open, it is a doorway like the others.
 */
export function sealPortal(room, to, on = true) {
  roomCollider(room).setSolid(sealId(to), !!on);
}

export function portalsOf(room) {
  return room.portals ?? (room.portalBack ? [room.portalBack] : []);
}

/** Where the inventor stands to work at a bench. */
export function standPoint(bench) {
  const f = fwd(bench.yaw ?? 0), d = bench.d ?? BENCH.d;
  return { x: bench.x - f.x * (d / 2 + 0.45), z: bench.z - f.z * (d / 2 + 0.45) };
}
/** A bench's footprint as a solid box (benches face along the axes). */
export function benchBox(bench) {
  const w = bench.w ?? BENCH.w, d = bench.d ?? BENCH.d, top = bench.top ?? BENCH.top;
  const f = fwd(bench.yaw ?? 0), along = Math.abs(f.x) > Math.abs(f.z);
  const hx = (along ? d : w) / 2, hz = (along ? w : d) / 2;
  return box(bench.x - hx, 0, bench.z - hz, bench.x + hx, top, bench.z + hz, { mat: 'bench', id: bench.id });
}

/** Every solid box of a room: floor, walls with their doorways and recesses, columns, benches, plinths and other solids. */
export function roomBoxes(room) {
  const { x0, x1, z0, z1 } = room.size, H = Math.max(room.size.height ?? 5, 6);
  const out = [box(x0 - 2, -0.5, z0 - 2, x1 + 2, 0, z1 + 2, { mat: 'floor' })];
  const ports = portalsOf(room);
  // Each wall, broken where its portals are.
  const walls = {
    x0: { a: z0 - WALL, b: z1 + WALL, make: (s, e) => box(x0 - WALL, 0, s, x0, H, e) },
    x1: { a: z0 - WALL, b: z1 + WALL, make: (s, e) => box(x1, 0, s, x1 + WALL, H, e) },
    z0: { a: x0, b: x1, make: (s, e) => box(s, 0, z0 - WALL, e, H, z0) },
    z1: { a: x0, b: x1, make: (s, e) => box(s, 0, z1, e, H, z1 + WALL) },
  };
  for (const [side, w] of Object.entries(walls)) {
    const gaps = ports.filter((p) => sideOf(p) === side).map((p) => {
      const c = side.startsWith('x') ? p.z : p.x;
      return [c - p.w / 2, c + p.w / 2, p];
    });
    // A world's gates through this wall: a gap, with the wall carried over it on a lintel if it is lower than the wall.
    for (const g of gatesOf(room).filter((q) => q.side === side)) gaps.push([g.at - g.w / 2, g.at + g.w / 2, null, g]);
    gaps.sort((a, b) => a[0] - b[0]);
    let s = w.a;
    for (const [g0, g1, p, gate] of gaps) {
      if (g0 > s) out.push(w.make(s, g0));
      s = g1;
      if (gate) {
        if (gate.h && gate.h < H) { const lin = w.make(g0, g1); lin.min.y = gate.h; lin.mat = 'lintel'; out.push(lin); }
        continue;
      }
      // The recess behind the doorway: two sides and a back, RECESS deep.
      const f = fwd(p.yaw), r = { x: -f.z, z: f.x }; // r runs along the wall
      const back = { x: p.x - f.x * RECESS, z: p.z - f.z * RECESS };
      const seg = (ax, az, bx, bz) => out.push(box(Math.min(ax, bx) - 0.001, 0, Math.min(az, bz) - 0.001, Math.max(ax, bx) + 0.001, H, Math.max(az, bz) + 0.001, { mat: 'recess' }));
      for (const k of [-1, 1]) {
        const ex = p.x + r.x * k * p.w / 2, ez = p.z + r.z * k * p.w / 2;
        seg(ex + r.x * k * 0.0, ez + r.z * k * 0.0, ex - f.x * (RECESS + WALL) + r.x * k * WALL, ez - f.z * (RECESS + WALL) + r.z * k * WALL);
      }
      seg(back.x - r.x * (p.w / 2 + WALL), back.z - r.z * (p.w / 2 + WALL), back.x + r.x * (p.w / 2 + WALL) - f.x * WALL, back.z + r.z * (p.w / 2 + WALL) - f.z * WALL);
      // A doorway that is sealed until its time (the hub's sixth): its recess is filled, a box that sealPortal takes away.
      if (p.sealed) {
        const ax = p.x - r.x * p.w / 2, az = p.z - r.z * p.w / 2, bx = back.x + r.x * p.w / 2, bz = back.z + r.z * p.w / 2;
        out.push(box(Math.min(ax, bx), 0, Math.min(az, bz), Math.max(ax, bx), H, Math.max(az, bz), { mat: 'seal', id: sealId(p.to) }));
      }
    }
    if (s < w.b) out.push(w.make(s, w.b));
  }
  for (const b of room.benches ?? []) out.push(benchBox(b));
  for (const p of room.plinths ?? []) out.push(box(p.x - p.w / 2, 0, p.z - p.d / 2, p.x + p.w / 2, p.h, p.z + p.d / 2, { mat: 'plinth' }));
  for (const p of room.solids ?? []) out.push(box(p.x - p.w / 2, 0, p.z - p.d / 2, p.x + p.w / 2, p.h, p.z + p.d / 2, { mat: 'solid' }));
  if (room.columns) for (const z of room.columns.z) for (const s of [-1, 1]) {
    const c = room.columns, x = s * c.x;
    out.push(box(x - c.r, 0, z - c.r, x + c.r, H, z + c.r, { mat: 'column' }));
  }
  return out;
}

/** A world's gates through a room's walls ([] for a room without a world). */
export function gatesOf(room) {
  return room.world?.gates ?? [];
}

// The rooms, each with its world (if built) and its boxes; each of the hub's portals carries the
// look of the room it opens on, and each room's way back carries the hub's.
export const ROOMS = Object.freeze(Object.fromEntries(data.rooms.map((r) => [r.id, r])));
for (const r of Object.values(ROOMS)) {
  r.world = makeWorld(r, WORLD_DEFS[r.id]);
  r.ground = r.world?.ground ?? FLAT;
  r.boxes = roomBoxes(r);
  if (r.world) r.boxes.push(...worldBoxes(r.world));
}
for (const p of ROOMS[HUB].portals) p.look = ROOMS[p.to].look;
for (const id of WORLD_ROOMS) ROOMS[id].portalBack.look = ROOMS[HUB].look;

const colliders = new Map();
export function roomCollider(room) {
  if (!colliders.has(room.id)) colliders.set(room.id, new Collider(room.boxes, { ground: room.ground }));
  return colliders.get(room.id);
}

/** A world standing in one room: {roomId, room, collider, player, time, from}. */
export function createWorld({ room = HUB } = {}) {
  const r = ROOMS[room];
  if (!r) throw new Error(`no room ${room}`);
  const world = { roomId: room, room: r, collider: roomCollider(r), player: makeBody(r.spawn.x, groundAt(r, r.spawn.x, r.spawn.z), r.spawn.z, r.spawn.yaw), time: 0, from: null };
  world.player.onGround = true;
  return world;
}

/**
 * Go to room `id`, keeping the inventor (and whatever he holds), standing still at the room's
 * spawn; coming back to the hub from a room puts him in front of that room's doorway, facing out.
 */
export function enterRoom(world, id) {
  const r = ROOMS[id];
  if (!r) throw new Error(`no room ${id}`);
  const from = world.roomId, p = world.player;
  let at = r.spawn;
  if (id === HUB && from && from !== HUB) {
    const door = r.portals.find((q) => q.to === from);
    if (door) { const f = fwd(door.yaw); at = { x: door.x + f.x * 2.2, z: door.z + f.z * 2.2, yaw: door.yaw }; }
  }
  world.roomId = id; world.room = r; world.collider = roomCollider(r); world.from = from;
  p.pos.x = at.x; p.pos.y = groundAt(r, at.x, at.z); p.pos.z = at.z; p.yaw = at.yaw;
  p.vel.x = p.vel.y = p.vel.z = 0;
  p.onGround = true; p.bench = null;
  return world;
}

/** The room a position steps into through a doorway, or null. */
export function portalAt(world, pos) {
  for (const p of portalsOf(world.room)) {
    const f = fwd(p.yaw), dx = pos.x - p.x, dz = pos.z - p.z;
    const depth = dx * f.x + dz * f.z; // + in front of the wall, - into the recess
    const across = Math.abs(-dx * f.z + dz * f.x);
    if (depth < IN_DEPTH && depth > -RECESS - 0.1 && across < p.w / 2 - 0.15) return p.to;
  }
  return null;
}

/** Where someone standing at (x, z) has his feet: the ground or what stands on it, from y up a step. */
export function groundAt(room, x, z, y = null) {
  const c = roomCollider(room), g = room.ground.heightAt(x, z);
  const h = c.groundHeight(x, y ?? g, z, 0.1);
  return Number.isFinite(h) ? h : g;
}

/**
 * Whether someone of radius 0.32 can walk from a to b in the room or its world: a flood fill on a
 * grid (0.2 m in a room, 0.25 m in a world) that climbs steps and gentle slopes, stops at walls,
 * banks too steep and drops of more than a metre, and goes round anything solid.
 * It under-reports: a false does not prove a place cannot be reached or an area closed. Its probes
 * stand still at each grid node, so it misses what the walker's own frame-by-frame movement can do
 * (slip down a smeared bank, climb onto a box an edge leaves low, pass between probes). To show an
 * area closed, walk the walker with stepBody (as tests/worlds.test.js does at the edges).
 */
export function reachable(room, a, b, radius = 0.32) {
  const c = roomCollider(room), S = room.world ? 0.25 : 0.2, { x0, x1, z0, z1 } = walkBounds(room);
  const nx = Math.ceil((x1 - x0) / S) + 1, nz = Math.ceil((z1 - z0) / S) + 1;
  const cell = (x, z) => [Math.max(0, Math.min(nx - 1, Math.round((x - x0) / S))), Math.max(0, Math.min(nz - 1, Math.round((z - z0) / S)))];
  const [si, sj] = cell(a.x, a.z), [ti, tj] = cell(b.x, b.z);
  const seen = new Uint8Array(nx * nz), ys = new Float32Array(nx * nz), q = new Int32Array(nx * nz);
  let head = 0, tail = 0;
  const k0 = sj * nx + si;
  seen[k0] = 1; ys[k0] = groundAt(room, x0 + si * S, z0 + sj * S, a.y ?? null); q[tail++] = k0;
  while (head < tail) {
    const k = q[head++], i = k % nx, j = (k - i) / nx, y = ys[k];
    if (Math.abs(i - ti) <= 1 && Math.abs(j - tj) <= 1) return true;
    const x = x0 + i * S, z = z0 + j * S;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const kk = jj * nx + ii;
      if (seen[kk]) continue;
      const xx = x0 + ii * S, zz = z0 + jj * S;
      if (c.ground && c.tooSteep(x, z, xx, zz, y, radius)) continue;
      const yy = c.groundHeight(xx, y, zz, radius * 0.5);
      if (!Number.isFinite(yy) || yy < y - 1 || c.blockedAt(xx, yy, zz, radius)) continue;
      seen[kk] = 1; ys[kk] = yy; q[tail++] = kk;
    }
  }
  return false;
}
