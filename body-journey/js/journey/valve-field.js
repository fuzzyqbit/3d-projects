// The heart-valve stop's little world, as pure logic on a flat circular patch of the right atrium's floor (x, z; y is up and unused).
// You walk first-person. Red blood cells drift about. At the far side is the tricuspid valve, a gate of three flaps that is shut.
// Walk into a red cell to shove it, and shove cells into the pressure zone in front of the valve: when enough have gathered
// (`need`, three) and stayed there a moment, the weight of the blood forces the valve open ('valveOpened'), the cells in the zone
// stream through, and a little later it shuts again ('valveClosed'). Nothing here can hurt you or run out: cells that pass are
// replaced from the far side. step(dt, {moveX, moveY, yaw}) -> events. Yaw 0 faces -z; forward is -z, right is +x. Seeded.

const PLAYER_R = 0.5, CELL_R = 0.75;
const WALK = 3.4;            // player speed, units per second
const DRAG = 1.9;            // cells slow down by this per second
const ZONE_R = 3.4;          // the pressure zone in front of the valve
const HOLD = 0.35;           // the cells must stay gathered this long before the valve gives
const OPEN_TIME = 2.4;       // how long the valve stays open
const MAX_STEP = 1 / 30;
const FLOW = 0.55;           // the blood in the atrium leans toward the valve: loose cells drift gently that way (scaled by `wander`)
const MIN_FREE = 7;          // there are always at least this many loose cells

function rng(seed) { // mulberry32
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clean = (v) => (Number.isFinite(v) ? v : 0);

/**
 * createValveField({radius, seed, cells = 9, need = 3, wander = 1, layout}) ->
 *   {player:{x,z,r,speed}, cells:[{x,z,vx,vz,r,state:'free'|'passing'|'gone'}], valve:{x,z}, zone:{x,z,r}, radius,
 *    open (0..1, eased), pressure (0..1), opened (how many times so far), inZone, step}
 * layout {player:{x,z}, cells:[{x,z}]} overrides the random start (the tests use it); wander 0 keeps idle cells still.
 */
export function createValveField({ radius = 10, seed = 1, cells = 9, need = 3, wander = 1, layout = null } = {}) {
  const rand = rng(seed);
  const valve = { x: 0, z: -radius * 0.9 };
  const zone = { x: 0, z: valve.z + 3.2, r: ZONE_R };
  const player = { x: layout?.player?.x ?? 0, z: layout?.player?.z ?? radius * 0.7, r: PLAYER_R, speed: 0 };
  const place = (n) => Array.from({ length: n }, (_, i) => { // loose cells on a ring around the middle, not in the zone
    for (let tries = 0; tries < 20; tries++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.6, d = radius * (0.25 + rand() * 0.4), p = { x: Math.sin(a) * d, z: -Math.cos(a) * d * 0.9 + 1.5 };
      if (Math.hypot(p.x - zone.x, p.z - zone.z) > zone.r + 1.4) return p;
    }
    return { x: 0, z: radius * 0.2 };
  });
  const mk = (p) => ({ x: p.x, z: p.z, vx: 0, vz: 0, r: CELL_R, state: 'free', ax: 0, az: 0, turn: rand() * 2 });
  const cs = (layout?.cells ?? place(cells)).map(mk);
  let gathered = 0, open = 0, openTimer = 0, opened = 0, openTarget = 0;

  const keepIn = (o, bounce) => {
    const lim = radius - o.r, d = Math.hypot(o.x, o.z);
    if (d > lim && d > 0) {
      const nx = o.x / d, nz = o.z / d;
      o.x = nx * lim; o.z = nz * lim;
      if (bounce && 'vx' in o) { const vn = o.vx * nx + o.vz * nz; if (vn > 0) { o.vx -= (1 + bounce) * vn * nx; o.vz -= (1 + bounce) * vn * nz; } }
    }
  };
  keepIn(player, 0); cs.forEach((c) => keepIn(c, 0));
  const inZone = (c) => c.state === 'free' && Math.hypot(c.x - zone.x, c.z - zone.z) < zone.r;
  const countZone = () => cs.reduce((n, c) => n + (inZone(c) ? 1 : 0), 0);

  function sub(h, input, events) {
    let mx = clean(input.moveX), my = clean(input.moveY);
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const yaw = clean(input.yaw), s = Math.sin(yaw), c = Math.cos(yaw);
    const vx = (mx * c - my * s) * WALK, vz = (-mx * s - my * c) * WALK;
    player.x += vx * h; player.z += vz * h; player.speed = Math.hypot(vx, vz);
    keepIn(player, 0);

    for (const cell of cs) {
      if (cell.state === 'gone') continue;
      if (cell.state === 'passing') { // streams through the open valve and is gone
        cell.z += (valve.z - 4 - cell.z) * Math.min(1, 2.2 * h) - 1.4 * h;
        cell.x += (valve.x - cell.x) * Math.min(1, 3 * h);
        if (cell.z < valve.z - 2.5) cell.state = 'gone';
        continue;
      }
      cell.turn -= h;
      if (cell.turn <= 0) { cell.turn = 1.5 + rand() * 2; const a = rand() * 6.283; cell.ax = Math.cos(a) * 0.7 * wander; cell.az = Math.sin(a) * 0.7 * wander; }
      cell.vx += cell.ax * h; cell.vz += cell.az * h;
      { const fx = zone.x - cell.x, fz = zone.z - cell.z, fl = Math.hypot(fx, fz) || 1; cell.vx += (fx / fl) * FLOW * wander * h * 2; cell.vz += (fz / fl) * FLOW * wander * h * 2; }
      const k = Math.exp(-DRAG * h);
      cell.vx *= k; cell.vz *= k;
      cell.x += cell.vx * h; cell.z += cell.vz * h;
      const dx = cell.x - player.x, dz = cell.z - player.z, min = cell.r + player.r, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : -1;
        cell.x = player.x + nx * min; cell.z = player.z + nz * min;
        const push = 2.6 + player.speed * 1.15;
        const vn = cell.vx * nx + cell.vz * nz;
        if (vn < push) { cell.vx += (push - vn) * nx; cell.vz += (push - vn) * nz; }
      }
      keepIn(cell, 0.4);
      if (cell.z < valve.z + 0.8 + cell.r && open < 0.5) cell.z = valve.z + 0.8 + cell.r; // a shut valve is a wall
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (a.state !== 'free' || b.state !== 'free') continue;
      const dx = b.x - a.x, dz = b.z - a.z, min = a.r + b.r, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, o = (min - d) / 2;
        a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      }
    }

    // The pressure builds while enough cells are in the zone; at HOLD the valve gives way.
    const n = countZone();
    if (openTimer <= 0) {
      gathered = n >= need ? gathered + h : 0;
      if (gathered >= HOLD) {
        gathered = 0; openTimer = OPEN_TIME; openTarget = 1; opened++;
        const passed = [];
        cs.forEach((cell, i) => { if (inZone(cell)) { cell.state = 'passing'; passed.push(i); } });
        events.push({ type: 'valveOpened', passed, count: opened });
      }
    } else {
      openTimer -= h;
      if (openTimer <= 0) { openTarget = 0; events.push({ type: 'valveClosed' }); }
    }
    open += (openTarget - open) * Math.min(1, 6 * h);

    // New cells arrive from the far side so there are always some to push.
    const free = cs.filter((c) => c.state === 'free').length;
    if (free < MIN_FREE) {
      const a = Math.PI + (rand() - 0.5) * 1.4, d = radius * 0.85;
      cs.push(mk({ x: Math.sin(a) * d * 0.9, z: -Math.cos(a) * d * 0.9 }));
      keepIn(cs[cs.length - 1], 0);
    }
    if (cs.length > 40) for (let i = cs.length - 1; i >= 0 && cs.length > 30; i--) if (cs[i].state === 'gone') cs.splice(i, 1);
  }

  return {
    radius, player, cells: cs, valve, zone,
    get open() { return open; },
    get pressure() { return Math.min(1, countZone() / need); },
    get opened() { return opened; },
    get inZone() { return countZone(); },
    step(dt, input = {}) {
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      const n = Math.max(1, Math.ceil(dt / MAX_STEP)), events = [];
      if (dt === 0) { sub(0, input, events); return events; }
      for (let i = 0; i < n; i++) sub(dt / n, input, events);
      return events;
    },
  };
}
