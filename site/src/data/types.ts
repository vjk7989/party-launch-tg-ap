// Types of the knowledge-graph exports (kg/exports/*.json), copied by scripts/sync-data.mjs.
export type FactId = string // e.g. "WS1-010"
export type Tier = 'A' | 'B' | 'C'
export type StateCode = 'TG' | 'AP'
export type Badge = 'reported' | 'sentiment' | null
export type Money = { min: number; max: number; note?: string } | null
export type PerState<T> = Record<StateCode, T>

/** Fields shared by every graph record. */
export interface Node {
  id: string
  label: string
  fact_ids: FactId[]
  trust_floor: Tier
  badge: Badge
}

export interface Fact {
  id: FactId
  section: string
  claim: string
  value: string
  unit: string
  state: string
  year: number | null
  source_title: string
  source_url: string
  publisher: string
  source_type: string
  accessed: string
  confidence: 'high' | 'medium' | 'low'
  notes: string
  sid: string
  opened: boolean
  is_estimate?: boolean
  trust_tier: Tier
}

export interface Source {
  sid: string
  url: string
  title: string
  publisher: string
  type: string
  domain: string
  trust_tier: Tier
  trust_reason: string
  trust_condition?: string
  facts: FactId[]
}

export type PenaltySeverity = 'disqualification' | 'criminal' | 'loss-of-benefit' | 'fine' | 'delay'

export interface Requirement extends Node {
  name: string
  category: string
  form: string | null
  due: string
  fee_inr: Money
  fee_text: string
  pro_cost_inr: Money
  pro_cost_text: string
  how: string[]
  penalty: { text: string; severity: PenaltySeverity } | null
  applies_to: 'party' | 'candidate' | 'office'
  states: StateCode[]
  verified: boolean
  status?: ReqStatus
  open_questions?: string[]
  notes: string[]
  unverified_notes: string[]
  updates: string[]
  is_estimate: boolean
  portal_url: string | null
  confidence: string
  method: string
  input_fact_ids: FactId[]
  phase: string // "phase:c-annual"
  authority: string
  authority_id: string
  legal_basis: string[]
  legal_basis_ids: string[]
  filed_by: string[] // role ids
}

export type CostKind = 'paid' | 'volunteer' | 'office-bearer' | 'outsourced'
export type HeadcountRule = { unit: string; per_unit: [number, number]; coverage: { lean: number; launch: number; election: number } }
export type ReqStatus = 'verified' | 'verified-open' | 'unverified'
export type RoleGroup = 'grp:leadership' | 'grp:state' | 'grp:field' | 'grp:backend'
export type PerStageRaw = { lean: string; launch: string; election: string }
export type PerStageMoney = { lean: Money; launch: Money; election: Money }

export interface RoleAI {
  note?: string | null // low-confidence caveat
  share_min: number // percent, 0-100
  share_max: number
  automate: string[]
  augment: string[]
  human: string[]
  tools: string[]
  basis: string
  is_estimate: boolean
  fact_ids: FactId[]
}

export interface Role extends Node {
  name: string
  team?: string // "team:front-end"
  team_label?: string
  cost_kind?: CostKind
  shared_cost_group?: string | null // one team figure copied onto several roles; count once per sum
  units_note?: string | null
  cost_note?: string | null
  headcount_rule?: HeadcountRule | null
  headcount_by_state?: PerState<PerStageRaw> | null
  headcount_basis?: string | null
  headcount_note?: string | null
  group: RoleGroup
  group_label: string
  reports_to: string | null
  responsibilities: string[]
  headcount: PerStageRaw | { raw: string } | null
  monthly_cost_inr: PerStageMoney | { raw: string } | null
  salary_band: string | null
  requirement_ids: string[]
  ai: RoleAI | null
}

export interface RoleNodeTree {
  role: Role
  children: RoleNodeTree[]
}

export interface Phase extends Node {
  name: string
  kind: 'growth' | 'compliance'
  order: number
  goal: string
  // growth phases only (null on compliance phases)
  time: string | null
  money: string | null
  elected: PerState<string> | null
  seats_needed?: PerState<number>
  seats_alt?: string
  money_range?: string
  time_range?: string
}

export interface Threshold extends Node {
  rule: string
  value: PerState<number | string>
  unit: string
  unlocks: string[] // phase ids
  applies_to: string[] // body ids
  law_ids: string[]
  caveat: string | null
}

export interface Body extends Node {
  seats: PerState<number>
  majority: PerState<number>
  party_symbol: boolean
  note: string
}

export interface CaseStudy extends Node {
  party: string
  state: string
  founded: string
  first_election: string
  results: string[]
  outcome: 'power' | 'junior-ally' | 'merged' | 'zero-seats' | 'ongoing'
  outcome_text: string
  time_to_power_months: number | null
  takeaways: string[]
  timeline: { year: number; event: string }[]
  lessons: string[] // lesson ids
}

export interface Lesson extends Node {
  statement: string
  evidence: string
  implication: string
  theme: 'money' | 'leadership' | 'alliance' | 'entry' | 'digital' | 'organisation'
  case_ids: string[]
}

export interface Cost extends Node {
  phase: string
  min_inr: number
  max_inr: number
  is_estimate: boolean
  basis: string
  method: string
  input_fact_ids: FactId[]
}

export interface Risk extends Node {
  description: string
  law_ids: string[]
  laws: string[]
  penalty: { text: string; severity: PenaltySeverity }
}
