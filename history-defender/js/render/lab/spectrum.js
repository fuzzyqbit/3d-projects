// Newton's prism: a sunbeam through a small hole in the shutter, a glass prism, and the band of
// colours it throws on the far wall, about five times longer than it is wide, red at the end bent
// least and violet at the end bent most (red, orange, yellow, green, blue, indigo, violet). A
// second prism turned the other way gathers the colours back into a round white spot.
// Ruling: the wall is nearer than Newton's 22 feet so it fits the room; the band keeps his shape
// (13¼ by 2⅝ inches, about 5 : 1) and his order of colours, and the game says the throw is shortened.
import * as THREE from 'three';
import { ORDER, glassPair, glassMeshes, brass, wood, woodBox, blackLac } from './glass.js';

/** Approximate sRGB of a wavelength (nm), after Bruton; used for the band and the fan of light. */
export function wavelengthRGB(nm) {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 700) { r = 1; }
  const f = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 680 ? 0.3 + 0.7 * (700 - nm) / 20 : 1;
  return [r * f, g * f, b * f];
}
/** The band's colours from the end bent least to the end bent most. */
export const BAND_ORDER = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];

const BAND_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// u along the band (0 = red end, bent least), v across it. mode 0: the band; 1: a white spot.
const BAND_FS = `uniform float uOn, uMode, uTime; varying vec2 vUv;
  vec3 wl(float nm) {
    vec3 c = vec3(0.0);
    if (nm < 440.0) c = vec3(-(nm - 440.0) / 60.0, 0.0, 1.0);
    else if (nm < 490.0) c = vec3(0.0, (nm - 440.0) / 50.0, 1.0);
    else if (nm < 510.0) c = vec3(0.0, 1.0, -(nm - 510.0) / 20.0);
    else if (nm < 580.0) c = vec3((nm - 510.0) / 70.0, 1.0, 0.0);
    else if (nm < 645.0) c = vec3(1.0, -(nm - 645.0) / 65.0, 0.0);
    else c = vec3(1.0, 0.0, 0.0);
    float f = nm < 420.0 ? 0.3 + 0.7 * (nm - 380.0) / 40.0 : nm > 680.0 ? 0.3 + 0.7 * (700.0 - nm) / 20.0 : 1.0;
    return pow(c * f, vec3(2.2));
  }
  void main() {
    vec2 q = vUv - 0.5;
    vec3 col; float a;
    if (uMode < 0.5) {
      // The image of the Sun's disc smeared out: rounded ends, soft edges, a long band.
      float len = 0.5, wid = 0.1;
      float x = clamp(q.x, -len + wid, len - wid);
      float d = length(vec2(q.x - x, q.y)) / wid;
      a = smoothstep(1.0, 0.82, d);
      float t = clamp((q.x + len) / (2.0 * len), 0.0, 1.0);
      // The colours run continuously along the band, each the image of the Sun's disc, overlapping.
      col = wl(mix(690.0, 405.0, t)) * 1.15;
      col += vec3(0.05) * smoothstep(0.6, 0.0, abs(t - 0.45));
    } else {
      float d = length(q) / 0.1;
      a = smoothstep(1.0, 0.8, d);
      col = vec3(1.0, 0.97, 0.9);
    }
    float shimmer = 0.97 + 0.03 * sin(uTime * 1.7);
    vec3 c = col * a * uOn * 1.5 * shimmer;
    gl_FragColor = vec4(c, 1.0);
  }`;

const BEAM_FS = `uniform vec3 uCol; uniform float uOn, uTime; varying vec2 vUv;
  void main() { float e = 1.0 - abs(vUv.y * 2.0 - 1.0); float dust = 0.9 + 0.1 * sin(vUv.x * 23.0 + uTime * 0.6) * sin(vUv.x * 9.0 - uTime * 0.4);
    gl_FragColor = vec4(uCol * pow(e, 2.5) * uOn * dust * 0.6, 1.0); }`;

function ribbon(a, b, width, up) {
  const g = new THREE.BufferGeometry();
  const side = new THREE.Vector3().subVectors(b, a).cross(up).normalize().multiplyScalar(width / 2);
  const p = [a.clone().add(side), a.clone().sub(side), b.clone().add(side), b.clone().sub(side)];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(v => [v.x, v.y, v.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  return g;
}

/**
 * createPrism({hole, prism, screen}) local points: the hole in the shutter, the prism's centre on the
 * bench, the middle of the band on the screen. Returns {group, shine('band'|'white'|'off'), on, update(dt, t), dispose()}.
 */
export function createPrism({ hole, prism, screen, screenNormal = new THREE.Vector3(1, 0, 0), models = null }) {
  const group = new THREE.Group();
  group.name = 'newton-prism';
  // The prism and its shutter: the glassware model when there is one (models.main, models.second),
  // else a plain prism of our own and a dark shutter board.
  let pg = null, second;
  if (models) {
    group.add(models.main);
    second = models.second;
    second.position.set(prism.x - 0.16, prism.y - 0.2, prism.z + 0.14);
    group.add(second);
  } else {
    // The shutter: a dark board on the window, with its quarter-inch hole.
    const shutter = woodBox(blackLac(), 0.02, 0.7, 0.5, hole.x + 0.012, hole.y - 0.35, hole.z);
    group.add(shutter);
    // The prism: an equilateral glass prism lying along z, apex up, on a brass stand.
    const tri = new THREE.Shape();
    const s = 0.03;
    tri.moveTo(-s, -s * 0.58); tri.lineTo(s, -s * 0.58); tri.lineTo(0, s * 1.15); tri.closePath();
    pg = new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 }).translate(0, 0, -0.05);
    const glass = glassMeshes(pg, glassPair({ tint: 0xeef6f2, edge: 0.9, base: 0.1 }));
    glass.position.copy(prism);
    group.add(glass);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, prism.y - s * 0.58 - 0.92, 8), brass());
    stand.position.set(prism.x, (prism.y - s * 0.58 + 0.92) / 2, prism.z); group.add(stand);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.012, 20), brass()); foot.position.set(prism.x, 0.926, prism.z); group.add(foot);
    // A second prism, turned the other way, standing ready beside it.
    second = glassMeshes(pg.clone(), glassPair({ tint: 0xeef6f2, edge: 0.9, base: 0.1 }));
    second.rotation.z = Math.PI;
    second.position.set(prism.x - 0.16, prism.y, prism.z + 0.12);
    group.add(second);
  }
  const secondHome = second.position.clone(), secondUse = models ? new THREE.Vector3(prism.x - 0.09, prism.y - 0.2, prism.z) : new THREE.Vector3(prism.x - 0.09, prism.y - 0.004, prism.z);
  // The screen of white paper on its board, where the band falls.
  const board = woodBox(wood(), 0.02, 0.9, 0.6, screen.x - screenNormal.x * 0.012, screen.y - 0.45, screen.z);
  group.add(board);
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xece4d2, roughness: 0.95 });
  const paperMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.85), paperMat);
  paperMesh.position.copy(screen).addScaledVector(screenNormal, 0.0015); paperMesh.lookAt(screen.clone().add(screenNormal));
  group.add(paperMesh);
  // The band: a quad on the paper, long side vertical, red (bent least) at the top.
  const bu = { uOn: { value: 0 }, uMode: { value: 0 }, uTime: { value: 0 } };
  const band = new THREE.Mesh(new THREE.PlaneGeometry(0.34 * 1.0, 0.34 * 1.0), new THREE.ShaderMaterial({ vertexShader: BAND_VS, fragmentShader: BAND_FS, uniforms: bu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  band.position.copy(screen).addScaledVector(screenNormal, 0.003);
  band.lookAt(band.position.clone().add(screenNormal));
  band.rotateZ(-Math.PI / 2); // the band's length (u) runs up the wall; u = 0 (red) at the top
  band.renderOrder = ORDER.air;
  group.add(band);
  // The beam from the hole to the prism, and the fan of colours from the prism to the band.
  const up = new THREE.Vector3(0, 0, 1);
  const beamU = { uCol: { value: new THREE.Color(1.4, 1.3, 1.1) }, uOn: { value: 0 }, uTime: { value: 0 } };
  const beamMat = new THREE.ShaderMaterial({ vertexShader: BAND_VS, fragmentShader: BEAM_FS, uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(ribbon(hole, prism, 0.016, up), beamMat);
  const beam2 = new THREE.Mesh(ribbon(hole, prism, 0.016, new THREE.Vector3(0, 1, 0)), beamMat);
  beam.renderOrder = beam2.renderOrder = ORDER.air;
  group.add(beam, beam2);
  const fanU = { uOn: { value: 0 }, uTime: { value: 0 }, uMode: { value: 0 } };
  const fanMat = new THREE.ShaderMaterial({
    vertexShader: BAND_VS, uniforms: fanU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    fragmentShader: `uniform float uOn, uMode; varying vec2 vUv;
      vec3 wl(float t) { return t < 0.2 ? mix(vec3(1.0, 0.0, 0.0), vec3(1.0, 0.5, 0.0), t / 0.2) : t < 0.4 ? mix(vec3(1.0, 0.5, 0.0), vec3(1.0, 1.0, 0.0), (t - 0.2) / 0.2)
        : t < 0.6 ? mix(vec3(1.0, 1.0, 0.0), vec3(0.0, 1.0, 0.2), (t - 0.4) / 0.2) : t < 0.8 ? mix(vec3(0.0, 1.0, 0.2), vec3(0.1, 0.2, 1.0), (t - 0.6) / 0.2) : mix(vec3(0.1, 0.2, 1.0), vec3(0.5, 0.0, 0.9), (t - 0.8) / 0.2); }
      void main() { float e = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        vec3 c = uMode < 0.5 ? wl(1.0 - vUv.y) : vec3(1.0, 0.97, 0.9);
        gl_FragColor = vec4(c * e * uOn * 0.12 * (0.4 + vUv.x), 1.0); }`,
  });
  // The fan: from a point at the prism to the band's length on the screen (top = red).
  const fanGeo = new THREE.BufferGeometry();
  const bandHalf = 0.17, bandTop = screen.clone().add(new THREE.Vector3(0, bandHalf, 0)), bandBot = screen.clone().add(new THREE.Vector3(0, -bandHalf, 0));
  const fanPts = [prism.clone(), prism.clone(), bandBot, bandTop];
  fanGeo.setAttribute('position', new THREE.Float32BufferAttribute(fanPts.flatMap(v => [v.x, v.y, v.z]), 3));
  fanGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 0].map((v, i) => (i % 2 === 0 ? v : 1 - v)), 2));
  fanGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const fan = new THREE.Mesh(fanGeo, fanMat);
  fan.renderOrder = ORDER.air;
  group.add(fan);
  let want = 0, on = 0, mode = 0, secondK = 0, secondWant = 0;
  return {
    group,
    get on() { return on; },
    shine(m = 'band') {
      if (m === 'off') { want = 0; return; }
      want = 1; mode = m === 'white' ? 1 : 0; secondWant = m === 'white' ? 1 : 0;
    },
    update(dt, t) {
      on += (want - on) * Math.min(1, dt * 1.6);
      secondK += (secondWant - secondK) * Math.min(1, dt * 2.5);
      second.position.lerpVectors(secondHome, secondUse, secondK);
      for (const u of [bu, beamU, fanU]) { u.uOn.value = on; u.uTime.value = t; }
      bu.uMode.value = mode; fanU.uMode.value = mode;
      band.scale.setScalar(mode ? 1 : 1);
      fan.visible = beam.visible = beam2.visible = band.visible = on > 0.01;
    },
    dispose() { pg?.dispose(); if (!models) second.children.forEach(m => m.geometry.dispose()); band.geometry.dispose(); band.material.dispose(); beam.geometry.dispose(); beam2.geometry.dispose(); beamMat.dispose(); fanGeo.dispose(); fanMat.dispose(); paperMat.dispose(); paperMesh.geometry.dispose(); },
  };
}
