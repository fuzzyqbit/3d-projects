// Entry point: reads ?mute / ?pi / ?touch / ?debug, picks the quality tier, makes the renderer, audio mixer and input, builds the
// worlds, and runs the app: the hub with a live backdrop, and the game modes it starts. pi-boot.js is imported first so it can
// change materials before any is made.
import './render/pi-boot.js';
import * as THREE from 'three';
import { VERSION } from './core/version.js';
import { isPi, frameDue } from './render/pi.js';
import { pickQuality, QUALITY } from './render/quality.js';
import { createMixer, bindPageAudio } from './audio/mix.js';
import { createSfx } from './audio/sfx.js';
import { createActions } from './input/actions.js';
import { attachDesktop } from './input/desktop.js';
import { attachTouch } from './input/touch.js';
import { createApp, registerMode, sharedModes } from './app.js';
import { createHub } from './ui/hub.js';
import { createDebug } from './ui/debug.js';
import { createBackdrop } from './render/backdrop.js';
import { ensureWorldSet } from './render/world-set.js';
import { startJourney } from './journey/journey.js';
import { startDefenders } from './defenders/view.js';

registerMode('journey', startJourney);
registerMode('defenders', startDefenders);

export function boot(search = globalThis.location?.search ?? '') {
  const params = new URLSearchParams(search);
  const touch = matchMedia('(pointer: coarse)').matches || params.has('touch');
  const pi = isPi(search);
  const qualityName = pickQuality({ touch, pi });
  const Q = QUALITY[qualityName];
  document.body.classList.toggle('touch', touch);

  const renderer = new THREE.WebGLRenderer({ antialias: !touch && !Q.post, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.maxPixelRatio) * Q.pixelScale);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('game').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x24080f);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 200);
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  });

  // Audio: silent for ?mute and whenever the page is hidden; starts on the first touch or key press.
  const mixer = createMixer({ muted: false });
  bindPageAudio(mixer, { doc: document, win: window, search });
  const sfx = createSfx(mixer);

  // Input: abstract actions, fed by the keyboard and mouse, or by the touch layer on a phone.
  const actions = createActions();
  const desktop = touch ? null : attachDesktop(renderer.domElement, actions);
  const touchUi = touch ? attachTouch(document.getElementById('touch'), actions) : null;
  if (desktop) renderer.domElement.addEventListener('click', () => desktop.lock());

  // The app: what every mode is handed in `env`, the hub, and the live backdrop behind it.
  const env = { renderer, scene, camera, mixer, sfx, actions, desktop, touchUi, quality: qualityName, qualityName, Q, touch, flags: { mute: params.has('mute'), pi, touch }, ui: document.getElementById('ui'), shared: {} };
  ensureWorldSet(env); // build the tissue now, so the first frames are not a hitch
  const hub = createHub(env.ui, { onPick: (name, options) => app.startMode(name, options), unlockAll: params.has('unlock') });
  const app = createApp({ ui: hub, env, backdrop: createBackdrop(env), registry: sharedModes });
  app.showHub();
  const debug = params.has('debug') ? createDebug(renderer) : null;

  let lastDrawn = 0;
  renderer.setAnimationLoop((now) => {
    if (Q.fpsCap < 60 && !frameDue(now, lastDrawn, Q.fpsCap)) return;
    const dt = Math.min(0.1, Math.max(0, (now - lastDrawn) / 1000));
    lastDrawn = now;
    touchUi?.apply();
    app.update(dt, now);
    renderer.render(scene, camera);
    debug?.tick(now);
  });
  return { ...env, app, version: VERSION };
}

if (typeof document !== 'undefined') window.__game = boot();
