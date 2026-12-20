import { useMemo, useState } from 'react'
import { BookOpen, Quote } from 'lucide-react'
import { CaseStudyCard, OUTCOME, OutcomeBadge } from '@/components/CaseStudyCard'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { FactChip } from '@/components/FactChip'
import { SectionHeader } from '@/components/SectionHeader'
import { TrustBadge } from '@/components/TrustBadge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cases, facts, formatFactValue, getFact, getSourceOfFact, lessons, type CaseStudy, type Lesson, type Tier } from '@/lib/data'

const container = 'mx-auto max-w-7xl px-4 md:px-8'
const sec = 'scroll-mt-16 py-16 md:py-24'

// ---- cases ----
function Cases() {
  const [filter, setFilter] = useState<'all' | CaseStudy['outcome']>('all')
  const shown = cases.filter((c) => filter === 'all' || c.outcome === filter)
  const maxMonths = Math.max(...cases.map((c) => c.time_to_power_months ?? 0))
  const strip = cases.filter((c) => c.time_to_power_months != null).sort((a, b) => a.time_to_power_months! - b.time_to_power_months!)
  return (
    <section id="cases" className={sec}>
      <div className={container}>
        <SectionHeader id="cases" eyebrow="Cases" title="Comparable launches" lede={`${cases.length} new parties compared: when they were founded, how their first election went, and how long power took, if it came.`} />
        <ToggleGroup type="single" value={filter} onValueChange={(v) => setFilter((v || 'all') as typeof filter)} variant="outline" className="mb-4 flex-wrap justify-start" aria-label="Filter cases by outcome">
          <ToggleGroupItem value="all" className="min-h-11 rounded-xl px-4">All ({cases.length})</ToggleGroupItem>
          {(Object.keys(OUTCOME) as CaseStudy['outcome'][]).map((o) => (
            <ToggleGroupItem key={o} value={o} className="min-h-11 rounded-xl px-4">{OUTCOME[o].label} ({cases.filter((c) => c.outcome === o).length})</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="sr-only" aria-live="polite">{shown.length} cases shown</p>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => <CaseStudyCard key={c.id} study={c} maxMonths={maxMonths} />)}
        </div>
        <div className="mt-8 rounded-2xl border bg-card p-5 shadow-card dark:shadow-none">
          <h3 className="text-h3 font-semibold">Time to power, where it came</h3>
          <ul className="mt-3 space-y-2">
            {strip.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="w-full shrink-0 sm:w-40 font-medium">{c.label}</span>
                <div className="h-3 min-w-16 flex-1 rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${((c.time_to_power_months ?? 0) / maxMonths) * 100}%` }} /></div>
                <span className="w-24 shrink-0 text-right tabular-nums">{(c.time_to_power_months! / 12).toFixed(1)} years</span>
                <FactChip ids={c.fact_ids} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Cases without power are not on this strip: <span className="inline-flex gap-1 align-middle">{(['merged', 'zero-seats', 'ongoing', 'junior-ally'] as const).map((o) => <OutcomeBadge key={o} outcome={o} />)}</span></p>
        </div>
      </div>
    </section>
  )
}

// ---- lessons ----
const THEMES: { id: Lesson['theme']; label: string }[] = [
  { id: 'entry', label: 'Entry' },
  { id: 'money', label: 'Money' },
  { id: 'organisation', label: 'Organisation' },
  { id: 'digital', label: 'Digital' },
  { id: 'alliance', label: 'Alliance' },
  { id: 'leadership', label: 'Leadership' },
]
const RANK: Record<Tier, number> = { A: 0, B: 1, C: 2 }

/** Best (lowest letter) tier among the lesson's facts, with that source's reason. */
function bestSource(l: Lesson) {
  let best: { tier: Tier; reason: string } | undefined
  for (const id of l.fact_ids) {
    const f = getFact(id)
    const s = getSourceOfFact(id)
    if (f && (!best || RANK[f.trust_tier] < RANK[best.tier])) best = { tier: f.trust_tier, reason: s?.trust_reason ?? '' }
  }
  return best
}

export function LessonCard({ lesson }: { lesson: Lesson }) {
  const best = bestSource(lesson)
  const reported = lesson.badge === 'reported' || best?.tier === 'C'
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 shadow-card transition-shadow duration-150 hover:shadow-hover dark:shadow-none">
      <p className="font-semibold">{lesson.statement}</p>
      <p className="text-sm"><span className="font-semibold text-primary">For a lean launch: </span>{lesson.implication}</p>
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><BookOpen className="mt-0.5 size-3.5 shrink-0" aria-hidden /><span>{lesson.evidence}</span></p>
      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-1">
          {best && <TrustBadge tier={best.tier} reason={best.reason} compact />}
          {reported && <ConfidenceBadge kind="reported" />}
        </span>
        <FactChip ids={lesson.fact_ids} />
      </footer>
    </article>
  )
}

function ThemeGroup({ label, items }: { label: string; items: Lesson[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 6)
  return (
    <div className="mb-10">
      <h3 className="mb-3 text-h3 font-semibold">{label} <span className="text-sm font-normal text-muted-foreground">({items.length})</span></h3>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((l) => <LessonCard key={l.id} lesson={l} />)}
      </div>
      {items.length > 6 && (
        <Button variant="ghost" className="mt-3 min-h-11 rounded-xl" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </Button>
      )}
    </div>
  )
}

function Lessons() {
  const [min, setMin] = useState<'C' | 'B' | 'A'>('C')
  const filtered = useMemo(() => lessons.filter((l) => RANK[bestSource(l)?.tier ?? 'C'] <= RANK[min]), [min])
  return (
    <section id="lessons" className={sec}>
      <div className={container}>
        <SectionHeader id="lessons" eyebrow="Lessons" title="The lean way to build a party" lede="What research on regional parties, party building and Indian elections says, grouped by theme. Each lesson shows the best source behind it." />
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <span id="lesson-tier" className="text-sm font-medium">Minimum source tier</span>
          <ToggleGroup type="single" value={min} onValueChange={(v) => setMin((v || 'C') as typeof min)} variant="outline" aria-labelledby="lesson-tier">
            <ToggleGroupItem value="C" className="min-h-11 rounded-xl px-4">All</ToggleGroupItem>
            <ToggleGroupItem value="B" className="min-h-11 rounded-xl px-4">A or B</ToggleGroupItem>
            <ToggleGroupItem value="A" className="min-h-11 rounded-xl px-4">A only</ToggleGroupItem>
          </ToggleGroup>
          <span className="text-sm text-muted-foreground" aria-live="polite">{filtered.length} of {lessons.length} lessons</span>
        </div>
        {THEMES.map((t) => {
          const items = filtered.filter((l) => l.theme === t.id)
          return items.length ? <ThemeGroup key={t.id} label={t.label} items={items} /> : null
        })}
      </div>
    </section>
  )
}

// ---- sentiment ----
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
function Sentiment() {
  const groups = useMemo(() => {
    const m = new Map<string, typeof facts>()
    for (const f of facts.filter((x) => x.section === '11-sentiment')) {
      const theme = /^\[([^\]]+)\]/.exec(f.claim)?.[1] ?? 'Commentary and opinion'
      m.set(theme, [...(m.get(theme) ?? []), f])
    }
    return [...m.entries()]
  }, [])
  return (
    <section id="sentiment" className={sec}>
      <div className={container}>
        <SectionHeader id="sentiment" eyebrow="Sentiment" title="Public sentiment signals" lede="What public videos and commentary suggest about appetite for a new party. Treat it as a signal, not evidence: view counts are not votes." />
        <div role="note" className="mb-8 rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm"><strong>Signal, not evidence.</strong> Items come from YouTube search results and opinion pieces. They are unrepresentative and low confidence.</div>
        {groups.map(([theme, items]) => (
          <div key={theme} className="mb-10">
            <h3 className="mb-3 text-h3 font-semibold">{sentence(theme)} <span className="text-sm font-normal text-muted-foreground">({items.length})</span></h3>
            <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {items.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-5 shadow-card dark:shadow-none">
                  <Quote className="size-4 text-primary" aria-hidden />
                  <p className="text-sm">{f.claim.replace(/^\[[^\]]+\]\s*/, '')}</p>
                  <p className="text-xs text-muted-foreground">{[f.state, formatFactValue(f)].filter(Boolean).join(' · ')}</p>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <ConfidenceBadge level={f.confidence} kind="sentiment" />
                    <FactChip ids={f.id} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Evidence() {
  return (
    <>
      <Cases />
      <Lessons />
      <Sentiment />
    </>
  )
}
