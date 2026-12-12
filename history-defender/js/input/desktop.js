// Keyboard and mouse on a Mac (adapted from Boarding Party's desktop.js): WASD to walk, Shift to
// run, the mouse to look under pointer lock (with the free mouse where the browser refuses it),
// left click to pick up, place, pour or turn, right-click to rotate the held part, the wheel to
// move it nearer or further, E to use, Tab for the casebook, Esc to pause. In the field the same
// left button fires and the right aims down the sights (input/state.js takeCommand reads them by
// where the player is); R recharges, F is the squad's follow or hold, G an order, X "this does
// not belong" or "you are no local". The free mouse does all of it where pointer lock is refused.
const PRESS = { KeyE: 'use', Tab: 'notebook', KeyG: 'order', KeyX: 'mark' };
export const WHEEL_STEP = 40;

export function attachDesktop(canvas, state, { onPause, onLock } = {}, { win = globalThis.window, doc = globalThis.document } = {}) {
  const keys = new Set();
  const axes = () => {
    state.mz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    state.mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    // The arrows turn, so the player can always face about even without the mouse.
    state.turn = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    state.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    state.reload = keys.has('KeyR'); state.squad = keys.has('KeyF'); state.useHeld = keys.has('KeyE');
  };
  const locked = () => doc.pointerLockElement === canvas;
  // Where the browser refuses pointer lock (an embedded pane, some settings), play on with the
  // free mouse: its movement still looks and its buttons still work.
  let free = false;
  const aiming = () => locked() || free;
  const refused = () => { free = true; if (canvas.style) canvas.style.cursor = 'crosshair'; };
  const release = () => { keys.clear(); axes(); state.edgeTurn = 0; state.act = false; state.ads = false; };

  const onKeyDown = (e) => {
    if (e.code === 'Escape') { if (free && !locked()) { release(); onPause?.(); } return; }
    if (PRESS[e.code] && !e.repeat) state.press.add(PRESS[e.code]);
    keys.add(e.code);
    axes();
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault?.();
  };
  const onKeyUp = (e) => { keys.delete(e.code); axes(); };
  const EDGE = 0.12; // the outer share of the window, each side, that keeps turning the free mouse
  const onMove = (e) => {
    if (!aiming()) return;
    state.lookDX += e.movementX || 0; state.lookDY += e.movementY || 0;
    state.edgeTurn = 0;
    if (free && !locked() && win.innerWidth > 0 && typeof e.clientX === 'number') {
      const f = e.clientX / win.innerWidth;
      if (f < EDGE) state.edgeTurn = -(EDGE - f) / EDGE;
      else if (f > 1 - EDGE) state.edgeTurn = (f - (1 - EDGE)) / EDGE;
    }
  };
  const onDown = (e) => {
    if (!aiming()) return;
    if (e.button === 0) { state.act = true; state.press.add('act'); }
    if (e.button === 2) { state.ads = true; state.press.add('rotate'); e.preventDefault?.(); }
  };
  const onUp = (e) => { if (e.button === 0) state.act = false; if (e.button === 2) state.ads = false; };
  const onLockChange = () => { if (locked()) { free = false; onLock?.(); } else { release(); onPause?.(); } };
  let wheelAcc = 0;
  const onWheel = (e) => {
    if (!aiming()) return;
    e.preventDefault?.();
    wheelAcc += (e.deltaY || 0) * (e.deltaMode === 1 ? 33 : 1);
    // A notch (or a trackpad's worth of small deltas) moves the held part one step.
    while (Math.abs(wheelAcc) >= WHEEL_STEP) { const s = Math.sign(wheelAcc); state.reach -= s; wheelAcc -= s * WHEEL_STEP; }
  };
  const noMenu = (e) => e.preventDefault();

  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('keyup', onKeyUp);
  win.addEventListener('mousemove', onMove);
  win.addEventListener('mousedown', onDown);
  win.addEventListener('mouseup', onUp);
  win.addEventListener('wheel', onWheel, { passive: false });
  win.addEventListener('blur', release);
  doc.addEventListener('pointerlockchange', onLockChange);
  doc.addEventListener('pointerlockerror', refused);
  canvas.addEventListener('contextmenu', noMenu);
  return {
    lock() { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(refused); else if (!canvas.requestPointerLock) refused(); },
    unlock() { if (locked()) doc.exitPointerLock(); },
    locked,
    get free() { return free; },
  };
}
