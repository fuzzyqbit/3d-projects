// Keyboard and mouse on a Mac: WASD/arrows move, the mouse looks (under pointer lock), Space dashes, the left button
// slams, E engulfs, F interacts. Ported from Boarding Party (input/desktop.js); writes to abstract actions.
import { KEYMAP, MOVE_KEYS, ALT_KEYS } from './actions.js';

const KEY_TO_ACTION = { ...Object.fromEntries(Object.entries(KEYMAP).filter(([, k]) => !k.startsWith('Mouse')).map(([a, k]) => [k, a])), ...ALT_KEYS };
const MOUSE_TO_ACTION = Object.fromEntries(Object.entries(KEYMAP).filter(([, k]) => k.startsWith('Mouse')).map(([a, k]) => [Number(k.slice(5)), a]));

export function attachDesktop(canvas, actions, { onPause, onLock } = {}, { win = globalThis.window, doc = globalThis.document } = {}) {
  const keys = new Set();
  const any = (list) => list.some((c) => keys.has(c));
  const axes = () => {
    actions.state.moveY = (any(MOVE_KEYS.forward) ? 1 : 0) - (any(MOVE_KEYS.back) ? 1 : 0);
    actions.state.moveX = (any(MOVE_KEYS.right) ? 1 : 0) - (any(MOVE_KEYS.left) ? 1 : 0);
  };
  const locked = () => doc.pointerLockElement === canvas;
  // Where the browser refuses pointer lock (an embedded pane, some settings), play on with the free mouse.
  let free = false;
  const aiming = () => locked() || free;
  const refused = () => { free = true; if (canvas.style) canvas.style.cursor = 'crosshair'; };
  const release = () => {
    keys.clear(); axes();
    for (const a of Object.keys(KEYMAP)) actions.release(a);
  };

  const onKeyDown = (e) => {
    const a = KEY_TO_ACTION[e.code];
    if (a && !e.repeat) actions.press(a);
    keys.add(e.code);
    axes();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault?.();
  };
  const onKeyUp = (e) => {
    const a = KEY_TO_ACTION[e.code];
    if (a) actions.release(a);
    keys.delete(e.code); axes();
  };
  const onMove = (e) => { if (aiming()) actions.addLook(e.movementX || 0, e.movementY || 0); };
  const onDown = (e) => { const a = MOUSE_TO_ACTION[e.button]; if (a && aiming()) actions.press(a); };
  const onUp = (e) => { const a = MOUSE_TO_ACTION[e.button]; if (a) actions.release(a); };
  const onLockChange = () => { if (locked()) { free = false; onLock?.(); } else { release(); onPause?.(); } };
  const noMenu = (e) => e.preventDefault?.();

  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('keyup', onKeyUp);
  win.addEventListener('mousemove', onMove);
  win.addEventListener('mousedown', onDown);
  win.addEventListener('mouseup', onUp);
  win.addEventListener('blur', release);
  doc.addEventListener('pointerlockchange', onLockChange);
  doc.addEventListener('pointerlockerror', refused);
  canvas.addEventListener('contextmenu', noMenu);
  return {
    lock() { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(refused); else if (!canvas.requestPointerLock) refused(); },
    unlock() { if (locked()) doc.exitPointerLock(); },
    locked,
  };
}
