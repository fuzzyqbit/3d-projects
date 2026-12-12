// Puts the camera on the ship: at the path's frame for t, drifted a little inside the tube, looking along the path turned by the
// player's free look, with a slow float and sway so it feels like riding something alive.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3();

/** place(camera, frame, {offset:{x,y}, look:{yaw,pitch}, time, scale}) - scale shrinks the drift in narrow places. */
export function placeCamera(camera, frame, { offset = { x: 0, y: 0 }, look = { yaw: 0, pitch: 0 }, time = 0, scale = 1 } = {}) {
  const fx = Math.sin(time * 0.5) * 0.14 * scale, fy = Math.cos(time * 0.37) * 0.11 * scale;
  const ox = offset.x * scale + fx, oy = offset.y * scale + fy;
  _r.set(...frame.right); _u.set(...frame.up); _b.set(...frame.dir).negate();
  camera.position.set(
    frame.pos[0] + frame.right[0] * ox + frame.up[0] * oy,
    frame.pos[1] + frame.right[1] * ox + frame.up[1] * oy,
    frame.pos[2] + frame.right[2] * ox + frame.up[2] * oy,
  );
  _m.makeBasis(_r, _u, _b);
  camera.quaternion.setFromRotationMatrix(_m);
  camera.rotateY(look.yaw);
  camera.rotateX(look.pitch);
  camera.rotateZ(Math.sin(time * 0.3) * 0.025);
  camera.updateMatrixWorld(true);
}
