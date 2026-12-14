// Run: node --experimental-strip-types scripts/calc-check.ts
import assert from "node:assert/strict"
import { evalLine } from "../src/lib/calc.ts"

const n = (s: string) => parseFloat(evalLine(s)!.replace(/,/g, ""))
const cases: [string, number][] = [
  ["2+3*4", 14], ["(2+3)*4", 20], ["2^3^2", 512], ["-2^2", -4], ["10 mod 3", 1], ["sqrt(16)+abs(-2)", 6], ["max(1, 7, 3)", 7], ["2*pi", 6.283185307],
  ["20% of 150", 30], ["100 + 10%", 110], ["100 - 10%", 90], ["50%", 0.5],
  ["5 km to mi", 3.106856], ["100 f to c", 37.7777778], ["0 c to k", 273.15], ["2 h to min", 120], ["1 gb to mb", 1000],
  ["16 px to rem", 1], ["2*3 ft in in", 72], ["1 mph to km/h", 1.609344],
]
for (const [input, want] of cases) assert.ok(Math.abs(n(input) - want) < 1e-6 * Math.max(1, Math.abs(want)), `${input} -> ${evalLine(input)} (want ${want})`)
assert.equal(evalLine("   "), null)
assert.match(evalLine("today + 30 days")!, /\d{4}/)
for (const bad of ["2+", "5 km to kg", "5 foo to km", "sqrt(", "abc"]) assert.throws(() => evalLine(bad), bad)
console.log(`calc ok (${cases.length + 7} checks)`)
