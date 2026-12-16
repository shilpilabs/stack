import { useEffect, useState } from "react"
import { Bookmark, ChevronLeft, Pencil, Plus, TextQuote, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { copyText, invoke } from "@/lib/ipc"
import { kvGet, kvSet } from "@/lib/kv"
import { expand } from "@/lib/snippets"

type Item = { id: string; name: string; value: string }
type Kind = "snippets" | "links"

// Snippets and quicklinks are the same screen: a named list where ↵ runs the item.
const CFG = {
  snippets: { noun: "snippet", search: "Search snippets…", valueLabel: "Content", multiline: true,
    hint: "Placeholders: {date} {time} {datetime} {clipboard} {uuid}", empty: "Save text you type often, then copy it in a keystroke.",
    run: async (i: Item, _q: string) => { await copyText(await expand(i.value)); invoke("hide_window") } },
  links: { noun: "quicklink", search: "Search quicklinks…", valueLabel: "URL, file or folder", multiline: false,
    hint: "https://…, mailto:…, or a path such as ~/Documents. Use {query} for searches: type the name, a space, then your search.", empty: "Save websites, files and folders you open often.",
    run: async (i: Item, q: string) => { // "gh rust" runs the "gh" link with {query} = "rust"
      const rest = q.trim().split(/\s+/).slice(1).join(" ")
      await invoke("open_target", { target: i.value.replaceAll("{query}", encodeURIComponent(rest)) }); invoke("hide_window") } },
} as const

export function Library({ kind, onBack }: { kind: Kind; onBack: () => void }) {
  const c = CFG[kind]
  const [items, setItems] = useState<Item[] | null>(null)
  const [q, setQ] = useState("")
  const [sel, setSel] = useState("")
  const [edit, setEdit] = useState<Item | "new" | null>(null)
  const [draft, setDraft] = useState({ name: "", value: "" })

  useEffect(() => { kvGet<Item[]>(kind, []).then(setItems) }, [kind])
  const commit = (next: Item[]) => { setItems(next); kvSet(kind, next) }

  const has = (i: Item, s: string) => (i.name + " " + i.value).toLowerCase().includes(s.toLowerCase())
  const shown = (items ?? []).filter(i => has(i, q) || (kind === "links" && i.value.includes("{query}") && i.name.toLowerCase().startsWith(q.trim().split(/\s+/)[0].toLowerCase())))
  const current = shown.find(i => i.id === sel)

  const open = (i: Item | "new") => { setDraft(i === "new" ? { name: "", value: "" } : { name: i.name, value: i.value }); setEdit(i) }
  const save = () => {
    if (!draft.name.trim() || !draft.value.trim() || !items) return
    const name = draft.name.trim()
    commit(edit === "new" ? [{ id: String(Date.now()), name, value: draft.value }, ...items] : items.map(i => i.id === (edit as Item).id ? { ...i, name, value: draft.value } : i))
    setEdit(null)
  }
  const del = (i: Item) => {
    if (!items) return
    const at = items.indexOf(i)
    commit(items.filter(x => x !== i))
    toast(`Deleted “${i.name}”`, { action: { label: "Undo", onClick: () => commit([...items.slice(0, at), i, ...items.slice(at)]) } })
  }
  const run = async (i: Item) => {
    try { await c.run(i, q); if (items) commit([i, ...items.filter(x => x !== i)]) } // most recently used first
    catch (e) { toast.error(String(e)) }
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (current && e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); run(current); return }
    if (!(e.metaKey || e.ctrlKey)) return
    const k = e.key.toLowerCase()
    if (k === "n") { e.preventDefault(); open("new") }
    else if (current && k === "e") { e.preventDefault(); open(current) }
    else if (current && e.key === "Backspace") { e.preventDefault(); del(current) }
  }

  if (edit) {
    return (
      <div className="flex min-h-0 flex-1 flex-col"
        onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); setEdit(null) } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") save() }}>
        <div className="flex items-center gap-2 border-b px-3 py-2.5">
          <Button variant="ghost" size="icon-sm" aria-label="Cancel" onClick={() => setEdit(null)}><ChevronLeft /></Button>
          <h1 className="text-[15px] font-semibold">{edit === "new" ? `New ${c.noun}` : `Edit ${c.noun}`}</h1>
        </div>
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-auto px-5 py-4">
          <div className="grid gap-1.5"><Label htmlFor="lib-name" className="text-muted-foreground">Name</Label>
            <Input id="lib-name" autoFocus value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} placeholder={kind === "links" ? "Staging dashboard" : "Email sign-off"} /></div>
          <div className="grid gap-1.5"><Label htmlFor="lib-value" className="text-muted-foreground">{c.valueLabel}</Label>
            {c.multiline
              ? <Textarea id="lib-value" rows={7} value={draft.value} onChange={e => setDraft(d => ({ ...d, value: e.target.value }))} className="font-mono text-xs" spellCheck={false} />
              : <Input id="lib-value" value={draft.value} onChange={e => setDraft(d => ({ ...d, value: e.target.value }))} spellCheck={false} />}
            <p className="text-xs text-muted-foreground">{c.hint}</p></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={save} disabled={!draft.name.trim() || !draft.value.trim()}>Save</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Command shouldFilter={false} loop value={sel} onValueChange={setSel} onKeyDown={onKey} className="bg-transparent">
      <div className="flex items-center gap-1 border-b px-2">
        <Button variant="ghost" size="icon-sm" aria-label="Back to all tools" onClick={onBack}><ChevronLeft /></Button>
        <div className="min-w-0 flex-1 [&>div]:h-12 [&>div]:border-b-0 [&>div]:px-1"><CommandInput autoFocus value={q} onValueChange={setQ} placeholder={c.search} /></div>
        <Button variant="ghost" size="sm" onClick={() => open("new")} className="text-muted-foreground"><Plus />New</Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <CommandList className="max-h-none w-[290px] shrink-0 p-1.5">
          <CommandEmpty className="grid justify-items-center gap-3 py-12 text-center text-muted-foreground">
            {items === null ? "" : items.length ? "No matches" : <>{c.empty}<Button onClick={() => open("new")}><Plus />Create {c.noun}</Button></>}
          </CommandEmpty>
          {shown.map(i => (
            <CommandItem key={i.id} value={i.id} onSelect={() => {}} onDoubleClick={() => run(i)} className="group gap-2 py-1.5">
              {kind === "snippets" ? <TextQuote className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <Bookmark className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span className="min-w-0 flex-1 truncate">{i.name}</span>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete ${i.name}`} onClick={e => { e.stopPropagation(); del(i) }}
                className="opacity-0 group-hover:opacity-100 group-data-[selected=true]:opacity-100"><X /></Button>
            </CommandItem>
          ))}
        </CommandList>
        <aside className="flex min-w-0 flex-1 flex-col border-l p-4" aria-label="Preview">
          {current ? (
            <>
              <div className="mb-2 flex items-center gap-2">
                <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{current.name}</h2>
                <Button variant="ghost" size="icon-xs" aria-label={`Edit ${current.name}`} onClick={() => open(current)}><Pencil /></Button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto rounded-lg bg-card p-2">
                <pre data-selectable className="font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">{current.value}</pre>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{c.hint}</p>
            </>
          ) : <p className="m-auto text-muted-foreground">Select an item to preview it</p>}
        </aside>
      </div>
    </Command>
  )
}
