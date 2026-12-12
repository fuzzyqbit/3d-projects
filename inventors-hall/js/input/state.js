// What the player's hands are doing, gathered from keyboard, mouse or touch, read once a frame.
// (Adapted from Boarding Party's state.js.)
export function createCommandState() {
  return { mx: 0, mz: 0, lookDX: 0, lookDY: 0, turn: 0, edgeTurn: 0, run: false, act: false, reach: 0, press: new Set(), tap: null };
}

/**
 * The command for this frame. One-shot presses are used once:
 *   act       the left click (or a tap): pick up, place, pour or turn
 *   acting    the left button is held down (for pouring and turning)
 *   rotate    right-click: +1 to turn the held part a step
 *   reach     the wheel: + further, - nearer (in notches)
 *   use       E: use the bench or the thing in front
 *   notebook  Tab
 *   tap       on a phone, where the finger tapped ({x, y} in normalised device coordinates, and
 *             {px, py} in pixels) for the act to aim at; null means aim at the middle of the view
 *   pour      a phone's Pour button was pressed (it also holds `acting` while it is held down)
 *   heat      a phone's Heat button
 *   leave     a phone's ✕: step back from the bench
 */
export function takeCommand(s, yaw, pitch) {
  const cmd = {
    mx: s.mx, mz: s.mz, yaw, pitch, run: !!s.run,
    act: s.press.has('act'), acting: !!s.act,
    rotate: s.press.has('rotate') ? 1 : 0,
    reach: s.reach || 0,
    use: s.press.has('use'), notebook: s.press.has('notebook'),
    tap: s.press.has('act') && s.tap ? { ...s.tap } : null,
    pour: s.press.has('pour'), heat: s.press.has('heat'), leave: s.press.has('leave'),
  };
  s.press.clear();
  s.reach = 0;
  s.tap = null;
  return cmd;
}

/** Drop what was pressed while play was stopped (paused, the notebook open), so it does not fire on carrying on. */
export function clearPresses(s) {
  s.press.clear();
  s.tap = null;
  s.reach = 0;
  s.lookDX = 0; s.lookDY = 0;
  return s;
}
