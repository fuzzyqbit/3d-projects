// The lab apparatus: glassware(id, opts?) → { object3D, dispose(), liquids, points, moving, movers, set }.
//
// Every tool the experiments use (docs/data/lab/tools.json, docs/data/lab/overlay.json and the
// experiments' setups in docs/data/experiments.json) and the bench's vessels (flask, jar, retort,
// chamber: core/lab/bench.js), plus the small things the steps handle: splints, a candle, a spirit
// lamp, jars of substances, and what goes in Boyle's receiver.
//
// THE FRAME: metres; each piece stands on the bench at y = 0, centred on x and z (an upturned gas
// jar stands on its mouth). `points` names the places the lab renderer needs, in the model's own
// frame (a vessel's mouth, a retort's neck and its tip, where heat goes, a spark globe's electrode
// tips, a cell's wire tips and terminals, the balance's pans, where the candle stands and the watch
// hangs in the receiver). A point is a plain {x, y, z} or a list of them (the retort's neck, from
// the bulb to the tip); turn it into a scene's frame with the model's object3D (pointIn below).
// Where a model moves or is rebuilt in place (the balance's beam, the pile's pairs), its points
// are updated in place, so a point read once stays right.
//
// SUB-MODELS: a trough's gas jar is a model of its own (trough.jar, a 'gas-jar'), standing on the
// trough's shelf as a child of the trough: the bench lifts it out, stands it mouth up and puts it
// back (trough.placeJar(up, at)).
//
// THE GLASS is hand-blown and thin: a closed shell (outer surface, lip, inner surface) of a
// physically based transmissive material with a faint green, a slight waviness and a few seeds in
// its normal map (materials.js glassMaterial). Liquids inside are their own meshes, drawn after the
// glass, so they show through it.
//
// LIQUIDS: each vessel exposes `liquids.{name}` with a volume and a level (build.js liquid()):
//   capacity_mL, setVolume(mL), setFraction(f), level (y), volumeAt(y), levelAt(mL), setMaterial(m).
// Vessels that catch gas (an upturned jar, the phials) also have `gas.setFraction(f)`, which sets
// the water left in them. Thermometers have setDegrees(), the J-tube setLevels(), the pile
// setPairs() (in place: the same object3D, its children rebuilt), the balance setTilt();
// `set(control, option)` passes a tool's control to its model.
import * as THREE from 'three';
import {
  kit, box, slab, cyl, lathe, ring, torus, sphere, extrude, tubeAlong, alongX, alongZ, warp, helix, liquid, mover,
  disposeTree, v3, X, Y, Z, PI, TAU,
} from './build.js';
import { glassMaterial, liquidMaterial, paperMaterial, waxMaterial, flameMaterial, canvasOf, emberMaterial } from './materials.js';

/** At most this many draw calls per piece of apparatus (benches of several instruments included). */
export const GLASS_DRAW_CALLS = 8;

const GLASS = (kind) => ({ material: glassMaterial(kind), key: `glass-${kind}` });
const addGlass = (k, geo, o = {}, kind = 'clear') => k.add(null, geo, { ...o, ...GLASS(kind) });

// ── Turned glass: an outer profile (bottom centre first, [r, y]) made into a closed thin shell.
function shellProfile(outer, wall, { base = wall * 1.6, lip = true } = {}) {
  const top = outer[outer.length - 1];
  const inner = outer.slice(1).map(([r, y]) => [Math.max(0.0004, r - wall), Math.max(y, outer[0][1] + base)]);
  const lipPts = lip ? [[top[0] - wall * 0.5 + wall * 0.25, top[1] + wall * 0.45]] : [];
  return { shell: [...outer, ...lipPts, ...inner.slice().reverse(), [0, outer[0][1] + base]], inner };
}
/** A sphere's outline from its bottom up to where its radius narrows to rTop: [r, y] points. */
function sphereProfile(R, cy, rTop, n = 14, from = -PI / 2) {
  const aTop = Math.acos(Math.min(1, rTop / R)), pts = [];
  for (let i = 0; i <= n; i++) { const a = from + ((aTop - from) * i) / n; pts.push([Math.cos(a) * R, cy + Math.sin(a) * R]); }
  return pts;
}
/** A tube along a path whose radius changes (r(t), t 0..1): a retort's neck. inward flips it. */
function taperTube(points, rFn, { radial = 14, segs = 40, inward = false, closeEnd = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const fr = curve.computeFrenetFrames(segs, false), pos = [], idx = [], uv = [];
  const len = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, P = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i], r = rFn(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z));
      uv.push((t * len) / 0.3, j / radial);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    if (inward) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.uv = 'own';
  return { geo: g, curve, end: curve.getPointAt(1), dir: curve.getTangentAt(1) };
}
const glassNeck = (k, pts, r0, r1, wall, kind = 'clear') => {
  const outer = taperTube(pts, (t) => r0 + (r1 - r0) * t);
  addGlass(k, outer.geo, {}, kind);
  addGlass(k, taperTube(pts, (t) => r0 + (r1 - r0) * t - wall, { inward: true }).geo, {}, kind);
  return outer;
};
const flame = (kind, h, r) => {
  const g = lathe([[0, 0], [r * 0.7, h * 0.12], [r, h * 0.3], [r * 0.75, h * 0.6], [r * 0.3, h * 0.88], [0, h]], 14);
  const m = new THREE.Mesh(g, flameMaterial(kind));
  m.name = `flame-${kind}`; m.renderOrder = 3; m.visible = false; m.userData.noBounds = true;
  return m;
};

// Paper labels, one shared material per text, written in an iron-gall brown hand.
const labelCache = new Map();
function labelMaterial(text) {
  if (labelCache.has(text)) return labelCache.get(text);
  const c = canvasOf(256);
  let m;
  if (c) {
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#e6d8b8'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(120,90,50,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2); }
    g.strokeStyle = 'rgba(70,40,20,0.7)'; g.lineWidth = 2; g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#3a2412'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 44; g.font = `italic ${size}px Georgia, serif`;
    while (g.measureText(text).width > 220 && size > 16) { size -= 2; g.font = `italic ${size}px Georgia, serif`; }
    g.fillText(text, 128, 66);
    m = paperMaterial(c, `label-${text}`);
  } else m = paperMaterial(null);
  labelCache.set(text, m);
  return m;
}
// The J-tube's paper scales: quarter-inch marks with every inch longer.
let scaleCanvas;
function scaleMaterial() {
  if (scaleCanvas === undefined) {
    scaleCanvas = canvasOf(64);
    if (scaleCanvas) {
      scaleCanvas.height = 512;
      const g = scaleCanvas.getContext('2d');
      g.fillStyle = '#e4d6b4'; g.fillRect(0, 0, 64, 512);
      g.fillStyle = '#3a2412';
      for (let i = 0; i < 32; i++) { const y = i * 16; g.fillRect(0, y, i % 4 === 0 ? 40 : 18, 2); }
    }
  }
  const m = paperMaterial(scaleCanvas, 'jtube-scale');
  if (m.map) { m.map.wrapT = THREE.RepeatWrapping; }
  return m;
}

// ── Each model: build(k, ctx, opts) → { liquids?(out), points, move?(groups), movers?, extra? }.
const B = {};

B.flask = (k, c, o) => {
  // A bolt-head flask, round-bodied with a long neck, standing in a ring of plaited straw.
  const R = o.R ?? 0.06, w = 0.0016, cy = R + 0.012, rn = 0.016, nTop = cy + R + 0.12;
  const outer = [[0, cy - R], ...sphereProfile(R, cy, rn).slice(1), [rn, nTop - 0.008], [rn + 0.004, nTop]];
  const { shell, inner } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 40));
  k.add('hemp', torus(R * 0.55, 0.008, 8, 28), { at: [0, 0.008, 0], rot: [PI / 2, 0, 0] });
  const prof = [[0, cy - R + w * 1.6], ...inner.slice(0, -1)];
  return {
    points: { mouth: v3(0, nTop, 0), heat: v3(0, cy - R, 0), centre: v3(0, cy, 0) },
    liquids: () => ({ main: liquid({ profile: prof, material: liquidMaterial('water'), name: 'main' }), solid: liquid({ profile: prof, material: liquidMaterial('powder', '#f2f0ea'), name: 'solid', heap: true }) }),
  };
};

function retortBody(k, { sealed = false } = {}) {
  const R = 0.075, w = 0.0018, cy = R + 0.003, rn = 0.027;
  const outer = [[0, cy - R], ...sphereProfile(R, cy, rn, 16).slice(1), [rn, cy + Math.sqrt(R * R - rn * rn) + 0.012]];
  const { shell, inner } = shellProfile(outer, w, { lip: false });
  addGlass(k, lathe(shell, 40));
  const y1 = outer[outer.length - 1][1] - 0.004;
  const pts = [[0, y1, 0], [0.02, y1 + 0.045, 0], [0.09, y1 + 0.05, 0], [0.2, y1 - 0.02, 0], [0.33, y1 - 0.11, 0], [0.43, y1 - 0.18, 0]];
  const neck = glassNeck(k, pts, rn, sealed ? 0.006 : 0.009, w * 0.9);
  if (sealed) addGlass(k, sphere(0.0072, 10, 8), { at: [neck.end.x, neck.end.y, neck.end.z] });
  // The neck's centre line, from where it leaves the bulb to its tip, for the bench's pipe and the
  // beads that gather on its cooler glass.
  const line = neck.curve.getSpacedPoints(16).map((p) => v3(p.x, p.y, p.z));
  return { R, cy, inner, neck, w, line };
}
B.retort = (k) => {
  const { R, cy, inner, neck, w, line } = retortBody(k);
  const prof = [[0, cy - R + w * 1.6], ...inner.slice(0, -2)];
  return {
    points: { neck: line, neckTip: v3(neck.end.x, neck.end.y, neck.end.z), neckDir: v3(neck.dir.x, neck.dir.y, neck.dir.z), heat: v3(0, cy - R, 0), centre: v3(0, cy, 0) },
    liquids: () => ({ main: liquid({ profile: prof, material: liquidMaterial('water'), name: 'main' }), solid: liquid({ profile: prof, material: liquidMaterial('powder', '#b8402a'), name: 'solid', heap: true }) }),
  };
};
B['sealed-retort'] = (k) => {
  // Lavoisier's: the retort's neck drawn out and melted shut in the flame.
  const { R, cy, inner, neck, w, line } = retortBody(k, { sealed: true });
  const prof = [[0, cy - R + w * 1.6], ...inner.slice(0, -2)];
  return {
    points: { neck: line, sealedTip: v3(neck.end.x, neck.end.y, neck.end.z), heat: v3(0, cy - R, 0), centre: v3(0, cy, 0) },
    liquids: () => ({ main: liquid({ profile: prof, material: liquidMaterial('water'), name: 'main' }), solid: liquid({ profile: prof, material: liquidMaterial('powder', '#d6d8d4'), name: 'solid', heap: true }) }),
  };
};

/** A gas jar's glass and its inner profile, mouth at y = 0, closed end up (upturned), or upright. */
function jarGlass(k, { r = JAR.r, H = JAR.H, w = 0.0024, upright = false, at = [0, 0, 0], kind = 'clear', group } = {}) {
  const ro = r, ri = r - w, dome = [];
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (PI / 2); dome.push([Math.cos(a) * ro, H - 0.03 + Math.sin(a) * 0.03]); }
  const outerFromMouth = [[ri, 0], [ro + 0.005, 0], [ro + 0.005, 0.006], [ro, 0.012], [ro, H - 0.03], ...dome.slice(0, -1), [0, H]];
  const innerUp = [[ri, 0.001], [ri, H - 0.03], ...dome.slice(0, -1).map(([x, y]) => [Math.max(0.001, x - w), y - w]), [0, H - w]];
  const prof = [...outerFromMouth, ...innerUp.slice().reverse()];
  const flip = (p) => p.map(([x, y]) => [x, H - y]);
  addGlass(k, lathe(upright ? flip(prof).reverse() : prof, 40), { at, group }, kind);
  return { inner: upright ? flip(innerUp).reverse() : innerUp, H, ri };
}
// The tall gas jar: 12.4 cm across and 27 cm tall, holding about 2.8 litres (core/vessels.js's
// jar: 113 cm² by 25 cm), so the most gas an experiment makes (fixed air, 2.4 L) fits in it.
const JAR = { r: 0.062, H: 0.27 };
B['gas-jar'] = (k, c, o) => {
  const up = !!o.upright, J = jarGlass(k, { upright: up, r: o.r ?? JAR.r, H: o.H ?? JAR.H });
  return {
    points: { mouth: v3(0, up ? J.H : 0, 0), top: v3(0, up ? 0 : J.H, 0) },
    extra: { jarH: J.H, jarRadius: J.ri },
    liquids: () => ({ main: liquid({ profile: J.inner, material: liquidMaterial('water'), name: 'main' }) }),
    gas: !up,
  };
};
B.phial = (k) => {
  const r = 0.013, H = 0.075, w = 0.0012;
  const outer = [[0, 0], [r * 0.8, 0], [r, 0.006], [r, H - 0.022], [r * 0.55, H - 0.01], [r * 0.5, H - 0.003], [r * 0.6, H]];
  const { shell, inner } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 28));
  return { points: { mouth: v3(0, H, 0) }, liquids: () => ({ main: liquid({ profile: [[0, w * 1.6], ...inner.slice(0, -1)], material: liquidMaterial('water'), name: 'main' }) }) };
};
B['spark-globe'] = (k) => {
  // A thick globe with a brass cap and stopcock; two wires come in through the cap to a spark gap.
  const R = 0.09, cy = 0.1, rn = 0.022, w = 0.004;
  const outer = [[0, cy - R], ...sphereProfile(R, cy, rn).slice(1), [rn, cy + R + 0.03]];
  const { shell, inner } = shellProfile(outer, w, { lip: false });
  addGlass(k, lathe(shell, 40), {}, 'thick');
  const yc = cy + R + 0.03;
  k.add('brass', lathe([[rn - 0.002, yc - 0.03], [rn + 0.006, yc - 0.03], [rn + 0.008, yc], [rn * 0.7, yc + 0.012], [0.008, yc + 0.014]], 20));
  k.add('brass', cyl(0.008, 0.008, 0.05, 10), { at: [0, yc + 0.04, 0] });
  k.add('brass', alongX(cyl(0.011, 0.011, 0.03, 10)), { at: [0, yc + 0.055, 0] });
  k.add('brass', box(0.006, 0.004, 0.045), { at: [0, yc + 0.072, 0] });
  // Each wire ends in a small ball, the two balls a few millimetres apart: the spark jumps between
  // their facing sides. Outside, each wire comes to a knob for the discharger.
  const ball = 0.0026, gap = 0.003, bx = gap / 2 + ball;
  for (const sx of [-1, 1]) {
    k.add('brass', tubeAlong([[sx * 0.012, yc + 0.01, 0], [sx * 0.01, cy + 0.03, 0], [sx * bx, cy + ball * 0.6, 0]], 0.0012, 5, false, 12));
    k.add('brass', sphere(ball, 8, 6), { at: [sx * bx, cy, 0] });
    k.add('brass', sphere(0.006, 8, 6), { at: [sx * 0.03, yc + 0.012, 0] });
    k.add('brass', tubeAlong([[sx * 0.012, yc + 0.01, 0], [sx * 0.03, yc + 0.012, 0]], 0.0012, 5, false, 4));
  }
  k.add('mahogany', ring(0.05, 0.012, 0.012, 24), { at: [0, 0.012, 0] });
  return {
    points: {
      spark: v3(0, cy, 0), cock: v3(0, yc + 0.055, 0), centre: v3(0, cy, 0),
      // The facing sides of the two balls, and the knobs outside on the cap.
      electrodeL: v3(-gap / 2, cy, 0), electrodeR: v3(gap / 2, cy, 0),
      postL: v3(-0.03, yc + 0.012, 0), postR: v3(0.03, yc + 0.012, 0),
    },
    extra: { globeRadius: R - w },
    liquids: () => ({ main: liquid({ profile: [[0, cy - R + w * 1.6], ...inner.slice(0, -1)], material: liquidMaterial('water'), name: 'dew' }) }),
  };
};

B['j-tube'] = (k) => {
  // Boyle's J-tube (1662): a long open leg and a short sealed one, a bend in a box against spills,
  // paper scales pasted along both legs, hung from the stair by strings.
  const r = 0.0075, w = 0.0016, gapX = 0.045, yb = 0.06, shortTop = yb + 0.34, longTop = yb + 2.45;
  const path = [[gapX / 2, shortTop, 0], [gapX / 2, yb + 0.05, 0], [gapX / 2 - 0.004, yb + 0.012, 0], [0, yb - 0.006, 0], [-gapX / 2 + 0.004, yb + 0.012, 0], [-gapX / 2, yb + 0.05, 0], [-gapX / 2, longTop, 0]];
  const outer = taperTube(path, () => r, { segs: 120, radial: 12 });
  addGlass(k, outer.geo);
  addGlass(k, taperTube(path, () => r - w, { segs: 120, radial: 12, inward: true }).geo);
  addGlass(k, sphere(r, 12, 8), { at: [gapX / 2, shortTop, 0] });
  addGlass(k, lathe([[r - w, 0], [r, 0], [r + 0.006, 0.012], [r + 0.0045, 0.013], [r - w, 0.002]], 14), { at: [-gapX / 2, longTop, 0] });
  // The box, the scales and the strings.
  const bw = 0.2, bh = 0.14, bd = 0.12, t = 0.012;
  k.add('deal', slab(bw, t, bd, 0.003), { at: [0, t / 2, 0], grain: 'x' });
  for (const sz of [-1, 1]) k.add('deal', slab(bw, bh, t, 0.003), { at: [0, bh / 2, sz * (bd / 2 - t / 2)], grain: 'x' });
  for (const sx of [-1, 1]) k.add('deal', slab(t, bh, bd - 2 * t, 0.003), { at: [sx * (bw / 2 - t / 2), bh / 2, 0], grain: 'z' });
  const sm = scaleMaterial();
  const strip = (h) => { const g = box(0.012, h, 0.0006); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * (h / 0.2032)); g.userData.uv = 'own'; return g; };
  k.add(null, strip(shortTop - yb - 0.05), { at: [gapX / 2 + r + 0.006, (shortTop + yb + 0.05) / 2, -r * 0.5], material: sm, key: 'scale' });
  k.add(null, strip(longTop - yb - 0.05), { at: [-gapX / 2 - r - 0.006, (longTop + yb + 0.05) / 2, -r * 0.5], material: sm, key: 'scale' });
  for (const [x, y] of [[-gapX / 2, longTop - 0.05], [gapX / 2, shortTop - 0.02]]) k.add('silkCord', tubeAlong([[x, y, -r], [x, y + 0.004, -r - 0.002], [x * 0.5, longTop + 0.25, -0.02]], 0.0009, 4, false, 6));
  // Quicksilver: one tube along the J from the long leg's level, round the bend, to the short leg's.
  const rm = r - w - 0.0004, area = PI * rm * rm;
  const bendLen = PI * (gapX / 2) * 1.05;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)), liquidMaterial('mercury'));
  mesh.name = 'mercury'; mesh.visible = false; mesh.renderOrder = 2;
  const legMax = shortTop - (yb + 0.05) - r;
  const merc = {
    mesh, capacity_mL: area * (bendLen + 2 * legMax + 0.1) * 1e6, level: yb + 0.05, volume_mL: 0, short: 0, long: 0,
    /** Heights of the quicksilver above the top of the bend in the short and long legs (metres). */
    setLevels(shortH, longH) {
      merc.short = Math.max(0, Math.min(legMax, shortH)); merc.long = Math.max(0, Math.min(longTop - yb - 0.06, longH));
      const pts = [];
      const add = (x, y) => pts.push(new THREE.Vector3(x, y, 0));
      add(gapX / 2, yb + 0.05 + merc.short); add(gapX / 2, yb + 0.05); add(gapX / 2 - 0.004, yb + 0.012); add(0, yb - 0.006); add(-gapX / 2 + 0.004, yb + 0.012); add(-gapX / 2, yb + 0.05); add(-gapX / 2, yb + 0.05 + merc.long);
      mesh.geometry.dispose();
      mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, rm, 10, false);
      mesh.visible = true;
      merc.volume_mL = area * (bendLen + merc.short + merc.long) * 1e6;
      merc.level = yb + 0.05 + Math.max(merc.short, merc.long);
      return merc;
    },
    volumeAt: (y) => area * (bendLen + 2 * Math.max(0, Math.min(legMax, y - (yb + 0.05)))) * 1e6,
    levelAt: (mL) => yb + 0.05 + Math.max(0, Math.min(legMax, (mL / 1e6 / area - bendLen) / 2)),
    setVolume(mL) { if (mL <= 0) { mesh.visible = false; merc.volume_mL = 0; merc.level = yb + 0.05; return merc; } const h = merc.levelAt(Math.min(mL, merc.capacity_mL)) - (yb + 0.05); return merc.setLevels(h, h); },
    setFraction(f) { return merc.setVolume(f * merc.capacity_mL); },
    setMaterial(m) { mesh.material = m; return merc; },
  };
  return {
    points: { longMouth: v3(-gapX / 2, longTop, 0), shortTop: v3(gapX / 2, shortTop, 0), bend: v3(0, yb, 0) },
    liquids: (out) => { out.root.add(mesh); return { mercury: merc }; },
    extra: { setLevels: (a, b) => merc.setLevels(a, b), inch: 0.0254 },
  };
};

B['boyle-air-pump'] = (k, c, o) => {
  // Hooke's pump for Boyle (1660): a glass receiver of about 30 wine quarts on a wooden frame, a
  // brass stopcock under it, a cast brass cylinder 14 in long and 3 in across hung below, its
  // leather-packed plunger moved by a toothed iron rack turned by a handle.
  const top = 0.92, R = 0.19, cyR = top + 0.04 + 0.07 + R;
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('oak', slab(0.06, top, 0.06, 0.006), { at: [x * 0.22, top / 2, z * 0.22], grain: 'y' });
  k.add('oak', slab(0.56, 0.045, 0.56, 0.008), { at: [0, top + 0.0225, 0], grain: 'x' });
  for (const sz of [-1, 1]) k.add('oak', slab(0.44, 0.05, 0.04, 0.005), { at: [0, 0.18, sz * 0.22], grain: 'x' });
  for (const sx of [-1, 1]) k.add('oak', slab(0.04, 0.05, 0.44, 0.005), { at: [sx * 0.22, 0.18, 0], grain: 'z' });
  // The receiver: a globe with a neck at the bottom into the stopcock and a brass-ringed mouth at the top.
  const w = 0.004, rn = 0.045, rt = 0.05;
  const outer = [[0.025, cyR - R - 0.06], ...sphereProfile(R, cyR, rt, 22, -Math.acos(rn / R)).map(([r, y]) => [r, y]), [rt, cyR + Math.sqrt(R * R - rt * rt) + 0.012]];
  outer.unshift([0.025, cyR - Math.sqrt(R * R - rn * rn) - 0.06]);
  outer.splice(1, 1, [rn * 0.8, cyR - Math.sqrt(R * R - rn * rn) - 0.04]);
  const { shell } = shellProfile(outer, w, { lip: false });
  addGlass(k, lathe(shell.slice(0, -1), 48), {}, 'thick');
  const yTop = outer[outer.length - 1][1];
  k.add('brass', lathe([[rt - 0.004, yTop - 0.025], [rt + 0.012, yTop - 0.025], [rt + 0.014, yTop + 0.004], [rt - 0.002, yTop + 0.006]], 28));
  k.add('brass', cyl(rt + 0.016, rt + 0.016, 0.01, 28), { at: [0, yTop + 0.011, 0] });
  k.add('brass', cyl(0.012, 0.014, 0.04, 12), { at: [0, yTop + 0.036, 0] });
  k.add('brass', box(0.05, 0.008, 0.012), { at: [0, yTop + 0.06, 0] });
  // The stopcock between receiver and cylinder, with its key.
  const yS = top + 0.045;
  k.add('brass', lathe([[0.012, yS], [0.05, yS], [0.05, yS + 0.012], [0.03, yS + 0.02], [0.028, yS + 0.07], [0.035, yS + 0.08], [0.012, yS + 0.08]], 20));
  k.add('brass', alongZ(cyl(0.016, 0.014, 0.1, 12)), { at: [0, yS + 0.045, 0] });
  k.add('brass', slab(0.008, 0.06, 0.012, 0.002), { at: [0, yS + 0.045, 0.06] });
  // The brass cylinder under the board, 14 in long (0.356 m), 3 in across (0.076 m) inside.
  const cl = 0.356, cr = 0.038 + 0.008, yC = top - 0.01 - cl;
  k.add('brass', lathe([[0.038, yC], [cr + 0.008, yC], [cr + 0.008, yC + 0.012], [cr, yC + 0.016], [cr, yC + cl - 0.016], [cr + 0.012, yC + cl - 0.01], [cr + 0.012, yC + cl], [0.038, yC + cl], [0.038, yC]], 28));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; k.add('wrought', cyl(0.005, 0.005, 0.06, 6), { at: [Math.cos(a) * (cr + 0.006), top - 0.02, Math.sin(a) * (cr + 0.006)] }); }
  // The rack (slides) and the handle on its pinion (spins about x), in a bracket on the legs.
  const yP = yC - 0.06;
  k.group('rack', [0, 0, 0]);
  k.add('wrought', box(0.022, 0.42, 0.016), { at: [0, yC - 0.08, 0.012], group: 'rack' });
  for (let i = 0; i < 18; i++) k.add('wrought', box(0.024, 0.008, 0.008), { at: [0, yC - 0.27 + i * 0.022, 0.024], group: 'rack' });
  k.add('wrought', alongX(cyl(0.008, 0.008, 0.48, 10)), { at: [0, yP, 0.045] });
  for (const sx of [-1, 1]) k.add('wrought', slab(0.012, 0.08, 0.06, 0.003), { at: [sx * 0.2, yP, 0.045] });
  k.group('handle', [0.26, yP, 0.045]);
  k.add('wrought', slab(0.012, 0.2, 0.024, 0.004), { at: [0.26, yP - 0.1, 0.045], group: 'handle' });
  k.add('wrought', alongX(cyl(0.007, 0.007, 0.1, 8)), { at: [0.3, yP - 0.19, 0.045], group: 'handle' });
  k.add('ash', alongX(lathe([[0.012, -0.04], [0.016, -0.03], [0.017, 0], [0.016, 0.03], [0.012, 0.04]], 12)), { at: [0.31, yP - 0.19, 0.045], group: 'handle' });
  // Inside the receiver: where a base 10 cm across rests on the curve of the glass (the candle's
  // stick, the Torricelli tube's dish), the bottom of the globe (the bladder), and where the
  // watch's thread is tied, just under the cover.
  const Ri = R - w, rest = (r) => v3(0, cyR - Math.sqrt(Ri * Ri - r * r) + 0.001, 0);
  return {
    points: {
      inside: v3(0, cyR, 0), cover: v3(0, yTop + 0.02, 0), stopcock: v3(0, yS + 0.045, 0), handle: v3(0.31, yP - 0.19, 0.045),
      candle: rest(0.05), floor: rest(0.03), watch: v3(0, yTop - 0.006, 0),
    },
    move: (g) => mover('spin', g.handle, X),
    movers: (g) => ({ rack: mover('slide', g.rack, Y, { range: [-0.2, 0] }) }),
    extra: { receiverRadius: R, receiver_L: (4 / 3) * PI * (R - w) ** 3 * 1000 },
  };
};

B['torricelli-tube'] = (k) => {
  // A yard of glass tube, sealed at the top, standing in a dish of quicksilver.
  const r = 0.006, w = 0.0014, L = 0.9, dr = 0.05;
  addGlass(k, lathe(shellProfile([[0, 0.004], [r, 0.004], [r, L - r], [r * 0.6, L - 0.002], [0.0004, L]], w, { lip: false }).shell, 14));
  k.add('clay', lathe([[0, 0], [dr * 0.85, 0], [dr, 0.022], [dr - 0.004, 0.024], [dr * 0.82, 0.006], [0, 0.006]], 28));
  const colProf = [[r - w, 0.006], [r - w, L - 0.006]];
  return {
    points: { top: v3(0, L, 0), dish: v3(0, 0.012, 0) },
    liquids: (out) => {
      const pool = liquid({ profile: [[dr * 0.82 - 0.001, 0.006], [dr - 0.005, 0.02]], material: liquidMaterial('mercury'), name: 'dish' });
      pool.setFraction(0.6);
      out.root.add(pool.mesh);
      return { column: liquid({ profile: colProf, material: liquidMaterial('mercury'), name: 'column' }), dish: pool };
    },
    extra: { inchesOfMercury: (inches) => 0.012 + inches * 0.0254 },
  };
};
B.bladder = (k) => {
  // A lamb's bladder, tied off at the neck with a little air in it; it swells (rise 0..1).
  k.group('swell', [0, 0.05, 0]);
  k.add('bladder', warp(sphere(0.06, 18, 12), (v) => { v.y *= 0.85; const a = Math.atan2(v.z, v.x); v.x *= 1 + 0.02 * Math.sin(a * 7 + v.y * 40); v.z *= 1 + 0.02 * Math.sin(a * 5 - v.y * 30); }), { at: [0, 0.05, 0], group: 'swell' });
  k.add('bladder', lathe([[0.004, 0], [0.012, 0.004], [0.008, 0.02], [0.011, 0.03], [0.004, 0.032]], 10), { at: [0, 0.1, 0], group: 'swell' });
  k.add('cord', torus(0.009, 0.0016, 4, 12), { at: [0, 0.122, 0], rot: [PI / 2, 0, 0], group: 'swell' });
  return {
    points: { neck: v3(0, 0.13, 0) },
    move: (g) => mover('rise', g.swell, Y, { range: [0, 1], set: (v) => { const u = Math.max(0, Math.min(1, v)); g.swell.scale.set(0.95 + 0.2 * u, 0.45 + 0.75 * u, 0.85 + 0.3 * u); } }),
    init: (mv) => mv.set(0),
  };
};
B.watch = (k) => {
  // A pocket watch of the 1660s: a brass case, a white enamel dial with a single hand, hung on a thread.
  const y = 0.03;
  k.add('brass', alongZ(lathe([[0, -0.008], [0.023, -0.008], [0.025, -0.004], [0.025, 0.004], [0.022, 0.008], [0, 0.009]], 24)), { at: [0, y, 0] });
  k.add('marble', alongZ(cyl(0.02, 0.02, 0.002, 24)), { at: [0, y, 0.0085] });
  k.add('pewter', box(0.0016, 0.015, 0.001), { at: [0.003, y + 0.006, 0.0102], rot: [0, 0, -0.4] });
  k.add('brass', torus(0.006, 0.0014, 5, 12), { at: [0, y + 0.03, 0] });
  k.add('brass', cyl(0.003, 0.003, 0.006, 8), { at: [0, y + 0.026, 0] });
  k.add('silkCord', tubeAlong([[0, y + 0.036, 0], [0, y + 0.13, 0]], 0.0006, 4, false, 2));
  return { points: { hang: v3(0, y + 0.13, 0) } };
};
B.candle = (k, c, o) => {
  // A tallow candle in a brass stick: a dished base to catch drips, a short stem and socket.
  k.add('brass', lathe([[0, 0], [0.05, 0], [0.052, 0.006], [0.046, 0.012], [0.016, 0.016], [0.012, 0.03], [0.014, 0.06], [0.01, 0.075], [0.016, 0.08], [0.018, 0.088], [0.0115, 0.09], [0.0115, 0.075]], 28));
  k.add(null, warp(cyl(0.011, 0.0112, 0.14, 18), (v) => { if (v.y > 0.065) v.x += Math.sin(v.z * 300) * 0.0004; }), { at: [0, 0.088 + 0.07, 0], material: waxMaterial(), key: 'wax' });
  k.add('leatherDark', cyl(0.0008, 0.0008, 0.01, 5), { at: [0, 0.088 + 0.145, 0], rot: [0, 0, 0.15] });
  const f = flame('candle', 0.032, 0.0065), fy = 0.088 + 0.146;
  f.position.set(0, fy, 0);
  return { points: { wick: v3(0, fy, 0), flame: v3(0, fy + 0.016, 0) }, flames: [f], litDefault: !!o.lit };
};
B['spirit-lamp'] = (k, c, o) => {
  // A glass spirit lamp: a squat font, a brass collar and wick tube, a cotton wick.
  const outer = [[0, 0], [0.04, 0], [0.046, 0.008], [0.046, 0.035], [0.03, 0.055], [0.014, 0.062], [0.014, 0.068]];
  const { shell, inner } = shellProfile(outer, 0.0025);
  addGlass(k, lathe(shell, 32), {}, 'green');
  k.add('brass', lathe([[0.012, 0.06], [0.018, 0.062], [0.018, 0.074], [0.008, 0.078], [0.006, 0.09], [0.004, 0.09]], 20));
  k.add('canvas', cyl(0.0038, 0.0038, 0.012, 8), { at: [0, 0.094, 0] });
  const f = flame('spirit', 0.04, 0.009); f.position.set(0, 0.1, 0);
  return {
    points: { flame: v3(0, 0.115, 0) }, flames: [f], litDefault: !!o.lit,
    liquids: () => { const L = liquid({ profile: [[0, 0.004], ...inner.slice(0, -2)], material: liquidMaterial('spirit', '#e8e0c8'), name: 'spirit' }); L.setFraction(0.5); return { spirit: L }; },
  };
};
B.splint = (k) => {
  k.add('deal', slab(0.2, 0.003, 0.009, 0.0008), { at: [0, 0.0015, 0], grain: 'x' });
  k.add('ember', slab(0.012, 0.0032, 0.0092, 0.0008), { at: [0.104, 0.0015, 0] });
  const f = flame('candle', 0.03, 0.006); f.position.set(0.11, 0.0015, 0); f.rotation.z = -1.2;
  return { points: { tip: v3(0.11, 0.0015, 0) }, flames: [f], glow: true };
};
B.furnace = (k) => {
  // The chemist's portable furnace: fired clay bound with iron hoops on three iron feet, an ash-pit
  // door below the grate and a fire door above it, an iron ring on top to carry the vessel.
  const R = 0.2, H = 0.46, y0 = 0.12;
  const outer = [[R * 0.9, y0], [R, y0 + 0.02], [R, y0 + H - 0.03], [R * 0.96, y0 + H]];
  k.add('clayBuff', lathe([...outer, [R * 0.68, y0 + H], [R * 0.7, y0 + 0.05], [R * 0.9, y0]], 36));
  k.add('soot', lathe([[R * 0.69, y0 + H - 0.002], [R * 0.7, y0 + 0.05]], 36));
  for (const y of [y0 + 0.06, y0 + H * 0.5, y0 + H - 0.06]) k.add('wrought', ring(R + 0.004, 0.005, 0.016, 36), { at: [0, y, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.add('wrought', slab(0.03, y0 + 0.04, 0.018, 0.004), { at: [Math.cos(a) * (R - 0.02), (y0 + 0.04) / 2, Math.sin(a) * (R - 0.02)], rot: [0, -a, 0] }); }
  for (const [y, h] of [[y0 + 0.06, 0.07], [y0 + 0.2, 0.1]]) k.add('cast', slab(0.012, h, 0.12, 0.003), { at: [R + 0.008, y, 0] });
  k.add('wrought', ring(R * 0.72, 0.02, 0.008, 24), { at: [0, y0 + H + 0.008, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.add('wrought', box(0.03, 0.03, 0.02), { at: [Math.cos(a) * R * 0.62, y0 + H + 0.025, Math.sin(a) * R * 0.62], rot: [0, -a, 0] }); }
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * R * 0.6; k.add('ember', box(0.03 + r() * 0.025, 0.022, 0.028), { at: [Math.cos(a) * rr, y0 + H - 0.08 + r() * 0.03, Math.sin(a) * rr], rot: [r() * 2, r() * 3, r() * 2] }); }
  return { points: { top: v3(0, y0 + H + 0.016, 0), fireDoor: v3(R + 0.01, y0 + 0.2, 0) }, glow: true };
};
B['sand-bath'] = (k) => {
  // A small furnace for the bench: a pot of fired clay bound with iron, on three short iron feet,
  // a fire door in front over a closed ash-pit door, and on top an iron dish of sand that the
  // retort or flask is bedded in, so the glass is heated evenly and does not crack on the coals.
  const R = 0.115, y0 = 0.03, H = 0.17, y1 = y0 + H;
  k.add('clay', lathe([[R * 0.94, y0], [R, y0 + 0.015], [R * 0.93, y1 - 0.01], [R * 0.92, y1], [R * 0.78, y1], [R * 0.8, y0 + 0.04], [R * 0.94, y0]], 32));
  for (const y of [y0 + 0.03, y1 - 0.025]) k.add('wrought', ring(R * (y < y0 + 0.1 ? 0.995 : 0.94) + 0.003, 0.004, 0.012, 32), { at: [0, y, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI / 2; k.add('wrought', slab(0.022, y0 + 0.012, 0.014, 0.003), { at: [Math.cos(a) * (R - 0.02), (y0 + 0.012) / 2, Math.sin(a) * (R - 0.02)], rot: [0, -a, 0] }); }
  for (const sx of [-1, 1]) k.add('wrought', torus(0.018, 0.003, 5, 14), { at: [sx * (R * 0.94 + 0.012), y1 - 0.05, 0], rot: [0, PI / 2, 0] });
  // The fire door's opening, with the coals glowing in it, framed in cast iron; the ash-pit door shut.
  const zf = R * 0.955, dy = y0 + 0.095;
  k.add('ember', box(0.06, 0.04, 0.012), { at: [0, dy, zf - 0.004] });
  for (const [w, h, x, y] of [[0.074, 0.007, 0, dy + 0.023], [0.074, 0.007, 0, dy - 0.023], [0.007, 0.046, -0.034, dy], [0.007, 0.046, 0.034, dy]]) k.add('cast', box(w, h, 0.006), { at: [x, y, zf + 0.004] });
  k.add('cast', box(0.07, 0.03, 0.005), { at: [0, y0 + 0.035, R * 0.985] });
  k.add('soot', box(0.05, 0.03, 0.002), { at: [0, dy, zf - 0.011] });
  // The sand dish: cast iron, its rim resting on the furnace's mouth, full of sand nearly to the brim.
  const rim = y1 + 0.03;
  k.add('cast', lathe([[0, y1 - 0.03], [0.07, y1 - 0.03], [0.095, y1 - 0.005], [0.103, rim - 0.004], [0.118, rim - 0.002], [0.118, rim + 0.004], [0.099, rim + 0.002], [0.09, y1 - 0.0], [0.066, y1 - 0.024], [0, y1 - 0.024]], 32));
  const sandY = rim - 0.004;
  // The sand: a low heap, its grain laid flat across the top (not wrapped round like a turned piece).
  const sandGeo = warp(cyl(0.099, 0.092, 0.012, 32, false, 2), (v) => { if (v.y > 0) v.y += Math.sin(v.x * 140) * 0.0008 + Math.cos(v.z * 120) * 0.0008 - (v.x * v.x + v.z * v.z) * 0.3; });
  sandGeo.userData.uv = null;
  k.add('earthTrack', sandGeo, { at: [0, sandY - 0.006, 0] });
  return {
    points: {
      // Where a vessel's bottom rests, bedded a centimetre into the sand.
      top: v3(0, sandY - 0.01, 0), sand: v3(0, sandY, 0),
      fireDoor: v3(0, dy, zf + 0.008), heat: v3(0, y1 - 0.03, 0),
    },
    glow: true,
    extra: { sandRadius: 0.099 },
  };
};
B['burning-lens'] = (k) => {
  // Priestley's 12-inch lens in a turned frame on a yoke that tilts toward the Sun.
  const R = 0.1524, t0 = 0.026, cy = 0.78, G2 = 'tilt';
  k.add('oak', lathe([[0, 0], [0.16, 0], [0.16, 0.03], [0.05, 0.05], [0.035, 0.09], [0.03, 0.5], [0.045, 0.52], [0.045, 0.55], [0, 0.55]], 24), { grain: 'y' });
  k.add('oak', slab(0.4, 0.04, 0.05, 0.006), { at: [0, 0.57, 0], grain: 'x' });
  for (const sx of [-1, 1]) k.add('oak', slab(0.04, cy - 0.57 + 0.04, 0.05, 0.006), { at: [sx * (R + 0.045), (cy + 0.57) / 2, 0], grain: 'y' });
  k.group(G2, [0, cy, 0]);
  const lens = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12, r = u * R; lens.push([r, (t0 / 2) * (1 - u * u) + 0.002]); }
  // Biconvex: the lower face from the centre out, the upper face from the rim back in.
  const prof = [...lens.map(([r, y]) => [r, -y]), ...lens.slice().reverse()];
  addGlass(k, alongZ(lathe(prof, 48)), { at: [0, cy, 0], group: G2 }, 'crown');
  k.add('mahogany', alongZ(lathe([[R - 0.004, -0.02], [R + 0.025, -0.02], [R + 0.028, 0], [R + 0.025, 0.02], [R - 0.004, 0.02], [R - 0.002, 0.004], [R - 0.002, -0.004], [R - 0.004, -0.02]], 48)), { at: [0, cy, 0], group: G2 });
  for (const sx of [-1, 1]) k.add('brass', alongX(cyl(0.012, 0.012, 0.05, 10)), { at: [sx * (R + 0.04), cy, 0], group: G2 });
  return { points: { centre: v3(0, cy, 0), focus: v3(0, cy, 0.5) }, move: (g) => mover('swing', g.tilt, X, { range: [-1, 1] }), extra: { focalLength_est: 0.5 } };
};

function trough(k, { iw, id, ih, t = 0.025, look = 'oakOld', hoops = true }) {
  k.add(look, slab(iw + 2 * t, t, id + 2 * t, 0.004), { at: [0, t / 2, 0], grain: 'x' });
  for (const sz of [-1, 1]) k.add(look, slab(iw + 2 * t, ih, t, 0.004), { at: [0, t + ih / 2, sz * (id / 2 + t / 2)], grain: 'x' });
  for (const sx of [-1, 1]) k.add(look, slab(t, ih, id, 0.004), { at: [sx * (iw / 2 + t / 2), t + ih / 2, 0], grain: 'z' });
  if (hoops) for (const y of [t + 0.03, t + ih - 0.03]) for (const sz of [-1, 1]) k.add('wrought', box(iw + 2 * t + 0.006, 0.02, 0.004), { at: [0, y, sz * (id / 2 + t + 0.002)] });
  return { y0: t, y1: t + ih };
}
// The pneumatic troughs. The tub is this model; its gas jar is a model of its own (sub.jar, a
// 'gas-jar'), stood upside down full of water on the shelf, so the bench can lift it out, stand it
// mouth up for a flame and put it back. A lead pipe comes in over the end wall and turns up through
// a hole in the shelf, just inside the jar's mouth: a vessel's delivery pipe is joined to its outer
// end (pipeIn, pointing along pipeInDir into the pipe), and the gas comes out at pipeOut.
function troughPipe(k, { iw, y1, shelf, sx, look = 'lead', r = 0.007 }) {
  const pipe = [[-iw / 2 - 0.09, y1 + 0.05, 0], [-iw / 2 - 0.02, y1 + 0.05, 0], [-iw / 2 + 0.03, y1 - 0.01, 0], [-iw / 2 + 0.05, shelf - 0.03, 0], [sx - 0.06, shelf - 0.03, 0], [sx - 0.01, shelf - 0.022, 0], [sx, shelf + 0.012, 0]];
  k.add(look, tubeAlong(pipe, r, 8, false, 40));
  return { pipeIn: v3(...pipe[0]), pipeInDir: v3(1, 0, 0), pipeOut: v3(...pipe[pipe.length - 1]) };
}
function troughModel({ iw, id, ih, t, look, hoops, shelfDrop, water: wDrop, jar, liquid: liq }) {
  return (k) => {
    const { y0, y1 } = trough(k, { iw, id, ih, t, look, hoops });
    const water = y1 - wDrop, shelf = water - shelfDrop, sx = iw / 2 - jar.r - 0.04;
    // The shelf across the jar's end of the tub, on two posts, with the pitch-lined hole for the pipe.
    const sw = iw / 2 - 0.004, scx = iw / 2 - sw / 2 - 0.002;
    const shelfLook = look === 'limestone' ? 'limestone' : 'pitchedWood';
    k.add(shelfLook, slab(sw, 0.018, id - 0.004, 0.003), { at: [scx, shelf - 0.009, 0], grain: 'x' });
    for (const sz of [-1, 1]) k.add(shelfLook, slab(0.03, shelf - y0 - 0.018, 0.03, 0.003), { at: [scx - sw / 2 + 0.03, (shelf + y0 - 0.018) / 2, sz * (id / 2 - 0.03)], grain: 'y' });
    k.add('pitch', cyl(0.016, 0.016, 0.0005, 16), { at: [sx, shelf + 0.0003, 0] });
    const pipe = troughPipe(k, { iw, y1, shelf, sx });
    return {
      points: { jarMouth: v3(sx, shelf, 0), jarTop: v3(sx, shelf + jar.H, 0), shelf: v3(sx, shelf, 0), water: v3(0, water, 0), ...pipe },
      sub: { jar: { id: 'gas-jar', opts: { r: jar.r, H: jar.H }, at: [sx, shelf, 0] } },
      liquids: (out, sub) => {
        const tr = liquid({ box: { w: iw, d: id, y0, y1: y1 - 0.005 }, material: liquidMaterial(liq), name: 'trough' });
        tr.setVolume(tr.volumeAt(water));
        out.root.add(tr.mesh);
        // The jar's own water (quicksilver over the mercury trough) is the jar model's liquid.
        const jl = sub.jar.liquids.main;
        if (liq === 'mercury') jl.setMaterial(liquidMaterial('mercury'));
        return { trough: tr, jar: jl };
      },
      gasIn: 'jar',
      extra: { inner: { w: iw, d: id, y0, y1 }, outer: { w: iw + 2 * t, d: id + 2 * t, h: y1 } },
    };
  };
}
// Hales's and Priestley's pneumatic trough: a wooden tub of water, its boards dark with the wet and
// the shelf pitched, just under the surface. Big enough for the 2.8-litre jar, its mouth 3.5 cm
// under the water.
B['water-trough'] = troughModel({ iw: 0.5, id: 0.3, ih: 0.22, t: 0.025, look: 'wetWood', hoops: true, shelfDrop: 0.035, water: 0.02, jar: JAR, liquid: 'water' });
// Priestley's smaller, heavier trough of quicksilver, cut in stone, for the airs that water takes
// up; its jar holds about 1.3 litres, room for the litre of dephlogisticated air the calx gives.
B['mercury-trough'] = troughModel({ iw: 0.36, id: 0.16, ih: 0.09, t: 0.035, look: 'limestone', hoops: false, shelfDrop: 0.022, water: 0.012, jar: { r: 0.045, H: 0.255 }, liquid: 'mercury' });
B.balance = (k) => {
  // A precision balance in a glazed case: a brass pillar, a beam with a long pointer over an arc, two pans hung on fine chains.
  const W = 0.62, D = 0.32, H = 0.62, t = 0.02, by = 0.48, half = 0.2;
  k.add('mahogany', slab(W, 0.04, D, 0.006), { at: [0, 0.02, 0], grain: 'x' });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('mahogany', slab(t, H - 0.06, t, 0.003), { at: [x * (W / 2 - t / 2), 0.04 + (H - 0.06) / 2, z * (D / 2 - t / 2)], grain: 'y' });
  k.add('mahogany', slab(W, 0.03, D, 0.004), { at: [0, H - 0.015, 0], grain: 'x' });
  for (const sz of [-1, 1]) addGlass(k, box(W - 2 * t, H - 0.09, 0.003), { at: [0, 0.04 + (H - 0.09) / 2, sz * (D / 2 - t / 2)] });
  for (const sx of [-1, 1]) addGlass(k, box(0.003, H - 0.09, D - 2 * t), { at: [sx * (W / 2 - t / 2), 0.04 + (H - 0.09) / 2, 0] });
  k.add('brass', lathe([[0, 0.04], [0.045, 0.04], [0.045, 0.055], [0.014, 0.07], [0.011, by - 0.02], [0.018, by - 0.01], [0, by - 0.01]], 20));
  k.add('brass', extrude([[-0.08, 0], [0.08, 0], [0.06, 0.012], [-0.06, 0.012]].map(([x, y]) => [x, y]), 0.004), { at: [0, 0.16, 0.022] });
  k.group('beam', [0, by, 0]);
  k.add('brass', slab(2 * half + 0.02, 0.012, 0.006, 0.002), { at: [0, by, 0], group: 'beam' });
  k.add('brass', extrude([[-0.03, -0.006], [0.03, -0.006], [0, 0.03]], 0.006), { at: [0, by, 0], group: 'beam' });
  k.add('brass', box(0.003, by - 0.17, 0.002), { at: [0, (by + 0.17) / 2, 0.012], group: 'beam' });
  const pans = {};
  for (const [name, sx] of [['panL', -1], ['panR', 1]]) {
    k.group(name, [sx * half, by, 0]);
    k.add('brass', lathe([[0, 0], [0.06, 0], [0.066, 0.012], [0.062, 0.013], [0.056, 0.003], [0, 0.003]], 28), { at: [sx * half, 0.12, 0], group: name });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.add('brass', tubeAlong([[sx * half, by - 0.006, 0], [sx * half + Math.cos(a) * 0.058, 0.132, Math.sin(a) * 0.058]], 0.0007, 4, false, 2), { group: name }); }
    k.add('brass', torus(0.006, 0.0012, 4, 10), { at: [sx * half, by - 0.004, 0], group: name });
    pans[name] = sx;
  }
  // The pans' points are the middle of each pan's floor; they ride with the beam as it swings.
  const points = { panL: v3(-half, 0.123, 0), panR: v3(half, 0.123, 0), pointer: v3(0, 0.17, 0.012) };
  return {
    points,
    move: (g) => {
      const beam = mover('swing', g.beam, Z, { range: [-0.25, 0.25], set: (a) => {
        g.beam.rotation.z = a;
        for (const [name, sx] of Object.entries(pans)) {
          g[name].position.set(sx * half * Math.cos(a), by + sx * half * Math.sin(a), 0);
          Object.assign(points[name], { x: sx * half * Math.cos(a), y: 0.123 + sx * half * Math.sin(a) });
        }
      } });
      return beam;
    },
    extra: { panRadius: 0.056 },
  };
};
function prismOnStand(k, at = [0, 0, 0], group) {
  // An equilateral prism of clear glass in a brass cradle on a turned wooden stand.
  const L = 0.12, s = 0.045, y = at[1] + 0.2;
  const tri = [[0, s / Math.sqrt(3)], [-s / 2, -s / (2 * Math.sqrt(3))], [s / 2, -s / (2 * Math.sqrt(3))]];
  const g = extrude(tri, L, [], 0.0012);
  g.rotateY(PI / 2);
  addGlass(k, g, { at: [at[0], y, at[2]], group }, 'prism');
  k.add('oak', lathe([[0, 0], [0.05, 0], [0.052, 0.012], [0.02, 0.025], [0.012, 0.06], [0.016, 0.15], [0.01, 0.16], [0, 0.16]], 20), { at, grain: 'y', group });
  for (const sx of [-1, 1]) k.add('brass', slab(0.004, 0.05, 0.03, 0.001), { at: [at[0] + sx * (L / 2 + 0.002), y - 0.008, at[2]], group });
  k.add('brass', slab(L + 0.012, 0.004, 0.012, 0.001), { at: [at[0], at[1] + 0.165, at[2]], group });
  k.add('brass', cyl(0.004, 0.004, 0.02, 8), { at: [at[0], at[1] + 0.17, at[2]], group });
  return v3(at[0], y, at[2]);
}
B.prism = (k) => ({ points: { centre: prismOnStand(k) } });
B['newton-prism'] = (k) => {
  // The prism, and the window shutter with its 1/4-inch hole half a metre behind it.
  const c = prismOnStand(k);
  k.add('oakOld', slab(0.36, 0.42, 0.03, 0.006), { at: [0, 0.21, -0.5], grain: 'y' });
  k.add('brass', alongZ(ring(0.0032 + 0.015, 0.015, 0.002, 20)), { at: [0, c.y, -0.484] });
  k.add('pitch', alongZ(cyl(0.0032, 0.0032, 0.031, 12)), { at: [0, c.y, -0.5] });
  return { points: { centre: c, hole: v3(0, c.y, -0.485), beamIn: v3(0, 0, 1) } };
};
function thermometerTube(k, { stemL, r = 0.0035, bulb = 0.012, cyl0 = false, y0 = 0.03, kind = 'clear' }) {
  const w = 0.0011, outer = [];
  if (cyl0) outer.push([0, y0], [bulb * 0.8, y0], [bulb, y0 + 0.004], [bulb, y0 + bulb * 2.4], [r, y0 + bulb * 2.4 + 0.01]);
  else { outer.push([0, y0]); for (let i = 1; i <= 10; i++) { const a = -PI / 2 + (i / 10) * (PI - Math.asin(r / bulb)); outer.push([Math.cos(a) * bulb, y0 + bulb + Math.sin(a) * bulb]); } }
  const sTop = outer[outer.length - 1][1] + stemL;
  outer.push([r, sTop - r], [r * 0.5, sTop - 0.001], [0.0003, sTop]);
  const { shell } = shellProfile(outer, w, { lip: false });
  addGlass(k, lathe(shell, 16), {}, kind);
  const bore = 0.0007, bulbTop = outer[outer.length - 4][1];
  const prof = cyl0 ? [[bulb - w, y0 + 0.002], [bulb - w, bulbTop - 0.01], [bore, bulbTop], [bore, sTop - 0.004]] : [...outer.slice(1, 10).map(([rr, yy]) => [Math.max(bore, rr - w), Math.max(yy, y0 + 0.0015)]), [bore, bulbTop + 0.002], [bore, sTop - 0.004]];
  return { prof, stem0: bulbTop + 0.002, stem1: sTop - 0.004 };
}
function degreeLiquid(T, kind, colour, lo, hi) {
  return (out) => {
    const L = liquid({ profile: [[0, T.prof[0][1]], ...T.prof], material: liquidMaterial(kind, colour), name: kind === 'mercury' ? 'mercury' : 'spirit', inset: 0.0002, seg: 10 });
    const bulbV = L.volumeAt(T.stem0), stemV = L.capacity_mL - bulbV;
    L.setDegrees = (d) => L.setVolume(bulbV + stemV * Math.max(0, Math.min(1, (d - lo) / (hi - lo))));
    L.setDegrees(lo + (hi - lo) * 0.3);
    out.root.add(L.mesh);
    return L;
  };
}
B['florentine-thermometer'] = (k) => {
  // The Accademia del Cimento's fifty-degree glass: a bulb and a fine stem of tinted spirit of wine,
  // sealed, marked with tiny enamel beads (white for each degree, black for every ten), on a turned foot.
  const T = thermometerTube(k, { stemL: 0.36, bulb: 0.016, y0: 0.05 });
  k.add('box', lathe([[0, 0], [0.04, 0], [0.04, 0.012], [0.02, 0.022], [0.016, 0.04], [0.02, 0.05], [0, 0.05]], 20), { grain: 'y' });
  for (let d = 0; d <= 50; d++) { const y = T.stem0 + ((T.stem1 - T.stem0) * d) / 50; k.add(d % 10 === 0 ? 'basalt' : 'marble', sphere(d % 10 === 0 ? 0.0016 : 0.0011, 6, 4), { at: [0.0034, y, 0.0008] }); }
  const sp = degreeLiquid(T, 'spirit', '#c8483a', 0, 50);
  return { points: { bulb: v3(0, 0.066, 0), top: v3(0, T.stem1, 0) }, liquids: (out) => { const L = sp(out); return { spirit: L }; }, degrees: [0, 50] };
};
B['fahrenheit-thermometer'] = (k) => {
  // Fahrenheit's sealed mercury thermometer (1724) with a cylindrical bulb, on a wooden scale board marked 0 to 212.
  const T = thermometerTube(k, { stemL: 0.33, bulb: 0.006, cyl0: true, y0: 0.02 });
  k.add('box', slab(0.04, 0.42, 0.008, 0.002), { at: [0, 0.21, -0.008], grain: 'y' });
  for (let f = 0; f <= 212; f += 2) { const y = T.stem0 + ((T.stem1 - T.stem0) * f) / 212, long = f % 10 === 0; k.add('pitch', box(long ? 0.012 : 0.006, 0.0006, 0.0006), { at: [0.004 + (long ? 0.006 : 0.003), y, -0.0037] }); }
  k.add('brass', box(0.03, 0.006, 0.01), { at: [0, T.stem1 + 0.006, -0.004] });
  const m = degreeLiquid(T, 'mercury', null, 0, 212);
  return { points: { bulb: v3(0, 0.03, 0) }, liquids: (out) => ({ mercury: m(out) }), degrees: [0, 212] };
};
B['leyden-jar'] = (k) => {
  // A Leyden jar after 1747: tin foil inside and out to two-thirds of its height, a wooden stopper
  // with a brass rod and knob, and a chain inside to the inner foil.
  const r = 0.055, H = 0.2, w = 0.003, fh = H * 0.66;
  const outer = [[0, 0], [r * 0.92, 0], [r, 0.008], [r, H - 0.03], [r * 0.82, H - 0.012], [r * 0.8, H]];
  const { shell } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 36), {}, 'green');
  k.add('tinfoil', lathe([[0, -0.0004], [r * 0.93, -0.0004], [r + 0.0006, 0.008], [r + 0.0006, fh]], 36));
  k.add('tinfoil', lathe([[r - w - 0.0006, fh], [r - w - 0.0006, 0.009], [0, w * 1.6 + 0.0005]], 36));
  k.add('oakDark', lathe([[0, H - 0.012], [r * 0.8 - w, H - 0.012], [r * 0.82, H + 0.012], [0, H + 0.014]], 20));
  k.add('brass', cyl(0.003, 0.003, 0.12, 8), { at: [0, H + 0.0, 0] });
  k.add('brass', sphere(0.014, 14, 10), { at: [0, H + 0.065, 0] });
  const chain = []; for (let i = 0; i <= 8; i++) chain.push([0.002 + Math.sin(i) * 0.006, H - 0.06 - i * 0.012, Math.cos(i * 1.3) * 0.006]);
  k.add('brass', tubeAlong(chain, 0.0012, 4, false, 24));
  return { points: { knob: v3(0, H + 0.065, 0), outerFoil: v3(r, fh * 0.5, 0) } };
};
B['leyden-experiment'] = (k) => {
  // 1746: a jar of water with a wire through its cork, held in the hand, and a friction machine:
  // a glass globe turned by a crank and rubbed by a leather pad, a brass conductor on silk cords.
  const fy = 0.32;
  for (const sx of [-1, 1]) k.add('oak', slab(0.04, fy + 0.06, 0.06, 0.006), { at: [sx * 0.16, (fy + 0.06) / 2 + 0.03, 0], grain: 'y' });
  k.add('oak', slab(0.42, 0.03, 0.22, 0.006), { at: [0, 0.015, 0], grain: 'x' });
  k.add('brass', alongX(cyl(0.008, 0.008, 0.4, 10)), { at: [0, fy, 0] });
  k.add('wrought', slab(0.01, 0.12, 0.02, 0.003), { at: [0.2, fy - 0.06, 0] });
  k.add('oakDark', alongX(cyl(0.012, 0.012, 0.06, 10)), { at: [0.23, fy - 0.12, 0] });
  k.group('globe', [0, fy, 0]);
  addGlass(k, warp(sphere(0.12, 28, 18), (v) => { v.x *= 0.95; }), { at: [0, fy, 0], group: 'globe' }, 'green');
  k.add('rubber', slab(0.08, 0.02, 0.06, 0.006), { at: [0, fy - 0.13, 0] });
  k.add('oak', slab(0.03, fy - 0.15, 0.03, 0.004), { at: [0, (fy - 0.14) / 2 + 0.03, 0], grain: 'y' });
  k.add('brass', alongZ(cyl(0.018, 0.018, 0.5, 14)), { at: [0, fy + 0.17, 0.08] });
  for (const sz of [-1, 1]) {
    k.add('brass', sphere(0.022, 12, 8), { at: [0, fy + 0.17, 0.08 + sz * 0.25] });
    k.add('silkCord', tubeAlong([[0, fy + 0.17, 0.08 + sz * 0.2], [0, fy + 0.5, 0.08 + sz * 0.22]], 0.0012, 4, false, 2));
  }
  // The jar of water with the wire through its cork, standing ready to one side.
  const jx = 0.36, r = 0.04, H = 0.15, w = 0.0025;
  const outer = [[0, 0], [r * 0.92, 0], [r, 0.008], [r, H - 0.03], [r * 0.5, H - 0.01], [r * 0.45, H]];
  const { shell, inner } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 32), { at: [jx, 0, 0] }, 'green');
  k.add('cork', cyl(r * 0.45, r * 0.4, 0.02, 14), { at: [jx, H + 0.006, 0] });
  k.add('brass', tubeAlong([[jx, 0.03, 0], [jx, H + 0.06, 0], [jx - 0.03, H + 0.12, 0.01], [jx - 0.08, fy + 0.12, 0.05]], 0.0012, 4, false, 24));
  return {
    points: { conductor: v3(0, fy + 0.17, 0.08), jarWire: v3(jx, H + 0.06, 0), crank: v3(0.23, fy - 0.12, 0) },
    move: (g) => mover('spin', g.globe, X),
    liquids: (out) => { const L = liquid({ profile: [[0, w * 1.6], ...inner.slice(0, -2)], material: liquidMaterial('water'), name: 'water', at: [jx, 0, 0] }); L.setFraction(0.5); out.root.add(L.mesh); return { water: L }; },
  };
};
B['voltaic-pile'] = (k, c, o) => {
  // Volta's pile (1800): coin-sized discs of silver and zinc with brine-soaked card between each pair,
  // held between three glass rods on a wooden base and cap, a wire from each end.
  const n = o.pairs ?? 20, dr = 0.0127, step = 0.0062, y0 = 0.03;
  k.add('mahogany', lathe([[0, 0], [0.06, 0], [0.06, 0.02], [0.05, 0.03], [0, 0.03]], 24), { grain: 'x' });
  const top = y0 + n * step;
  k.add('mahogany', cyl(0.045, 0.045, 0.016, 24), { at: [0, top + 0.012, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; addGlass(k, cyl(0.004, 0.004, top - y0 + 0.03, 10), { at: [Math.cos(a) * 0.019, (top + y0) / 2 + 0.008, Math.sin(a) * 0.019] }, 'green'); }
  for (let i = 0; i < n; i++) {
    const y = y0 + i * step;
    k.add('silver', cyl(dr, dr, 0.0017, 20), { at: [0, y + 0.00085, 0] });
    k.add(i % 4 === 1 ? 'zinc' : 'zinc', warp(cyl(dr, dr, 0.0022, 20), (v) => { v.x *= 1 + 0.01 * Math.sin(i); }), { at: [0, y + 0.0028, 0] });
    k.add('card', cyl(dr * 1.04, dr * 1.04, 0.0022, 16), { at: [0, y + 0.005, 0] });
  }
  // A wire is soldered to each end, and runs out to lie on the bench, its bare end ready for a lead
  // or a wet finger. Going up, each cell is zinc, wet card, silver: the bottom silver only touches
  // the zinc above it, so the bottom is the zinc end, the - end (Nicholson and Carlisle's "silver
  // end", where the inflammable air comes off); the top pair's silver is the + end.
  const ends = { terminalMinus: [dr * 0.8, y0 + 0.00085, 0], terminalPlus: [-dr * 0.8, top - step + 0.00085, 0] };
  for (const [[x, y], sx] of [[ends.terminalMinus, 1], [ends.terminalPlus, -1]]) k.add('copper', tubeAlong([[x, y, 0], [sx * 0.03, y, 0.016], [sx * 0.07, y + 0.01, 0.026], [sx * 0.09, 0.005, 0.03]], 0.001, 4, false, 16));
  return { points: { top: v3(0, top, 0), bottom: v3(0, y0, 0), wireMinus: v3(0.09, 0.005, 0.03), wirePlus: v3(-0.09, 0.005, 0.03), terminalMinus: v3(...ends.terminalMinus), terminalPlus: v3(...ends.terminalPlus) }, pairs: n };
};
B['electrolysis-cell'] = (k) => {
  // Nicholson and Carlisle's water-splitting (1800): two wires from the pile rise through a saucer of
  // water, each under its own small phial stood upside down full of water to catch the gas.
  const R = 0.075, w = 0.0025;
  const outer = [[0, 0], [R * 0.75, 0], [R * 0.95, 0.012], [R, 0.03]];
  const { shell, inner } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 40));
  const ph = [];
  for (const [name, x] of [['phialMinus', -0.026], ['phialPlus', 0.026]]) {
    const r = 0.012, H = 0.075, pw = 0.0012;
    const op = [[r * 0.8, 0], [r, 0], [r, H - 0.012], [r * 0.6, H - 0.002], [0, H]];
    const ip = [[r - pw, 0.001], [r - pw, H - 0.012], [r * 0.6 - pw, H - 0.002 - pw], [0, H - pw]];
    addGlass(k, lathe([...op, ...ip.slice().reverse()], 24), { at: [x, 0.006, 0] });
    ph.push({ name, x, ip });
    // The platinum wire: its tip up inside the phial, along the saucer's floor, over the rim and
    // down to the binding screw on its block.
    const sx = Math.sign(x);
    k.add('platinum', tubeAlong([[x, 0.03, 0], [x, 0.0055, 0], [x * 1.6, 0.0055, 0], [sx * (R - 0.006), 0.02, 0], [sx * (R + 0.004), 0.034, 0], [sx * (R + 0.035), 0.03, 0.022], [sx * (R + 0.05) - sx * 0.004, 0.026, 0.03]], 0.0007, 4, false, 28));
  }
  for (const sx of [-1, 1]) { k.add('mahogany', slab(0.03, 0.02, 0.03, 0.003), { at: [sx * (R + 0.05), 0.01, 0.03] }); k.add('brass', cyl(0.005, 0.005, 0.012, 8), { at: [sx * (R + 0.05), 0.026, 0.03] }); }
  return {
    points: {
      minusGas: v3(-0.026, 0.07, 0), plusGas: v3(0.026, 0.07, 0),
      // The wires' tips in the phials (the gas rises from these), and the binding screws' tops.
      wireMinus: v3(-0.026, 0.03, 0), wirePlus: v3(0.026, 0.03, 0),
      terminalMinus: v3(-(R + 0.05), 0.032, 0.03), terminalPlus: v3(R + 0.05, 0.032, 0.03),
    },
    liquids: (out) => {
      const sa = liquid({ profile: [[0, w * 1.6], ...inner.slice(0, -1)], material: liquidMaterial('water'), name: 'saucer' });
      sa.setVolume(sa.volumeAt(0.022));
      out.root.add(sa.mesh);
      const res = { saucer: sa };
      for (const p of ph) { const L = liquid({ profile: p.ip, material: liquidMaterial('water'), name: p.name, at: [p.x, 0.006, 0] }); L.setFraction(1); out.root.add(L.mesh); res[p.name] = L; }
      return res;
    },
    gasIn: ['phialMinus', 'phialPlus'],
  };
};
B['electromagnet-bench'] = (k) => {
  // Ørsted's compass under a wire; Sturgeon's varnished soft-iron horseshoe with 18 turns of bare
  // copper wire, its iron keeper bar with a hook for weights; a single cell of zinc and copper.
  k.add('deal', slab(0.7, 0.025, 0.32, 0.004), { at: [0, 0.0125, 0], grain: 'x' });
  const cx = -0.22;
  k.add('box', lathe([[0, 0.025], [0.05, 0.025], [0.05, 0.05], [0.046, 0.05], [0.046, 0.032], [0, 0.032]], 28), { at: [cx, 0, 0] });
  addGlass(k, cyl(0.046, 0.046, 0.002, 28), { at: [cx, 0.048, 0] });
  k.add('marble', cyl(0.044, 0.044, 0.001, 28), { at: [cx, 0.0325, 0] });
  k.add('brass', cyl(0.0012, 0.0012, 0.01, 6), { at: [cx, 0.038, 0] });
  k.group('needle', [cx, 0.043, 0]);
  k.add('steel', extrude([[-0.04, 0], [0, 0.0035], [0.04, 0], [0, -0.0035]], 0.0012), { at: [cx, 0.043, 0], rot: [PI / 2, 0, 0], group: 'needle' });
  for (const sx of [-1, 1]) k.add('deal', slab(0.014, 0.1, 0.014, 0.002), { at: [cx + sx * 0.08, 0.075, 0], grain: 'y' });
  k.add('copper', tubeAlong([[cx - 0.08, 0.12, 0], [cx, 0.075, 0], [cx + 0.08, 0.12, 0]].map((p, i) => (i === 1 ? [cx, 0.058, 0] : p)), 0.0009, 4, false, 12));
  // Sturgeon's magnet: a horseshoe, poles down, on a stand; the coil; the keeper and its weights.
  const hx = 0.08, hy = 0.24, legs = 0.05, hr = 0.007;
  k.add('deal', slab(0.03, hy + 0.04, 0.03, 0.004), { at: [hx - 0.09, (hy + 0.04) / 2 + 0.025, 0], grain: 'y' });
  k.add('deal', slab(0.1, 0.02, 0.03, 0.003), { at: [hx - 0.05, hy + 0.06, 0], grain: 'x' });
  const shoe = [[hx - legs, hy - 0.1, 0], [hx - legs, hy, 0], [hx - legs * 0.7, hy + 0.035, 0], [hx, hy + 0.045, 0], [hx + legs * 0.7, hy + 0.035, 0], [hx + legs, hy, 0], [hx + legs, hy - 0.1, 0]];
  k.add('varnishedIron', tubeAlong(shoe, hr, 10, false, 40));
  const coil = []; for (let i = 0; i <= 18 * 10; i++) { const t = i / 180, a = t * 18 * TAU, cl = new THREE.CatmullRomCurve3(shoe.map((p) => new THREE.Vector3(...p))), P = cl.getPointAt(0.12 + t * 0.76), T = cl.getTangentAt(0.12 + t * 0.76), N = new THREE.Vector3(0, 0, 1), Bn = new THREE.Vector3().crossVectors(T, N).normalize(); coil.push([P.x + (Math.cos(a) * N.x + Math.sin(a) * Bn.x) * (hr + 0.0018), P.y + (Math.cos(a) * N.y + Math.sin(a) * Bn.y) * (hr + 0.0018), P.z + (Math.cos(a) * N.z + Math.sin(a) * Bn.z) * (hr + 0.0018)]); }
  k.add('copper', tubeAlong(coil, 0.0012, 4, false, 540, 0.5));
  const ky = hy - 0.1 - 0.008;
  k.group('keeper', [0, 0, 0]);
  k.add('wrought', slab(2 * legs + 0.03, 0.015, 0.018, 0.003), { at: [hx, ky, 0], grain: 'x', group: 'keeper' });
  k.add('wrought', tubeAlong([[hx, ky - 0.008, 0], [hx, ky - 0.03, 0], [hx + 0.01, ky - 0.045, 0], [hx, ky - 0.055, 0], [hx - 0.008, ky - 0.045, 0]], 0.0025, 5, false, 12), { group: 'keeper' });
  for (let i = 0; i < 3; i++) k.add('cast', cyl(0.018 - i * 0.003, 0.02 - i * 0.003, 0.016, 14), { at: [hx, ky - 0.075 - i * 0.017, 0], group: 'keeper' });
  // The cell: a glass cup of acid with a zinc and a copper plate, and binding screws.
  const ex = 0.27, cr = 0.035, H = 0.09;
  const outer = [[0, 0.025], [cr, 0.025], [cr, 0.025 + H]];
  const { shell, inner } = shellProfile(outer, 0.0025);
  addGlass(k, lathe(shell, 28), { at: [ex, 0, 0] });
  k.add('zincPlate', box(0.04, 0.08, 0.003), { at: [ex, 0.025 + 0.05, -0.012] });
  k.add('copper', box(0.04, 0.08, 0.002), { at: [ex, 0.025 + 0.05, 0.012] });
  for (const z of [-0.012, 0.012]) k.add('brass', cyl(0.004, 0.004, 0.012, 8), { at: [ex + 0.012, 0.025 + H + 0.008, z] });
  k.add('copper', tubeAlong([[ex + 0.012, 0.025 + H + 0.012, -0.012], [ex - 0.05, 0.16, 0.0], [hx + legs, hy - 0.05, 0.012]], 0.0009, 4, false, 16));
  return {
    points: { compass: v3(cx, 0.05, 0), magnet: v3(hx, hy, 0), keeperHook: v3(hx, ky - 0.055, 0), cell: v3(ex, 0.025 + H, 0) },
    move: (g) => mover('turn', g.needle, Y, { range: [-PI / 2, PI / 2] }),
    movers: (g) => ({ keeper: mover('slide', g.keeper, Y, { range: [-0.08, 0] }) }),
    liquids: (out) => { const L = liquid({ profile: [[0, 0.025 + 0.004], ...inner], material: liquidMaterial('water', '#d8e2c8'), name: 'acid', at: [ex, 0, 0] }); L.setFraction(0.7); out.root.add(L.mesh); return { acid: L }; },
  };
};
B['brass-wires'] = (k) => {
  // Two brass wires, loosely coiled, a hooked end on each.
  for (const sz of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU * 2.2; pts.push([Math.cos(a) * 0.05, 0.002 + i * 0.0002, sz * 0.03 + Math.sin(a) * 0.05]); }
    pts.push([0.09, 0.003, sz * 0.05], [0.1, 0.008, sz * 0.05]);
    k.add('brass', tubeAlong(pts, 0.0009, 4, false, 120));
  }
  return { points: {} };
};
B['substance-jar'] = (k, c, o) => {
  // A stoppered glass jar with an ink label: a powder, lumps or a liquid inside, as the substance is.
  const r = 0.035, H = 0.12, w = 0.0022, state = o.state ?? 'solid';
  const outer = [[0, 0], [r * 0.94, 0], [r, 0.008], [r, H - 0.025], [r * 0.7, H - 0.012], [r * 0.62, H - 0.008], [r * 0.64, H]];
  const { shell, inner } = shellProfile(outer, w);
  addGlass(k, lathe(shell, 32), {}, state === 'liquid' ? 'clear' : 'green');
  if (state === 'liquid') addGlass(k, lathe([[0, H - 0.012], [r * 0.6, H - 0.012], [r * 0.64, H + 0.004], [r * 0.5, H + 0.014], [0.006, H + 0.016], [0.006, H + 0.03], [0.012, H + 0.032], [0, H + 0.036]], 20), {}, 'clear');
  else k.add('cork', cyl(r * 0.66, r * 0.58, 0.026, 18), { at: [0, H + 0.004, 0] });
  const lab = new THREE.CylinderGeometry(r + 0.0006, r + 0.0006, 0.04, 24, 1, true, -0.9, 1.8);
  lab.userData.uv = 'own';
  k.add(null, lab, { at: [0, H * 0.45, 0], material: labelMaterial(o.label ?? o.substance ?? 'Sal'), key: `label-${o.label ?? o.substance ?? 'Sal'}` });
  const kind = state === 'liquid' ? 'water' : 'powder';
  return {
    points: { mouth: v3(0, H, 0) },
    liquids: () => { const L = liquid({ profile: [[0, w * 1.6], ...inner.slice(0, -2)], material: liquidMaterial(kind, o.colour ?? (state === 'liquid' ? null : '#f2f0ea')), name: 'contents', heap: state !== 'liquid' }); if (state !== 'gas') L.setFraction(state === 'liquid' ? 0.7 : 0.55); return { contents: L }; },
  };
};

/** Every glassware model there is. */
export const GLASSWARE_IDS = Object.freeze(Object.keys(B));

/** Which model draws a bench vessel (core/lab/bench.js: flask, jar, retort, chamber) in an experiment. */
export function vesselModel(vessel, experimentId) {
  if (vessel === 'chamber') return { 'mass-never-lost': 'sealed-retort', 'water-from-two-airs': 'spark-globe', 'spring-of-the-air': 'j-tube' }[experimentId] ?? 'sealed-retort';
  if (vessel === 'flask' && experimentId === 'splitting-water') return 'electrolysis-cell';
  return { flask: 'flask', jar: 'gas-jar', retort: 'retort' }[vessel] ?? vessel;
}

/** Every tool the experiments name: their setups' tools and new tools, and every step's apparatus. */
export function toolsNeeded(experiments) {
  const out = new Set();
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === 'object') { if (typeof o.apparatus === 'string') out.add(o.apparatus); Object.values(o).forEach(walk); }
  };
  for (const e of experiments) { for (const t of [...(e.setup?.tools || []), ...(e.setup?.newTools || [])]) out.add(t); walk(e.steps); }
  return [...out].sort();
}

/** Build one model's meshes and what its builder returns: {r, out}. */
function assemble(id, opts) {
  const k = kit();
  const r = B[id](k, {}, opts) || {};
  return { r, out: k.build(id) };
}

/**
 * A model's point in another object's frame (or the world's, without one), as a THREE.Vector3.
 * The point is read where the model now stands, so it stays right however the model is moved.
 */
export function pointIn(model, p, frame = null, out = new THREE.Vector3()) {
  const o = model.object3D ?? model;
  o.updateWorldMatrix(true, false);
  out.set(p.x, p.y, p.z).applyMatrix4(o.matrixWorld);
  if (frame) { frame.updateWorldMatrix(true, false); frame.worldToLocal(out); }
  return out;
}

/** Build a piece of apparatus. opts: { R, r, H, upright, lit, pairs, state, colour, label, substance }. */
export function glassware(id, opts = {}) {
  if (!B[id]) throw new Error(`glassware: no model for ${id}`);
  const { r, out } = assemble(id, opts);
  out.root.userData.glassware = id;
  // Sub-models (a trough's jar): models of their own, standing in this one as its children.
  const sub = {};
  for (const [name, s] of Object.entries(r.sub || {})) {
    sub[name] = glassware(s.id, s.opts);
    sub[name].object3D.position.set(...s.at);
    sub[name].object3D.name = name;
    out.root.add(sub[name].object3D);
  }
  const liquids = r.liquids ? r.liquids(out, sub) : {};
  for (const L of Object.values(liquids)) if (!L.mesh.parent) out.root.add(L.mesh);
  const flames = r.flames || [];
  for (const f of flames) { out.root.add(f); f.visible = !!r.litDefault; }
  const moving = r.move ? r.move(out.groups, out) : null;
  const movers = r.movers ? r.movers(out.groups, out) : {};
  if (r.init && moving) r.init(moving);
  const key = `${id}-${Math.round(Math.random() * 1e9)}`;
  const model = {
    object3D: out.root, liquids, points: r.points || {}, moving, movers, flames, ...sub, ...(r.extra || {}),
    /** Light or put out its flame (candle, spirit lamp, splint): 0..1 scales it. */
    setFlame(v) { for (const f of flames) { f.visible = v > 0; f.scale.setScalar(0.6 + 0.4 * Math.min(1, v)); } },
    /** Set the heat of its fire or glowing tip (furnace, sand bath, splint): 0..1. */
    setGlow(v) {
      if (!r.glow) return;
      const m = emberMaterial(key);
      for (const mesh of out.meshes) if (mesh.material.userData?.family === 'ember' || mesh.material === m) mesh.material = m;
      m.emissiveIntensity = Math.max(0, v) * 3.2;
    },
    dispose() { for (const s of Object.values(sub)) s.dispose(); disposeTree(out.root); for (const f of flames) f.geometry.dispose(); },
  };
  // Gas-catching vessels: gas.setFraction(f) leaves (1 - f) of the vessel full of water.
  const gasNames = r.gas ? ['main'] : r.gasIn ? [].concat(r.gasIn) : [];
  if (gasNames.length) {
    const gas = {};
    for (const n of gasNames) gas[n] = { setFraction: (f) => liquids[n].setFraction(1 - Math.max(0, Math.min(1, f))) };
    model.gas = gasNames.length === 1 ? { ...gas[gasNames[0]], ...gas } : gas;
    if (r.gas) liquids.main.setFraction(1);
  }
  if (sub.jar) {
    // The trough's jar: upside down on the shelf (up = false), or lifted out and stood mouth up with
    // its foot at `at` (a point in the trough's frame). jarPose gives the place without moving it.
    const home = r.sub.jar.at;
    model.jarPose = (up, at = null) => {
      if (!up) return { position: new THREE.Vector3(...home), rotationX: 0 };
      const p = at ?? { x: home[0], y: 0, z: home[2] + model.outer.d };
      return { position: new THREE.Vector3(p.x, p.y + sub.jar.jarH, p.z), rotationX: PI };
    };
    model.placeJar = (up, at = null) => {
      const q = model.jarPose(up, at), o = sub.jar.object3D;
      if (o.parent !== out.root) out.root.add(o);
      o.position.copy(q.position); o.rotation.set(q.rotationX, 0, 0);
      return o;
    };
  }
  if (r.degrees) { const L = Object.values(liquids)[0]; model.setDegrees = (d) => L.setDegrees(d); model.degrees = r.degrees; }
  if (id === 'voltaic-pile') {
    model.pairs = r.pairs;
    // More or fewer pairs: the same group, its meshes built again, and its points moved in place.
    model.setPairs = (n) => {
      if (n === model.pairs) return model;
      const next = assemble(id, { ...opts, pairs: n });
      for (const mesh of out.meshes) mesh.geometry.dispose();
      for (const c of [...out.root.children]) out.root.remove(c);
      for (const c of [...next.out.root.children]) out.root.add(c);
      out.meshes.splice(0, out.meshes.length, ...next.out.meshes);
      Object.assign(out.groups, next.out.groups);
      for (const [name, p] of Object.entries(next.r.points)) { if (model.points[name]) Object.assign(model.points[name], p); else model.points[name] = p; }
      model.pairs = n;
      return model;
    };
  }
  if (moving) model.setTilt = id === 'balance' ? (a) => moving.set(a) : undefined;
  // Boyle's receiver: put one of its four things inside, standing (or hung) where it would be.
  if (id === 'boyle-air-pump') {
    model.inside = null;
    model.set = (control, option) => {
      if (control !== 'inside') return null;
      if (model.inside) { model.inside.object3D.removeFromParent(); model.inside.dispose(); }
      const item = glassware({ bladder: 'bladder', candle: 'candle', watch: 'watch', tube: 'torricelli-tube' }[option] ?? option, { lit: option === 'candle' });
      const P = r.points, o = item.object3D.position;
      if (option === 'watch') o.set(P.watch.x - item.points.hang.x, P.watch.y - item.points.hang.y, P.watch.z - item.points.hang.z);
      else if (option === 'bladder') o.set(P.floor.x, P.floor.y, P.floor.z);
      else o.set(P.candle.x, P.candle.y, P.candle.z);
      if (option === 'tube') item.liquids.column.setVolume(item.liquids.column.volumeAt(item.inchesOfMercury(29)));
      out.root.add(item.object3D);
      model.inside = item;
      return item;
    };
  }
  out.root.userData.model = model;
  return model;
}
