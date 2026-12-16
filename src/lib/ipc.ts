import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { getCurrentWebview } from "@tauri-apps/api/webview"
import { open as dOpen, save as dSave } from "@tauri-apps/plugin-dialog"
import { getSettings } from "./settings"

export { invoke, listen, getCurrentWebview }

// The launcher hides on blur; a native dialog would trigger that, so suspend it while one is open.
async function guard<T>(f: () => Promise<T>): Promise<T> {
  await invoke("set_autohide", { on: false })
  try { return await f() } finally { await invoke("set_autohide", { on: getSettings().autohide }) }
}
export const open: typeof dOpen = ((o: Parameters<typeof dOpen>[0]) => guard(() => dOpen(o))) as typeof dOpen
export const save: typeof dSave = ((o: Parameters<typeof dSave>[0]) => guard(() => dSave(o))) as typeof dSave
export const base = (p: string) => p.split(/[\\/]/).pop() ?? p
export const copyText = (text: string) => invoke("copy", { text })

export type Clip = { id: number; kind: "text" | "image"; text: string; w: number; h: number; bytes: number; count: number; pinned: boolean; ts: number }
export type ClipSettings = { days: number; skip_secrets: boolean; images: boolean; paused: boolean; ignore_apps: string[] }
