// The steam age's parts (docs/data/parts.json: the catalogue's boiler, firebox, condenser,
// cylinder, piston and valves, and the Newcomen and Watt engines' arch heads, pump rods, mine pump,
// cisterns, pipes, plug tree, spring beams, steam jacket, cylinder cover, piston rod and air pump).
// Several of these have no number in the catalogue ("fits its pipe", "small", ""); each says what
// it was sized from, and those rulings are marked (est).
import {
  box, slab, cyl, lathe, ring, torus, sphere, extrude, tubeAlong, alongX, alongZ, warp, liquid, mover,
  v3, X, Y, Z, NX, NY, NZ, PI, TAU,
} from './build.js';
import { defaultLengths, parseLength, param, lengths } from './parts-size.js';
import { liquidMaterial, emberMaterial } from './materials.js';
import { chk, msr, gap, clamp, band, nut, peg } from './parts-mech.js';

/** The catalogue pipe's bore, ruled (the catalogue's pipe has no size): a 4-inch lead pipe. */
export const PIPE_BORE = 0.1;
const ARCH_RADIUS = 3.5; // half the Newcomen great beam's 7 m (inventions.json: length_m 6-8)

// A ring of nuts round a flange (axis y), at radius r and height y.
function boltCircle(k, r, y, n, s = 0.028, look = 'wrought', group) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; nut(k, [Math.cos(a) * r, y, Math.sin(a) * r], 'y', s, { look, group }); } }
// A pipe stub along an axis from a point, with a flange at its end.
function stub(k, look, at, dir, len, r, flange = 1.6, wall = 0.008) {
  const g = lathe([[r - wall, 0], [r, 0], [r, len - 0.02], [r * flange, len - 0.02], [r * flange, len], [r - wall, len], [r - wall, 0]], 16);
  const rot = dir === 'x' ? [0, 0, -PI / 2] : dir === '-x' ? [0, 0, PI / 2] : dir === 'z' ? [PI / 2, 0, 0] : dir === '-z' ? [-PI / 2, 0, 0] : dir === '-y' ? [PI, 0, 0] : [0, 0, 0];
  k.add(look, g, { at, rot });
}
// Rows of rivet heads on a turned surface: at height y and radius r (head axis radial).
function rivetRing(k, r, y, n, look = 'copper', size = 0.009) {
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.add(look, alongX(cyl(size, size * 1.1, 0.006, 6)), { at: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [0, -a, 0] }); }
}
let glows = 0;

export const STEAM = {
  boiler: {
    size(def, P) { const d = param(P, 'diameter_m', parseLength(def.size)); return { dims: { d }, checks: [chk('diameter', 'xz', d)], how: '"default 1.7 m haystack" (a role\'s diameter_m [1.5, 1.8] wins) across the shell; as tall as it is wide (est)' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, H = S.dims.d, y0 = -H / 2, yj = y0 + 0.56 * H;
      // A haystack: a copper shell dished up underneath for the fire, a lead dome on top.
      k.add('copper', lathe([[0, y0 + 0.28 * R], [R * 0.6, y0 + 0.12 * R], [R * 0.9, y0 + 0.01], [R * 0.97, y0], [R, y0 + 0.2 * H], [R * 0.995, y0 + 0.4 * H], [R * 0.975, yj]], 48));
      k.add('lead', lathe([[R * 0.975, yj], [R * 0.93, yj + 0.12 * H], [R * 0.78, yj + 0.25 * H], [R * 0.5, yj + 0.38 * H], [R * 0.2, H / 2 - 0.01], [0, H / 2]], 48));
      k.add('lead', torus(R * 0.977, 0.018, 6, 48), { at: [0, yj, 0], rot: [PI / 2, 0, 0] });
      rivetRing(k, R * 0.999, y0 + 0.2 * H, 40);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; for (let j = 0; j < 7; j++) { const y = y0 + 0.04 * H + j * 0.075 * H, rr = R * (0.97 + 0.03 * Math.sin(((y - y0) / (yj - y0)) * PI)); k.add('copper', alongX(cyl(0.009, 0.01, 0.006, 6)), { at: [Math.cos(a) * rr, y, Math.sin(a) * rr], rot: [0, -a, 0] }); } }
      // The steam pipe up to the cylinder, the feed funnel, two try-cocks, a weighted safety valve and the man-lid.
      stub(k, 'copper', [0, H / 2 - 0.02, 0], 'y', 0.25, 0.09);
      k.add('lead', tubeAlong([[R * 0.45, yj + 0.28 * H, 0], [R * 0.45, H / 2 + 0.25, 0], [R * 0.47, H / 2 + 0.5, 0]], 0.025, 8, false, 8));
      k.add('lead', lathe([[0.025, 0], [0.09, 0.14], [0.095, 0.15], [0.03, 0.01]], 14), { at: [R * 0.47, H / 2 + 0.5, 0] });
      for (const [a, y] of [[2.2, yj + 0.2 * H], [2.5, yj + 0.08 * H]]) {
        const rr = R * (y > yj + 0.1 * H ? 0.8 : 0.93);
        k.add('brass', alongX(cyl(0.012, 0.012, 0.12, 8)), { at: [Math.cos(a) * (rr + 0.05), y, Math.sin(a) * (rr + 0.05)], rot: [0, -a, 0] });
        k.add('brass', cyl(0.02, 0.02, 0.05, 8), { at: [Math.cos(a) * (rr + 0.09), y, Math.sin(a) * (rr + 0.09)] });
      }
      k.add('brass', cyl(0.05, 0.06, 0.08, 14), { at: [-R * 0.35, yj + 0.3 * H, R * 0.2] });
      k.add('lead', cyl(0.07, 0.07, 0.05, 14), { at: [-R * 0.35, yj + 0.3 * H + 0.07, R * 0.2] });
      k.add('cast', cyl(0.2, 0.2, 0.03, 20), { at: [R * 0.1, yj + 0.33 * H, -R * 0.45], rot: [-0.5, 0, 0] });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; nut(k, [R * 0.1 + Math.cos(a) * 0.17, yj + 0.33 * H + 0.02 + Math.sin(a) * 0.17 * 0.48, -R * 0.45 + Math.sin(a) * 0.17 * 0.88], 'y', 0.022); }
      s('rest-on', 'setting', v3(0, y0, 0), NY, { type: 'base', radius: R * 0.97 });
      s('pipe', 'steam', v3(0, H / 2 + 0.23, 0), Y, { type: 'pipe', bore: 0.164 });
      s('pipe', 'feed', v3(R * 0.47, H / 2 + 0.65, 0), Y, { type: 'pipe', bore: 0.05 });
      return {};
    },
  },
  firebox: {
    size(def) { const g = parseLength(def.size); return { dims: { grate: g }, checks: [msr('grate', 'grate', g)], how: `"default 1 m grate": fire bars 1 m long in a round brick setting sized to carry the 1.7 m boiler` }; },
    build(S, k, { s }) {
      const g = S.dims.grate, Ro = 0.95, Ri = 0.62, H = 1.1, y0 = -H / 2, yg = y0 + 0.45;
      const band2 = (look, ya, yb, gapW = 0) => {
        const ga = gapW ? (gapW / Ri) : 0;
        k.add(look, lathe([[Ri, ya], [Ro, ya], [Ro, yb], [Ri, yb], [Ri, ya]], 40, PI / 2 + ga / 2, TAU - ga));
        if (gapW) for (const sgn of [-1, 1]) { const a = PI / 2 + (sgn * ga) / 2; k.add('fireBrick', box(0.02, yb - ya, Ro - Ri), { at: [Math.sin(a) * (Ri + Ro) / 2, (ya + yb) / 2, Math.cos(a) * (Ri + Ro) / 2], rot: [0, a, 0] }); }
      };
      band2('brickwork', y0, y0 + 0.36, 0.46);
      band2('brickwork', y0 + 0.36, yg, 0);
      band2('brickwork', yg, yg + 0.36, 0.42);
      band2('brickwork', yg + 0.36, H / 2, 0);
      k.add('brickSooty', lathe([[Ri - 0.002, y0], [Ri - 0.002, H / 2]], 40));
      k.add('brickwork', lathe([[Ro, H / 2 - 0.08], [Ro + 0.03, H / 2 - 0.06], [Ro + 0.03, H / 2], [Ro, H / 2]], 40));
      // The iron door frame and a door standing open, the bearers and fire bars, the fire on them.
      for (const [w, h, y, z] of [[0.04, 0.42, yg + 0.18, 0.23], [0.04, 0.42, yg + 0.18, -0.23], [0.04, 0.05, yg + 0.385, 0]]) k.add('cast', box(w, h, z ? 0.04 : 0.5), { at: [Ro + 0.01, y, z] });
      k.add('cast', slab(0.03, 0.38, 0.42, 0.006), { at: [Ro + 0.17, yg + 0.18, 0.4], rot: [0, -1.2, 0] });
      for (const sz of [-1, 1]) k.add('cast', box(0.06, 0.05, g + 0.1), { at: [sz * (g / 2 - 0.02), yg, 0], rot: [0, PI / 2, 0] });
      for (let i = 0; i < 11; i++) k.add('wrought', box(g, 0.035, 0.025), { at: [0, yg + 0.04, -0.45 + i * 0.09] });
      let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 40; i++) { const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 0.5; k.add('ember', box(0.06 + rnd() * 0.05, 0.04, 0.05 + rnd() * 0.04), { at: [Math.cos(a) * rr, yg + 0.08 + rnd() * 0.05, Math.sin(a) * rr], rot: [rnd() * 2, rnd() * 3, rnd() * 2] }); }
      s('rest-on', 'ground', v3(0, y0, 0), NY, { type: 'base' });
      s('carries a boiler or pot', 'setting', v3(0, H / 2, 0), Y, { type: 'top', radius: Ri + 0.2 });
      const key = `firebox-${++glows}`;
      return { measures: { grate: g }, setGlow: (v, out) => { const m = emberMaterial(key); for (const mesh of out.meshes) if (mesh.material.userData?.family === 'ember' || mesh.material === m) mesh.material = m; m.emissiveIntensity = Math.max(0, v) * 3.2; } };
    },
  },
  condenser: {
    size(def) { const [d, h] = defaultLengths(def.size); return { dims: { d, h }, checks: [chk('diameter', 'xz', d), chk('height', 'y', h)], how: '"default 0.4 m x 1 m" read as diameter x height (with its flanges and pipes)' }; },
    build(S, k, { s }) {
      const { d, h } = S.dims, R = d / 2, rb = R * 0.88, yb = -h / 2 + 0.06, yt = h / 2 - 0.08;
      k.add('cast', lathe([[0, yb], [rb, yb], [R, yb], [R, yb + 0.035], [rb, yb + 0.035], [rb, yt - 0.035], [R, yt - 0.035], [R, yt], [rb * 0.9, yt + 0.02], [0, yt + 0.03]], 32));
      boltCircle(k, R - 0.018, yt + 0.008, 12, 0.02);
      boltCircle(k, R - 0.018, yb + 0.042, 12, 0.02);
      stub(k, 'cast', [0, yt + 0.02, 0], 'y', h / 2 - yt - 0.02, 0.06);
      stub(k, 'cast', [0, yb, 0], '-y', 0.06, 0.06);
      k.add('brass', alongX(cyl(0.016, 0.016, 0.1, 8)), { at: [R * 0.55, yt + 0.05, 0], rot: [0, 0, 0.6] });
      k.add('brass', cyl(0.028, 0.028, 0.05, 10), { at: [R * 0.5, yt + 0.04, 0] });
      s('pipe', 'exhaust', v3(0, h / 2, 0), Y, { type: 'pipe', bore: 0.104 });
      s('pipe', 'airPump', v3(0, -h / 2, 0), NY, { type: 'pipe', bore: 0.104 });
      s('pipe', 'injection', v3(R * 0.5, yt + 0.065, 0), Y, { type: 'pipe', bore: 0.025 });
      return {};
    },
  },
  cylinder: {
    size(def, P) {
      const [b0, L0] = defaultLengths(def.size);
      const bore = param(P, 'bore_m', b0), L = param(P, 'length_m', P.stroke_m ? P.stroke_m + 0.3 : L0);
      return { dims: { bore, L, closed: !!P.closedTop }, checks: [msr('bore', 'bore', bore), chk('length', 'y', L)], how: `the default engine cylinder "0.53 m x 2.4 m" read as bore x length (a role's bore_m and length_m win)` };
    },
    build(S, k, { s }) {
      const { bore, L } = S.dims, rb = bore / 2, w = clamp(bore * 0.05, 0.018, 0.05), ro = rb + w, plate = 0.06, y0 = -L / 2 + 0.05 + plate, yt = L / 2;
      const look = 'brass';
      // The bored barrel, open at the top; a broad flange at the foot bolted to the bottom plate.
      k.add(look, lathe([[rb, y0], [rb, yt], [ro + 0.012, yt], [ro + 0.012, yt - 0.03], [ro, yt - 0.04], [ro, y0 + 0.12], [ro + 0.09, y0 + 0.05], [ro + 0.09, y0], [rb, y0]], 48));
      k.add(look, lathe([[0, y0 - plate], [ro + 0.09, y0 - plate], [ro + 0.09, y0], [0, y0 + 0.002]], 48));
      boltCircle(k, ro + 0.055, y0 + 0.012, 16, 0.034, 'wrought');
      // Steam enters through the bottom; the eduction pipe and the snifting valve at the foot.
      stub(k, 'brass', [0, y0 - plate, 0], '-y', 0.05, 0.08);
      stub(k, 'brass', [0, y0 + 0.08, ro - 0.005], 'z', 0.14, 0.05);
      stub(k, 'brass', [ro - 0.005, y0 + 0.1, 0], 'x', 0.1, 0.03);
      k.add('lead', slab(0.012, 0.07, 0.07, 0.004), { at: [ro + 0.1, y0 + 0.1, 0] });
      s('slider', 'bore', v3(0, 0, 0), Y, { type: 'bore', radius: rb });
      s('pipe', 'steam', v3(0, -L / 2, 0), NY, { type: 'pipe', bore: 0.16 });
      s('pipe', 'eduction', v3(0, y0 + 0.08, ro + 0.135), Z, { type: 'pipe', bore: 0.084 });
      s('pipe', 'snift', v3(ro + 0.095, y0 + 0.1, 0), X, { type: 'pipe', bore: 0.044 });
      s('bolt or rest-on', 'foot', v3(0, y0 - plate, 0), NY, { type: 'base' });
      return { measures: { bore, length: L } };
    },
  },
  piston: {
    size(def, P) { const d = param(P, 'diameter_m', 0.53); return { dims: { d }, checks: [chk('diameter', 'xz', d)], how: '"matches its cylinder": the catalogue cylinder\'s 0.53 m bore (a role\'s diameter_m wins)' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, G = 'moving';
      k.group(G);
      // An iron plate with a leather ring turned up round its edge, held by an iron ring; water on top.
      k.add('cast', cyl(R - 0.012, R - 0.012, 0.06, 40), { at: [0, -0.03, 0], group: G });
      k.add('wetLeather', lathe([[R - 0.014, -0.06], [R, -0.058], [R, 0.06], [R - 0.008, 0.062], [R - 0.012, 0.04], [R - 0.013, -0.06]], 40), { group: G });
      k.add('wrought', ring(R - 0.04, 0.022, 0.012, 40), { at: [0, 0.012, 0], group: G });
      boltCircle(k, R - 0.04, 0.03, 12, 0.02, 'wrought', G);
      k.add('wrought', cyl(0.06, 0.08, 0.08, 14), { at: [0, 0.04, 0], group: G });
      for (const sx of [-1, 1]) k.add('wrought', slab(0.025, 0.22, 0.1, 0.006), { at: [sx * 0.035, 0.17, 0], group: G });
      k.add('wrought', alongX(cyl(0.02, 0.02, 0.11, 10)), { at: [0, 0.24, 0], group: G });
      s('slider', 'bore', v3(), Y, { type: 'rod', radius: R });
      s('rope-anchor or chain-anchor or rod', 'eye', v3(0, 0.24, 0), Y, { type: 'eye' });
      return {
        move: (g) => mover('slide', g.moving, Y),
        liquids: (out) => { const L = liquid({ profile: [[0, 0.018], [R - 0.016, 0.018], [R - 0.016, 0.058]], material: liquidMaterial('water'), name: 'seal' }); out.groups.moving.add(L.mesh); L.setVolume(L.capacity_mL * 0.6); return { seal: L }; },
      };
    },
  },
  'valve-flap': {
    size() { return { dims: { bore: PIPE_BORE }, checks: [msr('bore', 'bore', PIPE_BORE)], how: '"fits its pipe": the catalogue pipe\'s bore, ruled 0.1 m (a 4-inch lead pipe, est)' }; },
    build(S, k, { s }) {
      const rb = S.dims.bore / 2, rf = rb + 0.04, hx = -(rb + 0.015);
      k.add('bronze', lathe([[rb, -0.02], [rf, -0.02], [rf, 0], [rb + 0.006, 0.002], [rb, 0], [rb, -0.02]], 28));
      boltCircle(k, rf - 0.014, 0.004, 6, 0.014, 'wrought');
      k.group('moving', [hx, 0.004, 0]);
      k.add('wetLeather', cyl(rb + 0.012, rb + 0.012, 0.006, 24), { at: [0, 0.006, 0], group: 'moving' });
      k.add('wetLeather', box(0.03, 0.006, 0.04), { at: [hx + 0.01, 0.006, 0], group: 'moving' });
      k.add('lead', cyl(rb * 0.62, rb * 0.62, 0.012, 20), { at: [0, 0.015, 0], group: 'moving' });
      k.add('wrought', cyl(0.006, 0.008, 0.008, 6), { at: [0, 0.024, 0], group: 'moving' });
      s('pipe', 'seat', v3(0, -0.02, 0), NY, { type: 'pipe', bore: S.dims.bore });
      return { move: (g) => mover('swing', g.moving, Z, { range: [0, 1.1] }), measures: { bore: S.dims.bore } };
    },
  },
  'valve-cock': {
    size() { return { dims: { bore: PIPE_BORE }, checks: [msr('bore', 'bore', PIPE_BORE)], how: '"fits its pipe": the catalogue pipe\'s bore, ruled 0.1 m (est)' }; },
    build(S, k, { s }) {
      const rb = S.dims.bore / 2, rh = rb + 0.035, hh = rb * 2 + 0.08, G = 'moving';
      k.add('brass', lathe([[rh * 0.8, -hh / 2], [rh, -hh / 2 + 0.02], [rh * 0.92, hh / 2], [rh * 0.72, hh / 2], [rh * 0.72, -hh / 2]], 24));
      for (const sx of [-1, 1]) stub(k, 'brass', [sx * rh * 0.85, 0, 0], sx > 0 ? 'x' : '-x', 0.12, rb + 0.01, 1.5, 0.01);
      k.group(G);
      k.add('brass', cyl(rh * 0.7, rh * 0.62, 0.03, 20), { at: [0, hh / 2 + 0.012, 0], group: G });
      k.add('brass', box(0.03, 0.04, 0.03), { at: [0, hh / 2 + 0.045, 0], group: G });
      k.add('brass', slab(0.3, 0.02, 0.035, 0.006), { at: [0.1, hh / 2 + 0.07, 0], group: G });
      k.add('brass', sphere(0.02, 10, 8), { at: [0.25, hh / 2 + 0.07, 0], group: G });
      nut(k, [0, -hh / 2 - 0.012, 0], 'y', 0.05, { look: 'brass' });
      s('pipe', 'in', v3(-rh * 0.85 - 0.12, 0, 0), NX, { type: 'pipe', bore: S.dims.bore });
      s('pipe', 'out', v3(rh * 0.85 + 0.12, 0, 0), X, { type: 'pipe', bore: S.dims.bore });
      s('tappet or handle', 'handle', v3(0.25, hh / 2 + 0.07, 0), Y, { type: 'tappet' });
      return { move: (g) => mover('turn', g.moving, Y, { range: [0, PI / 2] }), measures: { bore: S.dims.bore } };
    },
  },
  'arch-head': {
    size(def, P) { const R = param(P, 'radius_m', param(P, 'beamLength_m', ARCH_RADIUS * 2) / 2); return { dims: { R }, checks: [gap('radius (arc to the beam\'s centre)', ['arc-centre', 'groove'], R)], how: `"radius = half the beam length": half of the Newcomen great beam's 7 m (role length_m 6-8), so ${R} m; a role's radius_m or beamLength_m wins` }; },
    // The origin is the beam's pivot, the arc's centre, as in the solver: the arc's face is R out
    // along +x, or along -x for the in-house head (a role named ...-in), which hangs the piston chain.
    build(S, k, { s, opts }) {
      const { R } = S.dims, half = 0.36, th = 0.42, W = 0.4, G = 'moving';
      const side = /-in$/.test(opts?.ref || '') ? -1 : 1;
      // Each piece is laid out with its face along +x, then turned half round about the pivot for -x.
      const add = (look, geo, o = {}) => {
        const at = o.at ?? [0, 0, 0], rot = o.rot ?? [0, 0, 0];
        return k.add(look, geo, side > 0 ? o : { ...o, at: [-at[0], at[1], -at[2]], rot: [rot[0], rot[1] + PI, rot[2]] });
      };
      const P3 = (x, y, z) => v3(side * x, y, side * z);
      k.group(G, [0, 0, 0]);
      const arc = (r0, r1, a0, a1, n = 18) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; p.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return p; };
      add('oakOld', extrude(arc(R - th, R, -half, half), W, [], 0.01), { grain: 'x', group: G });
      // Iron straps along the face make the chain's groove; iron plates where it is bolted up.
      for (const sz of [-1, 1]) add('wrought', extrude(arc(R - 0.004, R + 0.025, -half, half, 24), 0.03), { at: [0, 0, sz * (W / 2 - 0.015)], group: G });
      add('wrought', extrude(arc(R - 0.01, R + 0.003, -half, half, 24), W * 0.6), { group: G });
      const bx = R - 0.85;
      for (const sgn of [-1, 1]) {
        const a = sgn * half * 0.92, ex = Math.cos(a) * (R - th), ey = Math.sin(a) * (R - th), len = Math.hypot(ex - bx, ey);
        add('oakOld', slab(len, 0.22, W * 0.8, 0.01), { at: [(ex + bx) / 2, ey / 2, 0], rot: [0, 0, Math.atan2(ey, ex - bx)], grain: 'x', group: G });
      }
      add('wrought', slab(0.06, 0.7, W + 0.02, 0.006), { at: [bx, 0, 0], group: G });
      for (const y of [-0.25, 0, 0.25]) for (const sz of [-1, 1]) add('wrought', slab(0.04, 0.04, 0.022, 0.005), { at: [bx, y, sz * (W / 2 + 0.014)], group: G });
      const ta = half * 0.95;
      add('wrought', torus(0.04, 0.012, 6, 14), { at: [Math.cos(ta) * (R + 0.03), Math.sin(ta) * (R + 0.03), 0], rot: [0, PI / 2, 0], group: G });
      s('bolt', 'beam', P3(bx - 0.03, 0, 0), side > 0 ? NX : X, { type: 'bolt' });
      s('chain-groove', 'groove', P3(R, 0, 0), side > 0 ? X : NX, { type: 'groove', radius: R, centre: v3(0, 0, 0) });
      s('arc-centre', 'arc-centre', v3(0, 0, 0), Z, { type: 'pivot' });
      return { move: (g) => mover('swing', g.moving, Z) };
    },
  },
  'pump-rods': {
    size(def, P) { const ls = lengths(def.size); const L = param(P, 'length_m', ls[0].v), sec = param(P, 'section_m', ls[1].v); return { dims: { L, sec }, checks: [chk('length down the shaft', 'y', L), chk('section', 'z', sec)], how: '"153 ft (46.6 m) down the shaft; about 0.2 m square" (params length_m, section_m)' }; },
    build(S, k, { s }) {
      const { L, sec } = S.dims, G = 'moving', n = 6, each = L / n;
      k.group(G);
      for (let i = 0; i < n; i++) k.add('fir', slab(sec, each - 0.01, sec, 0.012), { at: [0, L / 2 - each / 2 - i * each, 0], grain: 'y', group: G });
      for (let i = 1; i < n; i++) {
        const y = L / 2 - i * each;
        for (const sx of [-1, 1]) {
          k.add('wrought', slab(0.014, 1.2, sec * 0.7, 0.003), { at: [sx * (sec / 2 + 0.007), y, 0], group: G });
          for (const dy of [-0.45, -0.15, 0.15, 0.45]) nut(k, [sx * (sec / 2 + 0.02), y + dy, 0], 'x', 0.035, { group: G });
        }
      }
      k.add('wrought', slab(sec * 0.6, 0.2, 0.05, 0.006), { at: [0, L / 2 - 0.1, 0], group: G });
      s('chain-anchor', 'top', v3(0, L / 2, 0), Y, { type: 'eye' });
      s('rod', 'pump', v3(0, -L / 2, 0), NY, { type: 'rod' });
      return { move: (g) => mover('slide', g.moving, Y) };
    },
  },
  'mine-pump': {
    size(def, P) { const b = param(P, 'bore_m', parseLength(def.size)); return { dims: { bore: b }, checks: [msr('bore', 'bore', b)], how: '"about 7 in (178 mm) bore (calc)"; a 2 m working barrel with its rising main and wind-bore (est)' }; },
    build(S, k, { s }) {
      const rb = S.dims.bore / 2, ro = rb + 0.022, G = 'moving';
      const y0 = -1.6, yb = 0.4, yt = 1.3;
      // Wind-bore (strainer) at the foot, the working barrel, the clack door, the rising main and the spout.
      k.add('cast', cyl(ro * 0.9, ro * 0.9, 0.6, 18), { at: [0, y0 + 0.3, 0] });
      for (let i = 0; i < 12; i++) { const a = (i / 6) * TAU, y = y0 + 0.08 + (i % 3) * 0.12; k.add('ironDark', alongX(cyl(0.012, 0.012, 0.004, 6)), { at: [Math.cos(a) * ro * 0.9, y, Math.sin(a) * ro * 0.9], rot: [0, -a, 0] }); }
      k.add('cast', cyl(ro, ro, yb - (y0 + 0.6), 22), { at: [0, (yb + y0 + 0.6) / 2, 0] });
      k.add('cast', cyl(ro * 0.95, ro * 0.95, yt - yb, 22), { at: [0, (yt + yb) / 2, 0] });
      for (const y of [y0 + 0.6, yb, yb + 0.45]) { k.add('cast', cyl(ro + 0.05, ro + 0.05, 0.05, 22), { at: [0, y, 0] }); boltCircle(k, ro + 0.032, y + 0.03, 8, 0.022); }
      k.add('cast', slab(0.04, 0.3, 0.2, 0.01), { at: [ro + 0.01, y0 + 0.75, 0] });
      stub(k, 'cast', [ro * 0.8, yt - 0.15, 0], 'x', 0.35, 0.07);
      k.add('cast', cyl(ro + 0.03, ro + 0.03, 0.05, 22), { at: [0, yt, 0] });
      k.group(G);
      k.add('fir', slab(0.09, 0.9, 0.09, 0.008), { at: [0, yt + 0.4, 0], group: G });
      k.add('wrought', box(0.11, 0.12, 0.11), { at: [0, yt + 0.8, 0], group: G });
      s('rod', 'rod', v3(0, yt + 0.85, 0), Y, { type: 'rod' });
      s('water', 'sump', v3(0, y0, 0), NY, { type: 'water' });
      s('pipe', 'drain', v3(ro * 0.8 + 0.35, yt - 0.15, 0), X, { type: 'pipe', bore: 0.12 });
      return { move: (g) => mover('slide', g.moving, Y, { range: [-0.9, 0] }), measures: { bore: S.dims.bore } };
    },
  },
  cistern: {
    size() { return { dims: { L: 300 }, checks: [msr('capacity (litres)', 'capacity_L', 300)], how: '"a few hundred litres (est)": ruled 300 L inside its lead lining' }; },
    build(S, k, { s }) {
      const iw = 0.85, id = 0.6, ih = 0.59, t = 0.04, lt = 0.004;
      const y0 = -ih / 2;
      k.add('oakOld', slab(iw + 2 * t + 2 * lt, t, id + 2 * t + 2 * lt, 0.006), { at: [0, y0 - lt - t / 2, 0], grain: 'x' });
      for (const sz of [-1, 1]) k.add('oakOld', slab(iw + 2 * t + 2 * lt, ih + lt, t, 0.006), { at: [0, (lt) / 2, sz * (id / 2 + lt + t / 2)], grain: 'x' });
      for (const sx of [-1, 1]) k.add('oakOld', slab(t, ih + lt, id + 2 * lt, 0.006), { at: [sx * (iw / 2 + lt + t / 2), lt / 2, 0], grain: 'z' });
      k.add('lead', box(iw + 2 * lt, lt, id + 2 * lt), { at: [0, y0 - lt / 2, 0] });
      for (const sz of [-1, 1]) k.add('lead', box(iw + 2 * lt, ih, lt), { at: [0, 0, sz * (id / 2 + lt / 2)] });
      for (const sx of [-1, 1]) k.add('lead', box(lt, ih, id), { at: [sx * (iw / 2 + lt / 2), 0, 0] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('wrought', box(0.06, ih + 0.06, 0.006), { at: [sx * (iw / 2 + t - 0.02), 0, sz * (id / 2 + t + lt + 0.003)] });
      stub(k, 'lead', [0.25, y0 - lt - t, 0], '-y', 0.12, 0.03);
      s('pipe', 'injection', v3(0.25, y0 - lt - t - 0.12, 0), NY, { type: 'pipe', bore: 0.044 });
      s('pipe', 'fill', v3(-iw / 2, ih / 2, 0), Y, { type: 'pipe' });
      return {
        measures: { capacity_L: iw * id * ih * 1000 },
        liquids: (out) => { const L = liquid({ box: { w: iw, d: id, y0, y1: ih / 2 }, inset: 0.0005, material: liquidMaterial('water'), name: 'water' }); out.root.add(L.mesh); return { water: L }; },
      };
    },
  },
  'cistern-pump': {
    size() { return { dims: { h: 1.5 }, checks: [chk('height', 'y', 1.5)], how: 'size "small": ruled a 1.2 m bored elm barrel with its plunger rod, 1.5 m in all (est)' }; },
    build(S, k, { s }) {
      const h = S.dims.h, bh = 1.2, y0 = -h / 2, G = 'moving';
      k.add('elm', cyl(0.11, 0.12, bh, 14, false, 3), { at: [0, y0 + bh / 2, 0] });
      k.add('pitch', cyl(0.06, 0.06, 0.004, 12), { at: [0, y0 + bh + 0.001, 0] });
      for (const y of [0.1, 0.6, 1.1]) k.add('wrought', ring(0.12, 0.004, 0.02, 16), { at: [0, y0 + y, 0] });
      k.add('elm', alongX(cyl(0.025, 0.03, 0.22, 10)), { at: [0.2, y0 + bh - 0.12, 0], rot: [0, 0, -0.2] });
      k.group(G);
      k.add('ash', cyl(0.025, 0.025, h - bh + 0.1, 10), { at: [0, y0 + bh + (h - bh) / 2 - 0.05, 0], group: G });
      k.add('wrought', torus(0.025, 0.007, 5, 12), { at: [0, h / 2 - 0.02, 0], rot: [0, PI / 2, 0], group: G });
      s('rod', 'rod', v3(0, h / 2, 0), Y, { type: 'rod' });
      s('pipe', 'spout', v3(0.31, y0 + bh - 0.14, 0), X, { type: 'pipe' });
      return { move: (g) => mover('slide', g.moving, Y, { range: [-0.25, 0] }) };
    },
  },
  pipe: {
    size() { return { dims: { bore: PIPE_BORE, L: 2 }, checks: [msr('bore', 'bore', PIPE_BORE), chk('length', 'x', 2)], how: 'size "": ruled a 2 m length of 4-inch (0.1 m bore) lead pipe with wiped joints (est)' }; },
    build(S, k, { s }) {
      const { bore, L } = S.dims, rb = bore / 2, w = 0.012;
      k.add('lead', alongX(lathe([[rb, -L / 2], [rb + w + 0.012, -L / 2], [rb + w + 0.02, -L / 2 + 0.06], [rb + w, -L / 2 + 0.16], [rb + w, L / 2 - 0.16], [rb + w + 0.02, L / 2 - 0.06], [rb + w + 0.012, L / 2], [rb, L / 2], [rb, -L / 2]], 22)));
      s('pipe', 'a', v3(-L / 2, 0, 0), NX, { type: 'pipe', bore });
      s('pipe', 'b', v3(L / 2, 0, 0), X, { type: 'pipe', bore });
      return { measures: { bore } };
    },
  },
  'hot-well': {
    size() { return { dims: { x: 1, y: 0.8, z: 0.8 }, checks: [chk('length', 'x', 1), chk('height', 'y', 0.8), chk('width', 'z', 0.8)], how: 'size "": ruled a timber tank 1 x 0.8 x 0.8 m (est)' }; },
    build(S, k, { s }) {
      const { x, y, z } = S.dims, t = 0.045;
      k.add('oakOld', slab(x, t, z, 0.006), { at: [0, -y / 2 + t / 2, 0], grain: 'x' });
      for (const sz of [-1, 1]) k.add('oakOld', slab(x, y - t, t, 0.006), { at: [0, t / 2, sz * (z / 2 - t / 2)], grain: 'x' });
      for (const sx of [-1, 1]) k.add('oakOld', slab(t, y - t, z - 2 * t, 0.006), { at: [sx * (x / 2 - t / 2), t / 2, 0], grain: 'z' });
      for (const yy of [-y / 2 + 0.12, y / 2 - 0.08]) for (const sz of [-1, 1]) k.add('wrought', box(x + 0.01, 0.04, 0.006), { at: [0, yy, sz * (z / 2 + 0.003)] });
      stub(k, 'lead', [-x / 2 + 0.02, -y / 2 + 0.2, 0], '-x', 0.035, 0.04, 1.3);
      s('pipe', 'inlet', v3(0.2, y / 2, 0), Y, { type: 'pipe' });
      s('pipe', 'feed', v3(-x / 2 - 0.015, -y / 2 + 0.2, 0), NX, { type: 'pipe', bore: 0.064 });
      return { liquids: (out) => { const L = liquid({ box: { w: x - 2 * t, d: z - 2 * t, y0: -y / 2 + t, y1: y / 2 - 0.03 }, material: liquidMaterial('water'), name: 'water' }); out.root.add(L.mesh); return { water: L }; } };
    },
  },
  'plug-tree': {
    size() { return { dims: { h: 3 }, checks: [chk('length', 'y', 3)], how: '"hangs from the beam beside the cylinder": ruled 3 m, the stroke and a little more (est)' }; },
    build(S, k, { s }) {
      const h = S.dims.h, w = 0.12, G = 'moving';
      k.group(G);
      k.add('oak', slab(w, h - 0.15, w, 0.01), { at: [0, -0.075, 0], grain: 'y', group: G });
      k.add('oakDark', box(0.03, h * 0.7, 0.004), { at: [0, -0.1, w / 2 + 0.001], group: G });
      for (const [y, side] of [[-0.9, 1], [-0.3, -1], [0.4, 1], [0.9, -1]]) {
        k.add('oak', slab(0.18, 0.05, 0.05, 0.008), { at: [side * 0.1, y, 0], grain: 'x', group: G });
        peg(k, [side * 0.06, y, 0.03], 'z', 0.01, { group: G });
      }
      k.add('wrought', slab(w * 0.5, 0.15, 0.03, 0.004), { at: [0, h / 2 - 0.075, 0], group: G });
      k.add('wrought', alongZ(cyl(0.012, 0.012, 0.04, 8)), { at: [0, h / 2 - 0.05, 0], group: G });
      s('chain-anchor', 'top', v3(0, h / 2, 0), Y, { type: 'eye' });
      s('tappet', 'regulator', v3(0.19, -0.9, 0), X, { type: 'tappet' });
      s('tappet', 'injection', v3(-0.19, -0.3, 0), NX, { type: 'tappet' });
      return { move: (g) => mover('slide', g.moving, Y) };
    },
  },
  'spring-beams': {
    size() { return { dims: { L: 2.5 }, checks: [chk('length', 'x', 2.5)], how: 'size "": ruled two oak beams 2.5 m long, 0.3 m square, 0.8 m apart (est)' }; },
    build(S, k, { s }) {
      const L = S.dims.L, t = 0.3;
      for (const sz of [-1, 1]) {
        k.add('oakOld', slab(L, t, t, 0.02), { at: [0, 0, sz * 0.4], grain: 'x' });
        k.add('oak', slab(0.4, 0.12, t * 0.9, 0.01), { at: [0, t / 2 + 0.06, sz * 0.4], grain: 'x' });
        k.add('wrought', box(0.42, 0.012, t * 0.92), { at: [0, t / 2 + 0.126, sz * 0.4] });
        for (const sx of [-1, 1]) k.add('wrought', box(0.06, t + 0.02, t + 0.02), { at: [sx * (L / 2 - 0.25), 0, sz * 0.4] });
      }
      s('stop', 'top', v3(0, t / 2 + 0.13, 0), Y, { type: 'stop' });
      return {};
    },
  },
  'steam-jacket': {
    size() { const d = 0.53 + 2 * 0.03 + 2 * 0.04 + 2 * 0.025; return { dims: { d, h: 2.4 }, checks: [chk('diameter', 'xz', d), chk('height', 'y', 2.4)], how: '"a few cm gap round the cylinder": round the catalogue cylinder (0.53 m bore, 3 cm walls, 2.4 m) with a 4 cm gap and a 2.5 cm cast casing (est)' }; },
    build(S, k, { s }) {
      const { d, h } = S.dims, R = d / 2, ri = R - 0.025, y0 = -h / 2, yt = h / 2 - 0.1;
      k.add('cast', lathe([[ri, y0], [R, y0], [R, y0 + 0.05], [R - 0.015, y0 + 0.07], [R - 0.015, yt - 0.07], [R, yt - 0.05], [R, yt], [ri, yt], [ri, y0]], 48));
      boltCircle(k, R - 0.012, yt + 0.008, 16, 0.02);
      boltCircle(k, R - 0.012, y0 + 0.058, 16, 0.02);
      stub(k, 'cast', [R - 0.06, yt, 0], 'y', h / 2 - yt, 0.04);
      s('enclose', 'cylinder', v3(), Y, { type: 'enclose', radius: ri });
      s('pipe', 'steam', v3(R - 0.06, h / 2, 0), Y, { type: 'pipe', bore: 0.064 });
      return {};
    },
  },
  'cylinder-cover': {
    size(def) { const d = parseLength(def.size); return { dims: { d }, checks: [chk('diameter', 'xz', d)], how: '"32 in" read as its diameter across the flange (Watt\'s engines: role bore_m 0.813)' }; },
    build(S, k, { s }) {
      const R = S.dims.d / 2, rg = 0.08;
      k.add('cast', lathe([[rg, 0.12], [rg * 1.6, 0.1], [R * 0.6, 0.06], [R - 0.04, 0.035], [R - 0.04, 0.03], [R, 0.03], [R, -0.01], [R * 0.9, -0.01], [R * 0.88, -0.03], [rg, -0.03], [rg, 0.12]], 48));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, rm = (rg * 1.6 + R * 0.86) / 2; k.add('cast', slab(R * 0.86 - rg * 1.6, 0.05, 0.022, 0.004), { at: [Math.cos(a) * rm, 0.06, Math.sin(a) * rm], rot: [0, -a, 0] }); }
      boltCircle(k, R - 0.02, 0.04, 20, 0.026);
      // The stuffing box round the piston rod: a gland with two studs, hemp packing within.
      k.add('cast', cyl(rg, rg, 0.1, 18), { at: [0, 0.17, 0] });
      k.add('cast', cyl(rg * 1.5, rg * 1.5, 0.025, 18), { at: [0, 0.23, 0] });
      for (const sx of [-1, 1]) nut(k, [sx * rg * 1.25, 0.25, 0], 'y', 0.03);
      k.add('hemp', ring(0.055, 0.005, 0.006, 16), { at: [0, 0.245, 0] });
      s('bolt', 'flange', v3(0, -0.03, 0), NY, { type: 'base', radius: R });
      s('slider', 'gland', v3(0, 0.245, 0), Y, { type: 'bore', radius: 0.05 });
      return {};
    },
  },
  'piston-rod': {
    size() { return { dims: { d: 0.1, L: 3 }, checks: [chk('length', 'y', 3), msr('diameter', 'd', 0.1)], how: 'size "": ruled a 4-inch (0.1 m) wrought-iron rod, 3 m: the 2.44 m stroke and its ends (est)' }; },
    build(S, k, { s }) {
      const { d, L } = S.dims, G = 'moving', r = d / 2;
      k.group(G);
      k.add('wrought', cyl(r, r, L - 0.3, 16, false, 4), { at: [0, -0.1, 0], group: G });
      k.add('wrought', cyl(r * 0.7, r, 0.1, 16), { at: [0, -L / 2 + 0.05, 0], group: G });
      k.add('ironDark', box(0.016, 0.05, d * 1.02), { at: [0, -L / 2 + 0.06, 0], group: G });
      k.add('wrought', slab(d * 1.1, 0.2, d * 0.5, 0.008), { at: [0, L / 2 - 0.1, 0], group: G });
      k.add('steel', alongZ(cyl(0.02, 0.02, d * 0.7, 10)), { at: [0, L / 2 - 0.06, 0], group: G });
      s('bolt', 'piston', v3(0, -L / 2, 0), NY, { type: 'bolt' });
      s('slider', 'gland', v3(0, 0, 0), Y, { type: 'rod', radius: r });
      s('chain-anchor', 'top', v3(0, L / 2 - 0.06, 0), Y, { type: 'eye' });
      return { move: (g) => mover('slide', g.moving, Y), measures: { d } };
    },
  },
  'air-pump': {
    size() { return { dims: { bore: 0.45, h: 1.5 }, checks: [chk('height', 'y', 1.5), msr('bore', 'bore', 0.45)], how: 'size "": ruled a 0.45 m bore barrel 1.2 m tall with its foot valve and bucket rod, 1.5 m in all (est, after Watt\'s pumping engines)' }; },
    build(S, k, { s }) {
      const { bore, h } = S.dims, rb = bore / 2, ro = rb + 0.03, y0 = -h / 2, yb = y0 + 0.05, yt = yb + 1.2, G = 'moving';
      k.add('cast', lathe([[0, y0], [ro + 0.08, y0], [ro + 0.08, yb], [ro, yb + 0.03], [ro, yt - 0.04], [ro + 0.06, yt - 0.02], [ro + 0.06, yt], [0, yt]], 40));
      boltCircle(k, ro + 0.04, yt + 0.008, 12, 0.026);
      boltCircle(k, ro + 0.05, yb + 0.008, 12, 0.026);
      stub(k, 'cast', [0, yb + 0.12, ro - 0.01], 'z', 0.18, 0.06);
      stub(k, 'cast', [ro - 0.01, yt - 0.15, 0], 'x', 0.18, 0.06);
      k.add('cast', cyl(0.06, 0.07, 0.06, 14), { at: [0, yt + 0.03, 0] });
      k.group(G);
      k.add('wrought', cyl(0.03, 0.03, h - (yt - y0) + 0.1, 10), { at: [0, yt + (h / 2 - yt) / 2 - 0.05, 0], group: G });
      k.add('wrought', box(0.08, 0.06, 0.05), { at: [0, h / 2 - 0.03, 0], group: G });
      s('rod', 'rod', v3(0, h / 2, 0), Y, { type: 'rod' });
      s('pipe', 'condenser', v3(0, yb + 0.12, ro + 0.17), Z, { type: 'pipe', bore: 0.104 });
      s('pipe', 'hotWell', v3(ro + 0.17, yt - 0.15, 0), X, { type: 'pipe', bore: 0.104 });
      return { move: (g) => mover('slide', g.moving, Y, { range: [-1.0, 0] }), measures: { bore } };
    },
  },
};
