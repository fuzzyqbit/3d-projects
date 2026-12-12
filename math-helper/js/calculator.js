// Tiny calculator: validated input → Function() eval. Local-only, no transport
// risk. Trig in degrees. Allowed: digits, + - * / ( ) . ^ space, lowercase
// idents pi/e/sqrt/sin/cos/tan.

const ALLOWED = /^[\s\d+\-*/().^a-z]+$/;

export function calcEval(expr) {
  if (typeof expr !== "string" || !expr.trim()) return { ok: false, msg: "" };
  if (!ALLOWED.test(expr)) return { ok: false, msg: "bad chars" };
  // Reject identifiers we don't recognize.
  const idents = expr.match(/[a-z]+/g) || [];
  for (const id of idents) {
    if (!["pi", "e", "sqrt", "sin", "cos", "tan", "abs"].includes(id)) {
      return { ok: false, msg: "bad name" };
    }
  }
  const wrapped = expr
    .replace(/\bpi\b/g, "Math.PI")
    .replace(/\be\b/g, "Math.E")
    .replace(/\bsqrt\b/g, "Math.sqrt")
    .replace(/\babs\b/g, "Math.abs")
    .replace(/\bsin\b/g, "_sin")
    .replace(/\bcos\b/g, "_cos")
    .replace(/\btan\b/g, "_tan")
    .replace(/\^/g, "**");
  try {
    const _sin = (d) => Math.sin(d * Math.PI / 180);
    const _cos = (d) => Math.cos(d * Math.PI / 180);
    const _tan = (d) => Math.tan(d * Math.PI / 180);
    const fn = new Function("_sin", "_cos", "_tan", `return (${wrapped});`);
    const v = fn(_sin, _cos, _tan);
    if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false, msg: "Error" };
    return { ok: true, value: v };
  } catch {
    return { ok: false, msg: "Error" };
  }
}

export function mountCalculator(parent) {
  const root = document.createElement("div");
  root.className = "calculator";
  root.innerHTML = `
    <div class="calc-head">Calculator <span class="dim">(trig in degrees)</span></div>
    <input class="calc-display" type="text" inputmode="text" autocomplete="off">
    <div class="calc-grid">
      ${btnRow(["7","8","9","÷","C"], ["7","8","9","/","__C__"])}
      ${btnRow(["4","5","6","×","⌫"], ["4","5","6","*","__BS__"])}
      ${btnRow(["1","2","3","−","("], ["1","2","3","-","("])}
      ${btnRow(["0",".","**","+",")"], ["0",".","**","+",")"])}
      ${btnRow(["π","√","sin","cos","tan"], ["pi","sqrt(","sin(","cos(","tan("])}
    </div>
    <button class="calc-eq">=</button>
  `;
  parent.appendChild(root);
  const display = root.querySelector(".calc-display");
  root.querySelectorAll("[data-insert]").forEach((b) => {
    b.addEventListener("click", () => {
      display.value += b.dataset.insert;
      display.focus();
    });
  });
  root.querySelectorAll("[data-ctrl]").forEach((b) => {
    b.addEventListener("click", () => {
      const c = b.dataset.ctrl;
      if (c === "C") display.value = "";
      else if (c === "BS") display.value = display.value.slice(0, -1);
      display.focus();
    });
  });
  const evalNow = () => {
    const r = calcEval(display.value);
    display.value = r.ok ? String(Math.round(r.value * 1e6) / 1e6) : (r.msg || "Error");
  };
  root.querySelector(".calc-eq").addEventListener("click", evalNow);
  display.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); evalNow(); }
  });
  return root;
}

function btnRow(labels, inserts) {
  return labels.map((l, i) => {
    const ins = inserts[i];
    if (ins === "__C__") return `<button data-ctrl="C">${l}</button>`;
    if (ins === "__BS__") return `<button data-ctrl="BS">${l}</button>`;
    return `<button data-insert="${ins}">${l}</button>`;
  }).join("");
}
