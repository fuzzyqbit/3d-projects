// A realistic model for every part in the catalogue (docs/data/parts.json), sized from it.
//
//   partModel(defId, opts?) -> { object3D, dispose(), sockets, moving, movers, measures, rest, size }
//
// opts: { params, ref, material, def } — a guided invention's role params (diameter_m, length_m,
// teeth, sheaves, size_m, bore_m...) and role name override the catalogue defaults; `def` passes
// a part definition directly (otherwise it is read from the catalogue, loaded once).
//
// THE FRAME (as the mechanism fixtures, core/mech/fixtures.js): metres; the origin at the middle of
// the part; parts that spin (axles, gears, wheels, pulleys, screws, millstones) spin about local x;
// beams lie along x; pistons, rods and plungers slide along y; up is +y. `rest` is the quaternion
// that stands the part the way it rests or works (a millstone flat, a press screw upright), for
// viewers and the free workshop's shelves.
//
// SOCKETS: one or more for every join in the part's catalogue entry. Each is
//   { name, join, text, type, pos: {x,y,z}, axis: {x,y,z}, radius?, ...}
// where `join` is joinKey(text) ("axle-bore", "socket:pipe-left"), `type` is the snap port type
// where snap.js has one (shaft, hub, bearing, crank-hub, pivot, fulcrum, eye, hook, groove, rod,
// bore, base, top) or the join's own kind (mesh, pipe, lashing, socket, peg, bolt...). A gear's
// `mesh` socket carries the pitch radius, teeth and pitch; a vessel's has its bore.
//
// MOVING: `moving` is the part's working piece, { kind, object3D, axis, origin, set(v) }: 'spin',
// 'swing' and 'turn' take radians about axis, 'slide' and 'rise' take metres. Parts with more than
// one (a block's sheaves and its hook) list the rest in `movers`.
//
// HOW: each model is built from its material (oak and fir with grain, wrought and cast iron,
// bronze, copper, leather, rope, stone, mudbrick, fired clay...) by the kit in build.js; static
// pieces are merged per material family, so a part is at most PART_DRAW_CALLS meshes. Materials
// and textures are shared by every part (materials.js). The sizes are read by parts-size.js; each
// part's entry below says which catalogue numbers it was sized from (`how`).
import * as THREE from 'three';
import { kit, mover, disposeTree } from './build.js';
import { joinKey, param, mid } from './parts-size.js';
import { MECH } from './parts-mech.js';
import { ANCIENT } from './parts-ancient.js';
import { STEAM } from './parts-steam.js';

export { joinKey, parseLength } from './parts-size.js';

/** At most this many meshes (draw calls) per part. */
export const PART_DRAW_CALLS = 6;
const BIG = new Set(['masonry-wall', 'nilometer-stair', 'water-wheel-undershot', 'water-wheel-overshot', 'treadwheel', 'screw-blades', 'sail', 'chain-iron', 'charcoal', 'archimedes-screw-tube', 'screw-casing', 'frame', 'cubit-scale', 'pump-rods', 'ramp']);
const GEARS = new Set(['spur-gear-wood', 'spur-gear-iron', 'lantern-pinion', 'crown-gear']);
/** The triangle budget of a part: gears about 3k, big structures 12k, the rest 6k. */
export const partTriangleBudget = (id) => (GEARS.has(id) ? 3200 : BIG.has(id) ? 12000 : 6000);

/** Parts whose models build to a guided role's own size (its params), so they need no stretching to fit. */
export const ROLE_SIZED = new Set(['post', 'frame', 'fulcrum', 'arch-head', 'screw-core', 'screw-blades', 'screw-casing', 'iron-hoop', 'lever-beam', 'axle-wood', 'rope-hemp', 'chain-iron']);

export const PART_BUILDERS = { ...MECH, ...ANCIENT, ...STEAM };

// The catalogue, read once (in node from disk, in the browser by fetch) and kept.
let catalogue = null;
async function loadCatalogue() {
  const url = new URL('../../data/parts.json', import.meta.url);
  if (typeof window === 'undefined' && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  return (await fetch(url)).json();
}
// Node can read the catalogue synchronously at import; the browser calls loadParts() first.
if (typeof window === 'undefined' && typeof process !== 'undefined') {
  const { readFileSync } = await import('node:fs');
  catalogue = JSON.parse(readFileSync(new URL('../../data/parts.json', import.meta.url), 'utf8'));
}
/** Load the catalogue (needed once in the browser before partModel by id). */
export async function loadParts() { if (!catalogue) catalogue = await loadCatalogue(); return catalogue.parts; }
export const partDefs = () => catalogue?.parts ?? [];
const defById = (id) => catalogue?.parts.find((p) => p.id === id) ?? null;

/** The params a model is sized from: the catalogue's, overlaid by the role's. */
const paramsOf = (def, opts = {}) => ({ ...(def.params || {}), ...(opts.params || {}) });

/**
 * How big the catalogue says a part is: { dims, checks: [{what, axis|socket|measure, value, how}], how }.
 * `dims` are what the model is built from; `checks` are what the tests measure the model by.
 */
export function catalogueSize(def, opts = {}) {
  const B = PART_BUILDERS[def.id];
  if (!B) throw new Error(`no model for part ${def.id}`);
  const out = B.size(def, paramsOf(def, opts), opts);
  out.checks = (out.checks || []).map((c) => ({ how: out.how, ...c }));
  return out;
}

// Which snap port type a join kind makes on this part.
const TYPE = {
  'axle-end': 'shaft', 'bearing-seat': 'bearing', 'crank-pin': 'handle', hinge: 'pivot', 'rope-anchor': 'eye', 'chain-anchor': 'eye',
  hook: 'hook', 'rope-groove': 'groove', 'chain-groove': 'groove', slider: 'rod', 'rest-on': 'base', mesh: 'mesh', pipe: 'pipe',
  'belt-face': 'belt', bolt: 'bolt', peg: 'peg', socket: 'socket', lashing: 'lashing', grip: 'grip', axle: 'shaft', rod: 'rod',
  tappet: 'tappet', stop: 'stop', enclose: 'enclose', water: 'water', trough: 'trough', 'carries a boiler or pot': 'top',
  'carries sledges': 'top',
};

/** Build the model of a part. */
export function partModel(defId, opts = {}) {
  const def = opts.def ?? defById(defId);
  if (!def) throw new Error(`partModel: no catalogue part ${defId} (call loadParts() first in the browser)`);
  const B = PART_BUILDERS[def.id];
  if (!B) throw new Error(`partModel: no model for ${def.id}`);
  const P = paramsOf(def, opts);
  const S = B.size(def, P, opts);
  const k = kit();
  const keys = (def.joins || []).map((j) => ({ key: joinKey(j), text: j }));
  const sockets = [];
  const right = /-(right|b)$/.test(opts.ref || '');
  const swapRole = (key) => (right ? key.replace(/-left\b/, '-right').replace(/\bmould-b\b/, 'mould-a') : key);
  // s(kind, name, pos, axis, extra): a socket for the join whose key is `kind` (or starts with it).
  const s = (kind, name, pos, axis = { x: 1, y: 0, z: 0 }, extra = {}) => {
    // Several joins can share a kind (socket:pipe-left, socket:pipe-right): each new socket of that
    // kind takes the next join not yet given one, then repeats the last.
    const kindOf = (j) => j.key === kind || j.key.startsWith(`${kind}:`);
    const cands = keys.filter(kindOf).length ? keys.filter(kindOf) : keys.filter((j) => j.key.startsWith(kind));
    const hit = cands.find((j) => !sockets.some((x) => x.join === j.key)) ?? cands[cands.length - 1];
    const join = hit ? hit.key : kind;
    const base = join.split(':')[0];
    const type = extra.type ?? TYPE[base] ?? base;
    const a = Math.hypot(axis.x, axis.y, axis.z) || 1;
    sockets.push({ name, join, role: swapRole(join), text: hit?.text ?? kind, type, pos: { ...pos }, axis: { x: axis.x / a, y: axis.y / a, z: axis.z / a }, ...extra, ...(extra.type ? {} : {}) });
  };
  const ctx = { s, P, opts, def };
  const built = B.build(S, k, ctx) || {};
  const out = k.build(def.id);
  out.root.userData.partId = def.id;
  for (const m of out.meshes) m.userData.partId = def.id;
  const moving = built.move ? built.move(out.groups, out) : null;
  const movers = built.movers ? built.movers(out.groups, out) : {};
  const rest = built.rest ?? [0, 0, 0, 1];
  const model = {
    object3D: out.root, sockets, moving, movers, measures: built.measures ?? {}, size: S, def,
    rest: { x: rest[0], y: rest[1], z: rest[2], w: rest[3] },
    /** Turn a glowing part's fire up or down (charcoal, hearth, firebox, crucible melt). */
    setGlow: built.setGlow ? (v) => built.setGlow(v, out) : null,
    liquids: built.liquids ? built.liquids(out) : {},
    dispose() { disposeTree(out.root); built.dispose?.(); },
  };
  out.root.userData.model = model;
  return model;
}

export { mover, mid, param };

export { AXIS_UP } from "./build.js";
