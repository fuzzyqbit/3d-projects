// Liquids in glass, solids at the bottom, and pouring streams.
//
// A liquid is the vessel's inner profile turned on a lathe and cut off in the shader at its level,
// so changing the level costs nothing; the top is a separate disc with a meniscus (water climbs
// the glass, quicksilver bows up away from it), scaled to the glass's radius at that height.
// Colours are the lab data's (core/vessels.js); clear liquids keep the faint tint of the glass and
// read by their surface and edges, as water does. A milky liquid clouds from within.
import * as THREE from 'three';
import { ORDER, radiusAt, volumeTable, levelOf, mercuryMat } from './glass.js';
import { rng } from '../paint.js';
import { isPi, pi } from '../pi.js';

const INSET = 0.0007;
const WATER_TINT = new THREE.Color(0x8fb8b0);

// The liquid is drawn in the transmission pass, like the glassware's glass: it refracts and tints
// what is behind it (a clear liquid barely at all, a coloured one strongly through its depth), so
// a liquid inside transmissive glass is not the flat, unrefracted layer an alpha-blended one is.
// It writes no depth, so bubbles inside it still show; it draws after the glass (renderOrder), and
// the glass writes no depth either, so the liquid lies inside the glass rather than behind it.
// In Pi mode (render/pi.js) it is blended instead: three.js's transmission pass draws every opaque
// thing in the scene a second time, which a small computer cannot spare for a few jars of water.
const BLEND = () => isPi() && pi().blend;
function liquidMaterial(uniforms, { cap = false } = {}) {
  const blend = BLEND();
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8f8, roughness: 0.03, metalness: 0, ior: 1.33, specularIntensity: 1, envMapIntensity: 1.2,
    transmission: blend ? 0 : 1, thickness: 0.04, attenuationColor: 0xffffff, attenuationDistance: Infinity,
    transparent: blend, opacity: blend ? 0.4 : 1, depthWrite: false, side: cap ? THREE.DoubleSide : THREE.FrontSide,
  });
  m.userData.blended = blend;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY; varying vec3 vLocalP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y; vLocalP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uLevel, uCloud, uTime, uIsCap; uniform vec3 uCloudCol;
        varying float vLocalY; varying vec3 vLocalP;
        float hashL(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noiseL(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hashL(i), hashL(i + vec3(1, 0, 0)), f.x), mix(hashL(i + vec3(0, 1, 0)), hashL(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(hashL(i + vec3(0, 0, 1)), hashL(i + vec3(1, 0, 1)), f.x), mix(hashL(i + vec3(0, 1, 1)), hashL(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uIsCap < 0.5 && vLocalY > uLevel) discard;`)
      .replace('#include <transmission_fragment>', 'vec3 litDiffuse = totalDiffuse;\n#include <transmission_fragment>')
      .replace('#include <opaque_fragment>', `
        float swirl = noiseL(vLocalP * 90.0 + vec3(0.0, uTime * 0.15, uTime * 0.07)) * 0.6 + noiseL(vLocalP * 260.0 - uTime * 0.2) * 0.4;
        float cloud = saturate(uCloud * mix(0.75, 1.1, swirl) * 1.2);
        vec3 body = mix(totalDiffuse, uCloudCol * (litDiffuse + 0.06) * 1.1, cloud);
        // Water reads by its edges: towards the rim of a column it turns bright and silvery.
        float edgeL = pow(1.0 - saturate(abs(dot(normalize(normal), normalize(vViewPosition)))), 2.5);
        body = mix(body, litDiffuse * 0.5 + vec3(0.025, 0.03, 0.03), edgeL * 0.45);
        gl_FragColor = vec4(body + totalSpecular + totalEmissiveRadiance, ${blend ? 'diffuseColor.a' : '1.0'});`);
  };
  m.customProgramCacheKey = () => (cap ? 'lab-liquid-t-cap' : 'lab-liquid-t');
  return m;
}

// A unit disc, its rim at radius 1, raised (or bowed) at the rim by the meniscus.
function meniscusGeometry(convex = false) {
  const g = new THREE.CircleGeometry(1, 48, 0, Math.PI * 2);
  // CircleGeometry has only a centre and a rim; build rings for a smooth curve.
  const rings = 10, seg = 48, pos = [], idx = [];
  pos.push(0, 0, 0);
  for (let i = 1; i <= rings; i++) {
    const r = i / rings;
    for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  for (let k = 0; k < seg; k++) idx.push(0, 1 + ((k + 1) % seg), 1 + k);
  for (let i = 1; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = 1 + (i - 1) * seg + k, b = 1 + (i - 1) * seg + ((k + 1) % seg), c = 1 + i * seg + k, d = 1 + i * seg + ((k + 1) % seg);
    idx.push(a, b, d, a, d, c);
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  out.userData.convex = convex;
  return out;
}
// Shape the meniscus for a real radius: water climbs ~2 mm up the glass, mercury bows ~1.5 mm.
function shapeMeniscus(geo, radius, convex) {
  const p = geo.attributes.position;
  const lift = convex ? -0.0016 : 0.0019, width = Math.min(0.006, radius * 0.5);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) * radius;
    const d = Math.max(0, radius - r);
    p.setY(i, (lift * Math.exp(-d / (width * 0.35))) / radius); // scaled back by the mesh's y scale
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * A liquid inside a profile. createLiquid(profile, {seed}) -> {group, setMl(ml), setLevel(y),
 * setColour(hex, {clear, milky, cloudCol}), setMercury(bool), level, update(dt, t), dispose()}.
 */
export function createLiquid(profile, { maxMl = Infinity } = {}) {
  const inner = profile.map(([r, y], i) => [Math.max(0, r - INSET), i === 0 ? y + INSET : y]);
  const table = volumeTable(inner);
  const uniforms = { uLevel: { value: inner[0][1] }, uCloud: { value: 0 }, uTime: { value: 0 }, uIsCap: { value: 0 }, uCloudCol: { value: new THREE.Color(0xe8e8e2) } };
  const capUniforms = { ...uniforms, uIsCap: { value: 1 } };
  const bodyMat = liquidMaterial(uniforms), capMat = liquidMaterial(capUniforms, { cap: true });
  const pts = inner.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  const bodyGeo = new THREE.LatheGeometry(pts, 40);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  const capGeo = meniscusGeometry();
  const cap = new THREE.Mesh(capGeo, capMat);
  // Quicksilver: the same shapes in polished metal.
  const mBody = new THREE.Mesh(bodyGeo, mercuryMetal(uniforms)), mCap = new THREE.Mesh(meniscusGeometry(true), mercuryMetal(capUniforms));
  for (const m of [body, cap]) { m.renderOrder = ORDER.liquid; m.userData.noShadow = true; m.userData.noCast = true; }
  for (const m of [mBody, mCap]) m.userData.noShadow = true;
  const group = new THREE.Group();
  group.add(body, cap, mBody, mCap);
  let level = inner[0][1], shaped = -1, isMercury = false;
  const colour = new THREE.Color(0xf4f8f8), target = new THREE.Color(0xf4f8f8);
  let opacity = 1, targetOpacity = 1, cloud = 0, targetCloud = 0;

  function placeCap() {
    const r = radiusAt(inner, level);
    const show = level > inner[0][1] + 0.0004 && r > 0.001;
    cap.visible = show && !isMercury; mCap.visible = show && isMercury;
    body.visible = show && !isMercury; mBody.visible = show && isMercury;
    if (!show) return;
    for (const c of [cap, mCap]) { c.position.y = level; c.scale.set(r, r, r); }
    if (Math.abs(shaped - r) > 0.0005) { shapeMeniscus(capGeo, r, false); shapeMeniscus(mCap.geometry, r, true); shaped = r; }
  }
  placeCap();
  return {
    group, table, inner,
    get level() { return level; },
    get ml() { return 0; },
    /** The level for a number of millilitres (clamped to the vessel). */
    levelFor(ml) { return levelOf(table, Math.min(ml, maxMl)); },
    setLevel(y) { level = y; uniforms.uLevel.value = y; placeCap(); },
    setMl(ml) { this.setLevel(levelOf(table, Math.min(ml, maxMl))); },
    /** hex: the drawing colour; clear liquids are nearly invisible; milky ones cloud over. */
    setColour(hex, { clear = true, milky = false, cloudCol = null, now = false } = {}) {
      target.set(hex ?? 0xeef4f6);
      targetOpacity = clear ? 1 : 0.8;          // how much of what is behind shows through
      targetCloud = milky ? 0.78 : 0;
      if (cloudCol) uniforms.uCloudCol.value.set(cloudCol);
      if (now) { colour.copy(target); opacity = targetOpacity; cloud = targetCloud; }
    },
    setMercury(on) { isMercury = !!on; placeCap(); },
    update(dt, t, rate = 1.2) {
      const k = 1 - Math.exp(-dt * rate);
      colour.lerp(target, k); opacity += (targetOpacity - opacity) * k; cloud += (targetCloud - cloud) * k * 0.5;
      for (const m of [bodyMat, capMat]) {
        m.color.copy(colour);
        if (m.userData.blended) {
          // blended: a clear liquid is a thin, faintly teal film; a coloured one covers more of what is behind it
          const f = Math.max(0, Math.min(1, (1 - opacity) / 0.2));
          m.opacity = 0.3 + 0.42 * f;
          m.color.lerp(WATER_TINT, (1 - f) * 0.6).multiplyScalar(0.55 + 0.45 * f);
        } else m.transmission = opacity;
        // A clear watery liquid takes a faint green-blue through its depth, as water in glass does.
        if (opacity > 0.95) { m.attenuationColor.copy(WATER_TINT); m.attenuationDistance = 0.18; }
        else { m.attenuationColor.copy(colour); m.attenuationDistance = 0.03; }
      }
      uniforms.uCloud.value = cloud; uniforms.uTime.value = t;
    },
    dispose() { bodyGeo.dispose(); capGeo.dispose(); mCap.geometry.dispose(); bodyMat.dispose(); capMat.dispose(); mBody.material.dispose(); mCap.material.dispose(); },
  };
}

function mercuryMetal(uniforms) {
  const m = mercuryMat().clone();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLocalY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLevel, uIsCap; varying float vLocalY;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uIsCap < 0.5 && vLocalY > uLevel) discard;');
  };
  m.customProgramCacheKey = () => 'lab-mercury-clip';
  return m;
}

// ── Solids: a heap of powder, or lumps of metal, at the bottom of a vessel.
const blackbody = (t) => {
  // An approximate colour and brightness of glowing matter at t °C (visible from about 525 °C).
  const k = Math.max(0, Math.min(1, (t - 480) / 700));
  const c = new THREE.Color().setRGB(1, 0.18 + 0.6 * k * k, 0.04 + 0.4 * k * k * k);
  return { c, power: k * k * 4 };
};

/**
 * createHeap(profile, {seed}) -> {group, set({grams, colour, lumps, metal}), setGlow(tempC), update(dt), dispose()}.
 * A powder heap (a rough dome) or a scatter of lumps; it shrinks and grows smoothly.
 */
export function createHeap(profile, { seed = 1, maxR = null } = {}) {
  const r0 = maxR ?? radiusAt(profile, profile[0][1] + 0.004) * 0.92;
  const y0 = profile[0][1];
  const geo = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const r = rng(seed);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + (r() - 0.5) * 0.22;
    p.setXYZ(i, x * n, y * (0.85 + r() * 0.3), z * n);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.95, metalness: 0 });
  const heap = new THREE.Mesh(geo, mat);
  heap.renderOrder = ORDER.liquid;
  // Lumps of metal: a dozen rough stones.
  const lumpGeo = new THREE.IcosahedronGeometry(1, 0);
  const lumpMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.9, roughness: 0.42, flatShading: true });
  const N = 14;
  const lumps = new THREE.InstancedMesh(lumpGeo, lumpMat, N);
  lumps.frustumCulled = false;
  const spots = Array.from({ length: N }, () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.8; return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.55 + r() * 0.5, ry: r() * 6, rx: r() * 6 }; });
  const group = new THREE.Group();
  group.add(heap, lumps);
  group.position.y = y0;
  let grams = 0, shown = 0, isLumps = false, glow = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const colour = new THREE.Color(0xf2f0ea), target = new THREE.Color(0xf2f0ea);
  function shape() {
    const vol = shown / 1.25;               // mL as drawn (heaped loosely, so a few grams can be seen)
    if (!isLumps) {
      // A dome of this volume, no wider than the bottom: V = (2/3) pi r^2 h with h = 0.5 r (flat heaps).
      let rad = Math.cbrt((vol * 1e-6) / ((2 / 3) * Math.PI * 0.5));
      let h = rad * 0.5;
      if (rad > r0) { rad = r0; h = (vol * 1e-6) / ((2 / 3) * Math.PI * rad * rad); }
      heap.scale.set(Math.max(rad, 1e-4), Math.max(h, 1e-4), Math.max(rad, 1e-4));
      heap.visible = shown > 0.02;
      lumps.visible = false;
    } else {
      heap.visible = false; lumps.visible = shown > 0.02;
      const each = Math.cbrt((vol * 1e-6) / N) * 0.75;
      for (let i = 0; i < N; i++) {
        const sp = spots[i];
        const k = each * sp.s;
        m4.compose(v.set(sp.x * r0 * 0.75, k * 0.6, sp.z * r0 * 0.75), q.setFromEuler(e.set(sp.rx, sp.ry, 0)), s.set(k, k * 0.8, k));
        lumps.setMatrixAt(i, m4);
      }
      lumps.instanceMatrix.needsUpdate = true;
    }
  }
  shape();
  return {
    group,
    set({ grams: g = 0, colour: c = null, lumps: l = false, metal = false, now = false } = {}) {
      grams = g;
      if (g > 0.01) { isLumps = l; target.set(c ?? 0xd8d4cc); }
      if (g > 0.01) { lumpMat.metalness = metal ? 0.9 : 0.05; lumpMat.roughness = metal ? 0.4 : 0.85; }
      if (now) { shown = g; colour.copy(target); }
      shape();
    },
    setGlow(t) { glow = t; },
    get grams() { return shown; },
    update(dt, rate = 0.5) {
      const k = 1 - Math.exp(-dt * rate);
      if (Math.abs(shown - grams) > 1e-4) { shown += (grams - shown) * k; if (Math.abs(shown - grams) < 0.01) shown = grams; shape(); }
      colour.lerp(target, 1 - Math.exp(-dt * 1.5));
      mat.color.copy(colour); lumpMat.color.copy(colour);
      const bb = blackbody(glow);
      mat.emissive.copy(bb.c); mat.emissiveIntensity = bb.power; lumpMat.emissive.copy(bb.c); lumpMat.emissiveIntensity = bb.power;
    },
    dispose() { geo.dispose(); mat.dispose(); lumpGeo.dispose(); lumpMat.dispose(); lumps.dispose(); },
  };
}

// ── Pouring: a stream of liquid from a lip to a surface, or grains of powder falling.
const STREAM_VS = `uniform float uTime, uFlow; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const STREAM_FS = `uniform float uTime, uFlow, uHead, uTail; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    if (vUv.x > uHead || vUv.x < uTail) discard;
    float f = pow(1.0 - abs(dot(normalize(vN), vV)), 1.5);
    float ripple = 0.5 + 0.5 * sin(vUv.x * 60.0 - uTime * 24.0 + sin(vUv.y * 6.28) * 2.0);
    vec3 c = uCol * (0.35 + 0.65 * f) + vec3(1.0) * pow(f, 4.0) * 0.8 + ripple * 0.06;
    gl_FragColor = vec4(c, 0.22 + 0.5 * f);
  }`;

/** createStream() -> {group, pour(from, to, {colour, seconds, grains}), busy, update(dt, t), dispose()}. */
export function createStream() {
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uFlow: { value: 0 }, uHead: { value: 0 }, uTail: { value: 0 }, uCol: { value: new THREE.Color(0xeef4f6) } };
  const mat = new THREE.ShaderMaterial({ vertexShader: STREAM_VS, fragmentShader: STREAM_FS, uniforms, transparent: true, depthWrite: false });
  let mesh = null;
  const grainGeo = new THREE.IcosahedronGeometry(0.0022, 0);
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const NG = 60;
  const grains = new THREE.InstancedMesh(grainGeo, grainMat, NG);
  grains.visible = false;
  grains.frustumCulled = false;
  group.add(grains);
  let curve = null, t = 0, dur = 0, isGrains = false;
  const gs = Array.from({ length: NG }, (_, i) => ({ k: i / NG, j: new THREE.Vector3((Math.random() - 0.5) * 0.004, 0, (Math.random() - 0.5) * 0.004) }));
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  return {
    group,
    get busy() { return dur > 0 && t < dur; },
    pour(from, to, { colour = 0xeef4f6, seconds = 1.4, grains: g = false, lumps = false } = {}) {
      const a = from.clone(), b = to.clone();
      const mid = a.clone().lerp(b, 0.35); mid.y = a.y + 0.004;
      curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      if (mesh) { mesh.geometry.dispose(); group.remove(mesh); mesh = null; }
      isGrains = g || lumps;
      if (!isGrains) {
        const geo = new THREE.TubeGeometry(curve, 24, 0.0022, 8, false);
        // Thin the stream as it falls and speeds up.
        const p = geo.attributes.position, uv = geo.attributes.uv;
        const c = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          const u = uv.getX(i); curve.getPoint(u, c);
          v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(c).multiplyScalar(1 - 0.45 * u).add(c);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        geo.computeVertexNormals();
        mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = ORDER.air;
        mesh.frustumCulled = false;
        group.add(mesh);
        uniforms.uCol.value.set(colour);
      } else {
        grainMat.color.set(colour);
        grainMat.metalness = lumps ? 0.8 : 0;
        grainGeo.scale(1, 1, 1);
        grains.scale.setScalar(lumps ? 2.6 : 1);
      }
      t = 0; dur = seconds;
    },
    update(dt, time) {
      uniforms.uTime.value = time;
      if (!(dur > 0)) return;
      t += dt;
      const k = t / dur;
      if (!isGrains && mesh) {
        // The head runs down in the first fifth, the tail follows in the last fifth.
        uniforms.uHead.value = Math.min(1, k * 5);
        uniforms.uTail.value = Math.max(0, (k - 0.8) * 5);
        mesh.visible = k < 1;
      } else if (isGrains) {
        grains.visible = k < 1;
        for (let i = 0; i < NG; i++) {
          const gr = gs[i];
          let u = ((t * 1.6 + gr.k) % 1);
          if (k < 0.1 && u > k * 10) u = -1;
          if (k > 0.85 && u < (k - 0.85) / 0.15) u = -1;
          if (u < 0) { m4.makeScale(0, 0, 0); grains.setMatrixAt(i, m4); continue; }
          curve.getPoint(u * u, v).add(gr.j);
          m4.makeTranslation(v.x / grains.scale.x, v.y / grains.scale.y, v.z / grains.scale.z);
          grains.setMatrixAt(i, m4);
        }
        grains.instanceMatrix.needsUpdate = true;
      }
      if (k >= 1) { dur = 0; if (mesh) mesh.visible = false; grains.visible = false; }
    },
    dispose() { mesh?.geometry.dispose(); mat.dispose(); grainGeo.dispose(); grainMat.dispose(); grains.dispose(); },
  };
}

/** Bright beads of a liquid gathering on cool glass (quicksilver in the retort's neck, dew). */
export function createBeads(points, { metal = true, size = 0.0016, seed = 5 } = {}) {
  const N = points.length;
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const mat = metal ? mercuryMat() : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transparent: true, opacity: 0.5, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.userData.noShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = ORDER.inside;
  const r = rng(seed);
  const sizes = points.map(() => size * (0.4 + r() * 1.2));
  const m4 = new THREE.Matrix4();
  let shown = 0, want = 0;
  const place = () => {
    for (let i = 0; i < N; i++) {
      const s = Math.max(0, Math.min(1, shown * N - i)) * sizes[i];
      m4.makeScale(s, s * 0.8, s).setPosition(points[i]);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  place();
  return {
    mesh,
    set(k) { want = Math.max(0, Math.min(1, k)); },
    setNow(k) { want = shown = k; place(); },
    update(dt, rate = 0.25) { if (Math.abs(shown - want) > 1e-3) { shown += Math.sign(want - shown) * Math.min(Math.abs(want - shown), dt * rate); place(); } },
    dispose() { geo.dispose(); if (!metal) mat.dispose(); mesh.dispose(); },
  };
}
