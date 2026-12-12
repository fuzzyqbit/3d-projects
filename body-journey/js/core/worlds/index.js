// All the worlds, in the order the Journey visits them.
import { mouth } from './mouth.js';
import { stomach } from './stomach.js';
import { smallIntestine } from './small-intestine.js';
import { largeIntestine } from './large-intestine.js';
import { bloodstream } from './bloodstream.js';
import { heart } from './heart.js';
import { carotid } from './carotid.js';
import { barrier } from './barrier.js';
import { brain } from './brain.js';

export const WORLDS = { mouth, stomach, 'small-intestine': smallIntestine, 'large-intestine': largeIntestine, bloodstream, heart, carotid, barrier, brain };
export const WORLD_ORDER = ['mouth', 'stomach', 'small-intestine', 'large-intestine', 'bloodstream', 'heart', 'carotid', 'barrier', 'brain'];
/** Worlds that begin a new chapter of the Journey: the ship is shrunk again to enter them, so the world before is not drawn beside them. */
export const CHAPTER_STARTS = new Set(['bloodstream']);

/**
 * Slide `next` so its path starts where `prev`'s path ends. Returns a copy of `next` with only its path moved (stops,
 * facts and arena are measured along the path or from its own centre, so they need no change); neither input changes.
 */
export function joinWorlds(prev, next) {
  const end = prev.path[prev.path.length - 1], start = next.path[0];
  const off = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  return { ...next, path: next.path.map((p) => [p[0] + off[0], p[1] + off[1], p[2] + off[2]]) };
}
