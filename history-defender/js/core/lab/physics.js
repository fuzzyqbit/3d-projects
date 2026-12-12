// States of matter and amounts of gas, worked out from the data alone.

const LITRES_PER_MOLE_AT_20 = 24.06;   // ideal gas at 20 °C and 1 atm
const KELVIN = 273.15;

// 'solid' | 'liquid' | 'gas' at 1 atm. A substance exactly at a change point takes the colder state.
export function stateAt(substance, tempC) {
  if (substance.neverCondenses) return 'gas';
  if (substance.sublime != null) return tempC <= substance.sublime ? 'solid' : 'gas';
  if (substance.melt != null && tempC <= substance.melt) return 'solid';
  if (substance.boil != null && tempC <= substance.boil) return 'liquid';
  if (substance.boil != null) return 'gas';
  if (substance.melt != null) return 'liquid';
  // No change points in the data: it keeps the one state it is described in.
  if (substance.look.solid) return 'solid';
  if (substance.look.liquid) return 'liquid';
  return 'gas';
}

export function molesOf(substance, grams) { return grams / substance.molarMass; }
export function gramsOf(substance, moles) { return moles * substance.molarMass; }

// Litres of gas for this many grams, treating the gas as ideal.
export function gasLitres(substance, grams, tempC = 20, atm = 1) {
  return molesOf(substance, grams) * LITRES_PER_MOLE_AT_20 * ((tempC + KELVIN) / (20 + KELVIN)) / atm;
}
