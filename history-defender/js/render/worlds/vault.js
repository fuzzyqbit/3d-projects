// The Vault's art: the Collectors' base in the far future, laid out by the world's data
// (docs/js/worlds/vault.js). Dark polished decks hung over a drop, every edge drawn in a seam of
// violet light; a causeway from the landing to the ring; the engine hall in the middle with the
// time engine ticking in it and a column of light going up from it to a rift in a black sky; five
// galleries, each lit from one long bright picture of the era it was filled from, with two glass
// cases on return plinths; the far towers of the rest of the city. It is cold on purpose: the only
// warm light in it is the light of the places it has robbed. Original designs; nothing downloaded.
//
// What the mission needs is handed back: `cases` ({[id]: {object, holder, home}}), `engine`
// (render/world-kit/vault-kit.js timeEngine), and on the userData of the group named
// `vault-moving` the handles sendHome(id, on) and setEngine({load, stopped}).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roomMaterials, chance, cylGeo } from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { createPeople } from '../world-kit/people.js';
import { VIOLET, hdr, signAtlas, signHeight, eraAtlas, ERA_LIGHT, stolenObject, stolenReady, loadStolen, timeEngine } from '../world-kit/vault-kit.js';
import { PLATFORMS, GALLERIES, GALLERY, CASES, CASE, ENGINE, STATIONS, COVER, RAILS, LANDING, CAUSEWAY, RING, COLLECTORS_SIGNS, DROP } from '../../worlds/vault.js';

const PI = Math.PI;
const COLD = 0xcfd8ff, CYAN = 0x8fe6ff;
/** How far off a case's thing is still drawn (metres from the camera). */
export const CASE_FAR = { high: 60, low: 38 };
/** Each station's own light. */
export const STATION_LIGHT = Object.freeze({ regulator: 0xb89cff, coolant: CYAN, anchor: 0xff6fb0 });

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low';
  const r = chance(6001);
  const signs = signAtlas(COLLECTORS_SIGNS), eras = eraAtlas();
  const mats = roomMaterials(['vaultfloor', 'vaultwall', 'glow']);
  mats.pool = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  mats.glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false });
  // (the rails' glass is unlit: lit glass at a grazing angle is a milky sheet across the whole drop)
  mats.rail = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false });
  mats.panel = new THREE.MeshBasicMaterial({ vertexColors: true, map: eras?.texture ?? null, fog: false });
  mats.sign = new THREE.MeshBasicMaterial({ vertexColors: true, map: signs?.texture ?? null, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const wb = createWorldBuilder(mats, { quality });
  const V = (k = 1) => hdr(VIOLET, k), lampsOut = [];
  const lamp = (x, y, z, color, power, range, extra = {}) => { const l = { x, y, z, color, power, range, ...extra }; lampsOut.push(l); return l; };
  const eraOf = (x, z) => GALLERIES.find((g) => Math.abs(x - g.centre[0]) < 19 && Math.abs(z - g.centre[1]) < 19) ?? null;

  // ── Small helpers ──────────────────────────────────────────────────────────────────────────────
  /** A box along an axis-aligned run from a to b: `t` across, `h` up, its foot at y. */
  const run = (key, ax, az, bx, bz, t, h, y, opt = {}) => {
    const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    if (len < 0.01) return;
    wb.box(key, alongX ? len : t, h, alongX ? t : len, (ax + bx) / 2, y, (az + bz) / 2, opt);
  };
  /** A line of light let into the floor along a polyline (any direction). */
  const floorLine = (pts, color, w = 0.07, lod = 'mid') => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len > 0.01) wb.block('glow', len + w, 0.012, w, { x: (ax + bx) / 2, y: 0.01, z: (az + bz) / 2, ry: Math.atan2(-(bz - az), bx - ax) }, { color, lod });
    }
  };
  /** A ring of light let into the floor. */
  const floorRing = (x, z, r0, r1, color, lod = 'mid', seg = low ? 28 : 56) => wb.add('glow', new THREE.RingGeometry(r0, r1, seg).rotateX(-PI / 2), { x, y: 0.014, z }, { color, lod });
  /** A pool of light on the floor: bright in the middle, nothing at its rim (drawn over the floor, added to it). */
  const pool = (x, z, rad, color, lod = 'mid', y = 0.02) => {
    const g = new THREE.CircleGeometry(rad, low ? 14 : 24).rotateX(-PI / 2), n = g.attributes.position.count, col = new Float32Array(n * 3);
    col[0] = color[0]; col[1] = color[1]; col[2] = color[2];
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    wb.add('pool', g, { x, y, z }, { lod });
  };
  /** A wash of light on the floor from the foot of something bright: full along a to b, gone `reach` metres away on the side of the point `toward`. */
  const wash = (ax, az, bx, bz, reach, color, toward, lod = 'mid', y = 0.018) => {
    const len = Math.hypot(bx - ax, bz - az);
    let nx = (bz - az) / len, nz = -(bx - ax) / len;
    if (nx * (toward[0] - ax) + nz * (toward[1] - az) < 0) { nx = -nx; nz = -nz; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([ax, y, az, bx, y, bz, bx + nx * reach, y, bz + nz * reach, ax + nx * reach, y, az + nz * reach], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([...color, ...color, 0, 0, 0, 0, 0, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    // wound so that it faces up, whichever way the run was given
    const up = (bx - ax) * (nz * reach) - (bz - az) * (nx * reach) < 0;
    g.setIndex(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    wb.add('pool', g, {}, { lod });
  };
  /** A flat picture standing at (x, y, z) (y its middle), w by h, facing (sin ry, 0, cos ry), showing the atlas's rect uv. */
  const picture = (key, x, y, z, ry, w, h, uv, color, lod = 'mid') => {
    const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv;
    if (uv) for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
    wb.add(key, g, { x, y, z, ry }, { color, lod });
  };

  // ── The decks: slabs of polished dark tile, worn pale where everything is walked and wheeled,
  // a keel under each and piers going down into the dark, a seam of light along every edge.
  const walked = [[[0, 1], [0, -64]], [[-33, -55], [33, -55]], [[-33, -121], [33, -121]], [[-33, -55], [-33, -121]], [[33, -55], [33, -121]],
    ...GALLERIES.map((g) => [g.at(-GALLERY.reach - 7, 0), g.at(GALLERY.depth - 6, 0)])];
  const toWalk = (x, z) => {
    let best = Infinity;
    for (const [[ax, az], [bx, bz]] of walked) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  const wear = (x, y, z) => {
    if (y < -0.01) return 0.7;
    const n = 0.5 + 0.25 * Math.sin(x * 0.37 + z * 0.21) + 0.25 * Math.sin(x * 0.11 - z * 0.29 + 1.7);
    const lane = Math.max(0, 1 - toWalk(x, z) / 2.6);
    return 0.82 + 0.2 * n + 0.42 * lane * lane * (0.6 + 0.4 * n);
  };
  for (const p of PLATFORMS) {
    const land = p.id === 'landing', x0 = land ? p.x0 - 0.5 : p.x0, x1 = land ? p.x1 + 0.5 : p.x1, z0 = land ? LANDING.z0 - 0.5 : p.z0, z1 = land ? 0.5 : p.z1;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, step = low ? 5 : 2;
    const segs = [Math.max(1, Math.round(w / step)), 1, Math.max(1, Math.round(d / step))];
    if (land) wb.box('vaultfloor', w, 1.2, d, cx, -1.42, cz, { color: [0.7, 0.7, 0.7] }); // (its floor is the room's own, a hand's breadth thick)
    else wb.box('vaultfloor', w, 1.4, d, cx, -1.4, cz, { segs, paint: wear });
    if (Math.min(w, d) > 10) {
      wb.box('vaultwall', w - 5, 5, d - 5, cx, -6.4, cz, { color: [0.5, 0.5, 0.56] });
      const n = Math.max(1, Math.round(Math.max(w, d) / 40));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) wb.box('vaultwall', 5, DROP + 60, 5, x0 + ((i + 0.5) * w) / n, -6.4 - DROP - 60, z0 + ((j + 0.5) * d) / n, { color: [0.4, 0.4, 0.46] });
    }
    const c = V(1.9);
    run('glow', x0, z0 - 0.02, x1, z0 - 0.02, 0.05, 0.07, -0.5, { color: c });
    run('glow', x0, z1 + 0.02, x1, z1 + 0.02, 0.05, 0.07, -0.5, { color: c });
    run('glow', x0 - 0.02, z0, x0 - 0.02, z1, 0.05, 0.07, -0.5, { color: c });
    run('glow', x1 + 0.02, z0, x1 + 0.02, z1, 0.05, 0.07, -0.5, { color: c });
  }

  // ── The rails: a dark top bar with a line of light under it, glass below, a post every few metres.
  for (const line of RAILS) for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az);
    run('vaultwall', ax, az, bx, bz, 0.09, 0.07, 1.04, { color: [0.6, 0.62, 0.7] });
    run('glow', ax, az, bx, bz, 0.035, 0.025, 1.0, { color: V(1.5) });
    run('rail', ax, az, bx, bz, 0.02, 0.9, 0.1, { color: [0.035, 0.045, 0.1], lod: 'mid' });
    const n = Math.max(1, Math.round(len / (low ? 6 : 3)));
    for (let k = 0; k <= n; k++) wb.box('vaultwall', 0.07, 1.06, 0.07, ax + ((bx - ax) * k) / n, 0, az + ((bz - az) * k) / n, { color: [0.6, 0.62, 0.7], lod: 'mid' });
  }

  // ── Cover: barriers, the Collectors' crates, pylons and masts with their lamps, housings, tanks.
  const scuff = (y0) => (x, y) => (y - y0 < 0.25 ? 0.72 : 1);
  for (const c of COVER) {
    const g = eraOf(c.x, c.z), seam = g ? hdr(ERA_LIGHT[g.id], 1.5) : V(1.6);
    if (c.kind === 'barrier' || c.kind === 'block') {
      wb.box('vaultwall', c.w, c.h, c.d, c.x, 0, c.z, { color: [0.8, 0.82, 0.92], paint: scuff(0), lod: 'mid' });
      wb.box('glow', c.w + 0.03, 0.035, c.d + 0.03, c.x, c.h - 0.2, c.z, { color: seam, lod: 'mid' });
      wb.box('vaultwall', c.w + 0.1, 0.07, c.d + 0.1, c.x, c.h, c.z, { color: [0.5, 0.5, 0.58], lod: 'mid' });
    } else if (c.kind === 'crates') {
      // three of their crates: two side by side, one across them, each with its lock of light
      const s = c.w / 2;
      for (const [dx, y, ry] of [[-s / 2, 0, 0], [s / 2, 0, 0], [0, 0.8, PI / 2 + (r() - 0.5) * 0.3]]) {
        wb.box('vaultwall', s - 0.06, 0.78, c.d - 0.1, c.x + dx, y, c.z, { ry, color: [0.62, 0.62, 0.7], paint: scuff(y), lod: 'mid' });
        wb.box('glow', s - 0.04, 0.02, c.d - 0.08, c.x + dx, y + 0.52, c.z, { ry, color: V(1.3), lod: 'mid' });
        wb.box('glow', 0.16, 0.2, c.d - 0.06, c.x + dx, y + 0.3, c.z, { ry, color: V(2.4), lod: 'mid' });
      }
    } else if (c.kind === 'pylon') {
      wb.box('vaultwall', c.w, c.h, c.d, c.x, 0, c.z, { color: [0.85, 0.86, 0.95], paint: scuff(0) });
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) wb.box('glow', dx ? 0.03 : 0.1, c.h - 1.2, dz ? 0.03 : 0.1, c.x + dx * (c.w / 2 + 0.005), 0.6, c.z + dz * (c.d / 2 + 0.005), { color: V(1.7) });
      if (c.h > 8) { // the ring's corner pylons carry a cold lamp
        wb.box('glow', c.w + 0.5, 0.1, c.d + 0.5, c.x, 6.2, c.z, { color: hdr(COLD, 2.4) });
        lamp(c.x - Math.sign(c.x) * 1.6, 6, c.z, COLD, 300, 17);
        pool(c.x - Math.sign(c.x) * 1.4, c.z, 6.5, hdr(COLD, 0.1));
      }
    } else if (c.kind === 'mast') {
      const sx = -Math.sign(c.x);
      wb.box('vaultwall', 0.3, c.h, 0.3, c.x, 0, c.z, { color: [0.7, 0.72, 0.82] });
      wb.box('vaultwall', 1.5, 0.12, 0.22, c.x + sx * 0.7, c.h - 0.2, c.z, { color: [0.7, 0.72, 0.82] });
      wb.box('glow', 1.1, 0.05, 0.16, c.x + sx * 0.8, c.h - 0.27, c.z, { color: hdr(COLD, 2.6) });
      // (one of them is failing: it flickers)
      lamp(c.x + sx * 1.0, c.h - 0.5, c.z, COLD, 135, 10, c.x < 0 && c.z === -31 ? { flicker: 0.5 } : {});
      pool(c.x + sx * 1.4, c.z, 3.6, hdr(COLD, 0.16));
    } else if (c.kind === 'tank') {
      wb.add('vaultwall', cylGeo(c.w / 2, c.w / 2, c.h, low ? 10 : 18, 4), { x: c.x, y: c.h / 2, z: c.z }, { color: [0.8, 0.84, 0.95], lod: 'mid' });
      wb.add('glow', cylGeo(c.w / 2 + 0.02, c.w / 2 + 0.02, 0.06, low ? 10 : 18, 1, true), { x: c.x, y: c.h - 0.35, z: c.z }, { color: hdr(CYAN, 1.8), lod: 'mid' });
      wb.add('vaultwall', cylGeo(c.w / 2 - 0.25, c.w / 2, 0.2, low ? 10 : 18, 4), { x: c.x, y: c.h + 0.1, z: c.z }, { color: [0.5, 0.52, 0.6], lod: 'mid' });
      // its pipe to the engine's foot, along the floor
      wb.rod('vaultwall', [c.x, 0.22, c.z], [c.x * 0.2, 0.22, ENGINE.centre[1] + (c.z - ENGINE.centre[1]) * 0.2], 0.16, { color: [0.6, 0.64, 0.74], lod: 'mid' });
      pool(c.x, c.z, 3.2, hdr(CYAN, 0.12));
    }
  }

  // ── The landing: the gantry over it (its beams carry the lamps), the portal's wall trimmed in light.
  {
    const L = LANDING, y = L.h - 0.28, c = [0.75, 0.77, 0.86], zm = (L.z0 + L.z1) / 2;
    for (const x of [L.x0 - 0.2, L.x1 + 0.2]) { wb.box('vaultwall', 1.0, 0.56, L.z1 - L.z0 + 1.5, x, y, zm, { color: c }); wb.box('glow', 0.05, 0.05, L.z1 - L.z0, x - Math.sign(x) * 0.52, y + 0.04, zm, { color: V(1.6) }); }
    wb.box('vaultwall', L.x1 - L.x0 + 1.4, 0.56, 1.0, 0, y, L.z0 - 0.2, { color: c });
    wb.box('glow', L.x1 - L.x0, 0.05, 0.05, 0, y + 0.04, L.z0 + 0.32, { color: V(1.6) });
    wb.box('vaultwall', L.x1 - L.x0 + 0.4, 0.3, 0.5, 0, y + 0.1, zm, { color: c });
    // (the landing's two lamps are the world's, not the room's: a room's lamp hangs a cone of dusty air under it, and there is no dust here)
    for (const x of [-5.5, 5.5]) { wb.box('glow', 1.8, 0.06, 0.34, x, y + 0.03, zm, { color: hdr(COLD, 2.6) }); pool(x, zm, 5.5, hdr(COLD, 0.14)); lamp(x, L.h - 0.8, zm, COLD, 300, 13); }
    // the wall the portal stands in: lines of light up either side of the arch and across over it, a fin either side
    for (const x of [-2.5, 2.5]) wb.box('glow', 0.06, 5.0, 0.03, x, 0.25, -0.03, { color: V(1.8), lod: 'mid' });
    wb.box('glow', 5.06, 0.06, 0.03, 0, 5.25, -0.03, { color: V(1.8), lod: 'mid' });
    for (const x of [-7.4, 7.4]) wb.box('vaultwall', 1.2, L.h, 0.5, x, 0, -0.3, { color: [0.7, 0.72, 0.8], lod: 'mid' });
    // where arrivals stand: a ring let into the floor, and two lines leading out of it to the causeway
    floorRing(room.spawn.x, room.spawn.z, 2.1, 2.17, V(1.3));
    floorLine([[-1.2, -5.4], [-1.2, L.z0 - 0.5]], V(0.8)); floorLine([[1.2, -5.4], [1.2, L.z0 - 0.5]], V(0.8));
  }
  // ── The causeway: the two lines go on down its middle to the hall; a gantry where it meets the ring.
  {
    const Cw = CAUSEWAY;
    floorLine([[-1.2, Cw.z1 - 0.5], [-1.2, RING.z1 - 14]], V(0.8)); floorLine([[1.2, Cw.z1 - 0.5], [1.2, RING.z1 - 14]], V(0.8));
    wb.box('vaultwall', 13.2, 0.5, 0.6, 0, 6.0, -46.4, { color: [0.75, 0.77, 0.86] });
    wb.box('glow', 12.4, 0.04, 0.05, 0, 5.98, -46.08, { color: V(1.6) });
  }
  // ── The ring: a line round the service ways, and the warm lines the galleries send to the engine.
  floorLine([[-33, -55], [33, -55], [33, -121], [-33, -121], [-33, -55]], V(0.55));
  for (const g of GALLERIES) {
    const c = hdr(ERA_LIGHT[g.id], 1.25), [cx, cz] = g.centre, [ex, ez] = ENGINE.centre, k = ENGINE.r - 1.4;
    if (g.u[0]) { // a western or eastern gallery: along its bridge, round the way, in at the hall's side door
      const s = Math.sign(cx), off = cz > ez ? 0.6 : -0.6, wx = s * (cz > ez ? 34 : 32);
      floorLine([[cx - s * 3.7, cz], [wx, cz], [wx, ez + off], [s * k, ez + off]], c, 0.09);
    } else floorLine([[cx, cz + 3.7], [ex, ez - k]], c, 0.09);
  }

  // ── Walls: the engine hall's and the galleries', from the world's own solids.
  for (const s of room.world.def.solids) {
    const hall = s.what === 'engine hall wall', gal = /^gallery wall/.test(s.what);
    if (!hall && !gal) continue;
    const alongX = s.w >= s.d;
    wb.box('vaultwall', s.w, s.h, s.d, s.x, 0, s.z, { paint: (x, y) => (y < 0.3 ? 0.7 : y < 1.2 ? 0.9 : 1) });
    wb.box('vaultwall', s.w + 0.16, 0.22, s.d + 0.16, s.x, s.h, s.z, { color: [0.55, 0.56, 0.64] });
    wb.box('glow', s.w + 0.03, 0.05, s.d + 0.03, s.x, s.h - 0.42, s.z, { color: V(hall ? 1.9 : 1.4) });
    if (!hall) continue;
    // buttresses outside, every few metres, a second line of light at the height of a head, and the top line's light on the floor
    const [ex, ez] = ENGINE.centre, out = alongX ? Math.sign(s.z - ez) : Math.sign(s.x - ex), len = alongX ? s.w : s.d, n = Math.round(len / 5.5);
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + ((i + 0.5) * len) / n;
      if (alongX) wb.box('vaultwall', 0.7, s.h - 0.6, 0.9, s.x + t, 0, s.z + out * (s.d / 2 + 0.4), { color: [0.7, 0.72, 0.82], lod: 'mid' });
      else wb.box('vaultwall', 0.9, s.h - 0.6, 0.7, s.x + out * (s.w / 2 + 0.4), 0, s.z + t, { color: [0.7, 0.72, 0.82], lod: 'mid' });
    }
    wb.box('glow', s.w + 0.03, 0.03, s.d + 0.03, s.x, 2.1, s.z, { color: V(0.9), lod: 'mid' });
    // inside, a slot of light every few metres
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + ((i + 0.5) * len) / n;
      if (alongX) wb.box('glow', 0.07, 4.6, 0.03, s.x + t, 2.6, s.z - out * (s.d / 2 + 0.012), { color: V(0.7), lod: 'mid' });
      else wb.box('glow', 0.03, 4.6, 0.07, s.x - out * (s.w / 2 + 0.012), 2.6, s.z + t, { color: V(0.7), lod: 'mid' });
    }
    for (const k of [-1, 1]) {
      if (alongX) wash(s.x - s.w / 2, s.z + k * s.d / 2, s.x + s.w / 2, s.z + k * s.d / 2, 2.8, V(0.16), [s.x, s.z + k * 9]);
      else wash(s.x + k * s.w / 2, s.z - s.d / 2, s.x + k * s.w / 2, s.z + s.d / 2, 2.8, V(0.16), [s.x + k * 9, s.z]);
    }
  }
  // the hall's four doors: a lintel over each with the hall's name on it, light round the opening, a lamp outside
  for (const d of ENGINE.doors) {
    const h1 = ENGINE.hall / 2 + ENGINE.wall / 2, [ex, ez] = ENGINE.centre, ns = d.id === 'south' || d.id === 'north';
    const sx = d.id === 'west' ? -1 : d.id === 'east' ? 1 : 0, sz = d.id === 'north' ? -1 : d.id === 'south' ? 1 : 0, x = ex + sx * h1, z = ez + sz * h1;
    wb.box('vaultwall', ns ? ENGINE.door + 0.02 : ENGINE.wall, ENGINE.wallH - 5.6, ns ? ENGINE.wall : ENGINE.door + 0.02, x, 5.6, z, { color: [0.86, 0.87, 0.96] });
    // light round the opening on both of the wall's faces
    for (const f of [-1, 1]) {
      const fx = x + sx * f * (ENGINE.wall / 2 + 0.02), fz = z + sz * f * (ENGINE.wall / 2 + 0.02);
      wb.box('glow', ns ? ENGINE.door : 0.05, 0.06, ns ? 0.05 : ENGINE.door, fx, 5.54, fz, { color: V(2.0) });
      for (const k of [-1, 1]) wb.box('glow', 0.06, 5.54, 0.06, fx + (ns ? k * (ENGINE.door / 2 + 0.03) : 0), 0, fz + (ns ? 0 : k * (ENGINE.door / 2 + 0.03)), { color: V(1.6), lod: 'mid' });
    }
    lamp(x + sx * 2.4, 4.8, z + sz * 2.4, VIOLET, 170, 11);
  }

  // ── Worn paint: slanting bars across every threshold (the hall's doors, each bridge's two ends,
  // the causeway's), dull yellow, scuffed thin where the traffic goes and gone altogether in places.
  {
    const bars = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.62), ry = Math.atan2(-(bz - az), bx - ax);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, mid = Math.abs(t - 0.5) * 2, k = 0.35 + 0.65 * mid;
        if (r() > 0.25 + 0.7 * mid) continue; // worn away, most of all in the middle
        wb.block('glow', 0.2, 0.006, 0.62, { x: ax + (bx - ax) * t, y: 0.004, z: az + (bz - az) * t, ry: ry + 0.7 }, { color: [0.3 * k, 0.22 * k, 0.05 * k], lod: 'mid' });
      }
    };
    const h1 = ENGINE.hall / 2 + ENGINE.wall + 0.7, [ex, ez] = ENGINE.centre, dh = ENGINE.door / 2;
    bars(ex - dh, ez + h1, ex + dh, ez + h1); bars(ex - dh, ez - h1, ex + dh, ez - h1); bars(ex - h1, ez - dh, ex - h1, ez + dh); bars(ex + h1, ez - dh, ex + h1, ez + dh);
    bars(CAUSEWAY.x0 + 0.8, CAUSEWAY.z1 - 0.6, CAUSEWAY.x1 - 0.8, CAUSEWAY.z1 - 0.6); bars(CAUSEWAY.x0 + 0.8, CAUSEWAY.z0 + 0.4, CAUSEWAY.x1 - 0.8, CAUSEWAY.z0 + 0.4);
    for (const g of GALLERIES) for (const a of [-GALLERY.reach + 0.5, -0.6]) { const [ax, az] = g.at(a, -GALLERY.door / 2), [bx, bz] = g.at(a, GALLERY.door / 2); bars(ax, az, bx, bz); }
  }

  // ── The engine hall's floor, the engine's foot and column, its stations.
  {
    const [ex, ez] = ENGINE.centre, seg8 = 8;
    pool(ex, ez, 22, V(0.34), 'far');
    floorRing(ex, ez, 9.9, 10.0, V(1.4), 'far'); floorRing(ex, ez, 21.4, 21.48, V(0.8));
    // the foot (eight-sided, as it stops a walker), a second tier, the column tapering to its collar and cap
    const oct = (r0, r1, h, y, color) => wb.add('vaultwall', cylGeo(r0, r1, h, seg8, 4, false).rotateY(PI / 8), { x: ex, y: y + h / 2, z: ez }, { color });
    oct(4.75, 4.98, 1.4, 0, [0.8, 0.82, 0.92]); oct(3.9, 4.1, 1.2, 1.4, [0.7, 0.72, 0.82]);
    oct(2.15, 3.25, 15, 2.6, [0.9, 0.92, 1.0]); oct(2.7, 2.3, 0.7, 17.4, [0.6, 0.62, 0.72]); oct(0.7, 2.2, 3.1, 18.1, [0.75, 0.77, 0.88]);
    wb.add('glow', cylGeo(4.99, 4.99, 0.06, seg8, 1, true).rotateY(PI / 8), { x: ex, y: 1.2, z: ez }, { color: V(2.0) });
    wb.add('glow', cylGeo(4.11, 4.11, 0.05, seg8, 1, true).rotateY(PI / 8), { x: ex, y: 2.4, z: ez }, { color: V(1.6) });
    wb.add('glow', cylGeo(0.72, 0.72, 0.5, 12, 1, true), { x: ex, y: 21.1, z: ez }, { color: V(4) });
    // seams of light up the column, and the brackets that carry the two anchors' pivots
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; wb.rod('glow', [ex + Math.cos(a) * 3.0, 2.7, ez + Math.sin(a) * 3.0], [ex + Math.cos(a) * 2.0, 17.5, ez + Math.sin(a) * 2.0], 0.035, { color: V(i % 2 ? 1.2 : 2.2), seg: 4 }); }
    const apo = (y) => (3.25 - ((y - 2.6) / 15) * 1.1) * Math.cos(PI / 8);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2, cx = Math.sin(a), cz = Math.cos(a);
      wb.beam('glow', [ex + cx * (apo(4) + 0.015), 4, ez + cz * (apo(4) + 0.015)], [ex + cx * (apo(16.4) + 0.015), 16.4, ez + cz * (apo(16.4) + 0.015)], 1.0, 0.03, { color: V(1.25) });
      for (let y = 4.4; y < 16.4; y += 0.85) wb.block('vaultwall', 1.16, 0.2, 0.16, { x: ex + cx * (apo(y) + 0.05), y, z: ez + cz * (apo(y) + 0.05), ry: a }, { color: [0.7, 0.72, 0.84], lod: 'mid' });
    }
    for (const s of [-1, 1]) { wb.box('vaultwall', 0.5, 0.5, 4.2, ex, 7.2, ez + s * 4.6, { color: [0.6, 0.62, 0.72] }); wb.box('vaultwall', 0.9, 0.9, 0.5, ex, 7.0, ez + s * 6.55, { color: [0.6, 0.62, 0.72] }); }
    lamp(ex, 9, ez + 5.2, VIOLET, 900, 34, { reach: 16, engine: true });
    lamp(ex, 9, ez - 5.2, VIOLET, 900, 34, { reach: 16, engine: true });
    // the three stations: a console with a lit top, its name over it, a line in the floor to the engine
    for (const q of STATIONS) {
      const c = hdr(STATION_LIGHT[q.id], 2.0), [ox, oz] = q.out;
      wb.box('vaultwall', q.w, q.h - 0.2, q.d, q.x, 0, q.z, { ry: q.ry, color: [0.85, 0.87, 0.97], paint: scuff(0), lod: 'mid' });
      wb.block('vaultwall', q.w + 0.08, 0.1, q.d + 0.12, { x: q.x, y: q.h - 0.12, z: q.z, ry: q.ry, rx: 0.22, order: 'YXZ' }, { color: [0.5, 0.52, 0.6], lod: 'mid' });
      wb.block('glow', q.w - 0.35, 0.03, q.d - 0.3, { x: q.x, y: q.h - 0.05, z: q.z, ry: q.ry, rx: 0.22, order: 'YXZ' }, { color: c, lod: 'mid' });
      wb.box('glow', q.w + 0.03, 0.03, q.d + 0.03, q.x, 0.5, q.z, { ry: q.ry, color: c, lod: 'mid' });
      // two thin posts behind the console carry its name
      for (const k of [-1, 1]) wb.box('vaultwall', 0.05, 2.75, 0.05, q.x - ox * 0.3 + oz * k * 1.0, 0, q.z - oz * 0.3 - ox * k * 1.0, { color: [0.6, 0.62, 0.7], lod: 'mid' });
      floorLine([[q.x - ox * 0.7, q.z - oz * 0.7], [ex + ox * 5.2, ez + oz * 5.2]], c.map((v) => v * 0.6), 0.06);
      floorRing(q.stand[0], q.stand[1], 0.7, 0.75, c);
      lamp(q.x + ox * 0.5, 1.9, q.z + oz * 0.5, STATION_LIGHT[q.id], 60, 5.5);
      pool(q.stand[0], q.stand[1], 2.2, c.map((v) => v * 0.09));
    }
  }

  // ── The galleries.
  const G = GALLERY;
  for (const g of GALLERIES) {
    const era = ERA_LIGHT[g.id], c = hdr(era, 1.5), face = Math.atan2(-g.u[0], -g.u[1]); // facing the way out
    const box = (key, a0, a1, b0, b1, h, y, opt) => { const q = g.rect(a0, a1, b0, b1); wb.box(key, q.w, h, q.d, q.x, y, q.z, opt); };
    // the door: a lintel over it with the gallery's number and name, light round the opening
    box('vaultwall', 0, G.wall, -G.door / 2, G.door / 2, G.h - 5.2, 5.2, { color: [0.86, 0.87, 0.96] });
    for (const a of [-0.03, G.wall + 0.03]) {
      box('glow', a - 0.025, a + 0.025, -G.door / 2, G.door / 2, 0.06, 5.14, { color: c });
      for (const k of [-1, 1]) box('glow', a - 0.03, a + 0.03, k * (G.door / 2 + 0.03) - 0.03, k * (G.door / 2 + 0.03) + 0.03, 5.14, 0, { color: V(1.5), lod: 'mid' });
    }
    // its side walls: a slot of light under each rib, a line of the era's light along their feet
    for (const k of [-1, 1]) {
      const b = k * (G.width / 2 - G.wall - 0.02);
      for (let a = 3; a < G.depth - 2; a += 6) box('glow', a - 0.04, a + 0.04, b - 0.015, b + 0.015, 5.6, 1.2, { color: V(0.85), lod: 'mid' });
      box('glow', G.wall, G.depth - G.wall, b - 0.02, b + 0.02, 0.04, 0.1, { color: hdr(era, 0.9), lod: 'mid' });
      { const [ax, az] = g.at(G.wall, b), [bx, bz] = g.at(G.depth - G.wall, b); wash(ax, az, bx, bz, 2.2, hdr(era, 0.1), g.centre); }
    }
    // ribs across overhead: the light from above comes down between them in bars
    for (let a = 3; a < G.depth; a += 6) box('vaultwall', a - 0.35, a + 0.35, -G.width / 2, G.width / 2, 0.6, G.h - 0.1, { color: [0.6, 0.62, 0.7] });
    // the lit wall: the era in one long bright picture, framed, its light lying on the floor before it
    const [px, pz] = g.at(G.depth - G.wall - 0.04, 0), PW = 21, PH = 5.25, A = G.depth - G.wall;
    picture('panel', px, 4.1, pz, face, PW, PH, eras?.uv(g.id) ?? null, eras ? [1.15, 1.15, 1.15] : hdr(era, 0.5), 'far');
    box('vaultwall', A - 0.14, A, -PW / 2 - 0.3, PW / 2 + 0.3, 0.3, 4.1 + PH / 2, { color: [0.4, 0.4, 0.46], lod: 'mid' });
    box('vaultwall', A - 0.14, A, -PW / 2 - 0.3, PW / 2 + 0.3, 0.3, 4.1 - PH / 2 - 0.3, { color: [0.4, 0.4, 0.46], lod: 'mid' });
    box('glow', A - 0.16, A, -PW / 2, PW / 2, 0.04, 4.1 - PH / 2 - 0.36, { color: c, lod: 'mid' });
    { const [ax, az] = g.at(A, -PW / 2), [bx, bz] = g.at(A, PW / 2); wash(ax, az, bx, bz, 9, hdr(era, 0.3), g.centre); }
    { const [lx, lz] = g.at(G.depth - 7, 0); lamp(lx, 4.2, lz, era, 430, 17); }
    // the floor: a ring at its middle in the era's light; a violet lamp inside the door
    floorRing(g.centre[0], g.centre[1], 3.6, 3.68, hdr(era, 1.1));
    { const [lx, lz] = g.at(2.6, 0); lamp(lx, 4.6, lz, VIOLET, 150, 10); }
  }

  // ── The cases: a pedestal on its return plinth (a ring of the era's light in the floor), the
  // glass with the room's lights caught on it, a lamp let down from the rib overhead.
  for (const c of CASES) {
    const era = ERA_LIGHT[c.gallery], col = hdr(era, 1.8), foot = c.tall ? CASE.tallFoot : CASE.foot, glass = c.tall ? CASE.tallGlass : CASE.glass, gw = CASE.w - 0.16;
    wb.box('vaultwall', CASE.w, foot, CASE.w, c.x, 0, c.z, { color: [0.6, 0.62, 0.72], paint: scuff(0), lod: 'mid' });
    wb.box('glow', CASE.w + 0.03, 0.03, CASE.w + 0.03, c.x, foot - 0.09, c.z, { color: col, lod: 'mid' });
    wb.box('glass', gw, glass, gw, c.x, foot, c.z, { color: [0.75, 0.85, 1.0], lod: 'mid' });
    wb.box('vaultwall', CASE.w - 0.06, 0.07, CASE.w - 0.06, c.x, foot + glass, c.z, { color: [0.45, 0.46, 0.54], lod: 'mid' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wb.box('vaultwall', 0.03, glass, 0.03, c.x + sx * gw / 2, foot, c.z + sz * gw / 2, { color: [1.3, 1.34, 1.5], lod: 'mid' });
    wb.box('glow', gw + 0.02, 0.012, gw + 0.02, c.x, foot + glass - 0.02, c.z, { color: col.map((v) => v * 0.5), lod: 'mid' });
    // a glint slanting down each pane
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2, g = new THREE.PlaneGeometry(0.07, glass * 0.82), p = g.attributes.position, colr = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) { const v = 0.07 * (0.5 + p.getY(k) / (glass * 0.82)); p.setX(k, p.getX(k) + p.getY(k) * 0.28 + 0.2); colr[k * 3] = v * 0.8; colr[k * 3 + 1] = v * 0.9; colr[k * 3 + 2] = v; }
      g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      wb.add('pool', g, { x: c.x + Math.sin(a) * (gw / 2 + 0.006), y: foot + glass / 2, z: c.z + Math.cos(a) * (gw / 2 + 0.006), ry: a }, { lod: 'mid' });
    }
    wb.block('vaultwall', CASE.label.w, CASE.label.h, 0.03, { x: c.label.at[0], y: c.label.at[1], z: c.label.at[2], ry: c.label.ry, rx: -CASE.label.tilt, order: 'YXZ' }, { color: [0.4, 0.42, 0.5], lod: 'mid' });
    wb.block('glow', CASE.label.w, 0.012, 0.034, { x: c.label.at[0], y: c.label.at[1] - CASE.label.h * 0.42, z: c.label.at[2], ry: c.label.ry, rx: -CASE.label.tilt, order: 'YXZ' }, { color: col.map((v) => v * 0.6), lod: 'mid' });
    floorRing(c.x, c.z, CASE.ring, CASE.ring + 0.08, col);
    floorRing(c.x, c.z, CASE.ring - 0.5, CASE.ring - 0.47, col.map((v) => v * 0.5));
    pool(c.x, c.z, 3.4, hdr(era, 0.2));
    wb.box('vaultwall', 0.04, GALLERY.h - CASE.lamp - 0.3, 0.04, c.x, CASE.lamp + 0.3, c.z, { color: [0.5, 0.5, 0.56], lod: 'mid' });
    wb.add('vaultwall', cylGeo(0.07, 0.3, 0.3, 12, 2), { x: c.x, y: CASE.lamp + 0.3, z: c.z }, { color: [0.4, 0.4, 0.46], lod: 'mid' });
    wb.add('glow', new THREE.CircleGeometry(0.26, 12).rotateX(PI / 2), { x: c.x, y: CASE.lamp + 0.14, z: c.z }, { color: hdr(era, 3), lod: 'mid' });
    lamp(c.x, CASE.lamp, c.z, era, 240, 8.5);
  }

  // ── The signs, in the Collectors' lettering: a dark plate, the letters alight on it.
  COLLECTORS_SIGNS.forEach((s, i) => {
    const [x, top, z] = s.at, h = signHeight(s.w), nx = Math.sin(s.ry), nz = Math.cos(s.ry), y = top - h / 2;
    if (s.flat) { // let into the floor: lying face up, its top away from where it is read from
      if (!signs) return;
      const g = new THREE.PlaneGeometry(s.w, h), a = g.attributes.uv, uv = signs.uv(i);
      for (let k = 0; k < a.count; k++) a.setXY(k, uv[0] + a.getX(k) * (uv[2] - uv[0]), uv[1] + a.getY(k) * (uv[3] - uv[1]));
      wb.add('sign', g.rotateX(-PI / 2), { x, y: top, z, ry: s.ry }, { color: [0.75, 0.75, 0.75], lod: 'mid' });
      return;
    }
    wb.box('vaultwall', s.w + 0.3, h + 0.16, 0.08, x - nx * 0.05, y - h / 2 - 0.08, z - nz * 0.05, { ry: s.ry, color: [0.32, 0.32, 0.4], lod: 'mid' });
    if (signs) picture('sign', x, y, z, s.ry, s.w, h, signs.uv(i), [1.7, 1.7, 1.7]);
    else wb.block('glow', s.w * 0.7, 0.03, 0.02, { x, y: y - h * 0.3, z, ry: s.ry }, { color: V(1.2), lod: 'mid' });
  });

  const lod = wb.build('vault-world');
  const basic = new Set([mats.glow, mats.pool, mats.sign, mats.panel, mats.rail]);
  for (const m of lod.meshes) {
    if (basic.has(m.material)) m.frustumCulled = true; // (still things, with true bounds: culled like the rest)
    if (m.material !== mats.vaultfloor && m.material !== mats.vaultwall) m.userData.noShadow = true;
    if (m.material === mats.pool) m.renderOrder = 1;
    if (m.material === mats.glass || m.material === mats.sign || m.material === mats.rail) m.renderOrder = 2;
  }
  scene.add(lod.group);

  // ── Beyond the decks: the rest of the city (far towers, a few lit), the rift's halo over the
  // engine, the stars. Each is one draw.
  const extras = [];
  {
    const list = [], n = low ? 26 : 50;
    for (let i = 0; i < n; i++) {
      const a = r() * PI * 2, d = 330 + r() * 780, w = 22 + r() * 56, h = 150 + r() * 520, x = Math.cos(a) * d, z = -88 + Math.sin(a) * d;
      const tone = 0.006 + 0.01 * r() + 0.01 * (d / 1100);
      const dp = w * (0.6 + r() * 0.6);
      list.push(paintGeo(new THREE.BoxGeometry(w, h, dp).translate(x, h / 2 - 240, z), [tone * 0.8, tone * 0.72, tone * 1.5]));
      // a seam of light up the face that looks this way, and a few lit floors
      const fx = x - Math.cos(a) * (w / 2 + 0.8), fz = z - Math.sin(a) * (w / 2 + 0.8);
      if (r() < 0.75) list.push(paintGeo(new THREE.BoxGeometry(1.6, h * (0.4 + r() * 0.5), 1.6).translate(fx, h * 0.45 - 240 + r() * 60, fz), V(0.5 + r() * 0.5)));
      for (let k = 0; k < 3; k++) if (r() < 0.6) list.push(paintGeo(new THREE.BoxGeometry(w + 0.4, 0.9, dp + 0.4).translate(x, -240 + h * (0.2 + r() * 0.75), z), r() < 0.3 ? hdr(COLD, 0.3) : V(0.28)));
    }
    const flatList = list.map((g) => g.toNonIndexed());
    const city = new THREE.Mesh(mergeGeometries(flatList, false), mats.glow);
    for (const g of [...list, ...flatList]) g.dispose();
    city.name = 'vault-city'; city.frustumCulled = false; city.userData.noShadow = true;
    extras.push(city);
  }
  const haloMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const halo = (() => {
    const g = new THREE.RingGeometry(46, 190, low ? 64 : 128, 4).rotateX(-PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rad = Math.hypot(x, z), a = Math.atan2(z, x), u = (rad - 46) / 144;
      const streak = 0.55 + 0.45 * Math.sin(a * 9 + Math.sin(a * 3) * 2) * Math.sin(a * 23 + 1.3), k = (1 - u) ** 2.4 * (0.35 + 0.65 * Math.max(0, streak)) * (u < 0.04 ? u / 0.04 : 1);
      col[i * 3] = 0.6 * k; col[i * 3 + 1] = 0.4 * k; col[i * 3 + 2] = 1.25 * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, haloMat);
    m.name = 'vault-rift'; m.position.set(ENGINE.centre[0], 330, ENGINE.centre[1]); m.frustumCulled = false; m.userData.noShadow = true; m.renderOrder = -0.5;
    return m;
  })();
  extras.push(halo);
  const starMat = new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true });
  const stars = (() => {
    const n = low ? 380 : 950, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * PI * 2, y = 0.06 + r() ** 0.8 * 0.94, q = Math.sqrt(1 - y * y), k = 0.25 + r() ** 3 * 1.3;
      pos[i * 3] = Math.cos(a) * q * 1420; pos[i * 3 + 1] = y * 1420; pos[i * 3 + 2] = Math.sin(a) * q * 1420;
      col[i * 3] = 0.75 * k; col[i * 3 + 1] = 0.8 * k; col[i * 3 + 2] = 1.0 * k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, starMat);
    p.name = 'vault-stars'; p.frustumCulled = false; p.renderOrder = -0.8; p.userData.noShadow = true;
    p.onBeforeRender = (_r, _s, cam) => { p.position.copy(cam.position); p.updateMatrixWorld(); };
    return p;
  })();
  extras.push(stars);
  for (const e of extras) scene.add(e);

  // ── What moves, and what the mission takes hold of: the engine, and the things under glass.
  const moving = new THREE.Group();
  moving.name = 'vault-moving';
  const engine = timeEngine({ quality });
  engine.group.position.set(ENGINE.centre[0], 0, ENGINE.centre[1]);
  moving.add(engine.group);
  const riserMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.5, metalness: 0.6 }), riserGeo = new THREE.CylinderGeometry(1, 1.06, 1, low ? 10 : 20).translate(0, 0.5, 0);
  const cases = {}, models = [];
  for (const c of CASES) {
    const holder = new THREE.Group(), object = new THREE.Group();
    holder.name = `case-${c.id}`; object.name = `thing-${c.id}`;
    holder.position.set(c.x, c.tall ? CASE.tallFoot : CASE.foot, c.z);
    holder.rotation.y = c.yaw;
    holder.add(object); moving.add(holder);
    cases[c.id] = { id: c.id, object, holder, home: false };
  }
  let gone = false;
  const fill = () => {
    if (gone) return;
    for (const c of CASES) {
      const m = stolenObject(c.object), glass = c.tall ? CASE.tallGlass : CASE.glass;
      models.push(m);
      // a riser brings it to the eye, a little under the middle of the glass
      const lift = Math.max(0.04, Math.min(0.55, glass * 0.44 - m.size.y / 2)), rad = Math.max(0.12, Math.min(0.46, Math.max(m.size.x, m.size.z) * 0.6));
      const riser = new THREE.Mesh(riserGeo, riserMat);
      riser.scale.set(rad, lift, rad); riser.userData.noCast = true;
      m.object3D.position.y = lift;
      cases[c.id].object.add(riser, m.object3D);
    }
  };
  if (stolenReady()) fill(); else loadStolen().then(fill, (err) => console.warn?.('vault: the cases stay empty:', err));
  moving.userData.sendHome = (id, on = true) => {
    const k = cases[id];
    if (!k) throw new Error(`no case ${id}`);
    k.home = !!on; k.object.visible = !on;
  };
  moving.userData.setEngine = (o) => engine.set(o);
  moving.userData.cases = cases; moving.userData.engine = engine;
  scene.add(moving);

  const people = createPeople([], { ground: room.world.ground, quality });
  scene.add(people.group);
  const engineLamps = lampsOut.filter((l) => l.engine), far2 = CASE_FAR[low ? 'low' : 'high'] ** 2;
  return {
    group: lod.group, lod, people, lamps: lampsOut, cases, engine, moving,
    update(t, camera) {
      engine.update(t);
      // the hall's own light beats with the tick, and burns hotter as the engine is loaded
      const k = engine.stopped ? 0.2 : (0.82 + 0.3 * engine.beat) * (1 + 0.5 * engine.load);
      for (const l of engineLamps) l.power = 900 * k;
      halo.rotation.y = t * 0.012;
      haloMat.opacity = engine.stopped ? 0.35 : 1;
      if (!camera) return;
      lod.update(camera);
      const p = camera.position;
      for (const c of CASES) { const h = cases[c.id].holder; h.visible = (h.position.x - p.x) ** 2 + (h.position.z - p.z) ** 2 < far2; }
    },
    dispose() {
      if (gone) return;
      gone = true;
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const e of extras) e.geometry.dispose();
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
      haloMat.dispose(); starMat.dispose(); riserMat.dispose(); riserGeo.dispose();
      for (const m of models) m.dispose();
      engine.dispose(); people.dispose(); signs?.dispose(); eras?.dispose();
    },
  };
}

/** Give a geometry one colour as its vertex colours (linear [r, g, b]). */
function paintGeo(g, c) {
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
