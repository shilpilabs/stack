import { useEffect, useRef, useState } from "react"
import { Copy, Download, ClipboardPaste, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { FieldInput, defaults } from "./FieldInput"
import { copyText, invoke, save } from "@/lib/ipc"
import type { TextTool as TT } from "@/lib/types"

export function TextTool({ t }: { t: TT }) {
  const [vals, setVals] = useState(() => defaults(t.fields))
  const [out, setOut] = useState("")
  const [svg, setSvg] = useState("")
  const [err, setErr] = useState("")
  const seq = useRef(0)

  const run = async (v = vals) => {
    const my = ++seq.current
    try {
      const r = await t.run(v); if (my !== seq.current) return
      if (typeof r === "string") { setOut(r); setSvg("") } else { setSvg(r.svg); setOut(r.svg) }
      setErr("")
    } catch (e) { if (my === seq.current) { setOut(""); setSvg(""); setErr(e instanceof Error ? e.message : String(e)) } }
  }
  useEffect(() => { const id = setTimeout(() => !t.gen && run(), 120); return () => clearTimeout(id) }, [vals]) // live, debounced
  useEffect(() => { if (t.gen) run() }, [])

  const first = t.fields.find(f => f.type === "area" || f.type === "text")
  const paste = async () => { const p = await invoke<string>("paste"); if (first) setVals(s => ({ ...s, [first.id]: p })) }
  const copy = async () => { if (out) { await copyText(out); toast.success("Copied") } }
  const saveAs = async () => {
    if (!out) return
    const p = await save({ defaultPath: t.id + (svg ? ".svg" : ".txt") })
    if (p) { await invoke("write_text", { path: p, text: out }); toast.success("Saved") }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {t.gen ? <Button onClick={() => run()}><RefreshCw />{t.gen}</Button>
          : first && <Button variant="outline" onClick={paste}><ClipboardPaste />Paste</Button>}
        <span className="flex-1" />
        <Button variant="outline" onClick={copy} disabled={!out}><Copy />Copy result</Button>
        <Button variant="outline" onClick={saveAs} disabled={!out}><Download />Save</Button>
      </div>
      {t.fields.map((f, i) => <FieldInput key={f.id} autoFocus={i === 0} f={f} value={vals[f.id]} onChange={v => setVals(s => ({ ...s, [f.id]: v }))} />)}
      {err && <p role="alert" className="text-destructive">{err}</p>}
      {svg ? <img alt="QR code" src={"data:image/svg+xml;utf8," + encodeURIComponent(svg)} className="size-60 rounded-lg border bg-white p-2" />
        : <Textarea readOnly rows={6} value={out} aria-label="Result" spellCheck={false} className="bg-card font-mono text-xs" />}
    </div>
  )
}
