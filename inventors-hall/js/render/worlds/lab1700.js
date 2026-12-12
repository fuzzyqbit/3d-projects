// The 1700s chemist's world: an English market town on a spring morning, about 1775, laid out by the
// world's data (docs/js/worlds/lab1700.js). The chemist's house of red brick with its lab on the
// ground floor, his shop's bow window full of show globes and his sign; the back yard with its pump,
// coal bays, furnace shed, casks, herbs and washing; the High Street of brick, rendered and older
// timber-framed houses, sash windows of small crown-glass panes, doorcases and fanlights, shop
// fronts and hanging signs, oil lamps on brackets; the market place with its stalls, the market
// house on its arcade, the town pump; the Swan with its carriage arch; the parish church closing the
// street to the north, the turnpike and the country to the south. No gas, no plate glass, no cast
// iron gutters. Everything is drawn in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, tubeGeo,
  ATLAS, farPaint, ridgeGeo, SURFACE_BASE,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople } from '../world-kit/people.js';
import { PALETTES } from '../world-kit/costumes.js';
import { strip, tintFor } from '../world-kit/props.js';
import { indoorLight, roomInside } from '../world-kit/indoor.js';
import { cropMaterial, CROP } from '../world-kit/crops.js';
import {
  HOUSE, DOORS, STORE, STREET, SQUARE, MARKET_HOUSE, TOWN_PUMP, CHURCH, TURNPIKE, YARD, PASSAGE, PUMP, TROUGH, BUTT, COAL,
  SHED, FURNACE, PRIVY, BEDS, APPLE, LINE, CASKS, PLOTS, INN, STALLS, CARTS, LAMPS, POSTS, plotAt, shopAt,
} from '../../worlds/lab1700.js';
import { thinned } from '../pi.js';

const PI = Math.PI;
/** Set while a world is being dressed at ?quality=low: coarser weathering, fewer glazing bars. */
let LOW = false;
/** Far scenery gathered while building, drawn as one unlit mesh. */
const FAR = [];
const SUN = [-0.8, -0.52, -0.3];
const { texture, cracks, shade, mixc } = PAINT;

// ── Two surfaces of its own, painted and baked as the room surfaces are.
// Cobbles: rounded river pebbles set on end in sand, worn smooth, dirt and straw between.
registerSurface('l17cobble', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#4a4238', h: 0.3, r: 0.95, m: 0 });
  for (let i = 0; i < 1500; i++) {
    const x = r() * 512, y = r() * 512, a = 10 + r() * 9, b = a * (0.6 + r() * 0.35), ang = r() * 3.14;
    const k = r(), base = k < 0.35 ? '#7a756a' : k < 0.6 ? '#6a5c4c' : k < 0.8 ? '#8a8070' : k < 0.92 ? '#5a5652' : '#8e7a5e';
    P.ellipse(x, y, a, b, ang, { c: shade(base, 0.8 + r() * 0.3), h: 0.62 + r() * 0.12, r: 0.55 + r() * 0.2 });
    P.ellipse(x - a * 0.25, y - b * 0.3, a * 0.5, b * 0.4, ang, { c: '#c8c0b0', ca: 0.18 + r() * 0.12, h: 0.72, ha: 0.5, r: 0.35 });
  }
  // dirt, dung and straw in the joints
  for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 20 + r() * 60, { c: '#3a3024', ca: 0.25, h: 0.4, ha: 0.3, r: 0.95 }, 0.5);
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 512, a = r() * 3.14; P.line(x, y, x + Math.cos(a) * 9, y + Math.sin(a) * 9, 0.8, { c: '#c8b070', ca: 0.4, h: 0.55 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 1600, smudges: 18, dark: 0.16 });
}, 2.4);
// Plain clay tiles: courses of small flat tiles, each lapping the two below, their colours varying
// from orange to purple-brown, lichen and moss on the older ones, a dark line under each course.
registerSurface('l17roof', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#3a2a20', h: 0.3, r: 0.9, m: 0 });
  const rows = 15, cols = 9, th = 512 / rows, tw = 512 / cols;
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * tw / 2;
    for (let i = -1; i <= cols; i++) {
      const x = i * tw + off, y = 512 - (j + 1) * th;
      const base = mixc(mixc('#9a5238', '#b8704a', r()), '#6a4038', r() * 0.45);
      P.rect(x + 1, y - th * 0.55, tw - 2, th * 1.5, { c: shade(base, 0.85 + r() * 0.3), h: 0.5 + j * 0.0, r: 0.75 + r() * 0.15 });
      // the tile's lower edge catches the light, its shadow on the course below
      P.rect(x + 1, y + th * 0.88, tw - 2, th * 0.12, { c: '#1e140e', ca: 0.7, h: 0.32 });
      P.rect(x + 2, y + th * 0.7, tw - 4, th * 0.14, { c: '#d09070', ca: 0.18, h: 0.62 });
      if (r() < 0.22) P.blot(x + r() * tw, y + r() * th, 4 + r() * 10, { c: r() < 0.5 ? '#8a9a5a' : '#c8c098', ca: 0.5, h: 0.55, r: 0.95 }, 0.5);
    }
  }
  texture(P, r, 0, 0, 512, 512, { specks: 1400, smudges: 14, dark: 0.14 });
}, 1.5);

const C = {
  brick: [0x9a5a42, 0x8e4e3a, 0xa86a4c, 0x7e4a3a, 0x9a6450, 0x8a5646],
  render: [0xe6dcc4, 0xdcc8a0, 0xe0c890, 0xe2c8b8, 0xd8d6cc, 0xd6ccb2, 0xead8b0],
  lime: 0xe8dcc0, frame: 0x6a5642, paint: 0xe6e2d6, stone: 0xd4cab4, stoneDark: 0xb0a490,
  doors: [0x2e4a38, 0x22221e, 0x5a2420, 0x2a3a5a, 0x4a3424, 0x56685a],
  roof: [0x9a5a44, 0x8a4c3c, 0xa86a4e, 0x7a4a3e, 0x8a6a5a], slate: 0x5a6068,
  cobble: 0xffffff, earth: 0x6a5a46, soot: 0x2a2420,
};

// ── The painted atlas: window glass, shop windows, fascias and signs, one texture (one material).
const AT = 2048;
const reg = (x, y, w, h) => [x / AT, 1 - (y + h) / AT, w / AT, h / AT];
const REG = {
  win: Array.from({ length: 8 }, (_, i) => reg(i * 256 + 4, 4, 248, 504)),
  show: { chemist: reg(4, 516, 504, 504), draper: reg(516, 516, 504, 504), grocer: reg(1028, 516, 504, 504), baker: reg(1540, 516, 504, 504), books: reg(4, 1028, 504, 504) },
  swan: reg(516, 1028, 504, 504), mortar: reg(1028, 1028, 248, 248), clock: reg(1028, 1284, 248, 248),
  loaf: reg(1284, 1028, 248, 248), bookSign: reg(1284, 1284, 248, 248), church: reg(1540, 1028, 248, 504), lamp: reg(1796, 1028, 248, 248),
  dark: reg(1796, 1284, 248, 248),
  fascia: Object.fromEntries(['chemist', 'draper', 'grocer', 'baker', 'books', 'inn', 'tolls', 'carrier'].map((k, i) => [k, reg((i % 2) * 1024 + 4, 1540 + Math.floor(i / 2) * 128 + 4, 1016, 120)])),
};
let atlasTex = null;
function signAtlas(low) {
  if (!HAS_DOM) return null;
  if (atlasTex) return atlasTex;
  const N = low ? 1024 : 2048, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.scale(N / AT, N / AT);
  paintAtlas(g);
  atlasTex = new THREE.CanvasTexture(cv);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 8;
  return atlasTex;
}

function paintAtlas(g) {
  const r = chance(1775);
  const rr = (a, b) => a + (b - a) * r();
  const serif = (px, weight = 'bold') => `${weight} ${px}px Georgia, "Times New Roman", Times, serif`;
  // window glass: what shows through crown glass in a morning street (the dark room, curtains, a
  // blind, shutters folded back), with the sky's reflection, a bull's-eye ripple and pale streaks
  const glass = (x, y, w, h, kind) => {
    const gr = g.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, '#5a6a7a'); gr.addColorStop(0.35, '#2a3038'); gr.addColorStop(1, '#141418');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (kind === 1 || kind === 4) { // curtains drawn back to the sides
      const col = kind === 1 ? ['#6a2a24', '#8a3a30'] : ['#3a5a3a', '#4e6e48'];
      for (const s of [0, 1]) {
        const cx = s ? x + w * 0.78 : x, cw = w * 0.22;
        for (let k = 0; k < 6; k++) { g.fillStyle = col[k % 2]; g.fillRect(cx + (k * cw) / 6, y + h * 0.04, cw / 6 + 1, h * 0.96); }
      }
      g.fillStyle = col[1]; g.fillRect(x, y, w, h * 0.06);
    } else if (kind === 2) { // a holland blind pulled part way down
      g.fillStyle = '#d8ccae'; g.fillRect(x + 3, y, w - 6, h * 0.42);
      g.fillStyle = '#b8a888'; g.fillRect(x + 3, y + h * 0.4, w - 6, 6);
    } else if (kind === 3) { // inside shutters folded into the reveals
      for (const s of [0, 1]) { g.fillStyle = '#cfc8b4'; g.fillRect(s ? x + w * 0.84 : x, y, w * 0.16, h); g.strokeStyle = '#a8a08c'; g.lineWidth = 3; for (let k = 0; k < 3; k++) g.strokeRect((s ? x + w * 0.84 : x) + 6, y + 10 + k * h / 3, w * 0.16 - 12, h / 3 - 20); }
    } else if (kind === 6) { // a muslin half-curtain on a rod
      g.fillStyle = 'rgba(220,214,196,0.85)'; g.fillRect(x, y + h * 0.55, w, h * 0.45);
      g.strokeStyle = 'rgba(160,150,130,0.6)'; g.lineWidth = 2; for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(x + (k + 0.5) * w / 12, y + h * 0.56); g.lineTo(x + (k + 0.5) * w / 12, y + h); g.stroke(); }
    } else if (kind === 7) { // a jug and a pot of geraniums on the sill
      g.fillStyle = '#5a3a28'; g.beginPath(); g.ellipse(x + w * 0.3, y + h * 0.9, 18, 26, 0, 0, 7); g.fill();
      g.fillStyle = '#8a4a30'; g.fillRect(x + w * 0.62, y + h * 0.86, 34, 30);
      g.fillStyle = '#3a5a2a'; g.beginPath(); g.ellipse(x + w * 0.62 + 17, y + h * 0.83, 30, 20, 0, 0, 7); g.fill();
      g.fillStyle = '#b8302a'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + w * 0.62 + 4 + k * 7, y + h * 0.8 - (k % 2) * 8, 5, 0, 7); g.fill(); }
    }
    // the sky in the glass, the far side of the street, each pane a little different
    const sky = g.createLinearGradient(x, y, x + w * 0.6, y + h);
    sky.addColorStop(0, 'rgba(210,222,236,0.55)'); sky.addColorStop(0.45, 'rgba(180,196,214,0.18)'); sky.addColorStop(1, 'rgba(120,130,140,0.05)');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    if (kind === 5) { g.fillStyle = 'rgba(255,250,235,0.35)'; g.beginPath(); g.moveTo(x + w * 0.1, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x - w * 0.15, y + h); g.fill(); }
    for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(255,255,255,${rr(0.04, 0.12)})`; g.lineWidth = 1.2; g.beginPath(); const yy = y + r() * h; g.moveTo(x, yy); g.quadraticCurveTo(x + w / 2, yy + rr(-20, 20), x + w, yy + rr(-10, 10)); g.stroke(); }
    if (r() < 0.6) { const bx = x + rr(0.2, 0.8) * w, by = y + rr(0.2, 0.8) * h, bg = g.createRadialGradient(bx, by, 1, bx, by, 18); bg.addColorStop(0, 'rgba(255,255,255,0.35)'); bg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = bg; g.fillRect(bx - 18, by - 18, 36, 36); }
  };
  REG.win.forEach((_, i) => glass(i * 256 + 4, 4, 248, 504, i));

  // shop windows: what each trade shows behind its small panes
  const cell = (x, y, w, h, back = '#2a2218') => { g.fillStyle = back; g.fillRect(x, y, w, h); const sh = g.createLinearGradient(x, y, x, y + h); sh.addColorStop(0, 'rgba(0,0,0,0.5)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(x, y, w, h); };
  const shelf = (x, y, w) => { g.fillStyle = '#5a4028'; g.fillRect(x, y, w, 8); g.fillStyle = '#3a2818'; g.fillRect(x, y + 8, w, 3); };
  const jar = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x - w / 2, y - h, w, h); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - w / 2 + 2, y - h + 2, 3, h - 4); g.fillStyle = '#e8e0c8'; g.fillRect(x - w / 2 + 2, y - h * 0.6, w - 4, h * 0.25); g.fillStyle = '#2a2018'; g.fillRect(x - w / 2 + 1, y - h - 5, w - 2, 5); };
  // the chemist's: three great show globes of coloured water, a counter, drawers, jars and a mortar
  {
    const [x, y] = [4, 516];
    cell(x, y, 504, 504, '#2a2016');
    for (let k = 0; k < 4; k++) { shelf(x, y + 80 + k * 70, 504); for (let i = 0; i < 12; i++) jar(x + 22 + i * 40, y + 80 + k * 70, 22 + (i % 3) * 4, 30 + ((i + k) % 4) * 6, ['#c8c8b8', '#5a6a4a', '#8a6a3a', '#3a4a6a', '#e0dccc'][(i + k) % 5]); }
    for (const [cx, col] of [[110, '#2a8a3a'], [252, '#b81e1e'], [394, '#2a4ab8']]) {
      const cy = y + 360, gr = g.createRadialGradient(cx - 20, cy - 25, 6, cx, cy, 70);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.2, col); gr.addColorStop(1, shade(col, 0.4));
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 68, 0, 7); g.fill();
      g.fillStyle = shade(col, 0.6); g.fillRect(cx - 14, cy - 110, 28, 46); g.fillStyle = '#d8c890'; g.fillRect(cx - 30, y + 430, 60, 10);
    }
    g.fillStyle = '#4a3020'; g.fillRect(x, y + 440, 504, 64);
  }
  // the draper's: bolts of cloth standing and lying, ribbons, a bonnet on a stand
  {
    const [x, y] = [516, 516];
    cell(x, y, 504, 504, '#2a221c');
    const cols = ['#8a2a2a', '#2a4a7a', '#d8ccb0', '#5a6a3a', '#a88a4a', '#6a3a5a', '#e8e0d0', '#3a3a3a'];
    for (let i = 0; i < 9; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(x + 20 + i * 52, y + 140, 42, 300); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 24 + i * 52, y + 140, 6, 300); }
    for (let i = 0; i < 6; i++) { g.fillStyle = cols[(i + 3) % cols.length]; g.fillRect(x + 30 + i * 76, y + 420, 70, 40); }
    g.strokeStyle = '#c8a840'; g.lineWidth = 6; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x + 40 + i * 90, y + 60); g.quadraticCurveTo(x + 60 + i * 90, y + 110, x + 50 + i * 90, y + 130); g.stroke(); }
    g.fillStyle = '#4a3020'; g.fillRect(x, y + 460, 504, 44);
  }
  // the grocer's: sugar loaves in blue paper, tea canisters, a tub of currants, scales
  {
    const [x, y] = [1028, 516];
    cell(x, y, 504, 504, '#2a2218');
    shelf(x, y + 140, 504); shelf(x, y + 260, 504);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#2a3a6a' : '#e8e4dc'; g.beginPath(); g.moveTo(x + 30 + i * 60, y + 260); g.lineTo(x + 50 + i * 60, y + 160); g.lineTo(x + 70 + i * 60, y + 260); g.fill(); }
    for (let i = 0; i < 10; i++) { g.fillStyle = ['#2a4a3a', '#6a2a1a', '#1a1a1a', '#8a6a2a'][i % 4]; g.fillRect(x + 20 + i * 48, y + 80, 34, 60); g.fillStyle = '#c8a850'; g.fillRect(x + 20 + i * 48, y + 100, 34, 8); }
    g.fillStyle = '#6a4a2a'; g.fillRect(x + 40, y + 330, 160, 110); g.fillStyle = '#3a2016'; g.beginPath(); g.ellipse(x + 120, y + 330, 80, 16, 0, 0, 7); g.fill();
    g.strokeStyle = '#b89040'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 300, y + 300); g.lineTo(x + 440, y + 300); g.moveTo(x + 370, y + 300); g.lineTo(x + 370, y + 440); g.stroke();
    g.fillStyle = '#b89040'; g.beginPath(); g.ellipse(x + 310, y + 350, 30, 8, 0, 0, 7); g.ellipse(x + 430, y + 350, 30, 8, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3020'; g.fillRect(x, y + 450, 504, 54);
  }
  // the baker's: loaves and rolls on the board, a basket
  {
    const [x, y] = [1540, 516];
    cell(x, y, 504, 504, '#2a2016');
    shelf(x, y + 200, 504);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const cx = x + 40 + i * 68, cy = y + 190 + k * 220, gr = g.createRadialGradient(cx - 8, cy - 18, 3, cx, cy - 10, 40); gr.addColorStop(0, '#e8b870'); gr.addColorStop(1, '#8a5020'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy - 18, 30, 24, 0, PI, 0); g.fill(); g.fillRect(cx - 30, cy - 18, 60, 16); }
    g.fillStyle = '#4a3020'; g.fillRect(x, y + 420, 504, 84);
  }
  // the bookseller's: books in rows, a print in a frame
  {
    const [x, y] = [4, 1028];
    cell(x, y, 504, 504, '#2a2016');
    for (let k = 0; k < 4; k++) { shelf(x, y + 120 + k * 100, 504); let bx = x + 10; while (bx < x + 490) { const bw = 10 + r() * 14; g.fillStyle = ['#6a2a1a', '#3a2a1a', '#2a3a2a', '#8a6a3a', '#4a1a1a'][Math.floor(r() * 5)]; g.fillRect(bx, y + 120 + k * 100 - (60 + r() * 26), bw - 1, 60 + r() * 26); g.fillStyle = '#c8a850'; g.fillRect(bx + 2, y + 120 + k * 100 - 50, bw - 5, 3); bx += bw; } }
    g.fillStyle = '#c8b890'; g.fillRect(x + 300, y + 20, 120, 80); g.strokeStyle = '#3a2a1a'; g.lineWidth = 6; g.strokeRect(x + 300, y + 20, 120, 80);
  }
  // shop glass over them: the reflection of the street
  for (const k of ['chemist', 'draper', 'grocer', 'baker', 'books']) {
    const [u, v, du, dv] = REG.show[k], x = u * AT, y = (1 - v - dv) * AT, w = du * AT, h = dv * AT;
    const sky = g.createLinearGradient(x, y, x + w, y + h);
    sky.addColorStop(0, 'rgba(220,230,240,0.45)'); sky.addColorStop(0.5, 'rgba(200,210,220,0.08)'); sky.addColorStop(1, 'rgba(255,255,255,0.12)');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
  }

  // hanging signs: the Swan, the chemist's gilt mortar and pestle, a grocer's sugar loaf, a bible for the bookseller
  const board = (x, y, w, h, col) => { g.fillStyle = '#2a2016'; g.fillRect(x, y, w, h); g.fillStyle = col; g.fillRect(x + 14, y + 14, w - 28, h - 28); g.strokeStyle = '#c8a040'; g.lineWidth = 8; g.strokeRect(x + 10, y + 10, w - 20, h - 20); };
  {
    const [x, y] = [516, 1028];
    board(x, y, 504, 504, '#2e4a5e');
    g.fillStyle = '#3a6a5a'; g.fillRect(x + 18, y + 330, 468, 60); // the water
    g.fillStyle = '#f4f0e6'; g.beginPath();
    g.moveTo(x + 120, y + 330); g.bezierCurveTo(x + 140, y + 250, x + 300, y + 240, x + 360, y + 300);
    g.bezierCurveTo(x + 330, y + 250, x + 300, y + 170, x + 330, y + 120); g.bezierCurveTo(x + 350, y + 90, x + 395, y + 95, x + 400, y + 125);
    g.lineTo(x + 430, y + 130); g.lineTo(x + 398, y + 140); g.bezierCurveTo(x + 380, y + 120, x + 350, y + 120, x + 350, y + 160);
    g.bezierCurveTo(x + 350, y + 220, x + 420, y + 270, x + 380, y + 330); g.closePath(); g.fill();
    g.fillStyle = '#e0a020'; g.beginPath(); g.moveTo(x + 400, y + 125); g.lineTo(x + 432, y + 131); g.lineTo(x + 400, y + 138); g.fill();
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(x + 378, y + 120, 5, 0, 7); g.fill();
    g.strokeStyle = 'rgba(200,200,190,0.7)'; g.lineWidth = 3; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x + 170 + k * 26, y + 300); g.quadraticCurveTo(x + 200 + k * 26, y + 270, x + 250 + k * 20, y + 290); g.stroke(); }
    g.fillStyle = '#d8b048'; g.font = serif(64); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE SWAN', x + 252, y + 440);
  }
  {
    const [x, y] = [1028, 1028];
    board(x, y, 248, 248, '#1c1a18');
    const gold = g.createLinearGradient(x, y, x + 248, y + 248); gold.addColorStop(0, '#f0d070'); gold.addColorStop(0.5, '#b88a28'); gold.addColorStop(1, '#e0b850');
    g.fillStyle = gold; g.beginPath(); g.moveTo(x + 60, y + 120); g.lineTo(x + 188, y + 120); g.bezierCurveTo(x + 188, y + 175, x + 160, y + 190, x + 124, y + 192); g.bezierCurveTo(x + 88, y + 190, x + 60, y + 175, x + 60, y + 120); g.fill();
    g.fillRect(x + 92, y + 192, 64, 14); g.fillRect(x + 54, y + 112, 140, 12);
    g.save(); g.translate(x + 150, y + 90); g.rotate(0.6); g.fillRect(-9, -70, 18, 110); g.beginPath(); g.ellipse(0, -72, 14, 18, 0, 0, 7); g.fill(); g.restore();
  }
  {
    const [x, y] = [1028, 1284];
    g.fillStyle = '#e8e2d0'; g.beginPath(); g.arc(x + 124, y + 124, 118, 0, 7); g.fill();
    g.strokeStyle = '#2a2420'; g.lineWidth = 4; g.beginPath(); g.arc(x + 124, y + 124, 112, 0, 7); g.stroke(); g.beginPath(); g.arc(x + 124, y + 124, 80, 0, 7); g.stroke();
    g.fillStyle = '#1a1814'; g.font = serif(26); g.textAlign = 'center'; g.textBaseline = 'middle';
    const RN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let k = 0; k < 12; k++) { const a = (k / 12) * PI * 2 - PI / 2; g.save(); g.translate(x + 124 + Math.cos(a) * 96, y + 124 + Math.sin(a) * 96); g.rotate(a + PI / 2); g.fillText(RN[k], 0, 0); g.restore(); }
    // five past eight in the morning
    const hand = (a, len, w) => { g.save(); g.translate(x + 124, y + 124); g.rotate(a); g.fillRect(-w / 2, -len, w, len + 10); g.restore(); };
    hand((8 + 5 / 60) / 12 * PI * 2, 52, 8); hand((5 / 60) * PI * 2, 78, 5);
  }
  {
    const [x, y] = [1284, 1028];
    board(x, y, 248, 248, '#1c1a18');
    g.fillStyle = '#2a3a7a'; g.beginPath(); g.moveTo(x + 124, y + 40); g.lineTo(x + 180, y + 200); g.lineTo(x + 68, y + 200); g.fill();
    g.fillStyle = '#f0ece0'; g.beginPath(); g.moveTo(x + 124, y + 40); g.lineTo(x + 140, y + 86); g.lineTo(x + 108, y + 86); g.fill();
  }
  {
    const [x, y] = [1284, 1284];
    board(x, y, 248, 248, '#1c1a18');
    g.fillStyle = '#5a2418'; g.fillRect(x + 54, y + 60, 140, 130); g.strokeStyle = '#d0a848'; g.lineWidth = 6; g.strokeRect(x + 64, y + 70, 120, 110);
    g.fillStyle = '#d0a848'; g.fillRect(x + 118, y + 90, 12, 70); g.fillRect(x + 100, y + 110, 48, 12);
  }
  // church glass: leaded quarries in a pointed light, dark inside
  {
    const [x, y] = [1540, 1028];
    g.fillStyle = '#1a1c20'; g.fillRect(x, y, 248, 504);
    g.strokeStyle = 'rgba(150,160,170,0.5)'; g.lineWidth = 2;
    for (let k = -20; k < 30; k++) { g.beginPath(); g.moveTo(x + k * 20, y); g.lineTo(x + k * 20 + 504, y + 504); g.stroke(); g.beginPath(); g.moveTo(x + k * 20, y); g.lineTo(x + k * 20 - 504, y + 504); g.stroke(); }
    g.fillStyle = 'rgba(170,190,210,0.25)'; g.fillRect(x, y, 248, 200);
    g.fillStyle = '#c8c0a8'; g.fillRect(x + 118, y, 12, 504); g.fillRect(x, y + 250, 248, 10);
  }
  // a lamp's glass (clean in the morning, a little smoked at the top) and plain darkness
  { const [x, y] = [1796, 1028]; const gr = g.createLinearGradient(x, y, x, y + 248); gr.addColorStop(0, '#4a4438'); gr.addColorStop(0.3, '#b8c0c0'); gr.addColorStop(1, '#8a9898'); g.fillStyle = gr; g.fillRect(x, y, 248, 248); }
  { const [x, y] = [1796, 1284]; g.fillStyle = '#0e0c0a'; g.fillRect(x, y, 248, 248); }

  // fascia boards: gilt letters on dark paint
  const FASCIA = { chemist: 'CHYMIST & DRUGGIST', draper: 'LINEN DRAPER', grocer: 'GROCER & TEA DEALER', baker: 'BAKER', books: 'BOOKSELLER & STATIONER', inn: 'THE SWAN INN · POST CHAISES', tolls: 'TURNPIKE · TOLLS', carrier: 'CARRIER TO LONDON' };
  Object.entries(FASCIA).forEach(([k, text], i) => {
    const x = (i % 2) * 1024 + 4, y = 1540 + Math.floor(i / 2) * 128 + 4, w = 1016, h = 120;
    g.fillStyle = ['#1e2a22', '#2a1e1a', '#1a2030', '#2a2a26'][i % 4]; g.fillRect(x, y, w, h);
    g.strokeStyle = '#8a6a30'; g.lineWidth = 5; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
    g.font = serif(k === 'inn' || k === 'books' ? 58 : 66); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(text, x + w / 2 + 3, y + h / 2 + 4);
    g.fillStyle = '#e0bc58'; g.fillText(text, x + w / 2, y + h / 2 + 1);
  });
}

// ── Geometry helpers. Boxes and planes take UVs from their position in the world (projected on the
// face's own plane), so brick courses and stone joints run on unbroken from one piece to the next.
function planarUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal;
  let uv = g.attributes.uv;
  if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); g.setAttribute('uv', uv); }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (ay >= ax && ay >= az) uv.setXY(i, x / tile, -z / tile);
    else if (ax >= az) uv.setXY(i, (nx > 0 ? -z : z) / tile, y / tile);
    else uv.setXY(i, (nz > 0 ? x : -x) / tile, y / tile);
  }
  return g;
}
/** Both faces of every triangle (non-indexed, each face its own normal): for far scenery and thin roofs. */
function twoSided(g) {
  const src = g.index ? g.toNonIndexed() : g, p = src.attributes.position.array, out = new Float32Array(p.length * 2);
  out.set(p);
  for (let t = 0; t < p.length; t += 9) { out.set(p.subarray(t, t + 3), p.length + t); out.set(p.subarray(t + 6, t + 9), p.length + t + 3); out.set(p.subarray(t + 3, t + 6), p.length + t + 6); }
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g2.computeVertexNormals();
  return g2;
}
/** Map a geometry's 0..1 UVs into an atlas region. */
function toRegion(g, R) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, R[0] + uv.getX(i) * R[2], R[1] + uv.getY(i) * R[3]);
  return g;
}
/** Every UV on one spot of the atlas: a plain glassy grey, coloured by the piece (bottles, shards, fish). */
function flatUV(g) {
  const uv = g.attributes.uv, [u, v, du, dv] = REG.lamp;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u + du * 0.5, v + dv * 0.55);
  return g;
}
/** A geometry's vertex colours from a function of its world position (for weathering). */
function shadeBy(g, hex, fn, base) {
  const p = g.attributes.position, c = tintFor(hex, base), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = c[0] * k; a[i * 3 + 1] = c[1] * k; a[i * 3 + 2] = c[2] * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/**
 * The tools every builder below works with: wb (the world builder), the ground's height, and
 * box(key, x0, x1, y0, y1, z0, z1, opt) (a world-aligned box, UVs from the world; opt.seg metres
 * per segment for weathering paint), place(key, geo, opt) (a geometry already in the world).
 */
function kit(wb, gy) {
  const tile = (key) => wb.tile(key);
  const place = (key, g, opt = {}) => {
    // on low quality the middle band's detail joins the big far chunks: fewer, larger draws
    if (LOW && opt.lod === 'mid') opt = { ...opt, lod: 'far' };
    if (!g.attributes.normal) g.computeVertexNormals();
    if (opt.uv !== false) planarUV(g, opt.tile ?? tile(key));
    return wb.add(key, g, {}, opt);
  };
  const box = (key, x0, x1, y0, y1, z0, z1, opt = {}) => {
    const w = Math.max(0.001, x1 - x0), h = Math.max(0.001, y1 - y0), d = Math.max(0.001, z1 - z0), s = opt.seg ? opt.seg * (LOW ? 2.4 : 1) : 0;
    const g = new THREE.BoxGeometry(w, h, d, s ? Math.max(1, Math.ceil(w / s)) : 1, s ? Math.max(1, Math.ceil(h / s)) : 1, s ? Math.max(1, Math.ceil(d / s)) : 1);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return place(key, g, opt);
  };
  return { wb, gy, box, place, tile, leaves: [] };
}

/**
 * A frame for building a house from its front: local x along the front, y up, local z out toward
 * the street (0 on the wall's face, negative inside). For a plot (face E, W, S or N) or any
 * {face, ox, oz}. box() keeps to the world's axes (the fronts all do), so its UVs run on.
 */
function frame(K, face, ox, oz, y0) {
  const th = { E: PI / 2, W: -PI / 2, S: 0, N: PI }[face], c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th));
  const toWorld = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
  const M = new THREE.Matrix4().makeRotationY(th).setPosition(ox, y0, oz);
  const F = {
    face, th, y0, toWorld,
    box(key, lx0, lx1, y0a, y1a, lz0, lz1, opt) {
      const [ax, az] = toWorld(lx0, lz0), [bx, bz] = toWorld(lx1, lz1);
      return K.box(key, Math.min(ax, bx), Math.max(ax, bx), y0 + y0a, y0 + y1a, Math.min(az, bz), Math.max(az, bz), opt);
    },
    /** A geometry made in the frame's own coordinates (x along, y up from the frame's foot, z out). */
    geo(key, g, opt = {}) { g.applyMatrix4(M); return K.place(key, g, opt); },
    /** A flat panel facing out at lz, centred on lx, from y to y + h, mapped to an atlas region. */
    panel(key, lx, y, w, h, lz, region, opt = {}) {
      const g = new THREE.PlaneGeometry(w, h);
      if (region) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, region[0] + uv.getX(i) * region[2], region[1] + uv.getY(i) * region[3]); }
      g.translate(lx, y + h / 2, lz);
      return F.geo(key, g, { ...opt, uv: region ? false : opt.uv });
    },
  };
  return F;
}

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', k = low ? thinned(0.5) : 1;
  const W = room.world, G = W.ground, B = W.bounds, look = room.look;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1775);
  const mats = roomMaterials(['earth', 'l17cobble', 'flags', 'brick', 'plaster', 'stone', 'timber', 'l17roof', 'iron', 'clay', 'reed', 'coal', 'rock', 'foliage', 'water', 'glow'], {
    water: { color: 0x48463f, foam: 0x8a8a84, speed: 0.05, scale: 0.7, rough: 0.18, sky: { sky: 0x93a0ac, haze: 0xc0beb6, ground: 0x5a564e }, envK: 0.75 },
  });
  mats.crop = cropMaterial();
  const tex = signAtlas(low);
  mats.signs = tex ? new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.32, metalness: 0, envMapIntensity: 0.9 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  mats.signs.userData.tile = 1;
  const wb = createWorldBuilder(mats, { quality });
  const K = kit(wb, gy);
  SMOKE.length = 0; FAR.length = 0; LOW = low;

  ground(K, G, B, low, r);
  chemistsHouse(K, low);
  yard(K, low, r);
  for (const p of PLOTS) house(K, p, low);
  inn(K, low);
  marketPlace(K, low, r);
  streetFurniture(K, low, r);
  townEnds(K, G, look, low, r);
  wb.inst('foliage', clumpGeo(1, 1, ATLAS.tamarisk, 3, 0.3), K.leaves, { lod: 'far' });

  const lod = wb.build('lab1700-world');
  scene.add(lod.group);
  // small things, the ground, glass and grass take the sun's shadow but cast none (the shadow pass stays light)
  const NO_CAST = new Set(['earth', 'l17cobble', 'flags', 'signs', 'crop', 'water', 'rock', 'glow']);
  lod.group.traverse((o) => { if (o.isMesh && (o.userData.band === 'near' || NO_CAST.has(o.name.split(':').pop().replace(/-repeats$/, '')))) o.userData.noCast = true; });
  // the far scenery in one draw: hills, woods, the windmill, their haze baked in
  const farGeo = FAR.length ? mergeGeometries(FAR, false) : null;
  for (const g of FAR) g.dispose();
  FAR.length = 0;
  const farMesh = farGeo ? new THREE.Mesh(farGeo, mats.glow) : null;
  if (farMesh) { farMesh.name = 'lab1700-far'; farMesh.frustumCulled = false; farMesh.userData.noShadow = true; lod.group.add(farMesh); }
  LOW = false;

  const people = createPeople(W.people, { ground: G, quality, seed: 1776, ...PALETTES.lab1700 });
  scene.add(people.group);
  const moving = movingParts(K, quality);
  scene.add(moving.group);

  const timed = Object.values(mats).filter((m) => m.userData.time);
  // Inside the lab the sky's fill and the daylight's ambient are kept out by the walls and roof: eased
  // down while the camera is in there (the sun still comes in at the windows and the doors), and given
  // back as it goes out (world-kit/indoor.js).
  const indoor = indoorLight({ inside: roomInside(room), hemi: 0.25, env: 0.38 });
  const pumpMaid = W.people.findIndex((d) => d.talk === 'yard-maid');
  return {
    group: lod.group, people, lod,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      if (camera) indoor.update(lod.group, t, camera.position);
      moving.update(t, camera);
      // the maid at the yard pump works its handle: her hands go where it is
      if (pumpMaid >= 0) people.drive(pumpMaid, { act: 'stand', hands: moving.handleEnd(), gap: 0.05 });
      if (camera) { lod.update(camera); people.update(t, camera, player); }
    },
    dispose() {
      indoor.reset();
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
      people.dispose(); moving.dispose();
    },
  };
}

// ── Weathering. Walls grimed and splashed at the foot, a little sooty under the eaves, in broad
// patches between; mossy and dark where the damp stays.
function weather(gy, top = 12, k = 1) {
  return (x, y, z) => {
    const above = y - gy(x, z);
    const foot = above < 1.3 ? 0.62 + 0.38 * Math.pow(Math.max(0, above) / 1.3, 0.6) : 1;
    const soot = y > top - 1.2 ? 1 - 0.12 * k * Math.min(1, (y - top + 1.2) / 1.2) : 1;
    const patch = (1 - 0.1 * k * Math.max(0, Math.sin(x * 1.3 + z * 0.7 + y * 0.4) * Math.sin(y * 1.9 - x * 0.5 + z * 0.3))) * (1 + 0.06 * k * Math.sin(x * 2.9 - z * 2.3 + y * 1.1) * Math.sin(y * 0.6 + x * 0.8 - z * 1.7));
    return foot * soot * patch;
  };
}
/** A vertical streak of dirt washed down from a sill or a coping: a panel of the wall's own surface, dark at the top. */
function streak(F, key, hex, x, yTop, w, h, lz = 0.006, lod = 'mid') {
  const g = new THREE.PlaneGeometry(w, h, 1, 2);
  g.translate(x, yTop - h / 2, lz);
  const c = tintFor(hex, SURFACE_BASE[key]), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - (yTop - h)) / h)), f = 1 - 0.3 * Math.pow(t, 1.6); col[i * 3] = c[0] * f; col[i * 3 + 1] = c[1] * f; col[i * 3 + 2] = c[2] * f; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return F.geo(key, g, { lod });
}

/** A band of grime and rain-splash along the foot of a wall, darkest at the ground, broken at the doors. */
function grimeRun(F, key, hex, x0, x1, holes = [], h = 1.0) {
  const cuts = holes.map((q) => [q.x0, q.x1]).sort((a, b) => a[0] - b[0]);
  let a = x0;
  const band = (u0, u1) => {
    if (u1 - u0 < 0.05) return;
    const g = new THREE.PlaneGeometry(u1 - u0, h, 1, 1).translate((u0 + u1) / 2, h / 2 - 0.05, 0.005);
    const c = tintFor(hex, SURFACE_BASE[key]), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const f = p.getY(i) > h / 2 ? 1 : 0.55; col.set([c[0] * f, c[1] * f, c[2] * f * 0.97], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    F.geo(key, g, { lod: 'mid' });
  };
  for (const [c0, c1] of cuts) { if (c0 > a) band(a, Math.min(c0, x1)); a = Math.max(a, c1); }
  if (a < x1) band(a, x1);
}

/**
 * A wall in a frame from x0 to x1 and ya to yb, T thick (out to lz = 0), broken by openings
 * [{x0, x1, y0, y1}]: sliced into upright strips at the openings' edges, each strip's solid parts
 * as boxes. So any arrangement of windows and doors comes out with real reveals.
 */
function wallWith(F, key, x0, x1, ya, yb, T, holes, opt = {}) {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1]).filter((v) => v > x0 && v < x1)])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const xa = xs[i], xb = xs[i + 1];
    const gaps = holes.filter((h) => h.x0 <= xa + 1e-6 && h.x1 >= xb - 1e-6).map((h) => [Math.max(ya, h.y0), Math.min(yb, h.y1)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
    let y = ya;
    for (const [a, b] of gaps) { if (a > y + 1e-6) F.box(key, xa, xb, y, a, -T, 0, opt); y = Math.max(y, b); }
    if (yb > y + 1e-6) F.box(key, xa, xb, y, yb, -T, 0, opt);
  }
}

/**
 * A sash window in an opening (x its middle, y its sill, w x h), set back in the reveal: the glass
 * (a painted pane from the atlas: a room, curtains, a blind), the frame and meeting rail, glazing
 * bars (cols across, rows in the upper and lower sash), a stone sill, and over it a flat arch of
 * rubbed brick, a plaster architrave, or nothing. A raised lower sash leaves a dark gap.
 */
function sashWindow(F, x, y, w, h, { cols = 3, up = 2, down = 2, paint = C.paint, glass = 0, head = 'arch', wall = null, open = 0, rec = 0.1, sill = true, lod = 'mid' } = {}) {
  const f = 0.06, t = 0.026, zF = -rec, split = y + h * (up === down ? 0.5 : down / (up + down));
  F.panel('signs', x, y, w, h, zF - 0.012, REG.win[glass % 8], { color: 0xffffff, lod: 'far' });
  const bx = (x0, x1, y0, y1, d0, d1, l = lod) => F.box('timber', x0, x1, y0, y1, zF + d0, zF + d1, { color: paint, lod: l });
  bx(x - w / 2, x - w / 2 + f, y, y + h, -0.03, 0.04, 'far');
  bx(x + w / 2 - f, x + w / 2, y, y + h, -0.03, 0.04, 'far');
  bx(x - w / 2, x + w / 2, y + h - f, y + h, -0.03, 0.04, 'far');
  bx(x - w / 2, x + w / 2, y, y + 0.085, -0.03, 0.05, 'far');
  // the sashes: the lower one raised a little in some, the meeting rails, the bars
  const lift = open * (split - y) * 0.45, meet = split + lift;
  if (lift > 0.01) F.panel('signs', x, y + 0.085, w - 2 * f, lift, zF + 0.002, REG.dark, { lod });
  bx(x - w / 2 + f, x + w / 2 - f, meet - 0.025, meet + 0.025, 0.0, 0.035);
  if (lift > 0.01) bx(x - w / 2 + f, x + w / 2 - f, y + 0.085 + lift - 0.03, y + 0.085 + lift, 0.03, 0.06);
  const ix0 = x - w / 2 + f, iw = w - 2 * f;
  for (let i = 1; i < cols; i++) { const bxp = ix0 + (iw * i) / cols; bx(bxp - t / 2, bxp + t / 2, y + 0.085, y + h - f, lift > 0.01 ? 0.03 : 0.0, lift > 0.01 ? 0.055 : 0.03); }
  if (!LOW) for (let j = 1; j < up; j++) { const yy = meet + ((y + h - f - meet) * j) / up; bx(ix0, ix0 + iw, yy - t / 2, yy + t / 2, 0, 0.03); }
  if (!LOW) for (let j = 1; j < down; j++) { const yy = y + 0.085 + lift + ((meet - y - 0.085 - lift) * j) / down; bx(ix0, ix0 + iw, yy - t / 2, yy + t / 2, lift > 0.01 ? 0.03 : 0, lift > 0.01 ? 0.055 : 0.03); }
  if (sill) F.box('stone', x - w / 2 - 0.07, x + w / 2 + 0.07, y - 0.075, y + 0.01, -rec - 0.02, 0.055, { color: C.stone, lod });
  if (head === 'arch' && wall) {
    // the flat arch of rubbed brick, a brighter red, its voussoirs fanning (a little wider at the top)
    const g = new THREE.BufferGeometry(), y0 = y + h, y1 = y + h + 0.27, a = w / 2 + 0.04, b = w / 2 + 0.13;
    const v = [-a, y0, 0.012, a, y0, 0.012, b, y1, 0.012, -a, y0, 0.012, b, y1, 0.012, -b, y1, 0.012];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.translate(x, 0, 0); g.computeVertexNormals();
    F.geo('brick', g, { color: mixc2(wall, 0xd08058, 0.6), lod });
  } else if (head === 'architrave') {
    for (const s of [-1, 1]) F.box('plaster', x + s * (w / 2 + 0.05) - 0.06, x + s * (w / 2 + 0.05) + 0.06, y - 0.02, y + h + 0.06, -0.01, 0.025, { color: wall ?? C.lime, lod });
    F.box('plaster', x - w / 2 - 0.11, x + w / 2 + 0.11, y + h, y + h + 0.14, -0.01, 0.03, { color: wall ?? C.lime, lod });
    F.box('plaster', x - 0.09, x + 0.09, y + h - 0.02, y + h + 0.2, -0.01, 0.045, { color: wall ?? C.lime, lod: 'near' });
  }
}

/**
 * A front door in its opening (x middle, y sill, w x h): a six-panelled leaf set back in the reveal
 * (or standing ajar), a fanlight over it (half-round with its radiating bars, or a plain overlight),
 * a doorcase of pilasters and an entablature with a pediment or a hood on brackets, and a step, a
 * scraper, a knocker. Returns the height its case reaches.
 */
function frontDoor(F, x, y, w, h, { colour = C.doors[0], fan = 'semi', kase = 'pediment', paint = C.paint, ajar = false, lod = 'mid', stone = false } = {}) {
  const leafZ = -0.17, caseKey = stone ? 'stone' : 'timber', caseCol = stone ? C.stone : paint;
  if (ajar) {
    F.panel('signs', x, y, w, h, leafZ - 0.03, REG.dark, { lod: 'far' });
    const g = new THREE.BoxGeometry(w * 0.92, h, 0.05).translate(w * 0.46, h / 2, 0).rotateY(-1.1).translate(x - w / 2, y, leafZ - 0.03);
    F.geo('timber', g, { color: colour, lod: 'far', uv: false });
  } else {
    F.box('timber', x - w / 2, x + w / 2, y, y + h, leafZ - 0.05, leafZ, { color: colour, lod: 'far' });
    // the six raised panels, the lock rail between
    const pw = (w - 0.26) / 2;
    for (const s of [-1, 1]) for (const [py, ph] of [[0.12, 0.62], [0.86, 0.75], [1.73, h - 1.85]]) {
      const cx = x + s * (pw / 2 + 0.045);
      F.box('timber', cx - pw / 2, cx + pw / 2, y + py, y + py + ph, leafZ, leafZ + 0.018, { color: mixc2(colour, 0xffffff, 0.06), lod });
    }
    F.box('iron', x - 0.05, x + 0.05, y + 1.35, y + 1.47, leafZ, leafZ + 0.03, { color: 0x2a2a28, lod: 'near' });
  }
  // the frame round the leaf
  for (const s of [-1, 1]) F.box('timber', x + s * w / 2 - 0.05, x + s * w / 2 + 0.05, y, y + h, leafZ - 0.03, 0.0, { color: paint, lod });
  let top = y + h;
  if (fan === 'semi') {
    // a half-round fanlight: dark glass, a radiating fan of bars and a ring
    const R = w / 2, g = new THREE.CircleGeometry(R, 18, 0, PI);
    const uv = g.attributes.uv, [u0, v0, du, dv] = REG.win[0];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + (0.6 + uv.getY(i) * 0.4) * dv);
    g.translate(x, y + h + 0.06, -0.12);
    F.geo('signs', g, { uv: false, lod: 'far' });
    for (let i = 1; i < 6; i++) { const a = (i / 6) * PI; F.geo('timber', new THREE.BoxGeometry(0.025, R, 0.03).translate(0, R / 2, 0).rotateZ(a - PI / 2).translate(x, y + h + 0.06, -0.1), { color: paint, lod }); }
    F.geo('timber', new THREE.TorusGeometry(R, 0.035, 4, 18, PI).translate(x, y + h + 0.06, -0.1), { color: paint, lod });
    F.geo('timber', new THREE.TorusGeometry(R * 0.35, 0.02, 4, 10, PI).translate(x, y + h + 0.06, -0.1), { color: paint, lod: 'near' });
    F.box('timber', x - w / 2, x + w / 2, y + h, y + h + 0.06, -0.14, -0.02, { color: paint, lod });
    top = y + h + 0.06 + R;
  } else if (fan === 'rect') {
    F.panel('signs', x, y + h + 0.06, w, 0.42, -0.12, REG.win[0], { lod: 'far' });
    for (let i = 1; i < 4; i++) F.box('timber', x - w / 2 + (w * i) / 4 - 0.012, x - w / 2 + (w * i) / 4 + 0.012, y + h + 0.06, y + h + 0.48, -0.11, -0.08, { color: paint, lod });
    F.box('timber', x - w / 2, x + w / 2, y + h, y + h + 0.06, -0.14, -0.02, { color: paint, lod });
    top = y + h + 0.48;
  }
  if (kase === 'pediment' || kase === 'entablature') {
    // pilasters, a frieze and cornice, and a pediment on the grander
    const px = w / 2 + 0.2;
    for (const s of [-1, 1]) {
      F.box(caseKey, x + s * px - 0.13, x + s * px + 0.13, y, top + 0.05, -0.02, 0.07, { color: caseCol, lod: 'far' });
      F.box(caseKey, x + s * px - 0.16, x + s * px + 0.16, y, y + 0.22, -0.02, 0.09, { color: caseCol, lod });
      F.box(caseKey, x + s * px - 0.16, x + s * px + 0.16, top - 0.05, top + 0.05, -0.02, 0.1, { color: caseCol, lod });
    }
    F.box(caseKey, x - px - 0.2, x + px + 0.2, top + 0.05, top + 0.32, -0.02, 0.1, { color: caseCol, lod: 'far' });
    F.box(caseKey, x - px - 0.3, x + px + 0.3, top + 0.32, top + 0.42, -0.02, 0.2, { color: caseCol, lod: 'far' });
    top += 0.42;
    if (kase === 'pediment') {
      const pw = px + 0.3, ph = pw * 0.36, s = new THREE.Shape();
      s.moveTo(-pw, 0); s.lineTo(pw, 0); s.lineTo(0, ph); s.lineTo(-pw, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false }).translate(x, top, -0.02);
      F.geo(caseKey, g, { color: caseCol, lod: 'far' });
      top += ph;
    }
  } else if (kase === 'hood') {
    // a flat hood on two carved brackets
    for (const s of [-1, 1]) F.geo(caseKey, new THREE.BoxGeometry(0.1, 0.38, 0.4).translate(x + s * (w / 2 + 0.16), top + 0.04, 0.18), { color: caseCol, lod });
    F.box(caseKey, x - w / 2 - 0.35, x + w / 2 + 0.35, top + 0.22, top + 0.34, -0.02, 0.62, { color: caseCol, lod: 'far' });
    F.box('iron', x - w / 2 - 0.35, x + w / 2 + 0.35, top + 0.34, top + 0.37, -0.02, 0.64, { color: 0x4a4e4e, lod });
    top += 0.37;
  }
  // a boot scraper by the step
  F.box('iron', x + w / 2 + 0.05, x + w / 2 + 0.3, y - 0.3, y - 0.12, 0.25, 0.3, { color: 0x2a2826, lod: 'near' });
  return top;
}

/**
 * A pitched roof in a frame: eaves along local x from x0 to x1 at height eave, the front slope from
 * lz = zf out to the ridge at zr, the back slope down to zb, each overhanging a little. Tiles on
 * battens (the l17roof surface, u along the eaves, v up the slope), a ridge of half-round ridge
 * tiles, a cornice or a plain eaves board, the gable ends' triangles (wall) at x0 and x1.
 */
function pitchedRoof(F, { x0, x1, eave, zf, zb, ridge, colour = C.roof[0], over = 0.32, wallKey = 'brick', wall = null, gables = true, front = true, back = true, lod = 'far', moss = 0.5, cornice = true }) {
  const zr = (zf + zb) / 2, slope = (s0, s1, e0, e1) => {
    // a quad from the eaves line (z s0, y e0) to the ridge (z s1, y e1), x0..x1, overhanging the verges
    const L = Math.hypot(s1 - s0, e1 - e0), dz = (s1 - s0) / L, dy = (e1 - e0) / L;
    const za = s0 - dz * over, ya = e0 - dy * over, xa = x0 - 0.12, xb = x1 + 0.12, Lt = L + over;
    const g = new THREE.BufferGeometry(), t = 1.5;
    const pos = [xa, ya, za, xb, ya, za, xb, e1, s1, xa, e1, s1];
    const uv = [xa / t, 0, xb / t, 0, xb / t, Lt / t, xa / t, Lt / t];
    // colour: moss and lichen low down, darker under the ridge and at the eaves
    const c0 = lin(mixc2(colour, 0x6a6a3a, moss * 0.35), 0.86), c1 = lin(colour, 1.02);
    const col = [...c0, ...c0, ...c1, ...c1];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(s1 < s0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    F.geo('l17roof', g, { uv: false, lod });
  };
  if (front) slope(zf, zr, eave, ridge);
  if (back) slope(zb, zr, eave, ridge);
  // the ridge tiles
  F.geo('clay', new THREE.CylinderGeometry(0.12, 0.12, x1 - x0 + 0.24, 6, 1, false, 0, PI).rotateZ(PI / 2).rotateX(PI / 2).translate((x0 + x1) / 2, ridge + 0.02, zr), { color: mixc2(colour, 0x5a3a2a, 0.3), lod: 'mid' });
  if (gables) for (const gx of [x0, x1]) {
    const s = new THREE.Shape();
    s.moveTo(zb, 0); s.lineTo(zf, 0); s.lineTo(zr, ridge - eave); s.lineTo(zb, 0);
    const g = new THREE.ShapeGeometry(s);
    // in the shape's plane (z, y): turn it to stand across x at gx, both faces
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const sz = p.getX(i), sy = p.getY(i); p.setXYZ(i, gx, eave + sy, sz); }
    g.computeVertexNormals();
    const g2 = g.clone(); g2.index && g2.setIndex([...g2.index.array].reverse());
    g2.computeVertexNormals();
    F.geo(wallKey, g, { color: wall ?? C.brick[0], lod });
    F.geo(wallKey, g2, { color: wall ?? C.brick[0], lod });
  }
  if (cornice && front) {
    // a moulded timber cornice along the front eaves, white; small blocks under it (modillions) near to
    F.box('timber', x0, x1, eave - 0.26, eave - 0.02, zf, zf + 0.22, { color: C.paint, lod });
    F.box('timber', x0 - 0.05, x1 + 0.05, eave - 0.06, eave + 0.04, zf, zf + 0.34, { color: C.paint, lod });
    if (!LOW) for (let mx = x0 + 0.2; mx < x1 - 0.1; mx += 0.4) F.box('timber', mx - 0.04, mx + 0.04, eave - 0.15, eave - 0.06, zf + 0.15, zf + 0.3, { color: C.paint, lod: 'near' });
  }
}

/** A dormer on a front slope: its cheeks, a small sash or casement, a little pitched roof of its own. */
function dormer(F, x, yBase, zFace, { w = 0.95, h = 1.25, colour = C.roof[0], paint = C.paint, glass = 0, lod = 'mid' } = {}) {
  F.box('l17roof', x - w / 2 - 0.08, x + w / 2 + 0.08, yBase, yBase + h, zFace - 1.4, zFace, { color: mixc2(colour, 0x4a4a4a, 0.25), lod: 'far', tile: 1.5 });
  sashWindow(F, x, yBase + 0.12, w - 0.2, h - 0.3, { cols: 2, up: 2, down: 2, paint, glass, head: null, rec: 0.06, sill: false, lod });
  // its own roof
  const s = new THREE.Shape(), rw = w / 2 + 0.18;
  s.moveTo(-rw, 0); s.lineTo(rw, 0); s.lineTo(0, 0.5); s.lineTo(-rw, 0);
  F.geo('l17roof', new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }).translate(x, yBase + h - 0.04, zFace - 1.5), { color: colour, lod: 'far' });
}

/** A chimney stack standing at (x, z) in a frame from y0 to y1: oversailing courses, a flaunching, pots. */
function chimney(F, x, lz, y0, y1, { w = 1.2, d = 0.75, pots = 2, colour = C.brick[0], r, lod = 'far', smoke = null } = {}) {
  F.box('brick', x - w / 2, x + w / 2, y0, y1, lz - d / 2, lz + d / 2, { color: colour, lod, seg: 0.9, paint: (xx, yy) => (yy > y1 - 0.8 ? 0.62 + 0.38 * (y1 - yy) / 0.8 : 1) });
  F.box('brick', x - w / 2 - 0.06, x + w / 2 + 0.06, y1 - 0.42, y1 - 0.3, lz - d / 2 - 0.06, lz + d / 2 + 0.06, { color: mixc2(colour, C.soot, 0.35), lod: 'mid' });
  F.box('brick', x - w / 2 - 0.06, x + w / 2 + 0.06, y1 - 0.12, y1, lz - d / 2 - 0.06, lz + d / 2 + 0.06, { color: mixc2(colour, C.soot, 0.5), lod: 'mid' });
  for (let i = 0; i < pots; i++) {
    const px = x - w / 2 + (w * (i + 0.5)) / pots, ph = 0.4 + (r ? r() * 0.35 : 0.2);
    F.geo('clay', latheGeo([[0.0, 0], [0.13, 0], [0.15, 0.05], [0.12, ph * 0.5], [0.1, ph - 0.06], [0.13, ph - 0.03], [0.12, ph], [0.08, ph]], 8, 0.6).translate(px, y1, lz), { color: mixc2(0xb0704a, 0x3a2a22, (r ? r() : 0.5) * 0.5), lod: 'mid', uv: false });
    if (smoke) { const [wx, wz] = F.toWorld(px, lz); smoke.push([wx, F.y0 + y1 + ph, wz]); }
  }
}

/** The smoke of the morning's fires: chimney tops [x, y, z] that smoke (filled as the houses are built). */
const SMOKE = [];

/**
 * A shop front on the ground floor at x (its middle), w wide, from the floor fl: a bow window of
 * small panes on a panelled stall-board, its own cornice and leaded top, or a flat front in the wall;
 * the fascia over it with the trade in gilt letters. Returns the fascia's top.
 */
function shopFront(F, x, fl, w, trade, { bow = true, paint = C.paint, lod = 'mid' } = {}) {
  const gy0 = fl + 0.55, gy1 = fl + 2.45, out = bow ? 0.5 : 0, cw = w * 0.58, side = (w - cw) / 2, sideL = Math.hypot(side, out), ang = Math.atan2(out, side);
  const disp = REG.show[trade] ?? REG.show.chemist;
  // the faces: [centre x, z, length, turn, u0, u1 of the display]
  const faces = bow ? [[x - cw / 2 - side / 2, out / 2, sideL, ang, 0, 0.22], [x, out, cw, 0, 0.22, 0.78], [x + cw / 2 + side / 2, out / 2, sideL, -ang, 0.78, 1]] : [[x, -0.08, w, 0, 0, 1]];
  for (const [fx, fz, L, a, u0, u1] of faces) {
    const g = new THREE.PlaneGeometry(L, gy1 - gy0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, disp[0] + (u0 + uv.getX(i) * (u1 - u0)) * disp[2], disp[1] + uv.getY(i) * disp[3]);
    g.rotateY(a).translate(fx, (gy0 + gy1) / 2, fz);
    F.geo('signs', g, { uv: false, lod: 'far' });
    // the bars: small panes about 0.3 x 0.36, and the frame round the face
    const nx = Math.max(2, Math.round(L / 0.3)), ny = Math.round((gy1 - gy0) / 0.36);
    const bar = (bw, bh, lx, ly) => F.geo('timber', new THREE.BoxGeometry(bw, bh, 0.035).translate(lx, ly, 0.015).rotateY(a).translate(fx, 0, fz), { color: paint, lod });
    for (let i = 1; i < nx; i++) bar(0.024, gy1 - gy0, -L / 2 + (L * i) / nx, (gy0 + gy1) / 2);
    for (let j = 1; j < ny; j++) bar(L, 0.024, 0, gy0 + ((gy1 - gy0) * j) / ny);
    for (const s of [-1, 1]) bar(0.07, gy1 - gy0, s * (L / 2 - 0.035), (gy0 + gy1) / 2);
  }
  // the stall-board under the glass and the top over it: the plan of the bow, extruded
  const plan = (pad) => { const s = new THREE.Shape(); s.moveTo(x - w / 2 - pad, 0); s.lineTo(x - cw / 2 - pad * 0.4, -(out + pad)); s.lineTo(x + cw / 2 + pad * 0.4, -(out + pad)); s.lineTo(x + w / 2 + pad, 0); s.lineTo(x - w / 2 - pad, 0); return s; };
  if (bow) {
    F.geo('timber', new THREE.ExtrudeGeometry(plan(0.02), { depth: gy0 - fl + 0.3, bevelEnabled: false }).rotateX(-PI / 2).translate(0, fl - 0.3, 0), { color: paint, lod: 'far' });
    F.geo('timber', new THREE.ExtrudeGeometry(plan(0.12), { depth: 0.22, bevelEnabled: false }).rotateX(-PI / 2).translate(0, gy1, 0), { color: paint, lod: 'far' });
    F.geo('iron', new THREE.ExtrudeGeometry(plan(0.14), { depth: 0.04, bevelEnabled: false }).rotateX(-PI / 2).translate(0, gy1 + 0.22, 0), { color: 0x6a7070, lod: 'mid' });
  } else {
    F.box('timber', x - w / 2 - 0.05, x + w / 2 + 0.05, fl - 0.3, gy0, -0.1, 0.06, { color: paint, lod: 'far' });
    F.box('timber', x - w / 2 - 0.15, x + w / 2 + 0.15, gy1, gy1 + 0.2, -0.05, 0.2, { color: paint, lod: 'far' });
  }
  // the fascia with the trade's name, a cornice over it
  const fy = gy1 + 0.3;
  F.panel('signs', x, fy, w + 0.5, 0.42, 0.03, REG.fascia[trade] ?? REG.fascia.chemist, { lod: 'mid' });
  F.box('timber', x - w / 2 - 0.35, x + w / 2 + 0.35, fy - 0.06, fy, -0.02, 0.06, { color: paint, lod: 'mid' });
  F.box('timber', x - w / 2 - 0.4, x + w / 2 + 0.4, fy + 0.42, fy + 0.56, -0.02, 0.14, { color: paint, lod: 'far' });
  return fy + 0.56;
}

/** A sign on an iron bracket out over the footway: the bracket, its scroll, the board hanging from two eyes. */
function hangingSign(F, x, y, region, { len = 1.2, size = 0.62, lod = 'mid' } = {}) {
  F.geo('iron', new THREE.BoxGeometry(0.04, 0.04, len).translate(x, y, len / 2), { color: 0x22221e, lod });
  F.geo('iron', new THREE.BoxGeometry(0.03, 0.03, len * 0.75).rotateX(-0.55).translate(x, y - 0.22, len * 0.33), { color: 0x22221e, lod });
  F.geo('iron', new THREE.TorusGeometry(0.12, 0.012, 4, 12).rotateY(PI / 2).translate(x, y - 0.1, 0.25), { color: 0x22221e, lod: 'near' });
  const bx = len * 0.6;
  for (const s of [-1, 1]) F.geo('iron', new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4).translate(x, y - 0.07, bx + s * size * 0.35), { color: 0x22221e, lod: 'near' });
  const board = new THREE.BoxGeometry(0.05, size, size).translate(x, y - 0.13 - size / 2, bx);
  const uv = board.attributes.uv, n = board.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5;
    uv.setXY(i, side ? region[0] + uv.getX(i) * region[2] : REG.dark[0] + 0.01, side ? region[1] + uv.getY(i) * region[3] : REG.dark[1] + 0.01);
  }
  F.geo('signs', board, { uv: false, lod });
}

/**
 * One house of the terraces, its own: brick (red, brown, plum; Flemish bond), rendered and
 * limewashed (cream, buff, ochre, pink), or an older timber-framed house with its upper storeys
 * jettied out over the footway. Sash windows in rows by the floors, smaller up top; a door with its
 * case and fanlight, the step; a shop front in some, with its fascia and sign; a cornice and a tiled
 * roof with dormers, or a parapet; a gable to the street on the old ones; chimneys on the party walls.
 */
function house(K, p, low) {
  const r = chance(p.seed), Wd = p.b - p.a, mid = (p.a + p.b) / 2, D = p.depth, H = p.h, fl = 0.3;
  const [ox, oz] = plotAt(p, mid, 0), base = Math.min(K.gy(ox, oz), K.gy(...plotAt(p, p.a, 0)), K.gy(...plotAt(p, p.b, 0)));
  const F = frame(K, p.face, ox, oz, base);
  const sgn = { E: -1, W: 1, S: 1, N: -1 }[p.face], lxOf = (u) => (u - mid) * sgn;
  const timber = p.style === 'timber', render = p.style === 'render';
  const wallKey = render ? 'plaster' : 'brick', wallCol = render ? r.pick(C.render) : r.pick(C.brick);
  const paint = r() < 0.78 ? C.paint : r.pick([0xcfc6b0, 0xd8cdb0, 0xb8b0a0]);
  const P = weather(K.gy, base + H, render ? 0.8 : 1);
  const floors = p.storeys === 3 ? [fl, fl + (H - fl) * 0.35, fl + (H - fl) * 0.68] : [fl, fl + (H - fl) * 0.5];
  const top = (i) => (i + 1 < floors.length ? floors[i + 1] : H);
  const n = Math.max(1, Math.round((Wd - 0.6) / 2.25)), bays = Array.from({ length: n }, (_, i) => -Wd / 2 + (Wd * (i + 0.5)) / n);
  const doorX = Math.max(-Wd / 2 + 0.8, Math.min(Wd / 2 - 0.8, lxOf(p.door))), shopW = p.shop ? Math.min(2.6, Wd * 0.42) : 0, shopX = p.shop ? lxOf(shopAt(p)) : null;
  const jet = timber && p.storeys >= 2 ? 0.42 : 0;
  const glassOf = () => Math.floor(r() * 8);

  // the body of the house behind its front (its back and its flanks show where the neighbours are lower)
  F.box(timber ? 'brick' : wallKey, -Wd / 2 + 0.01, Wd / 2 - 0.01, -0.6, H, -D, -0.39, { color: timber ? mixc2(C.brick[3], 0x7a6050, 0.4) : wallCol, seg: 1.4, paint: P });

  // ── The ground floor: door, windows or the shop
  const holes = [], doorW = 1.0, doorH = 2.2, fan = r() < 0.55 ? 'semi' : r() < 0.6 ? 'rect' : null;
  const doorTop = fl + doorH + (fan === 'semi' ? 0.06 + doorW / 2 : fan === 'rect' ? 0.48 : 0);
  holes.push({ x0: doorX - doorW / 2, x1: doorX + doorW / 2, y0: fl, y1: doorTop });
  if (p.shop) holes.push({ x0: shopX - shopW / 2, x1: shopX + shopW / 2, y0: fl + 0.5, y1: fl + 2.5 });
  const gwH = Math.min(1.85, floors[1] - fl - 1.05), gWins = bays.filter((bx) => Math.abs(bx - doorX) > 1.25 && !(p.shop && Math.abs(bx - shopX) < shopW / 2 + 0.75));
  for (const bx of gWins) holes.push({ x0: bx - 0.5, x1: bx + 0.5, y0: fl + 0.8, y1: fl + 0.8 + gwH });
  // upper floors
  const up = [];
  for (let i = 1; i < floors.length; i++) {
    const fh = top(i) - floors[i], wh = i === 1 ? Math.min(2.15, fh - 0.95) : Math.min(1.5, fh - 0.85), ww = i === 1 ? 1.0 : 0.92;
    for (const bx of bays) up.push({ i, x: bx, w: timber ? 0.9 : ww, y: floors[i] + (i === 1 ? 0.6 : 0.5), h: timber ? Math.min(1.25, wh) : wh });
  }
  if (timber) {
    // brick below, plastered and framed above, jettied
    wallWith(F, 'brick', -Wd / 2, Wd / 2, -0.6, floors[1], 0.4, holes, { color: mixc2(wallCol, 0x6a5040, 0.3), seg: 0.8, paint: P });
    const J = frame(K, p.face, ...F.toWorld(0, jet), base);
    const uh = up.map((u) => ({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h }));
    const lime = r.pick([0xe8dcc0, 0xe4d2a8, 0xdcc89c, 0xe8e0d0]), oak = r.pick([0x5a4a3a, 0x4a3c30, 0x6a5848]);
    wallWith(J, 'plaster', -Wd / 2, Wd / 2, floors[1], H, 0.4 + jet, uh, { color: lime, seg: 0.9, paint: weather(K.gy, base + H, 0.6) });
    // the bressumer and the joists' ends under the jetty
    F.box('timber', -Wd / 2, Wd / 2, floors[1] - 0.26, floors[1] + 0.02, -0.1, jet + 0.06, { color: oak, lod: 'far' });
    for (let x = -Wd / 2 + 0.25; x < Wd / 2; x += 0.42) F.box('timber', x - 0.06, x + 0.06, floors[1] - 0.38, floors[1] - 0.26, -0.05, jet - 0.02, { color: oak, lod: 'mid' });
    // the frame on the face: posts, rails, close studs between the windows, braces at the ends
    const posts = [-Wd / 2 + 0.1, Wd / 2 - 0.1, ...bays.slice(0, -1).map((b, i) => (b + bays[i + 1]) / 2)];
    for (const x of posts) J.box('timber', x - 0.1, x + 0.1, floors[1], H, -0.02, 0.035, { color: oak, lod: 'far' });
    for (let i = 1; i < floors.length; i++) for (const y of [floors[i] + 0.05, floors[i] + 0.55, top(i) - 0.15]) J.box('timber', -Wd / 2, Wd / 2, y - 0.08, y + 0.08, -0.02, 0.03, { color: oak, lod: 'mid' });
    for (let x = -Wd / 2 + 0.3; x < Wd / 2 - 0.2; x += 0.5) {
      if (up.some((u) => Math.abs(x - u.x) < u.w / 2 + 0.08)) continue;
      for (let i = 1; i < floors.length; i++) J.box('timber', x - 0.06, x + 0.06, floors[i] + 0.55, top(i) - 0.15, -0.02, 0.025, { color: oak, lod: 'mid' });
    }
    for (const s of [-1, 1]) J.geo('timber', new THREE.BoxGeometry(0.12, Math.hypot(1.1, top(1) - floors[1] - 0.7), 0.05).rotateZ(s * Math.atan2(1.1, top(1) - floors[1] - 0.7)).translate(s * (Wd / 2 - 0.75), (floors[1] + top(1)) / 2 + 0.2, 0.01), { color: oak, lod: 'mid' });
    for (const u of up) sashWindow(J, u.x, u.y, u.w, u.h, { cols: 2, up: 2, down: 2, paint: 0x4a3a2c, glass: glassOf(), head: null, rec: 0.07, sill: false });
  } else {
    // one wall, all its floors, all its openings; a plinth, a band at the first floor, a cornice
    for (const u of up) holes.push({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h });
    const wallTop = p.roof === 'parapet' ? H + 0.85 : H;
    wallWith(F, wallKey, -Wd / 2, Wd / 2, -0.6, wallTop, 0.4, holes, { color: wallCol, seg: 0.8, paint: P });
    F.box(render ? 'stone' : 'brick', -Wd / 2, Wd / 2, -0.6, fl - 0.05, 0, 0.04, { color: render ? C.stoneDark : mixc2(wallCol, 0x3a2a22, 0.3), lod: 'mid' });
    if (p.storeys === 3) F.box('stone', -Wd / 2, Wd / 2, floors[1] - 0.1, floors[1] + 0.06, -0.02, 0.05, { color: render ? mixc2(wallCol, 0xffffff, 0.3) : C.stone, lod: 'far' });
    if (p.roof === 'parapet') {
      F.box('stone', -Wd / 2, Wd / 2, H - 0.22, H + 0.02, -0.02, 0.18, { color: C.stone, lod: 'far' });
      F.box('stone', -Wd / 2, Wd / 2, wallTop, wallTop + 0.1, -0.42, 0.05, { color: C.stone, lod: 'far' });
    }
    for (const u of up) {
      sashWindow(F, u.x, u.y, u.w, u.h, { cols: 3, up: u.i === 1 && u.h > 1.9 ? 2 : 2, down: u.i === 1 && u.h > 1.9 ? 3 : 2, paint, glass: glassOf(), head: render ? 'architrave' : 'arch', wall: wallCol, open: r() < 0.15 ? 1 : 0 });
      if (r() < 0.55) streak(F, wallKey, wallCol, u.x, u.y - 0.08, u.w * (0.5 + r() * 0.4), 0.5 + r() * 0.9);
    }
  }
  for (const bx of gWins) sashWindow(F, bx, fl + 0.8, 1.0, gwH, { cols: 3, up: 2, down: 2, paint, glass: glassOf(), head: timber ? null : render ? 'architrave' : 'arch', wall: wallCol });
  grimeRun(F, timber ? 'brick' : wallKey, timber ? mixc2(wallCol, 0x6a5040, 0.3) : wallCol, -Wd / 2, Wd / 2, holes.filter((h) => h.y0 < 1));
  // the door and its case; the step
  const kase = timber ? null : r.pick(['pediment', 'entablature', 'hood', 'hood', null]);
  frontDoor(F, doorX, fl, doorW, doorH, { colour: r.pick(C.doors), fan, kase, paint, ajar: r() < 0.12, stone: !timber && r() < 0.3 });
  F.box('stone', doorX - 0.75, doorX + 0.75, -0.5, fl, 0, 0.6, { color: mixc2(C.stone, 0x8a8070, 0.3), lod: 'far' });
  if (p.shop) {
    const fTop = shopFront(F, shopX, fl, shopW, p.shop, { bow: r() < 0.65, paint });
    const reg = { grocer: REG.loaf, books: REG.bookSign }[p.shop];
    if (reg) hangingSign(F, shopX + (shopX > doorX ? 1 : -1) * (shopW / 2 + 0.3), Math.max(fTop + 0.4, floors[1] + 0.3), reg);
  }

  // ── The roof
  const roofCol = p.roof === 'parapet' && r() < 0.6 ? mixc2(C.slate, 0x6a6a70, r()) : r.pick(C.roof), pitch = timber ? 0.95 : 0.85;
  if (p.roof === 'gable') {
    // the gable to the street: the ridge runs back from the front
    const gface = p.face === 'E' || p.face === 'W' ? 'S' : 'W', G2 = frame(K, gface, ox, oz, base);
    const back = p.face === 'E' || p.face === 'S' ? -D : D, fr = p.face === 'E' || p.face === 'S' ? jet : -jet;
    const [gx0, gx1] = [Math.min(back, fr), Math.max(back, fr)];
    const ridge = H + (Wd / 2) * pitch;
    pitchedRoof(G2, { x0: gx0, x1: gx1, eave: H, zf: Wd / 2, zb: -Wd / 2, ridge, colour: roofCol, wallKey: 'plaster', wall: timber ? 0xe4d6b4 : wallCol, cornice: false, over: 0.28 });
    // the gable's own timbers: a collar, a king post, the bargeboards
    const gy0 = H;
    F.box('timber', -Wd * 0.3, Wd * 0.3, gy0 + (Wd / 2) * pitch * 0.4 - 0.08, gy0 + (Wd / 2) * pitch * 0.4 + 0.08, jet - 0.02, jet + 0.03, { color: 0x4a3c30, lod: 'mid' });
    F.box('timber', -0.08, 0.08, gy0, ridge - 0.1, jet - 0.02, jet + 0.03, { color: 0x4a3c30, lod: 'mid' });
    for (const s of [-1, 1]) F.geo('timber', new THREE.BoxGeometry(Math.hypot(Wd / 2 + 0.3, (Wd / 2 + 0.3) * pitch), 0.24, 0.06).rotateZ(s * -Math.atan(pitch)).translate(s * (Wd / 4 + 0.15), H + (Wd / 4 - 0.15) * pitch, jet + 0.32), { color: 0x4a3c30, lod: 'mid' });
    sashWindow(F, 0, H + 0.3, 0.8, 1.0, { cols: 2, up: 1, down: 1, paint: 0x4a3a2c, glass: glassOf(), head: null, rec: -(jet + 0.035), sill: false });
    chimney(F, (r() - 0.5) * 0.6, -D * 0.55, H, ridge + 1.0, { r, colour: mixc2(C.brick[1], 0x5a4a40, 0.3), pots: 1 + Math.floor(r() * 2), smoke: r() < 0.4 ? SMOKE : null });
  } else {
    const zf = p.roof === 'parapet' ? -0.45 : jet, double = D > 9.5, half = double ? (D + zf) / 2 : D + zf;
    const piles = double ? [[zf, zf - half], [zf - half, -D]] : [[zf, -D]];
    let ridgeTop = 0;
    piles.forEach(([a, b], i) => {
      const ridge = H + (Math.abs(a - b) / 2) * pitch;
      ridgeTop = Math.max(ridgeTop, ridge);
      pitchedRoof(F, { x0: -Wd / 2, x1: Wd / 2, eave: H, zf: a, zb: b, ridge, colour: roofCol, wallKey: timber ? 'brick' : wallKey, wall: timber ? mixc2(C.brick[3], 0x7a6050, 0.4) : wallCol, cornice: i === 0 && p.roof !== 'parapet' && !timber, over: p.roof === 'parapet' && i === 0 ? 0.05 : 0.3 });
    });
    // dormers in the front slope
    const nd = Wd > 7 ? (r() < 0.6 ? 2 : 1) : r() < 0.6 ? 1 : 0;
    const dz = zf - 0.9, dy = H + 0.9 * pitch - 0.1;
    for (let i = 0; i < nd; i++) dormer(F, nd === 1 ? bays[Math.floor(bays.length / 2)] : bays[i === 0 ? 0 : bays.length - 1], dy, dz, { colour: roofCol, paint, glass: glassOf() });
    // the stacks on the party walls, at the ridges
    const ends = r() < 0.5 ? [-1, 1] : [r() < 0.5 ? -1 : 1];
    for (const e of ends) {
      const [a, b] = piles[0];
      chimney(F, e * (Wd / 2 - 0.55), (a + b) / 2, H, ridgeTop + 1.0 + r() * 0.4, { r, colour: mixc2(wallKey === 'brick' ? wallCol : C.brick[1], 0x6a5040, 0.25), pots: 1 + Math.floor(r() * 3), w: 1.1 + r() * 0.5, smoke: r() < 0.35 ? SMOKE : null });
    }
  }
  // windows at the back where the chemist's yard looks over the wall
  if (p.face === 'E' && p.z0 < 12 && p.z1 > -32) {
    const BF = frame(K, 'W', ...F.toWorld(0, -D), base);
    for (let i = 1; i < floors.length; i++) for (const bx of bays) sashWindow(BF, -bx, floors[i] + 0.6, 0.9, Math.min(1.7, top(i) - floors[i] - 0.9), { cols: 3, up: 2, down: 2, paint, glass: glassOf(), head: null, rec: -0.04, sill: false, lod: 'mid' });
  }
  void low;
}

// ── The ground: cobbles in the street, the market place, the passage and the yard; flagged
// footways behind their kerbs; earth and grass in the garden and beyond the town.
const inRect = (x, z, R) => x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1;
const FOOT_W = { x0: STREET.west - 0.6, x1: STREET.kerbW, z0: STREET.z0, z1: STREET.z1 };
const FOOT_E = [{ x0: STREET.kerbE, x1: STREET.east + 0.6, z0: STREET.z0, z1: SQUARE.z0 + 0.6 }, { x0: STREET.kerbE, x1: STREET.east + 0.6, z0: SQUARE.z1 - 0.6, z1: STREET.z1 }];
const GARDEN = { x0: -19.5, x1: -9.6, z0: -3.2, z1: 4.9 };
function groundKind(x, z) {
  if (inRect(x, z, FOOT_W) || FOOT_E.some((R) => inRect(x, z, R))) return 'flags';
  if (x > SQUARE.x0 && x < SQUARE.x1 + 1 && z > SQUARE.z0 - 0.6 && z < SQUARE.z1 + 0.6) return 'l17cobble';
  if (x > STREET.kerbW && x < STREET.kerbE && z > STREET.z0 - 3 && z < STREET.z1 + 3) return 'l17cobble';
  if (x >= STREET.kerbE && x <= SQUARE.x0 + 0.6 && z > SQUARE.z0 && z < SQUARE.z1) return 'l17cobble';
  if (inRect(x, z, PASSAGE) || (x > PASSAGE.x0 - 1 && x < STREET.west && z > PASSAGE.z0 && z < PASSAGE.z1)) return 'l17cobble';
  if (inRect(x, z, YARD) && !inRect(x, z, GARDEN)) return 'l17cobble';
  return 'earth';
}
function ground(K, G, B, low, r) {
  const { wb, gy } = K, cell = low ? 2 : 1;
  const area = { x0: B.x0 - 6, x1: B.x1 + 14, z0: B.z0 - 10, z1: B.z1 + 12 };
  const noise = (x, z) => Math.sin(x * 0.37 + z * 0.11) * 0.5 + Math.sin(x * 0.07 - z * 0.23 + 1.3) * 0.5;
  const paint = {
    l17cobble: (x, y, z) => {
      let f = 0.92 + 0.1 * noise(x, z);
      if (x > STREET.kerbW && x < STREET.kerbE) {
        const rut = Math.min(Math.abs(x - 12.4), Math.abs(x - 19.6));
        if (rut < 0.8) f *= 0.82 + 0.18 * (rut / 0.8);           // the wheel ruts, darker and wetter
        if (Math.abs(x - STREET.kennel) < 0.9) f *= 0.72;       // the kennel down the middle
        f *= 0.95 + 0.05 * Math.sin(z * 0.9);
      }
      if (inRect(x, z, YARD)) f *= 0.9 + 0.1 * Math.min(1, (x - YARD.x0) / 3) * Math.min(1, (z - YARD.z0) / 3);
      return [f * 0.98, f, f * 0.96];
    },
    flags: (x, y, z) => { const f = 0.88 + 0.1 * noise(x * 2.1, z * 1.7); return [f, f * 0.98, f * 0.94]; },
    earth: (x, y, z) => {
      if (inRect(x, z, GARDEN)) return [0.46, 0.4, 0.34];
      const town = x > -26 && x < 60 && z > -104 && z < 100;
      const green = town ? 0.35 : 0.85;
      const k = 0.9 + 0.12 * noise(x * 0.3, z * 0.3);
      return [k * (1 - green * 0.32), k * (1 + green * 0.12), k * (1 - green * 0.45)];
    },
  };
  const C2 = wb.chunk.far;
  for (const key of ['earth', 'l17cobble', 'flags']) {
    for (let x = Math.floor(area.x0 / C2) * C2; x < area.x1; x += C2) for (let z = Math.floor(area.z0 / C2) * C2; z < area.z1; z += C2) {
      const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + C2), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + C2) };
      if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
      const g = groundGeometry(G, t, cell, { tile: key === 'flags' ? 1.8 : key === 'earth' ? 3 : 2.4, skip: (cx, cz) => groundKind(cx, cz) !== key });
      if (!g.index.count) { g.dispose(); continue; }
      wb.add(key, g, {}, { paint: paint[key], color: 0xffffff });
    }
  }
  // the country round the town: a coarse apron of meadow out to the hills
  {
    const out = { x0: -760, x1: 780, z0: -760, z1: 760 }, inner = { x0: area.x0 + 10, x1: area.x1 - 10, z0: area.z0 + 10, z1: area.z1 - 10 };
    const g = groundGeometry(G, out, low ? 24 : 14, { tile: 12, drop: 0.08, skip: (x, z) => inRect(x, z, inner) });
    wb.add('earth', g, {}, { paint: (x, y, z) => { const k = 0.85 + 0.15 * noise(x * 0.05, z * 0.05); return [k * 0.66, k * 1.1, k * 0.5]; } });
  }
  // the kerbs: long stones on edge along each footway, a little uneven
  for (const [kx, z0, z1, s] of [[STREET.kerbW, STREET.z0, STREET.z1, 1], [STREET.kerbE, STREET.z0, SQUARE.z0, -1], [STREET.kerbE, SQUARE.z1, STREET.z1, -1]]) {
    for (let z = z0, z2; z < z1; z = z2) {
      z2 = Math.min(z1, z + 0.9 + r() * 0.5);
      const yTop = gy(kx - s * 0.5, (z + z2) / 2) + 0.01;
      K.box('stone', kx - 0.15, kx + 0.15, yTop - 0.3, yTop, z + 0.006, z2 - 0.006, { color: mixc2(0xa09684, 0x7a766c, r()), lod: 'mid' });
    }
  }
  // the kennel: a channel of laid stones down the middle, a trickle of water in its lower stretches
  wb.add('stone', strip([[STREET.kennel, STREET.z0 + 1], [STREET.kennel, STREET.z1 - 1]], 0.42, (x, z) => gy(x, z) + 0.006, { tile: 1, step: 2 }), {}, { color: 0x5e5a52, lod: 'mid' });
  // puddles from the night's rain in the hollows of the street and the yard
  // (long and thin along the kennel and the ruts, small and dark in the yard)
  for (const [x, z, s, e] of [[16.0, -44, 0.9, 5], [16.0, 3, 0.8, 7], [16.1, 31, 0.9, 6], [16.0, 70, 0.8, 5], [12.3, -16, 0.7, 3], [19.7, 6, 0.6, 3.5], [33.5, 12.5, 1.2, 1.6], [26.5, -8, 0.8, 1.5], [-11.8, -6.2, 0.7, 1.4], [19.6, -62, 0.7, 3], [12.5, 58, 0.6, 2.5]]) {
    const g = new THREE.CircleGeometry(1, 24).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), d = 0.8 + 0.2 * Math.sin(a * 3 + x) * Math.sin(a * 5 + z); p.setX(i, p.getX(i) * d * s); p.setZ(i, p.getZ(i) * d * s * e); }
    g.scale(0.65, 1, 0.65).translate(x, gy(x, z) + 0.022, z);
    wb.add('water', g, {}, { color: 0xffffff, fx: 0, lod: 'mid' });
  }
  // stray cobbles, straw and dung on the street; weeds and grass at the walls' feet and between the
  // stones at the edges (near to only)
  const tufts = [], stones = [], straw = [];
  const n = Math.round((low ? 1800 : 4200));
  for (let i = 0; i < n; i++) {
    const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0), kind = groundKind(x, z);
    if (inRect(x, z, { x0: -7.2, x1: 7.0, z0: -18, z1: 0.6 })) continue; // the house
    if (PLOTS.some((p) => inRect(x, z, p)) || inRect(x, z, INN) || (x > MARKET_HOUSE.x0 && x < MARKET_HOUSE.x1 && z > MARKET_HOUSE.z0 && z < MARKET_HOUSE.z1)) continue;
    const y = gy(x, z);
    const edge = Math.min(Math.abs(x - STREET.west), Math.abs(x - STREET.east), Math.abs(x - YARD.x0), Math.abs(z - YARD.z0), Math.abs(z - YARD.z1), Math.abs(x - HOUSE.x0));
    if (kind === 'earth') { if (r() < 0.6) tufts.push({ x, y: y - 0.02, z, ry: r() * 3, sx: 0.5 + r() * 0.6, sy: 0.3 + r() * 0.4, sz: 0.5 + r() * 0.6, color: lin(0xffffff, 0.8 + r() * 0.3), green: r() < 0.6 }); continue; }
    if (edge < 0.7 && r() < 0.8) tufts.push({ x, y: y - 0.02, z, ry: r() * 3, sx: 0.35 + r() * 0.4, sy: 0.2 + r() * 0.35, sz: 0.35 + r() * 0.4, color: lin(0xffffff, 0.7 + r() * 0.3), green: r() < 0.7 });
    else if (kind === 'l17cobble' && r() < 0.35) straw.push({ x, y: y + 0.005, z, ry: r() * 6, s: 0.6 + r() * 0.8, color: r() < 0.4 ? 0x4a3a22 : mixc2(0xc8b070, 0x8a7a50, r()) });
    else if (r() < 0.2) stones.push({ x, y: y + 0.01, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 0.9, color: mixc2(0x8a8478, 0x5a544c, r()) });
  }
  // grass along the walls of the yard and the churchyard, thicker
  for (let i = 0; i < (low ? 120 : 320); i++) {
    const side = Math.floor(r() * 3), t = r();
    const [x, z] = side === 0 ? [YARD.x0 + 0.2 + r() * 0.5, YARD.z0 + t * (YARD.z1 - YARD.z0)] : side === 1 ? [YARD.x0 + t * (HOUSE.x0 - YARD.x0), YARD.z0 + 0.2 + r() * 0.5] : [YARD.x0 + t * 17, YARD.z1 - 0.2 - r() * 0.5];
    tufts.push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.5 + r() * 0.5, sy: 0.3 + r() * 0.5, sz: 0.5 + r() * 0.5, color: lin(0xffffff, 0.75 + r() * 0.3), green: r() < 0.75 });
  }
  wb.inst('crop', clumpGeo(1, 1, CROP.grass, 3, 0.5), tufts.filter((q) => !q.green), { lod: 'near' });
  wb.inst('crop', clumpGeo(1, 1, CROP.green, 3, 0.5), tufts.filter((q) => q.green), { lod: 'near' });
  wb.inst('rock', lumpGeo(0.07, 3, { rough: 0.3 }), stones, { lod: 'near' });
  wb.inst('reed', boxGeo(0.25, 0.012, 0.06, 0.5), straw, { lod: 'near' });
}

// ── The chemist's house: red brick, three storeys and garrets behind a parapet, five bays to the
// street; the lab's door and two windows on the ground floor, a window bricked up against the tax,
// the house door with its pedimented case and fanlight, the shop's bow window, fascia and gilt sign.
function chemistsHouse(K, low) {
  const brick = 0x9a5640, rubbed = 0xc87a52, paint = C.paint, zc = (HOUSE.z0 + HOUSE.z1) / 2, Wd = HOUSE.z1 - HOUSE.z0, D = HOUSE.x1 - HOUSE.x0;
  const P = weather(K.gy, HOUSE.eaves, 1);
  const lx = (z) => zc - z; // the street front's frame runs north as x grows
  const F = frame(K, 'E', HOUSE.front, zc, 0);
  const labEnd = lx(-11.4);
  const fl = 0;
  // ground floor: a skin of brick over the lab's own wall, its openings matching the lab's
  const labHoles = [
    { x0: lx(DOORS.east.at + DOORS.east.w / 2), x1: lx(DOORS.east.at - DOORS.east.w / 2), y0: 0, y1: DOORS.east.h },
    ...[-2.6, -5.6].map((z) => ({ x0: lx(z + 0.55), x1: lx(z - 0.55), y0: 1.0, y1: 3.3 })),
    { x0: lx(-8.6 + 0.55), x1: lx(-8.6 - 0.55), y0: 1.0, y1: 3.3 },
  ];
  grimeRun(F, 'brick', brick, -Wd / 2, Wd / 2, [...labHoles, { x0: lx(-11.6) - 0.85, x1: lx(-11.6) + 0.85, y0: 0, y1: 3 }, { x0: lx(-14.6) - 1.3, x1: lx(-14.6) + 1.3, y0: 0, y1: 3 }]);
  wallWith(F, 'brick', -Wd / 2, labEnd, -0.6, 4.8, 0.12, labHoles, { color: brick, seg: 0.8, paint: P });
  const houseDoor = lx(-11.6), shopX = lx(-14.6);
  wallWith(F, 'brick', labEnd, Wd / 2, -0.6, 4.8, 0.4, [
    { x0: houseDoor - 0.52, x1: houseDoor + 0.52, y0: 0.2, y1: 0.2 + 2.4 + 0.06 + 0.52 },
    { x0: shopX - 1.1, x1: shopX + 1.1, y0: 0.7, y1: 2.7 },
  ], { color: brick, seg: 0.8, paint: P });
  F.box('brick', labEnd, Wd / 2 - 0.4, -0.6, HOUSE.eaves, -D + 0.4, -0.39, { color: brick, seg: 1.5 });
  // the lab's windows from outside: their sills and arches (the glass and bars are the lab's own)
  for (const z of [-2.6, -5.6]) {
    F.box('stone', lx(z) - 0.62, lx(z) + 0.62, 0.92, 1.0, -0.12, 0.06, { color: C.stone, lod: 'mid' });
    sashArch(F, lx(z), 3.3, 1.1, brick, rubbed);
    streak(F, 'brick', brick, lx(z), 0.92, 0.8, 0.8);
  }
  // the lab's street door: a plain case, a hood on brackets, a worn step
  {
    const x = lx(DOORS.east.at), w = DOORS.east.w;
    for (const s of [-1, 1]) F.box('timber', x + s * (w / 2 + 0.06) - 0.07, x + s * (w / 2 + 0.06) + 0.07, 0, DOORS.east.h + 0.1, -0.04, 0.05, { color: paint, lod: 'mid' });
    F.box('timber', x - w / 2 - 0.15, x + w / 2 + 0.15, DOORS.east.h, DOORS.east.h + 0.14, -0.04, 0.06, { color: paint, lod: 'mid' });
    for (const s of [-1, 1]) F.geo('timber', new THREE.BoxGeometry(0.09, 0.34, 0.36).translate(x + s * (w / 2 + 0.12), DOORS.east.h + 0.34, 0.18), { color: paint, lod: 'mid' });
    F.box('timber', x - w / 2 - 0.3, x + w / 2 + 0.3, DOORS.east.h + 0.5, DOORS.east.h + 0.6, -0.02, 0.5, { color: paint, lod: 'far' });
    F.box('iron', x - w / 2 - 0.3, x + w / 2 + 0.3, DOORS.east.h + 0.6, DOORS.east.h + 0.63, -0.02, 0.52, { color: 0x5a6060, lod: 'mid' });
    F.box('stone', x - w / 2 - 0.1, x + w / 2 + 0.1, -0.3, 0.03, -0.12, 0.38, { color: 0xa09684, lod: 'far' });
  }
  // the bricked-up window: its sill and arch kept, the opening filled flush but for a shallow reveal
  {
    const x = lx(-8.6);
    F.box('brick', x - 0.55, x + 0.55, 1.0, 3.3, -0.12, -0.05, { color: mixc2(brick, 0x6a3a2a, 0.2), lod: 'far', seg: 0.6 });
    F.box('brick', x - 0.62, x - 0.55, 1.0, 3.3, -0.12, 0.0, { color: brick, lod: 'far' });
    F.box('brick', x + 0.55, x + 0.62, 1.0, 3.3, -0.12, 0.0, { color: brick, lod: 'far' });
    F.box('stone', x - 0.62, x + 0.62, 0.92, 1.0, -0.12, 0.06, { color: C.stone, lod: 'mid' });
    sashArch(F, x, 3.3, 1.1, brick, rubbed);
  }
  // the house door, two steps up, a pedimented case and a fanlight; the shop's bow window and its sign
  F.box('stone', houseDoor - 0.8, houseDoor + 0.8, -0.4, 0.1, 0, 0.9, { color: 0xb0a690, lod: 'far' });
  F.box('stone', houseDoor - 0.7, houseDoor + 0.7, -0.4, 0.2, 0, 0.48, { color: 0xbab09a, lod: 'far' });
  frontDoor(F, houseDoor, 0.2, 1.04, 2.4, { colour: 0x2a4434, fan: 'semi', kase: 'pediment', paint, stone: true });
  F.box('brick', shopX - 1.1, shopX + 1.1, 0.7, 2.7, -0.4, -0.3, { color: 0x2a2018, lod: 'far' });
  const fTop = shopFront(F, shopX, 0.2, 2.2, 'chemist', { bow: true, paint });
  hangingSign(F, shopX - 1.65, fTop + 0.55, REG.mortar, { len: 1.35, size: 0.7 });
  // the plinth, the band at the first floor, the corners in a brighter brick
  F.box('brick', -Wd / 2, Wd / 2, -0.6, 0.35, 0, 0.035, { color: mixc2(brick, 0x3a2a22, 0.35), lod: 'mid' });
  F.box('stone', -Wd / 2, Wd / 2, 4.72, 4.92, -0.02, 0.07, { color: C.stone, lod: 'far' });
  // the upper floors: five bays of sashes, six over nine on the first floor, six over six above
  const ups = [];
  for (const z of HOUSE.bays) { ups.push({ x: lx(z), y: 5.5, w: 1.05, h: 2.3, i: 1 }); ups.push({ x: lx(z), y: 9.15, w: 1.0, h: 1.6, i: 2 }); }
  wallWith(F, 'brick', -Wd / 2, Wd / 2, 4.8, HOUSE.parapet, 0.4, ups.map((u) => ({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h })), { color: brick, seg: 0.8, paint: P });
  F.box('brick', -Wd / 2 + 0.3, labEnd, 4.86, HOUSE.eaves, -D + 0.3, -0.39, { color: brick, seg: 2 });
  const r = chance(17);
  ups.forEach((u, i) => {
    sashWindow(F, u.x, u.y, u.w, u.h, { cols: 3, up: 2, down: u.i === 1 ? 3 : 2, paint, glass: [3, 1, 2, 0, 6, 5, 3, 7, 1, 4][i], head: 'arch', wall: brick, open: i === 4 ? 1 : 0 });
    if (r() < 0.7) streak(F, 'brick', brick, u.x, u.y - 0.08, 0.7, 0.5 + r() * 0.8);
  });
  // quoins at the corners
  for (const x of [-Wd / 2, Wd / 2]) for (let y = 0.4, k = 0; y < HOUSE.eaves - 0.3; y += 0.3, k++) {
    const len = k % 2 ? 0.34 : 0.56, s = x < 0 ? 1 : -1;
    F.box('brick', Math.min(x, x + s * len), Math.max(x, x + s * len), y, y + 0.28, -0.02, 0.012, { color: rubbed, lod: 'mid' });
  }
  // the cornice, the parapet's coping, the garret dormers behind it, the double-pile roof
  F.box('stone', -Wd / 2 - 0.05, Wd / 2 + 0.05, HOUSE.eaves - 0.3, HOUSE.eaves, -0.02, 0.24, { color: C.stone, lod: 'far' });
  F.box('stone', -Wd / 2 - 0.08, Wd / 2 + 0.08, HOUSE.eaves - 0.06, HOUSE.eaves + 0.04, -0.02, 0.34, { color: C.stone, lod: 'far' });
  F.box('stone', -Wd / 2, Wd / 2, HOUSE.parapet, HOUSE.parapet + 0.1, -0.44, 0.04, { color: C.stone, lod: 'far' });
  const roof = 0x5e636a, pitch = 0.88, half = D / 2;
  for (const [a, b] of [[-0.42, -half], [-half, -D - 0.02]]) pitchedRoof(F, { x0: -Wd / 2, x1: Wd / 2, eave: HOUSE.eaves, zf: a, zb: b, ridge: HOUSE.eaves + (Math.abs(a - b) / 2) * pitch, colour: roof, wall: brick, cornice: false, over: a > -1 ? 0.05 : 0.32, moss: 0.3 });
  for (const z of [-5.6, -8.6, -11.6]) dormer(F, lx(z), HOUSE.eaves + 0.62, -1.0, { colour: roof, paint, glass: 3 });
  const ridge = HOUSE.eaves + (half / 2) * pitch;
  // the stacks: at the north party wall on each ridge, the lab furnace's flue through the front slope
  chimney(F, Wd / 2 - 0.5, -half / 2, HOUSE.eaves, ridge + 1.3, { w: 1.3, d: 0.9, pots: 3, colour: brick, r, smoke: SMOKE });
  chimney(F, Wd / 2 - 0.5, -half * 1.5, HOUSE.eaves, ridge + 1.2, { w: 1.3, d: 0.9, pots: 2, colour: brick, r });
  chimney(F, lx(-10.9), 4.8 - HOUSE.front, HOUSE.eaves, ridge + 1.6, { w: 0.9, d: 0.9, pots: 1, colour: mixc2(brick, C.soot, 0.25), r, smoke: SMOKE });

  // ── The south flank over the passage: the chimney breast round the back of the arch, its stack
  // between the gables; windows either side; the downpipe and the butt at the corner.
  {
    const S = frame(K, 'S', 0, HOUSE.z1, 0);
    // (left open behind the arch back to the hall: its recess stands in the breast)
    wallWith(S, 'brick', HOUSE.x0, HOUSE.x1, -0.6, 4.8, 0.12, [{ x0: -1.9, x1: 1.9, y0: -0.6, y1: 4.8 }], { color: brick, seg: 0.8, paint: P });
    const sw = [];
    for (const x of [-4.4, 4.4]) { sw.push({ x, y: 5.5, w: 1.0, h: 2.0 }); sw.push({ x, y: 9.15, w: 0.95, h: 1.5 }); }
    wallWith(S, 'brick', HOUSE.x0, HOUSE.x1, 4.8, HOUSE.eaves, 0.4, sw.map((u) => ({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h })), { color: brick, seg: 0.8, paint: P });
    for (const u of sw) sashWindow(S, u.x, u.y, u.w, u.h, { cols: 3, up: 2, down: 2, paint, glass: 2, head: 'arch', wall: brick });
    const bd = STORE.z1 - STORE.z0;
    S.box('brick', STORE.x0, STORE.x1, -0.6, STORE.h, 0.46, bd, { color: brick, seg: 0.7, paint: P });
    for (const k of [-1, 1]) S.box('brick', k < 0 ? STORE.x0 : 1.9, k < 0 ? -1.9 : STORE.x1, -0.6, STORE.h, 0, 0.46, { color: brick });
    S.box('brick', -1.9, 1.9, 4.75, STORE.h, 0, 0.46, { color: brick });
    // the offsets where the breast narrows, weathered with tiles
    S.geo('l17roof', new THREE.BoxGeometry(STORE.x1 - STORE.x0 + 0.1, 0.06, 0.85).rotateX(0.55).translate(0, STORE.h + 0.2, bd - 0.38), { color: 0x8a4a38, lod: 'far' });
    S.box('brick', -1.3, 1.3, STORE.h, HOUSE.eaves + 3.6, 0, 0.9, { color: brick, seg: 0.8, paint: P });
    chimney(S, 0, 0.45, HOUSE.eaves + 3.6, HOUSE.eaves + (half / 2) * pitch + 1.4, { w: 2.0, d: 0.9, pots: 4, colour: brick, r, smoke: SMOKE });
    // the downpipe of lead from a rainwater head, down to the butt on the yard side
    const dx = HOUSE.x0 + 0.25;
    S.box('iron', dx - 0.2, dx + 0.2, HOUSE.eaves - 0.55, HOUSE.eaves - 0.15, 0, 0.26, { color: 0x6a7072, lod: 'mid' });
    S.geo('iron', new THREE.CylinderGeometry(0.055, 0.055, HOUSE.eaves - 1.5, 8).translate(dx, (HOUSE.eaves - 0.55 + 1.3) / 2, 0.12), { color: 0x6a7072, lod: 'mid' });
    S.geo('iron', new THREE.CylinderGeometry(0.055, 0.055, 0.9, 8).rotateX(-0.9).translate(dx - 0.25, 1.15, 0.0), { color: 0x6a7072, lod: 'mid' });
    for (let y = 1.6; y < HOUSE.eaves - 0.6; y += 1.8) S.box('iron', dx - 0.09, dx + 0.09, y, y + 0.04, 0, 0.18, { color: 0x3a3e40, lod: 'near' });
  }

  // ── The yard side: the lab's back door with a hood over it, the kitchen window and door of the
  // house, the tall round-headed stair window, sashes above, the back roof with a dormer.
  {
    const Wf = frame(K, 'W', HOUSE.x0, zc, 0), wx = (z) => z - zc;
    const labA = wx(-11.4);
    wallWith(Wf, 'brick', labA, Wd / 2, -0.6, 4.8, 0.12, [{ x0: wx(DOORS.west.at - DOORS.west.w / 2), x1: wx(DOORS.west.at + DOORS.west.w / 2), y0: 0, y1: DOORS.west.h }], { color: brick, seg: 0.8, paint: P });
    const kWin = wx(-14.6), kDoor = wx(-12.9);
    wallWith(Wf, 'brick', -Wd / 2, labA, -0.6, 4.8, 0.4, [{ x0: kWin - 0.5, x1: kWin + 0.5, y0: 1.0, y1: 2.8 }, { x0: kDoor - 0.48, x1: kDoor + 0.48, y0: 0.08, y1: 2.3 }], { color: brick, seg: 0.8, paint: P });
    sashWindow(Wf, kWin, 1.0, 1.0, 1.8, { cols: 3, up: 2, down: 2, paint, glass: 7, head: 'arch', wall: brick, open: 1 });
    frontDoor(Wf, kDoor, 0.08, 0.96, 2.22, { colour: 0x3a4a3a, fan: 'rect', kase: null, paint });
    const ups = [];
    for (const z of [-2.6, -5.6, -8.6, -11.6]) { ups.push({ x: wx(z), y: 5.5, w: 1.0, h: 2.1 }); ups.push({ x: wx(z), y: 9.15, w: 0.95, h: 1.5 }); }
    const st = { x: wx(-14.6), y: 6.2, w: 1.15, h: 2.6 };
    wallWith(Wf, 'brick', -Wd / 2, Wd / 2, 4.8, HOUSE.eaves, 0.4, [...ups, { ...st, h: st.h + 0.6 }].map((u) => ({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h })), { color: brick, seg: 0.8, paint: P });
    for (const u of ups) sashWindow(Wf, u.x, u.y, u.w, u.h, { cols: 3, up: 2, down: 2, paint, glass: Math.floor(u.x * 7 + u.y) & 7, head: 'arch', wall: brick });
    sashWindow(Wf, st.x, st.y, st.w, st.h, { cols: 3, up: 3, down: 3, paint, glass: 3, head: null });
    // its round head: a fanlight of glazing bars
    Wf.geo('signs', toRegion(new THREE.CircleGeometry(st.w / 2, 14, 0, PI), REG.win[3]).translate(st.x, st.y + st.h, -0.112), { uv: false, lod: 'far' });
    Wf.geo('timber', new THREE.TorusGeometry(st.w / 2 - 0.03, 0.035, 4, 14, PI).translate(st.x, st.y + st.h, -0.09), { color: paint, lod: 'mid' });
    for (let i = 1; i < 4; i++) Wf.geo('timber', new THREE.BoxGeometry(0.025, st.w / 2, 0.03).translate(0, st.w / 4, 0).rotateZ((i / 4) * PI - PI / 2).translate(st.x, st.y + st.h, -0.09), { color: paint, lod: 'mid' });
    Wf.box('stone', st.x - 0.7, st.x + 0.7, st.y - 0.08, st.y, -0.12, 0.06, { color: C.stone, lod: 'mid' });
    // the lab's back door: a plank frame, a pent hood of tiles on two brackets, a stone step
    const dx = wx(DOORS.west.at), w = DOORS.west.w;
    for (const s of [-1, 1]) Wf.box('timber', dx + s * (w / 2 + 0.05) - 0.06, dx + s * (w / 2 + 0.05) + 0.06, 0, DOORS.west.h + 0.08, -0.04, 0.04, { color: 0x6a5a48, lod: 'mid' });
    Wf.box('timber', dx - w / 2 - 0.12, dx + w / 2 + 0.12, DOORS.west.h, DOORS.west.h + 0.12, -0.04, 0.05, { color: 0x6a5a48, lod: 'mid' });
    for (const s of [-1, 1]) Wf.geo('timber', new THREE.BoxGeometry(0.08, 0.08, 0.75).rotateX(-0.6).translate(dx + s * (w / 2 + 0.2), DOORS.west.h + 0.45, 0.3), { color: 0x5a4a3a, lod: 'mid' });
    Wf.geo('l17roof', new THREE.BoxGeometry(w + 0.8, 0.06, 0.95).rotateX(0.38).translate(dx, DOORS.west.h + 0.75, 0.42), { color: 0x8a4a38, lod: 'far', tile: 1.5 });
    Wf.box('stone', dx - w / 2 - 0.1, dx + w / 2 + 0.1, -0.3, 0.02, -0.12, 0.42, { color: 0xa09684, lod: 'far' });
    // the back eaves: a plain board; a dormer in the back slope
    Wf.box('timber', -Wd / 2, Wd / 2, HOUSE.eaves - 0.2, HOUSE.eaves + 0.04, -0.02, 0.3, { color: 0xd8d0c0, lod: 'mid' });
    dormer(Wf, wx(-5.6), HOUSE.eaves + 0.75, -0.9, { colour: roof, paint, glass: 0 });
  }
  void low;
}

/** A flat arch of rubbed brick over an opening (x its middle, y its head, w its width). */
function sashArch(F, x, y, w, wall, rubbed) {
  const g = new THREE.BufferGeometry(), y0 = y, y1 = y + 0.27, a = w / 2 + 0.04, b = w / 2 + 0.13;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-a, y0, 0.012, a, y0, 0.012, b, y1, 0.012, -a, y0, 0.012, b, y1, 0.012, -b, y1, 0.012], 3));
  g.translate(x, 0, 0); g.computeVertexNormals();
  F.geo('brick', g, { color: rubbed ?? mixc2(wall, 0xc87050, 0.45), lod: 'mid' });
}

/**
 * A broad-leaved tree of the town (an apple in the yard, elms and limes in the gardens and along the
 * road): a stout trunk and limbs of timber, the crown many small leafy clumps round the limbs' ends
 * and between, darker underneath, so it reads as a mass of leaves near to and far off. s: 1 is about
 * 11 m tall.
 */
function townTree(K, x, z, s, r, { leaf = 0xa8c890, trunk = 0x4a4038, low = false } = {}) {
  const y = K.gy(x, z), h = 3.4 * s, top = [x + 0.15 * s, y + h, z - 0.1 * s];
  K.wb.rod('timber', [x, y - 0.2, z], top, 0.36 * s, { r1: 0.24 * s, color: trunk, seg: 9, lod: 'far' });
  const limbs = 5 + Math.floor(r() * 2), tips = [];
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * PI * 2 + r() * 0.7, L = (2.4 + r() * 1.8) * s, t = [x + Math.cos(a) * L, y + h + (1.6 + r() * 2.4) * s, z + Math.sin(a) * L];
    K.wb.rod('timber', top, t, 0.16 * s, { r1: 0.06 * s, color: trunk, lod: 'far' });
    tips.push(t);
  }
  tips.push([top[0], y + h + 3.6 * s, top[2]]);
  const n = low ? 26 : 56, list = [];
  for (let i = 0; i < n; i++) {
    const t = tips[i % tips.length], a = r() * PI * 2, d = Math.sqrt(r()) * 2.2 * s;
    const cx = t[0] + Math.cos(a) * d, cz = t[2] + Math.sin(a) * d, cy = t[1] + (r() - 0.45) * 2.0 * s;
    const w = (1.3 + r() * 1.0) * s * 1.4, under = cy < y + h + 1.4 * s ? 0.62 : 0.85 + 0.25 * r();
    list.push({ x: cx, y: cy - w * 0.4, z: cz, ry: r() * 3, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5, sx: w, sy: w * 0.85, sz: w, color: lin(mixc2(leaf, 0x6a8a50, r() * 0.5), under * 1.3) });
  }
  K.leaves.push(...list);
}

/** A cask on its side or on end: staves bellied, iron hoops. */
function cask(K, x, y, z, { s = 1, lying = false, ry = 0, colour = 0x7a5a3a, lod = 'mid' } = {}) {
  const prof = [[0.0, 0], [0.26, 0], [0.3, 0.12], [0.33, 0.35], [0.3, 0.58], [0.26, 0.7], [0.0, 0.7]].map(([a, b]) => [a * s, b * s]);
  const g = latheGeo(prof, 14, 0.6);
  if (lying) g.translate(0, -0.35 * s, 0).rotateZ(PI / 2).translate(0, 0.3 * s, 0);
  g.rotateY(ry).translate(x, y, z);
  K.place('timber', g, { color: colour, lod, uv: false });
  for (const t of [0.08, 0.2, 0.5, 0.62]) {
    const h = new THREE.TorusGeometry((t < 0.3 ? 0.27 + t * 0.2 : 0.27 + (0.7 - t) * 0.2) * s + 0.006, 0.012 * s, 3, 16).rotateX(PI / 2);
    if (lying) h.translate(0, (t - 0.35) * s, 0).rotateZ(PI / 2).translate(0, 0.3 * s, 0); else h.translate(0, t * s, 0);
    h.rotateY(ry).translate(x, y, z);
    K.place('iron', h, { color: 0x2a2a28, lod: 'near', uv: false });
  }
}
/** A carboy of vitriol in its wicker hamper, straw at its neck. */
function carboy(K, x, y, z, s = 1) {
  K.place('reed', latheGeo([[0, 0], [0.24, 0], [0.26, 0.3], [0.24, 0.5], [0.0, 0.5]].map(([a, b]) => [a * s, b * s]), 10, 0.4).translate(x, y, z), { color: 0xa08a5a, lod: 'mid', uv: false });
  K.place('signs', flatUV(latheGeo([[0.2, 0], [0.21, 0.08], [0.12, 0.2], [0.05, 0.25], [0.05, 0.32], [0.0, 0.32]].map(([a, b]) => [a * s, b * s]), 10, 1)).translate(x, y + 0.48 * s, z), { color: 0x4a6a4a, lod: 'mid', uv: false });
}
/** A wicker basket, full of something (a heap on top). */
function basket(K, x, y, z, s, fill, r) {
  K.place('reed', latheGeo([[0, 0], [0.2, 0], [0.22, 0.05], [0.25, 0.3], [0.26, 0.32], [0.24, 0.32], [0.22, 0.06], [0, 0.04]].map(([a, b]) => [a * s, b * s]), 12, 0.5).rotateY(r() * 6).translate(x, y, z), { color: mixc2(0xc8b080, 0x8a7448, r()), lod: 'near', uv: false });
  if (fill) K.place(fill.key, heapGeo(0.23 * s, 0.1 * s, 0.23 * s, x + z, 0.5).translate(x, y + 0.28 * s, z), { color: fill.color, lod: 'near', uv: false });
}

/**
 * The back yard: cobbled, its brick walls with coping and moss; the pump with its stone trough by the
 * lab's door; the water butt; the coal and charcoal bays under a lean-to roof; the furnace shed with
 * its brick furnace, glowing, and its own stack; casks, carboys and crates of glass in straw; the
 * herb beds edged with boards, the apple tree, a line of washing, the privy in the corner, hens.
 */
function yard(K, low, r) {
  const { gy } = K, wallCol = 0x8e5640, P = weather(gy, 3, 1.2), y0 = -0.08;
  // the walls: brick, a coping of half-round bricks, buttressed piers; moss along the tops
  const walls = [[YARD.x0 - 0.42, YARD.x0, YARD.z0 - 0.42, YARD.z1 + 0.42], [YARD.x0, HOUSE.x0, YARD.z0 - 0.42, YARD.z0], [YARD.x0, -1.0, YARD.z1, YARD.z1 + 0.42]];
  for (const [x0, x1, z0, z1] of walls) {
    K.box('brick', x0, x1, y0 - 0.5, YARD.wallH, z0, z1, { color: wallCol, seg: 0.8, paint: P });
    K.box('brick', x0 - 0.05, x1 + 0.05, YARD.wallH, YARD.wallH + 0.1, z0 - 0.05, z1 + 0.05, { color: 0x6a4434, lod: 'mid' });
    const along = x1 - x0 > z1 - z0, L = along ? x1 - x0 : z1 - z0;
    // the coping: half-round bricks along the top, flat side down, mossy
    const g = new THREE.CylinderGeometry(0.21, 0.21, L + 0.1, 8, 1, false, 0, PI).rotateZ(PI / 2);
    if (!along) g.rotateY(PI / 2);
    K.place('brick', g.translate((x0 + x1) / 2, YARD.wallH + 0.1, (z0 + z1) / 2), { color: mixc2(0x5a4a3a, 0x5a6a3a, 0.35), lod: 'mid' });
    // piers every few metres on the yard side
    for (let t = 3; t < L - 1; t += 4.5) {
      if (along) K.box('brick', x0 + t - 0.25, x0 + t + 0.25, y0 - 0.3, YARD.wallH - 0.3, z0 < YARD.z0 ? z1 : z0 - 0.22, z0 < YARD.z0 ? z1 + 0.22 : z0, { color: wallCol, lod: 'mid' });
      else K.box('brick', x1, x1 + 0.22, y0 - 0.3, YARD.wallH - 0.3, z0 + t - 0.25, z0 + t + 0.25, { color: wallCol, lod: 'mid' });
    }
  }
  // the gate piers and the pair of gates at the street end of the passage, standing open
  for (const z of [0.83, 4.69]) {
    K.box('brick', PASSAGE.x1 - 0.41, PASSAGE.x1 + 0.21, -0.4, 2.9, z - 0.31, z + 0.31, { color: 0x9a5a44, seg: 0.6, paint: weather(gy, 3) });
    K.box('stone', PASSAGE.x1 - 0.47, PASSAGE.x1 + 0.27, 2.9, 3.05, z - 0.37, z + 0.37, { color: C.stone, lod: 'far' });
    K.place('stone', new THREE.SphereGeometry(0.2, 10, 6).translate(PASSAGE.x1 - 0.1, 3.25, z), { color: C.stone, lod: 'mid' });
    const s = z < 2 ? 1 : -1;
    // the gate of boards on ledges, swung back against the passage's side
    const gw = 1.75, gx = PASSAGE.x1 - 0.5;
    K.box('timber', gx - gw, gx, 0.1, 1.75, z + s * 0.32, z + s * 0.36, { color: 0x6a5a48, lod: 'far' });
    for (let i = 0; i < 9; i++) K.box('timber', gx - gw + i * gw / 9 + 0.01, gx - gw + (i + 1) * gw / 9 - 0.01, 0.1, 1.75, z + s * 0.36, z + s * 0.39, { color: mixc2(0x6a5a48, 0x8a7a64, r()), lod: 'near' });
  }
  // a cobbled passage drain and the flagged path from the lab's back door to the pump and the gate
  K.wb.add('flags', strip([[HOUSE.x0 - 0.3, DOORS.west.at], [-10.4, DOORS.west.at], [-11.6, -2.6], [-9.0, 1.4], [-3.0, 2.8], [PASSAGE.x1, 2.8]], 1.3, (x, z) => gy(x, z) + 0.02, { tile: 1.8, step: 1 }), {}, { color: 0x857d70, lod: 'mid' });
  K.wb.add('flags', strip([[TROUGH.x - 0.5, TROUGH.z + 1.2], [TROUGH.x - 0.5, TROUGH.z - 1.4]], 1.2, (x, z) => gy(x, z) + 0.022, { tile: 1.8, step: 1 }), {}, { color: 0x8a8070, lod: 'mid' });

  // ── The pump: a tall timber case on a stone base against the house, its lead spout over the
  // trough, the iron handle (it moves: movingParts); the trough of stone, full, water slopped round.
  {
    const x = PUMP.x, z = PUMP.z, y = gy(x, z);
    K.box('stone', x - 0.35, x + 0.35, y - 0.3, y + 0.12, z - 0.35, z + 0.35, { color: 0x9a9080, lod: 'far' });
    K.box('timber', x - 0.2, x + 0.2, y + 0.12, y + 1.9, z - 0.2, z + 0.2, { color: 0x5a6a5a, lod: 'far' });
    K.box('timber', x - 0.26, x + 0.26, y + 1.9, y + 2.0, z - 0.26, z + 0.26, { color: 0x4a5a4a, lod: 'far' });
    K.place('timber', new THREE.ConeGeometry(0.2, 0.18, 4).rotateY(PI / 4).translate(x, y + 2.09, z), { color: 0x4a5a4a, lod: 'mid' });
    K.place('iron', new THREE.CylinderGeometry(0.035, 0.05, 0.45, 8).rotateZ(PI / 2 - 0.25).translate(x - 0.38, y + 1.02, z), { color: 0x6a7272, lod: 'mid' });
    const T = TROUGH, ty = gy(T.x, T.z);
    K.box('stone', T.x - T.w / 2, T.x + T.w / 2, ty - 0.3, ty + 0.62, T.z - T.d / 2, T.z + T.d / 2, { color: 0xb0a690, seg: 0.4, paint: (xx, yy) => (yy < ty + 0.15 ? 0.7 : 1) });
    K.wb.add('water', new THREE.PlaneGeometry(T.w - 0.16, T.d - 0.16).rotateX(-PI / 2).translate(T.x, ty + 0.55, T.z), {}, { color: 0xffffff, lod: 'mid' });
    K.place('rock', new THREE.CircleGeometry(0.9, 12).rotateX(-PI / 2).translate(T.x - 0.4, ty + 0.015, T.z - 0.2), { color: 0x3a3832, lod: 'mid' });
    // a pail and a wooden bucket waiting
    K.place('timber', latheGeo([[0, 0], [0.13, 0], [0.16, 0.28], [0.15, 0.28], [0.12, 0.02], [0, 0.02]], 10, 0.5).translate(T.x - 0.7, ty, T.z + 0.9), { color: 0x7a6248, lod: 'near', uv: false });
    K.place('iron', new THREE.TorusGeometry(0.15, 0.008, 3, 10, PI).translate(T.x - 0.7, ty + 0.3, T.z + 0.9), { color: 0x2a2a28, lod: 'near' });
  }
  // the water butt under the downpipe
  {
    const x = BUTT.x, z = BUTT.z, y = gy(x, z);
    K.place('timber', latheGeo([[0, 0], [0.4, 0], [0.44, 0.5], [0.42, 1.05], [0.0, 1.05]], 16, 0.6).translate(x, y, z), { color: 0x5a4a3a, lod: 'far', uv: false });
    for (const t of [0.12, 0.5, 0.9]) K.place('iron', new THREE.TorusGeometry(0.42 + (t === 0.5 ? 0.025 : 0.005), 0.014, 3, 18).rotateX(PI / 2).translate(x, y + t, z), { color: 0x2a2a28, lod: 'near' });
    K.wb.add('water', new THREE.CircleGeometry(0.38, 14).rotateX(-PI / 2).translate(x, y + 0.98, z), {}, { color: 0xffffff, lod: 'mid' });
  }

  // ── The coal and charcoal bays: brick cheeks, a lean-to of tiles on posts, heaps of sea coal and
  // charcoal, a shovel, baskets, sacks.
  {
    const { x0, x1, z0, z1 } = COAL, y = gy((x0 + x1) / 2, (z0 + z1) / 2);
    for (let i = 0; i <= 3; i++) { const x = x0 + (i * (x1 - x0)) / 3; K.box('brick', x - 0.18, x + 0.18, y - 0.3, y + 1.45, z0 - 0.4, z1 - 0.2, { color: 0x8a5040, seg: 0.6, paint: P }); }
    for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) K.box('timber', x - 0.08, x + 0.08, y, y + 2.0, z1 - 0.1, z1 + 0.06, { color: 0x5a4a3a, lod: 'far' });
    K.box('timber', x0 - 0.2, x1 + 0.2, y + 1.98, y + 2.12, z1 - 0.12, z1 + 0.08, { color: 0x5a4a3a, lod: 'far' });
    K.place('l17roof', new THREE.BoxGeometry(x1 - x0 + 0.6, 0.06, 3.6).rotateX(-0.22).translate((x0 + x1) / 2, y + 2.38, (z0 + z1) / 2 + 0.2), { color: 0x8a4a3a, lod: 'far', tile: 1.5 });
    const coals = [];
    for (let i = 0; i < 3; i++) {
      const cx = x0 + ((i + 0.5) * (x1 - x0)) / 3, cz = z0 + 1.0, hx = 1.3, h = i === 2 ? 0.75 : 0.9;
      K.place('coal', heapGeo(hx, h, 1.2, i + 3, 0.8).translate(cx, y - 0.05, cz), { color: i === 2 ? 0x4a3a2e : 0xffffff, lod: 'far', uv: false });
      for (let k = 0; k < (low ? 10 : 26); k++) { const a = r() * 6.3, d = 0.8 + r() * 0.9; coals.push({ x: cx + Math.cos(a) * d * hx, y: y + 0.02, z: Math.min(z1 + 0.5, cz + Math.sin(a) * d * 1.1 + 0.3), rx: r() * 3, ry: r() * 3, s: 0.6 + r(), color: i === 2 ? 0x3a2e24 : 0x1a1816 }); }
    }
    K.wb.inst('coal', lumpGeo(0.06, 7, { rough: 0.4 }), coals, { lod: 'near' });
    // a shovel leaning, coal baskets, sacks of charcoal
    K.place('timber', new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6).rotateZ(0.35).translate(x0 + 3.0, y + 0.6, z1 + 0.05), { color: 0x8a6a48, lod: 'near' });
    K.place('iron', new THREE.BoxGeometry(0.26, 0.3, 0.03).rotateZ(0.35).translate(x0 + 2.75, y + 0.06 + 0.12, z1 + 0.05), { color: 0x3a3a38, lod: 'near' });
    for (let i = 0; i < 3; i++) basket(K, x0 + 4.2 + i * 0.62, y, z1 + 0.5 + (i % 2) * 0.3, 1.1, { key: 'coal', color: 0xffffff }, r);
    for (let i = 0; i < 4; i++) K.place('plaster', lumpGeo(0.32, 11 + i, { sy: 1.2, sx: 0.8, rough: 0.06, detail: 2 }).translate(x1 - 0.6 - i * 0.55, y + 0.3, z1 + 0.3 + (i % 2) * 0.25), { color: mixc2(0xb0a078, 0x8a7a58, r()), lod: 'mid', uv: false });
  }

  // ── The furnace shed: brick ends, open to the yard on two posts, a pent roof of tiles, its stack;
  // inside, the brick furnace (an assay furnace) with its fire glowing, crucibles, tongs, the sand
  // bin, a bench with mortars, a quenching tub; broken glass and slag heaped outside.
  {
    const S = SHED, y = gy((S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2);
    for (const z of [S.z0 - 0.33, S.z1]) K.box('brick', S.x0, S.x1, y - 0.3, y + S.back, z, z + 0.33, { color: 0x8a5040, seg: 0.6, paint: P });
    K.box('brick', YARD.x0 - 0.42, YARD.x0, y + YARD.wallH, y + S.back, S.z0 - 0.33, S.z1 + 0.33, { color: wallCol, seg: 0.6, paint: P });
    for (const z of [-9.6, -6.4]) K.box('timber', S.x1 - 0.2, S.x1, y, y + S.front, z - 0.1, z + 0.1, { color: 0x4a3c30, lod: 'far' });
    K.box('timber', S.x1 - 0.22, S.x1 + 0.02, y + S.front - 0.02, y + S.front + 0.18, S.z0 - 0.3, S.z1 + 0.3, { color: 0x4a3c30, lod: 'far' });
    const L = Math.hypot(S.x1 - S.x0 + 0.8, S.back - S.front), a = Math.atan2(S.back - S.front, S.x1 - S.x0 + 0.8);
    K.place('l17roof', new THREE.BoxGeometry(L, 0.07, S.z1 - S.z0 + 1.0).rotateZ(-a).translate((S.x0 + S.x1) / 2 + 0.2, y + (S.back + S.front) / 2 + 0.25, (S.z0 + S.z1) / 2), { color: 0x7a4436, lod: 'far', tile: 1.5 });
    // the furnace and its stack, up through the roof
    const f = FURNACE, fy = gy(f.x, f.z);
    K.box('brick', f.x - f.w / 2, f.x + f.w / 2, fy - 0.2, fy + f.h, f.z - f.d / 2, f.z + f.d / 2, { color: 0x7a4234, seg: 0.4, paint: (xx, yy) => (yy > fy + 0.9 ? 0.6 : 0.9) });
    K.box('iron', f.x - f.w / 2 - 0.03, f.x + f.w / 2 + 0.03, fy + f.h - 0.05, fy + f.h + 0.04, f.z - f.d / 2 - 0.03, f.z + f.d / 2 + 0.03, { color: 0x2a2826, lod: 'mid' });
    K.box('brick', f.x - 0.45, f.x + 0.45, fy + f.h, fy + 2.4, f.z - 0.45, f.z + 0.45, { color: 0x6a3a2e, seg: 0.5 });
    K.box('brick', f.x - 0.36, f.x + 0.36, fy + 2.4, fy + 6.4, f.z - 0.36, f.z + 0.36, { color: 0x7a4436, seg: 0.6, paint: (xx, yy) => (yy > fy + 5.6 ? 0.55 : 1) });
    K.box('brick', f.x - 0.44, f.x + 0.44, fy + 6.25, fy + 6.4, f.z - 0.44, f.z + 0.44, { color: 0x3a2a24, lod: 'mid' });
    SMOKE.push([f.x, fy + 6.45, f.z]);
    // the fire door (open, glowing) and the ash pit, facing the yard
    const fx = f.x + f.w / 2 + 0.005;
    K.place('glow', new THREE.PlaneGeometry(0.42, 0.34).rotateY(PI / 2).translate(fx, fy + 0.62, f.z), { color: 0xffb060, lod: 'far', uv: false });
    K.place('glow', new THREE.PlaneGeometry(0.36, 0.08).rotateY(PI / 2).translate(fx, fy + 0.22, f.z), { color: 0xc04010, lod: 'mid', uv: false });
    for (const [w, h, yy, dz] of [[0.06, 0.52, 0.45, -0.27], [0.06, 0.52, 0.45, 0.27], [0.06, 0.06, 0.42, 0], [0.06, 0.06, 0.82, 0]]) K.box('iron', fx, fx + w, fy + yy, fy + yy + h * (dz ? 1 : 0) + (dz ? 0 : 0.06), f.z + dz - (dz ? 0.03 : 0.27), f.z + dz + (dz ? 0.03 : 0.27), { color: 0x22201e, lod: 'mid' });
    K.place('iron', new THREE.BoxGeometry(0.03, 0.4, 0.5).translate(0, 0, 0.25).rotateY(1.1).translate(fx + 0.02, fy + 0.62, f.z + 0.27), { color: 0x2a2826, lod: 'mid' });
    // tongs and rakes on the end wall, crucibles on a shelf, the sand bin, a bench of mortars, the tub
    for (let i = 0; i < 5; i++) K.place('iron', new THREE.CylinderGeometry(0.01, 0.01, 1.1 + (i % 2) * 0.3, 4).rotateX(0.05).translate(S.x0 + 0.5 + i * 0.25, y + 1.2, S.z1 - 0.03), { color: 0x2a2826, lod: 'near' });
    K.box('timber', -23.4, -22.4, y + 0.85, y + 0.9, -11.6, -10.2, { color: 0x6a5a48, lod: 'mid' });
    K.box('timber', -23.45, -22.35, y, y + 0.85, -11.6, -10.2, { color: 0x5a4a3a, lod: 'mid' });
    K.place('earth', heapGeo(0.45, 0.12, 0.6, 9, 0.5).translate(-22.9, y + 0.85, -10.9), { color: 0xc8b088, lod: 'near', uv: false });
    for (let i = 0; i < 6; i++) K.place('clay', latheGeo([[0, 0], [0.05, 0], [0.07, 0.11], [0.065, 0.12], [0.0, 0.1]], 8, 0.3).translate(-23.25 + (i % 3) * 0.13, y + 1.45 + Math.floor(i / 3) * 0.0, -10.4 - Math.floor(i / 3) * 0.2), { color: 0xc8a078, lod: 'near', uv: false });
    K.box('timber', -23.45, -22.6, y + 1.42, y + 1.46, -10.75, -10.05, { color: 0x6a5a48, lod: 'near' });
    K.box('timber', -23.4, -21.8, y + 0.82, y + 0.9, -5.4, -4.6, { color: 0x7a6a54, lod: 'mid' });
    for (const s of [-1, 1]) for (const t of [-1, 1]) K.box('timber', -22.6 + s * 0.7 - 0.04, -22.6 + s * 0.7 + 0.04, y, y + 0.82, -5.0 + t * 0.32 - 0.04, -5.0 + t * 0.32 + 0.04, { color: 0x5a4a3a, lod: 'mid' });
    K.place('stone', latheGeo([[0, 0], [0.16, 0], [0.18, 0.2], [0.15, 0.2], [0.13, 0.06], [0, 0.06]], 12, 0.4).translate(-22.9, y + 0.9, -5.0), { color: 0x9a9488, lod: 'near', uv: false });
    K.place('clay', latheGeo([[0, 0], [0.11, 0], [0.13, 0.14], [0.11, 0.14], [0.09, 0.03], [0, 0.03]], 10, 0.4).translate(-22.3, y + 0.9, -5.1), { color: 0xd8d0c0, lod: 'near', uv: false });
    K.place('iron', new THREE.CylinderGeometry(0.02, 0.025, 0.3, 6).rotateZ(0.6).translate(-22.85, y + 1.08, -5.0), { color: 0x6a6a60, lod: 'near' });
    cask(K, -20.4, y, -11.3, { s: 1.0, colour: 0x6a5038 });
    K.wb.add('water', new THREE.CircleGeometry(0.27, 12).rotateX(-PI / 2).translate(-20.4, y + 0.64, -11.3), {}, { color: 0xffffff, lod: 'near' });
    // the heap of cullet and slag outside, and broken retorts
    K.place('rock', heapGeo(0.8, 0.35, 0.6, 21, 0.4).translate(-19.0, y - 0.03, -12.6), { color: 0x4a4440, lod: 'mid', uv: false });
    const glass = [];
    for (let i = 0; i < (low ? 12 : 30); i++) glass.push({ x: -19.0 + (r() - 0.5) * 1.5, y: y + 0.1 + r() * 0.2, z: -12.6 + (r() - 0.5) * 1.1, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 0.8, color: r() < 0.5 ? 0x8aa08a : 0x6a7a68 });
    K.wb.inst('signs', flatUV(new THREE.TetrahedronGeometry(0.06)), glass, { lod: 'near' });
  }

  // ── Casks, carboys and crates of glassware in straw; a ladder against the wall
  {
    const [A, Bq, Cq] = CASKS;
    for (let i = 0; i < 3; i++) cask(K, A.x - 0.85 + i * 0.85, gy(A.x, A.z), A.z + 0.25, { lying: true, ry: PI / 2, colour: mixc2(0x7a5a3a, 0x5a4a38, r()) });
    cask(K, A.x - 0.4, gy(A.x, A.z) + 0.6, A.z + 0.25, { lying: true, ry: PI / 2, s: 0.95, colour: 0x6a5038 });
    cask(K, A.x + 0.9, gy(A.x, A.z), A.z - 0.45, { s: 1.05, colour: 0x6a5240 });
    for (let i = 0; i < 2; i++) cask(K, Bq.x - 0.7 + i * 0.7, gy(Bq.x, Bq.z), Bq.z - 0.3, { s: 0.95 + r() * 0.1, colour: mixc2(0x7a5a3a, 0x5a4a38, r()) });
    for (let i = 0; i < 3; i++) carboy(K, Bq.x - 0.85 + i * 0.6, gy(Bq.x, Bq.z), Bq.z + 0.4, 1.0 + r() * 0.15);
    for (let i = 0; i < 2; i++) {
      const cx = Cq.x - 0.4 + i * 0.85, cy = gy(Cq.x, Cq.z) + (i === 1 ? 0 : 0);
      K.box('timber', cx - 0.38, cx + 0.38, cy, cy + 0.55, Cq.z - 0.35, Cq.z + 0.35, { color: mixc2(0xb09068, 0x8a7050, r()), lod: 'mid' });
      K.place('reed', heapGeo(0.36, 0.12, 0.33, i + 30, 0.4).translate(cx, cy + 0.55, Cq.z), { color: 0xd8c08a, lod: 'near', uv: false });
      for (let k = 0; k < 4; k++) K.place('signs', flatUV(latheGeo([[0, 0], [0.05, 0], [0.06, 0.08], [0.02, 0.16], [0.0, 0.16]], 8, 1)).translate(cx - 0.2 + k * 0.13, cy + 0.6, Cq.z + (k % 2) * 0.1 - 0.05), { color: 0x8aa890, lod: 'near', uv: false });
    }
    K.box('timber', Cq.x + 0.35, Cq.x + 0.75, gy(Cq.x, Cq.z) + 0.55, gy(Cq.x, Cq.z) + 1.0, Cq.z - 0.3, Cq.z + 0.3, { color: 0x9a8060, lod: 'mid' });
    // a ladder against the yard wall
    for (const s of [-1, 1]) K.place('timber', new THREE.CylinderGeometry(0.03, 0.03, 3.2, 5).rotateX(-0.28).translate(-16.0 + s * 0.22, 1.5, YARD.z1 - 0.45), { color: 0x8a7458, lod: 'mid' });
    for (let i = 0; i < 9; i++) K.place('timber', new THREE.CylinderGeometry(0.018, 0.018, 0.44, 4).rotateZ(PI / 2).translate(-16.0, 0.25 + i * 0.33, YARD.z1 - 0.07 - (0.25 + i * 0.33) * 0.29), { color: 0x8a7458, lod: 'near' });
  }

  // ── The garden: herb beds edged with boards, rue, sage and lavender in rows, the apple tree,
  // a line of washing between two posts, the privy, hens scratching
  {
    const plants = [];
    for (const b of BEDS) {
      const y = gy((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
      K.box('earth', b.x0, b.x1, y - 0.2, y + 0.1, b.z0, b.z1, { color: 0x4a3a2c, lod: 'far' });
      for (const [x0, x1, z0, z1] of [[b.x0, b.x1, b.z0 - 0.04, b.z0 + 0.02], [b.x0, b.x1, b.z1 - 0.02, b.z1 + 0.04], [b.x0 - 0.04, b.x0 + 0.02, b.z0, b.z1], [b.x1 - 0.02, b.x1 + 0.04, b.z0, b.z1]]) K.box('timber', x0, x1, y - 0.1, y + 0.14, z0, z1, { color: 0x6a5a48, lod: 'mid' });
      for (let x = b.x0 + 0.3; x < b.x1 - 0.2; x += 0.42) for (let z = b.z0 + 0.3; z < b.z1 - 0.2; z += 0.45) plants.push({ x: x + (r() - 0.5) * 0.12, y: y + 0.08, z: z + (r() - 0.5) * 0.12, ry: r() * 3, sx: 0.4 + r() * 0.2, sy: 0.2 + r() * 0.18, sz: 0.4 + r() * 0.2, color: lin(mixc2(0xc8e0b0, 0xa8b8c8, r()), 0.9 + r() * 0.2) });
    }
    K.wb.inst('foliage', clumpGeo(1, 1, ATLAS.crop, 3, 0.6), plants, { lod: 'mid' });
    K.wb.inst('foliage', clumpGeo(1, 1, ATLAS.tamarisk, 3, 0.4), plants.filter((_, i) => i % 3 === 0).map((q) => ({ ...q, sx: q.sx * 1.2, sy: q.sy * 0.9, sz: q.sz * 1.2, color: lin(0xb8b8d8, 1.0) })), { lod: 'near' });
    // the apple tree: a short gnarled trunk, low spreading crown
    townTree(K, APPLE.x, APPLE.z, 0.55, r, { leaf: 0xb8d0a0, trunk: 0x5a4a3c, low });
    // the washing line: two posts, the line sagging, sheets and shirts pegged on it
    const [a, b] = LINE, ly = 2.15;
    for (const [x, z] of LINE) K.box('timber', x - 0.07, x + 0.07, gy(x, z) - 0.3, gy(x, z) + 2.3, z - 0.07, z + 0.07, { color: 0x6a5a48, lod: 'far' });
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([a[0] + (b[0] - a[0]) * t, ly - 0.35 * Math.sin(PI * t), a[1]]); }
    K.place('reed', tubeGeo(pts, 0.008, 4, 0.1, 24), { color: 0xc8b890, lod: 'near', uv: false });
    for (const [t, w, h, c] of [[0.12, 1.3, 1.1, 0xeeeae0], [0.3, 1.5, 1.25, 0xe8e4d8], [0.5, 0.6, 0.8, 0xd8d0c0], [0.62, 0.7, 0.85, 0xc8c8d0], [0.8, 1.2, 1.0, 0xece6d8]]) {
      const x = a[0] + (b[0] - a[0]) * t, yy = ly - 0.35 * Math.sin(PI * t) - 0.02;
      const g = new THREE.PlaneGeometry(w, h, 4, 3), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4 + t * 9) * 0.06 + (h / 2 - p.getY(i)) * 0.12);
      g.translate(x, yy - h / 2, a[1]);
      K.place('plaster', twoSided(g), { color: c, lod: 'mid' });
    }
    // the privy: brick, a pent roof, a plank door with a heart-shaped hole
    const Pv = PRIVY, py = gy((Pv.x0 + Pv.x1) / 2, (Pv.z0 + Pv.z1) / 2);
    K.box('brick', Pv.x0, Pv.x1, py - 0.3, py + 2.3, Pv.z0, Pv.z1, { color: 0x8a5040, seg: 0.5, paint: P });
    K.place('l17roof', new THREE.BoxGeometry(Pv.x1 - Pv.x0 + 0.5, 0.06, Pv.z1 - Pv.z0 + 0.5).rotateX(0.2).translate((Pv.x0 + Pv.x1) / 2, py + 2.4, (Pv.z0 + Pv.z1) / 2), { color: 0x7a4436, lod: 'far', tile: 1.5 });
    K.box('timber', Pv.x1, Pv.x1 + 0.05, py, py + 1.9, Pv.z0 + 0.4, Pv.z1 - 0.4, { color: 0x5a6a5a, lod: 'far' });
    // hens: a few small brown and white birds about the beds
    for (let i = 0; i < (low ? 2 : 4); i++) {
      const x = -17 + r() * 6, z = -4.5 + r() * 1.6, y = gy(x, z), ry = r() * 6, col = r() < 0.5 ? 0x8a5a32 : 0xe8e0d0;
      K.place('clay', lumpGeo(0.095, i + 40, { sx: 1.4, sy: 0.9, sz: 0.9, rough: 0.05, detail: 1 }).rotateY(ry).translate(x, y + 0.14, z), { color: col, lod: 'near', uv: false });
      K.place('clay', new THREE.SphereGeometry(0.045, 6, 4).translate(Math.cos(ry) * 0.13, 0, -Math.sin(ry) * 0.13).translate(x, y + 0.27, z), { color: col, lod: 'near', uv: false });
      K.place('clay', new THREE.ConeGeometry(0.02, 0.06, 4).rotateZ(-PI / 2).rotateY(ry).translate(x + Math.cos(ry) * 0.19, y + 0.27, z - Math.sin(ry) * 0.19), { color: 0xd8a040, lod: 'near', uv: false });
      K.place('clay', new THREE.BoxGeometry(0.02, 0.05, 0.03).translate(x + Math.cos(ry) * 0.13, y + 0.33, z - Math.sin(ry) * 0.13), { color: 0xb02020, lod: 'near', uv: false });
    }
  }
}

/**
 * The Swan: a long rendered front of three storeys and seven bays, a carriage arch through the
 * middle with its great doors open on the inn yard, a sign on a gilded bracket, a fascia, a hipped
 * roof of tiles with dormers and big stacks.
 */
function inn(K, low) {
  const I = INN, Wd = I.z1 - I.z0, D = I.x1 - I.x0, zc = (I.z0 + I.z1) / 2, base = K.gy(I.x0, zc);
  const F = frame(K, 'W', I.x0, zc, base), lx = (z) => z - zc, wall = 0xe2d4b4, paint = C.paint;
  const P = weather(K.gy, base + I.h, 0.8), floors = [0.3, 4.4, 7.8], ax = lx(I.arch.z), aw = I.arch.w;
  const bays = Array.from({ length: 7 }, (_, i) => -Wd / 2 + (Wd * (i + 0.5)) / 7);
  const holes = [{ x0: ax - aw / 2, x1: ax + aw / 2, y0: -0.6, y1: I.arch.h }];
  const ups = [];
  for (const bx of bays) {
    if (Math.abs(bx - ax) > 2.4) holes.push({ x0: bx - 0.55, x1: bx + 0.55, y0: 1.0, y1: 2.95 });
    ups.push({ x: bx, y: floors[1] + 0.55, w: 1.05, h: 2.1 }, { x: bx, y: floors[2] + 0.5, w: 1.0, h: 1.55 });
  }
  wallWith(F, 'plaster', -Wd / 2, Wd / 2, -0.6, I.h, 0.4, [...holes, ...ups.map((u) => ({ x0: u.x - u.w / 2, x1: u.x + u.w / 2, y0: u.y, y1: u.y + u.h }))], { color: wall, seg: 0.9, paint: P });
  F.box('plaster', -Wd / 2 + 0.01, Wd / 2 - 0.01, -0.6, I.h, -D, -0.39, { color: wall, seg: 2, paint: P });
  // the arch: a round head of stone voussoirs over the opening, the dark passage and the yard's light beyond, the doors open
  {
    const R = aw / 2, cy = I.arch.h - R;
    F.box('plaster', ax - aw / 2, ax + aw / 2, cy, I.arch.h, -0.4, 0, { color: wall });
    const s = new THREE.Shape(); s.moveTo(-R - 0.35, 0); s.lineTo(-R - 0.35, R + 0.45); s.lineTo(R + 0.35, R + 0.45); s.lineTo(R + 0.35, 0); s.lineTo(R, 0); s.absarc(0, 0, R, 0, PI, false); s.lineTo(-R - 0.35, 0);
    F.geo('stone', new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }).translate(ax, cy, -0.04), { color: C.stone, lod: 'far' });
    F.geo('plaster', twoSided(new THREE.CylinderGeometry(R, R, 3.6, 14, 1, true, PI / 2, PI).rotateX(PI / 2).rotateZ(PI).translate(ax, cy, -1.8)), { color: 0xb8a888, lod: 'far' });
    // the passage, dark, and the inn yard's daylight at its far end
    F.panel('signs', ax, 0, aw, I.arch.h, -3.6, REG.dark, { lod: 'far' });
    F.panel('plaster', ax, 0.0, aw - 0.4, I.arch.h - 0.6, -3.55, null, { color: 0xf8ecd0, lod: 'far' });
    for (const sd of [-1, 1]) F.box('plaster', ax + sd * aw / 2 - (sd > 0 ? 0.05 : 0), ax + sd * aw / 2 + (sd > 0 ? 0 : 0.05), -0.6, cy, -3.6, 0, { color: 0xc0b090, lod: 'far' });
    F.box('flags', ax - aw / 2, ax + aw / 2, -0.1, 0.02, -3.6, 0.2, { color: 0x9a9080, lod: 'far' });
    for (const sd of [-1, 1]) F.box('timber', ax + sd * (aw / 2 - 0.03) - 0.04, ax + sd * (aw / 2 - 0.03) + 0.04, 0, cy + R * 0.8, -1.9, -0.25, { color: 0x4a3a2c, lod: 'mid' });
  }
  for (const h of holes.slice(1)) sashWindow(F, (h.x0 + h.x1) / 2, h.y0, 1.1, h.y1 - h.y0, { cols: 3, up: 2, down: 2, paint, glass: Math.floor(h.x0 * 3) & 7, head: 'architrave', wall });
  ups.forEach((u, i) => sashWindow(F, u.x, u.y, u.w, u.h, { cols: 3, up: 2, down: u.h > 2 ? 3 : 2, paint, glass: (i * 3) & 7, head: 'architrave', wall, open: i === 5 ? 1 : 0 }));
  // the band and the fascia over the ground floor, the sign out on its bracket, the cornice
  F.box('stone', -Wd / 2, Wd / 2, floors[1] - 0.15, floors[1] + 0.05, -0.02, 0.08, { color: 0xd8ccb0, lod: 'far' });
  F.panel('signs', ax, I.arch.h + 0.4, 6.2, 0.75, 0.04, REG.fascia.inn, { lod: 'mid' });
  hangingSign(F, ax + 3.6, floors[1] + 0.6, REG.swan, { len: 1.9, size: 1.15 });
  F.box('timber', -Wd / 2 - 0.1, Wd / 2 + 0.1, I.h - 0.3, I.h, -0.02, 0.3, { color: paint, lod: 'far' });
  F.box('stone', -Wd / 2, Wd / 2, -0.6, 0.35, 0, 0.05, { color: C.stoneDark, lod: 'mid' });
  // the hipped roof: four slopes up to a short ridge
  {
    const g = new THREE.BufferGeometry(), e = I.h, rh = 4.2, ov = 0.35;
    const x0 = -Wd / 2 - ov, x1 = Wd / 2 + ov, z0 = ov, z1 = -D - ov, rz = (z0 + z1) / 2, rx0 = -Wd / 2 + D / 2, rx1 = Wd / 2 - D / 2;
    const A = [x0, e, z0], Bp = [x1, e, z0], Cp = [x1, e, z1], Dp = [x0, e, z1], R0 = [rx0, e + rh, rz], R1 = [rx1, e + rh, rz];
    const v = [...A, ...Bp, ...R1, ...A, ...R1, ...R0, ...Cp, ...Dp, ...R0, ...Cp, ...R0, ...R1, ...Bp, ...Cp, ...R1, ...Dp, ...A, ...R0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    const uv = new Float32Array((v.length / 3) * 2), n = g.attributes.normal;
    for (let i = 0; i < v.length / 3; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2], along = Math.abs(n.getZ(i)) > Math.abs(n.getX(i)); uv[i * 2] = (along ? x : z) / 1.5; uv[i * 2 + 1] = (y - e) * 1.45 / 1.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    F.geo('l17roof', g, { uv: false, color: 0x8a5a46, lod: 'far' });
    for (const bx of [bays[1], bays[3], bays[5]]) dormer(F, bx, e + 0.55, -0.9, { colour: 0x8a5a46, paint, glass: 0 });
    const r = chance(55);
    for (const sx of [-Wd / 2 + 2.5, Wd / 2 - 2.5]) chimney(F, sx, -D / 2, e, e + rh + 1.3, { w: 1.6, d: 0.9, pots: 3, colour: 0x8a5040, r, smoke: SMOKE });
  }
  // the mounting block by the door, the bench by the arch
  K.box('stone', 42.6, 44.0, K.gy(43.3, -9.4) - 0.3, K.gy(43.3, -9.4) + 0.38, -9.9, -8.9, { color: 0xa89e88, lod: 'far' });
  K.box('stone', 43.05, 44.0, K.gy(43.3, -9.4) + 0.38, K.gy(43.3, -9.4) + 0.75, -9.9, -8.9, { color: 0xa89e88, lod: 'far' });
  void low;
}

/** A market stall: a trestle table, poles and a sloping canvas awning, goods heaped on it, baskets under. */
function stall(K, s, r, low) {
  const { gy } = K, F = frame(K, 'S', s.x, s.z, gy(s.x, s.z));
  // build in the stall's own frame turned by ry: use a matrix of our own
  const M = new THREE.Matrix4().makeRotationY(s.ry).setPosition(s.x, gy(s.x, s.z), s.z);
  const put = (key, g, opt) => { g.applyMatrix4(M); return K.place(key, g, opt); };
  const w = s.w, d = s.d, ty = 0.85, cloth = r.pick([0xe0d8c4, 0xd8ccb0, 0xc8b898, 0xe8e0d0, 0xb8a890]);
  put('timber', new THREE.BoxGeometry(w, 0.05, d).translate(0, ty, 0), { color: 0x8a7458, lod: 'mid' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('timber', new THREE.BoxGeometry(0.06, ty, 0.06).translate(sx * (w / 2 - 0.1), ty / 2, sz * (d / 2 - 0.08)), { color: 0x6a5a44, lod: 'mid' });
  for (const sx of [-1, 1]) {
    put('timber', new THREE.CylinderGeometry(0.03, 0.035, 2.45, 5).translate(sx * (w / 2 + 0.02), 1.22, d / 2 + 0.3), { color: 0x6a5a44, lod: 'mid' });
    put('timber', new THREE.CylinderGeometry(0.03, 0.035, 2.05, 5).translate(sx * (w / 2 + 0.02), 1.02, -d / 2 - 0.25), { color: 0x6a5a44, lod: 'mid' });
  }
  // the awning: a canvas sagging between the poles, its front edge hanging in a valance
  const g = new THREE.PlaneGeometry(w + 0.25, d + 0.75, 6, 3).rotateX(-PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const zz = p.getZ(i), xx = p.getX(i); p.setY(i, 2.25 + (zz / (d + 0.75)) * 0.45 - 0.06 * Math.cos((xx / (w + 0.25)) * PI) - 0.02 * Math.sin(xx * 6)); }
  put('plaster', twoSided(g), { color: cloth, lod: 'far' });
  put('plaster', twoSided(new THREE.PlaneGeometry(w + 0.25, 0.25, 6, 1).translate(0, 1.92, -(d + 0.75) / 2 + 0.02)), { color: mixc2(cloth, 0x8a3a2a, 0.3), lod: 'mid' });
  // the goods
  const top = [];
  const heap = (key, geo, n, colFn, sz = 0.85) => { for (let i = 0; i < n; i++) top.push([key, geo, (r() - 0.5) * (w - 0.3), (r() - 0.5) * d * sz, colFn()]); };
  const G = s.goods;
  if (G === 'greens') { heap('foliage', 'cabbage', low ? 8 : 16, () => mixc2(0x6a9a4a, 0x8ab060, r())); heap('clay', 'roots', 10, () => mixc2(0xd07030, 0xc8b890, r())); }
  else if (G === 'apples') heap('clay', 'apple', low ? 30 : 70, () => r() < 0.5 ? 0xa83a24 : mixc2(0x8aa040, 0xc8b040, r()));
  else if (G === 'eggs') { heap('clay', 'apple', 30, () => mixc2(0xe8e0d0, 0xd0b890, r())); }
  else if (G === 'bread') heap('clay', 'loaf', 14, () => mixc2(0xc8863a, 0x9a5a28, r()));
  else if (G === 'cheese') heap('clay', 'cheese', 9, () => mixc2(0xe8c860, 0xd8a850, r()));
  else if (G === 'cloth') heap('plaster', 'bolt', 9, () => r.pick([0x8a2a2a, 0x2a4a7a, 0xd8ccb0, 0x5a6a3a, 0xa88a4a, 0xe8e0d0]));
  else if (G === 'pots') heap('clay', 'jug', 10, () => mixc2(0xa86a40, 0x6a5040, r()));
  else if (G === 'baskets') heap('reed', 'basket', 8, () => mixc2(0xc8b080, 0x9a8458, r()));
  else if (G === 'fish') heap('signs', 'fish', 14, () => mixc2(0xa8b0b8, 0x6a7a88, r()), 0.7);
  for (const [key, kind, x, z, col] of top) {
    let geo;
    if (kind === 'cabbage') geo = new THREE.IcosahedronGeometry(0.11, 1).scale(1, 0.8, 1).translate(0, 0.08, 0);
    else if (kind === 'roots') geo = new THREE.CylinderGeometry(0.03, 0.005, 0.18, 5).rotateZ(PI / 2 + (r() - 0.5)).translate(0, 0.03, 0);
    else if (kind === 'apple') geo = new THREE.SphereGeometry(0.04, 6, 4).translate(0, 0.04, 0);
    else if (kind === 'loaf') geo = new THREE.SphereGeometry(0.12, 8, 5, 0, PI * 2, 0, PI / 2).scale(1.3, 0.75, 0.9);
    else if (kind === 'cheese') geo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12).translate(0, 0.06, 0);
    else if (kind === 'bolt') geo = new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8).rotateZ(PI / 2).translate(0, 0.07, 0);
    else if (kind === 'jug') geo = latheGeo([[0, 0], [0.07, 0], [0.1, 0.1], [0.07, 0.2], [0.05, 0.24], [0.06, 0.26], [0, 0.26]], 8, 0.4);
    else if (kind === 'basket') geo = latheGeo([[0, 0], [0.13, 0], [0.16, 0.18], [0.15, 0.19], [0, 0.04]], 8, 0.4);
    else geo = flatUV(new THREE.SphereGeometry(0.05, 5, 3).scale(3.2, 0.5, 0.9).translate(0, 0.03, 0));
    const k2 = { color: col, lod: 'near', uv: kind === 'jug' || kind === 'basket' || kind === 'fish' ? false : undefined };
    put(key, geo.rotateY(r() * 6).translate(x, ty + 0.025 + (r() < 0.3 ? 0.06 : 0), z), k2);
  }
  // baskets and a crate under the table and beside it
  for (let i = 0; i < 2; i++) { const g2 = latheGeo([[0, 0], [0.2, 0], [0.23, 0.32], [0.24, 0.33], [0, 0.04]], 10, 0.4).translate((i - 0.5) * 0.8, 0, 0.1); put('reed', g2, { color: mixc2(0xc8b080, 0x9a8458, r()), lod: 'near', uv: false }); }
  put('timber', new THREE.BoxGeometry(0.5, 0.35, 0.4).translate(w / 2 + 0.4, 0.175, d / 2 + 0.1), { color: 0x9a8060, lod: 'near' });
  void F;
}

/** A cart or waggon standing, its shafts down; a barrow, a handcart, a sedan chair. */
function vehicle(K, c, r) {
  const M = new THREE.Matrix4().makeRotationY(c.ry).setPosition(c.x, K.gy(c.x, c.z), c.z);
  const put = (key, g, opt) => { g.applyMatrix4(M); return K.place(key, g, opt); };
  const wood = mixc2(0x7a6248, 0x5a4a3a, r()), paintC = r.pick([0x6a4a3a, 0x3a4a5a, 0x5a3a2a]);
  const wheel = (x, z, R, spokes = 12) => {
    put('timber', new THREE.TorusGeometry(R - 0.03, 0.045, 5, 24).rotateY(PI / 2).translate(x, R, z), { color: 0x4a3a2c, lod: 'mid' });
    put('iron', new THREE.TorusGeometry(R, 0.022, 4, 24).rotateY(PI / 2).translate(x, R, z), { color: 0x2a2826, lod: 'mid' });
    put('timber', new THREE.CylinderGeometry(0.09, 0.11, 0.3, 8).rotateZ(PI / 2).translate(x, R, z), { color: 0x4a3a2c, lod: 'mid' });
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * PI * 2; put('timber', new THREE.CylinderGeometry(0.018, 0.022, R - 0.1, 4).translate(0, (R - 0.1) / 2 + 0.06, 0).rotateX(a).translate(x, R, z), { color: 0x5a4a38, lod: 'near' }); }
  };
  if (c.kind === 'cart' || c.kind === 'waggon') {
    const L = c.kind === 'cart' ? 2.6 : 4.6, w = c.kind === 'cart' ? 1.35 : 1.75, R = c.kind === 'cart' ? 0.72 : 0.66, by = R + 0.15;
    put('timber', new THREE.BoxGeometry(w, 0.08, L).translate(0, by, 0.4), { color: wood, lod: 'far' });
    for (const s of [-1, 1]) put('timber', new THREE.BoxGeometry(0.06, 0.5, L).translate(s * w / 2, by + 0.29, 0.4), { color: paintC, lod: 'far' });
    put('timber', new THREE.BoxGeometry(w, 0.5, 0.06).translate(0, by + 0.29, 0.4 + L / 2), { color: paintC, lod: 'far' });
    put('timber', new THREE.BoxGeometry(w, 0.35, 0.06).translate(0, by + 0.21, 0.4 - L / 2), { color: paintC, lod: 'far' });
    if (c.kind === 'cart') { for (const s of [-1, 1]) wheel(s * (w / 2 + 0.12), 0.4, R); }
    else { for (const s of [-1, 1]) { wheel(s * (w / 2 + 0.12), 0.4 + L / 2 - 0.7, 0.75); wheel(s * (w / 2 + 0.12), 0.4 - L / 2 + 0.6, 0.6); } }
    // the shafts resting on the cobbles
    for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.04, 0.05, 2.6, 5).rotateX(PI / 2 - 0.3).translate(s * 0.5, by * 0.55, 0.4 - L / 2 - 1.15); put('timber', g, { color: wood, lod: 'mid' }); }
    if (c.kind === 'waggon') {
      // the tilt: canvas on hoops
      const g = new THREE.CylinderGeometry(w / 2 + 0.1, w / 2 + 0.1, L - 0.2, 12, 1, true, -PI / 2, PI).rotateX(PI / 2).translate(0, by + 0.55, 0.4);
      put('plaster', g, { color: 0xe0d8c4, lod: 'far' });
      for (let i = 0; i < 4; i++) put('timber', new THREE.TorusGeometry(w / 2 + 0.11, 0.025, 4, 10, PI).translate(0, by + 0.55, 0.4 - L / 2 + 0.2 + i * (L - 0.4) / 3), { color: 0x6a5a44, lod: 'mid' });
      put('signs', toRegion(new THREE.PlaneGeometry(2.2, 0.28), REG.fascia.carrier).rotateY(PI / 2).translate(w / 2 + 0.03, by + 0.35, 0.4), { lod: 'mid', uv: false });
    } else {
      // a load of sacks and a cask
      for (let i = 0; i < 4; i++) put('plaster', lumpGeo(0.3, 60 + i, { sy: 0.6, sx: 1.2, rough: 0.12, detail: 1 }).translate((i % 2 - 0.5) * 0.6, by + 0.25, 0.9 - Math.floor(i / 2) * 0.7), { color: mixc2(0xc0ac80, 0x9a8a68, r()), lod: 'mid', uv: false });
    }
  } else if (c.kind === 'barrow') {
    put('timber', new THREE.BoxGeometry(0.6, 0.3, 0.75).translate(0, 0.45, 0.1), { color: wood, lod: 'mid' });
    for (const s of [-1, 1]) put('timber', new THREE.CylinderGeometry(0.025, 0.03, 1.5, 5).rotateX(PI / 2 - 0.2).translate(s * 0.22, 0.42, 0.0), { color: wood, lod: 'mid' });
    wheel(0, -0.62, 0.22, 8);
    put('earth', heapGeo(0.25, 0.12, 0.3, 7, 0.4).translate(0, 0.6, 0.1), { color: 0x4a3a2a, lod: 'near', uv: false });
  } else if (c.kind === 'handcart') {
    put('timber', new THREE.BoxGeometry(1.0, 0.06, 1.4).translate(0, 0.62, 0.2), { color: wood, lod: 'mid' });
    for (const s of [-1, 1]) { put('timber', new THREE.BoxGeometry(0.05, 0.25, 1.4).translate(s * 0.5, 0.75, 0.2), { color: wood, lod: 'mid' }); wheel(s * 0.6, 0.2, 0.45, 10); put('timber', new THREE.CylinderGeometry(0.025, 0.03, 1.2, 5).rotateX(PI / 2).translate(s * 0.35, 0.64, -1.0), { color: wood, lod: 'mid' }); }
    for (let i = 0; i < 3; i++) put('plaster', lumpGeo(0.24, 70 + i, { sy: 0.7, sx: 1.2, rough: 0.12, detail: 1 }).translate((i - 1) * 0.3, 0.86, 0.2 + (i % 2) * 0.3), { color: mixc2(0xc0ac80, 0x9a8a68, r()), lod: 'near', uv: false });
  } else if (c.kind === 'chair') {
    // a sedan chair: a tall box with a domed roof, glazed sides, a door in front, its poles
    put('timber', new THREE.BoxGeometry(0.72, 1.5, 0.9).translate(0, 0.95, 0), { color: 0x2a2a30, lod: 'far' });
    put('timber', new THREE.CylinderGeometry(0.46, 0.46, 0.72, 10, 1, false, 0, PI).rotateZ(PI / 2).scale(1, 0.4, 1).translate(0, 1.7, 0), { color: 0x2a2a30, lod: 'mid' });
    put('signs', toRegion(new THREE.PlaneGeometry(0.5, 0.55), REG.win[1]).translate(0, 1.25, -0.455).rotateY(PI), { lod: 'mid', uv: false });
    for (const s of [-1, 1]) put('timber', new THREE.CylinderGeometry(0.03, 0.03, 3.4, 5).rotateX(PI / 2).translate(s * 0.4, 0.95, 0), { color: 0x4a3a2c, lod: 'mid' });
    put('iron', new THREE.BoxGeometry(0.74, 0.04, 0.92).translate(0, 1.72, 0), { color: 0xb08a40, lod: 'near' });
  }
}

/**
 * The market place: its stalls, the market house on its arcade of round arches with the room over,
 * hipped roof and the clock in a cupola; the town pump and horse trough; the carts and the waggon.
 */
function marketPlace(K, low, r) {
  for (const s of STALLS) stall(K, s, r, low);
  for (const c of CARTS) vehicle(K, c, chance(Math.round(c.x * 13 + c.z)));
  const M = MARKET_HOUSE, base = K.gy((M.x0 + M.x1) / 2, (M.z0 + M.z1) / 2), wall = 0xa05e46, P = weather(K.gy, base + M.top, 0.8);
  // the arcade's piers and round arches of stone, the room above in brick, its sashes
  const F = frame(K, 'S', (M.x0 + M.x1) / 2, M.z1, base), FW = frame(K, 'W', M.x0, (M.z0 + M.z1) / 2, base), FE = frame(K, 'E', M.x1, (M.z0 + M.z1) / 2, base), FN = frame(K, 'N', (M.x0 + M.x1) / 2, M.z0, base);
  const W = M.x1 - M.x0, D = M.z1 - M.z0;
  const arcade = (Fr, len, n) => {
    const step = len / n;
    for (let i = 0; i <= n; i++) Fr.box('stone', -len / 2 + i * step - 0.4, -len / 2 + i * step + 0.4, -0.4, M.arcade, -0.8, 0, { color: C.stone, seg: 0.6, paint: (x, y) => (y < base + 0.6 ? 0.75 : 1) });
    for (let i = 0; i < n; i++) {
      const cx = -len / 2 + (i + 0.5) * step, R = step / 2 - 0.4, s = new THREE.Shape();
      s.moveTo(-step / 2, 0); s.lineTo(-step / 2, R + 0.5); s.lineTo(step / 2, R + 0.5); s.lineTo(step / 2, 0); s.lineTo(R, 0); s.absarc(0, 0, R, 0, PI, false); s.lineTo(-step / 2, 0);
      Fr.geo('stone', new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false }).translate(cx, M.arcade - R - 0.5 + 0.5, -0.8), { color: C.stone, lod: 'far' });
    }
    Fr.box('stone', -len / 2 - 0.05, len / 2 + 0.05, M.arcade + 0.5, M.arcade + 0.72, -0.82, 0.08, { color: 0xd8ccb0, lod: 'far' });
  };
  arcade(F, W, 2); arcade(FN, W, 2); arcade(FW, D, 3); arcade(FE, D, 3);
  // the floor of the room over the arcade (its underside a timber ceiling on beams)
  K.box('timber', M.x0 + 0.6, M.x1 - 0.6, base + M.arcade + 0.3, base + M.arcade + 0.5, M.z0 + 0.6, M.z1 - 0.6, { color: 0x5a4a38, lod: 'far' });
  for (let x = M.x0 + 1.2; x < M.x1 - 0.8; x += 1.0) K.box('timber', x - 0.1, x + 0.1, base + M.arcade + 0.1, base + M.arcade + 0.3, M.z0 + 0.6, M.z1 - 0.6, { color: 0x4a3a2c, lod: 'mid' });
  // the room: brick with stone dressings, sashes all round
  const yr = M.arcade + 0.72, top = M.top + 0.6;
  for (const [Fr, len, n] of [[F, W, 2], [FN, W, 2], [FW, D, 3], [FE, D, 3]]) {
    const wins = Array.from({ length: n }, (_, i) => -len / 2 + (len * (i + 0.5)) / n);
    wallWith(Fr, 'brick', -len / 2, len / 2, yr, top, 0.8, wins.map((x) => ({ x0: x - 0.6, x1: x + 0.6, y0: yr + 0.5, y1: yr + 2.6 })), { color: wall, seg: 0.8, paint: P });
    for (const x of wins) sashWindow(Fr, x, yr + 0.5, 1.2, 2.1, { cols: 3, up: 2, down: 3, paint: C.paint, glass: 3, head: 'arch', wall, rec: 0.12 });
    Fr.box('stone', -len / 2 - 0.1, len / 2 + 0.1, top, top + 0.3, -0.8, 0.22, { color: C.stone, lod: 'far' });
    for (const x of [-len / 2, len / 2]) for (let y = yr, k = 0; y < top - 0.2; y += 0.32, k++) { const L = k % 2 ? 0.3 : 0.5, s = x < 0 ? 1 : -1; Fr.box('stone', Math.min(x, x + s * L), Math.max(x, x + s * L), y, y + 0.3, -0.02, 0.015, { color: 0xd8ccb0, lod: 'mid' }); }
  }
  // the hipped roof and the cupola with its clock faces and a vane
  {
    const e = base + top + 0.3, rh = 3.0, ov = 0.4, cx = (M.x0 + M.x1) / 2, cz = (M.z0 + M.z1) / 2;
    const x0 = M.x0 - ov, x1 = M.x1 + ov, z0 = M.z0 - ov, z1 = M.z1 + ov, h0 = cz - (D - W) / 2, h1 = cz + (D - W) / 2;
    const A = [x0, e, z1], Bp = [x1, e, z1], Cp = [x1, e, z0], Dp = [x0, e, z0], R0 = [cx, e + rh, h0], R1 = [cx, e + rh, h1];
    const v = [...A, ...Bp, ...R1, ...Bp, ...Cp, ...R0, ...Bp, ...R0, ...R1, ...Cp, ...Dp, ...R0, ...Dp, ...A, ...R1, ...Dp, ...R1, ...R0];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    K.place('l17roof', g, { color: 0x5e6068 });
    const cy = e + rh - 0.6;
    K.box('timber', cx - 0.9, cx + 0.9, cy, cy + 1.7, cz - 0.9, cz + 0.9, { color: C.paint, lod: 'far' });
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const ry = Math.atan2(nx, nz);
      K.place('signs', toRegion(new THREE.CircleGeometry(0.55, 20), REG.clock).translate(0, 0, 0.92).rotateY(ry).translate(cx, cy + 0.85, cz), { uv: false, lod: 'mid', color: 0xffffff });
    }
    K.place('timber', new THREE.ConeGeometry(1.25, 1.3, 4).rotateY(PI / 4).translate(cx, cy + 2.35, cz), { color: 0x4a5a5a, lod: 'far' });
    K.place('iron', new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4).translate(cx, cy + 3.5, cz), { color: 0x2a2826, lod: 'mid' });
    K.place('iron', new THREE.BoxGeometry(0.7, 0.18, 0.02).translate(cx + 0.2, cy + 3.9, cz), { color: 0xb08a40, lod: 'mid' });
  }
  // the town pump: a fluted column of stone, an iron handle and spout; the horse trough
  {
    const x = TOWN_PUMP.x, z = TOWN_PUMP.z, y = K.gy(x, z);
    K.box('stone', x - 0.42, x + 0.42, y - 0.3, y + 0.25, z - 0.42, z + 0.42, { color: 0xb8ae98, lod: 'far' });
    K.place('stone', latheGeo([[0.0, 0], [0.3, 0], [0.3, 0.1], [0.24, 0.2], [0.22, 1.6], [0.28, 1.75], [0.3, 1.85], [0.18, 1.95], [0.0, 2.05]], 12, 1).translate(x, y + 0.25, z), { color: C.stone, lod: 'far', uv: false });
    K.place('iron', new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8).rotateZ(PI / 2 - 0.3).translate(x + 0.42, y + 1.1, z), { color: 0x2a2826, lod: 'mid' });
    K.place('iron', new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6).rotateZ(-0.5).translate(x - 0.4, y + 1.55, z), { color: 0x2a2826, lod: 'mid' });
    const tx = x + 1.5, ty = K.gy(tx, z);
    K.box('stone', tx - 1.2, tx + 1.2, ty - 0.3, ty + 0.75, z - 0.45, z + 0.45, { color: 0xa8a090, seg: 0.5, paint: (xx, yy) => (yy < ty + 0.2 ? 0.65 : 1) });
    K.wb.add('water', new THREE.PlaneGeometry(2.1, 0.62).rotateX(-PI / 2).translate(tx, ty + 0.66, z), {}, { color: 0xffffff, lod: 'mid' });
    K.place('rock', new THREE.CircleGeometry(1.2, 14).rotateX(-PI / 2).translate(x + 0.4, y + 0.02, z - 0.2), { color: 0x3a3a34, lod: 'mid' });
  }
}

/**
 * Lamps, posts, a lamplighter's ladder left against a post; a mounting block, a pair of sacks by a
 * door, crates and a hand barrow at the shop doors; benches.
 */
function streetFurniture(K, low, r) {
  const lantern = (x, y, z) => {
    // a four-sided lantern of glass in an iron frame, a cap and a chimney: unlit by day
    K.place('signs', toRegion(new THREE.CylinderGeometry(0.17, 0.13, 0.42, 4, 1, true), REG.lamp).rotateY(PI / 4).translate(x, y + 0.21, z), { uv: false, lod: 'mid', color: 0xffffff });
    K.place('iron', new THREE.ConeGeometry(0.22, 0.22, 4).rotateY(PI / 4).translate(x, y + 0.53, z), { color: 0x22221e, lod: 'mid' });
    K.place('iron', new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6).translate(x, y + 0.7, z), { color: 0x22221e, lod: 'mid' });
    K.place('iron', new THREE.CylinderGeometry(0.15, 0.1, 0.06, 4).rotateY(PI / 4).translate(x, y - 0.03, z), { color: 0x22221e, lod: 'mid' });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; K.place('iron', new THREE.CylinderGeometry(0.012, 0.012, 0.44, 3).translate(x + Math.cos(a) * 0.16, y + 0.21, z + Math.sin(a) * 0.16), { color: 0x22221e, lod: 'near' }); }
  };
  for (const L of LAMPS) {
    const y0 = K.gy(L.x, L.z);
    if (L.face === 'post') {
      K.place('timber', new THREE.CylinderGeometry(0.08, 0.11, 3.1, 8).translate(L.x, y0 + 1.55, L.z), { color: 0x2e3a32, lod: 'far' });
      K.place('iron', new THREE.BoxGeometry(0.6, 0.04, 0.04).translate(L.x, y0 + 2.85, L.z), { color: 0x22221e, lod: 'mid' });
      lantern(L.x, y0 + 3.1, L.z);
    } else {
      const s = L.face === 'E' ? 1 : -1, ax = L.x + s * 0.9, y = y0 + 3.4;
      K.place('iron', new THREE.BoxGeometry(1.0, 0.04, 0.04).translate(L.x + s * 0.5, y + 0.75, L.z), { color: 0x22221e, lod: 'mid' });
      K.place('iron', new THREE.BoxGeometry(0.03, 0.03, 0.95).rotateY(PI / 2).rotateZ(s * 0.75).translate(L.x + s * 0.33, y + 0.42, L.z), { color: 0x22221e, lod: 'mid' });
      K.place('iron', new THREE.TorusGeometry(0.14, 0.012, 3, 10).translate(L.x + s * 0.45, y + 0.6, L.z), { color: 0x22221e, lod: 'near' });
      lantern(ax, y, L.z);
    }
  }
  // the lamplighter's ladder against a lamp's post, left while he trims the wicks along the street
  {
    const L = LAMPS.find((q) => q.face === 'post'), y0 = K.gy(L.x, L.z);
    for (const s of [-1, 1]) K.place('timber', new THREE.CylinderGeometry(0.025, 0.025, 3.0, 5).rotateX(-0.22).translate(L.x + s * 0.2, y0 + 1.47, L.z + 0.47), { color: 0x9a8264, lod: 'mid' });
    for (let i = 0; i < 8; i++) { const h = 0.3 + i * 0.34; K.place('timber', new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4).rotateZ(PI / 2).translate(L.x, y0 + h, L.z + 0.47 + (1.47 - h) * Math.tan(0.22)), { color: 0x9a8264, lod: 'near' }); }
  }
  // the kerb posts: oak, painted, a little leaning
  for (const [x, z] of POSTS) K.place('timber', new THREE.CylinderGeometry(0.1, 0.12, 1.25, 8).rotateZ((r() - 0.5) * 0.06).translate(x, K.gy(x, z) + 0.45, z), { color: mixc2(0x3a3a34, 0x5a4a3a, r()), lod: 'mid' });
  // odds and ends at the doors: sacks, a crate, a broom, a bench under a window
  for (const p of PLOTS) {
    const rr = chance(p.seed + 3);
    if (rr() < 0.45) {
      const u = p.door + (rr() < 0.5 ? 1.2 : -1.2), [x, z] = plotAt(p, u, 0.35), y = K.gy(x, z);
      const k = rr();
      if (k < 0.35) cask(K, x, y, z, { s: 0.85 + rr() * 0.2, colour: mixc2(0x7a5a3a, 0x5a4a38, rr()), lod: 'near' });
      else if (k < 0.65) K.place('plaster', lumpGeo(0.3, Math.floor(rr() * 99), { sy: 1.3, sx: 0.85, rough: 0.12, detail: 1 }).translate(x, y + 0.36, z), { color: mixc2(0xc0ac80, 0x9a8a68, rr()), lod: 'near', uv: false });
      else if (k < 0.85) basket(K, x, y, z, 1.2, { key: 'clay', color: 0xa83a24 }, rr);
      else K.box('timber', x - 0.35, x + 0.35, y, y + 0.45, z - 0.25, z + 0.25, { color: 0x9a8060, lod: 'near' });
    }
  }
  void low;
}

/**
 * The ends of the town and the country round it. North: the churchyard wall with its iron gates
 * shut, headstones and yews, the parish church: a tall west tower of stone, buttressed, battlemented,
 * pinnacled, a clock, the nave and aisles behind with their traceried windows and lead roofs. South:
 * the turnpike gate across the road, the tollhouse with its board of tolls, hedges and elms along the
 * road going on into fields. All round: trees in the gardens behind the houses, the hills, a windmill.
 */
function townEnds(K, G, look, low, r) {
  const { gy } = K, ch = CHURCH;
  // ── the churchyard wall, its piers and gates, the graves, the yews
  const wz = ch.wallZ - 0.25, wy = gy(ch.x, wz);
  K.box('stone', STREET.west - 2, STREET.east + 2, wy - 0.4, wy + 1.4, wz - 0.3, wz + 0.3, { color: 0xb0a488, seg: 0.6, paint: weather(gy, wy + 1.4, 0.8) });
  K.box('stone', STREET.west - 2.1, STREET.east + 2.1, wy + 1.4, wy + 1.55, wz - 0.36, wz + 0.36, { color: 0x9a9480, lod: 'mid' });
  for (const s of [-1, 1]) {
    const px = ch.x + s * 1.9;
    K.box('stone', px - 0.38, px + 0.38, wy - 0.4, wy + 2.5, wz - 0.38, wz + 0.38, { color: 0xc0b498, lod: 'far' });
    K.place('stone', new THREE.SphereGeometry(0.28, 10, 6).translate(px, wy + 2.85, wz), { color: 0xc0b498, lod: 'mid' });
    for (let i = 0; i < 10; i++) K.place('iron', new THREE.CylinderGeometry(0.018, 0.018, 1.9, 4).translate(ch.x + s * (0.15 + i * 0.16), wy + 0.95, wz), { color: 0x22221e, lod: 'mid' });
  }
  K.box('signs', ch.x - 1.5, ch.x + 1.5, wy, wy + 1.4, wz - 0.31, wz - 0.29, { lod: 'far', uv: false, color: 0x000000 });
  K.box('iron', ch.x - 1.52, ch.x + 1.52, wy + 1.75, wy + 1.85, wz - 0.03, wz + 0.03, { color: 0x22221e, lod: 'mid' });
  const graves = [];
  for (let i = 0; i < (low ? 30 : 70); i++) {
    const x = STREET.west - 6 + r() * (STREET.east - STREET.west + 12), z = wz - 1.5 - r() * 7;
    if (Math.abs(x - ch.x) < 2.2) continue;
    graves.push({ x, y: gy(x, z) - 0.1, z, ry: (r() - 0.5) * 0.2, rz: (r() - 0.5) * 0.12, sx: 0.8 + r() * 0.5, sy: 0.7 + r() * 0.6, s: 1, color: mixc2(0xa8a090, 0x6a6a5a, r()) });
  }
  K.wb.inst('stone', boxGeo(0.55, 0.9, 0.1, 1), graves.map((q) => ({ ...q, y: q.y + 0.45 * q.sy })), { lod: 'mid' });
  for (const [x, z, s] of [[STREET.west + 1.5, wz - 4, 1.0], [STREET.east - 1.0, wz - 5, 1.2], [ch.x - 7, wz - 9, 0.9]]) {
    K.place('timber', new THREE.CylinderGeometry(0.25 * s, 0.4 * s, 2.0, 8).translate(x, gy(x, z) + 1.0, z), { color: 0x5a3e30, lod: 'far' });
    for (let i = 0; i < 7; i++) K.wb.add('foliage', clumpGeo(3.6 * s, 4.2 * s, ATLAS.cypress, 3, 0.15), { x: x + (r() - 0.5) * 1.6 * s, y: gy(x, z) + 1.0 + r() * 1.2, z: z + (r() - 0.5) * 1.6 * s, ry: r() * 3 }, { color: lin(0x6a8a5a, 0.9 + r() * 0.2), lod: 'far' });
  }
  // ── the church: the tower, its stages, buttresses, belfry openings, battlements and pinnacles
  {
    const T = ch.tower, tz = T.z, tx = ch.x, by = gy(tx, tz) - 0.4, half = T.w / 2, sc = 0xc8b898;
    const P = (x, y) => 0.82 + 0.18 * Math.min(1, (y - by) / 4) - 0.06 * Math.max(0, Math.sin(y * 0.7 + x));
    K.box('stone', tx - half, tx + half, by, by + T.h, tz - half, tz + half, { color: sc, seg: 1.2, paint: P });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const k of [0, 1]) {
      const bx = tx + sx * (half + 0.2), bz = tz + sz * (half - 0.4);
      const [w, d] = k ? [0.8, 0.6] : [0.6, 0.8], ox = k ? 0 : sx * 0.2, oz = k ? sz * 0.2 : 0;
      for (let st = 0; st < 3; st++) K.box('stone', bx - w / 2 + ox - (k ? 0 : sx * 0.2) * 0 - st * 0.0, bx + w / 2 + ox, by, by + T.h * (0.35 + st * 0.22), bz - d / 2 + oz, bz + d / 2 + oz, { color: mixc2(sc, 0x8a8070, 0.1), lod: 'far' });
    }
    for (const y of [by + 7, by + 13.5]) K.box('stone', tx - half - 0.08, tx + half + 0.08, y, y + 0.25, tz - half - 0.08, tz + half + 0.08, { color: 0xb0a488, lod: 'far' });
    K.box('stone', tx - half - 0.15, tx + half + 0.15, by + T.h, by + T.h + 0.3, tz - half - 0.15, tz + half + 0.15, { color: 0xb0a488, lod: 'far' });
    // battlements and pinnacles
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const c = tx - half + 0.35 + i * (T.w - 0.7) / 4;
      K.box('stone', c - 0.32, c + 0.32, by + T.h + 0.3, by + T.h + 1.0, tz + s * half - 0.25, tz + s * half + 0.15, { color: sc, lod: 'mid' });
      const cz = tz - half + 0.35 + i * (T.w - 0.7) / 4;
      K.box('stone', tx + s * half - 0.25, tx + s * half + 0.15, by + T.h + 0.3, by + T.h + 1.0, cz - 0.32, cz + 0.32, { color: sc, lod: 'mid' });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      K.box('stone', tx + sx * half - 0.35, tx + sx * half + 0.35, by + T.h + 0.3, by + T.h + 1.6, tz + sz * half - 0.35, tz + sz * half + 0.35, { color: sc, lod: 'far' });
      K.place('stone', new THREE.ConeGeometry(0.4, 2.2, 4).rotateY(PI / 4).translate(tx + sx * half, by + T.h + 2.7, tz + sz * half), { color: sc, lod: 'far' });
    }
    K.place('iron', new THREE.CylinderGeometry(0.03, 0.03, 2.2, 4).translate(tx, by + T.h + 1.6, tz), { color: 0x22221e, lod: 'mid' });
    K.place('iron', new THREE.ConeGeometry(0.2, 0.9, 4).rotateZ(PI / 2).translate(tx + 0.4, by + T.h + 2.5, tz), { color: 0xb08a40, lod: 'mid' });
    // the west door and window, the belfry lights, the clock facing down the street
    const face = tz + half + 0.02;
    K.place('signs', toRegion(new THREE.PlaneGeometry(1.8, 4.2), REG.church).translate(tx, by + 6.6, face), { uv: false, lod: 'far' });
    K.place('stone', new THREE.TorusGeometry(0.95, 0.12, 4, 12, PI).translate(tx, by + 8.7, face), { color: 0xb0a488, lod: 'mid' });
    K.box('timber', tx - 0.8, tx + 0.8, by + 0.4, by + 3.0, face - 0.25, face - 0.15, { color: 0x4a3a2c, lod: 'far' });
    K.place('stone', new THREE.TorusGeometry(0.9, 0.14, 4, 12, PI).translate(tx, by + 3.0, face), { color: 0xb0a488, lod: 'mid' });
    // the belfry's paired lights, dark, with their louvres, under pointed heads
    for (const s of [-1, 1]) {
      const bx = tx + s * 0.85;
      K.box('signs', bx - 0.38, bx + 0.38, by + 17.4, by + 20.0, face - 0.02, face + 0.005, { uv: false, lod: 'far', color: 0x000000 });
      for (let i = 0; i < 6; i++) K.box('timber', bx - 0.38, bx + 0.38, by + 17.6 + i * 0.4, by + 17.68 + i * 0.4, face, face + 0.06, { color: 0x5a4a3a, lod: 'mid' });
      K.place('stone', new THREE.TorusGeometry(0.42, 0.08, 4, 10, PI).translate(bx, by + 20.0, face + 0.02), { color: 0xb0a488, lod: 'mid' });
    }
    K.place('signs', toRegion(new THREE.CircleGeometry(1.0, 20), REG.clock).translate(tx, by + 15.4, face + 0.03), { uv: false, lod: 'far' });
    K.place('stone', new THREE.TorusGeometry(1.05, 0.08, 4, 20).translate(tx, by + 15.4, face + 0.03), { color: 0xb0a488, lod: 'mid' });
    // the nave and its aisles, clerestory, lead roofs; the chancel beyond
    const N = ch.nave, nz = (N.z0 + N.z1) / 2, nl = N.z0 - N.z1, ny = gy(tx, nz) - 0.4;
    K.box('stone', tx - N.w / 2, tx + N.w / 2, ny, ny + 11, N.z1, N.z0, { color: sc, seg: 1.5, paint: P });
    for (const s of [-1, 1]) {
      K.box('stone', tx + s * N.w / 2 - (s > 0 ? 0 : N.aisle), tx + s * N.w / 2 + (s > 0 ? N.aisle : 0), ny, ny + 6.5, N.z1 + 1, N.z0, { color: mixc2(sc, 0x9a9078, 0.2), seg: 1.5, paint: P });
      const lean = new THREE.BoxGeometry(N.aisle + 0.6, 0.12, nl).rotateZ(s * -0.32).translate(tx + s * (N.w / 2 + N.aisle / 2), ny + 7.25, nz + 0.5);
      K.place('iron', lean, { color: 0x7a8282 });
      for (let i = 0; i < 5; i++) {
        const z = N.z0 - 2.5 - i * (nl - 4) / 4, ax = tx + s * (N.w / 2 + N.aisle) + s * 0.03;
        K.place('signs', toRegion(new THREE.PlaneGeometry(1.4, 3.2), REG.church).rotateY(s * PI / 2).translate(ax, ny + 3.6, z), { uv: false, lod: 'mid' });
        K.box('stone', ax - 0.3, ax + 0.3, ny, ny + 6.2, z + 1.3, z + 1.9, { color: mixc2(sc, 0x8a8070, 0.1), lod: 'mid' });
        K.place('signs', toRegion(new THREE.PlaneGeometry(1.2, 1.8), REG.church).rotateY(s * PI / 2).translate(tx + s * (N.w / 2 + 0.03), ny + 9.0, z), { uv: false, lod: 'mid' });
      }
    }
    const roof = new THREE.BufferGeometry(), e = ny + 11, rh = 3.2, x0 = tx - N.w / 2 - 0.3, x1 = tx + N.w / 2 + 0.3;
    roof.setAttribute('position', new THREE.Float32BufferAttribute([x0, e, N.z1, x0, e, N.z0, tx, e + rh, N.z0, x0, e, N.z1, tx, e + rh, N.z0, tx, e + rh, N.z1, x1, e, N.z0, x1, e, N.z1, tx, e + rh, N.z1, x1, e, N.z0, tx, e + rh, N.z1, tx, e + rh, N.z0], 3));
    K.place('iron', twoSided(roof), { color: 0x7a8282 });
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.box('stone', tx + s * N.w / 2 - 0.2, tx + s * N.w / 2 + 0.2, e, e + 0.6, N.z0 - 0.6 - i * nl / 7, N.z0 - 0.1 - i * nl / 7, { color: sc, lod: 'mid' });
    K.box('stone', tx - 3.5, tx + 3.5, ny, ny + 8.5, N.z1 - 9, N.z1, { color: sc, seg: 1.5, paint: P });
    const ch2 = new THREE.BufferGeometry(), e2 = ny + 8.5;
    ch2.setAttribute('position', new THREE.Float32BufferAttribute([tx - 3.8, e2, N.z1 - 9, tx - 3.8, e2, N.z1, tx, e2 + 2.8, N.z1, tx - 3.8, e2, N.z1 - 9, tx, e2 + 2.8, N.z1, tx, e2 + 2.8, N.z1 - 9, tx + 3.8, e2, N.z1, tx + 3.8, e2, N.z1 - 9, tx, e2 + 2.8, N.z1 - 9, tx + 3.8, e2, N.z1, tx, e2 + 2.8, N.z1 - 9, tx, e2 + 2.8, N.z1], 3));
    K.place('l17roof', twoSided(ch2), { color: 0x8a5a48 });
  }
  // ── the turnpike: the gate across the road, its posts, the tollhouse, the board of tolls
  {
    const T = TURNPIKE, H2 = T.house, y = gy((H2.x0 + H2.x1) / 2, (H2.z0 + H2.z1) / 2);
    K.box('brick', H2.x0, H2.x1, y - 0.4, y + 3.0, H2.z0, H2.z1, { color: 0x9a5c46, seg: 0.6, paint: weather(gy, y + 3, 0.9) });
    // its canted bay to the road, a window in each face to watch both ways
    const bayF = frame(K, 'E', H2.x1, (H2.z0 + H2.z1) / 2, y);
    bayF.geo('brick', new THREE.CylinderGeometry(1.5, 1.5, 3.4, 6, 1, false, -PI / 2, PI).translate(0, 1.3, 0).scale(1, 1, 0.55), { color: 0x9a5c46, lod: 'far' });
    for (const [i, a] of [[0, -1.05], [1, 0], [2, 1.05]]) bayF.geo('signs', toRegion(new THREE.PlaneGeometry(0.6, 1.0), REG.win[i * 3]).translate(0, 1.6, 0).rotateY(a * 0.6).translate(Math.sin(a) * 1.32, 0, Math.cos(a) * 0.75), { uv: false, lod: 'mid' });
    const hr = new THREE.ConeGeometry(4.9, 2.1, 4).rotateY(PI / 4).scale(1, 1, 0.98);
    K.place('l17roof', hr.translate((H2.x0 + H2.x1) / 2 + 0.3, y + 4.0, (H2.z0 + H2.z1) / 2), { color: 0x6a6870 });
    chimney(frame(K, 'E', (H2.x0 + H2.x1) / 2, (H2.z0 + H2.z1) / 2, y), 0, 0, 3.0, 5.4, { w: 0.8, d: 0.8, pots: 1, r, smoke: SMOKE });
    frontDoor(frame(K, 'S', H2.x0 + 1.6, H2.z1, y), 0, 0.15, 0.9, 2.0, { colour: 0x2a3a2a, fan: null, kase: null });
    K.place('signs', toRegion(new THREE.PlaneGeometry(2.4, 0.6), REG.fascia.tolls).rotateY(PI / 2).translate(H2.x1 + 0.05, y + 2.6, H2.z0 + 0.8), { uv: false, lod: 'mid' });
    // the gate: a white five-barred gate on its hanging post and its falling post, shut
    const gy2 = gy(16, T.z);
    for (const x of [T.x0 - 0.3, T.x1 + 0.3]) K.box('timber', x - 0.15, x + 0.15, gy2 - 0.4, gy2 + 1.7, T.z - 0.15, T.z + 0.15, { color: 0xd8d4c8, lod: 'far' });
    const gate = (x0, x1) => {
      for (let i = 0; i < 5; i++) K.box('timber', x0, x1, gy2 + 0.25 + i * 0.27, gy2 + 0.33 + i * 0.27, T.z - 0.04, T.z + 0.04, { color: 0xe8e4d8, lod: 'far' });
      for (const x of [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05]) K.box('timber', x - 0.05, x + 0.05, gy2 + 0.2, gy2 + 1.45, T.z - 0.05, T.z + 0.05, { color: 0xe8e4d8, lod: 'mid' });
      const L = Math.hypot(x1 - x0, 1.1), a = Math.atan2(1.1, x1 - x0);
      K.place('timber', new THREE.BoxGeometry(L, 0.07, 0.06).rotateZ(a).translate((x0 + x1) / 2, gy2 + 0.83, T.z + 0.06), { color: 0xe8e4d8, lod: 'mid' });
    };
    gate(T.x0, 16 - 0.1); gate(16 + 0.1, T.x1);
    K.box('timber', T.x1 + 0.45, S_EAST + 4, gy2, gy2 + 1.2, T.z - 0.06, T.z + 0.06, { color: 0x8a7a64, lod: 'mid' });
  }
  // ── hedges and elms along the road out, fields beyond, trees in the gardens behind the houses
  {
    const hedge = [];
    for (let z = TURNPIKE.z + 2; z < 330; z += 1.6) for (const x of [7.5 + Math.sin(z * 0.05) * 1.5, 24.5 + Math.sin(z * 0.04 + 1) * 1.5]) hedge.push({ x, y: gy(x, z) - 0.1, z, ry: r() * 3, sx: 2.0 + r() * 0.6, sy: 1.6 + r() * 0.6, sz: 2.0 + r() * 0.6, color: lin(mixc2(0x9ab878, 0x7a9858, r()), 1.0) });
    for (let x = S_EAST; x < S_EAST + 5; x += 1.4) hedge.push({ x, y: gy(x, 91) - 0.1, z: 91, ry: r() * 3, sx: 1.8, sy: 1.6, sz: 1.8, color: lin(0x8aa868, 1) });
    for (let z = 91; z < TURNPIKE.z + 1.5; z += 1.4) hedge.push({ x: S_EAST + 4, y: gy(S_EAST + 4, z) - 0.1, z, ry: r() * 3, sx: 1.8, sy: 1.6, sz: 1.8, color: lin(0x8aa868, 1) });
    K.wb.inst('foliage', clumpGeo(1, 1, ATLAS.canopy, 3, 0.3), hedge, { lod: 'far' });
    const elms = [[4, 120, 1.4], [27, 132, 1.5], [3, 175, 1.3], [28, 190, 1.4], [-12, 150, 1.2], [44, 160, 1.5], [6, 230, 1.3], [26, 260, 1.4]];
    // gardens and orchards behind the houses: trees seen over the roofs and the yard wall
    for (let i = 0; i < (low ? 14 : 30); i++) { const side = r() < 0.5, x = side ? -12 - r() * 14 : 40 + r() * 16, z = -95 + r() * 185; if (inRect(x, z, YARD) || (x > 38 && z > -45 && z < 24)) continue; elms.push([x, z, 0.7 + r() * 0.5]); }
    elms.push([-30, -10, 0.9], [-28, 2, 0.8], [-33, -24, 1.0]);
    for (const [x, z, s] of elms) townTree(K, x, z, s, r, { leaf: mixc2(0xa8c890, 0x8ab078, r()), trunk: 0x4a4038, low });
  }
  // ── far off: low hills all round, woods on them, the road's fields, a windmill on the rise to the south
  {
    const far = (g, albedo, kk = 0.0035, vary = null, flat = null) => FAR.push(farPaint(g, { albedo, haze: look.haze ?? 0xe0d8c8, sun: 0xffe2b6, dir: SUN, k: kk, from: [16, 0], hazeK: 1.25, vary, flat }));
    const n1 = (x) => Math.sin(x * 0.011) * 0.5 + Math.sin(x * 0.037 + 2) * 0.3 + Math.sin(x * 0.09 + 5) * 0.2;
    // the ridges: north, south, east and west, turned to face the town
    const ring = [[0, -520, 0, 26], [0, 560, PI, 34], [560, 0, -PI / 2, 22], [-540, 0, PI / 2, 28]];
    for (const [cx, cz, ry, hgt] of ring) {
      const g = ridgeGeo(-900, 900, 0, -2, (x) => hgt + 12 * n1(x + cx) + 5 * Math.abs(Math.sin(x * 0.02 + cz)) ** 3, 160, 60, [[0, 0.3], [0.6, 0.05], [1, -0.4], [0.8, -1]]);
      g.rotateY(ry).translate(cx, 0, cz);
      far(twoSided(g), 0x6a7a4a, 0.0024, (x, y) => 0.8 + 0.3 * Math.sin(x * 0.03 + y) * Math.sin(x * 0.011));
    }
    // woods and hedgerow trees as silhouettes on the nearer slopes
    const trees = [];
    for (let i = 0; i < (low ? 260 : 600); i++) {
      const a = r() * PI * 2, d = 200 + r() * 260, x = 16 + Math.cos(a) * d * 1.2, z = Math.sin(a) * d;
      trees.push([x, G.exact(x, z) - 0.5, z, 7 + r() * 9, r()]);
    }
    const tg = new THREE.BufferGeometry(), pos = [];
    for (const [x, y, z, h, s] of trees) {
      // a rounded crown on a trunk, turned to face the town
      const a = Math.atan2(x - 16, z), cx = Math.cos(a), cz = -Math.sin(a), w = h * (0.5 + s * 0.3), P2 = (u, v) => [x + cx * u, y + v, z + cz * u];
      const pts = [[-w / 2, h * 0.3], [w / 2, h * 0.3], [w * 0.42, h * 0.75], [w * 0.15, h], [-w * 0.25, h * 0.95], [-w * 0.48, h * 0.7]];
      for (let k = 1; k < pts.length - 1; k++) pos.push(...P2(...pts[0]), ...P2(...pts[k]), ...P2(...pts[k + 1]));
      pos.push(...P2(-0.3, 0), ...P2(0.3, 0), ...P2(0.2, h * 0.32), ...P2(-0.3, 0), ...P2(0.2, h * 0.32), ...P2(-0.2, h * 0.32));
    }
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    far(twoSided(tg), 0x3a4a2a, 0.003, null, 0.55);
    // the windmill: a post mill on its rise, its sails
    const wx = 70, wz = 300, wy2 = G.exact(wx, wz);
    const mill = [new THREE.BoxGeometry(3.4, 5, 4).translate(wx, wy2 + 7, wz), new THREE.CylinderGeometry(0.4, 1.6, 4.5, 6).translate(wx, wy2 + 2.2, wz), new THREE.ConeGeometry(2.8, 1.6, 4).rotateY(PI / 4).translate(wx, wy2 + 10.3, wz)];
    for (let i = 0; i < 4; i++) mill.push(new THREE.BoxGeometry(1.4, 9, 0.2).translate(0, 4.6, 0).rotateZ(i * PI / 2 + 0.4).translate(wx, wy2 + 8, wz - 2.2));
    for (const g of mill) far(twoSided(g), 0x6a5a4a, 0.003, null, null);
  }
}
const S_EAST = STREET.east;

// (The people's clothes, 1770s England: world-kit/costumes.js, gent, workman, porter, maid and market.)

/**
 * What moves: the yard pump's handle, worked by the maid (in step with her arms), and the smoke of the
 * morning's fires going up from the chimneys and drifting west in a light air (one draw for all).
 */
function movingParts(K, quality) {
  const group = new THREE.Group();
  group.name = 'lab1700-moving';
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.6, metalness: 0.4 });
  const hg = new THREE.BoxGeometry(0.05, 0.05, 0.85).translate(0, 0, -0.42);
  const handle = new THREE.Mesh(hg, mat);
  handle.position.set(PUMP.x, K.gy(PUMP.x, PUMP.z) + 1.7, PUMP.z - 0.22);
  group.add(handle);
  // the smoke: puffs rising from each smoking pot, soft, greying out
  const per = quality === 'low' ? 4 : 7, n = SMOKE.length * per;
  const base = new THREE.PlaneGeometry(1, 1).translate(-200, 0, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const origin = new Float32Array(n * 3), seed = new Float32Array(n);
  SMOKE.forEach(([x, y, z], i) => { for (let k = 0; k < per; k++) { const j = i * per + k; origin.set([x, y, z], j * 3); seed[j] = k / per + (i * 0.137) % 1; } });
  geo.setAttribute('origin', new THREE.InstancedBufferAttribute(origin, 3));
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = n;
  const time = { value: 0 };
  const smat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { uTime: time },
    vertexShader: `attribute vec3 origin; attribute float seed; uniform float uTime; varying float vA; varying vec2 vUv;
      void main() {
        float age = fract(uTime * 0.06 + seed);
        vec3 c = origin + vec3(-age * age * 7.0 + sin(uTime * 0.4 + seed * 17.0) * 0.4 * age, age * 10.0, -age * age * 2.5);
        float size = 0.45 + age * 3.4;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = position; p.x += 200.0;
        vec3 wp = c + (right * p.x + up * p.y) * size;
        float d = length(cameraPosition - wp);
        vA = smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.7) * 0.4 * exp(-pow(d * 0.0035, 2.0));
        vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `varying float vA; varying vec2 vUv;
      void main() { vec2 q = vUv - 0.5; float r = length(q) * 2.0; float n = 0.8 + 0.2 * sin(q.x * 13.0 + q.y * 7.0);
        float a = (1.0 - smoothstep(0.25, 1.0, r)) * vA * n; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.8, 0.79, 0.76), a); }`,
  });
  const smoke = new THREE.Mesh(geo, smat);
  smoke.name = 'lab1700-smoke'; smoke.frustumCulled = false; smoke.userData.noShadow = true; smoke.renderOrder = 5;
  if (n) group.add(smoke);
  return {
    group,
    update(t) {
      // the pump's handle, a stroke in about a second and a half
      // (it hangs down from its pivot to where her hands can work it, between her waist and her shoulder)
      handle.rotation.x = -0.62 + 0.27 * Math.sin((t * 0.7 + 0.1) * PI * 2);
      time.value = t;
    },
    /** Where the handle's end is now (the maid's hands are on it). */
    handleEnd() { const a = handle.rotation.x, L = 0.8; return [handle.position.x, handle.position.y + L * Math.sin(a), handle.position.z - L * Math.cos(a)]; },
    dispose() { hg.dispose(); mat.dispose(); base.dispose(); geo.dispose(); smat.dispose(); },
  };
}
