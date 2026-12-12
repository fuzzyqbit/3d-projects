// How the two intestines look. (World records stay plain data in core/worlds; this is the art direction for them, in the same shape
// as world-look.js: radius(t, theta), colour(t, theta, out), style, dress, extras, makeMotes.)
//   Small intestine: a warm wine-and-gold forest. Thousands of swaying, see-through villi with red capillaries glowing in them,
//     rings of folds, a golden bile pore in the first stretch, nutrients drifting into the walls, one giant villus to watch.
//   Large intestine: a cool, wide, deep-pouched hall in plum and lavender. Three pale muscle ribbons run along it, the wall pinches
//     into pouches (haustra) between sharp folds, water sparkles into the wall and friendly bacteria drift and glow.
import * as THREE from 'three';
import { curve, smooth, gauss, angDist, createTissueMaterial, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { createVilliMaterial, villusGeometry, instanceVilli } from './villi.js';
import { createMicrobeMaterial, rodGeometry, ballGeometry, instanceMicrobes } from './microbes.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;

/** The point at distance k of the wall's radius from the path at (t, th), and the unit vector from the path out to the wall there. */
function lumenPoint(frames, radiusAt, t, th, k) {
  const f = frames.at(t), out = [0, 1, 2].map((a) => f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)), r = radiusAt(t, th) * k;
  return { pos: [0, 1, 2].map((a) => f.pos[a] + out[a] * r), out };
}
/** n specks inside a tube; dir is the way the tube runs there (or, with toWall, straight at the wall). */
function scatter(frames, n, radiusAt, rand, { tRange = [0, 1], toWall = false, kRange = [0.05, 0.92] } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * TAU, k = kRange[0] + (kRange[1] - kRange[0]) * Math.sqrt(rand());
    const p = lumenPoint(frames, radiusAt, t, th, k);
    out.push({ pos: p.pos, dir: toWall ? p.out : frames.at(t).dir });
  }
  return out;
}
const sortedTs = (n, a, b, rand) => Array.from({ length: n }, () => a + rand() * (b - a)).sort((x, y) => x - y);

// ───────────────────────── the small intestine ─────────────────────────
export const HERO_T = 0.44, HERO_TH = Math.PI / 2;   // the giant villus the ship docks beside
const BILE_T = 0.085, BILE_TH = -Math.PI / 2;        // where bile and pancreatic juice come in
const siProfile = curve([[0, 0.62], [0.05, 0.86], [0.12, 1.0], [0.6, 1.0], [1, 0.9]]);
const PORE = [[1.0, 0], [0.9, 0.14], [0.62, 0.34], [0.44, 0.4], [0.3, 0.32], [0.2, 0.1], [0.001, 0.04]];

export function smallIntestineLook(world, frames, length) {
  const R = world.tubeRadius;
  const radius = (t, th) => {
    const s = t * length, env = smooth(0.03, 0.12, t);
    let r = R * siProfile(t);
    // circular folds (plicae circulares): ridges that run partly round the tube, every few units
    const fold = Math.pow(0.5 + 0.5 * Math.cos(TAU * s / 6.4 + 1.1 * Math.sin(2 * th + 0.3 * s)), 5);
    r *= 1 - 0.11 * fold * env * (0.6 + 0.4 * Math.sin(3 * th + s * 0.2));
    r *= 1 + 0.03 * Math.sin(2 * th + s * 0.13) + 0.02 * Math.sin(5 * th - s * 0.31);
    r *= 1 + 0.5 * gauss(t - HERO_T, 0.022) * (0.5 + 0.5 * Math.cos(th - HERO_TH)); // the chamber beside the giant villus
    r *= 1 + 0.16 * gauss(t - BILE_T, 0.012);
    return r;
  };
  const C = { wall: col(0x8a2650), crest: col(0xc86a78), bile: col(0x8a9a24), ileum: col(0xd25c86), deep: col(0x6a1f4a) };
  const colour = (t, th, out) => {
    const s = t * length;
    const fold = Math.pow(0.5 + 0.5 * Math.cos(TAU * s / 6.4 + 1.1 * Math.sin(2 * th + 0.3 * s)), 5);
    mixInto(out, C.wall, C.crest, fold * 0.7);
    towards(out, C.ileum, smooth(0.55, 1, t) * 0.55);
    towards(out, C.deep, (1 - fold) * 0.22);
    towards(out, C.bile, (1 - smooth(0.1, 0.3, t)) * 0.55 * smooth(0.03, 0.06, t));  // the first stretch is stained gold-green by bile
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => R * siProfile(t),
    style: { fog: 0x2a0626, fogDen: 0.036, rim: 0xff9a9a, glow: 0xff6a8a, veinCol: 0x60102e, glowK: 0.55, rimK: 0.6, bump: 0.1, gloss: 62, lit: 0.5, wave: { amp: 0.24, width: 0.028, from: 0.03 }, breath: 0.03 },
    waveAt: (time) => 0.03 + ((time / 10) % 1) * 1.0,

    dress({ tube, add, tier, rand, tissue }) {
      const kq = { high: 1, low: 0.45, pi: 0.17 }[tier];
      const mat = createVilliMaterial({ fog: 0x2a0626, fogDen: 0.036, rim: 0xff9a8c, rimK: 0.45, core: 0xff3550, lac: 0xfff0c0, sway: 0.13 });
      const geo = villusGeometry({ high: 8, low: 6, pi: 5 }[tier]);
      const ts = sortedTs(Math.round(7000 * kq), 0.035, 1, rand), spots = [];
      for (const t of ts) {
        const th = rand() * TAU;
        if (Math.abs(t - HERO_T) < 0.008 && angDist(th, HERO_TH) < 0.45) continue;
        if (Math.abs(t - BILE_T) < 0.008 && angDist(th, BILE_TH) < 0.5) continue;      // and the bile duct's      // keep the giant villus's corner clear
        const w = tube.wall(t, th), k = (0.78 + 0.55 * rand()) * (1 - 0.28 * smooth(0.7, 1, t)) * (tier === 'pi' ? 1.2 : 1), j = 0.9 + 0.2 * rand();
        spots.push({ pos: w.pos.map((p, a) => p - w.n[a] * 0.05), n: w.n, scale: [k * 0.62, k * 1.1, k * 0.62], spin: rand() * 6.28, tilt: (rand() - 0.5) * 0.3, colour: [j, 0.92 + 0.16 * rand(), 0.92 + 0.16 * rand()] });
      }
      for (const m of instanceVilli(geo, mat, spots, { chunks: { high: 14, low: 12, pi: 10 }[tier] })) add(m, mat);

      // The giant villus, to watch: three times the size, with its capillaries shining and a stream of food molecules coming in.
      const heroMat = createVilliMaterial({ fog: 0x2a0626, fogDen: 0.036, rim: 0xffd0b0, core: 0xff2a40, lac: 0xfff4c8, coreK: 1.3, sway: 0.04, glow: true });
      const hw = tube.wall(HERO_T, HERO_TH);
      const hero = instanceVilli(villusGeometry(14, [0.42, 0.07, 0.2], [0.86, 0.38, 0.42]), heroMat, [{ pos: hw.pos.map((p, a) => p - hw.n[a] * 0.1), n: hw.n, scale: [3.0, 3.3, 3.0], spin: 0.4, colour: [1, 1, 1] }], { glow: true })[0];
      add(hero, heroMat);
      tissue.hero = { mesh: hero, wall: hw, height: 1.19 * 3.3 };

      // The bile duct's opening: a little volcano on the wall that the golden-green bile pours out of.
      const poreMat = createTissueMaterial({ ...tissue.base, veins: 0.1, bump: 0.3, gloss: 70, spec: 0.8, rimK: 1.4, rim: 0xe6ff90, glowK: 0.9, glow: 0xe8d060, breath: 0, wave: undefined });
      const pw = tube.wall(BILE_T, BILE_TH);
      tissue.pore = pw;
      add(instanceOnWall(lathe(PORE, 14), poreMat, [{ pos: pw.pos, n: pw.n, scale: 1.7, spin: 0, colour: [1, 0.9, 0.45] }]), poreMat);
    },

    extras({ tissue }) {
      const hero = tissue.hero;
      const glow = hero.mesh.geometry.attributes.aGlow;
      let target = 0.2, cur = 0.2, last = 0;
      return {
        tick(time) { const dt = Math.min(0.1, time - last); last = time; cur += (target - cur) * (1 - Math.exp(-dt * 2)); glow.array[0] = cur * (0.8 + 0.2 * Math.sin(time * 3)); glow.needsUpdate = true; },
        dock(stopId) { target = stopId === 'villus-watch' ? 0.6 : 0.2; },
      };
    },

    makeMotes({ frames, n, rand, tissue }) {
      const spread = (count, opts) => scatter(frames, Math.round(count), radius, rand, opts);
      const out = [
        createMotes({ spots: spread(n * 0.45), size: 0.07, colour: 0xffe2c0, flow: 0.5, cycle: 5, fogDen: 0.036, seed: 3 }),                         // bits of food
        createMotes({ spots: spread(n * 0.3, { tRange: [0.05, 0.3] }), size: 0.15, colour: 0xd4e460, flow: 0.55, cycle: 6, fogDen: 0.036, seed: 4 }),  // bile
        createMotes({ spots: spread(n * 0.2, { tRange: [0.08, 0.34] }), size: 0.1, colour: 0xe6f2ff, flow: 0.6, cycle: 6, fogDen: 0.036, seed: 6 }),   // pancreatic juice
        createMotes({ spots: spread(n * 0.5, { tRange: [0.3, 1], toWall: true, kRange: [0.3, 0.8] }), size: 0.09, colour: 0xffcf72, flow: 0.9, cycle: 2.4, fogDen: 0.036, seed: 7 }), // nutrients moving into the wall
      ];
      // A plume of bile out of the duct, and nutrients streaming into the giant villus.
      const pw = tissue.pore, plume = [];
      for (let i = 0; i < Math.max(14, Math.round(n * 0.06)); i++) {
        const a = rand() * TAU, sp = 0.5 + rand() * 0.9;
        const dir = [0, 1, 2].map((q) => pw.n[q] * 1.0 + (frames.at(BILE_T).dir[q] * 0.9) + (rand() - 0.5) * 0.5 * sp + Math.cos(a) * 0.1);
        plume.push({ pos: pw.pos.map((p, q) => p + pw.n[q] * (0.5 + rand() * 1.2) + dir[q] * 0.5), dir });
      }
      out.push(createMotes({ spots: plume, size: 0.2, colour: 0xe6f070, flow: 0.7, cycle: 3.4, fogDen: 0.036, seed: 8 }));
      const hw = tissue.hero.wall, mid = hw.pos.map((p, q) => p + hw.n[q] * tissue.hero.height * 0.45), stream = [];
      for (let i = 0; i < Math.max(22, Math.round(n * 0.07)); i++) {
        const o = [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((v) => v * 3.6), pos = mid.map((p, q) => p + o[q]);
        const d = mid.map((p, q) => p - pos[q]), l = Math.hypot(...d) || 1;
        stream.push({ pos, dir: d.map((v) => v / l) });
      }
      out.push(createMotes({ spots: stream, size: 0.11, colour: 0xffe48e, flow: 0.8, cycle: 2.6, fogDen: 0.036, seed: 9 }));
      return out;
    },
  };
}

// ───────────────────────── the large intestine ─────────────────────────
const GARDEN_T = 0.49, GARDEN_TH = Math.PI / 2;
const liProfile = curve([[0, 0.43], [0.03, 0.8], [0.09, 1.0], [0.93, 1.0], [1, 0.9]]);
const FOLD_PERIOD = 10;

export function largeIntestineLook(world, frames, length) {
  const R = world.tubeRadius;
  const foldAt = (t, th) => Math.pow(Math.abs(Math.cos(Math.PI * t * length / FOLD_PERIOD + 0.55 * Math.sin(3 * th + 0.5))), 7);
  const bandAt = (th) => Math.max(gauss(angDist(th, 0.5), 0.2), gauss(angDist(th, 0.5 + TAU / 3), 0.2), gauss(angDist(th, 0.5 + 2 * TAU / 3), 0.2));
  const envAt = (t) => smooth(0.04, 0.11, t) * (1 - smooth(0.9, 0.97, t));
  const radius = (t, th) => {
    const s = t * length, env = envAt(t), fold = foldAt(t, th);
    let r = R * liProfile(t);
    r *= 1 + 0.1 * env * (1 - fold);                       // the pouches bulge...
    r *= 1 - 0.32 * env * fold * (0.8 + 0.2 * Math.cos(3 * th));  // ...between folds that pinch in
    r *= 1 - 0.1 * env * bandAt(th);                        // and three ribbons of muscle draw the wall in along its length
    r *= 1 + 0.025 * Math.sin(2 * th + s * 0.09) + 0.015 * Math.sin(5 * th - s * 0.17);
    return r;
  };
  const C = { wall: col(0x9a5078), lip: col(0xd890a8), crevice: col(0x40205a), band: col(0xc8a870), end: col(0xaa5a74) };
  const colour = (t, th, out) => {
    const env = envAt(t), fold = foldAt(t, th);
    mixInto(out, C.wall, C.lip, fold * 0.85 * env);
    towards(out, C.crevice, (1 - fold) * 0.18 * env);
    towards(out, C.band, bandAt(th) * 0.55 * env);
    towards(out, C.end, smooth(0.88, 1, t) * 0.5);
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => R * liProfile(t),
    style: { fog: 0x120a2a, fogDen: 0.03, rim: 0xb49cff, glow: 0x5ad8c8, veinCol: 0x3c1252, glowK: 0.9, lit: 0.75, gloss: 70, wave: { amp: 0.5, width: 0.045, from: 0.04 }, breath: 0.05 },
    waveAt: (time) => 0.04 + ((time / 17) % 1) * 1.0,

    dress({ tube, add, tier, rand, tissue }) {
      const kq = { high: 1, low: 0.5, pi: 0.2 }[tier];
      // Pearly beads of mucus on the wall.
      const mucusMat = createTissueMaterial({ ...tissue.base, veins: 0, bump: 0.12, gloss: 120, spec: 1.4, rimK: 1.6, rim: 0xe0d4ff, glowK: 0.4, lit: 0.9, breath: 0, wave: undefined });
      const blobs = [];
      for (let i = 0, nb = Math.round(170 * kq); i < nb; i++) {
        const t = 0.06 + rand() * 0.9, th = rand() * TAU, w = tube.wall(t, th), k = 0.45 + rand() * 0.9;
        blobs.push({ pos: w.pos.map((p, j) => p + w.n[j] * 0.04), n: w.n, scale: [k, k * 0.5, k], spin: rand() * 6.28, colour: [0.95, 0.88, 1] });
      }
      const ball = new THREE.SphereGeometry(0.5, 12, 8); ball.translate(0, 0.2, 0);
      ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
      add(instanceOnWall(ball, mucusMat, blobs), mucusMat);

      // Friendly bacteria: rods and balls in lime, teal, amber and pink, drifting in the lumen, with a colony on the wall where the ship stops.
      const mm = createMicrobeMaterial({ fog: 0x120a2a, fogDen: 0.03, drift: 0.55 });
      const palette = [[0.55, 0.95, 0.2], [0.15, 0.85, 0.75], [1, 0.62, 0.15], [1, 0.35, 0.6]];
      const make = (count, big) => {
        const spots = [];
        for (let i = 0; i < count; i++) {
          const t = 0.04 + rand() * 0.93, th = rand() * TAU, p = lumenPoint(frames, radius, t, th, 0.15 + 0.8 * Math.sqrt(rand()));
          spots.push({ pos: p.pos, scale: (big ? 1.5 : 1.2) * (0.7 + rand() * 0.8), colour: palette[Math.floor(rand() * palette.length)] });
        }
        return spots;
      };
      const rods = make(Math.round(260 * kq), true), balls = make(Math.round(170 * kq), false);
      for (let i = 0, nc = Math.round(90 * kq); i < nc; i++) {                 // the colony
        const t = GARDEN_T + (rand() - 0.5) * 0.03, th = GARDEN_TH + (rand() - 0.5) * 1.0, w = tube.wall(t, th), s = 0.55 + rand() * 0.7;
        (i % 3 ? rods : balls).push({ pos: w.pos.map((p, q) => p + w.n[q] * (0.4 + rand() * 1.2)), scale: s, colour: palette[Math.floor(rand() * palette.length)] });
      }
      add(instanceMicrobes(rodGeometry({ high: 8, low: 7, pi: 5 }[tier]), mm, rods, rand), mm);
      add(instanceMicrobes(ballGeometry({ high: 10, low: 8, pi: 6 }[tier]), mm, balls, rand), mm);
    },

    makeMotes({ frames, n, rand }) {
      const spread = (count, opts) => scatter(frames, Math.round(count), radius, rand, opts);
      return [
        createMotes({ spots: spread(n * 0.4), size: 0.08, colour: 0xd8c8ff, flow: 0.3, cycle: 6, fogDen: 0.03, seed: 11 }),
        createMotes({ spots: spread(n * 0.6, { tRange: [0.15, 0.85], toWall: true, kRange: [0.3, 0.85] }), size: 0.1, colour: 0x90e8ff, flow: 0.9, cycle: 3, fogDen: 0.03, seed: 12 }), // water soaking into the wall
        createMotes({ spots: spread(n * 0.35, { tRange: [0.55, 0.98] }), size: 0.14, colour: 0xd8a868, flow: 0.28, cycle: 7, fogDen: 0.03, seed: 13 }),                           // waste, thickening
      ];
    },
  };
}
export { sortedTs };
