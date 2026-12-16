import { useCallback, useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { invoke } from "@/lib/ipc"

type Proc = { pid: number; cpu: number; mem: number; name: string }
const size = (b: number) => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.round(b / 1e3)} KB`
const COLS = "grid grid-cols-[minmax(0,1fr)_4rem_5rem_12rem] items-center gap-3 px-3"

function Processes({ q }: { q: string }) {
  const [procs, setProcs] = useState<Proc[]>([])
  const [by, setBy] = useState<"cpu" | "mem">("cpu")
  const [ask, setAsk] = useState<number | null>(null)
  const load = useCallback(() => invoke<Proc[]>("procs").then(setProcs).catch(e => toast.error(String(e))), [])
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t) }, [load])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return procs.filter(p => !s || p.name.toLowerCase().includes(s) || String(p.pid) === s).sort((a, b) => b[by] - a[by]).slice(0, 100)
  }, [procs, q, by])

  const kill = async (p: Proc, force: boolean) => {
    try { await invoke("proc_kill", { pid: p.pid, force }); toast.success(`${force ? "Force quit" : "Quit"} ${p.name}`) }
    catch (e) { toast.error(String(e)) }
    setAsk(null); setTimeout(load, 500)
  }
  const sort = (k: "cpu" | "mem", label: string) => (
    <button className={"text-right " + (by === k ? "text-foreground" : "hover:text-foreground")} onClick={() => setBy(k)}>{label}{by === k && " ↓"}</button>
  )

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border">
      <div className={COLS + " border-b bg-muted/40 py-2 text-xs font-medium text-muted-foreground"}>
        <span>Name</span>{sort("cpu", "CPU")}{sort("mem", "Memory")}<span />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {rows.map(p => (
          <div key={p.pid} className={COLS + " group h-10 border-b border-border/60 last:border-b-0 hover:bg-muted/50 focus-within:bg-muted/50"}>
            <span className="truncate" title={`${p.name} · PID ${p.pid}`}>{p.name}<span className="ml-2 text-xs text-muted-foreground">{p.pid}</span></span>
            <span className={"text-right tabular-nums " + (p.cpu < 0.1 ? "text-muted-foreground/50" : "")}>{p.cpu.toFixed(1)}%</span>
            <span className="text-right tabular-nums text-muted-foreground">{size(p.mem)}</span>
            {ask === p.pid ? (
              <span className="flex justify-end gap-1">
                <Button size="xs" onClick={() => kill(p, false)}>Confirm</Button>
                <Button size="xs" variant="destructive" onClick={() => kill(p, true)}>Force quit</Button>
                <Button size="xs" variant="ghost" aria-label="Cancel" onClick={() => setAsk(null)}>×</Button>
              </span>
            ) : (
              <span className="flex justify-end">
                <Button size="xs" variant="outline" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Quit ${p.name}`} onClick={() => setAsk(p.pid)}>Quit</Button>
              </span>
            )}
          </div>
        ))}
        {!rows.length && <p className="px-3 py-10 text-center text-muted-foreground">No matching processes.</p>}
      </div>
    </div>
  )
}

export function System() {
  const [q, setQ] = useState("")
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by name or PID" aria-label="Filter processes" className="h-8 pl-8" />
      </div>
      <div className="min-h-0 flex-1"><Processes q={q} /></div>
    </div>
  )
}
