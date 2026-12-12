// A guided build at a bench or in a yard: the parts on a shelf, the instruction panel, the ghost
// of where the next part goes, the machine drawn as it grows, then run. Mountable in any room.
//
//   createWorkbench({scene, renderer, camera, room, mode:'guided', inventionId, origin?,
//                    controlCamera?, panelParent?, onEvent?, resume?(world), worker?, avoid?})
//     -> { update(dt), handleInput(cmd), dispose(), ready: Promise, world, focus() }
//
// worker (default true): the inventor at work in the yard (scene/worker.js), keeping out of `avoid`
// (the yard's footprints, buildStage().yard.solids).
// origin: where the build's frame sits in the room (default: the room's middle). controlCamera
// (default true) lets the workbench frame the build and orbit; a host that drives its own camera
// passes false and reads focus().
//
// handleInput(cmd), cmd.type:
//   'pointer' {x, y}        the mouse or finger over the canvas, in normalised device coordinates
//   'click'   {x, y}        pick up the glowing part, put it on its ghost, or work it
//   'drag'    {dx, dy}      look round the build (pixels)
//   'zoom'    {delta}       come closer (negative) or stand back
//   'undo' | 'skip' | 'run' | 'stop' | 'act'      the panel's buttons
//   'key'     {key}         U undo, R run, Space act, Escape put the part back
//
// buildStage(roomId, inv?, {origin, quality, dress}) -> {group, light, update(t), dispose}: a floor in
// the room's own materials, cut where the build goes below it (the pit, the river, the well, the
// mine shaft), with the room's walls round it and its light, dressed as the real place round the
// build (render/yard.js: the hearth corner, the riverbank, the building site, the engine house).
import * as THREE from 'three';
import { loadContent } from '../core/content.js';
import { ROOMS } from '../core/rooms.js';
import {
  startGuide, guideAttempt, guideRun, undo, skipStep, currentStep, guideGhost, canSkip, itemOf, yardTick, yardSpeed, YARD_SPEED as SPEED,
} from '../core/guide.js';
import * as PR from '../core/process.js';
import { createMachineView } from '../render/machine.js';
import { createInstructions } from '../ui/instructions.js';
import { loadParts } from '../art/parts.js';
import { createBuilder } from '../render/kit.js';
import { surfaceMaterial } from '../render/surfaces.js';
import { familyMaterial, liquidMaterial } from '../art/materials.js';
import { yardPlan, dressYard } from '../render/yard.js';
import { createWorker } from './worker.js';

// What the panel's button says for a step that works a part in place.
const ACT_LABEL = {
  'leather-left': 'Work the bellows', 'hopper': 'Fill the hopper with grain', race: 'Open the race', treads: 'Tread the cleats',
  'haul-ropes': 'Haul!', bucket: 'Dip the bucket', regulator: 'Work the regulator', 'valve-chest': 'Work the valves', boiler: 'Fill the boiler',
  piston: 'Pour water on the piston', crucible: 'Pour', 'water-jar': 'Wet the sand', 'cubit-rod': 'Measure up the wall', scale: 'Read the river through the summer',
  'mould-b': 'Open the mould', axe: 'Work the axe', treadwheel: 'Walk the wheel',
};

export function createWorkbench(opts) {
  const { scene, camera, room, inventionId, controlCamera = true, panelParent, onEvent } = opts;
  const R = ROOMS[room];
  const origin = opts.origin ?? (R ? { x: (R.size.x0 + R.size.x1) / 2, y: 0, z: (R.size.z0 + R.size.z1) / 2 } : { x: 0, y: 0, z: 0 });
  const world = { onGuideEvent: null };
  let view = null, worker = null, panel = null, shelf = null, held = null, disposed = false, time = 0, lastRes = null, resumed = null;
  // The yard's clock (core/guide.js yardTick): clock.season is set while the Nile is read through a flood.
  const clock = { season: null };
  const raycaster = new THREE.Raycaster();
  // Scratch for the frame's camera and the shelf (nothing made new each frame).
  const tmp = { c: new THREE.Vector3(), g: new THREE.Vector3(), box: new THREE.Box3(), size: new THREE.Vector3(), ndc: new THREE.Vector2() };
  const cam = { yaw: 0.35, pitch: 0.26, dist: 6, zoom: 1, target: new THREE.Vector3(), want: new THREE.Vector3(), userTurned: false };

  const ready = (async () => {
    const content = await loadContent();
    try { await loadParts(); } catch { /* stand-ins */ }
    if (disposed) return;
    world.content = content;
    startGuide(world, inventionId, content);
    // Work kept from before (core/bench-save.js resumeGuide) is put back before the machine is drawn.
    if (opts.resume) resumed = opts.resume(world);
    world.onGuideEvent = (e) => { onGuideEvent(e); onEvent?.(e); };
    view = createMachineView(world, { origin });
    scene.add(view.group);
    // The inventor at work in the yard, out of the camera's way (scene/worker.js).
    if (opts.worker !== false) {
      const b = R ? { x0: R.size.x0 - origin.x, x1: R.size.x1 - origin.x, z0: R.size.z0 - origin.z, z1: R.size.z1 - origin.z } : null;
      worker = createWorker({ world, view, camera, origin, holes: holesFor(world.guide.inv), bounds: b, avoid: opts.avoid ?? [] });
      view.group.add(worker.object3D);
    }
    shelf = buildShelf(world, view);
    view.group.add(shelf.group);
    layoutShelf();
    panel = createInstructions({ parent: panelParent ?? document.body, onCommand: (c) => handleInput(c), touch: !!opts.touch });
    panel.simplifies(world.guide.inv.notes ?? []);
    frameBuild(true);
    refresh();
    if (resumed?.ok) panel.say(world.guide.ready ? 'As you left it: every step done. Run it!' : `As you left it, at step ${world.guide.step + 1} of ${world.guide.inv.steps.length}.`, 'info', 6000);
    else if (resumed?.reset) panel.say(resumed.why, 'info', 9000);
    else panel.say(`${world.guide.inv.name}. ${world.guide.inv.card?.why || ''}`, 'info', 9000);
  })();

  // ── The shelf: the parts not yet used, small ones at their size, big ones as models to scale ──
  function layoutShelf() {
    const waiting = world.items.filter((i) => !i.placed && !i.hidden);
    shelf.group.visible = waiting.length > 0; // the table is cleared away once every part is used
    const slots = shelf.slots(waiting.length);
    waiting.forEach((it, i) => {
      const def = world.defs[it.defId];
      // How big the model really is (a rope's coil is drawn laid out at its length).
      const v = view?.views.get(it.id);
      if (v && it.modelBig == null) {
        v.holder.updateMatrixWorld(true);
        const sz = tmp.box.setFromObject(v.inner).getSize(tmp.size);
        it.modelBig = Math.max(sz.x, sz.y, sz.z) / (v.holder.scale.x || 1);
      }
      const s = def.size, big = Math.max(s.x, s.y, s.z, it.modelBig ?? 0);
      it.shelfScale = Math.min(1, shelf.cell / big);
      const q = shelfQuat(def);
      const h = halfHeight(s, q) * it.shelfScale;
      it.pos = { x: slots[i].x, y: slots[i].y + h + 0.005, z: slots[i].z };
      it.quat = q;
    });
  }

  let shelfShown = null;
  function refresh() {
    if (!view) return;
    layoutShelf();
    if (shelfShown !== shelf.group.visible) { shelfShown = shelf.group.visible; frameBuild(); }
    view.sync();
    const g = guideGhost(world);
    view.setGhost(held || (g && g.kind !== 'place') ? g : g);
    view.setHighlight(g ? g.ref : null);
    view.setHeld(held);
    panel.render(panelState(g));
  }

  function panelState(g) {
    const gd = world.guide, inv = gd.inv, p = gd.proc;
    const st = currentStep(world);
    const s = { name: inv.name, step: gd.step, total: inv.steps.length, text: st?.text, ready: gd.ready, result: lastRes, playing: view?.playing, joint: st?.needs.joint };
    if (g) {
      s.part = g.name;
      s.act = g.kind === 'act';
      s.move = g.kind === 'move';
      s.held = held ? itemOf(world, held)?.name : null;
      s.canSkip = canSkip(world).ok;
      s.actLabel = ACT_LABEL[g.ref] || null;
      s.heatStep = st.needs.joint === 'heat-to';
      if (g.ref === 'axe') s.actLabel = st.needs.joinTo === 'hammer' ? 'Hammer the edge cold' : 'Grind it sharp';
      if (g.ref === 'regulator' && st.check?.blowThrough) s.actLabel = 'Blow through';
      if (g.ref === 'valve-chest' && st.check?.blowThrough) s.actLabel = 'Blow through';
    }
    if (p.hearth && (st?.needs.joint === 'heat-to' || p.bellows)) {
      const want = st?.needs.joint === 'heat-to' ? st.check?.temp_C?.min ?? null : null;
      s.heat = { label: 'The bed in front of the nozzle', T: p.hearth.T, colour: PR.glowColour(p.hearth.T), want, note: p.hearth.blast_Lps > 0 ? `${Math.round(p.hearth.blast_Lps)} L of air a second` : 'no blast' };
      if (p.casting?.crucible.inHearth) { s.heat.second = p.casting.crucible.T; s.heat.note = `crucible ${Math.round(p.casting.crucible.T)} °C, copper ${Math.round(p.casting.crucible.melted * 100)}% melted`; }
      // Lifted out with the withies: it cools in the air while it waits for the pour (real time).
      if (p.casting && !p.casting.crucible.inHearth && st?.needs.joint === 'pour') {
        const fill = PR.BRONZE.liquidus_C + PR.BRONZE.streamLoss_C, T = p.casting.crucible.T;
        s.heat = { label: 'The crucible, out of the fire', T, colour: PR.glowColour(T), want: fill, note: T >= fill ? 'cooling: pour now' : T > PR.BRONZE.solidus_C ? 'too cool to fill the mould' : 'frozen: U to put it back in the fire' };
      }
      if (p.casting?.metal && !p.casting.axe) s.heat = { label: 'The bronze in the mould', T: p.casting.metal.T, colour: PR.glowColour(p.casting.metal.T), want: null, note: `solid below ${PR.BRONZE.solidus_C} °C` };
      const k = yardSpeed(world);
      if (k > 1) s.speed = st?.needs.joint === 'heat-to' ? `Time runs ${k} times faster here.` : `The melt heats on in the fire: time runs ${k} times faster here.`;
    }
    if (p.boiler && p.boiler.water) s.boiler = { T: p.boiler.T, gauge_psi: p.boiler.gauge_psi, note: st?.needs.joint === 'heat-to' ? `Raising steam, ${SPEED.boiler} times faster` : '' };
    if (p.nile && (clock.season || gd.step >= 5)) {
      const r = PR.readGauge(p.nile.well_m);
      s.nile = { date: dayName(p.nile.day), reading: `${r.cubits} cubits ${r.palms} palms`, meaning: p.nile.high_m > 0.1 ? `highest: ${PR.readGauge(p.nile.high_m).cubits} cubits, "${PR.readGauge(p.nile.high_m).meaning}"` : '', note: clock.season ? `A day every ${(1 / SPEED.nile).toFixed(2)} s` : '' };
    }
    if (lastRes?.times?.label && view?.playing) s.speed = lastRes.times.label;
    return s;
  }

  // ── The guide's events ───────────────────────────────────────────────────────────────────────
  function onGuideEvent(e) {
    worker?.say(e);
    if (!panel) return;
    if (e.type === 'wrong') panel.say(e.why, 'wrong', 9000);
    if (e.type === 'stepDone') panel.say(e.last ? 'That is the last step. Run it!' : 'Good.', 'good', e.last ? 0 : 1600);
    if (e.type === 'skipped') panel.say('Left out. The run will show what that does.', 'info');
    if (e.type === 'undo') panel.say('Taken back.', 'info', 1800);
    if (e.type === 'cold') panel.say(`${e.why} It will not fill the hollow: the run will show what that does. U takes the pour back.`, 'wrong', 9000);
  }

  // ── Input ────────────────────────────────────────────────────────────────────────────────────
  function pickAt(x, y) {
    raycaster.setFromCamera(tmp.ndc.set(x, y), camera);
    return view?.pick(raycaster) ?? null;
  }
  function handleInput(cmd) {
    if (!view || !cmd) return;
    const g = guideGhost(world);
    switch (cmd.type) {
      case 'pointer': {
        const hit = pickAt(cmd.x, cmd.y);
        document.body.style.cursor = hit && (hit.ghost || hit.ref === g?.ref || (!itemOf(world, hit.ref)?.placed)) ? 'pointer' : '';
        return;
      }
      case 'click': {
        let hit = pickAt(cmd.x, cmd.y);
        // Holding the part the step wants, a click just beside its ghost (a rope is thin) puts it there.
        if (held && g && held === g.ref && !hit?.ghost && nearBox(view?.ghostBox?.(), cmd.x, cmd.y)) hit = { ref: g.ref, ghost: true };
        // Holding nothing, a click on or just beside the glowing part picks it up (a coil of rope is thin).
        if (!held && g && g.kind !== 'act' && (!hit || (hit.ref !== g.ref && !hit.ghost && itemOf(world, hit.ref)?.placed))) {
          const v = view?.views.get(g.ref);
          if (v?.holder.visible && nearBox(new THREE.Box3().setFromObject(v.holder), cmd.x, cmd.y)) hit = { ref: g.ref };
        }
        return click(hit, g);
      }
      case 'drag': cam.yaw -= cmd.dx * 0.005; cam.pitch = Math.max(-0.1, Math.min(1.25, cam.pitch + cmd.dy * 0.004)); cam.userTurned = true; return;
      case 'zoom': cam.zoom = Math.max(0.25, Math.min(3, cam.zoom * Math.exp(cmd.delta * 0.0012))); return;
      case 'undo': return doUndo();
      case 'skip': { const r = skipStep(world); held = null; if (r.ok) { lastRes = null; panel.result(null); } refresh(); return; }
      case 'run': return doRun();
      case 'stop': view.stop(); refresh(); return;
      case 'act': return act(g);
      case 'pump': return;
      case 'key': {
        const k = String(cmd.key).toLowerCase();
        if (k === 'u') doUndo();
        else if (k === 'r' && world.guide.ready) doRun();
        else if (k === ' ' && g?.kind === 'act') act(g);
        else if (k === 'escape') { held = null; refresh(); }
        return;
      }
      default:
    }
  }

  /** Whether a point (device coordinates) is on or within about 30 px of a box as drawn. */
  function nearBox(b, x, y) {
    if (!b || b.isEmpty()) return false;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const W = innerWidth / 2, H = innerHeight / 2, m = 30;
    return x * W > x0 * W - m && x * W < x1 * W + m && y * H > y0 * H - m && y * H < y1 * H + m;
  }

  function click(hit, g) {
    if (!g) { if (world.guide.ready && !view.playing) doRun(); return; }
    if (held) {
      // Put it down: on its ghost, on another part, or back on the shelf.
      const from = poseOf(held);
      let target;
      if (hit?.ghost) target = { kind: 'ghost' };
      else if (hit && hit.ref !== held && itemOf(world, hit.ref)?.placed) target = { kind: 'part', id: hit.ref };
      else if (hit && hit.ref === held) { held = null; refresh(); return; }
      else target = { kind: 'anchor', id: 'ground' };
      const ref = held;
      const r = guideAttempt(world, ref, target);
      held = null;
      if (r.ok) {
        lastRes = null; panel.result(null);
        const it = itemOf(world, g.ref);
        refresh();
        view.flyIn(it.id, from);
        cam.userTurned = false;
      } else refresh();
      return;
    }
    if (!hit) return;
    const it = itemOf(world, hit.ref);
    if (!it) return;
    if (g.kind === 'act' && (hit.ref === g.ref || hit.ghost)) return act(g);
    if (!it.placed || (g.kind === 'move' && hit.ref === g.ref)) {
      held = it.id;
      panel.say(`${it.name}: now click where it goes.`, 'info', 2500);
      refresh();
      return;
    }
    panel.say(`That is the ${it.name.toLowerCase()}, already in place.`, 'info', 2200);
  }

  function act(g) {
    if (!g) return;
    const st = currentStep(world);
    if (st.needs.joint === 'heat-to') { panel.say('Wait: the heat is coming.', 'info', 2200); return; }
    if (st.needs.part === 'scale' && st.needs.joint === 'operate' && world.guide.proc.nile) {
      // Read the river day by day through a whole flood season, then the step is done.
      clock.season = { days: 0 };
      panel.say('Down the stair each morning to read the water…', 'info', 4000);
      return;
    }
    const r = guideAttempt(world, g.ref, { kind: 'act' });
    if (r.ok) { lastRes = null; panel.result(null); }
    refresh();
  }

  function doUndo() {
    const r = undo(world);
    held = null; clock.season = null;
    if (r.ok) { lastRes = null; panel.result(null); view.stop(); view.showFailure(null); }
    else panel.say(r.why, 'info', 2000);
    refresh();
  }

  function doRun() {
    if (!world.guide.ready) { panel.say(`Finish the steps first: ${world.guide.inv.steps.length - world.guide.step} to go.`, 'wrong'); return; }
    const res = guideRun(world);
    lastRes = res;
    panel.result(res);
    view.play(res);
    cam.userTurned = false;
    refresh();
  }

  function poseOf(ref) {
    const v = view.views.get(ref);
    return { pos: { x: v.holder.position.x, y: v.holder.position.y, z: v.holder.position.z }, quat: { x: v.holder.quaternion.x, y: v.holder.quaternion.y, z: v.holder.quaternion.z, w: v.holder.quaternion.w }, scale: v.holder.scale.x };
  }

  // ── The camera ───────────────────────────────────────────────────────────────────────────────
  let buildBox = null;
  function frameBuild(snap = false) {
    // The whole build as laid out, and the shelf.
    const b = new THREE.Box3();
    for (const p of world.guide.inv.parts) {
      const s = p.mech.size, big = Math.min(6, Math.max(s.x, s.y, s.z) / 2);
      if (p.ref === 'pump-rods') { b.expandByPoint(new THREE.Vector3(p.pose.pos.x, 0, p.pose.pos.z)); continue; }
      b.expandByPoint(new THREE.Vector3(p.pose.pos.x - big, p.pose.pos.y - big * 0.3, p.pose.pos.z - big));
      b.expandByPoint(new THREE.Vector3(p.pose.pos.x + big, p.pose.pos.y + big * 0.6, p.pose.pos.z + big));
    }
    b.min.y = Math.max(b.min.y, -2.5);
    if (shelf.group.visible) b.expandByObject(shelf.group);
    buildBox = b;
    const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    // Far enough that the whole build fits the view, with a little room round it.
    const r = 0.5 * Math.hypot(size.x, size.y, size.z * 0.6);
    // (never so close that the inventor working there fills the view)
    cam.dist = Math.max(worker ? 2.6 : 1.4, (r / Math.tan((camera.fov * Math.PI) / 360)) * 1.1);
    // Small work (a hearth, a mould) is looked down into; a big machine is seen more from the side.
    if (!cam.userTurned) cam.pitch = r < 1.8 ? 0.62 : r < 4 ? 0.36 : 0.24;
    // Look from the side the river is on, so the water the machine works is in view.
    const wetLeft = holesFor(world.guide.inv).some((h) => h.depth > 1 && h.x1 < 0);
    if (!cam.userTurned) cam.yaw = wetLeft ? -0.5 : 0.35;
    // A well is looked down into from the bank.
    if (world.guide.inv.build?.water?.kind === 'well') { cam.pitch = 1.0; cam.yaw = 0.05; cam.dist *= 0.62; }
    cam.want.copy(c).add(new THREE.Vector3(origin.x, origin.y, origin.z));
    if (snap) cam.target.copy(cam.want);
  }
  function aim(dt) {
    const g = guideGhost(world);
    const c = buildBox.getCenter(tmp.c);
    c.x += origin.x; c.y += origin.y; c.z += origin.z;
    if (g && !view.playing) {
      const gp = tmp.g.set(g.pos.x + origin.x, g.pos.y + origin.y, g.pos.z + origin.z);
      // Lean towards where the work is, keeping the build in view.
      cam.want.copy(c).lerp(gp, 0.45);
    } else cam.want.copy(c);
    const k = 1 - Math.exp(-dt * 2.2);
    cam.target.lerp(cam.want, k);
    const d = cam.dist * cam.zoom;
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * d, cam.target.y + Math.sin(cam.pitch) * d, cam.target.z + Math.cos(cam.yaw) * cp * d);
    // Stay inside the room (under its roof), looking in.
    if (R) {
      const m = 0.35, { x0, x1, z0, z1, height } = R.size;
      camera.position.x = Math.max(x0 + m, Math.min(x1 - m, camera.position.x));
      camera.position.z = Math.max(z0 + m, Math.min(z1 - m, camera.position.z));
      if (!R.sky) camera.position.y = Math.min(height - 0.6, camera.position.y);
    }
    camera.lookAt(cam.target);
    // Keep the work clear of the panel: shift the view right by half the panel's width.
    const W = innerWidth, H = innerHeight, pw = panel?.el?.getBoundingClientRect().right ?? 0;
    const shift = pw > 0 && pw < W * 0.6 ? pw * 0.5 : 0;
    if (Math.abs((camera.view?.offsetX ?? 0) + shift) > 1 || camera.view?.fullWidth !== W) camera.setViewOffset(W, H, -shift, 0, W, H);
  }

  function update(dt) {
    if (!view) return;
    time += dt;
    // The process runs on (faster than life while a step waits on it): core/guide.js yardTick.
    const p = world.guide.proc;
    if (clock.season || p.hearth || p.boiler) {
      const { advanced } = yardTick(world, dt, clock);
      if (advanced) refresh();
      else if (clock.season || (time * 4) % 1 < dt * 4) { if (clock.season) view.sync(); panel.render(panelState(guideGhost(world))); }
    }
    view.update(dt, time);
    if (controlCamera && buildBox) aim(dt);
    worker?.update(dt, { ghost: guideGhost(world), held, step: currentStep(world), playing: view.playing, frame: view.frame });
  }

  function dispose() {
    disposed = true;
    if (controlCamera) camera.clearViewOffset();
    worker?.dispose();
    view?.dispose();
    shelf?.dispose();
    panel?.dispose();
    document.body.style.cursor = '';
  }

  return {
    update, handleInput, dispose, ready, world,
    get view() { return view; },
    get panel() { return panel; },
    /** The part in the inventor's hands (its ref), or null. */
    get held() { return held; },
    /** The inventor working in the yard (scene/worker.js), or null. */
    get worker() { return worker; },
    /** The machine's frame playing now (its bodies and ropes), or null. */
    get frame() { return view?.frame ?? null; },
    focus: () => ({ target: cam.target.clone(), distance: cam.dist * cam.zoom }),
    /** For checking: where a part (or the ghost) is on screen, in device coordinates. */
    screenOf(ref, ghost = false) {
      const g = guideGhost(world);
      const it = itemOf(world, ref);
      const p = ghost ? g.pos : it.pos;
      const v = new THREE.Vector3(p.x + origin.x, p.y + origin.y, p.z + origin.z).project(camera);
      return { x: v.x, y: v.y };
    },
  };
}

// Shelf poses: long things lie along x, flat things flat.
function shelfQuat(def) { return { x: 0, y: 0, z: 0, w: 1 }; void def; }
function halfHeight(s, q) { void q; return s.y / 2; }

function dayName(day) {
  const d = ((Math.floor(day) % 365) + 365) % 365;
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const L = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let m = 0, r = d;
  while (r >= L[m]) { r -= L[m]; m++; }
  return `${r + 1} ${M[m]}`;
}

// ── The shelf: a trestle table in front of the build ───────────────────────────────────────────
/**
 * Where the trestle table stands, in the build's frame: {cx, cz, D (across x), W (along z), top,
 * side, cell, perRow}. Beside the build on its dry side (away from the river or the well), running
 * front to back, so it never stands between the camera and the work. (The yard keeps it clear.)
 */
export function shelfPlace(inv) {
  let maxZ = -Infinity, minX = Infinity, maxX = -Infinity, big = 0;
  for (const p of inv.parts) {
    if (p.ref === 'pump-rods' || p.ref === 'stair' || p.ref === 'wall') continue;
    const s = p.mech.size;
    maxZ = Math.max(maxZ, p.pose.pos.z + Math.min(s.z, 6) / 2);
    minX = Math.min(minX, p.pose.pos.x); maxX = Math.max(maxX, p.pose.pos.x);
    big = Math.max(big, Math.min(s.x, 8));
  }
  const n = inv.parts.length;
  const scaleK = big > 3 ? 1.6 : 1;
  const cell = 0.42 * scaleK;
  const perRow = Math.min(n, big > 3 ? 9 : 7);
  const rows = Math.ceil(n / perRow);
  const W = perRow * cell + 0.3, D = rows * cell * 0.9 + 0.25, top = 0.86;
  let minZ = Infinity;
  for (const p of inv.parts) if (!['pump-rods', 'stair', 'wall'].includes(p.ref)) minZ = Math.min(minZ, p.pose.pos.z - Math.min(p.mech.size.z, 6) / 2);
  const wet = holesFor(inv).filter((h) => h.depth > 1);
  const leftWet = wet.some((h) => h.x0 < minX), rightWet = wet.some((h) => h.x1 > maxX);
  let span = 0;
  for (const p of inv.parts) if (!['pump-rods', 'stair', 'wall'].includes(p.ref)) span = Math.max(span, Math.abs(p.pose.pos.x - (minX + maxX) / 2) + Math.min(p.mech.size.x, 7) / 2);
  const side = leftWet && !rightWet ? 1 : -1;
  let cx = (minX + maxX) / 2 + side * (span + 0.9 + D / 2);
  for (const h of wet) if (cx + D / 2 > h.x0 && cx - D / 2 < h.x1) cx = side > 0 ? Math.max(cx, h.x1 + D / 2 + 0.4) : Math.min(cx, h.x0 - D / 2 - 0.4);
  const cz = Math.max(minZ + W / 2, Math.min(maxZ - W / 2 + 1.5, (minZ + maxZ) / 2 + 0.8));
  return { cx, cz, D, W, top, side, cell, perRow };
}

function buildShelf(world, view) {
  const { cx, cz, D, W, top, side, cell, perRow } = shelfPlace(world.guide.inv);
  const b = createBuilder({ timber: surfaceMaterial('timber', {}, 'timber-shelf') });
  b.box('timber', D, 0.06, W, cx, top - 0.06, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('timber', 0.07, top - 0.06, 0.07, cx + sx * (D / 2 - 0.1), 0, cz + sz * (W / 2 - 0.12));
  b.box('timber', 0.05, 0.05, W - 0.2, cx, 0.25, cz);
  const group = b.build('shelf');
  group.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  void view;
  return {
    group, cell,
    slots(k) {
      const out = [];
      for (let i = 0; i < k; i++) {
        const r = Math.floor(i / perRow), c = i % perRow;
        out.push({ x: cx - side * (D / 2 - 0.12 - cell * 0.9 * (r + 0.5)), y: top, z: cz + W / 2 - 0.15 - cell * (c + 0.5) });
      }
      return out;
    },
    dispose() { group.traverse((o) => { o.geometry?.dispose(); if (o.isMesh) for (const m of [].concat(o.material)) m.dispose(); }); group.removeFromParent(); },
  };
}

// ── The stage for the check page ───────────────────────────────────────────────────────────────

/** Where each build goes below the floor: rectangles in the build's frame, with how deep and what is in them. */
export function holesFor(inv) {
  const id = inv?.id, w = inv?.build?.water;
  if (!id) return [];
  if (id === 'pot-bellows-hearth' || id === 'bronze-axe-casting') return [{ x0: -0.3, x1: 0.3, z0: -0.3, z1: 0.3, depth: 0.26, lining: 'earth' }];
  if (id === 'shaduf') return [{ x0: 2.5, x1: 9, z0: -6, z1: 6, depth: 3.2, water: w.y, lining: 'mud', open: 'x1' }];
  if (id === 'archimedes-screw') return [{ x0: -9, x1: -1.3, z0: -6, z1: 6, depth: 2, water: w.y, lining: 'stone', open: 'x0' }];
  if (id === 'nilometer') return [{ x0: -5.4, x1: 8.5, z0: -1.4, z1: 0.65, depth: 9.2, water: null, lining: 'stone' }];
  if (id === 'vitruvian-water-mill') return [{ x0: -0.85, x1: -0.35, z0: -6, z1: 6, depth: 0.35, water: 0.12 - 0.12, lining: 'stone' }];
  if (id.includes('engine')) return [{ x0: 3.0, x1: 4.0, z0: -0.5, z1: 0.5, depth: 6, water: null, lining: 'brick' }];
  return [];
}

// A river's surface: dark, silty and glossy, with a slow ripple in its normals.
let riverMat = null;
function riverMaterial() {
  if (riverMat) return riverMat;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const img = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const a = Math.sin((i / 256) * Math.PI * 6 + Math.sin((j / 256) * Math.PI * 4) * 1.4), b = Math.sin((j / 256) * Math.PI * 10 + Math.cos((i / 256) * Math.PI * 2) * 2);
    const k = (j * 256 + i) * 4;
    img.data[k] = 128 + 22 * a; img.data[k + 1] = 128 + 22 * b; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const n = new THREE.CanvasTexture(c);
  n.wrapS = n.wrapT = THREE.RepeatWrapping;
  n.repeat.set(3, 3);
  riverMat = new THREE.MeshPhysicalMaterial({ color: 0x4a4330, roughness: 0.07, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3 });
  riverMat.name = 'stage-river';
  return riverMat;
}

export function buildStage(roomId, inv, { origin, quality = 'high', dress = true } = {}) {
  const room = ROOMS[roomId];
  const group = new THREE.Group();
  group.name = 'stage';
  const S = room.surfaces;
  const tints = { mud: room.id === 'nile' ? 0xf0d8b0 : 0x9a8070, stone: 0xf4ead4, flags: room.id === 'steam' ? 0x9a948c : 0xd8ccb8 };
  const mats = {};
  for (const k of new Set([S.floor, S.wall, S.roof, 'stone', 'brick', 'mud', 'timber'].filter(Boolean))) mats[k] = surfaceMaterial(k, tints[k] ? { color: tints[k] } : {}, `${k}-stage-${room.id}`);
  const b = createBuilder(mats);
  const { x0, x1, z0, z1 } = room.size, H = room.size.height;
  const o = origin ?? { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  // What the yard's dressing takes over: a riverbank for the hole, the sky east of the bob wall.
  const plan = dress ? yardPlan(roomId, inv) : { bank: null, open: null, waters: false, lamps: (l) => l };
  const holes = holesFor(inv).map((h) => ({ ...h, x0: h.x0 + o.x, x1: h.x1 + o.x, z0: h.z0 + o.z, z1: h.z1 + o.z, water: h.water != null ? h.water : null }));
  // A bank runs on up and down the river past the yard's ends.
  if (plan.bank) for (const h of holes) if (h.open === 'x1') { h.bank = true; h.z0 = z0 - 80; h.z1 = z1 + 80; }
  // The floor, cut into rectangles round the holes.
  const xs = [x0 - 0.5, x1 + 0.5, ...holes.flatMap((h) => [Math.max(x0 - 0.5, h.x0), Math.min(x1 + 0.5, h.x1)])].sort((a, c) => a - c);
  const zs = [z0 - 0.5, z1 + 0.5, ...holes.flatMap((h) => [Math.max(z0 - 0.5, h.z0), Math.min(z1 + 0.5, h.z1)])].sort((a, c) => a - c);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
    if (bx - ax < 1e-3 || bz - az < 1e-3) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (holes.some((h) => mx > h.x0 && mx < h.x1 && mz > h.z0 && mz < h.z1)) continue;
    b.box(S.floor, bx - ax, 0.3, bz - az, mx, -0.3, mz);
  }
  // Each hole's lining, bed and water (a riverbank and running water are the yard's).
  const waters = [];
  for (const h of holes) {
    if (h.bank) continue;
    const lin = mats[h.lining] ? h.lining : S.wall;
    const hx0 = Math.max(x0 - 0.5, h.x0), hx1 = Math.min(x1 + 0.5, h.x1), hz0 = Math.max(z0 - 0.5, h.z0), hz1 = Math.min(z1 + 0.5, h.z1);
    const w = hx1 - hx0, d = hz1 - hz0, t = 0.25;
    if (h.open !== 'x0') b.box(lin, t, h.depth, d, hx0 - t / 2, -h.depth, (hz0 + hz1) / 2);
    if (h.open !== 'x1') b.box(lin, t, h.depth, d, hx1 + t / 2, -h.depth, (hz0 + hz1) / 2);
    b.box(lin, w, h.depth, t, (hx0 + hx1) / 2, -h.depth, hz0 - t / 2);
    b.box(lin, w, h.depth, t, (hx0 + hx1) / 2, -h.depth, hz1 + t / 2);
    b.box(lin, w, 0.2, d, (hx0 + hx1) / 2, -h.depth - 0.2, (hz0 + hz1) / 2);
    if (!plan.waters && h.water != null && h.water > -h.depth) waters.push({ x: (hx0 + hx1) / 2, z: (hz0 + hz1) / 2, w, d, y: h.water });
  }
  // The mill house's upper floor, on posts, that the stones stand on (the research gives no frame).
  if (inv?.id === 'vitruvian-water-mill') {
    const bed = inv.parts.find((p) => p.ref === 'bedstone').pose.pos;
    const x = bed.x + o.x, z = bed.z + o.z, y = bed.y - 0.1;
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) b.box('timber', dx ? 0.45 : 1.6, 0.08, dz ? 0.45 : 1.6, x + dx * 0.575, y - 0.08, z + dz * 0.575);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('timber', 0.14, y - 0.08, 0.14, x + sx * 0.72, 0, z + sz * 0.72);
  }
  // The walls round the room (low where the room is an open yard), and the roof's beams. Where the
  // yard opens (onto the river, or beyond the engine house's bob wall) they stop or stay low.
  const wallH = room.sky ? Math.min(H, 2.6) : H, lowH = 2.8;
  const xEnd = plan.bank ? o.x + plan.bank.x0 : plan.open ? o.x + plan.open.x : x1 + 0.4;
  for (const z of [z0 - 0.2, z1 + 0.2]) {
    b.box(S.wall, xEnd - (x0 - 0.4), wallH, 0.4, (x0 - 0.4 + xEnd) / 2, 0, z);
    if (plan.open) b.box(S.wall, x1 + 0.4 - xEnd, lowH, 0.4, (xEnd + x1 + 0.4) / 2, 0, z);
  }
  b.box(S.wall, 0.4, wallH, z1 - z0, x0 - 0.2, 0, (z0 + z1) / 2);
  if (!plan.bank) b.box(S.wall, 0.4, plan.open ? lowH : wallH, z1 - z0, x1 + 0.2, 0, (z0 + z1) / 2);
  const roofX1 = plan.open ? xEnd - 0.75 : x1;
  if (!room.sky && S.roof) for (let z = z0 + 1.2; z < z1 - 0.5; z += 2.2) b.box(S.roof, roofX1 - x0, 0.3, 0.24, (x0 + roofX1) / 2, H - 0.3, z);
  const built = b.build(`stage-${room.id}`);
  built.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = true; } });
  group.add(built);
  for (const w of waters) {
    const g = new THREE.PlaneGeometry(w.w, w.d);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, riverMaterial());
    m.position.set(w.x, w.y - 0.02, w.z);
    group.add(m);
  }
  // The yard's dressing: the place round the build, as it was (render/yard.js).
  const yard = dress && inv ? dressYard(room, inv, { origin: o, holes, shelf: shelfPlace(inv), quality }) : null;
  if (yard) group.add(yard.group);
  const hex = (c) => (typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c);
  const lamps = [...plan.lamps(room.lamps || []), ...(yard?.lamps ?? [])].map((l) => ({ ...l, color: hex(l.color) }));
  const light = { lamps, area: room.area, sun: room.sun ? { ...room.sun, color: hex(room.sun.color), box: [x0, z0, x1, z1] } : null, hemi: room.hemi ? { sky: hex(room.hemi.sky), ground: hex(room.hemi.ground), intensity: room.hemi.intensity } : null };
  return {
    group, light, sky: room.look?.sky ?? null, haze: room.look?.haze ?? null, yard,
    /** The yard's running water and fire, each frame (t in seconds). */
    update(t) { yard?.update(t); },
    // Its own materials go with it; their surface maps are shared with the rooms (render/surfaces.js), and the river's is kept for next time.
    dispose() {
      yard?.dispose();
      group.traverse((o) => { o.geometry?.dispose(); if (o.isMesh) for (const m of [].concat(o.material ?? [])) if (m !== riverMat) m.dispose(); });
      group.removeFromParent();
    },
  };
}
