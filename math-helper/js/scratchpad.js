// Mouse + touch drawing canvas with pen / eraser / clear.

export function mountScratchpad(parent, { width = 720, height = 160 } = {}) {
  const root = document.createElement("div");
  root.className = "scratchpad";
  root.innerHTML = `
    <div class="pad-toolbar">
      <span class="pad-label">Scratchpad — show your work:</span>
      <button class="pad-btn pad-pen pressed" data-tool="pen">Pen</button>
      <button class="pad-btn pad-eraser" data-tool="eraser">Eraser</button>
      <button class="pad-btn pad-clear">Clear</button>
    </div>
    <canvas class="pad-canvas" width="${width}" height="${height}"></canvas>
  `;
  parent.appendChild(root);
  const canvas = root.querySelector(".pad-canvas");
  const ctx = canvas.getContext("2d");
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  let tool = "pen";
  let last = null;
  let drawing = false;

  const setTool = (t) => {
    tool = t;
    root.querySelectorAll("[data-tool]").forEach((b) =>
      b.classList.toggle("pressed", b.dataset.tool === t));
    canvas.style.cursor = t === "pen" ? "crosshair" : "cell";
  };

  const clear = () => ctx.clearRect(0, 0, canvas.width, canvas.height);

  root.querySelectorAll("[data-tool]").forEach((b) =>
    b.addEventListener("click", () => setTool(b.dataset.tool)));
  root.querySelector(".pad-clear").addEventListener("click", clear);

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return { x: p.clientX - r.left, y: p.clientY - r.top };
  };

  const start = (e) => {
    e.preventDefault();
    drawing = true;
    last = pos(e);
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = pos(e);
    if (tool === "pen") {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      ctx.clearRect(p.x - 10, p.y - 10, 20, 20);
    }
    last = p;
  };
  const end = () => { drawing = false; last = null; };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove", move, { passive: false });
  canvas.addEventListener("touchend", end);

  return { root, clear, setTool };
}
