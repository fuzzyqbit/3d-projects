// The early-nineteenth-century electrical laboratory (docs/research/labs.md, "lab1800"): a more
// ordered room than the chemist's, part laboratory and part lecture theatre, about 1800-1830.
// - Raked galleries down both long walls: two mahogany tiers with a balustrade, where an audience
//   sat to watch, and tall sash windows above them onto a London dusk of roofs and chimneys.
// - A blackboard on the far wall behind the lecture bench, chalked with the pile, the two gases
//   from water and the needle over a wire; a mahogany lectern beside it.
// - Batteries: a long trough battery of copper and zinc plates cemented across a wooden trough of
//   acid on its stand (Cruickshank's kind), a second under it, green and white crusts on the metal,
//   copper wires to brass binding posts; a battery of Leyden jars in a box, a gold-leaf
//   electroscope; coils of copper wire.
// - Brass, glass and mahogany: a glass-fronted case of instruments in each corner; Henry's kind of
//   great horseshoe electromagnet, wound with many turns of silk-covered wire, hung in its frame
//   with its armature and weight; books and papers.
// - Light from three Argand lamps hung over the benches, where the room's lamps are, and gas jets
//   on brass brackets between the windows (dressing; gas lighting spread in London in the 1820s).
// Nothing stands on the benches or in the way to them.
import * as THREE from 'three';
import { rng } from '../paint.js';
import {
  PI, ATLAS, GLOW, createDresser, resolveMaterials, disposeDressing, flame, turned, table, bookRow, vessel, SHAPES, lamp, lathe, faceBox, spine,
} from './lab-kit.js';

const WIN = { w: 1.2, h: 2.5, y: 1.9 };
const WINDOWS = [-2.6, -5.0, -7.4];
const GAS = [-3.8, -6.2];
const TIER = { z0: -8.3, z1: -1.5, x1: 5.55, x2: 6.0, h1: 0.4, h2: 0.8 };

export const SHELL = {
  openings: WINDOWS.flatMap((at) => [{ side: 'x0', at, ...WIN }, { side: 'x1', at, ...WIN }]),
  shafts: [],
};

export function dressRoom(scene, room, quality = 'high', { materials } = {}) {
  const M = resolveMaterials('lab1800', quality, materials, { windowLight: 0.8 });
  const d = createDresser((k) => M.get(k));
  const r = rng(1800);
  const { x0, x1, z0, z1, height: H } = room.size;
  const lamps = [];
  const MH = 'mahogany';

  // ── Skirting and a picture rail.
  d.tag('trim');
  // (the near wall's skirting stops at the two doors out to the street, where the world has them)
  const near = room.world ? [[-3.3 - x0, (x0 - 3.3) / 2], [x1 - 3.3, (x1 + 3.3) / 2]] : [[-2.2 - x0, (x0 - 2.2) / 2], [x1 - 2.2, (x1 + 2.2) / 2]];
  for (const [len, mx, mz, ry] of [[z1 - z0, x0, (z0 + z1) / 2, PI / 2], [z1 - z0, x1, (z0 + z1) / 2, -PI / 2], [x1 - x0, (x0 + x1) / 2, z0, 0], ...near.map(([l, m]) => [l, m, z1, PI])]) {
    const n = [Math.sin(ry), Math.cos(ry)];
    d.box(MH, len, 0.2, 0.03, mx + n[0] * 0.015, 0, mz + n[1] * 0.015, ry);
    d.box(MH, len, 0.06, 0.04, mx + n[0] * 0.02, 4.55, mz + n[1] * 0.02, ry);
  }

  // ── The doors out to the street beside the way back (the world's gates): mahogany architraves round
  // them on this side, a transom over each.
  if (room.world) {
    d.tag('doors');
    for (const g of room.world.gates ?? []) {
      if (g.side !== 'z1') continue;
      for (const k of [-1, 1]) d.box(MH, 0.12, g.h + 0.12, 0.05, g.at + k * (g.w / 2 + 0.06), 0, z1 - 0.025);
      d.box(MH, g.w + 0.36, 0.14, 0.06, g.at, g.h, z1 - 0.03);
      d.box(MH, g.w + 0.5, 0.06, 0.12, g.at, g.h + 0.14, z1 - 0.06);
    }
  }

  // ── The galleries: two tiers down each long wall, a balustrade along the front, a bench on the
  // upper tier against the wall.
  d.tag('galleries');
  for (const s of [-1, 1]) {
    const len = TIER.z1 - TIER.z0, cz = (TIER.z0 + TIER.z1) / 2, xw = s * 6.5;
    const mid = (a, b) => s * (a + b) / 2;
    d.box(MH, 6.5 - TIER.x1, TIER.h1, len, mid(TIER.x1, 6.5), 0, cz);
    d.box(MH, 6.5 - TIER.x2, TIER.h2 - TIER.h1, len, mid(TIER.x2, 6.5), TIER.h1, cz);
    d.box('planks', 6.5 - TIER.x1 + 0.03, 0.03, len + 0.03, mid(TIER.x1 - 0.03, 6.5), TIER.h1 - 0.015, cz);
    d.box('planks', 6.5 - TIER.x2 + 0.03, 0.03, len + 0.03, mid(TIER.x2 - 0.03, 6.5), TIER.h2 - 0.015, cz);
    // nosings, and a cushion strip where the first row sits on the step above
    d.box(MH, 0.06, 0.05, len, s * (TIER.x1 + 0.0), TIER.h1 - 0.03, cz);
    d.box('atlas', 0.32, 0.04, len - 0.1, s * (TIER.x2 + 0.16), TIER.h2 + 0.015, cz, 0, { rect: ATLAS.leather, color: 0x5a2a20 });
    // the upper bench and its back rail
    d.box(MH, 0.3, 0.04, len - 0.2, s * 6.32, TIER.h2 + 0.42, cz);
    for (let z = TIER.z0 + 0.4; z < TIER.z1 - 0.2; z += 1.1) d.box(MH, 0.26, 0.42, 0.04, s * 6.32, TIER.h2, z);
    d.box(MH, 0.04, 0.12, len - 0.2, s * 6.46, TIER.h2 + 0.78, cz);
    // the balustrade on the front of the first tier, with an opening at each end
    const bx = s * (TIER.x1 + 0.05), ry = 0;
    d.box(MH, 0.07, 0.05, len - 1.2, bx, 1.0, cz, ry);
    d.box(MH, 0.05, 0.04, len - 1.2, bx, TIER.h1 + 0.04, cz, ry);
    for (let z = TIER.z0 + 0.6; z <= TIER.z1 - 0.6 + 1e-6; z += 0.24) turned(d, MH, bx, TIER.h1 + 0.08, z, 0.6 - 0.08, 0.022, 'baluster');
    for (const z of [TIER.z0 + 0.6, TIER.z1 - 0.6]) d.box(MH, 0.08, 0.68, 0.08, bx, TIER.h1, z);
    // a few things left on the seats: a hat, a book, papers
    d.add('atlas', faceBox(0.15, 0.03, 0.21, [null, null, { r: ATLAS.leather, c: 0x3a2a20 }, null, { r: spine(5 + (s > 0 ? 3 : 0)), c: 0xffffff }, null], { r: ATLAS.pages, c: 0xffffff }), { x: s * 6.3, y: TIER.h2 + 0.475, z: -3.1 + s * 0.6, ry: 0.4 * s });
    d.add('atlas', new THREE.PlaneGeometry(0.2, 0.28), { x: s * 6.15, y: TIER.h2 + 0.04, z: -6.4 + s * 0.4, rx: -PI / 2, rz: 0.6 * s }, { rect: ATLAS.ms2 });
    d.add('atlas', lathe([[0.001, 0.13], [0.1, 0.13], [0.1, 0.125], [0.075, 0.12], [0.07, 0.0], [0.001, 0]], 16), { x: s * 6.28, y: TIER.h2 + 0.46, z: -4.4 - s * 0.5 }, { rect: ATLAS.leather, color: 0x1a1614 });
    void xw;
  }

  // ── The tall sash windows above the galleries.
  d.tag('windows');
  for (const s of [-1, 1]) for (const zc of WINDOWS) {
    const { w, h, y } = WIN, gx = s * (6.5 + 0.22), ry = s > 0 ? -PI / 2 : PI / 2;
    for (const [ly, lh] of [[y + 0.05, h / 2 - 0.05], [y + h / 2, h / 2 - 0.05]]) d.add('window', new THREE.PlaneGeometry(w - 0.1, lh), { x: gx, y: ly + lh / 2, z: zc, ry });
    for (const [yy, hh] of [[y, 0.06], [y + h / 2 - 0.03, 0.06], [y + h - 0.06, 0.06]]) d.box(MH, 0.08, hh, w, gx - s * 0.03, yy, zc);
    for (const k of [-1, 1]) d.box(MH, 0.08, h, 0.06, gx - s * 0.03, y, zc + k * (w / 2 - 0.03));
    d.box('planks', 0.42, 0.04, w + 0.12, s * 6.62, y - 0.04, zc);
    // architraves round the opening on the wall
    for (const k of [-1, 1]) d.box(MH, 0.03, h + 0.12, 0.09, s * (6.5 - 0.015), y - 0.06, zc + k * (w / 2 + 0.045));
    d.box(MH, 0.03, 0.12, w + 0.18, s * (6.5 - 0.015), y + h, zc);
  }

  // ── The blackboard and lectern on the far wall, behind the lecture bench.
  d.tag('blackboard');
  {
    const bw = 2.8, bh = 1.4, by = 1.1;
    d.add('atlas', new THREE.PlaneGeometry(bw, bh), { x: 0, y: by + bh / 2, z: z0 + 0.045 }, { rect: ATLAS.board });
    d.box(MH, bw + 0.2, bh + 0.2, 0.03, 0, by - 0.1, z0 + 0.015);
    for (const [w, h, x, y] of [[bw + 0.2, 0.08, 0, by - 0.1], [bw + 0.2, 0.08, 0, by + bh + 0.02], [0.08, bh, -bw / 2 - 0.06, by], [0.08, bh, bw / 2 + 0.06, by]]) d.box(MH, w, h, 0.06, x, y, z0 + 0.04);
    d.box(MH, bw, 0.03, 0.1, 0, by - 0.12, z0 + 0.09);
    for (const [x, a] of [[-0.6, 0.2], [-0.52, -0.1], [0.8, 0.5]]) d.add('atlas', new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), { x, y: by - 0.08, z: z0 + 0.1, rz: PI / 2, ry: a }, { rect: ATLAS.white, color: 0xf4f2ea });
    d.box('atlas', 0.12, 0.04, 0.06, 0.35, by - 0.09, z0 + 0.1, 0.1, { rect: ATLAS.sack, color: 0x8a7a6a });
    // the lectern
    const lx = -1.8, lz = z0 + 1.25;
    d.box(MH, 0.36, 0.06, 0.36, lx, 0, lz);
    turned(d, MH, lx, 0.06, lz, 1.0, 0.05, 'column');
    d.add(MH, new THREE.BoxGeometry(0.5, 0.04, 0.4), { x: lx, y: 1.12, z: lz, rx: 0.35 });
    d.add('atlas', faceBox(0.42, 0.015, 0.3, [null, null, { r: ATLAS.ms1, c: 0xffffff }, null, null, null], { r: ATLAS.pages, c: 0xffffff }), { x: lx, y: 1.15, z: lz, rx: 0.35 });
  }

  // ── The trough batteries on their stand by the far wall, west.
  d.tag('troughs');
  {
    const tx = -4.6, tz = z0 + 0.42, ty = 0.66, len = 2.3;
    table(d, MH, tx, tz, 2.6, 0.5, ty, 0, { legR: 0.034 });
    d.box(MH, 2.4, 0.03, 0.4, tx, 0.2, tz);
    for (const [y, l] of [[ty, len], [0.23, len * 0.8]]) {
      d.box(MH, l, 0.2, 0.2, tx, y, tz);
      d.add('glass', new THREE.PlaneGeometry(l - 0.04, 0.16), { x: tx, y: y + 0.185, z: tz, rx: -PI / 2 }, { color: 0x6a8a6a });
      const n = Math.floor((l - 0.1) / 0.05);
      for (let i = 0; i < n; i++) {
        const x = tx - l / 2 + 0.06 + i * 0.05;
        d.box('copper', 0.004, 0.2, 0.17, x, y + 0.012, tz);
        d.box('pewter', 0.005, 0.2, 0.17, x + 0.012, y + 0.012, tz, 0, { color: 0x9a9c98 });
        if (r() < 0.5) d.box('atlas', 0.02, 0.008, 0.03 + r() * 0.06, x + 0.006, y + 0.21, tz + (r() - 0.5) * 0.1, 0, { rect: ATLAS.white, color: r() < 0.5 ? 0xd8e8d0 : 0x7ab08a });
      }
      // the wires from the ends to brass binding posts
      for (const k of [-1, 1]) {
        const ex = tx + k * (l / 2 - 0.03);
        d.add('brass', new THREE.CylinderGeometry(0.018, 0.02, 0.05, 10), { x: ex, y: y + 0.24, z: tz + 0.06 });
        d.rod('copper', [ex, y + 0.26, tz + 0.06], [ex + k * 0.05, y + 0.45, tz + 0.12], 0.004, 5);
        d.rod('copper', [ex + k * 0.05, y + 0.45, tz + 0.12], [tx + k * 0.12, y + 0.55, tz + 0.15], 0.004, 5);
      }
    }
    // coils of copper wire on the floor beside it
    for (const [x, z, n, rr] of [[-2.95, z0 + 0.35, 6, 0.13], [-2.7, z0 + 0.62, 4, 0.09]]) for (let k = 0; k < n; k++) d.add('copper', new THREE.TorusGeometry(rr + (k % 2) * 0.004, 0.008, 5, 28), { x, y: 0.01 + k * 0.016, z, rx: PI / 2 });
  }

  // ── The Leyden battery and an electroscope on a table by the far wall, east; a glass-fronted
  // case of instruments in the corner.
  d.tag('leyden');
  {
    const lx = 3.2, lz = z0 + 0.4, ty = 0.78;
    table(d, MH, lx, lz, 1.8, 0.55, ty, 0, { legR: 0.032 });
    d.box(MH, 0.64, 0.12, 0.44, lx - 0.3, ty, lz);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = lx - 0.5 + i * 0.2, z = lz - 0.14 + j * 0.14, h = 0.3, rr = 0.06;
      d.add('glass', lathe(SHAPES.jar(h, rr), 16), { x, y: ty + 0.02, z }, { color: 0xe0ece0 });
      d.add('pewter', lathe([[rr * 1.01, 0], [rr * 1.01, h * 0.6]], 16), { x, y: ty + 0.025, z }, { color: 0xc8c8c0 });
      d.cyl('atlas', rr * 0.85, rr * 0.8, 0.02, x, ty + 0.02 + h, z, 12, { rect: ATLAS.cork, color: 0x4a2a18 });
      d.rod('brass', [x, ty + h, z], [x, ty + h + 0.12, z], 0.004, 6);
      d.add('brass', new THREE.SphereGeometry(0.016, 10, 8), { x, y: ty + h + 0.14, z });
    }
    for (let j = 0; j < 3; j++) d.rod('brass', [lx - 0.5, ty + 0.46, lz - 0.14 + j * 0.14], [lx - 0.1, ty + 0.46, lz - 0.14 + j * 0.14], 0.004, 5);
    d.rod('brass', [lx - 0.3, ty + 0.46, lz - 0.14], [lx - 0.3, ty + 0.46, lz + 0.14], 0.004, 5);
    // the discharger, a jointed brass rod with glass handle, lying by it
    d.rod('brass', [lx + 0.1, ty + 0.02, lz + 0.12], [lx + 0.42, ty + 0.02, lz - 0.05], 0.004, 5);
    d.rod('glass', [lx + 0.26, ty + 0.02, lz + 0.03], [lx + 0.3, ty + 0.2, lz + 0.05], 0.01, 8, { color: 0xe8f0e8 });
    // the gold-leaf electroscope
    vessel(d, lx + 0.6, ty, lz - 0.05, [[0.06, 0], [0.065, 0.02], [0.065, 0.18], [0.04, 0.22], [0.02, 0.24]], { tint: 0xe8f0e8 });
    d.cyl('brass', 0.022, 0.022, 0.02, lx + 0.6, ty + 0.24, lz - 0.05, 12);
    d.add('brass', new THREE.SphereGeometry(0.02, 10, 8), { x: lx + 0.6, y: ty + 0.28, z: lz - 0.05 });
    d.rod('brass', [lx + 0.6, ty + 0.24, lz - 0.05], [lx + 0.6, ty + 0.1, lz - 0.05], 0.002, 4);
    for (const a of [-0.25, 0.25]) d.add('brass', new THREE.PlaneGeometry(0.012, 0.05), { x: lx + 0.6 + a * 0.04, y: ty + 0.075, z: lz - 0.05, rz: a });
    // books and a coil
    bookRow(d, r, (x, y, z) => ({ x: lx + 0.62 + x, y, z: lz + 0.12 + z }), 0, 0, 0.22, ty, 0.24, { gaps: 0 });
    for (let k = 0; k < 4; k++) d.add('copper', new THREE.TorusGeometry(0.07, 0.007, 5, 24), { x: lx + 0.2, y: ty + 0.01 + k * 0.014, z: lz + 0.12, rx: PI / 2 });
  }
  const glassCase = (cx, cz, ry, w, fill) => {
    const c = Math.cos(ry), sn = Math.sin(ry), dep = 0.45;
    const at = (lx, lz) => ({ x: cx + lx * c + lz * sn, z: cz - lx * sn + lz * c });
    let p = at(0, dep / 2);
    d.box(MH, w, 0.9, dep, p.x, 0, p.z, ry);
    d.box(MH, w + 0.06, 0.04, dep + 0.04, p.x, 0.9, p.z, ry);
    for (const k of [-1, 1]) { p = at(k * w / 4, dep + 0.005); d.box(MH, w / 2 - 0.1, 0.7, 0.02, p.x, 0.1, p.z, ry); }
    // the glazed upper part: posts, top, back, shelves, glass front and sides
    const top = 2.45, y0 = 0.94;
    for (const k of [-1, 1]) for (const m of [0.04, dep - 0.04]) { p = at(k * (w / 2 - 0.03), m); d.box(MH, 0.05, top - y0, 0.05, p.x, y0, p.z, ry); }
    p = at(0, dep / 2); d.box(MH, w + 0.1, 0.1, dep + 0.06, p.x, top, p.z, ry);
    p = at(0, 0.02); d.box(MH, w - 0.04, top - y0, 0.02, p.x, y0, p.z, ry);
    for (const y of [1.4, 1.9]) { p = at(0, dep / 2); d.box(MH, w - 0.08, 0.025, dep - 0.06, p.x, y, p.z, ry); }
    p = at(0, dep - 0.01); d.add('glass', new THREE.PlaneGeometry(w - 0.06, top - y0), { x: p.x, y: (top + y0) / 2, z: p.z, ry }, { color: 0xc8d8d0 });
    p = at(0, dep - 0.01); d.box(MH, 0.03, top - y0, 0.03, p.x, y0, p.z, ry);
    for (const k of [-1, 1]) { p = at(k * (w / 2 - 0.01), dep / 2); d.add('glass', new THREE.PlaneGeometry(dep - 0.06, top - y0), { x: p.x, y: (top + y0) / 2, z: p.z, ry: ry + PI / 2 }, { color: 0xc8d8d0 }); }
    fill(at, [y0 + 0.01, 1.425, 1.925]);
  };
  const instruments = (at, ys) => {
    // a pile in its glass-rod frame, brass conductors on glass pillars, a compass box, a coil,
    // jars and a voltameter tube
    let p = at(-0.35, 0.22);
    for (let k = 0; k < 22; k++) d.cyl(k % 3 === 2 ? 'atlas' : k % 3 ? 'pewter' : 'copper', 0.03, 0.03, 0.008, p.x, ys[0] + k * 0.009, p.z, 14, k % 3 === 2 ? { rect: ATLAS.leather, color: 0x4a3020 } : { color: 0x9a9c98 });
    for (const k of [-1, 1]) d.rod('glass', [p.x + k * 0.045, ys[0], p.z], [p.x + k * 0.045, ys[0] + 0.24, p.z], 0.005, 6, { color: 0xe8f0e8 });
    p = at(0.1, 0.22); d.rod('glass', [p.x, ys[0], p.z], [p.x, ys[0] + 0.22, p.z], 0.01, 8, { color: 0xe8f0e8 }); d.add('brass', new THREE.SphereGeometry(0.06, 16, 12), { x: p.x, y: ys[0] + 0.28, z: p.z });
    p = at(0.38, 0.22); d.box(MH, 0.16, 0.05, 0.16, p.x, ys[0], p.z); d.add('glass', new THREE.CircleGeometry(0.065, 16), { x: p.x, y: ys[0] + 0.052, z: p.z, rx: -PI / 2 }, { color: 0xe8f0e8 }); d.box('pewter', 0.11, 0.004, 0.01, p.x, ys[0] + 0.054, p.z, 0.6, { color: 0x2a2a2a });
    p = at(-0.3, 0.22); for (let k = 0; k < 5; k++) d.add('copper', new THREE.TorusGeometry(0.06, 0.006, 5, 20), { x: p.x, y: ys[1] + 0.01 + k * 0.012, z: p.z, rx: PI / 2 });
    p = at(0.05, 0.22); vessel(d, p.x, ys[1], p.z, SHAPES.jar(0.2, 0.06), { tint: 0xd8e8e0, fill: 0.5, contents: 0x6a8aa0 });
    p = at(0.35, 0.22); d.add('brass', lathe([[0.06, 0], [0.06, 0.02], [0.015, 0.03], [0.012, 0.25], [0.03, 0.26], [0.001, 0.27]], 14), { x: p.x, y: ys[1], z: p.z });
    p = at(-0.2, 0.22); d.add('brass', new THREE.TorusGeometry(0.1, 0.008, 6, 30), { x: p.x, y: ys[2] + 0.18, z: p.z }); d.cyl(MH, 0.06, 0.07, 0.06, p.x, ys[2], p.z, 12); d.rod('brass', [p.x, ys[2] + 0.06, p.z], [p.x, ys[2] + 0.08, p.z], 0.01);
    p = at(0.25, 0.22); vessel(d, p.x, ys[2], p.z, SHAPES.bottle(0.24, 0.055), { tint: 0x8a6a3a, fill: 0.6, contents: 0x3a2a1a, labelled: 3 });
  };
  glassCase(5.35, z0, 0, 1.6, instruments);
  glassCase(-4.3, z1, PI, 1.7, instruments);

  // ── Henry's kind of electromagnet in its frame on a table by the door, east, with coils.
  d.tag('henry');
  {
    const hx = 4.1, hz = z1 - 0.45, ty = 0.78;
    table(d, MH, hx, hz, 1.5, 0.6, ty, 0, { legR: 0.032 });
    for (const k of [-1, 1]) d.box(MH, 0.06, 0.8, 0.06, hx + k * 0.3, ty, hz);
    d.box(MH, 0.7, 0.07, 0.08, hx, ty + 0.8, hz);
    d.rod('iron', [hx, ty + 0.8, hz], [hx, ty + 0.64, hz], 0.006);
    // the horseshoe, poles down, its legs wound thick with silk-covered wire
    d.add('iron', new THREE.TorusGeometry(0.09, 0.028, 10, 18, PI), { x: hx, y: ty + 0.56, z: hz });
    for (const k of [-1, 1]) {
      d.rod('iron', [hx + k * 0.09, ty + 0.56, hz], [hx + k * 0.09, ty + 0.36, hz], 0.028, 12);
      d.cyl('atlas', 0.052, 0.052, 0.16, hx + k * 0.09, ty + 0.38, hz, 18, { rect: ATLAS.sack, color: 0x3a5a3a });
    }
    d.box('iron', 0.3, 0.05, 0.06, hx, ty + 0.3, hz);
    d.rod('iron', [hx, ty + 0.3, hz], [hx, ty + 0.18, hz], 0.005);
    d.cyl('iron', 0.05, 0.05, 0.1, hx, ty + 0.06, hz, 14);
    d.add('iron', new THREE.TorusGeometry(0.015, 0.004, 4, 10), { x: hx, y: ty + 0.17, z: hz });
    for (const [x, n] of [[hx - 0.58, 6], [hx + 0.55, 5]]) for (let k = 0; k < n; k++) d.add('copper', new THREE.TorusGeometry(0.09, 0.008, 5, 26), { x, y: ty + 0.01 + k * 0.015, z: hz + 0.05, rx: PI / 2 });
    // and a stack of books with papers
    let yy = ty;
    for (let k = 0; k < 3; k++) { const t = 0.04; d.add('atlas', faceBox(0.22, t, 0.3, [{ r: ATLAS.pages, c: 0xffffff }, { r: spine(11 + k), c: 0xffffff }, { r: ATLAS.leather, c: 0x5a2a1a }, null, null, null], { r: ATLAS.pages, c: 0xffffff }), { x: hx + 0.5, y: yy + t / 2, z: hz - 0.12, ry: 0.1 * k }); yy += t; }
  }

  // ── The lamps: an Argand lamp hung over each bench where the room's lamps are, and gas jets on
  // brass brackets between the windows.
  d.tag('lamps');
  for (const l of room.lamps) {
    const { x, z } = l, y = l.y;
    d.rod('brass', [x, H, z], [x, y + 0.42, z], 0.012, 8);
    d.add('brass', lathe([[0.001, 0], [0.05, 0.01], [0.07, 0.05], [0.04, 0.09], [0.012, 0.12]], 14), { x, y: y + 0.34, z });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2; d.rod('brass', [x, y + 0.36, z], [x + Math.cos(a) * 0.2, y + 0.2, z + Math.sin(a) * 0.2], 0.006, 5); }
    d.add('brass', new THREE.TorusGeometry(0.2, 0.03, 8, 32), { x, y: y + 0.18, z, rx: PI / 2 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2 + PI / 3; d.rod('brass', [x + Math.cos(a) * 0.2, y + 0.18, z + Math.sin(a) * 0.2], [x, y - 0.03, z], 0.005, 5); }
    d.cyl('brass', 0.022, 0.026, 0.06, x, y - 0.08, z, 12);
    d.add('glass', new THREE.CylinderGeometry(0.022, 0.028, 0.26, 14, 1, true), { x, y: y + 0.08, z }, { color: 0xf0f4f0 });
    d.add('glass', new THREE.SphereGeometry(0.15, 22, 14, 0, PI * 2, PI * 0.25, PI * 0.6), { x, y: y + 0.02, z }, { color: 0xffffff });
    flame(d, x, y - 0.03, z, 0.07);
  }
  for (const s of [-1, 1]) for (const z of GAS) {
    const wx = s * 6.5, y = 2.45;
    d.cyl('brass', 0.04, 0.04, 0.02, wx - s * 0.01, y - 0.05, z, 12, { at: { rz: PI / 2 } });
    d.rod('brass', [wx, y - 0.05, z], [wx - s * 0.28, y - 0.12, z], 0.012, 8);
    d.rod('brass', [wx - s * 0.28, y - 0.12, z], [wx - s * 0.3, y, z], 0.01, 8);
    d.add('brass', new THREE.SphereGeometry(0.018, 8, 6), { x: wx - s * 0.18, y: y - 0.09, z });
    d.cyl('brass', 0.008, 0.012, 0.03, wx - s * 0.3, y, z, 8);
    flame(d, wx - s * 0.3, y + 0.03, z, 0.08, { kind: 'gas' });
    lamps.push(lamp(wx - s * 0.32, y + 0.08, z, 0xffd890, 32, 4.5, { flicker: 0.04 }));
  }

  const group = d.build('dress-lab1800');
  scene.add(group);
  return {
    group, lamps, pieces: d.pieces,
    update(t) { M.tick?.(t); },
    dispose() { disposeDressing(group, M); },
  };
}
