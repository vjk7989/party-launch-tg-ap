import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Menu } from 'lucide-react'
import { StateToggle } from '@/components/SeatField'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAppState } from '@/hooks/useAppState'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'

/** Keeps the active link clear of the row edges and the 2rem fade (horizontal only, never scrolls the page). */
function reveal(ul: HTMLUListElement) {
  const a = ul.querySelector<HTMLElement>('[aria-current="true"]')
  if (!a || ul.clientWidth === 0) return
  const left = a.offsetLeft - ul.offsetLeft
  if (left < ul.scrollLeft || left + a.offsetWidth > ul.scrollLeft + ul.clientWidth - 32) {
    ul.scrollTo({ left: left - 16, behavior: 'smooth' })
  }
}

/**
 * Sticky nav at every width. <900px: compact bar (current section, Sections sheet, state + theme toggles).
 * >=900px: row of section links with scroll-spy. Publishes its real height as --nav-h on :root.
 */
export function Nav() {
  const [state, setState] = useAppState()
  const [active, setActive] = useState<string>(SECTIONS[0].id)
  const [announce, setAnnounce] = useState('')
  const navRef = useRef<HTMLElement>(null)
  const firstState = useRef(true)

  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e)
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setActive(hit.target.id)
      },
      { rootMargin: '-20% 0px -70% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])

  // --nav-h = measured nav height (px), kept current on resize.
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const set = () => document.documentElement.style.setProperty('--nav-h', `${Math.round(nav.getBoundingClientRect().height)}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [])

  // Announce state switches (not the initial render).
  useEffect(() => {
    if (firstState.current) {
      firstState.current = false
      return
    }
    setAnnounce(`Showing ${state === 'AP' ? 'Andhra Pradesh' : 'Telangana'}`)
  }, [state])

  const listRef = useRef<HTMLUListElement>(null)
  const [fade, setFade] = useState(false)
  useEffect(() => {
    const ul = listRef.current
    if (!ul) return
    const update = () => setFade(ul.scrollWidth > ul.clientWidth + 1 && ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 1)
    update()
    const ro = new ResizeObserver(() => {
      reveal(ul)
      update()
    })
    ro.observe(ul)
    ul.addEventListener('scroll', update, { passive: true })
    return () => {
      ro.disconnect()
      ul.removeEventListener('scroll', update)
    }
  }, [])

  useEffect(() => {
    if (listRef.current) reveal(listRef.current)
  }, [active])

  const mask = 'linear-gradient(to right, #000 calc(100% - 2rem), transparent)'
  const current = SECTIONS.find((s) => s.id === active)?.label ?? SECTIONS[0].label

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <nav ref={navRef} aria-label="Sections" className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 md:gap-3 md:px-8 min-[900px]:h-auto">
          <div className="flex min-w-0 flex-1 items-center gap-2 min-[900px]:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Menu className="size-5" aria-hidden />
                  <span className="max-[420px]:sr-only">Sections</span>
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Sections</SheetTitle>
                </SheetHeader>
                <ul className="flex flex-col gap-1 px-2 pb-6">
                  {SECTIONS.map((s) => (
                    <li key={s.id}>
                      <SheetClose asChild>
                        <a
                          href={`#${s.id}`}
                          aria-current={active === s.id ? 'true' : undefined}
                          className={cn(
                            'flex min-h-11 items-center rounded-xl px-3 text-base font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
                            active === s.id && 'bg-accent text-accent-foreground',
                          )}
                        >
                          {s.label}
                        </a>
                      </SheetClose>
                    </li>
                  ))}
                </ul>
              </SheetContent>
            </Sheet>
            <span className="min-w-0 truncate text-sm font-semibold text-foreground" aria-hidden>{current}</span>
          </div>
          <ul
            ref={listRef}
            style={fade ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
            className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2 [scrollbar-width:none] min-[900px]:flex [&::-webkit-scrollbar]:hidden"
          >
            {SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <a
                  href={`#${s.id}`}
                  aria-current={active === s.id ? 'true' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
                    active === s.id && 'bg-accent text-accent-foreground',
                  )}
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center gap-2 py-1">
            <StateToggle compact state={state} onChange={setState} />
            <ThemeToggle />
          </div>
        </div>
        <div role="status" aria-live="polite" className="sr-only">{announce}</div>
      </nav>
    </>
  )
}
