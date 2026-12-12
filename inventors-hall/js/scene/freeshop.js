// The free workshop on screen: the parts cabinet, the build on the floor, the panel, and the
// machine running from the solver. Mountable anywhere (the hall's nave on the check page).
//
//   createFreeWorkshop({scene, renderer, camera, origin?, panelParent?, onEvent?,
//                       content?, surfaces?, made?, progress?, storage?, notebook?, controlCamera?})
//     -> { update(dt), handleInput(cmd), dispose(), ready, session, view, lamps, focus(), screenOf(p) }
//
// origin: where the build's floor sits in the room. surfaces: what parts can stand on, in the
// build's frame (default: the floor round the origin). made: machine ids already made (the ideas
// panel ticks them). progress/storage: for "Put it on display" (core/save.js); without them it
// loads the player's own save. notebook(card) -> true when the host wrote the card in its notebook.
// onEvent gets the session's events (placed, run, recognised, notebook, saved, save...).
// lamps: work lamps over the build, for the host's light pool.
//
// handleInput(cmd), as the workbench's, cmd.type:
//   'pointer' {x, y}   the mouse or finger, in normalised device coordinates
//   'click'   {x, y}   put the part in hand where it shows, tie or run the rope over the part,
//                      put the power on a part; with empty hands, take a part of the build back
//   'drag' {dx, dy}    look round the build;  'zoom' {delta}  come closer or stand back
//   'run' | 'stop' | 'undo' | 'clear' | 'save' | 'cancel' | 'finishRope'
//   'take' {key}       a store key (or "source:<kind>") into the hands
//   'rotate' {axis?, steps?}  turn what is held (right-click: a 15° turn)
//   'source' {id, opts | remove}   change or take away a power source
//   'key' {key}        U undo, R run, Space run/stop, Esc put back, Q/E turn, F stand up, T tip,
//                      Tab another fit, Enter leave a rope's end free, Backspace the rope's last
//                      point (or take away the part under the pointer)
import * as THREE from 'three';
import { loadContent } from '../core/content.js';
import {
  createFreeBuild, take, drop, rotateHeld, cyclePort, aim, put, threadRope, nearestPort, pickUp, addSource, setSource,
  removeSource, run, step, stop, undo, clear, saveToDisplay, ideas, freeEnds, partName, FLOWS, ropeTarget, freeEndPoints,
} from '../core/freebuild.js';
import { JOINT_WORDS } from '../core/guide.js';
import { createFreeView } from '../render/free-view.js';
import { createPartsStore } from '../ui/parts-store.js';
import { createFreePanel } from '../ui/free-panel.js';

const ROPE_PORTS = ['eye', 'hook', 'groove'];
const lower = (s) => String(s).charAt(0).toLowerCase() + String(s).slice(1);

export function createFreeWorkshop(opts) {
  const { scene, camera, panelParent = document.body, onEvent = null, controlCamera = true } = opts;
  const origin = opts.origin ?? { x: 0, y: 0, z: 0 };
  const surfaces = opts.surfaces ?? [{ id: 'floor', min: { x: -6, y: -0.3, z: -5 }, max: { x: 6, y: 0, z: 5 } }];
  let S = null, view = null, store = null, panel = null, disposed = false, time = 0;
  let mode = 'idle', rope = null, target = null, running = false, ndc = null, dirty = true, hoverId = null;
  const cards = [];
  const raycaster = new THREE.Raycaster();
  const cam = { yaw: 0.55, pitch: 0.42, dist: 9, zoom: 1, target: new THREE.Vector3(origin.x, 1, origin.z), want: new THREE.Vector3(), userTurned: false };
  const lamps = [
    { x: origin.x - 1.8, y: 3.6, z: origin.z + 1.4, color: 0xffd59a, power: 240, range: 10, shadow: true, flicker: 0.01 },
    { x: origin.x + 2.2, y: 3.8, z: origin.z - 1.2, color: 0xffcf8a, power: 200, range: 10, shadow: true, flicker: 0.01 },
  ];
  const floorMarks = buildFloorMarks(surfaces[0], origin);
  scene.add(floorMarks);

  const ready = (async () => {
    const content = opts.content ?? await loadContent();
    if (disposed) return;
    S = createFreeBuild({ content, surfaces, made: opts.made ?? [], onEvent: (e) => { onSession(e); onEvent?.(e); } });
    view = createFreeView(S, { origin });
    scene.add(view.group);
    store = createPartsStore({ parent: panelParent, store: S.store, onTake: (key) => handleInput({ type: 'take', key }) });
    panel = createFreePanel({ parent: panelParent, onCommand: (c) => handleInput(c) });
    panel.ideas(ideas(S));
    refresh();
  })();

  // ── What the session says ─────────────────────────────────────────────────────────────────
  function onSession(e) {
    if (!panel) return;
    if (e.type === 'recognised') cards.push(e.machine);
    if (e.type === 'notebook') e.written = !!opts.notebook?.(e.card);
  }

  function refresh() {
    if (!S) return;
    view.sync();
    view.setHeld(mode === 'part' ? S.held : null, mode === 'part' ? target : null);
    panel.render(panelState());
    panel.ideas(ideas(S));
    dirty = true;
  }
  function panelState() {
    const s = { running, canSave: S.world.items.length > 0, made: S.made.size, total: S.machines.length };
    s.sources = S.sources.map((src) => ({ ...src, where: whereOf(src) }));
    const e = S.held && S.store.entries.get(S.held.key ?? S.held.defId);
    if (mode === 'part' && S.held) {
      s.hand = `In your hands: <b>${e?.name ?? S.held.defId}</b>${e?.size ? ` (${e.size})` : ''}`;
      const fits = target?.kind === 'snap' ? `It goes on ${lower(fitText(target))}${target.choices > 1 ? ` <kbd>Tab</kbd> another way (${target.choices})` : ''}.` : target ? `It stands on the ${target.surfaceId === 'floor' ? 'floor' : lower(partName(S, target.surfaceId))}.` : 'Point at the floor or at a part it fits.';
      s.how = `${fits}<br>Click to put it there. <kbd>Q</kbd><kbd>E</kbd> turn · <kbd>F</kbd> stand it up · <kbd>T</kbd> tip it · <kbd>Esc</kbd> back in the cabinet`;
    } else if (mode === 'rope') {
      s.hand = `Threading <b>${e?.name ?? 'rope'}</b>${rope.path.length ? `: ${rope.path.length} point${rope.path.length > 1 ? 's' : ''}` : ''}`;
      s.how = rope.path.length ? 'Click each sheave it runs over in turn (a block\'s sheaves one after another), then an eye or hook to tie the end, or <kbd>Enter</kbd> to leave it free to haul on. <kbd>Backspace</kbd> takes back the last.' : 'Click an eye or hook to tie one end (an axle\'s drum winds it on), or a sheave to start with a free end.';
    } else if (mode === 'source') {
      s.hand = `Power: <b>${e?.name}</b>`;
      s.how = `Click ${e?.on ?? 'a part'} to put it there. <kbd>Esc</kbd> to change your mind.`;
    } else {
      s.hand = S.world.items.length ? 'Choose a part from the cabinet, or click a part of the build to take it back.' : 'An empty floor. Choose a part from the cabinet.';
      s.how = S.world.items.length ? 'Drag to look round, scroll to come closer. <kbd>R</kbd> runs it, <kbd>U</kbd> undoes.' : 'Real parts at their real sizes: build anything, and the physics decides whether it works.';
    }
    return s;
  }
  function fitText(t) {
    const words = JOINT_WORDS[t.joint] || 'goes on';
    void words;
    const port = String(t.port || '').replace(/^at:.*/, 'axle').replace(/^(endL|endR)$/, 'end').replace(/^mount\w$/, 'axle').replace(/^(hookM|hook)$/, 'hook').replace(/^bearing[LR]$/, 'bearing').replace(/^pivot\d+$/, 'pivot hole').replace(/^mount\d+$/, 'top').replace(/^eye\d+$/, 'eye').replace(/^bore$/, 'bearing').replace(/^teeth$/, 'teeth');
    return `the ${lower(partName(S, t.targetId))}'s ${port}`;
  }
  function whereOf(src) {
    const n = partName(S, src.at);
    if (src.kind === 'worker' && src.mode === 'haul') return `the ${lower(n)}'s free end`;
    if (src.kind === 'weight' && src.end) return `on the ${lower(n)}'s free end`;
    return `on the ${lower(n)}`;
  }

  // ── Input ─────────────────────────────────────────────────────────────────────────────────
  function rayAt(x, y) {
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    return { origin: { x: o.x - origin.x, y: o.y - origin.y, z: o.z - origin.z }, dir: { x: d.x, y: d.y, z: d.z } };
  }
  function pickAt(x, y) {
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    return view?.pick(raycaster) ?? null;
  }

  function handleInput(cmd) {
    if (!S || !cmd) return;
    switch (cmd.type) {
      case 'pointer': ndc = { x: cmd.x, y: cmd.y }; dirty = true; return;
      case 'click': return click(cmd);
      case 'drag': cam.yaw -= cmd.dx * 0.005; cam.pitch = Math.max(-0.05, Math.min(1.35, cam.pitch + cmd.dy * 0.004)); cam.userTurned = true; return;
      case 'zoom': cam.zoom = Math.max(0.2, Math.min(3, cam.zoom * Math.exp(cmd.delta * 0.0012))); return;
      case 'take': return takeKey(cmd.key);
      case 'rotate': if (mode === 'part') { rotateHeld(S, cmd.axis ?? 'y', cmd.steps ?? 1); dirty = true; } return;
      case 'cancel': return cancel();
      case 'finishRope': return finishRope();
      case 'run': return doRun();
      case 'stop': halt(); refresh(); return;
      case 'undo': { halt(); const r = undo(S); if (!r.ok) panel.say(r.why, 'info', 2000); else { panel.report(null); view.setProblems(null); } mode = S.held ? mode : 'idle'; rope = null; refresh(); return; }
      case 'clear': { halt(); const r = clear(S); panel.report(null); view.setProblems(null); mode = 'idle'; rope = null; if (r.ok) panel.say('The floor is cleared. Undo brings it all back.', 'info', 3000); refresh(); return; }
      case 'save': return doSave();
      case 'source': {
        halt();
        if (cmd.remove) removeSource(S, cmd.id);
        else setSource(S, cmd.id, cmd.opts || {});
        panel.report(null); view.setProblems(null);
        refresh();
        return;
      }
      case 'key': return key(String(cmd.key));
      default:
    }
  }
  function key(k) {
    const l = k.toLowerCase();
    if (l === 'escape') return cancel();
    if (mode === 'part') {
      if (l === 'q') return handleInput({ type: 'rotate', axis: 'y', steps: 1 });
      if (l === 'e') return handleInput({ type: 'rotate', axis: 'y', steps: -1 });
      if (l === 'f') return handleInput({ type: 'rotate', axis: 'z', steps: 1 });
      if (l === 't') return handleInput({ type: 'rotate', axis: 'x', steps: 1 });
      if (l === 'tab') { cyclePort(S); dirty = true; return; }
    }
    if (mode === 'rope') {
      if (l === 'enter') return finishRope();
      if (l === 'backspace' || l === 'delete') { rope.path.pop(); rope.pts.pop(); refresh(); return; }
    }
    if (mode === 'idle' && (l === 'backspace' || l === 'delete') && hoverId) { halt(); const r = pickUp(S, hoverId); if (r.ok) { drop(S); panel.say(`${partName(S, hoverId)} taken away.`, 'info', 2000); } panel.report(null); refresh(); return; }
    if (l === 'u') return handleInput({ type: 'undo' });
    if ((l === 'r' && mode === 'idle') || l === ' ') return running && l === ' ' ? handleInput({ type: 'stop' }) : doRun();
  }

  function takeKey(key) {
    halt();
    const r = take(S, key);
    if (!r.ok) { panel.say(r.why, 'wrong'); return; }
    const e = S.store.entries.get(key);
    if (e.source) mode = 'source';
    else if (S.defs[key]?.kind === 'rope' || S.defs[key]?.kind === 'chain') { mode = 'rope'; rope = { key, path: [], pts: [] }; S.held.key = key; }
    else { mode = 'part'; S.held.key = key; }
    target = null; dirty = true;
    store?.select(key);
    refresh();
  }
  function cancel() {
    if (cards.length || panel.cardOpen) { panel.closeCard(); return; }
    drop(S); mode = 'idle'; rope = null; target = null;
    view.setThread(null); view.setRing(null); store.select(null);
    refresh();
  }

  function click(cmd) {
    if (panel.cardOpen) { panel.closeCard(); showNextCard(); return; }
    ndc = { x: cmd.x, y: cmd.y };
    if (mode === 'part') {
      const t = aim(S, rayAt(cmd.x, cmd.y));
      if (!t) { panel.say('There is nowhere there for it: point at the floor, or at a part it fits.', 'info', 2500); return; }
      const key = S.held.key;
      const r = put(S, t);
      if (!r.ok) { panel.say(r.why, 'wrong'); return; }
      const also = r.also?.length ? ` It joined ${r.also.length > 1 ? `${r.also.length} more places` : 'one more place'} where it met.` : '';
      if (t.kind === 'snap') panel.say(`On ${lower(fitText(t))}.${also}`, 'good', 2400);
      mode = 'idle'; target = null;
      afterChange();
      // Shift-click keeps another of the same in hand (two bearings, four posts).
      if (cmd.shift) takeKey(key); else store.select(null);
      return;
    }
    let hit = pickAt(cmd.x, cmd.y);
    if (mode === 'rope') {
      const rt = ropeTarget(S, rayAt(cmd.x, cmd.y));
      if (!rt) {
        if (hit) panel.say(`A rope cannot take hold there on the ${lower(partName(S, hit.id))}: point at an eye or hook to tie it, or a sheave to run it over.`, 'info', 3500);
        return;
      }
      rope.path.push([rt.id, rt.port]);
      rope.pts.push(rt.pos);
      if (rt.type !== 'groove' && rope.path.length > 1) return finishRope();
      refresh();
      return;
    }
    if (mode === 'source') {
      // A thin rope's free end is found by where it leaves its last sheave, near the pointer.
      if ((!hit || !accepts(S.held.source, hit.id)) && (S.held.source === 'worker' || S.held.source === 'weight')) {
        const fe = nearestFreeEnd(cmd.x, cmd.y);
        if (fe) hit = { id: fe.id, point: fe.pos };
      }
      if (!hit) return;
      const kind = S.held.source;
      const it = S.world.items.find((i) => i.id === hit.id);
      const port = S.defs[it.defId].kind === 'beam' ? nearestPort(S, hit.id, hit.point, ['eye']) : null;
      const r = addSource(S, kind, hit.id, port ? { port } : {});
      if (!r.ok) { panel.say(r.why, 'wrong', 4500); return; }
      drop(S); mode = 'idle'; store.select(null);
      panel.say('Power on. Run it to see what it does.', 'good', 2500);
      afterChange();
      return;
    }
    // Empty hands: take a part of the build back.
    if (hit) {
      const name = partName(S, hit.id);
      const r = pickUp(S, hit.id);
      if (!r.ok) return;
      if (!S.held) { panel.say(`${name} taken off.`, 'info', 2000); afterChange(); return; }
      mode = 'part'; S.held.key = S.held.defId; target = null;
      panel.say(`${name} back in your hands; its joins came apart.`, 'info', 2500);
      afterChange();
    }
  }
  function portPos(id, port) {
    const it = S.world.items.find((i) => i.id === id);
    const P = S.defs[it.defId].ports.find((p) => p.name === port);
    const q = new THREE.Quaternion(it.quat.x, it.quat.y, it.quat.z, it.quat.w);
    const v = new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z).applyQuaternion(q).add(new THREE.Vector3(it.pos.x, it.pos.y, it.pos.z));
    return { x: v.x, y: v.y, z: v.z };
  }
  function finishRope() {
    if (mode !== 'rope' || !rope) return;
    const r = threadRope(S, rope.key, rope.path);
    if (!r.ok) { panel.say(r.why, 'wrong', 5000); return; }
    panel.say(r.free.length ? 'Rope run, its end free: put a worker or a weight on it from the Power drawer.' : 'Rope tied.', 'good', 3500);
    mode = 'idle'; rope = null; view.setThread(null); view.setRing(null); store.select(null);
    afterChange();
  }
  function afterChange() {
    halt();
    panel.report(null);
    view.setProblems(null);
    refresh();
  }

  // ── Running ────────────────────────────────────────────────────────────────────────────────
  function doRun() {
    if (mode !== 'idle') cancel();
    const r = run(S, { seconds: 2.5 });
    panel.report(r);
    view.setProblems([...new Set(r.problems.flatMap((p) => p.partIds))]);
    running = !r.empty;
    cam.userTurned = false;
    if (r.machines.some((m) => m.newly)) setTimeout(showNextCard, 900);
    refresh();
  }
  function showNextCard() {
    const m = cards.shift();
    if (!m) return;
    const nb = S.events.find((e) => e.type === 'notebook' && e.card.machineId === m.machineId);
    panel.celebrate(m, { notebook: !!nb?.written });
  }
  function halt() {
    if (!S) return;
    if (running) { stop(S); running = false; view?.showFrame(null); }
  }
  async function doSave() {
    let progress = opts.progress ?? null, mod = null;
    try { mod = await import('../core/save.js'); } catch { mod = null; }
    if (mod && !progress) progress = mod.load(opts.storage ? { storage: opts.storage } : {});
    const r = saveToDisplay(S, mod && progress ? { progress, saveMachine: mod.saveMachine } : {});
    if (!r.ok) { panel.say(r.why, 'wrong'); return; }
    if (mod && progress && !r.pending) {
      mod.save(progress, opts.storage ? { storage: opts.storage } : {});
      panel.say(`${r.machine.name} stands on plinth ${r.slot + 1} in the hall${r.replaced ? `, in place of ${r.replaced}` : ''}.`, 'good', 5000);
    } else panel.say('Kept for the hall.', 'good', 3000);
  }

  // ── Each frame ─────────────────────────────────────────────────────────────────────────────
  function update(dt) {
    if (!S || !view) return;
    time += dt;
    if (dirty && ndc) {
      dirty = false;
      if (mode === 'part') {
        target = aim(S, rayAt(ndc.x, ndc.y));
        view.setHeld(S.held, target);
        panel.render(panelState());
      } else {
        const hit = pickAt(ndc.x, ndc.y);
        hoverId = hit?.id ?? null;
        if (mode === 'rope') {
          const rt = ropeTarget(S, rayAt(ndc.x, ndc.y));
          view.setHover(rt ? rt.id : null, true);
          view.setRing(rt ? rt.pos : null, rt?.type === 'groove' ? 'run' : 'tie');
          view.setThread(rope.pts, rt ? rt.pos : rope.pts.length ? pointerOnFloor() : null);
        } else if (mode === 'source') {
          let id = hoverId;
          if ((!id || !accepts(S.held.source, id)) && (S.held.source === 'worker' || S.held.source === 'weight')) id = nearestFreeEnd(ndc.x, ndc.y)?.id ?? id;
          view.setHover(id, id ? accepts(S.held.source, id) : true);
        } else view.setHover(hoverId, true);
      }
    }
    if (running) {
      const f = step(S, dt);
      if (f) view.showFrame(f);
    }
    view.update(dt, time);
    if (controlCamera) aimCamera(dt);
  }
  function nearestFreeEnd(x, y) {
    const r = rayAt(x, y);
    let best = null;
    for (const fe of freeEndPoints(S)) {
      // The fall hangs below its last sheave: anywhere down it to a metre and a half.
      for (let k = 0; k <= 6; k++) {
        const p = { x: fe.pos.x, y: fe.pos.y - k * 0.25, z: fe.pos.z };
        const t = (p.x - r.origin.x) * r.dir.x + (p.y - r.origin.y) * r.dir.y + (p.z - r.origin.z) * r.dir.z;
        if (t <= 0.2) continue;
        const q = { x: r.origin.x + r.dir.x * t - p.x, y: r.origin.y + r.dir.y * t - p.y, z: r.origin.z + r.dir.z * t - p.z };
        const score = Math.hypot(q.x, q.y, q.z) / t;
        if (score < 0.06 && (!best || score < best.score)) best = { ...fe, score };
      }
    }
    return best;
  }
  function pointerOnFloor() {
    const r = rayAt(ndc.x, ndc.y);
    if (r.dir.y > -1e-3) return null;
    const t = -r.origin.y / r.dir.y;
    return { x: r.origin.x + r.dir.x * t, y: 0.02, z: r.origin.z + r.dir.z * t };
  }
  function accepts(kind, id) {
    const it = S.world.items.find((i) => i.id === id);
    const k = S.defs[it?.defId]?.kind;
    const ropeFree = (k === 'rope' || k === 'chain') && freeEnds(S, id).length > 0;
    if (kind === 'worker') return k === 'crank' || k === 'beam' || k === 'treadwheel' || ropeFree;
    if (kind === 'walker') return k === 'treadwheel';
    if (kind === 'weight') return ropeFree || (S.defs[it.defId].ports || []).some((p) => p.type === 'eye');
    if (kind === 'water') return k === 'waterwheel';
    if (kind === 'wind') return k === 'sail';
    if (kind === 'steam') return k === 'piston' || k === 'cylinder' || k === 'boiler';
    return false;
  }

  // ── The camera: round the build, keeping it between the panel and the cabinet ─────────────
  function aimCamera(dt) {
    const b = view.bounds();
    const c = new THREE.Vector3(), size = new THREE.Vector3();
    if (b.isEmpty()) { c.set(0, 0.8, 0); size.set(4, 2, 4); } else { b.getCenter(c); b.getSize(size); size.max(new THREE.Vector3(2.5, 1.5, 2.5)); }
    const r = 0.5 * Math.hypot(size.x, size.y, size.z);
    // Never so far back that the room's columns come between (the nave's are 6.5 m apart).
    const want = Math.min(8, Math.max(3.2, (r / Math.tan((camera.fov * Math.PI) / 360)) * 1.15));
    cam.dist += (want - cam.dist) * (1 - Math.exp(-dt * 1.5));
    cam.want.set(c.x + origin.x, Math.max(0.6, c.y) + origin.y, c.z + origin.z);
    cam.target.lerp(cam.want, 1 - Math.exp(-dt * 2));
    const d = cam.dist * cam.zoom, cp = Math.cos(cam.pitch);
    camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * d, cam.target.y + Math.sin(cam.pitch) * d, cam.target.z + Math.cos(cam.yaw) * cp * d);
    camera.position.y = Math.max(0.3, Math.min(8.6, camera.position.y));
    camera.lookAt(cam.target);
    const W = innerWidth, H = innerHeight;
    const left = panel?.el?.getBoundingClientRect().right ?? 0;
    const right = store?.el ? W - store.el.getBoundingClientRect().left : 0;
    const shift = Math.max(-W * 0.3, Math.min(W * 0.3, (left - right) / 2));
    if (Math.abs((camera.view?.offsetX ?? 0) + shift) > 1 || camera.view?.fullWidth !== W) camera.setViewOffset(W, H, -shift, 0, W, H);
  }

  function dispose() {
    disposed = true;
    if (controlCamera) camera.clearViewOffset();
    view?.dispose(); store?.dispose(); panel?.dispose();
    floorMarks.removeFromParent();
    floorMarks.traverse((o) => o.geometry?.dispose());
  }

  return {
    update, handleInput, dispose, ready, lamps,
    get session() { return S; }, get view() { return view; }, get store() { return store; }, get panel() { return panel; },
    get running() { return running; },
    /** Refresh after the session was changed from outside (checks, a loaded build). */
    refresh,
    focus: () => ({ target: cam.target.clone(), distance: cam.dist * cam.zoom }),
    /** Look from a direction (checks): yaw and pitch in radians, zoom. */
    look(yaw, pitch, zoom = 1) { cam.yaw = yaw; cam.pitch = pitch; cam.zoom = zoom; cam.userTurned = true; },
    /** Where a point in the build's frame is on screen, in device coordinates. */
    screenOf(p) { const v = new THREE.Vector3(p.x + origin.x, p.y + origin.y, p.z + origin.z).project(camera); return { x: v.x, y: v.y }; },
    flows: FLOWS,
  };
}

// The building floor: a boarded square set into the room's floor, with chalked lines.
function buildFloorMarks(floor, origin) {
  const g = new THREE.Group();
  g.name = 'free-floor';
  const w = Math.min(10, floor.max.x - floor.min.x - 0.4), d = Math.min(8, floor.max.z - floor.min.z - 0.4);
  const chalk = new THREE.MeshBasicMaterial({ color: 0xf2ead8, transparent: true, opacity: 0.32, depthWrite: false });
  const line = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.035), chalk);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(z1 - z0, x1 - x0);
    m.position.set((x0 + x1) / 2, 0.004, (z0 + z1) / 2);
    g.add(m);
  };
  const cx = (floor.min.x + floor.max.x) / 2, cz = (floor.min.z + floor.max.z) / 2;
  line(cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2); line(cx - w / 2, cz + d / 2, cx + w / 2, cz + d / 2);
  line(cx - w / 2, cz - d / 2, cx - w / 2, cz + d / 2); line(cx + w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
  // A millwright's centre cross.
  line(cx - 0.3, cz, cx + 0.3, cz); line(cx, cz - 0.3, cx, cz + 0.3);
  g.position.set(origin.x, origin.y, origin.z);
  return g;
}
