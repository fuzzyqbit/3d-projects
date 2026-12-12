// The inventor's notebook: a leather-bound journal of aged paper, opened with Tab (or the phone's
// notebook button, or at the desk by the hall's door).
//
//   createNotebookUI({ progress, content, display?, renderer?, parent?, onOpen?, onClose? }) ->
//     { open(id?), close(), toggle(), refresh(), add(card), isOpen, element }
//
// The book opens on its bookplate and contents. Each period has an opening spread: its name and
// age, a drawing in ink, and its list of pieces, with the ones yet to discover as empty slots and a
// hint of each. Each finished piece has a spread of its own: on the left a plate inked from the
// player's own build (render/display.js sketch), what it did in the player's hand, and the date it
// was entered; on the right its history card (who, when, where, why, the story) and its sources.
//
// All of it is drawn in code: the paper (fibres, foxing, a darker edge), the leather (grain,
// tooled gilt rules, brass corners), the ribbon and the drawings (ink lines with a slight tremor).
// Turning: the arrow keys, PageUp/PageDown, a click on a page's outer half, a swipe, or the period
// tabs on the fore-edge; 1-7 jump to a period; Tab or Esc closes. After a period's pieces come its
// "What I learned" pages (core/lore.js): the era in brief, what there is to find (x of y), and the
// words of each person met and each sight read, in full. Narrow screens (a phone held
// sideways) show one page at a time.
import { createNotebook, NOTEBOOK_ROOMS } from '../core/notebook.js';

const ROOM_NAME = (room) => ({ smithy: 'A Bronze Age smithy', nile: 'On the Nile', classical: 'Greek and Roman engineers', lab1660: 'The 1660s', lab1700: 'The 1700s', lab1800: 'The 1800s', steam: 'An engine house' })[room] ?? room;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const TAB_NAMES = { smithy: 'Smithy', nile: 'Nile', classical: 'Greek & Roman', lab1660: '1660s', lab1700: '1700s', lab1800: '1800s', steam: 'Steam' };
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

// ── Paper and leather, painted once ──────────────────────────────────────────────────────────────

let textures = null;
function paintTextures() {
  if (textures) return textures;
  const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  // Paper: cream with long fibres, a fine tooth, and a few brown foxing spots.
  const [pc, p] = canvas(512, 512);
  p.fillStyle = '#efe2c2'; p.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) { const v = rand(); p.fillStyle = v > 0.5 ? `rgba(255,250,235,${rand() * 0.09})` : `rgba(140,110,60,${rand() * 0.07})`; p.fillRect(rand() * 512, rand() * 512, 1 + rand() * 1.5, 1 + rand() * 1.5); }
  p.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = rand() * 512, y = rand() * 512, a = rand() * Math.PI, l = 4 + rand() * 18;
    p.strokeStyle = `rgba(${rand() > 0.5 ? '120,95,55' : '255,250,235'},${0.05 + rand() * 0.08})`; p.lineWidth = 0.6 + rand() * 0.6;
    p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rand() * 3, y + Math.sin(a) * l * 0.5 + rand() * 3, x + Math.cos(a) * l, y + Math.sin(a) * l); p.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const x = rand() * 512, y = rand() * 512, r = 2 + rand() * 9;
    const g = p.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(150,96,40,${0.12 + rand() * 0.12})`); g.addColorStop(0.6, `rgba(160,110,50,${0.06 + rand() * 0.05})`); g.addColorStop(1, 'rgba(160,110,50,0)');
    p.fillStyle = g; p.beginPath(); p.arc(x, y, r, 0, Math.PI * 2); p.fill();
  }
  // Leather: dark brown with a pebbled grain and scuffs.
  const [lc, l] = canvas(256, 256);
  l.fillStyle = '#3b2416'; l.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const r = 0.6 + rand() * 2.2; l.fillStyle = rand() > 0.5 ? `rgba(0,0,0,${rand() * 0.22})` : `rgba(120,80,50,${rand() * 0.14})`; l.beginPath(); l.arc(rand() * 256, rand() * 256, r, 0, Math.PI * 2); l.fill(); }
  for (let i = 0; i < 40; i++) { l.strokeStyle = `rgba(150,110,80,${rand() * 0.1})`; l.lineWidth = 0.5 + rand(); l.beginPath(); const x = rand() * 256, y = rand() * 256; l.moveTo(x, y); l.lineTo(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 12); l.stroke(); }
  textures = { paper: pc.toDataURL('image/png'), leather: lc.toDataURL('image/png') };
  return textures;
}

// ── Drawings in ink ──────────────────────────────────────────────────────────────────────────────

// A hand's tremor: a line drawn as a gently wobbling path.
function wobbly(points, seed = 1, amp = 0.7) {
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280 - 0.5) * 2 * amp;
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${(x + r()).toFixed(1)},${(y + r()).toFixed(1)}`).join(' ');
}
function line(x0, y0, x1, y1, seed, n = 6) { const pts = []; for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); return wobbly(pts, seed); }
function ring(cx, cy, r, seed, n = 28) { const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return wobbly(pts, seed, 0.5); }
function cog(cx, cy, r, teeth, seed) {
  const pts = [];
  for (let i = 0; i <= teeth * 4; i++) { const a = (i / (teeth * 4)) * Math.PI * 2, k = i % 4; const rr = k === 1 || k === 2 ? r : r * 0.82; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return wobbly(pts, seed, 0.4);
}
const P = (d, w = 1.2, extra = '') => `<path d="${d}" stroke-width="${w}" ${extra}/>`;
// One drawing for each period's opening page, in the manner of an engraved headpiece.
const VIGNETTES = {
  smithy: () => [
    P(wobbly([[40, 120], [60, 112], [150, 112], [168, 104], [176, 92], [120, 92], [108, 84], [70, 84], [60, 92], [40, 92], [40, 120]], 2)),
    P(wobbly([[80, 120], [84, 150], [70, 160], [140, 160], [126, 150], [130, 120]], 3)),
    P(line(150, 40, 104, 78, 4), 2.4), P(wobbly([[140, 32], [164, 52], [170, 46], [146, 26], [140, 32]], 5)),
    ...[0, 1, 2, 3, 4].map((i) => P(line(176 + i * 6, 70 - i * 9, 190 + i * 8, 58 - i * 12, 10 + i, 2), 0.8)),
    P(wobbly([[196, 160], [200, 132], [214, 122], [236, 122], [250, 132], [254, 160]], 6)), P(ring(225, 128, 8, 7), 0.9),
  ],
  nile: () => [
    P(line(20, 150, 280, 150, 1), 0.8), ...[0, 1, 2].map((i) => P(wobbly(Array.from({ length: 14 }, (_, k) => [30 + k * 18, 160 + i * 8 + (k % 2 ? 2 : -2)]), 20 + i, 0.3), 0.7)),
    P(line(90, 150, 100, 70, 2), 1.6), P(line(110, 150, 100, 70, 3), 1.6), P(line(40, 50, 190, 104, 4), 2),
    P(ring(40, 54, 9, 5), 1.2), P(line(190, 104, 190, 138, 6), 0.8), P(wobbly([[182, 138], [198, 138], [196, 150], [184, 150], [182, 138]], 7)),
    P(wobbly([[210, 150], [250, 80], [290, 150]], 8)), P(line(250, 80, 262, 150, 9), 0.6),
  ],
  classical: () => [
    ...[0, 1].map((k) => P(line(40 + k * 34, 50, 40 + k * 34, 160, 3 + k), 1.4)), P(line(30, 50, 84, 50, 5), 2), P(line(30, 160, 84, 160, 6), 2),
    ...[0, 1, 2, 3, 4, 5].map((i) => P(line(44 + i * 5, 54, 44 + i * 5, 156, 30 + i, 4), 0.5)),
    P(line(120, 160, 250, 70, 7), 1.4), P(line(130, 168, 260, 78, 8), 1.4),
    ...Array.from({ length: 9 }, (_, i) => P(wobbly([[124 + i * 14, 166 - i * 9.6], [133 + i * 14, 154 - i * 9.6], [140 + i * 14, 158 - i * 9.6]], 40 + i, 0.4), 0.9)),
    P(wobbly(Array.from({ length: 10 }, (_, k) => [110 + k * 18, 172 + (k % 2 ? 3 : -3)]), 11, 0.3), 0.7),
  ],
  lab1660: () => [
    P(wobbly([[110, 140], [110, 80], [120, 56], [150, 46], [180, 56], [190, 80], [190, 140]], 2)), P(ring(150, 40, 6, 3), 1.1),
    P(line(90, 140, 210, 140, 4), 2), P(line(100, 148, 200, 148, 5), 1), P(line(150, 148, 150, 172, 6), 1.6),
    P(wobbly([[60, 172], [240, 172]], 7), 1.6), P(line(210, 160, 240, 110, 8), 1.4), P(ring(242, 106, 5, 9), 1),
    P(wobbly([[140, 126], [138, 104], [150, 96], [162, 104], [160, 126], [140, 126]], 10), 0.9),
  ],
  lab1700: () => [
    P(wobbly([[50, 150], [50, 120], [62, 104], [84, 100], [104, 108], [112, 124], [160, 96], [190, 92]], 2)), P(wobbly([[50, 150], [112, 150], [112, 124]], 3)),
    P(wobbly([[200, 70], [200, 150], [240, 150], [240, 70]], 4)), P(line(196, 70, 244, 70, 5), 1.4),
    ...[0, 1, 2].map((i) => P(ring(220 - i * 4, 135 - i * 18, 3 + i, 6 + i), 0.8)),
    P(wobbly([[180, 160], [260, 160], [256, 172], [184, 172], [180, 160]], 9)),
    P(wobbly([[66, 160], [70, 150], [76, 162], [82, 148], [88, 164], [94, 152]], 10), 1),
  ],
  lab1800: () => [
    ...Array.from({ length: 12 }, (_, i) => P(wobbly([[70, 160 - i * 8], [120, 160 - i * 8]], 2 + i, 0.4), i % 2 ? 1.4 : 0.8)),
    P(line(70, 64, 70, 164, 30), 1), P(line(120, 64, 120, 164, 31), 1),
    P(wobbly([[120, 70], [160, 60], [180, 90]], 32)), P(wobbly([[70, 160], [40, 170], [200, 172], [180, 120]], 33)),
    P(wobbly([[176, 96], [186, 104], [178, 110], [190, 118]], 34), 1.2),
    P(wobbly([[210, 150], [210, 100], [260, 100], [260, 150]], 35)), ...Array.from({ length: 8 }, (_, i) => P(ring(235, 108 + i * 5, 14, 40 + i, 16), 0.5)),
  ],
  steam: () => [
    P(wobbly([[40, 170], [40, 60], [110, 60], [110, 170]], 2), 1.2), ...[0, 1, 2, 3, 4, 5].map((i) => P(line(40, 70 + i * 17, 110, 70 + i * 17, 3 + i, 3), 0.5)),
    P(line(30, 50, 250, 50, 9), 2.2), P(ring(140, 50, 5, 10), 1.2), P(line(140, 50, 140, 170, 11), 1.6),
    P(wobbly([[170, 170], [170, 110], [200, 100], [230, 110], [230, 170]], 12)), P(line(200, 100, 200, 60, 13), 1),
    P(wobbly([[244, 50], [244, 172]], 14), 1), P(wobbly([[40, 50], [40, 30], [70, 20], [90, 10]], 15), 0.6),
  ],
};
function vignette(room) {
  const parts = (VIGNETTES[room] ?? VIGNETTES.smithy)();
  return `<svg class="nb-vignette" viewBox="0 0 300 190" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</svg>`;
}
const FLOURISH = `<svg class="nb-flourish" viewBox="0 0 240 16" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M4 8 C40 -2 70 18 108 8 M132 8 C170 -2 200 18 236 8" stroke-width="1"/><path d="M120 2 L126 8 L120 14 L114 8 Z" stroke-width="1"/><circle cx="104" cy="8" r="1.4"/><circle cx="136" cy="8" r="1.4"/></svg>`;
const EMBLEM = `<svg class="nb-emblem" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  ${P(ring(100, 100, 92, 1, 60), 1.4)}${P(ring(100, 100, 86, 2, 60), 0.7)}
  ${P(cog(84, 92, 34, 12, 3), 1.3)}${P(ring(84, 92, 10, 4), 1.1)}
  ${P(wobbly([[118, 140], [118, 98], [112, 92], [136, 92], [130, 98], [130, 140], [150, 160], [98, 160], [118, 140]], 5), 1.3)}
  ${P(wobbly([[104, 152], [144, 152]], 6), 0.7)}
  ${P(wobbly([[58, 150], [150, 40]], 7), 1.1)}${P(wobbly([[150, 40], [160, 30], [156, 46], [150, 40]], 8), 1.1)}
</svg>`;

// ── Styles ───────────────────────────────────────────────────────────────────────────────────────

const CSS = `
.nb { position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(ellipse at center, rgba(20,12,6,0.55), rgba(6,4,2,0.88)); backdrop-filter: blur(3px);
  opacity: 0; pointer-events: none; transition: opacity 0.28s ease; font-synthesis: none; user-select: none; -webkit-user-select: none; }
.nb.on { opacity: 1; pointer-events: auto; }
.nb, .nb * { box-sizing: border-box; }
.nb-book { position: relative; padding: calc(var(--u) * 2.2); border-radius: calc(var(--u) * 0.9);
  background: var(--leather) repeat, #3b2416; background-blend-mode: normal;
  box-shadow: 0 calc(var(--u) * 2) calc(var(--u) * 5) rgba(0,0,0,0.7), inset 0 0 calc(var(--u) * 3) rgba(0,0,0,0.65), inset 0 0 0 1px rgba(0,0,0,0.6);
  transform: translateY(12px) scale(0.985); transition: transform 0.35s cubic-bezier(.2,.8,.2,1); }
.nb.on .nb-book { transform: none; }
.nb-book::before { content: ''; position: absolute; inset: calc(var(--u) * 0.55); border: 1px solid rgba(214,170,96,0.55); border-radius: calc(var(--u) * 0.6);
  box-shadow: inset 0 0 0 calc(var(--u) * 0.25) transparent, inset 0 0 0 calc(var(--u) * 0.3) rgba(214,170,96,0.28); pointer-events: none; }
.nb-corner { position: absolute; width: calc(var(--u) * 4.4); height: calc(var(--u) * 4.4); pointer-events: none;
  background: linear-gradient(135deg, #f0d08a, #b38636 45%, #6e4c1a); box-shadow: 0 1px 2px rgba(0,0,0,0.6); }
.nb-corner.tl { left: -2px; top: -2px; clip-path: polygon(0 0, 100% 0, 0 100%); border-top-left-radius: calc(var(--u) * 0.9); }
.nb-corner.tr { right: -2px; top: -2px; clip-path: polygon(0 0, 100% 0, 100% 100%); border-top-right-radius: calc(var(--u) * 0.9); }
.nb-corner.bl { left: -2px; bottom: -2px; clip-path: polygon(0 0, 0 100%, 100% 100%); border-bottom-left-radius: calc(var(--u) * 0.9); }
.nb-corner.br { right: -2px; bottom: -2px; clip-path: polygon(100% 0, 0 100%, 100% 100%); border-bottom-right-radius: calc(var(--u) * 0.9); }
.nb-leaves { position: relative; display: flex; height: 100%; width: 100%;
  box-shadow: 0 0 0 1px rgba(60,40,20,0.5), 0 calc(var(--u) * 0.4) 0 -1px #d9c9a4, 0 calc(var(--u) * 0.75) 0 -2px #cdb990, 0 calc(var(--u) * 1) calc(var(--u) * 1.2) rgba(0,0,0,0.5); }
.nb-page { position: relative; flex: 1 1 0; height: 100%; overflow: hidden; color: #2b1d10;
  background: var(--paper) repeat, #efe2c2; font-family: Baskerville, "Hoefler Text", "Iowan Old Style", Georgia, serif; font-size: calc(var(--u) * 1.62); line-height: 1.42; }
.nb-page::after { content: ''; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse at 50% 45%, rgba(255,250,235,0) 55%, rgba(150,110,55,0.22) 100%); }
.nb-page.l::before, .nb-page.r::before { content: ''; position: absolute; top: 0; bottom: 0; width: 14%; pointer-events: none; z-index: 2; }
.nb-page.l::before { right: 0; background: linear-gradient(90deg, rgba(60,40,15,0) 0%, rgba(60,40,15,0.08) 55%, rgba(40,25,10,0.32) 100%); }
.nb-page.r::before { left: 0; background: linear-gradient(270deg, rgba(60,40,15,0) 0%, rgba(60,40,15,0.08) 55%, rgba(40,25,10,0.36) 100%); }
.nb.single .nb-page.r::before, .nb.single .nb-page.l::before { width: 5%; }
.nb-in { position: absolute; inset: calc(var(--u) * 3.4) calc(var(--u) * 3.6) calc(var(--u) * 4.2); display: flex; flex-direction: column; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: rgba(90,60,30,0.35) transparent; z-index: 1; }
.nb-page.l .nb-in { right: calc(var(--u) * 4.4); } .nb-page.r .nb-in { left: calc(var(--u) * 4.4); }
.nb-folio { position: absolute; bottom: calc(var(--u) * 1.7); font-size: 0.78em; letter-spacing: 0.1em; color: rgba(60,40,20,0.7); z-index: 1; font-style: italic; }
.nb-page.l .nb-folio { left: calc(var(--u) * 3.6); } .nb-page.r .nb-folio { right: calc(var(--u) * 3.6); }
.nb-running { position: absolute; top: calc(var(--u) * 1.5); left: 0; right: 0; text-align: center; font-size: 0.7em; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(70,48,24,0.62); z-index: 1; }
.nb h1, .nb h2, .nb h3 { font-weight: normal; margin: 0; }
.nb .script { font-family: "Snell Roundhand", "Apple Chancery", "Edwardian Script ITC", "Bradley Hand", cursive; }
.nb .hand { font-family: "Bradley Hand", "Noteworthy", "Segoe Print", "Apple Chancery", cursive; color: #1f2b45; }
.nb .caps { font-variant: small-caps; letter-spacing: 0.09em; }
.nb .center { text-align: center; }
.nb-emblem { width: 34%; margin: calc(var(--u) * 1.6) auto calc(var(--u) * 0.6); display: block; color: #5a3a1c; opacity: 0.85; }
.nb-flourish { width: 46%; display: block; margin: calc(var(--u) * 0.8) auto; color: #6a4520; opacity: 0.75; }
.nb-vignette { width: 78%; display: block; margin: calc(var(--u) * 0.6) auto; color: #4a2e14; opacity: 0.82; }
.nb-title { font-size: 3.1em; line-height: 1.05; color: #3a2210; text-align: center; margin-top: calc(var(--u) * 0.8); }
.nb-sub { text-align: center; font-style: italic; color: #5a4228; margin-top: calc(var(--u) * 0.4); }
.nb-small { font-size: 0.82em; color: #5a4228; }
.nb-sure { font-size: 0.74em; color: #6a4e30; font-style: italic; margin-top: calc(var(--u) * 0.6); }
.nb-sure b { font-style: normal; font-weight: normal; font-variant: small-caps; letter-spacing: 0.05em; }
.nb-simp { margin: 0; padding-left: 1.1em; font-size: 0.74em; line-height: 1.35; color: #5a4228; }
.nb-simp li { margin-bottom: 0.25em; }
.nb-keys { margin-top: auto; text-align: center; font-size: 0.78em; color: rgba(70,48,24,0.75); font-style: italic; }
.nb-keys b { font-style: normal; font-family: Menlo, monospace; font-size: 0.9em; border: 1px solid rgba(90,60,30,0.4); border-radius: 3px; padding: 0 0.35em; }
.nb-contents { list-style: none; margin: calc(var(--u) * 1) 0 0; padding: 0; }
.nb-contents li { display: flex; align-items: baseline; gap: 0.4em; padding: calc(var(--u) * 0.5) 0; cursor: pointer; }
.nb-contents li:hover .nb-cname { text-decoration: underline; text-decoration-color: rgba(90,60,30,0.4); }
.nb-contents .nb-cname { white-space: nowrap; }
.nb-contents .nb-dots { flex: 1; border-bottom: 1.5px dotted rgba(70,48,24,0.45); transform: translateY(-0.25em); }
.nb-contents .nb-cper { display: block; font-size: 0.76em; font-style: italic; color: #6a5236; }
.nb-count { white-space: nowrap; font-variant: small-caps; }
.nb-progress { display: inline-flex; gap: 1px; margin-left: 0.35em; vertical-align: middle; }
.nb-progress i { width: 0.4em; height: 0.4em; border: 1px solid #5a3a1c; transform: rotate(45deg); display: inline-block; }
.nb-progress i.f { background: #6a3e18; }
.nb-sec-title { font-size: 2.6em; text-align: center; color: #3a2210; line-height: 1.1; }
.nb-sec-per { text-align: center; font-style: italic; color: #5a4228; }
.nb-sec-kind { text-align: center; font-size: 0.78em; letter-spacing: 0.28em; text-transform: uppercase; color: rgba(80,55,28,0.8); margin-top: calc(var(--u) * 1.4); }
.nb-list { list-style: none; margin: 0; padding: 0; }
.nb-list li { padding: calc(var(--u) * 0.75) 0 calc(var(--u) * 0.75) 1.6em; position: relative; border-bottom: 1px solid rgba(110,80,40,0.16); }
.nb-list li::before { content: ''; position: absolute; left: 0.2em; top: 1.05em; width: 0.62em; height: 0.62em; border: 1.2px solid #5a3a1c; transform: rotate(45deg); }
.nb-list li.found { cursor: pointer; }
.nb-list li.found::before { background: #6a3e18; }
.nb-list li.found:hover .nb-iname { text-decoration: underline; text-decoration-color: rgba(90,60,30,0.4); }
.nb-list li.empty::before { border-style: dashed; border-color: rgba(90,70,50,0.55); }
.nb-list .nb-iname { color: #2b1d10; }
.nb-list li.empty .nb-iname { color: rgba(80,66,50,0.75); font-style: italic; letter-spacing: 0.04em; }
.nb-list .nb-hint { display: block; font-size: 0.86em; color: rgba(70,60,50,0.78); font-style: italic; margin-top: 0.15em; }
.nb-list .nb-pg { float: right; font-style: italic; font-size: 0.85em; color: #6a5236; }
.nb-entry-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1em; }
.nb-entry-head .nb-per { font-size: 0.74em; letter-spacing: 0.2em; text-transform: uppercase; color: rgba(80,55,28,0.85); }
.nb-entry-head .hand { font-size: 1em; transform: rotate(-2deg); }
.nb-ititle { font-size: 2.5em; line-height: 1.08; color: #3a2210; margin-top: calc(var(--u) * 0.3); }
.nb-ifull { font-style: italic; color: #5a4228; font-size: 0.92em; }
.nb-fig { position: relative; margin: calc(var(--u) * 1.1) 0 calc(var(--u) * 0.4); border: 1px solid rgba(80,55,28,0.35); outline: 1px solid rgba(80,55,28,0.18); outline-offset: 3px;
  aspect-ratio: 640 / 440; display: flex; align-items: center; justify-content: center; background: rgba(255,250,235,0.18); }
.nb-fig canvas { width: 100%; height: 100%; display: block; mix-blend-mode: multiply; }
.nb-fig .nb-wait { font-style: italic; color: rgba(80,60,40,0.6); font-size: 0.85em; }
.nb-cap { text-align: center; font-size: 0.82em; font-style: italic; color: #5a4228; }
.nb-notes { margin-top: calc(var(--u) * 1); padding: calc(var(--u) * 0.6) 0 0; background-image: repeating-linear-gradient(180deg, transparent 0, transparent calc(1.62em - 1px), rgba(90,110,150,0.18) calc(1.62em - 1px), rgba(90,110,150,0.18) 1.62em); }
.nb-notes .hand { font-size: 1.14em; line-height: 1.62em; display: block; }
.nb-notes .hand.lead { font-size: 1.28em; }
.nb-label { font-size: 0.72em; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(80,55,28,0.85); margin: calc(var(--u) * 1) 0 calc(var(--u) * 0.2); }
.nb-saw { font-style: italic; color: #3e2c1a; }
.nb-card { display: grid; grid-template-columns: auto 1fr; gap: calc(var(--u) * 0.35) calc(var(--u) * 1.2); margin: calc(var(--u) * 0.6) 0 calc(var(--u) * 0.8); }
.nb-card dt { font-variant: small-caps; letter-spacing: 0.08em; color: #6a3e18; }
.nb-card dd { margin: 0; }
.nb-story { margin: 0; text-align: justify; hyphens: auto; -webkit-hyphens: auto; }
.nb-story::first-letter { font-family: "Snell Roundhand", "Apple Chancery", cursive; font-size: 3.1em; float: left; line-height: 0.8; margin: 0.08em 0.1em 0 0; color: #6a3410; }
.nb-sources { list-style: none; margin: calc(var(--u) * 0.4) 0 0; padding: 0; font-size: 0.74em; line-height: 1.35; color: #4a3622; counter-reset: src; }
.nb-sources li { counter-increment: src; padding-left: 1.6em; position: relative; margin-bottom: 0.35em; }
.nb-sources li::before { content: counter(src) "."; position: absolute; left: 0; color: #7a5a36; }
.nb-sources a { color: #5a2e10; text-decoration: underline; text-decoration-color: rgba(90,46,16,0.35); }
.nb-certain { margin-top: calc(var(--u) * 0.6); font-size: 0.74em; font-style: italic; color: #6a5236; }
.nb-empty-page { margin: auto; text-align: center; color: rgba(90,70,50,0.6); font-style: italic; }
.nb-ruled { flex: 1; background-image: repeating-linear-gradient(180deg, transparent 0, transparent calc(1.62em - 1px), rgba(90,110,150,0.16) calc(1.62em - 1px), rgba(90,110,150,0.16) 1.62em); }
.nb-ribbon { position: absolute; top: calc(var(--u) * -0.4); width: calc(var(--u) * 1.4); height: calc(100% + var(--u) * 4.4); left: calc(50% + var(--u) * 0.9); z-index: 5; pointer-events: none;
  background: linear-gradient(90deg, #5a0f12, #8a1c1f 40%, #6a1316); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 96.5%, 0 100%); box-shadow: 0 0 4px rgba(0,0,0,0.5); opacity: 0.95; }
.nb.single .nb-ribbon { left: auto; right: calc(var(--u) * 2.4); }
.nb.single .nb-fig { width: 64%; margin-left: auto; margin-right: auto; }
.nb.single .nb-turn { bottom: auto; top: 46%; font-size: calc(var(--u) * 1.8); }
.nb.single .nb-turn.prev { left: calc(var(--u) * -9); }
.nb.single .nb-turn.next { right: calc(var(--u) * -11.5); }
.nb-tabs { position: absolute; right: calc(var(--u) * -3.2); top: calc(var(--u) * 4); display: flex; flex-direction: column; gap: calc(var(--u) * 0.45); z-index: 0; }
.nb-tab { width: calc(var(--u) * 3.6); padding: calc(var(--u) * 0.7) 0 calc(var(--u) * 0.7) calc(var(--u) * 1.3); writing-mode: vertical-rl; font-size: calc(var(--u) * 1.15); letter-spacing: 0.06em; cursor: pointer;
  color: #3a2210; background: linear-gradient(90deg, #cdb98e, #e8d9b4); border-radius: 0 calc(var(--u) * 0.6) calc(var(--u) * 0.6) 0; box-shadow: 1px 1px 3px rgba(0,0,0,0.45); font-family: Baskerville, Georgia, serif; font-variant: small-caps; white-space: nowrap; text-align: center; transition: transform 0.15s; }
.nb-tab:hover { transform: translateX(3px); }
.nb-tab.on { background: linear-gradient(90deg, #8a1c1f, #a8342c); color: #f4e4c4; }
.nb-tab .n { opacity: 0.7; }
.nb-close { position: absolute; top: calc(var(--u) * -1.1); right: calc(var(--u) * -1.1); width: calc(var(--u) * 4); height: calc(var(--u) * 4); border-radius: 50%; z-index: 6; cursor: pointer;
  background: radial-gradient(circle at 35% 30%, #c0392b, #7a1410 60%, #4a0a08); color: #f2dccb; border: none; font: calc(var(--u) * 1.8)/1 Georgia, serif; box-shadow: 0 2px 5px rgba(0,0,0,0.6), inset 0 0 0 2px rgba(0,0,0,0.25), inset 0 0 0 4px rgba(255,200,180,0.12); }
.nb-turn { position: absolute; bottom: calc(var(--u) * -3.6); font: italic calc(var(--u) * 1.4)/1 Baskerville, Georgia, serif; color: #e6d2a8; opacity: 0.8; cursor: pointer; background: none; border: none; padding: calc(var(--u) * 0.6); }
.nb-turn:disabled { opacity: 0.25; cursor: default; }
.nb-turn.prev { left: 0; } .nb-turn.next { right: 0; }
.nb-spread { display: flex; width: 100%; height: 100%; transition: opacity 0.18s ease, transform 0.18s ease; }
.nb-spread.going-next { opacity: 0; transform: translateX(-10px); }
.nb-spread.going-prev { opacity: 0; transform: translateX(10px); }
.nb-lore-era { margin: 0 0 calc(var(--u) * 0.6); font-style: italic; text-align: justify; hyphens: auto; -webkit-hyphens: auto; }
.nb-lore-list { columns: 2; column-gap: 1.4em; }
.nb-lore-list li { padding-top: calc(var(--u) * 0.25); padding-bottom: calc(var(--u) * 0.25); padding-left: 1.3em; font-size: 0.8em; line-height: 1.25; break-inside: avoid; }
.nb-lore-list li::before { top: 0.55em; width: 0.5em; height: 0.5em; }
.nb-lore-list li.empty .nb-iname { letter-spacing: 0; }
.nb-lore-item { margin-bottom: calc(var(--u) * 1.1); }
.nb-lore-t { color: #6a3e18; font-size: 1.02em; }
.nb-lore-p, .nb-lore-say { margin: 0.15em 0 0.2em; text-align: justify; hyphens: auto; -webkit-hyphens: auto; font-size: 0.94em; }
.nb-lore-say { font-style: italic; }
.nb-lore-say::before { content: '\\201C'; } .nb-lore-say::after { content: '\\201D'; }
.nb-lore-src { font-size: 0.74em; color: #5a4228; }
.nb-lore-link { cursor: pointer; font-style: italic; text-decoration: underline; text-decoration-color: rgba(90,60,30,0.35); }
.nb-flash { animation: nbflash 1.6s ease-out; }
@keyframes nbflash { 0% { background-color: rgba(214,164,90,0.45); } 100% { background-color: transparent; } }
`;

// ── The book ─────────────────────────────────────────────────────────────────────────────────────

export function createNotebookUI({ progress, content, display = null, renderer = null, parent = document.body, onOpen = null, onClose = null } = {}) {
  const nb = createNotebook(progress, content);
  if (!document.getElementById('nb-style')) {
    const st = document.createElement('style');
    st.id = 'nb-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const tex = paintTextures();
  const root = document.createElement('div');
  root.className = 'nb';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'The notebook');
  root.style.setProperty('--paper', `url(${tex.paper})`);
  root.style.setProperty('--leather', `url(${tex.leather})`);
  root.innerHTML = `<div class="nb-book"><div class="nb-corner tl"></div><div class="nb-corner tr"></div><div class="nb-corner bl"></div><div class="nb-corner br"></div>
    <div class="nb-tabs"></div><div class="nb-leaves"><div class="nb-spread"></div></div><div class="nb-ribbon"></div>
    <button class="nb-close" title="Close (Tab)" aria-label="Close the notebook">×</button>
    <button class="nb-turn prev" aria-label="Previous page">‹ back</button><button class="nb-turn next" aria-label="Next page">on ›</button></div>`;
  parent.appendChild(root);
  const book = root.querySelector('.nb-book'), spreadEl = root.querySelector('.nb-spread'), tabsEl = root.querySelector('.nb-tabs');
  const prevBtn = root.querySelector('.nb-turn.prev'), nextBtn = root.querySelector('.nb-turn.next');
  let isOpen = false, at = 0, single = false, spreads = [], turning = false;
  let pageNo = new Map(); // id -> folio number of its first page

  // The book's spreads: [left, right] page descriptors.
  function plan() {
    const out = [[{ type: 'bookplate' }, { type: 'contents' }]];
    pageNo = new Map();
    for (const s of nb.sections()) {
      out.push([{ type: 'opener', section: s }, { type: 'list', section: s }]);
      for (const it of s.items) if (it.found) out.push([{ type: 'entry', id: it.id, side: 'l' }, { type: 'entry', id: it.id, side: 'r' }]);
      const lo = nb.lore(s.room);
      if (lo) out.push(...loreSpreads(lo));
    }
    // The last section: the free workshop's machines, once one has been made.
    const ms = nb.machines();
    if (ms.length) {
      out.push([{ type: 'mopener', section: { room: 'machines' } }, { type: 'mlist', section: { room: 'machines' } }]);
      for (const m of ms) out.push([{ type: 'mentry', id: m.id, side: 'l' }, { type: 'mentry', id: m.id, side: 'r' }]);
    }
    out.forEach((sp, i) => sp.forEach((p) => { if (p.type === 'lore-index') pageNo.set(`lore:${p.section.room}`, i * 2 + 1); if ((p.type === 'entry' || p.type === 'mentry') && p.side === 'l') pageNo.set(p.id, i * 2 + 1); if (p.type === 'opener' || p.type === 'mopener') pageNo.set(p.section.room, i * 2 + 1); }));
    return out;
  }
  const spreadOf = (key) => spreads.findIndex((sp) => sp.some((p) => ((p.type === 'entry' || p.type === 'mentry') && p.id === key) || ((p.type === 'opener' || p.type === 'mopener') && p.section.room === key) || (p.type === 'lore-index' && `lore:${p.section.room}` === key)));
  /** A world's "What I learned" pages: the index, then the found entries' words, a page's worth at a time. */
  function loreSpreads(lo) {
    const section = { room: lo.room }, pages = [{ type: 'lore-index', section }];
    let page = [], size = 0;
    for (const e of lo.entries.filter((x) => x.found)) {
      const n = 120 + (e.text ?? e.lines.join(' ')).length + e.source.length * 0.6;
      if (page.length && size + n > 1500) { pages.push({ type: 'lore-text', section, items: page }); page = []; size = 0; }
      page.push(e); size += n;
    }
    if (page.length || pages.length === 1) pages.push({ type: 'lore-text', section, items: page });
    if (pages.length % 2) pages.push({ type: 'lore-text', section, items: [], blank: true });
    const out = [];
    for (let i = 0; i < pages.length; i += 2) out.push([pages[i], pages[i + 1]]);
    return out;
  }

  // ── Pages
  function bookplate() {
    const c = nb.counts();
    return `<div class="nb-in">${EMBLEM}<h1 class="nb-title script">The Notebook</h1>
      <div class="nb-sub">of machines built and experiments tried<br>in the workshops and laboratories of the past</div>${FLOURISH}
      <p class="center nb-small">Kept at Inventors' Hall. Each thing you build or try with your own hands is written in here, with who first did it, and why it mattered.</p>
      <p class="center hand" style="font-size:1.15em;margin-top:0.4em">${c.found ? `${c.found} of ${c.total} entered so far` : 'Nothing entered yet: go through a doorway'}</p>
      <div class="nb-keys">${single ? 'Swipe or tap a page to turn' : '<b>←</b> <b>→</b> turn · <b>1</b>–<b>7</b> a period · <b>Tab</b> close'}</div></div>`;
  }
  function contents() {
    const rows = nb.sections().map((s, i) => `<li data-go="${s.room}"><span class="nb-cname"><span class="caps">${esc(s.name)}</span><span class="nb-cper">${esc(s.period)}</span></span><span class="nb-dots"></span>
      <span class="nb-count">${s.found} of ${s.total}<span class="nb-progress">${s.items.map((it) => `<i class="${it.found ? 'f' : ''}"></i>`).join('')}</span></span><span class="nb-small" style="min-width:1.6em;text-align:right;font-style:italic">${pageNo.get(s.room) ?? ''}</span></li>`).join('');
    void ROMAN;
    const ms = nb.machines();
    const mrow = ms.length ? `<li data-go="machines"><span class="nb-cname"><span class="caps">Machines you built</span><span class="nb-cper">the free workshop</span></span><span class="nb-dots"></span><span class="nb-count">${ms.length}</span><span class="nb-small" style="min-width:1.6em;text-align:right;font-style:italic">${pageNo.get('machines') ?? ''}</span></li>` : '';
    return `<div class="nb-in"><h2 class="nb-sec-title script" style="font-size:2.2em">Contents</h2>${FLOURISH}<ul class="nb-contents">${rows}${mrow}</ul></div>`;
  }
  function opener(s) {
    const kind = s.kind === 'lab' ? 'The laboratory' : 'The workshop';
    return `<div class="nb-running">${esc(kind)}</div><div class="nb-in"><div class="nb-sec-kind">${s.found === s.total ? 'Every page filled' : `${s.found} of ${s.total} found`}</div>
      <h2 class="nb-sec-title script">${esc(s.name)}</h2><div class="nb-sec-per">${esc(cap(s.period))}</div>${FLOURISH}${vignette(s.room)}
      ${nb.lore(s.room) ? `<p class="center nb-small nb-lore-link" data-go="lore:${s.room}">What I learned here: ${nb.lore(s.room).found} of ${nb.lore(s.room).total}, p. ${pageNo.get(`lore:${s.room}`) ?? ''}</p>` : ''}
      <p class="center nb-small" style="margin-top:auto">${s.found === 0 ? `Walk through the ${esc(s.name.replace(/^(A|An|The)\s+/i, '').toLowerCase())} doorway in the hall to begin.` : s.found < s.total ? 'The empty places opposite wait to be filled.' : 'All that was built here, you have built.'}</p></div>`;
  }
  function loreIndex(room) {
    const lo = nb.lore(room);
    if (!lo) return '';
    const row = (e) => (e.found
      ? `<li class="found"><span class="nb-iname">${esc(e.title)}</span></li>`
      : `<li class="empty"><span class="nb-iname">${e.hint ? esc(e.hint.replace(/\.$/, '')) : 'yet to find'}</span></li>`);
    const sights = lo.entries.filter((e) => e.kind === 'sight'), people = lo.entries.filter((e) => e.kind === 'person');
    return `<div class="nb-running">${esc(ROOM_NAME(room))}</div><div class="nb-in"><div class="nb-sec-kind">${lo.found === lo.total ? 'Everything found' : `${lo.found} of ${lo.total} found`}</div>
      <h2 class="nb-sec-title script" style="font-size:2.1em">${esc(lo.title)}</h2>${FLOURISH}
      ${lo.era?.summary ? `<p class="nb-small nb-lore-era">${esc(lo.era.summary)}</p>` : ''}
      <div class="nb-label">Sights to read · ${sights.filter((e) => e.found).length} of ${sights.length}</div><ul class="nb-list nb-lore-list">${sights.map(row).join('')}</ul>
      <div class="nb-label">People to talk to · ${people.filter((e) => e.found).length} of ${people.length}</div><ul class="nb-list nb-lore-list">${people.map(row).join('')}</ul></div>`;
  }
  function loreText(p) {
    const room = p.section.room;
    if (p.blank) return '<div class="nb-in"><div class="nb-ruled"></div></div>';
    if (!p.items.length) return `<div class="nb-running">What I learned</div><div class="nb-in"><p class="nb-empty-page">Nothing written yet.<br>Out in the world, walk up to someone and press E to talk, or to a sight to read about it.</p></div>`;
    const item = (e) => `<div class="nb-lore-item"><div class="nb-lore-t caps">${esc(e.title)}</div>${e.kind === 'person' ? e.lines.map((l) => `<p class="nb-lore-say">${esc(l)}</p>`).join('') : `<p class="nb-lore-p">${esc(e.text)}</p>`}<div class="nb-lore-src">How we know: ${esc(e.source)}${e.certainty !== 'high' ? ` <i>(${e.certainty === 'medium' ? 'one reliable source' : 'not confirmed'})</i>` : ''}</div></div>`;
    return `<div class="nb-running">What I learned · ${esc(ROOM_NAME(room))}</div><div class="nb-in">${p.items.map(item).join('')}</div>`;
  }
  function list(s) {
    const items = s.items.map((it) => it.found
      ? `<li class="found" data-go="${it.id}"><span class="nb-pg">p. ${pageNo.get(it.id) ?? ''}</span><span class="nb-iname">${esc(it.name)}</span></li>`
      : `<li class="empty"><span class="nb-iname">yet to discover${it.bonus ? ' (a further trial)' : ''}</span><span class="nb-hint">${esc(it.hint.replace(/\.$/, ''))}.</span></li>`).join('');
    return `<div class="nb-running">${esc(s.name)}</div><div class="nb-in"><div class="nb-label">${s.kind === 'lab' ? 'Experiments' : 'Inventions'}</div><ul class="nb-list">${items}</ul><div class="nb-ruled"></div></div>`;
  }
  function entryLeft(id) {
    const pg = nb.page(id);
    const when = pg.at ? new Date(pg.at) : null;
    const date = when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const lines = pg.lines.length
      ? pg.lines.map((l, i) => `<span class="hand${i === 0 ? ' lead' : ''}">${i ? '— ' : ''}${esc(l)}${i === 0 ? '.' : ''}</span>`).join('')
      : `<span class="hand lead">${pg.kind === 'experiment' ? 'Done at the bench, every step.' : 'Built and run, and it worked.'}</span>`;
    const saw = pg.kind === 'experiment' ? pg.saw : pg.looks;
    return `<div class="nb-running">${esc(pg.roomName)}</div><div class="nb-in">
      <div class="nb-entry-head"><span class="nb-per">${esc(pg.period)}</span><span class="hand">${esc(date)}</span></div>
      <h2 class="nb-ititle script">${esc(cap(pg.short))}</h2>${pg.name.toLowerCase() !== pg.short.toLowerCase() ? `<div class="nb-ifull">${esc(pg.name)}</div>` : ''}
      <div class="nb-fig" data-fig="${pg.kind}:${id}"><span class="nb-wait">the plate is being inked…</span></div>
      <div class="nb-cap">Fig. — ${pg.kind === 'experiment' ? 'the apparatus, as set out' : `your ${esc(pg.short.replace(/^(the|a)\s+/i, ''))}, as built`}</div>
      <div class="nb-notes">${lines}</div>
      ${saw ? `<div class="nb-label">${pg.kind === 'experiment' ? 'What you saw' : 'When it ran'}</div><div class="nb-saw">${esc(saw)}</div>` : ''}</div>`;
  }
  function entryRight(id) {
    const pg = nb.page(id);
    const c = pg.card;
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(cap(v === 'unknown' ? 'not recorded' : v))}</dd>` : '');
    const src = pg.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.note ? ` <span>(${esc(s.note.replace(/^\(|\)$/g, ''))})</span>` : ''}</li>`).join('');
    return `<div class="nb-running">From the history</div><div class="nb-in">
      <dl class="nb-card">${row('Who', c.who)}${row('When', c.when)}${row('Where', c.where)}${row('Why', c.why)}</dl>
      ${FLOURISH}<p class="nb-story">${esc(c.text)}</p>
      ${pg.safety ? `<div class="nb-label">Take care</div><div class="nb-small">${esc(pg.safety)}</div>` : ''}
      ${pg.simplifies?.length ? `<div class="nb-label">Where the game simplifies</div><ul class="nb-simp">${pg.simplifies.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <div class="nb-label">Sources</div><ol class="nb-sources">${src}</ol>
      ${pg.sure ? `<div class="nb-sure"><b>How sure we are: ${esc(pg.sure.level)}</b>${pg.sure.reason ? ` — ${esc(pg.sure.reason)}` : ''}</div>` : ''}</div>`;
  }
  // The free workshop's machines: an opener, the list, and a page for each.
  function mopener() {
    const n = nb.machines().length;
    return `<div class="nb-running">The free workshop</div><div class="nb-in"><div class="nb-sec-kind">${n === 1 ? 'One machine' : `${n} machines`} of your own</div>
      <h2 class="nb-sec-title script">Machines you built</h2><div class="nb-sec-per">On the free workshop's floor, in the hall</div>${FLOURISH}
      <p class="center nb-small" style="margin-top:auto">Built from the store's parts as you chose, run, and recognised for what they are.</p></div>`;
  }
  function mlist() {
    const items = nb.machines().map((m) => `<li class="found" data-go="${m.id}"><span class="nb-pg">p. ${pageNo.get(m.id) ?? ''}</span><span class="nb-iname">${esc(m.name)}</span></li>`).join('');
    return `<div class="nb-running">Machines you built</div><div class="nb-in"><div class="nb-label">Machines</div><ul class="nb-list">${items}</ul><div class="nb-ruled"></div></div>`;
  }
  function mentryLeft(id) {
    const pg = nb.machinePage(id);
    if (!pg) return '';
    const when = pg.at ? new Date(pg.at) : null;
    const date = when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const lines = pg.lines.map((l, i) => `<span class="hand${i === 0 ? ' lead' : ''}">${i ? '— ' : ''}${esc(l)}${i === 0 && !/[.!]$/.test(l) ? '.' : ''}</span>`).join('');
    return `<div class="nb-running">Machines you built</div><div class="nb-in">
      <div class="nb-entry-head"><span class="nb-per">The free workshop</span><span class="hand">${esc(date)}</span></div>
      <h2 class="nb-ititle script">${esc(cap(pg.short))}</h2>${pg.name.toLowerCase() !== pg.short.toLowerCase() ? `<div class="nb-ifull">${esc(pg.name)}</div>` : ''}
      ${pg.hasModel ? `<div class="nb-fig" data-fig="machine:${id}"><span class="nb-wait">the plate is being inked…</span></div><div class="nb-cap">Fig. — your ${esc(pg.short.replace(/^(the|a)\s+/i, '').toLowerCase())}, as built</div>` : ''}
      <div class="nb-notes">${lines}</div></div>`;
  }
  function mentryRight(id) {
    const pg = nb.machinePage(id);
    if (!pg) return '';
    const c = pg.card;
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(cap(v === 'unknown' ? 'not recorded' : v))}</dd>` : '');
    return `<div class="nb-running">From the history</div><div class="nb-in">
      <dl class="nb-card">${row('Who', c.who)}${row('When', c.when)}${row('Where', c.where)}${row('Why', c.why)}</dl>
      ${FLOURISH}<p class="nb-story">${esc(c.text)}</p></div>`;
  }
  function render(p) {
    switch (p.type) {
      case 'mopener': return mopener();
      case 'mlist': return mlist();
      case 'mentry': return p.side === 'l' ? mentryLeft(p.id) : mentryRight(p.id);
      case 'bookplate': return bookplate();
      case 'contents': return contents();
      case 'opener': return opener(p.section);
      case 'list': return list(p.section);
      case 'lore-index': return loreIndex(p.section.room);
      case 'lore-text': return loreText(p);
      case 'entry': return p.side === 'l' ? entryLeft(p.id) : entryRight(p.id);
      default: return '<div class="nb-in"><div class="nb-ruled"></div></div>';
    }
  }

  // ── Drawing a spread (or a page, on a narrow screen)
  const pagesShown = () => (single ? [spreads[Math.floor(at / 2)][at % 2]] : spreads[at]);
  const count = () => (single ? spreads.length * 2 : spreads.length);
  function folio(i) { return `<div class="nb-folio">— ${i} —</div>`; }
  function draw() {
    const shown = pagesShown();
    const base = single ? at + 1 : at * 2 + 1;
    spreadEl.innerHTML = shown.map((p, i) => {
      const side = single ? (at % 2 ? 'r' : 'l') : i ? 'r' : 'l';
      return `<section class="nb-page ${side}">${render(p)}${base + i > 2 ? folio(base + i) : ''}</section>`;
    }).join('');
    prevBtn.disabled = at <= 0;
    nextBtn.disabled = at >= count() - 1;
    // The tab of the period this spread is in.
    const sp = spreads[single ? Math.floor(at / 2) : at];
    const room = sp.find((p) => p.section)?.section.room ?? (sp[0].type === 'entry' ? nb.record(sp[0].id)?.room : null);
    for (const t of tabsEl.children) t.classList.toggle('on', t.dataset.room === room);
    // The plates: inked from the 3-D model when the page shows.
    for (const fig of spreadEl.querySelectorAll('[data-fig]')) {
      const [kind, ...rest] = fig.dataset.fig.split(':');
      const id = rest.join(':');
      if (!display || !renderer) { fig.innerHTML = '<span class="nb-wait">(no plate: drawing is off)</span>'; continue; }
      display.sketch(kind, id, renderer, progress).then((canvas) => {
        if (!fig.isConnected) return;
        if (!canvas) { fig.innerHTML = '<span class="nb-wait">(no plate)</span>'; return; }
        const c = document.createElement('canvas');
        c.width = canvas.width; c.height = canvas.height;
        c.getContext('2d').drawImage(canvas, 0, 0);
        fig.innerHTML = '';
        fig.appendChild(c);
      }).catch(() => { if (fig.isConnected) fig.innerHTML = '<span class="nb-wait">(no plate)</span>'; });
    }
  }
  function turnTo(n, flash = null) {
    n = Math.max(0, Math.min(count() - 1, n));
    if (n === at && !flash) return;
    const dir = n > at ? 'next' : 'prev';
    if (turning || !isOpen) { at = n; draw(); return; }
    turning = true;
    spreadEl.classList.add(`going-${dir}`);
    setTimeout(() => {
      at = n; draw();
      spreadEl.classList.remove(`going-${dir}`);
      turning = false;
      if (flash) spreadEl.querySelector(flash)?.classList.add('nb-flash');
    }, 170);
  }
  function goTo(key) {
    const i = spreadOf(key);
    if (i < 0) return false;
    turnTo(single ? i * 2 : i);
    return true;
  }

  // ── Size: the book fills the screen as an open book would; narrow screens show one page.
  function layout() {
    const W = innerWidth, H = innerHeight;
    single = W < 760 || H < 480;
    root.classList.toggle('single', single);
    // A phone held sideways: one page, as wide as reads well; a desk screen: the open spread.
    const aspect = single ? Math.max(0.72, Math.min(1.3, (W * 0.8) / (H * 0.94))) : 1.46;
    let h = Math.min(H * (single ? 0.94 : 0.88), 860), w = h * aspect;
    const maxW = W * (single ? 0.84 : 0.88);
    if (w > maxW) { w = maxW; h = w / aspect; }
    if (single && w < 280) w = Math.min(W * 0.9, 300);
    book.style.width = `${Math.round(w)}px`;
    book.style.height = `${Math.round(h)}px`;
    // One unit: a hundredth of the book's height, a little more on a phone so the text stays readable.
    root.style.setProperty('--u', `${(single ? Math.max(h / 100, 7.2) : Math.max(h / 100, 6)).toFixed(2)}px`);
  }

  function buildTabs() {
    tabsEl.innerHTML = nb.sections().map((s, i) => `<div class="nb-tab" data-room="${s.room}" title="${esc(s.name)}"><span class="n">${i + 1} </span>${esc(TAB_NAMES[s.room] ?? s.name)}</div>`).join('');
  }

  function refresh() {
    const key = (() => { const sp = spreads[single ? Math.floor(at / 2) : at]; return sp?.find((p) => p.type === 'entry')?.id ?? sp?.find((p) => p.section)?.section.room ?? null; })();
    spreads = plan();
    buildTabs();
    if (key) { const i = spreadOf(key); if (i >= 0) at = single ? i * 2 : i; }
    at = Math.max(0, Math.min(count() - 1, at));
    if (isOpen) draw();
  }

  // ── Input
  const onKey = (e) => {
    if (!isOpen) return;
    const k = e.code;
    if (k === 'Tab' || k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (k === 'ArrowRight' || k === 'PageDown' || k === 'KeyD' || k === 'Space') turnTo(at + 1);
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'KeyA') turnTo(at - 1);
    else if (k === 'Home') turnTo(0);
    else if (k === 'End') turnTo(count() - 1);
    else if (/^Digit[1-7]$/.test(k)) goTo(NOTEBOOK_ROOMS[Number(k.slice(5)) - 1]);
    else if (k !== 'KeyW' && k !== 'KeyS' && !k.startsWith('Arrow')) return; // M and the rest go on to the game
    // The book has the keys while it is open: the inventor does not walk off under it.
    e.preventDefault(); e.stopPropagation();
  };
  addEventListener('keydown', onKey, true);
  prevBtn.onclick = () => turnTo(at - 1);
  nextBtn.onclick = () => turnTo(at + 1);
  root.querySelector('.nb-close').onclick = () => close();
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const go = e.target.closest('[data-go]');
    if (go) { goTo(go.dataset.go); return; }
    const tab = e.target.closest('.nb-tab');
    if (tab) { goTo(tab.dataset.room); return; }
    if (e.target.closest('a, button, .nb-tabs')) return;
    // A click on a page's outer part turns it.
    const page = e.target.closest('.nb-page');
    if (!page) return;
    const r = page.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width;
    if (single) { if (fx > 0.7) turnTo(at + 1); else if (fx < 0.3) turnTo(at - 1); }
    else if (page.classList.contains('r') && fx > 0.6) turnTo(at + 1);
    else if (page.classList.contains('l') && fx < 0.4) turnTo(at - 1);
  });
  let swipe = null;
  root.addEventListener('touchstart', (e) => { if (e.touches.length === 1) swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() }; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4 && performance.now() - swipe.t < 700) turnTo(at + (dx < 0 ? 1 : -1));
    swipe = null;
  }, { passive: true });
  addEventListener('resize', () => { if (isOpen) { const was = single; layout(); if (was !== single) { at = was ? Math.floor(at / 2) : at * 2; } draw(); } });

  function open(key = null) {
    spreads = plan();
    buildTabs();
    layout();
    at = Math.max(0, Math.min(count() - 1, at));
    if (key) { const i = spreadOf(key); if (i >= 0) at = single ? i * 2 : i; }
    draw();
    isOpen = true;
    root.classList.add('on');
    onOpen?.();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('on');
    onClose?.();
  }

  return {
    element: root, open, close, refresh, goTo,
    toggle() { if (isOpen) close(); else open(); },
    /** A finished piece's page (once). Returns whether it was new. */
    add(card) { const added = nb.add(card); if (added) refresh(); return added; },
    get isOpen() { return isOpen; },
    get page() { return at; },
    notebook: nb,
  };
}
