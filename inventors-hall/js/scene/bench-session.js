// One piece of work at a bench, mounted in the game: a guided invention in its yard (the
// workbench), an experiment or the free lab on the room's own bench (the lab bench), or the free
// workshop at a hall bench. It puts back what was kept there, keeps every step as it is made,
// turns the work's events into sound, the inventor's poses, the room's light and the save, and
// takes everything away again on leaving (the work stays kept).
//
//   mountBench(spec, ctx) -> session
//     spec: core/bench-flow.js mountSpec()
//     ctx: {scene, renderer, camera, quality, progress, content, sound, panelParent, touch,
//           useStage(stage | null)  swap the dressed room for a guided build's yard and back,
//           player() -> {x, y, z}    where the inventor stands,
//           on(name, detail)         'pose' (action), 'dark' (bool), 'shake' (size), 'saved',
//                                    'finished' ({kind, id, name, added}), 'say' (text)}
//   session: {kind, spec, ready, update(dt), input(cmd), held, camera: 'own'|'lab',
//             labView(dt) -> {pos, target} (reused each frame), dispose()}
import * as THREE from 'three';
import { createWorkbench, buildStage } from './workbench.js';
import { createLabBench, TOP } from './lab-bench.js';
import { skyDome } from '../render/room-shell.js';
import { ROOMS } from '../core/rooms.js';
import { resumeWork, trackWork, labWorkEvent, closeWork, keepFreeBuild, resumeFreeBuild } from '../core/bench-flow.js';
import { partDef } from '../core/content.js';
import { addMachineCard } from '../core/save.js';
import { machineRecord } from '../core/freebuild.js';

/** The free workshop module, once it is in the game (another hand is finishing it): null until then. */
let freeShop;
async function loadFreeShop() {
  if (freeShop !== undefined) return freeShop;
  try { freeShop = (await import('./freeshop.js')).createFreeWorkshop ?? null; } catch { freeShop = null; }
  return freeShop;
}

/**
 * The lab's camera over the inventor's right shoulder, easing towards where the work is:
 * view(dt, {root, focus, yaw, look}) -> {pos, target}. The same objects every frame (copy them
 * to keep them).
 */
export function createLabView() {
  const centre = new THREE.Vector3(), want = new THREE.Vector3(), out = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  return (dt, { root, focus, yaw, look }) => {
    root.updateMatrixWorld(true);
    root.localToWorld(centre.set(0, TOP + 0.08, -0.08));
    // Lean towards the work, but keep the bench in view.
    want.copy(centre).lerp(focus, 0.3);
    if (!look.target) look.target = want.clone();
    look.target.lerp(want, 1 - Math.exp(-dt * 1.6));
    const a = yaw + look.yaw, cp = Math.cos(look.pitch), t = look.target;
    out.pos.set(t.x + Math.sin(a) * cp * look.dist, t.y + Math.sin(look.pitch) * look.dist, t.z + Math.cos(a) * cp * look.dist);
    out.target.copy(t);
    return out;
  };
}

export function mountBench(spec, ctx) {
  const { scene, camera, progress, content, sound } = ctx;
  const on = ctx.on ?? (() => {});
  const session = { kind: spec.kind, spec, camera: spec.kind === 'invention' ? 'own' : spec.kind === 'free-workshop' ? null : 'lab' };
  let wb = null, lab = null, shop = null, stage = null, stopTrack = null, disposed = false, partsById = null;

  if (spec.kind === 'invention') {
    const inv = content.invention(spec.id);
    // The yard: the room's floor and walls with the river, well or pit this machine needs, dressed as
    // the place was (render/yard.js); the inventor works in it, clear of its footprints.
    stage = buildStage(spec.room, inv, { quality: ctx.quality });
    if (ROOMS[spec.room].sky) stage.group.add(skyDome(ROOMS[spec.room].look, ROOMS[spec.room].sun?.dir ?? [0.3, -1, 0.2]));
    ctx.useStage(stage);
    wb = createWorkbench({
      scene, renderer: ctx.renderer, camera, room: spec.room, mode: 'guided', inventionId: spec.id, panelParent: ctx.panelParent, avoid: stage.yard?.solids ?? [],
      resume: (world) => resumeWork(spec, world, { progress, content }),
    });
    session.ready = wb.ready.then(() => {
      if (disposed) return;
      const w = wb.world;
      partsById = new Map(w.items.map((it) => [it.id, w.defs[it.defId]]));
      // The guide's events: a sound for each (the join's own: a mallet on wood, a rope creaking),
      // and the work kept at every step.
      const before = w.onGuideEvent;
      w.onGuideEvent = (e) => {
        before?.(e);
        const st = e.step != null ? w.guide.inv.steps[e.step] : null;
        const it = st ? w.items.find((i) => i.id === st.needs.part) : null;
        sound?.play({ ...e, joint: st?.needs.joint, material: it ? partDef(it.partId, content)?.material : undefined });
      };
      stopTrack = trackWork(spec, w, { progress, on });
    });
  } else if (spec.kind === 'experiment' || spec.kind === 'free-lab') {
    const free = spec.kind === 'free-lab';
    lab = createLabBench({
      scene, renderer: ctx.renderer, camera, room: spec.room, mode: free ? 'free' : 'guided', experimentId: free ? null : spec.id,
      at: { x: spec.at.x, y: 0.004, z: spec.at.z, yaw: spec.at.yaw }, table: true, panelParent: ctx.panelParent, quality: ctx.quality,
      player: ctx.player, touch: !!ctx.touch,
      resume: (labWorld) => resumeWork(spec, labWorld, { progress, content }),
      onEvent: (name, detail) => labEvent(name, detail),
    });
    session.ready = lab.ready;
  } else if (spec.kind === 'free-workshop') {
    session.ready = loadFreeShop().then((make) => {
      if (disposed) return;
      if (!make) { on('say', 'The free workshop is still being fitted out: its store of parts arrives soon. Every room\'s guided pieces are ready.'); session.placeholder = true; return; }
      shop = make({
        scene, renderer: ctx.renderer, camera, origin: spec.origin, surfaces: spec.surfaces, panelParent: ctx.panelParent, content, progress,
        // The machines already made tick in its ideas.
        made: [...new Set([...progress.machines.map((m) => m.recognised?.machineId), ...(progress.machineCards ?? []).map((c) => c.machineId)].filter(Boolean))],
        // A known machine made for the first time: its page in the notebook's "Machines you built", with the parts as they stood for its plate.
        notebook: (card) => {
          const rec = shop?.session ? machineRecord(shop.session) : null;
          const added = addMachineCard(progress, { ...card, parts: rec?.parts });
          if (added) on('machinePage', { id: card.id, name: card.name });
          return true;
        },
        onEvent: (e) => shopEvent(e),
      });
      session.camera = 'own';
      return shop.ready.then(() => {
        // The floor as it was left.
        const r = resumeFreeBuild(progress, spec.key, shop.session);
        if (r) { shop.refresh(); if (r.ok) on('say', 'Your build, as you left it.'); }
      });
    });
  }

  function labEvent(name, detail) {
    const lw = lab?.world;
    if (name === 'result') sound?.playLab(detail, detail?.action);
    if (name === 'finished') sound?.play({ type: 'finished' });
    if (name === 'result' || name === 'finished' || name === 'undo') labWorkEvent(spec, lw, name, detail, { progress, on });
    else if (name === 'pose') on('pose', detail);
    else if (name === 'dark') on('dark', !!detail);
    else if (name === 'shake') on('shake', detail?.size ?? 'small');
    else if (name === 'flinch') { on('pose', 'flinch'); on('shake', 'small'); }
  }

  function shopEvent(e) {
    if (!e) return;
    if (sound) {
      if (e.type === 'placed') sound.play({ type: 'place', material: partDef(String(e.key ?? ''), content)?.material });
      else if (e.type === 'undo' || e.type === 'clear') sound.play({ type: 'undo' });
      else if (e.type === 'recognised') sound.play({ type: 'finished' });
    }
    // A machine recognised: the free workshop shows its own card.
    if (e.type === 'saved') { on('saved', { kind: 'machine' }); on('displayed', e); }
    // The floor kept as it changes.
    if (['placed', 'removed', 'rope', 'source', 'undo', 'clear'].includes(e.type) && shop?.session) { keepFreeBuild(progress, spec.key, shop.session); on('saved', { kind: 'kept' }); }
  }

  // ── Each frame.
  let loopHeat = 0;
  session.update = (dt) => {
    if (disposed) return;
    wb?.update(dt);
    lab?.update(dt);
    shop?.update?.(dt);
    // The machine heard as it runs; the fire and the boiler while they burn.
    const f = wb?.frame;
    if (f && sound && partsById) sound.hearMachine(f, partsById, dt);
    if (wb?.world?.guide && sound) {
      const p = wb.world.guide.proc;
      const heat = p.hearth ? Math.max(0, Math.min(1, (p.hearth.T - 300) / 1000)) : p.boiler?.water ? Math.max(0, Math.min(1, (p.boiler.T - 20) / 90)) : 0;
      if (Math.abs(heat - loopHeat) > 0.04 || (heat === 0 && loopHeat !== 0)) { loopHeat = heat; sound.setLoop(p.boiler ? 'boiler' : 'furnace', heat * 0.8, heat); }
    }
    if (lab && sound) {
      const fur = lab.debug?.props?.furnace;
      const heat = fur ? Math.max(0, Math.min(1, fur.heat ?? 0)) : 0;
      if (Math.abs(heat - loopHeat) > 0.04 || (heat === 0 && loopHeat !== 0)) { loopHeat = heat; sound.setLoop('furnace', heat * 0.7, heat); }
    }
  };

  session.input = (cmd) => {
    if (disposed || !cmd) return null;
    if (wb) return wb.handleInput(cmd);
    if (shop) return shop.handleInput(cmd);
    if (lab) {
      if (cmd.type === 'pointer') return lab.handleInput({ ...cmd, type: 'hover' });
      if (cmd.type === 'key') {
        const k = String(cmd.key).toLowerCase();
        if (k === 'u' || k === 'z') return lab.handleInput({ type: 'undo' });
        return null;
      }
      return lab.handleInput(cmd);
    }
    return null;
  };

  /** What E does here: work the step in front (the workbench's act or run, the lab's next step). */
  session.use = () => {
    if (wb?.world?.guide) {
      if (wb.world.guide.ready && !wb.view?.playing) return wb.handleInput({ type: 'run' });
      return wb.handleInput({ type: 'key', key: ' ' });
    }
    if (lab) return lab.handleInput({ type: 'use' });
    if (shop) return shop.handleInput({ type: 'key', key: 'e' }); // its own E: turn what is held
    return null;
  };

  /** Esc at the bench: first it closes a card or puts back what is in hand; true when it did. */
  session.escape = () => {
    if (shop?.panel?.cardOpen) { shop.panel.closeCard(); return true; }
    if (shop?.session?.held) { shop.handleInput({ type: 'cancel' }); return true; }
    if (wb?.held) { wb.handleInput({ type: 'key', key: 'Escape' }); return true; }
    if (lab?.held) { lab.handleInput({ type: 'release' }); return true; }
    return false;
  };

  Object.defineProperty(session, 'held', { get: () => wb?.held ?? lab?.held ?? shop?.session?.held ?? null });
  Object.defineProperty(session, 'busy', { get: () => !!lab?.busy });
  Object.defineProperty(session, 'workbench', { get: () => wb });
  Object.defineProperty(session, 'labBench', { get: () => lab });
  Object.defineProperty(session, 'shop', { get: () => shop });

  // ── The lab's camera: over the inventor's right shoulder, easing towards where the work is.
  const look = { yaw: 0.45, pitch: 0.82, dist: 1.9, target: null };
  session.look = look;
  const labView = createLabView();
  session.labView = (dt) => (lab?.root ? labView(dt, { root: lab.root, focus: lab.focus, yaw: spec.at.yaw ?? 0, look }) : null);

  session.dispose = () => {
    if (disposed) return;
    disposed = true;
    // The work is kept as it stands (every step was kept as it was made; this catches the last).
    try {
      closeWork(spec, { guide: wb?.world, lab: lab?.world }, { progress });
      if (shop?.session) keepFreeBuild(progress, spec.key, shop.session);
    } catch (err) { console.warn('keeping the bench:', err); }
    stopTrack?.();
    sound?.setLoop('furnace', 0); sound?.setLoop('boiler', 0); sound?.resetMachine?.();
    wb?.dispose(); lab?.dispose(); shop?.dispose?.();
    if (stage) { ctx.useStage(null); stage.dispose(); }
    on('dark', false);
  };
  return session;
}
