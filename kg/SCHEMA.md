# Knowledge graph — single source of truth

All deliverables (dossier PDF, website, later templates) are **generated** from `kg/graph.json`. Nothing in a deliverable may state a fact that is not a node or edge here.

## Files
| File | What |
|---|---|
| `kg/graph.json` | `{version, generated, nodes:[...], edges:[...]}` — the graph |
| `kg/sources.json` | Source registry with trust tier and reasoning (output of the trust debate) |
| `kg/build_kg.py` | Builds graph.json from `research/ws*.json` + `kg/curated/*.json`, then validates |
| `kg/curated/*.json` | Hand-curated structure that is not a single fact: role tree, phase list, requirement ↔ phase links |
| `kg/exports/*.json` | Flat views for renderers (site, PDF): facts, sources, requirements, roles, phases, thresholds, cases, lessons |
| `kg/knowledge-base.md` | Human-readable rendering of the whole graph (generated) |
| `kg/validation-report.md` | Generated check results |

## Node types (`type` field; every node has `id`, `type`, `label`, `fact_ids[]`)
| Type | id prefix | Key fields |
|---|---|---|
| Phase | `phase:` | order, name, goal, seats_needed{TG,AP}, money_range, time_range |
| Requirement | `req:` | category (Formation · Party finance · Office & staff · Election campaign · Candidate · Polling & counting · Local body), form, due, fee_inr, pro_cost_inr, how[], penalty, applies_to (party/candidate/office) |
| Authority | `auth:` | name, level (national/state/district), portal_url |
| LegalProvision | `law:` | act, section, summary, in_force_from |
| Threshold | `thr:` | rule (Para 6A(iii) …), value{TG,AP}, unit |
| Body | `body:` | house/local body, seats{TG,AP}, majority, party_symbol (bool) |
| RoleGroup | `grp:` | Leadership · State org & wings · Field · Backend |
| Role | `role:` | group, reports_to (role id), responsibilities[], headcount{lean,launch,election}, monthly_cost_inr, ai{share_min,share_max,automate[],augment[],human[],tools[]} |
| CostItem | `cost:` | phase, min_inr, max_inr, basis, is_estimate |
| Party (case study) | `party:` | founded, first_election, results[], outcome, time_to_power_months |
| Lesson | `lesson:` | statement, evidence (authors/years), implication |
| Risk | `risk:` | description, law ids, penalty |
| Fact | `fact:WSn-nnn` | the research fact object, verbatim |
| Source | `src:Snnn` | url, title, publisher, domain, type, trust_tier, trust_reason |

## Edge types (`{from, to, type}`)
`IN_PHASE` (Requirement/CostItem→Phase) · `FILED_WITH` (Requirement→Authority) · `BASED_ON` (Requirement/Threshold/Risk→LegalProvision) · `REPORTS_TO` (Role→Role) · `MEMBER_OF` (Role→RoleGroup) · `RESPONSIBLE_FOR` (Role→Requirement) · `UNLOCKS` (Threshold→Phase) · `APPLIES_TO` (Threshold→Body) · `ILLUSTRATES` (Party→Lesson) · `SUPPORTED_BY` (any node→Fact) · `CITES` (Fact→Source)

## Settled details (2026-12-20, aligned with site-spec.md)
- **Requirement phase.** Each Requirement has `IN_PHASE` to exactly one of five compliance phases:
  - `phase:c-formation` (Formation)
  - `phase:c-annual` (Every year)
  - `phase:c-election` (Election time)
  - `phase:c-polling` (Polling and counting day)
  - `phase:c-local` (Local bodies)

  These are separate from the 5 party-growth phases: `phase:register`, `phase:symbol`, `phase:recognition`, `phase:opposition` and `phase:power`.
- **Penalty.** `penalty` is `{text, severity}`, where severity is one of `disqualification`, `criminal`, `loss-of-benefit`, `fine` or `delay`.
- **Lesson.** A Lesson has a `theme` field: `entry`, `money`, `organisation`, `digital`, `alliance` or `leadership`.
- **Field names.** The schema field names are authoritative: `fee_inr`, `pro_cost_inr`, `statement`, `evidence`, `implication`.
- **Exports are flat.** `requirements.json` copies edge targets onto each requirement as fields: `phase` (IN_PHASE), `authority` (FILED_WITH), `legal_basis[]` (BASED_ON) and `filed_by[]` (reverse RESPONSIBLE_FOR). `roles.json` copies `reports_to` and `group` onto each role. Every exported record keeps `fact_ids[]`, and each record's support level is `trust_floor`: the best tier among its supporting sources.

## Rules (enforced by validation)
1. Every non-Fact, non-Source node has ≥1 `SUPPORTED_BY` edge, unless `is_estimate:true` with `method` and `input_fact_ids`.
2. Every Fact has exactly one `CITES` edge to a Source.
3. Every Source has `trust_tier` ∈ A, B, C, X and a one-line `trust_reason`.
   - **A**: official, legal or peer-reviewed sources, university presses and established research organisations (ADR, CMS, PRS, Lokniti, TCPD).
   - **B**: major outlets with editorial standards, and established think tanks.
   - **C**: regional or smaller outlets, Wikipedia, aggregators, salary sites, Substack, newsletters and YouTube (attributed opinion or signal only).
   - **X**: excluded.
4. A node whose only support is tier C is shown as "reported" (or "sentiment" if social); it may not be the sole support for a legal requirement, fee, threshold or count.
5. No node relies on a tier X source.
6. Role tree: one root (`role:president`); no cycles; every Role has a group.
7. Ids are stable across rebuilds; renderers link by id.

## Pipeline
research/ws*.json → trust debate → kg/sources.json → build_kg.py (+ curated) → graph.json → validate → exports → site / dossier / PDF templates.
