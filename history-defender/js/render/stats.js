// ?stats: frame rate, draw calls (all of a frame's renders, and the scene's own), triangles and
// geometries, refreshed twice a second. `last` is readable for scripted checks.
export function createStats(renderer, { quality = '', sceneCalls = () => 0 } = {}) {
  const el = document.createElement('div');
  el.className = 'stats';
  document.body.appendChild(el);
  let frames = 0, t0 = performance.now(), last = { calls: 0, sceneCalls: 0, triangles: 0, fps: 0 };
  return {
    el,
    get last() { return last; },
    frame() {
      frames++;
      const now = performance.now();
      if (now - t0 < 500) return;
      const info = renderer.info.render;
      last = { calls: info.calls, sceneCalls: sceneCalls(), triangles: info.triangles, fps: Math.round((frames * 1000) / (now - t0)), pixelRatio: renderer.getPixelRatio() };
      el.textContent = `${last.fps} fps · ${last.calls} draw calls (${last.sceneCalls} scene) · ${(last.triangles / 1000).toFixed(1)}k triangles · ${renderer.info.memory.geometries} geometries · ${quality} ×${last.pixelRatio}`;
      frames = 0; t0 = now;
    },
  };
}
