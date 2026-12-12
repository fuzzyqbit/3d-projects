// A world's sky: a dome that travels with the camera (so it is always at the horizon wherever the
// walker goes), graded from the haze at the horizon to the zenith, the sun's disc and its glare, a
// faint band of dust low down, and thin high cloud if asked. Drawn behind everything (at the far plane).
import * as THREE from 'three';

/**
 * sky {zenith, horizon, haze?, ground?, cloud? 0..1}, sun {dir: [x, y, z] pointing down, color}.
 * Returns a Mesh; it moves to the camera before each draw.
 */
export function worldSky(sky, sun) {
  const col = (c, d) => new THREE.Color(c ?? d);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZenith: { value: col(sky.zenith, '#4a7fc0') }, uHorizon: { value: col(sky.horizon, '#d8d8cc') },
      uHaze: { value: col(sky.haze ?? sky.horizon, '#d8d0b8') }, uGround: { value: col(sky.ground ?? sky.haze ?? sky.horizon, '#b8a888') },
      uSun: { value: col(sun?.color, '#fff4e0') }, uDir: { value: new THREE.Vector3(...(sun?.dir ?? [0.3, -1, 0.2])).normalize().negate() },
      uCloud: { value: sky.cloud ?? 0.15 }, uTime: { value: 0 },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uZenith, uHorizon, uHaze, uGround, uSun, uDir; uniform float uCloud, uTime; varying vec3 vDir;
      float hashS(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noiseS(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hashS(i), hashS(i + vec2(1, 0)), f.x), mix(hashS(i + vec2(0, 1)), hashS(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        // the sky: the zenith's blue thinning to a pale, dusty horizon; under the horizon the haze over far ground
        vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.45));
        c = mix(c, uHaze, exp(-max(h, 0.0) * 26.0) * 0.7);
        if (h < 0.0) c = mix(uHaze, uGround, smoothstep(0.0, -0.25, h));
        // thin high cloud: streaks of cirrus drawn out along one direction, faint
        if (uCloud > 0.0 && h > 0.02) {
          vec2 q = d.xz / (h + 0.18) * 1.4;
          float n = noiseS(q * vec2(1.0, 6.0) + vec2(uTime * 0.004, 0.0)) * 0.6 + noiseS(q * vec2(2.3, 11.0) + 3.1) * 0.4;
          float cl = smoothstep(0.55, 0.9, n) * uCloud * smoothstep(0.02, 0.25, h);
          c = mix(c, uHorizon * 1.08 + vec3(0.04), cl);
        }
        // the sun: a white-hot disc, its glare, and the wide bright haze round it
        float s = max(dot(d, uDir), 0.0);
        c += uSun * (pow(s, 1400.0) * 40.0 + pow(s, 64.0) * 0.6 + pow(s, 6.0) * 0.18);
        gl_FragColor = vec4(c * 1.12, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  m.name = 'world-sky';
  m.userData.noShadow = true;
  m.frustumCulled = false;
  m.renderOrder = -1;
  m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); };
  m.userData.time = mat.uniforms.uTime;
  return m;
}
