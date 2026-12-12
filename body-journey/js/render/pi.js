// Pi mode (?pi): the game for a Raspberry Pi 5 on an 800x480 screen (Chromium kiosk). There the graphics chip is hardly
// busy; the page's one main thread is the limit, so it goes to submitting draw calls and walking the scene. Pi mode only
// makes that cheaper and never touches a rule. Ported from Boarding Party (render/pi.js), trimmed to what Body Journey uses.
//
//   ?pi implies quality 'pi' (render/quality.js): a frame cap of 30, the canvas drawn at 0.75 scale (the HUD stays sharp:
//   it is not in the canvas), no post-processing, at most 18 germs drawn, and transparent two-sided things drawn in one
//   pass (pi-boot.js).

export const isPi = (search = globalThis.location?.search ?? '') => new URLSearchParams(search).has('pi');

export const PI = Object.freeze({
  fps: 30,
  pixelScale: 0.75,
  /** At most this many germs are drawn at once. */
  germCap: 18,
});

/** Whether a frame arriving at `now` (ms) is drawn under a cap of `fps`, the last having been drawn at `last` (a little slack for the display's jitter). */
export const frameDue = (now, last, fps) => now < last || now - last >= 1000 / fps - 5; // (a clock that stepped back draws)
