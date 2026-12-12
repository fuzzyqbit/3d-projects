// The rest of the bench's apparatus: the Leyden jar and the friction machine, the electromagnet
// bench (Ørsted's compass, Sturgeon's horseshoe) and the thermometers. (The furnace and Volta's pile
// are the glassware models: apparatus-models.js modelFurnace and modelPile.) Each is a small model
// with a handful of moving parts, driven by the lab's cues.
import * as THREE from 'three';
import { ORDER, glassPair, glassMeshes, shellGeometry, brass, brassDark, iron, copper, zincMetal, wood, woodDark, woodBox, woodCyl, cloth, mercuryMat } from './glass.js';
import { createLiquid } from './liquid.js';
import { rng } from '../paint.js';

// ── The Leyden jar: a glass jar coated with tinfoil inside and out, a brass rod through the cork with a knob.
export function createLeydenJar({ water = false } = {}) {
  const group = new THREE.Group();
  group.name = water ? 'leyden-phial' : 'leyden-jar';
  const r = water ? 0.035 : 0.05, h = water ? 0.13 : 0.18;
  const prof = water ? [[0, 0], [r, 0], [r, h * 0.7], [0.012, h * 0.9], [0.012, h]] : [[0, 0], [r, 0], [r, h]];
  const glass = glassMeshes(shellGeometry(prof, 0.0025, 40), glassPair({ tint: 0xd8e8dc }));
  group.add(glass);
  if (!water) {
    const foil = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.003, h * 0.62, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.38 }));
    foil.position.y = h * 0.31 + 0.002; group.add(foil);
    const foilIn = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.001, r - 0.001, h * 0.6, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 1, roughness: 0.4, side: THREE.BackSide }));
    foilIn.position.y = h * 0.3 + 0.002; group.add(foilIn);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.012, 32), woodDark()); lid.position.y = h + 0.006; group.add(lid);
  } else {
    const liq = createLiquid(prof, {}); liq.setColour(0xeef4f6, { now: true }); liq.setLevel(h * 0.55); group.add(liq.group);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.018, 12), new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 })); cork.position.y = h + 0.004; group.add(cork);
  }
  const rodH = water ? 0.12 : 0.1;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, rodH + h * 0.6, 8), brass()); rod.position.y = h * 0.4 + rodH / 2 + 0.01; group.add(rod);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(water ? 0.006 : 0.014, 16, 12), brass());
  knob.position.y = h + rodH; group.add(knob);
  if (!water) { const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, h * 0.55, 6), brassDark()); chain.position.y = h * 0.35; group.add(chain); }
  return { group, knob: knob.position.clone(), height: h, radius: r };
}

/** A brass discharger: two knobbed arms on a glass handle. {group, a, b (knob tips, local)}. */
export function createDischarger() {
  const group = new THREE.Group();
  const armA = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.14, 8), brass()); armA.position.set(-0.04, 0, 0); armA.rotation.z = -0.58;
  const armB = armA.clone(); armB.position.x = 0.04; armB.rotation.z = 0.58;
  const ka = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 10), brass()); ka.position.set(-0.078, -0.058, 0);
  const kb = ka.clone(); kb.position.x = 0.078;
  const handle = glassMeshes(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 10), glassPair({ tint: 0xe8f0ea, edge: 0.8 })); handle.position.y = 0.09;
  group.add(armA, armB, ka, kb, handle);
  group.visible = false;
  return { group, a: ka.position.clone(), b: kb.position.clone() };
}

// ── The friction machine (Hauksbee's spinning globe, the Leyden trials' machine).
export function createFrictionMachine() {
  const group = new THREE.Group();
  group.name = 'friction-machine';
  group.add(woodBox(woodDark(), 0.36, 0.03, 0.18, 0, 0, 0));
  for (const x of [-0.15, 0.15]) group.add(woodBox(woodDark(), 0.03, 0.26, 0.04, x, 0.03, 0));
  const globeR = 0.085;
  const globe = glassMeshes(new THREE.SphereGeometry(globeR, 40, 24), glassPair({ tint: 0xe4efe6, edge: 0.6, base: 0.06 }));
  const spin = new THREE.Group(); spin.position.y = 0.2; spin.add(globe);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.32, 8).rotateZ(Math.PI / 2), iron()); spin.add(axle);
  group.add(spin);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(globeR * 0.96, 24, 16), glowMat); glow.position.y = 0.2; glow.renderOrder = ORDER.inside; group.add(glow);
  // The rubbing pad of leather under the globe, and a crank wheel at one end.
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.05), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })); pad.position.set(0, 0.2 - globeR - 0.006, 0); group.add(pad);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 24).rotateY(Math.PI / 2), wood()); wheel.position.set(0.18, 0.2, 0); group.add(wheel);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 8).rotateZ(Math.PI / 2), wood()); handle.position.set(0.2, 0.26, 0);
  const crank = new THREE.Group(); crank.position.set(0.18, 0.2, 0); handle.position.set(0.02, 0.06, 0); crank.add(handle); group.add(crank);
  // The prime conductor: an iron tube on silk cords above, leading off to the jar.
  const cond = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 12).rotateZ(Math.PI / 2), iron()); cond.position.set(-0.05, 0.36, 0.08); group.add(cond);
  for (const x of [-0.15, 0.05]) { const silk = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.1, 4), cloth()); silk.position.set(x, 0.41, 0.08); group.add(silk); }
  let turning = 0, glowWant = 0, glowK = 0;
  return {
    group, conductorEnd: new THREE.Vector3(-0.2, 0.36, 0.08),
    turn(seconds = 3, { glow: g = 0.6 } = {}) { turning = seconds; glowWant = g; },
    get busy() { return turning > 0; },
    update(dt, t) {
      if (turning > 0) { turning -= dt; spin.rotation.x += dt * 9; crank.rotation.x += dt * 9; if (turning <= 0) glowWant = 0; }
      glowK += (glowWant - glowK) * Math.min(1, dt * 3);
      glowMat.color.setRGB(0.35 * glowK, 0.25 * glowK, 0.9 * glowK * (0.8 + 0.2 * Math.sin(t * 30)));
      glow.visible = glowK > 0.01;
    },
    dispose() { glowMat.dispose(); glow.geometry.dispose(); },
  };
}

// ── The electromagnet bench: Ørsted's wire over a compass, and Sturgeon's horseshoe.
export function createElectromagnet() {
  const group = new THREE.Group();
  group.name = 'electromagnet-bench';
  group.add(woodBox(wood(), 0.42, 0.025, 0.24, 0, 0, 0));
  // A single cell: a glass jar of acid with a zinc and a copper plate.
  const cell = new THREE.Group(); cell.position.set(0.15, 0.025, -0.04);
  cell.add(glassMeshes(shellGeometry([[0, 0], [0.035, 0], [0.035, 0.09]], 0.002, 28), glassPair({ tint: 0xdfece2 })));
  const acid = createLiquid([[0, 0], [0.035, 0], [0.035, 0.09]], {}); acid.setColour(0xeef4f6, { now: true }); acid.setLevel(0.07); cell.add(acid.group);
  for (const [x, m] of [[-0.015, zincMetal()], [0.015, copper()]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.1, 0.04), m); p.position.set(x, 0.06, 0); cell.add(p); }
  group.add(cell);
  // Ørsted: a compass card with its needle, the wire stretched north–south over it.
  const compass = new THREE.Group(); compass.position.set(-0.08, 0.025, 0.04);
  compass.add(woodCyl(woodDark(), 0.05, 0.015, 0, 0, 0, 24));
  const card = new THREE.Mesh(new THREE.CircleGeometry(0.045, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xece2cc, roughness: 0.8 })); card.position.y = 0.0155; compass.add(card);
  const needle = new THREE.Group(); needle.position.y = 0.022;
  const nN = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.04, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.02), new THREE.MeshStandardMaterial({ color: 0x7a1a14, metalness: 0.6, roughness: 0.4 }));
  const nS = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.04, 4).rotateX(Math.PI / 2).translate(0, 0, 0.02), iron());
  needle.add(nN, nS); compass.add(needle);
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.008, 6), brass()); pivot.position.y = 0.02; compass.add(pivot);
  const wireOver = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.22, 6).rotateX(Math.PI / 2), copper()); wireOver.position.set(0, 0.04, 0); compass.add(wireOver);
  for (const z of [-0.11, 0.11]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.04, 6), brass()); post.position.set(0, 0.02, z); compass.add(post); }
  group.add(compass);
  // Sturgeon: a varnished soft-iron horseshoe on a stand, wound with 18 turns of bare copper wire.
  const shoe = new THREE.Group(); shoe.position.set(-0.08, 0.025, 0.0);
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3a2c22, metalness: 0.6, roughness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6a6e72, metalness: 0.85, roughness: 0.3 });
  const bend = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 10, 20, Math.PI), shoeMat); bend.position.y = 0.2;
  const legs = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 12), shoeMat); l.position.set(s * 0.035, 0.165, 0); return l; });
  // Upside down: the bend at the top, the poles pointing down.
  bend.rotation.z = 0; bend.position.y = 0.2;
  shoe.add(bend, ...legs);
  const coilPts = [];
  for (let i = 0; i <= 18 * 24; i++) { const k = i / (18 * 24), a = k * 18 * Math.PI * 2; const side = k < 0.5 ? -1 : 1; const kk = k < 0.5 ? k * 2 : (k - 0.5) * 2; coilPts.push(new THREE.Vector3(side * 0.035 + Math.cos(a) * 0.0105, 0.135 + kk * 0.06, Math.sin(a) * 0.0105)); }
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 18 * 24, 0.0011, 5), copper()); shoe.add(coil);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 0.012), woodDark().clone()); stand.material = woodDark(); stand.position.set(0, 0.13, -0.05); shoe.add(stand);
  const arm = woodBox(woodDark(), 0.012, 0.012, 0.06, 0, 0.215, -0.025); shoe.add(arm);
  // The iron bar (keeper) with a hook and a stack of weights hanging below.
  const keeper = new THREE.Group();
  keeper.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.014, 0.018), iron()));
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0015, 6, 12, Math.PI * 1.5), iron()); hook.position.y = -0.014; keeper.add(hook);
  const wts = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 20), brass()); wts.position.y = -0.05; keeper.add(wts);
  shoe.add(keeper);
  const keeperUp = 0.123, keeperDown = 0.065;
  keeper.position.y = keeperDown;
  group.add(shoe);
  let setup = 'compass', closed = false, needleA = 0, needleWant = 0, keeperY = keeperDown, keeperWant = keeperDown;
  const show = () => { compass.visible = setup === 'compass'; shoe.visible = setup !== 'compass'; for (const m of [bend, ...legs]) m.material = setup === 'steel' ? steelMat : shoeMat; };
  show();
  return {
    group,
    set(control, option) { if (control === 'setup') { setup = option; show(); } if (control === 'circuit') closed = option === 'closed'; },
    /** A watched outcome's cue moves the needle or the bar. */
    cue(c) {
      if (c === 'needle-swings') needleWant = -1.25;
      if (c === 'needle-north') needleWant = 0;
      if (c === 'holds') keeperWant = keeperUp;
      if (c === 'drops') keeperWant = keeperDown;
      if (c === 'steel-keeps') keeperWant = keeperUp - 0.004;
    },
    update(dt, t) {
      if (!closed && setup === 'compass') needleWant = 0;
      needleA += (needleWant - needleA) * Math.min(1, dt * 3) + Math.sin(t * 6) * 0.002 * Math.abs(needleWant - needleA);
      needle.rotation.y = needleA;
      const up = keeperWant > keeperY;
      keeperY += (keeperWant - keeperY) * Math.min(1, dt * (up ? 14 : 20));
      keeper.position.y = keeperY;
      acid.update(dt, t);
    },
    dispose() { acid.dispose(); shoeMat.dispose(); steelMat.dispose(); coil.geometry.dispose(); },
  };
}

// ── Thermometers: a long glass stem and bulb on a board with its scale.
const THERMO = {
  'florentine-thermometer': { max: 50, min: 0, liquid: 0xb8302a, dots: true, scale: 'degrees of the Florentine glass' },
  'fahrenheit-thermometer': { max: 212, min: 0, liquid: 'mercury', dots: false },
  'celsius-thermometer': { max: 100, min: 0, liquid: 'mercury', dots: false },
};
export function createThermometer(id) {
  const spec = THERMO[id] ?? THERMO['fahrenheit-thermometer'];
  const group = new THREE.Group();
  group.name = id;
  const L = 0.36;
  const board = woodBox(wood(), 0.05, L + 0.05, 0.012, 0, 0, -0.01);
  group.add(board);
  const stem = glassMeshes(new THREE.CylinderGeometry(0.003, 0.003, L, 10, 1, true), glassPair({ tint: 0xeef4f0, edge: 0.9 })); stem.position.y = 0.035 + L / 2;
  const bulb = glassMeshes(new THREE.SphereGeometry(0.009, 16, 12), glassPair({ tint: 0xeef4f0, edge: 0.7 })); bulb.position.y = 0.03;
  group.add(stem, bulb);
  const liqMat = spec.liquid === 'mercury' ? mercuryMat() : new THREE.MeshStandardMaterial({ color: spec.liquid, roughness: 0.2 });
  const inBulb = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 14, 10), liqMat); inBulb.position.y = 0.03;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 1, 8).translate(0, 0.5, 0), liqMat); col.position.y = 0.035;
  group.add(inBulb, col);
  // Marks: enamel dots on the Florentine glass, engraved lines on the board otherwise.
  const markMat = spec.dots ? new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.4 }) : brassDark();
  const markDark = new THREE.MeshStandardMaterial({ color: 0x1a2a6a, roughness: 0.4 });
  const steps = spec.dots ? 50 : spec.max / 4;
  const span = L * 0.88, y0 = 0.05;
  for (let i = 0; i <= steps; i++) {
    const big = spec.dots ? i % 10 === 0 : i % 8 === 0;
    const m = spec.dots ? new THREE.Mesh(new THREE.SphereGeometry(big ? 0.0016 : 0.0011, 6, 4), big ? markDark : markMat) : new THREE.Mesh(new THREE.BoxGeometry(big ? 0.012 : 0.006, 0.0008, 0.001), markMat);
    m.position.set(spec.dots ? 0.0035 : 0.01, y0 + (i / steps) * span, spec.dots ? 0.002 : 0.0);
    group.add(m);
  }
  // The bath beside it: melting snow, a freezing mixture, boiling water; or the sun at the window.
  const bath = new THREE.Group(); bath.position.set(0.11, 0, 0.02);
  bath.add(glassMeshes(shellGeometry([[0, 0], [0.05, 0], [0.055, 0.07]], 0.0025, 32), glassPair({ tint: 0xe2ece4 })));
  const bathLiquid = createLiquid([[0, 0], [0.05, 0], [0.055, 0.07]], {}); bathLiquid.setColour(0xeef4f6, { now: true }); bathLiquid.setLevel(0.05); bath.add(bathLiquid.group);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.7 });
  const snow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), snowMat, 18);
  const r = rng(12), m4 = new THREE.Matrix4();
  for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.04, s = 0.007 + r() * 0.008; m4.makeScale(s, s * 0.8, s).setPosition(Math.cos(a) * d, 0.045 + r() * 0.012, Math.sin(a) * d); snow.setMatrixAt(i, m4); }
  bath.add(snow);
  group.add(bath);
  let value = 15, want = 15, inBath = false, bathKind = 'none';
  const bathPos = new THREE.Vector3(0.11, 0.0, 0.02);
  const H = (v) => Math.max(0.0005, y0 - 0.035 + ((v - spec.min) / (spec.max - spec.min)) * span);
  return {
    group, spec,
    /** Where the bulb is: 'room', 'ice', 'snow', 'mixture', 'boiling', 'sun', 'body'; the glass 'sealed' or 'open'. */
    set(control, option) {
      if (control !== 'in') return;
      bathKind = option;
      inBath = ['ice', 'snow', 'mixture', 'boiling'].includes(option);
      snow.visible = option === 'ice' || option === 'snow' || option === 'mixture';
      bathLiquid.setColour(option === 'mixture' ? 0xe8ecef : 0xeef4f6, { clear: option !== 'mixture' });
    },
    get bathKind() { return bathKind; },
    bathTop: () => bathPos.clone().setY(0.06),
    /** A reading cue: mark-13, mark-212... or 'reading' (between the ice and summer marks), 'drifts'. */
    cue(c, text = '') {
      const m = /^mark-(\d+)/.exec(c ?? '');
      if (m) want = Number(m[1]) + (c === 'mark-13' ? 0.5 : 0);
      else if (c === 'reading') want = 22;
      else if (c === 'snow-mark') want = spec.min;
      else if (c === 'boil-high') want = spec.max + 0.5;
      else if (c === 'boil-low') want = spec.max - 0.5;
      else if (c === 'drifts') want = want + 4 * Math.sin(Date.now() * 0.001);
    },
    update(dt, t) {
      value += (want - value) * Math.min(1, dt * 0.9);
      col.scale.y = H(value);
      // The thermometer dips into the bath, or stands beside it.
      const target = inBath ? 0.11 : 0;
      group.children[0].position.x = 0;
      for (const c of [stem, bulb, inBulb, col]) c.position.x += ((inBath ? 0.11 : 0) - c.position.x) * Math.min(1, dt * 3);
      const dip = inBath ? -0.0 : 0;
      void target; void dip;
      bathLiquid.update(dt, t);
    },
    dispose() { bathLiquid.dispose(); snowMat.dispose(); if (!spec.liquid === 'mercury') liqMat.dispose(); markDark.dispose(); },
  };
}
