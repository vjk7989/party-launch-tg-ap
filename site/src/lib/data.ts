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
import teamsJson from '@/data/teams.json'
import type {
  Body, CaseStudy, Cost, CostKind, ReqStatus, Fact, FactId, Lesson, Money, Phase, Requirement, Risk, Role, RoleNodeTree,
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
/** Requirements carry compliance-phase ids; each growth phase draws on these (judgement from the phase goals). */
export const GROWTH_COMPLIANCE: Record<string, string[]> = {
  'phase:register': ['phase:c-formation'],
  'phase:symbol': ['phase:c-annual', 'phase:c-election', 'phase:c-polling', 'phase:c-local'],
  'phase:recognition': ['phase:c-annual', 'phase:c-election', 'phase:c-polling'],
  'phase:opposition': ['phase:c-annual'],
  'phase:power': ['phase:c-annual', 'phase:c-election', 'phase:c-polling'],
}
export const requirementsByPhase = (phaseId: string) => requirements.filter((q) => q.phase === phaseId)
/** Requirements a growth phase draws on, through GROWTH_COMPLIANCE (each requirement once). */
export const requirementsForGrowthPhase = (growthId: string) => {
  const ids = GROWTH_COMPLIANCE[growthId] ?? []
  return requirements.filter((q) => ids.includes(q.phase))
}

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

// ---- teams ----
export interface Team {
  id: string
  label: string
  description: string
  fact_ids: FactId[]
  role_ids: string[]
}
export type Stage = 'lean' | 'launch' | 'election'
export const STAGES: { id: Stage; label: string }[] = [
  { id: 'lean', label: 'Lean' },
  { id: 'launch', label: 'Launch' },
  { id: 'election', label: 'Election' },
]
const TEAM_ORDER = ['front-end', 'back-end', 'technical', 'marketing', 'sales-growth', 'analysis', 'legal', 'finance']
/** The eight teams in display order. */
export const teams = (teamsJson as unknown as Team[]).slice().sort((a, b) => TEAM_ORDER.indexOf(teamSlug(a.id)) - TEAM_ORDER.indexOf(teamSlug(b.id)))
/** "team:sales-growth" -> "sales-growth" (the --team-* token suffix). */
export function teamSlug(id: string) {
  return id.replace(/^team:/, '')
}
/** "Front end - public face and field cadre" -> "Front end". */
export const teamShort = (label: string) => label.split(' - ')[0]
export const teamOfRole = (r: Role) => (r as Role & { team: string }).team
export const getTeam = (id: string) => teams.find((t) => t.id === id)
const roleDepth = (r: Role) => rolePath(r.id).length
/** Roles of a team, by reporting depth then name. */
export const rolesOfTeam = (teamId: string) =>
  roles.filter((r) => teamOfRole(r) === teamId).sort((a, b) => roleDepth(a) - roleDepth(b) || a.name.localeCompare(b.name))

export type Range = { min: number; max: number }
/** "10-20", "3", "11885", "300-1000 (part-time ...)" -> range; anything else null. */
export function parseCount(v: string | undefined): Range | null {
  const m = /^\s*(\d+)(?:\s*-\s*(\d+))?/.exec(v ?? '')
  return m ? { min: Number(m[1]), max: Number(m[2] ?? m[1]) } : null
}
const grp = (n: number) => n.toLocaleString('en-IN')
/** en-IN grouping: "1,20,601"; ranges "28,334\u201328,368". */
export const formatCount = (r: Range) => (r.min === r.max ? grp(r.min) : `${grp(r.min)}\u2013${grp(r.max)}`)
/** Raw headcount string for a stage and state: per-state table first, then the fixed one. */
export function rawHeadcount(r: Role, stage: Stage, state: StateCode): string | null {
  const bs = r.headcount_by_state?.[state]
  if (bs) return bs[stage] || null
  const h = r.headcount
  return h && !('raw' in h) ? h[stage] || null : null
}
export const roleHeadcount = (r: Role, stage: Stage, state: StateCode): Range | null => parseCount(rawHeadcount(r, stage, state) ?? undefined)
export function roleCost(r: Role, stage: Stage): Range | null {
  const c = r.monthly_cost_inr
  const m = c && !('raw' in c) ? c[stage] : null
  return m ? { min: m.min, max: m.max } : null
}
export const costKind = (r: Role): CostKind => r.cost_kind ?? 'paid'
export const COST_KIND_LABEL: Record<CostKind, string> = {
  paid: 'Paid',
  volunteer: 'Volunteer (unpaid)',
  'office-bearer': 'Party office-bearer (unpaid)',
  outsourced: 'Outsourced',
}
/** Roles with a salary or fee line: paid and outsourced. */
export const isPaidKind = (r: Role) => costKind(r) === 'paid' || costKind(r) === 'outsourced'
const addRange = (a: Range, b: Range): Range => ({ min: a.min + b.min, max: a.max + b.max })
const frac = (c: number) => (c === 0 ? 'none' : c === 1 ? 'all' : Math.abs(c - 1 / 3) < 0.01 ? '1/3' : Math.abs(c - 0.5) < 0.01 ? 'half' : `${Math.round(c * 100)}%`)
const UNIT_LABEL: Record<string, { one: string; many: string; short: string }> = {
  pc: { one: 'Lok Sabha constituency', many: 'Lok Sabha constituencies', short: 'constituencies' },
  ac: { one: 'assembly constituency', many: 'assembly constituencies', short: 'constituencies' },
  district: { one: 'district', many: 'districts', short: 'districts' },
  mandal: { one: 'mandal', many: 'mandals', short: 'mandals' },
  gram_panchayat: { one: 'gram panchayat', many: 'gram panchayats', short: 'gram panchayats' },
  booth: { one: 'booth', many: 'booths', short: 'booths' },
  household: { one: 'household', many: 'households', short: 'households' },
}
const unitLabel = (u: string) => UNIT_LABEL[u] ?? { one: u.replace(/_/g, ' '), many: `${u.replace(/_/g, ' ')}s`, short: `${u.replace(/_/g, ' ')}s` }
/** "1 per assembly constituency x 1/3 of constituencies at launch" from a headcount rule; null for fixed headcounts. */
export function describeRule(r: Role, stage: Stage): string | null {
  const rule = r.headcount_rule
  if (!rule) return null
  const u = unitLabel(rule.unit)
  const [a, b] = rule.per_unit
  const per = a < 1 && a === b ? `1 per ${Math.round(1 / a)} ${u.many}` : `${a === b ? a : `${a}-${b}`} per ${u.one}`
  const cov = rule.coverage
  const c = cov[stage]
  if (c === 0) return `${per}: none at ${stage}${cov.election === 1 && stage !== 'election' ? ' (election only)' : ''}`
  if (c === 1 && cov.lean === 0 && cov.launch === 0) return `${per} at election only`
  return `${per} \u00d7 ${c === 1 ? `all ${u.short}` : `${frac(c)} of ${u.short}`} at ${stage}`
}

export interface StageSummary {
  roles: number
  headcount: Range | null // sum over roles with a headcount; null when none has one
  headcountRoles: number
  noHeadcount: number // roles excluded from the headcount total
  byKind: Record<CostKind, Range | null> // headcount split by cost kind
  payroll: Range | null // sum of non-null monthly costs of paid roles; null = not sourced
  paidRoles: number // paid + outsourced roles
  costedRoles: number // of those, with a cost for this stage
}
export function summarise(list: Role[], stage: Stage, state: StateCode): StageSummary {
  let headcount: Range | null = null
  let payroll: Range | null = null
  let headcountRoles = 0
  let costedRoles = 0
  let paidRoles = 0
  const seenGroups = new Set<string>()
  const byKind: Record<CostKind, Range | null> = { paid: null, volunteer: null, 'office-bearer': null, outsourced: null }
  for (const r of list) {
    const h = roleHeadcount(r, stage, state)
    if (h) {
      headcount = headcount ? addRange(headcount, h) : h
      byKind[costKind(r)] = byKind[costKind(r)] ? addRange(byKind[costKind(r)] as Range, h) : h
      headcountRoles++
    }
    if (isPaidKind(r)) {
      paidRoles++
      const c = roleCost(r, stage)
      if (c) {
        const g = r.shared_cost_group
        if (!g || !seenGroups.has(g)) payroll = payroll ? addRange(payroll, c) : c
        if (g) seenGroups.add(g)
        costedRoles++
      }
    }
  }
  return { roles: list.length, headcount, headcountRoles, noHeadcount: list.length - headcountRoles, byKind, payroll, paidRoles, costedRoles }
}
export const summariseTeam = (teamId: string, stage: Stage, state: StateCode) => summarise(rolesOfTeam(teamId), stage, state)
export const summariseAll = (stage: Stage, state: StateCode) => summarise(roles, stage, state)
export const STATE_NAME: Record<StateCode, string> = { TG: 'Telangana', AP: 'Andhra Pradesh' }

/** AI share of one role as a midpoint, or null. */
export const roleAiMid = (r: Role) => (r.ai ? (r.ai.share_min + r.ai.share_max) / 2 : null)
/** Team average of the role min / max (roles with an estimate only); null if none. */
export function teamAi(teamId: string): { min: number; max: number; n: number } | null {
  const xs = rolesOfTeam(teamId).filter((r) => r.ai)
  if (!xs.length) return null
  const avg = (k: 'share_min' | 'share_max') => xs.reduce((s, r) => s + (r.ai as NonNullable<Role['ai']>)[k], 0) / xs.length
  return { min: avg('share_min'), max: avg('share_max'), n: xs.length }
}
/** The n most frequent `ai.automate` strings across a team's roles. */
export function topAutomatable(teamId: string, n = 3): string[] {
  const count = new Map<string, number>()
  for (const r of rolesOfTeam(teamId)) for (const a of r.ai?.automate ?? []) count.set(a, (count.get(a) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([a]) => a)
}

// ---- requirement verification ----
/** Verification status of a requirement; falls back to the boolean `verified` when `status` is absent. */
export const reqStatus = (q: Pick<Requirement, 'verified' | 'status'>): ReqStatus => q.status ?? (q.verified === false ? 'unverified' : 'verified')
export const REQ_STATUS_LABEL: Record<ReqStatus, string> = {
  verified: 'Verified',
  'verified-open': 'Verified, open questions',
  unverified: 'Unverified',
}

/** location.hash without "#", percent-decoded; null when the escape is malformed. */
export function safeDecodeHash(hash: string = typeof location === 'undefined' ? '' : location.hash): string | null {
  try {
    return decodeURIComponent(hash.replace(/^#/, ''))
  } catch {
    return null
  }
}
