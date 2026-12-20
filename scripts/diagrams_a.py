"""Drawn diagrams (bright blue on white) for the dossier: path to power, registration flow, recognition routes.

Each function returns '<figure class="dgm"><svg ...>...</svg><figcaption>...</figcaption></figure>'.
No fact ids appear inside the SVG; ids are only in the figcaption.
"""
import html
import re

BRIGHT, DEEP, NAVY, TINT, SOFT, LINE, MID = "#0B5CFF", "#0A3BB0", "#0A2463", "#E3EDFF", "#F3F7FF", "#CFDDF7", "#6F93D1"
BODY = "Inter, Segoe UI, Arial, sans-serif"
HEAD = "Space Grotesk, Inter, Arial"
esc = lambda s: html.escape(str(s), quote=True)


def wrap(text, size, maxw, k=0.55):
    """Greedy word wrap using ~k*size px per character."""
    cap = max(4, int(maxw / (k * size)))
    lines, cur = [], ""
    for w in str(text).split():
        if cur and len(cur) + 1 + len(w) > cap:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return lines or [""]


def txt(x, y, lines, size=13, fill=NAVY, weight=400, anchor="start", lh=None, font=BODY):
    """Multi-line SVG text; y is the baseline of the first line. Returns (svg, next_baseline)."""
    lh = lh or round(size * 1.3)
    if isinstance(lines, str):
        lines = [lines]
    ts = "".join(f'<tspan x="{x}" dy="{0 if i == 0 else lh}">{esc(l)}</tspan>' for i, l in enumerate(lines))
    s = f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{ts}</text>'
    return s, y + lh * len(lines)


def marker(mid, color=BRIGHT):
    return (f'<marker id="{mid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="{color}"/></marker>')


def fig(h, label, body, caption, defs=""):
    return (f'<figure class="dgm"><svg viewBox="0 0 860 {h}" role="img" aria-label="{esc(label)}" xmlns="http://www.w3.org/2000/svg">'
            f'<defs>{defs}</defs>{body}</svg><figcaption>{caption}</figcaption></figure>')


def path_to_power(hero):
    ph, tg, ap = hero["phases"], hero["TG"], hero["AP"]
    steps = [
        ("register", "Register", None),
        ("symbol", "Common symbol", ("contest", "seats contested")),
        ("recognition", "Recognition", ("rec", "MLAs, or {two} with 6% votes")),
        ("opposition", "Opposition", ("lop", "MLAs: Leader of Opposition")),
        ("power", "Power", ("maj", "MLAs, a majority of {n}")),
    ]
    W, G, X0, BASE = 156, 10, 20, 392
    tops = [BASE - (118 + 50 * i + (30 if i >= 2 else 0)) for i in range(5)]
    out = []
    # arrow along the staircase
    out.append(f'<line x1="44" y1="{tops[0]-24}" x2="700" y2="14" stroke="{BRIGHT}" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" marker-end="url(#dga1-arr)"/>')
    maxl = 1
    for i, (k, name, req) in enumerate(steps):
        x, top = X0 + i * (W + G), tops[i]
        hgt = BASE - top
        last = i == 4
        out.append(f'<rect x="{x}" y="{top}" width="{W}" height="{hgt}" rx="12" fill="{BRIGHT if last else (TINT if i % 2 else SOFT)}" stroke="{DEEP if last else BRIGHT}" stroke-width="2"/>')
        fg, sub = ("#FFFFFF", "#DCE8FF") if last else (NAVY, NAVY)
        out.append(f'<circle cx="{x+22}" cy="{top+24}" r="13" fill="{"#FFFFFF" if last else BRIGHT}"/>')
        s, _ = txt(x + 22, top + 29, str(i + 1), 14, BRIGHT if last else "#FFFFFF", 700, "middle", font=HEAD)
        out.append(s)
        s, _ = txt(x + 40, top + 29, name, 14, fg, 700, font=HEAD)
        out.append(s)
        y = top + 60
        if req is None:
            s, y = txt(x + 14, y, wrap("No seats required", 14, W - 28, 0.55), 14, fg, 600)
            out.append(s)
        else:
            key, unit = req
            for st, d in (("TG", tg), ("AP", ap)):
                chip_fill = "#FFFFFF" if last else BRIGHT
                out.append(f'<rect x="{x+12}" y="{y-16}" width="30" height="22" rx="6" fill="{chip_fill}"/>')
                s, _ = txt(x + 27, y, st, 13, BRIGHT if last else "#FFFFFF", 700, "middle")
                out.append(s)
                big = str(d[key])
                s, _ = txt(x + 50, y + 2, big, 26, "#FFFFFF" if last else BRIGHT, 700, font=HEAD)
                out.append(s)
                bw = int(0.62 * 26 * len(big)) + 4
                u = unit.format(**d)
                ul = wrap(u, 13, W - 50 - bw - 4) if bw < 70 else wrap(u, 13, W - 28)
                if bw < 70:
                    s, ny = txt(x + 50 + bw, y - 6, ul, 13, sub)
                    y = max(ny - 13 + 12, y + 20)
                else:
                    s, ny = txt(x + 14, y + 20, ul, 13, sub)
                    y = ny + 4
                out.append(s)
                y += 14
        # money/time under the step
        my = BASE + 24
        dash = lambda t: re.sub(r"(\d)-(\d)", "\\1\u2013\\2", t)
        ml = wrap(dash(ph[k]["money"]), 13, W - 4)
        tl = wrap(dash(ph[k]["time"]), 13, W - 4)
        s, my = txt(x + 2, my, ml, 13, DEEP, 700)
        out.append(s)
        s, my = txt(x + 2, my + 2, tl, 13, MID)
        out.append(s)
        maxl = max(maxl, my)
    h = int(maxl) + 14
    out.append(f'<line x1="14" y1="{BASE}" x2="846" y2="{BASE}" stroke="{LINE}" stroke-width="2"/>')
    s, _ = txt(20, 30, "From a new party to a government: five steps", 19, NAVY, 700, font=HEAD)
    out.append(s)
    cap = ("Path to power. Seat requirements shown for Telangana (TG) and Andhra Pradesh (AP); money and time are per phase from the knowledge graph. "
           "Recognition needs either the two-MLA-plus-6%-votes route or the seat-share route.")
    return fig(h, "Staircase from registration to power with seat requirements for Telangana and Andhra Pradesh", "".join(out), esc(cap), marker("dga1-arr"))


def registration_flow():
    steps = [
        ("File application", "ECI acknowledges in about 2 weeks"),
        ("Name check", "The proposed name is checked"),
        ("Public notice", "2 national and 2 local dailies; 30-day objections"),
        ("Verification", "Office and member affidavits are verified"),
        ("Hearing and decision", "Under Sec 29A(7), then the certificate"),
    ]
    W, G, X0, Y0 = 148, 25, 20, 66
    body_lines = [wrap(d, 13, W - 24) for _, d in steps]
    title_lines = [wrap(t, 15, W - 24, 0.58) for t, _ in steps]
    bh = 46 + max(len(t) for t in title_lines) * 19 + max(len(b) for b in body_lines) * 17 + 14
    out = []
    s, _ = txt(20, 32, "Registering a party with the Election Commission", 19, NAVY, 700, font=HEAD)
    out.append(s)
    for i, (t, _) in enumerate(steps):
        x = X0 + i * (W + G)
        last = i == 4
        out.append(f'<rect x="{x}" y="{Y0}" width="{W}" height="{bh}" rx="12" fill="{BRIGHT if last else SOFT}" stroke="{DEEP if last else BRIGHT}" stroke-width="2"/>')
        out.append(f'<circle cx="{x+24}" cy="{Y0+26}" r="14" fill="{"#FFFFFF" if last else BRIGHT}"/>')
        s, _ = txt(x + 24, Y0 + 32, str(i + 1), 15, BRIGHT if last else "#FFFFFF", 700, "middle", font=HEAD)
        out.append(s)
        s, y = txt(x + 12, Y0 + 62, title_lines[i], 15, "#FFFFFF" if last else NAVY, 700, lh=19, font=HEAD)
        out.append(s)
        s, _ = txt(x + 12, y + 2, body_lines[i], 13, "#DCE8FF" if last else NAVY)
        out.append(s)
        if i < 4:
            ay = Y0 + bh / 2
            out.append(f'<line x1="{x+W+3}" y1="{ay}" x2="{x+W+G-2}" y2="{ay}" stroke="{BRIGHT}" stroke-width="2.5" marker-end="url(#dga2-arr)"/>')
    by = Y0 + bh + 30
    out.append(f'<rect x="20" y="{by}" width="820" height="52" rx="12" fill="{TINT}" stroke="{BRIGHT}" stroke-width="2"/>')
    s, _ = txt(40, by + 32, "Real-world timing:", 16, DEEP, 700, font=HEAD)
    out.append(s)
    s, _ = txt(190, by + 32, "plan on 6\u201312 months (estimate)", 20, BRIGHT, 700, font=HEAD)
    out.append(s)
    h = by + 52 + 16
    cap = "Registration procedure and timeline. Sources: [WS1-019] [WS1-020] [WS1-026] [WS1-006] [WS1-028]."
    return fig(h, "Five-step registration flow: file, name check, public notice, verification, hearing and certificate; plan on 6 to 12 months", "".join(out), esc(cap).replace("[", "[").replace("&amp;", "&amp;"), marker("dga2-arr"))


def recognition_routes(thr):
    items = [t for t in thr if t["id"].startswith("thr:para6a-")]
    order = ["i", "ii", "iii", "iv", "v"]
    items.sort(key=lambda t: order.index(t["id"].rsplit("-", 1)[1]) if t["id"].rsplit("-", 1)[1] in order else 9)

    def val(t, s):
        v = t["value"][s]
        u = t.get("unit", "")
        return v if isinstance(v, str) else f'{v} {u[:-1] if v == 1 and u.endswith("s") else u}'.strip()

    if not items:
        t1, _ = txt(20, 32, "State-party recognition: any one route is enough", 19, NAVY, 700, font=HEAD)
        t2, _ = txt(20, 78, "No recognition routes in the data", 15, MID, 600)
        return fig(110, "No recognition routes in the data", t1 + t2, "Routes to state-party recognition under Para 6A of the Symbols Order. No routes are listed.", marker("dga3-arr"))
    RX, RW, RH, GAP, Y0 = 215, 625, 84, 12, 74
    cx = {"rule": RX + 14, "label": RX + 100, "tg": RX + 330, "ag": RX + 480}
    n = len(items)
    total = n * RH + (n - 1) * GAP
    out = []
    s, _ = txt(20, 32, "State-party recognition: any one route is enough", 19, NAVY, 700, font=HEAD)
    out.append(s)
    for key, label, x in (("tg", "Telangana", cx["tg"]), ("ag", "Andhra Pradesh", cx["ag"])):
        s, _ = txt(x, Y0 - 12, label, 13, MID, 700)
        out.append(s)
    mid = Y0 + total / 2
    # centre node
    cw, ch = 150, 120
    out.append(f'<rect x="20" y="{mid-ch/2}" width="{cw}" height="{ch}" rx="14" fill="{BRIGHT}" stroke="{DEEP}" stroke-width="2"/>')
    s, y = txt(20 + cw / 2, mid - 22, ["State party", "recognition"], 17, "#FFFFFF", 700, "middle", lh=21, font=HEAD)
    out.append(s)
    s, _ = txt(20 + cw / 2, y + 6, ["Para 6A: any one", "of five routes"], 13, "#DCE8FF", 400, "middle")
    out.append(s)
    trunk = 192
    ys = [Y0 + i * (RH + GAP) + RH / 2 for i in range(n)]
    out.append(f'<line x1="{20+cw+2}" y1="{mid}" x2="{trunk}" y2="{mid}" stroke="{BRIGHT}" stroke-width="2.5"/>')
    out.append(f'<line x1="{trunk}" y1="{ys[0]}" x2="{trunk}" y2="{ys[-1]}" stroke="{BRIGHT}" stroke-width="2.5"/>')
    facts = []
    for i, t in enumerate(items):
        y0 = Y0 + i * (RH + GAP)
        out.append(f'<line x1="{trunk}" y1="{ys[i]}" x2="{RX-2}" y2="{ys[i]}" stroke="{BRIGHT}" stroke-width="2.5" marker-end="url(#dga3-arr)"/>')
        out.append(f'<rect x="{RX}" y="{y0}" width="{RW}" height="{RH}" rx="12" fill="{SOFT if i % 2 == 0 else TINT}" stroke="{BRIGHT}" stroke-width="2"/>')
        rule = t.get("rule", "").replace("Para ", "")
        out.append(f'<rect x="{cx["rule"]}" y="{ys[i]-17}" width="72" height="34" rx="9" fill="{BRIGHT}"/>')
        s, _ = txt(cx["rule"] + 36, ys[i] + 6, rule, 15, "#FFFFFF", 700, "middle", font=HEAD)
        out.append(s)
        lab = t["label"].split(": ", 1)[-1]
        ll = wrap(lab, 13, 218)[:4]
        s, _ = txt(cx["label"], ys[i] - (len(ll) - 1) * 8 + 4, ll, 13, NAVY, 400, lh=16)
        out.append(s)
        for key, sk in (("tg", "TG"), ("ag", "AP")):
            vl = wrap(val(t, sk), 15, 140, 0.56)[:3]
            s, _ = txt(cx[key], ys[i] - (len(vl) - 1) * 9 + 5, vl, 15, BRIGHT, 700, lh=18, font=HEAD)
            out.append(s)
        for f in t.get("fact_ids", []):
            if f not in facts:
                facts.append(f)
    h = int(Y0 + total + 18)
    cap = ("Routes to state-party recognition under Para 6A of the Symbols Order. "
           "Sources: " + " ".join(f"[{f}]" for f in facts) + ".")
    return fig(h, "Five alternative Para 6A routes to state-party recognition, with Telangana and Andhra Pradesh thresholds", "".join(out), esc(cap), marker("dga3-arr"))
