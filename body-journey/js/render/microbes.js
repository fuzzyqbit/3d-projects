// Friendly gut bacteria: soft glowing rods and balls that drift about on their own and shimmer. One shader, per-instance colour; the
// drifting is done on the graphics chip (each one's wander is a function of time and where it was put), so a few hundred cost one draw
// call each for rods and balls and nothing on the CPU.
import * as THREE from 'three';

const VERT = /* glsl */ `
  uniform float uTime, uDrift;
  varying vec3 vN, vWorld, vColor;
  varying float vPh;
  void main() {
    vec3 p = position;
    float ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].y * 0.43 + instanceMatrix[3].z * 0.57;
    // a slow wobble of the body, then the whole thing wandering about its place
    p += normal * 0.045 * sin(uTime * 2.4 + position.y * 5.0 + ph);
    mat4 im = modelMatrix * instanceMatrix;
    vec4 wp = im * vec4(p, 1.0);
    wp.xyz += vec3(sin(uTime * 0.31 + ph * 3.1), cos(uTime * 0.27 + ph * 2.3), sin(uTime * 0.23 + ph * 1.7)) * uDrift;
    vN = normalize(mat3(im) * normal);
    vWorld = wp.xyz;
    vColor = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #endif
    vPh = fract(ph);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FRAG = /* glsl */ `
  uniform float uTime, uPulse, uFogDen;
  uniform vec3 uFogCol;
  varying vec3 vN, vWorld, vColor;
  varying float vPh;
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = abs(dot(N, V));
    float fres = pow(1.0 - nv, 2.2);
    float atten = 1.0 / (1.0 + 0.012 * dist * dist);
    float shimmer = 0.75 + 0.25 * sin(uTime * 1.6 + vPh * 40.0);
    vec3 col = vColor * vColor * (0.2 + 0.7 * nv) * atten * 1.4;
    col += vColor * 0.3 * shimmer * (0.5 + 0.5 * uPulse);       // glows from within
    col += mix(vColor, vec3(1.0), 0.2) * fres * 0.75;
    col += vec3(1.0, 0.96, 0.9) * pow(nv, 40.0) * 0.5 * atten;
    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFogCol, clamp(f, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export function createMicrobeMaterial({ fog = 0x14102a, fogDen = 0.02, drift = 0.5 } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, uDrift: { value: drift }, uFogDen: { value: fogDen }, uFogCol: { value: new THREE.Color(fog) } },
  });
  mat.userData.tissue = true;
  return mat;
}

/** A rod with rounded ends along y, and a ball. */
export const rodGeometry = (seg = 8) => { const g = new THREE.CapsuleGeometry(0.2, 0.62, 3, seg); g.deleteAttribute('uv'); return g; };
export const ballGeometry = (seg = 10) => { const g = new THREE.SphereGeometry(0.3, seg, Math.max(6, seg - 3)); g.deleteAttribute('uv'); return g; };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
/** spots: [{pos, scale, colour:[r,g,b]}] with random orientation. One InstancedMesh. */
export function instanceMicrobes(geometry, material, spots, rand) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach((s, i) => {
    _q.setFromEuler(_e.set(rand() * 6.283, rand() * 6.283, rand() * 6.283));
    const sc = Array.isArray(s.scale) ? s.scale : [s.scale, s.scale, s.scale];
    _m.compose(_p.set(s.pos[0], s.pos[1], s.pos[2]), _q, _s.set(sc[0], sc[1], sc[2]));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.setRGB(...s.colour));
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
