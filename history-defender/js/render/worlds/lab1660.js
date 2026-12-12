// The 1660s world's art: a street in Oxford about 1665, laid out by the world's data
// (docs/js/worlds/lab1660.js). Boyle's lodgings: the lab in the back wing of an apothecary's big
// gabled house (stone below, timber-framed and limewashed above, its own stack on the north wall),
// the flagged passage through the street range to the front door, the shop with its shutters let
// down as counters; the walled garden west of the lab with its walks, sundial, box-edged beds,
// mulberry, bell glasses, bee boles, espaliers and the sunny terrace where a prism stands on a
// table; the lane; the street of jettied, gabled houses (timber-framed and plastered in ochre,
// cream and white, some of rubble stone, a few of brick), leaded casements of diamond quarries,
// oriels, signs hanging on iron brackets, posts along the flagged footways, cobbles falling to the
// kennel; the inn and its carriage arch, the college front and gate tower across the street;
// market stalls at the north end, paviors at the south; the town's roofs, trees and spires beyond.
// Period: no sashes, no chimney pots, no raised kerbs, no street lamps, no shop-window glass, and
// the timbers are oak left to weather silver-brown (the black-and-white look is Victorian).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, ATLAS, farPaint, ridgeGeo,
  SURFACE_BASE, atlasUV, PROFILES,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople, alongPath, pathOf } from '../world-kit/people.js';
import { figuresFor, PALETTES } from '../world-kit/costumes.js';
import { localFrame, tintFor } from '../world-kit/props.js';
import { indoorLight } from '../world-kit/indoor.js';
import { cropMaterial, CROP } from '../world-kit/crops.js';
import {
  STREET, streetX, streetDX, HOUSE, GARDEN, BEDS, LANE, LOTS, lotFrame, COLLEGE, SIDE_LANE, MARKET, BARRIER, CHURCH, FAR_TOWER,
  INN, POSTS, TREES, CART_PATH,
} from '../../worlds/lab1660.js';

const SUN = [0.95, -0.72, -0.18];
const PI = Math.PI;
const { texture, shade, mixc, GRIME } = PAINT;

// ── The surfaces this world paints for itself (named so as not to meet another world's).
registerSurface('l60cobble', (P, r) => {
  // River cobbles set in rows in a bed of grit: rounded, each a little different, dirt and dung in
  // the joints, straw, wet hollows that hold the rain, moss in the cracks.
  P.rect(0, 0, 512, 512, { c: '#3e362c', h: 0.26, r: 0.96, m: 0 });
  const rows = 20, rh = 512 / rows;
  for (let j = 0; j < rows; j++) {
    const y = j * rh, x0 = r() * 30;
    let x = x0;
    while (x < x0 + 505) {
      const w = 20 + r() * 15, cx = x + w / 2, cy = y + rh / 2 + (r() - 0.5) * 3;
      const col = shade(mixc(r() < 0.5 ? '#7a7468' : '#6a5e50', r() < 0.3 ? '#9a8c76' : '#4e4a44', r()), 0.78 + r() * 0.36);
      const rot = (r() - 0.5) * 0.6;
      P.ellipse(cx, cy, w / 2 - 1.2, rh / 2 - 1.4, rot, { c: col, h: 0.55, r: 0.66 + r() * 0.2 });
      for (const [k, hh] of [[0.78, 0.6], [0.55, 0.64], [0.3, 0.67]]) P.ellipse(cx, cy, (w / 2 - 1.2) * k, (rh / 2 - 1.4) * k, rot, { h: hh, ha: 0.8 });
      P.ellipse(cx - w * 0.1, cy - rh * 0.12, w * 0.22, rh * 0.16, 0, { c: '#ffffff', ca: 0.045, r: 0.5, ra: 0.4 });
      if (r() < 0.25) P.ellipse(cx + (r() - 0.5) * w * 0.3, cy + rh * 0.15, w * 0.3, rh * 0.2, 0, { c: '#3a3024', ca: 0.35 });
      x += w;
    }
  }
  for (let i = 0; i < 60; i++) P.blot(r() * 512, r() * 512, 20 + r() * 70, { c: '#2e261c', ca: 0.3, h: 0.3, ha: 0.2, r: 0.92 });
  for (let i = 0; i < 6; i++) P.blot(r() * 512, r() * 512, 30 + r() * 50, { c: '#1e1c18', ca: 0.22, r: 0.15, ra: 0.6 }, 0.6);
  for (let i = 0; i < 120; i++) { const x = r() * 512, y = r() * 512, a = r() * PI; P.line(x, y, x + Math.cos(a) * 9, y + Math.sin(a) * 9, 0.9, { c: '#b8a068', ca: 0.4, h: 0.62 }); }
  for (let i = 0; i < 260; i++) P.ellipse(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 1.5, 0, { c: '#4a5a2a', ca: 0.45 });
  texture(P, r, 0, 0, 512, 512, { specks: 2400, smudges: 20, dark: 0.15 });
}, 1.7);
registerSurface('l60rubble', (P, r) => {
  // Coursed limestone rubble (the Headington and Wheatley stone of Oxford): courses of uneven
  // height, roughly squared stones of cream, buff and grey in a thick lime mortar, lichens, rain runs.
  P.rect(0, 0, 512, 512, { c: '#b4aa94', h: 0.34, r: 0.96, m: 0 });
  const hs = [];
  let tot = 0;
  while (tot < 512) { const h = 22 + r() * 30; hs.push(h); tot += h; }
  const k = 512 / tot;
  let y = 0;
  for (const h0 of hs) {
    const h = h0 * k, x0 = r() * 40;
    let x = x0;
    while (x < x0 + 500) {
      const w = Math.min(x0 + 512 - x, 34 + r() * 80);
      if (w < 12) break;
      const j = () => (r() - 0.5) * 5;
      const col = shade(mixc('#c8b896', r() < 0.3 ? '#9e927c' : '#d6cab0', r()), 0.82 + r() * 0.3);
      P.poly([[x + 2.5 + j(), y + 2.5 + j()], [x + w - 2.5 + j(), y + 2 + j()], [x + w - 2 + j(), y + h - 2.5 + j()], [x + 2 + j(), y + h - 2 + j()]], { c: col, h: 0.56 + r() * 0.1, r: 0.86 });
      P.rect(x + 4, y + 3, w - 8, 2, { c: '#ffffff', ca: 0.08, h: 0.64 });
      if (r() < 0.35) P.blot(x + w * r(), y + h * r(), 6 + r() * 10, { c: '#6a5e48', ca: 0.25, h: 0.5 });
      x += w;
    }
    y += h;
  }
  for (let i = 0; i < 70; i++) P.ellipse(r() * 512, r() * 512, 2 + r() * 6, 2 + r() * 5, r() * 3, { c: r() < 0.6 ? '#9aa488' : '#c89a40', ca: 0.45, h: 0.58 });
  for (let i = 0; i < 10; i++) P.fade(r() * 512, r() * 300, 4 + r() * 10, 120 + r() * 200, { c: '#3a342a', ca: 0.08 + r() * 0.06 });
  for (let i = 0; i < 16; i++) P.blot(r() * 512, r() * 512, 30 + r() * 80, { c: GRIME, ca: 0.12, r: 0.92 });
  texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 20, dark: 0.12 });
}, 2.4);
registerSurface('l60tile', (P, r) => {
  // A roof of small overlapping slates or plain tiles (tinted: Stonesfield stone slate, or red clay):
  // the courses' butts throwing a line of shadow, odd replaced pieces, lichen, moss along the butts.
  P.rect(0, 0, 512, 512, { c: '#4a443e', h: 0.3, r: 0.95, m: 0 });
  const rows = 16, g = 512 / rows;
  for (let j = 0; j < rows; j++) {
    const y = j * g, x0 = (j % 2) * 26 + r() * 6;
    let x = x0;
    while (x < x0 + 505) {
      const w = 44 + r() * 16, col = shade(mixc('#bab2a8', '#968c84', r()), 0.85 + r() * 0.3);
      P.rect(x + 1, y, w - 2, g, { c: col, h: 0.5, r: 0.88 });
      P.fade(x + 1, y + g * 0.3, w - 2, g * 0.7, { h: 0.64, c: '#ffffff', ca: 0.07 }, -1);
      P.rect(x + 1, y + g - 3, w - 2, 3, { c: '#1e1a16', ca: 0.7, h: 0.22 });
      if (r() < 0.12) P.rect(x + 1, y + g * 0.3, w - 2, g * 0.7, { c: r() < 0.5 ? '#6a5e50' : '#c8bcb0', ca: 0.35 });
      x += w;
    }
  }
  for (let i = 0; i < 200; i++) P.ellipse(r() * 512, r() * 512, 1.5 + r() * 4, 1.5 + r() * 3, 0, { c: r() < 0.5 ? '#c8c0a0' : '#c8902c', ca: 0.5, h: 0.55 });
  for (let i = 0; i < 30; i++) { const x = r() * 512, y = Math.floor(r() * rows) * g + g - 4; P.ellipse(x, y, 6 + r() * 14, 3 + r() * 4, 0, { c: '#4a5a22', ca: 0.7, h: 0.6, r: 0.95 }); }
  for (let i = 0; i < 10; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: GRIME, ca: 0.15 });
  texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 16, dark: 0.12 });
}, 1.6);
registerSurface('l60glass', (P, r) => {
  // Leaded lights: diamond quarries of greenish crown glass, each pane a little different, rippled
  // and seeded, held in grey lead cames.
  P.rect(0, 0, 512, 512, { c: '#3c3e3e', h: 0.62, r: 0.45, m: 0.55 });
  const cols = 6, rows = 4, w = 512 / cols, h = 512 / rows;
  const pane = (cx, cy) => {
    P.poly([[cx, cy - h / 2 + 5], [cx + w / 2 - 5, cy], [cx, cy + h / 2 - 5], [cx - w / 2 + 5, cy]], { c: mixc('#202a28', '#3a4640', r()), h: 0.42, r: 0.04 + r() * 0.07, m: 0.3 });
    P.ellipse(cx + (r() - 0.5) * 10, cy + (r() - 0.5) * 20, w * 0.18, h * 0.22, r() * 3, { h: 0.47, ha: 0.6, c: '#ffffff', ca: 0.035 });
    for (let k = 0; k < 3; k++) P.ellipse(cx + (r() - 0.5) * w * 0.4, cy + (r() - 0.5) * h * 0.5, 1, 1, 0, { h: 0.5, c: '#ffffff', ca: 0.15 });
  };
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { pane(i * w, j * h); pane(i * w + w / 2, j * h + h / 2); }
  texture(P, r, 0, 0, 512, 512, { specks: 300, smudges: 6, dark: 0.04 });
}, 0.5);
registerSurface('l60leaf', (P, r) => {
  // Dense small leaves, for clipped box and yew, ivy, and the beds' leafy masses (tinted for flowers).
  P.rect(0, 0, 512, 512, { c: '#1a2412', h: 0.3, r: 0.9, m: 0 });
  for (let i = 0; i < 2600; i++) {
    const s = 4 + r() * 7, v = 0.6 + r() * 0.7;
    P.ellipse(r() * 512, r() * 512, s, s * 0.55, r() * 3.2, { c: `rgb(${Math.round(56 * v)},${Math.round(80 * v)},${Math.round(38 * v)})`, h: 0.4 + r() * 0.35, r: 0.55 + r() * 0.3 });
  }
  texture(P, r, 0, 0, 512, 512, { specks: 600, smudges: 8, dark: 0.1 });
}, 0.8);
// The painted surfaces' own average colours, so a piece can be given the colour it should look.
const OWN_BASE = { l60cobble: 0x6a6258, l60rubble: 0xb8ac90, l60tile: 0xa49c94, l60leaf: 0x3a4a2a, l60glass: 0x30383a };
for (const k of Object.keys(OWN_BASE)) OWN_BASE[k.slice(3)] = OWN_BASE[k];
const tc = (hex, key) => tintFor(hex, SURFACE_BASE[key] ?? OWN_BASE[key] ?? 0xffffff);
const mulc = (c, k) => (Array.isArray(k) ? [c[0] * k[0], c[1] * k[1], c[2] * k[2]] : [c[0] * k, c[1] * k, c[2] * k]);

// ── The signs: one painted atlas of eight, a cell each (4 x 2).
export const SIGNS = Object.freeze({ mortar: 0, mitre: 1, grapes: 2, sun: 3, book: 4, boot: 5, key: 6, loaves: 7 });
const signCell = (i, m = 0.012) => [(i % 4) / 4 + m, 1 - (Math.floor(i / 4) + 1) / 2 + m, 1 / 4 - 2 * m, 1 / 2 - 2 * m];
function signTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d'), r = chance(1666);
  const grounds = ['#2a4a34', '#7a2a22', '#1e1c1a', '#2a3a5e', '#6a2420', '#c8a038', '#2e4466', '#24486a'];
  const GOLD = '#d8b050', GOLD2 = '#a8802c';
  for (let i = 0; i < 8; i++) {
    const x0 = (i % 4) * 256, y0 = Math.floor(i / 4) * 256;
    g.save(); g.translate(x0, y0);
    g.fillStyle = grounds[i]; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = GOLD2; g.lineWidth = 10; g.strokeRect(12, 12, 232, 232);
    g.strokeStyle = GOLD; g.lineWidth = 3; g.strokeRect(22, 22, 212, 212);
    g.lineJoin = 'round';
    const fill = (c, path) => { g.beginPath(); path(); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(20,14,8,0.6)'; g.lineWidth = 2.5; g.stroke(); };
    if (i === 0) { // a mortar and pestle
      fill(GOLD, () => { g.moveTo(70, 120); g.lineTo(186, 120); g.lineTo(168, 196); g.lineTo(88, 196); g.closePath(); });
      fill(GOLD2, () => { g.rect(78, 196, 100, 14); });
      fill('#e8dcc0', () => { g.moveTo(150, 60); g.lineTo(166, 66); g.lineTo(132, 140); g.lineTo(118, 134); g.closePath(); });
      fill('#e8dcc0', () => { g.ellipse(160, 60, 14, 10, -0.4, 0, 6.3); });
    } else if (i === 1) { // a bishop's mitre, the inn's sign
      fill('#efe6d2', () => { g.moveTo(80, 200); g.lineTo(76, 110); g.quadraticCurveTo(100, 60, 128, 40); g.quadraticCurveTo(156, 60, 180, 110); g.lineTo(176, 200); g.closePath(); });
      fill(GOLD, () => { g.rect(118, 52, 20, 148); });
      fill(GOLD, () => { g.rect(78, 176, 100, 20); });
      fill(GOLD, () => { g.rect(100, 92, 56, 16); });
    } else if (i === 2) { // a bunch of grapes and a leaf
      fill('#4a7a34', () => { g.moveTo(128, 40); g.quadraticCurveTo(190, 30, 196, 80); g.quadraticCurveTo(150, 90, 128, 60); g.closePath(); });
      for (let row = 0; row < 6; row++) for (let k = 0; k <= 5 - row; k++) fill(row % 2 ? '#5a2a5e' : '#6e3474', () => { g.arc(128 - (5 - row) * 12 + k * 24, 80 + row * 24, 13, 0, 6.3); });
    } else if (i === 3) { // the sun in splendour
      for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; fill(GOLD, () => { g.moveTo(128 + Math.cos(a - 0.12) * 52, 128 + Math.sin(a - 0.12) * 52); g.lineTo(128 + Math.cos(a) * (k % 2 ? 92 : 104), 128 + Math.sin(a) * (k % 2 ? 92 : 104)); g.lineTo(128 + Math.cos(a + 0.12) * 52, 128 + Math.sin(a + 0.12) * 52); g.closePath(); }); }
      fill('#e8c060', () => { g.arc(128, 128, 54, 0, 6.3); });
      g.fillStyle = '#7a5020'; g.beginPath(); g.arc(108, 118, 6, 0, 6.3); g.arc(148, 118, 6, 0, 6.3); g.fill();
      g.strokeStyle = '#7a5020'; g.lineWidth = 4; g.beginPath(); g.arc(128, 136, 22, 0.3, PI - 0.3); g.stroke();
    } else if (i === 4) { // an open book, the bookseller's
      fill('#f0e8d4', () => { g.moveTo(40, 90); g.quadraticCurveTo(84, 70, 126, 92); g.lineTo(126, 196); g.quadraticCurveTo(84, 176, 40, 194); g.closePath(); });
      fill('#f0e8d4', () => { g.moveTo(216, 90); g.quadraticCurveTo(172, 70, 130, 92); g.lineTo(130, 196); g.quadraticCurveTo(172, 176, 216, 194); g.closePath(); });
      g.strokeStyle = 'rgba(60,40,30,0.55)'; g.lineWidth = 2;
      for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 18, 106 + k * 12); g.lineTo(128 + s * 76, 102 + k * 12); g.stroke(); }
    } else if (i === 5) { // a boot, the cordwainer's
      fill('#2a1a12', () => { g.moveTo(96, 40); g.lineTo(150, 40); g.lineTo(152, 150); g.lineTo(206, 170); g.quadraticCurveTo(214, 200, 196, 206); g.lineTo(84, 206); g.lineTo(90, 150); g.closePath(); });
      fill('#6a4a2a', () => { g.rect(90, 40, 66, 18); });
    } else if (i === 6) { // a key
      g.strokeStyle = GOLD; g.lineWidth = 14; g.beginPath(); g.arc(84, 128, 32, 0, 6.3); g.stroke();
      fill(GOLD, () => { g.rect(112, 120, 110, 16); });
      fill(GOLD, () => { g.rect(186, 136, 14, 30); g.rect(206, 136, 14, 22); });
    } else { // three sugar loaves, the grocer's
      for (const [x, s] of [[80, 1], [128, 1.15], [176, 1]]) fill('#f4f0e4', () => { g.moveTo(x - 26 * s, 200); g.quadraticCurveTo(x - 20 * s, 120, x, 196 - 140 * s); g.quadraticCurveTo(x + 20 * s, 120, x + 26 * s, 200); g.closePath(); });
      fill('#3a5a9a', () => { g.rect(46, 200, 164, 10); });
    }
    // weathering: the paint faded and flaking
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,235' : '20,14,8'},${0.04 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 4 + r() * 30, 3 + r() * 16, r() * 3, 0, 6.3); g.fill(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ── Geometry helpers.
/** A lump (workshop-kit lumpGeo) with smooth normals: leafy cushions and stones, not crystals. */
function blob(r, seed, opts) {
  const g = lumpGeo(r, seed, opts);
  g.deleteAttribute('normal');
  const m = mergeVertices(g);
  g.dispose();
  m.computeVertexNormals();
  return m;
}
/**
 * Repeats of one shape: merged into the chunk's mesh for their material (one draw for all of a
 * material in a chunk, however many kinds of thing), rather than an instanced mesh per kind.
 */
function many(wb, key, geo, list, opt = {}) {
  for (const at of list) {
    const { color, k, ...place } = at;
    wb.add(key, geo.clone(), place, { ...opt, color: color === undefined ? undefined : k ? (Array.isArray(color) ? color.map((v) => v * k) : color) : color });
  }
  geo.dispose();
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A triangle soup builder with colour and UV per vertex, each triangle wound to face a given normal. */
function soup() {
  const P = [], U = [], C = [];
  const tri = (a, b, c, ua, ub, uc, ca, cb, cc, n) => {
    const cr = cross(sub(b, a), sub(c, a));
    if (dot(cr, cr) < 1e-12) return;
    if (n && dot(cr, n) < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; [cb, cc] = [cc, cb]; }
    P.push(...a, ...b, ...c); U.push(...ua, ...ub, ...uc); C.push(...ca, ...cb, ...cc);
  };
  return {
    tri,
    quad(a, b, c, d, ua, ub, uc, ud, ca, cb, cc, cd, n) { tri(a, b, c, ua, ub, uc, ca, cb, cc, n); tri(a, c, d, ua, uc, ud, ca, cc, cd, n); },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.computeVertexNormals();
      return g;
    },
    get count() { return P.length / 3; },
  };
}
const uniq = (list, e = 0.012) => { const s = [...list].sort((a, b) => a - b), out = []; for (const v of s) if (!out.length || v - out[out.length - 1] > e) out.push(v); return out; };

/**
 * A wall's face in a frame's own coordinates: x along it (x0..x1), y up (y0..y1), the face at lz = z
 * facing -z (back: facing +z), rectangular openings [{x0, x1, y0, y1}] cut through with reveals rev
 * deep. colour(x, y) -> linear [r, g, b]. taper {xm, top, k}: clipped to a gable (half-width (top - y) / k).
 */
function wallGeo(x0, x1, y0, y1, z, openings = [], { rev = 0.22, tile = 1, colour, revColour = null, taper = null, back = false, step = 0.5, streaks = true } = {}) {
  const xs = [x0, x1], ys = [y0, y1];
  for (let x = x0 + step; x < x1; x += step) xs.push(x);
  for (let y = y0 + step; y < y1; y += step) ys.push(y);
  for (const k of [0.12, 0.3, 0.55, 0.85]) ys.push(y0 + k);
  for (const o of openings) {
    xs.push(o.x0, o.x1); ys.push(o.y0, o.y1);
    if (streaks) for (let x = o.x0 + 0.11; x < o.x1 - 0.05; x += 0.13) xs.push(x);
    if (streaks) for (const k of [0.25, 0.6, 1.0, 1.5]) ys.push(o.y0 - k);
  }
  const X = uniq(xs.filter((v) => v >= x0 - 1e-6 && v <= x1 + 1e-6)), Y = uniq(ys.filter((v) => v >= y0 - 1e-6 && v <= y1 + 1e-6));
  const s = soup(), n = [0, 0, back ? 1 : -1], dz = back ? -1 : 1;
  const uvOf = (x, y) => [(back ? x : -x) / tile, y / tile];
  const inOpen = (x, y) => openings.some((o) => x > o.x0 + 1e-4 && x < o.x1 - 1e-4 && y > o.y0 + 1e-4 && y < o.y1 - 1e-4);
  const half = (y) => (taper ? Math.max(0, (taper.top - y) / taper.k) : Infinity);
  const cl = (x, h) => (taper ? Math.max(taper.xm - h, Math.min(taper.xm + h, x)) : x);
  for (let j = 0; j < Y.length - 1; j++) {
    const ya = Y[j], yb = Y[j + 1], ha = half(ya), hb = half(yb);
    if (ha <= 1e-4) continue;
    const row = taper ? uniq([...X.filter((x) => x > taper.xm - ha && x < taper.xm + ha), taper.xm - ha, taper.xm + ha]) : X;
    for (let i = 0; i < row.length - 1; i++) {
      const xa = row[i], xb = row[i + 1];
      if (inOpen((xa + xb) / 2, (ya + yb) / 2)) continue;
      const p = [[xa, ya], [xb, ya], [cl(xb, hb), yb], [cl(xa, hb), yb]];
      const v = p.map(([x, y]) => [x, y, z]);
      s.quad(v[0], v[1], v[2], v[3], ...p.map(([x, y]) => uvOf(x, y)), ...p.map(([x, y]) => colour(x, y)), n);
    }
  }
  // the reveals: jambs, head and sill of each opening, rev deep
  for (const o of openings) {
    const zb = z + dz * rev, rc = revColour ?? ((x, y) => mulc(colour(x, y), 0.78));
    const face = (a, b, c, d, nn, ua, ub) => s.quad(a, b, c, d, [0, ua], [rev / tile, ua], [rev / tile, ub], [0, ub], rc(a[0], a[1]), rc(b[0], b[1]), rc(c[0], c[1]), rc(d[0], d[1]), nn);
    face([o.x0, o.y0, z], [o.x0, o.y0, zb], [o.x0, o.y1, zb], [o.x0, o.y1, z], [1, 0, 0], o.y0 / tile, o.y1 / tile);
    face([o.x1, o.y0, z], [o.x1, o.y0, zb], [o.x1, o.y1, zb], [o.x1, o.y1, z], [-1, 0, 0], o.y0 / tile, o.y1 / tile);
    face([o.x0, o.y1, z], [o.x0, o.y1, zb], [o.x1, o.y1, zb], [o.x1, o.y1, z], [0, -1, 0], o.x0 / tile, o.x1 / tile);
    if (o.y0 > y0 + 0.01) face([o.x0, o.y0, z], [o.x0, o.y0, zb], [o.x1, o.y0, zb], [o.x1, o.y0, z], [0, 1, 0], o.x0 / tile, o.x1 / tile);
  }
  return s.geo();
}

/** A plane w x h facing -z (or +z), its UVs in metres / tile. */
function planeGeo(w, h, tile = 1, back = false) {
  const g = new THREE.PlaneGeometry(w, h);
  if (!back) g.rotateY(PI);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  return g;
}

/** A turned frame (props.js localFrame) that remembers where it stands, so frames can be made from it. */
function frame(wb, x, z, ry, y0) {
  const f = localFrame(wb, x, z, ry, y0);
  f.x = x; f.z = z; f.ry = ry; f.wb = wb;
  /** A frame at (lx, lz) in this one, turned a further dry, its floor dy higher. */
  f.at = (lx, lz, dy = 0, dry = 0) => { const [wx, wz] = f.toWorld(lx, lz); return frame(wb, wx, wz, ry + dry, y0 + dy); };
  return f;
}

/**
 * The weathering of a wall in its own coordinates: damp and green at the foot (over the ground's
 * line foot(x)), rain streaks under each window's sill, grime toward the ends and up under the
 * eaves, and a slow mottle. Returns colour(x, y) for wallGeo from the base colour (linear).
 */
function weathering(base, { x0, x1, y1, openings = [], foot = () => 0, green = 0.6, seed = 0, k = 1 }) {
  return (x, y) => {
    const above = y - foot(x);
    let f = 1;
    if (above < 0.9) f *= 0.6 + 0.4 * Math.max(0, above / 0.9) ** 0.7;
    for (const o of openings) {
      if (o.y0 > y && o.y0 - y < 1.7 && x > o.x0 - 0.06 && x < o.x1 + 0.06) {
        const st = 0.5 + 0.5 * Math.sin(x * 41.3 + o.x0 * 13.1) * Math.sin(x * 17.9 + 2);
        f *= 1 - 0.2 * k * st * (1 - (o.y0 - y) / 1.7);
      }
    }
    const edge = Math.min(x - x0, x1 - x);
    if (edge < 0.5) f *= 0.88 + 0.12 * edge / 0.5;
    if (y1 - y < 0.7) f *= 0.9 + 0.1 * (y1 - y) / 0.7;
    f *= 1 + 0.08 * k * Math.sin(x * 0.83 + y * 0.37 + seed) * Math.sin(y * 1.21 - x * 0.29 + seed * 2);
    const gk = above < 1.4 ? green * (1 - Math.max(0, above) / 1.4) : 0;
    return [base[0] * f * (1 - 0.16 * gk), base[1] * f * (1 - 0.03 * gk), base[2] * f * (1 - 0.24 * gk)];
  };
}

/**
 * A gabled roof in a frame: its ridge along the frame's z (zA..zB) at x = xm, the eaves either side
 * half from it at height yE, pitched; a slab of slates or tiles with a dark underside, sagging a
 * little with age, mossy toward the eaves and on the shaded slope; bargeboards on the gables,
 * fascia boards along the eaves, ridge tiles. Built in the frame's coordinates.
 */
function gableRoof(f, { xm = 0, half, zA, zB, yE, pitch = 0.9, over = 0.32, verge = 0.3, col = 0x8a8072, sag = 0.06, moss = 0.6, seed = 1, barge = 'both', lod = 'far', ridgeCol = null, low = false }) {
  const k = Math.tan(pitch), s = soup(), u = soup();
  const z0 = zA - verge, z1 = zB + verge, L = z1 - z0, run = half + over, slope = run / Math.cos(pitch);
  const nu = Math.max(2, Math.ceil(L / (low ? 2.4 : 1.4))), nv = Math.max(2, Math.ceil(slope / (low ? 2.2 : 1.2)));
  const base = tc(col, 'l60tile'), r = chance(seed);
  const wob = [];
  for (let i = 0; i <= nu; i++) wob.push((r() - 0.5) * 0.04);
  for (const side of [-1, 1]) {
    const shade = side < 0 ? 1 : 0.94;
    const P = (i, j) => {
      const t = i / nu, v = j / nv, lx = xm + side * run * (1 - v), lz = z0 + L * t;
      const y = yE - over * k + run * k * v - sag * Math.sin(PI * t) * (0.35 + 0.65 * v) + (j > 0 && j < nv ? wob[i] * (1 - v) : 0);
      return [lx, y, lz];
    };
    const C = (i, j) => {
      const t = i / nu, v = j / nv;
      const mossy = moss * ((1 - v) ** 2 * 0.7 + 0.35 * Math.max(0, Math.sin(t * 9.1 + seed + side * 2) * Math.sin(v * 7.3 + seed)));
      const lich = 1 + 0.12 * Math.sin(t * 23.1 + v * 11.7 + seed);
      return mulc(base, [shade * lich * (1 - 0.32 * mossy), shade * lich * (1 - 0.12 * mossy), shade * lich * (1 - 0.5 * mossy)]);
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      const uvs = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([ii, jj]) => [((ii / nu) * L) / 1.6, ((jj / nv) * slope) / 1.6]);
      s.quad(a, b, c, d, ...uvs, C(i, j), C(i + 1, j), C(i + 1, j + 1), C(i, j + 1), [side * Math.sin(pitch), Math.cos(pitch), 0]);
      // the underside, a hand's breadth lower: the boards and rafters, dark
      const dn = (p) => [p[0], p[1] - 0.12, p[2]], dk = mulc(base, 0.3);
      u.quad(dn(a), dn(b), dn(c), dn(d), ...uvs, dk, dk, dk, dk, [-side * Math.sin(pitch), -Math.cos(pitch), 0]);
    }
  }
  f.add('tile', s.geo(), 0, 0, 0, { lod });
  f.add('tile', u.geo(), 0, 0, 0, { lod });
  // ridge tiles: a row of half-rounds along the top
  const yR = yE + half * k;
  const rg = new THREE.CylinderGeometry(0.11, 0.11, L, 7, 1, true, PI - 0.9, 1.8).rotateX(PI / 2);
  f.add('tile', rg, xm, yR - 0.02 - sag * 0.5, z0 + L / 2, { color: tc(ridgeCol ?? mixc2(col, 0x6a5a4a, 0.3), 'l60tile'), lod });
  // the fascia along each eave, and the bargeboards up the gables
  const ey = yE - over * k;
  for (const side of [-1, 1]) f.box('timber', 0.05, 0.2, L, xm + side * (run + 0.02), ey - 0.22, z0 + L / 2, { color: 0x5a4a3c, lod });
  const ends = barge === 'both' ? [z0, z1] : barge === 'front' ? [z0] : barge === 'back' ? [z1] : [];
  for (const ze of ends) for (const side of [-1, 1]) {
    const a = [xm + side * (run + 0.02), ey - 0.1, ze], b = [xm, yR - 0.06, ze];
    f.wb.beam('timber', toW(f, a), toW(f, b), 0.06, 0.3, { color: 0x5e4c3a, lod });
  }
  if (barge !== 'none' && ends.length) for (const ze of ends) f.add('timber', cylGeo(0.06, 0.05, 1.1, 6), xm, yR + 0.35, ze, { color: 0x5e4c3a, lod: 'mid' }); // the finial
  return { yR };
}
/** A point in a frame's coordinates as a world point. */
function toW(f, [lx, ly, lz]) { const [x, z] = f.toWorld(lx, lz); return [x, f.y0 + ly, z]; }

/**
 * A leaded casement in an opening o (frame coords; the wall's face at lz = z facing -z, its reveal
 * rev deep): the frame, mullions and transom (oak, or stone with a hood mould), the glass set back
 * in the reveal, iron saddle bars, the sill; one light swung open on some, the room dark behind.
 */
function casement(f, o, z, r, { stone = false, open = false, hood = false, rev = 0.22, frameCol = 0x5e4e3e, stoneCol = 0xcfc4ac, lights = 0, far = false, low = false }) {
  const w = o.x1 - o.x0, h = o.y1 - o.y0, cx = (o.x0 + o.x1) / 2;
  const n = lights || Math.max(1, Math.round(w / 0.42));
  const fk = stone ? 'stone' : 'timber', fc = stone ? stoneCol : frameCol;
  const fw = stone ? 0.09 : 0.06, mw = stone ? 0.1 : 0.065, zg = z + rev * 0.6, zf = z + rev * 0.45;
  const lw = (w - 2 * fw - (n - 1) * mw) / n, tr = h > 1.2 ? o.y0 + h * 0.64 : null;
  // the glass: each light, below and above the transom
  const rows = tr ? [[o.y0 + fw, tr - mw / 2], [tr + mw / 2, o.y1 - fw]] : [[o.y0 + fw, o.y1 - fw]];
  const openAt = open && n > 1 ? (r() < 0.5 ? 0 : n - 1) : -1;
  for (let i = 0; i < n; i++) {
    const lx0 = o.x0 + fw + i * (lw + mw);
    for (const [ya, yb] of rows) {
      if (i === openAt && ya === rows[0][0]) {
        // the open light: its leaf swung out on the hinge, the dark room behind
        const hinge = i === 0 ? lx0 : lx0 + lw, sgn = i === 0 ? 1 : -1, a = 0.95;
        const lc = hinge + sgn * Math.cos(a) * lw / 2, lzc = zg - Math.sin(a) * lw / 2;
        f.add('glass', planeGeo(lw, yb - ya, 0.5), lc, (ya + yb) / 2, lzc, { ry: sgn * a, lod: 'mid' });
        for (const yy of [ya, yb - 0.025]) f.box('iron', lw, 0.025, 0.02, lc, yy, lzc, { ry: sgn * a, color: 0x2a2a28, lod: 'mid' });
        f.add('glow', planeGeo(lw, yb - ya), lx0 + lw / 2, (ya + yb) / 2, z + rev + 0.02, { color: 0x0e0b08, lod: 'far' });
        continue;
      }
      f.add('glass', planeGeo(lw, yb - ya, 0.5), lx0 + lw / 2, (ya + yb) / 2, zg, { lod: 'far' });
      if (!low && !far) for (const t of (yb - ya > 0.7 ? [0.36, 0.7] : [0.5])) f.box('iron', lw, 0.012, 0.012, lx0 + lw / 2, ya + (yb - ya) * t, zg - 0.012, { color: 0x1e1e1c, lod: 'near' });
    }
  }
  if (far) return;
  // the frame round the opening, the mullions, the transom
  const fd = 0.12;
  f.box(fk, w, fw, fd, cx, o.y0, zf, { color: fc, lod: 'mid' });
  f.box(fk, w, fw, fd, cx, o.y1 - fw, zf, { color: fc, lod: 'mid' });
  for (const x of [o.x0 + fw / 2, o.x1 - fw / 2]) f.box(fk, fw, h, fd, x, o.y0, zf, { color: fc, lod: 'mid' });
  for (let i = 1; i < n; i++) f.box(fk, mw, h, fd + (stone ? 0.06 : 0), o.x0 + fw + i * (lw + mw) - mw / 2, o.y0, zf - (stone ? 0.03 : 0), { color: fc, lod: 'mid' });
  if (tr) f.box(fk, w, mw, fd + (stone ? 0.06 : 0), cx, tr - mw / 2, zf - (stone ? 0.03 : 0), { color: fc, lod: 'mid' });
  // the sill, throwing off the rain; a hood mould over stone and brick windows
  f.box(stone ? 'stone' : 'timber', w + 0.14, 0.07, 0.16 + rev * 0.4, cx, o.y0 - 0.07, z - 0.05 + rev * 0.2, { color: stone ? stoneCol : 0x544436, lod: 'mid' });
  if (hood) {
    f.box('stone', w + 0.34, 0.11, 0.13, cx, o.y1 + 0.07, z - 0.065, { color: stoneCol, lod: 'mid' });
    for (const s of [-1, 1]) f.box('stone', 0.11, 0.22, 0.13, cx + s * (w / 2 + 0.115), o.y1 - 0.15, z - 0.065, { color: stoneCol, lod: 'mid' });
  }
}

/**
 * A doorway in an opening o (the wall's face at lz = z, facing -z): an oak frame with a chamfered
 * head (or a stone surround), the plank door on its strap hinges, open by `open` (0..1, inward), the
 * dark beyond; a flat hood on carved brackets over the better doors; a worn step.
 */
function doorway(f, o, z, r, { rev = 0.22, open = 0, leafCol = 0x5a4634, frameCol = 0x524232, stone = false, hood = false, step = true, dark = true, double = false, lod = 'mid' }) {
  const w = o.x1 - o.x0, h = o.y1 - o.y0, cx = (o.x0 + o.x1) / 2;
  const fk = stone ? 'stone' : 'timber', fc = stone ? 0xcfc4ac : frameCol, fw = stone ? 0.16 : 0.12;
  for (const x of [o.x0 + fw / 2, o.x1 - fw / 2]) f.box(fk, fw, h, 0.16, x, o.y0, z + 0.04, { color: fc, lod });
  f.box(fk, w, 0.18, 0.18, cx, o.y1 - 0.18, z + 0.04, { color: fc, lod });
  const leaves = double ? [[o.x0 + fw, (w - 2 * fw) / 2, 1], [o.x1 - fw, (w - 2 * fw) / 2, -1]] : [[o.x0 + fw, w - 2 * fw, 1]];
  for (const [hx, lw, sgn] of leaves) {
    const a = open * 1.45, lh = h - 0.2, zz = z + rev * 0.7;
    const c = [hx + sgn * Math.cos(a) * lw / 2, zz + Math.sin(a) * lw / 2];
    f.box('timber', lw - 0.01, lh, 0.06, c[0], o.y0 + 0.01, c[1], { ry: -sgn * a, color: leafCol, lod });
    if (open < 0.05) {
      // strap hinges, the ring
      for (const yy of [o.y0 + 0.3, o.y0 + lh - 0.4]) f.box('iron', lw * 0.7, 0.05, 0.012, hx + sgn * lw * 0.35, yy, zz - 0.036, { color: 0x1c1c1a, lod: 'near' });
      f.add('iron', new THREE.TorusGeometry(0.05, 0.008, 4, 10), hx + sgn * lw * 0.82, o.y0 + 1.05, zz - 0.04, { color: 0x1c1c1a, lod: 'near' });
    }
  }
  if (open > 0.05 && dark) f.add('glow', planeGeo(w, h), cx, o.y0 + h / 2, z + rev + 1.2, { color: 0x0c0907, lod: 'far' });
  if (hood) {
    f.box('timber', w + 0.6, 0.09, 0.55, cx, o.y1 + 0.22, z - 0.26, { color: 0x564636, lod });
    f.box('tile', w + 0.66, 0.05, 0.6, cx, o.y1 + 0.31, z - 0.28, { color: tc(0x8a7c6c, 'l60tile'), lod });
    for (const s of [-1, 1]) {
      const bx = cx + s * (w / 2 + 0.12);
      f.wb.beam('timber', toW(f, [bx, o.y1 - 0.45, z - 0.02]), toW(f, [bx, o.y1 + 0.2, z - 0.48]), 0.08, 0.12, { color: 0x564636, lod });
    }
  }
  if (step) f.box('stone', w + 0.24, 0.16, 0.36, cx, o.y0 - 0.12, z - 0.16, { color: 0xb8ae98, lod });
}

/** A chimney stack in world coordinates: brick or stone, oversailing courses, one or more shafts (set diagonally on some), soot. */
function chimney(wb, x, z, y0, y1, ry, r, { w = 0.95, d = 0.65, key = 'brick', col = 0x8a4c36, shafts = 1, diag = false, lod = 'far' }) {
  const f = frame(wb, x, z, ry, y0), H = y1 - y0;
  const soot = (yy) => (top) => (xx, y) => (y > top - 0.9 ? 0.55 + 0.45 * Math.max(0, (top - y) / 0.9) : 1);
  const C = tc(col, key);
  f.box(key, w, H, d, 0, 0, 0, { color: C, segs: [1, Math.max(2, Math.round(H / 0.6)), 1], paint: soot()(y0 + H), lod });
  f.box(key, w + 0.12, 0.12, d + 0.12, 0, H - 0.42, 0, { color: mulc(C, 0.8), lod });
  f.box(key, w + 0.18, 0.1, d + 0.18, 0, H - 0.2, 0, { color: mulc(C, 0.7), lod });
  if (shafts > 1) {
    const sw = Math.min(0.36, (w - 0.04) / shafts);
    for (let i = 0; i < shafts; i++) {
      const lx = -w / 2 + sw / 2 + 0.02 + i * ((w - sw - 0.04) / Math.max(1, shafts - 1));
      f.box('brick', sw, 0.95, sw, lx, H - 0.1, 0, { ry: diag ? PI / 4 : 0, color: mulc(tc(col, 'brick'), 0.95), lod });
      f.box('brick', sw + 0.1, 0.1, sw + 0.1, lx, H + 0.75, 0, { ry: diag ? PI / 4 : 0, color: mulc(tc(col, 'brick'), 0.55), lod });
    }
  } else f.box(key, w - 0.1, 0.3, d - 0.1, 0, H - 0.1, 0, { color: mulc(C, 0.5), lod });
  void r;
}

const PLASTER = [0xe2d6b8, 0xd8bc84, 0xe8e2d2, 0xdcb4a0, 0xc8c4b4, 0xd8c8a0, 0xe0cfa8];
const TIMBER = [0x8a7a66, 0x7e6e5c, 0x948470, 0x76665a];
const TRADES = ['mortar', 'grapes', 'book', 'boot', 'key', 'loaves', 'sun'];

/**
 * One house on the street, its own: two to four storeys, jettied or flush; timber-framed and
 * limewashed (the frame showing, close-studded), or plastered all over in a colour, or of rubble
 * with quoins, or of brick with stone dressings; a shop below with its shutters down as a counter
 * and its pentice board up, or a door and windows; leaded casements, an oriel on some; a gable to
 * the street with its garret window, or eaves with gabled dormers; a stack on the party wall; a sign.
 */
function streetHouse(ctx, lot) {
  const { wb, gy, low, signs, wares } = ctx;
  const F = lotFrame(lot), r = chance(lot.seed + 7);
  const W = F.len + 0.05, D = lot.depth, hw = W / 2, simple = lot.far;
  const base = Math.min(gy(F.a[0], F.a[1]), gy(F.b[0], F.b[1]), gy(F.ox, F.oz)) - 0.03;
  const f = frame(wb, F.ox, F.oz, F.ry, base);
  const foot = (lx) => { const [x, z] = f.toWorld(lx, 0); return gy(x, z) - base; };
  // storeys and jetties
  const n = lot.storeys, Y = [0], Z = [];
  let zf = 0;
  for (let k = 0; k < n; k++) {
    if (k > 0 && lot.jetty) zf -= 0.3 + r() * 0.18;
    Z.push(zf);
    Y.push(Y[k] + (k === 0 ? (lot.shop ? 3.05 : 2.75) + r() * 0.25 : 2.5 + r() * 0.35));
  }
  const top = Y[n], zt = Z[n - 1];
  // walls: what each storey is made of, its colour
  const kind = lot.wall, stoneGround = (kind === 'timber' || kind === 'render') && r() < 0.4;
  const plaster = PLASTER[Math.floor(r() * PLASTER.length)], oak = TIMBER[Math.floor(r() * TIMBER.length)];
  const rubbleCol = mixc2(0xcabda0, 0xb4a88e, r()), brickCol = mixc2(0x8a5a44, 0x74463a, r());
  const mat = (k) => (kind === 'brick' ? ['brick', brickCol] : kind === 'stone' || (k === 0 && stoneGround) ? ['rubble', rubbleCol] : ['plaster', plaster]);
  const stoneDress = kind === 'stone' || kind === 'brick';
  // the openings of each storey
  const opens = [];
  for (let k = 0; k < n; k++) {
    const y0 = Y[k], list = [];
    if (k === 0) {
      if (lot.shop && W > 4.5) {
        const sw = Math.min(3.4, W * 0.5), sx = r() < 0.5 ? -hw + 0.5 + sw / 2 : hw - 0.5 - sw / 2;
        list.push({ x0: sx - sw / 2, x1: sx + sw / 2, y0: 0.82, y1: 2.45, shop: true });
        const dx = sx < 0 ? Math.min(hw - 0.9, sx + sw / 2 + 1.0) : Math.max(-hw + 0.9, sx - sw / 2 - 1.0);
        list.push({ x0: dx - 0.48, x1: dx + 0.48, y0: 0, y1: 2.15, door: true });
      } else {
        const dx = (r() < 0.5 ? -1 : 1) * Math.min(hw - 1.0, W * 0.25);
        list.push({ x0: dx - 0.5, x1: dx + 0.5, y0: 0, y1: 2.15, door: true });
        const wx = dx < 0 ? Math.min(hw - 1.1, dx + 2.0) : Math.max(-hw + 1.1, dx - 2.0), ww = Math.min(1.7, W * 0.22);
        if (Math.abs(wx - dx) > ww / 2 + 0.7) list.push({ x0: wx - ww / 2, x1: wx + ww / 2, y0: 0.95, y1: 2.15 });
      }
    } else {
      const m = W > 8 ? 3 : W > 5.4 ? 2 : 1, ww = Math.min(1.65, (W - 1.2) / m - 0.5), wh = Math.min(1.35, Y[k + 1] - y0 - 1.15);
      for (let i = 0; i < m; i++) {
        const x = -hw + (W / m) * (i + 0.5) + (r() - 0.5) * 0.2;
        const oriel = k === 1 && m >= 2 && i === Math.floor(m / 2) && W > 6.5 && !simple && r() < 0.45;
        list.push({ x0: x - ww / 2, x1: x + ww / 2, y0: y0 + 0.8, y1: y0 + 0.8 + wh, oriel });
      }
    }
    opens.push(list);
  }
  // each storey's front: the wall with its openings, its frame or dressings
  const rev = 0.24;
  for (let k = 0; k < n; k++) {
    const [key, col] = mat(k), y0 = k === 0 ? -0.5 : Y[k], y1 = Y[k + 1], z = Z[k];
    const list = opens[k].map((o) => (o.oriel ? { ...o, x0: o.x0 - 0.2, x1: o.x1 + 0.2, y0: o.y0 - 0.15, y1: o.y1 + 0.1 } : o));
    const colour = weathering(tc(col, key), { x0: -hw, x1: hw, y1, openings: list, foot: k === 0 ? foot : () => -9, seed: lot.seed % 17, green: key === 'plaster' ? 0.4 : 0.7 });
    f.add(key, wallGeo(-hw, hw, y0, y1, z, list, { rev: list.some((o) => o.shop) ? rev : rev, tile: key === 'plaster' ? 3 : key === 'brick' ? 1.8 : 2.4, colour, step: simple || low ? 1.0 : 0.5, streaks: !simple }), 0, 0, 0, { lod: 'far' });
    // the shop's deep opening: its ceiling and sides, the dark shop behind, shelves of wares
    for (const o of list) {
      if (o.shop) { shopFront(ctx, f, o, z, r, rev, lot); continue; }
      if (o.door) { doorway(f, o, z, r, { rev, open: r() < 0.35 ? 0.25 + r() * 0.5 : 0, stone: stoneDress, hood: !stoneDress && r() < 0.5, lod: 'mid' }); continue; }
      if (o.oriel) { oriel(f, o, z, r, { oak, simple, low }); continue; }
      casement(f, o, z, r, { stone: kind === 'stone', hood: stoneDress, open: r() < 0.22, rev, far: simple, low });
    }
    // the frame of a timber house showing: sill and head beams, posts, close studs, a mid rail, braces
    if (kind === 'timber' && key === 'plaster' && !simple) timberFrame(f, -hw, hw, k === 0 ? 0 : y0, y1, z, list, r, oak, low);
    if (kind === 'stone' || (k === 0 && key === 'rubble')) for (const s of [-1, 1]) quoins(f, s * (hw - 0.22), k === 0 ? -0.2 : y0, y1, z, r, s);
    if (kind === 'brick' && k > 0) f.box('brick', W, 0.16, 0.06, 0, y0 - 0.08, z - 0.03, { color: mulc(tc(brickCol, 'brick'), 0.9), lod: 'mid' });
    // the jetty: the bressumer along its front, the joists' ends, the soffit, brackets at the ends
    if (k > 0 && Z[k] < Z[k - 1] - 0.01) {
      const dz = Z[k - 1] - Z[k];
      f.box('timber', W, 0.05, dz, 0, Y[k] - 0.05, (Z[k] + Z[k - 1]) / 2, { color: 0x3a3028, lod: 'far' });
      f.box('timber', W, 0.26, 0.14, 0, Y[k] - 0.05, Z[k] + 0.05, { color: oak, lod: 'far' });
      if (!simple && !low) for (let x = -hw + 0.25; x < hw - 0.1; x += 0.42) f.box('timber', 0.12, 0.12, dz + 0.02, x, Y[k] - 0.18, (Z[k] + Z[k - 1]) / 2 + 0.02, { color: mixc2(oak, 0x3a3028, 0.4), lod: 'near' });
      if (!simple) for (const s of [-1, 1]) f.wb.beam('timber', toW(f, [s * (hw - 0.15), Y[k] - 0.95, Z[k - 1] - 0.03]), toW(f, [s * (hw - 0.15), Y[k] - 0.08, Z[k] + 0.06]), 0.13, 0.15, { color: oak, lod: 'mid' });
    }
    // the party walls and the back, plain (they are mostly hidden, and seen above lower neighbours)
    const sideCol = kind === 'brick' ? tc(brickCol, 'brick') : tc(rubbleCol, 'rubble');
    for (const s of [-1, 1]) f.box(kind === 'brick' ? 'brick' : 'rubble', 0.3, y1 - y0, D - z - 0.3, s * (hw - 0.16), y0, (z + D - 0.3) / 2 + 0.15, { color: sideCol, lod: 'far' });
  }
  // the back wall, with a window or two
  f.box(mat(1)[0], W - 0.6, top + 0.5, 0.3, 0, -0.5, D - 0.15, { color: tc(mat(1)[1], mat(1)[0]), lod: 'far' });
  if (!simple) for (let k = 1; k < n; k++) for (const x of [-hw * 0.45, hw * 0.4]) if (r() < 0.7) f.add('glass', planeGeo(0.9, 1.1, 0.5, true), x, Y[k] + 1.4, D + 0.005, { lod: 'far' });
  // the roof
  const pitch = 0.86 + r() * 0.14, tileCol = r() < 0.7 ? mixc2(0x9a9282, 0x7e776a, r()) : mixc2(0xa86a4e, 0x8a5440, r());
  let ridgeY;
  if (lot.roof === 'gable') {
    // the gable to the street, jettied a little again, its window; the roof back to the rear
    const zg = zt - (lot.jetty ? 0.2 : 0), k = Math.tan(pitch), apex = top + hw * k;
    const [key, col] = mat(n - 1), go = apex - top > 2.8 ? [{ x0: -0.48, x1: 0.48, y0: top + 0.6, y1: top + 1.5 }] : [];
    f.add(key, wallGeo(-hw + 0.02, hw - 0.02, top - 0.02, apex, zg, go, { rev: 0.2, tile: key === 'plaster' ? 3 : 2.4, colour: weathering(tc(col, key), { x0: -hw, x1: hw, y1: apex, openings: go, seed: lot.seed % 13, green: 0.2 }), taper: { xm: 0, top: apex, k }, step: simple ? 1.2 : 0.6 }), 0, 0, 0, { lod: 'far' });
    if (go.length) casement(f, go[0], zg, r, { stone: kind === 'stone', hood: stoneDress, rev: 0.2, far: simple, low });
    if (lot.jetty) f.box('timber', W, 0.22, 0.14, 0, top - 0.04, zg + 0.06, { color: oak, lod: 'far' });
    if (kind === 'timber' && !simple) {
      f.box('timber', 0.16, apex - top - 0.3, 0.07, 0, top, zg - 0.035, { color: oak, lod: 'mid' });
      for (const s of [-1, 1]) f.box('timber', 0.13, (apex - top) * 0.45, 0.07, s * hw * 0.5, top, zg - 0.035, { color: oak, lod: 'mid' });
    }
    ({ yR: ridgeY } = gableRoof(f, { xm: 0, half: hw, zA: zg, zB: D, yE: top, pitch, over: 0.08, verge: 0.32, col: tileCol, seed: lot.seed, barge: 'front', low }));
  } else {
    // eaves to the street, gabled dormers in the roof
    const g = f.at(0, 0, 0, PI / 2), half = (D - zt) / 2;
    ({ yR: ridgeY } = gableRoof(g, { xm: -(zt + D) / 2, half, zA: -hw, zB: hw, yE: top, pitch: pitch * 0.92, over: 0.38, verge: 0.0, col: tileCol, seed: lot.seed, barge: 'none', low }));
    // the party gables, seen above lower neighbours
    const kk = Math.tan(pitch * 0.92);
    for (const s of [-1, 1]) {
      const sf = f.at(s * (hw - 0.02), (zt + D) / 2, 0, -s * PI / 2);
      const [key, col] = kind === 'brick' ? ['brick', brickCol] : ['rubble', rubbleCol];
      sf.add(key, wallGeo(-half, half, top - 0.05, top + half * kk, 0, [], { tile: 2.4, colour: () => tc(col, key), taper: { xm: 0, top: top + half * kk, k: kk }, step: 1.5, streaks: false }), 0, 0, 0, { lod: 'far' });
    }
    if (!simple) {
      const m = Math.max(1, Math.round(W / 3.6));
      for (let i = 0; i < m; i++) dormer(f, -hw + (W / m) * (i + 0.5), zt + 0.25, top, pitch * 0.92, r, { col: mat(n - 1), tileCol, kind, low });
    }
    // a cornice board along the eaves
    f.box('timber', W, 0.18, 0.2, 0, top - 0.12, zt - 0.08, { color: oak, lod: 'far' });
  }
  // the stack on a party wall, rising through the roof
  {
    const s = r() < 0.5 ? -1 : 1, lz = lot.roof === 'gable' ? D * (0.3 + r() * 0.3) : (zt + D) / 2 + (r() - 0.5) * 1.5;
    const [wx, wz] = f.toWorld(s * (hw - 0.5), lz);
    const brickStack = kind === 'brick' || r() < 0.55;
    chimney(wb, wx, wz, base + top - 1.0, base + ridgeY + 1.0 + r() * 0.6, F.ry, r, { key: brickStack ? 'brick' : 'rubble', col: brickStack ? mixc2(0x8a4c36, 0x6e3e2e, r()) : rubbleCol, shafts: brickStack && r() < 0.5 ? 2 + Math.floor(r() * 2) : 1, diag: r() < 0.5, w: 1.0, d: 0.7 });
  }
  // a sign hanging over the footway
  if (!simple && n > 1 && (lot.shop ? r() < 0.75 : r() < 0.2)) {
    const trade = lot.shop ? TRADES[Math.floor(r() * TRADES.length)] : 'sun';
    hangSign(f, (r() < 0.5 ? -1 : 1) * (hw - 0.9), Y[1] + 0.35, Z[1], signs, SIGNS[trade], r);
  }
  // things at the door: a bench, a barrel, a broom, a pail (kept to the wall's foot)
  if (!simple) {
    const o = opens[0].find((q) => q.door);
    if (o && r() < 0.6) {
      const side = o.x0 > 0 ? -1 : 1, x = (side > 0 ? o.x1 : o.x0) + side * 0.55;
      if (Math.abs(x) < hw - 0.4) wares.push({ kind: r() < 0.5 ? 'barrel' : 'pail', f, x, z: -0.35, y: foot(x) });
    }
  }
}

/** The exposed frame of a timber-framed storey: sill and head beams, corner posts, close studding (broken by the windows), a mid rail, braces in the end panels. */
function timberFrame(f, x0, x1, y0, y1, z, openings, r, oak, low) {
  const zz = z - 0.035, col = () => mixc2(oak, 0x5a4c3e, r() * 0.45);
  f.box('timber', x1 - x0, 0.2, 0.08, (x0 + x1) / 2, y0, zz, { color: col(), lod: 'far' });
  f.box('timber', x1 - x0, 0.18, 0.08, (x0 + x1) / 2, y1 - 0.18, zz, { color: col(), lod: 'far' });
  for (const x of [x0 + 0.12, x1 - 0.12]) f.box('timber', 0.24, y1 - y0, 0.09, x, y0, zz, { color: col(), lod: 'far' });
  const rail = y0 + Math.min(0.85, (y1 - y0) * 0.33);
  const gap = (x, ya, yb) => openings.filter((o) => x > o.x0 - 0.09 && x < o.x1 + 0.09 && o.y1 > ya && o.y0 < yb);
  // the mid rail, broken by the openings
  {
    let xs = x0 + 0.24;
    const cuts = openings.filter((o) => o.y0 < rail + 0.1 && o.y1 > rail - 0.05).map((o) => [o.x0 - 0.06, o.x1 + 0.06]).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of cuts) { if (a > xs + 0.1) f.box('timber', a - xs, 0.14, 0.075, (a + xs) / 2, rail, zz, { color: col(), lod: 'mid' }); xs = Math.max(xs, b); }
    if (x1 - 0.24 > xs + 0.1) f.box('timber', x1 - 0.24 - xs, 0.14, 0.075, (x1 - 0.24 + xs) / 2, rail, zz, { color: col(), lod: 'mid' });
  }
  if (low) return;
  // close studs, every half metre or so, in pieces round the windows
  for (let x = x0 + 0.62; x < x1 - 0.4; x += 0.48 + r() * 0.06) {
    const segs = [[y0 + 0.2, y1 - 0.18]];
    for (const o of gap(x, y0, y1)) {
      const out = [];
      for (const [a, b] of segs) { if (o.y0 - 0.06 > a) out.push([a, o.y0 - 0.06]); if (o.y1 + 0.06 < b) out.push([o.y1 + 0.06, b]); }
      segs.splice(0, segs.length, ...out);
    }
    for (const [a, b] of segs) if (b - a > 0.12) f.box('timber', 0.13, b - a, 0.07, x, a, zz, { color: col(), lod: 'mid' });
  }
  // a pair of curved braces in the end panels (straight here), where no window is
  for (const s of [-1, 1]) {
    const xa = s < 0 ? x0 + 0.24 : x1 - 0.24, xb = xa - s * 0.95;
    if (gap((xa + xb) / 2, y0, y1).length) continue;
    f.wb.beam('timber', toW(f, [xa, rail + 0.1, zz]), toW(f, [xb, y1 - 0.2, zz]), 0.07, 0.15, { color: col(), lod: 'mid' });
  }
}

/** Dressed quoins up a corner of a rubble or brick wall: long and short blocks in turn. */
function quoins(f, x, y0, y1, z, r, s) {
  let y = y0, i = 0;
  while (y < y1 - 0.1) {
    const h = Math.min(0.3, y1 - y), w = i % 2 ? 0.32 : 0.52;
    f.box('stone', w, h - 0.015, 0.06, x - s * (w / 2 - 0.22), y, z - 0.025, { color: mixc2(0xd4c9b0, 0xbcb098, r()), lod: 'mid' });
    y += h; i++;
  }
}

/** An oriel on the first floor: a bay of leaded lights on a moulded bracket, with a little roof. */
function oriel(f, o, z, r, { oak, simple, low }) {
  const w = o.x1 - o.x0 + 0.4, cx = (o.x0 + o.x1) / 2, p = 0.55, y0 = o.y0 - 0.15, y1 = o.y1 + 0.1, h = y1 - y0;
  const zf = z - p;
  // the bay's floor and its bracket, the cill and head, its posts
  f.box('timber', w, 0.16, p, cx, y0 - 0.16, z - p / 2, { color: oak, lod: 'far' });
  f.wb.beam('timber', toW(f, [cx, y0 - 0.85, z - 0.02]), toW(f, [cx, y0 - 0.1, zf + 0.1]), 0.2, 0.22, { color: oak, lod: 'far' });
  f.box('timber', w, 0.12, p + 0.06, cx, y1, z - p / 2, { color: oak, lod: 'far' });
  f.box('tile', w + 0.2, 0.06, p + 0.25, cx, y1 + 0.12, z - p / 2 - 0.08, { color: tc(0x7a7468, 'l60tile'), lod: 'far', rx: -0.25 });
  const n = Math.max(3, Math.round(w / 0.4)), lw = (w - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const lx = cx - w / 2 + 0.05 + lw * (i + 0.5);
    f.add('glass', planeGeo(lw - 0.05, h - 0.06, 0.5), lx, y0 + h / 2, zf + 0.02, { lod: 'far' });
    if (!simple) f.box('timber', 0.06, h, 0.08, lx - lw / 2, y0, zf, { color: oak, lod: 'mid' });
  }
  for (const s of [-1, 1]) {
    f.add('glass', planeGeo(p - 0.08, h - 0.06, 0.5), cx + s * w / 2, y0 + h / 2, z - p / 2, { ry: s * PI / 2, lod: 'far' });
    f.box('timber', 0.08, h, 0.08, cx + s * (w / 2 - 0.04), y0, zf + 0.02, { color: oak, lod: 'far' });
  }
  f.box('timber', w, 0.06, 0.1, cx, y0 + h * 0.62, zf - 0.01, { color: oak, lod: 'mid' });
  void r; void low;
}

/** A gabled dormer standing on the eaves line of a roof whose eaves run along the frame's x. */
function dormer(f, x, zt, top, pitch, r, { col, tileCol, kind, low }) {
  const w = 1.5, ch = 1.35, d = 2.2, kk = Math.tan(0.95), apex = ch + (w / 2) * kk;
  const g = f.at(x, zt, top);
  const [key, c] = col;
  const o = [{ x0: -0.42, x1: 0.42, y0: 0.25, y1: 1.15 }];
  g.add(key, wallGeo(-w / 2, w / 2, 0, apex, 0, o, { rev: 0.15, tile: 2.4, colour: weathering(tc(c, key), { x0: -w / 2, x1: w / 2, y1: apex, openings: o, green: 0 }), taper: { xm: 0, top: apex, k: kk }, step: 0.5 }), 0, 0, 0, { lod: 'far' });
  for (const s of [-1, 1]) g.box(key, 0.08, ch, d, s * (w / 2 - 0.04), 0, d / 2, { color: tc(c, key), lod: 'far' });
  casement(g, o[0], 0, r, { stone: false, rev: 0.15, low });
  gableRoof(g, { xm: 0, half: w / 2, zA: 0, zB: d, yE: ch, pitch: 0.95, over: 0.12, verge: 0.18, col: tileCol, sag: 0.02, seed: Math.floor(x * 10), barge: 'front', low });
  void pitch; void kind;
}

/** A sign hanging from an iron bracket off the front, over the footway. */
function hangSign(f, x, y, z, signs, cell, r) {
  const out = 1.35, sx = x;
  f.box('iron', 0.05, 0.05, out, sx, y + 0.9, z - out / 2, { color: 0x1e1e1c, lod: 'mid' });
  f.wb.rod('iron', toW(f, [sx, y + 0.2, z]), toW(f, [sx, y + 0.92, z - out * 0.7]), 0.018, { color: 0x1e1e1c, lod: 'mid' });
  f.add('iron', new THREE.TorusGeometry(0.16, 0.012, 4, 14, PI), sx, y + 0.62, z - 0.25, { ry: PI / 2, color: 0x1e1e1c, lod: 'near' });
  const bz = z - out + 0.4, bw = 0.62, bh = 0.62, by = y + 0.85 - 0.12 - bh / 2;
  for (const dz of [-0.2, 0.2]) f.wb.rod('iron', toW(f, [sx, y + 0.9, bz + dz]), toW(f, [sx, by + bh / 2, bz + dz]), 0.008, { color: 0x1e1e1c, lod: 'mid' });
  f.box('timber', 0.06, bh + 0.08, bw + 0.08, sx, by - bh / 2 - 0.04, bz, { color: 0x3a2e24, lod: 'mid' });
  for (const s of [-1, 1]) {
    const g = atlasUV(new THREE.PlaneGeometry(bw, bh), signCell(cell)).rotateY(s * PI / 2);
    f.add('signs', g, sx + s * 0.032, by, bz, { lod: 'mid' });
  }
  void signs; void r;
}

/** A shop front: the lower shutter let down on its brackets as a counter with wares on it, the upper hinged up as a pentice, the dark shop and its shelves behind. */
function shopFront(ctx, f, o, z, r, rev, lot) {
  const w = o.x1 - o.x0, cx = (o.x0 + o.x1) / 2, h = o.y1 - o.y0;
  // the opening's frame, a heavy oak head and posts, a stall riser below
  f.box('timber', w + 0.24, 0.22, 0.2, cx, o.y1, z - 0.02, { color: 0x4e3e30, lod: 'mid' });
  for (const x of [o.x0 - 0.06, o.x1 + 0.06]) f.box('timber', 0.14, o.y1 + 0.02, 0.2, x, 0, z - 0.02, { color: 0x4e3e30, lod: 'mid' });
  f.box('timber', w, o.y0, 0.08, cx, 0, z + 0.05, { color: 0x4a3a2c, lod: 'mid' });
  // the dark shop behind, its shelves of wares
  f.add('glow', planeGeo(w, h), cx, o.y0 + h / 2, z + rev + 0.01, { color: 0x120d09, lod: 'far' });
  // the counter (the lower shutter down on two brackets) and the pentice (the upper, propped up)
  const cd = 0.62;
  f.box('timber', w - 0.06, 0.05, cd, cx, o.y0 - 0.02, z - cd / 2, { color: 0x6a5644, lod: 'mid' });
  for (const s of [-1, 1]) f.wb.beam('timber', toW(f, [cx + s * (w / 2 - 0.2), o.y0 - 0.5, z - 0.02]), toW(f, [cx + s * (w / 2 - 0.2), o.y0 - 0.04, z - cd + 0.06]), 0.05, 0.07, { color: 0x4e3e30, lod: 'mid' });
  f.add('timber', boxGeo(w - 0.06, 0.05, 0.8, 2), cx, o.y1 + 0.32, z - 0.36, { rx: 0.62, color: 0x5e4c3c, lod: 'mid' });
  for (const s of [-1, 1]) f.wb.rod('iron', toW(f, [cx + s * (w / 2 - 0.1), o.y1 + 0.62, z - 0.7]), toW(f, [cx + s * (w / 2 - 0.1), o.y1 + 0.05, z - 0.02]), 0.01, { color: 0x1e1e1c, lod: 'near' });
  // the wares, set out on the counter (drawn together, near the walker)
  ctx.wares.push({ kind: 'counter', f, x0: o.x0 + 0.1, x1: o.x1 - 0.1, y: o.y0 + 0.03, z: z - cd / 2, d: cd, trade: lot.trade ?? (lot.seed % 5), r });
  ctx.wares.push({ kind: 'shelves', f, x0: o.x0 + 0.15, x1: o.x1 - 0.15, y0: o.y0 + 0.25, y1: o.y1 - 0.25, z: z + rev - 0.05 });
}

/** The ground into the builder (as world-kit/ground.js addGround, with cells left out where skip(x, z) says). */
function groundInto(wb, ground, area, { cell = 1, apron = 0, apronCell = 10, paint = null, skip = null, tile = 3 }) {
  const C = wb.chunk?.far ?? 128;
  for (let x = Math.floor(area.x0 / C) * C; x < area.x1; x += C) for (let z = Math.floor(area.z0 / C) * C; z < area.z1; z += C) {
    const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + C), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + C) };
    if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
    wb.add('earth', groundGeometry(ground, t, cell, { tile, skip }), {}, { paint });
  }
  if (apron > 0) {
    const inner = { x0: area.x0 + apronCell, x1: area.x1 - apronCell, z0: area.z0 + apronCell, z1: area.z1 - apronCell };
    const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2;
    const g = groundGeometry(ground, { x0: cx - apron, x1: cx + apron, z0: cz - apron, z1: cz + apron }, apronCell, { tile: tile * 4, drop: 0.06, skip: (x, z) => x > inner.x0 && x < inner.x1 && z > inner.z0 && z < inner.z1 });
    wb.add('earth', g, {}, { paint });
  }
}

/**
 * A broad English tree (elm, walnut, mulberry): a trunk forking into limbs, the crown a mass of
 * leafy clumps round the limbs' ends, darker underneath; its trunk drawn at every distance.
 */
function leafyTree(wb, x, y, z, s, r, { trunk = 0x4a4036, leaf = 0x3e5a2c, low = false, lod = 'far', tall = 1 } = {}) {
  const h = 3.4 * s * tall;
  wb.rod('timber', [x, y - 0.3, z], [x + 0.15 * s, y + h, z - 0.1 * s], 0.36 * s, { r1: 0.24 * s, color: trunk, seg: 9, lod });
  const tips = [];
  for (let i = 0, n = 4 + Math.floor(r() * 2); i < n; i++) {
    const a = (i / n) * PI * 2 + r() * 0.7, L = (2.2 + r() * 1.4) * s;
    const tip = [x + Math.cos(a) * L, y + h + (1.6 + r() * 1.6) * s * tall, z + Math.sin(a) * L];
    wb.rod('timber', [x + 0.15 * s, y + h - 0.3, z - 0.1 * s], tip, 0.17 * s, { r1: 0.07 * s, color: trunk, seg: 6, lod });
    tips.push(tip);
  }
  const n = low ? 12 : 26;
  for (let i = 0; i < n; i++) {
    const t = i < tips.length ? tips[i] : tips[Math.floor(r() * tips.length)], a = r() * PI * 2, d = (i < tips.length ? 0 : r() * 1.8) * s;
    const cx = t[0] + Math.cos(a) * d, cz = t[2] + Math.sin(a) * d, cy = t[1] + (r() - 0.3) * 1.6 * s;
    const rad = (1.2 + r() * 0.9) * s, under = cy < y + h + 1.4 * s ? 0.62 : 0.8 + r() * 0.35;
    wb.add('leaf', blob(rad, i * 7 + Math.floor(x), { detail: low ? 1 : 2, sy: 0.78, rough: 0.32 }), { x: cx, y: cy, z: cz, ry: r() * 6 }, { color: tc(mixc2(leaf, 0x5a7234, r() * 0.5), 'leaf').map((v) => v * under), lod });
  }
}

// ── The world.
export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', K = low ? 0.45 : 1;
  const W = room.world, G = W.ground, B = W.bounds;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1660);
  const mats = roomMaterials(['earth', 'l60cobble', 'l60rubble', 'stone', 'brick', 'plaster', 'timber', 'l60tile', 'l60glass', 'l60leaf', 'iron', 'clay', 'reed', 'water', 'glow'], {
    water: { color: 0x4a463a, foam: 0x7a7466, speed: 0.08, scale: 0.6, rough: 0.06, sky: { sky: 0x9aa0a8, haze: 0xc8cac4, ground: 0x4a4436 }, envK: 1.0 },
    extra: { stone: { color: 0xf4f0e8 }, l60glass: { envMapIntensity: 1.6 } },
  });
  mats.tile = mats.l60tile; mats.glass = mats.l60glass; mats.leaf = mats.l60leaf; mats.rubble = mats.l60rubble; mats.cobble = mats.l60cobble;
  delete mats.l60tile; delete mats.l60glass; delete mats.l60leaf; delete mats.l60rubble; delete mats.l60cobble;
  mats.crop = cropMaterial();
  const signTex = HAS_DOM ? signTexture() : null;
  mats.signs = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75, metalness: 0, vertexColors: true });
  const wb = createWorldBuilder(mats, { quality });
  const wares = [];
  const ctx = { wb, gy, low, signs: mats.signs, wares, r };

  // ── The ground: soil and grass in the gardens, gravel walks, the lane's mud, the street's bed.
  {
    const inGarden = (x, z) => x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 && z < GARDEN.z1;
    const paint = (x, y, z) => {
      const n = Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.07 - z * 0.11) * 0.5;
      let c;
      if (Math.abs(x - streetX(z)) < 10.6 && x > 13) c = mixc2(0x4a4034, 0x3a3228, 0.5 + 0.5 * n);
      else if (inGarden(x, z) || (x > -6.5 && x < 6.5 && z > GARDEN.z0 && z < -10.3)) {
        const bed = BEDS.find((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2);
        c = bed ? 0x3a2e22 : (x > -16.6 && z < -6) || (x < -19 && z > -6 && z < -3) ? mixc2(0x56683a, 0x4a5a30, 0.5 + 0.5 * n) : mixc2(0x5e6440, 0x6a6448, 0.5 + 0.5 * n);
      } else if (z > LANE.z0 - 0.5 && z < LANE.z1 + 0.5 && x < 14.5) c = mixc2(0x5e5444, 0x4e4638, 0.5 + 0.5 * Math.sin(z * 3.1));
      else c = mixc2(0x5a6040, 0x6a6448, 0.5 + 0.5 * n);
      return tc(c, 'earth');
    };
    // (the lab's floor and the passage's flags are the ground there: no grid under them to show through)
    const under = (x, z) => (x > -6.45 && x < 6.45 && z > -10.45 && z < 0.45) || (x > 6.3 && x < 14.1 && z > -3.45 && z < -1.55);
    groundInto(wb, G, { x0: B.x0 - 40, x1: B.x1 + 40, z0: B.z0 - 70, z1: B.z1 + 60 }, { cell: low ? 2 : 1, apron: 800, apronCell: low ? 24 : 14, paint, skip: under });
  }

  street(ctx);
  boyleHouse(ctx);
  garden(ctx);
  lane(ctx);
  for (const lot of LOTS) (lot.inn ? inn : streetHouse)(ctx, lot);
  college(ctx);
  marketAndPaviors(ctx);
  farScenery(ctx, room);
  setOutWares(ctx);

  const lod = wb.build('lab1660-world');
  scene.add(lod.group);
  // glass and the window's dark never cast a shadow (the sun comes in through the lab's casements)
  // and the small things near the walker throw no sun shadow of their own (half the shadow pass's draws for little)
  lod.group.traverse((o) => { if (o.isMesh && (o.material === mats.glass || o.material === mats.glow || o.userData.band === 'near')) o.userData.noCast = true; });

  // ── The people, the carrier's cart, the passage's lantern.
  const people = createPeople(W.people, {
    ground: G, quality, seed: 1665, ...PALETTES.lab1660,
    figures: figuresFor('lab1660'), // the dress of the 1660s for this world's 'coat' and 'gown'
  });
  scene.add(people.group);
  const cart = cartAndHorse(G, quality);
  scene.add(cart.group);
  const lamps = [{ x: 10.4, y: 2.35, z: -2.5, color: 0xffb060, power: 26, range: 5.5, flicker: 0.1 }];
  const rig = interiorLight();

  const timed = Object.values(mats).filter((m) => m.userData.time);
  return {
    group: lod.group, people, lod, lamps,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      if (camera) { lod.update(camera); people.update(t, camera, player); }
      cart.update(t, player, camera);
      rig.update(scene, t, player ?? camera?.position);
    },
    dispose() {
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const tx of m.userData.own ?? []) tx.dispose(); m.dispose(); }
      signTex?.dispose();
      people.dispose(); cart.dispose(); rig.reset();
    },
  };
}

/**
 * Inside, the light is the lab's own: the world's sky fill would light the panelling as if out of
 * doors. While the walker is in the lab (or the passage) the hemisphere light and the reflections
 * are eased down toward the room's, and eased back outside (world-kit/indoor.js).
 */
function interiorLight() {
  const inside = (p) => {
    if (!p) return 0;
    if (p.x > -6.1 && p.x < 6.1 && p.z > -10.1 && p.z < 0.1) return 1;
    if (p.x > 6.0 && p.x < 14.2 && p.z > -3.5 && p.z < -1.5) return 0.75;
    return 0;
  };
  return indoorLight({ inside, hemi: 0.38, env: 0.45, sky: 0x6a7080, ground: 0x2a1a0e, skyMix: 0.7, groundMix: 0.8, ease: 2.5 });
}

/**
 * The street's paving: cobbles across the carriageway falling to the kennel, flagged footways along
 * the house fronts, the trickle in the kennel, oak posts between; dung, straw, puddles near the walker.
 */
function street(ctx) {
  const { wb, gy, low } = ctx, r = chance(77);
  const zs = [];
  for (let z = -150; z <= 112; z += low ? 3 : 1.5) zs.push(z);
  // a grid along the street between two offsets from its middle, n across, following the ground
  const band = (d0, d1, nAcross, lift, key, colour, tile, lod = 'far') => {
    const s = soup();
    const at = (z, d) => { const dx = streetDX(z), L = Math.hypot(1, dx); return [streetX(z) + d / L, z - (d * dx) / L]; };
    for (let i = 0; i < zs.length - 1; i++) {
      for (let j = 0; j < nAcross; j++) {
        const da = d0 + ((d1 - d0) * j) / nAcross, db = d0 + ((d1 - d0) * (j + 1)) / nAcross;
        const pts = [[zs[i], da], [zs[i + 1], da], [zs[i + 1], db], [zs[i], db]].map(([z, d]) => { const [x, zz] = at(z, d); return [x, gy(x, zz) + lift, zz]; });
        const uvs = pts.map(([x, , z]) => [x / tile, -z / tile]);
        s.quad(pts[0], pts[1], pts[2], pts[3], ...uvs, ...pts.map(([x, y, z]) => colour(x, y, z)), [0, 1, 0]);
      }
    }
    wb.add(key, s.geo(), {}, { lod });
  };
  const cob = tc(0x6e665a, 'cobble');
  // two halves so each chunk's piece is sized right: north and south of the house
  const cobCol = (x, y, z) => {
    const d = Math.abs(x - streetX(z)), wet = d < 1.4 ? 0.72 : d < 2.4 ? 0.86 : 1;
    // wheel ruts worn darker, mud in patches, dust pale along the posts
    const rut = 1 - 0.16 * Math.exp(-(((d - 2.6) / 0.55) ** 2)) - 0.1 * Math.exp(-(((d - 4.4) / 0.5) ** 2));
    const mud = Math.max(0, Math.sin(x * 0.53 + z * 0.21) * Math.sin(z * 0.37 - x * 0.11)), dust = d > 6.2 ? 1.08 : 1;
    const n = 1 + 0.08 * Math.sin(x * 0.7 + z * 0.3) * Math.sin(z * 0.23), k = wet * rut * n * dust;
    return mulc(cob, [k * (1 - 0.18 * mud), k * (1 - 0.22 * mud), k * (1 - 0.3 * mud)]);
  };
  band(-STREET.hw + STREET.foot, -0.72, low ? 4 : 8, 0.012, 'cobble', cobCol, 1.7);
  band(0.72, STREET.hw - STREET.foot, low ? 4 : 8, 0.012, 'cobble', cobCol, 1.7);
  const flag = tc(0x948e80, 'stone');
  for (const s of [-1, 1]) band(s < 0 ? -STREET.hw - 0.3 : STREET.hw - STREET.foot, s < 0 ? -STREET.hw + STREET.foot : STREET.hw + 0.3, 3, 0.03, 'stone', (x, y, z) => mulc(flag, 0.9 + 0.12 * Math.sin(z * 0.41 + x)), 4);
  // the kennel's trickle, and its stone channel
  band(-0.75, 0.75, 2, 0.008, 'cobble', (x, y, z) => mulc(cob, 0.42 + 0.06 * Math.sin(z * 0.37)), 0.9, 'far');
  // the trickle in the kennel: standing here and there in the low places, murky
  {
    const w = soup();
    for (let z = -84; z < 59; z += 3 + r() * 6) {
      const L = 1.5 + r() * 4, hw = 0.1 + r() * 0.12;
      for (let k = 0; k < L; k += 0.75) {
        const za = z + k, zb = Math.min(z + L, za + 0.75), wa = hw * Math.sin(PI * (k / L)) + 0.03, wb2 = hw * Math.sin(PI * Math.min(1, (k + 0.75) / L)) + 0.03;
        const pts = [[streetX(za) - wa, za], [streetX(za) + wa, za], [streetX(zb) + wb2, zb], [streetX(zb) - wb2, zb]].map(([x, zz]) => [x, gy(streetX(zz), zz) + 0.03, zz]);
        w.quad(...pts, ...pts.map(([x, , zz]) => [x, -zz]), [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0, 1, 0]);
      }
    }
    wb.add('water', w.geo(), {}, { lod: 'mid' });
  }
  // the posts: oak, worn, a few with an iron cap, leaning a little
  const posts = POSTS.map(([x, z]) => ({ x, y: gy(x, z) - 0.05, z, rx: (r() - 0.5) * 0.06, rz: (r() - 0.5) * 0.06, ry: r() * 3, sy: 0.9 + r() * 0.2, color: mixc2(0x6a5a48, 0x4e4236, r()) }));
  many(wb, 'timber', latheGeo([[0.13, 0], [0.13, 0.85], [0.115, 1.0], [0.07, 1.12], [0, 1.15]], 8, 2), posts, { lod: 'mid' });
  // dung, straw, puddles, a cabbage leaf, broken crocks, near the walker
  const dung = [], straw = [], puddles = [];
  for (let i = 0; i < 900 * (low ? 0.4 : 1); i++) {
    const z = B0 + r() * (B1 - B0), d = (r() - 0.5) * 2 * (STREET.hw - 0.3), x = streetX(z) + d;
    const y = gy(x, z);
    if (Math.abs(d) < STREET.hw - STREET.foot) {
      if (r() < 0.35) dung.push({ x, y: y + 0.02, z, ry: r() * 6, s: 0.6 + r() * 0.9, color: mixc2(0x4a3a24, 0x3a2e1e, r()) });
      else if (r() < 0.6) straw.push({ x, y: y + 0.015, z, ry: r() * 6, sx: 0.6 + r(), sy: 0.25, sz: 0.6 + r(), color: lin(0xffffff, 0.8 + r() * 0.3) });
      else if (Math.abs(d) < 2.2 && r() < 0.12) puddles.push({ x, z, s: 0.25 + r() * 0.45, ry: r() * 3 });
    }
  }
  many(wb, 'earth', blob(0.09, 3, { sy: 0.45, rough: 0.35 }), dung, { lod: 'near' });
  many(wb, 'crop', clumpGeo(0.6, 0.5, CROP.stubble, 2, 0.1), straw, { lod: 'near' });
  for (const p of puddles) wb.add('water', new THREE.CircleGeometry(p.s, 10).rotateX(-PI / 2), { x: p.x, y: gy(p.x, p.z) + 0.025, z: p.z, sx: 1.6, ry: p.ry }, { color: 0xffffff, lod: 'near' });
}
const B0 = -84, B1 = 59;

/**
 * Boyle's lodgings: the lab's wing (stone below, its casements in the reveals the lab's own windows
 * are cut through, the garden door; above it a jettied timber-framed storey and two gables to the
 * garden; its stack on the north wall), the kitchen behind the way back, the street range with its
 * three gables, jetties and oriel, the apothecary's shop and the front door, and the passage.
 */
function boyleHouse(ctx) {
  const { wb, gy, low } = ctx, r = chance(1655);
  const H = HOUSE, oak = 0x8a7a66, lime = 0xe4d8bc, stoneC = 0xcdc2a8, rub = 0xc4b698;
  // ── The lab wing's west front, on the garden: rubble, the three casements and the door.
  {
    const zo = -5, f = frame(wb, -6.4, zo, PI / 2, 0); // local x runs north (world -z), its face west
    const span = (z0, z1) => [zo - z1, zo - z0];
    const win = [-3, -6, -8.6].map((zc) => { const [a, b] = span(zc - 0.49, zc + 0.49); return { x0: a, x1: b, y0: 0.96, y1: 2.69 }; });
    const [da, db] = span(H.westDoor.at - H.westDoor.w / 2 + 0.01, H.westDoor.at + H.westDoor.w / 2 - 0.01);
    const door = { x0: da, x1: db, y0: 0, y1: H.westDoor.h - 0.01 };
    const list = [...win, door];
    const [x0, x1] = span(-10.85, 0.4);
    f.add('rubble', wallGeo(x0, x1, -0.4, 4.66, -0.05, list, { rev: 0.46, tile: 2.4, colour: weathering(tc(rub, 'rubble'), { x0, x1, y1: 4.66, openings: list, foot: () => 0, seed: 3 }) }), 0, 0, 0, { lod: 'far' });
    for (const o of win) casement(f, o, -0.05, r, { stone: true, hood: true, rev: 0.32, lights: 2, stoneCol: stoneC });
    for (const s of [-1, 1]) quoins(f, s < 0 ? x0 + 0.22 : x1 - 0.22, -0.3, 4.6, -0.05, r, s);
    // the garden door: a stone surround with a four-centred head (a flat lintel here), the oak door open into the garden
    f.box('stone', db - da + 0.36, 0.3, 0.12, (da + db) / 2, door.y1, -0.11, { color: stoneC, lod: 'far' });
    for (const x of [da - 0.09, db + 0.09]) f.box('stone', 0.18, door.y1, 0.12, x, 0, -0.11, { color: stoneC, lod: 'mid' });
    {
      const lw = db - da - 0.02, a = 1.9, hx = db - 0.01;
      f.box('timber', lw, door.y1 - 0.05, 0.06, hx - Math.cos(a) * lw / 2, 0.02, -0.08 - Math.sin(a) * lw / 2, { ry: PI - a, color: 0x5a4838, lod: 'mid' });
    }
    f.box('stone', db - da + 0.5, 0.12, 0.45, (da + db) / 2, -0.06, -0.25, { color: 0xb8ae98, lod: 'mid' });
    // a string course over the stone storey, the jetty's bressumer and joists over it
    f.box('stone', x1 - x0 + 0.1, 0.14, 0.14, (x0 + x1) / 2, 4.5, -0.1, { color: stoneC, lod: 'far' });
    // ivy climbing the wall's south end
    ivy(wb, f, x0 + 0.6, 0, -0.08, 2.4, 3.6, r);
    void gy;
  }
  // the lab wing's upper storey, jettied over the garden, and its two gables
  {
    const zo = -5, j = 0.32, f = frame(wb, -6.4, zo, PI / 2, 0);
    const x0 = zo - 0.4, x1 = zo + 10.85, y0 = 4.66, y1 = 7.45, z = -0.05 - j;
    const wins = [[-9.0, 1.3], [-6.4, 1.3], [-3.6, 1.3], [-1.0, 1.3]].map(([zc, w]) => ({ x0: zo - zc - w / 2, x1: zo - zc + w / 2, y0: 5.5, y1: 6.78 }));
    f.add('plaster', wallGeo(x0, x1, y0, y1, z, wins, { rev: 0.24, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0, x1, y1, openings: wins, foot: () => -9, seed: 5 }) }), 0, 0, 0, { lod: 'far' });
    for (const o of wins) casement(f, o, z, r, { open: o.x0 < -3, rev: 0.24 });
    timberFrame(f, x0, x1, y0, y1, z, wins, r, oak, low);
    f.box('timber', x1 - x0, 0.05, j, (x0 + x1) / 2, y0 - 0.02, z + j / 2, { color: 0x3a3028, lod: 'far' });
    f.box('timber', x1 - x0, 0.26, 0.14, (x0 + x1) / 2, y0 - 0.06, z + 0.05, { color: oak, lod: 'far' });
    if (!low) for (let x = x0 + 0.25; x < x1; x += 0.42) f.box('timber', 0.12, 0.12, j + 0.02, x, y0 - 0.17, z + j / 2, { color: 0x4e4236, lod: 'near' });
    // two gables to the garden: each with its garret window; the roofs back to the street range
    const k = Math.tan(0.92);
    for (const zc of [-7.7, -2.3]) {
      const lx = zo - zc, apex = y1 + 2.7 * k, g = [{ x0: lx - 0.45, x1: lx + 0.45, y0: y1 + 0.5, y1: y1 + 1.35 }];
      f.add('plaster', wallGeo(lx - 2.7, lx + 2.7, y1 - 0.02, apex, z - 0.15, g, { rev: 0.2, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0: lx - 2.7, x1: lx + 2.7, y1: apex, openings: g, seed: 7 }), taper: { xm: lx, top: apex, k } }), 0, 0, 0, { lod: 'far' });
      casement(f, g[0], z - 0.15, r, { rev: 0.2 });
      f.box('timber', 5.4, 0.2, 0.12, lx, y1 - 0.02, z - 0.1, { color: oak, lod: 'far' });
      f.box('timber', 0.16, apex - y1 - 0.4, 0.07, lx, y1 + 1.4, z - 0.19, { color: oak, lod: 'mid' });
      // the roof: its ridge running east to the street range
      const ff = frame(wb, -6.4, zc, PI / 2, 0); // local z runs east (world +x)
      gableRoof(ff, { xm: 0, half: 2.7, zA: -j - 0.17, zB: 12.8, yE: y1, pitch: 0.92, over: 0.3, verge: 0.3, col: 0x8a8274, seed: 41 + zc, barge: 'front', low });
    }
    // the north side: the upper storey's wall and its windows either side of the stack
    const nf = frame(wb, 0, -10.4, 0, 0); // face north (-z)
    const nw = [{ x0: -5.2, x1: -3.9, y0: 5.5, y1: 6.75 }, { x0: 3.4, x1: 4.7, y0: 5.5, y1: 6.75 }];
    nf.add('plaster', wallGeo(-6.4 - j, 6.4, y0, y1, -0.05, nw, { rev: 0.24, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0: -6.7, x1: 6.4, y1, openings: nw, seed: 9 }) }), 0, 0, 0, { lod: 'far' });
    for (const o of nw) casement(nf, o, -0.05, r, { rev: 0.24 });
    timberFrame(nf, -6.4 - j, 6.4, y0, y1, -0.05, [...nw, { x0: -1.3, x1: 1.3, y0, y1 }], r, oak, low);
    nf.add('rubble', wallGeo(-6.4, 6.4, -0.4, y0, -0.05, [], { tile: 2.4, colour: weathering(tc(rub, 'rubble'), { x0: -6.4, x1: 6.4, y1: y0, foot: () => 0, seed: 11 }) }), 0, 0, 0, { lod: 'far' });
    for (const s of [-1, 1]) quoins(nf, s * 6.18, -0.3, 4.6, -0.05, r, s);
    // the south side, over the kitchen's roof: the rubble up to the floor, the upper storey's plaster
    const sf = frame(wb, 0, 0.4, PI, 0); // face south; local x runs west
    const sw = [{ x0: 1.7, x1: 3.0, y0: 5.5, y1: 6.75 }];
    sf.add('rubble', wallGeo(-6.4, 6.4, 2.6, y0, -0.05, [], { tile: 2.4, colour: weathering(tc(rub, 'rubble'), { x0: -6.4, x1: 6.4, y1: y0, seed: 12 }), step: 1 }), 0, 0, 0, { lod: 'far' });
    sf.add('plaster', wallGeo(-6.4, 6.4 + j, y0, y1, -0.05, sw, { rev: 0.24, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0: -6.4, x1: 6.7, y1, openings: sw, seed: 10 }) }), 0, 0, 0, { lod: 'far' });
    casement(sf, sw[0], -0.05, r, { rev: 0.24 });
    timberFrame(sf, -6.4, 6.4 + j, y0, y1, -0.05, sw, r, oak, low);
    // the lab's own stack: a great stone chimney breast on the north wall, brick shafts above the roof
    const C = H.chimney, cz = -10.4 - C.d / 2;
    wb.box('rubble', C.w, 9.6, C.d, C.x, -0.3, cz, { color: tc(0xc0b294, 'rubble'), segs: [2, 8, 1], lod: 'far' });
    for (const [yy, w] of [[2.2, C.w + 0.1], [6.6, C.w - 0.3]]) wb.box('stone', w, 0.25, C.d + 0.1, C.x, yy, cz - 0.05, { color: stoneC, lod: 'mid' });
    wb.box('rubble', C.w - 0.5, 3.2, C.d - 0.2, C.x, 9.3, cz + 0.1, { color: tc(0xc0b294, 'rubble'), lod: 'far' });
    chimney(wb, C.x, cz + 0.1, 12.4, 13.6, 0, r, { key: 'brick', col: 0x8a4c36, shafts: 3, diag: true, w: 1.5, d: 0.5 });
  }
  // ── The kitchen behind the way back: brick, a gable to the garden with its door and window.
  {
    const K = H.kitchen, zo = (K.z0 + K.z1) / 2, f = frame(wb, -6.4, zo, PI / 2, 0), half = (K.z1 - K.z0) / 2, k = Math.tan(0.84), top = 3.4, apex = top + half * k;
    const span = (z0, z1) => [zo - z1, zo - z0];
    const [da, db] = span(2.0, 2.95), [wa, wb2] = span(5.1, 6.4);
    const list = [{ x0: da, x1: db, y0: 0, y1: 2.0 }, { x0: wa, x1: wb2, y0: 1.0, y1: 2.0 }];
    const col = weathering(tc(0x84584a, 'brick'), { x0: -half, x1: half, y1: top, openings: list, foot: () => 0, seed: 13 });
    f.add('brick', wallGeo(-half, half, -0.4, top, -0.05, list, { rev: 0.3, tile: 1.8, colour: col }), 0, 0, 0, { lod: 'far' });
    const go = [{ x0: -0.4, x1: 0.4, y0: top + 0.5, y1: top + 1.3 }];
    f.add('brick', wallGeo(-half, half, top - 0.02, apex, -0.05, go, { rev: 0.25, tile: 1.8, colour: weathering(tc(0x84584a, 'brick'), { x0: -half, x1: half, y1: apex, openings: go, seed: 14 }), taper: { xm: 0, top: apex, k } }), 0, 0, 0, { lod: 'far' });
    doorway(f, list[0], -0.05, r, { rev: 0.3, leafCol: 0x4e4234 });
    casement(f, list[1], -0.05, r, { rev: 0.3, hood: true, open: true });
    casement(f, go[0], -0.05, r, { rev: 0.25 });
    f.box('brick', half * 2 + 0.1, 0.14, 0.06, 0, top - 0.1, -0.08, { color: tc(0x7a4430, 'brick'), lod: 'mid' });
    const ff = frame(wb, -6.4, zo, PI / 2, 0);
    gableRoof(ff, { xm: 0, half, zA: -0.05, zB: 12.8, yE: top, pitch: 0.84, over: 0.3, verge: 0.3, col: 0xa06a50, seed: 77, barge: 'front', low });
    chimney(wb, 3.2, zo, 6.0, top + half * k + 1.4, 0, r, { key: 'brick', col: 0x7e4632, w: 1.2, d: 0.7, shafts: 2, diag: false });
  }
  // ── The street range's front: three gables, two jetties, the shop, the front door, an oriel.
  {
    const zo = -2.6, f = frame(wb, H.front, zo, -PI / 2, 0); // local x runs south (world +z), its face east
    const lz = (z) => z - zo, x0 = lz(H.z0), x1 = lz(H.z1);
    const Ys = [0, 3.5, 6.5, 9.4], Zs = [0, -0.5, -0.9], foot = (lx) => gy(H.front + 0.3, zo + lx);
    const door = { x0: lz(H.passage.z0) + 0.02, x1: lz(H.passage.z1) - 0.02, y0: 0, y1: 2.62 };
    const shop1 = { x0: lz(-13.5), x1: lz(-10.3), y0: 0.82, y1: 2.6, shop: true }, shop2 = { x0: lz(-8.4), x1: lz(-5.0), y0: 0.82, y1: 2.6, shop: true };
    const shopDoor = { x0: lz(-9.9), x1: lz(-8.9), y0: 0, y1: 2.2 };
    const gw = [{ x0: lz(0.2), x1: lz(2.2), y0: 0.9, y1: 2.5 }, { x0: lz(4.4), x1: lz(6.8), y0: 0.9, y1: 2.5 }];
    const ground = [door, shop1, shop2, shopDoor, ...gw];
    f.add('rubble', wallGeo(x0, x1, -0.4, Ys[1], 0, ground, { rev: 0.3, tile: 2.4, colour: weathering(tc(rub, 'rubble'), { x0, x1, y1: Ys[1], openings: ground, foot, seed: 21 }) }), 0, 0, 0, { lod: 'far' });
    for (const s of [-1, 1]) quoins(f, s < 0 ? x0 + 0.22 : x1 - 0.22, -0.3, Ys[1], 0, r, s);
    for (const o of [shop1, shop2]) shopFront(ctx, f, o, 0, r, 0.3, { trade: 0 });
    doorway(f, shopDoor, 0, r, { rev: 0.3, open: 0, stone: true });
    for (const o of gw) casement(f, o, 0, r, { stone: true, hood: true, rev: 0.3 });
    // the front door: a stone doorcase with a moulded hood; double oak doors standing open into the passage
    doorway(f, door, 0, r, { rev: 0.3, open: 0.92, double: true, stone: true, hood: true, step: false, dark: false, leafCol: 0x4a3a2c });
    hangSign(f, lz(-11.9), Ys[1] + 0.3, Zs[1], ctx.signs, SIGNS.mortar, r);
    // the upper storeys, jettied
    for (let k = 1; k < 3; k++) {
      const y0 = Ys[k], y1 = Ys[k + 1], z = Zs[k];
      const list = [];
      for (const zc of [-11.6, -8.3, -4.6, -1.0, 2.6, 6.2]) list.push({ x0: lz(zc) - 0.75, x1: lz(zc) + 0.75, y0: y0 + 0.8, y1: y0 + 2.1, oriel: k === 1 && zc === -1.0 });
      const cut = list.map((o) => (o.oriel ? { ...o, x0: o.x0 - 0.2, x1: o.x1 + 0.2, y0: o.y0 - 0.15, y1: o.y1 + 0.1 } : o));
      f.add('plaster', wallGeo(x0, x1, y0, y1, z, cut, { rev: 0.24, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0, x1, y1, openings: cut, foot: () => -9, seed: 23 + k }) }), 0, 0, 0, { lod: 'far' });
      for (const o of list) if (o.oriel) oriel(f, o, z, r, { oak, simple: false, low }); else casement(f, o, z, r, { rev: 0.24, open: r() < 0.25 });
      timberFrame(f, x0, x1, y0, y1, z, cut, r, oak, low);
      const dz = Zs[k - 1] - z;
      f.box('timber', x1 - x0, 0.05, dz, (x0 + x1) / 2, y0 - 0.05, z + dz / 2, { color: 0x3a3028, lod: 'far' });
      f.box('timber', x1 - x0, 0.28, 0.15, (x0 + x1) / 2, y0 - 0.06, z + 0.05, { color: oak, lod: 'far' });
      if (!low) for (let x = x0 + 0.25; x < x1; x += 0.4) f.box('timber', 0.12, 0.13, dz + 0.02, x, y0 - 0.19, z + dz / 2, { color: 0x4e4236, lod: 'near' });
      for (const xb of [x0 + 0.15, lz(-6.4), lz(1.2), x1 - 0.15]) f.wb.beam('timber', toW(f, [xb, y0 - 1.0, Zs[k - 1] - 0.03]), toW(f, [xb, y0 - 0.08, z + 0.06]), 0.14, 0.16, { color: oak, lod: 'mid' });
    }
    // the three gables, each with its window and finial; their roofs back to the lab wing
    const k = Math.tan(0.93), gwid = (x1 - x0) / 3;
    for (let i = 0; i < 3; i++) {
      const xm = x0 + gwid * (i + 0.5), apex = Ys[3] + (gwid / 2) * k, z = Zs[2] - 0.2;
      const g = [{ x0: xm - 0.65, x1: xm + 0.65, y0: Ys[3] + 0.55, y1: Ys[3] + 1.7 }];
      f.add('plaster', wallGeo(xm - gwid / 2, xm + gwid / 2, Ys[3] - 0.02, apex, z, g, { rev: 0.22, tile: 3, colour: weathering(tc(lime, 'plaster'), { x0: xm - gwid / 2, x1: xm + gwid / 2, y1: apex, openings: g, seed: 31 + i }), taper: { xm, top: apex, k } }), 0, 0, 0, { lod: 'far' });
      casement(f, g[0], z, r, { rev: 0.22 });
      f.box('timber', gwid, 0.24, 0.14, xm, Ys[3] - 0.04, z + 0.06, { color: oak, lod: 'far' });
      f.box('timber', 0.16, apex - Ys[3] - 0.5, 0.07, xm, Ys[3] + 1.75, z - 0.035, { color: oak, lod: 'mid' });
      const rf = frame(wb, H.front, zo + xm, -PI / 2, 0);
      gableRoof(rf, { xm: 0, half: gwid / 2, zA: z, zB: H.front - H.back + 0.2, yE: Ys[3], pitch: 0.93, over: 0.06, verge: 0.32, col: 0x8e8676, seed: 61 + i, barge: 'both', low });
    }
    // stacks on the ridges between the gables, and one at the north end
    for (const z of [-6.4, 1.2]) chimney(wb, 9.2, z, 9.0, 15.4, 0, r, { key: 'brick', col: 0x86482f, w: 1.3, d: 0.75, shafts: 3, diag: true });
    chimney(wb, 8.0, -13.7, 9.0, 13.5, 0, r, { key: 'brick', col: 0x8a4c36, w: 1.1, d: 0.6, shafts: 2 });
  }
  // the street range's north end, on the lane: jettied in steps, its windows; and its back above the lab
  {
    const f = frame(wb, 10.2, H.z0, 0, 0); // face north
    const Ys = [0, 3.5, 6.5, 9.4], Zx = [3.8, 4.3, 4.7];
    for (let k = 0; k < 3; k++) {
      const xa = -3.8, xb = Zx[k], y0 = k ? Ys[k] : -0.4, y1 = Ys[k + 1];
      const list = k === 0 ? [{ x0: -1.6, x1: -0.4, y0: 1.0, y1: 2.2 }] : [{ x0: -2.6, x1: -1.3, y0: y0 + 0.8, y1: y0 + 2.0 }, { x0: 0.6, x1: 1.9, y0: y0 + 0.8, y1: y0 + 2.0 }];
      const [key, col] = k === 0 ? ['rubble', 0xc4b698] : ['plaster', 0xe4d8bc];
      f.add(key, wallGeo(xa, xb, y0, y1, -0.02, list, { rev: 0.24, tile: key === 'plaster' ? 3 : 2.4, colour: weathering(tc(col, key), { x0: xa, x1: xb, y1, openings: list, foot: () => gy(10, -14.3), seed: 41 + k }) }), 0, 0, 0, { lod: 'far' });
      for (const o of list) casement(f, o, -0.02, r, { stone: k === 0, hood: k === 0, rev: 0.24 });
      if (k) timberFrame(f, xa, xb, y0, y1, -0.02, list, r, 0x8a7a66, low);
    }
    // the back (west) wall of the street range, seen over the lab's roofs and in the garden's corner
    const bf = frame(wb, H.back, -2.6, PI / 2, 0); // face west; local x runs north
    const bx0 = -2.6 - H.z1, bx1 = -2.6 - H.z0;
    const bl = [{ x0: -2.6 - (HOUSE.eastDoor.at + HOUSE.eastDoor.w / 2), x1: -2.6 - (HOUSE.eastDoor.at - HOUSE.eastDoor.w / 2), y0: 0, y1: HOUSE.eastDoor.h, door: true }, { x0: 8.4, x1: 9.7, y0: 4.3, y1: 5.5 }, { x0: 8.4, x1: 9.7, y0: 7.2, y1: 8.4 }, { x0: 9.6, x1: 10.6, y0: 1.0, y1: 2.2 }, { x0: -9.0, x1: -7.8, y0: 8.0, y1: 9.0 }, { x0: -1.2, x1: 0.0, y0: 8.2, y1: 9.1 }];
    bf.add('plaster', wallGeo(bx0, bx1, -0.4, 9.4, -0.02, bl, { rev: 0.24, tile: 3, colour: weathering(tc(0xdccfb0, 'plaster'), { x0: bx0, x1: bx1, y1: 9.4, openings: bl, foot: () => 0, seed: 51 }) }), 0, 0, 0, { lod: 'far' });
    for (const o of bl) if (!o.door) casement(bf, o, -0.02, r, { rev: 0.24 });
    const k = Math.tan(0.93), gwid = (H.z1 - H.z0) / 3;
    for (let i = 0; i < 3; i++) {
      const xm = bx0 + gwid * (i + 0.5), apex = 9.4 + (gwid / 2) * k;
      bf.add('plaster', wallGeo(xm - gwid / 2, xm + gwid / 2, 9.38, apex, -0.22, [], { tile: 3, colour: weathering(tc(0xdccfb0, 'plaster'), { x0: xm - gwid / 2, x1: xm + gwid / 2, y1: apex, seed: 53 + i }), taper: { xm, top: apex, k }, step: 0.8 }), 0, 0, 0, { lod: 'far' });
    }
  }
  // ── The passage: flags underfoot, plastered walls over a boarded dado, the beamed ceiling, the stair behind its dog gate, a lantern.
  {
    const P = H.passage, x0 = H.back, x1 = H.front - 0.3, zc = (P.z0 + P.z1) / 2, L = x1 - x0;
    wb.box('stone', L + 0.3, 0.04, P.z1 - P.z0, (x0 + x1) / 2 + 0.15, -0.035, zc, { color: tc(0x9a9080, 'stone'), lod: 'far' });
    for (const [zz, s] of [[P.z0, 1], [P.z1, -1]]) {
      const f = frame(wb, (x0 + x1) / 2, zz, s > 0 ? PI : 0, 0); // facing into the passage
      const list = s > 0 ? [{ x0: -1.0, x1: 0.6, y0: 0, y1: 2.5 }] : [{ x0: -0.4, x1: 0.6, y0: 0, y1: 2.1 }];
      f.add('plaster', wallGeo(-L / 2, L / 2, 0, P.h, 0, list, { rev: 0.3, tile: 3, colour: (x, y) => mulc(tc(0xd8ccb0, 'plaster'), y < 1 ? 0.75 : 0.9) }), 0, 0, 0, { lod: 'far' });
      for (const [a, b] of [[-L / 2, list[0].x0], [list[0].x1, L / 2]]) f.box('timber', b - a, 1.0, 0.03, (a + b) / 2, 0, -0.015, { color: 0x5a4636, lod: 'mid' });
      if (s < 0) doorway(f, list[0], 0, r, { rev: 0.3, step: false });
      else {
        // the stair rising north behind a dog gate
        for (let i = 0; i < 9; i++) f.box('timber', 1.5, 0.19, 0.27, -0.2, i * 0.19, 0.3 + i * 0.27 + 0.13, { color: 0x5e4a38, lod: 'mid' });
        f.box('timber', 0.12, 1.2, 0.12, -1.0 + 0.06, 0, 0.36, { color: 0x4e3e30, lod: 'mid' });
        f.box('timber', 1.5, 0.9, 0.04, -0.2, 0, 0.31, { color: 0x5a4636, lod: 'mid' });
        f.add('glow', planeGeo(1.6, 2.5), -0.2, 1.25, 2.9, { color: 0x1a140e, lod: 'far' });
        // the stairwell's own walls and ceiling, dark: the house is hollow behind its fronts, and
        // without them whoever looks up the stair sees the lane and the back of the shop past the dark
        for (const lx of [-1.03, 0.63]) f.box('glow', 0.06, 2.56, 2.64, lx, 0, 1.6, { color: 0x1a140e, lod: 'far' });
        f.box('glow', 1.72, 0.06, 2.64, -0.2, 2.5, 1.6, { color: 0x1a140e, lod: 'far' });
      }
    }
    wb.box('timber', L + 0.3, 0.06, P.z1 - P.z0 + 0.4, (x0 + x1) / 2 + 0.15, P.h, zc, { color: 0x4e4034, lod: 'far' });
    for (let x = x0 + 0.6; x < x1; x += 1.2) wb.box('timber', 0.16, 0.18, P.z1 - P.z0, x, P.h - 0.18, zc, { color: 0x4a3c30, lod: 'mid' });
    // the end wall round the lab's door, the door itself open into the passage
    const ef = frame(wb, x0 + 0.005, zc, -PI / 2, 0); // face east, local x runs south
    const o = { x0: HOUSE.eastDoor.at - zc - HOUSE.eastDoor.w / 2 + 0.01, x1: HOUSE.eastDoor.at - zc + HOUSE.eastDoor.w / 2 - 0.01, y0: 0, y1: HOUSE.eastDoor.h - 0.01 };
    ef.add('plaster', wallGeo(P.z0 - zc, P.z1 - zc, 0, P.h, 0, [o], { rev: 0.41, tile: 3, colour: (x, y) => mulc(tc(0xd8ccb0, 'plaster'), y < 1 ? 0.75 : 0.9) }), 0, 0, 0, { lod: 'far' });
    doorway(ef, o, 0, r, { rev: 0.1, open: 0.95, step: false, dark: false, leafCol: 0x4e3e30 });
    // the lantern hanging from a beam: an iron frame, horn panes glowing
    wb.rod('iron', [10.4, P.h, -2.5], [10.4, 2.55, -2.5], 0.008, { color: 0x1e1e1c, lod: 'mid' });
    for (const y of [2.2, 2.5]) wb.box('iron', 0.22, 0.03, 0.22, 10.4, y, -2.5, { color: 0x262420, lod: 'mid' });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wb.box('iron', 0.02, 0.3, 0.02, 10.4 + dx * 0.1, 2.2, -2.5 + dz * 0.1, { color: 0x262420, lod: 'mid' });
    wb.add('iron', new THREE.ConeGeometry(0.15, 0.12, 4).rotateY(PI / 4), { x: 10.4, y: 2.59, z: -2.5 }, { color: 0x262420, lod: 'mid' });
    wb.box('glow', 0.17, 0.24, 0.17, 10.4, 2.25, -2.5, { color: 0xffc070, lod: 'mid' });
  }
}

/** Ivy over a wall face (a frame's): leafy patches, thicker at the foot, a few runners reaching up. */
function ivy(wb, f, lx, ly, lz, w, h, r) {
  // from a root at the wall's foot it spreads as it climbs: small leafy cushions pressed to the wall, overlapping
  const n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) ** 0.7, y = ly + a * h, spread = 0.15 + a * w * 0.5, x = lx + (r() - 0.5) * 2 * spread, s = 0.2 + (1 - a) * 0.12 + r() * 0.1;
    f.add('leaf', blob(s, i + 7, { sx: 1.3, sy: 1, sz: 0.28, rough: 0.5, detail: 1 }), x, y + s * 0.5, lz - 0.04, { color: tc(mixc2(0x3a5628, 0x2a421e, r()), 'l60leaf'), lod: 'mid' });
  }
  // the stems at the foot
  for (let k = 0; k < 3; k++) f.rod('timber', [lx + (k - 1) * 0.08, ly, lz - 0.03], [lx + (r() - 0.5) * w * 0.4, ly + h * 0.45, lz - 0.03], 0.025, { color: 0x4a3c2e, lod: 'near' });
  void wb;
}

/**
 * The walled garden: rubble walls with a stone coping (the gate in the north one, bee boles with
 * their skeps in its sunny face, espaliers and an apricot on the walls), gravel walks edged with
 * box, the sundial where they cross, herb beds, the grass plot under the mulberry and its bench,
 * kitchen beds with a gardener's bell glasses, flower beds by the terrace, the table with the prism
 * in the sun under the lab's windows, the arbour, the well and the woodpile by the lab's stack.
 */
function garden(ctx) {
  const { wb, gy, low } = ctx, Gd = GARDEN, r = chance(1659), t = Gd.wall;
  const rub = 0xc2b496, cope = 0xcfc4aa;
  // the walls (in pieces round the gate), a saddleback coping, piers, the odd patch of brick
  const walls = [
    [Gd.x0 - t, Gd.z0 - t, Gd.gate.x - Gd.gate.w / 2, Gd.z0], [Gd.gate.x + Gd.gate.w / 2, Gd.z0 - t, HOUSE.back, Gd.z0],
    [Gd.x0 - t, Gd.z0 - t, Gd.x0, Gd.z1 + t], [Gd.x0 - t, Gd.z1, Gd.x1, Gd.z1 + t],
    [LANE.x0 - t, LANE.z0 - t, 4.2, LANE.z0], [LANE.x0 - 1, LANE.z0 - t, LANE.x0 - t, Gd.z0],
  ];
  for (const [x0, z0, x1, z1] of walls) {
    const along = x1 - x0 > z1 - z0, len = along ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const y0 = Math.min(gy(x0, z0), gy(x1, z1), gy(cx, cz)) - 0.3, h = Gd.h + 0.3 - 0.18;
    const n = Math.max(2, Math.round(len / 0.8));
    wb.box('rubble', x1 - x0, h, z1 - z0, cx, y0, cz, { color: tc(rub, 'rubble'), segs: along ? [n, 4, 1] : [1, 4, n], paint: (x, y, z) => { const a = y - gy(x, z); return (a < 0.7 ? 0.62 + 0.38 * Math.max(0, a / 0.7) : 1) * (1 + 0.08 * Math.sin(x * 1.3 + z * 0.9)); }, lod: 'far' });
    const cg = boxGeo(along ? len + 0.06 : t + 0.14, 0.14, along ? t + 0.14 : len + 0.06, 1.5, [1, 1, 1]);
    wb.add('stone', cg, { x: cx, y: y0 + h + 0.07, z: cz }, { color: tc(cope, 'stone'), lod: 'far' });
    const ridge = (along ? boxGeo(len + 0.06, 0.32, 0.32, 1.5).rotateX(PI / 4) : boxGeo(0.32, 0.32, len + 0.06, 1.5).rotateZ(PI / 4)).scale(1, 0.5, 1);
    wb.add('stone', ridge, { x: cx, y: y0 + h + 0.14, z: cz }, { color: tc(cope, 'stone'), lod: 'mid' });
    for (let p = 0; p * 5 < len - 1; p++) if (len > 6) {
      const s = -len / 2 + 2.5 + p * 5;
      if (s > len / 2 - 1) break;
      wb.box('rubble', along ? 0.6 : t + 0.16, h, along ? t + 0.16 : 0.6, along ? cx + s : cx, y0, along ? cz : cz + s, { color: tc(mixc2(rub, 0xb0a286, 0.5), 'rubble'), lod: 'mid' });
    }
  }
  // the gate in the north wall: oak posts, a ledged door half open
  {
    const g = Gd.gate, x = g.x, z = Gd.z0 - t / 2;
    for (const s of [-1, 1]) wb.box('stone', 0.22, 2.4, t + 0.1, x + s * (g.w / 2 + 0.05), gy(x, z) - 0.1, z, { color: tc(cope, 'stone'), lod: 'far' });
    wb.box('stone', g.w + 0.5, 0.3, t + 0.14, x, gy(x, z) + 2.3, z, { color: tc(cope, 'stone'), lod: 'far' });
    wb.box('timber', g.w - 0.06, 2.1, 0.06, x + g.w / 2 - 0.05 - Math.cos(1.2) * (g.w / 2), gy(x, z), z + Math.sin(1.2) * (g.w / 2), { ry: -1.2, color: 0x5e5040, lod: 'mid' });
  }
  // gravel walks with box edging, the circle round the dial
  {
    const gravel = soup(), gc = tc(0x8e826a, 'earth');
    const rect = (x0, z0, x1, z1) => {
      const nx = Math.max(1, Math.ceil((x1 - x0) / 1.2)), nz = Math.max(1, Math.ceil((z1 - z0) / 1.2));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const xa = x0 + ((x1 - x0) * i) / nx, xb = x0 + ((x1 - x0) * (i + 1)) / nx, za = z0 + ((z1 - z0) * j) / nz, zb = z0 + ((z1 - z0) * (j + 1)) / nz;
        const p = [[xa, za], [xb, za], [xb, zb], [xa, zb]].map(([x, z]) => [x, gy(x, z) + 0.018, z]);
        gravel.quad(...p, ...p.map(([x, , z]) => [x / 3, -z / 3]), ...p.map(([x, , z]) => mulc(gc, 0.92 + 0.12 * Math.sin(x * 1.7 + z * 2.3))), [0, 1, 0]);
      }
    };
    rect(Gd.x0 + 0.6, Gd.walk.z - 1, Gd.x1, Gd.walk.z + 1);
    rect(Gd.cross.x - 1, Gd.z0, Gd.cross.x + 1, Gd.walk.z - 1);
    rect(Gd.cross.x - 1, Gd.walk.z + 1, Gd.cross.x + 1, Gd.z1 - 0.4);
    rect(-29.4, -6.1, -19.0, -2.9); // between the herb and kitchen quarters
    for (const [x0, x1] of [[-29.4, -19.6]]) for (const [z0, z1] of [[-11.1, -10.2], [-8.6, -7.7]]) rect(x0, z0, x1, z1);
    for (const [x0, x1] of [[-26.6, -25.6], [-23.0, -22.0]]) rect(x0, -2.7, x1, 7.5);
    rect(-16.2, 0.6, -12.4, 1.6);
    wb.add('earth', gravel.geo(), {}, { lod: 'far' });
    // the dial's paved circle
    wb.add('stone', new THREE.CircleGeometry(Gd.dial.r, 28).rotateX(-PI / 2), { x: Gd.dial.x, y: gy(Gd.dial.x, Gd.dial.z) + 0.03, z: Gd.dial.z }, { color: tc(0xb8ae98, 'stone'), lod: 'far' });
    // the terrace's flags
    wb.box('stone', Gd.terrace.x1 - Gd.terrace.x0, 0.06, Gd.terrace.z1 - Gd.terrace.z0, (Gd.terrace.x0 + Gd.terrace.x1) / 2, gy(-8, 1.5) - 0.02, (Gd.terrace.z0 + Gd.terrace.z1) / 2, { color: tc(0xa8a090, 'stone'), lod: 'far' });
  }
  // box hedging: clipped, lumpy, round each bed and along the walks' open edges
  const hedge = (x0, z0, x1, z1, h = 0.34) => {
    const along = x1 - x0 > z1 - z0, len = along ? x1 - x0 : z1 - z0, n = Math.max(2, Math.ceil(len / 0.5));
    const g = boxGeo(along ? len : 0.3, h, along ? 0.3 : len, 0.8, along ? [n, 2, 2] : [2, 2, n]);
    const p = g.attributes.position, rr = chance(Math.abs(Math.floor((x0 + z0) * 100)) + 1);
    for (let i = 0; i < p.count; i++) { if (p.getY(i) > -h / 2 + 0.01) { p.setX(i, p.getX(i) * (along ? 1 : 1 + (rr() - 0.5) * 0.25)); p.setZ(i, p.getZ(i) * (along ? 1 + (rr() - 0.5) * 0.25 : 1)); p.setY(i, p.getY(i) + (rr() - 0.5) * 0.05); } }
    g.computeVertexNormals();
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    wb.add('leaf', g, { x: cx, y: gy(cx, cz) + h / 2, z: cz }, { color: tc(mixc2(0x3e5428, 0x34482a, rr()), 'l60leaf'), lod: 'mid' });
  };
  for (const b of BEDS) {
    const y = gy((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    // the bed: raised soil inside a board kerb, its box edging
    wb.box('earth', b.x1 - b.x0 - 0.3, 0.26, b.z1 - b.z0 - 0.3, (b.x0 + b.x1) / 2, y - 0.02, (b.z0 + b.z1) / 2, { color: tc(0x3a2c20, 'earth'), lod: 'far' });
    hedge(b.x0, b.z0, b.x1, b.z0 + 0.3); hedge(b.x0, b.z1 - 0.3, b.x1, b.z1);
    hedge(b.x0, b.z0 + 0.3, b.x0 + 0.3, b.z1 - 0.3); hedge(b.x1 - 0.3, b.z0 + 0.3, b.x1, b.z1 - 0.3);
  }
  // box hedges along the main walk either side, broken where the cross walk and the beds' paths meet it
  for (const [x0, x1] of [[-29.4, -19.1], [-16.9, -11.3]]) for (const s of [-1, 1]) hedge(x0, Gd.walk.z + s * 1.15 - 0.15, x1, Gd.walk.z + s * 1.15 + 0.15, 0.4);
  // yew cones at the dial's circle, clipped
  for (const [dx, dz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
    const x = Gd.dial.x + dx, z = Gd.dial.z + dz;
    wb.add('leaf', latheGeo([[0.45, 0], [0.5, 0.3], [0.4, 0.9], [0.22, 1.5], [0.04, 1.85], [0, 1.9]], 10, 0.8), { x, y: gy(x, z) - 0.02, z }, { color: tc(0x2a3c22, 'l60leaf'), lod: 'far' });
  }
  // the sundial: a turned baluster of stone on a step, the brass dial and its gnomon
  {
    const x = Gd.dial.x, z = Gd.dial.z, y = gy(x, z);
    wb.add('stone', latheGeo([[0.42, 0], [0.42, 0.12], [0.3, 0.14], [0.3, 0.2], [0.14, 0.26], [0.2, 0.5], [0.12, 0.8], [0.15, 0.92], [0.24, 0.98], [0.24, 1.06], [0, 1.06]], 16, 1), { x, y, z }, { color: tc(0xd0c6ae, 'stone'), lod: 'far' });
    wb.add('iron', new THREE.CylinderGeometry(0.2, 0.2, 0.012, 20), { x, y: y + 1.07, z }, { color: 0xb08a40, lod: 'mid' });
    wb.box('iron', 0.012, 0.1, 0.24, x, y + 1.08, z, { rx: -0.45, color: 0x9a7a38, lod: 'mid' });
  }
  // plants in the beds
  const herbs = [], greens = [], cabbage = [], flowers = [], glasses = [];
  for (const b of BEDS) {
    const y = gy((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) + 0.24;
    const area = (b.x1 - b.x0 - 0.7) * (b.z1 - b.z0 - 0.7);
    if (b.kind === 'herbs') {
      for (let x = b.x0 + 0.6; x < b.x1 - 0.4; x += 0.55) for (let z = b.z0 + 0.55; z < b.z1 - 0.4; z += 0.5) {
        const tone = Math.floor((x - b.x0) / 1.6) % 4;
        const hs = 0.2 + r() * 0.08;
        herbs.push({ x: x + (r() - 0.5) * 0.12, y, z: z + (r() - 0.5) * 0.1, sx: hs, sz: hs, sy: hs * (0.8 + r() * 0.5), ry: r() * 6, color: tc([0x5a7040, 0x6a7a58, 0x4a6038, 0x7a8a60][tone], 'l60leaf') });
        if (tone === 1 && r() < 0.6) flowers.push({ x, y: y + 0.24, z, s: 0.04 + r() * 0.025, color: tc(0x8a74b8, 'l60leaf') });
      }
    } else if (b.kind === 'kitchen') {
      for (let z = b.z0 + 0.6; z < b.z1 - 0.4; z += 0.6) for (let x = b.x0 + 0.55; x < b.x1 - 0.4; x += 0.6) {
        if (z < (b.z0 + b.z1) / 2) cabbage.push({ x, y: y + 0.08, z, s: 0.2 + r() * 0.07, ry: r() * 6, color: tc(mixc2(0x6a8a6a, 0x5a7a58, r()), 'l60leaf') });
        else greens.push({ x, y, z, sx: 0.45, sy: 0.4 + r() * 0.2, sz: 0.45, ry: r() * 3, color: lin(0xffffff, 0.85 + r() * 0.2) });
      }
    } else if (b.kind === 'glasses') {
      for (let z = b.z0 + 0.7; z < b.z1 - 0.5; z += 0.85) for (const x of [b.x0 + 0.75, b.x1 - 0.75]) {
        glasses.push({ x, y, z, s: 0.95 + r() * 0.1 });
        greens.push({ x, y, z, sx: 0.25, sy: 0.18, sz: 0.25, ry: r() * 3, color: lin(0xffffff, 1.0) });
      }
    } else {
      for (let i = 0; i < area * 5 * (low ? 0.5 : 1); i++) {
        const x = b.x0 + 0.45 + r() * (b.x1 - b.x0 - 0.9), z = b.z0 + 0.45 + r() * (b.z1 - b.z0 - 0.9);
        const fs = 0.16 + r() * 0.08;
        herbs.push({ x, y, z, sx: fs, sz: fs, sy: fs * (1 + r() * 0.6), ry: r() * 6, color: tc(mixc2(0x4a6a38, 0x5a7444, r()), 'l60leaf') });
        flowers.push({ x: x + (r() - 0.5) * 0.1, y: y + 0.14 + fs * 1.05, z, s: 0.03 + r() * 0.025, color: tc([0x8a70b8, 0xd07890, 0xe0b040, 0xf0ece0, 0xb03838][Math.floor(r() * 5)], 'l60leaf') });
      }
    }
  }
  many(wb, 'leaf', blob(1, 5, { sy: 0.9, rough: 0.35, detail: 1 }), herbs, { lod: 'mid' });
  many(wb, 'leaf', blob(1, 9, { sy: 0.75, rough: 0.2, detail: 1 }), cabbage, { lod: 'mid' });
  many(wb, 'leaf', blob(1, 3, { sy: 0.8, rough: 0.5 }), flowers, { lod: 'near' });
  many(wb, 'crop', clumpGeo(1, 1, CROP.green, 3, 0.4), greens, { lod: 'mid' });
  // a gardener's bell glasses over the seedlings: blown glass, a knob on top
  {
    const bell = latheGeo([[0.22, 0], [0.22, 0.16], [0.18, 0.3], [0.1, 0.38], [0.03, 0.4], [0.035, 0.44], [0, 0.46]], 14, 1);
    const uv = bell.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25 + uv.getX(i) * 0.002, 0.25 + uv.getY(i) * 0.002);
    many(wb, 'glass', bell, glasses.map((q) => ({ ...q, color: tc(0x7c8a80, 'glass') })), { lod: 'mid' });
  }
  // the grass: tufts on the plot under the mulberry and round the borders; weeds at the walls' feet
  {
    const tufts = [], weeds = [];
    for (let i = 0; i < 900 * K(low); i++) {
      const x = -16.4 + r() * 9.8, z = -13 + r() * 6.6;
      if (Math.hypot(x - Gd.mulberry.x, z - Gd.mulberry.z) < 0.6) continue;
      tufts.push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.5 + r() * 0.5, sy: 0.22 + r() * 0.25, sz: 0.5 + r() * 0.5, color: lin(0xffffff, 0.75 + r() * 0.35), green: r() < 0.6 });
    }
    for (const [x0, z0, x1, z1] of walls.slice(0, 4)) for (let i = 0; i < Math.hypot(x1 - x0, z1 - z0) * 1.4 * K(low); i++) {
      const tt = r(), along = x1 - x0 > z1 - z0, x = along ? x0 + (x1 - x0) * tt : (r() < 0.5 ? x0 - 0.15 : x1 + 0.15), z = along ? (r() < 0.5 ? z0 - 0.15 : z1 + 0.15) : z0 + (z1 - z0) * tt;
      weeds.push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.5 + r() * 0.4, sy: 0.3 + r() * 0.4, sz: 0.5 + r() * 0.4, color: lin(0xffffff, 0.8 + r() * 0.3), green: r() < 0.5 });
    }
    const all = [...tufts, ...weeds];
    many(wb, 'crop', clumpGeo(1, 1, CROP.grass, 3, 0.5), all.filter((q) => !q.green), { lod: 'mid' });
    many(wb, 'crop', clumpGeo(1, 1, CROP.green, 3, 0.5), all.filter((q) => q.green), { lod: 'mid' });
  }
  // the mulberry, old and leaning, and its bench; a walnut and elms over the walls in the neighbours' gardens
  leafyTree(wb, Gd.mulberry.x, gy(Gd.mulberry.x, Gd.mulberry.z), Gd.mulberry.z, 0.75, r, { trunk: 0x4a3e32, leaf: 0x3a5628, low, tall: 0.8 });
  wb.box('timber', 1.8, 0.07, 0.4, -11.6, 0.42, -10.9, { color: 0x6a5a48, lod: 'mid' });
  for (const x of [-12.3, -10.9]) wb.box('timber', 0.08, 0.42, 0.36, x, 0, -10.9, { color: 0x5a4a3a, lod: 'mid' });
  for (const [x, z, s] of [[-38, -4, 0.95], [-42, 12, 1.1], [-36, -24, 1.0], [-14, 22, 0.9], [-30, 20, 1.05], [-6, -28, 0.85], [-48, -12, 1.15], [-22, -30, 0.9]]) {
    leafyTree(wb, x, gy(x, z), z, s * 1.15, r, { trunk: 0x4a4036, leaf: mixc2(0x3a5428, 0x4a6030, r()), low, tall: 1.3 });
  }
  // espaliered pears on the west wall's face, an apricot fanned on the sunny north wall
  const fan = (x, z, nx, nz, w, h) => {
    const y = gy(x, z), tx = -nz, tz = nx;
    wb.rod('timber', [x, y, z], [x, y + 0.7, z], 0.05, { color: 0x4a3c30, lod: 'mid' });
    for (const [lvl, k] of [[0.7, 1], [1.25, 0.9], [1.8, 0.75], [2.3, 0.55]]) for (const s of [-1, 1]) {
      if (lvl > h) continue;
      wb.rod('timber', [x, y + lvl, z], [x + tx * s * w * k, y + lvl + 0.05, z + tz * s * w * k], 0.025, { color: 0x4a3c30, lod: 'mid' });
      for (let i = 0; i < 4; i++) {
        const u = (i + 0.5) / 4 * w * k;
        wb.add('leaf', blob(0.26, i + Math.floor(x * 7), { sx: 1.3, sy: 0.7, sz: 0.4, rough: 0.4 }), { x: x + tx * s * u + nx * 0.05, y: y + lvl + 0.08, z: z + tz * s * u + nz * 0.05 }, { color: tc(mixc2(0x4e6a34, 0x5e7a3e, r()), 'l60leaf'), lod: 'mid' });
      }
    }
    wb.rod('timber', [x, y + 0.7, z], [x, y + Math.min(h, 2.35), z], 0.035, { color: 0x4a3c30, lod: 'mid' });
  };
  for (const z of [-9.5, -1.0, 5.0]) fan(Gd.x0 + 0.12, z, 1, 0, 1.4, 2.4);
  fan(-24, Gd.z0 + 0.1, 0, 1, 1.6, 2.4);
  // bee boles in the sunny face of the north wall, a straw skep in each
  for (const x of [-15.4, -13.9, -12.4]) {
    const z = Gd.z0 + 0.02, y = gy(x, z) + 0.95;
    wb.box('glow', 0.62, 0.62, 0.02, x, y, z, { color: 0x1a140e, lod: 'mid' });
    wb.box('stone', 0.78, 0.08, 0.32, x, y - 0.05, z + 0.12, { color: tc(0xcfc4aa, 'stone'), lod: 'mid' });
    wb.add('reed', latheGeo([[0.22, 0], [0.24, 0.12], [0.22, 0.26], [0.15, 0.38], [0.06, 0.45], [0, 0.46]], 12, 0.5), { x, y: y + 0.03, z: z + 0.12 }, { color: 0xc8a870, lod: 'mid' });
  }
  // the arbour at the walk's west end: a trellised arch over a seat, a rose climbing it
  {
    const a = Gd.arbour, y = gy(a.x, a.z);
    for (const dz of [-1.2, 1.2]) for (const dx of [-0.6, 0.3]) wb.box('timber', 0.08, 2.3, 0.08, a.x + dx, y, a.z + dz, { color: 0x5a4c3c, lod: 'mid' });
    for (let i = 0; i <= 8; i++) { const ang = (i / 8) * PI; wb.box('timber', 0.95, 0.05, 0.05, a.x - 0.15, y + 2.25 + Math.sin(ang) * 0.4, a.z + Math.cos(ang) * 1.2, { color: 0x5a4c3c, lod: 'mid' }); }
    wb.box('timber', 0.45, 0.06, 2.0, a.x - 0.4, y + 0.45, a.z, { color: 0x6a5a48, lod: 'mid' });
    for (let i = 0; i < 14; i++) {
      const ang = r() * PI, dz = Math.cos(ang) * 1.2, h = 1.2 + Math.sin(ang) * 1.3;
      wb.add('leaf', blob(0.32, i, { sx: 1.2, sy: 0.9, sz: 1.1, rough: 0.4 }), { x: a.x - 0.15 + (r() - 0.5) * 0.9, y: y + h, z: a.z + dz }, { color: tc(mixc2(0x3e5a2a, 0x4a6634, r()), 'l60leaf'), lod: 'mid' });
      if (r() < 0.6) wb.add('leaf', blob(0.07, i, { rough: 0.3 }), { x: a.x - 0.15 + (r() - 0.5) * 0.9, y: y + h + 0.1, z: a.z + dz }, { color: tc(0xd86a7a, 'l60leaf'), lod: 'near' });
    }
  }
  // the table on the terrace with the prism: Newton's trick out of doors, a little spectrum on a card
  {
    const tb = Gd.table, y = gy(tb.x, tb.z);
    wb.box('timber', 0.8, 0.05, 1.1, tb.x, y + 0.74, tb.z, { color: 0x6a5440, lod: 'mid' });
    for (const [dx, dz] of [[-0.33, -0.48], [0.33, -0.48], [-0.33, 0.48], [0.33, 0.48]]) wb.add('timber', latheGeo([[0.035, 0], [0.04, 0.2], [0.03, 0.35], [0.045, 0.5], [0.03, 0.74]], 8, 1), { x: tb.x + dx, y, z: tb.z + dz }, { color: 0x5a4636, lod: 'mid' });
    wb.box('timber', 0.06, 0.08, 1.0, tb.x - 0.36, y + 0.12, tb.z, { color: 0x5a4636, lod: 'near' });
    // the prism on its little stand, the white card, the band of colours on it
    wb.box('timber', 0.12, 0.08, 0.06, tb.x - 0.15, y + 0.79, tb.z, { color: 0x4a3a2c, lod: 'near' });
    wb.add('glass', new THREE.CylinderGeometry(0.035, 0.035, 0.16, 3).rotateX(PI / 2), { x: tb.x - 0.15, y: y + 0.9, z: tb.z }, { lod: 'near' });
    wb.box('plaster', 0.02, 0.2, 0.26, tb.x + 0.32, y + 0.79, tb.z - 0.1, { color: tc(0xf0eadc, 'plaster'), lod: 'near' });
    {
      const s = soup(), cols = [0xc83020, 0xe07020, 0xe8d040, 0x50a040, 0x3060c0, 0x4030a0, 0x7030a0];
      for (let i = 0; i < cols.length; i++) {
        const y0 = 0.05 + i * 0.016, y1 = y0 + 0.016, c = lin(cols[i], 1.4);
        s.quad([0, y0, -0.03], [0, y0, 0.03], [0, y1, 0.03], [0, y1, -0.03], [0, 0], [0, 0], [0, 0], [0, 0], c, c, c, c, [-1, 0, 0]);
      }
      wb.add('glow', s.geo(), { x: tb.x + 0.309, y: y + 0.79, z: tb.z - 0.1 }, { lod: 'near' });
    }
    // a book open beside it, a stool
    wb.box('plaster', 0.3, 0.03, 0.22, tb.x + 0.05, y + 0.765, tb.z + 0.3, { ry: 0.2, color: tc(0xe8dcc0, 'plaster'), lod: 'near' });
    wb.box('timber', 0.36, 0.04, 0.36, tb.x - 0.8, y + 0.46, tb.z + 0.2, { color: 0x6a5440, lod: 'near' });
    for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) wb.box('timber', 0.04, 0.46, 0.04, tb.x - 0.8 + dx, y, tb.z + 0.2 + dz, { color: 0x5a4636, lod: 'near' });
  }
  // the well by the lab's stack: a round stone kerb, the windlass on its posts, the bucket; the woodpile
  {
    const w = Gd.well, y = gy(w.x, w.z);
    wb.add('rubble', latheGeo([[0.78, -0.2], [0.8, 0.75], [0.84, 0.8], [0.84, 0.9], [0.58, 0.9], [0.56, 0.0]], 20, 2.4), { x: w.x, y, z: w.z }, { color: tc(0xb8aa8c, 'rubble'), lod: 'far' });
    wb.add('water', new THREE.CircleGeometry(0.55, 16).rotateX(-PI / 2), { x: w.x, y: y + 0.25, z: w.z }, { lod: 'mid' });
    for (const s of [-1, 1]) wb.box('timber', 0.12, 1.75, 0.12, w.x + s * 0.72, y + 0.2, w.z, { color: 0x5a4a3a, lod: 'mid' });
    wb.add('timber', cylGeo(0.09, 0.09, 1.5, 10), { x: w.x, y: y + 1.65, z: w.z, rz: PI / 2 }, { color: 0x6a5a48, lod: 'mid' });
    wb.rod('timber', [w.x + 0.72, y + 1.65, w.z], [w.x + 1.05, y + 1.65, w.z], 0.03, { color: 0x4e4034, lod: 'mid' });
    wb.rod('timber', [w.x + 1.05, y + 1.65, w.z], [w.x + 1.05, y + 1.35, w.z - 0.1], 0.025, { color: 0x4e4034, lod: 'near' });
    wb.add('timber', latheGeo([[0.13, 0], [0.16, 0.3], [0, 0.3]], 10, 1), { x: w.x + 0.95, y: y + 0.9, z: w.z + 0.3 }, { color: 0x5e4c3a, lod: 'near' });
    const logs = [];
    for (let row = 0; row < 7; row++) for (let i = 0; i < 18; i++) logs.push({ x: 1.6 + i * 0.2 + (row % 2) * 0.1, y: gy(3, -11) + 0.08 + row * 0.17, z: -11.0, rx: PI / 2, ry: 0, rz: (r() - 0.5) * 0.1, s: 0.9 + r() * 0.25, color: mixc2(0x7a6248, 0x5a4634, r()) });
    many(wb, 'timber', cylGeo(0.085, 0.085, 1.1, 7), logs.filter((q) => q.x < 5.1), { lod: 'mid' });
    wb.box('tile', 4.0, 0.05, 1.4, 3.3, 1.5, -10.9, { rx: 0.35, color: tc(0x8a8274, 'l60tile'), lod: 'mid' });
  }
  // the water butt, watering pots, flowerpots on the terrace, the barrow and tools
  {
    const y = gy(-6.85, 6.3);
    wb.add('timber', latheGeo([[0.38, 0], [0.43, 0.45], [0.38, 0.92], [0, 0.92]], 14, 1), { x: -6.85, y, z: 6.3 }, { color: 0x5e4a38, lod: 'mid' });
    for (const yy of [0.12, 0.8]) wb.add('iron', new THREE.TorusGeometry(0.4, 0.012, 4, 20).rotateX(PI / 2), { x: -6.85, y: y + yy, z: 6.3 }, { color: 0x2a2826, lod: 'near' });
    wb.add('water', new THREE.CircleGeometry(0.36, 14).rotateX(-PI / 2), { x: -6.85, y: y + 0.88, z: 6.3 }, { lod: 'mid' });
    const pots = [];
    for (const [x, z] of [[-6.9, -1.6], [-6.9, -2.4], [-7.4, 3.6], [-10.9, -2.8], [-10.9, 5.8], [-6.9, 4.4]]) {
      pots.push({ x, y: gy(x, z), z, s: 0.9 + r() * 0.4, ry: r() * 6, color: mixc2(0xa86040, 0x8a5034, r()) });
      wb.add('leaf', blob(0.22, Math.floor(x * z), { sy: 1.1, rough: 0.45 }), { x, y: gy(x, z) + 0.38, z }, { color: tc(mixc2(0x4a6a34, 0x5a7a3a, r()), 'l60leaf'), lod: 'near' });
      if (r() < 0.6) wb.add('leaf', blob(0.06, 3, { rough: 0.3 }), { x: x + 0.08, y: gy(x, z) + 0.55, z }, { color: tc([0xd84040, 0xe8c040, 0xf0e8e0][Math.floor(r() * 3)], 'l60leaf'), lod: 'near' });
    }
    many(wb, 'clay', latheGeo([[0.12, 0], [0.17, 0.26], [0.18, 0.28], [0.16, 0.28], [0.15, 0.06], [0, 0.04]], 12, 0.6), pots, { lod: 'near' });
    // a watering pot of earthenware, its rose, by the herb beds
    wb.add('clay', latheGeo([[0, 0], [0.12, 0], [0.16, 0.14], [0.14, 0.32], [0.06, 0.38], [0.05, 0.42], [0, 0.42]], 12, 0.6), { x: -19.3, y: gy(-19.3, -9.4), z: -9.4 }, { color: 0x9a6a40, lod: 'near' });
    // the wheelbarrow, a spade stuck in the kitchen bed, a rake against the wall, a basket of weeds
    {
      const x = -26.1, z = 7.6, y = gy(x, z);
      wb.box('timber', 0.62, 0.32, 0.9, x, y + 0.3, z, { color: 0x6a5642, lod: 'near' });
      wb.add('timber', cylGeo(0.22, 0.22, 0.06, 10), { x, y: y + 0.22, z: z - 0.62, rz: PI / 2 }, { color: 0x5a4636, lod: 'near' });
      for (const s of [-1, 1]) wb.rod('timber', [x + s * 0.28, y + 0.42, z - 0.55], [x + s * 0.32, y + 0.55, z + 1.0], 0.025, { color: 0x5a4636, lod: 'near' });
      wb.add('reed', latheGeo(PROFILES.basket(1.1), 12, 0.5), { x: -17.5, y: gy(-17.5, 7.3), z: 7.3 }, { color: 0xb09868, lod: 'near' });
      wb.add('crop', clumpGeo(0.5, 0.25, CROP.green, 2, 0), { x: -17.5, y: gy(-17.5, 7.3) + 0.3, z: 7.3 }, { color: lin(0xffffff, 0.8), lod: 'near' });
    }
    wb.rod('timber', [-25.1, gy(-25, 1) + 0.25, 1.4], [-24.95, gy(-25, 1) + 1.3, 1.5], 0.018, { color: 0x6a5642, lod: 'near' });
    wb.box('iron', 0.2, 0.26, 0.02, -25.12, gy(-25, 1) + 0.02, 1.4, { color: 0x3a3632, lod: 'near' });
    wb.rod('timber', [-29.8, gy(-29.8, 7.5), 7.7], [-29.75, gy(-29.8, 7.5) + 1.6, 7.9], 0.018, { color: 0x6a5642, lod: 'near' });
  }
  // ivy on the garden walls, roses on the south wall
  {
    const wf = frame(wb, Gd.x0 + 0.01, 0, -PI / 2, 0);
    ivy(wb, wf, -8, gy(Gd.x0, 8), 0, 2.8, 2.4, r);
    ivy(wb, wf, 9.5, gy(Gd.x0, -9), 0, 2.0, 2.3, r);
    const sf = frame(wb, -20, Gd.z1 - 0.01, PI, 0);
    for (const x of [-4, 3, 8]) ivy(wb, sf, x, 0, 0, 2.2, 2.2, r);
    const lf = frame(wb, -10, LANE.z0 - 0.46, 0, 0);
    for (const x of [-12, 6]) ivy(wb, lf, x, gy(-10, -17.6), 0, 2.4, 2.6, r);
  }
}
const K = (low) => (low ? 0.45 : 1);

/** The lane north of the house: rutted, a gutter down one side, a handcart, a heap of timber, a ladder. */
function lane(ctx) {
  const { wb, gy } = ctx, r = chance(171);
  const s = soup(), c = tc(0x6a5e4c, 'earth');
  for (let x = LANE.x0; x < LANE.x1 + 0.5; x += 1.5) for (let j = 0; j < 4; j++) {
    const z0 = LANE.z0 + j * 0.75, z1 = z0 + 0.75, x1 = Math.min(LANE.x1 + 0.5, x + 1.5);
    const p = [[x, z0], [x1, z0], [x1, z1], [x, z1]].map(([xx, zz]) => [xx, gy(xx, zz) + 0.01 - (Math.abs(zz + 15.1) < 0.3 || Math.abs(zz + 16.0) < 0.3 ? 0.03 : 0), zz]);
    s.quad(...p, ...p.map(([xx, , zz]) => [xx / 3, -zz / 3]), ...p.map(([xx, , zz]) => mulc(c, 0.85 + 0.15 * Math.sin(xx * 0.9 + zz * 3.1) + (Math.abs(zz + 15.1) < 0.3 ? -0.15 : 0))), [0, 1, 0]);
  }
  wb.add('earth', s.geo(), {}, { lod: 'far' });
  // the neighbour's side on the lane: windows and a door let into it
  {
    const f = frame(wb, 9, LANE.z0 - 0.02, PI, 0); // its face toward the lane (+z); local x runs west
    for (const o of [{ x0: -3.6, x1: -2.4, y0: 1.0, y1: 2.2 }, { x0: 1.2, x1: 2.4, y0: 1.0, y1: 2.2 }, { x0: -3.0, x1: -1.7, y0: 4.0, y1: 5.3 }, { x0: 1.5, x1: 2.8, y0: 4.0, y1: 5.3 }]) casement(f, o, -0.22, r, { rev: 0.22, hood: true, stone: true });
    doorway(f, { x0: -0.6, x1: 0.4, y0: gy(9, -16.9), y1: gy(9, -16.9) + 2.1 }, -0.24, r, { rev: 0.22 });
  }
  {
    const tufts = [];
    for (let i = 0; i < 160; i++) {
      const x = LANE.x0 + r() * (LANE.x1 - LANE.x0), z = r() < 0.5 ? LANE.z0 + 0.15 + r() * 0.25 : LANE.z1 - 0.15 - r() * 0.25;
      tufts.push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.4 + r() * 0.4, sy: 0.25 + r() * 0.35, sz: 0.4 + r() * 0.4, color: lin(0xffffff, 0.8 + r() * 0.3) });
    }
    many(wb, 'crop', clumpGeo(1, 1, CROP.grass, 3, 0.5), tufts.filter((q, i) => i % 2), { lod: 'mid' });
    many(wb, 'crop', clumpGeo(1, 1, CROP.green, 3, 0.5), tufts.filter((q, i) => !(i % 2)), { lod: 'mid' });
  }
  // the handcart, tipped on its legs; a ladder against the lane wall; a heap of poles
  const x = -3, z = -16.4, y = gy(x, z);
  wb.box('timber', 1.3, 0.3, 0.8, x, y + 0.45, z, { rz: 0.12, color: 0x6a5642, lod: 'near' });
  wb.add('timber', cylGeo(0.42, 0.42, 0.06, 12), { x: x + 0.2, y: y + 0.42, z: z - 0.45, rx: PI / 2 }, { color: 0x5a4636, lod: 'near' });
  for (const s2 of [-1, 1]) wb.rod('timber', [x - 0.6, y + 0.5, z + s2 * 0.3], [x - 1.5, y + 0.1, z + s2 * 0.3], 0.03, { color: 0x5a4636, lod: 'near' });
  for (const s2 of [-1, 1]) wb.rod('timber', [-9 + s2 * 0.22, gy(-9, -16.7), -16.6], [-9 + s2 * 0.22, gy(-9, -16.7) + 3.0, -16.92], 0.03, { color: 0x6a5642, lod: 'near' });
  for (let i = 0; i < 9; i++) wb.rod('timber', [-9.22, gy(-9, -16.7) + 0.3 + i * 0.3, -16.63 - i * 0.03], [-8.78, gy(-9, -16.7) + 0.3 + i * 0.3, -16.63 - i * 0.03], 0.016, { color: 0x6a5642, lod: 'near' });
  for (let i = 0; i < 6; i++) wb.rod('timber', [-20 + r() * 0.3, gy(-20, -16.6) + 0.06 + (i % 3) * 0.1, -16.6 + Math.floor(i / 3) * 0.12], [-16 + r() * 0.3, gy(-16, -16.6) + 0.06 + (i % 3) * 0.1, -16.62 + Math.floor(i / 3) * 0.12], 0.05, { color: mixc2(0x6a5642, 0x5a4636, r()), lod: 'near' });
}

/** The inn: plastered and limewashed, eaves to the street with dormers, a carriage arch with its gates shut, the sign of the Mitre, a bench, the trough and the mounting block. */
function inn(ctx, lot) {
  const { wb, gy, low, signs } = ctx, F = lotFrame(lot), r = chance(lot.seed);
  const W = F.len, hw = W / 2, D = lot.depth;
  const base = Math.min(gy(F.a[0], F.a[1]), gy(F.b[0], F.b[1])) - 0.03;
  const f = frame(wb, F.ox, F.oz, F.ry, base);
  const Ys = [0, 3.3, 6.0, 8.6], wash = 0xd8b890, oak = 0x5e5040;
  const archX = INN.arch.z - F.oz; // local x runs south on the west side
  for (let k = 0; k < 3; k++) {
    const y0 = k ? Ys[k] : -0.4, y1 = Ys[k + 1], list = [];
    if (k === 0) {
      list.push({ x0: archX - INN.arch.w / 2, x1: archX + INN.arch.w / 2, y0: -0.4, y1: INN.arch.h, arch: true });
      list.push({ x0: -hw + 1.2, x1: -hw + 2.3, y0: 0, y1: 2.15, door: true });
      for (const x of [hw - 4.2, hw - 1.6]) list.push({ x0: x - 0.85, x1: x + 0.85, y0: 0.9, y1: 2.3 });
    } else for (const x of [-hw + 1.6, -2.6, 0.3, hw - 3.8, hw - 1.4]) list.push({ x0: x - 0.7, x1: x + 0.7, y0: y0 + 0.75, y1: y0 + 2.0 });
    f.add('plaster', wallGeo(-hw, hw, y0, y1, 0, list, { rev: k === 0 ? 0.6 : 0.24, tile: 3, colour: weathering(tc(wash, 'plaster'), { x0: -hw, x1: hw, y1, openings: list, foot: (lx) => { const [x, z] = f.toWorld(lx, 0); return gy(x, z) - base; }, seed: 61 + k }) }), 0, 0, 0, { lod: 'far' });
    for (const o of list) {
      if (o.arch) {
        // the gates, shut, a wicket in one; the beam over, the posts
        for (const s of [-1, 1]) f.box('timber', INN.arch.w / 2 - 0.05, INN.arch.h - 0.1, 0.1, archX + s * (INN.arch.w / 4), 0, 0.55, { color: 0x4e3e30, lod: 'far' });
        f.box('timber', INN.arch.w + 0.3, 0.3, 0.3, archX, INN.arch.h, -0.02, { color: oak, lod: 'far' });
        for (const s of [-1, 1]) f.box('timber', 0.25, INN.arch.h, 0.3, archX + s * (INN.arch.w / 2 + 0.1), 0, -0.02, { color: oak, lod: 'far' });
        for (const yy of [0.5, 1.8, 3.1]) f.box('timber', INN.arch.w - 0.2, 0.12, 0.05, archX, yy, 0.48, { color: 0x3e3226, lod: 'mid' });
        f.box('stone', 0.4, 0.6, 0.4, archX - INN.arch.w / 2 + 0.25, 0, -0.1, { color: tc(0xbcb29a, 'stone'), lod: 'mid' }); // a wheel guard
        continue;
      }
      if (o.door) { doorway(f, o, 0, r, { rev: 0.24, open: 0.6, hood: true, lod: 'mid' }); continue; }
      casement(f, o, 0, r, { rev: 0.24, open: r() < 0.3, low });
    }
    if (k) {
      f.box('timber', W, 0.2, 0.1, 0, y0 - 0.1, -0.05, { color: oak, lod: 'far' });
    }
    for (const s of [-1, 1]) f.box('rubble', 0.3, y1 - y0, D - 0.3, s * (hw - 0.16), y0, D / 2, { color: tc(0xb8ac90, 'rubble'), lod: 'far' });
  }
  f.box('plaster', W - 0.6, Ys[3] + 0.4, 0.3, 0, -0.4, D - 0.15, { color: tc(wash, 'plaster'), lod: 'far' });
  const g = f.at(0, 0, 0, PI / 2), half = D / 2;
  const { yR } = gableRoof(g, { xm: -D / 2, half, zA: -hw, zB: hw, yE: Ys[3], pitch: 0.82, over: 0.42, verge: 0, col: 0x9a6a52, seed: 88, barge: 'none', low });
  for (const x of [-hw + 2.4, 0, hw - 2.4]) dormer(f, x, 0.3, Ys[3], 0.82, r, { col: ['plaster', wash], tileCol: 0x9a6a52, kind: 'render', low });
  f.box('timber', W, 0.2, 0.22, 0, Ys[3] - 0.12, -0.1, { color: oak, lod: 'far' });
  for (const s of [-1, 1]) { const [x, z] = f.toWorld(s * (hw - 0.6), D / 2); chimney(wb, x, z, base + Ys[3] - 1, base + yR + 1.2, F.ry, r, { key: 'brick', col: 0x84462e, shafts: 2, w: 1.1, d: 0.65 }); }
  // the sign of the Mitre on a great bracket, a bench by the door
  hangSign(f, -hw + 1.75, Ys[1] + 0.2, 0, signs, SIGNS.mitre, r);
  f.box('timber', 1.6, 0.07, 0.36, -hw + 4.6, 0.45, -0.25, { color: 0x6a5642, lod: 'mid' });
  for (const x of [-hw + 4.0, -hw + 5.2]) f.box('timber', 0.08, 0.45, 0.3, x, 0, -0.25, { color: 0x5a4636, lod: 'mid' });
  // the trough (stone, full) and the mounting block
  {
    const T = INN.trough, y = gy(T.x, T.z);
    wb.box('stone', 0.7, 0.72, 1.8, T.x, y - 0.05, T.z, { color: tc(0xb4aa94, 'stone'), lod: 'far' });
    wb.add('water', new THREE.PlaneGeometry(0.5, 1.6).rotateX(-PI / 2), { x: T.x, y: y + 0.6, z: T.z }, { lod: 'mid' });
    const Mb = INN.block, ym = gy(Mb.x, Mb.z);
    for (let i = 0; i < 3; i++) wb.box('stone', 0.8, 0.2 * (3 - i), 0.3, Mb.x, ym - 0.02, Mb.z - 0.3 + i * 0.3, { color: tc(0xbcb29a, 'stone'), lod: 'mid' });
  }
  void low;
}

/** The college across the street: ashlar, two storeys, battlemented, a row of stone gables, its gate tower with oriel, niche and pinnacles. */
function college(ctx) {
  const { wb, gy, low } = ctx, C = COLLEGE, F = lotFrame(C), r = chance(1610);
  const W = F.len, hw = W / 2, D = C.depth;
  const base = Math.min(gy(F.a[0], F.a[1]), gy(F.b[0], F.b[1])) - 0.05;
  const f = frame(wb, F.ox, F.oz, F.ry, base);
  const ash = 0xcfc4a8, dress = 0xd8ceb6;
  const gx = -(C.gate.z - F.oz); // the east side's local x runs north
  const Ys = [0, 4.2, 8.4];
  const tw = C.gate.w, tx0 = gx - tw / 2, tx1 = gx + tw / 2;
  for (let k = 0; k < 2; k++) {
    const y0 = k ? Ys[k] : -0.4, y1 = Ys[k + 1], list = [];
    for (let x = -hw + 2.2; x < hw - 1.5; x += 3.6) {
      if (x > tx0 - 1.6 && x < tx1 + 1.6) continue;
      list.push({ x0: x - 0.85, x1: x + 0.85, y0: (k ? y0 : 0) + 1.2, y1: (k ? y0 : 0) + 3.0 });
    }
    f.add('stone', wallGeo(-hw, hw, y0, y1, 0, list, { rev: 0.3, tile: 3, colour: weathering(tc(ash, 'stone'), { x0: -hw, x1: hw, y1, openings: list, foot: () => 0, seed: 71 + k, green: 0.5 }) }), 0, 0, 0, { lod: 'far' });
    for (const o of list) casement(f, o, 0, r, { stone: true, hood: true, lights: 3, rev: 0.3, stoneCol: dress, low });
    f.box('stone', W, 0.18, 0.12, 0, y1 - 0.2, -0.06, { color: tc(dress, 'stone'), lod: 'far' });
  }
  // the parapet and its battlements; stone gables rising above it with ball finials
  f.box('stone', W, 0.9, 0.4, 0, Ys[2], 0.15, { color: tc(ash, 'stone'), lod: 'far' });
  for (let x = -hw + 0.4; x < hw - 0.3; x += 1.1) f.box('stone', 0.55, 0.5, 0.42, x, Ys[2] + 0.9, 0.15, { color: tc(ash, 'stone'), lod: 'far' });
  for (const x of [-hw + 4, -hw + 9.5, hw - 9.5, hw - 4]) {
    const k = Math.tan(0.95), w = 4.2, apex = Ys[2] + 0.9 + (w / 2) * k, o = [{ x0: x - 0.5, x1: x + 0.5, y0: Ys[2] + 1.3, y1: Ys[2] + 2.5 }];
    f.add('stone', wallGeo(x - w / 2, x + w / 2, Ys[2], apex, 0.05, o, { rev: 0.25, tile: 3, colour: () => tc(ash, 'stone'), taper: { xm: x, top: apex, k }, step: 0.7 }), 0, 0, 0, { lod: 'far' });
    casement(f, o[0], 0.05, r, { stone: true, hood: true, lights: 2, rev: 0.25, stoneCol: dress, low });
    f.add('stone', new THREE.SphereGeometry(0.22, 10, 8), x, apex + 0.3, 0.05, { color: tc(dress, 'stone'), lod: 'mid' });
    const gf = f.at(x, 0.05, 0);
    gableRoof(gf, { xm: 0, half: w / 2, zA: 0.2, zB: 3.5, yE: Ys[2] + 0.9, pitch: 0.95, over: 0, verge: 0, col: 0x8a8476, seed: Math.floor(x), barge: 'none', low });
  }
  // the main roof behind the parapet, stone slates
  const g = f.at(0, 0, 0, PI / 2);
  gableRoof(g, { xm: -D / 2, half: D / 2 - 0.3, zA: -hw, zB: hw, yE: Ys[2] + 0.4, pitch: 0.85, over: 0, verge: 0, col: 0x8a8476, seed: 99, barge: 'none', low });
  for (const x of [-hw + 6.5, hw - 6.5]) { const [wx, wz] = f.toWorld(x, D / 2); chimney(wb, wx, wz, base + 11, base + 14.6, F.ry, r, { key: 'stone', col: 0xc8bea4, w: 1.4, d: 0.8, shafts: 2 }); }
  // the gate tower: projecting, four storeys, the gateway with its gates, an oriel, a niche, battlements and pinnacles
  {
    const T = C.gate, tz = -0.7, yTop = T.h, arch = { x0: gx - T.arch / 2, x1: gx + T.arch / 2, y0: -0.4, y1: 4.6 };
    const ori = { x0: gx - 1.5, x1: gx + 1.5, y0: 6.0, y1: 10.6 };
    const list = [arch, { x0: gx - 0.9, x1: gx + 0.9, y0: 14.2, y1: 16.0 }];
    f.add('stone', wallGeo(tx0, tx1, -0.4, yTop, tz, list, { rev: 0.7, tile: 3, colour: weathering(tc(dress, 'stone'), { x0: tx0, x1: tx1, y1: yTop, openings: list, foot: () => 0, seed: 81 }) }), 0, 0, 0, { lod: 'far' });
    for (const s of [-1, 1]) f.box('stone', 0.75, yTop, 0.75, s < 0 ? tx0 + 0.37 : tx1 - 0.37, -0.4, tz - 0.02, { color: tc(ash, 'stone'), lod: 'far' }); // the angle buttresses
    for (const s of [-1, 1]) f.box('stone', 0.6, yTop + 0.4, 1.4, s < 0 ? tx0 + 0.3 : tx1 - 0.3, -0.4, tz + 0.7, { color: tc(ash, 'stone'), lod: 'far' });
    // the gateway's arch: a four-centred head of voussoirs, the oak gates shut, a wicket
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * PI, xx = gx - Math.cos(a) * (T.arch / 2 + 0.2), yy = 3.9 + Math.sin(a) * 0.9;
      f.box('stone', 0.5, 0.4, 0.2, xx, yy - 0.2, tz - 0.05, { color: tc(dress, 'stone'), rz: (a - PI / 2) * 0.8, lod: 'mid' });
    }
    f.box('stone', T.arch, 0.75, 0.6, gx, 3.85, tz + 0.35, { color: tc(ash, 'stone'), lod: 'far' });
    for (const s of [-1, 1]) f.box('timber', T.arch / 2 - 0.04, 3.85, 0.12, gx + s * (T.arch / 4), 0, tz + 0.62, { color: 0x4a3828, lod: 'far' });
    for (let y = 0.4; y < 3.8; y += 0.55) f.box('iron', T.arch - 0.1, 0.03, 0.02, gx, y, tz + 0.555, { color: 0x1e1e1c, lod: 'near' });
    f.box('timber', 0.75, 1.75, 0.02, gx + 0.7, 0.05, tz + 0.55, { color: 0x3e3022, lod: 'mid' });
    // the oriel over the gate: a canted bay on a corbel, two tiers of lights
    {
      const oz = tz - 0.75, ow = 3.0;
      f.box('stone', ow, 0.4, 0.8, gx, ori.y0 - 0.4, tz - 0.38, { color: tc(dress, 'stone'), lod: 'far' });
      for (let i = 0; i < 4; i++) f.box('stone', ow - i * 0.5, 0.3, 0.75 - i * 0.16, gx, ori.y0 - 0.7 - i * 0.3, tz - 0.36 + i * 0.08, { color: tc(dress, 'stone'), lod: 'far' });
      for (const [ya, yb] of [[ori.y0 + 0.1, ori.y0 + 1.9], [ori.y0 + 2.4, ori.y1 - 0.2]]) {
        for (let i = 0; i < 4; i++) f.add('glass', planeGeo(0.62, yb - ya, 0.5), gx - ow / 2 + 0.38 + i * 0.75, (ya + yb) / 2, oz + 0.05, { lod: 'far' });
        f.box('stone', ow, 0.18, 0.12, gx, yb, oz, { color: tc(dress, 'stone'), lod: 'mid' });
      }
      for (let i = 0; i <= 4; i++) f.box('stone', 0.12, ori.y1 - ori.y0, 0.14, gx - ow / 2 + i * 0.75, ori.y0, oz, { color: tc(dress, 'stone'), lod: 'mid' });
      for (const s of [-1, 1]) f.box('stone', 0.12, ori.y1 - ori.y0, 0.78, gx + s * ow / 2, ori.y0, tz - 0.36, { color: tc(dress, 'stone'), lod: 'far' });
      f.box('stone', ow + 0.3, 0.3, 0.9, gx, ori.y1, tz - 0.4, { color: tc(dress, 'stone'), lod: 'far' });
      for (let i = 0; i < 5; i++) f.box('stone', 0.3, 0.3, 0.2, gx - ow / 2 + i * 0.75, ori.y1 + 0.3, oz - 0.05, { color: tc(dress, 'stone'), lod: 'mid' });
    }
    // a niche with a figure above the oriel; the top window; the battlements and the pinnacles
    f.box('glow', 0.8, 1.7, 0.02, gx, 11.6, tz - 0.01, { color: 0x3a3428, lod: 'mid' });
    f.add('stone', latheGeo([[0.22, 0], [0.24, 0.6], [0.2, 1.1], [0.16, 1.25], [0.1, 1.32], [0.12, 1.45], [0.1, 1.55], [0, 1.58]], 10, 1), gx, 11.65, tz + 0.05, { color: tc(0xbcb29a, 'stone'), lod: 'mid' });
    casement(f, list[1], tz, r, { stone: true, hood: true, lights: 2, rev: 0.4, stoneCol: dress, low });
    for (const yy of [5.6, 13.2]) f.box('stone', tw, 0.2, 0.14, gx, yy, tz - 0.07, { color: tc(dress, 'stone'), lod: 'far' });
    f.box('stone', tw + 0.3, 0.5, 6.0, gx, yTop, tz + 3.0, { color: tc(ash, 'stone'), lod: 'far' });
    for (let x = tx0 + 0.3; x < tx1; x += 0.9) f.box('stone', 0.5, 0.6, 0.4, x, yTop + 0.5, tz + 0.15, { color: tc(ash, 'stone'), lod: 'far' });
    for (const s of [-1, 1]) {
      const px = s < 0 ? tx0 + 0.37 : tx1 - 0.37;
      f.add('stone', latheGeo([[0.38, 0], [0.38, 1.3], [0.44, 1.4], [0.3, 1.45], [0.25, 2.6], [0.02, 3.6], [0, 3.6]], 8, 1), px, yTop, tz - 0.02, { color: tc(dress, 'stone'), lod: 'far' });
      f.add('stone', new THREE.SphereGeometry(0.14, 8, 6), px, yTop + 3.65, tz - 0.02, { color: tc(dress, 'stone'), lod: 'mid' });
    }
    // the tower's own roof, low behind the battlements, and the depth of the tower behind the range
    f.box('stone', tw, yTop - 8.4, D - 0.5, gx, 8.4, D / 2, { color: tc(ash, 'stone'), lod: 'far' });
  }
}

/** The market at the north end (trestle stalls under awnings, produce, baskets, a cart unharnessed) and the paviors at the south (a barrier, heaps of cobbles and sand, rammers). */
function marketAndPaviors(ctx) {
  const { wb, gy } = ctx, r = chance(1664);
  const ry = -Math.atan(streetDX(MARKET.z));
  const awn = [0xd8ccb0, 0xb8806a, 0xc8b890, 0x8a9a7a, 0xd0c4a0];
  const produce = [], baskets = [], cheeses = [];
  for (let k = -2; k <= 2; k++) {
    const x = streetX(MARKET.z) + k * 3.9, z = MARKET.z, y = gy(x, z), f = frame(wb, x, z, ry, y);
    f.box('timber', 3.0, 0.06, 1.3, 0, 0.88, 0, { color: 0x6a5642, lod: 'mid' });
    for (const [dx, dz] of [[-1.35, -0.55], [1.35, -0.55], [-1.35, 0.55], [1.35, 0.55]]) f.box('timber', 0.08, 0.88, 0.08, dx, 0, dz, { color: 0x5a4636, lod: 'mid' });
    for (const [dx, dz] of [[-1.45, -0.75], [1.45, -0.75], [-1.45, 0.75], [1.45, 0.75]]) f.box('timber', 0.06, 2.3 - (dz < 0 ? 0.25 : 0), 0.06, dx, 0, dz, { color: 0x5a4636, lod: 'mid' });
    f.add('plaster', boxGeo(3.2, 0.03, 1.9, 3, [4, 1, 2]), 0, 2.2, 0, { rx: -0.15, color: tc(awn[k + 2], 'plaster'), lod: 'mid' });
    for (let i = 0; i < 8; i++) {
      const [wx, wz] = f.toWorld(-1.2 + i * 0.34, (r() - 0.5) * 0.6);
      if (k % 2) produce.push({ x: wx, y: y + 0.97, z: wz, s: 0.08 + r() * 0.03, color: [0xa83a28, 0xc87a30, 0x8aa040, 0x6a3a6a][Math.floor(r() * 4)] });
      else if (i % 3 === 0) cheeses.push({ x: wx, y: y + 0.94, z: wz, s: 1, ry: r() * 3, color: 0xd8b860 });
      else produce.push({ x: wx, y: y + 0.97, z: wz, s: 0.11, color: [0x6a8a4a, 0xa8a050, 0xc84a30][Math.floor(r() * 3)] });
    }
    for (let i = 0; i < 2; i++) { const [wx, wz] = f.toWorld(-1.1 + i * 2.2, -0.9); baskets.push({ x: wx, y: gy(wx, wz), z: wz, s: 1 + r() * 0.2, ry: r() * 6, color: mixc2(0xc0a070, 0x9a8458, r()) }); }
  }
  // produce: apples, pears, turnips heaped on the boards, cheeses, baskets beneath
  for (const p of produce) for (let j = 0; j < 4; j++) produce.length < 400 && j && produce.push({ ...p, x: p.x + (r() - 0.5) * 0.2, z: p.z + (r() - 0.5) * 0.2, y: p.y + 0.06 });
  many(wb, 'clay', blob(1, 4, { rough: 0.15, detail: 1 }), produce, { lod: 'near' });
  many(wb, 'clay', cylGeo(0.14, 0.14, 0.1, 12), cheeses, { lod: 'near' });
  many(wb, 'reed', latheGeo(PROFILES.basket(1.2), 12, 0.5), baskets, { lod: 'near' });
  // beyond the stalls, a carrier's cart unharnessed, its shafts down
  {
    const x = streetX(-90) - 2, z = -90.5, y = gy(x, z);
    wb.box('timber', 1.4, 0.45, 2.4, x, y + 0.75, z, { rx: 0.18, color: 0x6a5642, lod: 'mid' });
    for (const s of [-1, 1]) wb.add('timber', cylGeo(0.65, 0.65, 0.08, 14), { x: x + s * 0.8, y: y + 0.65, z: z + 0.3, rz: PI / 2 }, { color: 0x5a4636, lod: 'mid' });
    for (const s of [-1, 1]) wb.rod('timber', [x + s * 0.5, y + 0.95, z - 1.1], [x + s * 0.5, y + 0.05, z - 3.2], 0.05, { color: 0x5a4636, lod: 'mid' });
  }
  // the paviors: a barrier of trestles and a rail, heaps of cobbles and sand, a rammer, the setts being laid
  {
    const z = BARRIER.z, x0 = streetX(z) - 7.2, x1 = streetX(z) + 7.2;
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const s of [-1, 1]) wb.rod('timber', [x - 0.4 * s, gy(x, z), z], [x, gy(x, z) + 1.0, z], 0.04, { color: 0x6a5642, lod: 'mid' });
    wb.rod('timber', [x0, gy(x0, z) + 0.98, z], [x1, gy(x1, z) + 0.98, z], 0.05, { color: 0x8a6a4a, lod: 'mid' });
    const hx = streetX(z) + 3.5, hz = z + 1.6;
    wb.add('earth', heapGeo(1.2, 0.7, 0.9, 5, 1), { x: hx, y: gy(hx, hz), z: hz }, { color: tc(0x7a7262, 'earth'), lod: 'mid' });
    const cobbles = [];
    heapLumpsLocal(cobbles, hx, hz, 1.1, 0.68, 0.85, 120, r, gy(hx, hz));
    many(wb, 'rubble', blob(0.09, 2, { rough: 0.2 }), cobbles, { lod: 'near' });
    wb.add('earth', heapGeo(1.4, 0.55, 1.1, 9, 1), { x: streetX(z) - 3.5, y: gy(streetX(z) - 3.5, z + 2.2), z: z + 2.2 }, { color: tc(0xb8a478, 'earth'), lod: 'mid' });
    // the bare bed where the cobbles are up, and a rammer leaning on the barrier
    wb.add('earth', new THREE.PlaneGeometry(9, 3.2).rotateX(-PI / 2), { x: streetX(z - 2.6), y: gy(streetX(z - 2.6), z - 2.6) + 0.025, z: z - 2.6 }, { color: tc(0x8a7a5e, 'earth'), lod: 'mid' });
    wb.rod('timber', [x0 + 1.5, gy(x0, z) + 0.1, z - 0.3], [x0 + 1.6, gy(x0, z) + 1.3, z - 0.1], 0.03, { color: 0x6a5642, lod: 'near' });
    wb.add('timber', cylGeo(0.09, 0.11, 0.35, 8), { x: x0 + 1.5, y: gy(x0, z) + 0.17, z: z - 0.3 }, { color: 0x5a4636, lod: 'near' });
  }
}
function heapLumpsLocal(list, x, z, rx, h, rz, n, r, y0) {
  for (let i = 0; i < n; i++) {
    const a = r() * PI * 2, rr = Math.sqrt(r()), top = Math.sqrt(Math.max(0, 1 - rr * rr)) ** 0.8;
    list.push({ x: x + Math.cos(a) * rr * rx, y: y0 + top * h * 0.95, z: z + Math.sin(a) * rr * rz, rx: r() * 3, ry: r() * 3, s: 0.7 + r() * 0.7, color: tc(mixc2(0x8a8478, 0x6e665a, r()), 'rubble') });
  }
}

/**
 * Beyond the street: the town's roofs behind the fronts (rough masses with their stacks and a few
 * trees), the church at the end of the view up the street with its spire and pinnacles, a great
 * college tower far down it, and the hills round Oxford in the haze (Headington and Shotover east,
 * Cumnor and Wytham west).
 */
function farScenery(ctx, room) {
  const { wb, gy, low } = ctx, r = chance(1600);
  // the roofs of the town behind the street's fronts, and its trees
  const blocks = [];
  const add = (x, z, w, d, h, ry) => blocks.push({ x, z, w, d, h, ry });
  for (let z = -150; z < 120; z += 9 + r() * 5) {
    for (const s of [-1, 1]) {
      const zz = z + r() * 4;
      if (s < 0 && zz > -24 && zz < 30) continue; // Boyle's garden and the inn's yard
      const x = streetX(zz) + s * (24 + r() * 14);
      add(x, zz, 7 + r() * 5, 9 + r() * 4, 5 + r() * 5, (r() - 0.5) * 0.3 + Math.atan(streetDX(zz)));
      if (r() < 0.6) add(streetX(zz) + s * (44 + r() * 30), zz + r() * 6, 8 + r() * 6, 8 + r() * 5, 5 + r() * 6, (r() - 0.5) * 0.6);
    }
  }
  // a big house across the street's far end, where it turns, closing the view down it
  add(streetX(158), 163, 30, 9, 11, Math.atan(streetDX(158)));
  // behind Boyle's garden wall to the west, and south over the inn's yard
  for (const [x, z] of [[-40, -2], [-44, 10], [-40, 26], [-22, 30], [-6, 32], [-50, -20], [-34, -32], [-12, -36]]) add(x, z, 8 + r() * 4, 7 + r() * 3, 5 + r() * 3, (r() - 0.5) * 0.4);
  for (const b of blocks) {
    const y = gy(b.x, b.z) - 0.3, f = frame(wb, b.x, b.z, b.ry, y);
    const col = PLASTER[Math.floor(r() * PLASTER.length)], stoneW = r() < 0.4;
    f.box(stoneW ? 'rubble' : 'plaster', b.w, b.h, b.d, 0, 0, 0, { color: tc(stoneW ? 0xc0b294 : col, stoneW ? 'rubble' : 'plaster'), lod: 'far' });
    const g = f.at(0, -b.d / 2, 0);
    gableRoof(g, { xm: 0, half: b.w / 2, zA: 0, zB: b.d, yE: b.h, pitch: 0.92, over: 0.2, verge: 0.2, col: r() < 0.7 ? mixc2(0x9a9282, 0x7e776a, r()) : 0x9a6450, seed: Math.floor(b.x * 7 + b.z), barge: 'none', low: true, lod: 'far', moss: 0.4 });
    if (r() < 0.7) chimney(wb, b.x + (r() - 0.5) * b.w * 0.5, b.z, y + b.h, y + b.h + (b.w / 2) * 1.2 + 1, b.ry, r, { key: 'brick', col: 0x84462e, w: 0.9, d: 0.6 });
    // the gable ends, and dark windows on each face
    const kk = Math.tan(0.92), key = stoneW ? 'rubble' : 'plaster', wc = tc(stoneW ? 0xc0b294 : col, key);
    for (const s of [-1, 1]) {
      f.at(0, s * b.d / 2, 0, s < 0 ? 0 : PI).add(key, wallGeo(-b.w / 2, b.w / 2, b.h - 0.02, b.h + (b.w / 2) * kk * 0.98, 0, [], { tile: 3, colour: () => wc, taper: { xm: 0, top: b.h + (b.w / 2) * kk * 0.98, k: kk }, step: 3, streaks: false }), 0, 0, 0, { lod: 'far' });
      for (let k = 0; k < Math.floor(b.w / 2.4); k++) for (let fl = 0; fl < Math.floor(b.h / 2.8); fl++) if (r() < 0.8) f.add('glass', planeGeo(0.8, 1.0, 0.5, s > 0), -b.w / 2 + 1.2 + k * 2.4, 1.6 + fl * 2.8, s * (b.d / 2 + 0.01), { lod: 'far' });
    }
  }
  for (let i = 0; i < (low ? 14 : 30); i++) {
    const side = r() < 0.5 ? -1 : 1, z = -140 + r() * 250, x = streetX(z) + side * (32 + r() * 50);
    if (x < 0 && z > -30 && z < 20) continue;
    leafyTree(wb, x, gy(x, z), z, 0.9 + r() * 0.5, r, { trunk: 0x4a4036, leaf: mixc2(0x3a5428, 0x4a6030, r()), low: true, tall: 1.3 });
  }
  // the church up the street: its tower and spire with pinnacles, its nave and aisle roofs
  {
    const C = CHURCH, y = gy(C.x, C.z) - 0.5, f = frame(wb, C.x, C.z, 0.35, y), st = tc(0xc8bea2, 'stone');
    f.box('stone', 7, 24, 7, 0, 0, 0, { color: st, lod: 'far' });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.box('stone', 1.2, 22, 1.2, dx * 3.4, 0, dz * 3.4, { color: mulc(st, 0.95), lod: 'far' });
    f.box('stone', 7.6, 1.0, 7.6, 0, 24, 0, { color: mulc(st, 1.05), lod: 'far' });
    f.add('stone', new THREE.ConeGeometry(3.3, C.spire - 25, 8, 1, true), 0, 25 + (C.spire - 25) / 2, 0, { color: st, lod: 'far' });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.add('stone', new THREE.ConeGeometry(0.5, 5, 6), dx * 3.3, 27.5, dz * 3.3, { color: st, lod: 'far' });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.box('glow', 1.0, 3.2, 0.05, dx * 1.6, 18, dz * 3.53, { color: 0x1a1610, lod: 'far' });
    f.box('stone', 9, 11, 26, 0, 0, 17, { color: st, lod: 'far' });
    gableRoof(f.at(0, 4, 0), { xm: 0, half: 4.5, zA: 0, zB: 26, yE: 11, pitch: 0.8, over: 0.2, verge: 0, col: 0x7a7c78, seed: 5, barge: 'none', low: true });
    for (const s of [-1, 1]) f.box('stone', 4, 7, 24, s * 6.5, 0, 18, { color: mulc(st, 0.95), lod: 'far' });
  }
  // a great college tower far down the street, in the haze
  {
    const T = FAR_TOWER, y = gy(T.x, T.z) - 1, f = frame(wb, T.x, T.z, 0.1, y), st = tc(0xccc2a8, 'stone');
    f.box('stone', 8, T.h, 8, 0, 0, 0, { color: st, lod: 'far' });
    for (let x = -3.5; x <= 3.5; x += 1.4) for (const s of [-1, 1]) f.box('stone', 0.6, 0.9, 0.6, x, T.h, s * 3.7, { color: st, lod: 'far' });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.add('stone', new THREE.ConeGeometry(0.45, 5, 6), dx * 3.7, T.h + 2.5, dz * 3.7, { color: st, lod: 'far' });
    for (const s of [-1, 1]) for (const yy of [T.h - 9, T.h - 20]) f.box('glow', 1.4, 5, 0.05, s * 1.8, yy, -4.02, { color: 0x2a241a, lod: 'far' });
  }
  // the hills in the haze, east and west, as unlit silhouettes with the haze baked in
  {
    const look = room.look, haze = 0xcfd2cc;
    const far = (g, albedo, kk, vary, flat) => wb.add('glow', farPaint(g, { albedo, haze, sun: 0xfff0d8, dir: SUN, k: kk, from: [10, 0], hazeK: 1.05, vary, flat }));
    const east = (z) => 28 + 9 * Math.sin(z * 0.006 + 0.4) + 5 * Math.sin(z * 0.021 + 1);
    const ridgeE = ridgeGeo(-900, 900, 520, -2, east, 300, 140, [[0, 0.45], [0.4, 0.2], [0.6, 0.06], [1, 0]]);
    ridgeE.rotateY(PI / 2);
    far(ridgeE, 0x5a6a48, 0.0022, (x, yy) => 0.9 + 0.2 * Math.sin(yy * 0.4 + x * 0.01), 0.6);
    const west = (z) => 24 + 7 * Math.sin(z * 0.007 + 2) + 4 * Math.sin(z * 0.025);
    const ridgeW = ridgeGeo(-900, 900, 560, -2, west, 300, 120, [[0, 0.45], [0.4, 0.2], [0.6, 0.06], [1, 0]]);
    ridgeW.rotateY(-PI / 2);
    far(ridgeW, 0x5e6c4a, 0.0022, (x, yy) => 0.9 + 0.2 * Math.sin(yy * 0.5 + x * 0.013), 0.6);
    void look;
  }
}

/** The wares and small things gathered while the houses were built: counters' goods, shelves, barrels and pails at doors. */
function setOutWares(ctx) {
  const { wb } = ctx, r = chance(1667);
  const jars = [], pots = [], loaves = [], cloth = [], books = [], barrels = [], hoops = [], pails = [], shelves = [];
  const T = ['apothecary', 'grocer', 'baker', 'draper', 'books'];
  for (const w of ctx.wares) {
    const f = w.f, put = (list, lx, ly, lz, extra = {}) => { const [x, z] = f.toWorld(lx, lz); list.push({ x, y: f.y0 + ly, z, ry: f.ry + (r() - 0.5) * 0.5, ...extra }); };
    if (w.kind === 'counter') {
      const trade = T[w.trade % T.length];
      for (let x = w.x0 + 0.1; x < w.x1 - 0.08; x += 0.17 + r() * 0.08) {
        const lz = w.z + (r() - 0.5) * (w.d - 0.2);
        if (trade === 'apothecary') put(jars, x, w.y, lz, { s: 0.8 + r() * 0.5, color: r() < 0.7 ? 0xd8d6cc : 0x4a5e7a });
        else if (trade === 'grocer') put(loaves, x, w.y, lz, { s: 0.9 + r() * 0.3, sy: 1.8, color: 0xf0ece0 });
        else if (trade === 'baker') put(loaves, x, w.y, lz, { s: 0.9 + r() * 0.3, sy: 0.7, color: 0xb07a40 });
        else if (trade === 'draper') put(cloth, x, w.y + 0.06, lz, { s: 1, color: [0x8a2a24, 0x2a4a6a, 0x5a6a3a, 0xd8ccb0, 0x4a3a5a][Math.floor(r() * 5)] });
        else put(books, x, w.y, lz, { s: 1, color: [0x6a3a2a, 0x4a3420, 0x8a6a4a, 0x3a2a1a][Math.floor(r() * 4)] });
      }
    } else if (w.kind === 'shelves') {
      for (let y = w.y0; y < w.y1; y += 0.42) {
        put(shelves, (w.x0 + w.x1) / 2, y, w.z - 0.1, { sx: w.x1 - w.x0, color: 0x6a5644 });
        for (let x = w.x0 + 0.1; x < w.x1 - 0.1; x += 0.13 + r() * 0.2) if (r() < 0.75) put(pots, x, y + 0.03, w.z - 0.14, { s: 0.6 + r() * 0.5, color: [0xb8b4a8, 0x7a5a3e, 0x4a5a48, 0x9a9282, 0x4a5a6e][Math.floor(r() * 5)] });
      }
    } else if (w.kind === 'barrel') {
      put(barrels, w.x, w.y, w.z, { s: 0.9 + r() * 0.2, color: mixc2(0x6a5440, 0x5a4634, r()) });
      for (const hy of [0.12, 0.48, 0.84]) put(hoops, w.x, w.y + hy * 0.95, w.z, { color: 0x2a2826 });
    } else if (w.kind === 'pail') put(pails, w.x, w.y, w.z, { s: 1, color: 0x6a5642 });
  }
  many(wb, 'clay', latheGeo([[0.05, 0], [0.06, 0.02], [0.05, 0.08], [0.06, 0.14], [0.05, 0.16], [0, 0.16]], 10, 0.6), jars, { lod: 'near' });
  many(wb, 'clay', latheGeo([[0.04, 0], [0.06, 0.06], [0.05, 0.14], [0.03, 0.18], [0, 0.18]], 8, 0.6), pots, { lod: 'near' });
  many(wb, 'clay', latheGeo([[0.08, 0], [0.07, 0.08], [0.0, 0.16]], 10, 0.6), loaves, { lod: 'near' });
  many(wb, 'clay', cylGeo(0.07, 0.07, 0.5, 10).rotateZ(PI / 2), cloth, { lod: 'near' });
  many(wb, 'clay', boxGeo(0.14, 0.04, 0.2, 0.6), books, { lod: 'near' });
  many(wb, 'timber', latheGeo([[0.26, 0], [0.3, 0.2], [0.32, 0.45], [0.3, 0.7], [0.26, 0.9], [0, 0.9]], 14, 1), barrels, { lod: 'near' });
  many(wb, 'iron', new THREE.TorusGeometry(0.3, 0.012, 4, 18).rotateX(PI / 2), hoops, { lod: 'near' });
  many(wb, 'timber', latheGeo([[0.13, 0], [0.16, 0.28], [0, 0.28]], 10, 1), pails, { lod: 'near' });
  many(wb, 'timber', boxGeo(1, 0.03, 0.22, 1), shelves, { lod: 'mid' });
}

/**
 * A merged geometry whose first parts (each n vertices, in order) turn about the x axis through
 * their pivots: turn(i => angle) moves them from where they were built.
 */
function rigged(geo, parts) {
  const p = geo.attributes.position, nm = geo.attributes.normal, P0 = p.array.slice(), N0 = nm.array.slice();
  let at = 0;
  for (const q of parts) { q.start = at; at += q.n; }
  geo.boundingSphere.radius += 0.5;
  return {
    geo,
    turn(angle) {
      parts.forEach((q, i) => {
        const a = angle(i), c = Math.cos(a), s = Math.sin(a), [, py, pz] = q.pivot;
        for (let v = q.start; v < q.start + q.n; v++) {
          const y = P0[v * 3 + 1] - py, z = P0[v * 3 + 2] - pz;
          p.array[v * 3 + 1] = py + y * c - z * s; p.array[v * 3 + 2] = pz + y * s + z * c;
          const ny = N0[v * 3 + 1], nz = N0[v * 3 + 2];
          nm.array[v * 3 + 1] = ny * c - nz * s; nm.array[v * 3 + 2] = ny * s + nz * c;
        }
      });
      p.needsUpdate = true; nm.needsUpdate = true;
    },
  };
}

/**
 * The carrier's cart: a bay horse in collar and hames between the shafts of a two-wheeled cart
 * loaded with barrels and sacks, the carter on the fore-board with the reins. It goes round the
 * street (up the east side, down the west) at a walk, and waits while the walker is in its way.
 */
function cartAndHorse(G, quality) {
  const group = new THREE.Group();
  group.name = 'lab1660-cart';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  const geos = [];
  const col = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = lin(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const merge = (list) => { const g = mergeGeometries(list, false); for (const q of list) q.dispose(); g.computeVertexNormals(); g.computeBoundingSphere(); geos.push(g); return g; };
  const BAY = 0x5a3820, DARK = 0x1e1612, LEATHER = 0x2e2218, WOOD = 0x6a5642, IRON = 0x2a2826;
  // the horse, facing -z, its middle at the origin
  const horseParts = [
    col(new THREE.CapsuleGeometry(0.34, 1.1, 6, 12).rotateX(PI / 2).translate(0, 1.22, 0), BAY),
    col(new THREE.CylinderGeometry(0.17, 0.26, 0.85, 10).rotateX(-0.75).translate(0, 1.62, -0.78), BAY),
    col(new THREE.CapsuleGeometry(0.12, 0.42, 4, 10).rotateX(1.0).translate(0, 1.82, -1.22), BAY),
    col(new THREE.ConeGeometry(0.04, 0.14, 5).translate(-0.07, 2.12, -1.06), BAY),
    col(new THREE.ConeGeometry(0.04, 0.14, 5).translate(0.07, 2.12, -1.06), BAY),
    col(new THREE.BoxGeometry(0.06, 0.12, 0.8).rotateX(-0.75).translate(0, 1.84, -0.7), DARK),
    col(new THREE.CylinderGeometry(0.05, 0.11, 0.8, 6).rotateX(0.35).translate(0, 1.0, 0.86), DARK),
    col(new THREE.TorusGeometry(0.27, 0.07, 6, 14).rotateX(-0.75 + PI / 2).translate(0, 1.5, -0.62), LEATHER),
    col(new THREE.BoxGeometry(0.5, 0.12, 0.42).translate(0, 1.56, -0.05), LEATHER),
    col(new THREE.BoxGeometry(0.72, 0.06, 0.06).translate(0, 1.18, -0.05), LEATHER),
  ];
  // the legs and the wheels are in the horse's and the cart's own meshes (a draw each), swung on the CPU
  const HIPS = [[-0.17, -0.6], [0.17, -0.6], [-0.17, 0.6], [0.17, 0.6]];
  const legs = HIPS.map(([x, z]) => [col(new THREE.CylinderGeometry(0.07, 0.05, 0.92, 7).translate(x, 0.54, z), BAY), col(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 7).translate(x, 0.05, z), DARK)]);
  const horseRig = rigged(merge([...legs.flat(), ...horseParts]), legs.map((l, i) => ({ n: l.reduce((a, g) => a + g.attributes.position.count, 0), pivot: [HIPS[i][0], 1.0, HIPS[i][1]] })));
  const horse = new THREE.Mesh(horseRig.geo, mat);
  // the cart, its axle at the origin, the shafts reaching forward (-z) to the horse
  const load = [];
  for (const [x, z] of [[-0.32, 0.15], [0.32, 0.15], [0, 0.85]]) load.push(col(new THREE.CylinderGeometry(0.26, 0.26, 0.72, 12).translate(x, 1.27, z), 0x6a5440));
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.45]]) load.push(col(new THREE.SphereGeometry(0.28, 8, 6).scale(1, 0.7, 1.2).translate(x, 1.12, z), 0xb8a888));
  const cartParts = [
    col(new THREE.BoxGeometry(1.4, 0.08, 2.4).translate(0, 0.9, 0.1), WOOD),
    col(new THREE.BoxGeometry(0.06, 0.4, 2.4).translate(-0.68, 1.12, 0.1), WOOD),
    col(new THREE.BoxGeometry(0.06, 0.4, 2.4).translate(0.68, 1.12, 0.1), WOOD),
    col(new THREE.BoxGeometry(1.4, 0.4, 0.06).translate(0, 1.12, 1.28), WOOD),
    col(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6).rotateZ(PI / 2).translate(0, 0.62, 0), 0x4a3a2c),
    col(new THREE.CylinderGeometry(0.045, 0.05, 2.9, 6).rotateX(PI / 2 - 0.08).translate(-0.42, 1.02, -2.05), WOOD),
    col(new THREE.CylinderGeometry(0.045, 0.05, 2.9, 6).rotateX(PI / 2 - 0.08).translate(0.42, 1.02, -2.05), WOOD),
    ...load,
    // the carter on the fore-board: his coat, head, hat, arms out to the reins
    col(new THREE.CylinderGeometry(0.17, 0.2, 0.62, 8).translate(0.35, 1.36, -0.95), 0x5a4a38),
    col(new THREE.SphereGeometry(0.1, 8, 6).translate(0.35, 1.77, -0.97), 0xd8a888),
    col(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12).translate(0.35, 1.86, -0.97), 0x2a2018),
    col(new THREE.CylinderGeometry(0.09, 0.1, 0.11, 10).translate(0.35, 1.92, -0.97), 0x2a2018),
    col(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6).rotateX(1.1).translate(0.22, 1.38, -1.18), 0x5a4a38),
    col(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6).rotateX(1.1).translate(0.48, 1.38, -1.18), 0x5a4a38),
    col(new THREE.BoxGeometry(0.34, 0.14, 0.5).translate(0.35, 1.0, -1.15), 0x4a4038),
    col(new THREE.CylinderGeometry(0.006, 0.006, 2.2, 3).rotateX(PI / 2 - 0.15).translate(0.32, 1.48, -2.3), LEATHER),
  ];
  const wheel = (x) => {
    const w = [col(new THREE.TorusGeometry(0.62, 0.045, 5, 20).rotateY(PI / 2), IRON), col(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 8).rotateZ(PI / 2), 0x4a3a2c)];
    for (let i = 0; i < 10; i++) w.push(col(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 4).translate(0, 0.3, 0).rotateX((i / 10) * PI * 2), WOOD));
    return w.map((g) => g.translate(x, 0.65, 0));
  };
  const wheels = [wheel(-0.82), wheel(0.82)];
  const cartRig = rigged(merge([...wheels.flat(), ...cartParts]), wheels.map((w, i) => ({ n: w.reduce((a, g) => a + g.attributes.position.count, 0), pivot: [i ? 0.82 : -0.82, 0.65, 0] })));
  const cart = new THREE.Mesh(cartRig.geo, mat);
  for (const m of [horse, cart]) { m.castShadow = true; m.receiveShadow = true; }
  group.add(horse, cart);
  const path = pathOf(CART_PATH, true), speed = 1.15, gap = 2.55;
  let d = 40, lastT = null, wait = 0;
  const far = quality === 'low' ? 80 : 150;
  return {
    group,
    update(t, player, camera) {
      const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      const h = alongPath(path, d + gap);
      // waits while the walker stands in front of the horse
      if (player) {
        const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw), dx = player.x - h.x, dz = player.z - h.z;
        const along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx);
        wait = along > -0.5 && along < 3.2 && across < 1.2 ? 0.8 : Math.max(0, wait - dt);
      }
      const moving = wait <= 0;
      if (moving) d += speed * dt;
      const a = alongPath(path, d), hh = alongPath(path, d + gap);
      horse.position.set(hh.x, G.heightAt(hh.x, hh.z), hh.z);
      horse.rotation.set(0, hh.yaw, 0);
      const cyaw = Math.atan2(-(hh.x - a.x), -(hh.z - a.z));
      cart.position.set(a.x, G.heightAt(a.x, a.z), a.z);
      cart.rotation.set(0, cyaw, 0);
      const ph = d * 1.9;
      if (moving && group.visible) {
        horseRig.turn((i) => 0.32 * Math.sin(ph + (i === 0 || i === 3 ? 0 : PI)));
        cartRig.turn(() => -d / 0.65);
      }
      horse.position.y += moving ? Math.abs(Math.sin(ph)) * 0.03 : 0;
      const vis = !camera || Math.hypot(camera.position.x - a.x, camera.position.z - a.z) < far;
      group.visible = vis;
    },
    dispose() { for (const g of geos) g.dispose(); mat.dispose(); },
  };
}
