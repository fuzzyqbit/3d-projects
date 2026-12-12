// The fade to black that mounts and dismounts a guided build's yard (main.js). Work asked for
// while a curtain is already running is queued behind it, never dropped, and work that has not
// yet run (a mount still fading out when the player presses Esc) can be called off. Pure: the
// page reads the level each frame and draws the black itself.
//
//   createCurtain({fade}) -> {
//     run(fn, tag, from?)  fade out (from the black the page shows now, 0..1), call fn in the
//                     dark, hold, then the next (or let the view back)
//     cancel(tag)     call off queued work with this tag that has not run; returns how many
//     pending(tag)    whether work with this tag is still waiting to run
//     step(dt)        advance; the black's level 0..1, or null when idle
//     busy            whether any curtain is running or queued
//   }
// A curtain fades out over `fade` seconds, runs its work, and holds the black for another `fade`;
// the page then fades the view back in (main.js stepFade). A queued one starts as dark as the
// last left it, so two in a row never flash the view between them.

export function createCurtain({ fade = 0.35 } = {}) {
  const queue = []; // {fn, tag, t, done}
  let level = 0;
  const start = (c, from = level) => { c.t = Math.max(0, Math.min(1, from)) * fade; };
  return {
    run(fn, tag = null, from = 0) {
      const c = { fn, tag, t: 0, done: false };
      if (!queue.length) start(c, from);
      queue.push(c);
      return c;
    },
    cancel(tag) {
      let n = 0;
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].tag === tag && !queue[i].done) { queue.splice(i, 1); n++; }
      if (n && queue.length && !queue[0].done && queue[0].t === 0) start(queue[0]);
      return n;
    },
    pending(tag) { return queue.some((c) => c.tag === tag && !c.done); },
    step(dt) {
      const c = queue[0];
      if (!c) return null;
      c.t += dt;
      level = Math.min(1, c.t / fade);
      if (c.t >= fade && !c.done) { c.done = true; c.fn(); }
      if (c.t >= fade * 2) { queue.shift(); if (queue[0]) start(queue[0]); }
      return level;
    },
    get busy() { return queue.length > 0; },
    get level() { return level; },
  };
}
