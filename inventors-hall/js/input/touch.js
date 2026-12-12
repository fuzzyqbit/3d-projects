// The phone's controls drawn over the game, held sideways (adapted from Boarding Party's touch.js
// and touch-tracker.js): a floating stick under the left thumb to walk, drag anywhere else to
// look, and a quick tap that does not drag (anywhere, the stick's side too) to pick up whatever
// is under the finger, or to put down what is held where the finger is. Buttons on the right: Use (step up to the bench, or work the
// thing in front), rotate the held part, the notebook and pause, and run while walking. At a
// bench, two small arrows come nearer or stand back, and ✕ steps back from the bench; at a lab
// bench, Pour (pours while held) and Heat as well.
//
// The tracker is pure bookkeeping with no DOM, so it can be tested; touchToCommand turns what it
// read into the command state (input/state.js); tapToHands does a tap's work with the hands
// (core/hands.js); attachTouch is the DOM round them.
import { placeTarget } from '../core/snap.js';
import { defOf } from '../core/mech/fixtures.js';
import { rayBox, rotatedHalf, scale, sub, add, norm } from '../core/vec.js';

const STICK_RADIUS = 60, STICK_SIDE = 0.4, TAP_MOVE = 12, TAP_TIME = 0.3;

const LABEL = { use: 'Use', rotate: '⟳', notebook: '✎', run: '»', pause: 'Ⅱ', pour: 'Pour', heat: 'Heat', nearer: '▼', further: '▲', leave: '✕' };
const TITLE = { use: 'Use', rotate: 'Turn what you hold', notebook: 'Notebook', run: 'Run', pause: 'Pause', pour: 'Pour (hold)', heat: 'Heat', nearer: 'Bring it nearer', further: 'Send it further', leave: 'Step back from the bench' };
const PRESS = { use: 'use', rotate: 'rotate', notebook: 'notebook', pour: 'pour', heat: 'heat', leave: 'leave' };
export const TOUCH_MODES = ['walk', 'bench', 'lab'];

/**
 * The buttons for a screen w x h (px) in a mode: 'walk', 'bench' (at a workbench) or 'lab' (at a
 * lab bench). Kinds: hold (down while touched, and a press when it starts), press (one shot),
 * toggle (on/off). All of them sit on the right, clear of the stick's side.
 */
export function layoutButtons(w, h, mode = 'walk') {
  const k = Math.max(0.85, Math.min(1.25, h / 390)); // a little bigger on a tablet
  const b = [
    { id: 'use', kind: 'press', x: w - 90 * k, y: h - 100 * k, r: 44 * k },
    { id: 'rotate', kind: 'press', x: w - 190 * k, y: h - 70 * k, r: 32 * k },
    { id: 'notebook', kind: 'press', x: w - 100 * k, y: 40 * k, r: 24 * k },
    { id: 'pause', kind: 'press', x: w - 40 * k, y: 40 * k, r: 23 * k },
  ];
  if (mode === 'walk') b.push({ id: 'run', kind: 'toggle', x: w - 70 * k, y: h - 210 * k, r: 28 * k });
  if (mode === 'bench' || mode === 'lab') {
    b.push({ id: 'further', kind: 'press', x: w - 285 * k, y: h - 125 * k, r: 24 * k });
    b.push({ id: 'nearer', kind: 'press', x: w - 285 * k, y: h - 60 * k, r: 24 * k });
    b.push({ id: 'leave', kind: 'press', x: w - 160 * k, y: 40 * k, r: 24 * k });
  }
  if (mode === 'lab') {
    b.push({ id: 'pour', kind: 'hold', x: w - 200 * k, y: h - 170 * k, r: 32 * k });
    b.push({ id: 'heat', kind: 'press', x: w - 75 * k, y: h - 210 * k, r: 30 * k });
  }
  return b;
}

export function createTouchTracker({ width, height, mode = 'walk' }) {
  let w = width, h = height, m = TOUCH_MODES.includes(mode) ? mode : 'walk', buttons = layoutButtons(w, h, m);
  const touches = new Map(); // id -> {role:'stick'|'look'|'button', ...}
  const held = new Set(), toggled = new Set(), taps = [];
  let pressed = []; // this frame's presses, in order (the same button twice counts twice)
  let mx = 0, mz = 0, lookDX = 0, lookDY = 0, now = 0;

  const hit = (x, y) => buttons.find((b) => (x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r * 1.15) ** 2);
  const heldBy = (id) => [...touches.values()].some((t) => t.role === 'button' && t.button.id === id);
  const relayout = () => {
    buttons = layoutButtons(w, h, m);
    // A button that has gone lets go of its touches.
    for (const [id, t] of touches) if (t.role === 'button' && !buttons.some((b) => b.id === t.button.id)) { touches.delete(id); held.delete(t.button.id); }
    for (const id of [...toggled]) if (!buttons.some((b) => b.id === id)) toggled.delete(id);
  };

  return {
    get buttons() { return buttons; },
    get mode() { return m; },
    get stick() { const s = [...touches.values()].find((t) => t.role === 'stick'); return s ? { ox: s.ox, oy: s.oy, x: s.x, y: s.y } : null; },
    resize(nw, nh) { w = nw; h = nh; relayout(); },
    /** 'walk', 'bench' or 'lab': which buttons show. */
    setMode(mode) { if (TOUCH_MODES.includes(mode) && mode !== m) { m = mode; relayout(); } },
    /** The clock, in seconds, for telling a tap from a drag. */
    tick(t) { now = t; },
    start(id, x, y) {
      const b = hit(x, y);
      if (b) {
        touches.set(id, { role: 'button', button: b, x, y });
        if (b.kind === 'hold') { held.add(b.id); pressed.push(b.id); }
        else if (b.kind === 'press') pressed.push(b.id);
        else if (toggled.has(b.id)) toggled.delete(b.id); else toggled.add(b.id);
      } else if (x < w * STICK_SIDE && ![...touches.values()].some((t) => t.role === 'stick')) {
        touches.set(id, { role: 'stick', ox: x, oy: y, x, y, t0: now, moved: 0 });
      } else {
        touches.set(id, { role: 'look', x, y, x0: x, y0: y, t0: now, moved: 0 });
      }
    },
    move(id, x, y) {
      const t = touches.get(id);
      if (!t) return;
      if (t.role === 'stick') {
        let dx = x - t.ox, dy = y - t.oy;
        const l = Math.hypot(dx, dy);
        if (l > STICK_RADIUS) { dx *= STICK_RADIUS / l; dy *= STICK_RADIUS / l; }
        t.x = t.ox + dx; t.y = t.oy + dy;
        t.moved = Math.max(t.moved, l);
        mx = dx / STICK_RADIUS; mz = -dy / STICK_RADIUS;
        return;
      }
      if (t.role === 'look') { lookDX += x - t.x; lookDY += y - t.y; t.moved = Math.max(t.moved, Math.hypot(x - t.x0, y - t.y0)); }
      t.x = x; t.y = y;
    },
    end(id) {
      const t = touches.get(id);
      if (!t) return;
      touches.delete(id);
      if (t.role === 'stick') { mx = 0; mz = 0; }
      // A quick touch that hardly moves is a tap, on the stick's side too (a part can be anywhere).
      if ((t.role === 'look' || t.role === 'stick') && t.moved < TAP_MOVE && now - t.t0 < TAP_TIME) taps.push(t.role === 'stick' ? { x: t.ox, y: t.oy } : { x: t.x, y: t.y });
      if (t.role === 'button' && t.button.kind === 'hold' && !heldBy(t.button.id)) held.delete(t.button.id);
    },
    cancelAll() { touches.clear(); held.clear(); mx = 0; mz = 0; lookDX = 0; lookDY = 0; taps.length = 0; pressed = []; },
    read() {
      const r = { mx, mz, lookDX, lookDY, held: new Set(held), pressed, toggled: new Set(toggled), taps: taps.splice(0) };
      lookDX = 0; lookDY = 0; pressed = [];
      return r;
    },
  };
}

/**
 * Copy one read of the tracker into the command state. A tap becomes an act aimed at the finger
 * (state.tap, in normalised device coordinates); Pour holds `act` (acting) down while it is held.
 * opts: {width, height, onPause, memo} (memo: an object kept between frames).
 */
export function touchToCommand(r, state, { width = 1, height = 1, onPause, memo = {} } = {}) {
  state.mx = r.mx; state.mz = r.mz;
  state.run = r.toggled.has('run') || (Math.hypot(r.mx, r.mz) > 0.97 && r.mz > 0.5);
  state.lookDX += r.lookDX * 2.2; state.lookDY += r.lookDY * 2.2;
  if (r.taps.length) {
    const t = r.taps[r.taps.length - 1];
    state.press.add('act');
    state.tap = { px: t.x, py: t.y, x: (t.x / width) * 2 - 1, y: 1 - (t.y / height) * 2 };
  }
  for (const p of r.pressed) {
    if (PRESS[p]) state.press.add(PRESS[p]);
    if (p === 'pause') onPause?.();
    if (p === 'further') state.reach = (state.reach || 0) + 1;
    if (p === 'nearer') state.reach = (state.reach || 0) - 1;
  }
  const pouring = r.held.has('pour');
  if (pouring !== !!memo.pouring) { state.act = pouring; memo.pouring = pouring; }
  return state;
}

/** The nearest item whose box the ray ({origin, dir}) strikes, or null. */
export function itemAlong(world, ray) {
  if (!ray?.origin || !ray?.dir) return null;
  const d = norm(ray.dir);
  let best = null, bt = Infinity;
  for (const it of world?.items ?? []) {
    const def = defOf(world.defs, it.defId);
    const size = def?.size ?? it.size;
    if (!size || !it.pos) continue;
    const h = rotatedHalf(scale(size, 0.5), it.quat ?? { x: 0, y: 0, z: 0, w: 1 });
    const t = rayBox(ray.origin, d, { min: sub(it.pos, h), max: add(it.pos, h) });
    if (Number.isFinite(t) && t < bt) { bt = t; best = it; }
  }
  return best;
}

/**
 * A tap's work with the hands. tap: {x, y} in normalised device coordinates (from the command).
 * ctx: {hands, world, rayAt(x, y) -> {origin, dir}, itemAt?(world, ray) -> item}. Holding nothing,
 * a tap on a part picks it up; holding something, a tap on a place puts it there (onto a part it
 * fits, or on top of the bench). Returns {kind: 'pickUp'|'place'|'none', ok, why?, item?, target?}.
 */
export function tapToHands(tap, { hands, world, rayAt, itemAt = itemAlong } = {}) {
  if (!tap || !hands || !world || !rayAt) return { kind: 'none', ok: false };
  const ray = rayAt(tap.x, tap.y);
  if (!ray) return { kind: 'none', ok: false };
  if (hands.held) {
    const target = placeTarget(world, ray, hands.held);
    if (!target) return { kind: 'place', ok: false, why: 'There is nowhere there to put it: tap the top of the bench, or a part it fits.' };
    return { kind: 'place', ...hands.place(world, target), target };
  }
  const item = itemAt(world, ray);
  if (!item) return { kind: 'pickUp', ok: false, why: 'There is nothing there to pick up.' };
  return { kind: 'pickUp', ...hands.pickUp(world, item), item };
}

/**
 * A mouse or pen on the phone's controls (?touch on a computer): pointer events into the tracker,
 * as fingers are. A finger's own pointer events are left to the touch events, so a touch is never
 * counted twice. now(): the clock in seconds. Returns a function that unbinds.
 */
export function bindPointerInput(layer, tracker, { now = () => performance.now() / 1000 } = {}) {
  const down = new Set();
  const mine = (e) => e.pointerType && e.pointerType !== 'touch';
  const on = (type, fn) => { const h = (e) => { if (!mine(e)) return; e.preventDefault?.(); tracker.tick(now()); fn(`p${e.pointerId}`, e.clientX, e.clientY, e); }; layer.addEventListener(type, h); return () => layer.removeEventListener(type, h); };
  const off = [
    on('pointerdown', (id, x, y, e) => { if (e.button != null && e.button !== 0) return; down.add(id); try { layer.setPointerCapture?.(e.pointerId); } catch { /* not ours to capture */ } tracker.start(id, x, y); }),
    on('pointermove', (id, x, y) => { if (down.has(id)) tracker.move(id, x, y); }),
    on('pointerup', (id) => { if (down.delete(id)) tracker.end(id); }),
    on('pointercancel', (id) => { if (down.delete(id)) tracker.end(id); }),
  ];
  return () => off.forEach((f) => f());
}

export function attachTouch(layer, { onPause } = {}) {
  const tracker = createTouchTracker({ width: innerWidth, height: innerHeight });
  const memo = {};
  layer.hidden = false;
  const base = document.createElement('div'); base.className = 'stick-base';
  const knob = document.createElement('div'); knob.className = 'stick-knob';
  layer.append(base, knob);
  const els = new Map();
  function layout() {
    tracker.resize(innerWidth, innerHeight);
    const ids = new Set(tracker.buttons.map((b) => b.id));
    for (const [id, el] of els) el.style.display = ids.has(id) ? '' : 'none';
    for (const b of tracker.buttons) {
      let el = els.get(b.id);
      if (!el) {
        el = document.createElement('div');
        el.className = `tbtn tbtn-${b.id}`; el.textContent = LABEL[b.id]; el.title = TITLE[b.id];
        el.setAttribute('role', 'button'); el.setAttribute('aria-label', TITLE[b.id]);
        layer.appendChild(el); els.set(b.id, el);
      }
      const words = LABEL[b.id].length > 1;
      Object.assign(el.style, { display: '', left: `${b.x - b.r}px`, top: `${b.y - b.r}px`, width: `${b.r * 2}px`, height: `${b.r * 2}px`, fontSize: `${Math.round(b.r * (words ? 0.42 : 0.8))}px` });
    }
  }
  layout();
  addEventListener('resize', layout);

  const each = (e, fn) => { e.preventDefault(); tracker.tick(performance.now() / 1000); for (const t of e.changedTouches) fn(t.identifier, t.clientX, t.clientY); };
  layer.addEventListener('touchstart', (e) => each(e, tracker.start), { passive: false });
  layer.addEventListener('touchmove', (e) => each(e, tracker.move), { passive: false });
  layer.addEventListener('touchend', (e) => each(e, tracker.end), { passive: false });
  layer.addEventListener('touchcancel', (e) => each(e, tracker.end), { passive: false });
  bindPointerInput(layer, tracker); // a mouse on ?touch
  addEventListener('blur', () => tracker.cancelAll());

  return {
    tracker,
    /** Copy this frame's touches into the command state. */
    apply(state) {
      const r = tracker.read();
      touchToCommand(r, state, { width: innerWidth, height: innerHeight, onPause, memo });
      for (const [id, el] of els) el.classList.toggle('on', r.held.has(id) || r.toggled.has(id));
      const s = tracker.stick;
      base.style.display = knob.style.display = s ? 'block' : 'none';
      if (s) {
        base.style.transform = `translate(${s.ox - 60}px, ${s.oy - 60}px)`;
        knob.style.transform = `translate(${s.x - 26}px, ${s.y - 26}px)`;
      }
    },
    /** 'walk', 'bench' or 'lab': the buttons for where the inventor is. */
    setMode(mode) { tracker.setMode(mode); layout(); },
    get mode() { return tracker.mode; },
    release() { tracker.cancelAll(); },
    show(on) { layer.hidden = !on; if (!on) tracker.cancelAll(); },
  };
}
