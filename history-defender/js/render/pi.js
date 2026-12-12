// Pi mode: ?pi (also ?pi=1; ?pi=0 or ?pi=off is no Pi mode). For a Raspberry Pi 5 in a kiosk at
// 800x480, where the GPU idles and one renderer thread is the limit: the cost is JavaScript, a
// frame's scene-graph walk and draw calls, not pixels. Pi mode implies quality=low and then only
// ever takes cost away: it never changes a rule of the game.
//
//   fps          the page draws at most this often (30). The field still steps at its own fixed 1/60 s,
//                twice to a drawn frame, so the game plays the same; only the drawing is halved.
//   pixelRatio   the canvas is drawn at this fraction of the screen's pixels and stretched (0.75).
//   flatFigures  a figure's bones carry one skinned mesh a material in place of one mesh a bone
//                and a material: a Collector goes from 29 draw calls to about 5, a guard from 39 to 14.
//   lodScale     the distance at which a figure turns to its plain version is scaled by this.
//   chunks       a world's terrain and clutter are built in bigger chunks (render/world-kit/builder.js CHUNKS_PI): fewer draw calls.
//
// ?fps=<n> (20..60) with ?pi changes the cap; ?pi&fps=60 draws every frame.

/** The settings of Pi mode. Frozen: a page reads them, never changes them. */
export const PI_SETTINGS = Object.freeze({ fps: 30, pixelRatio: 0.75, flatFigures: true, lodScale: 0.55 });

/** Whether a page's query string asks for Pi mode. */
export function isPi(search = '') {
  const v = new URLSearchParams(search).get('pi');
  return v !== null && v !== '0' && v !== 'off' && v !== 'false';
}

/** The settings for a page's query string: null when it is not Pi mode, else PI_SETTINGS (with ?fps=). */
export function piSettings(search = '') {
  if (!isPi(search)) return null;
  const f = Number(new URLSearchParams(search).get('fps'));
  return f >= 20 && f <= 60 ? Object.freeze({ ...PI_SETTINGS, fps: Math.round(f) }) : PI_SETTINGS;
}

let current;
/** The settings of the page being run (read once from its address; null off a page or without ?pi). */
export function pi() {
  if (current === undefined) current = piSettings(globalThis.location?.search ?? '');
  return current;
}
/** (Checking and tests only.) Set what pi() answers, or undefined to read the address again. */
export function setPi(settings) { current = settings; }

/**
 * Whether a frame is to be drawn now, for a page that draws at most `fps` times a second from
 * requestAnimationFrame. It learns the screen's own refresh interval (the shortest gap it sees)
 * and lets a frame through when it is within half of one of the target gap, so 60 Hz at 30 fps
 * draws every second frame, 120 Hz every fourth, and a screen that is slow already draws all.
 *   const pace = createPacer(30);  frame(now) { if (!pace.due(now)) return; ... }
 */
export function createPacer(fps = 30) {
  const gap = 1000 / fps;
  let last = -Infinity, prev = null, refresh = 1000 / 60;
  return {
    gap,
    due(now) {
      if (prev !== null) { const d = now - prev; if (d >= 4 && d < refresh) refresh = d; }
      prev = now;
      if (now - last < gap - refresh * 0.5) return false;
      last = now;
      return true;
    },
  };
}
