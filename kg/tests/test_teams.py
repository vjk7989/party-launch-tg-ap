"""Tests for the WS15 teams sub-task: Team nodes / IN_TEAM edges, 19 new roles, AI-share corrections, role tree
re-parenting, and builder robustness against non-list research/ws*.json files. See kg/SCHEMA.md "Teams".

Run from G:\\kparty:   python -m pytest -q -p no:cacheprovider kg/tests
Stdlib + pytest only. Output tests read kg/graph.json and kg/exports/*.json; unit tests run Build on synthetic
inputs in tmp_path by monkeypatching the module's ROOT/KG (no production file is touched).
"""
import importlib.util
import json
import os
from collections import defaultdict

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(KG)
BUILDER = os.path.join(KG, 'build_kg.py')

TEAM_IDS = ['team:front-end', 'team:back-end', 'team:technical', 'team:marketing', 'team:sales-growth',
            'team:analysis', 'team:legal', 'team:finance']
N_ROLES = 66
NULL_COST_NEW = {'role:brand-manager', 'role:fact-check-lead', 'role:alliances-lead', 'role:candidate-coordinator'}
AI_FIX = {'role:fundraising': (10, 25), 'role:accountant': (40, 60), 'role:it-cell': (25, 45)}
AI_NOTE = ['role:video-editor', 'role:graphic-designer', 'role:strategist']


def jl(*parts):
    with open(os.path.join(*parts), encoding='utf8') as f:
        return json.load(f)


def load(*parts):
    return jl(KG, *parts)


@pytest.fixture(scope='module')
def teams():
    return load('exports', 'teams.json')


@pytest.fixture(scope='module')
def roles():
    return load('exports', 'roles.json')


@pytest.fixture(scope='module')
def role_by_id(roles):
    return {r['id']: r for r in roles}


@pytest.fixture(scope='module')
def fact_ids():
    return {f['id'] for f in load('exports', 'facts.json')}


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
def proposal():
    return jl(ROOT, 'research', 'proposal-ws15-teams.json')


@pytest.fixture(scope='module')
def ws15_ids():
    return {f['id'] for f in jl(ROOT, 'research', 'ws15-teams.json')}


@pytest.fixture(scope='module')
def new_ids(proposal):
    return [r['id'] for r in proposal['new_roles']]


@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_teams_under_test', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


# ============================================================ AC1: exports/teams.json
def test_ac1_exactly_eight_teams_in_order_set(teams):
    assert sorted(t['id'] for t in teams) == sorted(TEAM_IDS)
    assert len(teams) == 8


def test_ac1_team_required_fields(teams, fact_ids):
    bad = []
    for t in teams:
        if not (isinstance(t.get('label'), str) and t['label'].strip()): bad.append((t['id'], 'label'))
        if not (isinstance(t.get('description'), str) and t['description'].strip()): bad.append((t['id'], 'description'))
        if not t.get('fact_ids'): bad.append((t['id'], 'no fact_ids'))
        bad += [(t['id'], 'missing fact', f) for f in t.get('fact_ids', []) if f not in fact_ids]
        if not t.get('role_ids'): bad.append((t['id'], 'no role_ids'))
        if 'trust_floor' not in t or t['trust_floor'] not in ('A', 'B', 'C'): bad.append((t['id'], 'trust_floor', t.get('trust_floor')))
    assert not bad, bad


def test_ac1_role_ids_partition_all_roles(teams, roles):
    all_ids = [x for t in teams for x in t['role_ids']]
    dup = sorted({x for x in all_ids if all_ids.count(x) > 1})
    assert not dup, dup                                   # no role in two teams
    assert set(all_ids) == {r['id'] for r in roles}       # union = all roles
    assert len(all_ids) == N_ROLES


def test_ac1_team_role_ids_exist_as_roles(teams, role_by_id):
    bad = [(t['id'], x) for t in teams for x in t['role_ids'] if x not in role_by_id]
    assert not bad, bad


def test_ac1_graph_in_team_edges_match_export(teams, graph, nodes):
    edges = {(e['from'], e['to']) for e in graph['edges'] if e['type'] == 'IN_TEAM'}
    exp = {(x, t['id']) for t in teams for x in t['role_ids']}
    assert edges == exp, sorted(edges ^ exp)[:20]
    assert all(nodes[a]['type'] == 'Role' and nodes[b]['type'] == 'Team' for a, b in edges)


def test_ac1_every_graph_role_has_exactly_one_in_team(nodes, out_edges):
    bad = [(i, out_edges[i]['IN_TEAM']) for i, n in nodes.items() if n['type'] == 'Role' and len(out_edges[i]['IN_TEAM']) != 1]
    assert not bad, bad


def test_ac1_team_nodes_in_graph_match_export(teams, nodes):
    g = {i: n for i, n in nodes.items() if n['type'] == 'Team'}
    assert set(g) == {t['id'] for t in teams}
    bad = [t['id'] for t in teams if g[t['id']]['label'] != t['label'] or sorted(g[t['id']]['fact_ids']) != sorted(t['fact_ids'])]
    assert not bad, bad


def test_ac1_team_supported_by_edges_match_fact_ids(teams, out_edges):
    bad = [t['id'] for t in teams if set(out_edges[t['id']]['SUPPORTED_BY']) != {'fact:' + f for f in t['fact_ids']}]
    assert not bad, bad


def test_ac1_curated_teams_match_export(teams):
    cur = load('curated', 'roles.json')
    assert [t['id'] for t in cur['teams']] == TEAM_IDS
    cur_team = {r['id']: r['team'] for r in cur['roles']}
    exp = {x: t['id'] for t in teams for x in t['role_ids']}
    assert cur_team == exp


# ============================================================ AC2: roles.json team + new roles
def test_ac2_every_role_has_team_and_matching_label(roles, teams):
    lab = {t['id']: t['label'] for t in teams}
    bad = [(r['id'], r.get('team'), r.get('team_label')) for r in roles
           if r.get('team') not in lab or r.get('team_label') != lab[r['team']]]
    assert not bad, bad


def test_ac2_role_team_agrees_with_teams_role_ids(roles, teams):
    member = {x: t['id'] for t in teams for x in t['role_ids']}
    bad = [r['id'] for r in roles if member.get(r['id']) != r['team']]
    assert not bad, bad


def test_ac2_nineteen_new_roles_present(new_ids, role_by_id):
    assert len(new_ids) == 19 and len(set(new_ids)) == 19
    missing = [i for i in new_ids if i not in role_by_id]
    assert not missing, missing


def test_ac2_new_roles_responsibilities_at_least_three(new_ids, role_by_id):
    bad = [(i, len(role_by_id[i].get('responsibilities') or [])) for i in new_ids
           if len(role_by_id[i].get('responsibilities') or []) < 3
           or not all(isinstance(s, str) and s.strip() for s in role_by_id[i]['responsibilities'])]
    assert not bad, bad


def test_ac2_new_roles_headcount_present(new_ids, role_by_id):
    bad = [i for i in new_ids if not isinstance(role_by_id[i].get('headcount'), dict)
           or not {'lean', 'launch', 'election'} <= set(role_by_id[i]['headcount'])]
    assert not bad, bad


def test_ac2_new_roles_ai_block(new_ids, role_by_id, fact_ids):
    bad = []
    for i in new_ids:
        ai = role_by_id[i].get('ai')
        if not isinstance(ai, dict):
            bad.append((i, 'no ai')); continue
        lo, hi = ai.get('share_min'), ai.get('share_max')
        if not all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (lo, hi)) or not (0 <= lo <= hi <= 100):
            bad.append((i, 'share', lo, hi))
        if ai.get('is_estimate') is not True: bad.append((i, 'is_estimate'))
        if not (isinstance(ai.get('basis'), str) and ai['basis'].strip()): bad.append((i, 'basis'))
        if not ai.get('fact_ids'): bad.append((i, 'no ai.fact_ids'))
        bad += [(i, 'missing fact', f) for f in ai.get('fact_ids', []) if f not in fact_ids]
    assert not bad, bad


def test_ac2_all_roles_ai_fact_ids_exist(roles, fact_ids):
    bad = [(r['id'], f) for r in roles for f in (r.get('ai') or {}).get('fact_ids', []) if f not in fact_ids]
    assert not bad, bad


def test_ac2_new_roles_null_cost_is_exactly_the_allowed_set(new_ids, role_by_id):
    null = {i for i in new_ids if role_by_id[i].get('monthly_cost_inr') is None}
    assert null == NULL_COST_NEW
    assert all('monthly_cost_inr' in role_by_id[i] for i in new_ids)   # key present even when null


def test_ac2_new_roles_cost_ranges_ordered(new_ids, role_by_id):
    bad = []
    for i in new_ids:
        c = role_by_id[i].get('monthly_cost_inr')
        if c is None: continue
        if not isinstance(c, dict) or not c: bad.append((i, c)); continue
        for k, v in c.items():
            if not isinstance(v, dict) or not all(isinstance(v.get(x), (int, float)) for x in ('min', 'max')) \
                    or not (0 <= v['min'] <= v['max']):
                bad.append((i, k, v))
    assert not bad, bad


def test_ac2_null_cost_new_roles_have_no_salary_band_and_cost_basis(role_by_id):
    bad = [i for i in NULL_COST_NEW if role_by_id[i].get('salary_band') is not None or not role_by_id[i].get('cost_basis')]
    assert not bad, bad


def test_ac2_new_roles_team_and_group_match_proposal(proposal, role_by_id):
    bad = [r['id'] for r in proposal['new_roles']
           if role_by_id[r['id']]['team'] != r['team'] or role_by_id[r['id']]['group'] != r['group']]
    assert not bad, bad


# ============================================================ AC3: role tree
def test_ac3_single_root_president(roles):
    roots = [r['id'] for r in roles if not r.get('reports_to')]
    assert roots == ['role:president']


def test_ac3_every_reports_to_exists(role_by_id):
    bad = [(i, r['reports_to']) for i, r in role_by_id.items() if r.get('reports_to') and r['reports_to'] not in role_by_id]
    assert not bad, bad


def test_ac3_no_self_report_and_no_cycles(role_by_id):
    bad = []
    for i in role_by_id:
        seen, cur = set(), i
        while cur is not None:
            if cur in seen:
                bad.append(i); break
            seen.add(cur); cur = role_by_id[cur].get('reports_to')
        else:
            if 'role:president' not in seen: bad.append((i, 'not under president'))
    assert not bad, bad


@pytest.mark.parametrize('rid', ['role:web-dev', 'role:ux-designer'])
def test_ac3_reparented_to_tech_lead(rid, role_by_id, out_edges):
    assert role_by_id[rid]['reports_to'] == 'role:tech-lead'
    assert out_edges[rid]['REPORTS_TO'] == ['role:tech-lead']


def test_ac3_tech_lead_reports_into_tree(role_by_id):
    assert role_by_id['role:tech-lead'].get('reports_to') in role_by_id


# ============================================================ AC4: AI corrections
@pytest.mark.parametrize('rid,lo,hi', [(k, *v) for k, v in AI_FIX.items()])
def test_ac4_ai_share_corrected_and_cites_ws15(rid, lo, hi, role_by_id, ws15_ids, fact_ids):
    ai = role_by_id[rid]['ai']
    assert (ai['share_min'], ai['share_max']) == (lo, hi)
    ws15 = [f for f in ai['fact_ids'] if f in ws15_ids]
    assert ws15, ai['fact_ids']
    assert all(f in fact_ids for f in ws15)
    assert ai.get('basis', '').strip()


@pytest.mark.parametrize('rid', list(AI_FIX))
def test_ac4_corrected_role_node_supported_by_ws15_fact(rid, out_edges, ws15_ids):
    assert any(f[len('fact:'):] in ws15_ids for f in out_edges[rid]['SUPPORTED_BY'])


@pytest.mark.parametrize('rid', AI_NOTE)
def test_ac4_ai_note_present(rid, role_by_id):
    note = role_by_id[rid]['ai'].get('note')
    assert isinstance(note, str) and note.strip()


# ============================================================ AC5: builder robustness (synthetic)
def F(fid, url='https://example.org/a', **kw):
    return {'id': fid, 'section': 't', 'claim': f'claim {fid}', 'value': 'v', 'unit': 'text', 'state': 'IN', 'year': 2026,
            'source_title': 'T ' + fid, 'source_url': url, 'publisher': 'P', 'source_type': 'official', 'accessed': '2026-12-20',
            'confidence': 'high', 'notes': '', **kw}


@pytest.fixture
def env(tmp_path, bk, monkeypatch):
    """make({filename: obj}) writes research files (ws9-compliance.json always) and returns Build after load_facts()."""
    (tmp_path / 'research').mkdir(); (tmp_path / 'kg' / 'curated').mkdir(parents=True)
    monkeypatch.setattr(bk, 'ROOT', str(tmp_path)); monkeypatch.setattr(bk, 'KG', str(tmp_path / 'kg'))

    def w(path, obj):
        with open(path, 'w', encoding='utf8') as f: json.dump(obj, f)

    def make(files, ws9=()):
        w(tmp_path / 'research' / 'ws9-compliance.json', list(ws9))
        for name, obj in files.items(): w(tmp_path / 'research' / name, obj)
        b = bk.Build(); b.load_facts(); return b
    make.w = w; make.tmp = tmp_path
    return make


def test_ac5_dict_research_file_is_skipped(env):
    prop = {'teams': [], 'new_roles': [{'id': 'role:x'}], 'role_team': {}, 'suggested_reparent': {}}
    b = env({'ws15-proposal.json': prop, 'ws99-synthetic.json': [F('A-1')]})
    assert 'A-1' in b.F
    assert set(b.raw) == {'A-1'}


def test_ac5_empty_dict_research_file_is_skipped(env):
    b = env({'ws98-empty.json': {}, 'ws99-synthetic.json': [F('A-1')]})
    assert set(b.raw) == {'A-1'}


def test_ac5_dict_shaped_like_a_fact_is_not_ingested(env):
    """A single fact object (dict) is not a fact list: skipped rather than iterated over its keys."""
    b = env({'ws97-onefact.json': F('B-1'), 'ws99-synthetic.json': [F('A-1')]})
    assert 'B-1' not in b.raw and 'A-1' in b.raw


def test_ac5_only_dict_files_besides_empty_ws9(env):
    b = env({'ws15-proposal.json': {'teams': []}})
    assert b.raw == {} and b.F == {}


def test_ac5_empty_list_file_ok(env):
    b = env({'ws99-synthetic.json': []}, ws9=[F('A-1')])
    assert 'A-1' in b.raw


def test_ac5_real_research_dir_has_proposal_outside_ws_glob():
    """The real proposal is a dict and must not match research/ws*.json (SCHEMA: Teams)."""
    import glob
    for p in glob.glob(os.path.join(ROOT, 'research', 'ws*.json')):
        assert isinstance(jl(p), list), p
    assert isinstance(jl(ROOT, 'research', 'proposal-ws15-teams.json'), dict)


# ------------------------------------------------------------ synthetic roles(): team wiring and error path
def _roles_env(env, roles, teams=None):
    b = env({'ws99-synthetic.json': [F('A-1'), F('A-2', url='https://example.org/b')]})
    cur = {'groups': [{'id': 'grp:g', 'label': 'G'}],
           'teams': teams if teams is not None else [{'id': 'team:t', 'label': 'T', 'description': 'd', 'fact_ids': ['A-1']}],
           'roles': roles}
    env.w(env.tmp / 'kg' / 'curated' / 'roles.json', cur)
    b.roles(); return b


def R(rid, team='team:t', reports_to=None, **kw):
    return {'id': rid, 'name': rid, 'group': 'grp:g', 'reports_to': reports_to, 'responsibilities': ['a', 'b', 'c'],
            'fact_ids': ['A-1'], 'team': team, **kw}


AI = {'share_min': 10, 'share_max': 20, 'automate': [], 'augment': [], 'human': [], 'tools': [], 'basis': 'b', 'fact_ids': ['A-2']}


def test_roles_unit_team_edge_and_label(env):
    b = _roles_env(env, [R('role:p', ai=AI, headcount={'lean': '1', 'launch': '1', 'election': '1'}, monthly_cost_inr=None)])
    n = b.nodes['role:p']
    assert n['team'] == 'team:t' and n['team_label'] == 'T'
    assert ('role:p', 'team:t', 'IN_TEAM') in b.edges
    assert n['monthly_cost_inr'] is None and n['salary_band'] is None
    assert n['ai']['is_estimate'] is True and n['ai']['fact_ids'] == ['A-2']
    assert not [e for e in b.err if 'team' in e]


def test_roles_unit_unknown_team_is_error_not_crash(env):
    b = _roles_env(env, [R('role:p', team='team:nope', ai=AI, headcount={'lean': '1', 'launch': '1', 'election': '1'})])
    assert any('unknown team' in e and 'role:p' in e for e in b.err)
    assert b.nodes['role:p']['team_label'] is None
    assert not [e for e in b.edges if e[2] == 'IN_TEAM']


def test_roles_unit_cost_present_band_from_launch_note(env):
    cost = {'lean': {'min': 1, 'max': 2, 'note': 'Rs 1-2'}, 'launch': {'min': 3, 'max': 4, 'note': 'Rs 3-4'},
            'election': {'min': 5, 'max': 6, 'note': 'Rs 5-6'}}
    b = _roles_env(env, [R('role:p', ai=AI, headcount={'lean': '1', 'launch': '1', 'election': '1'}, monthly_cost_inr=cost)])
    assert b.nodes['role:p']['monthly_cost_inr'] == cost and b.nodes['role:p']['salary_band'] == 'Rs 3-4'
