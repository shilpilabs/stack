import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AccentPicker, Card, ClipboardPrefs, HotkeyRecorder, Row, ThemePicker } from "./prefs"
import { invoke } from "@/lib/ipc"
import { updateSettings, useSettings } from "@/lib/settings"

export function Settings({ onWelcome }: { onWelcome: () => void }) {
  const s = useSettings()
  return (
    <Tabs defaultValue="general" className="gap-4">
      <TabsList>
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="appearance">Appearance</TabsTrigger>
        <TabsTrigger value="clipboard">Clipboard</TabsTrigger>
      </TabsList>
      <TabsContent value="general">
        <Card>
          <Row label="Open Stash with" desc="Works from any app. Click to record a new shortcut."><HotkeyRecorder /></Row>
          <Row label="Hide when I switch to another app" htmlFor="autohide">
            <Switch id="autohide" checked={s.autohide} onCheckedChange={on => { updateSettings({ autohide: on }); invoke("set_autohide", { on }) }} />
          </Row>
          <Row label="Welcome tour" desc="Walk through the basics again."><Button variant="outline" onClick={onWelcome}>Show</Button></Row>
        </Card>
      </TabsContent>
      <TabsContent value="appearance" className="grid gap-5">
        <section className="grid gap-2"><h2 className="text-xs text-muted-foreground">Theme</h2><ThemePicker /></section>
        <section className="grid gap-2"><h2 className="text-xs text-muted-foreground">Accent color</h2><AccentPicker /></section>
      </TabsContent>
      <TabsContent value="clipboard">
        <ClipboardPrefs />
        <p className="mt-3 text-xs text-muted-foreground">History stays on this Mac, stored unencrypted. Nothing is sent anywhere.</p>
      </TabsContent>
    </Tabs>
  )
}
