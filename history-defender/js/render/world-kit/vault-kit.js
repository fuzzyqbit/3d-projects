// The Vault's own pieces (docs/js/render/worlds/vault.js builds the place from them): its two
// surfaces, the Collectors' lettering and the signs written in it, the lit walls that show each
// era the galleries were filled from, the things under glass, and the time engine. Everything is
// made in code; nothing is downloaded. Original designs: the Collectors' house style is dark
// plate, a violet seam of light (art/collector.js TRIM) and thin letters cut through by one line.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerSurface, PAINT } from '../surfaces.js';
import { HAS_DOM, latheGeo, PROFILES } from '../rooms/workshop-kit.js';
import { partModel, partDefs, loadParts } from '../../art/parts.js';
import { glassware } from '../../art/glassware.js';
import { TRIM } from '../../art/collector.js';

export const VIOLET = TRIM;
/** A colour as linear [r, g, b] times k (k over 1 glows through the bloom). */
export const hdr = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

// ── Surfaces ─────────────────────────────────────────────────────────────────────────────────────
const { texture, scratches, shade } = PAINT;
// The walls: dark composite plate in panels, a little metallic, brushed along its length; the
// seams between panels are cut in; scuffed and finger-marked low down, where things are wheeled past.
registerSurface('vaultwall', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#2c313f', h: 0.5, r: 0.5, m: 0.36 });
  const rows = [0, 128, 256, 384], cols = [[0, 256], [0, 170, 340], [128, 384], [0, 256]];
  rows.forEach((y, j) => cols[j].forEach((x, i) => {
    const w = (cols[j][i + 1] ?? 512 + cols[j][0]) - x, k = 0.86 + r() * 0.28;
    P.rect(x + 2, y + 2, w - 4, 124, { c: shade('#2c313f', k), ca: 0.55, r: 0.36 + r() * 0.16, ra: 0.5 });
    P.rect(x, y, 2.5, 128, { c: '#07080c', h: 0.3, r: 0.8, m: 0.1 });
  }));
  for (const y of rows) { P.rect(0, y, 512, 2.5, { c: '#07080c', h: 0.3, r: 0.8, m: 0.1 }); P.rect(0, y + 2.5, 512, 1.2, { c: '#4a5266', ca: 0.5, h: 0.56 }); }
  // brushed along the plate
  for (let i = 0; i < 420; i++) { const y = r() * 512, x = r() * 512, l = 30 + r() * 160; P.line(x, y, x + l, y, 0.6, { c: r() < 0.5 ? '#3a4152' : '#161922', ca: 0.14, r: r() < 0.5 ? 0.3 : 0.55, ra: 0.2 }); }
  // wear: scuffs, wheel rubs and the dull of hands
  for (let i = 0; i < 9; i++) P.blot(r() * 512, r() * 512, 26 + r() * 60, { c: '#3d4354', ca: 0.1, r: 0.7, ra: 0.35 }, 0.5);
  scratches(P, r, 0, 0, 512, 512, 46, 34, '#5a6278', 0.9, 0.7);
  texture(P, r, 0, 0, 512, 512, { specks: 700, smudges: 8, dark: 0.1 });
}, 4);
// The decks: dark stone-like tile polished nearly to a mirror, fine joints, the polish dulled in
// drifts where feet and crates have crossed it, hairline scratches, a few old stains.
registerSurface('vaultfloor', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#222632', h: 0.5, r: 0.18, m: 0.22 });
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) P.rect(i * 256 + 1.5, j * 256 + 1.5, 253, 253, { c: shade('#222632', 0.88 + r() * 0.24), ca: 0.6, r: 0.12 + r() * 0.1, ra: 0.6 });
  for (const v of [0, 256]) { P.rect(v, 0, 2, 512, { c: '#05060a', h: 0.34, r: 0.7, m: 0 }); P.rect(0, v, 512, 2, { c: '#05060a', h: 0.34, r: 0.7, m: 0 }); }
  for (let i = 0; i < 16; i++) P.blot(r() * 512, r() * 512, 40 + r() * 90, { c: '#2a2e3b', ca: 0.12, r: 0.5, ra: 0.5 }, 0.4 + r() * 0.5);
  scratches(P, r, 0, 0, 512, 512, 90, 26, '#454c60', 0.5, 0.6);
  for (let i = 0; i < 5; i++) P.blot(r() * 512, r() * 512, 14 + r() * 30, { c: '#090a0e', ca: 0.3, r: 0.6, ra: 0.3 });
  texture(P, r, 0, 0, 512, 512, { specks: 500, smudges: 6, dark: 0.08 });
}, 4);

// ── The Collectors' lettering ────────────────────────────────────────────────────────────────────
const FACE = '"Avenir Next", "Helvetica Neue", "Segoe UI", Arial, sans-serif';
/**
 * Write `text` on a 2-D canvas context in the Collectors' lettering: thin capitals set wide, cut
 * through by one hairline a little below the middle, as if stencilled. Centred on (cx, cy) unless
 * `left`. Returns the width written.
 */
export function collectorsLettering(g, text, cx, cy, size, { color = '#e9e2ff', left = false, weight = 300 } = {}) {
  const T = String(text).toUpperCase(), track = size * 0.3;
  g.save();
  g.font = `${weight} ${size}px ${FACE}`;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const ws = [...T].map((ch) => (ch === ' ' ? size * 0.42 : g.measureText(ch).width));
  const total = ws.reduce((s, w) => s + w, 0) + track * (T.length - 1);
  let x = left ? cx : cx - total / 2;
  g.fillStyle = color;
  [...T].forEach((ch, i) => { if (ch !== ' ') g.fillText(ch, x, cy); x += ws[i] + track; });
  // the cut
  g.globalCompositeOperation = 'destination-out';
  g.fillRect((left ? cx : cx - total / 2) - 2, cy + size * 0.1, total + 4, Math.max(1.5, size * 0.055));
  g.restore();
  return total;
}
/** The Collectors' mark: a ring open at one side, a bar through the gap. r: its radius. */
export function collectorsMark(g, x, y, r, color = '#e9e2ff') {
  g.save();
  g.strokeStyle = color; g.lineWidth = Math.max(1.5, r * 0.16); g.lineCap = 'butt';
  g.beginPath(); g.arc(x, y, r, -0.35 + 0.6, Math.PI * 2 - 0.35); g.stroke();
  g.beginPath(); g.moveTo(x + r * 0.25, y - r * 0.12); g.lineTo(x + r * 1.5, y - r * 0.62); g.stroke();
  g.restore();
}

const SIGN_ROW = 176, SIGN_W = 1024;
/** How tall a sign w metres wide is. */
export const signHeight = (w) => (w * SIGN_ROW) / SIGN_W;
/**
 * The signs' atlas: one row each. Returns {texture, uv(i) -> [u0, v0, u1, v1], dispose()}, or null
 * where there is no canvas (the tests: the signs' plates are still built, unlettered).
 */
export function signAtlas(signs) {
  if (!HAS_DOM) return null;
  const rows = signs.length, H = 2 ** Math.ceil(Math.log2(rows * SIGN_ROW));
  const cv = document.createElement('canvas');
  cv.width = SIGN_W; cv.height = H;
  const g = cv.getContext('2d');
  signs.forEach((s, i) => {
    const y0 = i * SIGN_ROW, two = s.lines.length > 1, big = s.lines[s.lines.length - 1];
    // fit the big line to the row's width
    let size = two ? 78 : 96;
    g.font = `300 ${size}px ${FACE}`;
    const need = g.measureText(big).width + size * 0.3 * (big.length - 1) + 150;
    if (need > SIGN_W - 40) size *= (SIGN_W - 40) / need;
    const cy = y0 + (two ? 112 : 92), w = collectorsLettering(g, big, SIGN_W / 2 + 40, cy, size);
    collectorsMark(g, SIGN_W / 2 + 40 - w / 2 - 62, cy, Math.min(26, size * 0.3));
    if (two) collectorsLettering(g, s.lines[0], SIGN_W / 2 + 40, y0 + 40, 38, { color: '#b9a4ff', weight: 400 });
    // a rule under it, ticked at its ends
    g.fillStyle = '#9d7dff';
    g.fillRect(SIGN_W / 2 - w / 2 - 50, y0 + SIGN_ROW - 16, w + 180, 2);
    for (const x of [SIGN_W / 2 - w / 2 - 50, SIGN_W / 2 + w / 2 + 128]) g.fillRect(x, y0 + SIGN_ROW - 24, 2, 10);
  });
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, uv: (i) => [0, 1 - ((i + 1) * SIGN_ROW) / H, 1, 1 - (i * SIGN_ROW) / H], dispose() { texture.dispose(); cv.width = cv.height = 1; } };
}

// ── The lit walls: each era as the Collectors show it, a long bright picture in a dark room ──────
// Flat shapes in the era's own light: the places the five missions were walked in, nothing more.
const PANEL_W = 1024, PANEL_H = 256;
const ERA = {
  nile(g, W, H, r) {
    sky(g, W, H, '#f7dca4', '#f0b468'); sun(g, W * 0.7, H * 0.3, 26, '#fff6dc');
    band(g, W, H, 0.5, 0.62, '#c99560', (x) => 8 * Math.sin(x * 0.011) + 5 * Math.sin(x * 0.037)); // the far cliffs
    g.fillStyle = '#8f7a52'; g.fillRect(0, H * 0.62, W, H * 0.14); g.fillStyle = 'rgba(255,240,200,0.25)'; g.fillRect(0, H * 0.655, W, 3); // the river
    g.fillStyle = '#3a2a18'; g.fillRect(0, H * 0.76, W, H * 0.24);
    const y = H * 0.76, ink = '#3a2a18';
    // the pylon with its flagstaffs, and the seated colossi before it
    for (const s of [-1, 1]) { poly(g, ink, [[170 + s * 14, y], [170 + s * 20, y - 96], [170 + s * 76, y - 96], [170 + s * 86, y]]); line(g, ink, 170 + s * 50, y - 96, 170 + s * 50, y - 150, 2); poly(g, ink, [[170 + s * 104, y], [170 + s * 104, y - 34], [170 + s * 118, y - 34], [170 + s * 118, y - 14], [170 + s * 126, y - 14], [170 + s * 126, y]]); }
    // three shadufs along the bank: two posts, the crossbar, the long sweep with its weight, the rope and bucket
    for (const [x, a] of [[470, -0.42], [600, 0.2], [730, -0.15]]) {
      for (const k of [-7, 7]) g.fillRect(x + k - 3, y - 44, 6, 44);
      g.fillRect(x - 12, y - 47, 24, 4);
      const c = Math.cos(a), s2 = Math.sin(a), tx = x - 78 * c, ty = y - 46 + 78 * s2, bx = x + 26 * c, by = y - 46 - 26 * s2;
      line(g, ink, tx, ty, bx, by, 4); disc(g, ink, bx, by + 4, 9); line(g, ink, tx, ty, tx, y - 10, 1.5); poly(g, ink, [[tx - 6, y - 10], [tx + 6, y - 10], [tx + 4, y + 2], [tx - 4, y + 2]]);
    }
    for (const x of [340, 392, 860, 905, 962]) palm(g, ink, x, y, 62 + r() * 28, r);
  },
  smithy(g, W, H, r) {
    sky(g, W, H, '#cfe2d6', '#ecdcae'); sun(g, W * 0.25, H * 0.28, 20, '#fffbe8');
    band(g, W, H, 0.42, 0.7, '#8fa588', (x) => 24 * Math.sin(x * 0.006 + 1) + 8 * Math.sin(x * 0.021));
    // the copper crag
    poly(g, '#6f7f6c', [[640, H * 0.72], [700, H * 0.3], [742, H * 0.36], [770, H * 0.22], [830, H * 0.3], [868, H * 0.44], [940, H * 0.72]]);
    band(g, W, H, 0.62, 0.78, '#5f7a52', (x) => 10 * Math.sin(x * 0.012 + 2));
    g.fillStyle = '#2c2a1c'; g.fillRect(0, H * 0.78, W, H * 0.22);
    const y = H * 0.78, ink = '#2c2a1c';
    // roundhouses: a low wall under a great cone of thatch; smoke from the smith's furnace; the granary on its legs
    for (const [x, s] of [[150, 1.1], [300, 0.85], [455, 1.0]]) { g.fillStyle = ink; g.fillRect(x - 40 * s, y - 16 * s, 80 * s, 16 * s); poly(g, ink, [[x - 50 * s, y - 14 * s], [x, y - 74 * s], [x + 50 * s, y - 14 * s]]); }
    g.fillStyle = ink; g.fillRect(556, y - 26, 26, 26);
    for (let i = 0; i < 9; i++) disc(g, `rgba(70,66,58,${0.34 - i * 0.03})`, 569 + i * 9 + r() * 6, y - 36 - i * 15, 9 + i * 3.2);
    g.fillStyle = ink; g.fillRect(968 - 20, y - 48, 40, 26); poly(g, ink, [[968 - 26, y - 46], [968, y - 68], [968 + 26, y - 46]]);
    for (const k of [-16, 16]) g.fillRect(968 + k - 2, y - 24, 4, 24);
  },
  classical(g, W, H, r) {
    sky(g, W, H, '#bfe2f2', '#f6e8c6'); sun(g, W * 0.82, H * 0.24, 22, '#ffffff');
    g.fillStyle = '#3d7f9d'; g.fillRect(0, H * 0.56, W, H * 0.2); g.fillStyle = 'rgba(255,255,255,0.28)'; for (let i = 0; i < 26; i++) g.fillRect(r() * W, H * (0.58 + r() * 0.16), 18 + r() * 40, 1.5);
    g.fillStyle = '#2b2620'; g.fillRect(0, H * 0.76, W, H * 0.24);
    const y = H * 0.76, ink = '#2b2620';
    // the mole and the lighthouse, its fire lit
    g.fillStyle = ink; g.fillRect(0, y - 10, 210, 10); poly(g, ink, [[40, y - 10], [48, y - 96], [72, y - 96], [80, y - 10]]); disc(g, '#ffb24a', 60, y - 104, 7);
    // a ship at the quay: the hull, the mast, the one square sail
    poly(g, ink, [[270, y - 22], [286, y - 4], [420, y - 4], [446, y - 30], [420, y - 18], [290, y - 18]]); line(g, ink, 350, y - 18, 350, y - 108, 3); g.fillStyle = 'rgba(43,38,32,0.82)'; g.fillRect(312, y - 100, 76, 52);
    // the treadwheel crane: two legs pinned at the top, the great wheel at their foot, the blocks, the stone hanging
    line(g, ink, 520, y, 600, y - 150, 5); line(g, ink, 580, y, 600, y - 150, 5); line(g, ink, 600, y - 150, 660, y - 60, 1.5);
    g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.arc(548, y - 34, 32, 0, 6.3); g.stroke(); for (let i = 0; i < 6; i++) line(g, ink, 548, y - 34, 548 + 32 * Math.cos(i * 1.047), y - 34 + 32 * Math.sin(i * 1.047), 1.5);
    line(g, ink, 600, y - 150, 640, y - 46, 1.5); g.fillStyle = ink; g.fillRect(636, y - 62, 10, 14); g.fillRect(622, y - 44, 38, 22);
    // the temple: a row of columns under a pediment
    for (let i = 0; i < 7; i++) g.fillRect(760 + i * 28, y - 70, 9, 70);
    g.fillRect(752, y - 78, 196, 9); poly(g, ink, [[748, y - 78], [850, y - 112], [952, y - 78]]);
  },
  lab1660(g, W, H, r) {
    sky(g, W, H, '#a9b8d6', '#f2caa2'); sun(g, W * 0.12, H * 0.5, 30, '#ffe9c4');
    // a far spire, then the street's fronts: gabled, jettied, each its own height; the college's gate tower
    poly(g, '#8d8798', [[905, H * 0.7], [915, H * 0.16], [925, H * 0.7]]);
    g.fillStyle = '#231d1c'; g.fillRect(0, H * 0.82, W, H * 0.18);
    const y = H * 0.82, ink = '#231d1c';
    let x = 20;
    while (x < 690) {
      const w = 46 + r() * 34, h = 70 + r() * 46;
      g.fillStyle = ink; g.fillRect(x, y - h, w, h); g.fillRect(x - 4, y - h * 0.62, w + 8, h * 0.2); // the jetty
      poly(g, ink, [[x - 5, y - h], [x + w / 2, y - h - w * 0.62], [x + w + 5, y - h]]);
      g.fillStyle = 'rgba(255,214,150,0.55)'; for (let k = 0; k < 2; k++) g.fillRect(x + 8 + k * (w - 28), y - h * 0.5, 9, 13); // a lit window or two
      if (r() < 0.6) { line(g, ink, x + w, y - 44, x + w + 14, y - 44, 1.5); g.fillStyle = ink; g.fillRect(x + w + 6, y - 42, 10, 12); } // a hanging sign
      x += w + 6;
    }
    g.fillStyle = ink; g.fillRect(730, y - 138, 78, 138); for (let i = 0; i < 5; i++) g.fillRect(728 + i * 17.5, y - 150, 10, 14);
    g.fillRect(808, y - 84, 200, 84); g.fillStyle = '#f2caa2'; g.beginPath(); g.arc(769, y - 2, 20, Math.PI, 0); g.fill();
  },
  steam(g, W, H, r) {
    sky(g, W, H, '#b9bec4', '#e6cfa6'); sun(g, W * 0.6, H * 0.34, 20, '#fff4dc');
    band(g, W, H, 0.6, 0.76, '#8a8a70', (x) => 12 * Math.sin(x * 0.007 + 0.5) + 4 * Math.sin(x * 0.03));
    g.fillStyle = '#24211e'; g.fillRect(0, H * 0.78, W, H * 0.22);
    const y = H * 0.78, ink = '#24211e';
    // the engine house, tall and narrow, the beam out through its wall over the shaft, the rod going down
    g.fillStyle = ink; g.fillRect(400, y - 132, 86, 132); poly(g, ink, [[394, y - 132], [443, y - 166], [492, y - 132]]);
    line(g, ink, 446, y - 112, 560, y - 126, 7); disc(g, ink, 560, y - 126, 7); line(g, ink, 560, y - 120, 560, y, 2.5);
    // its stack and the smoke
    poly(g, ink, [[330, y], [338, y - 176], [356, y - 176], [364, y]]);
    for (let i = 0; i < 12; i++) disc(g, `rgba(60,56,52,${0.4 - i * 0.03})`, 348 + i * 15 + r() * 8, y - 186 - i * 6 - r() * 6, 10 + i * 3.4);
    // the whim: a drum on a post, its long arm, and the headframe over the whim shaft; the burrows
    line(g, ink, 700, y, 700, y - 52, 5); g.fillStyle = ink; g.fillRect(684, y - 62, 32, 14); line(g, ink, 700, y - 30, 762, y - 22, 3);
    line(g, ink, 812, y, 838, y - 84, 4); line(g, ink, 866, y, 838, y - 84, 4); line(g, ink, 716, y - 56, 838, y - 84, 1.2);
    for (const [bx, bw, bh] of [[110, 120, 44], [226, 90, 30], [940, 130, 38]]) { g.fillStyle = ink; g.beginPath(); g.ellipse(bx, y, bw / 2, bh, 0, Math.PI, 0); g.fill(); }
  },
};
function sky(g, W, H, top, low) { const gr = g.createLinearGradient(0, 0, 0, H * 0.8); gr.addColorStop(0, top); gr.addColorStop(1, low); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
function sun(g, x, y, r, c) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 5); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10); disc(g, c, x, y, r); }
function disc(g, c, x, y, r) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
function line(g, c, x0, y0, x1, y1, w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
function poly(g, c, pts) { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function band(g, W, H, top, bottom, c, f) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H * bottom); for (let x = 0; x <= W; x += 8) g.lineTo(x, H * top - f(x)); g.lineTo(W, H * bottom); g.closePath(); g.fill(); }
function palm(g, c, x, y, h, r) { line(g, c, x, y, x + 6, y - h, 3.5); for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.05 + (i / 8) * 0.9), l = 22 + r() * 10; g.strokeStyle = c; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + 6, y - h); g.quadraticCurveTo(x + 6 + Math.cos(a) * l * 0.7, y - h + Math.sin(a) * l * 0.9 - 6, x + 6 + Math.cos(a) * l, y - h + Math.sin(a) * l * 0.4 + 8); g.stroke(); } }

/** The eras a lit wall can show. */
export const ERA_IDS = Object.freeze(Object.keys(ERA));
/** Each era's own light, as the Collectors' displays and plinths show it (warm, against the Vault). */
export const ERA_LIGHT = Object.freeze({ nile: 0xffc866, smithy: 0xff9a52, classical: 0xffe6c0, lab1660: 0xffb070, steam: 0xff8444 });
/**
 * The lit walls' atlas, one row an era in ERA_IDS' order: {texture, uv(id), dispose()}, or null
 * without a canvas.
 */
export function eraAtlas() {
  if (!HAS_DOM) return null;
  const cv = document.createElement('canvas');
  cv.width = PANEL_W; cv.height = 2048;
  const g = cv.getContext('2d');
  ERA_IDS.forEach((id, i) => {
    g.save(); g.translate(0, i * PANEL_H); g.beginPath(); g.rect(0, 0, PANEL_W, PANEL_H); g.clip();
    ERA[id](g, PANEL_W, PANEL_H, rnd(900 + i * 17));
    // a display, not a window: fine lines across it, darker toward its edges
    g.fillStyle = 'rgba(10,6,24,0.1)'; for (let y = 0; y < PANEL_H; y += 4) g.fillRect(0, y, PANEL_W, 1);
    const v = g.createLinearGradient(0, 0, PANEL_W, 0); v.addColorStop(0, 'rgba(8,4,20,0.5)'); v.addColorStop(0.12, 'rgba(8,4,20,0)'); v.addColorStop(0.88, 'rgba(8,4,20,0)'); v.addColorStop(1, 'rgba(8,4,20,0.5)');
    g.fillStyle = v; g.fillRect(0, 0, PANEL_W, PANEL_H);
    g.restore();
  });
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const n = cv.height / PANEL_H;
  return { texture, uv: (id) => { const i = ERA_IDS.indexOf(id); return [0, 1 - (i + 1) / n, 1, 1 - i / n]; }, dispose() { texture.dispose(); cv.width = cv.height = 1; } };
}

// ── What is under glass ──────────────────────────────────────────────────────────────────────────
// Each is the thing itself at its real size: the benches' own models where the player has had the
// thing in his hands (art/parts.js, art/glassware.js), and a plain model where the worlds only
// showed it. stolenObject(key) -> {object3D (its foot at y = 0, centred), dispose()}.
const plain = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const flat = (list) => { const g = mergeGeometries(list.map((q) => { const n = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }), false); g.computeBoundingSphere(); return g; };
const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
function own(geos, material, name) {
  const m = new THREE.Mesh(flat(geos), material);
  m.name = name;
  return { object3D: m, dispose() { m.geometry.dispose(); material.dispose(); } };
}
function group(models, place) {
  const g = new THREE.Group();
  models.forEach((m, i) => { place?.(m.object3D, i); g.add(m.object3D); });
  return { object3D: g, dispose() { for (const m of models) m.dispose(); } };
}
/** A bench's glassware as a thing in a case: nothing burning in it. */
const unlit = (m) => { m.setFlame?.(0); return m; };
const BUILD = {
  // the shaduf's bucket, and the rope it hung by, coiled beside it
  'shaduf-bucket': () => group([partModel('bucket'), partModel('rope-hemp')], (o, i) => { if (i === 1) { o.rotation.y = 0.5; o.scale.setScalar(0.62); o.position.set(0.02, 0, 0.3); } else o.position.set(0, 0, -0.12); }),
  // a seated statue of hard stone, as the two before the temple's gate sit (render/worlds/nile.js), a quarter their size
  'seated-statue': () => {
    const k = 0.26, list = [bx(2.0, 0.5, 3.0, 0, 0, 0), bx(1.5, 1.7, 1.9, 0, 0.5, -0.35), bx(1.5, 2.2, 0.35, 0, 2.2, -1.15)];
    for (const s of [-0.36, 0.36]) list.push(bx(0.5, 1.25, 0.55, s, 0.5, 0.95), bx(0.52, 0.45, 1.35, s, 1.75, 0.45), bx(0.62, 0.12, 0.85, s, 0.5, 1.05), bx(0.22, 0.22, 1.0, s * 1.55, 2.2, 0.35));
    list.push(new THREE.LatheGeometry([[0.001, 0], [0.42, 0], [0.48, 0.5], [0.62, 1.05], [0.5, 1.2], [0.2, 1.25], [0.001, 1.25]].map(([r, y]) => new THREE.Vector2(r, y)), 10).scale(1, 1, 0.62).translate(0, 2.2, -0.45));
    list.push(bx(0.95, 0.9, 0.8, 0, 3.4, -0.4), new THREE.SphereGeometry(0.27, 10, 8).scale(0.85, 1.25, 0.9).translate(0, 3.75, -0.1), bx(0.62, 0.62, 0.62, 0, 4.3, -0.42));
    const m = own(list, plain(0x7a5650, 0.55), 'seated-statue');
    m.object3D.scale.setScalar(k);
    return m;
  },
  // the two halves of the axe's stone mould, one lying, one leant to show its other face
  'stone-moulds': () => group([partModel('axe-mould-half'), partModel('axe-mould-half', { ref: 'mould-b' })], (o, i) => { if (i === 0) o.position.set(0, 0.02, 0.07); else { o.rotation.set(-1.15, 0, 0); o.position.set(0, 0.06, -0.07); } }),
  // cakes of tin: small round cakes, flat under and domed over, pale and dull, in a heap
  'tin-cakes': () => {
    const r = rnd(41), cake = () => new THREE.LatheGeometry([[0.001, 0], [0.052, 0], [0.058, 0.008], [0.05, 0.02], [0.03, 0.029], [0.001, 0.032]].map(([q, y]) => new THREE.Vector2(q, y)), 14);
    const list = [];
    for (const [x, y, z, t] of [[-0.07, 0, -0.04, 0], [0.06, 0, -0.05, 0], [0, 0, 0.07, 0], [-0.005, 0.03, -0.005, 0.12], [0.11, 0.004, 0.06, -0.3], [-0.12, 0.004, 0.07, 0.25], [0.02, 0.058, 0.0, -0.1]]) list.push(cake().rotateZ(t).rotateY(r() * 6).translate(x, y, z));
    return own(list, plain(0xb4b7ba, 0.48, 0.85), 'tin-cakes');
  },
  // the crane's iron tongs, hung as they hung from the lower block
  'lifting-tongs': () => group([partModel('lewis-tongs')]),
  // an amphora: the tall jar with two handles and a pointed foot, stood in an iron ring
  amphora: () => {
    const jar = [latheGeo(PROFILES.amphora(0.92), 18, 1)];
    for (const s of [-1, 1]) jar.push(new THREE.TorusGeometry(0.075, 0.013, 6, 10, Math.PI).rotateZ(s * Math.PI / 2).translate(s * 0.075, 0.8, 0));
    const a = own(jar, plain(0xc8845a, 0.85), 'amphora');
    a.object3D.position.y = 0.02;
    const stand = [new THREE.TorusGeometry(0.12, 0.011, 6, 20).rotateX(Math.PI / 2).translate(0, 0.3, 0)];
    for (let i = 0; i < 3; i++) stand.push(new THREE.CylinderGeometry(0.008, 0.008, 0.33, 5).rotateZ(0.2).translate(0.15, 0.15, 0).rotateY((i * Math.PI * 2) / 3));
    return group([a, own(stand, plain(0x2a2c30, 0.5, 0.8), 'amphora-stand')]);
  },
  // the air pump as it stood in the lodgings: the glass receiver over the brass cylinder, the rack and its handle, on its frame
  'air-pump': () => group([unlit(glassware('boyle-air-pump'))]),
  prism: () => group([unlit(glassware('prism'))]),
  // the snifting valve and the injection cock with a length of its pipe, as they were fitted at the bench
  'snifting-valve': () => group([partModel('valve-flap')]),
  'injection-cock': () => group([partModel('valve-cock'), own([new THREE.CylinderGeometry(0.05, 0.05, 0.34, 12).rotateZ(Math.PI / 2).translate(-0.38, 0, 0), new THREE.CylinderGeometry(0.066, 0.066, 0.03, 12).rotateZ(Math.PI / 2).translate(-0.22, 0, 0)], plain(0x6e7072, 0.6, 0.6), 'injection-pipe')]),
};
/** The things a case can hold. */
export const STOLEN = Object.freeze(Object.keys(BUILD));
/** Whether the benches' catalogue of parts is in hand (in the browser it is fetched: loadStolen() first). */
export const stolenReady = () => partDefs().length > 0;
export const loadStolen = () => loadParts();
export function stolenObject(key) {
  if (!BUILD[key]) throw new Error(`no stolen object ${key}`);
  const m = BUILD[key](), inner = m.object3D, g = new THREE.Group();
  g.name = `stolen-${key}`;
  g.add(inner);
  // (a bench's part hides nothing, but its liquids and loose pieces are not for show)
  inner.traverse((o) => { if (o.isMesh && /^liquid|^water$|^mercury$/.test(o.name)) o.visible = false; });
  inner.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(inner), c = b.getCenter(new THREE.Vector3());
  inner.position.x -= c.x; inner.position.z -= c.z; inner.position.y -= b.min.y;
  g.userData.size = b.getSize(new THREE.Vector3());
  g.traverse((o) => { if (o.isMesh) o.userData.noCast = true; });
  return { object3D: g, size: g.userData.size, dispose: () => m.dispose() };
}

// ── The time engine ──────────────────────────────────────────────────────────────────────────────
// A dark column on an eight-sided foot, and round it the works that hold the Vault where it is: a
// great crown wheel that goes round a tooth at a time, the two anchors that rock over its teeth and
// let it go, two rings turning against each other above, a governor spinning at the top, and up
// out of it a column of light to the rift overhead. It ticks: once every TICK seconds unloaded.
export const TICK = 1.6;
const ENGINE_AT = { wheel: 5.4, wheelR: 6.0, anchor: 7.45, ring2: 10.6, ring3: 14.2, gov: 17.6, top: 21.2, teeth: 24 };
export function timeEngine({ quality = 'high' } = {}) {
  const low = quality === 'low', E = ENGINE_AT;
  const root = new THREE.Group();
  root.name = 'time-engine';
  const dark = new THREE.MeshStandardMaterial({ color: 0x2d3142, roughness: 0.4, metalness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mats = [dark, glow, beamMat], geos = [];
  const mesh = (list, mat, name) => { const g = flat(list); geos.push(g); const m = new THREE.Mesh(g, mat); m.name = name; if (mat !== dark) m.userData.noShadow = true; return m; };
  const seg = low ? 28 : 56;
  const torus = (R, t, y = 0) => new THREE.TorusGeometry(R, t, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0);

  // the crown wheel: a heavy rim on six spokes, its teeth standing up from it, a line of light inside the rim
  const wheel = new THREE.Group();
  {
    const d = [torus(E.wheelR, 0.3)], l = [torus(E.wheelR - 0.42, 0.08, 0.12), torus(2.9, 0.06, 0)];
    for (let i = 0; i < 6; i++) d.push(new THREE.BoxGeometry(E.wheelR - 2.4, 0.22, 0.34).translate((E.wheelR + 2.4) / 2, 0, 0).rotateY((i * Math.PI) / 3));
    for (let i = 0; i < E.teeth; i++) {
      const a = (i / E.teeth) * Math.PI * 2;
      d.push(new THREE.BoxGeometry(0.5, 0.62, 0.3).translate(E.wheelR, 0.5, 0).rotateY(a));
      l.push(new THREE.BoxGeometry(0.3, 0.05, 0.31).translate(E.wheelR, 0.83, 0).rotateY(a));
    }
    wheel.add(mesh(d, dark, 'engine-wheel'), mesh(l, glow, 'engine-wheel-light'));
    wheel.position.y = E.wheel;
  }
  // the anchors, south and north: a beam across the rim on a pivot, a pallet hanging from each end
  const anchors = [0, Math.PI].map((ry, i) => {
    const pivot = new THREE.Group(), turn = new THREE.Group();
    const d = [new THREE.BoxGeometry(5.2, 0.36, 0.5), new THREE.CylinderGeometry(0.42, 0.42, 0.8, 12).rotateX(Math.PI / 2)];
    for (const s of [-1, 1]) d.push(new THREE.BoxGeometry(0.34, 1.25, 0.44).translate(s * 2.35, -0.7, 0), new THREE.BoxGeometry(0.5, 0.2, 0.44).translate(s * 2.2, -1.36, 0));
    const l = [new THREE.BoxGeometry(4.2, 0.05, 0.52).translate(0, 0.2, 0)];
    pivot.add(mesh(d, dark, `engine-anchor-${i}`), mesh(l, glow, `engine-anchor-light-${i}`));
    pivot.position.set(0, E.anchor - E.wheel, E.wheelR);
    turn.rotation.y = ry; turn.position.y = E.wheel;
    turn.add(pivot);
    return { turn, pivot };
  });
  // two rings above, turning against each other, the upper one tilted and wheeling
  const ring2 = new THREE.Group(), ring3 = new THREE.Group(), tilt = new THREE.Group();
  {
    const studs = (R, n, y) => Array.from({ length: n }, (_, i) => new THREE.BoxGeometry(0.5, 0.14, 0.2).translate(R + 0.24, y, 0).rotateY((i / n) * Math.PI * 2));
    ring2.add(mesh([torus(4.5, 0.2), ...Array.from({ length: 4 }, (_, i) => new THREE.BoxGeometry(2.3, 0.16, 0.26).translate(3.4, 0, 0).rotateY((i * Math.PI) / 2))], dark, 'engine-ring2'), mesh([torus(4.5, 0.07, 0.2), ...studs(4.5, 8, 0)], glow, 'engine-ring2-light'));
    ring2.position.y = E.ring2;
    tilt.add(mesh([torus(3.3, 0.16), ...Array.from({ length: 3 }, (_, i) => new THREE.BoxGeometry(1.5, 0.14, 0.22).translate(2.6, 0, 0).rotateY((i * Math.PI * 2) / 3))], dark, 'engine-ring3'), mesh([torus(3.3, 0.065, 0.16)], glow, 'engine-ring3-light'));
    tilt.rotation.x = 0.24;
    ring3.add(tilt); ring3.position.y = E.ring3;
  }
  // the governor: a spindle, three arms hinged at its head with a ball on each, flung wider the faster it goes
  const gov = new THREE.Group(), arms = [];
  {
    gov.add(mesh([new THREE.CylinderGeometry(0.16, 0.2, 3.4, 10).translate(0, 1.7, 0), new THREE.CylinderGeometry(0.5, 0.5, 0.24, 12).translate(0, 3.4, 0), new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12).translate(0, 0.9, 0)], dark, 'engine-governor'));
    gov.add(mesh([new THREE.SphereGeometry(0.42, 14, 10).translate(0, 3.85, 0), new THREE.CylinderGeometry(0.44, 0.44, 0.06, 12).translate(0, 0.9, 0)], glow, 'engine-governor-light'));
    const armD = flat([new THREE.BoxGeometry(0.12, 2.0, 0.12).translate(0, -1.0, 0), new THREE.SphereGeometry(0.34, 12, 8).translate(0, -2.1, 0)]);
    const armL = flat([new THREE.SphereGeometry(0.12, 8, 6).translate(0, -2.1, 0.3), new THREE.SphereGeometry(0.12, 8, 6).translate(0, -2.1, -0.3)]);
    geos.push(armD, armL);
    for (let i = 0; i < 3; i++) {
      const hub = new THREE.Group(), arm = new THREE.Group();
      hub.rotation.y = (i * Math.PI * 2) / 3; hub.position.y = 3.3;
      arm.position.x = 0.4;
      const a = new THREE.Mesh(armD, dark), b = new THREE.Mesh(armL, glow);
      b.userData.noShadow = true;
      arm.add(a, b); hub.add(arm); gov.add(hub); arms.push(arm);
    }
    gov.position.y = E.gov;
  }
  // the light: a band that climbs the column with every tick, and the column of light going up from the top
  const pulse = mesh([new THREE.TorusGeometry(1, 0.07, 6, low ? 16 : 28).rotateX(Math.PI / 2)], glow, 'engine-pulse');
  const beamG = new THREE.CylinderGeometry(1.5, 0.42, 520, low ? 10 : 18, 6, true).translate(0, E.top + 260, 0);
  {
    const p = beamG.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const u = (p.getY(i) - E.top) / 520, k = 0.95 * (1 - u) ** 2.2 + 0.05; col[i * 3] = 0.55 * k; col[i * 3 + 1] = 0.36 * k; col[i * 3 + 2] = 1.0 * k; }
    beamG.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(beamG);
  }
  const beam = new THREE.Mesh(beamG, beamMat);
  beam.name = 'engine-beam'; beam.userData.noShadow = true; beam.frustumCulled = false; beam.renderOrder = 3;
  root.add(wheel, ...anchors.map((a) => a.turn), ring2, ring3, gov, pulse, beam);

  const state = { load: 0, stopped: false, phase: 0, last: null, glow: 1 };
  const cold = new THREE.Color(VIOLET), hot = new THREE.Color(0xffd0f0), tmp = new THREE.Color();
  const ease = (u) => u * u * (3 - 2 * u);
  function pose() {
    const n = Math.floor(state.phase), f = state.phase - n;
    // the wheel waits, then drops a tooth in the last fifth of the tick; the anchors rock as it goes
    const step = f < 0.8 ? 0 : ease((f - 0.8) / 0.2);
    wheel.rotation.y = -((n + step) / ENGINE_AT.teeth) * Math.PI * 2;
    const side = n % 2 ? 1 : -1, rock = 0.13 * side * (f < 0.8 ? 1 : 1 - 2 * ease((f - 0.8) / 0.2));
    anchors[0].pivot.rotation.z = rock; anchors[1].pivot.rotation.z = -rock;
    ring2.rotation.y = state.phase * 0.21;
    ring3.rotation.y = -state.phase * 0.34;
    gov.rotation.y = state.phase * 2.6;
    const spread = 0.42 + 0.62 * state.load;
    for (const a of arms) a.rotation.z = spread;
    // the band climbs from the foot to the top over one tick, the column narrowing as it goes
    const y = 2.6 + f * (ENGINE_AT.gov - 2.6), rr = 3.25 - 1.1 * f;
    pulse.position.y = y; pulse.scale.set(rr, 1, rr);
    const k = (state.stopped ? 0.25 : 1) * (1.5 + 1.3 * state.load) * (0.82 + 0.18 * Math.exp(-f * 5));
    tmp.copy(cold).lerp(hot, state.load * 0.7);
    glow.color.setRGB(tmp.r * k * 2.2, tmp.g * k * 2.2, tmp.b * k * 2.2);
    beamMat.opacity = 1; beam.scale.set(1 + 0.6 * state.load, 1, 1 + 0.6 * state.load);
    beam.visible = !state.stopped;
    state.glow = k;
  }
  pose();
  return {
    group: root, parts: [wheel, anchors[0].pivot, ring2, ring3, gov], at: E,
    get load() { return state.load; }, get stopped() { return state.stopped; }, get glow() { return state.glow; },
    /** How bright the tick is now, 0..1 (1 as the wheel drops): for the hall's own lamp. */
    get beat() { const f = state.phase - Math.floor(state.phase); return Math.exp(-f * 5); },
    set({ load, stopped } = {}) {
      if (load !== undefined) state.load = Math.max(0, Math.min(1, +load || 0));
      if (stopped !== undefined) state.stopped = !!stopped;
      pose();
    },
    update(t) {
      const dt = state.last === null ? 0 : Math.max(0, Math.min(0.25, t - state.last));
      state.last = t;
      if (!state.stopped) state.phase += (dt / TICK) * (1 + 2.2 * state.load);
      pose();
    },
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); },
  };
}
