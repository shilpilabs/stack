import { useState } from "react"
import { ArrowLeft, ArrowRight, ClipboardList, Keyboard, Palette } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AccentPicker, ClipboardPrefs, HotkeyRecorder, ThemePicker, useHotkey } from "./prefs"
import { Kbd } from "./Kbd"
import { hotkeyParts } from "@/lib/hotkey"
import { Logo } from "./Logo"
import { cn } from "@/lib/utils"

const STEPS = [
  { icon: null, title: "Welcome to Stack", sub: "One search box for PDFs, images, text and developer tools, plus a clipboard history and an emoji picker." },
  { icon: Keyboard, title: "Choose your shortcut", sub: "Open Stack from any app. Click the shortcut to record a new one." },
  { icon: ClipboardList, title: "Clipboard history", sub: "Stack can remember what you copy, including images, so you can find it again." },
  { icon: Palette, title: "Make it yours", sub: "Pick a theme and an accent color. You can change them later in Settings." },
]

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const hk = useHotkey()
  const { icon: Icon, title, sub } = STEPS[i], last = i === STEPS.length - 1

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Button variant="ghost" size="sm" onClick={onDone} className="absolute top-3 right-3 z-10 text-muted-foreground">Skip</Button>
      <div className="flex min-h-0 flex-1 overflow-auto px-6 py-4">
        <div className="m-auto flex w-full max-w-lg flex-col items-center gap-3 text-center">
          {Icon ? <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Icon className="size-5" aria-hidden /></span> : <Logo className="size-10" />}
          <div><h1 className="text-lg font-semibold">{title}</h1><p className="mt-0.5 text-balance text-muted-foreground">{sub}</p></div>
          <div className="w-full text-left">
            {i === 0 && (
              <p className="text-center text-muted-foreground">
                Open it anytime with{" "}
                <span className="inline-flex items-center gap-1 align-middle">{hotkeyParts(hk).map((p, k) => <Kbd key={k}>{p}</Kbd>)}</span>
              </p>
            )}
            {i === 1 && <div className="flex justify-center"><HotkeyRecorder /></div>}
            {i === 2 && <><ClipboardPrefs compact /><p className="mt-2 text-center text-xs text-muted-foreground">Stored on this Mac only, unencrypted. Nothing is sent anywhere.</p></>}
            {i === 3 && <div className="grid gap-3"><ThemePicker /><AccentPicker /></div>}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t px-4 py-3">
        <Button variant="ghost" onClick={() => setI(i - 1)} disabled={i === 0}><ArrowLeft />Back</Button>
        <div className="flex gap-1.5" role="img" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((_, k) => <span key={k} className={cn("size-1.5 rounded-full", k === i ? "bg-primary" : "bg-muted-foreground/40")} />)}
        </div>
        <Button onClick={() => last ? onDone() : setI(i + 1)}>{last ? "Start using Stack" : "Continue"}{!last && <ArrowRight />}</Button>
      </div>
    </div>
  )
}
