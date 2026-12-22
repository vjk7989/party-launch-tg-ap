import { useCallback, useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Expandable } from '@/components/Expandable'
import { OrgTree } from '@/components/OrgTree'
import { ShowInHierarchyContext } from '@/components/RolePanel'
import { SectionHeader } from '@/components/SectionHeader'
import { TeamsView } from '@/components/TeamsView'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { roles, safeDecodeHash, slug, STAGES, type Stage } from '@/lib/data'

type View = 'teams' | 'hierarchy'

const BINS = ['0-20%', '20-40%', '40-60%', '60-80%', '80-100%']

/** Role id for a "#role-<slug>" hash, or null. */
function roleFromHash(): string | null {
  const h = safeDecodeHash()
  if (!h) return null
  return h.startsWith('role-') ? roles.find((r) => slug(r.id) === h)?.id ?? null : null
}

export default function Organisation() {
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && roleFromHash() ? 'hierarchy' : 'teams'))
  const [stage, setStage] = useState<Stage>('launch')
  const [query, setQuery] = useState('')
  const [pinned, setPinned] = useState<string | null>(() => (typeof window !== 'undefined' ? roleFromHash() : null))

  const sectionRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  // Control bar height as --org-bar-h so the pinned RolePanel can sit below nav + bar.
  useEffect(() => {
    const bar = barRef.current
    const sec = sectionRef.current
    if (!bar || !sec) return
    const set = () => sec.style.setProperty('--org-bar-h', `${bar.offsetHeight}px`)
    set()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(set)
    ro.observe(bar)
    return () => ro.disconnect()
  }, [])

  const showInHierarchy = useCallback((id: string) => {
    setView('hierarchy')
    setPinned(id)
    const h = `#${slug(id)}`
    if (location.hash !== h) location.hash = h
  }, [])

  // Deep link #role-<slug>: show the Hierarchy and pin the role (OrgTree expands the ancestors).
  useEffect(() => {
    const run = () => {
      const id = roleFromHash()
      if (!id) return
      setView('hierarchy')
      setPinned(id)
    }
    window.addEventListener('hashchange', run)
    return () => window.removeEventListener('hashchange', run)
  }, [])

  return (
    <section ref={sectionRef} id="organisation" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <SectionHeader
          id="organisation"
          eyebrow="Organisation"
          title="Who does what, and the AI share"
          lede="Eight teams, 66 roles. Pick a stage to see headcount and monthly payroll, open a team to read its roles, then open a role for responsibilities, cost, compliance duties and the share of its work AI could take on."
        />
        <ShowInHierarchyContext.Provider value={showInHierarchy}>
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <div ref={barRef} className="sticky top-[var(--nav-h,64px)] z-20 mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border bg-card p-3 shadow-card dark:shadow-none">
            <TabsList aria-label="View" className="h-auto">
              <TabsTrigger value="teams" className="min-h-11 px-4">Teams</TabsTrigger>
              <TabsTrigger value="hierarchy" className="min-h-11 px-4">Hierarchy</TabsTrigger>
            </TabsList>
            <div className="flex flex-wrap items-center gap-2">
              <span id="stage-label" className="text-sm font-medium">Staffing stage</span>
              <ToggleGroup
                type="single"
                role="radiogroup"
                aria-labelledby="stage-label"
                variant="outline"
                spacing={0}
                value={stage}
                onValueChange={(v) => v && setStage(v as Stage)}
              >
                {STAGES.map((s) => (
                  <ToggleGroupItem key={s.id} value={s.id} className="min-h-11 px-3.5 data-[state=on]:bg-accent data-[state=on]:font-semibold">
                    {s.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                aria-label="Search roles"
                placeholder="Search roles"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-11 pl-9"
              />
            </div>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="AI share colour bins">
              {BINS.map((b, i) => (
                <li key={b} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className={`size-3 rounded-sm ${i < 2 ? 'outline outline-1 -outline-offset-1 outline-primary' : ''}`}
                    style={{ backgroundColor: `var(--ai-${i + 1})` }}
                    aria-hidden
                  />
                  {b}
                </li>
              ))}
            </ul>
            <ConfidenceBadge kind="estimate" />
            <p className="min-w-60 flex-1">
              AI share estimates task time, not jobs: each role's tasks are mapped to published AI-exposure studies and adjusted by judgement; team figures average the role midpoints.
            </p>
          </div>

          <TabsContent value="teams">
            <TeamsView stage={stage} query={query} />
          </TabsContent>
          <TabsContent value="hierarchy">
            <Expandable title="Organisation hierarchy" description="Every role, who it reports to, and its share of AI-exposed work (estimate)." className="pt-10" render={(m) => <OrgTree stage={stage} query={query} selectedId={pinned} onSelect={setPinned} noIds={m === 'full'} />} />
          </TabsContent>
        </Tabs>
        </ShowInHierarchyContext.Provider>
      </div>
    </section>
  )
}
