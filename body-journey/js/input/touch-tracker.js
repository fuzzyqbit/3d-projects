// Touch bookkeeping for the phone, with no DOM: which finger is the stick, which is looking, which holds which button.
// Fingers are tracked by identifier, so two thumbs work at once and a lifted or cancelled finger always lets go.
// Ported from Boarding Party (input/touch-tracker.js); the buttons now come from actions.js's TOUCH_LAYOUT.
import { layoutButtons } from './actions.js';

const STICK_RADIUS = 60, STICK_SIDE = 0.4;

export function createTouchTracker({ width, height }) {
  let w = width, h = height, buttons = layoutButtons(w, h);
  const touches = new Map(); // id -> {role:'stick'|'look'|'button', ...}
  const held = new Set(), pressed = new Set();
  let mx = 0, my = 0, lookDX = 0, lookDY = 0;

  let active = null; // null: every button works; else only the ids in this Set (a game that uses just some of them)
  const hit = (x, y) => buttons.find((b) => (!active || active.has(b.id)) && (x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r * 1.15) ** 2);
  const heldBy = (id) => [...touches.values()].some((t) => t.role === 'button' && t.button.id === id);

  return {
    get buttons() { return buttons; },
    get stick() { const s = [...touches.values()].find((t) => t.role === 'stick'); return s ? { ox: s.ox, oy: s.oy, x: s.x, y: s.y } : null; },
    /** Let only these buttons take touches (null: all). Fingers already down keep what they hold. */
    setActive(ids) { active = ids ? new Set(ids) : null; },
    resize(nw, nh) { w = nw; h = nh; buttons = layoutButtons(w, h); },
    start(id, x, y) {
      const b = hit(x, y);
      if (b) {
        touches.set(id, { role: 'button', button: b, x, y });
        held.add(b.id); pressed.add(b.id);
      } else if (x < w * STICK_SIDE && ![...touches.values()].some((t) => t.role === 'stick')) {
        touches.set(id, { role: 'stick', ox: x, oy: y, x, y });
      } else {
        touches.set(id, { role: 'look', x, y });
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
        mx = dx / STICK_RADIUS; my = -dy / STICK_RADIUS; // up on the screen is forward
        return;
      }
      if (t.role === 'look' || (t.role === 'button' && t.button.look)) { lookDX += x - t.x; lookDY += y - t.y; }
      t.x = x; t.y = y;
    },
    end(id) {
      const t = touches.get(id);
      if (!t) return;
      touches.delete(id);
      if (t.role === 'stick') { mx = 0; my = 0; }
      if (t.role === 'button' && !heldBy(t.button.id)) held.delete(t.button.id);
    },
    cancelAll() { touches.clear(); held.clear(); mx = 0; my = 0; lookDX = 0; lookDY = 0; },
    read() {
      const r = { mx, my, lookDX, lookDY, held: new Set(held), pressed: new Set(pressed) };
      lookDX = 0; lookDY = 0; pressed.clear();
      return r;
    },
  };
}
