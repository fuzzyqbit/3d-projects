// The 1800s laboratory's world: a gas-lit street in the West End of London at dusk, about 1826,
// laid out by the world's data (docs/js/worlds/lab1800.js). The laboratory is the front room of a
// learned institution with a giant order of columns; terraces of London stock brick and stucco face
// each other across a street of granite setts, their areas, railings, front steps and fanlights,
// a few shops with bow windows lit by gas; gas lamps on iron posts along both kerbs; a hackney coach
// at its stand, a carriage waiting, a cab going round; a church portico and steeple at the west end
// against the afterglow, the estate's gates shut at the east end; a lane down to a mews of stables.
// Everything is drawn in code. No street trees (they came to London's streets later in the century),
// no glass shopfront plate (small panes in glazing bars), no police (the parish watch has a box).
import * as THREE from 'three';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, atlasUV, ATLAS, farPaint,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople, pathOf, alongPath } from '../world-kit/people.js';
import { figuresFor, PALETTES } from '../world-kit/costumes.js';
import { localFrame, canopyTree } from '../world-kit/props.js';
import { indoorLight, roomInside } from '../world-kit/indoor.js';
import {
  Y, STREET, INST, DOORS, PLACE, LANE, MEWS, CHURCH, HOUSES, PASSAGES, LAMPS, STAND, CARRIAGE, TROUGH, WATCH_BOX, CAB_ROUTE, shopFront,
} from '../../worlds/lab1800.js';

const { texture, cracks, shade, mixc } = PAINT;

// ── The painted surfaces of the street.
// Granite setts in courses across the carriageway (x along the street): grey with blue and pink in
// them, their tops rounded and polished by iron tyres, dirt and wet in the joints.
registerSurface('setts', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#2c2621', h: 0.28, r: 0.96, m: 0 });
  const cols = 12, cw = 512 / cols;
  for (let c = 0; c < cols; c++) {
    let y = -r() * 80;
    while (y < 512) {
      const len = 66 + r() * 34, x = c * cw;
      const base = mixc(mixc('#6d6a6a', '#7e7670', r()), r() < 0.3 ? '#6a6e7a' : '#86786e', r() * 0.5);
      const k = 0.8 + r() * 0.35;
      P.rect(x + 2.5, y + 2.5, cw - 5, len - 5, { c: shade(base, k), h: 0.52, r: 0.62 + r() * 0.2 });
      // the rounded top: higher and smoother in the middle, worn shiny by wheels
      P.ellipse(x + cw / 2 + (r() - 0.5) * 6, y + len / 2 + (r() - 0.5) * 10, cw * (0.3 + r() * 0.12), len * (0.3 + r() * 0.12), (r() - 0.5) * 0.5, { c: shade(base, k * 1.03), ca: 0.35, h: 0.6, ha: 0.8, r: 0.5 + r() * 0.2, ra: 0.35 });
      if (r() < 0.12) P.ellipse(x + cw / 2 + (r() - 0.5) * 8, y + len / 2, cw * 0.22, len * 0.24, r(), { c: '#2a2a2e', ca: 0.12, r: 0.3, ra: 0.4 }); // wet on its top
      for (let s = 0; s < 8; s++) P.ellipse(x + 4 + r() * (cw - 8), y + 4 + r() * (len - 8), 0.6 + r() * 1.4, 0.6 + r(), 0, { c: r() < 0.5 ? '#1e1c1c' : '#b8b0a8', ca: 0.4, h: 0.55 });
      y += len;
    }
  }
  // dirt and straw in the joints, a dark wash of old wet
  for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 20 + r() * 60, { c: '#2e2418', ca: 0.18, r: 0.9, ra: 0.2 });
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 512, a = r() * Math.PI; P.line(x, y, x + Math.cos(a) * 7, y + Math.sin(a) * 7, 0.8, { c: '#8a7a4a', ca: 0.35, h: 0.5 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 1600, smudges: 18, dark: 0.16 });
}, 1.6);

// London stock brick in Flemish bond: yellow-brown, flecked black with the ash in the clay, the
// mortar struck back, the whole darkened by coal smoke.
registerSurface('stock', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#8a8070', h: 0.32, r: 0.95, m: 0 });
  const courses = 24, ch = 512 / courses, stretcher = 64, header = 30.4;
  for (let row = 0; row < courses; row++) {
    const y = row * ch;
    let x = row % 2 ? -header / 2 - 4 : 0, k = 0;
    while (x < 512) {
      const w = k % 2 ? header - 2.4 : stretcher - 2.4;
      const base = mixc(mixc('#a08a62', '#7e6a4e', r()), '#b49a6c', r() * 0.4);
      const cc = r() < 0.06 ? '#4a3a32' : r() < 0.05 ? '#9a5a3e' : r() < 0.05 ? '#c4ae84' : base;
      P.rect(x + 1.2, y + 1.2, w, ch - 2.4, { c: shade(cc, 0.84 + r() * 0.26), h: 0.56 + r() * 0.04, r: 0.86 + r() * 0.08 });
      for (let s = 0; s < 7; s++) P.ellipse(x + 1.2 + r() * w, y + 2 + r() * (ch - 4), 0.5 + r() * 0.9, 0.4 + r() * 0.6, 0, { c: '#1a1410', ca: 0.55, h: 0.53 });
      if (r() < 0.3) P.rect(x + 1.2, y + 1.2, w, ch - 2.4, { c: '#1a140e', ca: 0.12 + r() * 0.2 });
      if (r() < 0.18) P.poly([[x + 1.2, y + 1.2], [x + 1.2 + 4 + r() * 5, y + 1.2], [x + 1.2, y + 4 + r() * 4]], { c: '#8a8070', h: 0.36, r: 0.95 });
      x += w + 2.4; k++;
    }
  }
  for (let i = 0; i < 22; i++) P.blot(r() * 512, r() * 512, 30 + r() * 110, { c: '#141010', ca: 0.12 + r() * 0.08, r: 0.9, ra: 0.2 });
  texture(P, r, 0, 0, 512, 512, { specks: 2000, smudges: 20, dark: 0.16 });
}, 1.8);

// Stucco painted the colour of Bath stone, scored as ashlar: thin joints, a little sheen, soot in
// the joints and patches, the paint flaking here and there to the grey render under it.
registerSurface('stucco', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#cfc3a8', h: 0.5, r: 0.74, m: 0 });
  for (let i = 0; i < 50; i++) P.blot(r() * 512, r() * 512, 30 + r() * 110, { c: r() < 0.5 ? '#d8ccb2' : '#bfb196', ca: 0.25, h: 0.5, r: 0.7 + r() * 0.15, ra: 0.3 }, 0.5 + r() * 0.5);
  const rows = 6, rh = 512 / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rh;
    P.rect(0, y - 1.5, 512, 3, { c: '#7a705e', ca: 0.7, h: 0.38, r: 0.9 });
    P.rect(0, y + 1.5, 512, 1.2, { c: '#ffffff', ca: 0.18 });
    const off = (row % 2) * 128;
    for (let x = off; x < 512 + 128; x += 256) P.rect(x - 1.2, y, 2.4, rh, { c: '#7a705e', ca: 0.55, h: 0.4, r: 0.9 });
  }
  for (let k = 0; k < 7; k++) { // flaking paint
    const px = r() * 480, py = r() * 480;
    for (let i = 0; i < 6; i++) P.ellipse(px + r() * 26, py + r() * 18, 3 + r() * 9, 2 + r() * 6, r() * 3, { c: '#9c968c', ca: 0.7, h: 0.46, r: 0.92 });
  }
  cracks(P, r, 256, 256, 5, 70, { c: '#4a4032', a: 0.35, h: 0.44 });
  for (let i = 0; i < 16; i++) { const x = r() * 512; P.fade(x, r() * 300, 2 + r() * 7, 120 + r() * 200, { c: '#2a2620', ca: 0.08 + r() * 0.06 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 1500, smudges: 20, dark: 0.1 });
}, 2.4);

// Welsh slate: courses of grey-blue and purple slates, their lower edges throwing a thin shadow, lichen here and there.
registerSurface('slate', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#2a2a2e', h: 0.3, r: 0.8 });
  const rows = 8, rh = 512 / rows, sw = 76;
  for (let row = 0; row < rows; row++) {
    const y = row * rh;
    let x = (row % 2) * sw / 2 - sw / 2;
    while (x < 512) {
      const w = sw - 2 + (r() - 0.5) * 8, c = mixc(mixc('#4c5058', '#58525e', r()), '#3e4248', r() * 0.5);
      P.rect(x + 1, y + 1, w, rh - 2, { c: shade(c, 0.85 + r() * 0.3), h: 0.5, r: 0.55 + r() * 0.2 });
      P.fade(x + 1, y + rh - 14, w, 13, { c: '#ffffff', ca: 0.06, h: 0.62, ha: 0.8 }, 1);
      P.rect(x + 1, y + rh - 3, w, 2.5, { c: '#141418', ca: 0.7, h: 0.34 });
      if (r() < 0.12) P.blot(x + r() * w, y + r() * rh, 4 + r() * 8, { c: '#8a8a5a', ca: 0.4, h: 0.52 });
      x += w + 2;
    }
  }
  texture(P, r, 0, 0, 512, 512, { specks: 900, smudges: 14, dark: 0.12 });
}, 2.0);

// York stone flags for the pavements: buff and grey, iron-stained, worn smooth, laid in courses across the walk.
registerSurface('yorkstone', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#2e2a24', h: 0.3, r: 0.95 });
  const rows = 5, rh = 512 / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 100;
    while (x < 512) {
      const w = 110 + r() * 80, c = mixc(mixc('#8e8572', '#a49a84', r()), '#7a7468', r() * 0.6);
      const y = row * rh;
      P.rect(x + 2, y + 2, w - 4, rh - 4, { c: shade(c, 0.86 + r() * 0.22), h: 0.55 + r() * 0.03, r: 0.7 + r() * 0.15 });
      for (let i = 0; i < 3; i++) P.blot(x + r() * w, y + r() * rh, 12 + r() * 30, { c: r() < 0.5 ? '#8a6a44' : '#5e5a50', ca: 0.18, h: 0.55 });
      // the laminations of the stone, faint lines along it
      for (let i = 0; i < 4; i++) { const ly = y + 6 + r() * (rh - 12); P.line(x + 6, ly, x + w - 6, ly + (r() - 0.5) * 6, 0.7, { c: '#5a5448', ca: 0.25, h: 0.54 }); }
      if (r() < 0.15) cracks(P, r, x + w / 2, y + rh / 2, 1, 50, { c: '#2a241c', a: 0.5, h: 0.42 });
      if (r() < 0.2) P.blot(x + w / 2, y + rh / 2, 30 + r() * 30, { c: '#3a3630', ca: 0.25, r: 0.35, ra: 0.6 }); // a wet patch
      x += w;
    }
  }
  texture(P, r, 0, 0, 512, 512, { specks: 1400, smudges: 18, dark: 0.14 });
}, 3.0);

/** Colours: sRGB, as each piece should look (on a painted surface of my own, as a factor over the painting). */
const C = {
  stucco: 0xf0ead8, stuccoWarm: 0xf4e6cc, stuccoGrey: 0xdcd8ce, stock: 0xffffff, stockDark: 0xc8bca8, rubbed: [1.5, 0.82, 0.62],
  portland: 0xd8d4c8, portlandDark: 0xa8a49a, granite: 0x8a8884, slate: 0xffffff, lead: 0x6a6e72,
  ironBlack: 0x1c1e1e, ironGreen: 0x1e2a24, doorBlack: 0x141414, doorGreen: 0x1c3226, doorRed: 0x4a1a16, doorBlue: 0x26303a, doorBrown: 0x3a2618,
  white: 0xe8e4d8, paintCream: 0xd8ccb0, pot: 0xa0583a, potBuff: 0xb88a5a,
};
const DOOR_COLOURS = [C.doorBlack, C.doorGreen, C.doorRed, C.doorBlue, C.doorBrown, C.doorBlack, C.doorGreen];

// ── The painted atlases: window glass (lit rooms and dusk reflections), the shops' goods behind their
// small panes, fanlights; the fascias, bill and clock; and the grime laid over walls (multiplied).
const PANE = { cols: 8, rows: 4 };
/** An atlas cell (col, row) of the panes atlas as a UV region [u0, v0, du, dv]; rows count from the top. */
const paneCell = (c, row, m = 0.004) => [c / PANE.cols + m, 1 - (row + 1) / PANE.rows + m, 1 / PANE.cols - 2 * m, 1 / PANE.rows - 2 * m];
/** The cells: sash windows lit (4) and dark (4); tall windows lit (4) and dark (4); shops (8); fanlights, church, dormers, basement. */
const CELL = {
  sashLit: [0, 1, 2, 3].map((c) => paneCell(c, 0)), sashDark: [4, 5, 6, 7].map((c) => paneCell(c, 0)),
  tallLit: [0, 1, 2, 3].map((c) => paneCell(c, 1)), tallDark: [4, 5, 6, 7].map((c) => paneCell(c, 1)),
  shop: Object.fromEntries(['books', 'chemist', 'prints', 'grocer', 'clocks', 'pastry', 'tobacco', 'hosier'].map((k, i) => [k, paneCell(i, 2)])),
  fanLit: [0 / 8 + 0.004, 1 - 4 / 4 + 0.125 + 0.002, 1 / 8 - 0.008, 0.125 - 0.004], fanDark: [0 / 8 + 0.004, 0.002, 1 / 8 - 0.008, 0.125 - 0.004],
  church: paneCell(1, 3), dormerLit: paneCell(2, 3), dormerDark: paneCell(3, 3), basement: paneCell(4, 3), tavern: paneCell(5, 3), stable: paneCell(6, 3), coachHouse: paneCell(7, 3),
};
CELL.shop.tavern = CELL.tavern;

function paintPanes() {
  const N = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), r = chance(1812);
  const W = N / PANE.cols, H = N / PANE.rows;
  const grad = (x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
  const radial = (x, y, r0, r1, stops) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([t, c]) => q.addColorStop(t, c)); return q; };
  // a room seen through the glass: warm walls, a picture, the glow of a lamp or candles, curtains drawn back
  const room = (x, y, w, h, k) => {
    const wall = ['#c88a4a', '#b8784a', '#a8805a', '#c89a5a'][k % 4];
    g.fillStyle = grad(x, y, x, y + h, [[0, shade(wall, 0.55)], [0.45, wall], [1, shade(wall, 0.4)]]); g.fillRect(x, y, w, h);
    g.fillStyle = radial(x + w * (0.3 + r() * 0.4), y + h * 0.55, 4, w * 0.9, [[0, 'rgba(255,236,180,0.95)'], [0.35, 'rgba(255,200,120,0.5)'], [1, 'rgba(255,170,90,0)']]); g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(60,34,18,0.55)'; g.fillRect(x + w * 0.2, y + h * 0.2, w * 0.34, h * 0.16); // a picture
    g.strokeStyle = 'rgba(200,160,80,0.8)'; g.lineWidth = 2; g.strokeRect(x + w * 0.2, y + h * 0.2, w * 0.34, h * 0.16);
    if (k % 2) { g.fillStyle = 'rgba(40,24,12,0.6)'; g.fillRect(x + w * 0.55, y + h * 0.6, w * 0.3, h * 0.4); } // a chair's back, a bureau
    g.fillStyle = 'rgba(255,248,220,0.9)'; g.beginPath(); g.arc(x + w * 0.7, y + h * 0.48, 3, 0, 7); g.fill(); // a candle or a lamp
    // curtains drawn back to the sides, in folds; or a blind half down
    const cc = ['#7a2a22', '#3a4a2a', '#8a6a3a', '#5a3a4a'][k % 4];
    for (const s of [0, 1]) {
      const cx = s ? x + w - w * 0.2 : x;
      g.fillStyle = grad(cx, 0, cx + w * 0.2, 0, [[0, shade(cc, 0.5)], [0.5, cc], [1, shade(cc, 0.65)]]); g.fillRect(cx, y, w * 0.2, h);
      for (let f = 0; f < 3; f++) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(cx + (f + 0.5) * w * 0.06, y, 2, h); }
    }
    if (k === 2) { g.fillStyle = grad(x, y, x, y + h * 0.4, [[0, '#d8c8a0'], [1, '#c8b088']]); g.fillRect(x, y, w, h * 0.38); g.fillStyle = '#8a7a5a'; g.fillRect(x, y + h * 0.38, w, 3); }
  };
  // the dusk sky and the roofs opposite reflected in dark glass
  const dark = (x, y, w, h, k) => {
    g.fillStyle = grad(x, y, x, y + h, [[0, ['#6a78a8', '#7a7aa0', '#5a6890', '#8a7a98'][k]], [0.42, '#2c3250'], [0.6, '#181a26'], [1, '#101018']]); g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(8,8,12,0.85)'; g.beginPath(); g.moveTo(x, y + h * 0.44);
    for (let i = 0; i <= 8; i++) g.lineTo(x + (i / 8) * w, y + h * (0.36 + (i % 3 === 0 ? -0.06 : 0) + r() * 0.06));
    g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill();
    if (r() < 0.7) { g.fillStyle = 'rgba(255,190,110,0.55)'; g.fillRect(x + w * (0.2 + r() * 0.5), y + h * (0.5 + r() * 0.2), 5, 7); }
    g.fillStyle = grad(x, y, x + w, y + h, [[0, 'rgba(255,255,255,0)'], [0.45, 'rgba(255,255,255,0.07)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(x, y, w, h);
    // the shutters folded back in the reveal, faint
    g.fillStyle = 'rgba(40,36,30,0.5)'; g.fillRect(x, y, w * 0.08, h); g.fillRect(x + w * 0.92, y, w * 0.08, h);
  };
  // the sash: a painted frame, glazing bars, a thicker meeting rail; crown glass, each pane its own
  const sash = (x, y, w, h, upper, lower, cols, lit, barCol = '#e4ded0', bar = 3) => {
    const fr = 6, mid = y + h * (upper / (upper + lower));
    const paneRow = (y0, y1, n) => {
      for (let j = 0; j < n; j++) for (let i = 0; i < cols; i++) {
        const px = x + fr + (i * (w - 2 * fr)) / cols, py = y0 + (j * (y1 - y0)) / n, pw = (w - 2 * fr) / cols, ph = (y1 - y0) / n;
        g.fillStyle = `rgba(${lit ? '255,240,210' : '200,210,255'},${0.03 + r() * 0.06})`; g.fillRect(px, py, pw, ph);
        g.fillStyle = radial(px + pw * (0.3 + r() * 0.4), py + ph * 0.3, 1, pw * 0.6, [[0, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(px, py, pw, ph);
      }
    };
    paneRow(y + fr, mid - 3, upper); paneRow(mid + 3, y + h - fr, lower);
    g.fillStyle = barCol;
    g.fillRect(x, y, w, fr); g.fillRect(x, y + h - fr - 2, w, fr + 2); g.fillRect(x, y, fr, h); g.fillRect(x + w - fr, y, fr, h);
    g.fillRect(x, mid - 4, w, 8);
    for (let i = 1; i < cols; i++) g.fillRect(x + fr + (i * (w - 2 * fr)) / cols - bar / 2, y, bar, h);
    for (let j = 1; j < upper; j++) g.fillRect(x, y + fr + (j * (mid - y - fr)) / upper - bar / 2, w, bar);
    for (let j = 1; j < lower; j++) g.fillRect(x, mid + (j * (y + h - fr - mid)) / lower - bar / 2, w, bar);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, mid + 4, w, 2);
  };
  for (let k = 0; k < 4; k++) {
    room(k * W, 0, W, H, k); sash(k * W, 0, W, H, 2, 2, 3, true);
    dark((4 + k) * W, 0, W, H, k); sash((4 + k) * W, 0, W, H, 2, 2, 3, false);
    room(k * W, H, W, H, k + 1); sash(k * W, H, W, H, 2, 3, 3, true);
    dark((4 + k) * W, H, W, H, (k + 2) % 4); sash((4 + k) * W, H, W, H, 2, 3, 3, false);
  }
  // the shops: their goods behind small panes, lit by gas
  const goods = ['books', 'chemist', 'prints', 'grocer', 'clocks', 'pastry', 'tobacco', 'hosier'];
  goods.forEach((kind, i) => {
    const x = i * W, y = 2 * H;
    g.fillStyle = grad(x, y, x, y + H, [[0, '#6a3a18'], [0.5, '#d8a060'], [1, '#7a4a20']]); g.fillRect(x, y, W, H);
    g.fillStyle = radial(x + W / 2, y + H * 0.35, 4, W, [[0, 'rgba(255,240,190,0.9)'], [1, 'rgba(255,200,120,0)']]); g.fillRect(x, y, W, H);
    const shelves = [0.3, 0.55, 0.8];
    for (const s of shelves) { g.fillStyle = 'rgba(50,30,16,0.8)'; g.fillRect(x, y + H * s, W, 4); }
    for (const s of shelves) for (let k = 0; k < 9; k++) {
      const gx = x + 6 + k * (W - 12) / 9, gy = y + H * s, gw = (W - 12) / 9 - 2;
      const col = `hsl(${Math.floor(r() * 360)},${30 + r() * 40}%,${30 + r() * 30}%)`;
      g.fillStyle = col;
      if (kind === 'books') g.fillRect(gx, gy - 26 - r() * 10, gw, 26 + r() * 10);
      else if (kind === 'chemist') { g.beginPath(); g.ellipse(gx + gw / 2, gy - 12, gw / 2, 12, 0, 0, 7); g.fill(); g.fillStyle = '#e8e0c8'; g.fillRect(gx + 2, gy - 14, gw - 4, 5); }
      else if (kind === 'prints') { if (k % 3 === 0) { g.fillStyle = '#e8dcc0'; g.fillRect(gx, gy - 40, gw * 2.6, 34); g.strokeStyle = '#3a2a1a'; g.lineWidth = 1; for (let q = 0; q < 6; q++) { g.beginPath(); g.moveTo(gx + 4 + r() * gw * 2, gy - 36 + r() * 28); g.lineTo(gx + 4 + r() * gw * 2, gy - 36 + r() * 28); g.stroke(); } } }
      else if (kind === 'grocer') { if (k % 2) { g.fillStyle = '#f0ece0'; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw / 2, gy - 30); g.lineTo(gx + gw, gy); g.fill(); } else { g.fillRect(gx, gy - 22, gw, 22); g.fillStyle = '#c8a040'; g.fillRect(gx, gy - 16, gw, 3); } }
      else if (kind === 'clocks') { g.fillStyle = '#5a3a1a'; g.fillRect(gx, gy - 30, gw, 30); g.fillStyle = '#f0e8d0'; g.beginPath(); g.arc(gx + gw / 2, gy - 20, gw / 2 - 1, 0, 7); g.fill(); }
      else if (kind === 'pastry') { g.beginPath(); g.arc(gx + gw / 2, gy, gw / 2 + 2, Math.PI, 0); g.fill(); g.fillStyle = '#f8f0e0'; g.fillRect(gx - 1, gy - 2, gw + 2, 2); }
      else if (kind === 'tobacco') { g.fillStyle = '#4a2a18'; g.fillRect(gx, gy - 24, gw, 24); g.fillStyle = '#c8a050'; g.fillRect(gx + 1, gy - 18, gw - 2, 6); }
      else { g.fillRect(gx, gy - 36, gw * 0.7, 36); }
    }
    if (kind === 'chemist') {
      // the chemist's carboys of coloured water, lit from behind, filling the top of the window
      for (const [k, col] of [[0.25, '255,60,40'], [0.75, '40,200,90']]) {
        const cx = x + W * k, cy = y + H * 0.17;
        g.fillStyle = radial(cx, cy, 2, 22, [[0, `rgba(${col},1)`], [0.7, `rgba(${col},0.85)`], [1, `rgba(${col},0)`]]); g.beginPath(); g.arc(cx, cy, 20, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(cx - 6, cy - 7, 4, 0, 7); g.fill();
      }
    }
    sash(x, y, W, H, 3, 5, 6, true, '#2c2a26', 4); // a shop's bow: many small panes in painted glazing bars (plate glass was still dear)
  });
  // fanlights: a half-round of radiating bars (lit, and dark), in the first cell of the last row
  for (const [lit, y0] of [[true, 3 * H], [false, 3 * H + H / 2]]) {
    const cx = W / 2, cy = y0 + H / 2 - 4, R = W / 2 - 3;
    g.save(); g.beginPath(); g.moveTo(cx - R, cy); g.arc(cx, cy, R, Math.PI, 0); g.closePath(); g.clip();
    if (lit) { g.fillStyle = radial(cx, cy, 2, R, [[0, '#fff0c0'], [0.6, '#f0b060'], [1, '#a86020']]); } else g.fillStyle = grad(0, cy - R, 0, cy, [[0, '#5a6890'], [1, '#1a1c28']]);
    g.fillRect(cx - R, cy - R, 2 * R, R);
    g.restore();
    g.strokeStyle = '#e4ded0'; g.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
    g.beginPath(); g.arc(cx, cy, R * 0.32, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(cx, cy, R, Math.PI, 0); g.lineWidth = 5; g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.stroke();
  }
  // the church window: leaded quarries, lit from within
  {
    const x = W, y = 3 * H;
    g.fillStyle = grad(x, y, x, y + H, [[0, '#f0c070'], [0.5, '#e8a850'], [1, '#a86a30']]); g.fillRect(x, y, W, H);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,220' : '160,90,40'},0.15)`; g.fillRect(x + r() * W, y + r() * H, 10, 14); }
    g.strokeStyle = 'rgba(40,30,20,0.8)'; g.lineWidth = 1.2;
    for (let k = -20; k < 30; k++) { g.beginPath(); g.moveTo(x + k * 12, y); g.lineTo(x + k * 12 + H * 0.5, y + H); g.stroke(); g.beginPath(); g.moveTo(x + k * 12, y); g.lineTo(x + k * 12 - H * 0.5, y + H); g.stroke(); }
    g.fillStyle = '#2a2420'; g.fillRect(x, y, 5, H); g.fillRect(x + W - 5, y, 5, H); g.fillRect(x + W / 2 - 2, y, 4, H); g.fillRect(x, y + H * 0.55, W, 4);
  }
  // dormers (four panes), lit and dark; a basement window, dim and steamy, a kitchen fire behind
  room(2 * W, 3 * H, W, H, 3); sash(2 * W, 3 * H, W, H, 1, 1, 2, true);
  dark(3 * W, 3 * H, W, H, 1); sash(3 * W, 3 * H, W, H, 1, 1, 2, false);
  {
    const x = 4 * W, y = 3 * H;
    g.fillStyle = grad(x, y, x, y + H, [[0, '#3a2414'], [0.7, '#8a4a1e'], [1, '#c86a24']]); g.fillRect(x, y, W, H);
    g.fillStyle = 'rgba(220,200,170,0.18)'; g.fillRect(x, y, W, H);
    sash(x, y, W, H, 1, 2, 3, true);
  }
  // the tavern's window: crowded, warm, red curtains half up; a stable's dark doorway; a coach house lit inside
  {
    const x = 5 * W, y = 3 * H;
    room(x, y, W, H, 0);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(30,18,10,0.7)'; g.beginPath(); g.ellipse(x + 20 + k * 28, y + H * 0.62, 10, 16, 0, 0, 7); g.fill(); g.beginPath(); g.arc(x + 20 + k * 28, y + H * 0.5, 8, 0, 7); g.fill(); }
    g.fillStyle = '#8a1e18'; g.fillRect(x, y + H * 0.66, W, H * 0.34);
    sash(x, y, W, H, 2, 3, 3, true);
    const sx = 6 * W;
    g.fillStyle = grad(sx, y, sx, y + H, [[0, '#0a0806'], [1, '#2a1e14']]); g.fillRect(sx, y, W, H);
    g.fillStyle = 'rgba(200,170,90,0.18)'; for (let i = 0; i < 30; i++) g.fillRect(sx + r() * W, y + H * (0.7 + r() * 0.3), 6, 1.5); // straw
    const cx = 7 * W;
    g.fillStyle = grad(cx, y, cx, y + H, [[0, '#3a2414'], [0.5, '#a86a30'], [1, '#4a2a14']]); g.fillRect(cx, y, W, H);
    g.fillStyle = 'rgba(20,12,8,0.85)'; g.fillRect(cx + 20, y + H * 0.45, W - 40, H * 0.35); g.beginPath(); g.arc(cx + 30, y + H * 0.82, 14, 0, 7); g.arc(cx + W - 30, y + H * 0.82, 14, 0, 7); g.fill(); // a carriage inside
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** The signs atlas: fascias (two columns of ten), the institution's frieze, the lecture bill, the clock face, the street's name, the tavern's board. */
const SIGN = {
  fascia: (i) => [(i % 2) * 0.5 + 0.002, 1 - (Math.floor(i / 2) + 1) * (64 / 1024) + 0.002, 0.5 - 0.004, 64 / 1024 - 0.004],
  frieze: [0, 1 - 720 / 1024, 1, 80 / 1024],
  bill: [0, 1 - 912 / 1024, 160 / 1024, 192 / 1024],
  clock: [160 / 1024, 1 - 912 / 1024, 192 / 1024, 192 / 1024],
  plate: [352 / 1024, 1 - 784 / 1024, 320 / 1024, 64 / 1024],
  board: [672 / 1024, 1 - 912 / 1024, 192 / 1024, 192 / 1024],
};
const FASCIA = { books: ['R. ASHBY', 'BOOKSELLER & STATIONER'], chemist: ['W. HARTLEY', 'CHEMIST & DRUGGIST'], prints: ['MARSH', 'PRINT WAREHOUSE'], grocer: ['J. COLLINS', 'TEA DEALER & GROCER'], clocks: ['G. PRIOR', 'WATCH & CLOCK MAKER'], pastry: ['M. BELL', 'PASTRY COOK & CONFECTIONER'], tavern: ['THE', 'COACH & HORSES'], hosier: ['R. TATE', 'HOSIER & GLOVER'], tobacco: ['J. HUNT', 'TOBACCONIST & SNUFF MAKER'] };
const FASCIA_ORDER = Object.keys(FASCIA);

function paintSigns() {
  const N = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), r = chance(1826);
  g.fillStyle = '#20201c'; g.fillRect(0, 0, N, N);
  const serif = (px, weight = '') => `${weight} ${px}px "Times New Roman", Georgia, serif`;
  // the fascias: gilt shaded letters on a dark board, a thin gilt bead round it
  FASCIA_ORDER.forEach((k, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 64, ground = ['#16261c', '#1a1a1a', '#2a1414', '#14182a'][i % 4];
    g.fillStyle = ground; g.fillRect(x, y, 512, 64);
    g.strokeStyle = '#a88a40'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, 504, 56);
    for (let s = 0; s < 30; s++) { g.fillStyle = `rgba(255,255,255,${r() * 0.03})`; g.fillRect(x + r() * 512, y, 2, 64); }
    const [name, trade] = FASCIA[k];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = `${name}  ${trade}`;
    let size = 30; g.font = serif(size, 'bold');
    while (g.measureText(text).width > 470 && size > 14) { size -= 1; g.font = serif(size, 'bold'); }
    g.fillStyle = '#3a2a10'; g.fillText(text, x + 258, y + 35);
    g.fillStyle = '#e0c060'; g.fillText(text, x + 256, y + 33);
  });
  // the frieze: the institution's name cut in the stone, the letters dark in shadow
  {
    const y = 640;
    g.fillStyle = '#cfcabb'; g.fillRect(0, y, N, 80);
    for (let s = 0; s < 200; s++) { g.fillStyle = `rgba(60,56,48,${r() * 0.1})`; g.fillRect(r() * N, y + r() * 80, 3, 3); }
    g.font = serif(46); g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = 'THE INSTITUTION  ·  MDCCXCIX';
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText(t, 513, y + 42);
    g.fillStyle = '#3a3630'; g.fillText(t, 512, y + 41);
  }
  // the bill for tonight's discourse, pasted in a frame by the door
  {
    const y = 720;
    g.fillStyle = '#ece2c8'; g.fillRect(0, y, 160, 192);
    g.fillStyle = '#1a1612'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const lines = [['FRIDAY EVENING', 15, 'bold'], ['A DISCOURSE', 13, ''], ['ON', 10, ''], ['ELECTRO-', 17, 'bold'], ['MAGNETIC', 17, 'bold'], ['ROTATIONS', 17, 'bold'], ['', 8, ''], ['at Nine o’Clock', 12, 'italic'], ['Members and their', 10, ''], ['Friends admitted', 10, '']];
    let yy = y + 22;
    for (const [s, px, w] of lines) { g.font = serif(px, w); g.fillText(s, 80, yy); yy += px + 6; }
    g.strokeStyle = '#1a1612'; g.lineWidth = 1; g.strokeRect(6, y + 6, 148, 180);
  }
  // the church clock's face: gilt numerals on black, the hands at twenty to nine
  {
    const cx = 256, cy = 816, R = 90;
    g.fillStyle = '#141414'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.strokeStyle = '#c8a850'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R - 4, 0, 7); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R - 26, 0, 7); g.stroke();
    g.fillStyle = '#d8b850'; g.font = serif(15, 'bold'); g.textAlign = 'center'; g.textBaseline = 'middle';
    const RN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    RN.forEach((s, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.save(); g.translate(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15)); g.rotate(a + Math.PI / 2); g.fillText(s, 0, 0); g.restore(); });
    const hand = (a, len, w) => { g.lineWidth = w; g.strokeStyle = '#d8b850'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); g.stroke(); };
    hand(((8 + 40 / 60) / 12) * Math.PI * 2 - Math.PI / 2, R * 0.5, 5); hand((40 / 60) * Math.PI * 2 - Math.PI / 2, R * 0.75, 3);
  }
  // the street's name on a stone tablet
  {
    const x = 352, y = 720;
    g.fillStyle = '#d8d2c0'; g.fillRect(x, y, 320, 64); g.strokeStyle = '#2a2620'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, 312, 56);
    g.fillStyle = '#1a1814'; g.font = serif(30); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CLARENDON STREET', x + 160, y + 30);
    g.font = serif(12); g.fillText('1802', x + 160, y + 52);
  }
  // the tavern's board: a coach and horses, painted
  {
    const x = 672, y = 720;
    g.fillStyle = '#2a1a10'; g.fillRect(x, y, 192, 192); g.fillStyle = '#4a6a7a'; g.fillRect(x + 10, y + 10, 172, 120); g.fillStyle = '#3a4a2a'; g.fillRect(x + 10, y + 100, 172, 30);
    g.fillStyle = '#2a1408'; g.fillRect(x + 90, y + 70, 70, 34); g.beginPath(); g.arc(x + 100, y + 108, 12, 0, 7); g.arc(x + 150, y + 108, 14, 0, 7); g.fill();
    for (const hx of [x + 30, x + 58]) { g.fillStyle = '#5a3a20'; g.fillRect(hx, y + 82, 26, 14); g.fillRect(hx + 22, y + 70, 7, 16); g.fillRect(hx + 2, y + 96, 3, 12); g.fillRect(hx + 20, y + 96, 3, 12); }
    g.fillStyle = '#d8b850'; g.font = serif(16, 'bold'); g.textAlign = 'center'; g.fillText('COACH & HORSES', x + 96, y + 160);
    g.strokeStyle = '#c8a850'; g.lineWidth = 3; g.strokeRect(x + 4, y + 4, 184, 184);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** The grime atlas, multiplied over the walls: streaks under sills, soot under cornices, splash at the foot, green damp, rust. 4 x 4 cells of 128. */
const GRIME = { sill: 0, cornice: 1, foot: 2, damp: 3, rust: 4, patch: 5 };
const grimeCell = (i) => [((i % 4) * 128 + 2) / 512, 1 - (Math.floor(i / 4) * 128 + 126) / 512, 124 / 512, 124 / 512];
function paintGrime() {
  const N = 512, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), r = chance(77);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, N, N);
  const cell = (i) => [(i % 4) * 128, Math.floor(i / 4) * 128];
  const fadeDown = (x, y, w, h, c, a) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, y, w, h); };
  // under a sill: dark streaks running down from its ends and middle
  { const [x, y] = cell(GRIME.sill); for (let i = 0; i < 14; i++) { const sx = x + 4 + r() * 120; fadeDown(sx, y, 2 + r() * 6, 40 + r() * 86, '40,34,28', 0.35 + r() * 0.3); } fadeDown(x, y, 128, 20, '40,34,28', 0.4); }
  // under a cornice: a band of soot, drips below it
  { const [x, y] = cell(GRIME.cornice); fadeDown(x, y, 128, 50, '30,26,22', 0.65); for (let i = 0; i < 24; i++) fadeDown(x + r() * 124, y + 20, 2 + r() * 5, 40 + r() * 68, '30,26,22', 0.3 + r() * 0.3); }
  // the foot of a wall: splash and dirt rising from the pavement
  { const [x, y] = cell(GRIME.foot); const q = g.createLinearGradient(0, y + 128, 0, y); q.addColorStop(0, 'rgba(40,32,24,0.7)'); q.addColorStop(0.5, 'rgba(40,32,24,0.2)'); q.addColorStop(1, 'rgba(40,32,24,0)'); g.fillStyle = q; g.fillRect(x, y, 128, 128); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(40,32,24,${r() * 0.3})`; g.fillRect(x + r() * 128, y + 70 + r() * 58, 2, 2 + r() * 4); } }
  // green damp and moss low on a wall or in an area
  { const [x, y] = cell(GRIME.damp); const q = g.createLinearGradient(0, y + 128, 0, y); q.addColorStop(0, 'rgba(50,70,30,0.75)'); q.addColorStop(0.6, 'rgba(70,80,40,0.25)'); q.addColorStop(1, 'rgba(70,80,40,0)'); g.fillStyle = q; g.fillRect(x, y, 128, 128); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,70,20,${0.2 + r() * 0.4})`; g.beginPath(); g.arc(x + r() * 128, y + 80 + r() * 48, 2 + r() * 5, 0, 7); g.fill(); } }
  // rust running down from iron
  { const [x, y] = cell(GRIME.rust); for (let i = 0; i < 10; i++) fadeDown(x + 10 + r() * 108, y, 3 + r() * 5, 60 + r() * 60, '120,60,30', 0.3 + r() * 0.3); }
  // a general patch of soot
  { const [x, y] = cell(GRIME.patch); const q = g.createRadialGradient(x + 64, y + 64, 4, x + 64, y + 64, 62); q.addColorStop(0, 'rgba(30,28,26,0.45)'); q.addColorStop(1, 'rgba(30,28,26,0)'); g.fillStyle = q; g.fillRect(x, y, 128, 128); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── Materials beyond the painted surfaces: glass (unlit: lit rooms glow, dark panes hold the dusk),
// signs, grime (multiplied), plain painted things (horses, coachwork, chimney pots), wet setts.
function ownMaterials(mats) {
  const tex = HAS_DOM ? { panes: paintPanes(), signs: paintSigns(), grime: paintGrime() } : {};
  mats.panes = new THREE.MeshBasicMaterial({ map: tex.panes ?? null, vertexColors: true, fog: true });
  mats.panes.customProgramCacheKey = () => 'lab1800-panes';
  mats.signs = new THREE.MeshStandardMaterial({ map: tex.signs ?? null, vertexColors: true, roughness: 0.55, metalness: 0.05 });
  mats.grime = new THREE.MeshBasicMaterial({ map: tex.grime ?? null, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  mats.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  mats.wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const k of ['panes', 'signs', 'grime', 'plain', 'wet']) mats[k].userData.tile = 1;
  for (const t of Object.values(tex)) (mats.panes.userData.own ??= []).push(t);
  return mats;
}

// ── Geometry helpers.
/** Metre UVs over a tile for a geometry whose own UVs are in metres. */
function metreUV(g, tile) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}
/**
 * A wall face W wide (centred on x = 0) from y0 to y1, `depth` thick (its face at z = 0, its back at
 * -depth), with openings [{x, y, w, h, arch?}] cut through it: their reveals are the extrusion's
 * sides, so every window and door is properly set back in the wall.
 */
function facadeGeo(W, y0, y1, holes, depth, tile, x0 = -W / 2) {
  const s = new THREE.Shape();
  s.moveTo(x0, y0); s.lineTo(x0 + W, y0); s.lineTo(x0 + W, y1); s.lineTo(x0, y1); s.lineTo(x0, y0);
  for (const o of holes) {
    const p = new THREE.Path(), a = o.x - o.w / 2, b = o.x + o.w / 2;
    if (o.arch) {
      const rr = o.w / 2, spring = o.y + o.h - rr;
      p.moveTo(a, o.y); p.lineTo(a, spring); p.absarc(o.x, spring, rr, Math.PI, 0, true); p.lineTo(b, o.y); p.lineTo(a, o.y);
    } else { p.moveTo(a, o.y); p.lineTo(a, o.y + o.h); p.lineTo(b, o.y + o.h); p.lineTo(b, o.y); p.lineTo(a, o.y); }
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -depth);
  return metreUV(g, tile);
}
/** A moulding: a profile [[z, y], ...] (z out from the wall, y up; a closed outline) run `len` along x, centred. */
function mouldGeo(profile, len, tile = 1) {
  const s = new THREE.Shape();
  profile.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 4 });
  // the shape lies in x (=z out) and y; it runs along +z: turn it so it runs along x and stands out along +z
  g.rotateY(-Math.PI / 2);
  g.translate(len / 2, 0, 0);
  return metreUV(g, tile);
}
/** A cornice profile (projecting `p`, `h` tall), its moulded members from the wall out. */
const CORNICE = (p, h) => [[0, 0], [p * 0.18, 0], [p * 0.22, h * 0.12], [p * 0.4, h * 0.22], [p * 0.42, h * 0.36], [p * 0.78, h * 0.42], [p * 0.8, h * 0.62], [p * 0.92, h * 0.7], [p, h * 0.86], [p, h], [0, h]];
const BAND = (p, h) => [[0, 0], [p * 0.6, 0], [p, h * 0.3], [p, h * 0.7], [p * 0.6, h], [0, h]];
/** A flat quad w x h facing +z, its bottom centre at the origin, mapped to an atlas region. */
function quad(w, h, reg) {
  const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  return reg ? atlasUV(g, reg) : g;
}
/** A fanlight: a half disc of radius R facing +z, its centre at the origin, mapped to the fanlight half-cell. */
function fanGeo(R, reg) {
  const g = new THREE.CircleGeometry(R, 16, 0, Math.PI), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = 0.5 + (p.getX(i) / R) * (61 / 128), v = (4 + (p.getY(i) / R) * 61) / 128;
    uv.setXY(i, reg[0] + u * reg[2], reg[1] + v * reg[3]);
  }
  return g;
}
/** An upright fluted shaft: radius r at the foot tapering to rt, h tall, n flutes; its foot at the origin. */
function flutedShaft(r, rt, h, n = 20, half = false) {
  const seg = n * 4, g = new THREE.CylinderGeometry(rt, r, h, seg, 8, true, half ? -Math.PI / 2 : 0, half ? Math.PI : Math.PI * 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), rad = Math.hypot(x, z);
    const t = (y + h / 2) / h, ent = 1 + 0.035 * Math.sin(Math.PI * Math.min(1, t * 1.3)); // entasis
    const fl = 1 - 0.045 * Math.pow(Math.max(0, Math.cos(a * n)), 2);
    const k = ent * fl;
    p.setX(i, x * k); p.setZ(i, z * k);
    void rad;
  }
  g.translate(0, h / 2, 0);
  g.computeVertexNormals();
  return g;
}
/** A Corinthian capital, simplified: the bell, two rows of acanthus leaves curling out, volutes at the corners, the abacus. Foot at the origin. */
function capitalGeo(r, low) {
  const parts = [];
  const bell = latheGeo([[r * 0.98, 0], [r * 1.02, 0.08], [r * 1.0, 0.5], [r * 1.12, r * 1.6], [r * 1.25, r * 1.95]], low ? 12 : 20, 1);
  parts.push(bell);
  const leaf = (rad, y, hgt, a, tilt) => {
    const g = new THREE.PlaneGeometry(r * 0.55, hgt, 1, 3).translate(0, hgt / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / hgt; p.setZ(i, t * t * r * 0.45); p.setX(i, p.getX(i) * (1 - 0.35 * t)); }
    g.rotateX(-tilt); g.translate(0, y, rad); g.rotateY(a);
    g.computeVertexNormals();
    return g;
  };
  const n = low ? 6 : 8;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; parts.push(leaf(r * 1.0, 0.05, r * 0.95, a, 0.15)); parts.push(leaf(r * 1.08, r * 0.6, r * 0.95, a + Math.PI / n, 0.2)); }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, vx = Math.cos(a) * r * 1.32, vz = Math.sin(a) * r * 1.32;
    const v = new THREE.TorusGeometry(r * 0.16, r * 0.07, 5, 10).rotateY(-a + Math.PI / 2).translate(vx, r * 1.68, vz);
    parts.push(v);
  }
  const ab = boxGeo(r * 2.9, r * 0.26, r * 2.9, 1);
  ab.translate(0, r * 1.95 + r * 0.13, 0);
  parts.push(ab);
  return mergeAllGeo(parts);
}
/** Merge geometries (position, normal, uv), any mix of indexed and not. */
function mergeAllGeo(list) {
  let n = 0;
  const flat = list.map((g) => { const f = g.index ? g.toNonIndexed() : g; if (!f.attributes.normal) f.computeVertexNormals(); if (!f.attributes.uv) f.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2)); n += f.attributes.position.count; return f; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of flat) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); }
  for (const g of list) g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
/** A chimney pot: a tapering clay pot with a rim; kinds vary (plain, with a roll, a tall cannon). Foot at the origin. */
function potGeo(kind) {
  const P = [
    [[0.13, 0], [0.15, 0.04], [0.13, 0.08], [0.11, 0.5], [0.12, 0.54], [0.1, 0.58], [0.0, 0.58]],
    [[0.15, 0], [0.13, 0.1], [0.12, 0.7], [0.15, 0.74], [0.15, 0.8], [0.11, 0.82], [0.0, 0.82]],
    [[0.12, 0], [0.12, 0.05], [0.1, 0.35], [0.13, 0.4], [0.09, 0.45], [0.0, 0.45]],
  ][kind % 3];
  return latheGeo(P, 8, 1);
}
/** A geometry seen from both sides: its triangles again, turned the other way (for thin sheets such as a canopy). */
function doubleSided(g) {
  const f = g.index ? g.toNonIndexed() : g;
  if (!f.attributes.normal) f.computeVertexNormals();
  const n = f.attributes.position.count, out = new THREE.BufferGeometry();
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = f.attributes[k]; if (!a) continue;
    const arr = new Float32Array(n * 2 * size);
    arr.set(a.array, 0);
    for (let t = 0; t < n; t += 3) for (let j = 0; j < 3; j++) { const src = (t + (2 - j)) * size, dst = (n + t + j) * size; for (let c = 0; c < size; c++) arr[dst + c] = a.array[src + c] * (k === 'normal' ? -1 : 1); }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  if (f !== g) g.dispose();
  f.dispose();
  return out;
}
/** A railing bar with its spearhead, 1 m tall (scaled per run): foot at the origin. */
function barGeo() {
  const a = new THREE.CylinderGeometry(0.012, 0.012, 0.96, 4, 1, true); a.rotateY(Math.PI / 4); a.translate(0, 0.48, 0);
  const b = new THREE.ConeGeometry(0.026, 0.1, 4, 1, true); b.rotateY(Math.PI / 4); b.translate(0, 1.0, 0);
  return mergeAllGeo([a, b]);
}

// ── A terrace house, its own: built in its own frame (x along the front, +z out to the street, y = 0
// its ground floor, the pavement 0.6 below, the area's floor 3 below).
const FLOOR = [0, 3.6, 7.6, 10.6, 13.6];
const AREA = { face: 0, wall: [2.5, 3.5], rail: 2.65 };
/** Each floor's windows: sill height above the floor, height, width, the atlas row (tall for the first floor). */
const WIN = [
  { y: 0.75, h: 2.2, w: 1.1, tall: false },
  { y: 0.15, h: 2.75, w: 1.16, tall: true },
  { y: 0.25, h: 1.95, w: 1.1, tall: false },
  { y: 0.25, h: 1.4, w: 1.04, tall: false },
  { y: 0.25, h: 1.25, w: 0.98, tall: false },
];

function house(wb, h, L, low) {
  const r = chance(h.seed), n = h.side === 'n', W = h.x1 - h.x0, xc = (h.x0 + h.x1) / 2;
  const f = localFrame(wb, xc, h.face, n ? 0 : Math.PI, 0);
  const top = h.eaves, corniceY = top - 1.0, stuccoAll = h.kind !== 'brick';
  const tone = h.kind === 'brick' ? C.stucco : [C.stucco, C.stuccoWarm, C.stuccoGrey, 0xe8dcc0][Math.floor(r() * 4)];
  const brickTone = mixc2(0xffffff, 0xd8ccb8, r());
  const nb = h.bays, bx = nb === 2 ? [-W / 4, W / 4] : [-W / 3, 0, W / 3];
  const doorBay = h.door === 'l' ? 0 : h.door === 'r' ? nb - 1 : 1;
  const floors = h.storeys + 1;
  const SH = 0.3; // the front's thickness: the depth of every reveal
  const shop = h.shop;
  const world = (lx, ly, lz) => { const [x, z] = f.toWorld(lx, lz); return { x, y: ly, z }; };
  const doorColour = DOOR_COLOURS[Math.floor(r() * DOOR_COLOURS.length)];

  // the body behind the front: London stock on its flanks and back
  f.box('stock', W, top + 3.15, h.depth - SH, 0, -3.2, -SH - (h.depth - SH) / 2, { color: mixc2(brickTone, 0xb8ac98, 0.3), segs: [1, 1, 1] });
  // the openings of each floor
  const holesLower = [], holesUpper = [], wins = [];
  for (let i = 0; i < nb; i++) {
    for (let fl = 0; fl < floors; fl++) {
      if (fl === 0 && (i === doorBay || shop)) continue;
      const w = WIN[fl], y = FLOOR[fl] + w.y, hh = Math.min(w.h, corniceY - 0.35 - y);
      if (hh < 0.8) continue;
      const o = { x: bx[i], y, w: w.w, h: hh, fl, tall: w.tall };
      (fl === 0 || stuccoAll ? holesLower : holesUpper).push(o);
      wins.push(o);
    }
    if (!shop && i !== doorBay) { const o = { x: bx[i], y: -2.35, w: 1.1, h: 1.4, fl: -1 }; holesLower.push(o); wins.push(o); }
  }
  const door = shop ? null : { x: bx[doorBay], y: 0, w: 1.1, h: 3.0, arch: true };
  if (door) holesLower.push(door);
  // the front: stucco below (or all over), stock brick above, each a wall with its openings through it
  const lowerTop = stuccoAll ? corniceY : FLOOR[1];
  const paintFoot = (x, y) => (y < -0.4 ? 0.82 : 1);
  f.add('stucco', facadeGeo(W, -3.0, lowerTop, holesLower, SH, 2.4), 0, 0, 0, { color: tone, paint: paintFoot });
  if (!stuccoAll) f.add('stock', facadeGeo(W, FLOOR[1], top - 0.12, holesUpper, SH, 1.8), 0, 0, 0, { color: brickTone });
  // the glass at the back of each reveal; sills; flat arches of rubbed brick or stucco keystones; architraves on the first floor
  for (const o of wins) {
    const litP = o.fl === -1 ? 0.75 : o.fl === 0 ? 0.5 : o.fl === 1 ? 0.6 : 0.35, lit = r() < litP;
    const cells = o.fl === -1 ? [CELL.basement] : o.tall ? (lit ? CELL.tallLit : CELL.tallDark) : lit ? CELL.sashLit : CELL.sashDark;
    const reg = cells[Math.floor(r() * cells.length)];
    f.add('panes', quad(o.w, o.h, reg), o.x, o.y, -0.12, { color: lit ? lin(0xffffff, o.fl === -1 ? 0.9 : 1.25 + r() * 0.4) : lin(0xffffff, 0.75 + r() * 0.3) });
    if (lit && o.fl >= 0) L.spill.push({ ...world(o.x, o.y + o.h * 0.4, 0.4), w: o.w });
    if (o.fl === -1) continue;
    f.box('stone', o.w + 0.18, 0.09, 0.2, o.x, o.y - 0.09, 0.03, { color: C.portland, lod: 'mid' });
    if (!stuccoAll && o.fl >= 1) f.box('stock', o.w + 0.26, 0.3, 0.03, o.x, o.y + o.h, 0.0, { color: C.rubbed, lod: 'mid' });
    if (stuccoAll && o.fl >= 1) {
      // an architrave round the opening, a frieze and cornice over it; a pediment on the grand houses' first floor
      for (const s of [-1, 1]) f.box('stucco', 0.14, o.h + 0.14, 0.06, o.x + s * (o.w / 2 + 0.07), o.y, 0.03, { color: tone, lod: 'mid' });
      f.box('stucco', o.w + 0.42, 0.14, 0.06, o.x, o.y + o.h, 0.03, { color: tone, lod: 'mid' });
      if (o.fl === 1) {
        f.add('stucco', mouldGeo(CORNICE(0.16, 0.2), o.w + 0.6, 2.4), o.x, o.y + o.h + 0.14, 0, { color: tone, lod: 'mid' });
        if (h.kind === 'grand') {
          const tri = new THREE.Shape(); tri.moveTo(-(o.w / 2 + 0.3), 0); tri.lineTo(o.w / 2 + 0.3, 0); tri.lineTo(0, 0.42); tri.closePath();
          f.add('stucco', metreUV(new THREE.ExtrudeGeometry(tri, { depth: 0.16, bevelEnabled: false }), 2.4), o.x, o.y + o.h + 0.34, 0.0, { color: tone, lod: 'mid' });
        }
      }
    }
    if (o.fl === 0 && !stuccoAll) f.box('stucco', 0.3, 0.42, 0.05, o.x, o.y + o.h - 0.06, 0.02, { color: tone, lod: 'mid' }); // the keystone over a ground-floor window
    // grime: streaks running down from the sill
    L.grime.push({ f, x: o.x, y: o.y - 0.09 - 0.85, z: 0.012, w: o.w + 0.25, h: 0.85, cell: GRIME.sill });
  }
  // the bands: a stone course at the first floor; for the brick houses a cornice band under the parapet, for the stucco a full cornice and a parapet
  f.add('stucco', mouldGeo(BAND(0.09, 0.22), W, 2.4), 0, FLOOR[1] - 0.18, 0, { color: tone, lod: 'mid' });
  f.box('stone', W, 0.1, 0.12, 0, FLOOR[1] + 0.06, 0.06, { color: C.portland, lod: 'mid' }); // the first floor's sill course
  if (stuccoAll) {
    f.add('stucco', mouldGeo(CORNICE(0.55, 0.6), W, 2.4), 0, corniceY - 0.6, 0, { color: tone });
    f.box('stucco', W, top - corniceY - 0.12, 0.32, 0, corniceY, -0.16, { color: tone });
    if (h.kind === 'grand') for (let x = -W / 2 + 0.3; x < W / 2 - 0.2; x += 0.3) L.balusters.push({ ...world(x, corniceY + 0.05, 0.04), s: 0.7, color: tone });
  } else f.add('stucco', mouldGeo(BAND(0.12, 0.3), W, 2.4), 0, corniceY - 0.3, 0, { color: C.paintCream });
  f.box('stone', W + 0.02, 0.12, 0.44, 0, top - 0.12, -0.14, { color: C.portlandDark });
  L.grime.push({ f, x: 0, y: corniceY - 1.4, z: 0.012, w: W, h: 1.4, cell: GRIME.cornice });

  // the roof: a mansard of slate behind the parapet, dormers in it, a stack on the party wall with its pots
  {
    const rise = 2.2 + r() * 0.5, run = 0.75, L0 = Math.hypot(rise, run), tilt = Math.atan2(run, rise);
    f.add('slate', boxGeo(W, L0, 0.08, 2.0), 0, top - 0.35 + rise / 2, -0.5 - run / 2, { rx: -tilt, color: mixc2(0xffffff, 0xd0ccd4, r()) });
    f.box('stone', W, 0.08, h.depth - 2.6, 0, top - 0.35 + rise, -0.5 - run - (h.depth - 2.6) / 2, { color: C.lead });
    f.add('slate', boxGeo(W, L0, 0.08, 2.0), 0, top - 0.35 + rise / 2, -h.depth + 0.5 + run / 2, { rx: tilt, color: mixc2(0xffffff, 0xd0ccd4, r()) });
    const dormers = W > 6.4 ? 2 : 1;
    for (let k = 0; k < dormers; k++) {
      const dx = dormers === 1 ? bx[doorBay === 0 ? nb - 1 : 0] * 0.5 : (k ? 1 : -1) * W * 0.22, dz = -0.45, dy = top - 0.3;
      f.box('stucco', 1.1, 1.45, 1.1, dx, dy, dz - 0.55, { color: mixc2(tone, 0xc8c0b0, 0.4), lod: 'mid' });
      const roofG = new THREE.CylinderGeometry(0.72, 0.72, 1.25, 10, 1, false, -Math.PI / 2, Math.PI);
      roofG.rotateX(Math.PI / 2); roofG.scale(1, 0.42, 1);
      f.add('stone', roofG, dx, dy + 1.45, dz - 0.5, { color: C.lead, lod: 'mid' });
      const dl = r() < 0.3;
      f.add('panes', quad(0.72, 0.95, dl ? CELL.dormerLit : CELL.dormerDark), dx, dy + 0.3, dz + 0.01, { color: lin(0xffffff, dl ? 1.3 : 0.85), lod: 'mid' });
    }
    const sx = -W / 2, sd = 2.4, sh = top + 2.4 + r() * 1.6, sz = -h.depth * 0.42;
    f.box('stock', 0.95, sh - top + 1.0, sd, sx, top - 1.0, sz, { color: mixc2(brickTone, 0x8a7a68, 0.35) });
    f.box('stock', 1.15, 0.22, sd + 0.2, sx, sh - 0.3, sz, { color: mixc2(brickTone, 0x6a5e50, 0.4) });
    const pots = 3 + Math.floor(r() * 4);
    for (let k = 0; k < pots; k++) {
      const lz = sz - sd / 2 + 0.3 + (k * (sd - 0.6)) / Math.max(1, pots - 1);
      L.pots.push({ ...world(sx + (r() - 0.5) * 0.1, sh - 0.08, lz), kind: Math.floor(r() * 3), s: 0.85 + r() * 0.35, color: mixc2(C.pot, C.potBuff, r()) });
    }
    if (r() < 0.45) L.smoke.push({ ...world(sx, sh + 0.6, sz), s: 0.8 + r() * 0.6 });
    // the last house of a row has a stack on its far party wall too
    if (r() < 0.25) {
      const sh2 = top + 1.8 + r() * 1.2;
      f.box('stock', 0.9, sh2 - top + 1.0, 2.0, W / 2 - 0.45, top - 1.0, sz - 1, { color: mixc2(brickTone, 0x8a7a68, 0.35) });
      for (let k = 0; k < 3; k++) L.pots.push({ ...world(W / 2 - 0.45, sh2, sz - 1.6 + k * 0.6), kind: k, s: 0.9, color: mixc2(C.pot, C.potBuff, r()) });
    }
  }

  // the first floor's balcony: iron balconettes before each window, or a balcony across the front on stone
  // brackets, sometimes under a Regency canopy of painted lead
  const balcony = !shop && (h.kind === 'grand' || r() < 0.3);
  if (balcony) {
    f.box('stone', W - 0.3, 0.12, 0.85, 0, FLOOR[1] - 0.02, 0.42, { color: C.portland });
    for (let x = -W / 2 + 0.5; x < W / 2 - 0.3; x += 1.1) f.box('stone', 0.16, 0.36, 0.7, x, FLOOR[1] - 0.38, 0.35, { color: C.portland, lod: 'mid' });
    railRun(L, f, -W / 2 + 0.2, W / 2 - 0.2, 0.82, FLOOR[1] + 0.1, 0.95, 0.11);
    if (r() < 0.55) {
      // the tented canopy: a curved roof of painted lead on slender iron posts
      const cg = new THREE.CylinderGeometry(1.0, 1.0, W - 0.3, 16, 1, true, 0, Math.PI * 0.5);
      cg.rotateZ(Math.PI / 2); cg.scale(1, 0.75, 0.95);
      f.add('plain', doubleSided(cg), 0, FLOOR[1] + 2.75, -0.05, { color: r() < 0.5 ? 0x2e4a3e : 0x3a4a4e, lod: 'mid' });
      for (let x = -W / 2 + 0.25; x <= W / 2 - 0.2; x += (W - 0.45) / 3) f.rod('iron', [x, FLOOR[1] + 0.1, 0.8], [x, FLOOR[1] + 2.78, 0.8], 0.025, { color: C.ironBlack, lod: 'mid' });
    }
  } else if (!shop) {
    for (const o of wins.filter((q) => q.fl === 1)) railRun(L, f, o.x - o.w / 2 - 0.05, o.x + o.w / 2 + 0.05, 0.16, o.y - 0.02, 0.62, 0.1);
  }
  // window boxes of flowers on a few sills
  for (const o of wins) if (o.fl >= 1 && o.fl <= 2 && !balcony && r() < 0.18) {
    f.box('timber', o.w, 0.2, 0.22, o.x, o.y, 0.24, { color: 0x2a3a2a, lod: 'near' });
    for (let k = 0; k < 4; k++) L.flowers.push({ ...world(o.x - o.w / 2 + 0.15 + k * (o.w - 0.3) / 3, o.y + 0.18, 0.24), s: 0.3 + r() * 0.15 });
  }

  if (shop) shopFront1826(f, h, W, tone, r, L, low);
  else {
    // the door: a six-panelled leaf set back, its fanlight over it, the doorcase; a porch of columns on the grand houses
    const d = door, dz = -0.2;
    f.box('timber', 1.08, 2.44, 0.06, d.x, 0, dz, { color: doorColour });
    for (let row = 0; row < 3; row++) for (const s of [-1, 1]) f.box('timber', 0.34, row === 1 ? 0.78 : 0.5, 0.025, d.x + s * 0.24, [0.18, 0.82, 1.74][row], dz + 0.04, { color: mixc2(doorColour, 0x000000, 0.2), lod: 'near' });
    f.box('iron', 0.1, 0.12, 0.05, d.x, 1.45, dz + 0.06, { color: 0x8a7a40, lod: 'near' }); // the knocker
    f.box('stone', 1.1, 0.06, 0.12, d.x, 2.44, dz + 0.02, { color: C.white, lod: 'mid' }); // the transom
    const fl = r() < 0.7;
    f.add('panes', fanGeo(0.55, fl ? CELL.fanLit : CELL.fanDark), d.x, 2.45, dz + 0.02, { color: lin(0xffffff, fl ? 1.5 : 0.9) });
    if (fl) L.spill.push({ ...world(d.x, 2.6, 0.5), w: 1.1, door: true });
    if (h.kind === 'grand') {
      for (const s of [-1, 1]) {
        f.add('stucco', latheGeo([[0.2, 0], [0.2, 0.1], [0.15, 0.16], [0.14, 2.6], [0.17, 2.7], [0.22, 2.82], [0.22, 2.9]], 12, 2.4), d.x + s * 0.85, 0, 1.6, { color: tone });
      }
      f.box('stucco', 2.2, 0.5, 1.95, d.x, 2.9, 0.75, { color: tone });
      f.add('stucco', mouldGeo(CORNICE(0.16, 0.22), 2.5, 2.4), d.x, 3.4, 1.72, { color: tone, lod: 'mid' });
    } else {
      for (const s of [-1, 1]) f.box('stucco', 0.2, 3.0, 0.1, d.x + s * 0.7, 0, 0.03, { color: tone, lod: 'mid' });
      f.box('stucco', 1.7, 0.3, 0.14, d.x, 3.0, 0.05, { color: tone, lod: 'mid' });
      f.add('stucco', mouldGeo(CORNICE(0.14, 0.18), 1.9, 2.4), d.x, 3.3, 0.0, { color: tone, lod: 'mid' });
    }
    // the bridge over the area to the door, the steps down to the pavement, iron rails either side
    f.box('stone', 1.6, 0.22, 2.6, d.x, -0.22, 1.3, { color: 0xb0aca2 });
    for (let k = 0; k < 3; k++) f.box('stone', 1.6, 0.6 - 0.15 * (k + 1) + 0.5, 0.27, d.x, -1.1, 2.6 + 0.27 * k + 0.135, { color: mixc2(0xa8a49a, 0x7a766c, k * 0.25) });
    for (const s of [-1, 1]) {
      railRun(L, f, 0.15, 3.3, d.x + s * 0.82, 0, 0.95, 0.12, true, (z) => (z < 2.6 ? 0 : -0.15 * Math.ceil((z - 2.6) / 0.27)));
    }
    // a lamp on an iron overthrow over the steps at some doors
    if (r() < 0.4) {
      for (const s of [-1, 1]) f.rod('iron', [d.x + s * 0.82, -0.6, 3.3], [d.x + s * 0.82, 2.1, 3.3], 0.022, { color: C.ironBlack, lod: 'mid' });
      const arc = new THREE.TorusGeometry(0.82, 0.02, 4, 12, Math.PI);
      f.add('iron', arc, d.x, 2.1, 3.3, { color: C.ironBlack, lod: 'mid' });
      f.add('glow', boxGeo(0.18, 0.26, 0.18, 1), d.x, 2.35, 3.3, { color: lin(0xffc070, 2.2), lod: 'mid' });
      f.add('iron', cylGeo(0, 0.16, 0.14, 4, 1), d.x, 2.55, 3.3, { color: C.ironBlack, ry: Math.PI / 4, lod: 'mid' });
      L.halos.push({ ...world(d.x, 2.35, 3.3), s: 0.9, k: 0.55 });
    }
    f.box('iron', 0.3, 0.12, 0.06, d.x + 0.62, 0, 0.18, { color: C.ironBlack, lod: 'near' }); // the boot scraper
    // the area: its flags, the wall with the coal vaults' doors, the railings on its coping, the stair down, a water butt
    f.box('stone', W, 0.06, AREA.wall[0], 0, -3.02, AREA.wall[0] / 2, { color: 0x6a665e, lod: 'mid' });
    for (const [a, b] of [[-W / 2, d.x - 0.8], [d.x + 0.8, W / 2]]) if (b - a > 0.2) railRun(L, f, a, b, AREA.rail, -0.58, 1.05, 0.12);
    for (const vx of [-W * 0.25, W * 0.25]) if (Math.abs(vx - d.x) > 1.2) f.box('timber', 0.8, 1.75, 0.06, vx, -3.0, AREA.wall[0] - 0.03, { color: 0x2a2018, lod: 'near' });
    const sx = doorBay === 0 ? W / 2 - 0.5 : -W / 2 + 0.5, dirx = doorBay === 0 ? -1 : 1;
    for (let k = 0; k < 10; k++) f.box('stone', 0.24, 0.24 * (k + 1), 0.8, sx + dirx * (0.12 + 0.24 * (9 - k)), -3.0, AREA.wall[0] - 0.42, { color: C.portlandDark, lod: 'mid' });
    if (r() < 0.6) f.add('timber', latheGeo([[0.28, 0], [0.31, 0.4], [0.28, 0.85], [0, 0.85]], 12, 2), d.x + (doorBay === 0 ? 1.2 : -1.2), -3.0, 0.5, { color: 0x4a3a2a, lod: 'near' });
    L.grime.push({ f, x: 0, y: -3.0, z: 0.012, w: W, h: 1.3, cell: GRIME.damp });
    L.grime.push({ f, x: 0, y: -0.15, z: 0.012, w: W, h: 1.1, cell: GRIME.foot });
    for (let k = 0; k < 2; k++) L.coal.push({ ...world((r() - 0.5) * (W - 1), -0.57, 4.0 + r() * 0.4) });
  }
  // the area's retaining wall under the pavement, its face toward the area (the shops' fronts stand on it)
  f.box('stock', W, 2.42, AREA.wall[1] - AREA.wall[0], 0, -3.0, (AREA.wall[0] + AREA.wall[1]) / 2, { color: mixc2(brickTone, 0x8a7a64, 0.4) });
  f.box('stone', W, 0.1, 0.42, 0, -0.62, AREA.wall[0] + 0.18, { color: C.portlandDark, lod: 'mid' });
  L.grime.push({ f, x: 0, y: -3.0, z: AREA.wall[0] + 0.012, w: W, h: 1.6, cell: GRIME.damp, back: true });
  // the foot of the front: soot and splash
  L.grime.push({ f, x: 0, y: FLOOR[1] - 1.2, z: 0.012, w: W, h: 1.2, cell: GRIME.patch });
}

/**
 * A passage between two runs of houses, back to the yards and stables behind: at the pavement's back
 * two brick piers with stone caps and a pair of boarded gates, painted, shut for the night; the
 * pavement carried in over the area to them; above, the sky between the houses' flanks.
 */
function passage(wb, p) {
  const n = p.side === 'n', W = p.x1 - p.x0, f = localFrame(wb, (p.x0 + p.x1) / 2, p.face, n ? 0 : Math.PI, 0), z = AREA.wall[1];
  const r = chance(Math.round(p.x0 * 100));
  const paint = [0x2a3a30, 0x3a2a22, 0x22262e, 0x4a3a28][Math.floor(r() * 4)];
  f.box('stock', W, 2.42, AREA.wall[1] - AREA.wall[0], 0, -3.0, (AREA.wall[0] + AREA.wall[1]) / 2, { color: 0xb8a890 }); // the area's wall carried across
  f.box('stone', W, 0.12, z, 0, -0.72, z / 2, { color: 0x8a867c }); // the way in, flagged, at the pavement's level
  for (const s of [-1, 1]) {
    f.box('stock', 0.52, 3.3, 0.52, s * (W / 2 - 0.26), -0.6, z - 0.26, { color: 0xd8ccb8 });
    f.box('stone', 0.64, 0.14, 0.64, s * (W / 2 - 0.26), 2.7, z - 0.26, { color: C.portland });
    f.add('stone', new THREE.SphereGeometry(0.16, 10, 6), s * (W / 2 - 0.26), 3.0, z - 0.26, { color: C.portland, lod: 'mid' });
  }
  const gw = (W - 1.04) / 2;
  for (const s of [-1, 1]) {
    const cx = s * (gw / 2 + 0.01);
    f.box('timber', gw - 0.02, 2.5, 0.08, cx, -0.55, z - 0.3, { color: paint });
    for (const yy of [-0.25, 0.85, 1.65]) f.box('timber', gw - 0.1, 0.14, 0.05, cx, -0.55 + yy + 0.25, z - 0.24, { color: mixc2(paint, 0x000000, 0.2), lod: 'mid' }); // the ledges
    f.box('iron', 0.5, 0.05, 0.03, cx + s * (gw / 2 - 0.35), 0.6, z - 0.24, { color: C.ironBlack, lod: 'near' }); // a strap hinge
  }
  f.box('iron', 0.06, 0.3, 0.04, 0, 0.35, z - 0.23, { color: C.ironBlack, lod: 'near' }); // the latch
}

/** A run of area or balcony railings from a to b along x at z (or along z at x if alongZ), standing on y, `ht` tall, bars `gap` apart. */
function railRun(L, f, a, b, at, y, ht, gap, alongZ = false, yAt = null) {
  const n = Math.max(1, Math.round((b - a) / gap));
  for (let i = 0; i <= n; i++) {
    const s = a + ((b - a) * i) / n, yy = yAt ? yAt(s) : y;
    const [x, z] = alongZ ? f.toWorld(at, s) : f.toWorld(s, at);
    L.bars.push({ x, y: yy, z, sy: ht, ry: 0 });
  }
  const len = b - a, mid = (a + b) / 2;
  if (!alongZ) {
    f.box('iron', len, 0.035, 0.03, mid, y + ht - 0.1, at, { color: C.ironBlack, lod: 'mid' });
    f.box('iron', len, 0.03, 0.03, mid, y + 0.08, at, { color: C.ironBlack, lod: 'mid' });
    for (let s = a; s <= b + 1e-6; s += Math.max(1.6, len / Math.max(1, Math.round(len / 2)))) {
      f.box('iron', 0.05, ht + 0.04, 0.05, s, y, at, { color: C.ironBlack, lod: 'mid' });
      f.add('iron', latheGeo([[0, 0], [0.04, 0.02], [0.05, 0.08], [0.02, 0.14], [0.035, 0.18], [0, 0.22]], 6, 1), s, y + ht + 0.02, at, { color: C.ironBlack, lod: 'near' });
    }
  } else {
    const ya = yAt ? yAt(a) : y, yb = yAt ? yAt(b) : y;
    f.rod('iron', [at, ya + ht - 0.1, a], [at, yb + ht - 0.1, b], 0.02, { color: C.ironBlack, lod: 'mid' });
  }
}

/**
 * A shop of the 1820s, built out over the area to the pavement: a stallriser, bow windows of small
 * panes under lead caps, a door with its fanlight, pilasters, the fascia with the shopkeeper's name,
 * a cornice; over it the shop's flat roof with a railing before the first-floor windows.
 */
function shopFront1826(f, h, W, tone, r, L, low) {
  const z = AREA.wall[1], y0 = -0.6, kind = h.shop;
  const paint = [0x2a3a30, 0x1e2226, 0x3a2a22, 0xd8ccb0, 0x2a2e3a][Math.floor(r() * 5)];
  const light = paint === 0xd8ccb0;
  // the shop's flanks over the area, its flat roof, a railing along the roof's front
  for (const s of [-1, 1]) f.box('stock', 0.3, 7.2, z, s * (W / 2 - 0.15), -3.0, z / 2, { color: 0xd0c4b0 });
  f.box('stone', W, 0.14, z + 0.2, 0, 3.92, z / 2, { color: C.lead });
  railRun(L, f, -W / 2 + 0.15, W / 2 - 0.15, z - 0.05, 4.06, 0.85, 0.12);
  // the front: pilasters, fascia, cornice
  f.box('timber', W, 0.18, 0.4, 0, 3.74, z - 0.1, { color: paint });
  f.add('timber', mouldGeo(CORNICE(0.3, 0.34), W + 0.2, 2), 0, 3.6 + 0.02, z - 0.2, { color: paint });
  f.box('timber', W - 0.2, 0.7, 0.1, 0, 2.86, z + 0.02, { color: paint });
  f.add('signs', quad(W - 0.5, 0.52, SIGN.fascia(Math.max(0, FASCIA_ORDER.indexOf(kind)))), 0, 2.95, z + 0.075, { color: 0xffffff });
  for (const s of [-1, 1]) {
    f.box('timber', 0.34, 3.5, 0.24, s * (W / 2 - 0.17), y0, z, { color: paint });
    f.box('timber', 0.44, 0.2, 0.3, s * (W / 2 - 0.17), 2.66, z, { color: paint, lod: 'mid' });
  }
  // the door in the middle (or at one side of a narrow shop), the bows either side
  const narrow = W < 6.4, dw = 1.05, dx = narrow ? (r() < 0.5 ? -1 : 1) * (W / 2 - 0.34 - dw / 2 - 0.05) : 0;
  f.box('timber', dw + 0.3, 2.86 - y0, 0.2, dx, y0, z - 0.1, { color: mixc2(paint, 0x000000, 0.3) });
  f.box('timber', dw, 2.2, 0.06, dx, y0 + 0.12, z - 0.15, { color: mixc2(paint, 0x000000, 0.15) });
  f.add('panes', quad(dw - 0.3, 1.1, CELL.shop[kind] ?? CELL.shop.books), dx, y0 + 1.1, z - 0.11, { color: lin(0xffffff, 0.9) });
  f.add('panes', fanGeo(dw / 2 - 0.02, CELL.fanLit), dx, y0 + 2.34, z - 0.1, { color: lin(0xffffff, 1.6), lod: 'mid' });
  f.box('stone', dw + 0.3, 0.12, 0.4, dx, y0, z + 0.12, { color: C.portland, lod: 'mid' }); // the step
  const spans = narrow ? [[dx > 0 ? -W / 2 + 0.34 : dx + dw / 2 + 0.15, dx > 0 ? dx - dw / 2 - 0.15 : W / 2 - 0.34]] : [[-W / 2 + 0.34, -dw / 2 - 0.15], [dw / 2 + 0.15, W / 2 - 0.34]];
  for (const [a, b] of spans) {
    const bw = b - a, cx = (a + b) / 2, sag = Math.min(0.68, bw * 0.24), R = (bw * bw / 4 + sag * sag) / (2 * sag), half = Math.asin(bw / 2 / R);
    const zc = z - R + sag; // the circle's centre, behind the front
    // the stallriser (panelled), the curved glazing, the cap and sill
    const seg = low ? 8 : 14;
    const glass = new THREE.CylinderGeometry(R, R, 2.3, seg, 1, true, -half, 2 * half);
    { const uv = glass.attributes.uv, reg = CELL.shop[kind] ?? CELL.shop.books; for (let i = 0; i < uv.count; i++) uv.setXY(i, reg[0] + (1 - uv.getX(i)) * reg[2], reg[1] + uv.getY(i) * reg[3]); }
    glass.rotateY(Math.PI / 2 - Math.PI / 2);
    f.add('panes', glass, cx, y0 + 0.75 + 1.15, zc, { color: lin(0xffffff, 0.95 + r() * 0.15) });
    const cap = new THREE.CylinderGeometry(R + 0.12, R + 0.04, 0.22, seg, 1, false, -half - 0.08, 2 * half + 0.16);
    f.add('plain', cap, cx, y0 + 0.75 + 2.3 + 0.11, zc, { color: 0x3a3e42 });
    const sill = new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.1, seg, 1, false, -half - 0.05, 2 * half + 0.1);
    f.add('timber', sill, cx, y0 + 0.75, zc, { color: paint });
    const riser = new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.75, seg, 1, false, -half, 2 * half);
    f.add('timber', riser, cx, y0 + 0.375, zc, { color: mixc2(paint, 0x000000, 0.25) });
    L.spill.push({ ...(() => { const [x, zz] = f.toWorld(cx, z + sag + 0.2); return { x, y: y0 + 1.6, z: zz }; })(), w: bw, shop: true });
  }
  if (kind === 'tavern') {
    // the tavern's board on an iron bracket over the pavement
    f.rod('iron', [W / 2 - 0.5, 3.4, z + 0.1], [W / 2 - 0.5, 3.4, z + 1.2], 0.03, { color: C.ironBlack });
    f.add('signs', quad(0.9, 0.9, SIGN.board), W / 2 - 0.5, 2.45, z + 0.9, { ry: Math.PI / 2, color: 0xffffff });
    f.add('signs', quad(0.9, 0.9, SIGN.board), W / 2 - 0.5, 2.45, z + 0.9, { ry: -Math.PI / 2, color: 0xffffff });
  }
  void light; void tone;
}

// ── The institution: a front of Portland stone, a giant order of twelve engaged Corinthian columns on
// pedestals over the ground and first floors, a full entablature with its name in the frieze, an
// attic storey and a balustrade; in the wide middle bay the great door (the way back to the hall,
// shut on this side) between the two open side doors, a terrace and steps before them, lamps on
// the steps' cheeks. Behind the front, plain brick and a slated roof.
function institution(wb, L, low) {
  const I = INST, W = I.x1 - I.x0, f = localFrame(wb, 0, I.face, 0, 0), stone = C.portland;
  const rx = 6.9, top = I.h;
  // the body round the laboratory (never over it): west, east, behind, and above the room
  wb.box('stock', -rx - I.x0, top + 0.6, I.face - 1.0 - I.back, (I.x0 - rx) / 2, -0.6, (I.back + I.face - 1.0) / 2, { color: 0xc8bca8 });
  wb.box('stock', I.x1 - rx, top + 0.6, I.face - 1.0 - I.back, (I.x1 + rx) / 2, -0.6, (I.back + I.face - 1.0) / 2, { color: 0xc8bca8 });
  wb.box('stock', 2 * rx, top + 0.6, -11.4 - I.back, 0, -0.6, (I.back - 11.4) / 2, { color: 0xc8bca8 });
  wb.box('stock', 2 * rx, top - 5.4, 11.4 + I.face - 1.0, 0, 5.4, (-11.4 + I.face - 1.0) / 2, { color: 0xc8bca8 });
  // the roof: low slopes of slate behind the balustrade, chimneys on the flanks
  wb.add('slate', boxGeo(W - 1, 0.1, 15, 2.0), { x: 0, y: top + 1.6, z: -6, rx: 0.22 }, { color: 0xd8d4dc });
  wb.add('slate', boxGeo(W - 1, 0.1, 18, 2.0), { x: 0, y: top + 1.4, z: -24, rx: -0.2 }, { color: 0xd8d4dc });
  for (const x of [I.x0 + 1.2, I.x1 - 1.2]) for (const z of [-8, -22]) {
    wb.box('stock', 1.0, 3.4, 2.6, x, top - 0.4, z, { color: 0xb0a490 });
    for (let k = 0; k < 4; k++) L.pots.push({ x, y: top + 2.95, z: z - 0.9 + k * 0.6, kind: k, s: 1, color: mixc2(C.pot, C.potBuff, k / 4) });
  }
  L.smoke.push({ x: I.x0 + 1.2, y: top + 3.6, z: -8, s: 1.3 });

  // the front, with its openings: the three doors, round-headed windows on the ground floor, the first floor's, the attic's
  const bays = [];
  for (let i = 0; i < I.cols.length - 1; i++) if (I.cols[i] < 0 === I.cols[i + 1] < 0) bays.push((I.cols[i] + I.cols[i + 1]) / 2);
  const holes = [{ x: 0, y: 0, w: 2.8, h: 4.4, arch: true }, ...DOORS.map((x) => ({ x, y: 0, w: 1.3, h: 3.25, arch: true }))];
  const notice = [-6.15, 6.15];
  for (const x of bays) {
    if (!notice.includes(x)) holes.push({ x, y: 0.9, w: 1.5, h: 3.2, arch: true, fl: 0 });
    holes.push({ x, y: 5.7, w: 1.5, h: 3.0, fl: 1 });
    holes.push({ x, y: 13.7, w: 1.2, h: 1.5, fl: 2 });
  }
  holes.push({ x: 0, y: 5.7, w: 1.6, h: 3.0, fl: 1 }, { x: -2.6, y: 5.7, w: 1.3, h: 3.0, fl: 1 }, { x: 2.6, y: 5.7, w: 1.3, h: 3.0, fl: 1 }, { x: 0, y: 13.7, w: 1.2, h: 1.5, fl: 2 });
  f.add('stone', facadeGeo(W, -0.6, 16.4, holes, 1.0, 3), 0, 0, 0, { color: stone, paint: (x, y) => (y < 0.3 ? 0.8 : y > 13 ? 0.9 : 1) });
  // the rusticated ground course: deep horizontal channels on the ground floor's face
  for (let y = 0.45; y < 4.9; y += 0.45) for (const [a, b] of [[I.x0, -4.95], [4.95, I.x1]]) f.box('stone', b - a, 0.05, 0.03, (a + b) / 2, y, 0.0, { color: 0x8a867c, lod: 'mid' });
  f.add('stone', mouldGeo(BAND(0.16, 0.36), W, 3), 0, 4.95, 0, { color: stone });
  // the windows' glass (lit: tonight's discourse), their dressings
  for (const o of holes.filter((q) => q.fl !== undefined)) {
    const reg = o.fl === 2 ? (o.x > 0 === (o.x % 2 > 1) ? CELL.dormerLit : CELL.dormerDark) : CELL.tallLit[Math.abs(Math.round(o.x)) % 4];
    const lit = o.fl !== 2 || reg === CELL.dormerLit;
    if (o.arch) {
      f.add('panes', quad(o.w, o.h - o.w / 2, reg), o.x, o.y, -0.3, { color: lin(0xffffff, 1.5) });
      f.add('panes', fanGeo(o.w / 2, CELL.fanLit), o.x, o.y + o.h - o.w / 2, -0.3, { color: lin(0xffffff, 1.5) });
      f.box('stone', 0.42, 0.6, 0.08, o.x, o.y + o.h - 0.42, 0.0, { color: 0xe0dcd0, lod: 'mid' }); // keystone
    } else f.add('panes', quad(o.w, o.h, reg), o.x, o.y, -0.3, { color: lin(0xffffff, lit ? 1.45 : 0.9) });
    f.box('stone', o.w + 0.3, 0.14, 0.2, o.x, o.y - 0.14, 0.02, { color: stone, lod: 'mid' });
    if (o.fl === 1) {
      for (const s of [-1, 1]) f.box('stone', 0.16, o.h + 0.16, 0.08, o.x + s * (o.w / 2 + 0.08), o.y, 0.03, { color: stone, lod: 'mid' });
      // alternate pediments, triangular and segmental, on consoles
      const k = Math.round(Math.abs(o.x) / 3.9) % 2;
      if (k === 0) {
        const tri = new THREE.Shape(); tri.moveTo(-(o.w / 2 + 0.4), 0); tri.lineTo(o.w / 2 + 0.4, 0); tri.lineTo(0, 0.55); tri.closePath();
        f.add('stone', metreUV(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }), 3), o.x, o.y + o.h + 0.34, 0.0, { color: stone, lod: 'mid' });
      } else {
        // a segmental pediment: the arc of a wide circle over a flat base
        const half = o.w / 2 + 0.4, rise = 0.42, R = (half * half + rise * rise) / (2 * rise), a0 = Math.asin(half / R);
        const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.absarc(0, rise - R, R, Math.PI / 2 - a0, Math.PI / 2 + a0, false); sh.closePath();
        f.add('stone', metreUV(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 12 }), 3), o.x, o.y + o.h + 0.34, 0.0, { color: stone, lod: 'mid' });
      }
      f.box('stone', o.w + 0.9, 0.2, 0.36, o.x, o.y + o.h + 0.14, 0.0, { color: stone, lod: 'mid' });
      // a balustraded apron under the window
      for (let b = -o.w / 2 + 0.1; b <= o.w / 2 - 0.1; b += 0.2) L.balusters.push({ ...(() => { const [x, z] = f.toWorld(o.x + b, 0.06); return { x, y: o.y - 0.82, z }; })(), s: 0.55, color: stone });
      f.box('stone', o.w + 0.2, 0.08, 0.16, o.x, o.y - 0.24, 0.04, { color: stone, lod: 'mid' });
    }
    L.grime.push({ f, x: o.x, y: o.y - 0.14 - 1.0, z: 0.012, w: o.w + 0.3, h: 1.0, cell: GRIME.sill });
  }
  // the notice frames in the two bays beside the doors: tonight's bill under glass
  for (const x of notice) {
    f.box('timber', 1.1, 1.36, 0.08, x, 1.3, 0.04, { color: 0x2a2018 });
    f.add('signs', quad(0.9, 1.08, SIGN.bill), x, 1.44, 0.085, { color: 0xffffff });
  }
  // the order: pedestals, Attic bases, fluted half-shafts, capitals, and the entablature over them
  const shaftH = 8.65, colY = 1.0, capY = colY + 0.35 + shaftH;
  const shaft = flutedShaft(I.colR, I.colR * 0.86, shaftH, low ? 12 : 20, true);
  const capG = capitalGeo(I.colR * 0.86, low);
  const capList = [];
  for (const x of I.cols) {
    f.box('stone', 1.5, 1.6, 0.85, x, -0.6, 0.42, { color: stone });
    f.add('stone', mouldGeo(BAND(0.1, 0.18), 1.7, 3), x, 0.8, 0.85, { color: stone, lod: 'mid' });
    f.add('stone', latheGeo([[0.72, 0], [0.72, 0.08], [0.66, 0.12], [0.68, 0.18], [0.6, 0.24], [0.58, 0.3], [0.56, 0.35]], low ? 12 : 20, 3), x, colY, 0.0, { color: stone });
    f.add('stone', shaft.clone(), x, colY + 0.35, 0.0, { color: stone });
    const [wx, wz] = f.toWorld(x, 0);
    capList.push({ x: wx, y: capY, z: wz, color: stone });
  }
  shaft.dispose();
  wb.inst('stone', capG, capList);
  // the entablature: architrave in three fasciae, the frieze, the cornice with its dentils and modillions
  const eY = capY + 1.05;
  f.box('stone', W + 0.4, 0.62, 0.8, 0, eY, 0.3, { color: stone });
  for (const [y, p] of [[eY, 0.62], [eY + 0.2, 0.66], [eY + 0.4, 0.7]]) f.box('stone', W + 0.4, 0.2, p, 0, y, p / 2 - 0.0, { color: mixc2(stone, 0xffffff, 0.1) });
  f.box('stone', W + 0.4, 0.85, 0.6, 0, eY + 0.62, 0.3, { color: stone });
  f.add('signs', quad(13.5, 0.62, SIGN.frieze), 0, eY + 0.74, 0.605, { color: 0xffffff });
  f.add('stone', mouldGeo(CORNICE(1.05, 0.95), W + 0.8, 3), 0, eY + 1.47, 0.6, { color: stone });
  for (let x = I.x0 - 0.2; x <= I.x1 + 0.2; x += 0.22) { const [wx, wz] = f.toWorld(x, 0.66); L.dentils.push({ x: wx, y: eY + 1.47, z: wz, color: stone }); }
  L.grime.push({ f, x: 0, y: eY - 1.6, z: 0.62, w: W, h: 1.6, cell: GRIME.cornice });
  // the attic: pilasters over the columns, the attic cornice, the balustrade
  for (const x of I.cols) f.box('stone', 0.9, 16.4 - (eY + 2.4), 0.2, x, eY + 2.4, 0.1, { color: stone, lod: 'mid' });
  f.add('stone', mouldGeo(CORNICE(0.4, 0.4), W + 0.3, 3), 0, 16.4, 0, { color: stone });
  f.box('stone', W + 0.2, 0.18, 0.5, 0, 16.8, 0.05, { color: stone });
  for (let x = I.x0 + 0.3; x < I.x1 - 0.2; x += 0.32) { const [wx, wz] = f.toWorld(x, 0.1); L.balusters.push({ x: wx, y: 16.98, z: wz, s: 0.85, color: stone }); }
  f.box('stone', W + 0.2, 0.16, 0.5, 0, 17.6, 0.05, { color: stone });
  for (const x of [I.x0 + 0.3, -4.2, 4.2, I.x1 - 0.3]) f.box('stone', 0.5, 0.8, 0.5, x, 16.98, 0.1, { color: stone, lod: 'mid' });

  // the great door, shut (the way back to the hall is on its other side): two leaves under its fanlight
  for (const s of [-1, 1]) {
    f.box('timber', 1.38, 3.0, 0.1, s * 0.7, 0, -0.42, { color: 0x1a2a20 });
    for (const [y, hh] of [[0.25, 1.1], [1.55, 1.25]]) f.box('timber', 0.95, hh, 0.04, s * 0.7, y, -0.36, { color: 0x24382c, lod: 'mid' });
    f.box('iron', 0.06, 0.25, 0.06, s * 0.12, 1.5, -0.34, { color: 0x8a7a40, lod: 'near' });
  }
  f.add('panes', fanGeo(1.38, CELL.fanLit), 0, 3.0, -0.4, { color: lin(0xffffff, 1.7) });
  f.box('stone', 2.8, 0.16, 0.2, 0, 3.0, -0.42, { color: stone });
  // its doorcase: an architrave round the arch and a cornice on consoles over it
  f.add('stone', mouldGeo(CORNICE(0.32, 0.34), 4.4, 3), 0, 4.9, 0.0, { color: stone, lod: 'mid' });
  for (const s of [-1, 1]) f.box('stone', 0.24, 0.7, 0.34, s * 2.0, 4.2, 0.17, { color: stone, lod: 'mid' });
  // the side doors, open: their leaves folded back in the reveals, their fanlights lit
  for (const x of DOORS) {
    for (const s of [-1, 1]) f.box('timber', 0.05, 2.55, 0.62, x + s * 0.62, 0, -0.62, { color: 0x1a2a20 });
    f.add('panes', fanGeo(0.65, CELL.fanLit), x, 2.6, -0.97, { color: lin(0xffffff, 1.7) });
    f.box('stone', 1.3, 0.06, 1.0, x, -0.02, -0.5, { color: 0xb8b2a4 }); // the threshold through the wall
    L.spill.push({ ...(() => { const [wx, wz] = f.toWorld(x, 0.6); return { x: wx, y: 1.2, z: wz }; })(), w: 1.6, door: true });
  }
  // the terrace and steps, flagged, and the cheek walls with their lamp standards
  const T0 = I.terrace;
  wb.box('yorkstone', T0.x1 - T0.x0, 0.6, T0.z1 - T0.z0, 0, -0.6, (T0.z0 + T0.z1) / 2, { color: 0xd8d0c0 });
  for (let i = 0; i < I.steps.n; i++) wb.box('stone', T0.x1 - T0.x0, 0.6 - 0.15 * (i + 1), I.steps.run, 0, -0.6, I.steps.z0 + I.steps.run * (i + 0.5), { color: mixc2(stone, 0x8a8478, 0.2 + i * 0.1) });
  for (const s of [-1, 1]) {
    const x = s * (T0.x1 + I.cheek / 2), zc = (T0.z0 + I.steps.z0 + I.steps.n * I.steps.run) / 2, d = I.steps.z0 + I.steps.n * I.steps.run - T0.z0;
    wb.box('stone', I.cheek, 1.5, d, x, -0.6, zc, { color: stone });
    wb.box('stone', I.cheek + 0.12, 0.12, d + 0.12, x, 0.9, zc, { color: stone });
    lampStandard(wb, L, x, 1.02, I.steps.z0 + 0.6, 2.7, true);
  }
}

/** A gas lamp on a cast-iron post: a moulded base, the fluted shaft, the ladder bar, the lantern of four panes under its cap. */
function lampStandard(wb, L, x, y, z, h = 3.0, lit = true, real = true, shadow = false) {
  wb.add('iron', latheGeo([[0.2, 0], [0.2, 0.1], [0.15, 0.16], [0.15, 0.42], [0.1, 0.5], [0.1, 0.56]], 8, 1.5), { x, y, z, ry: Math.PI / 8 }, { color: C.ironGreen });
  wb.add('iron', flutedShaft(0.085, 0.06, h - 0.9, 8), { x, y: y + 0.56, z }, { color: C.ironGreen });
  wb.add('iron', latheGeo([[0.06, 0], [0.09, 0.05], [0.07, 0.1], [0.1, 0.16], [0, 0.16]], 8, 1.5), { x, y: y + h - 0.34, z }, { color: C.ironGreen, lod: 'mid' });
  wb.box('iron', 0.62, 0.035, 0.035, x, y + h - 0.6, z, { color: C.ironGreen, lod: 'mid' });
  // the lantern: four panes wider at the top, a frame, the burner's light, the cap and its finial
  const ly = y + h - 0.18, glass = new THREE.CylinderGeometry(0.2, 0.14, 0.44, 4, 1, true).rotateY(Math.PI / 4);
  wb.add('glow', glass, { x, y: ly + 0.22, z }, { color: lin(lit ? 0xffd8a0 : 0x6a6a70, lit ? 1.6 : 0.5) });
  wb.add('glow', new THREE.SphereGeometry(0.06, 6, 4), { x, y: ly + 0.16, z }, { color: lin(0xfff4d8, 4) });
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) wb.rod('iron', [x + dx * 0.1, ly, z + dz * 0.1], [x + dx * 0.142, ly + 0.45, z + dz * 0.142], 0.012, { color: C.ironGreen, lod: 'mid' });
  wb.add('iron', cylGeo(0.02, 0.3, 0.2, 4, 1), { x, y: ly + 0.54, z, ry: Math.PI / 4 }, { color: C.ironGreen });
  wb.add('iron', latheGeo([[0.05, 0], [0.06, 0.06], [0.02, 0.1], [0.035, 0.16], [0, 0.22]], 6, 1), { x, y: ly + 0.62, z }, { color: C.ironGreen, lod: 'mid' });
  wb.box('iron', 0.28, 0.03, 0.28, x, ly - 0.02, z, { color: C.ironGreen, lod: 'mid' });
  if (lit) {
    L.halos.push({ x, y: ly + 0.22, z, s: 1.0, k: 1 });
    L.pools.push({ x, z, r: 6.5, k: 0.85 });
    if (real) L.lamps.push({ x, y: ly + 0.22, z, color: 0xffc888, power: 150, range: 15, shadow: shadow, flicker: 0.025, drop: 0.25, angle: 1.2 });
  }
}

// ── The church across the west end: a Greek Revival front of Portland stone, a portico of four
// Corinthian columns under a pediment, up five steps; behind it the tower in stages, the clock, the
// belfry, an octagonal lantern of columns and a tall stone spire against the afterglow.
function church(wb, L, low) {
  const Ch = CHURCH, f = localFrame(wb, Ch.front, Ch.zc, Math.PI / 2, 0), stone = C.portland;
  const half = (Ch.z1 - Ch.z0) / 2, depth = Ch.front - Ch.back;
  // the body: its front with two tall round-headed windows lit for evensong, the great door; a slate roof
  const holes = [{ x: 0, y: Ch.floor, w: 2.6, h: 5.0, arch: false }];
  for (const s of [-1, 1]) holes.push({ x: s * 11.5, y: 3.2, w: 1.8, h: 6.4, arch: true }, { x: s * 11.5, y: 11.0, w: 1.4, h: 2.0, arch: true });
  f.add('stone', facadeGeo(2 * half, -0.8, 16, holes, 0.8, 3), 0, 0, 0, { color: mixc2(stone, 0x7a766e, 0.45), paint: (x, y) => (y < 1 ? 0.78 : 1) });
  f.box('stone', 2 * half, 16.8, depth - 0.8, 0, -0.8, -0.8 - (depth - 0.8) / 2, { color: mixc2(stone, 0xa8a49a, 0.3) });
  f.add('stone', mouldGeo(CORNICE(0.7, 0.8), 2 * half + 0.6, 3), 0, 15.2, 0, { color: stone });
  for (const s of [-1, 1]) f.add('slate', boxGeo(half + 0.6, 0.12, depth, 2.0), s * (half / 2), 16 + 0.28 * half / 2, -depth / 2, { rz: -s * 0.28, color: 0xd8d4dc });
  for (const o of holes.slice(1)) {
    f.add('panes', quad(o.w, o.h - o.w / 2, CELL.church), o.x, o.y, -0.3, { color: lin(0xffffff, 1.35) });
    f.add('panes', fanGeo(o.w / 2, CELL.fanLit), o.x, o.y + o.h - o.w / 2, -0.3, { color: lin(0xffffff, 1.3) });
    f.box('stone', o.w + 0.3, 0.14, 0.22, o.x, o.y - 0.14, 0.03, { color: stone, lod: 'mid' });
  }
  // the door: tall panelled leaves, a stone doorcase with a cornice; light at its edges
  for (const s of [-1, 1]) f.box('timber', 1.28, 4.9, 0.1, s * 0.65, Ch.floor, -0.35, { color: 0x2a1e16 });
  f.box('glow', 0.03, 4.8, 0.02, 0, Ch.floor + 0.05, -0.29, { color: lin(0xffc070, 1.6), lod: 'mid' });
  f.add('stone', mouldGeo(CORNICE(0.3, 0.4), 3.8, 3), 0, Ch.floor + 5.3, 0, { color: stone });
  for (const s of [-1, 1]) f.box('stone', 0.3, 5.3, 0.14, s * 1.45, Ch.floor, 0.07, { color: stone });
  // the portico: floor, steps, columns, entablature and pediment
  const P = Ch.portico, pd = P.x1 - P.x0, pw = P.z1 - P.z0;
  f.box('stone', pw, Ch.floor + 1, pd, 0, -1, pd / 2, { color: mixc2(stone, 0x9a968c, 0.3) });
  for (let i = 0; i < Ch.steps.n; i++) f.box('stone', pw, Ch.floor + 1 - 0.15 * (i + 1), Ch.steps.run, 0, -1, pd + Ch.steps.run * (i + 0.5), { color: mixc2(stone, 0x8a8478, 0.25 + i * 0.06) });
  const colH = 8.6, cy = Ch.floor;
  const shaft = flutedShaft(0.55, 0.47, colH, low ? 12 : 20);
  const capG = capitalGeo(0.47, low), caps = [];
  for (const z of Ch.cols) {
    const lx = Ch.zc - z, lz = pd - 0.7;
    f.add('stone', latheGeo([[0.75, 0], [0.75, 0.12], [0.68, 0.16], [0.7, 0.22], [0.6, 0.3], [0.56, 0.36]], low ? 12 : 20, 3), lx, cy, lz, { color: stone });
    f.add('stone', shaft.clone(), lx, cy + 0.36, lz, { color: 0xece8de });
    const [wx, wz] = f.toWorld(lx, lz);
    caps.push({ x: wx, y: cy + 0.36 + colH, z: wz, color: stone });
  }
  shaft.dispose();
  wb.inst('stone', capG, caps);
  for (const s of [-1, 1]) f.box('stone', 0.8, colH + 1.4, pd - 0.6, s * (pw / 2 - 0.4), cy, (pd - 0.6) / 2, { color: stone });
  const eY = cy + 0.36 + colH + 0.62;
  f.box('stone', pw + 0.4, 1.4, pd + 0.2, 0, eY, pd / 2, { color: stone });
  f.add('stone', mouldGeo(CORNICE(0.6, 0.6), pw + 1.4, 3), 0, eY + 1.4, pd + 0.1, { color: stone });
  const tri = new THREE.Shape(); tri.moveTo(-pw / 2 - 0.5, 0); tri.lineTo(pw / 2 + 0.5, 0); tri.lineTo(0, 3.4); tri.closePath();
  const ped = metreUV(new THREE.ExtrudeGeometry(tri, { depth: pd + 0.6, bevelEnabled: false }), 3);
  f.add('stone', ped, 0, eY + 2.0, -0.4, { color: stone });
  const slope = Math.atan2(3.4, pw / 2 + 0.5), sl = Math.hypot(3.4, pw / 2 + 0.5);
  for (const s of [-1, 1]) f.add('slate', boxGeo(sl + 0.3, 0.1, pd + 1.4, 2.0), s * (pw / 4 + 0.25), eY + 2.0 + 1.75, (pd - 0.8) / 2 + 0.1, { rz: s * -slope, color: 0xd8d4dc });
  // lanterns hung in the portico
  for (const lx of [-4.8, 4.8]) {
    f.rod('iron', [lx, eY - 0.1, 2.6], [lx, eY - 1.4, 2.6], 0.012, { color: C.ironBlack, lod: 'mid' });
    f.add('glow', new THREE.CylinderGeometry(0.2, 0.15, 0.5, 6, 1), lx, eY - 1.75, 2.6, { color: lin(0xffd090, 1.8) });
    f.add('iron', cylGeo(0.02, 0.26, 0.2, 6, 1), lx, eY - 1.4, 2.6, { color: C.ironBlack });
    const [wx, wz] = f.toWorld(lx, 2.6);
    L.halos.push({ x: wx, y: eY - 1.75, z: wz, s: 1.0, k: 0.9 });
    L.lamps.push({ x: wx, y: eY - 1.75, z: wz, color: 0xffc888, power: 110, range: 10, flicker: 0.03 });
    L.pools.push({ x: wx, z: wz, r: 4.5, k: 0.7 });
  }
  { const [wx, wz] = f.toWorld(0, 3.0); L.spill.push({ x: wx, y: 1, z: wz, w: 3, door: true }); }
  // the tower: the clock stage, the belfry with its louvres, the lantern of columns, the spire
  const T = Ch.tower, tx = 0, tz = T.x - Ch.front, tw = T.w;
  f.box('stone', tw, T.h - 14, tw, tx, 14, tz, { color: stone });
  f.add('stone', mouldGeo(CORNICE(0.4, 0.5), tw + 0.6, 3), tx, T.h - 0.5, tz + tw / 2, { color: stone });
  for (const s of [-1, 1]) f.add('stone', mouldGeo(CORNICE(0.4, 0.5), tw + 0.6, 3), tx + s * tw / 2, T.h - 0.5, tz, { ry: s * Math.PI / 2, color: stone });
  for (const [dx, dz, ry] of [[0, tw / 2 + 0.03, 0], [tw / 2 + 0.03, 0, Math.PI / 2], [-tw / 2 - 0.03, 0, -Math.PI / 2]]) {
    f.add('signs', quad(2.6, 2.6, SIGN.clock), tx + dx, 19.6, tz + dz, { ry, color: 0xffffff });
  }
  const bel = T.h, bw = tw - 1.0;
  for (const [dx, dz, ry] of [[0, bw / 2, 0], [0, -bw / 2, Math.PI], [bw / 2, 0, Math.PI / 2], [-bw / 2, 0, -Math.PI / 2]]) {
    f.add('stone', facadeGeo(bw, 0, 7, [{ x: 0, y: 1.0, w: 2.0, h: 4.8, arch: true }], 0.5, 3), tx + dx, bel, tz + dz, { ry, color: stone });
    for (let k = 0; k < 7; k++) f.add('timber', boxGeo(1.9, 0.06, 0.3, 1), tx + dx * 0.9, bel + 1.4 + k * 0.5, tz + dz * 0.9, { ry, rx: 0.5, color: 0x2a2420, lod: 'mid' });
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.box('stone', 0.7, 7, 0.7, tx + sx * (bw / 2 - 0.1), bel, tz + sz * (bw / 2 - 0.1), { color: stone });
  f.box('stone', bw + 0.4, 0.5, bw + 0.4, tx, bel + 7, tz, { color: stone });
  f.box('stone', bw - 0.6, 7, bw - 0.6, tx, bel, tz, { color: 0x2a2622 });
  const lan = bel + 7.5, lr = 2.4;
  f.add('stone', cylGeo(lr + 0.3, lr + 0.3, 0.5, 8, 3), tx, lan + 0.25, tz, { ry: Math.PI / 8, color: stone });
  f.add('stone', cylGeo(lr - 0.5, lr - 0.5, 5.2, 8, 3), tx, lan + 0.5 + 2.6, tz, { ry: Math.PI / 8, color: mixc2(stone, 0x6a665e, 0.4) });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; f.add('stone', cylGeo(0.18, 0.2, 4.6, 8, 3), tx + Math.cos(a) * lr, lan + 0.5 + 2.3, tz + Math.sin(a) * lr, { color: stone }); }
  f.add('stone', cylGeo(lr + 0.35, lr + 0.35, 0.6, 8, 3), tx, lan + 5.4, tz, { ry: Math.PI / 8, color: stone });
  const spireH = Ch.spire - (lan + 5.7);
  f.add('stone', cylGeo(0.12, lr - 0.2, spireH, 8, 3, false, 6), tx, lan + 5.7 + spireH / 2, tz, { ry: Math.PI / 8, color: mixc2(stone, 0xc8c4ba, 0.4) });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; f.box('stone', 0.6, 1.4, 0.6, tx + Math.cos(a) * (lr - 0.7), lan + 6.6, tz + Math.sin(a) * (lr - 0.7), { color: stone, lod: 'mid' }); }
  f.add('stone', new THREE.SphereGeometry(0.32, 10, 8), tx, Ch.spire + 0.2, tz, { color: 0xc8a050 });
  f.rod('iron', [tx, Ch.spire, tz], [tx, Ch.spire + 2.4, tz], 0.03, { color: 0x6a5a30 });
  f.box('iron', 1.2, 0.04, 0.04, tx, Ch.spire + 1.6, tz, { color: 0x6a5a30 });
  L.grime.push({ f, x: 0, y: -0.8, z: 0.01, w: 2 * half, h: 1.6, cell: GRIME.foot });
}

// ── The east end: the estate's gates between rusticated piers, shut for the night, lamps on the two
// piers at the carriageway; the gatekeeper's lodge beyond, its window lit; the street running on.
function gates(wb, L, low) {
  const x = PLACE.x1 + 0.2, piers = [PLACE.wallN[1] + 0.5, PLACE.kerbN - 0.5, STREET.kerbN - 0.4, STREET.kerbS + 0.4, PLACE.kerbS + 0.5, PLACE.wallS[0] - 0.5];
  for (const [i, z] of piers.entries()) {
    const big = i === 2 || i === 3, h = big ? 3.6 : 2.8;
    wb.box('stone', 1.0, h, 1.0, x, -0.75, z, { color: C.portland });
    for (let y = -0.4; y < h - 1; y += 0.5) wb.box('stone', 1.04, 0.05, 1.04, x, y, z, { color: 0x8a867c, lod: 'mid' });
    wb.box('stone', 1.24, 0.24, 1.24, x, h - 0.75, z, { color: C.portland });
    if (big) lampStandard(wb, L, x, h - 0.5, z, 1.4, true);
    else wb.add('stone', new THREE.SphereGeometry(0.32, 12, 8), { x, y: h - 0.5 + 0.38, z }, { color: C.portland });
  }
  // the gates: iron bars with spearheads, rails, a scrolled overthrow over the carriage gates
  for (let i = 0; i < piers.length - 1; i++) {
    const a = piers[i] + 0.5, b = piers[i + 1] - 0.5, big = i === 2, ht = big ? 3.0 : 2.2, y0 = big ? -0.75 : -0.6;
    const n = Math.round((b - a) / 0.14);
    for (let k = 0; k <= n; k++) L.bars.push({ x, y: y0, z: a + ((b - a) * k) / n, sy: ht * (big ? 1 + 0.12 * Math.sin(Math.PI * k / n) : 1), ry: Math.PI / 2 });
    for (const y of [y0 + 0.15, y0 + ht * 0.45, y0 + ht - 0.15]) wb.box('iron', 0.04, 0.05, b - a, x, y, (a + b) / 2, { color: C.ironBlack, lod: 'mid' });
    if (big) {
      const arc = new THREE.TorusGeometry((b - a) / 2, 0.035, 4, 24, Math.PI).scale(1, 0.25, 1);
      wb.add('iron', arc, { x, y: y0 + ht + 0.2, z: (a + b) / 2, ry: Math.PI / 2 }, { color: C.ironBlack, lod: 'mid' });
      wb.box('iron', 0.05, ht + 0.3, 0.06, x, y0, (a + b) / 2, { color: C.ironBlack, lod: 'mid' });
    }
  }
  // the lodge beyond the gates on the north pavement: a stucco pavilion with a pediment, its window lit, its chimney smoking
  {
    const f = localFrame(wb, 103.2, 1.6, Math.PI / 2 * 0 - Math.PI / 2, -0.6);
    f.box('stucco', 3.2, 3.4, 3.0, 0, 0, 0, { color: C.stuccoWarm });
    const tri = new THREE.Shape(); tri.moveTo(-1.8, 0); tri.lineTo(1.8, 0); tri.lineTo(0, 1.0); tri.closePath();
    f.add('stucco', metreUV(new THREE.ExtrudeGeometry(tri, { depth: 3.3, bevelEnabled: false }), 2.4), 0, 3.4, -1.65, { color: C.stuccoWarm });
    for (const s of [-1, 1]) f.add('slate', boxGeo(2.1, 0.08, 3.5, 2.0), s * 0.9, 3.9, 0, { rz: -s * 0.5, color: 0xffffff });
    f.add('panes', quad(0.9, 1.3, CELL.sashLit[1]), 0, 0.9, 1.51, { color: lin(0xffffff, 1.5) });
    f.box('stock', 0.6, 1.6, 0.6, 0.9, 3.4, -0.6, { color: 0xc8b8a0 });
    L.smoke.push({ ...(() => { const [wx, wz] = f.toWorld(0.9, -0.6); return { x: wx, y: 5.2, z: wz }; })(), s: 0.7 });
  }
  void low;
}

// ── The street: flagged pavements with granite kerbs, gutters, crossings, coal holes; the setts are the ground.
function pavements(wb, L, gy, r) {
  const slab = (x0, x1, z0, z1, tint = 0xffffff) => {
    // slabs of a few metres, each a little different in tone, top at -0.58
    for (let x = x0; x < x1 - 0.01; x += 4) {
      const w = Math.min(4, x1 - x);
      wb.box('yorkstone', w, 0.22, z1 - z0, x + w / 2, Y.pave - 0.2, (z0 + z1) / 2, { color: mixc2(tint, 0xd8d0c4, r() * 0.6) });
    }
  };
  const kerb = (x0, x1, z, alongX = true) => {
    for (let s = x0; s < x1 - 0.01; s += 1.6) {
      const l = Math.min(1.6, x1 - s), c = mixc2(0x8a8a8c, 0x6e6c6a, r());
      if (alongX) wb.box('stone', l - 0.01, 0.42, 0.3, s + l / 2, -0.98, z, { color: c });
      else wb.box('stone', 0.3, 0.42, l - 0.01, z, -0.98, s + l / 2, { color: c });
    }
  };
  const N = STREET, P = PLACE, I = INST;
  // north: before the houses, before the institution's outer bays (from its front), before its steps, to the place
  slab(N.x0, I.x0, N.wallN[1], N.kerbN - 0.3);
  slab(I.x0, -I.terrace.x1 - I.cheek, I.face, N.kerbN - 0.3, 0xe8e0d0);
  slab(-I.terrace.x1 - I.cheek, I.terrace.x1 + I.cheek, I.steps.z0 + I.steps.n * I.steps.run, N.kerbN - 0.3, 0xe8e0d0);
  slab(I.terrace.x1 + I.cheek, I.x1, I.face, N.kerbN - 0.3, 0xe8e0d0);
  slab(I.x1, P.x0, N.wallN[1], N.kerbN - 0.3);
  slab(P.x0, P.kerbX - 0.3, P.wallN[1], N.kerbN - 0.3);
  slab(P.kerbX - 0.3, P.x1 + 8, P.wallN[1], P.kerbN - 0.3);
  // south
  slab(N.x0, P.x0, N.kerbS + 0.3, N.wallS[0]);
  slab(P.x0, P.kerbX - 0.3, N.kerbS + 0.3, P.wallS[0]);
  slab(P.kerbX - 0.3, P.x1 + 8, P.kerbS + 0.3, P.wallS[0]);
  // the kerbs
  kerb(N.roadX0, P.kerbX, N.kerbN - 0.15); kerb(N.roadX0, P.kerbX, N.kerbS + 0.15);
  kerb(P.kerbN, N.kerbN, P.kerbX - 0.15, false); kerb(N.kerbS, P.kerbS, P.kerbX - 0.15, false);
  kerb(P.kerbX, P.x1 + 8, P.kerbN - 0.15); kerb(P.kerbX, P.x1 + 8, P.kerbS + 0.15);
  // the gutters: a wet strip along each kerb, puddles in the hollows of the setts
  for (const [z, s] of [[N.kerbN + 0.22, 1], [N.kerbS - 0.22, -1]]) {
    for (let x = N.roadX0 + 1; x < P.kerbX - 1; x += 1.5 + r() * 4) {
      const w = 0.8 + r() * 2.8, d = 0.25 + r() * 0.3;
      wb.add('wet', new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(w / 2, 1, d / 2), { x, y: gy(x, z) + 0.012, z: z + s * (d / 2 - 0.12) }, { color: 0x3a3c44, lod: 'near' });
    }
  }
  for (let i = 0; i < 40; i++) {
    const x = N.roadX0 + 4 + r() * (P.kerbX - N.roadX0 - 6), z = N.kerbN + 1.2 + r() * 7.6, w = 0.5 + r() * 1.8;
    wb.add('wet', new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(w / 2, 1, (0.3 + r() * 0.6) * w / 2), { x, y: gy(x, z) + 0.01, z, ry: r() * 3 }, { color: 0x34363e, lod: 'near' });
  }
  for (let i = 0; i < 26; i++) {
    const x = -55 + r() * 40, z = MEWS.z0 + 1 + r() * 10, w = 0.6 + r() * 1.6;
    wb.add('wet', new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(w / 2, 1, 0.5 * w / 2), { x, y: gy(x, z) + 0.01, z, ry: r() * 3 }, { color: 0x302e2a, lod: 'near' });
  }
  // dung and straw on the carriageway (not on the swept crossing), oyster shells in the gutter by the tavern
  const dung = [], straw = [];
  for (let i = 0; i < 150; i++) {
    const x = N.roadX0 + 3 + r() * (P.x1 - N.roadX0 - 4), z = N.kerbN + 1 + r() * 8;
    if (Math.abs(x + 2.5) < 1.4) continue;
    if (r() < 0.45) dung.push({ x, y: gy(x, z), z, ry: r() * 6, s: 0.6 + r() * 0.7, color: mixc2(0x4a3a24, 0x6a5430, r()) });
    else straw.push({ x, y: gy(x, z) + 0.005, z, ry: r() * 6, sx: 1, sy: 1, sz: 1, color: mixc2(0xa89058, 0x7a6a40, r()) });
  }
  for (const q of dung) wb.add('plain', lumpGeo(0.09, 3, { sy: 0.45, rough: 0.3 }), q, { color: q.color, lod: 'near' });
  for (const q of straw) wb.add('plain', boxGeo(0.4, 0.006, 0.025, 1), q, { color: q.color, lod: 'near' });
  const shells = [];
  for (let i = 0; i < 24; i++) { const x = -48 + r() * 6, z = N.kerbS - 0.3 - r() * 0.4; shells.push({ x, y: gy(x, z) + 0.01, z, ry: r() * 6, s: 0.8 + r() * 0.4, color: 0xd8d4c8 }); }
  for (const q of shells) wb.add('plain', lumpGeo(0.05, 9, { sy: 0.3, rough: 0.2 }), q, { color: q.color, lod: 'near' });
  // coal-hole covers in the pavement before the houses
  for (const q of L.coal) wb.add('iron', cylGeo(0.2, 0.2, 0.02, 12, 1), q, { color: 0x3a3632, lod: 'near' });
}

// ── Street furniture: the waterman's trough and pump at the stand, the watchman's box, posts at the lane's mouth.
function furniture(wb, L, gy, r) {
  // the trough: stone, its water dark; the pump: a fluted iron column with its spout and handle
  {
    const { x, z } = TROUGH, y = Y.pave;
    wb.box('stone', 2.6, 0.82, 0.8, x, y, z, { color: 0x8a8680 });
    wb.box('wet', 2.4, 0.02, 0.6, x, y + 0.72, z, { color: 0x2a3034 });
    const px = x + 1.8, pz = z - 0.1;
    wb.add('iron', flutedShaft(0.13, 0.11, 1.6, 8), { x: px, y, z: pz }, { color: C.ironGreen });
    wb.add('iron', latheGeo([[0.13, 0], [0.16, 0.08], [0.1, 0.18], [0.04, 0.28], [0, 0.3]], 8, 1), { x: px, y: y + 1.6, z: pz }, { color: C.ironGreen });
    wb.rod('iron', [px, y + 0.95, pz], [px - 0.32, y + 0.88, pz], 0.03, { color: C.ironGreen, lod: 'mid' });
    wb.rod('iron', [px, y + 1.35, pz + 0.05], [px + 0.1, y + 1.15, pz + 0.55], 0.022, { color: C.ironGreen, lod: 'mid' });
    for (let k = 0; k < 2; k++) wb.add('timber', latheGeo([[0.15, 0], [0.17, 0.32], [0, 0.32]], 10, 1), { x: x - 0.9 + k * 0.45, y, z: z + 0.65 }, { color: 0x4a3a28, lod: 'near' });
  }
  // the watchman's box: a narrow wooden sentry box, its lantern inside, his rattle on a nail
  {
    const { x, z } = WATCH_BOX, f = localFrame(wb, x, z, Math.PI, Y.pave);
    f.box('timber', 1.1, 2.3, 1.1, 0, 0, 0, { color: 0x3a3226 });
    f.box('timber', 0.7, 1.7, 0.04, 0, 0.3, 0.56, { color: 0x0e0a08 });
    const roofG = new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10, 1, false, -Math.PI / 2, Math.PI);
    roofG.rotateX(Math.PI / 2); roofG.rotateY(Math.PI / 2); roofG.scale(1, 0.4, 1);
    f.add('plain', roofG, 0, 2.3, 0, { color: 0x2a2a26 });
    f.add('glow', boxGeo(0.14, 0.2, 0.14, 1), 0.25, 1.5, 0.45, { color: lin(0xffc070, 1.6) });
    const [wx, wz] = f.toWorld(0.25, 0.6);
    L.halos.push({ x: wx, y: Y.pave + 1.6, z: wz, s: 0.5, k: 0.6 });
  }
  // posts at the lane's mouth: old cannon set muzzle up, a ball in each
  for (const x of [LANE.x0 + 0.7, LANE.x1 - 0.7]) {
    const z = STREET.wallS[0] + 0.4;
    wb.add('iron', latheGeo([[0.17, 0], [0.16, 0.6], [0.14, 0.85], [0.17, 0.9], [0.15, 0.98], [0, 0.98]], 10, 1), { x, y: Y.pave, z }, { color: C.ironBlack });
    wb.add('iron', new THREE.SphereGeometry(0.11, 8, 6), { x, y: Y.pave + 1.0, z }, { color: C.ironBlack, lod: 'mid' });
  }
  // the street's name on the corner by the lane
  { const f = localFrame(wb, LANE.x0 - 2.5, STREET.faceS, Math.PI, 0); f.add('signs', quad(1.6, 0.32, SIGN.plate), 0, 3.0, 0.02, { color: 0xffffff }); }
  // a costermonger's barrow by the grocer's, crates and a barrel outside it
  {
    const f = localFrame(wb, 19, 22.8, Math.PI * 0.95, Y.pave);
    f.box('timber', 1.6, 0.12, 0.9, 0, 0.6, 0, { color: 0x6a5038 });
    for (const s of [-1, 1]) f.add('timber', new THREE.TorusGeometry(0.38, 0.04, 5, 14), s * 0.5, 0.4, 0, { ry: Math.PI / 2, color: 0x4a3a28 });
    for (const s of [-1, 1]) f.rod('timber', [s * 0.35, 0.65, -0.45], [s * 0.35, 0.55, -1.4], 0.03, { color: 0x6a5038 });
    const fruit = [];
    for (let i = 0; i < 40; i++) { const [x, z] = f.toWorld(-0.7 + r() * 1.4, -0.38 + r() * 0.76); fruit.push({ x, y: Y.pave + 0.74 + r() * 0.12, z, s: 0.8 + r() * 0.4, color: r() < 0.5 ? 0xb83a22 : r() < 0.5 ? 0x7a9a3a : 0xd8a038 }); }
    for (const q of fruit) wb.add('plain', new THREE.SphereGeometry(0.045, 6, 4), q, { color: q.color, lod: 'near' });
    f.box('timber', 0.6, 0.4, 0.45, 1.3, 0, 0.6, { color: 0x8a6a48, lod: 'near' });
    f.add('timber', latheGeo([[0.25, 0], [0.3, 0.35], [0.25, 0.7], [0, 0.7]], 12, 1), 1.9, 0, 0.5, { color: 0x5a4028, lod: 'near' });
  }
  void gy;
}

// ── The lane and the mews: brick yard walls with stone copings, a door in each; the mews ranges of
// stables and coach houses round a cobbled court, an arch through the north range from the lane;
// coach-house doors (one open on a carriage and a lantern), stable doors, hay lofts with their
// hoist beams, grooms' windows above; a pump and trough, the dung pit, a cart, hay, buckets.
function laneAndMews(wb, L, gy, r, low) {
  const M = MEWS, LN = LANE;
  // the yard walls along the lane, ivy on them, the houses' backs beyond
  for (const [x, s] of [[LN.walk[0] - 0.25, 1], [LN.walk[1] + 0.25, -1]]) {
    const z0 = STREET.faceS + 0.5, z1 = M.north[0];
    wb.box('stock', 0.5, 3.4, z1 - z0, x, -1.0, (z0 + z1) / 2, { color: 0xc0b098 });
    wb.box('stone', 0.62, 0.12, z1 - z0, x, 2.4, (z0 + z1) / 2, { color: C.portlandDark });
    wb.box('timber', 0.06, 1.9, 0.9, x + s * 0.26, Y.lane, 35, { color: 0x2a3a2a, lod: 'mid' });
    for (let i = 0; i < 14; i++) { const z = z0 + 1 + r() * (z1 - z0 - 2); L.ivy.push({ x: x + s * 0.3, y: Y.lane + 0.3 + r() * 2.2, z, s: 0.8 + r() * 0.8 }); }
  }
  // the court's ranges: each a front with its openings; brick, slated, chimneys
  const range = (x0, x1, zf, out, kinds) => {
    // out: +1 if the front faces +z (the north range), -1 if -z; the range's body goes the other way
    const W = x1 - x0, xc = (x0 + x1) / 2, f = localFrame(wb, xc, zf, out > 0 ? 0 : Math.PI, Y.mews);
    const D = 5.0, H = 6.6;
    const holes = [];
    let x = -W / 2 + 1.0;
    const items = [];
    while (x < W / 2 - 2.6) {
      const kind = kinds[Math.floor(r() * kinds.length)];
      const w = kind === 'coach' ? 2.7 : 1.3;
      if (x + w > W / 2 - 0.8) break;
      holes.push({ x: x + w / 2, y: 0, w, h: kind === 'coach' ? 3.0 : 2.3, arch: kind === 'coach' });
      holes.push({ x: x + w / 2, y: 3.9, w: kind === 'coach' ? 1.3 : 0.9, h: kind === 'coach' ? 1.5 : 1.2 });
      items.push({ kind, x: x + w / 2, w });
      x += w + 0.9 + r() * 0.8;
    }
    f.add('stock', facadeGeo(W, -0.3, H, holes, 0.3, 1.8), 0, 0, 0, { color: 0xc8b8a0 });
    f.box('stock', W, H + 0.3, D - 0.3, 0, -0.3, -0.3 - (D - 0.3) / 2, { color: 0xb8a890 });
    f.box('stone', W, 0.14, 0.3, 0, H - 0.14, 0.05, { color: C.portlandDark, lod: 'mid' });
    const tilt = 0.62, sl = (D / 2 + 0.4) / Math.cos(tilt);
    for (const s of [1, -1]) f.add('slate', boxGeo(W + 0.3, 0.1, sl, 2.0), 0, H + Math.tan(tilt) * D / 4, -D / 2 + s * D / 4, { rx: s * tilt, color: 0xd8d4dc });
    for (let k = 0; k < Math.floor(W / 9); k++) {
      const cx = -W / 2 + 4 + k * 9 + r() * 2, ch = H + 2.6;
      f.box('stock', 0.9, ch - H + 1.4, 0.7, cx, H - 1.4, -D / 2, { color: 0xa89880 });
      for (let p = 0; p < 2; p++) { const [wx, wz] = f.toWorld(cx - 0.2 + p * 0.4, -D / 2); L.pots.push({ x: wx, y: Y.mews + ch, z: wz, kind: p, s: 0.8, color: C.pot }); }
      if (r() < 0.5) { const [wx, wz] = f.toWorld(cx, -D / 2); L.smoke.push({ x: wx, y: Y.mews + ch + 0.9, z: wz, s: 0.6 }); }
    }
    for (const it of items) {
      if (it.kind === 'coach') {
        const open = r() < 0.5;
        if (open) {
          f.add('panes', quad(it.w, 3.0 - it.w / 2 + it.w / 2, CELL.coachHouse), it.x, 0, -0.29, { color: lin(0xffffff, 1.2) });
          for (const s of [-1, 1]) f.box('timber', it.w / 2, 2.9, 0.06, it.x + s * (it.w * 0.75 + 0.06), 0, 0.04, { color: 0x3a4a3a });
          const [wx, wz] = f.toWorld(it.x, 1.2);
          L.pools.push({ x: wx, z: wz, r: 3.6, k: 0.75 });
          const [hx, hz] = f.toWorld(it.x, 0.2);
          L.halos.push({ x: hx, y: Y.mews + 2.6, z: hz, s: 0.8, k: 0.5 });
        } else {
          for (const s of [-1, 1]) {
            f.box('timber', it.w / 2 - 0.02, 2.95, 0.07, it.x + s * it.w / 4, 0, -0.22, { color: mixc2(0x3a4a3a, 0x4a3a2a, r()) });
            for (let b = 0; b < 3; b++) f.box('timber', it.w / 2 - 0.1, 0.1, 0.03, it.x + s * it.w / 4, 0.4 + b * 1.0, -0.17, { color: 0x2a2a22, lod: 'near' });
          }
        }
      } else {
        // a stable door in two halves, the top open, a horse looking out
        f.add('panes', quad(it.w, 2.3, CELL.stable), it.x, 0, -0.29, { color: lin(0xffffff, 1) });
        f.box('timber', it.w - 0.04, 1.25, 0.07, it.x, 0, -0.18, { color: 0x4a3a26 });
        f.box('timber', 0.07, 1.1, it.w - 0.04, it.x - it.w / 2 + 0.06, 1.2, 0.4, { color: 0x4a3a26 });
        if (r() < 0.6) {
          const [wx, wz] = f.toWorld(it.x, -0.05);
          L.horseHeads.push({ x: wx, y: Y.mews + 1.1, z: wz, ry: (out > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.4, color: [0x5a3420, 0x2a201a, 0x8a8478, 0x7a4426][Math.floor(r() * 4)] });
        }
      }
      // the loft door or window over it; a hoist beam over the loft doors
      const lit = r() < 0.6;
      f.add('panes', quad(it.kind === 'coach' ? 1.3 : 0.9, it.kind === 'coach' ? 1.5 : 1.2, it.kind === 'coach' ? CELL.stable : lit ? CELL.dormerLit : CELL.dormerDark), it.x, 3.9, -0.2, { color: lin(0xffffff, lit ? 1.4 : 0.9) });
      if (it.kind === 'coach') {
        f.box('timber', 0.16, 0.16, 1.2, it.x, 5.7, 0.4, { color: 0x4a3a28, lod: 'mid' });
        f.rod('timber', [it.x, 5.65, 0.9], [it.x, 4.4, 0.9], 0.012, { color: 0x8a7a5a, lod: 'near' });
        f.add('plain', heapGeo(0.5, 0.3, 0.25, 4, 1), it.x, 3.9, -0.12, { color: 0x8a7a48, lod: 'near' }); // hay in the loft door
      }
    }
    L.grime.push({ f, x: 0, y: -0.3, z: 0.012, w: W, h: 1.2, cell: GRIME.foot });
    return f;
  };
  range(M.west[0], M.arch[0], M.north[1], 1, ['coach', 'stable', 'stable']);
  range(M.arch[1], M.east[1], M.north[1], 1, ['coach', 'stable']);
  range(M.west[0], M.east[1], M.south[0], -1, ['coach', 'coach', 'stable']);
  // the west and east ends: plain brick with a door and a window, turned to face the court
  for (const [x, ry] of [[M.west[1], Math.PI / 2], [M.east[0], -Math.PI / 2]]) {
    const f = localFrame(wb, x, (M.north[1] + M.south[0]) / 2, ry, Y.mews), W = M.south[0] - M.north[1];
    f.add('stock', facadeGeo(W, -0.3, 6.6, [{ x: -2, y: 0, w: 1.1, h: 2.2 }, { x: 2.5, y: 3.8, w: 1.0, h: 1.3 }, { x: -2, y: 3.8, w: 1.0, h: 1.3 }], 0.3, 1.8), 0, 0, 0, { color: 0xc0b098 });
    f.box('stock', W, 6.9, 5.4, 0, -0.3, -3.0, { color: 0xb0a088 });
    f.box('timber', 1.06, 2.15, 0.06, -2, 0, -0.2, { color: 0x3a2a1a });
    f.add('panes', quad(1.0, 1.3, CELL.sashLit[2]), 2.5, 3.8, -0.2, { color: lin(0xffffff, 1.4) });
    f.add('panes', quad(1.0, 1.3, CELL.sashDark[1]), -2, 3.8, -0.2, { color: lin(0xffffff, 0.9) });
    for (const s of [1, -1]) f.add('slate', boxGeo(W + 0.3, 0.1, 3.6, 2.0), 0, 6.6 + 1.0, -2.7 + s * 1.35, { rx: s * 0.62, color: 0xd8d4dc });
  }
  // the arch: its passage, the keystone, the lantern over it on the court side; the lane's face of the north range
  {
    const a0 = M.arch[0], a1 = M.arch[1], ax = (a0 + a1) / 2, aw = a1 - a0, ar = aw / 2;
    const fC = localFrame(wb, ax, M.north[1], 0, Y.mews), fL = localFrame(wb, ax, M.north[0], Math.PI, Y.lane - 0.06);
    for (const fr of [fC, fL]) {
      fr.add('stock', facadeGeo(aw, -0.3, 6.6, [{ x: 0, y: 0, w: aw, h: 3.5, arch: true }], 0.3, 1.8), 0, 0, 0, { color: 0xc0b098 });
      fr.box('stone', 0.5, 0.7, 0.36, 0, 3.0, 0.02, { color: C.portland, lod: 'mid' });
    }
    // the north range's back to the lane: a lit window or two in its brick
    for (const [x0, x1] of [[M.west[0], a0], [a1, M.east[1]]]) {
      const W = x1 - x0, f = localFrame(wb, (x0 + x1) / 2, M.north[0] - 0.01, Math.PI, Y.lane - 0.06);
      if (W > 4) f.add('panes', quad(0.9, 1.2, CELL.dormerLit), (r() - 0.5) * (W - 3), 3.9, 0, { color: lin(0xffffff, 1.3) });
    }
    const soffit = new THREE.CylinderGeometry(ar, ar, M.north[1] - M.north[0] - 0.6, 12, 1, true, -Math.PI / 2, Math.PI);
    soffit.rotateX(-Math.PI / 2);
    wb.add('stock', doubleSided(soffit), { x: ax, y: Y.mews + 3.5 - ar, z: (M.north[0] + M.north[1]) / 2 }, { color: 0x9a8a74 });
    for (const s of [-1, 1]) wb.box('stock', 0.3, 3.5 - ar, M.north[1] - M.north[0] - 0.6, ax + s * (ar + 0.15), Y.mews, (M.north[0] + M.north[1]) / 2, { color: 0x9a8a74 });
    // lanterns on brackets: over the arch in the court, by a coach house
    for (const [x, z, s] of [[ax, M.north[1] + 0.5, 1], [-24, M.south[0] - 0.5, -1], [-50, M.south[0] - 0.5, -1]]) {
      wb.rod('iron', [x, Y.mews + 4.4, z - s * 0.45], [x, Y.mews + 4.4, z], 0.02, { color: C.ironBlack });
      wb.add('glow', new THREE.CylinderGeometry(0.15, 0.11, 0.36, 6, 1), { x, y: Y.mews + 4.05, z }, { color: lin(0xffd090, 1.7) });
      wb.add('iron', cylGeo(0.02, 0.2, 0.16, 6, 1), { x, y: Y.mews + 4.3, z }, { color: C.ironBlack });
      L.halos.push({ x, y: Y.mews + 4.05, z, s: 0.9, k: 0.85 });
      L.lamps.push({ x, y: Y.mews + 4.05, z, color: 0xffc080, power: 140, range: 14, flicker: 0.04 });
      L.pools.push({ x, z: z + s * 1.5, r: 5, k: 0.6 });
    }
  }
  // in the court: the pump and trough, the dung pit, a cart with its shafts down, hay, buckets, a barrow
  {
    const y = Y.mews;
    wb.box('stone', 2.4, 0.75, 0.8, -30, y, 47.2, { color: 0x8a8680 });
    wb.box('wet', 2.2, 0.02, 0.6, -30, y + 0.66, 47.2, { color: 0x2a3034 });
    wb.add('iron', flutedShaft(0.12, 0.1, 1.5, 8), { x: -28.4, y, z: 46.75 }, { color: C.ironGreen });
    wb.add('iron', latheGeo([[0.12, 0], [0.15, 0.08], [0.06, 0.2], [0, 0.24]], 8, 1), { x: -28.4, y: y + 1.5, z: 46.75 }, { color: C.ironGreen });
    wb.rod('iron', [-28.4, y + 0.95, 46.75], [-28.8, y + 0.85, 46.95], 0.03, { color: C.ironGreen, lod: 'mid' });
    wb.rod('iron', [-28.4, y + 1.3, 46.75], [-27.9, y + 1.0, 47.0], 0.022, { color: C.ironGreen, lod: 'mid' });
    // the dung pit: low brick walls, the heap in it, steaming a little
    wb.box('stock', 2.2, 1.2, 0.25, -54.8, y, 46.95, { color: 0xa89880 });
    for (const s of [-1, 1]) wb.box('stock', 0.25, 1.2, 3.4, -54.8 + s * 0.98, y, 48.6, { color: 0xa89880 });
    wb.add('plain', heapGeo(0.9, 1.0, 1.4, 5, 1), { x: -54.8, y, z: 48.8 }, { color: 0x4a3a22 });
    // the cart: its bed and sides, two big wheels, the shafts resting on the cobbles
    {
      const f = localFrame(wb, -20.6, 54.4, 0.25 + Math.PI, y);
      f.box('timber', 1.5, 0.12, 2.4, 0, 0.95, 0.4, { color: 0x6a5038 });
      for (const s of [-1, 1]) f.box('timber', 0.06, 0.45, 2.4, s * 0.75, 1.07, 0.4, { color: 0x5a4430 });
      for (const s of [-1, 1]) {
        f.add('timber', new THREE.TorusGeometry(0.78, 0.05, 5, 20), s * 0.85, 0.8, 0.6, { ry: Math.PI / 2, color: 0x4a3626 });
        for (let k = 0; k < 6; k++) f.add('timber', boxGeo(0.04, 1.5, 0.05, 1), s * 0.85, 0.8, 0.6, { rx: (k / 6) * Math.PI, color: 0x5a4430, lod: 'mid' });
        f.rod('timber', [s * 0.55, 0.95, -0.8], [s * 0.45, 0.05, -2.6], 0.045, { color: 0x6a5038 });
      }
      f.add('plain', heapGeo(0.6, 0.4, 1.0, 8, 1), 0, 1.07, 0.4, { color: 0x8a7a50, lod: 'mid' });
    }
    wb.add('plain', heapGeo(1.3, 1.1, 0.7, 3, 1), { x: -46, y, z: 47.2 }, { color: 0xb8a064 });
    for (const [x, z] of [[-31.6, 48.1], [-28.9, 48.0], [-44.2, 48.2]]) wb.add('timber', latheGeo([[0.14, 0], [0.17, 0.3], [0, 0.3]], 10, 1), { x, y, z }, { color: 0x5a4632, lod: 'near' });
    // a saddle on its stand, harness on pegs by a stable door
    wb.box('timber', 0.1, 0.9, 0.5, -42, y, 46.4, { color: 0x4a3a28, lod: 'near' });
    wb.add('plain', new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1.3), { x: -42, y: y + 0.92, z: 46.4 }, { color: 0x5a3018, lod: 'near' });
  }
  void low; void gy;
}

// ── Horses and carriages. Each is built of coloured pieces (the plain material, vertex colours), as a
// list of {g, anim} so the cab's horse can walk and its wheels turn in the vertex shader.
// anim: [part (0 still, 1-4 legs, 5 wheel, 6 head and neck), pivot y, pivot z, phase or wheel radius].
function piece(g, hex, anim = [0, 0, 0, 0]) {
  g = g.index ? g.toNonIndexed() : g;
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, c = lin(hex), col = new Float32Array(n * 3), an = new Float32Array(n * 4);
  const am = anim ?? [0, 0, 0, 0];
  for (let i = 0; i < n; i++) { col.set(c, i * 3); an.set(am, i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('anim', new THREE.BufferAttribute(an, 4));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
/** Merge pieces made by piece() into one geometry (position, normal, uv, color, anim). */
function mergePieces(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const A = { position: 3, normal: 3, uv: 2, color: 3, anim: 4 }, out = new THREE.BufferGeometry();
  for (const [k, size] of Object.entries(A)) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const g of list) { arr.set(g.attributes[k].array, o * size); o += g.attributes.position.count; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  for (const g of list) g.dispose();
  out.computeBoundingSphere();
  return out;
}
const rodGeo = (a, b, r0, r1 = r0, seg = 7) => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
};
/**
 * A horse standing at (x, 0, z) facing -z, about 1.6 m at the withers: barrel, chest, neck, head with
 * blinkers, mane, tail, four legs in two parts with hooves, the harness (collar, saddle pad, girth,
 * breeching), in the colours given. headDown lowers the head (to a nosebag). anim: whether to tag the legs.
 */
function horse(x, z, coat, { headDown = false, anim = false, legsDark = true, nosebag = false } = {}) {
  const P = [], leather = 0x1a1410, legC = legsDark ? mixc2(coat, 0x141210, 0.6) : coat;
  const t = (g, hex, a) => P.push(piece(g.translate(x, 0, z), hex, a ? [a[0], a[1], a[2] + z, a[3]] : [0, 0, 0, 0]));
  t(new THREE.SphereGeometry(0.5, 14, 10).scale(0.8, 0.9, 1.9).translate(0, 1.3, 0.05), coat);
  t(new THREE.SphereGeometry(0.42, 10, 8).scale(0.9, 1.0, 1.0).translate(0, 1.36, -0.66), coat);
  t(new THREE.SphereGeometry(0.42, 10, 8).scale(0.95, 0.95, 0.9).translate(0, 1.32, 0.78), coat);
  const hd = headDown ? -0.7 : 0, ha = anim ? [6, 1.45, -0.8, 0] : null;
  t(rodGeo([0, 1.5, -0.85], [0, 2.02 + hd * 0.6, -1.35 - (headDown ? 0.2 : 0)], 0.26, 0.15, 9), coat, ha);
  t(rodGeo([0, 2.08 + hd * 0.6, -1.36 - (headDown ? 0.2 : 0)], [0, 1.72 + hd, -1.86 - (headDown ? 0.05 : 0)], 0.13, 0.085, 8), coat, ha);
  for (const s of [-1, 1]) t(new THREE.ConeGeometry(0.035, 0.14, 4).translate(s * 0.06, 2.2 + hd * 0.6, -1.36 - (headDown ? 0.2 : 0)), coat, ha);
  t(new THREE.BoxGeometry(0.05, 0.12, 0.6).rotateX(-0.85).translate(0, 1.95 + hd * 0.5, -1.12), mixc2(coat, 0x0a0806, 0.6), ha);
  for (const s of [-1, 1]) t(new THREE.BoxGeometry(0.02, 0.09, 0.09).translate(s * 0.11, 1.98 + hd * 0.8, -1.52), leather, ha);
  if (nosebag) t(new THREE.CylinderGeometry(0.13, 0.11, 0.26, 8).translate(0, 1.66 + hd, -1.88), 0x8a7a5a, ha);
  // the tail, the legs and hooves
  t(rodGeo([0, 1.45, 1.1], [0, 0.6, 1.3], 0.07, 0.03), mixc2(coat, 0x0a0806, 0.6));
  for (const [i, lx, lz, ph] of [[1, -0.2, -0.62, 0], [2, 0.2, -0.62, Math.PI], [3, -0.2, 0.72, Math.PI * 1.5], [4, 0.2, 0.72, Math.PI * 0.5]]) {
    const a = anim ? [i, 1.15, lz, ph] : null;
    t(rodGeo([lx, 1.15, lz], [lx, 0.55, lz + (lz > 0 ? 0.08 : 0)], 0.1, 0.06), coat, a);
    t(rodGeo([lx, 0.55, lz + (lz > 0 ? 0.08 : 0)], [lx, 0.09, lz], 0.05, 0.045), legC, a);
    t(new THREE.CylinderGeometry(0.06, 0.075, 0.09, 8).translate(lx, 0.045, lz - 0.01), 0x1a1612, a);
  }
  // the harness: collar and hames, saddle pad and girth, breeching round the quarters
  t(new THREE.TorusGeometry(0.27, 0.07, 6, 12).scale(0.85, 1.1, 1).rotateX(-0.5).translate(0, 1.55, -0.92), leather, ha);
  t(new THREE.BoxGeometry(0.55, 0.12, 0.42).translate(0, 1.76, -0.2), leather);
  t(new THREE.TorusGeometry(0.43, 0.025, 4, 14).scale(1.0, 1.0, 1).rotateY(Math.PI / 2).translate(0, 1.3, -0.2), leather);
  t(new THREE.TorusGeometry(0.4, 0.03, 4, 14, Math.PI).scale(1.05, 0.6, 1).rotateY(0).rotateX(Math.PI / 2).translate(0, 1.25, 0.95), leather);
  return P;
}
/** A seated driver on a box: a many-caped greatcoat, a low hat, a whip. Pieces at (x, y, z), facing -z. */
function driver(x, y, z, coat = 0x3a3226, anim = false) {
  const P = [], t = (g, hex) => P.push(piece(g.translate(x, y, z), hex, anim ? [7, 0, 0, 0] : undefined));
  t(new THREE.CylinderGeometry(0.17, 0.28, 0.62, 10).translate(0, 0.31, 0), coat);
  t(new THREE.CylinderGeometry(0.2, 0.34, 0.28, 10).translate(0, 0.5, 0), mixc2(coat, 0x000000, 0.2));
  t(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 0.78, -0.01), 0xc89a7a);
  t(new THREE.CylinderGeometry(0.11, 0.1, 0.12, 10).translate(0, 0.9, 0), 0x141210);
  t(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 12).translate(0, 0.85, 0), 0x141210);
  for (const s of [-1, 1]) t(rodGeo([s * 0.2, 0.55, 0], [s * 0.12, 0.3, -0.32], 0.05, 0.045), coat);
  t(rodGeo([0.15, 0.3, -0.35], [0.4, 1.7, -0.9], 0.008), 0x3a2a18);
  for (const s of [-1, 1]) t(rodGeo([s * 0.1, 0.0, 0.0], [s * 0.1, -0.02, -0.4], 0.07), coat);
  return P;
}
/** A wheel: hub, spokes, felloe and iron tyre, in the plane x = 0 about (0, r, 0). */
function wheel(r, hex, n = 12, anim = null) {
  const P = [];
  P.push(piece(new THREE.TorusGeometry(r - 0.03, 0.035, 5, 28).rotateY(Math.PI / 2).translate(0, r, 0), 0x2a2622, anim));
  P.push(piece(new THREE.TorusGeometry(r - 0.075, 0.03, 4, 24).rotateY(Math.PI / 2).translate(0, r, 0), hex, anim));
  P.push(piece(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 10).rotateZ(Math.PI / 2).translate(0, r, 0), hex, anim));
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; P.push(piece(rodGeo([0, r, 0], [0, r + Math.cos(a) * (r - 0.08), Math.sin(a) * (r - 0.08)], 0.018, 0.014, 5), hex, anim)); }
  return P;
}
/**
 * A coach and pair at a stand, facing -z with its pair before it: the hackney's old body on its
 * springs, its wheels, the box with the jarvey asleep under his capes, the lamps lit.
 * kind 'hackney' (shabby, ochre wheels, nosebags) or 'carriage' (glossy black, red wheels, the box empty).
 */
function coach(kind) {
  const P = [], hack = kind === 'hackney', body = hack ? 0x2a3428 : 0x141618, wheelC = hack ? 0x8a6a2a : 0x7a1e16, trim = hack ? 0x6a5a30 : 0xa88a3a;
  const add = (list) => P.push(...list);
  for (const s of [-1, 1]) {
    add(wheel(0.74, wheelC).map((g) => g.translate(s * 0.82, 0, 0.8)));
    add(wheel(0.52, wheelC, 10).map((g) => g.translate(s * 0.74, 0, -1.3)));
  }
  P.push(piece(rodGeo([-0.82, 0.74, 0.8], [0.82, 0.74, 0.8], 0.04), 0x2a2622), piece(rodGeo([-0.74, 0.52, -1.3], [0.74, 0.52, -1.3], 0.04), 0x2a2622));
  P.push(piece(rodGeo([0, 0.7, 0.9], [0, 0.6, -1.4], 0.05), wheelC));
  for (const s of [-1, 1]) P.push(piece(new THREE.TorusGeometry(0.32, 0.03, 4, 12, Math.PI * 1.3).rotateY(Math.PI / 2).translate(s * 0.45, 1.05, 1.0), 0x1a1816));
  // the body: deep, with a curved underside, the roof, doors and windows, a step
  P.push(piece(new THREE.BoxGeometry(1.42, 1.22, 1.6).translate(0, 1.7, 0.05), body));
  P.push(piece(new THREE.CylinderGeometry(0.8, 0.8, 1.42, 12, 1, false, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.1, 0.05), body));
  P.push(piece(new THREE.BoxGeometry(1.52, 0.08, 1.74).translate(0, 2.34, 0.05), mixc2(body, 0x000000, 0.4)));
  for (const s of [-1, 1]) {
    P.push(piece(new THREE.BoxGeometry(0.02, 0.95, 0.78).translate(s * 0.72, 1.7, 0.05), mixc2(body, 0xffffff, 0.06)));
    P.push(piece(new THREE.BoxGeometry(0.02, 0.42, 0.5).translate(s * 0.73, 1.95, 0.05), 0x10141c));
    P.push(piece(new THREE.BoxGeometry(0.025, 0.03, 1.5).translate(s * 0.72, 1.32, 0.05), trim));
    P.push(piece(new THREE.BoxGeometry(0.3, 0.03, 0.22).translate(s * 0.86, 0.72, 0.05), 0x2a2622));
  }
  P.push(piece(new THREE.BoxGeometry(0.9, 0.36, 0.02).translate(0, 1.95, -0.76), 0x10141c));
  // the box: the seat over the fore-carriage, the hammercloth, the footboard
  P.push(piece(new THREE.BoxGeometry(1.1, 0.3, 0.6).translate(0, 1.95, -1.25), body));
  P.push(piece(new THREE.BoxGeometry(1.22, 0.5, 0.7).translate(0, 1.72, -1.25), hack ? 0x4a3a2a : 0x2a3a5a));
  P.push(piece(new THREE.BoxGeometry(1.0, 0.04, 0.5).rotateX(0.5).translate(0, 1.4, -1.7), 0x1a1816));
  if (hack) P.push(...driver(0.15, 2.1, -1.25, 0x4a3e30));
  // the lamps on the box's corners, lit
  for (const s of [-1, 1]) {
    P.push(piece(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 6).translate(s * 0.68, 2.0, -0.95), 0x1a1816));
    P.push(piece(new THREE.BoxGeometry(0.13, 0.2, 0.13).translate(s * 0.68, 2.22, -0.95), 0xffd8a0));
  }
  // the pole between the horses, the pair, the traces and reins
  P.push(piece(rodGeo([0, 0.6, -1.4], [0, 1.0, -4.6], 0.045), wheelC));
  const coats = hack ? [0x5a3a28, 0x3a2a22] : [0x1a1614, 0x1e1a16];
  for (const [i, s] of [-1, 1].entries()) {
    P.push(...horse(s * 0.56, -3.15, coats[i % 2], { headDown: hack && s < 0, nosebag: hack }));
    for (const k of [-0.2, 0.2]) P.push(piece(rodGeo([s * 0.56 + k, 1.3, -3.6], [s * 0.4 + k * 0.6, 0.8, -1.55], 0.012), 0x1a1410));
    P.push(piece(rodGeo([s * 0.56, 1.95, -4.45], [0.1, 2.35, -1.5], 0.006), 0x2a2018));
  }
  return mergePieces(P);
}
/** The cab: a two-wheeled cabriolet with its folding hood, the shafts, one horse walking, the driver on his perch beside the hood. Animated. */
function cabGeo() {
  const P = [];
  for (const s of [-1, 1]) P.push(...wheel(0.82, 0x6a1a12, 14, [5, 0.82, 0, 0.82]).map((g) => g.translate(s * 0.86, 0, 0)));
  P.push(piece(rodGeo([-0.86, 0.82, 0], [0.86, 0.82, 0], 0.035), 0x1a1816));
  P.push(piece(new THREE.BoxGeometry(1.2, 0.5, 1.0).translate(0, 1.15, 0.1), 0x2a2a3a));
  P.push(piece(new THREE.BoxGeometry(1.22, 0.06, 1.05).translate(0, 1.42, 0.1), 0x3a1a14));
  P.push(piece(new THREE.BoxGeometry(1.1, 0.6, 0.12).translate(0, 1.7, 0.55), 0x2a2a3a));
  // the hood: a half shell of black leather over the seat, its hood-sticks
  const hood = new THREE.SphereGeometry(0.72, 14, 8, 0, Math.PI, 0, Math.PI / 2).rotateY(-Math.PI / 2).scale(0.85, 1.0, 1.05);
  P.push(piece(doubleSided(hood).translate(0, 1.5, 0.35), 0x141414));
  P.push(piece(new THREE.BoxGeometry(1.15, 0.5, 0.05).rotateX(0.3).translate(0, 1.32, -0.42), 0x2a2a3a));
  // the shafts out to the horse, the horse, the traces; the driver on his little seat outside the hood
  for (const s of [-1, 1]) P.push(piece(rodGeo([s * 0.55, 1.05, -0.3], [s * 0.36, 1.25, -3.6], 0.035), 0x4a2a1a));
  P.push(...horse(0, -2.6, 0x5a3a26, { anim: true }));
  P.push(...driver(0.78, 1.35, 0.15, 0x2e2a2a));
  P.push(piece(new THREE.BoxGeometry(0.4, 0.06, 0.4).translate(0.78, 1.32, 0.15), 0x2a2420));
  for (const s of [-1, 1]) P.push(piece(new THREE.BoxGeometry(0.1, 0.16, 0.1).translate(s * 0.62, 1.55, -0.45), 0xffd8a0));
  return mergePieces(P);
}
/** The cab's material: the plain one, with the horse's legs walking, its head nodding and the wheels turning. */
function cabMaterial() {
  const u = { uGait: { value: 0 }, uRoll: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  const patch = (sh, normals) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 anim; uniform float uGait, uRoll;
      vec3 rotXc(vec3 p, float py, float pz, float a) { float c = cos(a), s = sin(a); vec3 q = p; q.y = py + (p.y - py) * c - (p.z - pz) * s; q.z = pz + (p.y - py) * s + (p.z - pz) * c; return q; }
      float animA() {
        if (anim.x > 0.5 && anim.x < 4.5) return sin(uGait * 6.2832 + anim.w) * 0.42;
        if (anim.x > 4.5 && anim.x < 5.5) return -uRoll / anim.w;
        if (anim.x > 5.5 && anim.x < 6.5) return sin(uGait * 12.566) * 0.05;
        return 0.0;
      }`);
    if (normals) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(normal);
      { float a = animA(); if (a != 0.0) objectNormal = rotXc(objectNormal, 0.0, 0.0, a); }`);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
      { float a = animA(); if (a != 0.0) transformed = rotXc(transformed, anim.y, anim.z, a);
        if (anim.x > 6.5) transformed.y += abs(sin(uGait * 6.2832)) * 0.02; }`);
  };
  m.onBeforeCompile = (sh) => patch(sh, true);
  m.customProgramCacheKey = () => 'lab1800-cab';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => patch(sh, false);
  depth.customProgramCacheKey = () => 'lab1800-cab-depth';
  m.userData.u = u;
  return { m, depth, u };
}
/** A horse's head and neck looking out over a stable door (for the mews), at the origin facing -z... turned to face out (+z). */
function horseHeadGeo() {
  const P = [];
  P.push(piece(rodGeo([0, 0.2, -0.3], [0, 0.65, 0.25], 0.2, 0.13, 8), 0xffffff));
  P.push(piece(rodGeo([0, 0.7, 0.25], [0, 0.42, 0.72], 0.12, 0.08, 8), 0xffffff));
  for (const s of [-1, 1]) P.push(piece(new THREE.ConeGeometry(0.03, 0.12, 4).translate(s * 0.05, 0.84, 0.22), 0xffffff));
  P.push(piece(new THREE.BoxGeometry(0.04, 0.1, 0.45).rotateX(0.9).translate(0, 0.62, 0.0), 0x404040));
  const g = mergePieces(P);
  g.deleteAttribute('anim');
  return g;
}

// ── Beyond the gates the street runs on: plain terraces drawn simply, lit windows, the lamps' glow,
// ending at a stucco mansion across the far end.
function farStreet(wb, L, r) {
  for (const [face, s] of [[PLACE.faceN, 1], [PLACE.faceS, -1]]) {
    let x = PLACE.x1 + 7;
    while (x < 250) {
      const w = 6 + r() * 2.5, h = 11 + r() * 3.6, f = localFrame(wb, x + w / 2, face, s > 0 ? 0 : Math.PI, 0), stucco = r() < 0.4;
      f.box(stucco ? 'stucco' : 'stock', w, h + 3, 12, 0, -3, -6, { color: stucco ? C.stuccoWarm : 0xe8dcc8 });
      f.box('stone', w, 0.14, 0.4, 0, h - 0.14, 0.05, { color: C.portlandDark });
      f.add('slate', mouldGeo([[-0.4, -0.3], [-1.3, 2.1], [-10.7, 2.1], [-11.6, -0.3]], w, 2.0), 0, h, 0, { color: 0xd0ccd4 });
      for (const [fl, y, hh] of [[0, 0.8, 2.1], [1, 3.9, 2.6], [2, 7.9, 1.8], [3, 10.8, 1.2]]) {
        if (y + hh > h - 0.3) continue;
        for (let b = 0; b < 3; b++) {
          const lit = r() < 0.45, reg = fl === 1 ? (lit ? CELL.tallLit : CELL.tallDark)[b] : (lit ? CELL.sashLit : CELL.sashDark)[b];
          f.add('panes', quad(1.05, hh, reg), (b - 1) * w / 3, y, 0.02, { color: lin(0xffffff, lit ? 1.35 : 0.8) });
        }
      }
      const [wx, wz] = f.toWorld(-w / 2, -5);
      wb.box('stock', 0.9, 2.6, 2.2, wx, h - 0.6, wz, { color: 0xb0a490 });
      for (let k = 0; k < 4; k++) L.pots.push({ x: wx, y: h + 2.0, z: wz - 0.8 + k * 0.5, kind: k, s: 1, color: C.pot });
      if (r() < 0.4) L.smoke.push({ x: wx, y: h + 2.8, z: wz, s: 1 });
      x += w;
    }
  }
  for (let x = 112; x < 245; x += 26) for (const z of [PLACE.kerbN - 0.55, PLACE.kerbS + 0.55]) {
    lampStandard(wb, L, x + (z > 14 ? 13 : 0), Y.pave, z, 3.0, true, false);
  }
  // the mansion across the far end: a stucco front, a portico of four columns, its windows lit
  {
    const f = localFrame(wb, 262, 14, -Math.PI / 2, -0.6), W = 40;
    f.box('stucco', W, 15, 14, 0, -0.5, -7, { color: C.stucco });
    f.add('stucco', mouldGeo(CORNICE(0.6, 0.7), W + 0.4, 2.4), 0, 14.5, 0, { color: C.stucco });
    for (let i = 0; i < 9; i++) for (const [y, hh] of [[1.2, 2.6], [5.4, 3.0], [10, 2.0]]) f.add('panes', quad(1.3, hh, (r() < 0.6 ? CELL.tallLit : CELL.tallDark)[i % 4]), -16 + i * 4, y, 0.02, { color: lin(0xffffff, 1.3) });
    for (const x of [-4.5, -1.5, 1.5, 4.5]) f.add('stucco', cylGeo(0.4, 0.45, 9, 12, 2.4), x, 4.5, 2.2, { color: C.stucco });
    f.box('stucco', 11, 1.2, 3.2, 0, 9, 1.4, { color: C.stucco });
  }
}

// ── Far off: the roofs, chimneys, steeples and a great dome of the town, as silhouettes in the haze.
function farTown(wb, r, haze) {
  const geos = [];
  const box = (x, z, w, h, d, y = -1) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); geos.push(g); };
  const blocks = (cx, cz, along, n, dist) => {
    for (let i = 0; i < n; i++) {
      const t = (i / n - 0.5) * along, x = cx + (Math.abs(cz) > Math.abs(cx) ? t : 0), z = cz + (Math.abs(cz) > Math.abs(cx) ? 0 : t);
      const w = 7 + r() * 8, h = 12 + r() * 7;
      box(x, z, w, h, 10 + r() * 6);
      for (let k = 0; k < 2; k++) box(x - w / 2 + r() * w, z + (r() - 0.5) * 6, 1.0, h + 2 + r() * 2.5, 2.4, 0);
      void dist;
    }
  };
  for (const [cz, d] of [[-45, 1], [-90, 2], [-160, 3]]) blocks(0, cz, 520, Math.round(60 / d), d);
  for (const [cz, d] of [[75, 1], [120, 2], [200, 3]]) blocks(0, cz, 520, Math.round(60 / d), d);
  for (const [cx, d] of [[-200, 1], [320, 1]]) blocks(cx, 14, 260, 30, d);
  // steeples and towers about the town, and far off in the east a great dome with its lantern
  const spire = (x, z, h, w) => {
    box(x, z, w, h * 0.55, w);
    box(x, z, w * 0.8, h * 0.12, w * 0.8, h * 0.55 - 1);
    const c = new THREE.ConeGeometry(w * 0.42, h * 0.38, 8); c.translate(x, h * 0.62 + h * 0.19, z); geos.push(c);
  };
  spire(-260, -180, 58, 6); spire(180, -240, 52, 5.5); spire(420, 160, 62, 6); spire(-380, 240, 48, 5); spire(80, 320, 55, 5.5); spire(-120, -420, 70, 7);
  {
    const x = 760, z = -60;
    box(x, z, 70, 28, 40); box(x, z, 34, 14, 34, 26);
    const dome = new THREE.SphereGeometry(16, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 1.15, 1); dome.translate(x, 40, z); geos.push(dome);
    box(x, z, 5, 10, 5, 58);
    const c = new THREE.ConeGeometry(2.4, 6, 8); c.translate(x, 71, z); geos.push(c);
    spire(x - 70, z + 40, 70, 6); spire(x + 60, z - 30, 66, 6);
  }
  const g = mergeAllGeo(geos);
  // coloured as silhouettes: dark slate near, melting into the dusk haze far off; a little lighter at the tops toward the west
  const p = g.attributes.position, col = new Float32Array(p.count * 3), dk = lin(0x1c1e2a), hz = lin(haze);
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i), p.getZ(i) - 14), f = 1 - Math.exp(-((d * 0.0028) ** 2)) * 0.95, up = Math.min(1, Math.max(0, p.getY(i) / 60));
    for (let c = 0; c < 3; c++) col[i * 3 + c] = (dk[c] * (1 + up * 0.3)) * (1 - f) + hz[c] * f * 0.92;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  wb.add('glow', g, {}, {});
  // a scatter of lit windows in the far roofs
  const win = [];
  for (let i = 0; i < 260; i++) {
    const side = r(), x = (r() - 0.5) * 500, z = side < 0.5 ? -45 - r() * 120 : 75 + r() * 130, y = 2 + r() * 12;
    const q = new THREE.PlaneGeometry(0.9, 1.3); if (z > 0) q.rotateY(Math.PI); q.translate(x, y, z + (z < 0 ? 8 : -8));
    const d = Math.hypot(x, z - 14), f = 1 - Math.exp(-((d * 0.0028) ** 2)), c = lin(0xffb060, 1.4 * (1 - f * 0.85));
    const cc = new Float32Array(q.attributes.position.count * 3); for (let k = 0; k < cc.length; k += 3) cc.set(c, k);
    q.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    win.push(q);
  }
  const wg = mergeAllGeoColour(win);
  wb.add('glow', wg, {}, { lod: 'far' });
}
function mergeAllGeoColour(list) {
  const cols = list.map((g) => (g.index ? g.toNonIndexed() : g).attributes.color.array);
  const g = mergeAllGeo(list.map((q) => (q.index ? q.toNonIndexed() : q)));
  const all = new Float32Array(g.attributes.position.count * 3);
  let o = 0; for (const c of cols) { all.set(c, o); o += c.length; }
  g.setAttribute('color', new THREE.BufferAttribute(all, 3));
  return g;
}

// ── The dusk sky: the afterglow low in the west where the sun has just gone, rose and violet above
// it, deepening to blue overhead; in the east the earth's shadow rising, the pink band above it;
// streaks of cloud lit from beneath in the west; Venus, a young moon, the first stars.
function duskSky(sky, L) {
  const old = sky.material;
  const sunXZ = new THREE.Vector2(-L.sun.dir[0], -L.sun.dir[2]).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(sunXZ.x, -0.035, sunXZ.y).normalize() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec3 vDir;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y, toSun = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5; // 1 toward the sunset, 0 opposite
        float hp = max(h, 0.0);
        vec3 zen = vec3(0.045, 0.06, 0.17), mid = vec3(0.17, 0.15, 0.32), roseW = vec3(0.85, 0.42, 0.3), glow = vec3(1.25, 0.62, 0.26);
        vec3 eastLow = vec3(0.16, 0.17, 0.3), belt = vec3(0.42, 0.28, 0.36);
        // the west: gold at the horizon, rose, then violet; the east: the earth's shadow under a pink band
        vec3 west = mix(glow, roseW, smoothstep(0.0, 0.08, hp));
        west = mix(west, mid, smoothstep(0.06, 0.32, hp));
        vec3 east = mix(eastLow, belt, smoothstep(0.02, 0.09, hp) * (1.0 - smoothstep(0.1, 0.24, hp)));
        east = mix(east, mid * 0.8, smoothstep(0.18, 0.4, hp));
        vec3 c = mix(east, west, pow(toSun, 2.2));
        c = mix(c, zen, smoothstep(0.3, 0.95, hp));
        // the bright afterglow round where the sun went down
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.55, 0.25) * (pow(s, 24.0) * 0.6 + pow(s, 5.0) * 0.18) * (1.0 - smoothstep(0.0, 0.35, hp));
        // long streaks of cloud, lit from below in the west, dark against the glow higher up
        if (h > 0.01) {
          vec2 q = d.xz / (h + 0.12);
          float n = n2(q * vec2(0.9, 4.0) + vec2(uTime * 0.003, 0.0)) * 0.65 + n2(q * vec2(2.1, 9.0) + 7.0) * 0.35;
          float cl = smoothstep(0.58, 0.85, n) * smoothstep(0.02, 0.1, h) * (1.0 - smoothstep(0.35, 0.7, h));
          vec3 lit = mix(vec3(0.24, 0.17, 0.26), vec3(1.15, 0.5, 0.36), pow(toSun, 3.0) * (1.0 - smoothstep(0.05, 0.3, h)));
          c = mix(c, lit, cl * 0.8);
        }
        // the earth's shadow below the horizon line (seen only past the roofs), the smoke over the town low down
        if (h < 0.0) c = mix(c, vec3(0.16, 0.13, 0.15), smoothstep(0.0, -0.1, h));
        c = mix(c, vec3(0.36, 0.28, 0.3), exp(-max(h, 0.0) * 40.0) * 0.35 * (1.0 - toSun * 0.5));
        // Venus over the afterglow, a young moon above it, the first stars in the east and overhead
        vec3 ven = normalize(vec3(uSun.x * 0.92 + 0.12, 0.2, uSun.z * 0.92 - 0.25));
        c += vec3(1.0, 0.97, 0.9) * smoothstep(0.99996, 1.0, dot(d, ven)) * 3.0;
        vec3 moon = normalize(vec3(uSun.x * 0.85 - 0.2, 0.3, uSun.z * 0.85 + 0.36));
        float md = dot(d, moon);
        if (md > 0.9998) {
          // a young moon: a thin lit limb toward where the sun went down, the earthshine faint on the rest
          float inner = dot(d, normalize(moon + normalize(vec3(-uSun.x, -0.25, -uSun.z)) * 0.006));
          float crescent = smoothstep(0.99984, 0.99988, md) * (1.0 - smoothstep(0.99984, 0.99988, inner));
          c = mix(c, vec3(1.2, 1.12, 0.95), crescent);
          c += vec3(0.03, 0.03, 0.045) * smoothstep(0.99984, 0.99988, md);
        }
        vec2 sp = floor(d.xz / (h + 0.4) * 260.0);
        float st = step(0.9965, h1(sp)) * smoothstep(0.25, 0.7, h) * (1.0 - toSun * 0.85);
        c += vec3(0.8, 0.85, 1.0) * st * (0.5 + 0.5 * sin(uTime * 2.0 + h1(sp + 3.0) * 40.0));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky.material = mat;
  sky.userData.time = mat.uniforms.uTime;
  old.dispose();
}

// ── The gas light in the air and on the ground: a soft halo round each lit lantern (additive, facing the
// camera), the pools of warm light on the pavements and setts under the lamps (and from shop windows),
// the pools fading out near the walker where the real lights take over.
function glowMeshes(L, gy, surfaceY) {
  const halo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.62, 0.28) } },
    vertexShader: `attribute vec2 hk; varying vec2 vUv; varying float vK;
      void main() {
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float dist = -c.z, s = hk.x * (1.0 + clamp(dist / 60.0, 0.0, 1.5));
        c.xy += position.xy * s;
        vUv = position.xy; vK = hk.y * exp(-dist * 0.006);
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vUv; varying float vK;
      void main() { float r = length(vUv); float a = exp(-r * r * 9.0) * 0.55 + exp(-r * r * 60.0) * 0.8; gl_FragColor = vec4(uColor * a * vK, 1.0); }`,
  });
  const hq = new THREE.PlaneGeometry(2, 2), hk = new Float32Array(L.halos.length * 2);
  L.halos.forEach((h, i) => { hk[i * 2] = 0.7 * (h.s ?? 1); hk[i * 2 + 1] = h.k ?? 1; });
  hq.setAttribute('hk', new THREE.InstancedBufferAttribute(hk, 2));
  const halos = new THREE.InstancedMesh(hq, halo, Math.max(1, L.halos.length));
  const m = new THREE.Matrix4();
  L.halos.forEach((h, i) => halos.setMatrixAt(i, m.makeTranslation(h.x, h.y, h.z)));
  halos.count = L.halos.length;
  halos.frustumCulled = false; halos.renderOrder = 6; halos.name = 'lab1800-halos'; halos.userData.noShadow = true;
  // the pools: a small grid draped over the ground (or the pavement's top) under each lamp, merged
  const pos = [], pc = [], idx = [];
  const all = [...L.pools.map((p) => ({ ...p, lamp: 1 })), ...L.spill.filter((s) => s.y < 3.2).map((s) => ({ x: s.x, z: s.z + 0, r: s.shop ? 3.2 : 2.4, k: s.shop ? 0.5 : 0.32, lamp: 0 }))];
  for (const p of all) {
    const N = 8, base = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = p.x + (i / N - 0.5) * 2 * p.r, z = p.z + (j / N - 0.5) * 2 * p.r;
      pos.push(x, surfaceY(x, z) + 0.025, z);
      pc.push(p.x, p.z, p.r, p.k * (p.lamp ? 1 : -1));
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pg.setAttribute('pool', new THREE.Float32BufferAttribute(pc, 4));
  pg.setIndex(idx);
  const poolMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.56, 0.22) } },
    vertexShader: `attribute vec4 pool; varying vec2 vD; varying float vK; varying float vCam;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vD = (w.xz - pool.xy) / pool.z; vK = pool.w; vCam = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vD; varying float vK; varying float vCam;
      void main() {
        float r2 = dot(vD, vD); if (r2 > 1.0) discard;
        float a = pow(1.0 - r2, 2.2) * abs(vK);
        if (vK > 0.0) a *= smoothstep(22.0, 42.0, vCam) * 0.55 + 0.04;
        a *= exp(-vCam * 0.004);
        gl_FragColor = vec4(uColor * a * 0.5, 1.0);
      }`,
  });
  const pools = new THREE.Mesh(pg, poolMat);
  pools.frustumCulled = false; pools.renderOrder = 3; pools.name = 'lab1800-pools'; pools.userData.noShadow = true;
  void gy;
  return { meshes: [halos, pools], dispose() { hq.dispose(); halo.dispose(); pg.dispose(); poolMat.dispose(); } };
}

/** Chimney smoke: soft wisps rising and drifting east from the stacks where fires are lit for the evening. */
function smokeMesh(L) {
  const time = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `attribute float seed; varying vec2 vUv; varying float vSeed;
      #include <fog_pars_vertex>
      void main() {
        vec4 base = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        vec3 camR = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 p = base.xyz + camR * position.x * s * (0.6 + position.y * 0.12) + vec3(position.y * position.y * 0.18, position.y * s, 0.0);
        vUv = vec2(position.x + 0.5, position.y / 7.0); vSeed = seed;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vSeed;
      #include <common>
      #include <fog_pars_fragment>
      float hS(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float nS(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hS(i), hS(i + vec2(1, 0)), f.x), mix(hS(i + vec2(0, 1)), hS(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = vec2(vUv.x * 3.0, vUv.y * 6.0 - uTime * 0.35 + vSeed * 10.0);
        float n = nS(q) * 0.6 + nS(q * 2.3 + 4.0) * 0.4;
        float edge = 1.0 - smoothstep(0.2, 0.5, abs(vUv.x - 0.5 + (n - 0.5) * 0.25));
        float a = edge * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y)) * smoothstep(0.35, 0.75, n) * 0.32;
        gl_FragColor = vec4(mix(vec3(0.17, 0.16, 0.19), vec3(0.3, 0.26, 0.29), vUv.y), a * 0.7);
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uTime = time;
  const g = new THREE.PlaneGeometry(1, 7, 1, 8); g.translate(0, 3.5, 0);
  const n = L.smoke.length, seed = new Float32Array(Math.max(1, n));
  for (let i = 0; i < n; i++) seed[i] = (i * 0.618) % 1;
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 1));
  const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, n));
  const m = new THREE.Matrix4();
  L.smoke.forEach((s, i) => mesh.setMatrixAt(i, m.makeScale(1.4 * (s.s ?? 1), 1.4 * (s.s ?? 1), 1.4 * (s.s ?? 1)).setPosition(s.x, s.y, s.z)));
  mesh.count = n;
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'lab1800-smoke'; mesh.userData.noShadow = true;
  return { mesh, time, dispose() { g.dispose(); mat.dispose(); } };
}

// (The people's cut, 1826: world-kit/costumes.js, coat1826, gown1826, work1826 and maid1826.)
const FIGURES_1826 = figuresFor('lab1800');

// ── The world, put together.
export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low';
  const W = room.world, G = W.ground, B = W.bounds;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1826);
  const mats = ownMaterials(roomMaterials(['setts', 'yorkstone', 'stucco', 'stock', 'slate', 'stone', 'timber', 'iron', 'foliage', 'glow']));
  const wb = createWorldBuilder(mats, { quality });
  const L = { bars: [], pots: [], coal: [], balusters: [], dentils: [], halos: [], pools: [], lamps: [], smoke: [], grime: [], spill: [], flowers: [], ivy: [], horseHeads: [] };

  // the ground: granite setts; dung-brown down the carriageway's middle, dark and wet in the gutters,
  // the crossing swept clean before the institution, the mews dark with muck
  {
    const paint = (x, y, z) => {
      const n = Math.sin(x * 0.37 + z * 0.21) * 0.5 + Math.sin(x * 0.09 - z * 0.13) * 0.5;
      let c = mixc2(0xffffff, 0xd8d0c8, 0.5 + 0.5 * n);
      const fromKerb = Math.min(Math.abs(z - STREET.kerbN), Math.abs(z - STREET.kerbS));
      if (z > STREET.kerbN && z < STREET.kerbS) {
        c = mixc2(c, 0xb8a88a, 0.35 * Math.max(0, 1 - Math.abs(z - STREET.crown) / 3.5));
        if (fromKerb < 1.2) c = mixc2(c, 0x8a8a90, 0.5 * (1 - fromKerb / 1.2));
        if (Math.abs(x + 2.5) < 1.2) c = mixc2(c, 0xffffff, 0.35);
      }
      if (z > MEWS.z0 - 6) c = mixc2(c, 0x9a8a74, 0.35);
      return lin(c);
    };
    // (as world-kit/ground.js addGround draws it, but leaving out the laboratory's floor, which the room draws)
    const area = { x0: B.x0 - 30, x1: B.x1 + 34, z0: B.z0 - 24, z1: B.z1 + 24 }, cell = low ? 2 : 1, CH = wb.chunk.far, apronCell = low ? 24 : 14;
    const inRoom = (x, z) => x > -7.1 && x < 7.1 && z > -11.7 && z < 0.5;
    for (let x = Math.floor(area.x0 / CH) * CH; x < area.x1; x += CH) for (let z = Math.floor(area.z0 / CH) * CH; z < area.z1; z += CH) {
      const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + CH), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + CH) };
      if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
      wb.add('setts', groundGeometry(G, t, cell, { tile: 1.6, skip: inRoom }), {}, { paint, color: 0xffffff });
    }
    const inner = { x0: area.x0 + apronCell, x1: area.x1 - apronCell, z0: area.z0 + apronCell, z1: area.z1 - apronCell }, cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2;
    wb.add('setts', groundGeometry(G, { x0: cx - 640, x1: cx + 640, z0: cz - 640, z1: cz + 640 }, apronCell, { tile: 6.4, drop: 0.06, skip: (x, z) => x > inner.x0 && x < inner.x1 && z > inner.z0 && z < inner.z1 }), {}, { paint, color: 0xffffff });
  }

  for (const h of HOUSES) house(wb, h, L, low);
  for (const p of PASSAGES) passage(wb, p);
  institution(wb, L, low);
  church(wb, L, low);
  gates(wb, L, low);
  pavements(wb, L, gy, r);
  furniture(wb, L, gy, r);
  laneAndMews(wb, L, gy, r, low);
  farStreet(wb, L, r);
  farTown(wb, r, W.light.fog.color);
  for (const [x, z] of LAMPS) lampStandard(wb, L, x, Y.pave, z, 3.0, true);

  // the coaches standing: the hackney at its stand, the carriage waiting at the steps; their lamps lit
  for (const [v, kind] of [[STAND, 'hackney'], [CARRIAGE, 'carriage']]) {
    wb.add('plain', coach(kind), { x: v.x, y: gy(v.x, v.z), z: v.z, ry: v.ry }, {});
    const c = Math.cos(v.ry), s = Math.sin(v.ry);
    for (const lx of [-0.68, 0.68]) L.halos.push({ x: v.x + lx * c - 0.95 * s, y: gy(v.x, v.z) + 2.22, z: v.z - lx * s - 0.95 * c, s: 0.45, k: 0.7 });
  }
  // trees in the gardens behind the terraces, their crowns over the roofs
  for (const [x, z, s] of [[-84, 47, 1.9], [-100, 52, 1.6], [6, 49, 2.0], [32, 46, 1.7], [62, 51, 2.1], [-70, -24, 1.9], [44, -26, 2.0], [-46, -28, 1.7], [76, -22, 1.6], [130, 50, 2.2], [150, -30, 2.0]]) {
    canopyTree(wb, x, gy(x, z), z, s, r, { trunk: 0x4a4238, leaf: lin(0x6a7a52, 0.75), low });
  }

  // the repeats: railings, chimney pots, balusters, dentils, coal holes, ivy, window flowers, horses at stable doors
  wb.inst('iron', barGeo(), (low ? L.bars.filter((b, i) => i % 2 === 0) : L.bars).map((b) => ({ ...b, color: C.ironBlack })), { lod: 'mid' });
  // the small repeats are merged into their chunks' meshes (few draw calls), the railing bars instanced
  for (const p of L.pots) wb.add('plain', potGeo(p.kind), { x: p.x, y: p.y, z: p.z, s: p.s }, { color: p.color });
  const baluster = [[0.09, 0], [0.06, 0.1], [0.05, 0.2], [0.1, 0.36], [0.05, 0.54], [0.09, 0.62], [0, 0.62]];
  for (const b of L.balusters) wb.add('stone', latheGeo(baluster, low ? 5 : 6, 3), { x: b.x, y: b.y, z: b.z, s: b.s ?? 1 }, { color: b.color, lod: 'mid' });
  for (const b of L.dentils) wb.add('stone', boxGeo(0.12, 0.16, 0.12, 1), { x: b.x, y: b.y + 0.08, z: b.z }, { color: b.color, lod: 'mid' });
  wb.inst('foliage', clumpGeo(0.9, 0.8, ATLAS.canopy, 2, 0.1), L.ivy.map((q) => ({ ...q, sz: 0.25, color: lin(0x4a6a3a, 0.8) })), { lod: 'mid' });
  if (!low) wb.inst('foliage', clumpGeo(0.5, 0.35, ATLAS.canopy, 2, 0.3), L.flowers.map((q) => ({ ...q, color: lin(0x6a8a4a, 0.9) })), { lod: 'near' });
  const blooms = [];
  for (const q of L.flowers) for (let k = 0; k < 4; k++) blooms.push({ x: q.x + (r() - 0.5) * 0.3, y: q.y + 0.1 + r() * 0.15, z: q.z + (r() - 0.5) * 0.12, s: 0.8 + r() * 0.5, color: r() < 0.6 ? 0xc83a3a : 0xe8d8e0 });
  for (const b of blooms) wb.add('plain', new THREE.SphereGeometry(0.035, 5, 3), { x: b.x, y: b.y, z: b.z, s: b.s }, { color: b.color, lod: 'near' });
  for (const h of L.horseHeads) wb.add('plain', horseHeadGeo(), { x: h.x, y: h.y, z: h.z, ry: h.ry }, { color: h.color, lod: 'mid' });
  // grime laid over the walls (multiplied)
  if (!low) for (const q of L.grime) q.f.add('grime', quad(q.w, q.h, grimeCell(q.cell)), q.x, q.y, q.z, { ry: q.back ? Math.PI : 0, color: 0xffffff, lod: 'mid' });

  const lod = wb.build('lab1800-world');
  // unlit pieces (glass, glow, grime) are as static as the rest: let three cull them by their bounds
  for (const m of lod.meshes) m.frustumCulled = true;
  scene.add(lod.group);

  // the sky, the gas light's halos and pools, the chimney smoke
  const sky = scene.children.find((o) => o.name === 'world-sky');
  if (sky && W.light.sun) duskSky(sky, W.light);
  const surfaceY = (x, z) => {
    const g = gy(x, z);
    if (Math.abs(x) < INST.terrace.x1 && z > INST.terrace.z0 && z < INST.terrace.z1) return 0;
    if (x > CHURCH.portico.x0 && x < CHURCH.portico.x1 && z > CHURCH.portico.z0 && z < CHURCH.portico.z1) return CHURCH.floor;
    const main = x < PLACE.kerbX ? (z > INST.face && z < STREET.kerbN - 0.3) || (z > STREET.kerbS + 0.3 && z < STREET.wallS[1]) : (z > PLACE.wallN[0] && z < PLACE.kerbN - 0.3) || (z > PLACE.kerbS + 0.3 && z < PLACE.wallS[1]);
    return main ? Math.max(g, Y.pave + 0.02) : g;
  };
  const glow = glowMeshes(L, gy, surfaceY);
  for (const m of glow.meshes) scene.add(m);
  const smoke = smokeMesh(L);
  scene.add(smoke.mesh);

  // the people, and the cab going round
  const people = createPeople(W.people, {
    ground: G, quality, seed: 1826, figures: FIGURES_1826, ...PALETTES.lab1800,
  });
  scene.add(people.group);
  const cab = (() => {
    const { m, depth, u } = cabMaterial(), geo = cabGeo(), mesh = new THREE.Mesh(geo, m);
    mesh.customDepthMaterial = depth; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'lab1800-cab';
    const path = pathOf(CAB_ROUTE, true);
    let d = 40, last = null;
    const place = () => { const a = alongPath(path, d); mesh.position.set(a.x, gy(a.x, a.z), a.z); mesh.rotation.set(0, a.yaw, 0); return a; };
    place();
    return {
      mesh,
      update(t, player) {
        const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
        last = t;
        const a = alongPath(path, d), fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
        let wait = false;
        if (player) { const dx = player.x - a.x, dz = player.z - a.z, along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx); wait = along > -1 && along < 6 && across < 1.6; }
        if (!wait) d += 2.0 * dt;
        place();
        u.uRoll.value = d; u.uGait.value = d / 1.8;
      },
      dispose() { geo.dispose(); m.dispose(); depth.dispose(); },
    };
  })();
  scene.add(cab.mesh);

  // Inside the lecture room the lamps' light is the room's own: the dusk sky's fill is kept out by its
  // walls and ceiling (world-kit/indoor.js); the last of the sun still comes in at the windows.
  const indoor = indoorLight({ inside: roomInside(room), hemi: 0.35, env: 0.85, sky: room.hemi.sky, ground: room.hemi.ground, skyMix: 0.6, groundMix: 0.6 });
  const timed = Object.values(mats).filter((m) => m.userData.time);
  return {
    group: lod.group, people, lod, lamps: L.lamps,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      if (camera) indoor.update(lod.group, t, camera.position);
      smoke.time.value = t;
      if (camera) { lod.update(camera); people.update(t, camera, player); }
      cab.update(t, player);
    },
    dispose() {
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
      people.dispose(); glow.dispose(); smoke.dispose(); cab.dispose();
      indoor.reset();
    },
  };
}
