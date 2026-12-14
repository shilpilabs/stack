import { useState } from "react"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Icon } from "./icon"
import { GROUPS, TOOLS } from "@/lib/tools"
import { invoke } from "@/lib/ipc"

// Name matches rank first (prefix, then substring); hint/group matches rank last. No fuzzy matching.
const rank = (value: string, search: string, keywords?: string[]) => {
  const q = search.trim().toLowerCase(), v = value.toLowerCase()
  return !q || v.startsWith(q) ? 1 : v.includes(q) ? 0.8 : keywords?.join(" ").toLowerCase().includes(q) ? 0.5 : 0
}

export function Home({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState("")
  const row = (t: (typeof TOOLS)[number]) => (
    <CommandItem key={t.id} value={t.name} keywords={[t.hint, GROUPS.find(([g]) => g === t.group)?.[1] ?? ""]} onSelect={() => onOpen(t.id)} className="gap-3 py-2">
      <span className="grid size-7 place-items-center rounded-md border bg-card text-muted-foreground group-data-[selected=true]:text-foreground"><Icon name={t.icon} className="size-4" /></span>
      <span className="shrink-0 font-medium">{t.name}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{t.hint}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{GROUPS.find(([g]) => g === t.group)?.[1] ?? "Tool"}</span>
    </CommandItem>
  )
  return (
    <Command loop filter={rank} className="min-h-0 flex-1 bg-transparent">
      <CommandInput autoFocus value={q} onValueChange={setQ} placeholder="Search for tools and actions…" className="h-12 text-[15px]"
        onKeyDown={e => { if (e.key === "Escape") q ? setQ("") : invoke("hide_window") }} />
      <CommandList className="max-h-none flex-1 p-1.5">
        <CommandEmpty className="py-12 text-center text-muted-foreground">No tools match.</CommandEmpty>
        <CommandGroup>{TOOLS.filter(t => !t.group).map(row)}</CommandGroup>
        {GROUPS.map(([g, name]) => <CommandGroup key={g} heading={name}>{TOOLS.filter(t => t.group === g).map(row)}</CommandGroup>)}
      </CommandList>
    </Command>
  )
}
