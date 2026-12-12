// What each vessel on the 3-D bench shows: its liquid (colour, level, fizz), the gas it holds or
// has caught, any solid, flame, fumes, flash or spark. Pure: worked out from the vessel's contents
// (the lab engine's grams) and the results of the last action (lab.js's labAct), so the drawing
// never shows anything the lab data did not give. docs/research/lab-engine-port.md, section 4.
//
// Rulings (drawing choices, not facts; the game says so where it matters):
// - The engine counts grams. Watery liquids are drawn at 1 g per millilitre; quicksilver at its
//   real density, 13.53 g/mL (CRC Handbook of Chemistry and Physics: 13.534 g/cm³ at 25 °C).
// - A reaction that takes minutes at the real bench is shown in a few seconds: FIZZ_SECONDS for
//   the fizzing, COLLECT_SECONDS for bubbling a gas into the jar. The amounts are the lab's own.
// - Solids are drawn as a heap of the right colour, sized from their grams at a bulk density of
//   about 2 g/mL; the heap is for the eye only.
import { stateAt, gasLitres } from './lab/physics.js';
import { labData } from './lab/lab.js';

/**
 * The bench's vessels as drawn: the cross-section of each one's liquid-holding part (cm²), its
 * height (cm) and capacity (mL). The flask is a straight-sided gas bottle like Cavendish's; the
 * retort's bulb is round, so area_cm2 there is the area at its widest; the jar is the tall gas jar
 * upturned in the trough; the chamber is the thick sealed globe (or Boyle's J-tube).
 */
export const VESSELS = {
  flask: { area_cm2: 30, height_cm: 13, capacity_ml: 390 },
  retort: { area_cm2: 78.5, height_cm: 10, capacity_ml: 520 },
  jar: { area_cm2: 113, height_cm: 25, capacity_ml: 2825 },
  chamber: { area_cm2: 201, height_cm: 16, capacity_ml: 2145 },
};

/** g/mL where a liquid is far from water's 1 g/mL. */
export const DENSITY = { mercury: 13.53 };
const SOLID_DENSITY = 2;
/** Seconds the drawing spends on one fizz, and on bubbling a gas into the jar. */
export const FIZZ_SECONDS = 6;
export const COLLECT_SECONDS = 5;

const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const rgbToHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

/** The overlay's colour for a substance, or null when the table has none. */
export function colourOf(data, id) {
  return (data.colours ?? []).find(c => c.substance === id) ?? null;
}

/** Millilitres of a liquid from its grams. */
export function mlOf(data, id, grams) {
  return grams / (DENSITY[id] ?? 1);
}

/** The level (cm above the bottom) of this many millilitres of liquid in a vessel. */
export function levelFor(vessel, ml) {
  return ml / VESSELS[vessel].area_cm2;
}

/** A mix of colours, weighted (in linear light, as glass mixes them). */
function mix(parts) {
  const total = parts.reduce((s, p) => s + p.w, 0);
  if (!parts.length || total <= 0) return null;
  if (parts.every(p => p.hex === parts[0].hex)) return parts[0].hex;
  const lin = v => v ** 2.2, gam = v => v ** (1 / 2.2);
  const out = [0, 0, 0];
  for (const p of parts) hexToRgb(p.hex).forEach((v, i) => { out[i] += lin(v) * p.w / total; });
  return rgbToHex(out.map(gam));
}

/** Millilitres of gas in the jar after t seconds of bubbling, at the state's rate. */
export function gasFillAt(state, t) {
  const total = state.gasCollected_ml ?? 0;
  if (!(t > 0) || !state.gasRate_ml_s) return t > 0 && !state.gasRate_ml_s ? total : 0;
  return Math.min(total, state.gasRate_ml_s * t);
}

/**
 * vesselState(contents, results, {vessel, temp, atm, data, notes}) ->
 * { vessel,
 *   liquid: { colour, clear, milky, level (cm), ml, fizz (mL of gas a second while it fizzes) },
 *   gas: [{ id, ml, colour }], gasMade_ml, gasCollected_ml, gasRate_ml_s, waterDrop_cm (the jar),
 *   solid?: { colour, grams, ml, parts: [{id, grams, colour}], forming? (a cue: milky, precipitate, drip...) },
 *   flame?: { colour, out, cue }, fumes?: { colour, cue }, explosion?: { size, cue },
 *   spark?: true, heat?: { temp, from }, wires?: { '-': {substance, ml}, '+': {...} },
 *   flagged?: true (the lab won't guess), known?: true (a known "nothing happens"), safety?: text }
 * Only results about this vessel count (a result names its vessel; one with none counts for all).
 */
export function vesselState(contents = [], results = [], { vessel = 'flask', temp = 20, atm = 1, data = labData(), notes = [] } = {}) {
  if (!data) throw new Error('vesselState needs the lab data');
  const mine = results.filter(r => r.vessel == null || r.vessel === vessel);
  const out = { vessel, liquid: { colour: null, clear: true, milky: false, level: 0, ml: 0, fizz: 0 }, gas: [], gasMade_ml: 0, gasCollected_ml: 0, gasRate_ml_s: 0, waterDrop_cm: 0 };
  const liquids = [], solids = [];
  for (const c of contents) {
    const s = data.substances[c.id];
    if (!s || !(c.grams > 0)) continue;
    const state = stateAt(s, temp);
    const col = colourOf(data, c.id);
    if (state === 'liquid') liquids.push({ id: c.id, ml: mlOf(data, c.id, c.grams), col });
    else if (state === 'solid') solids.push({ id: c.id, grams: c.grams, colour: col?.hex ?? null });
    else out.gas.push({ id: c.id, ml: gasLitres(s, c.grams, temp, atm) * 1000, colour: col && !col.clear ? col.hex : null });
  }
  // A salt the data describes as "dissolved in the liquid" is drawn in the liquid, not as a heap.
  if (liquids.length) {
    for (let i = solids.length - 1; i >= 0; i--) {
      const look = data.substances[solids[i].id].look?.solid ?? '';
      if (/dissolved in the liquid/i.test(look)) {
        const col = colourOf(data, solids[i].id);
        if (col && !col.clear) liquids.push({ id: solids[i].id, ml: solids[i].grams, col, dissolved: true });
        solids.splice(i, 1);
      }
    }
  }
  const ml = liquids.filter(l => !l.dissolved).reduce((s, l) => s + l.ml, 0);
  out.liquid.ml = ml;
  out.liquid.level = vessel in VESSELS ? levelFor(vessel, ml) : 0;
  if (liquids.length) {
    const coloured = liquids.filter(l => l.col && !l.col.clear);
    out.liquid.clear = coloured.length === 0;
    out.liquid.colour = coloured.length ? mix(coloured.map(l => ({ hex: l.col.hex, w: l.ml })))
      : (liquids.find(l => l.col)?.col.hex ?? null);
  }
  if (solids.length) {
    const grams = solids.reduce((s, x) => s + x.grams, 0);
    out.solid = { colour: mix(solids.filter(x => x.colour).map(x => ({ hex: x.colour, w: x.grams }))), grams, ml: grams / SOLID_DENSITY, parts: solids };
  }

  for (const r of mine) {
    switch (r.kind) {
      case 'gas': {
        const made = (r.litres ?? 0) * 1000;
        if (r.substance && r.cue === 'bubbles' && vessel !== 'jar') { out.gasMade_ml += made; out.liquid.fizz += made / FIZZ_SECONDS; }
        if (vessel === 'jar' && r.substance) { out.gasRate_ml_s += made / COLLECT_SECONDS; }
        if (r.at) {
          out.wires ??= {};
          const w = (out.wires[r.at] ??= { substance: r.substance, ml: 0 });
          w.ml += made;
        }
        if (r.cue === 'spring' || r.cue === 'hiss') out.spring = r.cue;
        break;
      }
      case 'colour':
        if (r.cue === 'fumes' || r.cue === 'fumes-powder' || r.cue === 'steamy' || r.cue === 'smoke' || r.cue === 'violet') {
          out.fumes = { colour: r.colour ?? null, cue: r.cue };
        } else if (r.colour) {
          out.liquid.colour = r.colour;
          out.liquid.clear = false;
          if (r.cue === 'milky' || r.cue === 'precipitate') out.liquid.milky = true;
        }
        break;
      case 'solid':
        if (out.solid) out.solid.forming = r.cue ?? 'solid';
        else out.solid = { colour: null, grams: 0, ml: 0, parts: [], forming: r.cue ?? 'solid' };
        break;
      case 'flame':
        out.flame = { colour: r.colour ?? null, out: !!r.out, cue: r.cue ?? null };
        break;
      case 'explosion':
        out.explosion = { size: r.size ?? 'medium', cue: r.cue ?? null };
        break;
      case 'spark':
        out.spark = true;
        break;
      case 'heat':
        out.heat = { temp: r.temp, from: r.from };
        break;
      case 'none':
        if (r.flagged) out.flagged = true;
        if (r.known) out.known = true;
        break;
      default: break;
    }
  }
  const caught = out.gas.reduce((s, g) => s + g.ml, 0);
  if (vessel === 'jar') {
    out.gasCollected_ml = caught;
    out.waterDrop_cm = Math.min(caught, VESSELS.jar.capacity_ml) / VESSELS.jar.area_cm2;
    if (!out.gasRate_ml_s && caught > 0) out.gasRate_ml_s = 0;
  }
  const safety = notes.find(n => n.kind === 'safety');
  if (safety) out.safety = safety.text;
  return out;
}
