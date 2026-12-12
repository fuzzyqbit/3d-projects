// ?debug: a small overlay with the frame rate, frame time, draw calls and triangles, to check the Pi budget on a laptop (?pi&debug).
export function createDebug(renderer, { doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'debug';
  doc.body.append(el);
  let frames = 0, acc = 0, last = 0, shown = 0;
  return {
    tick(now) {
      frames++;
      if (last) acc += now - last;
      last = now;
      if (now - shown < 500) return;
      shown = now;
      const i = renderer.info;
      el.textContent = `${(1000 * frames / Math.max(1, acc)).toFixed(0)} fps  ${(acc / Math.max(1, frames)).toFixed(1)} ms\ncalls ${i.render.calls}  tris ${i.render.triangles}\ngeoms ${i.memory.geometries}  tex ${i.memory.textures}`;
      frames = 0; acc = 0;
    },
  };
}
