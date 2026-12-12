// Everyone in the world is a plain object: a body that moves plus the fields the game reads.
import { makeBody } from '../core/movement.js';

let ids = 1;
export function makeEntity(team, kind, x, y, z, yaw, extra = {}) {
  const body = makeBody(x, y, z, yaw, extra.radius ?? 0.4, extra.height ?? 1.8);
  return { id: ids++, team, kind, ...body, pitch: 0, hp: 100, maxHp: 100, armor: 1, alive: true, down: false,
    lastHit: -99, lastFire: -99, lastThrow: -99, diedAt: -99, ads: false, reloading: false, ...extra };
}
