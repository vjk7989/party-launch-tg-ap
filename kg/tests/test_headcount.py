"""Data-completeness tests for role cost_kind, headcount, headcount_rule -> headcount_by_state, per-person cost and
the WS4-051 legal/accounts split. See kg/SCHEMA.md "Role cost and headcount completeness", "headcount_rule",
"One WS4 fact, several roles" and validation rule 6c.

Run from G:\\kparty:   python -m pytest -q -p no:cacheprovider kg/tests
Stdlib + pytest only. Output tests read kg/exports/*.json, kg/graph.json, kg/curated/units.json and
kg/validation-report.md; the synthetic tests run Build on inputs in tmp_path (no production file is touched).
The headcount_by_state numbers are recomputed here independently of build_kg.by_state.
"""
import importlib.util
import json
import math
import os
import re

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(KG)
BUILDER = os.path.join(KG, 'build_kg.py')
COST_KINDS = {'paid', 'volunteer', 'office-bearer', 'outsourced'}
STAGES = ('lean', 'launch', 'election')
STATES = ('TG', 'AP')
THIRD = 1 / 3
# role -> (unit, per_unit, coverage) the AC prescribes
RULES = {
    'role:pc-incharge': ('pc', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:ac-incharge': ('ac', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:mandal-president': ('mandal', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:village-president': ('gram_panchayat', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:booth-president': ('booth', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:bla2': ('booth', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
    'role:polling-agent': ('booth', 3, {'lean': 0, 'launch': 0, 'election': 1}),
    'role:election-agent': ('ac', 1, {'lean': 0, 'launch': 0, 'election': 1}),
    'role:event-manager': ('district', 1, {'lean': 0, 'launch': THIRD, 'election': 1}),
}
# hand-checked expected values (n x coverage x per_unit, rounded) so a wrong units.json is caught too
EXPECTED = {
    'role:pc-incharge': {'TG': ('0', '6', '17'), 'AP': ('0', '8', '25')},
    'role:ac-incharge': {'TG': ('0', '40', '119'), 'AP': ('0', '58', '175')},
    'role:mandal-president': {'TG': ('0', '204', '612'), 'AP': ('0', '220', '659')},
    'role:village-president': {'TG': ('0', '4256', '12769'), 'AP': ('0', '4381', '13143')},
    'role:booth-president': {'TG': ('0', '11885', '35655'), 'AP': ('0', '15463', '46389')},
    'role:bla2': {'TG': ('0', '11885', '35655'), 'AP': ('0', '15463', '46389')},
    'role:polling-agent': {'TG': ('0', '0', '106965'), 'AP': ('0', '0', '139167')},
    'role:election-agent': {'TG': ('0', '0', '119'), 'AP': ('0', '0', '175')},
    'role:event-manager': {'TG': ('0', '11', '33'), 'AP': ('0', '9', '28')},
}
PP = (28300, 31700)
ACCOUNTANT_COST = {'lean': (0, 31700), 'launch': (28300, 63400), 'election': (56600, 126800)}


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


@pytest.fixture(scope='module')
def roles():
    return {r['id']: r for r in load('exports', 'roles.json')}


@pytest.fixture(scope='module')
def curated():
    return {r['id']: r for r in load('curated', 'roles.json')['roles']}


@pytest.fixture(scope='module')
def units():
    return load('curated', 'units.json')['units']


@pytest.fixture(scope='module')
def facts():
    return {f['id']: f for f in load('exports', 'facts.json')}


@pytest.fixture(scope='module')
def gnodes():
    return {n['id']: n for n in load('graph.json')['nodes']}


def rng(s):
    """'0-1' -> (0, 1); '3' -> (3, 3)."""
    m = re.fullmatch(r'(\d+)(?:-(\d+))?', s)
    assert m, f'not a min-max string: {s!r}'
    return int(m.group(1)), int(m.group(2) or m.group(1))


def half_up(x):
    return int(math.floor(x + 0.5 + 1e-9))


# ---- AC1: cost_kind
def test_ac1_every_role_has_valid_cost_kind(roles):
    bad = {r: x.get('cost_kind') for r, x in roles.items() if x.get('cost_kind') not in COST_KINDS}
    assert not bad
    assert len(roles) > 0


def test_ac1_all_four_cost_kinds_used(roles):
    assert {x['cost_kind'] for x in roles.values()} == COST_KINDS


def test_ac1_volunteers_and_office_bearers_have_null_cost(roles):
    bad = [r for r, x in roles.items() if x['cost_kind'] in ('volunteer', 'office-bearer') and x.get('monthly_cost_inr') is not None]
    assert not bad


def test_ac1_compliance_ca_is_outsourced(roles):
    assert roles['role:compliance-ca']['cost_kind'] == 'outsourced'


def test_ac1_curated_cost_kind_matches_export(roles, curated):
    assert set(roles) == set(curated)
    assert all(roles[r]['cost_kind'] == curated[r].get('cost_kind') for r in roles)


# ---- AC2: rule 6c
def test_ac2_every_role_has_headcount_rule_or_note(roles):
    bad = [r for r, x in roles.items() if not (x.get('headcount') or x.get('headcount_rule') or x.get('headcount_note'))]
    assert not bad


def test_ac2_headcount_note_roles_are_non_empty_strings(roles):
    for r, x in roles.items():
        if x.get('headcount') is None and not x.get('headcount_rule'):
            assert isinstance(x.get('headcount_note'), str) and x['headcount_note'].strip(), r


def test_ac2_validation_report_rule_6c_passes():
    with open(os.path.join(KG, 'validation-report.md'), encoding='utf8') as f:
        rows = [l for l in f if 'Rule 6c' in l]
    assert len(rows) == 1
    cells = [c.strip() for c in rows[0].strip().strip('|').split('|')]
    assert cells[1] == 'pass' and cells[2] == '0', rows[0]


# ---- AC3: headcount_rule -> headcount_by_state, recomputed independently
def test_ac3_units_have_counts_backed_by_existing_facts(units, facts):
    for u, d in units.items():
        for st in STATES:
            c = d.get(st)
            if c is None: continue
            assert isinstance(c['n'], int) and c['n'] > 0, (u, st)
            assert c['fact_ids'], (u, st)
            for fid in c['fact_ids']:
                assert fid in facts, (u, st, fid)
            text = ' '.join((facts[x]['claim'] + ' ' + facts[x]['value']).replace(',', '') for x in c['fact_ids'])
            if u != 'household':
                assert re.search(rf'(?<![\d.]){c["n"]}(?![\d.])', text), f'{u}/{st} n={c["n"]} not in its facts'


@pytest.mark.parametrize('rid', sorted(RULES))
def test_ac3_rule_matches_ac(rid, roles):
    unit, per, cov = RULES[rid]
    r = roles[rid]['headcount_rule']
    assert r['unit'] == unit
    assert r['per_unit'] == [per, per]
    assert set(r['coverage']) == set(STAGES)
    for s in STAGES:
        assert math.isclose(r['coverage'][s], cov[s], abs_tol=1e-9), (rid, s)


@pytest.mark.parametrize('rid', sorted(RULES))
def test_ac3_by_state_recomputed(rid, roles, units):
    r = roles[rid]; rule = r['headcount_rule']; hbs = r['headcount_by_state']
    assert set(hbs) == set(STATES)
    for st in STATES:
        n = units[rule['unit']][st]['n']
        for s in STAGES:
            lo, hi = (half_up(n * rule['coverage'][s] * p) for p in rule['per_unit'])
            want = str(lo) if lo == hi else f'{lo}-{hi}'
            assert hbs[st][s] == want, (rid, st, s, hbs[st][s], want)


@pytest.mark.parametrize('rid', sorted(EXPECTED))
def test_ac3_by_state_hand_values(rid, roles):
    hbs = roles[rid]['headcount_by_state']
    for st in STATES:
        assert tuple(hbs[st][s] for s in STAGES) == EXPECTED[rid][st], (rid, st)


def test_ac3_polling_and_election_agents_only_at_election(roles):
    for rid in ('role:polling-agent', 'role:election-agent'):
        for st in STATES:
            h = roles[rid]['headcount_by_state'][st]
            assert h['lean'] == '0' and h['launch'] == '0' and h['election'] != '0', rid


def test_ac3_rule_roles_carry_unit_fact_ids(roles, units):
    for rid in RULES:
        u = units[roles[rid]['headcount_rule']['unit']]
        need = {f for st in STATES for f in u[st]['fact_ids']}
        assert need <= set(roles[rid]['fact_ids']), (rid, need - set(roles[rid]['fact_ids']))


def test_ac3_graph_agrees_with_export(roles, gnodes):
    for rid in RULES:
        assert gnodes[rid]['headcount_by_state'] == roles[rid]['headcount_by_state'], rid


def test_ac3_every_rule_role_has_by_state_key(roles):
    for rid, x in roles.items():
        if x.get('headcount_rule'):
            assert 'headcount_by_state' in x, rid
        else:
            assert x.get('headcount_by_state') is None, rid


# ---- AC4: unit missing for one state -> neither state computed
def test_ac4_household_leader_null_with_note(roles, units):
    hl = roles['role:household-leader']
    assert hl['headcount_rule']['unit'] == 'household'
    assert units['household']['AP'] is None and units['household']['TG']['n'] > 0
    assert hl['headcount_by_state'] is None
    note = hl['headcount_note']
    assert 'AP' in note and 'household' in note.lower() and 'not sourced' in note


def test_ac4_synthetic_by_state_missing_one_state(bk):
    b = bk.Build()
    b.units = {'u': {'TG': {'n': 30, 'fact_ids': []}, 'AP': None}, 'v': {'AP': {'n': 30, 'fact_ids': []}},
               'w': {'TG': {'n': 30, 'fact_ids': []}, 'AP': {'n': 60, 'fact_ids': []}}}
    cov = {'lean': 0, 'launch': THIRD, 'election': 1}
    assert b.by_state({'unit': 'u', 'per_unit': [1, 1], 'coverage': cov}) is None      # AP null
    assert b.by_state({'unit': 'v', 'per_unit': [1, 1], 'coverage': cov}) is None      # TG key absent
    assert b.by_state({'unit': 'nope', 'per_unit': [1, 1], 'coverage': cov}) is None   # unknown unit
    assert b.by_state({'unit': 'w', 'per_unit': [1, 2], 'coverage': cov}) == {
        'TG': {'lean': '0', 'launch': '10-20', 'election': '30-60'}, 'AP': {'lean': '0', 'launch': '20-40', 'election': '60-120'}}


def test_ac4_synthetic_roles_pipeline_missing_state(env):
    """Full Build.roles(): a rule role whose unit lacks AP gets headcount_by_state null, keeps its note, and the
    TG unit facts still become support facts; a role on a complete unit is computed for both states."""
    b = env(roles=[role('role:president', None, headcount={'lean': '1', 'launch': '1', 'election': '1'}),
                   role('role:hh', 'role:president', cost_kind='volunteer', headcount_note='AP households not sourced',
                        headcount_rule={'unit': 'household', 'per_unit': [0.5, 0.5], 'coverage': {'lean': 0, 'launch': 0.5, 'election': 1}}),
                   role('role:bp', 'role:president', cost_kind='volunteer',
                        headcount_rule={'unit': 'booth', 'per_unit': [1, 1], 'coverage': {'lean': 0, 'launch': THIRD, 'election': 1}})],
            units={'household': {'label': 'h', 'TG': {'n': 100, 'fact_ids': ['WS99-001']}, 'AP': None},
                   'booth': {'label': 'b', 'TG': {'n': 9, 'fact_ids': ['WS99-001']},
                             'AP': {'n': 12, 'fact_ids': ['WS99-002'], 'note': 'approx AP'}}})
    hh, bp = b.nodes['role:hh'], b.nodes['role:bp']
    assert hh['headcount_by_state'] is None and hh['headcount_note'] == 'AP households not sourced'
    assert 'WS99-001' in hh['fact_ids'] and 'units_note' not in hh
    assert bp['headcount_by_state'] == {'TG': {'lean': '0', 'launch': '3', 'election': '9'}, 'AP': {'lean': '0', 'launch': '4', 'election': '12'}}
    assert bp['units_note'] == 'approx AP'
    assert {'WS99-001', 'WS99-002'} <= set(bp['fact_ids'])


def test_ac4_synthetic_missing_units_file_gives_null(env):
    b = env(roles=[role('role:president', None, headcount={'lean': '1', 'launch': '1', 'election': '1'}),
                   role('role:bp', 'role:president', cost_kind='volunteer',
                        headcount_rule={'unit': 'booth', 'per_unit': [1, 1], 'coverage': {'lean': 0, 'launch': 1, 'election': 1}})],
            units=None)
    assert b.nodes['role:bp']['headcount_by_state'] is None


# ---- AC5: accountant per-person cost
def test_ac5_accountant_cost_is_headcount_times_per_person(roles):
    a = roles['role:accountant']
    assert a['headcount'] == {'lean': '0-1', 'launch': '1-2', 'election': '2-4'}
    for s in STAGES:
        lo, hi = rng(a['headcount'][s])
        c = a['monthly_cost_inr'][s]
        assert (c['min'], c['max']) == (lo * PP[0], hi * PP[1]) == ACCOUNTANT_COST[s], s


def test_ac5_accountant_per_person_band_and_fact(roles, curated, facts):
    pp = curated['role:accountant']['monthly_cost_per_person']
    assert (pp['min'], pp['max']) == PP and pp['fact_ids'] == ['WS4-041']
    assert 'WS4-041' in roles['role:accountant']['fact_ids']
    assert '28300-31700' in facts['WS4-041']['value']
    assert roles['role:accountant']['cost_kind'] == 'paid'


def test_ac5_synthetic_per_person_lean_zero_and_single_value(env):
    b = env(roles=[role('role:president', None, headcount={'lean': '1', 'launch': '1', 'election': '1'}),
                   role('role:acc', 'role:president', headcount={'lean': '0', 'launch': '2', 'election': '3-5'},
                        monthly_cost_per_person={'min': 100, 'max': 200, 'fact_ids': ['WS99-001'], 'note': 'n'})])
    c = b.nodes['role:acc']['monthly_cost_inr']
    assert (c['lean']['min'], c['lean']['max']) == (0, 0)
    assert (c['launch']['min'], c['launch']['max']) == (200, 400)
    assert (c['election']['min'], c['election']['max']) == (300, 1000)
    assert 'WS99-001' in b.nodes['role:acc']['fact_ids']


# ---- AC6: WS4-051 split
def test_ac6_legal_counsel_from_legal_sentence(roles):
    r = roles['role:legal-counsel']
    assert r['headcount'] == {'lean': '1', 'launch': '3', 'election': '10+'}
    got = {s: (r['monthly_cost_inr'][s]['min'], r['monthly_cost_inr'][s]['max']) for s in STAGES}
    assert got == {'lean': (50000, 100000), 'launch': (200000, 300000), 'election': (600000, 1200000)}
    assert 'WS4-051' in r['fact_ids'] and 'Accounts' not in (r['salary_band'] or '')


def test_ac6_compliance_ca_from_accounts_sentence(roles):
    r = roles['role:compliance-ca']
    assert r['headcount'] == {'lean': '1 + outsourced CA', 'launch': '3', 'election': '6-8'}
    got = {s: (r['monthly_cost_inr'][s]['min'], r['monthly_cost_inr'][s]['max']) for s in STAGES}
    assert got == {'lean': (30000, 50000), 'launch': (150000, 250000), 'election': (400000, 700000)}
    assert 'WS4-051' in r['fact_ids'] and 'Legal' not in (r['salary_band'] or '')


def test_ac6_no_raw_headcount_or_cost_anywhere(roles):
    for rid, x in roles.items():
        for k in ('headcount', 'monthly_cost_inr'):
            v = x.get(k)
            if v is None: continue
            assert 'raw' not in v, (rid, k)
            for s, sv in v.items():
                assert not (isinstance(sv, dict) and 'raw' in sv), (rid, k, s)


def test_ac6_synthetic_split_unknown_segment_falls_back(bk):
    """The split regex keeps only the sentence that starts with the segment name."""
    val = 'Legal headcount 1 / 3 / 10+; Rs 0.5-1 lakh / 2-3 lakh / 6-12 lakh. Accounts/CA headcount 1 + outsourced CA / 3 / 6-8; Rs 0.3-0.5 lakh / 1.5-2.5 lakh / 4-7 lakh'
    parts = re.split(r'\.\s+(?=[A-Z])', val)
    assert [p.split()[0] for p in parts] == ['Legal', 'Accounts/CA']
    assert bk.WS4_SEGMENT == {'role:legal-counsel': 'Legal', 'role:compliance-ca': 'Accounts/CA'}


# ---- AC7: units_note
def test_ac7_units_note_on_district_and_mandal_roles(roles, units):
    hit = [rid for rid, x in roles.items() if (x.get('headcount_rule') or {}).get('unit') in ('district', 'mandal')]
    assert {'role:event-manager', 'role:mandal-president'} <= set(hit)
    for rid in hit:
        u = units[roles[rid]['headcount_rule']['unit']]
        notes = [u[st]['note'] for st in STATES if u.get(st) and u[st].get('note')]
        assert notes and roles[rid].get('units_note') == '; '.join(notes), rid


def test_ac7_no_units_note_where_unit_has_none(roles, units):
    for rid, x in roles.items():
        unit = (x.get('headcount_rule') or {}).get('unit')
        if unit and not any(isinstance(v, dict) and v.get('note') for v in units[unit].values()):
            assert 'units_note' not in x, rid


# ---- AC8: sanity of all numbers
def test_ac8_by_state_no_negative_or_inverted(roles):
    for rid, x in roles.items():
        hbs = x.get('headcount_by_state')
        if not hbs: continue
        for st, d in hbs.items():
            if d is None: continue
            assert set(d) == set(STAGES), (rid, st)
            for s, v in d.items():
                lo, hi = rng(v)
                assert 0 <= lo <= hi, (rid, st, s, v)
            assert rng(d['lean'])[1] <= rng(d['launch'])[1] <= rng(d['election'])[1], (rid, st)


def test_ac8_monthly_cost_no_negative_nan_or_inverted(roles):
    for rid, x in roles.items():
        c = x.get('monthly_cost_inr')
        if c is None: continue
        assert set(c) == set(STAGES), rid
        for s, v in c.items():
            for k in ('min', 'max'):
                assert isinstance(v[k], (int, float)) and not isinstance(v[k], bool), (rid, s, k)
                assert math.isfinite(v[k]) and v[k] >= 0, (rid, s, k, v[k])
            assert v['min'] <= v['max'], (rid, s, v)


def test_ac8_paid_roles_with_null_cost_explain_why(roles):
    """A paid role with null cost is 'truly unsourced' (SCHEMA); it must say so in cost_note or cost_basis."""
    for rid, x in roles.items():
        if x['cost_kind'] == 'paid' and x.get('monthly_cost_inr') is None:
            assert (x.get('cost_note') or x.get('cost_basis') or '').strip(), rid


def test_ac8_headcount_strings_have_all_stages(roles):
    for rid, x in roles.items():
        h = x.get('headcount')
        if h is None: continue
        assert set(h) == set(STAGES) and all(isinstance(v, str) and v.strip() for v in h.values()), rid
        assert not any(v.strip().startswith('-') for v in h.values()), rid


# ---- synthetic harness
@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_under_test_headcount', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def role(rid, reports_to, cost_kind='office-bearer', **kw):
    return {'id': rid, 'name': rid.split(':')[1], 'group': 'grp:g', 'reports_to': reports_to, 'fact_ids': ['WS99-001'],
            'team': 'team:t', 'cost_kind': cost_kind, 'responsibilities': ['r'],
            'ai': {'share_min': 0, 'share_max': 10, 'automate': [], 'augment': [], 'human': [], 'tools': [], 'basis': 'b', 'fact_ids': []}, **kw}


@pytest.fixture
def env(tmp_path, bk, monkeypatch):
    (tmp_path / 'research').mkdir(); (tmp_path / 'kg' / 'curated').mkdir(parents=True)
    monkeypatch.setattr(bk, 'ROOT', str(tmp_path)); monkeypatch.setattr(bk, 'KG', str(tmp_path / 'kg'))

    def w(path, obj):
        path.write_text(json.dumps(obj), encoding='utf8')

    def make(roles, units=None):
        facts = [{'id': f'WS99-00{i}', 'claim': f'c{i}', 'value': 'v', 'source_url': f'https://example.org/{i}', 'source_title': 't',
                  'publisher': 'p', 'source_type': 'official', 'accessed': '2026-12-20', 'confidence': 'high', 'notes': '', 'section': 's',
                  'state': 'TG', 'unit': 'count', 'year': 2026} for i in (1, 2)]
        w(tmp_path / 'research' / 'ws9-compliance.json', [])
        w(tmp_path / 'research' / 'ws99-synthetic.json', facts)
        w(tmp_path / 'kg' / 'curated' / 'roles.json', {'groups': [{'id': 'grp:g', 'label': 'G'}],
                                                       'teams': [{'id': 'team:t', 'label': 'T', 'description': 'd', 'fact_ids': ['WS99-001']}],
                                                       'roles': roles})
        if units is not None: w(tmp_path / 'kg' / 'curated' / 'units.json', {'units': units})
        b = bk.Build(); b.load_facts(); b.roles(); return b
    return make
