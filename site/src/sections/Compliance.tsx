import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { Search, SlidersHorizontal } from 'lucide-react'
import { SectionHeader } from '@/components/SectionHeader'
import { ComplianceCard } from '@/components/ComplianceCard'
import { ComplianceTable } from '@/components/ComplianceTable'
import { Expandable } from '@/components/Expandable'
import { CostRollup } from '@/components/CostRollup'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAppState } from '@/hooks/useAppState'
import { costs, formatINRRange, getPhase, requirements, slug } from '@/lib/data'
import {
  AUTHORITY_GROUPS, PHASE_ORDER, authorityGroup, categoryOf, dedupe, filterRequirements, groupBy, rollupCosts, sortRequirements, totals,
  type AppliesTo, type SortKey,
} from '@/lib/compliance'
import { cn, focusItem } from '@/lib/utils'

const ALL = 'all'
const FIRST = 9
const DESKTOP = '(min-width: 768px)'
const subscribe = (cb: () => void) => {
  if (typeof matchMedia !== 'function') return () => {}
  const m = matchMedia(DESKTOP)
  m.addEventListener?.('change', cb)
  return () => m.removeEventListener?.('change', cb)
}
const useDesktop = () => useSyncExternalStore(subscribe, () => typeof matchMedia !== 'function' || matchMedia(DESKTOP).matches, () => true)
const money = (r: { min: number; max: number }, n: number) => (n === 0 ? 'n/a' : formatINRRange(r.min, r.max))
const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>
const Empty = () => <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">No requirements match these filters.</p>

export default function Compliance() {
  const [appState, setAppState] = useAppState()
  const [category, setCategory] = useState(ALL)
  const [appliesTo, setAppliesTo] = useState<AppliesTo | ''>('')
  const [penaltyOnly, setPenaltyOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [phases, setPhases] = useState<readonly string[]>([])
  const [view, setView] = useState('phase')
  const [sort, setSort] = useState<SortKey>('authority')
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const [closed, setClosed] = useState<string[]>([])
  const [showAll, setShowAll] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const desktop = useDesktop()

  const all = useMemo(() => dedupe(requirements), [])
  const categories = useMemo(() => [...new Set(all.map(categoryOf))].sort(), [all])
  const base = { category: category === ALL ? null : category, appliesTo: appliesTo || null, state: appState, penaltyOnly, query }
  // Items ignoring the phase selection: feed the roll-up tiles and the phase rail counts.
  const unphased = filterRequirements(all, base)
  const items = filterRequirements(unphased, { phases })
  const rollup = rollupCosts(unphased)
  const sum = totals(items)
  // Below 768 only the first cards render until "Show all"; desktop always renders every card.
  const capped = !desktop && !showAll && items.length > FIRST
  const shown = capped ? items.slice(0, FIRST) : items
  const activeFilters = (category !== ALL ? 1 : 0) + (appliesTo ? 1 : 0) + (penaltyOnly ? 1 : 0)

  const stateRef = useRef(appState)
  stateRef.current = appState
  // Deep link to a card hidden by filters: clear them so the card renders.
  useEffect(() => {
    const run = () => {
      let h = location.hash.slice(1)
      try { h = decodeURIComponent(h) } catch { /* keep raw */ }
      if (!h.startsWith('req-')) return
      // Make sure the card can render: full list, a card view, groups open.
      setShowAll(true); setClosed([]); setView((v) => (v === 'table' ? 'phase' : v))
      if (document.getElementById(h)) return
      setCategory(ALL); setAppliesTo(''); setPenaltyOnly(false); setQuery(''); setPhases([])
      const req = all.find((r) => slug(r.id) === h)
      if (req?.states?.length && !req.states.includes(stateRef.current)) setAppState(req.states[0])
    }
    run()
    window.addEventListener('hashchange', run)
    return () => window.removeEventListener('hashchange', run)
  }, [all, setAppState])

  const onSort = (k: SortKey) => {
    if (k === sort) setDir(dir === 'asc' ? 'desc' : 'asc')
    else { setSort(k); setDir('asc') }
  }
  const seeItems = (p: readonly string[]) => { setPhases(p); setView('phase') }
  const phaseOn = (id: string) => phases.length === 1 && phases[0] === id
  const authorityGroups = groupBy(shown, (r) => authorityGroup(r.authority), AUTHORITY_GROUPS)

  const controls = (
    <>
      <Select value={category} onValueChange={setCategory}>
        <SelectTrigger aria-label="Category" className="h-11 min-w-44 rounded-xl"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All categories</SelectItem>
          {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>
      <ToggleGroup type="single" variant="outline" value={appliesTo} onValueChange={(v) => setAppliesTo(v as AppliesTo | '')} aria-label="Applies to">
        {(['party', 'candidate', 'office'] as const).map((a) => <ToggleGroupItem key={a} value={a} className="min-h-11 px-4 capitalize">{a}</ToggleGroupItem>)}
      </ToggleGroup>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Switch checked={penaltyOnly} onCheckedChange={setPenaltyOnly} />Has penalty
      </label>
    </>
  )
  const showMore = capped && (
    <div className="mt-4 flex justify-center">
      <Button variant="outline" className="h-11 rounded-xl px-6" onClick={(e) => {
        const section = e.currentTarget.closest('section')!
        const before = new Set(section.querySelectorAll('article'))
        flushSync(() => setShowAll(true))
        focusItem([...section.querySelectorAll('article')].find((a) => !before.has(a)))
      }}>Show all {items.length}</Button>
    </div>
  )

  return (
    <>
      <section id="compliance" className="scroll-mt-16 py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <SectionHeader id="compliance" eyebrow="Compliance" title="Forms, mandates, costs and how to get them" lede="Every filing a new party and its candidates must make: who it goes to, what it costs, how to obtain it, and what happens if it is missed." />

          <div className="space-y-6">
            <CostRollup rollup={rollup} items={unphased} costs={costs} onSeeItems={seeItems} />

            <div className="sticky top-[var(--nav-h,64px)] z-10 rounded-2xl border bg-background/90 p-3 backdrop-blur md:p-4">
              <div className="flex items-center gap-3 md:flex-wrap">
                <div className="relative min-w-0 flex-1 md:min-w-48">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search form, authority, law" aria-label="Search requirements" className="h-11 rounded-xl pl-9" />
                </div>
                {desktop ? controls : (
                  <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                    <SheetTrigger asChild>
                      <Button variant="outline" className="h-11 shrink-0 rounded-xl px-4">
                        <SlidersHorizontal className="size-4" aria-hidden />Filters{activeFilters > 0 && <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">{activeFilters}</span>}
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-4">
                      <SheetHeader className="p-0">
                        <SheetTitle>Filters</SheetTitle>
                        <SheetDescription>Narrow the requirements by category, who they apply to, and penalty.</SheetDescription>
                      </SheetHeader>
                      <div className="flex flex-col items-start gap-4">{controls}</div>
                      <Button className="h-11 rounded-xl" onClick={() => setSheetOpen(false)}>Show {items.length} {items.length === 1 ? 'item' : 'items'}</Button>
                    </SheetContent>
                  </Sheet>
                )}
              </div>
            </div>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              <strong className="text-foreground">{items.length}</strong> {items.length === 1 ? 'item' : 'items'} ({appState}) · fees {money(sum.fee, sum.count)} · professional cost {money(sum.pro, sum.count)}
              {phases.length > 0 && <> · <button type="button" className="text-primary underline underline-offset-4" onClick={() => setPhases([])}>clear phase filter</button></>}
            </p>

            <Tabs value={view} onValueChange={setView}>
              <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-xl">
                <TabsTrigger value="phase" className="min-h-11 px-4">By phase</TabsTrigger>
                <TabsTrigger value="authority" className="min-h-11 px-4">By authority</TabsTrigger>
                <TabsTrigger value="table" className="min-h-11 px-4">Table</TabsTrigger>
              </TabsList>

              <TabsContent value="phase" className="mt-4 space-y-4">
                <ol className="flex snap-x gap-2 overflow-x-auto pb-2" aria-label="Phases">
                  {PHASE_ORDER.map((id, i) => {
                    const t = totals(unphased.filter((r) => r.phase === id))
                    const on = phaseOn(id)
                    return (
                      <li key={id} className="min-w-44 flex-1 snap-start">
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => setPhases(on ? [] : [id])}
                          className={cn('flex min-h-11 w-full flex-col gap-0.5 rounded-2xl border p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}
                        >
                          <span className="text-xs opacity-70">Step {i + 1}</span>
                          <span className="font-semibold">{getPhase(id)?.name ?? id}</span>
                          <span className="text-xs tabular-nums">{t.count} {t.count === 1 ? 'item' : 'items'} · {money(t.total, t.count - t.unpriced)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
                {items.length === 0 ? <Empty /> : <><Expandable title="Compliance requirements" description={`${items.length} requirements (${appState}) with current filters`} placement="above" className="mt-12" render={(mode) => <Grid>{(mode === 'full' ? items : shown).map((r) => <ComplianceCard key={r.id} req={r} inDialog={mode === 'full'} />)}</Grid>} />{showMore}</>}
              </TabsContent>

              <TabsContent value="authority" className="mt-4">
                {items.length === 0 ? <Empty /> : (
                  <Expandable title="Requirements by authority" description={`${items.length} requirements grouped by authority`} placement="above" className="mt-12" render={(mode) => {
                  const groups = mode === 'full' ? groupBy(items, (r) => authorityGroup(r.authority), AUTHORITY_GROUPS) : authorityGroups
                  return (
                  <Accordion type="multiple" value={groups.map(([g]) => g).filter((g) => !closed.includes(g))} onValueChange={(open) => setClosed(groups.map(([g]) => g).filter((g) => !open.includes(g)))} className="space-y-3">
                    {groups.map(([g, rs]) => {
                      const t = totals(rs)
                      return (
                        <AccordionItem key={g} value={g} className="rounded-2xl border bg-card px-4 not-last:border-b">
                          <AccordionTrigger className="min-h-11 text-base font-semibold">
                            <span>{g} <span className="ml-1 text-sm font-normal text-muted-foreground tabular-nums">{rs.length} {rs.length === 1 ? 'item' : 'items'} · {money(t.total, t.count - t.unpriced)}</span></span>
                          </AccordionTrigger>
                          <AccordionContent><Grid>{rs.map((r) => <ComplianceCard key={r.id} req={r} />)}</Grid></AccordionContent>
                        </AccordionItem>
                      )
                    })}
                  </Accordion>
                  )}} />
                )}
                {items.length > 0 && showMore}
              </TabsContent>

              <TabsContent value="table" className="mt-4">
                <Expandable title="Compliance table" description={`${items.length} requirements, all columns`} placement="above" className="mt-12" render={() => <ComplianceTable items={sortRequirements(items, sort, dir)} sort={sort} dir={dir} onSort={onSort} />} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>
    </>
  )
}
