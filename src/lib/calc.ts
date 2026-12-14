// Offline calculator: arithmetic, percentages, unit conversion and simple date math. No eval().

// name -> [dimension, factor to the dimension's base unit]
const U: Record<string, [string, number]> = {}
const add = (dim: string, base: number, names: string[]) => names.forEach(n => (U[n] = [dim, base]))
for (const [dim, rows] of Object.entries({
  length: [[1, "m meter meters metre metres"], [1000, "km kilometer kilometers"], [0.01, "cm"], [0.001, "mm"], [1609.344, "mi mile miles"], [0.9144, "yd yard yards"], [0.3048, "ft foot feet"], [0.0254, "in inch inches"]],
  mass: [[1, "kg kilogram kilograms"], [0.001, "g gram grams"], [1e-6, "mg"], [0.45359237, "lb lbs pound pounds"], [0.028349523, "oz ounce ounces"]],
  volume: [[1, "l liter liters litre litres"], [0.001, "ml"], [3.785411784, "gal gallon gallons"], [0.946352946, "qt"], [0.236588236, "cup cups"], [0.0295735296, "floz"], [0.0147867648, "tbsp"], [0.00492892159, "tsp"]],
  time: [[1, "s sec second seconds"], [60, "min minute minutes"], [3600, "h hr hour hours"], [86400, "d day days"], [604800, "wk week weeks"]],
  data: [[1, "b byte bytes"], [1e3, "kb"], [1e6, "mb"], [1e9, "gb"], [1e12, "tb"], [1e15, "pb"]], // SI (1000-based)
  speed: [[1, "m/s mps"], [1 / 3.6, "km/h kph kmh"], [0.44704, "mph"], [0.514444, "kn knot knots"]],
  css: [[1, "px"], [16, "rem em"], [4 / 3, "pt"]],
} as Record<string, [number, string][]>)) for (const [f, names] of rows) add(dim, f, names.split(" "))

const TEMP: Record<string, [(v: number) => number, (k: number) => number]> = { // to kelvin, from kelvin
  c: [v => v + 273.15, k => k - 273.15], f: [v => (v - 32) * 5 / 9 + 273.15, k => (k - 273.15) * 9 / 5 + 32], k: [v => v, k => k],
}
const clean = (u: string) => u.toLowerCase().replace("°", "")

export const fmt = (n: number) => {
  if (!isFinite(n)) throw new Error("Not a number")
  return Number(n.toPrecision(12)).toLocaleString("en-US", { maximumFractionDigits: 10 })
}

type V = { v: number; pct?: boolean }
const FN: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, ln: Math.log, log: Math.log10,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, min: Math.min, max: Math.max, pow: Math.pow,
}

/** Recursive-descent evaluator. `x% of y` multiplies; `a + b%` means a + a*b/100. */
function evalExpr(src: string): number {
  const t = src.toLowerCase().match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/^%(),×÷]|\S/g) ?? []
  let i = 0
  const peek = () => t[i], next = () => t[i++]
  const fail = (): never => { throw new Error("Can't read that") }

  function expr(): V {
    let l = term()
    while (peek() === "+" || peek() === "-") {
      const op = next(), r = term()
      const rv = r.pct ? l.v * r.v : r.v
      l = { v: op === "+" ? l.v + rv : l.v - rv }
    }
    return l
  }
  function term(): V {
    let l = unary()
    for (;;) {
      const p = peek()
      if (p === "*" || p === "×") { next(); l = { v: l.v * unary().v } }
      else if (p === "/" || p === "÷") { next(); l = { v: l.v / unary().v } }
      else if (p === "of") { next(); l = { v: l.v * unary().v } }
      else if (p === "mod") { next(); l = { v: l.v % unary().v } }
      else return l
    }
  }
  // Unary minus binds looser than ^ (so -2^2 = -4), but an exponent may itself be negative (2^-1).
  function unary(): V {
    if (peek() === "-") { next(); return { v: -unary().v } }
    if (peek() === "+") { next(); return unary() }
    return power()
  }
  function power(): V {
    const b = postfix()
    if (peek() === "^") { next(); return { v: Math.pow(b.v, unary().v) } }
    return b
  }
  function postfix(): V {
    const p = primary()
    if (peek() === "%") { next(); return { v: p.v / 100, pct: true } }
    return p
  }
  function primary(): V {
    const x = next()
    if (x === undefined) return fail()
    if (/^[\d.]/.test(x)) { const n = Number(x); if (isNaN(n)) fail(); return { v: n } }
    if (x === "(") { const e = expr(); if (next() !== ")") fail(); return e }
    if (x === "pi") return { v: Math.PI }
    if (x === "e") return { v: Math.E }
    if (FN[x]) {
      if (next() !== "(") fail()
      const args: number[] = [expr().v]
      while (peek() === ",") { next(); args.push(expr().v) }
      if (next() !== ")") fail()
      return { v: FN[x](...args) }
    }
    return fail()
  }
  const r = expr()
  if (i < t.length) fail()
  return r.v
}

const PLUS = /^(today|now)(?:\s*([+-])\s*(\d+(?:\.\d+)?)\s*(minutes?|hours?|days?|weeks?|months?|years?)?)?$/
const MS: Record<string, number> = { minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5 }
const dateText = (d: Date, withTime: boolean) =>
  d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) + (withTime ? ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "")

function dateLine(line: string): string | null {
  const m = line.toLowerCase().match(PLUS)
  if (!m) return null
  const d = new Date(), withTime = m[1] === "now" || /hour|minute/.test(m[4] ?? "")
  if (m[1] === "today") d.setHours(12, 0, 0, 0)
  if (m[2]) {
    const n = (m[2] === "-" ? -1 : 1) * Number(m[3]), unit = (m[4] ?? "day").replace(/s$/, "")
    if (unit === "month") d.setMonth(d.getMonth() + n)
    else if (unit === "year") d.setFullYear(d.getFullYear() + n)
    else d.setTime(d.getTime() + n * MS[unit])
  }
  return dateText(d, withTime)
}

function convert(line: string): string | null {
  const m = line.match(/^(.+?)\s+(?:to|in|as)\s+([a-zA-Z°/]+)$/i)
  if (!m) return null
  const left = m[1].match(/^(.*?[\d)])\s*([a-zA-Z°/]+)$/)
  if (!left) return null
  const [from, to] = [clean(left[2]), clean(m[2])], v = evalExpr(left[1])
  if (from in TEMP && to in TEMP) return `${fmt(TEMP[to][1](TEMP[from][0](v)))} °${to.toUpperCase()}`
  const a = U[from], b = U[to]
  if (!a || !b) throw new Error(`Unknown unit: ${!a ? left[2] : m[2]}`)
  if (a[0] !== b[0]) throw new Error(`Can't convert ${left[2]} to ${m[2]}`)
  return `${fmt(v * a[1] / b[1])} ${m[2]}`
}

/** One line in, one result out (null for a blank line). Throws Error with a readable message. */
export function evalLine(raw: string): string | null {
  const line = raw.trim()
  if (!line) return null
  return dateLine(line) ?? convert(line) ?? fmt(evalExpr(line))
}
