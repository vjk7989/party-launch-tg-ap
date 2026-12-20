import { ConfidenceBadge } from '@/components/ConfidenceBadge'
import { cn } from '@/lib/utils'

const pct = (n: number) => String(Number(n.toFixed(1)))

/** Band colour bin 1..5 by midpoint in 20-point bins. */
const bin = (mid: number) => Math.min(5, Math.floor(mid / 20) + 1)

function Bar({ min, max, label, className }: { min: number; max: number; label: string; className?: string }) {
  const lo = Math.max(0, Math.min(100, min))
  const hi = Math.max(lo, Math.min(100, max))
  const mid = (lo + hi) / 2
  const b = bin(mid)
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={mid}
      aria-valuetext={`${pct(min)} to ${pct(max)} percent, estimate`}
      className={cn('relative h-3 rounded-full bg-border', className)}
    >
      <div
        className={cn('absolute inset-y-0 rounded-full', b <= 2 && 'outline outline-1 -outline-offset-1 outline-primary')}
        style={{ left: `${lo}%`, width: `${Math.max(hi - lo, 1)}%`, backgroundColor: `var(--ai-${b})` }}
      />
      <div className="absolute -top-0.5 h-4 w-0.5 rounded bg-foreground" style={{ left: `${mid}%` }} aria-hidden />
    </div>
  )
}

/**
 * 0-100% track with a filled band min..max and a midpoint tick; the numeric range is always printed.
 * `compact` = one line (bar + range) with no card, for tiles and rows; the parent shows the Estimate badge.
 */
export function AIShareMeter({ min, max, variant = 'default', className }: { min: number; max: number; variant?: 'default' | 'compact'; className?: string }) {
  const range = `${pct(min)}-${pct(max)}%`
  if (variant === 'compact') {
    return (
      <div className={cn('flex items-center gap-2', className)}>
        <Bar min={min} max={max} label="AI share of task time" className="h-2.5 min-w-16 flex-1" />
        <span className="shrink-0 text-xs font-semibold tabular-nums">{range}</span>
      </div>
    )
  }
  return (
    <div className={cn('rounded-2xl border bg-muted/40 p-4', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xl font-extrabold tabular-nums">
          {range}
          <span className="ml-2 text-sm font-normal text-muted-foreground">of task time</span>
        </p>
        <ConfidenceBadge kind="estimate" />
      </div>
      <Bar min={min} max={max} label="Share of this role's task time AI could take over" />
      <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground" aria-hidden>
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Share of tasks, not jobs; a person still signs and answers for the work.</p>
    </div>
  )
}
