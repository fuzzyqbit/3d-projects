// The period rooms' dressing (plan, Task 15): each room's own module furnishes its shell (the
// floor, walls, roof, benches and way back from room-shell.js) as the real place looked. A module
// exports dressRoom(scene, room, quality) -> {group, lamps?, update?(t), dispose()} and, if it
// wants the shell changed (windows cut through a wall, its own shafts of daylight), SHELL: the
// options for buildRoomShell. One entry per room below.
import { ROOMS } from '../../core/rooms.js';
import * as lab1660 from './lab1660.js';
import * as lab1700 from './lab1700.js';
import * as lab1800 from './lab1800.js';
import * as smithy from './smithy.js';
import * as nile from './nile.js';
import * as classical from './classical.js';
import * as steam from './steam.js';
import { mountWorld } from '../world-kit/mount.js';

export const DRESSERS = {
  lab1660,
  lab1700,
  lab1800,
  smithy,
  nile,
  classical,
  steam,
};

/**
 * The shell options a room's dressing asks for (windows, daylight shafts), or {}; a dressed room's
 * shell leaves its solids to the dressing (dressed: true, room-shell.js shellBlocks).
 */
export function shellOptions(id) {
  return DRESSERS[id] ? { dressed: true, ...DRESSERS[id].SHELL } : {};
}

/** Dress room `id` inside `scene` (its shell's group); null if the room has no dressing yet. */
export function dressRoom(id, scene, quality = 'high', opts) {
  const m = DRESSERS[id];
  return m ? m.dressRoom(scene, ROOMS[id], quality, opts) : null;
}

/**
 * A shell with its room's dressing in it, and the world round it if the room has one
 * (render/world-kit/mount.js): the dressing's lamps join the room's, update and dispose chain.
 */
export function dressShell(id, shell, quality = 'high') {
  const d = dressRoom(id, shell.group, quality);
  if (d) {
    if (d.lamps?.length) shell.lamps.push(...d.lamps); // the same list as shell.light.lamps
    const { update, dispose } = shell;
    shell.update = (t, camera, player) => { update(t, camera, player); d.update?.(t, camera, player); };
    shell.dispose = () => { d.dispose(); dispose(); };
    shell.dressing = d;
  }
  return mountWorld(id, shell, quality);
}
