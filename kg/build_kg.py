"""Build kg/graph.json (+ exports, knowledge-base.md, validation-report.md) from research/ws*.json and kg/curated/*.json.
Run: python -I kg/build_kg.py   (stdlib only). Exit 1 only on structural errors (dangling ids, duplicates, role-tree cycles)."""
import glob, hashlib, json, os, re, sys, datetime
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KG = os.path.join(ROOT, 'kg')
RANK = {'A': 3, 'B': 2, 'C': 1}
DEFAULT_TIER = {'official': 'A', 'legal': 'A', 'research': 'A', 'news': 'B', 'social': 'C'}
GROWTH_COST = {'WS5-041': 'phase:register', 'WS5-042': 'phase:symbol', 'WS5-043': 'phase:recognition', 'WS5-044': 'phase:power'}
COMPLIANCE_COST = {'WS9-199': 'phase:c-formation', 'WS9-200': 'phase:c-annual', 'WS9-201': 'phase:c-election'}
PHASE_OF = {'Formation': 'c-formation', 'Party finance': 'c-annual', 'Office & staff': 'c-annual', 'Election campaign': 'c-election',
            'Candidate': 'c-election', 'Polling & counting': 'c-polling', 'Local body': 'c-local'}
WS4_SEGMENT = {'role:legal-counsel': 'Legal', 'role:compliance-ca': 'Accounts/CA'}
WS4_ROLE = {'role:campaign-manager': '043', 'role:web-dev': '044', 'role:ux-designer': '044', 'role:social-media-manager': '045',
            'role:district-handler': '045', 'role:content-writer': '046', 'role:video-editor': '046', 'role:graphic-designer': '046',
            'role:data-analyst': '047', 'role:war-room-lead': '047', 'role:surveyor': '048', 'role:call-centre': '049',
            'role:pr-manager': '050', 'role:legal-counsel': '051', 'role:compliance-ca': '051', 'role:volunteer-coordinator': '052'}
THEMES = [('alliance', r'allian|coalition|ally|allies|pact'), ('digital', r'digital|social media|online|\bAI\b|data|whatsapp|internet'),
          ('money', r'fund|money|spend|financ|cost|donor|cash|expenditure|bond'), ('organisation', r'organi[sz]|cadre|booth|network|worker|structure|volunteer'),
          ('leadership', r'leader|charisma|personality|founder|celebrity|candidate')]
STOP = {'the', 'and', 'for', 'with', 'act', 'form', 'law', 'due', 'date', 'only', 'not', 'any', 'under', 'party', 'rules', 'rule'}
LAW_SKIP = re.compile(r'dossier|verify|flagged|to be confirmed|^see |general knowledge|optional|\bgap\b|not (re-?)?opened|redirect|later amendments|threshold|snippet|not recorded|not assumed|could be argued|'
                      r'apply at local police|not confirmed|word it|numbers per|helicopter|helipad|applicability|social media field|exemption conditions|may still observe|unconfirmed|is_estimate', re.I)
LAW_NAME = re.compile(r'\b(Acts?|Rules?|Orders?|Code|Articles?|Art\.|Sections?|judgment|directions?|guidelines?|instructions?|circulars?|MCC|Constitution|BNSS?|SC|PIF)\b|\bs\.\s?\d|\bsec\.?\s?\d|Para \d', re.I)
def is_law(piece): return len(piece) <= 140 and not LAW_SKIP.search(piece) and bool(LAW_NAME.search(piece))
OPENED_NO = re.compile(r'not opened|no page opened|page not opened|snippet|listing only|full text not read|video not watched|metadata only', re.I)
MULT = {'lakh': 1e5, 'crore': 1e7, 'k': 1e3, None: 1}


# ---------------------------------------------------------------- helpers
def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def norm(s): return re.sub(r'[^a-z0-9]', '', s.lower())
def num(s): return float(s.replace(',', ''))


def jload(p, default=None):
    if not os.path.exists(p): return default
    with open(p, encoding='utf8') as f: return json.load(f)


def jdump(p, o):
    with open(p, 'w', encoding='utf8') as f: json.dump(o, f, indent=1, ensure_ascii=False)


def norm_url(u):
    u = re.sub(r'^https?://', '', u.strip().lower()); u = re.sub(r'^www\.', '', u).split('#')[0]
    return u.rstrip('/')


def kv(notes, keys):
    """Parse 'k=v; k2=v2; stray' (head of notes before ' | ') into a dict; stray parts append to the previous value."""
    d, cur = {}, None
    for p in notes.split(' | ')[0].split('; '):
        m = re.match(r'(\w+)=(.*)$', p, re.S)
        if re.match(r'(opened|verified|is_estimate):', p): cur = None
        elif m and m.group(1) in keys: cur = m.group(1); d[cur] = m.group(2).strip()
        elif cur: d[cur] += '; ' + p.strip()
    return d


def money(text):
    """'Rs 50,000-2,00,000 + Rs 1-3 lakh' -> {min,max,note}; '+' parts are summed; None if unparseable."""
    if not text: return None
    if re.match(r'\s*(nil|none|no fee|free)\b(?!\s+to\s+Rs)', text, re.I): return {'min': 0, 'max': 0, 'note': text}
    lo = hi = 0; found = False
    for part in re.sub(r'\bnil\s+to\s+(?=Rs)', 'Rs 0 to ', text, flags=re.I).split('+'):   # 'nil to Rs 5,000' = 0-5,000
        m = re.search(r'Rs\.?\s*(\d[\d,]*\.?\d*)\s*(lakh|crore)?\s*(?:\([^)]*\)\s*)?(?:-|\u2013|to)\s*(?:Rs\.?\s*)?(\d[\d,]*\.?\d*)\s*(lakh|crore)?', part)
        if m:
            lo += num(m.group(1)) * MULT[m.group(2) or m.group(4)]; hi += num(m.group(3)) * MULT[m.group(4) or m.group(2)]; found = True; continue
        m = re.search(r'Rs\.?\s*(\d[\d,]*\.?\d*)\s*(lakh|crore)?', part)
        if m: v = num(m.group(1)) * MULT[m.group(2)]; lo += v; hi += v; found = True
    return {'min': lo, 'max': hi, 'note': text} if found else None


def cost_range(value, unit):
    """'0.01-0.05' + 'INR crore' -> (min_inr, max_inr); the unit is the lakh/crore word right after the LEADING range,
    else the first lakh/crore word of the fact's unit field (never a later '(30-60 seats x 40 lakh)' aside in the value)."""
    r = re.search(r'(\d[\d,]*\.?\d*)\s*(?:-|\u2013|to)\s*(\d[\d,]*\.?\d*)\s*(lakh|crore)?', value)
    if not r: return None
    w = r.group(3) or (re.search(r'lakh|crore', unit or '') or [None])[0]
    mult = MULT[w]
    return (num(r.group(1)) * mult, num(r.group(2)) * mult)


def expand_ids(text, known):
    out = []
    for m in re.finditer(r'WS(\d+)-(\d+)v?(?:\.\.(\d+))?', text):
        a = int(m.group(2)); b = int(m.group(3) or a)
        if 0 <= b - a <= 60: out += [f'WS{m.group(1)}-{k:03d}' for k in range(a, b + 1)]
    return [i for i in dict.fromkeys(out) if i in known]


# ---------------------------------------------------------------- graph builder
class Build:
    def __init__(self):
        self.nodes, self.edges, self.warn, self.err, self.info = {}, set(), defaultdict(list), [], {}
        self.junk = defaultdict(list)   # slug id of a rejected legal-basis fragment -> requirements it came from

    def node(self, nid, typ, label, fact_ids=(), **kw):
        if nid in self.nodes: self.err.append(f'duplicate node id {nid}'); return self.nodes[nid]
        n = {'id': nid, 'type': typ, 'label': label, 'fact_ids': [], **kw}; self.nodes[nid] = n
        self.support(n, fact_ids); return n

    def live(self, fid):
        """Live facts that stand in for `fid`: itself if live, else follow superseded -> superseding transitively (cycle-safe)."""
        out, seen, todo = [], set(), [fid]
        while todo:
            x = todo.pop(0)
            if x in seen: continue
            seen.add(x)
            if x in self.F: out.append(x)
            else: todo += self.repl.get(x, [])
        return list(dict.fromkeys(out))

    def support(self, n, fids):
        for f in fids:
            if f in self.repl:   # superseded: the live facts at the end of the replacement chain take its place in every fact_ids list
                self.support(n, self.live(f))
            elif f in self.F:
                if f not in n['fact_ids']: n['fact_ids'].append(f)
            elif f in self.dropped: self.warn['curated reference to excluded/superseded fact'].append(f"{n['id']} -> {f} ({self.dropped[f]})")
            else: self.err.append(f"dangling fact id {f} in {n['id']}")

    def edge(self, a, b, t): self.edges.add((a, b, t))

    # -- facts and sources
    def load_facts(self):
        raw = []
        for p in sorted(glob.glob(os.path.join(ROOT, 'research', 'ws*.json'))):
            d = jload(p)
            if isinstance(d, list): raw += d   # *-proposal.json files are dicts, not fact lists
        self.raw = {f['id']: f for f in raw}
        self.base_ids = {f['id'] for f in jload(os.path.join(ROOT, 'research', 'ws9-compliance.json'))}
        eligible = lambda f: (f.get('source_url') or f.get('is_estimate') or 'is_estimate:true' in f.get('notes', '')) and not f['claim'].startswith('UNVERIFIED:') and 'adv-refuted' not in f.get('notes', '')
        self.repl = defaultdict(list)   # superseded id -> superseding ids (live ones replace it in fact_ids lists)
        for f in raw:
            for s_ in f.get('supersedes', []) + ([f['replaces']] if f.get('replaces') else []): self.repl[s_].append(f['id'])   # 'replaces' = single-id synonym
        for k in self.repl:
            if k not in self.raw: self.warn['replaces/supersedes target not in research facts'].append(f"{k} (named by {', '.join(self.repl[k])})")
        self.repl = {k: v for k, v in self.repl.items() if k in self.raw}
        self.superseded = sorted(self.repl); self.dropped, self.F = {}, {}
        for f in raw:
            if f['id'] in self.repl: self.dropped[f['id']] = 'superseded by ' + ', '.join(self.repl[f['id']])
            elif not eligible(f): self.dropped[f['id']] = 'UNVERIFIED (kept as note on requirement)' if f['claim'].startswith('UNVERIFIED:') else 'adv-refuted' if 'adv-refuted' in f.get('notes', '') else 'no URL and not an estimate'
            else: self.F[f['id']] = f
        verdicts = {}
        for p in sorted(glob.glob(os.path.join(KG, 'trust', 'batch-*.json'))):
            for v in jload(p, []): verdicts[re.sub(r'^www\.', '', v['domain'].lower())] = v
        fixes = jload(os.path.join(KG, 'curated', 'source-fixes.json'), {}); drop = set(fixes.get('_drop', [])); self.fixes = {k: v for k, v in fixes.items() if k != '_drop'}
        self.src_dropped, by_src = {}, defaultdict(list)
        skey = lambda f: norm_url(f['source_url']) if f.get('source_url') else 'estimate:' + norm(f.get('publisher', '') + f.get('source_title', ''))
        sid_of = lambda key: 'S' + hashlib.sha1(key.encode()).hexdigest()[:6]
        natural = {skey(f) for f in self.F.values()}
        for fid, f in list(self.F.items()):
            key = skey(f); fu = self.fixes.get(sid_of(key), {}).get('url')
            if fu:   # url correction; if the corrected url is already another source's url the two merge into that source
                self.F[fid] = f = {**f, 'source_url': fu}
                if norm_url(fu) in natural: key = norm_url(fu)
            if sid_of(key) in drop and not key.startswith('estimate:'):   # dropped real source: researcher estimates survive as URL-less estimates, the rest go
                if f.get('is_estimate') or 'is_estimate:true' in f.get('notes', ''):
                    self.F[fid] = f = {**f, 'source_url': ''}; key = skey(f); self.src_dropped[fid] = 'kept as estimate'
                else: self.dropped[fid] = f'source {sid_of(key)} dropped'; self.src_dropped[fid] = 'dropped'; del self.F[fid]; continue
            by_src[key].append(fid)
        self.src, self.fsid, self.defaults, self.rule_tiered, self.n_verdict = {}, {}, [], [], 0
        for key, fids in sorted(by_src.items()):
            sid = sid_of(key); f0 = self.F[fids[0]]
            est = key.startswith('estimate:'); dom = '(estimate, no URL)' if est else key.split('/')[0]
            typ = Counter(self.F[i]['source_type'] for i in fids).most_common(1)[0][0]
            v = next((verdicts[d] for d in sorted(verdicts, key=len, reverse=True) if dom == d or dom.endswith('.' + d)), None) if not est else None
            if est: tier, why, cond = 'C', 'researcher estimate with no URL', ''
            elif v: tier, why, cond = v['tier'], v['reason'], v.get('condition', ''); self.n_verdict += 1
            elif re.search(r'\.(gov|nic)\.in$', dom) or dom in ('sci.gov.in', 'gov.in', 'nic.in'):
                tier, why, cond = 'A', 'official government domain (rule-based; not debated)', ''; self.rule_tiered.append(dom)
            else: tier, why, cond = DEFAULT_TIER[typ], 'default by source type - pending debate', ''; self.defaults.append(dom)
            if sid in self.src: self.err.append(f'source id collision {sid}')
            self.src[sid] = {'sid': sid, 'url': f0.get('source_url', ''), 'title': f0.get('source_title', ''), 'publisher': f0.get('publisher', ''), 'type': typ,
                             'domain': dom, 'trust_tier': tier, 'trust_reason': why, 'trust_condition': cond, 'facts': fids}
            for i in fids: self.fsid[i] = sid
        for fid in [i for i in self.F if self.src[self.fsid[i]]['trust_tier'] == 'X']:   # rule 5: tier X facts never enter the graph
            self.dropped[fid] = 'tier X source'; del self.F[fid]
        for sid in list(self.src):
            self.src[sid]['facts'] = [i for i in self.src[sid]['facts'] if i in self.F]
            if not self.src[sid]['facts']: del self.src[sid]
        lr = {x['sid']: x for x in jload(os.path.join(KG, 'link-report.json'), {}).get('sources', [])}
        for sid, s in self.src.items():
            fx = self.fixes.get(sid, {}); s['archive_url'] = fx.get('archive_url') or lr.get(sid, {}).get('archive') or ''
            if fx.get('url'): s['url'] = fx['url']; s['domain'] = norm_url(fx['url']).split('/')[0]   # facts were already re-pointed above
            r = lr.get(sid)   # a url-fixed source is 'ok' etc. only when the report row was checked against the new url, else 'fixed'
            cls = {'redirect-changed-domain': 'redirect'}.get(r['class'], r['class']) if r else None
            s['link_status'] = 'none' if not s['url'] else 'fixed' if fx.get('url') and (not r or norm_url(r['url']) != norm_url(s['url'])) else cls or 'unchecked'
        for sid, s in self.src.items(): self.node('src:' + sid, 'Source', s['title'] or s['domain'], [], **{('source_type' if k == 'type' else k): v for k, v in s.items() if k != 'facts'})
        for fid, f in self.F.items():
            nts = f.get('notes', ''); opened = 'verified:' in nts or not OPENED_NO.search(nts)
            n = self.node('fact:' + fid, 'Fact', f['claim'][:90], [fid], fact=f, sid=self.fsid[fid], opened=opened)
            self.edge(n['id'], 'src:' + self.fsid[fid], 'CITES')

    def tier_of(self, fid): return self.src[self.fsid[fid]]['trust_tier']

    def by_state(self, rule):
        """headcount_rule {unit, per_unit:[min,max], coverage:{stage: share of units}} -> {state: {stage: 'min-max'}}; null for a state with no unit count."""
        out = {}
        if not all(self.units.get(rule['unit'], {}).get(st) for st in ('TG', 'AP')): return None   # a unit count missing for one state: compute for neither, so totals stay comparable
        for st in ('TG', 'AP'):
            u = self.units.get(rule['unit'], {}).get(st)
            out[st] = {stage: (lambda lo, hi: str(lo) if lo == hi else f'{lo}-{hi}')(*(round(u['n'] * cov * p) for p in rule['per_unit'])) for stage, cov in rule['coverage'].items()} if u else None
        return out

    # -- roles (+ WS4 headcount/cost, WS10 AI share)
    def roles(self):
        self.units = jload(os.path.join(KG, 'curated', 'units.json'), {}).get('units', {})
        d = jload(os.path.join(KG, 'curated', 'roles.json'))
        for g in d['groups']: self.node(g['id'], 'RoleGroup', g['label'])
        for t in d['teams']: self.node(t['id'], 'Team', t['label'], t['fact_ids'], description=t['description'])
        ai = {norm(f['claim'][5:]): f for f in self.F.values() if f['claim'].startswith('ROLE:')}
        strip = lambda s: norm(re.sub(r'\(.*?\)', '', s)); used, unmatched = set(), []
        lst = lambda s: [x.strip() for x in re.split(r'[;,]', s) if x.strip()]
        for r in d['roles']:
            extra, hc, cost, band, csrc = [], None, None, None, None
            f = self.F.get('WS4-' + WS4_ROLE.get(r['id'], ''))
            if f:
                extra.append(f['id']); val = f['value']; csrc = f['id']
                seg = WS4_SEGMENT.get(r['id'])   # one WS4 fact can hold several roles: 'Legal headcount ...; Rs ... . Accounts/CA headcount ...; Rs ...'
                if seg: csrc += '#' + seg
                if seg: val = next((x for x in re.split(r'\.\s+(?=[A-Z])', val) if x.startswith(seg)), val)
                m = re.match(r'(?:.*?headcount|seats)\s*(.*?);\s*(?:monthly\s*)?(.*)$', val, re.S)
                hp, cp = (m.group(1).split('/'), m.group(2).split('/')) if m else ([], [])
                if len(hp) == 3 and len(cp) == 3:
                    keys = ('lean', 'launch', 'election'); hc = {k: v.strip() for k, v in zip(keys, hp)}; band = m.group(2).strip()
                    cost = {k: money((v if 'Rs' in v else 'Rs ' + v).strip()) or {'raw': v.strip()} for k, v in zip(keys, cp)}
                else: hc = cost = {'raw': val}; band = val
            elif r.get('headcount') and r.get('monthly_cost_per_person'):   # stage cost = headcount range x per-person band
                pp = r['monthly_cost_per_person']; hc = r['headcount']; extra += pp['fact_ids']; cost = {}
                for k, v in hc.items():
                    a = [int(x) for x in re.findall(r'\d+', v)[:2]] or [0]; lo, hi = a[0], a[-1]
                    cost[k] = {'min': lo * pp['min'], 'max': hi * pp['max'], 'note': f"{v} x Rs {pp['min']:,}-{pp['max']:,} per month"}
                band = cost['launch']['note'] + f" ({pp['note']})"
            elif r.get('headcount'):   # new roles carry their own (estimated) headcount and cost; null cost stays null
                hc, cost = r['headcount'], r.get('monthly_cost_inr'); band = (cost or {}).get('launch', {}).get('note') if cost else None
            n = self.node(r['id'], 'Role', r['name'], r['fact_ids'] + extra, name=r['name'], group=r['group'], reports_to=r['reports_to'],
                          responsibilities=r['responsibilities'], headcount=hc, monthly_cost_inr=cost, salary_band=band,
                          team=r['team'], team_label=self.nodes[r['team']]['label'] if r['team'] in self.nodes else None,
                          cost_kind=r.get('cost_kind'), cost_source=csrc, shared_cost_group=None, **{k: r[k] for k in ('headcount_is_estimate', 'headcount_basis', 'cost_basis', 'cost_note', 'headcount_note', 'headcount_rule') if k in r})
            if r.get('headcount_rule'):
                ns = [u['note'] for u in self.units.get(r['headcount_rule']['unit'], {}).values() if isinstance(u, dict) and u.get('note')]
                if ns: n['units_note'] = '; '.join(ns)
                n['headcount_by_state'] = self.by_state(r['headcount_rule']); self.support(n, [x for st in self.units.get(r['headcount_rule']['unit'], {}).values() if isinstance(st, dict) for x in st['fact_ids']])
            if r['team'] not in self.nodes: self.err.append(f"role {r['id']} has unknown team {r['team']}")
            else: self.edge(r['id'], r['team'], 'IN_TEAM')
            if r.get('ai'): n['ai'] = {**r['ai'], 'is_estimate': True}; self.support(n, r['ai']['fact_ids']); self.edge(r['id'], r['group'], 'MEMBER_OF'); self.edge_reports(r); continue   # own ai block: no WS10 match needed
            a = ai.get(norm(r['name'])) or next((x for k, x in ai.items() if strip(x['claim'][5:]) == strip(r['name'])), None)
            mm = re.match(r'(\d+(?:\.\d+)?)\s*[-\u2013]\s*(\d+(?:\.\d+)?)', a['value']) if a else None
            if mm:
                used.add(a['id']); k = kv(a['notes'], ('automate', 'augment', 'human', 'tools', 'basis'))
                n['ai'] = {'share_min': float(mm.group(1)), 'share_max': float(mm.group(2)), 'automate': lst(k.get('automate', '')), 'augment': lst(k.get('augment', '')),
                           'human': lst(k.get('human', '')), 'tools': lst(k.get('tools', '')), 'basis': k.get('basis', ''), 'is_estimate': True, 'fact_ids': [a['id']]}
                self.support(n, [a['id']])
            else: unmatched.append(r['name'])
            ao = r.get('ai_override')
            if ao and 'ai' in n: n['ai'].update(share_min=ao['share_min'], share_max=ao['share_max'], basis=ao['basis'], fact_ids=n['ai']['fact_ids'] + ao['fact_ids']); self.support(n, ao['fact_ids'])
            if r.get('ai_note') and 'ai' in n: n['ai']['note'] = r['ai_note']
            self.edge(r['id'], r['group'], 'MEMBER_OF'); self.edge_reports(r)
        self.info['roles_without_ai'] = unmatched
        self.info['ai_facts_unmatched'] = [f"{f['id']} {f['claim']}" for f in ai.values() if f['id'] not in used]
        self.share_groups()
        for g in d['groups']:
            self.support(self.nodes[g['id']], [x for n in self.nodes.values() if n['type'] == 'Role' and n['group'] == g['id'] for x in n['fact_ids']])

    def share_groups(self):
        """A WS4 estimate fact covers a whole team; roles copying the same team figure (same cost source and identical ranges at every stage) share a group, counted once in payroll sums."""
        g = defaultdict(list)
        for n in self.nodes.values():
            if n['type'] == 'Role' and n.get('cost_source') and isinstance(n.get('monthly_cost_inr'), dict) and all(isinstance(v, dict) and 'min' in v for v in n['monthly_cost_inr'].values()):
                g[(n['cost_source'], tuple((k, v['min'], v['max']) for k, v in sorted(n['monthly_cost_inr'].items())))].append(n)
        for (src, _), ns in g.items():
            if len(ns) > 1:
                for n in ns: n['shared_cost_group'] = src

    def edge_reports(self, r):
        if r['reports_to']: self.edge(r['id'], r['reports_to'], 'REPORTS_TO')

    # -- curated phases, thresholds, bodies, risks, cases
    def phases(self):
        d = jload(os.path.join(KG, 'curated', 'phases.json'))
        for p in d['growth']:
            self.node(p['id'], 'Phase', p['name'], p['fact_ids'], name=p['name'], kind='growth', order=p['order'], goal=p['goal'], seats_needed=p['seats_needed'],
                      seats_alt=p['seats_alt'], money_range=p['money_range'], time_range=p['time_range'])
        for p in d['compliance']: self.node(p['id'], 'Phase', p['name'], [], name=p['name'], kind='compliance', order=p['order'], goal=p['goal'])

    def law(self, l): self.node(l['id'], 'LegalProvision', f"{l['act']} {l['section']}", l['fact_ids'], **{k: l[k] for k in ('act', 'section', 'summary', 'in_force_from')})

    def thresholds(self):
        d = jload(os.path.join(KG, 'curated', 'thresholds.json'))
        for l in d['laws']: self.law(l)
        for t in d['thresholds']:
            self.node(t['id'], 'Threshold', t['label'], t['fact_ids'], caveat=None, rule=t['rule'], value=t['value'], unit=t['unit'])
            for key, et in (('unlocks', 'UNLOCKS'), ('applies_to', 'APPLIES_TO'), ('law_ids', 'BASED_ON')):
                for x in t[key]: self.edge(t['id'], x, et)
        for bd in jload(os.path.join(KG, 'curated', 'bodies.json')):
            self.node(bd['id'], 'Body', bd['label'], bd['fact_ids'], **{k: bd[k] for k in ('seats', 'majority', 'party_symbol', 'note')})
        r = jload(os.path.join(KG, 'curated', 'risks.json'))
        for l in r['laws']: self.law(l)
        for k in r['risks']:
            self.node(k['id'], 'Risk', k['label'], k['fact_ids'], description=k['description'], law_ids=k['law_ids'], penalty=k['penalty'])
            for x in k['law_ids']: self.edge(k['id'], x, 'BASED_ON')

    def cases(self):
        self.case_keys = {}
        for c in jload(os.path.join(KG, 'curated', 'cases.json')):
            self.node(c['id'], 'Party', c['label'], c['fact_ids'], **{k: v for k, v in c.items() if k not in ('id', 'label', 'fact_ids')})
            self.case_keys[c['id']] = [re.sub(r' Party$', '', a.strip()) for a in re.sub(r'\s*\(.*?\)', '', c['label']).split('/')]

    def lessons(self):
        isles = lambda f: (f['id'].split('-')[0] == 'WS11' and f['claim'].startswith('LESSON:')) or f['id'].split('-')[0] == 'WS12'
        # a replaced LESSON fact keeps its node id and is rebuilt from the live replacement (text and citations)
        for oid, f, fids in [(f['id'], f, [f['id']]) for f in self.F.values() if isles(f)] + \
                [(o['id'], self.F[lv[0]], lv) for o in self.raw.values() if isles(o) and o['id'] in self.repl and (lv := self.live(o['id']))]:
            k = kv(f.get('notes', ''), ('evidence', 'implication')); st = re.sub(r'^LESSON:\s*', '', f['claim'])
            ev = k.get('evidence') or f"{f.get('publisher', '')} ({f.get('year')}): {f['value']}"; imp = k.get('implication', '')
            text = f'{st} {ev} {imp}'; sc = {t: len(re.findall(p, text, re.I)) for t, p in THEMES}; best = max(sc.values())
            theme = next(t for t, _ in THEMES if sc[t] == best) if best else 'entry'
            n = self.node('lesson:' + oid.lower(), 'Lesson', st[:90], fids, statement=st, evidence=ev, implication=imp, theme=theme)
            for pid, ks in self.case_keys.items():
                if any(re.search(r'\b' + re.escape(a) + r'\b', text) for a in ks): self.edge(pid, n['id'], 'ILLUSTRATES')

    def costs(self):
        for fid, ph in {**GROWTH_COST, **COMPLIANCE_COST}.items():
            f = self.F.get(fid); r = cost_range(f['value'], f['unit']) if f else None
            if not r: self.warn['cost fact missing or unparseable'].append(fid); continue
            n = self.node('cost:' + ph.split(':')[1], 'CostItem', f['claim'][:90], [fid], phase=ph, min_inr=r[0], max_inr=r[1], is_estimate=True,
                          basis=f"{f['value']} {f['unit']}; {f.get('notes', '')[:200]}", method=f.get('notes', '')[:200], input_fact_ids=[fid])
            self.edge(n['id'], ph, 'IN_PHASE')

    # -- compliance requirements from WS9 ITEM facts
    def requirements(self):
        KEYS = ('category', 'authority', 'due', 'fee', 'pro_cost', 'how', 'penalty', 'basis', 'facts'); auth, seen = {}, set()
        w9 = [f for f in self.F.values() if f['id'].startswith('WS9-')]
        base = sorted((f for f in self.raw.values() if f['id'].startswith('WS9-') and f['claim'].startswith('ITEM:') and f['id'] in self.base_ids), key=lambda f: f['id'])
        bnum = [int(f['id'][4:]) for f in base]
        owner = lambda fid: next((f['id'] for f in reversed(base) if int(f['id'][4:]) <= int(fid[4:]) and int(fid[4:]) - int(f['id'][4:]) < 6), None) if fid.startswith('WS9-') else None
        toks = lambda t: {w for w in re.findall(r'[a-z0-9]+', re.sub(r'^(ITEM|UNVERIFIED):', '', t).lower()) if len(w) >= 3 and w not in STOP}
        ovs = jload(os.path.join(KG, 'curated', 'overrides.json'), {})   # a req: entry may add support facts ('fact_ids') and field text ('kv') before the live-support test
        R = {}   # key (ITEM fact id) -> requirement draft
        for it in base:
            nk = norm(it['claim'][5:]); sup = [it['id']] + [f['id'] for f in w9 if f['id'] != it['id'] and not f['claim'].startswith('ITEM:') and len(nk) >= 8 and nk in norm(f['claim'])]
            R[it['id']] = {'it': it, 'name': it['claim'][5:].strip(), 'k': kv(it['notes'], KEYS), 'sup': sup, 'upd': [], 'unv': []}
        def match(h, jaccard):
            a = toks(h['claim']); best, bs = None, 0
            for key, r in R.items():
                b = toks(r['name']); inter = len(a & b)
                sc = inter / len(a | b) if jaccard and (a | b) else inter / min(len(a), len(b)) if a and b else 0
                if sc > bs: best, bs = key, sc
            return best if bs >= (0.5 if jaccard else 0.4) else None
        last = []
        for h in sorted((f for f in self.raw.values() if f['id'].startswith('WS9-') and f['id'] not in self.base_ids), key=lambda f: f['id']):
            owners = list(dict.fromkeys(o for o in map(owner, h.get('supersedes', [])) if o))
            isitem, unv = h['claim'].startswith('ITEM:'), h['claim'].startswith('UNVERIFIED:')
            if not owners:
                m = match(h, isitem)
                if m: owners = [m]
                elif not isitem and last: owners = last   # id neighbourhood: a follow-on fact belongs to the requirement just before it
                elif isitem and h['id'] in self.F: R[h['id']] = {'it': h, 'name': h['claim'][5:].strip(), 'k': {}, 'sup': [], 'upd': [], 'unv': []}; owners = [h['id']]
                else: self.warn['hardening fact not attached to a requirement'].append(h['id']); continue
            last = owners
            for o in owners:
                r = R[o]
                if unv: r['unv'].append(f"{h['id']} {h['claim'][11:].strip()}: {h['notes'][:300]}")
                elif h['id'] in self.F or h['id'] in self.repl:
                    r['sup'].append(h['id']); r['upd'].append(f"{h['id']} {re.sub(r'^ITEM:', '', h['claim']).strip()}: {str(h['value'])[:240]}")
                    if isitem: r['k'].update({kk: vv for kk, vv in kv(h['notes'], KEYS).items() if vv and not re.match(r'\s*(not stated|none stated|unknown|n/?a)\b', vv, re.I)})
        for key, r in R.items():
            it, k, name = r['it'], r['k'], r['name']; cat = k.get('category', ''); rid = 'req:' + slug(name)[:50]
            ov = ovs.get('req:' + slug(name)[:50], {}); k = r['k'] = {**k, **ov.get('kv', {})}; cat = k.get('category', '')
            done = {}   # an open note is resolved only when a listed answering fact is live; that fact is then attached to the requirement
            for nid_, answers in ov.get('resolved_by', {}).items():
                lv = [g for x in answers for g in self.live(x)]
                if lv: done[nid_] = lv
                elif any(u.split()[0] == nid_ for u in r['unv']): self.warn['resolved_by: no live answering fact, note stays open'].append(f"{name}: note {nid_}, missing {', '.join(answers)}")
            r['unv'] = [u for u in r['unv'] if u.split()[0] not in done]
            sup = list(dict.fromkeys(r['sup'] + ov.get('fact_ids', []) + [g for v in done.values() for g in v] + expand_ids(' '.join(k.get(x, '') for x in ('basis', 'how', 'facts')), set(self.F) | set(self.repl))))
            sup = [x for x in sup if x in self.F or x in self.repl]
            live = list(dict.fromkeys(g for f in sup for g in self.live(f)))
            if not live: self.warn['requirement skipped: no live support fact'].append(f"{key} {name}"); continue
            if rid in seen: rid += '-' + it['id'].lower()
            seen.add(rid); est = 'is_estimate:true' in it['notes']
            if not cat: self.err.append(f'requirement {rid} has empty category')
            ph = PHASE_OF.get(cat, 'c-annual')
            if cat == 'Office & staff' and re.search(r'registration|start', k.get('due', ''), re.I): ph = 'c-formation'
            pen = k.get('penalty', '') or 'No penalty stated in the sources opened'
            sev = 'delay' if pen.startswith('No penalty stated') else ('disqualification' if re.search('disqualif', pen, re.I) else 'criminal' if re.search(r'imprison|jail|BNS|IPC|criminal', pen, re.I) else
                   'loss-of-benefit' if re.search(r'exemption|delist|benefit', pen, re.I) else 'fine' if re.search(r'fine|penalty\s*Rs', pen, re.I) else 'delay')
            portal = re.search(r'(?:https?://)?[\w.-]+\.(?:gov|nic)\.in[\w/.-]*', k.get('how', '')); fm = re.search(r'Form\s*[\w-]+(?:/[\w-]+)?|ITR-\d+', name)
            st = it.get('state', 'IN'); n = self.node(
                rid, 'Requirement', name, sup, name=name, category=cat, form=fm.group(0) if fm else None, due=k.get('due', ''), fee_inr=money(k.get('fee', '')),
                fee_text=k.get('fee', ''), pro_cost_inr=money(k.get('pro_cost', '')), pro_cost_text=k.get('pro_cost', ''),
                how=[h.strip() for h in re.split(r';\s*|\s*\d+[.)]\s+', k.get('how', '')) if h.strip()], penalty={'text': pen, 'severity': sev},
                applies_to='candidate' if cat == 'Candidate' else 'office' if cat == 'Office & staff' else 'party', states=['TG', 'AP'] if st in ('IN', 'TG+AP') else st.split('+'),
                verified=not r['unv'], unverified_notes=r['unv'], updates=r['upd'], is_estimate=est, portal_url=portal.group(0) if portal else None, confidence=it['confidence'],
                method='researcher estimate; see support facts' if est else None, input_fact_ids=live[:1] if est else None)
            self.edge(rid, 'phase:' + ph, 'IN_PHASE')
            an = re.sub(r'\s*\(.*?\)', '', k.get('authority', 'Unspecified').split(';')[0]).strip() or 'Unspecified'; aid = 'auth:' + slug(an)
            if aid not in auth:
                lvl = 'district' if re.search(r'DEO|RO\b|police|district|collector', an, re.I) else 'state' if re.search(r'CEO|state|SEC|labour|commercial', an, re.I) else 'national'
                auth[aid] = self.node(aid, 'Authority', an, [], name=an, level=lvl, portal_url=n['portal_url'])
            self.support(auth[aid], sup); self.edge(rid, aid, 'FILED_WITH')
            lf = [i for i in live if self.F[i]['claim'].startswith('Legal basis')] or live[:1]
            notes = []
            for piece in [p.strip() for p in k.get('basis', '').split(';') if p.strip() and not re.search(r'dossier|^see ', p, re.I)]:
                lid = 'law:' + slug(piece)[:60]
                if not is_law(piece): notes.append(piece); self.junk[lid].append(rid); continue
                if lid not in self.nodes: self.node(lid, 'LegalProvision', piece, [], act=piece, section='', summary='', in_force_from='')
                self.support(self.nodes[lid], lf); self.edge(rid, lid, 'BASED_ON')
            n['notes'] = notes
            self.assign_roles(rid, cat, name)
        for ph in [n for n in self.nodes.values() if n['type'] == 'Phase' and n['kind'] == 'compliance']:
            reqs = [a for a, c, t in self.edges if t == 'IN_PHASE' and c == ph['id'] and a.startswith('req:')]
            self.support(ph, [f for r in reqs for f in self.nodes[r]['fact_ids']] + [f for c in self.nodes.values() if c['type'] == 'CostItem' and c['phase'] == ph['id'] for f in c['fact_ids']])

    def assign_roles(self, rid, cat, name):
        n = name.lower(); roles = []; R = lambda *a: ['role:' + x for x in a]
        if cat == 'Party finance': roles += R('treasurer', 'compliance-ca')
        if cat == 'Formation': roles += R('general-secretary', 'legal-counsel')
        if cat == 'Candidate' and re.search('account|expenditure|expense', n): roles += R('election-agent')
        if cat == 'Election campaign' and 'expenditure' in n: roles += R('treasurer', 'compliance-ca')
        if re.search(r'polling agent|form 10|\bbla\b', n): roles += R('polling-agent')
        if re.search(r'counting agent|form 18', n): roles += R('counting-agent')
        if 'election agent' in n: roles += R('election-agent')
        if re.search(r'mcmc|ai/|synthetic', n): roles += R('social-media-manager')
        if re.search(r'suvidha|rally|public meeting|loudspeaker|vehicle', n): roles += R('event-manager')
        if re.search(r'website|dpdp|domain', n): roles += R('web-dev')
        for r in dict.fromkeys(roles):
            if r in self.nodes: self.edge(r, rid, 'RESPONSIBLE_FOR')
            else: self.err.append(f'RESPONSIBLE_FOR role {r} missing')

    def overrides(self):
        """kg/curated/overrides.json: {node_id: {field: value, 'fact_ids': [...], 'note': str, 'legal_basis': [labels]}} applied after merging."""
        for nid, ov in jload(os.path.join(KG, 'curated', 'overrides.json'), {}).items():
            n = self.nodes.get(nid)
            if not n: self.err.append(f'override for unknown node {nid}'); continue
            for key, v in ov.items():
                if key == 'fact_ids': self.support(n, v)
                elif key in ('kv', 'resolved_by'): pass   # consumed in requirements()
                elif key == 'roles': [self.edge(x, nid, 'RESPONSIBLE_FOR') for x in v if x in self.nodes or self.err.append(f'RESPONSIBLE_FOR role {x} missing')]
                elif key == 'note': n.setdefault('notes', []).append(v)
                elif key == 'legal_basis':
                    self.edges -= {e for e in self.edges if e[0] == nid and e[2] == 'BASED_ON'}
                    for piece in v:
                        lid = 'law:' + slug(piece)[:60]
                        if lid not in self.nodes: self.node(lid, 'LegalProvision', piece, ov.get('fact_ids', []), act=piece, section='', summary='', in_force_from='')
                        self.edge(nid, lid, 'BASED_ON')
                else:
                    n[key] = v
                    if key == 'name': n['label'] = v
                    if key == 'fee_inr': n['fee_text'] = v.get('note', '')

    def finish(self):
        self.overrides()
        for f in self.F.values():   # corroboration facts (ws13) name the nodes they support
            for nid in f.get('supports', []):
                if nid in self.junk: [self.support(self.nodes[r], [f['id']]) for r in self.junk[nid]]
                elif nid in self.nodes and self.nodes[nid]['type'] not in ('Fact', 'Source'): self.support(self.nodes[nid], [f['id']])
                else: self.err.append(f"dangling supports id {nid} in {f['id']}")
        for n in self.nodes.values():   # a requirement is verified when it has at least one opened tier A/B fact; unverified_notes keep any open sub-claims visible
            if n['type'] == 'Requirement':
                n['verified'] = any(self.nodes['fact:' + f]['opened'] and self.tier_of(f) in 'AB' for f in n['fact_ids'])
                n['open_questions'] = [re.split(r':\s*Tried', u)[0][:240] for u in n['unverified_notes']]   # after overrides, so cleared notes are not listed
                n['status'] = ('verified-open' if n['unverified_notes'] else 'verified') if n['verified'] else 'unverified'
        for n in self.nodes.values():
            if n['type'] not in ('Fact', 'Source'):
                for f in n['fact_ids']: self.edge(n['id'], 'fact:' + f, 'SUPPORTED_BY')
        self.out, self.inn = defaultdict(lambda: defaultdict(list)), defaultdict(lambda: defaultdict(list))
        for a, c, t in self.edges: self.out[a][t].append(c); self.inn[c][t].append(a)

    def floor(self, n):
        t = [self.tier_of(f) for f in n['fact_ids']]
        return max(t, key=RANK.get) if t else None

    def badge(self, n):
        if self.floor(n) != 'C': return None
        return 'sentiment' if all(self.F[f]['source_type'] == 'social' for f in n['fact_ids']) else 'reported'


def build_budget(b):
    """Plan-to-first-election rollup: every line is computed from KG nodes/facts (formula_text says how); kg/curated/budget.json holds only multipliers, assumptions and benchmark numbers."""
    cfg = jload(os.path.join(KG, 'curated', 'budget.json'))
    if not cfg: return None
    SC, ST = [s_['id'] for s_ in cfg['scenarios']], ('TG', 'AP'); checks = []
    lakh, crore = 1e5, 1e7
    cost = lambda i: b.nodes[i]; fv = lambda i: str(b.F[i]['value']) if i in b.F else ''
    rng = lambda lo, hi: {'min': round(lo, 2), 'max': round(hi, 2)}
    const = lambda lo, hi: {sc: {st: rng(lo, hi) for st in ST} for sc in SC}   # same in every scenario and state
    floor = lambda ids: min((b.tier_of(i) for i in ids if i in b.F), key=RANK.get, default=None)   # weakest tier among the facts (b.floor() gives the best)
    def line(id_, label, desc, formula, assumption, ids, by, ow=()):
        ids = list(dict.fromkeys(ids)); missing = [i for i in ids if i not in b.F]
        if missing: checks.append(f'{id_}: fact ids not live: {missing}')
        if not ids: checks.append(f'{id_}: no fact ids')
        return {'id': id_, 'label': label, 'description': desc, 'formula_text': formula, 'assumption': assumption, 'fact_ids': [i for i in ids if i in b.F], 'trust_floor': floor(ids), 'is_estimate': True, 'by': by, 'of_which': list(ow)}
    def ow(id_, label, formula, ids, by, indicative=True, cover=None): return {'id': id_, 'label': label, 'formula_text': formula, 'fact_ids': [i for i in ids if i in b.F], 'by': by, 'indicative': indicative, 'added': False, 'cover': cover}
    def has_num(num, text):   # whole-number match, tolerant of thousands commas (3,766 / 3766 / 1,23,456); 19.8 does not match 19.81 or 119.8
        ip, _, fp = f'{num:.6f}'.rstrip('0').rstrip('.').partition('.')
        pat = r'(?<![\d.,])' + ',?'.join(ip) + (r'\.' + fp if fp else '') + r'(?!\d|\.\d)'
        return bool(re.search(pat, text))
    ncost = lambda i: (cost(i)['min_inr'], cost(i)['max_inr'])
    # payroll: launch / election monthly staff cost, identical (same facts and same range) team figures counted once
    def payroll(stage):
        seen, lo, hi, ids = set(), 0, 0, []
        for n in sorted((n for n in b.nodes.values() if n['type'] == 'Role'), key=lambda n: n['id']):
            c = (n.get('monthly_cost_inr') or {}).get(stage)
            if n.get('cost_kind') not in ('paid', 'outsourced') or not isinstance(c, dict) or 'min' not in c: continue
            key = (n['shared_cost_group'], c['min'], c['max']) if n.get('shared_cost_group') else (n['id'],)   # roles copying one team figure count once
            if key in seen: continue
            seen.add(key); lo += c['min']; hi += c['max']; ids += [f for f in n['fact_ids'] if f.startswith('WS4-')]
        return lo, hi, ids, len(seen)
    pl, ph, pids, pn = payroll('launch'); el, eh, eids, en = payroll('election')
    # 1 setup
    f, r_ = ncost('cost:c-formation'), ncost('cost:register')
    setup = line('setup', 'Registration and legal setup', 'Forming the party, registering it with the Election Commission and the first legal notices and filings.', 'cost:c-formation (min-max)',
                 'One-off cost, same in both states. The registration fee band overlaps with this band and is shown but not added.', cost('cost:c-formation')['fact_ids'], const(*f),
                 [ow('register', 'of which ECI registration (overlaps, not added)', 'cost:register (min-max)', cost('cost:register')['fact_ids'], const(*r_))])
    # 2 running
    y = cfg['years_of_building']; s_ = ncost('cost:symbol'); ca = ncost('cost:c-annual')
    running = line('running', f'Running the party organisation for {y} years', 'Headquarters, district units and the core team while the party builds up.', f'cost:symbol (per year) x {y} years',
                   cfg['assumptions']['running'], cost('cost:symbol')['fact_ids'], const(s_[0] * y, s_[1] * y),
                   [ow('payroll', f'of which staff payroll ({pn} distinct team figures x 24 months, not added)', f'sum of launch-stage monthly cost per distinct paid or outsourced team x {12 * y} months', pids, const(pl * 12 * y, ph * 12 * y), False, 'staff payroll'),
                    ow('compliance', f'of which annual compliance, audit and filings x {y} (not added)', f'cost:c-annual x {y}', cost('cost:c-annual')['fact_ids'], const(ca[0] * y, ca[1] * y), False, 'annual compliance')])
    # 3 campaign
    rc = ncost('cost:recognition'); sp = cfg['campaign_split']; tot = sp['total_crore']
    shares = {'publicity': sp['publicity_crore'] / tot, 'travel': sp['travel_crore'] / tot, 'transfers to candidates': sp['candidate_lumpsum_crore'] / tot}
    shares['other'] = 1 - sum(shares.values())
    for k, nm in (('publicity_crore', 'publicity'), ('travel_crore', 'travel'), ('candidate_lumpsum_crore', 'lump-sum to candidates')):
        if not has_num(sp[k], fv(sp['fact_id'])): checks.append(f"campaign split: {sp[k]} not found in {sp['fact_id']} ({nm})")
    if not has_num(tot, b.raw[sp['fact_id']].get('notes', '')): checks.append(f'campaign split: total {tot:,g} not found in {sp["fact_id"]} notes')
    mm = int(cfg['election_staff_months'])
    campaign_ow = [ow('cat-' + slug(k), f'of which {k} (indicative {v * 100:.0f}%)', f"cost:recognition x category share ({sp['fact_id']}: {k} / {tot:g} crore total)", [sp['fact_id']] + cost('cost:recognition')['fact_ids'], const(rc[0] * v, rc[1] * v)) for k, v in shares.items()]
    campaign_ow.append(ow('election-staff', f'of which election-period staff surge ({en} team figures x {mm} months, not added)', f'sum of election-stage monthly cost per distinct paid or outsourced team x {mm} months', eids, const(el * mm, eh * mm), False, 'election staff surge'))
    campaign = line('campaign', "Party's central election campaign", 'Publicity, travel and support run by the party centre, apart from what candidates spend.', 'cost:recognition (min-max)', cfg['assumptions']['campaign'], cost('cost:recognition')['fact_ids'], const(*rc), campaign_ow)
    # 4 candidates + deposits
    cap = b.F[cfg['candidate_cap_fact']]['value']; ls_cap = float(re.search(r'([\d.]+)\s*lakh\s*\(LS\)', cap).group(1)) * lakh; as_cap = float(re.search(r'([\d.]+)\s*lakh\s*\(Assembly\)', cap).group(1)) * lakh
    rs = re.search(r'\((\d+)-(\d+) seats', fv(cfg['recognition_seats_fact'])); s_lo, s_hi = int(rs.group(1)), int(rs.group(2))
    dep = {k: float(re.match(r'[\d.]+', fv(i)).group(0)) for k, i in cfg['deposit_facts'].items()}
    seats = {k: b.nodes[i]['seats'] for k, i in (('ac', 'body:assembly'), ('ls', 'body:lok-sabha'))}
    cand, depl = {'recognition': {}, 'full-slate': {}}, {'recognition': {}, 'full-slate': {}}
    for st in ST:
        cand['recognition'][st] = rng(s_lo * as_cap, s_hi * as_cap); depl['recognition'][st] = rng(s_lo * dep['assembly'], s_hi * dep['assembly'])
        full = seats['ac'][st] * as_cap + seats['ls'][st] * ls_cap; cand['full-slate'][st] = rng(full, full)
        d = seats['ac'][st] * dep['assembly'] + seats['ls'][st] * dep['lok_sabha']; depl['full-slate'][st] = rng(d, d)
        chk = float(re.match(r'[\d.]+', fv(cfg['full_slate_check_facts'][st])).group(0))
        if abs(chk - full) > 1: checks.append(f'candidates full-slate {st}: computed {full:,.0f} differs from {cfg["full_slate_check_facts"][st]} ({chk:,.0f})')
        dv = [float(x) for x in re.findall(r'[\d.]+', fv(cfg['deposit_check_facts'][st]))][0 if st == 'TG' else 1]
        if abs(dv - d) > 1: checks.append(f'deposits full-slate {st}: computed {d:,.0f} differs from {cfg["deposit_check_facts"][st]} ({dv:,.0f})')
    cids = [cfg['candidate_cap_fact'], cfg['recognition_seats_fact'], 'WS3-001', 'WS3-002', 'WS3-003', 'WS3-005', 'WS2-017', 'WS2-018']
    candidates = line('candidates', "Candidates' own campaigns at the legal cap", 'What the party\'s candidates may lawfully spend themselves, up to the Election Commission cap.',
                      f'recognition: {s_lo}-{s_hi} Assembly seats x Rs {as_cap / lakh:g} lakh; full slate: Assembly seats x Rs {as_cap / lakh:g} lakh + Lok Sabha seats x Rs {ls_cap / lakh:g} lakh', cfg['assumptions']['candidates_recognition'] + ' ' + cfg['assumptions']['candidates_full'], cids, cand)
    deposits = line('deposits', 'Security deposits for candidates', 'Money each candidate must deposit with the nomination.', 'recognition: seats x Assembly deposit; full slate: Assembly seats x Assembly deposit + Lok Sabha seats x Lok Sabha deposit',
                    cfg['assumptions']['deposits'], list(cfg['deposit_facts'].values()) + list(dict.fromkeys(cfg['deposit_check_facts'].values())) + [ 'WS3-001', 'WS3-002', 'WS3-003', 'WS3-005'], depl)
    ec = ncost('cost:c-election')
    elcomp = line('election-compliance', 'Election-time compliance and filings', 'Expenditure accounts, candidate affidavits, agents and legal filings during the election.', 'cost:c-election (min-max)', 'Same in both states and both scenarios; not scaled with the number of candidates.', cost('cost:c-election')['fact_ids'], const(*ec))
    lines = [setup, running, campaign, candidates, deposits, elcomp]
    for l in lines:   # a line can never be smaller than a real (non-indicative) component inside it: raise it and say so
        raised = {}
        for o in (o for o in l['of_which'] if not o['indicative']):
            for sc in SC:
                for st in ST:
                    for k in ('min', 'max'):
                        if o['by'][sc][st][k] > l['by'][sc][st][k]: l['by'][sc][st][k] = o['by'][sc][st][k]; raised.setdefault(o['id'], o['cover'] or o['label'])
        if raised: l['floor_raised_by'] = sorted(raised); l['formula_text'] += ' (raised to cover ' + ' and '.join(raised.values()) + ')'
        for o in (o for o in l['of_which'] if not o['indicative']):
            for sc in SC:
                for st in ST:
                    if o['by'][sc][st]['min'] > l['by'][sc][st]['min'] or o['by'][sc][st]['max'] > l['by'][sc][st]['max']: b.err.append(f"budget: {l['id']}/{o['id']} {sc} {st} exceeds its parent line")
    tsum = lambda key: {sc: {st: rng(sum(l[key][sc][st]['min'] for l in lines), sum(l[key][sc][st]['max'] for l in lines)) for st in ST} for sc in SC}
    for l in lines:
        for x in (l, *l['of_which']): x['base'] = x['by']
    totals_base = tsum('base')
    mult = 1 + cfg['planning_uplift']   # headline values carry the client's planning buffer; `base` keeps the sourced figure
    buf = lambda by: {sc: {st: {k: round(v * mult) for k, v in d.items()} for st, d in sts.items()} for sc, sts in by.items()}
    for l in lines:
        for x in (l, *l['of_which']): x['by'] = buf(x['base'])
    totals = tsum('by')
    for l in lines:   # sanity: of_which that are real splits must fit in the parent
        for o in l['of_which']:
            for sc in SC:
                for st in ST:
                    if o['by'][sc][st]['max'] > l['by'][sc][st]['max'] * 1.0001 and o['id'] not in ('register',): checks.append(f"{l['id']}/{o['id']} {sc} {st}: max {o['by'][sc][st]['max']:,.0f} exceeds parent {l['by'][sc][st]['max']:,.0f}")
    for grp in ('spent', 'income'):
        for it in cfg['benchmarks'][grp]:
            if not has_num(it['crore'], fv(it['fact_id'])): checks.append(f"benchmark {it['label']}: {it['crore']} not found in {it['fact_id']}")
    pw = cost(cfg['win_power']['cost_id']); allids = [i for l in lines for i in l['fact_ids']]
    return {'as_of': str(datetime.date.today()), 'horizon_text': cfg['horizon_text'], 'scenarios': cfg['scenarios'], 'states': list(ST), 'unit': 'INR', 'lines': lines, 'totals': totals, 'totals_base': totals_base, 'uplift': {'rate': cfg['planning_uplift'], 'assumption': cfg['planning_uplift_assumption'], 'applies_to': 'lines, of_which and totals; context is unbuffered'},
            'trust_floor': floor(allids), 'checks': checks,
            'context': {'win_power': {'min': pw['min_inr'], 'max': pw['max_inr'], 'note': cfg['win_power']['note'], 'fact_ids': pw['fact_ids'], 'added': False},
                        'reported_spend_per_candidate': {**{k: cfg['reported_spend_warning'][k] for k in ('text', 'min_crore', 'max_crore', 'fact_ids')}},
                        'benchmarks': cfg['benchmarks']},
            'gaps': cfg['gaps'], 'assumptions': cfg['assumptions']}



# ---------------------------------------------------------------- flat exports
def export(b):
    of = lambda t: sorted((n for n in b.nodes.values() if n['type'] == t), key=lambda n: n['id'])
    one = lambda nid, t: (b.out[nid][t] or [None])[0]

    def rec(n, **extra):
        r = {k: v for k, v in n.items() if k != 'type'}; r.update(extra); r['trust_floor'] = b.floor(n); r['badge'] = b.badge(n); return r
    ex = {'facts': [{**n['fact'], 'sid': n['sid'], 'opened': n['opened'], 'trust_tier': b.tier_of(n['fact']['id'])} for n in of('Fact')],
          'sources': [b.src[s] for s in sorted(b.src)]}
    ex['requirements'] = [rec(n, phase=one(n['id'], 'IN_PHASE'), authority=b.nodes[one(n['id'], 'FILED_WITH')]['label'], authority_id=one(n['id'], 'FILED_WITH'),
                              legal_basis=[b.nodes[x]['label'] for x in b.out[n['id']]['BASED_ON']], legal_basis_ids=b.out[n['id']]['BASED_ON'],
                              filed_by=sorted(b.inn[n['id']]['RESPONSIBLE_FOR'])) for n in of('Requirement')]
    ex['teams'] = [rec(n, role_ids=sorted(b.inn[n['id']]['IN_TEAM'])) for n in of('Team')]
    ex['roles'] = [rec(n, requirement_ids=sorted(b.out[n['id']]['RESPONSIBLE_FOR']), group_label=b.nodes[n['group']]['label']) for n in of('Role')]
    elected = lambda n: {k: (f'{v} MLAs' if v else '0') + (f" ({n['seats_alt']})" if n['seats_alt'] else '') for k, v in n['seats_needed'].items()}
    ex['phases'] = [rec(n, time=n.get('time_range'), money=n.get('money_range'), elected=elected(n) if n['kind'] == 'growth' else None)
                    for n in sorted(of('Phase'), key=lambda n: (n['kind'], n['order']))]
    ex['thresholds'] = [rec(n, unlocks=b.out[n['id']]['UNLOCKS'], applies_to=b.out[n['id']]['APPLIES_TO'], law_ids=b.out[n['id']]['BASED_ON']) for n in of('Threshold')]
    ex['bodies'] = [rec(n) for n in of('Body')]
    ex['cases'] = [rec(n, party=n['label'], lessons=b.out[n['id']]['ILLUSTRATES']) for n in of('Party')]
    ex['lessons'] = [rec(n, case_ids=sorted(b.inn[n['id']]['ILLUSTRATES'])) for n in of('Lesson')]
    ex['costs'] = [rec(n) for n in of('CostItem')]
    ex['risks'] = [rec(n, laws=[b.nodes[x]['label'] for x in n['law_ids']]) for n in of('Risk')]
    bud = build_budget(b)
    if bud: ex['budget'] = bud; b.warn['budget check'] += bud['checks']
    os.makedirs(os.path.join(KG, 'exports'), exist_ok=True)
    for k, v in ex.items(): jdump(os.path.join(KG, 'exports', k + '.json'), v)
    return ex


# ---------------------------------------------------------------- validation (SCHEMA rules 1-7 + extras)
def validate(b, prev_ids):
    ids = set(b.nodes); body = [n for n in b.nodes.values() if n['type'] not in ('Fact', 'Source')]; R = []
    dang = [f'{a} -{t}-> {c}' for a, c, t in b.edges if a not in ids or c not in ids]; b.err += dang
    dups = [e for e in b.err if 'duplicate' in e or 'collision' in e]
    R.append(('Structure: dangling ids', 'fail' if dang or any('dangling' in e for e in b.err) else 'pass', len(dang), dang))
    R.append(('Structure: duplicate ids', 'fail' if dups else 'pass', len(dups), dups))
    no_sup = [n['id'] for n in body if not b.out[n['id']]['SUPPORTED_BY'] and not (n.get('is_estimate') and n.get('method') and n.get('input_fact_ids'))]
    R.append(('Rule 1: every node has SUPPORTED_BY (or estimate with method)', 'pass' if not no_sup else 'warn', len(no_sup), no_sup))
    bad = [n['id'] for n in b.nodes.values() if n['type'] == 'Fact' and len(b.out[n['id']]['CITES']) != 1]
    R.append(('Rule 2: every Fact has exactly one CITES', 'pass' if not bad else 'warn', len(bad), bad))
    bad = [s['sid'] for s in b.src.values() if s['trust_tier'] not in 'ABCX' or not s['trust_reason']]
    R.append(('Rule 3: every Source has tier A/B/C/X and reason', 'pass' if not bad else 'warn', len(bad), bad))
    sole, unopened = [], []
    for n in body:
        if n['type'] in ('Requirement', 'Threshold', 'Body', 'LegalProvision') and n['fact_ids']:
            if b.floor(n) == 'C': sole.append(f"{n['id']} (only tier C: {', '.join(n['fact_ids'][:5])})")
            if not any(b.nodes['fact:' + f]['opened'] and b.tier_of(f) in 'AB' for f in n['fact_ids']): unopened.append(f"{n['id']} (no opened tier A/B fact)")
    R.append(('Rule 4: tier-C-only support on legal/fee/threshold/count nodes', 'pass' if not sole else 'warn', len(sole), sole))
    R.append(('Rule 4b: unopened-only support on requirement/threshold/body/law nodes', 'pass' if not unopened else 'warn', len(unopened), unopened))
    x = [f"{n['id']}: {f}" for n in body for f in n['fact_ids'] if f not in b.F]
    R.append(('Rule 5: no node relies on a tier X source', 'pass' if not x else 'fail', len(x), x))
    roles = {n['id']: n for n in b.nodes.values() if n['type'] == 'Role'}
    roots = [r for r, n in roles.items() if not n['reports_to']]; probs = []
    for r in roles:
        seen, c = set(), r
        while c in roles and c not in seen: seen.add(c); c = roles[c]['reports_to']
        if c in seen: probs.append(f'cycle through {r}')
        elif c and c not in roles: probs.append(f'{r} reports to missing {c}')
        if roles[r]['group'] not in b.nodes: probs.append(f'{r} has no group')
    if roots != ['role:president']: probs.append(f'roots: {roots}')
    b.err += [f'role tree: {p}' for p in probs]
    tp = [f"{r} has {len(b.out[r]['IN_TEAM'])} teams" for r in roles if len(b.out[r]['IN_TEAM']) != 1] + [f"{n['id']} has no roles" for n in b.nodes.values() if n['type'] == 'Team' and not b.inn[n['id']]['IN_TEAM']] + \
         [f"{n['id']} has no facts" for n in b.nodes.values() if n['type'] == 'Team' and not n['fact_ids']]
    b.err += [f'team: {p}' for p in tp]
    hp = [f"{r}: cost_kind {roles[r].get('cost_kind')!r}" for r in roles if roles[r].get('cost_kind') not in ('paid', 'volunteer', 'office-bearer', 'outsourced')] + \
         [f"{r}: no headcount, headcount_rule or headcount_note" for r in roles if not (roles[r].get('headcount') or roles[r].get('headcount_rule') or roles[r].get('headcount_note'))]
    b.err += [f'role data: {p}' for p in hp]
    R.append(('Rule 6c: every role has cost_kind and a headcount, headcount_rule or headcount_note', 'fail' if hp else 'pass', len(hp), hp))
    R.append(('Rule 6b: every role in exactly one team; every team has a role and a fact', 'fail' if tp else 'pass', len(tp), tp))
    R.append(('Rule 6: role tree: one root role:president, no cycles, group set', 'fail' if probs else 'pass', len(probs), probs))
    gone = sorted(prev_ids - ids) if prev_ids else []
    R.append(('Rule 7: ids stable vs previous graph.json', 'pass' if not gone else 'warn', len(gone), gone[:50]))
    reqs = [n for n in body if n['type'] == 'Requirement']; unv = [n['id'] for n in reqs if not n['verified']]
    nofb = [n['id'] for n in reqs if not b.inn[n['id']]['RESPONSIBLE_FOR']]
    nomoney = [f"{n['id']} fee={n['fee_text']!r} pro={n['pro_cost_text']!r}" for n in reqs if not n['fee_inr'] or not n['pro_cost_inr']]
    R += [('Facts excluded (no URL and not estimate / superseded / tier X)', 'info', len(b.dropped), [f'{k}: {v}' for k, v in sorted(b.dropped.items())]),
          ('Facts superseded by hardening facts', 'info', len(b.superseded), b.superseded),
          ('Facts marked opened=false', 'info', sum(not n['opened'] for n in b.nodes.values() if n['type'] == 'Fact'), []),
          ('Sources on default tier (no trust verdict yet)', 'info', len(b.defaults), sorted(b.defaults)),
          ('Sources tiered by government-domain rule (no debate verdict)', 'info', len(b.rule_tiered), sorted(b.rule_tiered)),
          ('Roles without matching WS10 ROLE fact', 'info', len(b.info['roles_without_ai']), b.info['roles_without_ai']),
          ('WS10 ROLE facts without matching role', 'info', len(b.info['ai_facts_unmatched']), b.info['ai_facts_unmatched']),
          ('Requirements marked verified=false', 'info', len(unv), unv), ('Requirements without a filed_by role', 'info', len(nofb), nofb),
          ('Requirements with unparseable fee or pro cost (raw text kept)', 'info', len(nomoney), nomoney)]
    return R + [(k, 'warn', len(v), v) for k, v in b.warn.items()]


def weak_nodes(b):
    """Requirement/Threshold/Body/LegalProvision nodes whose floor is C or that lack an opened tier A/B fact."""
    summ = {'Requirement': lambda n: f"{n['category']}; due {n['due']}; fee {n['fee_text'] or '-'}; penalty {n['penalty']['text']}", 'Threshold': lambda n: f"{n['rule']}: {n['value']} {n['unit']}",
            'Body': lambda n: f"seats {n['seats']}; majority {n['majority']}", 'LegalProvision': lambda n: f"{n['act']} {n['section']}. {n['summary']}"}
    out = []
    for n in sorted(b.nodes.values(), key=lambda n: n['id']):
        if n['type'] in summ and n['fact_ids'] and (b.floor(n) == 'C' or not any(b.nodes['fact:' + f]['opened'] and b.tier_of(f) in 'AB' for f in n['fact_ids'])):
            out.append({'id': n['id'], 'label': n['label'], 'claim_summary': summ[n['type']](n)[:300], 'current_fact_ids': n['fact_ids'],
                        'current_domains': sorted({b.src[b.fsid[f]]['domain'] for f in n['fact_ids']})})
    return out


def report_md(R, b, counts, ecounts):
    L = [f'# Validation report\n\nGenerated {datetime.date.today()} by kg/build_kg.py.\n', '## Counts\n', '| Node type | n |\n|---|---|']
    L += [f'| {k} | {v} |' for k, v in sorted(counts.items())] + ['', '| Edge type | n |\n|---|---|'] + [f'| {k} | {v} |' for k, v in sorted(ecounts.items())]
    L += ['', f'Trust verdicts applied to {b.n_verdict} sources; {len(b.defaults)} on default tier.', '', '## Checks\n', '| Check | Status | Count |\n|---|---|---|']
    L += [f'| {r[0]} | {r[1]} | {r[2]} |' for r in R]
    for r in R:
        if r[3]: L += ['', f'### {r[0]} ({r[2]})', ''] + [f'- {i}' for i in r[3][:300]] + ([f'- ... {len(r[3]) - 300} more'] if len(r[3]) > 300 else [])
    return '\n'.join(L) + '\n'


# ---------------------------------------------------------------- readable knowledge base
def kb_md(b, ex):
    def srcs(n):
        out = list(dict.fromkeys(f"{(b.src[b.fsid[f]]['title'][:70] or b.src[b.fsid[f]]['domain'])} [{b.tier_of(f)}]" for f in n['fact_ids']))
        return '; '.join(out[:6]) + (f' (+{len(out) - 6} more)' if len(out) > 6 else '')

    def item(n, summary=''):
        flag = f" _({b.badge(n)})_" if b.badge(n) else ''
        return [f"#### {n['label']} (`{n['id']}`){flag}"] + ([summary] if summary else []) + [f"Facts: {', '.join(n['fact_ids']) or '-'}", f"Sources: {srcs(n) or '-'}", '']
    of = lambda t: sorted((n for n in b.nodes.values() if n['type'] == t), key=lambda n: n['id']); js = lambda x: json.dumps(x, ensure_ascii=False)
    L = ['# Knowledge base: starting a regional party in Telangana and Andhra Pradesh', '',
         f'Generated {datetime.date.today()} from `kg/graph.json`. Single source of truth for the dossier, website and PDF templates. '
         'Tiers: A official/legal/research, B major outlet or think tank, C regional/social (reported only), X excluded.', '', '## Phases', '']
    for n in sorted(of('Phase'), key=lambda n: (n['kind'], n['order'])):
        L += item(n, f"{n['kind']} phase {n['order']}. {n['goal']}" + (f" Seats needed {js(n['seats_needed'])}; money {n['money_range']}; time {n['time_range']}." if n['kind'] == 'growth' else ''))
    sections = [('Thresholds', 'Threshold', lambda n: f"{n['rule']}: {js(n['value'])} {n['unit']}"),
                ('Bodies', 'Body', lambda n: f"Seats {js(n['seats'])}; majority {js(n['majority'])}; party symbol {n['party_symbol']}. {n['note']}"),
                ('Legal provisions', 'LegalProvision', lambda n: f"{n['act']} {n['section']}. {n['summary']}"),
                ('Authorities', 'Authority', lambda n: f"Level {n['level']}")]
    for title, t, fn in sections[:3]:
        L += [f'## {title}', ''] + [x for n in of(t) for x in item(n, fn(n))]
    L += ['## Compliance requirements', '']
    for r in ex['requirements']:
        n = b.nodes[r['id']]
        L += item(n, f"{n['category']} | phase {r['phase']} | authority {r['authority']} | due: {n['due']} | fee: {n['fee_text'] or '-'} | professional cost: {n['pro_cost_text'] or '-'} | "
                     f"penalty ({n['penalty']['severity']}): {n['penalty']['text']} | how: {'; '.join(n['how'])} | basis: {'; '.join(r['legal_basis'])} | "
                     f"filed by: {', '.join(r['filed_by']) or '-'} | verified: {n['verified']}")
    L += ['## Authorities', ''] + [x for n in of('Authority') for x in item(n, sections[3][2](n))] + ['## Role groups', ''] + [x for n in of('RoleGroup') for x in item(n)] + ['## Teams', ''] + [x for n in of('Team') for x in item(n, n['description'])] + ['## Roles', '']
    for n in of('Role'):
        a = n.get('ai'); s = f"Group {n['group']}; reports to {n['reports_to']}. Responsibilities: {'; '.join(n['responsibilities'])}. Headcount {js(n['headcount'])}; monthly cost {n['salary_band'] or '-'}."
        if a: s += f" AI share {a['share_min']:g}-{a['share_max']:g}% (estimate). Automate: {', '.join(a['automate'])}. Augment: {', '.join(a['augment'])}. Human: {', '.join(a['human'])}. Tools: {', '.join(a['tools'])}."
        L += item(n, s)
    L += ['## Costs', ''] + [x for n in of('CostItem') for x in item(n, f"Phase {n['phase']}: Rs {n['min_inr']:,.0f} to Rs {n['max_inr']:,.0f} (estimate). {n['basis'][:200]}")]
    L += ['## Case studies', ''] + [x for n in of('Party') for x in item(n, f"{n['state']}; founded {n['founded']}; first election {n['first_election']}; results {'; '.join(n['results'])}; outcome {n['outcome']} ({n['outcome_text']}); months to power {n['time_to_power_months']}")]
    L += ['## Lessons', ''] + [x for n in of('Lesson') for x in item(n, f"[{n['theme']}] {n['statement']} Evidence: {n['evidence']} Implication: {n['implication']}")]
    L += ['## Risks', ''] + [x for n in of('Risk') for x in item(n, f"{n['description']}. Penalty ({n['penalty']['severity']}): {n['penalty']['text']}")]
    L += ['## Source registry', '', '| sid | tier | domain | title | reason |', '|---|---|---|---|---|']
    L += [f"| {s['sid']} | {s['trust_tier']} | {s['domain']} | {s['title'][:60].replace('|', '/')} | {s['trust_reason'][:80].replace('|', '/')} |" for s in ex['sources']] + ['', '## Facts', '']
    L += [f"- **{f['id']}** [{f['trust_tier']}{'' if f['opened'] else ', unopened'}] {f['claim'][:160]} = {str(f['value'])[:100]} {f['unit']} ({f['state']}, {f['year']}; {f['sid']})" for f in ex['facts']]
    return '\n'.join(L) + '\n'


def main():
    gp = os.path.join(KG, 'graph.json'); prev = jload(gp); prev_ids = {n['id'] for n in prev['nodes']} if prev else set()
    b = Build(); b.load_facts(); b.roles(); b.phases(); b.thresholds(); b.cases(); b.lessons(); b.costs(); b.requirements(); b.finish()
    ex = export(b)
    order = ['Phase', 'Requirement', 'Authority', 'LegalProvision', 'Threshold', 'Body', 'RoleGroup', 'Team', 'Role', 'CostItem', 'Party', 'Lesson', 'Risk', 'Source', 'Fact']
    nodes = sorted(b.nodes.values(), key=lambda n: (order.index(n['type']), n['id']))
    for n in nodes:
        if n['type'] not in ('Fact', 'Source'): n['trust_floor'] = b.floor(n)
    edges = [{'from': a, 'to': c, 'type': t} for a, c, t in sorted(b.edges)]
    weak = weak_nodes(b); jdump(os.path.join(KG, 'weak-nodes.json'), weak); print('weak nodes:', len(weak))
    jdump(gp, {'version': 1, 'generated': str(datetime.date.today()), 'nodes': nodes, 'edges': edges}); jdump(os.path.join(KG, 'sources.json'), ex['sources'])
    counts, ecounts = Counter(n['type'] for n in nodes), Counter(e['type'] for e in edges); R = validate(b, prev_ids)
    for name, text in (('validation-report.md', report_md(R, b, counts, ecounts)), ('knowledge-base.md', kb_md(b, ex))):
        with open(os.path.join(KG, name), 'w', encoding='utf8') as f: f.write(text)
    print('nodes:', dict(counts)); print('edges:', dict(ecounts))
    for r in R: print(f'  [{r[1]:4}] {r[0]}: {r[2]}')
    for e in b.err[:30]: print('ERROR', e)
    sys.exit(1 if b.err else 0)


if __name__ == '__main__':
    main()
