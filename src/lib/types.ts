export type Group = "pdf" | "img" | "dev" | "text" | "app"
export type Field = {
  id: string; label: string; type: "area" | "text" | "number" | "password" | "select"
  opts?: [string, string][]; def?: string; ph?: string; rows?: number; req?: boolean
}
type Base = { id: string; name: string; hint: string; icon: string }
export type FileTool = Base & {
  kind: "file"; group: Group; exts: string[]; multi?: number; fields?: Field[]
  out: { dir?: true; ext?: string; suffix?: string }; go: string
}
export type TextTool = Base & {
  kind: "text"; group?: Group; fields: Field[]; gen?: string
  run: (v: Record<string, string>) => string | { svg: string } | Promise<string | { svg: string }>
}
/** Tools with a bespoke screen. */
export type CustomTool = Base & { kind: "clip" | "emoji" | "snippets" | "links" | "color" | "settings" | "system"; group?: Group }
export type Tool = FileTool | TextTool | CustomTool
