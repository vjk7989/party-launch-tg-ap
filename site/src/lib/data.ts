// Typed accessors over the knowledge-graph exports. Components never import JSON directly.
import factsJson from '@/data/facts.json'
import sourcesJson from '@/data/sources.json'
import requirementsJson from '@/data/requirements.json'
import rolesJson from '@/data/roles.json'
import phasesJson from '@/data/phases.json'
import thresholdsJson from '@/data/thresholds.json'
import bodiesJson from '@/data/bodies.json'
import casesJson from '@/data/cases.json'
import lessonsJson from '@/data/lessons.json'
import costsJson from '@/data/costs.json'
import risksJson from '@/data/risks.json'
import type {
  Body, CaseStudy, Cost, Fact, FactId, Lesson, Money, Phase, Requirement, Risk, Role, RoleNodeTree,
  Source, StateCode, Threshold, Tier,
} from '@/data/types'

export * from '@/data/types'

export const facts = factsJson as unknown as Fact[]
export const sources = sourcesJson as unknown as Source[]
export const requirements = requirementsJson as unknown as Requirement[]
export const roles = rolesJson as unknown as Role[]
export const phases = phasesJson as unknown as Phase[]
export const thresholds = thresholdsJson as unknown as Threshold[]
export const bodies = bodiesJson as unknown as Body[]
export const cases = casesJson as unknown as CaseStudy[]
export const lessons = lessonsJson as unknown as Lesson[]
export const costs = costsJson as unknown as Cost[]
export const risks = risksJson as unknown as Risk[]

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]))
const factMap = byId(facts)
const sourceMap = new Map(sources.map((s) => [s.sid, s]))
const roleMap = byId(roles)
const reqMap = byId(requirements)
const phaseMap = byId(phases)
const bodyMap = byId(bodies)
const caseMap = byId(cases)
const lessonMap = byId(lessons)

export const getFact = (id: FactId) => factMap.get(id)
export const getSource = (sid: string) => sourceMap.get(sid)
export const getSourceOfFact = (id: FactId) => {
  const f = factMap.get(id)
  return f ? sourceMap.get(f.sid) : undefined
}
export const getRole = (id: string) => roleMap.get(id)
export const getRequirement = (id: string) => reqMap.get(id)
export const getPhase = (id: string) => phaseMap.get(id)
export const getBody = (id: string) => bodyMap.get(id)
export const getCase = (id: string) => caseMap.get(id)
export const getLesson = (id: string) => lessonMap.get(id)
export const factsBySection = (section: string) => facts.filter((f) => f.section === section)

/** "WS1-049..051" (or "WS1-049..WS1-051", or reversed) -> ascending ids; plain ids pass through; cross-workstream ranges give the two endpoints. */
export function expandIds(input: string | string[]): FactId[] {
  const out: FactId[] = []
  const add = (id: FactId) => {
    if (!out.includes(id)) out.push(id)
  }
  for (const part of Array.isArray(input) ? input : [input]) {
    const p = part.trim()
    const m = /^(WS\d+)-(\d+)\.\.(?:(WS\d+)-)?(\d+)$/.exec(p)
    if (!m) {
      add(p)
      continue
    }
    const [, ws, from, ws2, to] = m
    if (ws2 && ws2 !== ws) {
      add(`${ws}-${from}`)
      add(`${ws2}-${to}`)
      continue
    }
    const lo = Math.min(Number(from), Number(to))
    const hi = Math.max(Number(from), Number(to))
    const w = Number(from) <= Number(to) ? from.length : to.length
    for (let n = lo; n <= hi; n++) add(`${ws}-${String(n).padStart(w, '0')}`)
  }
  return out
}

/** Hash slug of a KG id: "role:president" -> "role-president". */
export const slug = (id: string) => id.replace(/:/g, '-')

// ---- roles ----
export const roleChildren = (id: string) => roles.filter((r) => r.reports_to === id)
export const rootRole = roles.find((r) => !r.reports_to) as Role
export function roleTree(rootId: string = rootRole.id): RoleNodeTree {
  const build = (r: Role): RoleNodeTree => ({ role: r, children: roleChildren(r.id).map(build) })
  return build(roleMap.get(rootId) as Role)
}
export const rolesByGroup = (group: Role['group']) => roles.filter((r) => r.group === group)
export const rolePath = (id: string): Role[] => {
  const path: Role[] = []
  const seen = new Set<string>()
  for (let r = roleMap.get(id); r && !seen.has(r.id); r = r.reports_to ? roleMap.get(r.reports_to) : undefined) {
    seen.add(r.id)
    path.unshift(r)
  }
  return path
}
export const requirementsForRole = (id: string) => requirements.filter((q) => q.filed_by.includes(id))

// ---- phases ----
export const growthPhases = phases.filter((p) => p.kind === 'growth').sort((a, b) => a.order - b.order)
export const compliancePhases = phases.filter((p) => p.kind === 'compliance').sort((a, b) => a.order - b.order)
export const requirementsByPhase = (phaseId: string) => requirements.filter((q) => q.phase === phaseId)

// ---- thresholds / seats ----
export const getThreshold = (id: string) => thresholds.find((t) => t.id === id)
export const thresholdValue = (t: Threshold, state: StateCode) => t.value[state]
export const thresholdsForPhase = (phaseId: string) => thresholds.filter((t) => t.unlocks.includes(phaseId))
export const assembly = bodyMap.get('body:assembly') as Body

// ---- trust ----
export const TIER_LABEL: Record<Tier, string> = {
  A: 'official, legal or peer-reviewed',
  B: 'major outlet or think tank',
  C: 'reported / signal only',
}
export const tierCounts = (xs: { trust_tier: Tier }[]) =>
  xs.reduce((a, x) => ({ ...a, [x.trust_tier]: a[x.trust_tier] + 1 }), { A: 0, B: 0, C: 0 } as Record<Tier, number>)

// ---- money (rupees) ----
const r2 = (x: number) => Number(x.toFixed(2))
// Unit is chosen after rounding, so 99,99,999 reads "Rs 1 crore", not "Rs 100 lakh".
function scaled(n: number): { v: number; unit: 0 | 1e5 | 1e7 } {
  const a = Math.abs(n)
  if (a >= 1e7) return { v: r2(n / 1e7), unit: 1e7 }
  if (a >= 1e5) {
    const v = r2(n / 1e5)
    return Math.abs(v) >= 100 ? { v: r2(n / 1e7), unit: 1e7 } : { v, unit: 1e5 }
  }
  return { v: n, unit: 0 }
}
const UNIT_NAME = { 1e5: 'lakh', 1e7: 'crore' } as const
export function formatINR(n: number): string {
  const { v, unit } = scaled(n)
  return unit ? `Rs ${v} ${UNIT_NAME[unit]}` : `Rs ${n.toLocaleString('en-IN')}`
}
export function formatINRRange(min: number, max: number): string {
  if (min === max) return formatINR(min)
  const lo = scaled(min)
  const hi = scaled(max)
  if (formatINR(min) === formatINR(max)) return formatINR(min)
  if (hi.unit && lo.unit === hi.unit) return `Rs ${lo.v}-${hi.v} ${UNIT_NAME[hi.unit]}`
  return `${formatINR(min)} - ${formatINR(max)}`
}
export const formatMoney = (m: Money) => (m ? formatINRRange(m.min, m.max) : 'n/a')

// ---- fact values ----
const NUM = /^~?\d+(\.\d+)?$/
const RANGE = /^~?(\d[\d,]*(?:\.\d+)?)\s*-\s*(\d[\d,]*(?:\.\d+)?)$/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (x: string) => {
  const t = x.startsWith('~') ? '~' : ''
  const raw = x.replace(/^~/, '')
  return t + (/^\d+(\.\d+)?$/.test(raw) ? Number(raw).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : raw)
}
const numOrRange = (v: string) => {
  const r = RANGE.exec(v)
  return r ? `${num(r[1])}\u2013${num(r[2])}` : num(v)
}
const isNumeric = (v: string) => NUM.test(v) || RANGE.test(v)
/** "2026-11-11" -> "11 Nov 2026"; anything else passes through. */
export function formatDate(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : v
}
/**
 * One display string for a fact's value+unit. Descriptive values (text, rules, conditions)
 * print alone; bare numbers get their unit; "n/a" and empty values give ''.
 */
export function formatFactValue(f: { value: string; unit?: string }): string {
  const v = (f.value ?? '').trim()
  const unit = (f.unit ?? '').trim()
  if (!v || /^n\/a$/i.test(v)) return ''
  if (unit === 'date' || unit === 'date reported') return formatDate(v)
  if (!isNumeric(v)) return v
  if (/^INR\b/.test(unit)) {
    const rest = unit.replace(/^INR\s*\/?\s*/, '').replace(/^(year|month|day)\b/, 'per $1')
    return `Rs ${numOrRange(v)}${rest ? ` ${rest}` : ''}`
  }
  const pct = /^(?:percent|%)(?:\s+(.*))?$/.exec(unit)
  if (pct) return `${numOrRange(v)}%${pct[1] ? ` ${pct[1]}` : ''}`
  if (!unit || ['text', 'rule', 'condition', 'date', 'dates'].includes(unit)) return numOrRange(v)
  return `${numOrRange(v)} ${unit}`
}
