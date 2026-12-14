import { invoke } from "./ipc"

/** User lists live in a JSON file in the app data folder (not WebView storage), so they survive cache clears. */
export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  try { const s = await invoke<string>("kv_get", { key }); return s ? JSON.parse(s) : fallback } catch { return fallback }
}
export const kvSet = (key: string, value: unknown) => invoke("kv_set", { key, value: JSON.stringify(value) })
