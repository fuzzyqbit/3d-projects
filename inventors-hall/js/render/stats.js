// ?stats: frame rate, draw calls (all of a frame's renders, and the scene's own), triangles and
// geometries, refreshed twice a second. `last` is readable for scripted checks. It also times the
// frame's steps: begin() at the top of a frame, then mark('name') after each step; `last.ms` is each
// step's average time in milliseconds over the window, and `last.cpu` their sum (the frame's own
// JavaScript time, which is what a small computer's one busy thread pays for).
export function createStats(renderer, { quality = '', sceneCalls = () => 0 } = {}) {
  const el = document.createElement('div');
  el.className = 'stats';
  document.body.appendChild(el);
  let frames = 0, t0 = performance.now(), last = { calls: 0, sceneCalls: 0, triangles: 0, fps: 0, ms: {}, cpu: 0 };
  let tPrev = 0, sums = {};
  return {
    el,
    get last() { return last; },
    /** The start of a frame's work. */
    begin() { tPrev = performance.now(); },
    /** The end of a step of it. */
    mark(name) { const t = performance.now(); sums[name] = (sums[name] ?? 0) + (t - tPrev); tPrev = t; },
    frame() {
      frames++;
      const now = performance.now();
      if (now - t0 < 500 && frames < 120) return; // (scripted runs step many frames at once)
      const info = renderer.info.render;
      const ms = {};
      let cpu = 0;
      for (const k of Object.keys(sums)) { ms[k] = Math.round((sums[k] / frames) * 100) / 100; cpu += sums[k] / frames; }
      last = { calls: info.calls, sceneCalls: sceneCalls(), triangles: info.triangles, fps: Math.round((frames * 1000) / (now - t0)), pixelRatio: renderer.getPixelRatio(), ms, cpu: Math.round(cpu * 100) / 100 };
      el.textContent = `${last.fps} fps · ${last.cpu} ms cpu · ${last.calls} draw calls (${last.sceneCalls} scene) · ${(last.triangles / 1000).toFixed(1)}k triangles · ${renderer.info.memory.geometries} geometries · ${quality} ×${last.pixelRatio}`;
      frames = 0; t0 = now; sums = {};
    },
  };
}
