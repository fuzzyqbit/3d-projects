// Headquarters: the time-guard's hall, outside time. A long room of pale stone under a plastered
// barrel vault carried on dark steel ribs, lit from a slot of pale light along its crown. Five tall
// portal arches (render/portal.js: each shows its own world's sky), and two more on the far wall
// bricked up and dark, their plates reading "Not yet" (the streets of the second round). Down the
// middle a great table map of history: a river of time with a station a mission. By the entrance
// the casebook desk with its shelves and the armoury counter with its rack; along the table the
// squad, waiting. The design is our own.
//
//   buildHQ(room, {quality, motes, portals?}) -> place:
//     { group, light, lamps, far, update(t, camera, player), dispose(),
//       setPortals(states: {[id]: 'locked' | 'open' | 'active' | 'healed'}),   a state not given is locked
//       portals: {[id]: {state, group, door, glimpse, glow, rim, lamps: [glow, lantern, lantern]}},
//       stations: [{id, state}], squad: {group, figures: [{who, object3D}]} }
//
// A PORTAL BY ITS MISSION'S STATE (ui/history-map.js portalStates(progress) gives the states):
//   locked           shut and dark: steel doors stand at the back of the arch, where the collider's
//                    wall is, so it is solid as it stands; nothing glows
//   open or active   the Collectors have struck: the world shows through, and the arch's rim, the
//                    light on the floor and its lamp are red and pulse
//   healed           the world shows through; rim, floor and lamp a calm steady gold
// THE SIXTH (a portal marked `sealed` in the room's record: the way to the Vault) is not there at
// all while its mission is locked: the wall is whole where it will be (a plug of the wall's own
// stone, and core/rooms.js sealPortal keeps its recess solid), and the map table shows no station
// for it. Open, it is a tear with a jagged violet edge and no stonework, lanterns or plate, traced
// from the Curator's last rift; healed, its edge is gold like the others'.
// As built every portal is locked until setPortals says otherwise (or `portals` is given). The page
// still decides who may go through (portalOpen): a portal's recess is walkable whatever its state.
//
// The lamps are one list for the life of the place (place.lamps is place.light.lamps); setPortals
// changes a portal's lamps in place, so the light follows without being set again. A dark portal's
// lamps are parked far under the floor, so the light pool never spends a light on one.
import * as THREE from 'three';
import { createBuilder, uvBox, uvCylinder } from './kit.js';
import { surfaceMaterial, TILE_M } from './surfaces.js';
import { buildPortal, archedWall, archPath, RECESS } from './portal.js';
import { buildAtmosphere } from './atmosphere.js';
import { addBench, lampsOf } from './room-shell.js';
import { rng } from './paint.js';
import { ROOMS } from '../core/rooms.js';
import { guard } from '../art/guard.js';
import { PLACES } from '../ui/history-map.js';

export const PORTAL_STATES = Object.freeze(['locked', 'open', 'active', 'healed']);
/** The light of a portal: red and pulsing while the Collectors are there, gold once its moment is healed. */
export const PORTAL_LOOK = Object.freeze({
  alarm: Object.freeze({ color: 0xff3a22, power: 230, period: 1.6 }),
  healed: Object.freeze({ color: 0xffcc66, power: 150 }),
  lantern: 55,
});
/** The two arches bricked up on the far wall: the streets of the 1700s and the 1800s, not yet. */
export const NOT_YET = Object.freeze([
  Object.freeze({ id: 'lab1700', x: -7.5, z: -34, yaw: Math.PI, w: 2.8, h: 4.4 }),
  Object.freeze({ id: 'lab1800', x: 7.5, z: -34, yaw: Math.PI, w: 2.8, h: 4.4 }),
]);
/** Who waits by the map table, where, and which way each faces (yaw 0 looks down -z). */
export const SQUAD_POSTS = Object.freeze([
  Object.freeze({ who: 'idris', x: -2.2, z: -17.75, yaw: -2.0 }),
  Object.freeze({ who: 'maren', x: -2.3, z: -19.3, yaw: -1.45 }),
  Object.freeze({ who: 'tobe', x: -2.2, z: -20.85, yaw: -1.75 }),
  Object.freeze({ who: 'kesi', x: 2.2, z: -17.75, yaw: 2.0 }),
  Object.freeze({ who: 'bram', x: 2.3, z: -19.3, yaw: 1.45 }),
  Object.freeze({ who: 'lorne', x: 2.2, z: -20.85, yaw: 1.75 }),
]);

const SPRING = 6, WALL_T = 0.4, PARKED = 1e4;
/** The sixth portal's light while the Vault stands: the violet of the Collectors' own rifts (it is traced from the Curator's last). */
export const RIFT_LOOK = Object.freeze({ color: 0x8f5bff, power: 230, period: 1.7 });
/**
 * A jagged band round an arch w by h: the edge of a tear, not of a doorway. Its inner edge keeps
 * near the arch's line and its outer edge runs out in splinters of uneven length. Flat, in the
 * plane z = 0, facing +z; the same every time it is made.
 */
export function jaggedBand(w, h, { reach = 0.62, bite = 0.16, step = 0.21 } = {}) {
  const r = w / 2, spring = h - r, pts = [];
  // along the arch's line from the foot of one jamb to the foot of the other, with the way out at each point
  for (let y = 0; y < spring; y += step) pts.push([-r, y, -1, 0]);
  const n = Math.max(8, Math.round((Math.PI * r) / step));
  for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; pts.push([Math.cos(a) * r, spring + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  for (let y = spring - step; y >= 0; y -= step) pts.push([r, y, 1, 0]);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pos = [];
  const edge = pts.map(([x, y, nx, ny], i) => {
    // (splinters of every length, some close together and some apart: a tear, not a row of teeth)
    const spike = rnd() < 0.42, out = spike ? reach * (0.25 + 0.75 * rnd() ** 1.6) : 0.03 + rnd() * 0.1, inn = spike ? 0.01 : -bite * (0.2 + 0.8 * rnd());
    const slip = (rnd() - 0.5) * step * 0.8; // a splinter leans along the edge
    return [x + nx * inn, Math.max(0, y + ny * inn), x + nx * out - ny * slip, Math.max(0, y + ny * out + nx * slip)];
  });
  for (let i = 0; i + 1 < edge.length; i++) {
    const [ax, ay, bx, by] = edge[i], [cx, cy, dx, dy] = edge[i + 1];
    pos.push(ax, ay, 0, bx, by, 0, dx, dy, 0, ax, ay, 0, dx, dy, 0, cx, cy, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const hexOf = (c) => (typeof c === 'string' ? new THREE.Color(c).getHex() : c);
const glow = (r, g, b, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(k) });
function metreUV(g, tile) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}
const archShape = (w, h) => archPath(w, h, new THREE.Shape());
/** A band round an arch: inner w x h, `band` wide, `t` deep (z from 0 forward to t). */
function archBand(w, h, band, t, tile = 1) {
  const s = archShape(w + band * 2, h + band);
  s.holes.push(archPath(w, h, new THREE.Path()));
  return metreUV(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 }), tile);
}

// ── the map table: where the river runs and where its stations stand
const TABLE = Object.freeze({ x: 0, z: -19.2, w: 3.2, l: 6.0, top: 0.92, mapW: 2.9, mapL: 5.7 });
const riverX = (v) => 0.62 * Math.sin(v * Math.PI * 2.5 + 0.4);
const stationV = (i) => 0.1 + 0.17 * i;
const tableAt = (v) => ({ x: TABLE.x + riverX(v), z: TABLE.z + TABLE.mapL / 2 - v * TABLE.mapL });

function mapTexture(n) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d'), W = 512, H = 1024;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0e1319'); bg.addColorStop(1, '#1a232e');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(212,164,90,0.14)'; g.lineWidth = 1;
  for (let y = 32; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let x = 32; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  const px = (v) => [W / 2 + (riverX(v) / TABLE.mapW) * W, (1 - v) * H];
  const river = (style, width) => {
    g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (let v = -0.03; v <= 1.03; v += 0.01) { const [x, y] = px(v); if (v < -0.02) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  };
  river('rgba(96,150,215,0.22)', 54); river('rgba(140,195,245,0.45)', 18); river('#d8ecff', 4);
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '30px Georgia, serif';
  for (let i = 0; i < n; i++) {
    const [x, y] = px(stationV(i));
    g.strokeStyle = 'rgba(233,196,106,0.95)'; g.lineWidth = 3;
    g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(240,226,196,0.9)';
    g.fillText(String(i + 1), x < W / 2 ? x + 36 : x - 52, y);
  }
  // beyond the last station the river runs on: two rings drawn in dashes, nothing in them yet
  g.setLineDash([6, 7]);
  for (const v of [0.9, 0.97]) { const [x, y] = px(v); g.strokeStyle = 'rgba(190,198,210,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 15, 0, Math.PI * 2); g.stroke(); }
  g.setLineDash([]);
  g.strokeStyle = 'rgba(212,164,90,0.7)'; g.lineWidth = 6; g.strokeRect(5, 5, W - 10, H - 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function plateTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 150;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 150);
  grad.addColorStop(0, '#b89a62'); grad.addColorStop(0.5, '#96783e'); grad.addColorStop(1, '#705628');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 150);
  g.strokeStyle = 'rgba(30,20,8,0.8)'; g.lineWidth = 5; g.strokeRect(9, 9, 494, 132);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 62px Georgia, "Times New Roman", serif';
  g.fillStyle = 'rgba(255,236,196,0.35)'; g.fillText(text, 256, 79);
  g.fillStyle = '#20150a'; g.fillText(text, 256, 77);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A stun blaster, lying along z with its grip down: walnut, brass, one blue glass cell (art/guard.js's, in little). */
function addBlaster(b, x, y, z, { ry = 0, cell = true } = {}) {
  const at = (geo, px, py, pz, rx = 0) => { geo.rotateX(rx); geo.translate(px, py, pz); geo.rotateY(ry); geo.translate(x, y, z); return geo; };
  b.add('brass', at(new THREE.CylinderGeometry(0.026, 0.03, 0.27, 10), 0, 0, 0, Math.PI / 2));
  b.add('brass', at(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10), 0, 0, -0.13, Math.PI / 2));
  b.add('walnut', at(new THREE.BoxGeometry(0.036, 0.12, 0.05), 0, -0.07, 0.1, 0.3));
  if (cell) b.add('cell', at(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 8), 0, 0.055, 0.02));
}

export function buildHQ(room = ROOMS.hq, { quality = 'high', motes = 1200, portals: firstStates = null } = {}) {
  const group = new THREE.Group();
  group.name = `room-${room.id}`;
  const { x0, x1, z0, z1 } = room.size, H = room.size.height, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const S = room.surfaces, T = WALL_T;
  const own = []; // textures and materials made here and freed here
  const keep = (m) => { own.push(m); return m; };

  // The vault: a segment of a circle from one springing to the other, its crown at the room's height.
  const half = W / 2, rise = H - SPRING, R = (half * half + rise * rise) / (2 * rise), cy = H - R;
  const vaultY = (x) => cy + Math.sqrt(R * R - (x - cx) * (x - cx));

  const mats = {
    floor: keep(surfaceMaterial(S.floor, { color: 0xd9d4c8 }, `${S.floor}-hq`)),
    stone: keep(surfaceMaterial(S.wall, { color: new THREE.Color(1.5, 1.52, 1.58) }, `${S.wall}-hq`)), // paler than the quarry's own
    vault: keep(surfaceMaterial(S.roof ?? 'plaster', { color: 0xeeeae2, emissive: 0xa4abb6, emissiveIntensity: 0.3 }, 'vault-hq')), // the floor's light thrown back up: the lamps hang below it and shine down
    steel: keep(surfaceMaterial('iron', { color: 0x9aa4b2 }, 'steel-hq')),
    brass: keep(surfaceMaterial('brass', {}, 'brass-hq')),
    timber: keep(surfaceMaterial('timber', { color: 0x8a6a4c }, 'timber-hq')),
    planks: keep(surfaceMaterial('planks', { color: 0x8a6a4c }, 'planks-hq')),
    iron: keep(surfaceMaterial('iron', {}, 'iron-hq')),
    brick: keep(surfaceMaterial('brick', { color: 0x8c8a8a }, 'brick-hq')),
    walnut: keep(new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.55 })),
    paper: keep(new THREE.MeshStandardMaterial({ color: 0xe6d9bb, roughness: 0.9 })),
    bookA: keep(new THREE.MeshStandardMaterial({ color: 0x4a1f18, roughness: 0.7 })),
    bookB: keep(new THREE.MeshStandardMaterial({ color: 0x1f3327, roughness: 0.7 })),
    bookC: keep(new THREE.MeshStandardMaterial({ color: 0x1c2738, roughness: 0.7 })),
    dark: keep(new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.15, metalness: 0.2 })),
    lampglass: keep(glow(1.0, 0.93, 0.8, 2.4)),
    skylight: keep(glow(0.86, 0.93, 1.0, 1.7)),
    cell: keep(glow(0.3, 0.75, 1.0, 2.2)),
    bulb: keep(glow(1.0, 0.72, 0.4, 2.6)),
  };
  const b = createBuilder(mats);

  // ── the shell: floor, walls with an arch at each portal, the vault and its steel
  b.box('floor', W + 1, 0.2, D + 1, cx, -0.2, cz);
  const wallTile = TILE_M[S.wall] ?? 1;
  const sideOf = (p) => (Math.abs(p.x - x0) < 0.01 ? 'x0' : Math.abs(p.x - x1) < 0.01 ? 'x1' : Math.abs(p.z - z0) < 0.01 ? 'z0' : 'z1');
  for (const side of ['x0', 'x1']) {
    const face = side === 'x0' ? x0 : x1, out = side === 'x0' ? -1 : 1, ry = side === 'x0' ? Math.PI / 2 : -Math.PI / 2;
    const plain = (a, e) => { if (e - a > 0.001) b.box('stone', T, SPRING, e - a, face + out * T / 2, 0, (a + e) / 2); };
    let at = z0 - T;
    for (const p of room.portals.filter((q) => sideOf(q) === side).sort((p, q) => p.z - q.z)) {
      const hw = p.w / 2 + 1.5;
      plain(at, p.z - hw);
      b.add('stone', archedWall(hw * 2, SPRING, p.w, p.h, T, wallTile), { x: face, z: p.z, ry });
      at = p.z + hw;
    }
    plain(at, z1 + T);
  }
  // The end walls: up to the springing and on up under the vault, the far one with its portals' arches through it.
  const endWall = (holes) => {
    const s = new THREE.Shape(), a0 = Math.atan2(SPRING - cy, half);
    s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, SPRING); s.absarc(0, cy, R, a0, Math.PI - a0, false); s.lineTo(-half, 0);
    for (const p of holes) {
      const hole = new THREE.Path(), r = p.w / 2, spring = p.h - r, x = p.x - cx;
      hole.moveTo(x - r, 0); hole.lineTo(x - r, spring); hole.absarc(x, spring, r, Math.PI, 0, true); hole.lineTo(x + r, 0); hole.lineTo(x - r, 0);
      s.holes.push(hole);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: 28 });
    g.translate(0, 0, -T);
    return metreUV(g, wallTile);
  };
  b.add('stone', endWall(room.portals.filter((p) => sideOf(p) === 'z0')), { x: cx, z: z0 });
  b.add('stone', endWall(room.portals.filter((p) => sideOf(p) === 'z1').map((p) => ({ ...p, x: 2 * cx - p.x }))), { x: cx, z: z1, ry: Math.PI });
  // the vault's skin, looking down
  {
    const N = 28, th0 = Math.asin(half / R), pos = [], nor = [], uv = [], tile = TILE_M[S.roof] ?? 3, za = z0 - T, zb = z1 + T;
    const pt = (i) => { const th = -th0 + (2 * th0 * i) / N; return [cx + R * Math.sin(th), cy + R * Math.cos(th), -Math.sin(th), -Math.cos(th), (R * (th + th0)) / tile]; };
    for (let i = 0; i < N; i++) {
      const [ax, ay, anx, any, au] = pt(i), [bx, by, bnx, bny, bu] = pt(i + 1);
      pos.push(ax, ay, za, bx, by, za, bx, by, zb, ax, ay, za, bx, by, zb, ax, ay, zb);
      nor.push(anx, any, 0, bnx, bny, 0, bnx, bny, 0, anx, any, 0, bnx, bny, 0, anx, any, 0);
      uv.push(au, za / tile, bu, za / tile, bu, zb / tile, au, za / tile, bu, zb / tile, au, zb / tile);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    b.add('vault', g);
  }
  // dark steel: a rib across the vault between the portals' bays, a post under each end of it, a
  // beam along each springing, and the frame of the slot of light along the crown
  const RIBS = [-3, -15, -27].filter((z) => z > z0 && z < z1);
  for (const z of RIBS) {
    const N = 18, th0 = Math.asin(half / R);
    for (let i = 0; i < N; i++) {
      const th = -th0 + (2 * th0 * (i + 0.5)) / N, len = (2 * th0 * R) / N + 0.06;
      b.add('steel', uvBox(len, 0.34, 0.3, TILE_M.iron), { x: cx + (R - 0.17) * Math.sin(th), y: cy + (R - 0.17) * Math.cos(th), z, rz: -th });
    }
    for (const s of [-1, 1]) {
      b.box('steel', 0.22, SPRING, 0.34, cx + s * (half - 0.11), 0, z);
      b.box('steel', 0.3, 0.3, 0.46, cx + s * (half - 0.15), 0, z);
    }
  }
  for (const s of [-1, 1]) {
    b.box('steel', 0.26, 0.3, D, cx + s * (half - 0.13), SPRING - 0.3, cz);
    b.box('steel', 0.1, 0.16, D, cx + s * 0.8, vaultY(cx + 0.8) - 0.17, cz);
  }
  b.box('skylight', 1.5, 0.04, D - 0.4, cx, vaultY(cx + 0.75) - 0.06, cz);
  // a line of brass let into the floor from the door to the table and on to the far arch
  const tz0 = TABLE.z - TABLE.l / 2, tz1 = TABLE.z + TABLE.l / 2;
  for (const [a, e] of [[z1 - 0.5, tz1 + 0.5], [tz0 - 0.5, z0 + 1.2]]) b.box('brass', 0.09, 0.006, a - e, cx, 0, (a + e) / 2);

  // ── the way in: tall steel doors in the near wall, shut behind whoever is here
  {
    const z = z1, dw = 3.4, dh = 5.2;
    for (const s of [-1, 1]) {
      b.box('steel', dw / 2 - 0.02, dh, 0.1, cx + s * dw / 4, 0, z - 0.05);
      b.box('stone', 0.5, dh + 0.4, 0.24, cx + s * (dw / 2 + 0.25), 0, z - 0.12);
      for (const y of [0.5, 2.5, 4.5]) b.box('steel', dw / 2 - 0.2, 0.16, 0.05, cx + s * dw / 4, y, z - 0.125);
    }
    b.box('stone', dw + 1.3, 0.45, 0.3, cx, dh + 0.1, z - 0.15);
    b.box('brass', 0.05, dh - 0.2, 0.03, cx, 0.1, z - 0.115);
    // the guard's mark: a ring of brass with the river's line across it
    b.add('brass', new THREE.TorusGeometry(0.46, 0.04, 8, 40), { x: cx, y: 3.4, z: z - 0.13 });
    b.add('brass', new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), { x: cx, y: 3.4, z: z - 0.13, rx: Math.PI / 2 });
  }

  // ── the hanging lamps: a ring of steel and a drum of pale glass on a rod from the crown
  const roomLamps = lampsOf(room.lamps).map((l) => { const { what, ...lamp } = l; return lamp; });
  for (const l of roomLamps.filter((q) => q.y > 4)) {
    const top = vaultY(l.x) - 0.1, y = l.y + 0.12;
    b.add('steel', uvCylinder(0.03, 0.03, top - y - 0.2, 8, TILE_M.iron), { x: l.x, y: (top + y + 0.2) / 2, z: l.z });
    b.add('steel', new THREE.TorusGeometry(0.62, 0.045, 8, 32), { x: l.x, y, z: l.z, rx: Math.PI / 2 });
    b.add('steel', new THREE.CylinderGeometry(0.2, 0.52, 0.2, 20), { x: l.x, y: y + 0.24, z: l.z });
    b.add('lampglass', new THREE.CylinderGeometry(0.5, 0.42, 0.3, 24), { x: l.x, y, z: l.z });
  }

  // ── the map table (its near end is the `map` bench; the rest of its length is a solid of the room)
  const tableMap = keep(mapTexture(room.portals.filter((p) => !p.sealed).length));
  {
    const { x, z, w, l, top } = TABLE;
    b.box('steel', w - 0.7, top - 0.2, l - 0.7, x, 0, z);
    b.box('steel', w - 0.3, 0.1, l - 0.3, x, 0, z);
    b.box('stone', w, 0.2, l, x, top - 0.2, z);
    for (const s of [-1, 1]) {
      b.box('brass', 0.04, 0.012, TABLE.mapL + 0.08, x + s * (TABLE.mapW / 2 + 0.02), top, z);
      b.box('brass', TABLE.mapW + 0.08, 0.012, 0.04, x, top, z + s * (TABLE.mapL / 2 + 0.02));
    }
  }
  const table = new THREE.Group();
  table.name = 'map-table';
  const mapMat = keep(new THREE.MeshStandardMaterial({ map: tableMap, roughness: 0.3, metalness: 0, emissive: 0xffffff, emissiveMap: tableMap, emissiveIntensity: 0.7 }));
  const mapGeo = keep(new THREE.PlaneGeometry(TABLE.mapW, TABLE.mapL));
  const mapMesh = new THREE.Mesh(mapGeo, mapMat);
  mapMesh.rotation.x = -Math.PI / 2;
  mapMesh.position.set(TABLE.x, TABLE.top + 0.004, TABLE.z);
  mapMesh.userData.noCast = true;
  table.add(mapMesh);
  const gemGeo = keep(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const ringGeo = keep(new THREE.TorusGeometry(0.095, 0.012, 6, 24));
  const stations = room.portals.map((p, i) => {
    // the sixth has no place drawn for it: its light stands at the river's far end, and only once it is there
    const at = tableAt(p.sealed ? 0.985 : stationV(i)), mat = keep(glow(0.1, 0.12, 0.15));
    const gem = new THREE.Mesh(gemGeo, mat);
    gem.position.set(at.x, TABLE.top + 0.006, at.z);
    gem.userData.noShadow = true;
    table.add(gem);
    if (p.sealed) { gem.visible = false; return { id: p.to, state: 'locked', mat, phase: i * 1.3, sealed: true, gem }; }
    const ring = new THREE.Mesh(ringGeo, mats.brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(at.x, TABLE.top + 0.014, at.z);
    table.add(ring);
    return { id: p.to, state: 'locked', mat, phase: i * 1.3 };
  });
  group.add(table);

  // ── the casebook desk and its shelves, the armoury counter and its rack
  const benchOf = (id) => room.benches.find((q) => q.id === id);
  const desk = benchOf('casebook'), counter = benchOf('armoury');
  if (desk) {
    addBench(b, desk, { vice: false, wood: 'timber' });
    const top = desk.top ?? 0.92, { x, z } = desk;
    // the book lies open to whoever stands at the desk (they look along +x from its west side)
    b.box('bookA', 0.34, 0.02, 0.46, x - 0.05, top, z);
    for (const s of [-1, 1]) b.box('paper', 0.3, 0.022, 0.2, x - 0.05, top + 0.02, z + s * 0.105, 0, { rx: s * 0.07 });
    b.box('bookB', 0.26, 0.05, 0.19, x + 0.05, top, z + 0.62, 0.2);
    b.box('bookC', 0.25, 0.045, 0.18, x + 0.06, top + 0.05, z + 0.63, -0.1);
    // its lamp, where the room's low lamp burns
    const l = roomLamps.find((q) => q.y < 2.4 && Math.hypot(q.x - x, q.z - z) < 1.2);
    if (l) {
      b.add('brass', new THREE.CylinderGeometry(0.07, 0.09, 0.03, 12), { x: l.x, y: top + 0.015, z: l.z });
      b.add('brass', new THREE.CylinderGeometry(0.012, 0.012, l.y - top, 8), { x: l.x, y: (l.y + top) / 2, z: l.z });
      b.add('brass', new THREE.ConeGeometry(0.17, 0.13, 14), { x: l.x, y: l.y + 0.06, z: l.z });
      b.add('bulb', new THREE.SphereGeometry(0.045, 10, 8), { x: l.x, y: l.y - 0.03, z: l.z });
    }
    // the shelves behind it (a solid of the room): steel, and row on row of casebooks
    const sx = x + 0.75, zs = z - 1.2, ze = z + 1.2, r = rng(91);
    for (const zz of [zs + 0.03, ze - 0.03]) b.box('steel', 0.5, 2.6, 0.06, sx, 0, zz);
    b.box('steel', 0.04, 2.6, 2.4, sx + 0.23, 0, z);
    for (const y of [0.08, 0.6, 1.12, 1.64, 2.16, 2.56]) b.box('steel', 0.5, 0.04, 2.4, sx, y, z);
    for (const y of [0.12, 0.64, 1.16, 1.68, 2.2]) {
      for (let zz = zs + 0.1; zz < ze - 0.16;) {
        const t = 0.04 + r() * 0.05, h = y > 2.1 ? 0.24 + r() * 0.08 : 0.3 + r() * 0.14, lean = r() < 0.08 ? 0.12 : 0;
        if (r() < 0.06) { zz += 0.12 + r() * 0.2; continue; } // a gap where a case is out
        b.box(['bookA', 'bookB', 'bookC'][Math.floor(r() * 3)], 0.26 + r() * 0.06, h, t, sx - 0.06, y, zz + t / 2, 0, lean ? { rx: lean } : {});
        zz += t + 0.006 + lean * 0.3;
      }
    }
  }
  if (counter) {
    const top = counter.top ?? 0.92, { x, z } = counter;
    b.box('steel', 0.8, 0.06, 2.0, x, top - 0.06, z);
    b.box('steel', 0.66, top - 0.06, 1.86, x, 0, z);
    b.box('iron', 0.7, 0.08, 1.9, x, 0, z);
    // on the counter: a blaster in its cradle, the scanner's plate, a tray of cells
    for (const dz of [-0.11, 0.11]) b.box('iron', 0.1, 0.13, 0.02, x + 0.05, top, z - 0.45 + dz);
    addBlaster(b, x + 0.05, top + 0.155, z - 0.45, {});
    b.add('brass', new THREE.CylinderGeometry(0.075, 0.075, 0.016, 20), { x: x + 0.08, y: top + 0.008, z: z + 0.15 });
    b.add('dark', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), { x: x + 0.08, y: top + 0.012, z: z + 0.15 });
    b.box('iron', 0.2, 0.02, 0.34, x + 0.02, top, z + 0.66);
    for (let i = 0; i < 4; i++) b.add('cell', new THREE.CylinderGeometry(0.02, 0.02, 0.07, 8), { x: x + 0.02, y: top + 0.055, z: z + 0.54 + i * 0.08 });
    // the rack behind it (a solid of the room): blasters on their pegs, cells along the shelf
    const rx = x - 0.75, zs = z - 1.2, ze = z + 1.2;
    b.box('steel', 0.05, 2.4, 2.4, rx - 0.22, 0, z);
    for (const zz of [zs + 0.03, ze - 0.03]) b.box('steel', 0.5, 2.4, 0.06, rx, 0, zz);
    b.box('steel', 0.5, 0.05, 2.4, rx, 2.35, z);
    b.box('steel', 0.5, 0.05, 2.4, rx, 0.98, z);
    b.box('steel', 0.5, 0.5, 2.4, rx, 0, z);
    for (const y of [1.45, 1.9]) for (let i = 0; i < 4; i++) {
      const zz = zs + 0.42 + i * 0.52;
      for (const dz of [-0.1, 0.1]) b.add('iron', new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), { x: rx - 0.1, y, z: zz + dz, rz: Math.PI / 2 });
      addBlaster(b, rx - 0.06, y + 0.04, zz, {});
    }
    for (let i = 0; i < 10; i++) b.add('cell', new THREE.CylinderGeometry(0.02, 0.02, 0.07, 8), { x: rx - 0.02, y: 1.03 + 0.035, z: zs + 0.3 + i * 0.2 });
  }

  const shell = b.build(`shell-${room.id}`);
  for (const m of shell.children) {
    if (m.name === 'vault') m.userData.noCast = true; // the light of the crown comes through it
    if (m.material.isMeshBasicMaterial) m.userData.noShadow = true;
  }
  group.add(shell);

  // ── the two arches bricked up: a ring of stone, the opening walled in brick, a plate that says so
  const plate = keep(plateTexture('Not yet'));
  const plateMat = keep(new THREE.MeshStandardMaterial({ map: plate, metalness: 0.6, roughness: 0.5, emissive: 0xffffff, emissiveMap: plate, emissiveIntensity: 0.16 }));
  for (const n of NOT_YET) {
    const B = createBuilder(mats), ST = TILE_M.stone;
    B.add('stone', archBand(n.w, n.h, 0.42, 0.16, ST));
    B.add('brick', metreUV(new THREE.ShapeGeometry(archShape(n.w, n.h), 24), TILE_M.brick), { z: 0.05 });
    B.add('stone', uvBox(0.46, 0.7, 0.3, ST), { y: n.h + 0.2, z: 0.1 });
    for (const s of [-1, 1]) B.add('stone', uvBox(0.7, 0.5, 0.36, ST), { x: s * (n.w / 2 + 0.21), y: 0.25, z: 0.14 });
    B.add('stone', uvBox(n.w + 0.2, 0.05, 0.5, ST), { y: 0.025, z: 0.22 });
    B.add('brass', new THREE.BoxGeometry(1.34, 0.4, 0.04), { y: n.h + 0.95, z: 0.06 });
    const g = B.build(`not-yet-${n.id}`);
    const pm = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.3, 0.38)), plateMat);
    pm.position.set(0, n.h + 0.95, 0.081);
    g.add(pm);
    g.position.set(n.x, 0, n.z);
    g.rotation.y = n.yaw + Math.PI;
    group.add(g);
  }

  // ── the portals: the five, each with a pair of steel doors to shut it and a rim of light to say how it stands
  const lamps = [...roomLamps];
  const portals = {};
  /** The sixth: no stonework, no doors; a jagged edge of light round the tear, and a plug of the wall's own stone while it is not there. */
  function sixth(p, way, i) {
    for (const m of way.group.getObjectByName('doorway')?.children ?? []) if (m.name !== 'lining') m.visible = false;
    const rimMat = keep(glow(0.56, 0.36, 1));
    rimMat.side = THREE.DoubleSide; // (the band is flat, and wound as its edge runs)
    const rim = new THREE.Mesh(keep(jaggedBand(p.w, p.h)), rimMat);
    rim.name = 'rim';
    rim.position.z = 0.02;
    rim.userData.noShadow = true;
    way.group.add(rim);
    // the wall, whole: the arch's own shape in the wall's own stone, laid where the end wall was cut for it (the same tiling, so no seam)
    const hx = sideOf(p) === 'z1' ? 2 * cx - p.x - cx : p.x - cx, shape = new THREE.Shape(), r = p.w / 2, spring = p.h - r;
    shape.moveTo(hx - r, 0); shape.lineTo(hx - r, spring); shape.absarc(hx, spring, r, Math.PI, 0, true); shape.lineTo(hx + r, 0); shape.lineTo(hx - r, 0);
    const plug = new THREE.Mesh(keep(metreUV(new THREE.ShapeGeometry(shape, 28), wallTile)), mats.stone);
    plug.name = `plug-${p.to}`;
    plug.position.set(cx, 0, p.z);
    plug.rotation.y = sideOf(p) === 'z1' ? Math.PI : 0;
    group.add(plug);
    const glimpse = way.group.children.find((m) => m.material === way.glimpse);
    const floor = way.group.children.find((m) => m.material?.uniforms?.uColour);
    const [la, lb, lg] = way.lamps;
    const P = { state: null, sealed: true, group: way.group, door: new THREE.Group(), plug, glimpse, glow: floor, rim, rimMat, glass: null, way, lamps: [lg, la, lb], home: [lg.y, la.y, lb.y], phase: i * 1.1 };
    portals[p.to] = P;
    lamps.push(lg, la, lb);
    return P;
  }
  const built = room.portals.map((p, i) => {
    const sealed = !!p.sealed;
    const way = buildPortal(p, sealed ? {} : { name: PLACES[p.to] ?? ROOMS[p.to]?.name ?? '', period: ROOMS[p.to]?.period ?? '' }); // named as the map names it
    group.add(way.group);
    if (sealed) return sixth(p, way, i);
    const B = createBuilder(mats);
    B.add('steel', metreUV(new THREE.ExtrudeGeometry(archShape(p.w - 0.02, p.h - 0.01), { depth: 0.06, bevelEnabled: false, curveSegments: 20 }), TILE_M.iron));
    B.add('brass', new THREE.BoxGeometry(0.04, p.h - 0.3, 0.03), { y: (p.h - 0.3) / 2 + 0.05, z: 0.07 });
    for (const y of [0.5, 1.75, 3.0].filter((q) => q <= p.h - p.w / 2)) B.add('steel', uvBox(p.w - 0.12, 0.14, 0.04, TILE_M.iron), { y, z: 0.075 });
    B.add('brass', new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), { y: 1.25, z: 0.1, rx: Math.PI / 2 });
    B.add('dark', new THREE.CylinderGeometry(0.11, 0.11, 0.06, 24), { y: 1.25, z: 0.1, rx: Math.PI / 2 });
    const door = B.build('door');
    door.position.z = -RECESS + 0.16;
    way.group.add(door);
    const rimMat = keep(glow(1, 0.2, 0.1));
    const rim = new THREE.Mesh(keep(archBand(p.w, p.h, 0.07, 0.03)), rimMat);
    rim.name = 'rim';
    rim.position.z = 0.185;
    rim.userData.noShadow = true;
    way.group.add(rim);
    const glimpse = way.group.children.find((m) => m.material === way.glimpse);
    const floor = way.group.children.find((m) => m.material?.uniforms?.uColour);
    const glass = way.group.getObjectByName('lampglass') ?? null;
    const [la, lb, lg] = way.lamps; // two lanterns, then the light through the arch
    const P = { state: null, group: way.group, door, glimpse, glow: floor, rim, rimMat, glass, way, lamps: [lg, la, lb], home: [lg.y, la.y, lb.y], phase: i * 1.1 };
    portals[p.to] = P;
    lamps.push(lg, la, lb);
    return P;
  });

  // ── the squad, waiting along the table
  const squadGroup = new THREE.Group();
  squadGroup.name = 'squad';
  const figures = SQUAD_POSTS.map((s, i) => {
    const g = guard({ who: s.who });
    g.object3D.position.set(s.x, 0, s.z);
    g.object3D.rotation.y = s.yaw;
    squadGroup.add(g.object3D);
    return { who: s.who, object3D: g.object3D, guard: g, t0: i * 1.9 };
  });
  group.add(squadGroup);

  // ── the air: cones under the hanging lamps, the crown's light falling in shafts, dust
  const cones = roomLamps.filter((l) => l.y > 4).map((l) => ({ x: l.x, y: l.y, z: l.z, h: l.y, r: 1.7, color: l.color, power: 0.45 }));
  const sunDir = room.sun?.dir ?? [0.2, -1, -0.2];
  const shafts = [-6, -17, -28].filter((z) => z > z0 && z < z1).map((z) => ({ x: cx, y: H - 0.15, z, len: H * 1.2, w: 0.6, d: 2.6, dir: sunDir, color: hexOf(room.sun?.color ?? '#eef4ff'), power: 0.5 }));
  const air = buildAtmosphere({ cones, shafts, vents: [] }, { motes });
  group.add(air.group);

  const light = {
    lamps, area: room.area ?? 'hall',
    sun: room.sun ? { ...room.sun, color: hexOf(room.sun.color), box: [x0, z0, x1, z1], height: H } : null,
    hemi: room.hemi ? { sky: hexOf(room.hemi.sky), ground: hexOf(room.hemi.ground), intensity: room.hemi.intensity } : null,
  };

  const col = new THREE.Color();
  function setState(P, state) {
    if (P.state === state) return;
    P.state = state;
    const lit = state !== 'locked', look = state === 'healed' ? PORTAL_LOOK.healed : P.sealed ? RIFT_LOOK : PORTAL_LOOK.alarm;
    if (P.sealed) { P.group.visible = lit; P.plug.visible = !lit; }
    P.door.visible = !lit;
    P.glimpse.visible = P.glow.visible = P.rim.visible = lit;
    if (P.glass) P.glass.visible = lit;
    P.lamps[0].color = look.color;
    P.lamps[0].power = lit ? look.power : 0;
    P.lamps[1].power = P.lamps[2].power = lit && !P.sealed ? PORTAL_LOOK.lantern : 0;
    P.lamps.forEach((l, k) => { l.y = lit && !(P.sealed && k > 0) ? P.home[k] : P.home[k] - PARKED; }); // the sixth has no lanterns
    if (lit) {
      P.rimMat.color.setHex(look.color).multiplyScalar(state === 'healed' ? 1.5 : 2.2);
      P.glow.material.uniforms.uColour.value.setHex(look.color);
      P.glow.material.uniforms.uStrength.value = 0.26;
    }
  }
  function setPortals(states = {}) {
    for (const [id, P] of Object.entries(portals)) setState(P, PORTAL_STATES.includes(states?.[id]) ? states[id] : 'locked');
    for (const s of stations) {
      s.state = portals[s.id].state;
      if (s.gem) s.gem.visible = s.state !== 'locked';
      if (s.state === 'locked') s.mat.color.setRGB(0.1, 0.12, 0.15);
      else if (s.state === 'healed') s.mat.color.setHex(PORTAL_LOOK.healed.color).multiplyScalar(1.6);
    }
  }
  setPortals(firstStates ?? {});

  let gone = false;
  return {
    group, light, lamps, far: 120, portals, stations,
    squad: { group: squadGroup, figures },
    setPortals,
    update(t) {
      for (const P of built) {
        if (P.state === 'locked') continue;
        P.way.update(t);
        if (P.state === 'healed') continue;
        // the alarm: a slow pulse, each arch a little out of step with the next
        const A = P.sealed ? RIFT_LOOK : PORTAL_LOOK.alarm;
        const k = 0.74 + 0.36 * (0.5 + 0.5 * Math.sin((t * Math.PI * 2) / A.period + P.phase));
        P.lamps[0].power = A.power * k;
        P.rimMat.color.setHex(A.color).multiplyScalar(1.2 + 1.6 * k);
        P.glow.material.uniforms.uStrength.value = 0.34 * k;
      }
      for (const s of stations) {
        if (s.state !== 'open' && s.state !== 'active') continue;
        const A = s.sealed ? RIFT_LOOK : PORTAL_LOOK.alarm;
        const k = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / A.period + s.phase);
        s.mat.color.copy(col.setHex(A.color)).multiplyScalar(0.9 + 1.8 * k);
      }
      if (squadGroup.visible) for (const f of figures) f.guard.setPose('idle', t + f.t0);
      air.update(t);
    },
    dispose() {
      if (gone) return;
      gone = true;
      for (const f of figures) f.guard.dispose();
      group.remove(squadGroup);
      air.dispose();
      group.remove(air.group);
      for (const P of built) { P.way.dispose(); P.door.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); group.remove(P.group); }
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of own) m.dispose();
    },
  };
}
