import sys, re, json, subprocess, tempfile, shutil, html
from pathlib import Path
import markdown

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else "G:/kparty")
DOS = ROOT / "dossier"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

subprocess.run([sys.executable, "-I", str(ROOT / "scripts" / "merge.py"), str(ROOT).replace("\\", "/")], check=True)

data = json.loads((DOS / "data.json").read_text(encoding="utf-8"))
ids = {f["id"] for f in data["facts"]}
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

parts = re.split(r"(?m)^(?=## )", md_text)
pre_md, chap_md = parts[0], parts[1:]
assert len(chap_md) == 12, len(chap_md)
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

pre_html = conv(pre_md)
pre_html = re.sub(r"<h1>.*?</h1>", "", pre_html, flags=re.S)

NAV = ["Answer", "Registration", "Recognition", "Money law", "Seat maths", "Organisation", "Team", "Costs", "Cases", "Spending risk", "Sentiment", "Sources"]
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
sections = []
for n, c in enumerate(chap_md, 1):
    h = conv(c)
    if n == 10:
        h = h.replace("<p><em>", '<p class="note"><em>', 1)
    extra = REGISTER if n == 12 else ""
    sections.append(f'<section class="band" id="ch-{n}"><div class="wrap prose">{h}{extra}</div></section>')

def esc(s): return html.escape(s or "")
reg_items = "".join(
    f'<li><b>{esc(s["sid"])}</b> {esc(s["title"])} <span class="pub">({esc(s["publisher"])}; {esc(s["type"])})</span><br><span class="u">{esc(s["url"])}</span></li>'
    for s in data["sources"])
print_reg = f'<section class="band print-only" id="register-print"><div class="wrap"><h2>Source register: full listing</h2><p>{len(data["sources"])} sources. Fact IDs are listed in data.json.</p><ol class="regl">{reg_items}</ol></div></section>'

nav = "".join(f'<a href="#ch-{i}">{l}</a>' for i, l in enumerate(NAV, 1))
nf, ns = len(data["facts"]), len(data["sources"])

json_blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

TEMPLATE = (Path(__file__).parent / "template.html").read_text(encoding="utf-8")
page = (TEMPLATE.replace("__NAV__", nav).replace("__PRE__", pre_html).replace("__SECTIONS__", "\n".join(sections))
        .replace("__PRINTREG__", print_reg).replace("__NF__", str(nf)).replace("__NS__", str(ns))
        .replace("__DATA__", json_blob))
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
