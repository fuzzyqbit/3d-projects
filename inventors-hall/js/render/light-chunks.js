// The lights' loop in three.js's shaders, made to skip what adds nothing. three.js runs the whole
// lighting model (and the shadow lookup) for every point and spot light in the pool, for every pixel,
// even where the light cannot reach: beyond its range its colour is exactly zero, so all that work
// adds zero. Fill-bound views out in a world, a lawn filling the screen with the lab's lamps far
// behind the walls, paid for ten unlit point lights at every pixel. Here each point and spot light's
// shading and shadow is done only where the light reaches (`directLight.visible`, which three.js sets
// to whether its colour there is non-zero): the picture is the same to the bit. Imported once, before
// any shader is compiled (render/renderer.js).
import * as THREE from 'three';

const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** The lights_fragment_begin chunk with its point and spot lights skipped where they add nothing. Pure. */
export function skipUnlit(chunk) {
  const point = chunk.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), spot = chunk.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'), dir = chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
  if (point < 0 || spot < point || dir < spot || chunk.includes('if ( directLight.visible ) {')) return chunk;
  const fix = (part) => part
    .replace(CALL, `if ( directLight.visible ) { ${CALL} }`)
    .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (get(?:Point)?Shadow\([^;]*\)) : 1\.0;/, 'if ( directLight.visible && receiveShadow ) directLight.color *= $1;');
  return chunk.slice(0, point) + fix(chunk.slice(point, spot)) + fix(chunk.slice(spot, dir)) + chunk.slice(dir);
}

THREE.ShaderChunk.lights_fragment_begin = skipUnlit(THREE.ShaderChunk.lights_fragment_begin);
