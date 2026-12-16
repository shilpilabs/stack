import { useEffect, useState } from "react"
import { ChevronLeft } from "lucide-react"
import { Toaster } from "@/components/ui/sonner"
import { Button } from "@/components/ui/button"
import { Clipboard } from "./components/Clipboard"
import { ColorPicker } from "./components/ColorPicker"
import { Emoji } from "./components/Emoji"
import { FileTool } from "./components/FileTool"
import { Home } from "./components/Home"
import { Keys } from "./components/Kbd"
import { Library } from "./components/Library"
import { Onboarding } from "./components/Onboarding"
import { useHotkey } from "./components/prefs"
import { Settings } from "./components/Settings"
import { TextTool } from "./components/TextTool"
import { Logo } from "./components/Logo"
import { System } from "./components/System"
import { Calculator } from "./components/Calculator"
import { BY_ID } from "./lib/tools"
import { invoke, listen } from "./lib/ipc"
import { getSettings } from "./lib/settings"
import { hotkeyLabel } from "./lib/hotkey"
import { checkForUpdates } from "./lib/update"

const ONBOARDED = "toolbox.onboarded"
type Keys = [string, string][]
const KEYS: Record<string, Keys> = {
  clip: [["↵", "Copy & close"], ["⌘P", "Pin"], ["⌘⌫", "Delete"], ["esc", "Back"]],
  emoji: [["↵", "Copy & close"], ["←↑↓→", "Navigate"], ["esc", "Back"]],
  snippets: [["↵", "Copy & close"], ["⌘N", "New"], ["⌘E", "Edit"], ["⌘⌫", "Delete"], ["esc", "Back"]],
  links: [["↵", "Open"], ["⌘N", "New"], ["⌘E", "Edit"], ["⌘⌫", "Delete"], ["esc", "Back"]],
}

export default function App() {
  const [id, setId] = useState<string | null>(null)
  const hotkey = useHotkey()
  const [welcome, setWelcome] = useState(() => !localStorage.getItem(ONBOARDED))
  const tool = id ? BY_ID[id] : null
  const own = ["clip", "emoji", "snippets", "links"].includes(tool?.kind ?? "") // these draw their own search header

  useEffect(() => {
    invoke("set_autohide", { on: getSettings().autohide })
    invoke("set_dock", { on: getSettings().dock })
    const upd = getSettings().autoupdate ? setTimeout(() => checkForUpdates(false), 8000) : undefined
    // Reopening keeps the current screen and puts the cursor back in the field you left, ready to paste.
    let last: HTMLElement | null = null
    const onFocusIn = (e: FocusEvent) => { const t = e.target as HTMLElement; if (t.matches("input,textarea,[contenteditable]")) last = t }
    document.addEventListener("focusin", onFocusIn)
    const unShown = listen("shown", () => setTimeout(() => {
      const el = last?.isConnected ? last : document.querySelector<HTMLElement>("main input, main textarea, input, textarea")
      el?.focus()
    }, 50))
    const unGoto = listen<string>("goto", e => setId(e.payload)) // tray menu: Settings…
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.dataset.recording) return // recording a new shortcut
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setId(null) }
      else if ((e.metaKey || e.ctrlKey) && e.key === ",") { e.preventDefault(); setId("settings") }
      // Let open popovers/selects consume Escape first.
      else if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[data-radix-popper-content-wrapper]")) setId(null)
    }
    addEventListener("keydown", onKey)
    return () => { clearTimeout(upd); document.removeEventListener("focusin", onFocusIn); removeEventListener("keydown", onKey); unShown.then(f => f()); unGoto.then(f => f()) }
  }, [])

  const back = () => setId(null)
  const finish = () => { localStorage.setItem(ONBOARDED, "1"); setWelcome(false); setId(null) }
  if (welcome) return <div className="flex h-full flex-col overflow-hidden rounded-xl border bg-background"><Onboarding onDone={finish} /><Toaster position="bottom-center" /></div>
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border bg-background">
      {!tool ? <Home onOpen={setId} /> : tool.kind === "clip" ? <Clipboard onBack={back} /> : tool.kind === "emoji" ? <Emoji onBack={back} /> : tool.kind === "snippets" || tool.kind === "links" ? <Library key={tool.kind} kind={tool.kind} onBack={back} /> : (
        <>
          <header className="flex items-center gap-2 border-b px-3 py-2.5">
            <Button variant="ghost" size="icon-sm" aria-label="Back to all tools" onClick={back}><ChevronLeft /></Button>
            <h1 className="text-[15px] font-semibold">{tool.name}</h1>
          </header>
          <main className={"min-h-0 flex-1 px-5 py-4 " + (tool.id === "calc" || tool.kind === "system" ? "flex flex-col overflow-hidden" : "overflow-auto")}>
            {tool.kind !== "system" && <p className="mb-4 text-muted-foreground">{tool.hint}</p>}
            {tool.id === "calc" ? <Calculator /> : tool.kind === "file" ? <FileTool key={tool.id} t={tool} /> : tool.kind === "text" ? <TextTool key={tool.id} t={tool} />
              : tool.kind === "color" ? <ColorPicker /> : tool.kind === "system" ? <System /> : <Settings onWelcome={() => setWelcome(true)} />}
          </main>
        </>
      )}
      <footer className="flex shrink-0 items-center gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
        {!tool && <Logo className="size-5 shrink-0" />}
        <Keys keys={tool ? KEYS[tool.kind] ?? [["esc", "Back"]] : [["↵", "Open"], ["↑↓", "Navigate"], ["esc", "Hide"]]} />
        <span className="flex-1" />
        {!tool && hotkey && <span>{hotkeyLabel(hotkey)} to open</span>}
        {tool && !own && <span>⌘, Settings</span>}
      </footer>
      <Toaster position="bottom-center" />
    </div>
  )
}
