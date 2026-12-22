# Architecture / decision record (append-only)

## ADR-001 — Research tooling (2026-12-20)
- **Decision:** Use agent-reach `web search` (Exa) + `web read` (Jina) and the built-in WebSearch/WebFetch as primary research tools. Firecrawl CLI 1.32.0 + firecrawl-py 4.63.0 installed but unauthenticated.
- **Why:** Firecrawl cloud needs the user's own login/API key (`firecrawl login --browser`) — account actions are the user's; self-hosting needs Docker daemon (not running). agent-reach `reddit` channel needs an OpenCLI browser extension the user must add; the user's Chrome (Claude in Chrome) was not connected; the built-in browser is not permitted to open reddit.com.
- **Consequence:** Reddit/X sentiment comes only via search-engine-indexed snippets and is labelled `social` / low confidence.

## ADR-002 — Orchestration (2026-12-20)
- **Decision:** Opus main thread orchestrates; Fable writes the research plan/outline; a Workflow fans out Sonnet research agents (one per workstream) each writing structured JSON facts + markdown, followed by a Sonnet verifier per workstream; Opus synthesises.
- **Why:** User explicitly asked for a custom multi-agent workflow with Sonnet/Haiku fetchers, Opus orchestrator, Fable for big decisions.

## ADR-003 — "Bribe" content (2026-12-20)
- **Decision:** Illegal spending is covered only as documented reality (ECI seizures, research/press estimates of cash-for-votes, legal penalties) in a "Risk & compliance" chapter; no operational guidance.
- **Why:** Factual reporting is useful to the client; operational advice on bribing voters would facilitate a crime (RP Act s.123, BNS s.170–171).

## ADR-005 — Knowledge graph as single source of truth (2026-12-20, supersedes ADR-004's source)
- **Decision:** kg/graph.json (schema kg/SCHEMA.md) is the single source of truth; research → trust debate → graph → exports → site/dossier/PDF. Sources carry trust tiers A/B/C/X decided by an advocate-vs-skeptic agent debate judged by Opus.
- **Why:** User asked for a detailed knowledge graph first, documented so future PDFs in other templates come from it, with every item traceable to a vetted source.

## ADR-006 — Website stack and hosting (2026-12-20)
- **Decision:** Vite + React + TS + Tailwind + shadcn/ui, single-file build (vite-plugin-singlefile) so it also works as a claude.ai artifact; public GitHub repo under vjk7989, hosted on Vercel (CLI logged in).
- **Why:** User asked for shadcn, bento grids, public repo + Vercel.

## ADR-004 — Single source for PDF and site (2026-12-20)
- **Decision:** dossier.md + data.json are the source of truth; scripts/build.py renders one self-contained index.html (artifact) and prints the PDF from it with headless Chrome.
- **Why:** PDF and interactive page can never drift; the later 3D website reuses data.json.

## ADR-007 — Hosting via Vercel CLI from repo root (2026-12-20)
Decision: deploy with `vercel deploy --prod` from the repo root; vercel.json runs `cd site && npm ci && npm run build` (prebuild syncs kg/exports) and serves site/dist. .vercelignore drops research/_pdf and screenshots.
Why: the site build needs kg/exports outside site/, so the project root must be the repo root. The CLI is logged in; no Git integration needed yet.

## ADR-008 — Hosting moves to GitHub Pages (2026-12-20)
Decision: supersedes ADR-007. Host on GitHub Pages via .github/workflows/pages.yml (push to main → npm ci, npm test, npm run build in site/ → deploy site/dist). vercel.json and .vercelignore removed.
Why: user asked for GitHub Pages instead of Vercel. The single-file build with base './' works under the /party-launch-tg-ap/ subpath unchanged; kg/exports is committed, so CI can run the prebuild sync.

## ADR-009 — Teams as first-class KG nodes; AI-share corrections (2026-12-20)
Decision: add 8 Team nodes (front-end/public-facing, back-end/operations, technical, marketing & comms, sales & growth, analysis & research, legal, finance) and a `team` on every role; add 19 sourced staff roles from WS15 (tech lead, app developer, CRM admin, data engineer, cybersecurity, devops, brand, digital ads, creator outreach, fact-check, membership drive, alliances, policy research, opposition research, GIS, sentiment, office manager, HR/people ops, candidate coordinator); web-dev and ux-designer report to tech-lead. Correct three AI shares using Microsoft Research occupation-level applicability scores: fundraising 10–25, accountant 40–60, IT-cell 25–45. Leave video-editor, graphic-designer and strategist unchanged with a note (text-chat dataset under-measures image/video generation).
Why: user asked for a team-by-team chart (front end, back end, technical, marketing, sales, analysis) with responsibilities and AI share. Unsourced salaries stay null and show as "not sourced" rather than being invented.

## ADR-010 — Source repair policy (2026-12-20)
Decision: kg/check_links.py checks every source; kg/curated/source-fixes.json corrects URLs, adds Wayback archive links, and drops sources that can't be verified. A fact whose source is dropped is re-sourced (research fact with `replaces`) or removed. A corrected URL equal to an existing source merges into it. link_status and archive_url are exported and shown on the site.
Why: user asked for sources "added perfectly, completely, in a verified way".

## ADR-011 — Staffing by state, cost kinds and requirement status (2026-12-20)
Decision: every role carries `cost_kind` (paid / volunteer / office-bearer / outsourced); unpaid roles show their kind instead of "not sourced". Field roles get a `headcount_rule` (unit × per-unit × stage coverage: lean 0, launch 1/3, election 1) computed per state from kg/curated/units.json; a rule whose unit count is missing for either state is computed for neither, so TG and AP totals stay comparable (household leaders are excluded for this reason). Requirements get `status`: verified (opened tier-A/B own fact, no open notes), verified-open (A/B fact but open notes, listed as open_questions), unverified. A note is closed only via `resolved_by` naming a live fact, which is then attached.
Why: the site showed "1 person" for the front-end team and "Not sourced" for unpaid posts; a plain verified flag either hid open questions or ignored new primary sources.

## ADR-012 — Operational budget with a 65% planning buffer (2026-12-20)
Context: the client asked for the total amount up front and rejected framing it as "the cost of a first election", since real parties spend thousands of crores.
Decision: kg/curated/budget.json defines an operational budget (register, run two years, first Assembly campaign; lawful, declared spending) built line by line from sourced facts. Every line, of_which item and total is exported as `base` (sourced) and buffered (base x 1.65, `planning_uplift` 0.65, set by the client). Floor raising and of_which checks run on base. Context figures (cost to win power, reported real spend, party spend and income benchmarks) are never buffered and never added to the total. Legal limits are facts and stay unbuffered.
Consequences: the site and deck lead with buffered figures and show the sourced base beside them; the buffered candidate line exceeds the Rs 40 lakh legal cap per seat and is labelled as party-side support.

## ADR-013 — Light-only bright-blue dossier with KG-generated SVG diagrams (2026-12-21)
Context: the client asked for a light theme (white background, bright blue text and diagrams) and drawn diagrams to explain the dossier.
Decision: the dossier template is light only (dark rules removed), with accent #0B5CFF, navy text #0A2463, Space Grotesk headings and Inter body, plus a blue print cover. Six diagrams are pure functions in scripts/diagrams_a.py and diagrams_b.py that return `<figure class="dgm">` SVG from kg/exports. Fact ids appear only in the figcaption, where they become chips. build.py asserts that no chip sits inside an svg and that there are exactly 6 figures. The budget bar uses `widths()` at module level: a 2.5% floor with iterative rescaling, and equal widths when the floor cannot hold.
Consequences: renaming a dossier.md h3 used as an anchor breaks the build on purpose. Client proposal decks (Pavii, Buckleson chit funds) live in proposals/, which is excluded through .git/info/exclude so they never reach the public party repo.

## ADR-014 — Hide the planning-buffer wording; figures unchanged (2026-12-21)
**Context:** The client does not want a "65% planning buffer" shown. **Decision:** Every shown figure stays at the buffered value (budget.json `by`, ×1.65). Site, dossier and pitch deck drop the buffer labels, the sourced-base toggles and columns, and the per-line base numbers. One footnote stays: "Figures include a contingency above the sourced estimates." The KG data (`uplift`, `base`, `totals_base`) is unchanged, so the trace to sources remains in the data. **Consequence:** Tests now assert that the buffer wording is absent and the footnote is present once. The UI rewrites "The buffered figure" in the candidates assumption at display time.

## ADR-015 — Keep the current site design; polish only (2026-12-22)
**Context:** A full redesign had started, then the client said the site already looks clean and only needs small improvements. **Decision:** The current look, content and figures stay. The redesign is parked on branch redesign/hallmark. Below md, long lists render a first batch (6; lessons 3 per theme) through components/Batch.tsx: extra items stay in the DOM and are hidden by CSS, so search, filters and deep links still reach them. The sources list is paginated, so its button counts the current page only. **Consequence:** New long lists should reuse Batch. Bar labels are short names (Running, Campaign, Candidates); a longer label needs a wider minimum slice.
