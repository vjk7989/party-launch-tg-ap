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
| Team | `team:` | label, description (front-end, back-end, technical, marketing, sales-growth, analysis, legal, finance); `fact_ids` required. Defined in `teams` of `kg/curated/roles.json` |
| Role | `role:` | group, team (`team:` id), team_label, reports_to (role id), responsibilities[], headcount{lean,launch,election}, monthly_cost_inr, ai{share_min,share_max,automate[],augment[],human[],tools[]} |
| CostItem | `cost:` | phase, min_inr, max_inr, basis, is_estimate |
| Party (case study) | `party:` | founded, first_election, results[], outcome, time_to_power_months |
| Lesson | `lesson:` | statement, evidence (authors/years), implication |
| Risk | `risk:` | description, law ids, penalty |
| Fact | `fact:WSn-nnn` | the research fact object, verbatim |
| Source | `src:Snnn` | url, title, publisher, domain, type, trust_tier, trust_reason |

## Edge types (`{from, to, type}`)
`IN_PHASE` (Requirement/CostItem→Phase) · `FILED_WITH` (Requirement→Authority) · `BASED_ON` (Requirement/Threshold/Risk→LegalProvision) · `REPORTS_TO` (Role→Role) · `MEMBER_OF` (Role→RoleGroup) · `IN_TEAM` (Role→Team, exactly one per role) · `RESPONSIBLE_FOR` (Role→Requirement) · `UNLOCKS` (Threshold→Phase) · `APPLIES_TO` (Threshold→Body) · `ILLUSTRATES` (Party→Lesson) · `SUPPORTED_BY` (any node→Fact) · `CITES` (Fact→Source)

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

## Fact replacement, source fixes, link status (2026-12-20)
- **`replaces`** (research fact field, single id, e.g. `"replaces": "WS11-026"`): same effect as `supersedes`. The old fact is dropped everywhere and every node that cited it is supported by the replacing fact instead.
- **`supports`** (any `research/ws*.json` fact, including ws13 and ws14): list of node ids the fact corroborates. It is added to that node's `fact_ids`.
- **`kg/curated/source-fixes.json`**: `{sid: {url, archive_url, note}, "_drop": [sids]}`. `url` (null = keep) corrects the source URL and the `source_url` of its facts; if the corrected URL already belongs to another source, the two merge into that one. `archive_url` is exported on the source. For a `_drop` sid: facts with `is_estimate` stay as URL-less estimates (tier C); other facts are dropped (reason `source <sid> dropped`). Estimate pseudo-sources (`(estimate, no URL)`) stay as the tier-C marker node but have `link_status: none`.
- **`link_status`** on each source in `kg/exports/sources.json`, as emitted: `ok | blocked | redirect | error | dead` from `kg/link-report.json` (`check_links.py`; its `redirect-changed-domain` is exported as `redirect`) or `none` (no URL: estimate pseudo-source). `unchecked` (not in the link report) and `fixed` (URL corrected, report row is for a different URL) appear only transiently, until `check_links.py` is re-run. **`archive_url`**: from source-fixes, else the link report's Wayback snapshot, else `""`.
- **Replacement chains.** `replaces`/`supersedes` are followed transitively (A -> B -> C resolves to C, cycle-safe) for every `fact_ids` list. A target id missing from the research facts is reported as a warning, not ignored. A replaced `LESSON:` fact keeps its `lesson:` node id; the node is rebuilt from the live replacement fact (statement, evidence) and cites it.
- **`kg/curated/overrides.json`** (`{node_id: {...}}`, applied after the merge): any other key sets that field on the node. Special keys: `fact_ids` adds support facts; `note` appends to `notes`; `legal_basis` replaces BASED_ON edges; `roles` (list of `role:` ids) adds RESPONSIBLE_FOR edges to the node; `kv` (only on `req:` ids) replaces the requirement's parsed WS9 fields (`category, authority, due, fee, pro_cost, how, penalty, basis`) before the node is built. A `req:` entry's `fact_ids` also count as support, so an ITEM requirement whose own facts were superseded by UNVERIFIED hardening facts is built when verified facts (e.g. WS14) are attached this way; the key is `req:` plus the slug of the ITEM name (first 50 chars).
- **Teams.** `kg/curated/roles.json` has `teams[]` (`id, label, description, fact_ids`) and every role carries `team`. Exports: `kg/exports/teams.json` (`id, label, description, fact_ids, role_ids, trust_floor`) and `team`/`team_label` on each role in `roles.json`. Roles may carry their own `headcount`, `monthly_cost_inr` (null stays null), `headcount_is_estimate/basis`, `cost_basis` and an `ai` block when no WS4/WS10 fact exists for them; `ai_override` (share_min/max, basis, fact_ids) revises a WS10 share with WS15 evidence and `ai_note` adds a caveat (`ai.note`). Research files that are not fact lists (proposals) must not match `research/ws*.json`.
- **Validation rule 6b:** every role has exactly one existing team; every team has at least one role and at least one fact.
- **Role cost and headcount completeness.** Every role has `cost_kind`: `paid | volunteer | office-bearer | outsourced` (volunteer = field cadre; office-bearer = unpaid elected or appointed party post; `cost_note` explains the choice). Volunteers and office-bearers keep `monthly_cost_inr: null` by design; a paid role with null cost is truly unsourced. Every role has one of: `headcount` (state-agnostic `{lean, launch, election}` strings, with `headcount_is_estimate` and `headcount_basis`; posts such as president = 1 are definitional, the rest say "planning assumption"), `headcount_rule`, or `headcount_note` (explains a null).
- **`headcount_rule`** `{unit, per_unit:[min,max], coverage:{lean,launch,election}}` with `unit` in `pc | ac | district | mandal | gram_panchayat | booth | household`. The builder multiplies per-state unit counts from `kg/curated/units.json` (`{unit: {label, TG:{n, fact_ids}, AP:{n, fact_ids}}}`; a state with no sourced count is `null`) by `coverage` (a share of units, an estimate: lean 0 = HQ only, launch 1/3, election 1, polling agents election only) and `per_unit`, rounds, and writes `headcount_by_state: {TG:{lean,launch,election}, AP:{...}}` as `"min-max"` strings (`null` for a state without a unit count). The unit facts become support facts of the role.
- **One WS4 fact, several roles.** A WS4 role-estimate fact that lists several roles (`Legal headcount ...; Rs ... . Accounts/CA headcount ...`) is split by sentence for `role:legal-counsel` and `role:compliance-ca`.
- **Validation rule 6c:** every role has a valid `cost_kind` and a `headcount`, `headcount_rule` or `headcount_note`.
- **Requirement verification.** `verified` = the requirement has at least one opened tier A/B fact among its own `fact_ids`. `status`: `verified` (A/B fact and no open notes), `verified-open` (A/B fact but `unverified_notes` remain) or `unverified` (no A/B fact). `open_questions` lists the still-open UNVERIFIED sub-claims (short text). An override entry on a `req:` id can close one with `"resolved_by": {"WS9-413": ["WS14-211"]}` (the live fact that answers it); only resolve notes a live fact actually answers.
- **Budget rollup (`kg/exports/budget.json`, built by `build_budget` from `kg/curated/budget.json`).** Model: plan to a first election (formation, years of building, first election). Shape: `{as_of, horizon_text, scenarios[{id,label,description}], states[TG,AP], unit:'INR', lines[], totals, trust_floor, checks[], context, gaps[], assumptions}`. Scenarios: `recognition` (30-60 Assembly seats) and `full-slate` (all Assembly and Lok Sabha seats of the state). Each line: `{id, label, description, formula_text, assumption, fact_ids, trust_floor, is_estimate, by:{scenario:{state:{min,max}}}, of_which[]}`. Lines: `setup` (cost:c-formation), `running` (cost:symbol x years), `campaign` (cost:recognition), `candidates` (legal cap x seats), `deposits` (seats x deposit), `election-compliance` (cost:c-election). `totals[scenario][state]` = sum of the lines' min and max. `of_which` items (`{id,label,formula_text,fact_ids,by,indicative,added:false}`) explain a line and are never added: ECI registration fee, staff payroll (distinct team figures counted once: roles with the same facts and the same range count once), annual compliance, the campaign split by ADR 2024 category shares (indicative, categories overlap), election-period staff surge. `trust_floor` is the weakest tier among a line's facts (overall: all lines). `checks[]` lists build warnings (of_which larger than its parent, full-slate candidate cap or deposits differing from WS2-017/018/019, benchmark numbers missing from their fact); empty means all passed. `context` (not added): `win_power` (cost:power), `reported_spend_per_candidate` warning, `benchmarks` (spent, income). `gaps` lists categories with no sourced figure. `kg/curated/budget.json` holds only multipliers, assumption texts, the campaign category numbers (with fact id, verified against the fact text) and benchmark numbers (each verified against its fact).
- **Shared team cost figures.** A WS4 role-estimate fact gives one cost figure for a whole team and several roles copy it (content-writer, graphic-designer, video-editor from WS4-046; data-analyst, war-room-lead from WS4-047; district-handler, social-media-manager from WS4-045; web-dev, ux-designer from WS4-044). Each such role has `cost_source` (the WS4 fact id, with `#Segment` where one fact holds several roles) and, when another role has the same source and identical ranges at every stage, `shared_cost_group` (= that source). Any sum of role costs, including the budget payroll, must count a `shared_cost_group` once.
- **Planning uplift (budget).** The budget is an *operational budget* (register, run the party for two years, run the first Assembly campaign; lawful, declared spending), not a prediction of real spend. `planning_uplift` in `kg/curated/budget.json` (0.65, a client-set buffer because real spending runs far above sourced figures) is applied to every line, every `of_which` and the totals: `by` holds the buffered values (sourced base x 1.65, rounded to whole rupees), `base` holds the sourced figures, `totals` is the sum of buffered lines, `totals_base` the sum of base lines, and `uplift {rate, assumption, applies_to}` is top level. Floor-raising and the of_which-vs-parent checks run on base values. `context` (win power, reported real spend, benchmarks) is not buffered. The buffered candidates figure exceeds the per-candidate legal cap and covers party-side support, not more declared candidate spending.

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
