// The live scene behind the hub: the camera drifts slowly about inside the stomach (the prettiest world) so the first thing you
// see is the look of the game, not a menu on black.
import { ensureWorldSet } from './world-set.js';
import { placeCamera } from './camera-rig.js';

export function createBackdrop(env) {
  let time = 0;
  return {
    update(dt) {
      const set = ensureWorldSet(env);
      time += dt;
      set.show(1, 0.5);
      set.update(dt);
      const view = set.views[1];
      const t = 0.3 + 0.1 * Math.sin(time * 0.045) + 0.06 * Math.sin(time * 0.11);
      placeCamera(env.camera, view.frames.at(t), { time, look: { yaw: 0.35 * Math.sin(time * 0.09), pitch: -0.1 + 0.08 * Math.sin(time * 0.07) }, scale: 1 });
    },
  };
}
