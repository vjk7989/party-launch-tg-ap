"""Load kg/exports/facts.json + sources.json into dossier/data.json (the shape the template reads).
The KG already excludes superseded, tier X and refuted facts; nothing is re-filtered here."""
import json, sys
from collections import Counter
root = sys.argv[1]
ex = root + '/kg/exports/'
facts = json.load(open(ex + 'facts.json', encoding='utf-8'))
sources = json.load(open(ex + 'sources.json', encoding='utf-8'))
for x in facts:
    x['workstream'] = x['id'].split('-')[0]
order = {'official': 0, 'legal': 1, 'research': 2, 'news': 3, 'social': 4}
sources.sort(key=lambda s: (order.get(s['type'], 5), s['domain'], s['sid']))
json.dump({'generated': '2026-12-20', 'facts': facts, 'sources': sources},
          open(root + '/dossier/data.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(facts), 'facts', len(sources), 'sources', dict(Counter(s['trust_tier'] for s in sources)))
