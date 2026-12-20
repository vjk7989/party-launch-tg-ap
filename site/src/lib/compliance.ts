// Pure helpers for the Compliance section (no React) so they can be unit-tested.
import type { Cost, Money, PenaltySeverity, Requirement, StateCode } from '@/data/types'

export type AppliesTo = Requirement['applies_to']
export type Range = { min: number; max: number }
export type SortKey = 'name' | 'authority' | 'due' | 'fee' | 'pro'

export const UNCATEGORISED = 'Uncategorised'
export const PHASE_ORDER = ['phase:c-formation', 'phase:c-annual', 'phase:c-election', 'phase:c-polling', 'phase:c-local'] as const

/** Phase ids that count towards each budget year. Annual items recur in every year. */
export const YEAR_PHASES = {
  formation: ['phase:c-formation', 'phase:c-annual'],
  annual: ['phase:c-annual'],
  election: ['phase:c-annual', 'phase:c-election', 'phase:c-polling'],
  local: ['phase:c-local'],
} as const
export type YearKey = keyof typeof YEAR_PHASES

/** KG compliance-phase cost item that backs each year tile. */
export const YEAR_COST_ID: Partial<Record<YearKey, string>> = {
  formation: 'cost:c-formation',
  annual: 'cost:c-annual',
  election: 'cost:c-election',
}

export const categoryOf = (r: Requirement) => r.category?.trim() || UNCATEGORISED
export const hasPenalty = (r: Requirement) => !!r.penalty?.text?.trim()

/** Drops repeated ids (the KG export can repeat a requirement); first one wins. */
export function dedupe(items: Requirement[]): Requirement[] {
  const seen = new Set<string>()
  return items.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
}

export interface Filters {
  category?: string | null // exact category, UNCATEGORISED for empty ones
  appliesTo?: AppliesTo | null
  state?: StateCode | null
  phases?: readonly string[] | null // phase ids; null/empty = all
  authorityGroup?: string | null
  penaltyOnly?: boolean
  query?: string
}

export function filterRequirements(items: Requirement[], f: Filters = {}): Requirement[] {
  const q = f.query?.trim().toLowerCase()
  return dedupe(items).filter((r) => {
    if (f.category && categoryOf(r) !== f.category) return false
    if (f.appliesTo && r.applies_to !== f.appliesTo) return false
    if (f.state && r.states?.length && !r.states.includes(f.state)) return false
    if (f.phases?.length && !f.phases.includes(r.phase)) return false
    if (f.authorityGroup && authorityGroup(r.authority) !== f.authorityGroup) return false
    if (f.penaltyOnly && !hasPenalty(r)) return false
    if (q) {
      const hay = [r.name, r.form, r.authority, r.due, ...(r.legal_basis ?? [])].join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

const add = (a: Range, m: Money): Range => (m ? { min: a.min + m.min, max: a.max + m.max } : a)

export interface Totals {
  count: number
  fee: Range
  pro: Range
  total: Range
  /** items with neither a numeric fee nor a numeric professional cost */
  unpriced: number
}

export function totals(items: Requirement[]): Totals {
  let fee: Range = { min: 0, max: 0 }
  let pro: Range = { min: 0, max: 0 }
  let unpriced = 0
  for (const r of items) {
    fee = add(fee, r.fee_inr)
    pro = add(pro, r.pro_cost_inr)
    if (!r.fee_inr && !r.pro_cost_inr) unpriced++
  }
  return { count: items.length, fee, pro, total: { min: fee.min + pro.min, max: fee.max + pro.max }, unpriced }
}

export type Rollup = Record<YearKey, Totals>

/** Year roll-up: every bucket is exactly totals() of the matching items of `items`. */
export function rollupCosts(items: Requirement[]): Rollup {
  const list = dedupe(items)
  const pick = (k: YearKey) => totals(list.filter((r) => (YEAR_PHASES[k] as readonly string[]).includes(r.phase)))
  return { formation: pick('formation'), annual: pick('annual'), election: pick('election'), local: pick('local') }
}

export const costItemFor = (key: YearKey, costs: Cost[]) => {
  const id = YEAR_COST_ID[key]
  return id ? costs.find((c) => c.id === id) : undefined
}

const SEVERITY_RANK: Record<PenaltySeverity, number> = { disqualification: 4, criminal: 3, 'loss-of-benefit': 2, fine: 1, delay: 0 }
export const severityRank = (s?: PenaltySeverity) => (s ? SEVERITY_RANK[s] ?? 0 : -1)
export const SEVERITY_LABEL: Record<PenaltySeverity, string> = {
  disqualification: 'Disqualification',
  criminal: 'Criminal',
  'loss-of-benefit': 'Loss of benefit',
  fine: 'Fine',
  delay: 'Delay / minor',
}

export function heaviestPenalties(items: Requirement[], n = 3): Requirement[] {
  return dedupe(items)
    .filter(hasPenalty)
    .sort((a, b) => severityRank(b.penalty!.severity) - severityRank(a.penalty!.severity) || a.name.localeCompare(b.name))
    .slice(0, n)
}

/** Authority text -> a short group used by the "by authority" view. */
export const AUTHORITY_GROUPS = ['ECI', 'CEO', 'DEO / RO', 'State Election Commission', 'Income Tax', 'MCMC / media', 'Police', 'Labour & social security', 'GST / state tax', 'Other', 'Not specified'] as const
export function authorityGroup(authority: string | null | undefined): string {
  const a = (authority ?? '').trim()
  if (!a || /^unspecified$/i.test(a)) return 'Not specified'
  if (/\bDEO\b|\bRO\b|returning officer|district election/i.test(a)) return 'DEO / RO'
  if (/\bSEC\b|state election commission/i.test(a)) return 'State Election Commission'
  if (/\bCEO\b|chief electoral/i.test(a)) return 'CEO'
  if (/\bECI\b|election commission/i.test(a)) return 'ECI'
  if (/income.?tax|\bCBDT\b|\bITR\b/i.test(a)) return 'Income Tax'
  if (/MCMC|media cert|\bMeitY\b|data protection/i.test(a)) return 'MCMC / media'
  if (/police/i.test(a)) return 'Police'
  if (/labou?r|\bEPFO\b|\bESIC\b/i.test(a)) return 'Labour & social security'
  if (/\bGST\b|commercial tax/i.test(a)) return 'GST / state tax'
  return 'Other'
}

export function groupBy<T>(items: T[], key: (x: T) => string, order: readonly string[] = []): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const x of items) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length)
  return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
}

export function sortRequirements(items: Requirement[], key: SortKey, dir: 'asc' | 'desc' = 'asc'): Requirement[] {
  const num = (m: Money) => (m ? m.min : Number.POSITIVE_INFINITY)
  const val = (r: Requirement): string | number =>
    key === 'fee' ? num(r.fee_inr) : key === 'pro' ? num(r.pro_cost_inr) : key === 'authority' ? authorityGroup(r.authority) : key === 'due' ? r.due ?? '' : r.name
  const sign = dir === 'asc' ? 1 : -1
  return [...items].sort((a, b) => {
    const x = val(a), y = val(b)
    const c = typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : String(x).localeCompare(String(y))
    return c * sign || a.name.localeCompare(b.name)
  })
}

export const portalHref = (u: string | null | undefined) => (u ? (/^https?:\/\//.test(u) ? u : `https://${u}`) : undefined)
