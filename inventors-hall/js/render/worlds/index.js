// Every world's art, one module per room (docs/js/render/worlds/<id>.js), each exporting
// dressWorld(scene, room, quality) -> {group, lamps?, update?(t, camera), dispose()} or null while
// it is a stub. This list already holds all seven, so building a world never touches this file.
import * as smithy from './smithy.js';
import * as nile from './nile.js';
import * as classical from './classical.js';
import * as lab1660 from './lab1660.js';
import * as lab1700 from './lab1700.js';
import * as lab1800 from './lab1800.js';
import * as steam from './steam.js';

export const WORLD_ART = Object.freeze({ smithy, nile, classical, lab1660, lab1700, lab1800, steam });
