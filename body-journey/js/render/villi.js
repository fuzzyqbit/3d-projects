// Villi: the finger-shaped bumps that carpet the small intestine, as one shader and one geometry, instanced.
//   - they sway (a bend that grows toward the tip, set from where each one stands, so the whole forest ripples out of step),
//   - the skin is clear: you see a glow through it, a loop of capillary (red beads that travel up) with a cream lacteal in the middle,
//   - edge-on they glow pale gold, face-on they are rosy; fog into the wine-dark distance.
// Everything is computed on the graphics chip from the instance matrices, so a few thousand villi cost one draw call per chunk and no CPU
// work per frame. A carpet is cut into chunks along the tube so the ones behind the ship are skipped by frustum culling.
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute vec3 color;
  #ifdef USE_GLOW
    attribute float aGlow;
  #endif
  uniform float uTime, uSway;
  varying vec3 vN, vWorld, vColor, vLocal;
  varying float vGlow, vPh;
  void main() {
    vec3 p = position;
    float h = clamp(p.y, 0.0, 1.3);
    float ph = instanceMatrix[3].x * 0.61 + instanceMatrix[3].y * 0.53 + instanceMatrix[3].z * 0.47;
    float sw = uSway * h * h;
    p.x += sin(uTime * 1.25 + ph) * sw + sin(uTime * 2.3 + ph * 1.7) * sw * 0.22;
    p.z += cos(uTime * 1.05 + ph * 1.3) * sw;
    mat4 im = modelMatrix * instanceMatrix;
    vec4 wp = im * vec4(p, 1.0);
    vN = normalize(mat3(im) * normal);
    vWorld = wp.xyz;
    vLocal = position;
    vColor = color;
    #ifdef USE_INSTANCING_COLOR
      vColor *= instanceColor;
    #endif
    vPh = fract(ph * 0.37);
    #ifdef USE_GLOW
      vGlow = aGlow;
    #else
      vGlow = 0.0;
    #endif
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  uniform float uTime, uPulse, uFogDen, uCore, uRim;
  uniform vec3 uFogCol, uRimCol, uCoreCol, uLacCol;
  varying vec3 vN, vWorld, vColor, vLocal;
  varying float vGlow, vPh;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 2.4);
    float atten = 1.0 / (1.0 + 0.022 * dist * dist);

    // skin: fine cell pattern, a little darker toward the foot
    float az = atan(vLocal.z, vLocal.x);
    float cells = 0.5 + 0.5 * sin(vLocal.y * 52.0) * sin(az * 8.0 + vLocal.y * 6.0);
    vec3 base = vColor * (0.86 + 0.2 * cells) * (0.72 + 0.4 * smoothstep(0.0, 0.5, vLocal.y));
    vec3 col = base * (0.14 + 0.7 * nv * atten);
    col += vec3(1.0, 0.9, 0.82) * pow(nv, 36.0) * 0.4 * atten;

    // the glow seen through the skin: a capillary loop whose red beads climb, and a cream lacteal up the middle
    float body = smoothstep(0.05, 0.3, vLocal.y) * (1.0 - smoothstep(0.92, 1.14, vLocal.y));
    float core = pow(nv, 2.0) * body;
    float beads = pow(0.5 + 0.5 * sin(vLocal.y * 17.0 - uTime * 3.1 + vPh * 6.283), 3.0);
    float strand = 0.55 + 0.45 * sin(az * 2.0 + vLocal.y * 5.0 + vPh * 6.283);
    float lift = (1.0 + vGlow * 1.1) * (0.85 + 0.3 * uPulse);
    col += uCoreCol * core * (0.6 + 1.3 * beads * strand) * uCore * lift;
    col += uLacCol * smoothstep(0.9, 1.0, nv) * body * (0.14 + 0.08 * beads) * uCore * lift;
    col += uCoreCol * vGlow * 0.22 * body * (0.4 + 0.6 * fres);

    // the pale tip and the edge glow
    col += uRimCol * smoothstep(0.78, 1.16, vLocal.y) * 0.14 * (0.5 + 0.5 * nv);
    col += uRimCol * fres * uRim * (0.85 + 0.25 * uPulse);

    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFogCol, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** style: fog (hex), fogDen, rim, core (the capillary's colour), lac (the lacteal's), coreK, rimK, sway, glow (true: reads an instanced aGlow). */
export function createVilliMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    defines: style.glow ? { USE_GLOW: 1 } : {},
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uWaveC: { value: -9 }, // the last is unused; the world view sets it on every tissue material
      uSway: { value: style.sway ?? 0.13 },
      uFogDen: { value: style.fogDen ?? 0.04 }, uFogCol: { value: c(style.fog, 0x2a0626) },
      uRimCol: { value: c(style.rim, 0xffc9a8) }, uRim: { value: style.rimK ?? 0.5 },
      uCoreCol: { value: c(style.core, 0xff3a4a) }, uLacCol: { value: c(style.lac, 0xfff0c0) }, uCore: { value: style.coreK ?? 1 },
    },
  });
  mat.userData.tissue = true;
  return mat;
}

/** One villus: a lathe with a gently swollen middle and a rounded tip, about 1.2 tall and 0.5 wide. Vertex colour runs foot to tip. */
export function villusGeometry(segs = 8, foot = [0.3, 0.04, 0.16], tip = [0.78, 0.26, 0.34]) {
  const prof = [[0.001, 0], [0.31, 0], [0.25, 0.25], [0.225, 0.62], [0.245, 0.88], [0.17, 1.06], [0.06, 1.17], [0.001, 1.19]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, Math.max(0, pos.getY(i) / 1.1)), e = k * k * (3 - 2 * k);
    for (let a = 0; a < 3; a++) col[i * 3 + a] = foot[a] + (tip[a] - foot[a]) * e;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

/**
 * Stand `spots` [{pos, n (the way the villus points), scale, spin, tilt, colour:[r,g,b]}] up as instanced villi, in `chunks` meshes in the given order
 * (so chunks cover stretches of tube and frustum culling drops the far ones). Returns the meshes. `glow` adds an instanced aGlow (read by the shader).
 */
export function instanceVilli(geometry, material, spots, { chunks = 1, glow = false } = {}) {
  const meshes = [], per = Math.ceil(spots.length / chunks);
  for (let c = 0; c < chunks; c++) {
    const part = spots.slice(c * per, (c + 1) * per);
    if (!part.length) continue;
    const geo = glow || chunks > 1 ? geometry.clone() : geometry;
    const mesh = new THREE.InstancedMesh(geo, material, part.length);
    part.forEach((s, i) => {
      _n.set(s.n[0], s.n[1], s.n[2]).normalize();
      _q.setFromUnitVectors(Y, _n);
      _q2.setFromAxisAngle(Y, s.spin ?? 0); _q.multiply(_q2);
      if (s.tilt) { _q2.setFromAxisAngle(_p.set(Math.cos(s.spin ?? 0), 0, Math.sin(s.spin ?? 0)), s.tilt); _q.multiply(_q2); }
      const sc = Array.isArray(s.scale) ? s.scale : [s.scale ?? 1, s.scale ?? 1, s.scale ?? 1];
      _p.set(s.pos[0], s.pos[1], s.pos[2]); _s.set(sc[0], sc[1], sc[2]);
      _m.compose(_p, _q, _s);
      mesh.setMatrixAt(i, _m);
      _c.setRGB(...(s.colour ?? [1, 1, 1]));
      mesh.setColorAt(i, _c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (glow) mesh.geometry.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(part.length), 1));
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 0.6; // the sway
    mesh.frustumCulled = true;
    meshes.push(mesh);
  }
  return meshes;
}
