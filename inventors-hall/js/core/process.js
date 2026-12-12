// Processes that are not mechanisms: a charcoal fire under a forced blast, copper melting and
// bronze cast, the Nile rising in its well, a boiler raising steam. Small step models on the
// research's numbers (docs/data/inventions.json `physics`), not simulations of combustion or
// hydrology; where they simplify it says so. All times are real seconds: the workbench runs them
// faster and says so.

// ── The hearth ────────────────────────────────────────────────────────────────────────────────
// [pot-bellows-hearth physics]: no blast 600-900 C (est); with bellows 1100-1300 (Rose et al.:
// about 1200; crucible maximum 1233 measured); about 10 L of air a stroke; 0.5-1 strokes a second
// a foot (est); "climbs while the blast is kept up and falls back over a few minutes when it stops
// (est)".
export const HEARTH = {
  noBlast_C: 750, // the middle of 600-900
  ambient_C: 20,
  airPerStroke_L: 10,
  feet: 2,
  // The fire's level under a blast of q litres a second: noBlast + span (1 - e^(-q/q0)). Chosen so
  // the research's working rate (0.75 strokes/s/foot, 15 L/s) gives its 1200 C, and its range of
  // rates (0.5-1, 10-20 L/s) stays inside its 1100-1300.
  span_C: 550,
  q0_Lps: 15 / Math.log(550 / 100),
  // "a few minutes" to fall back (est): a time constant of a minute and a half.
  tau_s: 90,
  // The charge for one melt burns away over about three-quarters of an hour (est).
  burn_kg_per_s_at_1200: 4 / 2700,
};

export function createHearth({ charcoal_kg = 0, T = HEARTH.ambient_C, lit = true } = {}) {
  return { T, charcoal_kg, lit, blast_Lps: 0, strokes: 0, reedsBurning: false };
}

/** The fire's level for a blast of q L/s (and none without charcoal). */
export function hearthLevel(q, charcoal_kg = 4) {
  if (!(charcoal_kg > 0)) return HEARTH.ambient_C;
  return HEARTH.noBlast_C + HEARTH.span_C * (1 - Math.exp(-Math.max(0, q) / HEARTH.q0_Lps));
}

/**
 * Advance the hearth by dt seconds. input: { strokesPerSecondPerFoot, heelOverHole, reedsOutsideFire,
 * nozzle } — the blast reaches the fire only through the nozzle, with the heel over the hole and
 * the reeds kept out of the fire.
 */
export function stepHearth(h, dt, input = {}) {
  const rate = Math.max(0, input.strokesPerSecondPerFoot ?? 0);
  const leak = input.heelOverHole === false ? 0.1 : 1; // the air goes back out of the hole
  const reeds = input.reedsOutsideFire === false || input.nozzle === false ? 0 : 1; // the reed burns through
  h.reedsBurning = input.reedsOutsideFire === false && h.T > 400;
  const q = rate * HEARTH.feet * HEARTH.airPerStroke_L * leak * reeds;
  h.blast_Lps = q;
  h.strokes += rate * HEARTH.feet * dt;
  const target = h.lit ? hearthLevel(q, h.charcoal_kg) : HEARTH.ambient_C;
  h.T += (target - h.T) * (1 - Math.exp(-dt / HEARTH.tau_s));
  if (h.charcoal_kg > 0 && h.T > 500) h.charcoal_kg = Math.max(0, h.charcoal_kg - HEARTH.burn_kg_per_s_at_1200 * (h.T / 1200) * dt);
  return h;
}

/** [physics glowColours_C] (standard heat-colour chart; the research's game guide). */
export function glowColour(T) {
  if (T < 550) return 'not glowing';
  if (T < 750) return 'dull red';
  if (T < 950) return 'cherry red';
  if (T < 1150) return 'orange';
  if (T < 1275) return 'yellow';
  return 'near white';
}

// ── Casting bronze ─────────────────────────────────────────────────────────────────────────────
// [bronze-axe-casting physics]: copper melts at 1085 C; tin at 232; 10% tin bronze liquidus 1000,
// solidus 830; pour at about 1100; "meltTime_min 20-25 for the copper charge"; "fills the mould
// only if above about 1000 C when it reaches the mould and the mould is hot and dry"; cast bronze
// about 100 HV, cold-hammered edge up to about 170 (est: one source, marked doubtful); bronze about 8.8 g/cm3, an axe of 45-65 cm3.
export const BRONZE = {
  copperMelts_C: 1085, tinMelts_C: 232, liquidus_C: 1000, solidus_C: 830,
  // Melting runs at a rate set by how far the fire is above copper's melting point, so a 1200 C
  // hearth brings the 450 g charge from cold to liquid in about 22 minutes (the research's
  // 20-25): some six minutes warming, sixteen melting.
  meltRate_per_Cs: 1 / (115 * 960),
  // The crucible sits a little cooler than the bed in front of the nozzle (est 60 C) and follows
  // it over a couple of minutes (est).
  crucibleBelowHearth_C: 60, crucibleTau_s: 120,
  // Lifting it out and pouring costs about 60 C (est) before the metal reaches the mould. That
  // covers the lift and the pour themselves (some seconds: est, about 8 C a second from a small
  // crucible in the air); kept out longer, it goes on cooling, and the stream into the cup still
  // loses about 10 C (est).
  pourLoss_C: 60, streamLoss_C: 10,
  mouldVolume_cm3: 55, density_g_cm3: 8.8, // the middle of the research's 45-65 cm3
  mouldTau_s: 240, // the filled stone mould cools over a few minutes (est)
  castHV: 100, hammeredHV: 170, blowsTau: 8, // about 20-30 blows harden the edge (est)
};

export function createCasting() {
  return {
    crucible: { T: 20, copper_g: 0, tin_g: 0, melted: 0, inHearth: false, minutesHot: 0 },
    moulds: { a: { dry: false, T: 20 }, b: { dry: false, T: 20 } },
    closed: false, aligned: true, sealed: false, poured: null, metal: null, axe: null,
  };
}

/** Advance the crucible and the mould by dt seconds with the hearth at hearthT. */
export function stepCasting(c, dt, hearthT) {
  const cr = c.crucible;
  if (cr.inHearth) {
    const target = Math.max(20, hearthT - BRONZE.crucibleBelowHearth_C);
    if (cr.copper_g > 0 && cr.melted < 1) {
      // Below the melting point it warms; at it, the heat goes into melting (a plateau).
      cr.T = Math.min(BRONZE.copperMelts_C, cr.T + (target - cr.T) * (1 - Math.exp(-dt / BRONZE.crucibleTau_s)));
      if (cr.T >= BRONZE.copperMelts_C - 1 && hearthT > BRONZE.copperMelts_C) cr.melted = Math.min(1, cr.melted + BRONZE.meltRate_per_Cs * (hearthT - BRONZE.copperMelts_C) * dt);
    } else cr.T += (target - cr.T) * (1 - Math.exp(-dt / BRONZE.crucibleTau_s));
    if (cr.T > BRONZE.copperMelts_C - 1) cr.minutesHot += dt / 60;
  } else cr.T += (20 - cr.T) * (1 - Math.exp(-dt / BRONZE.crucibleTau_s));
  if (c.metal && c.metal.T > 20) c.metal.T += (20 - c.metal.T) * (1 - Math.exp(-dt / BRONZE.mouldTau_s));
  return c;
}

/** Warm a mould half beside the fire until it is dry (a step, not timed: ruling). */
export function dryMould(c, half) { c.moulds[half].dry = true; c.moulds[half].T = 150; return c; }

export const tinFraction = (c) => { const t = c.crucible.tin_g, cu = c.crucible.copper_g; return t + cu > 0 ? t / (t + cu) : 0; };
export const molten = (c) => c.crucible.melted >= 1 && c.crucible.T >= BRONZE.liquidus_C;
/** Still liquid enough to leave the crucible at all (above the solidus); below the liquidus it misruns. */
export const pourable = (c) => c.crucible.melted >= 1 && c.crucible.T > BRONZE.solidus_C;

/**
 * Pour the crucible into the closed mould. Returns {ok, why?, cold?, metalAtMould_C, mass_g}. Metal
 * that reaches the mould below the liquidus still goes in, but freezes before it fills the hollow:
 * c.metal is set with misrun, so the mould cools and opens on a misrun axe (ok false, cold true).
 */
export function pour(c) {
  const cr = c.crucible;
  const pourT = cr.liftT ?? cr.T; // as it left the fire
  const atMould = Math.min(pourT - BRONZE.pourLoss_C, cr.T - BRONZE.streamLoss_C);
  const mass = Math.min(cr.copper_g + cr.tin_g, BRONZE.mouldVolume_cm3 * BRONZE.density_g_cm3);
  c.poured = { pourTemp_C: pourT, metalAtMould_C: atMould, mass_g: mass, tinFraction: tinFraction(c) };
  const dry = c.moulds.a.dry && c.moulds.b.dry;
  if (!(cr.melted >= 1)) return { ok: false, why: 'The copper has not all melted.', ...c.poured };
  if (atMould < BRONZE.liquidus_C) {
    c.metal = { T: atMould, mass_g: mass, dry, sealed: c.sealed, aligned: c.aligned, misrun: true };
    return { ok: false, why: `The metal reached the mould at ${Math.round(atMould)} C, below the ${BRONZE.liquidus_C} C it must keep to fill it.`, cold: true, ...c.poured };
  }
  c.metal = { T: atMould, mass_g: mass, dry, sealed: c.sealed, aligned: c.aligned };
  return { ok: true, ...c.poured };
}

export const solid = (c) => !!c.metal && c.metal.T < BRONZE.solidus_C;

/** Open the mould: the axe, as cast. */
export function openMould(c) {
  if (!solid(c)) return { ok: false, why: c.metal ? `Still ${Math.round(c.metal.T)} C: bronze is solid only below ${BRONZE.solidus_C} C.` : 'Nothing has been poured.' };
  c.axe = { mass_g: c.metal.mass_g, hardness_HV: BRONZE.castHV, blows: 0, sharp: false, tinFraction: c.poured.tinFraction };
  return { ok: true, axe: c.axe };
}

/** Cold-hammer the edge: n blows. */
export function hammer(c, blows = 1) {
  if (!c.axe) return c;
  c.axe.blows += blows;
  c.axe.hardness_HV = BRONZE.castHV + (BRONZE.hammeredHV - BRONZE.castHV) * (1 - Math.exp(-c.axe.blows / BRONZE.blowsTau));
  return c;
}

// ── The Nile and its gauge ────────────────────────────────────────────────────────────────────
// [nilometer physics]: royal cubit 52.3-52.9 cm (0.524), 7 palms of 4 fingers; the flood rises
// from about June and is highest about August-September; Pliny's ladder 12 famine ... 16 delight;
// "connected water finds the same level". The year's curve is a smooth rise and fall between
// those months (ruling: the shape is the game's; the months and heights are the research's).
export const NILE = {
  cubit_m: 0.524, palms: 7, fingers: 28,
  riseStart_day: 152, // 1 June
  peak_day: 245, // early September
  fallEnd_day: 330, // late November
  inletTau_days: 0.5, // an open inlet: the well keeps up with the river within hours (est)
  siltedTau_days: 25, // a silted inlet lags by weeks (est)
};
export const PLINY = { 12: 'famine', 13: 'still hungry', 14: 'cheerfulness', 15: 'safety', 16: 'delight' };

/** The river above the low-water zero, metres, on a day of the year, for a flood of peak cubits. */
export function riverLevel(day, peakCubits = 15) {
  const d = ((day % 365) + 365) % 365;
  const peak = peakCubits * NILE.cubit_m;
  if (d < NILE.riseStart_day || d > NILE.fallEnd_day) return 0;
  const t = d <= NILE.peak_day ? (d - NILE.riseStart_day) / (NILE.peak_day - NILE.riseStart_day) : 1 - (d - NILE.peak_day) / (NILE.fallEnd_day - NILE.peak_day);
  return peak * 0.5 * (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t))));
}

export function createNilometer({ peakCubits = 15, day = 140, silted = false, zeroTied = true } = {}) {
  return { day, peakCubits, silted, zeroTied, well_m: riverLevel(day, peakCubits), high_m: 0, log: [] };
}

/** Advance by `days`; the well follows the river through its inlet. */
export function stepNilometer(n, days) {
  const steps = Math.max(1, Math.ceil(days / 0.5));
  const h = days / steps;
  for (let i = 0; i < steps; i++) {
    n.day += h;
    const r = riverLevel(n.day, n.peakCubits);
    const tau = n.silted ? NILE.siltedTau_days : NILE.inletTau_days;
    n.well_m += (r - n.well_m) * (1 - Math.exp(-h / tau));
    n.high_m = Math.max(n.high_m, n.well_m);
  }
  return n;
}

/** Read a height against the scale: whole cubits, palms and fingers, and what it meant. */
export function readGauge(level_m) {
  const fingers = Math.max(0, Math.round((level_m / NILE.cubit_m) * NILE.fingers));
  const cubits = Math.floor(fingers / NILE.fingers);
  const palms = Math.floor((fingers % NILE.fingers) / 4);
  const f = fingers % 4;
  const c = Math.min(16, Math.max(12, cubits));
  return { cubits, palms, fingers: f, value_cubits: fingers / NILE.fingers, meaning: cubits < 12 ? 'famine' : PLINY[c] };
}

// ── A haystack boiler raising steam ───────────────────────────────────────────────────────────
// [newcomen physics boiler_pressure_gauge_psi]: about 1.5 psi (1-5; 1-2 usual). The water is
// heated to boiling and the pressure then held a little above atmospheric (at the
// snifting and safety valves). Heating rate: the game's (est), about twenty minutes from cold.
export const BOILER = { boil_C: 100, gauge_psi: 1.5, heat_C_per_s: 80 / 1200, gauge_psi_per_s: 1.5 / 120 };
export function createBoiler() { return { T: 20, gauge_psi: 0, water: false, fire: true }; }
export function stepBoiler(b, dt) {
  if (!b.water || !b.fire) return b;
  if (b.T < BOILER.boil_C) b.T = Math.min(BOILER.boil_C, b.T + BOILER.heat_C_per_s * dt);
  else b.gauge_psi = Math.min(BOILER.gauge_psi, b.gauge_psi + BOILER.gauge_psi_per_s * dt);
  return b;
}
