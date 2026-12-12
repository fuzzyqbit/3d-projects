// The art of the missions, in order: one module a mission (docs/js/render/missions/<id>.js), which
// exports `dressMission(group, room, def, quality) -> createMissionDress(...)` (render/mission-kit.js)
// filled with that mission's props: the kit's, and whatever of its own the mission needs. A mission
// whose art is not written yet exports `dressMission = null`; the page then has nothing to mount
// (dressByRecord in the kit gives the plain dressing of a record, for checks).
//
// Mission dressing only adds to a world (the plan's ruling 8): a real thing is hidden only through
// an additive handle in that mission's own world art file.
import * as nile from './nile.js';
import * as smithy from './smithy.js';
import * as classical from './classical.js';
import * as lab1660 from './lab1660.js';
import * as steam from './steam.js';
import * as vault from './vault.js';

const art = (m) => Object.freeze({ dressMission: m.dressMission ?? null });
/** {[mission id]: {dressMission}} in mission order. */
export const MISSION_ART = Object.freeze({ nile: art(nile), smithy: art(smithy), classical: art(classical), lab1660: art(lab1660), steam: art(steam), vault: art(vault) });
