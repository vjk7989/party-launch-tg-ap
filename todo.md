# todo — Political party dossier (Telangana + Andhra Pradesh)

## Phase 0 — Tools
- Check/install agent-reach (web search/read work; reddit needs user-added extension) [x]
- Install firecrawl CLI + Python SDK (installed; needs user login) [x]
- Use user's Chrome tab (Claude in Chrome) as fallback for Reddit/X [x] not connected; skipped

## Phase 1 — Plan
- Fable research plan + dossier outline -> research/00-plan.md [x]

## Phase 2 — Research (parallel Sonnet workflow)
- WS1-WS7 research -> research/ws*.json + .md (389 facts) [x]
- Source verification / cross-check pass (134 checked) [x]
- WS8 social sentiment: 24 YouTube signals; Reddit/X unreachable [x]

## Phase 3 — Synthesis
- Master dossier markdown (dossier/dossier.md) [x]
- data.json (all facts + sources) for future website [x]
- Curated source register (inside data.json + ch.12) [x]

## Phase 4 — Deliverables
- build.py -> index.html + PDF [x]
- Visual PDF (dossier/Party-Dossier-TG-AP.pdf, 33 pages) [x]
- Interactive artifact (claude-artifacts) [x]
- Test PDF + artifact: 34 tests pass [x]

## Phase 5 — Website (waiting on user's UI libraries)
- Interactive 3D website from dossier/data.json [x] superseded by the Phase 6 shadcn/bento site

## Phase 6 — Knowledge graph, website, hosting
- Trust debate: 113 domains tiered A/B/C/X (advocate/skeptic, Opus judge) [x]
- Compliance hardening: 33 items re-sourced from primary texts (ws9-hardening-a/b) [x]
- KG builder + 79 tests (78 pass; rule-4 waits on corroboration) [x]
- Corroboration of 61 weak nodes (ws13) + adversarial verify — 8 weak left [x]
- Fix stale requirement fields: Form 49A→94, Form A/B deadline, GST legal-basis text; Para 10B new-party caveat in hero [x]
- Site foundation + sections A–D (tsc clean, build ok) [x]
- Site tests (130, vitest) + browser check; overflow, org tree, notes, deep links, nav fixed [x]
- Public repo github.com/vjk7989/party-launch-tg-ap + Vercel https://party-launch-tg-ap.vercel.app [x]
- Move hosting to GitHub Pages https://vjk7989.github.io/party-launch-tg-ap/ (Actions deploy; tests run in CI) [x]
- Delete old Vercel project party-launch-tg-ap [x]
- Regenerate dossier/PDF (63 pp) + artifact from KG [x]
- Remaining weak nodes (8): AP professional tax, Noise Rules gazette, PAN form (403), ESI rates, police acts, loudspeaker, RP Act 33A/125A unopened [ ]

## Phase 7 — Finish the website (user request 2026-12-20)
- CI: Pages actions bumped to node24 releases (checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5) [x]
- Source weak nodes batch A (ESI, PAN form, Noise Rules, RP Act 33A/125A) -> research/ws14-weak-a.json [x]
- Source weak nodes batch B (police acts, TG/AP professional tax, loudspeaker, para 6A(iii) cause, AP Shops & Est., IT/DPDP rules) -> research/ws14-weak-b.json [x] weak nodes 0
- Link check of all 348 sources (kg/check_links.py): 314 ok, 14 bot-blocked, 4 dead, 13 error, 3 empty URL [x]
- Replacement/archive URLs for broken sources -> kg/curated/source-fixes.json [x] 3 facts re-sourced (ws14-resource), 3 dead sources dropped, 1 merged
- Team-based org chart (front end, back end, technical, marketing, sales/outreach, analysis, legal, finance): teams, new roles, AI share, sources -> research/ws15-teams*.json [x]
- KG builder: merge ws14, replaces chains, source fixes + archive links, link status, 2 new requirements, cost parser; kg/tests 198 pass [x]
- KG: teams from ws15 + new roles; cost_kind, state-aware headcount rules (units.json, WS16-001), accountant pay band, legal/CA split; requirement status + open questions, resolved_by checked; PT fee 0-2,500 [x] kg/tests 323
- UX audit of live site (3 widths) -> site/ux-audit-2026-12-20.md [x]
- Site: light + dark theme with toggle, design tokens (AA contrast), mobile nav, meta/OG, PDF download, method + footer, print, compliance/sources/money fixes; 306 tests [x]
- Site: Teams section (Teams bento + sheet, outline Hierarchy, RoleDetail, TG/AP-aware staffing/payroll, compliance status badges; focus-loop + malformed-hash fixes) [x] 425 tests
- Site: audit P0/P1 wave 1 + flaky deep-link test (timer leak in useHashTarget) [x]
- Site: audit P1-4/P1-5/P1-6 (org tree clipping, stray tiles, MCC/booth math/backend team/consultancy) [x]
- Regenerate PDF (68 pp, ch.13 by team, generated staffing tables, status badges, link stats) + artifact, deploy, verify live [x] commit 1c7bdc2
- KG: budget model export (budget.json): setup, running, campaign, candidates, deposits, election compliance; of_which, context, gaps; payroll dedup by shared_cost_group [x]
- KG: operational budget with 65% planning buffer (base + buffered, totals_base), context unbuffered [x] kg/tests 385
- Site: Operational budget answer at the top (total, where it goes, base toggle, detail dialogs, context, gaps) [x]
- Site: Expandable full-screen button on every chart/table block; DetailDialog on every tile, phase, threshold, MCC, route, case, lesson, source, requirement row [x] 551 tests
- Site: white-and-blue palette from the "Party brief" design system [x]
- Design system artifact "Party brief" (tokens, README, cover) [x]
- Pitch deck artifact, 14 slides, white-and-blue, operational budget with buffer [x]
- Dossier/PDF budget chapter (ch.2, generated from budget.json), chapters renumbered 1-16, PDF in white-and-blue; scripts/tests 113 [x] PDF 74 pp
- Open: AP household count (household leaders not counted), IT Act s.79 text, 5 verified-open requirements, Reddit/X sentiment, unsourced pay for 11 paid roles [ ]

## Phase 9 — Dossier polish, TG/AP pitch PDF, Pavii and chit-fund decks (user requests 2026-12-21)
- Dossier bar: minimum 2.5% slice width, distinct blues for small lines, note [x]
- Dossier light theme only: white, bright blue #0B5CFF, Space Grotesk + Inter, cover page [x]
- Dossier diagrams (6, SVG from KG): path to power, registration flow, recognition routes, budget flow, field structure, compliance timeline [x]
- Tests for bar widths, diagrams, light theme; gates; rebuild PDF; sync + deploy site [x] 169 scripts, 553 site, commits d79a6a6 + light-theme commit
- TG vs AP side-by-side pitch PDF (compare + full-slate slides, clickable sources per slide, sources slide), bright blue, download on site [x] 17 slides, 83 links
- Show the live site; update hand-off, ADR-013, dossier artifact [x] (deck artifact not refreshed; PDF is the deliverable)
- Site: light by default, bright-blue palette, "<1%" for tiny shares [x]
- Pavii design system from the Hyper-Gen investor deck (warm off-white, orange gradient, espresso cards) [x]
- Pavii proposal deck, max 12 slides, plain wording (ASD-STE100 style): private AI engine on the client's own server + blockchain-secured chat, calls, documents, knowledge graph; icons, flow diagrams; PDF [x]
- Chit fund research: ROSCA names by country, India Chit Funds Act 1982 (foreman commission, registration), how insider fraud happens, sourced [x]
- Buckleson tokenized chit fund deck, max 12 slides, same system in bright blue: franchise model, 1–2% platform fee, organiser commission by smart contract, fraud controls, flows; PDF [x]

## Phase 10 — Hide the planning-buffer wording (client decision 2026-12-21)
- Keep all figures at +65%; remove "65% planning buffer" labels, sourced-base toggles/columns; one footnote "Figures include a contingency above the sourced estimates" [x]
  - Site [x] · Dossier [x] · Pitch deck PDF + artifact [x] · tests, deploy [x]

## Phase 11 — Website redesign (parked 2026-12-22)
- Full redesign paused by the client ("site already looks clean"); work kept on local branch redesign/hallmark, not released [ ]

## Phase 12 — Website polish, same look (2026-12-22)
- First screen: gap closed, total on one line, short bar labels, one state switch, balanced cards, stacked cost list on phones [x]
- Phones: no sideways scroll from 320 px, long lists open in batches with "Show all" [x]
- Details: sentence-case labels, 3:1 field borders, exact transitions, themed selection and scrollbar [x]
- Tests (batch, ui-polish, budget-layout, nav-scroll), full gate, deploy [x] 644 site tests
