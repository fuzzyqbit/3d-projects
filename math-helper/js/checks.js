import { Fraction } from "./fraction.js";

export function floatEq(userStr, expected, tol = 1e-3) {
  const v = parseFloat(userStr);
  if (Number.isNaN(v)) return null;
  return Math.abs(v - expected) < tol;
}

export function fracEq(userStr, expected) {
  const f = parseFrac(userStr);
  if (!f) return null;
  return f.equals(expected);
}

export const numCheck = (tol = 1e-3) => (u, a) => floatEq(u, a, tol);
export const fracCheck = (u, a) => fracEq(u, a);

export function parseInt2(s) {
  const v = parseInt(String(s).trim(), 10);
  return Number.isNaN(v) ? null : v;
}

export function parseFrac(s) {
  if (s == null) return null;
  s = String(s).replace(/\s+/g, "");
  if (s.includes("/")) {
    const [num, den] = s.split("/");
    const ni = parseInt(num, 10);
    const di = parseInt(den, 10);
    if (Number.isNaN(ni) || Number.isNaN(di) || di === 0) return null;
    return new Fraction(ni, di);
  }
  const v = parseInt(s, 10);
  return Number.isNaN(v) ? null : new Fraction(v, 1);
}
