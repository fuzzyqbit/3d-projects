// A Bronze Age smithy in Britain, about 1500 BC (docs/research/workshops-ancient.md, "The look of
// the room"), the smithy of the hillside village by the copper mine in its world
// (docs/js/worlds/smithy.js): north Wales, in the manner of the Great Orme. Walls of wattle under a
// daub of clay and dung, smoke-blackened above head height and over the hearth; under the great
// hipped thatch a loft floor of poles and hurdles, daubed against sparks and open over the hearth, so
// the smoke rises into the roof space and seeps out through the thatch (no chimney and no louvre: a
// louvre on the ridge is medieval). The daylight comes in at the doorway; the hearth lights the rest.
// A packed earth floor, dark with charcoal dust. The
// hearth, clay built up on a kerb of stones, glows under its charcoal, blown by two pairs of bellows
// of whole goatskins through pipes and clay nozzles (tuyeres), with a crucible in the coals. Which
// kind of bellows British smiths used is not known: the leather has rotted away and only the clay
// nozzles are found; skin bags are shown here, the pot bellows painted in Egypt are what the guided
// build makes. Baskets and a heap of charcoal; bun-shaped (plano-convex) ingots of copper and small
// cakes of tin on a hide; crucibles, spare nozzles, stone axe moulds, new-cast axes and casting
// waste for remelting on the clay bench along the wall, with whetstones and red ochre; hammerstones
// (beach cobbles, as in the mines) and a flat anvil stone; coarse flat-based bucket urns for water;
// green hazel rods for lifting crucibles; and a doorway onto the yard of its world
// (render/worlds/smithy.js; without the world, a sunlit yard and a hurdle fence painted outside it).
// Nothing of the east Mediterranean: no oxhide ingots, no mud brick, no necked jars on ring stands,
// no balance.
//
// The hearth's charcoal bed glows and crawls (the ember shader), small flames lick over it, and
// the shell's smoke rises from it to the smoke hole in the loft. Twelve draw calls (the cakes of tin are
// one of their own, so that a mission can take them).
import * as THREE from 'three';
import {
  roomMaterials, createDresser, finish, carveShell, chance, lin, mixc2, boxGeo, latheGeo, lumpGeo, heapGeo,
  slabGeo, clumpGeo, fxBy, pot, PROFILES, fullBasket, heapLumps,
} from './workshop-kit.js';
import { registerSurface, PAINT } from '../surfaces.js';

// Daub: clay and dung with chopped straw pressed over the wattle, hand-smoothed, cracked as it
// dried, here and there fallen away to show the woven rods beneath. The smithy's walls inside, and
// (render/worlds/smithy.js) outside and the village's houses.
export const DAUB = registerSurface('smithy-daub', (P, r) => {
  const { texture, cracks, shade } = PAINT;
  P.rect(0, 0, 512, 512, { c: '#9a8262', h: 0.5, r: 0.94, m: 0 });
  for (let i = 0; i < 60; i++) P.blot(r() * 512, r() * 512, 30 + r() * 110, { c: r() < 0.5 ? '#a88e6c' : '#86704f', ca: 0.25, h: r() < 0.5 ? 0.53 : 0.47, ha: 0.3 }, 0.4 + r() * 0.5);
  for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512; P.blot(x, y, 14 + r() * 26, { c: '#b09878', ca: 0.08, h: 0.54, ha: 0.4, r: 0.85, ra: 0.3 }, 0.3); }
  // the wattle's rods showing faintly through where the daub is thin
  for (let y = 0; y < 512; y += 26) P.rect(0, y + r() * 4, 512, 9, { c: '#8a7254', ca: 0.06, h: 0.47, ha: 0.25 });
  for (let i = 0; i < 26; i++) P.blot(r() * 512, r() * 512, 8 + r() * 18, { c: shade('#6a5a44', 0.9 + r() * 0.2), ca: 0.18, h: 0.45, ha: 0.4 }, 0.6);
  for (let i = 0; i < 600; i++) { const x = r() * 512, y = r() * 512, a = r() * Math.PI; P.line(x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 0.7, { c: '#c8b088', ca: 0.4 }); }
  cracks(P, r, 256, 256, 9, 100, { c: '#3a2c1e', a: 0.4, h: 0.44 });
  texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 24, dark: 0.14 });
}, 2.2);
/** The daub's own colour (sRGB), the base the dressing's tints are taken against. */
export const DAUB_BASE = 0x9a8262;

const H = 4.4;
// The opening in the loft floor: the smoke hole over the hearth, up into the dark of the thatch.
const HOLES = [
  { x0: -1.3, x1: 0.0, z0: -9.35, z1: -8.05 },
];
// Logs carrying the loft run front to back, clear of the holes.
const LOGS = [-4.4, -1.4, 1.6, 4.6];
// (the same doorway as the world's gate onto the yard: docs/js/worlds/smithy.js DOOR)
const DOOR = { z: -3.0, w: 1.4, h: 2.05 };

/** Shell options: the doorway through the west wall; no sun's shafts (the thatch is whole: nothing lets the sun in from above). */
export const SHELL = {
  openings: [{ side: 'x0', at: DOOR.z, y: 0.02, w: DOOR.w, h: DOOR.h }],
  shafts: [],
};

// Colours (sRGB) of the things in the room.
const C = {
  render: 0x8a7c6c, soot: 0x2a1e16, earth: 0x6e5640, clayRed: 0xb4643c, clayBuff: 0xc89a6a, leather: 0x6a4428,
  reed: 0xc8aa70, reedSooty: 0x5a4430, pole: 0x4a3a2a, char: 0x1a1612, mouldStone: 0x8a8c7e, cobble: 0x7a7468,
  hide: 0x8a6a4a, elder: 0x8a7a5a,
};
// Metals, as factors on the brass surface (linear).
const COPPER = [1.0, 0.6, 1.15], COPPER_DULL = [0.62, 0.36, 0.6], TIN = [0.95, 1.7, 5.5], BRONZE = [0.78, 0.62, 0.62];

export function dressRoom(scene, room, quality = 'high') {
  const low = quality === 'low';
  const r = chance(1500);
  const { x0, x1, z0, z1 } = room.size, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const hearth = room.solids[0];

  // The shell's plank roof goes (this loft is poles and daubed hurdles, with holes in it); so do the
  // iron vices on its benches, a thousand years too early, and its plain glowing ball of coals.
  carveShell(scene, room.id, {
    keys: ['planks', 'timber'],
    cuts: [[[x0 - 0.5, H - 0.32, z0 - 0.5], [x1 + 0.5, H + 0.1, z1 + 0.5]]],
    drop: ['iron'],
    hide: (o) => o.material?.isMeshBasicMaterial && o.geometry?.type === 'SphereGeometry',
  });

  const mats = roomMaterials([DAUB, 'earth', 'timber', 'reed', 'rock', 'metal', 'clay', 'coal', 'ember', 'flame', 'glow'], { extra: { metal: { roughness: 1.6, metalness: 0.55 } } });
  mats[DAUB].userData.base = lin(DAUB_BASE);
  const d = createDresser(mats), tinD = createDresser(mats);
  const lumps = [];
  const nearHearth = (x, z) => Math.max(0, 1 - Math.hypot(x - hearth.x, z - hearth.z) / 4.5);

  // ── The walls' daub over the wattle, sooted black above head height and over the hearth.
  const soot = (x, y, z) => {
    const up = THREE.MathUtils.smoothstep(y, 0.8, 3.3), near = nearHearth(x, z), door = Math.max(0, 1 - Math.hypot(x - x0, z - DOOR.z) / 2.2);
    const k = 1 - up * (0.92 + 0.08 * near) - 0.3 * near * (1 - up) + 0.2 * door * (1 - up);
    return mixLinArr(lin(C.soot), [1, 1, 1], Math.max(0.02, Math.min(1.1, k)));
  };
  const panel = (len, x, z, ry, y = 0, h = H) => d.add(DAUB, boxGeo(len, h, 0.025, d.tile(DAUB), [Math.ceil(len / 0.5), Math.ceil(h / 0.4), 1]), { x, y: y + h / 2, z, ry }, { color: C.render, paint: soot });
  panel(W, cx, z0 + 0.012, 0);
  panel(D, x1 - 0.012, cz, Math.PI / 2);
  // the west wall, round the doorway
  const dz0 = DOOR.z - DOOR.w / 2, dz1 = DOOR.z + DOOR.w / 2;
  panel(dz0 - z0, x0 + 0.012, (z0 + dz0) / 2, Math.PI / 2);
  panel(z1 - dz1, x0 + 0.012, (dz1 + z1) / 2, Math.PI / 2);
  panel(DOOR.w, x0 + 0.012, DOOR.z, Math.PI / 2, DOOR.h + 0.02, H - DOOR.h - 0.02);
  // The near wall's face round the arch is left as the shell made it; a sooty band along its top.
  d.add(DAUB, boxGeo(W, 0.9, 0.025, d.tile(DAUB), [24, 3, 1]), { x: cx, y: H - 0.45, z: z1 - 0.012 }, { color: C.render, paint: soot });

  // ── The floor: packed earth, black with charcoal dust round the hearth, worn paler from the door.
  {
    const g = new THREE.PlaneGeometry(W, D, 24, 22).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / d.tile('earth'), -p.getZ(i) / d.tile('earth'));
    d.add('earth', g, { x: cx, y: 0.004, z: cz }, {
      color: C.earth,
      paint: (x, y, z) => {
        const n = nearHearth(x, z), path = Math.max(0, 1 - Math.abs(x) / 1.4) * (z > -8 ? 1 : 0), door = Math.max(0, 1 - Math.hypot(x - x0, z - DOOR.z) / 2.5);
        return Math.max(0.12, 0.85 - 0.7 * n * n + 0.15 * path + 0.35 * door + (Math.sin(x * 1.7) * Math.cos(z * 1.3)) * 0.06);
      },
    });
  }

  // ── The loft under the thatch: four great logs front to back, poles across them, hurdles of woven
  // hazel laid over the poles and a skin of daub on top against sparks.
  for (const lx of LOGS) d.add('timber', latheLog(0.16, D + 0.8), { x: lx, y: H - 0.16, z: cz, rx: Math.PI / 2 }, { color: C.pole, paint: (x, y, z) => 0.35 + 0.3 * (1 - nearHearth(x, z)) });
  for (let z = z0 + 0.12; z < z1 - 0.05; z += 0.3) {
    // a pole across, broken where it would cross a hole
    let a = x0 - 0.35;
    const cuts = HOLES.filter((h) => z > h.z0 - 0.04 && z < h.z1 + 0.04).sort((p, q) => p.x0 - q.x0);
    for (const h of [...cuts, { x0: x1 + 0.35, x1: x1 + 0.35 }]) {
      if (h.x0 - a > 0.2) d.rod('timber', [a, H + 0.055, z], [h.x0, H + 0.055, z], 0.05 + r() * 0.015, { color: mixc2(C.pole, 0x4a3420, r()), paint: (x, y, zz) => 0.3 + 0.35 * (1 - nearHearth(x, zz)) });
      a = h.x1;
    }
  }
  {
    const s = new THREE.Shape().moveTo(x0 - 0.4, -z1 - 0.4).lineTo(x1 + 0.4, -z1 - 0.4).lineTo(x1 + 0.4, -z0 + 0.4).lineTo(x0 - 0.4, -z0 + 0.4).lineTo(x0 - 0.4, -z1 - 0.4);
    for (const h of HOLES) s.holes.push(new THREE.Path().moveTo(h.x0, -h.z1).lineTo(h.x0, -h.z0).lineTo(h.x1, -h.z0).lineTo(h.x1, -h.z1).lineTo(h.x0, -h.z1));
    d.add('reed', slabGeo(s, 0.04, 1.2), { y: H + 0.105 }, { color: C.reedSooty, paint: (x, y, z) => 0.35 + 0.4 * (1 - nearHearth(x, z)) });
    d.add(DAUB, slabGeo(s.clone(), 0.14, d.tile(DAUB)), { y: H + 0.145 }, { color: 0x6a5240 });
    // the dark of the roof space seen up through the hole (in the world, the underside of its thatch)
    if (!room.world) for (const h of HOLES) d.box('glow', 3.2, 0.02, 3.2, (h.x0 + h.x1) / 2 - 0.4, H + 1.6, (h.z0 + h.z1) / 2 - 0.25, { color: lin(0x0e0b09) });
  }

  // ── The clay bench along the west wall, and what is kept on it.
  const ledge = { x: x0 + 0.24, z0: -10.6, z1: -4.05, h: 0.42 };
  d.box(DAUB, 0.48, ledge.h, ledge.z1 - ledge.z0, ledge.x, 0, (ledge.z0 + ledge.z1) / 2, { color: 0xa88a6a, paint: (x, y, z) => 0.8 - 0.3 * nearHearth(x, z) });
  const onLedge = ledge.h;
  for (let i = 0; i < 5; i++) pot(d, 'clay', PROFILES.crucible(1.05), { x: ledge.x + (r() - 0.5) * 0.14, y: onLedge, z: -10.3 + i * 0.2, ry: r() * 6 }, { color: mixc2(C.clayBuff, 0x8a6a50, r() * 0.6) });
  // a stack of two crucibles, one in the other, and spare clay nozzles (tuyeres)
  pot(d, 'clay', PROFILES.crucible(1.05), { x: ledge.x, y: onLedge + 0.05, z: -10.3, ry: 1 }, { color: 0x7a5a44 });
  for (let i = 0; i < 4; i++) d.add('clay', latheGeo([[0.03, 0], [0.032, 0.17], [0.04, 0.18], [0.018, 0.18], [0.012, 0]], 10, d.tile('clay')), { x: ledge.x + 0.1 - (i % 2) * 0.12, y: onLedge + 0.035, z: -9.1 + i * 0.07, rz: Math.PI / 2, ry: 0.2 }, { color: mixc2(C.clayRed, 0x5a4030, i * 0.2) });
  // stone axe moulds (fine sandstone, as found in Britain and Ireland), open, the axe-shaped hollow
  // dark in each half; one bound shut with cord
  for (const [z, ry] of [[-8.4, 0.1], [-8.1, -0.15]]) {
    d.box('rock', 0.1, 0.045, 0.21, ledge.x, onLedge, z, { ry, color: C.mouldStone });
    d.add('rock', slabGeo(axeShape(), 0.004, 0.2), { x: ledge.x, y: onLedge + 0.044, z, ry: ry + Math.PI / 2 }, { color: 0x2a2420 });
  }
  d.box('rock', 0.1, 0.09, 0.21, ledge.x - 0.02, onLedge, -7.7, { ry: 0.05, color: 0x7e847a });
  d.box('reed', 0.106, 0.012, 0.03, ledge.x - 0.02, onLedge + 0.03, -7.74, { color: 0x9a845a });
  d.box('reed', 0.106, 0.012, 0.03, ledge.x - 0.02, onLedge + 0.03, -7.62, { color: 0x9a845a });
  // two axes new from the mould, still rough, their seam fins not yet ground off; and beside them
  // the casting waste kept for the next melt: the stubs broken from the pouring cups, spills
  {
    const bx = ledge.x, bz = -6.6;
    for (const [dz, ry] of [[-0.12, Math.PI / 2 + 0.12], [0.1, Math.PI / 2 - 0.2]]) d.add('metal', slabGeo(axeShape(), 0.014, 0.3, 0.003), { x: bx + 0.01, y: onLedge + 0.002, z: bz + dz, ry }, { color: BRONZE });
    for (let i = 0; i < 6; i++) d.add('metal', lumpGeo(0.012 + (i % 3) * 0.005, i, { sy: 0.5, rough: 0.35, detail: 1 }), { x: bx + 0.02 + (r() - 0.5) * 0.08, y: onLedge + 0.008, z: bz - 0.5 + i * 0.06 }, { color: i % 2 ? COPPER_DULL : BRONZE });
  }
  // whetstones and a lump of red ochre
  d.box('rock', 0.05, 0.025, 0.14, ledge.x + 0.05, onLedge, -5.8, { ry: 0.4, color: 0x9a948a });
  d.box('rock', 0.045, 0.02, 0.11, ledge.x - 0.06, onLedge, -5.55, { ry: -0.3, color: 0x6a6660 });
  d.add('rock', lumpGeo(0.035, 3, { rough: 0.3 }), { x: ledge.x, y: onLedge + 0.02, z: -5.25 }, { color: 0xa04a2a });
  // a small bucket urn of water at the end of the bench
  pot(d, 'clay', bucketUrn(0.55), { x: ledge.x, y: onLedge, z: -4.45 }, { color: C.clayBuff });

  // ── The hearth: clay built up over the room's hearth block on a kerb of stones, burnt red round its bowl.
  {
    const hx = hearth.x, hz = hearth.z, top = hearth.h;
    const fired = (x, y, z) => { const rr = Math.hypot(x - hx, z - hz); return mixLinArr(lin(0x3a2a20), lin(0xd08a60), Math.min(1, Math.max(0, (rr - 0.3) / 0.6)) * 0.6 + (y < 0.3 ? 0.35 : 0)); };
    d.box(DAUB, 1.5, top + 0.01, 1.5, hx, 0, hz, { segs: [6, 3, 6], color: 0xffffff, paint: fired });
    // the kerb: cobbles and slabs set round its foot
    for (let i = 0; i < 20; i++) {
      const t = (i + 0.5) / 20, side = Math.floor(t * 4), u = (t * 4) % 1 - 0.5, sx = [u, 0.5, -u, -0.5][side], sz = [-0.5, u, 0.5, -u][side];
      d.add('rock', lumpGeo(0.11 + r() * 0.04, 40 + i, { sx: 1.2, sy: 0.7, rough: 0.12, detail: 1 }), { x: hx + sx * 1.56, y: 0.05, z: hz + sz * 1.56, ry: r() * 3 }, { color: mixc2(C.cobble, 0x5e5a54, r()) });
    }
    d.add('clay', latheGeo([[0.5, 0], [0.66, 0], [0.7, 0.07], [0.67, 0.13], [0.6, 0.15], [0.52, 0.11], [0.48, 0.04]], 28, d.tile('clay')), { x: hx, y: top, z: hz }, { color: 0x8a4a2e, paint: (x, y, z) => (y > top + 0.1 ? 0.55 : 0.85) });
    // the charcoal bed: a heap glowing hottest in the middle, where the blast comes in
    const bed = fxBy(heapGeo(0.55, 0.2, 0.55, 7, 0.5), (x, y) => 0.55 + 0.6 * Math.min(1, y / 0.2));
    d.add('ember', bed, { x: hx, y: top + 0.02, z: hz }, { color: [1, 1, 1] });
    // black lumps not yet caught, round the edge of the bed
    for (let i = 0; i < (low ? 30 : 70); i++) {
      const a = r() * Math.PI * 2, rr = 0.32 + r() * 0.25;
      lumps.push({ x: hx + Math.cos(a) * rr, y: top + 0.05 + (0.55 - rr) * 0.3, z: hz + Math.sin(a) * rr, rx: r() * 3, ry: r() * 3, s: 0.7 + r() * 0.8, color: C.char });
    }
    // a crucible down in the coals, glowing red with its copper melting
    d.add('ember', fxBy(latheGeo(PROFILES.crucible(1.1), 16, 0.5), () => 0.62), { x: hx + 0.12, y: top + 0.1, z: hz + 0.05 }, { color: [1, 0.85, 0.8] });
    // flames licking up from the bed
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, rr = i ? 0.2 : 0;
      d.add('flame', fxBy(clumpGeo(0.24 + r() * 0.12, 0.34 + r() * 0.2, [0, 0, 1, 1], 2, 0), () => i * 0.37), { x: hx + Math.cos(a) * rr, y: top + 0.14, z: hz + Math.sin(a) * rr, ry: r() * 3 }, { color: [1, 1, 1] });
    }
    // two clay nozzles through the rim, from the back on each side, each blown by a pair of skin
    // bellows behind the hearth through pipes of hollowed elder
    for (const s of [-1, 1]) {
      const tip = [hx + s * 0.28, top + 0.12, hz - 0.36], back = [hx + s * 0.62, top + 0.2, hz - 0.78];
      nozzle(d, back, tip);
      for (const k of [0, 1]) bagBellows(d, [hx + s * (0.62 + (k - 0.5) * 0.44), 0, hz - 1.5], back, r);
    }
  }

  // ── Charcoal: a heap in the far corner, baskets of it along the back wall, one by the hearth.
  d.add('earth', heapGeo(1.15, 0.55, 0.95, 3, 0.8), { x: 4.55, y: 0, z: -9.75 }, { color: 0x15110e });
  heapLumps(lumps, 4.55, -9.75, 1.1, 0.55, 0.9, low ? 90 : 240, r, C.char);
  for (let i = 0; i < 14; i++) lumps.push({ x: 3.2 + r() * 2.6, y: 0.03, z: -10.7 + r() * 2.2, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 0.6, color: C.char });
  for (const [x, z, s] of [[2.6, -10.45, 1], [3.2, -10.55, 0.9], [5.3, -8.15, 1.05], [1.55, -9.6, 0.85]]) fullBasket(d, x, z, s, r, lumps, { fillColor: 0x141110, lumpColor: C.char });

  // ── Metal on hand, on an old hide: bun-shaped copper ingots (cast in a bowl hollow, so flat on
  // the top and rounded beneath; some lie dome up), small cakes of tin, a basket of scrap.
  {
    const mx = 5.15, mz = -2.6;
    d.box('clay', 1.2, 0.012, 1.4, mx, 0.004, mz, { color: C.hide, ry: 0.05 });
    const buns = [[-0.3, -0.35, 1.0, 0], [0.02, -0.4, 1.1, 1], [-0.12, -0.08, 0.9, 0], [0.22, -0.12, 0.95, 1], [-0.38, 0.12, 0.85, 1], [-0.1, 0.2, 1.05, 0], [-0.2, -0.22, 0.8, 0, 0.06]];
    for (const [dx, dz, s, up, y = 0] of buns) d.add('metal', latheGeo(bunIngot(s), 18, 0.3), { x: mx + dx, y: 0.012 + y + (up ? 0.064 * s : 0), z: mz + dz, rx: (up ? Math.PI : 0) + (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25, ry: r() * 6 }, { color: up ? COPPER_DULL : mixLinArr(COPPER_DULL, COPPER, 0.4) });
    // a big one leaning against the wall, its rough underside showing
    d.add('metal', latheGeo(bunIngot(1.35), 18, 0.3), { x: x1 - 0.14, y: 0.17, z: mz + 0.55, rz: Math.PI / 2 - 0.3 }, { color: COPPER_DULL });
    // (the tin is a mesh of its own, so that a mission can take it: `takeTin`, at the foot of dressRoom)
    for (let i = 0; i < 6; i++) tinD.add('metal', latheGeo(bunIngot(0.36 + (i % 3) * 0.05), 12, 0.3), { x: mx + 0.28 + (i % 3) * 0.1, y: 0.012 + Math.floor(i / 3) * 0.022, z: mz + 0.42 + (r() - 0.5) * 0.06, rx: (r() - 0.5) * 0.3 }, { color: TIN });
    // the scrap basket: broken tools and casting waste
    pot(d, 'reed', PROFILES.basket(0.8), { x: 5.4, z: -4.0, ry: 1 }, { color: 0xb8a070 });
    for (let i = 0; i < 16; i++) { const a = r() * 6.3, rr = Math.sqrt(r()) * 0.16; d.add('metal', lumpGeo(0.025 + r() * 0.025, i, { sy: 0.35, rough: 0.5 }), { x: 5.4 + Math.cos(a) * rr, y: 0.24, z: -4.0 + Math.sin(a) * rr, ry: r() * 3, rx: r() }, { color: r() < 0.5 ? COPPER : [0.7, 0.62, 0.55] }); }
  }

  // ── Stone tools: a flat anvil stone by the hearth with hammerstones; more cobbles by the ledge.
  d.add('rock', lumpGeo(0.28, 11, { sx: 1.3, sy: 0.4, sz: 1.0, rough: 0.12, detail: 1 }), { x: 1.35, y: 0.09, z: -8.55, ry: 0.4 }, { color: 0x8a8478 });
  for (const [x, z, s] of [[1.25, -8.5, 0.07], [1.75, -8.25, 0.06], [-5.3, -4.7, 0.075], [-5.1, -5.0, 0.055]]) d.add('rock', lumpGeo(s, x * 13, { sx: 1.25, sy: 0.85, rough: 0.12, detail: 1 }), { x, y: x > 0 && z > -8.6 && z < -8.4 ? 0.22 : s * 0.75, z, ry: r() * 3 }, { color: C.cobble });
  d.add('rock', lumpGeo(0.24, 19, { sx: 1.2, sy: 0.45, rough: 0.1, detail: 1 }), { x: -5.15, y: 0.08, z: -5.6, ry: 1.1 }, { color: 0x6e6a62 });

  // ── Water: big flat-based bucket urns by the door (coarse, a finger-pressed cordon under the rim),
  // one set a little into the floor; another by the hearth to cool things in, and a coarse bowl.
  pot(d, 'clay', bucketUrn(1.6), { x: x0 + 0.5, y: -0.06, z: -1.2, ry: 0.5 }, { color: C.clayBuff });
  pot(d, 'clay', bucketUrn(1.25), { x: x0 + 0.45, z: -0.6, ry: 2 }, { color: mixc2(C.clayBuff, 0x6a5040, 0.5) });
  pot(d, 'clay', bucketUrn(1.2), { x: -1.75, z: -8.05, ry: 1.3 }, { color: mixc2(C.clayBuff, C.clayRed, 0.3) });
  d.add('clay', latheGeo(PROFILES.bowl(1.2), 18, 0.6), { x: -1.45, z: -8.55 }, { color: 0x8a6a4a });

  // ── Green hazel rods for lifting crucibles, leaning on the back wall; hides where the bellows-men kneel.
  for (let i = 0; i < 3; i++) d.rod('timber', [1.6 + i * 0.12, 0, z0 + 0.35], [1.5 + i * 0.1, 1.05, z0 + 0.06], 0.012, { color: 0x7a8a4a });
  for (const [x, z, w, dd, ry] of [[-0.62, -10.62, 1.0, 0.55, 0.05], [0.62, -10.62, 1.0, 0.55, -0.04], [-5.3, -3.9, 0.9, 1.3, 0.02]]) d.box('clay', w, 0.012, dd, x, 0.004, z, { ry, color: mixc2(C.hide, 0x5a4030, r()) });

  // ── The doorway: a timber frame, a stone sill, a wicker hurdle across it, the sunlit yard outside.
  {
    const fx = x0 - 0.2;
    d.box('timber', 0.46, 0.16, DOOR.w + 0.5, fx, DOOR.h, DOOR.z, { color: 0x6a4a30 });
    for (const s of [-1, 1]) d.box('timber', 0.46, DOOR.h, 0.1, fx, 0, DOOR.z + s * (DOOR.w / 2 - 0.05), { color: 0x6a4a30 });
    d.box('rock', 0.5, 0.06, DOOR.w, fx, 0, DOOR.z, { color: 0x9a9080 });
    // Without its world, a wicker hurdle across the doorway and a sunlit yard painted outside; in the
    // world the doorway opens onto the yard (render/worlds/smithy.js), the hurdle leaning by it there.
    if (!room.world) {
      hurdle(d, x0 - 0.5, DOOR.z, DOOR.w - 0.14, 0.86);
      // the yard: its trodden earth, a hurdle fence across it in the sun, an urn by it, the sky above
      d.add('earth', new THREE.PlaneGeometry(3.6, 8).rotateX(-Math.PI / 2), { x: x0 - 2.2, y: 0.002, z: -2.5 }, { color: 0x9a8a62 });
      hurdle(d, x0 - 3.9, -2.5, 9, 1.2);
      // the bright sky over the fence
      d.box('glow', 0.05, 5, 12, x0 - 5.5, 0.8, -2.5, { color: lin(0xf4e8d4, 3.0) });
      d.box('glow', 3.6, 0.02, 9, x0 - 2.3, 4.2, -2.5, { color: lin(0xfff2dc, 3.4) });
      pot(d, 'clay', bucketUrn(1.3), { x: x0 - 3.3, z: -3.6 }, { color: C.clayBuff });
    }
  }

  d.inst('coal', lumpGeo(0.028, 5, { rough: 0.35 }), lumps, { name: 'charcoal' });
  // The shell's puffs over the hearth are steam-grey; over charcoal they are smoke, brown-grey and thinner.
  scene.getObjectByName('atmosphere')?.traverse((o) => { const u = o.material?.uniforms; if (u?.puff && u.colour) { u.colour.value.set(0x4a423a); u.strength.value = 0.7; } });
  const group = d.build('dressing-smithy');
  // A handle for a mission (render/missions/smithy.js): the smith's cakes of tin taken off their hide
  // (the Collectors have them), or given back. Everything else stays.
  const tin = tinD.build('smithy-tin');
  group.add(tin);
  group.userData.takeTin = (on = true) => { tin.visible = !on; };
  scene.add(group);
  return finish(group, mats);
}

const mixLinArr = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

/** A rough log, bark and all, along y. */
function latheLog(r, len) {
  const g = new THREE.CylinderGeometry(r * 0.92, r, len, 10, 6);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(y * 3.1 + x * 9) * 0.06 + Math.cos(y * 1.7) * 0.04;
    p.setXYZ(i, x * k, y, z * k);
    uv.setXY(i, uv.getX(i) * 2 * Math.PI * r / 2, (y + len / 2) / 2);
  }
  g.computeVertexNormals();
  return g;
}
/**
 * A bun (plano-convex) ingot's profile, base at y = 0: rounded beneath where it set in its bowl-shaped
 * hollow, flat and a little dished on top; about 25 cm across and 6 cm thick at s = 1.
 */
function bunIngot(s = 1) {
  return [[0, 0], [0.05, 0.004], [0.09, 0.016], [0.115, 0.034], [0.126, 0.052], [0.122, 0.062], [0.08, 0.06], [0, 0.056]].map(([rr, y]) => [rr * s, y * s]);
}
/**
 * A coarse flat-based bucket urn of the Middle Bronze Age (the Deverel-Rimbury kind, in an original
 * shape): straight sides flaring a little, a raised cordon under the rim, the walls thick. About
 * 25 cm tall at s = 1.
 */
function bucketUrn(s = 1) {
  return [[0, 0], [0.075, 0], [0.084, 0.012], [0.1, 0.17], [0.108, 0.19], [0.104, 0.2], [0.106, 0.24], [0.11, 0.25], [0.098, 0.252], [0.094, 0.24], [0.078, 0.025], [0, 0.02]].map(([rr, y]) => [rr * s, y * s]);
}
/** A flat axe's outline (the mould's hollow): a narrow butt widening to a curved blade, 16 cm long. */
function axeShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.08, -0.018); s.lineTo(0.04, -0.03); s.quadraticCurveTo(0.09, 0, 0.04, 0.03); s.lineTo(-0.08, 0.018); s.lineTo(-0.08, -0.018);
  return s;
}
/** A clay nozzle from a to b. */
function nozzle(d, a, b) {
  d.rod('clay', a, b, 0.032, { r1: 0.022, color: 0x7a4a34, seg: 10 });
}
/**
 * A bag bellows on the floor at p, pointing at `to`: a whole goatskin, its neck tied round a pipe of
 * hollowed elder that runs up to the clay nozzle's back; the open end gripped between two sticks,
 * opened to draw air in and closed and pressed down to drive it out. (Which kind British smiths used
 * is not known; bags like this are the kind shown in the yard of the smithy's world too.)
 */
function bagBellows(d, p, to, r) {
  const [x, , z] = p, dx = to[0] - x, dz = to[2] - z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ry = Math.atan2(ux, uz);
  d.add('clay', lumpGeo(0.22, Math.round(x * 10 + z), { sx: 0.75, sy: 0.5, sz: 1.25, rough: 0.12, detail: 1 }), { x, y: 0.1, z, ry }, { color: mixc2(0x4a3020, 0x5e3e26, r()) });
  // the two sticks across the open end
  const bx = x - ux * 0.27, bz = z - uz * 0.27, px = uz, pz = -ux;
  for (const h of [0.1, 0.2]) d.rod('timber', [bx - px * 0.15, h, bz - pz * 0.15], [bx + px * 0.15, h, bz + pz * 0.15], 0.014, { color: 0x6a5032 });
  // the pipe from the neck up to the nozzle
  d.rod('timber', [x + ux * 0.25, 0.1, z + uz * 0.25], to, 0.02, { color: C.elder });
}
/** A wicker hurdle across an opening: upright stakes with withies woven through. */
function hurdle(d, x, z, w, h) {
  for (let i = 0; i <= 7; i++) d.rod('timber', [x, 0, z - w / 2 + (i / 7) * w], [x, h + 0.05, z - w / 2 + (i / 7) * w], 0.018, { color: 0x6a5032 });
  for (let k = 0; k < 9; k++) d.box('reed', 0.05, 0.075, w, x, 0.06 + k * (h - 0.1) / 9, z, { color: mixc2(0x9a8050, 0x7a6038, (k % 3) / 3) });
}
