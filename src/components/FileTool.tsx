import { useEffect, useRef, useState } from "react"
import { ArrowDown, ArrowUp, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { FieldInput, defaults } from "./FieldInput"
import { base, getCurrentWebview, invoke, open, save } from "@/lib/ipc"
import type { FileTool as FT } from "@/lib/types"

export function FileTool({ t }: { t: FT }) {
  const [files, setFiles] = useState<string[]>([])
  const [vals, setVals] = useState(() => defaults(t.fields))
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const min = t.multi ?? 1
  const add = (ps: string[]) => {
    const ok = ps.filter(p => t.exts.includes(p.split(".").pop()!.toLowerCase()))
    if (!ok.length) return toast.error("Unsupported file type")
    setFiles(f => t.multi ? [...f, ...ok] : [ok[0]])
  }
  const addRef = useRef(add); addRef.current = add

  useEffect(() => { // Tauri delivers real file paths for drops
    const un = getCurrentWebview().onDragDropEvent(e => {
      const p = e.payload
      setOver(p.type === "enter" || p.type === "over")
      if (p.type === "drop") addRef.current(p.paths)
    })
    return () => { un.then(f => f()) }
  }, [])

  const pick = async () => {
    const r = await open({ multiple: !!t.multi, filters: [{ name: t.exts.join(", "), extensions: t.exts }] })
    if (r) add([r].flat())
  }
  const move = (i: number, d: number) => setFiles(f => { const g = [...f];[g[i], g[i + d]] = [g[i + d], g[i]]; return g })

  const go = async () => {
    for (const f of t.fields ?? []) if (f.req && !vals[f.id].trim()) return toast.error(`${f.label} is required`)
    const stem = files[0].replace(/\.[^.\\/]+$/, "")
    const out = t.out.dir ? await open({ directory: true })
      : await save({ defaultPath: `${stem}_${t.out.suffix}.${t.out.ext}`, filters: [{ name: t.out.ext!, extensions: [t.out.ext!] }] })
    if (!out) return
    setBusy(true)
    try { toast.success(await invoke<string>("run", { tool: t.id, files, opts: vals, output: out }), { description: base(out) }) }
    catch (e) { toast.error(String(e)) }
    setBusy(false)
  }

  return (
    <div className="grid gap-4">
      <button onClick={pick} className={"rounded-lg border-2 border-dashed bg-card px-4 py-7 text-center text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none " + (over ? "border-foreground/60 text-foreground" : "")}>
        {t.multi ? `Drop ${t.exts[0] === "pdf" ? "PDFs" : "images"} here, or click to add` : "Drop a PDF here, or click to choose"}
      </button>
      {files.length > 0 && (
        <ul className="grid gap-1">
          {files.map((f, i) => (
            <li key={f + i} className="flex items-center gap-1 rounded-md bg-card py-1 pr-1 pl-3">
              {t.multi && <span className="w-5 text-muted-foreground tabular-nums">{i + 1}</span>}
              <span className="flex-1 truncate" title={f}>{base(f)}</span>
              {t.multi && files.length > 1 && <>
                <Button variant="ghost" size="icon-xs" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon-xs" aria-label="Move down" disabled={i === files.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              </>}
              <Button variant="ghost" size="icon-xs" aria-label={"Remove " + base(f)} onClick={() => setFiles(fs => fs.filter((_, j) => j !== i))}><X /></Button>
            </li>
          ))}
        </ul>
      )}
      {t.fields?.map(f => <FieldInput key={f.id} f={f} value={vals[f.id]} onChange={v => setVals(s => ({ ...s, [f.id]: v }))} />)}
      <div className="flex justify-end"><Button onClick={go} disabled={files.length < min || busy}>{busy ? "Working…" : t.go}</Button></div>
    </div>
  )
}
