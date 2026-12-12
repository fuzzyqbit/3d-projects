// Physically based surfaces for the hall and the rooms, painted in code. (Adapted from Boarding
// Party's surfaces.js.) Each surface is painted on four canvas layers at once (colour, height,
// roughness, metalness) with the same shapes, so a nail head is raised, darker and shinier, and a
// worn path down the floorboards is smoother and paler. The GPU then turns the height into a
// normal map and a cavity occlusion term, packed with roughness and metalness as an ORM texture
// (R occlusion, G roughness, B metalness). Nothing is downloaded. Every painter is seeded.
//
// Surfaces (each one repeating tile, its size in metres in TILE_M):
//   planks   oak floorboards, waxed, worn pale down the walking lines, nailed at the joists
//   timber   sawn oak for beams, posts and trusses: grain, checks and old adze marks
//   brick    red-brown brick in Flemish bond, lime mortar, soot higher up
//   stone    honey sandstone ashlar, tooled faces and chipped arrises
//   iron     cast and wrought iron painted deep green-black, rivets, the paint worn to metal
//   plaster  lime plaster, warm and mottled, hairline cracks and a damp tide line low down
//   brass    brass with tarnish in the hollows, polished where it is handled
//   flags    big stone floor flags, worn hollow, dirt in the joints
//   mud      sun-dried mudbrick under a mud render (the Nile)
//   panel    oak wall panelling (the labs)
import * as THREE from 'three';
import { rng } from './paint.js';
import { tileSize } from './quality.js';
import { isPi, pi } from './pi.js';

let bakeRenderer = null;
let quality = 'high';
/** The renderer that bakes normal and ORM maps, and the quality (texture sizes). */
export function setSurfaceRenderer(renderer, q = 'high') { bakeRenderer = renderer; quality = q; }

/** Metres of surface one repeat of each tile covers (geometry UVs are in metres / TILE_M). */
export const TILE_M = { planks: 2.4, timber: 2, brick: 1.8, stone: 3, iron: 1.5, plaster: 3, brass: 0.6, flags: 4, mud: 3, panel: 2.4 };

const LAYERS = [['alb', 'c'], ['hgt', 'h'], ['rgh', 'r'], ['met', 'm']];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const grey = (v) => { const n = Math.round(clamp01(v) * 255); return `rgb(${n},${n},${n})`; };
const hex = (c) => (typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c);
/** A colour ('#rrggbb', 'rgb(r,g,b)' or a number) as [r, g, b]. */
function rgbArr(c) {
  if (typeof c === 'number') return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  if (c.startsWith('rgb')) return c.slice(c.indexOf('(') + 1, c.indexOf(')')).split(',').map(Number);
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Scale a colour by k. */
function shade(c, k) {
  const [r, g, b] = rgbArr(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${r},${g},${b})`;
}
/** Mix two colours by u. */
function mixc(a, b, u) {
  const x = rgbArr(a), y = rgbArr(b);
  const f = (i) => Math.round(x[i] * (1 - u) + y[i] * u);
  return `rgb(${f(0)},${f(1)},${f(2)})`;
}

/**
 * Four canvases drawn in step, in design units of 512 per tile whatever the pixel size.
 * props: {c: colour, h: height 0..1, r: roughness, m: metalness, a: alpha for all, ca/ha/ra/ma: per layer}.
 */
function painter(px) {
  const L = {};
  for (const [k] of LAYERS) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.scale(px / 512, px / 512);
    L[k] = { c, g };
  }
  const rgbOf = (k, v) => {
    if (typeof v === 'number' && k !== 'alb') { const n = Math.round(clamp01(v) * 255); return `${n},${n},${n}`; }
    return rgbArr(hex(v)).join(',');
  };
  function draw(props, build, stroke = 0) {
    for (const [k, s] of LAYERS) {
      const v = props[s];
      if (v === undefined || v === null) continue;
      const g = L[k].g;
      g.globalAlpha = props[s + 'a'] ?? props.a ?? 1;
      const style = typeof v === 'number' && k !== 'alb' ? grey(v) : hex(v);
      g.beginPath();
      build(g);
      if (stroke) { g.strokeStyle = style; g.lineWidth = stroke; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); } else { g.fillStyle = style; g.fill(); }
    }
    for (const [k] of LAYERS) L[k].g.globalAlpha = 1;
  }
  // Each shape is drawn at its place and wrapped round the tile's edges, so the tile repeats seamlessly.
  const wrapped = (x, y, w, h, fn) => {
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      if (x + dx > 512 || x + w + dx < 0 || y + dy > 512 || y + h + dy < 0) continue;
      fn(dx, dy);
    }
  };
  const P = {
    L, px,
    rect: (x, y, w, h, p) => wrapped(x, y, w, h, (dx, dy) => draw(p, (g) => g.rect(x + dx, y + dy, w, h))),
    ellipse: (x, y, rx, ry, rot, p) => wrapped(x - rx - ry, y - rx - ry, 2 * (rx + ry), 2 * (rx + ry), (dx, dy) => draw(p, (g) => g.ellipse(x + dx, y + dy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2))),
    poly: (pts, p) => {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      wrapped(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0, (dx, dy) => draw(p, (g) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.closePath(); }));
    },
    line: (x0, y0, x1, y1, width, p) => wrapped(Math.min(x0, x1) - width, Math.min(y0, y1) - width, Math.abs(x1 - x0) + 2 * width, Math.abs(y1 - y0) + 2 * width, (dx, dy) => draw(p, (g) => { g.moveTo(x0 + dx, y0 + dy); g.lineTo(x1 + dx, y1 + dy); }, width)),
    curve: (pts, width, p) => {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const x0 = Math.min(...xs) - width, y0 = Math.min(...ys) - width;
      wrapped(x0, y0, Math.max(...xs) - x0 + width, Math.max(...ys) - y0 + width, (dx, dy) => draw(p, (g) => { g.moveTo(pts[0][0] + dx, pts[0][1] + dy); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + dx, pts[i][1] + dy); }, width));
    },
    /** A linear fade from props at one edge to nothing at the other (dir 1 down, -1 up). */
    fade(x, y, w, h, p, dir = 1) {
      for (const [k, s] of LAYERS) {
        const v = p[s];
        if (v === undefined) continue;
        const g = L[k].g, a = p[s + 'a'] ?? p.a ?? 1, rgb = rgbOf(k, v);
        const gr = g.createLinearGradient(0, dir > 0 ? y : y + h, 0, dir > 0 ? y + h : y);
        gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.fillRect(x, y, w, h);
      }
    },
    /** A soft round blotch (radial fade), wrapped round the tile. */
    blot(x, y, rad, p, squash = 1) {
      wrapped(x - rad, y - rad, 2 * rad, 2 * rad, (dx, dy) => {
        for (const [k, s] of LAYERS) {
          const v = p[s];
          if (v === undefined) continue;
          const g = L[k].g, a = p[s + 'a'] ?? p.a ?? 1, rgb = rgbOf(k, v);
          g.save(); g.translate(x + dx, y + dy); g.scale(1, squash);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
          gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          g.fillStyle = gr; g.fillRect(-rad, -rad, rad * 2, rad * 2);
          g.restore();
        }
      });
    },
    dispose() { for (const [k] of LAYERS) { L[k].c.width = L[k].c.height = 1; } },
  };
  return P;
}

// ── Painting vocabulary.
const GRIME = '#1c1610';
const IRON = '#3d3b38';

/** Fine speckle and broad roughness smudges over a region, so nothing is flat. */
function texture(P, r, x, y, w, h, { specks = 600, smudges = 14, dark = 0.12 } = {}) {
  for (let i = 0; i < smudges; i++) P.blot(x + r() * w, y + r() * h, 20 + r() * 70, { r: r() < 0.5 ? 0.85 : 0.4, ra: 0.12 + r() * 0.12, c: r() < 0.5 ? GRIME : '#ffffff', ca: r() < 0.5 ? 0.06 : 0.025 });
  for (let i = 0; i < specks; i++) {
    const s = 0.6 + r() * 1.8, d = r() < 0.6;
    P.rect(x + r() * w, y + r() * h, s, s, { c: d ? '#000000' : '#ffffff', ca: (d ? dark : dark * 0.4) * r(), r: d ? 0.9 : 0.45, ra: 0.25 });
  }
}
/**
 * Wood grain along x inside a rectangle. Sawn oak shows its growth rings as fine, close, gently
 * wandering lines a shade darker than the wood, with broad soft streaks of lighter and darker
 * wood between them, and now and then a small pin knot the lines bend round. Nothing is drawn
 * thick or black: from a metre or two away grain reads as a texture, not as lines.
 */
function grain(P, r, x, y, w, h, base, { lines = 14, knots = 1, dark = 0.72, wave = 3, height = 0.5 } = {}) {
  const ph = r() * 10, freq = 0.006 + r() * 0.012;
  // Broad streaks first: lighter and darker bands of wood running along the grain.
  const bands = Math.max(2, Math.round(lines / 4));
  for (let i = 0; i < bands; i++) {
    const by = y + r() * h, bh = (h / bands) * (0.4 + r() * 0.9);
    P.rect(x, by - bh / 2, w, bh, { c: shade(base, r() < 0.5 ? 0.9 : 1.08), ca: 0.12 + r() * 0.1 });
  }
  // The rings: two or three times as many as asked for, each thin and faint, bending round any knot.
  const knotAt = [];
  for (let i = 0; i < knots; i++) if (r() < 0.35) knotAt.push([x + 20 + r() * Math.max(1, w - 40), y + h * (0.2 + r() * 0.6), 1.5 + r() * 2.5]);
  const n = Math.round(lines * 2.4), amp0 = wave * 0.6;
  for (let i = 0; i < n; i++) {
    const y0 = y + (i + r() * 0.9) * (h / n), amp = amp0 * (0.4 + r());
    const pts = [];
    for (let s = 0; s <= 32; s++) {
      const px = x + (w * s) / 32;
      let py = y0 + Math.sin(px * freq + ph + i * 0.21) * amp + Math.sin(px * freq * 2.7 + i * 0.5) * amp * 0.25;
      for (const [kx, ky, kr] of knotAt) { const d = Math.hypot((px - kx) / (kr * 6), (py - ky) / (kr * 2.5)); if (d < 1.6) py += Math.sign(py - ky || 1) * kr * 1.6 * Math.exp(-d * d); }
      pts.push([px, py]);
    }
    const k = dark + r() * 0.14, late = r() < 0.3;
    P.curve(pts, late ? 0.9 + r() * 0.5 : 0.45 + r() * 0.4, { c: shade(base, k), ca: (late ? 0.22 : 0.14) + r() * 0.12, h: height - (late ? 0.012 : 0.006), ha: 0.4, r: 0.66, ra: 0.12 });
  }
  // Pin knots: small, dark, soft-edged, a little sunk.
  for (const [kx, ky, kr] of knotAt) {
    P.blot(kx, ky, kr * 3.2, { c: shade(base, 0.7), ca: 0.35, h: height - 0.01, ha: 0.4 }, 0.6);
    P.ellipse(kx, ky, kr, kr * 0.6, 0, { c: shade(base, 0.5), ca: 0.6, h: height - 0.03, ha: 0.6, r: 0.75, ra: 0.5 });
  }
}
/** Nail or rivet heads: raised, dark iron with a bright worn top and a ring of grime. */
function nails(P, pts, s = 2.2, metal = 0.7) {
  for (const [x, y] of pts) {
    P.ellipse(x, y, s * 1.6, s * 1.6, 0, { c: GRIME, ca: 0.35, r: 0.9, ra: 0.4 });
    P.ellipse(x, y, s, s, 0, { c: '#2a2622', h: 0.68, r: 0.5, m: metal });
    P.ellipse(x - s * 0.25, y - s * 0.25, s * 0.45, s * 0.45, 0, { c: '#77726a', ca: 0.6, h: 0.72, m: metal, r: 0.35 });
  }
}
/**
 * Hairline cracks: fine, faint, jagged lines that taper out, with a twig or two off them and a
 * faint soft shadow either side, sunk only a little. `a` is how dark the line is at its darkest.
 */
function cracks(P, r, x, y, n, len, { c = '#2a2018', a = 0.4, h = 0.42 } = {}) {
  const run = (px, py, ang, l, depth, k) => {
    const steps = Math.max(4, Math.round(l / 6)), pts = [[px, py]];
    for (let s = 0; s < steps; s++) { ang += (r() - 0.5) * 0.9; px += Math.cos(ang) * l / steps; py += Math.sin(ang) * l / steps; pts.push([px, py]); }
    // drawn in pieces, each a little fainter, so the crack fades out along its length
    const seg = Math.max(2, Math.round(steps / 3));
    for (let s = 0; s < pts.length - 1; s += seg) {
      const part = pts.slice(s, s + seg + 1), fade = k * (1 - (s / pts.length) * 0.6);
      P.curve(part, 2.2, { c, ca: a * 0.12 * fade });
      P.curve(part, 0.35 + r() * 0.25, { c, ca: a * 0.8 * fade, h: h + (0.5 - h) * 0.55, ha: 0.35, r: 0.9, ra: 0.2 });
    }
    if (depth < 1 && r() < 0.7) { const at = pts[1 + Math.floor(r() * (pts.length - 2))]; run(at[0], at[1], ang + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), l * (0.3 + r() * 0.3), depth + 1, k * 0.7); }
  };
  for (let i = 0; i < n; i++) run(x + (r() - 0.5) * 200, y + (r() - 0.5) * 200, r() * Math.PI * 2, len * (0.6 + r() * 0.5), 0, 1);
}
/** Scratches: thin pale lines. */
function scratches(P, r, x, y, w, h, n, len = 40, colour = '#d8c8a8', metal = 0, k = 1) {
  for (let i = 0; i < n; i++) {
    const sx = x + r() * w, sy = y + r() * h, a = r() * Math.PI, l = len * (0.3 + r());
    P.line(sx, sy, sx + Math.cos(a) * l, sy + Math.sin(a) * l, 0.5 + r() * 1.0, { c: colour, ca: (0.12 + r() * 0.2) * k, r: 0.35, ra: 0.4 * k, ...(metal ? { m: metal, ma: 0.5 } : {}) });
  }
}

// ── The tiles. Canvas y = 0 is the top of the tile (the top of a wall).
const TILES = {
  /** Oak floorboards: twelve boards of 20 cm across the tile, butt-jointed, nailed, waxed and worn. */
  planks(P, r) {
    P.rect(0, 0, 512, 512, { c: '#1a120b', h: 0.2, r: 0.9, m: 0 });
    const n = 12, bw = 512 / n;
    for (let i = 0; i < n; i++) {
      const y = i * bw;
      // Each board row is two or three lengths, butted end to end at a joist.
      let x = -r() * 200;
      while (x < 512) {
        const len = 180 + r() * 260;
        const base = mixc('#6e4a2c', '#9a6d42', r());
        const k = 0.88 + r() * 0.2;
        P.rect(x + 1, y + 1, len - 2, bw - 2, { c: shade(base, k), h: 0.5, r: 0.5 + r() * 0.12, m: 0 });
        grain(P, r, x + 1, y + 2, len - 2, bw - 4, shade(base, k), { lines: 7 + Math.floor(r() * 5), knots: 1, wave: 1.2, dark: 0.78 });
        // The board's edges are a touch lower and darker, as boards cup with age.
        P.rect(x + 1, y + 1, len - 2, 2.5, { c: '#000000', ca: 0.18, h: 0.46 });
        P.rect(x + 1, y + bw - 3.5, len - 2, 2.5, { c: '#000000', ca: 0.22, h: 0.46 });
        // Nails at each end, two to a board.
        nails(P, [[x + 8, y + bw * 0.3], [x + 8, y + bw * 0.7], [x + len - 8, y + bw * 0.3], [x + len - 8, y + bw * 0.7]], 1.05, 0.6);
        x += len;
      }
    }
    // Wax in the board edges, grime in the gaps.
    for (let i = 0; i <= n; i++) P.rect(0, i * bw - 0.8, 512, 1.6, { c: '#0b0805', h: 0.08, r: 0.95 });
    // Worn paler and smoother down the walking lines; darker, rougher near the edges.
    for (let i = 0; i < 7; i++) P.blot(r() * 512, r() * 512, 80 + r() * 120, { c: '#c09a6c', ca: 0.1, r: 0.32, ra: 0.3 }, 0.6);
    for (let i = 0; i < 10; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: GRIME, ca: 0.14, r: 0.8, ra: 0.25 });
    // Scuffs from boots and dragged benches, a spill or two, old scorch from a dropped coal.
    scratches(P, r, 0, 0, 512, 512, 90, 30, '#caa476', 0, 0.4);
    for (let i = 0; i < 3; i++) P.blot(r() * 512, r() * 512, 10 + r() * 20, { c: '#120c06', ca: 0.18, r: 0.25, ra: 0.5 });
    texture(P, r, 0, 0, 512, 512, { specks: 2200, smudges: 26, dark: 0.14 });
  },
  /** Sawn oak for beams and posts, grain running along the tile (x), with checks and adze marks. */
  timber(P, r) {
    const base = '#5c3e24';
    P.rect(0, 0, 512, 512, { c: base, h: 0.5, r: 0.72, m: 0 });
    for (let band = 0; band < 4; band++) {
      const y = band * 128;
      P.rect(0, y, 512, 128, { c: shade(base, 0.92 + r() * 0.14), ca: 0.5, h: 0.5 });
      grain(P, r, -20, y, 552, 128, shade(base, 0.95), { lines: 22, knots: 2, wave: 3, dark: 0.74 });
    }
    // Checks: long drying cracks along the grain.
    for (let i = 0; i < 6; i++) {
      const y = r() * 512, x = r() * 512, len = 60 + r() * 180, pts = [];
      for (let s = 0; s <= 12; s++) pts.push([x + (len * s) / 12, y + Math.sin(s * 0.9 + i) * 1.2 + (r() - 0.5) * 0.8]);
      // thin in the middle of the check and closing up at its ends
      P.curve(pts, 1.8, { c: '#1a1008', ca: 0.12 });
      P.curve(pts.slice(2, -2), 0.6 + r() * 0.5, { c: '#140c06', ca: 0.55, h: 0.36, ha: 0.7, r: 0.95 });
    }
    // Faint adze facets: broad, shallow scallops across the grain.
    for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 26 + r() * 20, { h: r() < 0.5 ? 0.54 : 0.46, ha: 0.35, c: r() < 0.5 ? '#ffffff' : '#000000', ca: 0.03 }, 0.45);
    for (let i = 0; i < 12; i++) P.blot(r() * 512, r() * 512, 50 + r() * 90, { c: GRIME, ca: 0.16, r: 0.85, ra: 0.2 });
    texture(P, r, 0, 0, 512, 512, { specks: 1400, smudges: 20, dark: 0.12 });
  },
  /** Red-brown brick in Flemish bond: 24 courses of 7.5 cm, lime mortar, soot higher up. */
  brick(P, r) {
    P.rect(0, 0, 512, 512, { c: '#8d8170', h: 0.32, r: 0.95, m: 0 });
    const courses = 24, ch = 512 / courses, stretcher = 64, header = 30.4;
    for (let row = 0; row < courses; row++) {
      const y = row * ch;
      let x = row % 2 ? -header / 2 - 4 : 0, k = 0;
      while (x < 512) {
        const w = k % 2 ? header - 2.4 : stretcher - 2.4;
        const base = mixc('#7a3a24', '#a2583a', r());
        const cc = r() < 0.05 ? '#5a3226' : r() < 0.06 ? '#b07450' : base; // the odd over-burnt or pale brick
        const kk = 0.88 + r() * 0.22;
        P.rect(x + 1.2, y + 1.2, w, ch - 2.4, { c: shade(cc, kk), h: 0.56 + r() * 0.04, r: 0.82 + r() * 0.1 });
        // Pitted faces and softened arrises.
        for (let s = 0; s < 6; s++) P.ellipse(x + 1.2 + r() * w, y + 2 + r() * (ch - 4), 0.5 + r() * 1.0, 0.4 + r() * 0.7, 0, { c: '#2a140c', ca: 0.25, h: 0.52 });
        P.rect(x + 1.2, y + 1.2, w, 1.2, { c: '#ffffff', ca: 0.05, h: 0.58 });
        if (r() < 0.2) P.poly([[x + 1.2, y + 1.2], [x + 1.2 + 4 + r() * 5, y + 1.2], [x + 1.2, y + 4 + r() * 4]], { c: '#8d8170', h: 0.36, r: 0.95 });
        x += w + 2.4; k++;
      }
    }
    // Soot and grime darkening up the wall, lime bloom low down.
    P.fade(0, 0, 512, 300, { c: '#120c08', ca: 0.32, r: 0.9, ra: 0.2 });
    P.fade(0, 400, 512, 112, { c: '#d8d0bf', ca: 0.12, r: 0.95, ra: 0.2 }, -1);
    for (let i = 0; i < 14; i++) P.blot(r() * 512, r() * 512, 30 + r() * 90, { c: GRIME, ca: 0.15, r: 0.9, ra: 0.2 });
    texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 18, dark: 0.14 });
  },
  /** Honey sandstone ashlar: courses of 50 cm, blocks of uneven length, tooled faces, chipped arrises. */
  stone(P, r) {
    // Fine lime mortar joints, a little paler and greyer than the stone and set back only a few
    // millimetres: ashlar is laid tight, so the joints read as thin lines, not dark grooves.
    P.rect(0, 0, 512, 512, { c: '#a49272', h: 0.44, r: 0.95 });
    const rows = 6, rh = 512 / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      let x = -r() * 120;
      while (x < 512) {
        const w = 90 + r() * 110, base = mixc('#b7a07a', '#cbb895', r()), k = 0.9 + r() * 0.16;
        // the block, its arrises worn a little round (a soft step, not an outline)
        P.rect(x + 1.2, y + 1.2, w - 2.4, rh - 2.4, { c: shade(base, k * 0.96), h: 0.48, r: 0.88 });
        P.rect(x + 2.4, y + 2.4, w - 4.8, rh - 4.8, { c: shade(base, k), h: 0.5, r: 0.86 });
        // Tooling: fine parallel strokes at a slant, felt more than seen.
        const ang = (r() - 0.5) * 0.6 + 0.9;
        for (let t = 0; t < 40; t++) {
          const tx = x + 4 + r() * (w - 8), ty = y + 4 + r() * (rh - 8), l = 6 + r() * 10;
          P.line(tx, ty, tx + Math.cos(ang) * l, ty + Math.sin(ang) * l, 0.6, { c: shade(base, 0.9), ca: 0.08, h: 0.49, ha: 0.25 });
        }
        // The odd small chip off an arris, anywhere along its edges.
        for (let c = 0; c < 2; c++) {
          if (r() < 0.45) continue;
          const top = r() < 0.5, along = r();
          const cx = top ? x + 4 + along * (w - 8) : x + 2.4 + (r() < 0.5 ? 0 : w - 4.8), cy = top ? y + 2.4 + (r() < 0.5 ? 0 : rh - 4.8) : y + 4 + along * (rh - 8);
          P.ellipse(cx, cy, 1 + r() * 2.2, 0.8 + r() * 1.5, r() * 3, { c: shade(base, 0.86), ca: 0.8, h: 0.45, r: 0.95 });
        }
        // Weathering: darker towards the bottom of each block, iron stains here and there.
        P.fade(x + 2, y + rh - 30, w - 4, 28, { c: '#3a2e20', ca: 0.18, r: 0.95, ra: 0.2 }, -1);
        if (r() < 0.25) P.blot(x + r() * w, y + r() * rh, 10 + r() * 20, { c: '#8a5a30', ca: 0.2 });
        x += w;
      }
    }
    for (let i = 0; i < 18; i++) P.blot(r() * 512, r() * 512, 30 + r() * 90, { c: GRIME, ca: 0.1, r: 0.95, ra: 0.2 });
    texture(P, r, 0, 0, 512, 512, { specks: 2400, smudges: 20, dark: 0.16 });
  },
  /** Painted cast iron: deep green-black paint, rows of rivets, paint worn to dark metal, a little rust. */
  iron(P, r) {
    const paint = '#1e2a24';
    P.rect(0, 0, 512, 512, { c: paint, h: 0.5, r: 0.48, m: 0 });
    // Plates and flanges, the paint pooled thicker at their edges.
    for (const [x, y, w, h] of [[0, 0, 512, 256], [0, 256, 256, 256], [256, 256, 256, 256]]) {
      P.rect(x + 3, y + 3, w - 6, h - 6, { c: shade(paint, 0.95 + r() * 0.1), h: 0.52, r: 0.42 + r() * 0.1 });
      P.rect(x + 3, y + 3, w - 6, 3, { c: '#000000', ca: 0.3, h: 0.46 });
      const pts = [];
      for (let k = x + 14; k < x + w - 6; k += 26) pts.push([k, y + 12], [k, y + h - 12]);
      nails(P, pts, 4.2, 0);
    }
    // Paint worn through to dark iron, mostly at edges and on the rivet heads.
    for (let i = 0; i < 90; i++) {
      const x = r() * 512, y = r() < 0.6 ? (r() < 0.5 ? r() * 20 : 236 + r() * 40) : r() * 512, s = 1 + r() ** 2 * 7;
      P.ellipse(x, y, s, s * (0.4 + r() * 0.6), r() * 3, { c: IRON, h: 0.47, r: 0.35, m: 0.9 });
    }
    // Rust weeping from a few rivets, and dust settled on the upper faces.
    for (let i = 0; i < 8; i++) { const x = r() * 512, y = r() * 512; P.fade(x - 3, y, 6, 30 + r() * 50, { c: '#6a3a1a', ca: 0.35, r: 0.9, ra: 0.5 }); }
    P.fade(0, 0, 512, 60, { c: '#8a8070', ca: 0.08, r: 0.9, ra: 0.3 });
    scratches(P, r, 0, 0, 512, 512, 60, 30, '#5a5852', 0.8);
    texture(P, r, 0, 0, 512, 512, { specks: 1200, smudges: 22, dark: 0.1 });
  },
  /**
   * Lime plaster: warm and softly mottled, the trowel's sweeps faintly in the surface, a few fine
   * hairline cracks, and grime and old damp in soft patches and runs. Nothing here runs across the
   * tile in a band: the tile repeats up the wall, and a band would repeat with it.
   */
  plaster(P, r) {
    P.rect(0, 0, 512, 512, { c: '#c9b997', h: 0.5, r: 0.9, m: 0 });
    for (let i = 0; i < 70; i++) P.blot(r() * 512, r() * 512, 30 + r() * 100, { c: r() < 0.5 ? '#bfae8a' : '#d4c7a8', ca: 0.14, h: r() < 0.5 ? 0.51 : 0.49, ha: 0.3 });
    // Trowel sweeps: broad, faint, flattened arcs of slightly smoother, paler plaster.
    for (let i = 0; i < 36; i++) P.blot(r() * 512, r() * 512, 40 + r() * 50, { h: 0.515, ha: 0.25, c: '#ffffff', ca: 0.025, r: 0.8, ra: 0.2 }, 0.3);
    // Old damp and grime: soft stains, and a few faint runs where water once came down.
    for (let i = 0; i < 9; i++) P.blot(r() * 512, r() * 512, 50 + r() * 90, { c: '#8a7650', ca: 0.07, r: 0.95, ra: 0.15 });
    for (let i = 0; i < 6; i++) { const x = r() * 512, y = r() * 512; P.fade(x - 2 - r() * 4, y, 4 + r() * 8, 60 + r() * 120, { c: '#7a6848', ca: 0.06 + r() * 0.04 }); }
    cracks(P, r, 256, 256, 3, 90, { c: '#3a3024', a: 0.32, h: 0.46 });
    texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 24, dark: 0.07 });
  },
  /** Brass: polished where it is handled, tarnished brown-green in the hollows. */
  brass(P, r) {
    P.rect(0, 0, 512, 512, { c: '#b48a46', h: 0.5, r: 0.3, m: 1 });
    for (let i = 0; i < 30; i++) P.blot(r() * 512, r() * 512, 30 + r() * 80, { c: '#5a4a2a', ca: 0.35, r: 0.6, ra: 0.4 });
    for (let i = 0; i < 12; i++) P.blot(r() * 512, r() * 512, 20 + r() * 40, { c: '#4a5a3a', ca: 0.2, r: 0.7, ra: 0.3, m: 0.6, ma: 0.4 });
    for (let i = 0; i < 10; i++) P.blot(r() * 512, r() * 512, 40 + r() * 60, { c: '#e0b870', ca: 0.25, r: 0.18, ra: 0.4 });
    scratches(P, r, 0, 0, 512, 512, 120, 30, '#f0d090', 1);
    texture(P, r, 0, 0, 512, 512, { specks: 800, smudges: 12, dark: 0.1 });
  },
  /** Stone flags, about a metre across, worn hollow and smooth, dirt and mortar in the joints. */
  flags(P, r) {
    P.rect(0, 0, 512, 512, { c: '#4e463a', h: 0.36, r: 0.95 });
    const cells = [[0, 0, 200, 150], [200, 0, 170, 150], [370, 0, 142, 150], [0, 150, 130, 190], [130, 150, 240, 120], [370, 150, 142, 190],
      [130, 270, 120, 70], [250, 270, 120, 70], [0, 340, 260, 172], [260, 340, 252, 172]];
    for (const [x, y, w, h] of cells) {
      const base = mixc('#6e655a', '#8c8170', r()), k = 0.85 + r() * 0.25;
      // each flag a little proud of its joint, its arrises worn round (a soft dark rim, not a line)
      P.rect(x + 1.2, y + 1.2, w - 2.4, h - 2.4, { c: shade(base, k * 0.9), h: 0.46, r: 0.85 });
      P.rect(x + 2.4, y + 2.4, w - 4.8, h - 4.8, { c: shade(base, k), h: 0.5, r: 0.8 });
      P.blot(x + w / 2, y + h / 2, Math.min(w, h) * 0.5, { c: shade(base, 1.1), ca: 0.2, h: 0.47, ha: 0.4, r: 0.55, ra: 0.4 });
      for (let i = 0; i < 2; i++) if (r() < 0.6) P.ellipse(x + 3 + r() * (w - 6), y + 2.4 + (r() < 0.5 ? 0 : h - 4.8), 1 + r() * 2.5, 0.6 + r() * 1.2, 0, { c: shade(base, 0.7), ca: 0.7, h: 0.42 });
      cracks(P, r, x + w / 2, y + h / 2, r() < 0.4 ? 1 : 0, Math.min(w, h) * 0.6, { c: '#1a160f', a: 0.4, h: 0.4 });
    }
    for (let i = 0; i < 16; i++) P.blot(r() * 512, r() * 512, 30 + r() * 70, { c: GRIME, ca: 0.15, r: 0.9, ra: 0.2 });
    texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 22, dark: 0.15 });
  },
  /** Mudbrick under a mud render: warm ochre, straw flecks, bricks showing where the render has gone. */
  mud(P, r) {
    P.rect(0, 0, 512, 512, { c: '#9a7a52', h: 0.5, r: 0.95 });
    for (let row = 0; row < 12; row++) {
      let x = (row % 2) * -40;
      while (x < 512) { const w = 76 + r() * 10; P.rect(x + 2, row * 42.6 + 2, w - 4, 38.6, { c: shade('#8a6a44', 0.9 + r() * 0.2), ca: 0.5, h: 0.48 }); x += w; }
    }
    for (let i = 0; i < 26; i++) P.blot(r() * 512, r() * 512, 40 + r() * 100, { c: '#b08c60', ca: 0.7, h: 0.55, ha: 0.7 });
    for (let i = 0; i < 400; i++) { const x = r() * 512, y = r() * 512, a = r() * Math.PI; P.line(x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 0.7, { c: '#c8a870', ca: 0.4 }); }
    cracks(P, r, 256, 256, 6, 80, { c: '#4a3420', a: 0.35, h: 0.45 });
    P.fade(0, 400, 512, 112, { c: '#5a4026', ca: 0.3, r: 0.95, ra: 0.2 }, -1);
    texture(P, r, 0, 0, 512, 512, { specks: 2400, smudges: 20, dark: 0.14 });
  },
  /** Oak panelling: raised and fielded panels in a frame, waxed, darker in the mouldings. */
  panel(P, r) {
    const base = '#5a3a22';
    P.rect(0, 0, 512, 512, { c: base, h: 0.5, r: 0.55 });
    grain(P, r, 0, 0, 512, 512, base, { lines: 40, knots: 0, wave: 2, dark: 0.8 });
    for (const [x, y, w, h] of [[24, 24, 220, 300], [268, 24, 220, 300], [24, 352, 220, 136], [268, 352, 220, 136]]) {
      P.rect(x - 6, y - 6, w + 12, h + 12, { c: shade(base, 0.6), h: 0.4, r: 0.6 });
      P.rect(x, y, w, h, { c: shade(base, 1.08), h: 0.55, r: 0.45 });
      P.rect(x + 16, y + 16, w - 32, h - 32, { c: shade(base, 1.0), h: 0.6 });
      grain(P, r, x + 16, y + 16, w - 32, h - 32, shade(base, 1.04), { lines: 12, knots: 1, wave: 1.6, dark: 0.8 });
      P.rect(x, y, w, 3, { c: '#ffffff', ca: 0.06, h: 0.57 });
    }
    for (let i = 0; i < 10; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: GRIME, ca: 0.14, r: 0.7, ra: 0.2 });
    texture(P, r, 0, 0, 512, 512, { specks: 1200, smudges: 16, dark: 0.1 });
  },
};
export const SURFACES = Object.freeze(Object.keys(TILES));

/** The painting vocabulary, for surfaces painted elsewhere (registerSurface). */
export const PAINT = Object.freeze({ texture, grain, nails, cracks, scratches, shade, mixc, GRIME });
/**
 * Add a surface painted elsewhere: paint(P, r) draws on the four layers as the tiles here do, and
 * it is baked and cached the same way. tile: the metres one repeat covers.
 */
export function registerSurface(name, paint, tile = 1) {
  if (!TILES[name]) { TILES[name] = paint; TILE_M[name] = tile; }
  return name;
}

// ── Baking: height to normals, plus cavity occlusion, on the GPU.
const BAKE_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BAKE_FS = `precision highp float;
  uniform sampler2D hgt, rgh, met; uniform vec2 texel; uniform float strength, cavity, mode;
  varying vec2 vUv;
  float H(vec2 o) { return texture2D(hgt, vUv + o * texel).r; }
  void main() {
    if (mode < 0.5) {
      float l = H(vec2(-1, 0)) + 0.5 * (H(vec2(-1, 1)) + H(vec2(-1, -1)));
      float r = H(vec2(1, 0)) + 0.5 * (H(vec2(1, 1)) + H(vec2(1, -1)));
      float d = H(vec2(0, -1)) + 0.5 * (H(vec2(1, -1)) + H(vec2(-1, -1)));
      float u = H(vec2(0, 1)) + 0.5 * (H(vec2(1, 1)) + H(vec2(-1, 1)));
      vec3 n = normalize(vec3((l - r) * strength, (d - u) * strength, 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
    } else {
      float h = H(vec2(0.0)), occ = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        vec2 d = vec2(cos(a), sin(a));
        occ += max(0.0, H(d * cavity) - h) + 0.6 * max(0.0, H(d * cavity * 3.0) - h);
      }
      float ao = clamp(1.0 - occ * 0.9, 0.25, 1.0);
      gl_FragColor = vec4(ao, texture2D(rgh, vUv).r, texture2D(met, vUv).r, 1.0);
    }
  }`;
function bake(sources, px) {
  const tex = {};
  for (const k of ['hgt', 'rgh', 'met']) {
    const t = new THREE.CanvasTexture(sources[k]);
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    tex[k] = t;
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: BAKE_VS, fragmentShader: BAKE_FS, depthTest: false, depthWrite: false,
    uniforms: {
      hgt: { value: tex.hgt }, rgh: { value: tex.rgh }, met: { value: tex.met }, texel: { value: new THREE.Vector2(1 / px, 1 / px) },
      strength: { value: 20 * px / 1024 }, cavity: { value: 3 * px / 1024 }, mode: { value: 0 },
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  const cam = new THREE.Camera();
  const opts = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8 };
  const normal = new THREE.WebGLRenderTarget(px, px, opts), orm = new THREE.WebGLRenderTarget(px, px, opts);
  const R = bakeRenderer, prev = R.getRenderTarget(), prevAuto = R.autoClear;
  R.autoClear = true;
  R.setRenderTarget(normal); R.render(quad, cam);
  mat.uniforms.mode.value = 1;
  R.setRenderTarget(orm); R.render(quad, cam);
  R.setRenderTarget(prev); R.autoClear = prevAuto;
  for (const t of Object.values(tex)) t.dispose();
  mat.dispose(); quad.geometry.dispose();
  return { normal: normal.texture, orm: orm.texture, targets: [normal, orm] };
}

/** One repeating PBR set for a surface: {map, normalMap, ormMap}. Cached per quality. */
const setCache = new Map();
// Who uses each cached set: the live materials made on it (a material leaves when it is disposed).
// A set no live material uses can be freed (releaseSurfaces), and is painted and baked afresh if
// asked for again: a world's own surfaces (its daub, its brick, its thatch) go with the world.
const setUsers = new Map(), setTargets = new Map();
export function surfaceSet(name) {
  const key = `${name}:${quality}`;
  if (setCache.has(key)) return setCache.get(key);
  if (!TILES[name]) throw new Error(`no surface ${name}`);
  const px = tileSize(quality);
  const P = painter(px);
  TILES[name](P, rng(500 + name.length * 31 + name.charCodeAt(0) * 7));
  const map = new THREE.CanvasTexture(P.L.alb.c);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const { normal, orm, targets } = bake({ hgt: P.L.hgt.c, rgh: P.L.rgh.c, met: P.L.met.c }, px);
  for (const k of ['hgt', 'rgh', 'met']) P.L[k].c.width = P.L[k].c.height = 1;
  const set = { map, normalMap: normal, ormMap: orm };
  setCache.set(key, set);
  setUsers.set(key, new Set());
  setTargets.set(key, targets);
  return set;
}

/** The cached surface sets and how many live materials use each: [[name:quality, n], ...] (for checking). */
export const surfaceUsers = () => [...setUsers].map(([k, u]) => [k, u.size]);

/**
 * Free every cached surface set that no live material uses (all the materials made on it have been
 * disposed): its albedo texture and its baked normal and ORM targets. Returns the names freed.
 * The page calls it after freeing a place (core/place-cache.js); the hall's surfaces stay in use.
 */
export function releaseSurfaces() {
  const freed = [];
  for (const [key, users] of setUsers) {
    if (users.size) continue;
    const set = setCache.get(key);
    set?.map.dispose();
    for (const t of setTargets.get(key) ?? []) { t.dispose(); t.texture.dispose(); } // (the target frees its texture; the texture's own event tells its watchers)
    setCache.delete(key); setUsers.delete(key); setTargets.delete(key);
    freed.push(key.slice(0, key.lastIndexOf(':')));
  }
  return freed;
}

/** Shared GLSL: the ORM sample, roughness, metalness and the baked cavity as ambient occlusion. */
function pbrChunks(sh, { sample, tbnUv }) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', `${sample}
      diffuseColor *= albS;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * ormS.g;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * ormS.b;')
    .replace('#include <normal_fragment_maps>', `
      vec3 mapN = nrmS.xyz * 2.0 - 1.0;
      mapN.xy *= normalScale;
      mat3 tbnS = getTangentFrame(- vViewPosition, normal, ${tbnUv});
      normal = normalize(tbnS * mapN);`)
    .replace('#include <aomap_fragment>', `
      float ambientOcclusion = ormS.r;
      reflectedLight.indirectDiffuse *= ambientOcclusion;
      #if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao = saturate(dot(geometryNormal, geometryViewDir));
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNVao, ambientOcclusion, material.roughness);
      #endif`);
}

/**
 * A standard material from one repeating surface set (UVs in metres / TILE_M, as the geometry
 * builders make them), with a slow world-space variation so big surfaces never look printed.
 * extra: any MeshStandardMaterial options (color tints the surface).
 */
export function surfaceMaterial(name, extra = {}, key = name) {
  const set = surfaceSet(name);
  const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.ormMap, metalnessMap: set.ormMap, roughness: 1, metalness: 1, ...extra });
  const users = setUsers.get(`${name}:${quality}`);
  users?.add(m);
  m.addEventListener('dispose', () => users?.delete(m));
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpS = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpS = instanceMatrix * wpS;
        #endif
        vWPos = (modelMatrix * wpS).xyz;
      `);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      float hashS(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vnoiseS(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hashS(i), hashS(i + vec3(1, 0, 0)), f.x), mix(hashS(i + vec3(0, 1, 0)), hashS(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hashS(i + vec3(0, 0, 1)), hashS(i + vec3(1, 0, 1)), f.x), mix(hashS(i + vec3(0, 1, 1)), hashS(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }`);
    pbrChunks(sh, {
      tbnUv: 'vMapUv',
      sample: `
        vec4 albS = texture2D(map, vMapUv);
        vec4 ormS = texture2D(roughnessMap, vMapUv);
        vec4 nrmS = texture2D(normalMap, vMapUv);
        float macroS = vnoiseS(vWPos * 0.31) * 0.6 + vnoiseS(vWPos * 1.3 + 3.0) * 0.4;
        albS.rgb *= mix(0.8, 1.1, macroS);
        ormS.g = clamp(ormS.g + (0.5 - macroS) * 0.16, 0.04, 1.0);`,
    });
  };
  // Every painted surface runs the same shader: in Pi mode they share one program too, so a frame
  // changes program (and sends its per-program uniforms again) a few times rather than once a surface.
  const shared = isPi() && pi().merge;
  m.customProgramCacheKey = () => (shared ? 'surface' : `surface-${key}`);
  return m;
}
