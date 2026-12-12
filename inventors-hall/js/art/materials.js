// Materials for the parts and the lab apparatus, painted in code (after Boarding Party's
// render/surfaces.js and art/clone.js). The room surfaces in render/surfaces.js are room-sized
// tiles (a floorboard, a course of brick); these are part-sized: wood grain you see on a gear,
// hammer marks on an iron strap, tarnish on a bronze bush.
//
// HOW IT IS MADE
// - A few material families, each one shared material for every part that uses it: wood, iron,
//   cuprous metals (bronze, brass, copper, lead, tin, silver, zinc), leather, fibre (rope, cord,
//   canvas), stone, earth (fired clay, mudbrick, brick) and ember (glowing charcoal).
// - Each family has a repeating detail set painted on canvas in the browser: a colour map near white
//   (the grain, pores, tarnish and grime that vary the colour), a height map turned into a normal
//   map, and an ORM map (R occlusion from the height's hollows, G roughness, B metalness). In node
//   there is no canvas: the materials are made without maps, so the tests can build every model.
// - The colour of each piece is a vertex colour from LOOKS (oak, hornbeam, wrought iron, bronze,
//   goat leather, hemp, soapstone, fired clay...), multiplied by the detail map. So an oak wheel with
//   hornbeam cogs is one wood material and one draw call.
// - UVs are in metres divided by the family's TILE, with the grain (or the rope's lay) along u.
import * as THREE from 'three';
import { isPi, pi } from '../render/pi.js';
import { glassMaterial as blendedGlassMaterial } from '../render/lab/glass.js';

/** Metres of surface one repeat of each family's detail maps covers. */
export const TILE = { wood: 0.55, iron: 0.35, cuprous: 0.3, leather: 0.3, fibre: 0.08, stone: 0.5, earth: 0.45, ember: 0.25, brick: 0.675, soft: 0.3 };

/**
 * Every look a piece can have: its family and its colour (sRGB). The colours are the real
 * materials' colours, darkened a little where the maps lighten.
 */
export const LOOKS = {
  // Wood. Oak is the default timber; old oak has weathered greyer; fir and pine are pale deal.
  oak: ['wood', '#7c6448'], oakOld: ['wood', '#6a5a4a'], oakDark: ['wood', '#54402c'], elm: ['wood', '#7a6048'],
  fir: ['wood', '#ac9068'], ash: ['wood', '#a8957a'], hornbeam: ['wood', '#c4b08e'], box: ['wood', '#d8b878'],
  olive: ['wood', '#987a4e'], willow: ['wood', '#a89462'], bark: ['wood', '#6a6248'], lignum: ['wood', '#6a4a2a'],
  reed: ['wood', '#c2ae74'], cork: ['wood', '#a87e52'], mahogany: ['wood', '#5a3828'], card: ['wood', '#3a2e26'], deal: ['wood', '#c4a676'], greenBark: ['wood', '#5e6238'], ochre: ['wood', '#8a3a22'], pitch: ['wood', '#1e1810'], pitchedWood: ['wood', '#40301f'], wetWood: ['wood', '#5a4430'],
  // Iron. The map carries the rust and the mill scale; the vertex colour sets how dark.
  wrought: ['iron', '#77736e'], varnishedIron: ['iron', '#4a3428'], cast: ['iron', '#55534f'], ironDark: ['iron', '#3a3836'], steel: ['iron', '#8a8c8e'],
  // Copper alloys and the soft metals.
  bronze: ['cuprous', '#b08048'], brass: ['cuprous', '#c9a058'], copper: ['cuprous', '#be7a4e'], lead: ['soft', '#8e9094'],
  tin: ['soft', '#c6c8c4'], silver: ['cuprous', '#dcdcda'], zinc: ['soft', '#a4adb2'], zincPlate: ['cuprous', '#a8b0b4'], pewter: ['soft', '#9a9a94'],
  bronzeCast: ['cuprous', '#a07a48'], copperOld: ['cuprous', '#8a5a3c'], tinfoil: ['soft', '#d4d6d4'], platinum: ['cuprous', '#c8c8c6'],
  // Leather.
  goat: ['leather', '#8e6e4c'], hide: ['leather', '#86684a'], tan: ['leather', '#7a5232'], leatherDark: ['leather', '#4a3020'],
  bladder: ['leather', '#d6bf98'], wetLeather: ['leather', '#5a3e28'], silkCord: ['leather', '#ddd4bc'], rubber: ['leather', '#6a4a30'],
  // Fibre.
  hemp: ['fibre', '#a48c62'], palm: ['fibre', '#8c6e48'], cord: ['fibre', '#8e7650'], canvas: ['fibre', '#cfc3a4'],
  flax: ['fibre', '#b8a88a'], silk: ['fibre', '#d8d0b8'],
  // Stone.
  sandstone: ['stone', '#bba27a'], granite: ['stone', '#8d827c'], soapstone: ['stone', '#7e8274'], basalt: ['stone', '#47443f'],
  limestone: ['stone', '#d0c4a6'], pebble: ['stone', '#6e6a62'], flagstone: ['stone', '#7a7266'], charcoal: ['stone', '#1d1b1a'],
  whetstone: ['stone', '#a68e6c'], marble: ['stone', '#dcd8cc'],
  // Earth.
  clay: ['earth', '#a06a4a'], clayBuff: ['earth', '#a88666'], claySooty: ['earth', '#5a4232'], clayRaw: ['earth', '#7a6450'],
  mud: ['earth', '#8c6e4e'], mudbrick: ['earth', '#9c7c56'], brick: ['earth', '#8e4c34'], mortar: ['earth', '#c4baa4'],
  sand: ['earth', '#c8aa7a'], earthTrack: ['earth', '#8a7254'], wetClay: ['earth', '#6c5846'], soot: ['earth', '#2a221c'],
  // Brickwork (courses of 75 mm, bricks 225 mm, lime mortar): red stock brick, sooted, and fire brick.
  brickwork: ['brick', '#a0604a'], brickSooty: ['brick', '#4a3a32'], fireBrick: ['brick', '#c09870'],
  // Glowing charcoal and the inside of a fire.
  ember: ['ember', '#2a2422'],
};

const FAMILY_LOOK = {
  wood: { roughness: 1, metalness: 0, normalScale: 0.8 },
  iron: { roughness: 1, metalness: 1, normalScale: 0.9 },
  cuprous: { roughness: 1, metalness: 1, normalScale: 0.5 },
  leather: { roughness: 1, metalness: 0, normalScale: 0.9, sheen: 0.3, sheenColor: 0x6a5038, sheenRoughness: 0.6, clearcoat: 0.08, clearcoatRoughness: 0.6 },
  fibre: { roughness: 1, metalness: 0, normalScale: 1.3, sheen: 0.5, sheenColor: 0x8a7a60, sheenRoughness: 0.8 },
  stone: { roughness: 1, metalness: 0, normalScale: 1.0 },
  earth: { roughness: 1, metalness: 0, normalScale: 1.0 },
  ember: { roughness: 1, metalness: 0, normalScale: 1.2 },
  brick: { roughness: 1, metalness: 0, normalScale: 1.2 },
  // Lead, tin and pewter: the cuprous maps, but dull and soft-looking.
  soft: { roughness: 2.1, metalness: 0.85, normalScale: 0.7, maps: 'cuprous' },
};
// Roughness and metalness used in node (no maps): the families' typical values.
const PLAIN = { wood: [0.68, 0], iron: [0.55, 0.85], cuprous: [0.38, 1], leather: [0.62, 0], fibre: [0.9, 0], stone: [0.88, 0], earth: [0.9, 0], ember: [0.95, 0], brick: [0.9, 0], soft: [0.62, 0.85] };

export const FAMILIES = Object.freeze(Object.keys(FAMILY_LOOK));

// ── A tiny seeded painter. Four layers (colour, height, roughness, metalness) drawn in step.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const PI = Math.PI;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, u) => a + (b - a) * u;

export function canvasOf(n) {
  if (typeof document !== 'undefined' && document.createElement) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(n, n);
  return null;
}
export const canPaint = () => !!canvasOf(2);

// Tileable value noise on a period-P lattice.
function noise2(P, s) {
  const h = (i, j) => { i = ((i % P) + P) % P; j = ((j % P) + P) % P; const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
}
// Fractal noise over the unit tile (x, y in 0..1), tileable.
function fbm(s, base = 4, oct = 4) {
  const ns = [];
  for (let o = 0; o < oct; o++) ns.push(noise2(base << o, s + o * 13));
  return (x, y) => { let a = 0, w = 0.5, t = 0; for (let o = 0; o < oct; o++) { a += w * ns[o](x * (base << o), y * (base << o)); t += w; w *= 0.5; } return a / t; };
}

/** A per-pixel painter: f(x, y) -> {c: [r,g,b] 0..1, h, r, m} for every pixel of an n x n tile. */
function paintPixels(n, f) {
  const out = { c: new Float32Array(n * n * 3), h: new Float32Array(n * n), r: new Float32Array(n * n), m: new Float32Array(n * n), n };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = f(x / n, y / n, x, y), i = y * n + x;
    out.c[i * 3] = p.c[0]; out.c[i * 3 + 1] = p.c[1]; out.c[i * 3 + 2] = p.c[2];
    out.h[i] = p.h; out.r[i] = p.r; out.m[i] = p.m ?? 0;
  }
  return out;
}

// Stamps drawn into the pixel layers, wrapped round the tile so it repeats seamlessly.
function stamp(L, cx, cy, rx, ry, rot, fn) {
  const n = L.n, R = Math.max(rx, ry) * n + 2;
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let py = Math.floor(cy * n - R); py <= cy * n + R; py++) for (let px = Math.floor(cx * n - R); px <= cx * n + R; px++) {
    const dx = (px / n - cx), dy = (py / n - cy);
    const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, d = u * u + v * v;
    if (d > 1) continue;
    const i = (((py % n) + n) % n) * n + (((px % n) + n) % n);
    fn(i, 1 - Math.sqrt(d), u, v);
  }
}
function rect(L, cx, cy, hw, hh, fn) {
  const n = L.n;
  for (let py = Math.floor((cy - hh) * n); py <= (cy + hh) * n; py++) for (let px = Math.floor((cx - hw) * n); px <= (cx + hw) * n; px++) {
    const u = Math.abs(px / n - cx) / hw, v = Math.abs(py / n - cy) / hh;
    if (u > 1 || v > 1) continue;
    fn((((py % n) + n) % n) * n + (((px % n) + n) % n), Math.min(1 - u, 1 - v));
  }
}
const lerpPx = (L, i, k, { c, h, r, m }) => {
  if (c) for (let j = 0; j < 3; j++) L.c[i * 3 + j] = mix(L.c[i * 3 + j], c[j], k);
  if (h !== undefined) L.h[i] = mix(L.h[i], h, k);
  if (r !== undefined) L.r[i] = mix(L.r[i], r, k);
  if (m !== undefined) L.m[i] = mix(L.m[i], m, k);
};
function blot(L, x, y, rad, props, squash = 1, rot = 0, hard = 1) {
  stamp(L, x, y, rad, rad * squash, rot, (i, t) => lerpPx(L, i, clamp01(t * hard) * (props.a ?? 1), props));
}
function streak(L, x0, y0, x1, y1, w, props) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  stamp(L, (x0 + x1) / 2, (y0 + y1) / 2, len / 2 + w, w, Math.atan2(y1 - y0, x1 - x0), (i, t, u, v) => lerpPx(L, i, clamp01((1 - Math.abs(v)) * 1.5) * (props.a ?? 1), props));
}

// ── The families' detail maps. All are drawn with the grain (or lay) running along x (u).
const PAINT = {
  wood() {
    const ring = fbm(11, 3, 4), fine = fbm(12, 16, 3), warp = fbm(13, 2, 3);
    const L = paintPixels(256 * 2, (x, y) => {
      // Growth rings seen on a flat-sawn face: wavy bands across y, stretched along x.
      const w = warp(x, y) * 0.9 + fine(x * 0.25, y) * 0.08;
      const t = y * 16 + w * 3.2;
      const late = Math.pow(Math.abs(Math.sin(t * Math.PI)), 9);
      const streaks = fine(x * 0.12, y * 6) * 0.5 + fine(x * 0.05, y * 14) * 0.5;
      const k = 0.88 + 0.12 * ring(x, y) - late * 0.13 - (streaks - 0.5) * 0.12;
      return { c: [k, k * 0.985, k * 0.965], h: 0.5 + late * 0.12 + (fine(x * 0.3, y * 2) - 0.5) * 0.08, r: 0.66 + (streaks - 0.5) * 0.12 - late * 0.05, m: 0 };
    });
    // Medullary rays: small pale lenses across the grain (oak's silver figure, faint).
    for (let i = 0; i < 160; i++) blot(L, rnd(), rnd(), 0.004 + rnd() * 0.01, { c: [1, 0.98, 0.94], a: 0.35, h: 0.56, r: 0.5 }, 0.25, Math.PI / 2 + (rnd() - 0.5) * 0.3);
    // A knot or two, and checks: thin dark cracks along the grain.
    for (let i = 0; i < 2; i++) {
      const x = rnd(), y = rnd();
      for (let k = 6; k >= 1; k--) blot(L, x, y, 0.006 * k + 0.004, { c: k % 2 ? [0.55, 0.48, 0.4] : [0.72, 0.64, 0.55], a: 0.7, h: 0.48 + k * 0.01, r: 0.7 }, 0.6);
    }
    for (let i = 0; i < 10; i++) { const x = rnd(), y = rnd(), l = 0.05 + rnd() * 0.2; streak(L, x, y, x + l, y + (rnd() - 0.5) * 0.01, 0.0015 + rnd() * 0.002, { c: [0.2, 0.16, 0.12], a: 0.9, h: 0.25, r: 0.95 }); }
    // Grime and handling: darker, rougher blotches; worn, waxier ones.
    for (let i = 0; i < 20; i++) blot(L, rnd(), rnd(), 0.05 + rnd() * 0.12, { c: [0.62, 0.56, 0.5], a: 0.25, r: 0.85 });
    for (let i = 0; i < 10; i++) blot(L, rnd(), rnd(), 0.05 + rnd() * 0.1, { c: [1, 0.98, 0.95], a: 0.2, r: 0.45 });
    return { L, strength: 2.2 };
  },
  iron() {
    const big = fbm(21, 4, 4), fine = fbm(22, 32, 2);
    const L = paintPixels(512, (x, y) => {
      const b = big(x, y), f = fine(x, y);
      const k = 0.78 + 0.22 * b + (f - 0.5) * 0.12;
      return { c: [k, k * 0.99, k * 0.98], h: 0.5 + (f - 0.5) * 0.12 + (b - 0.5) * 0.1, r: 0.5 + (0.5 - b) * 0.2 + (f - 0.5) * 0.1, m: 0.9 };
    });
    // Hammer marks: shallow facets; pits; mill-scale blue-black blotches.
    for (let i = 0; i < 90; i++) blot(L, rnd(), rnd(), 0.02 + rnd() * 0.04, { h: rnd() < 0.5 ? 0.44 : 0.56, a: 0.5, r: 0.42 }, 0.7, rnd() * 3);
    for (let i = 0; i < 700; i++) blot(L, rnd(), rnd(), 0.002 + rnd() * 0.004, { c: [0.35, 0.33, 0.32], a: 0.8, h: 0.3, r: 0.9 });
    for (let i = 0; i < 26; i++) blot(L, rnd(), rnd(), 0.03 + rnd() * 0.08, { c: [0.55, 0.57, 0.62], a: 0.4, r: 0.35, m: 0.95 }, 0.6, rnd() * 3);
    // Rust: orange-brown, rough, not metal, raised a touch; it gathers in streaks and patches.
    for (let i = 0; i < 46; i++) {
      const x = rnd(), y = rnd(), r = 0.01 + rnd() ** 2 * 0.07;
      blot(L, x, y, r, { c: [1.25 * 0.62, 0.62 * 0.62, 0.36 * 0.62], a: 0.75, h: 0.58, r: 0.92, m: 0.1 }, 0.5 + rnd(), rnd() * 3, 2);
    }
    for (let i = 0; i < 200; i++) blot(L, rnd(), rnd(), 0.003 + rnd() * 0.006, { c: [0.62, 0.36, 0.2], a: 0.7, h: 0.55, r: 0.95, m: 0.05 });
    // Bright scratches where it is handled or rubs.
    for (let i = 0; i < 60; i++) { const x = rnd(), y = rnd(), a = rnd() * 6, l = 0.01 + rnd() * 0.06; streak(L, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.0012, { c: [1.08, 1.08, 1.08], a: 0.5, r: 0.25, m: 1 }); }
    return { L, strength: 2.6 };
  },
  cuprous() {
    const big = fbm(31, 3, 4), fine = fbm(32, 24, 2);
    const L = paintPixels(512, (x, y) => {
      const b = big(x, y), f = fine(x, y);
      const k = 0.86 + 0.14 * b;
      return { c: [k, k, k], h: 0.5 + (f - 0.5) * 0.05, r: 0.3 + (0.5 - b) * 0.18 + (f - 0.5) * 0.06, m: 1 };
    });
    // Tarnish: duller, browner, in broad soft patches; polish where hands rub.
    for (let i = 0; i < 40; i++) blot(L, rnd(), rnd(), 0.06 + rnd() * 0.14, { c: [0.72, 0.66, 0.58], a: 0.28, r: 0.5 });
    for (let i = 0; i < 14; i++) blot(L, rnd(), rnd(), 0.05 + rnd() * 0.1, { c: [1.08, 1.06, 1.0], a: 0.35, r: 0.18 });
    // Verdigris in a few hollows: green-blue, rough, not metal.
    for (let i = 0; i < 18; i++) blot(L, rnd(), rnd(), 0.006 + rnd() * 0.02, { c: [0.42, 0.72, 0.6], a: 0.55, h: 0.54, r: 0.9, m: 0.1 }, 0.7, rnd() * 3, 1.5);
    // Casting pits and file strokes.
    for (let i = 0; i < 300; i++) blot(L, rnd(), rnd(), 0.002 + rnd() * 0.003, { c: [0.5, 0.45, 0.4], a: 0.6, h: 0.35, r: 0.7 });
    for (let i = 0; i < 140; i++) { const x = rnd(), y = rnd(), l = 0.02 + rnd() * 0.08, a = (rnd() - 0.5) * 0.4; streak(L, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.001, { c: [1.05, 1.03, 1.0], a: 0.4, h: 0.47, r: 0.22 }); }
    return { L, strength: 1.6 };
  },
  leather() {
    const big = fbm(41, 3, 3), pores = noise2(128, 42), mid = fbm(43, 12, 3);
    const L = paintPixels(512, (x, y) => {
      const b = big(x, y), p = pores(x * 128, y * 128), m = mid(x, y);
      const pebble = Math.pow(p, 3);
      const k = 0.8 + 0.2 * b - pebble * 0.1;
      return { c: [k, k * 0.97, k * 0.94], h: 0.5 + pebble * 0.18 + (m - 0.5) * 0.1, r: 0.6 + (m - 0.5) * 0.2, m: 0 };
    });
    // Creases and wrinkles: soft dark folds; scuffs worn pale and smooth.
    for (let i = 0; i < 120; i++) { const x = rnd(), y = rnd(), a = rnd() * 6, l = 0.02 + rnd() * 0.12; streak(L, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.003 + rnd() * 0.006, { c: [0.6, 0.55, 0.5], a: 0.4, h: 0.38, r: 0.8 }); }
    for (let i = 0; i < 24; i++) blot(L, rnd(), rnd(), 0.03 + rnd() * 0.08, { c: [1.08, 1.05, 1.0], a: 0.3, r: 0.4 });
    for (let i = 0; i < 16; i++) blot(L, rnd(), rnd(), 0.04 + rnd() * 0.1, { c: [0.55, 0.5, 0.45], a: 0.3, r: 0.85 });
    return { L, strength: 2.0 };
  },
  fibre() {
    // Three strands laid round the rope (v across the tile is once round), each of fine yarns.
    const fine = fbm(51, 32, 2), big = fbm(52, 2, 3);
    const L = paintPixels(256, (x, y) => {
      const t = (y * 3 + x * 3) % 1;               // which strand, along the lay
      const crown = Math.sin(t * Math.PI);          // 0 in the grooves, 1 on the crown
      const yarn = Math.abs(Math.sin((y * 3 - x * 9) * Math.PI * 6));
      const f = fine(x, y);
      const k = 0.62 + 0.36 * crown + (f - 0.5) * 0.2 - (1 - yarn) * 0.08 + (big(x, y) - 0.5) * 0.12;
      return { c: [k, k * 0.98, k * 0.94], h: 0.2 + 0.7 * Math.pow(crown, 0.6) + yarn * 0.06, r: 0.9 - crown * 0.08, m: 0 };
    });
    // Loose fibres catching the light.
    for (let i = 0; i < 90; i++) { const x = rnd(), y = rnd(), l = 0.03 + rnd() * 0.08; streak(L, x, y, x + l, y + l * (rnd() - 0.3), 0.002, { c: [1.12, 1.08, 1.0], a: 0.4, h: 0.85 }); }
    return { L, strength: 3.0 };
  },
  stone() {
    const big = fbm(61, 3, 4), mid = fbm(62, 12, 3), grain = noise2(256, 63);
    const L = paintPixels(512, (x, y) => {
      const b = big(x, y), m = mid(x, y), g = grain(x * 256, y * 256);
      const k = 0.78 + 0.2 * b + (m - 0.5) * 0.14 + (g - 0.5) * 0.18;
      return { c: [k, k * 0.99, k * 0.97], h: 0.5 + (m - 0.5) * 0.2 + (g - 0.5) * 0.08, r: 0.86 + (g - 0.5) * 0.1, m: 0 };
    });
    // Pits, chips, and the faint parallel strokes of a chisel or a rubbing stone.
    for (let i = 0; i < 500; i++) blot(L, rnd(), rnd(), 0.002 + rnd() * 0.006, { c: [0.5, 0.48, 0.45], a: 0.7, h: 0.3, r: 0.95 });
    for (let i = 0; i < 30; i++) blot(L, rnd(), rnd(), 0.01 + rnd() * 0.03, { c: [0.7, 0.68, 0.64], a: 0.5, h: 0.38 }, 0.6, rnd() * 3);
    for (let i = 0; i < 260; i++) { const x = rnd(), y = rnd(), l = 0.015 + rnd() * 0.03, a = 0.9 + (rnd() - 0.5) * 0.3; streak(L, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.0016, { a: 0.35, h: 0.44 }); }
    for (let i = 0; i < 16; i++) blot(L, rnd(), rnd(), 0.05 + rnd() * 0.12, { c: [0.62, 0.58, 0.54], a: 0.25, r: 0.95 });
    return { L, strength: 2.4 };
  },
  earth() {
    const big = fbm(71, 3, 4), mid = fbm(72, 10, 3), fine = fbm(73, 48, 2);
    const L = paintPixels(512, (x, y) => {
      const b = big(x, y), m = mid(x, y), f = fine(x, y);
      // Fire clouds: broad darker blotches where the firing was reducing; finger-smoothed bands.
      const cloud = Math.max(0, b - 0.55) * 1.6;
      const k = 0.88 + (m - 0.5) * 0.16 - cloud * 0.35 + (f - 0.5) * 0.1;
      return { c: [k, k * 0.97, k * 0.95], h: 0.5 + (m - 0.5) * 0.24 + (f - 0.5) * 0.1, r: 0.9 + (f - 0.5) * 0.08, m: 0 };
    });
    // Chaff voids (burnt-out straw), grit, and hairline cracks.
    for (let i = 0; i < 220; i++) { const x = rnd(), y = rnd(), a = rnd() * 6, l = 0.006 + rnd() * 0.02; streak(L, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.0018, { c: [0.45, 0.4, 0.36], a: 0.8, h: 0.28, r: 0.95 }); }
    for (let i = 0; i < 400; i++) blot(L, rnd(), rnd(), 0.002 + rnd() * 0.003, { c: [1.08, 1.05, 1.0], a: 0.5, h: 0.6 });
    for (let i = 0; i < 6; i++) {
      let x = rnd(), y = rnd(), a = rnd() * 6;
      for (let s = 0; s < 10; s++) { const nx = x + Math.cos(a) * 0.02, ny = y + Math.sin(a) * 0.02; streak(L, x, y, nx, ny, 0.0012, { c: [0.35, 0.3, 0.26], a: 0.8, h: 0.3 }); x = nx; y = ny; a += (rnd() - 0.5) * 1.2; }
    }
    return { L, strength: 2.4 };
  },
  brick() {
    // Nine courses of 75 mm and three stretchers of 225 mm to the tile, in English bond rows.
    const fine = fbm(91, 32, 2), big = fbm(92, 3, 3);
    const L = paintPixels(512, (x, y) => {
      const f = fine(x, y);
      return { c: [0.78 + (f - 0.5) * 0.1, 0.76 + (f - 0.5) * 0.1, 0.72 + (f - 0.5) * 0.1], h: 0.3 + (f - 0.5) * 0.06, r: 0.95, m: 0 };
    });
    const rows = 9, rh = 1 / rows;
    for (let row = 0; row < rows; row++) {
      const header = row % 2 === 1, bw = header ? 1 / 6 : 1 / 3;
      for (let x = header ? -bw / 2 : 0; x < 1; x += bw) {
        const k = 0.82 + rnd() * 0.3, burnt = rnd() < 0.1 ? 0.6 : 1;
        const cx = x + bw / 2, cy = row * rh + rh / 2;
        rect(L, cx, cy, bw / 2 - 0.006, rh / 2 - 0.006, (i, t) => {
          const e = Math.min(1, t * 6);
          lerpPx(L, i, 1, { c: [k * burnt, k * burnt * 0.97, k * burnt * 0.95], h: 0.5 + e * 0.12, r: 0.82 });
        });
        for (let s2 = 0; s2 < 5; s2++) blot(L, cx + (rnd() - 0.5) * bw, cy + (rnd() - 0.5) * rh, 0.003 + rnd() * 0.004, { c: [0.5, 0.45, 0.42], a: 0.6, h: 0.45 });
      }
    }
    for (let i = 0; i < 14; i++) blot(L, rnd(), rnd(), 0.06 + rnd() * 0.14, { c: [big(rnd(), rnd()) * 0.5 + 0.35, 0.45, 0.42], a: 0.18, r: 0.95 });
    return { L, strength: 2.4 };
  },
  ember() {
    // Charcoal: black, silky, split into cubes along and across the grain, a little grey ash on the
    // faces. When it burns the cracks and the hottest patches glow (the glow map; dark otherwise).
    const big = fbm(81, 5, 4), fine = fbm(82, 32, 2), wob = fbm(83, 8, 3);
    const glow = new Float32Array(512 * 512);
    const L = paintPixels(512, (x, y, px, py) => {
      const b = big(x, y), f = fine(x, y), w = wob(x, y);
      const crackA = Math.abs(Math.sin(x * PI * 7 + w * 5)), crackB = Math.abs(Math.sin(y * PI * 4 + w * 4 + b * 2));
      const crack = Math.max(Math.pow(1 - crackA, 26), Math.pow(1 - crackB, 22) * (0.4 + 0.6 * f));
      const ash = Math.max(0, f - 0.62) * 2.2;
      glow[py * 512 + px] = clamp01(crack * (0.5 + b) * 1.3 + Math.max(0, b - 0.58) * 1.6 * (1 - ash));
      const k = 0.36 + 0.14 * f + ash * 0.9;
      return { c: [k, k * 0.98, k * 0.96], h: 0.56 - crack * 0.32 + (f - 0.5) * 0.14, r: 0.55 + ash * 0.4 - (f - 0.5) * 0.2, m: 0 };
    });
    L.glow = glow;
    return { L, strength: 2.4 };
  },
};

// Height → tangent-space normal; height hollows → occlusion; packed with roughness and metalness.
function finish(L, strength) {
  const n = L.n, cc = canvasOf(n), nc = canvasOf(n), oc = canvasOf(n);
  const ci = cc.getContext('2d').createImageData(n, n), ni = nc.getContext('2d').createImageData(n, n), oi = oc.getContext('2d').createImageData(n, n);
  const H = (x, y) => L.h[(((y + n) % n) * n) + (((x + n) % n))];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, j = i * 4;
    const dx = (H(x - 1, y) - H(x + 1, y)) * strength * (n / 256), dy = (H(x, y + 1) - H(x, y - 1)) * strength * (n / 256);
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    ni.data[j] = (dx * l * 0.5 + 0.5) * 255; ni.data[j + 1] = (dy * l * 0.5 + 0.5) * 255; ni.data[j + 2] = (l * 0.5 + 0.5) * 255; ni.data[j + 3] = 255;
    let avg = 0;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) avg += H(x + ox, y + oy);
    const ao = clamp01(1 - Math.max(0, avg / 8 - L.h[i]) * 3.2);
    oi.data[j] = ao * 255; oi.data[j + 1] = clamp01(L.r[i]) * 255; oi.data[j + 2] = clamp01(L.m[i]) * 255; oi.data[j + 3] = 255;
    for (let k = 0; k < 3; k++) ci.data[j + k] = clamp01(L.c[i * 3 + k]) * 255;
    ci.data[j + 3] = 255;
  }
  cc.getContext('2d').putImageData(ci, 0, 0); nc.getContext('2d').putImageData(ni, 0, 0); oc.getContext('2d').putImageData(oi, 0, 0);
  let gc = null;
  if (L.glow) {
    gc = canvasOf(n);
    const gi = gc.getContext('2d').createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const g = L.glow[i]; gi.data[i * 4] = 255 * g; gi.data[i * 4 + 1] = 120 * g * g; gi.data[i * 4 + 2] = 30 * g * g * g; gi.data[i * 4 + 3] = 255; }
    gc.getContext('2d').putImageData(gi, 0, 0);
  }
  return { colour: cc, normal: nc, orm: oc, glow: gc };
}

export function textureOf(c, srgb = false) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const mats = new Map();
const maps = new Map();
/** The detail textures of a family ({map, normalMap, ormMap, glowMap?}), or null in node. */
export function familyMaps(family) {
  if (maps.has(family)) return maps.get(family);
  let set = null;
  if (canPaint()) {
    seed = 1000 + FAMILIES.indexOf(family) * 7919;
    const { L, strength } = PAINT[family]();
    const c = finish(L, strength);
    set = { map: textureOf(c.colour, true), normalMap: textureOf(c.normal), ormMap: textureOf(c.orm), glowMap: c.glow ? textureOf(c.glow, true) : null };
  }
  maps.set(family, set);
  return set;
}

/** The one shared material of a family. */
export function familyMaterial(family) {
  if (mats.has(family)) return mats.get(family);
  const look = FAMILY_LOOK[family];
  if (!look) throw new Error(`no material family ${family}`);
  const set = familyMaps(look.maps ?? family);
  const [rough, metal] = PLAIN[family];
  const o = {
    color: 0xffffff, vertexColors: true, roughness: set ? look.roughness : rough, metalness: set ? look.metalness : metal,
  };
  if (look.sheen) Object.assign(o, { sheen: look.sheen, sheenColor: new THREE.Color(look.sheenColor), sheenRoughness: look.sheenRoughness });
  if (look.clearcoat) Object.assign(o, { clearcoat: look.clearcoat, clearcoatRoughness: look.clearcoatRoughness });
  if (set) Object.assign(o, { map: set.map, normalMap: set.normalMap, normalScale: new THREE.Vector2(look.normalScale, look.normalScale), roughnessMap: set.ormMap, metalnessMap: set.ormMap, aoMap: set.ormMap, aoMapIntensity: 0.9 });
  if (family === 'ember') Object.assign(o, { emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, ...(set ? { emissiveMap: set.glowMap } : {}) });
  const m = new THREE.MeshPhysicalMaterial(o);
  m.name = `part-${family}`;
  m.userData.family = family;
  mats.set(family, m);
  return m;
}

/**
 * A glowing copy of the ember material, for one fire whose heat changes (the shared one never
 * glows). glow 0..1 sets the emissive intensity. Made on first use per key and kept.
 */
const glowMats = new Map();
export function emberMaterial(key = 'default') {
  if (!glowMats.has(key)) { const m = familyMaterial('ember').clone(); m.name = `part-ember-${key}`; glowMats.set(key, m); }
  return glowMats.get(key);
}

/** Free every shared material and texture (the game never needs to; the viewer may). */
export function disposeSharedMaterials() {
  for (const m of mats.values()) m.dispose();
  for (const m of glowMats.values()) m.dispose();
  for (const s of maps.values()) if (s) for (const t of Object.values(s)) t?.dispose?.();
  mats.clear(); maps.clear(); glowMats.clear();
}

// ── Glass: hand-blown, slightly green, thin. Physically based transmission with a faint waviness
// in the normal map and a few seeds (small bubbles), as period glass has.
let glassSet;
function glassMaps() {
  if (glassSet !== undefined) return glassSet;
  glassSet = null;
  if (!canPaint()) return null;
  seed = 4242;
  const wave = fbm(101, 3, 3), fine = fbm(102, 12, 2);
  const L = paintPixels(256, (x, y) => ({ c: [1, 1, 1], h: 0.5 + (wave(x, y) - 0.5) * 0.5 + (fine(x, y) - 0.5) * 0.08, r: 0.04 + (fine(x, y) - 0.5) * 0.03, m: 0 }));
  for (let i = 0; i < 40; i++) blot(L, rnd(), rnd(), 0.004 + rnd() * 0.006, { h: 0.8, r: 0.02 }, 1, 0, 3);
  const c = finish(L, 0.6);
  glassSet = { normalMap: textureOf(c.normal), ormMap: textureOf(c.orm) };
  return glassSet;
}
const glassMats = new Map();
/**
 * Shared glass. kind: 'clear' (thin flasks, jars, tubes), 'green' (thicker bottle glass), 'crown'
 * (a lens: clearer and smoother), 'prism' (solid optical glass), 'thick' (a heavy receiver or globe).
 */
export function glassMaterial(kind = 'clear') {
  if (glassMats.has(kind)) return glassMats.get(kind);
  if (isPi() && pi().blend) {
    // Pi mode: no transmission. Three.js draws every opaque thing in the scene a second time to see
    // through transmissive glass; this is the bench's own blended glass (render/lab/glass.js) instead.
    const tint = { clear: 0xdcebe0, green: 0xb4d4ba, crown: 0xeef4ee, prism: 0xe6f0e8, thick: 0xcfe4d3 }[kind] ?? 0xdcebe0;
    const b = blendedGlassMaterial({ side: THREE.FrontSide, tint, edge: kind === 'crown' || kind === 'prism' ? 0.5 : 0.62, base: kind === 'thick' || kind === 'green' ? 0.08 : 0.05 });
    b.name = `glass-${kind}`; b.userData.glass = true;
    glassMats.set(kind, b);
    return b;
  }
  const set = glassMaps();
  const spec = {
    clear: { attenuationColor: 0xc4dcc6, attenuationDistance: 0.12, thickness: 0.006, roughness: 0.04 },
    green: { attenuationColor: 0x8ab896, attenuationDistance: 0.05, thickness: 0.008, roughness: 0.06 },
    crown: { attenuationColor: 0xe4eee4, attenuationDistance: 0.5, thickness: 0.02, roughness: 0.015 },
    prism: { attenuationColor: 0xd8e8dc, attenuationDistance: 0.3, thickness: 0.045, roughness: 0.01 },
    thick: { attenuationColor: 0xb4d4ba, attenuationDistance: 0.08, thickness: 0.008, roughness: 0.05 },
  }[kind];
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, transmission: 1, ior: 1.52, specularIntensity: 1, envMapIntensity: 1.8,
    transparent: false, depthWrite: false, side: THREE.FrontSide, ...spec,
    ...(set && kind !== 'crown' && kind !== 'prism' ? { normalMap: set.normalMap, normalScale: new THREE.Vector2(0.12, 0.12) } : {}),
  });
  // At grazing angles light crosses far more glass than the wall's thickness, so real glass shows
  // its outline darker and greener. Transmission here uses a fixed thickness, so add that by angle.
  const edge = { clear: [0.62, 0.74, 0.66, 0.8, 2.5], green: [0.42, 0.6, 0.46, 0.9, 2.5], crown: [0.7, 0.8, 0.74, 0.7, 2.0], prism: [0.5, 0.62, 0.56, 0.9, 1.4], thick: [0.5, 0.66, 0.54, 0.9, 2.5] }[kind];
  // Optical glass splits white light: dispersion gives a prism and a lens their coloured fringes.
  if (kind === 'prism' || kind === 'crown') { m.dispersion = kind === 'prism' ? 6 : 2; m.envMapIntensity = 2.6; }
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <transmission_fragment>', `#include <transmission_fragment>
      float glassEdge = pow(1.0 - abs(dot(geometryNormal, geometryViewDir)), ${edge[4].toFixed(2)});
      totalDiffuse *= mix(vec3(1.0), vec3(${edge[0]}, ${edge[1]}, ${edge[2]}), clamp(glassEdge * ${edge[3]}, 0.0, 1.0));`);
  };
  m.customProgramCacheKey = () => `glass-edge-${kind}`;
  m.name = `glass-${kind}`;
  m.userData.glass = true;
  glassMats.set(kind, m);
  return m;
}

// ── Liquids and loose contents, cached by kind and colour so vessels share them.
const liquidMats = new Map();
/**
 * kind: 'water' (clear, transparent; colour tints it), 'mercury' (a liquid mirror), 'melt' (molten
 * metal, glowing), 'spirit' (spirit of wine, tinted), 'powder' (a heap of a solid: matte), 'lumps'.
 */
export function liquidMaterial(kind = 'water', colour = null) {
  const key = `${kind}:${colour ?? ''}`;
  if (liquidMats.has(key)) return liquidMats.get(key);
  let m;
  const c = new THREE.Color(colour ?? (kind === 'mercury' ? '#c5ccd6' : kind === 'melt' ? '#ff8a30' : kind === 'spirit' ? '#c8483a' : '#cfe4e8'));
  if (kind === 'mercury') m = new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.08, envMapIntensity: 2.2 });
  else if (kind === 'melt') m = new THREE.MeshPhysicalMaterial({ color: 0x3a2010, metalness: 0.6, roughness: 0.35, emissive: c, emissiveIntensity: 1.15 });
  else if (kind === 'powder' || kind === 'lumps') m = new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: 0.92, sheen: 0.2, sheenRoughness: 0.9, sheenColor: c });
  else {
    // Water and clear liquids: transparent with a bright surface. The colour tints it only slightly
    // unless the substance itself is coloured (the lab renderer passes the colour).
    // Clear water adds little colour of its own: a dark, faintly green-blue body and a bright surface.
    if (!colour && kind === 'water') c.set('#3e5a5c');
    m = new THREE.MeshPhysicalMaterial({
      color: c, metalness: 0, roughness: 0.02, transparent: true, opacity: kind === 'spirit' ? 0.6 : colour ? 0.55 : 0.4, ior: 1.33,
      specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide,
    });
  }
  m.name = `liquid-${key}`;
  m.userData.liquid = kind;
  liquidMats.set(key, m);
  return m;
}

// ── Small shared materials for the lab: paper, wax, ivory-white enamel and flames.
const misc = new Map();
function once(key, make) { if (!misc.has(key)) { const m = make(); m.name = key; misc.set(key, m); } return misc.get(key); }
/** Aged laid paper (labels and the J-tube's scales); `canvas` gives it its own printed face. */
export function paperMaterial(canvas = null, key = 'paper') {
  return once(`paper-${key}`, () => new THREE.MeshPhysicalMaterial({ color: canvas ? 0xffffff : 0xe8dcc0, roughness: 0.85, metalness: 0, sheen: 0.3, sheenColor: new THREE.Color(0xfff4dc), sheenRoughness: 0.8, ...(canvas ? { map: textureOf(canvas, true) } : {}) }));
}
/** Candle wax and tallow: warm, a little translucent. */
export const waxMaterial = () => once('wax', () => new THREE.MeshPhysicalMaterial({ color: 0xf0e2c0, roughness: 0.42, metalness: 0, transmission: isPi() && pi().blend ? 0 : 0.25, thickness: 0.02, attenuationColor: new THREE.Color(0xe8c890), attenuationDistance: 0.05, sheen: 0.4, sheenColor: new THREE.Color(0xfff0d0) }));
/** Flames: additive, untouched by tone mapping. kind 'candle' (yellow), 'spirit' (pale blue), 'spark'. */
export function flameMaterial(kind = 'candle') {
  const c = { candle: 0xffb24a, spirit: 0x7ab0ff, spark: 0xd8e8ff, core: 0x4a70ff }[kind] ?? 0xffb24a;
  return once(`flame-${kind}`, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: kind === 'spirit' ? 0.55 : 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
}
