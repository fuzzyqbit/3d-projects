// All the Journey's worlds, built once, end to end: the mouth, then the stomach slid onto the end of its path. The hub's
// backdrop and the Journey share them. Only the world the ship is in (and its neighbour, near the join) is drawn.
import { WORLDS, WORLD_ORDER, CHAPTER_STARTS, joinWorlds } from '../core/worlds/index.js';
import { buildWorldView } from './world-view.js';

export function buildWorldSet(quality, scene) {
  const worlds = [];
  WORLD_ORDER.forEach((id, i) => worlds.push(i === 0 ? WORLDS[id] : joinWorlds(worlds[i - 1], WORLDS[id])));
  const groups = [];
  worlds.forEach((w, i) => groups.push(buildWorldView(w, quality, { startUp: i ? groups[i - 1].view.frames.at(1).up : null }))); // each world carries on the last one's roll
  groups.forEach((g) => scene.add(g));
  let time = 0;
  return {
    worlds, groups, views: groups.map((g) => g.view),
    /** Show world `i` and, if `near` is given (0..1 along it), the neighbour the ship is about to enter or has just left. */
    show(i, t = 0.5) {
      const apart = (k) => CHAPTER_STARTS.has(WORLD_ORDER[Math.max(k, i)]) && k !== i; // a new chapter starts in its own dark: no neighbour is drawn across the join
      // a neighbour is drawn only within sight of the join: the last fifth of a world, but never more than about 55 units
      const len = (k) => groups[k].view.path.length, reach = (k) => Math.min(0.2, 55 / len(k));
      groups.forEach((g, k) => { g.visible = k === i || (k === i + 1 && t > 1 - reach(i) && !apart(k)) || (k === i - 1 && t < reach(i) && !apart(k)); });
    },
    showAll() { groups.forEach((g) => { g.visible = true; }); },
    hideAll() { groups.forEach((g) => { g.visible = false; }); },
    update(dt) { time += dt; for (const g of groups) if (g.visible) g.view.update(time, dt); },
    get time() { return time; },
    dispose() { groups.forEach((g) => { g.view.dispose(); g.removeFromParent(); }); },
  };
}

/** The one world set, built on first use and shared by the hub backdrop and the Journey (env.shared holds it). */
export function ensureWorldSet(env) {
  env.shared.worldSet ??= buildWorldSet(env.qualityName, env.scene);
  return env.shared.worldSet;
}
