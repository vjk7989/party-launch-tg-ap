import sys, re, json, subprocess, tempfile, shutil, html
from collections import Counter
from pathlib import Path
import markdown

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else "G:/kparty")
DOS = ROOT / "dossier"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

subprocess.run([sys.executable, "-I", str(ROOT / "scripts" / "merge.py"), str(ROOT).replace("\\", "/")], check=True)

data = json.loads((DOS / "data.json").read_text(encoding="utf-8"))
ids = {f["id"] for f in data["facts"]}
EX = lambda n: json.loads((ROOT / "kg" / "exports" / f"{n}.json").read_text(encoding="utf-8"))
REQS, ROLES, LESSONS, THR, PHASES, COSTS, BODIES = (EX(n) for n in ("requirements", "roles", "lessons", "thresholds", "phases", "costs", "bodies"))
WEAK = json.loads((ROOT / "kg" / "weak-nodes.json").read_text(encoding="utf-8"))
md_text = (DOS / "dossier.md").read_text(encoding="utf-8")

# ---- markdown pre-processing (tolerate loose list/table syntax) ----
def prep(t):
    t = re.sub(r"(?m)^  (?=(?:[-*] |\d+\. ))", "    ", t)
    out, prev = [], ""
    for ln in t.split("\n"):
        is_tbl = ln.startswith("|")
        is_li = bool(re.match(r"(?:[-*] |\d+\. )", ln))
        if prev.strip() and ((is_tbl and not prev.startswith("|")) or (is_li and not re.match(r"\s*(?:[-*] |\d+\. )", prev) and not prev.startswith("    ") and not prev.startswith("|"))):
            out.append("")
        out.append(ln)
        prev = ln
    return "\n".join(out)

# ---- cited ids that the KG no longer has (superseded, tier X, refuted) must not dangle ----
_ID = re.compile(r"\bWS\d+-\d+v?\b")
_RNG = re.compile(r"\b(WS\d+)-(\d+)v?\.\.(?:WS\d+-)?(\d+)v?\b")
unmapped = sorted(set(_ID.findall(_RNG.sub(" ", md_text))) - ids)
gaps = sum(1 for m in _RNG.finditer(md_text) for n in range(int(m[2]), int(m[3]) + 1) if f"{m[1]}-{n:0{len(m[2])}d}" not in ids)
print("unmapped citations in dossier.md (not in kg/exports/facts.json):", unmapped, "| range gaps skipped:", gaps)
assert not unmapped, unmapped

parts = re.split(r"(?m)^(?=## )", md_text)
pre_md, chap_md = parts[0], parts[1:]
assert len(chap_md) == 12, len(chap_md)
METHODS_CH = 15   # 12 prose chapters minus methods, plus 3 generated chapters, then methods
MD = lambda s: markdown.markdown(prep(re.sub(r"(?m)^---\s*$", "", s)), extensions=["tables"])

missing = set()
TOK = re.compile(r"^(WS\d+)-(\d+)(v?)(?:\.\.(?:WS\d+-)?(\d+)(v?))?$")
def chip(i):
    return f'<button class="chip" type="button" data-id="{i}">{i}</button>'
def refs(m):
    out = []
    for tok in m.group(1).split(","):
        tok = tok.strip()
        t = TOK.match(tok)
        if not t:
            return m.group(0)
        ws, a, av, b, bv = t.groups()
        if b is None:
            seq = [tok]
        else:
            w = len(a)
            seq = [f"{ws}-{n:0{w}d}" for n in range(int(a), int(b) + 1)]
            seq = [s for s in seq if s in ids]
        for s in seq:
            if s in ids: out.append(chip(s))
            else: missing.add(s)
    return '<span class="refs">' + "".join(out) + "</span>"
REF = re.compile(r"\[((?:WS\d+-\d+v?(?:\.\.(?:WS\d+-)?\d+v?)?(?:,\s*)?)+)\]")

def tables(h):
    def one(m):
        t = m.group(0)
        heads = [re.sub(r"<[^>]+>", "", x).strip() for x in re.findall(r"<th[^>]*>(.*?)</th>", t, re.S)]
        def row(r):
            n = [0]
            def td(mm):
                i = n[0]; n[0] += 1
                l = html.escape(heads[i] if i < len(heads) else "", quote=True)
                return f'<td data-l="{l}"{mm.group(1)}>'
            return re.sub(r"<td([^>]*)>", td, r.group(0))
        t = re.sub(r"<tr>.*?</tr>", row, t, flags=re.S)
        return '<div class="tw">' + t.replace("<table>", '<table class="stack">', 1) + "</div>"
    return re.sub(r"<table>.*?</table>", one, h, flags=re.S)

BARE = re.compile(r"\b(WS\d+-\d+v?(?:\.\.(?:WS\d+-)?\d+v?)?)\b")
def bare(h):
    out, skip = [], 0
    for seg in re.split(r"(<[^>]+>)", h):
        if seg.startswith("<"):
            m = re.match(r"<(/?)(code|button|a|script|pre)\b", seg)
            if m: skip += -1 if m.group(1) else 1
            out.append(seg)
        else:
            out.append(seg if skip > 0 else BARE.sub(refs, seg))
    return "".join(out)

def conv(md_chunk):
    return bare(REF.sub(refs, tables(MD(md_chunk))))

pre_html = conv(pre_md.replace("{{METHODS_CH}}", str(METHODS_CH)))
pre_html = re.sub(r"<h1>.*?</h1>", "", pre_html, flags=re.S)

NAV = ["Answer", "Registration", "Recognition", "Money law", "Seat maths", "Organisation", "Team", "Costs", "Cases", "Spending risk", "Sentiment", "Compliance", "Organisation and AI", "Lessons", "Sources"]
REGISTER = """
<div id="register-live" class="reg">
<h3>Search the register</h3>
<div class="reg-ctl">
<label class="sr">Search sources <input type="search" id="q" placeholder="Search source, publisher, domain" autocomplete="off"></label>
<div class="seg" role="group" aria-label="Filter by source type">
<button type="button" data-t="" aria-pressed="true">All</button><button type="button" data-t="official" aria-pressed="false">Official</button><button type="button" data-t="legal" aria-pressed="false">Legal</button><button type="button" data-t="research" aria-pressed="false">Research</button><button type="button" data-t="news" aria-pressed="false">News</button><button type="button" data-t="social" aria-pressed="false">Social</button>
</div>
<span id="count" class="grey" aria-live="polite"></span>
</div>
<div class="tw"><table id="sources" class="stack"><thead><tr><th>Source</th><th>Publisher and domain</th><th>Type</th><th>Facts cited</th></tr></thead><tbody></tbody></table></div>
</div>
"""

def esc(s): return html.escape(str(s) if s is not None else "")
def chips(fids): return '<span class="refs">' + "".join(chip(i) for i in dict.fromkeys(fids or []) if i in ids) + "</span>"
def table(heads, rows, cls=""):
    th = "".join(f"<th>{esc(h)}</th>" for h in heads)
    trs = "".join("<tr>" + "".join(f'<td data-l="{esc(h)}">{c}</td>' for h, c in zip(heads, r)) + "</tr>" for r in rows)
    return f'<div class="tw"><table class="stack {cls}"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'
def inr(v):
    if v >= 1e7: return f"{v / 1e7:g} crore"
    if v >= 1e5: return f"{v / 1e5:g} lakh"
    return f"{v:,.0f}"
def rng(lo, hi): return f"Rs {inr(lo)}" if lo == hi else f"Rs {inr(lo)} to {inr(hi)}"
def money(txt): return esc(txt) if txt else "&ndash;"
SEV = {"disqualification": "disqualification", "criminal": "criminal", "loss-of-benefit": "loss of benefit", "fine": "fine", "delay": "delay"}

def ch_compliance(n):
    out = [f"<h2>{n}. Compliance by phase</h2>",
           "<p>Generated from the knowledge graph. Each table lists what the party or its candidates must file, with the official fee, our estimate of the professional cost, and the penalty for default. Items marked <span class=\"badge low\">Unverified</span> rest on sources that could not be opened; treat them as leads, not as law.</p>"]
    for t in THR:
        if t.get("caveat"):
            out.append(f'<aside class="callout"><b>Caveat: {esc(t["label"])}</b> ({esc(t["rule"])}; TG {esc(t["value"]["TG"])}, AP {esc(t["value"]["AP"])} {esc(t["unit"])})<p>{esc(t["caveat"])} {chips(t["fact_ids"])}</p></aside>')
    heads = ["Requirement", "Form", "Authority", "Due", "Official fee", "Professional cost", "Penalty (severity)", "Facts"]
    for ph in sorted((p for p in PHASES if p["kind"] == "compliance"), key=lambda p: p["order"]):
        rs = [r for r in REQS if r["phase"] == ph["id"]]
        rows = []
        for r in rs:
            flag = "" if r["verified"] else ' <span class="badge low">Unverified</span>'
            pen = r["penalty"] or {}
            rows.append([f'{esc(r["name"])}{flag}', esc(r["form"]) or "&ndash;", esc(r["authority"]) or "&ndash;", esc(r["due"]) or "&ndash;",
                         money(r["fee_text"]), money(r["pro_cost_text"]),
                         f'{esc(pen.get("text"))} ({esc(SEV.get(pen.get("severity"), pen.get("severity")))})' if pen else "&ndash;", chips(r["fact_ids"])])
        out.append(f'<h3>{esc(ph["name"])}</h3><p class="grey">{esc(ph["goal"])}. {len(rs)} requirements, {sum(1 for r in rs if not r["verified"])} unverified.</p>' + table(heads, rows, "ctab"))
    sums = lambda key, pid: [sum((r[key] or {}).get(k) or 0 for r in REQS if r["phase"] == pid) for k in ("min", "max")]
    cost = {c["phase"]: c for c in COSTS}
    rows = []
    for ph in sorted((p for p in PHASES if p["kind"] == "compliance"), key=lambda p: p["order"]):
        c = cost.get(ph["id"]); f, pc = sums("fee_inr", ph["id"]), sums("pro_cost_inr", ph["id"])
        rows.append([esc(ph["name"]), rng(*f), rng(*pc), (rng(c["min_inr"], c["max_inr"]) + (" (estimate)" if c["is_estimate"] else "") + " " + chips(c["fact_ids"])) if c else "&ndash;"])
    out.append("<h3>Roll-up totals</h3><p>Fee and professional-cost columns add the item ranges above where a range is stated; items without a stated figure add nothing. The last column is the knowledge-graph estimate for the whole phase.</p>"
               + table(["Phase", "Official fees, sum of items", "Professional cost, sum of items", "Phase total estimate"], rows))
    return "".join(out)

def ch_org(n):
    kids = {}
    for r in ROLES: kids.setdefault(r["reports_to"], []).append(r)
    def node(r):
        resp = "".join(f"<li>{esc(x)}</li>" for x in r["responsibilities"] or [])
        sub = "".join(node(k) for k in kids.get(r["id"], []))
        return f'<li><b>{esc(r["name"])}</b> <span class="grey">{esc(GROUP.get(r["group"], ""))}</span> {chips(r["fact_ids"])}' + (f'<ul class="resp">{resp}</ul>' if resp else "") + (f"<ul>{sub}</ul>" if sub else "") + "</li>"
    roots = [r for r in ROLES if not r["reports_to"]]
    out = [f"<h2>{n}. Organisation and AI share</h2>", "<h3>Role tree</h3><p>The tree runs from the president down. Each role reports to the one above it.</p>",
           '<ul class="tree">' + "".join(node(r) for r in roots) + "</ul>", "<h3>AI share by role</h3>",
           "<p>Share is the portion of the role's work that AI tools could take over. <b>Estimate</b> marks an illustrative expert judgement, not a measurement.</p>"]
    rows = []
    for r in ROLES:
        a = r["ai"]
        if not a: continue
        j = lambda k: esc(", ".join(a.get(k) or [])) or "&ndash;"
        rows.append([esc(r["name"]), f'{a["share_min"]:g}&ndash;{a["share_max"]:g}%', j("automate"), j("augment"), j("human"),
                     "estimate" if a.get("is_estimate") else "sourced", chips(a.get("fact_ids") or r["fact_ids"])])
    out.append(table(["Role", "Share range", "Automate", "Augment", "Human", "Estimate flag", "Facts"], rows, "ctab"))
    return "".join(out)

THEMES = [("entry", "Entry and timing"), ("money", "Money"), ("organisation", "Organisation"), ("digital", "Digital"), ("alliance", "Alliances"), ("leadership", "Leadership")]
def ch_lessons(n):
    out = [f"<h2>{n}. What research says about building a lean party</h2>", "<p>Lessons drawn from academic and press research, grouped by theme. Each lesson gives the evidence behind it and what it means for a Telangana or Andhra Pradesh launch. A lesson marked <span class=\"badge low\">reported</span> rests only on regional or secondary sources.</p>"]
    for key, title in THEMES:
        ls = [l for l in LESSONS if l["theme"] == key]
        if not ls: continue
        rows = [[esc(l["statement"]) + (' <span class="badge low">reported</span>' if l.get("badge") else ""), esc(l["evidence"]), esc(l["implication"]), chips(l["fact_ids"])] for l in ls]
        out.append(f"<h3>{title}</h3>" + table(["Lesson", "Evidence", "Implication", "Facts"], rows, "ctab"))
    return "".join(out)

GROUP = {"grp:leadership": "Leadership", "grp:state": "State org and wings", "grp:field": "Field", "grp:backend": "Backend"}
by_tier = lambda xs: Counter(x["trust_tier"] for x in xs)
def tiers(c): return ", ".join(f"{c[k]} tier {k}" for k in "ABCX" if c.get(k))
stype = Counter(s["type"] for s in data["sources"])
KG_TEXT = {
    "{{METHODS_CH}}": str(METHODS_CH),
    "{{KG_SOURCES}}": f'{len(data["facts"])} facts from {len(data["sources"])} sources ({", ".join(f"{stype[k]} {k}" for k in ("official", "legal", "research", "news", "social") if stype[k])}) are listed in `dossier/data.json` and in the source register below. Facts the knowledge graph excludes (superseded, tier X or refuted) are not counted or cited.',
    "{{KG_TIERS}}": f'facts: {tiers(by_tier(data["facts"]))}; sources: {tiers(by_tier(data["sources"]))}. Tier A is official, legal or peer-reviewed; B is a major outlet or think tank; C is regional, social or aggregator material and counts as "reported" only.',
    "{{KG_WEAK}}": f'{len(WEAK)} laws or requirements have no opened tier A or B fact behind them: ' + "; ".join(w["label"] for w in WEAK) + ".",
}
sections = []
def add_section(n, h):
    extra = REGISTER if n == METHODS_CH else ""
    sections.append(f'<section class="band" id="ch-{n}"><div class="wrap prose">{h}{extra}</div></section>')
for n, c in enumerate(chap_md[:11], 1):
    h = conv(c)
    if n == 10:
        h = h.replace("<p><em>", '<p class="note"><em>', 1)
    add_section(n, h)
for n, f in ((12, ch_compliance), (13, ch_org), (14, ch_lessons)):
    add_section(n, bare(f(n)))
_m = chap_md[11]
for k, v in KG_TEXT.items(): _m = _m.replace(k, v)
add_section(METHODS_CH, conv(re.sub(r"(?m)^## 12\.", f"## {METHODS_CH}.", _m)))

reg_items = "".join(
    f'<li><b>{esc(s["sid"])}</b> {esc(s["title"])} <span class="pub">({esc(s["publisher"])}; {esc(s["type"])}; tier {esc(s["trust_tier"])})</span><br><span class="u">{esc(s["url"])}</span></li>'
    for s in data["sources"])
print_reg = f'<section class="band print-only" id="register-print"><div class="wrap"><h2>Source register: full listing</h2><p>{len(data["sources"])} sources. Fact IDs are listed in data.json.</p><ol class="regl">{reg_items}</ol></div></section>'

nav = "".join(f'<a href="#ch-{i}">{l}</a>' for i, l in enumerate(NAV, 1))
nf, ns = len(data["facts"]), len(data["sources"])

json_blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

# ---- hero seat field and phase ladder: figures come from kg/exports thresholds, phases and bodies ----
thr = {x["id"]: x["value"] for x in THR}
phs = {x["id"]: x for x in PHASES}
asm = next(b for b in BODIES if b["id"] == "body:assembly")
lead = lambda s: s[:1].upper() + s[1:]
tidy = lambda s: lead(re.sub(r"\s*\((?:estimate)[^)]*\)", "", s or ""))
HERO = {"phases": {k: {"money": tidy(phs[f"phase:{k}"]["money"]), "time": tidy(phs[f"phase:{k}"]["time"])} for k in ("register", "symbol", "recognition", "opposition", "power")}}
for s in ("TG", "AP"):
    HERO[s] = {"n": asm["seats"][s], "two": int(re.match(r"\d+", thr["thr:para6a-i"][s])[0]), "rec": thr["thr:para6a-iii"][s], "contest": thr["thr:para10b-contest"][s],
               "lop": thr["thr:lop"][s], "maj": thr["thr:majority"][s]}
hero_blob = json.dumps(HERO, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

TEMPLATE = (Path(__file__).parent / "template.html").read_text(encoding="utf-8")
page = (TEMPLATE.replace("__NAV__", nav).replace("__PRE__", pre_html).replace("__SECTIONS__", "\n".join(sections))
        .replace("__PRINTREG__", print_reg).replace("__NF__", str(nf)).replace("__NS__", str(ns))
        .replace("__DATA__", json_blob).replace("__HERO__", hero_blob)
        .replace("__MAJ_TG__", str(HERO["TG"]["maj"])).replace("__MAJ_AP__", str(HERO["AP"]["maj"]))
        .replace("__REG_TIME__", HERO["phases"]["register"]["time"].replace("-", "\u2013")))
out = DOS / "index.html"
out.write_text(page, encoding="utf-8")
print("index.html", out.stat().st_size, "bytes; chips missing from data:", sorted(missing))

pdf = DOS / "Party-Dossier-TG-AP.pdf"
prof = tempfile.mkdtemp()
try:
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=8000",
                    f"--user-data-dir={prof}", f"--print-to-pdf={pdf.as_posix()}", out.as_uri()],
                   check=True, timeout=240, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
finally:
    shutil.rmtree(prof, ignore_errors=True)
from pypdf import PdfReader
r = PdfReader(str(pdf))
txt = "".join(p.extract_text() or "" for p in r.pages)
print("pdf pages", len(r.pages), "size", pdf.stat().st_size, "Para 6A" in txt)
assert len(r.pages) > 15 and "Para 6A" in txt
