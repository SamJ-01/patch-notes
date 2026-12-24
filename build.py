#!/usr/bin/env python3
"""
Build the Patch Notes site: live news + CVE radar + lessons + labs + games.

    python3 build.py                 # fetch everything fresh (NVD takes a few minutes without an API key)
    python3 build.py --reuse-cves    # reuse the last CVE snapshot, refresh news only (fast)
    python3 build.py --offline       # rebuild from saved snapshots only (for editing content/design)
    python3 build.py --offline --serve   # ...then preview it at http://localhost:8000

Output in site/:
    index.html          the app (news, radar, lessons, labs, games, progress)
    data/cves.json      CVE list, loaded after the page appears so first paint stays fast
    lessons/*.html      one static, search-engine-friendly page per lesson
    feed.xml            RSS feed of the day's stories with beginner explanations
    sitemap.xml, robots.txt
Also data/artifact.html: the app without a document skeleton, for the private claude.ai preview.
"""

import argparse
import base64
import hashlib
import os
import collections
import contextlib
import datetime as dt
import email.utils
import html
import json
import re
import shutil
try:
    import sqlite3
except ImportError:  # build images without the _sqlite3 extension: the cves.db history chart is skipped
    sqlite3 = None
from pathlib import Path

import cve_watch
import news

HERE = Path(__file__).resolve().parent
CONTENT = HERE / "content"
DATA_DIR = HERE / "data"
SITE_DIR = HERE / "site"
TEMPLATE = HERE / "site_template.html"
SRC = HERE / "src"  # the page's CSS (src/site.css) and script (src/app/*.js, joined in name order)
STATIC = HERE / "static"  # copied into site/ as-is (e.g. the social preview image)

# Fields the page actually uses; everything else is dropped to keep the download small.
CVE_FIELDS = ["id", "published", "description", "cvss", "severity", "vector", "cvss_version",
              "cwes", "products", "kev", "epss", "epss_pct", "priority", "new"]
MAX_DESCRIPTION = 420

STOPWORDS = {"US", "UK", "EU", "UN", "CEO", "CTO", "CFO", "IT", "TV", "PC", "OK", "AM", "PM", "ID", "FAQ", "PDF", "URL", "URLs",
             "HTML", "USA", "NATO", "COVID", "LLC", "INC", "GMT", "UTC", "ROI", "ATM", "GPU", "CPU", "SDK", "NET", "FEATURE"}


def load(name, default=None):
    path = CONTENT / name
    if default is not None and not path.exists():
        return default
    return json.loads(path.read_text())


def stale_sources(cves):
    """The CVE sources that couldn't be reached when the snapshot was made (their data came from earlier runs).
    Snapshots made before this was recorded say nothing, so nothing is reported for them."""
    return [name for name, fresh in (cves.get("fresh") or {}).items() if fresh is False]


def snapshot(name, data=None):
    """Save data to data/<name>.json, or load it back when data is None."""
    path = DATA_DIR / f"{name}.json"
    if data is None:
        if not path.exists():
            raise SystemExit(f"No saved {name} snapshot yet. Run without --offline/--reuse-cves first.")
        return json.loads(path.read_text())
    DATA_DIR.mkdir(exist_ok=True)
    path.write_text(json.dumps(data))
    return data


# Fonts are served from this site (static/fonts), so no visitor request goes to a third party.
FONT_SOURCES = "style-src 'self' 'unsafe-inline'; font-src 'self'"
# The Python workshop's engine (Pyodide) is the one third-party code the page runs. Only its pinned, versioned folder
# is allowed (a path, not the whole CDN host); the loader itself also carries an integrity hash (08-python.js).
PYODIDE_SRC = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/"


def feedback_origin():
    """The origin the feedback form posts to (content/site.json feedbackPost), for the security policy. Only an
    https endpoint counts; anything else gets no connect-src entry, so a bad setting fails closed."""
    from urllib.parse import urlsplit
    post = json.loads((CONTENT / "site.json").read_text()).get("feedbackPost", "")
    u = urlsplit(post)
    return f"https://{u.hostname}" if u.scheme == "https" and u.hostname else ""


def csp_meta(page, scripts=True):
    """A Content-Security-Policy <meta> for a built page. GitHub Pages can't send headers, so the policy lives
    in the page. Inline scripts are allowed only by the SHA-256 of their exact text, computed here at build time,
    so anything injected later (or a changed script) won't run. Pages with no scripts allow none at all."""
    if scripts:
        hashes = " ".join("'sha256-" + base64.b64encode(hashlib.sha256(body.encode()).digest()).decode() + "'"
                          for body in re.findall(r"<script>(.*?)</script>", page, re.S))
        # connect-src allows the browser's own data fetches (same origin) and the feedback form's submit to its
        # relay (the origin of feedbackPost, so changing relay needs no edit here); form-action stays 'none' because
        # the form posts with fetch, not a navigation.
        relay = feedback_origin()
        policy = (f"default-src 'self'; script-src 'self' {PYODIDE_SRC} 'wasm-unsafe-eval' {hashes}; {FONT_SOURCES}; img-src 'self' data:; "
                  f"connect-src 'self' {PYODIDE_SRC}{' ' + relay if relay else ''}; object-src 'none'; base-uri 'self'; form-action 'none'")
    else:
        policy = f"default-src 'none'; {FONT_SOURCES}; img-src 'self' data:; base-uri 'none'; form-action 'none'"
    return f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n'


def with_csp(page):
    """Add the script-free policy right after a static page's charset declaration."""
    assert "<script" not in page, "static lesson pages must stay script-free"
    page = page.replace("<style></style>\n", "")  # pages with no rules of their own (the stylesheet is shared)
    return page.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + csp_meta(page, scripts=False), 1)


def load_certs():
    """Certification objective maps (content/certs/<id>.json), each with its practice questions if present."""
    certs, shared = [], {}
    for f in sorted((CONTENT / "certs").glob("*.json")):
        if f.stem.endswith("-questions"):
            continue
        cert = json.loads(f.read_text())
        qfile = f.with_name(f"{f.stem}-questions.json")
        bank = json.loads(qfile.read_text()) if qfile.exists() else {"questions": []}
        cert["questions"] = bank["questions"]
        shared[cert["id"]] = bank.get("shared", {})
        pfile = CONTENT / "pbq" / f"{f.stem}.json"  # performance-based questions, if the exam has any
        cert["pbqs"] = json.loads(pfile.read_text())["pbqs"] if pfile.exists() else []
        certs.append(cert)
    # Two versions of one exam (`version.of`) share questions and PBQs: each is written once, in the older version's files,
    # and the newer version lists which ones it uses and under which of its own objectives. Results are kept per question,
    # so practice counts for both.
    by_id = {c["id"]: c for c in certs}
    for c in certs:
        base = by_id.get((c.get("version") or {}).get("of"))
        if not base or base is c:
            continue
        theirs = {q["id"]: q for q in base["questions"]}
        c["questions"] = [{**theirs[q], "objective": o} for o, ids in shared[c["id"]].items() for q in ids] + c["questions"]
        tasks = {q["id"]: q for q in base["pbqs"]}
        c["pbqs"] = [{**tasks[q], "objectives": objs} for q, objs in c.pop("sharedPbqs", {}).items()] + c["pbqs"]
    # The usual study order, so the exams tab and each lesson's "Prove it" reach the gentler exam first. A+ Core 1 leads
    # (CompTIA's own order); it maps shared topics through labs, not lessons, so other lessons keep their "Prove it".
    order = {"a-plus-core-1": 0, "a-plus-core-2": 1, "network-plus": 2, "security-plus": 3, "security-plus-v8": 3, "pentest-plus": 4}
    return sorted(certs, key=lambda c: (order.get(c["id"], len(order)), c["id"]))


# Only what lists, cards and counts need goes in the page; each heavy body (a lab's evidence or simulator, a mission's
# script, a shift's alerts and logs, an exam's question text) is written to data/full/ and fetched when it's opened
# (loadFull / loadQuestions in 01-core). The light copies carry "_lazy": 1 until their body is merged in.
LIGHT = {
    "labs": {"id", "title", "kind", "category", "track", "minutes", "level", "lesson", "group", "also", "stage", "card", "skill", "safety"},
    "missions": {"id", "title", "card", "category", "lesson", "also", "minutes", "summary", "topic"},
    "agency": {"id", "agency", "title", "client", "date", "startsAt", "lead", "leadPhoto", "briefing", "card", "summary",
               "minutes", "lessons", "xp", "clientImage", "next"},
    "lessons": {"id", "title", "track", "level", "minutes", "hook"},  # 24 Dec: 62 KB gzipped off a first visit
}
LATE_TERM = ("short", "see", "more")  # the glossary's explanations; its names and aliases stay, to underline jargon


def split_bodies(data):
    """Return (data with light copies, {path: body}) for the lazily loaded parts. Pure: the caller writes the files."""
    files, light = {}, dict(data)
    for kind, keep in LIGHT.items():
        if kind not in data:
            continue
        light[kind] = []
        for item in data[kind]:
            files[f"{kind}/{item['id']}.json"] = item
            slim = {k: v for k, v in item.items() if k in keep}
            if kind == "missions":  # mission cards list the modes by name, and finishing one awards its XP
                slim["modes"] = {k: {"label": m["label"], "xp": m["xp"]} for k, m in item["modes"].items()}
            light[kind].append({**slim, "_lazy": 1})
    light["certs"] = []
    by_id = {c["id"]: c for c in data["certs"]}
    for c in data["certs"]:
        # A newer version of an exam writes only its own questions and PBQs; the page takes the rest from the older one.
        base = by_id.get((c.get("version") or {}).get("of"), c)
        theirs = set() if base is c else {q["id"] for q in base["questions"]}
        tasks = set() if base is c else {q["id"] for q in base["pbqs"]}
        files[f"questions/{c['id']}.json"] = [q for q in c["questions"] if q["id"] not in theirs]
        qs = [{"id": q["id"], "objective": q["objective"], "single": sum(1 for o in q["options"] if o["correct"]) == 1} for q in c["questions"]]
        files.update({f"pbqs/{q['id']}.json": q for q in c["pbqs"] if q["id"] not in tasks})
        pbqs = [{"id": q["id"], "objectives": q["objectives"], "_shared": 1} if q["id"] in tasks
                else {**{k: q[k] for k in ("id", "kind", "minutes", "title", "objectives", "lab") if k in q}, "_lazy": 1} for q in c["pbqs"]]
        light["certs"].append({**c, "questions": qs, "pbqs": pbqs, "_qlazy": 1})
    if "glossary" in data:  # fetched just after the first page is drawn (loadLate in 01-core)
        light["glossary"] = [{k: v for k, v in g.items() if k not in LATE_TERM} for g in data["glossary"]]
        files["late.json"] = {"glossary": {g["id"]: {k: g[k] for k in LATE_TERM if k in g} for g in data["glossary"]}, "conceptMap": light.pop("conceptMap")}
    return light, files


def embed_json(data):
    """Serialise data for an inline <script>. Escaping every '<' means no feed text ('</script>',
    '<!--<script>') can change how the HTML parser reads the script."""
    return json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")


def unexplained(stories, glossary, cwe, top=25):
    """Acronyms and product-style names in the news that the glossary doesn't explain yet."""
    outlets = {w.lower() for f in news.FEEDS for w in f["name"].split()}
    known = outlets | {a.lower() for g in glossary for a in g["aliases"]} | {g["term"].lower() for g in glossary} | {k.lower() for k in cwe}
    words = re.compile(r"\b(?:[A-Z]{2,8}[0-9]*|[A-Z][a-z]+[A-Z][A-Za-z0-9]*|[A-Za-z]+[0-9]{2,})\b")
    # Names such as PAN-OS, ASP.NET or Java SE are explained whole; drop them first so their parts aren't counted.
    compound = sorted({a for g in glossary for a in g["aliases"] if re.search(r"[^A-Za-z0-9]", a)}, key=len, reverse=True)
    whole = re.compile(r"(?<![A-Za-z0-9])(?:" + "|".join(re.escape(a) for a in compound) + r")(?![A-Za-z0-9])", re.I) if compound else None
    counts = collections.Counter()
    for s in stories:
        text = f"{s['title']} {s['snippet']}"
        for w in set(words.findall(whole.sub(" ", text) if whole else text)):
            base = w[:-1] if w.endswith("s") and w[:-1].isupper() else w
            if base in STOPWORDS or base.lower() in known or re.fullmatch(r"CVE|[A-Z]{2}\d+", base):
                continue
            counts[base] += 1
    return counts.most_common(top)


# --------------------------------------------------------------------------- Trends

def trends(rows, cwe_names, db_path=cve_watch.DB_PATH, days=30):
    """Chart data: CVEs per published day (from the growing local history), plus this window's
    most common bug types and most-affected vendors."""
    today = dt.date.today()
    start = today - dt.timedelta(days=days - 1)
    per_day = {start + dt.timedelta(days=i): collections.Counter() for i in range(days)}
    history = []
    if sqlite3 is not None and Path(db_path).exists():
        with contextlib.closing(sqlite3.connect(db_path)) as db:  # "with connect()" alone only commits
            history = [json.loads(d) for (d,) in db.execute("SELECT data FROM cves")]
    for c in history or rows:
        if not c.get("published"):
            continue
        day = dt.date.fromisoformat(c["published"])
        if day in per_day:
            bucket = "critical" if (c.get("cvss") or 0) >= 9 else "high" if (c.get("cvss") or 0) >= 7 else "other"
            per_day[day][bucket] += 1
    daily = [{"date": d.isoformat(), **{k: per_day[d][k] for k in ("critical", "high", "other")}} for d in sorted(per_day)]
    # Trim leading days with no data, so a new install doesn't show 23 empty bars.
    while daily and not any(daily[0][k] for k in ("critical", "high", "other")):
        daily.pop(0)

    cwe_counts = collections.Counter(cw for c in rows for cw in c["cwes"] if cw in cwe_names)
    vendor_counts = collections.Counter(c["products"][0].split()[0] for c in rows if c["products"])
    return {
        "daily": daily,
        "cwes": [{"id": k, "name": cwe_names[k]["name"], "n": n} for k, n in cwe_counts.most_common(8)],
        "vendors": [{"name": k, "n": n} for k, n in vendor_counts.most_common(8)],
    }


# --------------------------------------------------------------------------- Static pages

def social_meta(site, title, description, path=""):
    """Open Graph / Twitter tags so shared links show a title, summary and preview image."""
    e = html.escape
    base = site["url"].rstrip("/") + "/"
    return "\n".join([
        f'<link rel="canonical" href="{e(base + path)}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Patch Notes">',
        f'<meta property="og:title" content="{e(title)}">',
        f'<meta property="og:description" content="{e(description)}">',
        f'<meta property="og:url" content="{e(base + path)}">',
        f'<meta property="og:image" content="{e(base)}og.png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="Patch Notes: practise cyber security on realistic evidence">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="theme-color" content="#070A10">',
    ])

def without_notes(app, css):
    """The app and stylesheet without their comments: 45 KB gzipped off a first visit (23 Dec audit), and nothing a
    browser reads. Only whole-line // comments go from the script (a // later in a line may be part of a URL), and a
    quoted string in the stylesheet is kept whatever is in it."""
    app = "\n".join(line for line in app.split("\n") if not line.lstrip().startswith("//"))
    css = re.sub(r'("(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\')|/\*.*?\*/', lambda m: m.group(1) or "", css, flags=re.S)
    return app, re.sub(r"\n[ \t]*(?=\n)", "", css)


def assemble_template(notes=True):
    """The page template with its stylesheet and script pasted in. The script files share one scope and run in
    name order (01-core.js first), exactly as if they were one file. notes=False leaves the comments out (the build)."""
    template = TEMPLATE.read_text()
    app, css = "".join(p.read_text() for p in sorted((SRC / "app").glob("*.js"))), (SRC / "site.css").read_text()
    if not notes:
        app, css = without_notes(app, css)
    for mark in ("/*__CSS__*/", "/*__APP__*/"):
        assert template.count(mark) == 1, f"{mark} must appear once in site_template.html"
    return template.replace("/*__APP__*/", app).replace("/*__CSS__*/", css)


def page_css(template):
    """Reuse the app's own fonts and stylesheet for the static lesson pages."""
    # The lesson pages live in lessons/, one level down from the fonts.
    fonts = re.search(r'<link rel="stylesheet" href="fonts/fonts.css">', template).group(0).replace('href="fonts/', 'href="../fonts/')
    css = re.search(r"<style>(.*?)</style>", template, re.S).group(1)
    return fonts, css


def shared_css(template):
    """The static pages (lessons/, practise/) share one copy of the app's stylesheet instead of each carrying it
    inline (~350 KB a page). Named by its hash so a browser never keeps an old copy. Returns (file name, text, the
    <link>s for a page one folder down). At the site root, its url("img/...") paths also resolve correctly."""
    fonts, css = page_css(template)
    name = f"site.{hashlib.sha256(css.encode()).hexdigest()[:10]}.css"
    return name, css, f'{fonts}\n<link rel="stylesheet" href="../{name}">'


def link_css(page, name, css):
    """The app page links the shared stylesheet instead of carrying it inline (5 Dec audit A3: 512 KB of every first
    visit, now cached between visits and pages). Named by its hash, so a new build is never paired with an old copy.
    The first screen's own rules stay inline and the link sits after <main>, so the header and home hero show without
    waiting for the rest (24 Dec). The app's scripts come after the link, so they still start with every style in place."""
    inline = f"<style>{css}</style>"
    assert page.count(inline) == 1, "the app page carries the stylesheet once"
    assert page.count("</main>") == 1, "the app page has one <main>"
    shell = page[page.index("</style>"):page.index("</main>")]
    return page.replace(inline, f"<style>{first_css(css, shell)}</style>").replace("</main>", f'</main>\n<link rel="stylesheet" href="{name}">', 1)


def css_rules(css):
    """Split a stylesheet into its top-level (prelude, body) rules. Strings and nested braces are respected."""
    out, start, depth, body, quote = [], 0, 0, 0, None
    for i, ch in enumerate(css):
        if quote:
            quote = None if ch == quote and css[i - 1] != "\\" else quote
        elif ch in "\"'":
            quote = ch
        elif ch == "{":
            depth += 1
            if depth == 1:
                body = i + 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                out.append((css[start:body - 1].strip(), css[body:i].strip())); start = i + 1
        elif ch == ";" and depth == 0:
            start = i + 1  # @charset, @import: none are used
    return out


def first_css(css, shell):
    """The styles the page needs before the full stylesheet arrives: every rule whose classes, ids and elements are all
    in `shell` (the page's own HTML: header and home hero). Taken from site.css at build time, in its order, so the
    first screen can't drift from the finished page."""
    names = {"." + c for v in re.findall(r'class="([^"]*)"', shell) for c in v.split()} | {"#" + i for i in re.findall(r'\bid="([^"]*)"', shell)}
    tags = set(re.findall(r"<([a-z][a-z0-9]*)", shell)) | {"html", "body"}

    def wanted(sel):
        plain = re.sub(r"\[[^\]]*\]|::?[a-z-]+(\((?:[^()]|\([^()]*\))*\))?", " ", sel)
        if re.search(r":(hover|focus|active|has|target)|::(selection|-webkit)", sel):
            return False
        used = re.findall(r"[.#]?-?[A-Za-z_][\w-]*", plain)
        return all(u in names if u[0] in ".#" else u in tags for u in used)

    def pick(rules):
        out = []
        for head, body in rules:
            if head.startswith(("@media", "@supports")):
                inner = pick(css_rules(body))
                if inner and "print" not in head:
                    out.append(f"{head}{{{inner}}}")
            elif head.startswith("@"):
                continue  # keyframes and the rest wait for the full stylesheet
            else:
                keep = [x.strip() for x in re.split(r",(?![^(]*\))", head) if wanted(x)]
                if keep:
                    out.append(f"{','.join(keep)}{{{re.sub(chr(10) + r'[ ]*', '', body)}}}")
        return "".join(out)
    return pick(css_rules(css))


def link_app(page):
    """The app page links its script and data instead of carrying them (24 Dec: on a slow phone nothing showed until
    343 KB of script had arrived). The page itself is then a few KB with the home hero already in it. The data is its
    own file because it changes every day and the code doesn't. Both are named by their hash, like the stylesheet.
    Returns (page, {file name: text})."""
    body = max(re.findall(r"<script>(.*?)</script>", page, re.S), key=len)
    found = re.search(r"^const DATA = .*;$", body, re.M)
    assert found, "the app script defines DATA on one line"
    files = {}
    for kind, text in (("data", found.group(0) + "\n"), ("app", body.replace(found.group(0), "", 1))):
        files[f"{kind}.{hashlib.sha256(text.encode()).hexdigest()[:10]}.js"] = text
    return page.replace(f"<script>{body}</script>", "\n".join(f'<script src="{name}" defer></script>' for name in files)), files


def sw_with_files(sw, names, later=()):
    """The service worker stores the stylesheet, data and script when it installs, so the page still works offline
    after a first visit (the worker isn't yet in control while that visit loads them). The names change with the
    contents, so a new build also updates the worker. `later` (lesson text, the glossary, PBQs) is stored too where it
    can be, so every lesson still opens offline after one visit."""
    core = '"fonts/fonts.css"'
    assert sw.count(core) == 1, "sw.js lists fonts/fonts.css once in CORE"
    assert sw.count("const LATER = [];") == 1, "sw.js has an empty LATER list for the build to fill"
    return (sw.replace(core, ", ".join([core, *(f'"{n}"' for n in names)]), 1)
            .replace("const LATER = [];", f"const LATER = {json.dumps(sorted(later))};"))


def lesson_page(lesson, nxt, fonts, css, site):
    e = html.escape
    ex = lesson["example"]
    src = ex.get("source")
    checks = "".join(
        f'<div class="stack" style="gap:6px"><p class="q">{n}. {e(c["q"])}</p><ol type="a">{"".join(f"<li>{e(o)}</li>" for o in c["options"])}</ol>'
        f'<details><summary>Show answer</summary><p><strong>{e(c["options"][c["answer"]])}</strong>. {e(c["why"])}</p></details></div>'
        for n, c in enumerate(lesson["checks"], 1))
    diagram = lesson.get("diagram")
    if diagram:
        name = {n["id"]: n["label"] for n in diagram["nodes"]}
        steps = "".join(f'<li><strong>{e(name[st["from"]])} → {e(name[st["to"]])}</strong>: {e(st["msg"])}. {e(st["text"])}'
                        + (f' <em>Stopped by: {e(st["stop"])}</em>' if st.get("stop") else "") + "</li>" for st in diagram["steps"])
        diagram = f'<section><h2>See it: {e(diagram["title"])}</h2><ol>{steps}</ol><p class="muted" style="font-size:0.88rem"><a href="../index.html#lesson-{e(lesson["id"])}">Step through the animated diagram</a> in the app.</p></section>'
    return f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(lesson['title'])} explained · Patch Notes</title>
<meta name="description" content="{e(lesson['hook'])} A {lesson['minutes']}-minute plain-English lesson with a real case and how defenders stop it.">
{social_meta(site, f"{lesson['title']} explained · Patch Notes", lesson['hook'] + " A plain-English lesson with a real case and how defenders stop it.", f"lessons/{lesson['id']}.html")}
<link rel="alternate" type="application/rss+xml" title="Patch Notes" href="../feed.xml">
{fonts}
<style>{css}
.static {{ max-width: 760px; margin: 0 auto; padding-block: 28px 56px; overflow-wrap: anywhere; }}  /* long IPv6 addresses wrap on phones */
</style>
<header class="masthead" style="position:static"><div class="mast-inner">
  <a class="brand" href="../index.html"><b>PATCH<i>//</i>NOTES</b></a>
  <a class="cmd-btn" href="../index.html#lesson-{e(lesson['id'])}" style="text-decoration:none" aria-label="Open the interactive version"><span>Open the interactive version</span></a>
</div></header>
<main><article class="article static">
  <a class="link-btn" href="index.html">← All lessons</a>
  <div class="stack" style="gap:8px"><div class="eyebrow">{e(lesson['track'])} · {e(lesson['level'])} · {lesson['minutes']} min</div><h1>{e(lesson['title'])}</h1><p class="hook">{e(lesson['hook'])}</p></div>
  <section><h2>What it is</h2>{''.join(f'<p>{e(p)}</p>' for p in lesson['what'].split(chr(10) * 2))}</section>
  {diagram or ''}
  <section class="case"><div class="eyebrow">Real case · {e(ex['year'])}</div><h3>{e(ex['title'])}</h3><p>{e(ex['text'])}</p>{f'<p class="muted" style="font-size:0.85rem">Source: <a href="{e(src["url"])}" rel="noopener">{e(src["label"])}</a></p>' if src else ''}</section>
  <section><h2>How defenders stop it</h2><ul class="checklist">{''.join(f'<li>{e(d)}</li>' for d in lesson['defend'])}</ul></section>
  <section><h2>Try it yourself</h2><p><a class="btn brand" href="{e(lesson['practice']['url'] if not lesson['practice']['url'].startswith('#') else '../index.html' + lesson['practice']['url'])}" rel="noopener">{e(lesson['practice']['label'])}</a></p></section>
  <section class="panel"><h2>Check yourself</h2>{checks}
    <p class="muted" style="font-size:0.88rem"><a href="../index.html#lesson-{e(lesson['id'])}">Answer them in the app</a> to earn XP.</p></section>
  <a class="btn ghost" href="{e(nxt['id'])}.html" style="justify-self:start">Next: {e(nxt['title'])} →</a>
</article></main>
</html>
"""


def practice_items(full, certs):
    """Every lab, mission, Agency shift and PBQ as a static page's facts: kind, id, title, eyebrow, lead, a list of
    what you'll do (questions without their answers), and the exam objectives it serves."""
    label = lambda c: f"{c['name']} ({c['exam']})" if c.get("version") else c["name"]  # two versions of an exam share a name
    names = {(c["id"], o["id"]): (label(c), o["title"]) for c in certs for d in c["domains"] for o in d["objectives"]}
    mapped = collections.defaultdict(list)
    for c in certs:
        for d in c["domains"]:
            for o in d["objectives"]:
                for a in o["activities"]:
                    mapped[(a["type"], a["id"])].append(f"{label(c)} {o['id']} {o['title']}")
    out = []
    for l in full["labs"]:
        todo = ([st.get("q") for st in l.get("steps", []) if st.get("q")] or [t.get("text") for t in l.get("tasks", []) if t.get("text")]
                or [f"{t['ref']}: {t['title']}" for t in l.get("tickets", [])])
        out.append({"kind": "Lab", "id": l["id"], "route": "lab-" + l["id"], "title": l["title"], "eyebrow": f"{l.get('track', 'Lab')} · {l.get('minutes', '')} min",
                    "lead": l.get("intro") or l.get("skill") or l.get("card", ""), "todo": todo, "objectives": mapped[("lab", l["id"])], "note": l.get("simplification")})
    for m in full["missions"]:
        out.append({"kind": "Mission", "id": m["id"], "route": "mission-" + m["id"], "title": m["title"], "eyebrow": f"Mission · {m.get('minutes', '')} min",
                    "lead": m.get("summary") or m.get("card", ""), "todo": [f"{v['label']} mode" for v in m.get("modes", {}).values()], "objectives": mapped[("mission", m["id"])], "note": m.get("simplification")})
    for sh in full["agency"]:
        out.append({"kind": "Agency shift", "id": sh["id"], "route": "agency-" + sh["id"], "title": sh["title"], "eyebrow": f"PATCH//AGENCY · {sh.get('client', '')} · {sh.get('minutes', '')} min",
                    "lead": sh.get("summary") or sh.get("card", ""), "todo": [a.get("title") for a in sh.get("alerts", []) if a.get("title")], "objectives": mapped[("agency", sh["id"])], "note": sh.get("simplification")})
    done = {}
    for c in certs:
        for q in c.get("pbqs", []):
            objs = [f"{names[(c['id'], o)][0]} {o} {names[(c['id'], o)][1]}" for o in q["objectives"] if (c["id"], o) in names]
            if q["id"] in done:  # shared by two versions of an exam: one page, both sets of objectives
                done[q["id"]]["objectives"] += objs
                continue
            out.append({"kind": "PBQ", "id": q["id"], "route": "pbq-" + q["id"], "title": q["title"], "eyebrow": f"{c['name']} performance-based question · about {q['minutes']} min",
                        "lead": q["scenario"], "todo": q.get("requirements") or [t["text"] for t in q.get("tasks", [])],
                        "objectives": objs, "note": q.get("simplification")})
            done[q["id"]] = out[-1]
    return out


def practice_page(item, fonts, css, site):
    e = html.escape
    todo = "".join(f"<li>{e(t)}</li>" for t in item["todo"])
    objs = "".join(f"<li>{e(o)}</li>" for o in item["objectives"])
    desc = f"{item['kind']}: {item['title']}. {item['lead']}"[:300]
    return f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(item['title'])} · {e(item['kind'])} · Patch Notes</title>
<meta name="description" content="{e(desc)}">
{social_meta(site, f"{item['title']} · Patch Notes", desc, f"practise/{item['id']}.html")}
{fonts}
<style>{css}
.static {{ max-width: 760px; margin: 0 auto; padding-block: 28px 56px; overflow-wrap: anywhere; }}  /* long IPv6 addresses wrap on phones */
</style>
<header class="masthead" style="position:static"><div class="mast-inner">
  <a class="brand" href="../index.html"><b>PATCH<i>//</i>NOTES</b></a>
  <a class="cmd-btn" href="../index.html#{e(item['route'])}" style="text-decoration:none" aria-label="Open it in the app"><span>Open it in the app</span></a>
</div></header>
<main><article class="article static">
  <a class="link-btn" href="index.html">← All hands-on practice</a>
  <div class="stack" style="gap:8px"><div class="eyebrow">{e(item['eyebrow'])}</div><h1>{e(item['title'])}</h1><p class="hook">{e(item['lead'])}</p></div>
  <p><a class="btn brand" href="../index.html#{e(item['route'])}">Start it: free, in your browser, no account</a></p>
  {f'<section><h2>What you will do</h2><ol>{todo}</ol></section>' if todo else ''}
  {f'<section><h2>Exam objectives it practises</h2><ul class="checklist">{objs}</ul></section>' if objs else ''}
  {f'<p class="muted" style="font-size:0.88rem">{e(item["note"])}</p>' if item.get("note") else ''}
</article></main>
</html>
"""


def practice_index(items, fonts, css, site):
    e = html.escape
    groups = ""
    for kind in ("Lab", "Mission", "Agency shift", "PBQ"):
        cards = "".join(f'<a class="lcard" href="{e(i["id"])}.html"><span class="eyebrow">{e(i["eyebrow"])}</span><h3>{e(i["title"])}</h3></a>' for i in items if i["kind"] == kind)
        if cards:
            groups += f'<h2>{e(kind)}s</h2><div class="lessons">{cards}</div>'
    return f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Hands-on cyber security practice · Patch Notes</title>
<meta name="description" content="{len(items)} free, hands-on cyber security labs, missions, SOC shifts and exam-style PBQs that run in your browser.">
{social_meta(site, "Hands-on cyber security practice · Patch Notes", f"{len(items)} free labs, missions, SOC shifts and PBQs.", "practise/")}
{fonts}
<style>{css}</style>
<header class="masthead" style="position:static"><div class="mast-inner"><a class="brand" href="../index.html"><b>PATCH<i>//</i>NOTES</b></a></div></header>
<main><div class="view"><div class="view-head"><div class="eyebrow">Practise</div><h1>Hands-on practice</h1><p><a href="../lessons/">Lessons</a> explain the ideas; these let you use them.</p></div>
{groups}</div></main>
</html>
"""


def lessons_index(lessons, fonts, css, site):
    e = html.escape
    cards = "".join(
        f'<a class="lcard" href="{e(l["id"])}.html"><span class="eyebrow">{e(l["track"])}</span><h2>{e(l["title"])}</h2><p>{e(l["hook"])}</p>'
        f'<span class="lmeta"><span>{l["minutes"]} min</span><span>{e(l["level"])}</span></span></a>' for l in lessons)
    return f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Cyber security lessons · Patch Notes</title>
<meta name="description" content="{len(lessons)} short, plain-English cyber security lessons: phishing, ransomware, SQL injection, cloud security and more.">
{social_meta(site, "Cyber security lessons · Patch Notes", f"{len(lessons)} short, plain-English cyber security lessons.", "lessons/")}
{fonts}
<style>{css}</style>
<header class="masthead" style="position:static"><div class="mast-inner"><a class="brand" href="../index.html"><b>PATCH<i>//</i>NOTES</b></a></div></header>
<main><div class="view"><div class="view-head"><div class="eyebrow">Lessons</div><h1>Cyber security, explained</h1><p>Then try it: <a href="../practise/">hands-on labs, missions, SOC shifts and PBQs</a>.</p></div>
<div class="lessons">{cards}</div></div></main>
</html>
"""


def rss(stories, explainers, site, limit=40):
    e = html.escape
    items = []
    for s in stories[:limit]:
        text = explainers.get(s["link"]) or s["snippet"]
        pub = email.utils.format_datetime(dt.datetime.fromisoformat(s["date"]))
        items.append(f"""  <item>
    <title>{e(s['title'])}</title>
    <link>{e(s['link'])}</link>
    <guid isPermaLink="true">{e(s['link'])}</guid>
    <pubDate>{pub}</pubDate>
    <source url="{e(site['url'])}feed.xml">{e(s['source'])}</source>
    <description>{e(text)}{' (Explanation by Patch Notes, AI-assisted.)' if s['link'] in explainers else ''} Via {e(s['source'])}.</description>
  </item>""")
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Patch Notes: cyber security news, explained</title>
  <link>{e(site['url'])}</link>
  <description>{e(site.get('description', ''))}</description>
  <language>en</language>
  <lastBuildDate>{email.utils.format_datetime(dt.datetime.now(dt.timezone.utc))}</lastBuildDate>
{chr(10).join(items)}
</channel>
</rss>
"""


def sitemap(lessons, site, practice=()):
    base = site["url"].rstrip("/")
    urls = [f"{base}/", f"{base}/lessons/"] + [f"{base}/lessons/{l['id']}.html" for l in lessons]
    urls += ([f"{base}/practise/"] if practice else []) + [f"{base}/practise/{i['id']}.html" for i in practice]
    today = dt.date.today().isoformat()
    body = "".join(f"  <url><loc>{html.escape(u)}</loc><lastmod>{today}</lastmod></url>\n" for u in urls)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}</urlset>\n'


# --------------------------------------------------------------------------- Main

def serve(directory, port=8000):
    import functools
    import http.server
    import webbrowser
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        url = f"http://localhost:{port}/"
        print(f"\nServing {directory} at {url}  (Ctrl+C to stop)")
        webbrowser.open(url)
        httpd.serve_forever()


def security_txt(site, today=None):
    """RFC 9116 security.txt: how to report a security problem with the site. The contact is the on-site feedback form
    (no email address in the page); Expires is a year from the build, so a daily build never lets it lapse."""
    today = today or dt.date.today()
    base = site["url"].rstrip("/")
    expires = (today + dt.timedelta(days=365)).isoformat()
    contact = site.get("feedback", "")
    contact = base + "/" + contact if contact.startswith("#") else contact
    return (f"Contact: {contact}\nExpires: {expires}T00:00:00.000Z\nPreferred-Languages: en\n"
            f"Canonical: {base}/.well-known/security.txt\n"
            "# Patch Notes is a static site: no accounts, no server-side code, and progress stays in your browser.\n"
            "# Please describe the issue and how to reproduce it. Thank you for reporting responsibly.\n")


def main():
    parser = argparse.ArgumentParser(description="Build the Patch Notes site.")
    parser.add_argument("--days", type=int, default=7, help="look-back window for news and CVEs")
    parser.add_argument("--reuse-cves", action="store_true", help="reuse the last CVE snapshot")
    parser.add_argument("--offline", action="store_true", help="use saved news and CVE snapshots only")
    parser.add_argument("--serve", action="store_true", help="preview the built site at http://localhost:8000")
    args = parser.parse_args()
    days = max(1, min(args.days, 120))  # NVD allows at most a 120-day window

    if args.offline or args.reuse_cves:
        cves = snapshot("cves")
        days = cves.get("days", days)  # describe the data we actually have, not the CLI default
    else:
        rows, cve_meta = cve_watch.collect(days)
        cves = snapshot("cves", {"rows": [{k: r.get(k) for k in CVE_FIELDS} for r in rows],
                                 "watchlist": cve_meta["watchlist"], "days": days, "fetched": cve_meta["generated"],
                                 "fresh": {"NVD": cve_meta["nvd_fresh"], "CISA KEV": cve_meta["kev_fresh"], "FIRST EPSS": cve_meta["epss_fresh"]}})

    if args.offline:
        stories = snapshot("news")
    else:
        print("Fetching news feeds...")
        stories = snapshot("news", news.collect_news(days))

    site = load("site.json")
    lessons = load("lessons.json")
    cwe = load("cwe.json")
    explainers_all = load("explainers.json", {})
    links = {s["link"] for s in stories}
    explainers = {k: v["text"] for k, v in explainers_all.items() if k in links}
    rows = cves["rows"]
    for r in rows:
        if len(r["description"]) > MAX_DESCRIPTION:
            r["description"] = r["description"][:MAX_DESCRIPTION - 1].rstrip() + "…"

    now = dt.datetime.now()
    data = {
        "meta": {
            "generated": now.strftime("%Y-%m-%d %H:%M"),
            "version": now.strftime("%Y.%m.%d"),
            "dateLong": now.strftime("%A %-d %B %Y"),
            "days": days,
            "watchlist": cves["watchlist"],
            "cveCount": len(rows),
            "priorityCounts": collections.Counter(r["priority"] for r in rows),
            "cveFetched": cves.get("fetched", ""),
            "cveStale": stale_sources(cves),
        },
        "site": site,
        "news": stories,
        "kev": [r for r in rows if r["kev"]],
        "newsCves": sorted({c for s in stories for c in s.get("cves", [])} & {r["id"] for r in rows}),  # small and needed for the first screen; the full list loads after
        "trends": trends(rows, cwe),
        "lessons": lessons,
        "conceptMap": load("concept-map.json"),
        "labs": load("labs.json"),
        "missions": [json.loads(p.read_text()) for p in sorted((CONTENT / "missions").glob("*.json"))],
        "agency": [json.loads(p.read_text()) for p in sorted((CONTENT / "agency").glob("*.json"))],
        "paths": load("paths.json"),
        "certs": load_certs(),
        "stack": load("stack.json"),
        "quiz": load("quiz.json"),
        "phish": load("phish.json"),
        "tools": load("tools.json"),
        "safety": load("safety.json"),
        "careers": load("careers.json"),
        "cwe": cwe,
        "glossary": load("glossary.json"),
        "explainers": explainers,
    }

    template = assemble_template(notes=False)
    # Start from an empty site/ so files from an earlier build (a removed lab's page, a renamed image) never linger
    # locally (5 Dec audit). CI always builds fresh; this makes a local build match it.
    if SITE_DIR.exists():
        shutil.rmtree(SITE_DIR)
    SITE_DIR.mkdir(exist_ok=True)
    (SITE_DIR / "data").mkdir(exist_ok=True)
    (SITE_DIR / "lessons").mkdir(exist_ok=True)
    (SITE_DIR / "data" / "cves.json").write_text(json.dumps(rows, ensure_ascii=False))
    full_data = data  # static pages below are built from the full content
    data, bodies = split_bodies(data)
    full_dir = SITE_DIR / "data" / "full"
    if full_dir.exists():
        shutil.rmtree(full_dir)
    for rel, body in bodies.items():
        (full_dir / rel).parent.mkdir(parents=True, exist_ok=True)
        (full_dir / rel).write_text(json.dumps(body, ensure_ascii=False))
    out = SITE_DIR / "index.html"
    meta = social_meta(site, "Patch Notes: practise cyber security on realistic evidence", site.get("description", ""))
    # The device drawings live in one module (static/js/hw.js) shared by the labs; the page gets the same code inline.
    hw_js = re.sub(r"^export ", "", (STATIC / "js" / "hw.js").read_text(), flags=re.M)
    # The shared email component (static/js/mail.js) is inlined the same way.
    mail_js = re.sub(r"^export ", "", (STATIC / "js" / "mail.js").read_text(), flags=re.M)
    # And the service desk component (static/js/desk.js: tickets and staff messages).
    desk_js = re.sub(r"^export ", "", (STATIC / "js" / "desk.js").read_text(), flags=re.M)
    # And Patch, the site guide (static/js/patch.js: the mascot drawn in the device-library style).
    patch_js = re.sub(r"^export ", "", (STATIC / "js" / "patch.js").read_text(), flags=re.M)
    page = (template.replace("<!--__META__-->", meta).replace("/*__DATA__*/null", embed_json(data)).replace("/*__HW__*/", hw_js)
            .replace("/*__MAIL__*/", mail_js).replace("/*__DESK__*/", desk_js).replace("/*__PATCH__*/", patch_js))
    css_name, css_text, fonts = shared_css(template)
    # PN_NO_CSP=1 is only for local testing tools that inject scripts (e.g. an accessibility checker).
    linked, app_files = link_app(link_css(page, css_name, css_text))
    for name, text in app_files.items():
        (SITE_DIR / name).write_text(text)
    csp = "" if os.environ.get("PN_NO_CSP") else csp_meta(linked)
    out.write_text('<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n' + csp + linked)
    # Same page without the document skeleton, for publishing as a claude.ai artifact (which adds its own). It keeps
    # the stylesheet inline: an artifact is one file.
    DATA_DIR.mkdir(exist_ok=True)
    (DATA_DIR / "artifact.html").write_text(page)

    for old in SITE_DIR.glob("site.*.css"):
        old.unlink()
    (SITE_DIR / css_name).write_text(css_text)
    css = ""  # each static page keeps only its own few extra rules inline
    for i, l in enumerate(lessons):
        (SITE_DIR / "lessons" / f"{l['id']}.html").write_text(with_csp(lesson_page(l, lessons[(i + 1) % len(lessons)], fonts, css, site)))
    (SITE_DIR / "lessons" / "index.html").write_text(with_csp(lessons_index(lessons, fonts, css, site)))
    (SITE_DIR / "feed.xml").write_text(rss(stories, explainers, site))
    practice = practice_items(full_data, full_data["certs"])
    (SITE_DIR / "practise").mkdir(exist_ok=True)
    for item in practice:
        (SITE_DIR / "practise" / f"{item['id']}.html").write_text(with_csp(practice_page(item, fonts, css, site)))
    (SITE_DIR / "practise" / "index.html").write_text(with_csp(practice_index(practice, fonts, css, site)))
    (SITE_DIR / "sitemap.xml").write_text(sitemap(lessons, site, practice))
    if STATIC.exists():
        # Contents only: copying file metadata fails on macOS when a target file carries the 'compressed' flag.
        shutil.copytree(STATIC, SITE_DIR, dirs_exist_ok=True, copy_function=shutil.copyfile)
    sw = SITE_DIR / "sw.js"
    if sw.exists():
        sw.write_text(sw_with_files(sw.read_text(), [css_name, *app_files],
                                    [f"data/full/{rel}" for rel in bodies if rel.startswith(("lessons/", "pbqs/", "late"))]))
    (SITE_DIR / ".well-known").mkdir(exist_ok=True)
    (SITE_DIR / ".well-known" / "security.txt").write_text(security_txt(site))
    (SITE_DIR / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {site['url'].rstrip('/')}/sitemap.xml\n")

    kev = len(data["kev"])
    print(f"\nBuilt {out}  ({out.stat().st_size / 1e6:.1f} MB page + {(SITE_DIR / 'data' / 'cves.json').stat().st_size / 1e6:.1f} MB CVE data)")
    print(f"  {len(stories)} stories · {len(rows)} CVEs ({kev} exploited) · {len(lessons)} lessons + pages · "
          f"{len(data['missions'])} missions · {len(data['labs'])} labs · {len(data['paths'])} paths · {len(explainers)} story explanations")
    gaps = unexplained(stories, data["glossary"], cwe)
    if gaps:
        DATA_DIR.mkdir(exist_ok=True)
        (DATA_DIR / "unexplained.txt").write_text("\n".join(f"{n}\t{w}" for w, n in gaps) + "\n")
        print("\nJargon in this week's news that the glossary doesn't explain yet (stories, term):")
        print("  " + ", ".join(f"{w} ({n})" for w, n in gaps))
        print("  Add the useful ones to content/glossary.json.")
    if args.serve:
        serve(SITE_DIR)


if __name__ == "__main__":
    main()
