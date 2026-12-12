// Bubbles: one pool for the whole bench, drawn as a single instanced mesh. Each emitter is a place
// gas comes off (the surface of the zinc, a wire, the end of the delivery pipe under the jar) with a
// rate; bubbles rise, wobble and swell a little as the water above them gets shallower, gather for
// a moment as froth at the surface, and burst. A bubble is a thin shell of glassy light: clear in
// the middle, bright at its rim, as gas in water looks.
import * as THREE from 'three';
import { ORDER } from './glass.js';

const UP = 0.16; // m/s: about the rising speed of a 1–2 mm bubble in water

/**
 * createBubbles({max}) -> {mesh, emitter(def) -> handle, burst(def, n), update(dt, t), clear(), dispose()}.
 * def: {at: Vector3 | () => Vector3 (where they start), spread (m), top: number | () => number (the
 * surface's height), rate (bubbles a second), size: [min, max] (m), within: (y) => radius (keeps
 * them inside the glass, about centre cx, cz), cx, cz, froth (seconds at the surface)}.
 * handle: {rate, def, stop()}.
 */
export function createBubbles({ max = 600 } = {}) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  // Gas in water: a silvery rim (light caught at the edge) and a bright point where it reflects the room.
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color(1.0, 0.97, 0.9) } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uTint; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float f = 1.0 - abs(dot(n, v));
        float rim = pow(f, 2.0);
        float spec = pow(max(dot(reflect(-v, n), normalize(vec3(0.35, 0.8, 0.45))), 0.0), 30.0);
        float a = clamp(rim * 0.7 + spec, 0.0, 1.0);
        gl_FragColor = vec4(uTint * (rim * 0.7 + spec * 2.0), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.renderOrder = ORDER.inside;
  mesh.frustumCulled = false;
  mesh.userData.noShadow = true;
  mesh.count = 0;
  const pool = [];
  const emitters = new Set();
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const value = (x) => (typeof x === 'function' ? x() : x);

  function spawn(def) {
    if (pool.length >= max) return;
    const at = value(def.at);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (def.spread ?? 0.004);
    const [s0, s1] = def.size ?? [0.0006, 0.0018];
    pool.push({
      x: at.x + Math.cos(a) * d, y: at.y, z: at.z + Math.sin(a) * d, vy: 0.02,
      r: s0 + Math.random() * (s1 - s0), ph: Math.random() * 6.28, wob: 0.6 + Math.random(), def, top: -1, pop: 0,
    });
  }
  return {
    mesh,
    emitter(def) {
      const h = { def, rate: def.rate ?? 20, acc: 0, stop() { emitters.delete(h); } };
      emitters.add(h);
      return h;
    },
    burst(def, n = 20) { for (let i = 0; i < n; i++) spawn(def); },
    clear() { pool.length = 0; emitters.clear(); mesh.count = 0; },
    get count() { return pool.length; },
    update(dt, t) {
      dt = Math.min(dt, 0.05);
      for (const h of emitters) {
        h.acc += h.rate * dt;
        while (h.acc >= 1) { spawn(h.def); h.acc -= 1; }
      }
      let n = 0;
      for (let i = pool.length - 1; i >= 0; i--) {
        const b = pool[i];
        const top = value(b.def.top);
        if (b.top < 0) {
          b.vy += (UP * (0.6 + b.r * 300) - b.vy) * Math.min(1, dt * 6);
          b.y += b.vy * dt;
          b.ph += dt * 9 * b.wob;
          b.x += Math.sin(b.ph) * 0.012 * dt; b.z += Math.cos(b.ph * 0.8) * 0.012 * dt;
          b.r *= 1 + dt * 0.08;
          const lim = b.def.within ? b.def.within(b.y) - b.r : Infinity;
          if (lim < Infinity) {
            const cx = b.def.cx ?? 0, cz = b.def.cz ?? 0, dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz);
            if (d > lim && d > 0) { b.x = cx + (dx / d) * Math.max(0, lim); b.z = cz + (dz / d) * Math.max(0, lim); }
          }
          if (b.y >= top - b.r * 0.6) { b.y = top - b.r * 0.6; b.top = (b.def.froth ?? 0.35) * (0.4 + Math.random()); }
        } else {
          b.top -= dt;
          b.y = top - b.r * 0.55;
          if (b.top <= 0) { b.pop += dt * 12; if (b.pop >= 1) { pool[i] = pool[pool.length - 1]; pool.pop(); continue; } }
        }
        const s = b.r * (1 - b.pop);
        m4.makeScale(s, s * (b.top >= 0 ? 0.7 : 1), s).setPosition(v.set(b.x, b.y, b.z));
        mesh.setMatrixAt(n++, m4);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
