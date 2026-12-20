# Site spec: "Starting a party in Telangana & Andhra Pradesh"

Design spec only. Stack fixed: Vite + React + TS + Tailwind + shadcn/ui + lucide. Output: one static self-contained page (`vite-plugin-singlefile`; all JSON imported, no runtime fetch, no remote images; Google Fonts only). Data comes only from knowledge-graph exports (`kg/graph.json` → `site/src/data/`), never from `research/*.json`.

## 1. Information architecture

One long page, plain `#hash` sections, sticky nav with scroll-spy. No router. A global **state toggle (TG | AP)** in the nav drives every state-dependent number.

| # | Hash | Purpose | Primary visual |
|---|---|---|---|
| 0 | `#top` | The answer in one screen | Headline + `HeroSlot` (3D drop-in; default `SeatField`) + `PhaseLadder` |
| 1 | `#overview` | Five phases, three post-2024 changes | Bento of 6 `StatTile`s + 3 "what changed" cards |
| 2 | `#register` | Sec 29A registration | Numbered stepper + checklist card |
| 3 | `#recognition` | Symbol and state-party thresholds | Four "any one of" route cards |
| 4 | `#compliance` | Every form, mandate, cost, how to get it | Cost roll-up bento + phase rail + `ComplianceCard` grid |
| 5 | `#seats` | Wards, MLAs, MPs needed | `SeatField` hemicycle with threshold arcs |
| 6 | `#organisation` | Who does what; AI share | `OrgTree`, full width |
| 7 | `#costs` | Cost model by phase | Log-scale range bars + benchmark table |
| 8 | `#cases` | Nine comparable launches | `CaseStudyCard` bento + years-to-power strip |
| 9 | `#lessons` | Research lessons: the lean way to build a party | `LessonCard` bento grouped by theme, each with trust badge |
| 10 | `#risk` | Illegal spending: documented record and law | Law/penalty table; "reported/allegation" labels |
| 11 | `#sentiment` | Public sentiment signals | Quote cards with confidence badges |
| 12 | `#sources` | Register of all sources and facts | `SourceRegister` |

Deep links, handled by one `useHashTarget` hook: `#fact-WS1-010` opens that fact's source sheet; `#role-<slug>` and `#req-<slug>` focus a tree node / compliance card. KG ids are prefixed (`role:president`, `req:form-24a`); the hash slug is the id with `:` replaced by `-`.

## 2. Visual system

Keep the identity (paper white, ink black, indelible-ink violet); evolve it with rounded bento cards and a soft violet tint.

**Tokens** (HSL triplets in `index.css`, mapped to shadcn vars):

| shadcn var | Light | Dark |
|---|---|---|
| `--background` | `0 0% 100%` | `258 30% 6%` |
| `--foreground` | `258 25% 8%` | `0 0% 96%` |
| `--card` / `--popover` | `0 0% 100%` | `258 24% 10%` |
| `--muted` / `--secondary` | `258 20% 96%` | `258 18% 15%` |
| `--muted-foreground` | `258 8% 40%` | `258 10% 68%` |
| `--primary` (#4b2a91) | `259 55% 37%` | `259 80% 74%` |
| `--primary-foreground` | `0 0% 100%` | `258 30% 8%` |
| `--accent` | `259 60% 95%` | `259 35% 20%` |
| `--border` / `--input` | `258 15% 89%` | `258 15% 20%` |
| `--ring` | `259 55% 37%` | `259 80% 74%` |
| `--destructive` (penalty) | `4 70% 45%` | `4 75% 65%` |

Extra: `--warn 35 90% 42%` (estimate/reported, tier C), `--ok 158 60% 30%` (tier A), `--ap 190 70% 32%` (AP; TG uses primary). AI heat ramp `--ai-1..5`: primary at 12/28/48/70/100% opacity. Dark mode via `.dark`; default follows `prefers-color-scheme`.

**Type:** Archivo 400/500/600/800; JetBrains Mono for fact ids. Scale (px/leading): display 56/60 (mobile 36/40) weight 800; h2 32/38; h3 20/28; body 16/26; small 14/20; micro 12/16. `tabular-nums` on numbers; text max 68ch.

**Radius:** `--radius: 1rem`. Cards `rounded-2xl` (16px); hero and feature tiles `rounded-3xl` (24px); buttons/inputs `rounded-xl` (12px); chips `rounded-full`.

**Spacing:** 4px base; sections `py-16 md:py-24`; container `max-w-7xl px-4 md:px-8`; cards `p-5 md:p-6`; grids `gap-4`.

**Shadows:** card `0 1px 2px rgb(20 10 50/.05), 0 8px 24px -12px rgb(20 10 50/.12)`; hover `0 16px 40px -16px rgb(75 42 145/.28)`. Dark: 1px border, no shadow.

**Bento:** `BentoGrid` is a 12-col grid, `auto-rows-[minmax(140px,auto)]`. Named sizes only:

| size | base | sm | md | lg |
|---|---|---|---|---|
| `sm` | 12 | 6 | 4 | 3 |
| `md` | 12 | 6 | 4 | 4 |
| `lg` | 12 | 12 | 8 | 6 |
| `wide` | 12 | 12 | 12 | 8 |
| `full` | 12 | 12 | 12 | 12 |

`tall` = `row-span-2` from md. At most one violet feature tile per grid. No tile without a sourced fact.

**Motion:** 150ms hover, 250ms open/close, ease-out; sections fade up 12px once. Count-up on StatTiles only. `prefers-reduced-motion: reduce`: no transforms, count-up or smooth scroll; the 3D slot shows its static fallback.

## 3. Components

**shadcn primitives:** card, tabs, hover-card, popover, tooltip, dialog, sheet, badge, button, table, accordion, collapsible, progress, toggle-group, switch, input, select, scroll-area, separator, command.

Shared rule: every hover has click/tap and focus equivalents; real `button`/`a` elements; visible 2px ring; touch targets 44px or more; meaning never by colour alone.

| Component | Props | Behaviour and accessibility |
|---|---|---|
| `Nav` | `sections` | Sticky, blurred; scroll-spy sets `aria-current`; state toggle; theme switch; `Ctrl/Cmd+K` `command` search over sections, roles, requirements, facts. Mobile: sheet. Skip link first. |
| `SectionHeader` | `id, eyebrow, title, lede` | `h2` plus copy-link button. |
| `FactChip` | `ids: string \| string[]` (accepts ranges `WS1-049..051`) | Mono pill `WS1-010`; several collapse to `WS1-049 +2`. Hover/focus previews, click/tap/Enter pins `SourcePopover`. `aria-label="Source for: <claim>"`. Unknown id fails the build. |
| `SourcePopover` | `fact` | Popover on desktop, bottom sheet under 640px. Claim, value+unit, `ConfidenceBadge`, **`TrustBadge` with the full `trust_reason` sentence**, source type, publisher, year, accessed date, notes, external link (`rel=noopener`), "Open in register". Esc closes and returns focus. |
| `TrustBadge` | `tier: 'A'\|'B'\|'C', reason?, compact?` | Pill "A · official, legal or peer-reviewed", "B · major outlet or think tank", "C · reported / signal only" (definitions from `kg/SCHEMA.md`; tier X never ships). Letter plus icon plus colour. Compact form shows the reason in a tooltip (focusable). |
| `ConfidenceBadge` | `level, kind?` | `estimate` / `reported` / `allegation` labels as text. |
| `StatTile` | `label, value, unit?, range?, factIds, size, tone?` | Big number, one-line context, FactChip bottom-right. |
| `BentoGrid`/`BentoTile` | `size, tall?, feature?` | Layout only. |
| `HeroSlot` | `children?, fallback` | Fixed box `aspect-[4/3]` at lg (min-h 420px), `aspect-square` mobile, `rounded-3xl overflow-hidden`, `data-slot="hero-3d"`. Renders lazy `children` in an error boundary, else `fallback`. `aria-hidden`; the ladder is the text equivalent. |
| `PhaseLadder` | `phases, state` | Ordered list of 5 rungs: goal, elected people needed, money range, time, FactChips. Selecting a rung highlights seats in `SeatField`. Arrow keys move. |
| `SeatField` | `total, thresholds, highlight?` | SVG hemicycle (119 TG / 175 AP) with arcs for recognition, 10% LoP, majority. `role="img"` with summary; hidden table mirrors data. |
| `CaseStudyCard` | `case` | Outcome badge (power / junior ally / merged / zero seats), years bar, 3 takeaways, FactChips; dialog with timeline. |
| `LessonCard` | `lesson` | Lesson statement, "what it means for a lean launch" line (implication), evidence line (authors, year), `TrustBadge` of its best source, FactChips. Filter by minimum tier; tier-C-only lessons are labelled "reported". |
| `SourceRegister` | `facts, sources` | Search (claim, title, publisher, id); filters: section, source type, confidence, **trust tier**. Table, 25 rows per page; each row shows `TrustBadge` and reason, expands to its facts. Tier counts shown as a summary strip. Result count is `aria-live`. |

## 4. OrgTree

**Structure** (about 45 roles, from `roles.json` via `reports_to`):

- **President / Founder**
  - **Leadership:** General Secretary, Treasurer, Political Affairs Committee, Spokespersons, Disciplinary committee.
  - **State organisation and wings:** State committee; wings as a leaf cluster (Youth, Women, Students, SC, ST, BC, Minority, Kisan, Labour, NRI, Legal cell, IT/social-media cell, Professionals).
  - **Field hierarchy (chain):** Parliamentary in-charge → Assembly in-charge → Mandal/division president → Village/ward president → Cluster/unit in-charge → Booth president (+ BLA-2, polling agent, counting agent) → Household leader. Headcount badge per state.
  - **Backend / war room (parallel branch):** dashed connector, tinted panel, caption "Professional staff: report to Campaign Manager → President". Campaign manager → Web/app, Social media, Content/video/design, Data analytics, Survey and field, Call centre/IVR, PR and media, Legal (staff), CA/accounts, Volunteer management.

**Layout, no tree library.** Desktop (lg+): nested `ul` as flex; connectors are CSS borders on pseudo-elements, so it reflows. Four branches side by side under the root; field hierarchy is a vertical chain; wings a wrapped cluster. Selecting a node opens a **sticky right `RolePanel` (380px)**. Below lg: collapsible indented tree (16px per level, guide lines); `RolePanel` becomes a bottom sheet.

**RoleNode:** `rounded-2xl`, 200×72px; icon, role name (600), tier label, headcount badge, AI pill ("AI 35–50%"); 3px branch-colour left edge.

**Interaction:** hover/focus shows a `hover-card` preview (name, first 3 responsibilities, AI range). Click/tap/Enter pins the `RolePanel`. `role="tree"`/`treeitem`, `aria-expanded`, `aria-level`; Up/Down move, Left/Right collapse/expand, Home/End, Esc clears.

**RolePanel:** name, reports-to breadcrumb, headcount, salary band with FactChip; then `tabs`:
- **Responsibilities:** duties list; statutory duties carry a "legal" badge linking to `#req-<id>`.
- **AI share:** `AIShareMeter`, then three columns (Automate: bot icon; Augment: sparkles; Human-only: user), a Tools chip row, FactChips.

**AIShareMeter** (`min, max`): 0–100% track with a filled band from min to max and a midpoint tick; label "35–50% of task time". Always shows an "estimate" badge and the line "Share of tasks, not jobs; a person still signs and answers for the work." `role="meter"`, `aria-valuetext="35 to 50 percent"`.

**Toolbar:** search (filters, auto-expands); branch toggle-group (All / Leadership / Wings / Field / Backend); **"AI heat" switch** filling nodes with `--ai-1..5` by midpoint in 20-point bins. **Legend:** branch colours, solid vs dashed connector, heat ramp with numeric bins, meaning of "estimate".

## 5. Compliance section

**`CostRollup` bento (top):** three computed `StatTile`s: **Formation year**, **Non-election year**, **Election year**. Each = low–high sum of `fee` + `pro_cost` over requirements whose phase maps to that year (formation → formation; annual → all three; election, polling-day → election year; local-bodies shown as its own subtotal). Each shows item count, an "estimate" badge and a "see items" button that applies the filter. A fourth tile lists the three heaviest penalties.

**Views** (`tabs`):
1. **By phase (default):** rail with five stops: Formation → Every year → Election time → Polling day → Local bodies, each with count and subtotal; selecting one filters the grid. Mobile: scrollable segmented control.
2. **By authority:** accordion groups (ECI, CEO, DEO/RO, Income-tax, State Election Commission, Police/district administration, Banks/other) with subtotals.
3. **Table:** dense `ComplianceTable`, sortable by due date, fee, authority.

**Filters:** category (Formation, Party finance, Office & staff, Election campaign, Candidate, Polling & counting, Local body), applies-to (party / candidate / office), state, "has penalty" switch, text search. Sticky summary bar: "n items · fees Rs X · professional cost Rs Y–Z".

**`ComplianceCard`:** form number and name, category and phase badges, authority, legal basis, who files (link to `#role-<id>`), due date or trigger, statutory fee, professional cost range, FactChips. Two expanders (`aria-expanded`):
- **How to get it:** numbered steps, where to file, typical time.
- **Penalty callout:** destructive-tinted block with icon, text ("3-year disqualification, s.10A") and severity badge.

## 6. Data files (`site/src/data/`)

All files are exports generated from `kg/graph.json`; `kg/SCHEMA.md` is authoritative: where an export's field name differs from the types below (for example `fee_inr` for `fee`), the scaffold adapts `types.ts` and `lib/data.ts` only, and components stay unchanged. A `check-data` script fails the build on any dangling id.

```ts
type FactId = string;                       // /^WS\d+-\d+v?$/
type Money = { min: number; max: number; note?: string } | null;   // rupees
interface Fact { id: FactId; section: string; claim: string; value: string; unit: string;
  state: string; year: number|null; sid: string; confidence: 'high'|'medium'|'low';
  source_type: 'official'|'legal'|'research'|'news'|'social'; notes?: string; accessed: string }
// Any item supported only by tier-C sources renders a "reported" badge (KG rule 4).
interface Source { sid: string; url: string; title: string; publisher: string; type: string;
  domain: string; trust_tier: 'A'|'B'|'C'; trust_reason: string; facts: FactId[] }
interface Requirement { id: string; name: string; form?: string; category: string;
  phase: 'formation'|'annual'|'election'|'polling-day'|'local-bodies'; authority: string;
  legal_basis: string; filed_by?: string /* role id */; states: string[]; due: string;
  applies_to: 'party'|'candidate'|'office'; fee: Money; pro_cost: Money; how: string[]; portal_url?: string;
  penalty?: { text: string; severity: 'low'|'medium'|'high'|'disqualifying' }; fact_ids: FactId[] }
interface Role { id: string; name: string; group: 'leadership'|'wings'|'field'|'backend';
  reports_to: string|null; responsibilities: string[]; requirement_ids?: string[];
  headcount?: Record<string,string>; salary_band?: string; fact_ids: FactId[];
  ai?: { share_min: number; share_max: number; automate: string[]; augment: string[];
         human: string[]; tools: string[]; fact_ids: FactId[] } }
interface Phase { id: string; order: number; name: string; goal: string; time: string;
  money: string; elected: Record<'TG'|'AP',string>; fact_ids: FactId[] }
interface Threshold { id: string; label: string; state: 'TG'|'AP'; house_total: number;
  seats: number; rule: string; fact_ids: FactId[] }
interface CaseStudy { id: string; party: string; state: string; founded: number;
  outcome: 'power'|'junior-ally'|'merged'|'zero-seats'|'ongoing'; years: number|null;
  takeaways: string[]; timeline: { year: number; event: string }[]; fact_ids: FactId[] }
interface Lesson { id: string; statement: string; evidence: string; implication: string;
  fact_ids: FactId[] }
```

Files: `facts.json`, `sources.json`, `requirements.json`, `roles.json`, `phases.json`, `thresholds.json`, `cases.json`, `lessons.json`, plus `types.ts`. **Linking:** every `fact_ids` entry → `Fact` → `Fact.sid` → `Source` (with trust tier). `lib/data.ts` exposes `getFact`, `getSource`, `expandIds("WS1-049..051")`, `getRole`, `roleChildren`, `getRequirement`, `factsBySection`. Components never import JSON directly.

## 7. Work split

**Scaffold first (lead):** project init with all primitives; tokens and dark mode; `App.tsx` importing every section as a stub (developers never edit it); `Nav`, `SectionHeader`, `BentoGrid`, `StatTile`, `FactChip`, `SourcePopover`, `TrustBadge`, `ConfidenceBadge`, `HeroSlot`; `src/data/*` with types, loader, `check-data`; `useHashTarget`, `useAppState`; singlefile build. Developers only replace their own files.

| Task | Files (exclusive) | Acceptance criteria |
|---|---|---|
| **A. Hero, overview, seats** | `sections/Hero.tsx`, `sections/Overview.tsx`, `sections/Seats.tsx`, `components/PhaseLadder.tsx`, `components/SeatField.tsx` | `HeroSlot` shows SeatField fallback; state toggle switches 119/175 and thresholds (4/5, 12/18, 60/88) from `thresholds.json`; rung selection highlights seats; keyboard operable; every figure has a FactChip; clean at 375/768/1280. |
| **B. Compliance** | `sections/Compliance.tsx`, `components/ComplianceCard.tsx`, `components/ComplianceTable.tsx`, `components/CostRollup.tsx`, `lib/compliance.ts` | Three views; filters combine; roll-up equals the sum of filtered items (unit-tested); each card shows authority, legal basis, due, fee, pro cost, how-to, penalty; `#req-<id>` focuses a card; survives empty or partial data. |
| **C. Organisation and AI** | `sections/Organisation.tsx`, `components/OrgTree.tsx`, `components/RoleNode.tsx`, `components/RolePanel.tsx`, `components/AIShareMeter.tsx` | All roles in four branches, backend drawn as a parallel dashed branch; hover preview plus click/tap/Enter pin; Responsibilities and AI share tabs; heat switch and legend; full tree keyboard nav; mobile collapsible tree and bottom sheet; role without `ai` shows "No estimate yet". |
| **D. Process, money, cases, lessons, sources** | `sections/Process.tsx` (register, recognition), `sections/Money.tsx` (costs, risk), `sections/Evidence.tsx` (cases, lessons, sentiment; holds `LessonCard`), `components/CaseStudyCard.tsx`, `components/SourceRegister.tsx` | Every fact reachable from the register; search and four filters work and announce counts; every source row and lesson shows tier and reason; `#fact-<id>` opens the right source; cost bars on a labelled log scale; risk content labelled reported/allegation; dialogs trap and restore focus. |

**Done for all:** `npm run build` gives one `dist/index.html` with no requests except Google Fonts; zero dangling ids; no serious axe violations; AA contrast in both themes; reduced motion honoured.
