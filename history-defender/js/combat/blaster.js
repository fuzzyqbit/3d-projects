// The stun-blaster and its bolts. (Adapted from Boarding Party's weapons.js: one weapon, no
// grenades; a bolt stuns, it does not break.) Out of doors a bolt is stopped by the ground as well
// as by what stands on it, never by the invisible lines along a river or round a world, and a
// guard's bolt that meets one of the local people ends there in a harmless ripple.
import { forwardOf, rightOf, wrapAngle, yawTo } from '../core/geom.js';
import { sightRay, rayEntity } from './los.js';
import { bystanderOnRay } from './bystanders.js';

const DEG = Math.PI / 180;
// A bolt every 0.09 s and 45 to a charge (it was 0.14 s and 30): the charge lasts as long as it did.
export const BLASTER = Object.freeze({ mag: 45, interval: 0.09, reload: 1.4, damage: 20, speed: 60, spreadHip: 1.2 * DEG, spreadAds: 0.25 * DEG });
/** How long a bolt that meets nothing flies (s). */
export const BOLT_LIFE = 2;

/** A blaster in hand. `stats`: {damage, mag} (the upgrades' shape; the plain blaster's by default). */
export const createBlaster = (stats = {}) => ({ mag: stats.mag ?? BLASTER.mag, damage: stats.damage ?? BLASTER.damage, ammo: stats.mag ?? BLASTER.mag, cooldown: 0, reloading: 0 });

export function tryFire(b) {
  if (b.reloading > 0 || b.cooldown > 1e-9 || b.ammo <= 0) return false;
  b.ammo--; b.cooldown = BLASTER.interval;
  return true;
}
export function startReload(b) {
  if (b.reloading > 0 || b.ammo >= b.mag) return false;
  b.reloading = BLASTER.reload;
  return true;
}
export function tickBlaster(b, dt) {
  b.cooldown = Math.max(0, b.cooldown - dt);
  if (b.reloading > 0) {
    b.reloading -= dt;
    if (b.reloading <= 1e-9) { b.reloading = 0; b.ammo = b.mag; }
  }
}

/** Where a blaster held at the right hip or shoulder lets go its bolt. */
export function muzzleOf(e, up = 1.4) {
  const f = forwardOf(e.yaw), r = rightOf(e.yaw);
  return { x: e.pos.x + r.x * 0.3 + f.x * 0.55, y: e.pos.y + up, z: e.pos.z + r.z * 0.3 + f.z * 0.55 };
}

/** A unit direction from `from` to `to`, turned at random by up to `spread` radians. */
export function aimWithSpread(from, to, spread, rng) {
  let dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l; dy /= l; dz /= l;
  if (spread > 0) {
    let ux = -dz, uz = dx;
    const ul = Math.hypot(ux, uz);
    if (ul < 1e-6) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
    const vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux;
    const a = rng() * Math.PI * 2, r = Math.tan(spread * Math.sqrt(rng()));
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    dx += ux * cx + vx * cy; dy += vy * cy; dz += uz * cx + vz * cy;
    const m = Math.hypot(dx, dy, dz);
    dx /= m; dy /= m; dz /= m;
  }
  return { x: dx, y: dy, z: dz };
}

export function spawnBolt(field, from, to, team, damage, spread, speed = BLASTER.speed, owner = null, heavy = false) {
  const b = { pos: { ...from }, origin: { ...from }, dir: aimWithSpread(from, to, spread, field.rng), speed, team, damage, life: BOLT_LIFE, owner, heavy };
  field.bolts.push(b);
  field.events.push({ type: 'shot', team, pos: { ...from }, owner, heavy });
  return b;
}

/** Whether a heavy's shield is between it and a bolt that set out from `origin`: up, and the bolt from within its front arc. */
export function shieldStops(e, origin) {
  if (!e.shield || !e.shield.up) return false;
  return Math.abs(wrapAngle(yawTo(e.pos, origin) - e.yaw)) <= e.shield.arc;
}

export function stepBolts(field, dt) {
  const keep = [], people = field.people ? field.people.positions() : null;
  for (const b of field.bolts) {
    const len = b.speed * dt;
    const wall = sightRay(field.collider, b.pos, b.dir, len);
    let t = wall ? wall.t : len, hit = null, shield = null, brushed = null;
    for (const e of field.entities) {
      if (e.team === b.team || !e.alive || e.down) continue;
      const te = rayEntity(b.pos, b.dir, e, t);
      if (te >= t) continue;
      t = te;
      if (shieldStops(e, b.origin)) { shield = e; hit = null; } else { hit = e; shield = null; }
    }
    // The people of the place: a guard's bolt stops at one, harmlessly. A Collector's takes no notice of them.
    if (people && b.team === 'guard') {
      const by = bystanderOnRay(people, field.cowering, b.pos, b.dir, t);
      if (by) { t = by.t; brushed = by; hit = null; shield = null; }
    }
    const p = { x: b.pos.x + b.dir.x * t, y: b.pos.y + b.dir.y * t, z: b.pos.z + b.dir.z * t };
    b.hitAt = p; // where it ended, if it did (for drawing its line)
    if (brushed) field.events.push({ type: 'bystanderBrushed', pos: p, i: brushed.i });
    else if (hit) {
      field.events.push({ type: 'boltHitEntity', pos: p, target: hit, team: b.team, owner: b.owner });
      field.damage(hit, b.damage, b);
    } else if (shield) field.events.push({ type: 'shieldBlock', pos: p, target: shield });
    else if (wall) field.events.push({ type: wall.ground ? 'boltHitGround' : 'boltHitWall', pos: p });
    else {
      b.pos = p;
      b.life -= dt;
      if (b.life > 0) keep.push(b);
    }
  }
  field.bolts = keep;
}
