// The parts the guided inventions of the ancient workshops need (docs/data/parts.json entries with
// `research`): the Bronze Age smithy (hearth, charcoal, pot bellows, reed pipes, tuyere, crucible,
// metal, the two-piece stone mould, the axe), the Nile (nilometer stair, wall and cubit scale,
// cubit rod, haul track, water jar) and the Greek and Roman engineers (the Archimedes screw's core,
// blades, casing, hoops and treads; lewis tongs; millstones; the hopper).
import {
  box, slab, cyl, lathe, ring, torus, sphere, extrude, tubeAlong, alongX, alongZ, warp, helix, liquid, mover,
  v3, X, Y, Z, NX, NY, NZ, PI, TAU, AXIS_UP,
} from './build.js';
import { lengths, defaultLengths, parseLength, param, mid } from './parts-size.js';
import { liquidMaterial, emberMaterial } from './materials.js';
import { chk, msr, gap, clamp, band, peg } from './parts-mech.js';

// Volume of a turned profile ([r, y] bottom to top), in m3.
function turnedVolume(prof) {
  let v = 0;
  for (let i = 1; i < prof.length; i++) { const [ra, ya] = prof[i - 1], [rb, yb] = prof[i]; v += (PI / 3) * (yb - ya) * (ra * ra + ra * rb + rb * rb); }
  return v;
}
// An outer profile and its inner, offset inward by the wall, joined at the rim, for a turned pot.
function potShell(outer, wall, base) {
  const inner = outer.slice(1).map(([r, y]) => [Math.max(0, r - wall), y]).reverse();
  const top = outer[outer.length - 1];
  return [...outer, [top[0] - wall * 0.5, top[1] + wall * 0.35], ...inner.slice(0, -1), [0, outer[0][1] + base]];
}
// A seeded scatter, so lumps and stones fall the same way every time.
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
/** A rough lump: a box with its corners pushed about (charcoal, metal, stone). */
function lump(w, h, d, r, rough = 0.18) {
  return warp(box(w, h, d), (v) => { v.x *= 1 + (r() - 0.5) * rough; v.y *= 1 + (r() - 0.5) * rough; v.z *= 1 + (r() - 0.5) * rough; });
}
let fires = 0;
const glowSetter = (key) => (v, out) => {
  const m = emberMaterial(key);
  for (const mesh of out.meshes) if (mesh.material.userData?.family === 'ember' || mesh.material === m) { mesh.material = m; }
  m.emissiveIntensity = Math.max(0, v) * 3.2;
  m.emissive.setRGB(1, 0.55 + 0.25 * Math.min(1, v), 0.25 + 0.3 * Math.max(0, v - 0.6));
};

export const ANCIENT = {
  'hearth-pit': {
    size(def, P) {
      const across = param(P, 'diameter_m'), depth = param(P, 'depth_m'), rim = param(P, 'rimHeight_m');
      return { dims: { across, depth, lining: param(P, 'lining_m'), rim }, checks: [msr('across the pit', 'across', across), chk('pit depth plus rim', 'y', depth + rim)], how: `params: ${across} m across (30-40 cm), ${depth} m deep, rim ${rim} m; the floor round it is part of the room` };
    },
    build(S, k, { s }) {
      const { across, depth, lining, rim } = S.dims, R = across / 2, H = depth + rim, y0 = -H / 2, floor = y0 + depth;
      // The clay lining of the pit, sooty and glazed inside, and the trodden floor round its mouth.
      const outer = [[0, y0], [R * 0.6, y0 + 0.004], [R * 0.92, y0 + depth * 0.35], [R + lining, floor]];
      const inner = [[R, floor], [R - lining * 0.3, floor - 0.01], [R * 0.9, y0 + depth * 0.35 + lining], [R * 0.55, y0 + lining * 1.4], [0, y0 + lining]];
      k.add('claySooty', lathe([...outer, ...inner], 32));
      k.add('earthTrack', lathe([[R + lining, floor], [R + 0.15, floor - 0.004], [R + 0.15, floor - 0.02], [R + lining, floor - 0.02]], 32));
      // The low rim, with one gap for the nozzle at +x.
      const gapA = 0.5, rr = R + 0.022;
      const rimProf = [[rr - 0.028, floor], [rr - 0.026, floor + rim * 0.7], [rr - 0.012, floor + rim], [rr + 0.012, floor + rim * 0.92], [rr + 0.03, floor + rim * 0.3], [rr + 0.034, floor]];
      // Lathe angles run from +z toward +x, so the gap is centred on PI / 2.
      // A lumpy hand-made rim, sunk to the floor in one place for the nozzle (at +x).
      k.add('clayBuff', warp(lathe(rimProf, 48), (v) => {
        const a = Math.atan2(v.x, v.z), f = 0.006 * Math.sin(a * 7) + 0.004 * Math.sin(a * 13 + 1) + 0.003 * Math.sin(a * 29);
        v.x += Math.sin(a) * f; v.z += Math.cos(a) * f;
        const d = Math.abs(((a - PI / 2 + PI) % TAU + TAU) % TAU - PI), sink = Math.max(0, 1 - d / (gapA * 0.7));
        if (v.y > floor + 0.002) v.y = floor + 0.002 + (v.y - floor - 0.002) * (1 - 0.92 * sink * sink * (3 - 2 * sink)) + 0.006 * Math.sin(a * 5 + 2) * (1 - sink);
      }));
      s('socket', 'nozzle', v3(rr, floor + 0.035, 0), NX, { type: 'socket', note: 'the tuyere lies in the rim gap' });
      s('rest-on', 'bed', v3(0, y0 + lining, 0), Y, { type: 'top' });
      return { measures: { across } };
    },
  },
  charcoal: {
    size(def, P) { const l = param(P, 'lump_m'); return { dims: { lump: l, kg: param(P, 'chargePerMelt_kg') }, checks: [msr('lump size', 'lump', l)], how: `lumps of ${l} m (2-5 cm), a charge of ${param(P, 'chargePerMelt_kg')} kg heaped to fill the hearth` }; },
    build(S, k, { s }) {
      const r = rng(77), lumps = [];
      // About 4 kg of lumps at 0.25 t/m3 bulk (est): a heap a hand high filling a 35 cm pit.
      for (let i = 0; i < 52; i++) {
        const a = r() * TAU, rr = Math.sqrt(r()) * 0.15, h = Math.max(0, 0.11 * (1 - (rr / 0.16) ** 2));
        const L = S.dims.lump * (0.6 + r() * 0.8);
        lumps.push(L);
        k.add('ember', warp(slab(L * 1.3, L * 0.8, L, L * 0.12), (v) => { v.x *= 1 + (Math.sin(v.y * 140 + i) * 0.12); v.y *= 1 + Math.sin(v.z * 120 + i * 2) * 0.15; }), { at: [Math.cos(a) * rr, -0.05 + h * r(), Math.sin(a) * rr], rot: [r() * 3, r() * 3, r() * 3] });
      }
      s('rest-on', 'heap', v3(0, -0.06, 0), NY, { type: 'base' });
      return { measures: { lump: lumps.reduce((a, b) => a + b, 0) / lumps.length }, setGlow: glowSetter(`charcoal-${++fires}`) };
    },
  },
  'pot-bellows': {
    size(def, P) { const d = param(P, 'diameter_m'); return { dims: { d }, checks: [msr('across the rim', 'across', d)], how: `params diameter_m ${JSON.stringify(def.params?.diameter_m)} (30-40 cm), across its rim` }; },
    build(S, k, { s, opts }) {
      const R = S.dims.d / 2, H = R * 1.0, y0 = -H / 2, wall = 0.012;
      // A fired clay bowl, wide flat rim with a groove under it for the cord, a spout low on one side.
      const outer = [[0, y0], [R * 0.45, y0], [R * 0.62, y0 + H * 0.12], [R * 0.86, y0 + H * 0.55], [R * 0.9, y0 + H * 0.78], [R * 0.88, y0 + H * 0.84], [R * 0.95, y0 + H * 0.88], [R, y0 + H * 0.94], [R, H / 2]];
      k.add('clayBuff', lathe(potShell(outer, wall, 0.016), 36));
      const sp = [[0.022, 0], [0.028, 0.005], [0.026, 0.09], [0.022, 0.1], [0.014, 0.1], [0.014, 0.0]];
      k.add('claySooty', alongX(lathe(sp, 14)), { at: [R * 0.66, y0 + H * 0.2, 0], rot: [0, 0, -0.1] });
      s('lashing', 'rim', v3(0, H / 2, 0), Y, { type: 'lashing', radius: R });
      s('socket', 'spout', v3(R * 0.66 + 0.1, y0 + H * 0.2 - 0.01, 0), X, { type: 'socket', bore: 0.028 });
      const out = { measures: { across: S.dims.d } };
      if (opts.withLeather) {
        k.group('moving', [0, H / 2, 0]);
        const lm = leatherDome(k, R + 0.012, 0.125, H / 2, 'moving');
        out.move = (g) => lm(g.moving);
      }
      return out;
    },
  },
  'bellows-leather': {
    size(def, P) { const rise = param(P, 'rise_m'); return { dims: { rise, R: 0.35 / 2 + 0.012 }, checks: [msr('how far it rises', 'rise', rise)], how: `params rise_m ${JSON.stringify(def.params?.rise_m)} (10-15 cm, est); sized to cover the catalogue pot's 35 cm rim` }; },
    build(S, k, { s }) {
      const { rise, R } = S.dims, base = -rise / 2;
      k.group('moving', [0, base, 0]);
      const lm = leatherDome(k, R, rise, base, 'moving');
      s('lashing', 'rim', v3(0, base, 0), NY, { type: 'lashing', radius: R });
      return { move: (g) => lm(g.moving), measures: { rise } };
    },
  },
  'reed-pipe': {
    size(def, P) { const L = param(P, 'length_m'), b = param(P, 'bore_m'); return { dims: { L, b }, checks: [chk('length', 'x', L), msr('bore', 'bore', b)], how: `params length_m ${L} and bore_m ${JSON.stringify(def.params?.bore_m)} (midpoint)` }; },
    build(S, k, { s }) {
      const { L, b } = S.dims, ri = b / 2, w = 0.004, nodes = 4;
      const outerAt = (u) => ri + w + 0.003 * (1 - u) + 0.0025 * Math.max(0, 1 - Math.abs(((u * nodes) % 1) - 0.5) * 20);
      const out = [], inn = [];
      for (let i = 0; i <= 40; i++) { const u = i / 40; out.push([outerAt(u), -L / 2 + u * L]); }
      for (let i = 40; i >= 0; i--) inn.push([ri, -L / 2 + (i / 40) * L]);
      k.add('reed', alongX(lathe([...out, ...inn, out[0]], 14)), { grain: 'x' });
      s('socket', 'bellowsEnd', v3(-L / 2, 0, 0), NX, { type: 'socket', bore: b });
      s('socket', 'nozzleEnd', v3(L / 2, 0, 0), X, { type: 'socket', bore: b });
      return { measures: { bore: b } };
    },
  },
  tuyere: {
    size(def, P) { const L = param(P, 'length_m'), c = param(P, 'channel_m'); return { dims: { L, c }, checks: [chk('length', 'x', L), msr('air channel', 'channel', c)], how: `params length_m ${JSON.stringify(def.params?.length_m)} and channel_m ${JSON.stringify(def.params?.channel_m)} (midpoints)` }; },
    build(S, k, { s }) {
      const { L, c } = S.dims, body = L * 0.84, rc = c / 2;
      // A thick fired-clay nozzle, its mouth glazed and slagged from the fire; two inlets at the back.
      const prof = [[rc, -body / 2], [0.034, -body / 2], [0.036, -body / 2 + 0.02], [0.03, 0], [0.024, body / 2 - 0.012], [0.02, body / 2], [rc, body / 2], [rc, -body / 2]];
      k.add('clayBuff', alongX(lathe(prof, 18)), { at: [(L - body) / 2, 0, 0] });
      k.add('claySooty', alongX(lathe([[0.0205, -0.004], [0.0245, 0.0], [0.022, 0.03], [0.0205, 0.03]], 18)), { at: [L / 2 - 0.03, 0, 0] });
      for (const sz of [-1, 1]) k.add('clayBuff', alongX(lathe([[0.012, 0], [0.019, 0], [0.019, L - body + 0.012], [0.012, L - body + 0.012]], 12)), { at: [-L / 2, 0, sz * 0.016], rot: [0, -sz * 0.35, 0] });
      s('socket', 'inletL', v3(-L / 2, 0, -0.018), NX, { type: 'socket', bore: 0.024 });
      s('socket', 'inletR', v3(-L / 2, 0, 0.018), NX, { type: 'socket', bore: 0.024 });
      s('socket', 'mouth', v3(L / 2, 0, 0), X, { type: 'socket', bore: c });
      return { measures: { channel: c } };
    },
  },
  crucible: {
    size(def, P) { const d = param(P, 'diameter_m'), dep = param(P, 'depth_m'), w = param(P, 'wall_m'); return { dims: { d, dep, w }, checks: [msr('across', 'across', d), msr('depth inside', 'depth', dep)], how: `params ${d} m across (outside the rim), ${dep} m deep inside, walls ${JSON.stringify(def.params?.wall_m)} m (midpoint)` }; },
    build(S, k, { s }) {
      const { d, dep, w } = S.dims, R = d / 2, base = w * 1.2, H = dep + base, y0 = -H / 2;
      const outer = [[0, y0], [R * 0.45, y0 + 0.003], [R * 0.78, y0 + H * 0.16], [R * 0.95, y0 + H * 0.45], [R * 0.99, y0 + H * 0.8], [R, H / 2]];
      const inner = [[R - w, H / 2], [R - w - 0.002, y0 + base + dep * 0.72], [(R - w) * 0.82, y0 + base + dep * 0.26], [(R - w) * 0.45, y0 + base + 0.003], [0, y0 + base]];
      // Hand-made: the wall a little uneven, a pouring lip pinched out at +x.
      const rough = (v) => { const a = Math.atan2(v.z, v.x), f = 1 + 0.025 * Math.sin(a * 5 + v.y * 60) + 0.012 * Math.sin(a * 11); v.x *= f; v.z *= f; };
      const lip = (v) => { const a = Math.atan2(v.z, v.x), f = Math.max(0, Math.cos(a)) ** 8, t = Math.max(0, (v.y - (H / 2 - 0.02)) / 0.02); v.x += f * t * 0.012; v.y -= f * t * 0.004; };
      k.add('clayBuff', warp(lathe([...outer, ...inner], 36), (v) => { rough(v); lip(v); }));
      // Sooted and glazed outside where it sat in the fire.
      k.add('claySooty', warp(lathe(outer.slice(0, -1).map(([r, y]) => [r + 0.0006, y - 0.0005]), 36), rough));
      s('rest-on', 'bottom', v3(0, y0, 0), NY, { type: 'base' });
      s('grip', 'gripL', v3(0, H / 2 - 0.015, -R), NZ, { type: 'grip' });
      s('grip', 'gripR', v3(0, H / 2 - 0.015, R), Z, { type: 'grip' });
      const prof = inner.slice().reverse();
      return {
        measures: { across: d, depth: H / 2 - (y0 + base) },
        liquids: (out) => { const L = liquid({ profile: prof, material: liquidMaterial('melt'), name: 'melt' }); out.root.add(L.mesh); return { melt: L }; },
      };
    },
  },
  'copper-metal': {
    size(def, P) { const v = param(P, 'charge_g') / param(P, 'density_g_cm3'); return { dims: { v }, checks: [msr('volume (charge / density)', 'volume_cm3', v), msr('lump size', 'lump', 0.03)], how: `the ${param(P, 'charge_g')} g charge at ${param(P, 'density_g_cm3')} g/cm3, in lumps "a few cm across" (read as 3 cm)` }; },
    build(S, k, { s }) {
      const r = rng(31), n = 5, each = S.dims.v / n, out = [];
      let vol = 0;
      for (let i = 0; i < n; i++) {
        // Broken pieces of a bun (plano-convex) ingot: flat, blistered on top, dark with oxide.
        const t = 0.0105 + r() * 0.002, w = Math.sqrt((each * 1e-6) / t) * (0.92 + r() * 0.16), dd = (each * 1e-6) / (t * w);
        vol += w * t * dd * 1e6; out.push((w + dd) / 2);
        k.add(i % 2 ? 'copperOld' : 'copper', lump(w, t, dd, r, 0.15), { at: [(i - 2) * 0.034 + (r() - 0.5) * 0.01, t / 2 - 0.008, (r() - 0.5) * 0.03], rot: [0, r() * 3, (r() - 0.5) * 0.2] });
      }
      s('rest-on', 'charge', v3(0, -0.008, 0), NY, { type: 'base' });
      return { measures: { volume_cm3: vol, lump: out.reduce((a, b) => a + b, 0) / n } };
    },
  },
  'tin-metal': {
    size(def, P) { const v = param(P, 'charge_g') / 7.28; return { dims: { v }, checks: [msr('volume (charge / density)', 'volume_cm3', v)], how: `the ${param(P, 'charge_g')} g charge at tin's 7.28 g/cm3, as three small pieces cut from an ingot` }; },
    build(S, k, { s }) {
      const r = rng(17), n = 3, each = (S.dims.v * 1e-6) / n;
      let vol = 0;
      for (let i = 0; i < n; i++) {
        const t = 0.009, w = 0.012, L = each / (t * w);
        vol += L * t * w * 1e6;
        k.add('tin', slab(L, t, w, 0.001), { at: [(i - 1) * 0.018, t / 2 - 0.0045, (i - 1) * 0.006], rot: [0, (r() - 0.5) * 1.2, 0] });
      }
      s('rest-on', 'charge', v3(0, -0.0045, 0), NY, { type: 'base' });
      return { measures: { volume_cm3: vol } };
    },
  },
  'axe-mould-half': {
    size(def, P) { const [x, z, y] = P.size_m; return { dims: { x, y, z }, checks: [chk('length', 'x', x), chk('width', 'z', z), chk('thickness', 'y', y)], how: 'params size_m [0.2, 0.08, 0.04] (est) read as length x width x thickness, lying open, carved face up' }; },
    build(S, k, { s, opts }) {
      const { x: L, y: T, z: W } = S.dims, dep = 0.006;
      const axe = axeOutline(L * 0.82, -L / 2 + 0.03);
      const cup = [[-L / 2 + 0.003, -0.022], [-L / 2 + 0.03, -0.012], [-L / 2 + 0.03, 0.012], [-L / 2 + 0.003, 0.022]];
      const hole = [...cup.slice(0, 2), ...axe.slice(1, -1), ...cup.slice(2)];
      k.add('soapstone', slab(L, T - dep, W, 0.004), { at: [0, -dep / 2, 0], grain: 'x' });
      const top = extrude([[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]], dep, [hole.slice().reverse()]);
      top.rotateX(-PI / 2);
      k.add('soapstone', top, { at: [0, T / 2 - dep / 2, 0], grain: 'x' });
      const floor = extrude(hole, 0.0008);
      floor.rotateX(-PI / 2);
      k.add('basalt', floor, { at: [0, T / 2 - dep + 0.0004, 0] });
      // Matching marks scratched across the seam, and two peg holes.
      for (const xx of [-0.05, 0.03, 0.07]) for (const sz of [-1, 1]) k.add('basalt', box(0.0016, T * 0.5, 0.001), { at: [xx, T / 2 - T * 0.25, sz * (W / 2 + 0.0002)] });
      for (const xx of [-L / 2 + 0.012, L / 2 - 0.012]) k.add('basalt', cyl(0.0045, 0.0045, 0.0008, 10), { at: [xx, T / 2 + 0.0002, W * 0.33] });
      const other = opts.ref === 'mould-b' ? 'mould-a' : 'mould-b';
      s('peg', 'face', v3(0, T / 2, 0), Y, { type: 'peg', with: other });
      s('lashing', 'binding', v3(0, 0, 0), X, { type: 'lashing' });
      return { measures: { cavityDepth: dep } };
    },
  },
  'cord-and-clay': {
    size() { return { dims: { L: 0.2, W: 0.08, T: 0.08 }, checks: [chk('length along the seam', 'x', 0.2)], how: 'size "-": sized to the two closed mould halves (20 x 8 x 4 cm each, so 20 x 8 x 8 cm closed)' }; },
    build(S, k, { s }) {
      const { L, W, T } = S.dims;
      for (const xx of [-0.065, 0, 0.065]) for (let t = 0; t < 3; t++) {
        const a = W / 2 + 0.003, b = T / 2 + 0.003, pts = [];
        for (let i = 0; i < 16; i++) { const f = (i / 16) * TAU, c = Math.cos(f), sn = Math.sin(f); pts.push([xx + (t - 1) * 0.0045, Math.sign(sn) * Math.min(b, Math.abs(sn) * b * 1.6), Math.sign(c) * Math.min(a, Math.abs(c) * a * 1.6)]); }
        k.add('cord', tubeAlong(pts, 0.0022, 5, true, 32, 0.3));
      }
      for (const sz of [-1, 1]) k.add('wetClay', warp(alongX(cyl(0.006, 0.006, L, 8, false, 6)), (v) => { v.y *= 1.5; v.z *= 0.8; v.y += Math.sin(v.x * 90) * 0.0008; }), { at: [0, 0, sz * (W / 2 + 0.002)] });
      s('lashing', 'mouldA', v3(0, T / 4, 0), Y, { type: 'lashing' });
      s('lashing', 'mouldB', v3(0, -T / 4, 0), NY, { type: 'lashing' });
      return {};
    },
  },
  'green-sticks': {
    size(def, P) { const L = param(P, 'length_m'); return { dims: { L, n: P.count ?? 2 }, checks: [chk('length', 'x', L)], how: `params length_m ${L} (about 1 m each, est), count ${P.count ?? 2}` }; },
    build(S, k, { s }) {
      const { L, n } = S.dims;
      for (let i = 0; i < n; i++) {
        const z = (i - (n - 1) / 2) * 0.05;
        k.add('greenBark', warp(alongX(cyl(0.008, 0.012, L, 8, false, 8)), (v) => { v.y += Math.sin((v.x / L + 0.5) * PI) * 0.03 * (i ? -1 : 1) * 0.5; v.z += Math.sin(v.x * 7 + i) * 0.003; }), { at: [0, 0, z] });
        for (const [sx, r] of [[-1, 0.0118], [1, 0.0078]]) k.add('willow', alongX(cyl(r, r, 0.002, 8)), { at: [sx * (L / 2 + 0.0005), 0, z] });
      }
      s('grip', 'tips', v3(L / 2, 0, 0), X, { type: 'grip' });
      return {};
    },
  },
  'cast-axe': {
    size(def) { const L = parseLength(def.size); return { dims: { L }, checks: [chk('length', 'x', L)], how: '"blade about 20 cm (the mould\'s hollow)"; finished, or opts.state "cast" with its fin and the stub from the cup' }; },
    build(S, k, { s, opts }) {
      const L = S.dims.L, o = axeOutline(L, -L / 2);
      const thick = (x) => { const u = (x + L / 2) / L; return 0.008 + 0.006 * Math.sin(Math.min(1, u * 1.25) * PI * 0.62) - 0.012 * Math.max(0, u - 0.72) ** 1.4 * 3; };
      const g = extrude(o, 1);
      g.rotateX(-PI / 2);
      warp(g, (v) => { v.y *= Math.max(0.0012, thick(v.x)); });
      k.add(opts.state === 'cast' ? 'bronzeCast' : 'bronze', g, { grain: 'x' });
      if (opts.state === 'cast') {
        const fin = extrude(o.map(([x, z]) => [x * 1.0, z * 1.06]), 0.001);
        fin.rotateX(-PI / 2);
        k.add('bronzeCast', fin);
        k.add('bronzeCast', alongX(cyl(0.012, 0.016, 0.025, 10)), { at: [-L / 2 - 0.0125, 0, 0] });
      }
      let area = 0; for (let i = 0; i < o.length; i++) { const [x0, z0] = o[i], [x1, z1] = o[(i + 1) % o.length]; area += (x0 * z1 - x1 * z0) / 2; }
      s('rest-on', 'flat', v3(0, -0.004, 0), NY, { type: 'base' });
      return { measures: { volume_cm3: Math.abs(area) * 0.009 * 1e6 } };
    },
  },
  'hammerstone-anvil': {
    size(def, P) { const a = param(P, 'anvil_m'); return { dims: { a }, checks: [chk('anvil stone', 'x', a)], how: `params anvil_m ${a} (a 30 cm slab, est) with a hand-sized hammer pebble on it` }; },
    build(S, k, { s }) {
      const a = S.dims.a, r = rng(5);
      k.add('granite', warp(slab(a, 0.07, a * 0.72, 0.012), (v) => { v.y += (Math.sin(v.x * 17) * Math.sin(v.z * 13)) * 0.004 - (v.y > 0 ? 0.006 * Math.exp(-((v.x * v.x + v.z * v.z) / 0.004)) : 0); }), { at: [0, -0.02, 0] });
      k.add('pebble', warp(sphere(0.05, 14, 10), (v) => { v.x *= 1.25; v.y *= 0.72; v.z *= 0.92; v.y += (r() - 0.5) * 0.002; }), { at: [a * 0.18, 0.015 + 0.036, a * 0.08], rot: [0, 0.6, 0.1] });
      s('rest-on', 'anvil', v3(0, 0.015, 0), Y, { type: 'top' });
      return {};
    },
  },
  whetstone: {
    size(def, P) { const L = param(P, 'length_m'); return { dims: { L }, checks: [chk('length', 'x', L)], how: `params length_m ${JSON.stringify(def.params?.length_m)} (midpoint)` }; },
    build(S, k, { s }) {
      const L = S.dims.L;
      k.add('whetstone', warp(slab(L, 0.022, 0.032, 0.006), (v) => { if (v.y > 0) v.y -= 0.004 * Math.cos(((v.x / L) * PI)) ** 2; v.z *= 1 - 0.15 * (v.x / L + 0.5); }));
      k.add('basalt', alongZ(cyl(0.004, 0.004, 0.034, 10)), { at: [-L / 2 + 0.012, 0, 0], rot: [0, 0, PI / 2] });
      s('rest-on', 'face', v3(0, 0.011, 0), Y, { type: 'top' });
      return {};
    },
  },
  'nilometer-stair': {
    size(def, P) { const st = param(P, 'stepHeight_m'), n = Math.round(9 / st); return { dims: { st, n, tread: 0.3, w: 1.2 }, checks: [chk('total drop', 'y', n * st), msr('step height', 'stepHeight', st)], how: `steps of ${st} m (est) down the side wall's 9 m drop (8-10 m, midpoint): ${n} steps; treads 0.3 m and 1.2 m wide (est)` }; },
    build(S, k, { s }) {
      const { st, n, tread, w } = S.dims, r = rng(9), H = n * st, run = n * tread;
      for (let i = 0; i < n; i++) {
        const x = -run / 2 + tread / 2 + i * tread, top = H / 2 - i * st, ht = Math.min(st * 2, top + H / 2);
        let z = -w / 2;
        while (z < w / 2 - 0.05) {
          const len = Math.min(w / 2 - z, 0.4 + r() * 0.6);
          k.add(i > n * 0.6 ? 'flagstone' : 'sandstone', slab(tread + 0.004, ht - 0.004, len - 0.006, 0.01), { at: [x, top - ht / 2, z + len / 2], grain: 'z' });
          z += len;
        }
      }
      s('rest-on', 'wall', v3(0, 0, w / 2), Z, { type: 'rest-on' });
      s('socket', 'riverbank', v3(run / 2, -H / 2, 0), X, { type: 'socket' });
      return { measures: { stepHeight: st } };
    },
  },
  'masonry-wall': {
    size(def, P) { const h = param(P, 'height_m'); return { dims: { h, L: 10.8, t: 0.8 }, checks: [chk('height', 'y', h)], how: `params height_m ${JSON.stringify(def.params?.height_m)} (midpoint, est); as long as the stair's run (36 x 0.3 m) and 0.8 m thick (est)` }; },
    build(S, k, { s }) {
      const { h, L, t } = S.dims, r = rng(21), course = 0.45, rows = Math.round(h / course), ch = h / rows;
      k.add('mortar', box(L - 0.02, h - 0.02, t - 0.03), {});
      for (let row = 0; row < rows; row++) {
        let x = -L / 2 - (row % 2) * 0.35;
        const y = -h / 2 + ch / 2 + row * ch;
        while (x < L / 2) {
          const len = 0.75 + r() * 0.6, x0 = Math.max(x, -L / 2), x1 = Math.min(x + len, L / 2);
          if (x1 - x0 > 0.08) k.add(row < 4 ? 'flagstone' : 'sandstone', box(x1 - x0 - 0.008, ch - 0.008, t), { at: [(x0 + x1) / 2, y, 0], grain: 'x' });
          x += len;
        }
      }
      s('rest-on', 'stair', v3(0, -h / 2, -t / 2), NZ, { type: 'rest-on' });
      s('peg', 'scale', v3(0, 0, t / 2), Z, { type: 'peg' });
      return {};
    },
  },
  'cubit-scale': {
    size(def, P) { const c = param(P, 'cubit_m'), H = param(P, 'sixteenCubits_m'); return { dims: { c, H, palms: P.palmsPerCubit, fingers: P.fingersPerCubit }, checks: [gap('one cubit between lines', ['cubit0', 'cubit1'], c), chk('sixteen cubits', 'y', H)], how: `params cubit_m ${c} (royal cubit), 7 palms of 4 fingers, sixteen cubits = ${H} m` }; },
    build(S, k, { s }) {
      const { c, palms, fingers } = S.dims, n = 16, H = n * c, W = 0.5, T = 0.05, fz = T / 2 + 0.0006;
      k.add('sandstone', slab(W, H, T, 0.006), { grain: 'y' });
      const y0 = -H / 2;
      for (let i = 0; i <= n; i++) {
        const y = y0 + i * c - (i === n ? 0.004 : 0) + (i === 0 ? 0.004 : 0);
        k.add('pebble', box(W * 0.8, 0.008, 0.002), { at: [0, y, fz] });
        if (i < n) {
          for (let p = 1; p < palms; p++) k.add('pebble', box(W * 0.3, 0.005, 0.002), { at: [-W * 0.2, y + (p * c) / palms, fz] });
          for (let f = 1; f < fingers; f++) if (f % 4) k.add('pebble', box(W * 0.09, 0.003, 0.002), { at: [-W * 0.32, y + (f * c) / fingers, fz] });
          // The cubit's number in strokes (and a hobble sign for ten), cut beside its line.
          const num = i + 1, tens = Math.floor(num / 10), units = num % 10;
          for (let u = 0; u < units; u++) k.add('pebble', box(0.006, 0.05, 0.002), { at: [W * 0.12 + u * 0.016, y + c * 0.5, fz] });
          if (tens) k.add('pebble', torus(0.022, 0.003, 4, 10, PI), { at: [W * 0.12 + units * 0.016 + 0.03, y + c * 0.47, fz] });
        }
        s('cubit-mark', `cubit${i}`, v3(0, y0 + i * c, T / 2), Z, { type: 'mark' });
      }
      s('peg', 'wall', v3(0, 0, -T / 2), NZ, { type: 'peg' });
      return { measures: { cubit: c } };
    },
  },
  'river-inlet': {
    size(def, P) { const w = param(P, 'width_m'); return { dims: { w, L: 2, d: 0.4 }, checks: [msr('channel width', 'width', w)], how: `params width_m ${JSON.stringify(def.params?.width_m)} (midpoint) inside the channel; 2 m long and 0.4 m deep (est)` }; },
    build(S, k, { s }) {
      const { w, L, d } = S.dims, t = 0.25;
      k.add('sandstone', slab(L, 0.2, w + 2 * t, 0.01), { at: [0, -d / 2 - 0.1, 0], grain: 'x' });
      for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) k.add('sandstone', slab(L / 3 - 0.006, d, t, 0.01), { at: [-L / 2 + L / 6 + (i * L) / 3, 0, sz * (w / 2 + t / 2)], grain: 'x' });
      s('socket', 'wall', v3(-L / 2, 0, 0), NX, { type: 'socket' });
      return { measures: { width: w } };
    },
  },
  'cubit-rod': {
    size(def, P) { const L = param(P, 'length_m'); return { dims: { L, palms: P.palms, fingers: P.fingers }, checks: [chk('length', 'x', L)], how: `params length_m ${L} (a royal cubit), ${P.palms} palms, ${P.fingers} fingers` }; },
    build(S, k, { s }) {
      const { L, palms, fingers } = S.dims, h = 0.028, w = 0.04;
      const sec = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h * 0.1], [w * 0.15, h / 2], [-w / 2, h / 2]];
      const g = extrude(sec, L);
      g.rotateY(PI / 2);
      k.add('box', g, { grain: 'x' });
      for (let f = 0; f <= fingers; f++) {
        const x = -L / 2 + (f * L) / fingers, palm = f % (fingers / palms) === 0;
        k.add('pitch', box(0.0012, 0.0006, palm ? w * 0.9 : w * 0.3), { at: [x, h / 2 + 0.0002, palm ? -w * 0.05 : -w * 0.32] });
      }
      return {};
    },
  },
  'haul-track': {
    size(def, P) { const w = param(P, 'width_m'); return { dims: { w, L: 6 }, checks: [chk('width', 'z', w)], how: `params width_m ${w} (est); a 6 m length of track (est)` }; },
    build(S, k, { s }) {
      const { w, L } = S.dims;
      k.add('earthTrack', slab(L, 0.08, w * 0.86, 0.02), { at: [0, -0.04, 0], grain: 'x' });
      for (const sz of [-1, 1]) k.add('sand', warp(alongX(cyl(0.12, 0.12, L, 10, false, 6)), (v) => { v.y *= 0.4; v.y += Math.sin(v.x * 2.3) * 0.006; }), { at: [0, -0.06, sz * (w / 2 - 0.1)] });
      for (let i = 0; i < Math.floor(L / 0.6); i++) k.add('oakOld', slab(0.14, 0.06, w * 0.78, 0.01), { at: [-L / 2 + 0.3 + i * 0.6, 0.012, 0], grain: 'z' });
      s('slider', 'track', v3(0, 0.04, 0), X, { type: 'track' });
      return {};
    },
  },
  'water-jar': {
    size(def, P) { const L = param(P, 'volume_L'); return { dims: { L }, checks: [msr('capacity (litres)', 'capacity_L', L)], how: `params volume_L ${JSON.stringify(def.params?.volume_L)} (midpoint), to the base of the neck` }; },
    build(S, k, { s }) {
      const unit = [[0.05, 0], [0.12, 0.03], [0.165, 0.12], [0.172, 0.2], [0.155, 0.29], [0.11, 0.36], [0.07, 0.4]];
      const wall = 0.009, inner0 = unit.map(([r, y]) => [Math.max(0, r - wall), y + (y === 0 ? 0.012 : 0)]);
      const f = Math.cbrt((S.dims.L / 1000) / turnedVolume(inner0));
      const sc = (p) => p.map(([r, y]) => [r * f, y * f]);
      const outer = sc([[0, 0], ...unit, [0.068, 0.43], [0.082, 0.45], [0.086, 0.465]]), H = outer[outer.length - 1][1];
      const prof = potShell(outer, wall, 0.012).map(([r, y]) => [r, y - H / 2]);
      k.add('clay', lathe(prof, 32));
      const inner = sc(inner0).map(([r, y]) => [r, y - H / 2]);
      s('pipe', 'mouth', v3(0, H / 2, 0), Y, { type: 'mouth' });
      return {
        measures: { capacity_L: turnedVolume(sc(inner0)) * 1000 },
        liquids: (out) => { const L = liquid({ profile: [[0, inner[0][1]], ...inner], material: liquidMaterial('water'), name: 'water' }); out.root.add(L.mesh); return { water: L }; },
      };
    },
  },
  'screw-core': {
    size(def, P) { const L = param(P, 'length_m'), d = param(P, 'diameter_m'); return { dims: { L, d }, checks: [chk('length', 'x', L), chk('diameter', 'yz', d)], how: `params length_m ${L}, diameter_m ${d} (Vitruvius: the diameter is L/16)` }; },
    build(S, k, { s }) {
      const { L, d } = S.dims, G = 'moving', r = d / 2, gud = 0.08, body = L - 2 * gud;
      k.group(G);
      k.add('oak', alongX(cyl(r, r, body, 16, false, 6)), { group: G });
      // Vitruvius' marking-out: the end divided into eight, lines drawn along the length.
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.add('ochre', box(body * 0.98, 0.003, 0.006), { at: [0, Math.cos(a) * (r + 0.0005), Math.sin(a) * (r + 0.0005)], rot: [a, 0, 0], group: G }); }
      for (const sx of [-1, 1]) {
        band(k, sx * (body / 2 - 0.05), r + 0.006, 0.06, 0.008, { group: G });
        k.add('wrought', alongX(cyl(0.028, 0.032, gud, 10)), { at: [sx * (body / 2 + gud / 2), 0, 0], group: G });
      }
      s('lashing', 'blades', v3(0, r, 0), Y, { type: 'lashing' });
      s('axle', 'pivotTop', v3(L / 2 - gud / 2, 0, 0), X, { type: 'shaft', radius: 0.03 });
      s('axle', 'pivotBottom', v3(-L / 2 + gud / 2, 0, 0), X, { type: 'shaft', radius: 0.03 });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
  'screw-blades': {
    size(def, P) { const D = param(P, 'outerDiameter_m'), L = 8 * D; return { dims: { D, L, pitch: param(P, 'pitch_m'), n: P.count ?? 8 }, checks: [chk('across the blades', 'yz', D), chk('length', 'x', L)], how: `params outerDiameter_m ${D} and pitch_m ${param(P, 'pitch_m')}; the length is eight diameters (Vitruvius: the whole is L/8 across)` }; },
    build(S, k, { s }) {
      // Eight blades wound from the core's body (its iron-shod gudgeons are left bare) out to just
      // inside the casing, so they end flush with the core's shoulders and never show past its
      // ends. Laths built up in layers and pitched: thick at the root, thinning to the rim.
      const { D, L, pitch, n } = S.dims, core = L / 32, body = L - 2 * 0.09;
      for (let b = 0; b < n; b++) k.add(b % 2 ? 'pitchedWood' : 'willow', helix(core - 0.004, D / 2 - 0.003, pitch, body, 0.04, 0.016, { a0: (b / n) * TAU, seg: 20 }));
      // The pitch run into the roots, a dark sleeve over the core along the blades.
      k.add('pitch', alongX(cyl(core + 0.004, core + 0.004, body, 16, true)));
      s('lashing', 'core', v3(0, core, 0), Y, { type: 'lashing', radius: core });
      s('lashing', 'casing', v3(0, D / 2, 0), Y, { type: 'lashing', radius: D / 2 });
      return { measures: { turns: L / pitch } };
    },
  },
  'screw-casing': {
    size() { const D = 0.59, t = 0.04; return { dims: { D, t, L: 8 * D }, checks: [chk('outer diameter', 'yz', D + 2 * t), chk('length', 'x', 8 * D)], how: 'size "outer diameter about L/8 plus plank thickness": round the blades\' 0.59 m (screw-blades params), planks 4 cm (est), as long as the core (8 x 0.59 m)' }; },
    build(S, k, { s }) {
      const { D, t, L } = S.dims, n = 16, Ro = D / 2 + t, rm = Ro - t / 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.add('pitchedWood', slab(L, t, (TAU * rm) / n - 0.004, 0.004), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'x' }); }
      k.add('pitch', alongX(cyl(D / 2 + 0.001, D / 2 + 0.001, L - 0.01, 24, true)));
      for (const sx of [-1, 1]) k.add('pitch', alongX(ring(rm, t / 2 + 0.0005, 0.002, 24)), { at: [sx * L / 2, 0, 0] });
      s('lashing', 'blades', v3(0, D / 2, 0), Y, { type: 'lashing' });
      s('lashing', 'hoops', v3(0, Ro, 0), Y, { type: 'lashing', radius: Ro });
      s('peg', 'treads', v3(L / 2 - 0.4, Ro, 0), Y, { type: 'peg' });
      return {};
    },
  },
  'iron-hoop': {
    size() { const d = 0.59 + 2 * 0.04 + 2 * 0.006; return { dims: { d, w: 0.05, t: 0.006 }, checks: [chk('diameter', 'yz', d)], how: 'size "several along the casing": one hoop, fitted round the casing\'s 0.67 m, 5 cm wide, 6 mm thick (est)' }; },
    build(S, k, { s }) {
      const { d, w, t } = S.dims, R = d / 2;
      band(k, 0, R, w, t * 2, { seg: 40 });
      for (let i = 0; i < 3; i++) k.add('ironDark', alongX(cyl(0.006, 0.006, 0.004, 6)), { at: [(i - 1) * 0.016, R + 0.001, 0], rot: [0, 0, PI / 2] });
      k.add('wrought', box(w * 0.98, 0.004, 0.05), { at: [0, R + 0.001, 0] });
      s('lashing', 'casing', v3(0, R - t, 0), NY, { type: 'lashing', radius: R - t });
      return {};
    },
  },
  treads: {
    size() { const d = 0.67 + 2 * 0.03; return { dims: { d, h: 0.03 }, checks: [chk('across the cleats', 'yz', d)], how: 'size "a few cm high (est)": 3 cm cleats round the casing\'s 0.67 m, so 0.73 m across' }; },
    build(S, k, { s }) {
      const { d, h } = S.dims, R = d / 2 - h / 2, n = 18;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.add('oakOld', slab(0.42, h, 0.045, 0.006), { at: [0, Math.cos(a) * R, Math.sin(a) * R], rot: [a, 0, 0], grain: 'x' }); }
      s('peg', 'casing', v3(0, R - h / 2, 0), NY, { type: 'peg' });
      return {};
    },
  },
  'lewis-tongs': {
    size() { return { dims: { h: 0.7, spread: 0.6 }, checks: [chk('height', 'y', 0.7)], how: 'size "jaws fit holes cut in the block": no number, ruled 0.7 m tall with jaws 0.6 m apart for the role\'s 0.8 m block (est)' }; },
    build(S, k, { s }) {
      const { h, spread } = S.dims, r = 0.016;
      for (const sx of [-1, 1]) {
        const pts = [[sx * 0.1, h / 2 - 0.06, 0], [sx * 0.04, h * 0.2, 0], [0, 0.05, 0], [-sx * 0.12, -0.1, 0], [-sx * spread / 2, -h / 2 + 0.12, 0], [-sx * (spread / 2 - 0.03), -h / 2 + 0.01, 0]];
        k.add('wrought', tubeAlong(pts, r, 7, false, 28), { at: [0, 0, sx * 0.012] });
        k.add('wrought', torus(0.04, r * 0.9, 6, 16), { at: [sx * 0.1, h / 2 - 0.06 + 0.04, sx * 0.012] });
      }
      k.add('wrought', alongZ(cyl(0.022, 0.022, 0.07, 10)), { at: [0, 0.05, 0] });
      k.add('wrought', torus(0.06, 0.014, 6, 18), { at: [0, h / 2 - 0.06, 0], rot: [PI / 2, 0, 0] });
      s('peg', 'ring', v3(0, h / 2 - 0.04, 0), Y, { type: 'eye' });
      s('peg', 'jawL', v3(-(spread / 2 - 0.03), -h / 2 + 0.01, 0), X, { type: 'peg' });
      s('peg', 'jawR', v3(spread / 2 - 0.03, -h / 2 + 0.01, 0), NX, { type: 'peg' });
      return {};
    },
  },
  millstone: {
    size(def, P) { const d = param(P, 'diameter_m'); return { dims: { d, runner: P.role !== 'bed' }, checks: [chk('diameter', 'yz', d)], how: `params diameter_m ${JSON.stringify(def.params?.diameter_m)} (midpoint); a runner unless the role says bed` }; },
    build(S, k, { s }) {
      const { d, runner } = S.dims, R = d / 2, t = runner ? 0.18 : 0.15, eye = runner ? 0.075 : 0.04, G = 'moving';
      k.group(G);
      // Lava stone, the grinding face (toward -x on the runner) dressed in harps of furrows.
      const face = runner ? -1 : 1;
      const prof = [[eye, -t / 2], [R - 0.02, -t / 2], [R, -t / 2 + 0.02], [R, t / 2 - 0.02], [R - 0.02, t / 2], [eye, t / 2], [eye, -t / 2]];
      k.add('basalt', alongX(lathe(prof, 40)), { group: G });
      for (let hrp = 0; hrp < 8; hrp++) for (let f = 0; f < 4; f++) {
        const a = (hrp / 8) * TAU, off = (f - 1.5) * 0.055, len = R - eye - 0.05 - f * 0.04;
        const cx = Math.cos(a) * (eye + 0.03 + len / 2) - Math.sin(a) * off, cz = Math.sin(a) * (eye + 0.03 + len / 2) + Math.cos(a) * off;
        k.add('charcoal', box(0.003, len, 0.022), { at: [face * (t / 2 + 0.001), cx, cz], rot: [a - PI / 2 + PI / 2 + 0.38, 0, 0], group: G });
      }
      if (runner) k.add('wrought', box(0.05, eye * 2.6, 0.04), { at: [t / 2 - 0.03, 0, 0], group: G });
      else k.add('oakDark', alongX(ring(eye - 0.008, 0.008, t / 2, 12)), { group: G });
      s('socket', 'eye', v3(0, 0, 0), X, { type: 'socket', radius: eye });
      s('slider', 'face', v3(face * t / 2, 0, 0), face < 0 ? NX : X, { type: 'face' });
      return { move: (g) => mover('spin', g.moving, X), rest: AXIS_UP };
    },
  },
  hopper: {
    size(def, P) { const kg = param(P, 'capacity_kg'), L = (kg / 770) * 1000; return { dims: { L, kg }, checks: [msr('capacity (litres)', 'capacity_L', L)], how: `holds ${kg} kg of grain (20-30 kg, est) at wheat's bulk density of about 770 kg/m3 (est): ${L.toFixed(1)} L` }; },
    build(S, k, { s }) {
      const a = 0.5, b = 0.1, V = S.dims.L / 1000, h = V / ((a * a + a * b + b * b) / 3), t = 0.022;
      const slant = Math.atan2((a - b) / 2, h), Lb = Math.hypot((a - b) / 2, h);
      for (let i = 0; i < 4; i++) {
        const ry = (i * PI) / 2, trap = [[-b / 2 - t, -Lb / 2], [b / 2 + t, -Lb / 2], [a / 2 + t, Lb / 2], [-a / 2 - t, Lb / 2]];
        // Each board leans out from the spout, then is turned to its side.
        const g = extrude(trap, t).rotateX(slant);
        k.add('fir', g, { at: [Math.sin(ry) * ((a + b) / 4 + t / 2), 0, Math.cos(ry) * ((a + b) / 4 + t / 2)], rot: [0, ry, 0], grain: 'y' });
      }
      k.add('oak', ring(a / 2 * 1.42 + 0.01, 0.02, 0.02, 4), { at: [0, h / 2 + 0.01, 0], rot: [0, PI / 4, 0] });
      k.add('fir', slab(b + 0.04, 0.03, 0.3, 0.004), { at: [0, -h / 2 - 0.04, 0.1], rot: [-0.25, 0, 0], grain: 'z' });
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('hemp', tubeAlong([[x * a / 2, h / 2, z * a / 2], [x * a * 0.4, h / 2 + 0.3, z * a * 0.4]], 0.006, 5, false, 4));
      s('lashing', 'frame', v3(0, h / 2 + 0.3, 0), Y, { type: 'lashing' });
      return { measures: { capacity_L: ((h * (a * a + a * b + b * b)) / 3) * 1000 } };
    },
  },
};

/** A flat Bronze Age axe's outline in the x-z plane: narrow butt at x0, flaring to a curved blade. */
function axeOutline(L, x0) {
  const pts = [];
  const half = (u) => 0.011 + 0.022 * u ** 1.8;
  for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push([x0 + u * L * 0.86, -half(u)]); }
  for (let i = 0; i <= 8; i++) { const f = -PI / 2 + (i / 8) * PI; pts.push([x0 + L * 0.86 + Math.cos(f) * L * 0.14, Math.sin(f) * half(1) * 1.08]); }
  for (let i = 10; i >= 0; i--) { const u = i / 10; pts.push([x0 + u * L * 0.86, half(u)]); }
  return pts;
}

/** The slack hide over a bellows rim: a dome that rises (mover 'rise', metres) and a tied skirt. */
function leatherDome(k, R, rise, base, group) {
  const n = 12, prof = [];
  for (let i = 0; i <= n; i++) { const u = i / n; prof.push([R * u, rise * (1 - u * u) ** 0.8]); }
  const dome = lathe(prof.slice().reverse(), 40);
  warp(dome, (v) => { const r = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x); v.y += 0.012 * Math.sin(a * 9 + r * 30) * (r / R) * (1 - r / R) * 4; });
  k.add('goat', dome, { at: [0, base, 0], group });
  k.add('goat', lathe([[R - 0.004, 0.004], [R + 0.01, -0.004], [R + 0.012, -0.04], [R + 0.004, -0.045]], 40), { at: [0, base, 0] });
  k.add('cord', torus(R + 0.013, 0.004, 5, 40), { at: [0, base - 0.022, 0], rot: [PI / 2, 0, 0] });
  k.add('cord', tubeAlong([[0, rise, 0], [0.02, rise + 0.08, 0.01], [-0.01, rise + 0.16, 0], [0.0, rise + 0.22, -0.01]], 0.003, 5, false, 12), { at: [0, base, 0], group });
  k.add('leatherDark', cyl(0.008, 0.008, 0.002, 10), { at: [0.05, base + rise * 0.96, 0.02], group });
  return (obj) => {
    const H = rise;
    return mover('rise', obj, Y, { range: [0, rise], set: (v) => { obj.scale.y = Math.max(0.04, Math.min(1.25, v / H)); } });
  };
}
