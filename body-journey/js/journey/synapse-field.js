// The synapse stop's little world, as pure logic on a flat circular floor inside the sending neuron's tip (x, z; y is up and unused).
// You walk first-person. Glowing packets of neurotransmitter (vesicles) drift about the floor. Along the far edge, at -z, are
// release sites in the membrane; beyond them lies the synaptic gap and the next neuron. Walk into a packet to pick it up and it floats
// in front of you; walk into a release site while carrying one and the packet is released across the gap ('transmitterCarried').
// A released packet is recycled: after a few seconds a fresh one forms on the floor, so there are always packets. Nothing can hurt you.
// step(dt, {moveX, moveY, yaw}) -> events. Yaw 0 faces -z; forward is -z, right is +x. Seeded, so a seed replays the same.

const PLAYER_R = 0.5, PACKET_R = 0.5, SITE_R = 0.95;
const WALK = 3.4;            // player speed, units per second
const DRIFT = 0.5;           // free packets wander at about this speed
const HOLD_AHEAD = 1.15;     // a carried packet floats this far in front of you
const REACH = 0.4;           // you can release this far from a site's skin
const RECYCLE = 2.6;         // seconds until a released packet is replaced by a new one
const MAX_STEP = 1 / 30;
export const PACKET_KINDS = ['glutamate', 'gaba', 'dopamine'];

// What each packet teaches when it crosses (one plain sentence each, at most 160 characters).
export const SYNAPSE_FACTS = {
  glutamate: { title: 'Glutamate: go!', text: 'Glutamate is the brain\'s main "go" signal. It tells the next neuron to fire, and it is used in most of the brain\'s connections.' },
  gaba: { title: 'GABA: calm down', text: 'GABA is the main "slow down" signal. It makes the next neuron less likely to fire, which keeps the brain from getting overexcited.' },
  dopamine: { title: 'Dopamine: reward', text: 'Dopamine helps with motivation and learning. It is released when something good or surprising happens, so the brain remembers it.' },
};

function rng(seed) { // mulberry32
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clean = (v) => (Number.isFinite(v) ? v : 0);

/**
 * createSynapseField({radius, seed, packets = 6, sites = 4, wander = 1, layout}) ->
 *   {player:{x,z,r,speed}, packets:[{x,z,r,kind,state:'free'|'carried'|'sent', site, age}], sites:[{x,z,r,fired}],
 *    carrying (index or -1), delivered, radius, step}
 * layout {player:{x,z}, packets:[{x,z}], sites:[{x,z}]} overrides the random start (the tests use it); wander 0 keeps packets still.
 */
export function createSynapseField({ radius = 10, seed = 1, packets = 6, sites = 4, wander = 1, layout = null } = {}) {
  const rand = rng(seed);
  // release sites sit along the far edge in an arc, facing the gap
  const sitePos = layout?.sites ?? Array.from({ length: sites }, (_, i) => {
    const a = (sites === 1 ? 0 : (i / (sites - 1) - 0.5)) * 1.7 + (rand() - 0.5) * 0.08, d = radius * 0.8;
    return { x: Math.sin(a) * d, z: -Math.cos(a) * d };
  });
  const packetPos = layout?.packets ?? Array.from({ length: packets }, (_, i) => {
    const a = (i / packets) * Math.PI * 2 + rand() * 0.8, d = radius * (0.18 + rand() * 0.3);
    return { x: Math.sin(a) * d, z: -Math.cos(a) * d * 0.8 + radius * 0.1 };
  });
  const player = { x: layout?.player?.x ?? 0, z: layout?.player?.z ?? radius * 0.78, r: PLAYER_R, speed: 0 };
  const ss = sitePos.map((p) => ({ x: p.x, z: p.z, r: SITE_R, fired: 0 }));
  const ps = packetPos.map((p, i) => ({ x: p.x, z: p.z, r: PACKET_R, kind: PACKET_KINDS[i % PACKET_KINDS.length], state: 'free', site: -1, age: 0, vx: 0, vz: 0, ax: 0, az: 0, turn: rand() * 2 }));
  let carrying = -1, delivered = 0;

  const keepIn = (o) => {
    const lim = radius - o.r, d = Math.hypot(o.x, o.z);
    if (d > lim && d > 0) { o.x *= lim / d; o.z *= lim / d; }
  };
  const pushOut = (o) => { // sites are solid
    for (const v of ss) {
      const dx = o.x - v.x, dz = o.z - v.z, min = o.r + v.r, d = Math.hypot(dx, dz);
      if (d < min) { const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : 1; o.x = v.x + nx * min; o.z = v.z + nz * min; }
    }
  };
  keepIn(player); pushOut(player); ps.forEach((n) => { keepIn(n); pushOut(n); });

  function sub(h, input, events) {
    let mx = clean(input.moveX), my = clean(input.moveY);
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const yaw = clean(input.yaw), s = Math.sin(yaw), c = Math.cos(yaw);
    const vx = (mx * c - my * s) * WALK, vz = (-mx * s - my * c) * WALK;
    player.x += vx * h; player.z += vz * h; player.speed = Math.hypot(vx, vz);
    keepIn(player);

    // Touching a release site with a packet in hand sends it across.
    if (carrying >= 0) {
      for (let j = 0; j < ss.length; j++) {
        const v = ss[j];
        if (Math.hypot(player.x - v.x, player.z - v.z) < player.r + v.r + REACH) {
          const n = ps[carrying];
          n.state = 'sent'; n.site = j; n.age = 0; v.fired++; delivered++;
          events.push({ type: 'transmitterCarried', packet: carrying, site: j, kind: n.kind });
          carrying = -1;
          break;
        }
      }
    }
    pushOut(player); keepIn(player);

    for (let i = 0; i < ps.length; i++) {
      const n = ps[i];
      if (n.state === 'carried') { n.x = player.x + -Math.sin(yaw) * HOLD_AHEAD; n.z = player.z + -Math.cos(yaw) * HOLD_AHEAD; continue; }
      if (n.state === 'sent') { // crossing the gap, then recycled as a new packet on the floor
        n.age += h;
        if (n.age >= RECYCLE) {
          const a = rand() * 6.283, d = radius * (0.15 + rand() * 0.3);
          n.x = Math.sin(a) * d; n.z = -Math.cos(a) * d * 0.8 + radius * 0.1; n.vx = n.vz = 0; n.state = 'free'; n.site = -1;
          n.kind = PACKET_KINDS[Math.floor(rand() * PACKET_KINDS.length)];
          keepIn(n); pushOut(n);
          events.push({ type: 'packetFormed', packet: i });
        }
        continue;
      }
      n.turn -= h;
      if (n.turn <= 0) { n.turn = 1.2 + rand() * 2.2; const a = rand() * 6.283; n.ax = Math.cos(a) * DRIFT * wander; n.az = Math.sin(a) * DRIFT * wander; }
      n.vx += n.ax * h; n.vz += n.az * h;
      const k = Math.exp(-1.4 * h);
      n.vx *= k; n.vz *= k;
      n.x += n.vx * h; n.z += n.vz * h;
      keepIn(n); pushOut(n);
      if (carrying < 0 && Math.hypot(n.x - player.x, n.z - player.z) < n.r + player.r + 0.15) {
        n.state = 'carried'; carrying = i; n.vx = n.vz = 0;
        events.push({ type: 'pickedUp', packet: i, kind: n.kind });
      }
    }
  }

  return {
    radius, player, packets: ps, sites: ss,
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
