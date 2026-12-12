// How the bloodstream looks: a small capillary opening into a venule and then a vein that widens toward the vena cava.
// Pale pink, see-through vessel walls lit from within; amber plasma fog; red cells tumbling, bending and squeezing single file through
// the narrowest part (a capillary is about as wide as one red cell); white cells, platelets; side vessels joining; and a small
// wound in the vein wall that platelets are plugging, with fibrin threads growing across it while the ship docks to watch.
// Same shape as look-intestines.js: radius(t, theta), colour(t, theta, out), style, dress, extras, makeMotes.
import * as THREE from 'three';
import { curve, smooth, gauss, createTissueMaterial, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { bloodCrowd, createCellMaterial, plateletGeometry, makeCells } from './blood-cells.js';
import { createMorphMaterial, createMorphBuilder, addThread } from './morph.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;

export const WOUND_T = 0.65, WOUND_TH = Math.PI / 2;
const profile = curve([[0, 0.4], [0.16, 0.42], [0.26, 0.5], [0.45, 0.72], [0.62, 0.9], [0.86, 1.05], [1, 1.18]]);
const FOG = 0x2a0a0e;

/** n specks in the lumen of a tube. */
function lumen(frames, n, radiusAt, rand, { tRange = [0, 1], kRange = [0.05, 0.92], dirOf = null } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * TAU, k = kRange[0] + (kRange[1] - kRange[0]) * Math.sqrt(rand());
    const f = frames.at(t), o = [0, 1, 2].map((a) => f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)), r = radiusAt(t, th) * k;
    out.push({ pos: [0, 1, 2].map((a) => f.pos[a] + o[a] * r), dir: dirOf ? dirOf(f, o) : f.dir });
  }
  return out;
}

export function bloodstreamLook(world, frames, length) {
  const R = world.tubeRadius;
  const radius = (t, th) => {
    const s = t * length;
    let r = R * profile(t);
    r *= 1 + 0.035 * Math.sin(2 * th + s * 0.21) + 0.025 * Math.sin(3 * th - s * 0.33);          // the soft, uneven wall
    r *= 1 + 0.07 * gauss(t - WOUND_T, 0.02) * (0.5 + 0.5 * Math.cos(th - WOUND_TH));
    return r;
  };
  const C = { cap: col(0xe9a0aa), ven: col(0xb8708f), vein: col(0x8a5a9e), cava: col(0x7a5a98), nuc: col(0x5a2a4a), wound: col(0xb83a44) };
  const colour = (t, th, out) => {
    const s = t * length;
    mixInto(out, C.cap, C.ven, smooth(0.15, 0.42, t));
    towards(out, C.vein, smooth(0.42, 0.75, t) * 0.8);
    towards(out, C.cava, smooth(0.8, 0.97, t) * 0.7);
    const cell = 0.5 + 0.5 * Math.sin(th * 7 + s * 0.8) * Math.sin(s * 1.7 - th * 3);        // faint endothelial cell outlines
    towards(out, C.nuc, Math.pow(Math.max(0, cell), 6) * 0.22);
    towards(out, C.wound, gauss(t - WOUND_T, 0.016) * Math.max(0, Math.cos(th - WOUND_TH)) * 0.7);
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => R * profile(t),
    style: { fog: FOG, fogDen: 0.05, rim: 0xffb4b0, glow: 0xff8a70, veinCol: 0x7a2038, glowK: 0.9, rimK: 0.8, bump: 0.07, gloss: 70, lit: 0.62, wave: { amp: 0.09, width: 0.05, from: 0 }, breath: 0.035 },
    waveAt: (time) => ((time / 5) % 1) * 1.0,

    dress({ tube, add, tier, rand, tissue, frames: fr = frames }) {
      // Red, white cells and platelets. The first stretch is a capillary: cells squeezed into bullets, one at a time.
      const counts = { high: { rbc: 440, wbc: 9, platelet: 70 }, low: { rbc: 260, wbc: 6, platelet: 44 }, pi: { rbc: 110, wbc: 4, platelet: 22 } }[tier];
      const oxAt = curve([[0, 0.7], [0.3, 0.22], [1, 0.1]]);
      const crowd = bloodCrowd({ frames, length, radiusAt: radius, rand, tier, counts, ox: oxAt, squeezeAt: (t) => 1 - smooth(0.17, 0.26, t), flow: 2.2, cycle: 8, fog: FOG, fogDen: 0.05, refArea: 7 });
      crowd.meshes.forEach((m, i) => add(m, m.material));
      tissue.crowd = crowd;

      // Side vessels: rings on the wall that open into the vessel, with a faint plume of cells and plasma coming in.
      const mouthMat = createTissueMaterial({ ...tissue.base, veins: 0.2, bump: 0.2, gloss: 80, spec: 0.7, rimK: 1.4, rim: 0xffc8c0, glowK: 1.2, glow: 0xff8a7a, breath: 0, wave: undefined });
      const mouths = [[0.13, 1.1], [0.2, -2.0], [0.34, 2.6], [0.48, -0.7], [0.74, -1.9], [0.85, 0.6], [0.93, 2.4]].map(([t, th]) => ({ t, th }));
      const spots = mouths.map((m) => { const w = tube.wall(m.t, m.th), k = 0.8 + 0.5 * (m.t); return { pos: w.pos, n: w.n, scale: [k * 1.15, k, k * 1.15], spin: m.th, colour: [0.62, 0.2, 0.26] }; });
      add(instanceOnWall(lathe([[1.25, 0], [1.0, 0.16], [0.78, 0.02], [0.5, -0.4], [0.22, -0.72], [0.001, -0.85]], 14), mouthMat, spots), mouthMat);
      tissue.mouths = mouths.map((m, i) => ({ ...m, wall: tube.wall(m.t, m.th) }));

      // The wound: a torn pit in the vein wall, with platelets piled over it and fibrin threads that grow across.
      const ww = tube.wall(WOUND_T, WOUND_TH);
      tissue.wound = ww;
      const pitMat = createTissueMaterial({ ...tissue.base, veins: 0.4, bump: 0.35, gloss: 40, spec: 0.5, rimK: 1.2, rim: 0xff9080, glowK: 0.8, glow: 0xff5040, breath: 0, wave: undefined });
      const pit = lathe([[1.7, 0], [1.5, 0.14], [1.25, -0.06], [1.0, -0.4], [0.6, -0.65], [0.25, -0.78], [0.001, -0.8]], 16);
      const lip = [];
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rr = 1.7 + 0.25 * Math.sin(i * 2.7); lip.push({ pos: ww.pos, n: ww.n, scale: [rr / 1.7, 1, rr / 1.7], spin: a, colour: [0.55 + 0.1 * rand(), 0.1, 0.12] }); }
      add(instanceOnWall(pit, pitMat, [{ pos: ww.pos, n: ww.n, scale: 1.1, spin: 0, colour: [0.6, 0.12, 0.14] }]), pitMat);
      void lip;
      const fr0 = fr.at(WOUND_T), tan = fr0.dir, nrm = ww.n, bit = [nrm[1] * tan[2] - nrm[2] * tan[1], nrm[2] * tan[0] - nrm[0] * tan[2], nrm[0] * tan[1] - nrm[1] * tan[0]];
      const at = (a, rr, lift) => [0, 1, 2].map((q) => ww.pos[q] + (tan[q] * Math.cos(a) + bit[q] * Math.sin(a)) * rr + nrm[q] * lift);
      // platelets: a heap on the hole, sticking to the lips first
      const plt = [];
      const nPlt = { high: 34, low: 24, pi: 14 }[tier];
      for (let i = 0; i < nPlt; i++) {
        const a = rand() * TAU, rr = Math.sqrt(rand()) * 1.9, lift = 0.15 + 0.5 * (1 - rr / 2) * rand();
        plt.push({ pos: at(a, rr, lift), dir: nrm, scale: 0.62 + 0.4 * rand(), ox: 0, squeeze: 0 });
      }
      const pm = createCellMaterial('platelet', { fog: FOG, fogDen: 0.05, still: true });
      const pms = makeCells({ geometries: [plateletGeometry({ high: 8, low: 7, pi: 5 }[tier])], materials: [pm], spots: plt, rand });
      pms.forEach((m) => add(m, pm));
      tissue.woundPlatelets = pms[0];
      // fibrin threads, growing across the hole one after another
      const mb = createMorphBuilder();
      const nT = { high: 22, low: 16, pi: 10 }[tier];
      for (let i = 0; i < nT; i++) {
        const a0 = rand() * TAU, a1 = a0 + Math.PI * (0.6 + 0.8 * rand());
        addThread(mb, at(a0, 1.8 + rand() * 0.3, 0.1), at(a1, 1.8 + rand() * 0.3, 0.1 + 0.3 * rand()), { sag: nrm.map((v) => v * (0.2 + 0.4 * rand())), r: 0.032 + 0.02 * rand(), col: [0.95, 0.78 + 0.08 * rand(), 0.8], group: 4, delay: rand() * 0.7 });
      }
      const fibMat = createMorphMaterial({ fog: FOG, fogDen: 0.05, rim: 0xffd8c8, glow: 0xffb090, glowK: 0.5 });
      const fibrin = new THREE.Mesh(mb.join(), fibMat);
      fibrin.frustumCulled = false;
      add(fibrin, fibMat);
      tissue.fibrinMat = fibMat;
    },

    extras({ tissue }) {
      let target = 0.25, cur = 0.25, last = 0;
      return {
        tick(time) {
          const dt = Math.min(0.1, Math.abs(time - last)); last = time;
          cur += (target - cur) * (1 - Math.exp(-dt * 0.35));   // the clot builds slowly while you watch
          tissue.fibrinMat.userData.setAmounts([0, 0, 0, 0, cur]);
        },
        dock(stopId) { target = stopId === 'wound-watch' ? 1 : 0.35; if (stopId === 'wound-watch') cur = Math.min(cur, 0.3); },
      };
    },

    makeMotes({ frames, n, rand, tissue }) {
      const spread = (count, opts) => lumen(frames, Math.round(count), radius, rand, opts);
      const out = [
        createMotes({ spots: spread(n * 0.5), size: 0.07, colour: 0xffd8a0, flow: 1.6, cycle: 7, fogDen: 0.05, seed: 21 }),                                     // plasma
        createMotes({ spots: spread(n * 0.18, { tRange: [0.0, 0.32], kRange: [0.5, 0.95], dirOf: (f, o) => o.map((v) => -v) }), size: 0.1, colour: 0xa8e8ff, flow: 0.6, cycle: 2.2, fogDen: 0.05, seed: 22 }), // oxygen leaving the red cells into the tissue
        createMotes({ spots: spread(n * 0.22, { tRange: [0.0, 0.32], kRange: [0.6, 0.95], dirOf: (f, o) => o.map((v) => -v) }), size: 0.09, colour: 0xffe28a, flow: 0.5, cycle: 2.0, fogDen: 0.05, seed: 23 }), // sugar, the same
        createMotes({ spots: spread(n * 0.18, { tRange: [0.0, 0.35], kRange: [0.5, 0.95], dirOf: (f, o) => o }), size: 0.09, colour: 0xc8a0ff, flow: 0.5, cycle: 2.0, fogDen: 0.05, seed: 24 }),               // carbon dioxide coming in
      ];
      // plumes from the side vessels
      const plume = [];
      for (const m of tissue.mouths ?? []) {
        for (let i = 0; i < Math.max(6, Math.round(n * 0.025)); i++) {
          const d = m.wall.n.map((v, q) => v * (0.8 + rand() * 0.6) + frames.at(m.t).dir[q] * 0.9 + (rand() - 0.5) * 0.3);
          plume.push({ pos: m.wall.pos.map((p, q) => p + m.wall.n[q] * (0.3 + rand() * 1.5)), dir: d });
        }
      }
      if (plume.length) out.push(createMotes({ spots: plume, size: 0.12, colour: 0xffb8a0, flow: 1.4, cycle: 4, fogDen: 0.05, seed: 25 }));
      // plasma leaking out of the wound, and platelets arriving
      const w = tissue.wound, leak = [];
      for (let i = 0; i < Math.max(14, Math.round(n * 0.05)); i++) {
        const sp = 0.5 + rand() * 0.9, d = w.n.map((v) => -v * 0.5 + (rand() - 0.5) * 0.7 * sp);
        leak.push({ pos: w.pos.map((p, q) => p + w.n[q] * (0.2 + rand() * 1.0)), dir: d.map((v, q) => v - w.n[q] * 0.2) });
      }
      out.push(createMotes({ spots: leak, size: 0.13, colour: 0xff7060, flow: 0.8, cycle: 3, fogDen: 0.05, seed: 26 }));
      return out;
    },
  };
}
