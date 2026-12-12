// Inventors' Hall itself: a great Victorian workshop hall of brick, iron and oak, 22 m wide and
// 46 m long. Cast-iron columns carry an open timber roof with iron tie rods; the upper slopes are
// glazed, so daylight falls through the dusty air in shafts across the oak floor. Tall arched
// windows run along the clerestory. Down each long wall stand three arched stone doorways and a
// seventh, the largest, at the far end under the clock: the portals, each shimmering with its
// age's light. Gasoliers hang over the nave, green-shaded lamps over the workbenches; there are
// stone plinths for finished machines and a writing desk with the notebook by the door.
//
// buildHall(room) -> {group, light, portals, update(time), dispose()}.
import * as THREE from 'three';
import { createBuilder, uvBox, uvCylinder } from './kit.js';
import { surfaceMaterial, TILE_M } from './surfaces.js';
import { buildPortal, archedWall, mergeDoorways } from './portal.js';
import { isPi, pi } from './pi.js';
import { buildAtmosphere } from './atmosphere.js';
import { addBench, lampsOf } from './room-shell.js';
import { ROOMS } from '../core/rooms.js';

const RISE = 7; // the ridge stands RISE above the wall tops
const STRING = 6.6; // the stone string course under the clerestory

/** A cast-iron column, as a lathe: a moulded base, a fluted-looking shaft, a necking and a capital. */
function columnGeo(h) {
  const pts = [
    [0.3, 0], [0.3, 0.12], [0.24, 0.16], [0.24, 0.3], [0.2, 0.36], [0.17, 0.42], [0.165, 0.5],
    [0.15, h - 0.9], [0.165, h - 0.86], [0.165, h - 0.8], [0.15, h - 0.76], [0.16, h - 0.62], [0.24, h - 0.34], [0.3, h - 0.26], [0.3, h - 0.14], [0.22, h - 0.1], [0.22, h],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 20);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 1.0) / TILE_M.iron, (uv.getY(i) * h) / TILE_M.iron);
  return g;
}

/** A clock face for the far gable: Roman numerals in black on old ivory, painted on a canvas. */
function clockTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#efe6cf'); grad.addColorStop(0.85, '#d9ccb0'); grad.addColorStop(1, '#a8987a');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#1a140c'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 236, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(256, 256, 176, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#1a140c';
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; g.save(); g.translate(256, 256); g.rotate(a); g.fillRect(-1.5, -232, 3, i % 5 ? 10 : 22); g.restore(); }
  const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.font = '44px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  R.forEach((n, i) => { const a = (i / 12) * Math.PI * 2; g.save(); g.translate(256 + Math.sin(a) * 196, 256 - Math.cos(a) * 196); g.rotate(a); g.fillText(n, 0, 0); g.restore(); });
  g.font = 'italic 22px Georgia, serif'; g.fillText('Inventors’ Hall', 256, 330);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(80,60,30,${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 18, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildHall(room = ROOMS.hall, { motes = 2600 } = {}) {
  const group = new THREE.Group();
  group.name = 'hall';
  const { x0, x1, z0, z1, height: HW } = room.size, W = x1 - x0, L = z1 - z0, cz = (z0 + z1) / 2;
  const T = 0.4, ridge = HW + RISE, slope = RISE / (W / 2);
  const roofY = (x) => ridge - Math.abs(x) * slope;
  const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8e4f0).multiplyScalar(1.5) });
  const windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8d8ea).multiplyScalar(1.7) });
  const globeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.52).multiplyScalar(4) });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a2a, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide });
  const mats = {
    stone: surfaceMaterial('stone', { color: 0xf2e6d0 }, 'stone-hall'),
    brick: surfaceMaterial('brick'),
    planks: surfaceMaterial('planks'),
    boards: surfaceMaterial('planks', { color: 0x9a8268 }, 'boards'),
    timber: surfaceMaterial('timber'),
    iron: surfaceMaterial('iron'),
    brass: surfaceMaterial('brass'),
    flags: surfaceMaterial('flags', { color: 0xd8ccb8 }, 'flags-hall'),
    glass: glassMat, window: windowMat, globe: globeMat, shade: shadeMat,
  };
  const b = createBuilder(mats);
  const disposables = [glassMat, windowMat, globeMat, shadeMat];

  // ── The floor: oak down the nave, stone flags in the side aisles under the columns.
  const ax = room.columns.x;
  b.box('planks', 2 * ax, 0.2, L, 0, -0.2, cz);
  for (const s of [-1, 1]) b.add('flags', uvBox(x1 - ax + 0.5, 0.2, L + 1, TILE_M.flags), { x: s * (ax + (x1 - ax + 0.5) / 2), y: -0.09, z: cz });
  // A raised oak kerb between the floors.
  for (const s of [-1, 1]) b.box('timber', 0.14, 0.025, L, s * ax, 0, cz);

  // ── The long walls: brick, a stone plinth and string course, the portals, the clerestory windows.
  const ports = room.portals;
  for (const s of [-1, 1]) {
    const xw = s > 0 ? x1 : x0, xOut = xw + s * T / 2;
    const mine = ports.filter((p) => Math.abs(p.x - xw) < 0.01).sort((a, b2) => b2.z - a.z);
    // Lower wall in pieces: plain brick between the portals, a 7 m panel with an arch round each.
    let z = z1 + T;
    for (const p of mine) {
      const pz0 = p.z + 3.5, pz1 = p.z - 3.5;
      if (z > pz0) b.box('brick', T, STRING, z - pz0, xOut, 0, (z + pz0) / 2);
      const g = archedWall(7, STRING, p.w, p.h, T, TILE_M.brick);
      b.add('brick', g, { x: xw, z: p.z, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
      z = pz1;
    }
    if (z > z0 - T) b.box('brick', T, STRING, z - (z0 - T), xOut, 0, (z + z0 - T) / 2);
    // The stone plinth along the foot of the wall (broken at the portals) and the string course.
    z = z1;
    for (const p of [...mine, { z: z0 - 10, w: 0 }]) {
      const e = p.w ? p.z + p.w / 2 + 0.65 : z0;
      if (z > e) b.box('stone', 0.12, 0.85, z - e, xw - s * 0.06, 0, (z + e) / 2);
      z = p.w ? p.z - p.w / 2 - 0.65 : z0;
    }
    b.box('stone', 0.22, 0.26, L, xw - s * 0.06, STRING, cz);
    b.box('stone', 0.14, 0.12, L, xw - s * 0.04, HW - 0.12, cz);
    // The clerestory: a window in each bay between the columns, brick piers between.
    const bays = [z1, ...room.columns.z, z0];
    for (let i = 0; i < bays.length - 1; i++) {
      const za = bays[i], zb = bays[i + 1], len = za - zb, mid = (za + zb) / 2;
      const ww = Math.min(2.2, len - 1.6), wh = 2.1;
      const g = archedWall(len, HW - STRING - 0.26, ww, wh, T, TILE_M.brick, { y: 0.35 });
      b.add('brick', g, { x: xw, y: STRING + 0.26, z: mid, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
      // The glazing, set back in the opening, with iron glazing bars and a stone sill.
      const gw = new THREE.ShapeGeometry(new THREE.Shape().moveTo(-ww / 2, 0).lineTo(ww / 2, 0).lineTo(ww / 2, wh - ww / 2).absarc(0, wh - ww / 2, ww / 2, 0, Math.PI, false).lineTo(-ww / 2, 0), 16);
      b.add('window', gw, { x: xw + s * 0.28, y: STRING + 0.61, z: mid, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
      for (let k = -1; k <= 1; k++) b.add('iron', uvBox(0.04, wh, 0.04, 1), { x: xw + s * 0.25, y: STRING + 0.61 + wh / 2, z: mid + k * ww / 3 });
      for (const hy of [0.55, 1.15]) b.add('iron', uvBox(0.04, 0.04, ww, 1), { x: xw + s * 0.25, y: STRING + 0.61 + hy, z: mid });
      b.box('stone', 0.34, 0.1, ww + 0.3, xw - s * 0.02, STRING + 0.52, mid);
    }
  }

  // ── The gable ends: brick to the roof line. The near one has the great doors and a tall window;
  // the far one has the steam portal and the clock.
  const gable = (zw, faceIn, holes) => {
    const sh = new THREE.Shape();
    sh.moveTo(x0 - T, 0); sh.lineTo(x1 + T, 0); sh.lineTo(x1 + T, HW); sh.lineTo(0, ridge + 0.4); sh.lineTo(x0 - T, HW); sh.lineTo(x0 - T, 0);
    for (const h of holes) sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 24 });
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE_M.brick, uv.getY(i) / TILE_M.brick);
    // ExtrudeGeometry faces +z at depth; put the inner face on the room side.
    b.add('brick', g, faceIn > 0 ? { z: zw - T } : { z: zw + T, ry: Math.PI });
  };
  const archHole = (x, y, w, h) => { const p = new THREE.Path(); const r = w / 2; p.moveTo(x - r, y); p.lineTo(x - r, y + h - r); p.absarc(x, y + h - r, r, Math.PI, 0, true); p.lineTo(x + r, y); p.lineTo(x - r, y); return p; };
  const circleHole = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
  // Near end (z1): doors 3.6 x 5 and a tall window above them.
  gable(z1, -1, [archHole(0, 0, 3.6, 5.0), archHole(0, 6.6, 4.2, 6.4)]);
  const winG = new THREE.ShapeGeometry(new THREE.Shape().moveTo(-2.1, 0).lineTo(2.1, 0).lineTo(2.1, 4.3).absarc(0, 4.3, 2.1, 0, Math.PI, false).lineTo(-2.1, 0), 20);
  b.add('window', winG, { y: 6.6, z: z1 + 0.25, ry: Math.PI });
  for (let k = -2; k <= 2; k++) b.add('iron', uvBox(0.05, 6.4, 0.05, 1), { x: k * 0.7, y: 6.6 + 3.2, z: z1 + 0.22 });
  for (let k = 1; k <= 7; k++) b.add('iron', uvBox(4.2, 0.05, 0.05, 1), { y: 6.6 + k * 0.8, z: z1 + 0.22 });
  // The doors: two leaves of planked oak with iron strap hinges, shut.
  for (const s of [-1, 1]) {
    b.add('timber', uvBox(1.78, 5.0, 0.12, TILE_M.timber, true), { x: s * 0.9, y: 2.5, z: z1 + 0.2 });
    for (const y of [0.8, 2.5, 4.1]) b.add('iron', uvBox(1.3, 0.09, 0.03, 1), { x: s * 1.05, y, z: z1 + 0.13 });
    b.add('brass', uvCylinder(0.05, 0.05, 0.05, 12, 1), { x: s * 0.2, y: 1.15, z: z1 + 0.12, rx: Math.PI / 2 });
  }
  // Far end (z0): the steam portal's arch and the clock's round opening.
  const steam = ports.find((p) => Math.abs(p.z - z0) < 0.01);
  gable(z0, 1, [archHole(steam.x, 0, steam.w, steam.h), circleHole(0, 11.4, 1.45)]);
  for (const s of [-1, 1]) b.box('stone', (W - steam.w) / 2 - 0.7, 0.85, 0.12, s * (steam.w / 2 + 0.65 + ((W - steam.w) / 2 - 0.7) / 2), 0, z0 + 0.06);

  // ── The cast-iron columns, on stone bases, with iron brackets up to the roof.
  const colTop = roofY(ax) - 0.4;
  for (const zc of room.columns.z) for (const s of [-1, 1]) {
    b.box('stone', 0.75, 0.35, 0.75, s * ax, 0, zc);
    b.add('iron', columnGeo(colTop - 0.35), { x: s * ax, y: 0.35, z: zc });
    // an iron beam along the aisle from column to column
    b.add('iron', uvBox(0.16, 0.42, 6, 1.5), { x: s * ax, y: colTop - 0.6, z: zc - 3 });
  }

  // ── The roof: a timber truss over every column pair, purlins, rafters and boarding, the upper
  // slopes glazed between the trusses.
  const trussZ = room.columns.z;
  for (const zt of trussZ) {
    for (const s of [-1, 1]) {
      // the principal rafter from the wall top to the ridge
      const len = Math.hypot(W / 2 + T, RISE + T * slope);
      b.add('timber', uvBox(len, 0.4, 0.26, TILE_M.timber), { x: s * (W / 4), y: (HW + ridge) / 2 - 0.35, z: zt, rz: -s * Math.atan(slope) });
      // curved arch braces from the column head up to the collar, in short straight pieces
      const cx = s * ax, cy = colTop - 0.2, ex = s * 3.2, ey = ridge - 3.2 * slope - 1.7;
      let px = cx, py = cy;
      for (let k = 1; k <= 7; k++) {
        const a = (k / 7) * Math.PI / 2;
        const qx = cx + (ex - cx) * Math.sin(a), qy = cy + (ey - cy) * (1 - Math.cos(a));
        const dx = qx - px, dy = qy - py, l = Math.hypot(dx, dy);
        b.add('timber', uvBox(l + 0.05, 0.26, 0.22, TILE_M.timber), { x: (px + qx) / 2, y: (py + qy) / 2, z: zt, rz: Math.atan2(dy, dx) });
        px = qx; py = qy;
      }
      // a queen post from the collar's end up to the rafter
      const qy0 = ey - 0.15, qy1 = roofY(3.2) - 0.5;
      b.box('timber', 0.22, qy1 - qy0, 0.22, s * 3.2, qy0, zt);
    }
    // the collar across, the king rod, the iron tie rod low across the nave
    b.box('timber', 6.6, 0.3, 0.24, 0, ridge - 3.2 * slope - 1.85, zt);
    b.add('iron', uvCylinder(0.03, 0.03, 2 * ax, 8, 1), { y: colTop - 0.25, z: zt, rz: Math.PI / 2 });
    b.add('iron', uvCylinder(0.025, 0.025, ridge - colTop - 0.2, 8, 1), { y: (ridge + colTop) / 2 - 0.3, z: zt });
    b.add('iron', uvCylinder(0.09, 0.09, 0.14, 12, 1), { y: colTop - 0.25, z: zt });
  }
  // Purlins along the hall, the ridge beam and the wall plates.
  for (const xp of [-8.6, -5.2, -1.4, 1.4, 5.2, 8.6]) b.box('timber', 0.18, 0.26, L, xp, roofY(xp) - 0.56, cz);
  b.box('timber', 0.24, 0.34, L, 0, ridge - 0.48, cz);
  for (const s of [-1, 1]) b.box('timber', 0.3, 0.24, L, s * (W / 2 - 0.1), HW - 0.24, cz);
  // The roof's underside: boards, and glazing on the upper slopes between the trusses.
  const glazed = (x) => Math.abs(x) > 1.5 && Math.abs(x) < 5.0;
  const bays = [z1, ...trussZ, z0];
  for (const s of [-1, 1]) {
    for (let i = 0; i < bays.length - 1; i++) {
      const za = bays[i], zb = bays[i + 1];
      for (const [xa, xb2] of [[0, 1.5], [1.5, 5.0], [5.0, W / 2 + T]]) {
        const xm = s * (xa + xb2) / 2, w = (xb2 - xa) / Math.cos(Math.atan(slope));
        const glass = glazed(xm) && za - zb > 4 && i > 0 && i < bays.length - 2;
        const key = glass ? 'glass' : 'boards';
        const g = glass ? new THREE.PlaneGeometry(w, za - zb - 0.5).rotateX(Math.PI / 2) : uvBox(w, 0.05, za - zb, TILE_M.planks);
        b.add(key, g, { x: xm, y: roofY(xm) - 0.42, z: (za + zb) / 2, rz: -s * Math.atan(slope) });
        if (glass) {
          for (let k = 1; k < 6; k++) b.add('iron', uvBox(w, 0.05, 0.05, 1), { x: xm, y: roofY(xm) - 0.46, z: zb + 0.25 + (k * (za - zb - 0.5)) / 6, rz: -s * Math.atan(slope) });
        }
      }
      // common rafters under the boards
      for (let zr = zb + 0.6; zr < za - 0.3; zr += 0.6) for (const [xa, xb2] of [[0, 1.5], [5.0, W / 2]]) {
        const xm = s * (xa + xb2) / 2, w = (xb2 - xa) / Math.cos(Math.atan(slope));
        b.add('timber', uvBox(w, 0.12, 0.07, TILE_M.timber), { x: xm, y: roofY(xm) - 0.52, z: zr, rz: -s * Math.atan(slope) });
      }
    }
  }

  // ── The workbenches, the display plinths and the notebook desk.
  for (const bench of room.benches) {
    if (bench.kind === 'desk') continue;
    addBench(b, bench);
    // a tool rack at the back edge, a few tools hanging
    const bx = bench.x, bz = bench.z - 0.36;
    b.box('timber', 1.8, 0.5, 0.04, bx, 0.92, bz);
    for (let k = -3; k <= 3; k++) b.add('iron', uvBox(0.02, 0.24 + Math.abs(k % 3) * 0.06, 0.012, 1), { x: bx + k * 0.24, y: 1.2, z: bz + 0.035 });
  }
  for (const p of room.plinths) {
    b.box('stone', p.w + 0.16, 0.14, p.d + 0.16, p.x, 0, p.z);
    b.box('stone', p.w * 0.8, p.h - 0.26, p.d * 0.8, p.x, 0.14, p.z);
    b.box('stone', p.w, 0.12, p.d, p.x, p.h - 0.12, p.z);
    b.add('brass', uvBox(0.42, 0.14, 0.01, 0.6), { x: p.x, y: p.h * 0.55, z: p.z + p.d * 0.4 + 0.006 });
  }
  const desk = room.benches.find((q) => q.kind === 'desk');
  if (desk) {
    // a writing desk with a sloped top, an open book and a green-shaded lamp
    b.box('timber', 0.75, 0.08, 1.5, desk.x, desk.top - 0.08, desk.z);
    for (const sz of [-1, 1]) b.box('timber', 0.7, desk.top - 0.08, 0.06, desk.x, 0, desk.z + sz * 0.7);
    b.box('timber', 0.06, 0.3, 1.5, desk.x - 0.34, desk.top, desk.z);
    b.add('planks', uvBox(0.36, 0.02, 0.5, 0.6), { x: desk.x + 0.05, y: desk.top + 0.01, z: desk.z + 0.05, rz: 0.08 });
    b.add('window', uvBox(0.33, 0.012, 0.23, 1), { x: desk.x + 0.05, y: desk.top + 0.03, z: desk.z - 0.07, rz: 0.08, ry: 0.06 });
    b.add('window', uvBox(0.33, 0.012, 0.23, 1), { x: desk.x + 0.05, y: desk.top + 0.03, z: desk.z + 0.17, rz: 0.08, ry: -0.06 });
    b.add('brass', uvCylinder(0.012, 0.012, 0.42, 8, 1), { x: desk.x - 0.15, y: desk.top + 0.21, z: desk.z - 0.45 });
    b.add('brass', uvCylinder(0.08, 0.1, 0.03, 16, 1), { x: desk.x - 0.15, y: desk.top + 0.015, z: desk.z - 0.45 });
    b.add('shade', new THREE.CylinderGeometry(0.06, 0.15, 0.1, 16, 1, true), { x: desk.x - 0.15, y: desk.top + 0.42, z: desk.z - 0.45 });
    b.add('globe', new THREE.SphereGeometry(0.035, 10, 6), { x: desk.x - 0.15, y: desk.top + 0.38, z: desk.z - 0.45 });
  }

  // ── Lamps: gasoliers over the nave, green-shaded lamps over the benches.
  const lamps = lampsOf(room.lamps);
  for (const l of lamps) {
    if (l.y > 5) {
      b.add('brass', uvCylinder(0.02, 0.02, colTop - l.y, 8, 1), { x: l.x, y: (colTop + l.y) / 2, z: l.z });
      b.add('brass', new THREE.TorusGeometry(0.42, 0.025, 6, 24), { x: l.x, y: l.y + 0.05, z: l.z, rx: Math.PI / 2 });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.add('brass', uvCylinder(0.012, 0.012, 0.42, 6, 1), { x: l.x + Math.cos(a) * 0.21, y: l.y + 0.05, z: l.z + Math.sin(a) * 0.21, rz: Math.PI / 2, ry: -a });
        b.add('globe', new THREE.SphereGeometry(0.09, 12, 8), { x: l.x + Math.cos(a) * 0.42, y: l.y + 0.2, z: l.z + Math.sin(a) * 0.42 });
      }
    } else if (l.y > 2.5) {
      b.add('iron', uvCylinder(0.012, 0.012, colTop - l.y, 6, 1), { x: l.x, y: (colTop + l.y) / 2, z: l.z });
      b.add('shade', new THREE.CylinderGeometry(0.07, 0.32, 0.22, 20, 1, true), { x: l.x, y: l.y + 0.06, z: l.z });
      b.add('globe', new THREE.SphereGeometry(0.07, 10, 8), { x: l.x, y: l.y, z: l.z });
    }
  }

  const built = b.build('hall-structure');
  for (const m of built.children) if (['glass', 'window', 'globe'].includes(m.name)) m.userData.noShadow = true;
  group.add(built);

  // The clock over the far portal.
  const clockTex = clockTexture();
  const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.6, emissive: 0x3a3020, emissiveMap: clockTex, emissiveIntensity: 0.25 });
  disposables.push(clockTex, clockMat);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), clockMat);
  clock.position.set(0, 11.4, z0 + 0.12);
  group.add(clock);
  const hands = [];
  for (const [len, wdt] of [[0.85, 0.07], [1.2, 0.045]]) {
    const hg = new THREE.BoxGeometry(wdt, len, 0.02); hg.translate(0, len / 2 - 0.15, 0);
    const h = new THREE.Mesh(hg, mats.iron);
    h.position.set(0, 11.4, z0 + 0.16);
    group.add(h); hands.push(h);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.07, 8, 48), mats.iron);
  rim.position.set(0, 11.4, z0 + 0.14);
  group.add(rim);

  // ── The portals.
  const portals = ports.map((p) => {
    const r = ROOMS[p.to];
    const portal = buildPortal(p, { name: r.name, period: r.period });
    group.add(portal.group);
    return portal;
  });
  for (const p of portals) lamps.push(...p.lamps);
  if (isPi() && pi().merge) mergeDoorways(group, portals); // Pi mode: the seven doorways' stone, brass and iron in five draws, not thirty

  // ── The air: cones under the lamps, the sun's shafts through the glazing, dust in both.
  const sun = room.sun;
  const cones = lamps.filter((l) => l.y > 2.5 && l.shadow).map((l) => ({ x: l.x, y: l.y, z: l.z, h: l.y, r: l.y > 5 ? 3.2 : 1.3, color: l.color, power: l.y > 5 ? 0.35 : 0.6 }));
  const shafts = [];
  for (let i = 1; i < bays.length - 2; i++) {
    const za = bays[i], zb = bays[i + 1];
    if (za - zb < 4) continue;
    for (const s of [-1, 1]) shafts.push({ x: s * 3.25, y: roofY(3.25) - 0.5, z: (za + zb) / 2, len: 16, w: 1.5, d: (za - zb) * 0.42, dir: sun.dir, color: 0xfff0dc, power: 0.55 });
  }
  const air = buildAtmosphere({ cones, shafts, vents: [], motes });
  group.add(air.group);

  const light = { lamps, area: room.area, sun: { ...sun, color: new THREE.Color(sun.color).getHex(), box: [x0, z0, x1, z1], height: ridge }, hemi: { sky: new THREE.Color(room.hemi.sky).getHex(), ground: new THREE.Color(room.hemi.ground).getHex(), intensity: room.hemi.intensity } };
  return {
    group, light, portals,
    update(t) {
      for (const p of portals) p.update(t);
      air.update(t);
      // the clock keeps the page's own time
      const d = new Date(), hrs = (d.getHours() % 12) + d.getMinutes() / 60, mins = d.getMinutes() + d.getSeconds() / 60;
      hands[0].rotation.z = -(hrs / 12) * Math.PI * 2; hands[1].rotation.z = -(mins / 60) * Math.PI * 2;
    },
    dispose() {
      for (const p of portals) p.dispose();
      air.dispose();
      for (const d of disposables) d.dispose();
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) m.dispose?.();
    },
  };
}
