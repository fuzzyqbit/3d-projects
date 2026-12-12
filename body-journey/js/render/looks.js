// Which look a world gets: the intestines' (look-intestines.js), the blood's, heart's, carotid's, barrier's and brain's, or, for everything else, world-look.js's (mouth, stomach).
import { lookFor as baseLookFor } from './world-look.js';
import { smallIntestineLook, largeIntestineLook } from './look-intestines.js';
import { bloodstreamLook } from './look-blood.js';
import { heartLook } from './look-heart.js';
import { carotidLook } from './look-carotid.js';
import { barrierLook } from './look-barrier.js';
import { brainLook } from './look-brain.js';

export function lookFor(world, frames, length, extra = {}) {
  if (world.id === 'small-intestine') return smallIntestineLook(world, frames, length);
  if (world.id === 'large-intestine') return largeIntestineLook(world, frames, length);
  if (world.id === 'bloodstream') return bloodstreamLook(world, frames, length);
  if (world.id === 'heart') return heartLook(world, frames, length);
  if (world.id === 'carotid') return carotidLook(world, frames, length);
  if (world.id === 'barrier') return barrierLook(world, frames, length);
  if (world.id === 'brain') return brainLook(world, frames, length);
  return baseLookFor(world, frames, length, extra);
}
