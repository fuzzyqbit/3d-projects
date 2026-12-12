// Tissue: the wet, glowing, translucent look, with no lights, no bloom and no ambient occlusion. Everything here is one
// pass per object:
//   - a canvas-made texture (cells, veins, mottle) that is read as a height map for bumps,
//   - one shader (fresnel rim glow, wet highlights from a headlight on the ship and a warm lamp, soft light patches as if
//     lit from behind, fog into the dark red, an optional pool of acid, a travelling squeeze for peristalsis),
//   - vertex colours for the big colour changes,
//   - tube geometry built along a path, and instanced bumps/teeth/glands on top (one draw call each).
// The same material serves instanced and plain meshes (three adds the instance attributes by itself).
import * as THREE from 'three';

export function createRng(seed = 1) { // mulberry32
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** A smooth curve through [t, value] knots (cosine-eased between them). */
export function curve(knots) {
  return (t) => {
    if (t <= knots[0][0]) return knots[0][1];
    for (let i = 1; i < knots.length; i++) {
      if (t <= knots[i][0]) { const [t0, v0] = knots[i - 1], [t1, v1] = knots[i]; return lerp(v0, v1, 0.5 - 0.5 * Math.cos(Math.PI * (t - t0) / (t1 - t0))); }
    }
    return knots[knots.length - 1][1];
  };
}
/** Shortest angle between two angles (0..PI). */
export const angDist = (a, b) => { const d = Math.abs(((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); return d; };
export const gauss = (x, w) => Math.exp(-(x / w) * (x / w));

// ───────────────────────── textures ─────────────────────────

function periodicNoise(rand, cells) {
  const g = Float32Array.from({ length: cells * cells }, () => rand());
  return (u, v) => { // u, v in [0,1), wraps
    const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => g[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), fx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), fx), fy);
  };
}

/**
 * The tissue texture, drawn on a canvas and tileable. Red = a relief of domed cells with grooves between, green = fine
 * veins, blue = soft mottling. The shader reads red+blue as a height for bumps, green as veins, blue as colour patches.
 */
export function makeTissueTexture(size = 256, seed = 11) {
  const rand = createRng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  const G = 11;
  const pts = Array.from({ length: G * G }, (_, i) => [((i % G) + 0.15 + rand() * 0.7) / G, (Math.floor(i / G) + 0.15 + rand() * 0.7) / G]);
  const n1 = periodicNoise(rand, 4), n2 = periodicNoise(rand, 8), n3 = periodicNoise(rand, 16), w1 = periodicNoise(rand, 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let f1 = 9, f2 = 9;
    const gx = Math.floor(u * G), gy = Math.floor(v * G);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = gx + dx, cy = gy + dy, p = pts[((cy % G + G) % G) * G + ((cx % G + G) % G)];
      const px = p[0] + (cx - ((cx % G + G) % G)) / G, py = p[1] + (cy - ((cy % G + G) % G)) / G;
      const dd = Math.hypot(u - px, v - py);
      if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
    }
    const cone = clamp01(f1 * G * 0.9), dome = 1 - cone * cone, edge = smooth(0, 0.7, (f2 - f1) * G);
    const relief = dome * (0.55 + 0.45 * edge);
    const wu = (u + (w1(u, v) - 0.5) * 0.12 + 1) % 1, wv = (v + (w1(v, u) - 0.5) * 0.12 + 1) % 1; // warp the veins
    const ridged = 1 - Math.abs((n1(wu, wv) * 0.6 + n2(wu, wv) * 0.4) * 2 - 1);
    const vein = Math.pow(ridged, 9);
    const mottle = n1(u, v) * 0.5 + n2(u, v) * 0.3 + n3(u, v) * 0.2;
    const i = (y * size + x) * 4;
    d[i] = relief * 255; d[i + 1] = vein * 255; d[i + 2] = mottle * 255; d[i + 3] = 255;
  }
  // Blur the relief (red) a little, wrapping at the edges: a height map with crisp edges gives faceted pyramids when you are close to the wall.
  for (let pass = 0; pass < 7; pass++) {
    const src = Uint8ClampedArray.from(d);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += src[(((y + dy + size) % size) * size + ((x + dx + size) % size)) * 4];
      d[(y * size + x) * 4] = sum / 9;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace; // data, not colour
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ───────────────────────── material ─────────────────────────

const VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aT;
  uniform float uTime, uWaveC, uWaveW, uWaveA, uWaveFrom, uBreath, uUvK;
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vT;
  void main() {
    vec3 pos = position, nrm = normal;
    // A squeeze travelling down the tube (peristalsis) and a slow breathing of the walls; the normals point inward.
    float w = exp(-pow((aT - uWaveC) / uWaveW, 2.0)) * smoothstep(uWaveFrom, uWaveFrom + 0.03, aT);
    pos += nrm * (w * uWaveA + sin(uTime * 0.7 + aT * 23.0 + position.x * 0.2) * uBreath);
    #ifdef USE_INSTANCING
      mat4 im = modelMatrix * instanceMatrix;
      vec4 wp = im * vec4(pos, 1.0);
      vN = normalize(mat3(im) * nrm);
    #else
      vec4 wp = modelMatrix * vec4(pos, 1.0);
      vN = normalize(mat3(modelMatrix) * nrm);
    #endif
    vWorld = wp.xyz;
    vColor = color;
    #ifdef USE_INSTANCING_COLOR
      vColor *= instanceColor;
    #endif
    vUv = uv * uUvK;
    vT = aT;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uTime, uFogDen, uBump, uGloss, uSpec, uRim, uVeins, uGlow, uPulse, uLit, uPoolOn, uPoolY, uTranslucent;
  uniform vec3 uRimCol, uGlowCol, uFogCol, uVeinCol, uLampDir, uPoolCol;
  uniform vec2 uPatchK;
  #ifdef HEART
    uniform vec4 uSpark[2];   // the heart's electric waves: xyz the place they start from, w how far they have spread (0..1, or -1 when idle)
    uniform vec3 uSparkCol;
    uniform vec2 uSparkReach;
  #endif
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vT;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 N = normalize(vN);
    if (dot(N, V) < 0.0 && uTranslucent > 0.5) N = -N; // two-sided things (a flap) light from either side

    vec4 tx = texture2D(uTex, vUv);
    // Bumps: three reads of the texture give the height's slope in u and v; a frame built from the screen-space
    // derivatives of position and uv turns that slope into a smooth, per-pixel normal.
    const float E = 2.0 / 256.0;
    float h0 = tx.r * 0.75 + tx.b * 0.25;
    vec4 ta = texture2D(uTex, vUv + vec2(E, 0.0)), tb = texture2D(uTex, vUv + vec2(0.0, E));
    float ha = ta.r * 0.75 + ta.b * 0.25, hb = tb.r * 0.75 + tb.b * 0.25;
    vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld);
    vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
    vec3 p2 = cross(dp2, N), p1 = cross(N, dp1);
    vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    float bumpK = uBump * 16.0 * (1.0 - smoothstep(8.0, 26.0, dist)); // far walls would only shimmer
    vec3 nts = normalize(vec3(-(ha - h0) * bumpK, -(hb - h0) * bumpK, 1.0));
    N = normalize(mat3(T * inv, B * inv, N) * nts);

    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 3.0);
    float atten = 1.0 / (1.0 + 0.03 * dist * dist);

    // Colour: vertex colour, mottled a little, with fine veins.
    vec3 base = vColor * (0.82 + 0.36 * tx.b);
    base = mix(base, uVeinCol, tx.g * uVeins);
    base *= 0.78 + 0.34 * tx.r; // darker in the grooves between cells

    // Light: a headlight on the ship (wet, so shiny) and a soft ambient.
    float diff = nv * atten;
    vec3 col = base * (0.2 + 1.2 * diff * uLit);
    float spec = pow(nv, uGloss) * atten * uSpec;
    col += vec3(1.0, 0.86, 0.82) * spec;

    #ifdef FANCY
      // A warm lamp from above/behind that slowly moves: broad wet highlights.
      vec3 L2 = normalize(uLampDir + vec3(sin(uTime * 0.11), 0.0, cos(uTime * 0.09)) * 0.35);
      vec3 H2 = normalize(L2 + V);
      col += vec3(1.0, 0.72, 0.6) * pow(max(dot(N, H2), 0.0), uGloss * 0.45) * 0.28 * uSpec * (0.4 + 0.6 * smoothstep(0.0, 0.5, atten * 4.0));
      col += base * max(dot(N, L2), 0.0) * 0.18;
      // Light through the membrane: patches of the wall glow from behind and swell with each heartbeat.
      float blob = texture2D(uTex, vUv * uPatchK + vec2(uTime * 0.004, 0.0)).b;
      float lit = smoothstep(0.42, 0.85, blob) * (0.65 + 0.35 * uPulse);
      col += uGlowCol * lit * uGlow * (0.5 + 0.8 * fres);
    #endif

    // Fresnel rim: the wall glows where it is seen edge-on, which in a tube is everything far away.
    col += uRimCol * fres * uRim * (0.82 + 0.28 * uPulse);

    #ifdef HEART
      // The heartbeat's electric signal: a bright front spreads out over the wall from the pacemaker (and then from the node
      // that tells the ventricles), running along the fine fibres of the tissue texture.
      for (int i = 0; i < 2; i++) {
        float prog = uSpark[i].w;
        if (prog >= 0.0) {
          float d = distance(vWorld, uSpark[i].xyz), front = prog * uSparkReach[i];
          float ring = exp(-pow((d - front) / (0.7 + 0.9 * prog), 2.0)) * (1.0 - prog) * (1.0 - prog);
          float web = 0.2 + 1.2 * tx.g;
          col += uSparkCol * ring * web * 0.5 * (0.5 + 0.5 * fres);
        }
      }
    #endif

    // Below the acid's surface the wall is seen through the liquid: tinted deep yellow-green, with a bright line at the surface.
    if (uPoolOn > 0.5) {
      float inPool = 1.0 - smoothstep(uPoolY - 0.1, uPoolY + 0.15, vWorld.y);
      col = mix(col, col * vec3(0.55, 0.7, 0.25) + uPoolCol * 0.12, inPool * 0.8);
      float edge = 1.0 - smoothstep(0.0, 0.25, abs(vWorld.y - uPoolY));
      col += vec3(1.0, 0.95, 0.65) * edge * 0.4;
    }

    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFogCol, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding in the dark gradients
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * A tissue material. style (all optional): tex, rim, glow, fog (THREE.Color), fogDen, bump, gloss, spec, rimK, veins, glowK,
 * lit, pool {y, color}, wave {amp, width, from}, breath, translucent (two-sided), fancy (false on the Pi).
 */
export function createTissueMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const pool = style.pool, wave = style.wave;
  const uniforms = {
    uTex: { value: style.tex ?? null },
    uTime: { value: 0 }, uPulse: { value: 0 },
    uFogDen: { value: style.fogDen ?? 0.045 }, uFogCol: { value: c(style.fog, 0x3a0a14) },
    uBump: { value: style.bump ?? 0.4 }, uGloss: { value: style.gloss ?? 48 }, uSpec: { value: style.spec ?? 0.55 },
    uRim: { value: style.rimK ?? 0.9 }, uRimCol: { value: c(style.rim, 0xff8f86) },
    uVeins: { value: style.veins ?? 0.45 }, uVeinCol: { value: c(style.veinCol, 0x5a0a1c) },
    uGlow: { value: style.glowK ?? 0.8 }, uGlowCol: { value: c(style.glow, 0xff9a70) },
    uLit: { value: style.lit ?? 1 }, uLampDir: { value: new THREE.Vector3(0.3, 1, 0.2).normalize() },
    uPoolOn: { value: pool ? 1 : 0 }, uPoolY: { value: pool?.y ?? -1e5 }, uPoolCol: { value: c(pool?.color, 0xb8c24a) },
    uWaveC: { value: -9 }, uWaveW: { value: wave?.width ?? 0.05 }, uWaveA: { value: wave?.amp ?? 0 }, uWaveFrom: { value: wave?.from ?? 0 },
    uBreath: { value: style.breath ?? 0.03 },
    uTranslucent: { value: style.translucent ? 1 : 0 }, uUvK: { value: style.uvK ?? 1 }, uPatchK: { value: new THREE.Vector2(...(style.patchK ?? [0.18, 0.18])) },
  };
  if (style.heart) { // the electric waves: setSpark(i, [x,y,z], progress) on the material's userData
    uniforms.uSpark = { value: [new THREE.Vector4(0, 0, 0, -1), new THREE.Vector4(0, 0, 0, -1)] };
    uniforms.uSparkCol = { value: c(style.sparkCol, 0xbfe8ff) };
    uniforms.uSparkReach = { value: new THREE.Vector2(...(style.sparkReach ?? [26, 34])) };
  }
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    defines: { ...(style.fancy === false ? {} : { FANCY: 1 }), ...(style.heart ? { HEART: 1 } : {}) },
    side: style.translucent ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.userData.tissue = true;
  if (style.heart) mat.userData.setSpark = (i, pos, progress) => { uniforms.uSpark.value[i].set(pos[0], pos[1], pos[2], progress); };
  return mat;
}

/** Advance the time-driven uniforms of a set of tissue materials. `waveC` is where the squeeze is, in t along the tube. */
export function tickTissue(materials, time, waveC, pulse) {
  for (const m of materials) {
    m.uniforms.uTime.value = time;
    m.uniforms.uPulse.value = pulse;
    if (waveC !== undefined) m.uniforms.uWaveC.value = waveC;
  }
}

// ───────────────────────── geometry ─────────────────────────

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/**
 * A tube along a path. radius(t, theta) is the wall's distance from the path (theta 0 is the frame's up, growing toward
 * its right); colour(t, theta, out) fills out [r,g,b]; length is the path's length. Normals point inward, and the winding
 * is flipped if need be so the inside is the front face. Returns {geometry, wall(t, theta) -> {pos, n, r}}.
 */
export function buildTube({ frames, length, radius, colour, rings, sides, tileU = 5, tileV = 6 }) {
  const stride = sides + 1;
  const pos = new Float32Array((rings + 1) * stride * 3), col = new Float32Array(pos.length), uv = new Float32Array((rings + 1) * stride * 2), aT = new Float32Array((rings + 1) * stride);
  const tmp = [0.5, 0.5, 0.5];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, f = frames.at(t);
    for (let j = 0; j <= sides; j++) {
      const th = (j / sides) * Math.PI * 2, r = radius(t, th), k = i * stride + j;
      const cs = Math.cos(th), sn = Math.sin(th);
      for (let a = 0; a < 3; a++) pos[k * 3 + a] = f.pos[a] + (f.up[a] * cs + f.right[a] * sn) * r;
      colour(t, th, tmp);
      col[k * 3] = tmp[0]; col[k * 3 + 1] = tmp[1]; col[k * 3 + 2] = tmp[2];
      uv[k * 2] = (j / sides) * tileU; uv[k * 2 + 1] = (t * length) / tileV;
      aT[k] = t;
    }
  }
  const idx = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * stride + j, b = a + 1, c = a + stride, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  { // The seam where the last column meets the first: share one normal so there is no crease.
    const na = geometry.attributes.normal.array;
    for (let i = 0; i <= rings; i++) {
      const a = (i * stride) * 3, b = (i * stride + sides) * 3;
      const x = na[a] + na[b], y = na[a + 1] + na[b + 1], z = na[a + 2] + na[b + 2], l = Math.hypot(x, y, z) || 1;
      na[a] = na[b] = x / l; na[a + 1] = na[b + 1] = y / l; na[a + 2] = na[b + 2] = z / l;
    }
  }
  // Make the normals point to the axis (inward); if they came out the other way, flip them and the winding.
  const n = geometry.attributes.normal, probe = Math.floor(rings / 2) * stride;
  const f0 = frames.at(Math.floor(rings / 2) / rings);
  const ax = [f0.pos[0] - pos[probe * 3], f0.pos[1] - pos[probe * 3 + 1], f0.pos[2] - pos[probe * 3 + 2]];
  if (n.array[probe * 3] * ax[0] + n.array[probe * 3 + 1] * ax[1] + n.array[probe * 3 + 2] * ax[2] < 0) {
    for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geometry.setIndex(idx);
  }
  geometry.computeBoundingSphere();
  const wall = (t, th) => {
    const f = frames.at(t), r = radius(t, th), cs = Math.cos(th), sn = Math.sin(th);
    const out = [f.up[0] * cs + f.right[0] * sn, f.up[1] * cs + f.right[1] * sn, f.up[2] * cs + f.right[2] * sn];
    return { pos: [f.pos[0] + out[0] * r, f.pos[1] + out[1] * r, f.pos[2] + out[2] * r], n: [-out[0], -out[1], -out[2]], r, frame: f };
  };
  return { geometry, wall, length };
}

/** Give a geometry the attributes the tissue shader reads (vertex colour; uv and aT default to 0 if missing). */
export function shade(geometry, rgb = [1, 1, 1]) {
  const n = geometry.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = rgb[0]; col[i * 3 + 1] = rgb[1]; col[i * 3 + 2] = rgb[2]; }
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geometry;
}

/** A round-capped bump profile for lathes: a stalk with a cap. Points are [radius, height]. */
export const lathe = (profile, segs = 10) => shade(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs));

const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();

/**
 * Instanced pieces standing on the wall. `spots` is [{pos, n (inward unit), scale: number|[x,y,z], spin, colour: [r,g,b]}];
 * the geometry's +y points along n. One draw call.
 */
export function instanceOnWall(geometry, material, spots) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const colour = new THREE.Color();
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    _n.set(s.n[0], s.n[1], s.n[2]).normalize();
    _q.setFromUnitVectors(Y, _n);
    _q2.setFromAxisAngle(Y, s.spin ?? 0);
    _q.multiply(_q2);
    const sc = Array.isArray(s.scale) ? s.scale : [s.scale ?? 1, s.scale ?? 1, s.scale ?? 1];
    _p.set(s.pos[0], s.pos[1], s.pos[2]); _s.set(sc[0], sc[1], sc[2]);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
    colour.setRGB(...(s.colour ?? [1, 1, 1]));
    mesh.setColorAt(i, colour);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false; // instances are spread along the whole tube
  return mesh;
}

export { norm3 };
