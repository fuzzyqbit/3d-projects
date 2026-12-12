// The phone's controls drawn over the game, held sideways (Inventors' Hall's touch.js with the hold,
// press and toggle buttons of Boarding Party's touch-tracker.js folded in): a floating stick under
// the left thumb to walk (pushed far forward, to run), drag anywhere else to look, and a quick tap
// that does not drag (anywhere, the stick's side too) to close a card, or at a bench to pick up
// whatever is under the finger or put down what is held where the finger is.
//
// The buttons sit on the right and change with where the agent is:
//   walk   Use (talk, read, step up to a bench), Mark ("this does not belong", or "you are no
//          local" with a person's card up: there only when the page says something can be marked),
//          Squad (follow or hold), the casebook and pause;
//   fight  Fire under the thumb (held; the thumb sliding on it also looks), Aim (on or off),
//          Recharge, Squad and Order (go there, or all on my target), Use (held beside a squadmate
//          who is down, it brings them round) and pause;
//   bench  Use (do the step), rotate the held part, two small arrows to come nearer or stand back,
//          and ✕ to step back from the bench; at a lab bench, Pour (pours while held) and Heat too.
//
// The tracker is pure bookkeeping with no DOM, so it can be tested; touchToCommand turns what it
// read into the command state (input/state.js); tapToHands does a tap's work with the hands
// (core/hands.js); attachTouch is the DOM round them.
import { placeTarget } from '../core/snap.js';
import { defOf } from '../core/mech/fixtures.js';
import { rayBox, rotatedHalf, scale, sub, add, norm } from '../core/vec.js';

const STICK_RADIUS = 60, STICK_SIDE = 0.4, TAP_MOVE = 12, TAP_TIME = 0.3;

// Glyphs as Inventors' Hall and Boarding Party drew them; Mark is new, and a word as Use is.
const LABEL = { use: 'Use', mark: 'Mark', fire: '◎', aim: '⊕', reload: '↻', squad: '⚑', order: '➤', casebook: '✎', rotate: '⟳', pause: 'Ⅱ', pour: 'Pour', heat: 'Heat', nearer: '▼', further: '▲', leave: '✕' };
const TITLE = { use: 'Use', mark: 'This does not belong', fire: 'Fire the stun blaster (hold)', aim: 'Aim down the sights', reload: 'Recharge the blaster', squad: 'Squad: follow or hold', order: 'Squad: go there, or all on my target', casebook: 'Casebook', rotate: 'Turn what you hold', pause: 'Pause', pour: 'Pour (hold)', heat: 'Heat', nearer: 'Bring it nearer', further: 'Send it further', leave: 'Step back from the bench' };
// What a button's press is called in the command state (the casebook is Tab's `notebook` there).
const PRESS = { use: 'use', mark: 'mark', reload: 'reload', squad: 'squad', order: 'order', casebook: 'notebook', rotate: 'rotate', pour: 'pour', heat: 'heat', leave: 'leave' };
export const TOUCH_MODES = ['walk', 'fight', 'bench', 'lab'];

/** The phone's controls in words, for the title and pause cards: [what to touch, what it does]. */
export const TOUCH_HELP = Object.freeze([
  ['Left thumb', 'walk; push far forward to run'],
  ['Drag', 'look'],
  [LABEL.use, 'talk to someone, read what you find; at the bench, do the step; held beside a squadmate who is down, bring them round'],
  [LABEL.mark, '“this does not belong”; with someone’s card up, “you are no local”'],
  [LABEL.fire, 'in a fight: fire the stun blaster (hold it; slide the thumb to aim)'],
  [LABEL.aim, 'aim down the sights, on or off'],
  [LABEL.reload, 'recharge the blaster'],
  [LABEL.squad, 'the squad: follow or hold'],
  [LABEL.order, 'the squad: go there, or all on my target'],
  [LABEL.casebook, 'the casebook'],
  ['Tap', 'close a card; at the bench, pick up, place, pour'],
  [LABEL.leave, 'step back from the bench'],
  [LABEL.pause, 'pause'],
].map(Object.freeze));

/**
 * The buttons for a screen w x h (px) in a mode: 'walk', 'fight', 'bench' (at a workbench) or 'lab'
 * (at a lab bench). Kinds: hold (down while touched, and a press when it starts), press (one shot),
 * toggle (on/off). `look`: a thumb sliding on it turns the view as a drag does. All of them sit on
 * the right, clear of the stick's side. opts.mark: there is something that can be marked (walking only).
 */
export function layoutButtons(w, h, mode = 'walk', { mark = false } = {}) {
  const k = Math.max(0.85, Math.min(1.25, h / 390)); // a little bigger on a tablet
  const at = (id, kind, dx, dy, r, more) => ({ id, kind, x: w - dx * k, y: dy < 0 ? h + dy * k : dy * k, r: r * k, ...more });
  const b = [at('pause', 'press', 40, 40, 23)];
  if (mode === 'fight') {
    // Boarding Party's fight: Fire under the right thumb, the rest in an arc round it. Use is held
    // (it brings a squadmate round), so it is out of the way of a stray thumb.
    b.push(at('fire', 'hold', 100, -110, 50, { look: true }), at('aim', 'toggle', 205, -70, 32), at('use', 'hold', 290, -70, 30),
      at('reload', 'hold', 200, -162, 28), at('squad', 'hold', 60, -225, 28), at('order', 'press', 135, -225, 28));
    return b;
  }
  b.push(at('use', 'hold', 90, -100, 44));
  if (mode === 'walk') {
    b.push(at('squad', 'hold', 60, -225, 28), at('casebook', 'press', 100, 40, 24));
    if (mark) b.push(at('mark', 'press', 190, -70, 32));
    return b;
  }
  // At a bench (Inventors' Hall's): rotate, nearer and further, and ✕ to step back.
  b.push(at('rotate', 'press', 190, -70, 32), at('further', 'press', 285, -125, 24), at('nearer', 'press', 285, -60, 24), at('leave', 'press', 160, 40, 24));
  if (mode === 'lab') b.push(at('pour', 'hold', 200, -170, 32), at('heat', 'press', 75, -210, 30));
  return b;
}

export function createTouchTracker({ width, height, mode = 'walk', mark = false }) {
  let w = width, h = height, m = TOUCH_MODES.includes(mode) ? mode : 'walk', canMark = !!mark, buttons = layoutButtons(w, h, m, { mark: canMark });
  const touches = new Map(); // id -> {role:'stick'|'look'|'button', ...}
  const held = new Set(), toggled = new Set(), taps = [];
  let pressed = []; // this frame's presses, in order (the same button twice counts twice)
  let mx = 0, mz = 0, lookDX = 0, lookDY = 0, now = 0;

  const hit = (x, y) => buttons.find((b) => (x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r * 1.15) ** 2);
  const heldBy = (id) => [...touches.values()].some((t) => t.role === 'button' && t.button.id === id);
  const relayout = () => {
    buttons = layoutButtons(w, h, m, { mark: canMark });
    // A button that has gone lets go of its touches (a thumb still down on Fire as the fight ends fires nothing more, and looks no more).
    for (const [id, t] of touches) if (t.role === 'button' && !buttons.some((b) => b.id === t.button.id)) { touches.delete(id); held.delete(t.button.id); }
    for (const id of [...toggled]) if (!buttons.some((b) => b.id === id)) toggled.delete(id);
  };

  return {
    get buttons() { return buttons; },
    /** The button at a point of the screen, if one is there. */
    buttonAt: (x, y) => hit(x, y) ?? null,
    get mode() { return m; },
    get stick() { const s = [...touches.values()].find((t) => t.role === 'stick'); return s ? { ox: s.ox, oy: s.oy, x: s.x, y: s.y } : null; },
    resize(nw, nh) { w = nw; h = nh; relayout(); },
    get mark() { return canMark; },
    /** 'walk', 'fight', 'bench' or 'lab': which buttons show. An unknown mode changes nothing. */
    setMode(mode) { if (TOUCH_MODES.includes(mode) && mode !== m) { m = mode; relayout(); } },
    /** Whether there is something that can be marked: Mark shows only then (and only walking). */
    setMark(on) { if (!!on !== canMark) { canMark = !!on; relayout(); } },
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
      else if (t.role === 'button' && t.button.look) { lookDX += x - t.x; lookDY += y - t.y; } // the firing thumb aims too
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
 * (state.tap, in normalised device coordinates). What is held is written when it changes, so a
 * keyboard beside the phone's buttons (?touch on a computer) is not fought over: Fire and Pour hold
 * `act` down (a shot in the field, pouring at the bench), Aim holds `ads`, Recharge `reload`, Squad
 * `squad` and Use `useHeld` (the field's fixed step may not fall in the frame a thumb came down).
 * opts: {width, height, onPause, memo} (memo: an object kept between frames).
 */
export function touchToCommand(r, state, { width = 1, height = 1, onPause, memo = {} } = {}) {
  state.mx = r.mx; state.mz = r.mz;
  state.run = Math.hypot(r.mx, r.mz) > 0.97 && r.mz > 0.5;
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
  const hold = (key, on) => { if (on !== !!memo[key]) { memo[key] = on; state[key] = on; } };
  hold('act', r.held.has('fire') || r.held.has('pour'));
  hold('ads', r.toggled.has('aim'));
  hold('reload', r.held.has('reload'));
  hold('squad', r.held.has('squad'));
  hold('useHeld', r.held.has('use'));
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
 * The layer of the phone's controls lies over the whole page, a card's own buttons included ("That
 * is not right" on a person's card). Of the elements at a point, top first (document.elementsFromPoint),
 * the button under the layer that a touch there should press, or null: only the first thing under
 * the layer counts, and only if it is a button or says what it does (data-act), or is inside one.
 */
export function pressableUnder(stack, layer) {
  const top = (stack ?? []).find((el) => el !== layer && !layer?.contains?.(el));
  return top?.closest?.('button, [data-act]') ?? null;
}

/**
 * The tracker as the fingers reach it: a touch on one of the phone's own buttons is the tracker's;
 * else a touch on a button under the layer (under(x, y) -> element or null) presses that button if
 * the finger lifts while still on it, and is nothing to the tracker (so it is not also a tap that
 * closes the card); anything else is the tracker's, as before.
 */
export function passThrough(tracker, under) {
  const through = new Map(); // id -> {el, x, y}
  return {
    tick: (t) => tracker.tick(t),
    start(id, x, y) {
      const el = tracker.buttonAt(x, y) ? null : under(x, y);
      if (el) through.set(id, { el, x, y }); else tracker.start(id, x, y);
    },
    move(id, x, y) { const t = through.get(id); if (t) { t.x = x; t.y = y; } else tracker.move(id, x, y); },
    end(id) {
      const t = through.get(id);
      if (!t) { tracker.end(id); return; }
      through.delete(id);
      if (under(t.x, t.y) === t.el) t.el.click();
    },
    /** A finger the system took away: it lets go, and presses nothing. */
    cancel(id) { if (!through.delete(id)) tracker.end(id); },
    cancelAll() { through.clear(); tracker.cancelAll(); },
  };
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
    on('pointercancel', (id) => { if (down.delete(id)) (tracker.cancel ?? tracker.end)(id); }),
  ];
  return () => off.forEach((f) => f());
}

const CSS = `
.tbtn-fire { border-color: rgba(150, 205, 255, 0.6); background: rgba(16, 26, 40, 0.42); }
.tbtn-fire.on { background: rgba(120, 190, 255, 0.42); border-color: rgba(190, 225, 255, 0.9); }
.tbtn-mark { border-color: rgba(212, 164, 90, 0.75); }
/* The fight's scanner ring and charge stand left of the top row (pause and the casebook), not under it. */
body.touch .fhud .gear { right: var(--tbtn-top, 136px); }
/* The mission's notices (a find, a sneak's line put right) come up from the bottom left, where no button is: on the right they lay under the fight's buttons. A thumb on the stick goes through them. */
body.touch .mis-notes { right: auto; left: max(12px, env(safe-area-inset-left)); top: auto; bottom: 10px; flex-direction: column-reverse; width: min(336px, 40vw); }
`;

/** How far in from the right edge the top row of buttons reaches (px), so the HUD's corner can stand clear of it in every mode. */
export function topRowReach(w, h) {
  const row = layoutButtons(w, h, 'walk').filter((b) => b.y - b.r < 70);
  return Math.ceil(w - Math.min(...row.map((b) => b.x - b.r)) + 10);
}

export function attachTouch(layer, { onPause } = {}) {
  const tracker = createTouchTracker({ width: innerWidth, height: innerHeight });
  const memo = {};
  layer.hidden = false;
  if (!document.getElementById('touch-style')) {
    const st = document.createElement('style');
    st.id = 'touch-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const base = document.createElement('div'); base.className = 'stick-base';
  const knob = document.createElement('div'); knob.className = 'stick-knob';
  layer.append(base, knob);
  const els = new Map();
  function layout() {
    tracker.resize(innerWidth, innerHeight);
    document.body.style.setProperty('--tbtn-top', `${topRowReach(innerWidth, innerHeight)}px`);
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

  // The fingers reach the tracker past whatever button of a card lies under the layer.
  const io = passThrough(tracker, (x, y) => pressableUnder(document.elementsFromPoint?.(x, y), layer));
  const each = (e, fn) => { e.preventDefault(); io.tick(performance.now() / 1000); for (const t of e.changedTouches) fn(t.identifier, t.clientX, t.clientY); };
  layer.addEventListener('touchstart', (e) => each(e, io.start), { passive: false });
  layer.addEventListener('touchmove', (e) => each(e, io.move), { passive: false });
  layer.addEventListener('touchend', (e) => each(e, io.end), { passive: false });
  layer.addEventListener('touchcancel', (e) => each(e, io.cancel), { passive: false });
  bindPointerInput(layer, io); // a mouse on ?touch
  addEventListener('blur', () => io.cancelAll());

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
    /** 'walk', 'fight', 'bench' or 'lab': the buttons for where the agent is (the page says so every frame; the buttons are laid out again only on a change). */
    setMode(mode) { const was = tracker.mode; tracker.setMode(mode); if (tracker.mode !== was) layout(); },
    get mode() { return tracker.mode; },
    /** Whether anything can be marked here: Mark is drawn only then. */
    setMark(on) { if (!!on !== tracker.mark) { tracker.setMark(on); layout(); } },
    release() { io.cancelAll(); },
    show(on) { layer.hidden = !on; if (!on) io.cancelAll(); },
  };
}
