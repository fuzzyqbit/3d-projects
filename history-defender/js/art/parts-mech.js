// The catalogue's general machine parts (docs/data/parts.json, the parts-catalogue entries):
// axles, bearings, cranks, beams, pulleys and blocks, rope and chain, gears, wheels, the water
// wheels and treadwheel, frames, posts, bases, ramps and sledges. Each entry is
//   { size(def, P, opts) → { dims, checks, how }, build(S, k, ctx) → { move, movers, measures, rest } }
// See parts.js for the frame and the socket and moving-piece conventions.
import {
  box, slab, cyl, lathe, ring, torus, sphere, extrude, tubeAlong, alongX, alongZ, warp, helix, ribbon, liquid, mover,
  v3, X, Y, Z, NX, NY, NZ, PI, TAU, AXIS_UP,
} from './build.js';
import { lengths, defaultLengths, parseLength, parseCount, parseLitres, param, mid } from './parts-size.js';
import * as THREE from 'three';
import { liquidMaterial } from './materials.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A size check: what is measured, along which local axes ('x', 'yz'...), against what. */
export const chk = (what, axis, value) => ({ what, axis, value });
export const msr = (what, measure, value) => ({ what, measure, value });
export const gap = (what, socket, value) => ({ what, socket, value });
const RQ = (deg) => (deg * PI) / 180;

// ── Fittings shared by many parts.
/** An iron band (hoop) round the x axis at x: outer radius R, width w, thickness t. */
export function band(k, x, R, w, t, o = {}) { k.add(o.look ?? 'wrought', alongX(ring(R - t / 2, t / 2, w / 2, o.seg ?? 28)), { at: [x, o.y ?? 0, o.z ?? 0], group: o.group }); }
/** A square iron nut or bolt head on a face, its axis along 'x' | 'y' | 'z'. */
export function nut(k, at, axis = 'y', s = 0.03, o = {}) {
  const h = s * 0.55, dims = axis === 'x' ? [h, s, s] : axis === 'y' ? [s, h, s] : [s, s, h];
  k.add(o.look ?? 'wrought', slab(...dims, s * 0.12), { at, group: o.group });
}
/** A treenail (wooden peg) end, flush with a face, its axis along 'x' | 'y' | 'z'. */
export function peg(k, at, axis = 'z', r = 0.012, o = {}) {
  const g = cyl(r, r, o.len ?? 0.01, 7);
  if (axis === 'x') alongX(g); else if (axis === 'z') alongZ(g);
  k.add(o.look ?? 'oakDark', g, { at, group: o.group });
}
/** A forged hook: a curve of round bar from an eye at the top down and round, opening to +z. */
export function hook(k, at, size = 0.1, r = 0.012, o = {}) {
  const s = size, pts = [[0, 0, 0], [0, -0.35 * s, 0], [0, -0.62 * s, 0.05 * s], [0, -0.8 * s, 0.22 * s], [0, -0.72 * s, 0.42 * s], [0, -0.52 * s, 0.46 * s], [0, -0.4 * s, 0.38 * s]];
  const flip = o.down === false ? -1 : 1;
  k.add(o.look ?? 'wrought', tubeAlong(pts.map(([x, y, z]) => [at[0] + x, at[1] + y * flip, at[2] + z]), r, 7, false, 22), { group: o.group });
}
/** A wooden disc with a square hole, in the y-z plane, thickness along x. */
export function holedDisc(R, hole, t, n = 32) {
  const pts = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * R, Math.sin((i / n) * TAU) * R]);
  const h = hole;
  const g = extrude(pts, t, hole ? [[[-h, -h], [-h, h], [h, h], [h, -h]]] : []);
  g.rotateY(PI / 2);
  return g;
}
/** A round timber (bark-stripped pole) along x, tapering from r0 to r1, with a little bend. */
export function pole(L, r0, r1, bend = 0.01, seg = 12) {
  const g = alongX(cyl(r1, r0, L, seg, false, Math.max(2, Math.round(L / 0.4))));
  return warp(g, (v) => { const u = v.x / L; v.y += bend * L * (1 - 4 * u * u) * 0.25; v.z += Math.sin(v.x * 3.1) * r0 * 0.04; });
}

// ── Wooden gearing (pegged cogs in an oak wheel), shared by the spur and crown wheels.
function claspArms(k, Rin, rimT, aw, hole, group) {
  // Two pairs of clasp arms crossing, leaving a square for the shaft (as mill wheels were built).
  const c = hole + aw / 2, L = 2 * Rin + aw * 0.6;
  for (const sgn of [-1, 1]) {
    k.add('oak', slab(rimT * 0.9, L, aw, aw * 0.08), { at: [0, 0, sgn * c], grain: 'y', group });
    k.add('oak', slab(rimT * 0.86, aw, L, aw * 0.08), { at: [0, sgn * c, 0], grain: 'z', group });
  }
  // Wedges driven in where the arms meet the shaft.
  for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('oakDark', slab(rimT * 0.6, aw * 0.4, aw * 0.4), { at: [0, y * (hole - aw * 0.25), z * (hole - aw * 0.25)], group });
}
function woodRim(k, R, rimW, rimT, group, felloes = 6) {
  k.add('oak', alongX(ring(R - rimW / 2, rimW / 2, rimT / 2, 40)), { group });
  // Felloe joints: thin dark lines across the rim faces, and a dowel at each.
  for (let i = 0; i < felloes; i++) {
    const a = (i / felloes) * TAU + 0.2, rm = R - rimW / 2;
    for (const sx of [-1, 1]) k.add('oakDark', box(0.004, rimW * 0.98, 0.006), { at: [sx * rimT / 2, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], group });
  }
}

/** Overall-diameter gear geometry numbers: pitch radius from the tip diameter and the count. */
export function woodPitch(d, n) { const Rt = d / 2, Rp = Rt / (1 + (0.45 * TAU) / n); return { Rt, Rp, p: (TAU * Rp) / n }; }
export function lanternPitch(d, n) { const Rp = (d / 2 - 0.06 * d) / (1 + (0.28 * TAU) / n); return { Rp, p: (TAU * Rp) / n, rs: (0.28 * TAU * Rp) / n }; }

function spurWood(S, k, s) {
  const { d, teeth: n } = S.dims, { Rt, Rp, p } = woodPitch(d, n), G = 'moving';
  const face = clamp(0.07 * d + 0.03, 0.05, 0.22), rimW = clamp(0.1 * d, 0.05, 0.3), rimT = face * 1.15;
  const Rr = Rp - 0.3 * p, Rin = Rr - rimW;
  const hole = clamp(0.07 * d, 0.04, 0.25);
  k.group(G);
  woodRim(k, Rr, rimW, rimT, G, Math.max(4, Math.round(d * 5)));
  if (d >= 0.7) claspArms(k, Rin, rimT, clamp(rimW * 0.9, 0.05, 0.3), hole, G);
  else k.add('oak', holedDisc(Rin + 0.01, hole, rimT * 0.75), { grain: 'y', group: G });
  const w0 = 0.46 * p, wt = 0.3 * p;
  const prof = [[-w0 / 2, Rr - 0.004], [w0 / 2, Rr - 0.004], [w0 / 2, Rp], [wt / 2 + 0.04 * p, Rt - 0.2 * (Rt - Rp)], [wt / 2, Rt], [-wt / 2, Rt], [-(wt / 2 + 0.04 * p), Rt - 0.2 * (Rt - Rp)], [-w0 / 2, Rp]];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const cog = extrude(prof, face);
    k.add('hornbeam', cog, { rot: [a, PI / 2, 0], grain: 'y', group: G });
    // The cog's tail comes through the rim and is pegged on the inside.
    const ri = Rin - 0.018;
    k.add('hornbeam', box(face * 0.8, 0.036, w0 * 0.62), { at: [0, Math.cos(a) * ri, Math.sin(a) * ri], rot: [a, 0, 0], group: G });
    const rp = Rin - 0.022;
    k.add('oakDark', alongX(cyl(w0 * 0.14, w0 * 0.14, face * 0.8 + 0.03, 5)), { at: [0, Math.cos(a) * rp, Math.sin(a) * rp], group: G });
  }
  s('axle-bore', 'bore', v3(), X, { type: 'hub', radius: hole, square: true });
  s('mesh', 'mesh', v3(), X, { radius: Rp, teeth: n, pitch: p, tip: Rt, face });
  return { move: (g) => mover('spin', g.moving, X), measures: { pitchRadius: Rp, pitch: p, face } };
}

function crownWood(S, k, s) {
  const { d, teeth: n } = S.dims, G = 'moving', R = d / 2;
  const rimW = clamp(0.1 * d, 0.06, 0.3), rimT = clamp(0.09 * d, 0.05, 0.2);
  const Rp = R - rimW / 2, p = (TAU * Rp) / n, w0 = 0.46 * p, h = 0.75 * p;
  const hole = clamp(0.07 * d, 0.04, 0.25);
  k.group(G);
  woodRim(k, R, rimW, rimT, G, Math.max(4, Math.round(d * 4)));
  if (d >= 0.7) claspArms(k, R - rimW, rimT, clamp(rimW * 0.85, 0.05, 0.3), hole, G);
  else k.add('oak', holedDisc(R - rimW + 0.01, hole, rimT * 0.75), { grain: 'y', group: G });
  const prof = [[-w0 / 2, 0], [w0 / 2, 0], [w0 / 2, 0.6 * h], [w0 * 0.32, h * 0.92], [w0 * 0.18, h], [-w0 * 0.18, h], [-w0 * 0.32, h * 0.92], [-w0 / 2, 0.6 * h]];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const cog = extrude(prof, rimW * 0.78);
    cog.rotateZ(-PI / 2);
    k.add('hornbeam', cog, { at: [rimT / 2 - 0.002, Math.cos(a) * Rp, Math.sin(a) * Rp], rot: [a - PI / 2, 0, 0], grain: 'x', group: G });
    k.add('oakDark', alongX(cyl(w0 * 0.2, w0 * 0.2, 0.012, 5)), { at: [-rimT / 2 - 0.004, Math.cos(a) * Rp, Math.sin(a) * Rp], group: G });
  }
  s('axle-bore', 'bore', v3(), X, { type: 'hub', radius: hole, square: true });
  s('mesh', 'mesh', v3(rimT / 2 + h / 2, 0, 0), X, { radius: Rp, teeth: n, pitch: p, face: rimW * 0.78, crown: true });
  return { move: (g) => mover('spin', g.moving, X), measures: { pitchRadius: Rp, pitch: p } };
}

const gearSize = (def, P, what) => {
  const d = param(P, 'diameter_m', parseLength(def.size));
  const n = P.teeth ?? parseCount(def.size, ['cogs', 'teeth', 'staves']);
  return { dims: { d, teeth: n }, checks: [chk(what, 'yz', d)], how: `diameter ${d} m and ${n} cogs from the catalogue's default (or the role's diameter_m and teeth); the diameter is read as the overall size, across the tips` };
};

export const MECH = {
  'axle-wood': {
    size(def, P) {
      const [d0, L0] = defaultLengths(def.size);
      const d = param(P, 'drum_m', param(P, 'diameter_m', d0)), len = param(P, 'length_m', L0);
      return { dims: { d, len }, checks: [chk('length', 'x', len), chk('diameter', 'yz', d)], how: `the default "${def.size.split('default')[1]?.trim()}" read as diameter x length (role diameter_m, drum_m and length_m win)` };
    },
    build(S, k, { s }) {
      const { d, len } = S.dims, G = 'moving', r = d / 2;
      const gud = clamp(d * 0.6, 0.04, 0.12), body = len - 2 * gud;
      k.group(G);
      // A shaft dressed sixteen-sided, as millwrights made them, with iron bands near the ends.
      k.add('oak', warp(alongX(cyl(r, r, body, 16, false, 4)), (v) => { v.y += Math.sin(v.x * 1.7) * r * 0.01; }), { group: G });
      for (const sx of [-1, 1]) {
        k.add('oakDark', alongX(cyl(r * 0.98, r * 0.98, 0.004, 16)), { at: [sx * (body / 2 + 0.001), 0, 0], group: G });
        band(k, sx * (body / 2 - r * 0.5), r + 0.003, clamp(d * 0.4, 0.03, 0.1), 0.008, { group: G });
        k.add('wrought', alongX(cyl(r * 0.28, r * 0.3, gud, 12)), { at: [sx * (body / 2 + gud / 2), 0, 0], group: G });
      }
      s('axle-end', 'endL', v3(-len / 2 + gud / 2, 0, 0), X, { type: 'shaft', radius: r * 0.29 });
      s('axle-end', 'endR', v3(len / 2 - gud / 2, 0, 0), X, { type: 'shaft', radius: r * 0.29 });
      for (const [nm, x] of [['mountL', -body * 0.3], ['mount', 0], ['mountR', body * 0.3]]) s('axle-bore', nm, v3(x, 0, 0), X, { type: 'shaft', radius: r });
      return { move: (g) => mover('spin', g.moving, X), measures: { journal: r * 0.29 } };
    },
  },
  'axle-iron': {
    size(def, P) {
      const [d0, L0] = defaultLengths(def.size);
      const d = param(P, 'diameter_m', d0), len = param(P, 'length_m', L0);
      return { dims: { d, len }, checks: [chk('length', 'x', len), chk('diameter', 'yz', d)], how: 'the default "0.05 m x 1 m" read as diameter x length' };
    },
    build(S, k, { s }) {
      const { d, len } = S.dims, r = d / 2, G = 'moving', j = clamp(len * 0.08, 0.04, 0.2);
      k.group(G);
      k.add('wrought', alongX(cyl(r, r, len - 2 * j, 18, false, 3)), { group: G });
      for (const sx of [-1, 1]) {
        // Journals turned a little smaller, bright where they run in their bearings.
        k.add('steel', alongX(cyl(r * 0.82, r * 0.82, j, 18)), { at: [sx * (len / 2 - j / 2), 0, 0], group: G });
        k.add('wrought', alongX(cyl(r * 0.82, r, r * 0.3, 18)), { at: [sx * (len / 2 - j - r * 0.15), 0, 0], rot: sx > 0 ? [0, 0, 0] : [0, PI, 0], group: G });
      }
      // A keyway along the middle.
      k.add('ironDark', box(len * 0.4, r * 0.2, r * 0.45), { at: [0, r * 0.92, 0], group: G });
      s('axle-end', 'endL', v3(-len / 2 + j / 2, 0, 0), X, { type: 'shaft', radius: r * 0.82 });
      s('axle-end', 'endR', v3(len / 2 - j / 2, 0, 0), X, { type: 'shaft', radius: r * 0.82 });
      for (const [nm, x] of [['mountL', -len * 0.25], ['mount', 0], ['mountR', len * 0.25]]) s('axle-bore', nm, v3(x, 0, 0), X, { type: 'shaft', radius: r });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
  bearing: {
    size(def, P) {
      const b = param(P, 'pin_m', parseLength(def.size));
      return { dims: { bore: b }, checks: [msr('bore', 'bore', b)], how: `bore ${b} m from "default bore" (a role's pin_m, the pin it carries, wins)` };
    },
    build(S, k, { s }) {
      const b = S.dims.bore, w = Math.max(0.12, b * 1.5), hb = b * 0.9 + 0.06, L = b * 3 + 0.18, ht = b * 0.55 + 0.04;
      const yb = 0; // bore centre
      // An oak pillow block and its cap, a bronze bush, and two iron bolts through both.
      k.add('oak', slab(w, hb, L, 0.012), { at: [0, yb - hb / 2, 0], grain: 'z' });
      k.add('oak', slab(w * 0.96, ht, L * 0.72, 0.012), { at: [0, yb + ht / 2 + 0.004, 0], grain: 'z' });
      k.add('bronze', alongX(lathe([[b / 2, -w / 2 - 0.006], [b / 2 + 0.018, -w / 2 - 0.006], [b / 2 + 0.018, -w / 2 + 0.004], [b / 2 + 0.012, -w / 2 + 0.006], [b / 2 + 0.012, w / 2 - 0.006], [b / 2 + 0.018, w / 2 - 0.004], [b / 2 + 0.018, w / 2 + 0.006], [b / 2, w / 2 + 0.006], [b / 2, -w / 2 - 0.006]], 28)));
      for (const sz of [-1, 1]) {
        const z = sz * (L / 2 - 0.06);
        k.add('wrought', cyl(0.011, 0.011, hb + ht + 0.06, 8), { at: [0, yb + (ht - hb) / 2 + 0.02, z] });
        nut(k, [0, yb + ht + 0.016, z], 'y', 0.04);
      }
      k.add('ironDark', cyl(0.008, 0.008, 0.01, 8), { at: [0, yb + ht + 0.004, 0] }); // grease hole
      s('bearing-seat', 'bore', v3(0, yb, 0), X, { type: 'bearing', radius: b / 2 });
      s('bolt', 'base', v3(0, yb - hb, 0), NY, { type: 'base' });
      return { measures: { bore: b } };
    },
  },
  crank: {
    size(def, P) {
      const r = param(P, 'radius_m', parseLength(def.size));
      return { dims: { r }, checks: [gap('crank radius (hub to pin)', ['hub', 'pin'], r)], how: `radius ${r} m from "default"; the hub sits at the origin, as the crank turns about it` };
    },
    build(S, k, { s }) {
      const r = S.dims.r, G = 'moving', t = 0.025, xo = 0.05;
      k.group(G);
      // Forged boss with a square eye, a tapering arm, the pin and a turned wooden grip.
      k.add('wrought', slab(0.06, 0.1, 0.1, 0.01), { group: G });
      k.add('wrought', warp(slab(t, r, 0.06, 0.006), (v) => { const u = (v.y + r / 2) / r; v.z *= 1 - 0.35 * u; }), { at: [xo * 0.5, r / 2, 0], grain: 'y', group: G });
      k.add('wrought', slab(0.06, 0.05, 0.05, 0.008), { at: [xo * 0.5, r, 0], group: G });
      k.add('wrought', alongX(cyl(0.012, 0.012, 0.18, 10)), { at: [xo + 0.09, r, 0], group: G });
      k.add('ash', alongX(lathe([[0.016, -0.075], [0.02, -0.06], [0.021, 0], [0.02, 0.06], [0.016, 0.075]], 14)), { at: [xo + 0.1, r, 0], group: G });
      k.add('wrought', alongX(cyl(0.017, 0.017, 0.012, 10)), { at: [xo + 0.185, r, 0], group: G });
      s('axle-bore', 'hub', v3(), X, { type: 'crank-hub', radius: 0.03, square: true });
      s('crank-pin', 'pin', v3(0, r, 0), X, { type: 'handle', radius: 0.012, grip: v3(xo + 0.1, r, 0) });
      return { move: (g) => mover('spin', g.moving, X), measures: { radius: r } };
    },
  },
  'lever-beam': {
    size(def, P) {
      const [L0, d0] = defaultLengths(def.size);
      const L = param(P, 'length_m', L0);
      const sec = param(P, 'section_m', null);
      return { dims: { L, d: sec ?? d0, squared: sec != null }, checks: [chk('length', 'x', L), chk(sec ? 'section' : 'diameter', 'yz', sec ?? d0)], how: `default "3 m x 0.1 m round" read as length x diameter; a role's section_m makes it squared oak (the engine beam)` };
    },
    build(S, k, { s }) {
      const { L, d, squared } = S.dims, G = 'moving';
      k.group(G);
      if (squared) {
        // The engine's great beam: squared oak in two baulks, iron-strapped and bolted, a gudgeon at the middle.
        for (const sy of [-1, 1]) k.add('oakOld', slab(L, d / 2 - 0.004, d * 0.9, 0.02), { at: [0, sy * (d / 4), 0], grain: 'x', group: G });
        for (let i = -3; i <= 3; i++) if (i) k.add('wrought', box(0.08, d + 0.016, d * 0.9 + 0.016), { at: [(i / 3.4) * (L / 2), 0, 0], group: G });
        k.add('wrought', alongZ(cyl(0.06, 0.06, d * 0.9 + 0.3, 14)), { group: G });
      } else {
        // A pole: bark stripped, tapering from the butt, a little bent.
        k.add('ash', pole(L, d * 0.5, d * 0.44, 0.002, 12), { group: G });
        for (const sx of [-1, 1]) k.add('oakDark', alongX(cyl(d * (sx < 0 ? 0.49 : 0.43), d * (sx < 0 ? 0.49 : 0.43), 0.004, 12)), { at: [sx * L / 2, 0, 0], group: G });
      }
      for (let i = 0; i < 9; i++) s('hinge', `hinge${i}`, v3(-L / 2 + (L * i) / 8, 0, 0), Z, { type: 'pivot' });
      for (let i = 0; i < 5; i++) s('rope-anchor', `eye${i}`, v3(-L / 2 + 0.05 + ((L - 0.1) * i) / 4, -d / 2, 0), NY, { type: 'eye' });
      s('chain-anchor', 'chainL', v3(-L / 2, 0, 0), NX, { type: 'eye' });
      s('chain-anchor', 'chainR', v3(L / 2, 0, 0), X, { type: 'eye' });
      s('rest-on', 'top', v3(0, d / 2, 0), Y, { type: 'top' });
      return { move: (g) => mover('swing', g.moving, Z) };
    },
  },
  fulcrum: {
    // Three shapes from one catalogue entry, by the role's params: a squared oak block (the
    // default, or a role's size_m), a crossbar laid across two posts (a role's length_m: the
    // shaduf's 1.2 m bar), or the engine's bob wall (a role's height_m of 2 m or more: the masonry
    // wall the great beam rocks on, with its plummer blocks on top).
    size(def, P) {
      if (param(P, 'height_m', 0) >= 2) {
        const h = param(P, 'height_m'), t = param(P, 'thickness_m', 1.5), w = param(P, 'width_m', 2.4);
        return { dims: { wall: true, h, t, w }, checks: [chk('height', 'y', h), chk('thickness', 'x', t), chk('width', 'z', w)], how: `the bob wall: a role's height_m ${h} m of masonry, ${t} m thick and ${w} m wide (est, as the engine's solver block), the beam's bearings on top` };
      }
      if (param(P, 'length_m', 0) > 0) {
        const L = param(P, 'length_m'), d = param(P, 'diameter_m', 0.09);
        return { dims: { bar: true, L, d }, checks: [chk('length', 'z', L), chk('thickness', 'y', d)], how: `a crossbar: a role's length_m ${L} m, ${d} m thick (est), laid across two posts` };
      }
      const h = P.size_m ? mid(P.size_m) : parseLength(def.size);
      return { dims: { h }, checks: [chk('height', 'y', h)], how: `"default 0.4 m high" (a role's size_m [0.2, 0.3] gives a smaller block, read as its height)` };
    },
    build(S, k, { s }) {
      if (S.dims.wall) return bobWall(S, k, s);
      if (S.dims.bar) {
        // A round oak bar, its ends squared to sit in the posts' forks, worn smooth on top where
        // the beam rocks, lashed with cord either side of the beam.
        const { L, d } = S.dims, r = d / 2, end = Math.min(0.16, L * 0.12);
        k.add('oakOld', pole(L - 2 * end, r, r * 0.94, 0.002, 12), { rot: [0, PI / 2, 0], grain: 'x' });
        for (const sz of [-1, 1]) k.add('oakDark', slab(d * 0.92, d * 0.92, end, 0.006), { at: [0, 0, sz * (L / 2 - end / 2)], grain: 'z' });
        for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) k.add('palm', torus(r + 0.004, 0.0045, 5, 14), { at: [0, 0, sz * (0.09 + i * 0.012)] });
        s('hinge', 'pivot', v3(0, r, 0), Z, { type: 'fulcrum' });
        s('rest-on', 'base', v3(0, 0, -L / 2 + end / 2), NY, { type: 'base' });
        s('rest-on', 'baseR', v3(0, 0, L / 2 - end / 2), NY, { type: 'base' });
        return {};
      }
      const h = S.dims.h, w = Math.max(0.16, h * 0.6), L = Math.max(0.25, h * 0.9);
      // A squared oak block on a sill, with a rounded saddle and iron cheek plates carrying a pin.
      k.add('oakOld', slab(L * 1.3, h * 0.18, w * 1.3, 0.01), { at: [0, -h / 2 + h * 0.09, 0], grain: 'x' });
      k.add('oak', slab(L, h * 0.62, w, 0.012), { at: [0, -h / 2 + h * 0.18 + h * 0.31, 0], grain: 'y' });
      k.add('oak', alongZ(cyl(L * 0.35, L * 0.35, w * 0.96, 18, false)), { at: [0, 0.3 * h, 0], scale: [1, (0.2 * h) / (L * 0.35), 1] });
      for (const sz of [-1, 1]) {
        k.add('wrought', slab(L * 0.42, h * 0.38, 0.012, 0.003), { at: [0, h / 2 - h * 0.19, sz * (w / 2 + 0.006)] });
        nut(k, [-L * 0.14, h / 2 - h * 0.3, sz * (w / 2 + 0.014)], 'z', 0.022);
        nut(k, [L * 0.14, h / 2 - h * 0.3, sz * (w / 2 + 0.014)], 'z', 0.022);
      }
      k.add('wrought', alongZ(cyl(0.016, 0.016, w + 0.05, 10)), { at: [0, h / 2 - h * 0.08, 0] });
      s('hinge', 'pivot', v3(0, h / 2 - h * 0.08, 0), Z, { type: 'fulcrum' });
      s('rest-on', 'base', v3(0, -h / 2, 0), NY, { type: 'base' });
      return {};
    },
  },
  'pulley-sheave': {
    size(def, P) { const d = param(P, 'diameter_m', parseLength(def.size)); return { dims: { d }, checks: [chk('diameter', 'yz', d)], how: '"default 0.25 m" as the sheave diameter' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, t = R * 0.42, G = 'moving', gd = R * 0.16;
      k.group(G);
      k.add('elm', alongX(sheaveGeo(R, t, gd)), { group: G });
      k.add('bronze', alongX(ring(R * 0.15, R * 0.04, t * 0.52, 18)), { group: G });
      k.add('wrought', alongX(cyl(R * 0.11, R * 0.11, t + 0.06, 12)));
      for (const sx of [-1, 1]) k.add('wrought', alongX(cyl(R * 0.17, R * 0.17, 0.008, 6)), { at: [sx * (t / 2 + 0.03), 0, 0] });
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: R * 0.11 });
      s('rope-groove', 'groove', v3(0, R - gd, 0), Y, { type: 'groove', radius: R - gd });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
  'block-fixed': { size: blockSize, build: (S, k, c) => blockBuild(S, k, c, false) },
  'block-moving': { size: blockSize, build: (S, k, c) => blockBuild(S, k, c, true) },
  'rope-hemp': {
    size(def, P) {
      const d = param(P, 'diameter_m', parseLength(def.size));
      return { dims: { d, length: param(P, 'length_m', null) }, checks: [msr('rope diameter', 'd', d)], how: `"default 19 mm" as the rope's diameter; "any length": shown as a coiled hank unless a length or path is given` };
    },
    build(S, k, { s, opts }) {
      const { d } = S.dims, r = d / 2;
      let pts;
      if (opts.path) pts = opts.path;
      else if (S.dims.length) pts = Array.from({ length: 24 }, (_, i) => [(i / 23 - 0.5) * S.dims.length, -Math.sin((i / 23) * PI) * S.dims.length * 0.04, 0]);
      else {
        // A hank laid down in loose turns, the ends trailing off it.
        const turns = 5, R0 = 0.17, n = turns * 14;
        pts = [[R0 + 0.02, -0.04, -0.42], [R0 + 0.01, -0.035, -0.22], [R0, -0.03, -0.08]];
        for (let i = 0; i <= n; i++) {
          const a = (i / 14) * TAU, R = R0 + 0.012 * Math.sin(i * 1.7) - 0.004 * (i / 14);
          pts.push([Math.cos(a) * R, -0.03 + d * 1.1 * (i / n) * 2 + 0.005 * Math.sin(i * 0.9), Math.sin(a) * R]);
        }
        pts.push([R0 - 0.02, -0.03 + d * 2.2, 0.1], [R0 - 0.06, -0.04, 0.3], [R0 - 0.12, -0.045, 0.42]);
      }
      const g = tubeAlong(pts, r, 7, false, null, 0.5);
      k.add('hemp', g);
      // Whipped ends.
      for (const p of [pts[0], pts[pts.length - 1]]) k.add('cord', sphere(r * 1.12, 8, 6), { at: p, scale: [1, 1, 1] });
      s('rope-anchor', 'endA', v3(...pts[0]), X, { type: 'rope-end', radius: r });
      s('rope-anchor', 'endB', v3(...pts[pts.length - 1]), X, { type: 'rope-end', radius: r });
      s('runs over rope-groove', 'run', v3(...pts[Math.floor(pts.length / 2)]), X, { type: 'rope-run', radius: r });
      s('wraps round an axle or drum', 'wrap', v3(...pts[Math.floor(pts.length / 3)]), X, { type: 'rope-wrap', radius: r });
      return { measures: { d } };
    },
  },
  'chain-iron': {
    size(def, P) { const d = param(P, 'bar_m', parseLength(def.size)); return { dims: { d, length: param(P, 'length_m', 1) }, checks: [msr('bar diameter', 'd', d)], how: '"default 13 mm (half inch)" as the bar the links are forged from; a metre of chain hanging' }; },
    build(S, k, { s, opts }) {
      const { d, length } = S.dims, inner = 3.6 * d, wid = 1.5 * d;
      const n = Math.max(3, Math.round(length / inner));
      const linkPts = [];
      const R = (wid + d) / 2, half = (inner + d) / 2 - R;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), sn = Math.sin(a); linkPts.push([R * c, sn * R + (sn >= 0 ? half : -half), 0]); }
      if (opts.path?.length >= 2) {
        // Laid along a path (over an arch head and down): a link every pitch, each along the way
        // the chain runs there, every other one turned a quarter about it.
        const P = opts.path.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
        const seg = [];
        let total = 0;
        for (let i = 0; i + 1 < P.length; i++) { const l = P[i].distanceTo(P[i + 1]); seg.push(l); total += l; }
        const m = Math.max(2, Math.round(total / inner)), up = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3(), mat = new THREE.Matrix4();
        let si = 0, acc = 0;
        for (let i = 0; i < m; i++) {
          const want = (i + 0.5) * (total / m);
          while (si < seg.length - 1 && acc + seg[si] < want) { acc += seg[si]; si++; }
          const u = seg[si] > 0 ? (want - acc) / seg[si] : 0;
          const at = P[si].clone().lerp(P[si + 1], u);
          up.subVectors(P[si + 1], P[si]).normalize();
          side.set(0, 0, 1).cross(up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
          fwd.crossVectors(side, up);
          if (i % 2) { const t = side.clone(); side.copy(fwd); fwd.copy(t).negate(); }
          mat.makeBasis(side, up, fwd).setPosition(at);
          const g = tubeAlong(linkPts.map((p) => [...p]), d / 2, 5, true, 10, 0.5);
          g.applyMatrix4(mat);
          k.add(i % 3 === 1 ? 'ironDark' : 'wrought', g);
        }
        const a = P[0], b = P[P.length - 1];
        s('chain-anchor', 'top', v3(a.x, a.y, a.z), Y, { type: 'eye' });
        s('chain-anchor', 'bottom', v3(b.x, b.y, b.z), NY, { type: 'eye' });
        s('runs over an arch head or sprocket', 'run', v3(P[1].x, P[1].y, P[1].z), Y, { type: 'chain-run', pitch: inner });
        return { measures: { d, pitch: inner } };
      }
      for (let i = 0; i < n; i++) {
        const y = length / 2 - inner / 2 - d / 2 - i * inner;
        const g = tubeAlong(linkPts.map((p) => [...p]), d / 2, 6, true, 16, 0.5);
        k.add(i % 3 === 1 ? 'ironDark' : 'wrought', g, { at: [0, y, 0], rot: [0, i % 2 ? PI / 2 : 0, 0] });
      }
      s('chain-anchor', 'top', v3(0, length / 2 - d, 0), Y, { type: 'eye' });
      s('chain-anchor', 'bottom', v3(0, -length / 2 + d, 0), NY, { type: 'eye' });
      s('runs over an arch head or sprocket', 'run', v3(), Y, { type: 'chain-run', pitch: inner });
      return { measures: { d, pitch: inner } };
    },
  },
  'spur-gear-wood': { size: (def, P) => gearSize(def, P, 'overall diameter (tips of the cogs)'), build: (S, k, { s }) => spurWood(S, k, s) },
  'spur-gear-iron': {
    size: (def, P) => gearSize(def, P, 'tip diameter'),
    build(S, k, { s }) {
      const { d, teeth: n } = S.dims, G = 'moving';
      const m = d / (n + 2), Rp = (m * n) / 2, Rt = Rp + m, Rf = Rp - 1.25 * m, face = clamp(8 * m, 0.04, 0.3), Rri = Rf - 1.6 * m;
      const hp = TAU / n / 4, pts = [];
      const P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
      for (let i = 0; i < n; i++) {
        const c = (i / n) * TAU;
        pts.push(P(Rf, c - 1.2 * hp), P(Rp, c - hp), P(Rp + 0.6 * m, c - 0.78 * hp), P(Rt, c - 0.5 * hp), P(Rt, c + 0.5 * hp), P(Rp + 0.6 * m, c + 0.78 * hp), P(Rp, c + hp), P(Rf, c + 1.2 * hp));
      }
      const hole = Array.from({ length: 48 }, (_, i) => P(Rri, -(i / 48) * TAU));
      k.group(G);
      const rim = extrude(pts, face, [hole]);
      rim.rotateY(PI / 2);
      k.add('cast', rim, { group: G });
      // Hub with a keyway, and six arms of cross section, as cast.
      const rh = clamp(d * 0.13, 0.03, 0.3), bore = rh * 0.5;
      k.add('cast', alongX(lathe([[bore, -face * 0.7], [rh * 0.92, -face * 0.7], [rh, -face * 0.6], [rh, face * 0.6], [rh * 0.92, face * 0.7], [bore, face * 0.7], [bore, -face * 0.7]], 24)), { group: G });
      k.add('wrought', box(face * 1.5, bore * 0.35, bore * 0.5), { at: [0, bore * 0.95, 0], group: G });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + TAU / 12, len = Rri - rh + 0.01, rm = (Rri + rh) / 2;
        k.add('cast', slab(face * 0.28, len, m * 2.6, m * 0.3), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a - PI / 2 + PI / 2, 0, 0], group: G });
        k.add('cast', slab(face * 0.86, len, m * 0.7, m * 0.2), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a - PI / 2 + PI / 2, 0, 0], group: G });
      }
      s('axle-bore', 'bore', v3(), X, { type: 'hub', radius: bore, keyed: true });
      s('mesh', 'mesh', v3(), X, { radius: Rp, teeth: n, pitch: TAU * Rp / n, module: m, tip: Rt, face });
      return { move: (g) => mover('spin', g.moving, X), measures: { pitchRadius: Rp, module: m } };
    },
  },
  'lantern-pinion': {
    size: (def, P) => gearSize(def, P, 'disc diameter'),
    build(S, k, { s }) {
      const { d, teeth: n } = S.dims, G = 'moving', { Rp, p, rs } = lanternPitch(d, n);
      const td = 0.12 * d, Ls = Math.max(0.55 * d, 1.4 * p), hole = clamp(0.19 * d, 0.03, 0.2);
      k.group(G);
      for (const sx of [-1, 1]) {
        const x = sx * (Ls / 2 + td / 2);
        k.add('elm', holedDisc(d / 2 - 0.004, hole, td), { at: [x, 0, 0], grain: 'y', group: G });
        band(k, x, d / 2 + 0.004, td * 0.6, 0.008, { group: G });
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.add('oakDark', alongX(cyl(rs * 0.92, rs * 0.92, 0.006, 8)), { at: [sx * (Ls / 2 + td + 0.001), Math.cos(a) * Rp, Math.sin(a) * Rp], group: G }); }
      }
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.add('hornbeam', alongX(cyl(rs, rs, Ls + td * 1.9, 10, true)), { at: [0, Math.cos(a) * Rp, Math.sin(a) * Rp], group: G }); }
      s('axle-bore', 'bore', v3(), X, { type: 'hub', radius: hole, square: true });
      s('mesh', 'mesh', v3(), X, { radius: Rp, teeth: n, pitch: p, stave: rs, face: Ls, lantern: true });
      return { move: (g) => mover('spin', g.moving, X), measures: { pitchRadius: Rp, pitch: p } };
    },
  },
  'crown-gear': { size: (def, P) => gearSize(def, P, 'wheel diameter'), build: (S, k, { s }) => crownWood(S, k, s) },
  rack: {
    size(def, P) {
      const L = param(P, 'length_m', parseLength(def.size));
      return { dims: { L, pitch: lanternPitch(0.4, 10).p }, checks: [chk('length', 'x', L)], how: '"default 1.5 m"; "pitch to match its pinion" taken from the catalogue lantern pinion (0.4 m, 10 staves)' };
    },
    build(S, k, { s }) {
      const { L, pitch: p } = S.dims, G = 'moving', h = 0.12, w = 0.1;
      k.group(G);
      k.add('oak', slab(L, h, w, 0.01), { group: G });
      const n = Math.floor((L - 0.12) / p), x0 = -((n - 1) * p) / 2, w0 = 0.46 * p, th = 0.6 * p;
      const prof = [[-w0 / 2, 0], [w0 / 2, 0], [w0 / 2, th * 0.6], [w0 * 0.3, th], [-w0 * 0.3, th], [-w0 / 2, th * 0.6]];
      for (let i = 0; i < n; i++) {
        k.add('hornbeam', extrude(prof, w * 0.86), { at: [x0 + i * p, h / 2 - 0.004, 0], grain: 'y', group: G });
        peg(k, [x0 + i * p, h / 2 - 0.03, w / 2 + 0.002], 'z', 0.009, { group: G });
      }
      for (const sx of [-1, 1]) k.add('wrought', box(0.05, h + 0.012, w + 0.012), { at: [sx * (L / 2 - 0.04), 0, 0], group: G });
      s('mesh', 'mesh', v3(0, h / 2 + th / 2, 0), Z, { pitch: p, line: X, teeth: n });
      s('slider', 'slide', v3(), X, { type: 'rod' });
      return { move: (g) => mover('slide', g.moving, X) };
    },
  },
  worm: {
    size(def, P) { const d = param(P, 'diameter_m', parseLength(def.size)); return { dims: { d, pitch: param(P, 'pitch_m', 0.25 * d) }, checks: [chk('thread diameter', 'yz', d)], how: '"default 0.12 m diameter, single start"; the pitch ruled a quarter of the diameter (est)' }; },
    build(S, k, { s }) {
      const { d, pitch } = S.dims, G = 'moving', R = d / 2, Lt = d * 1.7, rc = R * 0.58;
      k.group(G);
      k.add('hornbeam', alongX(cyl(rc, rc, Lt, 18)), { group: G });
      k.add('hornbeam', helix(rc - 0.002, R, pitch, Lt * 0.96, pitch * 0.5, pitch * 0.2, { seg: 28 }), { group: G });
      for (const sx of [-1, 1]) {
        band(k, sx * (Lt / 2 + 0.005), rc + 0.004, 0.014, 0.006, { group: G });
        k.add('wrought', alongX(cyl(R * 0.26, R * 0.26, d * 0.9, 12)), { at: [sx * (Lt / 2 + d * 0.45), 0, 0], group: G });
      }
      s('axle-bore', 'bore', v3(), X, { type: 'hub', radius: R * 0.26, keyed: true });
      s('mesh', 'mesh', v3(), X, { radius: (R + rc) / 2, pitch, starts: 1, worm: true });
      return { move: (g) => mover('spin', g.moving, X), measures: { pitch } };
    },
  },
  'wheel-cart': {
    size(def, P) { const d = param(P, 'diameter_m', parseLength(def.size)); return { dims: { d }, checks: [chk('diameter over the tyre', 'yz', d)], how: '"default 1 m" as the diameter over the tyre' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, G = 'moving', fw = 0.07, fr = 0.075, spokes = 12;
      k.group(G);
      k.add('elm', alongX(lathe([[0.035, -0.17], [0.075, -0.17], [0.1, -0.1], [0.11, 0], [0.1, 0.1], [0.08, 0.17], [0.035, 0.17]], 20)), { group: G });
      for (const x of [-0.13, 0.09, -0.02]) band(k, x, x < 0 && x > -0.1 ? 0.112 : 0.098, 0.016, 0.006, { group: G });
      k.add('oak', alongX(ring(R - 0.012 - fr / 2, fr / 2, fw / 2, 40)), { group: G });
      k.add('wrought', alongX(ring(R - 0.006, 0.006, fw * 0.52, 48)), { group: G });
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU, Ls = R - fr - 0.1, rm = 0.1 + Ls / 2 - 0.01;
        k.add('ash', warp(slab(0.03, Ls + 0.02, 0.05, 0.008), (v) => { const u = (v.y + Ls / 2) / Ls; v.z *= 1 - 0.3 * u; v.x *= 1 - 0.2 * u; }), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a - PI / 2 + PI / 2, 0, 0], grain: 'y', group: G });
      }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26, rm = R - 0.012 - fr / 2; k.add('oakDark', box(fw + 0.002, 0.004, fr), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a - PI / 2, 0, 0], group: G }); }
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: 0.035 });
      s('rest-on', 'ground', v3(0, -R, 0), NY, { type: 'base' });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
  'water-wheel-undershot': {
    size(def, P) {
      const d = param(P, 'diameter_m', parseLength(def.size)), n = parseCount(def.size, ['paddles']) ?? 24;
      return { dims: { d, n }, checks: [chk('diameter over the floats', 'yz', d)], how: `"default 4 m, 24 paddles" (a role's diameter_m wins); the diameter is over the float tips` };
    },
    build(S, k, { s }) {
      const { d, n } = S.dims, R = d / 2, G = 'moving', w = clamp(0.2 * d, 0.45, 1.0), fh = clamp(0.09 * d, 0.18, 0.5);
      const Rf = R - fh - 0.02, fT = clamp(0.03 * d, 0.07, 0.14), arms = d >= 3 ? 8 : 6, hub = clamp(0.06 * d, 0.1, 0.3);
      k.group(G);
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - 0.05);
        k.add('oak', alongX(ring(Rf - fT / 2, fT / 2, 0.045, 40)), { at: [x, 0, 0], group: G });
        k.add('oak', slab(0.14, hub * 2.2, hub * 2.2, 0.02), { at: [x, 0, 0], group: G });
        band(k, x, hub * 1.3, 0.05, 0.01, { group: G, seg: 8 });
        for (let i = 0; i < arms; i++) {
          const a = (i / arms) * TAU + PI / arms, len = Rf - hub, rm = hub + len / 2;
          k.add('oakOld', slab(0.07, len, clamp(0.025 * d, 0.06, 0.12), 0.01), { at: [x, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'y', group: G });
        }
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, rm = R - fh / 2;
        const c = Math.cos(a), sn = Math.sin(a);
        k.add('elm', slab(w, fh, 0.035, 0.006), { at: [0, c * rm, sn * rm], rot: [a, 0, 0], grain: 'x', group: G });
        for (const sx of [-1, 1]) {
          const r2 = R - fh * 0.55 - 0.05;
          k.add('oak', slab(0.06, fh + 0.12, 0.06, 0.008), { at: [sx * (w / 2 - 0.05), Math.cos(a + 0.04) * r2, Math.sin(a + 0.04) * r2], rot: [a + 0.04, 0, 0], grain: 'y', group: G });
        }
      }
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: hub * 0.5, square: true });
      s('rest-on', 'stream', v3(0, -R, 0), NY, { type: 'base', note: 'the lowest floats dip in the race' });
      return { move: (g) => mover('spin', g.moving, X), measures: { floatHeight: fh, width: w } };
    },
  },
  'water-wheel-overshot': {
    size(def, P) {
      const d = param(P, 'diameter_m', parseLength(def.size));
      return { dims: { d, n: Math.round((PI * d) / 0.42) }, checks: [chk('diameter over the shrouds', 'yz', d)], how: '"default 5 m" over the shrouds; the bucket count ruled about one per 0.42 m of rim (est)' };
    },
    build(S, k, { s }) {
      const { d, n } = S.dims, R = d / 2, G = 'moving', w = clamp(0.2 * d, 0.5, 1.2), depth = clamp(0.07 * d, 0.2, 0.45), Rs = R - depth;
      const hub = clamp(0.06 * d, 0.12, 0.3);
      k.group(G);
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2);
        k.add('oak', alongX(lathe([[Rs - 0.03, -0.025], [R, -0.025], [R, 0.025], [Rs - 0.03, 0.025], [Rs - 0.03, -0.025]], 56)), { at: [x, 0, 0], group: G });
        k.add('oak', slab(0.16, hub * 2.2, hub * 2.2, 0.02), { at: [x * 0.9, 0, 0], group: G });
        band(k, x * 0.9, hub * 1.3, 0.05, 0.01, { group: G, seg: 8 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + PI / 8, len = Rs - hub, rm = hub + len / 2;
          k.add('oakOld', slab(0.08, len, clamp(0.022 * d, 0.07, 0.13), 0.01), { at: [x * 0.92, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'y', group: G });
        }
      }
      // The sole boards round the inside, and the buckets: a start board and an elbow board each.
      k.add('elm', alongX(ring(Rs - 0.015, 0.015, w / 2, 56)), { group: G });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, c = Math.cos(a), sn = Math.sin(a);
        const r1 = Rs + depth * 0.32;
        k.add('elm', slab(w - 0.05, depth * 0.62, 0.025, 0.004), { at: [0, c * r1, sn * r1], rot: [a - PI / 2 + PI / 2, 0, 0], grain: 'x', group: G });
        const a2 = a + (0.42 / R) * 0.45, r2 = Rs + depth * 0.78;
        k.add('elm', slab(w - 0.05, depth * 0.52, 0.025, 0.004), { at: [0, Math.cos(a2) * r2, Math.sin(a2) * r2], rot: [a2 + 1.05, 0, 0], grain: 'x', group: G });
      }
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: hub * 0.5, square: true });
      s('trough', 'feed', v3(0, R, 0), Y, { type: 'trough', note: 'the head race pours into the buckets just past the top' });
      return { move: (g) => mover('spin', g.moving, X), measures: { buckets: n, width: w } };
    },
  },
  sail: {
    size(def, P) {
      const n = parseCount(def.size, ['sails']) ?? 4, len = lengths(defaultClause2(def.size))[0]?.v ?? 10;
      return { dims: { n, len }, checks: [chk('span tip to tip', 'yz', 2 * len)], how: '"default 4 sails of 10 m": each sail reaches 10 m from the windshaft, so the span is 20 m' };
    },
    build(S, k, { s }) {
      const { n, len } = S.dims, G = 'moving', r0 = 0.9, sw = len * 0.2;
      k.group(G);
      k.add('cast', alongX(lathe([[0.05, -0.5], [0.42, -0.45], [0.5, -0.3], [0.5, 0.25], [0.3, 0.42], [0.1, 0.45]], 18)), { group: G });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, c = Math.cos(a), sn = Math.sin(a), rm = (len + 0.3) / 2;
        // The stock (whip) to the tip, sail bars across it and a hemlath along the trailing edge.
        k.add('fir', slab(0.22, len - 0.3, 0.22, 0.02), { at: [0, c * rm + 0, sn * rm], rot: [a - PI / 2 + PI / 2, 0, 0], grain: 'y', group: G });
        const bars = Math.round((len - r0) / 0.55);
        for (let b = 0; b <= bars; b++) {
          const r = r0 + ((len - r0 - 0.15) * b) / bars;
          k.add('fir', slab(0.05, 0.045, sw, 0.006), { at: [-0.12, c * r - sn * (sw * 0.28), sn * r + c * (sw * 0.28)], rot: [a, 0, 0], grain: 'z', group: G });
        }
        const he = sw * 0.78;
        for (const off of [-sw * 0.22, he]) {
          k.add('fir', slab(0.05, len - r0, 0.05, 0.006), { at: [-0.12, c * ((len + r0) / 2) - sn * off, sn * ((len + r0) / 2) + c * off], rot: [a - PI / 2 + PI / 2, 0, 0], grain: 'y', group: G });
        }
        // The cloth spread over the lattice, twisted a little toward the tip as sails are weathered.
        const cloth = warp(box(0.006, len - r0 - 0.4, sw * 0.95), (v) => { v.x += Math.sin((v.y / len) * 2) * 0.02 + (v.z / sw) * 0.18 * (0.5 + v.y / len); });
        k.add('canvas', cloth, { at: [-0.16, c * ((len + r0) / 2) - sn * (sw * 0.28), sn * ((len + r0) / 2) + c * (sw * 0.28)], rot: [a - PI / 2 + PI / 2, 0, 0], grain: 'y', group: G });
      }
      s('axle-bore', 'windshaft', v3(), X, { type: 'hub', radius: 0.12, square: true });
      return { move: (g) => mover('spin', g.moving, X), measures: { sailLength: len } };
    },
  },
  vane: {
    size(def) { const [a, b] = defaultLengths(def.size); return { dims: { h: a, w: b }, checks: [chk('length (radial)', 'y', a), chk('width', 'x', b)], how: '"default 0.5 x 0.3 m" read as its length out from the hub by its width' }; },
    build(S, k, { s }) {
      const { h, w } = S.dims, t = 0.032;
      k.add('fir', slab(w, h, t, 0.006), { grain: 'y' });
      for (const sy of [-1, 1]) {
        k.add('wrought', box(w * 0.5, 0.03, t + 0.01), { at: [0, -h / 2 + 0.06 + sy * 0.03 + 0.03, 0] });
        nut(k, [-w * 0.15, -h / 2 + 0.09 + sy * 0.03, t / 2 + 0.008], 'z', 0.02);
        nut(k, [w * 0.15, -h / 2 + 0.09 + sy * 0.03, t / 2 + 0.008], 'z', 0.02);
      }
      s('bolt', 'hub', v3(0, -h / 2, 0), NY, { type: 'base' });
      return {};
    },
  },
  'weight-load': {
    size(def, P, opts) {
      const mud = opts.ref === 'counterweight' || /mud/i.test(opts.material || '');
      if (mud) { const m = param(P, 'mass_kg', 35), dd = Math.cbrt((6 * (m / 1600)) / PI); return { dims: { mud: true, d: dd, mass: m }, checks: [chk('across', 'xz', dd)], how: `a lump of dried Nile mud of the role's ${m} kg at about 1600 kg/m3 (est)` }; }
      const sz = P.size_m ? P.size_m : [0.5, 0.5, 0.5];
      return { dims: { x: sz[0], y: sz[2] ?? sz[1], z: sz[1] }, checks: [chk('length', 'x', sz[0]), chk('height', 'y', sz[2] ?? sz[1]), chk('width', 'z', sz[1])], how: '"default 0.5 m stone cube" (a role\'s size_m is length x width x height)' };
    },
    build(S, k, { s }) {
      const D = S.dims;
      if (D.mud) {
        const r = D.d / 2;
        k.add('mud', warp(sphere(r, 14, 10), (v) => { const f = 1 + 0.08 * Math.sin(v.x * 23 + v.y * 11) + 0.05 * Math.sin(v.z * 31); v.multiplyScalar(f); v.y *= v.y < 0 ? 0.8 : 1; }), {});
        k.add('palm', torus(r * 0.98, 0.009, 6, 30), { rot: [0, 0, PI / 2] });
        k.add('palm', torus(r * 0.98, 0.009, 6, 30), { rot: [PI / 2, 0, PI / 2] });
        s('rope-anchor', 'eye', v3(0, r, 0), Y, { type: 'eye' });
        s('chain-anchor', 'chain', v3(0, r, 0), Y, { type: 'eye' });
        s('rest-on', 'base', v3(0, -r * 0.8, 0), NY, { type: 'base' });
        return {};
      }
      const { x, y, z } = D;
      k.add('limestone', slab(x, y, z, Math.min(x, y, z) * 0.04), { grain: 'x' });
      // An iron eye leaded into the top, its ring lying in a sunk hole flush with the face.
      k.add('ironDark', cyl(0.05, 0.05, 0.004, 14), { at: [0, y / 2 - 0.001, 0] });
      k.add('wrought', torus(0.035, 0.008, 6, 18), { at: [0, y / 2 - 0.009, 0], rot: [PI / 2, 0, 0] });
      s('rope-anchor', 'eye', v3(0, y / 2, 0), Y, { type: 'eye' });
      s('chain-anchor', 'chain', v3(0, y / 2, 0), Y, { type: 'eye' });
      s('rest-on', 'base', v3(0, -y / 2, 0), NY, { type: 'base' });
      return {};
    },
  },
  bucket: {
    size(def, P) { const L = param(P, 'volume_L', parseLitres(def.size)); return { dims: { L }, checks: [msr('capacity (litres)', 'capacity_L', L)], how: `"default 10 L" as what it holds to the rim (a role's volume_L wins); measured from the inside of the model` }; },
    build(S, k, { s }) {
      const f = Math.cbrt(S.dims.L / 10), r1 = 0.108 * f, r2 = 0.125 * f, t = 0.004;
      const solve = (S.dims.L / 1000) / ((PI / 3) * (r1 * r1 + r1 * r2 + r2 * r2));
      const h = solve, base = 0.01;
      // Stitched leather, its rim rolled over an iron hoop, a rope bail through two holes.
      k.add('hide', lathe([[0, -h / 2 - base], [r1 + t, -h / 2 - base], [r1 + t + 0.004, -h / 2 - base + 0.01], [r2 + t, h / 2], [r2 + t + 0.008, h / 2 + 0.006], [r2 + 0.002, h / 2 + 0.014], [r2 - 0.004, h / 2 + 0.004], [r2, h / 2 - 0.004], [r1, -h / 2], [0, -h / 2]], 30));
      k.add('wrought', ring(r2 + t + 0.004, 0.004, 0.008, 30), { at: [0, h / 2 + 0.004, 0] });
      k.add('leatherDark', box(0.012, h * 0.98, 0.006), { at: [r2 * 0.98 * 0 + (r1 + r2) / 2 + t, 0, 0], rot: [0, 0, Math.atan2(r2 - r1, h)] });
      for (let i = 0; i < 9; i++) k.add('cord', box(0.016, 0.003, 0.009), { at: [(r1 + (r2 - r1) * (i / 8)) + t + 0.003, -h / 2 + (h * i) / 8 + 0.01, 0] });
      const bail = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * PI; bail.push([Math.cos(a) * (r2 + 0.01), h / 2 + 0.02 + Math.sin(a) * r2 * 1.1, 0]); }
      k.add('hemp', tubeAlong(bail, 0.007, 6, false, 24));
      s('rope-anchor', 'bail', v3(0, h / 2 + 0.02 + r2 * 1.1, 0), Y, { type: 'eye' });
      s('hook', 'hook', v3(0, h / 2 + 0.02 + r2 * 1.1, 0), Y, { type: 'eye' });
      return {
        measures: { capacity_L: (PI / 3) * h * (r1 * r1 + r1 * r2 + r2 * r2) * 1000 },
        liquids: (out) => { const L = liquid({ profile: [[r1, -h / 2], [r2, h / 2]], material: liquidMaterial('water'), name: 'water' }); out.root.add(L.mesh); return { water: L }; },
      };
    },
  },
  'trough-chute': {
    size(def, P) {
      const [L0, w0] = defaultLengths(def.size);
      const w = param(P, 'width_m', w0);
      return { dims: { L: param(P, 'length_m', L0), w }, checks: [chk('length', 'x', param(P, 'length_m', L0)), chk('width', 'z', w)], how: '"default 3 m x 0.4 m" read as length x width (a role\'s width_m wins)' };
    },
    build(S, k, { s }) {
      const { L, w } = S.dims, h = clamp(w * 0.7, 0.18, 0.4), t = 0.035;
      k.add('fir', slab(L, t, w, 0.004), { at: [0, -h / 2 + t / 2, 0], grain: 'x' });
      for (const sz of [-1, 1]) k.add('fir', slab(L, h, t, 0.004), { at: [0, 0, sz * (w / 2 - t / 2)], grain: 'x' });
      k.add('fir', slab(t, h - t, w - 2 * t, 0.004), { at: [-L / 2 + t / 2, t / 2, 0], grain: 'z' });
      for (let i = 0; i <= Math.floor(L / 0.8); i++) k.add('oak', slab(0.06, 0.05, w, 0.006), { at: [-L / 2 + 0.15 + i * 0.8, -h / 2 - 0.025, 0], grain: 'z' });
      for (const sz of [-1, 1]) k.add('pitch', box(L - t, 0.012, 0.012), { at: [0, -h / 2 + t + 0.004, sz * (w / 2 - t - 0.004)] });
      s('rest-on', 'base', v3(0, -h / 2 - 0.05, 0), NY, { type: 'base' });
      s('pipe', 'in', v3(-L / 2 + t, h / 2, 0), NX, { type: 'pipe' });
      s('pipe', 'out', v3(L / 2, -h / 2 + t, 0), X, { type: 'pipe' });
      return { liquids: (out) => { const Lq = liquid({ box: { w: L - t, d: w - 2 * t, y0: -h / 2 + t, y1: h / 2 - 0.02 }, material: liquidMaterial('water'), name: 'water' }); Lq.mesh.position.x = t / 2; out.root.add(Lq.mesh); return { water: Lq }; } };
    },
  },
  'archimedes-screw-tube': {
    size(def) {
      const [L, D] = defaultLengths(def.size);
      return { dims: { L, D }, checks: [chk('length', 'x', L), chk('diameter', 'yz', D)], how: '"default 4 m long, 0.5 m diameter" (Vitruvius: diameter L/8, core L/16, pitch about pi L/16 inside)' };
    },
    build(S, k, { s }) {
      const { L, D } = S.dims, G = 'moving', R = D / 2, hoopT = 0.006, Ro = R - hoopT, t = 0.03, staves = 14, gud = 0.06;
      const body = L - 2 * gud, core = L / 32, pitch = (PI * L) / 16;
      k.group(G);
      for (let i = 0; i < staves; i++) {
        const a = (i / staves) * TAU, rm = Ro - t / 2, wd = (TAU * rm) / staves - 0.003;
        k.add('pitchedWood', slab(body, t, wd, 0.004), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'x', group: G });
      }
      k.add('pitch', alongX(cyl(Ro - t - 0.001, Ro - t - 0.001, body, 20, true)), { group: G });
      k.add('pitchedWood', alongX(cyl(core, core, body, 14)), { group: G });
      for (const sx of [-1, 1]) {
        for (let b = 0; b < 8; b++) k.add('pitchedWood', helix(core, Ro - t, pitch, 0.4, 0.035, 0.02, { a0: (b / 8) * TAU, seg: 20, x0: sx < 0 ? -body / 2 : body / 2 - 0.4 }), { group: G });
        k.add('wrought', alongX(cyl(0.026, 0.03, gud + 0.02, 10)), { at: [sx * (body / 2 + gud / 2), 0, 0], group: G });
        k.add('wrought', alongX(ring(core + 0.004, 0.006, 0.03, 16)), { at: [sx * (body / 2 - 0.02), 0, 0], group: G });
      }
      for (let i = 0; i < 6; i++) band(k, -body / 2 + 0.12 + ((body - 0.24) * i) / 5, R, 0.05, hoopT * 2, { group: G });
      s('axle-end', 'lower', v3(-L / 2 + gud / 2, 0, 0), X, { type: 'shaft', radius: 0.028 });
      s('axle-end', 'upper', v3(L / 2 - gud / 2, 0, 0), X, { type: 'shaft', radius: 0.028 });
      s('crank or treadwheel', 'drive', v3(L / 2 - gud / 2, 0, 0), X, { type: 'shaft' });
      return { move: (g) => mover('spin', g.moving, X), measures: { pitch, core: 2 * core } };
    },
  },
  'screw-press': {
    size(def) { const ls = defaultLengths(def.size); return { dims: { d: ls[0], pitch: ls[1] }, checks: [msr('thread diameter', 'd', ls[0])], how: '"default 0.15 m diameter, 60 mm pitch": the diameter over the thread; the threaded length ruled 0.9 m (est)' }; },
    build(S, k, { s }) {
      const { d, pitch } = S.dims, G = 'moving', R = d / 2, rc = R * 0.7, Lt = 0.9, head = 0.26;
      k.group(G);
      k.add('olive', alongX(cyl(rc, rc, Lt, 18, false, 6)), { group: G });
      k.add('olive', helix(rc - 0.002, R, pitch, Lt * 0.97, pitch * 0.55, pitch * 0.14, { seg: 24 }), { group: G });
      k.add('olive', alongX(cyl(R * 0.95, R * 0.95, 0.3, 18)), { at: [Lt / 2 + 0.15, 0, 0], group: G });
      k.add('olive', slab(head, R * 3.2, R * 3.2, 0.02), { at: [Lt / 2 + 0.3 + head / 2, 0, 0], group: G });
      for (const [rx, y] of [[0, 1], [PI / 2, 0]]) k.add('ironDark', alongZ(cyl(0.024, 0.024, R * 3.25, 10)), { at: [Lt / 2 + 0.3 + head * (y ? 0.3 : 0.7), 0, 0], rot: [rx, 0, 0], group: G });
      band(k, Lt / 2 + 0.3 + 0.02, R * 1.6 * 1.35, 0.03, 0.008, { group: G, seg: 4 });
      s('mesh', 'thread', v3(0, 0, 0), X, { radius: R, pitch, nut: true });
      s('lever', 'lever', v3(Lt / 2 + 0.3 + head * 0.3, 0, 0), Z, { type: 'lever-hole', radius: 0.024 });
      return { move: (g) => mover('spin', g.moving, X), measures: { d, pitch }, rest: AXIS_UP };
    },
  },
  treadwheel: {
    size(def, P) {
      const [D0, W0] = defaultLengths(def.size);
      const d = param(P, 'diameter_m', D0);
      return { dims: { d, w: param(P, 'width_m', W0) }, checks: [chk('diameter', 'yz', d), chk('width', 'x', param(P, 'width_m', W0))], how: '"default 4 m, 1.2 m wide" read as diameter and width' };
    },
    build(S, k, { s }) {
      const { d, w } = S.dims, R = d / 2, G = 'moving', rimT = 0.12, rimW = 0.1, hub = 0.2, spokes = 8;
      k.group(G);
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - rimW / 2);
        k.add('oak', alongX(ring(R - rimT / 2, rimT / 2, rimW / 2, 56)), { at: [x, 0, 0], group: G });
        k.add('oak', slab(rimW * 1.6, hub * 2, hub * 2, 0.02), { at: [x * 0.96, 0, 0], group: G });
        for (let i = 0; i < spokes; i++) {
          const a = (i / spokes) * TAU, len = R - rimT - hub + 0.04, rm = hub + len / 2 - 0.02;
          k.add('oakOld', slab(0.08, len, 0.1, 0.01), { at: [x, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'y', group: G });
          const ra = R - rimT - 0.02;
          k.add('wrought', box(rimW + 0.012, 0.16, 0.11), { at: [x, Math.cos(a) * ra, Math.sin(a) * ra], rot: [a, 0, 0], group: G });
        }
      }
      // The tread: boards across the inside of the rims, a hand's breadth apart.
      const boards = Math.round((TAU * (R - rimT)) / 0.3);
      for (let i = 0; i < boards; i++) {
        const a = (i / boards) * TAU, rr = R - rimT - 0.015;
        k.add('fir', slab(w, 0.03, 0.2, 0.005), { at: [0, Math.cos(a) * rr, Math.sin(a) * rr], rot: [a, 0, 0], grain: 'x', group: G });
      }
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: hub * 0.5, square: true });
      return { move: (g) => mover('spin', g.moving, X), measures: { boards } };
    },
  },
  belt: {
    size(def, P) {
      const w = param(P, 'width_m', parseLength(defaultClause2(def.size))), t = lengths(def.size).find((x) => x.v <= 0.01)?.v ?? 0.005;
      return { dims: { w, t }, checks: [chk('width', 'x', w)], how: '"default 100 mm" wide and "5 mm thick"; shown as a loop round two 0.6 m pulleys 1.5 m apart' };
    },
    build(S, k, { s }) {
      const { w, t } = S.dims, r = 0.3, c = 0.75, pts = [];
      // A stadium in (y, z), counter-clockwise so the thickness goes outward.
      for (let i = 0; i < 20; i++) { const f = (i / 20) * PI; pts.push([r * Math.cos(f), c + r * Math.sin(f)]); }
      for (let i = 0; i < 20; i++) { const f = PI + (i / 20) * PI; pts.push([r * Math.cos(f), -c + r * Math.sin(f)]); }
      k.add('tan', ribbon(pts, w, t, true));
      // The laced joint.
      for (let i = 0; i < 5; i++) k.add('leatherDark', box(0.008, 0.003, 0.03), { at: [-w / 2 + (w * (i + 0.5)) / 5, -r - t - 0.001, 0.1] });
      s('belt-face', 'faceA', v3(0, 0, c), X, { type: 'belt', radius: r });
      s('belt-face', 'faceB', v3(0, 0, -c), X, { type: 'belt', radius: r });
      return { measures: { thickness: t } };
    },
  },
  'belt-pulley': {
    size(def, P) { const d = param(P, 'diameter_m', parseLength(def.size)); return { dims: { d }, checks: [chk('diameter', 'yz', d)], how: '"default 0.6 m" over the crowned face' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, G = 'moving', fw = clamp(R * 0.45, 0.06, 0.3), rimT = clamp(R * 0.12, 0.025, 0.08), hub = clamp(R * 0.22, 0.05, 0.2);
      k.group(G);
      k.add('elm', alongX(lathe([[R - rimT, -fw / 2], [R - 0.004, -fw / 2], [R, -fw * 0.3], [R, fw * 0.3], [R - 0.004, fw / 2], [R - rimT, fw / 2], [R - rimT, -fw / 2]], 48)), { group: G });
      k.add('elm', alongX(lathe([[hub * 0.35, -fw * 0.6], [hub, -fw * 0.55], [hub, fw * 0.55], [hub * 0.35, fw * 0.6], [hub * 0.35, -fw * 0.6]], 20)), { group: G });
      for (const sx of [-1, 1]) band(k, sx * fw * 0.5, hub + 0.005, 0.02, 0.007, { group: G });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, len = R - rimT - hub + 0.02, rm = hub + len / 2 - 0.01;
        k.add('oak', slab(fw * 0.35, len, R * 0.12, 0.006), { at: [0, Math.cos(a) * rm, Math.sin(a) * rm], rot: [a, 0, 0], grain: 'y', group: G });
      }
      s('axle-bore', 'hub', v3(), X, { type: 'hub', radius: hub * 0.35, keyed: true });
      s('belt-face', 'face', v3(0, R, 0), Y, { type: 'belt', radius: R });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
  frame: {
    size(def, P) {
      if (param(P, 'length_m', 0) >= 4) { const L = param(P, 'length_m'); return { dims: { sheer: true, L, t: param(P, 'thickness_m', 0.28) }, checks: [chk('height', 'y', L * Math.cos(Math.asin(0.18)))], how: 'sheer legs from the role: two timbers of length_m, splayed at the foot' }; }
      const [x0, z0, y0] = defaultLengths(def.size);
      // A role's width_m (the span along x), height_m and depth_m win (the screw's frame is 4.6 x 3.4 m).
      const x = param(P, 'width_m', x0), y = param(P, 'height_m', y0), z = param(P, 'depth_m', z0);
      return { dims: { x, y, z }, checks: [chk('length', 'x', x), chk('height', 'y', y), chk('width', 'z', z)], how: '"default 2 x 1 x 1.5 m" read as length x width x height; a role\'s width_m, height_m and depth_m win' };
    },
    build(S, k, { s }) {
      const D = S.dims;
      if (D.sheer) {
        const { L, t } = D, spread = 0.18, H = L * Math.cos(Math.asin(spread)), foot = L * spread;
        for (const sz of [-1, 1]) {
          k.add('fir', warp(slab(t, L, t, 0.02), (v) => { const u = (v.y + L / 2) / L; v.x *= 1 - 0.25 * u; v.z *= 1 - 0.25 * u; }), { at: [0, 0, sz * foot / 2], rot: [sz * Math.asin(spread), 0, 0], grain: 'y' });
          k.add('oakOld', slab(t * 2, t * 0.6, t * 2, 0.02), { at: [0, -H / 2 + t * 0.3, sz * foot], grain: 'x' });
        }
        k.add('oak', slab(t * 0.6, t * 0.6, foot * 0.7, 0.01), { at: [0, -H / 2 + H * 0.3, 0], grain: 'z' });
        for (let i = 0; i < 6; i++) k.add('hemp', torus(t * 0.62, 0.014, 6, 16), { at: [0, H / 2 - 0.35 - i * 0.035, 0], rot: [PI / 2, 0, 0] });
        s('bolt', 'head', v3(0, H / 2 - 0.2, 0), Y, { type: 'eye' });
        s('peg', 'crossbar', v3(0, -H / 2 + H * 0.3, 0), Z, { type: 'peg' });
        s('bearing-seat', 'seat', v3(0, -H / 2 + H * 0.3 + t * 0.3, 0), Y, { type: 'top' });
        s('rest-on', 'feet', v3(0, -H / 2, 0), NY, { type: 'base' });
        return {};
      }
      // Timbers heavier for a bigger frame; the knee braces in proportion.
      const { x: L, y: H, z: W } = D, t = clamp(Math.max(L, H) * 0.045, 0.14, 0.24), kb = clamp(Math.min(L, H) * 0.2, 0.45, 0.8);
      const px = L / 2 - t / 2, pz = W / 2 - t / 2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('oak', slab(t, H - 2 * t, t, 0.01), { at: [sx * px, 0, sz * pz], grain: 'y' });
      for (const sz of [-1, 1]) {
        k.add('oak', slab(L, t, t, 0.01), { at: [0, H / 2 - t / 2, sz * pz], grain: 'x' });
        k.add('oakOld', slab(L, t, t, 0.01), { at: [0, -H / 2 + t / 2, sz * pz], grain: 'x' });
        for (const sx of [-1, 1]) {
          const bl = Math.hypot(kb, kb);
          k.add('oak', slab(bl, t * 0.7, t * 0.7, 0.008), { at: [sx * (px - kb / 2 - t / 2), H / 2 - t - kb / 2, sz * pz], rot: [0, 0, sx * PI / 4], grain: 'x' });
          for (const y of [H / 2 - t / 2, -H / 2 + t / 2]) peg(k, [sx * px, y, sz * (W / 2 + 0.004)], 'z', 0.014);
        }
      }
      for (const sx of [-1, 1]) {
        k.add('oak', slab(t, t, W - 2 * t, 0.01), { at: [sx * px, H / 2 - t / 2, 0], grain: 'z' });
        k.add('oakOld', slab(t, t, W - 2 * t, 0.01), { at: [sx * px, -H / 2 + t / 2, 0], grain: 'z' });
        k.add('wrought', box(0.008, t * 1.6, t * 0.5), { at: [sx * (L / 2 + 0.004), H / 2 - t * 0.8, 0] });
        nut(k, [sx * (L / 2 + 0.012), H / 2 - t * 0.5, 0], 'x', 0.026);
      }
      s('bearing-seat', 'seatL', v3(-px, H / 2, 0), Y, { type: 'top' });
      s('bearing-seat', 'seatR', v3(px, H / 2, 0), Y, { type: 'top' });
      s('bolt', 'bolt', v3(L / 2, H / 2 - t * 0.5, 0), X, { type: 'bolt' });
      s('peg', 'peg', v3(0, H / 2 - t / 2, W / 2), Z, { type: 'peg' });
      s('rest-on', 'base', v3(0, -H / 2, 0), NY, { type: 'base' });
      s('rest-on', 'top', v3(0, H / 2, 0), Y, { type: 'top' });
      return {};
    },
  },
  post: {
    size(def, P) { const [w, h] = defaultLengths(def.size); return { dims: { w, h: param(P, 'height_m', h) }, checks: [chk('height', 'y', param(P, 'height_m', h)), chk('section', 'xz', w)], how: '"default 0.2 m x 2.5 m" read as section x height' }; },
    build(S, k, { s }) {
      const { w, h } = S.dims, fork = 0.3, ten = 0.1;
      k.add('oakOld', slab(w, h - fork - ten, w, 0.012), { at: [0, -h / 2 + ten + (h - fork - ten) / 2, 0], grain: 'y' });
      k.add('oakDark', slab(w * 0.5, ten, w * 0.5, 0.006), { at: [0, -h / 2 + ten / 2, 0], grain: 'y' });
      // A forked head: two cheeks with a slot between, a pin hole through them.
      for (const sx of [-1, 1]) k.add('oakOld', slab(w * 0.32, fork, w, 0.01), { at: [sx * w * 0.34, h / 2 - fork / 2, 0], grain: 'y' });
      k.add('oakDark', alongX(cyl(0.022, 0.022, w * 1.02, 10)), { at: [0, h / 2 - 0.1, 0], rot: [0, PI / 2, 0] });
      for (const sx of [-1, 1]) k.add('ironDark', alongX(cyl(0.018, 0.018, 0.003, 8)), { at: [sx * (w / 2 + 0.0015), -h / 2 + h * 0.45, 0] });
      s('peg', 'foot', v3(0, -h / 2, 0), NY, { type: 'base' });
      s('hinge', 'fork', v3(0, h / 2 - 0.1, 0), Z, { type: 'fulcrum', slot: w * 0.36 });
      s('bolt', 'bolt', v3(w / 2, -h / 2 + h * 0.45, 0), X, { type: 'bolt' });
      return {};
    },
  },
  base: {
    size(def) { const [x, z, y] = defaultLengths(def.size); return { dims: { x, y, z }, checks: [chk('length', 'x', x), chk('width', 'z', z), chk('height', 'y', y)], how: '"default 1 x 1 x 0.3 m stone" read as length x width x height' }; },
    build(S, k, { s }) {
      const { x, y, z } = S.dims, m = 0.12, dep = 0.08;
      k.add('sandstone', slab(x, y - dep, z, 0.02), { at: [0, -dep / 2, 0], grain: 'x' });
      // The top course round a square mortise for a post's peg.
      for (const [w, d, px, pz] of [[x, (z - m) / 2, 0, (z + m) / 4], [x, (z - m) / 2, 0, -(z + m) / 4], [(x - m) / 2, m, (x + m) / 4, 0], [(x - m) / 2, m, -(x + m) / 4, 0]]) k.add('sandstone', slab(w, dep, d, 0.012), { at: [px, y / 2 - dep / 2, pz], grain: 'x' });
      for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('lead', cyl(0.022, 0.022, 0.006, 10), { at: [px * x * 0.36, y / 2 + 0.001, pz * z * 0.36] });
      s('rest-on', 'ground', v3(0, -y / 2, 0), NY, { type: 'base' });
      s('peg', 'mortise', v3(0, y / 2, 0), Y, { type: 'top', size: m });
      s('bolt', 'bolt', v3(x * 0.36, y / 2, z * 0.36), Y, { type: 'bolt' });
      return {};
    },
  },
  ramp: {
    size(def) { const [L, rise] = defaultLengths(def.size); return { dims: { L, rise }, checks: [chk('length', 'x', L), chk('rise', 'y', rise)], how: '"default 10 m long, 1 m rise" (the length along the ground); its width ruled 2 m (est)' }; },
    build(S, k, { s }) {
      const { L, rise } = S.dims, W = 2, wallT = 0.36;
      const tri = (w) => extrude([[-L / 2, -rise / 2], [L / 2, -rise / 2], [L / 2, rise / 2], [L / 2 - 0.2, rise / 2]], w);
      for (const sz of [-1, 1]) k.add('mudbrick', tri(wallT), { at: [0, 0, sz * (W / 2 - wallT / 2)], grain: 'x' });
      k.add('mud', tri(W - 2 * wallT), { grain: 'x' });
      const ang = Math.atan2(rise, L);
      for (let i = 0; i < Math.floor(L / 0.6); i++) {
        const xx = -L / 2 + 0.5 + i * 0.6, yy = -rise / 2 + ((xx + L / 2) / L) * rise;
        if (xx > L / 2 - 0.3) break;
        k.add('oakOld', slab(0.14, 0.07, W - 0.3, 0.012), { at: [xx, yy + 0.02, 0], rot: [0, 0, ang], grain: 'z' });
      }
      s('rest-on', 'ground', v3(0, -rise / 2, 0), NY, { type: 'base' });
      s('carries sledges', 'slope', v3(0, 0, 0), v3(-Math.sin(ang), Math.cos(ang), 0), { type: 'top', slope: rise / L });
      return {};
    },
  },
  sledge: {
    size(def, P) { const [x, z] = P.size_m ?? defaultLengths(def.size); return { dims: { x, z }, checks: [chk('length', 'x', x), chk('width', 'z', z)], how: '"default 2.5 x 1 m" (a role\'s size_m wins) read as length x width' }; },
    build(S, k, { s }) {
      const { x: L, z: W } = S.dims, rh = 0.18, rw = 0.13, up = 0.22;
      const side = [[-L / 2, -rh / 2], [L / 2 - 0.35, -rh / 2], [L / 2 - 0.12, -rh / 2 + 0.06], [L / 2, -rh / 2 + up], [L / 2 - 0.06, -rh / 2 + up + 0.06], [L / 2 - 0.3, rh / 2], [-L / 2, rh / 2]];
      for (const sz of [-1, 1]) k.add('oak', extrude(side, rw, [], 0.008), { at: [0, -0.04, sz * (W / 2 - rw / 2)], grain: 'x' });
      const n = Math.max(3, Math.round(L / 0.5));
      for (let i = 0; i < n; i++) {
        const xx = -L / 2 + 0.2 + ((L - 0.7) * i) / (n - 1);
        k.add('oakOld', slab(0.12, 0.08, W, 0.01), { at: [xx, -0.04 + rh / 2 + 0.04, 0], grain: 'z' });
        for (const sz of [-1, 1]) {
          for (let j = 0; j < 3; j++) k.add('palm', torus(0.075, 0.008, 5, 12), { at: [xx + (j - 1) * 0.022, -0.04 + rh / 2, sz * (W / 2 - rw / 2)], rot: [0, PI / 2, 0], scale: [1, 0.9, 1.3] });
          peg(k, [xx, -0.04 + rh / 2 + 0.081, sz * (W / 2 - rw / 2)], 'y', 0.014);
        }
      }
      for (const sz of [-1, 1]) s('rope-anchor', sz < 0 ? 'towL' : 'towR', v3(L / 2 - 0.08, -0.04 + up - 0.02, sz * (W / 2 - rw / 2)), X, { type: 'eye' });
      s('rest-on', 'runners', v3(0, -0.04 - rh / 2, 0), NY, { type: 'base' });
      s('rest-on', 'deck', v3(0, -0.04 + rh / 2 + 0.08, 0), Y, { type: 'top' });
      return {};
    },
  },
  roller: {
    size(def) { const [d, L] = defaultLengths(def.size); return { dims: { d, L }, checks: [chk('length', 'x', L), chk('diameter', 'yz', d)], how: '"default 0.2 m x 1.2 m" read as diameter x length' }; },
    build(S, k, { s }) {
      const { d, L } = S.dims, G = 'moving';
      k.group(G);
      k.add('oakOld', warp(alongX(cyl(d / 2, d / 2, L, 14, false, 4)), (v) => { const a = Math.atan2(v.z, v.y); const f = 1 - 0.025 * (1 + Math.sin(a * 5 + v.x * 3)); v.y *= f; v.z *= f; }), { group: G });
      for (const [x, a] of [[-0.3, 0.4], [0.25, 2.5], [0.1, 4.4]]) k.add('bark', alongX(cyl(d / 2 + 0.003, d / 2 + 0.003, 0.16, 6, true)), { at: [x * L, 0, 0], rot: [a, 0, 0], scale: [1, 1, 1] });
      for (const sx of [-1, 1]) k.add('oakDark', alongX(cyl(d / 2 * 0.97, d / 2 * 0.97, 0.004, 14)), { at: [sx * L / 2, 0, 0], group: G });
      s('rest-on', 'under', v3(0, -d / 2, 0), NY, { type: 'base' });
      s('rest-on', 'over', v3(0, d / 2, 0), Y, { type: 'top' });
      return { move: (g) => mover('spin', g.moving, X) };
    },
  },
};

// The engine house's bob wall: rubble masonry in rough courses with dressed quoins at the corners,
// a timber wall plate along the top and the beam's two cast-iron plummer blocks on oak sole pieces,
// their brasses at the very top, where the gudgeon turns (the solver's pivot).
function bobWall(S, k, s) {
  const { h, t, w } = S.dims, top = 0.5, mh = h - top, r = rng2(1712);
  const course = 0.3, rows = Math.round(mh / course), ch = mh / rows;
  k.add('mortar', box(t - 0.03, mh - 0.02, w - 0.03), { at: [0, -h / 2 + mh / 2, 0] });
  for (let row = 0; row < rows; row++) {
    const y = -h / 2 + ch / 2 + row * ch;
    // Quoins: long and short dressed stones in turn at each corner.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const long = (row % 2 === 0) === (sz > 0), qx = long ? 0.62 : 0.36, qz = long ? 0.36 : 0.62;
      k.add('granite', slab(qx, ch - 0.012, qz, 0.012), { at: [sx * (t / 2 - qx / 2), y, sz * (w / 2 - qz / 2)], grain: 'x' });
    }
    // Rubble between the quoins on the two long faces, and the two ends.
    for (const sx of [-1, 1]) {
      let z = -w / 2 + 0.5;
      while (z < w / 2 - 0.5) {
        const len = Math.min(0.3 + r() * 0.35, w / 2 - 0.5 - z);
        if (len > 0.06) k.add(r() < 0.3 ? 'flagstone' : 'sandstone', slab(0.2, ch - 0.02 - r() * 0.03, len - 0.015, 0.02), { at: [sx * (t / 2 - 0.1 + r() * 0.012), y + (r() - 0.5) * 0.02, z + len / 2], grain: 'z' });
        z += len;
      }
    }
    for (const sz of [-1, 1]) {
      let x = -t / 2 + 0.5;
      while (x < t / 2 - 0.5) {
        const len = Math.min(0.28 + r() * 0.3, t / 2 - 0.5 - x);
        if (len > 0.06) k.add('sandstone', slab(len - 0.015, ch - 0.02 - r() * 0.03, 0.2, 0.02), { at: [x + len / 2, y, sz * (w / 2 - 0.1 + r() * 0.012)], grain: 'x' });
        x += len;
      }
    }
  }
  // The wall plate and the plummer blocks.
  k.add('oakOld', slab(t * 0.9, 0.14, w * 0.96, 0.012), { at: [0, -h / 2 + mh + 0.07, 0], grain: 'z' });
  // The blocks stand either side of the beam, under its gudgeon's ends (the beam is about 0.5 m wide).
  for (const sz of [-1, 1]) {
    const bz = sz * 0.37, by = -h / 2 + mh + 0.14, ped = h / 2 - 0.06 - (by + 0.12);
    k.add('cast', slab(0.5, 0.12, 0.22, 0.01), { at: [0, by + 0.06, bz] });
    k.add('cast', slab(0.26, ped, 0.2, 0.012), { at: [0, by + 0.12 + ped / 2, bz] });
    k.add('brass', alongZ(cyl(0.075, 0.075, 0.16, 16)), { at: [0, h / 2, bz] });
    for (const sx of [-1, 1]) nut(k, [sx * 0.19, by + 0.13, bz], 'y', 0.03, { look: 'wrought' });
  }
  s('hinge', 'pivot', v3(0, h / 2, 0), Z, { type: 'fulcrum' });
  s('rest-on', 'base', v3(0, -h / 2, 0), NY, { type: 'base' });
  return {};
}
function rng2(seed) { let x = seed; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }

function defaultClause2(str) { const i = str.indexOf('default'); return i < 0 ? str : str.slice(i + 7); }

/** A sheave's turned profile with a rope groove (along y, to be laid along x). */
export function sheaveGeo(R, t, gd) {
  const pts = [[R * 0.15, -t / 2], [R * 0.95, -t / 2], [R, -t / 2 + t * 0.12], [R, -t * 0.3], [R - gd * 0.6, -t * 0.22], [R - gd, -t * 0.08], [R - gd, t * 0.08], [R - gd * 0.6, t * 0.22], [R, t * 0.3], [R, t / 2 - t * 0.12], [R * 0.95, t / 2], [R * 0.15, t / 2], [R * 0.15, -t / 2]];
  return lathe(pts, 32);
}

function blockSize(def, P) {
  const n = P.sheaves ?? parseCount(def.size, ['sheaves']) ?? 2;
  const d = param(P, 'sheave_m', lengths(def.size)[0]?.v ?? 0.25);
  return { dims: { n, d }, checks: [msr('sheave diameter', 'sheave', d)], how: `"default 2 sheaves of 0.25 m" (a role's sheaves and sheave_m win)` };
}
function blockBuild(S, k, { s }, moving) {
  const { n, d } = S.dims, R = d / 2, t = R * 0.36, ch = 0.03, G = 'sheaves';
  const W = n * t + (n + 1) * ch + 0.01, H = d + 0.14, D = d * 0.82;
  k.group(G);
  for (let i = 0; i <= n; i++) {
    const x = -W / 2 + ch / 2 + i * (t + ch + 0.01 / n);
    k.add('elm', warp(slab(ch, H, D, ch * 0.4), (v) => { const u = v.y / (H / 2); v.z *= 1 - 0.22 * u * u; }), { at: [x, 0, 0], grain: 'y' });
  }
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + ch + t / 2 + i * (t + ch + 0.01 / n);
    k.add('lignum', alongX(sheaveGeo(R, t * 0.92, R * 0.16)), { at: [x, 0, 0], group: G });
    s('rope-groove', `groove${i}`, v3(x, R * 0.84, 0), Y, { type: 'groove', radius: R * 0.84 });
  }
  k.add('wrought', alongX(cyl(R * 0.1, R * 0.1, W + 0.04, 10)));
  for (const sx of [-1, 1]) {
    k.add('wrought', box(0.012, H + 0.03, 0.05), { at: [sx * (W / 2 + 0.006), 0, 0] });
    k.add('wrought', alongX(cyl(R * 0.17, R * 0.17, 0.01, 8)), { at: [sx * (W / 2 + 0.017), 0, 0] });
  }
  k.add('wrought', box(W + 0.024, 0.014, 0.05), { at: [0, H / 2 + 0.022, 0] });
  k.add('wrought', box(W + 0.024, 0.014, 0.05), { at: [0, -H / 2 - 0.022, 0] });
  const hookAt = moving ? -H / 2 - 0.03 : H / 2 + 0.03, eyeAt = moving ? H / 2 + 0.04 : -H / 2 - 0.04;
  hook(k, [0, hookAt, 0], clamp(d * 0.75, 0.12, 0.3), 0.012, { down: moving });
  k.add('wrought', torus(0.03, 0.008, 6, 14), { at: [0, eyeAt + (moving ? 0.02 : -0.02), 0], rot: [0, PI / 2, 0] });
  s('rope-anchor', 'becket', v3(0, eyeAt + (moving ? 0.03 : -0.03), 0), moving ? Y : NY, { type: 'eye' });
  if (moving) s('hook', 'hook', v3(0, hookAt - clamp(d * 0.75, 0.12, 0.3) * 0.7, 0), NY, { type: 'hook' });
  else s('bolt or hook', 'hook', v3(0, hookAt + clamp(d * 0.75, 0.12, 0.3) * 0.8, 0), Y, { type: 'hook' });
  return { move: (g) => mover('spin', g.sheaves, X), measures: { sheave: d } };
}
