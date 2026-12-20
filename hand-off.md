# Hand-off — Party dossier (TG + AP)

## State (2026-12-20, phase 1 "data" DONE)
- Research: research/ws1..ws8 (*.json facts + *.md narratives), verify-*.md, 00-plan.md (Fable).
- Merged data: dossier/data.json — 413 facts, 239 sources (33 official, 21 legal, 33 research, 128 news, 24 social/YouTube).
- Master text: dossier/dossier.md (12 chapters; every number cites a fact id).
- Outputs: dossier/index.html (single file, data inlined) and dossier/Party-Dossier-TG-AP.pdf (33 pages A4).
- Artifact: "Party launch dossier" https://claude.ai/artifact/TLsaAi5DDnGHzWzzEqwakT (slug d553e71d-eef3-4287-92b0-44faf5df75cc, version 1797751334-f6d6, private to owner).
- Tests: scripts/tests/test_dossier.py — 34 pass.

## Next (phase 2, waiting for user)
- User will supply UI/UX libraries for an interactive 3D website built on dossier/data.json.
- Optional: add Reddit/X sentiment (Reddit blocked for Claude in all browsers; X needs user's sign-in in Chrome; agent-reach reddit needs user to add OpenCLI extension; Exa was rate-limited).
- Optional: firecrawl needs `firecrawl login --browser` by user.
- Open data conflicts listed in dossier ch.12 and research/verify-*.md.

## Commands
- Rebuild everything: python -I scripts/build.py G:/kparty
- Tests: python -m pytest -q -p no:cacheprovider scripts/tests/test_dossier.py
- Republish: publish_files slug d553e71d-..., base_version from last publish, file dossier/index.html.

## Gotchas (site)
- Drive D: is full, so npm needs `npm_config_cache` set to a folder on C: (the scratchpad npmcache). G: has ~4.8 GB free.
- `npx shadcn` fails with EALLOWSCRIPTS. Use `./node_modules/.bin/shadcn add -y <c> </dev/null` from site/, then `grep -rn 'from "cn"' src` and fix the import to "@/lib/utils".
- The site build is single-file (vite-plugin-singlefile), and its data comes from kg/exports via site/scripts/sync-data.mjs.

## Gotchas
- Phase-ladder numbers in the hero are hard-coded in scripts/template.html (mirror ch.1 table).
- Bribery content = documented reality + law only (ADR-003).
- merge.py normalises URLs (http/www/trailing slash) when deduping sources.


## State 2026-12-20 (latest)
- Live: https://vjk7989.github.io/party-launch-tg-ap/ (GitHub Pages, public; the old Vercel project party-launch-tg-ap still exists but is no longer updated). Repo: https://github.com/vjk7989/party-launch-tg-ap (main).
- Redeploy: `git push` to main; .github/workflows/pages.yml runs site tests, builds and deploys to Pages (or run it by hand: `gh workflow run pages.yml`).
- In flight: corroboration workflow (research/ws13-corroboration-*.json, verify-ws13.md). Then: rebuild KG, run kg tests, fix stale requirement fields, rebuild site, redeploy.
- Site build gotcha: never build while build_kg.py is writing exports (check-data fails on half-written JSON).

## State 2026-12-20 (end of KG/site phase)
- All green: KG 79/79 (`python -I -m pytest kg/tests/test_kg.py -q -p no:cacheprovider`), site 130/130 (`cd site && npm test`), dossier 34/34 (`python -I -m pytest scripts/tests -q -p no:cacheprovider`).
- Live site redeployed; artifact https://claude.ai/artifact/TLsaAi5DDnGHzWzzEqwakT updated (version 1797755074-b67e); PDF dossier/Party-Dossier-TG-AP.pdf 63 pages, built by `python -I scripts/build.py` from kg/exports.
- Corrections live in kg/curated/overrides.json (each with fact_ids). New facts go in research/*.json; corroboration facts use `supports: [node ids]`.
- Open: 8 weak nodes (kg/weak-nodes.json); 2 requirements skipped (AP Shops & Establishments, domain/IT-rules) for lack of any opened source.
