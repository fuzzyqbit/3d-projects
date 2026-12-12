// A little aim help for thumbs: when a Collector the player can see is within 6° of the crosshair,
// the view drifts towards it at up to 25° a second. Only ever towards a Collector: never one of
// the local people, never a squadmate. (From Boarding Party.) Down the sights the view is narrower
// (the page's field of view times 0.74), so the cone and the drift are narrowed by the same share:
// the help covers the same part of the screen and moves across it no faster.
import { wrapAngle } from '../core/geom.js';
import { cameraPose } from '../core/camera.js';
import { canSee, chestOf } from './los.js';

const DEG = Math.PI / 180, CONE = 6 * DEG, RATE = 25 * DEG, SIGHTS = 0.74;

export function aimAssist(field, yaw, pitch, dt, strength = 1) {
  const pose = cameraPose(field.player, yaw, pitch, 'walk', field.collider);
  const o = pose.pivot, d = pose.dir;
  const fine = field.player.ads ? SIGHTS : 1;
  let best = null, bestA = CONE * fine;
  for (const e of field.entities) {
    if (e.team !== 'collector' || !e.alive) continue;
    const c = chestOf(e);
    const vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z, l = Math.hypot(vx, vy, vz);
    if (l < 1 || l > 45) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, (vx * d.x + vy * d.y + vz * d.z) / l)));
    if (a < bestA && canSee(field, o, c)) { bestA = a; best = { vx, vy, vz, l }; }
  }
  if (!best) return { yaw, pitch };
  const step = RATE * fine * dt * strength;
  const ty = Math.atan2(-best.vx, -best.vz), tp = Math.asin(best.vy / best.l);
  const dy = wrapAngle(ty - yaw), dp = tp - pitch;
  return { yaw: yaw + Math.max(-step, Math.min(step, dy)), pitch: pitch + Math.max(-step, Math.min(step, dp)) };
}
