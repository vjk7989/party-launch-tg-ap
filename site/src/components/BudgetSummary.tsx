import { useState } from 'react'
import { Calculator, Info, TriangleAlert } from 'lucide-react'
import { DetailCard, DetailDialog } from '@/components/DetailDialog'
import { Expandable, type ExpandMode } from '@/components/Expandable'
import { FactChip } from '@/components/FactChip'
import { StateToggle } from '@/components/SeatField'
import { TrustBadge } from '@/components/TrustBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAppState } from '@/hooks/useAppState'
import {
  budget, croreRange, croreText, lineRange, mid, money, moneyRange, plain, pctText, SEG_COLORS, totalRange,
  type BenchmarkItem, type BudgetLine, type OfWhich,
} from '@/lib/budget'
import { cn } from '@/lib/utils'

const STATE_NAME = { TG: 'Telangana', AP: 'Andhra Pradesh' } as const
const SHORT: Record<string, string> = { setup: 'Registration', running: 'Running', campaign: 'Campaign', candidates: 'Candidates', deposits: 'Deposits', 'election-compliance': 'Compliance' }
const CONTINGENCY = 'Figures include a contingency above the sourced estimates.'
const INDICATIVE = 'indicative split, from all-party 2024 ECI data'
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const sub = (o: OfWhich) => o.label.replace(/^of which\s*/i, '')
const crore = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })

/** Small proportional bar with a text legend; used for the campaign split and the benchmarks. */
function MiniBars({ items, unit = '' }: { items: { label: string; value: number; text: string }[]; unit?: string }) {
  const max = Math.max(...items.map((i) => i.value), 1)
  return (
    <ul className="space-y-2" aria-label={unit || undefined}>
      {items.map((i, k) => (
        <li key={i.label} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0">{i.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{i.text}</span>
          </div>
          <div className="mt-1 h-2.5 rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full motion-safe:transition-[width]" style={{ width: `${Math.max((i.value / max) * 100, 1.5)}%`, background: SEG_COLORS[k % 5] }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function LineDetail({ line, sc, st }: { line: BudgetLine; sc: string; st: string }) {
  const cats = line.of_which.filter((o) => o.id.startsWith('cat-'))
  const catTotal = cats.reduce((a, o) => a + mid(lineRange(o, sc, st)!), 0)
  return (
    <>
      {cats.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-sm font-semibold">Campaign split (midpoints)</h4>
          <MiniBars items={cats.map((o) => ({ label: sub(o).replace(/\s*\(.*\)$/, ''), value: mid(lineRange(o, sc, st)!), text: `${pctText(mid(lineRange(o, sc, st)!), catTotal)}` }))} />
          <p className="mt-1.5 text-xs text-muted-foreground">Categories overlap; shown as shares of the split, not added to the total.</p>
        </section>
      )}
      {line.of_which.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-sm font-semibold">Of which (explains the line, never added)</h4>
          <ul className="space-y-2">
            {line.of_which.map((o) => {
              return (
                <li key={o.id} className="rounded-xl border p-3">
                  <span className="font-medium text-foreground">{o.label}</span>
                  <p className="font-semibold tabular-nums text-foreground">{amountText(o, sc, st)}</p>
                  {o.indicative && <Badge variant="outline" className="mt-1.5 rounded-full">{INDICATIVE}</Badge>}
                  <p className="mt-1.5 text-xs">Formula: {o.formula_text}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1"><FactChip ids={o.fact_ids.filter((x, i, a) => a.indexOf(x) === i)} /></div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function amountText(x: BudgetLine | OfWhich, sc: string, st: string) {
  const u = lineRange(x, sc, st)
  return u ? moneyRange(u.min, u.max) : ''
}

function lineSections(l: BudgetLine) {
  return [
    { heading: 'What it covers', body: l.description },
    { heading: 'Formula', body: <code className="break-words text-xs">{l.formula_text}</code> },
    { heading: 'Assumption', body: plain(l.assumption) },
  ]
}

export default function BudgetSummary() {
  const [state, setState] = useAppState()
  const [sc, setSc] = useState(budget.scenarios[0].id)
  const [openLine, setLine] = useState<string | null>(null)
  const [lineOpen, setLineOpen] = useState(false)
  const setOpenLine = (id: string) => { setLine(id); setLineOpen(true) }
  const [how, setHow] = useState(false)
  const scenario = budget.scenarios.find((s) => s.id === sc)!
  const total = totalRange(sc, state)
  const lines = budget.lines.map((l, i) => ({ l, r: lineRange(l, sc, state)!, color: SEG_COLORS[i % SEG_COLORS.length] })).filter((x) => x.r)
  const midTotal = lines.reduce((a, x) => a + mid(x.r), 0)
  const active = budget.lines.find((l) => l.id === openLine)
  const ctx = budget.context
  const wp = ctx.win_power
  const rs = ctx.reported_spend_per_candidate

  const note = (
    <p className="rounded-xl border border-warn/50 bg-warn/10 p-3 text-sm">
      <strong>Not part of the operational budget:</strong> the reported cost to win power is {moneyRange(wp.min, wp.max)}. This budget is not the full cost of winning.
    </p>
  )

  const bar = (mode: ExpandMode) => (
    <div className={cn('p-4 md:p-5', mode === 'inline' && 'sm:pr-12')}>
      <div className={cn('flex w-full gap-0.5 overflow-hidden rounded-xl', mode === 'inline' && 'max-sm:mr-8 max-sm:w-auto')} role="group" aria-label={`Share of the total by line, ${STATE_NAME[state]}, ${scenario.label}`}>
        {lines.map(({ l, r, color }) => {
          const share = mid(r) / midTotal
          return (
            <button
              key={l.id}
              type="button"
              aria-haspopup="dialog"
              aria-label={`${l.label}: ${moneyRange(r.min, r.max)}, ${pctText(mid(r), midTotal)} of the total. Open details`}
              title={`${l.label}: ${moneyRange(r.min, r.max)}`}
              onClick={() => setOpenLine(l.id)}
              style={{ width: `${share * 100}%`, background: color, minWidth: 6 }}
              className={cn('@container grid h-14 min-w-0 place-items-center overflow-hidden transition-opacity hover:opacity-85 motion-reduce:transition-none', mode === 'full' && 'h-24', focusRing)}
            >
              <span className={cn('hidden rounded-md bg-background/90 px-1.5 py-0.5 text-xs font-semibold text-foreground @[6.5rem]:block', mode === 'inline' && 'whitespace-nowrap')}>
                {mode === 'full' ? l.label : SHORT[l.id]} {pctText(mid(r), midTotal)}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-4 overflow-x-auto">
        {/* Below sm each row is two lines; the explicit roles keep table semantics despite the display change. */}
        <table role="table" className="w-full text-sm max-sm:block">
          <caption className="sr-only">Budget lines for {STATE_NAME[state]}, {scenario.label}</caption>
          <thead role="rowgroup" className="max-sm:sr-only">
            <tr role="row" className="border-b text-left text-xs text-muted-foreground">
              <th role="columnheader" className="py-2 pr-2 font-medium">Line</th>
              <th role="columnheader" className="px-2 py-2 text-right font-medium">Amount</th>
              <th role="columnheader" className="px-2 py-2 text-right font-medium">Share</th>
              <th role="columnheader" className="py-2 pl-2 font-medium">Tier</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {lines.map(({ l, r, color }) => (
              <tr key={l.id} role="row" className="border-b last:border-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-2 max-sm:pb-2">
                <td role="cell" className="py-1 pr-2 max-sm:pr-0">
                  <button type="button" aria-haspopup="dialog" aria-label={`${l.label}: ${moneyRange(r.min, r.max)}. Open details`} onClick={() => setOpenLine(l.id)} className={cn('flex min-h-11 w-full items-center gap-2 rounded-lg text-left hover:bg-muted', focusRing)}>
                    <span aria-hidden className="size-3 shrink-0 rounded-sm" style={{ background: color }} />
                    <span className={cn('font-medium', mode === 'inline' && 'sm:line-clamp-2')}>{l.label}</span>
                  </button>
                </td>
                <td role="cell" className="px-2 py-1 text-right tabular-nums max-sm:col-start-1 max-sm:row-start-2 max-sm:whitespace-nowrap max-sm:p-0 max-sm:text-left">{moneyRange(r.min, r.max)}</td>
                <td role="cell" className="px-2 py-1 text-right font-semibold tabular-nums max-sm:col-start-2 max-sm:row-start-1 max-sm:p-0">{pctText(mid(r), midTotal)}</td>
                <td role="cell" className="py-1 pl-2 max-sm:col-start-2 max-sm:row-start-2 max-sm:justify-self-end max-sm:p-0"><TrustBadge tier={l.trust_floor} compact /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )

  const spent = ctx.benchmarks.spent
  const income = ctx.benchmarks.income
  const benchBars = (items: BenchmarkItem[], full: boolean) => (
    <MiniBars items={items.map((b) => ({ label: full ? b.label : b.label.split(',')[0].split(' FY')[0], value: b.crore, text: croreText(b.crore) }))} />
  )
  const benchDetail = (title: string, items: BenchmarkItem[]) => ({
    title,
    eyebrow: 'Not part of the operational budget',
    sections: [{ heading: 'Figures', body: <ul className="space-y-1">{items.map((b) => <li key={b.fact_id}>{b.label}: <strong className="tabular-nums">{croreText(b.crore)}</strong></li>)}</ul> }],
    factIds: items.map((b) => b.fact_id),
  })

  return (
    <div className="mb-12 md:mb-16" aria-labelledby="budget-h">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Expandable title="Total cost" description={`${scenario.label}, ${STATE_NAME[state]}`} className="min-w-0" render={(mode) => (
          <div className="@container flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
              <p id={mode === 'inline' ? 'budget-h' : undefined} className="text-sm font-semibold text-primary">Operational budget</p>
              {/* The sticky nav already has this switch; the full-screen view covers the nav, so it keeps its own. */}
              <div className={mode === 'inline' ? 'hidden' : undefined}><StateToggle state={state} onChange={setState} /></div>
            </div>
            <p className="whitespace-nowrap text-[clamp(1.125rem,7.8cqi,3.5rem)] font-extrabold leading-none tabular-nums" aria-live="polite">
              Rs {croreRange(total.min, total.max)} crore
            </p>
            <p className="text-muted-foreground">Register, run the party for two years and run its first Assembly campaign: lawful, declared spending</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-full border-warn/50 bg-warn/10 text-warn"><TriangleAlert aria-hidden />Estimate · weakest source tier {budget.trust_floor}</Badge>
            </div>
            <div role="radiogroup" aria-label="Scenario" className="inline-flex w-full max-w-md rounded-xl border bg-background p-1">
              {budget.scenarios.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={sc === s.id} onClick={() => setSc(s.id)}
                  className={cn('min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition-colors motion-reduce:transition-none', focusRing, sc === s.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
                  {s.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{scenario.description}</p>
            {note}
            <div className="mt-auto flex flex-wrap items-center gap-3">
              <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => setHow(true)}><Calculator aria-hidden />How this is calculated</Button>
              {mode === 'full' && <p className="text-sm text-muted-foreground">{budget.horizon_text}</p>}
            </div>
            <p className="text-xs text-muted-foreground">{CONTINGENCY}</p>
          </div>
        )} />
        <div className="min-w-0 rounded-2xl border bg-card shadow-sm">
          <h2 className="px-5 pt-4 text-lg font-extrabold md:px-6">Where it goes</h2>
          <Expandable title="Where the money goes" description={`Lines as a share of the total (midpoints), ${STATE_NAME[state]}, ${scenario.label}`}
            render={bar} />
        </div>
      </div>

      <h3 className="mb-3 mt-8 text-sm font-semibold text-muted-foreground">Not part of the operational budget</h3>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DetailCard className="rounded-2xl border bg-card p-4 shadow-sm" detail={{
          title: 'Reported cost to win power', eyebrow: 'Not part of the operational budget',
          summary: `${moneyRange(wp.min, wp.max)} reported`, sections: [{ heading: 'Note', body: wp.note }], factIds: wp.fact_ids,
        }}>
          <p className="text-sm text-muted-foreground">Reported cost to win power</p>
          <p className="text-2xl font-extrabold tabular-nums">Rs {crore(wp.min / 1e7).replace(/\.0+$/, '')}–{crore(wp.max / 1e7)} crore</p>
          <p className="text-sm text-muted-foreground">reported, a scenario and not a plan</p>
          <div className="mt-auto flex justify-end"><FactChip ids={wp.fact_ids} /></div>
        </DetailCard>
        <DetailCard className="rounded-2xl border border-warn/50 bg-warn/10 p-4 shadow-sm" detail={{
          title: 'Reported real spend per candidate', eyebrow: 'Warning', summary: rs.text, factIds: rs.fact_ids,
        }}>
          <p className="flex items-center gap-1.5 text-sm font-medium text-warn"><TriangleAlert className="size-4" aria-hidden />Real spend runs far above the cap</p>
          <p className="text-2xl font-extrabold tabular-nums">Rs {rs.min_crore}–{rs.max_crore} crore</p>
          <p className="text-sm text-muted-foreground">reported per competitive candidate</p>
          <div className="mt-auto flex justify-end"><FactChip ids={rs.fact_ids} /></div>
        </DetailCard>
        {([['What parties actually spent', spent], ['What parties raised', income]] as const).map(([t, items]) => (
          <Expandable key={t} title={t} description="Reported figures, in crore" className="min-w-0"
            render={(mode) => (
              <DetailCard className="h-full rounded-2xl border bg-card p-4 shadow-sm" detail={benchDetail(t, items)}>
                <p className="pr-10 text-sm font-semibold">{t}</p>
                {benchBars(items, mode === 'full')}
              </DetailCard>
            )} />
        ))}
      </div>

      <details className="mt-4 rounded-2xl border bg-card p-4 shadow-sm">
        <summary className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold', focusRing)}><Info className="size-4" aria-hidden />Not costed yet ({budget.gaps.length})</summary>
        <ul className="mt-2 list-disc space-y-1 pl-9 text-sm text-muted-foreground">{budget.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
        <p className="mt-2 pl-5 text-xs text-muted-foreground">No sourced figure yet, so these are left out of the total.</p>
      </details>

      {active && (
        <DetailDialog open={lineOpen} onOpenChange={setLineOpen} title={active.label} eyebrow={`${STATE_NAME[state]} · ${scenario.label}`}
          summary={amountText(active, sc, state)}
          sections={lineSections(active)} factIds={active.fact_ids}>
          <div className="flex gap-2"><TrustBadge tier={active.trust_floor} />{active.is_estimate && <Badge variant="outline" className="rounded-full">Estimate</Badge>}</div>
          <LineDetail line={active} sc={sc} st={state} />
        </DetailDialog>
      )}
      <DetailDialog open={how} onOpenChange={setHow} title="How this is calculated" eyebrow={`${STATE_NAME[state]} · ${scenario.label}`}
        summary={`${moneyRange(total.min, total.max)}. This is the sum of the lines below (minimums and maximums added separately). Weakest source tier: ${budget.trust_floor}.`}>
        <ol className="space-y-3">
          {budget.lines.map((l) => {
            return (
              <li key={l.id} className="rounded-xl border p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold">{l.label}</span>
                </div>
                <p className="font-semibold tabular-nums">{amountText(l, sc, state)}</p>
                <p className="mt-1 text-xs"><strong>Formula:</strong> <code className="break-words">{l.formula_text}</code></p>
                <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Assumption:</strong> {plain(l.assumption)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1"><TrustBadge tier={l.trust_floor} compact /><FactChip ids={l.fact_ids.filter((x, i, a) => a.indexOf(x) === i)} /></div>
              </li>
            )
          })}
        </ol>
        <p className="text-xs text-muted-foreground">{CONTINGENCY}</p>
        <p className="text-xs text-muted-foreground">Total shown: min {money(total.min)}, max {money(total.max)}.</p>
      </DetailDialog>
    </div>
  )
}
