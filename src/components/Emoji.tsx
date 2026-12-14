import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { copyText, invoke } from "@/lib/ipc"

type E = { label: string; unicode: string; group?: number; tags?: string[] }
const GROUP_NAMES = ["Smileys & Emotion", "People & Body", "", "Animals & Nature", "Food & Drink", "Travel & Places", "Activities", "Objects", "Symbols", "Flags"]
// Newer Unicode emoji (e.g. "cracking face") have no glyph in older macOS fonts and show as an empty box: drop what this system can't draw.
function renderable() {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!
  ctx.font = "20px sans-serif"
  const sig = (t: string) => { ctx.clearRect(0, 0, 32, 32); ctx.fillText(t, 2, 22); const d = ctx.getImageData(0, 0, 32, 32).data; let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) | 0; return h }
  const tofu = sig("\u{10FFFF}"), one = ctx.measureText("😀").width
  return (t: string) => ctx.measureText(t).width < one * 1.6 && sig(t) !== tofu // a split ZWJ sequence is much wider than one emoji
}
const RECENT = "toolbox.emoji.recent", COLS = 12

export function Emoji({ onBack }: { onBack: () => void }) {
  const [all, setAll] = useState<E[]>([])
  const [q, setQ] = useState("")
  const [idx, setIdx] = useState(0)
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem(RECENT) ?? "[]"))

  useEffect(() => { // ~570 kB of data: load on first use only
    import("emojibase-data/en/compact.json").then(m => { const ok = renderable(); setAll((m.default as E[]).filter(e => e.group !== undefined && e.group !== 2 && ok(e.unicode))) })
  }, [])

  const sections = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (s) return [{ name: "Results", items: all.filter(e => e.label.includes(s) || e.tags?.some(t => t.startsWith(s))) }]
    const rec = recent.map(u => all.find(e => e.unicode === u)).filter((e): e is E => !!e)
    return [{ name: "Recent", items: rec }, ...GROUP_NAMES.map((name, g) => ({ name, items: all.filter(e => e.group === g) }))].filter(x => x.items.length)
  }, [all, q, recent])
  const flat = sections.flatMap(s => s.items)
  const cur = flat[Math.min(idx, flat.length - 1)]

  useEffect(() => { document.getElementById("emoji-" + idx)?.scrollIntoView({ block: "nearest" }) }, [idx])
  useEffect(() => setIdx(0), [q])

  const pick = async (e: E) => {
    const next = [e.unicode, ...recent.filter(u => u !== e.unicode)].slice(0, 24)
    setRecent(next); localStorage.setItem(RECENT, JSON.stringify(next))
    await copyText(e.unicode); invoke("hide_window")
  }
  const onKey = (ev: React.KeyboardEvent) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS } as Record<string, number>)[ev.key]
    if (step) { ev.preventDefault(); setIdx(i => Math.max(0, Math.min(flat.length - 1, i + step))) }
    else if (ev.key === "Enter" && cur) pick(cur)
  }

  let n = 0
  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKey}>
      <div className="flex items-center gap-1 border-b px-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to all tools" onClick={onBack}><ChevronLeft /></Button>
        <Search className="size-4 shrink-0 opacity-50" aria-hidden />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search emoji…" aria-label="Search emoji" spellCheck={false}
          className="h-12 min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted-foreground" />
      </div>
      <div role="listbox" aria-label="Emoji" className="min-h-0 flex-1 overflow-auto p-3">
        {!flat.length && <p className="py-12 text-center text-muted-foreground">{all.length ? "No emoji match." : "Loading…"}</p>}
        {sections.map(s => (
          <section key={s.name} className="mb-3">
            <h2 className="mb-1 px-1 text-xs text-muted-foreground">{s.name}</h2>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
              {s.items.map(e => { const i = n++; return (
                <button key={e.unicode + i} id={"emoji-" + i} role="option" aria-selected={i === idx} aria-label={e.label} tabIndex={-1}
                  onClick={() => pick(e)} onMouseMove={() => i !== idx && setIdx(i)}
                  className={"grid aspect-square place-items-center rounded-md text-2xl " + (i === idx ? "bg-accent" : "")}>{e.unicode}</button>
              ) })}
            </div>
          </section>
        ))}
      </div>
      <div className="flex h-10 items-center gap-2 border-t px-4 text-xs text-muted-foreground" aria-live="polite">
        {cur && <><span className="text-xl leading-none">{cur.unicode}</span><span className="text-foreground">{cur.label}</span></>}
      </div>
    </div>
  )
}
