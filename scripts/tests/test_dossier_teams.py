"""Tests for the team-based org chapter, staffing tables, compliance additions,
methods chapter link check and source register (dossier sub-task "teams").

Run after `python -I scripts/build.py G:/kparty`:
    python -m pytest -q G:/kparty/scripts/tests/test_dossier_teams.py
or without pytest:
    python G:/kparty/scripts/tests/test_dossier_teams.py
Root override: env DOSSIER_ROOT.
"""
import html, json, os, re, sys, warnings
from collections import Counter
from pathlib import Path

ROOT = Path(os.environ.get("DOSSIER_ROOT", "G:/kparty"))
DOS = ROOT / "dossier"
EXP = ROOT / "kg" / "exports"
STAGES = ("lean", "launch", "election")
STATES = ("TG", "AP")

_cache = {}
def _memo(k, fn):
    if k not in _cache: _cache[k] = fn()
    return _cache[k]
def ex(n): return _memo("ex:" + n, lambda: json.loads((EXP / f"{n}.json").read_text(encoding="utf-8")))
def data(): return _memo("d", lambda: json.loads((DOS / "data.json").read_text(encoding="utf-8")))
def page(): return _memo("h", lambda: (DOS / "index.html").read_text(encoding="utf-8"))
def pdf_text():
    def load():
        from pypdf import PdfReader
        return "".join(p.extract_text() or "" for p in PdfReader(str(DOS / "Party-Dossier-TG-AP.pdf")).pages)
    return _memo("p", load)
def section(n):
    m = re.search(rf'(?s)<section class="band" id="ch-{n}">(.*?)</section>', page())
    assert m, f"ch-{n} section missing"
    return m.group(1)
# Chapters are located by their h2 title, not by a fixed number (a generated chapter can shift the numbering).
TEAM, COMPLIANCE, ORG_AI, METHODS = ("The professional backend team", "Compliance by phase",
                                     "Organisation and AI share", "Source register and method")
def chap(title):
    """Inner HTML of the chapter section whose h2 reads 'N. <title>...'."""
    hits = [m.group(2) for m in re.finditer(r'(?s)<section class="band" id="ch-(\d+)">(.*?)</section>', page())
            if re.match(rf"\s*(?:<div[^>]*>\s*)?<h2[^>]*>\s*\d+\.\s*{re.escape(title)}", m.group(2))]
    assert len(hits) == 1, f"chapter titled {title!r}: {len(hits)} sections"
    return hits[0]
def text(h):
    """Visible text of an HTML fragment: tags dropped, entities decoded, whitespace collapsed."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()
def norm(s): return re.sub(r"\s+", " ", s.replace("\u2013", "-").replace("\u2014", "-")).strip()
def cells(row_html):
    return {html.unescape(l): c for l, c in re.findall(r'(?s)<td data-l="([^"]*)">(.*?)</td>', row_html)}
def rows(table_html): return [r for r in re.findall(r"(?s)<tr>(.*?)</tr>", table_html) if "<td" in r]

# ---- ch.13 parsed by team ----
def ch13_teams():
    """[(label, description_html, role_table_html, stage_table_html)] in page order."""
    def load():
        s = chap(ORG_AI)
        out = []
        for blk in re.split(r"<h3>", s)[1:]:
            label, rest = blk.split("</h3>", 1)
            tbls = re.findall(r'(?s)<table class="stack[^"]*">(.*?)</table>', rest)
            if "Staffing by stage" not in rest: continue
            desc = re.match(r"(?s)\s*<p>(.*?)</p>", rest)
            out.append((html.unescape(label), desc.group(1) if desc else "", tbls[0], tbls[1]))
        return out
    return _memo("t13", load)

# ---- independent re-computation of staffing totals from roles.json ----
HC = re.compile(r"^(\d+)(?:-(\d+))?")
def parse_hc(v):
    """(lo, hi, open_ended) or None when the count cannot be parsed."""
    m = HC.match(v or "")
    if not m: return None
    lo, hi = int(m[1]), int(m[2] or m[1])
    return lo, hi, bool(re.search(r"\+|outsourced|\(", v[m.end():]))
def role_counts(r, st):
    by = r.get("headcount_by_state")
    if by: return (by.get(st) or {})
    return r.get("headcount") or {}
def expected_totals(team):
    rid = {r["id"]: r for r in ex("roles")}
    tot = {st: {g: [0, 0, False] for g in STAGES} for st in STATES}
    for i in team["role_ids"]:
        r = rid[i]
        for st in STATES:
            for g in STAGES:
                p = parse_hc(role_counts(r, st).get(g))
                t = tot[st][g]
                if p is None: t[2] = True         # missing or unparsed: excluded -> "+"
                else: t[0] += p[0]; t[1] += p[1]; t[2] |= p[2]
    return tot
def fmt(lo, hi, plus): return (f"{lo:,}" if lo == hi else f"{lo:,}-{hi:,}") + ("+" if plus else "")

def stage_table(tbl):
    """{state: [lean, launch, election]} from a ch.13 per-team staffing table."""
    out = {}
    for r in rows(tbl):
        m = re.match(r'(?s)\s*<th scope="row">(\w+)</th>(.*)', r)
        assert m, r[:200]
        out[m.group(1)] = [text(c) for c in re.findall(r"(?s)<td>(.*?)</td>", m.group(2))]
    return out
def ch7_staff():
    s = chap(TEAM)
    m = re.search(r'(?s)<table class="stack[^"]*"><thead><tr><th>Team</th><th>TG: lean / launch / election</th><th>AP: lean / launch / election</th></tr></thead><tbody>(.*?)</tbody>', s)
    assert m, "ch.7 staffing table (@@STAFF@@) not rendered"
    out = []
    for r in rows(m.group(1)):
        c = cells(r)
        out.append((text(c["Team"]), {st: [x.strip() for x in text(c[f"{st}: lean / launch / election"]).split(" / ")] for st in STATES}))
    return out

# ================= AC1: ch.13 by team =================
def test_ac1_eight_teams_in_order_with_descriptions():
    teams = ex("teams")
    assert len(teams) == 8, len(teams)
    got = ch13_teams()
    assert [t[0] for t in got] == [t["label"] for t in teams]
    for (label, desc, _, _), t in zip(got, teams):
        assert t["description"].strip(), f"{t['id']}: empty description in teams.json"
        assert norm(t["description"]) in norm(text(desc)), label
    assert "organised into 8 teams" in text(chap(ORG_AI))

def test_ac1_team_heading_count_matches_export_not_more():
    # every h3 with a staffing summary is a team; no stray/duplicate team blocks
    labels = [t[0] for t in ch13_teams()]
    assert len(labels) == len(set(labels)) == len(ex("teams"))

def test_ac1_every_role_exactly_once_in_its_team():
    roles, teams = ex("roles"), ex("teams")
    tid = {t["label"]: t for t in teams}
    seen = Counter()
    where = {}
    for label, _, rt, _ in ch13_teams():
        for r in rows(rt):
            name = text(cells(r)["Role"])
            seen[name] += 1
            where.setdefault(name, []).append(label)
    names = Counter(r["name"] for r in roles)
    assert sum(seen.values()) == len(roles), (sum(seen.values()), len(roles))
    for r in roles:
        assert seen[r["name"]] == names[r["name"]], (r["id"], seen[r["name"]])
        team = next(t for t in teams if r["id"] in t["role_ids"])
        assert team["label"] in where[r["name"]], (r["id"], where[r["name"]], team["label"])
    assert all(len(where[n]) == 1 for n in where if names[n] == 1)
    assert set(seen) == set(names), set(seen) ^ set(names)

def test_ac1_team_role_ids_partition_roles():
    ids = [i for t in ex("teams") for i in t["role_ids"]]
    assert len(ids) == len(set(ids)), [i for i, c in Counter(ids).items() if c > 1]
    assert set(ids) == {r["id"] for r in ex("roles")}

def _row_for(role):
    for label, _, rt, _ in ch13_teams():
        for r in rows(rt):
            c = cells(r)
            if text(c["Role"]) == role["name"]: return c
    raise AssertionError(f"no row for {role['id']}")

def test_ac1_ai_share_matches_roles_json():
    bad = []
    for r in ex("roles"):
        c = text(_row_for(r)["AI share"])
        a = r.get("ai")
        if not a:
            if c != "\u2013": bad.append((r["id"], c))
            continue
        want = f'{a["share_min"]:g}\u2013{a["share_max"]:g}%'
        if not c.startswith(want): bad.append((r["id"], want, c))
        tag = "(estimate)" if a.get("is_estimate") else "(sourced)"
        if tag not in c: bad.append((r["id"], tag, c))
    assert not bad, bad[:10]

def test_ac1_ai_share_revised_values():
    rid = {r["id"]: r for r in ex("roles")}
    for i, lo, hi in (("role:fundraising", 10, 25), ("role:accountant", 40, 60), ("role:it-cell", 25, 45)):
        a = rid[i]["ai"]
        assert (a["share_min"], a["share_max"]) == (lo, hi), (i, a["share_min"], a["share_max"])
        assert text(_row_for(rid[i])["AI share"]).startswith(f"{lo}\u2013{hi}%"), i

def test_ac1_ai_share_bounds_sane():
    for r in ex("roles"):
        a = r.get("ai")
        if a: assert 0 <= a["share_min"] <= a["share_max"] <= 100, (r["id"], a["share_min"], a["share_max"])

def test_ac1_cost_column_by_cost_kind():
    bad = []
    for r in ex("roles"):
        c = text(_row_for(r)["Monthly cost, lean / launch / election"])
        k = r["cost_kind"]
        if k == "volunteer": ok = c == "unpaid (volunteer)"
        elif k == "office-bearer": ok = c == "unpaid (office-bearer)"
        elif not r.get("monthly_cost_inr"): ok = c == "not sourced" and k == "paid"
        else: ok = c.startswith("Rs ") and c.endswith("per month") and "not sourced" not in c and "unpaid" not in c
        if not ok: bad.append((r["id"], k, c))
    assert not bad, bad[:10]

def test_ac1_not_sourced_only_for_paid_null_cost():
    hits = [r["id"] for r in ex("roles") if text(_row_for(r)["Monthly cost, lean / launch / election"]) == "not sourced"]
    want = [r["id"] for r in ex("roles") if r["cost_kind"] == "paid" and not r.get("monthly_cost_inr")]
    assert sorted(hits) == sorted(want)
    # no non-paid role (outsourced/volunteer/office-bearer) ever reads "not sourced"
    assert not [r["id"] for r in ex("roles") if r["cost_kind"] != "paid" and r["id"] in hits]

def test_ac1_cost_values_match_min_max():
    for r in ex("roles"):
        m = r.get("monthly_cost_inr")
        if not m or r["cost_kind"] in ("volunteer", "office-bearer"): continue
        c = text(_row_for(r)["Monthly cost, lean / launch / election"])
        for g in STAGES:
            if m.get(g): assert f"Rs {m[g]['min']:,.0f}\u2013{m[g]['max']:,.0f}" in c, (r["id"], g, c)

def test_ac1_cost_kind_enum():
    assert {r["cost_kind"] for r in ex("roles")} <= {"paid", "volunteer", "office-bearer", "outsourced"}

def test_ac1_state_headcounts_shown_separately():
    by_roles = [r for r in ex("roles") if r.get("headcount_by_state")]
    assert by_roles, "no role has headcount_by_state"
    for r in by_roles:
        raw = _row_for(r)["Headcount, lean / launch / election"]
        parts = [text(p) for p in re.split(r"<br\s*/?>", raw)]
        assert len(parts) == 2, (r["id"], parts)
        for st, p in zip(STATES, parts):
            v = r["headcount_by_state"].get(st)
            want = f"{st} " + " / ".join(v[g] if v and v.get(g) is not None else "\u2013" for g in STAGES) if v else f"{st} not sourced"
            assert p == want, (r["id"], p, want)
        assert "both states" not in text(raw)

def test_ac1_state_headcount_spot_values():
    rid = {r["id"]: r for r in ex("roles")}
    c = text(_row_for(rid["role:ac-incharge"])["Headcount, lean / launch / election"])
    assert "TG 0 / 40 / 119" in c and "AP 0 / 58 / 175" in c, c
    c = text(_row_for(rid["role:polling-agent"])["Headcount, lean / launch / election"])
    assert "TG 0 / 0 / 106965" in c and "AP 0 / 0 / 139167" in c, c

def test_ac1_tg_ap_differ_where_sourced_differently():
    # TG and AP must not be collapsed into one number when the export differs
    for r in ex("roles"):
        by = r.get("headcount_by_state")
        if by and by.get("TG") != by.get("AP"):
            c = text(_row_for(r)["Headcount, lean / launch / election"])
            assert c.count("TG ") == 1 and c.count("AP ") == 1, (r["id"], c)

def test_ac1_shared_headcount_labelled_both_states():
    for r in ex("roles"):
        if r.get("headcount") and not r.get("headcount_by_state"):
            c = text(_row_for(r)["Headcount, lean / launch / election"])
            assert c == "both states: " + " / ".join(r["headcount"][g] for g in STAGES), (r["id"], c)

def test_ac1_household_leader_shows_note_not_numbers():
    r = next(x for x in ex("roles") if x["id"] == "role:household-leader")
    assert not r.get("headcount") and not r.get("headcount_by_state")
    assert (r.get("headcount_note") or "").strip()
    c = text(_row_for(r)["Headcount, lean / launch / election"])
    assert re.sub(r"\s+", "", c) == re.sub(r"\s+", "", r["headcount_note"]), c   # ids in the note render as chips
    assert not c.startswith(("both states", "TG ", "AP ")), c

def test_ac1_roles_without_any_count_show_note_or_dash():
    for r in ex("roles"):
        if not r.get("headcount") and not r.get("headcount_by_state"):
            c = text(_row_for(r)["Headcount, lean / launch / election"])
            want = re.sub(r"\s+", "", r.get("headcount_note") or "") or "\u2013"
            assert re.sub(r"\s+", "", c) == want, (r["id"], c)

def test_ac1_reports_to_resolves():
    rid = {r["id"]: r for r in ex("roles")}
    for r in ex("roles"):
        c = text(_row_for(r)["Reports to"])
        p = rid.get(r["reports_to"])
        assert c == (p["name"] if p else "\u2013 (top of tree)"), (r["id"], c)

# ================= AC2: staffing-by-stage tables =================
def test_ac2_ch13_stage_tables_match_independent_totals():
    for (label, _, _, st_tbl), t in zip(ch13_teams(), ex("teams")):
        got, exp = stage_table(st_tbl), expected_totals(t)
        assert set(got) == set(STATES), (label, got.keys())
        for st in STATES:
            assert got[st] == [fmt(*exp[st][g]) for g in STAGES], (label, st, got[st])

def test_ac2_ch7_table_matches_independent_totals():
    got = ch7_staff()
    teams = ex("teams")
    assert [g[0] for g in got] == [t["label"] for t in teams]
    for (label, vals), t in zip(got, teams):
        exp = expected_totals(t)
        for st in STATES:
            assert vals[st] == [fmt(*exp[st][g]) for g in STAGES], (label, st, vals[st])

def test_ac2_ch7_and_ch13_agree_every_team_state_stage():
    c13 = {label: stage_table(st) for label, _, _, st in ch13_teams()}
    c7 = dict(ch7_staff())
    assert set(c13) == set(c7)
    diff = [(t, st, i, c7[t][st][i], c13[t][st][i]) for t in c7 for st in STATES for i in range(3) if c7[t][st][i] != c13[t][st][i]]
    assert not diff, diff[:10]

def test_ac2_plus_only_where_excluded():
    # "+" must coincide exactly with a missing, unparsed or open-ended count in the team
    for label, vals in ch7_staff():
        t = next(x for x in ex("teams") if x["label"] == label)
        exp = expected_totals(t)
        for st in STATES:
            for g, v in zip(STAGES, vals[st]):
                assert v.endswith("+") == exp[st][g][2], (label, st, g, v)

def test_ac2_parse_edges():
    assert parse_hc("0") == (0, 0, False)
    assert parse_hc("1-2") == (1, 2, False)
    assert parse_hc("10+") == (10, 10, True)
    assert parse_hc("1 + outsourced CA") == (1, 1, True)
    assert parse_hc("300-1000 (part-time, ~1-3 per assembly seat plus supervisors)") == (300, 1000, True)
    assert parse_hc(None) is None and parse_hc("") is None and parse_hc("outsourced") is None
    assert fmt(0, 0, False) == "0" and fmt(999, 1000, True) == "999-1,000+"

def test_ac2_every_export_count_is_parseable():
    # an unparsable count silently becomes "+" in totals; flag it so it is a deliberate choice
    bad = [(r["id"], st, g, role_counts(r, st).get(g)) for r in ex("roles") for st in STATES for g in STAGES
           if role_counts(r, st).get(g) is not None and parse_hc(role_counts(r, st).get(g)) is None]
    assert not bad, bad

def test_ac2_no_leftover_placeholders():
    h = page()
    for tok in ("@@STAFF@@", "{{KG_", "{{METHODS_CH}}", "__DATA__", "__PRINTREG__", "__SECTIONS__"):
        assert tok not in h, tok
    p = pdf_text()
    for tok in ("@@STAFF@@", "{{KG_"):
        assert tok not in p, tok

# ================= AC3: ch.12 new requirements =================
def _req_row(name):
    s = chap(COMPLIANCE)
    for r in rows(s):
        c = cells(r)
        if "Requirement" in c and text(c["Requirement"]).replace(" Unverified", "") == name: return c
    raise AssertionError(f"ch.12 row missing: {name}")

def test_ac3_new_requirements_with_fee_text():
    reqs = ex("requirements")
    for key in ("Shops and Establishments registration (party office)", "IT Rules"):
        cand = [r for r in reqs if key in r["name"] and ("AP " in r["name"] or "domain" in r["name"] or ".IN" in r["name"])]
        assert len(cand) == 1, (key, [r["name"] for r in cand])
        r = cand[0]
        assert (r.get("fee_text") or "").strip(), r["id"]
        assert r["verified"], r["id"]
        c = _req_row(r["name"])
        assert text(c["Official fee"]) == re.sub(r"\s+", " ", r["fee_text"]).strip(), (r["id"], text(c["Official fee"]))
        assert "Unverified" not in text(c["Requirement"]), r["id"]
    assert "AP Shops and Establishments" in text(chap(COMPLIANCE))
    assert ".IN domain" in text(chap(COMPLIANCE))

def test_ac3_every_requirement_listed_once():
    names = Counter(r["name"] for r in ex("requirements") if r["phase"] in {p["id"] for p in ex("phases") if p["kind"] == "compliance"})
    s = chap(COMPLIANCE)
    got = Counter(text(cells(r)["Requirement"]).replace(" Unverified", "") for r in rows(s) if "Requirement" in cells(r))
    assert got == names, (got - names, names - got)

# ================= AC4: ch.15 =================
def _li(label):
    m = re.search(rf"(?s)<li><strong>{re.escape(label)}</strong>(.*?)</li>\s*(?=<li><strong>|</ul>)", chap(METHODS))
    assert m, label
    return text(m.group(1))

def test_ac4_weak_nodes_zero():
    assert json.loads((ROOT / "kg" / "weak-nodes.json").read_text(encoding="utf-8")) == []
    assert _li("Weak nodes:").startswith("0."), _li("Weak nodes:")

def test_ac4_link_counts_match_sources_export():
    src = ex("sources")
    ls = Counter(s.get("link_status") for s in src)
    line = _li("Link check:")
    assert f"all {len(src)} sources were link-checked" in line, line
    for k, phrase in (("ok", "opened (ok)"), ("blocked", "blocked automated access"), ("error", "returned an error"),
                      ("dead", "dead link"), ("none", "have no URL")):
        m = re.search(rf"(\d+) (?:are )?{re.escape(phrase)}", line) or re.search(rf"(\d+) [^,.;]*?{re.escape(phrase)}", line)
        assert m and int(m.group(1)) == ls.get(k, 0), (k, ls.get(k, 0), line)
    arch = sum(1 for s in src if s.get("archive_url"))
    assert f"{arch} sources also have an archive copy" in line, line
    assert sum(ls.values()) == len(src)
    assert set(ls) <= {"ok", "blocked", "error", "dead", "none"}, ls

def test_ac4_data_sources_match_export_status():
    d = {s["sid"]: s for s in data()["sources"]}
    e = {s["sid"]: s for s in ex("sources")}
    assert d.keys() == e.keys()
    assert [k for k in e if (d[k].get("link_status"), d[k].get("archive_url") or "") != (e[k].get("link_status"), e[k].get("archive_url") or "")] == []

def _open_list():
    m = re.search(r"(?s)<strong>Not verified from primary text \(still open\):</strong>(.*?)</ul>", chap(METHODS))
    assert m, "still-open list missing"
    return text(m.group(1))

def test_ac4_still_open_includes_it_act_and_ap_households():
    o = _open_list()
    assert "IT Act s.79" in o, o
    assert re.search(r"households in Andhra Pradesh", o), o

RESOLVED = {  # keyword in ch.15 resolved line -> requirement name pattern in requirements.json
    "ESI": r"^ESI registration", "PAN": r"Party PAN", "professional tax": r"Professional tax",
    "loudspeaker": r"^Loudspeaker permission", "police": r"^Police permission",
    "AP Shops and Establishments": r"^AP Shops and Establishments", "IT Rules": r"IT Rules 2021 duties \+ \.IN domain",
}
def test_ac4_resolved_not_in_still_open():
    o = _open_list()
    for k in ("ESI", "PAN", "Noise Rules", "33A", "125A", "police act", "professional tax", "loudspeaker", "Shops and Establishments", "IT Rules", ".IN"):
        assert k.lower() not in o.lower(), k

def test_ac4_resolved_items_verified_in_ch12():
    line = _li("Resolved since the first edition:")
    bad = []
    for k, pat in RESOLVED.items():
        assert k.lower() in line.lower(), k
        hits = [r for r in ex("requirements") if re.search(pat, r["name"])]
        assert hits, (k, pat)
        for r in hits:
            if not r["verified"] or "Unverified" in text(_req_row(r["name"])["Requirement"]): bad.append((k, r["name"]))
    assert not bad, f"ch.15 says resolved/verified but ch.12 still marks Unverified: {bad}"

# ================= AC5: source register =================
def _print_items():
    m = re.search(r'(?s)<ol class="regl">(.*?)</ol>', page())
    assert m, "print register missing"
    return re.findall(r"(?s)<li>(.*?)</li>", m.group(1))

def _item_for(items):
    return {re.match(r"<b>([^<]+)</b>", i).group(1): i for i in items}

def test_ac5_print_register_lists_every_source():
    items = _item_for(_print_items())
    assert set(items) == {s["sid"] for s in data()["sources"]}

def test_ac5_archive_links_shown():
    items = _item_for(_print_items())
    arch = [s for s in data()["sources"] if s.get("archive_url")]
    assert arch, "no source has archive_url"
    for s in arch:
        assert "Archive:" in items[s["sid"]] and html.escape(s["archive_url"]) in items[s["sid"]], s["sid"]
    for s in data()["sources"]:
        if not s.get("archive_url"): assert "Archive:" not in items[s["sid"]], s["sid"]

def test_ac5_blocked_tagged_and_only_blocked():
    items = _item_for(_print_items())
    for s in data()["sources"]:
        assert ("[bot-blocked]" in items[s["sid"]]) == (s.get("link_status") == "blocked"), s["sid"]

def test_ac5_dead_and_error_tagged_in_print_register():
    items = _item_for(_print_items())
    bad = [(s["sid"], s["link_status"]) for s in data()["sources"]
           if s.get("link_status") in ("dead", "error") and f'[{s["link_status"]}]' not in items[s["sid"]]]
    assert not bad, f"dead/error sources not tagged in the static (print/PDF) register: {bad}"

def test_ac5_live_register_script_tags_status_and_archive():
    h = page()
    assert 'arch:s.archive_url||""' in h and 'ls:s.link_status||""' in h
    assert '"[bot-blocked]' in h or "[bot-blocked]" in h
    assert 'r.ls==="dead"' in h and 'r.ls==="error"' in h and '"archive copy"' in h

def test_ac5_pdf_register_tags():
    p = re.sub(r"\s+", "", pdf_text())   # PDF extraction can break a tag across lines
    n_blocked = sum(1 for s in data()["sources"] if s.get("link_status") == "blocked")
    assert p.count("[bot-blocked]") == n_blocked, (p.count("[bot-blocked]"), n_blocked)
    assert p.count("Archive:") == sum(1 for s in data()["sources"] if s.get("archive_url"))

# ================= AC6: no stale figures =================
def _visible_html():
    h = re.sub(r"(?s)<script\b.*?</script>", " ", page())
    return text(h)
def _strip_titles(t):
    t = norm(t)
    for s in sorted(data()["sources"], key=lambda s: -len(s["title"])):
        t = t.replace(norm(s["title"]), " ")
    for f in data()["facts"]:
        if f.get("source_title"): t = t.replace(norm(f["source_title"]), " ")
    return t
STALE_RANGE = re.compile(r"20\s*[-\u2013\u2014]\s*90\s*lakh", re.I)

def test_ac6_no_stale_recognition_range():
    for name, t in (("html", _visible_html()), ("pdf", pdf_text())):
        assert not STALE_RANGE.search(t), (name, STALE_RANGE.search(t).group(0))

def test_ac6_no_47_roles():
    for name, t in (("html", _visible_html()), ("pdf", pdf_text()), ("md", (DOS / "dossier.md").read_text(encoding="utf-8"))):
        assert not re.search(r"\b47\s+roles\b", t), name

def test_ac6_rs85_crore_only_inside_titles():
    for name, t in (("html", _visible_html()), ("pdf", pdf_text())):
        rest = _strip_titles(t)
        m = re.search(r"Rs\.?\s*85\s*crore", rest)
        assert not m, (name, rest[max(0, m.start() - 120):m.end() + 60])

def test_ac6_role_count_text_matches_export():
    n = len(ex("roles"))
    for m in re.finditer(r"\b(\d+)\s+roles\b", _visible_html()):
        # "N roles" within a team's staffing note is per team; a party-wide count must equal the export
        if int(m.group(1)) > max(len(t["role_ids"]) for t in ex("teams")):
            assert int(m.group(1)) == n, m.group(0)

# ================= AC7: chips and citations exist =================
def test_ac7_every_chip_in_data():
    ids = {f["id"] for f in data()["facts"]}
    chips = set(re.findall(r'<button class="chip"[^>]*data-id="([^"]+)"', page()))
    assert chips, "no chips"
    assert not chips - ids, sorted(chips - ids)[:20]

def test_ac7_ch13_chips_cover_role_and_team_facts():
    ids = {f["id"] for f in data()["facts"]}
    s = chap(ORG_AI)
    chips = set(re.findall(r'data-id="([^"]+)"', s))
    want = {i for t in ex("teams") for i in t["fact_ids"]} | {i for r in ex("roles") for i in (r["fact_ids"] or []) + ((r.get("ai") or {}).get("fact_ids") or [])}
    assert not (want & ids) - chips, sorted((want & ids) - chips)[:20]
    dangling = want - ids
    assert not dangling, f"role/team fact ids not in data.json (silently dropped): {sorted(dangling)[:20]}"

def test_ac7_no_raw_ws_ids_outside_chips():
    ids = {f["id"] for f in data()["facts"]}
    h = re.sub(r"(?s)<script\b.*?</script>|<button class=\"chip\".*?</button>|<code>.*?</code>", " ", page())
    raw = set(re.findall(r"\bWS\d+-\d+v?\b", text(h)))
    assert not raw - ids, sorted(raw - ids)[:20]

def test_ac7_data_fact_ids_unique():
    c = Counter(f["id"] for f in data()["facts"])
    assert not [k for k, v in c.items() if v > 1]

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
