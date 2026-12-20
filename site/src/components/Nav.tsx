import { useEffect, useRef, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAppState } from '@/hooks/useAppState'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'

/** Single row of section links with scroll-spy and the global TG | AP toggle. Sticky from 900px. */
export function Nav() {
  const [state, setState] = useAppState()
  const [active, setActive] = useState<string>(SECTIONS[0].id)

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

  const listRef = useRef<HTMLUListElement>(null)
  const [fade, setFade] = useState(false)
  useEffect(() => {
    const ul = listRef.current
    if (!ul) return
    const update = () => setFade(ul.scrollWidth > ul.clientWidth + 1 && ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 1)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(ul)
    ul.addEventListener('scroll', update, { passive: true })
    return () => {
      ro.disconnect()
      ul.removeEventListener('scroll', update)
    }
  }, [])
  const mask = 'linear-gradient(to right, #000 calc(100% - 2rem), transparent)'

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <nav aria-label="Sections" className="z-40 border-b bg-background/80 backdrop-blur min-[900px]:sticky min-[900px]:top-0">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 md:px-8">
          <ul
            ref={listRef}
            style={fade ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <a
                  href={`#${s.id}`}
                  aria-current={active === s.id ? 'true' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
                    active === s.id && 'bg-accent text-primary',
                  )}
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <ToggleGroup type="single" variant="outline" value={state} onValueChange={(v) => v && setState(v as 'TG' | 'AP')} aria-label="State" className="shrink-0">
            <ToggleGroupItem value="TG" aria-label="Telangana" className="min-h-11 min-w-11 rounded-xl">TG</ToggleGroupItem>
            <ToggleGroupItem value="AP" aria-label="Andhra Pradesh" className="min-h-11 min-w-11 rounded-xl">AP</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </nav>
    </>
  )
}
