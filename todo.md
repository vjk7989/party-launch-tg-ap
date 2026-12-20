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
- Interactive 3D website from dossier/data.json [ ]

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
