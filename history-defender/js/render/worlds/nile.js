// The Nile world's art, Egypt, about 1300 BC: everything round the yard, laid out by the world's
// data (docs/js/worlds/nile.js). A riverbank in hard sunlight: the brown river and its reeds, the
// far bank's groves and the desert cliffs; mud-brick houses on the village mound, granaries and a
// threshing floor; shadufs working on the bank and the gardens they water; fields of barley being
// reaped, flax and onions between dykes and channels, palms along them; the temple with its quay,
// pylon and flagstaffs, its court of papyrus columns and its sanctuary, the nilometer's stair; the
// canal round the land and, beyond, the desert rising to an old pyramid under repair (its upper courses gone), a causeway climbing
// to it. Facts from docs/research/workshops-ancient.md. No glass, no iron, no wheels on the land.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerSurface, PAINT } from '../surfaces.js';
import {
  HAS_DOM, roomMaterials, waterMaterial, chance, lin, mixc2, boxGeo, cylGeo, latheGeo, lumpGeo, heapGeo, clumpGeo, ropeCoilGeo,
  tubeGeo, frondGeo, pot, PROFILES, palm, ATLAS, farPaint, ridgeGeo, farPalmsGeo, SURFACE_BASE, atlasUV, fxBy,
} from '../rooms/workshop-kit.js';
import { createWorldBuilder } from '../world-kit/builder.js';
import { addGround } from '../world-kit/ground.js';
import { createPeople } from '../world-kit/people.js';
import { PALETTES } from '../world-kit/costumes.js';
import { strip, localFrame, canopyTree, tintFor } from '../world-kit/props.js';
import { cropMaterial, CROP } from '../world-kit/crops.js';
import {
  WATER_Y, CANAL, TEMPLE, NILOMETER, HOUSES, GRANARIES, THRESHING, SHADUFS, SHADUF_POST, SHADUF_CYCLE, FIELDS, CHANNELS, PYRAMID, CAUSEWAY,
} from '../../worlds/nile.js';

const SUN = [-0.45, -1, -0.35];

// The village's walls: mud plaster over mud brick, smoothed by hand, cracked, patched, the bricks
// showing where it has come away, darker where the damp rises. Painted and baked as the room surfaces are.
const { texture, cracks, shade, mixc } = PAINT;
registerSurface('nilerender', (P, r) => {
  P.rect(0, 0, 512, 512, { c: '#a88a64', h: 0.5, r: 0.93, m: 0 });
  for (let i = 0; i < 60; i++) P.blot(r() * 512, r() * 512, 40 + r() * 120, { c: r() < 0.5 ? '#b89a72' : '#9a7c58', ca: 0.22, h: r() < 0.5 ? 0.52 : 0.48, ha: 0.25 }, 0.4 + r() * 0.5);
  // hand-smoothed sweeps of the plaster
  for (let i = 0; i < 50; i++) P.blot(r() * 512, r() * 512, 20 + r() * 40, { c: '#c4a67c', ca: 0.08, h: 0.53, ha: 0.3, r: 0.86, ra: 0.3 }, 0.25);
  // patches where the plaster has fallen, the bricks and their mortar showing
  for (let k = 0; k < 4; k++) {
    const px = r() * 420, py = r() * 420, pw = 50 + r() * 90, ph = 40 + r() * 70;
    P.blot(px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.62, { c: '#6e5238', ca: 0.55, h: 0.44, ha: 0.7 }, 0.6);
    for (let row = 0; row < ph / 12; row++) {
      let x = px + (row % 2) * 10;
      while (x < px + pw) { const w = 20 + r() * 4; if (r() < 0.8) P.rect(x + 1, py + row * 12 + 1, w - 2, 10, { c: shade('#7e5e3e', 0.85 + r() * 0.3), ca: 0.85, h: 0.47, ha: 0.8 }); x += w; }
    }
  }
  // straw in the plaster, hairline cracks, old stains running down
  for (let i = 0; i < 500; i++) { const x = r() * 512, y = r() * 512, a = r() * Math.PI; P.line(x, y, x + Math.cos(a) * 5, y + Math.sin(a) * 5, 0.6, { c: '#d0b080', ca: 0.35 }); }
  cracks(P, r, 256, 256, 7, 90, { c: '#3e2c1c', a: 0.4, h: 0.44 });
  for (let i = 0; i < 10; i++) { const x = r() * 512; P.fade(x, r() * 200, 3 + r() * 9, 150 + r() * 250, { c: '#5a4430', ca: 0.08 + r() * 0.06 }); }
  texture(P, r, 0, 0, 512, 512, { specks: 2400, smudges: 22, dark: 0.12 });
  void mixc;
}, 4);
const C = {
  render: 0xb89468, renderPale: 0xcbb08a, whitewash: 0xd8ccb4, mudDark: 0x8a6c4a, brick: 0x7a6048, sand: 0xc4a678,
  silt: 0x5a4632, siltWet: 0x3a2e22, dust: 0x7e6a50, field: 0x4e3e2c, limestone: 0xdccfb2, sandstone: 0xc8ac84,
  timber: 0x8a6a46, palmLog: 0x7a6a54, rope: 0xb09460, clay: 0xc08458, clayRed: 0xa85a38,
  barley: 0xd8c070, barleyGreen: 0xb8c070, flax: 0x7aa070, onion: 0x6a9a58, stubble: 0xc8b070,
};

export function dressWorld(scene, room, quality = 'high') {
  const low = quality === 'low', k = low ? 0.45 : 1;
  const W = room.world, G = W.ground, B = W.bounds, look = room.look;
  const gy = (x, z) => G.heightAt(x, z);
  const r = chance(1301);
  const mats = roomMaterials(['earth', 'mud', 'nilerender', 'stone', 'flags', 'rock', 'timber', 'reed', 'clay', 'foliage', 'water', 'glow'], {
    water: { color: 0x5a4a30, foam: 0xe0d8c4, speed: 0.3, scale: 0.45, rough: 0.1, sky: { sky: look.sky, haze: look.haze, ground: 0x4a4028 }, envK: 0.75 },
    extra: { stone: { color: 0xfff4e0 } },
  });
  // the channels' water: shallow, muddy, slow; not a mirror like the open river
  mats.channel = waterMaterial({ color: 0x4a3e2a, foam: 0x8a7a5a, speed: 0.12, scale: 0.8, rough: 0.55 });
  mats.channel.customProgramCacheKey = () => 'nile-channel';
  mats.crop = cropMaterial();
  const wb = createWorldBuilder(mats, { quality });
  const tint = (hex, key = 'earth') => tintFor(hex, SURFACE_BASE[key]);
  const lf = (x, z, ry, y = null) => localFrame(wb, x, z, ry, y ?? gy(x, z));

  // ── The ground: silt dark where it is wet or worked, dusty where feet go, sand beyond the canal.
  {
    const fieldAt = (x, z) => FIELDS.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
    const cropTint = { barley: 0x7a6844, flax: 0x4e4630, onions: 0x463828, garden: 0x403224, stubble: 0x8a7650, fallow: 0x6e5a42 };
    const paint = (x, y, z) => {
      const n = Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.07 - z * 0.11) * 0.5;
      let c;
      const toWater = y - WATER_Y;
      if (z > 99 || x > 101 || (x < -96 && z > 40)) c = mixc2(C.sand, 0xd8bc8c, 0.5 + 0.5 * n); // the desert beyond the canal
      else if (toWater < 0.5) c = mixc2(C.siltWet, 0x2e261c, Math.max(0, -toWater)); // wet at the water's edge
      else if (toWater < 1.6) c = mixc2(C.silt, C.siltWet, 1 - (toWater - 0.5) / 1.1);
      else {
        const f = fieldAt(x, z);
        c = f ? mixc2(cropTint[f.crop], C.field, 0.25 + 0.2 * n) : mixc2(C.dust, 0x8a7254, 0.5 + 0.5 * n);
        // the village mound and the lanes: paler, beaten dust
        const v = Math.hypot((x - 0) / 34, (z - 27) / 30);
        if (v < 1) c = mixc2(c, 0x9a8466, (1 - v) * 0.65);
        // the temple's precinct: swept, pale
        if (x > -86 && x < -30 && z > -6 && z < 48) c = mixc2(c, 0xa89878, 0.6);
      }
      return tint(c);
    };
    addGround(wb, G, { x0: B.x0 - 30, x1: B.x1 + 30, z0: B.z0 - 30, z1: B.z1 + 30 }, { cell: low ? 2 : 1, apron: 760, apronCell: low ? 20 : 12, paint });
  }

  // ── The river: one wide sheet flowing past, and the canal's still water.
  {
    const g = new THREE.PlaneGeometry(1600, 900, 8, 8).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    wb.add('water', g, { x: 0, y: WATER_Y, z: -14 - 450 }, { color: 0xffffff, fx: 0 });
    wb.add('water', strip(CANAL, 6.4, () => -1.0, { tile: 1, uvAlong: true }), {}, { color: 0xd8d0b8, fx: 0 });
    for (const c of CHANNELS) wb.add('channel', strip(c, 0.75, (x, z) => gy(x, z) + 0.13, { tile: 1, uvAlong: true, step: 1 }), {}, { color: 0xffffff, fx: 0.1, lod: 'mid' });
  }

  // ── Reeds and papyrus in the shallows all along the bank (not in front of the quays).
  {
    const list = [], bankZ = (x) => -15.4 + 0.9 * Math.sin(x * 0.041 + 0.6) + 0.5 * Math.sin(x * 0.113 + 2.0);
    const n = Math.round(520 * k);
    for (let i = 0; i < n; i++) {
      const x = -140 + r() * 280;
      if ((x > -15 && x < 15) || (x > -78 && x < -29)) continue;
      const z = bankZ(x) - 2.0 - r() * 3.2, y = Math.max(gy(x, z), WATER_Y - 0.3);
      const papyrus = r() < 0.5, h = (papyrus ? 2.3 + r() * 1.5 : 1.5 + r() * 1.0);
      list.push({ x, y: y - 0.1, z, ry: r() * 3, sx: h * 0.55, sy: h, sz: h * 0.55, color: lin(mixc2(0xd8d8b8, 0xc0c8a0, r()), 0.9), papyrus });
    }
    const one = (reg) => clumpGeo(1, 1, reg, 3, 1);
    wb.inst('foliage', one(ATLAS.papyrus), list.filter((q) => q.papyrus), { lod: 'mid' });
    wb.inst('foliage', one(ATLAS.reeds), list.filter((q) => !q.papyrus), { lod: 'mid' });
  }

  // ── Far off: the far bank's fields and groves, the cliffs of the western desert; the southern
  // desert's escarpment; the old pyramid under repair and the causeway up to it.
  {
    const far = (g, albedo, kk = 0.0042, vary = null, flat = null, from = [0, -8]) => wb.add('glow', farPaint(g, { albedo, haze: look.haze, sun: 0xfff1d8, dir: SUN, k: kk, from, hazeK: 1.3, vary, flat }));
    const bankZ = -230, n1 = (x) => Math.sin(x * 0.051) * 0.5 + Math.sin(x * 0.137 + 2) * 0.3 + Math.sin(x * 0.31 + 5) * 0.2;
    far(new THREE.PlaneGeometry(1400, 150, 90, 4).rotateX(-Math.PI / 2).translate(0, WATER_Y + 0.4, bankZ - 75), 0x8a8a52);
    far(ridgeGeo(-700, 700, bankZ - 9, WATER_Y + 0.3, (x) => Math.max(0.4, 2.6 + 2.4 * n1(x) + 0.8 * Math.abs(Math.sin(x * 0.9)) ** 0.5), 1200, 8, [[0, 0.3], [0.8, 0.1], [1, -0.2], [0.6, -1]]), 0x3a4a28, 0.0042, (x) => 0.8 + 0.4 * (0.5 + 0.5 * Math.sin(x * 0.7) * Math.sin(x * 0.23)));
    const fp = [];
    for (let i = 0; i < (low ? 260 : 600); i++) { const x = -680 + r() * 1360; if (n1(x) < -0.35) continue; fp.push([x, WATER_Y + 0.3, bankZ - 6 - r() * 34, 9 + r() * 8, r() * 10]); }
    far(farPalmsGeo(fp), 0x2e3a22, 0.0042);
    const cliff = (x) => 46 + 7 * Math.sin(x * 0.006 + 0.4) + 3 * Math.sin(x * 0.027) - 10 * Math.abs(Math.sin(x * 0.019 + 1.3)) ** 10 - 6 * Math.abs(Math.sin(x * 0.057)) ** 12;
    far(ridgeGeo(-900, 900, -420, -2, cliff, 700, 70, [[0, 0.45], [0.3, 0.22], [0.45, 0.08], [1, 0]]), 0x9a7452, 0.0017, (x, y) => (0.8 + 0.25 * (0.5 + 0.5 * Math.sin(x * 0.13) * Math.sin(x * 0.041 + 1))) * (0.75 + 0.45 * Math.min(1, Math.max(0, (y - 8) / 36))), 0.55);
    // the eastern desert's edge to the south: a long, low escarpment of pale limestone
    const esc = (x) => 34 + 8 * Math.sin(x * 0.004 + 1.1) + 4 * Math.sin(x * 0.021) - 9 * Math.abs(Math.sin(x * 0.015 + 0.3)) ** 8;
    const escG = ridgeGeo(-900, 900, 640, 8, esc, 600, -80, [[0, 0.5], [0.35, 0.2], [0.5, 0.05], [1, 0]]);
    far(escG, 0xb08a60, 0.0015, (x, y) => 0.85 + 0.2 * Math.sin(x * 0.09) * Math.sin(x * 0.031 + 2), 0.62);
    // the cultivation goes on up and down the river beyond the canal: far groves along this bank, as silhouettes
    const groves = [];
    for (let i = 0; i < (low ? 110 : 240); i++) {
      const side = r() < 0.5 ? -1 : 1, x = side * (118 + r() * 480), z = -12 + r() * 22;
      groves.push([x, G.exact(x, z) - 0.6, z, 10 + r() * 7, r() * 10]);
    }
    far(farGroveGeo(groves), 0x2e3824, 0.0032, null, null, [0, 20]);
    // the old pyramid, its upper courses gone (about half its height stands), a flat top where they stop, the
    // mud-brick ramp up its north face, and a haze of dust over the work
    const P = PYRAMID, py = G.exact(P.x, P.z), half = P.base / 2, h = P.top * P.built, top = half * (1 - P.built);
    const pyr = new THREE.BufferGeometry();
    {
      const v = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
      const B4 = [[-half, 0, -half], [half, 0, -half], [half, 0, half], [-half, 0, half]];
      const T4 = [[-top, h, -top], [top, h, -top], [top, h, top], [-top, h, top]];
      for (let i = 0; i < 4; i++) q(B4[(i + 1) % 4], B4[i], T4[i], T4[(i + 1) % 4]);
      q(T4[0], T4[3], T4[2], T4[1]);
      pyr.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      pyr.computeVertexNormals();
      pyr.translate(P.x, py, P.z);
    }
    far(pyr, 0xd8c8a4, 0.0016, (x, y) => 0.92 + 0.08 * Math.sin(y * 3.1), null, [0, 20]);
    // the ramp: a long mud-brick slope up the north face to the courses being laid, battered sides
    {
      const za = P.z - half - 95, zb = P.z - half + (half - top) * 0.9, w0 = 16, w1 = 9, x0 = P.x - 8;
      const at = (zz) => (zz - za) / (zb - za);
      const v = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
      const yb = (zz) => G.exact(x0, zz) - 0.5, yt = (zz) => py + at(zz) * (h - 0.3);
      const A = [[x0 - w0 / 2, yb(za), za], [x0 + w0 / 2, yb(za), za], [x0 + w0 / 2, yb(zb), zb], [x0 - w0 / 2, yb(zb), zb]];
      const T = [[x0 - w1 / 2, yt(za) + 0.4, za], [x0 + w1 / 2, yt(za) + 0.4, za], [x0 + w1 / 2, yt(zb), zb], [x0 - w1 / 2, yt(zb), zb]];
      q(T[0], T[3], T[2], T[1]); q(A[0], T[0], T[1], A[1]); q(A[1], T[1], T[2], A[2]); q(A[3], T[3], T[0], A[0]);
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      rg.computeVertexNormals();
      far(rg, 0x8a6a4c, 0.0016, (xx, yy, zz) => 0.9 + 0.1 * Math.sin(zz * 0.5), null, [0, 20]);
    }
    // the causeway: a raised road with walls, climbing from the edge of the fields
    {
      const pts = CAUSEWAY.map(([x, z]) => [x, z]);
      pts.push([P.x - 10, P.z - half - 90]);
      const sg = strip(pts, 6.8, (x, z) => G.exact(x, z) + 1.9, { tile: 4 });
      far(sg, 0xc8b490, 0.0022, null, 0.7, [0, 20]);
      for (const s of [-1, 1]) {
        const wall = strip(pts.map(([x, z], i) => { const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(bx - ax, bz - az); return [x - (bz - az) / L * 3.6 * s, z + (bx - ax) / L * 3.6 * s]; }), 0.8, (x, z) => G.exact(x, z) + 3.2, { tile: 4 });
        far(wall, 0xb8a480, 0.0022, null, 0.5, [0, 20]);
      }
    }
  }

  // ── Palms: groves along the bank, round the village, along the dykes and channels; sycomore figs and tamarisks.
  {
    const spots = [];
    const ok = (x, z) => !(x > -11 && x < 11 && z > -16 && z < 3) && !(x > TEMPLE.wall.x0 - 2 && x < TEMPLE.wall.x1 + 2 && z > -17 && z < TEMPLE.wall.z1 + 2)
      && !(x > NILOMETER.x0 - 2 && x < NILOMETER.x1 + 2 && z < -12)
      && !HOUSES.some((h) => Math.abs(x - h.x) < h.w / 2 + 1.2 && Math.abs(z - h.z) < h.d / 2 + 1.2) && !FIELDS.some((f) => x > f.x0 + 1 && x < f.x1 - 1 && z > f.z0 + 1 && z < f.z1 - 1)
      && !(Math.abs(x - GRANARIES.x) < 9 && Math.abs(z - GRANARIES.z) < 4) && Math.hypot(x - THRESHING.x, z - THRESHING.z) > THRESHING.r + 1.5
      && !SHADUFS.some((s) => Math.abs(x - s.x) < 3 && z < s.zBank + 4);
    const add = (x, z, h) => { if (ok(x, z) && gy(x, z) > WATER_Y + 0.6) spots.push([x, z, h]); };
    // along the bank, in loose groves
    for (let i = 0; i < 70 * k; i++) { const x = -86 + r() * 178; add(x, -12 + r() * 9, 9 + r() * 7); }
    // round the village and its lanes
    for (let i = 0; i < 40 * k; i++) { const a = r() * 6.28, d = 22 + r() * 18; add(Math.cos(a) * d * 1.15, 27 + Math.sin(a) * d, 8 + r() * 8); }
    // along the dykes and channels between the fields
    for (let i = 0; i < 46 * k; i++) {
      const f = FIELDS[Math.floor(r() * FIELDS.length)], side = Math.floor(r() * 4);
      const x = side < 2 ? f.x0 + r() * (f.x1 - f.x0) : side === 2 ? f.x0 - 0.8 : f.x1 + 0.8;
      const z = side >= 2 ? f.z0 + r() * (f.z1 - f.z0) : side === 0 ? f.z0 - 0.8 : f.z1 + 0.8;
      add(x, z, 9 + r() * 7);
    }
    for (const [x, z, h] of spots) palm(wb, x, z, h, r, { y: gy(x, z) - 0.05, lean: 0.12 + r() * 0.4, fronds: low ? 12 : 19, dates: r() < 0.35 });
    // sycomore figs: broad, dark, low crowns giving shade (by the village, the temple's gate, the shadufs)
    for (const [x, z, s] of [[-12, 3.5, 1.1], [16, 4, 0.9], [-28, 14, 1.2], [26, 48, 1.0], [-38, -2, 1.0], [52, -11, 0.9], [-4, 54, 1.1]]) {
      if (!ok(x, z)) continue;
      canopyTree(wb, x, gy(x, z), z, s, r, { trunk: 0x6a5a48, leaf: lin(mixc2(0xe8f4c8, 0xd8e8b8, r()), 1.7), low });
    }
    // tamarisks on the bank, feathery and grey-green
    for (let i = 0; i < 14 * k; i++) {
      const x = -84 + r() * 176, z = -11 + r() * 6;
      if (!ok(x, z)) continue;
      const y = gy(x, z);
      wb.rod('timber', [x, y, z], [x + 0.3, y + 1.4, z - 0.2], 0.1, { r1: 0.07, color: 0x5a4a3a, lod: 'mid' });
      for (let j = 0; j < 3; j++) wb.add('foliage', clumpGeo(2.4, 2.1, ATLAS.tamarisk, 3, 0.6), { x: x + (r() - 0.5) * 1.1, y: y + 1.0 + r() * 0.6, z: z + (r() - 0.5) * 1.1, ry: r() * 3 }, { color: 0xe8f0e0, lod: 'mid' });
    }
  }

  // ── Fields: barley being reaped (the cut part stubble with sheaves stooked on it), flax in flower,
  // onions, the gardens by the shadufs, stubble, fallow ground with weeds.
  {
    const L = { barley: [], flax: [], green: [], stubble: [], grass: [] }, stooks = [];
    for (const f of FIELDS) {
      const area = (f.x1 - f.x0) * (f.z1 - f.z0);
      const per = { barley: 1.6, flax: 1.7, onions: 1.3, garden: 1.5, stubble: 1.1, fallow: 0.25 }[f.crop] * k;
      const reaped = f.crop === 'barley' ? f.x0 + (f.x1 - f.x0) * (0.25 + r() * 0.2) : null;
      for (let i = 0, n = Math.round(area * per); i < n; i++) {
        const x = f.x0 + 1 + r() * (f.x1 - f.x0 - 2), z = f.z0 + 1 + r() * (f.z1 - f.z0 - 2), y = gy(x, z) - 0.03;
        let kind = f.crop === 'barley' ? (reaped !== null && x < reaped ? 'stubble' : 'barley') : f.crop === 'flax' ? 'flax' : f.crop === 'stubble' ? 'stubble' : f.crop === 'fallow' ? (r() < 0.5 ? 'grass' : 'green') : 'green';
        const tall = kind === 'barley' ? 1.05 + r() * 0.25 : kind === 'flax' ? 0.85 + r() * 0.2 : kind === 'stubble' ? 0.55 + r() * 0.15 : f.crop === 'garden' || f.crop === 'onions' ? 0.42 + r() * 0.18 : 0.5 + r() * 0.3;
        L[kind].push({ x, y, z, ry: r() * 3, sx: 0.95 + r() * 0.3, sy: tall, sz: 0.95 + r() * 0.3, color: lin(0xffffff, 0.88 + r() * 0.24) });
      }
      // stooks of sheaves on the reaped ground, leaning together to dry
      if (f.crop === 'stubble' || reaped !== null) {
        const x1 = reaped ?? f.x1;
        for (let i = 0; i < (x1 - f.x0) * (f.z1 - f.z0) * 0.012 * k; i++) {
          const x = f.x0 + 2 + r() * (x1 - f.x0 - 4), z = f.z0 + 2 + r() * (f.z1 - f.z0 - 4), y = gy(x, z), a0 = r() * 6;
          for (let j = 0; j < 4; j++) { const a = a0 + j * 1.57; stooks.push({ x: x + Math.cos(a) * 0.16, y, z: z + Math.sin(a) * 0.16, ry: -a, rz: 0.2, s: 0.95 + r() * 0.15, color: mixc2(0xfff0c8, 0xe8d0a0, r()) }); }
        }
      }
    }
    for (const [kind, list] of Object.entries(L)) wb.inst('crop', clumpGeo(1, 1, CROP[kind], 3, kind === 'stubble' ? 0.2 : 1), list, { lod: 'mid' });
    // a sheaf: a bound bundle of stalks leaning in its stook, the ears at the top
    wb.inst('crop', clumpGeo(0.42, 0.95, CROP.barley, 2, 0.15), stooks.map((q) => ({ ...q, color: lin(0xffffff, 1.05), s: undefined, sx: q.s, sy: q.s, sz: q.s })), { lod: 'mid' });
  }

  // ── Litter of a lived-in place, near the walker only: potsherds, pebbles, straw, dung; tufts of
  // halfa grass and weeds along the walls, the dykes and the channels' banks.
  {
    const sherds = [], stones = [], tufts = [];
    const busy = (x, z) => Math.hypot(x / 34, (z - 27) / 30) < 1.1 || (x > -40 && x < 50 && z > -14 && z < 8);
    for (let i = 0; i < 2600 * k; i++) {
      const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0);
      if (x > -9 && x < 9 && z > -15 && z < 0.6) continue; // the yard is the room's
      const y = gy(x, z);
      if (y < WATER_Y + 0.3) continue;
      const inField = FIELDS.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
      if (busy(x, z) && r() < 0.6) {
        if (r() < 0.5) sherds.push({ x, y: y + 0.01, z, ry: r() * 6, rx: (r() - 0.5) * 0.3, s: 0.5 + r() * 0.9, color: mixc2(C.clay, 0x8a5a3a, r()) });
        else stones.push({ x, y: y + 0.02, z, rx: r() * 3, ry: r() * 3, s: 0.5 + r() * 1.2, color: mixc2(0x9a8a74, 0x6a5e50, r()) });
      } else if (!inField && r() < 0.5) tufts.push({ x, y: y - 0.02, z, ry: r() * 3, sx: 0.6 + r() * 0.6, sy: 0.35 + r() * 0.4, sz: 0.6 + r() * 0.6, color: lin(0xffffff, 0.8 + r() * 0.3) });
    }
    // tufts thicker along walls, channels and dykes
    for (const c of CHANNELS) for (let i = 0; i < 60 * k; i++) {
      const a = c[Math.floor(r() * (c.length - 1))], b2 = c[Math.min(c.length - 1, c.indexOf(a) + 1)], t = r();
      const x = a[0] + (b2[0] - a[0]) * t + (r() - 0.5) * 2.6, z = a[1] + (b2[1] - a[1]) * t + (r() - 0.5) * 2.6;
      tufts.push({ x, y: gy(x, z) - 0.02, z, ry: r() * 3, sx: 0.7 + r() * 0.5, sy: 0.5 + r() * 0.5, sz: 0.7 + r() * 0.5, color: lin(0xffffff, 0.85 + r() * 0.3), green: r() < 0.5 });
    }
    wb.inst('clay', boxGeo(0.12, 0.012, 0.09, 0.6), sherds, { lod: 'near' });
    wb.inst('rock', lumpGeo(0.05, 3, { rough: 0.25 }), stones, { lod: 'near' });
    wb.inst('crop', clumpGeo(1, 1, CROP.grass, 3, 0.6), tufts.filter((q) => !q.green), { lod: 'mid' });
    wb.inst('crop', clumpGeo(1, 1, CROP.green, 3, 0.6), tufts.filter((q) => q.green), { lod: 'mid' });
  }

  // ── The village: mud-brick houses on the mound, each its own.
  for (const [i, h] of HOUSES.entries()) house(wb, lf, gy, h, chance(400 + i), low);

  // ── Granaries: beehive silos of mud brick behind a wall, a ladder to their tops; the threshing floor.
  {
    const g = GRANARIES, f = lf(g.x, g.z, g.ry);
    f.box('mud', g.n * 3.3 + 1, 1.6, 0.45, 0, -0.3, 2.1, { color: C.render, segs: [16, 3, 1], paint: weather(gy, 1.0) });
    f.box('mud', g.n * 3.3 + 1, 1.6, 0.45, 0, -0.3, -2.1, { color: C.render, segs: [16, 3, 1], paint: weather(gy, 1.0) });
    for (let i = 0; i < g.n; i++) {
      const lx = (i - (g.n - 1) / 2) * 3.3;
      f.add('mud', latheGeo([[0, -0.3], [g.r, -0.3], [g.r * 1.02, 0.9], [g.r * 0.9, 1.9], [g.r * 0.62, 2.7], [0.32, g.h], [0.34, g.h + 0.08], [0.0, g.h + 0.1]], 18, 3), lx, 0, 0, { color: mixc2(C.render, C.renderPale, r()), paint: weather(gy, 0.9) });
      f.box('timber', 0.5, 0.4, 0.06, lx, g.h - 0.7, -g.r * 0.62 - 0.05, { color: 0x3a2a1c, lod: 'mid' });
    }
    // the threshing floor: a beaten circle, a heap of grain and chaff, sheaves waiting, a winnowing scoop
    const T = THRESHING, ty = gy(T.x, T.z);
    wb.add('earth', new THREE.CircleGeometry(T.r, 40).rotateX(-Math.PI / 2), { x: T.x, y: ty + 0.03, z: T.z }, { color: 0xb8a070, lod: 'mid' });
    wb.add('earth', heapGeo(1.8, 0.9, 1.5, 3, 1), { x: T.x + 1.5, y: ty, z: T.z - 1 }, { color: 0xd8c088, lod: 'mid' });
    wb.add('earth', heapGeo(2.4, 0.5, 1.8, 7, 1), { x: T.x - 2, y: ty, z: T.z + 2 }, { color: 0xc8b078, lod: 'mid' });
    for (let i = 0; i < 9; i++) { const a = r() * 6.3; wb.add('reed', latheGeo([[0, 0], [0.18, 0], [0.14, 0.4], [0.2, 0.7], [0, 0.95]], 9, 0.5), { x: T.x + Math.cos(a) * (T.r + 1.2), y: gy(T.x + Math.cos(a) * (T.r + 1.2), T.z + Math.sin(a) * (T.r + 1.2)), z: T.z + Math.sin(a) * (T.r + 1.2), rz: 0.2 }, { color: 0xd0b878, lod: 'mid' }); }
  }

  // ── The temple, its quay and the nilometer.
  temple(wb, gy, G, r, low);
  nilometer(wb, gy);

  // ── Shadufs on the bank, each with its basin and the channel it fills.
  const sweeps = SHADUFS.map((s) => shaduf(wb, gy, s, r));

  // ── The gatehouse round the arch back to the hall, and the plaza before the yard's south wall.
  {
    const f = lf(0, 1.0, 0, -0.3);
    f.box('mud', 4.8, 4.7, 0.7, 0, 0, 0.65, { color: C.render, segs: [8, 6, 1], paint: weather(gy, 1.2) });
    for (const s of [-1, 1]) f.box('mud', 0.6, 4.7, 1.5, s * 2.1, 0, -0.25, { color: C.render, segs: [1, 6, 3], paint: weather(gy, 1.2) });
    // a cavetto-like cornice: a projecting course and a rounded roll along the top
    f.box('mud', 5.1, 0.28, 2.6, 0, 4.7, 0.15, { color: C.renderPale });
    f.add('timber', cylGeo(0.07, 0.07, 5.0, 8, 1), 0, 4.62, 1.04, { rz: Math.PI / 2, color: C.palmLog });
  }

  // ── Boats: a cargo boat under sail beating upriver, skiffs of papyrus moored by the banks.
  const boats = boatsOnRiver(wb, r);

  // ── The reliefs cut in the pylon's face and beside the sanctuary's door (one painted decal, one draw).
  const relief = reliefs(gy);
  if (relief) scene.add(relief.mesh);

  const lod = wb.build('nile-world');
  scene.add(lod.group);

  // ── The people at work (render/world-kit/people.js), and the moving parts: the shaduf beams, the boat.
  const people = createPeople(W.people, { ground: G, quality, seed: 1300, ...PALETTES.nile });
  scene.add(people.group);
  const moving = movingParts(sweeps, boats, quality);
  scene.add(moving.group);

  const timed = Object.values(mats).filter((m) => m.userData.time);
  const shadufMen = W.people.map((d, i) => (d.act === 'shaduf' ? i : -1)).filter((i) => i >= 0);
  const idle = []; // which of them stand by a shaduf with no sweep
  return {
    group: lod.group, people, lod,
    update(t, camera, player) {
      for (const m of timed) m.userData.time.value = t;
      moving.update(t);
      // the men at the shadufs have their hands on the bucket's rope, wherever the sweep has carried it
      shadufMen.forEach((i, k) => {
        // a shaduf whose sweep has been taken (a mission's doing: moving.group.userData.takeSweep) leaves its man standing by
        const gone = moving.taken(k);
        if (gone !== !!idle[k]) { idle[k] = gone; people.drive(i, gone ? { act: 'stand', yaw: 0.5 } : null); }
        if (gone) return;
        const r = sweeps[k]?.rope, at = r && people.where(i);
        if (!at) return;
        const y = Math.min(r.tip[1] - 0.15, Math.max(r.bucket[1] + 0.35, at.y + 0.72 + 0.78 * r.lift)), u = (r.tip[1] - y) / Math.max(0.01, r.tip[1] - r.bucket[1]);
        const hx = r.tip[0] + (r.bucket[0] - r.tip[0]) * u, hz = r.tip[2] + (r.bucket[2] - r.tip[2]) * u;
        // (he stands turned to the rope)
        people.drive(i, { hands: [hx, y, hz], gap: 0.015, stack: 0.09, yaw: Math.atan2(-(hx - at.x), -(hz - at.z)) });
      });
      if (camera) { lod.update(camera); people.update(t, camera, player); }
    },
    dispose() {
      const done = new Set(Object.values(mats));
      lod.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
      people.dispose(); moving.dispose(); relief?.dispose();
      void done;
    },
  };
}

/** Far palms as silhouettes with trunks thick enough to read at a few hundred metres (cf. the kit's farPalmsGeo). */
function farGroveGeo(list) {
  return farPalmsGeo(list, { base: 0.18 * 4.5, tip: 0.1 * 4.5 });
}

/** A weathering paint for mud walls: damp and splashed at the foot, a little darker in patches higher up. */
function weather(gy, k = 1) {
  return (x, y, z) => {
    const above = y - gy(x, z);
    const foot = above < 0.5 ? 0.72 + 0.56 * Math.max(0, above) : 1;
    const patch = 1 - 0.1 * k * Math.max(0, Math.sin(x * 1.7 + z * 0.9) * Math.sin(y * 2.3 + x * 0.4));
    const streak = 1 - 0.06 * k * Math.max(0, Math.sin(x * 9.1 + z * 7.3)) * Math.min(1, above / 2);
    return foot * patch * streak;
  };
}

/**
 * One village house, its own: a plastered mud-brick block (plain mud, darker, or limewashed), a
 * raised middle room in the bigger ones, the roof's uneven parapet with the palm-log beams' ends
 * under it, a doorway with a timber frame (the door ajar in some), small high windows with wooden
 * grilles, a mud bench along the front, the stair up the side to the roof and its reed-mat shelter;
 * in the walled courtyard a bread oven, jars, a quern, a heap of fuel; on the roof fodder and baskets.
 */
function house(wb, lf, gy, h, r, low) {
  const f = lf(h.x, h.z, h.ry, Math.min(gy(h.x - h.w / 2, h.z), gy(h.x + h.w / 2, h.z), gy(h.x, h.z - h.d / 2), gy(h.x, h.z + h.d / 2)) - 0.25);
  const kind = r(), shade = kind < 0.3 ? 1.5 : kind < 0.55 ? 0.8 : 1.0 + (r() - 0.5) * 0.15;
  const wall = lin(kind < 0.3 ? 0xfff8ee : mixc2(0xffffff, 0xf0dcc0, r()), shade);
  const base = 0.25, H = h.h + base;
  // the house is the back part of its plot; the courtyard is the front part (toward -z in its own frame)
  const yardD = Math.min(h.d * 0.42, 3.4), houseD = h.d - yardD, hz = yardD / 2, front = hz - houseD / 2, yz = -houseD / 2;
  const P = weather(gy, kind < 0.3 ? 1.6 : 1.1);
  const seg = (w, hh, d) => [Math.ceil(w / 0.6), Math.ceil(hh / 0.5), Math.ceil(d / 0.6)];
  f.box('nilerender', h.w, H, houseD, 0, 0, hz, { color: wall, segs: seg(h.w, H, houseD), paint: P });
  // a raised middle room with its clerestory in the bigger houses; a lower store room at one end of others
  if (h.w > 8 && h.d > 7) {
    f.box('nilerender', h.w * 0.42, 1.15, houseD * 0.5, -h.w * 0.08, H, hz + 0.2, { color: wall, segs: [5, 2, 3], paint: P });
    for (let i = 0; i < 3; i++) f.box('timber', 0.06, 0.4, 0.06, -h.w * 0.08 - h.w * 0.15 + i * h.w * 0.15, H + 0.55, hz + 0.2 - houseD * 0.25 - 0.01, { color: 0x4a3626, lod: 'near' });
  } else if (r() < 0.6) {
    const sw = 2.2 + r() * 1.2, side = r() < 0.5 ? -1 : 1;
    f.box('nilerender', sw, H * 0.72, houseD * 0.7, side * (h.w / 2 - sw / 2), 0, hz + houseD * 0.15 + 0.3, { color: lin(wall, 0.92), segs: seg(sw, H * 0.72, houseD * 0.7), paint: P, sx: 1.0 });
  }
  // the parapet, uneven, worn down at the corners; the beams' ends under it
  for (const [w, d, x, z] of [[h.w, 0.3, 0, front + 0.15], [h.w, 0.3, 0, hz + houseD / 2 - 0.15], [0.3, houseD, -h.w / 2 + 0.15, hz], [0.3, houseD, h.w / 2 - 0.15, hz]]) {
    const n = Math.max(1, Math.round(Math.max(w, d) / 1.6));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n - 0.5, pw = w > d ? w / n : w, pd = w > d ? d : d / n;
      f.box('nilerender', pw + 0.02, 0.28 + r() * 0.22, pd + 0.02, x + (w > d ? t * w : 0), H, z + (w > d ? 0 : t * d), { color: lin(wall, 0.95), lod: 'mid' });
    }
  }
  for (let x = -h.w / 2 + 0.45; x < h.w / 2 - 0.3; x += 0.62 + r() * 0.3) f.add('timber', cylGeo(0.07 + r() * 0.02, 0.08, 0.45, 7, 1), x, H - 0.3 + (r() - 0.5) * 0.06, front - 0.1, { rx: Math.PI / 2, color: mixc2(C.palmLog, 0x5a4a38, r()), lod: 'mid' });
  // the doorway: a dark opening, a timber frame and lintel, the door of planks ajar in some
  const dx = (r() - 0.5) * h.w * 0.4;
  f.box('mud', 0.95, 1.95, 0.08, dx, base, front - 0.02, { color: 0x140e0a });
  f.box('timber', 1.35, 0.18, 0.22, dx, base + 1.95, front - 0.06, { color: 0x6a4a2e, lod: 'mid' });
  for (const k of [-1, 1]) f.box('timber', 0.12, 1.95, 0.16, dx + k * 0.53, base, front - 0.05, { color: 0x5a4028, lod: 'mid' });
  if (r() < 0.5) f.box('timber', 0.08, 1.85, 0.8, dx - 0.42, base, front - 0.42, { color: mixc2(0x6a4a2e, 0x8a6a46, r()), ry: 0.25, lod: 'mid' });
  f.box('rock', 1.2, 0.12, 0.5, dx, 0.13, front - 0.28, { color: 0x9a8a70, lod: 'mid' }); // the threshold stone
  // small high windows with wooden grilles, on the front and the sides
  for (const [wx, wz, ry] of [[-h.w * 0.3, front, 0], [h.w * 0.3, front, 0], [-h.w / 2, hz, Math.PI / 2], [h.w / 2, hz + 0.6, -Math.PI / 2]]) {
    if (Math.abs(wx - dx) < 1.2 && ry === 0) continue;
    if (r() < 0.3) continue;
    const off = ry === 0 ? [0, -0.02] : [Math.sign(wx) * 0.02, 0];
    f.box('mud', 0.5, 0.34, 0.06, wx + off[0], H - 1.0, wz + off[1], { color: 0x1a120c, ry, lod: 'mid' });
    for (let k = 0; k < 3; k++) {
      const a = -0.15 + k * 0.15;
      f.box('timber', ry === 0 ? 0.035 : 0.05, 0.34, ry === 0 ? 0.05 : 0.035, wx + (ry === 0 ? a : off[0] * 2), H - 1.0, wz + (ry === 0 ? off[1] * 2 : a), { color: 0x5a4430, lod: 'near' });
    }
  }
  // a mud bench along the front wall by the door, where the household sits in the shade
  const bx = dx + (dx < 0 ? 1.8 : -1.8);
  if (Math.abs(bx) < h.w / 2 - 0.8) f.box('nilerender', 1.6, 0.42, 0.5, bx, 0, front - 0.25, { color: lin(wall, 0.85), lod: 'mid' });
  // the courtyard wall, its gateway toward the lane
  const ywH = 1.65 + r() * 0.35, gate = (r() - 0.5) * (h.w - 2.5);
  f.box('nilerender', h.w, ywH, 0.35, 0, 0, yz - yardD / 2 + 0.17, { color: lin(wall, 0.95), segs: [Math.ceil(h.w / 0.7), 3, 1], paint: P, cut: [gate - 0.6, gate + 0.6] });
  for (const k of [-1, 1]) f.box('nilerender', 0.35, ywH, yardD, k * (h.w / 2 - 0.17), 0, yz, { color: lin(wall, 0.95), segs: [1, 3, 4], paint: P });
  // in the courtyard: the domed bread oven, storage jars, a quern, a heap of dung fuel, a lean-to of fronds
  f.add('clay', latheGeo([[0, 0], [0.55, 0], [0.56, 0.3], [0.46, 0.7], [0.25, 0.92], [0.12, 0.98], [0, 0.99]], 14, 0.6), -h.w / 2 + 1.0, base, yz + 0.2, { color: 0x8a5a3a, lod: 'mid' });
  f.box('mud', 0.3, 0.3, 0.06, -h.w / 2 + 1.0, base + 0.05, yz + 0.2 - 0.53, { color: 0x1a120c, lod: 'near' });
  for (let i = 0; i < 3; i++) f.pot('clay', PROFILES.storeJar(0.8 + r() * 0.3), h.w / 2 - 0.6 - i * 0.55, base, yz + yardD / 2 - 0.5, { color: mixc2(C.clay, C.clayRed, r()), ry: r() * 6, lod: 'near' });
  f.add('rock', boxGeo(0.6, 0.18, 0.35, 1), 0.8, base + 0.09, yz - 0.2, { color: 0x8a8070, lod: 'near' });
  f.add('earth', heapGeo(0.5, 0.35, 0.4, 3, 0.6), -h.w / 2 + 2.1, base, yz - 0.4, { color: 0x4a3a2a, lod: 'near' });
  for (let i = 0; i < (low ? 3 : 6); i++) f.add('foliage', frondGeo(2.0, 0.85, 0.15, i), h.w / 2 - 0.4, base + 1.55, yz - yardD / 2 + 0.5 + i * 0.32, { ry: Math.PI, rz: -0.75, color: lin(mixc2(0xd8c898, 0xb8a878, r()), 1.2), fx: 0, lod: 'mid' });
  // the stair to the roof up the side wall, outside it
  const side = r() < 0.5 ? -1 : 1, steps = Math.round(H / 0.3), run = (houseD - 0.6) / steps;
  for (let i = 0; i < steps; i++) f.box('nilerender', 0.8, (i + 1) * H / steps, run + 0.02, side * (h.w / 2 + 0.4), 0, hz + houseD / 2 - 0.3 - (i + 0.5) * run, { color: lin(wall, 0.85), lod: 'mid' });
  // the roof's shelter: four poles and a sagging mat of reeds, a few fronds thrown over it
  const sx = (r() - 0.5) * h.w * 0.3, sz = hz + (r() - 0.5) * houseD * 0.3, sw = 2.2 + r() * 0.9, sd = 1.7 + r() * 0.6, sh = 1.55 + r() * 0.2;
  for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.rod('timber', [sx + px * sw / 2, H, sz + pz * sd / 2], [sx + px * sw / 2, H + sh + (pz < 0 ? 0.1 : 0), sz + pz * sd / 2], 0.045, { color: C.palmLog, lod: 'mid' });
  {
    const mat = boxGeo(sw + 0.3, 0.05, sd + 0.3, 0.5, [6, 1, 4]), mp = mat.attributes.position;
    for (let i = 0; i < mp.count; i++) { const u = mp.getX(i) / (sw / 2 + 0.15), v = mp.getZ(i) / (sd / 2 + 0.15); mp.setY(i, mp.getY(i) - 0.12 * (1 - u * u) * (1 - v * v) - 0.05 * v); }
    mat.computeVertexNormals();
    f.add('reed', mat, sx, H + sh + 0.06, sz, { color: mixc2(0xc8b080, 0xa89060, r()), lod: 'mid' });
    for (let i = 0; i < (low ? 1 : 3); i++) f.add('foliage', frondGeo(sw + 0.4, 0.9, 0.25, i), sx - sw / 2 - 0.2, H + sh + 0.1, sz + (r() - 0.5) * sd, { ry: (r() - 0.5) * 0.4, color: lin(mixc2(0xe0d4a8, 0xc8b888, r()), 1.2), fx: 0, lod: 'mid' });
  }
  // on the roof: drying fodder, dung cakes stacked, baskets
  if (!low) for (let i = 0; i < 3; i++) f.add('reed', heapGeo(0.5, 0.2, 0.4, i, 0.6), (r() - 0.5) * h.w * 0.6, H, hz + (r() - 0.5) * houseD * 0.5, { color: 0xc8b070, lod: 'near' });
  if (!low && r() < 0.6) f.pot('reed', PROFILES.basket(0.9), (r() - 0.5) * h.w * 0.5, H, hz + houseD * 0.3, { color: 0xb09868, lod: 'near' });
  // jars by the door outside, a pot or two
  for (let i = 0; i < 2; i++) if (r() < 0.7) f.pot('clay', PROFILES.waterJar(0.9 + r() * 0.3), dx + (i ? 1 : -1) * (0.9 + r() * 0.4), 0.2, front - 0.45, { color: mixc2(C.clay, C.clayRed, r()), ry: r() * 6, lod: 'near' });
}

/** The temple: its quay and landing stair, the pylon with its flagstaffs, the court and colonnades, the sanctuary, the enclosure. */
function temple(wb, gy, G, r, low) {
  const T = TEMPLE, P = T.pylon, x = T.x, half = P.gap / 2 + P.w / 2;
  const y0 = gy(x, P.z) - 0.4;
  // the quay: a stone face down to the water, a paved top, a broad stair down to the water on the temple's axis
  const Q = T.quay;
  wb.box('stone', Q.x1 - Q.x0, 3.6, 0.6, (Q.x0 + Q.x1) / 2, WATER_Y - 1.8, Q.z - 0.1, { color: C.limestone, segs: [20, 6, 1], paint: (xx, yy) => (yy < WATER_Y + 0.35 ? 0.5 : yy < WATER_Y + 0.9 ? 0.72 : 1) });
  wb.box('flags', Q.x1 - Q.x0, 0.2, 9, (Q.x0 + Q.x1) / 2, -0.12, Q.z + 4.6, { color: 0xa89a80, segs: [16, 1, 4], paint: (xx, yy, zz) => 0.85 + 0.15 * Math.sin(xx * 0.7 + zz * 1.3) * Math.sin(xx * 0.23) });
  for (let i = 0; i < 9; i++) wb.box('stone', 9, 0.22, 0.45, x, -0.2 - 0.22 * (i + 1) + 0.02, Q.z - 0.4 - i * 0.45, { color: i > 5 ? 0x9a8c74 : C.limestone, lod: 'mid' });
  // the pylon: two battered towers, a cornice and a roll along their edges, the gateway between
  for (const s of [-1, 1]) {
    const g = boxGeo(P.w, P.h, P.d, 3, [8, 10, 4]);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + P.h / 2) / P.h; p.setX(i, p.getX(i) * (1 - 0.1 * t)); p.setZ(i, p.getZ(i) * (1 - 0.22 * t)); }
    g.computeVertexNormals();
    wb.add('stone', g, { x: x + s * half, y: y0 + P.h / 2, z: P.z }, { color: C.sandstone, paint: (xx, yy, zz) => 0.86 + 0.14 * Math.sin(yy * 0.9 + xx * 0.13) * Math.sin(xx * 0.7) });
    // the cornice: a flared course at the top, and the torus roll
    const cw = P.w * 0.9 + 0.6, cd = P.d * 0.78 + 0.6;
    wb.box('stone', cw, 0.9, cd, x + s * half, y0 + P.h, P.z, { color: 0xd8c098 });
    wb.box('stone', cw - 0.3, 0.3, cd - 0.3, x + s * half, y0 + P.h - 0.3, P.z, { color: 0xb89c74 });
    // the four slots for the flagstaffs on the front, and the masts in them, with pennants
    for (const k2 of [-0.22, 0.22]) {
      const fx = x + s * half + k2 * P.w;
      // the mast of cedar stands in its recess in the battered face, clamped at the top through a window
      wb.box('stone', 1.1, P.h - 0.6, 0.12, fx, y0, P.z - P.d / 2 + 0.1, { color: 0x9a8264, lod: 'mid' });
      wb.rod('timber', [fx, y0, P.z - P.d / 2 - 0.25], [fx, y0 + P.h + 8, P.z - P.d / 2 + 0.3], 0.36, { r1: 0.18, color: 0x7a5a3a, seg: 10 });
      wb.box('timber', 1.3, 0.5, 0.9, fx, y0 + P.h - 2.8, P.z - P.d / 2 - 0.05, { color: 0x5a4028, lod: 'mid' });
      wb.box('mud', 1.0, 0.8, 0.1, fx, y0 + P.h - 2.0, P.z - P.d / 2 + 0.16, { color: 0x2a1e14, lod: 'mid' });
      // two long pennants, red and white, hanging off the mast's head in the breeze
      for (const [k3, col] of [[0, 0xa83a26], [1, 0xe8e0cc]]) {
        const pg = new THREE.PlaneGeometry(0.5, 5.5, 1, 8).translate(0, -2.75, 0);
        const pp = pg.attributes.position;
        for (let i = 0; i < pp.count; i++) { const t = -pp.getY(i) / 5.5; pp.setX(i, pp.getX(i) + Math.sin(t * 5 + k3) * 0.25 * t); pp.setZ(i, t * 1.2); }
        pg.computeVertexNormals();
        wb.add('foliage', fxBy(atlasUV(pg, ATLAS.trunk), (xx, yy) => Math.min(1, -yy / 5.5) * 1.5), { x: fx + 0.2 * k3, y: y0 + P.h + 7.6, z: P.z - P.d / 2 + 0.3, ry: Math.PI / 2 + 0.4 }, { color: lin(col, 1.4), lod: 'far' });
      }
    }
    // the relief on the front: the king smiting his enemies, in panels, the old paint faded
    // (the relief on the front, the king smiting his enemies, is a decal: reliefs() below)
  }
  // the gateway: a stone frame higher than the passage, its lintel with the winged disc
  wb.box('stone', P.gap + 2.2, 2.4, P.d + 0.4, x, y0 + 7.5, P.z, { color: 0xd8c4a0 });
  for (const s of [-1, 1]) wb.box('stone', 1.1, 7.5, P.d + 0.4, x + s * (P.gap / 2 + 0.55), y0, P.z, { color: 0xd0bc98 });
  wb.box('stone', 2.6, 0.5, 0.06, x, y0 + 8.4, P.z - P.d / 2 - 0.23, { color: 0x4a6a8a, lod: 'mid' });
  wb.box('stone', 0.7, 0.7, 0.07, x, y0 + 8.3, P.z - P.d / 2 - 0.24, { color: 0xb84a2a, lod: 'mid' });
  // the paving of the gate passage and the court
  const Cc = T.court, cy = gy(x, (Cc.z0 + Cc.z1) / 2);
  wb.box('flags', P.gap + 0.2, 0.1, P.d + 0.8, x, y0 + 0.3, P.z, { color: 0xa89a80 });
  wb.box('flags', Cc.x1 - Cc.x0, 0.1, Cc.z1 - (P.z + P.d / 2), (Cc.x0 + Cc.x1) / 2, cy - 0.06, (P.z + P.d / 2 + Cc.z1) / 2, { color: 0xa49478, segs: [10, 1, 10], paint: (xx, yy, zz) => 0.85 + 0.15 * Math.sin(xx * 0.9 + zz * 0.6) });
  // the court's walls, stone, with a cornice
  const cz0 = P.z + P.d / 2;
  for (const s of [-1, 1]) {
    const wx = s < 0 ? Cc.x0 - 0.6 : Cc.x1 + 0.6;
    wb.box('stone', 1.2, Cc.h, Cc.z1 - cz0, wx, cy - 0.4, (cz0 + Cc.z1) / 2, { color: C.sandstone, segs: [1, 4, 10], paint: (xx, yy) => 0.9 + 0.1 * Math.sin(yy * 1.3) });
    wb.box('stone', 1.6, 0.5, Cc.z1 - cz0, wx, cy - 0.4 + Cc.h, (cz0 + Cc.z1) / 2, { color: 0xd8c098 });
  }
  // the colonnades: papyrus-bundle columns with closed-bud capitals, an architrave, a roof of slabs to the wall
  const col = latheGeo([[0, 0], [0.62, 0], [0.66, 0.4], [0.7, 0.9], [0.66, 2.0], [0.58, 4.6], [0.52, 5.4], [0.62, 5.7], [0.7, 6.0], [0.62, 6.35], [0.4, 6.5], [0.45, 6.55], [0.45, 6.9], [0, 6.9]], low ? 12 : 20, 3);
  const colList = [];
  for (const s of [-1, 1]) {
    const cx = s < 0 ? Cc.x0 + 2.6 : Cc.x1 - 2.6, wx = s < 0 ? Cc.x0 - 0.6 : Cc.x1 + 0.6;
    for (let z = Cc.z0 + 2.4; z < Cc.z1 - 1; z += 3.3) colList.push({ x: cx, y: cy - 0.05, z, ry: r() * 6, color: mixc2(C.sandstone, 0xd8c4a0, r()) });
    wb.box('stone', 1.2, 0.9, Cc.z1 - Cc.z0 - 1.2, cx, cy + 6.85, (Cc.z0 + Cc.z1) / 2, { color: 0xd0bc94 });
    wb.box('stone', Math.abs(wx - cx) + 0.6, 0.45, Cc.z1 - Cc.z0 - 1.2, (cx + wx) / 2, cy + 7.75, (Cc.z0 + Cc.z1) / 2, { color: 0xc8b48c });
  }
  wb.inst('stone', col, colList);
  // painted bands on the columns' shafts: a frieze of faded colour (red, blue, yellow) under the capitals
  for (const c of colList) for (const [yy, colr] of [[4.9, 0x8a3a24], [5.05, 0x3a5a7a], [5.2, 0xa88a3a]]) wb.add('stone', cylGeo(0.565, 0.57, 0.12, 16, 1, true), { x: c.x, y: cy + yy, z: c.z }, { color: colr, lod: 'mid' });
  // the sanctuary: a block with a cornice, its tall doorway with leaves of cedar, shut
  const S = T.sanct, sy = gy(x, (S.z0 + S.z1) / 2) - 0.4;
  wb.box('stone', S.x1 - S.x0, S.h, S.z1 - S.z0, x, sy, (S.z0 + S.z1) / 2, { color: C.sandstone, segs: [8, 4, 8], paint: (xx, yy) => 0.88 + 0.12 * Math.sin(yy * 0.8 + xx * 0.2) });
  wb.box('stone', S.x1 - S.x0 + 0.8, 0.8, S.z1 - S.z0 + 0.8, x, sy + S.h, (S.z0 + S.z1) / 2, { color: 0xd8c098 });
  wb.box('stone', 4.2, 6.2, 0.6, x, sy, S.z0 - 0.25, { color: 0xd8c4a0 });
  wb.box('timber', 2.6, 5.0, 0.2, x, sy + 0.4, S.z0 - 0.5, { color: 0x6a4a2a });
  for (const s of [-1, 1]) for (let b = 0; b < 4; b++) wb.box('timber', 0.12, 0.08, 0.06, x + s * 0.7, sy + 1.2 + b * 1.1, S.z0 - 0.62, { color: 0xc8a050, lod: 'near' });
  // the enclosure: a thick mud-brick wall in panels (pan-bedded courses rise and fall), a coping
  const Wl = T.wall, t = Wl.t, pyl0 = x - half - P.w / 2, pyl1 = x + half + P.w / 2;
  const encl = [[Wl.x0 + t / 2, (Wl.z0 + Wl.z1) / 2, t, Wl.z1 - Wl.z0], [Wl.x1 - t / 2, (Wl.z0 + Wl.z1) / 2, t, Wl.z1 - Wl.z0], [(Wl.x0 + Wl.x1) / 2, Wl.z1 - t / 2, Wl.x1 - Wl.x0, t], [(Wl.x0 + pyl0) / 2, Wl.z0 + t / 2, pyl0 - Wl.x0, t], [(pyl1 + Wl.x1) / 2, Wl.z0 + t / 2, Wl.x1 - pyl1, t]];
  for (const [ex, ez, ew, ed] of encl) {
    const ey = Math.min(gy(ex - ew / 2, ez - ed / 2), gy(ex + ew / 2, ez + ed / 2), gy(ex, ez)) - 0.5;
    wb.box('mud', ew, Wl.h + 0.5, ed, ex, ey, ez, { color: mixc2(C.mudDark, C.render, 0.45), segs: [Math.ceil(ew / 1.2), 4, Math.ceil(ed / 1.2)], paint: (xx, yy, zz) => weather(gy, 1.4)(xx, yy, zz) * (0.92 + 0.08 * Math.sign(Math.sin((xx + zz) * 0.5))) });
    wb.box('mud', ew + 0.2, 0.25, ed + 0.2, ex, ey + Wl.h + 0.5, ez, { color: 0xa08060, lod: 'mid' });
  }
  // a pair of seated colossi of red granite before the pylon, on their plinths, looking out to the river
  for (const sgn of [-1, 1]) {
    const sx = x + sgn * (P.gap / 2 + 2.7), sz = P.z - P.d / 2 - 2.6, yy = gy(sx, sz) - 0.1;
    const f = localFrame(wb, sx, sz, Math.PI, yy), G2 = 0x6a4a44, G3 = 0x7a5650;
    f.box('stone', 2.0, 0.9, 3.0, 0, 0, 0, { color: 0xb8a07c });
    f.box('rock', 1.5, 1.7, 1.9, 0, 0.9, -0.35, { color: G2 }); // the throne
    f.box('rock', 1.5, 2.2, 0.35, 0, 2.6, -1.15, { color: G2 }); // its back
    for (const k of [-0.36, 0.36]) {
      f.box('rock', 0.5, 1.25, 0.55, k, 0.9, 0.95, { color: G3 }); // shins
      f.box('rock', 0.52, 0.45, 1.35, k, 2.15, 0.45, { color: G3 }); // thighs
      f.box('rock', 0.62, 0.12, 0.85, k, 0.9, 1.05, { color: G3 }); // feet
      f.box('rock', 0.22, 0.22, 1.0, k * 1.55, 2.6, 0.35, { color: G3 }); // forearms along the thighs
    }
    f.add('rock', latheGeo([[0.0, 0], [0.42, 0], [0.48, 0.5], [0.62, 1.05], [0.5, 1.2], [0.2, 1.25], [0, 1.25]], 10, 1), 0, 2.6, -0.45, { sz: 0.62, color: G3 }); // torso
    f.add('rock', boxGeo(0.95, 0.9, 0.8, 1, [2, 2, 2]), 0, 4.25, -0.4, { color: G2 }); // the nemes headcloth
    f.add('rock', lumpGeo(0.27, 7, { sy: 1.25, sx: 0.85, sz: 0.9, rough: 0.03, detail: 1 }), 0, 4.15, -0.1, { color: G3 }); // the face
    f.box('rock', 0.62, 0.62, 0.62, 0, 4.7, -0.42, { color: G2 }); // the crown's base
  }
  // offering tables before the gate, jars of oil and beer by them, a heap of lotus and bread
  for (const sgn of [-1, 1]) {
    const tx = x + sgn * 1.0, tz = P.z - P.d / 2 - 4.6, ty = gy(tx, tz);
    wb.box('stone', 0.9, 0.75, 0.6, tx, ty, tz, { color: 0xc8b494, lod: 'mid' });
    wb.box('stone', 1.1, 0.1, 0.8, tx, ty + 0.75, tz, { color: 0xd4c0a0, lod: 'mid' });
    for (let i = 0; i < 2; i++) pot(wb, 'clay', PROFILES.storeJar(0.7), { x: tx + sgn * 0.75, z: tz - 0.3 + i * 0.5, ry: i }, { color: C.clayRed, lod: 'near' });
    wb.add('clay', lumpGeo(0.16, sgn + 5, { sy: 0.6, rough: 0.2 }), { x: tx, y: ty + 0.88, z: tz }, { color: 0xb88a50, lod: 'near' });
  }
  void G; void r;
}

/**
 * The reliefs: the king striding with his mace raised over a knot of kneeling captives, a god facing
 * him, columns of signs between, in sunk relief (shadowed and lit edges) with the last of the paint
 * on them, painted once on a canvas and laid on the pylon towers' faces and the sanctuary's front.
 * Original drawing, in the manner of New Kingdom temple reliefs. Null without a canvas (the tests).
 */
function reliefs(gy) {
  if (!HAS_DOM) return null;
  const tex = reliefTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const T = TEMPLE, P = T.pylon, half = P.gap / 2 + P.w / 2, y0 = gy(T.x, P.z) - 0.4;
  const geos = [];
  const lean = (0.11 * P.d) / P.h;
  for (const s of [-1, 1]) {
    const w = P.w * 0.78, h = P.h * 0.7, ym = y0 + 1.4 + h / 2, t = (ym - y0) / P.h;
    const g = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).rotateX(lean);
    if (s < 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    g.translate(T.x + s * half, ym, P.z - (P.d / 2) * (1 - 0.22 * t) - 0.02);
    geos.push(g);
  }
  const S = T.sanct, sy = gy(T.x, (S.z0 + S.z1) / 2) - 0.4;
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(5, 6).rotateY(Math.PI);
    if (s > 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    g.translate(T.x + s * 5.2, sy + 4.4, S.z0 - 0.02);
    geos.push(g);
  }
  const geo = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'nile-reliefs';
  mesh.userData.noShadow = true;
  mesh.renderOrder = 2;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose(); } };
}

/** The relief painted: 1024 x 1024, transparent round the cut lines and the paint. */
function reliefTexture() {
  const N = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const r = chance(77);
  // shapes as polygons in a 1000 x 1000 frame, y down
  const poly = (pts) => { g.beginPath(); g.moveTo(pts[0][0] * 1.024, pts[0][1] * 1.024); for (const [x, y] of pts.slice(1)) g.lineTo(x * 1.024, y * 1.024); g.closePath(); };
  const ell = (x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x * 1.024, y * 1.024, rx * 1.024, ry * 1.024, a, 0, Math.PI * 2); };
  // sunk relief: the cut's shadowed edge and lit edge, then what is left of the paint inside
  const cut = (draw, paint, alpha = 0.55) => {
    g.save();
    g.lineJoin = 'round';
    g.translate(3, 3); draw(); g.strokeStyle = 'rgba(40,26,14,0.9)'; g.lineWidth = 7; g.stroke();
    g.translate(-5, -5); draw(); g.strokeStyle = 'rgba(255,236,200,0.55)'; g.lineWidth = 3; g.stroke();
    g.translate(2, 2); draw(); g.fillStyle = paint; g.globalAlpha = alpha * (0.6 + r() * 0.5); g.fill();
    g.globalAlpha = 1; g.strokeStyle = 'rgba(70,46,26,0.6)'; g.lineWidth = 1.6; g.stroke();
    g.restore();
  };
  const SKIN = '#9a4a28', LINEN = '#efe6d2', BLUE = '#2f4f7a', GOLD = '#c89a3a', GREEN = '#3e6a4a';
  // a frame line and a band of sky signs along the top
  g.fillStyle = 'rgba(60,40,22,0.7)'; g.fillRect(20, 40, N - 40, 4); g.fillRect(20, N - 40, N - 40, 4);
  for (let x = 40; x < N - 40; x += 46) cut(() => { const c = x / 1.024; poly([[c, 8], [c + 9, 26], [c + 28, 28], [c + 12, 38], [c + 18, 58], [c, 46], [c - 18, 58], [c - 12, 38], [c - 28, 28], [c - 9, 26]]); }, GOLD, 0.25);
  // the king, striding to the right, the blue war crown, his mace raised behind
  const K = (pts) => pts.map(([x, y]) => [x + 330, y + 120]);
  cut(() => poly(K([[-30, 590], [-6, 330], [-40, 300], [-60, 220], [-40, 175], [40, 168], [70, 210], [52, 300], [20, 330], [44, 590]])), SKIN); // body, shoulders frontal
  cut(() => poly(K([[-44, 330], [56, 330], [96, 470], [-60, 470]])), LINEN); // the kilt, its apron forward
  cut(() => poly(K([[20, 470], [36, 470], [120, 760], [176, 790], [96, 800], [80, 770]])), SKIN); // the front leg striding
  cut(() => poly(K([[-40, 470], [-12, 470], [-20, 770], [6, 800], [-62, 802], [-50, 770]])), SKIN); // the back leg
  cut(() => { ell(K([[6, 110]])[0][0], K([[6, 110]])[0][1], 46, 54); }, SKIN); // the head
  cut(() => poly(K([[-34, 108], [-40, 40], [-10, -20], [40, -30], [70, 10], [60, 70], [44, 96], [38, 120]])), BLUE); // the khepresh crown
  cut(() => poly(K([[44, 104], [62, 116], [48, 128], [40, 160], [20, 166]])), SKIN); // face and the false beard
  cut(() => poly(K([[-40, 200], [-130, 120], [-150, 30], [-128, 22], [-104, 110], [-30, 170]])), SKIN); // the raised arm
  cut(() => { ell(K([[-150, 10]])[0][0], K([[-150, 10]])[0][1], 34, 26, -0.4); }, '#e8e0cc'); // the mace head
  cut(() => poly(K([[-140, 30], [-128, 26], [-60, 230], [-74, 236]])), GOLD); // its handle down behind
  cut(() => poly(K([[48, 210], [180, 290], [196, 280], [196, 300], [176, 304], [44, 250]])), SKIN); // the forward arm, grasping
  cut(() => poly(K([[-40, 220], [70, 220], [70, 236], [-40, 236]])), GREEN, 0.45); // the broad collar
  // the captives, kneeling in a knot before him, their hands raised
  for (let i = 0; i < 4; i++) {
    const cx = 560 + i * 52, cy = 420 + (i % 2) * 24;
    cut(() => poly([[cx, cy], [cx + 38, cy + 20], [cx + 50, cy + 130], [cx + 110, cy + 190], [cx + 106, cy + 240], [cx - 10, cy + 240], [cx - 6, cy + 150]]), i % 2 ? '#c8a070' : '#6a4a2a');
    cut(() => { ell(cx + 10, cy - 30, 30, 34); }, i % 2 ? '#c8a070' : '#6a4a2a');
    cut(() => poly([[cx - 6, cy + 30], [cx - 70, cy - 10], [cx - 76, cy - 70], [cx - 60, cy - 74], [cx - 50, cy - 20], [cx + 8, cy + 10]]), i % 2 ? '#c8a070' : '#6a4a2a');
  }
  // a god facing him from the far side, holding out the sickle sword
  const G = (pts) => pts.map(([x, y]) => [x + 870, y + 150]);
  cut(() => poly(G([[-24, 560], [-16, 300], [-50, 230], [-30, 160], [30, 160], [46, 230], [20, 300], [30, 560]])), SKIN);
  cut(() => poly(G([[-30, 300], [40, 300], [44, 430], [-34, 430]])), LINEN);
  cut(() => poly(G([[-20, 430], [0, 430], [-40, 740], [-90, 770], [-30, 770]])), SKIN);
  cut(() => poly(G([[10, 430], [30, 430], [40, 740], [70, 770], [10, 770]])), SKIN);
  cut(() => { ell(G([[0, 100]])[0][0], G([[0, 100]])[0][1], 42, 50); }, SKIN);
  cut(() => poly(G([[-30, 70], [-20, -60], [0, -80], [20, -60], [30, 70]])), '#e8e0cc');
  cut(() => poly(G([[-40, 200], [-160, 300], [-176, 290], [-60, 186]])), SKIN);
  cut(() => poly(G([[-176, 292], [-230, 250], [-250, 270], [-210, 300], [-170, 310]])), GOLD);
  // columns of signs between them: invented marks in the manner of hieroglyphs (birds, reeds, water, eyes, loaves)
  const sign = (x, y, k) => {
    switch (k % 7) {
      case 0: cut(() => poly([[x - 16, y + 14], [x, y - 16], [x + 4, y - 6], [x + 18, y - 4], [x + 6, y + 4], [x + 10, y + 16]]), BLUE, 0.4); break; // a bird
      case 1: cut(() => poly([[x - 3, y + 18], [x - 3, y - 14], [x + 8, y - 18], [x + 4, y - 8], [x + 3, y + 18]]), GREEN, 0.4); break; // a reed
      case 2: cut(() => { g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo((x - 18 + i * 9) * 1.024, y * 1.024); g.lineTo((x - 13 + i * 9) * 1.024, (y - 6) * 1.024); g.lineTo((x - 9 + i * 9) * 1.024, y * 1.024); } }, BLUE, 0.0); break; // water
      case 3: cut(() => { ell(x, y, 16, 8); }, '#e8e0cc', 0.4); break; // an eye, a mouth
      case 4: cut(() => { g.beginPath(); g.arc(x * 1.024, (y + 8) * 1.024, 14, Math.PI, 0); g.closePath(); }, GOLD, 0.4); break; // a loaf
      case 5: cut(() => poly([[x - 14, y - 4], [x + 14, y - 4], [x + 14, y + 4], [x - 14, y + 4]]), SKIN, 0.3); break; // a mat
      default: cut(() => { ell(x, y, 9, 9); }, '#c8603a', 0.45); // the sun
    }
  };
  for (let c = 0; c < 3; c++) {
    const x = 470 + c * 42;
    g.fillStyle = 'rgba(50,32,18,0.55)'; g.fillRect((x + 21) * 1.024, 110, 2.5, 280);
    for (let k = 0; k < 6; k++) sign(x, 120 + k * 44, c * 6 + k + Math.floor(r() * 3));
  }
  for (let c = 0; c < 2; c++) for (let k = 0; k < 14; k++) sign(60 + c * 46, 120 + k * 52, c * 14 + k * 3);
  // weathering: the paint and edges worn away in patches, salts and dirt streaking down
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.35})`; g.beginPath(); g.ellipse(r() * N, r() * N, 10 + r() * 60, 6 + r() * 40, r() * 3, 0, 6.3); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 40; i++) { const x = r() * N; g.fillStyle = 'rgba(60,44,28,0.12)'; g.fillRect(x, r() * N * 0.5, 2 + r() * 6, 200 + r() * 500); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The nilometer: its stair between stone walls down into the river, the cubit scale cut in the east wall. */
function nilometer(wb, gy) {
  const N = NILOMETER, len = N.steps * N.run + 1.2, zc = N.z0 - len / 2, CUBIT = 0.524;
  for (let i = 0; i < N.steps; i++) {
    const top = -N.rise * (i + 1);
    wb.box('stone', N.x1 - N.x0, top + 3.2, N.run + 0.02, (N.x0 + N.x1) / 2, -3.2, N.z0 - N.run * (i + 0.5), { color: top < WATER_Y + 0.25 ? 0x7a7060 : C.limestone, paint: (x, y) => (y < WATER_Y + 0.3 ? 0.62 : 1) });
  }
  for (const x of [N.x0 - 0.3, N.x1 + 0.3]) wb.box('stone', 0.6, 4.1, len, x, -3.2, zc, { color: C.limestone, segs: [1, 6, 8], paint: (xx, y) => (y < WATER_Y + 0.4 ? 0.58 : y < WATER_Y + 1 ? 0.8 : 1) });
  wb.box('stone', N.x1 - N.x0 + 1.2, 4.1, 0.6, (N.x0 + N.x1) / 2, -3.2, N.z0 - len - 0.3, { color: C.limestone, paint: (xx, y) => (y < WATER_Y + 0.4 ? 0.58 : 1) });
  // the scale on the east wall's inner face: a line, the cubits numbered by strokes, the palms between
  const fx = N.x1 - 0.004;
  wb.box('rock', 0.012, 3.0, 0.03, fx, -3.0, N.z0 - 2.0, { color: 0x3a2e20, lod: 'mid' });
  for (let c = 0; c <= 5; c++) {
    const y = -3.0 + c * CUBIT;
    wb.box('rock', 0.012, 0.025, 0.36, fx, y, N.z0 - 2.0 + 0.18, { color: 0x2e2418, lod: 'mid' });
    for (let s = 0; s < c + 1; s++) wb.box('rock', 0.012, 0.1, 0.02, fx, y + 0.05, N.z0 - 2.4 - s * 0.05, { color: 0x2e2418, lod: 'near' });
    if (c < 5) for (let p = 1; p < 7; p++) wb.box('rock', 0.012, 0.012, 0.12, fx, y + (p * CUBIT) / 7, N.z0 - 2.0 + 0.06, { color: 0x4a3c2c, lod: 'near' });
  }
  void gy;
}

/**
 * A shaduf on the bank's lip: two mud posts and the crossbar; below them on the bank's face a mud
 * trough the bucket is emptied into, and the channel it feeds running back through the bank to the
 * gardens. The sweep, its rope and bucket move (movingParts).
 */
function shaduf(wb, gy, s, r) {
  const zp = s.zBank + SHADUF_POST, y = gy(s.x, zp);
  for (const k of [-0.6, 0.6]) {
    wb.box('mud', 0.42, 2.2 + 0.5, 0.42, s.x + k, y - 0.5, zp, { color: C.render, segs: [1, 3, 1], paint: (xx, yy) => (yy - y < 0.3 ? 0.74 : 1) });
    wb.box('mud', 0.48, 0.07, 0.48, s.x + k, y + 2.2, zp, { color: 0xc8a478 });
  }
  wb.rod('timber', [s.x - 0.82, y + 2.33, zp], [s.x + 0.82, y + 2.33, zp], 0.06, { color: C.timber });
  // the trough on the bank's face where the bucket is emptied, and the cut through the lip to the channel
  const tz = zp - 1.7, ty = gy(s.x, tz);
  wb.box('mud', 1.3, 0.55, 0.9, s.x + 0.2, ty - 0.25, tz, { color: 0x8a6c4c, paint: (xx, yy) => (yy < ty ? 0.7 : 1) });
  wb.add('channel', boxGeo(1.0, 0.02, 0.6, 1), { x: s.x + 0.2, y: ty + 0.26, z: tz }, { color: 0xffffff, fx: 0.25 });
  wb.add('channel', strip([[s.x + 0.2, tz + 0.4], [s.x + 0.1, zp], [s.x, s.zBank + 1.5]], 0.32, (xx, zz) => gy(xx, zz) + 0.06, { tile: 1, uvAlong: true }), {}, { color: 0xffffff, fx: 0.3, lod: 'mid' });
  wb.add('clay', latheGeo(PROFILES.waterJar(1.1), 14, 0.6), { x: s.x - 1.4, y: gy(s.x - 1.4, zp + 0.8), z: zp + 0.8, ry: r() * 6 }, { color: C.clayRed, lod: 'near' });
  return { x: s.x, y: y + 2.38, z: zp, water: WATER_Y, trough: [s.x + 0.2, ty + 0.3, tz], phase: s.phase };
}

/** Boats on the river: a cargo boat under a tall square sail working upriver, papyrus skiffs, and their path. */
function boatsOnRiver(wb, r) {
  // moored skiffs off the banks (static, in the world builder)
  for (const [x, z, ry] of [[-22, -20.5, 0.2], [52, -21, -0.1], [-80, -20, 0.05], [74, -20.5, 0.3]]) {
    const by = WATER_Y + 0.05;
    for (const k of [-0.22, 0, 0.22]) wb.add('reed', tubeGeo([[-3.2, 0.9, k * 0.5], [-2.2, 0.2, k], [0.8, 0.05, k * 1.1], [3.6, 0.2, k], [4.6, 1.0, k * 0.4]], 0.14 - Math.abs(k) * 0.15, 8, 0.5, 30), { x, y: by, z, ry }, { color: 0xb8a060, lod: 'mid' });
  }
  void r;
  return [{ x0: -420, x1: 420, z: -95, speed: 1.4, phase: 0 }, { x0: -420, x1: 420, z: -150, speed: -0.9, phase: 300 }];
}

/**
 * The parts that move: each shaduf's sweep see-sawing with its bucket and counterweight, the boats
 * going up and down the river. Plain lit materials with vertex colours (cheap: one mesh each).
 */
function movingParts(sweeps, boats, quality) {
  const group = new THREE.Group();
  group.name = 'nile-moving';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const geos = [];
  const colored = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = lin(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const merge = (list) => { const out = mergeAll(list); geos.push(out); return out; };
  // the sweep: a pole about its pivot, the mud counterweight on the short end, rope and bucket on the long
  const sweepGeo = merge([
    colored(new THREE.CylinderGeometry(0.045, 0.065, 4.4, 8).rotateX(Math.PI / 2).translate(0, 0, -1.4), 0x8a6a46),
    colored(new THREE.IcosahedronGeometry(0.26, 1).scale(1, 1.1, 1).translate(0, -0.18, 0.85), 0x6a5038),
  ]);
  const ropeGeo = merge([colored(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, -0.5, 0), 0xb09460)]);
  const bucketGeo = merge([colored(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 10).translate(0, -0.15, 0), 0x7a5a3a)]);
  const parts = sweeps.map((s) => {
    const sw = new THREE.Mesh(sweepGeo, mat), rope = new THREE.Mesh(ropeGeo, mat), bucket = new THREE.Mesh(bucketGeo, mat);
    sw.position.set(s.x, s.y, s.z);
    group.add(sw, rope, bucket);
    return { s, sw, rope, bucket };
  });
  // A handle for a mission (render/missions/nile.js): shaduf i's sweep, rope and bucket taken off its
  // posts (the Collectors have them), or given back. The posts, the trough and the channel stay.
  const taken = new Set();
  group.userData.takeSweep = (i, on = true) => {
    const p = parts[i]; if (!p) return;
    if (on) taken.add(i); else taken.delete(i);
    p.sw.visible = p.rope.visible = p.bucket.visible = !on;
  };
  // the boat: a hull of planks with raised ends, a mast, a tall square sail on its yards, a steering oar
  const boatGeo = merge([
    colored(hull(), 0x7a5a3a),
    colored(new THREE.CylinderGeometry(0.1, 0.14, 9, 8).translate(0, 4.5, 0), 0x6a4a2e),
    colored(new THREE.BoxGeometry(0.1, 0.1, 6.8).translate(0, 8.6, 0.3), 0x6a4a2e),
    colored(new THREE.BoxGeometry(0.1, 0.1, 6.8).translate(0, 2.0, 0.3), 0x6a4a2e),
    colored(new THREE.PlaneGeometry(6.6, 6.4, 4, 4).rotateY(Math.PI / 2).translate(0.15, 5.3, 0.3), 0xe8e0cc),
    colored(new THREE.CylinderGeometry(0.06, 0.06, 5, 6).rotateX(0.9).translate(0, 1.2, 6.2), 0x5a4030),
    colored(new THREE.BoxGeometry(1.6, 1.0, 2.2).translate(0, 1.0, -1.5), 0xb89a6a),
  ]);
  const boatMeshes = boats.map(() => { const m = new THREE.Mesh(boatGeo, mat); group.add(m); return m; });
  void quality;
  const up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    /** Whether shaduf i's sweep has been taken. */
    taken: (i) => taken.has(i),
    update(t) {
      for (const { s, sw, rope, bucket } of parts) {
        // a cycle of SHADUF_CYCLE seconds: the bucket pulled down into the river, swung up full on the
        // counterweight, drawn in over the trough and emptied, let down again
        const c = ((t + s.phase) % SHADUF_CYCLE) / SHADUF_CYCLE, lift = c < 0.45 ? c / 0.45 : c < 0.6 ? 1 : 1 - (c - 0.6) / 0.4;
        const th = -0.62 + 0.62 * (0.5 - 0.5 * Math.cos(Math.PI * lift));
        sw.rotation.set(th, 0, 0);
        const tip = new THREE.Vector3(0, 0, -3.6).applyEuler(sw.rotation).add(sw.position);
        // the bucket: down in the water at the bottom, then drawn in to hang over the trough
        const inward = c < 0.45 ? 0 : c < 0.6 ? Math.min(1, (c - 0.45) / 0.08) : Math.max(0, 1 - (c - 0.6) / 0.1);
        const low = new THREE.Vector3(tip.x, s.water - 0.05 + lift * 1.2, tip.z), over = new THREE.Vector3(...s.trough);
        const b = low.lerp(over, inward);
        bucket.position.copy(b);
        bucket.rotation.set(c > 0.5 && c < 0.6 ? -1.2 * Math.sin(Math.PI * (c - 0.5) / 0.1) : 0, 0, 0);
        const dv = new THREE.Vector3().subVectors(tip, b), len = dv.length();
        rope.position.copy(tip); rope.scale.set(1, len, 1);
        rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dv.multiplyScalar(-1 / len));
        s.rope = { tip: [tip.x, tip.y, tip.z], bucket: [b.x, b.y, b.z], lift };
        void up;
      }
      boats.forEach((b, i) => {
        const span = b.x1 - b.x0, u = (((t * b.speed + b.phase) % span) + span) % span;
        const m = boatMeshes[i];
        m.position.set(b.speed > 0 ? b.x0 + u : b.x1 - u, WATER_Y - 0.15 + Math.sin(t * 0.8 + i) * 0.04, b.z);
        m.rotation.set(Math.sin(t * 0.6 + i) * 0.015, b.speed > 0 ? -Math.PI / 2 : Math.PI / 2, Math.sin(t * 0.7) * 0.02);
      });
    },
    dispose() { for (const g of geos) g.dispose(); mat.dispose(); },
  };
}

/** A Nile boat's hull: long, flat-bottomed, its ends rising. Along z, about 14 m. */
function hull() {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, z = -7 + t * 14, rise = Math.pow(Math.abs(t - 0.5) * 2, 3) * 1.6;
    pts.push([z, rise, 1.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.05 - 0.025))) + 0.05]);
  }
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [z0, y0, w0] = pts[i], [z1, y1, w1] = pts[i + 1];
    for (const s of [-1, 1]) {
      const a = [s * w0, y0 + 0.9, z0], b = [s * w1, y1 + 0.9, z1], c = [s * w1 * 0.6, y1, z1], d = [s * w0 * 0.6, y0, z0];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    pos.push(-w0 * 0.6, y0, z0, w0 * 0.6, y0, z0, w1 * 0.6, y1, z1, -w0 * 0.6, y0, z0, w1 * 0.6, y1, z1, -w1 * 0.6, y1, z1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g);
  m.material.side = THREE.DoubleSide;
  return g;
}

function mergeAll(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
