const SYMBOLS: Record<string, string> = { ctrl: "⌃", control: "⌃", alt: "⌥", option: "⌥", shift: "⇧", super: "⌘", cmd: "⌘", command: "⌘", meta: "⌘" }

/** "ctrl+shift+space" -> ["⌃", "⇧", "Space"] */
export const hotkeyParts = (hk: string) =>
  hk ? hk.split("+").map(p => SYMBOLS[p.toLowerCase()] ?? (p.length === 1 ? p.toUpperCase() : p)) : []
export const hotkeyLabel = (hk: string) => hotkeyParts(hk).join("")

/** Keyboard event -> shortcut string for the Tauri global-shortcut parser, or null while only modifiers are held. */
export function hotkeyFromEvent(e: KeyboardEvent): string | null {
  if (/^(Control|Shift|Alt|Meta)(Left|Right)$/.test(e.code)) return null
  const key = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.code
  const mods = [e.ctrlKey && "ctrl", e.altKey && "alt", e.shiftKey && "shift", e.metaKey && "super"].filter(Boolean) as string[]
  const fKey = /^F\d{1,2}$/.test(key)
  if (!mods.length && !fKey) return null // a bare letter would hijack typing everywhere
  return [...mods, key].join("+")
}
