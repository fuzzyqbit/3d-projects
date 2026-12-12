// The camera's kick and shake: the rifle punches the view up a touch on each shot and it settles
// back; blasts nearby add "trauma" that shakes the view and wears off. Drawing only (aim unaffected).

/** Trauma (0..1) a blast of `radius` adds at `dist` metres: full inside the blast, nothing ~8 radii out. */
export function shakeFor(dist, radius = 5, power = 1) {
  const far = radius * 8;
  if (dist >= far) return 0;
  const k = dist <= radius ? 1 : 1 - (dist - radius) / (far - radius);
  return Math.min(1, power * k * (0.35 + 0.65 * k));
}

// Smooth noise: a few incommensurate sines, so the shake wanders rather than buzzes.
const wob = (t, a, b, c) => (Math.sin(t * a) + Math.sin(t * b + 1.3) * 0.6 + Math.sin(t * c + 2.1) * 0.35) / 1.95;

export function createCamFx() {
  let pitch = 0, yaw = 0, back = 0, trauma = 0, t = 0;
  const out = { pitch: 0, yaw: 0, roll: 0, dx: 0, dy: 0, dz: 0, back: 0 };
  return {
    /** One shot's kick; strength 1 from the hip, less aiming down the sights. */
    recoil(strength = 1) {
      pitch = Math.min(0.08, pitch + 0.016 * strength * (0.85 + Math.random() * 0.3));
      yaw += (Math.random() - 0.5) * 0.008 * strength;
      back = Math.min(0.12, back + 0.035 * strength);
    },
    addTrauma(k) { trauma = Math.min(1, trauma + k); },
    get trauma() { return trauma; },
    /** Advance by dt; returns the offsets to put on the camera this frame. */
    update(dt) {
      t += dt;
      const r = Math.exp(-dt * 13);
      pitch *= r; yaw *= r; back *= Math.exp(-dt * 18);
      trauma = Math.max(0, trauma - dt * 1.3);
      const s = trauma * trauma, f = 26;
      out.pitch = pitch + s * 0.035 * wob(t * f, 1, 1.7, 2.9);
      out.yaw = yaw + s * 0.035 * wob(t * f, 1.3, 2.3, 3.1);
      out.roll = s * 0.05 * wob(t * f, 0.9, 1.9, 3.7);
      out.dx = s * 0.14 * wob(t * f, 1.1, 2.1, 3.3);
      out.dy = s * 0.14 * wob(t * f, 0.8, 1.6, 2.7);
      out.dz = s * 0.1 * wob(t * f, 1.2, 2.5, 3.9);
      out.back = back;
      return out;
    },
    reset() { pitch = yaw = back = trauma = 0; },
  };
}
