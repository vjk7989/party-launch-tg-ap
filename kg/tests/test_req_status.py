"""Requirement verification status: verified / verified-open / unverified, open_questions, and overrides
`resolved_by` closing an UNVERIFIED note. See kg/SCHEMA.md "Requirement verification".

Run from G:\\kparty:   python -m pytest -q -p no:cacheprovider kg/tests
Stdlib + pytest only. Output tests read kg/exports/*.json and kg/curated/overrides.json; synthetic tests run
Build.load_facts -> requirements -> finish on inputs in tmp_path (no production file is touched).
"""
import importlib.util
import json
import os
import re

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(KG, 'build_kg.py')
STATUSES = {'verified', 'verified-open', 'unverified'}
PT = 'req:professional-tax-registration-and-deduction-tg-ap'
STILL_OPEN = {   # requirement name pattern -> UNVERIFIED note id that must stay open
    r'^gst registration': 'WS9-417',
    r'^itr-7': 'WS9-310',
    r'^candidate bank account': 'WS9-322',
    r'^sec 29a registration': 'WS9-303',
    r'^party pan': 'WS9-306',
}


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


@pytest.fixture(scope='module')
def reqs():
    return {r['id']: r for r in load('exports', 'requirements.json')}


@pytest.fixture(scope='module')
def facts():
    return {f['id']: f for f in load('exports', 'facts.json')}


def find(reqs, pat):
    hits = [r for r in reqs.values() if re.search(pat, r['name'], re.I)]
    assert len(hits) == 1, (pat, [r['id'] for r in hits])
    return hits[0]


def own_ab_opened(r, facts):
    return any(facts[f]['opened'] and facts[f]['trust_tier'] in 'AB' for f in r['fact_ids'] if f in facts)


# ---- output: field presence and internal consistency
def test_every_requirement_has_status_fields(reqs):
    assert reqs
    for rid, r in reqs.items():
        assert r['status'] in STATUSES, rid
        assert isinstance(r['verified'], bool), rid
        assert isinstance(r['open_questions'], list), rid


def test_verified_means_an_opened_tier_ab_own_fact(reqs, facts):
    for rid, r in reqs.items():
        assert r['verified'] == own_ab_opened(r, facts), rid


def test_status_is_function_of_verified_and_open_notes(reqs):
    for rid, r in reqs.items():
        want = ('verified-open' if r['unverified_notes'] else 'verified') if r['verified'] else 'unverified'
        assert r['status'] == want, rid
        if r['status'] == 'verified':
            assert not r['open_questions'] and not r['unverified_notes'], rid


def test_open_questions_mirror_unverified_notes(reqs):
    for rid, r in reqs.items():
        assert len(r['open_questions']) == len(r['unverified_notes']), rid
        for q, u in zip(r['open_questions'], r['unverified_notes']):
            assert q.split()[0] == u.split()[0] and re.fullmatch(r'WS\d+-\d+', q.split()[0]), (rid, q)
            assert 'Tried' not in q and 0 < len(q) <= 240, (rid, q)


# ---- output: the named cases
def test_professional_tax_resolved_and_verified(reqs):
    r = reqs[PT]
    assert r['open_questions'] == [] and r['unverified_notes'] == []
    assert r['verified'] is True and r['status'] == 'verified'
    assert 'WS14-211' in r['fact_ids']
    assert not any('WS9-413' in q for q in r['open_questions'])


def test_professional_tax_fee_is_annual_cap(reqs):
    f = reqs[PT]['fee_inr']
    assert (f['min'], f['max']) == (0, 2500)
    assert '2,500' in reqs[PT]['fee_text']


@pytest.mark.parametrize('pat', sorted(STILL_OPEN))
def test_named_requirements_stay_open(pat, reqs):
    r = find(reqs, pat)
    assert r['status'] == 'verified-open', (r['id'], r['status'])
    assert any(q.startswith(STILL_OPEN[pat] + ' ') for q in r['open_questions']), (r['id'], r['open_questions'])


def test_resolved_by_entries_point_at_live_facts_on_the_requirement(reqs, facts):
    """SCHEMA: resolve only with a live fact that answers the note; it should be one of the requirement's facts."""
    for rid, ov in load('curated', 'overrides.json').items():
        for note, fids in (ov.get('resolved_by') or {}).items():
            assert rid in reqs, rid
            assert re.fullmatch(r'WS\d+-\d+', note) and fids, (rid, note)
            for f in fids:
                assert f in facts and f in reqs[rid]['fact_ids'], (rid, note, f)
            assert not any(q.startswith(note + ' ') for q in reqs[rid]['open_questions']), (rid, note)


# ---- synthetic build: three branches and the resolved-note path
@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_under_test_req_status', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def F(fid, claim, url='https://eci.gov.in/a', typ='official', notes='opened:page', **kw):
    return {'id': fid, 'section': 'compliance', 'claim': claim, 'value': 'v', 'unit': 'text', 'state': 'IN', 'year': 2026,
            'source_title': 't', 'source_url': url, 'publisher': 'p', 'source_type': typ, 'accessed': '2026-12-20',
            'confidence': 'high', 'notes': notes, **kw}


ITEM_NOTES = 'category=Party finance; authority=ECI; fee=Rs 100-200; basis=Representation of the People Act 1951 s.29A'
ALPHA = F('WS9-001', 'ITEM: Alpha zebra registration', notes=ITEM_NOTES + ' | opened:page')                       # gov, opened -> A
BETA = F('WS9-010', 'ITEM: Beta yak licence', notes=ITEM_NOTES + ' | opened:page')                                # gov, opened -> A
GAMMA = F('WS9-020', 'ITEM: Gamma walrus permit', url='https://news.example.com/g', typ='news',
          notes=ITEM_NOTES + ' | search snippet only')                                                               # B but unopened
DELTA = F('WS9-030', 'ITEM: Delta okapi filing', url='https://social.example.com/d', typ='social',
          notes=ITEM_NOTES + ' | opened:page')                                                                       # opened but C
UNV_BETA = F('WS9-011', 'UNVERIFIED: Beta yak licence fee amount', notes='Tried: portal (403); no official page opened.')
UNV_GAMMA = F('WS9-021', 'UNVERIFIED: Gamma walrus permit authority', notes='Tried: search only.')
ANSWER = F('WS14-901', 'Beta yak licence fee is Rs 150 per the official schedule', url='https://tax.gov.in/b')
WEAK_ANSWER = F('WS14-902', 'Gamma walrus permit is issued by the district office (blog)', url='https://blog.example.com/w', typ='social')   # opened, tier C


@pytest.fixture
def env(tmp_path, bk, monkeypatch):
    (tmp_path / 'research').mkdir(); (tmp_path / 'kg' / 'curated').mkdir(parents=True)
    monkeypatch.setattr(bk, 'ROOT', str(tmp_path)); monkeypatch.setattr(bk, 'KG', str(tmp_path / 'kg'))

    def w(path, obj):
        path.write_text(json.dumps(obj), encoding='utf8')

    def make(base, extra=(), overrides=None):
        w(tmp_path / 'research' / 'ws9-compliance.json', list(base))
        w(tmp_path / 'research' / 'ws99-synthetic.json', list(extra))
        if overrides is not None: w(tmp_path / 'kg' / 'curated' / 'overrides.json', overrides)
        b = bk.Build(); b.load_facts(); b.requirements(); b.finish()
        return {n['name']: n for n in b.nodes.values() if n['type'] == 'Requirement'}
    return make


def rid_of(bk, name):
    return 'req:' + bk.slug(name)[:50]


def test_syn_verified_branch(env):
    r = env([ALPHA])['Alpha zebra registration']
    assert (r['verified'], r['status'], r['open_questions']) == (True, 'verified', [])


def test_syn_verified_open_branch(env):
    r = env([BETA], [UNV_BETA])['Beta yak licence']
    assert r['verified'] is True and r['status'] == 'verified-open'
    assert r['open_questions'] == ['WS9-011 Beta yak licence fee amount']
    assert len(r['unverified_notes']) == 1 and 'Tried' in r['unverified_notes'][0]


def test_syn_unverified_branch_unopened_tier_b(env):
    r = env([GAMMA], [UNV_GAMMA])['Gamma walrus permit']
    assert r['verified'] is False and r['status'] == 'unverified'
    assert [q.split()[0] for q in r['open_questions']] == ['WS9-021']   # open questions still listed when unverified


def test_syn_unverified_branch_opened_tier_c(env):
    r = env([DELTA])['Delta okapi filing']
    assert (r['verified'], r['status'], r['open_questions']) == (False, 'unverified', [])


def test_syn_all_three_branches_in_one_build(env):
    out = env([ALPHA, BETA, GAMMA], [UNV_BETA])
    assert {k: v['status'] for k, v in out.items()} == {
        'Alpha zebra registration': 'verified', 'Beta yak licence': 'verified-open', 'Gamma walrus permit': 'unverified'}


def test_syn_resolved_by_closes_note(env, bk):
    ov = {rid_of(bk, 'Beta yak licence'): {'fact_ids': ['WS14-901'], 'resolved_by': {'WS9-011': ['WS14-901']}}}
    r = env([BETA], [UNV_BETA, ANSWER], overrides=ov)['Beta yak licence']
    assert r['unverified_notes'] == [] and r['open_questions'] == []
    assert r['status'] == 'verified' and 'WS14-901' in r['fact_ids']


def test_syn_resolved_by_other_note_leaves_this_one_open(env, bk):
    ov = {rid_of(bk, 'Beta yak licence'): {'resolved_by': {'WS9-999': ['WS14-901']}}}
    r = env([BETA], [UNV_BETA, ANSWER], overrides=ov)['Beta yak licence']
    assert r['status'] == 'verified-open' and [q.split()[0] for q in r['open_questions']] == ['WS9-011']


def test_syn_resolved_note_on_unverified_requirement_stays_unverified(env, bk):
    """Closing the only open note with a weak (tier C) answer does not make a requirement verified without an opened A/B fact."""
    ov = {rid_of(bk, 'Gamma walrus permit'): {'resolved_by': {'WS9-021': ['WS14-902']}}}
    r = env([GAMMA], [UNV_GAMMA, WEAK_ANSWER], overrides=ov)['Gamma walrus permit']
    assert r['open_questions'] == [] and r['status'] == 'unverified' and r['verified'] is False
    assert 'WS14-902' in r['fact_ids']


def test_syn_resolved_note_unopened_answer_stays_unverified(env, bk):
    unopened = F('WS14-903', 'Gamma walrus permit authority (search result)', url='https://tax.gov.in/g', notes='search snippet only')
    ov = {rid_of(bk, 'Gamma walrus permit'): {'resolved_by': {'WS9-021': ['WS14-903']}}}
    r = env([GAMMA], [UNV_GAMMA, unopened], overrides=ov)['Gamma walrus permit']
    assert r['open_questions'] == [] and r['status'] == 'unverified'


def test_syn_resolved_by_live_tier_a_answer_is_attached_and_verifies(env, bk):
    """resolved_by alone (no fact_ids in the override) attaches the live answering fact; an opened tier-A answer verifies."""
    ov = {rid_of(bk, 'Gamma walrus permit'): {'resolved_by': {'WS9-021': ['WS14-901']}}}
    r = env([GAMMA], [UNV_GAMMA, ANSWER], overrides=ov)['Gamma walrus permit']
    assert 'WS14-901' in r['fact_ids']
    assert r['open_questions'] == [] and r['verified'] is True and r['status'] == 'verified'


def test_syn_empty_resolved_by_is_noop(env, bk):
    r = env([BETA], [UNV_BETA], overrides={rid_of(bk, 'Beta yak licence'): {'resolved_by': {}}})['Beta yak licence']
    assert r['status'] == 'verified-open'


def test_syn_resolved_by_missing_fact_does_not_resolve(env, bk):
    ov = {rid_of(bk, 'Beta yak licence'): {'resolved_by': {'WS9-011': ['WS14-404']}}}
    r = env([BETA], [UNV_BETA], overrides=ov)['Beta yak licence']
    assert r['status'] == 'verified-open'
