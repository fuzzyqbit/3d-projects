// What the player's hands are doing, gathered from keyboard, mouse or touch, read once a frame.
// (Adapted from Boarding Party's state.js.)
export function createCommandState() {
  return { mx: 0, mz: 0, lookDX: 0, lookDY: 0, turn: 0, edgeTurn: 0, run: false, act: false, ads: false, reload: false, squad: false, useHeld: false, reach: 0, press: new Set(), tap: null };
}

/**
 * The command for this frame, read for where the player is: `mode` is 'bench' (at a bench the hands
 * work the bench) or 'field' (walking and fighting). The same buttons mean different things:
 *   the left button     bench: `act` (one press) and `acting` (held)    field: `fire` (held)
 *   the right button    bench: `rotate` (one press)                     field: `ads` (held: down the sights)
 * and `click` is the left button's press in either (it closes a card). In the field only:
 *   reload    R (held or pressed)        squad    F held: the field toggles follow / hold on the press
 *   order     G, one press: go there, or all on my target
 *   useHeld   E held down (beside a downed mate it brings them round)
 * In either:
 *   mark      X, one press: "this does not belong", or "you are no local" with a person's card up
 *   casebook  Tab (also told as `notebook`, the name the bench code knows)
 * One-shot presses are used once:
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
export function takeCommand(s, yaw, pitch, mode = 'bench') {
  const bench = mode !== 'field', click = s.press.has('act');
  const cmd = {
    mx: s.mx, mz: s.mz, yaw, pitch, run: !!s.run,
    click, act: bench && click, acting: bench && !!s.act,
    rotate: bench && s.press.has('rotate') ? 1 : 0,
    fire: !bench && !!s.act, ads: !bench && !!s.ads,
    reload: !bench && (!!s.reload || s.press.has('reload')), squad: !bench && (!!s.squad || s.press.has('squad')), order: !bench && s.press.has('order'),
    mark: s.press.has('mark'),
    reach: s.reach || 0,
    use: s.press.has('use'), useHeld: !!s.useHeld, notebook: s.press.has('notebook'), casebook: s.press.has('notebook'),
    tap: click && s.tap ? { ...s.tap } : null,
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
