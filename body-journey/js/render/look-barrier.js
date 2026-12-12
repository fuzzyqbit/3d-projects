// How the blood-brain barrier looks: a narrow capillary lined with endothelial cells packed edge to edge (a mosaic of cells with
// glowing seams where the tight junctions are), red cells squeezing through in single file, glucose carriers studded in the wall, then
// astrocyte end-feet laid like gold plates on the vessel, a pericyte, and the wall opening out between the feet into the brain. While you
// watch, oxygen slips through the wall, sugar goes in through its carriers, and bacteria and toxins bounce off the seams.
// Layout numbers (s along the path) match core/worlds/barrier.js. Same shape as look-heart.js.
import * as THREE from 'three';
import { curve, smooth, gauss, createRng, createTissueMaterial, instanceOnWall, lathe } from './tissue.js';
import { createMotes } from './motes.js';
import { bloodCrowd } from './blood-cells.js';
import { BRAIN_FOG, BRAIN_WALL } from './look-brain.js';

const col = (hex) => new THREE.Color(hex);
const mixInto = (out, a, b, k) => { out[0] = a.r + (b.r - a.r) * k; out[1] = a.g + (b.g - a.g) * k; out[2] = a.b + (b.b - a.b) * k; return out; };
const towards = (out, c, k) => { out[0] += (c.r - out[0]) * k; out[1] += (c.g - out[1]) * k; out[2] += (c.b - out[2]) * k; };
const TAU = Math.PI * 2;
const FOG = 0x0e0620, FOG_DEN = 0.05;
const L0 = 119.5;
const RADIUS = [[0, 3.2], [12, 2.9], [30, 2.5], [48, 2.3], [60, 2.6], [72, 3.3], [82, 4.5], [92, 7.4], [104, 10.5], [119.5, 12.8]];
const PLATES = [54, 94];       // astrocyte feet cover the wall from here to here
const PERICYTES = [[72, 1.0], [86, -2.2]];

let cachedMosaic = null;
/** A tileable texture of cells packed edge to edge: red = domed cell with a groove at the edge, green = the seam (a thin bright line), blue = a different tone per cell with a nucleus lump. */
export function makeMosaicTexture(size = 256, seed = 17, cols = 4, rows = 3) {
  if (cachedMosaic?.size === size) return cachedMosaic.tex;
  const rand = createRng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  const pts = Array.from({ length: cols * rows }, (_, i) => [((i % cols) + 0.2 + rand() * 0.6) / cols, (Math.floor(i / cols) + 0.2 + rand() * 0.6) / rows, rand()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let f1 = 9, f2 = 9, id = 0, px1 = 0, py1 = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = Math.floor(u * cols) + dx, cy = Math.floor(v * rows) + dy, wx = ((cx % cols) + cols) % cols, wy = ((cy % rows) + rows) % rows, p = pts[wy * cols + wx];
      const ppx = p[0] + (cx - wx) / cols, ppy = p[1] + (cy - wy) / rows;
      const dd = Math.hypot((u - ppx) * cols, (v - ppy) * rows);
      if (dd < f1) { f2 = f1; f1 = dd; id = p[2]; px1 = (u - ppx) * cols; py1 = (v - ppy) * rows; } else if (dd < f2) f2 = dd;
    }
    const edge = f2 - f1, dome = Math.max(0, 1 - f1 * f1 * 0.9), seam = 1 - smooth(0.0, 0.1, edge);
    const nuc = Math.exp(-((px1 * px1) / 0.07 + (py1 * py1) / 0.04));
    const i = (y * size + x) * 4;
    d[i] = (dome * smooth(0, 0.22, edge) * 0.85 + nuc * 0.15) * 255; d[i + 1] = seam * 255; d[i + 2] = (0.35 + 0.4 * id + 0.25 * nuc) * 255; d[i + 3] = 255;
  }
  for (let pass = 0; pass < 3; pass++) { // blur the relief a little so the dome is smooth
    const src = Uint8ClampedArray.from(d);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += src[(((y + dy + size) % size) * size + ((x + dx + size) % size)) * 4];
      d[(y * size + x) * 4] = sum / 9;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedMosaic = { size, tex };
  return tex;
}

export function barrierLook(world, frames, length) {
  const k = length / L0;
  const prof = curve(RADIUS.map(([s, r]) => [s * k / length, r]));
  const sOf = (t) => t * length / k;
  const radius = (t, th) => {
    const s = sOf(t);
    let r = prof(t);
    r *= 1 + 0.04 * Math.sin(2 * th + s * 0.3) + 0.03 * Math.sin(3 * th - s * 0.5);
    for (const [ps, pth] of PERICYTES) r *= 1 - 0.1 * gauss(s - ps, 2.6) * gauss(Math.atan2(Math.sin(th - pth), Math.cos(th - pth)), 0.6);   // a pericyte presses a dimple in
    return r;
  };
  const C = { endo: col(0xd8a4d0), endoDark: col(0xa878c0), feet: col(0xe8c070), brain: col(BRAIN_WALL.deep), brain2: col(BRAIN_WALL.soft) };
  const colour = (t, th, out) => {
    const s = sOf(t);
    mixInto(out, C.endo, C.endoDark, 0.5 + 0.5 * Math.sin(th * 4 + s * 0.4));
    towards(out, C.feet, smooth(PLATES[0], PLATES[0] + 8, s) * 0.28);
    towards(out, C.brain, smooth(86, 108, s) * 0.9);
    towards(out, C.brain2, smooth(86, 119, s) * 0.2 * (0.5 + 0.5 * Math.sin(th * 3)));
    return out;
  };
  const wallPos = (tube, s, th) => tube.wall(s * k / length, th);
  return {
    radius, colour,
    meanRadius: (t) => prof(t),
    style: { fog: FOG, fogDen: FOG_DEN, rim: 0xc8b0ff, glow: 0xa090ff, veinCol: 0xffd070, veins: 0.85, glowK: 0.8, rimK: 0.75, bump: 0.22, gloss: 70, spec: 0.7, lit: 0.62, breath: 0.015 },
    waveAt: () => -9,
    wallMaterial: (style) => createTissueMaterial({ ...style, tex: makeMosaicTexture(style.tex?.image?.width >= 512 ? 512 : 256) }),

    dress({ tube, add, tier, rand, tissue }) {
      // red cells: single file through the narrow part
      const counts = { high: { rbc: 120, wbc: 0, platelet: 14 }, low: { rbc: 80, wbc: 0, platelet: 8 }, pi: { rbc: 46, wbc: 0, platelet: 4 } }[tier];
      const crowd = bloodCrowd({ frames, length, radiusAt: radius, rand, tier, counts, ox: () => 0.75, squeezeAt: (t) => 1 - smooth(0.3, 0.6, t), flow: 2.0, cycle: 8, fog: FOG, fogDen: FOG_DEN, refArea: 8, tRange: [0, 0.72], keepOut: 0.15 });
      crowd.meshes.forEach((m) => add(m, m.material));

      // glucose carriers: gold collars in the wall, each with a dark pore
      const gluMat = createTissueMaterial({ ...tissue.base, tex: tissue.base.tex, veins: 0, bump: 0.2, gloss: 100, spec: 1, rimK: 1.6, rim: 0xfff0b8, glowK: 1.5, glow: 0xffd070, breath: 0, wave: undefined });
      const glu = [];
      const nG = { high: 16, low: 12, pi: 8 }[tier];
      tissue.carriers = [];
      for (let i = 0; i < nG; i++) {
        const s = 8 + (i / nG) * 50 + rand() * 2, th = rand() * TAU, w = wallPos(tube, s, th);
        glu.push({ pos: w.pos, n: w.n, scale: 0.9 + 0.3 * rand(), spin: rand() * TAU, colour: [1, 0.86, 0.5] });
        tissue.carriers.push(w);
      }
      add(instanceOnWall(lathe([[0.62, 0], [0.5, 0.16], [0.36, 0.2], [0.2, 0.06], [0.14, -0.3], [0.001, -0.35]], 10), gluMat, glu), gluMat);

      // astrocyte end-feet: gold plates pressed against the vessel, with small gaps between, widening to the opening
      const footMat = createTissueMaterial({ ...tissue.base, veins: 0.15, bump: 0.18, gloss: 80, spec: 0.8, rimK: 1.0, rim: 0xffd890, glowK: 0.9, glow: 0xffa040, breath: 0, wave: undefined });
      const plates = [];
      const rows = tier === 'pi' ? 9 : 14;
      for (let r = 0; r < rows; r++) {
        const s = PLATES[0] + (r + 0.5) * ((PLATES[1] - PLATES[0]) / rows), rr = radius(s * k / length, 0), n = Math.max(4, Math.round(TAU * rr / 3.1));
        for (let j = 0; j < n; j++) {
          if (rand() < 0.3 + 0.3 * smooth(80, 94, s)) continue;                     // gaps: more of them toward the opening
          const th = (j + 0.5 + (r % 2) * 0.5) / n * TAU + (rand() - 0.5) * 0.1, w = wallPos(tube, s + (rand() - 0.5) * 0.5, th);
          const sc = Math.min(1.7, rr * 0.34) * (0.85 + 0.3 * rand());
          plates.push({ pos: w.pos.map((p, q) => p + w.n[q] * 0.02), n: w.n, scale: [sc, 0.55 + 0.3 * rand(), sc * 0.85], spin: rand() * TAU, colour: [0.95, 0.6 + 0.12 * rand(), 0.2 + 0.1 * rand()] });
        }
      }
      add(instanceOnWall(lathe([[1.0, 0], [0.96, 0.14], [0.8, 0.26], [0.4, 0.32], [0.001, 0.34]], 12), footMat, plates), footMat);

      // pericytes: lumpy cells clinging to the vessel, each with a dark nucleus
      const periMat = createTissueMaterial({ ...tissue.base, veins: 0.2, bump: 0.3, gloss: 60, spec: 0.6, rimK: 1.3, rim: 0xe8c8ff, glowK: 0.9, glow: 0xb890ff, breath: 0, wave: undefined });
      const peri = PERICYTES.map(([s, th]) => { const w = wallPos(tube, s, th); return { pos: w.pos, n: w.n, scale: [2.6, 1.1, 1.7], spin: th, colour: [0.72, 0.58, 0.95] }; });
      add(instanceOnWall(lathe([[1.0, 0], [0.95, 0.2], [0.7, 0.5], [0.3, 0.65], [0.001, 0.68]], 12), periMat, peri), periMat);
    },

    extras({ tissue }) {
      return { tick() {}, ride() {}, dock() {} };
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
      const through = (f, o) => o.map((v) => v * 1);
      const tR = [18 / L0, 78 / L0];
      const out = [
        createMotes({ spots: spread(n * 0.35, { tRange: [0, 0.75] }), size: 0.07, colour: 0xffd8c0, flow: 1.6, cycle: 7, fogDen: FOG_DEN, seed: 61 }),                                              // plasma
        createMotes({ spots: spread(n * 0.2, { tRange: tR, kRange: [0.7, 0.97], dirOf: through }), size: 0.1, colour: 0xa8e8ff, flow: 0.7, cycle: 2.6, fogDen: FOG_DEN, seed: 62 }),                  // oxygen slipping through the wall
        createMotes({ spots: spread(n * 0.1, { tRange: tR, kRange: [0.55, 0.9], dirOf: through }), size: 0.18, colour: 0xb8ff70, flow: 0.8, cycle: 1.4, fogDen: FOG_DEN, seed: 63 }),               // toxins and bacteria, which bounce about at the seams
        createMotes({ spots: spread(n * 0.1, { tRange: [0.1, 0.5], kRange: [0.75, 0.97], dirOf: through }), size: 0.2, colour: 0xff7ac0, flow: 0.9, cycle: 1.1, fogDen: FOG_DEN, seed: 64 }),
        createMotes({ spots: spread(n * 0.4, { tRange: [0.7, 1], kRange: [0.1, 0.95] }), size: 0.1, colour: 0xa8b8ff, flow: 0.9, cycle: 7, fogDen: FOG_DEN, seed: 65 }),                           // the brain's fluid beyond
      ];
      // glucose: through the carriers, a gold speck at each
      const glu = [];
      for (const w of tissue.carriers ?? []) for (let i = 0; i < 3; i++) glu.push({ pos: w.pos.map((p, q) => p + w.n[q] * 0.1 * i), dir: w.n.map((v) => -v) });
      if (glu.length) out.push(createMotes({ spots: glu, size: 0.16, colour: 0xffd070, flow: 0.9, cycle: 2.4, fogDen: FOG_DEN, seed: 66 }));
      void BRAIN_FOG;
      return out;
    },
  };
}
