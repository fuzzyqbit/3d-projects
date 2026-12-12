// The phone's controls drawn over the game: a floating stick on the left, a look area on the right, and one button per
// action (input/actions.js TOUCH_LAYOUT). The bookkeeping is in touch-tracker.js; this file is the DOM around it.
import { createTouchTracker } from './touch-tracker.js';
import { ACTION_NAMES } from './actions.js';

export function attachTouch(layer, actions, { win = globalThis.window } = {}) {
  const tracker = createTouchTracker({ width: win.innerWidth, height: win.innerHeight });
  layer.hidden = false;
  const base = document.createElement('div'); base.className = 'stick-base';
  const knob = document.createElement('div'); knob.className = 'stick-knob';
  layer.append(base, knob);
  const els = new Map();
  function layout() {
    tracker.resize(win.innerWidth, win.innerHeight);
    for (const b of tracker.buttons) {
      let el = els.get(b.id);
      if (!el) { el = document.createElement('div'); el.className = `tbtn tbtn-${b.id}`; el.textContent = b.label; layer.appendChild(el); els.set(b.id, el); }
      Object.assign(el.style, { left: `${b.x - b.r}px`, top: `${b.y - b.r}px`, width: `${b.r * 2}px`, height: `${b.r * 2}px`, fontSize: `${Math.round(b.r * 0.8)}px` });
    }
  }
  layout();
  win.addEventListener('resize', layout);

  const each = (e, fn) => { e.preventDefault(); for (const t of e.changedTouches) fn(t.identifier, t.clientX, t.clientY); };
  layer.addEventListener('touchstart', (e) => each(e, tracker.start), { passive: false });
  layer.addEventListener('touchmove', (e) => each(e, tracker.move), { passive: false });
  layer.addEventListener('touchend', (e) => each(e, tracker.end), { passive: false });
  layer.addEventListener('touchcancel', (e) => each(e, tracker.end), { passive: false });
  win.addEventListener('blur', () => tracker.cancelAll());

  return {
    tracker,
    /** Copy this frame's touches into the actions; call once a frame. */
    apply() {
      const r = tracker.read();
      actions.state.moveX = r.mx; actions.state.moveY = r.my;
      actions.addLook(r.lookDX * 2.2, r.lookDY * 2.2);
      for (const n of ACTION_NAMES) {
        if (r.held.has(n)) actions.press(n); else actions.release(n);
        els.get(n)?.classList.toggle('on', r.held.has(n));
      }
      const s = tracker.stick;
      base.style.display = knob.style.display = s ? 'block' : 'none';
      if (s) {
        base.style.transform = `translate(${s.ox - 60}px, ${s.oy - 60}px)`;
        knob.style.transform = `translate(${s.x - 26}px, ${s.y - 26}px)`;
      }
    },
    release() { tracker.cancelAll(); },
    /** Show only these action buttons (null: all); the hidden ones stop taking touches too. */
    setButtons(names) {
      tracker.setActive(names);
      for (const [n, el] of els) el.hidden = !!names && !names.includes(n);
    },
    show(on) { layer.hidden = !on; if (!on) tracker.cancelAll(); },
  };
}
