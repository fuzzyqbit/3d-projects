// Minimal Fraction class — GCD-reduced, immutable.

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) { [a, b] = [b, a % b]; }
  return a || 1;
}

export class Fraction {
  constructor(num, den = 1) {
    if (den === 0) throw new Error("zero denominator");
    const sign = (num < 0) !== (den < 0) ? -1 : 1;
    const n = Math.abs(num);
    const d = Math.abs(den);
    const g = gcd(n, d);
    this.n = sign * (n / g);
    this.d = d / g;
  }
  add(o) { return new Fraction(this.n * o.d + o.n * this.d, this.d * o.d); }
  equals(o) { return this.n === o.n && this.d === o.d; }
  toString() { return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`; }
}
