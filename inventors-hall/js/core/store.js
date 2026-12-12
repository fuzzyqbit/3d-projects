// The free workshop's parts store: every part the player can take, sorted into the drawers of a
// craftsman's cabinet, each with its period, a line on what it is for, and the sizes it is sold in.
// Pure data and the definitions the solver needs; ui/parts-store.js draws it.
//
//   storeCatalogue(content) -> { drawers: [{id, name, entries: [entry]}], entries: Map key->entry,
//                                defs (mechDefs with the store's own sizes), extra }
//   entry: { key, partId, drawer, name, size (label), sizes: [{key, label}], period, for,
//            params (what the art model is sized from), rest (the way it is first held), source? }
//   A power source is an entry too ({source: kind}); it is attached to a part, not placed.
//
// RULINGS
// - The store sells the catalogue's parts (docs/research/parts-catalogue.json, "the free
//   workshop's parts catalogue") and the millstone and hopper from the Vitruvian mill's research,
//   so a mill can be built. The smithy's, the Nile's and the engine house's one-off pieces (moulds,
//   cubit scales, pump rods) stay in their own rooms.
// - Gear sizes are parts.json's store sizes ("<id>@<teeth>", all at their default's pitch).
// - Stones are sold as granite cubes of 0.2, 0.3 and 0.4 m besides the catalogue's 0.5 m, their
//   mass from the catalogue's own rule ("calc: granite 2,700 x volume"), so a worker at a crank
//   has something he can lift.
// - A full bucket weighs the empty bucket plus a kilogram a litre (catalogue: "full adds 1 kg per
//   litre").
// - Mill lanterns: the catalogue's lantern (0.4 m, 10 staves) has a 126 mm pitch, the crown
//   wheel's cogs 98 mm, so the two could never mesh. A millwright cuts a lantern to its wheel, so
//   the store also sells lanterns at the crown wheel's pitch (98 mm, inside the catalogue's 75-115
//   mm for mill gearing), of 8, 10 and 12 staves, their mass scaled from the default by area.
// - The 2 m undershot wheel and its 3 m shaft are the Vitruvian mill's, at its research sizes
//   (the catalogue's default wheel is 4 m).
import { mechDefs } from './mech/defs.js';

export const PERIOD_NAMES = { 'bronze-age': 'the Bronze Age', nile: 'ancient Egypt', 'greek-roman': 'Greek and Roman', 'steam-age': 'the steam age' };
const PERIOD_ORDER = ['bronze-age', 'nile', 'greek-roman', 'steam-age'];

/** "From the Bronze Age" / "Greek and Roman to the steam age" / "The steam age". */
export function periodLine(periods = []) {
  const ps = PERIOD_ORDER.filter((p) => periods.includes(p));
  if (!ps.length) return '';
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (ps.length === 1) return cap(PERIOD_NAMES[ps[0]]);
  if (ps[0] === 'bronze-age' && ps.length >= 3) return `Since ${PERIOD_NAMES[ps[0]]}`;
  return `${cap(PERIOD_NAMES[ps[0]])} to ${PERIOD_NAMES[ps[ps.length - 1]]}`;
}

export const DRAWERS = [
  { id: 'gears', name: 'Gears' },
  { id: 'axles', name: 'Axles and bearings' },
  { id: 'levers', name: 'Levers and frames' },
  { id: 'pulleys', name: 'Pulleys and rope' },
  { id: 'wheels', name: 'Wheels and water' },
  { id: 'power', name: 'Power' },
  { id: 'steam', name: 'Steam' },
  { id: 'loads', name: 'Loads and buckets' },
];

// [partId, drawer, what it is for]
const PARTS = [
  ['spur-gear-wood', 'gears', 'Passes turning from shaft to shaft; the speeds go as the cogs.'],
  ['spur-gear-iron', 'gears', 'Cast-iron teeth for the engines and mills of the 1700s on.'],
  ['crown-gear', 'gears', 'Cogs set in its face turn the drive through a right angle.'],
  ['lantern-pinion', 'gears', 'Staves between two discs, for a crown wheel\'s cogs to drive.'],
  ['rack', 'gears', 'A toothed bar: a pinion turning on it pushes it straight.'],
  ['worm', 'gears', 'An endless screw: each turn moves its wheel on by one tooth.'],
  ['axle-wood', 'axles', 'Carries wheels and gears; a rope tied to it winds on as it turns.'],
  ['axle-iron', 'axles', 'A slim shaft: rope wound on it gives a big advantage.'],
  ['bearing', 'axles', 'Holds an axle so it can turn, with a little friction.'],
  ['lever-beam', 'levers', 'Pivot it on a fulcrum: the longer arm lifts more with less.'],
  ['fulcrum', 'levers', 'A stone pivot for a lever or a beam.'],
  ['post', 'levers', 'A standing timber: a pivot on top, or a stand for a bearing.'],
  ['frame', 'levers', 'A gantry to hang blocks from.'],
  ['base', 'levers', 'A stone footing to stand parts on.'],
  ['ramp', 'levers', 'A slope: a longer haul for less force.'],
  ['sledge', 'levers', 'Drags a heavy block over the ground or up a ramp.'],
  ['roller', 'levers', 'A log for a load to roll along on.'],
  ['screw-press', 'levers', 'A threaded screw: turning it presses down hard.'],
  ['pulley-sheave', 'pulleys', 'One grooved wheel: turns a rope\'s pull the way you want.'],
  ['block-fixed', 'pulleys', 'Hang it high: two sheaves for the rope to run over.'],
  ['block-moving', 'pulleys', 'Hook the load under it: every rope holding it shares the weight.'],
  ['rope-hemp', 'pulleys', 'Ties to eyes and hooks and runs over sheaves; breaks at 22 kN.'],
  ['chain-iron', 'pulleys', 'Wrought-iron chain for the heaviest pulls.'],
  ['belt', 'pulleys', 'Leather between two pulleys: grips by friction, slips if overloaded.'],
  ['belt-pulley', 'pulleys', 'A drum for a belt to run on.'],
  ['wheel-cart', 'wheels', 'On an axle, a big wheel turns a small axle with more force.'],
  ['water-wheel-undershot', 'wheels', 'Paddles pushed round by the stream at its foot.'],
  ['water-wheel-overshot', 'wheels', 'Buckets filled from above: the water\'s weight turns it.'],
  ['vane', 'wheels', 'A paddle for water or wind to push.'],
  ['trough-chute', 'wheels', 'A timber race to lead water where it is wanted.'],
  ['archimedes-screw-tube', 'wheels', 'Tilt it with its foot in water and turn it: the water climbs.'],
  ['millstone', 'wheels', 'A runner stone to turn over the bed stone and grind corn.'],
  ['hopper', 'wheels', 'Feeds grain into the millstone\'s eye.'],
  ['crank', 'power', 'A handle on an axle\'s end, for a worker to turn.'],
  ['treadwheel', 'power', 'Walkers inside turn it with their weight.'],
  ['sail', 'power', 'Four sails of 10 m for the wind to turn.'],
  ['boiler', 'steam', 'Raises steam a little above the air.'],
  ['firebox', 'steam', 'The grate and fire under a boiler.'],
  ['cylinder', 'steam', 'A cast-iron barrel for a piston; stand it on the boiler.'],
  ['piston', 'steam', 'Slides in its cylinder: the air drives it into the vacuum.'],
  ['valve-cock', 'steam', 'Opened and shut by hand to let steam or water through.'],
  ['valve-flap', 'steam', 'A clack that lets water pass one way only.'],
  ['condenser', 'steam', 'Watt\'s separate vessel, kept cold, where the steam condenses.'],
  ['pipe', 'steam', 'Carries water or steam from part to part.'],
  ['weight-load', 'loads', 'Granite to lift: 2,700 kg a cubic metre.'],
  ['bucket', 'loads', 'Leather, 10 L; a litre of water weighs a kilogram.'],
];

// The power sources, attached to a part rather than placed.
export const SOURCES = [
  { kind: 'worker', name: 'A worker', for: 'Turns a crank (about 90 N at the handle), hauls a rope\'s free end (about 500 N) or bears down on a lever.', on: 'a crank, a rope\'s free end or a lever' },
  { kind: 'walker', name: 'Walkers in a treadwheel', for: 'Each treader\'s weight, about 700 N, on the treads; they keep a walking pace.', on: 'a treadwheel' },
  { kind: 'weight', name: 'A falling weight', for: 'A weight on a rope\'s free end or a lever\'s eye, pulling down as it falls.', on: 'a rope\'s free end or an eye' },
  { kind: 'water', name: 'A water channel', for: 'A race to an undershot wheel\'s paddles or a launder over an overshot\'s buckets. Open and shut it.', on: 'a water wheel' },
  { kind: 'wind', name: 'Wind', for: 'Wind on the sails; a fresh breeze is 7 m/s.', on: 'a sail' },
  { kind: 'steam', name: 'A fire under the boiler', for: 'Steam for a cylinder piped from the boiler; condensed, the air drives the piston down.', on: 'a piston in a cylinder' },
];

// Which way a part is first held (quaternions), where it is not as built.
const Q90Z = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
const REST = { millstone: Q90Z, 'screw-press': { x: 0, y: 0, z: 0, w: 1 } };

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const GRANITE = 2700;

/** A stone cube of side s, from the catalogue's weight-load. */
function stoneMech(base, s) {
  const h = s / 2;
  const at = { eye: h, top: h, seat: h, lewis: h, base: -h };
  return {
    ...base, mass_kg: r4(GRANITE * s ** 3), size: { x: s, y: s, z: s },
    ports: base.ports.map((p) => ({ ...p, pos: { x: 0, y: at[p.name] ?? p.pos.y * (s / 0.5), z: 0 } })),
    src: { ...(base.src || {}), size: `calc a store size: a granite cube of ${s} m (catalogue "any; default 0.5 m stone cube")`, mass_kg: 'calc granite 2,700 kg/m3 x volume (catalogue "granite 2,700 x volume")' },
  };
}

/** A lantern cut to a crown wheel's pitch (see the ruling above). */
function millLantern(base, crown, n) {
  const pitch = (2 * Math.PI * crown.pitchRadius_m) / crown.teeth;
  const r = (pitch * n) / (2 * Math.PI);
  const d0 = 2 * base.pitchRadius_m;
  return {
    ...base, teeth: n, pitchRadius_m: r4(r), module_m: r4((2 * r) / n), mass_kg: r4(base.mass_kg * ((2 * r) / d0) ** 2),
    size: { x: base.size.x, y: r4(2 * r + 0.08), z: r4(2 * r + 0.08) },
    ports: base.ports.map((p) => (p.name === 'teeth' ? { ...p, pos: { x: 0, y: r4(r), z: 0 } } : p)),
    src: { ...(base.src || {}), teeth: 'calc a store size within the catalogue\'s "6-30 staves"', pitchRadius_m: 'calc cut to the crown wheel\'s pitch (its default 1.5 m, 48 cogs), as a millwright cuts a lantern to its wheel', mass_kg: 'calc the default\'s mass scaled with its area' },
  };
}

/** The store, read from the content (loadContent(), or {parts, machines, inventions}). */
export function storeCatalogue(content) {
  const parts = Array.isArray(content?.parts) ? content.parts : content?.parts?.parts ?? [];
  const byId = new Map(parts.map((p) => [p.id, p]));
  const inventions = content?.inventions ?? [];
  const research = (inv, ref) => inventions.find((i) => i.id === inv)?.parts.find((p) => p.ref === ref) ?? null;

  // The store's own sizes.
  const extra = {};
  const extraEntries = {};
  const wl = byId.get('weight-load');
  if (wl?.mech) for (const s of [0.2, 0.3, 0.4]) {
    const key = `weight-load@${s}`;
    const m = stoneMech(wl.mech, s);
    extra[key] = { id: 'weight-load', mech: m, name: `Stone, ${Math.round(m.mass_kg)} kg` };
    extraEntries[key] = { label: `${Math.round(m.mass_kg)} kg`, params: { size_m: [s, s, s] }, mass: m.mass_kg };
  }
  const bk = byId.get('bucket');
  if (bk?.mech) {
    const cap = bk.mech.capacity_l || 10;
    extra['bucket@full'] = { id: 'bucket', mech: { ...bk.mech, mass_kg: bk.mech.mass_kg + cap, full: true, src: { ...(bk.mech.src || {}), mass_kg: 'cat "full adds 1 kg per litre"' } }, name: 'Bucket, full of water' };
    extraEntries['bucket@full'] = { label: 'full', params: {} };
  }
  const ln = byId.get('lantern-pinion'), cr = byId.get('crown-gear');
  if (ln?.mech && cr?.mech) for (const n of [8, 10, 12]) {
    const key = `lantern-pinion@mill-${n}`;
    const m = millLantern(ln.mech, cr.mech, n);
    extra[key] = { id: 'lantern-pinion', mech: m, name: `Mill lantern, ${n} staves` };
    extraEntries[key] = { label: `mill ${n}`, params: { teeth: n, diameter_m: r4(2 * m.pitchRadius_m) } };
  }
  // A longer wooden axle, to span a frame's two bearings (1.8 m apart) with room for a wheel or a
  // crank outside them.
  const aw = byId.get('axle-wood');
  if (aw?.mech) {
    const L = 2.4, r = aw.mech.radius_m;
    const m = {
      ...aw.mech, mass_kg: r4(740 * Math.PI * r * r * L), size: { ...aw.mech.size, x: L },
      ports: aw.mech.ports.map((p) => {
        const x = { endL: -0.45 * L, endR: 0.45 * L, mountL: -0.2 * L, mountM: 0, mountR: 0.2 * L, drum: 0.3 * L }[p.name];
        return x == null ? p : { ...p, pos: { ...p.pos, x: r4(x) } };
      }),
      src: { ...(aw.mech.src || {}), length_m: 'calc a store size within the catalogue\'s "0.3-6 m long"', mass_kg: 'calc oak 740 kg/m3 x volume (catalogue "calc: oak 740 kg/m3 x volume")' },
    };
    extra['axle-wood@2.4m'] = { id: 'axle-wood', mech: m, name: 'Wooden axle (2.4 m)' };
    extraEntries['axle-wood@2.4m'] = { label: '2.4 m', params: { length_m: L, diameter_m: 2 * r } };
  }
  for (const [key, inv, ref, label] of [['water-wheel-undershot@2m', 'vitruvian-water-mill', 'wheel', '2 m'], ['axle-wood@3m', 'vitruvian-water-mill', 'shaft', '3 m']]) {
    const p = research(inv, ref);
    if (!p?.mech) continue;
    extra[key] = { id: p.defId, mech: { ...p.mech }, name: `${byId.get(p.defId)?.name ?? p.name} (${label}, the Vitruvian mill's)` };
    extraEntries[key] = { label, params: { ...(p.params || {}), ...(p.buildParams || {}) } };
  }
  const defs = mechDefs(parts, extra);

  const entries = new Map();
  const drawers = DRAWERS.map((d) => ({ ...d, entries: [] }));
  const drawerOf = new Map(drawers.map((d) => [d.id, d]));
  for (const [id, drawer, use] of PARTS) {
    const rec = byId.get(id);
    if (!rec?.mech) continue;
    // Sizes: the default, the catalogue's store sizes, then the store's own.
    const sizes = [];
    const variants = Object.keys(rec.mech.variants || {});
    const defaultLabel = sizeLabel(rec.mech, rec);
    sizes.push({ key: id, label: defaultLabel, params: defaultParams(rec.mech) });
    for (const v of variants) sizes.push({ key: `${id}@${v}`, label: sizeLabel(rec.mech.variants[v], rec, v), params: defaultParams(rec.mech.variants[v]) });
    for (const [k, e] of Object.entries(extraEntries)) if (k.startsWith(`${id}@`)) sizes.push({ key: k, label: e.label, params: e.params });
    // Sort gear sizes by teeth, stones by mass.
    if (rec.mech.kind === 'gear') sizes.sort((a, b) => (defs[a.key]?.teeth ?? 0) - (defs[b.key]?.teeth ?? 0) || (a.key.includes('mill') ? 1 : 0) - (b.key.includes('mill') ? 1 : 0));
    if (id === 'weight-load') sizes.sort((a, b) => (defs[a.key]?.mass_kg ?? 0) - (defs[b.key]?.mass_kg ?? 0));
    const entry = {
      key: id, partId: id, drawer, name: rec.name, period: periodLine(rec.periods), for: use,
      sizes, size: defaultLabel, params: sizes[0].params, rest: REST[id] ?? { x: 0, y: 0, z: 0, w: 1 },
      material: rec.material ?? '', certainty: rec.certainty ?? '',
    };
    entries.set(id, entry);
    for (const s of sizes) if (s.key !== id) entries.set(s.key, { ...entry, key: s.key, size: s.label, params: s.params, name: defs[s.key]?.name ?? entry.name });
    drawerOf.get(drawer).entries.push(entry);
  }
  for (const s of SOURCES) {
    const entry = { key: `source:${s.kind}`, source: s.kind, drawer: 'power', name: s.name, for: s.for, on: s.on, period: '', sizes: [], params: {} };
    entries.set(entry.key, entry);
    drawerOf.get('power').entries.push(entry);
  }
  return { drawers, entries, defs, extra };
}

function sizeLabel(mech, rec, variant = null) {
  if (mech.kind === 'gear') return `${mech.teeth} ${mech.lantern ? 'staves' : 'cogs'}`;
  if (mech.kind === 'load') return `${Math.round(mech.mass_kg)} kg`;
  if (mech.kind === 'bucket') return mech.full ? 'full' : 'empty';
  if (mech.kind === 'rope' || mech.kind === 'chain') return mech.diameter_m ? `${Math.round(mech.diameter_m * 1000)} mm` : '';
  if (mech.radius_m && ['waterwheel', 'treadwheel', 'wheel', 'sail', 'crank', 'pulley', 'millstone'].includes(mech.kind)) return mech.kind === 'crank' ? `${mech.radius_m} m throw` : `${r4(2 * mech.radius_m)} m`;
  if (mech.kind === 'axle' || mech.kind === 'beam') return `${mech.size.x} m`;
  void rec; void variant;
  return '';
}
function defaultParams(mech) {
  if (mech.kind === 'gear' && mech.teeth) return { teeth: mech.teeth, diameter_m: r4(2 * mech.pitchRadius_m) };
  return {};
}

// ── The ideas: the 24 known machines, each with the principle in a line ───────────────────────

export const IDEA_HINTS = {
  'lever-class-1': 'A bar on a pivot, the load on one side and the push on the other: the longer arm wins.',
  'lever-class-2': 'Pivot at one end, push at the other, the load between: a wheelbarrow.',
  'lever-class-3': 'Push between the pivot and the load: you lose force but gain speed and reach.',
  'wheel-and-axle': 'A big wheel fixed on a thin axle: a small force at the rim turns a big one at the axle.',
  windlass: 'Wind a rope round a level axle with a crank: the crank\'s throw against the axle\'s radius.',
  capstan: 'An upright drum turned by long bars: the bars\' length against the drum\'s radius.',
  'pulley-fixed': 'One sheave hung high changes the way you pull, not how hard.',
  'pulley-moving': 'A sheave that rides with the load: two ropes hold it, so each takes half.',
  'block-and-tackle': 'Rope run back and forth between two blocks: every rope holding the lower one shares the load.',
  'gear-train': 'Two gears meshing on separate axles: the speeds go as the cogs.',
  'worm-drive': 'An endless screw turning a gear: one tooth a turn, a huge reduction.',
  'rack-and-pinion': 'A gear turning on a toothed bar: turning becomes pushing.',
  'treadwheel-crane': 'Walkers in a big wheel wind rope on its axle, over a block on a jib.',
  'water-mill': 'A water wheel\'s shaft drives a stone through gears that turn the motion through a right angle.',
  'archimedes-screw': 'A screw tilted between 20 and 45 degrees, foot in the water, turned the right way.',
  shaduf: 'A pole on a post with a weight at the short end and a bucket on a rope at the long end.',
  'force-pump': 'Pistons in cylinders with valves that let water in one way and out the other.',
  'lift-pump': 'A piston drawing water up a cylinder: the air can push it at most about 10 m.',
  'screw-press': 'A screw turned by a lever bar: a little force a long way round presses hard.',
  'inclined-plane': 'A sledge on a ramp hauled by rope: a longer path for less force.',
  'belt-drive': 'A belt round two pulleys on separate axles, tight enough not to slip.',
  'beam-engine-atmospheric': 'Steam fills a cylinder, cold water condenses it, the air pushes the piston down to rock a beam.',
  'watt-engine': 'Condense the steam in a separate cold vessel, so the cylinder stays hot.',
  windmill: 'Sails on a shaft driving gears that turn the motion through a right angle.',
};
