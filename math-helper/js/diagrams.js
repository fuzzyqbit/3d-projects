// Canvas drawing helpers for geometry topics.

const OUTLINE = "#2a4d7a";
const FILL = "#dbe5f0";
const DIM = "#666";
const RED = "#a04040";

function clear(ctx) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function label(ctx, text, x, y, color = "#000") {
  ctx.font = "12px Helvetica";
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

export function drawRectangle(ctx, w, h) {
  clear(ctx);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const pad = 36;
  const scale = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h);
  const rw = w * scale, rh = h * scale;
  const x0 = (W - rw) / 2, y0 = (H - rh) / 2;
  ctx.strokeStyle = OUTLINE; ctx.fillStyle = FILL; ctx.lineWidth = 2;
  ctx.fillRect(x0, y0, rw, rh);
  ctx.strokeRect(x0, y0, rw, rh);
  label(ctx, `w = ${w}`, x0 + rw / 2, y0 - 12);
  label(ctx, `h = ${h}`, x0 - 22, y0 + rh / 2);
}

export function drawTriangle(ctx, base, h) {
  clear(ctx);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const pad = 36;
  const scale = Math.min((W - 2 * pad) / base, (H - 2 * pad) / h);
  const bw = base * scale, bh = h * scale;
  const cx = W / 2, by = (H + bh) / 2;
  ctx.strokeStyle = OUTLINE; ctx.fillStyle = FILL; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, by);
  ctx.lineTo(cx + bw / 2, by);
  ctx.lineTo(cx, by - bh);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // height line
  ctx.strokeStyle = DIM; ctx.setLineDash([3, 2]);
  ctx.beginPath(); ctx.moveTo(cx, by); ctx.lineTo(cx, by - bh); ctx.stroke();
  ctx.setLineDash([]);
  label(ctx, `base = ${base}`, cx, by + 14);
  label(ctx, `h = ${h}`, cx + 26, by - bh / 2);
}

export function drawCircle(ctx, r) {
  clear(ctx);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const pad = 28;
  const rad = Math.min(W, H) / 2 - pad;
  const cx = W / 2, cy = H / 2;
  ctx.strokeStyle = OUTLINE; ctx.fillStyle = FILL; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = RED;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + rad, cy); ctx.stroke();
  ctx.fillStyle = "#000";
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  label(ctx, `r = ${r}`, cx + rad / 2, cy - 12, RED);
}

export function drawRightTriangle(ctx, a, b) {
  clear(ctx);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const pad = 36;
  const scale = Math.min((W - 2 * pad) / b, (H - 2 * pad) / a);
  const bw = b * scale, bh = a * scale;
  const x0 = (W - bw) / 2, y0 = (H + bh) / 2;
  ctx.strokeStyle = OUTLINE; ctx.fillStyle = FILL; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + bw, y0);
  ctx.lineTo(x0, y0 - bh);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeRect(x0, y0 - 8, 8, 8);
  label(ctx, `b = ${b}`, x0 + bw / 2, y0 + 14);
  label(ctx, `a = ${a}`, x0 - 20, y0 - bh / 2);
  label(ctx, `c = ?`, x0 + bw / 2 + 18, y0 - bh / 2 - 8, RED);
}
