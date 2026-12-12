// The pool of stomach acid, shared by the Journey's stomach and the Defenders arena. A surface at the pool's level with:
//   - real depth: the pool has a floor (a bowl that deepens toward its middle: `basin`; or the true floor of the stomach, read
//     from a baked depth map: `depthMap`), the shader looks down through the surface along the refracted view ray, and the light
//     is absorbed on the way (blue first, then red): shallow acid is clear and bright lime, deep acid is dark green,
//   - slow churn: a divergence-free current field drifts the tint and the scum lines about, and swells the surface,
//   - light shafts: beams of the lamp's light slanting down through the acid, strongest where it is deep,
//   - caustics, ripples (travelling waves, and rings thrown out wherever something splashes: `ripple(x, z, strength)`),
//   - bubbles: some sitting on the surface (growing and popping), and a cloud rising out of the depths (`createBubbles`),
//   - a shoreline where the wall comes up out of the liquid, edged with a lacy foam that fades into the wall (no hard cut),
//   - a glossy wet surface: the warm ceiling reflected, broad sheen, tiny glitter, the ship's headlight, a fresnel edge glow.
// One quad, one draw call; all the work is in the fragment shader (fewer lookups with `fancy: false`, which the Pi uses).
import * as THREE from 'three';

const VERT = /* glsl */ `
  varying vec3 vW;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = /* glsl */ `
  uniform sampler2D uTex, uDepthMap;
  uniform float uTime, uFogDen, uPulse, uDepth, uOpaque, uBasinR, uUseMap, uMapMax;
  uniform vec2 uBasin;
  uniform vec4 uMapRect;
  uniform vec3 uDeep, uShallow, uFog, uShaft, uAbsorb, uCaus;
  uniform vec4 uRip[RIPPLES];
  varying vec3 vW;

  float noise(vec2 p) { return texture2D(uTex, p).b; }
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

  // How deep the pool is at a point: the baked floor of a hollow, a bowl that is deepest in the middle and meets the surface
  // at uBasinR, or a flat bed with hollows and shallows.
  float depthAt(vec2 p) {
    if (uUseMap > 0.5) {
      vec2 uv = (p - uMapRect.xy) * uMapRect.zw;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
      return texture2D(uDepthMap, uv).r * uMapMax;
    }
    if (uBasinR <= 0.0) return uDepth * (0.45 + 1.1 * noise(p * 0.045 + 0.2));
    float r = length(p - uBasin) / uBasinR;
    return uDepth * max(0.0, 1.0 - pow(r, 2.4));
  }
  // Thin bright lines where two soft noise fields cross: the look of caustics.
  float caustic(vec2 q, float t) {
    float a = noise(q * 0.20 + vec2(t * 0.030, t * 0.021));
    float b = noise(q * 0.27 - vec2(t * 0.024, -t * 0.017) + 0.31);
    float l = 1.0 - abs(a - b) * 3.4;
    #ifdef FANCY
      float c = noise(q * 0.43 + vec2(-t * 0.02, t * 0.03) + 0.7);
      float m = 1.0 - abs(b - c) * 3.0;
      return pow(clamp(l, 0.0, 1.0), 5.0) * 0.8 + pow(clamp(m, 0.0, 1.0), 6.0) * 0.5;
    #else
      return pow(clamp(1.0 - abs(a - b) * 2.1, 0.0, 1.0), 3.0) * 0.7; // (broader and softer than the Mac's fine lines)
    #endif
  }
  // A beam pattern: broader and softer than caustics, since light shafts are the same lines seen edge-on.
  float beams(vec2 s, float t) {
    float a = noise(s * 0.11 + vec2(t * 0.012, t * 0.008));
    float b = noise(s * 0.16 - vec2(t * 0.010, -t * 0.007) + 0.37);
    return pow(clamp(1.0 - abs(a - b) * 3.0, 0.0, 1.0), 2.6);
  }
  // One layer of bubbles floating on the surface: a ring and a bright dot in some cells, each growing, then popping.
  vec2 bubbles(vec2 p, float t, float seed) {
    vec2 id = floor(p), f = fract(p);
    float h1 = hash12(id + seed), h2 = hash12(id * 1.7 + seed + 3.1), h3 = hash12(id * 2.3 + seed + 9.7);
    if (h3 < 0.45) return vec2(0.0);
    vec2 c = 0.3 + 0.4 * vec2(h1, h2);
    float life = fract(t * (0.04 + 0.05 * h3) + h1 * 7.0);
    float r = (0.035 + 0.075 * h2) * smoothstep(0.0, 0.18, life) * (1.0 + 0.7 * smoothstep(0.9, 1.0, life));
    float alive = 1.0 - smoothstep(0.93, 1.0, life);
    vec2 d = (f - c) / max(r, 1e-3);
    float l = length(d);
    float ring = smoothstep(0.62, 0.96, l) * (1.0 - smoothstep(0.96, 1.1, l));
    float body = (1.0 - smoothstep(0.85, 1.0, l)) * 0.22;
    float hl = pow(max(0.0, 1.0 - length(d - vec2(-0.38, 0.4)) * 2.6), 2.0);
    return vec2((ring + body) * alive, hl * alive);
  }

  void main() {
    float depth = depthAt(vW.xz);
    bool solid = uOpaque > 0.5;
    if (depth < 0.004) discard; // beyond the shore the wall stands up out of the liquid

    vec3 V = cameraPosition - vW;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec2 q = vW.xz;
    float t = uTime;
    float far = 1.0 - smoothstep(10.0, 40.0, dist) * 0.7;

    // Currents: the slope of a slow noise field is a stream function, and its turn is a flow that never bunches up. Two copies
    // of the pattern, half a cycle apart, ride on it and trade places, so the streaks drift and never smear.
    #ifdef FANCY
      vec2 sq = q * 0.034 + vec2(t * 0.004, -t * 0.003);
      float p0 = noise(sq);
      vec2 gradPsi = vec2(noise(sq + vec2(0.012, 0.0)) - p0, noise(sq + vec2(0.0, 0.012)) - p0) / 0.012 * 0.034;
      vec2 flow = vec2(gradPsi.y, -gradPsi.x) * 2.6;
      float ph0 = fract(t / 9.0), ph1 = fract(t / 9.0 + 0.5);
      float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
      vec4 s0 = texture2D(uTex, (q - flow * ph0 * 9.0) * 0.07);
      vec4 s1 = texture2D(uTex, (q - flow * ph1 * 9.0) * 0.07 + 0.43);
      float churn = mix(s1.b, s0.b, w0);   // slow patches of lighter and darker tint
      float scum = mix(s1.g, s0.g, w0);    // fine pale lines: the froth that gathers where the currents meet
    #else
      // The Pi: one slow drifting read stands in for the currents.
      const vec2 gradPsi = vec2(0.0), flow = vec2(0.0);
      vec4 s0 = texture2D(uTex, (q + vec2(t * 0.25, -t * 0.18)) * 0.07);
      float churn = (s0.b - 0.5) * 1.5 + 0.5, scum = s0.g; // (stretched: with no currents to stir it, the tint needs more range)
    #endif

    // Surface slope: three long waves, the swell of the currents, a fine ripple, and the splash rings.
    float a = q.x * 0.9 + t * 0.8, b = (q.x + q.y) * 1.7 - t * 1.3, c = q.y * 0.8 - t * 0.6;
    vec2 slope = vec2(cos(a) * 0.9 + cos(b) * 0.5, cos(c) * 0.9 + cos(b) * 0.5) * 0.07;
    slope += gradPsi * 1.1;
    #ifdef FANCY
      vec2 mq = q * 0.9 + vec2(t * 0.05, -t * 0.04);
      float m0 = noise(mq);
      slope += vec2(noise(mq + vec2(0.01, 0.0)) - m0, noise(mq + vec2(0.0, 0.01)) - m0) * 0.55;
    #endif
    slope *= far;
    vec2 ring = vec2(0.0);
    for (int i = 0; i < RIPPLES; i++) {
      vec4 rp = uRip[i];
      float age = t - rp.z;
      if (rp.w <= 0.0 || age < 0.0 || age > 3.2) continue;
      vec2 dv = q - rp.xy;
      float d = length(dv);
      float x = d - age * 3.4;
      float env = exp(-x * x * 1.3) * (1.0 - age / 3.2) * rp.w / (1.0 + d * 0.3);
      ring += dv / max(d, 1e-3) * cos(x * 5.2) * env;
    }
    slope += ring * 0.16;
    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 3.0);

    // Look down through the surface: the refracted ray runs on to the floor, and the light is dimmed by the way.
    vec3 R = refract(-V, N, 0.75);
    float run = depth / max(-R.y, 0.25);
    vec2 hit = vW.xz + R.xz * run;
    float lines = caustic(hit, t);
    vec3 trans = exp(-uAbsorb * run * 0.8);
    vec3 inscat = (solid ? mix(uDeep, uShallow, 0.25 + 0.5 * nv) : mix(uShallow, uDeep, 1.0 - exp(-run * 0.6)) * (0.85 + 0.3 * nv)) * (0.8 + 0.45 * churn);
    inscat = mix(inscat, uShallow * vec3(1.05, 1.1, 0.8), scum * scum * 0.35);

    vec3 col; float alpha;
    if (solid) {
      vec4 bed = texture2D(uTex, hit * 0.1);
      vec3 floorCol = mix(vec3(0.34, 0.10, 0.10), vec3(0.95, 0.52, 0.34), bed.r) * (0.7 + 0.6 * bed.b);
      floorCol = mix(floorCol, vec3(0.28, 0.05, 0.1), bed.g * 0.45);
      floorCol *= 0.5 + 0.7 * lines * exp(-depth * 0.45);
      floorCol += uCaus * lines * 0.3 * exp(-depth * 0.8);
      col = floorCol * trans + inscat * (1.0 - trans);
      alpha = 1.0;
    } else {
      // The ride sees the real wall through the liquid: the acid is only a tinted, thickening veil over it.
      float veil = 1.0 - exp(-run * 0.95);
      col = inscat * veil;
      col += uCaus * lines * 0.3 * exp(-run * 0.7) * (1.0 - veil * 0.6);
      alpha = veil;
    }

    // Light shafts: the lamp's beams slant down through the acid and are caught by what hangs in it.
    float run1 = min(run, 7.0);
    #ifndef FANCY
      col += uCaus * lines * 0.12 * (solid ? 0.0 : (1.0 - exp(-run * 0.5))); // caustics glow in the body of the liquid too
    #endif
    #ifdef FANCY
      float sh = (beams(vW.xz + R.xz * run1 * 0.15, t) + beams(vW.xz + R.xz * run1 * 0.45, t) * 0.8 + beams(vW.xz + R.xz * run1 * 0.8, t) * 0.6) * (1.0 / 2.4);
    #else
      float sh = lines * 0.9 + 0.2 * s0.g; // the Pi lets the caustic lines stand in for the beams
    #endif
    vec3 shaft = uShaft * sh * (1.0 - exp(-run1 * 0.45)) * (0.35 + 0.65 * fres + 0.4 * (1.0 - nv)) * 0.5;
    col += shaft * (solid ? 0.8 : 1.0);
    if (!solid) alpha = clamp(alpha + dot(shaft, vec3(0.3, 0.5, 0.2)), 0.0, 1.0);

    // Reflections: the warm ceiling, broad sheen and tiny glitter from its lamp, the ship's headlight, a rim glow where seen edge-on.
    vec3 Rf = reflect(-V, N);
    vec3 L = normalize(vec3(0.3, 1.0, 0.2));
    vec3 sky = mix(vec3(0.55, 0.17, 0.15), vec3(1.0, 0.78, 0.5), pow(clamp(Rf.y, 0.0, 1.0), 0.6));
    vec3 refl = sky * fres * 0.55;
    float lamp = max(dot(Rf, L), 0.0);
    refl += vec3(1.0, 0.9, 0.55) * (pow(lamp, 50.0) * 0.4 + pow(lamp, 700.0) * 1.8);
    refl += vec3(1.0, 0.9, 0.7) * pow(nv, 120.0) * 0.5 / (1.0 + 0.02 * dist * dist);
    refl += vec3(1.0, 0.62, 0.42) * fres * (0.25 + 0.2 * uPulse);
    refl += vec3(1.0, 0.95, 0.75) * length(ring) * 0.45; // splash rings catch the light
    col += refl;
    if (!solid) alpha = clamp(alpha + max(fres * 0.5, dot(refl, vec3(0.3, 0.5, 0.2)) * 0.8), 0.0, 1.0);

    // Bubbles on the surface.
    vec2 bb = bubbles(q * 1.1, t, 1.0);
    #ifdef FANCY
      bb = max(bb, bubbles(q * 2.1 + 5.0, t * 1.2, 7.0) * 0.8);
    #endif
    bb *= (1.0 - smoothstep(22.0, 55.0, dist)) * smoothstep(0.1, 0.5, depth);
    col += vec3(0.82, 1.0, 0.62) * bb.x * 0.35 + vec3(1.0, 0.98, 0.85) * bb.y * 0.8;
    if (!solid) alpha = clamp(alpha + bb.x * 0.3 + bb.y * 0.5, 0.0, 1.0);

    // Shoreline: a lacy foam where the floor comes up to the surface; on the ride it thins away into the wall.
    if (uBasinR > 0.0 || uUseMap > 0.5) {
      float lace = 0.5 + 0.5 * (s0.g * 1.2 + s0.b - 0.5) + 0.25 * sin(vW.x * 3.1 + t * 1.4) * sin(vW.z * 2.7 - t * 1.1);
      float foam = (1.0 - smoothstep(0.0, 0.34, depth)) * clamp(lace, 0.0, 1.0);
      vec3 foamCol = vec3(1.0, 0.97, 0.72);
      if (solid) col = mix(col, foamCol, clamp(foam * 0.8, 0.0, 1.0));
      else { col = mix(col, foamCol * 0.9, clamp(foam * 0.55, 0.0, 1.0)); alpha = clamp(alpha + foam * 0.45, 0.0, 1.0); }
    }
    if (!solid) {
      float edge = smoothstep(0.0, 0.14, depth); // the veil fades out to nothing at the waterline
      col *= edge; alpha *= edge;
    }

    float f = clamp(1.0 - exp(-uFogDen * uFogDen * dist * dist), 0.0, 1.0);
    col = mix(col, uFog * alpha, f);
    gl_FragColor = vec4(col / max(alpha, 0.02), alpha);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;
  }`;

/**
 * createAcidSurface({y, box, margin, tex, fog, fogDen, depth, basin, depthMap, ripples, opaque, fancy}) -> {mesh, material, tick(time, pulse), ripple(x, z, strength), dispose()}
 *   box: {min, max} extent the pool must cover (margin added all round); y: the surface's height; tex: the tissue texture.
 *   depth: how deep the pool is (metres). basin: {x, z, radius} makes the floor a bowl, deepest in the middle, rising to the surface at `radius`.
 *   depthMap: {data, w, h, x0, z0, cell, max} from core/floor-depth.js: the pool takes the true floor of the hollow it lies in.
 *   ripples: how many splash rings can be alive at once (0 for none). opaque: draw the pool solid (the arena) rather than see-through (the ride).
 *   fancy: false for the Pi (fewer texture reads).
 */
export function createAcidSurface({ y, box, margin = 16, tex, fog = 0x3a0c10, fogDen = 0.032, depth = 2.4, basin = null, depthMap = null, ripples = 6, opaque = false, fancy = true }) {
  const w = box.max[0] - box.min[0] + margin * 2, d = box.max[2] - box.min[2] + margin * 2;
  const geo = new THREE.PlaneGeometry(w, d, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const N = Math.max(1, ripples);
  const rip = Array.from({ length: N }, () => new THREE.Vector4(0, 0, -99, 0));
  let mapTex = null;
  const mapRect = new THREE.Vector4(0, 0, 1, 1);
  if (depthMap) {
    const half = new Uint16Array(depthMap.data.length), mx = Math.max(depthMap.max, 0.01);
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(depthMap.data[i] / mx);
    mapTex = new THREE.DataTexture(half, depthMap.w, depthMap.h, THREE.RedFormat, THREE.HalfFloatType);
    mapTex.minFilter = mapTex.magFilter = THREE.LinearFilter;
    mapTex.wrapS = mapTex.wrapT = THREE.ClampToEdgeWrapping;
    mapTex.generateMipmaps = false;
    mapTex.needsUpdate = true;
    mapRect.set(depthMap.x0, depthMap.z0, 1 / (depthMap.w * depthMap.cell), 1 / (depthMap.h * depthMap.cell));
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: !opaque, depthWrite: !!opaque, premultipliedAlpha: !opaque,
    defines: fancy ? { RIPPLES: N, FANCY: 1 } : { RIPPLES: N },
    uniforms: {
      uTex: { value: tex }, uTime: { value: 0 }, uPulse: { value: 0 }, uFogDen: { value: fogDen },
      uDepth: { value: depth }, uOpaque: { value: opaque ? 1 : 0 },
      uBasin: { value: new THREE.Vector2(basin?.x ?? 0, basin?.z ?? 0) }, uBasinR: { value: basin?.radius ?? 0 },
      uDepthMap: { value: mapTex }, uUseMap: { value: mapTex ? 1 : 0 }, uMapMax: { value: Math.max(depthMap?.max ?? 1, 0.01) }, uMapRect: { value: mapRect },
      uDeep: { value: new THREE.Color(opaque ? 0x143004 : 0x0e3a12) }, uShallow: { value: new THREE.Color(opaque ? 0x6c8a1c : 0x9ab82a) }, uFog: { value: new THREE.Color(fog) }, uShaft: { value: new THREE.Color(0.92, 0.95, 0.38) }, uAbsorb: { value: new THREE.Vector3(0.5, 0.16, 1.1) }, uCaus: { value: new THREE.Color(1.0, 0.95, 0.5) },
      uRip: { value: rip },
    },
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((box.min[0] + box.max[0]) / 2, y, (box.min[2] + box.max[2]) / 2);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  let time = 0, next = 0;
  return {
    mesh, material,
    tick(t, pulse) { time = t; material.uniforms.uTime.value = t; material.uniforms.uPulse.value = pulse; },
    /** A ring spreading from (x, z) on the surface: a splash. strength about 0.3 (a footfall) to 1.5 (a slam). */
    ripple(x, z, strength = 1) { rip[next].set(x, z, time, strength); next = (next + 1) % N; },
    dispose() { mapTex?.dispose(); },
  };
}

// ───────────────────────── bubbles rising through the acid ─────────────────────────

const BUB_VERT = /* glsl */ `
  attribute float aPhase, aSize, aH;
  uniform float uTime, uScale, uMax, uFlow, uSurf, uFogDen;
  varying float vA;
  void main() {
    float c = fract(uTime * uFlow * (0.55 + 0.9 * aPhase) + aPhase * 7.0); // 0 down in the acid, 1 at the surface
    vec3 p = position;
    p.y = uSurf - aH * (1.0 - c);
    p.xz += vec2(sin(uTime * 0.9 + aPhase * 40.0), cos(uTime * 0.7 + aPhase * 60.0)) * 0.22 * (1.0 - c * 0.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = max(-mv.z, 0.05);
    float pop = smoothstep(0.93, 1.0, c);
    gl_PointSize = clamp(aSize * (0.55 + 0.75 * c) * (1.0 + 0.9 * pop) * uScale / d, 2.0, uMax);
    vA = smoothstep(0.0, 0.08, c) * (1.0 - pop) * exp(-uFogDen * uFogDen * d * d) * smoothstep(0.1, 0.8, d);
    gl_Position = projectionMatrix * mv;
  }`;
const BUB_FRAG = /* glsl */ `
  uniform vec3 uCol;
  varying float vA;
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    float r = length(q);
    if (r > 1.0 || vA < 0.004) discard;
    float ring = smoothstep(0.6, 0.93, r) * (1.0 - smoothstep(0.93, 1.0, r));
    float hl = pow(max(0.0, 1.0 - length(q - vec2(-0.38, -0.4)) * 2.8), 2.0);
    float a = (ring * 0.75 + (1.0 - r) * 0.1 + hl * 0.9) * vA;
    gl_FragColor = vec4(uCol * a, a);
    #include <colorspace_fragment>
  }`;

const _bv = new THREE.Vector2();
/**
 * Bubbles that rise from the depths to the surface and pop there: translucent rings with a glint, additive.
 *   spots: [{x, z, h}] (h: how far below the surface each starts); surfaceY: the surface's height (in the points' own space).
 */
export function createBubbles({ spots, surfaceY = 0, size = 0.1, colour = 0xe8f6a0, flow = 0.16, fogDen = 0.03, maxPx = 40, seed = 3 }) {
  const n = spots.length, pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n), hh = new Float32Array(n);
  let a = seed * 9973 + 17;
  const rand = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  spots.forEach((s, i) => { pos.set([s.x, surfaceY, s.z], i * 3); ph[i] = rand(); sz[i] = size * (0.5 + rand() * 1.2); hh[i] = s.h; });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  geometry.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 500 }, uMax: { value: maxPx }, uFlow: { value: flow }, uSurf: { value: surfaceY }, uFogDen: { value: fogDen }, uCol: { value: new THREE.Color(colour) } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: BUB_VERT, fragmentShader: BUB_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.onBeforeRender = (renderer, scene, camera) => {
    const h = renderer.getDrawingBufferSize(_bv).y;
    uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 70) / 2));
    uniforms.uMax.value = maxPx * (h / 1080) * 1.4;
  };
  return { points, update(time) { uniforms.uTime.value = time; } };
}
