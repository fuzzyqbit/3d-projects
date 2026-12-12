// Drifting specks and the "tap to learn" sparkles, both as points in one draw call each and animated entirely on the
// graphics chip (positions are a pure function of time), so they cost the CPU nothing per frame.
import * as THREE from 'three';
import { createRng } from './tissue.js';

const _v = new THREE.Vector2();
/** Point sizes are in pixels: scale by the target's height and the camera's field of view (as Boarding Party's particles do). */
function scaleUniform(uniforms, maxPx) {
  return (renderer, scene, camera) => {
    const h = renderer.getDrawingBufferSize(_v).y;
    uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 70) / 2));
    uniforms.uMax.value = maxPx * (h / 1080) * 1.4;
  };
}

const MOTE_VERT = /* glsl */ `
  attribute vec3 aDir;
  attribute float aPhase, aSize;
  uniform float uTime, uScale, uMax, uFlow, uCycle, uFogDen;
  varying float vA;
  void main() {
    float c = fract(uTime * uFlow / uCycle + aPhase);
    vec3 p = position + aDir * (c - 0.5) * uCycle
      + vec3(sin(uTime * 0.4 + aPhase * 40.0), cos(uTime * 0.33 + aPhase * 70.0), sin(uTime * 0.27 + aPhase * 20.0)) * 0.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = max(-mv.z, 0.05);
    gl_PointSize = clamp(aSize * uScale / d, 1.0, uMax);
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.3 + aPhase * 50.0);
    vA = sin(c * 3.14159) * twinkle * exp(-uFogDen * uFogDen * d * d * 1.5) * smoothstep(0.1, 0.9, d);
    gl_Position = projectionMatrix * mv;
  }`;
const MOTE_FRAG = /* glsl */ `
  uniform vec3 uCol;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0 || vA < 0.003) discard;
    gl_FragColor = vec4(uCol, vA * pow(1.0 - r, 1.7));
    #include <colorspace_fragment>
  }`;

/**
 * Drifting specks. `spots` is [{pos:[x,y,z], dir:[x,y,z]}]: each floats about its place and slowly slides back and forth along
 * its dir over `cycle` metres, fading at both ends, so the field seems to flow. Additive, so they glow.
 */
export function createMotes({ spots, size = 0.07, colour = 0xffc9b8, flow = 0.35, cycle = 5, fogDen = 0.045, maxPx = 18, seed = 5 }) {
  const rand = createRng(seed), n = spots.length;
  const pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), phase = new Float32Array(n), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set(spots[i].pos, i * 3); dir.set(spots[i].dir, i * 3);
    phase[i] = rand(); sz[i] = size * (0.5 + rand() * 1.3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 500 }, uMax: { value: maxPx }, uFlow: { value: flow }, uCycle: { value: cycle }, uFogDen: { value: fogDen }, uCol: { value: new THREE.Color(colour) } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.onBeforeRender = scaleUniform(uniforms, maxPx);
  return { points, update(time) { uniforms.uTime.value = time; } };
}

const SPARK_VERT = /* glsl */ `
  attribute float aLearn, aPhase;
  uniform float uTime, uScale, uMax;
  varying float vLearn, vPhase, vNear;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = max(-mv.z, 0.05);
    float bob = 1.0 + 0.12 * sin(uTime * 2.2 + aPhase * 6.0);
    gl_PointSize = clamp(0.95 * bob * uScale / d, 18.0, uMax);
    vLearn = aLearn; vPhase = aPhase;
    vNear = 1.0 - smoothstep(8.0, 60.0, d);
    gl_Position = projectionMatrix * mv;
  }`;
const SPARK_FRAG = /* glsl */ `
  uniform float uTime;
  varying float vLearn, vPhase, vNear;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = length(q) * 2.0;
    if (r > 1.0) discard;
    float pulse = 0.5 + 0.5 * sin(uTime * 3.0 + vPhase * 6.0);
    float core = 1.0 - smoothstep(0.0, 0.34, r);
    float ring = 1.0 - smoothstep(0.0, 0.08, abs(r - 0.62 - 0.05 * pulse));
    float spike = max((1.0 - smoothstep(0.0, 0.05, abs(q.x))) * (1.0 - smoothstep(0.05, 0.5, abs(q.y))), (1.0 - smoothstep(0.0, 0.05, abs(q.y))) * (1.0 - smoothstep(0.05, 0.5, abs(q.x))));
    float a = (core + ring * 0.8 + spike * 0.7) * (0.55 + 0.45 * pulse);
    vec3 fresh = vec3(0.65, 1.0, 1.0), done = vec3(0.45, 0.9, 0.55);
    vec3 col = mix(fresh, done, vLearn);
    a *= mix(1.0, 0.32, vLearn) * mix(0.45, 1.0, vNear);
    gl_FragColor = vec4(col * a, a);
    #include <colorspace_fragment>
  }`;

/** The tap-to-learn sparkles: spots [{pos}], one point each; setLearned(i) dims one that has been read. */
export function createSparkles(spots, maxPx = 96) {
  const n = spots.length, pos = new Float32Array(n * 3), learn = new Float32Array(n), phase = new Float32Array(n);
  spots.forEach((s, i) => { pos.set(Array.isArray(s.pos) ? s.pos : s.pos.toArray(), i * 3); phase[i] = (i * 0.37) % 1; });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aLearn', new THREE.BufferAttribute(learn, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 500 }, uMax: { value: maxPx } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.onBeforeRender = scaleUniform(uniforms, maxPx);
  return {
    points,
    update(time) { uniforms.uTime.value = time; },
    setLearned(i, on = true) { learn[i] = on ? 1 : 0; geometry.attributes.aLearn.needsUpdate = true; },
  };
}
