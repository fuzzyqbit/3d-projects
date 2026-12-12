// The missions, in order: one record a mission (docs/js/missions/<id>.js, its default export), pure
// data. A mission's id is its world's id. The engine that plays a record is docs/js/mission/**; the
// art that dresses its world is docs/js/render/missions/<id>.js.
//
// A MISSION RECORD (positions in the world's own metres, x east, z south):
//   { id: 'nile', n: 1, world: 'nile', title, when, brief,        brief: 2-3 sentences for the map and arrival
//     par: 1200,                                                  seconds
//     anomalies: [ exactly 5 of {
//       id, kind: 'intruder' | 'caged' | 'swap' | 'gone' | 'wrong',
//                                    an added thing | a real thing being taken | a real thing replaced |
//                                    a missing thing | altered writing
//       title, at: [x, z], r: 3.5,   stand within r of `at` (walkable ground) ...
//       look: [x, y, z],             ... facing this: where the thing itself is
//       prop: '<mission-kit key or own>',
//       needs: ['<lore id>'],        the lore (a sight's or a person's id) that teaches it (the scanner
//                                    shows every anomaly; the lore says why it is wrong)
//       why,                         1-2 sentences, truthful: what the research says was there
//       truth: { lore: 'sight:<id>' | 'person:<id>' | 'era', source, refs: [...] } } ],
//     sneaks: [ 2 or 3 of {
//       id, imitates: '<lore person id>', role: '<that entry's role>',
//       person: { who, act, item?, at: [x, z] | path: [[x, z], ...], yaw?, speed? },   a world-kit person
//       lines: [a, b], slipAt: 0 | 1, the line at slipAt carries the false statement; the other is
//                                    verbatim from the lore person imitated
//       slip: { says, truth, lore: 'sight:<id>' | 'person:<id>', source, refs: [...] } } ],
//     encounters: [ 2 or 3, then the boss last: {
//       id, name, at: [x, z], r: 26, rally: [x, z, yaw],
//       trigger: { found: 2 } | { after: ['<encounter id>', ...] },
//       rifts: [[x, z], ...],        where Collectors warp in
//       waves: [{ grunt: 4, sneak: 0, heavy: 0, delay: 0 }],
//       boss?: { posts: [[x, z], ...], escapes: true },
//       yields?: { id, name } } ],   the stolen thing won back
//     restore: { kind: 'invention' | 'experiment', id, bench: '<bench id in rooms.json>', from: 0,
//                needs: ['<yield id>'], title, brief },
//     lost: { title, text, source, refs },      what would have been lost
//     casebook: { story, sources: [...] } }
//
// THE SIXTH, THE VAULT (docs/js/missions/vault.js), is the Collectors' own base and is shaped for
// it: its anomalies are about ten things under glass, each of kind 'return' with
//       choices: [{id, text, no?}], home: '<the right choice's id>', clue (what a wrong choice is
//       answered with unless it has a `no` of its own), label: {text, wrong?, says?, truth?} (what
//       the Collectors wrote on the case), truth: {world, lore, source};
// it has no sneaks; a fight may wait for finds and earlier fights both; its boss is held
// (`escapes: false`, with an `hp` of its own); and its restore is
//       { kind: 'shutdown', title, brief, stations: [{id, name, at, r, look, go, steps: [...], done, early}] }
// worked at the engine's stations in order. mission/truth.js checks it by its own list.
//
// THE TRUTHFULNESS RULE, held by mission/truth.js's checkMission and tests/mission-truth.test.js: a
// false statement exists in exactly one place, a sneak's `slip.says` (and the line that speaks it);
// every `why`, `truth` and `lost` carries the source line of the lore entry it rests on.
import nile from './nile.js';
import smithy from './smithy.js';
import classical from './classical.js';
import lab1660 from './lab1660.js';
import steam from './steam.js';
import vault from './vault.js';

/** Mission ids, in mission order (they are the worlds' ids). */
export const MISSION_IDS = Object.freeze(['nile', 'smithy', 'classical', 'lab1660', 'steam', 'vault']);
export const MISSIONS = Object.freeze({ nile, smithy, classical, lab1660, steam, vault });

/** Whether a record is a whole mission (not a stub waiting for its task). */
export const isMission = (def) => !!def && !def.stub && Array.isArray(def.anomalies) && Array.isArray(def.encounters);
