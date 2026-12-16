import { useEffect, useState } from "react"
import { Check, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Kbd } from "./Kbd"
import { cn } from "@/lib/utils"
import { hotkeyFromEvent, hotkeyParts } from "@/lib/hotkey"
import { invoke, listen, type ClipSettings } from "@/lib/ipc"
import { ACCENTS, THEMES, updateSettings, useSettings } from "@/lib/settings"

export const Card = ({ children }: { children: React.ReactNode }) => <div className="divide-y rounded-lg border bg-card">{children}</div>
export const Row = ({ label, desc, htmlFor, children }: { label: string; desc?: string; htmlFor?: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-6 px-4 py-2.5">
    <div className="min-w-0">
      <Label htmlFor={htmlFor} className="text-sm font-medium">{label}</Label>
      {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
)

/** Live hotkey state, kept in sync with the backend. */
export function useHotkey() {
  const [hk, setHk] = useState("")
  useEffect(() => {
    invoke<string>("hotkey").then(setHk)
    const un = listen<string>("hotkey", e => setHk(e.payload))
    return () => { un.then(f => f()) }
  }, [])
  return hk
}

// Common defaults of other launchers; the OS only refuses a shortcut it already owns.
const CLASHES: Record<string, string> = { "super+space": "Spotlight", "alt+space": "Raycast or Alfred", "ctrl+space": "Input source switching", "super+alt+space": "Finder search" }

export function HotkeyRecorder() {
  const hk = useHotkey()
  const [rec, setRec] = useState(false)
  const [held, setHeld] = useState("")

  useEffect(() => {
    if (!rec) return
    setHeld("")
    document.documentElement.dataset.recording = "1" // tells App to ignore Esc / ⌘K meanwhile
    const onKey = async (e: KeyboardEvent) => {
      e.preventDefault(); e.stopImmediatePropagation()
      if (e.key === "Escape") return setRec(false)
      const next = hotkeyFromEvent(e)
      if (!next) { setHeld(e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ? "" : "Hold ⌘, ⌃ or ⌥ too"); return }
      setRec(false)
      try {
        await invoke("set_hotkey", { shortcut: next }); toast.success("Shortcut updated")
        const clash = CLASHES[next]; if (clash) toast.warning(`${clash} also uses this shortcut`)
      }
      catch (err) { toast.error(String(err)) }
    }
    // Space/Enter would otherwise "click" the focused button on keyup and re-arm the recorder.
    const onUp = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation() }
    addEventListener("keydown", onKey, true); addEventListener("keyup", onUp, true)
    return () => { removeEventListener("keydown", onKey, true); setTimeout(() => removeEventListener("keyup", onUp, true), 400); setTimeout(() => delete document.documentElement.dataset.recording, 0) }
  }, [rec])

  return (
    <div className="flex items-center gap-1.5">
      <Button variant="outline" onClick={() => setRec(r => !r)} aria-label="Change shortcut" className="min-w-36 justify-center">
        {rec ? <span className="text-muted-foreground">{held || "Press new shortcut…"}</span>
          : hk ? <span className="flex items-center gap-1">{hotkeyParts(hk).map((p, i) => <Kbd key={i}>{p}</Kbd>)}</span>
          : <span className="text-muted-foreground">Not set</span>}
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Reset shortcut to default" title="Reset to ⌃⇧Space"
        onClick={() => invoke("set_hotkey", { shortcut: "ctrl+shift+space" }).catch(e => toast.error(String(e)))}><RotateCcw /></Button>
    </div>
  )
}

export function ThemePicker() {
  const s = useSettings()
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {THEMES.map(t => (
        <button key={t.id} role="radio" aria-checked={s.theme === t.id} onClick={() => updateSettings({ theme: t.id })}
          className={cn("flex items-center gap-2 rounded-lg border p-2 text-left transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none", s.theme === t.id && "border-primary ring-1 ring-primary")}>
          <span className="flex shrink-0 overflow-hidden rounded-md border"><span className="h-6 w-4" style={{ background: t.swatch[0] }} /><span className="h-6 w-4" style={{ background: t.swatch[1] }} /></span>
          <span className="truncate">{t.name}</span>
        </button>
      ))}
    </div>
  )
}

export function AccentPicker() {
  const s = useSettings()
  return (
    <div role="radiogroup" aria-label="Accent color" className="flex flex-wrap gap-2">
      {ACCENTS.map(a => (
        <button key={a.id} role="radio" aria-checked={s.accent === a.id} onClick={() => updateSettings({ accent: a.id })}
          className="flex w-16 flex-col items-center gap-1 rounded-lg p-1 text-xs hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
          <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: a.hex }}>{s.accent === a.id && <Check className="size-4" />}</span>
          <span className={s.accent === a.id ? "text-foreground" : "text-muted-foreground"}>{a.name}</span>
        </button>
      ))}
    </div>
  )
}

const DAYS: [string, string][] = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"], ["0", "Forever"]]
export function ClipboardPrefs({ compact }: { compact?: boolean }) {
  const [c, setC] = useState<ClipSettings | null>(null)
  useEffect(() => { invoke<ClipSettings>("clip_settings_get").then(setC) }, [])
  if (!c) return null
  const save = (n: ClipSettings) => { setC(n); invoke("clip_settings_set", { days: n.days, skipSecrets: n.skip_secrets, images: n.images, ignoreApps: n.ignore_apps }) }
  return (
    <Card>
      <Row label="Record clipboard history" htmlFor="rec">
        <Switch id="rec" checked={!c.paused} onCheckedChange={on => { setC({ ...c, paused: !on }); invoke("clip_pause", { paused: !on }) }} />
      </Row>
      <Row label="Save copied images" htmlFor="img"><Switch id="img" checked={c.images} onCheckedChange={v => save({ ...c, images: v })} /></Row>
      <Row label="Skip passwords & keys" htmlFor="skip" desc="Best-effort guess; it can miss some.">
        <Switch id="skip" checked={c.skip_secrets} onCheckedChange={v => save({ ...c, skip_secrets: v })} />
      </Row>
      <Row label="Keep history for">
        <Select value={String(c.days)} onValueChange={v => save({ ...c, days: +v })}>
          <SelectTrigger className="w-32" aria-label="Keep history for"><SelectValue /></SelectTrigger>
          <SelectContent>{DAYS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
      </Row>
      {!compact && <div className="grid gap-1.5 px-4 py-2.5">
        <Label htmlFor="ignore" className="text-sm font-medium">Never save copies from</Label>
        <Textarea id="ignore" rows={3} spellCheck={false} className="text-sm" defaultValue={c.ignore_apps.join("\n")}
          onBlur={e => save({ ...c, ignore_apps: e.target.value.split("\n").map(x => x.trim()).filter(Boolean) })} />
        <p className="text-xs text-muted-foreground">One app name per line. Anything a password manager marks as private is skipped automatically.</p>
      </div>}
    </Card>
  )
}
