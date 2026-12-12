// Quality tiers, adapted from Boarding Party's lighting QUALITY table.
//   high: Mac. Post-processing allowed, full pixel ratio.
//   low:  phones. Straight to the screen, no post.
//   pi:   ?pi, the Raspberry Pi 5. Low, plus a 30 fps cap, a 0.75 scale canvas and at most 18 germs drawn.
// post: bloom/tone post-processing is allowed; pixelScale: share of the device pixel ratio drawn; fpsCap: frames per
// second at most; germCap: germs alive/drawn at once in Defenders; motes: drifting particles; maxPixelRatio: ceiling on devicePixelRatio.
export const QUALITY = Object.freeze({
  high: Object.freeze({ post: true, pixelScale: 1, fpsCap: 60, germCap: 40, motes: 2400, maxPixelRatio: 2 }),
  low: Object.freeze({ post: false, pixelScale: 1, fpsCap: 60, germCap: 24, motes: 700, maxPixelRatio: 1.25 }),
  pi: Object.freeze({ post: false, pixelScale: 0.75, fpsCap: 30, germCap: 18, motes: 250, maxPixelRatio: 1 }),
});

/** Which tier a device gets. ?pi always means 'pi'; otherwise a touch device is 'low' and the rest 'high'. */
export function pickQuality({ touch = false, pi = false } = {}) {
  if (pi) return 'pi';
  return touch ? 'low' : 'high';
}
