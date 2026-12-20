import { useMemo } from 'react'
import type { StateCode } from '@/data/types'
import { cn } from '@/lib/utils'

export interface SeatMark {
  id: string
  label: string
  seats: number
}

/** `won` seats are filled from the left; `contest` seats get an outline ring (contest-only goals). */
export interface SeatHighlight {
  won: number
  contest?: number
  label: string
}

interface Props {
  total: number
  state: StateCode
  /** Seat-count thresholds (recognition, opposition, majority). Drawn as shaded bands. */
  thresholds: SeatMark[]
  highlight?: SeatHighlight | null
  legend?: boolean
  className?: string
}

const CX = 200
const CY = 196
const R_IN = 78
const R_OUT = 188
const BAND_OPACITY = [0.95, 0.65, 0.42, 0.3]

interface Seat { x: number; y: number; a: number; r: number }

/** Hemicycle positions: rows proportional to radius, then ordered left to right by angle. */
function layout(total: number): { seats: Seat[]; dot: number } {
  const rows = total > 140 ? 10 : 8
  const gap = (R_OUT - R_IN) / (rows - 1)
  const radii = Array.from({ length: rows }, (_, i) => R_IN + i * gap)
  const sum = radii.reduce((a, b) => a + b, 0)
  const raw = radii.map((r) => (r / sum) * total)
  const counts = raw.map(Math.floor)
  let left = total - counts.reduce((a, b) => a + b, 0)
  raw
    .map((v, i) => ({ i, f: v - Math.floor(v) }))
    .sort((a, b) => b.f - a.f)
    .forEach(({ i }) => {
      if (left-- > 0) counts[i]++
    })
  const seats: Seat[] = []
  radii.forEach((r, i) => {
    const n = counts[i]
    for (let j = 0; j < n; j++) {
      const a = Math.PI - (n === 1 ? Math.PI / 2 : (Math.PI * j) / (n - 1))
      seats.push({ x: CX + r * Math.cos(a), y: CY - r * Math.sin(a), a, r })
    }
  })
  seats.sort((p, q) => q.a - p.a || p.r - q.r)
  return { seats, dot: gap * 0.38 }
}

/** SVG hemicycle of the Assembly. Threshold bands, optional highlight of the first N seats, table mirror for screen readers. */
export function SeatField({ total, state, thresholds, highlight, legend, className }: Props) {
  const { seats, dot } = useMemo(() => layout(total), [total])
  const marks = useMemo(() => [...thresholds].sort((a, b) => a.seats - b.seats), [thresholds])
  const fill = state === 'AP' ? 'fill-ap stroke-ap' : 'fill-primary stroke-primary'
  const active = !!highlight && (highlight.won > 0 || (highlight.contest ?? 0) > 0)
  const summary =
    `${state === 'AP' ? 'Andhra Pradesh' : 'Telangana'} Legislative Assembly, ${total} seats. ` +
    marks.map((m) => `${m.label}: ${m.seats}`).join('; ') +
    (highlight ? `. Selected: ${highlight.label}.` : '.')

  const opacityOf = (i: number) => {
    if (active) return i < (highlight?.won ?? 0) ? 1 : 0.14
    const band = marks.findIndex((m) => i < m.seats)
    return band === -1 ? 0.12 : BAND_OPACITY[Math.min(band, BAND_OPACITY.length - 1)]
  }

  return (
    <div className={cn('relative flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden', className)}>
      <svg viewBox="0 0 400 214" role="img" aria-label={summary} className="h-auto w-full max-w-xl">
        {seats.map((s, i) => {
          const ring = active && highlight?.contest !== undefined && i < highlight.contest && i >= highlight.won
          return (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={dot}
              className={cn(fill, 'transition-[fill-opacity,stroke-opacity] duration-250 ease-out motion-reduce:transition-none')}
              fillOpacity={ring ? 0.06 : opacityOf(i)}
              strokeOpacity={ring ? 1 : 0}
              strokeWidth={ring ? 1.6 : 0}
            />
          )
        })}
        <text x={CX} y={CY - 30} textAnchor="middle" className="fill-foreground text-[40px] font-extrabold tabular-nums">
          {active && highlight && highlight.won > 0 ? highlight.won : active && highlight?.contest ? highlight.contest : total}
        </text>
        <text x={CX} y={CY - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
          {active && highlight ? `${highlight.won > 0 ? 'MLAs' : 'seats to contest'} of ${total}` : `${state} Assembly seats`}
        </text>
      </svg>
      {legend && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
          {marks.map((m, i) => (
            <li key={m.id} className="flex items-center gap-1.5">
              <span aria-hidden className={cn('inline-block size-3 rounded-full', state === 'AP' ? 'bg-ap' : 'bg-primary')} style={{ opacity: BAND_OPACITY[Math.min(i, 3)] }} />
              <span className="tabular-nums">
                <strong>{m.seats}</strong> {m.label}
              </span>
            </li>
          ))}
        </ul>
      )}
      <table className="sr-only">
        <caption>{summary}</caption>
        <thead>
          <tr><th>Threshold</th><th>MLAs</th></tr>
        </thead>
        <tbody>
          {marks.map((m) => (
            <tr key={m.id}><td>{m.label}</td><td>{m.seats}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Small TG | AP switch for sections that need the toggle next to their content. */
export function StateToggle({ state, onChange, compact = false }: { state: StateCode; onChange: (s: StateCode) => void; compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2">
      {compact && <span className="hidden text-sm font-medium text-muted-foreground md:inline" aria-hidden>State</span>}
      <div role="radiogroup" aria-label="State" className="inline-flex rounded-xl border bg-card p-1">
        {(['TG', 'AP'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={state === s}
            aria-label={s === 'TG' ? 'Telangana' : 'Andhra Pradesh'}
            onClick={() => onChange(s)}
            className={cn(
              'min-h-11 rounded-lg text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring',
              compact ? 'min-w-11 px-2 lg:px-3' : 'min-w-16 px-4',
              state === s ? (s === 'AP' ? 'bg-ap text-white' : 'bg-primary text-primary-foreground') : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {compact ? (
              <>
                <span className="lg:hidden">{s}</span>
                <span className="hidden lg:inline">{s === 'TG' ? 'Telangana' : 'Andhra Pradesh'}</span>
              </>
            ) : s === 'TG' ? 'Telangana' : 'Andhra Pradesh'}
          </button>
        ))}
      </div>
    </div>
  )
}
