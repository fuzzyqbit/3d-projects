// The bench's apparatus built on the glassware models (art/glassware.js), each behind the small
// interface the bench drives (the same one the bench's own placeholder apparatus had): the balance
// swings and settles, the pile grows, the air pump works its handle and swells the bladder, the
// thermometer's column moves, the electromagnet's needle swings and its keeper jumps, the sand
// bath's fire glows. Where the bench needs a place on a model (a pan, a wire's end, a terminal),
// it is the model's own named point, read where the model now is (pointIn).
import * as THREE from 'three';
import { model, meshesOf, profileOf, blendGlass, prepare, pointIn } from './models.js';
import { brass, brassDark, paper } from './glass.js';
import { weightsFor } from './balance.js';
import { createLiquid } from './liquid.js';
import { glassPair, glassMeshes, shellGeometry, volumeTable } from './glass.js';
import { rng } from '../paint.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const P = (p) => V(p.x, p.y, p.z);

function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return { c, t };
}
function writeTag(tag, text) {
  const g = tag.c.getContext('2d');
  g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(90,60,30,0.35)'; g.lineWidth = 3; g.strokeRect(6, 6, 244, 116);
  g.fillStyle = '#2a1a0c'; g.font = 'italic 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 66);
  tag.t.needsUpdate = true;
}

/** The balance in its glazed case. {group, panPos(side), weigh(grams), clear(), update(dt), settled, dispose()}. */
export function modelBalance() {
  const m = blendGlass(model('balance'));
  const group = new THREE.Group(); group.name = 'balance';
  group.add(m.object3D);
  // Brass weights on the right pan, and the reading on a paper tag on the case.
  const wGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
  const weights = new THREE.InstancedMesh(wGeo, brass(), 9);
  weights.count = 0; weights.frustumCulled = false;
  group.add(weights);
  const tag = tagTexture(); writeTag(tag, '');
  const tagMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.04), new THREE.MeshStandardMaterial({ map: tag.t, roughness: 0.9, side: THREE.DoubleSide }));
  tagMesh.position.set(0.22, 0.56, 0.17); tagMesh.visible = false;
  group.add(tagMesh);
  let angle = 0, vel = 0;
  const m4 = new THREE.Matrix4();
  // The pans' points ride with the beam (the model moves them as it swings).
  const pan = (side) => pointIn(m, m.points[side === 'left' ? 'panL' : 'panR'], group);
  const place = () => {
    m.moving?.set(angle);
    weights.position.copy(pan('right'));
  };
  place();
  return {
    group, model: m,
    /** The middle of a pan's floor, where a vessel stands (the group's frame). */
    panPos(side, out = new THREE.Vector3()) { return out.copy(pan(side)).add(V(0, 0.002, 0)); },
    weigh(grams, { swing = 0.16 } = {}) {
      const list = weightsFor(grams);
      weights.count = list.length;
      let y = 0.002;
      list.forEach((w, i) => {
        const r = 0.006 + Math.cbrt(w) * 0.0042, h = r * 1.3;
        if (list.length <= 4) { m4.makeScale(r, h, r).setPosition(0, y + h / 2, 0); y += h; }
        else m4.makeScale(r, h, r).setPosition(((i % 3) - 1) * 0.026, 0.002 + h / 2, (Math.floor(i / 3) - 1) * 0.02);
        weights.setMatrixAt(i, m4);
      });
      weights.instanceMatrix.needsUpdate = true;
      writeTag(tag, `${grams >= 100 ? grams.toFixed(1) : grams.toFixed(2)} g`);
      tagMesh.visible = true;
      vel = 0; angle = swing;
    },
    clear() { weights.count = 0; tagMesh.visible = false; },
    get settled() { return Math.abs(angle) < 0.004 && Math.abs(vel) < 0.01; },
    update(dt) { dt = Math.min(dt, 0.05); vel += (-angle * 26 - vel * 1.1) * dt; angle += vel * dt; place(); },
    dispose() { m.dispose(); wGeo.dispose(); weights.dispose(); tag.t.dispose(); tagMesh.material.dispose(); tagMesh.geometry.dispose(); },
  };
}

/**
 * Volta's pile. {group, model, setPairs(n), set('pairs', n), terminals() [-, +] (the wires' soldered ends), tips()
 * [-, +] (the wires' free ends on the bench), top, update, dispose}. setPairs grows or shrinks the
 * model in place; its new meshes keep the pick tag the bench gave the old ones.
 */
export function modelPile() {
  const group = new THREE.Group(); group.name = 'voltaic-pile';
  const m = model('voltaic-pile', { pairs: 20 });
  group.add(m.object3D);
  const at = (p) => pointIn(m, p, group);
  return {
    group, model: m,
    setPairs(n) {
      if (n === m.pairs) return;
      const pick = meshesOf(m).find((x) => x.userData.pick)?.userData.pick ?? null;
      m.setPairs(n);
      prepare(m, pick);
    },
    /** The apparatus's control: set('pairs', '40'). */
    set(control, option) { if (control === 'pairs' && Number(option) > 0) this.setPairs(Number(option)); },
    get top() { return m.points.top.y; },
    terminals: () => [at(m.points.terminalMinus), at(m.points.terminalPlus)],
    tips: () => [at(m.points.wireMinus), at(m.points.wirePlus)],
    update() {},
    dispose() { m.dispose(); },
  };
}

/** Boyle's air pump. {group, set(inside), pump(), letIn(), what, candleTip, stopcock, busy, update, dispose}. */
export function modelAirPump() {
  const m = blendGlass(model('boyle-air-pump'));
  const group = new THREE.Group(); group.name = 'boyle-air-pump';
  group.add(m.object3D);
  let what = null, item = null, swell = 0, swellWant = 0, col = 29, colWant = 29, strokes = 0, crank = 0, hiss = 0;
  const INCH = 0.0254;
  const setInside = (id) => {
    what = id;
    item = m.set('inside', id);
    for (const L of Object.values(item?.liquids ?? {})) if (L?.mesh && id !== 'tube') L.mesh.visible = false;
    item?.moving?.set(swell);
    if (id === 'candle') item.setFlame(1);
  };
  return {
    group, model: m,
    get candleTip() { return item?.points?.flame ? pointIn(item, item.points.flame, group) : P(m.points.inside); },
    stopcock: P(m.points.cover), centre: P(m.points.inside),
    /** set('inside', option) as the apparatus's control, or set(option). */
    set(a, b) { if (b !== undefined && a !== 'inside') return; const id = b ?? a; if (id !== what) setInside(id); },
    get what() { return what; },
    pump() { strokes = 6; if (what === 'bladder') swellWant = 1; if (what === 'tube') colWant = 0.6; },
    letIn() { hiss = 1; swellWant = 0; colWant = 29; },
    get busy() { return strokes > 0 || Math.abs(swell - swellWant) > 0.01 || Math.abs(col - colWant) > 0.05; },
    /** The candle in the receiver dims and goes out (0..1). */
    candle(v) { if (what === 'candle') item.setFlame(v); },
    update(dt) {
      if (strokes > 0) {
        crank += dt * Math.PI * 2 * 1.2;
        if (crank > Math.PI * 2) { crank -= Math.PI * 2; strokes--; }
        m.moving?.set(crank);
        m.movers?.rack?.set(-0.1 + Math.sin(crank) * 0.08);
      }
      const k = 1 - Math.exp(-dt * (swellWant < swell ? 4 : 0.9));
      if (Math.abs(swell - swellWant) > 0.001) { swell += (swellWant - swell) * k; if (what === 'bladder') item?.moving?.set(swell); }
      if (Math.abs(col - colWant) > 0.01) {
        col += (colWant - col) * (1 - Math.exp(-dt * (colWant > col ? 6 : 0.7)));
        if (what === 'tube' && item) item.liquids.column.setVolume(item.liquids.column.volumeAt(item.inchesOfMercury(col)));
      }
      hiss = Math.max(0, hiss - dt);
      void INCH;
    },
    dispose() { item?.dispose(); m.dispose(); },
  };
}

/** A thermometer model and a bath beside it. {group, set(control, option), cue(c), update, dispose}. */
export function modelThermometer(id) {
  const m = model(id);
  const group = new THREE.Group(); group.name = id;
  const holder = new THREE.Group(); holder.add(m.object3D); group.add(holder);
  const [lo, hi] = m.degrees ?? [0, 100];
  const L = Object.values(m.liquids)[0];
  if (L?.mesh) L.mesh.visible = true;
  // The bath: a glass basin of melting snow, a freezing mixture or boiling water.
  const bath = new THREE.Group(); bath.position.set(0.12, 0, 0.02);
  const prof = [[0, 0], [0.05, 0], [0.055, 0.07]];
  bath.add(glassMeshes(shellGeometry(prof, 0.0025, 32), glassPair({ tint: 0xe2ece4 })));
  const water = createLiquid(prof, {}); water.setColour(0xeef4f6, { now: true }); water.setLevel(0.05); bath.add(water.group);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.7 });
  const snow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), snowMat, 18);
  const r = rng(12), m4 = new THREE.Matrix4();
  for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.04, s = 0.007 + r() * 0.008; m4.makeScale(s, s * 0.8, s).setPosition(Math.cos(a) * d, 0.045 + r() * 0.012, Math.sin(a) * d); snow.setMatrixAt(i, m4); }
  snow.visible = false;
  bath.add(snow);
  group.add(bath);
  let value = lo + (hi - lo) * 0.3, want = value, inBath = false;
  return {
    group, model: m,
    set(control, option) {
      if (control !== 'in') return;
      inBath = ['ice', 'snow', 'mixture', 'boiling'].includes(option);
      snow.visible = ['ice', 'snow', 'mixture'].includes(option);
    },
    bathTop: () => V(0.12, 0.06, 0.02),
    cue(c) {
      const n = /^mark-(\d+)/.exec(c ?? '');
      if (n) want = Number(n[1]) + (c === 'mark-13' ? 0.5 : 0);
      else if (c === 'reading') want = lo + (hi - lo) * 0.44;
      else if (c === 'snow-mark') want = lo;
      else if (c === 'boil-high') want = hi;
      else if (c === 'boil-low') want = hi - 1;
      else if (c === 'drifts') want = Math.min(hi, want + 4);
    },
    update(dt, t) {
      value += (want - value) * Math.min(1, dt * 0.9);
      m.setDegrees?.(value);
      holder.position.x += ((inBath ? 0.12 : 0) - holder.position.x) * Math.min(1, dt * 3);
      holder.position.z += ((inBath ? 0.02 : 0) - holder.position.z) * Math.min(1, dt * 3);
      water.update(dt, t);
    },
    dispose() { m.dispose(); water.dispose(); snowMat.dispose(); snow.dispose(); },
  };
}

/** The electromagnet bench. {group, set(control, option), cue(c), update, dispose}. */
export function modelElectromagnet() {
  const m = model('electromagnet-bench');
  const group = new THREE.Group(); group.name = 'electromagnet-bench';
  group.add(m.object3D);
  const acid = m.liquids?.acid; if (acid?.mesh) acid.mesh.visible = true;
  let closed = false, setup = 'compass', needle = 0, needleWant = 0, keeper = -0.06, keeperWant = -0.06;
  return {
    group, model: m,
    set(control, option) { if (control === 'setup') setup = option; if (control === 'circuit') closed = option === 'closed'; },
    cue(c) {
      if (c === 'needle-swings') needleWant = -1.25;
      if (c === 'needle-north') needleWant = 0;
      if (c === 'holds') keeperWant = 0;
      if (c === 'drops') keeperWant = -0.06;
      if (c === 'steel-keeps') keeperWant = -0.004;
    },
    update(dt, t) {
      if (!closed && setup === 'compass') needleWant = 0;
      needle += (needleWant - needle) * Math.min(1, dt * 3) + Math.sin(t * 6) * 0.002 * Math.abs(needleWant - needle);
      m.moving?.set(needle);
      keeper += (keeperWant - keeper) * Math.min(1, dt * 16);
      m.movers?.keeper?.set(keeper);
    },
    dispose() { m.dispose(); },
  };
}

/** The Leyden trial's friction machine and jar of water. {group, turn(s, {glow}), phialKnob, discharger slot, update, dispose}. */
export function modelFriction() {
  const m = model('leyden-experiment');
  const group = new THREE.Group(); group.name = 'leyden-experiment';
  group.add(m.object3D);
  const water = m.liquids?.water; if (water?.mesh) water.mesh.visible = true;
  // A faint glow inside the rubbed globe in the dark.
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), glowMat);
  glow.position.set(0, 0.32, 0); glow.renderOrder = 3; glow.visible = false;
  group.add(glow);
  let turning = 0, glowWant = 0, glowK = 0, spin = 0;
  return {
    group, model: m,
    phialKnob: P(m.points.jarWire), conductorEnd: P(m.points.conductor),
    turn(seconds = 3, { glow: g = 0.6 } = {}) { turning = seconds; glowWant = g; },
    get busy() { return turning > 0; },
    update(dt, t) {
      if (turning > 0) { turning -= dt; spin += dt * 9; m.moving?.set(spin); if (turning <= 0) glowWant = 0; }
      glowK += (glowWant - glowK) * Math.min(1, dt * 3);
      glowMat.color.setRGB(0.35 * glowK, 0.25 * glowK, 0.9 * glowK * (0.8 + 0.2 * Math.sin(t * 30)));
      glow.visible = glowK > 0.01;
    },
    dispose() { m.dispose(); glowMat.dispose(); glow.geometry.dispose(); },
  };
}

/** A Leyden jar. {group, knob, height}. */
export function modelLeydenJar() {
  const m = model('leyden-jar');
  const group = new THREE.Group(); group.name = 'leyden-jar';
  group.add(m.object3D);
  return { group, model: m, knob: P(m.points.knob), dispose() { m.dispose(); } };
}

/** A taper or splint held by its end, its tip up (about 0.11 m above the group's origin). {group, tip, setEmber(k), dispose}. */
export function modelSplint() {
  const m = model('splint');
  const group = new THREE.Group();
  m.object3D.rotation.z = Math.PI / 2;
  m.object3D.position.x = 0.0015;
  group.add(m.object3D);
  m.setFlame(0);
  m.setGlow(0);
  group.visible = false;
  return { group, model: m, tip: pointIn(m, m.points.tip, group), setEmber(k) { m.setGlow(k); }, dispose() { m.dispose(); } };
}

/**
 * The sand bath on its little clay furnace, standing on the bench. {group, model, top (y of where a
 * vessel rests), topPoint, door (the fire door), setTemp(t), heat (0..1), update(dt, t), dispose}.
 * The coals glow from dull red at 40 °C in the vessel to their brightest at about 1000 °C.
 */
export function modelFurnace() {
  const m = model('sand-bath');
  const group = new THREE.Group(); group.name = 'furnace';
  group.add(m.object3D);
  let heat = 0, want = 0;
  return {
    group, model: m,
    get top() { return pointIn(m, m.points.top, group).y; },
    get topPoint() { return pointIn(m, m.points.top, group); },
    get door() { return pointIn(m, m.points.fireDoor, group); },
    setTemp(t) { want = Math.max(0, Math.min(1, (t - 40) / 1000)); },
    get heat() { return heat; },
    update(dt, t) {
      heat += (want - heat) * Math.min(1, dt * 0.8);
      const flick = 0.85 + Math.sin(t * 5.3) * 0.08 + Math.sin(t * 11.7) * 0.05;
      m.setGlow(0.04 + heat * flick * 0.6);
    },
    dispose() { m.dispose(); },
  };
}

/** A lit candle in its brass stick. {group, tip (local, the flame)}. */
export function modelCandle() {
  const m = model('candle', { lit: true });
  m.setFlame(1);
  const group = new THREE.Group(); group.add(m.object3D);
  return { group, model: m, tip: P(m.points.flame), wick: P(m.points.wick), dispose() { m.dispose(); } };
}

export { brassDark, paper };

/**
 * Nicholson and Carlisle's cell on the glassware model: a saucer of water and two upturned phials,
 * each over a wire, drawn full of water by the bench and emptied by the gas at its wire's rate.
 * {group, model, water, dishProf, wireTip(s), terminal(s), interfaceY(s), phialR, setGas(s, ml), gasNow(s), update, dispose}.
 */
export function modelCell() {
  const m = model('electrolysis-cell');
  const group = new THREE.Group(); group.name = 'electrolysis-cell';
  group.add(m.object3D);
  const sa = m.liquids.saucer;
  const dishProf = profileOf(sa);
  const water = createLiquid(dishProf, {});
  water.setColour(0xeef4f6, { now: true });
  water.setLevel(sa.level);
  group.add(water.group);
  const phials = {};
  for (const [s, name] of [['-', 'phialMinus'], ['+', 'phialPlus']]) {
    const L = m.liquids[name];
    const prof = profileOf(L);
    const col = createLiquid(prof, {});
    col.group.position.copy(L.mesh.position);
    col.setColour(0x9fb8bc, { clear: false, now: true });
    const table = volumeTableOf(prof);
    group.add(col.group);
    phials[s] = { x: L.mesh.position.x, y0: L.mesh.position.y, col, cap: table, want: 0, now: 0, rate: 0, r: Math.max(...prof.map(([a]) => a)) };
    col.setMl(table);
  }
  const level = (p) => p.col.levelFor(Math.max(0, p.cap - p.now));
  return {
    group, model: m, water, dishProf, y0: 0, fixedWater: true,
    /** The tip of a wire in its phial, where the gas comes off, and its binding screw outside. */
    wireTip: (s) => pointIn(m, m.points[s === '-' ? 'wireMinus' : 'wirePlus'], group),
    terminal: (s) => pointIn(m, m.points[s === '-' ? 'terminalMinus' : 'terminalPlus'], group),
    interfaceY: (s) => phials[s].y0 + phials[s].col.level,
    phialR: Math.min(phials['-'].r, phials['+'].r),
    setGas(s, ml, { now = false, seconds = 6 } = {}) {
      const p = phials[s];
      p.want = Math.min(ml, p.cap); p.rate = Math.abs(p.want - p.now) / Math.max(0.1, seconds);
      if (now) { p.now = p.want; p.col.setLevel(level(p)); }
    },
    gasNow: (s) => phials[s].now,
    update(dt, t) {
      for (const p of Object.values(phials)) {
        if (p.now !== p.want) { const st = (p.rate || 1) * dt; p.now = Math.abs(p.want - p.now) <= st ? p.want : p.now + Math.sign(p.want - p.now) * st; p.col.setLevel(level(p)); }
        p.col.update(dt, t);
      }
      water.update(dt, t);
    },
    dispose() { m.dispose(); water.dispose(); for (const p of Object.values(phials)) p.col.dispose(); },
  };
}
function volumeTableOf(prof) { return volumeTable(prof).at(-1)[1]; }
