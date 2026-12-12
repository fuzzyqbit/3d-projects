// Pooled point particles in one draw call, ported from Boarding Party (render/particles.js): each has a position, velocity,
// colour, size and life, and the shader draws it as a soft round dot sized in metres. Used here for bursts (a germ
// engulfed, a fact learned). The always-on drifting motes in the tissue are GPU-animated instead: render/motes.js.
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uMax;
  varying vec3 vColor;
  varying float vAlpha;
  #include <fog_pars_vertex>
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(uMax, aSize * uScale / max(0.05, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */ `
  uniform float uSoft;
  varying vec3 vColor;
  varying float vAlpha;
  #include <fog_pars_fragment>
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0 || vAlpha <= 0.0) discard;
    gl_FragColor = vec4(vColor, vAlpha * pow(1.0 - r, uSoft));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/**
 * opts: {additive, soft (edge falloff power), fog, maxPx (largest dot at 1080p), gravity, drag, grow (size per second),
 * rise (upward pull), bounce (floor restitution or 0), color(k, out) life-fraction colour ramp,
 * alpha(k) life-fraction opacity}.
 */
export function createParticles(max, opts = {}) {
  const pos = new Float32Array(max * 3).fill(0), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), maxLife = new Float32Array(max), base = new Float32Array(max);
  const floor = new Float32Array(max).fill(-Infinity), tint = new Float32Array(max * 3);
  for (let i = 0; i < max; i++) pos[i * 3 + 1] = -9999;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 500 }, uMax: { value: 64 }, uSoft: { value: opts.soft ?? 1 } }]);
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: !!opts.fog,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = opts.additive ? 4 : 2;
  const vp = new THREE.Vector2();
  // Point sizes are in pixels: scale by the target's height and the camera's field of view.
  points.onBeforeRender = (renderer, scene, camera) => {
    const rt = renderer.getRenderTarget();
    const h = rt ? rt.height : renderer.getDrawingBufferSize(vp).y;
    uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 70) / 2));
    uniforms.uMax.value = (opts.maxPx ?? 512) * (h / 1080); // no huge blobs right in front of the lens
  };
  let next = 0, live = 0;
  const g = opts.gravity ?? 0, drag = opts.drag ?? 0, grow = opts.grow ?? 0, rise = opts.rise ?? 0, bounce = opts.bounce ?? 0;
  const tmp = [0, 0, 0];

  return {
    points,
    /** p {x,y,z}; v {x,y,z}; s size (m); l life (s); c [r,g,b] tint (multiplies the ramp); fl floor y. */
    emit(px, py, pz, vx, vy, vz, s, l, c = null, fl = -Infinity) {
      const k = next; next = (next + 1) % max;
      if (life[k] <= 0) live++;
      pos[k * 3] = px; pos[k * 3 + 1] = py; pos[k * 3 + 2] = pz;
      vel[k * 3] = vx; vel[k * 3 + 1] = vy; vel[k * 3 + 2] = vz;
      base[k] = s; size[k] = s; life[k] = maxLife[k] = l; floor[k] = fl;
      tint[k * 3] = c ? c[0] : 1; tint[k * 3 + 1] = c ? c[1] : 1; tint[k * 3 + 2] = c ? c[2] : 1;
    },
    update(dt) {
      if (live === 0) return;
      live = 0;
      const dk = Math.exp(-drag * dt);
      for (let k = 0; k < max; k++) {
        if (life[k] <= 0) continue;
        life[k] -= dt;
        if (life[k] <= 0) { pos[k * 3 + 1] = -9999; alpha[k] = 0; continue; }
        live++;
        const i = k * 3;
        vel[i] *= dk; vel[i + 1] = vel[i + 1] * dk - g * dt + rise * dt; vel[i + 2] *= dk;
        pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt;
        if (pos[i + 1] < floor[k]) {
          pos[i + 1] = floor[k];
          if (bounce > 0 && vel[i + 1] < -0.5) { vel[i + 1] *= -bounce; vel[i] *= 0.5; vel[i + 2] *= 0.5; } else { vel[i + 1] = 0; vel[i] *= 0.8; vel[i + 2] *= 0.8; }
        }
        const f = life[k] / maxLife[k]; // 1 → 0
        size[k] = base[k] * (1 + grow * (maxLife[k] - life[k]));
        alpha[k] = opts.alpha ? opts.alpha(f) : f;
        if (opts.color) opts.color(f, tmp); else { tmp[0] = tmp[1] = tmp[2] = 1; }
        col[i] = tmp[0] * tint[i]; col[i + 1] = tmp[1] * tint[i + 1]; col[i + 2] = tmp[2] * tint[i + 2];
      }
      for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) geo.attributes[name].needsUpdate = true;
    },
    clear() {
      life.fill(0); alpha.fill(0); live = 0;
      for (let i = 0; i < max; i++) pos[i * 3 + 1] = -9999;
      for (const name of ['position', 'aAlpha']) geo.attributes[name].needsUpdate = true;
    },
    get live() { return live; },
  };
}
