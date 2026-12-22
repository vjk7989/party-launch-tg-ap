import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { DetailDialog, GoLink, type DetailContent } from '@/components/DetailDialog'
import { FactChip } from '@/components/FactChip'
import type { SeatHighlight } from '@/components/SeatField'
import { costs, formatINRRange, getThreshold, requirementsForGrowthPhase, slug, STATE_NAME, thresholdValue, type Phase, type StateCode } from '@/lib/data'
import { cn } from '@/lib/utils'

/** Seats a rung highlights: elected seats from the phase, or the contest-only goal of the common-symbol phase. */
export function phaseHighlight(p: Phase, state: StateCode): SeatHighlight {
  const won = p.seats_needed?.[state] ?? 0
  const t = p.id === 'phase:symbol' ? getThreshold('thr:para10b-contest') : undefined
  const contest = t ? Number(thresholdValue(t, state)) : undefined
  return { won, contest, label: p.name }
}

/** Detail dialog content for a growth phase: seats per state, cost with basis, time, requirements (linked) and facts. */
export function phaseDetail(p: Phase, state: StateCode): DetailContent {
  const cost = costs.find((c) => c.phase === p.id)
  const reqs = requirementsForGrowthPhase(p.id)
  const other: StateCode = state === 'TG' ? 'AP' : 'TG'
  return {
    title: p.name,
    eyebrow: `Phase ${p.order}`,
    summary: p.goal,
    factIds: p.fact_ids,
    sections: [
      {
        heading: 'Seats needed',
        body: (
          <ul className="list-disc space-y-1 pl-4">
            {[state, other].map((s) => (
              <li key={s}><strong>{STATE_NAME[s]}:</strong> {p.seats_needed?.[s] != null ? `${p.seats_needed[s]} MLAs` : 'no seat target'}{p.elected?.[s] ? ` (${p.elected[s]})` : ''}</li>
            ))}
            {p.seats_alt && <li>{p.seats_alt}</li>}
          </ul>
        ),
      },
      {
        heading: 'Cost',
        body: cost ? (
          <div className="space-y-1">
            <p><strong>{formatINRRange(cost.min_inr, cost.max_inr)}</strong> {cost.is_estimate && '(estimate)'}</p>
            <p>Basis: {cost.basis}</p>
            <p>Method: {cost.method}</p>
          </div>
        ) : (
          <p>{p.money ?? 'No cost estimate for this phase.'}{p.money_range ? ` (${p.money_range})` : ''}</p>
        ),
      },
      { heading: 'Time', body: <p>{p.time ?? 'Not recorded'}{p.time_range ? ` (${p.time_range})` : ''}</p> },
      {
        heading: `Requirements in this phase (${reqs.length})`,
        body: (close) =>
          reqs.length ? (
            <ul className="list-disc space-y-1 pl-4">
              {reqs.map((r) => <li key={r.id}><GoLink href={`#${slug(r.id)}`} close={close}>{r.name}</GoLink></li>)}
            </ul>
          ) : (
            <p>None filed in this phase.</p>
          ),
      },
    ],
  }
}

interface Props {
  phases: Phase[]
  state: StateCode
  selected: string | null
  onSelect: (id: string) => void
  className?: string
}

/** Five growth phases as a list of toggle buttons. Arrow keys move and select; selection drives the seat field. */
export function PhaseLadder({ phases, state, selected, onSelect, className }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const [detail, setDetail] = useState<Phase | null>(null)
  const focusIdx = Math.max(0, phases.findIndex((p) => p.id === selected))

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const last = phases.length - 1
    const next =
      e.key === 'ArrowDown' || e.key === 'ArrowRight' ? Math.min(last, i + 1)
      : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? Math.max(0, i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1
    if (next < 0) return
    e.preventDefault()
    refs.current[next]?.focus()
    onSelect(phases[next].id)
  }

  return (
    <>
    <ol aria-label="Five growth phases" className={cn('grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5', className)}>
      {phases.map((p, i) => {
        const on = p.id === selected
        const elected = p.elected?.[state] ?? '0'
        return (
          <li key={p.id} className="flex">
            <div
              className={cn(
                'relative flex w-full flex-col gap-2 rounded-2xl border bg-card p-4 text-left shadow-card transition-[border-color,box-shadow] duration-150 ease-out dark:shadow-none',
                on && 'border-primary ring-2 ring-primary',
              )}
            >
              <button
                ref={(el) => { refs.current[i] = el }}
                type="button"
                aria-pressed={on}
                tabIndex={i === focusIdx ? 0 : -1}
                onClick={() => onSelect(p.id)}
                onKeyDown={(e) => onKey(e, i)}
                className="flex min-h-11 w-full items-start gap-2 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-accent text-primary')}>
                  {on ? <Check className="size-4" aria-hidden /> : p.order}
                </span>
                <span className="font-semibold leading-snug">{p.name}</span>
              </button>
              <p className="text-sm text-muted-foreground">{p.goal}</p>
              <dl className="mt-auto space-y-1 text-sm">
                <div><dt className="inline font-medium">Elected: </dt><dd className="inline tabular-nums">{elected}</dd></div>
                <div><dt className="inline font-medium">Money: </dt><dd className="inline">{p.money}</dd></div>
                <div><dt className="inline font-medium">Time: </dt><dd className="inline">{p.time}</dd></div>
              </dl>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setDetail(p)}
                  className="min-h-11 rounded-xl px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Details<span className="sr-only">: {p.name}</span>
                </button>
                <FactChip ids={p.fact_ids.slice(0, 4)} />
              </div>
            </div>
          </li>
        )
      })}
    </ol>
    {detail && <DetailDialog open onOpenChange={(o) => { if (!o) setDetail(null) }} {...phaseDetail(detail, state)} />}
    </>
  )
}
