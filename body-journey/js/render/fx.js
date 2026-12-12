// Flat effects drawn on the acid: shock rings (a slam, the boss's smash), the boss's warning circle that fills up before it lands,
// a soft glow under the white cell and the lock-on mark under the germ it is aiming at. A handful of quads sharing one shader
// (additive, drawn only while on), plus a pool of glowing points for sparks and droplets.
import * as THREE from 'three';
import { createParticles } from './particles.js';

const VERT = /* glsl */ `
  varying vec2 vP;
  void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
  uniform float uMode, uAge, uAlpha, uTime;
  uniform vec3 uColor;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    if (r > 1.0) discard;
    float a = 0.0;
    if (uMode < 0.5) {                       // shock ring: a bright front running out, a flash inside it
      float w = 0.05 + 0.1 * (1.0 - uAge);
      a = exp(-pow((r - uAge) / w, 2.0)) * (1.0 - uAge) * 1.2;
      a += (1.0 - r) * pow(1.0 - uAge, 3.0) * 0.55;
    } else if (uMode < 1.5) {                // warning circle: a pulsing disc, a hot rim, and a fill that grows to the rim at impact
      float ang = atan(vP.y, vP.x);
      float stripes = 0.5 + 0.5 * sin(ang * 8.0 + uTime * 3.0 + r * 6.0);
      a = 0.1 + 0.05 * sin(uTime * 14.0) + 0.06 * stripes;
      a += smoothstep(0.9, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r)) * (0.8 + 0.3 * sin(uTime * 18.0));
      a += (1.0 - smoothstep(uAge - 0.03, uAge, r)) * (0.18 + 0.4 * uAge);
    } else if (uMode < 2.5) {                // soft glow under the cell
      a = pow(1.0 - r, 2.2) * uAlpha;
    } else if (uMode > 3.5) {                // poison cloud: while it warms up, only a hatched ring that fills; then a drifting purple-green mist
      float ang = atan(vP.y, vP.x);
      if (uAge < 0.999) {
        a = smoothstep(0.88, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)) * (0.6 + 0.3 * sin(uTime * 16.0)) + 0.07 * (0.5 + 0.5 * sin(ang * 10.0 + r * 8.0));
        a += (1.0 - smoothstep(uAge - 0.03, uAge, r)) * 0.16;
      } else {
        float sw = 0.5 + 0.25 * sin(ang * 3.0 + uTime * 1.3 + r * 7.0) + 0.2 * sin(ang * 5.0 - uTime * 0.9 + r * 4.0);
        a = pow(1.0 - r, 1.1) * (0.35 + 0.35 * sw) * uAlpha;
        a += smoothstep(0.86, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r)) * 0.45 * uAlpha;
      }
    } else {                                 // lock-on mark: a ring with four ticks that turn
      float ang = atan(vP.y, vP.x) + uTime * 1.6;
      float ring = exp(-pow((r - 0.78) / 0.05, 2.0));
      float ticks = smoothstep(0.8, 1.0, 0.5 + 0.5 * cos(ang * 4.0)) * smoothstep(0.55, 0.62, r) * (1.0 - smoothstep(0.92, 1.0, r));
      a = (ring * 0.7 + ticks * 0.9) * (0.75 + 0.25 * sin(uTime * 7.0));
    }
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }`;

const TONES = { boss: 0xff1a0a, toxin: 0x7aff2a, pounce: 0xff9a2a, cloud: 0xc86aff };

export function createFx({ shocks = 4 } = {}) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
  const make = (mode, color) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMode: { value: mode }, uAge: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = 5; mesh.visible = false; mesh.frustumCulled = false; mesh.position.y = 0.06;
    group.add(mesh);
    return { mesh, m };
  };
  const rings = Array.from({ length: shocks }, () => ({ ...make(0, 0xffffff), age: 2, dur: 1 }));
  const warn = make(1, 0xff1a0a), glow = make(2, 0x9fe8ff), reticle = make(3, 0xfff2a0);
  const extraWarn = Array.from({ length: 7 }, () => make(1, 0x7aff2a)); // more circles: toxin lobs (green), pounces, a boss's second ring
  const cloudPool = Array.from({ length: 6 }, () => make(4, 0xb070ff));  // lingering poison clouds
  glow.mesh.position.y = 0.04;
  const sparks = createParticles(260, { additive: true, soft: 1.6, maxPx: 80, drag: 1.6, gravity: 2.2, alpha: (k) => Math.min(1, k * 1.6), color: (k, o) => { o[0] = 1; o[1] = 0.7 + 0.3 * k; o[2] = 0.45 + 0.4 * k; } });
  group.add(sparks.points);
  let time = 0, next = 0;
  return {
    group, sparks,
    /** An expanding ring on the acid at (x, z) reaching `radius`, in `color`, over `dur` seconds. */
    shock(x, z, radius, color = 0xffffff, dur = 0.6) {
      const r = rings[next]; next = (next + 1) % rings.length;
      r.age = 0; r.dur = dur; r.mesh.position.x = x; r.mesh.position.z = z; r.mesh.scale.setScalar(radius);
      r.m.uniforms.uColor.value.set(color); r.mesh.visible = true;
    },
    /** The boss's warning circle: at (x, z), radius, `progress` 0..1 (it lands at 1). null hides it. */
    warning(x, z, radius, progress) {
      if (x == null) { warn.mesh.visible = false; return; }
      warn.mesh.visible = true; warn.mesh.position.x = x; warn.mesh.position.z = z; warn.mesh.scale.setScalar(radius); warn.m.uniforms.uAge.value = progress;
    },
    /**
     * Every warning circle at once: a list of {x, z, radius, progress, tone: 'boss' | 'toxin'}; the first boss one uses the red circle, the rest
     * take a spare each (up to three). Circles not in the list are hidden. Replaces warning() when a fight has several at a time.
     */
    warnings(list) {
      let used = 0, bossDone = false;
      for (const w of list) {
        const slot = (w.tone === 'boss' || !w.tone) && !bossDone ? (bossDone = true, warn) : extraWarn[used++];
        if (!slot) continue;
        slot.m.uniforms.uColor.value.set(TONES[w.tone] ?? 0xff1a0a);
        slot.mesh.visible = true; slot.mesh.position.x = w.x; slot.mesh.position.z = w.z; slot.mesh.scale.setScalar(w.radius); slot.m.uniforms.uAge.value = Math.min(1, Math.max(0, w.progress));
      }
      if (!bossDone) warn.mesh.visible = false;
      for (let i = used; i < extraWarn.length; i++) extraWarn[i].mesh.visible = false;
    },
    /**
     * The lingering poison clouds: a list of {x, z, radius, state: 'warm' | 'on', progress (warm-up, 0..1), fade (1 fresh down to 0 as it ends)}.
     * While warming up a cloud is only a ring that fills; once on it is a swirling mist.
     */
    clouds(list) {
      let i = 0;
      for (const c of list) {
        const slot = cloudPool[i++]; if (!slot) break;
        slot.mesh.visible = true; slot.mesh.position.x = c.x; slot.mesh.position.z = c.z; slot.mesh.scale.setScalar(c.radius);
        slot.m.uniforms.uAge.value = c.state === 'warm' ? Math.min(0.99, Math.max(0, c.progress)) : 1;
        slot.m.uniforms.uAlpha.value = c.fade ?? 1;
      }
      for (; i < cloudPool.length; i++) cloudPool[i].mesh.visible = false;
    },
    /** The soft glow under the cell. */
    glow(x, z, radius, alpha = 0.7, color = 0x9fe8ff) {
      glow.mesh.visible = true; glow.mesh.position.x = x; glow.mesh.position.z = z; glow.mesh.scale.setScalar(radius);
      glow.m.uniforms.uAlpha.value = alpha; glow.m.uniforms.uColor.value.set(color);
    },
    /** The lock-on mark under a germ (null hides it). */
    lock(x, z, radius) {
      if (x == null) { reticle.mesh.visible = false; return; }
      reticle.mesh.visible = true; reticle.mesh.position.x = x; reticle.mesh.position.z = z; reticle.mesh.scale.setScalar(radius);
    },
    /** `n` sparks flying out from (x, y, z), speed about `speed`, tinted rgb. */
    puff(x, y, z, n, speed = 2, rgb = [1, 1, 1], size = 0.2, life = 0.5, up = 1.5) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, s = speed * (0.35 + Math.random() * 0.8);
        sparks.emit(x, y, z, Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), rgb, 0.05);
      }
    },
    update(dt, t) {
      time = t;
      for (const m of [warn.m, glow.m, reticle.m, ...extraWarn.map((o) => o.m), ...cloudPool.map((o) => o.m)]) m.uniforms.uTime.value = t;
      for (const r of rings) {
        if (r.age >= 1) continue;
        r.age += dt / r.dur;
        if (r.age >= 1) r.mesh.visible = false; else r.m.uniforms.uAge.value = r.age;
      }
      sparks.update(dt);
    },
    clear() { sparks.clear(); for (const r of rings) { r.age = 2; r.mesh.visible = false; } warn.mesh.visible = false; reticle.mesh.visible = false; extraWarn.forEach((o) => { o.mesh.visible = false; }); cloudPool.forEach((o) => { o.mesh.visible = false; }); },
    dispose() {
      geo.dispose();
      for (const o of [...rings, warn, glow, reticle, ...extraWarn, ...cloudPool]) o.m.dispose();
      sparks.points.geometry.dispose(); sparks.points.material.dispose();
      group.removeFromParent();
    },
  };
}
