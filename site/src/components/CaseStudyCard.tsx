import { Crown, Flag, GitMerge, Handshake, Hourglass, Timer, type LucideIcon } from 'lucide-react'
import { FactChip } from '@/components/FactChip'
import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { CaseStudy } from '@/lib/data'
import { cn } from '@/lib/utils'

export const OUTCOME: Record<CaseStudy['outcome'], { label: string; icon: LucideIcon; cls: string }> = {
  power: { label: 'Won power', icon: Crown, cls: 'border-ok/40 bg-ok/10 text-ok' },
  'junior-ally': { label: 'Junior ally', icon: Handshake, cls: 'border-primary/40 bg-primary/10 text-primary' },
  merged: { label: 'Merged', icon: GitMerge, cls: 'border-warn/50 bg-warn/10 text-warn' },
  'zero-seats': { label: 'Zero seats', icon: Flag, cls: 'border-destructive/40 bg-destructive/10 text-destructive' },
  ongoing: { label: 'Ongoing', icon: Hourglass, cls: 'border-border bg-muted text-foreground' },
}

export const OutcomeBadge = ({ outcome }: { outcome: CaseStudy['outcome'] }) => {
  const o = OUTCOME[outcome]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold', o.cls)}>
      <o.icon className="size-3.5" aria-hidden />
      {o.label}
    </span>
  )
}

/** Years to power as a bar; `maxMonths` is the longest bar in the grid so bars compare. */
export function CaseStudyCard({ study, maxMonths = 180 }: { study: CaseStudy; maxMonths?: number }) {
  const m = study.time_to_power_months
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 shadow-card transition-shadow duration-150 hover:shadow-hover dark:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{study.label}</h3>
          <p className="text-xs text-muted-foreground">Founded {study.founded}</p>
        </div>
        <OutcomeBadge outcome={study.outcome} />
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">First test</dt>
        <dd>{study.first_election}</dd>
        <dt className="text-muted-foreground">Result</dt>
        <dd className="tabular-nums">{study.results.join('; ')}</dd>
        <dt className="text-muted-foreground">Outcome</dt>
        <dd>{study.outcome_text}</dd>
      </dl>
      <div>
        <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground"><Timer className="size-3.5" aria-hidden />Time to power</p>
        {m == null ? (
          <p className="text-sm">Not reached</p>
        ) : (
          <div className="mt-1 flex items-center gap-2">
            <div className="h-2.5 flex-1 rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(3, (m / maxMonths) * 100)}%` }} />
            </div>
            <span className="text-sm font-semibold tabular-nums">{m >= 24 ? `${(m / 12).toFixed(1)} years` : `${m} months`}</span>
          </div>
        )}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {study.takeaways.slice(0, 3).map((t) => <li key={t}>{t}</li>)}
      </ul>
      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="flex items-center gap-1">
          {study.badge === 'reported' && <ConfidenceBadge kind="reported" />}
          <FactChip ids={study.fact_ids} />
        </span>
        <Dialog>
          <DialogTrigger asChild><Button variant="outline" size="sm" className="min-h-11 rounded-xl">Timeline</Button></DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
            <DialogTitle>{study.label}: timeline</DialogTitle>
            <DialogDescription className="sr-only">Key years for {study.label}</DialogDescription>
            <ol className="space-y-3 border-l-2 border-primary/30 pl-4">
              {study.timeline.map((t) => (
                <li key={`${t.year}-${t.event}`} className="relative">
                  <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-primary" aria-hidden />
                  <p className="text-sm font-semibold tabular-nums">{t.year}</p>
                  <p className="text-sm text-muted-foreground">{t.event}</p>
                </li>
              ))}
            </ol>
            <div className="flex justify-end"><FactChip ids={study.fact_ids} /></div>
          </DialogContent>
        </Dialog>
      </footer>
    </article>
  )
}

