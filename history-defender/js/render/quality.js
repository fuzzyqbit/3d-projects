// Quality: ?quality=low|high wins; phones and other touch screens get low. Low draws straight to
// the screen with no shadows, ambient occlusion or bloom, a smaller light pool and smaller
// textures. (Adapted from Boarding Party's lighting.js.)
import { isPi } from './pi.js';

/** 'low' or 'high' from the page's query string and whether the screen is a touch screen. ?pi (Pi mode, render/pi.js) is low. */
export function chooseQuality(search = '', isTouch = false) {
  if (isPi(search)) return 'low';
  const q = new URLSearchParams(search).get('quality');
  if (q === 'low' || q === 'high') return q;
  return isTouch ? 'low' : 'high';
}

/** Light pool sizes and costly features per quality. texture: the side of a painted surface tile. */
export const QUALITY = {
  high: { points: 10, spots: 3, shadowSize: 1024, post: true, motes: 2600, maxPixelRatio: 2, texture: 1024, antialias: false },
  low: { points: 5, spots: 0, shadowSize: 0, post: false, motes: 700, maxPixelRatio: 1.25, texture: 512, antialias: false },
};
