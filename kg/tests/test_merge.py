"""Edge-case tests for KG sub-tasks A2-A4: fact replacement (replaces/supersedes), source fixes, link status,
weak-node cleanup, new requirements and curated overrides. See kg/SCHEMA.md "Fact replacement, source fixes, link status".

Run from G:\\kparty:   python -m pytest -q -p no:cacheprovider kg/tests
Stdlib + pytest only. Output tests read kg/graph.json and kg/exports/*.json; unit tests run Build on synthetic
inputs in tmp_path by monkeypatching the module's ROOT/KG (no production file is touched).
"""
import glob
import hashlib
import importlib.util
import json
import os
from collections import defaultdict

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(KG)
BUILDER = os.path.join(KG, 'build_kg.py')
EXPORTS = ['facts', 'sources', 'requirements', 'roles', 'phases', 'thresholds', 'bodies', 'cases', 'lessons', 'costs', 'risks']
LINK_STATUSES = {'ok', 'blocked', 'redirect', 'error', 'dead', 'none'}
NO_WAYBACK = {'S13f1d6'}   # dead/error sources for which Wayback had no snapshot
REPLACED = {'WS11-026': 'WS14-301', 'WS11-028': 'WS14-302', 'WS11-032': 'WS14-303'}
SUPERSEDED = {'WS3-030': 'WS14-217', 'WS3-034': 'WS14-218', 'WS1-041': 'WS14-218', 'WS3-035': 'WS14-219', 'WS1-042': 'WS14-219'}
DROPPED_SIDS = {'S572437', 'Sf4c80d', 'S1851fe'}
REQ_AP = 'req:shops-and-establishments-registration-andhra-prade'
REQ_WEB = 'req:domain-website-and-it-rules-compliance'
REQ_DPDP = 'req:dpdp-act-2023-rules-2025-for-member-voter-data'


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


def research_facts():
    raw = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'research', 'ws*.json'))):
        with open(p, encoding='utf8') as f:
            raw += json.load(f)
    return raw


@pytest.fixture(scope='module')
def graph():
    return load('graph.json')


@pytest.fixture(scope='module')
def nodes(graph):
    return {n['id']: n for n in graph['nodes']}


@pytest.fixture(scope='module')
def inn(graph):
    d = defaultdict(lambda: defaultdict(list))
    for e in graph['edges']:
        d[e['to']][e['type']].append(e['from'])
    return d


@pytest.fixture(scope='module')
def ex():
    return {k: load('exports', k + '.json') for k in EXPORTS}


@pytest.fixture(scope='module')
def fixes():
    return load('curated', 'source-fixes.json')


@pytest.fixture(scope='module')
def superseded_ids():
    raw = research_facts(); ids = {f['id'] for f in raw}; out = set()
    for f in raw:
        out |= {x for x in f.get('supersedes', []) + ([f['replaces']] if f.get('replaces') else []) if x in ids}
    return out


@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_under_test_merge', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def fact_refs(obj, key=None):
    """Yield every fact-id-bearing value in an export record: values under *fact_ids / facts keys and 'id' of fact records."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from fact_refs(v, k)
    elif isinstance(obj, list):
        for v in obj:
            yield from fact_refs(v, key)
    elif isinstance(obj, str) and key and (key.endswith('fact_ids') or key in ('facts', 'id', 'supports')):
        yield obj


# ============================================================ AC1: replaces / supersedes on the real build
@pytest.mark.parametrize('old,new', sorted({**REPLACED, **SUPERSEDED}.items()))
def test_ac1_old_fact_gone_new_fact_present(old, new, nodes, ex, superseded_ids):
    assert old in superseded_ids
    assert 'fact:' + old not in nodes
    assert 'fact:' + new in nodes
    fids = {f['id'] for f in ex['facts']}
    assert old not in fids and new in fids


def test_ac1_no_export_or_graph_record_references_superseded_id(ex, graph, superseded_ids):
    bad = [(k, r) for k, recs in ex.items() for rec in recs for r in fact_refs(rec) if r in superseded_ids]
    bad += [('graph', r) for n in graph['nodes'] for r in fact_refs({k: v for k, v in n.items() if k != 'fact'}) if r in superseded_ids]
    bad += [('edge', e['to']) for e in graph['edges'] if e['to'].startswith('fact:') and e['to'][5:] in superseded_ids]
    assert not bad, bad[:20]


def test_ac1_curated_citers_are_repointed(nodes, superseded_ids):
    """Every curated record (thresholds, phases, ...) that lists a superseded fact now carries its replacement."""
    repl = defaultdict(set)
    for f in research_facts():
        for x in f.get('supersedes', []) + ([f['replaces']] if f.get('replaces') else []):
            repl[x].add(f['id'])
    missing = []
    for p in glob.glob(os.path.join(KG, 'curated', '*.json')):
        if p.endswith('source-fixes.json'):
            continue
        stack = [load('curated', os.path.basename(p))]
        while stack:
            o = stack.pop()
            if isinstance(o, list): stack += o; continue
            if not isinstance(o, dict): continue
            stack += [v for v in o.values() if isinstance(v, (dict, list))]
            nid = o.get('id')
            for old in [x for x in o.get('fact_ids', []) if isinstance(x, str) and x in superseded_ids]:
                if nid in nodes and not (repl[old] & set(nodes[nid]['fact_ids'])):
                    missing.append(f'{nid}: {old} -> {sorted(repl[old])}')
    assert not missing, missing


def test_ac1_threshold_6a_iii_cites_all_weak_b_replacements(nodes):
    assert {'WS14-217', 'WS14-218', 'WS14-219'} <= set(nodes['thr:para6a-iii']['fact_ids'])


@pytest.mark.parametrize('old,new', sorted(REPLACED.items()))
def test_ac1_lesson_node_citing_replaced_fact_is_repointed(old, new, nodes, ex):
    """WS11-026/028/032 were LESSON facts, i.e. lesson:ws11-0xx nodes cited them. 'Re-point every node that cited them'
    means the lesson survives (id stable, rule 7) and is now supported by the replacing WS14 fact."""
    lid = 'lesson:' + old.lower()
    assert lid in nodes, f'{lid} vanished when {old} was replaced by {new} (node not re-pointed; rule 7 id stability)'
    assert new in nodes[lid]['fact_ids']
    assert lid in {r['id'] for r in ex['lessons']}


# ============================================================ AC2: source-fixes on the real build
def test_ac2_url_corrections_applied_and_domain_follows(ex, fixes, bk):
    src = {s['sid']: s for s in ex['sources']}; checked = 0
    for sid, fx in fixes.items():
        if sid == '_drop' or not fx.get('url') or sid not in src:
            continue
        s = src[sid]; checked += 1
        assert s['url'] == fx['url'], sid
        assert s['domain'] == bk.norm_url(fx['url']).split('/')[0], sid
        for f in (f for f in ex['facts'] if f['sid'] == sid):
            assert bk.norm_url(f['source_url']) == bk.norm_url(fx['url']), (sid, f['id'])
    assert checked >= 3
    assert src['S688940']['domain'] == 'cdn.osce.org'


def test_ac2_archive_url_exported(ex, fixes):
    src = {s['sid']: s for s in ex['sources']}
    assert all('archive_url' in s and isinstance(s['archive_url'], str) for s in src.values())
    for sid, fx in fixes.items():
        if sid != '_drop' and fx.get('archive_url') and sid in src:
            assert src[sid]['archive_url'] == fx['archive_url'], sid


def test_ac2_drop_list_is_the_expected_set(fixes):
    assert DROPPED_SIDS <= set(fixes.get('_drop', []))


@pytest.mark.parametrize('sid', sorted(DROPPED_SIDS))
def test_ac2_dropped_sources_absent_everywhere(sid, ex, nodes, graph):
    assert sid not in {s['sid'] for s in ex['sources']}
    assert 'src:' + sid not in nodes
    assert not [f['id'] for f in ex['facts'] if f['sid'] == sid]
    assert not [e for e in graph['edges'] if e['to'] == 'src:' + sid]


def test_ac2_estimate_pseudo_sources_kept_with_status_none(ex):
    est = [s for s in ex['sources'] if not s['url']]
    assert est, 'expected at least one URL-less estimate pseudo-source'
    for s in est:
        assert s['link_status'] == 'none', s['sid']
        assert s['domain'] == '(estimate, no URL)' and s['trust_tier'] == 'C', s['sid']
        assert s['facts'], s['sid']


def test_ac2_fixed_url_merges_into_existing_source(ex, nodes):
    src = {s['sid']: s for s in ex['sources']}
    assert 'S1838eb' not in src and 'src:S1838eb' not in nodes
    assert 'S65631a' in src
    gz = [f for f in ex['facts'] if 'egazette.gov.in/writereaddata/2025/265620.pdf' in f.get('source_url', '').lower()]
    assert gz and all(f['sid'] == 'S65631a' for f in gz)
    assert sorted(src['S65631a']['facts']) == sorted(f['id'] for f in gz)


def test_ac2_no_two_sources_share_a_normalised_url(ex, bk):
    seen = defaultdict(list)
    for s in ex['sources']:
        if s['url']:
            seen[bk.norm_url(s['url'])].append(s['sid'])
    dup = {u: v for u, v in seen.items() if len(v) > 1}
    assert not dup, dup


def test_ac2_every_fact_sid_resolves(ex, nodes, graph):
    sids = {s['sid'] for s in ex['sources']}
    assert not [f['id'] for f in ex['facts'] if f['sid'] not in sids]
    cites = defaultdict(list)
    for e in graph['edges']:
        if e['type'] == 'CITES': cites[e['from']].append(e['to'])
    assert not [k for k, v in cites.items() if len(v) != 1 or v[0] not in nodes]
    src_facts = {fid for s in ex['sources'] for fid in s['facts']}
    assert src_facts == {f['id'] for f in ex['facts']}


# ============================================================ AC3: link status
def test_ac3_every_source_has_known_link_status(ex):
    bad = [(s['sid'], s.get('link_status')) for s in ex['sources'] if s.get('link_status') not in LINK_STATUSES]
    assert not bad, bad


def test_ac3_dead_or_error_sources_have_archive_except_small_allow_list(ex):
    assert len(NO_WAYBACK) <= 2
    miss = {s['sid'] for s in ex['sources'] if s['link_status'] in ('dead', 'error') and not s.get('archive_url')}
    assert miss <= NO_WAYBACK, sorted(miss - NO_WAYBACK)


def test_ac3_archive_urls_look_like_wayback_or_url(ex):
    for s in ex['sources']:
        if s['archive_url']:
            assert s['archive_url'].startswith(('http://', 'https://')), s['sid']


def test_ac3_graph_source_nodes_match_export(ex, nodes):
    for s in ex['sources']:
        n = nodes['src:' + s['sid']]
        assert n['link_status'] == s['link_status'] and n['archive_url'] == s['archive_url'] and n['url'] == s['url']


# ============================================================ AC4: weak nodes
def test_ac4_weak_nodes_empty():
    assert load('weak-nodes.json') == []


def test_ac4_para6a_iii_no_tier_c_and_has_key_facts(ex):
    tier = {f['id']: f['trust_tier'] for f in ex['facts']}
    t = {x['id']: x for x in ex['thresholds']}['thr:para6a-iii']
    assert {'WS13-501', 'WS14-217'} <= set(t['fact_ids'])
    assert all(f in tier for f in t['fact_ids'])
    assert not [f for f in t['fact_ids'] if tier[f] == 'C']
    assert t['badge'] is None and t['trust_floor'] == 'A'


# ============================================================ AC5: new requirements
@pytest.fixture(scope='module')
def reqs(ex):
    return {r['id']: r for r in ex['requirements']}


@pytest.mark.parametrize('rid', [REQ_AP, REQ_WEB, REQ_DPDP])
def test_ac5_required_fields(rid, reqs, ex, nodes):
    assert rid in reqs and rid in nodes
    r = reqs[rid]; fids = {f['id'] for f in ex['facts']}
    for k in ('label', 'due', 'authority'):
        assert isinstance(r[k], str) and r[k].strip(), (rid, k)
    assert r['phase'] and r['phase'].startswith('phase:c-'), rid
    assert r['states'], rid
    assert isinstance(r['fee_inr'], dict) and r['fee_inr']['min'] <= r['fee_inr']['max'], rid
    assert r['penalty']['text'].strip() and r['penalty']['severity'], rid
    assert r['fact_ids'] and set(r['fact_ids']) <= fids, rid
    assert r['filed_by'] and all(x in nodes and nodes[x]['type'] == 'Role' for x in r['filed_by']), rid
    assert r['verified'] is True, rid
    assert r['authority_id'] in nodes


def test_ac5_ap_shops(reqs, inn):
    r = reqs[REQ_AP]
    assert r['states'] == ['AP']
    assert r['fee_inr']['min'] == 30 and r['fee_inr']['max'] == 2500
    assert 'role:compliance-ca' in r['filed_by']
    assert 'role:compliance-ca' in inn[REQ_AP]['RESPONSIBLE_FOR']
    assert r['phase'] == 'phase:c-formation'
    assert 'Rs 100' in r['penalty']['text'] and r['penalty']['severity'] == 'fine'


def test_ac5_website_domain(reqs, inn):
    r = reqs[REQ_WEB]
    assert {'role:web-dev', 'role:compliance-ca'} <= set(r['filed_by'])
    assert {'role:web-dev', 'role:compliance-ca'} <= set(inn[REQ_WEB]['RESPONSIBLE_FOR'])
    assert r['fee_inr']['min'] == 500 and r['fee_inr']['max'] == 500
    assert r['filed_by'].count('role:web-dev') == 1   # rule-based + override role must not double up


def test_ac5_dpdp_penalty_and_commencement_note(reqs):
    r = reqs[REQ_DPDP]
    assert '250 crore' in r['penalty']['text']
    assert any('May 2027' in n for n in r['notes'])


# ============================================================ AC6: unit behaviour on synthetic inputs
def F(fid, url='https://example.org/a', claim=None, **kw):
    return {'id': fid, 'section': 't', 'claim': claim or f'claim {fid}', 'value': 'v', 'unit': 'text', 'state': 'IN', 'year': 2026,
            'source_title': 'T ' + fid, 'source_url': url, 'publisher': 'P', 'source_type': 'official', 'accessed': '2026-12-20',
            'confidence': 'high', 'notes': '', **kw}


def sid_url(bk, url):
    return 'S' + hashlib.sha1(bk.norm_url(url).encode()).hexdigest()[:6]


@pytest.fixture
def env(tmp_path, bk, monkeypatch):
    """Returns make(facts, ws9=[], fixes=None, overrides=None, link=None) -> Build after load_facts()."""
    (tmp_path / 'research').mkdir(); (tmp_path / 'kg' / 'curated').mkdir(parents=True)
    monkeypatch.setattr(bk, 'ROOT', str(tmp_path)); monkeypatch.setattr(bk, 'KG', str(tmp_path / 'kg'))

    def w(path, obj):
        with open(path, 'w', encoding='utf8') as f: json.dump(obj, f)

    def make(facts, ws9=(), fixes=None, overrides=None, link=None):
        w(tmp_path / 'research' / 'ws9-compliance.json', list(ws9))
        w(tmp_path / 'research' / 'ws99-synthetic.json', list(facts))
        if fixes is not None: w(tmp_path / 'kg' / 'curated' / 'source-fixes.json', fixes)
        if overrides is not None: w(tmp_path / 'kg' / 'curated' / 'overrides.json', overrides)
        if link is not None: w(tmp_path / 'kg' / 'link-report.json', link)
        b = bk.Build(); b.load_facts(); return b
    return make


def test_ac6_replaces_drops_old_and_repoints(env):
    b = env([F('A-1'), F('A-2', url='https://example.org/b', replaces='A-1')])
    assert 'A-1' not in b.F and 'A-2' in b.F and 'superseded' in b.dropped['A-1']
    n = b.node('thr:x', 'Threshold', 'x', ['A-1'])
    assert n['fact_ids'] == ['A-2'] and not b.err


def test_ac6_supersedes_list_repoints_once(env):
    b = env([F('A-1'), F('A-2'), F('A-3', supersedes=['A-1', 'A-2'])])
    n = b.node('thr:x', 'Threshold', 'x', ['A-1', 'A-2', 'A-3'])
    assert n['fact_ids'] == ['A-3']


def test_ac6_replaces_and_supersedes_on_same_fact(env):
    b = env([F('A-1'), F('A-2'), F('A-3', replaces='A-1', supersedes=['A-2'])])
    assert set(b.repl) == {'A-1', 'A-2'}
    assert b.node('thr:x', 'Threshold', 'x', ['A-1', 'A-2'])['fact_ids'] == ['A-3']


def test_ac6_empty_replaces_is_ignored(env):
    b = env([F('A-1'), F('A-2', replaces=''), F('A-3', replaces=None, supersedes=[])])
    assert set(b.F) == {'A-1', 'A-2', 'A-3'} and not b.repl


def test_ac6_replaces_chain_ends_at_last(env):
    b = env([F('A-1'), F('A-2', replaces='A-1'), F('A-3', replaces='A-2')])
    assert set(b.F) == {'A-3'}
    assert b.node('thr:x', 'Threshold', 'x', ['A-1'])['fact_ids'] == ['A-3'], 'A->B->C: a citer of A must end at C'
    assert b.node('thr:y', 'Threshold', 'y', ['A-2'])['fact_ids'] == ['A-3']


def test_ac6_replaces_missing_fact_does_not_crash(env):
    b = env([F('A-1', replaces='NOPE-999')])
    assert 'A-1' in b.F and 'NOPE-999' not in b.repl and not b.err


def test_ac6_replaces_missing_fact_warns(env):
    b = env([F('A-1', replaces='NOPE-999')])
    text = json.dumps(b.warn) + json.dumps(b.err)
    assert 'NOPE-999' in text, 'a replaces/supersedes pointing at a non-existent fact should be reported as a warning'


def test_ac6_replacement_by_unverified_fact_leaves_citer_empty_not_dangling(env):
    b = env([F('A-1'), F('A-2', claim='UNVERIFIED: x', replaces='A-1')])
    n = b.node('thr:x', 'Threshold', 'x', ['A-1'])
    assert n['fact_ids'] == [] and not b.err


# -- source fixes (synthetic)
def test_ac6_source_fix_url_changes_domain_and_fact_url(env, bk):
    old = 'https://www2.old.org/doc.pdf'; new = 'https://cdn.new.org/doc.pdf'; sid = sid_url(bk, old)
    b = env([F('A-1', url=old)], fixes={sid: {'url': new, 'archive_url': 'http://web.archive.org/x', 'note': ''}})
    s = b.src[sid]
    assert s['url'] == new and s['domain'] == 'cdn.new.org' and s['archive_url'] == 'http://web.archive.org/x'
    assert b.F['A-1']['source_url'] == new
    assert s['link_status'] == 'fixed'   # not yet re-checked against new url


def test_ac6_fixed_url_equal_after_normalisation_merges(env, bk):
    a = 'https://example.org/a'; bad = 'https://example.org/malformed%20'; sb = sid_url(bk, bad)
    b = env([F('A-1', url=a), F('A-2', url=bad)], fixes={sb: {'url': 'http://WWW.example.org/a/', 'archive_url': None}})
    assert sb not in b.src and list(b.src) == [sid_url(bk, a)]
    assert b.fsid['A-2'] == sid_url(bk, a) and sorted(b.src[sid_url(bk, a)]['facts']) == ['A-1', 'A-2']
    assert not [e for e in b.err if 'collision' in e]


def test_ac6_drop_real_source_keeps_estimates_drops_rest(env, bk):
    u = 'https://gone.org/x'; sid = sid_url(bk, u)
    b = env([F('A-1', url=u), F('A-2', url=u, is_estimate=True), F('A-3', url=u, notes='is_estimate:true')], fixes={'_drop': [sid]})
    assert sid not in b.src
    assert 'A-1' not in b.F and b.dropped['A-1'] == f'source {sid} dropped'
    for fid in ('A-2', 'A-3'):
        s = b.src[b.fsid[fid]]
        assert s['url'] == '' and s['trust_tier'] == 'C' and s['link_status'] == 'none'


def test_ac6_drop_of_estimate_pseudo_source_is_ignored(env, bk):
    f = F('A-1', url='', is_estimate=True)
    key = 'estimate:' + bk.norm(f['publisher'] + f['source_title']); sid = 'S' + hashlib.sha1(key.encode()).hexdigest()[:6]
    b = env([f], fixes={'_drop': [sid], sid: {'url': None, 'archive_url': None}})
    assert sid in b.src and b.src[sid]['link_status'] == 'none' and 'A-1' in b.F


def test_ac6_link_status_mapping(env, bk):
    urls = {'r': 'https://r.org/1', 'd': 'https://d.org/1', 'u': 'https://u.org/1'}
    rows = [{'sid': sid_url(bk, urls['r']), 'url': urls['r'], 'class': 'redirect-changed-domain', 'archive': ''},
            {'sid': sid_url(bk, urls['d']), 'url': urls['d'], 'class': 'dead', 'archive': 'http://web.archive.org/d'}]
    b = env([F('A-' + k, url=v) for k, v in urls.items()], link={'sources': rows})
    st = {k: b.src[sid_url(bk, v)] for k, v in urls.items()}
    assert st['r']['link_status'] == 'redirect'
    assert st['d']['link_status'] == 'dead' and st['d']['archive_url'] == 'http://web.archive.org/d'
    assert st['u']['link_status'] == 'unchecked'   # not in report (the real build must have none of these: AC3)


def test_ac6_no_fixes_file_is_fine(env):
    b = env([F('A-1')])
    assert len(b.src) == 1 and next(iter(b.src.values()))['archive_url'] == ''


# -- overrides() (synthetic)
def test_ac6_overrides_kv_fields_roles_fact_ids(env):
    b = env([F('A-1'), F('A-2')], overrides={'req:x': {'due': 'new due', 'kv': {'due': 'ignored here'}, 'roles': ['role:a', 'role:missing'],
                                                       'fact_ids': ['A-2'], 'note': 'n1'}})
    b.node('role:a', 'Role', 'a'); n = b.node('req:x', 'Requirement', 'x', ['A-1'], due='old')
    b.overrides()
    assert n['due'] == 'new due' and 'kv' not in n
    assert ('role:a', 'req:x', 'RESPONSIBLE_FOR') in b.edges
    assert ('role:missing', 'req:x', 'RESPONSIBLE_FOR') not in b.edges
    assert any('role:missing' in e for e in b.err)
    assert n['fact_ids'] == ['A-1', 'A-2'] and n['notes'] == ['n1']


def test_ac6_overrides_empty_roles_and_unknown_node(env):
    b = env([F('A-1')], overrides={'req:x': {'roles': []}, 'req:ghost': {'due': 'x'}})
    b.node('req:x', 'Requirement', 'x', ['A-1'])
    b.overrides()
    assert not [e for e in b.edges if e[2] == 'RESPONSIBLE_FOR']
    assert any('req:ghost' in e for e in b.err)


# -- requirements(): kv override + override fact_ids as support (synthetic)
ITEM_NOTES = 'category=Formation; authority=ECI; due=old due; fee=Rs 10; penalty=Fine Rs 5; basis=RP Act s.29A'


def _req_env(env, overrides):
    item = F('WS9-001', claim='ITEM: Test filing alpha', notes=ITEM_NOTES)
    hard = F('WS9-900', claim='UNVERIFIED: Test filing alpha hardening', supersedes=['WS9-001'], notes='not confirmed')
    b = env([hard, F('WS14-001', url='https://example.org/ws14')], ws9=[item], overrides=overrides)
    b.requirements(); return b


RID = 'req:test-filing-alpha'


def test_ac6_req_skipped_without_live_support(env):
    b = _req_env(env, {})
    assert RID not in b.nodes
    assert any('Test filing alpha' in w for w in b.warn['requirement skipped: no live support fact'])


def test_ac6_override_fact_ids_count_as_support(env):
    b = _req_env(env, {RID: {'fact_ids': ['WS14-001']}})
    assert RID in b.nodes and 'WS14-001' in b.nodes[RID]['fact_ids']


def test_ac6_override_fact_ids_unknown_id_still_skipped(env):
    b = _req_env(env, {RID: {'fact_ids': ['NOPE-1']}})
    assert RID not in b.nodes


def test_ac6_override_kv_replaces_parsed_fields(env):
    b = _req_env(env, {RID: {'fact_ids': ['WS14-001'], 'kv': {'due': 'new due', 'fee': 'Rs 30 to Rs 2,500', 'category': 'Party finance'}}})
    n = b.nodes[RID]
    assert n['due'] == 'new due'
    assert n['fee_inr']['min'] == 30 and n['fee_inr']['max'] == 2500 and n['fee_text'] == 'Rs 30 to Rs 2,500'
    assert n['category'] == 'Party finance' and ('req:test-filing-alpha', 'phase:c-annual', 'IN_PHASE') in b.edges
    assert n['penalty']['text'] == 'Fine Rs 5'   # untouched kv field kept from the ITEM notes
