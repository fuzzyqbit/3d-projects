// What the three lab rooms (lab1660, lab1700, lab1800) are furnished from:
// - a dresser that gathers pieces per material and merges them, keeping per-vertex colours (so one
//   draw call can hold a hundred differently tinted bottles) and recording each piece's footprint
//   (the tests keep the benches, the spawn and the walk paths clear with it);
// - one painted atlas for everything printed, written or bound: book spines and page edges,
//   manuscripts, labels, paper scales, wax, charcoal, sacking, sand, a terrestrial and a celestial
//   globe, a blackboard, a wall map and an old portrait;
// - a glow atlas for flames, fire, embers, halos and Newton's spectrum, drawn additively;
// - window glass painted per period (leaded diamond quarries, crown-glass squares, a tall sash at
//   dusk), lit from outside;
// - shapes turned on a lathe (vessels, candlesticks, legs) and the furniture all three share.
// Nothing is downloaded: every texture is painted here on a canvas, seeded so it is the same every run.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uvBox, uvCylinder, GRAINED } from '../kit.js';
import { TILE_M, surfaceMaterial } from '../surfaces.js';
import { rng } from '../paint.js';

export const PI = Math.PI;
export { uvBox, uvCylinder, TILE_M };

// ── The atlas: regions in canvas pixels on a 2048 square (the texture's v runs up, the canvas's y down).
const AS = 2048;
const reg = (x, y, w, h, S = AS) => ({ x, y, w, h, u0: x / S, u1: (x + w) / S, v0: 1 - (y + h) / S, v1: 1 - y / S });
export const ATLAS = {
  spines: reg(0, 0, 1024, 256), // 32 spines, 32 px each
  pages: reg(1024, 0, 256, 256),
  leather: reg(1280, 0, 256, 256),
  white: reg(1536, 0, 256, 256),
  clay: reg(1792, 0, 256, 256),
  ms1: reg(0, 256, 256, 256),
  ms2: reg(256, 256, 256, 256),
  labels: reg(512, 256, 512, 256), // 4 x 4 labels of 128 x 64
  scale: reg(1024, 256, 128, 512),
  wax: reg(1152, 256, 128, 256),
  coal: reg(1280, 256, 256, 256),
  sack: reg(1536, 256, 256, 256),
  sand: reg(1792, 256, 256, 256),
  earth: reg(0, 512, 512, 256),
  sky: reg(512, 512, 512, 256),
  board: reg(0, 768, 1024, 512),
  chart: reg(1024, 768, 512, 512),
  picture: reg(1536, 768, 512, 512),
  foil: reg(1152, 512, 256, 256),
  cork: reg(1408, 512, 128, 256),
};
/** A sub-rectangle of a region: fractions fx0..fx1 across, fy0..fy1 down. */
export function sub(r, fx0, fy0, fx1, fy1) {
  return reg(r.x + r.w * fx0, r.y + r.h * fy0, r.w * (fx1 - fx0), r.h * (fy1 - fy0));
}
export const spine = (i) => sub(ATLAS.spines, (i % 32) / 32, 0, ((i % 32) + 1) / 32, 1);
export const label = (i) => sub(ATLAS.labels, (i % 4) / 4, (Math.floor(i / 4) % 4) / 4, ((i % 4) + 1) / 4, (Math.floor(i / 4) % 4 + 1) / 4);

// ── The glow atlas, 512 square, drawn additively on black.
const GS = 512;
export const GLOW = {
  flame: reg(0, 0, 128, 256, GS),
  halo: reg(128, 0, 128, 128, GS),
  spot: reg(128, 128, 128, 128, GS),
  spectrum: reg(256, 0, 64, 256, GS),
  fan: reg(320, 0, 64, 256, GS),
  gas: reg(384, 0, 128, 128, GS),
  embers: reg(0, 256, 256, 128, GS),
  fire: reg(256, 256, 256, 256, GS),
  mouth: reg(0, 384, 256, 128, GS),
};

// ── Painting.
function canvas(w, h = w) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
function speckle(g, r, x, y, w, h, n, col, size = 1.5) {
  for (let i = 0; i < n; i++) { g.fillStyle = col(r()); g.fillRect(x + r() * w, y + r() * h, size * (0.5 + r()), size * (0.5 + r())); }
}
function scribble(g, r, x, y, w, lineH, lines, ink = 'rgba(52,34,18,0.85)', width = 1.1) {
  g.strokeStyle = ink; g.lineWidth = width; g.lineCap = 'round';
  for (let l = 0; l < lines; l++) {
    const yy = y + l * lineH;
    let xx = x + (l === 0 ? w * 0.08 : 0);
    const end = x + w * (l === lines - 1 ? 0.3 + r() * 0.4 : 0.92 + r() * 0.08);
    while (xx < end) {
      const word = 6 + r() * 26;
      g.beginPath(); g.moveTo(xx, yy);
      for (let k = 0; k < word; k += 2.2) g.lineTo(xx + k, yy - (r() < 0.25 ? lineH * 0.42 : lineH * 0.16) * Math.abs(Math.sin(k * 1.7 + r())) + (r() < 0.1 ? lineH * 0.2 : 0));
      g.stroke();
      xx += word + 4 + r() * 4;
    }
  }
}
function noiseLand(r) {
  // a value-noise field for continents
  const N = 32, v = Array.from({ length: N * N }, () => r());
  const at = (i, j) => v[((j % N) + N) % N * N + ((i % N) + N) % N];
  return (x, y) => {
    let s = 0, a = 1, f = 1;
    for (let o = 0; o < 4; o++) {
      const X = x * f * 6, Y = y * f * 6, i = Math.floor(X), j = Math.floor(Y), u = X - i, w = Y - j;
      const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w);
      s += a * ((at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sw) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sw);
      a *= 0.5; f *= 2;
    }
    return s / 1.875;
  };
}

function paintAtlas(g) {
  const r = rng(1660);
  g.fillStyle = '#808080'; g.fillRect(0, 0, AS, AS);
  // Book spines: calf, morocco, vellum; raised bands, gilt, title labels, rubbed edges.
  const calf = [[22, 45, 22], [16, 40, 16], [8, 48, 20], [28, 38, 26], [0, 45, 22], [35, 30, 18], [25, 20, 12], [40, 20, 30], [12, 55, 28], [60, 15, 20]];
  for (let i = 0; i < 32; i++) {
    const x = i * 32, vellum = r() < 0.16;
    const [h, s, l] = vellum ? [42, 35, 78] : calf[Math.floor(r() * calf.length)];
    const grad = g.createLinearGradient(x, 0, x + 32, 0);
    grad.addColorStop(0, hsl(h, s, l * 0.55)); grad.addColorStop(0.35, hsl(h, s, l * 1.08)); grad.addColorStop(0.65, hsl(h, s, l)); grad.addColorStop(1, hsl(h, s, l * 0.5));
    g.fillStyle = grad; g.fillRect(x, 0, 32, 256);
    speckle(g, r, x, 0, 32, 256, 160, (q) => (q < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,210,0.07)'), 2);
    if (vellum) {
      scribble(g, r, x + 9, 40, 14, 9, 3, 'rgba(60,40,20,0.8)', 1);
      g.save(); g.translate(x + 16, 120); g.rotate(-PI / 2); g.fillStyle = 'rgba(70,40,20,0.75)'; g.font = 'italic 13px Georgia, serif'; g.fillText(['Hist.', 'Opera', 'Exper.', 'Math.'][i % 4], -18, 4); g.restore();
    } else {
      const bands = 4 + Math.floor(r() * 2), top = 18, step = (256 - 36) / (bands + 1);
      for (let b = 1; b <= bands; b++) {
        const y = top + b * step;
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, y - 3, 32, 2);
        g.fillStyle = 'rgba(255,235,200,0.25)'; g.fillRect(x, y - 1, 32, 3);
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 2, 32, 1);
        if (r() < 0.6) { g.fillStyle = 'rgba(200,160,70,0.55)'; g.fillRect(x + 4, y - 4, 24, 1); g.fillRect(x + 4, y + 3, 24, 1); }
      }
      if (r() < 0.75) {
        const y = top + step * 1.15, lh = step * 0.7;
        g.fillStyle = r() < 0.5 ? 'rgba(110,24,18,0.95)' : 'rgba(24,20,16,0.9)'; g.fillRect(x + 4, y, 24, lh);
        g.fillStyle = 'rgba(214,176,90,0.9)';
        for (let k = 0; k < 2; k++) g.fillRect(x + 7 + r() * 3, y + lh * (0.3 + k * 0.3), 12 + r() * 6, 2);
      }
      if (r() < 0.5) { g.fillStyle = 'rgba(214,176,90,0.6)'; for (let k = 0; k < 5; k++) g.fillRect(x + 8 + k * 4, 248 - 10, 2, 2); }
    }
    g.fillStyle = 'rgba(255,240,220,0.12)'; g.fillRect(x, 0, 32, 4); g.fillRect(x, 252, 32, 4);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, 0, 1, 256); g.fillRect(x + 31, 0, 1, 256);
  }
  // Page edges, a neutral cover leather, white, clay.
  let R0 = ATLAS.pages; g.fillStyle = '#d9caa6'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let y = 0; y < R0.h; y += 2) { g.fillStyle = `rgba(90,70,40,${0.05 + r() * 0.12})`; g.fillRect(R0.x, R0.y + y, R0.w, 1); }
  R0 = ATLAS.leather; g.fillStyle = '#c4bcb2'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 2500, (q) => (q < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)'), 3);
  R0 = ATLAS.white; g.fillStyle = '#f4f2ee'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 600, () => 'rgba(0,0,0,0.04)', 4);
  R0 = ATLAS.clay; g.fillStyle = '#d8d0c4'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 1800, (q) => (q < 0.6 ? 'rgba(60,40,20,0.12)' : 'rgba(255,255,255,0.12)'), 2.5);
  for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(R0.x, R0.y + r() * R0.h, R0.w, 2 + r() * 3); }
  // Manuscripts: a page of handwriting with a figure; a printed page with an engraved plate.
  R0 = ATLAS.ms1; g.fillStyle = '#e6d8b4'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  scribble(g, r, R0.x + 18, R0.y + 26, R0.w - 36, 11, 9);
  g.strokeStyle = 'rgba(52,34,18,0.8)'; g.lineWidth = 1.4;
  g.beginPath(); g.arc(R0.x + 80, R0.y + 175, 38, 0, PI * 2); g.stroke();
  g.beginPath(); g.moveTo(R0.x + 30, R0.y + 175); g.lineTo(R0.x + 220, R0.y + 150); g.moveTo(R0.x + 80, R0.y + 125); g.lineTo(R0.x + 80, R0.y + 225); g.stroke();
  scribble(g, r, R0.x + 135, R0.y + 175, 90, 10, 5);
  g.fillStyle = 'rgba(120,90,40,0.12)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(R0.x + r() * R0.w, R0.y + r() * R0.h, 6 + r() * 20, 0, 7); g.fill(); }
  R0 = ATLAS.ms2; g.fillStyle = '#e8dcc0'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (const cx of [16, 134]) for (let l = 0; l < 20; l++) { g.fillStyle = 'rgba(30,24,18,0.55)'; g.fillRect(R0.x + cx, R0.y + 18 + l * 11, 104 - (l % 7 === 6 ? 50 : r() * 6), 3); }
  g.fillStyle = '#e8dcc0'; g.fillRect(R0.x + 134, R0.y + 90, 106, 100);
  g.strokeStyle = 'rgba(30,24,18,0.7)'; g.lineWidth = 1; g.strokeRect(R0.x + 138, R0.y + 94, 98, 92);
  for (let i = 0; i < 70; i++) { const x = R0.x + 140 + r() * 94, y = R0.y + 96 + r() * 88; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + 4); g.stroke(); }
  g.beginPath(); g.arc(R0.x + 187, R0.y + 128, 22, 0, PI * 2); g.stroke();
  g.fillStyle = 'rgba(150,30,20,0.8)'; g.font = 'bold 16px Georgia, serif'; g.fillText('EXPERIMENTA', R0.x + 18, R0.y + 12 + 2);
  // Labels: paper slips, a ruled border, a word in ink.
  const words = ['Sal Ammon.', 'Aqua fort.', 'Vitriol', 'Ol. Tart.', 'Merc. calc.', 'Spir. Vini', 'Nitre', 'Sal Tart.', 'Alum', 'Sulph.', 'Antim.', 'Cinnabar', 'Borax', 'Aq. Regia', 'Minium', 'Calx'];
  for (let i = 0; i < 16; i++) {
    const L = label(i), x = L.x, y = L.y;
    g.fillStyle = hsl(40, 30 + r() * 15, 82 + r() * 8); g.fillRect(x + 2, y + 2, L.w - 4, L.h - 4);
    g.strokeStyle = 'rgba(40,28,14,0.8)'; g.lineWidth = 1.5; g.strokeRect(x + 7, y + 7, L.w - 14, L.h - 14);
    g.fillStyle = 'rgba(40,26,12,0.9)'; g.font = 'italic 18px Georgia, serif'; g.textAlign = 'center'; g.fillText(words[i], x + L.w / 2, y + L.h / 2 + 6); g.textAlign = 'start';
    speckle(g, r, x, y, L.w, L.h, 30, () => 'rgba(100,70,30,0.15)', 3);
  }
  // A paper scale: inches and tenths.
  R0 = ATLAS.scale; g.fillStyle = '#e6dab8'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  g.fillStyle = 'rgba(30,20,10,0.85)';
  for (let k = 0; k <= 100; k++) { const y = R0.y + 6 + k * 5; g.fillRect(R0.x + 70, y, k % 10 ? 18 : 40, k % 5 ? 1 : 2); if (k % 10 === 0) { g.font = '14px Georgia, serif'; g.fillText(String(30 - k / 10 * 3), R0.x + 30, y + 5); } }
  // Wax, charcoal, sacking, sand, tin foil, cork.
  R0 = ATLAS.wax; let gr = g.createLinearGradient(R0.x, 0, R0.x + R0.w, 0);
  gr.addColorStop(0, '#d8c8a2'); gr.addColorStop(0.5, '#f2e8d0'); gr.addColorStop(1, '#d8c8a2'); g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(255,250,235,0.5)'; const x = R0.x + r() * R0.w; g.fillRect(x, R0.y, 3 + r() * 4, 30 + r() * 90); }
  R0 = ATLAS.coal; g.fillStyle = '#121010'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 160; i++) { const x = R0.x + r() * R0.w, y = R0.y + r() * R0.h, s = 6 + r() * 16; g.fillStyle = `rgba(${40 + r() * 30},${40 + r() * 30},${46 + r() * 30},0.9)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + s * 0.3); g.lineTo(x + s * 0.7, y + s); g.lineTo(x - s * 0.2, y + s * 0.6); g.fill(); }
  R0 = ATLAS.sack; g.fillStyle = '#9c8662'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let y = 0; y < R0.h; y += 4) { g.fillStyle = 'rgba(60,45,25,0.25)'; g.fillRect(R0.x, R0.y + y, R0.w, 1.5); }
  for (let x = 0; x < R0.w; x += 4) { g.fillStyle = 'rgba(60,45,25,0.2)'; g.fillRect(R0.x + x, R0.y, 1.5, R0.h); }
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 600, () => 'rgba(220,200,160,0.15)', 2);
  R0 = ATLAS.sand; g.fillStyle = '#c4aa78'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 5000, (q) => (q < 0.5 ? 'rgba(80,60,30,0.3)' : 'rgba(255,240,210,0.3)'), 1.6);
  R0 = ATLAS.foil; g.fillStyle = '#b8b8b4'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,40,40'},0.18)`; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = R0.x + r() * R0.w, y = R0.y + r() * R0.h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60); g.stroke(); }
  R0 = ATLAS.cork; g.fillStyle = '#a07c52'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 900, (q) => (q < 0.6 ? 'rgba(60,36,16,0.45)' : 'rgba(220,190,140,0.3)'), 2.5);
  // The terrestrial globe: old paper seas, coasts from a noise field, a graticule, a cartouche.
  R0 = ATLAS.earth;
  const land = noiseLand(rng(31));
  const img = g.createImageData(R0.w, R0.h);
  for (let y = 0; y < R0.h; y++) for (let x = 0; x < R0.w; x++) {
    const lat = Math.abs(y / R0.h - 0.5) * 2, n = land(x / R0.w * 2, y / R0.h) - lat * 0.18, i = (y * R0.w + x) * 4;
    const isLand = n > 0.54, coast = Math.abs(n - 0.54) < 0.012;
    let c = isLand ? [196, 170, 118] : [214, 200, 160];
    if (isLand) c = c.map((v) => v - (n - 0.54) * 140);
    if (coast) c = [90, 62, 32];
    if (!isLand && Math.abs(n - 0.5) < 0.006) c = [160, 140, 104];
    const e = 1 - 0.25 * lat ** 3;
    img.data[i] = c[0] * e; img.data[i + 1] = c[1] * e; img.data[i + 2] = c[2] * e; img.data[i + 3] = 255;
  }
  const tmpE = canvas(R0.w, R0.h); tmpE.getContext('2d').putImageData(img, 0, 0); g.drawImage(tmpE, R0.x, R0.y);
  g.strokeStyle = 'rgba(80,50,24,0.45)'; g.lineWidth = 1;
  for (let k = 1; k < 12; k++) { g.beginPath(); g.moveTo(R0.x + k * R0.w / 12, R0.y); g.lineTo(R0.x + k * R0.w / 12, R0.y + R0.h); g.stroke(); }
  for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(R0.x, R0.y + k * R0.h / 6); g.lineTo(R0.x + R0.w, R0.y + k * R0.h / 6); g.stroke(); }
  g.strokeStyle = 'rgba(140,40,30,0.6)'; g.beginPath(); g.moveTo(R0.x, R0.y + R0.h / 2); g.lineTo(R0.x + R0.w, R0.y + R0.h / 2); g.stroke();
  // The celestial globe: deep blue, gilt stars and figures' outlines.
  R0 = ATLAS.sky; gr = g.createLinearGradient(0, R0.y, 0, R0.y + R0.h);
  gr.addColorStop(0, '#16203a'); gr.addColorStop(0.5, '#243256'); gr.addColorStop(1, '#16203a'); g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 420; i++) { const s = r() < 0.08 ? 3 : r() < 0.3 ? 2 : 1; g.fillStyle = `rgba(232,200,120,${0.5 + r() * 0.5})`; g.fillRect(R0.x + r() * R0.w, R0.y + r() * R0.h, s, s); }
  g.strokeStyle = 'rgba(210,170,90,0.35)'; g.lineWidth = 1;
  for (let c = 0; c < 18; c++) { let x = R0.x + r() * R0.w, y = R0.y + 20 + r() * (R0.h - 40); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = 'rgba(220,180,100,0.5)'; for (let k = 1; k < 12; k++) { g.beginPath(); g.moveTo(R0.x + k * R0.w / 12, R0.y); g.lineTo(R0.x + k * R0.w / 12, R0.y + R0.h); g.stroke(); }
  g.beginPath(); g.moveTo(R0.x, R0.y + R0.h / 2); g.lineTo(R0.x + R0.w, R0.y + R0.h / 2); g.stroke();
  // The blackboard: chalk diagrams of a pile, a trough of cells, a needle over a wire, the two gases.
  R0 = ATLAS.board; g.fillStyle = '#1c2220'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(200,210,200,${0.02 + r() * 0.04})`; g.beginPath(); g.ellipse(R0.x + r() * R0.w, R0.y + r() * R0.h, 40 + r() * 140, 10 + r() * 40, r() * PI, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(235,235,225,0.82)'; g.fillStyle = 'rgba(235,235,225,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
  g.font = 'italic 34px Georgia, serif';
  g.fillText('The Pile', R0.x + 60, R0.y + 64);
  for (let k = 0; k < 9; k++) { const y = R0.y + 100 + k * 26; g.strokeRect(R0.x + 70, y, 110, 10); g.fillRect(R0.x + 70, y + 12, 110, 3); }
  g.font = 'italic 24px Georgia, serif'; g.fillText('zinc', R0.x + 196, R0.y + 112); g.fillText('wet card', R0.x + 196, R0.y + 140); g.fillText('copper', R0.x + 196, R0.y + 168);
  g.beginPath(); g.moveTo(R0.x + 125, R0.y + 100); g.bezierCurveTo(R0.x + 125, R0.y + 40, R0.x + 330, R0.y + 40, R0.x + 330, R0.y + 200); g.lineTo(R0.x + 330, R0.y + 360); g.bezierCurveTo(R0.x + 330, R0.y + 420, R0.x + 125, R0.y + 420, R0.x + 125, R0.y + 340); g.stroke();
  g.font = 'italic 34px Georgia, serif'; g.fillText('Water', R0.x + 430, R0.y + 64);
  g.beginPath(); g.moveTo(R0.x + 430, R0.y + 330); g.lineTo(R0.x + 700, R0.y + 330); g.lineTo(R0.x + 700, R0.y + 260); g.moveTo(R0.x + 430, R0.y + 330); g.lineTo(R0.x + 430, R0.y + 260); g.stroke();
  g.strokeRect(R0.x + 480, R0.y + 140, 40, 170); g.strokeRect(R0.x + 610, R0.y + 200, 40, 110);
  g.font = 'italic 24px Georgia, serif'; g.fillText('2 vol.', R0.x + 470, R0.y + 130); g.fillText('1 vol.', R0.x + 600, R0.y + 190);
  g.fillText('inflammable air', R0.x + 430, R0.y + 380); g.fillText('vital air', R0.x + 600, R0.y + 410);
  g.font = 'italic 34px Georgia, serif'; g.fillText('The Needle', R0.x + 770, R0.y + 64);
  g.beginPath(); g.arc(R0.x + 880, R0.y + 220, 80, 0, PI * 2); g.stroke();
  g.beginPath(); g.moveTo(R0.x + 830, R0.y + 260); g.lineTo(R0.x + 930, R0.y + 180); g.stroke();
  g.beginPath(); g.moveTo(R0.x + 770, R0.y + 220); g.lineTo(R0.x + 990, R0.y + 220); g.stroke();
  g.font = 'italic 22px Georgia, serif'; g.fillText('N', R0.x + 935, R0.y + 175);
  g.fillStyle = 'rgba(235,235,225,0.4)'; for (let i = 0; i < 5; i++) g.fillRect(R0.x + 760 + r() * 200, R0.y + 330 + i * 30, 120 + r() * 80, 3);
  // A wall map: two hemispheres on old paper, a border, a cartouche.
  R0 = ATLAS.chart; g.fillStyle = '#d8c6a0'; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  g.strokeStyle = 'rgba(60,40,20,0.85)'; g.lineWidth = 6; g.strokeRect(R0.x + 10, R0.y + 10, R0.w - 20, R0.h - 20); g.lineWidth = 1.5; g.strokeRect(R0.x + 22, R0.y + 22, R0.w - 44, R0.h - 44);
  const land2 = noiseLand(rng(77));
  for (const [cx, cy] of [[R0.x + 140, R0.y + 270], [R0.x + 372, R0.y + 270]]) {
    const rad = 108, im = g.createImageData(rad * 2, rad * 2);
    for (let y = 0; y < rad * 2; y++) for (let x = 0; x < rad * 2; x++) {
      const dx = x - rad, dy = y - rad, i = (y * rad * 2 + x) * 4;
      if (dx * dx + dy * dy > rad * rad) { im.data[i + 3] = 0; continue; }
      const n = land2((x + cx) / 300, (y + cy) / 300), isL = n > 0.53;
      const c = isL ? [170, 140, 90] : [208, 194, 156];
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    const tmp = canvas(rad * 2); tmp.getContext('2d').putImageData(im, 0, 0); g.drawImage(tmp, cx - rad, cy - rad);
    g.strokeStyle = 'rgba(60,40,20,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, rad, 0, PI * 2); g.stroke();
    g.lineWidth = 0.8; for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(cx, cy, Math.abs(k) * rad / 3 + 0.1, rad, 0, 0, PI * 2); g.stroke(); g.beginPath(); g.moveTo(cx - rad, cy + k * rad / 3); g.lineTo(cx + rad, cy + k * rad / 3); g.stroke(); }
  }
  g.fillStyle = 'rgba(60,40,20,0.85)'; g.font = 'italic 30px Georgia, serif'; g.textAlign = 'center'; g.fillText('Orbis Terrarum', R0.x + R0.w / 2, R0.y + 90); g.textAlign = 'start';
  // An old portrait, darkened with varnish.
  R0 = ATLAS.picture; gr = g.createRadialGradient(R0.x + 256, R0.y + 200, 20, R0.x + 256, R0.y + 260, 320);
  gr.addColorStop(0, '#4a3826'); gr.addColorStop(1, '#140e08'); g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  g.fillStyle = '#100c08'; g.beginPath(); g.moveTo(R0.x + 90, R0.y + 512); g.quadraticCurveTo(R0.x + 120, R0.y + 300, R0.x + 256, R0.y + 290); g.quadraticCurveTo(R0.x + 392, R0.y + 300, R0.x + 422, R0.y + 512); g.fill();
  g.fillStyle = 'rgba(220,210,190,0.75)'; g.beginPath(); g.moveTo(R0.x + 190, R0.y + 300); g.lineTo(R0.x + 322, R0.y + 300); g.lineTo(R0.x + 300, R0.y + 345); g.lineTo(R0.x + 212, R0.y + 345); g.fill();
  gr = g.createRadialGradient(R0.x + 250, R0.y + 200, 5, R0.x + 256, R0.y + 210, 75); gr.addColorStop(0, '#b08a6a'); gr.addColorStop(0.7, '#7a5a40'); gr.addColorStop(1, 'rgba(60,40,26,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(R0.x + 256, R0.y + 210, 58, 76, 0, 0, PI * 2); g.fill();
  g.fillStyle = 'rgba(30,20,12,0.85)'; g.beginPath(); g.ellipse(R0.x + 256, R0.y + 150, 82, 64, 0, PI, PI * 2); g.fill();
  g.beginPath(); g.ellipse(R0.x + 196, R0.y + 230, 26, 90, 0.1, 0, PI * 2); g.ellipse(R0.x + 316, R0.y + 230, 26, 90, -0.1, 0, PI * 2); g.fill();
  speckle(g, r, R0.x, R0.y, R0.w, R0.h, 3000, () => 'rgba(255,220,160,0.04)', 2);
  for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 0.6; g.beginPath(); const x = R0.x + r() * R0.w, y = R0.y + r() * R0.h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 40); g.stroke(); }
}

function paintGlow(g) {
  g.fillStyle = '#000'; g.fillRect(0, 0, GS, GS);
  // A candle flame: blue at the root, a white core, a yellow body, an orange tip.
  let R0 = GLOW.flame;
  const flame = (cx, by, w, h, cols) => {
    g.save(); g.translate(cx, by);
    const gr = g.createRadialGradient(0, -h * 0.32, 0, 0, -h * 0.32, h * 0.62);
    cols.forEach(([t, c]) => gr.addColorStop(t, c));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -h); g.bezierCurveTo(w * 0.55, -h * 0.55, w * 0.62, -h * 0.08, 0, 0); g.bezierCurveTo(-w * 0.62, -h * 0.08, -w * 0.55, -h * 0.55, 0, -h); g.fill();
    g.restore();
  };
  g.filter = 'blur(3px)';
  flame(R0.x + 64, R0.y + 236, 70, 200, [[0, 'rgba(255,250,235,1)'], [0.35, 'rgba(255,214,120,0.95)'], [0.7, 'rgba(255,130,30,0.6)'], [1, 'rgba(120,30,0,0)']]);
  g.filter = 'none';
  let gr = g.createRadialGradient(R0.x + 64, R0.y + 228, 0, R0.x + 64, R0.y + 228, 22); gr.addColorStop(0, 'rgba(80,120,255,0.6)'); gr.addColorStop(1, 'rgba(0,0,80,0)'); g.fillStyle = gr; g.fillRect(R0.x, R0.y + 200, 128, 56);
  // Halo and spot.
  for (const [R1, k] of [[GLOW.halo, 0.55], [GLOW.spot, 1]]) {
    gr = g.createRadialGradient(R1.x + 64, R1.y + 64, 0, R1.x + 64, R1.y + 64, 64);
    gr.addColorStop(0, `rgba(255,255,255,${k})`); gr.addColorStop(k === 1 ? 0.25 : 0.2, `rgba(255,255,255,${k * 0.55})`); gr.addColorStop(k === 1 ? 0.45 : 0.6, `rgba(255,255,255,${k * 0.08})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(R1.x, R1.y, 128, 128);
  }
  // Newton's spectrum: an oblong of colours, red at the foot (least bent), violet at the head.
  R0 = GLOW.spectrum;
  const spec = [[0, '#6a1aff'], [0.14, '#3a40ff'], [0.3, '#1aa0ff'], [0.46, '#30ff60'], [0.6, '#e8ff30'], [0.72, '#ffb020'], [0.86, '#ff3a10'], [1, '#a00808']];
  const c2 = canvas(64, 256), h = c2.getContext('2d');
  gr = h.createLinearGradient(0, 16, 0, 240); spec.forEach(([t, c]) => gr.addColorStop(t, c)); h.fillStyle = gr;
  h.beginPath(); h.roundRect ? h.roundRect(14, 14, 36, 228, 18) : h.rect(14, 14, 36, 228); h.fill();
  g.filter = 'blur(5px)'; g.drawImage(c2, R0.x, R0.y); g.filter = 'none';
  // The fan of colours spreading from the prism: colours across, soft at the edges.
  R0 = GLOW.fan;
  gr = g.createLinearGradient(R0.x, 0, R0.x + R0.w, 0); spec.forEach(([t, c]) => gr.addColorStop(t, c)); g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  gr = g.createLinearGradient(R0.x, 0, R0.x + R0.w, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  // A gas flame: a flat fishtail, blue at the burner.
  R0 = GLOW.gas;
  g.filter = 'blur(2px)';
  gr = g.createRadialGradient(R0.x + 64, R0.y + 70, 0, R0.x + 64, R0.y + 70, 56); gr.addColorStop(0, 'rgba(255,248,225,1)'); gr.addColorStop(0.45, 'rgba(255,210,120,0.85)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(R0.x + 64, R0.y + 66, 52, 34, 0, 0, PI * 2); g.fill();
  g.fillStyle = 'rgba(60,110,255,0.7)'; g.beginPath(); g.ellipse(R0.x + 64, R0.y + 104, 14, 8, 0, 0, PI * 2); g.fill();
  g.filter = 'none';
  // Embers: a bed of glowing coals with dark crusts.
  R0 = GLOW.embers; const r = rng(9);
  for (let i = 0; i < 260; i++) {
    const x = R0.x + r() * R0.w, y = R0.y + 10 + r() * (R0.h - 20), s = 6 + r() * 14, hot = r();
    gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, hot > 0.6 ? 'rgba(255,200,90,0.95)' : 'rgba(255,90,20,0.8)'); gr.addColorStop(0.7, 'rgba(160,30,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(R0.x + r() * R0.w, R0.y + r() * R0.h, 2 + r() * 6, 0, 7); g.fill(); }
  // A fire: tongues of flame rising from the coals.
  R0 = GLOW.fire;
  g.filter = 'blur(4px)';
  for (let i = 0; i < 14; i++) {
    const x = R0.x + 30 + r() * (R0.w - 60), h2 = 90 + r() * 140;
    flame(x, R0.y + R0.h - 8, 40 + r() * 40, h2, [[0, 'rgba(255,240,200,0.9)'], [0.35, 'rgba(255,170,60,0.7)'], [0.75, 'rgba(230,80,10,0.4)'], [1, 'rgba(80,10,0,0)']]);
  }
  g.filter = 'none';
  gr = g.createLinearGradient(0, R0.y + R0.h - 50, 0, R0.y + R0.h); gr.addColorStop(0, 'rgba(255,120,30,0)'); gr.addColorStop(1, 'rgba(255,150,50,0.9)'); g.fillStyle = gr; g.fillRect(R0.x, R0.y + R0.h - 50, R0.w, 50);
  // A furnace mouth: white-hot at its heart, orange to the brick.
  R0 = GLOW.mouth;
  gr = g.createRadialGradient(R0.x + 128, R0.y + 90, 4, R0.x + 128, R0.y + 80, 120);
  gr.addColorStop(0, 'rgba(255,245,210,1)'); gr.addColorStop(0.3, 'rgba(255,190,80,1)'); gr.addColorStop(0.7, 'rgba(230,80,10,0.9)'); gr.addColorStop(1, 'rgba(90,14,0,0.8)');
  g.fillStyle = gr; g.fillRect(R0.x, R0.y, R0.w, R0.h);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,230,160' : '80,10,0'},0.35)`; g.beginPath(); g.arc(R0.x + r() * R0.w, R0.y + 70 + r() * 58, 3 + r() * 9, 0, 7); g.fill(); }
}

/** Window glass for one light of a window, by period: lit from outside. */
function paintWindow(g, kind, W, H) {
  const r = rng(kind.length * 97);
  // the light outside: a pale sky above, a darker, greener world below, softly out of focus
  let gr = g.createLinearGradient(0, 0, 0, H);
  if (kind === 'lab1800') { gr.addColorStop(0, '#3a4a6a'); gr.addColorStop(0.55, '#5a6278'); gr.addColorStop(0.7, '#6a5a50'); gr.addColorStop(1, '#1a1c22'); }
  else { gr.addColorStop(0, '#f2f4f6'); gr.addColorStop(0.5, '#dfe6ec'); gr.addColorStop(0.72, '#bcc8b8'); gr.addColorStop(1, '#8a9a80'); }
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (kind === 'lab1800') {
    // roofs and chimneys against the dusk, a lit window or two
    g.fillStyle = '#1c1e26';
    let x = 0;
    while (x < W) { const w = 30 + r() * 60, h = H * (0.3 + r() * 0.12); g.fillRect(x, H - h, w, h); if (r() < 0.5) g.fillRect(x + w * 0.3, H - h - 18, 8, 18); x += w; }
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,190,90,0.7)'; g.fillRect(r() * W, H * (0.75 + r() * 0.15), 5, 7); }
  }
  // the glass itself: each pane slightly different, with seeds and ripples
  const panes = [];
  if (kind === 'lab1660') {
    // diamond quarries in lead cames
    const s = W / 4;
    for (let i = -6; i < 12; i++) for (let j = -2; j < 16; j++) panes.push([i * s + (j % 2) * s / 2, j * s * 0.8, s, s * 0.8]);
    for (const [x, y, w, h] of panes) { g.fillStyle = `rgba(${200 + r() * 40},${220 + r() * 30},${200 + r() * 30},${0.08 + r() * 0.14})`; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w, y + h / 2); g.lineTo(x + w / 2, y + h); g.lineTo(x, y + h / 2); g.fill(); }
    g.strokeStyle = '#2a2a28'; g.lineWidth = 3.2;
    for (const [x, y, w, h] of panes) { g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w, y + h / 2); g.lineTo(x + w / 2, y + h); g.lineTo(x, y + h / 2); g.closePath(); g.stroke(); }
    // the iron saddle bars across
    g.fillStyle = '#1a1a18'; for (let k = 1; k < 4; k++) g.fillRect(0, (H * k) / 4 - 2, W, 4);
  } else {
    const cols = kind === 'lab1700' ? 2 : 3, rows = kind === 'lab1700' ? 4 : 4, pw = W / cols, ph = H / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * pw, y = j * ph;
      g.fillStyle = `rgba(${210 + r() * 30},${225 + r() * 20},${215 + r() * 25},${0.06 + r() * 0.1})`; g.fillRect(x, y, pw, ph);
      if (kind === 'lab1700' && r() < 0.25) { gr = g.createRadialGradient(x + pw / 2, y + ph / 2, 1, x + pw / 2, y + ph / 2, pw * 0.3); gr.addColorStop(0, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.5, 'rgba(120,140,120,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, pw, ph); }
      for (let k = 0; k < 6; k++) { g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + r() * ph); g.quadraticCurveTo(x + pw / 2, y + r() * ph, x + pw, y + r() * ph); g.stroke(); }
    }
    g.fillStyle = kind === 'lab1700' ? '#3a2c1e' : '#2c2018';
    const bar = kind === 'lab1700' ? 7 : 6;
    for (let i = 1; i < cols; i++) g.fillRect(i * pw - bar / 2, 0, bar, H);
    for (let j = 1; j < rows; j++) g.fillRect(0, j * ph - bar / 2, W, bar);
  }
  speckle(g, r, 0, 0, W, H, 300, () => 'rgba(255,255,255,0.18)', 1.5);
}

const texCache = new Map();
function canvasTex(key, w, h, paint, { srgb = true } = {}) {
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(w, h);
  if (!c) return null;
  const g = c.getContext('2d');
  g.save(); g.scale(w / (key.startsWith('atlas') ? AS : key.startsWith('glow') ? GS : w), h / (key.startsWith('atlas') ? AS : key.startsWith('glow') ? GS : h));
  paint(g);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/**
 * The materials one lab is dressed in, made on first use: get(key) -> material. Surface names
 * (planks, timber, brick, stone, iron, plaster, brass, flags, panel) are the painted surfaces;
 * also mahogany, oak, copper, pewter (and quicksilver), atlas, glass, glow and window.
 * tick(t) flickers the flames. dispose() frees the materials (the painted textures are kept).
 */
export function labMaterials(kind, quality = 'high', { windowLight = 1.6 } = {}) {
  const made = new Map(), px = quality === 'low' ? 1024 : 2048;
  const glowBase = new THREE.Color(1, 1, 1).multiplyScalar(2.4);
  const make = (key) => {
    switch (key) {
      case 'mahogany': return surfaceMaterial('timber', { color: 0xa0604a }, 'mahogany');
      case 'oak': return surfaceMaterial('timber', { color: 0xc8a888 }, 'oak');
      case 'copper': return surfaceMaterial('brass', { color: 0xf0a088 }, 'copper');
      case 'pewter': return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.32 });
      case 'atlas': return new THREE.MeshStandardMaterial({ map: canvasTex(`atlas-${px}`, px, px, paintAtlas), vertexColors: true, roughness: 0.78, metalness: 0 });
      case 'glass': return new THREE.MeshPhysicalMaterial({ color: 0x4a524c, vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0, ior: 1.5, specularIntensity: 1, clearcoat: 0.6, clearcoatRoughness: 0.03, depthWrite: false, envMapIntensity: 2.2, side: THREE.DoubleSide });
      case 'glow': {
        const m = new THREE.MeshBasicMaterial({ map: canvasTex('glow-512', 512, 512, paintGlow), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        m.color.copy(glowBase);
        return m;
      }
      case 'window': {
        const m = new THREE.MeshBasicMaterial({ map: canvasTex(`window-${kind}`, 256, 512, (g) => paintWindow(g, kind, 256, 512)), fog: false });
        m.color.setScalar(windowLight);
        return m;
      }
      default: return surfaceMaterial(key);
    }
  };
  return {
    get(key) { if (!made.has(key)) { const m = make(key); m.name = key; made.set(key, m); } return made.get(key); },
    tick(t) {
      const g = made.get('glow');
      if (g) g.color.copy(glowBase).multiplyScalar(1 + 0.07 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 17.9 + 1.3) + 0.03 * Math.sin(t * 29.1));
    },
    dispose() { for (const m of made.values()) m.dispose(); made.clear(); },
  };
}

// Pieces that never cast or catch shadows: light, glass and the glow of a window.
const NO_SHADOW = new Set(['glass', 'glow', 'window']);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Remap a geometry's 0..1 UVs into an atlas region. */
export function toRegion(geo, r) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
  return geo;
}

/**
 * A box whose six faces (+x, -x, +y, -y, +z, -z) each take an atlas region and a colour:
 * faces[i] = {r, c} (r a region, c a colour) or null for the whole `fallback`.
 */
export function faceBox(w, h, d, faces, fallback = { r: ATLAS.white, c: 0xffffff }) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, col = new Float32Array(uv.count * 3);
  for (let f = 0; f < 6; f++) {
    const { r, c } = faces[f] ?? fallback;
    _c.set(c ?? 0xffffff);
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
      col.set([_c.r, _c.g, _c.b], i * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A lathe from [radius, y] pairs; UVs 0..1 round and along. */
export function lathe(pts, seg = 16, phiStart = 0, phiLength = PI * 2) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg, phiStart, phiLength);
}

/**
 * Gathers pieces per material and merges them, one mesh a material.
 * add(key, geo, at, {color, rect}): at {x, y, z, rx, ry, rz, sx, sy, sz}; color tints the piece
 * (vertex colour; ignored by the painted surfaces); rect maps its 0..1 UVs into an atlas region.
 * Each piece's world box is kept in `pieces` as {key, box, tag} for the layout tests.
 */
export function createDresser(matFor) {
  const parts = new Map(), pieces = [];
  let tag = '';
  const d = {
    pieces,
    /** Name the pieces that follow (for the tests' messages). */
    tag(t) { tag = t; return d; },
    add(key, geo, at = {}, o = {}) {
      if (geo.index) { const f = geo.toNonIndexed(); geo.dispose(); geo = f; }
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      if (o.rect) toRegion(geo, o.rect);
      if (!geo.attributes.color) {
        _c.set(o.color ?? 0xffffff);
        const n = geo.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.set([_c.r, _c.g, _c.b], i * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      _m.compose(_p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, at.order ?? 'XYZ')), _s.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1));
      if (at.matrix) _m.premultiply(at.matrix);
      geo.applyMatrix4(_m);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingBox();
      pieces.push({ key, box: geo.boundingBox.clone(), tag });
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(geo);
      return geo;
    },
    /** A box w x h x d whose bottom centre sits at (x, y, z), turned ry; UVs in metres for surfaces. */
    box(key, w, h, d2, x, y, z, ry = 0, o = {}) {
      const geo = o.rect || o.atlas ? new THREE.BoxGeometry(w, h, d2) : uvBox(w, h, d2, TILE_M[key] ?? TILE_M[SURF_OF[key]] ?? 1, GRAINED.has(SURF_OF[key] ?? key));
      return d.add(key, geo, { x, y: y + h / 2, z, ry, ...(o.at ?? {}) }, o);
    },
    /** An upright cylinder (or cone) whose base sits at (x, y, z). */
    cyl(key, rt, rb, h, x, y, z, seg = 12, o = {}) {
      const geo = o.rect || o.atlas ? new THREE.CylinderGeometry(rt, rb, h, seg) : uvCylinder(rt, rb, h, seg, TILE_M[key] ?? TILE_M[SURF_OF[key]] ?? 1);
      return d.add(key, geo, { x, y: y + h / 2, z, ...(o.at ?? {}) }, o);
    },
    /** A rod from point a to point b ([x, y, z]), radius r (o.r2 at b, for a taper). */
    rod(key, a, b, r, seg = 8, o = {}) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
      const geo = o.rect || o.atlas ? new THREE.CylinderGeometry(o.r2 ?? r, r, len, seg) : uvCylinder(o.r2 ?? r, r, len, seg, TILE_M[key] ?? TILE_M[SURF_OF[key]] ?? 1);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
      return d.add(key, geo, { matrix: m }, o);
    },
    /** Build: one mesh per material, in a group. */
    build(name) {
      const group = new THREE.Group();
      group.name = name;
      for (const [key, list] of parts) {
        const geo = mergeGeometries(list, false);
        for (const g of list) g.dispose();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, matFor(key));
        mesh.name = key;
        if (NO_SHADOW.has(key)) mesh.userData.noShadow = true;
        if (key === 'glass') mesh.renderOrder = 3;
        if (key === 'glow') mesh.renderOrder = 6;
        group.add(mesh);
      }
      parts.clear();
      return group;
    },
  };
  return d;
}
// Tinted surfaces tile like the surface they are painted from.
const SURF_OF = { mahogany: 'timber', oak: 'timber', copper: 'brass' };

// ── Shared pieces.

/** A flame of crossed quads (and a halo) standing at (x, y, z), h tall. kind: flame | gas. */
export function flame(d, x, y, z, h = 0.05, { kind = 'flame', halo = true, color = 0xffffff } = {}) {
  const R = kind === 'gas' ? GLOW.gas : GLOW.flame, w = kind === 'gas' ? h * 1.1 : h * 0.5;
  for (const ry of [0, PI / 2]) {
    const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
    d.add('glow', g, { x, y, z, ry }, { rect: R, color });
  }
  if (halo) for (const ry of [PI / 4, -PI / 4]) {
    const g = new THREE.PlaneGeometry(h * 3.2, h * 3.2);
    d.add('glow', g, { x, y: y + h * 0.45, z, ry }, { rect: GLOW.halo, color: new THREE.Color(color).multiplyScalar(0.35) });
  }
}

/** A candle of wax standing at (x, y, z), its flame on top; returns the flame's height. */
export function candle(d, x, y, z, h = 0.18, r = 0.012, { lit = true } = {}) {
  d.cyl('atlas', r * 0.92, r, h, x, y, z, 10, { rect: ATLAS.wax });
  d.cyl('atlas', r * 0.6, r * 0.92, 0.006, x, y + h, z, 10, { rect: ATLAS.wax }); // the cupped top
  d.cyl('iron', 0.0012, 0.0012, 0.012, x, y + h, z, 4);
  if (lit) flame(d, x, y + h + 0.006, z, 0.045);
  return y + h + 0.03;
}

/** A turned leg or post: a lathe of [r, y] from the floor up (y in 0..1 of h). */
export function turned(d, key, x, y, z, h, r, profile = 'baluster') {
  const P = {
    baluster: [[1, 0], [1, 0.08], [0.7, 0.1], [0.7, 0.18], [1.1, 0.3], [0.9, 0.42], [0.55, 0.5], [0.6, 0.6], [0.9, 0.66], [0.6, 0.72], [0.6, 0.9], [1, 0.92], [1, 1]],
    column: [[1.2, 0], [1.2, 0.04], [0.9, 0.06], [0.75, 0.1], [0.7, 0.85], [0.85, 0.9], [1, 0.94], [1, 1]],
    candlestick: [[1.6, 0], [1.5, 0.04], [0.6, 0.08], [0.35, 0.14], [0.4, 0.3], [0.7, 0.36], [0.3, 0.42], [0.3, 0.84], [0.55, 0.88], [0.9, 0.9], [0.9, 0.95], [0.45, 0.97], [0.45, 1]],
  }[profile];
  const g = lathe(P.map(([a, b]) => [a * r, b * h]), 14);
  const uv = g.attributes.uv, k = TILE_M[key] ?? TILE_M[SURF_OF[key]] ?? 1;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * PI * 2 * r) / k, (uv.getY(i) * h) / k);
  d.add(key, g, { x, y, z });
}

/** A plain table: a top on four turned legs with rails. ry 0: long along x. */
export function table(d, key, x, z, w, depth, h, ry = 0, { top = 0.045, legR = 0.035 } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  d.box(key, w, top, depth, x, h - top, z, ry);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [px, pz] = at(sx * (w / 2 - 0.07), sz * (depth / 2 - 0.07));
    turned(d, key, px, 0, pz, h - top - 0.1, legR, 'baluster');
    d.box(key, legR * 1.8, 0.1, legR * 1.8, px, h - top - 0.1, pz, ry);
  }
  for (const sz of [-1, 1]) { const [px, pz] = at(0, sz * (depth / 2 - 0.07)); d.box(key, w - 0.16, 0.08, 0.03, px, h - top - 0.1, pz, ry); }
  for (const sx of [-1, 1]) { const [px, pz] = at(sx * (w / 2 - 0.07), 0); d.box(key, 0.03, 0.08, depth - 0.16, px, h - top - 0.1, pz, ry); }
  for (const sz of [-1, 1]) { const [px, pz] = at(0, sz * (depth / 2 - 0.07)); d.box(key, w - 0.16, 0.04, 0.035, px, 0.12, pz, ry); }
}

/** A joint stool. */
export function stool(d, key, x, z, ry = 0) {
  d.box(key, 0.42, 0.04, 0.3, x, 0.5, z, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * 0.16, lz = sz * 0.1;
    turned(d, key, x + lx * c + lz * s, 0, z - lx * s + lz * c, 0.5, 0.022, 'baluster');
  }
  d.box(key, 0.36, 0.05, 0.025, x + 0.1 * s, 0.42, z + 0.1 * c, ry);
  d.box(key, 0.36, 0.05, 0.025, x - 0.1 * s, 0.42, z - 0.1 * c, ry);
}

/**
 * A row of books standing on a shelf from x0 to x1 (local, along the shelf), their spines facing
 * the room. place(lx, ly, lz) -> world {x, y, z}, ry the shelf's turn. Some lean, some lie in a
 * stack, a gap here and there.
 */
export function bookRow(d, r, place, ry, x0, x1, y, depth, { maxH = 0.32, minH = 0.17, gaps = 0.12 } = {}) {
  let x = x0 + 0.01;
  const covers = [0x8a5a3a, 0x6a3a2a, 0x5a4a32, 0x3a2a20, 0x7a2a20, 0x4a4a3a, 0xa8986a, 0x5a3020];
  while (x < x1 - 0.03) {
    if (r() < gaps) { x += 0.04 + r() * 0.1; continue; }
    const h = minH + r() * (maxH - minH), t = 0.025 + r() * 0.05, dd = Math.min(depth - 0.02, h * (0.62 + r() * 0.14));
    if (x + t > x1) break;
    const sp = { r: spine(Math.floor(r() * 32)), c: 0xffffff }, cv = { r: ATLAS.leather, c: covers[Math.floor(r() * covers.length)] }, pg = { r: ATLAS.pages, c: 0xffffff };
    if (r() < 0.08 && x + h < x1) {
      // a few lying flat in a stack
      let yy = y;
      const n = 2 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const hh = h * (1 - k * 0.08), tt = 0.03 + r() * 0.03;
        const g = faceBox(hh, tt, dd, [pg, pg, cv, cv, { r: spine(Math.floor(r() * 32)), c: 0xffffff }, pg]);
        const p = place(x + hh / 2, yy + tt / 2, -dd / 2 + 0.01);
        d.add('atlas', g, { x: p.x, y: p.y, z: p.z, ry: ry + (r() - 0.5) * 0.12, order: 'YXZ' });
        yy += tt;
      }
      // spines on the stack face the room: the +z face holds a spine turned on its side
      x += h + 0.02;
      continue;
    }
    const lean = r() < 0.07 ? (0.12 + r() * 0.15) : 0;
    const g = faceBox(t, h, dd, [cv, cv, pg, pg, sp, pg]);
    const p = place(x + t / 2 + (lean ? h * Math.sin(lean) * 0.5 : 0), y + h / 2, -dd / 2 + 0.01);
    d.add('atlas', g, { x: p.x, y: p.y - (lean ? h * (1 - Math.cos(lean)) * 0.5 : 0), z: p.z, ry, rz: -lean, order: 'YXZ' });
    x += t + (lean ? h * Math.sin(lean) : 0) + 0.002;
  }
}

/**
 * A bookcase against a wall: (x, z) the middle of its foot on the wall face, ry the way it faces
 * (0: facing +z), w wide, h tall, depth deep, `shelves` shelves, filled with books.
 */
export function bookcase(d, r, key, x, z, ry, w, h, depth, shelves = 5, { books = true, fill = null } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const place = (lx, ly, lz) => ({ x: x + lx * c + (lz + depth) * s, y: ly, z: z - lx * s + (lz + depth) * c });
  const P = (lx, lz) => place(lx, 0, lz);
  // carcass: sides, top with a cornice, plinth, back, shelves
  for (const sx of [-1, 1]) { const p = P(sx * (w / 2 - 0.02), -depth / 2); d.box(key, 0.04, h, depth, p.x, 0, p.z, ry); }
  let p = P(0, -depth / 2); d.box(key, w + 0.08, 0.06, depth + 0.06, p.x, h - 0.06, p.z, ry);
  p = P(0, -depth / 2 + 0.03); d.box(key, w + 0.12, 0.05, depth + 0.08, p.x, h - 0.11, p.z, ry);
  p = P(0, -depth / 2); d.box(key, w, 0.1, depth, p.x, 0, p.z, ry);
  p = P(0, -depth + 0.01); d.box(key, w - 0.04, h - 0.1, 0.02, p.x, 0.1, p.z, ry);
  const step = (h - 0.25) / shelves;
  for (let k = 0; k < shelves; k++) {
    const y = 0.1 + k * step;
    p = P(0, -depth / 2); d.box(key, w - 0.06, 0.025, depth - 0.02, p.x, y, p.z, ry);
    if (fill) fill(place, y + 0.025, step - 0.03, k);
    else if (books) bookRow(d, r, place, ry, -w / 2 + 0.04, w / 2 - 0.04, y + 0.025, depth, { maxH: Math.min(0.34, step - 0.04), minH: Math.min(0.17, step - 0.12) });
  }
}

/** A glass vessel on a lathe with something in it: profile [[r, y]...] from the foot up, fill 0..1 of its height. */
export function vessel(d, x, y, z, profile, { tint = 0xd8e8d8, fill = 0, contents = 0x6a4a2a, stopper = null, labelled = -1, seg = 14, ry = 0 } = {}) {
  d.add('glass', lathe(profile, seg), { x, y, z }, { color: tint });
  const H = Math.max(...profile.map((p) => p[1]));
  if (fill > 0) {
    const top = H * fill, inner = [];
    for (let i = 0; i < profile.length; i++) {
      const [r0, y0] = profile[i];
      if (y0 > top) { const [r1, y1] = profile[i - 1] ?? profile[i]; const t = (top - y1) / ((y0 - y1) || 1); inner.push([(r1 + (r0 - r1) * t) * 0.9, top]); break; }
      inner.push([r0 * 0.9, Math.max(y0, 0.002)]);
    }
    inner.push([0.0001, inner[inner.length - 1][1]]);
    d.add('atlas', lathe([[0.0001, 0.002], ...inner], seg), { x, y, z }, { rect: ATLAS.white, color: contents });
  }
  if (stopper) {
    const nr = profile[profile.length - 1][0];
    d.cyl('atlas', nr * 1.05, nr * 0.85, 0.022, x, y + H - 0.008, z, 8, { rect: ATLAS.cork, color: stopper === true ? 0xffffff : stopper });
  }
  if (labelled >= 0) {
    // a paper slip round the belly, on the side facing the room
    let br = 0, by = 0;
    for (const [r0, y0] of profile) if (r0 > br) { br = r0; by = y0; }
    const g = new THREE.CylinderGeometry(br * 1.02, br * 1.02, Math.min(H * 0.28, br * 1.1), 10, 1, true, -0.65, 1.3);
    d.add('atlas', g, { x, y: y + by, z, ry }, { rect: label(labelled) });
  }
  return H;
}

/** Common vessel shapes, by height h and greatest radius r. */
export const SHAPES = {
  bottle: (h, r) => [[r * 0.85, 0], [r, 0.02 * h], [r, 0.62 * h], [r * 0.8, 0.74 * h], [r * 0.32, 0.82 * h], [r * 0.3, 0.97 * h], [r * 0.36, h]],
  jar: (h, r) => [[r * 0.9, 0], [r, 0.04 * h], [r, 0.86 * h], [r * 0.86, 0.92 * h], [r * 0.8, 0.95 * h], [r * 0.86, h]],
  phial: (h, r) => [[r * 0.6, 0], [r, 0.08 * h], [r, 0.78 * h], [r * 0.6, 0.86 * h], [r * 0.55, h]],
  flask: (h, r) => [[r * 0.2, 0], [r * 0.75, 0.06 * h], [r, 0.22 * h], [r * 0.95, 0.38 * h], [r * 0.6, 0.5 * h], [r * 0.24, 0.58 * h], [r * 0.22, 0.96 * h], [r * 0.28, h]],
  crock: (h, r) => [[r * 0.75, 0], [r * 0.9, 0.08 * h], [r, 0.45 * h], [r * 0.85, 0.85 * h], [r * 0.72, 0.9 * h], [r * 0.8, 0.95 * h], [r * 0.72, h]],
  jug: (h, r) => [[r * 0.7, 0], [r, 0.3 * h], [r * 0.95, 0.55 * h], [r * 0.5, 0.78 * h], [r * 0.4, 0.92 * h], [r * 0.48, h]],
  crucible: (h, r) => [[r * 0.5, 0], [r * 0.7, 0.2 * h], [r, h]],
};
/** An opaque vessel (earthenware, stoneware, copper) turned on a lathe; open = hollow look at the mouth. */
export function pot(d, key, x, y, z, profile, { color = 0xb06a40, rect = ATLAS.clay, seg = 16 } = {}) {
  const pts = profile.concat([[profile[profile.length - 1][0] * 0.88, profile[profile.length - 1][1]], [profile[profile.length - 1][0] * 0.8, profile[profile.length - 1][1] * 0.82]]);
  if (key === 'atlas') d.add('atlas', lathe(pts, seg), { x, y, z }, { rect, color });
  else d.add(key, lathe(pts, seg), { x, y, z }, { color });
}

/** A framed picture flat on a wall: (x, y, z) its middle, ry the way it faces, w x h, region. */
export function framed(d, frameKey, x, y, z, ry, w, h, rect, { border = 0.05 } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const g = new THREE.PlaneGeometry(w, h);
  d.add('atlas', g, { x: x + s * 0.025, y, z: z + c * 0.025, ry }, { rect });
  for (const [lx, ly, bw, bh] of [[0, h / 2 + border / 2, w + border * 2, border], [0, -h / 2 - border / 2, w + border * 2, border], [-w / 2 - border / 2, 0, border, h], [w / 2 + border / 2, 0, border, h]]) {
    d.add(frameKey, uvBox(bw, bh, 0.04, 1), { x: x + lx * c + s * 0.02, y: y + ly, z: z - lx * s + c * 0.02, ry });
  }
}

/**
 * Oak panelling built out from a wall: a backing board with raised fields in three tiers (a low
 * dado row, tall panels, a frieze row), between x-along a..b of a wall run. place(l, y, n) maps a
 * distance l along the run, a height and a distance n out from the wall to world {x, y, z}; ry is
 * the run's turn (the panels face along n). skip: [[from, to], ...] along the run to leave bare.
 */
export function panelling(d, key, place, ry, a, b, top, skip = [], { pw = 0.56 } = {}) {
  const tiers = [[0.2, 0.82], [0.98, top - 0.62], [top - 0.5, top - 0.08]];
  const free = (l0, l1) => !skip.some(([s0, s1]) => l1 > s0 && l0 < s1);
  // the backing, in pieces between the skips
  const cuts = [a, ...skip.flatMap(([s0, s1]) => [s0, s1]).filter((v) => v > a && v < b), b].sort((p, q) => p - q);
  for (let i = 0; i < cuts.length - 1; i++) {
    const l0 = cuts[i], l1 = cuts[i + 1];
    if (l1 - l0 < 0.05 || !free(l0 + 0.01, l1 - 0.01)) continue;
    const p = place((l0 + l1) / 2, 0, 0.012);
    d.box(key, l1 - l0, top, 0.024, p.x, 0.17, p.z, ry);
    const n = Math.max(1, Math.round((l1 - l0) / pw)), w = (l1 - l0) / n;
    for (let k = 0; k < n; k++) for (const [y0, y1] of tiers) {
      const q = place(l0 + (k + 0.5) * w, 0, 0.034);
      d.box(key, w - 0.13, y1 - y0, 0.02, q.x, y0 + 0.17, q.z, ry);
      const q2 = place(l0 + (k + 0.5) * w, 0, 0.05);
      d.box(key, w - 0.21, y1 - y0 - 0.08, 0.012, q2.x, y0 + 0.21, q2.z, ry);
    }
  }
}

/** A lamp for the room's light pool. */
export const lamp = (x, y, z, color, power, range, extra = {}) => ({ x, y, z, color: new THREE.Color(color).getHex(), power, range, ...extra });

/** Free a dressing's geometry and materials. */
export function disposeDressing(group, mats) {
  group.removeFromParent();
  group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  mats?.dispose?.();
}

/** The materials argument: a getter function, an object with get(), or the lab's own. */
export function resolveMaterials(kind, quality, materials, opts) {
  if (!materials) return labMaterials(kind, quality, opts);
  if (typeof materials === 'function') return { get: materials, tick() {}, dispose() {} };
  return materials;
}
