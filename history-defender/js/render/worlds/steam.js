// The steam world's art: a Cornish copper and tin mine in the 1770s, laid out by the world's data
// (docs/js/worlds/steam.js). Granite and killas country under a blowing Atlantic sky: the engine
// house clad in rubble stone, its bob wall and the great beam out over the engine shaft, the pump
// rod going down, the bob plat, shear legs and a capstan; the stack with its smoke; the pump's
// water down a launder into a stream stained red with iron; the horse whim turning, its ropes over
// the whim shaft's headframe and the kibbles coming up; burrows of grey spoil; the dressing floors
// where bal maidens spall and cob the ore, the ore bins, the cobbing shed, the stamps worked by an
// overshot wheel on a tall launder from the leat; the count house among sycamores, the smiths' and
// carpenters' shops and their sawpit; the miners' cottages, thatched and slated, their gardens,
// furze ricks, washing and the well; Cornish hedges round small fields, moor of gorse and heather,
// old shafts; far off the sea and its cliffs, a carn with its tors, other mines smoking inland and a
// church tower. Facts from docs/research/workshops-steam-and-parts.md; the calls made are noted
// where they are made. Nothing is downloaded; everything is drawn in code.
import * as THREE from 'three';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, waterMaterial, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo,
  tubeGeo, farPaint, ridgeGeo, atlasUV, fxBy, PROFILES, ropeCoilGeo,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople, pathOf, alongPath } from '../world-kit/people.js';
import { figuresFor, PALETTES } from '../world-kit/costumes.js';
import { localFrame } from '../world-kit/props.js';
import { indoorLight, roomInside } from '../world-kit/indoor.js';
import { rng } from '../paint.js';
import { SHELL, ENGINE } from '../rooms/steam.js';
import {
  HOUSE, PORCH, DOORS, STACK, SHAFT, COLLAR, CAPSTAN, WHIM, WHIM_SHAFT, DRESS, SHED, STAMPS, BINS, COUNT, SHOPS, COTTAGES, WELL, POND,
  TRACK, LANE, LAUNDER, STREAM, LEAT, LEAT_Y, FLUME, TAIL, BURROWS, OLD_SHAFTS, HEDGE_RUNS, HEDGE_GAPS, PIT, SEA_Y, FAR, COAST, landAt,
} from '../../worlds/steam.js';

const SUN = [0.56, -0.84, -0.48];
/** The wind: from the south-west, carrying the smoke away north-east. */
const WIND = [0.62, 0, -0.78];
const WALL = 'steamrubble', SLATE = 'steamslate', THATCH = 'steamthatch', GROUND = 'steamground';

// ── Painted surfaces of the place.
const { texture, shade, mixc } = PAINT;
/** Rubble walling: granite and killas stones of every size in rough courses, lime mortar, lichen. */
registerSurface(WALL, (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#86806f', h: 0.3, r: 0.96, m: 0 });
  for (let i = 0; i < 1400; i++) P.rect(r() * 512, r() * 512, 1.5, 1.5, { c: r() < 0.5 ? '#6a6456' : '#a29a88', ca: 0.5, h: 0.31 });
  let y = -r() * 20;
  while (y < 512) {
    const rh = 22 + r() * 30;
    let x = -r() * 50;
    while (x < 512) {
      const w = 26 + r() * 64 + (r() < 0.12 ? 40 : 0), hh = rh * (0.7 + r() * 0.32), cx = x + w / 2, cy = y + rh / 2 + (r() - 0.5) * 5;
      const kind = r();
      const base = kind < 0.45 ? mixc('#787670', '#949086', r()) : kind < 0.82 ? mixc('#625c52', '#7c7466', r()) : kind < 0.92 ? mixc('#6e6052', '#84705c', r()) : mixc('#a29c90', '#b4aea0', r());
      const n = 8 + Math.floor(r() * 4), pts = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r() * 0.3, c = Math.cos(a), sn = Math.sin(a);
        const ex = Math.sign(c) * Math.abs(c) ** 0.6, ey = Math.sign(sn) * Math.abs(sn) ** 0.6;
        pts.push([cx + ex * (w / 2 - 1.5 - r() * 3), cy + ey * (hh / 2 - 1.5 - r() * 3)]);
      }
      const k2 = 0.86 + r() * 0.24;
      P.poly(pts, { c: shade(base, k2), h: 0.52 + r() * 0.14, r: 0.8 + r() * 0.12 });
      P.poly(pts.slice(Math.floor(n * 0.55), Math.floor(n * 0.95)).concat([[cx, cy]]), { c: '#ffffff', ca: 0.05, h: 0.6 });
      P.line(cx - w * 0.38, cy + hh * 0.42, cx + w * 0.38, cy + hh * 0.45, 1.8, { c: '#2a261e', ca: 0.25, h: 0.42 });
      if (r() < 0.3) for (let l = 0; l < 1 + Math.floor(r() * 3); l++) P.blot(cx + (r() - 0.5) * w * 0.6, cy + (r() - 0.5) * hh * 0.6, 2 + r() * 6, { c: r() < 0.5 ? '#b8a050' : '#c8c8ba', ca: 0.5, h: 0.6, ha: 0.2, r: 0.95 });
      x += w + 2 + r() * 4;
    }
    y += rh + 1.5 + r() * 2.5;
  }
  for (let i = 0; i < 18; i++) { const x = r() * 512; P.fade(x, r() * 300, 4 + r() * 12, 120 + r() * 220, { c: '#262620', ca: 0.08 + r() * 0.07 }); }
  for (let i = 0; i < 12; i++) P.blot(r() * 512, r() * 512, 40 + r() * 90, { c: '#363828', ca: 0.12, r: 0.98 });
  texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 18, dark: 0.16 });
}, 4.2);
/** The ground of the moor and the yards: rough grass in tufts over stony soil (tinted per place). */
registerSurface(GROUND, (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#646048', h: 0.45, r: 0.96, m: 0 });
  for (let i = 0; i < 70; i++) P.blot(r() * 512, r() * 512, 20 + r() * 70, { c: r() < 0.5 ? '#585440' : '#72705a', ca: 0.35, h: r() < 0.5 ? 0.42 : 0.5, ha: 0.4 }, 0.5 + r() * 0.5);
  for (let i = 0; i < 160; i++) { const s = 1 + r() ** 3 * 4; P.ellipse(r() * 512, r() * 512, s, s * (0.6 + r() * 0.4), r() * 3, { c: mixc('#77736a', '#8e897e', r()), ca: 0.7, h: 0.55, r: 0.85 }); }
  for (let t = 0; t < 2400; t++) {
    const cx = r() * 512, cy = r() * 512, n = 3 + Math.floor(r() * 6), tone = r();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 1.7, len = 4 + r() * 10, x = cx + (r() - 0.5) * 5;
      const col = tone < 0.6 ? mixc('#727852', '#848a62', r()) : tone < 0.88 ? mixc('#5e6646', '#6c7250', r()) : mixc('#8e8866', '#9c9472', r());
      P.line(x, cy, x + Math.cos(a) * len, cy + Math.sin(a) * len, 1.0 + r() * 0.7, { c: col, ca: 0.75, h: 0.54 + r() * 0.12, r: 0.92 });
    }
  }
  texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 20, dark: 0.12 });
}, 2.6);
/** Delabole-type slate: random widths in diminishing courses, blue-grey and grey-green, lichened. */
registerSurface(SLATE, (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#1c2022', h: 0.3, r: 0.8, m: 0 });
  const rows = 14, rh = 512 / rows;
  for (let row = rows; row >= -1; row--) {
    const y = row * rh;
    let x = -r() * 50;
    while (x < 512) {
      const w = 30 + r() * 46, base = r() < 0.6 ? mixc('#566066', '#48525a', r()) : mixc('#5a6258', '#666c66', r());
      P.rect(x + 1, y, w - 2, rh + 5, { c: shade(base, 0.85 + r() * 0.3), h: 0.5 + r() * 0.08, r: 0.5 + r() * 0.25 });
      P.rect(x + 1, y + rh + 3, w - 2, 2.5, { c: '#0c0e10', ca: 0.55, h: 0.36 });
      P.rect(x + 1, y + rh + 1, w - 2, 1.5, { c: '#9aa4a8', ca: 0.25, h: 0.52 });
      if (r() < 0.22) P.blot(x + r() * w, y + r() * rh, 3 + r() * 6, { c: r() < 0.6 ? '#b89a50' : '#c8ccc0', ca: 0.6, h: 0.55, r: 0.95 });
      x += w;
    }
  }
  for (let i = 0; i < 12; i++) P.blot(r() * 512, r() * 512, 30 + r() * 80, { c: '#3a4436', ca: 0.12, r: 0.9 });
  texture(P, r, 0, 0, 512, 512, { specks: 1400, smudges: 14, dark: 0.12 });
}, 2.4);
/** Combed wheat-reed thatch, weathered grey-brown, moss in the damp, the courses showing. */
registerSurface(THATCH, (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#5e5040', h: 0.4, r: 0.96, m: 0 });
  for (let i = 0; i < 3200; i++) {
    const x = r() * 512, y = r() * 512, len = 26 + r() * 60;
    P.line(x, y, x + (r() - 0.5) * 7, y + len, 1.1 + r() * 1.5, { c: mixc('#8a7856', '#584a38', r()), ca: 0.75, h: 0.44 + r() * 0.2, r: 0.92 });
  }
  for (let c = 0; c < 4; c++) P.rect(0, c * 128 + 120, 512, 6, { c: '#3a3024', ca: 0.35, h: 0.38 });
  for (let i = 0; i < 26; i++) P.blot(r() * 512, r() * 512, 14 + r() * 40, { c: r() < 0.6 ? '#4a5434' : '#6a6a5a', ca: 0.3, h: 0.5, r: 0.98 });
  texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 16, dark: 0.18 });
}, 2);
const BASES = { [WALL]: 0x7e786c, [SLATE]: 0x4e575c, [THATCH]: 0x6a5a44, [GROUND]: 0x6c6c50 };

// ── The moor's plants: one atlas, painted in code (gorse in flower, heather, bracken, moor grass,
// short turf with its flowers, rushes, hawthorn leaves with haws, cottage-garden greens).
const MCELL = (cx, cy, m = 0.012) => [cx / 4 + m, 1 - (cy + 1) / 4 + m, 1 / 4 - 2 * m, 1 / 4 - 2 * m];
const MOOR = Object.freeze({ gorse: MCELL(0, 0), heather: MCELL(1, 0), bracken: MCELL(2, 0), tussock: MCELL(3, 0), turf: MCELL(0, 1), rushes: MCELL(1, 1), thorn: MCELL(2, 1), veg: MCELL(3, 1), leaf: MCELL(0, 2), sward: MCELL(1, 2), flowers: MCELL(2, 2), furze: MCELL(3, 2) });
let moorTex = null;
function paintMoor() {
  const W = 1024, Hh = 1024, c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  const r = rng(1776);
  const box = (reg) => ({ x: reg[0] * W, y: (1 - reg[1] - reg[3]) * Hh, w: reg[2] * W, h: reg[3] * Hh });
  const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  const dome = (R, k, n, fn) => { for (let i = 0; i < n; i++) { const a = Math.PI * (0.05 + 0.9 * r()), rr = Math.sqrt(r()) * k; fn(R.x + R.w / 2 + Math.cos(a) * rr * R.w * 0.48, R.y + R.h - Math.sin(a) * rr * R.h * 0.92, rr); } };
  // Gorse: a dense mound of dark spiny shoots, yellow flowers thick on the outside.
  {
    const R = box(MOOR.gorse);
    dome(R, 1, 3200, (x, y, rr) => { const a = r() * 6.3, l = 4 + r() * 8; g.strokeStyle = rgb([22, 36, 18], [56, 76, 36], r() * (0.3 + rr * 0.7)); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
    dome(R, 1, 480, (x, y, rr) => { if (rr < 0.55 && r() < 0.75) return; g.fillStyle = rgb([236, 190, 24], [255, 222, 60], r()); g.beginPath(); g.ellipse(x, y, 2.0 + r() * 1.4, 1.6 + r() * 1.0, r() * 3, 0, 6.3); g.fill(); });
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(R.x + R.w * (0.42 + k * 0.04), R.y + R.h); g.lineTo(R.x + R.w * (0.3 + k * 0.1), R.y + R.h * 0.72); g.stroke(); }
  }
  // Heather: a low cushion of fine wiry stems, purple flowers on the tops.
  {
    const R = box(MOOR.heather);
    for (let i = 0; i < 700; i++) { const x = R.x + R.w * (0.04 + r() * 0.92), top = R.y + R.h * (0.3 + r() * 0.25 + (Math.abs(x - R.x - R.w / 2) / R.w * 2) ** 2 * 0.45); g.strokeStyle = rgb([70, 58, 40], [104, 90, 62], r()); g.lineWidth = 1; g.beginPath(); g.moveTo(x, R.y + R.h); g.quadraticCurveTo(x + (r() - 0.5) * 16, (top + R.y + R.h) / 2, x + (r() - 0.5) * 22, top); g.stroke(); }
    for (let i = 0; i < 1300; i++) { const x = R.x + R.w * (0.06 + r() * 0.88), top = R.y + R.h * (0.28 + r() * 0.3 + (Math.abs(x - R.x - R.w / 2) / R.w * 2) ** 2 * 0.45); g.fillStyle = r() < 0.7 ? rgb([140, 80, 130], [190, 124, 170], r()) : rgb([74, 92, 52], [96, 110, 64], r()); g.fillRect(x, top, 2.2, 2.2); }
  }
  // Bracken: arching fronds with paired pinnae, green going rusty.
  {
    const R = box(MOOR.bracken);
    for (let k = 0; k < 11; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), ang = -Math.PI / 2 + (r() - 0.5) * 1.8, L = R.h * (0.55 + r() * 0.4), rust = r();
      const col = rgb([72, 110, 46], [150, 100, 50], rust * 0.7);
      let x = bx, y = R.y + R.h;
      for (let i = 0; i < 16; i++) {
        const t = i / 16, a = ang + t * (ang < -Math.PI / 2 ? -0.9 : 0.9), nx = x + Math.cos(a) * L / 16, ny = y + Math.sin(a) * L / 16;
        g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        if (t > 0.25) for (const s of [-1, 1]) { const pa = a + s * 1.25, pl = (1 - t) * 26 + 6; g.strokeStyle = rgb([80, 120, 50], [170, 112, 56], rust * 0.8 + r() * 0.1); g.lineWidth = 3.2; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(pa) * pl, ny + Math.sin(pa) * pl); g.stroke(); }
        x = nx; y = ny;
      }
    }
  }
  // Moor grass: long arching blades, straw and grey-green, from a tussock.
  {
    const R = box(MOOR.tussock);
    for (let k = 0; k < 220; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), a = -Math.PI / 2 + (r() - 0.5) * 2.4, L = R.h * (0.35 + r() * 0.6);
      const ex = bx + Math.cos(a) * L, ey = R.y + R.h + Math.sin(a) * L;
      g.strokeStyle = r() < 0.55 ? rgb([150, 146, 96], [204, 190, 130], r()) : rgb([88, 110, 60], [120, 138, 80], r()); g.lineWidth = 1.2 + r();
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx + Math.cos(a) * L * 0.5, ey - 10, ex, ey + L * 0.18); g.stroke();
    }
  }
  // Short turf: dense fine blades, a few flowers (tormentil, eyebright, a dandelion).
  {
    const R = box(MOOR.turf);
    for (let k = 0; k < 900; k++) { const x = R.x + R.w * (0.03 + r() * 0.94), top = R.y + R.h * (0.45 + r() * 0.5); g.strokeStyle = rgb([70, 104, 46], [124, 150, 80], r()); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, R.y + R.h); g.quadraticCurveTo(x, (top + R.y + R.h) / 2, x + (r() - 0.5) * 10, top); g.stroke(); }
    for (let k = 0; k < 40; k++) { const x = R.x + R.w * (0.06 + r() * 0.88), y = R.y + R.h * (0.5 + r() * 0.35); g.fillStyle = r() < 0.6 ? '#e8c838' : '#f0ece0'; g.beginPath(); g.arc(x, y, 2.4 + r() * 1.5, 0, 6.3); g.fill(); }
  }
  // Rushes: tall stiff dark-green stems, brown flower tufts near their tops.
  {
    const R = box(MOOR.rushes);
    for (let k = 0; k < 160; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), tx = bx + (r() - 0.5) * R.w * 0.6, top = R.y + R.h * (0.04 + r() * 0.3);
      g.strokeStyle = rgb([40, 70, 34], [74, 102, 52], r()); g.lineWidth = 1.6; g.beginPath(); g.moveTo(bx, R.y + R.h); g.lineTo(tx, top); g.stroke();
      if (r() < 0.3) { g.fillStyle = 'rgb(110,84,50)'; const t = 0.25; g.beginPath(); g.ellipse(tx + (bx - tx) * t, top + (R.y + R.h - top) * t, 3, 6, 0, 0, 6.3); g.fill(); }
    }
  }
  // Hawthorn: small dark lobed leaves in a dense crown, red haws among them.
  {
    const R = box(MOOR.thorn);
    for (let i = 0; i < 2600; i++) {
      const a = r() * Math.PI, rr = Math.sqrt(r());
      const x = R.x + R.w / 2 + Math.cos(a) * rr * R.w * 0.47 * (r() < 0.5 ? 1 : -1), y = R.y + R.h * 0.55 - Math.sin(a) * rr * R.h * 0.46 + (r() - 0.5) * 30;
      const v = 0.55 + (R.y + R.h - y) / R.h * 0.5 + r() * 0.2;
      g.fillStyle = `rgb(${60 * v | 0},${82 * v | 0},${42 * v | 0})`;
      g.beginPath(); g.ellipse(x, y, 3 + r() * 4, 2 + r() * 3, r() * 3, 0, 6.3); g.fill();
    }
    for (let i = 0; i < 220; i++) { const x = R.x + R.w * (0.1 + r() * 0.8), y = R.y + R.h * (0.15 + r() * 0.65); g.fillStyle = r() < 0.5 ? '#9a2a1e' : '#b8402a'; g.beginPath(); g.arc(x, y, 2, 0, 6.3); g.fill(); }
    g.strokeStyle = '#3a2c20'; g.lineWidth = 4; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(R.x + R.w / 2, R.y + R.h); g.lineTo(R.x + R.w * (0.2 + k * 0.15), R.y + R.h * (0.4 + r() * 0.2)); g.stroke(); }
  }
  // Garden greens: cabbages and potato haulm.
  {
    const R = box(MOOR.veg);
    for (let k = 0; k < 7; k++) {
      const cx = R.x + R.w * (0.1 + k * 0.13), cy = R.y + R.h * (0.62 + r() * 0.2);
      if (k % 2) for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 8); g.fillStyle = rgb([84, 120, 110], [118, 150, 130], r()); g.beginPath(); g.ellipse(cx + Math.cos(a) * 14, cy + Math.sin(a) * 10, 15, 9, a, 0, 6.3); g.fill(); }
      else for (let i = 0; i < 80; i++) { const a = -Math.PI * r(), l = 10 + r() * 40; g.fillStyle = rgb([60, 104, 44], [100, 140, 64], r()); g.beginPath(); g.ellipse(cx + Math.cos(a) * l * 0.7, cy + Math.sin(a) * l, 4, 2.5, a, 0, 6.3); g.fill(); }
    }
  }
  // Broad leaves (sycamore, ash): a rounded mass of leaves, lit above, gaps where the sky shows through.
  {
    const R = box(MOOR.leaf), cx = R.x + R.w / 2, cy = R.y + R.h * 0.5;
    for (let i = 0; i < 3000; i++) {
      const a = r() * 6.3, rr = Math.sqrt(r()), x = cx + Math.cos(a) * rr * R.w * 0.47, y = cy + Math.sin(a) * rr * R.h * 0.45;
      if (vnoise(x * 0.06, y * 0.06) < 0.28 && rr > 0.4) continue;
      const v = 0.55 + (cy + R.h * 0.45 - y) / R.h * 0.55 + r() * 0.2;
      g.fillStyle = `rgb(${74 * v | 0},${102 * v | 0},${50 * v | 0})`;
      g.beginPath(); g.ellipse(x, y, 3.5 + r() * 4, 2.5 + r() * 3, r() * 3, 0, 6.3); g.fill();
    }
    g.strokeStyle = '#3a3026'; g.lineWidth = 3;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(cx, R.y + R.h); g.quadraticCurveTo(cx + (r() - 0.5) * 40, cy + 30, R.x + R.w * (0.15 + k * 0.14), R.y + R.h * (0.25 + r() * 0.3)); g.stroke(); }
  }
  // Sward: short grazed grass, dense at the root, a daisy or a tormentil here and there.
  {
    const R = box(MOOR.sward);
    for (let k = 0; k < 1300; k++) { const x = R.x + R.w * (0.02 + r() * 0.96), top = R.y + R.h * (0.3 + r() ** 0.6 * 0.68 + Math.abs(x - R.x - R.w / 2) / R.w * 0.5); g.strokeStyle = rgb([66, 96, 44], [132, 150, 86], r()); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, R.y + R.h); g.quadraticCurveTo(x + (r() - 0.5) * 4, (top + R.y + R.h) / 2, x + (r() - 0.5) * 14, top); g.stroke(); }
    for (let k = 0; k < 300; k++) { const x = R.x + R.w * (0.02 + r() * 0.96), top = R.y + R.h * (0.5 + r() * 0.45); g.strokeStyle = rgb([150, 140, 96], [190, 176, 120], r()); g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, R.y + R.h); g.lineTo(x + (r() - 0.5) * 12, top); g.stroke(); }
    for (let k = 0; k < 30; k++) { g.fillStyle = r() < 0.5 ? '#f2eee2' : '#e2c030'; g.beginPath(); g.arc(R.x + R.w * (0.05 + r() * 0.9), R.y + R.h * (0.4 + r() * 0.4), 2.4, 0, 6.3); g.fill(); }
  }
  // Flowers of the hedges and the track's edges: foxgloves, ragwort, knapweed.
  {
    const R = box(MOOR.flowers);
    for (let k = 0; k < 14; k++) {
      const bx = R.x + R.w * (0.08 + r() * 0.84), top = R.y + R.h * (0.05 + r() * 0.35), kind = k % 3;
      g.strokeStyle = 'rgb(70,96,50)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(bx, R.y + R.h); g.lineTo(bx + (r() - 0.5) * 10, top); g.stroke();
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgb(84,112,60)'; g.beginPath(); g.ellipse(bx + (r() - 0.5) * 30, R.y + R.h - r() * R.h * 0.3, 10, 4, r() * 3, 0, 6.3); g.fill(); }
      if (kind === 0) for (let i = 0; i < 12; i++) { g.fillStyle = rgb([180, 80, 140], [214, 120, 176], r()); g.beginPath(); g.ellipse(bx + (i % 2 ? 4 : -4), top + i * 8, 4.5, 6, 0, 0, 6.3); g.fill(); }
      else if (kind === 1) for (let i = 0; i < 18; i++) { g.fillStyle = rgb([220, 180, 30], [246, 210, 60], r()); g.beginPath(); g.arc(bx + (r() - 0.5) * 34, top + r() * 18, 3.2, 0, 6.3); g.fill(); }
      else for (let i = 0; i < 6; i++) { g.fillStyle = rgb([130, 70, 150], [160, 96, 180], r()); g.beginPath(); g.arc(bx + (r() - 0.5) * 26, top + r() * 26, 4.5, 0, 6.3); g.fill(); }
    }
  }
  // Furze cut and stacked: dead brown gorse, a little green still in it.
  {
    const R = box(MOOR.furze);
    dome(R, 1, 3000, (x, y, rr) => { const a = r() * 6.3, l = 5 + r() * 9; g.strokeStyle = r() < 0.8 ? rgb([74, 58, 38], [120, 96, 64], r()) : rgb([50, 64, 36], [70, 84, 44], r()); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** The moor plants' material: alpha-tested, two-sided, stirring in the wind where fx > 0. */
/** three.js's normal_fragment_begin without the flip of a double-sided face's normal toward the eye. */
function noFlipNormal() {
  const c = THREE.ShaderChunk.normal_fragment_begin;
  const out = c.replace(/normal \*= faceDirection;/g, '');
  return out;
}
function moorMaterial() {
  const time = { value: 0 };
  if (HAS_DOM && !moorTex) moorTex = paintMoor();
  const m = new THREE.MeshStandardMaterial({ map: moorTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, metalness: 0 });
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    // a leaf, a blade or a frond is thin: both its faces are shaded with the normal it was given (a
    // crown's clumps have theirs turned out from the crown's middle), not flipped to face the eye,
    // so a plant seen from its shadowed side is not black
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', noFlipNormal());
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpM = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpM = instanceMatrix * wpM;
        #endif
        wpM = modelMatrix * wpM;
        float gustM = sin(uTime * 0.7 + wpM.x * 0.06 - wpM.z * 0.05) * 0.5 + 0.5;
        float swM = fx * (sin(uTime * 2.3 + wpM.x * 0.8 + wpM.z * 0.5) * 0.4 + gustM * 0.8);
        transformed += vec3(swM * 0.07, -abs(swM) * 0.015, -swM * 0.06);`);
  };
  m.customProgramCacheKey = () => 'steam-moor';
  if (moorTex) m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: moorTex, alphaTest: 0.42, side: THREE.DoubleSide });
  return m;
}

const C = {
  granite: 0xa8a49a, graniteDark: 0x7e7a72, killas: 0x7a7266, limewash: 0xe4ded0, oak: 0x6a5038, oakDark: 0x4a3828, weathered: 0x8a8070,
  iron: 0x3a3632, rust: 0x7a4a2a, coal: 0x1a1816, ore: 0x6a5a40, oreGreen: 0x5e6a4c, gossan: 0x8a5a32, spoil: 0x7e766a, glass: 0x2c343c,
};

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', k = low ? 0.42 : 1;
  const W = room.world, G = W.ground, B = W.bounds, look = room.look;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1769);
  const mats = roomMaterials([GROUND, WALL, SLATE, THATCH, 'plaster', 'rock', 'timber', 'iron', 'water', 'glow'], {
    water: { color: 0x3c5058, foam: 0xd8dcd8, speed: 0.22, scale: 0.35, rough: 0.12, sky: { sky: 0x8a9cac, haze: 0xb6bcbe, ground: 0x3a4438 }, envK: 0.8 },
  });
  for (const key of [WALL, SLATE, THATCH, GROUND]) mats[key].userData.base = lin(BASES[key]);
  // the mine's water: shallow, stained orange-brown with iron, rough with the run
  mats.stream = waterMaterial({ color: 0x6a3a1c, foam: 0xb07a4a, speed: 0.5, scale: 0.9, rough: 0.45 });
  mats.stream.customProgramCacheKey = () => 'steam-stream';
  mats.moor = moorMaterial();
  const wb = createWorldBuilder(mats, { quality });
  const ctx = { wb, gy, G, r, low, k, look, W };

  ground(ctx, B);
  waters(ctx);
  farScenery(ctx);
  engineHouse(ctx);
  engineShaft(ctx);
  pond(ctx);
  whimAndShaft(ctx);
  burrowsAndOldShafts(ctx);
  dressingFloors(ctx);
  stampsAndLeat(ctx);
  countHouse(ctx);
  shops(ctx);
  cottages(ctx);
  hedges(ctx);
  track(ctx);
  moor(ctx, B);

  const lod = wb.build('steam-world');
  // the moor's small plants take the sun's light and shadow but cast none (the trees, in the far band, do)
  lod.group.traverse((o) => { if (o.isMesh && o.material === mats.moor && o.userData.band !== 'far') o.userData.noCast = true; });
  scene.add(lod.group);

  // The people, the horse at the whim, the moving parts, the smoke and the clouds.
  // (their dress: world-kit/costumes.js: miner and bal; the captain and the wives in the common dress of the 1770s)
  const people = createPeople(W.people, { ground: G, quality, seed: 1771, figures: figuresFor('steam'), ...PALETTES.steam });
  scene.add(people.group);
  const moving = movingParts(ctx, quality);
  scene.add(moving.group);
  const smoke = smokeMesh(ctx, W.light.fog);
  scene.add(smoke.mesh);
  const clouds = cloudDome(W.light);
  scene.add(clouds.mesh);

  // Inside the engine house the light is the house's own: the sky's fill and the daylight's ambient are
  // kept out by its walls and roof (world-kit/indoor.js); the sun still comes in at the windows and doors.
  const indoor = indoorLight({ inside: roomInside(room), hemi: 0.45, env: 0.5, sky: room.hemi.sky, ground: room.hemi.ground, skyMix: 0.6, groundMix: 0.6 });
  const timed = Object.values(mats).filter((m) => m.userData.time);
  return {
    group: lod.group, people, lod,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      if (camera) indoor.update(lod.group, t, camera.position);
      if (camera) { lod.update(camera); people.update(t, camera, player); }
      moving.update(t, camera);
      smoke.time.value = t;
      clouds.time.value = t;
    },
    dispose() {
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
      people.dispose(); moving.dispose(); smoke.dispose(); clouds.dispose();
      indoor.reset();
    },
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────────
const tintE = (hex) => { const c = lin(hex), b = lin(BASES[GROUND]); return [c[0] / b[0], c[1] / b[1], c[2] / b[2]]; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth value noise in 2-D (for the ground's patches and the moor's plants, so both agree). */
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 7, z * 2.1 - 3) * 0.3 + vnoise(x * 4.3 - 2, z * 4.3 + 9) * 0.15;
/** How thick the gorse grows here (0..1), and the heather. */
const gorseAt = (x, z) => smooth(0.5, 0.75, fbm(x / 26 + 3.1, z / 26 - 1.7));
const heatherAt = (x, z) => smooth(0.46, 0.68, fbm(x / 34 - 5.2, z / 30 + 2.4));
/** Distance from (x, z) to a polyline. */
function distTo(line, x, z) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
/** Where nothing grows or lies about: the buildings, the yard, the floors, the ring, water. */
function built(x, z, pad = 0) {
  const inBox = (x0, x1, z0, z1) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad;
  if (inBox(-12, 17, -23, 8)) return true;
  if (Math.hypot(x - WHIM.x, z - WHIM.z) < 9.5 + pad) return true;
  if (inBox(WHIM_SHAFT.x - 6, WHIM_SHAFT.x + 6, WHIM_SHAFT.z - 5, WHIM_SHAFT.z + 6)) return true;
  if (inBox(DRESS.x0 - 1, STAMPS.x + 5, DRESS.z0 - 1, DRESS.z1 + 1)) return true;
  if (inBox(COUNT.x - 10, COUNT.x + 9, COUNT.z - 7, COUNT.z + 9)) return true;
  if (inBox(SHOPS.x - 11, SHOPS.x + 14, SHOPS.z - 9, SHOPS.z + 4)) return true;
  for (const c of COTTAGES) if (inBox(c.x - c.w / 2 - 2, c.x + c.w / 2 + 2, c.z - c.d / 2 - 3, c.z + c.d / 2 + 9)) return true;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 + pad) return true;
  if (Math.hypot(x - CAPSTAN.x, z - CAPSTAN.z) < 3.6 + pad) return true;
  if (Math.hypot(x - WELL.x, z - WELL.z) < 3 + pad) return true;
  return false;
}
const onWay = (x, z, w = 3) => distTo(TRACK, x, z) < w || distTo(LANE, x, z) < w * 0.8;
const onWater = (x, z, w = 2.2) => distTo(STREAM, x, z) < w || distTo(TAIL, x, z) < w * 0.8 || distTo(LEAT, x, z) < w * 0.8;

/** A ribbon of water along a polyline at heights y(i) of its points (each point's own centre height). */
function ribbon(points, width, yAt, { tile = 1, step = 0 } = {}) {
  let pts = points;
  if (step > 0) {
    pts = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let q = 0; q < n; q++) pts.push([ax + (bx - ax) * (q / n), az + (bz - az) * (q / n)]);
    }
    pts.push(points[points.length - 1]);
  }
  const ys = pts.map(([x, z], i) => yAt(x, z, i, pts));
  const pos = [], uv = [], idx = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
    if (i > 0) run += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const w = typeof width === 'function' ? width(i, pts.length) : width;
    for (const s of [-1, 1]) { pos.push(x + nx * s * w / 2, ys[i], z + nz * s * w / 2); uv.push(run / tile, (s * w / 2) / tile); }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

/** Planar UVs in metres / tile, by each vertex's normal (for extruded shapes). */
function planarUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
    else if (ax > az) uv.setXY(i, p.getZ(i) / tile, p.getY(i) / tile);
    else uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
  }
  g.setAttribute('uv', uv);
  return g;
}
/** A gable: a triangle `span` wide (along local z) and `rise` high, `thick` deep (along local x), its foot at y = 0. */
function gableGeo(span, rise, thick, tile = 3) {
  const s = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2);
  const out = g.toNonIndexed();
  g.dispose();
  out.computeVertexNormals();
  return planarUV(out, tile);
}

/** A weathering paint for stone walls: damp, grime and green at the foot, streaks under ledges, patches. */
function weather(gy, kk = 1) {
  return (x, y, z) => {
    const above = y - gy(x, z);
    const foot = above < 1.2 ? 0.55 + 0.375 * Math.max(0, above) : 1;
    const green = above < 1.6 ? 1 + 0.16 * (1 - Math.max(0, above) / 1.6) : 1;
    const patch = 1 - 0.14 * kk * Math.max(0, Math.sin(x * 1.3 + z * 0.7) * Math.sin(y * 1.9 + x * 0.5));
    const streak = 1 - 0.16 * kk * Math.max(0, Math.sin(x * 3.7 + z * 2.9) * Math.sin(x * 1.1 - z * 0.7 + 1.3)) * Math.min(1, above / 2);
    const f = foot * patch * streak;
    return [f * 0.97, f * green, f * 0.94];
  };
}
/** Strips of a wall `len` long about `mid`, from y0 up to H, round rectangular holes: [[a, b, y0, y1], ...]. */
function strips(len, mid, H, holes, y0 = 0) {
  const out = [], add = (a, b, p, q) => { if (b - a > 0.02 && q - p > 0.02) out.push([a, b, p, q]); };
  const hs = holes.map((o) => [o.at - o.w / 2, o.at + o.w / 2, o.y, o.y + o.h]).sort((p, q) => p[0] - q[0]);
  let a = mid - len / 2;
  for (const [h0, h1, p, q] of hs) { add(a, h0, y0, H); add(h0, h1, y0, p); add(h0, h1, q, H); a = h1; }
  add(a, mid + len / 2, y0, H);
  return out;
}

/**
 * A stone wall in a turned frame (its own x along the wall): from lx0 to lx1 at depth lz, `t` thick,
 * from ly0 up to ly1, round holes [{at, y, w, h}] (at along its own x). Quoins at the ends if asked.
 */
function stoneWall(f, gy, lx0, lx1, lz, t, ly0, ly1, holes = [], opt = {}) {
  const color = opt.color ?? 0xffffff, paint = weather(gy, opt.weather ?? 1);
  for (const [a, b, p, q] of strips(lx1 - lx0, (lx0 + lx1) / 2, ly1, holes, ly0)) {
    f.box(opt.key ?? WALL, b - a, q - p, t, (a + b) / 2, p, lz, { color, segs: [Math.max(1, Math.ceil((b - a) / 0.6)), Math.max(1, Math.ceil((q - p) / 0.6)), 1], paint, lod: opt.lod });
  }
}
/**
 * Granite quoins up a corner, on one face (turned frame, the face at lz looking toward -z): blocks
 * alternately long and short (phase), their heights from the corner's seed so the next face matches.
 */
function quoins(f, lx, lz, sx, ly0, ly1, seed, phase, opt = {}) {
  let y = ly0, i = 0;
  while (y < ly1 - 0.05) {
    const h = Math.min(0.3 + 0.12 * hash2(seed, i), ly1 - y), long = (i + phase) % 2 === 0, L = long ? 0.62 : 0.36;
    f.box('rock', L, h - 0.014, 0.07, lx - sx * L / 2, y, lz - 0.03, { color: mixc2(opt.color ?? C.granite, C.graniteDark, hash2(i + 3, seed) * 0.55), lod: opt.lod ?? 'mid' });
    y += h; i++;
  }
}
const cornerSeed = (x, z) => Math.round(x * 7.3 + z * 13.1);

/**
 * A window in a wall (turned frame, its face toward -z of the frame at lz): a deep reveal (the hole),
 * a granite sill, a head (a segmental arch of voussoirs, or a flat granite lintel), the glass set
 * back in it, glazing bars. sash: small panes in a sash frame (the count house).
 */
function windowIn(f, at, y, w, h, lz, depth, r, { arch = true, sash = false, frame = 0xd8d2c4, glassAt = 0.12 } = {}) {
  // the sill, and its shadow streak beneath
  f.box('rock', w + 0.26, 0.1, 0.22, at, y - 0.1, lz - 0.08, { color: mixc2(C.granite, 0xc0bcb0, r()), lod: 'mid' });
  if (arch) {
    const n = 7, R = w * 0.72, rise = 0.22, cx = at;
    for (let i = 0; i < n; i++) {
      const t0 = (i + 0.5) / n - 0.5, x = cx + t0 * (w + 0.3), yy = y + h + rise * (1 - (2 * t0) ** 2) * 0.9 + 0.12;
      f.box('rock', (w + 0.3) / n - 0.025, 0.32, 0.08, x, yy - 0.16, lz - 0.01, { color: mixc2(0x9a968c, 0x7e7a70, r()), rz: -t0 * 0.6, lod: 'mid' });
    }
    void R;
  } else f.box('rock', w + 0.4, 0.28, 0.1, at, y + h, lz - 0.02, { color: mixc2(C.granite, 0xbab4a8, r()), lod: 'mid' });
  // the glass, set back, dark with the sky in it; the frame and bars
  const gz = lz + glassAt;
  const gl = new THREE.PlaneGeometry(w, h, 1, 2).rotateY(Math.PI);
  const p = gl.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + h / 2) / h, c = lin(mixc2(0x1c2228, 0x6a7a88, t * 0.7)); col.set(c, i * 3); }
  gl.setAttribute('color', new THREE.BufferAttribute(col, 3));
  f.add('glow', gl, at, y + h / 2, gz, { lod: 'far' });
  const bars = sash ? [3, 4] : [2, 3];
  for (let i = 1; i < bars[0]; i++) f.box('timber', 0.035, h, 0.04, at - w / 2 + (i * w) / bars[0], y, gz - 0.025, { color: frame, lod: 'near' });
  for (let j = 1; j < bars[1]; j++) f.box('timber', w, 0.035, 0.04, at, y + (j * h) / bars[1], gz - 0.025, { color: frame, lod: 'near' });
  f.box('timber', w + 0.06, 0.06, 0.06, at, y + h - 0.03, gz - 0.02, { color: frame, lod: 'mid' });
  f.box('timber', w + 0.06, 0.06, 0.06, at, y - 0.03, gz - 0.02, { color: frame, lod: 'mid' });
  if (sash) f.box('timber', w, 0.05, 0.05, at, y + h / 2, gz - 0.05, { color: frame, lod: 'mid' });
}

/** A pitched roof in a turned frame: ridge along its own x from lx0 to lx1 at lz, eaves `half` either side at eaveY. */
function pitchedRoof(f, key, lx0, lx1, lz, half, eaveY, rise, { over = 0.3, thick = 0.12, color = 0xffffff, lod = 'far', ridgeColor = 0x5a5a56, ridge = 'rock' } = {}) {
  const ang = Math.atan2(rise, half), slope = Math.hypot(half, rise) + over / Math.cos(ang) * 0.9;
  for (const s of [-1, 1]) {
    const cz = lz + s * (half / 2 + over * 0.45), cy = eaveY + rise / 2 - over * Math.tan(ang) * 0.45 + thick / 2;
    f.add(key, boxGeo(lx1 - lx0, thick, slope, mats_tile(key), [Math.max(1, Math.ceil((lx1 - lx0) / 1.5)), 1, Math.max(1, Math.ceil(slope / 1.5))]), (lx0 + lx1) / 2, cy, cz, { rx: s * ang, color, lod, paint: roofPaint(s) });
  }
  // the ridge: a roll of half-round ridge tiles
  f.add(ridge, cylGeo(0.13, 0.13, lx1 - lx0 + 0.04, 8, 1), (lx0 + lx1) / 2, eaveY + rise + thick * 0.6, lz, { rz: Math.PI / 2, color: ridgeColor, lod });
}
const TILES = { [WALL]: 4.2, [SLATE]: 2.4, [THATCH]: 2, rock: 1.5, timber: 2, [GROUND]: 2.6, plaster: 3 };
const mats_tile = (key) => TILES[key] ?? 1;
/** Roofs: darker and greener toward the eaves where the drip runs, lichen paler near the ridge. */
const roofPaint = () => (x, y) => { const v = 0.86 + 0.14 * Math.sin(x * 2.1 + y * 0.7) * Math.sin(x * 0.37); return [v * 0.98, v, v * 0.98]; };
/** A thatched roof: thick, rounded at the eaves and the ridge, swept over the gables. */
function thatchRoof(f, lx0, lx1, lz, half, eaveY, rise, r, { lod = 'far' } = {}) {
  const ang = Math.atan2(rise, half), over = 0.45, T = 0.42, slope = Math.hypot(half, rise) + over * 1.1;
  for (const s of [-1, 1]) {
    const g = boxGeo(lx1 - lx0 + 0.7, T, slope, 2, [Math.ceil((lx1 - lx0) / 0.8), 1, Math.ceil(slope / 0.8)]);
    // round the eaves and the gable ends: pull the bottom edge's corners in and down
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / ((lx1 - lx0 + 0.7) / 2), v = p.getZ(i) / (slope / 2);
      const edge = Math.max(Math.abs(u) ** 6, 0);
      p.setY(i, p.getY(i) - 0.18 * edge - (v > 0.85 ? 0.12 * (v - 0.85) / 0.15 : 0));
      p.setX(i, p.getX(i) * (1 - 0.02 * Math.abs(v)));
    }
    g.computeVertexNormals();
    const cz = lz + s * (half / 2 + over * 0.45), cy = eaveY + rise / 2 - over * Math.tan(ang) * 0.45 + T / 2 - 0.08;
    f.add(THATCH, g, (lx0 + lx1) / 2, cy, cz, { rx: s * ang, color: mixc2(0xffffff, 0xd8d0c0, r()), lod, paint: (x, y) => 0.8 + 0.2 * Math.sin(x * 1.3 + y) * Math.sin(x * 0.4) });
  }
  // the ridge: a thick rounded roll of thatch with a scalloped edge (block-cut ridge)
  f.add(THATCH, cylGeo(0.34, 0.34, lx1 - lx0 + 0.6, 10, 2), (lx0 + lx1) / 2, eaveY + rise + 0.12, lz, { rz: Math.PI / 2, sy: 0.8, color: 0xc8bca8, lod });
  for (const s of [-1, 1]) for (let x = lx0; x < lx1; x += 0.5) f.add(THATCH, boxGeo(0.42, 0.22, 0.12, 2), x + 0.25, eaveY + rise - 0.05, lz + s * 0.34, { rx: s * ang, color: 0xb8ac98, lod: 'mid' });
}

/** A chimney stack of stone with a dressed cap and two pots or none (the period's were plain). */
function chimney(f, lx, lz, y0, h, r, { w = 0.8, d = 0.6, lod = 'far' } = {}) {
  f.box(WALL, w, h, d, lx, y0, lz, { color: 0xd8d4cc, segs: [1, Math.ceil(h / 0.8), 1], paint: (x, y) => 1 - 0.35 * smooth(y0 + h - 1.2, y0 + h, y) });
  f.box('rock', w + 0.14, 0.14, d + 0.14, lx, y0 + h - 0.32, lz, { color: C.granite, lod });
  f.box('rock', w + 0.08, 0.12, d + 0.08, lx, y0 + h, lz, { color: 0x6a6660, lod });
  f.box('rock', w - 0.3, 0.02, d - 0.24, lx, y0 + h + 0.12, lz, { color: 0x0c0a08, lod: 'mid' });
  void r;
}

/** A door: a plank door (closed or ajar) in a granite surround, a step, strap hinges. */
function doorIn(f, at, y, w, h, lz, r, { color = 0x5a4a3a, ajar = 0, lintel = true } = {}) {
  f.box('rock', w, h, 0.06, at, y, lz + 0.22, { color: 0x0e0c0a, lod: 'mid' });
  if (lintel) f.box('rock', w + 0.5, 0.3, 0.12, at, y + h, lz - 0.02, { color: mixc2(C.granite, 0xb8b2a6, r()), lod: 'mid' });
  for (const s of [-1, 1]) f.box('rock', 0.18, h, 0.1, at + s * (w / 2 + 0.07), y, lz - 0.02, { color: mixc2(C.granite, C.graniteDark, r() * 0.4), lod: 'mid' });
  f.box('rock', w + 0.4, 0.14, 0.4, at, y - 0.12, lz - 0.16, { color: 0x8a867c, lod: 'mid' });
  const leaf = boxGeo(w - 0.04, h - 0.04, 0.06, 2, [3, 1, 1]);
  f.add('timber', leaf, at + (ajar ? -w / 2 + Math.cos(ajar) * (w / 2) : 0), y + h / 2, lz + 0.16 - (ajar ? Math.sin(ajar) * w / 2 : 0), { ry: ajar, color, lod: 'mid' });
  if (!ajar) for (const yy of [0.35, h - 0.45]) f.box('iron', w * 0.7, 0.05, 0.02, at - w * 0.1, y + yy, lz + 0.12, { color: C.iron, lod: 'near' });
}

// ── The ground ──────────────────────────────────────────────────────────────────────────────────
function ground({ wb, gy, G, low, W }, B) {
  const routes = W.def.people.filter((d) => d.path && d.act === 'walk').map((d) => d.path);
  const paths = (x, z) => { let m = 9; for (const p of routes) m = Math.min(m, distTo(p, x, z)); return m; };
  const paint = (x, y, z) => {
    const n = fbm(x / 9, z / 9), n2 = fbm(x / 40 + 11, z / 40 - 4);
    // the moor: grass from green to straw, heather and gorse darker, bracken rust
    let c = mixc2(0x4e5a32, 0x6c6a44, smooth(0.3, 0.8, n2));
    c = mixc2(c, 0x4e5a30, 0.4 * smooth(0.4, 0.7, n));
    c = mixc2(c, 0x4a3c38, 0.6 * heatherAt(x, z));
    c = mixc2(c, 0x2e3a1c, 0.65 * gorseAt(x, z));
    if (paths(x, z) < 1.0) c = mixc2(c, 0x6a5c46, smooth(1.0, 0.3, paths(x, z)) * 0.7);
    const far = Math.max(Math.abs(x - 4) - 150, Math.abs(z - 12) - 150);
    if (far > 0) {
      // beyond the moor: small fields in a patchwork, and the heath along the cliffs
      const fx = Math.floor((x + 13 * Math.sin(z * 0.01)) / 70), fz = Math.floor((z + 9 * Math.sin(x * 0.013)) / 55), h = hash2(fx, fz);
      const field = h < 0.3 ? 0x6a8048 : h < 0.55 ? 0x7c8a50 : h < 0.72 ? 0x9a9058 : h < 0.85 ? 0x5a6a3c : 0x8a7a52;
      const t = smooth(0, 60, far) * (z < -250 ? 0.2 : 0.85);
      c = mixc2(c, field, t);
    }
    // the cliffs and the shore
    if (y < -18) c = mixc2(c, 0x5e5a52, smooth(-18, -26, y));
    // burrows: grey-brown spoil, iron-stained
    for (const b of BURROWS) { const d = Math.hypot((x - b.x) / (b.r + 3), (z - b.z) / (b.rz + 3)); if (d < 1) c = mixc2(c, mixc2(0x5a5c58, 0x5e5248, smooth(0.4, 0.8, n)), smooth(1, 0.65, d)); }
    for (const [ox, oz] of OLD_SHAFTS) { const d = Math.hypot(x - ox, z - oz); if (d < 9) c = mixc2(c, 0x7a7262, smooth(9, 3, d) * 0.7); }
    // the yard round the engine house, coal-black by the west door, and the shops' yard
    const yard = Math.max(Math.abs(x - 2) - 13, Math.abs(z + 7) - 13);
    if (yard < 3) c = mixc2(c, mixc2(0x575246, 0x433f36, n), smooth(3, -3, yard));
    if (Math.hypot(x + 10, z - 5) < 6) c = mixc2(c, 0x24221e, smooth(6, 2, Math.hypot(x + 10, z - 5)));
    const sy = Math.max(Math.abs(x - SHOPS.x) - 10, Math.abs(z - SHOPS.z + 4) - 7);
    if (sy < 3) c = mixc2(c, 0x6a6052, smooth(3, -2, sy) * 0.85);
    // the floors: trodden, stony grey, stained with the ore
    const fl = Math.max(DRESS.x0 - x, x - DRESS.x1, DRESS.z0 - z, z - DRESS.z1);
    if (fl < 3) c = mixc2(c, mixc2(0x5e5a50, 0x6a5644, n), smooth(3, -2, fl));
    // the horse's worn ring, and the bare ground round the whim shaft
    const ring = Math.abs(Math.hypot(x - WHIM.x, z - WHIM.z) - WHIM.r);
    if (ring < 1.6) c = mixc2(c, 0x5a4a38, smooth(1.6, 0.4, ring));
    if (Math.hypot(x - WHIM_SHAFT.x, z - WHIM_SHAFT.z) < 8) c = mixc2(c, 0x6a6254, smooth(8, 4, Math.hypot(x - WHIM_SHAFT.x, z - WHIM_SHAFT.z)));
    // the track and the lane: mud and stones, puddled
    const tw = Math.min(distTo(TRACK, x, z), distTo(LANE, x, z) + 0.6);
    if (tw < 3.2) c = mixc2(c, mixc2(0x5a4a3a, 0x6e6250, n), smooth(3.2, 1.2, tw));
    // the stream's banks stained ochre; the pond's edge dark
    const sw = Math.min(distTo(STREAM, x, z), distTo(TAIL, x, z));
    if (sw < 3.4) c = mixc2(c, mixc2(0x7a4a26, 0x5a3a22, n), smooth(3.4, 0.8, sw));
    const pd = Math.hypot((x - POND.x) / (POND.r + 2.2), (z - POND.z) / (POND.rz + 2.2));
    if (pd < 1) c = mixc2(c, 0x3e4430, smooth(1, 0.6, pd));
    // the cottages' gardens, dug dark
    for (const ct of COTTAGES) { const gx = Math.abs(x - ct.x) - ct.w / 2, gz = z - ct.z - ct.d / 2; if (gx < 0 && gz > 0.8 && gz < 7.5) c = mixc2(c, 0x3e3226, 0.75); }
    return tintE(c);
  };
  const area = { x0: B.x0 - 34, x1: B.x1 + 34, z0: B.z0 - 34, z1: B.z1 + 34 };
  const C2 = wb.chunk?.far ?? 128, cell = low ? 2 : 1;
  // the walkable ground on its fine grid, cut into tiles; none under the engine house's floor
  const under = (x, z) => x > HOUSE.x0 - 0.35 && x < HOUSE.x1 + 0.35 && z > HOUSE.z0 - 0.35 && z < HOUSE.z1 + 0.35;
  for (let x = Math.floor(area.x0 / C2) * C2; x < area.x1; x += C2) for (let z = Math.floor(area.z0 / C2) * C2; z < area.z1; z += C2) {
    const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + C2), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + C2) };
    if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
    wb.add(GROUND, groundGeometry(G, t, cell, { tile: 3, skip: under }), {}, { paint });
  }
  // the apron out to the horizon, under the far scenery
  const ac = low ? 20 : 12, inner = { x0: area.x0 + ac, x1: area.x1 - ac, z0: area.z0 + ac, z1: area.z1 - ac };
  const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2;
  wb.add(GROUND, groundGeometry(G, { x0: cx - 900, x1: cx + 900, z0: cz - 900, z1: cz + 900 }, ac, { tile: 12, drop: 0.06, skip: (x, z) => x > inner.x0 && x < inner.x1 && z > inner.z0 && z < inner.z1 }), {}, { paint });
  void gy;
}

// ── Water: the sea, the pond, the stream and the launder's water, the leat and the tail race.
function waters({ wb, gy }) {
  const sea = new THREE.PlaneGeometry(3600, 2000, 8, 8).rotateX(-Math.PI / 2);
  const uv = sea.attributes.uv, p = sea.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
  wb.add('water', sea, { x: 0, y: SEA_Y, z: -1300 }, { color: 0xffffff, fx: 0 });
  // the engine pond: still, dark, the sky in it
  const py = gy(POND.x + POND.r + 2.2, POND.z) - 0.62;
  wb.add('water', new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), { x: POND.x, y: Math.min(py, gy(POND.x, POND.z) + 0.75), z: POND.z, sx: POND.r + 0.6, sz: POND.rz + 0.6 }, { color: 0x9aa4a0, fx: 0, lod: 'far' });
  // the stream: its water a little above its bed, red-brown, running north
  const bed = (x, z) => gy(x, z) + 0.16;
  wb.add('stream', ribbon(STREAM, (i, n) => 1.5 + 0.4 * Math.sin(i * 0.7), bed, { step: 1.5 }), {}, { color: 0xffffff, fx: 0 });
  wb.add('stream', ribbon(TAIL, 1.1, bed, { step: 1.5 }), {}, { color: 0xd8c8b8, fx: 0 });
  // the leat: along the hill's contour, its water level falling a little toward the flume
  let last = LEAT_Y + 0.25;
  wb.add('stream', ribbon(LEAT, 1.0, (x, z) => { last = Math.max(LEAT_Y - 0.1, Math.min(last - 0.004, Math.max(gy(x, z) + 0.12, LEAT_Y - 0.1))); return last; }, { step: 1.5 }), {}, { color: 0xb8c4c8, fx: 0, lod: 'mid' });
}

// ── Far off: the sea cliffs and their headlands, the carn and its tors, mines inland, a church tower.
function farScenery({ wb, G, r, low, look }) {
  const far = (g, albedo, kk = 0.0028, vary = null, flat = null) => wb.add('glow', farPaint(g, { albedo, haze: look.haze, sun: 0xfff0d8, dir: SUN, k: kk, from: [0, 0], hazeK: 1.25, vary, flat }));
  // the cliff faces: from the cliff top down to the sea, jagged, grey-brown killas with green ledges
  {
    const pos = [], idx = [];
    const pts = [];
    for (let i = 0; i < COAST.length - 1; i++) {
      const [ax, az] = COAST[i], [bx, bz] = COAST[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / (low ? 14 : 8));
      for (let q = 0; q < n; q++) pts.push([ax + (bx - ax) * (q / n), az + (bz - az) * (q / n)]);
    }
    const rows = [[1, 0], [-2, -0.25], [-5, -0.55], [-8, -0.85], [-11, -1.05]];
    pts.forEach(([x, z], i) => {
      const top = G.exact(x, z + 1), j = Math.sin(i * 1.7) * 1.6 + Math.sin(i * 0.37) * 2.4;
      for (const [d, f] of rows) { const yy = f > -1 ? top + (SEA_Y - top) * -f : SEA_Y - 2; pos.push(x + Math.sin(i * 0.9) * 0.8, f === 0 ? top + 0.3 : yy + Math.sin(i * 2.3 + d) * 1.5, z + d + (f < 0 ? j : 0)); }
    });
    const nr = rows.length;
    for (let i = 0; i < pts.length - 1; i++) for (let q = 0; q < nr - 1; q++) { const a = i * nr + q, b = a + 1, c = a + nr, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    far(g.toNonIndexed(), 0x6a645a, 0.0024, (x, y) => (y > SEA_Y + 6 ? 0.9 + 0.2 * Math.sin(x * 0.3) : 0.65), 0.55);
    // the surf along the foot of the cliffs
    far(ribbon(pts.map(([x, z], i) => [x, z - 10 - Math.sin(i * 1.7) * 1.6 - Math.sin(i * 0.37) * 2.4]), 4, () => SEA_Y + 0.15), 0xe8ecec, 0.0016, null, 0.8);
  }
  // headlands to the north-west and north-east, and a stack off one
  for (const [x, z, w, h, d] of [[-620, -470, 200, 48, 160], [640, -520, 260, 44, 140], [-260, -480, 60, 30, 40]]) {
    const g = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setXYZ(i, p.getX(i) * w * (1 + 0.1 * Math.sin(i)), Math.min(1, yy * 1.6) ** 0.7 * h + SEA_Y, p.getZ(i) * d * (1 + 0.1 * Math.cos(i * 1.3))); }
    g.computeVertexNormals();
    g.translate(x, 0, z);
    far(g.toNonIndexed(), 0x6a6a52, 0.0019, (xx, yy) => (yy < SEA_Y + h * 0.45 ? 0.7 : 1.05), null);
  }
  // the carn inland: tors of granite on its crown, stacked rounded blocks
  {
    const { x: cx, z: cz } = FAR.carn, top = G.exact(cx, cz), list = [];
    for (let t = 0; t < (low ? 5 : 9); t++) {
      const a = r() * 6.3, d = r() * 110, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = G.exact(x, z) - 1, n = 2 + Math.floor(r() * 4);
      let yy = y;
      for (let i = 0; i < n; i++) { const s = (6 - i) * (0.8 + r() * 0.4); const g = lumpGeo(1, t * 7 + i, { sx: s * 1.5, sy: s * 0.55, sz: s * 1.2, rough: 0.12, detail: 1 }); g.translate(x + (r() - 0.5) * 2, yy + s * 0.5, z + (r() - 0.5) * 2); list.push(g.toNonIndexed()); g.dispose(); yy += s * 0.9; }
    }
    for (const g of list) far(g, 0x8a8a80, 0.0018);
    void top;
  }
  // mines inland: engine houses with their stacks on the skyline (their smoke is in smokeMesh)
  for (const [x, z, s] of FAR.mines) {
    const y = G.exact(x, z) - 0.5, parts = [];
    const house = boxGeo(9 * s, 13 * s, 7 * s).translate(x, y + 6.5 * s, z); parts.push(house);
    const gab = gableGeo(7 * s, 3.5 * s, 9 * s, 3).translate(x, y + 13 * s, z); parts.push(gab);
    const stack = cylGeo(0.9 * s, 1.4 * s, 26 * s, 8).translate(x + 6 * s, y + 13 * s, z + 2 * s); parts.push(stack);
    const whim = boxGeo(1, 6 * s, 1).translate(x - 14 * s, y + 3 * s, z - 6 * s); parts.push(whim);
    const burrow = heapGeo(14 * s, 4 * s, 10 * s, 3).translate(x + 12 * s, y, z - 8 * s); parts.push(burrow);
    for (const g of parts) far(g.index ? g.toNonIndexed() : g, g === burrow ? 0x7a7468 : 0x7a7670, 0.0024);
  }
  // a church tower among a few trees, far to the west
  {
    const [x, z] = FAR.tower, y = G.exact(x, z) - 0.5;
    far(boxGeo(7, 22, 7).translate(x, y + 11, z), 0x9a968a, 0.0024);
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) far(cylGeo(0.05, 0.5, 3, 6).translate(x + dx, y + 23.5, z + dz), 0x9a968a, 0.0024);
    for (let i = 0; i < 9; i++) { const g = lumpGeo(1, i, { sx: 6 + r() * 4, sy: 5 + r() * 3, sz: 6, rough: 0.2, detail: 1 }); g.translate(x - 18 + r() * 36, y + 4, z + 8 + r() * 14); far(g.toNonIndexed(), 0x3e4a30, 0.0024); g.dispose(); }
  }
  // a farm or two and their wind-bent trees across the fields
  for (const [x, z] of [[-320, 160], [260, 240], [-180, -180], [380, -160]]) {
    const y = G.exact(x, z) - 0.3;
    far(boxGeo(12, 5, 6).translate(x, y + 2.5, z), 0xb8b2a4, 0.0026);
    far(gableGeo(6, 2.6, 12, 3).translate(x, y + 5, z), 0x55595c, 0.0026);
    for (let i = 0; i < 5; i++) { const g = lumpGeo(1, i + x, { sx: 4 + r() * 3, sy: 3.5, sz: 4, rough: 0.25, detail: 1 }); g.translate(x - 12 + r() * 10, y + 3.5, z - 8 + r() * 16); far(g.toNonIndexed(), 0x3a4430, 0.0026); g.dispose(); }
  }
}

// ── The engine house ────────────────────────────────────────────────────────────────────────────
function engineHouse({ wb, gy, r, low }) {
  const H = HOUSE, T = 0.35, xo0 = H.x0 - 0.4 - T, xo1 = H.bobX, zo0 = H.z0 - 0.4 - T, zo1 = H.z1 + 0.4 + T, Y0 = -0.7, top = H.H;
  const op = SHELL.openings;
  const hole = (side) => op.filter((o) => o.side === side).map((o) => ({ at: o.at, y: o.y, w: o.w, h: o.h }));
  // the walls' skins, each in its own frame with its outer face toward the frame's -z:
  //   north lx = x; south lx = -x; west lx = -z; east lx = z
  const west = localFrame(wb, xo0 + T / 2, 0, Math.PI / 2, 0);
  stoneWall(west, gy, -zo1, -zo0, 0, T, Y0, top, hole('x0').map((o) => ({ ...o, at: -o.at })));
  const east = localFrame(wb, H.x1 + 1.9 + 0.2, 0, -Math.PI / 2, 0);
  stoneWall(east, gy, zo0, zo1, 0, 0.4, Y0, top, hole('x1'));
  const north = localFrame(wb, 0, zo0 + T / 2, 0, 0);
  stoneWall(north, gy, xo0, xo1, 0, T, Y0, top, hole('z0'));
  const south = localFrame(wb, 0, zo1 - T / 2, Math.PI, 0);
  const doorHoles = DOORS.map((d) => ({ at: -d, y: -1, w: 2.0, h: 2.75 + 1 }));
  stoneWall(south, gy, -xo1, -(PORCH.x + PORCH.w / 2), 0, T, Y0, top, doorHoles.filter((h) => h.at < 0));
  stoneWall(south, gy, -(PORCH.x - PORCH.w / 2), -xo0, 0, T, Y0, top, doorHoles.filter((h) => h.at > 0));
  stoneWall(south, gy, -(PORCH.x + PORCH.w / 2), -(PORCH.x - PORCH.w / 2), 0, T, PORCH.h + 0.3, top, []);
  // granite quoins up the corners (each corner's blocks alternate between its two faces), the eaves course
  const NW = cornerSeed(xo0, zo0), NE = cornerSeed(xo1, zo0), SW = cornerSeed(xo0, zo1), SE = cornerSeed(xo1, zo1);
  quoins(north, xo0, -T / 2, -1, 0, top, NW, 0); quoins(west, -zo0, -T / 2, 1, 0, top, NW, 1);
  quoins(north, xo1, -T / 2, 1, 0, top, NE, 0); quoins(east, zo0, -0.2, -1, 0, top, NE, 1);
  quoins(south, -xo0, -T / 2, 1, 0, top, SW, 0); quoins(west, -zo1, -T / 2, -1, 0, top, SW, 1);
  quoins(south, -xo1, -T / 2, -1, 0, top, SE, 0); quoins(east, zo1, -0.2, 1, 0, top, SE, 1);
  for (const [f, a, b] of [[north, xo0, xo1], [south, -xo1, -xo0]]) {
    f.box('rock', b - a + 0.2, 0.22, 0.2, (a + b) / 2, top - 0.22, -T / 2 - 0.08, { color: 0x8a867c, lod: 'mid' });
  }
  // the windows' sills, arched heads and glass; the beam's opening has none (the beam goes through it)
  for (const o of op) {
    if (o.side === 'x1' && o.at === -13) continue;
    if (o.side === 'x0') windowIn(west, -o.at, o.y, o.w, o.h, -T / 2, T, r, { glassAt: T + 0.4 - 0.22 - 0.03 });
    else if (o.side === 'z0') windowIn(north, o.at, o.y, o.w, o.h, -T / 2, T, r, { glassAt: T + 0.4 - 0.22 - 0.03 });
    else if (o.side === 'x1') windowIn(east, o.at, o.y, o.w, o.h, -0.2, 2.3, r, { glassAt: 2.3 - 0.22 - 0.03 });
  }
  // the beam's opening: its great timber lintel outside, and the bearer under the beam
  east.box('timber', 2.0, 0.42, 0.5, -13, 7.75 + 1.75, -0.2, { color: C.oakDark });
  east.box('rock', 1.9, 0.3, 0.6, -13, 7.75 - 0.3, -0.25, { color: C.granite });
  // the doors: each with its granite lintel, timber frame, and the two leaves open back against the wall
  for (const d of DOORS) {
    const lx = -d;
    south.box('rock', 2.8, 0.42, T + 0.12, lx, 2.75, -0.06, { color: mixc2(C.granite, 0xbcb6aa, r()) });
    for (const s of [-1, 1]) {
      south.box('timber', 0.14, 2.75, 0.16, lx + s * 0.93, 0, -0.1, { color: C.oakDark, lod: 'mid' });
      south.box('timber', 0.98, 2.6, 0.07, lx + s * 1.55, 0.05, -T / 2 - 0.06, { color: mixc2(0x5a4634, 0x6a5a48, r()), lod: 'mid' });
      for (const yy of [0.45, 2.05]) south.box('iron', 0.8, 0.06, 0.02, lx + s * 1.45, yy, -T / 2 - 0.1, { color: C.iron, lod: 'near' });
    }
    south.box('rock', 2.3, 0.12, 0.6, lx, -0.06, -0.3, { color: 0x7a766c, lod: 'mid' });
  }
  // the gables: west on the house, east on the bob wall, with granite copings along their rakes
  const span = zo1 - zo0, rise = H.ridge - top, zc = (zo0 + zo1) / 2;
  for (const [x0, x1] of [[xo0, H.x0], [H.x1, xo1]]) {
    wb.add(WALL, gableGeo(span, rise, x1 - x0, 3), { x: (x0 + x1) / 2, y: top, z: zc }, { color: 0xffffff, paint: weather(gy, 0.6) });
    const ang = Math.atan2(rise, span / 2), L = Math.hypot(span / 2, rise);
    for (const s of [-1, 1]) wb.block('rock', x1 - x0 + 0.12, 0.2, L + 0.1, { x: (x0 + x1) / 2, y: top + rise / 2 + 0.26, z: zc + s * span / 4, rx: s * ang }, { color: mixc2(C.granite, C.graniteDark, 0.4) });
    wb.box('rock', x1 - x0 + 0.3, 0.3, 0.5, (x0 + x1) / 2, top - 0.05, zo0 + 0.15, { color: C.granite });
    wb.box('rock', x1 - x0 + 0.3, 0.3, 0.5, (x0 + x1) / 2, top - 0.05, zo1 - 0.15, { color: C.granite });
  }
  // the slate roof between the gables
  const roofF = localFrame(wb, 0, zc, 0, 0);
  pitchedRoof(roofF, SLATE, H.x0 - 0.02, H.x1 + 0.02, 0, span / 2, top, rise - 0.25, { over: 0.25, color: 0xffffff });
  // the porch round the back of the arch: rubble walls, a lean-to slate roof, a blocked arch in its back
  {
    const P = PORCH, f = localFrame(wb, P.x, P.z1 - 0.2, Math.PI, 0);
    stoneWall(f, gy, -P.w / 2, P.w / 2, 0, 0.4, Y0, P.h, []);
    for (const s of [-1, 1]) {
      const side = localFrame(wb, P.x + s * (P.w / 2 - 0.2), (P.z0 + P.z1) / 2, s * Math.PI / 2, 0);
      stoneWall(side, gy, -(P.z1 - P.z0) / 2, (P.z1 - P.z0) / 2, 0, 0.4, Y0, P.h, []);
    }
    const ang = Math.atan2(0.9, P.z1 - P.z0 + 0.4);
    wb.block(SLATE, P.w + 0.4, 0.1, (P.z1 - P.z0 + 0.6) / Math.cos(ang), { x: P.x, y: P.h + 0.42, z: (P.z0 + P.z1) / 2 + 0.2, rx: ang }, { color: 0xffffff });
    wb.box('rock', P.w + 0.5, 0.2, 0.25, P.x, P.h + 0.85, P.z0 + 0.05, { color: C.granite, lod: 'mid' });
    // the old arch in its back, walled up: a ring of granite voussoirs over infill of smaller stones
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; f.box('rock', 0.34, 0.42, 0.06, Math.cos(a) * 1.25, 2.4 + Math.sin(a) * 1.25 - 0.21, -0.22, { color: mixc2(0x9a968c, 0x7a766e, r()), rz: a - Math.PI / 2, lod: 'mid' }); }
    for (const s of [-1, 1]) f.box('rock', 0.4, 2.4, 0.06, s * 1.25, 0, -0.22, { color: 0x8e8a80, lod: 'mid' });
    // a bench of slate against it, a lantern bracket over it
    f.box('rock', 1.8, 0.08, 0.42, 0, 0.45, -0.42, { color: 0x4a5054, lod: 'near' });
    for (const s of [-1, 1]) f.box('rock', 0.12, 0.45, 0.36, s * 0.7, 0, -0.42, { color: 0x6a665e, lod: 'near' });
  }
  // the stack: a square base of rubble with quoins to above the eaves, a granite band, then the round
  // shaft tapering up, string courses, the cap corbelled out, black with soot at the top
  {
    const S = STACK, b = S.base, f = localFrame(wb, S.x, S.z, 0, 0), baseTop = top + 1.6;
    stoneWall(f, gy, -b / 2, b / 2, -b / 2 + 0.25, 0.5, Y0, baseTop, []);
    stoneWall(f, gy, -b / 2, b / 2, b / 2 - 0.25, 0.5, Y0, baseTop, []);
    for (const s of [-1, 1]) { const sf = localFrame(wb, S.x + s * (b / 2 - 0.25), S.z, Math.PI / 2, 0); stoneWall(sf, gy, -b / 2 + 0.5, b / 2 - 0.5, 0, 0.5, Y0, baseTop, []); }
    // quoins: the four faces, each a frame round the stack's middle with its face toward -z
    const faces = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ry) => localFrame(wb, S.x, S.z, ry, 0));
    faces.forEach((ff, i) => { for (const sx of [-1, 1]) { const [wx, wz] = ff.toWorld(sx * b / 2, -b / 2); quoins(ff, sx * b / 2, -b / 2, sx, 0, baseTop, cornerSeed(Math.round(wx), Math.round(wz)), i % 2); } });
    f.box('rock', b + 0.24, 0.36, b + 0.24, 0, baseTop, 0, { color: C.granite });
    // the fire hole low in its base, arched, for raking out soot (the flue's door)
    f.box('rock', 0.7, 0.9, 0.06, 0, 0.3, -b / 2 - 0.02, { color: 0x0c0a08, lod: 'mid' });
    f.box('iron', 0.76, 0.96, 0.04, 0.05, 0.28, -b / 2 - 0.05, { color: C.rust, lod: 'mid' });
    const y0 = baseTop + 0.36, h = S.h - y0, seg = low ? 14 : 22;
    const shaft = latheGeo([[1.32, 0], [1.28, h * 0.25], [1.16, h * 0.6], [1.02, h]], seg, 3);
    f.add(WALL, shaft, 0, y0, 0, { color: 0xe0dcd4, paint: (x, y) => 1 - 0.55 * smooth(S.h - 5, S.h, y) - 0.12 * smooth(y0, y0 + 4, y) * 0 });
    for (const t of [0.33, 0.66]) f.add('rock', cylGeo(1.27 - t * 0.28 + 0.07, 1.27 - t * 0.28 + 0.07, 0.24, seg, 1.5), 0, y0 + h * t, 0, { color: C.granite, lod: 'mid' });
    f.add('rock', latheGeo([[1.02, 0], [1.16, 0.25], [1.18, 0.55], [1.1, 0.62], [0.82, 0.62], [0.8, -0.2]], seg, 1.5), 0, S.h - 0.2, 0, { color: 0x4a4642 });
    f.add('rock', new THREE.CircleGeometry(0.82, seg).rotateX(-Math.PI / 2), 0, S.h + 0.2, 0, { color: 0x060504 });
  }
  // round the house's foot: weeds and nettles against the walls, fallen stones, a downpipe-less drip line
  if (!low) for (let i = 0; i < 70; i++) {
    const side = Math.floor(r() * 4), t = r();
    const [x, z] = side === 0 ? [xo0 - 0.3, zo0 + t * (zo1 - zo0)] : side === 1 ? [xo1 + 0.3, zo0 + t * (zo1 - zo0)] : side === 2 ? [xo0 + t * (xo1 - xo0), zo0 - 0.3] : [xo0 + t * (xo1 - xo0), zo1 + 0.3];
    if (side === 3 && (Math.abs(x - DOORS[0]) < 1.6 || Math.abs(x - DOORS[1]) < 1.6 || Math.abs(x) < PORCH.w / 2 + 0.3)) continue;
    if (side === 1 && z < -10.5 && z > -15.5) continue;
    wb.add('moor', clumpGeo(0.6 + r() * 0.5, 0.35 + r() * 0.4, r() < 0.5 ? MOOR.turf : MOOR.tussock, 3, 0.6), { x, y: gy(x, z) - 0.03, z, ry: r() * 3 }, { color: lin(0xffffff, 0.8 + r() * 0.3), lod: 'mid' });
  }
}

// ── The engine shaft, the pump rod, the bob plat, the shear legs and capstan, the launder.
function engineShaft({ wb, gy, r, low }) {
  const S = SHAFT, Cl = COLLAR, y = 0;
  // the collar: a rubble wall round the shaft, granite coping, the dark of the shaft inside
  const f = localFrame(wb, (Cl.x0 + Cl.x1) / 2, (Cl.z0 + Cl.z1) / 2, 0, 0), w = Cl.x1 - Cl.x0, d = Cl.z1 - Cl.z0;
  stoneWall(f, gy, -w / 2, w / 2, -d / 2 + 0.2, 0.4, -0.5, Cl.h, []);
  stoneWall(f, gy, -w / 2, w / 2, d / 2 - 0.2, 0.4, -0.5, Cl.h, []);
  for (const s of [-1, 1]) { const sf = localFrame(wb, (Cl.x0 + Cl.x1) / 2 + s * (w / 2 - 0.2), (Cl.z0 + Cl.z1) / 2, Math.PI / 2, 0); stoneWall(sf, gy, -d / 2 + 0.4, d / 2 - 0.4, 0, 0.4, -0.5, Cl.h, []); }
  for (const [ww, dd, x, z] of [[w + 0.1, 0.5, 0, -d / 2 + 0.2], [w + 0.1, 0.5, 0, d / 2 - 0.2], [0.5, d, -w / 2 + 0.2, 0], [0.5, d, w / 2 - 0.2, 0]]) f.box('rock', ww, 0.14, dd, x, Cl.h, z, { color: mixc2(C.granite, C.graniteDark, r() * 0.6), lod: 'mid' });
  wb.box('rock', w - 0.8, 0.04, d - 0.8, S.x, y + 0.05, S.z, { color: 0x030303 });
  // the shaft's timber: bearers across it carrying the rod's guides, a sollar of planks at one end
  for (const s of [-1, 1]) wb.box('timber', w - 0.7, 0.3, 0.3, S.x, Cl.h - 0.45, S.z + s * 0.75, { color: C.oakDark });
  wb.box('timber', 0.9, 0.08, d - 0.8, S.x - 0.75, Cl.h - 0.18, S.z, { color: mixc2(C.oak, C.weathered, 0.5), segs: [3, 1, 1] });
  // (the main rod, hung from the beam's chain and going down the shaft, works with the beam: workingBeam)
  // the bob plat: a timber stage on the bob wall under the beam, brackets, a rail
  const py = 6.9, px0 = HOUSE.bobX, px1 = 12.8, pz0 = S.z - 1.7, pz1 = S.z + 1.7;
  for (const z of [pz0 + 0.15, pz1 - 0.15]) {
    wb.box('timber', px1 - px0, 0.26, 0.24, (px0 + px1) / 2, py - 0.26, z, { color: C.oakDark });
    wb.beam('timber', [px0, py - 2.6, z], [px1 - 0.4, py - 0.26, z], 0.18, 0.18, { color: C.oakDark });
  }
  for (let z = pz0; z < pz1; z += 0.3) if (Math.abs(z - S.z) > 0.36) wb.box('timber', px1 - px0, 0.05, 0.28, (px0 + px1) / 2, py, z + 0.15, { color: mixc2(C.oak, C.weathered, r()), lod: 'mid' });
  for (const [x, z] of [[px1 - 0.08, pz0 + 0.05], [px1 - 0.08, pz1 - 0.05], [px1 - 0.08, S.z - 0.6], [px1 - 0.08, S.z + 0.6]]) wb.box('timber', 0.08, 1.0, 0.08, x, py, z, { color: C.oak, lod: 'mid' });
  wb.box('timber', 0.07, 0.07, pz1 - pz0, px1 - 0.08, py + 1.0, S.z, { color: C.oak, lod: 'mid' });
  for (const z of [pz0 + 0.05, pz1 - 0.05]) wb.box('timber', px1 - px0, 0.07, 0.07, (px0 + px1) / 2, py + 1.0, z, { color: C.oak, lod: 'mid' });
  // a long ladder up to it from the collar
  {
    const a = [12.9, Cl.h, pz1 + 0.1], b = [12.6, py + 0.9, pz1 - 0.2];
    for (const s of [-0.22, 0.22]) wb.beam('timber', [a[0], a[1], a[2] + s], [b[0], b[1], b[2] + s], 0.07, 0.08, { color: C.weathered, lod: 'mid' });
    for (let i = 1; i < 18; i++) { const t = i / 18; wb.rod('timber', [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] - 0.22 + (b[2] - a[2]) * t], [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + 0.22 + (b[2] - a[2]) * t], 0.02, { color: C.weathered, lod: 'near' }); }
  }
  // the shear legs over the shaft: two long poles lashed at the head, a sheave block, ropes to the capstan
  const apex = [11.7, 15.6, S.z], feet = [[14.6, gy(14.6, S.z - 2.6), S.z - 2.6], [14.6, gy(14.6, S.z + 2.6), S.z + 2.6]];
  for (const ft of feet) {
    wb.rod('timber', ft, apex, 0.2, { r1: 0.13, color: mixc2(C.weathered, 0x6a5e50, r()), seg: 10 });
    wb.box('rock', 0.9, 0.3, 0.9, ft[0], ft[1] - 0.15, ft[2], { color: C.graniteDark, lod: 'mid' });
  }
  wb.rod('timber', [14.0, 4.2, S.z - 2.05], [14.0, 4.2, S.z + 2.05], 0.09, { color: C.weathered });
  // the sheave block at the head, the rope down to the rod's top, and the fall back to the capstan
  wb.box('iron', 0.3, 0.7, 0.46, apex[0] - 0.12, apex[1] - 1.0, apex[2], { color: C.iron });
  wb.add('timber', tubeGeo([[apex[0] - 0.2, apex[1] - 1.05, apex[2] + 0.1], [S.x + 0.25, 10.5, S.z + 0.12], [S.x + 0.22, 6.2, S.z + 0.14]], 0.028, 5, 0.5), {}, { color: ROPE, lod: 'mid' });
  const cy = gy(CAPSTAN.x, CAPSTAN.z) + 1.05;
  wb.add('timber', tubeGeo([[apex[0] + 0.1, apex[1] - 1.1, apex[2] - 0.1], [(apex[0] + CAPSTAN.x) / 2, (apex[1] + cy) / 2 - 0.8, (apex[2] + CAPSTAN.z) / 2], [CAPSTAN.x - 0.35, cy, CAPSTAN.z + 0.2]], 0.03, 5, 0.5), {}, { color: ROPE, lod: 'mid' });
  // a back stay from the head to a post driven in the ground
  wb.add('timber', tubeGeo([[apex[0] + 0.2, apex[1] - 0.4, apex[2]], [19.4, gy(19.4, -8.2) + 0.9, -8.2]], 0.022, 4, 0.5, 12), {}, { color: ROPE, lod: 'mid' });
  wb.rod('timber', [19.4, gy(19.4, -8.2) - 0.4, -8.2], [19.5, gy(19.4, -8.2) + 1.0, -8.3], 0.12, { color: C.weathered, lod: 'mid' });
  // the capstan's frame: a heavy sole of timbers pegged to the ground round its spindle (the drum and bars turn)
  {
    const x = CAPSTAN.x, z = CAPSTAN.z, y = gy(x, z);
    for (const a of [0, Math.PI / 2]) wb.box('timber', 3.0, 0.24, 0.3, x, y - 0.05, z, { ry: a, color: C.oakDark, lod: 'mid' });
    for (const [dx, dz] of [[1.45, 0], [-1.45, 0], [0, 1.45], [0, -1.45]]) wb.rod('timber', [x + dx, y - 0.3, z + dz], [x + dx, y + 0.35, z + dz], 0.07, { color: C.weathered, lod: 'near' });
    wb.add('timber', ropeCoilGeo(0.7, 0.05, 4, 2, 0.4), { x: x + 2.0, y, z: z + 2.4 }, { color: ROPE, lod: 'near' });
  }
  // the launder: a timber trough on trestles carrying the pump's water from the tye at the collar to the stream
  {
    const [a, b] = LAUNDER, ya = 0.95, yb = 0.45, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const mid = [(a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2], tilt = Math.atan2(ya - yb, L);
    wb.block('timber', L, 0.06, 0.56, { x: mid[0], y: mid[1] - 0.16, z: mid[2], ry, rz: -tilt, order: 'YZX' }, { color: C.oakDark });
    for (const s of [-1, 1]) {
      const off = [Math.sin(ry) * s * 0.26, Math.cos(ry) * s * 0.26];
      wb.block('timber', L, 0.34, 0.05, { x: mid[0] + off[0], y: mid[1], z: mid[2] + off[1], ry, rz: -tilt, order: 'YZX' }, { color: C.oak });
    }
    wb.add('stream', ribbon([a, b], 0.44, (x, z, i) => (i ? yb : ya) - 0.05, { step: 0.5 }), {}, { color: 0xffffff, fx: 0 });
    for (let t = 0.12; t < 1; t += 0.22) {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, yy = ya + (yb - ya) * t - 0.2, g = gy(x, z);
      for (const s of [-1, 1]) wb.rod('timber', [x + Math.sin(ry) * s * 0.34, g - 0.2, z + Math.cos(ry) * s * 0.34], [x + Math.sin(ry) * s * 0.26, yy, z + Math.cos(ry) * s * 0.26], 0.05, { color: C.weathered, lod: 'mid' });
    }
    // the tye: the box the pump delivers into at the collar, its water spilling over
    wb.box('timber', 0.9, 0.8, 0.9, a[0] + 0.3, 0.3, a[1], { color: C.oakDark, segs: [2, 2, 2] });
    wb.add('stream', new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2), { x: a[0] + 0.3, y: 1.06, z: a[1] }, { color: 0xffffff, fx: 0 });
    // the fall into the stream
    const fall = new THREE.PlaneGeometry(0.42, 1.0, 1, 4), fp = fall.attributes.position;
    for (let i = 0; i < fp.count; i++) { const t = 0.5 - fp.getY(i); fp.setZ(i, t * t * 0.6); }
    fall.computeVertexNormals();
    wb.add('stream', fall, { x: b[0] + 0.2, y: yb - 0.55, z: b[1], ry: ry + Math.PI / 2 }, { color: 0xe8d8c8, fx: 0 });
  }
  // round the house: the coal heap by the west door (shovels in it, a barrow), ash, the pump trees of
  // bored elm and the pitwork timbers waiting, a water butt, buckets
  {
    const lumps = [];
    const cx = -11, cz = 2.6, y = gy(cx, cz);
    wb.add(GROUND, heapGeo(2.6, 1.25, 1.8, 3, 1), { x: cx, y: y - 0.05, z: cz }, { color: tintE(0x1c1a18) });
    for (let i = 0; i < (low ? 90 : 240); i++) { const a = r() * 6.3, rr = Math.sqrt(r()); lumps.push({ x: cx + Math.cos(a) * rr * 2.6, y: y + Math.sqrt(Math.max(0, 1 - rr * rr)) ** 0.8 * 1.2, z: cz + Math.sin(a) * rr * 1.8, rx: r() * 3, ry: r() * 3, s: 0.8 + r() * 1.6, color: mixc2(0x1a1816, 0x2e2c28, r()) }); }
    for (let i = 0; i < 60; i++) lumps.push({ x: cx + 1 + r() * 5, y: gy(cx + 3, cz) + 0.02, z: cz - 1.5 + r() * 3.5, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 0.8, color: 0x1e1c1a });
    wb.inst('rock', lumpGeo(0.06, 9, { rough: 0.4 }), lumps, { lod: 'near' });
    shovel(wb, cx + 1.6, y + 0.5, cz + 0.3, 0.5, 0.8);
    shovel(wb, cx - 1.2, y + 0.6, cz - 0.8, -2.2, 0.9);
    barrow(wb, -8.6, gy(-8.6, 4.6), 4.6, 2.6, r, 0x1c1a18);
    wb.add(GROUND, heapGeo(1.1, 0.45, 0.9, 5, 1), { x: -13.4, y: gy(-13.4, -1), z: -1 }, { color: tintE(0x7a766e) });
    // pump trees: elm trunks bored through, iron-hooped at their ends, on bearers by the east door
    for (let i = 0; i < 4; i++) {
      const z = 2.6 + i * 0.66, x = 12.8, yy = gy(x, z) + 0.34 + (i === 3 ? 0.5 : 0) * 0;
      wb.add('timber', cylGeo(0.3, 0.32, 4.6, 12, 2), { x, y: yy, z: i === 3 ? 2.95 : z, rz: Math.PI / 2, ...(i === 3 ? { y: yy + 0.55 } : {}) }, { color: mixc2(0x6a5444, 0x7a6450, r()) });
      for (const s of [-1, 1]) wb.add('iron', cylGeo(0.33, 0.33, 0.12, 12, 1, true), { x: x + s * 2.1, y: i === 3 ? yy + 0.55 : yy, z: i === 3 ? 2.95 : z, rz: Math.PI / 2 }, { color: C.rust, lod: 'mid' });
      wb.add('rock', new THREE.CircleGeometry(0.12, 10), { x: x + 2.31, y: i === 3 ? yy + 0.55 : yy, z: i === 3 ? 2.95 : z, ry: Math.PI / 2 }, { color: 0x100c08, lod: 'near' });
    }
    for (const x of [11.2, 14.4]) wb.box('timber', 0.24, 0.14, 2.8, x, gy(x, 3.6), 3.6, { color: C.oakDark, lod: 'mid' });
    // pitwork timbers: long squared balks stacked on bearers, east of the house
    for (let i = 0; i < 7; i++) {
      const row = Math.floor(i / 4), col = i % 4, x = 15.5 + col * 0.42 + row * 0.21, z = -4.5;
      wb.box('timber', 0.36, 0.36, 7.2, x, gy(x, z) + 0.12 + row * 0.36, z, { color: mixc2(C.oak, C.weathered, r() * 0.7), segs: [1, 1, 4] });
    }
    for (const z of [-7.4, -1.6]) wb.box('timber', 2.2, 0.12, 0.24, 16.2, gy(16.2, z), z, { color: C.oakDark, lod: 'mid' });
    // a water butt and buckets by the porch, a ladder against the wall
    wb.add('timber', latheGeo([[0, 0], [0.36, 0], [0.42, 0.45], [0.38, 0.9], [0.36, 0.92], [0, 0.88]], 14, 1), { x: 3.4, y: 0, z: 1.25 }, { color: 0x5a4632, lod: 'mid' });
    for (const yy of [0.12, 0.8]) wb.add('iron', cylGeo(0.4 - yy * 0.03, 0.41 - yy * 0.03, 0.05, 14, 1, true), { x: 3.4, y: yy, z: 1.25 }, { color: C.iron, lod: 'near' });
    wb.add('water', new THREE.CircleGeometry(0.34, 14).rotateX(-Math.PI / 2), { x: 3.4, y: 0.84, z: 1.25 }, { color: 0x6a6a64, fx: 0, lod: 'near' });
    for (const [x, z] of [[-3.1, 1.3], [6.8, 1.4]]) bucket(wb, x, 0, z, r);
    for (const s of [-0.24, 0.24]) wb.beam('timber', [-7.0, 0, 1.6 + s], [-7.5, 5.6, 0.95 + s], 0.06, 0.07, { color: C.weathered, lod: 'mid' });
    for (let i = 1; i < 16; i++) { const t = i / 16; wb.rod('timber', [-7.0 - 0.5 * t, 5.6 * t, 1.36 - 0.65 * t], [-7.0 - 0.5 * t, 5.6 * t, 1.84 - 0.65 * t], 0.018, { color: C.weathered, lod: 'near' }); }
  }
}
const ROPE = 0x9a8862;

/** A shovel lying or stuck at (x, y, z), turned ry, tilted. */
function shovel(wb, x, y, z, ry, tilt = 0.9) {
  wb.block('timber', 0.04, 1.1, 0.04, { x, y: y + 0.4, z, ry, rx: tilt, order: 'YXZ' }, { color: 0x7a5e42, lod: 'near' });
  wb.block('iron', 0.26, 0.3, 0.02, { x: x + Math.sin(ry) * 0.0, y: y - 0.12, z, ry, rx: tilt, order: 'YXZ' }, { color: 0x4a4440, lod: 'near' });
}
/** A wooden bucket, iron-hooped. */
function bucket(wb, x, y, z, r) {
  wb.add('timber', latheGeo([[0, 0], [0.16, 0], [0.19, 0.32], [0.17, 0.32], [0.14, 0.03], [0, 0.03]], 12, 0.5), { x, y, z, ry: r() * 3 }, { color: 0x6a523a, lod: 'near' });
  wb.add('iron', cylGeo(0.185, 0.18, 0.03, 12, 1, true), { x, y: y + 0.25, z }, { color: C.iron, lod: 'near' });
}
/** A wheelbarrow of planks: its box, the wheel, the handles, a load of coal or ore. */
function barrow(wb, x, y, z, ry, r, load = null) {
  const f = localFrame(wb, x, z, ry, y);
  f.box('timber', 0.62, 0.32, 0.7, 0, 0.32, 0, { color: mixc2(0x6a5440, 0x7a6450, r()), lod: 'mid' });
  f.add('timber', cylGeo(0.24, 0.24, 0.08, 12, 1), 0, 0.24, -0.6, { rz: Math.PI / 2, color: 0x5a4430, lod: 'mid' });
  f.add('iron', cylGeo(0.245, 0.245, 0.06, 12, 1, true), 0, 0.24, -0.6, { rz: Math.PI / 2, color: C.iron, lod: 'near' });
  for (const s of [-0.24, 0.24]) {
    f.rod('timber', [s * 0.8, 0.26, -0.62], [s * 1.1, 0.62, 1.1], 0.035, { color: 0x6a5440, lod: 'mid' });
    f.rod('timber', [s, 0.32, 0.25], [s, 0, 0.35], 0.03, { color: 0x6a5440, lod: 'near' });
  }
  if (load !== null) f.add(GROUND, heapGeo(0.28, 0.2, 0.32, 3, 0.6), 0, 0.62, 0, { color: tintE(load), lod: 'mid' });
}
/** A two-wheeled cart: a plank body, two tall spoked wheels, the shafts resting on the ground or a block. */
function cart(wb, x, z, ry, y, r, { load = null } = {}) {
  const f = localFrame(wb, x, z, ry, y), R = 0.72;
  f.box('timber', 1.3, 0.08, 2.2, 0, R + 0.08, 0, { color: 0x6a5440 });
  for (const s of [-1, 1]) f.box('timber', 0.06, 0.4, 2.2, s * 0.64, R + 0.16, 0, { color: 0x5e4a38, lod: 'mid' });
  for (const s of [-1, 1]) f.box('timber', 1.3, 0.4, 0.06, 0, R + 0.16, s * 1.08, { color: 0x5e4a38, lod: 'mid' });
  f.add('timber', cylGeo(0.06, 0.06, 1.7, 8, 1), 0, R, 0.1, { rz: Math.PI / 2, color: 0x4a3a2a, lod: 'mid' });
  for (const s of [-1, 1]) {
    f.add('timber', new THREE.TorusGeometry(R - 0.04, 0.05, 6, 22), s * 0.78, R, 0.1, { ry: Math.PI / 2, color: 0x5a4632 });
    f.add('iron', new THREE.TorusGeometry(R, 0.03, 4, 22), s * 0.8, R, 0.1, { ry: Math.PI / 2, color: C.iron, lod: 'mid' });
    f.add('timber', cylGeo(0.12, 0.12, 0.26, 10, 1), s * 0.78, R, 0.1, { rz: Math.PI / 2, color: 0x4a3a2a, lod: 'mid' });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; f.rod('timber', [s * 0.78, R, 0.1], [s * 0.78, R + Math.sin(a) * (R - 0.06), 0.1 + Math.cos(a) * (R - 0.06)], 0.022, { color: 0x5a4632, lod: 'near' }); }
    f.rod('timber', [s * 0.42, R + 0.06, -1.0], [s * 0.36, 0.12, -2.9], 0.05, { color: 0x6a5440, lod: 'mid' });
  }
  if (load) f.add(GROUND, heapGeo(0.58, 0.32, 0.95, 4, 0.8), 0, R + 0.16, 0, { color: tintE(load), lod: 'mid' });
  void r;
}

// ── The engine pond: its water, a granite kerb on the house side, the feed pipe, rushes.
function pond({ wb, gy, r, k }) {
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + i * 0.19, x = POND.x + Math.cos(a) * (POND.r + 1.0), z = POND.z + Math.sin(a) * (POND.rz + 0.8);
    wb.box('rock', 1.1, 0.4, 0.5, x, gy(x, z) - 0.3, z, { ry: -a + Math.PI / 2, color: mixc2(C.granite, C.graniteDark, r()), lod: 'mid' });
  }
  // the feed: a lead pipe along the ground from the pond to the house's west wall
  wb.add('iron', tubeGeo([[POND.x + POND.r - 0.4, gy(POND.x + POND.r, POND.z) - 0.2, POND.z], [POND.x + POND.r + 2, gy(POND.x + POND.r + 2, POND.z) + 0.08, POND.z - 0.5], [-9, 0.08, -7.5], [-7.78, 0.2, -8.2]], 0.07, 6, 0.5, 24), {}, { color: 0x5a6068, lod: 'mid' });
  const list = [];
  for (let i = 0; i < 70 * k; i++) {
    const a = r() * 6.3, d = 0.85 + r() * 0.35, x = POND.x + Math.cos(a) * POND.r * d, z = POND.z + Math.sin(a) * POND.rz * d;
    if (Math.cos(a) > 0.6) continue;
    wb.add('moor', clumpGeo(0.9, 1.0 + r() * 0.6, MOOR.rushes, 3, 0.8), { x, y: gy(x, z) - 0.1, z, ry: r() * 3 }, { color: lin(0xffffff, 0.8 + r() * 0.3), lod: 'mid' });
  }
  void list;
}

// ── The horse whim and the whim shaft: the stand, the bearing, the ropes to the headframe, the collar,
// the hutch where the kibbles are tipped, ore heaped by it.
function whimAndShaft({ wb, gy, r }) {
  const X = WHIM.x, Z = WHIM.z, y = gy(X, Z), top = y + 6.9;
  // the stand: two raking legs from beyond the horse's ring up to a cap carrying the spindle's top
  for (const s of [-1, 1]) {
    const fz = Z + s * WHIM.legs, fy = gy(X, fz);
    wb.rod('timber', [X, fy - 0.3, fz], [X, top - 0.1, Z + s * 0.5], 0.24, { r1: 0.18, color: mixc2(C.weathered, C.oakDark, 0.4), seg: 10 });
    wb.box('rock', 1.0, 0.35, 1.0, X, fy - 0.2, fz, { color: C.graniteDark, lod: 'mid' });
    wb.rod('timber', [X + 0.8, fy - 0.3, Z + s * (WHIM.legs - 1.6)], [X, top - 1.6, Z + s * 1.0], 0.1, { color: C.weathered, lod: 'mid' });
    wb.rod('timber', [X - 0.8, fy - 0.3, Z + s * (WHIM.legs - 1.6)], [X, top - 1.6, Z + s * 1.0], 0.1, { color: C.weathered, lod: 'mid' });
  }
  wb.box('timber', 0.5, 0.45, 2.0, X, top - 0.2, Z, { color: C.oakDark });
  wb.box('iron', 0.3, 0.2, 0.3, X, top - 0.4, Z, { color: C.iron, lod: 'mid' });
  // the foot of the spindle: a granite block with its iron step
  wb.box('rock', 1.4, 0.3, 1.4, X, y - 0.1, Z, { color: C.granite });
  // the ropes from the cage to the sheaves on the headframe (they wind on and off the turning cage)
  const S = WHIM_SHAFT, sy = gy(S.x, S.z) + 6.6;
  for (const s of [-1, 1]) wb.add('timber', tubeGeo([[X + s * 1.85, y + 3.35 + s * 0.12, Z - 0.3], [S.x + s * 0.5, sy + 0.55, S.z + 0.45]], 0.025, 4, 0.5, 6), {}, { color: ROPE });
  // the headframe: four legs raking in to a cap, braces, the two sheave wheels on their axle
  const g = gy(S.x, S.z) + 0.4;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    wb.beam('timber', [S.x + dx * 2.6, g - 0.6, S.z + dz * 2.6], [S.x + dx * 1.15, sy, S.z + dz * 1.15], 0.3, 0.3, { color: mixc2(C.weathered, C.oakDark, r() * 0.5) });
    wb.box('rock', 0.7, 0.3, 0.7, S.x + dx * 2.6, g - 0.65, S.z + dz * 2.6, { color: C.graniteDark, lod: 'mid' });
  }
  for (const [a, b] of [[[-1, -1], [1, -1]], [[-1, 1], [1, 1]], [[-1, -1], [-1, 1]], [[1, -1], [1, 1]]]) {
    wb.beam('timber', [S.x + a[0] * 1.15, sy, S.z + a[1] * 1.15], [S.x + b[0] * 1.15, sy, S.z + b[1] * 1.15], 0.3, 0.32, { color: C.oakDark });
    wb.beam('timber', [S.x + a[0] * 1.95, g + 2.4, S.z + a[1] * 1.95], [S.x + b[0] * 1.95, g + 2.4, S.z + b[1] * 1.95], 0.18, 0.2, { color: C.weathered, lod: 'mid' });
  }
  wb.add('iron', cylGeo(0.06, 0.06, 2.6, 8, 1), { x: S.x, y: sy + 0.55, z: S.z, rz: Math.PI / 2 }, { color: C.iron, lod: 'mid' });
  for (const s of [-1, 1]) {
    wb.add('timber', new THREE.TorusGeometry(0.55, 0.06, 6, 20), { x: S.x + s * 0.5, y: sy + 0.55, z: S.z, ry: Math.PI / 2 }, { color: C.oakDark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; wb.rod('timber', [S.x + s * 0.5, sy + 0.55, S.z], [S.x + s * 0.5, sy + 0.55 + Math.sin(a) * 0.52, S.z + Math.cos(a) * 0.52], 0.03, { color: C.oakDark, lod: 'mid' }); }
  }
  // the collar round the shaft, its dark mouth, the lander's sollar of planks
  const f = localFrame(wb, S.x, S.z, 0, 0);
  for (const s of [-1, 1]) {
    f.box(WALL, 3.2, 1.6, 0.4, 0, g - 0.6, s * 1.6, { color: 0xffffff, segs: [3, 2, 1], paint: weather(gy, 0.8) });
    f.box(WALL, 0.4, 1.6, 2.8, s * 1.4, g - 0.6, 0, { color: 0xffffff, segs: [1, 2, 3], paint: weather(gy, 0.8) });
  }
  f.box('rock', 2.4, 0.04, 2.8, 0, g + 0.2, 0, { color: 0x030303 });
  f.box('timber', 2.4, 0.06, 0.7, 0, g + 0.95, 1.1, { color: mixc2(C.oak, C.weathered, 0.6), segs: [4, 1, 1] });
  // the hutch where the kibbles are tipped, and the ore heaped from it, waiting to go to the floors
  const hx = S.x + 3.4, hz = S.z + 2.8, hy = gy(hx, hz);
  wb.box('timber', 1.6, 0.9, 1.2, hx, hy, hz, { color: C.oakDark, segs: [2, 1, 2] });
  wb.add(GROUND, heapGeo(2.2, 0.9, 1.6, 6, 1), { x: hx + 2.2, y: hy - 0.05, z: hz + 1.2 }, { color: tintE(C.ore) });
  const lumps = [];
  heapLumpsOn(lumps, hx + 2.2, hy, hz + 1.2, 2.1, 0.9, 1.5, 160, r, [C.ore, C.oreGreen, C.gossan, 0x5a5048]);
  wb.inst('rock', lumpGeo(0.09, 4, { rough: 0.35 }), lumps, { lod: 'near' });
  barrow(wb, hx - 1.4, gy(hx - 1.4, hz + 2.2), hz + 2.2, 0.6, r, C.ore);
  barrow(wb, S.x - 3.8, gy(S.x - 3.8, S.z + 4), S.z + 4, -0.4, r, null);
}
/** Lumps over a heap, coloured from a palette. */
function heapLumpsOn(list, x, y, z, rx, h, rz, n, r, palette) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r());
    list.push({ x: x + Math.cos(a) * rr * rx, y: y + Math.sqrt(Math.max(0, 1 - rr * rr)) ** 0.8 * h * 0.95, z: z + Math.sin(a) * rr * rz, rx: r() * 3, ry: r() * 3, rz: r() * 3, s: 0.6 + r() * 1.1, color: palette[Math.floor(r() * palette.length)] });
  }
}

// ── The burrows and old shafts: spoil heaped grey and rusty, stones on it; old shafts run in, ringed with stones.
function burrowsAndOldShafts({ wb, gy, r, k }) {
  const lumps = [], big = [];
  for (const b of BURROWS) {
    for (let i = 0; i < 260 * k; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()), x = b.x + Math.cos(a) * d * (b.r + 1), z = b.z + Math.sin(a) * d * (b.rz + 1);
      if (onWater(x, z, 2)) continue;
      (r() < 0.08 ? big : lumps).push({ x, y: gy(x, z) + 0.01, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 0.9, color: mixc2(r() < 0.2 ? 0x6e5440 : 0x6a665e, 0x4e4a44, r() * 0.6) });
    }
    // the tip's edge: a little lip of fresh spoil, and a barrow left at it
    barrow(wb, b.x + b.r * 0.2, gy(b.x + b.r * 0.2, b.z) , b.z, r() * 6, r, C.spoil);
  }
  wb.inst('rock', lumpGeo(0.1, 2, { rough: 0.4 }), lumps, { lod: 'mid' });
  wb.inst('rock', lumpGeo(0.24, 7, { rough: 0.35, detail: 1 }), big, { lod: 'mid' });
  for (const [x, z] of OLD_SHAFTS) {
    const y = gy(x, z);
    wb.add(GROUND, new THREE.CircleGeometry(1.9, 16).rotateX(-Math.PI / 2), { x, y: y + 0.04, z }, { color: tintE(0x2a2620), lod: 'mid' });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + r() * 0.2, rr = 2.5 + r() * 0.3;
      wb.add('rock', lumpGeo(0.4 + r() * 0.2, i + x, { sy: 0.7, rough: 0.3 }), { x: x + Math.cos(a) * rr, y: gy(x + Math.cos(a) * rr, z + Math.sin(a) * rr) + 0.1, z: z + Math.sin(a) * rr, ry: r() * 3 }, { color: mixc2(C.granite, 0x8a8478, r()) });
    }
    // what is left of a fence round it: a few leaning posts
    for (let i = 0; i < 5; i++) { const a = r() * 6.3, xx = x + Math.cos(a) * 3.2, zz = z + Math.sin(a) * 3.2; wb.rod('timber', [xx, gy(xx, zz) - 0.3, zz], [xx + (r() - 0.5) * 0.4, gy(xx, zz) + 1.0, zz + (r() - 0.5) * 0.4], 0.06, { color: C.weathered, lod: 'mid' }); }
  }
}

// ── The dressing floors: the spalling heap, cobbles, the ore bins by grade, the cobbing shed and its
// stones, bucking plates, riddles, barrows, a hand-barrow, the cart that takes the ore away.
function dressingFloors({ wb, gy, r, k }) {
  const fy = gy((DRESS.x0 + DRESS.x1) / 2, (DRESS.z0 + DRESS.z1) / 2);
  const flat = [], lumps = [];
  // the floor: worn flat stones laid in the ground where the work is
  for (let i = 0; i < 900 * k; i++) {
    const x = DRESS.x0 + 1 + r() * (DRESS.x1 - DRESS.x0 - 2), z = DRESS.z0 + 1 + r() * (DRESS.z1 - DRESS.z0 - 2);
    if (x > BINS.x0 - 0.5 && x < BINS.x1 + 0.5 && z > BINS.z0 - 0.5) continue;
    flat.push({ x, y: gy(x, z) - 0.055, z, ry: r() * 3, sx: 1 + r() * 1.2, sz: 0.8 + r(), color: mixc2(0x6a665c, 0x504c46, r()) });
  }
  wb.inst('rock', boxGeo(0.34, 0.08, 0.28, 1.5), flat, { lod: 'mid' });
  // the spalling heap: big lumps from the mine broken down with long hammers
  const sx = 58.6, sz = 21.6;
  wb.add(GROUND, heapGeo(2.4, 0.9, 2.0, 8, 1), { x: sx, y: fy - 0.05, z: sz }, { color: tintE(0x5e5244) });
  heapLumpsOn(lumps, sx, fy, sz, 2.2, 0.9, 1.9, 120, r, [C.ore, C.oreGreen, C.gossan, 0x4e4a44, 0x6e6a60]);
  for (let i = 0; i < 26; i++) { const a = r() * 6.3, d = 2.6 + r() * 2.2; lumps.push({ x: sx + Math.cos(a) * d, y: fy + 0.04, z: sz + Math.sin(a) * d, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 0.8, color: r() < 0.5 ? C.ore : C.oreGreen }); }
  // the bins: stone stalls, each with its grade of ore, boards across their fronts
  const bw = (BINS.x1 - BINS.x0) / 4, bf = localFrame(wb, (BINS.x0 + BINS.x1) / 2, (BINS.z0 + BINS.z1) / 2, 0, fy);
  bf.box(WALL, BINS.x1 - BINS.x0 + 0.4, 1.2, 0.45, 0, -0.2, (BINS.z1 - BINS.z0) / 2 - 0.2, { color: 0xffffff, segs: [6, 1, 1], paint: weather(gy, 0.6) });
  for (let i = 0; i <= 4; i++) bf.box(WALL, 0.4, 1.05, BINS.z1 - BINS.z0, -(BINS.x1 - BINS.x0) / 2 + i * bw, -0.2, 0, { color: 0xffffff, segs: [1, 1, 4], paint: weather(gy, 0.6) });
  for (let i = 0; i <= 4; i++) bf.box('rock', 0.5, 0.1, BINS.z1 - BINS.z0 + 0.1, -(BINS.x1 - BINS.x0) / 2 + i * bw, 0.85, 0, { color: C.granite, lod: 'mid' });
  const grades = [[0x5a5a3e, 0x6a6a48], [0x7a6a48, 0x8a7652], [0x4a4640, 0x3a3834], [0x8a6040, 0x9a6e46]];
  for (let i = 0; i < 4; i++) {
    const x = BINS.x0 + bw * (i + 0.5), z = (BINS.z0 + BINS.z1) / 2 + 0.6;
    wb.add(GROUND, heapGeo(bw / 2 - 0.3, 0.8 + r() * 0.3, 2.2, 10 + i, 1), { x, y: fy - 0.1, z }, { color: tintE(grades[i][0]) });
    heapLumpsOn(lumps, x, fy - 0.1, z, bw / 2 - 0.35, 0.8, 2.1, 50, r, grades[i]);
    bf.box('timber', bw - 0.5, 0.22, 0.05, x - (BINS.x0 + BINS.x1) / 2, 0.15 + (i % 2) * 0.24, BINS.z0 - (BINS.z0 + BINS.z1) / 2 + 0.05, { color: C.weathered, lod: 'mid' });
  }
  // the cobbing shed: a rubble back wall, posts, a lean-to roof of slate; the cobbing stones in a row
  {
    const S = SHED, f = localFrame(wb, S.x, S.z, 0, fy);
    stoneWall(f, gy, -S.w / 2, S.w / 2, S.d / 2 - 0.3, 0.6, -0.3, S.h + 0.5, []);
    for (const s of [-1, 1]) stoneWall(localFrame(wb, S.x + s * (S.w / 2 - 0.25), S.z + 0.6, Math.PI / 2, fy), gy, -1.4, 1.4, 0, 0.5, -0.3, S.h, []);
    for (const k2 of [-1, 0, 1]) f.box('timber', 0.24, S.h - 0.4, 0.24, k2 * (S.w / 2 - 0.3), 0, -S.d / 2 + 0.3, { color: C.oakDark });
    f.box('timber', S.w, 0.24, 0.26, 0, S.h - 0.4, -S.d / 2 + 0.3, { color: C.oakDark });
    const ang = Math.atan2(1.0, S.d);
    f.add(SLATE, boxGeo(S.w + 0.6, 0.1, S.d / Math.cos(ang) + 0.5, 2.4, [4, 1, 2]), 0, S.h - 0.1, -0.1, { rx: -ang, color: 0xffffff });
    for (let i = 0; i < 4; i++) {
      const x = -3.4 + i * 2.6, z = -1.2;
      f.box('rock', 0.7, 0.42, 0.55, x, -0.05, z + 0.4, { color: mixc2(C.granite, C.graniteDark, r()) });
      for (let j = 0; j < 6; j++) lumps.push({ ...rel(f, x + (r() - 0.5) * 0.5, z + 0.4 + (r() - 0.5) * 0.4), y: fy + 0.42, rx: r() * 3, ry: r() * 3, s: 0.4 + r() * 0.5, color: r() < 0.5 ? C.ore : C.oreGreen });
      f.pot('timber', PROFILES.basket(0.8), x + 0.9, 0, z + 0.4, { color: 0x8a6e4a, lod: 'near' });
    }
    // bucking: iron plates on a stone bench at the west end, flat hammers on them
    f.box('rock', 1.8, 0.6, 0.7, -S.w / 2 + 1.6, -0.1, 0.4, { color: C.graniteDark });
    for (let i = 0; i < 2; i++) f.box('iron', 0.5, 0.05, 0.5, -S.w / 2 + 1.2 + i * 0.8, 0.5, 0.4, { color: 0x3a3a38, lod: 'near' });
    // riddles leaning on the back wall, long hammers
    for (let i = 0; i < 4; i++) {
      const x = 1.5 + i * 0.9;
      f.add('timber', cylGeo(0.4, 0.4, 0.12, 16, 1, true), x, 0.5, S.d / 2 - 0.75, { rx: 1.3, color: 0x7a6248, lod: 'near' });
      f.add('iron', new THREE.CircleGeometry(0.38, 12), x, 0.5, S.d / 2 - 0.72, { rx: 1.3 - Math.PI / 2, color: 0x2a2826, lod: 'near' });
    }
    for (let i = 0; i < 3; i++) f.rod('timber', [4.9 + i * 0.25, 0, S.d / 2 - 0.65], [4.9 + i * 0.25, 1.15, S.d / 2 - 0.85], 0.022, { color: 0x7a5e42, lod: 'near' });
  }
  wb.inst('rock', lumpGeo(0.1, 5, { rough: 0.4 }), lumps, { lod: 'near' });
  // barrows, a hand-barrow, a cart loaded with dressed ore by the bins
  barrow(wb, 61.5, fy, 26.4, 2.4, r, C.ore);
  barrow(wb, 53.2, fy, 29.6, -0.9, r, 0x5a5a3e);
  barrow(wb, 73, fy, 16.6, 1.2, r, null);
  {
    const f = localFrame(wb, 66.5, 23.2, 0.5, fy);
    for (const s of [-1, 1]) f.box('timber', 0.06, 0.06, 2.2, s * 0.26, 0.1, 0, { color: 0x6a5440, lod: 'mid' });
    f.box('timber', 0.58, 0.05, 0.9, 0, 0.16, 0, { color: 0x7a6450, lod: 'mid' });
    for (const s of [-1, 1]) for (const t of [-0.3, 0.3]) f.box('timber', 0.05, 0.12, 0.05, s * 0.26, 0, t, { color: 0x6a5440, lod: 'near' });
  }
  cart(wb, 48.4, 30.4, -0.3, gy(48.4, 30.4), r, { load: 0x5a5a3e });
  // the floor's edge: a low wall of dumped stone along the north, a granite trough of water for washing
  {
    const f = localFrame(wb, 70, DRESS.z0 + 0.6, 0.02, fy);
    f.box('rock', 1.8, 0.5, 0.7, 0, -0.1, 0, { color: C.granite });
    f.add('water', new THREE.PlaneGeometry(1.5, 0.45).rotateX(-Math.PI / 2), 0, 0.37, 0, { color: 0x6a645a, fx: 0, lod: 'near' });
  }
}
/** A point of a turned frame in the world, as {x, z}. */
const rel = (f, lx, lz) => { const [x, z] = f.toWorld(lx, lz); return { x, z }; };

// ── The stamps: the overshot wheel in its pit (it turns: movingParts), the stamps' frame and coffer,
// the tall launder on its trestles from the leat, the sluice; the tail race.
function stampsAndLeat({ wb, gy, r }) {
  const S = STAMPS, base = landAt(S.x, S.z), pitY = base - PIT.depth;
  // the pit's walls, lined with stone from its floor to a little above the ground
  const px = (PIT.x0 + PIT.x1) / 2, pw = PIT.x1 - PIT.x0, pd = PIT.z1 - PIT.z0;
  for (const s of [-1, 1]) {
    wb.box(WALL, 0.5, PIT.depth + 0.7, pd + 1.0, px + s * (pw / 2 + 0.25), pitY - 0.2, S.z, { color: 0xffffff, segs: [1, 2, 4], paint: weather(gy, 1.2) });
    wb.box(WALL, pw + 1.0, PIT.depth + 0.7, 0.5, px, pitY - 0.2, S.z + s * (pd / 2 + 0.25), { color: 0xffffff, segs: [2, 2, 1], paint: weather(gy, 1.2) });
  }
  wb.box('rock', pw, 0.06, pd, px, pitY, S.z, { color: 0x3a3630 });
  wb.add('stream', new THREE.PlaneGeometry(pw, pd).rotateX(-Math.PI / 2), { x: px, y: pitY + 0.12, z: S.z }, { color: 0xa8a090, fx: 0 });
  // the stamps' frame: two great uprights, cross timbers with the guides, the coffer at the foot
  const f = localFrame(wb, S.x - 2.2, S.z, 0, base);
  for (const s of [-1, 1]) {
    f.box('timber', 0.4, 5.4, 0.4, s * 2.0, -0.3, 0.55, { color: C.oakDark });
    f.box('timber', 0.4, 5.4, 0.4, s * 2.0, -0.3, -0.75, { color: C.oakDark });
    f.rod('timber', [s * 2.0, 0, 1.9], [s * 2.0, 3.6, 0.75], 0.12, { color: C.weathered, lod: 'mid' });
  }
  for (const yy of [1.55, 3.55]) for (const zz of [-0.75, 0.55]) f.box('timber', 4.4, 0.3, 0.32, 0, yy, zz, { color: C.oak });
  f.box('timber', 4.4, 0.3, 1.6, 0, 5.1, -0.1, { color: C.oakDark });
  // the coffer: a heavy timber box the heads fall into, a grate on its front, the crushed ore washing out
  f.box('timber', 3.4, 0.8, 0.9, 0, 0, -0.1, { color: 0x4a3a2c, segs: [3, 1, 1] });
  f.box('iron', 2.8, 0.36, 0.03, 0, 0.32, -0.57, { color: 0x2a2826, lod: 'mid' });
  f.add('stream', new THREE.PlaneGeometry(2.6, 0.9).rotateX(-Math.PI / 2 + 0.2), -0.1, 0.3, -1.0, { color: 0xb0a89a, fx: 0, lod: 'mid' });
  // the hopper behind, sloping down to the coffer, full of ore
  f.add('timber', boxGeo(3.0, 0.06, 1.4, 2), 0, 1.0, 1.25, { rx: 0.55, color: 0x5a4838, lod: 'mid' });
  f.add(GROUND, heapGeo(1.3, 0.35, 0.5, 3, 0.6), 0, 1.05, 1.3, { rx: 0.55, color: tintE(C.ore), lod: 'mid' });
  // the axle's bearing on the pit wall
  wb.box('rock', 0.7, 0.6, 0.8, PIT.x0 - 0.35, pitY + 2.2, S.z, { color: C.granite, lod: 'mid' });
  // the launder (flume) from the leat's end on trestles to the top of the wheel, the sluice at its head
  const wheelTop = pitY + 0.25 + 2.85 + S.wheel / 2 + 0.25;
  const pts = [], ys = [];
  for (let i = 0; i < FLUME.length - 1; i++) {
    const [ax, az] = FLUME[i], [bx, bz] = FLUME[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2);
    for (let q = 0; q < n; q++) pts.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]);
  }
  pts.push(FLUME[FLUME.length - 1]);
  const total = pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  let run = 0;
  pts.forEach((p, i) => { if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); ys.push(LEAT_Y - 0.15 + (wheelTop - LEAT_Y + 0.15) * run / total); });
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, my = (ys[i] + ys[i + 1]) / 2, tilt = Math.atan2(ys[i] - ys[i + 1], L);
    wb.block('timber', L + 0.05, 0.06, 0.62, { x: mx, y: my - 0.2, z: mz, ry, rz: -tilt, order: 'YZX' }, { color: C.oakDark });
    for (const s of [-1, 1]) wb.block('timber', L + 0.05, 0.36, 0.05, { x: mx + Math.sin(ry) * s * 0.29, y: my - 0.02, z: mz + Math.cos(ry) * s * 0.29, ry, rz: -tilt, order: 'YZX' }, { color: C.oak });
    // a trestle under each joint: two legs, a cap, a cross brace
    const g = gy(ax, az), h = ys[i] - 0.23 - g;
    if (h > 0.4) {
      for (const s of [-1, 1]) wb.rod('timber', [ax + Math.sin(ry) * s * (0.5 + h * 0.08), g - 0.3, az + Math.cos(ry) * s * (0.5 + h * 0.08)], [ax + Math.sin(ry) * s * 0.3, ys[i] - 0.23, az + Math.cos(ry) * s * 0.3], 0.08, { color: mixc2(C.weathered, C.oakDark, r() * 0.5) });
      wb.block('timber', 0.2, 0.18, 0.9, { x: ax, y: ys[i] - 0.32, z: az, ry }, { color: C.oakDark, lod: 'mid' });
      if (h > 2) wb.beam('timber', [ax + Math.sin(ry) * 0.45, g + 0.4, az + Math.cos(ry) * 0.45], [ax - Math.sin(ry) * 0.32, ys[i] - 0.6, az - Math.cos(ry) * 0.32], 0.08, 0.1, { color: C.weathered, lod: 'mid' });
    }
  }
  wb.add('stream', ribbon(pts, 0.5, (x, z, i) => ys[i] + 0.04), {}, { color: 0xd0d8dc, fx: 0 });
  // the spout over the wheel: the water falling onto its buckets
  {
    const [ex, ez] = FLUME[FLUME.length - 1];
    const sheet = new THREE.PlaneGeometry(0.5, 1.2, 1, 6), sp = sheet.attributes.position;
    for (let i = 0; i < sp.count; i++) { const t = 0.6 - sp.getY(i); sp.setZ(i, -t * 0.6 - t * t * 0.3); }
    sheet.computeVertexNormals();
    wb.add('stream', sheet, { x: ex, y: ys[ys.length - 1] - 0.55, z: ez - 0.1, ry: Math.PI / 2 }, { color: 0xe8e4dc, fx: 0, lod: 'mid' });
  }
  // the sluice at the leat's end: a board in a timber frame, a handle
  {
    const [x, z] = FLUME[0], y = gy(x, z);
    for (const s of [-1, 1]) wb.box('timber', 0.16, 1.6, 0.16, x + s * 0.5, y - 0.4, z, { color: C.oakDark, lod: 'mid' });
    wb.box('timber', 1.2, 0.16, 0.18, x, y + 1.1, z, { color: C.oakDark, lod: 'mid' });
    wb.box('timber', 0.8, 0.7, 0.05, x, y - 0.1, z + 0.08, { color: C.weathered, lod: 'mid' });
  }
  // the tail race's start: its stone-lined mouth out of the pit
  wb.box(WALL, 2.6, 0.6, 0.5, (PIT.x0 + PIT.x1) / 2, pitY + PIT.depth - 0.5, PIT.z0 - 0.75, { color: 0xffffff, paint: weather(gy, 1) });
}

// ── The count house: two storeys of rubble with granite dressings, a slate roof, end chimneys; sash
// windows (the period's: small panes), the door with its fanlight and hood, a walled garden behind,
// sycamores round it, a mounting block by the door.
/** A house's four faces as turned frames (each with its outer face toward the frame's -z), and their half-lengths. */
function faces(wb, x, z, ry, y0, w, d, T) {
  const hf = localFrame(wb, x, z, ry, y0);
  const at = (lx, lz, a) => { const [wx, wz] = hf.toWorld(lx, lz); return localFrame(wb, wx, wz, ry + a, y0); };
  return {
    hf,
    front: { f: at(0, -d / 2 + T / 2, 0), half: w / 2 },
    back: { f: at(0, d / 2 - T / 2, Math.PI), half: w / 2 },
    left: { f: at(-w / 2 + T / 2, 0, Math.PI / 2), half: d / 2 - T },
    right: { f: at(w / 2 - T / 2, 0, -Math.PI / 2), half: d / 2 - T },
  };
}
function countHouse({ wb, gy, r, low }) {
  const K = COUNT, T = 0.55, y0 = landAt(K.x, K.z) - 0.05;
  const F = faces(wb, K.x, K.z, K.ry, y0, K.w, K.d, T);
  const gyl = (x, z) => gy(x, z);
  const lower = [-4.4, -2.2, 2.2, 4.4], upper = [-4.4, -2.2, 0, 2.2, 4.4];
  const sash = (at, y, h) => ({ at, y, w: 0.92, h });
  const frontHoles = [...lower.map((a) => sash(a, 0.85, 1.5)), ...upper.map((a) => sash(a, 3.85, 1.3)), { at: 0, y: 0.12, w: 1.05, h: 2.6 }];
  stoneWall(F.front.f, gyl, -F.front.half, F.front.half, 0, T, -0.6, K.h, frontHoles, { color: 0xf0ece4 });
  const backHoles = [sash(-3, 0.85, 1.4), sash(3, 0.85, 1.4), sash(-3, 3.85, 1.2), sash(3, 3.85, 1.2), { at: 0.2, y: 0.12, w: 0.95, h: 2.2 }];
  stoneWall(F.back.f, gyl, -F.back.half, F.back.half, 0, T, -0.6, K.h, backHoles, { color: 0xf0ece4 });
  for (const side of [F.left, F.right]) stoneWall(side.f, gyl, -side.half, side.half, 0, T, -0.6, K.h, [sash(0, 3.9, 1.0)], { color: 0xf0ece4 });
  for (const a of lower) windowIn(F.front.f, a, 0.85, 0.92, 1.5, -T / 2, T, r, { arch: false, sash: true, frame: 0xe8e4da, glassAt: 0.18 });
  for (const a of upper) windowIn(F.front.f, a, 3.85, 0.92, 1.3, -T / 2, T, r, { arch: false, sash: true, frame: 0xe8e4da, glassAt: 0.18 });
  for (const [a, y, h] of [[-3, 0.85, 1.4], [3, 0.85, 1.4], [-3, 3.85, 1.2], [3, 3.85, 1.2]]) windowIn(F.back.f, a, y, 0.92, h, -T / 2, T, r, { arch: false, sash: true, frame: 0xe8e4da, glassAt: 0.18 });
  for (const side of [F.left, F.right]) windowIn(side.f, 0, 3.9, 0.92, 1.0, -T / 2, T, r, { arch: false, sash: true, frame: 0xe8e4da, glassAt: 0.18 });
  // granite quoins at the corners, a plinth, a string course between the floors
  const qs = [[F.front, -1], [F.front, 1], [F.back, -1], [F.back, 1], [F.left, -1], [F.left, 1], [F.right, -1], [F.right, 1]];
  qs.forEach(([fc, sx], i) => { const [wx, wz] = fc.f.toWorld(sx * (fc.half + (fc === F.left || fc === F.right ? T : 0)), 0); quoins(fc.f, sx * (fc.half + (fc === F.left || fc === F.right ? T : 0)), -T / 2, sx, 0, K.h, cornerSeed(Math.round(wx), Math.round(wz)), fc === F.left || fc === F.right ? 1 : 0, { lod: 'mid' }); });
  for (const fc of [F.front, F.back]) fc.f.box('rock', K.w + 0.1, 0.16, 0.08, 0, 3.35, -T / 2 - 0.03, { color: C.granite, lod: 'mid' });
  // the door: six panels painted dark green, the fanlight over it, a hood on brackets, granite steps
  {
    const f = F.front.f;
    f.box('timber', 1.0, 2.0, 0.08, 0, 0.12, -T / 2 + 0.2, { color: 0x24382c });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) f.box('timber', 0.34, 0.5, 0.03, s * 0.22, 0.3 + i * 0.62, -T / 2 + 0.15, { color: 0x2c4234, lod: 'near' });
    const fan = new THREE.PlaneGeometry(1.0, 0.5).rotateY(Math.PI), fc2 = new Float32Array(fan.attributes.position.count * 3);
    for (let i = 0; i < fan.attributes.position.count; i++) fc2.set(lin(0x3a4450), i * 3);
    fan.setAttribute('color', new THREE.BufferAttribute(fc2, 3));
    f.add('glow', fan, 0, 2.37, -T / 2 + 0.18, {});
    for (let i = 1; i < 4; i++) f.box('timber', 0.03, 0.5, 0.03, -0.5 + i * 0.25, 2.12, -T / 2 + 0.16, { color: 0xe8e4da, lod: 'near' });
    for (const s of [-1, 1]) f.box('rock', 0.2, 2.75, 0.12, s * 0.62, 0.1, -T / 2 - 0.03, { color: C.granite });
    f.box('rock', 1.55, 0.24, 0.14, 0, 2.75, -T / 2 - 0.03, { color: C.granite });
    f.box(SLATE, 1.7, 0.08, 0.75, 0, 3.0, -T / 2 - 0.36, { rx: -0.25, color: 0xffffff });
    for (const s of [-1, 1]) f.rod('timber', [s * 0.75, 2.62, -T / 2 - 0.02], [s * 0.75, 2.95, -T / 2 - 0.62], 0.04, { color: 0xe8e4da, lod: 'mid' });
    f.box('rock', 1.8, 0.16, 0.5, 0, -0.05, -T / 2 - 0.3, { color: 0x8a867c });
    f.box('rock', 2.1, 0.16, 0.45, 0, -0.2, -T / 2 - 0.7, { color: 0x8a867c });
    // the mounting block, a boot scraper
    f.box('rock', 0.9, 0.5, 0.7, 2.9, -0.2, -T / 2 - 1.2, { color: C.granite, lod: 'mid' });
    f.box('rock', 0.9, 0.25, 0.4, 2.9, -0.2, -T / 2 - 1.75, { color: C.granite, lod: 'mid' });
    f.box('iron', 0.3, 0.2, 0.03, 0.9, -0.05, -T / 2 - 0.25, { color: C.iron, lod: 'near' });
  }
  // the roof, the gables, the chimneys on them
  const rise = 3.4;
  for (const s of [-1, 1]) F.hf.add(WALL, gableGeo(K.d, rise, T, 3), s * (K.w / 2 - T / 2), K.h, 0, { color: 0xf0ece4, paint: weather(gy, 0.5) });
  pitchedRoof(F.hf, SLATE, -K.w / 2 - 0.15, K.w / 2 + 0.15, 0, K.d / 2, K.h, rise, { over: 0.32 });
  for (const s of [-1, 1]) chimney(F.hf, s * (K.w / 2 - 0.5), 0, K.h + rise - 0.6, 2.2, r, { w: 0.9, d: 0.7 });
  for (const fc of [F.front, F.back]) fc.f.box('rock', K.w + 0.3, 0.2, 0.22, 0, K.h - 0.2, -T / 2 - 0.1, { color: 0x8a867c, lod: 'mid' });
  // the garden behind: a wall with a granite coping, a gate; a bench; the sycamores round the house
  {
    const gf = localFrame(wb, K.x, K.z + K.d / 2 + 6, K.ry, y0);
    for (const [a, b, z] of [[-8.5, -0.9, 5.5], [0.9, 8.5, 5.5]]) gf.box(WALL, b - a, 1.4, 0.45, (a + b) / 2, -0.3, z, { color: 0xffffff, segs: [Math.ceil((b - a) / 1.5), 1, 1], paint: weather(gy, 0.8) });
    for (const s of [-1, 1]) gf.box(WALL, 0.45, 1.4, 11.2, s * 8.5, -0.3, 0, { color: 0xffffff, segs: [1, 1, 8], paint: weather(gy, 0.8) });
    for (const [w, d, x, z] of [[7.6, 0.55, -4.7, 5.5], [7.6, 0.55, 4.7, 5.5], [0.55, 11.2, -8.5, 0], [0.55, 11.2, 8.5, 0]]) gf.box('rock', w, 0.12, d, x, 1.1, z, { color: C.granite, lod: 'mid' });
    for (const s of [-1, 1]) gf.box('rock', 0.4, 1.7, 0.4, s * 0.95, -0.3, 5.5, { color: C.granite, lod: 'mid' });
    gf.box('timber', 1.6, 1.0, 0.05, 0, 0.1, 5.5, { color: 0x4a5a48, lod: 'mid' });
    // beds of greens and a row of beans on sticks
    for (let i = 0; i < (low ? 24 : 60); i++) { const [x, z] = gf.toWorld(-7 + r() * 14, -3 + r() * 7); wb.add('moor', clumpGeo(0.7, 0.45, MOOR.veg, 3, 0.4), { x, y: gy(x, z) - 0.02, z, ry: r() * 3 }, { color: lin(0xffffff, 0.85 + r() * 0.25), lod: 'mid' }); }
    for (let i = 0; i < 10; i++) { const [x, z] = gf.toWorld(-6 + i * 0.6, 3.6); wb.rod('timber', [x, gy(x, z), z], [x + 0.1, gy(x, z) + 1.8, z], 0.015, { color: 0x6a5a40, lod: 'near' }); wb.add('moor', clumpGeo(0.4, 1.5, MOOR.turf, 2, 0.6), { x, y: gy(x, z), z }, { color: lin(0xffffff, 0.9), lod: 'near' }); }
  }
  for (const [x, z, s] of [[-44, 13, 1.0], [-22.5, 13, 0.8], [-45.5, 31, 1.1], [-21, 31, 0.9], [-49, 22, 0.95]]) broadleaf(wb, x, gy(x, z), z, s, r, low);
}

// ── The shops: the smiths' and carpenters' shops in one range on the yard, slated; the smiths' chimney
// smoking; outside a grindstone, a quenching trough, a cart wheel and iron; the sawpit with its log.
function shops({ wb, gy, r }) {
  const Sh = SHOPS, T = 0.5, y0 = landAt(Sh.x, Sh.z) - 0.05;
  const F = faces(wb, Sh.x, Sh.z, Sh.ry, y0, Sh.w, Sh.d, T);
  const gyl = (x, z) => gy(x, z);
  const front = [{ at: -5.2, y: 0.05, w: 1.6, h: 2.3 }, { at: -2.4, y: 0.9, w: 0.9, h: 1.0 }, { at: 3.6, y: 0.05, w: 2.6, h: 2.5 }, { at: 6.8, y: 0.9, w: 0.9, h: 1.0 }];
  stoneWall(F.front.f, gyl, -F.front.half, F.front.half, 0, T, -0.6, Sh.h, front);
  stoneWall(F.back.f, gyl, -F.back.half, F.back.half, 0, T, -0.6, Sh.h, [{ at: -3, y: 0.9, w: 0.8, h: 0.9 }, { at: 4, y: 0.9, w: 0.8, h: 0.9 }]);
  for (const side of [F.left, F.right]) stoneWall(side.f, gyl, -side.half, side.half, 0, T, -0.6, Sh.h, []);
  for (const [a, y, w, h] of [[-2.4, 0.9, 0.9, 1.0], [6.8, 0.9, 0.9, 1.0]]) windowIn(F.front.f, a, y, w, h, -T / 2, T, r, { arch: false, frame: 0x6a5a48, glassAt: 0.2 });
  for (const [a, y, w, h] of [[-3, 0.9, 0.8, 0.9], [4, 0.9, 0.8, 0.9]]) windowIn(F.back.f, a, y, w, h, -T / 2, T, r, { arch: false, frame: 0x6a5a48, glassAt: 0.2 });
  // the smiths' door: a stable door, its top half open on the forge's dark; the carpenters' double doors open
  const f = F.front.f;
  f.box('rock', 1.6, 2.3, 0.05, -5.2, 0.05, 0.12, { color: 0x0c0a08 });
  f.box('timber', 1.5, 1.1, 0.07, -5.2, 0.05, -0.05, { color: 0x4a3c30 });
  f.box('timber', 0.06, 1.1, 0.8, -6.0, 1.2, -0.45, { color: 0x4a3c30, lod: 'mid' });
  f.box('rock', 2.6, 2.5, 0.05, 3.6, 0.05, 0.12, { color: 0x14100c });
  for (const s of [-1, 1]) f.box('timber', 1.28, 2.4, 0.07, 3.6 + s * 1.98, 0.05, -T / 2 - 0.05, { color: 0x5a4a3a });
  for (const [a, w] of [[-5.2, 1.6], [3.6, 2.6]]) f.box('timber', w + 0.4, 0.26, T + 0.1, a, a < 0 ? 2.35 : 2.55, 0, { color: C.oakDark });
  quoins(f, -F.front.half, -T / 2, -1, 0, Sh.h, 11, 0); quoins(f, F.front.half, -T / 2, 1, 0, Sh.h, 12, 0);
  // the roof and gables; the smiths' chimney at the west end
  const rise = 2.6;
  for (const s of [-1, 1]) F.hf.add(WALL, gableGeo(Sh.d, rise, T, 3), s * (Sh.w / 2 - T / 2), Sh.h, 0, { color: 0xffffff, paint: weather(gy, 0.5) });
  pitchedRoof(F.hf, SLATE, -Sh.w / 2 - 0.1, Sh.w / 2 + 0.1, 0, Sh.d / 2, Sh.h, rise, { over: 0.3 });
  chimney(F.hf, -Sh.w / 2 + 0.6, 0, Sh.h + rise - 0.7, 2.4, r, { w: 1.0, d: 0.9 });
  // outside: the grindstone in its frame over a trough, the quenching trough, a wheel waiting for its
  // tyre, iron bars, a pile of planks on bearers, a saw horse, shavings
  const [gx, gz] = f.toWorld(-1.2, -2.4), gyy = gy(gx, gz);
  wb.add('rock', cylGeo(0.55, 0.55, 0.16, 18, 1), { x: gx, y: gyy + 0.75, z: gz, rz: Math.PI / 2, ry: Sh.ry }, { color: 0x9a8e78 });
  for (const s of [-1, 1]) wb.box('timber', 0.1, 0.7, 0.9, gx + s * 0.25, gyy, gz, { ry: Sh.ry, color: C.oakDark, lod: 'mid' });
  wb.box('timber', 0.4, 0.3, 1.0, gx, gyy, gz, { ry: Sh.ry, color: 0x4a3a2c, lod: 'mid' });
  wb.rod('iron', [gx - 0.45, gyy + 0.75, gz], [gx - 0.65, gyy + 0.95, gz + 0.25], 0.02, { color: C.iron, lod: 'near' });
  const [tx, tz] = f.toWorld(-7.0, -1.2);
  wb.box('rock', 1.4, 0.55, 0.6, tx, gy(tx, tz) - 0.05, tz, { ry: Sh.ry, color: C.granite });
  wb.add('water', new THREE.PlaneGeometry(1.2, 0.42).rotateX(-Math.PI / 2), { x: tx, y: gy(tx, tz) + 0.46, z: tz, ry: Sh.ry }, { color: 0x3a3a36, fx: 0, lod: 'near' });
  const [wx, wz] = f.toWorld(-3.8, -0.55);
  wb.add('timber', new THREE.TorusGeometry(0.62, 0.05, 6, 20), { x: wx, y: gy(wx, wz) + 0.62, z: wz, ry: Sh.ry, rx: 0.12 }, { color: 0x5a4632, lod: 'mid' });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; wb.rod('timber', [wx, gy(wx, wz) + 0.62, wz - 0.07], [wx + Math.cos(a) * 0.58, gy(wx, wz) + 0.62 + Math.sin(a) * 0.58, wz - 0.07 * 0], 0.02, { color: 0x5a4632, lod: 'near' }); }
  for (let i = 0; i < 6; i++) { const [bx, bz] = f.toWorld(-7.6 + i * 0.06, -0.4); wb.rod('iron', [bx, gy(bx, bz) - 0.05, bz], [bx + 0.05, gy(bx, bz) + 1.9, bz + 0.28], 0.018, { color: 0x3a3632, lod: 'near' }); }
  for (let i = 0; i < 6; i++) { const [px, pz] = f.toWorld(6.4, -2.4 - i * 0.02); wb.box('timber', 3.6, 0.06, 0.3, px, gy(px, pz) + 0.2 + i * 0.065, pz - (i % 3) * 0.32 + 0.3, { ry: Sh.ry + Math.PI / 2 * 0 + (i % 2) * 0.03, color: mixc2(0x9a7a56, 0x7a6248, r()), lod: 'mid' }); }
  // the sawpit east of the range: a dark pit with a log across it on its trestles, the pit saw in it
  {
    const sx = 10.5, sz = 27, y = gy(sx, sz);
    wb.box('rock', 1.2, 0.04, 5.0, sx, y + 0.01, sz, { color: 0x0a0806 });
    for (const s of [-1, 1]) wb.box('timber', 0.24, 0.24, 5.4, sx + s * 0.72, y - 0.12, sz, { color: C.oakDark });
    wb.add('timber', cylGeo(0.36, 0.4, 5.6, 12, 2), { x: sx, y: y + 0.5, z: sz + 0.4, rx: Math.PI / 2 }, { color: 0x7a6650 });
    wb.box('iron', 0.02, 1.8, 0.18, sx + 0.06, y - 0.6, sz - 1.1, { color: 0x5a5652, lod: 'near' });
    wb.box('timber', 0.4, 0.06, 0.06, sx + 0.06, y + 1.2, sz - 1.1, { color: 0x6a5440, lod: 'near' });
    wb.add(GROUND, heapGeo(1.3, 0.22, 1.0, 9, 1), { x: sx + 2.2, y, z: sz - 1 }, { color: tintE(0xc8aa7a), lod: 'mid' });
    for (const s of [-1, 1]) wb.box('timber', 0.3, 0.6, 1.6, sx, y, sz + s * 2.6, { color: C.oakDark, lod: 'mid' });
  }
  cart(wb, 13.4, 21.5, 2.2, gy(13.4, 21.5), r);
}

// ── The cottages: limewashed rubble, thatched or slated, chimneys on the gables and party walls;
// gardens behind with greens, a furze rick, a pigsty, washing on a line; a bench by each door; the well.
function cottages({ wb, gy, r, low }) {
  for (const [ci, c] of COTTAGES.entries()) {
    const T = 0.55, y0 = landAt(c.x, c.z) - 0.05;
    const F = faces(wb, c.x, c.z, c.ry, y0, c.w, c.d, T);
    const unit = c.w / c.n, wash = mixc2(0xf4f0e6, 0xe0d8c4, r());
    const holesF = [], doors = [];
    for (let u = 0; u < c.n; u++) {
      const cx = -c.w / 2 + unit * (u + 0.5), dside = (u + ci) % 2 ? -1 : 1;
      doors.push(cx + dside * 0.8);
      holesF.push({ at: cx + dside * 0.8, y: 0.08, w: 0.85, h: 1.95 }, { at: cx - dside * 0.9, y: 0.75, w: 0.75, h: 0.85 });
      if (c.roof === 'slate') holesF.push({ at: cx - dside * 0.9, y: 2.35, w: 0.6, h: 0.6 });
    }
    stoneWall(F.front.f, gy, -F.front.half, F.front.half, 0, T, -0.6, c.h, holesF, { color: wash, weather: 1.6, key: 'plaster' });
    stoneWall(F.back.f, gy, -F.back.half, F.back.half, 0, T, -0.6, c.h, [{ at: 0.5, y: 0.8, w: 0.6, h: 0.7 }], { color: wash, weather: 1.6, key: 'plaster' });
    for (const side of [F.left, F.right]) stoneWall(side.f, gy, -side.half, side.half, 0, T, -0.6, c.h, [], { color: wash, weather: 1.6, key: 'plaster' });
    for (let u = 0; u < c.n; u++) {
      const cx = -c.w / 2 + unit * (u + 0.5), dside = (u + ci) % 2 ? -1 : 1;
      windowIn(F.front.f, cx - dside * 0.9, 0.75, 0.75, 0.85, -T / 2, T, r, { arch: false, frame: 0x8a7a64, glassAt: 0.2 });
      if (c.roof === 'slate') windowIn(F.front.f, cx - dside * 0.9, 2.35, 0.6, 0.6, -T / 2, T, r, { arch: false, frame: 0x8a7a64, glassAt: 0.2 });
      doorIn(F.front.f, cx + dside * 0.8, 0.08, 0.85, 1.95, -T / 2, r, { color: [0x3a4a5a, 0x5a3a2a, 0x4a4a3a][(u + ci) % 3], ajar: (u + ci) % 3 === 1 ? 0.9 : 0 });
      // a bench by the door, a bucket, a broom; a slate step
      const bx = cx + dside * 1.9;
      if (Math.abs(bx) < c.w / 2 - 0.4) { F.front.f.box('timber', 1.1, 0.06, 0.32, bx, 0.42, -T / 2 - 0.3, { color: 0x6a5a48, lod: 'near' }); for (const s of [-1, 1]) F.front.f.box('timber', 0.06, 0.42, 0.28, bx + s * 0.45, 0, -T / 2 - 0.3, { color: 0x5a4a3a, lod: 'near' }); }
    }
    windowIn(F.back.f, 0.5, 0.8, 0.6, 0.7, -T / 2, T, r, { arch: false, frame: 0x8a7a64, glassAt: 0.2 });
    // the roof: thatch thick and rounded, or slate; chimneys at the gables and on the party walls
    const rise = c.roof === 'thatch' ? 3.2 : 2.5;
    for (const s of [-1, 1]) F.hf.add('plaster', gableGeo(c.d, rise, T, 3), s * (c.w / 2 - T / 2), c.h, 0, { color: wash, paint: weather(gy, 0.4) });
    if (c.roof === 'thatch') thatchRoof(F.hf, -c.w / 2 - 0.1, c.w / 2 + 0.1, 0, c.d / 2, c.h, rise, r);
    else pitchedRoof(F.hf, SLATE, -c.w / 2 - 0.12, c.w / 2 + 0.12, 0, c.d / 2, c.h, rise, { over: 0.28 });
    for (let u = 0; u <= c.n; u++) { if (u > 0 && u < c.n && u % 1) continue; const lx = -c.w / 2 + unit * u + (u === 0 ? 0.45 : u === c.n ? -0.45 : 0); chimney(F.hf, lx, 0, c.h + rise - 0.5, 1.5, r, { w: 0.7, d: 0.6 }); }
    // the garden behind: walls, greens in rows, a furze rick, a pigsty, a water butt
    const gf = localFrame(wb, c.x, c.z, c.ry, y0), gz0 = c.d / 2, gz1 = c.d / 2 + 7.5;
    for (const s of [-1, 1]) gf.box(WALL, 0.5, 1.1, gz1 - gz0, s * (c.w / 2 + 0.6), -0.3, (gz0 + gz1) / 2, { color: 0xffffff, segs: [1, 1, 5], paint: weather(gy, 0.8) });
    gf.box(WALL, c.w + 1.7, 1.1, 0.5, 0, -0.3, gz1, { color: 0xffffff, segs: [Math.ceil(c.w / 1.5), 1, 1], paint: weather(gy, 0.8) });
    for (let i = 0; i < (low ? 14 : 34) * c.n; i++) {
      const row = Math.floor(r() * 5), [x, z] = gf.toWorld(-c.w / 2 + 0.5 + r() * (c.w - 1), gz0 + 1.6 + row * 1.0);
      wb.add('moor', clumpGeo(0.6, 0.42 + r() * 0.2, MOOR.veg, 3, 0.4), { x, y: gy(x, z) - 0.02, z, ry: r() * 3 }, { color: lin(0xffffff, 0.85 + r() * 0.25), lod: 'mid' });
    }
    // the furze rick: cut gorse stacked for the fire, domed, weathered brown
    {
      const [x, z] = gf.toWorld(c.w / 2 - 1.4, gz1 - 1.6), y = gy(x, z);
      wb.add(GROUND, heapGeo(1.3, 1.9, 1.1, ci + 2, 1), { x, y: y - 0.1, z }, { color: tintE(0x4a3e2a) });
      for (let i = 0; i < 9; i++) { const a = r() * 6.3; wb.add('moor', clumpGeo(1.1, 1.0, MOOR.furze, 3, 0.2), { x: x + Math.cos(a) * 0.75, y: y + 0.3 + r() * 1.0, z: z + Math.sin(a) * 0.6, ry: r() * 3, rx: (r() - 0.5) * 0.6 }, { color: lin(0xffffff, 0.9 + r() * 0.2), lod: 'mid' }); }
    }
    if (c.n > 1) {
      // the pigsty: a little stone house with a slate lean-to, its walled run
      const [x, z] = gf.toWorld(-c.w / 2 + 1.6, gz1 - 1.6), y = gy(x, z);
      wb.box(WALL, 2.0, 1.3, 1.6, x, y - 0.3, z, { ry: c.ry, color: 0xffffff, paint: weather(gy, 1) });
      wb.block(SLATE, 2.3, 0.08, 1.9, { x, y: y + 1.15, z, ry: c.ry, rx: 0.22, order: 'YXZ' }, { color: 0xffffff });
      // the washing line between two posts, shirts and shifts pegged out in the wind
      const [ax, az] = gf.toWorld(-3.2, gz0 + 4.2), [bx, bz] = gf.toWorld(3.6, gz0 + 4.6);
      for (const [px, pz] of [[ax, az], [bx, bz]]) wb.rod('timber', [px, gy(px, pz) - 0.3, pz], [px, gy(px, pz) + 2.0, pz], 0.05, { color: C.weathered, lod: 'mid' });
      const ly = (gy(ax, az) + gy(bx, bz)) / 2 + 1.95;
      wb.add('timber', tubeGeo([[ax, ly, az], [(ax + bx) / 2, ly - 0.25, (az + bz) / 2], [bx, ly, bz]], 0.008, 3, 0.5, 10), {}, { color: 0xc8b890, lod: 'near' });
      for (let i = 0; i < 6; i++) {
        const t = 0.12 + i * 0.14, x2 = ax + (bx - ax) * t, z2 = az + (bz - az) * t, sag = 0.25 * (1 - (2 * t - 1) ** 2);
        const w = 0.5 + r() * 0.35, h = 0.6 + r() * 0.4, cl = new THREE.PlaneGeometry(w, h, 2, 2), cp = cl.attributes.position;
        for (let q = 0; q < cp.count; q++) cp.setZ(q, Math.sin(cp.getX(q) * 5 + i) * 0.06 + (0.5 - cp.getY(q) / h) * 0.12);
        cl.computeVertexNormals();
        wb.add('timber', cl, { x: x2, y: ly - sag - h / 2 - 0.02, z: z2, ry: -Math.atan2(bz - az, bx - ax) }, { color: [0xe8e2d4, 0xd8ccb0, 0x8a9aa8, 0xc8b8a0, 0xa88a7a][i % 5], lod: 'mid' });
      }
    }
    const [wx, wz] = gf.toWorld(c.w / 2 + 0.2, -c.d / 2 - 0.35);
    wb.add('timber', latheGeo([[0, 0], [0.32, 0], [0.37, 0.4], [0.33, 0.8], [0, 0.78]], 12, 1), { x: wx, y: gy(wx, wz) - 0.02, z: wz }, { color: 0x5a4632, lod: 'mid' });
  }
  // the well: a round head of stone, its windlass, a bucket on the rope
  {
    const x = WELL.x, z = WELL.z, y = gy(x, z);
    wb.add(WALL, latheGeo([[0.55, -0.3], [0.8, -0.3], [0.8, 0.85], [0.55, 0.85]], 16, 3), { x, y, z }, { color: 0xffffff, paint: weather(gy, 0.8) });
    wb.add('rock', new THREE.CircleGeometry(0.56, 16).rotateX(-Math.PI / 2), { x, y: y + 0.55, z }, { color: 0x040404 });
    for (const s of [-1, 1]) wb.box('timber', 0.14, 1.6, 0.14, x + s * 0.75, y + 0.6, z, { color: C.oakDark, lod: 'mid' });
    wb.add('timber', cylGeo(0.11, 0.11, 1.5, 10, 1), { x, y: y + 1.75, z, rz: Math.PI / 2 }, { color: 0x7a6450, lod: 'mid' });
    wb.rod('iron', [x + 0.8, y + 1.75, z], [x + 0.8, y + 1.45, z + 0.3], 0.02, { color: C.iron, lod: 'near' });
    wb.rod('timber', [x - 0.1, y + 1.65, z], [x - 0.1, y + 1.0, z], 0.01, { color: ROPE, lod: 'near' });
    bucket(wb, x - 0.1, y + 0.7, z, r);
  }
}

// ── Cornish hedges: stone-faced banks of earth, turf and gorse on top; granite gateposts at the gaps.
function hedges({ wb, gy, r, k }) {
  const top = [];
  for (const run of HEDGE_RUNS) {
    for (let i = 0; i < run.length - 1; i++) {
      const [ax, az] = run[i], [bx, bz] = run[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 3));
      for (let q = 0; q < n; q++) {
        const t0 = q / n, t1 = (q + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.12, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ry = -Math.atan2(z1 - z0, x1 - x0);
        const y = Math.min(gy(x0, z0), gy(x1, z1), gy(mx, mz)) - 0.35, h = 1.6 + (gy(mx, mz) - 0.35 - y) + (hash2(mx, mz) - 0.5) * 0.2;
        const g = boxGeo(len, h, 1.75, 3, [Math.max(1, Math.ceil(len / 1.2)), 2, 1]), p = g.attributes.position;
        for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) p.setZ(v, p.getZ(v) * 0.56);
        g.computeVertexNormals();
        wb.add(WALL, g, { x: mx, y: y + h / 2, z: mz, ry }, { color: mixc2(0x7e786c, 0x6e6a5e, hash2(mz, mx)), paint: weather(gy, 1.1) });
        // the turf along the top, rounded
        wb.add(GROUND, boxGeo(len, 0.3, 1.05, 3, [2, 1, 1]), { x: mx, y: y + h + 0.05, z: mz, ry }, { color: tintE(0x55603a), lod: 'far' });
        for (let j = 0; j < 4 * k; j++) { const t = r(); top.push([x0 + (x1 - x0) * t + (r() - 0.5) * 0.5, y + h + 0.15, z0 + (z1 - z0) * t + (r() - 0.5) * 0.5]); }
      }
    }
    // granite gateposts where a run ends at a gap
    for (const end of [run[0], run[run.length - 1]]) {
      if (!HEDGE_GAPS.some(([gx, gz]) => Math.hypot(gx - end[0], gz - end[1]) < 3) && !(Math.abs(end[1] - 106) < 1.5 && end[0] > -13 && end[0] < 3)) continue;
      wb.box('rock', 0.38, 1.9, 0.38, end[0], gy(end[0], end[1]) - 0.3, end[1], { color: mixc2(C.granite, C.graniteDark, r()) });
    }
  }
  // the field gate across the track where it leaves, shut
  {
    const y = Math.min(gy(-12, 106), gy(2, 106));
    for (let i = 0; i < 5; i++) wb.box('timber', 13.6, 0.1, 0.06, -5, y + 0.25 + i * 0.26, 106, { color: C.weathered, lod: 'mid' });
    for (let i = 0; i < 6; i++) wb.box('timber', 0.1, 1.3, 0.08, -11.6 + i * 2.6, y + 0.1, 106.05, { color: C.weathered, lod: 'mid' });
  }
  // what grows on them: gorse, moor grass, bracken, heather; a wind-bent thorn now and then
  for (const [x, y, z] of top) {
    const pick = r(), reg = pick < 0.34 ? MOOR.gorse : pick < 0.62 ? MOOR.tussock : pick < 0.8 ? MOOR.bracken : pick < 0.92 ? MOOR.heather : MOOR.flowers;
    const s = reg === MOOR.gorse ? 1.0 + r() * 0.8 : reg === MOOR.flowers ? 0.7 + r() * 0.4 : 0.7 + r() * 0.5;
    wb.add('moor', clumpGeo(s * 1.1, s * (reg === MOOR.gorse ? 0.8 : 0.7), reg, 3, 0.7), { x, y: y - 0.15, z, ry: r() * 3 }, { color: lin(0xffffff, 0.8 + r() * 0.35), lod: 'mid' });
  }
  for (let i = 0; i < 26; i++) {
    const run = HEDGE_RUNS[Math.floor(r() * HEDGE_RUNS.length)], j = Math.floor(r() * (run.length - 1)), t = r();
    const x = run[j][0] + (run[j + 1][0] - run[j][0]) * t, z = run[j][1] + (run[j + 1][1] - run[j][1]) * t;
    thorn(wb, x, gy(x, z) + 1.2, z, 0.8 + r() * 0.5, r);
  }
}
/**
 * A clump of a tree's crown placed at `at` (as the builder would place it), its normals turned out
 * from the crown's middle: the crown is shaded as one rounded mass, lit on the sun's side and filled
 * by the sky on the other, not as flat cards each dark from behind (a crown seen against the sun
 * was a black silhouette).
 */
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cv = new THREE.Vector3(), _cn = new THREE.Vector3();
function crownClump(g, at, centre) {
  _cm.compose(_cv.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _cq.setFromEuler(_ce.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)), _cn.set(1, 1, 1));
  g.applyMatrix4(_cm);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    _cv.set(p.getX(i) - centre[0], (p.getY(i) - centre[1]) * 1.3, p.getZ(i) - centre[2]).normalize();
    _cn.set(n.getX(i), n.getY(i), n.getZ(i)).multiplyScalar(0.2).add(_cv).normalize();
    n.setXYZ(i, _cn.x, _cn.y, _cn.z);
  }
  return g;
}
/**
 * A broadleaf tree (sycamore, the tree planted round Cornish houses for shelter): a stout trunk
 * forking into limbs, a rounded crown of many leafy clumps leaning a little away from the wind, darker
 * underneath. Its trunk and crown are drawn at the same distances, so it never floats.
 */
function broadleaf(wb, x, y, z, s, r, low, lod = 'far') {
  const h = 3.0 * s, lean = [WIND[0] * 0.6 * s, 0, WIND[2] * 0.6 * s];
  const fork = [x + lean[0] * 0.4, y + h, z + lean[2] * 0.4];
  wb.rod('timber', [x, y - 0.3, z], fork, 0.36 * s, { r1: 0.26 * s, color: 0x5a554c, seg: 10, lod });
  const cc = [x + lean[0], y + h + 2.6 * s, z + lean[2]], tips = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r() * 0.8, L = (1.6 + r() * 1.2) * s;
    const tip = [cc[0] + Math.cos(a) * L, cc[1] + (r() - 0.2) * 1.6 * s, cc[2] + Math.sin(a) * L];
    wb.rod('timber', fork, tip, 0.17 * s, { r1: 0.08 * s, color: 0x5a554c, lod });
    tips.push(tip);
  }
  const n = low ? 16 : 34;
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, a = r() * Math.PI * 2, rr = Math.cbrt(r());
    const px = cc[0] + Math.sqrt(1 - u * u) * Math.cos(a) * 3.3 * s * rr, py = cc[1] + u * 2.5 * s * rr, pz = cc[2] + Math.sqrt(1 - u * u) * Math.sin(a) * 3.3 * s * rr;
    const w = (2.2 + r() * 1.4) * s, shade2 = 0.72 + 0.4 * (u * 0.5 + 0.5) + r() * 0.12;
    wb.add('moor', crownClump(clumpGeo(w, w * 0.85, MOOR.leaf, 3, 0.35), { x: px, y: py - w * 0.42, z: pz, ry: r() * 3, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 }, cc), {}, { color: lin(mixc2(0xd8e8c0, 0xc8d8a8, r()), shade2), lod });
  }
  void tips;
}
/** A hawthorn bent by the wind off the sea: a leaning trunk, its crown streaming north-east. */
function thorn(wb, x, y, z, s, r, lod = 'far') {
  const lean = [WIND[0] * 1.1 * s, 0, WIND[2] * 1.1 * s];
  const top = [x + lean[0], y + 1.5 * s, z + lean[2]];
  wb.rod('timber', [x, y - 0.4, z], top, 0.15 * s, { r1: 0.08 * s, color: 0x4a4038, lod });
  wb.rod('timber', [x + lean[0] * 0.3, y + 0.6 * s, z + lean[2] * 0.3], [top[0] + WIND[0] * 1.3 * s + 0.4, top[1] - 0.3 * s, top[2] + WIND[2] * 1.3 * s], 0.08 * s, { r1: 0.04 * s, color: 0x4a4038, lod });
  for (let i = 0; i < 11; i++) {
    const d = r() * 2.2 * s - 0.4 * s, cx = top[0] + WIND[0] * d + (r() - 0.5) * 1.6 * s, cz = top[2] + WIND[2] * d + (r() - 0.5) * 1.6 * s;
    const cy = top[1] - 1.1 * s + r() * 1.2 * s - Math.max(0, d) * 0.25 * s, w = (1.2 + r() * 0.8) * s;
    wb.add('moor', crownClump(clumpGeo(w, w * 0.8, MOOR.thorn, 3, 0.3), { x: cx, y: cy - w * 0.25, z: cz, ry: r() * 3, rx: (r() - 0.5) * 0.5 }, [top[0] + WIND[0] * 0.6 * s, top[1] - 0.6 * s, top[2] + WIND[2] * 0.6 * s]), {}, { color: lin(0xffffff, (cy < top[1] - 0.5 * s ? 0.8 : 0.98) * (0.85 + r() * 0.25)), lod });
  }
}

// ── The track and the lane: ruts and the grass between them, puddles, stones; carts.
function track({ wb, gy, r, k }) {
  for (const s of [-0.78, 0.78]) {
    const off = TRACK.map(([x, z], i) => { const [ax, az] = TRACK[Math.max(0, i - 1)], [bx, bz] = TRACK[Math.min(TRACK.length - 1, i + 1)], L = Math.hypot(bx - ax, bz - az); return [x - (bz - az) / L * s, z + (bx - ax) / L * s]; });
    wb.add(GROUND, ribbon(off, 0.4, (x, z) => gy(x, z) + 0.025, { step: 1 }), {}, { color: tintE(0x3e342a), lod: 'mid' });
  }
  const tufts = [], stones = [];
  const along = (line, n, fn) => { for (let i = 0; i < n; i++) { const j = Math.floor(r() * (line.length - 1)), t = r(); fn(line[j][0] + (line[j + 1][0] - line[j][0]) * t, line[j][1] + (line[j + 1][1] - line[j][1]) * t, line[j], line[j + 1]); } };
  along(TRACK, 420 * k, (x, z) => { tufts.push({ x: x + (r() - 0.5) * 0.4, z: z + (r() - 0.5) * 0.4 }); });
  along(LANE, 200 * k, (x, z) => { tufts.push({ x: x + (r() - 0.5) * 0.4, z: z + (r() - 0.5) * 0.4 }); });
  along(TRACK, 60 * k, (x, z, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = (r() < 0.5 ? -1 : 1) * (2.6 + r() * 0.8); const px = x - (b[1] - a[1]) / L * o, pz = z + (b[0] - a[0]) / L * o; if (!built(px, pz)) wb.add('moor', clumpGeo(0.6, 0.8 + r() * 0.4, MOOR.flowers, 3, 0.8), { x: px, y: gy(px, pz) - 0.05, z: pz, ry: r() * 3 }, { color: lin(0xffffff, 0.9 + r() * 0.2), lod: 'mid' }); });
  for (const q of tufts) wb.add('moor', clumpGeo(0.3 + r() * 0.2, 0.24 + r() * 0.1, MOOR.sward, 3, 0.4), { x: q.x, y: gy(q.x, q.z) - 0.03, z: q.z, ry: r() * 3 }, { color: lin(0xffffff, 0.8 + r() * 0.3), lod: 'mid' });
  along(TRACK, 600 * k, (x, z, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = (r() - 0.5) * 4.4; const px = x - (b[1] - a[1]) / L * o, pz = z + (b[0] - a[0]) / L * o; stones.push({ x: px, y: gy(px, pz) + 0.02, z: pz, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 1.2, color: mixc2(0x8a867a, 0x6a6458, r()) }); });
  wb.inst('rock', lumpGeo(0.06, 3, { rough: 0.35 }), stones, { lod: 'near' });
  // puddles in the ruts
  for (let i = 0; i < 14; i++) {
    const j = 1 + Math.floor(r() * (TRACK.length - 3)), t = r(), [ax, az] = TRACK[j], [bx, bz] = TRACK[j + 1], L = Math.hypot(bx - ax, bz - az), s = r() < 0.5 ? -0.78 : 0.78;
    const x = ax + (bx - ax) * t - (bz - az) / L * s, z = az + (bz - az) * t + (bx - ax) / L * s;
    wb.add('water', new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), { x, y: gy(x, z) + 0.06, z, ry: Math.atan2(bx - ax, bz - az), sx: 0.25 + r() * 0.12, sz: 0.5 + r() * 0.6 }, { color: 0x5a5448, fx: 0, lod: 'mid' });
  }
  // a cart by the coal heap, shafts down, and one coming up the track loaded with coal
  cart(wb, -14.6, 6.4, 1.1, gy(-14.6, 6.4), r, { load: 0x1c1a18 });
  cart(wb, -9.4, 74, 0.2, gy(-9.4, 74), r, { load: 0x1c1a18 });
}

// ── The moor: gorse, heather, bracken, tussocks and turf, rushes in the wet, granite boulders, thorns.
function moor({ wb, gy, r, k, low }, B) {
  const ok = (x, z, pad = 0) => !built(x, z, pad) && !onWay(x, z) && !onWater(x, z) && distTo(LAUNDER, x, z) > 2;
  const add = (reg, x, z, w, h, sway, tint = 1, lod = 'mid', rx = 0) => wb.add('moor', clumpGeo(w, h, reg, 3, sway), { x, y: gy(x, z) - 0.06, z, ry: r() * 3, rx }, { color: lin(0xffffff, tint), lod });
  // gorse: rounded bushes where it grows thick, each a few clumps; scattered single ones elsewhere
  for (let i = 0; i < 2600 * k; i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0), g = gorseAt(x, z);
    if (r() > 0.08 + g * 0.9 || !ok(x, z, 1)) continue;
    const s = 0.7 + r() * 0.9 + g * 0.5;
    for (let j = 0; j < 3; j++) add(MOOR.gorse, x + (r() - 0.5) * s * 0.8, z + (r() - 0.5) * s * 0.8, s * (0.9 + r() * 0.4), s * (0.8 + r() * 0.35), 0.25, 0.85 + r() * 0.3, 'mid', (r() - 0.5) * 0.3);
  }
  // heather in patches, low and wide
  for (let i = 0; i < 5200 * k; i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0), h = heatherAt(x, z);
    if (r() > 0.05 + h * 0.9 || !ok(x, z)) continue;
    add(MOOR.heather, x, z, 0.6 + r() * 0.45, 0.42 + r() * 0.25, 0.3, 1.0 + r() * 0.3);
  }
  // bracken on the slopes and by the hedges, moor grass everywhere, turf where it is grazed short
  for (let i = 0; i < 1400 * k; i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0);
    if (!ok(x, z) || fbm(x / 20 + 40, z / 20) < 0.55) continue;
    add(MOOR.bracken, x, z, 1.0 + r() * 0.6, 0.8 + r() * 0.5, 0.9, 0.8 + r() * 0.3);
  }
  for (let i = 0; i < 5200 * k; i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0);
    if (!ok(x, z)) continue;
    if (r() < 0.6) add(MOOR.tussock, x, z, 0.6 + r() * 0.5, 0.45 + r() * 0.4, 0.8, 0.8 + r() * 0.35);
    else add(MOOR.tussock, x, z, 0.45 + r() * 0.3, 0.3 + r() * 0.2, 0.6, 0.9 + r() * 0.3);
  }
  // near the walker only: a denser sward of turf round the house and the yards' edges
  for (let i = 0; i < (low ? 0 : 1600); i++) {
    const x = -40 + r() * 100, z = -35 + r() * 80;
    if (built(x, z, -2.5) || onWay(x, z, 2.4) || onWater(x, z, 1.4)) continue;
    add(MOOR.sward, x, z, 0.3 + r() * 0.2, 0.22 + r() * 0.12, 0.5, 0.85 + r() * 0.3, 'near');
  }
  // rushes along the stream, the tail race and wet hollows
  for (let i = 0; i < 700 * k; i++) {
    const line = r() < 0.65 ? STREAM : TAIL, j = Math.floor(r() * (line.length - 1)), t = r();
    const [ax, az] = line[j], [bx, bz] = line[j + 1], L = Math.hypot(bx - ax, bz - az), o = (r() < 0.5 ? -1 : 1) * (1.4 + r() * 2.4);
    const x = ax + (bx - ax) * t - (bz - az) / L * o, z = az + (bz - az) * t + (bx - ax) / L * o;
    if (built(x, z)) continue;
    add(MOOR.rushes, x, z, 0.8 + r() * 0.5, 0.9 + r() * 0.6, 0.8, 0.8 + r() * 0.3);
  }
  // granite boulders, half sunk, lichened; more on the higher ground
  const bould = [];
  for (let i = 0; i < 240 * (low ? 0.6 : 1); i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0);
    if (!ok(x, z, 2) || r() < 0.4 - gy(x, z) * 0.05) continue;
    const s = 0.4 + r() ** 2 * 1.6;
    bould.push({ x, y: gy(x, z) - s * 0.3, z, rx: r() * 0.4, ry: r() * 3, sx: s * (1 + r() * 0.5), sy: s * 0.65, sz: s, color: mixc2(0x66645c, 0x504e48, r()) });
  }
  wb.inst('rock', lumpGeo(0.9, 11, { rough: 0.3, detail: 2 }), bould, { lod: 'far' });
  // wind-bent thorns on the open moor, and two by the cottages
  for (let i = 0; i < 16 * (low ? 0.6 : 1); i++) {
    const x = B.x0 + 10 + r() * (B.x1 - B.x0 - 20), z = B.z0 + 10 + r() * (B.z1 - B.z0 - 20);
    if (!ok(x, z, 3)) continue;
    thorn(wb, x, gy(x, z), z, 0.9 + r() * 0.6, r);
  }
  for (const [x, z] of [[-64, 70], [-80, 66], [-26, 64]]) thorn(wb, x, gy(x, z), z, 1.3, r);
}

// ── The parts that move: the horse walking the whim's ring and the cage turning with it, the kibbles
// rising and falling in the whim shaft, the capstan, the water wheel and the stamps lifting and falling.
function movingParts({ gy }, quality) {
  const group = new THREE.Group();
  group.name = 'steam-moving';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const geos = [];
  const colored = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = lin(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  };
  const merge = (list) => { const out = mergeColored(list); geos.push(out); return out; };
  const mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  const rod = (a, b, r0, hex, seg = 6) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const g = new THREE.CylinderGeometry(r0, r0, L, seg).translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return colored(g.translate(...a), hex);
  };
  // the whim's cage: the spindle, two rings of spokes, the staves round, the rope wound on, the sweep
  const wy = gy(WHIM.x, WHIM.z);
  const cage = [];
  cage.push(colored(new THREE.CylinderGeometry(0.2, 0.24, 6.6, 10).translate(0, 3.3, 0), 0x5a4634));
  for (const yy of [2.95, 3.85]) {
    cage.push(colored(new THREE.TorusGeometry(1.9, 0.08, 6, 28).rotateX(Math.PI / 2).translate(0, yy, 0), 0x5a4634));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; cage.push(rod([0, yy, 0], [Math.cos(a) * 1.9, yy, Math.sin(a) * 1.9], 0.06, 0x4e3c2c)); }
  }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; cage.push(rod([Math.cos(a) * 1.9, 2.95, Math.sin(a) * 1.9], [Math.cos(a) * 1.9, 3.85, Math.sin(a) * 1.9], 0.045, 0x6a5440)); }
  for (let t = 0; t < 5; t++) cage.push(colored(new THREE.TorusGeometry(1.96, 0.03, 4, 32).rotateX(Math.PI / 2).translate(0, 3.15 + t * 0.07 + (t > 2 ? 0.25 : 0), 0), ROPE));
  // the sweep: out to the horse, its swingletree; and a strut up to the cage
  cage.push(rod([0, 1.35, 0], [WHIM.r + 0.4, 1.2, 0], 0.11, 0x5a4634, 8));
  cage.push(rod([0.3, 2.9, 0], [3.2, 1.3, 0], 0.07, 0x5a4634));
  cage.push(colored(new THREE.BoxGeometry(0.1, 0.1, 0.9).translate(WHIM.r + 0.4, 1.15, 0), 0x4a3a2a));
  const cageM = mesh(merge(cage));
  cageM.position.set(WHIM.x, wy, WHIM.z);
  // the horse: a stocky brown cob in a collar and traces, walking the ring (legs moved in the shader)
  const horse = horseMesh(quality);
  group.add(horse.mesh);
  // the kibbles: iron-bound buckets on the two ropes, and the ropes down from the sheaves
  const S = WHIM_SHAFT, sy = gy(S.x, S.z) + 6.6 + 0.55;
  const kib = merge([
    colored(new THREE.CylinderGeometry(0.38, 0.32, 0.8, 12).translate(0, -1.25, 0), 0x3e3a36),
    colored(new THREE.TorusGeometry(0.39, 0.03, 4, 14).rotateX(Math.PI / 2).translate(0, -0.9, 0), 0x2a2622),
    colored(new THREE.TorusGeometry(0.34, 0.03, 4, 14).rotateX(Math.PI / 2).translate(0, -1.55, 0), 0x2a2622),
    colored(new THREE.TorusGeometry(0.36, 0.025, 4, 12, Math.PI).translate(0, -0.85, 0), 0x2a2622),
    colored(new THREE.SphereGeometry(0.3, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0, -0.85, 0), 0x6a5a40),
  ]);
  const rope = merge([colored(new THREE.CylinderGeometry(0.022, 0.022, 1, 4).translate(0, -0.5, 0), ROPE)]);
  const kibbles = [-1, 1].map((s) => { const k2 = mesh(kib), rp = mesh(rope); return { k: k2, rp, x: S.x + s * 0.5, z: S.z - 0.55, s }; });
  // the capstan: its drum and the four bars
  const capY = gy(CAPSTAN.x, CAPSTAN.z);
  const cap = [colored(new THREE.CylinderGeometry(0.45, 0.55, 1.1, 12).translate(0, 0.75, 0), 0x5a4634), colored(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 12).translate(0, 1.36, 0), 0x4a3a2a)];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; cap.push(rod([Math.cos(a) * 0.4, 1.12, Math.sin(a) * 0.4], [Math.cos(a) * 2.3, 1.1, Math.sin(a) * 2.3], 0.05, 0x7a6248)); }
  const capM = mesh(merge(cap));
  capM.position.set(CAPSTAN.x, capY, CAPSTAN.z);
  // the wheel: rims, arms, buckets between the shrouds, the axle and its cams through to the stamps
  const R = STAMPS.wheel / 2, pitY = landAt(STAMPS.x, STAMPS.z) - PIT.depth, ay = pitY + 0.25 + 2.85, wx = (PIT.x0 + PIT.x1) / 2;
  const wheel = [];
  for (const s of [-0.5, 0.5]) {
    wheel.push(colored(new THREE.TorusGeometry(R, 0.07, 6, 40).rotateY(Math.PI / 2).translate(s, 0, 0), 0x4a3a2c));
    wheel.push(colored(new THREE.TorusGeometry(R - 0.45, 0.05, 6, 40).rotateY(Math.PI / 2).translate(s, 0, 0), 0x4a3a2c));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; wheel.push(rod([s, 0, 0], [s, Math.sin(a) * (R - 0.45), Math.cos(a) * (R - 0.45)], 0.07, 0x5a4634)); }
  }
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; wheel.push(colored(new THREE.BoxGeometry(1.0, 0.05, 0.42).rotateX(a + 0.6).translate(0, Math.sin(a) * (R - 0.22), Math.cos(a) * (R - 0.22)), 0x5e4a38)); }
  wheel.push(colored(new THREE.CylinderGeometry(0.18, 0.18, 7.4, 10).rotateZ(Math.PI / 2).translate(-2.8, 0, 0), 0x4a3a2c));
  for (let k = 0; k < 3; k++) for (let c = 0; c < 2; c++) { const a = c * Math.PI + k * 2.1, lx = STAMPS.x - 3.2 + k - wx; wheel.push(colored(new THREE.BoxGeometry(0.14, 0.12, 0.55).translate(0, 0, 0.3).rotateX(a).translate(lx, 0, 0), 0x3a3632)); }
  const wheelM = mesh(merge(wheel));
  wheelM.position.set(wx, ay, STAMPS.z);
  // the stamps' stems and their iron heads (three; they lift on the cams and drop)
  const base = landAt(STAMPS.x, STAMPS.z), tap = ay - base - 0.45 + 0.42;
  const stem = merge([colored(new THREE.BoxGeometry(0.2, 3.6, 0.2).translate(0, 1.95, 0), 0x6a5440), colored(new THREE.BoxGeometry(0.26, 0.4, 0.26).translate(0, 0.2, 0), 0x2e2c2a), colored(new THREE.BoxGeometry(0.14, 0.1, 0.36).translate(0, tap, 0.24), 0x3a3632)]);
  const stems = [0, 1, 2].map((i) => { const m = mesh(stem); m.position.set(STAMPS.x - 3.2 + i, base + 0.45, STAMPS.z - 0.42); return m; });
  const beam = workingBeam({ colored, rod, merge, mesh });
  const hpath = horse.path;
  // A handle for a mission (render/missions/steam.js): the engine stopped (the Collectors have its
  // injection pipe), or set going again. Stopped, the beam and its rods stand as such an engine rests,
  // the pump rod's weight holding the outdoor end down and the piston at the top of the cylinder.
  // The whim, the capstan, the wheel and the stamps go on.
  let stopped = false;
  group.userData.stopEngine = (on = true) => { stopped = !!on; };
  return {
    group,
    update(t, camera) {
      beam.update(stopped ? 0 : t);
      // the horse: a few rounds one way, a rest while the kibble is landed, then turned and back
      const st = horse.at(t);
      horse.place(st);
      // the cage turns with the horse; the sweep trails behind him on the ring
      const ang = Math.atan2(st.z - WHIM.z, st.x - WHIM.x);
      cageM.rotation.y = -(ang - st.dir * (2.3 / WHIM.r));
      // the kibbles: one comes up as the other goes down, by how far the horse has walked
      const u = st.wound;
      for (const kb of kibbles) {
        const depth = kb.s > 0 ? u : 1 - u, ky = sy - 1.0 - depth * 22;
        kb.k.position.set(kb.x, ky + Math.sin(t * 1.3 + kb.s) * 0.02, kb.z);
        kb.k.rotation.y = t * 0.15 * kb.s;
        kb.k.visible = ky > sy - 12;
        kb.rp.position.set(kb.x, sy, kb.z); kb.rp.scale.set(1, Math.max(0.1, sy - ky - 0.5 + 0.5), 1);
      }
      capM.rotation.y = -t * 0.32 / CAPSTAN.r;
      // the wheel turns slowly; each stamp is lifted by its cam and falls
      const wa = t * 0.9;
      wheelM.rotation.x = -wa;
      stems.forEach((m, i) => {
        const c = ((wa / Math.PI + i / 3) % 1 + 1) % 1, lift = c < 0.8 ? c / 0.8 : 1 - (c - 0.8) / 0.03;
        m.position.y = base + 0.45 + Math.max(0, Math.min(1, lift)) * 0.38;
      });
      const far = camera ? camera.position : null;
      group.visible = true;
      void far; void hpath;
    },
    dispose() { for (const g of geos) g.dispose(); mat.dispose(); horse.dispose(); },
  };
}
/**
 * The engine at work: the great beam rocking on the bob wall, a stroke about every five seconds (the
 * engineman's "about every five seconds"). In the power stroke the steam under the piston is
 * condensed and the air drives it down: the indoor end goes down, the outdoor end lifts the pump
 * rod; then the rod's own weight draws it down again, slower, while steam refills the cylinder. The
 * arch heads keep the chains hanging plumb, so the piston's chain and the plug tree indoors and the
 * pump chain and main rod outside move straight up and down. Three meshes.
 */
export const BEAM_STROKE = Object.freeze({ period: 5, power: 1.5, back: 2.7, amp: 0.22 });
/** The beam's angle at time t (radians; + is the indoor end down), from -amp (the piston at the top) to +amp. Pure. */
export function beamAngle(t, S = BEAM_STROKE) {
  const c = ((t % S.period) + S.period) % S.period;
  const ease = (x) => x * x * (3 - 2 * x);
  const u = c < S.power ? ease(c / S.power) : c < S.power + S.back ? 1 - ease((c - S.power) / S.back) : 0;
  return -S.amp + 2 * S.amp * u;
}
function workingBeam({ colored, rod, merge, mesh }) {
  const { BZ, BEAM, CYL } = ENGINE, { y, pivotX, half, w } = BEAM, IRON = 0x3a3430, OAK = 0x6a5038, OAK_DARK = 0x4a3828;
  // the beam, its straps and gudgeon, the two arch heads and their struts: built about the pivot
  const parts = [colored(new THREE.BoxGeometry(2 * half + 0.3, w, w), OAK)];
  for (const k of [-1.6, -0.5, 0.5]) parts.push(colored(new THREE.BoxGeometry(0.08, w + 0.03, w + 0.03).translate(k, 0, 0), IRON));
  parts.push(colored(new THREE.CylinderGeometry(0.09, 0.09, w + 0.5, 8).rotateX(Math.PI / 2), IRON));
  for (const s of [-1, 1]) {
    parts.push(colored(new THREE.TorusGeometry(half, 0.16, 6, 16, 0.5).rotateZ((s < 0 ? Math.PI : 0) - 0.25), OAK_DARK));
    for (let k = 0; k < 5; k++) { const a = -0.25 + k * 0.125; parts.push(rod([s * half * 0.55 * Math.cos(a), 0, 0], [s * half * Math.cos(a), s * Math.sin(a) * half, 0], 0.08, OAK_DARK)); }
  }
  const beamM = mesh(merge(parts));
  beamM.position.set(pivotX, y, BZ);
  // the chains, plumb from each arch head (a unit length, stretched to reach)
  const link = merge([colored(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0), IRON)]);
  const chainIn = mesh(link), chainOut = mesh(link);
  // indoors: the plug tree hanging from the beam beside the cylinder, its tappets
  const px = CYL.x + 0.62, plugLen = y - 3.7 - w / 2;
  const plug = [colored(new THREE.BoxGeometry(0.12, plugLen, 0.12).translate(0, -w / 2 - plugLen / 2, 0), OAK)];
  for (let k = 0; k < 6; k++) plug.push(colored(new THREE.BoxGeometry(0.04, 0.04, 0.2).translate(0, -w / 2 - plugLen + 0.3 + k * 0.6, 0), IRON));
  const plugM = mesh(merge(plug));
  // outside: the main rod down the shaft, iron-strapped, its top iron where the chain takes it
  const S = SHAFT, rodTop = y - 3.2;
  const main = [colored(new THREE.BoxGeometry(0.34, 6.4, 0.34).translate(0, -0.6 + 3.2 - rodTop, 0), OAK)];
  for (let k = 0; k < 6; k++) main.push(colored(new THREE.BoxGeometry(0.38, 0.08, 0.38).translate(0, 0.4 + k * 0.95 - rodTop, 0), IRON));
  main.push(colored(new THREE.BoxGeometry(0.12, 0.5, 0.5).translate(0, 5.4 + 0.25 - rodTop, 0), IRON));
  const mainM = mesh(merge(main));
  const pistonTop = CYL.bed + CYL.len - 0.12; // the piston's chain's end at the top of its stroke
  return {
    update(t) {
      const a = beamAngle(t), down = half * (a + BEAM_STROKE.amp); // how far the arch heads have wound
      beamM.rotation.z = a; // (+a: the indoor end, at -x, goes down)
      const yin = pistonTop - down;
      chainIn.position.set(pivotX - half, y, BZ); chainIn.scale.set(1, y - yin, 1);
      plugM.position.set(px, y - (pivotX - px) * Math.sin(a), BZ);
      const yout = rodTop + down;
      chainOut.position.set(pivotX + half, y, BZ); chainOut.scale.set(1, Math.max(0.2, y - yout), 1);
      mainM.position.set(S.x, yout, S.z);
    },
  };
}
function mergeColored(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/**
 * The whim horse: one mesh, its legs swung in the vertex shader about their own hips and shoulders
 * (a four-beat walk), the head nodding. It walks the ring there and back: several rounds one way while
 * a kibble is wound up, a rest while it is landed and tipped, a turn, and the same back.
 */
function horseMesh(quality) {
  const parts = [];
  const put = (g, hex, leg = 0, piv = [0, 0, 0]) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count, c = lin(hex), col = new Float32Array(n * 3), lg = new Float32Array(n), pv = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col.set(c, i * 3); lg[i] = leg; pv.set(piv, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('leg', new THREE.BufferAttribute(lg, 1));
    g.setAttribute('piv', new THREE.BufferAttribute(pv, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'leg', 'piv'].includes(k)) g.deleteAttribute(k);
    parts.push(g);
  };
  const BAY = 0x4e3220, DARK = 0x1a1410, seg = quality === 'low' ? 8 : 12;
  // the body: a deep barrel, the chest and quarters rounded; a thick neck, a long head; ears, mane, tail
  put(new THREE.SphereGeometry(1, seg + 4, 10).scale(0.33, 0.39, 0.8).translate(0, 1.2, 0.02), BAY);
  put(new THREE.SphereGeometry(1, seg, 8).scale(0.33, 0.37, 0.34).translate(0, 1.24, 0.6), BAY);
  put(new THREE.SphereGeometry(1, seg, 8).scale(0.3, 0.38, 0.32).translate(0, 1.24, -0.56), BAY);
  put(new THREE.CylinderGeometry(0.16, 0.27, 0.85, seg).rotateX(-0.72).translate(0, 1.58, -0.88), BAY);
  put(new THREE.CylinderGeometry(0.09, 0.15, 0.62, seg).rotateX(-2.0).translate(0, 1.74, -1.3), BAY);
  put(new THREE.SphereGeometry(0.12, 8, 6).scale(1, 0.9, 1.15).translate(0, 1.58, -1.55), 0x2a1c12);
  put(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.9, -1.16), BAY);
  for (const s of [-1, 1]) put(new THREE.ConeGeometry(0.04, 0.15, 5).translate(s * 0.07, 2.08, -1.12), BAY);
  put(new THREE.BoxGeometry(0.07, 0.16, 0.82).rotateX(-0.72).translate(0, 1.76, -0.84), DARK);
  put(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 7).rotateX(0.22).translate(0, 0.98, 0.9), DARK);
  // the collar and hames round the neck, the traces back to the sweep's swingletree
  put(new THREE.TorusGeometry(0.26, 0.08, 6, 14).rotateX(-0.72 + Math.PI / 2).translate(0, 1.47, -0.74), 0x2a1e16);
  for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.014, 0.014, 1.9, 4).rotateX(Math.PI / 2 - 0.08).translate(s * 0.3, 1.22, 0.25), 0x2a2018);
  put(new THREE.BoxGeometry(0.7, 0.07, 0.2).translate(0, 1.34, 0.1), 0x2a1e16);
  // the legs: forearm and gaskin, cannon, fetlock and hoof; each about its own hip or shoulder
  for (const [i, x, z] of [[1, -0.17, -0.56], [2, 0.17, -0.56], [3, -0.17, 0.58], [4, 0.17, 0.58]]) {
    const piv = [x, 1.05, z];
    put(new THREE.CylinderGeometry(0.1, 0.13, 0.52, 8).translate(x, 0.82, z + (i > 2 ? 0.05 : 0)), BAY, i, piv);
    put(new THREE.CylinderGeometry(0.06, 0.07, 0.46, 7).translate(x, 0.34, z), DARK, i, piv);
    put(new THREE.CylinderGeometry(0.08, 0.085, 0.12, 8).translate(x, 0.06, z - 0.02), 0x2a2420, i, piv);
  }
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'leg', 'piv']) {
    const size = parts[0].attributes[k].itemSize, arr = new Float32Array(n * size);
    let o = 0;
    for (const g of parts) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    geo.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  for (const g of parts) g.dispose();
  geo.computeBoundingSphere();
  const uGait = { value: 0 }, uAmp = { value: 0.3 };
  const patch = (sh) => {
    sh.uniforms.uGait = uGait; sh.uniforms.uAmp = uAmp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leg; attribute vec3 piv; uniform float uGait, uAmp;\nmat3 rotXH(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        if (leg > 0.5) {
          float off = leg < 1.5 ? 0.0 : leg < 2.5 ? 0.5 : leg < 3.5 ? 0.75 : 0.25;
          float a = sin((uGait + off) * 6.2832) * uAmp;
          float knee = max(0.0, sin((uGait + off) * 6.2832 + 1.2)) * uAmp * 1.4;
          vec3 q = transformed - piv;
          if (q.y < -0.4) { vec3 kp = vec3(0.0, -0.42, 0.0); q = kp + rotXH(leg < 2.5 ? -knee : knee) * (q - kp); }
          transformed = piv + rotXH(a) * q;
        }
        if (position.z < -0.8 && leg < 0.5) transformed.y += sin(uGait * 12.566) * 0.025 * (uAmp / 0.3);`);
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => 'steam-horse';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = patch;
  depth.customProgramCacheKey = () => 'steam-horse-depth';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'steam-horse';
  // the walk: ROUNDS rounds one way (wound from 0 to 1), a rest, a turn, the same back
  const ROUNDS = 3, SPEED = 0.85, R = WHIM.r, lap = 2 * Math.PI * R, walk = (ROUNDS * lap) / SPEED, rest = 9, turn = 3, cycle = 2 * (walk + rest + turn);
  const path = { lap };
  const at = (t) => {
    let c = ((t % cycle) + cycle) % cycle, dir = 1, wound, moving = true, s, yawTurn = 0;
    const half = walk + rest + turn;
    if (c >= half) { c -= half; dir = -1; }
    if (c < walk) { s = (c / walk); wound = dir > 0 ? s : 1 - s; }
    else { moving = false; wound = dir > 0 ? 1 : 0; s = 1; if (c > walk + rest) yawTurn = (c - walk - rest) / turn; }
    // the distance round the ring: forward on the way out, back on the way home
    const dist = (dir > 0 ? s : 1 - s) * ROUNDS * lap + (dir > 0 ? 0 : 0);
    const a = dist / R, x = WHIM.x + Math.cos(a) * R, z = WHIM.z + Math.sin(a) * R;
    // walking anticlockwise on the map (increasing a) he faces along the tangent
    const tx = -Math.sin(a) * dir, tz = Math.cos(a) * dir;
    let yaw = Math.atan2(-tx, -tz);
    if (!moving && yawTurn > 0) yaw += Math.PI * smooth(0, 1, yawTurn);
    return { x, z, yaw, dir: moving ? dir : (yawTurn > 0.5 ? -dir : dir), moving, wound, dist };
  };
  return {
    mesh, path, at,
    place(st) {
      mesh.position.set(st.x, landAt(WHIM.x, WHIM.z) + 0.0, st.z);
      mesh.rotation.y = st.yaw;
      uGait.value = st.dist / 1.7;
      uAmp.value = st.moving ? 0.32 : 0.0;
    },
    dispose() { geo.dispose(); mat.dispose(); depth.dispose(); },
  };
}

/**
 * Smoke: the stack's coal smoke rolling away north-east on the wind, thinner smoke from the smithy's
 * and the cottages' chimneys, and the far mines' stacks; soft billboards drawn in one call, each puff
 * rising, spreading and thinning over its life. Fogged as the world is.
 */
function smokeMesh({ gy }, fog) {
  const em = [];
  // [x, y, z, puffs, size, life, rise, drift, dark]
  em.push([STACK.x, STACK.h + 0.4, STACK.z, 60, 2.0, 30, 1.0, 2.4, 1.0]);
  const sh = localFrame({ add() {}, tile: () => 1 }, SHOPS.x, SHOPS.z, SHOPS.ry, 0).toWorld(-SHOPS.w / 2 + 0.6, 0);
  em.push([sh[0], landAt(SHOPS.x, SHOPS.z) + SHOPS.h + 2.6 + 2.4, sh[1], 16, 0.7, 16, 0.8, 1.6, 0.6]);
  for (const c of COTTAGES.slice(0, 3)) em.push([c.x + c.w / 2 - 0.45, landAt(c.x, c.z) + c.h + 3.1 + 1.2, c.z, 10, 0.5, 14, 0.7, 1.4, 0.3]);
  em.push([COUNT.x - COUNT.w / 2 + 0.5, landAt(COUNT.x, COUNT.z) + COUNT.h + 3.4 + 1.8, COUNT.z, 8, 0.5, 12, 0.6, 1.2, 0.25]);
  for (const [x, z, s] of FAR.mines) em.push([x + 6 * s, landAt(x, z) + 39 * s, z + 2 * s, 18, 3.5 * s, 40, 1.0, 3.2, 0.7]);
  const O = [0, 40, 0];
  const n = em.reduce((s, e) => s + e[3], 0);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  const aO = new Float32Array(n * 3), aP = new Float32Array(n * 4), aM = new Float32Array(n * 2);
  const r = rng(77);
  let i = 0;
  for (const [x, y, z, puffs, size, life, rise, drift, dark] of em) for (let k = 0; k < puffs; k++, i++) {
    aO.set([x - O[0], y - O[1], z - O[2]], i * 3);
    aP.set([k / puffs + r() * 0.02, size * (0.8 + r() * 0.4), life * (0.85 + r() * 0.3), dark], i * 4);
    aM.set([rise, drift], i * 2);
  }
  geo.setAttribute('aO', new THREE.InstancedBufferAttribute(aO, 3));
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4));
  geo.setAttribute('aM', new THREE.InstancedBufferAttribute(aM, 2));
  geo.instanceCount = n;
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: time, uWind: { value: new THREE.Vector3(...WIND) }, uFogC: { value: new THREE.Color(fog?.color ?? '#b0b6b8') }, uFogD: { value: fog?.density ?? 0.0035 }, uSunC: { value: new THREE.Color('#fff0d8') } },
    vertexShader: `attribute vec3 aO; attribute vec4 aP; attribute vec2 aM;
      uniform float uTime; uniform vec3 uWind;
      varying vec2 vUv; varying float vA, vAge, vDark, vDist, vSeed;
      void main() {
        float age = fract(uTime / aP.z + aP.x), secs = age * aP.z;
        vec3 p = aO + vec3(0.0, aM.x * secs * (1.0 - 0.45 * age), 0.0) + uWind * aM.y * secs * (0.4 + age);
        p.x += sin(aP.x * 91.0 + secs * 0.5) * aP.y * 0.4 * age; p.z += cos(aP.x * 57.0 + secs * 0.4) * aP.y * 0.4 * age;
        float size = aP.y * (0.7 + age * 4.0);
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        float rot = aP.x * 40.0 + secs * 0.05;
        vec2 q = mat2(cos(rot), sin(rot), -sin(rot), cos(rot)) * position.xy;
        mv.xy += q * size;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vAge = age; vDark = aP.w; vDist = -mv.z; vSeed = aP.x;
        vA = smoothstep(0.0, 0.05, age) * pow(1.0 - age, 1.4);
      }`,
    fragmentShader: `uniform vec3 uFogC, uSunC; uniform float uFogD;
      varying vec2 vUv; varying float vA, vAge, vDark, vDist, vSeed;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c) * 2.0;
        float n = n2(vUv * 4.0 + vSeed * 17.0) * 0.6 + n2(vUv * 9.0 - vSeed * 5.0) * 0.4;
        float a = smoothstep(1.0, 0.2, d + (n - 0.5) * 0.7) * vA * 0.85;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.16, 0.155, 0.15), vec3(0.66, 0.67, 0.68), clamp(vAge * 1.8 + (1.0 - vDark), 0.0, 1.0));
        col *= 0.85 + 0.3 * (0.5 - c.y) + 0.15 * n;
        col = mix(col, col * uSunC * 1.15, 0.3);
        float f = 1.0 - exp(-pow(uFogD * vDist, 2.0));
        col = mix(col, uFogC, f);
        gl_FragColor = vec4(col, a * (1.0 - f * 0.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...O);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = 'steam-smoke';
  mesh.userData.noShadow = true;
  void gy;
  return { mesh, time, dispose() { geo.dispose(); quad.dispose(); mat.dispose(); } };
}

/**
 * Clouds: a layer of broken cumulus blowing in off the sea, grey underneath and bright where the sun
 * catches them, gaps of blue between; a dome that travels with the camera, drawn just after the sky.
 */
function cloudDome(light) {
  const time = { value: 0 };
  const sun = new THREE.Vector3(...light.sun.dir).normalize().negate();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: time, uSun: { value: sun }, uSunC: { value: new THREE.Color(light.sun.color) }, uWind: { value: new THREE.Vector2(WIND[0], WIND[2]) }, uHaze: { value: new THREE.Color(light.sky.haze) } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform float uTime; uniform vec3 uSun, uSunC, uHaze; uniform vec2 uWind; varying vec3 vDir;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.0) discard;
        vec2 p = d.xz / (d.y + 0.12) * 1.25 + uWind * uTime * 0.006;
        float n = fbm(p);
        float cov = smoothstep(0.5, 0.74, n) * smoothstep(0.0, 0.18, d.y);
        if (cov < 0.01) discard;
        // light: thinner toward the sun, so the side facing it is bright and its belly grey
        float toward = fbm(p + uSun.xz * 0.08);
        float lit = clamp(0.55 + (n - toward) * 3.2, 0.0, 1.0);
        float s = max(dot(d, uSun), 0.0);
        vec3 base = vec3(0.56, 0.59, 0.63), top = vec3(0.98, 0.97, 0.94) * uSunC;
        vec3 col = mix(base, top, lit) + uSunC * pow(s, 8.0) * 0.35 * (1.0 - cov * 0.5);
        col = mix(col, uHaze, smoothstep(0.25, 0.0, d.y) * 0.6);
        gl_FragColor = vec4(col * 1.05, cov * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(90, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  mesh.name = 'steam-clouds';
  mesh.userData.noShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -0.5;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return { mesh, time, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}
