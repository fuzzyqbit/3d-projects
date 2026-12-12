// One art figure for each body in the field, placed and posed from it. The time-guard (the player
// and the six mates) are art/guard.js, each their own person; the Collectors are art/collector.js
// by rank. (After Boarding Party's render/actors.js. Its merging of a rig's parts into one skinned
// mesh is not carried over: a fight here has sixteen figures at most, not forty-five.)
//
// Nobody dies. A stunned Collector plays its flash-out and its figure is taken away (within a
// second, though the field keeps the body a little longer); the Curator's escape is played out to
// its end though the field lets go of it sooner; a mate at nothing kneels until brought round. A
// Collector swept away by a recall (alive when it left the field) goes at once, with no flash.
import { guard, GUARD_WHO } from '../art/guard.js';
import { collector } from '../art/collector.js';
import { poseFor, strideOf, lingerFor } from './actor-pose.js';
import { applyJolt } from './jolt.js';
import { cameraPose } from '../core/camera.js';
import { createOrderMarker } from './orders.js';

/** A Collector whites in for this long as it steps out of its rift (or out of its disguise). */
export const ARRIVE_FLASH = 0.4;
const MATE_WHO = ['idris', 'maren', 'tobe', 'kesi', 'bram', 'lorne'];

/** Distance from (x, z) to the segment a→b on the ground plan. */
function toSegment(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}

function whoOf(e) {
  if (e.kind === 'player') return 'agent';
  const byName = (e.name ?? '').toLowerCase();
  return GUARD_WHO.includes(byName) && byName !== 'agent' ? byName : MATE_WHO[(e.slot ?? 0) % MATE_WHO.length];
}

export function createActors(scene) {
  const figures = new Map(); // entity id → record
  const marker = createOrderMarker(scene);
  let lastField = null, stamp = 0;

  function make(e, time) {
    const isGuard = e.team === 'guard';
    const who = isGuard ? whoOf(e) : e.kind;
    const fig = isGuard ? guard({ who }) : collector(who);
    const r = { art: isGuard ? 'guard' : 'collector', who, fig, object3D: fig.object3D, entity: e, action: 'idle', t: 0, stride: 0, stamp: 0,
      drawn: null, shield: null, scanner: null, flash: 0, lit: 0, bornAt: time, phase: e.phase ?? null, wasReloading: false, memo: { drawn: undefined, reloadAt: null, summonAt: null } };
    r.object3D.userData.figure = true;
    scene.add(r.object3D);
    figures.set(e.id, r);
    return r;
  }
  function drop(r) {
    r.object3D.removeFromParent();
    r.fig.dispose();
    figures.delete(r.entity.id);
  }

  function show(r, e, field, time, opts, cam) {
    const o = r.object3D, pl = field.player;
    o.position.set(e.pos.x, e.pos.y, e.pos.z);
    o.rotation.y = e.yaw;
    applyJolt(o, e, time); // a hit's shove and lean (render/jolt.js)
    if (r.art === 'guard') {
      const fight = field.state === 'fight';
      const drawn = e === pl ? (opts.drawn ?? (fight || !!field.allowFire)) : (fight || e.lowered === false);
      if (r.drawn !== drawn) { r.fig.setDrawn(drawn); r.drawn = drawn; }
      r.memo.drawn = drawn;
      if (e.reloading && !r.wasReloading) r.memo.reloadAt = time;
      r.wasReloading = !!e.reloading;
      const glow = e === pl ? Math.max(0, Math.min(1, opts.scanner ?? 0)) : 0;
      if (r.scanner !== glow) { r.fig.setScanner(glow); r.scanner = glow; }
      // A mate between the camera and the player (or right at the camera) is not drawn either.
      // The agent is not drawn when asked, nor with the camera pushed right up against them (a wall behind).
      o.visible = !(e === pl && (opts.hidePlayer || (cam && cam.dist <= 0.5))) && !(e.kind === 'mate' && cam && toSegment(e.pos.x, e.pos.z, cam.pos, cam.pivot) < 0.7 && cam.pos.y - e.pos.y < 2.2);
    } else {
      if (e.shield) { const up = !!e.shield.up; if (r.shield !== up) { r.fig.setShield(up); r.shield = up; } }
      if (e.boss && e.phase !== r.phase) { if (r.phase != null && e.phase > r.phase) r.memo.summonAt = time; r.phase = e.phase; }
      const age = time - r.bornAt, flash = e.alive && age >= 0 && age < ARRIVE_FLASH ? 1 - age / ARRIVE_FLASH : 0;
      if (r.flash !== flash) { r.fig.setFlash(flash); r.flash = flash; }
      const lit = opts.lit > 0 ? Math.min(1, opts.lit) : 0;
      if (r.lit !== lit) { r.fig.setLit(lit); r.lit = lit; }
      o.visible = true;
    }
    const p = poseFor(e, time, r.memo);
    // The legs step the way the body moves; the turn eases in so they never snap round.
    r.stride += (strideOf(e) - r.stride) * 0.2;
    r.fig.setPose(p.action, p.t, r.stride);
    r.action = p.action; r.t = p.t;
  }

  const spent = (e, time) => e.team === 'collector' && !e.alive && !(time - e.diedAt >= 0 && time - e.diedAt < lingerFor(e));

  return {
    /**
     * Bring the figures up to the field. opts: {hidePlayer (the agent is not drawn: a card, the
     * bench), drawn (the agent's blaster in hand; by default in a fight or when field.allowFire),
     * scanner (0..1: the glow of the dial on the agent's forearm), lit (0..1: the Collectors' suits
     * lit a little, for a place as dark as they are: the Vault)}.
     */
    sync(field, opts = {}) {
      if (field !== lastField) { for (const r of [...figures.values()]) drop(r); lastField = field; }
      const time = field.time, pl = field.player;
      const cam = pl ? cameraPose(pl, pl.yaw, pl.pitch ?? 0, 'walk', field.collider) : null;
      stamp++;
      for (const e of field.entities) {
        if (e.team !== 'guard' && e.team !== 'collector') continue;
        let r = figures.get(e.id);
        if (spent(e, time)) { if (r) drop(r); continue; } // its flash-out is over: gone, though the field keeps the body a moment more
        r ??= make(e, time);
        r.stamp = stamp;
        show(r, e, field, time, opts, cam);
      }
      // Those the field has let go of: a one-shot still playing is played out; anyone else goes now.
      for (const r of [...figures.values()]) {
        if (r.stamp === stamp) continue;
        const e = r.entity;
        if (e.team === 'collector' && !e.alive && !spent(e, time)) show(r, e, field, time, opts, cam);
        else drop(r);
      }
      marker.sync(field);
    },
    /** The figure standing for entity `e`: {art: 'guard' | 'collector', who, object3D, action, t, drawn, shield, scanner}, or null. */
    figureOf(e) { return figures.get(e?.id) ?? null; },
    get count() { return figures.size; },
    /** Every figure out of the scene (leaving the world, a new field). The order marker stays, hidden. */
    clear() {
      for (const r of [...figures.values()]) drop(r);
      lastField = null;
      marker.group.visible = false;
    },
    dispose() { this.clear(); marker.dispose(); },
  };
}
