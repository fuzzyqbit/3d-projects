// The 3-D lab bench, as one module a room can mount:
//
//   createLabBench({ scene, renderer, camera, room, mode: 'guided'|'free', experimentId?, at?, ... })
//     -> { ready (a promise), update(dt), handleInput(cmd), dispose(), focus, lamps, busy, world }
//
// It builds a period bench (a long oak table, the shelves of the period's substances, the
// glassware and apparatus the experiment or the free lab needs), runs every action through the
// lab engine (core/experiment.js over core/lab/lab.js), and then shows what the engine said,
// in order: the hands carry the jar over, it pours, the acid fizzes, the gas bubbles into the
// upturned jar and the water in it falls; a taper pops or burns; the balance swings and settles.
// Nothing is drawn that the lab's results do not give; a "won't guess" leaves the bench still.
//
// Input (handleInput): {type:'click'|'hover', x, y} in normalised device coordinates (or
// {ray:{origin, direction}}), {type:'use'} (do the guided step: E), {type:'act', action},
// {type:'undo'}, {type:'measure', grams}, {type:'release'} (put down), {type:'apparatus', id},
// {type:'restart'}. resume(labWorld): put kept work back before the bench is laid out.
// Events go to onEvent(name, detail): 'result', 'undo', 'flinch', 'shake', 'dark',
// 'finished', 'pose' (the hands' action for the inventor: reach, hold, pour, place).
import * as THREE from 'three';
import { loadLabData } from '../core/lab/load.js';
import { setLabData, labData, ROOM_YEARS } from '../core/lab/lab.js';
import { shelf, displayName, fmtGrams } from '../core/lab/knowledge.js';
import { stateAt } from '../core/lab/physics.js';
import { loadContent } from '../core/content.js';
import { createLabWorld, startExperiment, experimentAct, freeLab, currentStep, stepActions, hazardOf, undoAtBench, BUSY_WHY } from '../core/experiment.js';
import { vesselState, VESSELS, FIZZ_SECONDS, COLLECT_SECONDS, colourOf } from '../core/vessels.js';
import { createHands } from '../core/hands.js';
import { ORDER, glassPair, glassMeshes, shellGeometry, brass, brassDark, wood, woodDark, plank, woodBox, iron, cork, disposeTree, mercuryMat, copper as copperWire } from '../render/lab/glass.js';
import { createLiquid, createHeap, createStream, createBeads } from '../render/lab/liquid.js';
import { createBubbles } from '../render/lab/bubbles.js';
import { createAir } from '../render/lab/flame.js';
import { createTrough, createPipe } from '../render/lab/gasjar.js';
import { createPrism } from '../render/lab/spectrum.js';
import { createDischarger, createFrictionMachine, createThermometer } from '../render/lab/apparatus.js';
import { createShelves } from '../render/lab/shelves.js';
import { model, profileOf, vesselModel, meshesOf, pointIn } from '../render/lab/models.js';
import { modelBalance, modelPile, modelAirPump, modelThermometer, modelElectromagnet, modelFriction, modelLeydenJar, modelSplint, modelCandle, modelCell, modelFurnace } from '../render/lab/apparatus-models.js';
import { radiusAt } from '../render/lab/glass.js';
import { createLabPanel } from '../ui/lab-panel.js';

export const TOP = 0.92;                 // the bench top's height above the floor
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const NAMES = { flask: 'flask', retort: 'retort', jar: 'jar', chamber: 'sealed globe' };
const MEASURES = [{ label: 'A pinch (2 g)', grams: 2 }, { label: 'A spoonful (10 g)', grams: 10 }, { label: 'A good pour (50 g)', grams: 50 }];
// Apparatus that is drawn (the rest of a period's demonstrations work from the panel alone).
const DRAWN = new Set(['boyle-air-pump', 'newton-prism', 'florentine-thermometer', 'fahrenheit-thermometer', 'celsius-thermometer', 'leyden-experiment', 'voltaic-pile', 'electromagnet-bench', 'hauksbee-globe', 'wollaston-slit']);

async function fetchJson(path) {
  const res = await fetch(new URL(`../../${path}`, import.meta.url));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

// Where things stand on the bench (local metres; the bench top's front edge is at z = +0.45).
const SPOT = {
  trough: V(-0.85, TOP, -0.04), flask: V(-0.36, TOP, 0.08), furnace: V(0.25, TOP, -0.05), chamber: V(-0.06, TOP, -0.24),
  leyden: V(0.1, TOP, -0.33), balance: V(0.82, TOP, -0.12), pile: V(-0.55, TOP, -0.22), candle: V(0.52, TOP, 0.28),
  centre: V(0, TOP, -0.06), side: V(1.82, TOP, -0.02), floorSide: V(1.82, 0, 0.05),
  jarUp: V(-0.64, TOP, 0.29),  // where the gas jar is stood mouth up when it is lifted out of the trough
};

export function createLabBench({
  scene, renderer, camera, room = 'lab1700', mode = 'guided', experimentId = null,
  at = { x: 0, y: 0, z: 0, yaw: 0 }, table = true, panelParent = (typeof document !== 'undefined' ? document.body : null),
  onEvent = () => {}, player = null, quality = 'high', data: givenData = null, content: givenContent = null, resume = null, touch = false,
} = {}) {
  const root = new THREE.Group();
  root.name = 'lab-bench';
  root.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
  root.rotation.y = at.yaw ?? 0;
  scene.add(root);
  const raycaster = new THREE.Raycaster();
  const state = { world: null, ready: false, disposed: false, time: 0 };
  const focus = new THREE.Vector3(0, TOP + 0.15, 0), focusWorld = new THREE.Vector3();
  const views = {};           // vessel views by name
  const props = {};           // apparatus and fixtures
  let panel = null, shelves = null, bubbles = null, air = null, stream = null;
  const hands = createHands();
  const handsWorld = { items: [], joins: [], surfaces: [], player: { pos: { x: 0, y: 0, z: 0 } } };
  let held = null;            // { id, proxy, item }
  let measure = 10, selected = null, apparatusShown = null;
  const queue = [];           // the main timeline: beats played one after another
  const side = [];            // side tweens that run alongside
  const lamps = [];

  const ready = (async () => {
    const data = givenData ?? labData() ?? await loadLabData(fetchJson);
    setLabData(data);
    const content = givenContent ?? await loadContent();
    if (state.disposed) return;
    state.world = createLabWorld({ data, content });
    if (mode === 'free' || !experimentId) freeLab(state.world, room);
    else {
      const s = startExperiment(state.world, experimentId);
      if (!s.ok) throw new Error(s.why);
    }
    // Work kept from before (core/bench-save.js resumeExperiment) is put back before the bench is laid out.
    if (resume) state.resumed = resume(state.world);
    build();
    state.ready = true;
  })();

  // ── Building the bench.
  function toolsOn() { return state.world.lab.bench.tools; }
  function recordUses() {
    // The vessels and things a guided record uses, from its steps (and its setup).
    const rec = state.world.exp?.record;
    if (!rec) return null;
    const used = new Set();
    for (const s of rec.steps) for (const a of stepActions(s)) {
      for (const k of ['vessel', 'from', 'into']) if (a[k]) used.add(a[k]);
      if (a.kind === 'collect') used.add('jar');
      if (a.kind === 'heat') used.add('furnace');
      if (a.kind === 'weigh') used.add('balance');
      if (a.kind === 'spark') used.add('leyden');
      if (a.kind === 'test-flame') used.add('taper');
      if (a.kind === 'test-splint') used.add('splint');
      if (a.apparatus) used.add(a.apparatus);
    }
    for (const a of rec.setup?.start ?? []) if (a.vessel) used.add(a.vessel);
    return used;
  }

  function build() {
    const world = state.world, data = world.data;
    const tools = toolsOn();
    const uses = recordUses();
    const want = (k) => (uses ? uses.has(k) : true);
    const battery = tools.some(id => data.tools[id]?.battery);
    if (table) buildTable();
    // The shelves: what is known at this bench, by the period's names.
    const ids = world.free ? world.free.substances : shelf(data, world.lab.bench.known, []).substances.filter(id => yearOk(data, id));
    const items = ids.map(id => {
      const s = data.substances[id];
      const st = stateAt(s, 20);
      const col = colourOf(data, id);
      const old = s.oldNames?.[0];
      return { id, label: cap(old ?? s.name), sub: old ? s.name : '', state: st, colour: col?.hex ?? null, clear: col?.clear ?? (st !== 'solid'), hazard: hazardOf(data, id) };
    });
    shelves = createShelves(items);
    shelves.group.position.set(0, 0, -0.62);
    root.add(shelves.group);
    for (const id of ids) {
      const p = shelves.slotOf(id).add(shelves.group.position);
      handsWorld.items.push({ id, pos: worldPos(p), quat: { x: 0, y: 0, z: 0, w: 1 }, slot: p });
    }
    bubbles = createBubbles();
    root.add(bubbles.mesh);
    air = createAir(root);
    stream = createStream();
    root.add(stream.group);
    // A candle burns on the bench, to see by and to light the taper from.
    buildCandle(SPOT.candle);
    // The chemistry set, as the bench's tools and the record's steps need it.
    const apparatusOnly = uses && ![...uses].some(k => ['flask', 'retort', 'jar', 'chamber'].includes(k));
    if (!apparatusOnly) {
      if (want('flask') || !uses) views.flask = battery && (room === 'lab1800' || want('flask') && uses && [...uses].includes('voltaic-pile')) ? cellView() : flaskView();
      if (tools.includes('furnace') && (want('retort') || want('furnace'))) { props.furnace = modelFurnace(); props.furnace.group.position.copy(SPOT.furnace); root.add(props.furnace.group); }
      if (want('retort') || (!uses && tools.includes('furnace'))) views.retort = retortView();
      const trough = tools.includes('water-trough') || tools.includes('mercury-trough');
      if (trough && (want('jar') || !uses)) views.jar = jarView(world.lab.bench.vessels.jar.over ?? 'water');
      if (tools.includes('balance') && (want('balance') || !uses)) { props.balance = modelBalance(); props.balance.group.position.copy(SPOT.balance); root.add(props.balance.group); }
      if (want('chamber') || !uses) {
        if (tools.includes('j-tube') && (uses || room === 'lab1660')) views.chamber = jtubeView();
        else views.chamber = chamberView(state.world.exp ? vesselModel('chamber', state.world.exp.id) : tools.includes('leyden-jar') ? 'spark-globe' : 'sealed-retort');
      }
      if (tools.includes('leyden-jar') && (want('leyden') || !uses)) {
        props.leyden = modelLeydenJar(); props.leyden.group.position.copy(SPOT.leyden); root.add(props.leyden.group);
        props.discharger = createDischarger(); root.add(props.discharger.group);
      }
      if (battery && views.flask?.cell) {
        // The pile turned so its - wire (the bottom's) lies towards the cell's - side.
        props.pile = modelPile(); props.pile.group.position.copy(SPOT.pile); props.pile.group.rotation.y = Math.PI; props.pile.setPairs(40); root.add(props.pile.group);
        // Copper leads from the free ends of the pile's two wires to the cell's binding screws.
        const c = views.flask.cell;
        root.updateMatrixWorld(true);
        for (const [k, s] of [[0, '-'], [1, '+']]) {
          const a = localOf(props.pile, props.pile.tips()[k]), b = localOf(views.flask, c.terminal(s));
          const mid = a.clone().lerp(b, 0.5); mid.y = Math.max(a.y, b.y) + 0.05;
          const lead = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().add(V(0.02, 0.01, 0.02)), mid, b.clone().add(V(0, 0.02, 0)), b]), 40, 0.0012, 6), copperWire());
          root.add(lead);
        }
      }
      if (want('taper') || !uses) props.taper = splintProp(true, V(0.36, TOP, 0.3));
      if (want('splint') || !uses) props.splint = splintProp(false, V(0.3, TOP, 0.33));
    }
    // Apparatus: the record's, centred; in the free lab, one at a time at the bench's right end.
    const apps = tools.filter(id => data.tools[id]?.controls || data.tools[id]?.uses);
    if (!uses && table) buildSideTable();
    if (uses) { const first = apps.find(id => uses.has(id)) ?? apps[0]; if (first) showApparatus(first, apparatusOnly ? SPOT.centre : SPOT.side); }
    // Lamps for the room's light pool: the candle, and a lamp hung over the bench.
    lamps.push(lampAt(props.candle.tip, '#ffb45a', 14, 2.5, true), lampAt(V(-0.3, TOP + 1.25, 0.2), '#ffc27a', 70, 6, false));
    panel = panelParent ? createLabPanel({ parent: panelParent, onCommand: (c) => handleInput(c), touch }) : null;
    refreshPanel();
    syncAll(true);
  }

  const yearOk = () => true;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function worldPos(local) { root.updateMatrixWorld(true); const p = local.clone().applyMatrix4(root.matrixWorld); return { x: p.x, y: p.y, z: p.z }; }
  function lampAt(p, color, power, range, flicker) { const w = worldPos(p); return { ...w, color: new THREE.Color(color).getHex(), power, range, shadow: !flicker, flicker: flicker ? 0.12 : 0 }; }

  function buildTable() {
    const W = 2.5, D = 0.9, T = 0.07;
    const top = woodBox(wood(), W, T, D, 0, TOP - T, 0, 'timber');
    root.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(woodBox(woodDark(), 0.09, TOP - T, 0.09, sx * (W / 2 - 0.12), 0, sz * (D / 2 - 0.1)));
    root.add(woodBox(woodDark(), W - 0.3, 0.09, 0.04, 0, TOP - T - 0.1, -D / 2 + 0.1), woodBox(woodDark(), W - 0.3, 0.09, 0.04, 0, TOP - T - 0.1, D / 2 - 0.1));
    root.add(woodBox(woodDark(), W - 0.3, 0.03, D - 0.3, 0, 0.16, 0));
    // A slate slab to work on, stained, under the chemistry set.
    state.slabTop = TOP;
  }

  // The free lab's side table, where one demonstration apparatus at a time is set out.
  function buildSideTable() {
    const W = 0.8, D = 0.62, T = 0.06, x = SPOT.side.x;
    root.add(woodBox(wood(), W, T, D, x, TOP - T, SPOT.side.z, 'timber'));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(woodBox(woodDark(), 0.07, TOP - T, 0.07, x + sx * (W / 2 - 0.08), 0, SPOT.side.z + sz * (D / 2 - 0.08)));
  }

  function buildCandle(p) {
    const c = modelCandle();
    c.group.position.copy(p);
    root.add(c.group);
    props.candle = { group: c.group, tip: p.clone().add(c.tip), dispose: () => c.dispose() };
  }

  function splintProp(taper, p) {
    const s = modelSplint();
    const rest = new THREE.Group(); rest.position.copy(p);
    // A little stand to hold it.
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.02, 12), brassDark()); stand.position.y = 0.01;
    rest.add(stand); root.add(rest);
    s.group.visible = true;
    const home = { pos: p.clone().add(V(0, 0.02 + 0.11, 0)), rot: new THREE.Euler(0, 0, 0) };
    s.group.position.copy(home.pos);
    root.add(s.group);
    return { ...s, rest, home, lit: null, pick: rest };
  }

  // ── Vessel views, on the glassware models. Each: {name, group, home, mouthLocal, liquid, heap,
  // pair (its dew), profile, surfaceLocal(), bottomR}. The bench's own liquid and heap are shaped
  // from the model's liquid, so the level the lab gives fits the model's glass exactly.
  function modelVessel(name, m, { liquid = 'main', flip = false } = {}) {
    const group = new THREE.Group(); group.name = `vessel-${name}`;
    const inner = new THREE.Group();
    if (flip) inner.rotation.y = Math.PI;      // the retort's neck towards the trough
    inner.add(m.object3D);
    group.add(inner);
    const L = m.liquids?.[liquid];
    const profile = L ? profileOf(L) : null;
    const v = { name, group, model: m, inner, profile, ml: 0, temp: 20, dewWant: 0 };
    if (profile) {
      v.liquid = createLiquid(profile, {});
      v.heap = createHeap(profile, { seed: name.length * 7 });
      inner.add(v.heap.group, v.liquid.group);
      v.bottomR = radiusAt(profile, profile[0][1] + 0.01) * 0.9;
      // Dew: a fine mist on the inside of the glass after a pop or a spark.
      const dewMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 1, transparent: true, opacity: 0, depthWrite: false, side: THREE.BackSide });
      v.dewMesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r + 0.0006), y)), 40), dewMat);
      v.dewMesh.renderOrder = ORDER.front; v.dewMesh.userData.noShadow = true;
      inner.add(v.dewMesh);
      v.pair = { dew: { value: 0 } };
    }
    for (const x of meshesOf(m)) x.userData.pick = { kind: 'vessel', name };
    root.add(group);
    return v;
  }
  const P3 = (p) => V(p.x, p.y, p.z);
  function flaskView() {
    const m = model('flask');
    const v = modelVessel('flask', m);
    v.home = SPOT.flask.clone();
    v.group.position.copy(v.home);
    v.mouthLocal = hook(v, m, m.points.mouth);
    v.surfaceLocal = () => V(0, v.liquid.level, 0);
    return v;
  }
  /** A model's point in a view's group (the frame mouthLocal and the rest are in). */
  const hook = (v, m, p) => pointIn(m, p, v.group);
  function retortView() {
    const m = model('retort');
    const v = modelVessel('retort', m, { flip: true });
    v.home = props.furnace ? furnaceTop() : SPOT.furnace.clone();
    v.group.position.copy(v.home);
    v.onFurnace = !!props.furnace;
    v.mouthLocal = hook(v, m, m.points.neckTip);
    v.surfaceLocal = () => V(0, Math.max(v.liquid.level, v.profile[0][1] + 0.01), 0);
    // The neck's line, as the model bends it, for the delivery pipe and the quicksilver beads
    // gathering on its cooler glass.
    const curve = new THREE.CatmullRomCurve3(m.points.neck.map((p) => hook(v, m, p)));
    v.leadDir = curve.getTangent(1);
    const pts = []; for (let i = 0; i < 26; i++) { const u = 0.15 + Math.random() * 0.6; const pt = curve.getPoint(u); pt.y -= 0.012 * (1 - 0.6 * u); pt.z += (Math.random() - 0.5) * 0.014 * (1 - 0.6 * u); pts.push(pt); }
    v.beads = createBeads(pts, { metal: true, size: 0.002 });
    v.group.add(v.beads.mesh);
    v.curve = curve;
    return v;
  }
  function chamberView(id = 'spark-globe') {
    const m = model(id);
    const v = modelVessel('chamber', m, { flip: id === 'sealed-retort' });
    v.home = SPOT.chamber.clone();
    v.group.position.copy(v.home);
    v.surfaceLocal = () => V(0, v.liquid.level, 0);
    if (id === 'spark-globe') {
      v.mouthLocal = hook(v, m, m.points.cock);
      v.centreLocal = hook(v, m, m.points.centre);
      // The two wires: the facing sides of their balls in the globe, and their knobs on the cap.
      v.electrodes = [['electrodeL', 'postL'], ['electrodeR', 'postR']].map(([t, p]) => ({ tip: hook(v, m, m.points[t]), post: hook(v, m, m.points[p]) }));
    } else v.mouthLocal = hook(v, m, m.points.sealedTip);
    return v;
  }
  function jarView(over) {
    // The trough and its jar are the glassware's; it is turned so its pipe's open end faces the vessels.
    const tm = model(over === 'mercury' ? 'mercury-trough' : 'water-trough');
    const t = createTrough({ over, model: tm });
    t.group.position.copy(SPOT.trough);
    t.group.rotation.y = Math.PI;
    root.add(t.group);
    const v = { name: 'jar', trough: t, group: t.group, home: t.group.position.clone(), pair: null, over, ml: 0, dewWant: 0, model: tm };
    t.group.traverse(o => { if (o.isMesh) o.userData.pick = { kind: 'vessel', name: 'jar' }; });
    v.mouthLocal = t.jarTop.clone();
    v.surfaceLocal = () => V(t.cx, t.interfaceY(), t.cz);
    return v;
  }
  function cellView() {
    const c = modelCell();
    c.group.position.copy(SPOT.flask);
    root.add(c.group);
    c.group.traverse(o => { if (o.isMesh) o.userData.pick = { kind: 'vessel', name: 'flask' }; });
    const v = { name: 'flask', cell: c, group: c.group, home: c.group.position.clone(), liquid: c.water, heap: createHeap(c.dishProf, { seed: 3 }), pair: null, ml: 0, dewWant: 0 };
    c.group.add(v.heap.group);
    v.mouthLocal = V(0, 0.09, 0.03);
    v.surfaceLocal = () => V(0.0, c.water.level, 0.04);
    v.bottomR = 0.03;
    return v;
  }
  function jtubeView() {
    const m = model('j-tube');
    const group = new THREE.Group(); group.add(m.object3D);
    // Boyle's tube is over seven feet tall: it stands on the floor just in front of the bench's left end.
    group.position.set(-0.62, 0, 0.66);
    group.rotation.y = 0.25;
    root.add(group);
    group.traverse(o => { if (o.isMesh) o.userData.pick = { kind: 'vessel', name: 'chamber' }; });
    const merc = m.liquids.mercury;
    const legMax = m.points.shortTop.y - (m.points.bend.y + 0.05) - 0.0075;
    const INCH = 0.0254, BARO = 29 + 2 / 16;
    let shown = 1, want = 1;
    const place = () => { const air = 1 / shown; const sh = legMax * (1 - air); m.setLevels(sh + 0.004, sh + 0.004 + (shown - 1) * BARO * INCH); };
    place();
    const jtube = {
      pourAt: P3(m.points.longMouth),
      setAtm(p) { want = p; },
      update(dt) { if (Math.abs(shown - want) > 1e-4) { shown += (want - shown) * (1 - Math.exp(-dt * (want < shown ? 5 : 1.2))); place(); } },
      dispose() { m.dispose(); },
    };
    void merc;
    return { name: 'chamber', jtube, group, home: group.position.clone(), ml: 0, mouthLocal: P3(m.points.longMouth), surfaceLocal: () => P3(m.points.longMouth) };
  }

  /** How high the air pump's receiver is above the floor it stands on: where the eye goes when the pump is worked. */
  const PUMP_EYE = 1.15;
  function showApparatus(id, pos) {
    const data = state.world.data;
    if (props.app) { root.remove(props.app.group); disposeTree(props.app.group); props.app.dispose?.(); props.app = null; }
    apparatusShown = id;
    let a = null;
    if (id === 'boyle-air-pump') { a = modelAirPump(); pos = SPOT.floorSide; }
    else if (id === 'newton-prism' || id === 'wollaston-slit') {
      // The model's shutter hole is half a metre behind its prism; turned so the sunbeam comes in from the window side.
      const main = model('newton-prism').object3D, second = model('prism').object3D;
      const holder = new THREE.Group(); holder.add(main); holder.rotation.y = -Math.PI / 2; holder.position.copy(pos);
      holder.updateMatrixWorld(true);
      const mm = main.parent ? main : main;
      const pts = main.userData.model.points;
      const centre = V(pts.centre.x, pts.centre.y, pts.centre.z).applyMatrix4(holder.matrixWorld);
      const hole = V(pts.hole.x, pts.hole.y, pts.hole.z).applyMatrix4(holder.matrixWorld);
      void mm;
      a = createPrism({ hole, prism: centre, screen: V(-1.95, centre.y + 0.25, -0.35), models: { main: holder, second } });
      pos = V(0, 0, 0);
    }
    else if (id === 'florentine-thermometer' || id === 'fahrenheit-thermometer') a = modelThermometer(id);
    else if (/thermometer/.test(id)) a = createThermometer(id);
    else if (id === 'leyden-experiment') {
      a = modelFriction();
      const disch = createDischarger(); a.group.add(disch.group); a.discharger = disch;
    } else if (id === 'hauksbee-globe') a = createFrictionMachine();
    else if (id === 'voltaic-pile') a = modelPile();
    else if (id === 'electromagnet-bench') a = modelElectromagnet();
    if (!a) return;
    a.id = id;
    a.group.position.copy(pos);
    root.add(a.group);
    // The air pump stands on the floor beside the bench: look to its receiver from the first, or
    // the bench is shown bare with the pump out of the picture (a mission's restore begins there).
    if (id === 'boyle-air-pump') focus.copy(pos).setY(PUMP_EYE);
    a.group.traverse(o => { if (o.isMesh) o.userData.pick = { kind: 'apparatus', id }; });
    props.app = a;
    // Start in the apparatus's own settings.
    const bench = state.world.lab.bench;
    for (const c of data.tools[id]?.controls ?? []) if (!c.hidden) a.set?.(c.id, bench.settings?.[id]?.[c.id] ?? c.start);
  }

  // ── What each vessel shows, from the lab's state.
  function vsOf(name, out = null) {
    const v = state.world.lab.bench.vessels[name];
    return vesselState(v.contents, out?.results ?? [], { vessel: name, temp: v.temp, atm: v.atm, data: state.world.data, notes: out?.notes ?? [] });
  }
  /** Set a view's targets from the state: level, colour, heap. `now` jumps there. */
  function applyView(name, vs, { now = false, liquidOnly = false } = {}) {
    const v = views[name]; if (!v) return;
    const bench = state.world.lab.bench, vessel = bench.vessels[name];
    if (v.trough) {
      v.trough.setGas(vs.gasCollected_ml, { now, colour: vs.gas.find(g => g.colour)?.colour ?? null });
      if (vs.liquid.ml > 0 || vs.liquid.milky) v.trough.setWater(vs.liquid.milky ? vs.liquid.colour : (vs.liquid.clear ? 0xbfd4cf : vs.liquid.colour), { clear: vs.liquid.clear && !vs.liquid.milky, milky: vs.liquid.milky, cloudCol: vs.liquid.colour, now });
      else v.trough.setWater(0xbfd4cf, { clear: true, now });
      return;
    }
    if (v.jtube) { v.jtube.setAtm(vessel.atm); return; }
    if (v.liquid) {
      const merc = vessel.contents.some(c => c.id === 'mercury') && vs.liquid.ml > 0 && vessel.contents.filter(c => stateAt(state.world.data.substances[c.id], vessel.temp) === 'liquid').every(c => c.id === 'mercury');
      v.liquid.setMercury(merc);
      v.mlWant = vs.liquid.ml;
      v.easeMl = !now;
      if (now) { v.ml = vs.liquid.ml; v.liquid.setMl(v.ml); }
      v.liquid.setColour(vs.liquid.colour, { clear: vs.liquid.clear, milky: vs.liquid.milky, cloudCol: vs.liquid.milky ? vs.liquid.colour : null, now });
    }
    if (v.heap && !liquidOnly) {
      const parts = vs.solid?.parts ?? [];
      const metal = parts.length && parts.every(p => state.world.data.substances[p.id]?.group === 'metal');
      const lumps = metal || parts.some(p => ['chalk', 'quicklime', 'zinc', 'iron', 'tin', 'copper', 'lead'].includes(p.id));
      v.heap.set({ grams: vs.solid?.grams ?? 0, colour: vs.solid?.colour, lumps, metal, now });
    }
    if (v.cell) {
      for (const s of ['-', '+']) {
        const ml = vessel.contents.filter(c => c.id === (s === '-' ? 'hydrogen' : 'oxygen')).reduce((a, c) => a + vs.gas.find(g => g.id === c.id)?.ml ?? 0, 0);
        v.cell.setGas(s, vs.gas.find(g => g.id === (s === '-' ? 'hydrogen' : 'oxygen'))?.ml ?? 0, { now, seconds: FIZZ_SECONDS });
        void ml;
      }
    }
    v.temp = vessel.temp;
  }
  function syncAll(now = false) {
    for (const name of Object.keys(views)) applyView(name, vsOf(name), { now });
    const bench = state.world.lab.bench;
    if (props.app?.id === 'boyle-air-pump') props.app.set(bench.settings?.['boyle-air-pump']?.inside ?? 'bladder');
    // Which vessel is on the furnace, and how hot.
    const hot = Object.keys(views).find(n => views[n].onFurnace);
    props.furnace?.setTemp(hot ? bench.vessels[hot].temp : 20);
  }

  // ── The timeline.
  const beat = (d, run, start, end) => ({ d, run, start, end, t: 0, started: false });
  const wait = (d) => beat(d);
  const call = (fn) => beat(0, null, fn);
  const tween = (d, run, start, end) => side.push(beat(d, run, start, end));
  function play(...beats) { queue.push(...beats.flat().filter(Boolean)); }
  function step(list, dt, single) {
    let i = 0;
    while (i < list.length) {
      const b = list[i];
      if (!b.started) { b.started = true; b.start?.(); }
      b.t += dt;
      const k = b.d > 0 ? clamp01(b.t / b.d) : 1;
      b.run?.(k, dt);
      if (k >= 1) { b.end?.(); list.splice(i, 1); if (single) { dt = 0; continue; } } else { if (single) return; i++; }
    }
  }

  // ── Carrying a jar from the shelf.
  function takeFromShelf(id) {
    const item = handsWorld.items.find(x => x.id === id);
    if (!item) return { ok: false, why: 'That jar is not on the shelves.' };
    updatePlayer();
    const r = hands.pickUp(handsWorld, item);
    if (!r.ok) return r;
    const proxy = shelves.proxy(id);
    const start = item.slot.clone();
    proxy.position.copy(start);
    root.add(proxy);
    shelves.setOut(id, true);
    held = { id, proxy, item };
    onEvent('pose', 'reach');
    const holdAt = V(0.12, TOP + 0.3, 0.3);
    tween(0.7, (k) => { proxy.position.lerpVectors(start, holdAt, ease(k)); proxy.position.y += Math.sin(k * Math.PI) * 0.06; }, null, () => onEvent('pose', 'hold'));
    focus.copy(holdAt);
    return { ok: true };
  }
  function returnToShelf({ animate = true } = {}) {
    if (!held) return;
    const h = held; held = null;
    const from = h.proxy.position.clone(), to = h.item.slot.clone(), r0 = h.proxy.rotation.z;
    hands.place(handsWorld, { kind: 'surface', pos: worldPos(to), quat: { x: 0, y: 0, z: 0, w: 1 } });
    h.item.slot = to;
    onEvent('pose', 'place');
    const done = () => { shelves.setOut(h.id, false); root.remove(h.proxy); h.proxy.traverse(o => { if (o.isMesh && o.material?.userData?.dispose) o.material.dispose(); }); h.proxy.userData.dispose?.(); };
    if (!animate) { done(); return; }
    tween(0.75, (k) => { h.proxy.position.lerpVectors(from, to, ease(k)); h.proxy.position.y += Math.sin(k * Math.PI) * 0.05; h.proxy.rotation.z = r0 * (1 - ease(k)); }, null, done);
  }
  function updatePlayer() {
    const p = player?.() ?? (camera ? { x: camera.position.x, y: camera.position.y - 1.6, z: camera.position.z } : { x: 0, y: 0, z: 1 });
    handsWorld.player.pos = p;
    // At the bench the inventor stands within reach of the shelves; hands.js checks the distance.
  }

  // ── Doing things.
  function act(action) {
    if (!state.ready) return { ok: false, why: 'The bench is still being set out.' };
    if (queue.length) { const r = { ok: false, busy: true, why: BUSY_WHY }; panel?.result(r); return r; }
    const before = structuredClone(state.world.lab.bench);
    const r = experimentAct(state.world, action);
    if (!r.ok) {
      panel?.result(r);
      onEvent('result', r);
      // A jar carried for nothing goes back, so the player is never stuck holding it.
      return r;
    }
    choreograph(r.action ?? action, r, before);
    return r;
  }

  function showResult(r) {
    panel?.result(r);
    onEvent('result', r);
    if (r.finished) {
      // The page is written on the result itself; the card comes up once the bench has settled.
      onEvent('finished', { id: state.world.exp.id, card: r.card });
      tween(1.2, null, null, () => { if (!state.disposed) panel?.finish(r.card); });
    } else if (state.world.exp) panel?.step(currentStep(state.world));
  }

  function vessel(name) { return views[name]; }
  function mouthOf(name) { const v = views[name]; return v ? v.group.localToWorld(v.mouthLocal.clone()).applyMatrix4(root.matrixWorld.clone().invert()) : V(0, TOP + 0.2, 0); }
  function localOf(v, p) { return v.group.localToWorld(p.clone()).applyMatrix4(root.matrixWorld.clone().invert()); }

  /** Turn a lab result into the bench's movements, in order. */
  function choreograph(a, r, before) {
    const k = a.kind;
    root.updateMatrixWorld(true);
    const after = state.world.lab.bench;
    const vs = {};
    for (const n of Object.keys(after.vessels)) vs[n] = r.vessels?.[n] ?? vsOf(n, r);
    if (k === 'pour' || k === 'add') return pourBeats(a, r, before, vs);
    if (k === 'heat' || k === 'cool') return heatBeats(a, r, vs);
    if (k === 'collect') return collectBeats(a, r, vs);
    if (k === 'test-flame' || k === 'test-splint') return flameBeats(a, r, vs);
    if (k === 'spark') return sparkBeats(a, r, vs);
    if (k === 'electrolyse') return currentBeats(a, r, vs);
    if (k === 'weigh') return weighBeats(a, r, vs);
    if (k === 'squeeze' || k === 'release') return squeezeBeats(a, r, vs);
    if (k === 'empty') return emptyBeats(a, r, vs);
    if (k === 'observe') { play(call(() => showResult(r))); return; }
    return apparatusBeats(a, r, vs);
  }

  function pourBeats(a, r, before, vs) {
    const name = a.vessel, v = views[name];
    const data = state.world.data, s = data.substances[a.substance];
    const st = stateAt(s, before.vessels[name]?.temp ?? 20);
    // Take the jar from the shelf if it is not in hand already.
    if (!held || held.id !== a.substance) {
      if (held) returnToShelf();
      const got = takeFromShelf(a.substance);
      if (!got.ok) {
        // Out of reach or hands full: the pour still happened in the lab; show it without the carry.
      }
    }
    const h = held;
    if (!v) { play(call(() => { returnToShelf(); applyView(name, vs[name]); showResult(r); })); return; }
    // Into the gas jar: it is lifted out and stood mouth up, the liquid poured in and swirled round.
    if (v.trough) return pourIntoJar(a, r, vs, st, h);
    const mouth = mouthOf(name);
    // The jar tips about its lip, which comes to rest just above and beside the vessel's mouth.
    const kind = h?.proxy.userData.kind ?? { h: 0.1, neck: 0.012, neckH: 0.02 };
    const lipLocal = V(-kind.neck * 0.8, kind.h + 0.018 + kind.neckH, 0);
    const lipAt = mouth.clone().add(V(0.012, st === 'gas' ? 0.01 : 0.03, 0));
    const lipStart = lipAt.clone().add(V(0.07, 0.06, 0.02));
    const tilt = st === 'gas' ? 2.5 : 1.85;
    const baseFor = (lip, angle) => lip.clone().sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), angle));
    const hover = baseFor(lipStart, 0);
    let from = null;
    focus.copy(mouth);
    play(
      wait(h ? 0.72 : 0),
      beat(0.65, (k) => { if (!h) return; h.proxy.position.lerpVectors(from, hover, ease(k)); }, () => { from = h?.proxy.position.clone(); onEvent('pose', 'pour'); }),
      beat(0.45, (k) => { if (!h) return; const e = ease(k); h.proxy.rotation.z = tilt * e; h.proxy.position.copy(baseFor(lipStart.clone().lerp(lipAt, e), tilt * e)); }),
      // The stream, and the level or the heap rising as it goes in.
      beat(st === 'gas' ? 0.9 : 1.35, (k) => {
        const g = before.vessels[name].contents.reduce((x, c) => x + (c.id === a.substance ? c.grams : 0), 0);
        if (st === 'liquid' && v.liquid) { v.ml = (v.mlBefore ?? 0) + (a.grams ?? 0) * (s.id === 'mercury' ? 1 / 13.53 : 1) * ease(k); v.liquid.setMl(v.ml); }
        void g;
      }, () => {
        v.mlBefore = v.ml ?? 0;
        v.easeMl = false;
        if (!h) return;
        const lip = lipAt.clone();
        const surf = v.surfaceLocal ? localOf(v, v.surfaceLocal()) : mouth;
        const col = colourOf(data, a.substance)?.hex ?? '#d8d4cc';
        if (st === 'liquid') stream.pour(lip, surf, { colour: col, seconds: 1.35 });
        else if (st === 'solid') stream.pour(lip, surf, { colour: col, seconds: 1.2, grains: true, lumps: ['zinc', 'iron', 'tin', 'chalk', 'copper', 'lead', 'gold', 'silver'].includes(a.substance) });
        else air.smoke(lip, { colour: 0xdde4e8, n: 4, rise: -0.02, size: 0.02, density: 0.08, life: 1 });
        if (st === 'solid' && v.heap) v.heap.set({ grams: (v.heap.grams ?? 0) + (a.grams ?? 0), colour: col, lumps: ['zinc', 'iron', 'tin', 'chalk', 'copper', 'lead'].includes(a.substance), metal: s.group === 'metal' });
      }),
      beat(0.4, (k) => { if (!h) return; const e = ease(k); h.proxy.rotation.z = tilt * (1 - e); h.proxy.position.copy(baseFor(lipAt.clone().lerp(lipStart, e), tilt * (1 - e))); }, null, () => returnToShelf()),
      ...reactionBeats(name, r, vs),
    );
  }

  function pourIntoJar(a, r, vs, st, h) {
    const v = views.jar, t = v.trough, data = state.world.data;
    const mouth = () => localOf(v, t.jarMouthNow().add(V(0, 0.004, 0)));
    const col = colourOf(data, a.substance)?.hex ?? '#eef4f6';
    let from = null, lipStart = null, lipAt = null, baseFor = null;
    const kind = h?.proxy.userData.kind ?? { h: 0.1, neck: 0.012, neckH: 0.02 };
    const lipLocal = V(-kind.neck * 0.8, kind.h + 0.018 + kind.neckH, 0);
    const tilt = 1.85;
    baseFor = (lip, angle) => lip.clone().sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), angle));
    const s = vs.jar;
    play(
      liftJar(true),
      beat(0.65, (k) => { if (h) h.proxy.position.lerpVectors(from, baseFor(lipStart, 0), ease(k)); }, () => { lipAt = mouth().add(V(0.012, 0.03, 0)); lipStart = lipAt.clone().add(V(0.07, 0.06, 0.02)); from = h?.proxy.position.clone(); focus.copy(mouth()); onEvent('pose', 'pour'); }),
      beat(0.45, (k) => { if (!h) return; const e = ease(k); h.proxy.rotation.z = tilt * e; h.proxy.position.copy(baseFor(lipStart.clone().lerp(lipAt, e), tilt * e)); }),
      beat(1.3, (k) => { t.setJarLiquid((a.grams ?? 20) * ease(k), col, { clear: true }); }, () => { if (st === 'liquid') stream.pour(lipAt, localOf(v, t.jarFloorNow().add(V(0, 0.01, 0))), { colour: col, seconds: 1.3 }); }),
      beat(0.4, (k) => { if (!h) return; const e = ease(k); h.proxy.rotation.z = tilt * (1 - e); h.proxy.position.copy(baseFor(lipAt.clone().lerp(lipStart, e), tilt * (1 - e))); }, null, () => returnToShelf()),
      // Swirled: the liquid clouds (or stays clear) as the lab says.
      beat(2.8, (k) => { t.jar.rotation.z = Math.sin(k * Math.PI * 6) * 0.06 * (1 - k); }, () => {
        showResult(r);
        t.setJarLiquid(s.liquid.ml || (a.grams ?? 20), s.liquid.colour ?? col, { clear: s.liquid.clear, milky: s.liquid.milky, cloudCol: s.liquid.milky ? s.liquid.colour : null });
      }, () => { t.jar.rotation.z = 0; }),
      liftJar(false),
      call(() => applyView('jar', s)),
    );
  }

  /** What happens in a vessel after something goes in or it is heated: fizz, fumes, colour, heap, heat. */
  function reactionBeats(name, r, vs, { heated = false } = {}) {
    const v = views[name];
    const s = vs[name];
    const out = [];
    out.push(call(() => showResult(r)));
    if (!v) return out;
    const res = r.results.filter(x => x.vessel == null || x.vessel === name);
    const fizz = s.liquid.fizz > 0 || res.some(x => x.kind === 'gas' && x.cue === 'bubbles');
    const fumes = s.fumes;
    const drip = res.some(x => x.cue === 'drip');
    const hot = res.some(x => x.cue === 'hot'), cold = res.some(x => x.cue === 'cold');
    const smoke = res.some(x => x.cue === 'smoke' || x.cue === 'steamy');
    const quiet = !fizz && !fumes && !drip && !hot && !cold && !smoke && !res.some(x => ['colour', 'solid'].includes(x.kind));
    if (quiet) {
      // A known nothing, or a won't-guess: the things sit together, still.
      out.push(beat(0.8, null, () => applyView(name, s)));
      return out;
    }
    let em = null, em2 = null;
    const dur = fizz ? FIZZ_SECONDS : 2.5;
    out.push(beat(dur, (k, dt) => {
      if (em) em.rate = Math.max(6, Math.min(140, (s.liquid.fizz || 100) * 0.35)) * (k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4) * 0.85);
      if (fumes && Math.random() < dt * 16) air.smoke(mouthOf(name), { colour: fumes.colour ?? 0xd0d0d0, n: 1, rise: 0.06, spread: 0.008, size: 0.028, grow: 4.5, density: fumes.cue === 'smoke' ? 0.5 : 0.85, life: 3.6, shade: 1.0 });
      if (fumes && v.fill) v.fill.material.opacity = 0.42 * Math.min(1, k * 4) * (1 - Math.max(0, k - 0.7) / 0.3);
      if ((hot || smoke) && Math.random() < dt * 5) air.smoke(mouthOf(name), { colour: 0xeeeeee, n: 1, rise: 0.09, size: 0.015, density: 0.12, life: 2 });
    }, () => {
      applyView(name, s);
      if (fizz && v.heap && v.liquid) {
        const top = () => localOf(v, V(0, v.liquid.level, 0)).y;
        const base = localOf(v, V(0, 0.012, 0));
        em = bubbles.emitter({ at: () => localOf(v, V(0, (v.profile?.[0]?.[1] ?? 0) + 0.004 + Math.max(0, (v.heap.grams || 0) > 0.2 ? 0.006 : 0), 0)), spread: (v.bottomR ?? 0.03) * 0.75, top, rate: 0, size: [0.0009, 0.0024], within: () => (v.bottomR ?? 0.03) * 0.95, cx: base.x, cz: base.z, froth: 0.25 });
        if (name === 'retort' || heated) em.def.size = [0.0008, 0.0022];
      } else if (fizz && heated && v.heap) {
        // A solid giving off an air when heated: a shimmer of fumes at the mouth.
        em2 = true;
      }
      if (drip && v.beads) v.beads.set(1);
      // A coloured gas fills the vessel's space above the liquid before it spills out of the mouth.
      if (fumes?.colour && v.profile) {
        if (!v.fill) {
          const pts = v.profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r - 0.001), y));
          v.fill = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
          v.fill.renderOrder = ORDER.inside;
          v.group.add(v.fill);
        }
        v.fill.material.color.set(fumes.colour);
      }
      if (cold) v.dewWant = 0.35;
      if (hot && v.pair) v.dewWant = 0.15;
    }, () => { em?.stop(); }));
    void em2;
    return out;
  }

  function moveTo(v, to, d = 0.9) {
    let from = null;
    return beat(d, (k) => { v.group.position.lerpVectors(from, to, ease(k)); v.group.position.y += Math.sin(k * Math.PI) * 0.08; }, () => { from = v.group.position.clone(); });
  }
  /** Where a vessel stands on the furnace: bedded in its sand bath (the bench's frame). */
  function furnaceTop() { return props.furnace ? localOf(props.furnace, props.furnace.topPoint) : null; }

  function heatBeats(a, r, vs) {
    const name = a.vessel, v = views[name];
    const out = [];
    focus.copy(mouthOf(name));
    const ft = furnaceTop();
    if (v && ft && !v.onFurnace && !v.trough && !v.jtube) {
      // The vessel goes onto the furnace; whatever was on it is set aside.
      const occ = Object.values(views).find(x => x.onFurnace);
      if (occ) { out.push(moveTo(occ, occ.name === 'retort' ? V(0.62, (state.slabTop ?? TOP), 0.2) : occ.home)); out.push(call(() => { occ.onFurnace = false; })); }
      out.push(moveTo(v, ft.clone().add(V(0, v.name === 'chamber' ? 0.02 : 0, 0))), call(() => { v.onFurnace = true; }));
    }
    const temp = state.world.lab.bench.vessels[name]?.temp ?? a.temp;
    const from = v?.temp ?? 20;
    out.push(beat(2.4, (k) => {
      const t = from + (temp - from) * ease(k);
      props.furnace?.setTemp(t);
      v?.heap?.setGlow(t);
      if (v) v.temp = t;
    }, () => onEvent('pose', 'turn')));
    out.push(...reactionBeats(name, r, vs, { heated: true }));
    // A gas given off by heat collects in the vessel's space; shown by a little shimmer at the mouth.
    if (r.results.some(x => x.kind === 'gas')) out.push(call(() => air.smoke(mouthOf(name), { colour: 0xffffff, n: 6, rise: 0.04, size: 0.012, density: 0.08, life: 1.8 })));
    play(out);
  }

  let pipe = null;
  function collectBeats(a, r, vs) {
    const from = views[a.from], jar = views.jar;
    if (!jar || !from) { play(call(() => { syncAll(); showResult(r); })); return; }
    const t = jar.trough;
    const start = mouthOf(a.from);
    // The trough's own pipe: its open end outside the tub, and where it comes up inside the jar's mouth.
    const pipeIn = localOf(jar, t.pipeIn), pipeOut = localOf(jar, t.pipeOut);
    const inward = localOf(jar, t.pipeIn.clone().add(t.pipeInDir)).sub(pipeIn).normalize();
    focus.copy(localOf(jar, t.jarCentre));
    const out = [];
    out.push(call(() => {
      if (pipe) { root.remove(pipe.group); pipe.dispose(); pipe = null; }
      // A bent glass pipe from the vessel's mouth (or along the retort's beak) to the trough's pipe,
      // pushed a little way into its open end.
      const lead = a.from === 'retort' ? views.retort.leadDir.clone().applyQuaternion(views.retort.group.quaternion) : V(0, 1, 0);
      const p0 = start.clone().addScaledVector(lead, -0.025), p1 = start.clone().addScaledVector(lead, 0.012);
      const end = pipeIn.clone().addScaledVector(inward, 0.02), before = pipeIn.clone().addScaledVector(inward, -0.06);
      const pts = [p0, p1];
      if (lead.y > 0.5) pts.push(V(p1.x, Math.max(p1.y + 0.03, before.y), p1.z));   // up out of a flask's neck
      else pts.push(p1.clone().addScaledVector(lead, 0.05));                         // on along a retort's beak
      pts.push(V(before.x, Math.max(before.y, pts.at(-1).y), before.z), before, end);
      pipe = createPipe(pts);
      root.add(pipe.group);
      pipe.group.traverse(o => { if (o.isMesh) o.userData.pick = { kind: 'vessel', name: a.from }; });
    }));
    const target = vs.jar.gasCollected_ml;
    const rate = Math.max(80, (target - t.gasNow) / COLLECT_SECONDS);
    let em = null, spill = null;
    out.push(beat(COLLECT_SECONDS + 0.4, (k) => {
      // The free lab can make more gas than the jar holds: the rest bubbles out round its mouth.
      if (spill == null && t.overflowing()) {
        const m = localOf(jar, t.jarMouth);
        spill = bubbles.emitter({ at: m.clone().add(V(t.jarRadius + 0.006, 0, 0)), spread: 0.01, top: () => localOf(jar, V(0, t.surfaceY, 0)).y, rate: 40, size: [0.002, 0.005] });
      }
      if (em) em.rate = k < 0.92 ? 55 : 0;
    }, () => {
      t.setGas(target, { colour: vs.jar.gas.find(g => g.colour)?.colour ?? null });
      jar.rate = rate;
      const mouth = localOf(jar, t.jarMouth);
      em = bubbles.emitter({ at: pipeOut, spread: 0.002, top: () => localOf(jar, V(t.cx, t.interfaceY(), t.cz)).y, rate: 55, size: [0.0018, 0.0042], within: () => t.jarRadius * 0.9, cx: mouth.x, cz: mouth.z, froth: 0.25 });
      showResult(r);
    }, () => { em?.stop(); spill?.stop(); applyView('jar', vs.jar); applyView(a.from, vs[a.from]); }));
    play(out);
  }

  // The jar is lifted out of the trough and stood mouth up on the bench for a flame or a splint
  // (a plate slid under its mouth keeps the gas in), and put back on the shelf after.
  function liftJar(up) {
    const t = views.jar.trough;
    let from = null, to = null;
    return beat(0.9, (k) => {
      const e = ease(k);
      t.jar.position.lerpVectors(from.position, to.position, e);
      t.jar.position.y += Math.sin(k * Math.PI) * 0.12;
      t.jar.rotation.x = from.rotationX + (to.rotationX - from.rotationX) * e;
    }, () => {
      from = { position: t.jar.position.clone(), rotationX: t.jar.rotation.x };
      root.updateMatrixWorld(true);
      to = t.jarPose(up, up ? t.group.worldToLocal(root.localToWorld(SPOT.jarUp.clone())) : null);
      if (up) { t.setGas(t.gasWant, { now: true }); t.setLifted(true); jarUp = true; }
    }, () => { if (!up) { jarUp = false; t.setLifted(false); } });
  }
  let jarUp = false;

  function flameBeats(a, r, vs) {
    const name = a.vessel, v = views[name];
    const isSplint = a.kind === 'test-splint';
    const tool = isSplint ? props.splint : props.taper;
    const out = [];
    const res = r.results;
    const flame = res.find(x => x.kind === 'flame'), boom = res.find(x => x.kind === 'explosion');
    const onJar = name === 'jar' && v?.trough;
    if (onJar) out.push(liftJar(true));
    const mouthAt = () => (onJar ? localOf(v, v.trough.jarMouthNow().add(V(0, 0.004, 0))) : mouthOf(name));
    if (!tool || !v) { out.push(call(() => { showResult(r); syncAll(); })); play(out); return; }
    let from = null, h = null;
    const candle = props.candle.tip;
    // The tool is moved by its tip: placeTip puts the tip at a point with the stick at an angle
    // (0 upright, tip up; pi/2 level, tip to the left; near pi, tip down into a vessel).
    const placeTip = (p, rot) => { tool.group.rotation.z = rot; tool.group.position.copy(p).sub(tool.tip.clone().applyAxisAngle(V(0, 0, 1), rot)); };
    let tipFrom = null, rotFrom = 0;
    const toTip = (d, target, rot, start) => beat(d, (k) => {
      const e = ease(k);
      placeTip(tipFrom.clone().lerp(target(), e).add(V(0, Math.sin(k * Math.PI) * 0.05, 0)), rotFrom + (rot - rotFrom) * e);
      if (h) h.move(tipOf(tool));
    }, () => { tipFrom = tipOf(tool); rotFrom = tool.group.rotation.z; start?.(); });
    // Light it at the candle: a taper takes a flame, a splint is lit and blown out to a glowing ember.
    out.push(toTip(0.8, () => candle.clone().add(V(0.012, 0.004, 0)), 1.45, () => onEvent('pose', 'reach')));
    out.push(beat(0.6, null, () => { h = air.flame('taper', tipOf(tool)); }));
    if (isSplint) out.push(beat(0.5, null, () => { h.out(); tool.setEmber(1); air.smoke(tipOf(tool), { colour: 0xcfcfcf, n: 3, rise: 0.05, size: 0.01, density: 0.25, life: 1.4 }); }));
    // Into the vessel's mouth, tip first.
    const deep = onJar ? -0.06 : name === 'chamber' ? 0.0 : -0.012;
    out.push(toTip(1.0, () => mouthAt().add(V(0, deep, 0)), 2.8, () => focus.copy(mouthAt())));
    // What happens.
    out.push(beat(boom ? 1.8 : 2.6, (k, dt) => {
      if (h) h.move(tipOf(tool));
      if (flame && !flame.out && hHyd) hHyd.move(mouthAt().add(V(0, 0.002, 0)));
    }, () => {
      const tip = tipOf(tool);
      showResult(r);
      if (boom) {
        const size = boom.size === 'large' ? 0.5 : boom.size === 'medium' ? 0.3 : 0.16;
        air.flash(mouthAt(), size, 0xfff4dc);
        // The gas at the mouth goes off in one quick tongue of flame.
        const burst = air.flame('flare', mouthAt().add(V(0, 0.005, 0)));
        tween(0.22, null, null, () => burst.out());
        h?.out(); tool.setEmber(0);
        air.smoke(mouthAt(), { colour: 0xf2f2f2, n: 10, rise: 0.12, spread: 0.02, size: 0.025, density: 0.22, life: 1.6 });
        onEvent('shake', { size: boom.size });
        if (v.pair) v.dewWant = 0.5;
        if (onJar) v.trough.setGas(0, { now: true });
      } else if (flame) {
        if (flame.out) { h?.out(); tool.setEmber(0); air.smoke(tip, { colour: 0xbdbdbd, n: 5, rise: 0.08, size: 0.012, density: 0.35, life: 2 }); }
        else if (flame.cue === 'flare') { if (h) h.set('flare'); else h = air.flame('flare', tip); tool.setEmber(1); }
        else if (flame.cue === 'keeps-glowing') { tool.setEmber(1); }
        else if (flame.cue === 'burn' && /hydrogen|inflammable/i.test(flame.text + (flame.rule ?? ''))) {
          // The gas itself burns at the mouth, pale and nearly invisible; a dew forms on the glass.
          hHyd = air.flame('hydrogen', mouthAt());
          if (v.pair) v.dewWant = 0.4;
          if (onJar) tween(2.2, null, null, () => v.trough.setGas(0, { now: true }));
        } else if (flame.cue === 'flame-colour' || flame.colour) { h = h ?? air.flame('taper', tip); h.set('coloured', flame.colour); }
        else if (flame.cue === 'smoky-flame') { h?.set('smoky'); air.smoke(tip, { colour: 0x222222, n: 8, rise: 0.1, size: 0.015, density: 0.4, life: 2.5 }); }
        else if (flame.cue === 'burn') { h?.set('sulfur'); }
      }
      applyView(name, vs[name]);
    }));
    let hHyd = null;
    // Back to its stand, put out.
    out.push(beat(0.9, (k) => {
      const e = ease(k);
      placeTip(tipFrom.clone().lerp(tool.home.pos, e).add(V(0, Math.sin(k * Math.PI) * 0.08, 0)), rotFrom * (1 - e));
      if (h) h.move(tipOf(tool));
    }, () => { tipFrom = tipOf(tool); rotFrom = tool.group.rotation.z; hHyd?.out(); }, () => { h?.out(); tool.setEmber(0); }));
    if (onJar) out.push(liftJar(false), call(() => applyView('jar', vs.jar)));
    play(out);
  }
  function tipOf(tool) { tool.group.updateMatrixWorld(true); return localOf(tool, tool.tip); }

  function sparkBeats(a, r, vs) {
    const v = views[a.vessel];
    const d = props.discharger, lj = props.leyden;
    const out = [];
    if (!v || !d || !lj || !v.electrodes) { play(call(() => { showResult(r); syncAll(); })); return; }
    focus.copy(localOf(v, v.centreLocal));
    const knob = localOf(lj, lj.knob), post = localOf(v, v.electrodes[1].post);
    // The discharger's two knobs come down on the jar's knob and the globe's wire.
    const span = Math.hypot(post.x - knob.x, post.z - knob.z);
    const at = V((knob.x + post.x) / 2, (knob.y + post.y) / 2 + 0.058, (knob.z + post.z) / 2);
    out.push(beat(0.8, (k) => {
      d.group.visible = true;
      d.group.rotation.y = -Math.atan2(knob.z - post.z, knob.x - post.x);
      d.group.scale.set(Math.max(0.6, span / 0.156), 1, 1);
      d.group.position.lerpVectors(at.clone().add(V(0.05, 0.2, 0.12)), at, ease(k));
    }, () => onEvent('pose', 'reach')));
    out.push(beat(1.6, null, () => {
      const res = r.results;
      const boom = res.find(x => x.kind === 'explosion');
      air.spark(knob, post, { seconds: 0.18, width: 0.0012, index: 0 });
      air.spark(localOf(v, v.electrodes[0].tip), localOf(v, v.electrodes[1].tip), { seconds: 0.25, width: 0.0014, index: 1 });
      showResult(r);
      if (boom) {
        tween(0.08, null, null, () => {
          air.flash(localOf(v, v.centreLocal), boom.size === 'large' ? 0.45 : 0.3, 0xfff0d0);
          onEvent('shake', { size: boom.size });
          v.dewWant = 0.6;
          // Dew runs down and gathers as water at the bottom.
          tween(1.6, null, null, () => applyView(a.vessel, vs[a.vessel]));
        });
      }
    }));
    out.push(beat(0.7, (k) => { d.group.position.y += 0.002; }, null, () => { d.group.visible = false; }));
    play(out);
  }

  function currentBeats(a, r, vs) {
    const v = views[a.vessel];
    const out = [call(() => showResult(r))];
    if (!v) { play(out, call(() => syncAll())); return; }
    focus.copy(localOf(v, V(0, 0.05, 0)));
    if (v.cell) {
      const ems = [];
      out.push(beat(FIZZ_SECONDS, (k) => { for (const e of ems) e.rate = e.base * (k < 0.1 ? k / 0.1 : 1); }, () => {
        applyView(a.vessel, vs[a.vessel]);
        const wires = vs[a.vessel].wires ?? {};
        for (const s of ['-', '+']) {
          if (!wires[s]) continue;
          const tip = localOf(v, v.cell.wireTip(s));
          const e = bubbles.emitter({ at: tip, spread: 0.0012, top: () => localOf(v, V(0, v.cell.interfaceY(s), 0)).y, rate: 0, size: [0.0005, 0.0013], within: () => v.cell.phialR * 0.85, cx: tip.x, cz: tip.z, froth: 0.2 });
          e.base = 26 * (wires[s].ml / Math.max(wires['-']?.ml ?? 1, 1e-6));
          ems.push(e);
        }
        // The pile's leads touch the wires: a tiny spark as the circuit closes.
        if (props.pile) for (const s of ['-', '+']) { const b = localOf(v, v.cell.terminal(s)); air.spark(b.clone().add(V(0, 0.012, 0)), b, { seconds: 0.08, width: 0.0006, bend: 0.1 }); }
      }, () => { for (const e of ems) e.stop(); }));
    } else out.push(...reactionBeats(a.vessel, r, vs));
    play(out);
  }

  function weighBeats(a, r, vs) {
    const v = views[a.vessel], b = props.balance;
    const grams = r.results.find(x => x.kind === 'mass')?.grams ?? 0;
    if (!b) { play(call(() => showResult(r))); return; }
    focus.copy(localOf(b, V(0, 0.4, 0)));
    const movable = v && !v.trough && !v.jtube && !v.cell;
    const out = [];
    const pan = () => localOf(b, b.panPos('left'));
    let wasOnFurnace = false;
    if (movable) {
      out.push(call(() => { wasOnFurnace = v.onFurnace; }));
      let from = null;
      out.push(beat(0.9, (k) => { v.group.position.lerpVectors(from, pan(), ease(k)); v.group.position.y += Math.sin(k * Math.PI) * 0.1; }, () => { from = v.group.position.clone(); onEvent('pose', 'place'); }));
    }
    out.push(beat(3.4, () => { if (movable) v.group.position.copy(pan()); }, () => { b.weigh(grams); showResult(r); }));
    if (movable) {
      let from = null;
      out.push(beat(0.9, (k) => { const to = wasOnFurnace ? furnaceTop() : v.home; v.group.position.lerpVectors(from, to, ease(k)); v.group.position.y += Math.sin(k * Math.PI) * 0.1; }, () => { from = v.group.position.clone(); }, () => { b.clear(); }));
    }
    play(out);
  }

  function squeezeBeats(a, r, vs) {
    const v = views[a.vessel];
    focus.copy(v?.jtube ? V(-0.62, 0.9, 0.66) : mouthOf(a.vessel));
    const out = [call(() => showResult(r))];
    if (v?.jtube && a.kind === 'squeeze') {
      const top = localOf(v, v.jtube.pourAt);
      out.push(beat(0.2, null, () => stream.pour(top.clone().add(V(0.05, 0.15, 0)), top.clone().add(V(0, -0.06, 0)), { colour: 0xc5ccd6, seconds: 2.2 })));
    }
    out.push(beat(2.6, null, () => applyView(a.vessel, vs[a.vessel])));
    play(out);
  }

  function emptyBeats(a, r, vs) {
    const v = views[a.vessel];
    play(call(() => showResult(r)), beat(0.8, null, () => {
      if (v?.beads) v.beads.setNow(0);
      if (v?.fill) v.fill.material.opacity = 0;
      if (v?.pair) v.dewWant = 0;
      if (v) v.temp = 20;
      if (v?.heap) v.heap.setGlow(20);
      applyView(a.vessel, vs[a.vessel], { now: true });
      syncAll();
    }));
  }

  function apparatusBeats(a, r, vs) {
    const id = a.apparatus ?? (a.kind === 'prism' ? 'newton-prism' : a.kind === 'pump' ? 'boyle-air-pump' : null);
    if (id && apparatusShown !== id && DRAWN.has(id)) showApparatus(id, V(1.0, TOP, -0.05));
    const app = props.app?.id === id ? props.app : null;
    const res = r.results;
    const cue = res.find(x => x.cue)?.cue ?? r.events.find(e => e.cue)?.cue ?? null;
    const out = [];
    if (app) focus.copy(localOf(app, V(0, app.id === 'boyle-air-pump' ? PUMP_EYE : 0.25, 0)));
    if (a.kind === 'set') {
      out.push(call(() => { app?.set?.(a.control, a.option); showResult(r); }));
      if (app?.id === 'boyle-air-pump' && a.control === 'inside') out.push(call(() => app.set(a.option)));
      out.push(wait(0.6));
      play(out); return;
    }
    if (!app) { play(call(() => showResult(r))); return; }
    if (id === 'boyle-air-pump') {
      if (a.use === 'pump' || a.kind === 'pump' && a.use !== 'let-in') {
        // A candle in the receiver dims and goes out as the air is drawn off.
        out.push(beat(5.5, (k) => { app.candle?.(k < 0.55 ? 1 - k * 0.8 : Math.max(0, 0.56 - (k - 0.55) * 2.5)); },
          () => { onEvent('pose', 'crank'); app.pump(); showResult(r); }));
      } else {
        out.push(beat(2.5, null, () => { app.letIn(); air.smoke(localOf(app, app.stopcock), { colour: 0xdddddd, n: 6, rise: -0.02, spread: 0.01, size: 0.01, density: 0.12, life: 0.9 }); showResult(r); }));
      }
      play(out); return;
    }
    if (id === 'newton-prism' || id === 'wollaston-slit') {
      out.push(beat(3, null, () => { onEvent('dark', true); app.shine(cue === 'white' ? 'white' : 'band'); showResult(r); }));
      play(out); return;
    }
    if (/thermometer/.test(id)) { out.push(beat(3, null, () => { app.cue(cue, r.see); showResult(r); })); play(out); return; }
    if (id === 'leyden-experiment' || id === 'hauksbee-globe') {
      if (a.use === 'charge' || a.use === 'spin') out.push(beat(3.2, null, () => { app.turn(3, { glow: cue === 'purple-glow' ? 1 : 0.25 }); onEvent('pose', 'crank'); showResult(r); }));
      else if (a.use === 'touch') {
        const d = app.discharger;
        const knob = localOf(app, app.phialKnob);
        // The other hand (a brass discharger stands in for it) comes within an inch of the wire's knob.
        out.push(beat(0.8, (k) => { d.group.visible = true; d.group.position.lerpVectors(knob.clone().add(V(0.12, 0.2, 0.1)).sub(app.group.position), knob.clone().add(V(0.078, 0.084, 0)).sub(app.group.position), ease(k)); }));
        out.push(beat(1.5, null, () => {
          showResult(r);
          if (cue === 'shock') { air.spark(knob, knob.clone().add(V(0.0, 0.026, 0)), { seconds: 0.28, width: 0.003, bend: 0.5 }); air.flash(knob.clone().add(V(0, 0.013, 0)), 0.14, 0xc8d8ff); onEvent('flinch', { strength: 1 }); onEvent('shake', { size: 'small' }); }
        }, () => { d.group.visible = false; }));
      } else out.push(beat(2.5, null, () => { app.turn?.(2.5, { glow: cue === 'purple-glow' ? 1 : 0.2 }); if (cue === 'sparks') air.spark(localOf(app, V(0, 0.2, 0.09)), localOf(app, V(0.02, 0.24, 0.16)), { seconds: 0.15 }); showResult(r); }));
      play(out); return;
    }
    if (id === 'voltaic-pile') {
      out.push(beat(2.6, null, () => {
        showResult(r);
        const tips = app.tips();
        const strong = cue === 'arm-shock';
        for (let i = 0; i < (strong ? 4 : 2); i++) tween(0.3 + i * 0.45, null, null, () => { air.spark(localOf(app, tips[0]).add(V(0, 0.004, 0)), localOf(app, tips[0]).add(V(0.004, 0.012, 0)), { seconds: 0.08, width: strong ? 0.0009 : 0.0006, bend: 0.4 }); onEvent('flinch', { strength: strong ? 0.6 : 0.25 }); });
      }));
      play(out); return;
    }
    if (id === 'electromagnet-bench') { out.push(beat(2.2, null, () => { app.cue(cue); showResult(r); })); play(out); return; }
    play(call(() => showResult(r)));
  }

  // ── Picking with the mouse (or a tap).
  const pickables = () => {
    const list = [];
    root.traverse(o => { if (o.isMesh && (o.userData.pick || o.userData.state)) list.push(o); });
    return list;
  };
  function pickAt(cmd) {
    if (cmd.ray) raycaster.set(new THREE.Vector3().copy(cmd.ray.origin), new THREE.Vector3().copy(cmd.ray.direction).normalize());
    else raycaster.setFromCamera(new THREE.Vector2(cmd.x, cmd.y), camera);
    const hits = raycaster.intersectObjects(pickables(), false);
    for (const h of hits) {
      if (h.object.userData.state && shelves) { const id = shelves.pickId(h); if (id) return { kind: 'bottle', id }; }
      if (h.object.userData.pick) return h.object.userData.pick;
      let o = h.object;
      while (o && o !== root) { if (o === props.taper?.group || o === props.taper?.rest) return { kind: 'taper' }; if (o === props.splint?.group || o === props.splint?.rest) return { kind: 'splint' }; if (o === props.furnace?.group) return { kind: 'furnace' }; if (o === props.balance?.group) return { kind: 'balance' }; if (o === props.leyden?.group) return { kind: 'leyden' }; if (o === props.pile?.group) return { kind: 'pile' }; o = o.parent; }
    }
    return null;
  }
  function labelOf(p) {
    if (!p) return '';
    const data = state.world.data, bench = state.world.lab.bench;
    const warn = (id) => { const h = hazardOf(data, id); return h ? ` ⚠ ${h}` : ''; };
    if (p.kind === 'bottle') { const s = data.substances[p.id]; return displayName(data, p.id, bench.known.length ? bench.known : Object.keys(data.cards), stateAt(s, 20)) + warn(p.id); }
    if (p.kind === 'vessel') {
      const v = bench.vessels[p.name];
      const what = v.contents.length ? v.contents.map(c => `${fmtGrams(c.grams)} ${displayName(data, c.id, bench.known, stateAt(data.substances[c.id], v.temp))}${warn(c.id)}`).join(', ') : (p.name === 'jar' ? 'full of water' : 'empty');
      return `The ${NAMES[p.name]}: ${what}`;
    }
    if (p.kind === 'apparatus') { const s = data.apparatusSafety?.[p.id]?.safety; return (data.tools[p.id]?.name ?? p.id) + (s ? ` ⚠ ${s.replace(/^In real life:\s*/, '')}` : ''); }
    return { taper: 'A taper', splint: 'A wooden splint', furnace: 'The furnace', balance: 'The balance', leyden: 'A Leyden jar', pile: "Volta's pile" }[p.kind] ?? '';
  }

  // In a guided run, clicking the thing the next step is about does that step.
  function guidedClick(p) {
    const step = currentStep(state.world);
    if (!step || step.finished) return null;
    const want = step.actions[step.sub];
    const about = (a) => {
      if (!a) return false;
      if (p.kind === 'vessel') return a.vessel === p.name || a.from === p.name || (a.kind === 'collect' && p.name === 'jar');
      if (p.kind === 'apparatus') return a.apparatus === p.id || (a.kind === 'prism' && p.id === 'newton-prism') || (a.kind === 'pump' && p.id === 'boyle-air-pump');
      if (p.kind === 'furnace') return a.kind === 'heat' || a.kind === 'cool';
      if (p.kind === 'balance') return a.kind === 'weigh';
      if (p.kind === 'taper') return a.kind === 'test-flame';
      if (p.kind === 'splint') return a.kind === 'test-splint';
      if (p.kind === 'leyden') return a.kind === 'spark';
      if (p.kind === 'pile') return a.kind === 'electrolyse' || a.apparatus === 'voltaic-pile';
      return false;
    };
    if (about(want) && want.kind !== 'pour' && want.kind !== 'add') return act(want);
    if (about(want) && (want.kind === 'pour' || want.kind === 'add')) {
      const data = state.world.data;
      const r = { ok: false, why: `First take the ${displayName(data, want.substance, state.world.lab.bench.known, stateAt(data.substances[want.substance], 20))} from the shelf.` };
      panel?.result(r); return r;
    }
    // Something later in the experiment: ask the run why not.
    const rec = state.world.exp.record;
    for (const s of rec.steps) for (const a of stepActions(s)) if (about(a)) return act(a);
    const r = { ok: false, why: `That isn't needed for this step. Next: ${step.text.charAt(0).toLowerCase()}${step.text.slice(1)}` };
    panel?.result(r);
    return r;
  }

  function click(cmd) {
    const p = pickAt(cmd);
    if (!p) return { ok: false };
    const guided = !!state.world.exp;
    if (p.kind === 'bottle') {
      if (held?.id === p.id) { returnToShelf(); refreshPanel(); return { ok: true }; }
      if (guided) {
        const step = currentStep(state.world);
        const want = step?.actions?.[step.sub];
        const used = state.world.exp.record.steps.some(s => stepActions(s).some(a => a.substance === p.id));
        if (!used) { const r = { ok: false, why: "That isn't used in this experiment. Leave it on the shelf for the free lab." }; panel?.result(r); return r; }
        if (!(want && (want.kind === 'add' || want.kind === 'pour') && want.substance === p.id)) {
          // Picking up the right jar too early: the run says why.
          const later = state.world.exp.record.steps.flatMap(stepActions).find(a => a.substance === p.id);
          return act(later);
        }
      }
      if (held) returnToShelf();
      const r = takeFromShelf(p.id);
      if (!r.ok) panel?.result(r);
      refreshPanel();
      return r;
    }
    if (p.kind === 'vessel' && held) {
      const a = { kind: 'pour', vessel: p.name, substance: held.id, grams: measure };
      if (guided) {
        const step = currentStep(state.world), want = step?.actions?.[step.sub];
        if (want && (want.kind === 'add' || want.kind === 'pour') && want.substance === held.id && want.vessel === p.name) return act(want);
      }
      const r = act(a);
      if (!r.ok && !r.busy) returnToShelf();
      refreshPanel();
      return r;
    }
    if (guided) return guidedClick(p);
    // The free lab: choose the vessel or apparatus and offer what can be done to it.
    if (p.kind === 'vessel') { selected = p.name; refreshPanel(); return { ok: true, selected }; }
    if (p.kind === 'apparatus') { refreshPanel(p.id); return { ok: true }; }
    if (p.kind === 'furnace') { selected = Object.values(views).find(x => x.onFurnace)?.name ?? 'retort'; refreshPanel(); return { ok: true }; }
    if (p.kind === 'leyden') { selected = 'chamber'; refreshPanel(); return { ok: true }; }
    if (p.kind === 'pile') { selected = 'flask'; refreshPanel(); return { ok: true }; }
    return { ok: false };
  }

  function verbsFor(name) {
    const tools = toolsOn(), data = state.world.data;
    const has = (id) => tools.includes(id);
    const battery = tools.some(id => data.tools[id]?.battery);
    const a = (kind, extra = {}) => ({ type: 'act', action: { kind, vessel: name, ...extra } });
    const out = [];
    if (name !== 'jar' && has('furnace')) for (const t of [100, 300, 500, 900]) out.push({ label: `Heat to ${t} °C`, cmd: a('heat', { temp: t }) });
    if (has('ice-and-salt') && name !== 'jar') out.push({ label: 'Cool in ice and salt', cmd: a('cool', { temp: -15 }) });
    out.push({ label: 'A lighted taper', cmd: a('test-flame') }, { label: 'A glowing splint', cmd: a('test-splint') });
    if (name !== 'jar' && (has('water-trough') || has('mercury-trough'))) out.push({ label: 'Collect the gas', cmd: { type: 'act', action: { kind: 'collect', from: name, into: 'jar' } } });
    if (has('leyden-jar') && name === 'chamber') out.push({ label: 'Spark it', cmd: a('spark') });
    if (battery) out.push({ label: 'Pass a current', cmd: a('electrolyse') });
    if (has('balance')) out.push({ label: 'Weigh it', cmd: a('weigh') });
    if (name === 'chamber' && Object.values(data.tools).some(t => tools.includes(t.id) && t.maxAtm)) out.push({ label: 'Squeeze to 2 atm', cmd: a('squeeze', { atm: 2 }) }, { label: 'Let it spring back', cmd: a('release') });
    out.push({ label: name === 'jar' ? 'Refill with water' : 'Wash out', cmd: a('empty') });
    return out;
  }
  function refreshPanel(appId = null) {
    if (!panel || !state.world) return;
    const world = state.world;
    if (world.exp) {
      if (!panel.root.dataset.started) { panel.guided(world.exp.record, currentStep(world)); panel.root.dataset.started = '1'; }
      return;
    }
    if (!panel.root.dataset.started) {
      panel.free({ title: `Free lab · ${{ lab1660: 'the 1660s natural philosophers', lab1700: 'the 1700s chemists', lab1800: 'the early 1800s electricians' }[room] ?? room}`, intro: `Everything known by ${ROOM_YEARS[room]} is on the shelves. Mix, heat and test anything: the lab shows what was recorded, and says so when nobody had.` });
      panel.root.dataset.started = '1';
    }
    const data = world.data;
    const apps = toolsOn().filter(id => data.tools[id]?.controls || data.tools[id]?.uses).map(id => ({ id, label: shortTool(data.tools[id].name), on: id === (appId ?? state.appPanel) }));
    if (appId) state.appPanel = appId;
    const appT = state.appPanel ? data.tools[state.appPanel] : null;
    const appControls = appT ? { id: appT.id, controls: (appT.controls ?? []).filter(c => !c.hidden).map(c => ({ ...c, value: world.lab.bench.settings?.[appT.id]?.[c.id] ?? c.start })), uses: appT.uses ?? [] } : null;
    panel.vessel(selected ? NAMES[selected] : null, selected ? verbsFor(selected) : [], { measure, measures: held ? MEASURES : [], apparatus: apps, held: held ? labelOf({ kind: 'bottle', id: held.id }) : null, appControls });
    if (appId && DRAWN.has(appId) && apparatusShown !== appId) showApparatus(appId, V(1.0, TOP, -0.05));
  }
  const shortTool = (n) => { const s = n.split(/[:,(]/)[0].trim(); return s.length > 34 ? s.slice(0, 32) + '…' : s; };

  // ── Input.
  function handleInput(cmd = {}) {
    if (!state.ready) return { ok: false, why: 'The bench is still being set out.' };
    switch (cmd.type) {
      case 'click': return click(cmd);
      case 'hover': { const p = pickAt(cmd); const text = labelOf(p); if (cmd.px != null) panel?.tip(text, cmd.px, cmd.py); return { ok: true, label: text, target: p }; }
      case 'use': {
        if (!state.world.exp) return { ok: false };
        const step = currentStep(state.world);
        if (!step || step.finished) return { ok: false };
        return act(step.actions[step.sub]);
      }
      case 'act': { const r = act(cmd.action); refreshPanel(); return r; }
      case 'undo': {
        const r = undoAtBench(state.world, { busy: queue.length > 0 });
        if (r.busy) { panel?.result(r); return r; }
        resetVisuals();
        panel?.clear();
        if (state.world.exp) panel?.step(currentStep(state.world));
        refreshPanel();
        if (r.ok) onEvent('undo', r); // kept at once (bench-session: labWorkEvent)
        else panel?.result(r);
        return r;
      }
      case 'measure': measure = cmd.grams; refreshPanel(); return { ok: true };
      case 'release': if (held) returnToShelf(); selected = null; refreshPanel(); return { ok: true };
      case 'apparatus': refreshPanel(cmd.id); return { ok: true };
      case 'restart': {
        if (state.world.exp) { startExperiment(state.world, state.world.exp.id); panel.root.dataset.started = ''; resetVisuals(); refreshPanel(); }
        return { ok: true };
      }
      default: return { ok: false };
    }
  }

  // After an undo or a restart: everything jumps to the bench as it now is.
  function resetVisuals() {
    queue.length = 0; side.length = 0;
    bubbles?.clear();
    if (held) returnToShelf({ animate: false });
    for (const v of Object.values(views)) {
      if (!v.trough && !v.jtube && !v.cell) { v.group.position.copy(v.home); v.onFurnace = v.name === 'retort' && !!props.furnace; }
      v.beads?.setNow(0);
      v.dewWant = 0;
      if (v.pair) v.pair.dew.value = 0;
      v.temp = state.world.lab.bench.vessels[v.name]?.temp ?? 20;
      v.heap?.setGlow(v.temp);
    }
    if (views.jar && jarUp) { const t = views.jar.trough; t.placeJar(false); t.setLifted(false); jarUp = false; }
    if (pipe) { root.remove(pipe.group); pipe.dispose(); pipe = null; }
    props.app?.shine?.('off');
    onEvent('dark', false);
    syncAll(true);
  }

  // ── Every frame.
  function update(dt) {
    if (!state.ready) return;
    dt = Math.min(dt, 0.05);
    state.time += dt;
    const t = state.time;
    const wasBusy = queue.length > 0 || side.length > 0;
    step(queue, dt, true);
    step(side, dt, false);
    if (wasBusy && !queue.length && !side.length) refreshPanel();
    for (const v of Object.values(views)) {
      if (v.liquid && v.easeMl && v.mlWant != null && Math.abs((v.ml ?? 0) - v.mlWant) > 0.01) {
        v.ml += (v.mlWant - v.ml) * Math.min(1, dt * 0.8); v.liquid.setMl(v.ml);
      }
      v.liquid?.update(dt, t);
      v.heap?.update(dt, 0.45);
      v.beads?.update(dt);
      v.trough?.update(dt, t, v.rate ?? 400);
      v.cell?.update(dt, t);
      v.jtube?.update(dt);
      if (v.dewMesh) v.dewMesh.material.opacity = (v.pair?.dew.value ?? 0) * 0.55;
      if (v.pair) { const d = v.pair.dew; d.value += ((v.dewWant ?? 0) - d.value) * Math.min(1, dt * ((v.dewWant ?? 0) > d.value ? 2.5 : 0.25)); if (v.dewWant > 0 && d.value > v.dewWant * 0.95) v.dewWant *= 1 - dt * 0.05; }
    }
    props.furnace?.update(dt, t);
    // The fire's light, from just inside its door: it falls on the bench in front, not on the furnace.
    if (props.furnace && props.furnace.heat > 0.02) air.glowAt(localOf(props.furnace, props.furnace.door.add(V(0, 0, -0.025))), props.furnace.heat * 2.2, 0xff7a30);
    props.balance?.update(dt);
    props.app?.update?.(dt, t);
    props.pile?.update(dt, t);
    bubbles.update(dt, t);
    stream.update(dt, t);
    air.update(dt, t, camera);
    if (held && !side.length && !queue.length) { held.proxy.position.y += Math.sin(t * 2) * 0.00008; }
    panel?.busy(queue.length > 0);
  }

  function dispose() {
    state.disposed = true;
    panel?.dispose();
    if (pipe) pipe.dispose();
    for (const v of Object.values(views)) { v.liquid?.dispose(); v.heap?.dispose(); v.beads?.dispose(); v.trough?.dispose(); v.cell?.dispose(); v.jtube?.dispose(); v.model?.dispose(); v.dewMesh?.material.dispose(); }
    for (const p of Object.values(props)) p?.dispose?.();
    shelves?.dispose(); bubbles?.dispose(); air?.dispose(); stream?.dispose();
    disposeTree(root);
    scene.remove(root);
  }

  return {
    ready, update, handleInput, dispose, root,
    /** Where the work is, in the world (one vector, reused: copy it to keep it). */
    get focus() { return root.localToWorld(focusWorld.copy(focus)); },
    get lamps() { return lamps; },
    get busy() { return queue.length > 0; },
    get world() { return state.world; },
    /** For checks: the pools and views. */
    get debug() { return { bubbles, air, views, props, queue }; },
    get held() { return held?.id ?? null; },
    get step() { return state.world ? currentStep(state.world) : null; },
    /** Where the inventor stands to work here (world), facing the bench. */
    get stand() { return root.localToWorld(V(0, 0, 0.95)); },
  };
}
