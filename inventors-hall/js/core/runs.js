// How each guided invention runs when it is finished: the mechanism solver on the parts as built
// (with the record's power source), or the process model for the smithy and the Nile. Each run
// returns what it measured for every key of the record's `run.expect`, how it got it, and frames
// for the drawing to play back.
//
//   RUNS[inventionId](ctx) -> { measured: {key: {value, how, note?}}, failure?, failed?, why?,
//                               problems, frames, summary, times? }
//   how: 'solver'   the mechanism solver, on the parts as placed
//        'process'  core/process.js on the research's numbers
//        'built'    read off the build itself (a ratio, an angle, a height)
//        'calc'     the research's own arithmetic, worked with the built machine's numbers
//        'research' the record's figure, shown, not simulated (said so in the note)
import { buildGraph, partPose } from './mech/graph.js';
import { solve } from './mech/solve.js';
import { pull, hand, weight, water, steam, sourceTorqueAt } from './mech/power.js';
import { G, P_ATM, WATT_CONDENSER_PA, HAULER_N } from './mech/constants.js';
import { recognise } from './recognise.js';
import { sub, len, dot, qRotate } from './vec.js';
import * as PR from './process.js';

const KGF = G;
const ANCHOR_ID = { ground: '@ground', water: '@water' };
const fin = (v) => (Number.isFinite(v) ? v : 0);

/** Playback speeds the drawing uses for each run (its frames are in real seconds). */
const TIMES = {
  'treadwheel-crane': { speed: 12, label: 'shown 12 times faster' },
  'pot-bellows-hearth': { speed: 30, label: 'ten minutes of pumping in twenty seconds' },
  'bronze-axe-casting': { speed: 1, label: '' },
  nilometer: { speed: 1, label: 'a year in half a minute' },
};
export const runTimes = (id) => TIMES[id] || { speed: 1, label: '' };

// ── Building the machine for the solver ───────────────────────────────────────────────────────

/**
 * The placed parts as solver items, with the world's joins between them.
 *   only: refs the solver takes (others are left out: pipework, valves, things the research
 *         gives no mechanics for); tweak(item): change an item; defs: replacement definitions.
 */
export function machine(ctx, { only, tweak, defs, extraJoins = [], floorY } = {}) {
  const keep = only ? new Set(only) : null;
  const items = [];
  for (const it of ctx.world.items) {
    if (!it.placed || (keep && !keep.has(it.id))) continue;
    const c = { id: it.id, kind: 'part', defId: it.defId, pos: { ...it.pos }, quat: { ...it.quat }, on: it.on ?? null, fixed: it.fixed === true };
    if (tweak) tweak(c);
    items.push(c);
  }
  items.push({ id: '@ground', kind: 'part', defId: '@ground', pos: { x: 0, y: -0.005, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, fixed: true, on: null });
  items.push({ id: '@water', kind: 'part', defId: '@water', pos: { x: 0, y: -50, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, fixed: true, on: null });
  const have = new Set(items.map((i) => i.id));
  const joins = [];
  for (const j of [...ctx.world.joins, ...extraJoins]) {
    if (j.process || ['place-in', 'pour', 'heat-to', 'fill', 'operate'].includes(j.joint) || j.b == null) continue;
    const a = ANCHOR_ID[j.a] ?? j.a, b = ANCHOR_ID[j.b] ?? j.b;
    if (!have.has(a) || !have.has(b)) continue;
    if (keep && !(keep.has(a) || a.startsWith('@')) ) continue;
    joins.push({ ...j, a, b });
  }
  const d = defs || ctx.defs;
  return { items, joins, graph: buildGraph(items, joins, { defs: d, floorY: floorY ?? ctx.inv.build?.floorY ?? 0 }) };
}

/** Rebuild a machine with its items where the solver last left them (to start a new phase). */
function rebuildAt(m, res, ctx, opts = {}) {
  const items = m.items.map((it) => {
    const b = res.bodies[it.id];
    return b && !it.id.startsWith('@') ? { ...it, pos: { ...b.pos }, quat: { ...b.quat } } : { ...it };
  });
  if (opts.tweak) items.forEach(opts.tweak);
  return { items, joins: m.joins, graph: buildGraph(items, m.joins, { defs: opts.defs || ctx.defs, floorY: ctx.inv.build?.floorY ?? 0 }) };
}

/** Step the solver for `seconds`, keeping frames (every `every` s) and a callback per step. */
export function runFor(graph, sources, seconds, { dt = 1 / 120, every = 1 / 30, each, frames = [], t0 = 0, until } = {}) {
  let r = null;
  const n = Math.round(seconds / dt);
  let next = 0;
  for (let i = 0; i < n; i++) {
    r = solve(graph, { sources }, dt);
    const t = t0 + (i + 1) * dt;
    if (each) each(r, t);
    if (frames && t >= next - 1e-9) { frames.push(frameOf(r, t)); next = t + every; }
    if (until && until(r, t)) break;
  }
  return r;
}
export function frameOf(r, t) {
  const bodies = {};
  for (const [id, b] of Object.entries(r.bodies)) if (!id.startsWith('@')) bodies[id] = { pos: b.pos, quat: b.quat, omega: b.omega, motion: b.motion };
  const ropes = {};
  for (const [id, rp] of Object.entries(r.ropes || {})) ropes[id] = { points: rp.points, taut: rp.taut, tension_N: rp.tension_N };
  return { t, bodies, ropes, phase: r.sources?.[0]?.phase };
}
const stallOf = (r) => (r?.problems || []).find((p) => p.kind === 'stall') || null;
const badProblems = (r) => (r?.problems || []).filter((p) => ['jam', 'stall', 'unsupported', 'overload', 'tip', 'slip'].includes(p.kind));

const S = (value, how, note) => ({ value, how, ...(note ? { note } : {}) });

// ── The inventions ──────────────────────────────────────────────────────────────────────────

export const RUNS = {
  // The fire under the bellows: ten minutes at the worker's pace, and the same with no blast.
  'pot-bellows-hearth': (ctx) => {
    const rate = ctx.checks.strokesPerSecondPerFoot ?? 0.75;
    const input = { strokesPerSecondPerFoot: rate, heelOverHole: ctx.checks.heelOverHole !== false, reedsOutsideFire: ctx.checks.reedsOutsideFire !== false };
    const h = PR.createHearth({ charcoal_kg: ctx.checks.mass_kg ?? 4, T: ctx.proc.hearth?.T ?? 20 });
    const frames = [];
    for (let t = 0; t <= 600; t += 1) { PR.stepHearth(h, 1, input); if (t % 10 === 0) frames.push({ t, T: h.T, blast: h.blast_Lps, colour: PR.glowColour(h.T), pumping: rate }); }
    const still = PR.createHearth({ charcoal_kg: 4, T: 20 });
    for (let t = 0; t < 1800; t += 1) PR.stepHearth(still, 1, { strokesPerSecondPerFoot: 0 });
    const ok = h.T >= PR.BRONZE.copperMelts_C;
    return {
      measured: {
        hearthTemp_C: S(Math.round(h.T), 'process', `after ten minutes at ${rate} strokes a second a foot, ${Math.round(h.blast_Lps)} L of air a second`),
        copperMelts_C: S(PR.BRONZE.copperMelts_C, 'process', 'the melting point the process melts copper at'),
        withoutBlast_C: S(Math.round(still.T), 'process', 'the same charcoal with no bellows, half an hour on'),
      },
      failed: !ok, why: ok ? '' : `The bed only reaches ${Math.round(h.T)} C, short of copper's 1085 C.`,
      frames, problems: [],
      summary: `The bed in front of the nozzle reaches ${Math.round(h.T)} C (${PR.glowColour(h.T)}); with no blast the same charcoal only glows ${PR.glowColour(still.T)} at ${Math.round(still.T)} C.`,
    };
  },

  // The casting was done step by step; the run reads what came out of the mould.
  'bronze-axe-casting': (ctx) => {
    const c = ctx.proc.casting;
    const p = c.poured || {};
    const axe = c.axe;
    return {
      measured: {
        pourTemp_C: S(p.pourTemp_C != null ? Math.round(p.pourTemp_C) : null, 'process', 'the crucible as it left the fire'),
        metalAtMould_C: S(p.metalAtMould_C != null ? Math.round(p.metalAtMould_C) : null, 'process', 'after the lift and the pour (about 60 C lost, est)'),
        solidBelow_C: S(PR.BRONZE.solidus_C, 'process', 'the solidus the mould cooled below before opening'),
        tinFraction: S(p.tinFraction != null ? Math.round(p.tinFraction * 1000) / 1000 : null, 'process', 'tin over tin and copper, by weight'),
        axeMass_g: S(axe ? Math.round(axe.mass_g) : null, 'process', 'the mould full: 55 cm3 of bronze at 8.8 g/cm3'),
        edgeHardness_HV: S(axe ? Math.round(axe.hardness_HV) : null, 'process', axe ? `about, after ${axe.blows} blows on the anvil stone (est: the research's 100 cast and 170 hammered rest on one source it marks doubtful)` : ''),
      },
      frames: [], problems: [],
      // Poured too cool: the research's misrun, whatever the checks say (a resumed bench keeps the process, not the pour's check).
      ...(c.metal?.misrun ? { failure: 'metal-too-cool-or-poured-too', failureParts: ['crucible', 'mould-a'] } : {}),
      summary: axe ? `A ${Math.round(axe.mass_g)} g bronze axe, ${Math.round(p.tinFraction * 100)}% tin, its edge hammered to about ${Math.round(axe.hardness_HV)} HV (est.).` : '',
    };
  },

  // The sweep dips the empty bucket and lifts the full one: the solver works out the worker's
  // force and how long each takes; filling and emptying take about two seconds each (est).
  shaduf: (ctx) => {
    const lift = 2.0; // the build's lift: from the water to the channel
    const bucketDef = ctx.defs[ctx.item('bucket').defId];
    const cap = bucketDef.capacity_l;
    const full = { ...ctx.defs, [ctx.item('bucket').defId]: { ...bucketDef, mass_kg: bucketDef.mass_kg + cap } };
    const only = ['post-left', 'post-right', 'crossbar', 'beam', 'counterweight', 'bucket-rope', 'bucket'];
    const handN = 90; // [cat crank limits] "a man gives about 90 N ... sustained (est)"
    const frames = [];
    // Down: the worker pulls the empty bucket into the water.
    const m0 = machine(ctx, { only });
    const y0 = ctx.item('bucket').pos.y;
    let tDown = null;
    const down = runFor(m0.graph, [{ ...pull(handN), at: 'bucket' }], 12, { frames, each: (r, t) => { if (tDown == null && r.bodies.bucket.pos.y <= y0 - lift) tDown = t; }, until: (r) => r.bodies.bucket.pos.y <= y0 - lift });
    const pushDown = stallOf(solve(machine(ctx, { only }).graph, { sources: [{ ...pull(1), at: 'bucket' }] }, 0));
    // Up: full, from where it dipped.
    const m1 = rebuildAt(m0, down, ctx, { defs: full });
    // The worker's lift on a full bucket with the sweep level (as the research works it).
    const balance = stallOf(solve(machine(ctx, { only, defs: full }).graph, { sources: [{ ...pull(1, { x: 0, y: 1, z: 0 }), at: 'bucket' }] }, 0));
    let tUp = null;
    const yLow = down.bodies.bucket.pos.y;
    const t0 = frames.length ? frames[frames.length - 1].t : 0;
    const pause = [];
    for (let i = 1; i <= 60; i++) pause.push({ ...frames[frames.length - 1], t: t0 + i / 30, filling: true });
    frames.push(...pause);
    const up = runFor(m1.graph, [{ ...pull(handN, { x: 0, y: 1, z: 0 }), at: 'bucket' }], 15, { frames, t0: t0 + 2, each: (r, t) => { if (tUp == null && r.bodies.bucket.pos.y >= yLow + lift) tUp = t - t0 - 2; }, until: (r) => r.bodies.bucket.pos.y >= yLow + lift });
    void up;
    const fillEmpty = 4; // est: two seconds to fill, two to tip it into the channel
    const cycle = (tDown ?? 99) + (tUp ?? 99) + fillEmpty;
    const flow = tDown != null && tUp != null ? cap / cycle : 0;
    const beamDef = ctx.defs[ctx.item('beam').defId];
    const pivotX = beamDef.pivotAt_m;
    const arms = { counterweight: Math.abs(-beamDef.size.x / 2 - pivotX), bucket: Math.abs(beamDef.size.x / 2 - pivotX) };
    const cw = ctx.defs[ctx.item('counterweight').defId].mass_kg;
    return {
      measured: {
        leverRatio: S(arms.bucket / arms.counterweight, 'built', `bucket arm ${arms.bucket.toFixed(2)} m, counterweight arm ${arms.counterweight.toFixed(2)} m`),
        counterweight_kg: S(cw, 'built', 'the counterweight as built'),
        handForce_kgf: S(balance ? balance.numbers.needed_N / KGF : null, 'solver', `the lift on the full bucket; pushing the empty one down takes ${pushDown ? (pushDown.numbers.needed_N / KGF).toFixed(1) : '?'} kgf`),
        lift_m: S(lift, 'built', 'from the water to the channel'),
        flow_l_s: S(flow, 'solver', `${cap} L a dip; down ${tDown?.toFixed(1)} s and up ${tUp?.toFixed(1)} s with the worker's 90 N, plus about 4 s to fill and empty (est)`),
      },
      frames, problems: badProblems(down),
      summary: `The worker needs about ${balance ? (balance.numbers.needed_N / KGF).toFixed(1) : '?'} kg-force to lift a full bucket; a dip and lift takes ${cycle.toFixed(0)} s, so ${(flow * 60).toFixed(0)} L a minute.`,
    };
  },

  // A year of the river in the well, read against the scale.
  nilometer: (ctx) => {
    const peak = ctx.opts.peakCubits ?? 15;
    const n = PR.createNilometer({ peakCubits: peak, day: 120, silted: !ctx.placed('inlet') ? false : ctx.proc.nile?.silted });
    const frames = [];
    for (let d = 0; d < 365; d += 2) { PR.stepNilometer(n, 2); frames.push({ t: d / 12, day: n.day % 365, level_m: n.well_m, reading: PR.readGauge(n.well_m) }); }
    const high = PR.readGauge(n.high_m);
    const scale = ctx.defs[ctx.item('scale').defId];
    return {
      measured: {
        level_cubits: S(Math.round(high.value_cubits * 10) / 10, 'process', `the highest the water stood in the well: ${high.cubits} cubits ${high.palms} palms, "${high.meaning}"`),
        cubit_m: S(scale.cubit_m, 'built', 'the marks on the wall'),
        sixteenCubits_m: S(Math.round(16 * scale.cubit_m * 100) / 100, 'built', 'sixteen cubits up the scale'),
        ladder: S(PR.PLINY, 'research', "Pliny's ladder, read off the height"),
      },
      frames, problems: [], summary: `This year the river rose to ${high.cubits} cubits ${high.palms} palms: "${high.meaning}".`,
    };
  },

  // Haul the lashed block on the wet track, then up the ramp; the solver gives the pull each
  // needs. The dry track and the steeper ramp are the same machine on other ground.
  'block-sledge-ramp': (ctx) => {
    const wet = !ctx.skipped(7) && (ctx.checks.water_pct ?? 3.5) >= 2;
    const onRamp = ctx.item('sledge').placed && ctx.world.joins.some((j) => j.a === 'sledge' && j.b === 'ramp');
    const haulers = ctx.checks.haulers ?? 11;
    const needOn = (track, wetNow, slope) => {
      // The sledge and its block on a straight stretch of track at this slope.
      const q = { x: 0, y: 0, z: Math.sin(Math.atan(slope) / 2), w: Math.cos(Math.atan(slope) / 2) };
      const only = ['sledge', 'block', 'haul-ropes', track];
      const m = machine(ctx, { only, tweak: (it) => { if (it.id === track) { it.wet = wetNow; it.quat = q; it.pos = { x: 0, y: 0.05, z: 0 }; } if (it.id === 'sledge') { it.quat = q; it.pos = { x: 0, y: 0.25, z: 0 }; } if (it.id === 'block') { it.quat = q; it.pos = { ...qRotate(q, { x: 0, y: 0.675, z: 0 }) }; } if (it.id === 'haul-ropes') it.pos = { x: 6, y: 0.6 + 6 * slope, z: 0 }; } });
      const joins = m.joins.filter((j) => !(j.a === 'sledge' && j.joint === 'slider' && j.b !== track));
      if (!joins.some((j) => j.a === 'sledge' && j.joint === 'slider')) joins.push({ id: 'run-slide', a: 'sledge', aPort: 'runner', b: track, bPort: 'way', joint: 'slider' });
      const g = buildGraph(m.items, joins, { defs: ctx.defs });
      const up = { x: Math.cos(Math.atan(slope)), y: Math.sin(Math.atan(slope)), z: 0 };
      const st = stallOf(solve(g, { sources: [{ ...hand({ haulers: 1, dir: up }), at: 'haul-ropes', end: 'B' }] }, 0));
      return { need: st ? st.numbers.needed_N : 0, g, up };
    };
    const lvlWet = needOn('track', true, 0), lvlDry = needOn('track', false, 0);
    const r10 = needOn('ramp', true, 0.1), r20 = needOn('ramp', true, 0.2);
    const crew = (N) => Math.ceil(N / HAULER_N - 1e-9);
    // Play the haul: on the track as wetted (or not), then up the ramp.
    const frames = [];
    const here = onRamp ? needOn('ramp', wet, 0.1) : needOn('track', wet, 0);
    // The haul as built: the sledge where it stands, on the ground it stands on.
    const way = onRamp ? 'ramp' : 'track';
    const pm = machine(ctx, { only: ['sledge', 'block', 'haul-ropes', way], tweak: (it) => { if (it.id === way) it.wet = wet; } });
    const pj = pm.joins.filter((j) => !(j.a === 'sledge' && j.joint === 'slider' && j.b !== way));
    const pg = buildGraph(pm.items, pj, { defs: ctx.defs });
    const res = runFor(pg, [{ ...hand({ haulers, dir: here.up }), at: 'haul-ropes', end: 'B' }], 12, { frames });
    const stuck = stallOf(res);
    // The lever: tipping one edge takes about half the block's weight at that edge (research).
    const lev = ctx.defs[ctx.item('lever').defId];
    const blockKg = ctx.defs[ctx.item('block').defId].mass_kg;
    const lm = leverEffort(ctx, lev, blockKg / 2);
    return {
      measured: {
        pullLevelDry_kN: S(lvlDry.need / 1000, 'solver', 'the block on its sledge, level dry sand'),
        haulersLevelDry: S(crew(lvlDry.need), 'solver', '500 N a hauler'),
        pullLevelWet_kN: S(lvlWet.need / 1000, 'solver', 'level, the sand wetted'),
        haulersLevelWet: S(crew(lvlWet.need), 'solver', '500 N a hauler'),
        pullRamp10Wet_kN: S(r10.need / 1000, 'solver', 'up the 1 in 10 ramp, wetted'),
        haulersRamp10Wet: S(crew(r10.need), 'solver', '500 N a hauler'),
        pullRamp20Wet_kN: S(r20.need / 1000, 'solver', 'the same on a 1 in 5 ramp'),
        haulersRamp20Wet: S(crew(r20.need), 'solver', '500 N a hauler'),
        leverEffort_kgf: S(lm / KGF, 'solver', `the ${lev.size.x} m lever over its fulcrum, half the block's weight on its tip`),
      },
      frames, problems: badProblems(res),
      failure: stuck && onRamp ? 'ramp-too-steep-for-the-crew' : undefined,
      failed: !!stuck, why: stuck ? `${haulers} haulers give ${haulers * HAULER_N} N; the sledge needs ${Math.round(here.need)} N here.` : '',
      summary: `On wetted sand the 1.6 t load needs ${(lvlWet.need / 1000).toFixed(1)} kN, ${crew(lvlWet.need)} haulers; dry it needs ${(lvlDry.need / 1000).toFixed(1)} kN. Up the ramp, ${(r10.need / 1000).toFixed(1)} kN.`,
    };
  },

  // A treader on the cleats turns the screw at his own 75 W; the solver lifts the water.
  'archimedes-screw': (ctx) => {
    const only = ['core', 'blades', 'casing', 'hoops', 'treads', 'frame', 'pivot-top', 'pivot-bottom'];
    const inWater = ctx.checks.lowerMouthInWater !== false;
    const m = machine(ctx, { only, tweak: (it) => { if (it.id === 'core') it.inWater = inWater && ctx.checks.pitched !== false; } });
    const back = ctx.checks.direction === 'backward';
    const src = { ...weight({ force_N: 700, arm_m: 0.33, power_W: 75 }), at: 'core', ...(back ? { dir: -1 } : {}) };
    const frames = [];
    let flowSum = 0, powSum = 0, wSum = 0, n = 0;
    const res = runFor(m.graph, [src], 30, { frames, every: 1 / 20, each: (r, t) => {
      if (t > 20) { flowSum += r.outputs.flow_l_s; const w = Math.abs(r.bodies.core.omega); wSum += w; powSum += sourceTorqueAt(src, w) * w; n++; }
    } });
    const rpm = n ? (wSum / n) * 60 / (2 * Math.PI) : 0;
    const lo = portW(m.graph, 'core', 'lower'), hi = portW(m.graph, 'core', 'upper');
    const L = len(sub(hi, lo));
    const angle = (Math.asin(Math.min(1, (hi.y - lo.y) / L)) * 180) / Math.PI;
    const flow = n ? flowSum / n : 0;
    const named = recognise(m.graph, res, { machines: ctx.world.content.machines }).find((x) => x.machineId === 'archimedes-screw');
    return {
      measured: {
        angle_deg: S(angle, 'built', '3-4-5: the upper end raised three-fifths of the length'),
        lift_m: S(hi.y - lo.y, 'built', 'from the lower mouth to the upper'),
        power_W: S(n ? powSum / n : 0, 'solver', 'what the treader puts in, turning it at his pace'),
        stopAngle_deg: S(ctx.defs[ctx.item('core').defId].stopAngle_deg, 'built', 'past this the pockets spill (the solver lifts nothing)'),
        flow_l_s: S(flow, 'solver', `at ${rpm.toFixed(1)} turns a minute, ${ctx.defs[ctx.item('core').defId].flow_l_per_rev} L a turn`),
      },
      frames, problems: badProblems(res), notes: named ? [`Recognised: ${named.name}`] : [],
      failed: !(flow > 0), why: flow > 0 ? '' : 'It turns, but no water comes up.',
      summary: `One man treading turns it at ${rpm.toFixed(0)} turns a minute and it lifts ${flow.toFixed(2)} L a second (${(flow * 60).toFixed(0)} L a minute) ${(hi.y - lo.y).toFixed(1)} m.`,
    };
  },

  // Two treaders in the wheel wind the rope on the axle; five falls lift the 2.5 t stone.
  'treadwheel-crane': (ctx) => {
    const only = ['legs', 'upper-block', 'lower-block', 'rope', 'axle', 'treadwheel', 'tongs', 'stone'];
    const taut = ctx.checks.taut !== false && ctx.placed('guys');
    const m = machine(ctx, { only, tweak: (it) => { if (it.id === 'legs' && taut) it.fixed = true; } });
    const back = ctx.checks.windsOnForward === false;
    const src = { ...weight({ walkers: ctx.checks.walkers ?? 2, force_N_each: 700, wheelRadius_m: 2, walk_m_s: 0.5 }), at: 'treadwheel', ...(back ? { dir: -1 } : {}) };
    const frames = [];
    let vSum = 0, n = 0;
    const res = runFor(m.graph, [src], 160, { frames, every: 0.5, each: (r, t) => { if (t > 100) { vSum += r.bodies.stone.vel.y; n++; } } });
    const named = recognise(m.graph, res, { machines: ctx.world.content.machines });
    const bt = named.find((x) => x.machineId === 'block-and-tackle' || x.machineId === 'treadwheel-crane');
    const rope = m.graph.ropes.find((r) => r.id === 'rope');
    const falls = rope ? rope.contacts.filter((c) => c.part === 'lower-block' || c.part === 'tongs').reduce((s, c) => s + (c.kind === 'over' ? 2 : 1), 0) : 0;
    const R = ctx.defs[ctx.item('treadwheel').defId].radius_m, r = ctx.defs[ctx.item('axle').defId].radius_m;
    const ideal = (2 * 700 * (R / r) * falls) / G / 1000;
    const load = ctx.defs[ctx.item('stone').defId].mass_kg;
    const v = n ? vSum / n : 0;
    return {
      measured: {
        falls: S(falls, 'built', 'rope parts holding the lower block'),
        wheelAxleRatio: S(R / r, 'built', `wheel ${R} m over drum ${r} m`),
        idealLift_t: S(ideal, 'calc', "two treaders' 700 N at the wheel's rim, times the ratio and the falls (the research's arithmetic)"),
        realLift_t: S(ideal * 0.7, 'calc', 'with the research\'s 30% friction losses'),
        load_kg: S(load, 'built', 'the stone on the tongs'),
        lift_m_s: S(v, 'solver', 'the stone rising while the treaders walk at 0.5 m/s'),
      },
      frames, problems: badProblems(res), notes: bt ? [`Recognised: ${bt.name}`] : [],
      failed: !(v > 0), why: v > 0 ? '' : 'The stone does not rise.',
      summary: `The treaders lift the ${(load / 1000).toFixed(1)} t stone at ${(v * 1000).toFixed(1)} mm a second: 10 m would take ${(10 / Math.max(v, 1e-6) / 60).toFixed(0)} minutes.`,
    };
  },

  // The stream on the paddles turns the wheel; the drum's pegs turn the horizontal wheel and the
  // runner stone on its spindle, grinding.
  'vitruvian-water-mill': (ctx) => {
    const only = ['bearings', 'shaft', 'wheel', 'drum', 'horizontal-wheel', 'spindle', 'runner', 'bedstone'];
    const grinding = !ctx.skipped(11);
    const m = machine(ctx, { only, tweak: (it) => { if (it.id === 'runner') it.grinding = grinding; } });
    const src = { ...water({ flow_kg_s: 600, speed_m_s: 3, kind: 'undershot', efficiency: 0.22 }), at: 'wheel' };
    const dips = ctx.checks.paddlesDip !== false;
    const sources = dips ? [src] : [];
    const frames = [];
    let ww = 0, wr = 0, pw = 0, n = 0;
    const res = runFor(m.graph, sources, 40, { frames, every: 1 / 20, each: (r, t) => {
      if (t > 30) { const w = Math.abs(r.bodies.wheel.omega); ww += w; wr += Math.abs(r.bodies.runner.omega); pw += sourceTorqueAt(src, w, { radius_m: 1 }) * w; n++; }
    } });
    const rpm = (w) => (n ? (w / n) * 60 / (2 * Math.PI) : 0);
    const shaftW = n ? pw / n : 0;
    const hp = shaftW / 745.7;
    return {
      measured: {
        waterPower_W: S(0.5 * src.flow_kg_s * src.stream_m_s ** 2, 'calc', 'half the stream\'s mass a second times its speed squared'),
        work_W: S(shaftW, 'solver', 'at the wheel\'s shaft'),
        hp: S(hp, 'solver', 'at the shaft'),
        wheel_rpm: S(rpm(ww), 'solver', ''),
        runner_rpm: S(rpm(wr), 'solver', 'geared down 24 : 36'),
        flour_kg_h: S(50 * hp, 'calc', 'about 50 kg an hour per horsepower (research est)'),
      },
      frames, problems: badProblems(res),
      failed: !(rpm(wr) > 0), why: rpm(wr) > 0 ? '' : 'The stones do not turn.',
      summary: `The wheel turns at ${rpm(ww).toFixed(1)} rpm and the runner at ${rpm(wr).toFixed(1)} rpm, about ${hp.toFixed(1)} hp: some ${(50 * hp).toFixed(0)} kg of flour an hour.`,
    };
  },

  'newcomen-atmospheric-engine': (ctx) => engineRun(ctx, {
    only: ['firebox', 'boiler', 'cylinder', 'piston', 'beam', 'bob-wall', 'arch-head-in', 'arch-head-out', 'piston-chain', 'pump-chain', 'pump-rods', 'mine-pump', 'balance'],
    rods: 'pump-rods', pump: 'mine-pump',
    source: steam({
      bore_m: 0.533, atmospheric: true, condense: 'cylinder',
      injection: ctx.placed('injection-pipe') && ctx.checks.waterSeal !== false && ctx.checks.sequence !== 'wrong' && !ctx.skipped(22),
      mep_Pa: ctx.inv.run.source.meanEffective_Pa ?? 66000,
    }),
    mepNote: "66 kPa (9.5 psi), measured on a later engine (South Liberty), not on the 1712 engine: at the research's 52 kPa for 1712 the 11.6 kN would barely match the pump's own 11.4 kN column",
  }),

  'watt-separate-condenser-engine': (ctx) => engineRun(ctx, {
    only: ['boiler', 'cylinder', 'steam-jacket', 'piston', 'piston-rod', 'cylinder-cover', 'beam', 'bob-wall', 'arch-head-in', 'arch-head-out', 'rod-chain', 'pump-chain', 'pump-rods', 'mine-pump', 'balance'],
    rods: 'pump-rods', pump: 'mine-pump',
    source: steam({
      bore_m: 0.813, atmospheric: false, pressure_Pa: P_ATM, condense: 'separate',
      injection: ctx.placed('condenser') && ctx.placed('cold-water-pump') && ctx.placed('air-pump') && ctx.checks.sequence !== 'wrong',
    }),
    watt: true,
  }),
};

function engineRun(ctx, { only, rods, pump, source, mepNote, watt }) {
  const m = machine(ctx, { only });
  const src = { ...source, at: 'piston', dir: { x: 0, y: -1, z: 0 } };
  const frames = [];
  let strokes = 0, last = 'power', flowSum = 0, workSum = 0, n = 0, lo = Infinity, hi = -Infinity, t60 = 0;
  const res = runFor(m.graph, [src], 75, { frames, every: 1 / 20, each: (r, t) => {
    const ph = r.sources[0].phase;
    if (t > 15) {
      if (ph !== last && ph === 'power') strokes++;
      flowSum += r.outputs.flow_l_s; workSum += r.outputs.work_W; n++; t60 += 1 / 120;
      lo = Math.min(lo, r.bodies[rods].pos.y); hi = Math.max(hi, r.bodies[rods].pos.y);
    }
    last = ph;
  } });
  const pd = ctx.defs[ctx.item(pump).defId];
  const A = Math.PI * (pd.pumpBore_m / 2) ** 2;
  const stroke = Number.isFinite(hi - lo) ? hi - lo : 0;
  const spm = t60 > 0 ? (strokes / t60) * 60 : 0;
  const flow = n ? flowSum / n : 0;
  void workSum;
  const work = 1000 * G * pd.head_m * flow / 1000; // the water raised: rho g H Q
  const area = Math.PI * (source.bore_m / 2) ** 2;
  const problems = badProblems(res);
  const runs = spm > 1 && flow > 0;
  const measured = watt ? {
    force_kN: S(source.powerForce_N / 1000, 'solver', 'the mean effective pressure on the piston'),
    meanEffectivePressure_kPa: S(source.powerForce_N / area / 1000, 'solver', 'steam above, the condenser below, less the air pump and packing'),
    condenser_kPa: S(runs ? WATT_CONDENSER_PA / 1000 : P_ATM / 1000, 'solver', runs ? 'kept cold and pumped clear of air' : 'no vacuum'),
    strokes_per_min: S(spm, 'solver', 'as fast as the boiler refills the cylinder'),
    coalSaving: S(1 - 4.2 / 13.5, 'calc', "the research's coal per horsepower-hour, Watt's 4.2 kg against Newcomen's 13.5 kg (not simulated)"),
    coal_per_hp_hour_kg: S(4.2, 'research', 'the record\'s figure from Smeaton\'s test (not simulated)'),
    duty_million_ftlb: S(18, 'research', 'the record\'s figure (not simulated)'),
  } : {
    strokes_per_min: S(spm, 'solver', 'as fast as the boiler refills the cylinder'),
    waterPerStroke_L: S(A * stroke * 1000, 'solver', `the ${(pd.pumpBore_m * 1000).toFixed(0)} mm pump over the rods' ${stroke.toFixed(2)} m stroke`),
    lift_m: S(pd.head_m, 'built', 'down the shaft to the pump'),
    flow_l_s: S(flow, 'solver', 'averaged over a minute'),
    work_W: S(work, 'solver', 'the water raised (rho g H Q), averaged over a minute'),
    workingForce_kN: S(source.powerForce_N / 1000, 'solver', 'the atmosphere on the piston over the vacuum'),
    meanEffectivePressure_kPa: S(source.powerForce_N / area / 1000, 'solver', mepNote),
  };
  const stall = stallOf(res);
  let failure;
  if (!runs && !watt && !ctx.placed('injection-pipe')) failure = 'no-injection-water';
  if (!runs && watt && !ctx.placed('cold-water-pump')) failure = 'condenser-not-kept-cold';
  if (!runs && watt && !ctx.placed('air-pump')) failure = 'air-pump-stopped-or-its-valve';
  if (!runs && !failure && stall && source.powerForce_N > 0) failure = watt ? undefined : 'load-too-heavy';
  return {
    measured, frames, problems,
    failure, failureParts: failure === 'no-injection-water' ? ['injection-pipe', 'cylinder'] : undefined,
    failed: !runs, why: runs ? '' : source.why || stall?.why || 'The engine does not stroke.',
    summary: runs ? `${spm.toFixed(1)} strokes a minute, ${flow.toFixed(1)} L of water a second raised ${pd.head_m} m: ${(work / 1000).toFixed(1)} kW.` : '',
  };
}

function portW(graph, pid, name) {
  const p = graph.parts.get(pid);
  const port = p.def.ports.find((q) => q.name === name);
  const pose = partPose(graph, pid);
  const r = qRotate(pose.quat, port.pos);
  return { x: pose.pos.x + r.x, y: pose.pos.y + r.y, z: pose.pos.z + r.z };
}

// The lever as built, with `load_kg` on its tip: the force at its far end that just tips it.
function leverEffort(ctx, lev, load_kg) {
  const k = { items: [], joins: [] };
  const L = lev.size.x;
  const pivotX = lev.pivotAt_m;
  k.items.push({ id: 'f', defId: '@ground', pos: { x: pivotX, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, fixed: true });
  k.items.push({ id: 'lever', defId: ctx.item('lever').defId, pos: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 } });
  k.items.push({ id: 'edge', defId: 'edge', pos: { x: L / 2, y: 0.1, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 } });
  k.joins.push({ id: 'l1', a: 'lever', aPort: 'pivot', b: 'f', joint: 'fulcrum' }, { id: 'l2', a: 'edge', b: 'lever', joint: 'fixed' });
  const defs = { ...ctx.defs, edge: { kind: 'load', mass_kg: load_kg, size: { x: 0.05, y: 0.05, z: 0.05 }, ports: [] } };
  const g = buildGraph(k.items, k.joins, { defs });
  const tipPort = lev.ports.find((p) => p.name === 'eye0');
  const st = stallOf(solve(g, { sources: [{ ...pull(1), at: 'lever', port: tipPort.name }] }, 0));
  void dot;
  return st ? st.numbers.needed_N : 0;
}
