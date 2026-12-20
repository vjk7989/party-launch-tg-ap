import { ConfidenceBadge } from '@/components/ConfidenceBadge'

const pct = (n: number) => String(Number(n.toFixed(1)))

/** 0-100% track with a filled band min..max and a midpoint tick. Always labelled "estimate". */
export function AIShareMeter({ min, max }: { min: number; max: number }) {
  const lo = Math.max(0, Math.min(100, min))
  const hi = Math.max(lo, Math.min(100, max))
  const mid = (lo + hi) / 2
  const text = `${pct(min)} to ${pct(max)} percent`
  return (
    <div className="rounded-2xl border bg-muted/40 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xl font-extrabold tabular-nums">
          {pct(min)}-{pct(max)}%
          <span className="ml-2 text-sm font-normal text-muted-foreground">of task time</span>
        </p>
        <ConfidenceBadge kind="estimate" />
      </div>
      <div
        role="meter"
        aria-label="Share of this role's task time AI could take over"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={mid}
        aria-valuetext={text}
        className="relative h-3 rounded-full bg-border"
      >
        <div className="absolute inset-y-0 rounded-full bg-primary" style={{ left: `${lo}%`, width: `${Math.max(hi - lo, 1)}%` }} />
        <div className="absolute -top-1 h-5 w-0.5 rounded bg-foreground" style={{ left: `${mid}%` }} aria-hidden />
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground" aria-hidden>
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Share of tasks, not jobs; a person still signs and answers for the work.</p>
    </div>
  )
}
