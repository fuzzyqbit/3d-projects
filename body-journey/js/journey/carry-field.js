// The villi stop's little world, as pure logic on a flat circular patch of gut floor (x, z; y is up and unused). You walk
// first-person among tall villi. Glowing nutrients (sugar, amino acids, fat) drift about; walk into one to pick it up and it
// floats in front of you; walk into a villus while holding one and the villus absorbs it ('nutrientCarried'). Without a
// nutrient in hand a villus is just something you bump off. Nothing can hurt you or run out: there are always spare nutrients.
// step(dt, {moveX, moveY, yaw}) -> events. Yaw 0 faces -z; forward is -z, right is +x. Seeded, so a seed replays the same.

const PLAYER_R = 0.5, NUTRIENT_R = 0.5, VILLUS_R = 1.1;
const WALK = 3.4;            // player speed, units per second
const DRIFT = 0.55;          // free nutrients wander at about this speed
const HOLD_AHEAD = 1.15;     // a carried nutrient floats this far in front of you
const REACH = 0.35;          // you can deliver this far from a villus's skin
const MAX_STEP = 1 / 30;
export const NUTRIENT_KINDS = ['sugar', 'amino', 'fat'];

// What the nutrients teach as they are carried to the villi (one plain sentence each, at most 160 characters).
export const CARRY_FACTS = {
  sugar: { title: 'Sugar into the blood', text: 'Sugar (glucose) goes through the villus wall into a capillary. The blood carries it to the liver first, then on to the body.' },
  amino: { title: 'Amino acids', text: 'Amino acids are the building blocks of protein. They also go into the capillary, to be used for growing and repairing you.' },
  fat: { title: 'Fat into the lacteal', text: 'Fat goes into the lacteal, a tiny lymph tube, not the blood. It reaches the blood a little later, near the heart.' },
};


function rng(seed) { // mulberry32
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clean = (v) => (Number.isFinite(v) ? v : 0);

/**
 * createCarryField({radius, seed, nutrients = 6, villi = 6, wander = 1, layout}) ->
 *   {player:{x,z,r,speed}, nutrients:[{x,z,r,kind,state:'free'|'carried'|'absorbed', by}], villi:[{x,z,r,fed}],
 *    carrying (index or -1), delivered, radius, step}
 * layout {player:{x,z}, nutrients:[{x,z}], villi:[{x,z}]} overrides the random start (the tests use it); wander 0 keeps nutrients still.
 */
export function createCarryField({ radius = 10, seed = 1, nutrients = 6, villi = 6, wander = 1, layout = null } = {}) {
  const rand = rng(seed);
  const ring = (n, frac, phase, jitter = 0.12) => Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2 + (rand() - 0.5) * jitter * 3, d = radius * frac * (0.88 + rand() * 0.24);
    return { x: Math.sin(a) * d, z: -Math.cos(a) * d };
  });
  const villusPos = layout?.villi ?? ring(villi, 0.52, rand() * 6.28);
  const nutrientPos = layout?.nutrients ?? ring(nutrients, 0.3, rand() * 6.28, 0.3);
  const player = { x: layout?.player?.x ?? 0, z: layout?.player?.z ?? radius * 0.78, r: PLAYER_R, speed: 0 };
  const vs = villusPos.map((p) => ({ x: p.x, z: p.z, r: VILLUS_R, fed: 0 }));
  const ns = nutrientPos.map((p, i) => ({ x: p.x, z: p.z, r: NUTRIENT_R, kind: NUTRIENT_KINDS[i % NUTRIENT_KINDS.length], state: 'free', by: -1, vx: 0, vz: 0, ax: 0, az: 0, turn: rand() * 2 }));
  let carrying = -1, delivered = 0;

  const keepIn = (o) => {
    const lim = radius - o.r, d = Math.hypot(o.x, o.z);
    if (d > lim && d > 0) { o.x *= lim / d; o.z *= lim / d; }
  };
  // Push `o` out of every villus (a villus is solid).
  const pushOut = (o) => {
    for (const v of vs) {
      const dx = o.x - v.x, dz = o.z - v.z, min = o.r + v.r, d = Math.hypot(dx, dz);
      if (d < min) { const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : 1; o.x = v.x + nx * min; o.z = v.z + nz * min; }
    }
  };
  keepIn(player); pushOut(player); ns.forEach((n) => { keepIn(n); pushOut(n); });

  function sub(h, input, events) {
    let mx = clean(input.moveX), my = clean(input.moveY);
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const yaw = clean(input.yaw), s = Math.sin(yaw), c = Math.cos(yaw);
    const vx = (mx * c - my * s) * WALK, vz = (-mx * s - my * c) * WALK;
    player.x += vx * h; player.z += vz * h; player.speed = Math.hypot(vx, vz);
    keepIn(player);

    // Villi are solid; touching one with a nutrient in hand delivers it.
    if (carrying >= 0) {
      for (let j = 0; j < vs.length; j++) {
        const v = vs[j];
        if (Math.hypot(player.x - v.x, player.z - v.z) < player.r + v.r + REACH) {
          const n = ns[carrying];
          n.state = 'absorbed'; n.by = j; v.fed++; delivered++;
          events.push({ type: 'nutrientCarried', nutrient: carrying, villus: j, kind: n.kind });
          carrying = -1;
          break;
        }
      }
    }
    pushOut(player); keepIn(player);

    // Free nutrients drift about, bouncing softly off villi and the edge; a carried one floats in front of you.
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i];
      if (n.state === 'carried') { n.x = player.x + -Math.sin(yaw) * HOLD_AHEAD; n.z = player.z + -Math.cos(yaw) * HOLD_AHEAD; continue; }
      if (n.state !== 'free') continue;
      n.turn -= h;
      if (n.turn <= 0) { n.turn = 1.2 + rand() * 2.2; const a = rand() * 6.283; n.ax = Math.cos(a) * DRIFT * wander; n.az = Math.sin(a) * DRIFT * wander; }
      n.vx += n.ax * h; n.vz += n.az * h;
      const k = Math.exp(-1.4 * h);
      n.vx *= k; n.vz *= k;
      n.x += n.vx * h; n.z += n.vz * h;
      keepIn(n); pushOut(n);
      if (carrying < 0 && Math.hypot(n.x - player.x, n.z - player.z) < n.r + player.r + 0.15) {
        n.state = 'carried'; carrying = i; n.vx = n.vz = 0;
        events.push({ type: 'pickedUp', nutrient: i, kind: n.kind });
      }
    }
  }

  return {
    radius, player, nutrients: ns, villi: vs,
    get carrying() { return carrying; },
    get delivered() { return delivered; },
    step(dt, input = {}) {
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      const n = Math.max(1, Math.ceil(dt / MAX_STEP)), events = [];
      if (dt === 0) { sub(0, input, events); return events; }
      for (let i = 0; i < n; i++) sub(dt / n, input, events);
      return events;
    },
  };
}
