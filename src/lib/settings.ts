import { useSyncExternalStore } from "react"

export type Theme = { id: string; name: string; mode: "system" | "light" | "dark"; swatch: [string, string]; vars?: Record<string, string> }

// A dark/light palette from six values; everything else derives from them.
const pal = (bg: string, card: string, fg: string, mut: string, border: string, sel: string) => ({
  background: bg, foreground: fg, card, "card-foreground": fg, popover: card, "popover-foreground": fg,
  secondary: sel, "secondary-foreground": fg, muted: sel, "muted-foreground": mut, accent: sel, "accent-foreground": fg, border, input: border,
})

export const THEMES: Theme[] = [
  { id: "default", name: "System", mode: "system", swatch: ["#ffffff", "#1c1c1e"] },
  { id: "paper", name: "Paper", mode: "light", swatch: ["#fbfaf7", "#1f1f1f"], vars: pal("#fbfaf7", "#f3f1ec", "#1f1f1f", "#66625b", "#e5e2da", "#ece9e1") },
  { id: "solarized", name: "Solarized Light", mode: "light", swatch: ["#fdf6e3", "#3b4a50"], vars: pal("#fdf6e3", "#f5eed9", "#3b4a50", "#586e75", "#e6dfc8", "#eee8d5") },
  { id: "midnight", name: "Midnight", mode: "dark", swatch: ["#0b1020", "#e6ebff"], vars: pal("#0b1020", "#121a30", "#e6ebff", "#8b97b8", "#1f2a48", "#1a2442") },
  { id: "nord", name: "Nord", mode: "dark", swatch: ["#2e3440", "#eceff4"], vars: pal("#2e3440", "#3b4252", "#eceff4", "#a3adc2", "#434c5e", "#434c5e") },
  { id: "dracula", name: "Dracula", mode: "dark", swatch: ["#282a36", "#f8f8f2"], vars: pal("#282a36", "#343746", "#f8f8f2", "#a0a6c4", "#44475a", "#3a3d4f") },
  { id: "rosepine", name: "Rosé Pine", mode: "dark", swatch: ["#191724", "#e0def4"], vars: pal("#191724", "#1f1d2e", "#e0def4", "#908caa", "#2a2740", "#26233a") },
]

// All accents keep white button text above 4.5:1.
export const ACCENTS: { id: string; name: string; hex: string }[] = [
  { id: "blue", name: "Blue", hex: "#0b66d4" }, { id: "purple", name: "Purple", hex: "#7c3aed" },
  { id: "pink", name: "Pink", hex: "#c2185b" }, { id: "red", name: "Red", hex: "#c62828" },
  { id: "orange", name: "Orange", hex: "#b45309" }, { id: "green", name: "Green", hex: "#15803d" },
  { id: "teal", name: "Teal", hex: "#0f766e" }, { id: "graphite", name: "Graphite", hex: "#3f3f46" },
]

export type Settings = { theme: string; accent: string; autohide: boolean; dock: boolean; autoupdate: boolean }
const KEY = "toolbox.settings", DEFAULTS: Settings = { theme: "default", accent: "blue", autohide: true, dock: false, autoupdate: true }
let state: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }
const subs = new Set<() => void>()

export const getSettings = () => state
export function updateSettings(patch: Partial<Settings>) {
  state = { ...state, ...patch }
  localStorage.setItem(KEY, JSON.stringify(state))
  apply(); subs.forEach(f => f())
}
export const useSettings = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), getSettings)

const mq = matchMedia("(prefers-color-scheme: dark)")
export function apply() {
  const root = document.documentElement, t = THEMES.find(x => x.id === state.theme) ?? THEMES[0]
  for (const k of new Set(THEMES.flatMap(x => Object.keys(x.vars ?? {})))) root.style.removeProperty("--" + k)
  for (const [k, v] of Object.entries(t.vars ?? {})) root.style.setProperty("--" + k, v)
  const accent = ACCENTS.find(a => a.id === state.accent) ?? ACCENTS[0]
  root.style.setProperty("--primary", accent.hex); root.style.setProperty("--primary-foreground", "#ffffff"); root.style.setProperty("--ring", accent.hex)
  root.classList.toggle("dark", t.mode === "dark" || (t.mode === "system" && mq.matches))
}
mq.addEventListener("change", apply)
