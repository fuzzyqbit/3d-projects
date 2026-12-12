// The hall's display: what the player has finished, standing where everyone passing can see it.
//
//   furnishHall(room)                    the cases' solid boxes, added to the hall once (before its
//                                        collider is made), so the inventor walks round them
//   displayLayout(room) -> {tables, cabinets, plinths, solids, inventionSlots, experimentSlots, machineSlots}
//   createDisplay({content, quality}) -> { group, sync(progress) (a promise), sketch(kind, id, renderer, progress), dispose() }
//
// THE LAYOUT. Each period's display stands in the side aisle just before its own doorway, against
// the wall, where it blocks no one: the workshops' scale models on oak model tables down the west
// wall (smithy, Nile, Greek and Roman), the labs' apparatus in glazed oak cabinets down the east wall
// (1660s, 1700s, 1800s). The two engines stand on the two great plinths flanking the engine house's
// doorway at the far end. The four plinths down the nave, by the free workshop's benches, carry the
// player's own machines from the free workshop.
//
// THE MODELS are built from the same part and glass models as the benches (art/parts.js,
// art/glassware.js): a finished invention stands as its parts stood when it ran, a model maker's
// scale model on an oak baseboard with an engraved brass plate. A display model leaves out what
// runs deep underground (the mine's pump rods), and its glass is a cheap look-alike, so the hall
// keeps one render pass. Everything static is merged per material: the whole display is a few
// dozen draw calls however much is finished.
//
// THE SKETCH for the notebook: the same model drawn once into a small off-screen picture with the
// game's renderer, then inked like an engraved plate (outlines from the surface's turn, hatching
// from its shade) in sepia on transparent ground, so the page's paper shows through.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from '../core/geom.js';
import { ROOMS } from '../core/rooms.js';
import { createBuilder, uvBox, uvCylinder } from './kit.js';
import { surfaceMaterial, TILE_M } from './surfaces.js';
import { partModel, loadParts } from '../art/parts.js';
import { glassware } from '../art/glassware.js';
import { liquidMaterial } from '../art/materials.js';
import { shortName } from '../core/notebook.js';
import { MAX_MACHINES } from '../core/save.js';
import { layoutAt } from '../core/guide.js';
import { ropePaths } from '../core/rope-paths.js';

// The content the display was made with (for the models' ropes).
const made = { content: null };

// ── Where things stand ───────────────────────────────────────────────────────────────────────────

const TABLE = { len: 3.6, d: 0.75, top: 0.82 };
const CAB = { len: 3.0, d: 0.55, h: 2.2, shelves: [0.36, 0.92, 1.48], shelfH: 0.48, cols: 3, fill: [1, 2, 0] }; // fill: eye level first
// The display for each period: which wall, and how far down the hall (z), just before its doorway.
const PERIOD_AT = {
  smithy: { side: -1, z: -4.6 }, nile: { side: -1, z: -18 }, classical: { side: -1, z: -30 },
  lab1660: { side: 1, z: -4.6 }, lab1700: { side: 1, z: -18 }, lab1800: { side: 1, z: -30 },
};
const WALL_FOOT = 0.14; // the stone plinth along the foot of each wall

/** Where every display case, slot and plinth is in the hall. Pure (no drawing). */
export function displayLayout(room = ROOMS.hall, content = null) {
  const { x0, x1 } = room.size;
  const tables = [], cabinets = [], solids = [];
  for (const [period, at] of Object.entries(PERIOD_AT)) {
    const wall = at.side < 0 ? x0 : x1;
    const isLab = ROOMS[period]?.kind === 'lab';
    const d = isLab ? CAB.d : TABLE.d;
    const x = wall - at.side * (WALL_FOOT + d / 2);
    const piece = { period, x, z: at.z, len: isLab ? CAB.len : TABLE.len, d, h: isLab ? CAB.h : TABLE.top, side: at.side, face: -at.side };
    (isLab ? cabinets : tables).push(piece);
    solids.push(box(x - d / 2, 0, at.z - piece.len / 2, x + d / 2, piece.h, at.z + piece.len / 2, { mat: 'display', id: `display-${period}` }));
  }
  const records = (kind) => (kind === 'invention' ? content?.inventions : content?.experiments) ?? null;
  // The workshops' tables: as many slots as the room has inventions (at least two), along the table.
  const inventionSlots = [];
  for (const t of tables) {
    const ids = (records('invention') ?? []).filter((r) => r.room === t.period).map((r) => r.id);
    const n = Math.max(ids.length || 3, 2), w = t.len / n;
    for (let i = 0; i < n; i++) {
      inventionSlots.push({ period: t.period, id: ids[i] ?? null, x: t.x, y: t.h, z: t.z + t.len / 2 - w * (i + 0.5), along: w - 0.12, across: t.d - 0.16, h: 0.78, face: t.face, kind: 'table' });
    }
  }
  // The great plinths by the engine house's doorway: the steam engines.
  const big = room.plinths.filter((p) => p.w > 1.1).sort((a, b) => a.x - b.x);
  const steamIds = (records('invention') ?? []).filter((r) => r.room === 'steam').map((r) => r.id);
  big.forEach((p, i) => inventionSlots.push({ period: 'steam', id: steamIds[i] ?? null, x: p.x, y: p.h, z: p.z, along: p.w - 0.16, across: p.d - 0.16, h: 1.1, face: 1, faceZ: true, kind: 'plinth' }));
  // The cabinets: four to a shelf, three shelves.
  const experimentSlots = [];
  for (const c of cabinets) {
    const ids = (records('experiment') ?? []).filter((r) => r.room === c.period).map((r) => r.id);
    const w = (c.len - 0.2) / CAB.cols;
    let k = 0;
    for (const si of CAB.fill) for (let i = 0; i < CAB.cols; i++, k++) {
      const sy = CAB.shelves[si];
      experimentSlots.push({ period: c.period, id: ids[k] ?? null, x: c.x + c.face * 0.02, y: sy, z: c.z + (c.len - 0.2) / 2 - w * (i + 0.5), along: w - 0.08, across: c.d - 0.2, h: CAB.shelfH - 0.06, face: c.face, kind: 'shelf' });
    }
  }
  // The nave's plinths, by the free workshop's benches: the player's own machines.
  const machineSlots = room.plinths.filter((p) => p.w <= 1.1).sort((a, b) => b.z - a.z || a.x - b.x).slice(0, MAX_MACHINES)
    .map((p, i) => ({ index: i, x: p.x, y: p.h, z: p.z, along: p.w - 0.12, across: p.d - 0.12, h: 0.9, face: p.x < 0 ? 1 : -1, kind: 'plinth' }));
  return { tables, cabinets, solids, inventionSlots, experimentSlots, machineSlots };
}

/** Add the display's solid boxes to the hall's (once). Call before the hall's collider is made. */
export function furnishHall(room = ROOMS.hall) {
  if (room._displaySolids) return room._displaySolids;
  const { solids } = displayLayout(room);
  room.boxes.push(...solids);
  room._displaySolids = solids;
  return solids;
}

// ── Materials ────────────────────────────────────────────────────────────────────────────────────

let shared = null;
function sharedMaterials() {
  if (shared) return shared;
  shared = {
    timber: surfaceMaterial('panel', { color: 0xd8c0a4 }, 'panel-display'),
    brass: surfaceMaterial('brass'),
    baize: new THREE.MeshStandardMaterial({ color: 0x23392a, roughness: 0.95, metalness: 0 }),
    pane: new THREE.MeshStandardMaterial({ color: 0xdfe9e4, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.05, depthWrite: false }),
    displayGlass: new THREE.MeshStandardMaterial({ color: 0x7f9c8c, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.2 }),
    shade: new THREE.MeshStandardMaterial({ color: 0x1e3a2a, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide }),
    globe: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.52).multiplyScalar(4) }),
    iron: surfaceMaterial('iron'),
    ink: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    normal: new THREE.MeshNormalMaterial(),
  };
  shared.pane.userData.noShadow = true;
  return shared;
}

// Glass and liquids that the hall would need a transmission pass for get a look-alike instead.
const swapped = new Map();
function displayMaterial(m) {
  if (!m || Array.isArray(m)) return m;
  if (!(m.transmission > 0)) return m;
  if (swapped.has(m)) return swapped.get(m);
  const S = sharedMaterials();
  let out;
  if (m.userData?.glass || /^glass/.test(m.name)) out = S.displayGlass;
  else {
    out = new THREE.MeshStandardMaterial({ color: m.color?.clone() ?? new THREE.Color(0xcfe0e8), roughness: 0.1, metalness: 0, transparent: true, opacity: 0.7 });
    if (m.attenuationColor) out.color.lerp(m.attenuationColor, 0.5);
  }
  swapped.set(m, out);
  return out;
}

// ── Labels: one canvas of brass plates and paper cards ───────────────────────────────────────────

const ATLAS = { w: 2048, h: 2048, cw: 512, ch: 128 };
function createAtlas() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = ATLAS.w; c.height = ATLAS.h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  let next = 0;
  const cols = ATLAS.w / ATLAS.cw;
  return {
    texture: tex,
    reset() { next = 0; g.clearRect(0, 0, ATLAS.w, ATLAS.h); },
    /** Draw a label; returns its cell's uv rectangle. style: 'brass' | 'card' | 'blank'. */
    label(line1, line2, style = 'brass') {
      const i = next++ % ((ATLAS.w / ATLAS.cw) * (ATLAS.h / ATLAS.ch));
      const x = (i % cols) * ATLAS.cw, y = Math.floor(i / cols) * ATLAS.ch, W = ATLAS.cw, H = ATLAS.ch;
      g.save();
      g.translate(x, y);
      if (style === 'brass') {
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#e6c27a'); grad.addColorStop(0.5, '#c99a4c'); grad.addColorStop(1, '#9a7034');
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(255,240,200,${Math.random() * 0.08})`; g.fillRect(0, Math.random() * H, W, 1); }
        g.strokeStyle = 'rgba(60,36,10,0.7)'; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = 'rgba(70,40,12,0.85)';
        for (const [sx, sy] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20]]) { g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.fill(); }
        g.fillStyle = '#3a220c'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `600 ${line1.length > 26 ? 30 : 36}px Georgia, "Times New Roman", serif`;
        g.fillText(line1.toUpperCase(), W / 2, line2 ? H * 0.4 : H / 2, W - 50);
        if (line2) { g.font = 'italic 25px Georgia, serif'; g.fillText(line2, W / 2, H * 0.72, W - 60); }
      } else {
        g.fillStyle = style === 'blank' ? '#d8ccae' : '#efe4c8'; g.fillRect(0, 0, W, H);
        for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(120,90,40,${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 2 + Math.random() * 14, 0, 7); g.fill(); }
        g.strokeStyle = 'rgba(80,50,20,0.5)'; g.lineWidth = 2; g.strokeRect(6, 6, W - 12, H - 12);
        g.fillStyle = style === 'blank' ? 'rgba(60,40,20,0.45)' : '#2a1a0c'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `${style === 'blank' ? 'italic ' : ''}${line1.length > 30 ? 28 : 34}px "Snell Roundhand", "Apple Chancery", "Bradley Hand", Georgia, serif`;
        g.fillText(line1, W / 2, line2 ? H * 0.4 : H / 2, W - 40);
        if (line2) { g.font = 'italic 24px Georgia, serif'; g.fillText(line2, W / 2, H * 0.74, W - 40); }
      }
      g.restore();
      tex.needsUpdate = true;
      return { u0: x / ATLAS.w, u1: (x + W) / ATLAS.w, v0: 1 - (y + H) / ATLAS.h, v1: 1 - y / ATLAS.h };
    },
    dispose() { tex.dispose(); },
  };
}
/** A flat label of w x h facing +z, its uvs on an atlas cell. */
function labelGeo(w, h, cell) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * (cell.u1 - cell.u0), cell.v0 + uv.getY(i) * (cell.v1 - cell.v0));
  return g;
}

// ── The furniture ────────────────────────────────────────────────────────────────────────────────

function buildFurniture(layout) {
  const S = sharedMaterials();
  const b = createBuilder({ timber: S.timber, brass: S.brass, baize: S.baize, pane: S.pane, shade: S.shade, globe: S.globe, iron: S.iron });
  const lamps = [];
  // A green-shaded lamp on an iron bracket from the wall, lighting the display below it.
  const bracketLamp = (wallX, side, y, z, reachOut, power) => {
    const lx = wallX - side * reachOut;
    b.add('iron', uvBox(0.04, 0.16, 0.08, 1), { x: wallX - side * 0.16, y: y + 0.32, z });
    b.add('iron', uvCylinder(0.012, 0.012, reachOut, 8, 1), { x: (wallX - side * 0.16 + lx) / 2, y: y + 0.36, z, rz: Math.PI / 2 });
    b.add('iron', uvCylinder(0.008, 0.008, 0.3, 6, 1), { x: lx, y: y + 0.21, z });
    b.add('shade', new THREE.CylinderGeometry(0.06, 0.2, 0.16, 20, 1, true), { x: lx, y: y + 0.04, z });
    b.add('globe', new THREE.SphereGeometry(0.05, 10, 8), { x: lx, y: y, z });
    lamps.push({ x: lx, y: y - 0.05, z, color: 0xffb466, power, range: 5.5, flicker: 0.02 });
  };
  const T = TILE_M.panel ?? 1;
  // Model tables: an oak frame on turned legs, a baize top in a moulded rim, a brass rail.
  for (const t of layout.tables) {
    const ry = 0, L = t.len, D = t.d, H = t.h;
    b.add('timber', uvBox(D, 0.06, L, T), { x: t.x, y: H - 0.03, z: t.z, ry });
    b.add('baize', uvBox(D - 0.08, 0.008, L - 0.08, 1), { x: t.x, y: H + 0.004, z: t.z });
    for (const s of [-1, 1]) {
      b.add('timber', uvBox(D + 0.03, 0.035, 0.04, T), { x: t.x, y: H + 0.017, z: t.z + s * (L / 2 - 0.02) });
      b.add('timber', uvBox(0.04, 0.035, L, T), { x: t.x + s * (D / 2 - 0.02), y: H + 0.017, z: t.z });
    }
    b.add('timber', uvBox(D - 0.1, 0.12, L - 0.1, T), { x: t.x, y: H - 0.12, z: t.z }); // the apron
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) {
      const lx = t.x + sx * (D / 2 - 0.07), lz = t.z + sz * (L / 2 - 0.07);
      const pts = [[0.03, 0], [0.034, 0.03], [0.026, 0.08], [0.022, H * 0.45], [0.032, H * 0.5], [0.024, H * 0.56], [0.03, H - 0.2], [0.03, H - 0.12]].map(([r, y]) => new THREE.Vector2(r, y));
      const leg = new THREE.LatheGeometry(pts, 10);
      b.add('timber', leg, { x: lx, z: lz });
    }
    // A low brass rail along the front, on little posts.
    const fx = t.x + t.face * (D / 2 - 0.03);
    b.add('brass', uvCylinder(0.006, 0.006, L - 0.1, 8, 1), { x: fx, y: H + 0.09, z: t.z, rx: Math.PI / 2 });
    for (let k = -3; k <= 3; k++) b.add('brass', uvCylinder(0.006, 0.008, 0.09, 8, 1), { x: fx, y: H + 0.045, z: t.z + k * (L - 0.1) / 6 });
    const wallX = t.x - t.face * (D / 2 + WALL_FOOT);
    for (const dz of [-0.95, 0.95]) bracketLamp(wallX, -t.face, 2.05, t.z + dz, D * 0.55 + WALL_FOOT, 70);
  }
  // Cabinets: an oak carcass with a cornice and plinth, three shelves, glazed doors in four leaves.
  for (const c of layout.cabinets) {
    const L = c.len, D = c.d, H = c.h, fx = c.x + c.face * D / 2, bx = c.x - c.face * D / 2;
    b.add('timber', uvBox(0.03, H, L, T), { x: bx + c.face * 0.015, y: H / 2, z: c.z }); // back
    for (const s of [-1, 1]) b.add('timber', uvBox(D, H, 0.04, T), { x: c.x, y: H / 2, z: c.z + s * (L / 2 - 0.02) }); // ends
    b.add('timber', uvBox(D + 0.02, 0.12, L + 0.02, T), { x: c.x, y: 0.06, z: c.z }); // plinth
    b.add('timber', uvBox(D + 0.08, 0.05, L + 0.1, T), { x: c.x + c.face * 0.02, y: H + 0.025, z: c.z }); // top
    b.add('timber', uvBox(D + 0.12, 0.06, L + 0.16, T), { x: c.x + c.face * 0.03, y: H + 0.08, z: c.z }); // cornice
    b.add('timber', uvBox(0.05, 0.1, L, T), { x: fx, y: H - 0.05, z: c.z }); // frieze
    for (const sy of CAB.shelves) b.add('timber', uvBox(D - 0.06, 0.024, L - 0.08, T), { x: c.x, y: sy - 0.012, z: c.z });
    // The doors: four glazed leaves, with stiles, rails and glazing bars, small brass knobs.
    const leaves = 3, lw = (L - 0.08) / leaves, y0 = 0.14, y1 = H - 0.1;
    for (let i = 0; i < leaves; i++) {
      const zc = c.z - (L - 0.08) / 2 + lw * (i + 0.5);
      for (const s of [-1, 1]) b.add('timber', uvBox(0.03, y1 - y0, 0.045, T), { x: fx + c.face * 0.015, y: (y0 + y1) / 2, z: zc + s * (lw / 2 - 0.0225) });
      for (const yy of [y0 + 0.03, y1 - 0.03, (y0 + y1) / 2]) b.add('timber', uvBox(0.03, 0.05, lw, T), { x: fx + c.face * 0.015, y: yy, z: zc });
      b.add('pane', new THREE.PlaneGeometry(lw - 0.08, y1 - y0 - 0.1), { x: fx + c.face * 0.012, y: (y0 + y1) / 2, z: zc, ry: c.face > 0 ? Math.PI / 2 : -Math.PI / 2 });
      if (i === 1) for (const kz of [-1, 1]) b.add('brass', new THREE.SphereGeometry(0.014, 10, 8), { x: fx + c.face * 0.045, y: (y0 + y1) / 2, z: zc + kz * (lw / 2 - 0.05) });
    }
    // Two lamps on brass arms over the cornice, lighting the shelves through the glass.
    for (const dz of [-0.75, 0.75]) {
      const lx = fx + c.face * 0.42, lz = c.z + dz;
      b.add('brass', uvCylinder(0.01, 0.01, 0.48, 8, 1), { x: (fx + lx) / 2, y: H + 0.16, z: lz, rz: Math.PI / 2 });
      b.add('shade', new THREE.CylinderGeometry(0.05, 0.16, 0.13, 20, 1, true), { x: lx, y: H + 0.08, z: lz });
      b.add('globe', new THREE.SphereGeometry(0.04, 10, 8), { x: lx, y: H + 0.04, z: lz });
      lamps.push({ x: lx, y: H - 0.02, z: lz, color: 0xffbe78, power: 80, range: 5, flicker: 0.02 });
    }
  }
  const g = b.build('display-furniture');
  for (const m of g.children) { m.castShadow = m.name !== 'pane' && m.name !== 'globe'; m.receiveShadow = true; if (m.name === 'pane' || m.name === 'globe') { m.renderOrder = m.name === 'pane' ? 2 : 0; m.userData.noShadow = true; } }
  g.userData.lamps = lamps;
  return g;
}

// ── The models ───────────────────────────────────────────────────────────────────────────────────

/** Where each part of an invention stands when it is finished: the last move of each, or its layout. */
export function finalPoses(inv) {
  return Object.fromEntries(layoutAt(inv, inv.steps.length));
}

/** An invention as it stood when it ran (or as the record lays it out), as one group. Its ropes and
 * chains run where the solver puts them (core/rope-paths.js): over the sheaves, along an arch head's
 * face and down, a hauling rope out to its crew; with no content to solve by, they lie coiled. */
export function inventionModel(inv, poses = null, content = made.content) {
  const root = new THREE.Group();
  root.name = `model:${inv.id}`;
  const at = poses && Object.keys(poses).length ? poses : finalPoses(inv);
  const paths = content ? ropePaths(inv, at, content) : {};
  const parts = [];
  for (const p of inv.parts) {
    const pose = at[p.ref];
    if (!pose) continue;
    const params = { ...(p.params || {}), ...(p.buildParams || {}) };
    const run = paths[p.ref];
    let m;
    if (run) {
      try { m = partModel(p.defId, { params, ref: p.ref, path: runPoints(run) }); } catch { continue; }
      root.add(m.object3D); // the path is in the build's frame
      parts.push(m);
      continue;
    }
    try { m = partModel(p.defId, { params, ref: p.ref }); } catch { continue; }
    m.object3D.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    m.object3D.quaternion.set(pose.quat.x, pose.quat.y, pose.quat.z, pose.quat.w);
    root.add(m.object3D);
    parts.push(m);
  }
  root.updateMatrixWorld(true);
  // Leave out what runs deep underground (a mine's pump rods), unless that is most of the thing.
  const deep = parts.filter((m) => new THREE.Box3().setFromObject(m.object3D).min.y < -6);
  if (deep.length && deep.length < parts.length / 2) for (const m of deep) { root.remove(m.object3D); m.dispose(); }
  return root;
}

/** A rope's run as points for its model: straight lengths kept straight (a point every 0.3 m), and
 * a free end run on, sagging a little to the ground or hanging. */
function runPoints({ points, tail }) {
  const P = points.map((q) => [q.x, q.y, q.z]);
  if (tail) {
    const a = P[P.length - 1], b = [a[0] + tail.x, Math.max(0.02, a[1] + tail.y), a[2] + tail.z];
    if (tail.y >= 0) P.push([a[0] + tail.x * 0.5, Math.max(0.02, a[1] + tail.y * 0.3 - 0.25), a[2] + tail.z * 0.5]);
    P.push(b);
  }
  const out = [P[0]];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.3));
    for (let j = 1; j <= n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, a[2] + ((b[2] - a[2]) * j) / n]);
  }
  return out;
}

/** A free-workshop machine as the player saved it. */
export function machineModel(machine) {
  const root = new THREE.Group();
  root.name = `machine:${machine.id}`;
  for (const p of machine.parts) {
    let m;
    try { m = partModel(p.defId, { params: p.params, ref: p.ref }); } catch { continue; }
    m.object3D.position.set(p.pos.x, p.pos.y, p.pos.z);
    m.object3D.quaternion.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w);
    root.add(m.object3D);
  }
  root.updateMatrixWorld(true);
  return root;
}

// Each experiment's apparatus, set out to show what it found: [model id, opts, x, z, set(model)].
const APPARATUS = {
  'air-pump': [['boyle-air-pump', {}, 0, 0, (m) => m.set?.('inside', 'bladder')]],
  'spring-of-the-air': [['j-tube', {}, 0, 0]],
  'newton-prism': [['newton-prism', {}, 0, 0]],
  'florentine-thermometer': [['florentine-thermometer', {}, 0, 0]],
  'catching-gases': [['retort', {}, -0.12, 0], ['gas-jar', {}, 0.12, 0, (m) => m.gas?.setFraction?.(0.6)]],
  'fixed-air': [['flask', {}, -0.1, 0, (m) => { const L = Object.values(m.liquids)[0]; L?.setMaterial?.(liquidMaterial('water', '#e9e6dc')); L?.setFraction?.(0.45); }], ['gas-jar', {}, 0.12, 0, (m) => m.gas?.setFraction?.(1)]],
  'inflammable-air': [['flask', {}, -0.12, 0, (m) => Object.values(m.liquids)[0]?.setFraction?.(0.35)], ['gas-jar', {}, 0.1, 0, (m) => m.gas?.setFraction?.(1)], ['splint', {}, 0.0, 0.08]],
  'oxygen': [['retort', {}, -0.12, 0], ['gas-jar', {}, 0.12, 0, (m) => m.gas?.setFraction?.(0.8)]],
  'leyden-jar': [['leyden-jar', {}, 0, 0]],
  'water-from-two-airs': [['spark-globe', {}, 0, 0]],
  'mass-never-lost': [['balance', {}, 0, 0], ['sealed-retort', {}, 0.0, 0.12]],
  'fahrenheit-thermometer': [['fahrenheit-thermometer', {}, 0, 0]],
  'volta-pile': [['voltaic-pile', {}, 0, 0]],
  'splitting-water': [['electrolysis-cell', {}, 0, 0]],
  'electromagnet': [['electromagnet-bench', {}, 0, 0]],
};
/** An experiment's apparatus as one group. */
export function apparatusModel(id, record = null) {
  const root = new THREE.Group();
  root.name = `apparatus:${id}`;
  const list = APPARATUS[id] ?? (record?.setup?.tools ?? []).slice(0, 2).map((t, i) => [t, {}, i * 0.2 - 0.1, 0]);
  for (const [gid, opts, x, z, set] of list) {
    let m;
    try { m = glassware(gid, opts); } catch { continue; }
    try { set?.(m); } catch { /* a model without that control */ }
    m.object3D.position.set(x, 0, z);
    root.add(m.object3D);
  }
  root.updateMatrixWorld(true);
  return root;
}

/**
 * Fit a model into a slot: its long side along the slot, scaled down (never up) to fit, standing on
 * the slot's floor, centred. The slot's `face` is the way a viewer looks from (+1 or -1 along x, or
 * along z when faceZ).
 */
function fitInto(model, slot, margin = 0.9, grow = 1) {
  const holder = new THREE.Group();
  holder.add(model);
  model.updateMatrixWorld(true);
  let bb = new THREE.Box3().setFromObject(model);
  if (bb.isEmpty()) return holder;
  let size = bb.getSize(new THREE.Vector3());
  // The slot runs along z (tables, shelves) or along x (the far plinths): turn the model's long side that way.
  const alongZ = !slot.faceZ;
  if ((alongZ && size.x > size.z) || (!alongZ && size.z > size.x)) { model.rotation.y = Math.PI / 2; model.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(model); size = bb.getSize(new THREE.Vector3()); }
  const along = alongZ ? size.z : size.x, across = alongZ ? size.x : size.z;
  const s = Math.min(grow, (slot.along * margin) / Math.max(along, 1e-3), (slot.across * margin) / Math.max(across, 1e-3), (slot.h * margin) / Math.max(size.y, 1e-3));
  const c = bb.getCenter(new THREE.Vector3());
  model.position.x -= c.x; model.position.z -= c.z; model.position.y -= bb.min.y;
  holder.scale.setScalar(s);
  holder.position.set(slot.x, slot.y, slot.z);
  return holder;
}

/** Bake a group's visible meshes into one mesh per material (and attribute set). */
function mergeStatic(root, name) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const loose = [];
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const mat = displayMaterial(o.material);
    if (Array.isArray(mat)) { const c = o.clone(); c.matrix.copy(o.matrixWorld); c.matrixAutoUpdate = false; loose.push(c); return; }
    let g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const want = ['position', 'normal', 'uv', ...(mat.vertexColors ? ['color'] : [])];
    if (mat.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    for (const k of Object.keys(g.attributes)) if (!want.includes(k)) g.deleteAttribute(k);
    for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
    if (g.attributes.color && g.attributes.color.itemSize !== 3) g.deleteAttribute('color');
    const key = `${mat.uuid}|${Object.keys(g.attributes).sort().join(',')}`;
    if (!buckets.has(key)) buckets.set(key, { mat, list: [] });
    buckets.get(key).list.push(g);
  });
  const out = new THREE.Group();
  out.name = name;
  for (const { mat, list } of buckets.values()) {
    const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (list.length > 1) for (const g of list) g.dispose();
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !mat.transparent;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    if (mat.transparent) { mesh.renderOrder = 1; mesh.userData.noShadow = true; }
    out.add(mesh);
  }
  for (const c of loose) out.add(c);
  return out;
}

function disposeModel(root) { root.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); }

// ── The display ──────────────────────────────────────────────────────────────────────────────────

const periodLine = (room) => ROOMS[room]?.period ?? '';
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function createDisplay({ content, room = ROOMS.hall } = {}) {
  made.content = content ?? null;
  const layout = displayLayout(room, content);
  const group = new THREE.Group();
  group.name = 'display';
  const furniture = buildFurniture(layout);
  group.add(furniture);
  const lamps = furniture.userData.lamps ?? [];
  const atlas = createAtlas();
  const S = sharedMaterials();
  const plateMat = atlas ? new THREE.MeshStandardMaterial({ map: atlas.texture, metalness: 0.75, roughness: 0.38 }) : S.brass;
  const cardMat = atlas ? new THREE.MeshStandardMaterial({ map: atlas.texture, metalness: 0, roughness: 0.9 }) : S.baize;
  let shown = null, signature = '', busy = null;
  const sketches = new Map();
  const recordOf = (kind, id) => (kind === 'invention' ? content.invention?.(id) ?? content.inventions.find((r) => r.id === id) : content.experiment?.(id) ?? content.experiments.find((r) => r.id === id)) ?? null;

  /** A slot's baseboard and plate (tables and plinths) or its card (shelves). */
  function dressSlot(b, slot, line1, line2, style) {
    const yaw = slot.faceZ ? 0 : slot.face > 0 ? Math.PI / 2 : -Math.PI / 2;
    const fx = slot.faceZ ? 0 : slot.face, fz = slot.faceZ ? slot.face : 0;
    if (slot.kind !== 'shelf') {
      const bw = slot.faceZ ? slot.along : slot.across, bd = slot.faceZ ? slot.across : slot.along;
      b.add('timber', uvBox(bw, 0.03, bd, TILE_M.panel ?? 1), { x: slot.x, y: slot.y + 0.015, z: slot.z });
      if (atlas) {
        // An engraved plate on a little sloped block at the front of the baseboard.
        const cell = atlas.label(line1, line2, style === 'blank' ? 'blank' : 'brass');
        const off = slot.across / 2 - 0.04, px = slot.x + fx * off, pz = slot.z + fz * off;
        const tilt = new THREE.Euler(-0.75, yaw, 0, 'YXZ');
        const rot = new THREE.Matrix4().makeRotationFromEuler(tilt);
        const n = new THREE.Vector3(0, 0, 1).applyMatrix4(rot);
        const bc = new THREE.Vector3(px - fx * 0.016, slot.y + 0.05, pz - fz * 0.016);
        const block = uvBox(0.24, 0.06, 0.05, 1);
        block.applyMatrix4(rot);
        b.add('timber', block, { x: bc.x, y: bc.y, z: bc.z });
        const geo = labelGeo(0.22, 0.052, cell);
        geo.applyMatrix4(rot);
        b.add(style === 'blank' ? 'card' : 'plate', geo, { x: bc.x + n.x * 0.0265, y: bc.y + n.y * 0.0265, z: bc.z + n.z * 0.0265 });
      }
    } else if (atlas) {
      const cell = atlas.label(line1, line2, style === 'blank' ? 'blank' : 'card');
      const off = slot.across / 2 + 0.03;
      b.add('card', labelGeo(0.14, 0.035, cell), { x: slot.x + fx * off, y: slot.y + 0.03, z: slot.z + fz * off, ry: yaw, rx: -0.6 * 0 });
    }
  }

  async function build(progress) {
    await loadParts();
    atlas?.reset();
    const b = createBuilder({ timber: S.timber, plate: plateMat, card: cardMat });
    const models = new THREE.Group();
    const done = progress?.done ?? {};
    for (const slot of layout.inventionSlots) {
      if (!slot.id) continue;
      const inv = recordOf('invention', slot.id);
      if (!inv) continue;
      if (done[slot.id]) {
        const fitted = fitInto(inventionModel(inv, done[slot.id].poses), { ...slot, y: slot.y + 0.03 });
        models.add(fitted);
        dressSlot(b, slot, cap(shortName(inv.name)), periodLine(inv.room), 'brass');
      } else dressSlot(b, slot, 'Yet to be built', `a place kept for ${ROOMS[inv.room]?.name ?? 'its room'}`, 'blank');
    }
    for (const slot of layout.experimentSlots) {
      if (!slot.id) continue;
      const rec = recordOf('experiment', slot.id);
      if (!rec) continue;
      if (done[slot.id]) {
        // Glassware is small: shown up to half as large again as life, so it reads through the glass.
        models.add(fitInto(apparatusModel(slot.id, rec), slot, 0.85, 1.5));
        dressSlot(b, slot, cap(shortName(rec.name)), rec.card?.when?.split(/[;,(]/)[0]?.trim() ?? '', 'card');
      } else dressSlot(b, slot, 'yet to come', '', 'blank');
    }
    (progress?.machines ?? []).slice(0, layout.machineSlots.length).forEach((m, i) => {
      const slot = layout.machineSlots[i];
      models.add(fitInto(machineModel(m), { ...slot, y: slot.y + 0.03 }));
      dressSlot(b, slot, m.recognised?.name ?? m.name, m.recognised ? 'of your own making' : 'from the free workshop', 'brass');
    });
    const merged = mergeStatic(models, 'display-models');
    disposeModel(models);
    const labels = b.build('display-labels');
    const out = new THREE.Group();
    out.add(merged, labels);
    return out;
  }

  const sig = (p) => JSON.stringify([Object.keys(p?.done ?? {}).sort(), Object.fromEntries(Object.entries(p?.done ?? {}).map(([k, v]) => [k, v.poses ? Object.keys(v.poses).length : 0])), (p?.machines ?? []).map((m) => m.id)]);

  return {
    group, layout,
    /** The display's own lamps (for the hall's light pool). */
    lamps,
    /** Show what this progress has finished (rebuilds only when that changed). */
    async sync(progress) {
      const s = sig(progress);
      if (s === signature) return busy ?? false;
      signature = s;
      const job = (busy = build(progress).then((next) => {
        if (busy !== job) { disposeModel(next); return false; }
        if (shown) { group.remove(shown); disposeModel(shown); }
        shown = next;
        group.add(next);
        busy = null;
        return true;
      }).catch((err) => { console.warn('display:', err); busy = null; return false; }));
      return job;
    },
    /**
     * An inked plate of a finished piece for the notebook: a canvas (w x h at 2x), or null where
     * there is no renderer. kind: 'invention' | 'experiment' | 'machine'.
     */
    async sketch(kind, id, renderer, progress = null, { w = 960, h = 660 } = {}) {
      const key = `${kind}:${id}:${kind === 'invention' ? Object.keys(progress?.done?.[id]?.poses ?? {}).length : ''}`;
      if (sketches.has(key)) return sketches.get(key);
      if (!renderer || typeof document === 'undefined') return null;
      await loadParts();
      let model = null;
      if (kind === 'invention') { const inv = recordOf('invention', id); if (inv) model = inventionModel(inv, progress?.done?.[id]?.poses); }
      else if (kind === 'experiment') model = apparatusModel(id, recordOf('experiment', id));
      else if (kind === 'machine') { const m = progress?.machines?.find((x) => x.id === id) ?? progress?.machineCards?.find((x) => x.id === id && x.parts?.length); if (m) model = machineModel(m); }
      if (!model) return null;
      const canvas = inkPlate(renderer, model, w, h);
      disposeModel(model);
      sketches.set(key, canvas);
      return canvas;
    },
    dispose() {
      if (shown) disposeModel(shown);
      disposeModel(furniture);
      atlas?.dispose();
      plateMat.dispose?.(); cardMat.dispose?.();
      sketches.clear();
    },
  };
}

// ── The inked plate ──────────────────────────────────────────────────────────────────────────────

/** Draw a model off-screen twice (shade, then the surface's turn) and ink it like an engraving. */
export function inkPlate(renderer, model, w, h) {
  const S = sharedMaterials();
  const scene = new THREE.Scene();
  scene.add(model);
  model.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(model);
  const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.05);
  const cam = new THREE.PerspectiveCamera(28, w / h, radius * 0.05, radius * 20);
  // A three-quarter view from the front left, a little above, as a draughtsman draws a machine.
  const dir = new THREE.Vector3(0.62, 0.42, 0.66).normalize();
  if (size.x < size.z * 0.6) dir.set(0.8, 0.42, 0.35).normalize();
  const fit = radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * (w > h ? 0.82 : 1);
  cam.position.copy(c).addScaledVector(dir, fit);
  cam.lookAt(c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.copy(c).add(new THREE.Vector3(-0.5, 1, 0.8).multiplyScalar(radius * 4));
  key.target.position.copy(c);
  scene.add(key, key.target);
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.enabled };
  const read = (mat) => {
    scene.overrideMaterial = mat;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, cam);
    const px = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    return px;
  };
  let shade, turn;
  try {
    renderer.shadowMap.enabled = false;
    shade = read(S.ink);
    turn = read(S.normal);
  } finally {
    renderer.setRenderTarget(prev.target);
    renderer.setClearColor(prev.color, prev.alpha);
    renderer.shadowMap.enabled = prev.shadows;
    scene.overrideMaterial = null;
    rt.dispose();
    scene.remove(model);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  const img = g.createImageData(w, h);
  const at = (x, y) => ((h - 1 - y) * w + x) * 4; // the render target reads bottom row first
  const lum = new Float32Array(w * h), alpha = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y), k = y * w + x;
    alpha[k] = shade[i + 3] / 255;
    lum[k] = Math.pow((shade[i] * 0.3 + shade[i + 1] * 0.59 + shade[i + 2] * 0.11) / 255, 1 / 2.2);
  }
  const nAt = (x, y, ch) => turn[at(Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))) + ch] / 255;
  const aAt = (x, y) => alpha[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const INK = [52, 32, 16];
  for (let y = 0; y < h; y++) {
    const wob = Math.sin(y * 0.045) * 1.6 + Math.sin(y * 0.17) * 0.6;
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      // Outlines: where the surface turns sharply, or the silhouette.
      let e = 0;
      for (let ch = 0; ch < 3; ch++) {
        const gx = nAt(x + 1, y, ch) - nAt(x - 1, y, ch), gy = nAt(x, y + 1, ch) - nAt(x, y - 1, ch);
        e += gx * gx + gy * gy;
      }
      const ea = Math.abs(aAt(x + 1, y) - aAt(x - 1, y)) + Math.abs(aAt(x, y + 1) - aAt(x, y - 1));
      let ink = Math.min(1, Math.sqrt(e) * 1.6 + ea * 1.2);
      if (alpha[k] > 0.5) {
        // Hatching: the darker the shade, the more layers of lines, each at its own slope.
        const t = 1 - lum[k];
        const xx = x + wob;
        if (t > 0.28 && ((xx + y) % 7 + 7) % 7 < 1.3) ink = Math.max(ink, 0.55 + (t - 0.28));
        if (t > 0.5 && ((xx - y) % 6 + 6) % 6 < 1.2) ink = Math.max(ink, 0.6);
        if (t > 0.72 && ((xx + 2 * y) % 5 + 5) % 5 < 1.1) ink = Math.max(ink, 0.75);
        if (t > 0.88) ink = Math.max(ink, 0.5);
      }
      const o = k * 4;
      img.data[o] = INK[0]; img.data[o + 1] = INK[1]; img.data[o + 2] = INK[2];
      img.data[o + 3] = Math.round(Math.min(1, ink) * 235);
    }
  }
  g.putImageData(img, 0, 0);
  // Crop to the drawing and fit it back into the plate with an even margin.
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (img.data[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return canvas;
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, pad = 0.07;
  const k = Math.min((w * (1 - 2 * pad)) / cw, (h * (1 - 2 * pad)) / ch, 1.5);
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const o = out.getContext('2d');
  o.imageSmoothingQuality = 'high';
  o.drawImage(canvas, x0, y0, cw, ch, (w - cw * k) / 2, (h - ch * k) / 2, cw * k, ch * k);
  return out;
}
