// The ride: the ship's progress t (0..1) along a world's path at a constant speed, free look, a little drifting about
// inside the tube, stops where it waits, and the fact the ship is near. Pure logic (no three.js) so it is tested in node.
//
// update(dt, actions) returns the events of that moment: {type:'arrived'|'depart'|'stepOut'|'end', stop?}.
// At a stop the ship holds still until interact is pressed (a fresh press: one already held on arrival does not count).
// A plain stop then sets off; a step-out stop says 'stepOut' and stays docked until the journey calls finishStop().
import { makePath } from '../core/path.js';

export const DEFAULT_SPEED = 2.6; // units per second along the path
const NEAR_STOP = 0.01;            // atStop() counts a stop this close in t
const LOOK_SENSITIVITY = 0.0025;   // radians per pixel
const MAX_PITCH = 1.4;
const DRIFT_FRACTION = 0.35;       // how far from the middle the ship may drift, as a share of the tube radius
const TAU = Math.PI * 2;

const clean = (v) => (Number.isFinite(v) ? v : 0);

export function createRide(world, { speed = DEFAULT_SPEED } = {}) {
  const path = makePath(world.path);
  const stops = [...(world.stops ?? [])].sort((a, b) => a.t - b.t);
  const facts = world.facts ?? [];
  const departed = new Set();
  const maxOff = (world.tubeRadius ?? 3) * DRIFT_FRACTION;
  let t = 0, holding = null, done = false, prevInteract = false;
  const look = { yaw: 0, pitch: 0 };
  const offset = { x: 0, y: 0 };

  const nextStop = () => stops.find((s) => !departed.has(s.id)) ?? null;

  return {
    path, look, offset,
    get t() { return t; },
    get done() { return done; },
    get holding() { return holding !== null; },
    get speed() { return speed; },
    update(dt, actions) {
      const events = [];
      dt = Number.isFinite(dt) && dt > 0 ? dt : 0;

      // Free look. Mouse right turns right; mouse down looks down.
      const l = actions.consumeLook();
      look.yaw -= clean(l.x) * LOOK_SENSITIVITY;
      look.yaw = ((look.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
      look.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, look.pitch - clean(l.y) * LOOK_SENSITIVITY));

      // Drift: the stick or WASD nudges the ship about the middle of the tube, eased and kept inside it.
      let tx = clean(actions.state.moveX) * maxOff, ty = clean(actions.state.moveY) * maxOff;
      const tl = Math.hypot(tx, ty);
      if (tl > maxOff) { tx *= maxOff / tl; ty *= maxOff / tl; }
      const ease = 1 - Math.exp(-dt * 2.2);
      offset.x += (tx - offset.x) * ease; offset.y += (ty - offset.y) * ease;

      const interact = !!actions.state.interact;
      const pressed = interact && !prevInteract;
      prevInteract = interact;
      if (done) return events;

      if (holding) {
        if (pressed) {
          if (holding.stepOut) events.push({ type: 'stepOut', stop: holding });
          else { departed.add(holding.id); events.push({ type: 'depart', stop: holding }); holding = null; }
        }
        return events;
      }

      const nt = Math.min(1, t + (speed * dt) / path.length);
      const stop = nextStop();
      if (stop && stop.t <= nt && stop.t >= t - 1e-12) {
        t = stop.t; holding = stop;
        events.push({ type: 'arrived', stop });
        return events;
      }
      t = nt;
      if (t >= 1) { done = true; events.push({ type: 'end' }); }
      return events;
    },
    /** The stop the ship is at or within 0.01 of (t), not yet left; else null. */
    atStop() {
      const s = nextStop();
      return s && Math.abs(t - s.t) <= NEAR_STOP + 1e-12 ? s : null;
    },
    /** The fact whose radius holds t (the nearest if several), else null. */
    nearestFact() {
      let best = null, bd = Infinity;
      for (const f of facts) {
        const d = Math.abs(t - f.t);
        if (d <= f.radius + 1e-12 && d < bd) { bd = d; best = f; }
      }
      return best;
    },
    /** Put the ship at fraction `t` (the stops before it count as passed). For checking by hand and for restoring a ride. */
    jumpTo(to) {
      t = Math.min(1, Math.max(0, clean(to)));
      holding = null; done = false;
      for (const s of stops) if (s.t < t) departed.add(s.id); else departed.delete(s.id);
    },
    /** A step-out stop's task is done: undock and carry on. */
    finishStop() {
      if (!holding) return;
      departed.add(holding.id);
      holding = null;
    },
  };
}
