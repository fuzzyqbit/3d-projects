// Auto-aim for Body Defenders. The player is steering a white cell with a thumb; the game does the pointing. Pure logic.

const SWITCH = 0.7; // a new germ must be this much nearer (as a share of the current one's distance) before the lock moves

const surface = (player, g) => Math.hypot(g.pos.x - player.pos.x, g.pos.z - player.pos.z) - g.r;

/**
 * The germ to lock on to: the nearest by distance to its surface (a big germ counts as nearer than a small one at the same
 * centre distance), within `range`. Held (being eaten) germs are skipped. `current` is the germ locked last frame: it stays
 * the target unless another is clearly nearer, so the lock does not flicker between two germs the same distance away.
 * Ties go to the lowest id. Returns null if there is nothing to aim at.
 */
export function pickTarget(player, germs, { range = Infinity, current = null } = {}) {
  if (!germs?.length) return null;
  let best = null, bd = Infinity;
  for (const g of germs) {
    if (g.held) continue;
    const d = surface(player, g);
    if (d > range) continue;
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && g.id < best.id)) { best = g; bd = d; }
  }
  if (!best) return null;
  if (current && current !== best && germs.includes(current) && !current.held) {
    const cd = surface(player, current);
    if (cd <= range && bd > cd * SWITCH) return current;
  }
  return best;
}

/**
 * When the stick is idle, turn the cell to face `target`, so a dash or slam goes where the germ is. Returns true if the facing
 * changed. A steering player (stick above `idle`) is left alone, and so is a cell standing right on its target.
 */
export function applyAimAssist(player, target, stickMag, idle = 0.15) {
  if (!target || stickMag > idle) return false;
  const dx = target.pos.x - player.pos.x, dz = target.pos.z - player.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  player.facing.x = dx / d; player.facing.z = dz / d;
  return true;
}
