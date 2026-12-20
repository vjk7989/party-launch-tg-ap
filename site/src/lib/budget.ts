import raw from '@/data/budget.json'
import type { Tier } from '@/lib/data'

export type StateKey = 'TG' | 'AP'
export interface Range { min: number; max: number }
export type ByScenario = Record<string, Record<string, Range>>
export interface OfWhich {
  id: string
  label: string
  formula_text: string
  fact_ids: string[]
  by: ByScenario
  base: ByScenario
  indicative?: boolean
  added?: boolean
}
export interface BudgetLine {
  id: string
  label: string
  description: string
  formula_text: string
  assumption: string
  fact_ids: string[]
  trust_floor: Tier
  is_estimate: boolean
  by: ByScenario
  base: ByScenario
  of_which: OfWhich[]
}
export interface BenchmarkItem { label: string; crore: number; fact_id: string }
export interface Budget {
  as_of: string
  horizon_text: string
  scenarios: { id: string; label: string; description: string }[]
  lines: BudgetLine[]
  totals: ByScenario
  totals_base: ByScenario
  uplift: { rate: number; assumption: string; applies_to: string }
  trust_floor: Tier
  context: {
    win_power: Range & { note: string; fact_ids: string[] }
    reported_spend_per_candidate: { text: string; min_crore: number; max_crore: number; fact_ids: string[] }
    benchmarks: { spent: BenchmarkItem[]; income: BenchmarkItem[] }
  }
  gaps: string[]
}

export const budget = raw as unknown as Budget

export const mid = (r: Range) => (r.min + r.max) / 2
/** Buffered figure by default; `base` gives the sourced figure before the planning buffer. */
export const lineRange = (l: BudgetLine | OfWhich, sc: string, st: string, base = false): Range | undefined => (base ? l.base : l.by)[sc]?.[st]
export const totalRange = (sc: string, st: string, base = false): Range => (base ? budget.totals_base : budget.totals)[sc][st]
export const bufferPct = `${Math.round(budget.uplift.rate * 100)}%`

const r2 = (x: number) => Number(x.toFixed(2))
function scaled(n: number): { v: number; unit: 'crore' | 'lakh' | '' } {
  const a = Math.abs(n)
  if (a >= 1e7) return { v: r2(n / 1e7), unit: 'crore' }
  if (a >= 1e5) {
    const v = r2(n / 1e5)
    return Math.abs(v) >= 100 ? { v: r2(n / 1e7), unit: 'crore' } : { v, unit: 'lakh' }
  }
  return { v: n, unit: '' }
}
const fmtNum = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 })
export function money(n: number): string {
  const { v, unit } = scaled(n)
  return unit ? `Rs ${fmtNum(v)} ${unit}` : `Rs ${n.toLocaleString('en-IN')}`
}
/** "Rs 42.4 crore", ranges as "Rs 42.4\u2013165.1 crore" (shared unit) or "Rs 3\u20138 lakh". */
export function moneyRange(min: number, max: number): string {
  if (min === max) return money(min)
  const lo = scaled(min)
  const hi = scaled(max)
  if (lo.unit && lo.unit === hi.unit) return `Rs ${fmtNum(lo.v)}\u2013${fmtNum(hi.v)} ${hi.unit}`
  return `${money(min)}\u2013${money(max)}`
}
/** Number only, in crore, for big headline: "42.4\u2013165.1". */
export function croreRange(min: number, max: number): string {
  return `${fmtNum(r2(min / 1e7))}\u2013${fmtNum(r2(max / 1e7))}`
}
export const croreText = (c: number) => `Rs ${fmtNum(c)} crore`
export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

/** Share as text: "<1%" for a share above 0 that rounds to 0, else "N%". */
export const pctText = (part: number, whole: number) => (part > 0 && whole > 0 && pct(part, whole) === 0 ? '<1%' : `${pct(part, whole)}%`)

/** Chart tokens (--chart-1..5); a sixth line uses --chart-6. Every use is paired with a text label. */
export const SEG_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)']
