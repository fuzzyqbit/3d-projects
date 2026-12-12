// The wall of the stomach: tissue.js's wet, glowing look, plus what makes a stomach lining read as one, all in one pass:
//   - a thick coat of mucus gel: patches of it stand proud with rounded edges and a bright meniscus, it fills in the fine cell
//     bumps beneath, the tissue shows through it a little deeper (parallax), and it throws sharp wet highlights,
//   - gastric pits: little dimples dotted all over, dark in the middle with a lit rim and a tiny glint that twinkles,
//   - a wet band above the waterline, and a soft glowing line where the acid meets the wall (no hard cut),
//   - slow rippling of the folds, as if the muscle underneath were stirring.
// It takes the same uniforms as tissue.js's material for the ones both share (uTime, uPulse, uWaveC...), so tickTissue drives it.
// Use createStomachWallMaterial(style) wherever the stomach's wall (the ride's tube, the arena's bowl) is drawn.
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aT;
  attribute float aValley;
  uniform float uTime, uWaveC, uWaveW, uWaveA, uWaveFrom, uBreath, uUvK, uFoldA, uFoldK, uTile;
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vT, vValley;
  void main() {
    vec3 pos = position, nrm = normal;
    // A squeeze travelling down the tube (peristalsis), a slow breathing, and the folds stirring: the pattern of ridges
    // slides round the wall, so they swell and ease rather than stand still. The normals point inward.
    float w = exp(-pow((aT - uWaveC) / uWaveW, 2.0)) * smoothstep(uWaveFrom, uWaveFrom + 0.03, aT);
    float th = uv.x / max(uTile, 1.0) * 6.2831853;
    float stir = sin(uFoldK * th + uv.y * 1.3 - uTime * 0.38) * (0.6 + 0.4 * sin(uv.y * 0.7 + uTime * 0.21));
    pos += nrm * (w * uWaveA + sin(uTime * 0.7 + aT * 23.0 + position.x * 0.2) * uBreath + stir * uFoldA);
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vN = normalize(mat3(modelMatrix) * nrm);
    vWorld = wp.xyz;
    vColor = color;
    vUv = uv * uUvK;
    vT = aT; vValley = aValley;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uTime, uFogDen, uBump, uGloss, uSpec, uRim, uVeins, uGlow, uPulse, uLit, uPoolOn, uPoolY, uGel, uPits, uPitK, uPitFar, uSheen, uCrease;
  uniform vec3 uRimCol, uGlowCol, uFogCol, uVeinCol, uLampDir, uPoolCol;
  uniform vec2 uPatchK;
  varying vec3 vN, vWorld, vColor;
  varying vec2 vUv;
  varying float vT, vValley;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // A pit's height profile across its width (pd: 0 in the middle, 1 at the rim): a dip with a raised lip.
  float pitH(float pd) { return -(1.0 - smoothstep(0.35, 1.0, pd)) * 0.55 + 0.22 * exp(-pow((pd - 1.08) * 4.5, 2.0)); }

  void main() {
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= max(dist, 1e-4);
    vec3 Ng = normalize(vN);

    vec4 tx = texture2D(uTex, vUv);
    // Frame for tangent-space normals, from the screen-space derivatives of position and uv.
    vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld);
    vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
    vec3 p2 = cross(dp2, Ng), p1 = cross(Ng, dp1);
    vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    mat3 TBN = mat3(T * inv, B * inv, Ng);

    // The coat of gel: a slow slide of thick patches, thicker down in the valleys between folds.
    #ifdef VALLEY_ATTR
      float valley = vValley;
    #else
      float valley = 1.0 - smoothstep(0.04, 0.4, vColor.g); // the dark of the vertex colour stands for the creases
    #endif
    float wetAbove = uPoolOn > 0.5 ? 1.0 - smoothstep(uPoolY + 0.2, uPoolY + 1.6, vWorld.y) : 0.0; // splashed above the waterline
    vec2 gu = vUv * 0.22 + vec2(0.0, -uTime * 0.005);
    #ifdef FANCY
      float gn = texture2D(uTex, gu).b;
    #else
      float gn = tx.b; // the Pi reads no second pattern for the gel
    #endif
    float thick = smoothstep(0.3, 0.7, gn * 0.8 + valley * 0.45 + 0.15 + wetAbove * 0.3) * uGel;
    #ifdef FANCY
      const float GE = 0.012;
      float gx = texture2D(uTex, gu + vec2(GE, 0.0)).b - gn, gy = texture2D(uTex, gu + vec2(0.0, GE)).b - gn;
      // thick patches are rounded blobs of gel: their slope rolls the highlights round the edge
      vec2 gslope = vec2(gx, gy) / GE * 0.22 * uGel;
      vec3 vt = vec3(dot(V, TBN[0]), dot(V, TBN[1]), dot(V, Ng));
      vec2 under = -vt.xy / max(vt.z, 0.35) * 0.012 * thick; // looking down through the gel
      vec4 tu = texture2D(uTex, vUv + under);
    #else
      vec2 gslope = vec2(0.0);
      vec4 tu = tx;
    #endif

    // Bumps: the cells' relief, thinned out wherever gel fills it in.
    const float E = 2.0 / 256.0;
    float h0 = tx.r * 0.75 + tx.b * 0.25;
    vec4 ta = texture2D(uTex, vUv + vec2(E, 0.0)), tb = texture2D(uTex, vUv + vec2(0.0, E));
    float ha = ta.r * 0.75 + ta.b * 0.25, hb = tb.r * 0.75 + tb.b * 0.25;
    float bumpK = uBump * 16.0 * (1.0 - smoothstep(8.0, 26.0, dist)) * (1.0 - 0.6 * thick);
    vec2 slope = -vec2(ha - h0, hb - h0) * bumpK;

    // Gastric pits.
    float pitFade = uPits * (1.0 - smoothstep(uPitFar * 0.3, uPitFar, dist));
    float pitIn = 0.0, glint = 0.0, rimLit = 0.0;
    if (pitFade > 0.001) {
      vec2 gp = vUv * uPitK, id = floor(gp), f = fract(gp) - 0.5;
      float h1 = hash(id);
      #ifdef FANCY
        float h2 = hash(id + 7.3), h3 = hash(id + 13.1);
      #else
        float h2 = fract(h1 * 37.31), h3 = fract(h1 * 91.17); // the Pi hashes once
      #endif
      vec2 dd = f - (vec2(h1, h2) - 0.5) * 0.4;
      float pr = 0.11 + 0.07 * h3, ld = length(dd), pd = ld / pr;
      float on = step(0.3, h1) * pitFade;
      pitIn = (1.0 - smoothstep(0.4, 1.0, pd)) * on;
      #ifdef FANCY
        float dh = (pitH(pd + 0.03) - pitH(pd - 0.03)) / 0.06;
        slope -= dd / max(ld, 1e-3) / pr * dh * 0.4 * on * (1.0 - smoothstep(1.4, 1.7, pd));
      #endif
      #ifdef FANCY
        rimLit = exp(-pow((pd - 1.05) * 4.0, 2.0)) * on * 0.6;
      #endif
      // a tiny glint on the lip that twinkles, no two pits in step
      float tw = pow(0.5 + 0.5 * sin(uTime * (0.5 + h3) + h2 * 40.0), 5.0);
      glint = exp(-pow(length(dd - vec2(-0.62, 0.62) * pr) / (pr * 0.22), 2.0)) * tw * on * step(0.3, h2);
    }
    vec3 Nb = normalize(TBN * normalize(vec3(slope, 1.0)));
    vec3 Ngel = normalize(TBN * normalize(vec3(-gslope, 1.0)));
    vec3 N = normalize(mix(Nb, Ngel, 0.75 * thick));
    float nv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - nv, 3.0);
    float atten = 1.0 / (1.0 + 0.03 * dist * dist);

    // Colour: vertex colour, mottled a little, with fine veins; the gel clouds it a touch yellow, a little deeper in.
    vec3 base = vColor * (0.82 + 0.36 * tx.b);
    base = mix(base, uVeinCol, mix(tx.g, tu.g, thick) * uVeins);
    base *= 0.78 + 0.34 * mix(tx.r, tu.r, thick); // darker in the grooves between cells
    base = mix(base, base * vec3(1.02, 0.9, 0.78) + vec3(0.05, 0.035, 0.0), thick * 0.4);
    base *= 1.0 - 0.38 * pitIn;
    base *= 1.0 - uCrease * valley * (1.0 - 0.5 * thick); // folds shade their creases
    base = mix(vec3(dot(base, vec3(0.3, 0.55, 0.15))), base, 1.18); // a little richer
    base = mix(base, vec3(0.3, 0.04, 0.07), pitIn * 0.35);
    base *= 1.0 - 0.22 * wetAbove; // wet things are darker

    // Light: a headlight on the ship (wet, so shiny) and a soft ambient.
    float diff = nv * atten;
    vec3 col = base * (0.2 + 1.2 * diff * uLit);
    float gloss = uGloss * (1.0 + 2.2 * thick);
    col += vec3(1.0, 0.86, 0.82) * pow(nv, gloss) * atten * uSpec * (1.0 + 0.9 * thick);
    col += vec3(1.0, 0.92, 0.8) * rimLit * pow(nv, 6.0) * atten * 0.18;
    col += vec3(1.0, 0.97, 0.9) * glint * (0.5 + 1.2 * atten);

    // A warm lamp from above/behind (it slowly moves, except on the Pi): broad wet highlights, and sharp ones where the gel is thick.
    vec3 L2 = uLampDir;
    #ifdef FANCY
      L2 = normalize(uLampDir + vec3(sin(uTime * 0.11), 0.0, cos(uTime * 0.09)) * 0.35);
    #endif
    vec3 H2 = normalize(L2 + V);
    float nh = max(dot(N, H2), 0.0);
    float lampK = 0.4 + 0.6 * smoothstep(0.0, 0.5, atten * 4.0);
    col += vec3(1.0, 0.72, 0.6) * pow(nh, gloss * 0.45) * 0.28 * uSpec * lampK;
    col += vec3(1.0, 0.9, 0.78) * pow(nh, 260.0) * (0.5 + 1.8 * thick) * uSpec * lampK * uSheen;
    col += base * max(dot(N, L2), 0.0) * 0.18;
    #ifdef FANCY
      // Light through the membrane: patches of the wall glow from behind and swell with each heartbeat.
      float blob = texture2D(uTex, vUv * uPatchK + vec2(uTime * 0.004, 0.0)).b;
      float lit = smoothstep(0.42, 0.85, blob) * (0.65 + 0.35 * uPulse);
      col += uGlowCol * lit * uGlow * (0.5 + 0.8 * fres);
    #endif

    // The gel's edge: a bright meniscus line round each patch and a milky sheen where it is seen at a slant.
    float edge = thick * (1.0 - thick) * 4.0;
    col += vec3(1.0, 0.9, 0.7) * edge * (0.08 + 0.25 * fres) * atten * 2.0;
    col += vec3(1.0, 0.85, 0.62) * thick * fres * 0.18;

    // Fresnel rim: the wall glows where it is seen edge-on, which in a tube is everything far away.
    col += uRimCol * fres * uRim * (0.82 + 0.28 * uPulse);

    // Below the acid's surface the wall is seen through the liquid; a soft glowing line marks the waterline.
    if (uPoolOn > 0.5) {
      float wl = uPoolY + 0.05 * sin(vWorld.x * 1.3 + uTime * 0.8) + 0.04 * sin(vWorld.z * 1.7 - uTime * 0.6);
      float inPool = 1.0 - smoothstep(wl - 0.12, wl + 0.16, vWorld.y);
      col = mix(col, col * vec3(0.6, 0.78, 0.3) + uPoolCol * 0.1, inPool * 0.7);
      float line = exp(-pow((vWorld.y - wl) / 0.13, 2.0));
      col += vec3(1.0, 0.95, 0.65) * line * (0.18 + 0.2 * tx.b) * (1.0 + 0.6 * thick);
    }

    float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
    col = mix(col, uFogCol, clamp(f, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding in the dark gradients
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * The stomach wall material. style (all optional, as tissue.js): tex, rim, glow, fog, fogDen, bump, gloss, spec, rimK, veins, glowK,
 * lit, pool {y, color}, wave {amp, width, from}, breath, patchK, fancy (false on the Pi), uvK; and
 *   valleyAttr (read how deep in a crease each vertex is from the aValley attribute, 0..1, instead of from its colour),
 *   gel (0..1 how thick the mucus coat is), pits (0..1), pitK (pits per uv unit), fold {amp, lobes} (the folds' slow stir), tile (uv.x repeats round).
 */
export function createStomachWallMaterial(style = {}) {
  const c = (v, d) => (v instanceof THREE.Color ? v : new THREE.Color(v ?? d));
  const pool = style.pool, wave = style.wave, fold = style.fold;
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
    uFoldA: { value: fold?.amp ?? 0 }, uFoldK: { value: fold?.lobes ?? 11 }, uTile: { value: style.tile ?? 1 },
    uGel: { value: style.gel ?? 0.8 }, uPits: { value: style.pits ?? 1 }, uPitK: { value: style.pitK ?? 7 }, uPitFar: { value: style.pitFar ?? 20 }, uSheen: { value: style.sheen ?? 1 }, uCrease: { value: style.crease ?? 0.42 },
    uUvK: { value: style.uvK ?? 1 }, uPatchK: { value: new THREE.Vector2(...(style.patchK ?? [0.18, 0.18])) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    defines: { ...(style.fancy === false ? {} : { FANCY: 1 }), ...(style.valleyAttr ? { VALLEY_ATTR: 1 } : {}) },
  });
  mat.userData.tissue = true;
  return mat;
}
