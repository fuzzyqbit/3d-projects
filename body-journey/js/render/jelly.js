// Soft translucent creatures (white blood cells, bacteria, the ship): one fresnel shader, no lights. A wobble along the
// normals makes them quiver; vertices with a tail value (flagella) wave. Edge-on they glow; face-on they are clearer.
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute float aTail;
  uniform float uTime, uWobble, uSeed;
  varying vec3 vN, vW;
  void main() {
    vec3 p = position, n = normal;
    float wob = sin(uTime * 2.3 + p.y * 3.0 + uSeed) * 0.5 + sin(uTime * 1.7 + p.x * 4.0 - uSeed * 2.0) * 0.5;
    p += n * wob * uWobble;
    p += vec3(0.0, sin(aTail * 7.0 - uTime * 9.0 + uSeed), cos(aTail * 6.0 - uTime * 8.0)) * 0.12 * aTail;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uCol, uRim, uGlowCol, uFog;
  uniform float uAlpha, uGlow, uFogDen, uTime;
  varying vec3 vN, vW;
  void main() {
    vec3 V = cameraPosition - vW;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = abs(dot(N, V));
    float fres = pow(1.0 - nv, 2.4);
    float atten = 1.0 / (1.0 + 0.02 * dist * dist);
    vec3 col = uCol * (0.45 + 0.7 * nv * atten);
    col += uRim * fres * 1.15;
    col += vec3(1.0, 0.95, 0.85) * pow(nv, 50.0) * 0.55 * atten;
    col += uGlowCol * uGlow * (0.6 + 0.4 * sin(uTime * 9.0));
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFog, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(uAlpha + fres * 0.55 + uGlow * 0.3, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

/** style: color, rim, glowColor, fog (hex or Color), alpha (1 = solid), wobble, seed, fogDen. */
export function createJellyMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const alpha = style.alpha ?? 1;
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: alpha < 1, depthWrite: alpha >= 1,
    uniforms: {
      uTime: { value: 0 }, uWobble: { value: style.wobble ?? 0.03 }, uSeed: { value: style.seed ?? 0 },
      uCol: { value: c(style.color, 0xdfeaff) }, uRim: { value: c(style.rim, 0xbfe6ff) }, uGlowCol: { value: c(style.glowColor, 0xffd070) },
      uAlpha: { value: alpha }, uGlow: { value: 0 }, uFog: { value: c(style.fog, 0x3a0a10) }, uFogDen: { value: style.fogDen ?? 0.04 },
    },
  });
}
