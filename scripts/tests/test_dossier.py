"""Edge-case tests for the dossier build (merge.py + build.py outputs).

Run after `python -I scripts/build.py G:/kparty`:
    python -m pytest -q G:/kparty/scripts/tests/test_dossier.py
or without pytest:
    python G:/kparty/scripts/tests/test_dossier.py
Root override: env DOSSIER_ROOT.
"""
import glob, json, os, re, sys, warnings
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(os.environ.get("DOSSIER_ROOT", "G:/kparty"))
DOS = ROOT / "dossier"
TYPES = ["official", "legal", "research", "news", "social"]
CONF = {"high", "medium", "low"}
ALLOWED_HOSTS = {"cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com"}
ID_RE = re.compile(r"\bWS\d+-\d+v?\b")
RANGE_RE = re.compile(r"\b(WS\d+)-(\d+)(v?)\.\.(?:WS\d+-)?(\d+)(v?)\b")
EVIL = re.compile(r"how\s+to\s+(distribute|bribe|buy\s+votes?|hand\s+out\s+cash|hide\s+(cash|money)|evade|launder|avoid\s+(seizure|detection))", re.I)

_cache = {}
def research():
    if "r" not in _cache:
        _cache["r"] = {f: json.loads(Path(f).read_text(encoding="utf-8"))
                       for f in sorted(glob.glob(str(ROOT / "research" / "ws*.json")))}
    return _cache["r"]
def data():
    if "d" not in _cache:
        _cache["d"] = json.loads((DOS / "data.json").read_text(encoding="utf-8"))
    return _cache["d"]
def fact_ids(): return {f["id"] for f in data()["facts"]}
def md(): return (DOS / "dossier.md").read_text(encoding="utf-8")
def page(): return (DOS / "index.html").read_text(encoding="utf-8")
def chips(): return set(re.findall(r'<button class="chip"[^>]*data-id="([^"]+)"', page()))
def md_ids():
    """Every WS id cited in dossier.md (single ids + range endpoints)."""
    return set(ID_RE.findall(md()))
def md_expanded():
    """Single ids plus range interiors that exist in data (build drops missing ones)."""
    ids, out = fact_ids(), set()
    text = md()
    for m in RANGE_RE.finditer(text):
        ws, a, _, b, _ = m.groups()
        w = len(a)
        out |= {f"{ws}-{n:0{w}d}" for n in range(int(a), int(b) + 1)} & ids
    out |= set(ID_RE.findall(RANGE_RE.sub(" ", text)))
    return out
def pdf_text():
    if "p" not in _cache:
        from pypdf import PdfReader
        r = PdfReader(str(DOS / "Party-Dossier-TG-AP.pdf"))
        _cache["p"] = (r, "".join(p.extract_text() or "" for p in r.pages))
    return _cache["p"]

# ---------- AC1: research files ----------
def test_ac1_research_files_present_and_parse():
    r = research()
    assert len(r) >= 1, "no research/ws*.json files"
    for f, v in r.items():
        assert isinstance(v, list) and v, f"{f}: not a non-empty list"

def test_ac1_fact_fields_and_enums():
    # facts now come from kg/exports/facts.json (via data.json), not the research files
    bad, gaps = [], []
    for f, facts in {"kg/exports/facts.json": data()["facts"]}.items():
        for x in facts:
            for k in ("id", "claim"):
                if not isinstance(x.get(k), str) or not x[k].strip(): bad.append((f, x.get("id"), k))
            if not isinstance(x.get("value"), str): bad.append((f, x.get("id"), "value not str"))
            if not (x.get("source_url") or "").strip() and not (x.get("is_estimate") or "is_estimate:true" in x.get("notes", "")): gaps.append(x.get("id"))
            if x.get("source_type") not in TYPES: bad.append((f, x.get("id"), "source_type", x.get("source_type")))
            if x.get("confidence") not in CONF: bad.append((f, x.get("id"), "confidence", x.get("confidence")))
    assert not bad, bad[:20]
    assert not gaps, f"no source_url and not an estimate (KG rule): {gaps}"

def test_ac1_source_urls_are_http():
    bad = [x["id"] for v in research().values() for x in v
           if (x.get("source_url") or "").strip() and not re.match(r"https?://[^\s/]+", x["source_url"].strip())]
    assert not bad, bad

def test_ac1_ids_unique_and_wellformed():
    ids = [x.get("id") for v in research().values() for x in v]
    dup = [i for i, c in Counter(ids).items() if c > 1]
    assert not dup, dup
    malformed = [i for i in ids if not re.fullmatch(r"WS\d+-\d+v?", i or "")]
    assert not malformed, malformed

def test_ac1_id_prefix_matches_file_workstream():
    bad = []
    for f, v in research().items():
        ws = Path(f).name.split("-")[0].upper()
        bad += [x["id"] for x in v if not x["id"].startswith(ws + "-")]
    assert not bad, bad

# ---------- AC2: data.json ----------
def test_ac2_fact_count_matches_exports():
    exp = json.loads((ROOT / "kg" / "exports" / "facts.json").read_text(encoding="utf-8"))
    assert [f["id"] for f in data()["facts"]] == [f["id"] for f in exp]

def test_ac2_workstream_assigned():
    bad = [f["id"] for f in data()["facts"] if f.get("workstream") != f["id"].split("-")[0]]
    assert not bad, bad

def test_ac2_sid_links_both_ways():
    d = data(); sids = {s["sid"] for s in d["sources"]}
    nosid = [f["id"] for f in d["facts"] if f.get("sid") not in sids]
    gaps = [f["id"] for f in d["facts"] if not (f.get("source_url") or "").strip()]
    assert set(nosid) <= set(gaps) and len(nosid) <= 1, nosid
    ids = fact_ids()
    orphan = [(s["sid"], i) for s in d["sources"] for i in s["facts"] if i not in ids]
    assert not orphan, orphan
    # each fact's sid source lists that fact
    by = {s["sid"]: s for s in d["sources"]}
    wrong = [f["id"] for f in d["facts"] if f.get("sid") in by and f["id"] not in by[f["sid"]]["facts"]]
    assert not wrong, wrong

def test_ac2_sids_match_exports_and_unique():
    # sids are the stable KG ids (S + hash), no longer renumbered S001..
    exp = json.loads((ROOT / "kg" / "exports" / "sources.json").read_text(encoding="utf-8"))
    sids = [s["sid"] for s in data()["sources"]]
    assert len(sids) == len(set(sids)) and set(sids) == {s["sid"] for s in exp}

def test_ac2_sources_sorted_by_type_order():
    order = [TYPES.index(s["type"]) if s["type"] in TYPES else 99 for s in data()["sources"]]
    assert 99 not in order, "unknown source type"
    assert order == sorted(order)

def test_ac2_no_duplicate_urls():
    # KG keeps a few url-less sources for researcher estimates; they must be tier C
    assert all(s["trust_tier"] == "C" for s in data()["sources"] if not s["url"].strip())
    urls = [s["url"].strip() for s in data()["sources"] if s["url"].strip()]
    assert len(urls) == len(set(urls)), [u for u, c in Counter(urls).items() if c > 1]

def test_ac2_no_near_duplicate_urls():
    norm = lambda u: re.sub(r"^https?://(www\.)?", "", u.strip()).rstrip("/").lower()
    c = Counter(norm(s["url"]) for s in data()["sources"] if s["url"].strip())
    near = [u for u, n in c.items() if n > 1]
    if near: warnings.warn(f"near-duplicate source URLs (scheme/www/trailing slash): {near}")

# ---------- AC3: dossier.md ----------
def test_ac3_md_ids_exist():
    missing = sorted(md_ids() - fact_ids())
    assert not missing, f"ids cited in dossier.md not in data: {missing}"

def test_ac3_twelve_numbered_chapters():
    heads = re.findall(r"(?m)^## (.*)$", md())
    assert len(heads) == 12, heads
    nums = [int(re.match(r"(\d+)\.", h).group(1)) if re.match(r"\d+\.", h) else None for h in heads]
    assert nums == list(range(1, 13)), nums

# ---------- AC4: index.html ----------
def test_ac4_head():
    p = page()
    assert p.lstrip("\ufeff").startswith("<!DOCTYPE html>")
    assert re.search(r"<title>[^<]+</title>\s*<meta name=\"claude:search\" content=\"[^\"]+\"", p)
    assert re.search(r'<meta name="viewport"[^>]*width=device-width', p)
    assert p.count("<title>") == 1

def test_ac4_chapter_sections():
    ids = re.findall(r'<section[^>]*\bid="(ch-\d+)"', page())
    assert ids == [f"ch-{i}" for i in range(1, 17)], ids   # 12 prose chapters + 4 generated (budget at 2; 3 before methods)
    # the number in each chapter heading matches its section id
    heads = re.findall(r'(?s)<section class="band" id="ch-(\d+)"><div class="wrap prose">\s*<h2[^>]*>(\d+)\.', page())
    assert len(heads) == 16 and all(a == b for a, b in heads), [h for h in heads if h[0] != h[1]]

def test_ac4_chip_ids_exist():
    missing = sorted(chips() - fact_ids())
    assert not missing, missing

def test_ac4_embedded_json_matches_data():
    m = re.search(r'<script type="application/json" id="data">(.*?)</script>', page(), re.S)
    assert m, "no inline data script"
    emb = json.loads(m.group(1))
    d = data()
    assert len(emb["facts"]) == len(d["facts"]) and len(emb["sources"]) == len(d["sources"])
    assert emb == d

def test_ac4_no_external_scripts_or_images():
    p = page()
    for src in re.findall(r"<script[^>]*\bsrc=[\"']([^\"']+)", p, re.I):
        host = urlparse(src if "//" in src else "http://local/" + src).netloc
        assert host in ALLOWED_HOSTS or host == "local", src
    assert not re.search(r"<img[^>]*\bsrc=[\"']?(https?:)?//", p, re.I)
    assert not re.search(r"<link[^>]*rel=[\"']?stylesheet[^>]*href=[\"']?(https?:)?//", p, re.I)

def test_ac4_no_remote_fetch():
    p = page()
    assert not re.search(r"\bfetch\s*\(\s*[\"'`](https?:)?//", p)
    assert not re.search(r"XMLHttpRequest|new\s+WebSocket|navigator\.sendBeacon", p)

def test_ac4_innerhtml_review():
    risky = [ln.strip()[:160] for ln in page().splitlines() if re.search(r"\.(innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML", ln)]
    fields = re.compile(r"\.(claim|value|notes|title|url|publisher|source_title|source_url)\b")
    hard = [ln for ln in risky if fields.search(ln) and "esc" not in ln]
    if risky: warnings.warn(f"innerHTML usage to review: {risky}")
    assert not hard, f"innerHTML with raw fact/source fields: {hard}"

def test_ac4_no_theme_toggle():
    p = page()
    assert not re.search(r"<button[^>]*data-theme", p, re.I)
    assert not re.search(r"setAttribute\(\s*[\"']data-theme|dataset\.theme\s*=", p)
    assert not re.search(r"<button[^>]*>[^<]*(dark mode|light mode|theme)", p, re.I)

# ---------- AC5 ----------
def test_ac5_every_md_id_is_a_chip():
    missing = sorted(md_expanded() & fact_ids() - chips())
    assert not missing, f"cited in md but no chip: {missing}"

def test_ac5_v_suffix_ids_chipped():
    v = {i for i in md_expanded() if i.endswith("v")} & fact_ids()
    assert v <= chips(), sorted(v - chips())

def test_ac5_no_raw_ids_left_in_prose():
    # ids outside chips/attributes/code/script in the rendered body
    body = re.sub(r"(?s)<script.*?</script>|<code>.*?</code>|<button[^>]*>.*?</button>|<[^>]+>", " ", page())
    left = sorted(set(ID_RE.findall(body)))
    assert not left, f"un-chipped ids in html text: {left[:30]}"

# ---------- AC6: PDF ----------
def test_ac6_pdf_size_and_pages():
    r, _ = pdf_text()
    assert len(r.pages) > 15, len(r.pages)
    for i, pg in enumerate(r.pages):
        w, h = float(pg.mediabox.width), float(pg.mediabox.height)
        assert abs(w - 595) <= 2 and abs(h - 842) <= 2, (i, w, h)

def test_ac6_pdf_key_text():
    _, t = pdf_text()
    flat = re.sub(r"\s+", " ", t)
    for s in ("Para 6A", "Rs 10,000", "Source register"):
        assert s in flat, s

def test_ac6_pdf_domain_coverage():
    _, t = pdf_text()
    flat = re.sub(r"\s+", "", t).lower()
    doms = {s["domain"].lower() for s in data()["sources"]}
    miss = sorted(d for d in doms if d not in flat)
    assert len(doms) and (len(doms) - len(miss)) / len(doms) >= 0.9, f"{len(miss)}/{len(doms)} missing: {miss[:20]}"

# ---------- AC7: edges ----------
def test_ac7_range_ends_missing_not_chipped():
    ids, c = fact_ids(), chips()
    phantom = set()
    for m in RANGE_RE.finditer(md()):
        ws, a, _, b, _ = m.groups()
        w = len(a)
        phantom |= {f"{ws}-{n:0{w}d}" for n in range(int(a), int(b) + 1)} - ids
    assert not (phantom & c), sorted(phantom & c)
    assert c <= ids

def test_ac7_inline_json_single_close_tag():
    p = page()
    start = p.index('<script type="application/json" id="data">')
    seg = p[start:]
    first_close = seg.index("</script>")
    blob = seg[len('<script type="application/json" id="data">'):first_close]
    assert "</" not in blob, "unescaped </ inside inline JSON"
    assert "<!--" not in blob or "<\\!--" in blob
    json.loads(blob)  # the first close tag really ends the JSON
    # after the data block: exactly the remaining script blocks' close tags
    rest = seg[first_close + len("</script>"):]
    assert rest.count("</script>") == rest.count("<script"), "stray </script> after data block"

def test_ac7_escape_logic_roundtrip():
    # mirrors build.py: json.dumps(...).replace("</", "<\\/") must stay valid JSON and lossless
    hostile = {"facts": [{"claim": "x</script><script>alert(1)</script>", "v": "</SCRIPT"}]}
    blob = json.dumps(hostile, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    assert "</" not in blob and json.loads(blob) == hostile
    if "</SCRIPT" in blob.upper(): raise AssertionError("case-variant close tag survives")

# ---------- AC8: content guard ----------
def chapter(n):
    parts = re.split(r"(?m)^(?=## )", md())[1:]
    return parts[n - 1]

def test_ac8_ch10_disclaimer_and_bns():
    c = chapter(10)
    assert c.startswith("## 10.")
    assert re.search(r"not\s+guidance", c, re.I)
    assert re.search(r"BNS[^\n]*s\.?\s*170", c) and re.search(r"s\.?\s*173", c)

def test_ac8_no_howto_phrasing():
    for name, text in (("dossier.md", md()), ("index.html", page()), ("pdf", pdf_text()[1])):
        m = EVIL.search(re.sub(r"\s+", " ", text))
        assert not m, f"{name}: {m.group(0)}"

def test_ac8_disclaimer_rendered_in_html():
    # spending-risk chapter, located by title (its number moved from 10 to 11 when the budget chapter was added)
    m = re.search(r'(?s)<section[^>]*id="ch-\d+"><div class="wrap prose">\s*<h2[^>]*>\d+\. Illegal election spending.*?</section>', page())
    assert m and re.search(r"not\s+guidance", m.group(0), re.I)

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
