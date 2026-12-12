// Every room's world data, one module per room (docs/js/worlds/<id>.js). This list already holds
// all seven, so building a world never touches this file: replace the room's stub with its world.
import smithy from './smithy.js';
import nile from './nile.js';
import classical from './classical.js';
import lab1660 from './lab1660.js';
import lab1700 from './lab1700.js';
import lab1800 from './lab1800.js';
import steam from './steam.js';

export const WORLD_DEFS = Object.freeze({ smithy, nile, classical, lab1660, lab1700, lab1800, steam });
