export function Logo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" className={className} aria-hidden>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6C63FF" /><stop offset="1" stopColor="#9B5CF6" /></linearGradient></defs>
      <rect x="40" y="40" width="944" height="944" rx="216" fill="url(#lg)" />
      <rect x="372" y="236" width="280" height="150" rx="44" fill="#fff" fillOpacity=".38" />
      <rect x="314" y="330" width="396" height="170" rx="48" fill="#fff" fillOpacity=".62" />
      <rect x="256" y="436" width="512" height="352" rx="60" fill="#fff" />
      <rect x="330" y="540" width="300" height="40" rx="20" fill="#7A5CF5" />
      <rect x="330" y="620" width="190" height="40" rx="20" fill="#7A5CF5" fillOpacity=".45" />
    </svg>
  )
}
