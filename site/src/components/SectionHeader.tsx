import { Link2 } from 'lucide-react'

/** h2 with eyebrow, lede and a copy-link button. `id` is the section hash. */
export function SectionHeader({ id, eyebrow, title, lede }: { id: string; eyebrow?: string; title: string; lede?: string }) {
  const copy = () => {
    const url = `${location.origin}${location.pathname}#${id}`
    history.replaceState(null, '', `#${id}`)
    navigator.clipboard?.writeText(url).catch(() => {})
  }
  return (
    <header className="mb-8 max-w-[68ch]">
      {eyebrow && <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>}
      <h2 className="flex items-center gap-2 text-h2 font-extrabold">
        {title}
        <button type="button" onClick={copy} aria-label={`Copy link to ${title}`} className="inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
          <Link2 className="size-4" aria-hidden />
        </button>
      </h2>
      {lede && <p className="mt-2 text-muted-foreground">{lede}</p>}
    </header>
  )
}
