// The smithy world's art, about 1500 BC: everything round the smithy, laid out by the world's data
// (docs/js/worlds/smithy.js). A hillside village of the Atlantic Bronze Age in a late-summer evening:
// roundhouses of wattle and daub under deep conical thatch on platforms cut into the slope, their
// porches to the south-east; the smithy under its great hipped thatch with the smoke seeping out
// through it; the yard with the clay smelting furnace and its bellows, the slag, the ore, the charcoal
// and the woodpile; the crag above with its open cut, fire-setting smoke and spoil; the charcoal
// clamp smoking in the wood; the stream with its stepping stones, log bridge and burnt mound; small
// fields being reaped, hurdle pens of cattle and pigs, sheep with their herdsman on the knoll; oak,
// ash, alder, birch and pollard willow, hazel and bracken, heather on the hill; the hills beyond.
// No iron, no wheels, no glass, no rotary querns (saddle querns only), no wheeled carts.
import * as THREE from 'three';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, fxBy, atlasUV,
  farPaint, ridgeGeo, SURFACE_BASE,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople } from '../world-kit/people.js';
import { PALETTES } from '../world-kit/costumes.js';
import { strip, localFrame, tintFor } from '../world-kit/props.js';
import { indoorLight, roomInside } from '../world-kit/indoor.js';
import { cropMaterial, CROP } from '../world-kit/crops.js';
import { rng } from '../paint.js';
import { DAUB, DAUB_BASE } from '../rooms/smithy.js';
import {
  DOOR, YARD, BED_WATER, streamZ, streamBed, STONES_X, BRIDGE_X, HOUSES, GRANARY, FURNACE, SLAG, ORE, WOODPILE, TROUGH,
  CHARCOAL, LEANTO, CRAG, CRAG_FLOOR, SPOIL, CLAMP, BURNT, PENS, FIELDS, FIELD_BANKS, GARDENS, TRACKS, HERD, STEPS, BRIDGE, TREES, woodsEdge,
  ORE_CRUSHERS, anvilOf,
} from '../../worlds/smithy.js';
import { thinned } from '../pi.js';

const SUN = [0.66, -0.46, -0.6];
const { texture, cracks, mixc } = PAINT;

// ── The surfaces painted for this world (baked like the room surfaces).
// Thatch: long straws laid in courses running down the roof, the butts of each course a darker
// band, weathered grey toward the eaves, a little moss.
registerSurface('smithy-thatch', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#8e7a52', h: 0.45, r: 0.95, m: 0 });
  for (let c = 0; c < 5; c++) {
    const y0 = c * 102.4;
    for (let i = 0; i < 520; i++) {
      const x = r() * 512, y = y0 + r() * 102, len = 30 + r() * 70, a = (r() - 0.5) * 0.12;
      const col = mixc(r() < 0.5 ? '#a68e5e' : '#7a6844', r() < 0.2 ? '#c4aa72' : '#8a7a58', r());
      P.line(x, y, x + Math.sin(a) * len, y + len, 1.2 + r() * 1.6, { c: col, ca: 0.85, h: 0.5 + r() * 0.2, ha: 0.7, r: 0.9 });
    }
    P.rect(0, y0 + 96, 512, 7, { c: '#4e4230', ca: 0.45, h: 0.3, ha: 0.6 });
    P.fade(0, y0 + 70, 512, 30, { c: '#3e3424', ca: 0.18 }, 1);
  }
  for (let i = 0; i < 9; i++) P.blot(r() * 512, r() * 512, 30 + r() * 60, { c: '#5a6a3a', ca: 0.25, h: 0.55, ha: 0.3 }, 0.6);
  for (let i = 0; i < 18; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: r() < 0.5 ? '#6a6254' : '#b09a6a', ca: 0.14 }, 0.6);
  texture(P, r, 0, 0, 512, 512, { specks: 1400, smudges: 14, dark: 0.12 });
}, 1.6);
// Daub: registered with the smithy room's dressing (render/rooms/smithy.js DAUB), which uses it for
// the walls inside; the same daub outside and on the village's houses.
// Bark: ridged and fissured up the trunk, grey-brown, lichen in pale patches.
registerSurface('smithy-bark', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#5e5246', h: 0.5, r: 0.95, m: 0 });
  for (let i = 0; i < 90; i++) {
    let x = r() * 512, y = 0;
    const pts = [[x, -20]];
    while (y < 540) { y += 20 + r() * 30; x += (r() - 0.5) * 16; pts.push([x, y]); }
    P.curve(pts, 2 + r() * 4, { c: '#2e2620', ca: 0.7, h: 0.25, ha: 0.8 });
  }
  for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512; P.line(x, y, x + (r() - 0.5) * 4, y + 20 + r() * 40, 3 + r() * 5, { c: mixc('#7a6c5c', '#8a7e6e', r()), ca: 0.4, h: 0.6, ha: 0.4 }); }
  for (let i = 0; i < 22; i++) P.blot(r() * 512, r() * 512, 10 + r() * 30, { c: r() < 0.5 ? '#9aa080' : '#b0ae98', ca: 0.45, h: 0.55, ha: 0.3 }, 0.5);
  texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 12, dark: 0.15 });
}, 1.2);
// Turf: short grass gone tawny in the late summer over the soil, clover and plantain, worn patches.
registerSurface('smithy-turf', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#76703e', h: 0.5, r: 0.96, m: 0 });
  for (let i = 0; i < 70; i++) P.blot(r() * 512, r() * 512, 30 + r() * 90, { c: r() < 0.5 ? '#868048' : '#5e6034', ca: 0.3, h: 0.5, ha: 0.2 }, 0.5 + r() * 0.5);
  for (let i = 0; i < 26; i++) P.blot(r() * 512, r() * 512, 10 + r() * 26, { c: '#6a5a40', ca: 0.35, h: 0.46, ha: 0.4 }, 0.5);
  for (let i = 0; i < 5200; i++) {
    const x = r() * 512, y = r() * 512, a = r() * Math.PI * 2, l = 2.5 + r() * 5;
    const col = r() < 0.45 ? mixc('#868446', '#9a9056', r()) : mixc('#5a6430', '#6e7638', r());
    P.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.8 + r() * 0.8, { c: col, ca: 0.3, h: 0.54 + r() * 0.06, ha: 0.4 });
  }
  for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 40 + r() * 90, { c: r() < 0.5 ? '#7e7a44' : '#66683a', ca: 0.2 }, 0.6);
  for (let i = 0; i < 160; i++) { const s = 2 + r() * 3; P.ellipse(r() * 512, r() * 512, s, s * 0.8, r() * 3, { c: '#5a7034', ca: 0.6, h: 0.55 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 2000, smudges: 20, dark: 0.12 });
}, 2.5);
const BASES = { 'smithy-thatch': 0x8e7a52, [DAUB]: DAUB_BASE, 'smithy-bark': 0x5e5246, 'smithy-turf': 0x76703e };

// ── The leaf atlas: the wood's trees and the hillside's plants, painted in code (4 x 4 cells).
const cell = (cx, cy, w, h, m = 0.012) => [cx / 4 + m, 1 - (cy + h) / 4 + m, w / 4 - 2 * m, h / 4 - 2 * m];
const LEAF = {
  oak: cell(0, 0, 2, 2), ash: cell(2, 0, 1, 2), birch: cell(3, 0, 1, 1), trunk: cell(3, 1, 1, 1),
  hazel: cell(0, 2, 1, 1), bracken: cell(1, 2, 1, 1), heather: cell(2, 2, 1, 1), rushes: cell(3, 2, 1, 1),
  nettle: cell(0, 3, 1, 1), meadow: cell(1, 3, 1, 1), brush: cell(2, 3, 1, 1), willow: cell(3, 3, 1, 1),
};
function paintLeaves() {
  const N = 1024, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const r = rng(1507);
  const px = (reg) => ({ x: reg[0] * N, y: (1 - reg[1] - reg[3]) * N, w: reg[2] * N, h: reg[3] * N });
  const rgb = (rr, gg, bb, a = 1) => `rgba(${rr | 0},${gg | 0},${bb | 0},${a})`;
  // a cluster of leaves: lobed (oak) or plain ovals
  const leaf = (x, y, s, a, col, lobed) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath();
    if (lobed) { for (let k = 0; k < 5; k++) { g.ellipse(0, -s * 0.15 - k * s * 0.3, s * (0.28 - k * 0.03), s * 0.2, 0, 0, 6.3); } }
    else g.ellipse(0, -s * 0.5, s * 0.3, s * 0.55, 0, 0, 6.3);
    g.fill(); g.restore();
  };
  const crown = (R, n, { lobed, base, spread, dark }) => {
    const cx = R.x + R.w / 2, cy = R.y + R.h * 0.55;
    // the twigs inside, showing through the gaps
    g.strokeStyle = 'rgba(60,46,30,0.9)';
    for (let k = 0; k < 7; k++) { g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(cx + (r() - 0.5) * 20, R.y + R.h); g.quadraticCurveTo(cx + (r() - 0.5) * R.w * 0.3, cy, cx + (r() - 0.5) * R.w * 0.8, R.y + R.h * (0.15 + r() * 0.4)); g.stroke(); }
    for (let i = 0; i < n; i++) {
      // clumps of leaves gathered in sprays, a ragged edge, darker underneath
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.6);
      const x = cx + Math.cos(a) * d * R.w * spread, y = cy + Math.sin(a) * d * R.h * 0.45;
      const v = 0.62 + (1 - (y - R.y) / R.h) * 0.5 + r() * 0.25 - (d < 0.4 ? dark : 0);
      for (let k = 0; k < 5; k++) leaf(x + (r() - 0.5) * 14, y + (r() - 0.5) * 14, 7 + r() * 7, r() * 6.3, rgb(base[0] * v, base[1] * v, base[2] * v), lobed);
    }
  };
  crown(px(LEAF.oak), 900, { lobed: true, base: [74, 94, 44], spread: 0.47, dark: 0.15 });
  crown(px(LEAF.ash), 420, { lobed: false, base: [86, 110, 52], spread: 0.45, dark: 0.1 });
  crown(px(LEAF.birch), 300, { lobed: false, base: [104, 124, 52], spread: 0.45, dark: 0.08 });
  crown(px(LEAF.hazel), 300, { lobed: false, base: [78, 102, 46], spread: 0.44, dark: 0.12 });
  // the trunk strip: grey-brown bark, opaque
  {
    const R = px(LEAF.trunk);
    g.fillStyle = '#4e4438'; g.fillRect(R.x - 6, R.y - 6, R.w + 12, R.h + 12);
    for (let i = 0; i < 60; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(30,24,18,0.7)' : 'rgba(110,100,86,0.5)'; g.lineWidth = 2 + r() * 4; const x = R.x + r() * R.w; g.beginPath(); g.moveTo(x, R.y); g.lineTo(x + (r() - 0.5) * 10, R.y + R.h); g.stroke(); }
  }
  // bracken: arching fronds, some turning bronze at the end of summer
  {
    const R = px(LEAF.bracken);
    for (let k = 0; k < 9; k++) {
      const bx = R.x + R.w * (0.2 + r() * 0.6), top = R.y + R.h * (0.15 + r() * 0.3), tx = bx + (r() - 0.5) * R.w * 0.7, gold = r() < 0.35;
      const col = gold ? rgb(150 + r() * 40, 110 + r() * 30, 50) : rgb(70 + r() * 30, 110 + r() * 30, 40 + r() * 20);
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx, top, tx, top + 20); g.stroke();
      for (let i = 0; i < 16; i++) {
        const t = i / 16, x = bx + (tx - bx) * t, y = R.y + R.h - (R.y + R.h - top) * Math.sin(t * Math.PI * 0.6) + t * 20, L = 34 * (1 - t * 0.7);
        for (const s of [-1, 1]) { g.strokeStyle = col; g.lineWidth = 4 * (1 - t * 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * L * 0.7, y + L * 0.35); g.stroke(); }
      }
    }
  }
  // heather in flower: a low dark mound, purple spikes
  {
    const R = px(LEAF.heather);
    for (let i = 0; i < 1600; i++) {
      const x = R.x + R.w * (0.06 + r() * 0.88), hgt = Math.sin(((x - R.x) / R.w) * Math.PI) * R.h * 0.55, y = R.y + R.h - r() * hgt;
      const flower = (R.y + R.h - y) > hgt * 0.45 && r() < 0.6;
      g.fillStyle = flower ? rgb(150 + r() * 50, 80 + r() * 30, 130 + r() * 40) : rgb(50 + r() * 30, 60 + r() * 30, 34);
      g.fillRect(x, y, 2.5, 4 + r() * 4);
    }
  }
  // soft rush: dark green spikes in a tuft, brown flower heads
  {
    const R = px(LEAF.rushes);
    for (let k = 0; k < 90; k++) {
      const bx = R.x + R.w * (0.35 + (r() - 0.5) * 0.35), lean = (r() - 0.5) * R.w * 0.7, top = R.y + R.h * (0.08 + r() * 0.4);
      g.strokeStyle = rgb(50 + r() * 30, 80 + r() * 30, 34, 1); g.lineWidth = 2;
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx + lean * 0.3, (top + R.y + R.h) / 2, bx + lean, top); g.stroke();
      if (r() < 0.25) { g.fillStyle = 'rgba(120,90,50,0.95)'; g.beginPath(); g.ellipse(bx + lean * 0.62, top + (R.y + R.h - top) * 0.3, 4, 7, 0, 0, 6.3); g.fill(); }
    }
  }
  // nettles and docks: tall weeds, rust-red dock spires
  {
    const R = px(LEAF.nettle);
    for (let k = 0; k < 16; k++) {
      const bx = R.x + R.w * (0.15 + r() * 0.7), top = R.y + R.h * (0.1 + r() * 0.45), dock = r() < 0.3;
      g.strokeStyle = dock ? 'rgb(120,60,36)' : 'rgb(60,84,40)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx, R.y + R.h); g.lineTo(bx + (r() - 0.5) * 16, top); g.stroke();
      for (let i = 0; i < 9; i++) { const t = i / 9, y = R.y + R.h - (R.y + R.h - top) * t; leaf(bx + (r() - 0.5) * 6, y, 14 * (1.1 - t * 0.6), (i % 2 ? 1 : -1) * (1.1 + r() * 0.4), dock && t > 0.6 ? 'rgb(140,70,40)' : rgb(54 + r() * 30, 86 + r() * 30, 40), false); }
    }
  }
  // meadow: grass heads gone to seed, knapweed, yellow hawkbit, yarrow
  {
    const R = px(LEAF.meadow);
    for (let k = 0; k < 120; k++) {
      const bx = R.x + R.w * (0.05 + r() * 0.9), top = R.y + R.h * (0.15 + r() * 0.6);
      g.strokeStyle = rgb(130 + r() * 50, 130 + r() * 30, 70 + r() * 20); g.lineWidth = 1.4; g.beginPath(); g.moveTo(bx, R.y + R.h); g.lineTo(bx + (r() - 0.5) * 20, top); g.stroke();
      const f = r();
      if (f < 0.12) { g.fillStyle = 'rgb(150,70,140)'; g.beginPath(); g.arc(bx, top, 5, 0, 6.3); g.fill(); }
      else if (f < 0.2) { g.fillStyle = 'rgb(230,196,60)'; g.beginPath(); g.arc(bx, top, 4, 0, 6.3); g.fill(); }
      else if (f < 0.27) { g.fillStyle = 'rgb(236,230,214)'; g.beginPath(); g.ellipse(bx, top, 8, 4, 0, 0, 6.3); g.fill(); }
      else { g.fillStyle = rgb(170, 150, 90); g.beginPath(); g.ellipse(bx, top + 6, 2.5, 8, 0, 0, 6.3); g.fill(); }
    }
  }
  // brushwood: a thorn hedge, dark, twiggy, red haws
  {
    const R = px(LEAF.brush);
    g.strokeStyle = 'rgba(56,44,32,1)';
    for (let k = 0; k < 40; k++) { g.lineWidth = 1 + r() * 2.5; const x = R.x + r() * R.w; g.beginPath(); g.moveTo(x, R.y + R.h); g.lineTo(x + (r() - 0.5) * 80, R.y + R.h * (0.1 + r() * 0.5)); g.stroke(); }
    for (let i = 0; i < 500; i++) { const x = R.x + R.w * (0.05 + r() * 0.9), y = R.y + R.h * (0.15 + r() * 0.8); leaf(x, y, 6 + r() * 5, r() * 6.3, rgb(54 + r() * 24, 74 + r() * 26, 36), true); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgb(150,36,28)'; g.beginPath(); g.arc(R.x + R.w * (0.1 + r() * 0.8), R.y + R.h * (0.2 + r() * 0.6), 2.5, 0, 6.3); g.fill(); }
  }
  // willow: narrow grey-green leaves on straight shoots
  {
    const R = px(LEAF.willow);
    for (let k = 0; k < 26; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), tx = R.x + R.w * (0.05 + r() * 0.9), top = R.y + R.h * (0.05 + r() * 0.3);
      g.strokeStyle = 'rgb(110,90,60)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx, R.y + R.h); g.lineTo(tx, top); g.stroke();
      for (let i = 0; i < 14; i++) { const t = 0.2 + i / 18; leaf(bx + (tx - bx) * t, R.y + R.h + (top - R.y - R.h) * t, 12, (i % 2 ? 0.7 : -0.7) + (tx > bx ? 0.3 : -0.3), rgb(110 + r() * 30, 130 + r() * 30, 90 + r() * 20), false); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let leafTex = null;
/** The leaves: alpha-tested, lit, stirring in the evening breeze where fx > 0. */
function leafMaterial() {
  const time = { value: 0 };
  if (HAS_DOM && !leafTex) leafTex = paintLeaves();
  const m = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0 });
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpL = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpL = instanceMatrix * wpL;
        #endif
        wpL = modelMatrix * wpL;
        float swL = fx * (sin(uTime * 1.3 + wpL.x * 0.31 + wpL.z * 0.23) * 0.6 + sin(uTime * 3.1 + wpL.x * 0.9 + wpL.y * 0.7) * 0.25);
        transformed += vec3(swL * 0.1, -abs(swL) * 0.02, swL * 0.07);`);
  };
  m.customProgramCacheKey = () => 'smithy-leaf';
  if (leafTex) m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide });
  return m;
}

// Colours (sRGB).
const C = {
  grass: 0x707a3e, grassDry: 0x96904e, grassLush: 0x53692e, bare: 0x7c6246, mud: 0x5a4430, yard: 0x5e4c3a, char: 0x2c2620,
  litter: 0x4a4428, heather: 0x5c4a42, rock: 0x8e8c82, spoil: 0x8a8a7c, soil: 0x6a4e34, stubble: 0xb09a5e,
  daub: 0x9e8666, daubPale: 0xb8a282, daubDark: 0x7e6a50, thatch: 0x9a845a, thatchOld: 0x7a6e58, reedThatch: 0x8a7e66, heatherThatch: 0x5e5244,
  timber: 0x7a5e40, oldWood: 0x6a5a4a, clay: 0x9a6a48, clayDark: 0x5e4232, leather: 0x6a4a30, hurdle: 0xb0926a,
  copper: 0x5a8a6a, slag: 0x2a2624,
};

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', k = low ? thinned(0.45) : 1;
  const W = room.world, G = W.ground, B = W.bounds, look = room.look;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1500);
  const mats = roomMaterials(['smithy-turf', 'smithy-thatch', 'smithy-daub', 'smithy-bark', 'timber', 'rock', 'clay', 'reed', 'water', 'glow', 'ember'], {
    water: { color: 0x3e3e28, foam: 0xd8d2bc, speed: 0.55, scale: 0.7, rough: 0.22, sky: { sky: 0xa8b4b0, haze: 0xe0c8a4, ground: 0x4a4428 }, envK: 0.5 },
  });
  for (const [kk, hex] of Object.entries(BASES)) mats[kk].userData.base = lin(hex);
  mats.leaf = leafMaterial();
  mats.crop = cropMaterial();
  mats.beast = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const wb = createWorldBuilder(mats, { quality });
  wb._gy = gy;
  const T = { turf: 'smithy-turf', thatch: 'smithy-thatch', daub: 'smithy-daub', bark: 'smithy-bark' };
  const tint = (hex, key) => tintFor(hex, key.startsWith('smithy-') ? BASES[key] : SURFACE_BASE[key]);
  const edge = woodsEdge();
  // inside the wood's edge: sure within its inner box, sure not beyond its outer one, else tested
  const inWalk = (x, z) => (x > -92 && x < 92 && z > -80 && z < 74) || (x > -100 && x < 100 && z > -88 && z < 82 && inside(edge, x, z));

  // ── The ground: tawny turf, worn tracks, the trampled yard black with charcoal round the furnace,
  // muddy banks, stubble and soil in the fields, grey spoil under the crag, leaf litter in the wood.
  // the tracks' segments with their bounds, so a point far from one skips it
  const segs = TRACKS.flatMap((t) => t.slice(1).map((p, i) => [t[i], p, Math.min(t[i][0], p[0]) - 3, Math.max(t[i][0], p[0]) + 3, Math.min(t[i][1], p[1]) - 3, Math.max(t[i][1], p[1]) + 3]));
  const trackD = (x, z) => { let d = 3; for (const [a, b, x0, x1, z0, z1] of segs) if (x > x0 && x < x1 && z > z0 && z < z1) d = Math.min(d, segDist(x, z, a, b)); return d; };
  const fieldAt = (x, z) => FIELDS.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
  const gardenAt = (x, z) => GARDENS.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
  const penAt = (x, z) => PENS.find((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1);
  {
    const paint = (x, y, z) => {
      const n = Math.sin(x * 0.27 + z * 0.19) * 0.5 + Math.sin(x * 0.061 - z * 0.083 + 1) * 0.5, n2 = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4);
      let c = mixc2(C.grass, C.grassDry, 0.35 + 0.35 * n + 0.1 * n2);
      // the wood's floor beyond its edge, the heather and bracken high on the hill
      const outside = !inWalk(x, z);
      if (outside) c = mixc2(C.litter, 0x3e4226, 0.5 + 0.5 * n);
      else if (z < -52 && !(x > CRAG.x0 - 8 && x < CRAG.x1 + 8 && z > CRAG.z - 12)) c = mixc2(c, C.heather, Math.min(1, (-52 - z) / 18) * (0.55 + 0.3 * n));
      // by the stream: lusher, then wet mud at the water
      const sd = Math.abs(z - streamZ(x));
      if (sd < 9) c = mixc2(c, C.grassLush, (1 - sd / 9) * 0.7);
      if (sd < 3.6) c = mixc2(c, C.mud, Math.min(1, (3.6 - sd) / 1.4));
      // fields and gardens: stubble, ripe ground, soil
      const f = fieldAt(x, z), gdn = gardenAt(x, z);
      if (f) c = mixc2(f.crop === 'fallow' ? C.grassDry : f.crop === 'stubble' || (f.reaped && x < f.x0 + (f.x1 - f.x0) * f.reaped) ? C.stubble : C.soil, C.soil, 0.25 + 0.2 * n2);
      if (gdn) c = mixc2(C.soil, 0x4e3a28, 0.4 + 0.3 * n2);
      // the pens: trampled, muddy
      if (penAt(x, z)) c = mixc2(C.mud, 0x6a5038, 0.4 + 0.3 * n2);
      // round each roundhouse: trodden earth, the drip gully darker under the eaves
      for (const h of HOUSES) {
        const d = Math.hypot(x - h.x, z - h.z) - h.r;
        if (d < 4.5) { c = mixc2(c, C.bare, Math.max(0, 1 - Math.max(0, d) / 4.5) * 0.7); if (Math.abs(d - 0.95) < 0.35) c = mixc2(c, 0x3e3022, 0.6); }
      }
      // the tracks: bare earth down the middle, worn grass either side
      const td = trackD(x, z);
      if (td < 2.6) c = mixc2(c, mixc2(C.bare, 0x6a5038, 0.5 + 0.5 * n2), Math.min(1, (2.6 - td) / 1.6) * 0.9);
      // the yard: trampled earth, charcoal dust, burnt red round the furnace
      if (x > YARD.x0 - 2 && x < YARD.x1 + 1 && z > YARD.z0 - 2 && z < YARD.z1 + 2) {
        const e = Math.min(x - YARD.x0 + 2, YARD.x1 + 1 - x, z - YARD.z0 + 2, YARD.z1 + 2 - z);
        c = mixc2(c, mixc2(C.yard, 0x6e5840, 0.5 + 0.4 * n2), Math.min(1, e / 2.5));
        const fd = Math.hypot(x - FURNACE.x, z - FURNACE.z);
        if (fd < 4.5) c = mixc2(c, fd < 1.3 ? 0x7a3e26 : C.char, (1 - fd / 4.5) * 0.85);
        const sd2 = Math.hypot(x - SLAG.x, z - SLAG.z), cd = Math.hypot(x - CHARCOAL.x, z - CHARCOAL.z);
        if (sd2 < 3) c = mixc2(c, C.char, (1 - sd2 / 3) * 0.7);
        if (cd < 3) c = mixc2(c, 0x1e1a16, (1 - cd / 3) * 0.8);
      }
      // the crag's foot and the spoil: grey broken rock, green-flecked
      for (const s of SPOIL) { const d = Math.hypot(x - s.x, z - s.z) / (s.r + 1.5); if (d < 1) c = mixc2(c, mixc2(0x504c42, 0x4e5446, 0.3 + 0.3 * n2), Math.min(1, (1 - d) * 2.4)); }
      if (x > CRAG.x0 - 2 && x < CRAG.x1 + 2 && z > CRAG.z - 9 && z < CRAG.z + 5) c = mixc2(c, 0x5e5a50, 0.8);
      // the clamp: black earth, and the burnt mound's dark, stony crescent
      const cl = Math.hypot(x - CLAMP.x, z - CLAMP.z);
      if (cl < CLAMP.r + 3) c = mixc2(c, 0x2a2420, Math.min(1, (CLAMP.r + 3 - cl) / 2.5));
      const bm = Math.hypot(x - BURNT.x, z - BURNT.z);
      if (bm < 5) c = mixc2(c, 0x4a3a32, (1 - bm / 5) * 0.8);
      return tint(c, T.turf);
    };
    // the walk area finely (1 m, the height grid's own), the wood's floor round it at 2 m, tucked a
    // little under the fine ground where they meet; the room's floor is the room's own
    const fine = { x0: B.x0 - 6, x1: B.x1 + 6, z0: B.z0 - 6, z1: B.z1 + 6 }, area = { x0: B.x0 - 32, x1: B.x1 + 32, z0: B.z0 - 32, z1: B.z1 + 32 };
    const S = room.size, inRoom = (x, z) => x > S.x0 - 0.38 && x < S.x1 + 0.38 && z > S.z0 - 0.38 && z < S.z1 + 0.38;
    const inFine = (x, z) => x > fine.x0 + 1.5 && x < fine.x1 - 1.5 && z > fine.z0 + 1.5 && z < fine.z1 - 1.5;
    const Cf = wb.chunk.far;
    const tiles = (A, cell, skip, drop = 0) => {
      for (let x = Math.floor(A.x0 / Cf) * Cf; x < A.x1; x += Cf) for (let z = Math.floor(A.z0 / Cf) * Cf; z < A.z1; z += Cf) {
        const t = { x0: Math.max(A.x0, x), x1: Math.min(A.x1, x + Cf), z0: Math.max(A.z0, z), z1: Math.min(A.z1, z + Cf) };
        if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
        wb.add(T.turf, groundGeometry(G, t, cell, { tile: 2.5, skip, drop }), {}, { paint });
      }
    };
    tiles(fine, low ? 2 : 1, inRoom);
    tiles(area, low ? 3 : 2, inFine, 0.06);
    // the apron out to the horizon: pasture, woods and moor
    const apronCell = low ? 24 : 14, inner = { x0: area.x0 + apronCell, x1: area.x1 - apronCell, z0: area.z0 + apronCell, z1: area.z1 - apronCell };
    const apaint = (x, y, z) => {
      const n = Math.sin(x * 0.013 + z * 0.021) * Math.sin(x * 0.007 - z * 0.011 + 2);
      return tint(n > 0.1 ? mixc2(0x3e4428, 0x2e3620, n) : n < -0.35 ? mixc2(C.grassDry, 0x7a6a48, -n) : mixc2(C.grass, 0x5a6234, 0.5 - n), T.turf);
    };
    wb.add(T.turf, groundGeometry(G, { x0: -780, x1: 780, z0: -780, z1: 780 }, apronCell, { tile: 10, drop: 0.08, skip: (x, z) => x > inner.x0 && x < inner.x1 && z > inner.z0 && z < inner.z1 }), {}, { paint: apaint });
  }

  // ── The stream: the water over its bed, stones in it, rushes and meadowsweet along it.
  {
    const pts = [];
    for (let x = -240; x <= 240; x += 3) pts.push([x, streamZ(x)]);
    const wy = pts.map(([x]) => streamBed(x) + BED_WATER);
    // smoothed, so the surface never steps
    const sm = wy.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(wy.length - 1, i + 3); j++) { s += wy[j]; n++; } return s / n; });
    const yAt = (x) => { const i = Math.max(0, Math.min(sm.length - 2, Math.floor((x + 240) / 3))), t = (x + 240) / 3 - i; return sm[i] + (sm[i + 1] - sm[i]) * Math.min(1, Math.max(0, t)); };
    wb.add('water', strip(pts, 5.4, (x) => yAt(x), { tile: 2.2, uvAlong: true }), {}, { color: 0xffffff, fx: 0 });
    // stones in the water and on its edges, wet and dark below the waterline
    const st = [];
    for (let i = 0; i < 380 * k; i++) {
      const x = -110 + r() * 220, d = (r() - 0.5) * 5.6, z = streamZ(x) + d;
      if (Math.abs(x - STONES_X) < 1.6 || Math.abs(x - BRIDGE_X) < 1.6) continue;
      st.push({ x, y: Math.max(gy(x, z), yAt(x) - 0.12), z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * r() * 2.2, color: mixc2(0x3e3c38, 0x5a564e, r()) });
    }
    scatter(wb, 'rock', lumpGeo(0.18, 3, { rough: 0.22, sy: 0.55, detail: 1 }), st.filter((q) => q.s > 1.1), { lod: 'mid' });
    scatter(wb, 'rock', lumpGeo(0.18, 4, { rough: 0.25, sy: 0.55 }), st.filter((q) => q.s <= 1.1), { lod: 'mid' });
    // rushes and meadow flowers along both banks
    const rush = [], mead = [];
    for (let i = 0; i < 520 * k; i++) {
      const x = -110 + r() * 220, side = r() < 0.5 ? -1 : 1, d = side * (2.6 + r() * 3.4), z = streamZ(x) + d;
      if (Math.abs(x - STONES_X) < 2.2 || Math.abs(x - BRIDGE_X) < 2.2) continue;
      const q = { x, y: gy(x, z) - 0.05, z, ry: r() * 3, sx: 0.8 + r() * 0.6, sy: 0.7 + r() * 0.6, sz: 0.8 + r() * 0.6, color: lin(0xffffff, 0.8 + r() * 0.35) };
      (Math.abs(d) < 4.2 ? rush : mead).push(q);
    }
    scatter(wb, 'leaf', clumpGeo(1.1, 1.1, LEAF.rushes, 3, 0.5), rush, { lod: 'mid' });
    scatter(wb, 'leaf', clumpGeo(1.0, 0.9, LEAF.meadow, 3, 0.7), mead, { lod: 'mid' });
    // the stepping stones: big flat-topped boulders, each its own
    for (const [i, s] of STEPS.entries()) {
      const g = lumpGeo(0.5, 40 + i, { sx: 0.95, sy: 0.7, sz: 0.8, rough: 0.12, detail: 1 });
      flattenTop(g, 0.22);
      wb.add('rock', g, { x: s.x + (r() - 0.5) * 0.12, y: s.top - 0.36, z: s.z, ry: r() * 3 }, { color: mixc2(0x5a5852, 0x4a4844, r()), paint: (x, y) => (y < yAt(x) + 0.06 ? 0.55 : 1), lod: 'mid' });
      for (let k2 = 0; k2 < 3; k2++) st.push({ x: s.x + (r() - 0.5) * 2.4, y: yAt(s.x) - 0.1, z: s.z + (r() - 0.5) * 0.6, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 0.9, color: mixc2(0x4e4c46, 0x6e6a60, r()) });
    }
    // the log bridge: three split logs on stone piers, a handrail of poles on one side
    {
      const x = BRIDGE.x;
      for (const o of [-0.45, 0, 0.45]) wb.rod(T.bark, [x + o, BRIDGE.ya - 0.17, BRIDGE.za - 0.3], [x + o, BRIDGE.yb - 0.17, BRIDGE.zb + 0.3], 0.2, { r1: 0.18, color: mixc2(0x8a7a66, 0x6a5a4a, r()), seg: 9 });
      // the flattened tops (adzed)
      for (const o of [-0.45, 0, 0.45]) wb.beam('timber', [x + o, BRIDGE.ya + 0.0, BRIDGE.za - 0.3], [x + o, BRIDGE.yb + 0.0, BRIDGE.zb + 0.3], 0.3, 0.04, { color: 0x8a7458 });
      for (const [z, y] of [[BRIDGE.za, BRIDGE.ya], [BRIDGE.zb, BRIDGE.yb]]) for (let i = 0; i < 6; i++) wb.add('rock', lumpGeo(0.32, i + z, { rough: 0.2, sy: 0.6 }), { x: x + (i % 3 - 1) * 0.55, y: y - 0.55 + Math.floor(i / 3) * 0.25, z: z + (r() - 0.5) * 0.5 }, { color: 0x7a7870, lod: 'mid' });
      const rail = x + 0.82;
      for (let i = 0; i <= 3; i++) { const t = i / 3, z = BRIDGE.za + (BRIDGE.zb - BRIDGE.za) * t, y = BRIDGE.ya + (BRIDGE.yb - BRIDGE.ya) * t; wb.rod(T.bark, [rail, y - 0.3, z], [rail, y + 1.0, z], 0.06, { color: 0x6a5a48, lod: 'mid' }); }
      wb.rod(T.bark, [rail, BRIDGE.ya + 0.95, BRIDGE.za], [rail, BRIDGE.yb + 0.95, BRIDGE.zb], 0.05, { color: 0x7a6a58, lod: 'mid' });
    }
    // the burnt mound: a crescent of fire-cracked stone round a plank-lined trough of water, the hearth beside it
    {
      const bx = BURNT.x, bz = BURNT.z, list = [];
      // the mound itself: heaps of burnt, shattered stone and charcoal in a crescent open to the stream
      const heaps = [];
      for (let i = 0; i < 7; i++) {
        const a = -0.4 + (i / 6) * 3.9, x = bx + Math.cos(a) * 2.6, z = bz + 1.2 + Math.sin(a) * 2.1, hh = 0.55 + r() * 0.3;
        heaps.push([x, gy(x, z) - 0.12, z, hh]);
        wb.add('rock', heapGeo(1.4 + r() * 0.4, hh, 1.2, i + 70, 0.6), { x, y: gy(x, z) - 0.12, z, ry: a }, { color: mixc2(0x3e3632, 0x5a4a42, r()), lod: 'mid' });
      }
      // the stones lie over the heaps' surfaces, shattered and reddened by the fire
      const onHeaps = (x, z) => { let y = gy(x, z); for (const [hx, hy, hz, hh] of heaps) { const d = Math.hypot(x - hx, z - hz) / 1.25; if (d < 1) y = Math.max(y, hy + hh * Math.sqrt(1 - d * d) ** 0.8); } return y; };
      for (let i = 0; i < 380 * k; i++) {
        const a = -0.6 + r() * 4.4, d = 1.4 + r() * 2.6, x = bx + Math.cos(a) * d, z = bz + 1.2 + Math.sin(a) * d * 0.8;
        list.push({ x, y: onHeaps(x, z) - 0.02, z, rx: r() * 3, ry: r() * 3, s: 0.7 + r() * 1.1, color: r() < 0.3 ? 0x7a5446 : mixc2(0x3a3430, 0x6a5e54, r()) });
      }
      scatter(wb, 'rock', lumpGeo(0.09, 9, { rough: 0.45 }), list, { lod: 'mid' });
      const ty = gy(bx + 0.4, bz + 1.3);
      wb.box('timber', 2.3, 0.08, 1.0, bx + 0.4, ty - 0.32, bz + 1.3, { color: 0x4a3a2a, lod: 'mid' });
      for (const s of [-1, 1]) wb.box('timber', 2.3, 0.45, 0.07, bx + 0.4, ty - 0.35, bz + 1.3 + s * 0.48, { color: 0x5a4632, lod: 'mid' });
      for (const s of [-1, 1]) wb.box('timber', 0.07, 0.45, 1.0, bx + 0.4 + s * 1.12, ty - 0.35, bz + 1.3, { color: 0x5a4632, lod: 'mid' });
      wb.add('water', boxGeo(2.15, 0.02, 0.88, 1), { x: bx + 0.4, y: ty - 0.05, z: bz + 1.3 }, { color: 0x8a8070, lod: 'mid' });
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; wb.add('rock', lumpGeo(0.18, i, { rough: 0.3 }), { x: bx - 2.2 + Math.cos(a) * 0.55, y: gy(bx - 2.2, bz - 0.4) + 0.05, z: bz - 0.4 + Math.sin(a) * 0.55 }, { color: 0x5a524a, lod: 'near' }); }
      wb.add('ember', fxBy(heapGeo(0.4, 0.12, 0.4, 3, 0.5), () => 0.35), { x: bx - 2.2, y: gy(bx - 2.2, bz - 0.4), z: bz - 0.4 }, { color: [0.6, 0.6, 0.6], lod: 'near' });
    }
  }

  // ── The smithy from outside: daub over its walls, posts, a stone footing, its great hipped thatch
  // (the smoke seeping out through it), the lean-to round the arch's back, the yard.
  const roof = smithyOutside(wb, gy, r, low, T);
  yard(wb, gy, r, low, T);

  // ── The roundhouses, each its own; the granary; the pens and their beasts.
  const smokes = [];
  for (const [i, h] of HOUSES.entries()) roundhouse(wb, gy, h, chance(300 + i), low, T, smokes, i);
  granary(wb, gy, r, T);
  pens(wb, gy, r, low, T);

  // ── Fields being reaped, gardens, hedges along the banks.
  fields(wb, gy, r, low, k, T);

  // ── The crag and its open cut, fire-setting, the spoil; the clamp in the wood.
  crag(wb, gy, r, low, T, smokes);
  clamp(wb, gy, r, T, smokes);

  // ── Trees: the village's own, the wood all round, cards beyond; bracken, heather, hazel, grass.
  woods(wb, gy, r, low, k, edge);
  groundCover(wb, gy, r, low, k, { inWalk, trackD, fieldAt, gardenAt, penAt });

  // ── Far off: the wooded ridge to the north, the moor beyond it; hills east and west; the
  // mountains to the south, blue in the haze.
  farHills(wb, G, r, low, look);

  const lod = wb.build('smithy-world');
  // the ground takes the shadows but casts none worth the cost (the hills are gentle)
  for (const m of lod.meshes) if (m.name.endsWith(T.turf)) m.userData.noCast = true;
  scene.add(lod.group);

  // ── The smoke: seeping from the smithy's thatch near its ridge, the furnace, the clamp, the
  // fire-setting, the houses. (The smithy has no louvre or chimney: the hearth's smoke finds its own
  // way out through the thatch, thin and spread along the roof rather than one column.)
  for (const [f, dz] of [[0.2, -0.6], [0.5, 0.5], [0.8, -0.3]]) smokes.push({ x: roof.x0 + (roof.x1 - roof.x0) * f, y: roof.y - 0.35, z: roof.z + dz, n: 7, rise: 8, size: [1.0, 3.4], rate: 0.045, k: 0.26, col: [0.6, 0.57, 0.54] });
  smokes.push({ x: FURNACE.x, y: gy(FURNACE.x, FURNACE.z) + 1.2, z: FURNACE.z, n: 16, rise: 11, size: [0.5, 3.6], rate: 0.08, k: 1.0, col: [0.6, 0.59, 0.57] });
  const smoke = smokeMesh(smokes, low);
  scene.add(smoke.mesh);

  // ── The people at work (their dress: world-kit/costumes.js, bronzeman and bronzewoman), and the sheep
  // going before their herdsman.
  const people = createPeople(W.people, { ground: G, quality, seed: 1500, ...PALETTES.smithy });
  scene.add(people.group);
  const flock = flockMesh(G, low);
  scene.add(flock.group);

  // Inside the smithy the hearth's light is the room's own: the evening sky's fill and the daylight's
  // ambient are kept out by the daub and the thatch (world-kit/indoor.js); the sun still comes in at the door.
  const indoor = indoorLight({ inside: roomInside(room), hemi: 0.5, env: 0.45, sky: room.hemi.sky, ground: room.hemi.ground, skyMix: 0.6, groundMix: 0.6 });
  const timed = Object.values(mats).filter((m) => m.userData.time);
  return {
    group: lod.group, people, lod,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      if (camera) indoor.update(lod.group, t, camera.position);
      if (camera) { lod.update(camera); people.update(t, camera, player); }
      smoke.update(t);
      flock.update(t, camera);
    },
    dispose() {
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const tx of m.userData.own ?? []) tx.dispose(); m.dispose(); }
      people.dispose(); smoke.dispose(); flock.dispose();
      indoor.reset();
    },
  };
}

const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _se = new THREE.Euler(), _sp = new THREE.Vector3(), _ss = new THREE.Vector3(), _sn = new THREE.Matrix3(), _sv = new THREE.Vector3();
/**
 * Repeats merged into the builder's chunks (rather than one InstancedMesh per call): a template
 * geometry placed at each of list [{x, y, z, rx, ry, rz, s | sx, sy, sz, color}], so every kind of
 * stone, weed and log in a chunk shares that chunk's one mesh of its material. Far fewer draws.
 */
function scatter(wb, key, template, list, { lod = 'mid' } = {}) {
  if (!list.length) { template.dispose(); return; }
  const tpl = template.index ? template.toNonIndexed() : template;
  if (!tpl.attributes.normal) tpl.computeVertexNormals();
  const base = wb.mats[key].userData.base, size = wb.chunk[lod], groups = new Map();
  for (const at of list) { const kk = `${Math.floor(at.x / size)}:${Math.floor(at.z / size)}`; if (!groups.has(kk)) groups.set(kk, []); groups.get(kk).push(at); }
  const P = tpl.attributes.position, N = tpl.attributes.normal, U = tpl.attributes.uv, F = tpl.attributes.fx, n = P.count;
  for (const g of groups.values()) {
    const pos = new Float32Array(g.length * n * 3), nor = new Float32Array(g.length * n * 3), uv = new Float32Array(g.length * n * 2), col = new Float32Array(g.length * n * 3), fx = new Float32Array(g.length * n);
    g.forEach((at, j) => {
      _sm.compose(_sp.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _sq.setFromEuler(_se.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, at.order ?? 'XYZ')), _ss.set(at.sx ?? at.s ?? 1, at.sy ?? at.s ?? 1, at.sz ?? at.s ?? 1));
      _sn.getNormalMatrix(_sm);
      let c = at.color === undefined ? [1, 1, 1] : typeof at.color === 'number' ? lin(at.color) : at.color;
      if (typeof at.color === 'number' && base) c = [c[0] / base[0], c[1] / base[1], c[2] / base[2]];
      const kk = at.k ?? 1;
      for (let i = 0; i < n; i++) {
        const o = j * n + i;
        _sv.fromBufferAttribute(P, i).applyMatrix4(_sm); pos[o * 3] = _sv.x; pos[o * 3 + 1] = _sv.y; pos[o * 3 + 2] = _sv.z;
        _sv.fromBufferAttribute(N, i).applyMatrix3(_sn).normalize(); nor[o * 3] = _sv.x; nor[o * 3 + 1] = _sv.y; nor[o * 3 + 2] = _sv.z;
        if (U) { uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
        col[o * 3] = c[0] * kk; col[o * 3 + 1] = c[1] * kk; col[o * 3 + 2] = c[2] * kk;
        fx[o] = F ? F.getX(i) : 0;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('fx', new THREE.BufferAttribute(fx, 1));
    wb.add(key, geo, {}, { lod });
  }
  tpl.dispose(); if (tpl !== template) template.dispose();
}

// ── Small geometry helpers ─────────────────────────────────────────────────────────────────────

const segDist = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
/** Whether (x, z) is inside a closed polyline. */
function inside(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
/** Distance from (x, z) to a polyline. */
function polyDist(poly, x, z) { let d = Infinity; for (let i = 0; i < poly.length - 1; i++) d = Math.min(d, segDist(x, z, poly[i], poly[i + 1])); return d; }
/** Squash the top of a lump flat (a stepping stone's tread, a quern's face). */
function flattenTop(g, above) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > above) p.setY(i, above + (p.getY(i) - above) * 0.12);
  g.computeVertexNormals();
  return g;
}
/** A grid surface: pos(u, v) -> [x, y, z] for u, v in 0..1, UVs uv(u, v) -> [a, b]; flip reverses the faces. */
function gridGeo(nu, nv, pos, uv, flip = false, skip = null) {
  const P = [], U = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; P.push(...pos(u, v)); U.push(...uv(u, v)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const noise2 = (x, z, s = 1) => Math.sin(x * 1.7 * s + 0.3) * Math.sin(z * 1.3 * s + 1.1) * 0.6 + Math.sin((x + z) * 3.1 * s) * 0.4;

/**
 * A conical thatched roof about (0, 0): eaves at radius R and height yE, the apex at yA, thatch
 * `thick` deep. Its top surface wavers a little, the eave edge is ragged, the underside dark; a
 * topknot at the apex. Into the builder `f` (a localFrame).
 */
function coneRoof(f, key, R, yE, yA, { thick = 0.4, seed = 1, color, paint, segs = 40, rows = 8, lod = 'far', notch = null }) {
  const L = Math.hypot(R, yA - yE), tile = 1.6, ragged = (a) => 0.07 * Math.sin(a * 7 + seed) + 0.05 * Math.sin(a * 17 + seed * 3);
  const at = (u, v, off) => {
    const a = u * Math.PI * 2, rr = R * (1 - v) * (1 + (v < 0.02 ? ragged(a) / R : 0)), wob = v > 0 && v < 1 ? 0.05 * noise2(Math.cos(a) * 3 + seed, v * 6, 1) : 0;
    const y = yE + (yA - yE) * v + (v > 0.02 ? 0 : -ragged(a) * 0.6) + wob - off;
    return [Math.cos(a) * (rr + wob * 0.7), y, Math.sin(a) * (rr + wob * 0.7)];
  };
  const uv = (u, v) => [(u * Math.PI * 2 * R) / tile, ((1 - v) * L) / tile];
  // a notch [bearing, half-angle, up to v] cut out of the eave over a porch
  const cutOut = notch ? (u, v, vs = 1) => { const a = u * Math.PI * 2, da = Math.atan2(Math.sin(a - notch[0]), Math.cos(a - notch[0])); return Math.abs(da) < notch[1] && v * vs < notch[2]; } : null;
  const top = gridGeo(segs, rows, (u, v) => at(u, v * 0.96, 0), uv, false, cutOut && ((u, v) => cutOut(u, v, 0.96)));
  f.add(key, top, 0, 0, 0, { color, paint, lod });
  const under = gridGeo(segs, 4, (u, v) => { const p = at(u, v * 0.9, thick); return [p[0] * (1 - 0.02), p[1], p[2] * (1 - 0.02)]; }, uv, true, cutOut && ((u, v) => cutOut(u, v, 0.9)));
  f.add(key, under, 0, 0, 0, { color: lin(0x3a3026), lod });
  // the eave's cut edge: the straws' butts, darker
  const fascia = gridGeo(segs, 1, (u, v) => { const a = at(u, 0, 0), b = at(u, 0, thick); return [a[0] + (b[0] - a[0]) * v * 0.98, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v * 0.98]; }, (u, v) => [(u * Math.PI * 2 * R) / tile, v * 0.2], true, cutOut && ((u) => cutOut(u, 0)));
  f.add(key, fascia, 0, 0, 0, { color: lin(0x7e6c50), lod });
  // the topknot: a bound tuft of thatch over the apex
  f.add(key, latheGeo([[0, 0], [R * 0.09 + 0.25, 0], [R * 0.06 + 0.2, 0.25], [0.12, 0.5], [0.0, 0.58]], 12, 0.5), 0, yA - (yA - yE) * 0.06 - 0.06, 0, { color: lin(0x6a5c44), lod });
}

/** A ring of stones round the foot of a wall (a footing): {x, z, y, r} into the list. */
function footing(list, cx, cz, R, gy, r, skipArc = null) {
  const n = Math.round(R * Math.PI * 2 / 0.32);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (skipArc && Math.abs(Math.atan2(Math.sin(a - skipArc[0]), Math.cos(a - skipArc[0]))) < skipArc[1]) continue;
    const x = cx + Math.cos(a) * (R + 0.04), z = cz + Math.sin(a) * (R + 0.04);
    list.push({ x, y: gy(x, z) - 0.03, z, rx: r() * 0.4, ry: r() * 3, s: 0.7 + r() * 0.7, color: mixc2(0x5e5a52, 0x7a766a, r()) });
  }
}

// A paint for daub walls: splashed and damp at the foot, streaked under the eaves, sooted near the top.
function daubWeather(base, foot = 0.6) {
  return (x, y, z) => {
    const above = y - base;
    const f = above < foot ? 0.62 + 0.38 * Math.max(0, above / foot) : 1;
    const patch = 1 - 0.1 * Math.max(0, Math.sin(x * 1.9 + z * 1.1) * Math.sin(y * 2.1 + z * 0.5));
    const streak = 1 - 0.08 * Math.max(0, Math.sin(x * 7.3 + z * 9.1)) * Math.min(1, above / 1.2);
    return f * patch * streak;
  };
}

// ── The smithy outside ─────────────────────────────────────────────────────────────────────────

function smithyOutside(wb, gy, r, low, T) {
  const X0 = -6.4, X1 = 6.4, Z0 = -11.4, Z1 = 0.4, HW = 4.78, dz0 = DOOR.z - DOOR.w / 2, dz1 = DOOR.z + DOOR.w / 2, o = 0.014;
  const soot = (x, y, z) => {
    const w = daubWeather(0, 0.7)(x, y, z);
    // smoke-stained above the doorway and up under the eaves
    const door = Math.max(0, 1 - Math.hypot((z - DOOR.z) * 0.8, (y - 3.2) * 0.7) / 1.6) * (x < X0 + 0.1 ? 1 : 0);
    const top = Math.max(0, (y - 3.6) / 1.2);
    return w * (1 - 0.55 * door) * (1 - 0.3 * top);
  };
  const panel = (w, h, d, x, y, z) => wb.box(T.daub, w, h, d, x, y, z, { color: C.daub, segs: [Math.max(1, Math.ceil(w / 0.6)), Math.ceil(h / 0.5), Math.max(1, Math.ceil(d / 0.6))], paint: soot });
  // west wall, round the doorway
  panel(0.03, HW, dz0 - Z0, X0 - o, 0, (Z0 + dz0) / 2);
  panel(0.03, HW, Z1 - dz1, X0 - o, 0, (dz1 + Z1) / 2);
  panel(0.03, HW - DOOR.h, DOOR.w, X0 - o, DOOR.h, DOOR.z);
  // east and north walls
  panel(0.03, HW, Z1 - Z0, X1 + o, 0, (Z0 + Z1) / 2);
  panel(X1 - X0 + 0.06, HW, 0.03, 0, 0, Z0 - o);
  // south wall: either side of the lean-to, and above its roof
  panel(LEANTO.x0 - X0, HW, 0.03, (X0 + LEANTO.x0) / 2, 0, Z1 + o);
  panel(X1 - LEANTO.x1, HW, 0.03, (LEANTO.x1 + X1) / 2, 0, Z1 + o);
  panel(LEANTO.x1 - LEANTO.x0, HW - 4.5, 0.03, 0, 4.5, Z1 + o);
  // the frame: posts proud of the daub, the corner posts heavier, the wall plate along the top
  const posts = [];
  for (let z = Z0 + 0.1; z <= Z1; z += 2.1) { if (z > dz0 - 0.3 && z < dz1 + 0.3) continue; posts.push([X0 - 0.06, z], [X1 + 0.06, z]); }
  posts.push([X0 - 0.06, dz0 - 0.12], [X0 - 0.06, dz1 + 0.12]);
  for (let x = X0 + 2.1; x < X1 - 1; x += 2.1) { posts.push([x, Z0 - 0.06]); if (x < LEANTO.x0 - 0.2 || x > LEANTO.x1 + 0.2) posts.push([x, Z1 + 0.06]); }
  for (const [x, z] of posts) wb.box('timber', 0.2, HW, 0.2, x, -0.05, z, { color: mixc2(0x6a5238, 0x5a4430, r()), lod: 'mid' });
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) wb.box('timber', 0.34, HW + 0.1, 0.34, x, -0.05, z, { color: 0x5a4430 });
  for (const [a, b] of [[[X0, Z0], [X1, Z0]], [[X1, Z0], [X1, Z1]], [[X1, Z1], [X0, Z1]], [[X0, Z1], [X0, Z0]]]) wb.beam('timber', [a[0], HW + 0.1, a[1]], [b[0], HW + 0.1, b[1]], 0.3, 0.24, { color: 0x5e4a34 });
  // the footing: a course of stones along the foot of the walls, broken at the door
  const st = [];
  const run = (ax, az, bx, bz) => { const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.34); for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (x < X0 + 0.01 && z > dz0 - 0.1 && z < dz1 + 0.1) continue; st.push({ x, y: -0.02, z, rx: r() * 0.4, ry: r() * 3, s: 0.75 + r() * 0.6, color: mixc2(0x5e5a52, 0x7a766a, r()) }); } };
  run(X0 - 0.08, Z0 - 0.08, X1 + 0.08, Z0 - 0.08); run(X1 + 0.08, Z0, X1 + 0.08, Z1 + 0.08); run(X0 - 0.08, Z0, X0 - 0.08, Z1 + 0.08);
  run(X0, Z1 + 0.08, LEANTO.x0, Z1 + 0.08); run(LEANTO.x1, Z1 + 0.08, X1, Z1 + 0.08);
  scatter(wb, 'rock', lumpGeo(0.17, 5, { rough: 0.22, sy: 0.6, detail: 1 }), st, { lod: 'mid' });

  // the hipped roof of thatch: eaves 0.8 m out, rising at 42 degrees to a ridge bound with a roll of
  // thatch. No louvre and no chimney: the hearth's smoke rises into the roof space and seeps out
  // through the thatch, as the village's houses' does (a louvre on the ridge is a medieval feature).
  const E = { x0: X0 - 0.85, x1: X1 + 0.85, z0: Z0 - 0.85, z1: Z1 + 0.85 }, yE = 4.42, pitch = Math.tan(42 * Math.PI / 180);
  const hd = (E.z1 - E.z0) / 2, zc = (E.z0 + E.z1) / 2, yR = yE + hd * pitch, rx0 = E.x0 + hd, rx1 = E.x1 - hd, cut = 1; // the thatch goes all the way up
  const thick = 0.42, tile = 1.6;
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ridge = (x) => [x, yR, zc];
  // each face: its eave edge (A to B) and its top edge (D over A, C over B), cut at `cut` of the way up
  const faces = [
    [[E.x0, yE, E.z0], [E.x1, yE, E.z0], ridge(rx1), ridge(rx0)],
    [[E.x1, yE, E.z1], [E.x0, yE, E.z1], ridge(rx0), ridge(rx1)],
    [[E.x0, yE, E.z1], [E.x0, yE, E.z0], ridge(rx0), ridge(rx0)],
    [[E.x1, yE, E.z0], [E.x1, yE, E.z1], ridge(rx1), ridge(rx1)],
  ];
  const thatchPaint = (x, y, z) => {
    // weathered grey toward the eaves, mossy on the north side, darkened up toward the ridge where the smoke seeps through
    const up = (y - yE) / (yR - yE), north = z < zc - 2 ? 0.85 : 1, sootK = Math.max(0, (up - 0.7) / 0.3);
    const v = (0.82 + 0.2 * up) * north * (1 - 0.35 * sootK) * (0.93 + 0.07 * noise2(x * 0.6, z * 0.6));
    return z < zc - 2 && up < 0.5 ? [v * 0.92, v * 1.02, v * 0.85] : v;
  };
  for (const [A, Bp, Cp, Dp] of faces) {
    const D2 = lerp3(A, Dp, cut), C2 = lerp3(Bp, Cp, cut), len = Math.hypot(Bp[0] - A[0], Bp[2] - A[2]), sl = Math.hypot(D2[0] - A[0], D2[1] - A[1], D2[2] - A[2]);
    const pos = (u, v, off) => {
      const b = lerp3(A, Bp, u), t = lerp3(D2, C2, u), p = lerp3(b, t, v), w = v > 0 && v < 1 && u > 0 && u < 1 ? 0.06 * noise2(p[0] * 0.8, p[2] * 0.8 + p[1]) : 0;
      const rag = v === 0 ? 0.06 * Math.sin(u * 37 + A[0]) : 0;
      return [p[0], p[1] + w - off + rag, p[2]];
    };
    const nu = Math.max(4, Math.round(len / 0.8)), nv = 8;
    wb.add(T.thatch, gridGeo(nu, nv, (u, v) => pos(u, v, 0), (u, v) => [(u * len) / tile, ((1 - v) * sl) / tile], false), {}, { color: C.thatch, paint: thatchPaint });
    wb.add(T.thatch, gridGeo(nu, 2, (u, v) => pos(u, v, thick), (u, v) => [(u * len) / tile, ((1 - v) * sl) / tile], true), {}, { color: lin(0x2e261e) });
    wb.add(T.thatch, gridGeo(nu, 1, (u, v) => { const a = pos(u, 0, 0), b = pos(u, 0, thick); return lerp3(a, b, v); }, (u, v) => [(u * len) / tile, v * 0.25], true), {}, { color: lin(0x7e6c50) });
  }
  // the hips: rolls of thatch bound down the four corners
  for (const [a, b] of [[[E.x0, yE, E.z0], ridge(rx0)], [[E.x1, yE, E.z0], ridge(rx1)], [[E.x1, yE, E.z1], ridge(rx1)], [[E.x0, yE, E.z1], ridge(rx0)]]) {
    wb.rod(T.thatch, [a[0], a[1] + 0.08, a[2]], lerp3(a, b, cut).map((q, i) => (i === 1 ? q + 0.08 : q)), 0.13, { color: 0x6e604a, seg: 8 });
  }
  // the ridge: a roll of thatch bound along the top
  wb.rod(T.thatch, [rx0 - 0.15, yR + 0.06, zc], [rx1 + 0.15, yR + 0.06, zc], 0.2, { color: 0x6e604a, seg: 8 });

  // the lean-to of hurdles and thatch against the south wall, round the arch's back (its roof tucked
  // up under the main eaves, its gable ends daubed): charcoal stored in it
  {
    const L = LEANTO, yTop = 4.62, yLow = 2.25, zb = L.z1 + 0.5;
    const roofY = (z) => yTop + 0.1 - (yTop - yLow + 0.1) * ((z - L.z0 - 0.02) / (zb - L.z0 - 0.02));
    for (const x of [L.x0 + 0.1, -1.15, 1.15, L.x1 - 0.1]) wb.rod(T.bark, [x, -0.2, L.z1 - 0.1], [x, yLow + 0.05, L.z1 - 0.1], 0.08, { color: 0x6a5a48 });
    wb.beam('timber', [L.x0, yLow, L.z1 - 0.1], [L.x1, yLow, L.z1 - 0.1], 0.16, 0.14, { color: 0x5e4a36 });
    const n = 12;
    for (let i = 0; i <= n; i++) { const x = L.x0 + (L.x1 - L.x0) * (i / n); wb.rod('timber', [x, yTop - 0.05, L.z0 + 0.02], [x, yLow + 0.05, zb - 0.15], 0.04, { color: 0x5a4a38, lod: 'mid' }); }
    const len = L.x1 - L.x0 + 0.5, slope = Math.hypot(zb - L.z0, yTop - yLow);
    const roof = (off) => (u, v) => { const z = L.z0 + 0.02 + (zb - L.z0 - 0.02) * v; return [L.x0 - 0.25 + u * len, roofY(z) - off + 0.04 * noise2(u * 6, v * 3), z]; };
    wb.add(T.thatch, gridGeo(8, 4, roof(0), (u, v) => [u * len / 1.6, v * slope / 1.6], false), {}, { color: C.thatchOld, paint: (x, y, z) => 0.85 + 0.1 * noise2(x, z) });
    wb.add(T.thatch, gridGeo(8, 1, roof(0.3), (u, v) => [u * len / 1.6, v * slope / 1.6], true), {}, { color: lin(0x2a2218) });
    wb.add(T.thatch, gridGeo(8, 1, (u, v) => { const a = roof(0)(u, 1), b = roof(0.3)(u, 1); return [a[0], a[1] + (b[1] - a[1]) * v, a[2]]; }, (u, v) => [u * len / 1.6, v * 0.2], true), {}, { color: lin(0x7e6c50) });
    // its sides: hurdles low down, daub gables above them up to the roof; the front hurdled but for the east end
    hurdlePanel(wb, [L.x0, L.z0], [L.x0, L.z1], 2.1, r, 'mid');
    hurdlePanel(wb, [L.x1, L.z0], [L.x1, L.z1], 2.1, r, 'mid');
    hurdlePanel(wb, [L.x0, L.z1], [1.6, L.z1], 2.05, r, 'mid');
    for (const x of [L.x0, L.x1]) for (const fl of [false, true]) {
      wb.add(T.daub, gridGeo(3, 2, (u, v) => { const z = L.z0 + (L.z1 - L.z0) * u; return [x, 2.05 + (roofY(z) - 2.12) * v, z]; }, (u, v) => [u * 1.2, v * 1.2], x > 0 ? !fl : fl), {}, { color: C.daub, paint: (xx, yy) => 0.8 + 0.2 * Math.min(1, (yy - 2) / 2) });
    }
    wb.box(T.daub, L.x1 - L.x0 - 0.2, roofY(L.z0 + 0.6) - 0.05, 0.06, 0, 0, L.z0 + 0.6, { color: C.daubDark });
    for (let i = 0; i < 5; i++) { const x = 1.9 + (i % 3) * 0.45, z = L.z0 + 0.95 + Math.floor(i / 3) * 0.55; basketOf(wb, x, 0, z, 0.9 + r() * 0.2, r, 0x1a1612); }
  }
  // the hurdle that shuts the doorway at night, leaning on the wall beside it; a whetstone on the sill
  hurdlePanel(wb, [X0 - 0.35, dz0 - 1.45], [X0 - 0.35, dz0 - 0.2], 1.0, r, 'near', 0.14);
  return { x0: rx0, x1: rx1, y: yR, z: zc };
}

/** A wattle hurdle from a to b (on the map), h high: stakes with hazel rods woven through. */
function hurdlePanel(wb, a, b, h, r, lod = 'mid', lean = 0) {
  const [ax, az] = a, [bx, bz] = b, L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 0.42));
  const nx = -(bz - az) / L, nz = (bx - ax) / L, y0 = 0;
  const gyL = (x, z) => (wb._gy ? wb._gy(x, z) : 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = gyL(x, z);
    wb.rod('timber', [x, y - 0.15, z], [x + nx * lean * h, y + h + 0.06, z + nz * lean * h], 0.022, { color: 0x8a6e4e, lod });
  }
  // the weave as a thin woven slab (the reed weave, darkened), wavering in and out between the stakes
  const rows = Math.round(h / 0.08), ya = gyL(ax, az), yb = gyL(bx, bz);
  const pos = (u, v) => {
    const x = ax + (bx - ax) * u, z = az + (bz - az) * u, w = 0.025 * Math.sin(u * n * Math.PI * 2), y = ya + (yb - ya) * u + 0.04 + v * (h - 0.06);
    return [x + nx * (w + lean * v * h), y, z + nz * (w + lean * v * h)];
  };
  const uv = (u, v) => [u * L / 0.5, v * rows * 0.06];
  const hc = mixc2(C.hurdle, 0x8a7050, r() * 0.6);
  wb.add('reed', gridGeo(n * 2, 2, pos, uv, false), {}, { color: hc, lod });
  wb.add('reed', gridGeo(n * 2, 2, pos, uv, true), {}, { color: mixc2(hc, 0x6a5438, 0.3), lod });
}

/** A basket on the ground at (x, y, z), heaped with charcoal (or ore: fill colour). */
function basketOf(wb, x, y, z, s, r, fill, lod = 'near') {
  wb.add('reed', latheGeo([[0, 0], [0.18 * s, 0], [0.2 * s, 0.05 * s], [0.24 * s, 0.34 * s], [0.25 * s, 0.36 * s], [0.23 * s, 0.36 * s], [0.2 * s, 0.06 * s], [0, 0.04 * s]], 14, 0.5), { x, y, z, ry: r() * 6 }, { color: mixc2(0xa88a58, 0x8a7046, r()), lod });
  wb.add('rock', heapGeo(0.23 * s, 0.12 * s, 0.23 * s, x * 7 + z, 0.4), { x, y: y + 0.32 * s, z }, { color: fill, lod });
}

// ── The yard ───────────────────────────────────────────────────────────────────────────────────

function yard(wb, gy, r, low, T) {
  const F = FURNACE, fy = gy(F.x, F.z);
  // the furnace: a clay shaft on a stone base, cracked and fired red, its top glowing, the tuyere
  // let in low on the north-west side, the tapping arch on the south-west stopped with clay
  wb.add(T.daub, latheGeo([[0, 0], [0.66, 0], [0.7, 0.12], [0.62, 0.5], [0.52, 0.9], [0.44, 1.18], [0.4, 1.26], [0.32, 1.27], [0.3, 1.2], [0.36, 0.9], [0.3, 0.6]], 22, 1.1), { x: F.x, y: fy - 0.05, z: F.z }, {
    color: 0x8a6a50, paint: (x, y, z) => {
      // fired red low down where the heat is, grey ash-glazed and cracked higher, sooted black at the mouth
      const up = (y - fy) / 1.3, a = Math.atan2(z - F.z, x - F.x), crack = 1 - 0.25 * Math.max(0, Math.sin(a * 7 + y * 4)) ** 8;
      const red = [1.05, 0.72, 0.58], grey = [0.82, 0.78, 0.74], blk = [0.32, 0.28, 0.26];
      const c = up < 0.55 ? red.map((v, i) => v + (grey[i] - v) * (up / 0.55)) : grey.map((v, i) => v + (blk[i] - v) * Math.min(1, (up - 0.55) / 0.35));
      return c.map((v) => v * crack);
    },
  });
  wb.add('ember', fxBy(new THREE.CircleGeometry(0.31, 14).rotateX(-Math.PI / 2), () => 0.85), { x: F.x, y: fy + 1.17, z: F.z }, { color: [1, 1, 1] });
  // the tapping arch, its clay stopping glowing at the cracks
  const ta = Math.atan2(-0.6, -0.8), tx = F.x + Math.cos(ta) * 0.6, tz = F.z + Math.sin(ta) * 0.6;
  wb.add('ember', fxBy(new THREE.CircleGeometry(0.15, 10, 0, Math.PI), () => 0.4), { x: tx, y: fy + 0.02, z: tz, ry: Math.PI / 2 - ta }, { color: [0.8, 0.7, 0.6], lod: 'mid' });
  for (let i = 0; i < 10; i++) { const a = r() * 6.3, d = 0.75 + r() * 0.3; wb.add('rock', lumpGeo(0.14, i, { rough: 0.3 }), { x: F.x + Math.cos(a) * d, y: fy + 0.04, z: F.z + Math.sin(a) * d }, { color: 0x6a645c, lod: 'mid' }); }
  // the bellows: two goatskin bags on the ground before the kneeling man, their nozzles joined into the tuyere
  const man = [F.x - 1.25, F.z - 0.55], fwd = [Math.sin(2.0), -Math.cos(2.0)]; // facing yaw -2.0: forward is (-sin yaw, -cos yaw)
  const bel = [man[0] + fwd[0] * 0.55, man[1] + fwd[1] * 0.55], side = [-fwd[1], fwd[0]];
  const tuy = [F.x - fwd[0] * 0.62, F.z - fwd[1] * 0.62];
  for (const s of [-1, 1]) {
    const bx = bel[0] + side[0] * s * 0.22, bz = bel[1] + side[1] * s * 0.22;
    wb.add('clay', lumpGeo(0.24, 7 + s, { sx: 0.8, sy: 0.45, sz: 1.2, rough: 0.12, detail: 1 }), { x: bx, y: fy + 0.12, z: bz, ry: Math.atan2(fwd[0], fwd[1]) }, { color: C.leather, lod: 'mid' });
    wb.rod('clay', [bx + fwd[0] * 0.25, fy + 0.12, bz + fwd[1] * 0.25], [tuy[0] + side[0] * s * 0.05, fy + 0.25, tuy[1] + side[1] * s * 0.05], 0.035, { color: 0x6a4a34, lod: 'mid' });
  }
  wb.rod('clay', [tuy[0] - fwd[0] * 0.15, fy + 0.25, tuy[1] - fwd[1] * 0.15], [F.x - fwd[0] * 0.45, fy + 0.3, F.z - fwd[1] * 0.45], 0.06, { r1: 0.05, color: 0x8a5a3a, lod: 'mid' });
  // a windbreak hurdle west of the furnace, a stack of new tuyeres and a basket of charcoal by it
  hurdlePanel(wb, [F.x - 1.9, F.z - 2.3], [F.x + 1.5, F.z - 2.6], 1.3, r, 'mid', 0.06);
  for (let i = 0; i < 5; i++) wb.add('clay', cylGeo(0.06, 0.07, 0.42, 8, 0.4), { x: F.x + 1.2 + (i % 3) * 0.13, y: fy + 0.06 + Math.floor(i / 3) * 0.12, z: F.z - 1.2, rz: Math.PI / 2 }, { color: mixc2(0xa86a44, 0x7a4a30, r()), lod: 'near' });
  basketOf(wb, F.x + 0.9, fy, F.z + 1.3, 1.0, r, 0x1a1612);
  basketOf(wb, F.x - 0.2, fy, F.z + 1.5, 0.9, r, 0x1a1612);
  // the slag heap: black glassy cakes and runs, broken furnace lining among them
  {
    const s = SLAG, sy = gy(s.x, s.z);
    wb.add('rock', heapGeo(s.r * 1.1, 0.55, s.r * 0.9, 11, 0.6), { x: s.x, y: sy - 0.05, z: s.z }, { color: C.slag });
    const list = [];
    for (let i = 0; i < 120 * (low ? 0.5 : 1); i++) { const a = r() * 6.3, d = Math.sqrt(r()), x = s.x + Math.cos(a) * d * s.r * 1.15, z = s.z + Math.sin(a) * d * s.r; list.push({ x, y: sy + (1 - d) * 0.5, z, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 1.1, color: r() < 0.15 ? 0x8a4a2e : mixc2(0x222020, 0x3a3634, r()) }); }
    scatter(wb, 'rock', lumpGeo(0.12, 4, { sy: 0.45, rough: 0.4 }), list, { lod: 'mid' });
  }
  // the ore heap: roasted ore, rust-red and green, and a basket of it
  {
    const o = ORE, oy = gy(o.x, o.z), list = [];
    wb.add('rock', heapGeo(1.0, 0.45, 0.8, 4, 0.5), { x: o.x, y: oy - 0.04, z: o.z }, { color: 0x6a5446 });
    for (let i = 0; i < 90 * (low ? 0.5 : 1); i++) { const a = r() * 6.3, d = Math.sqrt(r()), x = o.x + Math.cos(a) * d * 1.05, z = o.z + Math.sin(a) * d * 0.85; list.push({ x, y: oy + (1 - d * d) * 0.42, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 0.8, color: r() < 0.35 ? C.copper : r() < 0.5 ? 0x8a4a30 : 0x7a7064 }); }
    scatter(wb, 'rock', lumpGeo(0.07, 6, { rough: 0.45 }), list, { lod: 'near' });
    basketOf(wb, o.x + 1.3, oy, o.z + 0.6, 1.0, r, 0x5a6a52);
    // the crushing stone: a flat boulder with hammerstones on it
    wb.add('rock', flattenTop(lumpGeo(0.45, 21, { sx: 1.3, sy: 0.55, sz: 1.0, rough: 0.12, detail: 1 }), 0.12), { x: o.x - 0.6, y: oy + 0.1, z: o.z + 1.7 }, { color: 0x6a665e, lod: 'mid' });
    for (let i = 0; i < 3; i++) wb.add('rock', lumpGeo(0.07, i + 30, { sx: 1.3, rough: 0.15, detail: 1 }), { x: o.x - 0.6 + (i - 1) * 0.25, y: oy + 0.26, z: o.z + 1.6 + i * 0.07 }, { color: 0x7a746a, lod: 'near' });
  }
  // the charcoal: a heap by the smithy's corner where the carriers tip it, baskets waiting
  {
    const c = CHARCOAL, cy = gy(c.x, c.z), list = [];
    wb.add('rock', heapGeo(1.05, 0.55, 0.7, 13, 0.5), { x: c.x, y: cy - 0.04, z: c.z }, { color: 0x141210 });
    for (let i = 0; i < 140 * (low ? 0.5 : 1); i++) { const a = r() * 6.3, d = Math.sqrt(r()), x = c.x + Math.cos(a) * d * 1.1, z = c.z + Math.sin(a) * d * 0.75; list.push({ x, y: cy + (1 - d * d) * 0.5, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 0.9, color: mixc2(0x1a1816, 0x2e2a26, r()) }); }
    scatter(wb, 'rock', lumpGeo(0.06, 8, { rough: 0.4 }), list, { lod: 'near' });
    for (const [dx, dz] of [[1.5, 0.6], [-1.6, 0.4], [1.2, 1.4]]) basketOf(wb, c.x + dx, cy, c.z + dz, 0.95, r, 0x1a1612);
  }
  // the woodpile along the smithy's west wall: split logs stacked between stakes, a chopping block
  {
    const P = WOODPILE, logs = [];
    for (let row = 0; row < 6; row++) for (let z = P.z0 + 0.1; z < P.z1 - 0.1; z += 0.19 + r() * 0.04) {
      if (row === 5 && r() < 0.5) continue;
      logs.push({ x: P.x + (r() - 0.5) * 0.08, y: 0.1 + row * 0.2, z, rz: Math.PI / 2, ry: (r() - 0.5) * 0.1, s: 0.85 + r() * 0.3, color: mixc2(0x8a7a64, 0x6a5a48, r()) });
    }
    scatter(wb, T.bark, cylGeo(0.09, 0.1, 1.0, 7, 1.2), logs, { lod: 'mid' });
    for (const z of [P.z0, P.z1]) for (const dx of [-0.45, 0.45]) wb.rod('timber', [P.x + dx, -0.1, z], [P.x + dx, 1.35, z], 0.04, { color: 0x5a4632, lod: 'mid' });
    wb.add(T.bark, cylGeo(0.26, 0.28, 0.5, 10, 1.2), { x: P.x - 1.3, y: 0.25, z: P.z0 + 1.2 }, { color: 0x7a6a56, lod: 'mid' });
    wb.add('timber', cylGeo(0.255, 0.255, 0.02, 12, 1), { x: P.x - 1.3, y: 0.51, z: P.z0 + 1.2 }, { color: 0xa89070, lod: 'near' });
  }
  // the trough: a hollowed log of water by the door, for quenching and for the beasts
  {
    const t = TROUGH, f = localFrame(wb, t.x, t.z, t.ry, gy(t.x, t.z));
    f.add(T.bark, cylGeo(0.34, 0.34, 2.2, 12, 1.2), 0, 0.28, 0, { rz: Math.PI / 2, color: 0x6a5a48 });
    f.add('water', boxGeo(2.0, 0.02, 0.42, 1), 0, 0.5, 0, { color: 0x9a9480 });
    f.box('timber', 2.05, 0.04, 0.5, 0, 0.6, 0, { color: 0x4a3a2c, lod: 'near', ry: 0 });
  }
  // water jars and a store pot by the door, a broken crucible and nozzle on the ground
  for (const [x, z, s] of [[-7.2, -1.6, 1.0], [-7.0, -0.9, 0.85]]) wb.add('clay', latheGeo(bucketUrn(s), 16, 0.6), { x, y: 0, z, ry: r() * 6 }, { color: mixc2(0x8a6a4a, 0x6a4a34, r()), lod: 'near' });
  wb.add('clay', latheGeo([[0, 0], [0.04, 0], [0.065, 0.03], [0.07, 0.08], [0.064, 0.085], [0.055, 0.03], [0, 0.025]], 12, 0.4), { x: F.x + 1.6, y: fy + 0.01, z: F.z - 0.4, rx: 1.6 }, { color: 0x6a5244, lod: 'near' });
}

/** A Bronze Age bucket urn: a tall, flat-based coarse pot with a cordon below the rim. */
function bucketUrn(s = 1) {
  return [[0, 0], [0.13, 0], [0.15, 0.04], [0.19, 0.3], [0.2, 0.36], [0.215, 0.37], [0.205, 0.39], [0.21, 0.44], [0.2, 0.45], [0.18, 0.43]].map(([a, b]) => [a * s, b * s]);
}

// ── The roundhouses ────────────────────────────────────────────────────────────────────────────

function roundhouse(wb, gy, h, r, low, T, smokes, idx) {
  const y0 = gy(h.x, h.z), f = localFrame(wb, h.x, h.z, 0, y0);
  const R = h.r, H = h.h, doorW = 1.05, doorH = Math.min(H + 0.05, 1.75), half = (doorW / 2 + 0.06) / R;
  // the wall: daub over wattle, a little bellied, splashed at the foot; the doorway's gap facing the door's bearing
  const th0 = Math.PI / 2 - h.door; // three.js cylinders put theta = 0 on +z
  const wallCol = mixc2(C.daub, r() < 0.4 ? C.daubPale : C.daubDark, r() * 0.7);
  const wall = new THREE.CylinderGeometry(R, R + 0.04, H, low ? 24 : 40, 4, true, th0 + half, Math.PI * 2 - 2 * half);
  {
    const uv = wall.attributes.uv, p = wall.attributes.position;
    for (let i = 0; i < uv.count; i++) { uv.setXY(i, (uv.getX(i) * (Math.PI * 2 - 2 * half) * R) / 2.2, (p.getY(i) + H / 2) / 2.2); const k = 1 + 0.012 * Math.sin(p.getY(i) * 2.4) + 0.008 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 9 + idx); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    wall.computeVertexNormals();
  }
  f.add(T.daub, wall, 0, H / 2 - 0.08, 0, { color: wallCol, paint: daubWeather(y0, 0.55) });
  // the doorway: its jambs and lintel of split oak, a dark void within, a threshold stone, a hide hung back
  const dx = Math.cos(h.door), dz = Math.sin(h.door);
  const df = localFrame(wb, h.x + dx * R, h.z + dz * R, Math.PI / 2 - h.door, y0);
  for (const s of [-1, 1]) df.box('timber', 0.16, doorH + 0.1, 0.34, s * (doorW / 2 + 0.06), -0.1, -0.05, { color: 0x5e4a36 });
  df.box('timber', doorW + 0.5, 0.18, 0.36, 0, doorH, -0.05, { color: 0x5a4632 });
  df.box(T.daub, doorW + 0.1, doorH, 0.04, 0, 0, -0.42, { color: lin(0x0e0b08) });
  df.box(T.daub, doorW + 0.1, 0.04, 0.5, 0, doorH - 0.02, -0.2, { color: lin(0x120e0a) });
  df.box('rock', doorW + 0.3, 0.1, 0.5, 0, -0.02, 0.15, { color: 0x8a867a, lod: 'mid' });
  if (r() < 0.6) df.box('clay', 0.42, doorH - 0.15, 0.05, -doorW / 2 + 0.1, 0.1, 0.04, { color: C.leather, ry: 0.9, lod: 'mid' });
  // the porch: two posts, a lintel and a little gabled roof of thatch out over the door
  {
    const L = 1.55, wP = 1.1, yP = doorH + 0.42, ridge = yP + 0.75;
    for (const s of [-1, 1]) df.rod(T.bark, [s * 0.95, -0.2, L - 0.2], [s * 0.95, yP, L - 0.2], 0.1, { color: 0x6a5a48 });
    df.add('timber', boxGeo(2.2, 0.16, 0.16, 1), 0, yP, L - 0.2, { color: 0x5a4632 });
    for (const s of [-1, 1]) {
      const g = gridGeo(3, 3, (u, v) => [s * (0.05 + v * (wP + 0.25)), ridge - v * (ridge - yP + 0.12) + 0.03 * noise2(u * 4, v * 4 + s), -0.2 + u * (L + 0.25)], (u, v) => [u * 1.2, v * 0.9], s > 0);
      df.add(T.thatch, g, 0, 0, 0, { color: h.thatch === 'heather' ? C.heatherThatch : C.thatch, lod: 'mid' });
      const g2 = gridGeo(3, 1, (u, v) => [s * (0.05 + v * (wP + 0.25)), ridge - v * (ridge - yP + 0.12) - 0.2, -0.2 + u * (L + 0.25)], (u, v) => [u, v], s < 0);
      df.add(T.thatch, g2, 0, 0, 0, { color: lin(0x2a2218), lod: 'mid' });
    }
  }
  // the roof: a deep cone of thatch, its eaves low and well out from the wall
  const Re = R + 0.9, yE = H - 0.42, yA = yE + Re * (1.0 + (r() - 0.5) * 0.1);
  const thatchCol = h.thatch === 'reed' ? C.reedThatch : h.thatch === 'heather' ? C.heatherThatch : mixc2(C.thatch, C.thatchOld, r() * 0.6);
  const mossy = r();
  const porchTop = Math.min(H + 0.05, 1.75) + 0.42 + 0.75;
  coneRoof(f, T.thatch, Re, yE, yA, {
    thick: 0.45, seed: idx * 3.1, color: thatchCol, segs: low ? 28 : 44, rows: low ? 6 : 9,
    notch: [h.door, Math.atan(1.2 / R), (porchTop - 0.25 - yE) / (yA - yE)],
    paint: (x, y, z) => {
      const up = (y - y0 - yE) / (yA - yE), nside = z < h.z - 1 ? 1 : 0;
      const v = (0.78 + 0.28 * up) * (0.92 + 0.08 * noise2(x * 0.7, z * 0.7));
      // moss low on the north side, a smoky stain at the apex
      const m = nside * mossy * Math.max(0, 0.6 - up) * 0.6, s = Math.max(0, (up - 0.82) / 0.18) * 0.4;
      return [v * (1 - m * 0.25) * (1 - s), v * (1 + m * 0.15) * (1 - s), v * (1 - m * 0.4) * (1 - s)];
    },
  });
  // rope nets weighted with stones over the heather roofs, against the wind
  if (h.thatch === 'heather') for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, top = [0, yA - 0.1, 0], bot = [Math.cos(a) * (Re - 0.1), yE + 0.05, Math.sin(a) * (Re - 0.1)];
    f.rod('reed', top, bot, 0.025, { color: 0x6a5a40, lod: 'mid' });
    f.add('rock', lumpGeo(0.16, i + idx, { rough: 0.2 }), Math.cos(a) * (Re + 0.05), yE - 0.35, Math.sin(a) * (Re + 0.05), { color: 0x8a8478, lod: 'mid' });
    f.rod('reed', [Math.cos(a) * (Re - 0.1), yE + 0.05, Math.sin(a) * (Re - 0.1)], [Math.cos(a) * (Re + 0.05), yE - 0.25, Math.sin(a) * (Re + 0.05)], 0.02, { color: 0x6a5a40, lod: 'near' });
  }
  // the wall's footing of stones, round the wall but not across the door
  const st = [];
  footing(st, h.x, h.z, R, gy, r, [h.door, half + 0.12]);
  scatter(wb, 'rock', lumpGeo(0.13, idx + 3, { rough: 0.22, sy: 0.6, detail: 1 }), st, { lod: 'mid' });
  // round about: a woodpile against the wall, a saddle quern, pots, a drying hide on its frame, a loom
  const at = (a, d) => [h.x + Math.cos(h.door + a) * (R + d), h.z + Math.sin(h.door + a) * (R + d)];
  {
    // the woodpile: billets stacked against the wall on the side away from the weather
    const a0 = h.door + 1.6 + r() * 0.6, logs = [];
    for (let i = 0; i < 26; i++) {
      const a = a0 + (i % 9) * 0.11, row = Math.floor(i / 9), x = h.x + Math.cos(a) * (R + 0.35), z = h.z + Math.sin(a) * (R + 0.35);
      logs.push({ x, y: gy(x, z) + 0.12 + row * 0.2, z, ry: Math.PI / 2 - a, rz: Math.PI / 2, s: 0.8 + r() * 0.3, color: mixc2(0x8a7a64, 0x6a5a48, r()) });
    }
    scatter(wb, T.bark, cylGeo(0.09, 0.1, 0.9, 7, 1.2), logs, { lod: 'near' });
  }
  {
    // the saddle quern by the door, its rubber on it, a pot of grain
    const [qx, qz] = at(0.55, 1.7), qy = gy(qx, qz);
    wb.add('rock', flattenTop(lumpGeo(0.38, idx + 50, { sx: 1.4, sy: 0.45, sz: 0.8, rough: 0.1, detail: 1 }), 0.08), { x: qx, y: qy + 0.08, z: qz, ry: h.door }, { color: 0x8a8274, lod: 'near' });
    wb.add('rock', lumpGeo(0.11, idx + 51, { sx: 1.6, sy: 0.7, rough: 0.1, detail: 1 }), { x: qx, y: qy + 0.2, z: qz, ry: h.door + 1.4 }, { color: 0x7a7468, lod: 'near' });
    for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const [px, pz] = at(-0.5 - i * 0.16, 0.45 + r() * 0.3); wb.add('clay', latheGeo(bucketUrn(0.8 + r() * 0.5), 14, 0.6), { x: px, y: gy(px, pz) - 0.02, z: pz, ry: r() * 6 }, { color: mixc2(0x8a6448, 0x5e4434, r()), lod: 'near' }); }
  }
  if (r() < 0.6) {
    // a hide stretched to dry on a frame of poles
    const [hx, hz] = at(-1.1, 2.6 + r()), hy = gy(hx, hz), fa = h.door + 0.4;
    const hf = localFrame(wb, hx, hz, fa, hy);
    for (const s of [-1, 1]) hf.rod('timber', [s * 0.8, -0.1, 0], [s * 0.8, 1.7, 0], 0.035, { color: 0x6a5238, lod: 'near' });
    hf.rod('timber', [-0.95, 1.6, 0], [0.95, 1.6, 0], 0.03, { color: 0x6a5238, lod: 'near' });
    hf.rod('timber', [-0.95, 0.3, 0], [0.95, 0.3, 0], 0.03, { color: 0x6a5238, lod: 'near' });
    const hideC = mixc2(0xc8aa80, 0xb08a60, r()), hp = (u, v) => [(u - 0.5) * 1.3 * (0.75 + 0.25 * Math.sin(v * 3.1)), 0.38 + v * 1.15, 0.012 * Math.sin(u * 3 + v * 2)];
    for (const fl of [false, true]) hf.add(T.daub, gridGeo(4, 4, hp, (u, v) => [u * 0.6, v * 0.6], fl), 0, 0, 0, { color: fl ? mixc2(hideC, 0xd8c8a8, 0.4) : hideC, lod: 'near' });
  } else {
    // an upright loom against the porch, its warp weighted with clay loom weights, the cloth half-woven
    const [lx, lz] = at(0.75, 0.9), ly = gy(lx, lz), lf2 = localFrame(wb, lx, lz, Math.PI / 2 - h.door - 0.9, ly);
    for (const s of [-1, 1]) lf2.rod('timber', [s * 0.7, -0.1, 0], [s * 0.7, 1.95, 0.25], 0.04, { color: 0x6a5238, lod: 'near' });
    lf2.rod('timber', [-0.85, 1.85, 0.23], [0.85, 1.85, 0.23], 0.035, { color: 0x6a5238, lod: 'near' });
    const clothC = mixc2(0xb8a888, 0x8a6a4a, r());
    for (const fl of [false, true]) lf2.add('reed', gridGeo(3, 2, (u, v) => [(u - 0.5) * 1.3, 1.83 - v * 0.75, 0.22 - v * 0.08], (u, v) => [u * 2, v], fl), 0, 0, 0, { color: clothC, lod: 'near' });
    for (let i = 0; i < 8; i++) lf2.add('clay', cylGeo(0.045, 0.05, 0.11, 7, 0.3), (i / 7 - 0.5) * 1.2, 0.55 + (i % 2) * 0.05, 0.1, { color: 0x9a7456, lod: 'near' });
  }
  // nettles and docks round the back where the midden is, a heap of it
  const [mx, mz] = at(Math.PI - 0.4, 2.4);
  wb.add('rock', heapGeo(0.9, 0.35, 0.7, idx, 0.6), { x: mx, y: gy(mx, mz) - 0.05, z: mz }, { color: 0x3e3226, lod: 'mid' });
  const weeds = [];
  for (let i = 0; i < 14; i++) { const a = Math.PI - 1.2 + r() * 2.4, d = 0.6 + r() * 2.2, x = h.x + Math.cos(h.door + a) * (R + d), z = h.z + Math.sin(h.door + a) * (R + d); weeds.push({ x, y: gy(x, z) - 0.03, z, ry: r() * 3, s: 0.7 + r() * 0.6, color: lin(0xffffff, 0.85 + r() * 0.3) }); }
  scatter(wb, 'leaf', clumpGeo(0.9, 1.0, LEAF.nettle, 3, 0.4), weeds, { lod: 'mid' });
  // a thin smoke seeping out of the thatch at the top
  if (idx % 2 === 0 || idx === 3) smokes.push({ x: h.x, y: y0 + yA - 0.3, z: h.z, n: 7, rise: 7, size: [1.0, 3.2], rate: 0.05, k: 0.22, col: [0.7, 0.68, 0.64] });
}

function granary(wb, gy, r, T) {
  const g = GRANARY, y0 = gy(g.x, g.z), f = localFrame(wb, g.x, g.z, g.ry, y0), hw = g.w / 2, hd = g.d / 2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.rod(T.bark, [sx * (hw - 0.15), -0.2, sz * (hd - 0.15)], [sx * (hw - 0.15), 2.9, sz * (hd - 0.15)], 0.12, { color: 0x6a5a48 });
  f.box('timber', g.w, 0.14, g.d, 0, 1.15, 0, { color: 0x6a5238 });
  // the store's walls of wattle and daub on the platform, a little door
  for (const [w, d, x, z] of [[g.w - 0.1, 0.08, 0, -hd + 0.05], [g.w - 0.1, 0.08, 0, hd - 0.05], [0.08, g.d - 0.1, -hw + 0.05, 0], [0.08, g.d - 0.1, hw - 0.05, 0]]) f.box(T.daub, w, 1.3, d, x, 1.29, z, { color: C.daubPale });
  f.box('timber', 0.6, 0.8, 0.04, 0.3, 1.4, hd, { color: 0x4a3a2a });
  // its roof, a little pyramid of thatch
  const yE = 2.45, yA = 4.1, e = 0.45;
  const P = [[-hw - e, yE, -hd - e], [hw + e, yE, -hd - e], [hw + e, yE, hd + e], [-hw - e, yE, hd + e]], apex = [0, yA, 0];
  for (let i = 0; i < 4; i++) {
    const A = P[i], Bp = P[(i + 1) % 4];
    f.add(T.thatch, gridGeo(3, 3, (u, v) => { const b = [A[0] + (Bp[0] - A[0]) * u, A[1], A[2] + (Bp[2] - A[2]) * u]; return [b[0] + (apex[0] - b[0]) * v, b[1] + (apex[1] - b[1]) * v + 0.03 * Math.sin(u * 9), b[2] + (apex[2] - b[2]) * v]; }, (u, v) => [u * 2.4, (1 - v) * 1.6], false), 0, 0, 0, { color: C.thatch });
    f.add(T.thatch, gridGeo(3, 1, (u, v) => { const b = [A[0] + (Bp[0] - A[0]) * u, A[1] - 0.3, A[2] + (Bp[2] - A[2]) * u]; return [b[0] + (apex[0] - b[0]) * v, b[1] + (apex[1] - 0.3 - b[1]) * v, b[2] + (apex[2] - b[2]) * v]; }, (u, v) => [u, v], true), 0, 0, 0, { color: lin(0x2a2218) });
  }
  // a notched log for a ladder, leaning to the door
  f.rod(T.bark, [0.3, -0.05, hd + 1.1], [0.3, 1.3, hd + 0.08], 0.11, { color: 0x7a6a56, lod: 'mid' });
  void r;
}

// ── Pens and beasts ────────────────────────────────────────────────────────────────────────────

function pens(wb, gy, r, low, T) {
  wb._gy = gy;
  for (const p of PENS) {
    const [gx, gz] = p.gate;
    const sides = [[[p.x0, p.z0], [p.x1, p.z0]], [[p.x1, p.z0], [p.x1, p.z1]], [[p.x1, p.z1], [p.x0, p.z1]], [[p.x0, p.z1], [p.x0, p.z0]]];
    for (const [[ax, az], [bx, bz]] of sides) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.9);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, a = [ax + (bx - ax) * t0, az + (bz - az) * t0], b = [ax + (bx - ax) * t1, az + (bz - az) * t1];
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        if (Math.hypot(mx - gx, mz - gz) < 1.2) continue;
        hurdlePanel(wb, a, b, 1.05 + r() * 0.1, r, 'mid', (r() - 0.5) * 0.04);
      }
    }
    // the gate's hurdle swung open, tied to its post
    hurdlePanel(wb, [gx + (p.kind === 'pigs' ? -1 : -1.9), gz + (p.kind === 'pigs' ? -1.9 : -1)], [gx + (p.kind === 'pigs' ? 0 : -1.0), gz + (p.kind === 'pigs' ? -1.1 : 0)].map((v, i) => v + (i ? -0.1 : -0.1)), 1.0, r, 'mid');
  }
  // the cattle: small, short-horned, dark and red-brown, some grazing, one lying down
  const cp = PENS[0], coats = [0x3a2a1e, 0x6a3a22, 0x241e1a, 0x8a6a4a, 0x5a3420, 0x4a3426];
  for (let i = 0; i < 7; i++) {
    const x = cp.x0 + 2 + r() * (cp.x1 - cp.x0 - 4), z = cp.z0 + 2 + r() * (cp.z1 - cp.z0 - 4);
    wb.add('beast', cowGeo(coats[i % coats.length], r() < 0.45, i === 3), { x, y: gy(x, z), z, ry: r() * 6.3 }, { lod: 'mid' });
  }
  // a hay rack and a trough in the pen
  wb.add(T.bark, cylGeo(0.25, 0.25, 2.0, 10, 1.2), { x: cp.x1 - 1.6, y: gy(cp.x1 - 1.6, cp.z1 - 1.2) + 0.2, z: cp.z1 - 1.2, rz: Math.PI / 2 }, { color: 0x6a5a48, lod: 'mid' });
  wb.add('leaf', clumpGeo(1.6, 0.7, LEAF.meadow, 3, 0.2), { x: cp.x0 + 2.2, y: gy(cp.x0 + 2.2, cp.z0 + 1.5) - 0.05, z: cp.z0 + 1.5 }, { color: lin(0xd8c890, 1.1), lod: 'mid' });
  // the pigs: bristly, long-snouted, dark; their hut of poles and turf
  const pp = PENS[1];
  for (let i = 0; i < 5; i++) {
    const x = pp.x0 + 1 + r() * (pp.x1 - pp.x0 - 2), z = pp.z0 + 1.5 + r() * (pp.z1 - pp.z0 - 2.5);
    wb.add('beast', pigGeo(i % 2 ? 0x3a2e26 : 0x5a3e2a, i > 2), { x, y: gy(x, z), z, ry: r() * 6.3 }, { lod: 'mid' });
  }
  {
    const hx = pp.x1 - 1.4, hz = pp.z1 - 1.2, hy = gy(hx, hz), f = localFrame(wb, hx, hz, 0.1, hy);
    for (const s of [-1, 1]) f.add(T.thatch, gridGeo(3, 2, (u, v) => [(u - 0.5) * 2.0, 1.2 - v * 1.25, s * (0.05 + v * 0.95)], (u, v) => [u, v], s < 0), 0, 0, 0, { color: 0x5a5236, lod: 'mid' });
  }
  // the fold on the knoll: a few ewes penned, the rest grazing loose about it
  const fp = PENS[2], sheep = [];
  for (let i = 0; i < 3; i++) sheep.push([fp.x0 + 2 + r() * 6, fp.z0 + 2 + r() * 5]);
  for (let i = 0; i < (low ? 10 : 18); i++) { const a = r() * 6.3, d = 8 + r() * 18; sheep.push([84 + Math.cos(a) * d * 0.9, 4 + Math.sin(a) * d]); }
  for (const [i, [x, z]] of sheep.entries()) {
    if (x > 95 || z > 30 || z < -28) continue;
    wb.add('beast', sheepGeo(SHEEP_COATS[i % SHEEP_COATS.length], r() < 0.6), { x, y: gy(x, z), z, ry: r() * 6.3 }, { lod: 'mid' });
  }
}

const SHEEP_COATS = [0x6a5040, 0x3e3028, 0x8a7458, 0x5a4636, 0x9a8a6e, 0x4a3a2e];
/** Merge parts [geo, hex] into one geometry carrying its own vertex colours. */
function coloured(parts) {
  const list = parts.map(([g, hex]) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = lin(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
    return g;
  });
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const ell = (rx, ry, rz, x, y, z, seg = 10) => new THREE.SphereGeometry(1, seg, Math.max(5, seg / 2 | 0)).scale(rx, ry, rz).translate(x, y, z);
const leg = (r0, r1, len, x, y, z, rx = 0) => new THREE.CylinderGeometry(r1, r0, len, 6).translate(0, -len / 2, 0).rotateX(rx).translate(x, y, z);

/** A small Bronze Age cow (about 1.1 m at the withers), facing -z: grazing (head down) or lying. */
function cowGeo(coat, grazing, lying) {
  const dark = mixc2(coat, 0x000000, 0.35), pale = mixc2(coat, 0xd8c8b0, 0.35), drop = lying ? 0.52 : 0;
  const parts = [
    [ell(0.3, 0.34, 0.72, 0, 0.92 - drop, 0.05, 12), coat],
    [ell(0.27, 0.28, 0.3, 0, 0.98 - drop, -0.5), coat],
  ];
  const hy = grazing ? 0.42 - drop * 0.5 : 0.95 - drop * 0.3, hz = grazing ? -1.05 : -1.0;
  parts.push([new THREE.CylinderGeometry(0.15, 0.2, 0.55, 8).rotateX(grazing ? -0.9 : -1.3).translate(0, (hy + 0.95 - drop) / 2 + 0.05, -0.78), coat]);
  parts.push([ell(0.13, 0.15, 0.24, 0, hy, hz), coat]);
  parts.push([ell(0.1, 0.09, 0.09, 0, hy - 0.06, hz - 0.2), pale]);
  for (const s of [-1, 1]) {
    parts.push([new THREE.CylinderGeometry(0.018, 0.03, 0.2, 5).rotateZ(s * 1.0).translate(s * 0.13, hy + 0.12, hz + 0.08), 0xd8ccb0]);
    parts.push([ell(0.07, 0.03, 0.04, s * 0.15, hy + 0.05, hz + 0.12, 6), dark]);
  }
  if (!lying) for (const [x, z] of [[-0.16, -0.45], [0.16, -0.45], [-0.15, 0.5], [0.15, 0.5]]) parts.push([leg(0.07, 0.05, 0.72, x, 0.74, z), dark]);
  parts.push([leg(0.025, 0.015, 0.7, 0, 1.0 - drop, 0.76, 0.15), dark]);
  return coloured(parts);
}
/** A small, dark, horned sheep of the old breeds (about 0.55 m at the shoulder), facing -z. */
function sheepGeo(coat, grazing) {
  const dark = mixc2(coat, 0x1a1410, 0.5);
  const parts = [[ell(0.2, 0.22, 0.38, 0, 0.5, 0, 10), coat], [ell(0.17, 0.17, 0.16, 0, 0.55, -0.28, 8), coat]];
  const hy = grazing ? 0.2 : 0.62, hz = grazing ? -0.5 : -0.48;
  parts.push([new THREE.CylinderGeometry(0.07, 0.09, 0.28, 6).rotateX(grazing ? -0.6 : -1.1).translate(0, (hy + 0.55) / 2, -0.4), coat]);
  parts.push([ell(0.075, 0.085, 0.14, 0, hy, hz, 8), dark]);
  for (const s of [-1, 1]) parts.push([new THREE.TorusGeometry(0.05, 0.016, 4, 8, 4.5).rotateY(Math.PI / 2).translate(s * 0.07, hy + 0.06, hz + 0.05), 0x9a8a70]);
  for (const [x, z] of [[-0.09, -0.24], [0.09, -0.24], [-0.09, 0.24], [0.09, 0.24]]) parts.push([leg(0.028, 0.02, 0.38, x, 0.38, z), dark]);
  return coloured(parts);
}
/** A pig of the old long-legged, bristly kind, facing -z; lying in the mud if asked. */
function pigGeo(coat, lying) {
  const dark = mixc2(coat, 0x000000, 0.4), drop = lying ? 0.3 : 0;
  const parts = [[ell(0.22, 0.25, 0.5, 0, 0.48 - drop, 0, 10), coat], [ell(0.16, 0.12, 0.05, 0, 0.66 - drop, 0.05, 8), dark]];
  parts.push([new THREE.ConeGeometry(0.15, 0.38, 8).rotateX(-Math.PI / 2 - 0.25).translate(0, 0.44 - drop, -0.62), coat]);
  parts.push([ell(0.05, 0.045, 0.03, 0, 0.36 - drop, -0.82, 6), 0x5a4a44]);
  for (const s of [-1, 1]) parts.push([new THREE.ConeGeometry(0.05, 0.1, 4).rotateX(-0.4).translate(s * 0.09, 0.6 - drop, -0.48), dark]);
  if (!lying) for (const [x, z] of [[-0.1, -0.3], [0.1, -0.3], [-0.1, 0.3], [0.1, 0.3]]) parts.push([leg(0.035, 0.028, 0.34, x, 0.32, z), dark]);
  return coloured(parts);
}
/** A herding dog, lean and brown, facing -z. */
function dogGeo() {
  const c = 0x6a4a30, d = 0x3a281c;
  const parts = [[ell(0.12, 0.14, 0.32, 0, 0.42, 0, 8), c], [ell(0.08, 0.08, 0.12, 0, 0.55, -0.36, 8), c], [new THREE.ConeGeometry(0.045, 0.14, 6).rotateX(-Math.PI / 2).translate(0, 0.53, -0.5), d]];
  for (const s of [-1, 1]) parts.push([new THREE.ConeGeometry(0.03, 0.08, 4).translate(s * 0.05, 0.64, -0.33), d]);
  for (const [x, z] of [[-0.06, -0.2], [0.06, -0.2], [-0.06, 0.2], [0.06, 0.2]]) parts.push([leg(0.022, 0.016, 0.34, x, 0.34, z), d]);
  parts.push([leg(0.02, 0.01, 0.3, 0, 0.48, 0.3, -0.9), c]);
  return coloured(parts);
}

/**
 * The sheep that go before the herdsman round the knoll, and his dog: one instanced mesh, moved each
 * frame along HERD at his pace, ahead of him, each a little to one side, nodding as they walk.
 */
function flockMesh(G, low) {
  const group = new THREE.Group();
  group.name = 'smithy-flock';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const geo = sheepGeo(0xffffff, false), n = low ? 5 : 8;
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const dogG = dogGeo(), dog = new THREE.Mesh(dogG, mat);
  dog.castShadow = true;
  group.add(mesh, dog);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) { const c = lin(SHEEP_COATS[i % SHEEP_COATS.length]); mesh.setColorAt(i, col.setRGB(c[0], c[1], c[2])); }
  // the path's length, for walking round it
  const pts = [...HERD, HERD[0]], run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const Ltot = run[run.length - 1];
  const along = (d) => {
    const s = ((d % Ltot) + Ltot) % Ltot;
    let i = 1;
    while (i < run.length - 1 && run[i] < s) i++;
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], t = (s - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(-(bx - ax), -(bz - az)) };
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const off = Array.from({ length: n }, (_, i) => ({ ahead: 3.5 + i * 1.3 + (i % 3) * 0.6, side: Math.sin(i * 2.3) * 1.8, ph: i * 1.7 }));
  function update(t, camera) {
    const base = 0.55 * t;
    const far = camera ? Math.hypot(camera.position.x - 80, camera.position.z) > 170 : false;
    group.visible = !far;
    off.forEach((o, i) => {
      // they stop to crop the grass now and then, and catch up
      const graze = Math.max(0, Math.sin(t * 0.31 + o.ph)) * 1.6;
      const a = along(base + o.ahead - graze), x = a.x + Math.cos(a.yaw) * o.side, z = a.z - Math.sin(a.yaw) * o.side;
      P.set(x, G.heightAt(x, z) + Math.abs(Math.sin(t * 5 + o.ph)) * 0.03, z);
      Q.setFromAxisAngle(UP, a.yaw + Math.sin(t * 0.7 + o.ph) * 0.25);
      mesh.setMatrixAt(i, M.compose(P, Q, S));
    });
    mesh.instanceMatrix.needsUpdate = true;
    const dA = along(base - 2.5), dx = dA.x + Math.cos(dA.yaw) * 2.2, dz = dA.z - Math.sin(dA.yaw) * 2.2;
    dog.position.set(dx, G.heightAt(dx, dz), dz);
    dog.rotation.set(0, dA.yaw, 0);
  }
  update(0, null);
  return { group, update, dispose() { geo.dispose(); dogG.dispose(); mat.dispose(); } };
}

// ── Fields and gardens ─────────────────────────────────────────────────────────────────────────

function fields(wb, gy, r, low, k, T) {
  wb._gy = gy;
  const L = { barley: [], wheat: [], stubble: [], grass: [], green: [], flax: [] }, stooks = [];
  for (const f of FIELDS) {
    const area = (f.x1 - f.x0) * (f.z1 - f.z0);
    const per = { barley: 1.15, wheat: 1.15, stubble: 0.7, fallow: 0.3 }[f.crop] * k;
    const cut = f.reaped !== undefined ? f.x0 + (f.x1 - f.x0) * f.reaped : null;
    for (let i = 0, n = Math.round(area * per); i < n; i++) {
      const x = f.x0 + 0.8 + r() * (f.x1 - f.x0 - 1.6), z = f.z0 + 0.8 + r() * (f.z1 - f.z0 - 1.6), y = gy(x, z) - 0.03;
      const kind = f.crop === 'fallow' ? (r() < 0.6 ? 'grass' : 'green') : f.crop === 'stubble' || (cut !== null && x < cut) ? 'stubble' : f.crop;
      const tall = kind === 'barley' ? 0.9 + r() * 0.25 : kind === 'wheat' ? 1.05 + r() * 0.25 : kind === 'stubble' ? 0.45 + r() * 0.15 : 0.45 + r() * 0.3;
      L[kind].push({ x, y, z, ry: r() * 3, sx: 1.1 + r() * 0.3, sy: tall, sz: 1.1 + r() * 0.3, color: lin(0xffffff, 0.86 + r() * 0.26) });
    }
    // stooks of sheaves on the reaped ground, eight to a stook, leaning together to dry
    if (f.crop === 'stubble' || (cut !== null && cut > f.x0 + 2)) {
      const x1 = cut ?? f.x1;
      for (let i = 0; i < (x1 - f.x0) * (f.z1 - f.z0) * 0.014 * k; i++) {
        const x = f.x0 + 2 + r() * (x1 - f.x0 - 4), z = f.z0 + 2 + r() * (f.z1 - f.z0 - 4), y = gy(x, z), a0 = r() * 6;
        for (let j = 0; j < 6; j++) { const a = a0 + j * 1.05; stooks.push({ x: x + Math.cos(a) * 0.18, y, z: z + Math.sin(a) * 0.18, ry: -a, rz: 0.22, s: 0.95 + r() * 0.15, color: mixc2(0xfff0c8, 0xe0c898, r()) }); }
      }
    }
    // the bank along its downhill edge (the lynchet, worlds/smithy.js FIELD_BANKS): a thorn hedge on
    // some, a stake fence on others, open where a track or the harvest's reading spot crosses it
    const bank = FIELD_BANKS[FIELDS.indexOf(f)];
    const onBank = (x, gap) => bank.runs.some(([xa, xb]) => x >= xa && x <= xb) && !bank.gaps.some((g) => Math.abs(x - g) < gap);
    if (r() < 0.55) {
      const list = [];
      for (let x = f.x0 - 1; x < f.x1 + 1; x += 1.3 + r() * 0.6) {
        const z = bank.z + (r() - 0.5) * 0.6, bush = { x, y: gy(x, z) - 0.1, z, ry: r() * 3, sx: 1.4 + r() * 0.6, sy: 1.1 + r() * 0.9, sz: 1.2, color: lin(0xffffff, 0.8 + r() * 0.3) };
        if (onBank(x, 3)) list.push(bush);
      }
      if (list.length) scatter(wb, 'leaf', clumpGeo(1.6, 1.4, LEAF.brush, 3, 0.25), list, { lod: 'mid' });
    } else {
      const z = bank.z - bank.out * 0.2;
      for (let x = f.x0; x < f.x1; x += 2.4) if (onBank(x, 1.4)) wb.rod('timber', [x, gy(x, z) - 0.2, z], [x, gy(x, z) + 1.0, z], 0.04, { color: 0x6a5642, lod: 'mid' });
      // the rail, post to post, broken at the gaps and where the bank stops
      for (const [xa, xb] of bank.runs) {
        const cuts = [Math.max(xa, f.x0), ...bank.gaps.filter((g) => g > xa && g < xb).flatMap((g) => [g - 1.4, g + 1.4]), Math.min(xb, f.x1)];
        for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 1) wb.rod('timber', [cuts[i], gy(cuts[i], z) + 0.85, z], [cuts[i + 1], gy(cuts[i + 1], z) + 0.85, z], 0.03, { color: 0x6a5642, lod: 'mid' });
      }
    }
  }
  for (const g of GARDENS) {
    const n = Math.round((g.x1 - g.x0) * (g.z1 - g.z0) * 2.4 * k), key = g.crop === 'flax' ? 'flax' : 'green';
    for (let i = 0; i < n; i++) {
      // in rows
      const row = Math.floor(r() * Math.floor((g.z1 - g.z0) / 0.6)), x = g.x0 + 0.4 + r() * (g.x1 - g.x0 - 0.8), z = g.z0 + 0.4 + row * 0.6 + (r() - 0.5) * 0.1;
      L[key].push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.6, sy: g.crop === 'beans' ? 0.6 + r() * 0.2 : 0.5 + r() * 0.3, sz: 0.6, color: lin(0xffffff, 0.85 + r() * 0.25) });
    }
    // its hurdle fence against the pigs and the deer
    const P = [[g.x0, g.z0], [g.x1, g.z0], [g.x1, g.z1], [g.x0, g.z1], [g.x0, g.z0]];
    for (let i = 0; i < 4; i++) { if (i === 1) continue; hurdlePanel(wb, P[i], P[i + 1], 0.9, r, 'mid'); }
  }
  for (const [kind, list] of Object.entries(L)) scatter(wb, 'crop', clumpGeo(1, 1, CROP[kind], 3, kind === 'stubble' ? 0.15 : 1), list, { lod: 'mid' });
  scatter(wb, 'crop', clumpGeo(0.38, 0.9, CROP.wheat, 2, 0.15), stooks.map((q) => ({ ...q, s: undefined, sx: q.s, sy: q.s, sz: q.s })), { lod: 'mid' });
  void T;
}

// ── The crag and the clamp ─────────────────────────────────────────────────────────────────────

function crag(wb, gy, r, low, T, smokes) {
  const Cr = CRAG, cut = Cr.cut, base = CRAG_FLOOR - 0.6;
  // the crag: grey dolomite in beds, blocks fallen from it, stained green where the copper ore runs
  const ore = (x, y, z) => {
    // beds of paler and darker stone, rain-streaks down the face, green where the ore runs (and
    // stains the rock below it), black with soot round the open cut and the fire-setting
    const rel = y - base, bedK = 0.86 + 0.14 * Math.sin(rel * 8.05 + 0.5) * Math.sin(rel * 2.3 + x * 0.05);
    const streak = 1 - 0.12 * Math.max(0, Math.sin(x * 3.7 + Math.sin(x * 0.9) * 2)) ** 3;
    const vein = Math.max(0, Math.sin(x * 0.55 + rel * 0.9) * Math.sin(x * 0.21 - rel * 0.35 + 1.3));
    const green = vein > 0.6 && Math.sin(x * 5.3 + rel * 0.3) > 0.1 ? Math.min(0.7, (vein - 0.6) * 2.6) * (rel < 6 ? 1 : 0.3) : 0;
    const sc = x > cut.x0 - 1.8 && x < cut.x1 + 1.8 && z < Cr.z + 0.5 ? 0.42 + 0.25 * Math.min(1, rel / 7) : 1;
    const fs = Math.max(0, 1 - Math.hypot(x - (cut.x1 + 5.5), (rel - 1.5) * 0.7) / 3.5);
    const k = bedK * streak * sc * (1 - 0.55 * fs);
    return [k * (1 - green * 0.5), k * (1 + green * 0.18), k * (1 - green * 0.28)];
  };
  // The crag as one cliff: its south face in beds of dolomite, each a little undercut so a line of
  // shadow runs under it, battered back as it rises; the open cut let into it, sheer-sided; its top
  // sloping back into the hill under a skin of turf. One grid for the face, one for the top.
  const xa = Cr.x0 - 5, xb = Cr.x1 + 5, ecut = 0.45;
  const hTop = (x) => { const end = Math.min(1, (x - xa) / 7, (xb - x) / 7); return Math.max(0, end) ** 0.7 * (6.2 + 1.1 * Math.sin(x * 0.43 + 1) + 0.6 * Math.sin(x * 1.3) + 0.5 * (Math.sin(x * 2.9) > 0.3 ? 1 : 0)); };
  const inCut = (x) => Math.min(1, Math.max(0, Math.min(x - cut.x0, cut.x1 - x) / ecut + 0.5));
  const front = (x) => Cr.z - 1.1 + 0.5 * Math.sin(x * 0.37) + 0.3 * Math.sin(x * 1.1 + 2) - inCut(x) * (cut.depth - 0.6);
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const faceAt = (x, y) => {
    // beds of uneven thickness, warping and dipping gently along the face; each bed weathered to its
    // own depth (the harder standing proud, the softer worn back), its edges rounded; joints of
    // irregular spacing breaking it into blocks, a few fallen back; buttresses and gullies the height
    // of the face; the face leaning back as it rises, more in some places than others
    const rel = y - base, relW = rel + 0.32 * Math.sin(rel * 1.7 + x * 0.02);
    const t = relW / 1.05 + 0.3 * Math.sin(x * 0.085 + 0.4) + 0.18 * Math.sin(x * 0.031 + 2.2), layer = Math.floor(t), k = t - layer;
    const bed = -0.25 * hash(layer, 7.3), round = 1 - (2 * k - 1) ** 4;
    const w = 1.6 + 2.2 * hash(layer, 3.1), cell = Math.floor(x / w + hash(layer, 5.9) * 3), fallen = hash(cell, layer) > 0.78 ? 0.22 * hash(layer, cell) : 0;
    // (everything set back from the front, never ahead of it: the collision's face stands there)
    const relief = -0.3 * (1 + Math.sin(x * 0.19 + 0.7) * Math.sin(x * 0.07 + 2.1)) - 0.1 * (1 + Math.sin(x * 0.53 + 1.3));
    const lean = 0.09 + 0.05 * Math.sin(x * 0.05 + 1.0);
    return front(x) + relief + bed * round - 0.1 * (1 - round) - fallen * round - lean * rel - 0.06 * noise2(x * 0.8, y * 1.1);
  };
  {
    const nu = low ? 80 : 150, nv = low ? 22 : 40;
    const g = gridGeo(nu, nv, (u, v) => { const x = xa + (xb - xa) * u, y = base + (hTop(x) + 0.6) * v; return [x + 0.15 * noise2(y, x), y, faceAt(x, y)]; }, (u, v) => [u * (xb - xa) / 1.5, v * 7 / 1.5], true);
    const gf = g.toNonIndexed(); g.dispose(); gf.computeVertexNormals(); // faceted, as broken rock is
    wb.add('rock', gf, {}, { color: 0x8c887e, paint: ore });
    const top = gridGeo(Math.round(nu / 2), 6, (u, v) => {
      const x = xa + (xb - xa) * u, y0 = base + hTop(x) + 0.6, z0 = faceAt(x, y0), z = z0 - v * 11, gyb = gy(x, z) + 0.1;
      return [x, y0 + (gyb - y0) * (v ** 1.6) + 0.25 * noise2(x * 0.5, z * 0.5) * (1 - v), z];
    }, (u, v) => [u * (xb - xa) / 1.5, v * 11 / 1.5], true);
    wb.add('rock', top, {}, { color: 0x7e7c68, paint: (x, y, z) => { const n = 0.85 + 0.15 * noise2(x * 0.4, z * 0.4); return [0.9 * n, 0.98 * n, 0.78 * n]; } });
  }
  // blocks fallen from the face, lying at its foot
  for (let i = 0; i < 16; i++) {
    const x = xa + 6 + r() * (xb - xa - 12);
    if (x > cut.x0 - 1 && x < cut.x1 + 1) continue;
    const z = front(x) + 0.6 + r() * 2.2, sz = 0.35 + r() * 0.7;
    wb.add('rock', lumpGeo(1, i + 90, { detail: 1, sx: 1.3 * sz, sy: 0.8 * sz, sz: 1.0 * sz, rough: 0.2 }), { x, y: gy(x, z) + 0.2 * sz, z, ry: r() * 3 }, { color: mixc2(0x8a867c, 0x6e6a62, r()), paint: ore, lod: 'mid' });
  }
  // the broken rock on the cut's floor and over the spoil heaps, green-flecked
  const rubble = [], chips = [];
  for (let i = 0; i < 2600 * (low ? 0.4 : 1); i++) {
    let x, z;
    if (i % 6 === 0) { x = cut.x0 + 0.3 + r() * (cut.x1 - cut.x0 - 0.6); z = Cr.z - r() * (cut.depth - 1); }
    else if (i % 6 === 1) { x = Cr.x0 + r() * (Cr.x1 - Cr.x0); z = front(x) + 0.4 + r() * 3.5; }
    else { const sp = SPOIL[Math.floor(r() * SPOIL.length)], a = r() * 6.3, d = Math.sqrt(r()) * (sp.r + 0.8); x = sp.x + Math.cos(a) * d; z = sp.z + Math.sin(a) * d; }
    const q = { x, y: gy(x, z) + 0.01, z, rx: r() * 3, ry: r() * 3, s: 0.45 + r() * r() * 1.6, color: r() < 0.07 ? 0x5e7a62 : mixc2(0x5e5a52, 0x8a867c, r()) };
    (r() < 0.12 ? rubble : chips).push(q);
  }
  scatter(wb, 'rock', lumpGeo(0.14, 17, { rough: 0.3, detail: 1, sy: 0.6 }), rubble, { lod: 'mid' });
  scatter(wb, 'rock', lumpGeo(0.08, 19, { rough: 0.35, sy: 0.55 }), chips, { lod: 'mid' });
  // fire-setting against the east face: a stack of brushwood burning, the face cracking above it
  const fx = cut.x1 + 5.5, fz = Cr.z - 0.6, fy = gy(fx, fz);
  wb.add('ember', fxBy(heapGeo(0.9, 0.35, 0.6, 21, 0.5), (x, y) => 0.5 + y), { x: fx, y: fy, z: fz }, { color: [1, 1, 1] });
  for (let i = 0; i < 12; i++) { const a = r() * 3.1; wb.rod(T.bark, [fx + Math.cos(a) * 0.9, fy + 0.05, fz + Math.sin(a) * 0.5 + 0.2], [fx + (r() - 0.5) * 0.4, fy + 0.6 + r() * 0.3, fz - 0.2], 0.04, { color: 0x2a2018, lod: 'mid' }); }
  smokes.push({ x: fx, y: fy + 0.8, z: fz, n: 16, rise: 12, size: [0.7, 4.5], rate: 0.07, k: 0.5, col: [0.66, 0.64, 0.62] });
  // brushwood stacked for the next firing, and the miners' tools: stone mauls, antler picks, baskets of ore, a notched-log ladder
  for (let i = 0; i < 18; i++) { const x = cut.x0 - 4 + r() * 2, z = Cr.z + 1.5 + r() * 1.5; wb.rod(T.bark, [x, gy(x, z) + 0.1, z], [x + 1.6 + r(), gy(x, z) + 0.2 + r() * 0.4, z + (r() - 0.5) * 0.8], 0.035, { color: 0x5a4a3a, lod: 'mid' }); }
  for (let i = 0; i < 9; i++) {
    const x = cut.x0 + 0.5 + r() * (cut.x1 - cut.x0 - 1), z = Cr.z - 0.5 - r() * 2.5, y = gy(x, z);
    if (i < 5) wb.add('rock', lumpGeo(0.1, i + 60, { sx: 1.5, sy: 0.9, rough: 0.12, detail: 1 }), { x, y: y + 0.08, z, ry: r() * 6 }, { color: 0x7a7468, lod: 'near' });
    else wb.rod('clay', [x, y + 0.04, z], [x + 0.5, y + 0.08, z + 0.2], 0.022, { r1: 0.012, color: 0xc8b89a, lod: 'near' });
  }
  for (let i = 0; i < 4; i++) basketOf(wb, cut.x0 - 1.2 + i * 0.7, gy(cut.x0 - 1.2 + i * 0.7, Cr.z + 3.2), Cr.z + 3.2 + (i % 2) * 0.4, 1.0, r, i % 2 ? 0x5a7a62 : 0x6a7a66);
  wb.rod(T.bark, [cut.x1 - 0.6, gy(cut.x1 - 0.6, Cr.z - 3) - 0.1, Cr.z - 3], [cut.x1 - 0.5, base + 3.4, Cr.z - 4.8], 0.12, { color: 0x6a5a48, lod: 'mid' });
  // the anvil stones the women break the ore on
  // (in front of each woman's knees, on the level floor; a heap of broken ore beside it)
  for (const c of ORE_CRUSHERS) {
    const { x, z } = anvilOf(c), sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw); // (sx, sz): to her right
    wb.add('rock', flattenTop(lumpGeo(0.36, x * 3, { sx: 1.2, sy: 0.45, rough: 0.1, detail: 1 }), 0.1), { x, y: gy(x, z) + 0.04, z, ry: c.yaw }, { color: 0x8a867c, lod: 'mid' });
    wb.add('rock', lumpGeo(0.1, x * 5, { sx: 1.3, sy: 0.8, rough: 0.12, detail: 1 }), { x: x + sx * 0.12, y: gy(x, z) + 0.2, z: z + sz * 0.12 }, { color: 0x6e6a60, lod: 'near' }); // the hammerstone, a beach cobble
    const hx = x + sx * 0.75, hz = z + sz * 0.75;
    wb.add('rock', heapGeo(0.32, 0.14, 0.32, Math.round(x), 0.5), { x: hx, y: gy(hx, hz), z: hz }, { color: 0x5e7a62, lod: 'mid' });
  }
}

function clamp(wb, gy, r, T, smokes) {
  const c = CLAMP, y = gy(c.x, c.z);
  // the clamp: a dome of stacked wood under turf and earth, its vents smoking; cordwood stacked by it
  wb.add(T.turf, heapGeo(c.r * 0.98, 0.25, c.r * 0.98, 5, 2), { x: c.x, y: y - 0.12, z: c.z }, { color: tintFor(0x3a3424, BASES['smithy-turf']) });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.4, d = c.r * 0.45; smokes.push({ x: c.x + Math.cos(a) * d, y: y + 0.3, z: c.z + Math.sin(a) * d, n: 6, rise: 7, size: [0.6, 3.4], rate: 0.055, k: 0.22, col: [0.74, 0.76, 0.78] }); }
  smokes.push({ x: c.x, y: y + 0.8, z: c.z, n: 10, rise: 12, size: [0.9, 4.6], rate: 0.045, k: 0.32, col: [0.76, 0.78, 0.8] });
  const f = localFrame(wb, c.x + 5.2, c.z + 1.5, 0.4, gy(c.x + 5.2, c.z + 1.5)), logs = [];
  for (let row = 0; row < 6; row++) for (let i = 0; i < 14; i++) {
    if (row === 5 && r() < 0.4) continue;
    const [x, z] = f.toWorld(-1.5 + i * 0.22 + (r() - 0.5) * 0.04, 0);
    logs.push({ x, y: f.y0 + 0.1 + row * 0.2, z, ry: 0.4 + Math.PI / 2, rz: Math.PI / 2, s: 0.9 + r() * 0.2, color: mixc2(0x8a7a64, 0x6a5a48, r()) });
  }
  scatter(wb, T.bark, cylGeo(0.09, 0.1, 1.2, 7, 1.2), logs, { lod: 'mid' });
  // the burners' shelter: a bender of bent poles under turves and bracken
  const sx = c.x - 6, sz = c.z + 2.5, sy = gy(sx, sz);
  wb.add(T.turf, latheGeo([[0, 0], [1.2, 0], [1.15, 0.5], [0.85, 1.05], [0.4, 1.35], [0, 1.42]], 14, 2), { x: sx, y: sy - 0.05, z: sz, sx: 1.0, sz: 0.8 }, { color: tintFor(0x5a5a34, BASES['smithy-turf']), lod: 'mid' });
  wb.box(T.daub, 0.7, 0.9, 0.04, sx + 0.9, sy, sz + 0.3, { color: lin(0x0e0b08), ry: 1.2, lod: 'mid' });
}

// ── Trees and the wood ─────────────────────────────────────────────────────────────────────────

const KINDS = {
  oak: { h: 3.4, r: 0.36, limbs: 5, cy: 2.6, cr: 4.1, ch: 2.6, n: 24, w: [2.6, 3.8], reg: 'oak', leaf: 0x6a7a3a, bark: 0x6e6252 },
  ash: { h: 5.0, r: 0.28, limbs: 4, cy: 2.6, cr: 3.3, ch: 2.8, n: 19, w: [2.2, 3.2], reg: 'ash', leaf: 0x7e8c48, bark: 0x8a8476 },
  alder: { h: 4.0, r: 0.25, limbs: 6, cy: 2.4, cr: 2.3, ch: 3.8, n: 18, w: [1.9, 2.7], reg: 'oak', leaf: 0x4e5e30, bark: 0x5a5248 },
  birch: { h: 4.6, r: 0.16, limbs: 5, cy: 1.8, cr: 1.9, ch: 3.4, n: 24, w: [1.6, 2.4], reg: 'birch', leaf: 0x8a9a48, bark: 0xd8d2c4 },
  willow: { h: 2.0, r: 0.42, limbs: 0, cy: 2.2, cr: 2.4, ch: 1.8, n: 16, w: [1.8, 2.6], reg: 'willow', leaf: 0x9aa47a, bark: 0x6a6052 },
};
/** One tree, its own: a trunk with a little lean and a root flare, limbs, a crown of leafy clumps darker within. All in one band, so nothing floats. */
function tree(wb, x, y, z, kind, s, r, low, lod = 'far') {
  const K = KINDS[kind], h = K.h * s, rad = K.r * s, seg = low ? 6 : 9;
  const la = r() * 6.3, lean = 0.08 + r() * 0.12;
  const mid = [x + Math.cos(la) * lean * h * 0.3, y + h * 0.55, z + Math.sin(la) * lean * h * 0.3], top = [x + Math.cos(la) * lean * h, y + h, z + Math.sin(la) * lean * h];
  const barkC = mixc2(K.bark, 0x4a4238, r() * 0.4);
  limb(wb, [x, y - 0.4, z], mid, rad, rad * 0.84, seg, { color: barkC, lod });
  limb(wb, mid, top, rad * 0.84, rad * (kind === 'willow' ? 1.1 : 0.62), seg, { color: barkC, lod });
  wb.add('smithy-bark', cylGeo(rad * 0.95, rad * 1.55, 0.55, seg, 1.2, true), { x, y: y + 0.18, z }, { color: mixc2(barkC, 0x3a3428, 0.3), lod });
  if (kind === 'birch') for (let i = 0; i < 6; i++) { const t = 0.15 + r() * 0.7; wb.add('smithy-bark', cylGeo(rad * 1.02, rad * 1.02, 0.08, seg, 1.2, true), { x: x + (top[0] - x) * t, y: y + h * t, z: z + (top[2] - z) * t }, { color: 0x2a2622, lod: lod === 'far' ? 'mid' : lod }); }
  const tips = [];
  if (kind === 'willow') {
    // a pollard: a crown of straight shoots from the cut head
    for (let i = 0; i < (low ? 8 : 14); i++) { const a = r() * 6.3, L = 2.2 + r() * 1.8, tip = [top[0] + Math.cos(a) * L * 0.45, top[1] + L, top[2] + Math.sin(a) * L * 0.45]; limb(wb, top, tip, 0.035 * s + 0.02, 0.012, 3, { color: 0x8a6a44, lod }); tips.push(tip); }
  } else for (let i = 0; i < K.limbs; i++) {
    const a = (i / K.limbs) * 6.28 + r() * 0.7, L = K.cr * s * (0.55 + r() * 0.35), from = [x + (top[0] - x) * (0.75 + r() * 0.25), y + h * (0.8 + r() * 0.2), z + (top[2] - z) * (0.8 + r() * 0.2)];
    const tip = [from[0] + Math.cos(a) * L, y + h + K.cy * s * (0.6 + r() * 0.7), from[2] + Math.sin(a) * L];
    limb(wb, from, tip, rad * 0.42, rad * 0.14, low ? 4 : 5, { color: barkC, lod });
    tips.push(tip);
  }
  const n = Math.round(K.n * (low ? 0.5 : 1)), cyc = y + h + K.cy * s, reg = LEAF[K.reg];
  for (let i = 0; i < n; i++) {
    let cx, cyy, cz;
    if (i < tips.length * 3 && tips.length) { const t = tips[i % tips.length]; cx = t[0] + (r() - 0.5) * 1.6 * s; cyy = t[1] + (r() - 0.4) * 1.2 * s; cz = t[2] + (r() - 0.5) * 1.6 * s; }
    else {
      const a = r() * 6.3, d = Math.sqrt(r()), e = (r() * 2 - 1);
      const taper = kind === 'alder' ? 1 - (e + 1) * 0.35 : 1;
      cx = top[0] + Math.cos(a) * d * K.cr * s * taper; cz = top[2] + Math.sin(a) * d * K.cr * s * taper; cyy = cyc + e * K.ch * s * 0.75;
    }
    const w = (K.w[0] + r() * (K.w[1] - K.w[0])) * s, under = Math.min(1, Math.max(0, (cyy - (cyc - K.ch * s * 0.6)) / (K.ch * s * 1.4)));
    const shadeK = 0.62 + 0.5 * under;
    wb.add('leaf', crownClump(w, w * 0.85, reg), { x: cx, y: cyy - w * 0.42, z: cz, ry: r() * 3, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 }, { color: lin(mixc2(K.leaf, 0x8a8a50, r() * 0.25), shadeK * 1.5), lod });
  }
}

/** A limb or trunk from a to b, tapering from r0 to r1: an open cylinder (no caps to draw). */
function limb(wb, a, b, r0, r1, seg, opt) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  const g = cylGeo(r1, r0, len, seg, 1.2, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return wb.add('smithy-bark', g, {}, opt);
}
/** A leafy clump of a tree's crown: three crossed quads, one segment each (the breeze moves their tops). */
const crownCache = new Map();
function crownClump(w, h, reg) {
  const key = reg.join(',');
  if (!crownCache.has(key)) crownCache.set(key, clumpGeoFlat(reg));
  return crownCache.get(key).clone().scale(w, h, w);
}
function clumpGeoFlat(reg) {
  const list = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0).rotateY((k / 3) * Math.PI);
    atlasUV(g, reg);
    fxBy(g, (x, y) => y * 0.35);
    list.push(g.toNonIndexed());
  }
  return mergeAll(list);
}

/** A hazel coppice stool: a fan of straight stems, leafy at the top. */
function hazel(wb, x, y, z, s, r, lod = 'mid') {
  for (let i = 0; i < 7; i++) {
    const a = r() * 6.3, L = (2.6 + r() * 1.6) * s, tip = [x + Math.cos(a) * L * 0.35, y + L, z + Math.sin(a) * L * 0.35];
    wb.rod('smithy-bark', [x + Math.cos(a) * 0.15, y - 0.1, z + Math.sin(a) * 0.15], tip, 0.04 * s, { r1: 0.02, color: 0x7a6a56, seg: 4, lod });
    const w = (1.4 + r() * 0.9) * s;
    wb.add('leaf', clumpGeo(w, w, LEAF.hazel, 3, 0.4), { x: tip[0], y: tip[1] - w * 0.7, z: tip[2], ry: r() * 3 }, { color: lin(0xffffff, 0.9 + r() * 0.3), lod });
  }
}

function woods(wb, gy, r, low, k, edge) {
  // the village's own trees, where the world's data has their trunks
  for (const t of TREES) tree(wb, t.x, gy(t.x, t.z), t.z, t.kind, t.s, r, low);
  // the wood: trees of every kind just beyond its edge, thick, with hazel under them; card trees beyond that
  const kinds = ['oak', 'oak', 'oak', 'ash', 'ash', 'birch', 'alder', 'oak'];
  const step = low ? 7.5 : 5.6, deep = low ? 16 : 22, cards = [];
  for (let x = -150; x <= 150; x += step) for (let z = -135; z <= 130; z += step) {
    const px = x + (r() - 0.5) * step * 0.9, pz = z + (r() - 0.5) * step * 0.9;
    if (inside(edge, px, pz)) continue;
    const d = polyDist(edge, px, pz);
    if (d < 1.4) continue;
    // the stream's valley stays open where it runs out of the wood
    if (Math.abs(pz - streamZ(px)) < 6) continue;
    const y = gy(px, pz);
    if (d < deep) {
      const kind = Math.abs(pz - streamZ(px)) < 14 ? (r() < 0.6 ? 'alder' : 'willow') : kinds[Math.floor(r() * kinds.length)];
      tree(wb, px, y, pz, kind, 0.85 + r() * 0.4, r, low);
      if (r() < 0.45) hazel(wb, px + (r() - 0.5) * 4, gy(px, pz), pz + (r() - 0.5) * 4, 0.8 + r() * 0.4, r);
    } else if (d < 62 && r() < 0.6) cards.push({ x: px, y: y - 0.2, z: pz, ry: r() * 3, s: 0.9 + r() * 0.5, color: lin(mixc2(0x6a7a3a, 0x4e5e30, r()), 0.8 + r() * 0.35) });
  }
  // the understorey along the wood's edge: hazel, thorn and bramble, thick enough that the wood
  // looks dark and deep behind its first trees rather than open to the light beyond
  const under = [], thorn = [];
  for (let i = 0; i < edge.length - 1; i++) {
    const [ax, az] = edge[i], [bx, bz] = edge[i + 1], L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L;
    for (let t = 0; t < L; t += low ? 2.2 : 1.4) {
      for (const row of [0, 1]) {
        const d = 1.6 + row * 3.2 + r() * 2.4, x = ax + (bx - ax) * (t / L) + nx * d * (inside(edge, ax + nx * 3, az + nz * 3) ? -1 : 1), z = az + (bz - az) * (t / L) + nz * d * (inside(edge, ax + nx * 3, az + nz * 3) ? -1 : 1);
        if (Math.abs(z - streamZ(x)) < 6) continue;
        const q = { x, y: gy(x, z) - 0.1, z, ry: r() * 3, sx: 2.2 + r() * 1.4, sy: 1.6 + r() * 1.8, sz: 2.2 + r() * 1.4, color: lin(0xffffff, 0.55 + r() * 0.3) };
        (r() < 0.55 ? under : thorn).push(q);
      }
    }
  }
  scatter(wb, 'leaf', clumpGeo(1, 1, LEAF.hazel, 3, 0.3), under, { lod: 'mid' });
  scatter(wb, 'leaf', clumpGeo(1, 1, LEAF.brush, 3, 0.2), thorn, { lod: 'mid' });
  // card trees: a trunk and crossed crowns, for the depth of the wood behind its edge
  const cardGeo = (() => {
    const crown = clumpGeo(7.5, 6.5, LEAF.oak, 3, 0.15).translate(0, 3.6, 0), trunk = clumpGeo(0.8, 4.4, LEAF.trunk, 2, 0);
    const g = mergeAll([crown, trunk]);
    return g;
  })();
  scatter(wb, 'leaf', cardGeo, cards, { lod: 'far' });
  void k;
}

/** Bracken, heather and grass: the hillside's cover; grass tufts thick near the walker. */
function groundCover(wb, gy, r, low, k, { inWalk, trackD, fieldAt, gardenAt, penAt }) {
  const brk = [], hth = [], tuft = [], green = [], flowers = [], stones = [];
  const busy = (x, z) => trackD(x, z) < 1.8 || fieldAt(x, z) || gardenAt(x, z) || penAt(x, z) || HOUSES.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 2.2)
    || (x > YARD.x0 - 1 && x < YARD.x1 + 1 && z > YARD.z0 - 1 && z < YARD.z1 + 1) || Math.abs(z - streamZ(x)) < 3.4
    || (x > CRAG.x0 - 4 && x < CRAG.x1 + 4 && z > CRAG.z - 10 && z < CRAG.z + 5) || SPOIL.some((s) => Math.hypot(x - s.x, z - s.z) < s.r)
    || Math.hypot(x - GRANARY.x, z - GRANARY.z) < 3 || Math.hypot(x - CLAMP.x, z - CLAMP.z) < CLAMP.r + 2 || Math.hypot(x - BURNT.x, z - BURNT.z) < 5
    || (x > LEANTO.x0 - 7.5 && x < 7.5 && z > -12.5 && z < 3);
  for (let i = 0; i < 9000 * k; i++) {
    const x = -112 + r() * 224, z = -98 + r() * 192;
    if (busy(x, z)) continue;
    const y = gy(x, z), walk = inWalk(x, z), n = Math.sin(x * 0.11 + z * 0.07) * Math.sin(x * 0.05 - z * 0.13 + 1);
    const q = { x, y: y - 0.04, z, ry: r() * 3, sx: 0.8 + r() * 0.7, sy: 0.6 + r() * 0.6, sz: 0.8 + r() * 0.7, color: lin(0xffffff, 0.78 + r() * 0.35) };
    if (!walk) { if (r() < 0.6) brk.push({ ...q, sx: q.sx * 1.4, sy: q.sy * 1.3, sz: q.sz * 1.4 }); continue; }
    if (z < -50 && n > -0.2) (r() < 0.6 ? hth : brk).push(q);
    else if (n > 0.45 && r() < 0.5) brk.push(q);
    else if (r() < 0.08) flowers.push({ ...q, sy: q.sy * 0.75 });
  }
  // tufts and pebbles near the walker's ways: everywhere in the village and down to the stream
  for (let i = 0; i < 14000 * k; i++) {
    const x = -85 + r() * 170, z = -70 + r() * 145;
    if (!inWalk(x, z) || fieldAt(x, z) || gardenAt(x, z) || (x > -6.6 && x < 6.6 && z > -11.6 && z < 0.6)) continue;
    const td = trackD(x, z), y = gy(x, z);
    if (td < 0.9 || (x > YARD.x0 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1) || Math.abs(z - streamZ(x)) < 2.6 || HOUSES.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 0.6)) {
      if (r() < 0.3) stones.push({ x, y: y + 0.01, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 1.2, color: mixc2(0x8a8274, 0x6a6458, r()) });
      continue;
    }
    if (x > -7 && x < 7 && z > -12 && z < 1) continue;
    if (SPOIL.some((sp) => Math.hypot(x - sp.x, z - sp.z) < sp.r + 0.5) || (x > CRAG.x0 - 6 && x < CRAG.x1 + 6 && z < CRAG.z + 4 && z > CRAG.z - 14)) continue;
    const kk = 0.72 + r() * 0.35, q = { x, y: y - 0.03, z, ry: r() * 3, sx: 0.5 + r() * 0.5, sy: 0.3 + r() * 0.35, sz: 0.5 + r() * 0.5, color: lin(0xffffff, kk) };
    if (r() < 0.8) tuft.push(q); else green.push({ ...q, sy: q.sy * 0.7, color: [0.62 * kk, 0.6 * kk, 0.42 * kk] });
  }
  scatter(wb, 'leaf', clumpGeo(1.3, 1.0, LEAF.bracken, 3, 0.5), brk, { lod: 'mid' });
  scatter(wb, 'leaf', clumpGeo(1.1, 0.55, LEAF.heather, 3, 0.2), hth, { lod: 'mid' });
  scatter(wb, 'leaf', clumpGeo(0.9, 0.75, LEAF.meadow, 3, 0.7), flowers, { lod: 'mid' });
  wb.inst('crop', clumpGeo(1, 1, CROP.grass, 3, 0.6), tuft, { lod: 'near' });
  wb.inst('crop', clumpGeo(1, 1, CROP.green, 3, 0.6), green, { lod: 'near' });
  scatter(wb, 'rock', lumpGeo(0.05, 3, { rough: 0.3 }), stones, { lod: 'near' });
  void low;
}

// ── Far off ────────────────────────────────────────────────────────────────────────────────────

function farHills(wb, G, r, low, look) {
  const haze = 0xd8c4a4;
  const far = (g, albedo, kk = 0.0028, vary = null, flat = null) => wb.add('glow', farPaint(g, { albedo, haze, sun: 0xffd9a8, dir: SUN, k: kk, from: [0, -10], hazeK: 1.15, vary, flat }));
  const n1 = (x) => Math.sin(x * 0.011) * 0.5 + Math.sin(x * 0.027 + 2) * 0.3 + Math.sin(x * 0.071 + 5) * 0.2;
  const woodTop = (x) => 1.6 * Math.abs(Math.sin(x * 0.41)) ** 0.6 + 1.2 * Math.abs(Math.sin(x * 0.97 + 1)) ** 0.5;
  // the wooded crest north, above the crag and its wood, and the moor rising beyond it
  far(ridgeGeo(-900, 900, -230, 6, (x) => 22 + 9 * n1(x) + woodTop(x) * 2.5, 300, 90, [[0, 0.6], [0.6, 0.3], [1, 0], [0.8, -0.4]]), 0x3a4a26, 0.0026, (x, y) => 0.8 + 0.3 * Math.sin(x * 0.6) * Math.sin(x * 0.23 + y));
  far(ridgeGeo(-1400, 1400, -620, 12, (x) => 90 + 35 * n1(x * 0.5 + 40) - 20 * Math.abs(Math.sin(x * 0.004)), 220, 200, [[0, 0.5], [0.4, 0.25], [0.8, 0.08], [1, 0]]), 0x6a5a48, 0.0016, (x, y) => (0.8 + 0.25 * Math.sin(x * 0.05)) * (0.85 + 0.3 * Math.min(1, y / 120)), 0.55);
  // the mountains south, beyond the far side of the valley: rock and moor, blue with distance
  const peaks = (x) => 110 + 45 * n1(x * 0.7) + 70 * Math.max(0, Math.sin(x * 0.0042 + 0.9)) ** 2 + 22 * Math.abs(Math.sin(x * 0.019)) ** 3 + 8 * Math.abs(Math.sin(x * 0.07));
  wb.add('glow', farPaint(ridgeGeo(-1800, 1800, 1050, 8, peaks, 320, -300, [[0, 0.6], [0.35, 0.3], [0.7, 0.1], [1, 0]]), { albedo: 0x4a5a6e, haze: 0xb8bcc0, sun: 0xffd9a8, dir: SUN, k: 0.0008, from: [0, -10], hazeK: 1.12, vary: (x, y) => 0.85 + 0.2 * Math.sin(x * 0.03 + y * 0.02), flat: 0.7 }));
  far(ridgeGeo(-1000, 1000, 300, 9, (x) => 26 + 10 * n1(x + 90) + woodTop(x) * 2.2, 260, -80, [[0, 0.6], [0.6, 0.3], [1, 0], [0.8, -0.3]]), 0x3e4c2a, 0.0024, (x) => 0.8 + 0.3 * Math.sin(x * 0.5) * Math.sin(x * 0.17));
  // hills east and west: rolling, wooded in the hollows
  for (const s of [-1, 1]) {
    const g = ridgeGeo(-900, 900, 0, 0, (x) => 40 + 18 * n1(x * 1.3 + s * 50) + woodTop(x) * 2, 240, 120, [[0, 0.7], [0.5, 0.35], [1, 0], [0.8, -0.5]]);
    g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(s * 420, 4, 0);
    g.computeVertexNormals();
    far(g, s > 0 ? 0x3a4626 : 0x384424, 0.0014, (x, y, z) => 0.8 + 0.3 * Math.sin(z * 0.5) * Math.sin(z * 0.19 + y));
  }
  void G; void r; void low; void look;
}

// ── The smoke ──────────────────────────────────────────────────────────────────────────────────

/**
 * Smoke rising from fires: camera-facing puffs (one instanced draw for all of them) that rise,
 * swell, drift away down the evening breeze and fade. sources [{x, y, z, n, rise, size: [s0, s1], rate, k, col}].
 */
function smokeMesh(sources, low) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
  const list = [];
  for (const s of sources) for (let i = 0; i < Math.max(3, Math.round(s.n * (low ? 0.6 : 1))); i++) list.push({ s, ph: i / s.n + (Math.sin(i * 12.9898 + s.x) * 0.5 + 0.5) * 0.1 });
  const src = new Float32Array(list.length * 4), parm = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4);
  list.forEach(({ s, ph }, i) => {
    src.set([s.x, s.y, s.z, ph], i * 4);
    parm.set([s.rise, s.size[0], s.size[1], s.rate], i * 4);
    col.set([...s.col, s.k], i * 4);
  });
  geo.setAttribute('iSrc', new THREE.InstancedBufferAttribute(src, 4));
  geo.setAttribute('iParm', new THREE.InstancedBufferAttribute(parm, 4));
  geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(col, 4));
  geo.instanceCount = list.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.62, 0, -0.5) }, uSun: { value: new THREE.Color(0xffd9a8) } }]),
    vertexShader: `
      attribute vec4 iSrc; attribute vec4 iParm; attribute vec4 iCol;
      uniform float uTime; uniform vec3 uWind;
      varying vec2 vUv; varying float vA; varying vec3 vCol; varying float vAge;
      #include <fog_pars_vertex>
      void main() {
        float age = fract(uTime * iParm.w + iSrc.w);
        vec3 c = iSrc.xyz + vec3(0.0, age * iParm.x, 0.0) + uWind * (pow(age, 1.7) * iParm.x * 0.6) + vec3(sin(iSrc.w * 40.0 + uTime * 0.3), 0.0, cos(iSrc.w * 31.0)) * age * 0.8;
        float size = mix(iParm.y, iParm.z, pow(age, 0.7));
        float a = iSrc.w * 25.0 + uTime * 0.1;
        vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = c + (right * q.x + up * q.y) * size;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vUv = uv; vAge = age;
        vA = iCol.w * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.4);
        vCol = iCol.rgb;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uSun; varying vec2 vUv; varying float vA; varying vec3 vCol; varying float vAge;
      #include <fog_pars_fragment>
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 d = vUv - 0.5;
        float r = length(d) * 2.0;
        float m = n(vUv * 3.0 + vAge * 2.0) * 0.6 + n(vUv * 7.0 - vAge * 3.0) * 0.4;
        float puff = (1.0 - smoothstep(0.15, 1.0, r + (m - 0.5) * 0.7)) * (0.5 + 0.5 * m);
        float a = puff * vA;
        if (a < 0.004) discard;
        // lit warm on the sun's side (toward the lower left of each puff), grey in its own shade
        vec3 col = vCol * mix(vec3(0.62, 0.6, 0.6), uSun * 1.05, clamp(0.55 - d.x * 0.6 + d.y * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'smithy-smoke';
  mesh.position.y = -500; // its plane's own vertices stand nowhere: the shader places every puff
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.userData.noShadow = true;
  return {
    mesh,
    update(t) { mat.uniforms.uTime.value = t; },
    dispose() { base.dispose(); geo.dispose(); mat.dispose(); },
  };
}

const cylGeoPlain = (r0, r1, h, seg) => new THREE.CylinderGeometry(r1, r0, h, seg, 1);

/** Merge non-indexed geometries' given attributes (all of them must have each). */
function mergeAll(list, keys = null) {
  const L = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = keys ?? ['position', 'normal', 'uv', 'fx'].filter((nm) => L.every((g) => g.attributes[nm]));
  let n = 0;
  for (const g of L) { if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  for (const nm of names) {
    const size = L[0].attributes[nm].itemSize, a = new Float32Array(n * size);
    let o = 0;
    for (const g of L) { a.set(g.attributes[nm].array, o * size); o += g.attributes[nm].count; }
    out.setAttribute(nm, new THREE.BufferAttribute(a, size));
  }
  for (const g of L) g.dispose();
  return out;
}

