"""Tests for the drawn diagrams (scripts/diagrams_a.py, scripts/diagrams_b.py), the
visible-small-slices budget bar in chapter 2 (`ch_budget` / nested `widths()` in
build.py) and the light-only theme of the built page.

Run after `python -I scripts/build.py G:/kparty`:
    python -m pytest -q G:/kparty/scripts/tests/test_dossier_diagrams.py
Root override: env DOSSIER_ROOT.

Note: build.py runs the whole build on import, so the module-level `widths()` is lifted
out of build.py's source with `ast` and exec'd in isolation; production code is untouched.
"""
import ast, copy, html, json, os, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

ROOT = Path(os.environ.get("DOSSIER_ROOT", "G:/kparty"))
DOS = ROOT / "dossier"
EXP = ROOT / "kg" / "exports"
SCRIPTS = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS))
from diagrams_a import path_to_power, registration_flow, recognition_routes  # noqa: E402
from diagrams_b import budget_flow, field_structure, compliance_timeline  # noqa: E402

FLOOR = 2.5
FACT = re.compile(r"\bWS\d+-\d+v?\b")
SVGNS = "{http://www.w3.org/2000/svg}"
MAJOR = {"campaign", "running", "candidates"}
EVIL = "<&>"

_cache = {}
def _memo(k, fn):
    if k not in _cache: _cache[k] = fn()
    return _cache[k]
def ex(n): return _memo("x" + n, lambda: json.loads((EXP / f"{n}.json").read_text(encoding="utf-8")))
def page(): return _memo("h", lambda: (DOS / "index.html").read_text(encoding="utf-8"))
def mid(x): return (x["min"] + x["max"]) / 2

def hero():
    """Independent rebuild of build.py's HERO blob from kg/exports."""
    def make():
        thr = {x["id"]: x["value"] for x in ex("thresholds")}
        phs = {x["id"]: x for x in ex("phases")}
        asm = next(b for b in ex("bodies") if b["id"] == "body:assembly")
        H = {"phases": {k: {"money": phs[f"phase:{k}"]["money"] or "", "time": phs[f"phase:{k}"]["time"] or ""}
                        for k in ("register", "symbol", "recognition", "opposition", "power")}}
        for s in ("TG", "AP"):
            H[s] = {"n": asm["seats"][s], "two": int(re.match(r"\d+", thr["thr:para6a-i"][s])[0]),
                    "rec": thr["thr:para6a-iii"][s], "contest": thr["thr:para10b-contest"][s],
                    "lop": thr["thr:lop"][s], "maj": thr["thr:majority"][s]}
        return H
    return _memo("hero", make)

def all_figs(bud=None, state=None, thr=None, reqs=None, h=None):
    b = bud or ex("budget")
    return {
        "path_to_power": path_to_power(h or hero()),
        "registration_flow": registration_flow(),
        "recognition_routes": recognition_routes(thr or ex("thresholds")),
        "budget_flow": budget_flow(b, state or b["states"][0]),
        "field_structure": field_structure(),
        "compliance_timeline": compliance_timeline(reqs or ex("requirements")),
    }

FIG = re.compile(r'(?s)^<figure class="dgm">(<svg\b.*?</svg>)<figcaption>(.*?)</figcaption></figure>$')
def split(f):
    m = FIG.match(f)
    assert m, f[:200]
    return m.group(1), m.group(2)
def parse(svg): return ET.fromstring(svg)
def svg_text(svg):
    """All SVG text; each tspan line joined by a space (wrapped lines read as one phrase)."""
    return " ".join(" ".join(e.itertext()) for e in parse(svg).iter(SVGNS + "text"))

# ================= widths() lifted from build.py =================
def _widths():
    def make():
        src = (SCRIPTS / "build.py").read_text(encoding="utf-8")
        w = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "widths")
        ns = {}
        exec(compile(ast.Module(body=[w], type_ignores=[]), "build.py:widths", "exec"), ns)
        return ns["widths"]
    return _memo("w", make)

def _check_widths(shares, out):
    assert len(out) == len(shares)
    assert all(w >= FLOOR - 1e-9 for w in out), f"segment below floor: {out}"
    assert abs(sum(out) - 100) <= 0.05, f"sum {sum(out)}: {out}"
    big = [(s, w) for s, w in zip(shares, out) if s >= FLOOR]
    for (s1, w1), (s2, w2) in zip(big, big[1:]):
        assert (s1 < s2) == (w1 < w2) and (s1 == s2) == (abs(w1 - w2) < 1e-9), big

def test_widths_real_shares():
    b = ex("budget"); st = b["states"][0]
    m = [mid(l["by"]["recognition"][st]) for l in b["lines"]]
    shares = [100 * x / sum(m) for x in m]
    _check_widths(shares, _widths()(shares))

def test_widths_no_small_shares_unchanged():
    s = [10.0, 20.0, 30.0, 40.0]
    assert _widths()(s) == s

def test_widths_one_share_100():
    assert _widths()([100.0]) == [100.0]
    s = [100.0, 0.0, 0.0]
    out = _widths()(s)
    assert out[1:] == [FLOOR, FLOOR]
    _check_widths(s, out)

def test_widths_share_exactly_at_floor_alone():
    # at the floor counts as "not small": it is kept as is when nothing needs room
    s = [FLOOR, 97.5]
    assert _widths()(s) == s

def test_widths_share_exactly_at_floor_with_a_small_one():
    # 2.5 is not lifted, but the room taken by the 1% line rescales it to ~2.46 < floor
    s = [FLOOR, 1.0, 96.5]
    _check_widths(s, _widths()(s))

def test_widths_share_just_above_floor_with_many_small():
    s = [2.6, 0.1, 0.1, 0.1, 97.1]
    _check_widths(s, _widths()(s))

@pytest.mark.parametrize("s", [2.4999, 2.5001])
def test_widths_floor_both_sides(s):
    shares = [s, 100 - s]
    out = _widths()(shares)
    _check_widths(shares, out)
    if s < FLOOR: assert out[0] == FLOOR
    else: assert out[0] == pytest.approx(s)

def test_widths_all_shares_tiny_floor_cannot_hold():
    # 50 lines of 2% each: floor*n = 125 >= 100, so the floor cannot hold; spec: equal widths of 100/n
    s = [2.0] * 50
    out = _widths()(s)
    assert out == pytest.approx([100 / 50] * 50)
    assert abs(sum(out) - 100) <= 0.05

def test_widths_floor_times_n_exactly_100():
    # boundary: floor*n == 100 -> equal widths (here equal to the floor)
    out = _widths()([1.0] * 40)
    assert out == pytest.approx([2.5] * 40)

def test_widths_all_shares_small_floor_holds():
    # 10 lines of 1%: every share under the floor but floor*n = 25 < 100
    s = [1.0] * 10
    out = _widths()(s)
    assert out == pytest.approx([10.0] * 10)
    assert abs(sum(out) - 100) <= 0.05

def test_widths_empty_list():
    assert _widths()([]) == []

# ================= the budget bar on the built page =================
def _bar():
    m = re.search(r'(?s)<div class="bbar"[^>]*>(.*?)</div>\s*<ul class="bleg">(.*?)</ul>\s*(<p class="bnote">.*?</p>)?', page())
    assert m, "bbar + bleg not found"
    segs = re.findall(r'<span class="bseg" style="width:([\d.]+)%;background:(#[0-9A-Fa-f]{6})" data-share="([\d.]+)" title="([^"]*)"></span>', m.group(1))
    assert len(segs) == m.group(1).count('class="bseg"'), "bseg without data-share or in unexpected format"
    sw = re.findall(r'<li><span class="bsw" style="background:(#[0-9A-Fa-f]{6})"></span>(.*?)</li>', m.group(2))
    return [(float(w), c.upper(), float(d), html.unescape(t)) for w, c, d, t in segs], sw, m.group(3)

def test_bar_one_segment_per_line():
    segs, _, _ = _bar()
    assert [t for *_, t in segs] == [l["label"] for l in ex("budget")["lines"]]

def test_bar_widths_floor_and_sum():
    segs, _, _ = _bar()
    assert all(w >= FLOOR for w, *_ in segs), segs
    assert abs(sum(w for w, *_ in segs) - 100) <= 0.05

def test_bar_data_share_is_true_share():
    b = ex("budget"); st = b["states"][0]
    m = [mid(l["by"]["recognition"][st]) for l in b["lines"]]
    true = [100 * x / sum(m) for x in m]
    segs, _, _ = _bar()
    for (w, c, d, t), s in zip(segs, true):
        assert d == pytest.approx(s, abs=0.006), t
    assert sum(d for _, _, d, _ in segs) == pytest.approx(100, abs=0.05)

def test_bar_order_kept_for_large_segments():
    segs, _, _ = _bar()
    big = sorted([(d, w) for w, _, d, _ in segs if d >= FLOOR])
    assert [w for _, w in big] == sorted(w for _, w in big)

def test_bar_small_segments_drawn_at_floor():
    segs, _, _ = _bar()
    for w, _, d, t in segs:
        if d < FLOOR: assert w == FLOOR, t

def test_bar_minor_lines_distinct_colours():
    b = ex("budget")
    segs, _, _ = _bar()
    cols = [c for (w, c, d, t), l in zip(segs, b["lines"]) if l["id"] not in MAJOR]
    assert len(cols) == len(set(cols)), cols
    major = {c for (w, c, d, t), l in zip(segs, b["lines"]) if l["id"] in MAJOR}
    assert not (set(cols) & major)

def test_legend_swatches_match_bar_colours():
    segs, sw, _ = _bar()
    assert [c.upper() for c, _ in sw] == [c for _, c, _, _ in segs]
    for (c, lab), (_, _, _, t) in zip(sw, segs):
        assert html.unescape(lab).startswith(t)

def test_bnote_follows_bar():
    _, _, note = _bar()
    assert note and "visible" in note

# ================= the six diagram functions =================
@pytest.mark.parametrize("name", ["path_to_power", "registration_flow", "recognition_routes", "budget_flow", "field_structure", "compliance_timeline"])
def test_single_figure_svg_caption(name):
    f = all_figs()[name]
    assert f.count("<figure") == 1 and f.count("<svg") == 1 and f.count("<figcaption>") == 1
    svg, cap = split(f)
    root = parse(svg)
    assert root.tag == SVGNS + "svg"
    assert root.get("role") == "img" and (root.get("aria-label") or "").strip()
    assert cap.strip()

@pytest.mark.parametrize("name", ["path_to_power", "registration_flow", "recognition_routes", "budget_flow", "field_structure", "compliance_timeline"])
def test_no_fact_ids_inside_svg(name):
    svg, _ = split(all_figs()[name])
    assert not FACT.findall(svg)

def test_defs_ids_unique_across_figures():
    seen = {}
    for name, f in all_figs().items():
        svg, _ = split(f)
        for e in parse(svg).iter():
            i = e.get("id")
            if i:
                assert i not in seen, f"id {i} in {name} and {seen[i]}"
                seen[i] = name
        for ref in re.findall(r"url\(#([^)]+)\)", svg):
            assert re.search(rf'\bid="{re.escape(ref)}"', svg), f"{name}: url(#{ref}) unresolved"

def test_marker_and_gradient_ids_unique_in_page():
    ids = re.findall(r'\bid="([^"]+)"', page())
    in_svgs = [i for s in re.findall(r"(?s)<svg\b.*?</svg>", page()) for i in re.findall(r'<(?:marker|linearGradient|radialGradient)\b[^>]*\bid="([^"]+)"', s)]
    for i in in_svgs:
        assert ids.count(i) == 1, i

# ---- escaping with mutated copies of the real data ----
def _mutated_figs():
    b = copy.deepcopy(ex("budget"))
    for l in b["lines"]: l["label"] = EVIL + " " + l["label"] + " " + EVIL
    st = b["states"][0]; evil_st = f"T{EVIL}G"
    for l in b["lines"]:
        for path in l["by"].values():
            if st in path: path[evil_st] = path[st]
    for path in b["totals"].values():
        if st in path: path[evil_st] = path[st]
    t = copy.deepcopy(ex("thresholds"))
    for x in t:
        x["label"] = EVIL + " " + x["label"]; x["rule"] = x.get("rule", "") + EVIL
        x["value"] = {k: (f"{v} {EVIL}" if isinstance(v, str) else v) for k, v in x["value"].items()}
        x["unit"] = (x.get("unit") or "") + EVIL
    r = copy.deepcopy(ex("requirements"))
    for x in r: x["name"] = EVIL + " " + x["name"]
    h = copy.deepcopy(hero())
    for k in h["phases"]: h["phases"][k] = {"money": EVIL + " money", "time": EVIL + " time"}
    return {"budget_flow": budget_flow(b, evil_st), "recognition_routes": recognition_routes(t),
            "compliance_timeline": compliance_timeline(r), "path_to_power": path_to_power(h)}

@pytest.mark.parametrize("name", ["path_to_power", "recognition_routes", "budget_flow", "compliance_timeline"])
def test_mutated_labels_escaped(name):
    f = _mutated_figs()[name]
    svg, cap = split(f)
    root = parse(svg)  # raises if <&> leaked unescaped
    assert EVIL in svg_text(svg) or EVIL in (root.get("aria-label") or "")
    ET.fromstring(f"<c>{cap}</c>")  # caption fragment is well-formed too

# ---- budget_flow specifics ----
def _blocks(svg):
    """Right-hand blocks: the 320-wide card rects at x=520."""
    return [e for e in parse(svg).iter(SVGNS + "rect") if e.get("x") == "520" and e.get("width") == "320"]

@pytest.mark.parametrize("state", ["TG", "AP"])
def test_budget_flow_one_block_per_line(state):
    b = ex("budget")
    svg, _ = split(budget_flow(b, state))
    assert len(_blocks(svg)) == len(b["lines"])
    t = svg_text(svg)
    for l in b["lines"]:
        assert l["label"].split()[0] in t

def test_budget_flow_under_one_percent_labels():
    b = ex("budget"); st = b["states"][0]
    m = [mid(l["by"]["recognition"][st]) for l in b["lines"]]
    shares = [100 * x / sum(m) for x in m]
    svg, _ = split(budget_flow(b, st))
    pct = [("".join(e.itertext())) for e in parse(svg).iter(SVGNS + "text") if e.get("text-anchor") == "end"]
    assert len(pct) == len(shares)
    for p, s in zip(pct, shares):
        if s < 1: assert p == "under 1%"
        else: assert p == f"{s:.0f}%"

@pytest.mark.parametrize("s,label", [(0.999, "under 1%"), (1.0, "1%")])
def test_budget_flow_one_percent_boundary(s, label):
    b = copy.deepcopy(ex("budget")); st = b["states"][0]
    L = b["lines"][:2]
    L[0]["by"]["recognition"][st] = {"min": s, "max": s}
    L[1]["by"]["recognition"][st] = {"min": 100 - s, "max": 100 - s}
    b["lines"] = L
    svg, _ = split(budget_flow(b, st))
    pct = [("".join(e.itertext())) for e in parse(svg).iter(SVGNS + "text") if e.get("text-anchor") == "end"]
    assert pct[0] == label

def _rng(x):
    def cr(v):
        if v >= 1e7: return f"{round(v / 1e7, 2):,g} crore"
        if v >= 1e5: return f"{round(v / 1e5, 2):,g} lakh"
        return f"{v:,.0f}"
    a, z = x["min"], x["max"]
    if a == z: return f"Rs {cr(a)}"
    ca, cz = cr(a), cr(z)
    if ca.split()[-1] == cz.split()[-1] and " " in ca: return f"Rs {ca.rsplit(' ', 1)[0]} to {cz}"
    return f"Rs {ca} to {cz}"

@pytest.mark.parametrize("state", ["TG", "AP"])
def test_budget_flow_total_is_buffered_recognition_total(state):
    b = ex("budget")
    tot = b["totals"]["recognition"][state]
    # the total shown must be the buffered one: the sum of the buffered lines, not of the base
    assert tot["min"] == pytest.approx(sum(l["by"]["recognition"][state]["min"] for l in b["lines"]), rel=1e-6)
    svg, cap = split(budget_flow(b, state))
    assert cap == f"Recognition path, {state}."
    t = re.sub(r"\s+", " ", svg_text(svg).replace("\u00a0", " "))
    assert _rng(tot) in t
    assert re.search(r"\bbuffer\b|uplift", t, re.I) is None, t
    sub = [" ".join(e.itertext()) for e in parse(svg).iter(SVGNS + "text") if e.get("font-size") == "13" and e.get("text-anchor") == "middle"]
    assert state in sub, sub

# ---- recognition_routes uses exactly the para6a items ----
def test_recognition_routes_exactly_para6a():
    thr = ex("thresholds")
    want = [x for x in thr if x["id"].startswith("thr:para6a-")]
    svg, cap = split(recognition_routes(thr))
    rules = [("".join(e.itertext())) for e in parse(svg).iter(SVGNS + "text") if e.get("font-size") == "15" and e.get("fill") == "#FFFFFF"]
    assert sorted(rules) == sorted(x["rule"].replace("Para ", "") for x in want)
    other = [x for x in thr if not x["id"].startswith("thr:para6a-")]
    for x in other:
        assert x["label"].split(": ", 1)[-1] not in svg_text(svg)
    capids = set(FACT.findall(cap))
    assert capids == {f for x in want for f in x.get("fact_ids", [])}

def test_recognition_routes_ignores_non_para6a_and_handles_none():
    thr = [x for x in ex("thresholds") if not x["id"].startswith("thr:para6a-")]
    try:
        f = recognition_routes(thr)
    except (IndexError, ValueError) as e:
        pytest.fail(f"no para6a items -> crash: {e!r}")
    svg, _ = split(f)
    parse(svg)

# ---- compliance_timeline counts ----
def test_compliance_timeline_counts_match_requirements():
    reqs = ex("requirements")
    want = {}
    for r in reqs:
        want[r["phase"].split(":")[-1]] = want.get(r["phase"].split(":")[-1], 0) + 1
    svg, _ = split(compliance_timeline(reqs))
    nums = [int("".join(e.itertext())) for e in parse(svg).iter(SVGNS + "text") if e.get("font-size") == "38"]
    order = ["c-formation", "c-annual", "c-election", "c-polling", "c-local"]
    assert nums == [want[p] for p in order if p in want]
    assert sum(nums) == len(reqs)

def test_compliance_timeline_empty_requirements():
    f = compliance_timeline([])
    svg, _ = split(f)
    parse(svg)

def test_compliance_timeline_singular_label():
    reqs = ex("requirements")
    one = [r for r in reqs if r["phase"].endswith("c-local")][:1]
    svg, _ = split(compliance_timeline(one))
    t = svg_text(svg)
    assert "1 requirement" in re.sub(r"\s+", " ", t) or ("requirement" in t and "requirements" not in t)

# ================= built page =================
SECTION = re.compile(r'<section class="band" id="(ch-\d+)"')
def test_page_has_six_figures_in_expected_chapters():
    p = page()
    starts = [(m.start(), m.group(1)) for m in SECTION.finditer(p)]
    where = []
    for m in re.finditer(r'<figure class="dgm">', p):
        sec = [s for pos, s in starts if pos < m.start()]
        where.append(sec[-1] if sec else None)
    assert sorted(where, key=lambda s: int(s.split("-")[1])) == ["ch-1", "ch-2", "ch-3", "ch-4", "ch-7", "ch-13"]

def test_page_no_chip_inside_svg():
    for s in re.findall(r"(?s)<svg\b.*?</svg>", page()):
        assert 'class="chip"' not in s

def test_page_figure_svgs_well_formed_and_factless():
    figs = re.findall(r'(?s)<figure class="dgm">(<svg\b.*?</svg>)', page())
    assert len(figs) == 6
    for s in figs:
        parse(s)
        assert not FACT.findall(s)

def test_page_figcaption_fact_ids_are_chips():
    caps = re.findall(r'(?s)<figure class="dgm">.*?<figcaption>(.*?)</figcaption>', page())
    assert len(caps) == 6
    n = 0
    for c in caps:
        visible = re.sub(r"(?s)<button\b.*?</button>", "", c)
        assert not FACT.search(visible), f"raw fact id in caption: {c[:200]}"
        assert "[WS" not in c
        n += len(re.findall(r'<button class="chip" type="button" data-id="WS\d+-\d+v?">', c))
    assert n >= 4

def _css(): return " ".join(re.findall(r"(?s)<style\b[^>]*>(.*?)</style>", page()))

def test_page_light_theme_only():
    css = re.sub(r"\s+", "", _css())
    assert "prefers-color-scheme:dark" not in css
    assert "data-theme=dark" not in css and 'data-theme="dark"' not in css
    assert "color-scheme:lightdark" not in css

def test_page_accent_colour_present():
    assert "#0B5CFF" in _css().upper()
    assert re.search(r"--accent:#0B5CFF", _css(), re.I)
