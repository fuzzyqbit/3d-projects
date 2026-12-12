// How the heart looks, ridden from the inside: the vena cava and right atrium, the tricuspid valve, the right ventricle with its
// muscle ridges and cords, the pulmonary valve, the pulmonary artery and a glimpse of the lungs (the blood turns bright red there),
// the left atrium, the mitral valve, the thick left ventricle and the aortic valve. Layout numbers (s along the path) are the same as
// the landmarks in core/worlds/heart.js. The whole thing beats: the walls squeeze in on a lub and a dub, the valve flaps swing open
// and shut on the beat (one draw call for all four valves and their cords), and a pale electric wave spreads over the wall from the
// pacemaker. Same shape as look-intestines.js.
import * as THREE from 'three';
import { curve, smooth, gauss, createTissueMaterial, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { bloodCrowd } from './blood-cells.js';
import { createMorphMaterial, createMorphBuilder, addLeaflets, addCords, addRing, ringFrame } from './morph.js';
import { valveOpen, contraction, pulse as heartPulse, spark } from '../core/heartbeat.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;
const FOG = 0x2a0610, FOG_DEN = 0.026;
const L0 = 390; // the path length the landmarks were laid out for

export const VALVES = [
  { id: 'tricuspid', s: 50, leaflets: 3, group: 0, kind: 'av', muscles: 14 },
  { id: 'pulmonary', s: 114, leaflets: 3, group: 1, kind: 'sl' },
  { id: 'mitral', s: 291, leaflets: 2, group: 2, kind: 'av', muscles: 12 },
  { id: 'aortic', s: 342, leaflets: 3, group: 3, kind: 'sl' },
];
const SA = { s: 31, th: 2.3 }, AVN = { s: 46, th: -1.0 };   // the pacemaker and the node under it
const RADIUS = [[0, 4.2], [10, 4.5], [16, 6.5], [28, 10.5], [40, 7.6], [46, 4.9], [50, 4.1], [54, 5.4], [62, 8], [80, 11.6], [98, 8.2], [108, 5.2], [114, 4.1], [120, 4.6], [150, 5.2], [162, 5.2], [170, 3.6], [180, 6], [226, 6], [232, 3.6], [246, 5.6], [262, 10.2], [280, 7.6], [288, 4.8], [291, 4.2], [297, 6.4], [316, 10.2], [330, 7], [338, 4.8], [342, 4.2], [346, 4.7], [360, 5.6], [390, 6.2]];
// chambers' footprints, in s: [from, to]
const RA = [14, 46], RV = [56, 108], LA = [244, 290], LV = [295, 338], LUNG = [168, 234];

export function heartLook(world, frames, length) {
  const k = length / L0;
  const prof = curve(RADIUS.map(([s, r]) => [s * k / length, r]));
  const sOf = (t) => t * length / k;                       // s in the landmarks' own units
  const inside = (s, [a, b], soft = 6) => smooth(a, a + soft, s) * (1 - smooth(b - soft, b, s));
  const quiet = (s) => 1 - Math.max(...VALVES.map((v) => gauss(s - v.s, 7)));  // 0 right at a valve, so its ring stays round
  const ridge = (s, th, a, b, c) => { const x = 1 - Math.abs(Math.sin(a * th + 0.3 * s + 1.4 * Math.sin(b * th - 0.2 * s) + c)); return Math.pow(x, 5); };
  const trab = (s, th) => Math.max(ridge(s, th, 2.5, 2, 0), 0.8 * ridge(s, th, 4, 1, 1.7));
  const comb = (s, th) => Math.pow(Math.abs(Math.sin(5 * th + 0.5 * Math.sin(s * 0.25))), 5);   // the comb-like muscles of an atrium
  const alveoli = (s, th) => Math.pow(Math.abs(Math.sin(th * 4.5 + s * 0.17)) * Math.abs(Math.sin(s * 0.9 + th * 2)), 0.8);

  const radius = (t, th) => {
    const s = sOf(t), q = quiet(s);
    let r = prof(t);
    const ven = inside(s, RV, 10) + inside(s, LV, 8), atr = inside(s, RA, 8) + inside(s, LA, 8), lung = inside(s, LUNG, 12);
    r *= 1 - 0.2 * trab(s, th) * Math.min(1, ven) * q;
    r *= 1 - 0.06 * comb(s, th) * Math.min(1, atr) * q;
    r *= 1 - 0.1 * alveoli(s, th) * lung;
    r *= 1 + 0.03 * Math.sin(2 * th + s * 0.11) * q;
    return r;
  };
  const C = {
    muscle: col(0xa8405a), crest: col(0xd8808a), crevice: col(0x40102c), vessel: col(0xb8708a), lung: col(0xeaa8b8), left: col(0xd0405a), alv: col(0xf4c8d0), node: col(0xbfe8ff),
  };
  const colour = (t, th, out) => {
    const s = sOf(t), q = quiet(s);
    const ven = Math.min(1, inside(s, RV, 10) + inside(s, LV, 8)), atr = Math.min(1, inside(s, RA, 8) + inside(s, LA, 8)), lung = inside(s, LUNG, 12);
    mixInto(out, C.vessel, C.muscle, Math.min(1, ven + 0.8 * atr));
    towards(out, C.crest, trab(s, th) * ven * q * 0.8);
    towards(out, C.crevice, (1 - trab(s, th)) * ven * 0.4);
    towards(out, C.crest, comb(s, th) * atr * 0.35);
    towards(out, C.lung, lung * 0.9);
    towards(out, C.alv, alveoli(s, th) * lung * 0.5);
    towards(out, C.left, smooth(236, 252, s) * 0.55 * (1 - lung));   // the left side is the bright, oxygen-rich side
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => prof(t),
    density: { high: { spacing: 0.85, sides: 56 }, low: { spacing: 1.0, sides: 44 }, pi: { spacing: 1.3, sides: 32 } },
    style: { fog: FOG, fogDen: FOG_DEN, rim: 0xff9aa0, glow: 0xff6a78, veinCol: 0x6a1030, glowK: 0.78, rimK: 0.62, bump: 0.12, gloss: 64, lit: 0.58, breath: 0.0, heart: true, sparkReach: [30, 22], sparkCol: 0xbfe8ff },
    waveAt: () => -9,

    dress({ tube, add, tier, rand, tissue }) {
      // blood: dark red until the lungs, bright after
      const counts = { high: { rbc: 560, wbc: 6, platelet: 60 }, low: { rbc: 380, wbc: 4, platelet: 36 }, pi: { rbc: 170, wbc: 2, platelet: 16 } }[tier];
      const oxAt = curve([[0, 0.05], [0.4, 0.08], [0.47, 0.2], [0.59, 0.96], [1, 1]]);
      const crowd = bloodCrowd({ frames, length, radiusAt: radius, rand, tier, counts, ox: oxAt, flow: 2.8, cycle: 10, fog: FOG, fogDen: FOG_DEN, refArea: 110, keepOut: 0.2 });
      crowd.meshes.forEach((m) => add(m, m.material));

      // The four valves and the cords that hold the two big ones, all in one morphing mesh.
      const mb = createMorphBuilder();
      const valveInfo = [];
      for (const v of VALVES) {
        const t = v.s * k / length, f = frames.at(t), F = ringFrame(f.pos, f.dir, f.up);
        const R = radius(t, 0) * 0.97;
        const lf = addLeaflets(mb, F, { n: v.leaflets, R, group: v.group, col: v.kind === 'av' ? [0.9, 0.58, 0.62] : [0.88, 0.56, 0.64], hang: v.kind === 'av' ? 1.05 : 0.8, bulge: v.kind === 'sl' ? 0.2 : 0.12 });
        addRing(mb, F, { R: R * 1.03, r: 0.34, group: v.group });
        valveInfo.push({ ...v, t, R, F, lf });
      }
      // papillary muscles: pegs of muscle on the ventricle wall; cords run from each tip to the valve's flaps
      const muscleMat = createTissueMaterial({ ...tissue.base, veins: 0.2, bump: 0.16, gloss: 70, spec: 0.8, rimK: 1.1, rim: 0xffb0b0, glowK: 0.6, breath: 0, wave: undefined });
      const pegs = [];
      for (const vi of valveInfo.filter((x) => x.kind === 'av')) {
        const t = (vi.s + vi.muscles) * k / length, sgn = vi.id === 'mitral' ? 1 : 1;
        for (const th of [vi.id === 'mitral' ? 0.9 : 1.6, vi.id === 'mitral' ? -2.3 : -1.4]) {
          const w = tube.wall(t, th), h = 4.2 + 0.6 * sgn;
          pegs.push({ pos: w.pos.map((p, q) => p - w.n[q] * 0.0), n: w.n, scale: [2.1, h / 1.35, 2.1], spin: th, colour: [0.82, 0.38, 0.45] });
          const tip = w.pos.map((p, q) => p + w.n[q] * h);
          const edges = [];
          for (let li = 0; li < vi.leaflets; li++) for (const u of [-0.45, 0.45]) edges.push({ closed: vi.lf.closedEdge(li, u), open: vi.lf.openEdge(li, u) });
          addCords(mb, tip, edges, { group: vi.group, r: 0.05 });
        }
      }
      add(instanceOnWall(lathe([[0.62, 0], [0.56, 0.3], [0.4, 0.8], [0.24, 1.2], [0.001, 1.35]], 10), muscleMat, pegs), muscleMat);
      const valveMat = createMorphMaterial({ fog: FOG, fogDen: FOG_DEN, rim: 0xffc0b8, glow: 0xff7a80, glowK: 0.5 });
      const valves = new THREE.Mesh(mb.join(), valveMat);
      valves.frustumCulled = false;
      add(valves, valveMat);
      tissue.valveMat = valveMat; tissue.valveInfo = valveInfo; tissue.mesh = valves;

      // the pacemaker: a small pale patch on the right atrium's roof
      const nodeMat = createTissueMaterial({ ...tissue.base, veins: 0, bump: 0.2, gloss: 100, spec: 1, rimK: 1.8, rim: 0xcfeaff, glowK: 1.3, glow: 0x9fd8ff, breath: 0, wave: undefined });
      const sw = tube.wall(SA.s * k / length, SA.th);
      add(instanceOnWall(lathe([[0.9, 0], [0.8, 0.25], [0.5, 0.45], [0.001, 0.55]], 12), nodeMat, [{ pos: sw.pos, n: sw.n, scale: [1.5, 1.2, 1.5], spin: 0, colour: [0.75, 0.9, 1] }]), nodeMat);
      tissue.sa = tube.wall(SA.s * k / length, SA.th).pos;
      tissue.avn = tube.wall(AVN.s * k / length, AVN.th).pos;
    },

    extras({ tissue, group }) {
      let pivot = null, rideS = -99, last = 0;
      const amt = [0, 0, 0, 0];
      return {
        tick(time, _generic, materials = []) {
          const bp = heartPulse(time), vo = valveOpen(time), ct = contraction(time);
          for (const m of materials) m.uniforms.uPulse.value = 0.15 + 0.85 * bp;            // the whole scene glows a little brighter on each beat
          for (const v of tissue.valveInfo) {
            const base = v.kind === 'av' ? vo.av : vo.sl;
            const d = Math.abs(rideS - v.s), near = 1 - smooth(1.5, 4.5, d);                // the flaps swing wide as the ship comes through
            amt[v.group] = Math.max(base, near);
          }
          tissue.valveMat.userData.setAmounts(amt);
          const sp = spark(time), wm = tissue.wallMat;
          if (wm?.userData.setSpark) { wm.userData.setSpark(0, tissue.sa, sp.sa); wm.userData.setSpark(1, tissue.avn, sp.av); }
          // The heart's squeeze: the walls close in a little on each contraction, about the ship, so the whole scene seems to throb.
          if (pivot) {
            const s = 1 - 0.028 * ct.ventricles - 0.016 * ct.atria + 0.006 * bp;
            group.scale.setScalar(s);
            group.position.set(pivot[0] * (1 - s), pivot[1] * (1 - s), pivot[2] * (1 - s));
          }
          last = time;
        },
        ride(t, pos) { rideS = sOf(t); pivot = pos; },
        dock() {},
      };
    },

    makeMotes({ frames, n, rand, tissue }) {
      const spread = (count, opts = {}) => {
        const { tRange = [0, 1], kRange = [0.05, 0.92], inward = false } = opts, out = [];
        for (let i = 0; i < Math.round(count); i++) {
          const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * TAU, kk = kRange[0] + (kRange[1] - kRange[0]) * Math.sqrt(rand());
          const f = frames.at(t), o = [0, 1, 2].map((a) => f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)), r = radius(t, th) * kk;
          out.push({ pos: [0, 1, 2].map((a) => f.pos[a] + o[a] * r), dir: inward ? o.map((v) => -v) : f.dir });
        }
        return out;
      };
      const lungT = [LUNG[0] * k / length, LUNG[1] * k / length];
      return [
        createMotes({ spots: spread(n * 0.5), size: 0.08, colour: 0xffd0b0, flow: 2, cycle: 9, fogDen: FOG_DEN, seed: 31 }),
        createMotes({ spots: spread(n * 0.5, { tRange: lungT, kRange: [0.6, 0.97], inward: true }), size: 0.12, colour: 0xa8e8ff, flow: 0.7, cycle: 2.6, fogDen: FOG_DEN, seed: 32 }),   // oxygen coming in from the air sacs
        createMotes({ spots: spread(n * 0.25, { tRange: lungT, kRange: [0.3, 0.9] }), size: 0.09, colour: 0xc8a8ff, flow: 1.2, cycle: 4, fogDen: FOG_DEN, seed: 33 }),
      ];
    },
  };
}
