"""Tests for the generated "Operational budget" chapter (chapter 2) and the
renumbering it causes (prose chapters 2..11 -> 3..12, generated 12..14 -> 13..15,
methods 15 -> 16).

Run after `python -I scripts/build.py G:/kparty`:
    python -m pytest -q G:/kparty/scripts/tests/test_dossier_budget.py
or without pytest:
    python G:/kparty/scripts/tests/test_dossier_budget.py
Root override: env DOSSIER_ROOT.
"""
import html, json, os, re, sys, warnings
from pathlib import Path

ROOT = Path(os.environ.get("DOSSIER_ROOT", "G:/kparty"))
DOS = ROOT / "dossier"
EXP = ROOT / "kg" / "exports"
BUDGET_TITLE = "Operational budget"

_cache = {}
def _memo(k, fn):
    if k not in _cache: _cache[k] = fn()
    return _cache[k]
def bud(): return _memo("b", lambda: json.loads((EXP / "budget.json").read_text(encoding="utf-8")))
def data(): return _memo("d", lambda: json.loads((DOS / "data.json").read_text(encoding="utf-8")))
def fact_ids(): return {f["id"] for f in data()["facts"]}
def page(): return _memo("h", lambda: (DOS / "index.html").read_text(encoding="utf-8"))
def md(): return _memo("m", lambda: (DOS / "dossier.md").read_text(encoding="utf-8"))
def text(h):
    """Visible text of an HTML fragment: scripts and tags dropped, entities decoded, whitespace collapsed."""
    h = re.sub(r"(?s)<script\b.*?</script>|<style\b.*?</style>", " ", h)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()
def loose(s):
    """Text with fact ids (rendered as chips), punctuation and spacing removed, for prose comparisons."""
    s = re.sub(r"\bWS\d+-\d+v?\b", " ", html.unescape(s))
    return re.sub(r"\s+", " ", re.sub(r"[^\w%]+", " ", s)).strip().lower()
def cells(row_html):
    return {html.unescape(l): c for l, c in re.findall(r'(?s)<td data-l="([^"]*)">(.*?)</td>', row_html)}
def rows(table_html): return [r for r in re.findall(r"(?s)<tr>(.*?)</tr>", table_html) if "<td" in r]
def tables(h): return re.findall(r'(?s)<table class="stack[^"]*">(.*?)</table>', h)

SEC = re.compile(r'(?s)<section class="band" id="ch-(\d+)">\s*(?:<div[^>]*>\s*)?<h2[^>]*>\s*(\d+)\.\s*(.*?)</h2>(.*?)</section>')
def sections():
    """[(id_number, heading_number, title_text, inner_html)] in page order."""
    return _memo("s", lambda: [(int(a), int(b), text(t), body) for a, b, t, body in SEC.findall(page())])
def by_title(prefix):
    hits = [s for s in sections() if s[2].startswith(prefix)]
    assert len(hits) == 1, f"{prefix!r}: {[(s[0], s[2]) for s in hits]}"
    return hits[0]
def budget_html(): return by_title(BUDGET_TITLE)[3]
def budget_text(): return text(budget_html())
def h3_block(title):
    """HTML from <h3>title</h3> to the next h3 (or end of chapter)."""
    m = re.search(rf"(?s)<h3>{re.escape(title)}</h3>(.*?)(?=<h3>|$)", budget_html())
    assert m, f"budget h3 missing: {title}"
    return m.group(1)

# ---- independent re-implementation of the chapter's money format ----
def cr(v):
    if v >= 1e7: return f"{round(v / 1e7, 2):,g} crore"
    if v >= 1e5: return f"{round(v / 1e5, 2):,g} lakh"
    return f"{v:,.0f}"
def brng(a, z):
    if a == z: return f"Rs {cr(a)}"
    ca, cz = cr(a), cr(z)
    if ca.split()[-1] == cz.split()[-1] and " " in ca: return f"Rs {ca.rsplit(' ', 1)[0]} to {cz}"
    return f"Rs {ca} to {cz}"
def bv(x): return brng(x["min"], x["max"])

def test_format_helper_boundaries():
    # sanity of the reference formatter at the unit limits (both sides)
    assert cr(99_999) == "99,999" and cr(100_000) == "1 lakh"
    assert cr(9_999_999) == "100 lakh" and cr(10_000_000) == "1 crore"
    assert brng(495_000, 1_320_000) == "Rs 4.95 to 13.2 lakh"
    assert brng(4_950_000, 15_700_000) == "Rs 49.5 lakh to 1.57 crore"
    assert brng(10_000_000, 10_000_000) == "Rs 1 crore"

# ================= chapter 2 exists and is in the nav =================
def test_budget_is_chapter_2():
    sid, num, title, _ = by_title(BUDGET_TITLE)
    assert (sid, num, title) == (2, 2, BUDGET_TITLE)
    assert sections()[1][2] == BUDGET_TITLE, "budget must directly follow the answer chapter"

def test_budget_in_nav_and_nav_matches_sections():
    nav = re.search(r'(?s)<nav class="nav"[^>]*>(.*?)</nav>', page())
    assert nav, "nav missing"
    links = re.findall(r'<a href="#(ch-\d+)">(.*?)</a>', nav.group(1))
    assert ("ch-2", BUDGET_TITLE) in links, links
    assert [l[0] for l in links] == [f"ch-{i}" for i in range(1, len(links) + 1)], links
    assert len(links) == len(sections()) == 16, (len(links), len(sections()))

def test_section_ids_unique_and_match_heading_numbers():
    ids = [s[0] for s in sections()]
    assert len(ids) == len(set(ids)), f"duplicate section ids: {sorted(i for i in ids if ids.count(i) > 1)}"
    bad = [(s[0], s[1], s[2][:40]) for s in sections() if s[0] != s[1]]
    assert not bad, f"section id != heading number: {bad}"
    assert [s[1] for s in sections()] == list(range(1, 17))

def test_chapter_order_by_title():
    want = ["The answer in one page", BUDGET_TITLE, "Registering the party", "Recognition and symbol", "Money law",
            "Seat math", "Party organisation", "The professional backend team", "Cost model", "Case studies",
            "Illegal election spending", "Public sentiment", "Compliance by phase", "Organisation and AI share",
            "What research says", "Source register and method"]
    got = [s[2] for s in sections()]
    assert len(got) == len(want) and all(g.startswith(w) for g, w in zip(got, want)), got

# ================= totals table =================
def _totals_rows():
    t = tables(h3_block("The answer"))
    assert t, "totals table missing"
    return [cells(r) for r in rows(t[0])]

def test_totals_table_matches_budget_json():
    b = bud()
    lab = {s["id"]: s["label"] for s in b["scenarios"]}
    assert all(set(c) == {"Scenario", "State", "Estimate"} for c in _totals_rows()), [list(c) for c in _totals_rows()]
    got = {(text(c["Scenario"]), text(c["State"])): text(c["Estimate"]) for c in _totals_rows()}
    # the figure shown is the buffered total (budget.json `totals`), never the sourced base
    want = {(lab[sc], st): bv(b["totals"][sc][st]) for sc in lab for st in b["states"]}
    assert got == want, {k: (got.get(k), v) for k, v in want.items() if got.get(k) != v}
    assert len(_totals_rows()) == len(b["scenarios"]) * len(b["states"]) == 4

def test_totals_spot_values():
    got = {(text(c["Scenario"]), text(c["State"])): text(c["Estimate"]) for c in _totals_rows()}
    assert got[("Recognition path", "TG")] == "Rs 69.89 to 272.4 crore"
    assert got[("Full slate", "AP")] == "Rs 205.12 to 387.78 crore"

def test_totals_are_sum_of_lines_and_buffered_base():
    b = bud(); up = 1 + b["uplift"]["rate"]
    for sc in b["totals"]:
        for st in b["states"]:
            for k in ("min", "max"):
                assert abs(sum(l["by"][sc][st][k] for l in b["lines"]) - b["totals"][sc][st][k]) < 1, (sc, st, k)
                assert abs(sum(l["base"][sc][st][k] for l in b["lines"]) - b["totals_base"][sc][st][k]) < 1, (sc, st, k)
                assert abs(b["totals_base"][sc][st][k] * up - b["totals"][sc][st][k]) <= 1, (sc, st, k)
            assert b["totals"][sc][st]["min"] <= b["totals"][sc][st]["max"], (sc, st)

def test_of_which_never_added():
    for l in bud()["lines"]:
        for o in l["of_which"]:
            assert o["added"] is False, (l["id"], o["id"])

# ---- the buffer is applied to every figure but never mentioned ----
BUFFER_WORDING = re.compile(r"planning buffer|\d+%\s*buffer|with(?: the)? buffer|unbuffered|sourced base|\buplift|buffered (?:figure|column|copy|value)", re.I)
FOOTNOTE = "Figures include a contingency above the sourced estimates; each line cites its sources."

def test_buffer_rate_unchanged_in_data():
    assert int(round(bud()["uplift"]["rate"] * 100)) == 65

def test_no_buffer_wording_in_budget_chapter():
    t = budget_text()
    m = BUFFER_WORDING.search(t)
    assert not m, t[max(0, m.start() - 60): m.end() + 60]
    assert text(bud()["uplift"]["assumption"]) not in t

def test_no_buffer_wording_anywhere_on_page():
    # visible text plus attributes (aria-labels, titles); "Buffer" the social-media tool and "45-65%" are unrelated
    p = re.sub(r"(?s)<script\b.*?</script>|<style\b.*?</style>", " ", page())
    hits = [p[max(0, m.start() - 60): m.end() + 60] for m in BUFFER_WORDING.finditer(html.unescape(p))]
    assert not hits, hits[:5]

def test_buffer_wording_scope_does_not_flag_unrelated_terms():
    for ok in ("Buffer (social-media scheduler)", "45-65% of seats", "a 65% share", "Hootsuite or Buffer"):
        assert not BUFFER_WORDING.search(ok), ok
    for bad in ("65% planning buffer", "with buffer", "with 65% buffer", "unbuffered", "Sourced base", "uplift"):
        assert BUFFER_WORDING.search(bad), bad

def test_contingency_footnote_once():
    h = budget_html()
    assert text(h).count(FOOTNOTE) == 1, text(h).count(FOOTNOTE)
    assert page().count(FOOTNOTE) == 1

# ================= line by line =================
def _line_block(lid):
    m = re.search(rf'(?s)<h4 id="bl-{re.escape(lid)}">(.*?)</h4>(.*?)(?=<h4 |<h3>|$)', budget_html())
    assert m, f"line subsection missing: {lid}"
    return m.group(1), m.group(2)

def test_every_line_has_subsection_with_description_assumption():
    L = bud()["lines"]
    assert L, "no budget lines"
    assert len(re.findall(r'<h4 id="bl-', budget_html())) == len(L)
    for l in L:
        head, body = _line_block(l["id"])
        assert text(head) == l["label"], (l["id"], text(head))
        t = text(body)
        assert loose(l["description"]) in loose(t), l["id"]
        # the page drops the buffer wording from the assumption ("The buffered figure" -> "The figure")
        assert loose("Assumption: " + l["assumption"].replace("The buffered figure", "The figure")) in loose(t), l["id"]
        assert "buffered" not in t.lower(), l["id"]
        assert "Formula:" in t, l["id"]
        rec, st = "recognition", bud()["states"][0]
        tier = re.search(r"Weakest source tier: ([^.;]+)", t)
        assert tier, l["id"]
        # figure then tier only: the buffered value, no base value
        m = re.search(r"Recognition path: (Rs .*?)\.? Weakest source tier:", t)
        assert m and m.group(1) == bv(l["by"][rec][st]), (l["id"], m and m.group(1))
        if bv(l["base"][rec][st]) != bv(l["by"][rec][st]):
            assert bv(l["base"][rec][st]) not in t, l["id"]

def test_where_it_goes_columns_show_buffered_estimate():
    rec, st = "recognition", bud()["states"][0]
    t = tables(h3_block("Where it goes"))[0]
    got = [cells(r) for r in rows(t)]
    assert len(got) == len(bud()["lines"])
    for c, l in zip(got, bud()["lines"]):
        assert list(c) == ["Line", "Estimate", "Share at midpoint", "Weakest source tier"], list(c)
        assert text(c["Line"]) == l["label"]
        assert text(c["Estimate"]) == bv(l["by"][rec][st]), l["id"]

def test_where_it_goes_links_each_line():
    blk = h3_block("Where it goes")
    for l in bud()["lines"]:
        assert f'href="#bl-{l["id"]}"' in blk, l["id"]

def test_every_of_which_item_listed_and_indicative_badged():
    rec, st = "recognition", bud()["states"][0]
    for l in bud()["lines"]:
        _, body = _line_block(l["id"])
        if not l["of_which"]:
            assert "Of which" not in text(body), l["id"]
            continue
        t = tables(body)
        assert t, f"{l['id']}: of_which table missing"
        got = [cells(r) for r in rows(t[0])]
        assert len(got) == len(l["of_which"]), l["id"]
        for c, o in zip(got, l["of_which"]):
            item = c["Item"]
            assert text(item).replace(" Indicative", "") == o["label"], (l["id"], text(item))
            assert ('class="badge low">Indicative<' in item) == bool(o["indicative"]), (l["id"], o["id"])
            assert set(c) == {"Item", "Formula", "Estimate", "Facts"}, list(c)
            assert text(c["Estimate"]) == bv(o["by"][rec][st]), (l["id"], o["id"])
            assert text(c["Formula"]), (l["id"], o["id"])

def test_formula_text_has_no_raw_cost_tokens():
    assert not re.search(r"\b(cost|phase):[\w-]+", budget_text()), re.search(r".{30}\b(cost|phase):[\w-]+.{10}", budget_text())

# ================= fact chips =================
def test_budget_chips_resolve_to_known_facts():
    chips = re.findall(r'<button class="chip"[^>]*data-id="([^"]+)"', budget_html())
    assert chips, "no chips in budget chapter"
    assert not set(chips) - fact_ids(), sorted(set(chips) - fact_ids())

def test_budget_json_fact_ids_exist_and_are_chipped():
    b, ids = bud(), fact_ids()
    want = {i for l in b["lines"] for i in l["fact_ids"]} | {i for l in b["lines"] for o in l["of_which"] for i in o["fact_ids"]}
    c = b["context"]
    want |= set(c["win_power"]["fact_ids"]) | set(c["reported_spend_per_candidate"]["fact_ids"])
    want |= {x["fact_id"] for k in ("spent", "income") for x in c["benchmarks"][k]}
    dangling = want - ids
    assert not dangling, f"budget.json fact ids missing from data.json (silently dropped): {sorted(dangling)}"
    chips = set(re.findall(r'data-id="([^"]+)"', budget_html()))
    assert not want - chips, sorted(want - chips)

# ================= shares =================
def test_shares_sum_to_about_100():
    widths = [float(w) for w in re.findall(r'class="bseg" style="width:([\d.]+)%', budget_html())]
    assert len(widths) == len(bud()["lines"]), widths
    assert abs(sum(widths) - 100) < 0.1, sum(widths)
    assert all(w >= 0 for w in widths)
    t = tables(h3_block("Where it goes"))[0]
    sh = [text(cells(r)["Share at midpoint"]) for r in rows(t)]
    assert all(re.fullmatch(r"\d+%|under 1%", s) for s in sh), sh
    tot = sum(int(s[:-1]) for s in sh if s != "under 1%")
    assert abs(tot - 100) <= len(sh), (tot, sh)

def test_shares_independently_recomputed():
    b = bud(); rec, st = "recognition", b["states"][0]
    mid = lambda x: (x["min"] + x["max"]) / 2
    tot = sum(mid(l["by"][rec][st]) for l in b["lines"])
    t = tables(h3_block("Where it goes"))[0]
    for c, l in zip((cells(r) for r in rows(t)), b["lines"]):
        v = 100 * mid(l["by"][rec][st]) / tot
        want = f"{v:.0f}%" if v >= 1 else "under 1%"
        assert text(c["Share at midpoint"]) == want, (l["id"], text(c["Share at midpoint"]), want)

# ================= context: not in the budget =================
def test_context_values_and_not_in_budget_label():
    blk = h3_block("Context: not in the budget")
    t = text(blk)
    c = bud()["context"]
    w, rs = c["win_power"], c["reported_spend_per_candidate"]
    assert w["added"] is False
    assert f"is {brng(w['min'], w['max'])}" in t, t[:300]
    assert loose(w["note"]) in loose(t)
    assert f"Rs {rs['min_crore']} to {rs['max_crore']} crore" in t
    assert "It is not guidance" in t and "nothing in the operational budget assumes or recommends it" in t
    assert "unbuffered" not in t
    tb = tables(blk)
    assert len(tb) == 2, len(tb)
    for key, tbl in zip(("spent", "income"), tb):
        got = [(text(cells(r)["Party and period"]), text(cells(r)["Amount"])) for r in rows(tbl)]
        want = [(x["label"], f"Rs {round(x['crore'], 2):g} crore") for x in c["benchmarks"][key]]
        assert got == want, (key, got, want)

def test_context_figures_not_buffered():
    # a buffered copy of the win-power band must not appear anywhere in the chapter
    w = bud()["context"]["win_power"]; up = 1 + bud()["uplift"]["rate"]
    assert brng(w["min"] * up, w["max"] * up) not in budget_text()

def test_win_power_outside_budget_sentence():
    t = budget_text()
    m = re.search(r"not the cost of winning power, which is reported at Rs 900(?: to |\u2013|-)4,400 crore and sits outside it", t)
    assert m, "outside-budget win-power sentence missing"

def test_win_power_not_in_totals():
    w = bud()["context"]["win_power"]
    for sc, v in bud()["totals"].items():
        for st, x in v.items():
            assert x["max"] < w["min"], (sc, st)

# ================= candidates cap =================
def test_forty_lakh_cap_note():
    blk = text(h3_block("Candidates: legal cap and party-side support"))
    assert "Rs 40 lakh a seat" in blk
    assert f"The per-seat figure in this budget is Rs {cr(4_000_000 * (1 + bud()['uplift']['rate']))}, which is above that cap" in blk
    assert "Rs 66 lakh" in blk
    assert "party-side support" in blk and "stay within their legal limit" in blk

# ================= gaps =================
def test_gaps_list_equals_budget_json():
    m = re.search(r"(?s)<h3>Not costed yet</h3>.*?<ul>(.*?)</ul>", budget_html())
    assert m, "gaps list missing"
    got = [text(x) for x in re.findall(r"(?s)<li>(.*?)</li>", m.group(1))]
    assert got == [text(g) for g in bud()["gaps"]], got
    assert got, "empty gaps list"

# ================= wording / hygiene =================
def test_no_first_election_cost_wording():
    for name, t in (("html", text(page())), ("md", md())):
        m = re.search(r"first[- ]?(s)?election\s+(cost|budget)|cost of (the|a) first election|first[- ]selection", t, re.I)
        assert not m, (name, m.group(0))

def test_no_nan_none_undefined_in_budget():
    t = budget_text()
    for bad in ("NaN", "None", "undefined", "null", "inf", "{{", "}}", "@@"):
        assert not re.search(rf"(?<![\w-]){re.escape(bad)}(?![\w-])", t), bad
    assert not re.search(r"Rs\s*(to|crore|lakh)\b|Rs\s*$", t), "empty money value"

def test_no_placeholders_in_page():
    t = text(page())
    for tok in ("{{BUDGET_CH}}", "{{METHODS_CH}}", "NaN", "undefined"):
        assert tok not in t, tok

def test_answer_chapter_points_to_budget():
    t = text(by_title("The answer in one page")[3])
    assert "Chapter 2 sets out an operational budget" in t

# ================= cross-reference correctness after renumbering =================
def _md_titles():
    """Old (pre-budget) chapter number -> title. Prose 1..11 come from dossier.md; old 12..14 were generated
    (compliance, organisation, lessons) and old 15 was methods (markdown '## 12.')."""
    t = {int(n): re.sub(r"\s+", " ", x).strip() for n, x in re.findall(r"(?m)^## (\d+)\.\s*(.+)$", md()) if int(n) <= 11}
    t.update({12: "Compliance by phase", 13: "Organisation and AI share", 14: "What research says", 15: "Source register and method"})
    return t
def _new_title(n):
    hits = [s for s in sections() if s[0] == n]
    assert len(hits) == 1, f"Chapter {n}: {len(hits)} sections with id ch-{n}"
    return hits[0][2]

def test_chapter_refs_point_to_existing_chapter():
    t = text(page())
    nums = {int(n) for n in re.findall(r"\bChapter (\d+)\b", t)}
    assert nums, "no Chapter N references"
    have = {s[0] for s in sections()}
    assert not nums - have, sorted(nums - have)

def test_chapter_refs_keep_their_original_target():
    """Each 'Chapter N' in dossier.md must, in the built page, point to a chapter with the same title as before."""
    old = _md_titles()
    t = text(page())
    checked, bad = 0, []
    for m in re.finditer(r"\bChapter (\d+)\b", md()):
        n = int(m[1])
        if n not in old: continue
        ctx = re.sub(r"\*\*|\[[^\]]*\]", "", md()[max(0, m.start() - 80):m.start()])
        ctx = re.sub(r"\s+", " ", ctx).strip()[-30:]
        hm = re.search(re.escape(ctx) + r"\s*Chapter (\d+)\b", t)
        if not hm: continue
        checked += 1
        new = int(hm[1])
        got = _new_title(new) if new in {s[0] for s in sections()} else None
        if got is None or not re.sub(r"\s+", " ", got).startswith(old[n][:25]):
            bad.append((ctx, f"md Chapter {n} = {old[n][:40]!r}", f"html Chapter {new} = {got!r}"))
    assert checked >= 4, f"only {checked} references could be located"
    assert not bad, bad

def test_known_cross_references():
    t = text(page())
    cases = [  # (text before the reference, expected target title prefix)
        ("Role-by-role headcount, cost and AI share are in", "Organisation and AI share"),
        ('each is marked "Verified, open questions" in', "Compliance by phase"),
        ("appear in", "Compliance by phase"),
        ("booth-level presence (see", "Party organisation"),
        ("Rs 40 lakh a seat (", "Money law"),
        ("the source register (", "Source register and method"),
    ]
    bad = []
    for before, want in cases:
        ms = list(re.finditer(re.escape(before) + r"\s*Chapter (\d+)\b", t))
        assert ms, f"reference not found: {before!r}"
        for m in ms:
            got = _new_title(int(m[1]))
            if not got.startswith(want): bad.append((before, int(m[1]), got[:40], want))
    assert not bad, bad

# ================= PDF =================
def test_pdf_has_budget_chapter():
    from pypdf import PdfReader
    t = "".join(p.extract_text() or "" for p in PdfReader(str(DOS / "Party-Dossier-TG-AP.pdf")).pages)
    assert "Operational budget" in t
    assert "Not costed yet" in t

if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    fails = 0
    for n, f in tests:
        try:
            with warnings.catch_warnings(record=True) as w:
                warnings.simplefilter("always"); f()
            print("PASS", n, *("WARN " + str(x.message)[:200] for x in w))
        except Exception as e:
            fails += 1; print("FAIL", n, type(e).__name__, str(e)[:300])
    print(f"{len(tests) - fails}/{len(tests)} passed"); sys.exit(1 if fails else 0)
