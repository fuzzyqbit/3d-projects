// Every physical number the mechanism solver uses, each with where it comes from, so a better
// research value replaces a stand-in in one place. tests/constants.test.js checks the values
// marked [cat] against docs/research/parts-catalogue.json, so they cannot drift apart.
//
// Source keys:
//   [cat <path>]  docs/research/parts-catalogue.json at that key path (its sources: Engineering
//                 ToolBox, Engineers Edge, The Knots Manual, Smeaton's water-wheel results; see
//                 workshops-steam-and-parts.md Part 2). "(est)" there means a game estimate.
//   [steam <path>] docs/research/workshops-steam.json, inventions[id].physics.<path>.
//   FIXTURE       a stand-in chosen for the tests, NOT from the research. Swap when a room's
//                 research (workshops-ancient.json) gives a value.

// --- Standard values -----------------------------------------------------------------------
export const G = 9.81; // m/s². [cat constants.g]
export const P_ATM = 101325; // Pa. [cat constants.atmosphere_Pa]
export const RHO_WATER = 1000; // kg/m³. [cat constants.density_kg_m3.water]
export const RHO_AIR = 1.225; // kg/m³. [cat constants.density_kg_m3.air]
export const RHO_STEAM_100C = 0.598; // kg/m³. [cat constants.density_kg_m3.steam_100C]
export const KGF = G; // one kilogram-force, N

// --- Friction coefficients -------------------------------------------------------------------
export const MU = {
  greasedAxle: 0.08, // [cat constants.friction.greased_axle_est.value] (est, range 0.05-0.10)
  woodOnWood: 0.3, // [cat constants.friction.wood_wood.kinetic]
  leatherOnWood: 0.35, // [cat constants.friction.leather_wood.static]
  leatherOnMetal: 0.4, // [cat constants.friction.leather_metal.static]
  ropeOnWood: 0.5, // [cat constants.friction.rope_wood.value]
  woodOnStone: 0.3, // [cat constants.friction.wood_stone.value]; also a pole resting on a stone fulcrum
};
// Ruling: an inventor greases their axles, so every journal and pivot pin uses the greased
// value. A dry bearing (wood_wood) can be chosen per part later via `def.dry`.
// A part with its own `friction.journal` (parts.json mech, from the catalogue) uses that.
export const journalMu = (def) => (def && def.dry ? def.friction?.journal_dry ?? MU.woodOnWood : def?.friction?.journal ?? MU.greasedAxle);

// --- Default journal and pin radii -------------------------------------------------------------
// FIXTURE: the catalogue gives sizes only as prose ranges ("default bore 0.15 m" for a mill
// bearing). Bench-scale parts use these until parts.json carries a number per part.
export const DEFAULT_JOURNAL_M = 0.015;
export const DEFAULT_PIN_M = 0.012;

// --- Gearing ---------------------------------------------------------------------------------
export const MESH_EFFICIENCY = {
  wood: 0.88, // [cat parts[spur-gear-wood].params.efficiency_per_mesh_est] (est)
  lantern: 0.88, // [cat parts[lantern-pinion].params.efficiency_per_mesh_est] (est)
  crown: 0.85, // [cat parts[crown-gear].params.efficiency_per_mesh_est] (est)
  iron: 0.95, // [cat parts[spur-gear-iron].params.efficiency_per_mesh_est] (est)
};
// [cat machines[gear-train]]: ">= 2 gears meshing with matching pitch"; workshops-steam-and-parts
// "two parts mesh only if their pitch (module) matches and centres are (z1+z2)·m/2 apart".
// Tolerances: FIXTURE (10% of pitch, half a module of centre distance), chosen so a snapped pair
// always meshes and a visibly wrong one does not.
export const PITCH_TOLERANCE = 0.1;
export const CENTRE_TOLERANCE_MODULES = 0.5;

// --- Pulleys, ropes, belts -------------------------------------------------------------------
export const SHEAVE_EFFICIENCY = 0.92; // [cat parts[pulley-sheave].params.efficiency_per_sheave_est] (est)
// [cat constants.rope_breaking_rule]: "breaking load (lbf) = 900 * C^2, C = circumference in inches".
export function hempBreaking_N(diameter_mm) {
  const C_in = (Math.PI * diameter_mm) / 25.4;
  return 900 * C_in * C_in * 4.44822; // lbf → N
}
export const BELT_EFFICIENCY = 0.95; // [cat parts[belt].params.efficiency_est] (est)
export const BELT_MU = 0.4; // [cat parts[belt].params.mu_leather_on_iron]
export const BELT_WRAP_RAD = Math.PI; // an open belt on equal pulleys wraps half of each (geometry)

// --- Muscle ----------------------------------------------------------------------------------
export const MAN_CRANK_W = 75; // [cat constants.power_sources.man_at_crank_W_est] (est)
export const MAN_CRANK_N = 90; // [cat constants.power_sources.man_crank_force_N_est] (est)
export const CRANK_RADIUS_M = 0.38; // [cat parts[crank].size] "default 0.38 m"
// A man's force falls as his hand speeds up: F(v) = F0·(1 − v/v_max). That rule peaks at
// F0·v_max/4, which equals the research's 75 W at its 90 N when v_max = 4·75/90 = 3.3 m/s.
// Derived from the two research figures above (ruling: a straight-line force-speed rule).
export const HAND_MAX_M_S = (4 * MAN_CRANK_W) / MAN_CRANK_N;
// [data/inventions block-sledge-ramp run.source.force_N_each, physics.pullPerHauler_N]: "about
// 500 sustained (50 kg-force; est used by modern writers)".
export const HAULER_N = 500;
// [cat parts[treadwheel].params.torque]: "walker weight x horizontal offset from the axle (about
// 0.3-0.5 x radius, est)": the middle, 0.4.
export const TREAD_ARM_FRACTION = 0.4;
// FIXTURE: a man hauling hand over hand on a rope tops out at about 1.5 m/s (no research yet).
export const PULL_HAND_MAX_M_S = 1.5;

// --- Water ------------------------------------------------------------------------------------
export const WATER = {
  // [cat constants.power_sources.undershot_efficiency.value] (0.22-0.33); best rim speed "about
  // 1/3 to 1/2 of the stream's speed (est)" [cat parts[water-wheel-undershot].params]
  undershot: { efficiency: 0.25, bestRimFraction: 0.4 },
  // [cat constants.power_sources.overshot_efficiency.value] (0.6-0.7) and
  // [cat constants.power_sources.overshot_best_rim_speed_m_s]
  overshot: { efficiency: 0.65, bestRim_m_s: 0.9 },
};
// FIXTURE: below this rim speed an overshot wheel's buckets are brim-full and its torque stops
// rising (half the best rim speed).
export const OVERSHOT_FULL_RIM_M_S = 0.45;

// --- Wind -------------------------------------------------------------------------------------
export const SAIL_CP = 0.2; // [cat constants.power_sources.windmill_power_coefficient_est.value] (est)
export const BETZ = 0.593; // [cat constants.power_sources.windmill_power_coefficient_est.betz_max]
// FIXTURE: a traditional sail's runaway tip-speed ratio; its torque falls linearly to nothing there.
export const SAIL_RUNAWAY_TSR = 4;

// --- Steam ------------------------------------------------------------------------------------
// [steam newcomen-atmospheric-engine.mean_effective_pressure_kPa.value] 52 (48-66): "7.5 psi
// (Smeaton, Long Benton)"; cylinder_pressure_rule "force = (atmosphere - that) x area -
// friction". The pressure left under the piston is taken as atmosphere − 52 kPa, which nets out
// piston friction (ruling: the measured working pressure already includes it).
export const NEWCOMEN_MEP_PA = 52000;
export const NEWCOMEN_CYLINDER_PA = P_ATM - NEWCOMEN_MEP_PA;
// [steam watt-separate-condenser-engine.condenser_pressure_kPa] 4-10 ("condenser at 7 kPa" in
// the prose) and mean_effective_pressure_kPa 69-76 (midpoint 72.5).
export const WATT_CONDENSER_PA = 7000;
export const WATT_MEP_PA = 72500;
// What Watt's engine loses between (steam − condenser) and its mean effective pressure: the air
// pump's load, packing friction and throttling. Derived from the two numbers above.
export const WATT_LOSS_PA = P_ATM - WATT_CONDENSER_PA - WATT_MEP_PA;
// Steam used per stroke as a multiple of one cylinder-full at 100 °C. [steam newcomen...
// steam_one_cylinder_full_kg]: "real use was several times this" (FIXTURE 4 until a number
// lands); Watt's hot cylinder uses little more than a cylinder-full (FIXTURE 1.25).
export const STEAM_PER_STROKE_FACTOR = { cylinder: 4, separate: 1.25 };
export const NEWCOMEN_STROKES_PER_MIN = 12; // [steam newcomen-atmospheric-engine.strokes_per_minute]

// --- Strengths (MPa, tension) ---------------------------------------------------------------
export const TENSILE_MPA = {
  oak: 95, // [cat constants.strength_MPa.oak.tension] (medium)
  fir: 80, // [cat constants.strength_MPa.pine_fir.tension] (medium)
  castIron: 170, // [cat constants.strength_MPa.cast_iron.tension] (medium)
  wroughtIron: 320, // [cat constants.strength_MPa.wrought_iron.tension] (medium)
  leatherBelt: 25, // [cat constants.strength_MPa.leather_belt_est.tension] (low)
};
