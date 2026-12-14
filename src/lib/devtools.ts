import { evalLine } from "./calc"
import { invoke } from "./ipc"
import type { TextTool } from "./types"

const opts = (...p: [string, string][]) => p
const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean)
const hex2 = (n: number) => n.toString(16).padStart(2, "0")
const cap = (w: string) => w[0].toUpperCase() + w.slice(1).toLowerCase()
const b64 = {
  enc: (s: string) => { let b = ""; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b) },
  dec: (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "")), c => c.charCodeAt(0))),
}
// Rejection sampling keeps the password character choice unbiased.
const rand = (n: number) => { const a = new Uint32Array(1), lim = 2 ** 32 - (2 ** 32 % n); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n }

const IN = { id: "in", label: "Input", type: "area" } as const
const action = (o: [string, string][]) => ({ id: "a", label: "Action", type: "select", opts: o }) as const

type T = Omit<TextTool, "kind" | "icon"> & { icon: string }
export const DEV_TOOLS: T[] = [
  { id: "calc", name: "Calculator", icon: "Calculator", hint: "Math, percentages, units and dates. One calculation per line.",
    fields: [{ id: "in", label: "Calculations", type: "area", rows: 4, ph: "20% of 150\n5 km to mi\n100 f to c\ntoday + 30 days" }],
    run: ({ in: s }) => s.split("\n").map(l => { try { const r = evalLine(l); return r == null ? "" : "= " + r } catch (e) { return "! " + (e instanceof Error ? e.message : String(e)) } }).join("\n") },
  { id: "json", group: "dev", name: "JSON", icon: "Braces", hint: "Format, minify or validate JSON.",
    fields: [IN, action(opts(["fmt", "Format"], ["min", "Minify"], ["val", "Validate"]))],
    run: ({ in: s, a }) => { if (!s.trim()) return ""; const v = JSON.parse(s); return a === "val" ? "Valid JSON ✓" : JSON.stringify(v, null, a === "fmt" ? 2 : 0) } },
  { id: "base64", group: "dev", name: "Base64", icon: "Binary", hint: "Encode or decode text as Base64.",
    fields: [IN, action(opts(["enc", "Encode"], ["dec", "Decode"]))],
    run: ({ in: s, a }) => a === "enc" ? b64.enc(s) : b64.dec(s) },
  { id: "url", group: "dev", name: "URL encode", icon: "Link", hint: "Percent-encode or decode a URL component.",
    fields: [IN, action(opts(["enc", "Encode"], ["dec", "Decode"]))],
    run: ({ in: s, a }) => a === "enc" ? encodeURIComponent(s) : decodeURIComponent(s) },
  { id: "jwt", group: "dev", name: "JWT decoder", icon: "KeyRound", hint: "Inspect a JSON Web Token. The signature is not verified.",
    fields: [{ ...IN, label: "Token" }],
    run: ({ in: s }) => {
      if (!s.trim()) return ""
      const [h, p] = s.trim().split("."); if (!p) throw new Error("Not a JWT (expected header.payload.signature).")
      const H = JSON.parse(b64.dec(h)), P = JSON.parse(b64.dec(p))
      const when = (k: string) => P[k] ? `\n${k}: ${new Date(P[k] * 1000).toISOString()}` : ""
      return `HEADER\n${JSON.stringify(H, null, 2)}\n\nPAYLOAD\n${JSON.stringify(P, null, 2)}\n${when("iat")}${when("exp")}`.trimEnd()
    } },
  { id: "hash", group: "dev", name: "Hash", icon: "Hash", hint: "SHA digests of your text, computed locally.", fields: [IN],
    run: async ({ in: s }) => {
      const d = new TextEncoder().encode(s), out: string[] = []
      for (const a of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"])
        out.push(a.padEnd(8) + [...new Uint8Array(await crypto.subtle.digest(a, d))].map(hex2).join(""))
      return out.join("\n")
    } },
  { id: "uuid", group: "dev", name: "UUID", icon: "Dices", hint: "Generate random v4 UUIDs.", gen: "Generate",
    fields: [{ id: "n", label: "How many", type: "number", def: "5" }],
    run: ({ n }) => Array.from({ length: Math.min(Math.max(+n || 1, 1), 500) }, () => crypto.randomUUID()).join("\n") },
  { id: "time", group: "dev", name: "Timestamp", icon: "Clock", hint: "Convert Unix time and dates. Leave blank for now.",
    fields: [{ id: "in", label: "Unix seconds / milliseconds, or a date", type: "text", ph: "1700000000 or 2026-01-31 10:00" }],
    run: ({ in: s }) => {
      s = s.trim(); let d: Date
      if (!s) d = new Date(); else if (/^-?\d+(\.\d+)?$/.test(s)) { const n = +s; d = new Date(Math.abs(n) < 1e11 ? n * 1000 : n) } else d = new Date(s)
      if (isNaN(+d)) throw new Error("Could not read that as a date.")
      return `ISO 8601   ${d.toISOString()}\nLocal      ${d.toString()}\nUnix (s)   ${Math.floor(+d / 1000)}\nUnix (ms)  ${+d}`
    } },
  { id: "regex", group: "dev", name: "Regex tester", icon: "Regex", hint: "Test a JavaScript regular expression.",
    fields: [{ id: "p", label: "Pattern", type: "text", ph: "(\\w+)@(\\w+)\\.com" }, { id: "f", label: "Flags", type: "text", def: "g" }, { id: "t", label: "Text", type: "area" }],
    run: ({ p, f, t }) => {
      if (!p) return ""
      const m = [...t.matchAll(new RegExp(p, f.includes("g") ? f : f + "g"))].slice(0, 500)
      if (!m.length) return "No matches"
      return `${m.length} match${m.length > 1 ? "es" : ""}\n\n` + m.map((x, i) => `#${i + 1} @${x.index}  ${JSON.stringify(x[0])}` + (x.length > 1 ? "\n" + x.slice(1).map((g, j) => `    $${j + 1} ${JSON.stringify(g)}`).join("\n") : "")).join("\n")
    } },
  { id: "pass", group: "dev", name: "Password", icon: "ShieldCheck", hint: "Generate strong random passwords.", gen: "Generate",
    fields: [{ id: "len", label: "Length", type: "number", def: "20" },
      { id: "set", label: "Characters", type: "select", opts: opts(["all", "Letters, digits, symbols"], ["alnum", "Letters and digits"], ["digits", "Digits only"]) }],
    run: ({ len, set }) => {
      const cs = ({ all: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+?", alnum: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", digits: "0123456789" } as Record<string, string>)[set]
      return Array.from({ length: 5 }, () => Array.from({ length: Math.min(Math.max(+len || 20, 4), 128) }, () => cs[rand(cs.length)]).join("")).join("\n")
    } },
  { id: "qr", group: "dev", name: "QR code", icon: "QrCode", hint: "Turn text or a link into a QR code.",
    fields: [{ id: "in", label: "Text or URL", type: "area", rows: 3 }],
    run: ({ in: s }) => s.trim() ? invoke<string>("qr", { text: s }).then(svg => ({ svg })) : "" },

  { id: "count", group: "text", name: "Word count", icon: "Sigma", hint: "Characters, words, lines and reading time.", fields: [IN],
    run: ({ in: s }) => {
      const w = (s.match(/\S+/g) || []).length
      return `Characters   ${s.length}\nNo spaces    ${s.replace(/\s/g, "").length}\nWords        ${w}\nLines        ${s ? s.split("\n").length : 0}\nSentences    ${(s.match(/[^.!?]+[.!?]+/g) || []).length}\nParagraphs   ${s.split(/\n\s*\n/).filter(x => x.trim()).length}\nReading time ${Math.max(w ? 1 : 0, Math.round(w / 200))} min`
    } },
  { id: "case", group: "text", name: "Change case", icon: "CaseSensitive", hint: "Convert text between naming and writing styles.",
    fields: [IN, { id: "a", label: "Style", type: "select", opts: opts(["up", "UPPERCASE"], ["low", "lowercase"], ["title", "Title Case"], ["sent", "Sentence case"], ["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["const", "CONSTANT_CASE"]) }],
    run: ({ in: s, a }) => ({
      up: () => s.toUpperCase(), low: () => s.toLowerCase(),
      title: () => s.toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase()),
      sent: () => s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, p, c) => p + c.toUpperCase()),
      camel: () => words(s).map((w, i) => i ? cap(w) : w.toLowerCase()).join(""),
      pascal: () => words(s).map(cap).join(""),
      snake: () => words(s).join("_").toLowerCase(), kebab: () => words(s).join("-").toLowerCase(), const: () => words(s).join("_").toUpperCase(),
    } as Record<string, () => string>)[a]() },
  { id: "lines", group: "text", name: "Sort & clean lines", icon: "ArrowDownAZ", hint: "Sort, dedupe, reverse or tidy a list.",
    fields: [IN, { id: "a", label: "Action", type: "select", opts: opts(["az", "Sort A → Z"], ["za", "Sort Z → A"], ["uniq", "Remove duplicates"], ["rev", "Reverse order"], ["blank", "Remove blank lines"], ["trim", "Trim whitespace"]) }],
    run: ({ in: s, a }) => {
      const L = s.split("\n"), cmp = (x: string, y: string) => x.localeCompare(y, undefined, { numeric: true })
      return ({ az: () => L.sort(cmp), za: () => L.sort(cmp).reverse(), uniq: () => [...new Set(L)], rev: () => L.reverse(), blank: () => L.filter(x => x.trim()), trim: () => L.map(x => x.trim()) } as Record<string, () => string[]>)[a]().join("\n")
    } },
]
