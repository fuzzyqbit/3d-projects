// What the background people wear, world by world: each costume is a function (lod) -> a figure's
// geometry (render/world-kit/figure.js), a body dressed for its time and place, with the hair, beards
// and hats some of its people have (options) and the things they carry (items, by the names the
// worlds' data uses: jar, basket, hoe, sickle, staff, sheaf, palette, pot).
//
// The dress follows each world's lore (docs/data/lore) and the usual evidence for its period; what is
// uncertain is listed in docs/superpowers/plans/2026-11-28-worlds.md ("The people").
import * as THREE from 'three';
import { createBody, TONE } from './figure.js';
import { BONE } from '../../core/pose.js';

const PI = Math.PI;
const WHITE = 0xcfc9bc, LINEN = 0xc4bba6, LEATHER = 0x5a3e28, DARK = 0x2a2018, WOOD = 0x8a6a46, IRON = 0x45423e, STRAW = 0xd4bc82;

// ── Things carried (each built with its grip at the origin; see core/pose.js for how each is held) ──
const cyl = (r0, r1, len, seg = 7) => new THREE.CylinderGeometry(r1, r0, len, seg, 1);
/** A long tool: its shaft from the end in the hand along -z, `head` at the far end. */
function tool(B, name, { len = 1.2, r = 0.016, wood = WOOD, head = null, swing = 'chop', hold = 'tool', rate = null } = {}) {
  const opt = B.item(name, hold, { tool: { len, swing }, rate });
  B.held(cyl(r, r, len, 6).rotateX(PI / 2).translate(0, 0, -len / 2 + 0.06), { opt, color: wood });
  if (head) for (const [g, color] of head(len)) B.held(g, { opt, color });
  return opt;
}
/** A staff, its foot at the origin, standing up y. */
function staff(B, name = 'staff', { len = 1.7, grip = 1.2, r = 0.017, wood = 0x6a4a2a, knob = null } = {}) {
  const opt = B.item(name, 'stick', { tool: { len, grip } });
  B.held(cyl(r, r * 0.85, len, 6).translate(0, len / 2, 0), { opt, color: wood });
  if (knob) B.held(new THREE.SphereGeometry(r * 1.7, 7, 5).translate(0, len, 0), { opt, color: knob });
  return opt;
}
/** Something on the head (bound to the head): pieces [geometry, colour] built with the crown at y = 0. */
function onHead(B, name, pieces, extra = {}) {
  const opt = B.item(name, 'head', { tool: { half: extra.half ?? 0.16, up: extra.up ?? 0.15 } }), y = B.S.crown - 0.012 * B.k;
  for (const [g, color] of pieces) B.add(B.piece(g.scale(B.k, B.k, B.k).translate(0, y, 0.004), { bone: BONE.head, tone: TONE.own, color, opt, out: false }));
  return opt;
}
/** Something on the right shoulder or the back (bound to the chest): pieces placed in the figure's rest space. */
function onChest(B, name, hold, pieces) {
  const opt = B.item(name, hold);
  for (const [g, color] of pieces) B.add(B.piece(g, { bone: BONE.chest, tone: TONE.own, color, opt, out: false }));
  return opt;
}
/** Something hanging from the right hand, its handle at the origin (or the left with {left: true}). */
function inHand(B, name, hold, pieces, extra = {}) {
  const opt = B.item(name, hold, extra);
  for (const [g, color, left] of pieces) B.held(g, { opt, color, left: !!left });
  return opt;
}
const lathe = (B, pts, seg = 10) => B.lathe(pts, seg);
const jarGeo = (B, s = 1) => lathe(B, [[0.001, 0], [0.085 * s, 0.0], [0.16 * s, 0.1 * s], [0.18 * s, 0.22 * s], [0.13 * s, 0.33 * s], [0.07 * s, 0.38 * s], [0.08 * s, 0.42 * s], [0.06 * s, 0.42 * s]], 12);
const basketGeo = (B, r = 0.25, h = 0.2) => lathe(B, [[0.001, 0.0], [r * 0.78, 0.0], [r, h * 0.8], [r * 1.04, h], [r * 0.92, h], [r * 0.74, 0.04], [0.001, 0.035]], 12);
const heapGeo = (r, h) => new THREE.SphereGeometry(r, 9, 4, 0, PI * 2, 0, PI / 2).scale(1, h / r, 1);
const padGeo = () => new THREE.TorusGeometry(0.07, 0.024, 5, 10).rotateX(PI / 2);
const pailGeo = (B, r = 0.12, h = 0.24) => lathe(B, [[0.001, -h - 0.1], [r * 0.82, -h - 0.1], [r, -0.1], [r * 0.93, -0.1], [r * 0.78, -h - 0.08], [0.001, -h - 0.08]], 10);
const bailGeo = (r = 0.11) => new THREE.TorusGeometry(r, 0.006, 4, 10, PI).translate(0, -0.1, 0);
const jugGeo = (B, s = 1) => lathe(B, [[0.001, -0.3 * s], [0.07 * s, -0.3 * s], [0.1 * s, -0.2 * s], [0.07 * s, -0.09 * s], [0.05 * s, -0.05 * s], [0.06 * s, -0.03 * s], [0.001, -0.03 * s]], 9);
const sackGeo = (r = 0.2) => new THREE.SphereGeometry(r, 9, 7);
/** A sheaf lying on the right shoulder: its butt forward and low (in the hand), its ears up behind. */
function sheafOnShoulder(B) {
  const { S, k } = B, tilt = PI / 2 - 0.42, dir = [0, Math.cos(tilt), Math.sin(tilt)], at = [S.shoulder * 0.84, S.shoulderY + 0.105 * k, 0.0];
  const place = (g) => g.rotateX(tilt).translate(at[0], at[1] - 0.34 * dir[1], at[2] - 0.34 * dir[2]);
  return [[place(B.lathe([[0.001, 0], [0.045, 0.0], [0.04, 0.3], [0.037, 0.48], [0.06, 0.66], [0.088, 0.84], [0.07, 0.93], [0.03, 0.99], [0.001, 1.0]], 9)), 0xd0b46c], [place(new THREE.TorusGeometry(0.04, 0.008, 4, 8).rotateX(PI / 2).translate(0, 0.46, 0)), 0xa08858]];
}

/** Finish a costume: remember how often each look is seen (weights by group: a number, or [young, adult, old]). */
function done(B, weights = {}) { const g = B.finish(); g.userData.figure.weights = weights; return g; }

// ── The Nile, about 1300 BC ─────────────────────────────────────────────────────────────────────
// Men: a short kilt of linen wrapped round the hips, its end falling in front; bare chest and feet; the
// head shaved or the hair cropped, some with a short wig or a cloth bound over the hair. Women: a long
// close dress of linen held by two straps, the hair long to the shoulders with a fringe. Eyes rimmed
// with kohl; no beards.
function egyptMan(lod) {
  const B = createBody({ sex: 'man', lod }), { S, k } = B;
  B.skinHead(false).skinTorso(0.86).skinArms().hands().skinLegs(0.3).skinFeet();
  B.robe({ top: 1.05, hem: 0.57, off: 0.008, flare: 0.03, pleats: 18, fold: 0.005 });
  B.panel({ y1: 1.035, y0: 0.6, half: 0.4, off: 0.02, flare: 0.05, tone: TONE.cloth, pleats: 16, fold: 0.007 });
  B.band({ y: 1.035, h: 0.045, off: 0.015, tone: TONE.cloth });
  // heads: shaved; cropped hair; a short round wig; a linen cloth bound over the hair
  B.option('hair', 'shaved');
  B.hair({ opt: B.option('hair', 'crop'), line: 'full', top: 0.005, side: 0.0035, back: 0.004, rough: 0.002 });
  B.hair({ opt: B.option('hair', 'wig'), line: 'low', top: 0.016, side: 0.014, back: 0.016, rough: 0.003, fall: { to: 0.045, from: 1.0, thick: 0.02, y1: 0.19, strands: 40 } });
  { const o = B.option('hair', 'cloth'); B.cap({ opt: o, line: 'hood', thick: 0.006, color: 0xc9b996 }); B.hairFall({ opt: o, tone: TONE.own, color: 0xc9b996, to: 0.045, from: 1.3, thick: 0.008, y1: 0.16, strands: 9 }); }
  // what they carry
  tool(B, 'hoe', { len: 0.95, head: (L) => [[new THREE.BoxGeometry(0.11, 0.03, 0.34).rotateX(1.05).translate(0, -0.13, -L + 0.14), 0x7a5a3a], [cyl(0.006, 0.006, 0.4, 4).rotateX(PI / 2 + 0.5).translate(0, -0.08, -L + 0.34), 0xb09460]] });
  inHand(B, 'sickle', 'inhand', [[cyl(0.015, 0.015, 0.14, 6).rotateX(PI / 2).translate(0, 0, -0.02), WOOD], [new THREE.TorusGeometry(0.13, 0.011, 4, 10, PI * 1.05).rotateX(PI / 2).rotateY(0.3).translate(0.12, 0, -0.1), 0xc8bca0]]);
  staff(B, 'staff', { len: 1.65, grip: 1.2 });
  onChest(B, 'sheaf', 'shoulder', sheafOnShoulder(B));
  inHand(B, 'palette', 'inhand', [[new THREE.BoxGeometry(0.012, 0.055, 0.3).translate(-0.01, -0.01, -0.06), 0xc8b088, true], [cyl(0.003, 0.002, 0.2, 4).rotateX(PI / 2 - 0.5).translate(0, 0.0, -0.1), 0x8a7a50]]);
  inHand(B, 'pot', 'both', [[jarGeo(B, 0.8).translate(0, -0.15, 0), 0xa8643e]], { tool: { half: 0.15 } });
  // a winnowing tray of basketwork, the grain in it
  inHand(B, 'fan', 'both', [[basketGeo(B, 0.24, 0.07), 0xb89a62], [heapGeo(0.17, 0.035).translate(0, 0.04, 0), 0xd8c07a]], { tool: { half: 0.23 } });
  onHead(B, 'jar', [[jarGeo(B), 0xa8643e], [padGeo(), 0xc8b080]]);
  onHead(B, 'basket', [[basketGeo(B), 0xb89a62], [heapGeo(0.2, 0.1).translate(0, 0.15, 0), 0x6a7a3a]], { half: 0.24, up: 0.1 });
  return done(B, { hair: { shaved: [1, 2, 3], crop: 4, wig: [0.3, 1.2, 1.5], cloth: 0.6 } });
}
function egyptWoman(lod) {
  const B = createBody({ sex: 'woman', lod }), { S, k } = B;
  B.skinHead(false).skinTorso(1.2).skinArms().hands().skinLegs(0.62).skinFeet();
  B.robe({ top: 1.315, hem: 0.24, off: 0.006, flare: 0.0, pleats: 7, fold: 0.002, hang: 0.9 });
  // the two straps over the shoulders: bands of the same linen lying on the breast and the back
  for (const a of [0.52, -0.52, PI - 0.5, PI + 0.5]) B.add(B.piece(B.tube(B.sec.torso, 1.25 * k, 1.456 * k, 2, B.seg(8, 3), { u0: a - 0.1, u1: a + 0.1, off: () => 0.0068 * k }), { bone: B.bind.trunk, tone: TONE.cloth, out: [0, 0] }));
  B.hair({ opt: B.option('hair', 'long'), line: 'low', top: 0.013, side: 0.012, back: 0.014, rough: 0.002, fall: { to: -0.045, from: 0.92, thick: 0.022, y1: 0.2, strands: 46, flare: 0.012 } });
  { const o = B.option('hair', 'band'); B.hair({ opt: o, line: 'low', top: 0.014, side: 0.013, back: 0.015, rough: 0.002, fall: { to: -0.06, from: 0.9, thick: 0.024, y1: 0.2, strands: 46, flare: 0.014 } }); B.hatLathe([[0.082, -0.011], [0.0865, -0.006], [0.0865, 0.006], [0.082, 0.011]], { opt: o, y: 0.243, tilt: 0.16, oval: 1.3, z: 0.01, tone: TONE.own, color: 0xd8c9a0 }); }
  { const o = B.option('hair', 'bound'); B.hair({ opt: o, line: 'low', top: 0.008, side: 0.007, back: 0.01, rough: 0.002, bun: { r: 0.04, y: 0.13, z: 0.118 } }); }
  onHead(B, 'jar', [[jarGeo(B), 0xa8643e], [padGeo(), 0xc8b080]]);
  onHead(B, 'basket', [[basketGeo(B), 0xb89a62], [heapGeo(0.2, 0.1).translate(0, 0.15, 0), 0x6a7a3a]], { half: 0.24, up: 0.1 });
  return done(B, { hair: { long: 3, band: 2, bound: [1, 1.5, 3] } });
}

// ── A Bronze Age village in Britain, about 1500 BC ──────────────────────────────────────────────
// Wool, undyed or dull brown, after the best-kept clothes of the time (the Danish oak-coffin burials):
// men in a belted tunic wrapped to the knee, some with a cloak pinned at the shoulder, hair to the neck
// or tied back, many bearded; women in a short-sleeved blouse and a long skirt belted with a cord, the
// hair in a plait or bound up; soft hide shoes drawn in round the ankle.
function bronze(woman) {
  return (lod) => {
    const B = createBody({ sex: woman ? 'woman' : 'man', lod }), { S, k } = B;
    B.skinHead().skinArms(0.2).hands();
    if (woman) {
      B.robe({ top: 1.455, hem: 1.0, off: 0.014, flare: 0, pleats: 7, fold: 0.004, neck: 0.3 });   // the blouse
      B.sleeves({ to: 0.42, off: 0.013, wide: 0.012, fold: 0.004 });
      B.skirt({ top: 1.07, hem: 0.1, off: 0.02, flare: 0.1, back: 0.02, pleats: 11, fold: 0.012, tone: TONE.cloth2 });
      B.band({ y: 1.05, h: 0.03, off: 0.026, color: 0x8a6a3a });
      B.shoes('hide', { color: 0x6a4e34 });
      B.hair({ opt: B.option('hair', 'plait'), line: 'full', top: 0.01, side: 0.008, back: 0.012, plait: { len: 0.46 } });
      B.hair({ opt: B.option('hair', 'bun'), line: 'full', top: 0.01, side: 0.009, back: 0.012, bun: { r: 0.046, y: 0.2, z: 0.108 } });
      B.hair({ opt: B.option('hair', 'loose'), line: 'full', top: 0.011, side: 0.01, back: 0.012, fall: { to: -0.1, from: 1.0, thick: 0.016, wave: 0.006, strands: 30, flare: 0.012 } });
    } else {
      B.skinLegs(0.34);
      B.robe({ top: 1.455, hem: 0.52, off: 0.016, flare: 0.045, pleats: 9, fold: 0.008, neck: 0.3 });   // the tunic
      B.sleeves({ to: 0.36, off: 0.014, wide: 0.012, fold: 0.004 });
      B.band({ y: 1.03, h: 0.045, off: 0.03, color: LEATHER });
      B.shoes('hide', { color: 0x5e442e });
      // a cloak over the shoulders, pinned at the breast, for some
      B.option('cloak', 'none');
      { const o = B.option('cloak', 'on'); B.cape({ opt: o, top: 1.475, hem: 0.72, off: 0.036, a0: 0.42, a1: PI * 2 - 0.42, flare: 0.05, fold: 0.011, pleats: 6, reach: 0.062, tone: TONE.cloth2 }); B.add(B.piece(new THREE.SphereGeometry(0.014 * k, 6, 5).translate(0.045 * k, 1.42 * k, -0.118 * k), { bone: BONE.chest, tone: TONE.own, color: 0xb8864a, opt: o })); }
      B.hair({ opt: B.option('hair', 'neck'), line: 'full', top: 0.012, side: 0.011, back: 0.012, rough: 0.006, fall: { to: 0.03, from: 1.12, thick: 0.014, wave: 0.006, strands: 22 } });
      B.hair({ opt: B.option('hair', 'tied'), line: 'full', top: 0.01, side: 0.008, back: 0.01, rough: 0.005, tail: { len: 0.14 } });
      B.hair({ opt: B.option('hair', 'thin'), line: 'high', top: 0.006, side: 0.008, back: 0.01, bald: 0.9, rough: 0.004 });
      B.option('beard', 'none'); B.beard('full', { opt: B.option('beard', 'full') }); B.beard('short', { opt: B.option('beard', 'short') });
    }
    // what they carry: a wooden bucket in the hand; a back-basket of charcoal; a wooden hoe; a bronze
    // sickle; a staff; a sheaf; a stone maul on a withy handle; a pot
    inHand(B, 'jar', 'hand', [[pailGeo(B, 0.12, 0.24), 0x7a5a3a], [bailGeo(0.11), 0x4a3a2a]]);
    { const t = B.sec.torso(1.2 * k), z = t.z + t.b + 0.15 * k;
      onChest(B, 'basket', 'back', [[B.lathe([[0.001, 0], [0.13, 0], [0.17, 0.1], [0.21, 0.5], [0.22, 0.52], [0.2, 0.52], [0.17, 0.12], [0.001, 0.04]], 10, { z: 0.72 }).scale(k, k, k).translate(0, 0.9 * k, z), 0x9a7e52], [heapGeo(0.19, 0.08).scale(k, k, 0.72 * k).translate(0, 1.415 * k, z), 0x1a1714],
        ...[-1, 1].map((s) => [B.sweep([[s * 0.1 * k, 1.36 * k, z - 0.1 * k], [s * 0.12 * k, 1.455 * k, 0.02], [s * 0.115 * k, 1.36 * k, t.z - t.f - 0.012 * k], [s * 0.125 * k, 1.2 * k, t.z - t.f - 0.008 * k], [s * 0.15 * k, 1.1 * k, 0.02]], 0.012 * k, 4, { flat: 0.4, cap: false }), 0x5a4028])]); }
    tool(B, 'hoe', { len: 1.2, head: (L) => [[new THREE.BoxGeometry(0.06, 0.24, 0.035).rotateX(-0.35).translate(0, -0.1, -L + 0.08), 0x6a5038]] });
    inHand(B, 'sickle', 'inhand', [[cyl(0.016, 0.016, 0.14, 6).rotateX(PI / 2).translate(0, 0, -0.02), 0x6a4a2e], [new THREE.TorusGeometry(0.12, 0.011, 4, 10, PI * 0.95).rotateX(PI / 2).rotateY(0.3).translate(0.11, 0, -0.1), 0xb8864a]]);
    staff(B, 'staff', { len: 1.7, grip: 1.2 });
    onChest(B, 'sheaf', 'shoulder', sheafOnShoulder(B));
    tool(B, 'palette', { len: 0.72, r: 0.014, wood: 0x7a6040, swing: 'maul', head: (L) => [[new THREE.IcosahedronGeometry(0.075, 1).scale(1.1, 0.9, 1.5).translate(0, 0, -L + 0.06), 0x8a8478]] });
    inHand(B, 'pot', 'both', [[B.lathe([[0.001, 0], [0.09, 0], [0.13, 0.1], [0.12, 0.2], [0.11, 0.24], [0.115, 0.27]], 9).translate(0, -0.12, 0), 0x7a5a3e]], { tool: { half: 0.14 } });
    // a hammerstone: a cobble held in the fist
    inHand(B, 'stone', 'inhand', [[new THREE.IcosahedronGeometry(0.05, 1).scale(1, 0.8, 1.25).translate(0, -0.02, -0.01), 0x8a8478]]);
    return done(B, woman ? { hair: { plait: 3, bun: 2, loose: [2, 1, 0.5] } } : { hair: { neck: 3, tied: 2, thin: [0, 0.6, 3] }, beard: { none: [3, 1, 0.5], full: [0.3, 2, 3], short: [1, 2, 1] }, cloak: { none: 2, on: 1 } });
  };
}

// ── A Greek harbour town under Rome, first century AD ───────────────────────────────────────────
// Working men: a short belted tunic of wool or linen, sandals or bare feet; some with one shoulder bare
// at their work (treaders), sailors in a felt cap; a mantle wrapped over the tunic for those who do not
// labour (the merchant, the priest). Hair short; most men shaven, a few bearded. Women: a long tunic
// to the feet, girdled, a mantle over the shoulders, the hair parted and gathered at the nape.
function roman(kind) {
  return (lod) => {
    const B = createBody({ sex: 'man', lod }), { S, k } = B, treader = kind === 'treader', sailor = kind === 'sailor';
    B.skinHead(!treader).skinArms(treader ? undefined : 0.16).hands().skinLegs(0.36);
    if (treader) { B.skinTorso(0.95); B.robe({ top: 1.06, hem: 0.52, off: 0.014, flare: 0.04, pleats: 10, fold: 0.008 }); B.band({ y: 1.05, h: 0.07, off: 0.03, tone: TONE.cloth }); }
    else { B.robe({ top: 1.45, hem: 0.5, off: 0.014, flare: 0.04, pleats: 10, fold: 0.007, neck: 0.25 }); B.sleeves({ to: 0.3, off: 0.014, wide: 0.008, fold: 0.004 }); }
    B.band({ y: 1.03, h: 0.03, off: treader ? 0.036 : 0.027, color: 0x5a4028 });
    // feet: sandals for most, bare for some at their work
    if (sailor || treader) B.skinFeet(); else B.shoes('sandal', { color: 0x6a4a30 });
    B.hair({ opt: B.option('hair', 'crop'), line: 'full', top: 0.008, side: 0.006, back: 0.007, rough: 0.004 });
    B.hair({ opt: B.option('hair', 'curls'), line: 'low', top: 0.013, side: 0.01, back: 0.011, rough: 0.009 });
    B.hair({ opt: B.option('hair', 'thin'), line: 'high', top: 0.005, side: 0.007, back: 0.008, bald: 0.95, rough: 0.003 });
    B.option('beard', 'none'); B.beard('short', { opt: B.option('beard', 'short') });
    B.option('hat', 'none');
    if (sailor) B.hatLathe([[0.085, -0.035], [0.088, 0.0], [0.08, 0.045], [0.055, 0.085], [0.02, 0.105], [0.001, 0.108]], { opt: B.option('hat', 'pilos'), y: 0.236, tilt: 0.1, oval: 1.18, tone: TONE.cloth3 });
    else if (!treader) B.hatLathe([[0.2, -0.012], [0.12, 0.0], [0.085, 0.01], [0.08, 0.045], [0.05, 0.075], [0.001, 0.082]], { opt: B.option('hat', 'petasos'), y: 0.245, tilt: 0.08, oval: 1.12, tone: TONE.own, color: STRAW });
    // the mantle: wrapped round the body and over the left shoulder
    B.option('mantle', 'none');
    if (!treader && !sailor) {
      const o = B.option('mantle', 'on');
      B.robe({ opt: o, top: 1.2, hem: 0.4, off: 0.032, flare: 0.05, pleats: 7, fold: 0.012, tone: TONE.cloth2, ph: 2.2 });
      B.cape({ opt: o, top: 1.475, hem: 1.12, off: 0.034, a0: -PI + 0.5, a1: 0.35, flare: 0.02, fold: 0.01, reach: 0.05, pleats: 5, tone: TONE.cloth2 });
    }
    // an amphora on the right shoulder; a mallet and a chisel; a sack on the shoulder; wax tablets; a
    // staff; a hoe (a mattock); a basket on the head
    onChest(B, 'jar', 'shoulder', [[B.lathe([[0.001, 0], [0.03, 0.03], [0.1, 0.22], [0.13, 0.42], [0.11, 0.56], [0.045, 0.64], [0.04, 0.76], [0.055, 0.8], [0.001, 0.8]], 10).rotateX(-PI / 2 + 0.2).translate(S.shoulder * 0.86, S.shoulderY + 0.125 * k, 0.34), 0xc0784e]]);
    inHand(B, 'sickle', 'inhand', [[cyl(0.014, 0.014, 0.26, 6).rotateX(PI / 2).translate(0, 0, -0.08), 0x7a5a3a], [cyl(0.05, 0.05, 0.13, 8).rotateZ(PI / 2).translate(0, 0, -0.22), 0x8a6a44], [cyl(0.011, 0.007, 0.2, 5).rotateX(PI / 2).translate(0, 0, -0.07), 0x5a5a5a, true]], { tool: { swing: 'chisel' } });
    onChest(B, 'sheaf', 'shoulder', [[sackGeo(0.2).scale(1.0, 0.72, 1.5).translate(S.shoulder * 0.8, S.shoulderY + 0.17 * k, 0.03), 0xd8ccb0]]);
    inHand(B, 'palette', 'inhand', [[new THREE.BoxGeometry(0.02, 0.2, 0.15).translate(-0.02, 0.03, -0.05), 0x6a4a2a, true], [cyl(0.003, 0.002, 0.12, 4).rotateX(PI / 2 - 0.5).translate(0, 0.0, -0.05), 0x9a9080]], { tool: { swing: 'write' } });
    staff(B, 'staff', { len: 1.6, grip: 1.15 });
    tool(B, 'hoe', { len: 1.15, head: (L) => [[new THREE.BoxGeometry(0.09, 0.26, 0.03).rotateX(-0.3).translate(0, -0.11, -L + 0.07), IRON]] });
    onHead(B, 'basket', [[basketGeo(B), 0xb89a62], [heapGeo(0.2, 0.1).translate(0, 0.15, 0), 0x8a6a3a]], { half: 0.24, up: 0.1 });
    return done(B, { hair: { crop: 4, curls: [3, 2, 1], thin: [0, 0.7, 3] }, beard: { none: 4, short: [0.4, 1.3, 1.6] }, hat: sailor ? { none: 1, pilos: 3 } : { none: 5, petasos: 1 }, mantle: { none: 1, on: 0 } });
  };
}
function stola(lod) {
  const B = createBody({ sex: 'woman', lod }), { k } = B;
  B.skinHead().skinArms(0.3).hands();
  B.robe({ top: 1.452, hem: 0.07, off: 0.014, flare: 0.085, back: 0.02, pleats: 13, fold: 0.01, neck: 0.3, waist: 0.004 });
  B.sleeves({ to: 0.44, off: 0.014, wide: 0.02, fold: 0.005 });
  B.band({ y: 1.12, h: 0.022, off: 0.022, tone: TONE.cloth3 });
  B.shoes('sandal', { color: 0x6a4a30 });
  // the mantle over the shoulders and round the back, one end across the front
  B.cape({ top: 1.47, hem: 1.02, off: 0.03, a0: 0.38, a1: PI * 2 - 0.38, flare: 0.045, fold: 0.009, reach: 0.068, pleats: 11, tone: TONE.cloth2, dip: 0.42, edge: 0.06 });
  B.hair({ opt: B.option('hair', 'knot'), line: 'full', top: 0.01, side: 0.01, back: 0.012, rough: 0.004, bun: { r: 0.044, y: 0.135, z: 0.118 } });
  B.hair({ opt: B.option('hair', 'bun'), line: 'low', top: 0.012, side: 0.011, back: 0.012, rough: 0.005, bun: { r: 0.05, y: 0.215, z: 0.1 } });
  { const o = B.option('hair', 'veil'); B.hair({ opt: o, line: 'full', top: 0.008, side: 0.008, back: 0.008 }); B.cap({ opt: o, line: 'hood', thick: 0.014, tone: TONE.cloth2, color: null, drop: 0.012 }); B.hairFall({ opt: o, tone: TONE.cloth2, to: -0.1, from: 1.05, thick: 0.02, y1: 0.18, strands: 7, flare: 0.02 }); }
  onHead(B, 'jar', [[jarGeo(B, 0.92), 0xb06a44], [padGeo(), 0xc8b080]]);
  onHead(B, 'basket', [[basketGeo(B), 0xb89a62], [heapGeo(0.19, 0.1).translate(0, 0.15, 0), 0x8a6a3a]], { half: 0.24, up: 0.1 });
  return done(B, { hair: { knot: 3, bun: 2, veil: [0.5, 1.5, 3] } });
}

// ── Europe, 1660 to 1830 ────────────────────────────────────────────────────────────────────────
const stockings = (B, color = 0xd8d2c4) => B.legs({ from: 0.46, to: 1.0, off: 0.004, fold: 0.001, tone: TONE.own, color, noSeat: true });
const breeches = (B, o = {}) => B.legs({ from: -0.1, to: 0.56, off: 0.016, wide: 0.004, fold: 0.006, band: 0.03, tone: TONE.cloth2, ...o });
const trousers = (B, o = {}) => B.legs({ from: -0.1, to: 0.97, off: 0.016, wide: 0.012, fold: 0.006, tone: TONE.cloth2, ...o });
/** A man's shirt showing at the neck and the wrists. */
const linenAt = (B, o = {}) => { B.neckcloth({ y: 1.458, h: 0.05, off: 0.014, color: WHITE, ...o }); return B; };

// Oxford about 1665. Men: a knee-length coat (or a jerkin for working men) over breeches gathered at the
// knee, stockings, latchet shoes, a broad-brimmed felt hat, the hair worn long to the shoulders, a plain
// falling band of white linen at the neck. Women: a boned bodice and full skirt, a white apron, a broad
// linen kerchief over the shoulders, a close linen coif (a tall hat over it for some).
function coat1660(lod) {
  const B = createBody({ sex: 'man', lod }), { k } = B;
  B.skinHead().hands();
  B.robe({ top: 1.455, hem: 0.56, off: 0.02, flare: 0.07, back: 0.01, pleats: 8, fold: 0.008, neck: 0.3 });
  B.sleeves({ to: 0.98, off: 0.016, wide: 0.012, cuff: 0.07, fold: 0.005 });
  // its buttons, close set from the throat to the hem
  if (B.near) for (let i = 0; i < 14; i++) { const y = (1.4 - i * 0.058) * k, t = B.sec.torso(Math.max(y, 0.92 * k)); B.add(B.piece(new THREE.SphereGeometry(0.008 * k, 5, 4).translate(0, y, t.z - t.f - (0.021 + 0.06 * Math.max(0, 0.92 - y / k) ** 0.8) * k), { bone: y > 1.08 * k ? BONE.chest : BONE.hips, tone: TONE.cloth3 })); }
  breeches(B); stockings(B, 0x8a8478); B.shoes('shoe', { color: 0x241a14 });
  // the falling band: a broad flat collar of white linen
  B.cape({ top: 1.482, hem: 1.425, off: 0.023, a0: -PI, a1: PI, flare: 0.012, fold: 0.001, reach: 0.0, tone: TONE.own, color: WHITE, dip: -0.03 });
  B.hair({ opt: B.option('hair', 'long'), line: 'full', top: 0.012, side: 0.012, back: 0.014, rough: 0.006, fall: { to: -0.07, from: 1.02, thick: 0.02, wave: 0.008, curl: 1, strands: 20, flare: 0.012 } });
  B.hair({ opt: B.option('hair', 'neck'), line: 'high', top: 0.009, side: 0.01, back: 0.012, rough: 0.005, fall: { to: 0.0, from: 1.1, thick: 0.014, wave: 0.006, strands: 18 } });
  B.hair({ opt: B.option('hair', 'periwig'), line: 'low', top: 0.022, side: 0.022, back: 0.022, rough: 0.012, fall: { to: -0.13, from: 0.85, thick: 0.034, wave: 0.012, curl: 1.6, strands: 14, flare: 0.02 } });
  B.option('beard', 'none'); B.beard('moustache', { opt: B.option('beard', 'moustache') }); B.beard('chin', { opt: B.option('beard', 'chin') });
  // hats: the broad-brimmed felt; a knitted cap for working men; or bare-headed
  B.option('hat', 'none');
  B.hatLathe([[0.21, 0.004], [0.2, 0.0], [0.105, 0.004], [0.094, 0.012], [0.086, 0.09], [0.076, 0.132], [0.001, 0.136]], { opt: B.option('hat', 'felt'), y: 0.238, tilt: 0.07, wave: (a, r) => [0, r > 0.12 ? 0.02 * Math.cos(a * 2 + 0.4) * (r - 0.12) / 0.09 : 0, 0] });
  B.hatLathe([[0.094, -0.03], [0.097, 0.0], [0.09, 0.05], [0.06, 0.09], [0.001, 0.1]], { opt: B.option('hat', 'cap'), y: 0.232, tilt: 0.1, oval: 1.16 });
  // a walking stick; a basket carried on the head; a rake, a rammer or a hoe by turns (the long tool)
  staff(B, 'staff', { len: 0.95, grip: 0.9, r: 0.012, wood: 0x3a2a1c });
  onHead(B, 'basket', [[basketGeo(B, 0.24, 0.2), 0xb89a62], [heapGeo(0.19, 0.08).translate(0, 0.15, 0), 0x7a6a4a]], { half: 0.24, up: 0.1 });
  tool(B, 'hoe', { len: 1.35, head: (L) => [[new THREE.BoxGeometry(0.16, 0.14, 0.025).rotateX(-0.25).translate(0, -0.06, -L + 0.07), IRON]] });
  tool(B, 'sickle', { len: 1.4, swing: 'sweep', head: (L) => [[B.lathe([[0.02, 0], [0.09, 0.12], [0.11, 0.4], [0.001, 0.42]], 7).rotateX(-PI / 2).translate(0, 0, -L + 0.12), 0x8a7448]] });
  tool(B, 'palette', { len: 1.25, r: 0.02, swing: 'tamp', head: (L) => [[cyl(0.085, 0.06, 0.34, 8).rotateX(PI / 2).translate(0, 0, -L + 0.1), 0x6a5038], [new THREE.BoxGeometry(0.34, 0.03, 0.03).translate(0, 0, -0.32), WOOD]] });
  return done(B, { hair: { long: 4, neck: [1, 2, 3], periwig: 0 }, beard: { none: 4, moustache: [0.3, 1.2, 1], chin: [0, 0.5, 1] }, hat: { none: 1.2, felt: 3, cap: 1.5 } });
}
function gown1660(lod) {
  const B = createBody({ sex: 'woman', lod });
  B.skinHead().hands().skinArms(0.62);
  B.robe({ top: 1.43, hem: 1.02, off: 0.012, flare: 0, pleats: 6, fold: 0.002, waist: 0.006, neck: 0.25 });   // the bodice
  B.sleeves({ to: 0.74, off: 0.016, wide: 0.014, puff: 0.012, cuff: 0.035, cuffTone: TONE.own, cuffColor: WHITE, fold: 0.006 });
  B.skirt({ top: 1.06, hem: 0.06, flare: 0.14, back: 0.03, pleats: 13, fold: 0.013 });
  B.panel({ y1: 1.05, y0: 0.2, half: 0.6, off: 0.032, flare: 0.145, color: WHITE, fold: 0.006 });   // the apron
  B.cape({ top: 1.475, hem: 1.25, off: 0.022, a0: -PI, a1: PI, flare: 0.016, fold: 0.003, reach: 0.045, tone: TONE.own, color: WHITE, dip: -0.1 });   // the kerchief over the shoulders
  B.shoes('shoe', { color: 0x2a1e16 });
  B.hair({ line: 'full', top: 0.006, side: 0.006, back: 0.006 });
  // the coif close over the hair; a tall felt hat over it for some
  B.cap({ line: 'hood', thick: 0.008, backPuff: 0.012, color: WHITE, drop: 0.016 });
  B.option('hat', 'coif');
  B.hatLathe([[0.2, 0.002], [0.19, 0.0], [0.108, 0.004], [0.098, 0.012], [0.082, 0.11], [0.074, 0.15], [0.001, 0.154]], { opt: B.option('hat', 'felt'), y: 0.24, tilt: 0.05 });
  onHead(B, 'basket', [[basketGeo(B, 0.24, 0.2), 0xb89a62], [heapGeo(0.19, 0.09).translate(0, 0.15, 0), 0x8a9a5a]], { half: 0.24, up: 0.1 });
  // a watering pot held in both hands
  inHand(B, 'pot', 'both', [[B.lathe([[0.001, -0.12], [0.09, -0.12], [0.11, 0.0], [0.08, 0.1], [0.05, 0.13], [0.001, 0.13]], 10), 0xa8704a], [cyl(0.012, 0.008, 0.2, 5).rotateX(PI / 2 - 0.5).translate(0, 0.0, -0.17), 0xa8704a]], { tool: { half: 0.13 } });
  return done(B, { hat: { coif: 3, felt: 1 } });
}
/** An Oxford scholar: a long black gown open over his clothes, its sleeves hanging, white bands, a square cap. */
function scholar(lod) {
  const B = createBody({ sex: 'man', lod });
  B.skinHead().hands();
  B.robe({ top: 1.46, hem: 0.12, off: 0.03, flare: 0.1, back: 0.03, pleats: 9, fold: 0.014, neck: 0.3 });
  B.sleeves({ to: 0.9, off: 0.022, wide: 0.05, fold: 0.008 });
  B.legs({ from: 0.7, to: 1.0, off: 0.004, tone: TONE.own, color: 0x2a2622, noSeat: true }); B.shoes('shoe', { color: 0x1a1612 });
  B.neckcloth({ y: 1.462, h: 0.045, off: 0.014, color: WHITE, fall: 0.085 });
  B.hair({ opt: B.option('hair', 'long'), line: 'full', top: 0.011, side: 0.011, back: 0.013, rough: 0.005, fall: { to: -0.04, from: 1.05, thick: 0.018, wave: 0.007, strands: 20, flare: 0.008 } });
  B.hair({ opt: B.option('hair', 'neck'), line: 'high', top: 0.009, side: 0.01, back: 0.011, rough: 0.005, fall: { to: 0.01, from: 1.1, thick: 0.013, strands: 18 } });
  // the square cap: a close skull and a stiff square board
  B.hatLathe([[0.092, -0.028], [0.094, 0.0], [0.09, 0.04], [0.07, 0.055], [0.001, 0.058]], { y: 0.236, tilt: 0.06, oval: 1.16 });
  B.add(B.piece(new THREE.BoxGeometry(0.2 * B.k, 0.012 * B.k, 0.2 * B.k).rotateY(PI / 4).rotateX(0.06).translate(...B.headPoint(0, 0.3, 0.008)), { bone: BONE.head, tone: TONE.cloth3, out: false }));
  return done(B, { hair: { long: 3, neck: [1, 2, 3] } });
}

// An English market town about 1775. A gentleman: a frock coat with deep cuffs, a waistcoat, breeches,
// white stockings, buckled shoes, a white stock, the hair (or a wig) powdered and tied in a queue with
// a black ribbon, a three-cornered hat. A working man: shirt-sleeves, a waistcoat, breeches, grey
// stockings, a leather apron, a neckerchief, a round felt hat. A maid: gown and petticoat, a white
// apron and kerchief, a mob cap. A market woman: the same with a short cloak and a flat straw hat.
function tricorn(B, opt) {
  B.hatLathe([[0.185, 0.0], [0.11, 0.0], [0.096, 0.01], [0.09, 0.07], [0.07, 0.092], [0.001, 0.095]], { opt, y: 0.24, tilt: 0.06, segs: 24, tone: TONE.own, color: 0x1c1814, wave: (a, r) => {
    if (r < 0.115) return [0, 0, 0];
    // the brim cocked up on three sides, its point in front
    const up = 0.5 + 0.5 * Math.cos(3 * (a - PI / 3)), t = (r - 0.115) / 0.07;
    return [-Math.sin(a) * 0.05 * up * t, 0.085 * up * t, Math.cos(a) * 0.05 * up * t];
  } });
}
function town1775(kind) {
  const woman = kind === 'maid' || kind === 'market', gent = kind === 'gent';
  return (lod) => {
    const B = createBody({ sex: woman ? 'woman' : 'man', lod }), { S, k } = B;
    B.skinHead().hands();
    if (woman) {
      B.skinArms(0.6);
      B.robe({ top: 1.42, hem: 1.02, off: 0.012, flare: 0, pleats: 6, fold: 0.002, waist: 0.008, neck: 0.25 });
      B.sleeves({ to: 0.62, off: 0.014, wide: 0.012, cuff: 0.04, cuffTone: TONE.own, cuffColor: WHITE, fold: 0.005 });
      B.skirt({ top: 1.06, hem: 0.1, flare: 0.15, back: 0.035, pleats: 14, fold: 0.013 });
      B.panel({ y1: 1.05, y0: 0.24, half: 0.62, off: 0.034, flare: 0.155, color: kind === 'maid' ? WHITE : 0xc8bca0, fold: 0.006 });
      B.cape({ top: 1.47, hem: 1.26, off: 0.02, a0: -PI, a1: PI, flare: 0.012, fold: 0.003, reach: 0.04, tone: TONE.own, color: WHITE });
      B.legs({ from: 0.75, to: 1.0, off: 0.004, tone: TONE.own, color: 0x5a5048, noSeat: true }); B.shoes('shoe', { color: 0x1e1a16, buckle: 0x9a9488 });
      B.hair({ line: 'full', top: 0.008, side: 0.008, back: 0.01 });
      // the mob cap: a puffed crown gathered into a frilled band
      B.cap({ line: 'hood', thick: 0.012, puff: kind === 'market' ? 0.004 : 0.02, backPuff: 0.02, color: WHITE, drop: 0.02 });   // (flatter under the market woman's hat)
      B.hatLathe([[0.112, -0.004], [0.106, 0.002], [0.1, 0.0], [0.106, -0.006]], { y: 0.222, tilt: 0.32, tone: TONE.own, color: WHITE, oval: 1.12, segs: 20, wave: (a) => [0, 0.004 * Math.sin(a * 16), 0] });
      if (kind === 'market') {
        B.cape({ top: 1.475, hem: 0.98, off: 0.04, a0: 0.3, a1: PI * 2 - 0.3, flare: 0.05, fold: 0.012, reach: 0.062, pleats: 7, tone: TONE.cloth3 });   // the short cloak
        B.option('hat', 'cap');   // (bare of the hat with a basket on her head)
        B.hatLathe([[0.25, 0.0], [0.11, 0.006], [0.1, 0.014], [0.096, 0.05], [0.07, 0.058], [0.001, 0.06]], { opt: B.option('hat', 'straw'), y: 0.27, tilt: 0.05, tone: TONE.own, color: STRAW, segs: 20 });
      }
    } else {
      if (gent) {
        B.robe({ top: 1.455, hem: 0.52, off: 0.024, flare: 0.085, back: 0.02, pleats: 8, fold: 0.009, neck: 0.3, openAt: (h) => 0.16 + 0.5 * Math.max(0, (1.12 - h) / 0.6) ** 1.2 + 0.1 * Math.max(0, h - 1.3) / 0.15 });   // the coat, its fronts falling away below the waist
        B.sleeves({ to: 0.95, off: 0.016, wide: 0.01, cuff: 0.11, fold: 0.005 });
        B.robe({ top: 1.44, hem: 0.8, off: 0.012, flare: 0.016, pleats: 5, fold: 0.002, tone: TONE.cloth2, neck: 0.3, yoke: 0 });   // the waistcoat, long to the hip
        B.neckcloth({ y: 1.462, h: 0.06, off: 0.014, color: WHITE, knot: 0.006, fall: 0.07 });
        breeches(B, { tone: TONE.cloth }); stockings(B, 0xe0dcd0); B.shoes('shoe', { color: 0x1a1612, buckle: 0xb8b4a8 });
      } else {
        B.robe({ top: 1.45, hem: 0.88, off: 0.012, flare: 0.006, pleats: 6, fold: 0.002, tone: TONE.own, color: 0xddd6c6, neck: 0.3, yoke: 0.02 });   // the shirt
        B.sleeves({ to: 0.96, off: 0.02, wide: 0.012, fold: 0.008, tone: TONE.own, color: 0xddd6c6, cuff: 0.03 });
        B.robe({ top: 1.435, hem: 0.9, off: 0.028, flare: 0.004, pleats: 5, fold: 0.002, neck: 0.3, yoke: 0.012, openAt: (h) => 0.1 + 0.16 * Math.max(0, (h - 1.2) / 0.25) });   // the waistcoat, open in front
        B.panel({ y1: 1.3, y0: 0.52, half: 0.62, off: 0.042, flare: 0.04, color: 0x6a4a30, fold: 0.003 });   // the leather apron
        B.neckcloth({ y: 1.455, h: 0.05, off: 0.016, tone: TONE.cloth3, knot: 0.012 });
        breeches(B); stockings(B, 0x6a6460); B.shoes('shoe', { color: 0x1e1a16, buckle: 0x6a665e });
      }
      // hair: tied in a queue (powdered for a gentleman who chooses), or cut plain
      B.hair({ opt: B.option('hair', 'queue'), line: 'full', top: 0.01, side: 0.012, back: 0.01, rough: 0.004, tail: { len: 0.15, bow: 0x161412 } });
      if (gent) B.hair({ opt: B.option('hair', 'powdered'), line: 'full', top: 0.012, side: 0.02, back: 0.012, rough: 0.004, tone: TONE.own, color: 0xd8d4c8, tail: { len: 0.15, bow: 0x161412 } });
      else B.hair({ opt: B.option('hair', 'plain'), line: 'high', top: 0.009, side: 0.01, back: 0.011, rough: 0.006, fall: { to: 0.02, from: 1.12, thick: 0.012, strands: 18 } });
      B.option('hat', 'none');
      if (gent) tricorn(B, B.option('hat', 'tricorn'));
      else B.hatLathe([[0.165, 0.004], [0.16, 0.0], [0.1, 0.004], [0.094, 0.012], [0.09, 0.075], [0.07, 0.095], [0.001, 0.098]], { opt: B.option('hat', 'round'), y: 0.238, tilt: 0.06, tone: TONE.own, color: 0x2a221c, wave: (a, r) => [0, r > 0.11 ? 0.012 * Math.cos(a * 2) * (r - 0.11) / 0.05 : 0, 0] });
      if (kind === 'porter') B.add(B.piece(sackGeo(0.19).scale(1.5, 0.78, 0.95).rotateZ(0.12).translate(-0.02, S.shoulderY + 0.115 * k, 0.17), { bone: BONE.chest, tone: TONE.own, color: 0xb8a888, out: false }));
    }
    // a basket on the head; a cane (or a beadle's staff); a long iron rake; a besom; a jug in the hand
    onHead(B, 'basket', [[basketGeo(B, 0.25, 0.2), 0xb89a62], [heapGeo(0.2, 0.09).translate(0, 0.15, 0), 0x8a6a3a]], { half: 0.25, up: 0.1 });
    staff(B, 'staff', { len: 0.98, grip: 0.92, r: 0.011, wood: 0x3a2a1c, knob: 0xb89040 });
    tool(B, 'hoe', { len: 1.7, wood: 0x5a4a3a, swing: 'sweep', head: (L) => [[new THREE.BoxGeometry(0.3, 0.1, 0.02).translate(0, -0.04, -L + 0.07), 0x2a2826]] });
    tool(B, 'sickle', { len: 1.3, swing: 'sweep', head: (L) => [[B.lathe([[0.02, 0], [0.09, 0.12], [0.11, 0.4], [0.001, 0.42]], 7).rotateX(-PI / 2).translate(0, 0, -L + 0.12), 0x8a7448]] });
    inHand(B, 'pot', 'hand', [[jugGeo(B, 1), 0xd8d0b8], [new THREE.TorusGeometry(0.035, 0.007, 4, 8, PI).rotateZ(PI / 2).translate(0, -0.05, 0), 0xd8d0b8]]);
    return done(B, woman ? (kind === 'market' ? { hat: { cap: 1, straw: 3 } } : {}) : gent ? { hair: { queue: 2, powdered: [0.5, 2, 3] }, hat: { none: 0.6, tricorn: 3 } } : { hair: { queue: 2, plain: 2 }, hat: { none: 1, round: 3 } });
  };
}

// London's West End about 1826. A gentleman: a dark tailcoat or frock coat, a high white collar and
// cravat, a pale waistcoat, trousers, a tall hat, side whiskers on many. A lady: a gown with the waist
// still rather high, full sleeves and a widening skirt, a shawl, a deep-brimmed bonnet tied with ribbon.
// A working man: a short jacket, waistcoat, trousers or breeches, a neckerchief, a low-crowned hat, an
// apron for some trades. A maid or working woman: a plain gown, a white apron, a shawl, a cap.
function london1826(kind) {
  const woman = kind === 'gown' || kind === 'maid';
  return (lod) => {
    const B = createBody({ sex: woman ? 'woman' : 'man', lod }), { S, k } = B;
    B.skinHead().hands();
    if (kind === 'gown') {
      B.robe({ top: 1.4, hem: 1.1, off: 0.012, flare: 0, pleats: 6, fold: 0.002, neck: 0.2, waist: 0.004 });
      B.sleeves({ to: 0.98, off: 0.014, puff: 0.022, wide: 0.0, fold: 0.006, cuff: 0.03 });
      B.skirt({ top: 1.16, hem: 0.1, off: 0.014, flare: 0.13, back: 0.03, pleats: 12, fold: 0.011, hang: 1.0 });
      B.band({ y: 1.15, h: 0.03, off: 0.02, tone: TONE.cloth3 });
      B.cape({ top: 1.47, hem: 1.04, off: 0.04, a0: 0.45, a1: PI * 2 - 0.45, flare: 0.04, fold: 0.008, reach: 0.085, pleats: 7, tone: TONE.cloth2, dip: 0.14, edge: 0.05 });   // the shawl
      B.legs({ from: 0.8, to: 1.0, off: 0.004, tone: TONE.own, color: 0xe8e0d0, noSeat: true }); B.shoes('shoe', { color: 0x2a1e18 });
      B.hair({ line: 'full', top: 0.01, side: 0.014, back: 0.01, bun: { r: 0.04, y: 0.25, z: 0.07 } });
      // the bonnet: a crown behind, a deep brim round the face, ribbons under the chin
      B.cap({ line: 'hood', thick: 0.012, backPuff: 0.02, tone: TONE.cloth3, color: null, drop: 0.012 });
      B.add(B.piece(B.surface((u, v) => { const r = 0.082 + 0.085 * v, y = 0.172 + 0.086 * Math.cos(u) * (1 + 0.1 * v), z = -0.012 - 0.1 * v + 0.035 * (1 - Math.cos(u)) * v; return B.headPoint(r * Math.sin(u) * 1.02, y + 0.012 * v, z - 0.02); }, B.span(B.seg(14, 7), -2.25, 2.25), B.span(3, 0, 1)), { bone: BONE.head, tone: TONE.cloth3, out: false }));
      B.neckcloth({ y: 1.49, h: 0.02, off: 0.008, tone: TONE.own, color: 0x8a3a4a, knot: 0.008 });
      inHand(B, 'basket', 'hand', [[new THREE.SphereGeometry(0.055, 7, 6).scale(1, 1.3, 0.6).translate(0, -0.2, 0), 0x6a2a3a], [cyl(0.003, 0.003, 0.13, 4).translate(0, -0.07, 0), 0x6a2a3a]]);
    } else if (kind === 'maid') {
      B.skinArms(0.7);
      B.robe({ top: 1.43, hem: 1.04, off: 0.012, flare: 0, pleats: 6, fold: 0.002, neck: 0.25, waist: 0.005 });
      B.sleeves({ to: 0.8, off: 0.016, puff: 0.012, wide: 0.006, fold: 0.006 });
      B.skirt({ top: 1.1, hem: 0.12, flare: 0.13, back: 0.03, pleats: 13, fold: 0.012, hang: 0.96 });
      B.panel({ y1: 1.09, y0: 0.26, half: 0.6, off: 0.034, flare: 0.135, color: 0xe0dccc, fold: 0.006, hang: 0.96 });
      B.cape({ top: 1.47, hem: 1.12, off: 0.034, a0: 0.42, a1: PI * 2 - 0.42, flare: 0.03, fold: 0.01, reach: 0.06, pleats: 7, tone: TONE.cloth2 });
      B.legs({ from: 0.78, to: 1.0, off: 0.004, tone: TONE.own, color: 0x2a2420, noSeat: true }); B.shoes('boot', { color: 0x1a1612, top: 0.16 });
      B.hair({ line: 'full', top: 0.008, side: 0.009, back: 0.01 });
      B.cap({ line: 'hood', thick: 0.012, puff: 0.016, backPuff: 0.018, color: 0xece8dc, drop: 0.018 });
      B.hatLathe([[0.112, -0.004], [0.106, 0.002], [0.1, 0.0], [0.106, -0.006]], { y: 0.222, tilt: 0.32, tone: TONE.own, color: 0xece8dc, oval: 1.12, segs: 20, wave: (a) => [0, 0.004 * Math.sin(a * 16), 0] });
      inHand(B, 'basket', 'hand', [[basketGeo(B, 0.2, 0.17).translate(0, -0.32, 0), 0xa88a58], [new THREE.TorusGeometry(0.15, 0.01, 4, 10, PI).translate(0, -0.15, 0), 0xa88a58]]);
      inHand(B, 'jar', 'hand', [[jugGeo(B, 1), 0xc8c0a8], [new THREE.TorusGeometry(0.035, 0.007, 4, 8, PI).rotateZ(PI / 2).translate(0, -0.05, 0), 0xc8c0a8]]);
    } else if (kind === 'coat') {
      // the tailcoat: cut across at the waist in front, its tails behind to the knee
      B.robe({ top: 1.465, hem: 1.0, off: 0.024, flare: 0.006, pleats: 6, fold: 0.0015, neck: 0.3, openAt: (h) => 0.03 + 0.34 * Math.max(0, (h - 1.1) / 0.3) ** 1.1 });
      B.robe({ top: 1.06, hem: 0.5, off: 0.026, flare: 0.045, back: 0.01, pleats: 6, fold: 0.008, open: [-1.25, 1.25] });
      B.sleeves({ to: 0.98, off: 0.015, wide: 0.004, fold: 0.005 });
      B.robe({ top: 1.44, hem: 0.975, off: 0.012, flare: 0, pleats: 5, fold: 0.001, tone: TONE.cloth2, neck: 0.3, yoke: 0 });   // the waistcoat
      B.neckcloth({ y: 1.474, h: 0.07, off: 0.012, color: 0xf0ece0, knot: 0.012 });
      trousers(B, { tone: TONE.cloth3, wide: 0.004 }); B.shoes('boot', { color: 0x141210, top: 0.14 });
      B.hair({ opt: B.option('hair', 'brushed'), line: 'full', top: 0.014, side: 0.012, back: 0.01, rough: 0.007 });
      B.hair({ opt: B.option('hair', 'thin'), line: 'high', top: 0.006, side: 0.012, back: 0.01, bald: 0.85, rough: 0.005 });
      B.option('beard', 'none'); B.beard('whiskers', { opt: B.option('beard', 'whiskers') });
      B.option('hat', 'none');
      B.hatLathe([[0.15, 0.012], [0.146, 0.004], [0.1, 0.0], [0.094, 0.01], [0.09, 0.1], [0.098, 0.2], [0.094, 0.208], [0.001, 0.208]], { opt: B.option('hat', 'top'), y: 0.24, tilt: 0.05, tone: TONE.own, color: 0x17140f, wave: (a, r) => [0, r > 0.11 ? 0.022 * Math.sin(a) ** 2 * (r - 0.1) / 0.05 : 0, 0] });
      staff(B, 'staff', { len: 0.92, grip: 0.88, r: 0.011, wood: 0x2a1a10, knob: 0xc8a850 });
    } else {
      // a working man: a short jacket, trousers, an apron for some, a low hat
      B.robe({ top: 1.455, hem: 0.84, off: 0.028, flare: 0.012, pleats: 6, fold: 0.005, neck: 0.3, openAt: (h) => 0.05 + 0.2 * Math.max(0, (h - 1.15) / 0.28) });
      B.sleeves({ to: 0.97, off: 0.017, wide: 0.006, fold: 0.007 });
      B.robe({ top: 1.43, hem: 0.95, off: 0.012, flare: 0, pleats: 5, fold: 0.002, tone: TONE.cloth2, neck: 0.3, yoke: 0 });
      B.neckcloth({ y: 1.458, h: 0.05, off: 0.016, tone: TONE.own, color: 0x8a2a20, knot: 0.012 });
      trousers(B, { tone: TONE.cloth3 }); B.shoes('boot', { color: 0x1a1612, top: 0.15 });
      B.option('apron', 'none');
      B.panel({ opt: B.option('apron', 'on'), y1: 1.06, y0: 0.5, half: 0.6, off: 0.04, flare: 0.03, color: 0x8a7a64, fold: 0.004 });
      B.hair({ opt: B.option('hair', 'short'), line: 'full', top: 0.009, side: 0.009, back: 0.009, rough: 0.006 });
      B.hair({ opt: B.option('hair', 'thin'), line: 'high', top: 0.005, side: 0.009, back: 0.009, bald: 0.85, rough: 0.004 });
      B.option('beard', 'none'); B.beard('whiskers', { opt: B.option('beard', 'whiskers') });
      B.hatLathe([[0.155, 0.006], [0.15, 0.0], [0.1, 0.004], [0.094, 0.012], [0.092, 0.085], [0.088, 0.1], [0.001, 0.102]], { opt: B.option('hat', 'low'), y: 0.238, tilt: 0.06, wave: (a, r) => [0, r > 0.11 ? 0.014 * Math.sin(a) ** 2 * (r - 0.1) / 0.05 : 0, 0] });
      B.hatLathe([[0.094, -0.02], [0.097, 0.0], [0.094, 0.03], [0.07, 0.055], [0.001, 0.06]], { opt: B.option('hat', 'cap'), y: 0.236, tilt: 0.12, oval: 1.2 });
      // the lamplighter's ladder on his shoulder; the sweeper's broom; the muffin man's tray on his head
      // under green baize; a sack of coals on his shoulder; the watchman's staff (and his lantern); a bucket
      { const o = B.item('hoe', 'shoulder'), y = S.shoulderY + 0.075 * k, x = S.shoulder + 0.02, a = 0.2, own = { bone: BONE.chest, tone: TONE.own, color: 0x8a6a42, opt: o, out: false };
        for (const dx of [-0.1, 0.1]) B.add(B.piece(cyl(0.016, 0.016, 2.6, 5).rotateX(PI / 2 - a).translate(x + dx, y + 0.02 + 0.25 * Math.sin(a), 0.25 * Math.cos(a)), own));
        for (let i = 0; i < 8; i++) { const d = 0.25 + (i - 3.5) * 0.3; B.add(B.piece(cyl(0.01, 0.01, 0.2, 4).rotateZ(PI / 2).translate(x, y + 0.02 + d * Math.sin(a), d * Math.cos(a)), own)); } }
      tool(B, 'sickle', { len: 1.35, swing: 'sweep', wood: 0x7a5a3a, head: (L) => [[new THREE.ConeGeometry(0.11, 0.4, 7).rotateX(PI / 2).translate(0, 0, -L + 0.1), 0x6a5a3a]] });
      onHead(B, 'basket', [[new THREE.BoxGeometry(0.62, 0.05, 0.46).translate(0, 0.03, 0), 0x6a5038], [new THREE.BoxGeometry(0.58, 0.07, 0.42).translate(0, 0.09, 0), 0x3a5a3a]], { half: 0.31, up: 0.03 });
      onChest(B, 'sheaf', 'shoulder', [[sackGeo(0.25).scale(1.0, 0.8, 1.1).translate(S.shoulder * 0.5, S.shoulderY + 0.2 * k, 0.1), 0x2a2826]]);
      staff(B, 'staff', { len: 1.7, grip: 1.2, r: 0.02, wood: 0x4a3420 });
      inHand(B, 'pot', 'both', [[pailGeo(B, 0.13, 0.26).translate(0, 0.22, 0), 0x5a4a38]], { tool: { half: 0.15 } });
    }
    return done(B, kind === 'coat' ? { hair: { brushed: 3, thin: [0, 1, 3] }, beard: { none: 2, whiskers: [1, 2, 2] }, hat: { none: 0.3, top: 4 } } : kind === 'work' ? { hair: { short: 3, thin: [0, 1, 3] }, beard: { none: 2, whiskers: [0.5, 1.5, 1.5] }, hat: { low: 2, cap: 2 }, apron: { none: 2, on: 1 } } : {});
  };
}

// A Cornish mine in the 1770s. A miner: a loose jacket and trousers of coarse duck stained with the ore,
// heavy boots, a hard felt hat with a candle stuck to it in a lump of clay. A bal maiden at the dressing
// floors: a gown and a coarse apron (the towser), a kerchief crossed on the breast, the gook: a bonnet
// with a deep brim and a flap over the neck against sun and dust. The captain and the miners' wives wear
// the common dress of the 1770s (the gent's and the maid's above).
function miner(lod) {
  const B = createBody({ sex: 'man', lod }), { k } = B;
  B.skinHead().hands();
  B.robe({ top: 1.455, hem: 0.72, off: 0.022, flare: 0.03, pleats: 7, fold: 0.01, neck: 0.3 });
  B.sleeves({ to: 0.96, off: 0.02, wide: 0.01, fold: 0.008 });
  B.band({ y: 1.0, h: 0.028, off: 0.034, color: 0x8a7a5a });
  B.neckcloth({ y: 1.455, h: 0.045, off: 0.016, tone: TONE.cloth3, knot: 0.01 });
  trousers(B, { wide: 0.014 }); B.shoes('boot', { color: 0x2a2018, top: 0.19 });
  B.hair({ opt: B.option('hair', 'short'), line: 'full', top: 0.008, side: 0.009, back: 0.01, rough: 0.006 });
  B.hair({ opt: B.option('hair', 'neck'), line: 'full', top: 0.009, side: 0.011, back: 0.012, rough: 0.006, fall: { to: 0.02, from: 1.12, thick: 0.013, strands: 18 } });
  B.option('beard', 'none'); B.beard('short', { opt: B.option('beard', 'short') });
  // the hat: a domed crown of felt hardened with resin, a narrow brim; the candle in its lump of clay
  B.option('hat', 'none');
  { const o = B.option('hat', 'tull');
    B.hatLathe([[0.135, 0.002], [0.13, 0.0], [0.1, 0.004], [0.095, 0.014], [0.092, 0.06], [0.07, 0.098], [0.001, 0.108]], { opt: o, y: 0.238, tilt: 0.05, tone: TONE.own, color: 0x3a3028 });
    B.add(B.piece(new THREE.SphereGeometry(0.024 * k, 6, 5).scale(1, 0.8, 1).translate(...B.headPoint(0, 0.292, -0.108)), { bone: BONE.head, tone: TONE.own, color: 0x8a6a4a, opt: o }));
    B.add(B.piece(cyl(0.008 * k, 0.008 * k, 0.07 * k, 5).translate(...B.headPoint(0, 0.335, -0.108)), { bone: BONE.head, tone: TONE.own, color: 0xece4cc, opt: o })); }
  // a pick carried in the hand, or swung; a shovel
  tool(B, 'hoe', { len: 0.85, r: 0.018, head: (L) => [[B.sweep([[0, 0.24, -L + 0.14], [0, 0.1, -L + 0.07], [0, 0, -L + 0.06], [0, -0.1, -L + 0.07], [0, -0.24, -L + 0.14]], [0.006, 0.016, 0.02, 0.016, 0.006], 4), 0x4a4642]] });
  { const o = B.item('staff', 'tool', { tool: { len: 1.25 } });
    B.held(cyl(0.017, 0.017, 1.15, 6).rotateX(PI / 2).translate(0, 0, -0.5), { opt: o, color: WOOD });
    B.held(new THREE.BoxGeometry(0.2, 0.02, 0.27).translate(0, -0.01, -1.19), { opt: o, color: 0x4a4642 }); }
  return done(B, { hair: { short: 3, neck: 2 }, beard: { none: 3, short: [0.3, 1, 1.5] }, hat: { none: 0.4, tull: 4 } });
}
function balMaiden(lod) {
  const B = createBody({ sex: 'woman', lod }), { k } = B;
  B.skinHead().hands().skinArms(0.58);
  B.robe({ top: 1.43, hem: 1.02, off: 0.013, flare: 0, pleats: 6, fold: 0.003, neck: 0.25, waist: 0.004 });
  B.sleeves({ to: 0.62, off: 0.016, wide: 0.012, fold: 0.007 });
  B.skirt({ top: 1.06, hem: 0.14, flare: 0.13, back: 0.03, pleats: 12, fold: 0.013 });
  B.panel({ y1: 1.05, y0: 0.2, half: 0.72, off: 0.034, flare: 0.135, color: 0xb8aa8e, fold: 0.007 });   // the towser
  B.cape({ top: 1.47, hem: 1.2, off: 0.022, a0: -PI, a1: PI, flare: 0.012, fold: 0.004, reach: 0.045, tone: TONE.cloth2 });   // a kerchief crossed on the breast
  B.legs({ from: 0.72, to: 1.0, off: 0.005, tone: TONE.own, color: 0x2a2420, noSeat: true }); B.shoes('boot', { color: 0x2a2018, top: 0.17 });
  B.hair({ line: 'full', top: 0.007, side: 0.008, back: 0.009 });
  // the gook: the bonnet's crown, its deep brim on a frame of cane, the flap on the neck
  B.cap({ line: 'hood', thick: 0.014, backPuff: 0.014, color: 0xe6e0d2, drop: 0.014 });
  B.add(B.piece(B.surface((u, v) => { const r = 0.083 + 0.05 * v, y = 0.175 + 0.092 * Math.cos(u) * (1 + 0.16 * v), z = -0.01 - 0.13 * v + 0.03 * (1 - Math.cos(u)) * v; return B.headPoint(r * Math.sin(u), y + 0.01 * v, z - 0.02); }, B.span(B.seg(14, 7), -2.2, 2.2), B.span(3, 0, 1)), { bone: BONE.head, tone: TONE.own, color: 0xece6da, out: false }));
  B.hairFall({ tone: TONE.own, color: 0xe6e0d2, to: -0.07, from: 1.5, thick: 0.016, y1: 0.14, strands: 7, flare: 0.03 });
  // the long-handled spalling hammer; the short cobbing hammer; a tray of ore
  tool(B, 'hoe', { len: 1.0, head: (L) => [[new THREE.BoxGeometry(0.06, 0.2, 0.07).translate(0, 0, -L + 0.08), 0x3a3836]] });
  inHand(B, 'sickle', 'inhand', [[cyl(0.013, 0.013, 0.28, 6).rotateX(PI / 2).translate(0, 0, -0.1), 0x9a7a52], [new THREE.BoxGeometry(0.05, 0.11, 0.06).translate(0, 0, -0.24), 0x3a3836]]);
  inHand(B, 'pot', 'both', [[new THREE.BoxGeometry(0.44, 0.07, 0.3), 0x7a6248], [heapGeo(0.15, 0.07).scale(1.3, 1, 0.9).translate(0, 0.035, 0), 0x5e5a44]], { tool: { half: 0.23 } });
  return done(B);
}

/** Every costume, by the name the worlds' people are given (who). */
export const COSTUMES = Object.freeze({
  // the Nile (and the kit's old names)
  man: egyptMan, woman: egyptWoman,
  // the smithy
  bronzeman: bronze(false), bronzewoman: bronze(true),
  // the classical town
  roman: roman('roman'), sailor: roman('sailor'), treader: roman('treader'), stola,
  // Oxford, the 1660s
  coat1660, gown1660, scholar,
  // the market town, the 1770s
  gent: town1775('gent'), workman: town1775('workman'), porter: town1775('porter'), maid: town1775('maid'), market: town1775('market'),
  // London, 1826
  coat1826: london1826('coat'), gown1826: london1826('gown'), work1826: london1826('work'), maid1826: london1826('maid'),
  // the Cornish mine
  miner, bal: balMaiden,
  // the kit's general names: a tunic, a coat and a gown of no one year
  tunic: roman('roman'), coat: town1775('gent'), gown: town1775('maid'),
});
/**
 * Each world's people's colours (createPeople's skins, cloths and palette): skins by sex, the cloth they
 * wear, their hair, whether kohl is worn and light eyes are found, and the trim (cloths3: hats, sashes).
 */
export const PALETTES = Object.freeze({
  nile: { skins: { man: [0xa06a42, 0x94603a, 0xac7648, 0x86542e, 0x9a6238], woman: [0xb07a50, 0xa46e46, 0xba8458, 0x9a6640] }, cloths: [0xc6bda6, 0xbdb39a, 0xccc4b0, 0xb6ab90, 0xc2b8a0], palette: { kohl: true, hairs: [0x16110c, 0x1c140e, 0x120e0a] } },
  smithy: { skins: { man: [0xba8a68, 0xae7c5a, 0xc09272, 0xa27252], woman: [0xc2947a, 0xc89c80, 0xba8a6e] }, cloths: [0x7a6a50, 0x8a7a5e, 0x6a5a44, 0x9a8a6a, 0x5a4a38, 0x8a6a4a, 0x7a5a3e, 0x6e6250, 0xa08a62], palette: { hairs: [0x3a2a1c, 0x5a3e24, 0x2a1e16, 0x7a5432, 0x4a3420, 0x8a5a30, 0x1e1812], eyes: 'mixed' } },
  classical: { skins: { man: [0xb07a52, 0xa06a44, 0xba8458, 0x8e5a38, 0xb07c54], woman: [0xc08c62, 0xc89670, 0xb48058] }, cloths: [0xe4dccb, 0xd6cbb2, 0xb89a72, 0x9a7a5a, 0xc8b89a, 0xa85a3a, 0x8a8a7a, 0xe8e2d4, 0x6a7a8a], palette: { hairs: [0x2a1e14, 0x1e1610, 0x3a2a1a, 0x16110c], cloths2: [0xd8ceb6, 0xb8a888, 0x8a6a4a, 0xa8553a, 0x70808a, 0xe6dfd0], cloths3: [0x8a7a62, 0x6a5a48, 0x9a8a70] } },
  lab1660: { skins: { man: [0xbe8e6e, 0xb48262, 0xc49676, 0xaa7a5a], woman: [0xc4967c, 0xbe8e74, 0xca9e84] }, cloths: [0x4a3a2c, 0x5a4a3a, 0x3a3632, 0x6a5040, 0x4a4438, 0x5a3a30, 0x3a4438, 0x6a6052], palette: { hairs: [0x241c16, 0x4a3420, 0x6a4a2a, 0x8a6a40, 0x2a2018], eyes: 'mixed', cloths2: [0x5a4a3a, 0x3a3632, 0x6a5a48, 0x4a3a30, 0x54503c], cloths3: [0x2a2420, 0x3a3028, 0x1e1a18] } },
  lab1700: { skins: { man: [0xbe8e6e, 0xb48464, 0xc49676, 0xaa7a5a, 0xba8a6a], woman: [0xc4967c, 0xbe8e74, 0xca9e84, 0xc29278] }, cloths: [0x5a4a3a, 0x6a3a2e, 0x3a4a5a, 0x4a5a3e, 0x7a5a3a, 0x4a3a4a, 0x8a7a5a, 0x6a2a2a, 0x2a3a4a], palette: { hairs: [0x2a2018, 0x4a3420, 0x6a4a2a, 0x8a6a40, 0x3a2a1c], eyes: 'mixed', cloths2: [0xc8b08a, 0x5a4a38, 0x8a7a5a, 0x4a4a52, 0x6a5a3a], cloths3: [0x8a2a22, 0x2a2420, 0x5a3a2a, 0x1e1a18, 0x6a6460] } },
  lab1800: { skins: { man: [0xc09278, 0xb6886c, 0xaa7c60, 0xc4987e], woman: [0xc89c86, 0xc0927a, 0xcca28c] }, cloths: [0x22304a, 0x1a1a1e, 0x23382c, 0x4a3426, 0x4a1c20, 0x5a4a6a, 0x3a3a44, 0x6a5a3a], palette: { hairs: [0x141210, 0x3a2a1a, 0x5a4026, 0x7a5a36], eyes: 'mixed', cloths2: [0xc8b890, 0x6a4a3a, 0x8a8478, 0x3a4a5a, 0x7a3a3a], cloths3: [0xb8ac90, 0x3a3a40, 0x6a6258, 0xd8c8a0, 0x4a4a52] } },
  steam: { skins: { man: [0xb88866, 0xac7a58, 0xbe9070], woman: [0xc2947a, 0xb88868, 0xc89c82] }, cloths: [0xa8906c, 0x8a7a64, 0x6a5e50, 0x9a6a4a, 0x56606a, 0xb8a284, 0x7a4636, 0x5a4a3e], palette: { hairs: [0x241c16, 0x3a2a1c, 0x5a4026, 0x7a5a36], eyes: 'mixed', cloths2: [0x8a6a52, 0x6a5e50, 0x7a6a56, 0x5a5048], cloths3: [0x8a2a22, 0x4a4036, 0x5a5a62, 0x3a3028] } },
});
/** The costumes that dress a world's 'coat', 'gown' and so on where its data uses the kit's general names. */
export const WORLD_FIGURES = Object.freeze({
  lab1660: { coat: 'coat1660', gown: 'gown1660' },
  lab1800: { coat: 'coat1826', gown: 'gown1826', work: 'work1826', maid: 'maid1826' },
  steam: { coat: 'gent', gown: 'maid' },
});
/** createPeople's `figures` for a world: {who: costume}. */
export const figuresFor = (id) => Object.fromEntries(Object.entries(WORLD_FIGURES[id] ?? {}).map(([who, name]) => [who, COSTUMES[name]]));
/** Which worlds' people each costume dresses (for the check page). */
export const COSTUME_SETS = Object.freeze({
  nile: ['man', 'woman'], smithy: ['bronzeman', 'bronzewoman'], classical: ['roman', 'sailor', 'treader', 'stola'], lab1660: ['coat1660', 'gown1660', 'scholar'],
  lab1700: ['gent', 'workman', 'porter', 'maid', 'market'], lab1800: ['coat1826', 'gown1826', 'work1826', 'maid1826'], steam: ['miner', 'bal', 'gent', 'maid'],
});
