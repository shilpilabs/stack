import { useCallback, useEffect, useState } from "react"
import { ChevronLeft, FileText, Pin, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { invoke, listen, type Clip } from "@/lib/ipc"

type Filter = "all" | "text" | "image" | "pinned"
const FILTERS: [Filter, string][] = [["all", "All Types"], ["text", "Text"], ["image", "Images"], ["pinned", "Pinned"]]

const thumbs = new Map<number, Promise<string>>()
function useImage(id: number, thumb: boolean) {
  const [src, setSrc] = useState("")
  useEffect(() => {
    let live = true
    const p = thumb ? (thumbs.get(id) ?? thumbs.set(id, invoke<string>("clip_image", { id, thumb })).get(id)!) : invoke<string>("clip_image", { id, thumb })
    p.then(s => live && setSrc(s)).catch(() => {})
    return () => { live = false }
  }, [id, thumb])
  return src
}

const day = (ts: number) => {
  const d = new Date(ts), t = new Date(); t.setHours(0, 0, 0, 0)
  return d >= t ? "Today" : d >= new Date(+t - 864e5) ? "Yesterday" : "Earlier"
}
const size = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} kB` : `${(b / 1048576).toFixed(1)} MB`
const title = (c: Clip) => c.kind === "image" ? `Image (${c.w}×${c.h})` : c.text.trim().split("\n")[0] || "(blank)"

function Row({ c, onPin, onDel }: { c: Clip; onPin: () => void; onDel: () => void }) {
  const src = useImage(c.id, true)
  return (
    <>
      {c.kind === "image"
        ? <span className="size-6 shrink-0 overflow-hidden rounded border bg-card">{src && <img src={src} alt="" className="size-full object-cover" />}</span>
        : <FileText className="size-6 shrink-0 rounded border bg-card p-1 text-muted-foreground" aria-hidden />}
      <span className="min-w-0 flex-1 truncate">{title(c)}</span>
      <Button variant="ghost" size="icon-xs" aria-label={c.pinned ? "Unpin" : "Pin"} aria-pressed={c.pinned} onClick={e => { e.stopPropagation(); onPin() }}
        className={cn("opacity-0 group-hover:opacity-100 group-data-[selected=true]:opacity-100", c.pinned && "opacity-100")}><Pin className={c.pinned ? "fill-current" : ""} /></Button>
      <Button variant="ghost" size="icon-xs" aria-label="Delete" onClick={e => { e.stopPropagation(); onDel() }}
        className="opacity-0 group-hover:opacity-100 group-data-[selected=true]:opacity-100"><X /></Button>
    </>
  )
}

function Preview({ c }: { c: Clip }) {
  const src = useImage(c.id, false)
  const rows: [string, string][] = [
    ["Type", c.kind === "image" ? "Image" : "Text"],
    ...(c.kind === "image" ? [["Dimensions", `${c.w}×${c.h}`], ["Size", size(c.bytes)]] as [string, string][] : [["Characters", String(c.text.length)], ["Lines", String(c.text.split("\n").length)]] as [string, string][]),
    ["Times copied", String(c.count)], ["Last copied", new Date(c.ts).toLocaleString()],
  ]
  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto rounded-lg bg-card p-2">
        {c.kind === "image"
          ? (src ? <img src={src} alt={title(c)} className="mx-auto max-h-full max-w-full object-contain" /> : null)
          : <pre data-selectable className="font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">{c.text}</pre>}
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}
      </dl>
    </>
  )
}

export function Clipboard({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<Clip[]>([])
  const [q, setQ] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [sel, setSel] = useState("")
  const [paused, setPaused] = useState(false)

  const load = useCallback(async () => setItems(await invoke<Clip[]>("clips_get")), [])
  useEffect(() => {
    invoke<boolean>("clip_paused").then(setPaused)
    load()
    const un = listen("clips", load)
    return () => { un.then(f => f()) }
  }, [load])

  const shown = items.filter(c =>
    (filter === "all" || (filter === "pinned" ? c.pinned : c.kind === filter)) &&
    (c.kind === "image" ? "image".includes(q.toLowerCase()) : c.text.toLowerCase().includes(q.toLowerCase())))
  const sections = ["Pinned", "Today", "Yesterday", "Earlier"].map(name => ({ name, items: shown.filter(c => (c.pinned ? "Pinned" : day(c.ts)) === name) })).filter(s => s.items.length)
  const current = shown.find(c => String(c.id) === sel)

  const copy = async (c: Clip) => { await invoke("clip_copy", { id: c.id }); invoke("hide_window") } // Raycast-style: copy, then get out of the way
  const pin = async (c: Clip) => { await invoke("clip_pin", { id: c.id }); load() }
  const del = async (c: Clip) => { await invoke("clip_delete", { id: c.id }); load() }
  const clear = async () => {
    const gone = items.filter(c => !c.pinned)
    if (!gone.length) return
    await invoke("clip_clear"); load()
    toast("History cleared", { action: { label: "Undo", onClick: async () => { await invoke("clip_restore", { items: gone }); load() } } })
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (current && e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); copy(current); return }
    if (!current || !(e.metaKey || e.ctrlKey)) return
    if (e.key === "Backspace") { e.preventDefault(); del(current) }
    else if (e.key.toLowerCase() === "p") { e.preventDefault(); pin(current) }
  }

  return (
    <Command shouldFilter={false} loop value={sel} onValueChange={setSel} onKeyDown={onKey} className="bg-transparent">
      <div className="flex items-center gap-1 border-b px-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to all tools" onClick={onBack}><ChevronLeft /></Button>
        <div className="min-w-0 flex-1 [&>div]:h-12 [&>div]:border-b-0 [&>div]:px-1">
          <CommandInput autoFocus value={q} onValueChange={setQ} placeholder="Type to filter entries…" />
        </div>
        <Select value={filter} onValueChange={v => setFilter(v as Filter)}>
          <SelectTrigger size="sm" aria-label="Filter by type" className="w-32 border-0 bg-transparent shadow-none"><SelectValue /></SelectTrigger>
          <SelectContent>{FILTERS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="ghost" size="sm" onClick={async () => { await invoke("clip_pause", { paused: !paused }); setPaused(!paused) }} aria-pressed={paused}
          title={paused ? "Resume recording" : "Pause recording"} className="text-muted-foreground">
          <span className={cn("size-1.5 rounded-full", paused ? "bg-muted-foreground" : "bg-emerald-500")} />{paused ? "Paused" : "Recording"}
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Clear history" title="Clear history (pinned kept)" onClick={clear} className="text-muted-foreground"><Trash2 /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <CommandList className="max-h-none w-[290px] shrink-0 p-1.5">
          <CommandEmpty className="py-12 text-center text-muted-foreground">{items.length ? "No matches" : "Copy something and it will appear here"}</CommandEmpty>
          {sections.map(s => (
            <CommandGroup key={s.name} heading={s.name}>
              {s.items.map(c => (
                <CommandItem key={c.id} value={String(c.id)} onSelect={() => {}} onDoubleClick={() => copy(c)} className="group gap-2 py-1.5">
                  <Row c={c} onPin={() => pin(c)} onDel={() => del(c)} />
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
        <aside className="flex min-w-0 flex-1 flex-col border-l p-4" aria-label="Preview">
          {current ? <Preview key={current.id} c={current} /> : <p className="m-auto text-muted-foreground">Select an entry to preview it</p>}
        </aside>
      </div>
    </Command>
  )
}
