import { useRef, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { FactChip } from '@/components/FactChip'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { expandIds, formatFactValue, getFact } from '@/lib/data'
import { cn } from '@/lib/utils'

export interface DetailSection {
  heading: string
  /** A function gets `close` (for GoLink). */
  body: ReactNode | ((close: () => void) => ReactNode)
}

export interface DetailContent {
  title: string
  eyebrow?: string
  /** One-line summary under the title. */
  summary?: ReactNode
  sections?: DetailSection[]
  /** Fact ids (ranges allowed) listed with their claim, value and a FactChip each. */
  factIds?: string | string[]
  /** "Go to section" link: href is a hash such as "#req-foo". The dialog closes, then the page scrolls there. */
  goTo?: { label: string; href: string }
}

export interface DetailDialogProps extends DetailContent {
  open: boolean
  onOpenChange: (open: boolean) => void
  children?: ReactNode // extra body content, after sections
}

/** Claims behind a number: claim, formatted value, notes and the source chip. */
export function FactList({ ids }: { ids: string | string[] }) {
  const list = expandIds(ids).map((id) => getFact(id)).filter((f) => !!f)
  if (!list.length) return null
  return (
    <ul className="space-y-3">
      {list.map((f) => {
        const value = formatFactValue(f)
        return (
          <li key={f.id} className="rounded-xl border p-3 text-sm">
            <p>{f.claim}</p>
            {value && <p className="mt-1 font-semibold tabular-nums">{value}</p>}
            {f.notes && <p className="mt-1 text-xs text-muted-foreground">{f.notes.split(' | ')[0]}</p>}
            <div className="mt-2 flex justify-end"><FactChip ids={f.id} /></div>
          </li>
        )
      })}
    </ul>
  )
}

function jump(href: string) {
  const id = decodeURIComponent(href.replace(/^#/, ''))
  window.setTimeout(() => {
    history.replaceState(null, '', href)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      el.focus({ preventScroll: true })
    }
  }, 50)
}

/** In-page link inside a dialog: closes it, then scrolls to the hash target. */
export function GoLink({ href, close, children }: { href: string; close: () => void; children: ReactNode }) {
  return (
    <a href={href} className="font-medium text-primary underline-offset-4 hover:underline" onClick={(e) => { e.preventDefault(); close(); jump(href) }}>
      {children}
    </a>
  )
}

/**
 * Controlled detail dialog used for every "click for the full report" item.
 * Esc closes and focus returns to the opener. Body: summary, sections, facts, children.
 */
export function DetailDialog({ open, onOpenChange, title, eyebrow, summary, sections, factIds, goTo, children }: DetailDialogProps) {
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null }}
        onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus() }}
        className="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] gap-4 overflow-hidden p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader className="pr-8">
          {eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>}
          <DialogTitle className="text-xl font-extrabold leading-snug">{title}</DialogTitle>
          <DialogDescription className={summary ? undefined : 'sr-only'}>{summary ?? `Details for ${title}`}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-5 overflow-y-auto pr-1 text-sm">
          {sections?.map((s) => (
            <section key={s.heading}>
              <h4 className="mb-1.5 text-sm font-semibold">{s.heading}</h4>
              <div className="text-muted-foreground [&_strong]:text-foreground">{typeof s.body === 'function' ? s.body(() => onOpenChange(false)) : s.body}</div>
            </section>
          ))}
          {children}
          {factIds && expandIds(factIds).length > 0 && (
            <section>
              <h4 className="mb-1.5 text-sm font-semibold">Evidence</h4>
              <FactList ids={factIds} />
            </section>
          )}
        </div>
        {goTo && (
          <div className="flex justify-end">
            <Button
              asChild
              variant="outline"
              className="min-h-11 rounded-xl"
            >
              <a href={goTo.href} onClick={(e) => { e.preventDefault(); onOpenChange(false); jump(goTo.href) }}>
                {goTo.label} <ArrowRight aria-hidden />
              </a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * A clickable summary card: the whole card is one button (stretched overlay, so FactChips and links inside stay usable),
 * with a hover lift, visible focus ring, and the detail dialog built from `detail`.
 */
export function DetailCard({
  detail, label, className, bodyClassName, children, as: Tag = 'div',
}: {
  detail: DetailContent
  /** Accessible name of the opener; defaults to "Details: <title>". */
  label?: string
  className?: string
  /** Layout classes for the content wrapper (gap, justify). */
  bodyClassName?: string
  children: ReactNode
  as?: 'div' | 'li'
}) {
  const [open, setOpen] = useState(false)
  return (
    <Tag className={cn('group/card relative transition duration-150 ease-out hover:-translate-y-0.5 hover:shadow-hover motion-reduce:transform-none motion-reduce:transition-none', className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label ?? `Details: ${detail.title}`}
        onClick={() => setOpen(true)}
        className="absolute inset-0 z-0 cursor-pointer rounded-[inherit]"
      />
      <div className={cn('pointer-events-none relative flex h-full min-w-0 flex-col gap-2 [&_a]:pointer-events-auto [&_a]:relative [&_a]:z-10 [&_button]:pointer-events-auto [&_button]:relative [&_button]:z-10 [&_span[role=img]]:pointer-events-none', bodyClassName)}>
        {children}
      </div>
      <DetailDialog open={open} onOpenChange={setOpen} {...detail} />
    </Tag>
  )
}

/** Dialog content for a fact-backed tile: its claims plus an optional note. */
export const factDetail = (title: string, factIds: string | string[], summary?: ReactNode, eyebrow?: string): DetailContent => ({ title, eyebrow, summary, factIds })
