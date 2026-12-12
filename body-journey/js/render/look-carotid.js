// How the carotid artery looks: the climb from the aortic arch up the neck, past the carotid sinus (a bulge whose wall senses pressure),
// the point where the artery splits, the siphon (an S-bend at the base of the skull) and, at the top, the circle of Willis, a ring of
// arteries that shares blood around the brain, then smaller and smaller arterioles. Bright oxygen-rich red blood, thick elastic walls
// ribbed with elastin that swell with every heartbeat: a pulse wave runs up the wall once a beat. Layout numbers (s along the path)
// match the landmarks in core/worlds/carotid.js. Same shape as look-heart.js.
import * as THREE from 'three';
import { curve, smooth, gauss, createTissueMaterial, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { bloodCrowd } from './blood-cells.js';
import { beatPhase, pulse as heartPulse } from '../core/heartbeat.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;
const FOG = 0x2a0610, FOG_DEN = 0.04;
const L0 = 227;
const SINUS = 98, SPLIT = 127, WILLIS = 186;
const RADIUS = [[0, 6.4], [12, 7.2], [30, 7.4], [40, 6.2], [60, 5.6], [90, 5.8], [98, 5.9], [108, 5.6], [124, 5.4], [130, 5.0], [150, 4.7], [170, 4.8], [183, 5.0], [188, 4.5], [200, 3.7], [227, 3.0]];
// the openings in the wall: the arch's three branches, the split, the circle of Willis
const MOUTHS = [[6, 1.0, 1.0], [14, -1.35, 1.1], [22, 2.5, 0.9], [SPLIT, 2.3, 1.55], [WILLIS - 2, 0.0, 0.75], [WILLIS - 1, 1.3, 0.7], [WILLIS, 2.6, 0.75], [WILLIS + 1, 3.9, 0.7], [WILLIS + 2, 5.1, 0.75]];

export function carotidLook(world, frames, length) {
  const k = length / L0;
  const prof = curve(RADIUS.map(([s, r]) => [s * k / length, r]));
  const sOf = (t) => t * length / k;
  const radius = (t, th) => {
    const s = sOf(t);
    let r = prof(t);
    r *= 1 + 0.03 * Math.sin(s * 2.1) * (1 - smooth(120, 200, s));               // ribs of elastic tissue
    r *= 1 + 0.025 * Math.sin(2 * th + s * 0.12);
    r *= 1 + 0.16 * gauss(s - SINUS, 5) * (0.55 + 0.45 * Math.cos(th - 2.0));   // the sinus bulges on one side
    return r;
  };
  const C = { elastic: col(0xe8a07a), muscle: col(0xd0687a), small: col(0xe09aa0), band: col(0xffd8a0), dark: col(0x7a2038) };
  const colour = (t, th, out) => {
    const s = sOf(t);
    mixInto(out, C.elastic, C.muscle, smooth(30, 110, s));
    towards(out, C.small, smooth(170, 226, s) * 0.7);
    const band = Math.pow(0.5 + 0.5 * Math.sin(s * 2.1 + 0.4), 5);
    towards(out, C.band, band * 0.28 * (1 - smooth(120, 190, s)));
    towards(out, C.dark, 0.14 * (0.5 + 0.5 * Math.sin(th * 3 + s * 0.3)));
    return out;
  };
  return {
    radius, colour,
    meanRadius: (t) => prof(t),
    style: { fog: FOG, fogDen: FOG_DEN, rim: 0xff9a8c, glow: 0xff6a70, veinCol: 0x7a1030, glowK: 0.85, rimK: 0.75, bump: 0.1, gloss: 62, lit: 0.58, breath: 0.0, wave: { amp: -0.5, width: 0.035, from: 0 } },
    // the pulse wave: it enters at the bottom a moment after the heart squeezes and runs up the artery, then waits for the next beat
    waveAt: (time) => -0.1 + beatPhase(time) * 1.3,

    dress({ tube, add, tier, rand, tissue }) {
      const counts = { high: { rbc: 420, wbc: 4, platelet: 40 }, low: { rbc: 280, wbc: 3, platelet: 26 }, pi: { rbc: 130, wbc: 2, platelet: 12 } }[tier];
      const crowd = bloodCrowd({ frames, length, radiusAt: radius, rand, tier, counts, ox: () => 1, flow: 3.2, cycle: 10, fog: FOG, fogDen: FOG_DEN, refArea: 40, keepOut: 0.2 });
      crowd.meshes.forEach((m) => add(m, m.material));
      tissue.crowd = crowd;

      // openings into side arteries
      const mouthMat = createTissueMaterial({ ...tissue.base, veins: 0.2, bump: 0.2, gloss: 80, spec: 0.7, rimK: 1.4, rim: 0xffc8c0, glowK: 1.2, glow: 0xff8a7a, breath: 0, wave: undefined });
      const mouths = MOUTHS.map(([s, th, sc]) => ({ t: s * k / length, th, sc }));
      const spots = mouths.map((m) => { const w = tube.wall(m.t, m.th); return { pos: w.pos, n: w.n, scale: [m.sc * 1.3, m.sc, m.sc * 1.3], spin: m.th, colour: [0.6, 0.18, 0.24] }; });
      add(instanceOnWall(lathe([[1.5, 0], [1.2, 0.18], [0.95, 0.02], [0.6, -0.5], [0.26, -0.9], [0.001, -1.05]], 14), mouthMat, spots), mouthMat);
      tissue.mouths = mouths.map((m) => ({ ...m, wall: tube.wall(m.t, m.th) }));

      // the pressure sensors in the carotid sinus: small pale-gold knobs in the wall that glow with each pulse
      const sensorMat = createTissueMaterial({ ...tissue.base, veins: 0, bump: 0.2, gloss: 110, spec: 1, rimK: 1.6, rim: 0xfff0b8, glowK: 1.4, glow: 0xffd878, breath: 0, wave: undefined });
      const sens = [];
      const nS = { high: 9, low: 7, pi: 5 }[tier];
      for (let i = 0; i < nS; i++) {
        const w = tube.wall((SINUS - 5 + 10 * (i / nS) + rand()) * k / length, 2.0 + (rand() - 0.5) * 1.8 + (i % 2 ? 0.7 : -0.7));
        sens.push({ pos: w.pos, n: w.n, scale: 0.55 + 0.35 * rand(), spin: rand() * TAU, colour: [1, 0.9, 0.62] });
      }
      add(instanceOnWall(lathe([[0.6, 0], [0.52, 0.2], [0.3, 0.42], [0.001, 0.52]], 9), sensorMat, sens), sensorMat);
      tissue.sensorMat = sensorMat;
    },

    extras({ tissue }) {
      return {
        tick(time, _generic, materials = []) {
          const bp = heartPulse(time);
          for (const m of materials) m.uniforms.uPulse.value = 0.15 + 0.85 * bp;
          tissue.sensorMat.uniforms.uGlow.value = 0.5 + 1.3 * bp;
        },
        ride() {}, dock() {},
      };
    },

    makeMotes({ frames, n, rand, tissue }) {
      const spread = (count, { tRange = [0, 1], kRange = [0.05, 0.92], dirOf = null } = {}) => {
        const out = [];
        for (let i = 0; i < Math.round(count); i++) {
          const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * TAU, kk = kRange[0] + (kRange[1] - kRange[0]) * Math.sqrt(rand());
          const f = frames.at(t), o = [0, 1, 2].map((a) => f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)), r = radius(t, th) * kk;
          out.push({ pos: [0, 1, 2].map((a) => f.pos[a] + o[a] * r), dir: dirOf ? dirOf(f, o) : f.dir });
        }
        return out;
      };
      const out = [
        createMotes({ spots: spread(n * 0.5), size: 0.08, colour: 0xffd0b0, flow: 2.4, cycle: 9, fogDen: FOG_DEN, seed: 51 }),
        createMotes({ spots: spread(n * 0.2, { tRange: [0.7, 1], kRange: [0.55, 0.97], dirOf: (f, o) => o }), size: 0.1, colour: 0xa8e8ff, flow: 0.6, cycle: 2.2, fogDen: FOG_DEN, seed: 52 }),   // oxygen on its way out to the brain
      ];
      const plume = [];
      for (const m of tissue.mouths ?? []) {
        for (let i = 0; i < Math.max(5, Math.round(n * 0.02)); i++) {
          const d = m.wall.n.map((v, q) => v * (0.8 + rand() * 0.6) + frames.at(m.t).dir[q] * 0.9 + (rand() - 0.5) * 0.3);
          plume.push({ pos: m.wall.pos.map((p, q) => p + m.wall.n[q] * (0.3 + rand() * 1.5)), dir: d });
        }
      }
      if (plume.length) out.push(createMotes({ spots: plume, size: 0.12, colour: 0xffb8a0, flow: 1.6, cycle: 4, fogDen: FOG_DEN, seed: 53 }));
      return out;
    },
  };
}
