// Quality: ?quality=low|high wins; phones and other touch screens get low. Low draws straight to
// the screen with no shadows, ambient occlusion or bloom, a smaller light pool and smaller
// textures. (Adapted from Boarding Party's lighting.js.)

import { piFromSearch, isPi, pi } from './pi.js';

/** 'low' or 'high' from the page's query string and whether the screen is a touch screen. ?pi (Pi mode, render/pi.js) is always low. */
export function chooseQuality(search = '', isTouch = false) {
  if (piFromSearch(search)) return 'low';
  const q = new URLSearchParams(search).get('quality');
  if (q === 'low' || q === 'high') return q;
  return isTouch ? 'low' : 'high';
}

/** Light pool sizes and costly features per quality. texture: the side of a painted surface tile. */
export const QUALITY = {
  high: { points: 10, spots: 3, shadowSize: 1024, post: true, motes: 2600, maxPixelRatio: 2, texture: 1024, antialias: false },
  low: { points: 5, spots: 0, shadowSize: 0, post: false, motes: 700, maxPixelRatio: 1.25, texture: 512, antialias: false },
};

/** A quality's settings; in Pi mode (render/pi.js) the light pool and the dust are smaller. */
export function qualityOf(name) {
  const q = QUALITY[name];
  return isPi() ? { ...q, points: Math.min(q.points, pi().points), motes: Math.round(q.motes * pi().motes) } : q;
}

/** The renderer's pixel ratio for a screen of device pixel ratio `dpr`: Pi mode draws small (a share of one pixel a pixel) and lets the screen stretch it. */
export function pixelRatioFor(name, dpr = 1) {
  return isPi() ? Math.max(0.25, Math.min(dpr, 1) * pi().scale) : Math.min(dpr, QUALITY[name].maxPixelRatio);
}

/** The side, in pixels, of a painted surface tile on this quality (Pi mode's own, smaller, one on low). */
export function tileSize(name) {
  return isPi() && name === 'low' ? pi().texture : QUALITY[name].texture;
}
