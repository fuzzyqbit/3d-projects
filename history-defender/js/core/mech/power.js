// Power sources in a simple but true form. Each constructor returns a plain source record; give
// it `at: partId` (and `port`, or `end: 'A'|'B'` for a rope's free end) and pass it to solve().
// sourceTorqueAt() gives the drive a source delivers in its own push direction at a speed in
// that direction (rad/s for turning sources, m/s for pulls and pistons). A hand can also drag
// (a negative drive) when the machine outruns it.
import {
  G, P_ATM, RHO_AIR, RHO_STEAM_100C, MAN_CRANK_N, CRANK_RADIUS_M, HAND_MAX_M_S, PULL_HAND_MAX_M_S,
  WATER, OVERSHOT_FULL_RIM_M_S, SAIL_CP, BETZ, SAIL_RUNAWAY_TSR, NEWCOMEN_CYLINDER_PA, WATT_CONDENSER_PA,
  WATT_LOSS_PA, STEAM_PER_STROKE_FACTOR, NEWCOMEN_STROKES_PER_MIN, HAULER_N, TREAD_ARM_FRACTION,
} from './constants.js';

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const pos = (v, d = 0) => Math.max(0, fin(v, d));

/** A man at a crank handle: `handForce_N` at radius `radius_m`. dir: +1, −1 or 'auto' (the way that lifts). */
export function crank(handForce_N = MAN_CRANK_N, radius_m = CRANK_RADIUS_M, dir = 'auto') {
  return { kind: 'crank', turning: true, force_N: pos(handForce_N), radius_m: Math.max(0.01, pos(radius_m, CRANK_RADIUS_M)), dir, handMax_m_s: HAND_MAX_M_S };
}

/** A hand pulling with `force_N` (down unless `dir` is a vector), on a part's port or a rope's free end. */
export function pull(force_N, dir = { x: 0, y: -1, z: 0 }) {
  return { kind: 'pull', turning: false, force_N: pos(force_N), dir, handMax_m_s: PULL_HAND_MAX_M_S };
}

/**
 * A hauling crew pulling straight on a rope's free end (or a part's port): `haulers` × `force_N_each`
 * (500 N each from the Nile research). `dir` is the way they pull; by default, from the rope's last
 * contact towards where the rope was laid out. A crank is a hand force at a radius; this is the
 * radius-free case (ruling, as in tools/build-content.mjs).
 */
export function hand({ haulers = 1, force_N_each = HAULER_N, force_N, dir = null } = {}) {
  const F = force_N != null ? pos(force_N) : pos(haulers, 1) * pos(force_N_each, HAULER_N);
  return { kind: 'hand', turning: false, force_N: F, haulers: pos(haulers, 1), dir, handMax_m_s: PULL_HAND_MAX_M_S };
}

/**
 * A weight driving the machine.
 *   weight(mass_kg, drop_m): a falling weight that can drop drop_m before it lands.
 *   weight({force_N | mass_kg | walkers & force_N_each, arm_m | wheelRadius_m, power_W?, drop_m?}):
 *     a body's weight acting at a distance from a pivot (a treadwheel's walkers, treads on a
 *     screw, a shaduf's counterweight): a turning drive of F × arm, held to power_W when given.
 *     With only a wheel radius, the arm is 0.4 of it (catalogue, treadwheel).
 */
export function weight(a, b) {
  if (typeof a === 'object' && a) {
    const o = a;
    const F = o.force_N != null ? pos(o.force_N)
      : o.walkers != null ? pos(o.walkers) * pos(o.force_N_each, 700)
        : pos(o.mass_kg) * G;
    const arm = o.arm_m != null ? pos(o.arm_m) : o.wheelRadius_m != null ? TREAD_ARM_FRACTION * pos(o.wheelRadius_m) : null;
    // Walkers keep their own pace: with `walk_m_s` and a wheel radius, the wheel is driven only up
    // to that rim speed (they cannot be outrun, and do not run).
    const walk = o.walk_m_s != null && o.wheelRadius_m != null ? { walk_m_s: pos(o.walk_m_s), rim_m: pos(o.wheelRadius_m) } : {};
    if (arm != null) return { kind: 'weight', turning: true, force_N: F, mass_kg: F / G, arm_m: Math.max(arm, 1e-3), power_W: o.power_W != null ? pos(o.power_W) : null, drop_m: o.drop_m != null ? pos(o.drop_m) : Infinity, dir: o.dir ?? 'auto', ...walk };
    return { kind: 'weight', turning: false, force_N: F, mass_kg: F / G, drop_m: o.drop_m != null ? pos(o.drop_m) : Infinity, power_W: o.power_W != null ? pos(o.power_W) : null, dir: o.dir || { x: 0, y: -1, z: 0 } };
  }
  const m = pos(a);
  return { kind: 'weight', turning: false, mass_kg: m, force_N: m * G, drop_m: pos(b), dir: { x: 0, y: -1, z: 0 } };
}

/**
 * A water wheel's drive. Overshot: P = η·ρ·g·Q·H (the water's weight). Undershot: P = η·½·ρ·Q·v²
 * (the stream's speed; v from `speed_m_s`, else √(2·g·head)).
 */
export function water({ flow_kg_s = 0, head_m = 0, speed_m_s, kind = 'overshot', efficiency } = {}) {
  const k = kind === 'undershot' ? 'undershot' : 'overshot';
  const Q = pos(flow_kg_s), H = pos(head_m);
  const v = speed_m_s != null ? pos(speed_m_s) : Math.sqrt(2 * G * H);
  // A record's own efficiency (the mill research's 22%) overrides the catalogue's middle value.
  const eta = efficiency > 0 && efficiency <= 1 ? efficiency : WATER[k].efficiency;
  const power_W = k === 'overshot' ? eta * Q * G * H : eta * 0.5 * Q * v * v;
  return { kind: 'water', turning: true, wheel: k, flow_kg_s: Q, head_m: H, stream_m_s: v, efficiency: eta, power_W, dir: 'auto' };
}

/** Windmill sails sweeping `area_m2` in a wind of `wind_m_s`: P = Cp·½·ρ·A·v³ at best. */
export function sail(area_m2, wind_m_s) {
  const A = pos(area_m2), v = pos(wind_m_s);
  const cp = Math.min(SAIL_CP, BETZ);
  return { kind: 'sail', turning: true, area_m2: A, wind_m_s: v, radius_m: Math.sqrt(A / Math.PI), power_W: cp * 0.5 * RHO_AIR * A * v ** 3, dir: 'auto' };
}

/**
 * A steam cylinder. atmospheric: the atmosphere drives the piston into the vacuum left by
 * condensing steam (Newcomen); otherwise steam at `pressure_Pa` drives it. condense: 'cylinder'
 * (a jet inside the cylinder), 'separate' (Watt's condenser) or 'none' (exhaust to the air).
 * `injection: false` means no condensing water. `mep_Pa` sets the mean effective pressure (a
 * record's measured figure) in place of the constants' Newcomen 52 kPa or Watt 72.5 kPa. The source runs a stroke cycle in solve():
 * 'power' (pushes along `dir`, default down) until the piston has travelled `stroke_m`, then
 * 'admit' (steam refills the cylinder) until it is back, as long as the boiler keeps up.
 */
export function steam({ bore_m = 0.533, pressure_Pa, atmospheric = true, condense = 'cylinder', injection = true, stroke_m, boiler_kg_s, dir, mep_Pa } = {}) {
  const bore = pos(bore_m);
  const area = Math.PI * (bore / 2) ** 2;
  const p = pressure_Pa != null ? pos(pressure_Pa) : P_ATM + 1.5 * 6894.76; // boiler 1.5 psi gauge [steam boiler_pressure_gauge_psi]
  const c = ['cylinder', 'separate', 'none'].includes(condense) ? condense : 'none';
  let pUnder, loss = 0, why = '';
  if (c === 'none' || !injection) {
    pUnder = P_ATM;
    why = c === 'none' ? 'The steam is not condensed, so it leaves no vacuum.' : 'No injection water: the steam is not condensed, so there is no vacuum and no force.';
  } else if (c === 'cylinder') pUnder = mep_Pa > 0 ? P_ATM - Math.min(P_ATM, mep_Pa) : NEWCOMEN_CYLINDER_PA;
  else { pUnder = WATT_CONDENSER_PA; loss = mep_Pa > 0 ? Math.max(0, P_ATM - WATT_CONDENSER_PA - mep_Pa) : WATT_LOSS_PA; }
  const pDrive = atmospheric ? P_ATM : p;
  const powerForce_N = Math.max(0, (pDrive - pUnder - loss) * area);
  if (!why && powerForce_N === 0) why = 'The steam is no stronger than what is under the piston, so there is no force.';
  // The return stroke: [steam newcomen return_stroke] "the weight of the pump rods lifts the
  // piston while steam refills the cylinder". Steam at about atmospheric pressure only fills the
  // space (any excess blows off at the snifting valve), so it adds no push (ruling).
  const returnForce_N = 0;
  const factor = STEAM_PER_STROKE_FACTOR[c] ?? STEAM_PER_STROKE_FACTOR.cylinder;
  return {
    kind: 'steam', turning: false, bore_m: bore, area_m2: area, pressure_Pa: p, atmospheric: !!atmospheric, condense: c,
    injection: !!injection, powerForce_N, returnForce_N, stroke_m: stroke_m != null ? pos(stroke_m) : null,
    steamFactor: factor, boiler_kg_s: boiler_kg_s != null ? pos(boiler_kg_s) : null,
    dir: dir || { x: 0, y: -1, z: 0 }, why,
  };
}

/** Steam used per stroke, kg: a cylinder-full at 100 °C times the condensing waste factor. */
export function steamPerStroke(src, stroke_m) {
  return src.area_m2 * pos(stroke_m) * RHO_STEAM_100C * src.steamFactor;
}
/** A boiler matched to the engine: enough steam for the research's 12 strokes a minute (ruling). */
export const defaultBoiler_kg_s = (src, stroke_m) => (steamPerStroke(src, stroke_m) * NEWCOMEN_STROKES_PER_MIN) / 60;

/**
 * Drive in the source's push direction at speed `v` along it (rad/s for turning sources, m/s
 * otherwise; negative means the machine is driving it backwards). `ctx.radius_m` is the wheel's
 * radius for water wheels. Returns N·m for turning sources, N otherwise; never NaN, and negative
 * only for a hand dragging on a machine that runs faster than it can follow.
 */
export function sourceTorqueAt(src, v, ctx = {}) {
  v = fin(v);
  switch (src.kind) {
    case 'crank': {
      const F = src.force_N, r = src.radius_m;
      const hand = v * r;
      // Past his top speed a man's grip drags on the handle (ruling: the same straight line, down
      // to −F); below zero speed he is being driven back and holds with his full force.
      return F * r * Math.max(-1, Math.min(1, 1 - hand / src.handMax_m_s));
    }
    case 'pull':
    case 'hand': {
      const F = src.force_N;
      return F * Math.max(-1, Math.min(1, 1 - v / src.handMax_m_s));
    }
    case 'weight': {
      let F = src.turning ? src.force_N * src.arm_m : src.force_N;
      if (src.walk_m_s > 0 && src.rim_m > 0) {
        // Full drive below walking pace, none at it (a short ramp keeps the motion smooth).
        const rim = v * src.rim_m, ramp = 0.05 * src.walk_m_s;
        F *= Math.max(0, Math.min(1, (src.walk_m_s - rim) / ramp));
      }
      if (src.power_W != null && v > 0) return Math.min(F, src.power_W / v);
      return F;
    }
    case 'water': {
      const R = Math.max(0.05, pos(ctx.radius_m, 1));
      const rim = v * R;
      if (src.wheel === 'undershot') {
        // Force of the stream on the paddles falls as they catch up with it:
        // τ = 2η·Q·(v_stream − v_rim)·R, whose peak power (at half the stream's speed) is η·½·Q·v².
        return Math.max(0, 2 * src.efficiency * src.flow_kg_s * (src.stream_m_s - Math.max(rim, -src.stream_m_s)) * R);
      }
      // Overshot: the water's weight delivers η·Q·g·H whatever the speed, up to brim-full buckets
      // when slow; above the best rim speed the buckets spill and the power falls away, to nothing
      // at four times the best speed (FIXTURE shape).
      const best = WATER.overshot.bestRim_m_s;
      const spill = rim <= best ? 1 : Math.max(0, 1 - (rim - best) / (3 * best));
      return (src.power_W * R * spill) / Math.max(rim, OVERSHOT_FULL_RIM_M_S);
    }
    case 'sail': {
      const R = Math.max(0.05, src.radius_m), w = src.wind_m_s;
      if (w <= 0) return 0;
      const runaway = (SAIL_RUNAWAY_TSR * w) / R;
      // τ = τ0·(1 − ω/ω_runaway); peak power at half runaway equals Cp·½·ρ·A·v³.
      const tau0 = (4 * src.power_W) / runaway;
      return Math.max(0, tau0 * Math.min(2, 1 - v / runaway));
    }
    default:
      return 0;
  }
}
