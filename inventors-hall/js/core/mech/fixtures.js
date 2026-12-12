// FIXTURE part definitions for the tests. The game reads its parts from docs/data/parts.json:
// each part's `mech` block (tools/mech.mjs, with a basis for every number) becomes a definition
// of this same shape through core/mech/defs.js (`mechDefs`, or `content.defs`), and
// tests/mech-data.test.js checks that machines built either way give the same answers. Sizes,
// masses and strengths here are plausible test values, not researched ones: every physical
// number that matters is either taken from constants.js (where it carries its own source note)
// or marked `fixture` below. Pass `defs` to buildGraph, snapCandidates or stepLoose to use the
// data; with none, these fixtures are used.
//
// Local frames: spinning parts (axles, gears, pulleys, wheels, drums, cranks, screws) spin about
// their local x axis. Beams lie along local x. "Up" is local +y.
//
// Port types and what they mate with live in snap.js (COMPAT).

const X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 }, NY = { x: 0, y: -1, z: 0 };
const p = (name, type, x, y, z, axis = X) => ({ name, type, pos: { x, y, z }, axis });

function gear(teeth, module_m, mass_kg, extra = {}) {
  const r = (module_m * teeth) / 2;
  return {
    kind: 'gear', teeth, pitchRadius_m: r, material: 'wood', mass_kg,
    size: { x: 0.04, y: 2 * r + 2 * module_m, z: 2 * r + 2 * module_m },
    ports: [p('hub', 'hub', 0, 0, 0)],
    ...extra,
  };
}
function beam(length_m, mass_kg, holes = 9) {
  const ports = [];
  for (let i = 0; i < holes; i++) {
    const x = -length_m / 2 + (length_m * i) / (holes - 1);
    ports.push(p(`pivot${i}`, 'pivot', x, 0, 0, { x: 0, y: 0, z: 1 }));
    ports.push(p(`eye${i}`, 'eye', x, -0.04, 0, NY));
    ports.push(p(`mount${i}`, 'top', x, 0.04, 0, Y));
  }
  return { kind: 'beam', material: 'wood', mass_kg, size: { x: length_m, y: 0.08, z: 0.08 }, ports };
}

export const FIXTURE_PARTS = {
  axle: {
    kind: 'axle', material: 'iron', mass_kg: 1.2, journal_m: 0.015,
    size: { x: 0.6, y: 0.03, z: 0.03 },
    ports: [p('endL', 'shaft', -0.27, 0, 0), p('endR', 'shaft', 0.27, 0, 0),
      p('mountL', 'shaft', -0.12, 0, 0), p('mountM', 'shaft', 0, 0, 0), p('mountR', 'shaft', 0.12, 0, 0)],
  },
  'bearing-block': {
    kind: 'bearing', static: true, material: 'bronze', mass_kg: 2,
    size: { x: 0.1, y: 0.12, z: 0.1 },
    ports: [p('bore', 'bearing', 0, 0.03, 0), p('base', 'base', 0, -0.06, 0, NY)],
  },
  frame: {
    kind: 'frame', static: true, material: 'wood', mass_kg: 15,
    size: { x: 0.8, y: 0.6, z: 0.3 },
    ports: [p('bearingL', 'bearing', -0.27, 0.22, 0), p('bearingR', 'bearing', 0.27, 0.22, 0),
      p('hook', 'eye', 0, 0.3, 0, Y), p('top', 'top', 0, 0.3, 0, Y)],
  },
  gantry: { // a tall frame with a cross-beam for hanging blocks; base 0.6 × 0.4 m
    kind: 'frame', static: true, material: 'wood', mass_kg: 25,
    size: { x: 0.6, y: 1.8, z: 0.4 },
    ports: [p('hookL', 'eye', -0.2, 0.9, 0, Y), p('hookM', 'eye', 0, 0.9, 0, Y), p('hookR', 'eye', 0.2, 0.9, 0, Y),
      p('bearingL', 'bearing', -0.25, 0.4, 0), p('bearingR', 'bearing', 0.25, 0.4, 0)],
  },
  'gear-8': gear(8, 0.01, 0.3),
  'gear-12': gear(12, 0.01, 0.5),
  'gear-24': gear(24, 0.01, 1.6),
  'gear-36': gear(36, 0.01, 3.2),
  'gear-48': gear(48, 0.01, 5.5),
  'lantern-8': gear(8, 0.04, 2, { lantern: true }), // fixture: Vitruvian lantern pinion
  'face-wheel-48': gear(48, 0.04, 40, { face: true }), // fixture: Vitruvian toothed drum
  pulley: {
    kind: 'pulley', material: 'wood', mass_kg: 1, radius_m: 0.08, journal_m: 0.012,
    size: { x: 0.04, y: 0.17, z: 0.17 },
    ports: [p('hub', 'hub', 0, 0, 0), p('groove', 'groove', 0, 0.08, 0, Y)],
  },
  'block-1': { // a pulley block with one sheave, a hook on top and a becket below
    kind: 'block', sheaves: 1, material: 'wood', mass_kg: 1.5, radius_m: 0.07, journal_m: 0.012,
    size: { x: 0.1, y: 0.22, z: 0.1 },
    ports: [p('hook', 'hook', 0, 0.11, 0, Y), p('becket', 'eye', 0, -0.11, 0, NY), p('groove', 'groove', 0, 0, 0)],
  },
  'block-2': {
    kind: 'block', sheaves: 2, material: 'wood', mass_kg: 2.5, radius_m: 0.07, journal_m: 0.012,
    size: { x: 0.14, y: 0.22, z: 0.1 },
    ports: [p('hook', 'hook', 0, 0.11, 0, Y), p('becket', 'eye', 0, -0.11, 0, NY), p('groove', 'groove', 0, 0, 0)],
  },
  'beam-1m': beam(1, 2, 9),
  'beam-4m': beam(4, 18, 17), // shaduf sweep; fixture mass for a 4 m wooden pole
  fulcrum: {
    kind: 'fulcrum', static: true, material: 'wood', mass_kg: 4,
    size: { x: 0.12, y: 0.4, z: 0.12 },
    ports: [p('fulcrum', 'fulcrum', 0, 0.2, 0, { x: 0, y: 0, z: 1 }), p('base', 'base', 0, -0.2, 0, NY)],
  },
  post: { // shaduf upright with a crossbar to pivot the sweep on
    kind: 'post', static: true, material: 'wood', mass_kg: 30,
    size: { x: 0.25, y: 2.2, z: 0.6 },
    ports: [p('fulcrum', 'fulcrum', 0, 1.1, 0, { x: 0, y: 0, z: 1 }), p('base', 'base', 0, -1.1, 0, NY)],
  },
  rope: {
    kind: 'rope', material: 'hemp', mass_kg: 0.3, length_m: null, strength_N: 8800, // [cat parts[rope-hemp].limits] 12 mm: 8.8 kN
    size: { x: 0.03, y: 0.03, z: 0.3 },
    ports: [p('endA', 'rope-end', 0, 0, -0.15), p('endB', 'rope-end', 0, 0, 0.15)],
  },
  chain: { // [cat parts[chain-iron]]: 13 mm (1/2 in) wrought iron, breaking 57 kN, 3.4 kg/m
    kind: 'chain', material: 'wrought iron', mass_kg: 6.8, length_m: null, strength_N: 57000,
    size: { x: 0.04, y: 0.04, z: 0.3 },
    ports: [p('endA', 'rope-end', 0, 0, -0.15), p('endB', 'rope-end', 0, 0, 0.15)],
  },
  belt: { kind: 'belt', material: 'leather', mass_kg: 0.4, pretension_N: 300, strength_N: 4000, size: { x: 0.05, y: 0.01, z: 0.3 }, ports: [] },
  'stone-10': { kind: 'load', material: 'stone', mass_kg: 10, size: { x: 0.18, y: 0.12, z: 0.18 }, ports: [p('eye', 'eye', 0, 0.06, 0, Y)] },
  'stone-30': { kind: 'load', material: 'stone', mass_kg: 30, size: { x: 0.25, y: 0.18, z: 0.25 }, ports: [p('eye', 'eye', 0, 0.09, 0, Y)] },
  'stone-100': { kind: 'load', material: 'stone', mass_kg: 100, size: { x: 0.4, y: 0.25, z: 0.4 }, ports: [p('eye', 'eye', 0, 0.125, 0, Y)] },
  bucket: { kind: 'load', material: 'leather', mass_kg: 2, capacity_l: 10, size: { x: 0.3, y: 0.3, z: 0.3 }, ports: [p('eye', 'eye', 0, 0.15, 0, Y)] }, // [cat parts[bucket]]: default 10 L, empty 1-3 kg
  counterweight: { kind: 'weight', material: 'mud', mass_kg: 35, size: { x: 0.35, y: 0.3, z: 0.35 }, ports: [p('base', 'base', 0, -0.15, 0, NY), p('eye', 'eye', 0, 0.15, 0, Y)] },
  crank: {
    kind: 'crank', material: 'iron', mass_kg: 3, radius_m: 0.38, // catalogue default radius 0.38 m, mass 3-10 kg (est)
    size: { x: 0.05, y: 0.43, z: 0.05 },
    ports: [p('hub', 'crank-hub', 0, -0.19, 0), p('handle', 'handle', 0.08, 0.19, 0)],
  },
  drum: { // windlass barrel; a rope tied to it winds on at its radius
    kind: 'drum', material: 'wood', mass_kg: 8, radius_m: 0.1,
    size: { x: 0.4, y: 0.2, z: 0.2 },
    ports: [p('hub', 'hub', 0, 0, 0), p('eye', 'eye', 0, 0.1, 0, Y)],
  },
  screw: { // Archimedes' screw; lifts water when its lower end is in a trough
    kind: 'screw', material: 'wood', mass_kg: 60, radius_m: 0.25, length_m: 3, journal_m: 0.03,
    flow_l_per_rev: 12, // fixture: water carried per turn
    size: { x: 3, y: 0.5, z: 0.5 },
    ports: [p('lower', 'shaft', -1.5, 0, 0), p('upper', 'shaft', 1.5, 0, 0), p('mount', 'shaft', 1.3, 0, 0)],
  },
  trough: {
    kind: 'trough', static: true, water: true, material: 'wood', mass_kg: 20,
    size: { x: 0.8, y: 0.3, z: 0.6 },
    ports: [p('bearing', 'bearing', 0, 0, 0)],
  },
  'wheel-undershot': {
    kind: 'waterwheel', material: 'wood', mass_kg: 300, radius_m: 1.5, journal_m: 0.05,
    size: { x: 0.4, y: 3, z: 3 }, ports: [p('hub', 'hub', 0, 0, 0)],
  },
  'wheel-overshot': {
    kind: 'waterwheel', material: 'wood', mass_kg: 400, radius_m: 2, journal_m: 0.05,
    size: { x: 0.5, y: 4, z: 4 }, ports: [p('hub', 'hub', 0, 0, 0)],
  },
  millstone: {
    kind: 'millstone', material: 'stone', mass_kg: 400, radius_m: 0.6, // fixture runner stone
    size: { x: 0.25, y: 1.2, z: 1.2 }, ports: [p('hub', 'hub', 0, 0, 0)],
  },
  wheel: { kind: 'wheel', material: 'wood', mass_kg: 4, radius_m: 0.2, size: { x: 0.06, y: 0.4, z: 0.4 }, ports: [p('hub', 'hub', 0, 0, 0)] },
  sail: { kind: 'sail', material: 'canvas', mass_kg: 50, radius_m: 2, size: { x: 0.3, y: 4, z: 4 }, ports: [p('hub', 'hub', 0, 0, 0)] },
  cylinder: { // Newcomen-style open-topped cylinder; bore and stroke after the 1712 Dudley Castle engine (fixture)
    kind: 'cylinder', static: true, material: 'brass', mass_kg: 600, bore_m: 0.53, stroke_m: 1.8,
    size: { x: 0.65, y: 2.2, z: 0.65 }, ports: [p('bore', 'bore', 0, 0, 0, Y)],
  },
  piston: {
    kind: 'piston', material: 'iron', mass_kg: 80, bore_m: 0.53,
    size: { x: 0.52, y: 0.2, z: 0.52 }, ports: [p('rod', 'rod', 0, 0, 0, Y), p('eye', 'eye', 0, 0.1, 0, Y)],
  },
  'pump-rod': { // mine pump rods and bucket; fixture bore and lift
    // fixture lift and rod mass: the research's 1712 engine lifted 46.6 m with a 178 mm bore and
    // tonnes of rods balanced by counterweights; until counterweights are modelled this lighter
    // set keeps the force balance of a working engine (power stroke and return both positive).
    kind: 'pump', material: 'wood', mass_kg: 300, pumpBore_m: 0.178, head_m: 30,
    size: { x: 0.2, y: 3, z: 0.2 }, ports: [p('rod', 'rod', 0, 0, 0, Y), p('eye', 'eye', 0, 1.5, 0, Y)],
  },
  'arch-head-2m': { // a beam engine's arch head: a sector of radius 2 m centred on the beam's pivot,
    // so the chain always hangs tangent at the same arm. [steam newcomen parts arch-head-in]:
    // "radius = half the beam length", 100-200 kg (est). Place it at the pivot; tie to endL/endR.
    kind: 'archhead', material: 'wood', mass_kg: 150, radius_m: 2,
    size: { x: 4, y: 0.3, z: 0.3 }, ports: [p('endL', 'eye', -2, 0, 0, NY), p('endR', 'eye', 2, 0, 0, NY), p('base', 'base', 0, 0, 0, NY)],
  },
  'haul-track': { // [data parts haul-track params]: width 1.5 m, μ dry 0.5-0.6, wet 0.25
    kind: 'track', static: true, material: 'timber and sand', mass_kg: 500, mu_dry: 0.5, mu_wet: 0.25, travel_m: 6,
    size: { x: 6, y: 0.1, z: 1.5 }, ports: [p('way', 'bore', 0, 0.05, 0, X)],
  },
  sledge: { // [cat parts[sledge]]: about 100 kg (est), 2.5 × 1 m
    kind: 'sledge', material: 'wood', mass_kg: 100,
    size: { x: 2.5, y: 0.2, z: 1 },
    ports: [p('runner', 'rod', 0, -0.1, 0, X), p('deck', 'top', 0, 0.1, 0, Y), p('eye', 'eye', 1.25, 0, 0, X)],
  },
  'block-1400': { kind: 'load', material: 'limestone', mass_kg: 1400, size: { x: 1.2, y: 0.8, z: 0.6 }, ports: [p('base', 'base', 0, -0.4, 0, NY), p('eye', 'eye', 0, 0.4, 0, Y)] },
  'pump-barrel': {
    kind: 'barrel', static: true, material: 'wood', mass_kg: 100, travel_m: 4, size: { x: 0.35, y: 2, z: 0.35 }, ports: [p('bore', 'bore', 0, 0, 0, Y)],
  },
};

// Which catalogue part ids (docs/research/parts-catalogue.json `parts[].id`) each fixture part
// stands for. The recogniser matches the catalogue's machine roles against these.
const CATALOGUE_IDS = {
  axle: ['axle-iron', 'axle-wood'], 'bearing-block': ['bearing'], frame: ['frame'], gantry: ['frame'],
  'gear-8': ['spur-gear-wood'], 'gear-12': ['spur-gear-wood'], 'gear-24': ['spur-gear-wood'],
  'gear-36': ['spur-gear-wood'], 'gear-48': ['spur-gear-wood'], 'lantern-8': ['lantern-pinion'],
  'face-wheel-48': ['crown-gear'], pulley: ['pulley-sheave'], 'block-1': ['block-fixed', 'block-moving'],
  'block-2': ['block-fixed', 'block-moving'], 'beam-1m': ['lever-beam'], 'beam-4m': ['lever-beam'],
  fulcrum: ['fulcrum'], post: ['post'], rope: ['rope-hemp'], chain: ['chain-iron'], belt: ['belt'],
  'stone-10': ['weight-load'], 'stone-30': ['weight-load'], 'stone-100': ['weight-load'],
  bucket: ['bucket'], counterweight: ['weight-load'], crank: ['crank'], drum: ['axle-wood'],
  screw: ['archimedes-screw-tube'], trough: ['trough-chute'],
  'wheel-undershot': ['water-wheel-undershot'], 'wheel-overshot': ['water-wheel-overshot'],
  millstone: ['weight-load', 'millstone'], wheel: ['belt-pulley', 'wheel-cart'], sail: ['sail'],
  cylinder: ['cylinder'], piston: ['piston'], 'pump-rod': ['lift-pump', 'pump-rods'], 'pump-barrel': ['cylinder'], 'arch-head-2m': ['arch-head'], 'haul-track': ['haul-track', 'ramp'], sledge: ['sledge'], 'block-1400': ['weight-load'],
};
for (const [id, ids] of Object.entries(CATALOGUE_IDS)) FIXTURE_PARTS[id].catalogueIds = ids;

export const defOf = (defs, defId) => (defs && defs[defId]) || FIXTURE_PARTS[defId] || null;
