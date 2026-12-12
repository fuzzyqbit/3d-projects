// Every world's art, one module per room (docs/js/render/worlds/<id>.js), each exporting
// dressWorld(scene, room, quality) -> {group, lamps?, update?(t, camera), dispose()}. The five
// worlds of the past are copied from Inventors' Hall unchanged; the Vault is this game's own.
import * as nile from './nile.js';
import * as smithy from './smithy.js';
import * as classical from './classical.js';
import * as lab1660 from './lab1660.js';
import * as steam from './steam.js';
import * as vault from './vault.js';

export const WORLD_ART = Object.freeze({ nile, smithy, classical, lab1660, steam, vault });
