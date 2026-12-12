// How the brain looks, ridden from between the cells: a wide, dim, indigo space with a forest of glowing neurons (cell bodies lit from
// within, branching dendrites, an axon stub), star-shaped astrocytes, small restless microglia, then a bundle of myelinated axons
// (white sheaths with golden bare gaps, the nodes of Ranvier) whose signal leaps from gap to gap, then a synapse the ship
// stops in (a sending bouton with its window, vesicles, a receiving spine head with receptors, transmitter crossing the gap), and
// further on a second synapse that is strengthened as you watch. Cool blue and violet with gold electricity, so it is nothing like the
// warm red worlds before it. Layout numbers (s along the path) match the landmarks in core/worlds/brain.js.
// Same shape as look-heart.js: radius(t, th), colour(t, th, out), style, dress, extras, makeMotes. Everything is instanced or merged,
// one fresnel/emissive pass, no lights; what moves is worked out on the graphics chip from the clock.
import * as THREE from 'three';
import { curve, smooth, gauss } from './tissue.js';
import { createMotes } from './motes.js';
import { neuronGeometry, astrocyteGeometry, microgliaGeometry, debrisGeometry, createCellMaterial, instanceCells, axonGeometry, createAxonMaterial, synapseGeometry, createSynapseMaterial } from './neuro.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;
export const BRAIN_FOG = 0x080520, BRAIN_FOG_DEN = 0.03;
export const BRAIN_WALL = { deep: 0x3a2a86, soft: 0x5a48b0, gold: 0xb89a60 };
const L0 = 353; // the path length the landmarks were laid out for

// The two synapses and the signal watch, in s (metres along the path)
export const SYN1 = { s: 253, axis: 'right', scale: 1.6 };   // 9 ahead of the step-out stop, so the ship docks looking into the gap
export const SYN2 = { s: 312, axis: 'up', scale: 1.6 };
export const AXON_WATCH = { s: 173, th: Math.PI / 2 };
const RADIUS = [[0, 13], [22, 17], [60, 19], [120, 19], [170, 17], [205, 15], [244, 13.5], [262, 15], [300, 14.5], [310, 13.5], [330, 16], [353, 17]];

export function brainLook(world, frames, length) {
  const k = length / L0;
  const prof = curve(RADIUS.map(([s, r]) => [s * k / length, r]));
  const sOf = (t) => t * length / k;
  const tOf = (s) => s * k / length;
  const radius = (t, th) => {
    const s = sOf(t);
    let r = prof(t);
    r *= 1 + 0.09 * Math.sin(2 * th + s * 0.045) + 0.05 * Math.sin(3 * th - s * 0.08);   // a lumpy, soft-edged space
    return r;
  };
  const C = { deep: col(BRAIN_WALL.deep), soft: col(BRAIN_WALL.soft), gold: col(BRAIN_WALL.gold) };
  const colour = (t, th, out) => {
    const s = sOf(t);
    mixInto(out, C.deep, C.soft, 0.5 + 0.5 * Math.sin(th * 3 + s * 0.06));
    towards(out, C.gold, 0.12 * Math.max(0, Math.sin(th * 5 - s * 0.11)) ** 3);
    return out;
  };
  // The path's frame at s, and a point in the open space around it: (th) round the tube, (kk) the share of the way out to the wall.
  const around = (t, th, kk) => { const f = frames.at(t), r = radius(t, th) * kk; return { f, p: [0, 1, 2].map((a) => f.pos[a] + (f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)) * r) }; };

  return {
    radius, colour,
    meanRadius: (t) => prof(t),
    density: { high: { spacing: 1.2, sides: 48 }, low: { spacing: 1.5, sides: 36 }, pi: { spacing: 2.0, sides: 26 } },
    style: { fog: BRAIN_FOG, fogDen: BRAIN_FOG_DEN, rim: 0x7a8cff, glow: 0xb070ff, veinCol: 0x5a3ac0, glowK: 0.95, rimK: 0.7, bump: 0.1, gloss: 40, spec: 0.35, lit: 0.46, breath: 0.02, veins: 0.3 },
    waveAt: () => -9,

    dress({ tube, add, tier, rand, tissue }) {
      const Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), d = new THREE.Vector3();
      const aim = (dir, jitter) => {
        d.set(dir[0] + (rand() - 0.5) * jitter, dir[1] + (rand() - 0.5) * jitter, dir[2] + (rand() - 0.5) * jitter).normalize();
        q.setFromUnitVectors(Z, d);
        roll.setFromAxisAngle(Z, rand() * TAU);
        return q.clone().multiply(roll);
      };
      // cells keep clear of the ship's lane, so the camera never sits inside one
      const spot = (tr, kr = [0.4, 0.94], lane = 6.5) => {
        for (let tries = 0; tries < 20; tries++) {
          const t = tr[0] + rand() * (tr[1] - tr[0]), th = rand() * TAU, kk = kr[0] + (kr[1] - kr[0]) * Math.sqrt(rand());
          const { f, p } = around(t, th, kk);
          if (Math.hypot(p[0] - f.pos[0], p[1] - f.pos[1], p[2] - f.pos[2]) >= lane) return { t, th, f, p };
        }
        const { f, p } = around(tr[0], 0, 0.9);
        return { t: tr[0], th: 0, f, p };
      };
      const scale = (lo, hi) => lo + (hi - lo) * rand();
      const sharedStyle = { fog: BRAIN_FOG, fogDen: BRAIN_FOG_DEN };

      // ── neurons: a forest of them at the start, thinning out, a few more around the second synapse ──
      const nCount = { high: 20, low: 28, pi: 16 }[tier], variants = { high: 3, low: 2, pi: 2 }[tier], chunks = { high: 3, low: 2, pi: 2 }[tier];
      const depth = { high: 3, low: 2, pi: 2 }[tier], sides = tier === 'pi' ? 4 : 5;   // (a high-tier neuron is about 5000 triangles, a low one 1500, a pi one 1100)
      const neuronMat = createCellMaterial({ ...sharedStyle, rim: 0x8aa0ff, glow: 0xd070ff, sig: 0xffd878, glowK: 1.15, sweep: 1, wiggle: 1, breath: 0.03, maxD: 9, base: 0.2 });
      const spotsByVar = Array.from({ length: variants }, () => []);
      const placeNeurons = (n, tr, kr) => {
        for (let i = 0; i < n; i++) {
          const sp = spot(tr, kr, 8.5), dir = sp.f.dir, sc = scale(1.3, 2.1);
          const warm = rand();
          spotsByVar[i % variants].push({ pos: sp.p, scale: sc, quat: aim(dir, 1.3), key: sp.t, colour: [0.85 + 0.25 * warm, 0.85 + 0.1 * warm, 1] });
        }
      };
      placeNeurons(Math.round(nCount * 0.72), [0.0, 0.42], [0.45, 0.95]);
      placeNeurons(Math.round(nCount * 0.16), [0.42, 0.66], [0.6, 0.95]);
      placeNeurons(Math.round(nCount * 0.12), [0.78, 1.0], [0.55, 0.95]);
      spotsByVar.forEach((spots, i) => {
        const geo = neuronGeometry(11 + i * 7, { depth, sides, seg: tier === 'pi' ? 9 : 12, spines: false });
        instanceCells(geo, neuronMat, spots, { chunks }).forEach((m) => add(m, neuronMat));
      });
      tissue.neuronMat = neuronMat;

      // ── glia: astrocytes (gold stars), microglia (cool, restless) and the debris they tidy ──
      const astroMat = createCellMaterial({ ...sharedStyle, rim: 0xffd890, glow: 0xffb860, sig: 0xffe0a0, glowK: 0.5, sweep: 0, wiggle: 0.5, breath: 0.02, base: 0.28 });
      const microMat = createCellMaterial({ ...sharedStyle, rim: 0x90f0ff, glow: 0x60d8ff, sig: 0xc0ffff, glowK: 0.9, sweep: 0, wiggle: 3.2, breath: 0.05, base: 0.3 });
      const aCount = { high: 9, low: 7, pi: 4 }[tier], mCount = { high: 12, low: 8, pi: 5 }[tier];
      const astros = [], micros = [], debris = [];
      for (let i = 0; i < aCount; i++) { const sp = spot([0.0, 0.62], [0.55, 0.95], 6); astros.push({ pos: sp.p, scale: scale(1.4, 2.2), quat: aim(sp.f.dir, 6), key: sp.t, colour: [1, 0.95 + 0.05 * rand(), 0.9] }); }
      for (let i = 0; i < mCount; i++) { const sp = spot([0.06, 0.6], [0.35, 0.9], 5); micros.push({ pos: sp.p, scale: scale(1.2, 2.0), quat: aim(sp.f.dir, 6), key: sp.t }); if (i % 2 === 0) for (let j = 0; j < 2; j++) debris.push({ pos: sp.p.map((v) => v + (rand() - 0.5) * 3.2), scale: scale(0.6, 1.4), quat: aim([rand() - 0.5, rand() - 0.5, rand() - 0.5], 2), key: sp.t }); }
      instanceCells(astrocyteGeometry(5, { sides: tier === 'pi' ? 4 : 5, seg: 8 }), astroMat, astros, { chunks: 2 }).forEach((m) => add(m, astroMat));
      instanceCells(microgliaGeometry(7, { sides: 4, seg: 7 }), microMat, micros, { chunks: 2 }).forEach((m) => add(m, microMat));
      if (tier !== 'pi') instanceCells(debrisGeometry(), microMat, debris, { chunks: 1 }).forEach((m) => add(m, microMat));

      // ── myelinated axons: a bundle running along the path, one of them (the hero) close to the signal watch ──
      const cables = [];
      const nCab = { high: 9, low: 7, pi: 5 }[tier];
      const cable = (a0, kk0, t0, t1, r, phase, speed, wob) => {
        const pts = [];
        for (let i = 0; i <= 14; i++) {
          const t = t0 + (t1 - t0) * (i / 14), th = a0 + wob * Math.sin(i * 0.7 + a0 * 3), kj = kk0 + 0.06 * Math.sin(i * 0.5 + a0);
          pts.push(around(t, th, kj).p);
        }
        cables.push({ pts, r, phase, speed });
      };
      const heroT = tOf(AXON_WATCH.s);
      cable(AXON_WATCH.th, 0.5, heroT - 0.085, heroT + 0.085, 0.8, 0, 1.5, 0.05);   // the hero: a short run, so its signal passes by often
      for (let i = 0; i < nCab; i++) {
        const a0 = rand() * TAU, kk = 0.55 + 0.35 * rand();
        const ok = Math.abs(((a0 - AXON_WATCH.th + Math.PI) % TAU + TAU) % TAU - Math.PI) > 0.5 || kk > 0.62;
        cable(a0, ok ? kk : 0.8, tOf(100 + rand() * 12), tOf(206 - rand() * 12), 0.42 + 0.3 * rand(), rand() * 14, 0.7 + 0.8 * rand(), 0.35);
      }
      const axonMat = createAxonMaterial({ fog: BRAIN_FOG, fogDen: BRAIN_FOG_DEN, hop: 6.5 });
      const axons = new THREE.Mesh(axonGeometry(cables, { hop: 6.5, step: 0.7, sides: tier === 'pi' ? 5 : 7 }), axonMat);
      axons.frustumCulled = false;
      add(axons, axonMat);
      tissue.axonMat = axonMat;

      // the far end of the space: a dark wall of tissue closes it, so the open end never shows the empty background
      const endF = frames.at(1), endDir = new THREE.Vector3(...endF.dir).normalize();
      const cap = new THREE.Mesh(new THREE.CircleGeometry(70, 24), new THREE.MeshBasicMaterial({ color: BRAIN_FOG, fog: false, side: THREE.DoubleSide }));
      cap.position.set(endF.pos[0] + endDir.x * 3, endF.pos[1] + endDir.y * 3, endF.pos[2] + endDir.z * 3);
      cap.quaternion.setFromUnitVectors(Z, endDir);
      cap.frustumCulled = false;
      add(cap);

      // ── the two synapses ──
      const synGeo = synapseGeometry({ cleft: 6.2, seed: 4, detail: tier === 'pi' ? 0 : 1, vesicles: tier === 'pi' ? 10 : 16, receptors: tier === 'pi' ? 10 : 16 });
      tissue.synapses = [SYN1, SYN2].map((sd, i) => {
        const mat = createSynapseMaterial({ fog: BRAIN_FOG, fogDen: BRAIN_FOG_DEN, grow: i === 0 ? 1 : 0 });
        const mesh = new THREE.Mesh(synGeo, mat);
        const t = tOf(sd.s), f = frames.at(t);
        const zx = new THREE.Vector3(...f.dir).normalize();
        const xx = new THREE.Vector3(...(sd.axis === 'up' ? f.up : f.right)).normalize();
        xx.addScaledVector(zx, -xx.dot(zx)).normalize();
        const yy = new THREE.Vector3().crossVectors(zx, xx);
        mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, zx));
        mesh.position.set(...f.pos);
        mesh.scale.setScalar(sd.scale ?? 1);
        mesh.frustumCulled = false;
        add(mesh, mat);
        return { ...sd, t, mat, mesh, x: xx.toArray(), y: yy.toArray(), z: zx.toArray(), pos: [...f.pos], learning: i === 1 };
      });
    },

    extras({ tissue }) {
      let rideT = -1, dockedAxon = false, last = 0, glow = 1;
      const syn = tissue.synapses;
      return {
        tick(time) {
          const dt = Math.min(0.1, Math.abs(time - last)); last = time;
          tissue.axonMat.uniforms.uPhase.value = time * 0.9;
          glow += ((dockedAxon ? 1.7 : 1) - glow) * (1 - Math.exp(-dt * 1.5));
          tissue.axonMat.uniforms.uGlow.value = glow;
          // The synapses fire about every five seconds: the sending side flares, the transmitter crosses, the receiving side and its receptors
          // flare a moment later.
          syn.forEach((sy, i) => {
            const ph = ((time + i * 2.1) % 5) / 5;
            const pre = smooth(0, 0.04, ph) * (1 - smooth(0.06, 0.3, ph));
            const post = smooth(0.2, 0.3, ph) * (1 - smooth(0.34, 0.7, ph));
            const rec = smooth(0.28, 0.36, ph) * (1 - smooth(0.4, 0.8, ph));
            sy.mat.uniforms.uFlash.value.set(pre, post, rec);
            sy.mat.uniforms.uTime.value = time;
            if (sy.learning) { // a connection that gets used grows: more receptors light, the head swells, over about 14 seconds, then it starts again
              const g = smooth(0.1, 0.9, ((time % 16) / 16) * 1.12);
              sy.mat.uniforms.uGrow.value = g;
            }
          });
        },
        ride(t) { rideT = t; },
        dock(stopId) { dockedAxon = stopId === 'axon-watch'; },
      };
    },

    makeMotes({ frames, n, rand, tissue }) {
      const spread = (count, opts = {}) => {
        const { tRange = [0, 1], kRange = [0.1, 0.95], dir = null } = opts, out = [];
        for (let i = 0; i < Math.round(count); i++) {
          const t = tRange[0] + rand() * (tRange[1] - tRange[0]), th = rand() * TAU, kk = kRange[0] + (kRange[1] - kRange[0]) * Math.sqrt(rand());
          const { f, p } = around(t, th, kk);
          out.push({ pos: p, dir: dir ? dir(f) : f.dir });
        }
        return out;
      };
      const out = [
        createMotes({ spots: spread(n * 0.45), size: 0.1, colour: 0xa8b8ff, flow: 0.9, cycle: 7, fogDen: BRAIN_FOG_DEN, seed: 41 }),       // ions and dust in the fluid between cells
        createMotes({ spots: spread(n * 0.22), size: 0.12, colour: 0xffd878, flow: 0.5, cycle: 5, fogDen: BRAIN_FOG_DEN, seed: 42 }),      // fireflies of gold, the electricity
        createMotes({ spots: spread(n * 0.15, { tRange: [0.1, 0.45], kRange: [0.5, 0.95] }), size: 0.1, colour: 0xe090ff, flow: 0.6, cycle: 4, fogDen: BRAIN_FOG_DEN, seed: 43 }),
      ];
      // neurotransmitter crossing each synapse's gap: from the sending bouton to the receiving head, over and over
      for (const sy of tissue.synapses) {
        const spots = [];
        const nT = Math.max(10, Math.round(n * 0.05));
        for (let i = 0; i < nT; i++) {
          const a = rand() * TAU, rr = Math.sqrt(rand()) * 3.4, y = Math.cos(a) * rr, z = Math.sin(a) * rr;
          const pos = [0, 1, 2].map((q) => sy.pos[q] + sy.y[q] * y + sy.z[q] * z);
          spots.push({ pos, dir: sy.x.map((v) => v * 1.0) });
        }
        out.push(createMotes({ spots, size: 0.2, colour: 0xffe28a, flow: 1.0, cycle: 9.0, fogDen: BRAIN_FOG_DEN, seed: 44 }));
      }
      return out;
    },
  };
}

export { gauss };
