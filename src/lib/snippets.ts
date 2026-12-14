import { invoke } from "./ipc"

const p2 = (n: number) => String(n).padStart(2, "0")

/** Fill {date} {time} {datetime} {clipboard} {uuid}. Unknown {words} are left as typed. */
export async function expand(text: string): Promise<string> {
  const d = new Date(), date = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, time = `${p2(d.getHours())}:${p2(d.getMinutes())}`
  const clip = text.includes("{clipboard}") ? await invoke<string>("paste") : ""
  const vals: Record<string, () => string> = { date: () => date, time: () => time, datetime: () => `${date} ${time}`, clipboard: () => clip, uuid: () => crypto.randomUUID() }
  return text.replace(/\{(date|time|datetime|clipboard|uuid)\}/g, (_, k: string) => vals[k]())
}
