// (Adapted from Boarding Party's post.js; the grade is warmed for lamplight and old timber.)
// The high-quality frame: the scene drawn into a multisampled HDR target, then ambient occlusion
// from the depth buffer, a soft bloom on everything brighter than white, filmic tone mapping,
// a colour grade, a slight vignette and film grain. Written here (the vendored three.js has no
// postprocessing addons); every pass is one full-screen triangle. On low quality none of this
// runs: the scene goes straight to the screen with the renderer's own ACES tone mapping.
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

function pass(fragmentShader, uniforms) {
  const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(tri, material);
  mesh.frustumCulled = false;
  return { material, mesh, uniforms };
}

const DEPTH = `
  uniform sampler2D tDepth; uniform vec4 proj; // P[0][0], P[1][1], near, far
  float viewZAt(vec2 uv) { float d = texture2D(tDepth, uv).x; float n = proj.z, f = proj.w; return (n * f) / ((f - n) * d - f); }
  vec3 viewPosAt(vec2 uv) { float z = viewZAt(uv); vec2 ndc = uv * 2.0 - 1.0; return vec3(ndc.x * -z / proj.x, ndc.y * -z / proj.y, z); }`;

// Scalable ambient obscurance: samples on a spiral round each pixel, against a normal made from depth.
const AO_FS = `precision highp float; varying vec2 vUv;
  ${DEPTH}
  uniform vec2 texel; uniform float radius, intensity, bias; uniform float frame;
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    vec3 P = viewPosAt(vUv);
    if (-P.z > proj.w * 0.95) { gl_FragColor = vec4(1.0); return; }
    vec3 pr = viewPosAt(vUv + vec2(texel.x, 0.0)), pl = viewPosAt(vUv - vec2(texel.x, 0.0));
    vec3 pu = viewPosAt(vUv + vec2(0.0, texel.y)), pd = viewPosAt(vUv - vec2(0.0, texel.y));
    vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
    vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
    vec3 N = normalize(cross(dx, dy));
    float ssR = radius * proj.y * 0.5 / -P.z;
    float rot = ign(gl_FragCoord.xy) * 6.2831853;
    float sum = 0.0;
    const int S = 12;
    for (int i = 0; i < S; i++) {
      float a = sqrt((float(i) + 0.5) / float(S));
      float ang = float(i) * 2.39996 + rot;
      vec2 off = vec2(cos(ang), sin(ang)) * ssR * a;
      off.x *= texel.y / texel.x;
      vec3 Q = viewPosAt(vUv + off);
      vec3 v = Q - P;
      float vv = dot(v, v), vn = dot(v, N);
      float fall = max(0.0, 1.0 - vv / (radius * radius));
      sum += fall * max(0.0, vn - bias * -P.z * 0.02) / (vv + 0.02);
    }
    float ao = max(0.0, 1.0 - sum * intensity * 2.0 / float(S));
    gl_FragColor = vec4(ao, ao, ao, 1.0);
  }`;
// Depth-aware blur of the occlusion, one axis at a time.
const BLUR_FS = `precision highp float; varying vec2 vUv;
  ${DEPTH}
  uniform sampler2D tAO; uniform vec2 dir;
  void main() {
    float z0 = viewZAt(vUv), sum = 0.0, w = 0.0;
    for (int i = -4; i <= 4; i++) {
      vec2 uv = vUv + dir * float(i);
      float z = viewZAt(uv);
      float k = exp(-float(i * i) / 10.0) * max(0.0, 1.0 - abs(z - z0) / (0.05 * -z0 + 0.05));
      sum += texture2D(tAO, uv).r * k; w += k;
    }
    gl_FragColor = vec4(vec3(sum / max(w, 1e-4)), 1.0);
  }`;
const BRIGHT_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold;
  vec3 tap(vec2 o) { vec3 c = texture2D(tSrc, vUv + o * texel).rgb; if (any(isnan(c)) || any(isinf(c))) return vec3(0.0); float l = max(c.r, max(c.g, c.b)); return c * max(0.0, l - threshold) / max(l, 1e-4); }
  void main() { vec3 c = 0.25 * (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))); gl_FragColor = vec4(min(c, vec3(60.0)), 1.0); }`;
const DOWN_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 0.5;
    c += 0.125 * (texture2D(tSrc, vUv + texel * vec2(-1, -1)).rgb + texture2D(tSrc, vUv + texel * vec2(1, -1)).rgb + texture2D(tSrc, vUv + texel * vec2(-1, 1)).rgb + texture2D(tSrc, vUv + texel * vec2(1, 1)).rgb);
    gl_FragColor = vec4(c, 1.0);
  }`;
const UP_FS = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc, tBase; uniform vec2 texel; uniform float scatter;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
    c += 2.0 * (texture2D(tSrc, vUv + texel * vec2(-1, 0)).rgb + texture2D(tSrc, vUv + texel * vec2(1, 0)).rgb + texture2D(tSrc, vUv + texel * vec2(0, -1)).rgb + texture2D(tSrc, vUv + texel * vec2(0, 1)).rgb);
    c += texture2D(tSrc, vUv + texel * vec2(-1, -1)).rgb + texture2D(tSrc, vUv + texel * vec2(1, -1)).rgb + texture2D(tSrc, vUv + texel * vec2(-1, 1)).rgb + texture2D(tSrc, vUv + texel * vec2(1, 1)).rgb;
    gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 16.0 * scatter, 1.0);
  }`;
// Tone map (ACES fitted, as three's), grade, vignette, grain, and encode to sRGB.
const FINAL_FS = `precision highp float; varying vec2 vUv;
  uniform sampler2D tScene, tAO, tBloom; uniform float exposure, aoStrength, bloomStrength, time, grain, vignette, saturation, contrast;
  uniform vec3 lift, gain; uniform vec2 res; uniform float debugAO;
  vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 color) {
    const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    color *= exposure / 0.6;
    return clamp(O * RRTAndODTFit(I * color), 0.0, 1.0);
  }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    float ao = texture2D(tAO, vUv).r;
    c *= mix(1.0, ao, aoStrength);
    c += texture2D(tBloom, vUv).rgb * bloomStrength;
    c = srgb(aces(c));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, saturation);
    c = (c - 0.5) * contrast + 0.5;
    c = c * gain + lift * (1.0 - c);
    vec2 q = vUv - 0.5; q.x *= res.x / res.y;
    c *= mix(1.0, smoothstep(1.05, 0.25, length(q)), vignette);
    c += (hash(vUv * res + fract(time) * 917.0) - 0.5) * grain;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    if (debugAO > 0.5) gl_FragColor = vec4(vec3(ao), 1.0);
  }`;

export const GRADE = { exposure: 1.1, aoStrength: 0.8, bloomStrength: 0.2, threshold: 1.0, saturation: 0.94, contrast: 1.06, vignette: 0.34, grain: 0.03, lift: [0.016, 0.012, 0.008], gain: [1.04, 1.0, 0.93] };

export function createPost(renderer, { enabled = true, samples = 4 } = {}) {
  const ortho = new THREE.Camera();
  const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  let w = 1, h = 1, sceneRT, aoRT, aoBlurRT, bright, downs = [], ups = [];
  const LEVELS = 5;
  const ao = pass(AO_FS, { tDepth: { value: null }, proj: { value: new THREE.Vector4() }, texel: { value: new THREE.Vector2() }, radius: { value: 1.0 }, intensity: { value: 3.0 }, bias: { value: 1.0 }, frame: { value: 0 } });
  const blur = pass(BLUR_FS, { tDepth: { value: null }, proj: ao.uniforms.proj, tAO: { value: null }, dir: { value: new THREE.Vector2() } });
  const brightP = pass(BRIGHT_FS, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: GRADE.threshold } });
  const down = pass(DOWN_FS, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
  const up = pass(UP_FS, { tSrc: { value: null }, tBase: { value: null }, texel: { value: new THREE.Vector2() }, scatter: { value: 0.85 } });
  const final = pass(FINAL_FS, {
    tScene: { value: null }, tAO: { value: null }, tBloom: { value: null }, exposure: { value: GRADE.exposure }, aoStrength: { value: GRADE.aoStrength },
    bloomStrength: { value: GRADE.bloomStrength }, time: { value: 0 }, grain: { value: GRADE.grain }, vignette: { value: GRADE.vignette },
    saturation: { value: GRADE.saturation }, contrast: { value: GRADE.contrast }, lift: { value: new THREE.Vector3(...GRADE.lift) }, gain: { value: new THREE.Vector3(...GRADE.gain) },
    res: { value: new THREE.Vector2() }, debugAO: { value: 0 },
  });

  function dispose() { for (const t of [sceneRT, aoRT, aoBlurRT, bright, ...downs, ...ups]) t?.dispose(); downs = []; ups = []; }
  function setSize(width, height) {
    const pr = renderer.getPixelRatio();
    w = Math.max(2, Math.floor(width * pr)); h = Math.max(2, Math.floor(height * pr));
    if (!enabled) return;
    dispose();
    sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h) });
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    aoRT = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    aoBlurRT = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    bright = new THREE.WebGLRenderTarget(hw, hh, hdr);
    let lw = hw, lh = hh;
    for (let i = 0; i < LEVELS; i++) {
      lw = Math.max(1, Math.ceil(lw / 2)); lh = Math.max(1, Math.ceil(lh / 2));
      downs.push(new THREE.WebGLRenderTarget(lw, lh, hdr));
      ups.push(new THREE.WebGLRenderTarget(lw, lh, hdr));
    }
    ups.unshift(new THREE.WebGLRenderTarget(hw, hh, hdr)); // the bloom at half size
    final.uniforms.res.value.set(w, h);
  }
  const draw = (p, target) => { renderer.setRenderTarget(target); renderer.render(p.mesh, ortho); };

  return {
    get enabled() { return enabled; },
    setSize,
    /** Draw calls of the scene itself in the last frame (renderer.info counts the passes too). */
    sceneCalls: 0,
    render(scene, camera, time = 0) {
      if (!enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); this.sceneCalls = renderer.info.render.calls; return; }
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      this.sceneCalls = renderer.info.render.calls;
      const pm = camera.projectionMatrix.elements;
      ao.uniforms.proj.value.set(pm[0], pm[5], camera.near, camera.far);
      ao.uniforms.tDepth.value = blur.uniforms.tDepth.value = sceneRT.depthTexture;
      ao.uniforms.texel.value.set(1 / aoRT.width, 1 / aoRT.height);
      draw(ao, aoRT);
      blur.uniforms.tAO.value = aoRT.texture; blur.uniforms.dir.value.set(1 / aoRT.width, 0); draw(blur, aoBlurRT);
      blur.uniforms.tAO.value = aoBlurRT.texture; blur.uniforms.dir.value.set(0, 1 / aoRT.height); draw(blur, aoRT);
      // Bloom: bright parts at half size, down a chain of halvings, and back up with a tent filter.
      brightP.uniforms.tSrc.value = sceneRT.texture; brightP.uniforms.texel.value.set(1 / w, 1 / h); draw(brightP, bright);
      let src = bright;
      for (const d of downs) { down.uniforms.tSrc.value = src.texture; down.uniforms.texel.value.set(1 / src.width, 1 / src.height); draw(down, d); src = d; }
      for (let i = LEVELS - 1; i >= 0; i--) {
        up.uniforms.tSrc.value = src.texture; up.uniforms.texel.value.set(1 / src.width, 1 / src.height);
        up.uniforms.tBase.value = (i === 0 ? bright : downs[i - 1]).texture;
        draw(up, ups[i]); src = ups[i];
      }
      final.uniforms.tScene.value = sceneRT.texture; final.uniforms.tAO.value = aoRT.texture; final.uniforms.tBloom.value = ups[0].texture;
      final.uniforms.time.value = time;
      draw(final, null);
    },
    uniforms: { ao: ao.uniforms, final: final.uniforms, bright: brightP.uniforms, up: up.uniforms },
    dispose,
  };
}
