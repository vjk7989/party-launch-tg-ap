import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SourcePopover } from '@/components/SourcePopover'
import { expandIds, getFact } from '@/lib/data'
import { setOpenFact, useOpenFact } from '@/hooks/useHashTarget'

/** Open on keyboard focus only: a programmatic focus (dialog autofocus, focus return) must not pop the popover. */
function keyboardFocus(el: EventTarget) {
  try {
    return (el as Element).matches(':focus-visible')
  } catch {
    return true
  }
}

/**
 * Mono pill with source popover. `ids` accepts one id, an array, or ranges ("WS1-049..051").
 * Several ids collapse to "WS1-049 +2". Hover/focus previews; click, tap or Enter pins.
 */
export function FactChip({ ids }: { ids: string | string[] }) {
  const list = expandIds(ids)
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  const facts = list.map((id) => getFact(id))
  if (list.length === 0 || facts.some((f) => !f)) {
    // check-data guarantees real ids; this only shows for a typo in a section file.
    return <Badge variant="outline" className="rounded-full text-destructive">{list.join(', ')}?</Badge>
  }
  const first = facts[0]!
  const label = list.length > 1 ? `${first.id} +${list.length - 1}` : first.id
  return (
    <Popover open={hover || pinned} onOpenChange={(o) => { setPinned(o); if (!o) setHover(false) }}>
      <PopoverAnchor asChild>
        <span onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={(e) => { if (keyboardFocus(e.target)) setHover(true) }} onBlur={() => setHover(false)} className="inline-flex align-baseline">
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Source for: ${first.claim}${list.length > 1 ? ` and ${list.length - 1} more` : ''}`}
              className="inline-flex min-h-6 cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Badge variant="outline" className="rounded-full px-2 py-0 font-mono text-[0.7rem] hover:bg-muted">{label}</Badge>
            </button>
          </PopoverTrigger>
        </span>
      </PopoverAnchor>
      <PopoverContent className="max-h-96 w-[min(22rem,calc(100vw-2rem))] gap-3 overflow-y-auto rounded-2xl">
        {facts.map((f) => (
          <SourcePopover key={f!.id} fact={f!} />
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** Opens the fact named by a #fact-WSn-nnn hash. Mounted once in App. */
export function FactDialog() {
  const id = useOpenFact()
  const fact = id ? getFact(id) : undefined
  return (
    <Dialog open={!!fact} onOpenChange={(o) => { if (!o) { setOpenFact(null); if (location.hash.startsWith('#fact-')) history.replaceState(null, '', location.pathname + location.search) } }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogTitle className="sr-only">Source for {id}</DialogTitle>
        <DialogDescription className="sr-only">Claim, value, confidence and trust rating of the source</DialogDescription>
        {fact && <SourcePopover fact={fact} />}
      </DialogContent>
    </Dialog>
  )
}
