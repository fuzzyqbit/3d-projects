import { numCheck, fracCheck } from "./checks.js";
import * as g from "./generators.js";

export const TOPICS = [
  {
    name: "Addition", category: "Arithmetic", example: "12 + 7 = ?",
    walkthrough: ["Line the numbers up by place value.", "Combine them: 12 plus 7.", "Sum is 19."],
    generate: g.genAddition, check: numCheck(),
  },
  {
    name: "Subtraction", category: "Arithmetic", example: "23 − 8 = ?",
    walkthrough: ["Start with the larger number, 23.", "Take away 8 — borrow from the tens column if needed.", "23 − 8 = 15."],
    generate: g.genSubtraction, check: numCheck(),
  },
  {
    name: "Multiplication", category: "Arithmetic", example: "6 × 7 = ?",
    walkthrough: ["Multiplication is repeated addition.", "6 × 7 means add 6 seven times.", "6 × 7 = 42."],
    generate: g.genMultiplication, check: numCheck(),
  },
  {
    name: "Division", category: "Arithmetic", example: "56 ÷ 8 = ?",
    walkthrough: ["Ask: 8 times what equals 56?", "Recall 8 × 7 = 56.", "So 56 ÷ 8 = 7."],
    generate: g.genDivision, check: numCheck(),
  },
  {
    name: "Negative Numbers", category: "Arithmetic", example: "(-5) + 3 = ?",
    walkthrough: ["Same signs: add the magnitudes, keep the sign.", "Different signs: subtract magnitudes, keep the sign of the larger.", "Subtracting a negative is adding a positive."],
    generate: g.genNegatives, check: numCheck(),
  },
  {
    name: "Order of Operations", category: "Arithmetic", example: "2 + 3 × 4 = ?",
    walkthrough: ["PEMDAS: Parentheses, Exponents, Multiply/Divide, Add/Subtract.", "Do 3 × 4 = 12 first.", "Then 2 + 12 = 14."],
    generate: g.genPemdas, check: numCheck(),
  },
  {
    name: "Add Fractions", category: "Fractions", example: "1/2 + 1/3 = ?",
    walkthrough: ["Find a common denominator. For 2 and 3 it is 6.", "Rewrite each: 1/2 = 3/6 and 1/3 = 2/6.", "Add numerators: 3/6 + 2/6 = 5/6."],
    generate: g.genAddFractions, check: fracCheck,
    exampleFrac: [1, 2, 1, 3, 5, 6],
  },
  {
    name: "Simplify Fraction", category: "Fractions", example: "Simplify 8/12.",
    walkthrough: ["Find the greatest common divisor (GCD) of 8 and 12. GCD = 4.", "Divide top and bottom by 4: 8÷4 = 2, 12÷4 = 3.", "Simplified: 2/3."],
    generate: g.genSimplify, check: fracCheck,
    exampleFrac: [8, 12, null, null, 2, 3],
  },
  {
    name: "Percentages", category: "Arithmetic", example: "What is 25% of 80?",
    walkthrough: ["Convert the percent to a decimal by dividing by 100. 25% → 0.25.", "Multiply by the whole: 0.25 × 80.", "Result: 20."],
    generate: g.genPercent, check: numCheck(0.01),
  },
  {
    name: "Exponents", category: "Algebra", example: "2^4 = ?",
    walkthrough: ["An exponent counts how many times the base is multiplied by itself.", "2^4 = 2 × 2 × 2 × 2.", "= 16."],
    generate: g.genExponent, check: numCheck(),
  },
  {
    name: "Square Root", category: "Algebra", example: "√64 = ?",
    walkthrough: ["A square root asks: what number times itself equals n?", "Test: 8 × 8 = 64.", "So √64 = 8."],
    generate: g.genSqrt, check: numCheck(0.01),
    needsCalc: true,
  },
  {
    name: "Solve Linear Equation", category: "Algebra", example: "Solve 2x + 3 = 11.",
    walkthrough: ["Subtract 3 from both sides: 2x = 8.", "Divide both sides by 2: x = 4.", "Check: 2(4) + 3 = 11. ✓"],
    generate: g.genSolveLinear, check: numCheck(),
  },
  {
    name: "Evaluate Expression", category: "Algebra", example: "Evaluate 3x + 2 when x = 5.",
    walkthrough: ["Substitute 5 in place of x: 3(5) + 2.", "Multiply first: 15 + 2.", "Add: 17."],
    generate: g.genEvaluate, check: numCheck(),
  },
  {
    name: "Area of Rectangle", category: "Geometry", example: "Width 5, height 3.",
    walkthrough: ["Formula: Area = width × height.", "Plug in: 5 × 3.", "Area = 15."],
    generate: g.genAreaRect, check: numCheck(),
  },
  {
    name: "Area of Triangle", category: "Geometry", example: "Base 6, height 4.",
    walkthrough: ["Formula: Area = (base × height) ÷ 2.", "Plug in: (6 × 4) ÷ 2 = 24 ÷ 2.", "Area = 12."],
    generate: g.genAreaTriangle, check: numCheck(),
  },
  {
    name: "Area of Circle", category: "Geometry", example: "Radius 3.",
    walkthrough: ["Formula: Area = π × r².", "Plug in: π × 3² = π × 9.", "Area ≈ 28.27."],
    generate: g.genAreaCircle, check: numCheck(0.05),
    needsCalc: true,
  },
  {
    name: "Sin / Cos / Tan", category: "Trigonometry", example: "sin(30°) = ?",
    walkthrough: ["Convert degrees to radians, or recall the unit circle directly.", "sin(30°) is a standard value: 0.5.", "Memorize: sin(0)=0, sin(30)=0.5, sin(45)≈0.707, sin(60)≈0.866, sin(90)=1."],
    generate: g.genTrig, check: numCheck(0.01),
    needsCalc: true,
  },
  {
    name: "Pythagorean Theorem", category: "Trigonometry", example: "Legs 3 and 4, find hypotenuse.",
    walkthrough: ["Formula: a² + b² = c².", "Plug in: 3² + 4² = 9 + 16 = 25.", "c = √25 = 5."],
    generate: g.genPythagorean, check: numCheck(),
    needsCalc: true,
  },
];
