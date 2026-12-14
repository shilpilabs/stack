import { useMemo, useState } from "react"
import { Copy, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { copyText } from "@/lib/ipc"

type Saved = { name: string; hex: string }
const KEY = "toolbox.colors"
const hex2 = (n: number) => n.toString(16).padStart(2, "0")

/** Let the browser parse any CSS color (hex, rgb(), hsl(), names). */
function parse(s: string): [number, number, number] | null {
  const el = document.createElement("i"); el.style.color = s.trim()
  if (!el.style.color) return null
  document.body.append(el); const c = getComputedStyle(el).color; el.remove()
  const m = c.match(/[\d.]+/g)?.map(Number); return m ? [m[0], m[1], m[2]] : null
}
function formats([r, g, b]: [number, number, number]) {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : mx === r / 255 ? ((g - b) / 255 / d + 6) % 6 : mx === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4
  return [["HEX", `#${[r, g, b].map(hex2).join("")}`], ["RGB", `rgb(${r}, ${g}, ${b})`], ["HSL", `hsl(${Math.round(h * 60)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)`]] as const
}

export function ColorPicker() {
  const [text, setText] = useState("#0b66d4")
  const [name, setName] = useState("")
  const [saved, setSaved] = useState<Saved[]>(() => JSON.parse(localStorage.getItem(KEY) ?? "[]"))
  const rgb = useMemo(() => parse(text), [text])
  const f = rgb ? formats(rgb) : null
  const persist = (s: Saved[]) => { setSaved(s); localStorage.setItem(KEY, JSON.stringify(s)) }
  const copy = async (v: string) => { await copyText(v); toast.success("Copied", { description: v }) }
  const add = () => { if (f) { persist([{ name: name.trim() || f[0][1], hex: f[0][1] }, ...saved]); setName("") } }

  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-3">
        <label className="relative size-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border" style={{ background: f?.[0][1] ?? "transparent" }}>
          <span className="sr-only">Open color picker</span>
          <input type="color" value={f?.[0][1] ?? "#000000"} onChange={e => setText(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        <Input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="#0b66d4, rgb(11 102 212), tomato" aria-label="Color" spellCheck={false} />
      </div>
      {f ? (
        <ul className="grid gap-1">
          {f.map(([k, v]) => (
            <li key={k} className="flex items-center gap-3 rounded-md bg-card py-1 pr-1 pl-3">
              <span className="w-10 text-muted-foreground">{k}</span><span className="flex-1 font-mono text-xs" data-selectable>{v}</span>
              <Button variant="ghost" size="icon-xs" aria-label={`Copy ${k}`} onClick={() => copy(v)}><Copy /></Button>
            </li>
          ))}
        </ul>
      ) : <p role="alert" className="text-destructive">Unrecognized color.</p>}
      <div className="flex gap-2">
        <Input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} placeholder="Name (e.g. Brand blue)" aria-label="Name for this color" />
        <Button onClick={add} disabled={!f}>Save</Button>
      </div>
      {saved.length > 0 && (
        <section aria-label="Saved colors" className="grid gap-1">
          <h2 className="text-xs text-muted-foreground">Saved</h2>
          {saved.map((c, i) => (
            <div key={c.hex + i} className="flex items-center gap-3 rounded-md bg-card py-1 pr-1 pl-2">
              <button className="flex flex-1 items-center gap-3 text-left" onClick={() => { setText(c.hex); copy(c.hex) }}>
                <span className="size-5 rounded border" style={{ background: c.hex }} /><span className="flex-1 truncate">{c.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{c.hex}</span>
              </button>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete ${c.name}`} onClick={() => persist(saved.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
