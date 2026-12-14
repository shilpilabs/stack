import { useMemo, useRef, useState } from "react"
import { ClipboardPaste, Copy, Eraser } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { evalLine } from "@/lib/calc"
import { copyText, invoke } from "@/lib/ipc"

const KEY = "toolbox.calc"
const EXAMPLE = "20% of 150\n5 km to mi\n100 f to c\ntoday + 30 days"

type Res = { ok: boolean; text: string }
const solve = (l: string): Res => {
  try { const r = evalLine(l); return { ok: true, text: r == null ? "" : String(r) } }
  catch (e) { return { ok: false, text: e instanceof Error ? e.message : String(e) } }
}

// Notepad-style: expressions on the left, answers aligned line-for-line on the right.
export function Calculator() {
  const [text, setText] = useState(() => localStorage.getItem(KEY) ?? "")
  const out = useRef<HTMLDivElement>(null)
  const lines = text.split("\n")
  const res = useMemo(() => lines.map(solve), [text]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: string) => { setText(v); localStorage.setItem(KEY, v) }

  const copyAll = async () => {
    const s = res.map(r => (r.ok ? r.text : "")).join("\n").trim()
    if (s) { await copyText(s); toast.success("Copied results") }
  }
  const paste = async () => set(text + (text && !text.endsWith("\n") ? "\n" : "") + await invoke<string>("paste"))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="sm" onClick={paste}><ClipboardPaste />Paste</Button>
        <Button variant="ghost" size="sm" onClick={copyAll} disabled={!res.some(r => r.ok && r.text)}><Copy />Copy results</Button>
        <Button variant="ghost" size="sm" onClick={() => set("")} disabled={!text}><Eraser />Clear</Button>
        <span className="flex-1" />
        {!text && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set(EXAMPLE)}>Try an example</Button>}
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg border bg-card font-mono text-sm leading-6 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <textarea autoFocus aria-label="Calculations" value={text} onChange={e => set(e.target.value)} placeholder={"Type a calculation, one per line\n" + EXAMPLE.split("\n")[0]}
          spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" wrap="off"
          onScroll={e => { if (out.current) out.current.scrollTop = e.currentTarget.scrollTop }}
          className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 whitespace-pre outline-none placeholder:text-muted-foreground" />
        <div ref={out} aria-label="Results" className="w-[40%] shrink-0 overflow-hidden border-l bg-muted/40 px-3 py-2 text-right">
          {res.map((r, i) => r.text
            ? <button key={i} type="button" title={r.ok ? "Click to copy" : undefined} disabled={!r.ok}
                onClick={() => copyText(r.text).then(() => toast.success("Copied " + r.text))}
                className={"block h-6 w-full truncate text-right " + (r.ok ? "font-medium text-foreground hover:text-primary" : "text-xs text-destructive")}>{r.text}</button>
            : <div key={i} className="h-6" />)}
        </div>
      </div>
    </div>
  )
}
