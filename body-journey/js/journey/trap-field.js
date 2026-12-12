// The step-out stop's little world, as pure logic on a flat circular patch of stomach lining (x, z; y is up and unused).
// You walk first-person; white cells drift about; bacteria sit on the lining. Walk into a white cell and it is shoved
// away from you; a cell that slides onto a bacterium engulfs it ('cellTrapped'). Nothing here can hurt you or run out.
// step(dt, {moveX, moveY, yaw}) -> events. Yaw 0 faces -z; forward is -z, right is +x. Seeded, so a seed replays the same.

const PLAYER_R = 0.5, CELL_R = 0.9, BAC_R = 0.5;
const WALK = 3.4;          // player speed, units per second
const DRAG = 1.8;          // white cells slow down by this per second
const BAC_SPEED = 0.3;
const MAX_STEP = 1 / 30;

function rng(seed) { // mulberry32
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clean = (v) => (Number.isFinite(v) ? v : 0);

/**
 * createTrapField({radius, seed, cells = 5, bacteria = 3, wander = 1, layout}) ->
 *   {player:{x,z}, cells:[{x,z,vx,vz,r,fed}], bacteria:[{x,z,r,alive,by}], trapped, allTrapped, radius, step}
 * layout {player, cells:[{x,z}], bacteria:[{x,z}]} overrides the random start (the tests use it); wander 0 keeps idle cells still.
 */
export function createTrapField({ radius = 10, seed = 1, cells = 5, bacteria = 3, wander = 1, layout = null } = {}) {
  const rand = rng(seed);
  const ring = (n, frac, phase) => Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.4, d = radius * frac * (0.85 + rand() * 0.3);
    return { x: Math.sin(a) * d, z: -Math.cos(a) * d };
  });
  const cellPos = layout?.cells ?? ring(cells, 0.38, rand() * 6.28);
  const bacPos = layout?.bacteria ?? ring(bacteria, 0.72, rand() * 6.28);
  const player = { x: layout?.player?.x ?? 0, z: layout?.player?.z ?? radius * 0.7, r: PLAYER_R, speed: 0 };
  const cs = cellPos.map((p) => ({ x: p.x, z: p.z, vx: 0, vz: 0, r: CELL_R, fed: 0, stun: 0, ax: 0, az: 0, turn: rand() * 2 }));
  const bs = bacPos.map((p) => ({ x: p.x, z: p.z, r: BAC_R, alive: true, by: -1, dx: rand() - 0.5, dz: rand() - 0.5 }));
  let trapped = 0;

  const keepIn = (o, bounce) => {
    const lim = radius - o.r, d = Math.hypot(o.x, o.z);
    if (d > lim && d > 0) {
      const nx = o.x / d, nz = o.z / d;
      o.x = nx * lim; o.z = nz * lim;
      if (bounce && 'vx' in o) { const vn = o.vx * nx + o.vz * nz; if (vn > 0) { o.vx -= (1 + bounce) * vn * nx; o.vz -= (1 + bounce) * vn * nz; } }
    }
  };
  keepIn(player, 0); cs.forEach((c) => keepIn(c, 0)); bs.forEach((b) => keepIn(b, 0));

  function sub(h, input, events) {
    // The player walks.
    let mx = clean(input.moveX), my = clean(input.moveY);
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const yaw = clean(input.yaw), s = Math.sin(yaw), c = Math.cos(yaw);
    const vx = (mx * c - my * s) * WALK, vz = (-mx * s - my * c) * WALK;
    player.x += vx * h; player.z += vz * h; player.speed = Math.hypot(vx, vz);
    keepIn(player, 0);

    // White cells: idle drift, drag, then shoved by the player and by each other.
    for (const cell of cs) {
      cell.turn -= h;
      if (cell.turn <= 0) { cell.turn = 1.5 + rand() * 2; const a = rand() * 6.283; cell.ax = Math.cos(a) * 0.7 * wander; cell.az = Math.sin(a) * 0.7 * wander; }
      cell.stun = Math.max(0, cell.stun - h);
      cell.vx += cell.ax * h; cell.vz += cell.az * h;
      const k = Math.exp(-DRAG * h);
      cell.vx *= k; cell.vz *= k;
      cell.x += cell.vx * h; cell.z += cell.vz * h;

      const dx = cell.x - player.x, dz = cell.z - player.z, min = cell.r + player.r, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : -1;
        cell.x = player.x + nx * min; cell.z = player.z + nz * min;
        const push = 2.6 + player.speed * 1.15; // a firm shove, firmer the faster you walk
        const vn = cell.vx * nx + cell.vz * nz;
        if (vn < push) { cell.vx += (push - vn) * nx; cell.vz += (push - vn) * nz; }
      }
      keepIn(cell, 0.4);
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j], dx = b.x - a.x, dz = b.z - a.z, min = a.r + b.r, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, o = (min - d) / 2;
        a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      }
    }

    // Bacteria creep about slowly (they are not shoved by you).
    for (const b of bs) {
      if (!b.alive) continue;
      b.x += b.dx * BAC_SPEED * h; b.z += b.dz * BAC_SPEED * h;
      const lim = radius - b.r, d = Math.hypot(b.x, b.z);
      if (d >= lim) { b.dx = -b.x / (d || 1) * (0.3 + rand() * 0.5); b.dz = -b.z / (d || 1) * (0.3 + rand() * 0.5); keepIn(b, 0); }
    }

    // A cell sliding onto a bacterium engulfs it.
    for (let i = 0; i < cs.length; i++) for (let j = 0; j < bs.length; j++) {
      const cell = cs[i], b = bs[j];
      if (!b.alive) continue;
      if (Math.hypot(cell.x - b.x, cell.z - b.z) < cell.r + b.r * 0.6) {
        b.alive = false; b.by = i; cell.fed++; cell.stun = 0.9; cell.vx *= 0.25; cell.vz *= 0.25;
        trapped++;
        events.push({ type: 'cellTrapped', cell: i, bacterium: j });
      }
    }
  }

  return {
    radius, player, cells: cs, bacteria: bs,
    get trapped() { return trapped; },
    get allTrapped() { return bs.every((b) => !b.alive); },
    step(dt, input = {}) {
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      const n = Math.max(1, Math.ceil(dt / MAX_STEP)), events = [];
      if (dt === 0) { sub(0, input, events); return events; }
      for (let i = 0; i < n; i++) sub(dt / n, input, events);
      return events;
    },
  };
}
