// Putting a world round a room's shell: the world's light (its sun, its sky's fill, its haze), its
// sky dome, and its art from render/worlds/<id>.js, all joined to the shell so the page shows,
// updates and disposes them with the room. A room whose world is a stub is left as it was.
import * as THREE from 'three';
import { ROOMS } from '../../core/rooms.js';
import { WORLD_ART } from '../worlds/index.js';
import { worldSky } from './sky.js';

const hexOf = (c) => (typeof c === 'string' ? new THREE.Color(c).getHex() : c);
/** How far round the walker the sun's shadow reaches (metres either way). */
export const SUN_SHADOW_REACH = 34;

/** The light of a world for lighting.setRoom, made from its data and the shell's own lamps. */
export function worldLight(room, shellLight) {
  const L = room.world.light ?? {};
  const sun = L.sun ?? room.sun;
  const hemi = L.hemi ?? room.hemi;
  return {
    ...shellLight,
    area: L.area ?? shellLight.area,
    sun: sun ? { dir: sun.dir, color: hexOf(sun.color), intensity: sun.intensity, follow: SUN_SHADOW_REACH, height: L.shadowHeight ?? 16 } : null,
    hemi: hemi ? { sky: hexOf(hemi.sky), ground: hexOf(hemi.ground), intensity: hemi.intensity } : shellLight.hemi,
    fog: L.fog ? { color: hexOf(L.fog.color), density: L.fog.density } : null,
  };
}

/** The shell with its world: light, sky and art joined; the shell itself if the room has no world. */
export function mountWorld(id, shell, quality = 'high') {
  const room = ROOMS[id];
  if (!room?.world) return shell;
  shell.light = worldLight(room, shell.light);
  shell.far = room.world.far;
  const L = room.world.light ?? {};
  const sky = worldSky(L.sky ?? { zenith: room.look.sky, horizon: room.look.haze }, L.sun ?? room.sun);
  shell.group.add(sky);
  const art = WORLD_ART[id]?.dressWorld;
  const d = art ? art(shell.group, room, quality) : null;
  if (d?.lamps?.length) shell.lamps.push(...d.lamps);
  const { update, dispose } = shell;
  shell.update = (t, camera, player) => { update(t, camera, player); sky.userData.time.value = t; d?.update?.(t, camera, player); };
  shell.dispose = () => { d?.dispose(); sky.geometry.dispose(); sky.material.dispose(); dispose(); };
  shell.world = d;
  return shell;
}
