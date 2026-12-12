// Fire and air at the bench: flames of the right colour, a taper and a splint that glows, relights
// or pops, flashes, smoke and coloured fumes, and electric sparks. Pooled: a few flame quads, one
// instanced mesh of smoke puffs, two spark ribbons and one point light shared by them all, so a
// flash lights the room without adding lights (and so without recompiling shaders mid-play).
import * as THREE from 'three';
import { ORDER, wood } from './glass.js';
import { glowTex, rng } from '../paint.js';

// What each flame looks like: core and body colours (linear, may exceed 1 for the bloom), height (m),
// how much light it throws, and how visible it is. Hydrogen's flame is nearly invisible by day.
export const FLAMES = {
  taper: { core: [0.25, 0.4, 1.6], body: [3.2, 1.5, 0.45], h: 0.032, w: 0.36, light: 0.9, alpha: 1 },
  flare: { core: [0.6, 0.7, 2.2], body: [6.0, 3.6, 1.4], h: 0.06, w: 0.42, light: 3.2, alpha: 1 },
  hydrogen: { core: [0.3, 0.5, 1.4], body: [0.55, 0.75, 1.5], h: 0.034, w: 0.4, light: 0.08, alpha: 0.28 },
  sulfur: { core: [0.2, 0.3, 2.0], body: [0.5, 0.6, 2.6], h: 0.03, w: 0.5, light: 0.4, alpha: 0.75 },
  smoky: { core: [0.6, 0.3, 0.2], body: [2.4, 0.9, 0.25], h: 0.05, w: 0.45, light: 0.6, alpha: 0.85 },
  coloured: { core: [0.4, 0.4, 1.4], body: [3, 3, 3], h: 0.04, w: 0.4, light: 1.4, alpha: 1 },
};

const FLAME_VS = `uniform float uH, uW, uTime, uSeed; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
    float sway = sin(uTime * 7.0 + uSeed) * 0.04 + sin(uTime * 13.0 + uSeed * 2.0) * 0.02;
    vec3 p = c + right * (position.x * uW * uH) + vec3(0.0, 1.0, 0.0) * (position.y * uH) + right * sway * position.y * position.y * uH;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FLAME_FS = `uniform vec3 uCore, uBody; uniform float uTime, uSeed, uAlpha, uLife; varying vec2 vUv;
  float hashF(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noiseF(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hashF(i), hashF(i + vec2(1, 0)), f.x), mix(hashF(i + vec2(0, 1)), hashF(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 q = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float n = noiseF(vec2(q.x * 3.0, q.y * 4.0 - uTime * 6.0 + uSeed)) * 0.5 + noiseF(vec2(q.x * 7.0, q.y * 9.0 - uTime * 11.0)) * 0.25;
    // A teardrop: widest a third of the way up, pointed at the top.
    float w = sin(clamp(q.y, 0.0, 1.0) * 3.14159 * 0.85 + 0.25) * (1.0 - q.y * 0.55) * mix(0.7, 1.0, n);
    float d = abs(q.x) / max(w, 0.001);
    float body = smoothstep(1.0, 0.35, d) * smoothstep(1.0, 0.55 + n * 0.25, q.y) * smoothstep(0.0, 0.08, q.y);
    float core = smoothstep(0.55, 0.0, d) * smoothstep(0.42, 0.05, q.y) * smoothstep(0.0, 0.05, q.y);
    vec3 col = uBody * body * (0.6 + 0.4 * q.y) + uCore * core;
    float a = clamp((body + core * 0.6) * uAlpha * uLife, 0.0, 1.0);
    gl_FragColor = vec4(col * a, a);
  }`;

const SMOKE_VS = `attribute vec3 aCol; attribute vec4 aP; varying vec2 vUv; varying vec3 vCol; varying float vA;
  void main() {
    vUv = uv; vCol = aCol; vA = aP.y;
    vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float a = aP.z;
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aP.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(c + right * q.x + up * q.y, 1.0);
  }`;
const SMOKE_FS = `uniform sampler2D uPuff; varying vec2 vUv; varying vec3 vCol; varying float vA;
  void main() { float a = texture2D(uPuff, vUv).r * vA; gl_FragColor = vec4(vCol * a, a); }`;

const SPARK_FS = `uniform vec3 uCol; uniform float uA; varying vec2 vUv;
  void main() { float e = 1.0 - abs(vUv.y * 2.0 - 1.0); float a = pow(e, 2.0) * uA; gl_FragColor = vec4(uCol * (0.4 + 2.2 * pow(e, 6.0)) * a, a); }`;
const SPARK_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  const r = rng(77);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = r() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 10 + r() * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,255,255,${0.1 + r() * 0.12})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const fade = g.createRadialGradient(64, 64, 26, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * createAir(parent) -> {
 *   flame(kind, at, {colour}) -> handle {set(kind), move(at), out(), life},
 *   flash(at, size), smoke(at, {colour, n, rise, spread, life, size, density}), spark(a, b, {seconds, colour, branch}),
 *   light (the shared PointLight), update(dt, t, camera), dispose() }.
 * Positions are in the parent's space.
 */
export function createAir(parent) {
  const group = new THREE.Group();
  group.name = 'lab-air';
  parent.add(group);
  const light = new THREE.PointLight(0xffb060, 0, 3.5, 2);
  light.castShadow = false;
  group.add(light);
  let lightWant = 0, lightColour = new THREE.Color(0xffb060);

  // ── Flames (a pool of four).
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const u = { uCore: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector3() }, uH: { value: 0.03 }, uW: { value: 0.36 }, uTime: { value: 0 }, uSeed: { value: i * 3.7 }, uAlpha: { value: 1 }, uLife: { value: 0 } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: FLAME_VS, fragmentShader: FLAME_FS, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.renderOrder = ORDER.air; m.frustumCulled = false; m.visible = false; m.userData.noShadow = true;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glow.renderOrder = ORDER.air; glow.visible = false;
    group.add(m, glow);
    flames.push({ mesh: m, glow, u, kind: null, life: 0, want: 0, at: new THREE.Vector3(), def: null });
  }
  const applyKind = (f, kind, colour) => {
    const d = { ...(FLAMES[kind] ?? FLAMES.taper) };
    if (kind === 'coloured' && colour) {
      const c = new THREE.Color(colour);
      d.body = [c.r * 4.5, c.g * 4.5, c.b * 4.5];
    }
    f.def = d; f.kind = kind;
    f.u.uCore.value.set(...d.core); f.u.uBody.value.set(...d.body); f.u.uW.value = d.w; f.u.uAlpha.value = d.alpha;
    const b = new THREE.Vector3(...d.body).normalize();
    f.glow.material.color.setRGB(b.x, b.y, b.z);
  };
  function flame(kind, at, { colour = null } = {}) {
    const f = flames.find(x => x.want === 0 && x.life <= 0.01) ?? flames[0];
    applyKind(f, kind, colour);
    f.at.copy(at); f.want = 1; f.life = Math.max(f.life, 0.05);
    const h = {
      set(k, c) { applyKind(f, k, c); return h; },
      move(p) { f.at.copy(p); return h; },
      out() { f.want = 0; return h; },
      get life() { return f.life; },
      get kind() { return f.kind; },
    };
    return h;
  }

  // ── Flashes.
  const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff0d0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  flashSprite.renderOrder = ORDER.air; flashSprite.visible = false;
  group.add(flashSprite);
  let flashT = 0, flashDur = 0, flashSize = 0.2;
  function flash(at, size = 0.25, colour = 0xfff0d0) {
    flashSprite.position.copy(at); flashSprite.material.color.set(colour);
    light.position.copy(at).add(_lift);
    flashT = 0; flashDur = 0.3 + size * 0.8; flashSize = size; flashSprite.visible = true;
    lightColour.set(colour);
  }

  // ── Smoke, mist and fumes: one instanced mesh of puffs.
  const NS = 220;
  const sGeo = new THREE.PlaneGeometry(1, 1);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(NS * 3), 3), aP = new THREE.InstancedBufferAttribute(new Float32Array(NS * 4), 4);
  sGeo.setAttribute('aCol', aCol); sGeo.setAttribute('aP', aP);
  const puffTex = puffTexture();
  const sMat = new THREE.ShaderMaterial({ vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, uniforms: { uPuff: { value: puffTex } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const smokeMesh = new THREE.InstancedMesh(sGeo, sMat, NS);
  smokeMesh.renderOrder = ORDER.air; smokeMesh.frustumCulled = false; smokeMesh.count = 0; smokeMesh.userData.noShadow = true;
  group.add(smokeMesh);
  const puffs = [];
  function smoke(at, { colour = 0xd8d8d8, n = 12, rise = 0.12, spread = 0.01, life = 2.5, size = 0.03, grow = 3, density = 0.5, drift = null, shade = 0.55 } = {}) {
    const c = new THREE.Color(colour).multiplyScalar(shade);
    for (let i = 0; i < n && puffs.length < NS; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * spread;
      puffs.push({
        x: at.x + Math.cos(a) * d, y: at.y + Math.random() * spread, z: at.z + Math.sin(a) * d,
        vx: (Math.random() - 0.5) * 0.02 + (drift?.x ?? 0), vy: rise * (0.6 + Math.random() * 0.8), vz: (Math.random() - 0.5) * 0.02 + (drift?.z ?? 0),
        t: -Math.random() * (life * 0.3), life: life * (0.7 + Math.random() * 0.6), s: size * (0.7 + Math.random() * 0.6), grow, rot: Math.random() * 6, vr: (Math.random() - 0.5), c, density,
      });
    }
  }

  // ── Sparks: two ribbons rebuilt each flicker.
  const sparks = [];
  for (let i = 0; i < 2; i++) {
    const N = 28;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const uv = new Float32Array(N * 2 * 2);
    for (let k = 0; k < N; k++) { uv[k * 4] = k / (N - 1); uv[k * 4 + 1] = 0; uv[k * 4 + 2] = k / (N - 1); uv[k * 4 + 3] = 1; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const idx = [];
    for (let k = 0; k < N - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const u = { uCol: { value: new THREE.Color(1.4, 1.5, 2.4) }, uA: { value: 0 } };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SPARK_VS, fragmentShader: SPARK_FS, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    mesh.renderOrder = ORDER.air; mesh.frustumCulled = false; mesh.visible = false;
    group.add(mesh);
    sparks.push({ mesh, u, N, a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, dur: 0, next: 0, width: 0.0016, bend: 0.25 });
  }
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _side = new THREE.Vector3();
  // The shared light sits a little above and in front of a flame, so the glass right beside it is not burnt out.
  const _lift = new THREE.Vector3(0, 0.07, 0.06);
  function jag(s, camera) {
    const p = s.mesh.geometry.attributes.position;
    const len = s.a.distanceTo(s.b);
    _side.subVectors(s.b, s.a).normalize();
    let off = 0, offz = 0;
    for (let k = 0; k < s.N; k++) {
      const u = k / (s.N - 1);
      const env = Math.sin(u * Math.PI);
      off += (Math.random() - 0.5) * len * 0.09; offz += (Math.random() - 0.5) * len * 0.09;
      off *= 0.86; offz *= 0.86;
      _v.lerpVectors(s.a, s.b, u);
      _v.x += off * env * s.bend * 4; _v.y += offz * env * s.bend * 4; _v.z += (off - offz) * env * s.bend * 2;
      // Widen across the view.
      camera.getWorldDirection(_c);
      _w.crossVectors(_side, _c).normalize().multiplyScalar(s.width * (0.6 + 0.4 * env));
      p.setXYZ(k * 2, _v.x + _w.x, _v.y + _w.y, _v.z + _w.z);
      p.setXYZ(k * 2 + 1, _v.x - _w.x, _v.y - _w.y, _v.z - _w.z);
    }
    p.needsUpdate = true;
    s.mesh.geometry.computeBoundingSphere();
  }
  function spark(a, b, { seconds = 0.35, colour = null, width = 0.0016, bend = 0.25, index = null } = {}) {
    const s = index != null ? sparks[index] : (sparks.find(x => x.t >= x.dur) ?? sparks[0]);
    s.a.copy(a); s.b.copy(b); s.t = 0; s.dur = seconds; s.next = 0; s.width = width; s.bend = bend;
    s.u.uCol.value.copy(colour ?? new THREE.Color(1.6, 1.7, 2.8));
    s.mesh.visible = true;
    light.position.lerpVectors(a, b, 0.5); lightColour.setRGB(0.7, 0.8, 1); lightWant = Math.max(lightWant, 2.5 * (width / 0.0016));
  }

  const m4 = new THREE.Matrix4();
  return {
    group, light, flame, flash, smoke, spark,
    /** Light from the furnace or a lamp, added to the shared light this frame. */
    glowAt(at, power, colour) { light.position.copy(at); lightColour.set(colour); lightWant = Math.max(lightWant, power); },
    update(dt, t, camera) {
      dt = Math.min(dt, 0.05);
      let lit = 0;
      for (const f of flames) {
        f.life += ((f.want ? 1 : 0) - f.life) * Math.min(1, dt * (f.want ? 6 : 3));
        const on = f.life > 0.01;
        f.mesh.visible = on; f.glow.visible = on && f.def.light > 0.2;
        if (!on) continue;
        f.mesh.position.copy(f.at); f.glow.position.copy(f.at).y += f.def.h * 0.45;
        const flick = 0.92 + Math.sin(t * 17 + f.u.uSeed.value) * 0.05 + Math.sin(t * 31) * 0.03;
        f.u.uH.value = f.def.h * (0.4 + 0.6 * f.life) * flick; f.u.uTime.value = t; f.u.uLife.value = Math.min(1, f.life * 1.5);
        f.glow.scale.setScalar(f.def.h * 4 * f.life);
        f.glow.material.opacity = 0.35 * f.life * f.def.light / 3;
        const p = f.def.light * f.life * flick * 0.4;
        if (p > lit) { lit = p; light.position.copy(f.at).add(_lift); lightColour.setRGB(...f.def.body).multiplyScalar(1 / Math.max(...f.def.body)); }
      }
      if (flashSprite.visible) {
        flashT += dt;
        const k = flashT / flashDur;
        const e = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.85) ** 2;
        flashSprite.scale.setScalar(flashSize * (0.7 + k * 0.9) * 3.2);
        flashSprite.material.opacity = e;
        lit = Math.max(lit, e * 10 * flashSize * 4);
        if (k >= 1) flashSprite.visible = false;
      }
      // Smoke.
      let n = 0;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.t += dt;
        if (p.t > p.life) { puffs[i] = puffs[puffs.length - 1]; puffs.pop(); continue; }
        if (p.t < 0) continue;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * 0.25; p.vx += Math.sin(t * 0.7 + p.rot) * dt * 0.004; p.rot += p.vr * dt;
        const k = p.t / p.life;
        const a = Math.min(1, p.t / 0.25) * (1 - k) ** 1.4 * p.density;
        m4.makeTranslation(p.x, p.y, p.z);
        smokeMesh.setMatrixAt(n, m4);
        aCol.setXYZ(n, p.c.r, p.c.g, p.c.b);
        aP.setXYZW(n, p.s * (1 + k * p.grow), a, p.rot, 0);
        n++;
      }
      smokeMesh.count = n;
      smokeMesh.instanceMatrix.needsUpdate = true; aCol.needsUpdate = true; aP.needsUpdate = true;
      // Sparks.
      for (const s of sparks) {
        if (s.t >= s.dur) { s.mesh.visible = false; continue; }
        s.t += dt; s.next -= dt;
        if (s.next <= 0 && camera) { jag(s, camera); s.next = 0.045; }
        s.u.uA.value = Math.max(0, 1 - s.t / s.dur) * (0.7 + Math.random() * 0.3);
        lit = Math.max(lit, 2.4 * s.u.uA.value * (s.width / 0.0016));
      }
      lightWant = Math.max(lit, lightWant * Math.exp(-dt * 10));
      light.intensity += (lightWant - light.intensity) * Math.min(1, dt * 30);
      light.color.copy(lightColour);
      lightWant = 0;
    },
    dispose() {
      quad.dispose();
      for (const f of flames) { f.mesh.material.dispose(); f.glow.material.map.dispose(); f.glow.material.dispose(); }
      flashSprite.material.map.dispose(); flashSprite.material.dispose();
      sGeo.dispose(); sMat.dispose(); puffTex.dispose(); smokeMesh.dispose();
      for (const s of sparks) { s.mesh.geometry.dispose(); s.mesh.material.dispose(); }
      parent.remove(group);
    },
  };
}

/** A taper or a wooden splint: a thin stick with an ember at its tip. {group, tip (local), setEmber(0..1), dispose()}. */
export function createSplint({ length = 0.2, taper = false } = {}) {
  const group = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(taper ? 0.0018 : 0.0024, taper ? 0.0022 : 0.0026, length, 6), taper ? new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.7 }) : wood());
  stick.position.y = -length / 2;
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a1008, roughness: 0.9, emissive: 0xff5a10, emissiveIntensity: 0 }));
  ember.position.y = 0.001;
  const char = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0026, 0.012, 6), new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 1 }));
  char.position.y = -0.006;
  group.add(stick, ember, char);
  group.visible = false;
  return {
    group, tip: new THREE.Vector3(0, 0.002, 0),
    setEmber(k) { ember.material.emissiveIntensity = k * 6; },
    dispose() { stick.geometry.dispose(); if (taper) stick.material.dispose(); ember.geometry.dispose(); ember.material.dispose(); char.geometry.dispose(); char.material.dispose(); },
  };
}
