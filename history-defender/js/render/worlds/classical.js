// The classical world's art: a harbour town of the first century AD in the Greek west under Rome,
// laid out by the world's data (docs/js/worlds/classical.js). Early afternoon, a hard summer sun in
// the south-west, a deep blue sea. The builders' yard (the room) stands in the town: north of it the
// stone yard and the quay, a treadwheel crane lowering a block into a merchant ship, a second ship
// unloading wine, the harbour, the mole and its lighthouse; east the warehouse, the stoa and the
// forum's market; south the houses and shops of the town under their tiled roofs, climbing to the
// old Doric temple on its rise; west the water mill on its race, the terraced garden with two
// Archimedes screws, the bakery's donkey mills, boats drawn up at the stream's mouth; far off the
// aqueduct, the hills, the headland across the bay. Facts: docs/research/workshops-ancient.md.
// No glass in the windows (shutters and grilles), no chimneys but the bakery's flue, no wheelbarrows,
// no lateen sails, no stirrups, nothing printed: everything here is drawn in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, waterMaterial, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo,
  ropeCoilGeo, tubeGeo, PROFILES, ATLAS, farPaint, ridgeGeo, atlasUV, fxBy, SURFACE_BASE,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { groundGeometry } from '../world-kit/ground.js';
import { createPeople } from '../world-kit/people.js';
import { PALETTES } from '../world-kit/costumes.js';
import { strip, localFrame, tintFor } from '../world-kit/props.js';
import { cropMaterial, CROP } from '../world-kit/crops.js';
import { lineDistance } from '../../core/terrain.js';
import {
  WATER_Y, QUAY, QUAY_STAIR, MOOR_Z, COAST, STREAM, WEIR, RACE, MILL, TERRACES, SCREWS, STREET, LANES, HOUSES, BAKERY, BAKERY_MILLS,
  HORREA, STOA, FORUM, FOUNTAIN, TEMPLE, PRECINCT, ALTAR, CRANE, SHIPS, MOORINGS, QUAY_STACKS, STONE_YARD, FORUM_STALLS,
  BIG_TREES, OLIVES, CYPRESSES, PROPS, STATUE, PLANE, MOLE, LIGHTHOUSE, AQUEDUCT, stoaColumns, offsetLine, treeClear,
} from '../../worlds/classical.js';

const SUN = [0.5, -1, -0.45];
/** The foliage atlas's cypress and canopy cells, inset from their edges: the palm trunk's cell beside them is painted a little over its border. */
const inset = (reg, u = 0.016, v = 0.006) => [reg[0] + u, reg[1] + v, reg[2] - 2 * u, reg[3] - 2 * v];
const CYPRESS = inset(ATLAS.cypress), CANOPY = inset(ATLAS.canopy), TAMARISK = inset(ATLAS.tamarisk, 0.008, 0.008);
const HAZE = 0xd2dade;

// ── Surfaces painted for this town. ────────────────────────────────────────────────────────────
const { texture, cracks, shade, mixc } = PAINT;
/** Each surface's own average colour, so a piece's colour can be given as it should look (tintFor). */
const BASE = { ...SURFACE_BASE, render: 0xd4cab6, roof: 0xa65a3a, basalt: 0x5a5852, bark: 0x6a6052 };

// Lime render over rubble walls: warm off-white, softly mottled, the trowel's sweeps, hairline cracks,
// patches where it has fallen away and the small squared stones of the wall show (opus incertum),
// old rain runs.
registerSurface('clrender', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#d4cab6', h: 0.5, r: 0.93, m: 0 });
  for (let i = 0; i < 70; i++) P.blot(r() * 512, r() * 512, 30 + r() * 110, { c: r() < 0.5 ? '#ddd4c2' : '#c6bba4', ca: 0.22, h: r() < 0.5 ? 0.52 : 0.48, ha: 0.25 }, 0.5 + r() * 0.5);
  for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 30 + r() * 50, { c: '#ffffff', ca: 0.04, h: 0.515, ha: 0.25, r: 0.85, ra: 0.2 }, 0.3);
  // where the render has come away: the wall's small irregular stones in their mortar
  for (let k = 0; k < 1; k++) {
    const px = 40 + r() * 400, py = 40 + r() * 400, pw = 26 + r() * 24, ph = 18 + r() * 16;
    P.blot(px, py, Math.max(pw, ph) * 0.7, { c: '#b4aa96', ca: 0.18, h: 0.48, ha: 0.35 }, ph / pw);
    for (let i = 0; i < 22; i++) {
      const sx = px + (r() - 0.5) * pw * 1.2, sy = py + (r() - 0.5) * ph * 1.2;
      if (((sx - px) / pw) ** 2 + ((sy - py) / ph) ** 2 > 0.3) continue;
      const s = 6 + r() * 7, a = r() * 3;
      const pts = [];
      for (let q = 0; q < 5; q++) { const t = a + (q / 5) * Math.PI * 2 + (r() - 0.5) * 0.5; pts.push([sx + Math.cos(t) * s * (0.8 + r() * 0.4), sy + Math.sin(t) * s * (0.7 + r() * 0.4)]); }
      P.poly(pts, { c: mixc('#c4baa6', '#b0a692', r()), ca: 0.5, h: 0.49, ha: 0.6, r: 0.9 });
    }
  }
  cracks(P, r, 256, 256, 5, 100, { c: '#4a4032', a: 0.3, h: 0.46 });
  for (let i = 0; i < 12; i++) { const x = r() * 512, y = r() * 512; P.fade(x - 2, y, 3 + r() * 7, 80 + r() * 160, { c: '#6a604c', ca: 0.05 + r() * 0.05 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 24, dark: 0.08 });
}, 4);

// Roman roof tiles: flat pan tiles (tegulae) in courses, each joint covered by a half-round cover tile
// (imbrex), one tile's lip over the next; a mix of terracotta shades, the odd newer one, lichen and dust.
// u runs along the eaves, v down the slope; one repeat is 2 m, four tiles each way.
registerSurface('cltile', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#6a3a26', h: 0.3, r: 0.85 });
  const cw = 128, ch = 128;
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const x = col * cw, y = row * ch, odd = r();
    const base = odd < 0.07 ? '#c88a5c' : odd < 0.14 ? '#8a4a30' : mixc('#b8643e', '#a0522e', r());
    P.rect(x + 3, y, cw - 6, ch, { c: shade(base, 0.94 + r() * 0.12), h: 0.42, r: 0.8 });
    // the pan's raised lower lip, and the shadow under the lip of the course above
    P.fade(x + 3, y + ch - 22, cw - 6, 22, { c: shade(base, 1.1), ca: 0.5, h: 0.47, ha: 0.8 }, -1);
    P.rect(x, y, cw, 5, { c: '#2a160e', ca: 0.6, h: 0.32 });
    P.fade(x, y + 5, cw, 16, { c: '#2a160e', ca: 0.3 });
  }
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
    const x = col * cw, y = row * ch, odd = r();
    const cbase = odd < 0.08 ? '#c88a5c' : mixc('#b4603a', '#9a4e2c', r());
    // a cover tile, tapering toward the top of its course, its crown higher and catching the light
    for (let band = 0; band < 4; band++) {
      const rad = 22 - band * 1.6, by = y + ch - (band + 1) * (ch / 4);
      for (let k = -rad; k <= rad; k += 2) {
        const t = k / rad, hh = Math.sqrt(Math.max(0, 1 - t * t));
        P.rect(x + k - 1, by, 2.2, ch / 4 + 0.5, { c: shade(cbase, 0.8 + 0.28 * hh), h: 0.48 + 0.48 * hh, r: 0.72 });
      }
    }
    P.ellipse(x, y + ch - 3, 22, 4, 0, { c: '#24120a', ca: 0.55, h: 0.38 });
  }
  for (let i = 0; i < 46; i++) P.blot(r() * 512, r() * 512, 3 + r() * 9, { c: r() < 0.6 ? '#c8c49a' : '#8a8a6a', ca: 0.45, r: 0.95, ra: 0.5 });
  for (let i = 0; i < 14; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: r() < 0.5 ? '#3a2a20' : '#e0c8a8', ca: 0.08 });
  texture(P, r, 0, 0, 512, 512, { specks: 1800, smudges: 16, dark: 0.12 });
}, 2);

// Basalt paving: big polygonal blocks of grey lava fitted tight, worn smooth and a little dished,
// earth and dust in the joints. One repeat is 3 m.
registerSurface('clbasalt', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#5a5244', h: 0.3, r: 0.95 });
  const n = 6, s = 512 / n, J = [], M = [];
  for (let i = 0; i < n * n; i++) { J.push([(r() - 0.5) * s * 0.45, (r() - 0.5) * s * 0.45]); M.push([(r() - 0.5) * s * 0.3, (r() - 0.5) * s * 0.3, (r() - 0.5) * s * 0.3, (r() - 0.5) * s * 0.3]); }
  const cn = (i, j) => { const q = J[((i % n) + n) % n * n + ((j % n) + n) % n]; return [i * s + q[0], j * s + q[1]]; };
  const mh = (i, j) => { const a = cn(i, j), b = cn(i + 1, j), m = M[((i % n) + n) % n * n + ((j % n) + n) % n]; return [(a[0] + b[0]) / 2 + m[0] * 0.3, (a[1] + b[1]) / 2 + m[1]]; };
  const mv = (i, j) => { const a = cn(i, j), b = cn(i, j + 1), m = M[((i % n) + n) % n * n + ((j % n) + n) % n]; return [(a[0] + b[0]) / 2 + m[2], (a[1] + b[1]) / 2 + m[3] * 0.3]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const pts = [cn(i, j), mh(i, j), cn(i + 1, j), mv(i + 1, j), cn(i + 1, j + 1), mh(i, j + 1), cn(i, j + 1), mv(i, j)];
    const cx = pts.reduce((a, p) => a + p[0], 0) / 8, cy = pts.reduce((a, p) => a + p[1], 0) / 8;
    const base = mixc('#3e3c3a', '#5a5650', r()), k = 0.88 + r() * 0.24;
    const ins = (f) => pts.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
    P.poly(ins(0.97), { c: shade(base, k * 0.88), h: 0.47, r: 0.7 });
    P.poly(ins(0.93), { c: shade(base, k), h: 0.5, r: 0.55 });
    P.blot(cx, cy, s * 0.4, { c: shade(base, 1.18), ca: 0.25, h: 0.53, ha: 0.3, r: 0.45, ra: 0.4 });
    for (let q = 0; q < 3; q++) P.ellipse(cx + (r() - 0.5) * s * 0.6, cy + (r() - 0.5) * s * 0.6, 0.8 + r() * 1.2, 0.8 + r() * 1.2, 0, { c: '#2a2a28', ca: 0.25, h: 0.48 });
  }
  for (let i = 0; i < 20; i++) P.blot(r() * 512, r() * 512, 30 + r() * 80, { c: '#8a7a60', ca: 0.12, r: 0.9, ra: 0.2 });
  texture(P, r, 0, 0, 512, 512, { specks: 2200, smudges: 18, dark: 0.14 });
}, 3);

// Bark for the trees' trunks and limbs: grey, cracked into long ridges and plates, darker in the furrows.
registerSurface('clbark', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#6a6052', h: 0.45, r: 0.95 });
  for (let i = 0; i < 46; i++) {
    let x = r() * 512, y = r() * 512;
    const pts = [[x, y]], w = 6 + r() * 14;
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 16; y += 14 + r() * 18; pts.push([x, y]); }
    P.curve(pts, w, { c: mixc('#7e7464', '#625a4c', r()), h: 0.56 + r() * 0.08, r: 0.9 });
  }
  for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512; P.line(x, y, x + (r() - 0.5) * 8, y + 20 + r() * 40, 1.6 + r() * 2, { c: '#2e2a24', ca: 0.6, h: 0.3, r: 1 }); }
  for (let i = 0; i < 30; i++) P.blot(r() * 512, r() * 512, 6 + r() * 20, { c: r() < 0.5 ? '#9a9a80' : '#4a4a3a', ca: 0.25 });
  texture(P, r, 0, 0, 512, 512, { specks: 1600, smudges: 16, dark: 0.14 });
}, 1.5);

const C = {
  earth: 0x786650, dust: 0x88765a, grassDry: 0x8a7c48, sand: 0xa89676, sandWet: 0x6a5e48, tilled: 0x5a4634,
  limestone: 0xe2d6bc, marble: 0xf2ede2, tufa: 0xc8b48a, basaltStone: 0x4a4846, timber: 0x8a6a46, darkWood: 0x5a4430,
  pitch: 0x221a14, rope: 0xb8a070, amphora: 0xc8845a, terracotta: 0xb4603c, red: 0x9a3424, ochre: 0xd0a058,
  linen: 0xe8e0cc, olive: 0x7a8456, pine: 0x4e6040, cypress: 0x34462e,
};
const IRON = 0x3a3836;

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', k = low ? 0.45 : 1;
  const W = room.world, G = W.ground, B = W.bounds, look = room.look;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(2501);
  const mats = roomMaterials(['earth', 'stone', 'clrender', 'cltile', 'clbasalt', 'rock', 'clbark', 'timber', 'clay', 'reed', 'foliage', 'water', 'glow'], {
    water: { color: 0x1e4e62, foam: 0xeef4f4, speed: 0.22, scale: 0.32, rough: 0.05, sky: { sky: '#3a74c0', haze: '#dfe4e2', ground: 0x24485a }, envK: 0.85 },
    extra: { stone: { color: 0xfff8ec } },
  });
  // the stream and the race: clear, quick, shallow over stones
  mats.channel = waterMaterial({ color: 0x3e5a4e, foam: 0xe8eee8, speed: 0.9, scale: 1.1, rough: 0.12 });
  mats.channel.customProgramCacheKey = () => 'classical-channel';
  mats.crop = cropMaterial();
  const wb = createWorldBuilder(mats, { quality });
  const tint = (hex, key) => tintFor(hex, BASE[key]);
  const lf = (x, z, ry, y = null) => localFrame(wb, x, z, ry, y ?? gy(x, z));
  /** Repeats gathered over the whole town, drawn as instances at the end. */
  const L = { amph: [], amphMid: [], dolium: [], jar: [], bowl: [], basket: [], sack: [], crate: [], antefix: [], rafter: [], stones: [], chips: [], tufts: [], weeds: [], flowers: [], vine: [], veg: [], shrubs: [], coil: [], log: [] };

  // ── The ground: dry ochre earth, paler and beaten where feet and carts go, grass burnt pale on the
  // hills, sand on the beach wet at the water, tilled soil on the terraces, dark at the foot of walls.
  const FOOT = footprints();
  {
    const walks = [...LANES.map((l) => l.line), [[STREET.x0, (STREET.z0 + STREET.z1) / 2], [STREET.x1, (STREET.z0 + STREET.z1) / 2]],
      [[-14, -30], [-56, -30], [-66, -36]], [[-46, 6], [-58, 2], [-60, -2]], [[36, 24], [45, 43], [52, 48]], [[-44, 22], [-56, 26], [-58, 34]]];
    const shade0 = (x, z) => {
      let d = 9;
      for (const f of FOOT) {
        const c = Math.cos(f.ry), s = Math.sin(f.ry), dx = x - f.x, dz = z - f.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const ox = Math.max(0, Math.abs(lx) - f.w / 2), oz = Math.max(0, Math.abs(lz) - f.d / 2);
        d = Math.min(d, Math.hypot(ox, oz));
      }
      return d;
    };
    const paint = (x, y, z) => {
      const n = Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.07 - z * 0.11) * 0.5, n2 = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4);
      const toWater = y - WATER_Y;
      let c;
      if (toWater < 0.25) c = mixc2(C.sandWet, 0x5a5040, Math.min(1, Math.max(0, -toWater) * 0.6));
      else {
        const coast = lineDistance(COAST, x, z);
        c = mixc2(C.earth, C.dust, 0.5 + 0.5 * n);
        // the hills and the slopes beyond the town: burnt grass and stony ground
        const wild = Math.max(Math.min(1, Math.max(0, (z - 50) / 22)), Math.min(1, Math.max(0, (x - 66) / 14)), Math.min(1, Math.max(0, (-x - 68) / 6)));
        // golden dry grass, broken by olive-green scrub and grey stony ground at a few metres' scale
        const n3 = Math.sin(x * 0.23 + Math.sin(z * 0.19) * 2.1) * Math.sin(z * 0.27 + Math.sin(x * 0.17) * 1.7);
        const scrub = Math.max(0, n3 - 0.15) * 1.4, stony = Math.max(0, -n3 - 0.45) * 1.6;
        c = mixc2(c, mixc2(mixc2(C.grassDry, 0x9a8a52, 0.5 + 0.5 * n2), 0x4e5434, Math.min(1, scrub)), wild * 0.9);
        if (stony > 0) c = mixc2(c, 0x8a8474, Math.min(0.6, stony) * wild);
        if (coast < 9 && z < -30) c = mixc2(c, C.sand, Math.min(1, (9 - coast) / 6));
        if (toWater < 0.9) c = mixc2(c, C.sandWet, (0.9 - toWater) / 0.65);
        for (const T of TERRACES) { if (x > T.x0 + 0.6 && x < T.x1 - 0.4 && z > T.z0 + 0.6 && z < T.z1 - 0.6) c = mixc2(C.tilled, 0x4a3a2a, 0.5 + 0.5 * n2); else if (x > T.x0 - 0.5 && x < T.x1 + 5 && z > T.z0 - 5.5 && z < T.z1 + 5.5) c = mixc2(c, mixc2(0x6a6a44, 0x5a4a36, 0.5 + 0.5 * n2), 0.7); }
        if (x > PRECINCT.x0 && x < PRECINCT.x1 && z > PRECINCT.z0 && z < PRECINCT.z1) c = mixc2(c, 0x9a8e76, 0.6);
        // beaten paths and lanes: paler, smoother
        let pd = 99;
        for (const w of walks) pd = Math.min(pd, Math.abs(lineDistance(w, x, z)));
        if (pd < 2.6) c = mixc2(c, 0x9a8868, 0.55 * (1 - pd / 2.6));
        // grime and damp at the foot of walls
        const wd = shade0(x, z);
        if (wd < 1.2) c = mixc2(c, 0x4e4234, 0.45 * (1 - wd / 1.2));
      }
      return tint(c, 'earth');
    };
    const area = { x0: B.x0 - 34, x1: B.x1 + 34, z0: B.z0 - 40, z1: B.z1 + 36 };
    const Cg = wb.chunk.far, cell = low ? 2 : 1;
    const inRoom = (x, z) => x > room.size.x0 + 0.3 && x < room.size.x1 - 0.3 && z > room.size.z0 + 0.3 && z < room.size.z1 - 0.3;
    for (let x = Math.floor(area.x0 / Cg) * Cg; x < area.x1; x += Cg) for (let z = Math.floor(area.z0 / Cg) * Cg; z < area.z1; z += Cg) {
      const t = { x0: Math.max(area.x0, x), x1: Math.min(area.x1, x + Cg), z0: Math.max(area.z0, z), z1: Math.min(area.z1, z + Cg) };
      if (t.x1 - t.x0 < cell || t.z1 - t.z0 < cell) continue;
      wb.add('earth', groundGeometry(G, t, cell, { tile: 3, skip: inRoom }), {}, { paint });
    }
    // the apron out to the horizon, under the far hills and the sea
    const apronCell = low ? 24 : 14, inner = { x0: area.x0 + apronCell, x1: area.x1 - apronCell, z0: area.z0 + apronCell, z1: area.z1 - apronCell };
    const ap = groundGeometry(G, { x0: -820, x1: 820, z0: -820, z1: 820 }, apronCell, { tile: 12, drop: 0.08, skip: (x2, z2) => x2 > inner.x0 && x2 < inner.x1 && z2 > inner.z0 && z2 < inner.z1 });
    wb.add('earth', ap, {}, { paint: (x2, y2, z2) => tint(y2 < WATER_Y ? 0x4a4434 : mixc2(C.grassDry, 0x4e5434, 0.5 + 0.5 * Math.sin(x2 * 0.05) * Math.sin(z2 * 0.07)), 'earth') });
  }

  // ── The sea: one wide sheet, lighter over the sand of the beach, lapping white at the shore and
  // against the quay; the stream and the race in their beds.
  {
    const g = new THREE.PlaneGeometry(2400, 1400, 12, 8).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    wb.add('water', g, { x: 0, y: WATER_Y, z: -40 - 690 }, { color: 0xffffff, fx: 0 });
    // shallows along the beach and the rocks: a band of paler water, foam at its inner edge
    const shoreW = COAST.filter(([x]) => x < -58 || x > 44);
    for (const part of [shoreW.filter(([x]) => x < 0), shoreW.filter(([x]) => x > 0)]) {
      if (part.length < 2) continue;
      const inner = offsetLine(part, -0.6), mid = offsetLine(part, -4.5), outer = offsetLine(part, -14);
      const band = (a, b, fa, fb, ka, kb) => {
        const pos = [], col = [], fxA = [], uvs = [];
        for (let i = 0; i < a.length; i++) for (const [q, f, kk] of [[a[i], fa, ka], [b[i], fb, kb]]) { pos.push(q[0], WATER_Y + 0.012, q[1]); col.push(...kk); fxA.push(f); uvs.push(q[0], -q[1]); }
        const idx = [];
        for (let i = 0; i < a.length - 1; i++) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.setAttribute('fx', new THREE.Float32BufferAttribute(fxA, 1));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        if (geo.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
        wb.add('water', geo, {}, {});
      };
      band(inner, mid, 0.7, 0.05, [1.7, 1.75, 1.45], [1.25, 1.3, 1.15]);
      band(mid, outer, 0.05, 0, [1.25, 1.3, 1.15], [1, 1, 1]);
    }
    // the swell lapping at the quay's face
    wb.add('water', fxBy(new THREE.PlaneGeometry(QUAY.x1 - QUAY.x0 + 8, 1.4, 40, 1).rotateX(-Math.PI / 2), (x, y, z) => (z < 0 ? 0.0 : 0.55)), { x: (QUAY.x0 + QUAY.x1) / 2, y: WATER_Y + 0.01, z: QUAY.face - 0.7 }, { color: [1.15, 1.2, 1.1] });
    // the stream from the hills to the sea, raised behind the weir into the mill pond
    const stream = STREAM.filter(([, z]) => z < 130);
    wb.add('channel', fxBy(riverStrip(stream, (x, z) => (z > WEIR.z && gy(x, z) + 0.36 < pondY() ? 8.6 : 5.6), (x, z) => (z > WEIR.z ? Math.max(gy(x, z) + 0.36, pondY()) : gy(x, z) + 0.36), 1), (x, y, z) => (z < WEIR.z && z > WEIR.z - 4 ? 0.7 : 0.06)), {}, { color: 0xffffff });
    // the race: deeper, quicker, white where it races under the wheel
    wb.add('channel', fxBy(riverStrip(RACE, 2.5, (x, z) => gy(x, z) + 0.5, 1), (x, y, z) => (Math.abs(z - MILL.wheel.z) < 2.2 && x < -64 ? 0.75 : z < MILL.wheel.z - 2 ? 0.35 : 0.08)), {}, { color: 0xffffff });
  }
  function pondY() { return gy(WEIR.x, WEIR.z + 3) + 1.3; }

  // ── Far off: the hills behind the town, the mountains, the headland across the bay and its watch
  // tower, an island in the haze, the olive groves and cypresses on the slopes, villas.
  farScenery(wb, gy, G, r, low, look);

  // ── The aqueduct across the valley to the south-west, on its arches.
  aqueduct(wb, gy, G, low);

  // ── The mole and its lighthouse.
  mole(wb, r, low);

  // ── The quay: its face of great blocks, its paving, its mooring stones, the landing stair, the stone
  // waiting for the crane, amphorae for the wine ship, nets and gear.
  quay(wb, gy, r, L, low);

  // ── The ships at the quay.
  for (const s of SHIPS) ship(wb, s, r, L, low);

  // ── The crane's fixed parts (its moving parts are drawn below).
  craneFixed(wb, gy, r);

  // ── The yard as the town sees it: its walls' outsides, the fountain on the back of its arch, the
  // stone yard outside its north wall.
  yardOutside(wb, gy, r, L, room);
  stoneYard(wb, gy, r, L);

  // ── Streets and lanes: basalt paving, kerbs, the sidewalk, a lane of paving down to the quay.
  streets(wb, gy, r, L);

  // ── The town.
  for (const [i, h] of HOUSES.entries()) house(wb, gy, h, chance(700 + i), L, low);
  bakery(wb, gy, r, L, low);
  horrea(wb, gy, r, L);
  stoa(wb, gy, r, L, low);
  forum(wb, gy, r, L, low);
  temple(wb, gy, r, L, low);

  // ── The mill, its race and weir; the terraces and the screws' fixed parts.
  mill(wb, gy, r, L);
  terraces(wb, gy, r, L, low);

  // ── Boats on the beach at the stream's mouth, nets drying.
  beach(wb, gy, r, L);

  // ── Trees and plants.
  plants(wb, gy, G, r, L, low, k);

  // ── Litter of a lived-in town, near the walker only.
  litter(wb, gy, r, L, k);

  // ── All the repeats.
  flush(wb, L, low);

  const lod = wb.build('classical-world');
  scene.add(lod.group);

  // ── The people at work, and the moving parts: the crane, the mill wheel, the screws, a ship under
  // sail out in the bay, gulls.
  // (the people walk on the ground, and on the stoa's floor where they cross it)
  const onStoa = (x, z) => x > STOA.x0 - 0.3 && x < STOA.x1 + 0.3 && z > STOA.z0 - 0.6 && z < STOA.z1;
  const people = createPeople(W.people, {
    ground: { heightAt: (x, z) => (onStoa(x, z) ? Math.max(STOA.floor, G.heightAt(x, z)) : G.heightAt(x, z)) }, quality, seed: 2500,
    ...PALETTES.classical,
  });
  scene.add(people.group);
  const moving = movingParts(gy, quality);
  scene.add(moving.group);
  const treaders = treaderDriver(people, W.people, moving);

  const timed = Object.values(mats).filter((m) => m.userData.time);
  return {
    group: lod.group, people, lod,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      moving.update(t, camera);
      if (camera) { lod.update(camera); treaders(); people.update(t, camera, player); }
    },
    dispose() {
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const tx of m.userData.own ?? []) tx.dispose(); m.dispose(); }
      people.dispose(); moving.dispose();
    },
  };
}

// ── Small geometry helpers ─────────────────────────────────────────────────────────────────────

/** A geometry from a flat list of triangle positions (and UVs in metres / tile, planar if none). */
function triGeo(pos, uvs = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}
/** A water ribbon along a centre line, both edges at the centre's height y(x, z), u along the flow (metres). */
function riverStrip(pts, width, y, step = 1) {
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let s = 0; s < n; s++) P.push([ax + (bx - ax) * (s / n), az + (bz - az) * (s / n)]);
  }
  P.push(pts[pts.length - 1]);
  const pos = [], uv = [], idx = [];
  let run = 0;
  for (let i = 0; i < P.length; i++) {
    const [x, z] = P[i], [ax, az] = P[Math.max(0, i - 1)], [bx, bz] = P[Math.min(P.length - 1, i + 1)];
    const Ln = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / Ln, nz = (bx - ax) / Ln;
    if (i > 0) run += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]);
    const yy = y(x, z), wd = typeof width === 'function' ? width(x, z) : width;
    for (const s of [-1, 1]) { pos.push(x + nx * s * wd / 2, yy, z + nz * s * wd / 2); uv.push(run, s * wd / 2); }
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
/** Every footprint the ground darkens round: houses and the big buildings. */
function footprints() {
  const out = HOUSES.map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, ry: h.ry ?? 0 }));
  out.push({ x: (BAKERY.x0 + BAKERY.x1) / 2, z: (BAKERY.z0 + BAKERY.z1) / 2, w: BAKERY.x1 - BAKERY.x0, d: BAKERY.z1 - BAKERY.z0, ry: 0 });
  out.push({ x: (HORREA.x0 + HORREA.x1) / 2, z: (HORREA.z0 + HORREA.z1) / 2, w: HORREA.x1 - HORREA.x0, d: HORREA.z1 - HORREA.z0, ry: 0 });
  out.push({ x: (STOA.x0 + STOA.x1) / 2, z: STOA.z1 - 0.35, w: STOA.x1 - STOA.x0, d: 0.7, ry: 0 });
  out.push({ x: MILL.x, z: MILL.z, w: MILL.w, d: MILL.d, ry: 0 });
  out.push({ x: 0, z: -7.5, w: 16.8, d: 15.8, ry: 0 });
  return out;
}
/** A weathering paint for walls: darker and damp at the foot, a green tinge on the shaded side, soft stains higher up. */
function weather(gy, { k = 1, foot = 0.9, north = null } = {}) {
  return (x, y, z) => {
    const above = y - gy(x, z);
    const f = above < foot ? 0.66 + 0.34 * Math.max(0, above / foot) : 1;
    const patch = 1 - 0.09 * k * Math.max(0, Math.sin(x * 1.3 + z * 0.7 + y * 0.4) * Math.sin(y * 1.9 + x * 0.3));
    const out = f * patch;
    if (north && above < 1.4 && north(x, z)) return [out * 0.86, out * 0.93, out * 0.8];
    return out;
  };
}
/** A soft vertical streak on a wall (rain run from a sill, damp from a spout): darker in the middle, fading to the sides and the foot. */
function streakGeo(w, h, dark = 0.8) {
  const g = new THREE.PlaneGeometry(w, h, 2, 3).translate(0, -h / 2, 0);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(p.getX(i)) / (w / 2), v = -p.getY(i) / h;
    const kk = 1 - (1 - dark) * (1 - u) * (1 - v * 0.85);
    col.set([kk, kk, kk * 0.98], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Multiply a geometry's own colours (as streakGeo makes them) by a tint. */
function tinted(g, t) {
  const c = g.attributes.color;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t[0], c.getY(i) * t[1], c.getZ(i) * t[2]);
  return g;
}

/** A gable roof's two slopes over a w x d plan (the ridge along local x), eaves at y = H, pitch a, overhangs. */
function gableRoof(f, key, w, d, H, { pitch = 0.36, overE = 0.5, overG = 0.35, color, lod = 'far', t = 0.1 } = {}) {
  const half = d / 2 + overE, slope = half / Math.cos(pitch), rise = (d / 2) * Math.tan(pitch), R = H + rise;
  for (const s of [-1, 1]) {
    const zc = s * half / 2, yc = R - (half / 2) * Math.tan(pitch) + t / 2 / Math.cos(pitch);
    f.add(key, boxGeo(w + 2 * overG, t, slope + 0.04, 2, [1, 1, 1]), 0, yc, zc, { rx: s * pitch, color, lod });
  }
  return R;
}
/** A hip roof over a W x D plan (overhang included), eaves at y = 0: four sloping faces, u along each eave, v up the slope. */
function hipRoofGeo(Wd, Dd, pitch) {
  const swap = Wd < Dd, A = swap ? Dd : Wd, Bq = swap ? Wd : Dd, R = (Bq / 2) * Math.tan(pitch), hl = (A - Bq) / 2;
  const pos = [], uv = [], sl = (Bq / 2) / Math.cos(pitch);
  const tri = (a, b, c, ua, ub, uc) => { pos.push(...a, ...b, ...c); uv.push(...ua, ...ub, ...uc); };
  // the long faces (trapezoids), then the hip ends (triangles); UVs in metres / 2
  for (const s of [-1, 1]) {
    const e0 = [-A / 2, 0, s * Bq / 2], e1 = [A / 2, 0, s * Bq / 2], r0 = [-hl, R, 0], r1 = [hl, R, 0];
    const u = (p) => [p[0] / 2, (s > 0 ? 0 : 0) + (Math.abs(p[2] - s * Bq / 2) / (Bq / 2)) * sl / 2];
    if (s > 0) { tri(e0, e1, r1, u(e0), u(e1), u(r1)); tri(e0, r1, r0, u(e0), u(r1), u(r0)); } else { tri(e1, e0, r0, u(e1), u(e0), u(r0)); tri(e1, r0, r1, u(e1), u(r0), u(r1)); }
  }
  for (const s of [-1, 1]) {
    const e0 = [s * A / 2, 0, -Bq / 2], e1 = [s * A / 2, 0, Bq / 2], rr = [s * hl, R, 0];
    const u = (p) => [p[2] / 2, (Math.abs(p[0] - s * A / 2) / (Bq / 2)) * sl / 2];
    if (s > 0) tri(e1, e0, rr, u(e1), u(e0), u(rr)); else tri(e0, e1, rr, u(e0), u(e1), u(rr));
  }
  const g = triGeo(pos, uv);
  if (swap) g.rotateY(Math.PI / 2);
  return { g, R, ridge: swap ? [[0, R, -hl], [0, R, hl]] : [[-hl, R, 0], [hl, R, 0]], hips: (swap ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [[a * Wd / 2, 0, b * Dd / 2], [0, R, b * hl]]) : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [[a * Wd / 2, 0, b * Dd / 2], [a * hl, R, 0]])) };
}
/** A triangle of wall (a gable's end) in the plane x = 0, base d at y = 0 rising to R; facing +x or -x. */
function gableEndGeo(d, R, face = 1) {
  const a = [0, 0, -d / 2], b = [0, 0, d / 2], c = [0, R, 0];
  const pos = face > 0 ? [...a, ...b, ...c] : [...b, ...a, ...c];
  const uv = face > 0 ? [-d / 8, 0, d / 8, 0, 0, R / 4] : [d / 8, 0, -d / 8, 0, 0, R / 4];
  return triGeo(pos, uv);
}
/** A Doric column's shaft with its twenty flutes, entasis, the echinus and abacus; h tall, r at the foot. */
function doricColumn(h, rr, seg = 40) {
  const pts = [];
  const shaft = h - rr * 0.62;
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([rr * (1 - 0.2 * t + 0.035 * Math.sin(Math.PI * t)), shaft * t]); }
  pts.push([rr * 0.8, shaft + 0.02], [rr * 0.84, shaft + 0.06], [rr * 0.82, shaft + 0.08]);
  pts.push([rr * 0.86, shaft + 0.1], [rr * 1.16, shaft + rr * 0.34], [rr * 1.28, shaft + rr * 0.38], [rr * 1.28, h], [0, h]);
  const g = latheGeo(pts, seg, 0.9);
  // the flutes: the shaft's radius scalloped round twenty sharp arrises
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > shaft) continue;
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), rad = Math.hypot(x, z);
    const fl = Math.abs(Math.sin(a * 10));
    const k2 = 1 - 0.045 * (1 - Math.pow(1 - fl, 2)) * 0 - 0.05 * (1 - Math.abs(Math.cos(a * 10)));
    p.setX(i, Math.cos(a) * rad * k2); p.setZ(i, Math.sin(a) * rad * k2);
  }
  g.computeVertexNormals();
  return g;
}
/** An antefix: the palmette-shaped end tile that closes each row of cover tiles along the eaves. */
function antefixGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.08, 0); s.lineTo(0.08, 0); s.lineTo(0.09, 0.07);
  for (let i = 0; i <= 6; i++) { const a = -0.5 + (i / 6) * (Math.PI + 1); s.lineTo(Math.cos(a) * 0.1 * (i % 2 ? 0.8 : 1), 0.1 + Math.sin(a) * 0.1 * (i % 2 ? 0.8 : 1)); }
  s.lineTo(-0.09, 0.07); s.lineTo(-0.08, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false, curveSegments: 2 });
  g.translate(0, 0, -0.0125);
  return g;
}

// ── The houses ─────────────────────────────────────────────────────────────────────────────────

/**
 * One town house, its own: a stone socle on the slope, rendered walls in its own colour, damp at
 * the foot and green on the shaded side; a tiled roof (gable or hip) with its eaves, cover tiles on
 * the ridge and hips, antefixes; a door in a stone frame, its threshold and step; small high
 * windows with sills and shutters or a grille, rain runs under them; a string course and an upper
 * storey; a shop opening on the street with its counter and jars sunk in it, shutter boards, a
 * tiled awning; a timber balcony; a bench by the door, pots and a vine.
 */
function house(wb, gy, h, r, L, low) {
  const ry = h.ry ?? 0, c = Math.cos(ry), s = Math.sin(ry);
  const toW = (lx, lz) => [h.x + lx * c + lz * s, h.z - lx * s + lz * c];
  const corners = [[-h.w / 2, -h.d / 2], [h.w / 2, -h.d / 2], [-h.w / 2, h.d / 2], [h.w / 2, h.d / 2]].map(([a, b]) => gy(...toW(a, b)));
  const gMin = Math.min(...corners), gMax = Math.max(...corners);
  const y0 = gMin - 0.35;
  const f = localFrame(wb, h.x, h.z, ry, y0);
  const lyAt = (lx, lz) => gy(...toW(lx, lz)) - y0;
  const front = -h.d / 2;
  const H = (gMax - y0) + h.h * 0.9, sockH = gMax - y0 + 0.45;
  const tone = tintFor(h.tone, BASE.render), toneD = tone.map((v) => v * 0.94);
  // which faces look north (for the green damp)
  const north = (x, z) => { const dx = x - h.x, dz = z - h.z, lx = dx * c - dz * s, lz = dx * s + dz * c; const nx = Math.abs(lx) / (h.w / 2), nz = Math.abs(lz) / (h.d / 2); const n = nx > nz ? [Math.sign(lx), 0] : [0, Math.sign(lz)]; const wz = -n[0] * s + n[1] * c; return wz < -0.5; };
  const P = weather(gy, { k: 1, foot: 1.0, north });
  // the socle of rough stone, and the walls in render
  f.box('stone', h.w + 0.12, sockH, h.d + 0.12, 0, 0, 0, { color: mixc2(0xb8ac94, 0x9a8e78, r()), segs: [Math.ceil(h.w / 1.5), 2, Math.ceil(h.d / 1.5)], paint: (x, y, z) => (y - gy(x, z) < 0.25 ? 0.72 : 0.92) });
  f.box('clrender', h.w, H - sockH, h.d, 0, sockH, 0, { color: tone, segs: [Math.ceil(h.w / 0.8), Math.ceil((H - sockH) / 0.45), Math.ceil(h.d / 0.8)], paint: P });
  // a painted dado on some: a band of red or ochre along the foot of the street face
  if (r() < 0.4) f.box('clrender', h.w + 0.02, 1.0, 0.02, 0, sockH, front - 0.005, { color: tintFor(r() < 0.5 ? 0x9a4a32 : 0xb88a4a, BASE.render), segs: [Math.ceil(h.w / 0.8), 2, 1], paint: P, lod: 'mid' });
  // the string course at the upper floor, and its upper windows
  const up = h.upper ? (gMax - y0) + h.h * 0.47 : null;
  if (up) f.box('stone', h.w + 0.1, 0.14, h.d + 0.1, 0, up, 0, { color: 0xd8ccb0, lod: 'mid' });
  // the roof
  const pitch = 0.36 + (r() - 0.5) * 0.06, overE = 0.42 + r() * 0.15;
  const roofCol = tintFor(mixc2(0xb4603c, 0x9a5236, r()), BASE.roof);
  let ridgeY;
  if (h.roof === 'hip') {
    const Wd = h.w + 2 * overE, Dd = h.d + 2 * overE;
    const { g, R, ridge, hips } = hipRoofGeo(Wd, Dd, pitch);
    const yE = H - overE * Math.tan(pitch);
    f.add('cltile', g, 0, yE + 0.06, 0, { color: roofCol });
    ridgeY = yE + R;
    f.rod('clay', [ridge[0][0], yE + R + 0.1, ridge[0][2]], [ridge[1][0] + 0.001, yE + R + 0.1, ridge[1][2] + 0.001], 0.1, { color: 0xa85a38, seg: 6, lod: 'mid' });
    for (const [a, b] of hips) f.rod('clay', [a[0], yE + 0.12, a[2]], [b[0], yE + b[1] + 0.1, b[2]], 0.085, { color: 0xa85a38, seg: 6, lod: 'mid' });
    // the eaves' edge: a fascia of tile ends all round
    f.box('clay', Wd, 0.1, 0.06, 0, yE - 0.03, -Dd / 2, { color: 0x8a4a30, lod: 'mid' });
    f.box('clay', Wd, 0.1, 0.06, 0, yE - 0.03, Dd / 2, { color: 0x8a4a30, lod: 'mid' });
    f.box('clay', 0.06, 0.1, Dd, -Wd / 2, yE - 0.03, 0, { color: 0x8a4a30, lod: 'mid' });
    f.box('clay', 0.06, 0.1, Dd, Wd / 2, yE - 0.03, 0, { color: 0x8a4a30, lod: 'mid' });
    // the soffit under the eaves
    f.box('timber', Wd - 0.02, 0.04, overE, 0, yE - 0.06, -Dd / 2 + overE / 2, { color: 0x6a5038, lod: 'mid' });
    f.box('timber', Wd - 0.02, 0.04, overE, 0, yE - 0.06, Dd / 2 - overE / 2, { color: 0x6a5038, lod: 'mid' });
    if (!low && r() < 0.8) for (let x = -Wd / 2 + 0.25; x < Wd / 2 - 0.2; x += 0.5) for (const sz of [-1, 1]) { const [wx, wz] = toW(x, sz * (Dd / 2 + 0.03)); L.antefix.push({ x: wx, y: y0 + yE + 0.02, z: wz, ry: ry + (sz < 0 ? 0 : Math.PI), color: mixc2(0xb4603c, 0x9a5236, r()) }); }
  } else {
    const alongX = h.w >= h.d * 0.8;
    const Wl = alongX ? h.w : h.d, Dl = alongX ? h.d : h.w;
    const g2 = localFrame(wb, h.x, h.z, ry + (alongX ? 0 : Math.PI / 2), y0);
    ridgeY = gableRoof(g2, 'cltile', Wl, Dl, H, { pitch, overE, overG: 0.32, color: roofCol });
    g2.rod('clay', [-Wl / 2 - 0.32, ridgeY + 0.12, 0], [Wl / 2 + 0.32, ridgeY + 0.12, 0], 0.11, { color: 0xa85a38, seg: 6, lod: 'mid' });
    // the gable ends in render, a small vent under the ridge; a raking cornice of tiles
    for (const sg of [-1, 1]) {
      g2.add('clrender', gableEndGeo(Dl, ridgeY - H, sg), sg * Wl / 2, H, 0, { color: tone, paint: P });
      g2.box('stone', 0.06, 0.22, 0.4, sg * (Wl / 2 + 0.03), H + (ridgeY - H) * 0.55, 0, { color: 0x2a2018, lod: 'mid' });
    }
    // rafter ends under the eaves along both long sides, the eaves' fascia, antefixes
    for (let x = -Wl / 2 + 0.3; x < Wl / 2; x += 0.62) for (const sz of [-1, 1]) {
      const [wx, wz] = localFrameToW(h.x, h.z, ry + (alongX ? 0 : Math.PI / 2), x, sz * (Dl / 2 + 0.18));
      L.rafter.push({ x: wx, y: y0 + H - 0.1, z: wz, ry: ry + (alongX ? 0 : Math.PI / 2), color: 0x6a4e34 });
    }
    for (const sz of [-1, 1]) {
      const yE = H - overE * Math.tan(pitch);
      g2.box('clay', Wl + 0.64, 0.1, 0.06, 0, yE - 0.04, sz * (Dl / 2 + overE), { color: 0x8a4a30, lod: 'mid' });
      if (!low && r() < 0.7) for (let x = -Wl / 2 - 0.1; x < Wl / 2 + 0.2; x += 0.5) { const [wx, wz] = localFrameToW(h.x, h.z, ry + (alongX ? 0 : Math.PI / 2), x, sz * (Dl / 2 + overE + 0.03)); L.antefix.push({ x: wx, y: y0 + yE + 0.02, z: wz, ry: ry + (alongX ? 0 : Math.PI / 2) + (sz < 0 ? 0 : Math.PI), color: mixc2(0xb4603c, 0x9a5236, r()) }); }
    }
  }
  void ridgeY;
  // the door: a stone frame standing proud, the threshold, a step if the street is lower, the leaves
  const shopW = h.shop ? 2.6 + r() * 0.6 : 0;
  const dx = h.shop ? (r() < 0.5 ? -1 : 1) * (h.w / 2 - 1.3) : (r() - 0.5) * h.w * 0.4;
  const sx = h.shop ? (dx < 0 ? 1 : -1) * Math.min(h.w / 2 - shopW / 2 - 0.6, 1.2 + r()) : 0;
  const gDoor = lyAt(dx, front - 0.5), thr = Math.max(gDoor + 0.12, sockH - 0.32);
  const fm = midFrame(f);
  door(fm, dx, thr, front, 1.15 + r() * 0.2, 2.25 + r() * 0.2, r, tone);
  if (thr - gDoor > 0.2) f.box('stone', 1.6, thr - gDoor + 0.2, 0.5, dx, gDoor - 0.2, front - 0.32, { color: 0xc8bca4, lod: 'mid' });
  // windows: small and high on the ground floor; larger with shutters above
  const wins = [];
  const groundWinY = (gMax - y0) + 1.9;
  for (const lx of [-h.w * 0.32, h.w * 0.02, h.w * 0.32]) {
    if (Math.abs(lx - dx) < 1.3 || (h.shop && Math.abs(lx - sx) < shopW / 2 + 0.5)) continue;
    if (r() < 0.35) continue;
    wins.push([lx, groundWinY, 0.5, 0.45, 'grille']);
  }
  if (up) for (const lx of [-h.w * 0.3, 0, h.w * 0.3]) if (r() < 0.75) wins.push([lx + (r() - 0.5) * 0.4, up + 0.6, 0.66, 0.92, r() < 0.5 ? 'open' : 'shut']);
  // side windows
  for (const sd of [-1, 1]) for (let q = 0; q < (h.d > 9 ? 2 : 1); q++) if (r() < 0.8) wins.push([sd, (up ?? groundWinY - 0.6) + 0.55 + (q ? -1.6 : 0), 0.45 + r() * 0.15, 0.55, 'side']);
  for (const [lx, ly, ww, wh, kind] of wins) window_(fm, lx, ly, kind === 'side' ? null : front, ww, wh, kind, h, r, tone, L);
  // the shop: a wide opening, its counter with jars sunk in it, shutter boards, a tiled awning on brackets
  if (h.shop) shopFront(fm, sx, lyAt(sx, front - 0.6), front, shopW, r, tone, L, low);
  // the balcony along the upper floor's front, on beam ends, with its rail and a pent roof of tiles
  if (h.balcony && up) {
    const bw = h.w * 0.62, bx = (r() - 0.5) * (h.w - bw) * 0.5, by = up + 0.05, depth = 1.05;
    for (let x = -bw / 2; x <= bw / 2 + 0.01; x += bw / 5) fm.box('timber', 0.16, 0.18, depth + 0.3, bx + x, by - 0.18, front - depth / 2 - 0.1, { color: C.darkWood });
    fm.box('timber', bw, 0.06, depth, bx, by, front - depth / 2, { color: 0x7a5a3c });
    for (let x = -bw / 2; x <= bw / 2 + 0.01; x += 0.32) fm.box('timber', 0.05, 0.85, 0.05, bx + x, by + 0.06, front - depth + 0.04, { color: 0x6a4e34, lod: 'mid' });
    fm.box('timber', bw + 0.05, 0.07, 0.09, bx, by + 0.9, front - depth + 0.04, { color: 0x6a4e34, lod: 'mid' });
    for (const sd of [-1, 1]) for (let zz = 0; zz <= 1; zz++) fm.box('timber', 0.05, 0.85, 0.05, bx + sd * bw / 2, by + 0.06, front - 0.15 - zz * (depth - 0.3), { color: 0x6a4e34, lod: 'mid' });
    // its pent roof: posts up to a beam, tiles sloping out
    for (const sd of [-1, 1]) fm.box('timber', 0.1, 1.9, 0.1, bx + sd * (bw / 2 - 0.05), by + 0.06, front - depth + 0.08, { color: 0x6a4e34 });
    fm.box('timber', bw + 0.2, 0.14, 0.14, bx, by + 1.96, front - depth + 0.08, { color: C.darkWood });
    fm.add('cltile', boxGeo(bw + 0.5, 0.07, depth + 0.45, 2), bx, by + 2.25, front - depth / 2 - 0.12, { rx: 0.32, color: roofCol });
    // a cloth or two hung over the rail to air, pots of herbs
    if (r() < 0.8) fm.box('reed', 0.9, 0.55, 0.03, bx + (r() - 0.5) * bw * 0.5, by + 0.45, front - depth - 0.02, { color: mixc2(0xc8b890, 0xa85a3a, r() * 0.7), lod: 'mid' });
    for (let i = 0; i < 2; i++) { const px = bx + (r() - 0.5) * bw * 0.8; const [wx, wz] = toW(px, front - depth + 0.2); L.jar.push({ x: wx, y: y0 + by + 0.06, z: wz, s: 0.5, color: C.terracotta }); L.shrubs.push({ x: wx, y: y0 + by + 0.25, z: wz, s: 0.45, color: 0x6a8a48 }); }
  }
  // a stone bench by the door, a pot plant, jars, a vine up the wall on some
  if (r() < 0.6) {
    const bx = dx + (dx > 0 ? -1.6 : 1.6);
    if (Math.abs(bx) < h.w / 2 - 0.8 && !(h.shop && Math.abs(bx - sx) < shopW / 2 + 0.5)) f.box('stone', 1.3, 0.42, 0.42, bx, lyAt(bx, front - 0.3), front - 0.22, { color: 0xc8bca4, lod: 'mid' });
  }
  for (let i = 0; i < 2; i++) if (r() < 0.55) { const px = dx + (i ? 0.9 : -0.9); const [wx, wz] = toW(px, front - 0.3); L.jar.push({ x: wx, y: gy(wx, wz), z: wz, s: 0.8 + r() * 0.5, ry: r() * 6, color: mixc2(C.terracotta, 0x9a5a3a, r()) }); if (r() < 0.6) L.shrubs.push({ x: wx, y: gy(wx, wz) + 0.3, z: wz, s: 0.55 + r() * 0.3, color: mixc2(0x6a8a48, 0x4a6a3a, r()) }); }
  if (r() < 0.35) {
    const vx = dx + (r() < 0.5 ? -1 : 1) * 0.9;
    for (let i = 0; i < 6; i++) { const [wx, wz] = toW(vx + (r() - 0.5) * 1.2, front - 0.12); L.vine.push({ x: wx, y: gy(wx, wz) + 0.3 + i * 0.45, z: wz, ry: ry + (r() - 0.5) * 0.6, s: 0.8 + r() * 0.4, color: lin(0xffffff, 0.75 + r() * 0.3) }); }
  }
  // weeds at the wall's foot all round
  for (let i = 0; i < (low ? 4 : 10); i++) {
    const side = Math.floor(r() * 4), t = r() - 0.5;
    const [lx, lz] = side === 0 ? [t * h.w, front - 0.12] : side === 1 ? [t * h.w, h.d / 2 + 0.12] : side === 2 ? [-h.w / 2 - 0.12, t * h.d] : [h.w / 2 + 0.12, t * h.d];
    const [wx, wz] = toW(lx, lz);
    L.weeds.push({ x: wx, y: gy(wx, wz) - 0.02, z: wz, ry: r() * 3, sx: 0.5 + r() * 0.5, sy: 0.3 + r() * 0.4, sz: 0.5 + r() * 0.5, color: lin(0xffffff, 0.8 + r() * 0.3) });
  }
  void toneD;
}
/** The same frame, its pieces in the mid band unless they say otherwise (details that need not be seen from afar). */
function midFrame(f) {
  return { ...f, box: (k, w, h, d, x, y, z, o = {}) => f.box(k, w, h, d, x, y, z, { lod: 'mid', ...o }), add: (k, g, x, y, z, o = {}) => f.add(k, g, x, y, z, { lod: 'mid', ...o }), rod: (k, a, b, rr, o = {}) => f.rod(k, a, b, rr, { lod: 'mid', ...o }) };
}
function localFrameToW(x, z, ry, lx, lz) { const c = Math.cos(ry), s = Math.sin(ry); return [x + lx * c + lz * s, z - lx * s + lz * c]; }

/** A doorway in a front wall (face at lz = front): a stone frame proud of the wall, a lintel, the leaves of a timber door, a dark gap above. */
function door(f, dx, thr, front, w, hgt, r, tone) {
  const fz = front - 0.1;
  f.box('stone', w + 0.5, 0.3, 0.22, dx, thr + hgt, fz, { color: 0xd8ccb0 });
  for (const sd of [-1, 1]) f.box('stone', 0.25, hgt, 0.18, dx + sd * (w / 2 + 0.12), thr, fz + 0.02, { color: 0xd0c4a8 });
  f.box('stone', w + 0.55, 0.12, 0.42, dx, thr - 0.12, front - 0.14, { color: 0xc4b89c, lod: 'mid' });
  // the leaves in the reveal (the frame stands proud of them); an open door shows the dark room and a curtain half drawn
  const open = r() < 0.35;
  if (open) {
    f.box('stone', w, hgt, 0.02, dx, thr, front - 0.012, { color: 0x100a06 });
    const cg = new THREE.PlaneGeometry(w * 0.6, hgt - 0.1, 6, 1), cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.03 * Math.sin(cp.getX(i) * 22));
    cg.computeVertexNormals();
    f.add('reed', cg, dx + w * 0.18, thr + hgt / 2, front - 0.04, { ry: Math.PI, color: r() < 0.5 ? 0xb85a3a : 0xc8b890, lod: 'mid' });
  } else {
    const col = r() < 0.3 ? 0x4a5a4a : mixc2(0x6a4a30, 0x8a6040, r());
    for (const sd of [-1, 1]) f.box('timber', w / 2 - 0.02, hgt - 0.05, 0.05, dx + sd * w / 4, thr, front - 0.035, { color: col });
    for (const sd of [-1, 1]) for (const yy of [0.4, 1.25]) f.box('timber', w / 2 - 0.16, 0.6, 0.02, dx + sd * w / 4, thr + yy, front - 0.07, { color: mixc2(col, 0x000000, 0.15), lod: 'near' });
    f.box('clay', 0.06, 0.06, 0.04, dx + 0.08, thr + 1.05, front - 0.08, { color: 0x8a6a30, lod: 'near' });
  }
  f.box('stone', w, 0.1, 0.04, dx, thr + hgt - 0.1, front - 0.07, { color: 0x2a2018, lod: 'mid' });
  void tone;
}

/** A window: the dark opening, a stone sill proud of the wall, a lintel; a grille, or shutters open or shut; a rain run under the sill. */
function window_(f, lx, ly, front, ww, wh, kind, h, r, tone, L) {
  if (kind === 'side') {
    const sx = lx * (h.w / 2), lz = (r() - 0.5) * h.d * 0.6, sg = lx;
    f.box('stone', 0.02, wh, ww, sx + sg * 0.005, ly, lz, { color: 0x18120c, lod: 'mid' });
    f.box('stone', 0.14, 0.07, ww + 0.16, sx + sg * 0.05, ly - 0.07, lz, { color: 0xd8ccb0, lod: 'mid' });
    for (let i = 1; i < 4; i++) f.box('timber', 0.03, wh, 0.03, sx + sg * 0.02, ly, lz - ww / 2 + (i * ww) / 4, { color: 0x3a2a1c, lod: 'near' });
    f.add('clrender', tinted(streakGeo(ww * 0.8, 1.0 + r() * 0.6, 0.78), tone), sx + sg * 0.012, ly - 0.08, lz, { ry: sg * Math.PI / 2, lod: 'mid' });
    return;
  }
  const fz = front;
  f.box('stone', ww, wh, 0.02, lx, ly, fz - 0.005, { color: 0x18120c, lod: 'mid' });
  f.box('stone', ww + 0.22, 0.08, 0.16, lx, ly - 0.08, fz - 0.06, { color: 0xd8ccb0, lod: 'mid' });
  f.box('stone', ww + 0.16, 0.12, 0.06, lx, ly + wh, fz - 0.02, { color: 0xd0c4a8, lod: 'mid' });
  if (kind === 'grille') {
    for (let i = 1; i < 4; i++) f.box('timber', 0.03, wh, 0.03, lx - ww / 2 + (i * ww) / 4, ly, fz - 0.03, { color: IRON, lod: 'near' });
    f.box('timber', ww, 0.03, 0.03, lx, ly + wh / 2, fz - 0.03, { color: IRON, lod: 'near' });
  } else if (kind === 'open') {
    for (const sd of [-1, 1]) f.box('timber', ww / 2, wh, 0.04, lx + sd * (ww / 2 + ww / 4 * 0.9), ly, fz - 0.12, { ry: sd * 0.5, color: mixc2(0x5a6a4a, 0x7a5a3a, r()), lod: 'mid' });
  } else {
    const col = mixc2(0x5a6a4a, 0x7a5a3a, r());
    for (const sd of [-1, 1]) f.box('timber', ww / 2 - 0.01, wh, 0.04, lx + sd * ww / 4, ly, fz - 0.03, { color: col, lod: 'mid' });
    for (let i = 0; i < 4; i++) f.box('timber', ww - 0.05, 0.02, 0.01, lx, ly + 0.1 + i * wh / 4.2, fz - 0.055, { color: mixc2(col, 0x000000, 0.25), lod: 'near' });
  }
  // a rain run down the render from the sill's ends
  f.add('clrender', tinted(streakGeo(ww * 0.9, 0.9 + r() * 0.9, 0.76 + r() * 0.08), tone), lx, ly - 0.08, fz - 0.012, { ry: Math.PI, lod: 'mid' });
  void L;
}

/** A shop front (taberna): its wide opening dark inside, a masonry counter with jars sunk in it and a marble top, shutter boards, a tiled awning on timber brackets, goods. */
function shopFront(f, sx, gyl, front, w, r, tone, L, low) {
  const ho = 2.7;
  f.box('stone', w, ho, 0.02, sx, gyl, front - 0.005, { color: 0x120c08 });
  // a timber lintel beam over the opening, the shutter groove in the threshold
  f.box('timber', w + 0.4, 0.26, 0.22, sx, gyl + ho, front - 0.06, { color: C.darkWood });
  f.box('stone', w + 0.2, 0.1, 0.5, sx, gyl, front - 0.22, { color: 0xb8ac94, lod: 'mid' });
  // the L-shaped counter: rendered and painted, its marble top, the mouths of the jars sunk in it
  const cw = w * 0.62, cxp = sx + (r() < 0.5 ? -1 : 1) * (w - cw) / 2 * 0.8;
  f.box('clrender', cw, 0.92, 0.46, cxp, gyl, front - 0.25, { color: tintFor(r() < 0.5 ? 0x9a4a32 : 0xd8c8a8, BASE.render) });
  f.box('stone', cw + 0.06, 0.06, 0.52, cxp, gyl + 0.92, front - 0.25, { color: 0xeee8dc });
  for (let i = 0; i < 3; i++) { const jx = cxp - cw / 2 + 0.35 + i * (cw - 0.7) / 2; f.add('stone', cylGeo(0.17, 0.17, 0.02, 12, 1), jx, gyl + 0.97, front - 0.26, { color: 0x1a120c, lod: 'mid' }); f.add('clay', new THREE.TorusGeometry(0.18, 0.025, 4, 12).rotateX(Math.PI / 2), jx, gyl + 0.975, front - 0.26, { color: 0xa86a44, lod: 'near' }); }
  // on the counter: a jug, cups; shelves inside with jars; goods hung at the opening
  for (let i = 0; i < 2; i++) if (r() < 0.8) { const [x, z] = f.toWorld(cxp + (r() - 0.5) * cw * 0.6, front - 0.32); L.jar.push({ x, y: f.y0 + gyl + 0.95, z, s: 0.5 + r() * 0.25, ry: r() * 6, color: mixc2(C.terracotta, 0xd8b88a, r()) }); }
  for (let i = 0; i < 4; i++) { const [x, z] = f.toWorld(sx - w / 2 + 0.4 + i * (w - 0.8) / 3, front + 0.35); L.amphMid.push({ x, y: f.y0 + gyl + 1.5, z, s: 0.7, rx: 0, color: mixc2(C.amphora, 0xb87048, r()) }); }
  // shutter boards stacked at the side of the opening
  for (let i = 0; i < (low ? 2 : 4); i++) f.box('timber', 0.26, 2.3, 0.05, sx + w / 2 + 0.18 + i * 0.03, gyl + 0.02, front - 0.12 - i * 0.06, { rz: 0.1, color: mixc2(0x7a5a3c, 0x5a4430, r()), lod: 'mid' });
  // the awning: brackets from the wall, tiles sloping out over the street
  const ay = gyl + ho + 0.55, ad = 1.25;
  for (const sd of [-1, 1]) { f.box('timber', 0.1, 0.1, ad, sx + sd * (w / 2 + 0.1), ay - 0.12, front - ad / 2, { color: C.darkWood }); f.rod('timber', [sx + sd * (w / 2 + 0.1), ay - 0.75, front - 0.02], [sx + sd * (w / 2 + 0.1), ay - 0.12, front - ad * 0.7], 0.04, { color: C.darkWood, lod: 'mid' }); }
  f.add('cltile', boxGeo(w + 0.6, 0.07, ad + 0.2, 2), sx, ay + 0.12, front - ad / 2 - 0.05, { rx: 0.3, color: tintFor(mixc2(0xb4603c, 0x9a5236, r()), BASE.roof) });
  f.box('clay', w + 0.6, 0.08, 0.05, sx, ay - 0.12, front - ad - 0.14, { color: 0x8a4a30, lod: 'mid' });
  void tone;
}

/** The hall's portal gate and the walls of the yard from outside, the fountain, the conduit to the race. */
function yardOutside(wb, gy, r, L, room) {
  const { x0, x1, z0, z1, height: Hh } = room.size, T = 0.4;
  // a coping of tiles along the top of the yard's high walls, so the walls read as a town wall's
  const cope = (x, z, w, d) => { wb.box('cltile', w + 0.2, 0.08, d + 0.3, x, Hh + 0.12, z, { color: tintFor(0xa85a38, BASE.roof) }); wb.box('clay', w + 0.05, 0.16, 0.2, x, Hh + 0.16, z, { color: 0x9a5236 }); };
  cope(x0 - T / 2, (z0 + z1) / 2, T, z1 - z0 + 2 * T);
  cope(x1 + T / 2, (z0 + z1) / 2, T, z1 - z0 + 2 * T);
  cope((x0 + x1) / 2, z1 + T / 2, x1 - x0, T);
  // a plinth course round the outside, damp and splashed; putlog holes in rows; rain runs from the coping
  const pl = [[x0 - T - 0.06, (z0 + z1) / 2, 0.14, z1 - z0 + 2 * T], [x1 + T + 0.06, (z0 - 0.6) / 2 - 3.8, 0.14, z1 - z0 + 2 * T - 7.6], [x1 + T + 0.06, -2.8, 0.14, 5.6]];
  for (const [a, b] of [[x0 - T - 0.1, -5.75], [-3.45, -2.45], [2.45, 3.45], [5.75, x1 + T + 0.1]]) pl.push([(a + b) / 2, z1 + T + 0.06, b - a, 0.14]);
  for (const [x, z, w, d] of pl) {
    wb.box('stone', w, 0.55, d, x, gy(x, z) - 0.3, z, { color: 0x9a8e78, segs: [Math.max(1, Math.ceil(w / 1.5)), 1, Math.max(1, Math.ceil(d / 1.5))], paint: (xx, yy, zz) => (yy - gy(xx, zz) < 0.1 ? 0.7 : 0.9) });
  }
  for (let zz = z0 + 1; zz < z1 - 0.5; zz += 1.9) for (const [xx, sg] of [[x0 - T - 0.005, -1], [x1 + T + 0.005, 1]]) for (const yy of [2.2, 4.3]) {
    if (sg > 0 && Math.abs(zz + 6.6) < 1.4 && yy < 3) continue;
    wb.box('stone', 0.02, 0.16, 0.16, xx, yy, zz, { color: 0x2a2018, lod: 'near' });
  }
  for (let i = 0; i < 14; i++) {
    const side = i % 3, t = r();
    if (side === 2) { const xx = x0 + 0.5 + t * (x1 - x0 - 1); if (Math.abs(xx) < 3 || Math.abs(Math.abs(xx) - 4.6) < 1.3) continue; wb.add('stone', streakGeo(0.4 + r() * 0.5, 1.6 + r() * 2.4, 0.78), { x: xx, y: Hh - 0.02, z: z1 + T + 0.006 }, { lod: 'mid' }); }
    else { const zz = z0 + 0.5 + t * (z1 - z0 - 1), xx = side ? x1 + T + 0.006 : x0 - T - 0.006; if (side && Math.abs(zz + 6.6) < 1.2) continue; wb.add('stone', streakGeo(0.4 + r() * 0.5, 1.6 + r() * 2.4, 0.78), { x: xx, y: Hh - 0.02, z: zz, ry: side ? Math.PI / 2 : -Math.PI / 2 }, { lod: 'mid' }); }
  }
  // the street fountain on the back of the arch: a pier of ashlar with a pediment, a carved head
  // spouting into a basin of four slabs, the kerb worn by buckets
  const F = FOUNTAIN;
  wb.box('stone', 4.8, 4.6, 0.7, 0, -0.4, 1.65, { color: 0xd8ccb0, segs: [4, 4, 1], paint: weather(gy, { foot: 1.2 }) });
  for (const sd of [-1, 1]) {
    wb.box('stone', 0.6, 4.6, 1.5, sd * 2.1, -0.4, 0.75, { color: 0xd4c8ac });
    wb.box('stone', 0.5, 3.2, 0.1, sd * 1.7, 0.4, 2.05, { color: 0xe0d4bc, lod: 'mid' });
    wb.add('stone', latheGeo([[0, 0], [0.32, 0], [0.32, 0.12], [0.26, 0.2], [0.3, 0.3], [0, 0.3]], 4, 1), { x: sd * 1.7, y: 0.25, z: 2.05, ry: Math.PI / 4, sz: 0.4 }, { color: 0xd8ccb0, lod: 'mid' });
  }
  wb.box('stone', 4.9, 0.3, 0.9, 0, 4.2, 1.7, { color: 0xe0d4bc });
  {
    const pd = new THREE.Shape(); pd.moveTo(-2.5, 0); pd.lineTo(2.5, 0); pd.lineTo(0, 0.9); pd.lineTo(-2.5, 0);
    const g = new THREE.ExtrudeGeometry(pd, { depth: 0.5, bevelEnabled: false });
    wb.add('stone', g, { x: 0, y: 4.5, z: 1.5 }, { color: 0xd8ccb0 });
  }
  wb.box('stone', 2.2, 0.06, 0.04, 0, 4.0, 2.03, { color: 0x9a3a2a, lod: 'mid' });
  // the basin of four slabs, water in it, the spout
  const bz = F.z, by = gy(0, bz);
  wb.box('stone', F.w, F.h, 0.16, 0, by - 0.2, bz + F.d / 2 - 0.08, { color: 0xc8bca4, paint: (x, y) => (y - by > F.h - 0.25 ? 1.08 : 0.92) });
  for (const sd of [-1, 1]) wb.box('stone', 0.16, F.h, F.d, sd * (F.w / 2 - 0.08), by - 0.2, bz, { color: 0xc8bca4 });
  wb.box('stone', F.w, F.h, 0.16, 0, by - 0.2, bz - F.d / 2 + 0.08, { color: 0xc8bca4 });
  wb.add('channel', new THREE.PlaneGeometry(F.w - 0.3, F.d - 0.3).rotateX(-Math.PI / 2), { x: 0, y: by + F.h - 0.32, z: bz }, { color: 0xffffff, fx: 0.15 });
  wb.add('stone', lumpGeo(0.2, 3, { sy: 1.2, sz: 0.7, rough: 0.12, detail: 1 }), { x: 0, y: 1.55, z: 2.06 }, { color: 0xd0c4a8 });
  wb.add('channel', fxBy(fallGeo(0.08, 1.08, 0.3), () => 0.8), { x: 0, y: by + F.h - 0.33, z: 2.2 }, { color: 0xffffff });
  // the conduit bringing the town's water to the yard's race: a stone channel on a low wall, down the outside of the west wall
  wb.box('stone', 0.6, 2.55, 0.6, x0 - 0.75, gy(x0 - 0.75, z0 + 0.3) - 0.3, z0 + 0.3, { color: 0xc8b48a, paint: weather(gy) });
  wb.box('stone', 0.7, 0.3, 4.6, x0 - 0.75, 1.35, z0 + 2.9, { color: 0xd0bc94 });
  wb.box('stone', 0.6, 1.4, 0.5, x0 - 0.75, gy(x0 - 0.75, z0 + 5) - 0.2, z0 + 5, { color: 0xc8b48a, paint: weather(gy) });
  wb.add('channel', new THREE.PlaneGeometry(0.3, 4.4).rotateX(-Math.PI / 2), { x: x0 - 0.75, y: 1.62, z: z0 + 2.9 }, { color: 0xffffff, fx: 0.3 });
  void L;
}

/** Falling water: a sheet w wide dropping h, bulging out as it falls (u down it). */
function fallGeo(w, h, out = 0.2) {
  const g = new THREE.PlaneGeometry(w, h, 1, 8);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + h / 2, t = 1 - y / h;
    p.setXYZ(i, p.getX(i), y, out * Math.sin(t * Math.PI * 0.5));
    uv.setXY(i, t * h * 2, p.getX(i));
  }
  g.computeVertexNormals();
  return g;
}

/** The stone yard outside the yard's north wall: blocks on timber bearers, drums, a capital roughed out, chips, tools, a sledge with rollers. */
function stoneYard(wb, gy, r, L) {
  for (const [x, z, w, d, h, ry] of STONE_YARD) {
    const y = gy(x, z);
    const f = localFrame(wb, x, z, ry ?? 0, y);
    const drum = w < 1.3 && Math.abs(w - d) < 0.05;
    if (drum) {
      f.add('rock', cylGeo(w / 2, w / 2, h, 22, 1.1), 0, h / 2, 0, { color: mixc2(C.limestone, 0xe8e0cc, r()) });
      f.box('stone', 0.14, 0.02, 0.14, 0, h, 0, { color: 0x3a3028, lod: 'near' });
      continue;
    }
    for (const sd of [-1, 1]) f.box('timber', 0.16, 0.14, d + 0.3, sd * w * 0.32, -0.05, 0, { color: 0x5a4430 });
    f.add('rock', boxGeo(w, h, d, 1.1, [2, 2, 2]), 0, 0.09 + h / 2, 0, { color: mixc2(C.limestone, 0xe4dcc8, r()), paint: (xx, yy) => (yy - y < 0.3 ? 0.84 : 1) });
    // the lewis hole on its top, and the masons' marks
    f.box('stone', 0.16, 0.012, 0.06, (r() - 0.5) * 0.4, 0.09 + h, (r() - 0.5) * 0.2, { color: 0x2a2018, lod: 'near' });
  }
  // a capital roughed out, a drum fluted half way, a column base
  const Cp = PROPS.capital, Cb = PROPS.base;
  wb.add('rock', latheGeo([[0, 0], [0.5, 0], [0.5, 0.14], [0.42, 0.18], [0.4, 0.28], [0.58, 0.48], [0.66, 0.54], [0.66, 0.7], [0, 0.7]], 22, 1.5), { x: Cp.x, y: gy(Cp.x, Cp.z), z: Cp.z, ry: 0.3 }, { color: C.limestone });
  wb.add('rock', doricColumn(0.9, 0.42, 30), { x: Cb.x, y: gy(Cb.x, Cb.z), z: Cb.z }, { color: 0xe4dcc8 });
  // chips round the blocks, a sledge on rollers, tools left lying, a basket of chips, a water bucket
  for (let i = 0; i < 260; i++) { const x = -8 + r() * 16, z = -28 + r() * 11.5; L.chips.push({ x, y: gy(x, z) + 0.01, z, rx: r() * 3, ry: r() * 3, s: 0.4 + r() * 1.2, color: mixc2(C.limestone, 0xc8bca0, r()) }); }
  const sz = PROPS.sledge.z, sx = PROPS.sledge.x, sy = gy(sx, sz);
  for (const sd of [-1, 1]) wb.box('timber', 0.16, 0.18, 3.0, sx + sd * 0.55, sy, sz, { ry: Math.PI / 2 - 0.05, color: 0x6a4e34 });
  for (let i = 0; i < 4; i++) wb.add('timber', cylGeo(0.09, 0.09, 1.4, 8, 1), { x: sx - 1.6 + i * 1.1, y: sy + 0.09, z: sz + 1.4 + (r() - 0.5) * 0.3, rz: Math.PI / 2, ry: 0.05 }, { color: 0x7a6044, lod: 'mid' });
  wb.add('rock', boxGeo(1.6, 0.9, 1.0, 1.1), { x: sx, y: sy + 0.62, z: sz, ry: 0.04 }, { color: 0xe0d8c4 });
  for (let i = 0; i < 3; i++) wb.box('timber', 1.5, 0.06, 0.06, sx - 1.2 + i * 0.6, sy + 0.03, sz - 1.0, { ry: r(), color: 0x7a5a3a, lod: 'near' });
  L.basket.push({ x: 1.4, y: gy(1.4, -24.6), z: -24.6, s: 1.0, color: 0xb09868 });
  L.coil.push({ x: -2.8, y: gy(-2.8, -25.4), z: -25.4, s: 1.0, color: C.rope });
  L.bowl.push({ x: -4.0, y: gy(-4.0, -24.2), z: -24.2, s: 1.4, color: 0x7a5a3a });
  // a crowbar and a mallet propped against a block, a square on top of one
  wb.rod('timber', [-6.5, gy(-6.5, -21.0), -21.0], [-6.1, gy(-6.5, -21) + 1.3, -21.3], 0.022, { color: IRON, lod: 'near' });
  wb.add('timber', latheGeo([[0, 0], [0.07, 0], [0.075, 0.18], [0, 0.19]], 10, 0.5), { x: 3.9, y: gy(3.9, -22.6) + 1.6, z: -22.6, rz: Math.PI / 2 }, { color: 0x8a6a44, lod: 'near' });
}

/** Paving: the main street in basalt with its kerbs and sidewalk; the lanes to the quay paved; the lanes up the hill in beaten earth with stone steps. */
function streets(wb, gy, r, L) {
  const S = STREET, zc = (S.z0 + S.z1) / 2;
  const pv = (pts, w, lift = 0.035) => wb.add('clbasalt', strip(pts, w, (x, z) => gy(x, z) + lift, { tile: 3, step: 1 }), {}, { color: tintFor(0x5c5a54, BASE.basalt), paint: (x, y, z) => 0.92 + 0.12 * Math.sin(x * 0.6 + z * 0.9) * Math.sin(x * 0.13) });
  pv([[S.x0, zc], [S.x1, zc]], S.z1 - S.z0);
  // the kerb stones along the street's south side, and the sidewalk of limestone slabs behind them
  for (let x = S.x0 + 0.3; x < S.x1 - 0.3; x += 1.1 + r() * 0.4) {
    if (Math.abs(x + 17) < 2.2 || Math.abs(x - 22) < 2.2) continue;
    const y = gy(x, S.z1 + 0.15);
    wb.box('stone', 1.0 + r() * 0.3, 0.32, 0.26, x, y - 0.2, S.z1 + 0.14, { ry: (r() - 0.5) * 0.04, color: mixc2(0xb8b0a0, 0x9a948a, r()) });
  }
  wb.add('stone', strip([[S.x0, S.z1 + 1.15], [S.x1, S.z1 + 1.15]], 1.7, (x, z) => gy(x, z) + 0.06, { tile: 1.5, step: 1 }), {}, { color: 0xa49a86, paint: (x, y, z) => 0.85 + 0.15 * Math.sin(x * 2.1) * Math.sin(z * 3.3 + x) });
  // the north side: slabs along the yard's wall and the bakery's front, kerbed
  wb.add('stone', strip([[-14, 2.3], [10, 2.3]], 1.9, (x, z) => gy(x, z) + 0.045, { tile: 1.5, step: 1 }), {}, { color: 0xa49a86 });
  // the lanes to the quay, paved; the cross lanes up the hill, beaten earth with a run of rough steps where steep
  for (const ln of LANES.slice(3)) pv(ln.line, ln.w);
  void L;
}

/** The warehouse (horrea): a long block of rendered rubble with brick quoins and a brick-framed doorway with a pediment, slit windows, a hip roof. */
function horrea(wb, gy, r, L) {
  const H = HORREA, x = (H.x0 + H.x1) / 2, z = (H.z0 + H.z1) / 2, w = H.x1 - H.x0, d = H.z1 - H.z0;
  const y0 = Math.min(gy(H.x0, H.z0), gy(H.x1, H.z1), gy(H.x0, H.z1), gy(H.x1, H.z0)) - 0.35;
  const f = localFrame(wb, x, z, Math.PI, y0);
  const Hh = H.h + 0.5, tone = tintFor(0xd8c8a8, BASE.render);
  f.box('stone', w + 0.14, 0.9, d + 0.14, 0, 0, 0, { color: 0xa89c84, paint: (xx, yy, zz) => (yy - gy(xx, zz) < 0.25 ? 0.72 : 0.92) });
  f.box('clrender', w, Hh - 0.9, d, 0, 0.9, 0, { color: tone, segs: [Math.ceil(w / 0.8), Math.ceil(Hh / 0.5), Math.ceil(d / 0.8)], paint: weather(gy, { foot: 1.2, north: (xx, zz) => zz < z - d / 2 + 0.2 }) });
  // brick quoins at the corners and bands of brick (opus mixtum)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let yy = 0.9; yy < Hh - 0.3; yy += 0.5) f.box('clay', 0.7 + (Math.round(yy * 2) % 2) * 0.3, 0.42, 0.04, sx * (w / 2 - 0.4), yy, sz * (d / 2 + 0.01), { color: mixc2(0xa8603e, 0x8a4a30, r()), lod: 'mid' });
  for (const yy of [2.6, 4.6]) { f.box('clay', w + 0.04, 0.2, d + 0.04, 0, yy, 0, { color: 0x9a5236, lod: 'mid' }); }
  // the great doorway on the street, in brick with a pediment; its timber doors, one leaf open
  const fz = -d / 2;
  f.box('clay', 3.6, 3.8, 0.3, 0, 0.9 - 0.9, fz - 0.12, { color: 0xa45c3a });
  f.box('stone', 2.4, 3.2, 0.05, 0, 0.3, fz - 0.28, { color: 0x100a06 });
  f.box('timber', 1.2, 3.1, 0.1, -0.62, 0.3, fz - 0.33, { color: 0x6a4a30 });
  f.box('timber', 0.1, 3.1, 1.2, 1.2, 0.3, fz - 0.9, { color: 0x6a4a30 });
  {
    const pd = new THREE.Shape(); pd.moveTo(-2.1, 0); pd.lineTo(2.1, 0); pd.lineTo(0, 0.85); pd.lineTo(-2.1, 0);
    f.add('clay', new THREE.ExtrudeGeometry(pd, { depth: 0.45, bevelEnabled: false }), 0, 3.85, fz - 0.42, { color: 0xb06644 });
    f.box('stone', 4.3, 0.14, 0.5, 0, 3.72, fz - 0.2, { color: 0xd8ccb0 });
  }
  // slit windows high up all round
  for (let xx = -w / 2 + 2; xx < w / 2 - 1.5; xx += 2.6) for (const sz of [-1, 1]) { if (sz < 0 && Math.abs(xx) < 2.6) continue; f.box('stone', 0.22, 0.9, 0.02, xx, Hh - 1.6, sz * (d / 2 + 0.006), { color: 0x16100a, lod: 'mid' }); }
  // the roof
  const { g, R, ridge } = hipRoofGeo(w + 0.9, d + 0.9, 0.34);
  f.add('cltile', g, 0, Hh - 0.1, 0, { color: tintFor(0xa85a38, BASE.roof) });
  f.rod('clay', [ridge[0][0], Hh - 0.1 + R + 0.1, ridge[0][2]], [ridge[1][0] + 0.001, Hh - 0.1 + R + 0.1, ridge[1][2]], 0.11, { color: 0xa05436, seg: 6, lod: 'mid' });
  // a loading door on the lane side, a hoist beam over it, sacks and amphorae
  f.box('stone', 1.8, 2.4, 0.04, w / 2 - 2.4, 0.95, d / 2 + 0.02, { color: 0x100a06 });
  for (let i = 0; i < 4; i++) { const [wx, wz] = f.toWorld(-w / 2 - 0.5, -2 + i * 0.6); L.sack.push({ x: wx, y: gy(wx, wz) + 0.22, z: wz, ry: r() * 3, s: 1, color: 0xd0c0a0 }); }
}

/** The bakery: the oven house on the street with its counter, its domed oven and the flue above it; the walled court of its donkey mills. */
function bakery(wb, gy, r, L, low) {
  const Bk = BAKERY;
  const ox = (Bk.x0 + Bk.split) / 2, oz = (Bk.z0 + Bk.z1) / 2, ow = Bk.split - Bk.x0, od = Bk.z1 - Bk.z0;
  // the oven house is a house turned to face the street (south)
  house(wb, gy, { x: ox, z: oz, w: ow, d: od, ry: Math.PI, h: Bk.h, shop: true, roof: 'gable', tone: 0xe0d0b0 }, chance(91), L, low);
  // the flue over the oven, rising through the roof at the back
  const fx = ox - 3, fzz = oz - od / 2 + 2.2, fy = gy(fx, fzz);
  wb.box('clay', 0.9, Bk.h + 3.2, 0.9, fx, fy - 0.3, fzz, { color: 0xa45a3a, segs: [1, 6, 1], paint: (x, y) => (y > fy + Bk.h + 1.5 ? 0.6 : 1) });
  wb.box('clay', 1.1, 0.14, 1.1, fx, fy + Bk.h + 2.9, fzz, { color: 0x8a4a30 });
  // the court: rendered walls with a tiled coping; the gate on the street
  const cx0 = Bk.split, cx1 = Bk.x1, cz0 = Bk.z0, cz1 = Bk.z1, ch = Bk.court;
  const wall = (x, z, w, d) => { const y = Math.min(gy(x - w / 2, z - d / 2), gy(x + w / 2, z + d / 2)) - 0.3; wb.box('clrender', w, ch + 0.3, d, x, y, z, { color: tintFor(0xd8c8a8, BASE.render), segs: [Math.max(1, Math.ceil(w / 0.8)), 4, Math.max(1, Math.ceil(d / 0.8))], paint: weather(gy) }); wb.box('cltile', w + 0.2, 0.08, d + 0.3, x, y + ch + 0.35, z, { color: tintFor(0xa85a38, BASE.roof), lod: 'mid' }); };
  wall((cx0 + cx1) / 2, cz0 + 0.3, cx1 - cx0, 0.6);
  wall(cx1 - 0.3, (cz0 + cz1) / 2, 0.6, cz1 - cz0);
  wall((cx0 + Bk.gate[0]) / 2, cz1 - 0.3, Bk.gate[0] - cx0, 0.6);
  wall((Bk.gate[1] + cx1) / 2, cz1 - 0.3, cx1 - Bk.gate[1], 0.6);
  // the gate's posts and lintel
  for (const gx of Bk.gate) wb.box('stone', 0.45, ch + 0.6, 0.7, gx, gy(gx, cz1) - 0.3, cz1 - 0.3, { color: 0xd0c4a8 });
  wb.box('timber', Bk.gate[1] - Bk.gate[0] + 0.6, 0.3, 0.6, (Bk.gate[0] + Bk.gate[1]) / 2, gy((Bk.gate[0] + Bk.gate[1]) / 2, cz1) + ch, cz1 - 0.3, { color: C.darkWood });
  // the court's paving of basalt chips, the mills: a cone (meta) and an hourglass runner (catillus) of grey lava on a round base,
  // the timber frame through the runner's waist for the donkey's bar
  wb.add('clbasalt', new THREE.PlaneGeometry(cx1 - cx0 - 1.2, cz1 - cz0 - 1.2).rotateX(-Math.PI / 2), { x: (cx0 + cx1) / 2, y: gy((cx0 + cx1) / 2, (cz0 + cz1) / 2) + 0.03, z: (cz0 + cz1) / 2 }, { color: tintFor(0x6a665e, BASE.basalt) });
  for (const [mx, mz] of BAKERY_MILLS) {
    const y = gy(mx, mz);
    wb.add('stone', cylGeo(0.95, 1.0, 0.45, 20, 1.5), { x: mx, y: y + 0.2, z: mz }, { color: 0xc8bca4 });
    wb.add('rock', latheGeo([[0, 0], [0.42, 0], [0.42, 0.05], [0.12, 0.9], [0, 0.95]], 18, 1), { x: mx, y: y + 0.45, z: mz }, { color: C.basaltStone });
    wb.add('rock', latheGeo([[0.46, 0], [0.24, 0.46], [0.46, 0.92], [0.4, 0.94], [0.18, 0.46], [0.4, 0.02]], 18, 1), { x: mx, y: y + 0.55, z: mz }, { color: 0x58554e });
    wb.box('timber', 1.8, 0.12, 0.14, mx, y + 0.98, mz, { color: C.darkWood, lod: 'mid' });
    wb.rod('timber', [mx + 0.9, y + 1.0, mz], [mx + 2.4, y + 0.9, mz + 0.3], 0.05, { color: 0x7a5a3a, lod: 'mid' });
    wb.add('earth', new THREE.RingGeometry(1.5, 2.6, 24).rotateX(-Math.PI / 2), { x: mx, y: y + 0.035, z: mz }, { color: tintFor(0x8a7a60, 0x8a6c4c), lod: 'mid' });
  }
  // sacks of grain and flour, a heap of firewood for the oven, a water trough
  for (let i = 0; i < 7; i++) { const x = cx1 - 1.4 - (i % 3) * 0.6, z = cz0 + 1.2 + Math.floor(i / 3) * 0.6; L.sack.push({ x, y: gy(x, z) + 0.22 + (i > 5 ? 0.4 : 0), z, ry: r() * 3, s: 1, color: mixc2(0xe0d4bc, 0xc8b898, r()) }); }
  for (let i = 0; i < 18; i++) L.log.push({ x: cx0 + 1.5 + (i % 6) * 0.05, y: gy(cx0 + 1.5, cz0 + 2) + 0.1 + Math.floor(i / 6) * 0.17, z: cz0 + 1.2 + (i % 6) * 0.17, rz: Math.PI / 2, ry: Math.PI / 2 + (r() - 0.5) * 0.2, s: 1, color: mixc2(0x7a6048, 0x5a4434, r()) });
  wb.box('stone', 1.8, 0.6, 0.7, cx0 + 3.5, gy(cx0 + 3.5, cz1 - 1.6) - 0.1, cz1 - 1.6, { color: 0xc0b49c, lod: 'mid' });
}

/** The stoa along the waterfront: its steps, a row of Doric columns, the entablature with its triglyphs, a gable roof with pediments at its ends, the back wall painted, its shop doors. */
function stoa(wb, gy, r, L, low) {
  const S = STOA, y0 = -0.38, len = S.x1 - S.x0, dep = S.z1 - S.z0, xm = (S.x0 + S.x1) / 2;
  // the steps and the floor
  for (let i = 0; i < 2; i++) wb.box('stone', len + 0.6 - i * 0.3, 0.6 - i * 0.18, dep + 0.6 - i * 0.6, xm, y0 - 0.5, (S.z0 + S.z1) / 2 - 0.3 + i * 0.3, { color: 0xd8ceb6, segs: [Math.ceil(len / 3), 1, 2] });
  wb.box('stone', len, 0.06, dep - 0.3, xm, y0 + 0.02, (S.z0 + S.z1) / 2 + 0.15, { color: 0xc8bca0, segs: [Math.ceil(len / 2), 1, 3], paint: (x, y, z) => 0.9 + 0.1 * Math.sin(x * 1.7) * Math.sin(z * 2.3) });
  // the columns
  const col = doricColumn(S.h, 0.31, low ? 20 : 36);
  wb.inst('rock', col, stoaColumns().map((x) => ({ x, y: y0 + 0.08, z: S.z0 + 0.6, ry: r() * 0.3, color: mixc2(0xece4d0, 0xf4f0e4, r()) })));
  // the architrave, the frieze with triglyphs and metopes, the cornice
  const ey = y0 + 0.08 + S.h;
  wb.box('stone', len - 0.4, 0.5, 0.8, xm, ey, S.z0 + 0.6, { color: 0xe6dcc6 });
  wb.box('stone', len - 0.4, 0.06, 0.84, xm, ey + 0.5, S.z0 + 0.6, { color: 0xc04a32, lod: 'mid' });
  wb.box('stone', len - 0.4, 0.52, 0.72, xm, ey + 0.56, S.z0 + 0.64, { color: 0xe0d6be });
  for (let x = S.x0 + 1.05; x < S.x1 - 0.5; x += S.step / 2) wb.box('stone', 0.36, 0.52, 0.06, x, ey + 0.56, S.z0 + 0.25, { color: 0x3a4658, lod: 'mid' });
  wb.box('stone', len + 0.2, 0.22, 1.15, xm, ey + 1.08, S.z0 + 0.55, { color: 0xeee6d2 });
  // the back and end walls, the gable roof, the pediments
  const wy = ey + 1.3;
  wb.box('clrender', len, wy - y0 + 0.4, 0.7, xm, y0 - 0.4, S.z1 - 0.35, { color: tintFor(0xd8c8a8, BASE.render), segs: [Math.ceil(len / 1), 6, 1], paint: weather(gy) });
  for (const x of [S.x0 + 0.35, S.x1 - 0.35]) wb.box('clrender', 0.7, wy - y0 + 0.4, dep, x, y0 - 0.4, (S.z0 + S.z1) / 2, { color: tintFor(0xd8c8a8, BASE.render), segs: [1, 6, 8], paint: weather(gy) });
  const f = localFrame(wb, xm, (S.z0 + S.z1) / 2, 0, 0);
  const R = gableRoof(f, 'cltile', len, dep, wy, { pitch: 0.3, overE: 0.55, overG: 0.4, color: tintFor(0xaa5c3a, BASE.roof) });
  f.rod('clay', [-len / 2 - 0.4, R + 0.12, 0], [len / 2 + 0.4, R + 0.12, 0], 0.11, { color: 0xa05436, seg: 6, lod: 'mid' });
  for (const sg of [-1, 1]) {
    f.add('stone', gableEndGeo(dep, R - wy, sg), sg * (len / 2 + 0.01), wy, 0, { color: 0xe4dac4 });
    f.add('stone', gableEndGeo(dep * 0.86, (R - wy) * 0.8, sg), sg * (len / 2 + 0.04), wy + 0.12, 0, { color: 0x5a7a9a, lod: 'mid' });
  }
  // inside: the back wall painted (a red dado, ochre panels), the shop doors, amphorae stacked, benches
  const bz = S.z1 - 0.71;
  wb.box('clrender', len - 1.4, 1.1, 0.02, xm, y0 + 0.08, bz, { color: tintFor(0x8a2e22, BASE.render), segs: [Math.ceil(len / 1), 1, 1], lod: 'mid' });
  wb.box('clrender', len - 1.4, 2.6, 0.02, xm, y0 + 1.18, bz, { color: tintFor(0xd0a058, BASE.render), segs: [Math.ceil(len / 1), 3, 1], paint: (x) => (Math.abs(((x - S.x0) % 3.6) - 1.8) < 0.05 ? 0.4 : 1), lod: 'mid' });
  for (let x = S.x0 + 3.2; x < S.x1 - 2; x += 6.0) {
    wb.box('stone', 1.6, 2.5, 0.03, x, y0 + 0.08, bz - 0.02, { color: 0x120c08 });
    wb.box('stone', 2.0, 0.24, 0.12, x, y0 + 2.58, bz - 0.05, { color: 0xd8ccb0, lod: 'mid' });
  }
  for (let i = 0; i < 30; i++) { const x = 26.4 + (i % 10) * 0.34, z = S.z1 - 1.2 - Math.floor(i / 10) * 0.42; L.amphMid.push({ x, y: y0 + 0.12, z, rz: -0.25, ry: (r() - 0.5) * 0.3, s: 0.95 + r() * 0.1, color: mixc2(C.amphora, 0xd8a078, r()) }); }
  for (let x = S.x0 + 6; x < S.x1 - 4; x += 9) wb.box('stone', 2.2, 0.45, 0.5, x, y0 + 0.08, bz - 0.4, { color: 0xd8ccb4, lod: 'mid' });
  void low;
}

/** The forum: limestone paving, a well head, the statue on its base, the plane tree, the market stalls with their goods under awnings. */
function forum(wb, gy, r, L, low) {
  const Fm = FORUM;
  wb.box('stone', Fm.x1 - Fm.x0, 0.2, Fm.z1 - Fm.z0, (Fm.x0 + Fm.x1) / 2, 0.08, (Fm.z0 + Fm.z1) / 2, { color: 0x9c9482, segs: [24, 1, 20], paint: (x, y, z) => (0.84 + 0.12 * Math.sin(x * 0.8 + z * 0.3) * Math.sin(z * 1.1)) * (1 - 0.15 * Math.max(0, Math.sin(x * 0.3) * Math.sin(z * 0.4 + 1))) });
  // the statue: a man in a toga on a moulded base, marble
  const sx = STATUE.x, sz = STATUE.z, sy = 0.28;
  wb.box('rock', 1.7, 0.3, 1.7, sx, sy, sz, { color: 0xd0c6b0 });
  wb.box('rock', 1.4, 1.5, 1.4, sx, sy + 0.3, sz, { color: 0xddd4c2 });
  wb.box('rock', 1.7, 0.22, 1.7, sx, sy + 1.8, sz, { color: 0xd0c6b0 });
  statue(wb, sx, sy + 2.02, sz, -0.5, 0xeee8dc, r);
  // the well head (puteal) with its rope marks, a basin
  const Wl = PROPS.well;
  wb.add('stone', latheGeo([[0.5, 0], [0.55, 0.05], [0.55, 0.75], [0.6, 0.8], [0.6, 0.86], [0.45, 0.86], [0.45, 0.05]], 18, 1), { x: Wl.x, y: 0.28, z: Wl.z }, { color: 0xe0d8c4 });
  wb.add('stone', cylGeo(0.44, 0.44, 0.02, 16, 1), { x: Wl.x, y: 1.1, z: Wl.z }, { color: 0x0a0806 });
  // the plane tree: its mottled trunk, a great crown of broad leaves, a bench round it
  planeTree(wb, PLANE.x, 0.28, PLANE.z, r, low);
  wb.add('stone', latheGeo([[1.3, 0], [1.3, 0.42], [0.9, 0.42], [0.9, 0]], 20, 1), { x: PLANE.x, y: 0.28, z: PLANE.z }, { color: 0xd0c6b0, lod: 'mid' });
  // the market's stalls
  for (const st of FORUM_STALLS) {
    const f = localFrame(wb, st.x, st.z, st.ry ?? 0, 0.28);
    for (const sxx of [-1, 1]) for (const szz of [-1, 1]) f.box('timber', 0.08, 2.1, 0.08, sxx * (st.w / 2 - 0.05), 0, szz * (st.d / 2 - 0.05), { color: 0x6a4e34 });
    f.box('timber', st.w, 0.07, st.d * 0.8, 0, 0.82, 0, { color: 0x8a6a46 });
    for (const sxx of [-1, 1]) f.box('timber', 0.06, 0.82, st.d * 0.7, sxx * (st.w / 2 - 0.3), 0, 0, { color: 0x6a4e34, lod: 'mid' });
    // the awning: a cloth on a frame, sagging, striped
    const aw = boxGeo(st.w + 0.4, 0.02, st.d + 0.5, 1, [8, 1, 4]), ap = aw.attributes.position;
    for (let i = 0; i < ap.count; i++) { const u = ap.getX(i) / ((st.w + 0.4) / 2), v = ap.getZ(i) / ((st.d + 0.5) / 2); ap.setY(i, ap.getY(i) - 0.12 * (1 - u * u) - 0.18 * v); }
    aw.computeVertexNormals();
    const cl = r() < 0.5 ? 0xd8ccb0 : 0xb8644a;
    f.add('reed', aw, 0, 2.18, 0, { color: cl, paint: (x, y, z) => (Math.sin((x + z) * 6) > 0 ? 1 : 0.82), lod: 'mid' });
    // goods by trade
    if (st.sells === 'fish') {
      f.box('stone', st.w * 0.9, 0.06, st.d * 0.7, 0, 0.89, 0, { color: 0xe8e4dc });
      for (let i = 0; i < 14; i++) f.add('stone', lumpGeo(0.06, i, { sx: 3.2, sy: 0.5, sz: 1, rough: 0.08 }), (r() - 0.5) * st.w * 0.75, 0.97, (r() - 0.5) * st.d * 0.5, { ry: r() * 3, color: mixc2(0x8a9aa0, 0xc0c8c8, r()), lod: 'near' });
      L.basket.push(...[0, 1].map((i) => { const [x, z] = f.toWorld(-st.w / 2 - 0.4, (i - 0.5) * 0.6); return { x, y: 0.28, z, s: 0.9, color: 0xa89060 }; }));
    } else if (st.sells === 'pots') {
      for (let i = 0; i < 9; i++) { const [x, z] = f.toWorld((i % 3 - 1) * st.w * 0.3, (Math.floor(i / 3) - 1) * st.d * 0.25); L.jar.push({ x, y: 0.28 + 0.86, z, s: 0.55 + r() * 0.3, ry: r() * 6, color: mixc2(0xb4603c, 0xd8b088, r()) }); }
      for (let i = 0; i < 5; i++) { const [x, z] = f.toWorld(st.w / 2 + 0.4, -st.d / 2 + i * 0.35); L.amphMid.push({ x, y: 0.28, z, s: 0.9, rz: 0.08, color: mixc2(C.amphora, 0xd8a078, r()) }); }
    } else if (st.sells === 'fruit') {
      for (let i = 0; i < 6; i++) {
        const [x, z] = f.toWorld((i % 3 - 1) * st.w * 0.3, (Math.floor(i / 3) - 0.5) * st.d * 0.4);
        L.basket.push({ x, y: 0.28 + 0.86, z, s: 0.65, color: 0xb09868 });
        const fc = [0x8a2a3a, 0xd8a030, 0x6a8a3a, 0x4a2a4a, 0xe0b850, 0x9a3a20][i];
        for (let j = 0; j < 5; j++) L.flowers.push({ x: x + (r() - 0.5) * 0.2, y: 0.28 + 1.06, z: z + (r() - 0.5) * 0.2, s: 0.9 + r() * 0.4, color: fc });
      }
    } else {
      for (let i = 0; i < 6; i++) f.add('reed', cylGeo(0.09, 0.09, st.w * 0.25, 10, 1), (i % 2 - 0.5) * st.w * 0.4, 0.98 + Math.floor(i / 2) * 0.17, (i % 3 - 1) * 0.15, { rz: Math.PI / 2, color: [0x8a2a2a, 0x2a4a7a, 0xd8c8a0, 0x6a7a3a, 0xa86a2a, 0xe8e0d0][i], lod: 'mid' });
    }
  }
  // a portico along the forum's west side, before the warehouse's wall: Tuscan columns, a timber
  // architrave, a lean-to of tiles; doors into the warehouse's offices under it
  {
    const px = 36.6, z0 = -18.2, z1 = 0.4, n = 8, ch = 3.4;
    const col = latheGeo([[0.24, 0], [0.26, 0.05], [0.24, 0.12], [0.2, 0.18], ...Array.from({ length: 8 }, (_, i) => [0.2 - 0.03 * (i / 7), 0.18 + (i / 7) * (ch - 0.5)]), [0.17, ch - 0.3], [0.2, ch - 0.26], [0.24, ch - 0.14], [0.26, ch], [0, ch]], 16, 0.9);
    wb.inst('rock', col, Array.from({ length: n }, (_, i) => ({ x: px, y: 0.28, z: z0 + (i + 0.5) * (z1 - z0) / n, ry: r(), color: mixc2(0xe0d8c4, 0xd0c8b4, r()) })), { lod: 'mid' });
    wb.box('timber', 0.34, 0.36, z1 - z0 + 0.6, px, 0.28 + ch, (z0 + z1) / 2, { color: C.darkWood });
    for (let z = z0; z < z1; z += 0.6) wb.beam('timber', [HORREA.x1, 0.28 + ch + 1.2, z], [px - 0.3, 0.28 + ch + 0.3, z], 0.08, 0.12, { color: 0x6a4e34, lod: 'mid' });
    const len = Math.hypot(px - HORREA.x1 + 0.9, 0.95);
    wb.block('cltile', len, 0.14, z1 - z0 + 1.0, { x: (px + HORREA.x1) / 2 + 0.1, y: 0.28 + ch + 0.84, z: (z0 + z1) / 2, rz: -Math.atan2(0.95, px - HORREA.x1 + 0.9) }, { color: tintFor(0xa85a38, BASE.roof) });
    wb.box('clay', 0.08, 0.16, z1 - z0 + 1.0, px + 0.62, 0.28 + ch + 0.24, (z0 + z1) / 2, { color: 0x8a4a30, lod: 'mid' });
    for (let z = z0 + 2.4; z < z1 - 1; z += 4.6) {
      wb.box('stone', 1.3, 2.4, 0.04, HORREA.x1 + 0.01, 0.28, z, { ry: Math.PI / 2, color: 0x120c08 });
      wb.box('stone', 0.18, 0.24, 1.7, HORREA.x1 + 0.08, 2.68, z, { color: 0xd8ccb0, lod: 'mid' });
    }
    for (let i = 0; i < 3; i++) wb.box('stone', 2.0, 0.45, 0.5, HORREA.x1 + 0.5, 0.28, z0 + 4 + i * 5.2, { ry: Math.PI / 2, color: 0xd0c6b0, lod: 'mid' });
  }
  // the stoa's back wall to the forum: shop doors in stone frames, a painted band, a public notice board
  for (let x = FORUM.x0 + 3.2; x < STOA.x1 - 1; x += 4.4) {
    wb.box('stone', 1.4, 2.5, 0.04, x, -0.3, STOA.z1 + 0.02, { color: 0x120c08 });
    wb.box('stone', 1.9, 0.26, 0.18, x, 2.2, STOA.z1 + 0.08, { color: 0xd8ccb0 });
    for (const sd of [-1, 1]) wb.box('stone', 0.2, 2.5, 0.12, x + sd * 0.8, -0.3, STOA.z1 + 0.06, { color: 0xd0c4a8, lod: 'mid' });
  }
  wb.box('clrender', STOA.x1 - FORUM.x0 - 1, 0.34, 0.03, (STOA.x1 + FORUM.x0) / 2, 2.62, STOA.z1 + 0.02, { color: tintFor(0x9a3a26, BASE.render), lod: 'mid' });
  wb.box('timber', 1.6, 1.0, 0.06, 47.2, 1.0, STOA.z1 + 0.04, { color: 0xd8ccb0, lod: 'mid' });
  // a sundial on its pillar, its bowl cut with the hour lines, the gnomon's shadow
  const Sd = PROPS.sundial;
  wb.box('rock', 0.5, 1.1, 0.5, Sd.x, 0.28, Sd.z, { color: 0xddd4c2 });
  wb.add('rock', new THREE.SphereGeometry(0.34, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI).translate(0, 0.34, 0), { x: Sd.x, y: 1.38, z: Sd.z, rx: -0.5 }, { color: 0xe8e2d4 });
  wb.rod('timber', [Sd.x, 1.55, Sd.z], [Sd.x, 1.62, Sd.z + 0.25], 0.008, { color: IRON, lod: 'near' });
  // a cart
  cart(wb, PROPS.cart.x, 0.28, PROPS.cart.z, PROPS.cart.ry, r);
}

/** A two-wheeled cart, its shafts resting on the ground, a few amphorae in it. */
function cart(wb, x, y, z, ry, r) {
  const f = localFrame(wb, x, z, ry, y);
  for (const sd of [-1, 1]) {
    f.add('timber', cylGeo(0.55, 0.55, 0.1, 18, 1), sd * 0.75, 0.55, 0, { rz: Math.PI / 2, color: 0x6a4e34 });
    f.add('timber', cylGeo(0.12, 0.12, 0.24, 10, 1), sd * 0.75, 0.55, 0, { rz: Math.PI / 2, color: 0x4a3a2a, lod: 'mid' });
  }
  f.add('timber', cylGeo(0.06, 0.06, 1.7, 8, 1), 0, 0.55, 0, { rz: Math.PI / 2, color: 0x5a4430 });
  f.box('timber', 1.3, 0.08, 2.0, 0, 0.7, 0.1, { color: 0x8a6a46 });
  for (const sd of [-1, 1]) f.box('timber', 0.06, 0.4, 2.0, sd * 0.62, 0.78, 0.1, { color: 0x7a5a3c, lod: 'mid' });
  for (const sd of [-1, 1]) f.rod('timber', [sd * 0.35, 0.72, -0.9], [sd * 0.3, 0.05, -3.0], 0.05, { color: 0x6a4e34 });
  void r;
}

/** A standing marble figure in a toga on its base: a body of drapery with folds, the head, an arm across. */
function statue(wb, x, y, z, ry, col, r) {
  const body = latheGeo([[0.26, 0], [0.3, 0.1], [0.27, 0.7], [0.24, 1.0], [0.25, 1.2], [0.27, 1.38], [0.2, 1.48], [0.07, 1.52], [0, 1.53]], 24, 1);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), yy = p.getY(i), k = 1 + 0.05 * Math.sin(a * 9 + yy * 3) * (yy < 1.3 ? 1 : 0.3); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.78); }
  body.computeVertexNormals();
  wb.add('rock', body, { x, y, z, ry }, { color: col });
  wb.add('rock', new THREE.SphereGeometry(0.12, 12, 10).scale(0.9, 1.15, 1), { x, y: y + 1.66, z, ry }, { color: col });
  // the arm across the chest holding the fold, the other at the side with a scroll
  const fr = localFrame(wb, x, z, ry, y);
  fr.rod('rock', [0.24, 1.34, 0], [0.12, 1.05, -0.22], 0.055, { color: col });
  fr.rod('rock', [0.12, 1.05, -0.22], [-0.12, 1.12, -0.2], 0.05, { color: col });
  fr.rod('rock', [-0.27, 1.34, 0], [-0.32, 0.86, -0.05], 0.055, { color: col });
  fr.add('rock', cylGeo(0.035, 0.035, 0.24, 8, 1), -0.32, 0.8, -0.08, { rx: Math.PI / 2, color: col });
  void r;
}

/** The plane tree: a tall pale trunk mottled where the bark flakes, spreading limbs, a broad high crown. */
function planeTree(wb, x, y, z, r, low) {
  const bark = 0xc8c0a8;
  const top = limb(wb, [x, y - 0.2, z], [0.05, 1, -0.03], 4.2, 0.34, 0.26, r, { color: bark, segs: 3, wander: 0.12 });
  const tips = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.5;
    const m = limb(wb, top, [Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8], 2.6 + r() * 0.8, 0.16, 0.09, r, { color: bark, segs: 2, wander: 0.3 });
    for (let j = 0; j < 2; j++) { const b = a + (j - 0.5) * 0.9; tips.push(limb(wb, m, [Math.cos(b) * 0.8, 0.9, Math.sin(b) * 0.8], 1.8 + r(), 0.08, 0.03, r, { color: bark, segs: 2, wander: 0.4 })); }
  }
  for (let i = 0; i < (low ? 22 : 50); i++) {
    const t = tips[i % tips.length], a = r() * 6.28, d = r() * 2.0;
    const cy = t[1] + (r() - 0.4) * 1.6, w = 2.0 + r() * 1.5, under = cy < y + 7.4 ? 0.75 : 1;
    wb.add('foliage', clumpGeo(w, w * 0.8, CANOPY, 3, 0.25), { x: t[0] + Math.cos(a) * d, y: cy - w * 0.35, z: t[2] + Math.sin(a) * d, ry: r() * 3, rx: (r() - 0.5) * 0.6, rz: (r() - 0.5) * 0.6 }, { color: leaf(mixc2(0xe0f0c8, 0xc8e0b0, r()), 1.9 * under) });
  }
}

/** The Doric temple on its rise: three steps, a peristyle of six by thirteen fluted columns, the entablature
 * with its triglyphs and painted metopes, pediments with their figures, the tiled roof, the cella within,
 * its doors to the east; the altar before it, cypresses and votive bases round the precinct. */
function temple(wb, gy, r, L, low) {
  const T = TEMPLE, y0 = T.base, len = T.len, wid = T.wid;
  const st = T.steps, rise = T.rise;
  for (let i = 0; i < st; i++) wb.box('stone', len + 2 * (st - i) * 0.45, rise + 0.4, wid + 2 * (st - i) * 0.45, T.x, y0 - 0.4 + i * rise, T.z, { color: mixc2(0xe4dac4, 0xd8ccb4, i / 3), segs: [12, 1, 6] });
  const top = y0 + st * rise, colH = T.col.h, cr = T.col.r;
  // the columns: the peristyle
  const nx = T.cols[1], nz = T.cols[0], sxs = (len - 2 * cr - 0.4) / (nx - 1), szs = (wid - 2 * cr - 0.4) / (nz - 1);
  const list = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
    list.push({ x: T.x - len / 2 + cr + 0.2 + i * sxs, y: top, z: T.z - wid / 2 + cr + 0.2 + j * szs, ry: r() * 0.3, color: mixc2(0xeee6d4, 0xe0d6c0, r()) });
  }
  // two columns in antis before the cella's east door
  for (const j of [-1, 1]) list.push({ x: T.x + len / 2 - 4.6, y: top, z: T.z + j * 1.9, ry: 0, color: 0xe8e0cc });
  wb.inst('rock', doricColumn(colH, cr, low ? 20 : 40), list);
  // the cella: its walls within, the east door with its frame, bronze-bound doors ajar
  const cl = len - 7.6, cw = wid - 5.4;
  wb.box('stone', cl, colH + 0.2, cw, T.x - 0.6, top, T.z, { color: 0xe0d6c0, segs: [10, 4, 5], paint: (x, y) => 0.92 + 0.08 * Math.sin(y * 4.2) });
  const ex = T.x - 0.6 + cl / 2;
  wb.box('stone', 0.2, 4.6, 3.2, ex + 0.06, top, T.z, { color: 0xd8ceb6 });
  wb.box('stone', 0.06, 4.0, 2.4, ex + 0.17, top, T.z, { color: 0x100c08 });
  wb.box('timber', 0.08, 4.0, 1.2, ex + 0.2, top, T.z - 0.6, { color: 0x5a4a34 });
  wb.box('timber', 1.1, 4.0, 0.08, ex + 0.75, top, T.z + 1.15, { ry: 0, color: 0x5a4a34, lod: 'mid' });
  // the entablature: architrave, the taenia (red), frieze of triglyphs (dark blue) and metopes (painted), the cornice with its mutules
  const ey = top + colH;
  wb.box('stone', len - 0.3, 0.85, wid - 0.3, T.x, ey, T.z, { color: 0xe6dcc6 });
  wb.box('stone', len - 0.26, 0.08, wid - 0.26, T.x, ey + 0.85, T.z, { color: 0xb84a30, lod: 'mid' });
  wb.box('stone', len - 0.5, 0.85, wid - 0.5, T.x, ey + 0.93, T.z, { color: 0xe0d4bc });
  const trig = [];
  const addRow = (n, a, b, z0, alongX) => { for (let i = 0; i <= n * 2; i++) { const t = i / (n * 2), p = a + (b - a) * t; trig.push(alongX ? [p, z0, i % 2 === 0] : [z0, p, i % 2 === 0]); } };
  addRow(nx - 1, T.x - len / 2 + cr + 0.2, T.x + len / 2 - cr - 0.2, T.z - wid / 2 + 0.24, true);
  addRow(nx - 1, T.x - len / 2 + cr + 0.2, T.x + len / 2 - cr - 0.2, T.z + wid / 2 - 0.24, true);
  addRow(nz - 1, T.z - wid / 2 + cr + 0.2, T.z + wid / 2 - cr - 0.2, T.x - len / 2 + 0.24, false);
  addRow(nz - 1, T.z - wid / 2 + cr + 0.2, T.z + wid / 2 - cr - 0.2, T.x + len / 2 - 0.24, false);
  for (const [xx, zz, isT] of trig) {
    const alongX = Math.abs(Math.abs(zz - T.z) - (wid / 2 - 0.24)) < 0.01;
    if (isT) wb.box('stone', alongX ? 0.62 : 0.08, 0.85, alongX ? 0.08 : 0.62, xx, ey + 0.93, zz, { color: 0x2a3446, lod: 'mid' });
    else wb.box('stone', alongX ? 0.9 : 0.04, 0.7, alongX ? 0.04 : 0.9, xx, ey + 1.0, zz, { color: mixc2(0xc8b8a0, 0xa89070, r()), lod: 'mid' });
  }
  wb.box('stone', len + 0.6, 0.3, wid + 0.6, T.x, ey + 1.78, T.z, { color: 0xeee6d4 });
  wb.box('stone', len + 0.5, 0.1, wid + 0.5, T.x, ey + 1.72, T.z, { color: 0x3a4a6a, lod: 'mid' });
  // the roof and the pediments, the tympanum painted blue with its figures, acroteria
  const ry0 = ey + 2.08, pitch = 0.27, Rr = (wid / 2) * Math.tan(pitch);
  const f = localFrame(wb, T.x, T.z, 0, 0);
  gableRoof(f, 'cltile', len + 0.4, wid + 0.2, ry0, { pitch, overE: 0.35, overG: 0.25, color: tintFor(0xc07850, BASE.roof) });
  f.rod('clay', [-len / 2 - 0.4, ry0 + Rr + 0.12, 0], [len / 2 + 0.4, ry0 + Rr + 0.12, 0], 0.12, { color: 0xb46a44, seg: 6, lod: 'mid' });
  for (const sg of [-1, 1]) {
    f.add('stone', gableEndGeo(wid + 0.6, Rr + 0.25, sg), sg * (len / 2 + 0.25), ry0 - 0.1, 0, { color: 0xece4d0 });
    f.add('stone', gableEndGeo(wid - 0.8, Rr - 0.45, sg), sg * (len / 2 + 0.29), ry0 + 0.08, 0, { color: 0x3e5e8a });
    // the raking cornices
    for (const sz of [-1, 1]) {
      const a = [sg * (len / 2 + 0.3), ry0 - 0.05, sz * (wid / 2 + 0.35)], b = [sg * (len / 2 + 0.3), ry0 + Rr + 0.15, 0];
      f.rod('stone', a, b, 0.16, { color: 0xeee6d4, seg: 6 });
    }
    // the figures in the pediment: gods and heroes as weathered shapes, the tallest in the middle
    for (let i = -4; i <= 4; i++) {
      const zz = i * (wid / 10), hh = (Rr - 0.6) * (1 - Math.abs(i) / 5.2);
      if (hh < 0.4) continue;
      f.add('stone', lumpGeo(0.3, i + 7 + sg, { sy: hh / 0.6, sx: 0.7, sz: 0.9, rough: 0.14, detail: 1 }), sg * (len / 2 + 0.2), ry0 + 0.12 + hh * 0.5, zz, { color: mixc2(0xeee6d4, 0xd8c8a8, r()), lod: 'mid' });
    }
    // acroteria: palmettes at the apex and the corners
    for (const [zz, yy, s2] of [[0, ry0 + Rr + 0.3, 1.4], [-wid / 2 - 0.2, ry0 + 0.1, 1], [wid / 2 + 0.2, ry0 + 0.1, 1]]) f.add('clay', antefixGeo().scale(4 * s2, 4 * s2, 2), sg * (len / 2 + 0.25), yy, zz, { ry: Math.PI / 2, color: 0xc8a060, lod: 'mid' });
  }
  // antefixes along the long eaves
  if (!low) for (let x = -len / 2; x <= len / 2; x += 0.62) for (const sz of [-1, 1]) L.antefix.push({ x: T.x + x, y: ry0 - 0.12, z: T.z + sz * (wid / 2 + 0.47), ry: sz < 0 ? 0 : Math.PI, s: 1.3, color: 0xc89870 });
  // the altar: a long block with a moulded top and its fire, ash, the steps
  const A = ALTAR, ay = gy(A.x, A.z);
  wb.box('stone', A.w + 0.6, 0.3, A.d + 0.6, A.x, ay - 0.1, A.z, { color: 0xd8ceb8 });
  wb.box('stone', A.w, A.h, A.d, A.x, ay + 0.2, A.z, { color: 0xe6dece });
  wb.box('stone', A.w + 0.2, 0.15, A.d + 0.2, A.x, ay + 0.2 + A.h, A.z, { color: 0xeee6d4 });
  wb.add('earth', heapGeo(0.6, 0.12, 1.1, 5, 1), { x: A.x, y: ay + 1.55, z: A.z }, { color: tintFor(0x5a5048, 0x8a6c4c) });
  wb.add('glow', new THREE.ConeGeometry(0.25, 0.7, 7), { x: A.x, y: ay + 1.95, z: A.z }, { color: lin(0xffa040, 3), lod: 'mid' });
  // cypresses round the precinct, votive bases with bronze figures, a few olive trees
  for (const c of CYPRESSES) if (c.where === 'precinct') cypress(wb, c.x, gy(c.x, c.z), c.z, c.h, r);
  for (const [vx, vz] of PROPS.votives) {
    const vy = gy(vx, vz);
    wb.box('rock', 0.8, 1.3, 0.8, vx, vy - 0.1, vz, { color: 0xd0c6b0 });
    statue(wb, vx, vy + 1.2, vz, r() * 6, 0x5a6050, r);
  }
}

/** A cypress: a tall dark spindle of foliage on a short trunk that shows at its foot. */
function cypress(wb, x, y, z, h, r, lod = 'far') {
  wb.rod('clbark', [x, y - 0.2, z], [x, y + 1.1, z], 0.17, { r1: 0.11, color: tintFor(0x5a4a3a, BASE.bark), lod });
  for (let i = 0; i < 3; i++) wb.add('foliage', clumpGeo(h * (0.25 - i * 0.045), h * (1 - i * 0.17), CYPRESS, 3, 0.2), { x: x + (r() - 0.5) * 0.15, y: y + 0.35 + i * h * 0.09, z: z + (r() - 0.5) * 0.15, ry: r() * 3 }, { color: leaf(mixc2(0xe8f4d8, 0xd0e4c0, r()), 2.0 + i * 0.25), lod });
}

/** The mill: its house of stone and render with a tiled roof, the race in its masonry channel, the
 * wheel's pit, the weir across the stream and the sluice at the race's head; sacks at its door. */
function mill(wb, gy, r, L) {
  const M = MILL, y0 = Math.min(gy(M.x - M.w / 2, M.z - M.d / 2), gy(M.x + M.w / 2, M.z + M.d / 2), gy(M.x - M.w / 2, M.z + M.d / 2)) - 0.9;
  const f = localFrame(wb, M.x, M.z, Math.PI / 2, y0);
  const H = M.h + 0.9;
  f.box('stone', M.d, 2.2, M.w, 0, 0, 0, { color: 0xb8ac94, segs: [6, 2, 5], paint: (x, y, z) => (y - gy(x, z) < 0.3 ? 0.7 : 0.94) });
  f.box('clrender', M.d, H - 2.2, M.w, 0, 2.2, 0, { color: tintFor(0xe0d4bc, BASE.render), segs: [10, 5, 8], paint: weather(gy, { foot: 0.2 }) });
  const R = gableRoof(f, 'cltile', M.d, M.w, H, { pitch: 0.38, overE: 0.55, overG: 0.4, color: tintFor(0xa85a38, BASE.roof) });
  f.rod('clay', [-M.d / 2 - 0.4, R + 0.12, 0], [M.d / 2 + 0.4, R + 0.12, 0], 0.11, { color: 0xa05436, seg: 6, lod: 'mid' });
  for (const sg of [-1, 1]) f.add('clrender', gableEndGeo(M.w, R - H, sg), sg * M.d / 2, H, 0, { color: tintFor(0xe0d4bc, BASE.render) });
  // the door on the east, sacks by it; a window over the wheel
  f.box('stone', 1.4, 2.3, 0.04, 1.4, gy(M.x + M.w / 2, M.z) - y0, M.w / 2 + 0.01, { color: 0x120c08 });
  f.box('timber', 1.8, 0.22, 0.2, 1.4, gy(M.x + M.w / 2, M.z) - y0 + 2.3, M.w / 2 + 0.06, { color: C.darkWood });
  for (let i = 0; i < 5; i++) { const x = M.x + M.w / 2 + 0.6 + (i % 2) * 0.5, z = M.z - 1.0 - Math.floor(i / 2) * 0.55; L.sack.push({ x, y: gy(x, z) + 0.22, z, ry: r() * 3, s: 1, color: 0xe4dac8 }); }
  f.box('stone', 0.9, 0.7, 0.04, 0, 3.2, -M.w / 2 - 0.01, { color: 0x120c08 });
  // the axle's bearing through the west wall
  wb.box('stone', 0.6, 0.6, 0.6, M.x - M.w / 2 - 0.1, gy(M.x - M.w / 2, M.z) + 0.1, M.wheel.z, { color: 0xb8ac94 });
  // the race's masonry walls, their tops a hand above the race's lips, the wheel's pit between them
  for (let i = 0; i < RACE.length - 1; i++) {
    const [ax, az] = RACE[i], [bx, bz] = RACE[i + 1], len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const nx = -(bz - az) / len, nz = (bx - ax) / len, yc = gy(mx, mz);
    for (const sd of [-1, 1]) wb.box('stone', 0.4, 1.32, len + 0.42, mx + nx * sd * 1.35, yc - 0.32, mz + nz * sd * 1.35, { ry: Math.atan2(bx - ax, bz - az), color: 0xa89c84, segs: [1, 2, Math.ceil(len / 1.5)], paint: (x, yy) => (yy < yc + 0.55 ? 0.58 : 0.95) });
  }
  // the sluice at the race's head: a timber gate in a stone frame, raised; the weir across the stream
  const [hx, hz] = RACE[1], hy = gy(hx, hz);
  for (const sd of [-1, 1]) wb.box('stone', 0.5, 1.8, 0.5, hx + sd * 1.3, hy - 0.9, hz, { color: 0xb8ac94 });
  wb.box('timber', 2.6, 0.2, 0.3, hx, hy + 0.8, hz, { color: C.darkWood });
  wb.box('timber', 2.0, 0.7, 0.1, hx, hy + 0.1, hz, { color: 0x6a5038 });
  const Wr = WEIR, wy = gy(Wr.x, Wr.z);
  wb.box('stone', Wr.w, 1.7, 1.2, Wr.x, wy - 0.4, Wr.z, { ry: 0.1, color: 0xb0a48a, paint: (x, y) => (y < wy + 0.9 ? 0.62 : 0.95) });
  wb.add('channel', fxBy(fallGeo(Wr.w - 0.6, 1.0, 0.45), () => 1), { x: Wr.x, y: wy + 0.35, z: Wr.z - 0.55, ry: Math.PI + 0.1 }, { color: 0xffffff });
  void r;
}

/** The terraces: rubble retaining walls, the soil planted with vines on stakes and rows of greens, a
 * channel along each from the screw's trough; the screws' frames, troughs and the upper one's cistern. */
function terraces(wb, gy, r, L, low) {
  for (const T of TERRACES) {
    const len = T.z1 - T.z0, x = T.x0 - 0.35, yb = T.h - 3.6;
    wb.box('stone', 0.7, T.h + 0.45 - yb, len, x, yb, (T.z0 + T.z1) / 2, { color: 0x8e8270, segs: [1, 5, Math.ceil(len / 1.2)], tile: 1.6, paint: (xx, yy, zz) => (0.82 + 0.18 * Math.sin(yy * 5.3 + zz * 2.1) * Math.sin(zz * 3.7)) * (yy < gy(xx, zz) + 0.5 ? 0.75 : 1) });
    wb.box('stone', 0.8, 0.12, len, x, T.h + 0.42, (T.z0 + T.z1) / 2, { color: 0xb8ac94, lod: 'mid' });
    // vines in rows on their stakes, greens between, a channel along the terrace's inner edge
    for (let zz = T.z0 + 1.2; zz < T.z1 - 1; zz += 1.6) for (let xx = T.x0 + 1.6; xx < T.x1 - 1.2; xx += 1.4) {
      if (Math.abs(zz - 40) < 1.4 || Math.abs(zz - 44) < 1.4) continue;
      if ((Math.round(zz) + Math.round(xx)) % 3 === 0) { L.veg.push({ x: xx + (r() - 0.5) * 0.3, y: T.h - 0.03, z: zz, ry: r() * 3, sx: 0.8, sy: 0.4 + r() * 0.2, sz: 0.8, color: lin(0xffffff, 0.9 + r() * 0.2) }); continue; }
      wb.rod('timber', [xx, T.h - 0.1, zz], [xx + (r() - 0.5) * 0.1, T.h + 1.25, zz], 0.025, { color: 0x6a5a44, lod: 'mid' });
      L.vine.push({ x: xx, y: T.h + 0.35, z: zz, ry: r() * 3, s: 0.9 + r() * 0.3, color: lin(0xffffff, 0.8 + r() * 0.3) });
    }
    wb.add('channel', strip([[T.x0 + 0.6, T.z0 + 1], [T.x0 + 0.6, T.z1 - 1]], 0.4, () => T.h + 0.02, { tile: 1, uvAlong: true }), {}, { color: 0xffffff, fx: 0.1, lod: 'mid' });
    // the slopes at its ends: bushes, herbs and grass, olives planted on them
    for (let i = 0; i < (low ? 16 : 40); i++) {
      const end = r() < 0.5, x = T.x0 + r() * (T.x1 - T.x0 + 3), z = end ? T.z0 - 0.8 - r() * 4.2 : T.z1 + 0.8 + r() * 4.2;
      if (r() < 0.35) L.shrubs.push({ x, y: gy(x, z) - 0.15, z, s: 0.7 + r() * 0.8, color: mixc2(0x6a7a48, 0x4e6038, r()) });
      else L.tufts.push({ x, y: gy(x, z) - 0.03, z, ry: r() * 3, sx: 0.7 + r() * 0.6, sy: 0.4 + r() * 0.4, sz: 0.7 + r() * 0.6, color: lin(0xffffff, 0.8 + r() * 0.3), green: r() < 0.5 });
    }
  }
  // olives planted on the slopes at the terraces' ends (laid out in the data, solid there)
  for (const o of OLIVES) if (o.where === 'terrace') olive(wb, o.x, gy(o.x, o.z), o.z, o.s, r, low, 'mid');
  // the screws' troughs at their heads, the bearings on posts at both ends, the treaders' rails
  for (const s of SCREWS) {
    const [bx, bz, by] = s.b, ty = gy(bx + 0.75, bz);
    wb.box('timber', 1.0, 0.5, 1.2, bx + 0.75, ty, bz, { color: 0x6a5038 });
    wb.add('channel', new THREE.PlaneGeometry(0.8, 1.0).rotateX(-Math.PI / 2), { x: bx + 0.75, y: ty + 0.45, z: bz }, { color: 0xffffff, fx: 0.4 });
    for (const [px, py] of [[s.a[0] + 0.2, s.a[2]], [bx, by]]) for (const sd of [-1, 1]) wb.box('timber', 0.12, Math.max(0.3, py - gy(px, bz + sd * 0.5) + 0.1), 0.12, px, gy(px, bz + sd * 0.5) - 0.1, bz + sd * 0.48, { color: 0x6a5038 });
    const tx = s.a[0] + (bx - s.a[0]) * s.tread, tyy = s.a[2] + (by - s.a[2]) * s.tread + s.r;
    for (const sd of [-1, 1]) { const gx = tx + sd * 0.7, gz = bz - 0.62; wb.rod('timber', [gx, gy(gx, gz) - 0.2, gz], [gx, tyy + 1.05, gz], 0.04, { color: 0x6a5038 }); }
    wb.rod('timber', [tx - 0.75, tyy + 1.05, bz - 0.62], [tx + 0.75, tyy + 1.05, bz - 0.62], 0.035, { color: 0x7a5a3c });
  }
  // the upper screw's cistern on the lower terrace, fed by the lower screw's channel
  const s2 = SCREWS[1];
  wb.box('stone', 1.5, 0.8, 1.6, s2.a[0] - 0.1, gy(s2.a[0], s2.a[1]) - 0.1, s2.a[1], { color: 0xb8ac94 });
  wb.add('channel', new THREE.PlaneGeometry(1.2, 1.3).rotateX(-Math.PI / 2), { x: s2.a[0] - 0.1, y: gy(s2.a[0], s2.a[1]) + 0.6, z: s2.a[1] }, { color: 0xffffff, fx: 0.2 });
  void low;
}

/** The beach at the stream's mouth: fishing boats drawn up on it, oars, nets hung to dry on poles, baskets, a fire's ashes. */
function beach(wb, gy, r, L) {
  for (const [x, z, ry, len] of PROPS.boats) {
    const y = gy(x, z) + 0.15;
    const g = hullGeo(len, 1.6, 0.8, 0.5, 0.35);
    wb.add('timber', g, { x, y, z, ry, rz: 0.06 }, { color: 0x7a6248, paint: (xx, yy) => (yy < y + 0.2 ? 0.6 : 1) });
    for (const sd of [-1, 1]) wb.rod('timber', [x + sd * 0.4, y + 0.55, z - 0.3], [x + sd * 0.6 + 2.6 * Math.cos(ry), y + 0.15, z + 1.4], 0.03, { color: 0x8a6a46, lod: 'mid' });
  }
  // the net hung on its poles, sagging
  const nx0 = PROPS.net.x0, nx1 = PROPS.net.x1, nz = PROPS.net.z;
  for (const x of [nx0, nx1]) wb.rod('timber', [x, gy(x, nz) - 0.2, nz], [x, gy(x, nz) + 2.0, nz], 0.05, { color: 0x7a6248 });
  const net = new THREE.PlaneGeometry(nx1 - nx0, 1.6, 10, 4), np = net.attributes.position;
  for (let i = 0; i < np.count; i++) { const u = np.getX(i) / ((nx1 - nx0) / 2); np.setY(i, np.getY(i) - 0.35 * (1 - u * u)); np.setZ(i, Math.sin(np.getX(i) * 2.1) * 0.06); }
  net.computeVertexNormals();
  wb.add('reed', net, { x: (nx0 + nx1) / 2, y: gy((nx0 + nx1) / 2, nz) + 1.15, z: nz }, { color: 0x5a4c38, lod: 'mid' });
  for (let i = 0; i < 3; i++) { const x = -68 + i * 0.9, z = -36 + (r() - 0.5); L.basket.push({ x, y: gy(x, z), z, s: 0.9, color: 0xa08a5a }); }
  wb.add('reed', heapGeo(0.8, 0.25, 0.6, 3, 1), { x: -67.6, y: gy(-67.6, -34.6), z: -34.6 }, { color: 0x4a4030 });
  wb.add('earth', heapGeo(0.5, 0.08, 0.5, 9, 1), { x: -62.6, y: gy(-62.6, -33.4), z: -33.4 }, { color: tintFor(0x3a3430, 0x8a6c4c), lod: 'mid' });
}

/** A small open boat's hull: length L, beam B, depth D, the ends rising. Along x. */
function hullGeo(Lh, Bh, Dh, rise = 0.6, flare = 0.3) {
  const pos = [], uv = [], nS = 14, nA = 6;
  const ring = [];
  for (let i = 0; i <= nS; i++) {
    const t = i / nS, x = -Lh / 2 + t * Lh, b = Math.max(0.04, (Bh / 2) * Math.pow(Math.sin(Math.PI * t), 0.55)), sh = rise * (Math.pow(Math.abs(t - 0.5) * 2, 3));
    const d = Dh * (0.4 + 0.6 * Math.pow(Math.sin(Math.PI * t), 0.4));
    const pts = [];
    for (let j = -nA; j <= nA; j++) { const ph = (j / nA) * Math.PI / 2; pts.push([x, sh + Dh - d * Math.cos(ph), b * Math.sin(ph) * (1 + flare * Math.abs(Math.sin(ph)))]); }
    ring.push(pts);
  }
  for (let i = 0; i < nS; i++) for (let j = 0; j < 2 * nA; j++) {
    const a = ring[i][j], b = ring[i + 1][j], c = ring[i + 1][j + 1], d = ring[i][j + 1];
    const ua = [a[0] / 1.5, j * 0.25], ub = [b[0] / 1.5, j * 0.25], uc = [c[0] / 1.5, (j + 1) * 0.25], ud = [d[0] / 1.5, (j + 1) * 0.25];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c); uv.push(...ua, ...uc, ...ub, ...ua, ...ud, ...uc);
    // the inside, a little in
    const sc = (p) => [p[0], p[1] + 0.02, p[2] * 0.93];
    pos.push(...sc(a), ...sc(b), ...sc(c), ...sc(a), ...sc(c), ...sc(d)); uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  }
  return triGeo(pos, uv);
}

// ── The quay, the crane, the ships ─────────────────────────────────────────────────────────────

function quay(wb, gy, r, L, low) {
  const Q = QUAY, len = Q.x1 - Q.x0, xm = (Q.x0 + Q.x1) / 2;
  // the face: great blocks, the waterline dark and green with weed
  const facePaint = (x, y) => (y < WATER_Y + 0.1 ? [0.36, 0.42, 0.34] : y < WATER_Y + 0.45 ? [0.6, 0.66, 0.54] : y < WATER_Y + 0.8 ? 0.82 : 0.95 + 0.08 * Math.sin(x * 0.9));
  for (const [a, b] of [[Q.x0 - 0.5, QUAY_STAIR.x0 - 0.6], [QUAY_STAIR.x1, Q.x1 + 0.5]]) wb.box('stone', b - a, Q.y + 6.6, 1.0, (a + b) / 2, -6.6, Q.face - 0.5, { color: 0xd8ccb0, segs: [Math.ceil((b - a) / 1.5), 8, 1], paint: facePaint });
  // its ends returning into the land
  for (const [x, sd] of [[Q.x0 - 0.2, -1], [Q.x1 + 0.2, 1]]) wb.box('stone', 1.2, Q.y + 6.6, 6, x + sd * 0.2, -6.6, Q.face + 2.6, { color: 0xc8bca0, paint: (xx, y) => (y < WATER_Y + 0.4 ? 0.5 : 0.9) });
  // the paving: big slabs; the coping of long kerb blocks along the edge
  wb.box('stone', len, 0.4, Q.back - Q.face, xm, Q.y - 0.37, (Q.face + Q.back) / 2, { color: 0x8c8474, segs: [Math.ceil(len / 1.2), 1, 8], paint: (x, y, z) => (0.8 + 0.12 * Math.sin(x * 0.53 + z * 1.1) * Math.sin(x * 0.17 - z * 0.3)) * (1 - 0.18 * Math.max(0, Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.7 - x * 0.05))) });
  for (let x = Q.x0 + 0.2; x < Q.x1 - 0.2; ) {
    const w = 1.3 + r() * 0.9;
    if (!(x > QUAY_STAIR.x0 - 0.4 && x < QUAY_STAIR.x1 + 0.2)) wb.box('stone', w - 0.03, 0.42, 0.92, x + w / 2, Q.y - 0.36, Q.face - 0.52, { color: mixc2(0xd8ceb6, 0xbcb09a, r()) });
    x += w;
  }
  // mooring stones: blocks pierced through for the ropes, one with a rope through it
  for (const x of MOORINGS) {
    wb.add('rock', latheGeo([[0.36, 0], [0.36, 0.5], [0.3, 0.66], [0.18, 0.74], [0, 0.76]], 10, 1.5), { x, y: Q.y + 0.02, z: MOOR_Z, sz: 0.85 }, { color: 0xb0a690, paint: (xx, yy) => (yy < Q.y + 0.2 ? 0.75 : 1) });
    wb.add('stone', cylGeo(0.09, 0.09, 0.62, 8, 1), { x, y: Q.y + 0.4, z: MOOR_Z, rz: Math.PI / 2 }, { color: 0x1a140e, lod: 'mid' });
  }
  // the landing stair down to the water, its wall, weed on the lower steps
  const QS = QUAY_STAIR;
  for (let i = 0; i < QS.steps; i++) {
    const top = Q.y - QS.rise * (i + 1);
    wb.box('stone', QS.run + 0.02, top + 6.5, QS.w, QS.x1 - QS.run * (i + 0.5), -6.5, QS.z - 0.08 - QS.w / 2, { color: top < WATER_Y + 0.3 ? 0x7a7a62 : 0xd0c4aa, paint: (x, y) => (y < WATER_Y + 0.2 ? 0.5 : 1) });
  }
  wb.box('stone', 0.6, Q.y + 7.0, 2.8, QS.x0 - 0.3, -6.5, QS.z - 1.6, { color: 0xc8bca0, paint: (x, y) => (y < WATER_Y + 0.35 ? 0.5 : 0.92) });
  // amphorae for the wine ship in rows on the quay, some on their sides; bales and sacks; a coil of rope; crates
  for (let i = 0; i < 26; i++) { const x = 27.4 + (i % 9) * 0.36, z = -33.0 - Math.floor(i / 9) * 0.4; L.amph.push({ x, y: Q.y + 0.04, z, rz: 0.12 * (r() - 0.5), ry: r() * 6, s: 0.95 + r() * 0.1, color: mixc2(C.amphora, 0xd0956a, r()) }); }
  for (let i = 0; i < 6; i++) { const x = 30.2 + i * 0.4, z = -31.6; L.amph.push({ x, y: Q.y + 0.17, z, rz: Math.PI / 2, ry: Math.PI / 2 + (r() - 0.5) * 0.2, s: 1, color: mixc2(C.amphora, 0xb87048, r()) }); }
  for (let i = 0; i < 5; i++) { const x = 18 + (i % 3) * 0.6, z = -33.2 - Math.floor(i / 3) * 0.6; L.crate.push({ x, y: Q.y + 0.25 + (i > 2 ? 0.5 : 0), z, ry: r() * 0.4, s: 1, color: mixc2(0x8a6a46, 0x6a5038, r()) }); }
  for (let i = 0; i < 8; i++) { const x = -26 + (i % 4) * 0.55, z = -33.4 - Math.floor(i / 4) * 0.6; L.sack.push({ x, y: Q.y + 0.22 + (i > 3 ? 0.36 : 0), z, ry: r() * 3, s: 1, color: mixc2(0xd8ccb0, 0xc0b090, r()) }); }
  L.coil.push({ x: 19.4, y: Q.y, z: -38.6, s: 1.3, color: C.rope }, { x: -24, y: Q.y, z: -38.4, s: 1.1, color: C.rope }, { x: 6.4, y: Q.y, z: -38.8, s: 1.2, color: C.rope });
  // the stone waiting for the crane
  for (const [x, z, w, d, h] of QUAY_STACKS) {
    const nb = h > 1 ? 2 : 1;
    for (let i = 0; i < nb; i++) wb.add('rock', boxGeo(w - i * 0.12, h / nb - 0.02, d - i * 0.1, 1.1), { x: x + (r() - 0.5) * 0.08, y: Q.y + (i + 0.5) * (h / nb), z, ry: (r() - 0.5) * 0.06 }, { color: mixc2(C.limestone, 0xe4dcc8, r()) });
  }
  // a bollard of timber at the stair's head, a lamp post? (no: Roman quays were dark at night); a scale for weighing
  void low;
}

/** The crane's parts that stay: its feet's stone pads, the treadwheel's trestles and bearings, the anchor stakes for its guys. */
function craneFixed(wb, gy, r) {
  const Cr = CRANE, Wh = Cr.wheel, y = QUAY.y;
  for (const sd of [-1, 1]) wb.box('stone', 0.9, 0.2, 0.9, Cr.x + sd * Cr.spread / 2, y - 0.1, Cr.zFeet, { color: 0xb8ac94 });
  const ay = y + Wh.r + 0.25;
  for (const sd of [-1, 1]) {
    const x = Wh.x + sd * (Wh.w / 2 + 0.28);
    for (const k2 of [-1, 1]) wb.beam('timber', [x, y, Wh.z + k2 * 1.2], [x, ay + 0.1, Wh.z], 0.16, 0.16, { color: 0x6a4e34 });
    wb.box('timber', 0.2, 0.16, 2.6, x, y + 0.02, Wh.z, { color: 0x5a4430 });
    wb.box('timber', 0.28, 0.3, 0.4, x, ay - 0.15, Wh.z, { color: 0x5a4430 });
  }
  // the anchor stakes for the back guys, and their coils
  for (const sd of [-1, 1]) wb.post('timber', 0.09, 0.7, Cr.x + sd * 4.2, y - 0.2, Cr.zFeet + 9.5, { color: 0x5a4430 });
  void gy; void r;
}

/** A merchant ship moored at the quay: its hull of planks pitched dark below, a painted band, wales, the stern post curled into a swan's neck, the deckhouse, the mast and yard with the sail furled, the bow mast (artemon), the steering oars, the hold with its cargo, mooring lines, a gangway. */
function ship(wb, S, r, L, low) {
  const len = S.len, beam = S.beam, depth = len * 0.16, y = WATER_Y - depth * 0.42;
  const f = localFrame(wb, S.x, S.z, S.ry, y);
  const hull = shipHullGeo(len, beam, depth);
  f.add('timber', hull, 0, 0, 0, { color: 0x8a6a48, paint: (x, yy) => (yy < WATER_Y + 0.3 ? [0.28, 0.26, 0.24] : yy < WATER_Y + 0.75 ? [0.42, 0.4, 0.38] : 1) });
  // a painted band under the gunwale, the wales
  const sheer = (t) => depth + 1.3 * Math.pow(1 - t, 4) + 0.7 * Math.pow(t, 5);
  const half = (t) => Math.max(0.05, (beam / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.995, Math.max(0.005, t))), 0.5));
  for (const sd of [-1, 1]) for (const [dy, rr, col] of [[-0.18, 0.09, 0x3a5a7a], [-0.75, 0.08, 0x4a3828], [-1.3, 0.08, 0x3a2a20]]) {
    const pts = [];
    for (let i = 1; i < 16; i++) { const t = i / 16; pts.push([-len / 2 + t * len, sheer(t) + dy, sd * half(t) * (1 + dy * 0.02) + sd * 0.02]); }
    f.add('timber', tubeGeo(pts, rr, 6, 0.5), 0, 0, 0, { color: col });
  }
  // the stern post rising and curling forward into the swan's neck; the stem
  f.add('timber', tubeGeo([[-len / 2 + 0.4, depth * 0.4, 0], [-len / 2 - 0.3, depth + 1.0, 0], [-len / 2 - 0.4, depth + 2.4, 0], [-len / 2 + 0.2, depth + 3.2, 0], [-len / 2 + 0.75, depth + 3.0, 0]], 0.16, 8, 0.5), 0, 0, 0, { color: 0x6a4a30 });
  f.add('timber', lumpGeo(0.2, 4, { sx: 1.6, sy: 0.9, sz: 0.8, rough: 0.05 }), -len / 2 + 0.95, depth + 2.95, 0, { color: 0xd8c8a0 });
  f.add('timber', tubeGeo([[len / 2 - 0.6, 0.3, 0], [len / 2 + 0.2, depth * 0.7, 0], [len / 2 + 0.3, depth + 1.0, 0]], 0.14, 8, 0.5), 0, 0, 0, { color: 0x6a4a30 });
  // the deck, open over the hold amidships
  const deckY = depth - 0.55;
  for (const [t0, t1] of [[0.06, 0.36], [0.66, 0.92]]) {
    const tm = (t0 + t1) / 2, w = 2 * half(tm) * 0.92;
    f.box('timber', (t1 - t0) * len, 0.08, w, -len / 2 + tm * len, deckY, 0, { color: 0x9a7a52 });
  }
  // the deckhouse aft with its curved roof
  f.box('timber', 2.4, 1.6, beam * 0.5, -len / 2 + 0.18 * len, deckY, 0, { color: 0x8a6a46 });
  f.add('timber', cylGeo(beam * 0.27, beam * 0.27, 2.5, 12, 1, true).rotateX(Math.PI / 2).rotateY(Math.PI / 2), -len / 2 + 0.18 * len, deckY + 1.6, 0, { sy: 0.4, color: 0x7a5a3c });
  f.box('stone', 0.6, 1.1, 0.03, -len / 2 + 0.18 * len + 1.21, deckY + 0.1, 0, { ry: Math.PI / 2, color: 0x1a120c, lod: 'mid' });
  // the steering oars at the quarters
  for (const sd of [-1, 1]) {
    f.rod('timber', [-len / 2 + 0.12 * len, depth + 0.6, sd * (half(0.12) + 0.3)], [-len / 2 - 0.2, -0.4, sd * (half(0.12) + 0.6)], 0.09, { color: 0x6a4a30 });
    f.box('timber', 0.18, 1.6, 0.5, -len / 2 - 0.15, -0.6, sd * (half(0.12) + 0.6), { rz: -0.35, color: 0x6a4a30 });
  }
  // the mast, the yard with the sail furled along it (or brailed up in folds), the shrouds and stays
  const mx = -len / 2 + 0.56 * len, mh = len * 0.62;
  f.rod('timber', [mx, deckY - 1, 0], [mx, deckY + mh, 0], 0.17, { r1: 0.11, color: 0x7a5a3a, seg: 10 });
  const yh = deckY + mh - 0.9, yl = beam * 1.65;
  f.rod('timber', [mx + 0.18, yh, -yl / 2], [mx + 0.18, yh + 0.25, yl / 2], 0.09, { color: 0x6a4a30 });
  if (S.sail === 'furled') f.add('reed', tubeGeo([[mx + 0.32, yh - 0.12, -yl / 2 + 0.3], [mx + 0.36, yh - 0.22, 0], [mx + 0.32, yh + 0.06, yl / 2 - 0.3]], 0.2, 8, 0.4), 0, 0, 0, { color: 0xe0d4b8, lod: 'mid' });
  else {
    const sg = new THREE.PlaneGeometry(yl - 0.4, 2.2, 8, 4), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const u = sp.getX(i), v = sp.getY(i); sp.setZ(i, 0.25 * Math.sin(u * 2.3) * (0.5 - v / 2.2) + 0.25 * Math.cos(v * 4)); }
    sg.computeVertexNormals();
    f.add('reed', sg, mx + 0.4, yh - 1.3, 0, { ry: Math.PI / 2, color: 0xe4d8bc, lod: 'mid' });
  }
  for (const sd of [-1, 1]) for (const t of [0.48, 0.54, 0.6]) f.rod('reed', [mx, deckY + mh - 0.6, 0], [-len / 2 + t * len, sheer(t), sd * half(t)], 0.018, { color: 0x6a5a40, lod: 'mid' });
  f.rod('reed', [mx, deckY + mh - 0.3, 0], [len / 2 + 0.2, depth + 0.8, 0], 0.022, { color: 0x6a5a40, lod: 'mid' });
  f.rod('reed', [mx, deckY + mh - 0.3, 0], [-len / 2 - 0.2, depth + 2.2, 0], 0.02, { color: 0x6a5a40, lod: 'mid' });
  for (const sd of [-1, 1]) f.rod('reed', [mx + 0.18, yh, sd * yl / 2], [-len / 2 + 0.2 * len, depth + 0.6, sd * half(0.2)], 0.015, { color: 0x6a5a40, lod: 'mid' });
  // the artemon: a small mast raked forward over the bow, its little sail furled
  f.rod('timber', [len / 2 - 1.2, deckY, 0], [len / 2 + 2.2, deckY + 4.4, 0], 0.09, { color: 0x7a5a3a });
  f.rod('timber', [len / 2 + 1.7, deckY + 3.8, -1.2], [len / 2 + 1.7, deckY + 3.8, 1.2], 0.05, { color: 0x6a4a30, lod: 'mid' });
  f.add('reed', tubeGeo([[len / 2 + 1.8, deckY + 3.7, -1.0], [len / 2 + 1.82, deckY + 3.62, 0], [len / 2 + 1.8, deckY + 3.7, 1.0]], 0.1, 6, 0.4), 0, 0, 0, { color: 0xe0d4b8, lod: 'mid' });
  // the cargo in the open hold: blocks of stone for the stone ship, amphorae packed in rows for the wine ship
  const hx0 = -len / 2 + 0.38 * len, hx1 = -len / 2 + 0.64 * len, hw = 2 * half(0.5) * 0.8;
  if (S.sail === 'furled') {
    for (let i = 0; i < 4; i++) f.box('stone', 1.6, 0.9, 1.0, hx0 + 1.0 + (i % 2) * 2.0, depth - 2.1 + Math.floor(i / 2) * 0.9, (i % 2 - 0.5) * 1.6, { ry: (r() - 0.5) * 0.1, color: mixc2(C.limestone, 0xf0e8d6, r()) });
  } else {
    for (let i = 0; i < (low ? 20 : 48); i++) {
      const u = (i % 8) / 7, v = Math.floor(i / 8) / 5;
      const [x, z] = f.toWorld(hx0 + 0.5 + u * (hx1 - hx0 - 1), -hw / 2 + 0.3 + v * (hw - 0.6));
      L.amph.push({ x, y: y + depth - 1.6, z, rz: 0.05 * (r() - 0.5), ry: r() * 6, s: 0.95, color: mixc2(C.amphora, 0xc07a50, r()) });
    }
  }
  // the gangway to the quay, mooring lines to the stones, fenders of rope
  const toQuay = S.z < QUAY.face ? 1 : -1;
  for (const [t, mxs] of [[0.12, null], [0.9, null]]) {
    const [ax, az] = f.toWorld(-len / 2 + t * len, toQuay * half(t) * (Math.abs(S.ry) < 0.1 ? 1 : -1));
    const stone = MOORINGS.reduce((a, b) => (Math.abs(b - ax) < Math.abs(a - ax) ? b : a));
    const sy = QUAY.y + 0.38, ay = y + sheer(t) + 0.1;
    wb.add('reed', tubeGeo([[ax, ay, az], [(ax + stone) / 2, Math.min(ay, sy) - 0.5, (az + MOOR_Z) / 2], [stone, sy, MOOR_Z]], 0.028, 5, 0.3), {}, { color: C.rope, lod: 'mid' });
    void mxs;
  }
  if (S.sail !== 'furled') {
    const [gx, gz] = f.toWorld(-len / 2 + 0.3 * len, 0);
    wb.box('timber', 0.7, 0.07, Math.abs(gz - QUAY.face) + 0.4, gx, y + depth - 0.25, (gz + QUAY.face) / 2 - 0.2, { rx: -0.1, color: 0x8a6a46 });
  }
  for (let i = 0; i < 3; i++) { const [fx2, fz2] = f.toWorld(-len / 2 + (0.3 + i * 0.2) * len, 0); wb.add('reed', cylGeo(0.16, 0.16, 0.7, 8, 1), { x: fx2, y: WATER_Y + 0.6, z: QUAY.face - 1.16 }, { color: 0x8a7a5a, lod: 'mid' }); void fz2; }
}

/** A merchantman's hull along x (bow at +x): rounded sections, a full body, the sheer rising to the stern. UVs along the planks. */
function shipHullGeo(len, beam, depth) {
  const nS = 26, nA = 9, ring = [];
  for (let i = 0; i <= nS; i++) {
    const t = i / nS, x = -len / 2 + t * len;
    const b = Math.max(0.06, (beam / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.995, Math.max(0.005, t))), 0.5));
    const sh = depth + 1.3 * Math.pow(1 - t, 4) + 0.7 * Math.pow(t, 5);
    const keel = depth * (1 - 0.92 * Math.pow(Math.sin(Math.PI * t), 0.35));
    const pts = [];
    for (let j = -nA; j <= nA; j++) {
      const ph = (j / nA) * (Math.PI / 2), sa = Math.sin(Math.abs(ph)), ca = Math.cos(ph);
      pts.push([x, sh - (sh - keel) * Math.pow(ca, 1.6), Math.sign(ph) * b * Math.pow(sa, 0.7)]);
    }
    ring.push(pts);
  }
  const pos = [], uv = [];
  for (let i = 0; i < nS; i++) for (let j = 0; j < 2 * nA; j++) {
    const a = ring[i][j], b = ring[i + 1][j], c = ring[i + 1][j + 1], d = ring[i][j + 1];
    const u = (p, jj) => [p[0] / 2, jj * 0.11];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c); uv.push(...u(a, j), ...u(c, j + 1), ...u(b, j), ...u(a, j), ...u(d, j + 1), ...u(c, j + 1));
    const sc = (p) => [p[0], p[1], p[2] * 0.94];
    pos.push(...sc(a), ...sc(b), ...sc(c), ...sc(a), ...sc(c), ...sc(d)); uv.push(...u(a, j), ...u(b, j), ...u(c, j + 1), ...u(a, j), ...u(c, j + 1), ...u(d, j + 1));
  }
  // the gunwale's top edge
  for (const side of [0, 2 * nA]) for (let i = 0; i < nS; i++) {
    const a = ring[i][side], b = ring[i + 1][side], s = side ? -1 : 1, w = 0.08;
    const a2 = [a[0], a[1], a[2] + s * w], b2 = [b[0], b[1], b[2] + s * w];
    pos.push(...a, ...b, ...b2, ...a, ...b2, ...a2); uv.push(0, 0, 1, 0, 1, 0.05, 0, 0, 1, 0.05, 0, 0.05);
  }
  return triGeo(pos, uv);
}

// ── Far scenery ────────────────────────────────────────────────────────────────────────────────

function farScenery(wb, gy, G, r, low, look) {
  const parts = [];
  const far = (g, albedo, kk = 0.0034, vary = null, flat = null, from = [0, -10]) => { if (!g.attributes.normal) g.computeVertexNormals(); farPaint(g, { albedo, haze: HAZE, sun: 0xfff0d6, dir: SUN, k: kk, from, hazeK: 1.25, vary, flat }); parts.push(g); };
  const n1 = (x) => Math.sin(x * 0.021) * 0.5 + Math.sin(x * 0.057 + 2) * 0.3 + Math.sin(x * 0.13 + 5) * 0.2;
  // the hills behind the town to the south: maquis and olive terraces, darker in the folds
  far(ridgeGeo(-900, 900, 300, 16, (x) => 30 + 16 * n1(x) + 6 * Math.abs(Math.sin(x * 0.04)), 300, 70, [[0, 0.1], [0.45, -0.25], [0.8, -0.6], [1, -1]]), 0x56603a, 0.0019, (x, y) => 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.31) * Math.sin(y * 0.4 + x * 0.05)));
  // the mountains beyond, blue in the haze
  far(ridgeGeo(-1400, 1400, 620, 10, (x) => 120 + 50 * Math.sin(x * 0.004 + 1) + 25 * Math.sin(x * 0.013) - 20 * Math.abs(Math.sin(x * 0.009 + 0.5)) ** 6, 260, 60, [[0, 0.1], [0.35, -0.3], [0.6, -0.7], [1, -1]]), 0x5a6a7e, 0.0012, (x) => 0.85 + 0.15 * Math.sin(x * 0.02));
  // the hills to the west beyond the stream, turned to run north-south
  {
    const g = ridgeGeo(-260, 260, 0, 12, (x) => 22 + 12 * n1(x * 1.3 + 40), 160, 60, [[0, 0.05], [0.5, -0.3], [1, -1]]);
    g.rotateY(-Math.PI / 2).translate(-230, 0, 60);
    far(g, 0x5a6038, 0.0021, (x, y, z) => 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(z * 0.2) * Math.sin(y * 0.3)));
  }
  // the headland across the bay to the north-east, with its watch tower; low hills east
  {
    const g = ridgeGeo(-220, 220, 0, -3, (x) => Math.max(0, 34 - Math.abs(x) * 0.12 + 8 * Math.sin(x * 0.05)) * (x > 160 ? (220 - x) / 60 : 1), 90, 50, [[0, 0.02], [0.4, -0.2], [0.75, -0.55], [1, -1]]);
    g.rotateY(-Math.PI / 2 - 0.5).translate(300, 0, -200);
    far(g, 0x7a7650, 0.0024, (x, y) => (y < 6 ? 0.7 : 0.85 + 0.2 * Math.sin(x * 0.3) * Math.sin(y * 0.5)));
  }
  {
    const g = ridgeGeo(-300, 300, 0, 8, (x) => 18 + 8 * n1(x + 70), 120, 60, [[0, 0.05], [0.5, -0.3], [1, -1]]);
    g.rotateY(Math.PI / 2).translate(250, 0, 40);
    far(g, 0x707a4c, 0.0026);
  }
  far(new THREE.BoxGeometry(5, 12, 5).translate(258, 33, -150), 0xd8ccb0, 0.0024, null, 0.8);
  // an island far out in the haze
  far(ridgeGeo(-260, 120, -900, WATER_Y - 1, (x) => 28 * Math.max(0, Math.sin((x + 260) / 380 * Math.PI)) ** 0.7 + 4 * Math.sin(x * 0.05), 80, 40, [[0, 0.05], [0.4, -0.3], [1, -1]]), 0x8a98a8, 0.0011, null, 0.6);
  // olive groves and cypresses on the near slopes beyond the walk, and their trunks: as silhouettes
  const trees = [];
  // groves in rows on the slopes (olives), cypresses by the farms and along the tracks, scrub between
  for (let gI = 0; gI < (low ? 26 : 48); gI++) {
    const gx = -420 + r() * 840, gz = r() < 0.55 ? 96 + r() * 220 : -50 + r() * 150, ang = r() * 3, rows = 3 + Math.floor(r() * 4), cols = 4 + Math.floor(r() * 6);
    if (gx > -100 && gx < 112 && gz < 100) continue;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      if (r() < 0.12) continue;
      const u = (i - rows / 2) * 7, v = (j - cols / 2) * 7, x = gx + u * Math.cos(ang) - v * Math.sin(ang) + (r() - 0.5) * 2, z = gz + u * Math.sin(ang) + v * Math.cos(ang) + (r() - 0.5) * 2;
      const y = G.exact(x, z);
      if (y < 0.5 || (x > -96 && x < 108 && z < 96)) continue;
      trees.push([x, y, z, 'o', 3.6 + r() * 1.8, r()]);
    }
  }
  for (let i = 0; i < (low ? 160 : 380); i++) {
    const x = -420 + r() * 840, z = r() < 0.5 ? 96 + r() * 220 : -50 + r() * 150;
    if (x > -96 && x < 108 && z < 96) continue;
    const y = G.exact(x, z);
    if (y < 0.5) continue;
    trees.push([x, y, z, r() < 0.4 ? 'c' : 'o', r() < 0.4 ? 4 + r() * 3 : 2.4 + r() * 2.4, r()]);
  }
  far(farTreesGeo(trees), 0x37452a, 0.0021, (x, y) => 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(x * 3.1 + y)), null, [0, 10]);
  // villas and farmhouses on the slopes: white walls, red roofs
  const villas = [];
  for (const [x, z, w, d, ry] of [[-150, 150, 18, 12, 0.2], [80, 170, 14, 10, -0.3], [170, 120, 12, 9, 0.5], [-210, 40, 16, 10, 1.4], [150, 220, 20, 12, 0.1], [-60, 190, 12, 10, -0.2], [230, -40, 12, 8, 1.2]]) villas.push({ x, y: G.exact(x, z), z, w, d, ry });
  for (const v of villas) {
    const wall = new THREE.BoxGeometry(v.w, 4.2, v.d).translate(0, 2.0, 0).rotateY(v.ry).translate(v.x, v.y, v.z);
    far(wall, 0xe6ddcc, 0.0026, null, null, [0, 10]);
    const roof = hipRoofGeo(v.w + 1, v.d + 1, 0.36).g.translate(0, 4.1, 0).rotateY(v.ry).translate(v.x, v.y, v.z);
    roof.deleteAttribute('uv');
    far(roof, 0xb06040, 0.0026, null, null, [0, 10]);
  }
  // all of it one mesh, one draw
  const flat = parts.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k2 of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k2)) q.deleteAttribute(k2); return q; });
  const merged = mergeGeometries(flat, false);
  for (const g of new Set([...parts, ...flat])) g.dispose();
  wb.add('glow', merged, {}, {});
  void look; void gy;
}

/** Far trees as silhouettes: an olive (a short trunk, a lumpy round crown) or a cypress (a dark spindle on a stub). */
function farTreesGeo(list) {
  const pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const ico = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), ip = ico.attributes.position, crowns = [];
  for (const [x, y, z, kind, h, s] of list) {
    if (kind === 'c') {
      const H = h * 2.4, w = H * 0.11;
      tri([x - 0.15, y, z], [x + 0.15, y, z], [x, y + 1.0, z]);
      for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
        tri([x - dx, y + 0.7, z - dz], [x + dx, y + 0.7, z + dz], [x, y + H, z]);
        tri([x + dx, y + 0.7, z + dz], [x - dx, y + 0.7, z - dz], [x, y + H, z]);
      }
    } else {
      const th = h * 0.22, cw = h * 0.55;
      for (const a of [0, Math.PI / 2]) { const dx = Math.cos(a) * 0.22, dz = Math.sin(a) * 0.22; tri([x - dx, y, z - dz], [x + dx, y, z + dz], [x, y + th + 0.6, z]); tri([x + dx, y, z + dz], [x - dx, y, z - dz], [x, y + th + 0.6, z]); }
      const cy = y + th + cw * 0.55;
      crowns.push([pos.length / 3, x, cy, z]);
      for (let i = 0; i < ip.count; i++) {
        const px = ip.getX(i), py = ip.getY(i), pz = ip.getZ(i), k = 0.8 + 0.3 * Math.sin(px * 5 + s * 11 + pz * 3);
        pos.push(x + px * cw * k, cy + py * cw * 0.58 * k, z + pz * cw * k * (0.85 + 0.3 * Math.sin(s * 7)));
      }
    }
  }
  ico.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // the olives' crowns shaded round, as a ball of leaves is, not faceted
  const nr = g.attributes.normal, P2 = g.attributes.position;
  for (const [i0, cx, cy, cz] of crowns) for (let i = i0; i < i0 + 60; i++) { const dx = P2.getX(i) - cx, dy = (P2.getY(i) - cy) * 1.4, dz = P2.getZ(i) - cz, l = Math.hypot(dx, dy, dz) || 1; nr.setXYZ(i, dx / l, dy / l, dz / l); }
  return g;
}

/** The aqueduct: arches striding across the valley to the south-west on tall piers, its channel on top, then lower along the hillside. */
function aqueduct(wb, gy, G, low) {
  const pts = AQUEDUCT, chanY = 26;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
    const pier = 2.2, n = Math.max(1, Math.round(len / 8.6)), span = len / n - pier;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, gyy = G.exact(x, z);
      const top = chanY + 1.4 - (x - pts[0][0]) * 0.004;
      if (top - gyy < 0.3) continue;
      const hgt = top - gyy;
      const f = localFrame(wb, x, z, -ang, gyy - 1);
      // a pier and half of each arch's spandrel: a box with the arch cut as a shape
      const hw = (span + pier) / 2, spring = hgt + 1 - 1.2 - span / 2;
      const s = new THREE.Shape();
      if (spring > 0.5) {
        s.moveTo(-pier / 2, 0); s.lineTo(pier / 2, 0); s.lineTo(pier / 2, spring);
        s.absarc(hw, spring, span / 2, Math.PI, Math.PI / 2, true);
        s.lineTo(hw, hgt + 1); s.lineTo(-hw, hgt + 1); s.lineTo(-hw, spring + span / 2);
        s.absarc(-hw, spring, span / 2, Math.PI / 2, 0, true);
        s.lineTo(-pier / 2, 0);
      } else { s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, hgt + 1); s.lineTo(-hw, hgt + 1); s.lineTo(-hw, 0); }
      const g = new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false, curveSegments: low ? 4 : 8 });
      g.translate(0, 0, -1.3);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let q = 0; q < p.count; q++) uv.setXY(q, (p.getX(q) + p.getZ(q)) / 3, p.getY(q) / 3);
      f.add('stone', g, 0, 0, 0, { color: 0xc8b48a, paint: (xx, yy) => 0.82 + 0.16 * Math.sin(yy * 0.7) * Math.sin(xx * 0.3) });
      f.box('stone', span + pier, 0.6, 3.0, 0, hgt + 1, 0, { color: 0xd4c4a0 });
      f.box('stone', span + pier, 0.25, 2.8, 0, hgt + 0.4, 0, { color: 0xbca884, lod: 'mid' });
    }
  }
  // the distribution tank (castellum) where it reaches the town's hill: a square house of stone under a tiled roof
  const [ex, ez] = pts[pts.length - 1], ey = G.exact(ex, ez);
  const f = localFrame(wb, ex + 4, ez, 0.06, ey - 0.5);
  f.box('stone', 7, 5.5, 6, 0, 0, 0, { color: 0xc8b48a, segs: [3, 3, 3] });
  const { g } = hipRoofGeo(7.8, 6.8, 0.34);
  f.add('cltile', g, 0, 5.4, 0, { color: tintFor(0xa85a38, BASE.roof) });
  f.box('stone', 1.2, 2.2, 0.06, 0, 0.5, 3.02, { color: 0x1a120c });
}

/** The mole: a long breakwater of great blocks over a rubble apron, its paved top, the lighthouse at its end. */
function mole(wb, r, low) {
  const pts = MOLE;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ang = Math.atan2(bx - ax, bz - az);
    wb.box('stone', 8, 3.2, len + 4, mx, WATER_Y - 1.2, mz, { ry: ang, color: 0xc8bca0, segs: [2, 2, Math.ceil(len / 3)], paint: (x, y) => (y < WATER_Y + 0.4 ? [0.45, 0.5, 0.42] : 0.92) });
    const n = Math.floor(len / 2.2 * (low ? 0.5 : 1));
    for (let k = 0; k < n; k++) {
      const t = r(), sd = r() < 0.65 ? -1 : 1, off = 4.6 + r() * 2.2;
      const x = ax + (bx - ax) * t + Math.cos(ang) * sd * off, z = az + (bz - az) * t - Math.sin(ang) * sd * off;
      wb.add('rock', lumpGeo(1 + r() * 0.8, k, { rough: 0.3 }), { x, y: WATER_Y - 0.2 + r() * 0.5, z, rx: r() * 3, ry: r() * 3 }, { color: mixc2(0x9a9282, 0x7a7466, r()) });
    }
  }
  // the lighthouse: a square tower in three stages, each smaller, windows, the fire's chamber on top
  const Lh = LIGHTHOUSE, y = WATER_Y + 1.8;
  wb.box('stone', 10, 2, 10, Lh.x, WATER_Y - 1, Lh.z, { color: 0xc8bca0 });
  const stages = [[7, 10], [5.4, 7], [4, 4.6]];
  let yy = y;
  for (const [w, h] of stages) {
    wb.box('stone', w, h, w, Lh.x, yy, Lh.z, { color: 0xe0d6c0, segs: [2, 3, 2], paint: (x, y2) => 0.88 + 0.12 * Math.sin(y2 * 1.3) });
    wb.box('stone', w + 0.5, 0.35, w + 0.5, Lh.x, yy + h, Lh.z, { color: 0xd4c8ae });
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; wb.box('stone', 0.5, 1.1, 0.04, Lh.x + Math.sin(a) * (w / 2 + 0.01), yy + h * 0.55, Lh.z + Math.cos(a) * (w / 2 + 0.01), { ry: a, color: 0x1a140e }); }
    yy += h + 0.35;
  }
  wb.add('glow', new THREE.ConeGeometry(0.9, 1.6, 8), { x: Lh.x, y: yy + 0.6, z: Lh.z }, { color: lin(0xffb050, 2.2) });
  wb.add('stone', cylGeo(1.6, 1.8, 0.6, 12, 1), { x: Lh.x, y: yy + 0.3, z: Lh.z }, { color: 0x6a5a48 });
}

// ── Plants ─────────────────────────────────────────────────────────────────────────────────────

function plants(wb, gy, G, r, L, low, k) {
  // the big trees whose trunks are solid in the world's data
  for (const t of BIG_TREES) {
    const y = gy(t.x, t.z);
    if (t.kind === 'olive') olive(wb, t.x, y, t.z, 0.9 + r() * 0.35, r, low);
    else if (t.kind === 'pine') stonePine(wb, t.x, y, t.z, 0.9 + r() * 0.3, r, low);
    else fig(wb, t.x, y, t.z, 0.85 + r() * 0.3, r, low);
  }
  // groves of olives on the slopes at the town's edge and over the hill, never on a house or a lane
  // (laid out in the data, the same at both qualities, each trunk solid there)
  const clear = treeClear;
  for (const o of OLIVES) if (o.where === 'grove') olive(wb, o.x, gy(o.x, o.z), o.z, o.s, r, low, 'mid');
  // beyond the walk: olive groves in rows on the slopes over the stream and above the town, scrub between
  for (const [x0, x1, z0, z1, n] of [[-128, -84, -24, 70, 34], [-120, -60, 96, 126, 16], [100, 136, -20, 80, 20], [10, 90, 96, 124, 16]]) {
    const ang = r() * 0.6, step = 7.5;
    let made = 0;
    for (let u = x0; u < x1 && made < n * k; u += step) for (let v = z0; v < z1 && made < n * k; v += step) {
      if (r() < 0.45) continue;
      const x = u + (r() - 0.5) * 2 + (v - z0) * Math.sin(ang) * 0.2, z = v + (r() - 0.5) * 2;
      if (Math.abs(lineDistance(STREAM, x, z)) < 7) continue;
      olive(wb, x, gy(x, z), z, 0.7 + r() * 0.3, r, true, 'mid');
      made++;
    }
  }
  for (let i = 0; i < 260 * k; i++) {
    const side = r(), x = side < 0.5 ? -130 + r() * 50 : side < 0.75 ? 96 + r() * 40 : -100 + r() * 220, z = side < 0.75 ? -30 + r() * 150 : 92 + r() * 36;
    if (Math.abs(lineDistance(STREAM, x, z)) < 6 || gy(x, z) < WATER_Y + 1) continue;
    L.shrubs.push({ x, y: gy(x, z) - 0.15, z, s: 0.9 + r() * 1.3, color: mixc2(0x6a7448, 0x4a5a3a, r()) });
  }
  // cypresses by the paths and the houses on the hill (the stone pines on the rocks are among the big trees)
  for (const c of CYPRESSES) if (c.where === 'town') cypress(wb, c.x, gy(c.x, c.z), c.z, c.h, r);
  // oleanders and myrtle by the stream and the fountain lanes, shrubs of the maquis on the hillsides
  for (let i = 0; i < 70 * k; i++) {
    const t = r(), along = STREAM[Math.min(STREAM.length - 2, Math.floor(t * (STREAM.length - 1)))], nxt = STREAM[Math.min(STREAM.length - 1, Math.floor(t * (STREAM.length - 1)) + 1)];
    const u = r(), x = along[0] + (nxt[0] - along[0]) * u + (r() < 0.5 ? -1 : 1) * (5 + r() * 3), z = along[1] + (nxt[1] - along[1]) * u;
    if (z > 92 || z < -36 || x > -64) continue;
    L.shrubs.push({ x, y: gy(x, z) - 0.1, z, s: 1.2 + r() * 1.0, color: mixc2(0x5a7a40, 0x3e5a32, r()) });
    if (r() < 0.6) for (let j = 0; j < 5; j++) L.flowers.push({ x: x + (r() - 0.5) * 1.6, y: gy(x, z) + 0.6 + r() * 0.9, z: z + (r() - 0.5) * 1.6, s: 0.8 + r() * 0.5, color: r() < 0.7 ? 0xe07a9a : 0xf0e0e8 });
  }
  for (let i = 0; i < 140 * k; i++) {
    const x = -80 + r() * 176, z = 50 + r() * 42;
    if (!clear(x, z, 0)) continue;
    L.shrubs.push({ x, y: gy(x, z) - 0.15, z, s: 0.8 + r() * 1.1, color: mixc2(0x6a7448, 0x4a5a3a, r()) });
  }
  // grass and weeds: thick where nobody walks, along walls, the race and the stream, on the hill
  for (let i = 0; i < 3400 * k; i++) {
    const x = -80 + r() * 176, z = -36 + r() * 128;
    const y = gy(x, z);
    if (x > -9 && x < 9 && z > -16 && z < 1) continue;
    if (y < WATER_Y + 0.4) continue;
    if (LANES.some((l) => Math.abs(lineDistance(l.line, x, z)) < l.w / 2 + 0.3)) continue;
    if (z > STREET.z0 - 1 && z < STREET.z1 + 2.2 && x > STREET.x0 && x < STREET.x1) continue;
    if (x > QUAY.x0 && x < QUAY.x1 && z < QUAY.back + 1) continue;
    if (x > FORUM.x0 && x < FORUM.x1 && z > FORUM.z0 && z < FORUM.z1) continue;
    if (x > STOA.x0 - 1 && x < STOA.x1 + 1 && z > STOA.z0 - 1.5 && z < STOA.z1 + 0.5) continue;
    if (x > PRECINCT.x0 && x < PRECINCT.x1 && z > PRECINCT.z0 && z < PRECINCT.z1 && r() < 0.8) continue;
    if (FOOTPRINT_HIT(x, z)) continue;
    const wild = z > 40 || x > 60 || x < -60;
    if (!wild && r() < 0.55) continue;
    L.tufts.push({ x, y: y - 0.03, z, ry: r() * 3, sx: 0.6 + r() * 0.7, sy: 0.35 + r() * 0.45, sz: 0.6 + r() * 0.7, color: lin(0xffffff, 0.75 + r() * 0.35), green: r() < (wild ? 0.25 : 0.45) });
  }
  void G;
}
function FOOTPRINT_HIT(x, z) {
  return HOUSES.some((h) => { const c = Math.cos(h.ry ?? 0), s = Math.sin(h.ry ?? 0), dx = x - h.x, dz = z - h.z; return Math.abs(dx * c - dz * s) < h.w / 2 + 0.3 && Math.abs(dx * s + dz * c) < h.d / 2 + 0.3; })
    || (x > BAKERY.x0 && x < BAKERY.x1 && z > BAKERY.z0 && z < BAKERY.z1) || (x > HORREA.x0 && x < HORREA.x1 && z > HORREA.z0 && z < HORREA.z1)
    || (Math.abs(x - MILL.x) < MILL.w / 2 + 0.3 && Math.abs(z - MILL.z) < MILL.d / 2 + 0.3) || (Math.abs(x - TEMPLE.x) < TEMPLE.len / 2 + 2 && Math.abs(z - TEMPLE.z) < TEMPLE.wid / 2 + 2);
}

/** A leafy colour for the foliage atlas (whose canopy and cypress regions are dark): a linear multiplier. */
const leaf = (hex, k = 1) => lin(hex, k);
/** A bent limb as a few rods, each a little thinner: from a, `len` long, leaning by (ax, az) and up by `up`, wandering. */
function limb(wb, a, dir, len, r0, r1, r, { key = 'clbark', color = 0x6a6052, lod = 'far', segs = 3, wander = 0.35 } = {}) {
  let p = a, d = new THREE.Vector3(...dir).normalize();
  if (typeof color === 'number') color = tintFor(color, BASE.bark);
  for (let i = 0; i < segs; i++) {
    d = d.clone().add(new THREE.Vector3((r() - 0.5) * wander, (r() - 0.3) * wander * 0.6, (r() - 0.5) * wander)).normalize();
    const q = [p[0] + d.x * len / segs, p[1] + d.y * len / segs, p[2] + d.z * len / segs];
    const ra = r0 + (r1 - r0) * (i / segs), rb = r0 + (r1 - r0) * ((i + 1) / segs);
    // open-ended, and running a little into the next, so no cap shows at the joints
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], seg = Math.hypot(dx, dy, dz);
    const g = cylGeo(rb, ra, seg + ra * 0.6, ra > 0.12 ? 8 : 6, 1.5, i > 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
    g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
    wb.add(key, g, {}, { color, lod });
    p = q;
  }
  return p;
}
/** An olive: two or three twisted stems from a gnarled foot, thin limbs rising from them, an airy silver-green crown. */
function olive(wb, x, y, z, s, r, low, lod = 'far') {
  const bark = mixc2(0x6e6858, 0x5e5a4e, r()), tips = [], n = 2 + Math.floor(r() * 2), lean = r() * 6.28;
  wb.add('clbark', lumpGeo(0.32 * s, Math.floor(r() * 50), { sy: 0.6, rough: 0.35, detail: 1 }), { x, y: y + 0.05, z }, { color: tintFor(bark, BASE.bark), lod });
  for (let i = 0; i < n; i++) {
    const a = lean + (i - (n - 1) / 2) * 1.1 + (r() - 0.5) * 0.4;
    const top = limb(wb, [x + Math.cos(a) * 0.1, y - 0.2, z + Math.sin(a) * 0.1], [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], (1.3 + r() * 0.5) * s, 0.17 * s, 0.11 * s, r, { color: bark, lod, segs: 3, wander: 0.5 });
    for (let j = 0; j < 3; j++) {
      const b = a + (j - 1) * 0.9 + (r() - 0.5) * 0.5;
      tips.push(limb(wb, top, [Math.cos(b) * 0.7, 1, Math.sin(b) * 0.7], (1.3 + r() * 1.0) * s, 0.075 * s, 0.03 * s, r, { color: bark, lod, segs: 2, wander: 0.5 }));
    }
  }
  const nc = low ? 12 : 26;
  for (let i = 0; i < nc; i++) {
    const t = tips[i % tips.length], a = r() * 6.28, d = r() * 1.3 * s;
    const w = (1.3 + r() * 1.0) * s, cy = t[1] + (r() - 0.45) * 1.0 * s, inner = i % 4 === 0;
    wb.add('foliage', clumpGeo(w, w * 0.78, TAMARISK, 3, 0.3), { x: t[0] + Math.cos(a) * d * (inner ? 0.4 : 1), y: cy - w * 0.4, z: t[2] + Math.sin(a) * d * (inner ? 0.4 : 1), ry: r() * 3, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 },
      { color: leaf(mixc2(0xdce4cc, 0xc4ccb4, r()), inner ? 0.62 : cy < y + 2.2 * s ? 0.82 : 1.0), lod });
  }
}
/** A stone pine: a tall bare trunk of rust-brown bark, leaning and curving, forking near the top into a flat, dark umbrella crown. */
function stonePine(wb, x, y, z, s, r, low) {
  const h = (9 + r() * 3) * s, lean = r() * 6.28, bark = mixc2(0x8a6450, 0x7a5a48, r());
  const mid = limb(wb, [x, y - 0.3, z], [Math.cos(lean) * 0.12, 1, Math.sin(lean) * 0.12], h * 0.55, 0.24 * s, 0.19 * s, r, { color: bark, segs: 2, wander: 0.12 });
  const top = limb(wb, mid, [Math.cos(lean) * 0.25, 1, Math.sin(lean) * 0.25], h * 0.42, 0.19 * s, 0.13 * s, r, { color: bark, segs: 2, wander: 0.15 });
  const tips = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r() * 0.5; tips.push(limb(wb, top, [Math.cos(a), 0.55 + r() * 0.3, Math.sin(a)], (2.2 + r() * 1.4) * s, 0.1 * s, 0.04 * s, r, { color: bark, segs: 2, wander: 0.25 })); }
  for (let i = 0; i < (low ? 16 : 34); i++) {
    const t = tips[i % tips.length], a = r() * 6.28, d = Math.sqrt(r()) * 2.0 * s, w = (2.0 + r() * 1.3) * s;
    const cy = t[1] + 0.5 * s + (r() - 0.5) * 0.7 * s, under = r() < 0.35 ? 0.7 : 1;
    wb.add('foliage', clumpGeo(w, w * 0.42, CANOPY, 3, 0.2), { x: t[0] + Math.cos(a) * d, y: cy - w * 0.15, z: t[2] + Math.sin(a) * d, ry: r() * 3, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25 }, { color: leaf(mixc2(0xd0e0b0, 0xb8cc98, r()), 1.55 * under) });
  }
}
/** A fig: a low, broad tree, smooth grey limbs from near the ground, big bright leaves. */
function fig(wb, x, y, z, s, r, low) {
  const tips = [], bark = 0x9a948a;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + r(); tips.push(limb(wb, [x, y - 0.2, z], [Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9], (2.8 + r()) * s, 0.13 * s, 0.05 * s, r, { color: bark, segs: 3, wander: 0.4 })); }
  for (let i = 0; i < (low ? 12 : 26); i++) {
    const t = tips[i % 4], a = r() * 6.28, d = r() * 1.6 * s, w = (1.6 + r() * 1.0) * s;
    wb.add('foliage', clumpGeo(w, w * 0.8, CANOPY, 3, 0.25), { x: t[0] + Math.cos(a) * d, y: t[1] + (r() - 0.5) * 1.2 * s - w * 0.35, z: t[2] + Math.sin(a) * d, ry: r() * 3 }, { color: leaf(mixc2(0xd8ecc0, 0xc0dca8, r()), 1.8) });
  }
}

// ── Litter, and all the repeats drawn at once ──────────────────────────────────────────────────

function litter(wb, gy, r, L, k) {
  for (let i = 0; i < 1600 * k; i++) {
    const x = -70 + r() * 150, z = -34 + r() * 100;
    if (x > -9 && x < 9 && z > -16 && z < 1) continue;
    const y = gy(x, z);
    if (y < WATER_Y + 0.4 || FOOTPRINT_HIT(x, z)) continue;
    const town = z < 40 && x > -50 && x < 60;
    if (town && r() < 0.5) L.chips.push({ x, y: y + 0.01, z, rx: r() * 0.4, ry: r() * 6, s: 0.5 + r(), color: r() < 0.5 ? mixc2(0xb4603c, 0x8a5a3a, r()) : mixc2(0xa09a8a, 0x7a7466, r()) });
    else L.stones.push({ x, y: y + 0.02, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 1.4, color: mixc2(0xb0a690, 0x8a8272, r()) });
  }
}

function flush(wb, L, low) {
  // the many: amphorae, jars, stones and chips, grass and weeds, leafy clumps, as instances
  wb.inst('clay', latheGeo(PROFILES.amphora(1.0), low ? 10 : 14, 0.6), [...L.amph, ...L.amphMid], { lod: 'mid' });
  wb.inst('clay', latheGeo(PROFILES.waterJar(1.0), 12, 0.6), L.jar, { lod: 'near' });
  wb.inst('stone', lumpGeo(0.05, 3, { rough: 0.3 }), [...L.stones, ...L.chips.map((q) => ({ ...q, sy: (q.s ?? 1) * 0.45, sx: q.s, sz: q.s, s: undefined }))], { lod: 'near' });
  {
    // one clump of three planes, two of dry grass and one of green, for every tuft and weed
    const a = clumpGeo(1, 1, CROP.grass, 2, 0.6), b = clumpGeo(1, 1, CROP.green, 1, 0.6).rotateY(Math.PI / 4);
    const g = mergeGeometries([a, b], false); a.dispose(); b.dispose();
    wb.inst('crop', g, [...L.tufts, ...L.weeds, ...L.veg].map((q) => (q.green ? { ...q, ry: (q.ry ?? 0) + Math.PI / 2 } : q)), { lod: 'mid' });
  }
  const bush = (() => { const parts = [[0, 0, 0, 1.1, 1.0], [0.35, 0.1, 0.2, 0.8, 0.8], [-0.3, 0.05, -0.25, 0.85, 0.75]].map(([bx, by, bz, w, h], i) => clumpGeo(w, h, TAMARISK, 3, 0.35).rotateY(i * 0.7).rotateZ((i - 1) * 0.18).translate(bx, by, bz)); const g = mergeGeometries(parts, false); for (const q of parts) q.dispose(); return g; })();
  wb.inst('foliage', bush, [...L.shrubs.map((q) => ({ ...q, color: leaf(mixc2(q.color, 0xffffff, 0.55), 1.0) })), ...L.vine.map((q) => ({ ...q, s: undefined, sx: (q.s ?? 1) * 0.9, sy: (q.s ?? 1) * 0.8, sz: (q.s ?? 1) * 0.9, color: leaf(0xc8dcb0, 1.0) }))], { lod: 'mid' });
  // the few, merged into their chunks' meshes
  const each = (key, geo, list, lod) => { for (const q of list) wb.add(key, geo.clone(), { x: q.x, y: q.y, z: q.z, rx: q.rx, ry: q.ry, rz: q.rz, s: q.s, sx: q.sx, sy: q.sy, sz: q.sz }, { color: q.color, lod }); geo.dispose(); };
  each('clay', latheGeo(PROFILES.bowl(1.0), 12, 0.6), L.bowl, 'near');
  each('reed', latheGeo(PROFILES.basket(1.0), 12, 0.6), L.basket, 'near');
  each('reed', lumpGeo(0.26, 3, { sx: 1.0, sy: 1.3, sz: 0.85, rough: 0.07 }), L.sack, 'near');
  each('timber', boxGeo(0.5, 0.5, 0.5, 1), L.crate, 'near');
  each('reed', ropeCoilGeo(0.3, 0.035, 5, 2), L.coil, 'near');
  each('timber', cylGeo(0.08, 0.08, 1.0, 7, 1), L.log, 'near');
  each('clay', antefixGeo(), L.antefix, 'near');
  each('timber', boxGeo(0.12, 0.14, 0.44, 1), L.rafter, 'mid');
  each('clay', new THREE.IcosahedronGeometry(0.05, 0), L.flowers, 'near');
}

// ── People: the town's own cuts of clothes ─────────────────────────────────────────────────────

/** Remove from a figure's merged geometry every triangle whose item is in `drop`. */
function dropItems(g, drop) {
  const it = g.attributes.item, keep = [];
  for (let t = 0; t < it.count; t += 3) if (!drop.includes(Math.round(it.getX(t)))) keep.push(t);
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize, dst = new Float32Array(keep.length * 3 * n);
    keep.forEach((t, j) => dst.set(a.array.subarray(t * n, (t + 3) * n), j * 3 * n));
    out.setAttribute(name, new THREE.BufferAttribute(dst, n));
  }
  g.dispose();
  return out;
}
// ── The moving parts ───────────────────────────────────────────────────────────────────────────

/** Colour a geometry for the moving parts' vertex-coloured material, dropping what it does not need. */
function colored(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  const c = lin(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
function mergeColored(list) { const g = mergeGeometries(list, false); for (const q of list) q.dispose(); g.computeBoundingSphere(); return g; }
const rodG = (a, b, rr, hex, seg = 6) => {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(rr, rr, len, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return colored(g, hex);
};

/**
 * The crane's cycle (about 48 s): the empty hook down to the quay, the block made fast and lifted
 * as the men walk the wheel, the legs let out on their guys to swing it over the ship, lowered into
 * the hold, the hook raised, the legs drawn back. The mill wheel turning in its race, the screws
 * turning under their men's feet, a ship running before the wind across the bay, gulls.
 */
function movingParts(gy, quality) {
  const group = new THREE.Group();
  group.name = 'classical-moving';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const geos = [];
  const mesh = (g) => { geos.push(g); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  const Cr = CRANE, Wh = Cr.wheel, qy = QUAY.y;
  // the sheer-legs: two great timbers from the feet to a head, braced, the pulley block at the head
  const legs = [], Lg = Cr.legs;
  for (const sd of [-1, 1]) legs.push(rodG([sd * Cr.spread / 2, 0, 0], [sd * 0.25, Lg, 0], 0.17, 0x7a5a3c, 7));
  for (const t of [0.3, 0.58]) legs.push(rodG([-Cr.spread / 2 * (1 - t) - 0.25 * t, Lg * t, 0], [Cr.spread / 2 * (1 - t) + 0.25 * t, Lg * t, 0], 0.08, 0x6a4a30));
  legs.push(colored(new THREE.BoxGeometry(0.4, 0.7, 0.36).translate(0, Lg - 0.45, -0.1), 0x5a4030));
  for (const k of [-0.1, 0, 0.1]) legs.push(colored(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12).rotateZ(Math.PI / 2).translate(k, Lg - 0.6, -0.16), 0x8a6a40));
  const legsMesh = mesh(mergeColored(legs));
  legsMesh.position.set(Cr.x, qy, Cr.zFeet);
  // the treadwheel: two rims, spokes, the treads between, the axle
  const wparts = [];
  for (const sd of [-1, 1]) {
    wparts.push(colored(new THREE.TorusGeometry(Wh.r, 0.07, 6, 36).rotateY(Math.PI / 2).translate(sd * Wh.w / 2, 0, 0), 0x7a5a3c));
    for (let k2 = 0; k2 < 8; k2++) { const a = (k2 / 8) * Math.PI * 2; wparts.push(rodG([sd * Wh.w / 2, 0, 0], [sd * Wh.w / 2, Math.cos(a) * Wh.r, Math.sin(a) * Wh.r], 0.05, 0x6a4a30, 5)); }
  }
  for (let k2 = 0; k2 < 40; k2++) { const a = (k2 / 40) * Math.PI * 2; wparts.push(colored(new THREE.BoxGeometry(Wh.w + 0.12, 0.04, 0.12).rotateX(-a).translate(0, Math.cos(a) * (Wh.r - 0.05), Math.sin(a) * (Wh.r - 0.05)), k2 % 2 ? 0x9a7a52 : 0x8a6a46)); }
  wparts.push(colored(new THREE.CylinderGeometry(0.15, 0.15, Wh.w + 0.9, 10).rotateZ(Math.PI / 2), 0x5a4030));
  const wheel = mesh(mergeColored(wparts));
  const axleY = qy + Wh.r + 0.25;
  wheel.position.set(Wh.x, axleY, Wh.z);
  // the hook (the lower pulley block and the lewis's shackle), and the block it lifts
  const hook = mesh(mergeColored([colored(new THREE.BoxGeometry(0.26, 0.4, 0.26).translate(0, -0.2, 0), 0x5a4030), rodG([0, -0.4, 0], [0, -0.8, 0], 0.025, IRON, 5)]));
  const blk = mesh(mergeColored([colored(new THREE.BoxGeometry(1.5, 0.8, 0.9).translate(0, -1.2, 0), 0xe4dac4)]));
  // the ropes: one mesh whose ends follow the crane
  const ropes = ropeSet(5, 0.028, C.rope);
  group.add(ropes.mesh); geos.push(ropes.mesh.geometry);
  // the mill wheel: paddles round a hub, two rims
  const mw = MILL.wheel, mparts = [];
  for (const sd of [-1, 1]) {
    mparts.push(colored(new THREE.TorusGeometry(mw.r * 0.82, 0.05, 6, 28).rotateY(Math.PI / 2).translate(sd * mw.w / 2, 0, 0), 0x6a4e34));
    for (let k2 = 0; k2 < 6; k2++) { const a = (k2 / 6) * Math.PI * 2; mparts.push(rodG([sd * mw.w / 2, 0, 0], [sd * mw.w / 2, Math.cos(a) * mw.r * 0.82, Math.sin(a) * mw.r * 0.82], 0.045, 0x5a4430, 5)); }
  }
  for (let k2 = 0; k2 < 16; k2++) { const a = (k2 / 16) * Math.PI * 2; mparts.push(colored(new THREE.BoxGeometry(mw.w + 0.04, 0.04, 0.45).translate(0, 0, mw.r * 0.82 + 0.15).rotateX(-a), 0x7a5a3c)); }
  mparts.push(colored(new THREE.CylinderGeometry(0.12, 0.12, mw.w + 2.6, 8).rotateZ(Math.PI / 2).translate(1.1, 0, 0), 0x4a3828));
  const mwheel = mesh(mergeColored(mparts));
  const mwy = gy(mw.x, mw.z) + 0.45 + mw.r * 0.55;
  mwheel.position.set(mw.x, mwy, mw.z);
  // the screws: a casing of planks pitched black and hooped with iron, cleats for the feet, the iron pins
  const screwMeshes = SCREWS.map((s) => {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]), parts = [];
    parts.push(colored(new THREE.CylinderGeometry(s.r, s.r, len, 14, 1).rotateZ(Math.PI / 2), C.pitch));
    for (let i = 0; i < 6; i++) parts.push(colored(new THREE.TorusGeometry(s.r + 0.01, 0.018, 4, 16).rotateY(Math.PI / 2).translate(-len / 2 + 0.25 + i * (len - 0.5) / 5, 0, 0), 0x2e2c2a));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; parts.push(colored(new THREE.BoxGeometry(len * 0.5, 0.05, 0.06).translate(len * 0.05, Math.cos(a) * (s.r + 0.02), Math.sin(a) * (s.r + 0.02)), 0x3a2e24)); }
    parts.push(colored(new THREE.CylinderGeometry(0.05, 0.05, len + 0.5, 6).rotateZ(Math.PI / 2), 0x3a3836));
    const m = mesh(mergeColored(parts));
    m.position.set((s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2, s.a[1]);
    const ang = Math.atan2(s.b[2] - s.a[2], s.b[0] - s.a[0]);
    return { m, ang, s };
  });
  // the ship out in the bay, under her square sail and topsails, running across from west to east
  const shipM = mesh(sailingShip());
  // gulls: one instanced flock
  const gullG = colored(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, -0.5, 0.08, 0, 0, 0, -0.12, 0, 0, 0.12, 0, 0, -0.12, 0.5, 0.08, 0, 0, 0.02, 0.15, 0, 0.02, -0.25, 0.06, 0.04, 0], 3)), 0xf2f2ee);
  geos.push(gullG);
  const gullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  const nG = quality === 'low' ? 6 : 12, gulls = new THREE.InstancedMesh(gullG, gullMat, nG);
  gulls.frustumCulled = false; gulls.userData.noShadow = true;
  group.add(gulls);
  const gullP = Array.from({ length: nG }, (_, i) => ({ cx: -30 + (i % 4) * 22, cz: -60 - (i % 3) * 18, r: 8 + (i % 5) * 3, h: 10 + (i % 4) * 4, sp: 0.18 + (i % 3) * 0.05, ph: i * 1.7 }));
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);

  const CYCLE = 48;
  const state = { wheelTurning: false, wheelA: 0, lastT: null, screwA: 0, rigTaken: false };
  // A handle for a mission (render/missions/classical.js): the crane's hoisting rope, its lower block
  // and its tongs taken off it (the Collectors have them), or given back. While they are gone the legs
  // stand drawn back, the wheel is still with its two men standing in it, and the block waits on the
  // quay; the legs, the wheel, the upper block and the guys stay.
  group.userData.takeRigging = (on = true) => { state.rigTaken = !!on; };
  const lean = (u) => Cr.lean[0] + (Cr.lean[1] - Cr.lean[0]) * u;
  const head = new THREE.Vector3();
  function update(t) {
    const dt = state.lastT === null ? 0 : Math.min(0.1, Math.max(0, t - state.lastT));
    state.lastT = t;
    const c = state.rigTaken ? 0 : (t % CYCLE) / CYCLE;
    // phases: 0-.08 hook down to the block; .08-.36 lifting; .36-.5 swing out; .5-.68 lowering; .68-.78 hook up; .78-.92 swing back; .92-1 hook down
    const sm = (a, b) => { const u = Math.min(1, Math.max(0, (c - a) / (b - a))); return u * u * (3 - 2 * u); };
    const out = c < 0.36 ? 0 : c < 0.5 ? sm(0.36, 0.5) : c < 0.78 ? 1 : c < 0.92 ? 1 - sm(0.78, 0.92) : 0;
    const th = lean(out);
    legsMesh.rotation.set(-th, 0, 0);
    head.set(0, Lg - 0.6, -0.16).applyEuler(legsMesh.rotation).add(legsMesh.position);
    // the hook's height: down to the block on the quay, up, out, down into the hold, up, back
    const pick = head.y - (qy + 1.62), hold = head.y - (WATER_Y + 1.9), up = 2.6;
    let drop;
    if (c < 0.08) drop = up + (pick - up) * sm(0, 0.08);
    else if (c < 0.36) drop = pick + (up - pick) * sm(0.08, 0.36);
    else if (c < 0.5) drop = up;
    else if (c < 0.68) drop = up + (hold - up) * sm(0.5, 0.68);
    else if (c < 0.78) drop = hold + (up - hold) * sm(0.68, 0.78);
    else drop = up;
    hook.position.set(head.x, head.y - drop, head.z);
    // the block waits on the quay under the hook, hangs from it, and is gone into the hold
    if (c < 0.08) { blk.position.set(head.x, qy + 1.6, head.z); blk.visible = true; }
    else if (c < 0.7) { blk.position.copy(hook.position); blk.visible = true; }
    else blk.visible = false;
    const moving = (c > 0.005 && c < 0.08) || (c > 0.08 && c < 0.36) || (c > 0.5 && c < 0.78) || c > 0.92;
    state.wheelTurning = moving;
    const dir = c < 0.08 || (c > 0.5 && c < 0.68) || c > 0.92 ? -1 : 1;
    if (moving) state.wheelA += dir * dt * 0.55;
    wheel.rotation.set(state.wheelA, 0, 0);
    // ropes: the hoist (three falls), the rope from the head down to the wheel's axle, the two back guys
    const hk = hook.position;
    ropes.set(0, [head.x - 0.08, head.y, head.z], [hk.x - 0.08, hk.y, hk.z]);
    ropes.set(1, [head.x + 0.08, head.y, head.z], [hk.x + 0.08, hk.y, hk.z]);
    ropes.set(2, [head.x, head.y + 0.1, head.z + 0.1], [Wh.x + 0.5, axleY, Wh.z]);
    for (const sd of [0, 1]) ropes.set(3 + sd, [head.x, head.y + 0.2, head.z + 0.1], [Cr.x + (sd ? 1 : -1) * 4.2, qy + 0.45, Cr.zFeet + 9.5]);
    // with the rigging taken: no lower block, and the hoist's falls and the rope to the axle put away inside the quay
    hook.visible = !state.rigTaken;
    if (state.rigTaken) for (let i = 0; i < 3; i++) ropes.set(i, [Cr.x, qy - 3, Cr.zFeet + 2], [Cr.x, qy - 3.02, Cr.zFeet + 2]);
    ropes.update();
    // the mill wheel, the screws
    mwheel.rotation.set(-t * 1.1, 0, 0);
    state.screwA = t * 1.6;
    for (const { m, ang } of screwMeshes) { m.rotation.set(0, 0, 0); m.rotateZ(ang); m.rotateX(state.screwA); }
    // the ship in the bay
    const span = 1200, u = ((t * 2.2) % span) / span, sx = -600 + u * span;
    shipM.position.set(sx, WATER_Y - 0.1 + Math.sin(t * 0.7) * 0.06, -230);
    shipM.rotation.set(Math.sin(t * 0.5) * 0.02, 0, Math.sin(t * 0.6) * 0.03);
    // gulls wheeling over the harbour
    gullP.forEach((g, i) => {
      const a = t * g.sp + g.ph;
      V.set(g.cx + Math.cos(a) * g.r, g.h + Math.sin(a * 2.3) * 1.2, g.cz + Math.sin(a) * g.r);
      E.set(Math.sin(t * 3 + i) * 0.15, -a, 0.35 + Math.sin(t * 5.1 + i) * 0.2);
      gulls.setMatrixAt(i, M4.compose(V, Q.setFromEuler(E), S1));
    });
    gulls.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {
    group, update, state, crane: { wheelPos: [Wh.x, axleY, Wh.z], r: Wh.r }, screws: screwMeshes,
    dispose() { for (const g of geos) g.dispose(); mat.dispose(); gullMat.dispose(); ropes.mesh.material.dispose(); },
  };
}

/** A set of n ropes as one mesh of thin square tubes; set(i, a, b) moves one, update() uploads. */
function ropeSet(n, rr, hex) {
  const per = 8 * 3 * 2 / 2; // 4 sides x 2 triangles x 3 vertices = 24
  const pos = new Float32Array(n * 24 * 3), nor = new Float32Array(n * 24 * 3), col = new Float32Array(n * 24 * 3);
  const c = lin(hex);
  for (let i = 0; i < n * 24; i++) col.set(c, i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), D = new THREE.Vector3(), U = new THREE.Vector3(), Wv = new THREE.Vector3();
  void per;
  return {
    mesh,
    set(i, a, b) {
      A.set(...a); Bv.set(...b); D.subVectors(Bv, A).normalize();
      U.set(0, 1, 0); if (Math.abs(D.y) > 0.9) U.set(1, 0, 0);
      Wv.crossVectors(D, U).normalize(); U.crossVectors(Wv, D).normalize();
      const corners = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([p, q]) => new THREE.Vector3().addScaledVector(Wv, p * rr).addScaledVector(U, q * rr));
      let o = i * 24 * 3;
      for (let k = 0; k < 4; k++) {
        const c0 = corners[k], c1 = corners[(k + 1) % 4], nrm = c0.clone().add(c1).normalize();
        const v = [A.clone().add(c0), Bv.clone().add(c0), Bv.clone().add(c1), A.clone().add(c0), Bv.clone().add(c1), A.clone().add(c1)];
        for (const p of v) { pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; nor[o] = nrm.x; nor[o + 1] = nrm.y; nor[o + 2] = nrm.z; o += 3; }
      }
    },
    update() { g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; },
  };
}

/** A merchantman under sail, for the moving parts: the hull, the mast, a full square sail with its topsails, the artemon's sail. */
function sailingShip() {
  const len = 20, beam = 6.4, depth = 3.0;
  const hull = colored(shipHullGeo(len, beam, depth), 0x6a4e34);
  const parts = [hull];
  const c = hull.attributes.color, p = hull.attributes.position;
  for (let i = 0; i < c.count; i++) if (p.getY(i) < depth * 0.42) c.setXYZ(i, 0.04, 0.035, 0.03);
  parts.push(colored(new THREE.CylinderGeometry(0.12, 0.17, 13, 8).translate(1.2, depth + 6, 0), 0x6a4a30));
  const sail = new THREE.PlaneGeometry(9.5, 7.5, 6, 6);
  const sp = sail.attributes.position;
  for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / 4.75, v = sp.getY(i) / 3.75; sp.setZ(i, 1.4 * (1 - u * u) * (0.6 + 0.4 * (1 - v))); }
  parts.push(colored(sail.rotateY(Math.PI / 2).translate(1.7, depth + 7.2, 0), 0xe8dcc0));
  for (const sd of [-1, 1]) { const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute([1.3, depth + 11, sd * 4.6, 1.3, depth + 11, sd * 0.4, 1.3, depth + 13, sd * 0.2, 1.3, depth + 11, sd * 0.4, 1.3, depth + 11, sd * 4.6, 1.3, depth + 13, sd * 0.2], 3)); tg.computeVertexNormals(); parts.push(colored(tg, 0xe8dcc0)); }
  parts.push(colored(new THREE.CylinderGeometry(0.08, 0.08, 10, 6).rotateX(Math.PI / 2).translate(1.5, depth + 11, 0), 0x5a4030));
  parts.push(colored(new THREE.CylinderGeometry(0.08, 0.08, 5.4, 6).rotateZ(-0.6).translate(len / 2 + 1, depth + 2.2, 0), 0x6a4a30));
  parts.push(colored(new THREE.PlaneGeometry(2.6, 2.0).rotateY(Math.PI / 2).translate(len / 2 + 2.2, depth + 3.2, 0), 0xe0d4b8));
  parts.push(colored(tubeGeo([[-len / 2 + 0.4, depth * 0.4, 0], [-len / 2 - 0.3, depth + 1.0, 0], [-len / 2 - 0.4, depth + 2.4, 0], [-len / 2 + 0.2, depth + 3.2, 0]], 0.16, 6, 0.5), 0x5a4030));
  return mergeColored(parts);
}

/**
 * The treaders: the two men in the crane's wheel walk while it turns and stand while it rests; the
 * screws' men tread all the time, standing on the screws' casings (people stand on the ground, so
 * their height and treading are given here: people.drive).
 */
function treaderDriver(people, defs, moving) {
  const list = defs.map((d, i) => ({ d, i })).filter(({ d }) => d.who === 'treader');
  const [, axleY] = moving.crane.wheelPos;
  return () => {
    for (const { d, i } of list) {
      const screw = SCREWS.find((s) => Math.abs(s.a[1] - d.at[1]) < 0.1 && Math.abs(d.at[0] - (s.a[0] + (s.b[0] - s.a[0]) * s.tread)) < 0.05);
      if (screw) people.drive(i, { y: screw.a[2] + (screw.b[2] - screw.a[2]) * screw.tread + screw.r + 0.02, act: 'tread', moving: true, speed: 0.7 });
      else people.drive(i, { y: axleY - CRANE.wheel.r + 0.06, act: 'tread', moving: !!moving.state.wheelTurning, speed: 0.7 });
    }
  };
}
