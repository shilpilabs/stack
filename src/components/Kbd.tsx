export const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="rounded border bg-card px-1.5 font-mono text-[11px] text-muted-foreground">{children}</kbd>
)
export const Keys = ({ keys }: { keys: [string, string][] }) => (
  <span className="flex items-center gap-3">
    {keys.map(([k, l]) => <span key={k} className="flex items-center gap-1.5"><Kbd>{k}</Kbd>{l}</span>)}
  </span>
)
