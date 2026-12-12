// The inventor's hands: pick a part up, hold it, turn it, move it nearer or further, and place
// it on a bench or snap it onto another part. Pure logic over a world
// { items, joins, surfaces, player:{pos}, defs? }.
import { qAxisAngle, qMul, qNorm, clamp, dist } from './vec.js';

export const REACH = 2.2; // metres from the chest to the part
export const CHEST_Y = 1.2; // the chest's height above the feet
export const ROTATE_STEP = Math.PI / 12; // 15° per right-click
const MIN_HOLD = 0.3;

let joinSeq = 0;
const newJoinId = (world) => {
  const used = new Set((world.joins || []).map((j) => j.id));
  let id;
  do id = `j${++joinSeq}`; while (used.has(id));
  return id;
};

export function chestOf(world) {
  const p = world.player?.pos || { x: 0, y: 0, z: 0 };
  return { x: p.x, y: p.y + CHEST_Y, z: p.z };
}

export function createHands() {
  return {
    held: null,
    holdDistance: 0.6,

    /** Take an item off the bench (or out of a machine). Returns {ok, why?}. */
    pickUp(world, item) {
      if (this.held) return { ok: false, why: 'Your hands are full: place what you are holding first.' };
      if (!item) return { ok: false, why: 'There is nothing there to pick up.' };
      const items = world.items || [];
      const i = items.indexOf(item);
      if (i < 0) return { ok: false, why: 'That is not on the bench.' };
      if (item.fixedInRoom) return { ok: false, why: 'That is part of the room and does not come away.' };
      const d = dist(chestOf(world), item.pos);
      if (!(d <= REACH)) return { ok: false, why: `It is out of reach (${d.toFixed(1)} m away; you can reach ${REACH} m).` };
      items.splice(i, 1);
      // Taking a part out of a machine undoes the joins it made; the rest stays where it is.
      if (world.joins) world.joins = world.joins.filter((j) => j.a !== item.id && j.b !== item.id && j.rope !== item.id);
      item.on = null;
      item.vel = { x: 0, y: 0, z: 0 };
      this.held = item;
      this.holdDistance = clamp(d, MIN_HOLD, REACH);
      return { ok: true };
    },

    /**
     * Put the held item down at a target from placeTarget: {kind:'surface', surfaceId, pos, quat}
     * or {kind:'snap', targetId, joint, aPort, bPort, join, pos, quat}. Returns {ok, why?, join?}.
     */
    place(world, target) {
      const item = this.held;
      if (!item) return { ok: false, why: 'You are not holding anything.' };
      if (!target || !target.pos) return { ok: false, why: 'There is nowhere there to put it.' };
      item.pos = { ...target.pos };
      item.quat = qNorm(target.quat || item.quat);
      item.vel = { x: 0, y: 0, z: 0 };
      (world.items ||= []).push(item);
      this.held = null;
      if (target.kind === 'snap') {
        item.on = null;
        const base = target.join || { a: item.id, aPort: target.aPort, b: target.targetId, bPort: target.bPort };
        const join = { id: newJoinId(world), ...base, joint: target.joint };
        (world.joins ||= []).push(join);
        return { ok: true, join };
      }
      item.on = target.surfaceId ?? null;
      return { ok: true };
    },

    /** Turn the held item about the vertical by `step` × 15°. */
    rotate(step = 1) {
      if (!this.held) return;
      this.held.quat = qNorm(qMul(qAxisAngle({ x: 0, y: 1, z: 0 }, step * ROTATE_STEP), this.held.quat));
    },

    /** Move the held item nearer (negative) or further (positive), within reach. */
    distance(d) {
      this.holdDistance = clamp(this.holdDistance + (Number.isFinite(d) ? d : 0), MIN_HOLD, REACH);
    },
  };
}
