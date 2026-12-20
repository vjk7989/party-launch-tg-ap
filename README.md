# Starting a political party in Telangana and Andhra Pradesh

A sourced research package: what it takes to register, grow and run a new political party in Telangana (TG) and Andhra Pradesh (AP).

- `kg/`: the knowledge graph, the single source of truth. `kg/SCHEMA.md` documents it, `kg/knowledge-base.md` is the readable version, and `kg/exports/*.json` feed every output.
- `site/`: the interactive website (Vite + React + shadcn), built from `kg/exports`.
- `research/`: the raw fact files per workstream, plus verification reports.
- `dossier/`: the PDF dossier and its source markdown.

Every figure links to a fact, and every fact to a source with a trust tier (A official/peer-reviewed, B major outlet, C weaker, X excluded).
Content on bribery and vote-buying documents reported reality and the law only; it is not guidance.

## Build
```
python -I kg/build_kg.py                         # rebuild the graph
python -I -m pytest kg/tests/test_kg.py -q        # graph tests
cd site && npm ci && npm run build                # single-file site in site/dist
```

## Hosting

The site is on GitHub Pages: https://vjk7989.github.io/party-launch-tg-ap/
Every push to `main` runs `.github/workflows/pages.yml`, which runs the site tests, builds `site/` and deploys `site/dist`.
