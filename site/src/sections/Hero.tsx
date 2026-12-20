import { useState } from 'react'
import { Download, TriangleAlert } from 'lucide-react'
import BudgetSummary from '@/components/BudgetSummary'
import { FactChip } from '@/components/FactChip'
import { HeroSlot } from '@/components/HeroSlot'
import { formatAsOf } from '@/components/Footer'
import { Button } from '@/components/ui/button'
import meta from '@/data/meta.json'
import { PhaseLadder, phaseHighlight } from '@/components/PhaseLadder'
import { SeatField, StateToggle, type SeatMark } from '@/components/SeatField'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAppState } from '@/hooks/useAppState'
import { assembly, getThreshold, growthPhases, thresholdValue, type StateCode } from '@/lib/data'

const mark = (id: string, label: string, state: StateCode): SeatMark => {
  const t = getThreshold(id)
  return { id, label, seats: t ? Number(thresholdValue(t, state)) : 0 }
}

export default function Hero() {
  const [state, setState] = useAppState()
  const [selected, setSelected] = useState<string | null>('phase:recognition')
  const total = assembly.seats[state]
  const rec = mark('thr:para6a-iii', 'MLAs: recognition', state)
  const lop = mark('thr:lop', 'MLAs: Leader of Opposition', state)
  const maj = mark('thr:majority', 'MLAs: majority', state)
  const contest = mark('thr:para10b-contest', 'seats to contest: common symbol', state)
  const phase = growthPhases.find((p) => p.id === selected)
  const alt = getThreshold('thr:para6a-i')
  const contestCaveat = getThreshold('thr:para10b-contest')?.caveat ?? null

  const chips = [
    { label: 'State-party recognition', big: `${rec.seats} MLAs`, sub: alt ? `or ${thresholdValue(alt, state)}` : '', ids: [...(getThreshold('thr:para6a-iii')?.fact_ids ?? []), ...(alt?.fact_ids.slice(0, 1) ?? [])] },
    { label: 'Common symbol', big: `${contest.seats} seats`, sub: 'contested (5% of the House), no win needed', ids: getThreshold('thr:para10b-contest')?.fact_ids ?? [], caveat: contestCaveat },
    { label: 'Leader of Opposition', big: `${lop.seats} MLAs`, sub: '10% of the House, by convention', ids: getThreshold('thr:lop')?.fact_ids ?? [] },
    { label: 'Majority', big: `${maj.seats} of ${total}`, sub: 'form the government', ids: getThreshold('thr:majority')?.fact_ids ?? [] },
  ]

  return (
    <section id="top" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <BudgetSummary />
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">The answer</p>
            <h1 className="text-display">Starting a party in Telangana and Andhra Pradesh</h1>
            <p className="mt-4 max-w-[68ch] text-muted-foreground">
              Five growth phases, from an ECI registration to a majority. Pick a state, then pick a phase to see how many seats it takes.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button asChild size="lg" className="min-h-11">
                <a href="./Party-Dossier-TG-AP.pdf" download>
                  <Download aria-hidden />Download the PDF dossier ({(meta.pdf_bytes / 1048576).toFixed(1)} MB)
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="min-h-11">
                <a href="./Party-Pitch-TG-AP.pdf" download>
                  <Download aria-hidden />Pitch deck (PDF, {meta.deck_pages} slides)
                </a>
              </Button>
              <p className="text-sm text-muted-foreground tabular-nums">As of {formatAsOf(meta.as_of)}</p>
            </div>
            <div className="mt-6"><StateToggle state={state} onChange={setState} /></div>
            <dl className="mt-6 grid gap-3 sm:grid-cols-2">
              {chips.map((c) => (
                <div key={c.label} className="flex flex-col justify-between gap-2 rounded-2xl border bg-card p-4">
                  <div>
                    <dt className="text-sm text-muted-foreground">{c.label}</dt>
                    <dd className="text-2xl font-extrabold tabular-nums">{c.big}</dd>
                    {c.sub && <dd className="text-sm text-muted-foreground">{c.sub}</dd>}
                    {c.caveat && (
                      <dd className="mt-1">
                        <Tooltip>
                          <TooltipTrigger className="inline-flex items-center gap-1 rounded-md text-left text-sm font-medium text-warn focus-visible:outline-2 focus-visible:outline-ring">
                            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />New parties: not available until ~3 years of filings
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">{c.caveat}</TooltipContent>
                        </Tooltip>
                      </dd>
                    )}
                  </div>
                  <div className="flex justify-end"><FactChip ids={c.ids} /></div>
                </div>
              ))}
            </dl>
          </div>
          <HeroSlot
            fallback={
              <div className="grid h-full place-items-center p-4 md:p-8">
                <SeatField total={total} state={state} thresholds={[rec, lop, maj]} highlight={phase ? phaseHighlight(phase, state) : null} />
              </div>
            }
          />
        </div>
        <div className="mt-10">
          <h2 className="sr-only">Five growth phases</h2>
          <PhaseLadder phases={growthPhases} state={state} selected={selected} onSelect={setSelected} />
        </div>
      </div>
    </section>
  )
}
