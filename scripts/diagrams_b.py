"""Drawn diagrams (SVG in <figure class="dgm">) for the dossier: budget flow, field structure, compliance timeline.
Pure functions; no fact ids inside the SVG (only in figcaption)."""
import html

BRIGHT, DEEP, NAVY, TINT, SOFT, LINE = "#0B5CFF", "#0A3BB0", "#0A2463", "#E3EDFF", "#F3F7FF", "#CFDDF7"
FONT = "Inter, Segoe UI, Arial, sans-serif"
HFONT = "Space Grotesk, Inter, Arial, sans-serif"


def esc(s): return html.escape(str(s), quote=True)


def wrap(text, size, maxw, bold=False):
    k = (0.6 if bold else 0.55) * size
    lines, cur = [], ""
    for w in str(text).split():
        t = (cur + " " + w).strip()
        if len(t) * k <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines or [""]


def txt(x, y, lines, size, fill=NAVY, weight=400, anchor="start", lh=None, family=FONT):
    """Text with tspans; y is the baseline of the first line."""
    lh = lh or round(size * 1.3)
    if isinstance(lines, str): lines = [lines]
    sp = "".join(f'<tspan x="{x}" dy="{0 if i == 0 else lh}">{esc(l)}</tspan>' for i, l in enumerate(lines))
    return (f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}">{sp}</text>')


def fig(body, h, label, caption, title="", defs=""):
    h += 48
    body = (f'<rect width="860" height="{h}" fill="#fff"/>' + txt(0, 28, title, 20, NAVY, 700, family=HFONT)
            + f'<g transform="translate(0,48)">{body}</g>')
    return (f'<figure class="dgm"><svg viewBox="0 0 860 {h}" role="img" aria-label="{esc(label)}" '
            f'xmlns="http://www.w3.org/2000/svg">{("<defs>" + defs + "</defs>") if defs else ""}{body}</svg>'
            f'<figcaption>{caption}</figcaption></figure>')


# ---------------------------------------------------------------- 1. budget flow
def _cr(v):
    if v >= 1e7: return f"{round(v / 1e7, 2):,g} crore"
    if v >= 1e5: return f"{round(v / 1e5, 2):,g} lakh"
    return f"{v:,.0f}"


def _brng(a, z):
    if a == z: return f"Rs {_cr(a)}"
    ca, cz = _cr(a), _cr(z)
    if ca.split()[-1] == cz.split()[-1] and " " in ca: return f"Rs {ca.rsplit(' ', 1)[0]} to {cz}"
    return f"Rs {ca} to {cz}"


def _bv(x): return _brng(x["min"], x["max"])
def _mid(x): return (x["min"] + x["max"]) / 2


def budget_flow(bud, state):
    rec = "recognition"
    L = bud["lines"]
    pct = int(round(bud["uplift"]["rate"] * 100))
    base = {"campaign": BRIGHT, "running": DEEP, "candidates": NAVY}
    small = ["#6F93D1", "#9DB4DA", "#C3D3EC", "#5B7BB5"]
    tint = {"campaign": "#9DBBFF", "running": "#A9BEEB", "candidates": "#B3BED6"}
    minor = [l["id"] for l in L if l["id"] not in base]
    col = {l["id"]: base.get(l["id"]) or small[minor.index(l["id"]) % len(small)] for l in L}
    mids = [_mid(l["by"][rec][state]) for l in L]
    tot = sum(mids)
    shares = [100 * m / tot for m in mids]
    gap, top = 12, 20
    n = len(L)
    scale = 260 / 100
    th = [max(6.0, s * scale) for s in shares]
    rh = [max(84, t + 16) for t in th]
    H = top * 2 + sum(rh) + (n - 1) * gap
    lh_tot = sum(th) + 3 * (n - 1)  # 3px gap between bands at the source
    lx, lw, rx, rw = 20, 190, 520, 320
    ly0 = (H - lh_tot) / 2
    body = [f'<rect x="0" y="0" width="860" height="{H}" fill="#fff"/>']
    bands, blocks = [], []
    y = ly0
    ry = top
    for i, l in enumerate(L):
        c = col[l["id"]]
        rowh = rh[i]
        by = ry
        ry += rowh + gap
        yc = by + rowh / 2
        a0, a1 = y, y + th[i]
        b0, b1 = yc - th[i] / 2, yc + th[i] / 2
        xm = (lx + lw + rx) / 2
        d = (f"M{lx + lw},{a0:.1f} C{xm},{a0:.1f} {xm},{b0:.1f} {rx},{b0:.1f} L{rx},{b1:.1f} "
             f"C{xm},{b1:.1f} {xm},{a1:.1f} {lx + lw},{a1:.1f} Z")
        bands.append(f'<path d="{d}" fill="{tint.get(l["id"], "#D6E2F7")}" fill-opacity="0.85"/>')
        y = a1 + 3
        s = shares[i]
        ps = f"{s:.0f}%" if s >= 1 else "under 1%"
        lab = wrap(l["label"], 14, rw - 26 - 100, True)[:3]
        blocks.append(f'<rect x="{rx}" y="{by}" width="{rw}" height="{rowh}" rx="12" fill="{SOFT}" stroke="{LINE}" stroke-width="1.5"/>')
        blocks.append(f'<rect x="{rx}" y="{by}" width="12" height="{rowh}" rx="6" fill="{c}"/>')
        ty = by + rowh / 2 - (len(lab) * 17 + 20) / 2 + 14
        blocks.append(txt(rx + 26, ty, lab, 14, NAVY, 700, lh=17))
        blocks.append(txt(rx + 26, ty + 17 * len(lab) + 3, _bv(l["by"][rec][state]), 13, DEEP, 400))
        pw = 26 if len(ps) <= 3 else 17
        blocks.append(txt(rx + rw - 14, by + rowh / 2 + (9 if len(ps) <= 3 else 6), ps, pw, BRIGHT, 700, "end", family=HFONT))
    # source block
    body += bands
    body.append(f'<rect x="{lx}" y="{ly0 - 6:.1f}" width="{lw}" height="{lh_tot + 12:.1f}" rx="14" fill="{BRIGHT}"/>')
    cy = H / 2
    tot_t = _bv(bud["totals"][rec][state])
    tl = wrap(tot_t.replace("Rs ", "Rs\u00a0"), 22, lw - 24, True)
    body.append(txt(lx + lw / 2, cy - 52, "Operational budget", 15, "#fff", 700, "middle", family=HFONT))
    body.append(txt(lx + lw / 2, cy - 14, tl, 22, "#fff", 700, "middle", lh=27, family=HFONT))
    body.append(txt(lx + lw / 2, cy - 14 + 27 * len(tl) + 6, f"{state}, with {pct}% buffer", 13, TINT, 400, "middle"))
    body += blocks
    cap = f"Recognition path, {esc(state)}. Includes the {pct}% planning buffer."
    return fig("".join(body), H, f"Flow of the recognition-path operational budget in {state} into its cost lines", cap, "Where the operational budget goes")


# ---------------------------------------------------------------- 2. field structure
def field_structure():
    tiers = ["State committee", "Parliamentary constituency", "Assembly constituency",
             "Mandal / municipal division", "Village / ward", "Cluster / unit", "Booth", "Household leader"]
    cx, th, g, top = 290, 44, 6, 20
    n = len(tiers)
    H = top * 2 + n * (th + g) - g + 20
    body = [f'<rect width="860" height="{H}" fill="#fff"/>']
    bi = tiers.index("Booth")
    shade = [TINT, TINT, TINT, "#D3E2FF", "#D3E2FF", "#C3D6FF", BRIGHT, "#9DB9F5"]
    for i, t in enumerate(tiers):
        y = top + i * (th + g)
        wt, wb = 200 + i * 40, 240 + i * 40
        pts = f"{cx - wt / 2},{y} {cx + wt / 2},{y} {cx + wb / 2},{y + th} {cx - wb / 2},{y + th}"
        hl = i == bi
        body.append(f'<polygon points="{pts}" fill="{shade[i]}" stroke="{BRIGHT if hl else LINE}" stroke-width="{2.5 if hl else 1.5}" stroke-linejoin="round"/>')
        body.append(txt(cx, y + th / 2 + 6, t, 16 if hl else 15, "#fff" if hl else NAVY, 700 if hl else 500, "middle", family=HFONT if hl else FONT))
        body.append(f'<circle cx="{cx - wb / 2 - 4 - 14 if False else 22}" cy="{y + th / 2}" r="0" fill="none"/>')
    # arrow along the left: senior -> local
    ytop, ybot = top, top + n * (th + g) - g
    body.append(f'<text x="14" y="{(ytop + ybot) / 2}" font-family="{FONT}" font-size="13" fill="{DEEP}" font-weight="600" text-anchor="middle" transform="rotate(-90 14 {(ytop + ybot) / 2})">fewer, senior  to  many, local</text>')
    # callouts
    byc = top + bi * (th + g) + th / 2
    cw, chh, cg = 250, 64, 12
    cxl = 590
    cards = [("35,655", "booths in TG"), ("46,389", "in AP"), ("15\u201318", "people per booth team (estimate)")]
    y0 = byc - (3 * chh + 2 * cg) / 2
    bx = cx + (240 + bi * 40) / 2
    body.append(f'<path d="M{bx:.0f},{byc} L{cxl - 20},{byc}" stroke="{BRIGHT}" stroke-width="2" stroke-dasharray="5 4" fill="none"/>')
    body.append(f'<path d="M{cxl - 20},{y0 + chh / 2:.1f} L{cxl - 20},{y0 + 2 * (chh + cg) + chh / 2:.1f}" stroke="{BRIGHT}" stroke-width="2" fill="none"/>')
    for i, (big, small_) in enumerate(cards):
        y = y0 + i * (chh + cg)
        body.append(f'<path d="M{cxl - 20},{y + chh / 2:.1f} L{cxl},{y + chh / 2:.1f}" stroke="{BRIGHT}" stroke-width="2"/>')
        body.append(f'<rect x="{cxl}" y="{y:.1f}" width="{cw}" height="{chh}" rx="12" fill="{SOFT}" stroke="{LINE}" stroke-width="1.5"/>')
        body.append(txt(cxl + 16, y + 41, big, 28, BRIGHT, 700, family=HFONT))
        bw = len(big) * 0.6 * 28 + 28
        lines = wrap(small_, 13, cw - bw - 12)
        body.append(txt(cxl + bw, y + (30 if len(lines) == 2 else 37), lines, 13, NAVY, 500, lh=16))
    cap = ("Field structure of AP/TG parties, from the state committee down to the household leader [WS4-019]. "
           "Booth counts: 35,655 in TG and 46,389 in AP [WS4-020]; team size of 15\u201318 per booth follows YSRCP [WS4-015] "
           "and the people estimate is ours [WS4-021].")
    return fig("".join(body), H, "Eight-tier party field structure widening from the state committee to household leaders, with the booth tier highlighted", cap, "How AP and TG parties organise: state to household")


# ---------------------------------------------------------------- 3. compliance timeline
_PH = [("c-formation", "Formation", "Once, at the start"), ("c-annual", "Annual", "Every year"),
       ("c-election", "Election", "Campaign period"), ("c-polling", "Polling", "Polling and counting"),
       ("c-local", "Local bodies", "Local-body polls")]
_SEV = {"criminal": 0, "disqualification": 1, "loss-of-benefit": 2, "fine": 3, "delay": 4}


def _short(name, lim=42):
    s = name.split(" (")[0].split(" + ")[0].split(". ")[0].split(": ")[0].strip()
    if len(s) <= lim: return s
    ws = s[:lim].rsplit(" ", 1)[0].split()
    while len(ws) > 1 and ws[-1].lower().strip(",;") in ("and", "for", "the", "to", "of", "in", "a", "or", "on", "with"): ws.pop()
    return " ".join(ws).rstrip(",;/-") + "\u2026"


def compliance_timeline(reqs):
    colw, cgap, x0 = 158, 12.5, 20
    cols = []
    for pid, name, sub in _PH:
        items = [r for r in reqs if str(r.get("phase", "")).split(":")[-1] == pid]
        items.sort(key=lambda r: (_SEV.get((r.get("penalty") or {}).get("severity"), 5)))
        cols.append((pid, name, sub, items))
    cols = [c for c in cols if c[3]]
    n = len(cols)
    colw = (820 - cgap * (n - 1)) / n if n else colw
    ay, ctop = 56, 96
    heights = []
    layouts = []
    for pid, name, sub, items in cols:
        top3 = items[:3]
        rows = [wrap(_short(r["name"]), 13, colw - 44) for r in top3]
        layouts.append(rows)
        lines = sum(len(r) for r in rows)
        h = 176 + lines * 16 + len(rows) * 9 + (24 if len(items) > 3 else 0)
        heights.append(h)
    ch = max(heights) if heights else 150
    H = ctop + ch + 20
    body = [f'<rect width="860" height="{H}" fill="#fff"/>']
    body.append(f'<line x1="{x0}" y1="{ay}" x2="840" y2="{ay}" stroke="{BRIGHT}" stroke-width="4" stroke-linecap="round"/>')
    body.append(f'<path d="M830,{ay - 8} L842,{ay} L830,{ay + 8} Z" fill="{BRIGHT}"/>')
    ids = []
    for i, ((pid, name, sub, items), rows) in enumerate(zip(cols, layouts)):
        x = x0 + i * (colw + cgap)
        mx = x + 22
        body.append(f'<line x1="{mx}" y1="{ay}" x2="{mx}" y2="{ctop}" stroke="{BRIGHT}" stroke-width="2"/>')
        body.append(f'<circle cx="{mx}" cy="{ay}" r="15" fill="{BRIGHT}" stroke="#fff" stroke-width="3"/>')
        body.append(txt(mx, ay + 5, str(i + 1), 14, "#fff", 700, "middle", family=HFONT))
        body.append(f'<rect x="{x}" y="{ctop}" width="{colw:.1f}" height="{ch}" rx="14" fill="{SOFT}" stroke="{LINE}" stroke-width="1.5"/>')
        body.append(f'<rect x="{x}" y="{ctop}" width="{colw:.1f}" height="8" rx="4" fill="{BRIGHT}"/>')
        body.append(txt(x + 16, ctop + 36, name, 17, NAVY, 700, family=HFONT))
        body.append(txt(x + 16, ctop + 54, wrap(sub, 13, colw - 28), 13, DEEP, 400))
        body.append(txt(x + 16, ctop + 108, str(len(items)), 38, BRIGHT, 700, family=HFONT))
        body.append(txt(x + 16, ctop + 128, "requirements" if len(items) != 1 else "requirement", 13, NAVY, 500))
        body.append(f'<line x1="{x + 16}" y1="{ctop + 140}" x2="{x + colw - 16:.1f}" y2="{ctop + 140}" stroke="{LINE}" stroke-width="1.5"/>')
        y = ctop + 164
        for r, ls in zip(items[:3], rows):
            body.append(f'<circle cx="{x + 20}" cy="{y - 4}" r="3.5" fill="{BRIGHT}"/>')
            body.append(txt(x + 32, y, ls, 13, NAVY, 400, lh=16))
            y += 16 * len(ls) + 9
            ids += r.get("fact_ids", [])[:1]
        if len(items) > 3:
            body.append(txt(x + 32, y + 4, f"+{len(items) - 3} more", 13, BRIGHT, 700))
    seen, pick = set(), []
    for f in ids:
        if f not in seen: seen.add(f); pick.append(f)
    cite = " ".join(f"[{f}]" for f in pick[:4])
    cap = "Compliance requirements by phase; full list in the table below." + (f" Examples: {cite}" if cite else "")
    return fig("".join(body), H, "Timeline of compliance phases from formation to local-body elections with requirement counts", cap, "Compliance through a party's life")
