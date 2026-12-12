// Every room's world data, one module per room (docs/js/worlds/<id>.js), in mission order. The five
// worlds of the past are copied from Inventors' Hall unchanged; the Vault (the sixth, the Collectors'
// base) is this game's own; the hub (`hq`) has no world.
import nile from './nile.js';
import smithy from './smithy.js';
import classical from './classical.js';
import lab1660 from './lab1660.js';
import steam from './steam.js';
import vault from './vault.js';

export const WORLD_DEFS = Object.freeze({ nile, smithy, classical, lab1660, steam, vault });
