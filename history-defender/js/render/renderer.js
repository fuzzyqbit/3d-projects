// The renderer, the scene, the camera, the light pool and the post chain in one place, so the
// page and the art viewers draw the same way. createRenderer(canvas, quality) returns
// { renderer, scene, camera, post, lighting, render(dt), resize(), time }.
import * as THREE from 'three';
import './light-chunks.js'; // before any shader compiles: lights skip the pixels they do not reach
import { QUALITY } from './quality.js';
import { pi } from './pi.js';
import { createLighting } from './lighting.js';
import { createPost } from './post.js';
import { setSurfaceRenderer } from './surfaces.js';

export function createRenderer(canvas, quality = 'high', { fov = 62 } = {}) {
  const Q = QUALITY[quality];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !Q.post, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  // Pi mode (render/pi.js) draws at a fraction of the screen's pixels: the renderer's own ratio, stretched by the browser.
  const PI = pi();
  const pixelRatio = () => (PI ? PI.pixelRatio : Math.min(globalThis.devicePixelRatio || 1, Q.maxPixelRatio));
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Filmic tone mapping: the renderer's own on low; on high post.js does it.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.info.autoReset = false; // a frame is several renders on high; ?stats counts them all
  setSurfaceRenderer(renderer, quality);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0907);
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 400);
  const lighting = createLighting(scene, renderer, quality);
  const post = createPost(renderer, { enabled: Q.post });
  post.setSize(innerWidth, innerHeight);

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    post.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  // On high, if the frame rate sags below 55 for a couple of seconds, draw at a lower resolution.
  const governor = { t: 0, n: 0 };
  function govern(dt) {
    if (!Q.post || dt > 0.05) return;
    governor.t += dt; governor.n++;
    if (governor.n < 120) return;
    const avg = governor.t / governor.n;
    governor.t = governor.n = 0;
    const pr = renderer.getPixelRatio();
    if (avg > 1 / 55 && pr > 1) { renderer.setPixelRatio(Math.max(1, pr - 0.25)); resize(); }
  }

  const out = {
    renderer, scene, camera, post, lighting, quality, time: 0,
    resize,
    render(dt) {
      out.time += dt;
      renderer.info.reset();
      lighting.update(camera, out.time);
      post.render(scene, camera, out.time);
      govern(dt);
    },
  };
  return out;
}
