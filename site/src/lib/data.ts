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

/** "WS1-049..051" -> ["WS1-049","WS1-050","WS1-051"]; plain ids pass through. */
export function expandIds(input: string | string[]): FactId[] {
  const out: FactId[] = []
  for (const part of Array.isArray(input) ? input : [input]) {
    const m = /^(WS\d+-)(\d+)\.\.(\d+)$/.exec(part.trim())
    if (!m) {
      out.push(part.trim())
      continue
    }
    const width = m[2].length
    for (let n = Number(m[2]); n <= Number(m[3]); n++) out.push(m[1] + String(n).padStart(width, '0'))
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
  for (let r = roleMap.get(id); r; r = r.reports_to ? roleMap.get(r.reports_to) : undefined) path.unshift(r)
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
export function formatINR(n: number): string {
  const a = Math.abs(n)
  const trim = (x: number) => String(Number(x.toFixed(2)))
  if (a >= 1e7) return `Rs ${trim(n / 1e7)} crore`
  if (a >= 1e5) return `Rs ${trim(n / 1e5)} lakh`
  return `Rs ${n.toLocaleString('en-IN')}`
}
export function formatINRRange(min: number, max: number): string {
  if (min === max) return formatINR(min)
  const unit = (x: number) => (x >= 1e7 ? 1e7 : x >= 1e5 ? 1e5 : 0)
  const u = unit(max)
  if (u && unit(min) === u) {
    const name = u === 1e7 ? 'crore' : 'lakh'
    const trim = (x: number) => String(Number((x / u).toFixed(2)))
    return `Rs ${trim(min)}-${trim(max)} ${name}`
  }
  return `${formatINR(min)} - ${formatINR(max)}`
}
export const formatMoney = (m: Money) => (m ? formatINRRange(m.min, m.max) : 'n/a')
