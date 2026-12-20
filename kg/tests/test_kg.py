"""Edge-case tests for kg/build_kg.py against kg/SCHEMA.md (rules 1-7 + Settled details).

Run from G:\\kparty:   python -I -m pytest kg/tests/test_kg.py -q
Stdlib + pytest only. Reads the generated outputs; the rule-7 test re-runs the builder (idempotent) via subprocess.
"""
import glob
import importlib.util
import json
import os
import random
import re
import subprocess
import sys
from collections import Counter, defaultdict

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(KG)
BUILDER = os.path.join(KG, 'build_kg.py')

NODE_TYPES = {'Phase', 'Requirement', 'Authority', 'LegalProvision', 'Threshold', 'Body', 'RoleGroup', 'Team', 'Role',
              'CostItem', 'Party', 'Lesson', 'Risk', 'Fact', 'Source'}
EDGE_TYPES = {'IN_PHASE', 'FILED_WITH', 'BASED_ON', 'REPORTS_TO', 'MEMBER_OF', 'IN_TEAM', 'RESPONSIBLE_FOR', 'UNLOCKS',
              'APPLIES_TO', 'ILLUSTRATES', 'SUPPORTED_BY', 'CITES'}
PREFIX = {'Phase': 'phase:', 'Requirement': 'req:', 'Authority': 'auth:', 'LegalProvision': 'law:', 'Threshold': 'thr:',
          'Body': 'body:', 'RoleGroup': 'grp:', 'Team': 'team:', 'Role': 'role:', 'CostItem': 'cost:', 'Party': 'party:',
          'Lesson': 'lesson:', 'Risk': 'risk:', 'Fact': 'fact:', 'Source': 'src:'}
COMPLIANCE_PHASES = {'phase:c-formation', 'phase:c-annual', 'phase:c-election', 'phase:c-polling', 'phase:c-local'}
GROWTH_PHASES = {'phase:register', 'phase:symbol', 'phase:recognition', 'phase:opposition', 'phase:power'}
SEVERITIES = {'disqualification', 'criminal', 'loss-of-benefit', 'fine', 'delay'}
THEMES = {'entry', 'money', 'organisation', 'digital', 'alliance', 'leadership'}
TIERS = {'A', 'B', 'C', 'X'}
RANK = {'A': 3, 'B': 2, 'C': 1}   # independent: "best tier" = A > B > C
EXPORTS = ['facts', 'sources', 'requirements', 'teams', 'roles', 'phases', 'thresholds', 'bodies', 'cases', 'lessons', 'costs', 'risks']


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


@pytest.fixture(scope='module')
def graph():
    return load('graph.json')


@pytest.fixture(scope='module')
def nodes(graph):
    return {n['id']: n for n in graph['nodes']}


@pytest.fixture(scope='module')
def out_edges(graph):
    d = defaultdict(lambda: defaultdict(list))
    for e in graph['edges']:
        d[e['from']][e['type']].append(e['to'])
    return d


@pytest.fixture(scope='module')
def ex():
    return {k: load('exports', k + '.json') for k in EXPORTS}


@pytest.fixture(scope='module')
def bk():
    """Import build_kg as a module (no main() run) to unit-test pure helpers."""
    spec = importlib.util.spec_from_file_location('build_kg_under_test', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def research_facts():
    raw = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'research', 'ws*.json'))):
        with open(p, encoding='utf8') as f:
            raw += json.load(f)
    return raw


# ------------------------------------------------------------------ graph.json structure
def test_graph_top_level_keys(graph):
    assert {'version', 'generated', 'nodes', 'edges'} <= set(graph)
    assert graph['nodes'] and graph['edges']


def test_node_ids_unique(graph):
    dup = [i for i, c in Counter(n['id'] for n in graph['nodes']).items() if c > 1]
    assert not dup, dup[:20]


def test_every_node_has_required_fields(graph):
    bad = [n.get('id') for n in graph['nodes']
           if not all(k in n for k in ('id', 'type', 'label', 'fact_ids')) or not isinstance(n['fact_ids'], list)]
    assert not bad, bad[:20]


def test_node_types_in_schema(graph):
    bad = {n['type'] for n in graph['nodes']} - NODE_TYPES
    assert not bad, bad


def test_node_id_prefix_matches_type(graph):
    bad = [n['id'] for n in graph['nodes'] if not n['id'].startswith(PREFIX[n['type']])]
    assert not bad, bad[:20]


def test_edge_types_in_schema(graph):
    bad = {e['type'] for e in graph['edges']} - EDGE_TYPES
    assert not bad, bad


def test_every_edge_endpoint_exists(graph, nodes):
    bad = [e for e in graph['edges'] if e['from'] not in nodes or e['to'] not in nodes]
    assert not bad, bad[:20]


def test_no_duplicate_edges(graph):
    dup = [k for k, c in Counter((e['from'], e['to'], e['type']) for e in graph['edges']).items() if c > 1]
    assert not dup, dup[:20]


# endpoint type signatures from the SCHEMA edge list
EDGE_SIG = {
    'IN_PHASE': ({'Requirement', 'CostItem'}, {'Phase'}),
    'FILED_WITH': ({'Requirement'}, {'Authority'}),
    'BASED_ON': ({'Requirement', 'Threshold', 'Risk'}, {'LegalProvision'}),
    'REPORTS_TO': ({'Role'}, {'Role'}),
    'MEMBER_OF': ({'Role'}, {'RoleGroup'}),
    'IN_TEAM': ({'Role'}, {'Team'}),
    'RESPONSIBLE_FOR': ({'Role'}, {'Requirement'}),
    'UNLOCKS': ({'Threshold'}, {'Phase'}),
    'APPLIES_TO': ({'Threshold'}, {'Body'}),
    'ILLUSTRATES': ({'Party'}, {'Lesson'}),
    'SUPPORTED_BY': (NODE_TYPES, {'Fact'}),
    'CITES': ({'Fact'}, {'Source'}),
}


def test_edge_endpoint_types_match_schema(graph, nodes):
    bad = []
    for e in graph['edges']:
        src_ok, dst_ok = EDGE_SIG[e['type']]
        if nodes[e['from']]['type'] not in src_ok or nodes[e['to']]['type'] not in dst_ok:
            bad.append((e['from'], e['type'], e['to']))
    assert not bad, bad[:20]


# ------------------------------------------------------------------ Rule 1
def test_rule1_every_body_node_supported_or_estimate(nodes, out_edges):
    bad = []
    for n in nodes.values():
        if n['type'] in ('Fact', 'Source'):
            continue
        if out_edges[n['id']]['SUPPORTED_BY']:
            continue
        if n.get('is_estimate') is True and n.get('method') and n.get('input_fact_ids'):
            continue
        bad.append(n['id'])
    assert not bad, bad[:20]


def test_rule1_supported_by_matches_fact_ids(nodes, out_edges):
    """SUPPORTED_BY targets and fact_ids are the same set (renderers rely on fact_ids)."""
    bad = [n['id'] for n in nodes.values() if n['type'] not in ('Fact', 'Source')
           and {'fact:' + f for f in n['fact_ids']} != set(out_edges[n['id']]['SUPPORTED_BY'])]
    assert not bad, bad[:20]


def test_rule1_estimate_input_fact_ids_exist(nodes, ex):
    fids = {f['id'] for f in ex['facts']}
    bad = [(n['id'], i) for n in nodes.values() if n.get('is_estimate') is True and n['type'] not in ('Fact', 'Source')
           for i in (n.get('input_fact_ids') or []) if i not in fids]
    assert not bad, bad[:20]


# ------------------------------------------------------------------ Rule 2
def test_rule2_each_fact_exactly_one_cites(nodes, out_edges):
    bad = [(n['id'], len(out_edges[n['id']]['CITES'])) for n in nodes.values()
           if n['type'] == 'Fact' and len(out_edges[n['id']]['CITES']) != 1]
    assert not bad, bad[:20]


def test_rule2_only_facts_cite(graph, nodes):
    assert all(nodes[e['from']]['type'] == 'Fact' for e in graph['edges'] if e['type'] == 'CITES')


def test_every_source_node_is_cited(graph, nodes):
    cited = {e['to'] for e in graph['edges'] if e['type'] == 'CITES'}
    orphans = [i for i, n in nodes.items() if n['type'] == 'Source' and i not in cited]
    assert not orphans, orphans[:20]


# ------------------------------------------------------------------ Rule 3 / Rule 5
def test_rule3_source_nodes_have_tier_and_reason(nodes):
    bad = [i for i, n in nodes.items() if n['type'] == 'Source'
           and (n.get('trust_tier') not in TIERS or not str(n.get('trust_reason', '')).strip())]
    assert not bad, bad[:20]


def test_rule3_sources_json_has_tier_and_one_line_reason():
    srcs = load('sources.json')
    assert srcs
    bad = [s.get('sid') for s in srcs if s.get('trust_tier') not in TIERS
           or not str(s.get('trust_reason', '')).strip() or '\n' in s['trust_reason']]
    assert not bad, bad[:20]


def test_rule3_sources_json_matches_export_and_graph(nodes):
    a = {s['sid'] for s in load('sources.json')}
    b = {s['sid'] for s in load('exports', 'sources.json')}
    g = {i[len('src:'):] for i, n in nodes.items() if n['type'] == 'Source'}
    assert a == b == g


def test_rule5_no_kept_fact_cites_tier_x(graph, nodes):
    bad = [e['from'] for e in graph['edges'] if e['type'] == 'CITES' and nodes[e['to']].get('trust_tier') == 'X']
    assert not bad, bad[:20]


def test_rule5_no_tier_x_in_exported_facts(ex):
    assert not [f['id'] for f in ex['facts'] if f.get('trust_tier') == 'X']


def test_rule5_no_node_supported_by_tier_x_fact(nodes, out_edges):
    tier = {i: nodes[out_edges[i]['CITES'][0]].get('trust_tier') for i, n in nodes.items() if n['type'] == 'Fact'}
    bad = [(i, f) for i, n in nodes.items() for f in out_edges[i]['SUPPORTED_BY'] if tier.get(f) == 'X']
    assert not bad, bad[:20]


def test_rule4_c_only_not_sole_support_for_legal_fee_threshold():
    """Rule 4: tier-C may not be the sole support for a legal requirement, fee, threshold or count.
    The builder only *warns* on this (validation-report Rule 4); this test enforces the AC strictly."""
    bad = []
    for k in ('requirements', 'thresholds'):
        bad += [r['id'] for r in load('exports', k + '.json') if r.get('trust_floor') == 'C']
    assert not bad, f'{len(bad)} legal/threshold records rely only on tier C: {bad[:20]}'


# ------------------------------------------------------------------ Rule 6
@pytest.fixture(scope='module')
def roles(nodes):
    return {i: n for i, n in nodes.items() if n['type'] == 'Role'}


def test_rule6_single_root_president(roles, out_edges):
    roots = [i for i in roles if not out_edges[i]['REPORTS_TO']]
    assert roots == ['role:president']
    assert roles['role:president'].get('reports_to') in (None, '')


def test_rule6_each_role_reports_to_at_most_one(roles, out_edges):
    bad = [i for i in roles if len(out_edges[i]['REPORTS_TO']) > 1]
    assert not bad, bad


def test_rule6_no_cycles_and_all_reach_root(roles, out_edges):
    for start in roles:
        seen, cur = set(), start
        while cur != 'role:president':
            assert cur not in seen, f'cycle through {cur} starting at {start}'
            seen.add(cur)
            nxt = out_edges[cur]['REPORTS_TO']
            assert nxt, f'{start} does not reach role:president (stops at {cur})'
            cur = nxt[0]


def test_rule6_every_role_has_group(roles, nodes, out_edges):
    bad = [i for i, n in roles.items() if not n.get('group') or nodes.get(n['group'], {}).get('type') != 'RoleGroup'
           or out_edges[i]['MEMBER_OF'] != [n['group']]]
    assert not bad, bad


def test_rule6_reports_to_edges_match_roles_export(roles, out_edges, ex):
    exp = {r['id']: r['reports_to'] for r in ex['roles']}
    assert set(exp) == set(roles)
    bad = [i for i in roles if (out_edges[i]['REPORTS_TO'] or [None])[0] != exp[i]]
    assert not bad, bad


def test_rule6_reports_to_matches_curated_roles(roles, out_edges):
    cur = load('curated', 'roles.json')['roles']
    cur = {r['id']: r.get('reports_to') for r in cur}
    assert set(cur) == set(roles)
    bad = [i for i in cur if (out_edges[i]['REPORTS_TO'] or [None])[0] != cur[i]]
    assert not bad, bad


# ------------------------------------------------------------------ Rule 7
def _ids():
    with open(os.path.join(KG, 'graph.json'), encoding='utf8') as f:
        g = json.load(f)
    return {n['id'] for n in g['nodes']}, {(e['from'], e['to'], e['type']) for e in g['edges']}


def _run_builder():
    return subprocess.run([sys.executable, '-I', BUILDER], cwd=ROOT, capture_output=True, text=True,
                          encoding='utf8', errors='replace', timeout=300)


def test_rule7_rebuild_twice_ids_stable():
    """Same inputs -> same ids. (The pre-existing graph.json may be stale vs. research/ inputs, so compare run 1 vs run 2.)"""
    r1 = _run_builder()
    assert r1.returncode == 0, r1.stdout[-2000:] + r1.stderr[-2000:]
    mid_nodes, mid_edges = _ids()
    r2 = _run_builder()
    assert r2.returncode == 0, r2.stdout[-2000:] + r2.stderr[-2000:]
    after_nodes, after_edges = _ids()
    assert mid_nodes == after_nodes, sorted(mid_nodes ^ after_nodes)[:20]
    assert mid_edges == after_edges


def test_rule7_source_ids_stable_across_rebuild():
    before = {s['sid']: s['url'] for s in load('sources.json')}
    assert _run_builder().returncode == 0
    after = {s['sid']: s['url'] for s in load('sources.json')}
    assert before == after


# ------------------------------------------------------------------ Exports
def test_all_export_files_present_and_lists(ex):
    for k in EXPORTS:
        assert isinstance(ex[k], list), k
    assert ex['facts'] and ex['sources'] and ex['requirements'] and ex['roles']


def test_export_counts_match_graph(ex, nodes):
    c = Counter(n['type'] for n in nodes.values())
    for k, t in (('facts', 'Fact'), ('sources', 'Source'), ('requirements', 'Requirement'), ('roles', 'Role'), ('teams', 'Team'),
                 ('phases', 'Phase'), ('thresholds', 'Threshold'), ('bodies', 'Body'), ('cases', 'Party'),
                 ('lessons', 'Lesson'), ('costs', 'CostItem'), ('risks', 'Risk')):
        assert len(ex[k]) == c[t], (k, len(ex[k]), c[t])


def test_export_ids_unique(ex):
    for k in EXPORTS:
        key = 'sid' if k == 'sources' else 'id'
        dup = [i for i, c in Counter(r[key] for r in ex[k]).items() if c > 1]
        assert not dup, (k, dup[:10])


def test_requirement_phase_is_compliance_phase(ex):
    bad = [(r['id'], r.get('phase')) for r in ex['requirements'] if r.get('phase') not in COMPLIANCE_PHASES]
    assert not bad, bad


def test_requirement_exactly_one_in_phase_edge(ex, out_edges):
    bad = [r['id'] for r in ex['requirements'] if out_edges[r['id']]['IN_PHASE'] != [r['phase']]]
    assert not bad, bad


def test_compliance_and_growth_phase_nodes_exist(nodes):
    phases = {i for i, n in nodes.items() if n['type'] == 'Phase'}
    assert COMPLIANCE_PHASES <= phases
    assert GROWTH_PHASES <= phases


def test_requirement_authority_resolvable(ex, nodes, out_edges):
    bad = []
    for r in ex['requirements']:
        a = r.get('authority_id')
        if not a or nodes.get(a, {}).get('type') != 'Authority' or nodes[a]['label'] != r.get('authority') \
                or out_edges[r['id']]['FILED_WITH'] != [a]:
            bad.append((r['id'], a))
    assert not bad, bad


def test_requirement_legal_basis_resolvable(ex, nodes):
    bad = [(r['id'], i) for r in ex['requirements'] for i in r.get('legal_basis_ids', [])
           if nodes.get(i, {}).get('type') != 'LegalProvision']
    assert not bad, bad
    assert all(len(r.get('legal_basis', [])) == len(r.get('legal_basis_ids', [])) for r in ex['requirements'])


def test_requirement_filed_by_is_reverse_responsible_for(ex, graph):
    rev = defaultdict(set)
    for e in graph['edges']:
        if e['type'] == 'RESPONSIBLE_FOR':
            rev[e['to']].add(e['from'])
    bad = [r['id'] for r in ex['requirements'] if set(r.get('filed_by', [])) != rev[r['id']]]
    assert not bad, bad


def test_requirement_penalty_shape_and_severity(ex):
    bad = [(r['id'], r.get('penalty')) for r in ex['requirements']
           if not isinstance(r.get('penalty'), dict) or r['penalty'].get('severity') not in SEVERITIES
           or not str(r['penalty'].get('text') or '').strip()]
    assert not bad, bad


def _range_ok(v):
    if v is None:
        return True
    if not isinstance(v, dict) or not isinstance(v.get('min'), (int, float)) or not isinstance(v.get('max'), (int, float)):
        return False
    return 0 <= v['min'] <= v['max']


def test_requirement_fee_inr_null_or_ordered_range(ex):
    bad = [(r['id'], r.get('fee_inr')) for r in ex['requirements'] if 'fee_inr' not in r or not _range_ok(r['fee_inr'])]
    assert not bad, bad


def test_requirement_pro_cost_inr_null_or_ordered_range(ex):
    bad = [(r['id'], r.get('pro_cost_inr')) for r in ex['requirements']
           if 'pro_cost_inr' not in r or not _range_ok(r['pro_cost_inr'])]
    assert not bad, bad


def test_requirement_category_in_schema_list(ex):
    cats = {'Formation', 'Party finance', 'Office & staff', 'Election campaign', 'Candidate', 'Polling & counting', 'Local body'}
    bad = [(r['id'], r.get('category')) for r in ex['requirements'] if r.get('category') not in cats]
    assert not bad, bad


def test_range_ok_boundaries():
    assert _range_ok(None)
    assert _range_ok({'min': 0, 'max': 0})          # equal bounds ok
    assert _range_ok({'min': 5, 'max': 6})
    assert not _range_ok({'min': 6, 'max': 5})      # inverted
    assert not _range_ok({'min': -1, 'max': 5})     # negative
    assert not _range_ok({'min': None, 'max': 5})
    assert not _range_ok({})


def test_roles_export_has_66_roles(ex):
    assert len(ex['roles']) == 66
    assert len({r['id'] for r in ex['roles']}) == 66


def test_roles_export_group_and_reports_to_copied(ex, nodes):
    bad = [r['id'] for r in ex['roles'] if nodes.get(r.get('group'), {}).get('type') != 'RoleGroup'
           or r.get('group_label') != nodes[r['group']]['label']
           or (r['reports_to'] is not None and nodes.get(r['reports_to'], {}).get('type') != 'Role')]
    assert not bad, bad


def test_roles_ai_share_bounds(ex):
    bad = []
    for r in ex['roles']:
        ai = r.get('ai')
        if not isinstance(ai, dict):
            bad.append((r['id'], 'no ai'))
            continue
        lo, hi = ai.get('share_min'), ai.get('share_max')
        if not isinstance(lo, (int, float)) or not isinstance(hi, (int, float)) or not (0 <= lo <= hi <= 100):
            bad.append((r['id'], lo, hi))
    assert not bad, bad


def test_roles_responsibilities_non_empty(ex):
    bad = [r['id'] for r in ex['roles'] if not r.get('responsibilities')]
    assert not bad, bad


def test_every_export_fact_id_exists_in_facts_export(ex):
    fids = {f['id'] for f in ex['facts']}
    bad = []
    for k in EXPORTS:
        if k in ('facts', 'sources'):
            continue
        for r in ex[k]:
            assert isinstance(r.get('fact_ids'), list), (k, r.get('id'))
            bad += [(k, r['id'], f) for f in r['fact_ids'] if f not in fids]
    assert not bad, bad[:20]


def test_sources_export_facts_exist_and_sid_consistent(ex):
    fsid = {f['id']: f['sid'] for f in ex['facts']}
    bad = [(s['sid'], f) for s in ex['sources'] for f in s.get('facts', []) if fsid.get(f) != s['sid']]
    assert not bad, bad[:20]
    sids = {s['sid'] for s in ex['sources']}
    assert not [f for f, s in fsid.items() if s not in sids]


def test_fact_trust_tier_matches_its_source(ex):
    tier = {s['sid']: s['trust_tier'] for s in ex['sources']}
    bad = [f['id'] for f in ex['facts'] if f['trust_tier'] != tier[f['sid']]]
    assert not bad, bad[:20]


def _records(ex):
    return [(k, r) for k in EXPORTS if k not in ('facts', 'sources') for r in ex[k]]


def _expected_floor(r, fact_tier):
    tiers = [fact_tier[f] for f in r['fact_ids']]
    return max(tiers, key=lambda t: RANK[t]) if tiers else None


def test_trust_floor_recomputed_sample_of_20(ex):
    src_tier = {s['sid']: s['trust_tier'] for s in ex['sources']}
    fact_tier = {f['id']: src_tier[f['sid']] for f in ex['facts']}   # via sources, not the fact's own copy
    recs = [x for x in _records(ex) if x[1]['fact_ids']]
    sample = random.Random(20261220).sample(recs, min(20, len(recs)))
    bad = [(k, r['id'], r.get('trust_floor'), _expected_floor(r, fact_tier)) for k, r in sample
           if r.get('trust_floor') != _expected_floor(r, fact_tier)]
    assert not bad, bad


def test_trust_floor_all_records(ex):
    src_tier = {s['sid']: s['trust_tier'] for s in ex['sources']}
    fact_tier = {f['id']: src_tier[f['sid']] for f in ex['facts']}
    bad = [(k, r['id']) for k, r in _records(ex) if r.get('trust_floor') != _expected_floor(r, fact_tier)]
    assert not bad, bad[:20]


def test_trust_floor_mixed_tiers_picks_best():
    """Boundary: A+C -> A, B+C -> B, C only -> C, none -> None (best, not worst)."""
    ft = {'a': 'A', 'b': 'B', 'c': 'C'}
    assert _expected_floor({'fact_ids': ['c', 'a']}, ft) == 'A'
    assert _expected_floor({'fact_ids': ['c', 'b']}, ft) == 'B'
    assert _expected_floor({'fact_ids': ['c']}, ft) == 'C'
    assert _expected_floor({'fact_ids': []}, ft) is None


def test_badge_reported_iff_floor_c(ex):
    stype = {f['id']: f.get('source_type') for f in ex['facts']}
    bad = []
    for k, r in _records(ex):
        b, fl = r.get('badge'), r.get('trust_floor')
        if fl != 'C':
            if b is not None:
                bad.append((k, r['id'], fl, b))
            continue
        want = 'sentiment' if r['fact_ids'] and all(stype[f] == 'social' for f in r['fact_ids']) else 'reported'
        if b != want:
            bad.append((k, r['id'], fl, b, want))
    assert not bad, bad[:20]


def test_badge_values_limited(ex):
    assert {r.get('badge') for _, r in _records(ex)} <= {None, 'reported', 'sentiment'}


def test_graph_trust_floor_matches_exports(ex, nodes):
    bad = [(k, r['id']) for k, r in _records(ex) if nodes[r['id']].get('trust_floor') != r.get('trust_floor')]
    assert not bad, bad[:20]


def test_lesson_theme_in_settled_list(ex):
    bad = [(l['id'], l.get('theme')) for l in ex['lessons'] if l.get('theme') not in THEMES]
    assert not bad, bad[:20]


def test_lesson_field_names(ex):
    bad = [l['id'] for l in ex['lessons'] if not all(k in l for k in ('statement', 'evidence', 'implication'))]
    assert not bad, bad[:20]


def test_cost_items_ordered_and_in_phase(ex, out_edges, nodes):
    bad = []
    for c in ex['costs']:
        ph = out_edges[c['id']]['IN_PHASE']
        if len(ph) != 1 or nodes[ph[0]]['type'] != 'Phase':
            bad.append((c['id'], 'phase', ph))
        lo, hi = c.get('min_inr'), c.get('max_inr')
        if lo is not None and hi is not None and lo > hi:
            bad.append((c['id'], lo, hi))
    assert not bad, bad


# ------------------------------------------------------------------ Superseded facts
def test_superseded_facts_removed_from_graph(nodes, ex):
    raw = research_facts()
    sup = {s for f in raw for s in f.get('supersedes', [])}
    if not sup:
        pytest.skip('no hardening facts with "supersedes" exist yet in research/ws*.json')
    fids = {f['id'] for f in ex['facts']}
    still = sorted(i for i in sup if 'fact:' + i in nodes or i in fids)
    assert not still, still
    leaked = [(n['id'], f) for n in nodes.values() for f in n['fact_ids'] if f in sup]
    assert not leaked, leaked[:20]
    # the superseding facts themselves must be kept (unless otherwise excluded)
    assert any(f['id'] in fids for f in raw if f.get('supersedes'))


# ------------------------------------------------------------------ knowledge-base.md
def test_knowledge_base_mentions_every_requirement_and_role(ex):
    with open(os.path.join(KG, 'knowledge-base.md'), encoding='utf8') as f:
        kb = f.read()
    missing = [r['label'] for k in ('requirements', 'roles') for r in ex[k] if r['label'] not in kb]
    assert not missing, missing


def test_validation_report_has_no_fail():
    with open(os.path.join(KG, 'validation-report.md'), encoding='utf8') as f:
        txt = f.read()
    assert not re.search(r'\|\s*fail\s*\|', txt, re.I), 'validation-report.md lists a failing check'


# ------------------------------------------------------------------ URL normalisation
@pytest.mark.parametrize('variant', [
    'http://example.org/a/b', 'https://example.org/a/b', 'https://www.example.org/a/b',
    'https://example.org/a/b/', 'HTTPS://WWW.Example.org/a/b/', '  https://example.org/a/b#frag ',
])
def test_norm_url_variants_collapse(bk, variant):
    assert bk.norm_url(variant) == bk.norm_url('https://example.org/a/b')


def test_norm_url_keeps_distinct_paths_and_hosts(bk):
    assert bk.norm_url('https://example.org/a') != bk.norm_url('https://example.org/b')
    assert bk.norm_url('https://example.org/a') != bk.norm_url('https://sub.example.org/a')
    assert bk.norm_url('https://example.org/a?x=1') != bk.norm_url('https://example.org/a?x=2')


def _indep_norm(u):
    u = u.strip().lower()
    u = re.sub(r'^https?://', '', u)
    if u.startswith('www.'):
        u = u[4:]
    return u.split('#')[0].rstrip('/')


def test_no_two_sources_share_normalised_url(ex):
    c = Counter(_indep_norm(s['url']) for s in ex['sources'] if s.get('url'))
    dup = [u for u, n in c.items() if n > 1]
    assert not dup, dup[:20]


def test_facts_with_equivalent_urls_share_one_source(ex):
    by = defaultdict(set)
    for f in ex['facts']:
        if f.get('source_url'):
            by[_indep_norm(f['source_url'])].add(f['sid'])
    bad = {u: s for u, s in by.items() if len(s) > 1}
    assert not bad, list(bad.items())[:10]


# ------------------------------------------------------------------ WS id range expansion
def test_expand_range_only_existing_ids(bk):
    known = {'WS3-028', 'WS3-030', 'WS3-032', 'WS3-099'}
    assert bk.expand_ids('see WS3-028..032', known) == ['WS3-028', 'WS3-030', 'WS3-032']


def test_expand_range_single_and_dedup(bk):
    known = {'WS1-001', 'WS1-002'}
    assert bk.expand_ids('WS1-001; WS1-001..002 and WS1-002', known) == ['WS1-001', 'WS1-002']


def test_expand_range_nothing_known(bk):
    assert bk.expand_ids('WS3-028..032', set()) == []
    assert bk.expand_ids('', {'WS3-028'}) == []


def test_expand_range_reversed_is_empty(bk):
    assert bk.expand_ids('WS3-032..028', {'WS3-028', 'WS3-030', 'WS3-032'}) == []


def test_expand_range_boundary_width(bk):
    known = {f'WS9-{k:03d}' for k in range(0, 200)}
    assert len(bk.expand_ids('WS9-001..061', known)) == 61       # width 60: allowed
    assert bk.expand_ids('WS9-001..062', known) == []             # width 61: rejected


def test_expand_range_does_not_cross_workstreams(bk):
    assert bk.expand_ids('WS3-028..030', {'WS4-028', 'WS4-029'}) == []


def test_curated_and_research_ranges_expand_to_existing_ids(bk, ex):
    known = {f['id'] for f in ex['facts']}
    texts = []
    for p in glob.glob(os.path.join(KG, 'curated', '*.json')) + glob.glob(os.path.join(ROOT, 'research', 'ws*.json')):
        with open(p, encoding='utf8') as f:
            texts += re.findall(r'WS\d+-\d+v?\.\.\d+', f.read())
    if not texts:
        pytest.skip('no WSn-aaa..bbb ranges in curated/research files')
    for t in set(texts):
        got = bk.expand_ids(t, known)
        assert set(got) <= known, t
        m = re.match(r'WS(\d+)-(\d+)v?\.\.(\d+)', t)
        a, b = int(m.group(2)), int(m.group(3))
        assert all(m.group(1) == g.split('-')[0][2:] and a <= int(g.split('-')[1]) <= b for g in got), t
