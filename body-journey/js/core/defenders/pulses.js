// Neural signals crossing the brain's Defenders arena. Every few seconds a lane lights up across the clearing (the warning: an axon
// glowing along the floor), and a moment later a pulse of signal runs down it. A pulse is a helper, not a hazard: it zaps any germ it
// passes through (a boss takes a little more) and charges a white cell standing in it, so the next slam hits harder and reaches
// further for a few seconds. So the lane is worth luring germs into, and worth stepping into yourself. Pure logic, no three.js.
//
//   const pulses = createPulses({ radius, rng, every, first, warn, speed, width, length });
//   const events = pulses.step(dt);        // [{type:'pulseWarn'|'pulseGo'|'pulseEnd', pulse}]
//   pulses.inside(pulse, x, z, margin)     // is the point inside the running pulse right now?
// A lane is the strip |lateral - offset| <= width / 2 along direction (dx, dz); `s` is where the pulse front's middle is along it.

export const PULSE_DEFAULTS = { every: 8, first: 5, warn: 1.8, speed: 15, width: 3.2, length: 4.2 };

export function createPulses({ radius, rng, ...opts }) {
  const o = { ...PULSE_DEFAULTS, ...opts };
  const list = [];
  let timer = o.first, nextId = 1;

  function spawn() {
    const a = rng() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), nx = -dz, nz = dx;
    const offset = (rng() * 2 - 1) * radius * 0.55;
    const half = Math.sqrt(Math.max(1, radius * radius - offset * offset)) + o.length;
    const p = { id: nextId++, dx, dz, nx, nz, offset, state: 'warn', t: o.warn, dur: o.warn, s: -half, end: half, width: o.width, length: o.length, hit: new Set(), charged: false };
    list.push(p);
    return p;
  }

  return {
    list, options: o,
    step(dt) {
      const events = [];
      if (!Number.isFinite(dt) || dt <= 0) return events;
      timer -= dt;
      if (timer <= 0 && list.length < 2) { events.push({ type: 'pulseWarn', pulse: spawn() }); timer = o.every; }
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p.state === 'warn') {
          p.t -= dt;
          if (p.t <= 0) { p.state = 'run'; events.push({ type: 'pulseGo', pulse: p }); }
        } else {
          p.s += o.speed * dt;
          if (p.s - p.length / 2 > p.end) { list.splice(i, 1); events.push({ type: 'pulseEnd', pulse: p }); }
        }
      }
      return events;
    },
    inside(p, x, z, margin = 0) {
      if (p.state !== 'run') return false;
      const lateral = x * p.nx + z * p.nz - p.offset, along = x * p.dx + z * p.dz;
      return Math.abs(lateral) <= p.width / 2 + margin && Math.abs(along - p.s) <= p.length / 2 + margin;
    },
    /** The pulse front's middle as a point {x, z} on the floor (for drawing). */
    at(p) { return { x: p.nx * p.offset + p.dx * p.s, z: p.nz * p.offset + p.dz * p.s }; },
    clear() { list.length = 0; timer = o.first; },
  };
}
