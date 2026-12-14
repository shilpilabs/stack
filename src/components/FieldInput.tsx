import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Field } from "@/lib/types"

export function FieldInput({ f, value, onChange, autoFocus }: { f: Field; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const id = "f-" + f.id
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-muted-foreground">{f.label}</Label>
      {f.type === "area" ? <Textarea id={id} autoFocus={autoFocus} rows={f.rows ?? 6} value={value} spellCheck={false} placeholder={f.ph} className="font-mono text-xs" onChange={e => onChange(e.target.value)} />
        : f.type === "select" ? (
          <Select value={value} onValueChange={onChange}>
            <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{f.opts!.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        ) : <Input id={id} autoFocus={autoFocus} type={f.type === "text" ? "text" : f.type} value={value} placeholder={f.ph} autoComplete="off" spellCheck={false} onChange={e => onChange(e.target.value)} />}
    </div>
  )
}

export const defaults = (fields: Field[] = []) => Object.fromEntries(fields.map(f => [f.id, f.def ?? (f.type === "select" ? f.opts![0][0] : "")]))
