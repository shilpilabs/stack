import { DEV_TOOLS } from "./devtools"
import type { Field, FileTool, Group, Tool } from "./types"

const pw = (label: string, req?: boolean): Field => ({ id: "password", label, type: "password", req })
const pages = (label: string, req?: boolean): Field => ({ id: "pages", label, type: "text", ph: "e.g. 1-3,5,8-", req })
const PDF = ["pdf"], IMG = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"]
const pdfOut = (suffix: string) => ({ ext: "pdf", suffix })

const FILE_TOOLS: Omit<FileTool, "kind">[] = [
  { id: "unlock", group: "pdf", name: "Remove password", icon: "LockOpen", hint: "Save an unprotected copy of a PDF.", exts: PDF, fields: [pw("Current password (blank if none)")], out: pdfOut("unlocked"), go: "Remove password" },
  { id: "protect", group: "pdf", name: "Add password", icon: "Lock", hint: "Encrypt a PDF with a password (AES-128).", exts: PDF, fields: [pw("New password", true)], out: pdfOut("protected"), go: "Add password" },
  { id: "merge", group: "pdf", name: "Merge", icon: "Merge", hint: "Combine PDFs in the order listed.", exts: PDF, multi: 2, out: pdfOut("merged"), go: "Merge PDFs" },
  { id: "split", group: "pdf", name: "Split", icon: "Split", hint: "Each comma-separated range becomes a file. Blank = one file per page.", exts: PDF, fields: [pages("Ranges (optional)")], out: { dir: true }, go: "Split into folder" },
  { id: "extract", group: "pdf", name: "Extract pages", icon: "FileOutput", hint: "Keep only the pages you list (document order).", exts: PDF, fields: [pages("Pages to keep", true)], out: pdfOut("extract"), go: "Extract pages" },
  { id: "delete", group: "pdf", name: "Delete pages", icon: "FileMinus", hint: "Remove the pages you list.", exts: PDF, fields: [pages("Pages to delete", true)], out: pdfOut("trimmed"), go: "Delete pages" },
  { id: "rotate", group: "pdf", name: "Rotate", icon: "RotateCw", hint: "Rotate all pages or only the ones you list.", exts: PDF,
    fields: [{ id: "angle", label: "Rotate by", type: "select", def: "90", opts: [["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"]] }, pages("Pages (blank = all)")], out: pdfOut("rotated"), go: "Rotate" },
  { id: "compress", group: "pdf", name: "Compress", icon: "Minimize2", hint: "Drop unused objects and compress streams. Does not recompress images.", exts: PDF, out: pdfOut("compressed"), go: "Compress" },
  { id: "pdftext", group: "pdf", name: "Extract text", icon: "FileText", hint: "Save the text of a PDF as .txt. Scanned pages have no text.", exts: PDF, out: { ext: "txt", suffix: "text" }, go: "Extract text" },
  { id: "imgconvert", group: "img", name: "Convert & resize", icon: "Image", hint: "Change format, shrink or recompress many images at once.", exts: IMG, multi: 1,
    fields: [{ id: "format", label: "Format", type: "select", def: "keep", opts: [["keep", "Keep original"], ["png", "PNG"], ["jpg", "JPEG"], ["webp", "WebP (lossless)"], ["gif", "GIF"], ["bmp", "BMP"], ["tiff", "TIFF"]] },
      { id: "max", label: "Longest side, px (blank = original)", type: "number", ph: "1600" }, { id: "quality", label: "JPEG quality (1–100)", type: "number", def: "85" }],
    out: { dir: true }, go: "Convert to folder" },
  { id: "img2pdf", group: "img", name: "Images to PDF", icon: "Images", hint: "One page per image, in the order listed.", exts: IMG, multi: 1, out: pdfOut("images"), go: "Create PDF" },
]

export const GROUPS: [Group, string][] = [["pdf", "PDF"], ["img", "Images"], ["dev", "Developer"], ["text", "Text"], ["app", "Stack"]]
export const TOOLS: Tool[] = [
  { kind: "clip", id: "clip", name: "Clipboard", icon: "ClipboardList", hint: "Text and images you copied, searchable." },
  { kind: "emoji", id: "emoji", name: "Emoji", icon: "Smile", hint: "Find an emoji and copy it." },
  { kind: "snippets", id: "snippets", name: "Snippets", icon: "TextQuote", hint: "Saved text you can copy in a keystroke." },
  { kind: "links", id: "links", name: "Quicklinks", icon: "Bookmark", hint: "Websites, files and folders you open often." },
  ...FILE_TOOLS.map(t => ({ ...t, kind: "file" as const })),
  ...DEV_TOOLS.filter(t => t.id !== "color").map(t => ({ ...t, kind: "text" as const })),
  { kind: "color", id: "color", group: "dev", name: "Color picker", icon: "Pipette", hint: "Pick or convert a color and keep named favorites." },
  { kind: "system", id: "system", group: "dev", name: "Processes", icon: "Activity", hint: "See what's running and quit what's stuck." },
  { kind: "settings", id: "settings", group: "app", name: "Settings", icon: "Settings", hint: "Theme, accent color, window and clipboard options." },
]
export const BY_ID = Object.fromEntries(TOOLS.map(t => [t.id, t])) as Record<string, Tool>
