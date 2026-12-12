// The opening scene's pictures: the person standing on a round stage, the ship hovering beside them (then shrinking and flying
// into the open mouth), the shrink-ray rings, and a soft backdrop. Drawn in the mouth's own frame, placed on the ride's first
// frame so the person's mouth is exactly where the mouth tube begins. apply(u, time) poses everything for u along the intro
// (journey/intro.js); the camera is moved by the caller. About six draw calls, all cheap.
import * as THREE from 'three';
import { buildHuman } from './human.js';
import { buildShip } from './ship.js';
import { createShrinkFx } from './shrink-fx.js';
import { introState, shipPlacement, SHIP_FRAME } from '../journey/intro.js';

function gradientTexture() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const g = cv.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5d83c9'); grad.addColorStop(0.55, '#9fb9e4'); grad.addColorStop(1, '#f1d9d2');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** frame: the ride's frame at t=0 ({pos, right, up, dir}). */
export function createIntroView({ scene, tier, frame }) {
  const group = new THREE.Group();
  group.name = 'intro';
  group.position.set(...frame.pos);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...frame.right), new THREE.Vector3(...frame.up), new THREE.Vector3(...frame.dir).negate()));
  const human = buildHuman(tier);
  const ship = buildShip();
  const fx = createShrinkFx();
  group.add(human.group, ship.mesh);
  const bg = gradientTexture();
  let prevBg = null, shown = false;
  const nose = new THREE.Vector3(...SHIP_FRAME.goal).sub(new THREE.Vector3(...SHIP_FRAME.home)).normalize();
  const noseQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), nose);
  const _w = new THREE.Vector3(), _p = new THREE.Vector3();

  return {
    group, human, ship,
    show() {
      if (shown) return;
      shown = true;
      scene.add(group, fx.mesh);
      prevBg = scene.background; scene.background = bg;
    },
    hide() {
      if (!shown) return;
      shown = false;
      scene.remove(group, fx.mesh);
      scene.background = prevBg;
      fx.mesh.visible = false;
    },
    get shown() { return shown; },
    /** Pose the scene for u (0..1) at `time` seconds; the camera is only needed to face the rings at it. */
    apply(u, time, camera) {
      const st = introState(u), sp = shipPlacement(u);
      human.update(time, st.open);
      ship.mesh.visible = sp.visible;
      const bob = Math.sin(time * 1.7) * 0.5 * sp.scale;
      ship.mesh.position.set(sp.pos[0], sp.pos[1] + bob, sp.pos[2]);
      ship.mesh.scale.setScalar(Math.max(sp.scale, 1e-3));
      ship.mesh.quaternion.copy(noseQ);
      ship.mesh.rotateZ(Math.sin(time * 1.1) * 0.08);
      group.updateMatrixWorld(true);
      _w.copy(ship.mesh.position); group.localToWorld(_w);
      fx.update(time, _w, 4 + 36 * sp.scale, sp.visible ? st.ringFx : 0, camera);
    },
    /** The ship's place on screen, for its tag: {x, y (pixels), on (in front of the camera and in view)}. */
    shipOnScreen(camera, w, h) {
      _p.copy(ship.mesh.position); group.localToWorld(_p);
      _p.project(camera);
      return { x: (_p.x * 0.5 + 0.5) * w, y: (1 - (_p.y * 0.5 + 0.5)) * h, on: ship.mesh.visible && _p.z > -1 && _p.z < 1 && Math.abs(_p.x) < 1.05 && Math.abs(_p.y) < 1.05 };
    },
    dispose() {
      this.hide();
      human.dispose(); ship.dispose(); fx.dispose(); bg.dispose();
    },
  };
}
