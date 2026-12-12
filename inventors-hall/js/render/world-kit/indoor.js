// Inside a room the light is the room's own. A world lights its room with the open day's light: its
// sky's fill (the hemisphere light) and the daylight's ambient and reflections (the scene's
// environment), which the room's walls and roof would keep out; the sun still comes in at the
// windows and doors. While the walker is in the room these are eased down to a share of what the
// page set (and the fill tinted toward the room's own colours, if given), and given back outside.
// Whatever the page sets meanwhile (a change of room, the prism's shutter) is the new outdoor level.
import * as THREE from 'three';

/**
 * How far into room's box a point is, 0..1: 1 inside its walls and under its roof, falling to 0
 * `margin` metres out from the walls (through a door) or above the roof. p: {x, y?, z} or null.
 */
export function roomInside(room, margin = 2.2) {
  const R = room.size;
  return (p) => {
    if (!p) return 0;
    const d = Math.hypot(Math.max(R.x0 - 0.1 - p.x, 0, p.x - R.x1 - 0.1), Math.max(R.z0 - 0.1 - p.z, 0, p.z - R.z1 - 0.1)) + Math.max(0, (p.y ?? 0) - R.height) * 2;
    return Math.max(0, Math.min(1, 1 - d / margin));
  };
}

/**
 * The indoor light for a world: {update(node, t, p), reset()}. Call update every frame with any
 * node in the scene (the world's group), the time and where the walker (or the camera) is; reset
 * on dispose gives back what it found unless the page has set it since.
 * inside(p) -> 0..1: how far into the room p is (roomInside(room), or the world's own).
 * hemi, env: the share of the hemisphere light's intensity and of the environment's kept fully inside.
 * sky, ground: the room's own colours the fill is tinted toward inside (skyMix, groundMix of the way).
 * ease: how fast (per second) it follows the walker in and out; 0 follows at once.
 */
export function indoorLight({ inside, hemi: keepH = 0.4, env: keepE = 0.5, sky = null, ground = null, skyMix = 0.7, groundMix = 0.8, ease = 0 }) {
  let light = null, scene = null, k = 0, lastT = null, baseI = 0, baseE = 1, wroteI = NaN, wroteE = NaN;
  const tint = sky !== null || ground !== null;
  const out = { sky: new THREE.Color(), ground: new THREE.Color() };
  const wrote = { sky: new THREE.Color(), ground: new THREE.Color(), set: false }; // the colours last written
  const room = { sky: new THREE.Color(sky ?? 0), ground: new THREE.Color(ground ?? 0) };
  return {
    update(node, t, p) {
      if (!light) {
        let root = node;
        while (root.parent) root = root.parent;
        if (!root.isScene) return;
        root.traverse((o) => { if (o.isHemisphereLight && !light) light = o; });
        if (!light) return;
        scene = root;
      }
      const want = inside(p);
      if (ease > 0) {
        const dt = lastT === null ? 1 : Math.min(0.2, Math.max(0, t - lastT));
        lastT = t;
        k += (want - k) * Math.min(1, dt * ease);
      } else k = want;
      if (light.intensity !== wroteI) baseI = light.intensity;
      // the colours as the page left them: re-read whenever they are not what was last written here
      // (a change of colour alone, at the same intensity, is the page's too)
      if (!wrote.set || !light.color.equals(wrote.sky) || !light.groundColor.equals(wrote.ground)) { out.sky.copy(light.color); out.ground.copy(light.groundColor); }
      if (scene.environmentIntensity !== wroteE) baseE = scene.environmentIntensity;
      light.intensity = wroteI = baseI * (1 - (1 - keepH) * k);
      scene.environmentIntensity = wroteE = baseE * (1 - (1 - keepE) * k);
      if (tint) {
        light.color.copy(out.sky);
        if (sky !== null) light.color.lerp(room.sky, skyMix * k);
        light.groundColor.copy(out.ground);
        if (ground !== null) light.groundColor.lerp(room.ground, groundMix * k);
      }
      wrote.sky.copy(light.color); wrote.ground.copy(light.groundColor); wrote.set = true;
    },
    reset() {
      if (light && light.intensity === wroteI) light.intensity = baseI;
      if (light && tint && light.color.equals(wrote.sky) && light.groundColor.equals(wrote.ground)) { light.color.copy(out.sky); light.groundColor.copy(out.ground); }
      if (scene && scene.environmentIntensity === wroteE) scene.environmentIntensity = baseE;
    },
  };
}
