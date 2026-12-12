// Problem generators. Each returns { q, ans, explain, draw }.
// `draw` is null or a function (canvas2dContext) => void.

import { Fraction } from "./fraction.js";
import { parseInt2, parseFrac } from "./checks.js";
import {
  drawCircle, drawRectangle, drawRightTriangle, drawTriangle,
} from "./diagrams.js";

function rand(lo, hi) { return Math.floor(Math.random() * (hi - lo + 1)) + lo; }
function choice(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a || 1; }

// ---- arithmetic ----

export function genAddition(diff = "medium") {
  let a, b;
  if (diff === "easy") { a = rand(1, 10); b = rand(1, 10); }
  else if (diff === "hard") { a = rand(50, 500); b = rand(50, 500); }
  else { a = rand(1, 50); b = rand(1, 50); }
  const ans = a + b;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === a - b || u === b - a) hint = " It looks like you subtracted instead of added.";
      else if (u === a * b) hint = " It looks like you multiplied instead of added.";
      else if (u === ans - 1 || u === ans + 1) hint = " You're off by one — recount carefully.";
    }
    return `Add: ${a} + ${b} = ${ans}. Line them up by place value, carry tens where the column overflows.${hint}`;
  };
  return { q: `${a} + ${b} = ?`, ans, explain, draw: null };
}

export function genSubtraction(diff = "medium") {
  let a, b;
  if (diff === "easy") { a = rand(1, 10); b = rand(1, 10); }
  else if (diff === "hard") { a = rand(50, 500); b = rand(50, 500); }
  else { a = rand(1, 50); b = rand(1, 50); }
  if (b > a) [a, b] = [b, a];
  const ans = a - b;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === a + b) hint = " It looks like you added instead of subtracted.";
      else if (u === b - a || u === -ans) hint = " You reversed the order.";
      else if (u === ans - 1 || u === ans + 1) hint = " Off by one — check for a borrow mistake.";
    }
    return `Start with ${a}, take ${b} away: ${a} − ${b} = ${ans}. Borrow from the tens column when a digit underflows.${hint}`;
  };
  return { q: `${a} - ${b} = ?`, ans, explain, draw: null };
}

export function genMultiplication(diff = "medium") {
  let a, b;
  if (diff === "easy") { a = rand(2, 5); b = rand(2, 5); }
  else if (diff === "hard") { a = rand(2, 20); b = rand(2, 20); }
  else { a = rand(2, 12); b = rand(2, 12); }
  const ans = a * b;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === a + b) hint = " It looks like you added instead of multiplied.";
      else if ([ans - a, ans + a, ans - b, ans + b].includes(u)) hint = ` One group off — ${a} × ${b} means ${a} added ${b} times.`;
    }
    return `Multiplication is repeated addition: ${a} added ${b} times. ${a} × ${b} = ${ans}.${hint}`;
  };
  return { q: `${a} × ${b} = ?`, ans, explain, draw: null };
}

export function genDivision(diff = "medium") {
  let b, ans;
  if (diff === "easy") { b = rand(2, 5); ans = rand(2, 5); }
  else if (diff === "hard") { b = rand(2, 20); ans = rand(2, 20); }
  else { b = rand(2, 12); ans = rand(2, 12); }
  const a = b * ans;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === a - b) hint = " You subtracted instead of divided.";
      else if (u === a * b) hint = " You multiplied instead of divided.";
      else if (u !== 0 && Math.floor(a / u) === b && u !== ans) hint = " Swapped divisor and quotient.";
    }
    return `Ask: ${b} times what equals ${a}? Since ${b} × ${ans} = ${a}, ${a} ÷ ${b} = ${ans}.${hint}`;
  };
  return { q: `${a} ÷ ${b} = ?`, ans, explain, draw: null };
}

export function genNegatives(diff = "medium") {
  let lo, hi;
  if (diff === "easy") { lo = -10; hi = 10; }
  else if (diff === "hard") { lo = -50; hi = 50; }
  else { lo = -20; hi = 20; }
  const a = rand(lo, hi), b = rand(lo, hi);
  const op = choice(["+", "-"]);
  const ans = op === "+" ? a + b : a - b;
  const expr = `(${a}) ${op} (${b})`;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null && u === -ans) hint = " Sign flipped — careful with double negatives.";
    const body = op === "+"
      ? `Same signs: add magnitudes, keep sign. Different signs: subtract, keep sign of larger. ${a} + ${b} = ${ans}.`
      : `Subtracting is adding the opposite: ${a} − (${b}) = ${a} + (${-b}) = ${ans}.`;
    return body + hint;
  };
  return { q: `Evaluate  ${expr}`, ans, explain, draw: null };
}

export function genPemdas(diff = "medium") {
  const op1 = choice(["+", "-"]);
  const op2 = choice(["*", "/"]);
  let lo, hi;
  if (diff === "easy") { lo = 2; hi = 9; }
  else if (diff === "hard") { lo = 2; hi = 20; }
  else { lo = 2; hi = 12; }
  const a = rand(lo, hi);
  const c = rand(2, 6);
  const b = op2 === "/" ? rand(2, 6) * c : rand(lo, hi);
  const second = op2 === "*" ? b * c : Math.floor(b / c);
  const ans = op1 === "+" ? a + second : a - second;
  const sym = { "*": "×", "/": "÷", "+": "+", "-": "−" };
  const expr = `${a} ${op1} ${b} ${op2} ${c}`;
  const explain = (user) => {
    return `Order of operations: do ${sym[op2]} first. ${b} ${sym[op2]} ${c} = ${second}. Then ${a} ${sym[op1]} ${second} = ${ans}.`;
  };
  return { q: `Evaluate  ${expr}`, ans, explain, draw: null };
}

// ---- fractions ----

export function genAddFractions(diff = "medium") {
  let dLo = 2, dHi = 9;
  if (diff === "easy") { dHi = 5; }
  else if (diff === "hard") { dHi = 12; }
  const d1 = rand(dLo, dHi), d2 = rand(dLo, dHi);
  const n1 = rand(1, d1 - 1), n2 = rand(1, d2 - 1);
  const result = new Fraction(n1, d1).add(new Fraction(n2, d2));
  const lcd = d1 * d2 / gcd(d1, d2);
  const nn1 = n1 * (lcd / d1), nn2 = n2 * (lcd / d2);
  const explain = (user) => {
    const u = parseFrac(user);
    let hint = "";
    if (u) {
      if (u.equals(new Fraction(n1 + n2, d1 + d2))) hint = " Don't add numerators and denominators straight across — find a common denominator first.";
      else if (u.equals(new Fraction(nn1 + nn2, lcd)) && !u.equals(result)) hint = " Arithmetic was right but the final fraction isn't simplified.";
    }
    return `LCD of ${d1} and ${d2} is ${lcd}. Rewrite: ${n1}/${d1} = ${nn1}/${lcd}, ${n2}/${d2} = ${nn2}/${lcd}. Add numerators: ${nn1 + nn2}/${lcd} = ${result}.${hint}`;
  };
  return { q: `${n1}/${d1} + ${n2}/${d2} = ?   (enter as a/b)`, ans: result, explain, draw: null };
}

export function genSimplify(diff = "medium") {
  let numHi = 9, denHi = 12, multHi = 5;
  if (diff === "easy") { numHi = 5; denHi = 6; multHi = 3; }
  else if (diff === "hard") { numHi = 12; denHi = 15; multHi = 6; }
  const base = new Fraction(rand(1, numHi), rand(2, denHi));
  const mult = rand(2, multHi);
  const n = base.n * mult, d = base.d * mult;
  const g = gcd(n, d);
  const explain = (user) => {
    const u = parseFrac(user);
    let hint = "";
    if (u && u.equals(new Fraction(n, d)) && !u.equals(base)) hint = " You wrote the original back — divide top and bottom by the GCD.";
    return `GCD of ${n} and ${d} is ${g}. Divide: ${n}÷${g} = ${base.n}, ${d}÷${g} = ${base.d}. Simplified: ${base}.${hint}`;
  };
  return { q: `Simplify ${n}/${d}   (enter as a/b)`, ans: base, explain, draw: null };
}

// ---- algebra ----

export function genSolveLinear(diff = "medium") {
  let a, x, b;
  if (diff === "easy") { a = rand(2, 5); x = rand(-5, 5); b = rand(-5, 5); }
  else if (diff === "hard") { a = rand(2, 12); x = rand(-15, 15); b = rand(-15, 15); }
  else { a = rand(2, 9); x = rand(-9, 9); b = rand(-9, 9); }
  const c = a * x + b;
  const sign = b >= 0 ? "+" : "-";
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === c - b) hint = " Forgot to divide by the coefficient of x.";
      else if (u === c + b) hint = " Added b instead of subtracting — move the constant first.";
    }
    return `Subtract ${b} from both sides: ${a}x = ${c - b}. Divide by ${a}: x = ${c - b} ÷ ${a} = ${x}. Check: ${a}(${x}) ${sign} ${Math.abs(b)} = ${c}. ✓${hint}`;
  };
  return { q: `Solve  ${a}x ${sign} ${Math.abs(b)} = ${c}    (find x)`, ans: x, explain, draw: null };
}

export function genEvaluate(diff = "medium") {
  let a, b, x;
  if (diff === "easy") { a = rand(2, 4); b = rand(-5, 5); x = rand(-3, 3); }
  else if (diff === "hard") { a = rand(2, 12); b = rand(-15, 15); x = rand(-10, 10); }
  else { a = rand(2, 6); b = rand(-9, 9); x = rand(-5, 5); }
  const sign = b >= 0 ? "+" : "-";
  const ans = a * x + b;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === (a + x) * b || u === (a + x) + b) hint = " Order of operations: multiply before you add.";
      else if (u === a * (x + b)) hint = " You added b to x before multiplying.";
    }
    return `Substitute x = ${x}: ${a}(${x}) ${sign} ${Math.abs(b)}. Multiply: ${a} × ${x} = ${a * x}. Add: ${a * x} + (${b}) = ${ans}.${hint}`;
  };
  return { q: `Evaluate  ${a}x ${sign} ${Math.abs(b)}  when x = ${x}`, ans, explain, draw: null };
}

export function genExponent(diff = "medium") {
  let base, exp;
  if (diff === "easy") { base = rand(2, 5); exp = rand(2, 3); }
  else if (diff === "hard") { base = rand(2, 10); exp = rand(2, 6); }
  else { base = rand(2, 7); exp = rand(2, 4); }
  const ans = Math.pow(base, exp);
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === base * exp) hint = ` You multiplied — but ${base}^${exp} means ${base} multiplied by itself ${exp} times.`;
      else if (u === base + exp) hint = " You added — exponent means repeated multiplication.";
    }
    const chain = Array(exp).fill(base).join(" × ");
    return `${base}^${exp} = ${chain} = ${ans}.${hint}`;
  };
  return { q: `${base}^${exp} = ?`, ans, explain, draw: null };
}

export function genSqrt(diff = "medium") {
  let base;
  if (diff === "easy") base = rand(2, 8);
  else if (diff === "hard") base = rand(10, 25);
  else base = rand(3, 15);
  const n = base * base;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null && u * u !== n) hint = " Try squaring your answer and see if you get the original.";
    return `√${n} = ${base}, because ${base} × ${base} = ${n}.${hint}`;
  };
  return { q: `√${n} = ?`, ans: base, explain, draw: null };
}

export function genPercent(diff = "medium") {
  let pct, whole;
  if (diff === "easy") {
    pct = choice([10, 25, 50, 75, 100]);
    whole = choice([20, 40, 60, 80, 100]);
  } else if (diff === "hard") {
    pct = rand(1, 99);
    whole = rand(10, 500);
  } else {
    pct = choice([10, 20, 25, 30, 40, 50, 60, 75]);
    whole = choice([20, 40, 50, 80, 100, 200]);
  }
  const ans = Math.round((pct * whole / 100) * 100) / 100;
  const explain = (user) => {
    const u = parseFloat(user);
    let hint = "";
    if (!Number.isNaN(u)) {
      if (Math.abs(u - pct) < 0.01) hint = " You returned the percentage itself — multiply by the whole too.";
      else if (Math.abs(u - whole) < 0.01) hint = " You returned the whole.";
    }
    return `${pct}% of ${whole} = (${pct} / 100) × ${whole} = ${pct / 100} × ${whole} = ${ans}.${hint}`;
  };
  return { q: `What is ${pct}% of ${whole}?`, ans, explain, draw: null };
}

// ---- geometry ----

export function genAreaRect(diff = "medium") {
  let w, h;
  if (diff === "easy") { w = rand(2, 8); h = rand(2, 8); }
  else if (diff === "hard") { w = rand(5, 30); h = rand(5, 30); }
  else { w = rand(2, 15); h = rand(2, 15); }
  const ans = w * h;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === 2 * (w + h)) hint = " You computed perimeter (2w + 2h), not area.";
      else if (u === w + h) hint = " You added the sides instead of multiplying.";
    }
    return `Area = w × h = ${w} × ${h} = ${ans}.${hint}`;
  };
  return {
    q: `Area of rectangle: width ${w}, height ${h}`,
    ans, explain,
    draw: (ctx) => drawRectangle(ctx, w, h),
  };
}

export function genAreaTriangle(diff = "medium") {
  let lo = 2, hi = 14;
  if (diff === "easy") { hi = 8; }
  else if (diff === "hard") { lo = 4; hi = 24; }
  let b, h;
  while (true) {
    b = rand(lo, hi); h = rand(lo, hi);
    if ((b * h) % 2 === 0) break;
  }
  const ans = (b * h) / 2;
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === b * h) hint = " Forgot to divide by 2 — triangle area is half of b × h.";
      else if (u === b + h) hint = " You added base and height.";
    }
    return `Area = (b × h) ÷ 2 = (${b} × ${h}) ÷ 2 = ${ans}.${hint}`;
  };
  return {
    q: `Area of triangle: base ${b}, height ${h}`,
    ans, explain,
    draw: (ctx) => drawTriangle(ctx, b, h),
  };
}

export function genAreaCircle(diff = "medium") {
  let r;
  if (diff === "easy") r = rand(2, 6);
  else if (diff === "hard") r = rand(7, 20);
  else r = rand(2, 10);
  const ans = Math.round(Math.PI * r * r * 100) / 100;
  const explain = (user) => {
    const u = parseFloat(user);
    let hint = "";
    if (!Number.isNaN(u)) {
      if (Math.abs(u - 2 * Math.PI * r) < 0.1) hint = " You computed circumference (2πr), not area.";
      else if (Math.abs(u - Math.PI * r) < 0.1) hint = " You used r instead of r².";
    }
    return `Area = π × r² = π × ${r * r} ≈ 3.14159 × ${r * r} ≈ ${ans}.${hint}`;
  };
  return {
    q: `Area of circle: radius ${r}. Use π≈3.14159, round to 2 decimals.`,
    ans, explain,
    draw: (ctx) => drawCircle(ctx, r),
  };
}

// ---- trig ----

export function genTrig(diff = "medium") {
  const fns = [
    ["sin", Math.sin], ["cos", Math.cos], ["tan", Math.tan],
  ];
  let choices;
  if (diff === "easy") choices = [0, 30, 45];
  else if (diff === "hard") choices = [0, 30, 45, 60, 90, 120, 135, 150];
  else choices = [0, 30, 45, 60];
  const [name, fn] = choice(fns);
  const deg = choice(choices);
  const val = Math.round(fn(deg * Math.PI / 180) * 1000) / 1000;
  const explain = (user) => {
    let hint = "";
    const u = parseFloat(user);
    if (!Number.isNaN(u)) {
      const sinv = Math.round(Math.sin(deg * Math.PI / 180) * 1000) / 1000;
      const cosv = Math.round(Math.cos(deg * Math.PI / 180) * 1000) / 1000;
      if (name === "sin" && Math.abs(u - cosv) < 0.01) hint = " You may have computed cos instead of sin.";
      else if (name === "cos" && Math.abs(u - sinv) < 0.01) hint = " You may have computed sin instead of cos.";
    }
    return `${name}(${deg}°) ≈ ${val}. Use the unit circle or calculator.${hint}`;
  };
  return { q: `${name}(${deg}°) = ?   Round to 3 decimals.`, ans: val, explain, draw: null };
}

export function genPythagorean(diff = "medium") {
  let pool;
  if (diff === "easy") pool = [[3, 4, 5], [6, 8, 10]];
  else if (diff === "hard") pool = [[8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]];
  else pool = [[3, 4, 5], [5, 12, 13], [6, 8, 10], [8, 15, 17], [9, 12, 15], [7, 24, 25]];
  const [a, b, c] = choice(pool);
  const explain = (user) => {
    const u = parseInt2(user);
    let hint = "";
    if (u !== null) {
      if (u === a + b) hint = " You added the legs — square them first, then take √ of the sum.";
      else if (u === a * a + b * b) hint = " You forgot the final square-root step.";
    }
    return `a² + b² = c². ${a}² + ${b}² = ${a * a} + ${b * b} = ${a * a + b * b}. c = √${a * a + b * b} = ${c}.${hint}`;
  };
  return {
    q: `Right triangle with legs a=${a}, b=${b}. Find hypotenuse c.`,
    ans: c, explain,
    draw: (ctx) => drawRightTriangle(ctx, a, b),
  };
}
