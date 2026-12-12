// The air in the hall and the rooms (adapted from Boarding Party's atmosphere.js): soft cones of
// light under the lamps, shafts of daylight slanting down from the roof glazing, dust drifting in
// them, and steam or smoke puffing from vents. Each is one draw call (InstancedMeshes, a Points
// cloud and an InstancedMesh of billboards), animated in its shader from one time uniform.
import * as THREE from 'three';
import { rng } from './paint.js';

const CONE_VS = `
  varying vec3 vColor; varying float vH; varying vec3 vN; varying vec3 vV; varying float vDist;
  void main() {
    vColor = instanceColor;
    vH = position.y + 0.5;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vV = normalize(-mv.xyz);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const CONE_FS = `uniform float strength, time;
  varying vec3 vColor; varying float vH; varying vec3 vN; varying vec3 vV; varying float vDist;
  void main() {
    float f = pow(abs(dot(normalize(vN), vV)), 2.0);
    float len = smoothstep(0.0, 0.35, vH) * mix(0.35, 1.0, vH * vH);
    float near = smoothstep(1.0, 5.0, vDist) * (1.0 - smoothstep(60.0, 110.0, vDist));
    float flicker = 0.94 + 0.06 * sin(time * 1.7 + vColor.r * 40.0);
    gl_FragColor = vec4(vColor * f * len * near * strength * flicker, 1.0);
  }`;

const MOTE_VS = `uniform float time, scale;
  attribute vec4 seed; attribute vec3 tint;
  varying vec3 vTint; varying float vA;
  void main() {
    vec3 p = position;
    p.x += sin(time * (0.05 + seed.x * 0.08) + seed.y * 6.28) * 0.6;
    p.z += cos(time * (0.04 + seed.z * 0.07) + seed.x * 6.28) * 0.6;
    p.y += sin(time * (0.03 + seed.w * 0.05) + seed.z * 6.28) * 0.9;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = -mv.z;
    gl_PointSize = clamp(scale * (0.4 + seed.w * 0.8) / d, 1.0, 4.0);
    float sparkle = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(time * (0.6 + seed.y * 2.0) + seed.w * 30.0), 6.0);
    vA = sparkle * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(25.0, 45.0, d));
    vTint = tint;
    gl_Position = projectionMatrix * mv;
  }`;
const MOTE_FS = `varying vec3 vTint; varying float vA;
  void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(q)); gl_FragColor = vec4(vTint * a * vA, 1.0); }`;

const STEAM_VS = `uniform float time;
  attribute vec3 vent; attribute vec3 dir; attribute vec4 seed;
  varying vec2 vUv; varying float vA; varying float vRot;
  void main() {
    float life = fract(time * (0.22 + seed.x * 0.12) + seed.y);
    float burst = smoothstep(-0.2, 0.6, sin(time * 0.45 + seed.z * 6.28));
    vec3 c = vent + dir * life * (1.0 + seed.w) + vec3(0.0, life * life * 1.6, 0.0);
    c.x += sin(time * 0.9 + seed.z * 9.0 + life * 3.0) * 0.18 * life;
    c.z += cos(time * 0.8 + seed.w * 9.0 + life * 3.0) * 0.18 * life;
    float size = mix(0.18, 1.5, sqrt(life));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float a = seed.z * 6.28 + life * (seed.x - 0.5) * 2.0;
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
    vec3 wp = c + (right * q.x + up * q.y) * size;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    vUv = uv;
    vA = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.6) * burst * smoothstep(0.4, 1.5, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const STEAM_FS = `uniform sampler2D puff; uniform vec3 colour; uniform float strength;
  varying vec2 vUv; varying float vA;
  void main() { float a = texture2D(puff, vUv).r * vA * strength; gl_FragColor = vec4(colour, a); }`;

function puffTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  const r = rng(404);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = r() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 12 + r() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,255,255,${0.12 + r() * 0.12})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  // Fade out at the rim so the quad never shows.
  const fade = g.createRadialGradient(64, 64, 30, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/**
 * fx: {cones: [{x, y, z, h, r, color}], shafts: [{x, y, z, len, w, d, dir: [x, y, z], color, power}],
 * vents: [{x, y, z, dx, dy, dz}], motes: count}. A shaft hangs from (x, y, z) down along dir.
 * Returns {group, update(time), dispose()}.
 */
export function buildAtmosphere(fx, { motes = 2000 } = {}) {
  const group = new THREE.Group();
  group.name = 'atmosphere';
  const disposables = [];
  const time = { value: 0 };

  // Light cones: an open cone per lamp, apex at the lamp; additive, both faces.
  if (fx.cones.length) {
    const geo = new THREE.CylinderGeometry(0.15, 1, 1, 24, 1, true);
    const mat = new THREE.ShaderMaterial({ vertexShader: CONE_VS, fragmentShader: CONE_FS, uniforms: { strength: { value: 0.16 }, time }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, fx.cones.length);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    fx.cones.forEach((k, i) => {
      m4.makeScale(k.r, k.h, k.r).setPosition(k.x, k.y - k.h / 2, k.z);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, c.setHex(k.color).multiplyScalar(k.power ?? 1));
    });
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    mesh.userData.noShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
    group.userData.cones = mat;
  }
  // Shafts of daylight: long soft columns from the glazing down along the sun.
  if (fx.shafts?.length) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    geo.translate(0, -0.5, 0); // hang from the top
    const mat = new THREE.ShaderMaterial({ vertexShader: CONE_VS.replace('vH = position.y + 0.5;', 'vH = position.y + 1.0;'), fragmentShader: CONE_FS, uniforms: { strength: { value: 0.07 }, time }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, fx.shafts.length);
    const m4 = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0), d = new THREE.Vector3(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    fx.shafts.forEach((k, i) => {
      d.set(...k.dir).normalize();
      q.setFromUnitVectors(down, d);
      m4.compose(p.set(k.x, k.y, k.z), q, sc.set(k.w, k.len, k.d ?? k.w));
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, c.setHex(k.color).multiplyScalar(k.power ?? 1));
    });
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    mesh.userData.noShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
  }
  // Dust: points inside the cones and the shafts.
  const spots = [...fx.cones, ...(fx.shafts ?? []).map((k) => ({ x: k.x + k.dir[0] * k.len * 0.5, y: k.y + k.dir[1] * k.len * 0.5 + k.len * 0.45, z: k.z + k.dir[2] * k.len * 0.5, h: k.len * 0.9, r: k.w * 0.9, color: k.color }))];
  if (spots.length && motes) {
    const r = rng(77);
    const pos = new Float32Array(motes * 3), seed = new Float32Array(motes * 4), tint = new Float32Array(motes * 3), c = new THREE.Color();
    for (let i = 0; i < motes; i++) {
      const k = spots[Math.floor(r() * spots.length)];
      const t = 0.1 + r() * 0.85, rad = Math.sqrt(r()) * (0.15 + 0.85 * t) * k.r * 0.8, a = r() * Math.PI * 2;
      pos.set([k.x + Math.cos(a) * rad, k.y - t * k.h, k.z + Math.sin(a) * rad], i * 3);
      seed.set([r(), r(), r(), r()], i * 4);
      c.setHex(k.color).multiplyScalar(0.22 * (1 - t * 0.6));
      tint.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    const mat = new THREE.ShaderMaterial({ vertexShader: MOTE_VS, fragmentShader: MOTE_FS, uniforms: { time, scale: { value: 30 * Math.min(2, devicePixelRatio) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    group.add(pts);
    disposables.push(geo, mat);
  }
  // Steam: 20 puffs per vent on a loop.
  if (fx.vents.length) {
    const N = 20, n = fx.vents.length * N;
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('uv', base.attributes.uv);
    const vent = new Float32Array(n * 3), dir = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    const r = rng(99);
    fx.vents.forEach((v, j) => {
      const ph = r();
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        vent.set([v.x, v.y, v.z], k * 3);
        dir.set([v.dx + (r() - 0.5) * 0.3, v.dy + (r() - 0.5) * 0.2, v.dz + (r() - 0.5) * 0.3], k * 3);
        seed.set([r(), i / N + r() * 0.05, ph, r()], k * 4);
      }
    });
    geo.setAttribute('vent', new THREE.InstancedBufferAttribute(vent, 3));
    geo.setAttribute('dir', new THREE.InstancedBufferAttribute(dir, 3));
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = n;
    const puff = puffTex();
    const mat = new THREE.ShaderMaterial({
      vertexShader: STEAM_VS, fragmentShader: STEAM_FS, transparent: true, depthWrite: false,
      uniforms: { time, puff: { value: puff }, colour: { value: new THREE.Color(0x9aa2aa) }, strength: { value: 0.95 } },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.userData.noShadow = true;
    group.add(mesh);
    disposables.push(geo, base, mat, puff);
  }
  return {
    group,
    update(t) { time.value = t; },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
