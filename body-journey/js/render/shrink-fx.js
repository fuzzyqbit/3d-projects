// The shrink ray: soft rings that close in on the ship while it shrinks. One camera-facing quad with a small additive shader.
import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
  uniform float uTime, uFx;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float rings = pow(0.5 + 0.5 * sin(r * 26.0 + uTime * 7.0), 5.0);
    float glow = pow(1.0 - r, 2.0);
    float a = (rings * 0.9 + glow * 0.5) * uFx * (1.0 - smoothstep(0.7, 1.0, r));
    gl_FragColor = vec4(vec3(0.55, 0.95, 1.0) * a, a);
  }`;

export function createShrinkFx() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFx: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.visible = false;
  return {
    mesh,
    /** Put the rings at `pos`, `size` across, facing `camera`, as strong as `fx` (0..1). */
    update(time, pos, size, fx, camera) {
      mat.uniforms.uTime.value = time; mat.uniforms.uFx.value = fx;
      mesh.visible = fx > 0.01;
      mesh.position.copy(pos); mesh.scale.setScalar(size);
      mesh.quaternion.copy(camera.quaternion);
    },
    dispose() { mesh.geometry.dispose(); mat.dispose(); },
  };
}
