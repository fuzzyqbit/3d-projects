// The abstract actions every input device maps to, so the game never asks "which key": it reads `state`.
//   moveX (right +), moveY (forward +): -1..1.   lookX/lookY: pending look delta in pixels (consumeLook takes and clears it).
//   dash, slam, engulf, interact: held flags (a game that wants one-shot edges compares with last frame).

export const ACTION_NAMES = ['dash', 'slam', 'engulf', 'interact'];

/** Desktop: which key (or mouse button) does each action. Movement is WASD / arrows (MOVE_KEYS), look is the mouse. */
export const KEYMAP = { dash: 'Space', slam: 'Mouse0', engulf: 'KeyE', interact: 'KeyF' };
/** Extra keys that do the same as KEYMAP's (Q slams too, for a mouse that is not captured). */
export const ALT_KEYS = { KeyQ: 'slam' };
export const MOVE_KEYS = { forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };

/**
 * Touch: one button per action, anchored to the bottom-right corner (offsets in px from the right/bottom edge, r the radius).
 * The stick is the left 40% of the screen, and a drag anywhere else looks around. Every action is reachable by thumb.
 */
export const TOUCH_LAYOUT = {
  slam: { kind: 'hold', label: '💥', right: 100, bottom: 100, r: 50, look: true },
  dash: { kind: 'hold', label: '⇢', right: 205, bottom: 70, r: 34 },
  engulf: { kind: 'hold', label: '◯', right: 170, bottom: 170, r: 34 },
  interact: { kind: 'hold', label: '✋', right: 70, bottom: 210, r: 28 },
};

/** The touch buttons placed for a screen of w x h: [{id, kind, label, x, y, r, look}]. */
export function layoutButtons(w, h) {
  return ACTION_NAMES.map((id) => {
    const c = TOUCH_LAYOUT[id];
    return { id, kind: c.kind, label: c.label, x: w - c.right, y: h - c.bottom, r: c.r, look: !!c.look };
  });
}

export function createActions() {
  const state = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, dash: false, slam: false, engulf: false, interact: false };
  const known = new Set(ACTION_NAMES);
  return {
    state,
    press(name) { if (known.has(name)) state[name] = true; },
    release(name) { if (known.has(name)) state[name] = false; },
    addLook(dx, dy) { state.lookX += dx; state.lookY += dy; },
    /** The look accumulated since the last call, then zero. */
    consumeLook() {
      const r = { x: state.lookX, y: state.lookY };
      state.lookX = 0; state.lookY = 0;
      return r;
    },
  };
}
