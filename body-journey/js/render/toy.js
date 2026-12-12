// The material for the opening scene's person, ship and floor: soft, friendly shading with no lights, so it costs the same on
// a Pi as on a Mac. Vertex colours, a sky-and-ground ambient, one warm sun, a little gloss and a soft rim. One draw call per mesh.
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute vec3 color;
  varying vec3 vN, vC, vW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vC = color; vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uSun, uSky, uGround, uRimCol;
  uniform float uRim, uGlow, uGloss;
  varying vec3 vN, vC, vW;
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
    if (!gl_FrontFacing) N = -N;
    float nv = max(dot(N, V), 0.0);
    vec3 amb = mix(uGround, uSky, N.y * 0.5 + 0.5);
    float dif = max(dot(N, uSun), 0.0), soft = 0.5 + 0.5 * dot(N, uSun);
    vec3 col = vC * (amb + vec3(1.0, 0.93, 0.82) * (0.55 * dif + 0.25 * soft * soft));
    col += pow(max(dot(N, normalize(uSun + V)), 0.0), uGloss) * 0.18;
    col += uRimCol * pow(1.0 - nv, 3.0) * uRim;
    col += vC * uGlow;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** createToyMaterial({rim, glow, gloss, sky, ground, sun}) */
export function createToyMaterial({ rim = 0.35, rimCol = 0xbfe4ff, glow = 0, gloss = 24, sky = 0xffffff, ground = 0x8a7a9a, sun = [0.45, 0.8, 0.55], side = THREE.FrontSide } = {}) {
  const c = (v) => new THREE.Color(v);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: new THREE.Vector3(...sun).normalize() }, uSky: { value: c(sky).multiplyScalar(0.62) }, uGround: { value: c(ground).multiplyScalar(0.5) },
      uRimCol: { value: c(rimCol) }, uRim: { value: rim }, uGlow: { value: glow }, uGloss: { value: gloss },
    },
    vertexShader: VERT, fragmentShader: FRAG, side,
  });
  return m;
}
