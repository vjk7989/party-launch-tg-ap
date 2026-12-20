"""Budget rollup (kg/exports/budget.json, build_kg.build_budget). See kg/SCHEMA.md "Budget rollup".

Run from G:\\kparty:   python -m pytest -q -p no:cacheprovider kg/tests
Stdlib + pytest only. Output tests read kg/exports/{budget,costs,roles,facts,bodies}.json and recompute every line,
the payroll de-duplication and the totals independently. Synthetic tests call build_budget on a small stub build
with a tmp kg/curated/budget.json (no production file is touched).
"""
import copy
import importlib.util
import json
import math
import os
import re

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(KG, 'build_kg.py')
SC, ST = ('recognition', 'full-slate'), ('TG', 'AP')
LAKH, CR = 1e5, 1e7
RANK = {'A': 3, 'B': 2, 'C': 1}
LINES = ['setup', 'running', 'campaign', 'candidates', 'deposits', 'election-compliance']


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


@pytest.fixture(scope='module')
def bud():
    return load('exports', 'budget.json')


@pytest.fixture(scope='module')
def L(bud):
    return {l['id']: l for l in bud['lines']}


@pytest.fixture(scope='module')
def costs():
    return {c['id']: c for c in load('exports', 'costs.json')}


@pytest.fixture(scope='module')
def facts():
    return {f['id']: f for f in load('exports', 'facts.json')}


@pytest.fixture(scope='module')
def roles():
    return load('exports', 'roles.json')


@pytest.fixture(scope='module')
def seats():
    b = {x['id']: x for x in load('exports', 'bodies.json')}
    return {'ac': b['body:assembly']['seats'], 'ls': b['body:lok-sabha']['seats']}


def close(a, b, tol=1.0):
    return abs(a - b) <= tol


def const_eq(by, lo, hi):
    return all(close(by[sc][st]['min'], lo) and close(by[sc][st]['max'], hi) for sc in SC for st in ST)


def ranges(r):
    return tuple((k, v['min'], v['max']) for k, v in sorted(r['monthly_cost_inr'].items()))


def team_source(r, facts):
    """Independent of the builder's cost_source: the WS4 'Role estimate' facts the role cites."""
    return tuple(sorted(f for f in r['fact_ids'] if f.startswith('WS4-') and f in facts and facts[f]['claim'].startswith('Role estimate')))


def shared_groups(roles, facts):
    """{(team source, all-stage ranges): [role ids]} for groups of 2+ roles that copy one team figure."""
    g = {}
    for r in roles:
        c = r.get('monthly_cost_inr')
        src = team_source(r, facts)
        if not src or not isinstance(c, dict) or not all(isinstance(v, dict) and 'min' in v for v in c.values()): continue
        g.setdefault((src, ranges(r)), []).append(r['id'])
    return {k: sorted(v) for k, v in g.items() if len(v) > 1}


def dedup_payroll(roles, facts, stage):
    """Independent recompute: paid/outsourced roles; roles copying one team figure (same Role-estimate fact,
    identical ranges at every stage) counted once; every other role counted on its own."""
    grp = {rid: k for k, ids in shared_groups(roles, facts).items() for rid in ids}
    seen, lo, hi = set(), 0.0, 0.0
    for r in roles:
        c = (r.get('monthly_cost_inr') or {}).get(stage)
        if r.get('cost_kind') not in ('paid', 'outsourced') or not isinstance(c, dict) or 'min' not in c: continue
        k = grp.get(r['id'], r['id'])
        if k in seen: continue
        seen.add(k); lo += c['min']; hi += c['max']
    return lo, hi


def ow(line, oid):
    return next(o for o in line['of_which'] if o['id'] == oid)


# ---- shape and provenance
def test_lines_present_in_order(bud):
    assert [l['id'] for l in bud['lines']] == LINES
    assert [s['id'] for s in bud['scenarios']] == list(SC) and bud['states'] == list(ST) and bud['unit'] == 'INR'


@pytest.mark.parametrize('lid', LINES)
def test_line_has_existing_facts_formula_assumption(lid, L, facts):
    l = L[lid]
    assert l['fact_ids'] and all(f in facts for f in l['fact_ids']), lid
    assert l['formula_text'].strip() and l['assumption'].strip(), lid
    for o in l['of_which']:
        assert o['fact_ids'] and all(f in facts for f in o['fact_ids']), (lid, o['id'])
        assert o['formula_text'].strip() and o['added'] is False, (lid, o['id'])


def test_build_checks_empty(bud):
    assert bud['checks'] == []


# ---- totals
def test_totals_are_sum_of_lines(bud):
    for sc in SC:
        for st in ST:
            for k in ('min', 'max'):
                assert close(bud['totals_base'][sc][st][k], sum(l['base'][sc][st][k] for l in bud['lines']), 0.05), (sc, st, k)


@pytest.mark.parametrize('sc,st,lo,hi', [('recognition', 'TG', 42.36, 165.09), ('recognition', 'AP', 42.36, 165.09),
                                         ('full-slate', 'TG', 94.24, 204.94), ('full-slate', 'AP', 124.32, 235.02)])
def test_expected_base_totals_in_crore(sc, st, lo, hi, bud):
    t = bud['totals_base'][sc][st]
    assert round(t['min'] / CR, 2) == lo and round(t['max'] / CR, 2) == hi, (sc, st, t)


def test_indicative_of_which_not_added(bud, L):
    """Totals equal the lines alone: adding any of_which would change them."""
    for sc in SC:
        for st in ST:
            extra = sum(o['base'][sc][st]['max'] for l in bud['lines'] for o in l['of_which'])
            assert extra > 0 and bud['totals_base'][sc][st]['max'] < sum(l['base'][sc][st]['max'] for l in bud['lines']) + extra


# ---- operational budget: 65% planning buffer
BUFFERED = [('recognition', 'TG', 69.89, 272.40), ('recognition', 'AP', 69.89, 272.40),
            ('full-slate', 'TG', 155.50, 338.15), ('full-slate', 'AP', 205.12, 387.78)]


def _items(bud):
    for l in bud['lines']:
        yield l['id'], l
        for o in l['of_which']: yield f"{l['id']}/{o['id']}", o


def test_uplift_block(bud):
    u = bud['uplift']
    assert u['rate'] == 0.65 and u['assumption'].strip() and 'context' in u['applies_to']


@pytest.mark.parametrize('sc', SC)
@pytest.mark.parametrize('st', ST)
def test_by_is_base_times_1_65_rounded(sc, st, bud):
    for where, x in _items(bud):
        for k in ('min', 'max'):
            b, v = x['base'][sc][st][k], x['by'][sc][st][k]
            assert v == round(b * 1.65), (where, sc, st, k, b, v)
            assert float(v).is_integer(), (where, k, v)


def test_buffered_totals_are_sum_of_buffered_lines(bud):
    for sc in SC:
        for st in ST:
            for k in ('min', 'max'):
                assert bud['totals'][sc][st][k] == sum(l['by'][sc][st][k] for l in bud['lines']), (sc, st, k)


def test_buffered_totals_round_trip_base_totals(bud):
    n = len(bud['lines'])
    for sc in SC:
        for st in ST:
            for k in ('min', 'max'):
                assert abs(bud['totals'][sc][st][k] - bud['totals_base'][sc][st][k] * 1.65) <= n * 0.5 + 0.01, (sc, st, k)


@pytest.mark.parametrize('sc,st,lo,hi', BUFFERED)
def test_expected_buffered_totals_in_crore(sc, st, lo, hi, bud):
    t = bud['totals'][sc][st]
    assert round(t['min'] / CR, 2) == lo and round(t['max'] / CR, 2) == hi, (sc, st, t)


def test_context_is_not_buffered(bud, costs):
    c = bud['context']
    assert (c['win_power']['min'], c['win_power']['max']) == (costs['cost:power']['min_inr'], costs['cost:power']['max_inr'])
    assert 'base' not in c['win_power']
    r = c['reported_spend_per_candidate']
    assert (r['min_crore'], r['max_crore']) == (15, 50)
    cfg = load('curated', 'budget.json')
    assert c['benchmarks'] == cfg['benchmarks']


def test_candidates_assumption_mentions_legal_cap(L):
    a = L['candidates']['assumption'].lower()
    assert 'legal cap' in a and '40 lakh' in a


def test_headline_says_operational_budget(bud):
    assert bud['horizon_text'].startswith('Operational budget')


def test_raise_and_parent_checks_run_on_base(L):
    """floor/of_which checks use base: non-indicative of_which fit their parent in base, and so in by."""
    for l in L.values():
        for o in l['of_which']:
            if o['indicative']: continue
            for sc in SC:
                for st in ST:
                    assert o['by'][sc][st]['max'] <= l['by'][sc][st]['max'], (l['id'], o['id'])


# ---- lines recomputed from costs/roles/facts
def test_setup_is_c_formation(L, costs):
    c = costs['cost:c-formation']
    assert const_eq(L['setup']['base'], c['min_inr'], c['max_inr'])
    assert set(c['fact_ids']) <= set(L['setup']['fact_ids'])
    r = ow(L['setup'], 'register')
    assert r['indicative'] is True and const_eq(r['base'], costs['cost:register']['min_inr'], costs['cost:register']['max_inr'])


def test_payroll_of_which_is_dedup_launch_x24(L, roles, facts):
    lo, hi = dedup_payroll(roles, facts, 'launch')
    p = ow(L['running'], 'payroll')
    assert p['indicative'] is False
    assert const_eq(p['base'], lo * 24, hi * 24)


def test_running_is_max_of_symbol_x2_and_payroll(L, costs, roles, facts):
    s = costs['cost:symbol']; lo, hi = dedup_payroll(roles, facts, 'launch')
    want_lo, want_hi = max(s['min_inr'] * 2, lo * 24), max(s['max_inr'] * 2, hi * 24)
    assert const_eq(L['running']['base'], want_lo, want_hi)
    raised = want_lo > s['min_inr'] * 2 or want_hi > s['max_inr'] * 2
    assert (L['running'].get('floor_raised_by') == ['payroll']) == raised
    if raised: assert 'raised to cover' in L['running']['formula_text']


def test_running_current_values(L):
    """Dedup payroll 8.78-16.43 cr is below symbol x 2 (10-50 cr), so the floor is not raised."""
    by = L['running']['base']['recognition']['TG']
    assert (by['min'], by['max']) == (10 * CR, 50 * CR)
    assert 'floor_raised_by' not in L['running'] and 'raised to cover' not in L['running']['formula_text']


def test_payroll_current_values(L):
    p = ow(L['running'], 'payroll')['base']['recognition']['TG']
    assert (round(p['min'] / CR, 2), round(p['max'] / CR, 2)) == (8.78, 16.43)
    assert (round(p['min'] / 24 / LAKH, 2), round(p['max'] / 24 / LAKH, 2)) == (36.59, 68.44)
    e = ow(L['campaign'], 'election-staff')['base']['recognition']['TG']
    assert (round(e['min'] / CR, 2), round(e['max'] / CR, 2)) == (5.32, 13.89)
    assert (round(e['min'] / 3 / CR, 2), round(e['max'] / 3 / CR, 2)) == (1.77, 4.63)


def test_compliance_of_which_is_c_annual_x2(L, costs):
    c = costs['cost:c-annual']
    assert const_eq(ow(L['running'], 'compliance')['base'], c['min_inr'] * 2, c['max_inr'] * 2)


def test_campaign_is_recognition_cost(L, costs):
    c = costs['cost:recognition']
    assert (c['min_inr'], c['max_inr']) == (20 * CR, 90 * CR)
    assert const_eq(L['campaign']['base'], c['min_inr'], c['max_inr'])


def test_campaign_split_shares_from_ws5_016_sum_to_line(L, facts):
    cats = [o for o in L['campaign']['of_which'] if o['id'].startswith('cat-')]
    assert {o['id'] for o in cats} == {'cat-publicity', 'cat-travel', 'cat-transfers-to-candidates', 'cat-other'}
    assert all(o['indicative'] and 'WS5-016' in o['fact_ids'] for o in cats)
    v = facts['WS5-016']['value']
    for n in ('2008.3', '795.4', '402.2'): assert n in v
    assert '3,766' in facts['WS5-016']['notes']
    for sc in SC:
        for st in ST:
            for k in ('min', 'max'):
                assert close(sum(o['base'][sc][st][k] for o in cats), L['campaign']['base'][sc][st][k], 0.1), (sc, st, k)
    pub = ow(L['campaign'], 'cat-publicity')['base']['recognition']['TG']
    assert close(pub['max'], 90 * CR * 2008.3 / 3766, 0.01)


def test_election_surge_is_dedup_election_payroll_x3(L, roles, facts):
    lo, hi = dedup_payroll(roles, facts, 'election')
    e = ow(L['campaign'], 'election-staff')
    assert e['indicative'] is False and const_eq(e['base'], lo * 3, hi * 3)


def test_candidates_recognition_and_full_slate(L, seats, facts):
    by = L['candidates']['base']
    for st in ST:
        assert (by['recognition'][st]['min'], by['recognition'][st]['max']) == (30 * 40 * LAKH, 60 * 40 * LAKH)
        full = seats['ac'][st] * 40 * LAKH + seats['ls'][st] * 95 * LAKH
        assert by['full-slate'][st]['min'] == by['full-slate'][st]['max'] == full
    assert by['full-slate']['TG']['max'] == 63.75 * CR and by['full-slate']['AP']['max'] == 93.75 * CR
    assert float(facts['WS2-017']['value']) == 63.75 * CR and float(facts['WS2-018']['value']) == 93.75 * CR
    assert '95 lakh (LS)' in facts['WS5-021']['value'] and '40 lakh (Assembly)' in facts['WS5-021']['value']
    assert '30-60 seats' in facts['WS5-043']['value']


def test_deposits_recognition_and_full_slate(L, seats, facts):
    by = L['deposits']['base']
    for st in ST:
        assert (by['recognition'][st]['min'], by['recognition'][st]['max']) == (300000, 600000)
        full = seats['ac'][st] * 10000 + seats['ls'][st] * 25000
        assert by['full-slate'][st]['min'] == by['full-slate'][st]['max'] == full
    assert close(by['full-slate']['TG']['max'], 16.15 * LAKH) and close(by['full-slate']['AP']['max'], 23.75 * LAKH)
    assert facts['WS2-019']['value'].replace(' ', '') == '1615000/2375000'


def test_election_compliance_is_c_election(L, costs):
    c = costs['cost:c-election']
    assert const_eq(L['election-compliance']['base'], c['min_inr'], c['max_inr'])


def test_non_indicative_of_which_within_parent(L):
    for l in L.values():
        for o in l['of_which']:
            if o['indicative']: continue
            for sc in SC:
                for st in ST:
                    assert o['base'][sc][st]['min'] <= l['base'][sc][st]['min'] + 0.01 and o['base'][sc][st]['max'] <= l['base'][sc][st]['max'] + 0.01, (l['id'], o['id'], sc, st)


def test_context_win_power_not_in_totals(bud, costs):
    w = bud['context']['win_power']; p = costs['cost:power']
    assert (w['min'], w['max']) == (p['min_inr'], p['max_inr']) and w['added'] is False
    assert all(bud['totals_base'][sc][st]['max'] < w['min'] for sc in SC for st in ST)   # 900 cr dwarfs every total: plainly not added


def test_trust_floor_is_lowest_tier(bud, facts):
    for l in bud['lines']:
        want = min((facts[f]['trust_tier'] for f in l['fact_ids']), key=RANK.get)
        assert l['trust_floor'] == want, l['id']
    allf = [f for l in bud['lines'] for f in l['fact_ids']]
    assert bud['trust_floor'] == min((facts[f]['trust_tier'] for f in allf), key=RANK.get)


def test_benchmarks_numbers_in_fact_text(bud, facts):
    for grp in ('spent', 'income'):
        for it in bud['context']['benchmarks'][grp]:
            assert re.search(rf'(?<![\d.]){re.escape(str(it["crore"]))}(?![\d])', facts[it['fact_id']]['value']), it


def _nums(bud):
    for sc in SC:
        for st in ST:
            yield 'totals', bud['totals_base'][sc][st]
            for l in bud['lines']:
                yield l['id'], l['base'][sc][st]
                for o in l['of_which']: yield f"{l['id']}/{o['id']}", o['base'][sc][st]


def test_no_nan_negative_or_inverted(bud):
    for where, v in _nums(bud):
        assert all(isinstance(v[k], (int, float)) and math.isfinite(v[k]) and v[k] >= 0 for k in ('min', 'max')), (where, v)
        assert v['min'] <= v['max'], (where, v)


# ---- shared team cost figures in the roles export
EXPECTED_GROUPS = {'WS4-046': ['role:content-writer', 'role:graphic-designer', 'role:video-editor'],
                   'WS4-047': ['role:data-analyst', 'role:war-room-lead'],
                   'WS4-045': ['role:district-handler', 'role:social-media-manager'],
                   'WS4-044': ['role:ux-designer', 'role:web-dev']}


def test_shared_cost_groups_are_the_expected_four(roles):
    got = {}
    for r in roles:
        if r.get('shared_cost_group'): got.setdefault(r['shared_cost_group'], []).append(r['id'])
    assert {k: sorted(v) for k, v in got.items()} == EXPECTED_GROUPS


def test_shared_cost_group_matches_independent_grouping(roles, facts):
    derived = {rid: src for (src, _), ids in shared_groups(roles, facts).items() for rid in ids}
    for r in roles:
        if r['id'] in derived:
            assert r.get('shared_cost_group') == derived[r['id']][0] and len(derived[r['id']]) == 1, r['id']
        else:
            assert not r.get('shared_cost_group'), r['id']


def test_cost_source_points_at_cited_role_estimate_fact(roles, facts):
    for r in roles:
        cs = r.get('cost_source')
        if not cs: continue
        base, _, seg = cs.partition('#')
        assert base in r['fact_ids'] and facts[base]['claim'].startswith('Role estimate'), r['id']
        if seg: assert seg in facts[base]['value'], (r['id'], seg)
        assert r.get('shared_cost_group') in (None, cs), r['id']
    by = {r['id']: r for r in roles}
    assert by['role:legal-counsel']['cost_source'] == 'WS4-051#Legal' and by['role:compliance-ca']['cost_source'] == 'WS4-051#Accounts/CA'
    assert by['role:legal-counsel'].get('shared_cost_group') is None and by['role:compliance-ca'].get('shared_cost_group') is None


def test_roles_in_a_shared_group_have_identical_ranges(roles):
    g = {}
    for r in roles:
        if r.get('shared_cost_group'): g.setdefault(r['shared_cost_group'], set()).add(ranges(r))
    assert g and all(len(v) == 1 for v in g.values())


def test_payroll_counts_each_shared_group_once(L, roles):
    """Old dedup (full fact_ids) would have counted each team figure 2-3 times; the payroll must be strictly below that."""
    naive = sum(r['monthly_cost_inr']['launch']['min'] for r in roles if r.get('cost_kind') in ('paid', 'outsourced')
                and isinstance((r.get('monthly_cost_inr') or {}).get('launch'), dict) and 'min' in r['monthly_cost_inr']['launch'])
    extra = sum((len(ids) - 1) * next(r for r in roles if r['id'] == ids[0])['monthly_cost_inr']['launch']['min'] for ids in EXPECTED_GROUPS.values())
    assert close(ow(L['running'], 'payroll')['base']['recognition']['TG']['min'], (naive - extra) * 24)


# ---- synthetic: stub build
@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_under_test_budget', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class Stub:
    def __init__(self, F, nodes):
        self.F, self.nodes, self.err = F, nodes, []
        self.raw = F

    def tier_of(self, fid): return self.F[fid]['_tier']


def fact(fid, value, tier='A', notes=''):
    return {'id': fid, 'value': value, 'notes': notes, '_tier': tier, 'claim': fid}


def cost(cid, lo, hi, fids):
    return {'id': cid, 'type': 'CostItem', 'min_inr': lo, 'max_inr': hi, 'fact_ids': fids}


def stub_inputs(launch_cost=(100000, 200000)):
    F = {f['id']: f for f in [
        fact('WS9-199', 'x'), fact('WS5-041', 'x'), fact('WS5-042', '5-25'), fact('WS9-200', 'x'), fact('WS9-201', 'x', 'C'),
        fact('WS5-043', 'party central 20-90; candidates on paper 12-24 (30-60 seats x 40 lakh)', 'B'), fact('WS5-044', '900-4400'),
        fact('WS5-016', 'publicity 2008.3; travel 795.4; candidate lumpsum 402.2', notes='Total categorised Rs 3,766 cr'),
        fact('WS5-021', '95 lakh (LS); 40 lakh (Assembly)'), fact('WS2-014', '25000 / 12500'), fact('WS2-015', '10000 / 5000'),
        fact('WS2-017', '637500000'), fact('WS2-018', '937500000'), fact('WS2-019', '1615000 / 2375000'),
        fact('WS3-001', '119'), fact('WS3-002', '175'), fact('WS3-003', '17'), fact('WS3-005', '25'),
        fact('WS5-039', 'TVK 19.8'), fact('WS5-024', 'x'), fact('WS5-025', 'x'), fact('WS4-099', 'x')]}
    nodes = {c['id']: c for c in [cost('cost:c-formation', 3e5, 8e5, ['WS9-199']), cost('cost:register', 1e5, 5e5, ['WS5-041']),
                                  cost('cost:symbol', 5e7, 2.5e8, ['WS5-042']), cost('cost:c-annual', 3e5, 1.2e6, ['WS9-200']),
                                  cost('cost:recognition', 2e8, 9e8, ['WS5-043']), cost('cost:c-election', 3e6, 9.5e6, ['WS9-201']),
                                  cost('cost:power', 9e9, 4.4e10, ['WS5-044'])]}
    nodes['body:assembly'] = {'id': 'body:assembly', 'type': 'Body', 'seats': {'TG': 119, 'AP': 175}}
    nodes['body:lok-sabha'] = {'id': 'body:lok-sabha', 'type': 'Body', 'seats': {'TG': 17, 'AP': 25}}
    lc = {'min': launch_cost[0], 'max': launch_cost[1]}
    nodes['role:a'] = {'id': 'role:a', 'type': 'Role', 'cost_kind': 'paid', 'fact_ids': ['WS4-099'],
                       'monthly_cost_inr': {'lean': lc, 'launch': lc, 'election': lc}}
    cfg = load('curated', 'budget.json')
    cfg['benchmarks'] = {'spent': [{'label': 'TVK', 'crore': 19.8, 'fact_id': 'WS5-039'}], 'income': []}
    return F, nodes, cfg


@pytest.fixture
def run(tmp_path, bk, monkeypatch):
    (tmp_path / 'curated').mkdir()
    monkeypatch.setattr(bk, 'KG', str(tmp_path))

    def go(F, nodes, cfg):
        (tmp_path / 'curated' / 'budget.json').write_text(json.dumps(cfg), encoding='utf8')
        b = Stub(F, nodes); return bk.build_budget(b), b
    return go


def test_syn_baseline_no_checks_no_raise(run):
    out, b = run(*stub_inputs())
    run_ = next(l for l in out['lines'] if l['id'] == 'running')
    assert out['checks'] == [] and b.err == [] and 'floor_raised_by' not in run_
    assert run_['base']['recognition']['TG'] == {'min': 1e8, 'max': 5e8}


def test_syn_of_which_above_parent_max_raises_and_records(run):
    """launch payroll 50-300 lakh/month x 24 = 12-72 cr: min and max both exceed symbol x 2 (10-50 cr)."""
    out, b = run(*stub_inputs((50 * LAKH, 300 * LAKH)))
    r = next(l for l in out['lines'] if l['id'] == 'running')
    assert r['floor_raised_by'] == ['payroll'] and 'raised to cover staff payroll' in r['formula_text']
    assert r['base']['full-slate']['AP'] == {'min': 50 * LAKH * 24, 'max': 300 * LAKH * 24}
    assert b.err == [] and out['checks'] == []
    assert out['totals_base']['recognition']['TG']['max'] == round(sum(l['base']['recognition']['TG']['max'] for l in out['lines']), 2)


def test_syn_shared_cost_group_counted_once(run):
    F, nodes, cfg = stub_inputs((10 * LAKH, 20 * LAKH))
    for rid in ('role:b', 'role:c'):
        nodes[rid] = {**nodes['role:a'], 'id': rid, 'shared_cost_group': 'WS4-099'}
    nodes['role:d'] = {**nodes['role:a'], 'id': 'role:d', 'cost_kind': 'volunteer'}   # unpaid: never counted
    out, _ = run(F, nodes, cfg)
    p = next(o for o in next(l for l in out['lines'] if l['id'] == 'running')['of_which'] if o['id'] == 'payroll')
    assert p['base']['recognition']['TG'] == {'min': 2 * 10 * LAKH * 24, 'max': 2 * 20 * LAKH * 24}   # role:a + one of b/c


def test_syn_only_max_raised(run):
    out, _ = run(*stub_inputs((1 * LAKH, 300 * LAKH)))   # 0.24-72 cr vs 10-50 cr: min stays, max raised
    l = next(l for l in out['lines'] if l['id'] == 'running')
    assert l['base']['recognition']['TG'] == {'min': 1e8, 'max': 300 * LAKH * 24} and l['floor_raised_by'] == ['payroll']


def test_syn_campaign_split_number_not_in_fact_is_flagged(run):
    F, nodes, cfg = stub_inputs()
    cfg['campaign_split']['publicity_crore'] = 2100.5
    out, _ = run(F, nodes, cfg)
    assert any('2100.5 not found in WS5-016' in c for c in out['checks'])


def test_syn_campaign_total_missing_from_notes_is_flagged(run):
    F, nodes, cfg = stub_inputs()
    F['WS5-016'] = {**F['WS5-016'], 'notes': 'no total here'}
    out, _ = run(F, nodes, cfg)
    assert any('3,766' in c for c in out['checks'])


def test_syn_benchmark_number_not_in_fact_is_flagged(run):
    F, nodes, cfg = stub_inputs()
    cfg['benchmarks']['spent'][0]['crore'] = 21.4
    out, _ = run(F, nodes, cfg)
    assert any(c.startswith('benchmark TVK: 21.4 not found') for c in out['checks'])


def test_syn_full_slate_mismatch_is_flagged(run):
    F, nodes, cfg = stub_inputs()
    F['WS2-017'] = {**F['WS2-017'], 'value': '600000000'}
    F['WS2-019'] = {**F['WS2-019'], 'value': '1600000 / 2375000'}
    out, _ = run(F, nodes, cfg)
    assert any(c.startswith('candidates full-slate TG') for c in out['checks'])
    assert any(c.startswith('deposits full-slate TG') for c in out['checks'])
    assert not any('AP' in c for c in out['checks'])


def test_syn_missing_line_fact_is_flagged(run):
    F, nodes, cfg = stub_inputs()
    nodes['cost:c-election'] = {**nodes['cost:c-election'], 'fact_ids': ['WS9-999']}
    out, _ = run(F, nodes, cfg)
    assert any(c.startswith('election-compliance: fact ids not live') for c in out['checks'])


def test_syn_years_multiplier_is_not_fact_checked(run):
    """Confirmed: plain multipliers (years_of_building, election_staff_months) are not checked against any fact;
    only campaign-split and benchmark numbers (and the WS2-017/018/019 cross-checks) are."""
    F, nodes, cfg = stub_inputs()
    cfg = copy.deepcopy(cfg); cfg['years_of_building'] = 3
    out, _ = run(F, nodes, cfg)
    assert out['checks'] == []
    assert next(l for l in out['lines'] if l['id'] == 'running')['base']['recognition']['TG']['max'] == 2.5e8 * 3


def test_syn_trust_floor_weakest(run):
    out, _ = run(*stub_inputs())
    t = {l['id']: l['trust_floor'] for l in out['lines']}
    assert t['election-compliance'] == 'C' and t['campaign'] == 'B' and t['setup'] == 'A' and out['trust_floor'] == 'C'
