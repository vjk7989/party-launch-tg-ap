"""Edge-case tests for the cost parsers in kg/build_kg.py: cost_range() and money(), plus their effect on exports.

Run from G:\\kparty:   python -I -m pytest kg/tests/test_cost_parse.py -q
Stdlib + pytest only. Unit tests import build_kg as a module (no main() run); export tests read kg/exports/*.json.
"""
import importlib.util
import json
import os
import re

import pytest

KG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(KG, 'build_kg.py')
LAKH, CRORE = 1e5, 1e7


def load(*parts):
    with open(os.path.join(KG, *parts), encoding='utf8') as f:
        return json.load(f)


@pytest.fixture(scope='module')
def bk():
    spec = importlib.util.spec_from_file_location('build_kg_cost_parse_under_test', BUILDER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def approx_pair(got, lo, hi):
    assert got is not None, 'expected a range, got None'
    assert got[0] == pytest.approx(lo) and got[1] == pytest.approx(hi), f'{got} != ({lo}, {hi})'


def approx_money(got, lo, hi):
    assert got is not None, 'expected a money dict, got None'
    assert got['min'] == pytest.approx(lo) and got['max'] == pytest.approx(hi), f"{got['min']}..{got['max']} != {lo}..{hi}"


# ============================================================ AC1: cost_range
class TestCostRange:
    def test_ac1_example_leading_range_ignores_later_aside(self, bk):
        v = 'party central 20-90; candidates on paper 12-24 (30-60 seats x 40 lakh)'
        approx_pair(bk.cost_range(v, 'INR crore'), 20 * CRORE, 90 * CRORE)

    def test_unit_word_directly_after_range_wins_over_unit_field(self, bk):
        # disagreement: value says lakh, unit field says crore -> value's word wins
        approx_pair(bk.cost_range('3-8 lakh', 'INR crore'), 3 * LAKH, 8 * LAKH)

    def test_crore_word_after_range_with_plain_unit_field(self, bk):
        approx_pair(bk.cost_range('2-4 crore', 'INR'), 2 * CRORE, 4 * CRORE)

    def test_unit_field_used_when_value_has_no_word(self, bk):
        approx_pair(bk.cost_range('5-25', 'INR crore per year'), 5 * CRORE, 25 * CRORE)

    def test_first_word_of_unit_field_used(self, bk):
        # real WS5-041 shape: 'INR crore (Rs 1-5 lakh)' -> crore is first
        approx_pair(bk.cost_range('0.01-0.05', 'INR crore (Rs 1-5 lakh)'), 1 * LAKH, 5 * LAKH)

    def test_unit_field_lakh_first(self, bk):
        approx_pair(bk.cost_range('1-5', 'INR lakh (0.01-0.05 crore)'), 1 * LAKH, 5 * LAKH)

    def test_word_not_directly_after_range_is_ignored(self, bk):
        # '40 lakh' follows other words, not the range -> fall back to unit field
        approx_pair(bk.cost_range('20-90 seats x 40 lakh', 'INR crore'), 20 * CRORE, 90 * CRORE)

    def test_later_word_in_value_ignored_even_without_unit_field_word(self, bk):
        approx_pair(bk.cost_range('20-90 seats x 40 lakh', 'INR'), 20, 90)

    def test_no_unit_anywhere_is_rupees(self, bk):
        approx_pair(bk.cost_range('5-25', 'INR'), 5, 25)

    @pytest.mark.parametrize('unit', [None, ''])
    def test_unit_field_none_or_empty(self, bk, unit):
        approx_pair(bk.cost_range('5-25', unit), 5, 25)

    def test_commas_indian_grouping(self, bk):
        approx_pair(bk.cost_range('50,000-2,00,000', 'INR'), 50000, 200000)

    def test_en_dash_range(self, bk):
        approx_pair(bk.cost_range('20\u201390', 'INR crore'), 20 * CRORE, 90 * CRORE)

    def test_en_dash_with_spaces_and_word(self, bk):
        approx_pair(bk.cost_range('3 \u2013 8 lakh', 'INR crore'), 3 * LAKH, 8 * LAKH)

    def test_to_range(self, bk):
        approx_pair(bk.cost_range('3 to 8 lakh', 'INR'), 3 * LAKH, 8 * LAKH)

    def test_plus_suffix(self, bk):
        approx_pair(bk.cost_range('20-90+', 'INR crore'), 20 * CRORE, 90 * CRORE)

    def test_plus_suffix_then_word(self, bk):
        # '+' between range and word breaks "directly after" -> unit field used
        approx_pair(bk.cost_range('20-90+ lakh', 'INR crore'), 20 * CRORE, 90 * CRORE)

    def test_decimals(self, bk):
        approx_pair(bk.cost_range('0.5-2 lakh', 'INR'), 0.5 * LAKH, 2 * LAKH)

    def test_plural_lakhs(self, bk):
        approx_pair(bk.cost_range('3-8 lakhs', 'INR crore'), 3 * LAKH, 8 * LAKH)

    def test_degenerate_equal_bounds(self, bk):
        approx_pair(bk.cost_range('1-1', 'INR crore'), CRORE, CRORE)

    def test_zero_lower_bound(self, bk):
        approx_pair(bk.cost_range('0-5', 'INR lakh'), 0, 5 * LAKH)

    @pytest.mark.parametrize('value', ['25', '25 crore', 'about 40 lakh', ''])
    def test_single_value_or_empty_returns_none(self, bk, value):
        assert bk.cost_range(value, 'INR crore') is None

    def test_text_only_returns_none(self, bk):
        assert bk.cost_range('not stated', 'text') is None

    def test_min_not_greater_than_max_for_real_shapes(self, bk):
        for v, u in [('0.01-0.05', 'INR crore (Rs 1-5 lakh)'), ('5-25', 'INR crore per year'), ('900-4400', 'INR crore'),
                     ('3-8 lakh', 'INR'), ('30-95 lakh', 'INR')]:
            lo, hi = bk.cost_range(v, u)
            assert lo <= hi, (v, u)

    @pytest.mark.xfail(strict=True, reason="GAP: 'thousand' is not a recognised unit word (MULT has 'k' but the regex "
                                           "only matches lakh|crore) -> '3-8 thousand' parses as Rs 3..8")
    def test_thousand_word(self, bk):
        approx_pair(bk.cost_range('3-8 thousand', 'INR'), 3000, 8000)

    @pytest.mark.xfail(strict=True, reason="GAP: unit words are matched case-sensitively; '3-8 Lakh' falls back to the "
                                           "unit field / Rs 1")
    def test_capitalised_word(self, bk):
        approx_pair(bk.cost_range('3-8 Lakh', 'INR'), 3 * LAKH, 8 * LAKH)


# ============================================================ AC2: money
class TestMoney:
    def test_nil_to_rs(self, bk):
        approx_money(bk.money('nil to Rs 5,000 per permit (estimate)'), 0, 5000)

    def test_nil_to_rs_case_insensitive(self, bk):
        approx_money(bk.money('Nil to Rs 5,000'), 0, 5000)

    def test_nil_to_rs_lakh(self, bk):
        approx_money(bk.money('nil to Rs 2 lakh'), 0, 2 * LAKH)

    def test_nil_to_rs_mid_string_slab(self, bk):
        approx_money(bk.money('Slab: nil to Rs 15,000; Rs 150 for 15,001-20,000; Rs 200/month above (vendor)'), 0, 15000)

    @pytest.mark.parametrize('text', ['nil', 'Nil; small local body fees may apply', 'none', 'free', 'no fee'])
    def test_plain_nil_is_zero(self, bk, text):
        approx_money(bk.money(text), 0, 0)

    def test_parenthetical_between_first_number_and_to(self, bk):
        approx_money(bk.money('Rs 100 (0 staff) to Rs 10,000+ by slab'), 100, 10000)

    def test_parenthetical_before_hyphen(self, bk):
        approx_money(bk.money('Rs 1 (approx) - 3 lakh'), 1 * LAKH, 3 * LAKH)

    def test_parenthetical_before_en_dash(self, bk):
        approx_money(bk.money('Rs 500 (min)\u20131,000'), 500, 1000)

    def test_parenthetical_without_range_is_single_value(self, bk):
        approx_money(bk.money('Rs 100 (0 staff) per year'), 100, 100)

    def test_plain_range(self, bk):
        approx_money(bk.money('Rs 5,000-25,000 agent/lawyer per candidate (estimate)'), 5000, 25000)

    def test_plus_parts_summed(self, bk):
        approx_money(bk.money('Rs 50,000-2,00,000 + Rs 1-3 lakh'), 150000, 500000)

    def test_single_value(self, bk):
        approx_money(bk.money('Deposit Rs 10,000 Assembly / Rs 25,000 LS; half for SC/ST'), 10000, 10000)

    def test_crore_word_on_second_bound_only(self, bk):
        approx_money(bk.money('Rs 1-2 crore'), 1 * CRORE, 2 * CRORE)

    @pytest.mark.parametrize('text', [None, '', 'nominal', 'not opened'])
    def test_unparseable_returns_none(self, bk, text):
        assert bk.money(text) is None

    def test_note_preserves_original_text(self, bk):
        t = 'nil to Rs 5,000 per permit (estimate)'
        assert bk.money(t)['note'] == t


# ============================================================ AC3: costs.json
PHASE_ORDER = ['phase:register', 'phase:symbol', 'phase:recognition', 'phase:power']


@pytest.fixture(scope='module')
def costs():
    return {c['id']: c for c in load('exports', 'costs.json')}


@pytest.fixture(scope='module')
def facts():
    return {f['id']: f for f in load('exports', 'facts.json')}


def oracle_range(value, unit):
    """Independent re-statement of AC1 (not the builder's code path)."""
    r = re.search(r'(\d[\d,]*\.?\d*)\s*(?:-|\u2013|to)\s*(\d[\d,]*\.?\d*)', value)
    if not r: return None
    after = re.match(r'\s*(lakh|crore)', value[r.end():])
    word = after.group(1) if after else next(iter(re.findall(r'lakh|crore', unit or '')), None)
    mult = {'lakh': LAKH, 'crore': CRORE, None: 1}[word]
    return float(r.group(1).replace(',', '')) * mult, float(r.group(2).replace(',', '')) * mult


class TestCostsExport:
    def test_recognition_range(self, costs):
        c = costs['cost:recognition']
        assert c['min_inr'] == pytest.approx(2e8) and c['max_inr'] == pytest.approx(9e8)

    @pytest.mark.parametrize('cid,lo,hi', [('cost:register', 1e5, 5e5), ('cost:symbol', 5e7, 2.5e8),
                                           ('cost:recognition', 2e8, 9e8), ('cost:power', 9e9, 4.4e10)])
    def test_growth_cost_values(self, costs, cid, lo, hi):
        assert costs[cid]['min_inr'] == pytest.approx(lo) and costs[cid]['max_inr'] == pytest.approx(hi)

    def test_every_cost_matches_leading_range_of_fact(self, costs, facts):
        assert costs, 'costs.json is empty'
        for cid, c in costs.items():
            assert c['fact_ids'], cid
            f = facts[c['fact_ids'][0]]
            exp = oracle_range(f['value'], f['unit'])
            assert exp is not None, (cid, f['value'])
            assert (c['min_inr'], c['max_inr']) == pytest.approx(exp), (cid, f['value'], f['unit'])

    def test_min_le_max(self, costs):
        for cid, c in costs.items():
            assert 0 <= c['min_inr'] <= c['max_inr'], cid

    def test_growth_phases_rise_by_min(self, costs):
        by_phase = {c['phase']: c for c in costs.values()}
        mins = [by_phase[p]['min_inr'] for p in PHASE_ORDER]
        assert all(a < b for a, b in zip(mins, mins[1:])), dict(zip(PHASE_ORDER, mins))

    def test_basis_echoes_fact_value(self, costs, facts):
        for cid, c in costs.items():
            assert c['basis'].startswith(facts[c['fact_ids'][0]]['value']), cid


# ============================================================ AC4: requirements.json
@pytest.fixture(scope='module')
def reqs():
    return load('exports', 'requirements.json')


def find_req(reqs, pattern):
    hits = [r for r in reqs if re.search(pattern, r['name'], re.I)]
    assert len(hits) == 1, f'{pattern!r} matched {[r["id"] for r in hits]}'
    return hits[0]


class TestRequirementsExport:
    def test_professional_tax_fee(self, reqs):
        """PT fee is the Rs 2,500/year per-person cap (Art. 276); 'nil to Rs 15,000' is the salary slab, not the fee.
        The generic 'nil to Rs X' slab parse stays covered synthetically in the money() tests above."""
        r = find_req(reqs, r'professional tax')
        assert r['fee_inr']['min'] == 0 and r['fee_inr']['max'] == pytest.approx(2500)

    def test_tg_shops_establishments_fee(self, reqs):
        r = find_req(reqs, r'shops and establishments.*telangana')
        assert r['fee_inr']['min'] == pytest.approx(100) and r['fee_inr']['max'] == pytest.approx(10000)

    def test_suvidha_pro_cost(self, reqs):
        r = find_req(reqs, r'^suvidha portal')
        assert r['pro_cost_inr']['min'] == 0 and r['pro_cost_inr']['max'] == pytest.approx(5000)

    def test_no_nil_to_text_parsed_as_zero_zero(self, reqs):
        """Regression guard: any 'nil to Rs X' text must not collapse to 0..0."""
        for r in reqs:
            for k in ('fee', 'pro_cost'):
                t, v = r.get(k + '_text') or '', r.get(k + '_inr')
                if re.search(r'\bnil\s+to\s+Rs', t, re.I):
                    assert v and v['max'] > 0, (r['id'], k, t, v)

    def test_money_fields_min_le_max(self, reqs):
        for r in reqs:
            for k in ('fee_inr', 'pro_cost_inr'):
                v = r.get(k)
                if isinstance(v, dict) and 'min' in v:
                    assert 0 <= v['min'] <= v['max'], (r['id'], k, v)
