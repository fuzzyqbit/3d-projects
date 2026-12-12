// The game's content: parts, known machines, guided inventions and guided experiments. The data
// in docs/data/{parts,inventions,experiments}.json is generated from the research by
// tools/build-content.mjs (run `node tools/build-content.mjs`); the vocabularies below are the
// ones that tool writes, and tests/content.test.js checks the data against them.
//
// loadContent() fetches the files in the browser and reads them from disk in node. It caches the
// result, and the small lookups use that cache (or a content object passed in).

/** The seven period rooms behind the hall's portals. */
export const ROOM_IDS = ['smithy', 'nile', 'classical', 'lab1660', 'lab1700', 'lab1800', 'steam'];

/**
 * What a guided step's `needs.joint` may be. The first eleven are the mechanism solver's joints
 * (plan, Task 5). The rest are this content's additions, documented in tools/build-content.mjs.
 */
export const JOINT_KINDS = [
  'axle', 'bearing', 'mesh', 'belt', 'rope-over', 'rope-attach', 'hinge', 'fulcrum', 'crank', 'slider', 'fixed',
  'rest-on', 'pipe',
  'place-in', 'pour', 'heat-to', 'fill', 'operate',
];

/** What a run's `source.kind` may be: power.js's sources, plus `hand` and `process`. */
export const SOURCE_KINDS = ['crank', 'weight', 'water', 'steam', 'sail', 'hand', 'process'];

/** Things a step may join to that are the room itself rather than a part. */
export const WORLD_ANCHORS = ['ground', 'water'];

import { mechDefs } from './mech/defs.js';

let cached = null;

const FILES = { parts: 'parts.json', inventions: 'inventions.json', experiments: 'experiments.json' };

async function readJson(name) {
  const url = new URL(`../../data/${name}`, import.meta.url);
  if (typeof window === 'undefined' && url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`content: ${name} failed to load (${res.status})`);
  return res.json();
}

/**
 * Load everything. Returns
 * { constants, parts, machines, inventions, experiments, later, defs, partDef, invention, experiment,
 *   inventionsFor, experimentsFor }. `defs` are the solver's part definitions (core/mech/defs.js).
 */
export async function loadContent({ reload = false } = {}) {
  if (cached && !reload) return cached;
  const [p, i, e] = await Promise.all([readJson(FILES.parts), readJson(FILES.inventions), readJson(FILES.experiments)]);
  cached = makeContent(p, i, e);
  return cached;
}

/** Build a content object from already-parsed files (used by loadContent and by tests). */
export function makeContent(partsFile, inventionsFile, experimentsFile) {
  const c = {
    constants: partsFile.constants,
    parts: partsFile.parts,
    machines: partsFile.machines,
    inventions: inventionsFile.inventions,
    experiments: experimentsFile.experiments,
    later: [...(inventionsFile.later || []), ...(experimentsFile.later || [])],
  };
  const parts = new Map(c.parts.map((x) => [x.id, x]));
  const inventions = new Map(c.inventions.map((x) => [x.id, x]));
  const experiments = new Map(c.experiments.map((x) => [x.id, x]));
  c.partDef = (id) => parts.get(id) || null;
  // The solver's part definitions, from each part's `mech` block (core/mech/defs.js).
  c.defs = mechDefs(partsFile);
  c.invention = (id) => inventions.get(id) || null;
  c.experiment = (id) => experiments.get(id) || null;
  c.inventionsFor = (room) => c.inventions.filter((x) => x.room === room);
  c.experimentsFor = (room) => c.experiments.filter((x) => x.room === room);
  return c;
}

function need(content) {
  const c = content || cached;
  if (!c) throw new Error('content: call loadContent() first');
  return c;
}

/** The guided inventions of a room, in research order. */
export const inventionsFor = (room, content) => need(content).inventionsFor(room);
/** The guided experiments of a room, in research order. */
export const experimentsFor = (room, content) => need(content).experimentsFor(room);
/** A part definition by catalogue id. */
export const partDef = (id, content) => need(content).partDef(id);
