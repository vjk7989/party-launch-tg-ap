"""Verify source links and KG consistency. Run: python -I kg/check_links.py"""
import json, os, collections, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "party-dossier-linkcheck/1.0"}
srcs = json.load(open(os.path.join(HERE, "exports/sources.json"), encoding="utf-8"))
facts = json.load(open(os.path.join(HERE, "exports/facts.json"), encoding="utf-8"))

def host(u):
    return (urllib.parse.urlsplit(u).hostname or "").lower().removeprefix("www.")

def fetch(url):
    last = None
    for m in ("HEAD", "GET"):
        try:
            r = requests.request(m, url, headers=UA, timeout=20, allow_redirects=True, stream=True)
            r.close()
            if m == "HEAD" and r.status_code >= 400:
                last = r; continue  # many servers reject HEAD
            return r, None
        except Exception as e:
            last = None; err = f"{type(e).__name__}: {e}"[:200]
    return last, (None if last is not None else err)

def check(s):
    out = {"sid": s["sid"], "url": s["url"], "tier": s.get("trust_tier"), "status": None,
           "final_url": None, "content_type": None, "error": None}
    r, err = fetch(s["url"])
    if r is not None:
        out.update(status=r.status_code, final_url=r.url, content_type=r.headers.get("content-type"))
    else:
        out["error"] = err
    c = out["status"]
    if c is None:
        out["class"] = "dead" if err and ("NameResolution" in err or "getaddrinfo" in err or "Name or service" in err) else "error"
    elif 200 <= c < 300:
        out["class"] = "redirect-changed-domain" if host(r.url) != host(s["url"]) else "ok"
    elif c in (401, 403, 429): out["class"] = "blocked"
    elif c in (404, 410): out["class"] = "dead"
    else: out["class"] = "error"
    if out["class"] in ("dead", "error"):
        try:
            a = requests.get("https://archive.org/wayback/available", params={"url": s["url"]}, headers=UA, timeout=20).json()
            cl = a.get("archived_snapshots", {}).get("closest") or {}
            out["archive"] = cl.get("url") if cl.get("available") else None
        except Exception as e:
            out["archive"] = None; out["archive_error"] = str(e)[:100]
    return out

with ThreadPoolExecutor(8) as ex:
    res = list(ex.map(check, srcs))

# consistency
sids = {s["sid"] for s in srcs}
bad_facts = [f["id"] for f in facts if f.get("sid") not in sids]
missing = [(s["sid"], k) for s in srcs for k in ("title", "domain", "trust_tier") if not str(s.get(k) or "").strip()]
by_url = collections.defaultdict(list)
for s in srcs: by_url[s["url"].rstrip("/")].append(s["sid"])
dups = {u: v for u, v in by_url.items() if len(v) > 1}
cons = {"facts_with_unknown_sid": bad_facts, "missing_fields": missing, "duplicate_urls": dups}

json.dump({"sources": res, "consistency": cons}, open(os.path.join(HERE, "link-report.json"), "w", encoding="utf-8"), indent=1)

cls = collections.Counter(r["class"] for r in res)
tier = collections.defaultdict(collections.Counter)
for r in res: tier[r["tier"]][r["class"]] += 1
L = [f"# Link report ({len(res)} sources)", "", "## Counts by class", ""]
L += [f"- {k}: {v}" for k, v in sorted(cls.items())]
L += ["", "## Counts by tier", ""] + [f"- {t}: {dict(c)}" for t, c in sorted(tier.items(), key=lambda x: str(x[0]))]
for c in ("dead", "blocked", "error", "redirect-changed-domain"):
    L += ["", f"## {c}", ""]
    for r in res:
        if r["class"] == c:
            extra = f" | archive: {r.get('archive')}" if c in ("dead", "error") else (f" -> {r['final_url']}" if c.startswith("redirect") else "")
            L.append(f"- {r['sid']} [{r['tier']}] {r['status'] or r['error']} {r['url']}{extra}")
L += ["", "## Consistency", "", f"- facts with unknown sid: {bad_facts or 'none'}",
      f"- missing fields: {missing or 'none'}", f"- duplicate URLs: {len(dups)}"]
L += [f"  - {u}: {v}" for u, v in dups.items()]
open(os.path.join(HERE, "link-report.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")
print("\n".join(L[:12]))
