// Germ kinds and how each one behaves. Pure logic. Positions are {x, z} on the arena floor.
//   bacterium: tough and steady, walks straight at you and bites.
//   virus: fragile but quick, weaves from side to side while closing in.
//   spore: drifts slowly; when near it primes for a second, then bursts in an area. Kill it before it pops.
//   boss: giant H. pylori. Telegraphs a slam on a circle, then smashes it; every second slam it spawns small germs.
// The heart's own germs (Defenders in the heart; the combat rules are the same):
//   strep: a chain of Streptococcus, a steady walker like the bacterium (strep germs really do infect heart valves).
//   staph: Staphylococcus aureus, a golden cluster that keeps its distance and lobs toxin at where you stand: a green circle
//          marks the spot and the glob lands a moment later, so step out of it.
//   clot: a loose blood clot (an embolus): slow, tough and heavy-handed. Wear it down, then engulf it.
//   colony: the boss, a bacterial colony growing on a heart valve (endocarditis; the lumpy growth is called a vegetation).
//          Telegraphs a smash on a circle like the pylori boss, sheds strep and, every third smash, a clot; below half health
//          the colony swells (rage): its smashes come faster, wider and it sheds with every one.
// The brain's own germs:
//   meningo: a meningococcus, a pair of round bacteria (the kind behind meningitis). It walks at you, then winds up and pounces on the
//            spot where you stood: a small circle marks it, so step aside.
//   prion: a clump of misfolded protein. Slow and tough, it forces nearby protein to misfold too: every few seconds it throws off a
//          small copy, a seed, so the longer it lives the worse it gets. Wear it down and engulf it first.
//   seed: the small copy a prion throws off. Fragile, quick to bite.
//   toxo: a Toxoplasma-like parasite. It keeps its distance and spits a glob of toxin where you stand; where it lands a poison cloud
//         hangs about for a few seconds and hurts anyone standing in it.
//   meningitis: the boss, a giant meningococcus. Telegraphs a smash on a circle, and every second smash it also breathes out poison
//          clouds (each ring marks where, and lingers); it sheds meningo and, every third smash, a prion. Below half health it swells
//          (rage): faster, wider, a cloud with every smash.
// `weak` is the hp at or below which a germ can be engulfed (0 = never). `ai` names how it behaves (default: its own kind).
export const GERM_KINDS = {
  bacterium: { hp: 3, r: 0.55, speed: 2.3, damage: 1, atkCd: 1.0, weak: 1, score: 10 },
  virus: { hp: 2, r: 0.35, speed: 3.6, damage: 1, atkCd: 0.8, weak: 1, score: 15 },
  spore: { hp: 4, r: 0.6, speed: 1.0, weak: 2, score: 20, fuse: 1.0, burstRadius: 2.6, burstDamage: 1 },
  boss: { boss: true, hp: 36, r: 2.0, speed: 1.3, weak: 0, score: 500, slamRadius: 4.5, slamDamage: 2, telegraph: 1.1, recover: 1.0, summonEvery: 2, summonCount: 2, summonKind: 'bacterium' },
  strep: { ai: 'bacterium', hp: 3, r: 0.55, speed: 2.4, damage: 1, atkCd: 1.0, weak: 1, score: 10 },
  staph: { ai: 'lobber', hp: 2, r: 0.5, speed: 1.9, damage: 1, atkCd: 3.4, weak: 1, score: 20, keep: 6.5, range: 12, lobTime: 1.05, lobRadius: 1.6 },
  clot: { ai: 'bacterium', hp: 6, r: 0.85, speed: 1.25, damage: 2, atkCd: 1.5, weak: 2, score: 25 },
  colony: {
    ai: 'boss', boss: true, hp: 42, r: 2.0, speed: 1.0, weak: 0, score: 600, slamRadius: 4.6, slamDamage: 2, telegraph: 1.25, recover: 1.1,
    summonEvery: 2, summonCount: 2, summonKind: 'strep', shedEvery: 3, shedKind: 'clot',
    rage: { at: 0.5, telegraph: 0.9, recover: 0.8, slamRadius: 5.4, summonEvery: 1, speed: 1.25 },
  },
  meningo: { ai: 'pouncer', hp: 3, r: 0.5, speed: 2.5, damage: 1, atkCd: 1.0, weak: 1, score: 12, range: 5.5, windup: 0.55, dashSpeed: 14, dashCd: 2.4, lungeRadius: 1.1 },
  prion: { ai: 'seeder', hp: 5, r: 0.75, speed: 0.9, damage: 1, atkCd: 1.6, weak: 2, score: 30, seedEvery: 4.2, seedKind: 'seed' },
  seed: { ai: 'bacterium', hp: 1, r: 0.3, speed: 3.0, damage: 1, atkCd: 0.9, weak: 1, score: 4 },
  toxo: { ai: 'lobber', hp: 3, r: 0.5, speed: 1.8, damage: 0, atkCd: 4.2, weak: 1, score: 25, keep: 6.5, range: 12, lobTime: 1.0, lobRadius: 2.0, cloud: { radius: 2.0, life: 4.5, warm: 0 } },
  meningitis: {
    ai: 'boss', boss: true, hp: 40, r: 2.0, speed: 1.1, weak: 0, score: 650, slamRadius: 4.4, slamDamage: 2, telegraph: 1.15, recover: 1.0,
    summonEvery: 2, summonCount: 2, summonKind: 'meningo', shedEvery: 3, shedKind: 'prion', cloudEvery: 2, cloudCount: 2, cloud: { radius: 2.4, life: 4.5, warm: 1.2 },
    rage: { at: 0.5, telegraph: 0.9, recover: 0.8, slamRadius: 5.2, summonEvery: 1, speed: 1.3, cloudEvery: 1 },
  },
};
// A boss that has swelled (rage) behaves by its table with the `rage` overrides on top.
for (const k of Object.values(GERM_KINDS)) if (k.rage) k.raged = { ...k, ...k.rage };

/** Whether a germ kind is a boss (the fight is won when the last boss falls). */
export const isBoss = (kind) => !!GERM_KINDS[kind]?.boss;

export function createGerm(kind, x, z, id) {
  const k = GERM_KINDS[kind];
  if (!k) throw new Error(`unknown germ kind: ${kind}`);
  return {
    id, kind, pos: { x, z }, hp: k.hp, maxHp: k.hp, r: k.r, weak: k.weak,
    atkCd: 0, stun: 0, age: 0, phase: (id * 1.7) % (Math.PI * 2), frozen: false,
    // spore
    fuse: null, priming: false,
    // boss
    state: 'chase', timer: 0, telegraph: null, slams: 0, raged: false,
    // lobber (and the pouncer, which uses the same slot to wind up and dash)
    lob: null, side: id % 2 ? 1 : -1,
    // seeder
    seedTimer: k.seedEvery ?? 0,
  };
}

const norm = (dx, dz) => { const d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; };

/**
 * Advance one germ by dt. `ctx` is {player, hurtPlayer(amount), spawn(kind,x,z), rng, burst(germ)}.
 * Returns 'burst' when a spore has popped (the arena removes it), otherwise undefined. Frozen germs only age (for tests).
 */
export function updateGerm(g, ctx, dt) {
  const k = GERM_KINDS[g.kind];
  g.age += dt;
  g.atkCd = Math.max(0, g.atkCd - dt);
  if (g.frozen || g.held) return undefined;
  if (g.stun > 0) { g.stun = Math.max(0, g.stun - dt); if (!k.boss) return undefined; }
  const p = ctx.player.pos;
  const dx = p.x - g.pos.x; const dz = p.z - g.pos.z;
  const d = Math.hypot(dx, dz);
  const [ux, uz] = norm(dx, dz);
  const touch = g.r + ctx.player.r + 0.1;
  const ai = k.ai ?? g.kind;

  if (ai === 'bacterium') {
    if (d > touch * 0.8) { g.pos.x += ux * k.speed * dt; g.pos.z += uz * k.speed * dt; }
    if (d <= touch && g.atkCd <= 0) { ctx.hurtPlayer(k.damage); g.atkCd = k.atkCd; }
  } else if (ai === 'virus') {
    const w = Math.sin(g.age * 4 + g.phase) * 0.9;
    const [vx, vz] = norm(ux - uz * w, uz + ux * w);
    if (d > touch * 0.8) { g.pos.x += vx * k.speed * dt; g.pos.z += vz * k.speed * dt; }
    if (d <= touch && g.atkCd <= 0) { ctx.hurtPlayer(k.damage); g.atkCd = k.atkCd; }
  } else if (ai === 'spore') {
    if (g.fuse === null) {
      g.pos.x += ux * k.speed * dt; g.pos.z += uz * k.speed * dt;
      if (d < k.burstRadius * 0.9) { g.fuse = k.fuse; g.priming = true; }
    } else {
      g.fuse -= dt;
      if (g.fuse <= 0) {
        if (d <= k.burstRadius + ctx.player.r) ctx.hurtPlayer(k.burstDamage);
        return 'burst';
      }
    }
  } else if (ai === 'lobber') {
    // keeps its distance (steps back when you close in, strafes when it is about right) and lobs toxin at where you stand
    if (g.lob) {
      g.lob.t -= dt;
      g.telegraph.t = Math.max(0, g.lob.t);
      if (g.lob.t <= 0) {
        if (k.damage > 0 && Math.hypot(p.x - g.lob.x, p.z - g.lob.z) <= g.lob.radius + ctx.player.r) ctx.hurtPlayer(k.damage);
        ctx.lobLand?.(g, g.lob);
        if (k.cloud) ctx.cloud?.(g.lob.x, g.lob.z, k.cloud.radius, { warm: k.cloud.warm, life: k.cloud.life });
        g.lob = null; g.telegraph = null; g.atkCd = k.atkCd;
      }
    } else {
      if (d > k.keep + 1) { g.pos.x += ux * k.speed * dt; g.pos.z += uz * k.speed * dt; }
      else if (d < k.keep - 1.5) { g.pos.x -= ux * k.speed * 1.1 * dt; g.pos.z -= uz * k.speed * 1.1 * dt; }
      else { g.pos.x += -uz * g.side * k.speed * 0.5 * dt; g.pos.z += ux * g.side * k.speed * 0.5 * dt; }
      if (g.atkCd <= 0 && d <= k.range) {
        g.lob = { x: p.x, z: p.z, radius: k.lobRadius, t: k.lobTime };
        g.telegraph = { x: p.x, z: p.z, radius: k.lobRadius, t: k.lobTime, dur: k.lobTime }; // aimed where you stand now
      }
    }
  } else if (ai === 'pouncer') {
    // walks at you; in range it winds up (a small circle marks the spot it will land on), then dashes there and bites whatever is on it
    if (g.lob) {
      if (g.lob.state === 'wind') {
        g.lob.t -= dt;
        g.telegraph.t = Math.max(0, g.lob.t);
        if (g.lob.t <= 0) g.lob.state = 'dash';
      } else {
        const tx = g.lob.x - g.pos.x, tz = g.lob.z - g.pos.z, td = Math.hypot(tx, tz), step = k.dashSpeed * dt;
        if (td <= step) {
          g.pos.x = g.lob.x; g.pos.z = g.lob.z;
          if (Math.hypot(p.x - g.lob.x, p.z - g.lob.z) <= g.lob.radius + ctx.player.r) ctx.hurtPlayer(k.damage);
          ctx.pounceLand?.(g, g.lob);
          g.lob = null; g.telegraph = null; g.atkCd = k.dashCd;
        } else { g.pos.x += (tx / td) * step; g.pos.z += (tz / td) * step; }
      }
    } else {
      if (d > touch * 0.8) { g.pos.x += ux * k.speed * dt; g.pos.z += uz * k.speed * dt; }
      if (d <= touch && g.atkCd <= 0) { ctx.hurtPlayer(k.damage); g.atkCd = k.atkCd; }
      else if (g.atkCd <= 0 && d <= k.range && d > touch) {
        g.lob = { x: p.x, z: p.z, radius: k.lungeRadius, t: k.windup, state: 'wind' };
        g.telegraph = { x: p.x, z: p.z, radius: k.lungeRadius, t: k.windup, dur: k.windup, tone: 'pounce' };
      }
    }
  } else if (ai === 'seeder') {
    if (d > touch * 0.8) { g.pos.x += ux * k.speed * dt; g.pos.z += uz * k.speed * dt; }
    if (d <= touch && g.atkCd <= 0) { ctx.hurtPlayer(k.damage); g.atkCd = k.atkCd; }
    g.seedTimer -= dt;
    g.priming = g.seedTimer < 0.9; // swells and glows just before it throws a seed
    if (g.seedTimer <= 0) {
      g.seedTimer = k.seedEvery;
      const a = ctx.rng() * Math.PI * 2;
      ctx.spawn(k.seedKind, g.pos.x + Math.cos(a) * (g.r + 0.5), g.pos.z + Math.sin(a) * (g.r + 0.5));
      ctx.seeded?.(g);
    }
  } else if (ai === 'boss') {
    if (!g.raged && k.rage && g.hp <= g.maxHp * k.rage.at) { g.raged = true; g.state = g.state === 'telegraph' ? g.state : 'chase'; g.timer = Math.min(g.timer, 0.4); ctx.rage?.(g); }
    const b = g.raged ? k.raged : k;
    g.timer -= dt;
    if (g.state === 'chase') {
      if (d > g.r + 1.2) { g.pos.x += ux * b.speed * dt; g.pos.z += uz * b.speed * dt; }
      if (g.timer <= 0 && d < 9) {
        g.state = 'telegraph'; g.timer = b.telegraph;
        g.telegraph = { x: p.x, z: p.z, radius: b.slamRadius, t: b.telegraph, dur: b.telegraph }; // aimed where you stand now
      }
    } else if (g.state === 'telegraph') {
      g.telegraph.t = Math.max(0, g.timer);
      if (g.timer <= 0) {
        const hit = Math.hypot(p.x - g.telegraph.x, p.z - g.telegraph.z) <= b.slamRadius + ctx.player.r;
        if (hit) ctx.hurtPlayer(b.slamDamage);
        ctx.bossSlam(g, g.telegraph);
        g.slams += 1;
        g.telegraph = null;
        if (g.slams % b.summonEvery === 0) {
          for (let i = 0; i < b.summonCount; i++) {
            const a = ctx.rng() * Math.PI * 2;
            ctx.spawn(b.summonKind ?? 'bacterium', g.pos.x + Math.cos(a) * (g.r + 0.8), g.pos.z + Math.sin(a) * (g.r + 0.8));
          }
        }
        if (b.cloudEvery && g.slams % b.cloudEvery === 0) {
          const c = b.cloud ?? k.cloud;
          for (let i = 0; i < (b.cloudCount ?? k.cloudCount ?? 1); i++) {
            const a = ctx.rng() * Math.PI * 2, r = i === 0 ? 0 : 3 + ctx.rng() * 4; // the first cloud is on the player, the rest scatter about
            ctx.cloud?.(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, c.radius, { warm: c.warm, life: c.life });
          }
        }
        if (b.shedEvery && g.slams % b.shedEvery === 0) {
          const a = ctx.rng() * Math.PI * 2;
          ctx.spawn(b.shedKind, g.pos.x + Math.cos(a) * (g.r + 1.2), g.pos.z + Math.sin(a) * (g.r + 1.2));
        }
        g.state = 'recover'; g.timer = b.recover;
      }
    } else { // recover: open to attack
      if (g.timer <= 0) { g.state = 'chase'; g.timer = 1.0; }
    }
  }
  return undefined;
}
