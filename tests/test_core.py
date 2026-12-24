"""
Core tests: data parsing, prioritisation, page generation and content integrity.
Run with:  python3 -m unittest discover -s tests -v
"""

import collections
import datetime as dt
import html
import json
import re
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import build  # noqa: E402
import cve_watch  # noqa: E402
import explain  # noqa: E402
import news  # noqa: E402

CONTENT = ROOT / "content"


def content(name):
    return json.loads((CONTENT / name).read_text())


class UnexplainedTerms(unittest.TestCase):
    """The news gap report counts jargon the glossary lacks, not pieces of names it already explains."""

    def test_compound_names_are_not_split(self):
        gloss = [{"id": "pan", "term": "Palo Alto Networks", "aliases": ["PAN-OS"]},
                 {"id": "java", "term": "Java", "aliases": ["Java SE", "ASP.NET"]}]
        stories = [{"title": "PAN-OS flaw and an ASP.NET bug", "snippet": "Oracle Java SE fix; also ZORBLAT"}]
        self.assertEqual(build.unexplained(stories, gloss, {}), [("ZORBLAT", 1)])

    def test_a_name_inside_a_longer_word_is_still_counted(self):
        gloss = [{"id": "pan", "term": "Palo Alto Networks", "aliases": ["PAN-OS"]}]
        self.assertEqual(sorted(build.unexplained([{"title": "XPAN-OSX", "snippet": ""}], gloss, {})), [("OSX", 1), ("XPAN", 1)])


class Prioritisation(unittest.TestCase):
    def cve(self, kev=None, epss=None, cvss=None):
        return {"kev": kev, "epss": epss, "cvss": cvss}

    def test_kev_beats_everything(self):
        self.assertEqual(cve_watch.priority(self.cve(kev={"added": "x"}, epss=0.0, cvss=2.0))[0], 1)

    def test_epss_beats_cvss(self):
        self.assertEqual(cve_watch.priority(self.cve(epss=0.10, cvss=9.8))[0], 2)

    def test_cvss_bands(self):
        self.assertEqual(cve_watch.priority(self.cve(cvss=9.0))[0], 3)
        self.assertEqual(cve_watch.priority(self.cve(cvss=7.0))[0], 4)
        self.assertEqual(cve_watch.priority(self.cve(cvss=6.9))[0], 5)
        self.assertEqual(cve_watch.priority(self.cve())[0], 5)


class NvdParsing(unittest.TestCase):
    def test_newest_cvss_and_primary_preferred(self):
        metrics = {
            "cvssMetricV31": [
                {"type": "Secondary", "cvssData": {"baseScore": 7.5, "baseSeverity": "HIGH", "vectorString": "S", "version": "3.1"}},
                {"type": "Primary", "cvssData": {"baseScore": 9.8, "baseSeverity": "CRITICAL", "vectorString": "P", "version": "3.1"}},
            ],
            "cvssMetricV2": [{"type": "Primary", "cvssData": {"baseScore": 5.0, "vectorString": "V2", "version": "2.0"}, "baseSeverity": "MEDIUM"}],
        }
        self.assertEqual(cve_watch.best_cvss(metrics), (9.8, "CRITICAL", "P", "3.1"))
        self.assertEqual(cve_watch.best_cvss({}), (None, None, None, None))

    def test_affected_products_cna_first_and_no_placeholders(self):
        record = {
            "affected": [{"affectedData": [{"vendor": "n/a", "product": "n/a"}, {"vendor": "ProFTPD", "product": "ProFTPD"}]}],
            "configurations": [{"nodes": [{"cpeMatch": [
                {"vulnerable": True, "criteria": "cpe:2.3:o:debian:debian_linux:8.0:*:*:*:*:*:*:*"},
                {"vulnerable": False, "criteria": "cpe:2.3:h:acme:widget:-:*:*:*:*:*:*:*"},
            ]}]}],
        }
        self.assertEqual(cve_watch.affected_products(record), ["ProFTPD ProFTPD", "debian debian linux"])

    def test_parse_nvd_cleans_mangled_text(self):
        record = {"id": "CVE-2026-1", "published": "2026-10-01T00:00:00.000",
                  "descriptions": [{"lang": "en", "value": "the victim�s browser"}], "metrics": {},
                  "weaknesses": [{"description": [{"value": "CWE-79"}, {"value": "NVD-CWE-noinfo"}]}]}
        parsed = cve_watch.parse_nvd(record)
        self.assertEqual(parsed["description"], "the victim's browser")
        self.assertEqual(parsed["cwes"], ["CWE-79"])
        self.assertEqual(parsed["published"], "2026-10-01")


class Fetching(unittest.TestCase):
    """get_json survives a truncated body, without real network or real waits."""
    class Resp:
        def __init__(self, body):
            self.body = body
        def read(self):
            if isinstance(self.body, Exception):
                raise self.body
            return self.body
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False

    def fetch(self, responses):
        import http.client
        from unittest import mock
        seen = []
        def urlopen(req, timeout):
            seen.append(req.get_header("Accept-encoding"))
            r = responses.pop(0)
            return self.Resp(http.client.IncompleteRead(b"{", 10) if r == "cut" else r)
        with mock.patch("urllib.request.urlopen", urlopen), mock.patch("time.sleep") as sleep, mock.patch("sys.stderr"):
            return cve_watch.get_json("https://example.test/"), seen, sleep

    def test_retries_a_cut_off_body(self):
        data, seen, sleep = self.fetch(["cut", "cut", b'{"ok": 1}'])
        self.assertEqual(data, {"ok": 1})
        self.assertEqual(seen, [None] * 3, "no gzip: NVD's compressed responses were the unreliable ones")
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [10, 20])

    def test_gives_up_after_five_tries(self):
        import http.client
        with self.assertRaises(http.client.IncompleteRead):
            self.fetch(["cut"] * 5)


class NvdOutage(unittest.TestCase):
    """If NVD stays down after retries, the build uses CVEs saved by earlier runs instead of failing."""

    def test_stale_cve_sources_are_reported(self):
        """A source that couldn't be reached on the last update is named on CVE Radar; older snapshots say nothing."""
        self.assertEqual(build.stale_sources({"fresh": {"NVD": False, "CISA KEV": True, "FIRST EPSS": False}}), ["NVD", "FIRST EPSS"])
        self.assertEqual(build.stale_sources({"fresh": {"NVD": True, "CISA KEV": True, "FIRST EPSS": True}}), [])
        self.assertEqual(build.stale_sources({"rows": []}), [], "a snapshot from before freshness was recorded")

    def test_collect_falls_back_to_saved_cves(self):
        import http.client
        import tempfile
        from pathlib import Path
        from unittest import mock
        today = __import__("datetime").date.today().isoformat()
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "cves.db"
            with mock.patch.object(cve_watch, "DB_PATH", db):
                conn = cve_watch.open_db()
                self.addCleanup(conn.close)
                saved = {"id": "CVE-2026-0001", "published": today + "T10:00:00.000", "status": "Analyzed", "description": "A flaw.",
                         "cvss": 9.8, "severity": "CRITICAL", "vector": "AV:N", "cvss_version": "3.1", "cwes": ["CWE-79"], "products": ["acme widget"],
                         "kev": None, "epss": 0.5, "priority": 2}
                old = dict(saved, id="CVE-2020-0001", published="2020-01-01T00:00:00.000")
                cve_watch.save(conn, [saved, old])
                cut = mock.Mock(side_effect=http.client.IncompleteRead(b"{", 10))
                with mock.patch.object(cve_watch, "fetch_nvd", cut), mock.patch.object(cve_watch, "fetch_kev", return_value={}), \
                        mock.patch.object(cve_watch, "fetch_epss", return_value={}), mock.patch.object(cve_watch, "fetch_nvd_cve") as one, \
                        mock.patch("sys.stderr"):
                    rows, meta = cve_watch.collect(7)
                self.assertEqual([r["id"] for r in rows], ["CVE-2026-0001"], "saved CVEs inside the window only")
                self.assertFalse(meta["nvd_fresh"])
                self.assertIsNone(rows[0]["epss"], "enrichment is redone, not copied from the old row")
                one.assert_not_called()

    def test_kev_stand_in_never_overwrites_saved_details(self):
        import tempfile
        from pathlib import Path
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(cve_watch, "DB_PATH", Path(tmp) / "c.db"):
            db = cve_watch.open_db()
            self.addCleanup(db.close)
            full = {"id": "CVE-2019-1", "published": "2019-01-01", "status": "Analyzed", "description": "Full NVD text.", "products": []}
            cve_watch.save(db, [full])
            cve_watch.save(db, [dict(full, status="KEV addition", description="Short KEV text.")])
            self.assertEqual(cve_watch.cached_cves(ids={"CVE-2019-1"})["CVE-2019-1"]["description"], "Full NVD text.")
            cve_watch.save(db, [dict(full, description="Updated NVD text.")])
            self.assertEqual(cve_watch.cached_cves(ids={"CVE-2019-1"})["CVE-2019-1"]["description"], "Updated NVD text.", "real updates still apply")

    def test_collect_still_fails_with_nothing_saved(self):
        import http.client
        import tempfile
        from pathlib import Path
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(cve_watch, "DB_PATH", Path(tmp) / "none.db"), \
                mock.patch.object(cve_watch, "fetch_nvd", side_effect=http.client.IncompleteRead(b"", 1)):
            with self.assertRaises(http.client.IncompleteRead):
                cve_watch.collect(7)


class KevEpssOutage(unittest.TestCase):
    """If CISA KEV or FIRST EPSS stays down, the build keeps their saved details instead of failing."""

    def test_collect_keeps_saved_kev_and_epss(self):
        import http.client
        from unittest import mock
        today = dt.date.today().isoformat()
        nvd = {"id": "CVE-2026-0002", "published": today + "T10:00:00.000", "status": "Analyzed", "description": "A flaw.",
               "cvss": 9.8, "severity": "CRITICAL", "vector": "AV:N", "cvss_version": "3.1", "cwes": [], "products": ["acme widget"]}
        kev = {"added": today, "due": today, "ransomware": True, "name": "Acme flaw", "action": "Patch it."}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(cve_watch, "DB_PATH", Path(tmp) / "c.db"):
            seeded = cve_watch.open_db()
            cve_watch.save(seeded, [dict(nvd, kev=kev, epss=0.42, epss_pct=0.97, priority=1)])
            seeded.close()
            down = mock.Mock(side_effect=http.client.IncompleteRead(b"{", 10))
            with mock.patch.object(cve_watch, "fetch_nvd", return_value=[{"id": "CVE-2026-0002"}]), mock.patch.object(cve_watch, "parse_nvd", return_value=dict(nvd)), \
                    mock.patch.object(cve_watch, "fetch_kev", down), mock.patch.object(cve_watch, "fetch_epss", down), mock.patch("sys.stderr"):
                rows, meta = cve_watch.collect(7)
        self.assertEqual(rows[0]["kev"], kev, "KEV details saved by an earlier run are kept")
        self.assertEqual((rows[0]["epss"], rows[0]["epss_pct"]), (0.42, 0.97))
        self.assertTrue(meta["nvd_fresh"])
        self.assertFalse(meta["kev_fresh"])
        self.assertFalse(meta["epss_fresh"])


class Feeds(unittest.TestCase):
    RSS = b"""<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>Big &amp; bad &lt;b&gt;bug&lt;/b&gt;</title><link>https://example.com/a</link>
      <pubDate>Mon, 12 Oct 2026 08:00:00 +0000</pubDate><description>&lt;p&gt;Attackers exploit a flaw&lt;/p&gt;</description></item>
    </channel></rss>"""
    ATOM = b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>Atom story</title><link rel="alternate" href="https://example.com/b"/>
      <updated>2026-10-12T09:30:00Z</updated><summary>Summary text</summary></entry></feed>"""

    def test_rss_and_atom(self):
        rss = news.parse_feed(self.RSS, "Example")
        atom = news.parse_feed(self.ATOM, "Example")
        self.assertEqual(rss[0]["link"], "https://example.com/a")
        self.assertEqual(rss[0]["date"], dt.datetime(2026, 10, 12, 8, 0, tzinfo=dt.timezone.utc))
        self.assertEqual(atom[0]["link"], "https://example.com/b")
        self.assertEqual(atom[0]["date"].hour, 9)

    def test_clean_strips_markup_and_limits_words(self):
        self.assertEqual(news.clean("<p>Hello <b>world</b></p>"), "Hello world")
        self.assertEqual(news.clean("one two three four", words=2), "one two…")
        self.assertEqual(news.clean("it�s"), "it's")
        for marker in ("[...]", "[…]", " […] ", "…", "(...)"):
            self.assertEqual(news.clean(marker), "", "a bare read-more marker is no snippet")
        self.assertEqual(news.clean("Patch now […]"), "Patch now […]", "a real snippet keeps its marker")

    def test_topic_patterns_compile_and_match(self):
        self.assertTrue(news.TOPIC_RE["ransomware"].search("LockBit ransomware hits retailer"))
        self.assertTrue(news.TOPIC_RE["web-sqli"].search("SQL injection in MOVEit"))
        self.assertTrue(news.TOPIC_RE["zero-day"].search("Maximum-Severity SSRF Flaw in SonicWall SMA Devices Under Attack"))
        self.assertTrue(news.TOPIC_RE["malware"].search("16 Malicious Firefox Extensions Pose as Wallets"))
        self.assertFalse(news.TOPIC_RE["malware"].search("Malicious actors target banks"))

    def test_topics_link_to_real_lessons(self):
        lessons = {l["id"] for l in content("lessons.json")}
        self.assertLessEqual(set(news.TOPICS), lessons)

    def test_non_news_items_are_skipped(self):
        self.assertTrue(news.NOT_NEWS.search("ISC Stormcast For Tuesday, October 13th"))
        self.assertTrue(news.NOT_NEWS.search("Friday Squid Blogging: I Caught a Squid"))
        self.assertFalse(news.NOT_NEWS.search("Squid proxy vulnerability patched"))
        self.assertTrue(news.NOT_NEWS.search("NordVPN Black Friday Deal: Get 78% off VPN plans in 2026"))
        self.assertTrue(news.NOT_NEWS.search("Password manager 60% off this week"))
        self.assertFalse(news.NOT_NEWS.search("CrowdStrike Makes AI Security Push With Blockbuster Zscaler Deal"))
        self.assertFalse(news.NOT_NEWS.search("Ransomware gang demands 100% of the ransom up front"))
        self.assertFalse(news.NOT_NEWS.search("Black Friday phishing scams surge as shoppers hunt bargains"))
        self.assertFalse(news.NOT_NEWS.search("Fake coupon sites steal card details"))


class PageGeneration(unittest.TestCase):
    def test_embed_json_cannot_break_out_of_script(self):
        out = build.embed_json({"x": "</script><!--<script>alert(1)"})
        self.assertNotIn("<", out)
        self.assertEqual(json.loads(out)["x"], "</script><!--<script>alert(1)")

    def test_trends_from_rows_without_history(self):
        today = dt.date.today().isoformat()
        rows = [{"published": today, "cvss": 9.8, "cwes": ["CWE-79"], "products": ["acme widget"]},
                {"published": today, "cvss": 7.0, "cwes": ["CWE-79"], "products": ["acme gadget"]},
                {"published": None, "cvss": None, "cwes": [], "products": []}]
        t = build.trends(rows, {"CWE-79": {"name": "XSS"}}, db_path=ROOT / "does-not-exist.db")
        self.assertEqual(t["daily"][-1], {"date": today, "critical": 1, "high": 1, "other": 0})
        self.assertEqual(t["cwes"][0], {"id": "CWE-79", "name": "XSS", "n": 2})
        self.assertEqual(t["vendors"][0], {"name": "acme", "n": 2})

    def test_rss_and_sitemap_are_valid_xml(self):
        site = {"url": "https://example.com/patch-notes/", "description": "d"}
        stories = [{"title": "A & B <x>", "link": "https://example.com/a", "date": "2026-10-12T08:00+00:00", "snippet": "s", "source": "Src"}]
        feed = ET.fromstring(build.rss(stories, {"https://example.com/a": "Explained."}, site))
        self.assertEqual(feed.find("channel/item/title").text, "A & B <x>")
        self.assertIn("Explained.", feed.find("channel/item/description").text)
        smap = ET.fromstring(build.sitemap(content("lessons.json"), site))
        self.assertEqual(len(smap), len(content("lessons.json")) + 2)

    def test_lesson_page_escapes_content(self):
        lessons = content("lessons.json")
        lesson = dict(lessons[0], title="<script>x</script>")
        fonts, css = build.page_css(build.assemble_template())
        page = build.lesson_page(lesson, lessons[1], fonts, css, {"url": "https://example.com/"})
        self.assertNotIn("<script>x</script>", page)
        self.assertIn("&lt;script&gt;", page)


class ExplainHelper(unittest.TestCase):
    """AI-written content must go through drafts and only reach the site once approved."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        tmp = Path(self.tmp.name)
        self.saved = {k: getattr(explain, k) for k in ("NEWS", "EXPLAINERS", "EXPLAINER_DRAFTS", "GLOSSARY", "DRAFTS", "LOG")}
        for k in self.saved:
            setattr(explain, k, tmp / f"{k.lower()}.json")
        explain.NEWS.write_text(json.dumps([{"link": "https://k/1", "title": "t", "snippet": "", "source": "s"}]))
        self.incoming = tmp / "in.json"

    def tearDown(self):
        for k, v in self.saved.items():
            setattr(explain, k, v)
        self.tmp.cleanup()

    def test_add_creates_drafts_not_live_content(self):
        self.incoming.write_text(json.dumps({"https://k/1": "x " * 600, "https://unknown/2": "nope"}))
        explain.add(self.incoming)
        drafts = json.loads(explain.EXPLAINER_DRAFTS.read_text())
        self.assertEqual(list(drafts), ["https://k/1"])
        self.assertLessEqual(len(drafts["https://k/1"]["text"]), explain.MAX_CHARS)
        self.assertFalse(explain.EXPLAINERS.exists())

    def test_fact_check_verdicts_publish_correct_or_reject_and_are_logged(self):
        explain.NEWS.write_text(json.dumps([{"link": f"https://k/{i}", "title": "t", "snippet": "", "source": "s"} for i in (1, 2, 3)]))
        self.incoming.write_text(json.dumps({"https://k/1": "accurate", "https://k/2": "two critical", "https://k/3": "made up", "https://k/4": "x"}))
        explain.add(self.incoming)
        drafts = json.loads(explain.EXPLAINER_DRAFTS.read_text())
        drafts["https://gone/9"] = {"text": "old story", "date": "2026-01-01"}  # its story has left the site
        explain.EXPLAINER_DRAFTS.write_text(json.dumps(drafts))
        verdicts = self.incoming.with_name("v.json")
        verdicts.write_text(json.dumps([
            {"link": "https://k/1", "verdict": "publish", "evidence": "article"},
            {"link": "https://k/2", "verdict": "publish", "text": "five critical", "evidence": "article", "notes": "count was wrong"},
            {"link": "https://k/3", "verdict": "reject", "evidence": "article", "notes": "unsupported"},
        ]))
        explain.publish(verdicts)
        live = json.loads(explain.EXPLAINERS.read_text())
        self.assertEqual({k: v["text"] for k, v in live.items()}, {"https://k/1": "accurate", "https://k/2": "five critical"})
        self.assertEqual(json.loads(explain.EXPLAINER_DRAFTS.read_text()), {})
        logged = {e.get("link"): (e["verdict"], e.get("corrected")) for e in json.loads(explain.LOG.read_text())}
        self.assertEqual(logged, {"https://k/1": ("publish", False), "https://k/2": ("publish", True), "https://k/3": ("reject", False), "https://gone/9": ("dropped", None)})

    def test_glossary_verdicts_apply_corrections(self):
        explain.GLOSSARY.write_text("[]")
        explain.DRAFTS.write_text(json.dumps([{"id": "isac", "term": "ISAC (Centre)", "kind": "Organisation", "aliases": ["ISAC"], "short": "x", "lesson": "", "draft": "2026-10-13"},
                                              {"id": "junk", "term": "Junk", "kind": "Concept", "aliases": ["junk"], "short": "y", "draft": "2026-10-13"}]))
        verdicts = self.incoming.with_name("t.json")
        verdicts.write_text(json.dumps([{"id": "isac", "verdict": "publish", "entry": {"term": "ISAC (Center)", "lesson": "soc"}},
                                        {"id": "junk", "verdict": "reject", "notes": "not verifiable"}]))
        explain.publish_terms(verdicts)
        self.assertEqual(json.loads(explain.GLOSSARY.read_text()), [{"id": "isac", "term": "ISAC (Center)", "kind": "Organisation", "aliases": ["ISAC"], "short": "x", "lesson": "soc"}])
        self.assertEqual(json.loads(explain.DRAFTS.read_text()), [])

    def test_approve_publishes_and_clears_draft(self):
        self.incoming.write_text(json.dumps({"https://k/1": "Draft text."}))
        explain.add(self.incoming)
        explain.approve("https://k/1", "Edited  text.")
        self.assertEqual(json.loads(explain.EXPLAINERS.read_text())["https://k/1"]["text"], "Edited text.")
        self.assertEqual(json.loads(explain.EXPLAINER_DRAFTS.read_text()), {})

    def test_glossary_approval_blocks_clashes(self):
        explain.GLOSSARY.write_text(json.dumps([{"id": "rce", "term": "RCE", "kind": "Attack", "aliases": ["RCE"], "short": "x"}]))
        explain.DRAFTS.write_text(json.dumps([
            {"id": "dup", "term": "Dup", "kind": "Attack", "aliases": ["rce"], "short": "x", "draft": "2026-10-13"},
            {"id": "new", "term": "New", "kind": "Concept", "aliases": ["NEWTERM"], "short": "y", "see": [], "lesson": "", "draft": "2026-10-13"},
        ]))
        drafts = json.loads(explain.DRAFTS.read_text())
        self.assertIn("aliases already used", explain.approve_term(drafts[0]))
        self.assertIsNone(explain.approve_term(drafts[1]))
        live = json.loads(explain.GLOSSARY.read_text())
        self.assertEqual(live[-1], {"id": "new", "term": "New", "kind": "Concept", "aliases": ["NEWTERM"], "short": "y"})
        self.assertEqual([d["id"] for d in json.loads(explain.DRAFTS.read_text())], ["dup"])


class PublishingSafety(unittest.TestCase):
    def test_push_confirmation_names_repository_and_branch_without_credentials(self):
        from unittest.mock import patch
        import subprocess
        results = [
            subprocess.CompletedProcess([], 0, stdout="https://user:secret@github.com/SamJ-01/patch-notes-dev.git\n"),
            subprocess.CompletedProcess([], 0, stdout="audit/code-cleanup\n"),
        ]
        with patch.object(explain.subprocess, "run", side_effect=results) as run, \
             patch("builtins.input", return_value="n") as prompt, \
             patch("builtins.print") as output:
            explain.offer_push(["content/explainers.json"], "Approve explanations")
        self.assertEqual(run.call_count, 2, "declining must not stage, commit or push")
        question = prompt.call_args.args[0]
        self.assertIn("github.com/SamJ-01/patch-notes-dev", question)
        self.assertIn("audit/code-cleanup", question)
        self.assertNotIn("secret", question)
        self.assertTrue(any("remain local" in str(call) for call in output.call_args_list))

    def test_push_confirmation_refuses_detached_head(self):
        from unittest.mock import patch
        import subprocess
        results = [
            subprocess.CompletedProcess([], 0, stdout="git@github.com:SamJ-01/patch-notes-dev.git\n"),
            subprocess.CompletedProcess([], 0, stdout="\n"),
        ]
        with patch.object(explain.subprocess, "run", side_effect=results) as run, \
             patch("builtins.input") as prompt, \
             patch("builtins.print") as output:
            explain.offer_push(["content/explainers.json"], "Approve explanations")
        self.assertEqual(run.call_count, 2)
        prompt.assert_not_called()
        self.assertTrue(any("Cannot safely offer a push" in str(call) for call in output.call_args_list))

    def test_accepted_push_targets_confirmed_origin_head(self):
        from unittest.mock import patch
        import subprocess
        results = [
            subprocess.CompletedProcess([], 0, stdout="git@github.com:SamJ-01/patch-notes-dev.git\n"),
            subprocess.CompletedProcess([], 0, stdout="audit/code-cleanup\n"),
            subprocess.CompletedProcess([], 0),
            subprocess.CompletedProcess([], 1),  # staged changes exist
            subprocess.CompletedProcess([], 0),
            subprocess.CompletedProcess([], 0),
        ]
        with patch.object(explain.subprocess, "run", side_effect=results) as run, \
             patch("builtins.input", return_value="y"):
            explain.offer_push(["content/explainers.json"], "Approve explanations")
        self.assertEqual(run.call_args_list[-1].args[0], ["git", "push", "-q", "origin", "HEAD"])


class Styles(unittest.TestCase):
    def test_glossary_term_style_is_inline_only(self):
        """Regression: a lab once reused the class name "term", turning every glossary word into a 460px box."""
        import re
        css = re.search(r"<style>(.*?)</style>", build.assemble_template(), re.S).group(1)
        for body in re.findall(r"(?:^|\n)\.term\s*\{([^}]*)\}", css):
            self.assertNotRegex(body, r"\b(height|display|grid)\s*:", "the glossary .term class must stay an inline text style")

    def test_light_theme_covers_every_token(self):
        """Every colour token the dark theme defines must be redefined for light, or light mode shows dark patches."""
        import re
        css = re.search(r"<style>(.*?)</style>", build.assemble_template(), re.S).group(1)
        dark = re.search(r":root \{(.*?)\}", css, re.S).group(1)
        light = re.search(r':root\[data-theme="light"\] \{(.*?)\}', css, re.S).group(1)
        skip = {"--font-display", "--font-body", "--font-mono", "--radius", "--radius-sm"}
        missing = set(re.findall(r"(--[\w-]+):", dark)) - set(re.findall(r"(--[\w-]+):", light)) - skip
        self.assertEqual(missing, set())
        self.assertNotIn('fill="${SEV_COLORS', build.assemble_template(), "SVG fill attributes can't read CSS variables")


class Housekeeping(unittest.TestCase):
    def test_pipeline_closes_its_database_connections(self):
        """A leaked SQLite handle keeps cves.db locked (and the CI cache step copies that file)."""
        import gc, warnings
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(cve_watch, "DB_PATH", Path(tmp) / "c.db"):
            db = cve_watch.open_db()
            cve_watch.save(db, [{"id": "CVE-2026-0003", "published": dt.date.today().isoformat(), "status": "Analyzed", "description": "A flaw."}])
            db.close()
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always", ResourceWarning)
                cve_watch.cached_cves(7)
                cve_watch.cached_extras()
                build.trends([], {}, db_path=cve_watch.DB_PATH)
                gc.collect()
            self.assertEqual([str(w.message) for w in caught if issubclass(w.category, ResourceWarning)], [])


class FictionalDomains(unittest.TestCase):
    """Made-up organisations must live on reserved names (RFC 2606/6761: .example, example.com/net/org).
    Five 'fictional' company domains once turned out to be registered to real owners, and the attacker
    look-alikes beside them were free for anyone to register and catch a learner who typed one in."""
    RESERVED = re.compile(r"(?:^|\.)(?:example|test|invalid|example\.(?:com|net|org))$")
    # Real services a scenario names on purpose, and a public-sector name nobody can register.
    REAL = {"gmail.com", "riverton.gov.uk", "www.riverton.gov.uk"}

    def ok(self, host):
        host = host.lower().rstrip(".")
        return bool(self.RESERVED.search(host)) or host in self.REAL or host.endswith((".outlook.com", ".google.com"))

    def test_phishing_game_senders_and_links_use_reserved_domains(self):
        from urllib.parse import urlsplit
        for mail in content("phish.json"):
            self.assertTrue(self.ok(mail["fromAddr"].split("@")[1]), mail["fromAddr"])
            for href in re.findall(r'"href": "([^"]+)"', json.dumps(mail)):
                self.assertTrue(self.ok(urlsplit(href).hostname or ""), href)

    def test_email_addresses_in_scenarios_use_reserved_domains(self):
        skip = {"site.json", "explainers.json", "verification_log.json", "careers.json"}
        for f in sorted(CONTENT.rglob("*.json")):
            if f.name in skip:
                continue
            for addr in set(re.findall(r"[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})", f.read_text())):
                self.assertTrue(self.ok(addr), f"{f.relative_to(ROOT)} uses the address domain {addr}")


class SafetyNotes(unittest.TestCase):
    """The "Is this safe?" notes (content/safety.json, safeNote in 02-glossary). Every key a lab or lesson names must
    exist, every terminal lab says it's a simulator with "Show me how" steps for its kind, the copy stays short, and
    the claims the notes make about the content stay true."""
    NOTES = json.loads((CONTENT / "safety.json").read_text())
    TERMINALS = {"terminal", "cmd", "nettools", "vlan", "perms"}

    def test_notes_are_complete_and_short(self):
        for key, n in self.NOTES.items():
            if key.startswith("_"):
                continue
            self.assertIn(n.get("tone"), {"good", "warn"}, key)
            self.assertLessEqual(len(n["text"].split()), 32, f"{key}: keep the line to about 30 words")
            for part in [n["title"], n["text"], *(n.get("more") or {}).get("items", []), *sum((n.get("how") or {}).values(), [])]:
                self.assertNotIn("\u2014", part, f"{key}: no em dashes")
            if n.get("more"):
                self.assertTrue(n["more"]["summary"] and n["more"]["items"], key)

    def test_every_named_note_exists(self):
        lessons = content("lessons.json")
        lessons = lessons["lessons"] if isinstance(lessons, dict) else lessons
        for item in [*content("labs.json"), *lessons]:
            for key in ([item["safety"]] if isinstance(item.get("safety"), str) else item.get("safety", [])):
                self.assertIn(key, self.NOTES, f"{item['id']} names the note {key}")

    def test_terminal_labs_say_they_are_simulators_with_steps(self):
        for lab in content("labs.json"):
            if lab.get("kind") in self.TERMINALS:
                keys = [lab["safety"]] if isinstance(lab.get("safety"), str) else lab.get("safety", [])
                self.assertIn("sim", keys, f"{lab['id']} has a command line: say it's a simulator")
                self.assertTrue(self.NOTES["sim"]["how"].get(lab["kind"]), f"no Show me how steps for {lab['kind']}")

    # Labs that show how an attack is done (7 Dec): each carries an amber note that doing it for real needs permission.
    ATTACK_LABS = {"lock-the-switch", "sqli-shop", "sqli-log", "xss-review", "idor-log", "signin-spray", "prompt-injection", "typosquat-pr",
                   "talk-to-the-api", "physical-test", "syn-flood", "man-in-the-middle", "recon-basics", "nmap-read",
                   "validate-findings", "recon-script", "automation-script", "factory-scan", "what-did-we-leak"}

    def test_attack_labs_say_doing_it_for_real_needs_permission(self):
        labs = {l["id"]: l for l in content("labs.json")}
        for lab_id in self.ATTACK_LABS:
            keys = [labs[lab_id]["safety"]] if isinstance(labs[lab_id].get("safety"), str) else labs[lab_id].get("safety", [])
            self.assertTrue(any(self.NOTES[k]["tone"] == "warn" for k in keys), f"{lab_id}: say doing it for real needs permission")

    def test_agency_public_addresses_are_documentation_ranges(self):
        """Backs the note "the public IP addresses come from ranges kept for examples"."""
        import ipaddress
        doc = [ipaddress.ip_network(n) for n in ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24")]
        for f in sorted((CONTENT / "agency").glob("*.json")):
            # Version numbers (Chrome/129.0.0.0) look like addresses; skip anything straight after a slash or letter.
            for ip in re.findall(r"(?<![\w./])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])", f.read_text()):
                try:
                    a = ipaddress.ip_address(ip)
                except ValueError:
                    continue
                self.assertTrue(a.is_private or a.is_loopback or a.is_unspecified or any(a in n for n in doc), f"{f.name}: {ip}")


class LazyBodies(unittest.TestCase):
    """The page carries only what lists, cards and counts need; each heavy body is a separate file fetched on open
    (build.split_bodies, loadFull / loadQuestions in 01-core). Nothing may be lost in the split."""
    def test_split_keeps_every_body_and_only_light_fields_in_the_page(self):
        labs, missions = content("labs.json"), [json.loads(f.read_text()) for f in sorted((CONTENT / "missions").glob("*.json"))]
        agency = [json.loads(f.read_text()) for f in sorted((CONTENT / "agency").glob("*.json"))]
        certs = build.load_certs()
        light, files = build.split_bodies({"labs": labs, "missions": missions, "agency": agency, "certs": certs, "other": 1})
        self.assertEqual(light["other"], 1)
        for kind, items in (("labs", labs), ("missions", missions), ("agency", agency)):
            for item, slim in zip(items, light[kind]):
                self.assertEqual(files[f"{kind}/{item['id']}.json"], item, "the whole body is written")
                self.assertEqual(slim["_lazy"], 1)
                self.assertLessEqual(set(slim) - {"_lazy", "modes"}, build.LIGHT[kind], item["id"])
        self.assertNotIn("steps", light["labs"][0]); self.assertNotIn("alerts", light["agency"][0])
        for c, slim in zip(certs, light["certs"]):
            shared = {q["id"] for b in certs for q in b["questions"] if b["id"] == (c.get("version") or {}).get("of") != c["id"]}
            self.assertEqual(files[f"questions/{c['id']}.json"], [q for q in c["questions"] if q["id"] not in shared])
            self.assertEqual([q["id"] for q in slim["questions"]], [q["id"] for q in c["questions"]])
            for q, s in zip(c["questions"], slim["questions"]):
                self.assertEqual(s, {"id": q["id"], "objective": q["objective"], "single": sum(o["correct"] for o in q["options"]) == 1})
        lessons, glossary, cmap = content("lessons.json"), content("glossary.json"), content("concept-map.json")
        light2, files2 = build.split_bodies({"labs": [], "missions": [], "agency": [], "certs": certs, "lessons": lessons, "glossary": glossary, "conceptMap": cmap})
        for l, slim in zip(lessons, light2["lessons"]):
            self.assertEqual(files2[f"lessons/{l['id']}.json"], l); self.assertNotIn("what", slim); self.assertTrue(slim["hook"])
        for g, slim in zip(glossary, light2["glossary"]):
            self.assertEqual({**slim, **files2["late.json"]["glossary"][g["id"]]}, g)
        self.assertEqual(files2["late.json"]["conceptMap"], cmap); self.assertNotIn("conceptMap", light2)
        for q in {q["id"]: q for c in certs for q in c["pbqs"]}.values():
            self.assertEqual({k: v for k, v in files2[f"pbqs/{q['id']}.json"].items() if k != "objectives"}, {k: v for k, v in q.items() if k != "objectives"})
        # Fields the page reads before a body loads must be in the light copies.
        for m in light["missions"]:
            self.assertTrue(all("label" in v and "xp" in v for v in m["modes"].values()), m["id"])



def tool_only_labs():
    """Labs that live only on a tool path (Linux, Python, Windows) or are named as that path's drill: practice with a tool,
    not an exam objective. Shared by the exam-mapping and practice-page tests so they agree."""
    paths = json.loads((ROOT / "content" / "paths.json").read_text())
    paths = paths["paths"] if isinstance(paths, dict) else paths
    on_tool = {s["id"] for p in paths if p.get("tool") for s in p.get("steps", []) if s.get("type") == "lab"}
    drills = {p["drill"] for p in paths if p.get("drill")}
    on_job = {s["id"] for p in paths if not p.get("tool") for s in p.get("steps", []) if s.get("type") == "lab"}
    return (on_tool - on_job) | drills


class PracticePages(unittest.TestCase):
    """Static pages for every lab, mission, shift and PBQ (build.practice_items/practice_page), so search engines and
    shared links find the hands-on work, not just lessons. They list the questions, never the answers."""
    def setUp(self):
        self.full = {"labs": content("labs.json"), "missions": [json.loads(f.read_text()) for f in sorted((CONTENT / "missions").glob("*.json"))],
                     "agency": [json.loads(f.read_text()) for f in sorted((CONTENT / "agency").glob("*.json"))], "certs": build.load_certs()}
        self.items = build.practice_items(self.full, self.full["certs"])

    def test_one_page_per_activity_with_unique_ids_and_real_routes(self):
        n = len(self.full["labs"]) + len(self.full["missions"]) + len(self.full["agency"]) + len({q["id"] for c in self.full["certs"] for q in c.get("pbqs", [])})
        self.assertEqual(len(self.items), n)
        self.assertEqual(len({i["id"] for i in self.items}), n, "page file names are unique")
        tools = tool_only_labs()
        for i in self.items:
            self.assertTrue(i["title"] and i["lead"], i["id"])
            if i["id"] not in tools:  # practice with a tool, not an exam objective (as in test_everything_counts_towards_an_exam)
                self.assertTrue(i["objectives"], f"{i['id']} names the exam objectives it practises")

    def test_pages_escape_content_and_leave_answers_out(self):
        fonts, css = build.page_css(build.assemble_template())
        lab = next(i for i in self.items if i["id"] == "sqli-log")
        page = build.practice_page(dict(lab, title="<script>x</script>"), fonts, css, {"url": "https://example.com/"})
        self.assertNotIn("<script>x</script>", page)
        src = next(l for l in self.full["labs"] if l["id"] == "sqli-log")
        for st in src["steps"]:
            self.assertNotIn(html.escape(st["explain"]), page, "explanations (the answers) stay in the app")

    def test_static_pages_share_one_stylesheet(self):
        """The stylesheet is written once (site.<hash>.css) and linked, not copied into each of the ~130 static pages."""
        template = build.assemble_template()
        name, text, links = build.shared_css(template)
        self.assertRegex(name, r"^site\.[0-9a-f]{10}\.css$")
        self.assertEqual(text, build.page_css(template)[1])
        self.assertIn(f'href="../{name}"', links)
        lab = next(i for i in self.items if i["id"] == "sqli-log")
        page = build.with_csp(build.practice_page(lab, links, "", {"url": "https://example.com/"}))
        self.assertIn(f'<link rel="stylesheet" href="../{name}">', page)
        self.assertLess(len(page), 20_000, "no inline copy of the stylesheet")

    def test_app_page_links_the_stylesheet_and_the_worker_stores_it(self):
        """5 Dec audit A3: the app page links site.<hash>.css (cached between visits) instead of inlining 500 KB, and
        the service worker lists that file in CORE so the page keeps its styles offline after one visit."""
        template = build.assemble_template()
        name, text, _ = build.shared_css(template)
        page = build.link_css(template, name, text)
        self.assertIn(f'<link rel="stylesheet" href="{name}">', page)
        self.assertNotIn(text[:2000], page)
        page, files = build.link_app(page)
        self.assertEqual([n.split(".")[0] for n in files], ["data", "app"], "the data runs before the app that reads it")
        sw = build.sw_with_files((ROOT / "static" / "sw.js").read_text(), [name, *files], ["data/full/late.json"])
        for f in (name, *files):
            self.assertRegex(sw, r'const CORE = \[[^\]]*"' + re.escape(f) + r'"')
        self.assertIn('const LATER = ["data/full/late.json"];', sw)
        self.assertIn("style-src 'self'", build.csp_meta(page), "the page's policy allows the linked stylesheet")

    def test_first_screen_does_not_wait_for_the_app(self):
        """24 Dec: on a slow phone the headline took 4 s, because it was drawn by a 343 KB script. Now the page is small, the
        header and hero are in it with their own styles, and the full stylesheet and app come after. These limits stop it
        creeping back: raise one only for something a first visit really needs."""
        import gzip
        template = build.assemble_template(notes=False)
        name, text, _ = build.shared_css(template)
        page, files = build.link_app(build.link_css(template, name, text))
        gz = lambda s: len(gzip.compress(s.encode()))
        self.assertLess(gz(page), 12_000, "the page itself")
        self.assertLess(page.index('class="hh-title"'), page.index(f'href="{name}"'), "the hero comes before the full stylesheet")
        self.assertLess(page.index(f'href="{name}"'), page.index('<script src="data.'), "scripts wait for the styles")
        first = re.search(r"<style>(.*?)</style>", page, re.S).group(1)
        for sel in (".masthead", ".hh-title", ".hm-glass", ".btn.brand", ":root"):
            self.assertIn(sel, first, "a first-screen rule")
        self.assertNotIn(".vl-table", first)
        load = lambda f: content(f)
        light, _ = build.split_bodies({"labs": load("labs.json"), "missions": [], "agency": [], "lessons": load("lessons.json"),
                                       "certs": build.load_certs(), "glossary": load("glossary.json"), "conceptMap": load("concept-map.json")})
        self.assertLess(gz(build.embed_json(light)), 75_000, "labs, lessons, exams and glossary as lists need them")

    def test_hero_in_the_page_matches_the_one_the_app_draws(self):
        """The home hero is in site_template.html (so it shows at once) and in 04-home.js (which redraws it)."""
        squash = lambda s: re.sub(r"\s+", " ", re.sub(r">\s+", ">", s)).strip()
        home = (ROOT / "src/app/04-home.js").read_text()
        drawn = re.search(r"const screenHero = `(.*?)`;", home, re.S).group(1)
        start = re.search(r": '(<a class=\"btn brand lg\".*?</a>)'\}(<a class=\"btn ghost lg\".*?</a>)</div>`", home)
        drawn = drawn.replace("${cta}", f'<div class="hh-cta">{start.group(1)}{start.group(2)}</div>')
        page = (ROOT / "site_template.html").read_text()
        boot = re.search(r'id="boot-hero">(.*?</section>)', page, re.S).group(1)
        self.assertEqual(squash(boot), squash(drawn))

    def test_sitemap_lists_the_practice_pages(self):
        smap = ET.fromstring(build.sitemap(content("lessons.json"), {"url": "https://example.com/"}, self.items))
        self.assertEqual(len(smap), len(content("lessons.json")) + 3 + len(self.items))


class FramesAndPackets(unittest.TestCase):
    """A frame goes to the next device on its path (a switch doesn't count, it forwards by MAC); only the IP packet
    inside carries the far address. The DNS mission once sent a query for 10.0.0.9 in a frame addressed to the web
    server's MAC, and the networking lesson showed a packet addressed to the router (18 Nov audit)."""
    def test_mission_frames_go_to_the_next_device(self):
        checked = 0
        for f in sorted((CONTENT / "missions").glob("*.json")):
            m = json.loads(f.read_text()); sc = m.get("scenario", m); devs = sc.get("devices") or {}
            for mid, msg in (sc.get("messages") or {}).items():
                eth = next((L["line"] for L in (msg.get("wireshark") or {}).get("layers", []) if L["line"].startswith("Ethernet II")), None)
                if not eth:
                    continue
                src, dst = re.search(r"Src: ([0-9a-f:]{17}), Dst: (?:Broadcast \()?([0-9a-f:]{17})", eth).groups()
                path = msg.get("path") or [msg["from"], msg["to"]]
                nxt = next((p for p in path[1:] if devs.get(p, {}).get("kind") != "switch"), None)
                self.assertEqual(src, devs[path[0]]["mac"], f"{f.name} {mid}: the frame comes from the sender's MAC")
                if dst != "ff:ff:ff:ff:ff:ff":
                    self.assertEqual(dst, devs[nxt]["mac"], f"{f.name} {mid}: the frame goes to {nxt}, the next device on the path")
                checked += 1
        self.assertGreaterEqual(checked, 9)


class Markup(unittest.TestCase):
    def test_glossary_related_buttons_have_their_own_attribute(self):
        """Lessons' "Re-read" buttons use data-see. The glossary popup's "Related" buttons once shared that name, so its
        page-wide click handler caught every Re-read press and threw looking up a term called "what" (18 Nov audit)."""
        js = (ROOT / "src" / "app" / "02-glossary.js").read_text()
        self.assertNotIn("[data-see]", js)
        self.assertIn("data-gsee", js)

    def test_glossary_terms_are_never_put_inside_buttons(self):
        """A glossary term is itself a button. Inside another button it can't be reached by keyboard, a tap
        on it also presses the outer button, and screen readers announce it wrongly (axe: nested-interactive)."""
        nested = re.compile(r"<button\b[^>]*>\s*\$\{\s*(?:gl|gloss)\(")
        for f in sorted([*(ROOT / "src" / "app").glob("*.js"), *(ROOT / "static" / "js").rglob("*.js")]):
            for n, line in enumerate(f.read_text().splitlines(), 1):
                self.assertIsNone(nested.search(line), f"{f.relative_to(ROOT)}:{n} puts glossary markup inside a button")


class Contrast(unittest.TestCase):
    def test_osi_layer_labels_are_readable_in_light_theme(self):
        """Each layer's header label is its own colour darkened, on a tint of that colour. Three of the seven
        (green, teal, amber) once fell under WCAG AA 4.5:1 in light theme, only after stepping into the lab."""
        css = (ROOT / "src" / "site.css").read_text()
        pct = int(re.search(r'\[data-theme="light"\] \.pdu-h b[^{]*\{ color: color-mix\(in srgb, var\(--c\) (\d+)%, #000\)', css).group(1)) / 100
        tint = int(re.search(r"\.pdu-h, \.pdu-data \{[^}]*color-mix\(in srgb, var\(--c\) (\d+)%, var\(--bg\)\)", css).group(1)) / 100
        bg = re.search(r':root\[data-theme="light"\][^{]*\{[^}]*--bg:\s*(#[0-9a-fA-F]{6})', css).group(1)
        osi = next(l for l in content("labs.json") if l["id"] == "osi-model")
        colours = sorted(set(re.findall(r"#[0-9a-fA-F]{6}", json.dumps(osi))))
        self.assertGreaterEqual(len(colours), 7)
        rgb = lambda c: [int(c[i:i + 2], 16) for i in (1, 3, 5)]
        mix = lambda a, b, p: [a[i] * p + b[i] * (1 - p) for i in range(3)]
        chan = lambda v: v / 255 / 12.92 if v / 255 <= 0.03928 else ((v / 255 + 0.055) / 1.055) ** 2.4
        lum = lambda c: 0.2126 * chan(c[0]) + 0.7152 * chan(c[1]) + 0.0722 * chan(c[2])
        for c in colours:
            text, back = lum(mix(rgb(c), [0, 0, 0], pct)), lum(mix(rgb(c), rgb(bg), tint))
            ratio = (max(text, back) + 0.05) / (min(text, back) + 0.05)
            self.assertGreaterEqual(ratio, 4.5, f"{c} label is {ratio:.2f}:1 on its tint")


class CardPictures(unittest.TestCase):
    """Every card has its own picture (done 12 November 2026; the owner asked for no duplicates). A new card must get
    its own file too, not a copy of another card's: docs/card-shot-list.md and docs/image-style.md say how."""

    def test_no_two_cards_share_a_picture(self):
        import collections, hashlib
        by_hash = collections.defaultdict(list)
        for f in sorted((ROOT / "static" / "img" / "cards").glob("*.webp")):
            by_hash[hashlib.md5(f.read_bytes()).hexdigest()].append(f.stem)
        shared = [g for g in by_hash.values() if len(g) > 1]
        self.assertEqual(shared, [], "these cards share one picture")


class MailAppColours(unittest.TestCase):
    """The mail app is white in both themes, so nothing inside it may depend on the page theme."""

    def test_mail_app_carries_light_theme_colours(self):
        css = (ROOT / "src" / "site.css").read_text()
        light = dict(re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", re.search(r':root\[data-theme="light"\] \{(.*?)\n\}', css, re.S).group(1)))
        scoped = dict(re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", re.search(r"\n\.em-app \{\n(.*?)\n\}", css, re.S).group(1)))
        for token in ("--ink", "--muted", "--line", "--brand", "--sun", "--good", "--bad", "--surface", "--surface-2"):
            self.assertEqual(scoped.get(token), light[token], f"{token} inside the mail app must match the light theme")

    def test_sender_avatar_initial_is_readable_for_every_colour(self):
        import colorsys
        css = (ROOT / "src" / "site.css").read_text()
        sat, light = (int(x) / 100 for x in re.search(r"\.em-av \{[^}]*hsl\(var\(--em-h\) (\d+)% (\d+)%\)", css).groups())
        chan = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        for hue in range(360):
            r, g, b = colorsys.hls_to_rgb(hue / 360, light, sat)
            ratio = 1.05 / (0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b) + 0.05)
            self.assertGreaterEqual(ratio, 4.5, f"white initial on hue {hue} is {ratio:.2f}:1")


class SecurityControls(unittest.TestCase):
    """Guards for the site's and pipeline's security controls, so they can't quietly regress."""

    def test_workflow_actions_pinned_and_permissions_scoped(self):
        import re
        wf = (ROOT / ".github" / "workflows" / "daily.yml").read_text()
        uses = re.findall(r"uses:\s*(\S+)", wf)
        self.assertTrue(uses)
        for u in uses:
            self.assertRegex(u, r"@[0-9a-f]{40}$", f"pin {u} to a full commit SHA")
        self.assertIn("permissions: {}", wf, "no workflow-wide permissions")
        build = wf.split("  deploy:")[0]
        self.assertNotIn("pages: write", build, "only the deploy job may publish")
        self.assertNotIn("id-token: write", build)
        self.assertIn("persist-credentials: false", build)

    def test_article_fetch_is_https_only_and_capped(self):
        """urllib also opens file:// and ftp://; the fact-check fetch must never read a local file."""
        from unittest.mock import patch
        with tempfile.NamedTemporaryFile("w", suffix=".html") as f:
            f.write("<p>" + "secret local text " * 100 + "</p>"); f.flush()
            with patch("urllib.request.urlopen") as opened:
                for url in (Path(f.name).as_uri(), "ftp://example.com/a", "http://example.com/a", "", None):
                    self.assertIsNone(explain.article_text(url))
            opened.assert_not_called()

        class Reply:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self, n=-1):
                self.asked = n
                return ("<p>" + "A long enough paragraph of article text. " * 30 + "</p>").encode()
        reply = Reply()
        with patch("urllib.request.urlopen", return_value=reply):
            self.assertIn("article text", explain.article_text("https://example.com/story"))
        self.assertEqual(reply.asked, explain.MAX_ARTICLE_BYTES)

    def test_feed_reply_size_is_capped(self):
        import io
        self.assertEqual(news.read_capped(io.BytesIO(b"abc"), 3), b"abc")
        with self.assertRaises(ValueError):
            news.read_capped(io.BytesIO(b"abcd"), 3)
        from unittest.mock import patch

        class Big(io.BytesIO):
            def __enter__(self): return self
            def __exit__(self, *a): return False
        with patch("urllib.request.urlopen", return_value=Big(b"x" * 64)), patch.object(news, "MAX_FEED_BYTES", 8), \
             patch("sys.stderr"):
            self.assertEqual(news.fetch_feed({"name": "Big", "url": "https://example.com/feed"}), [])

    def test_all_workflows_discover_node_tests_and_preview_audit_branches(self):
        """New Node tests must be picked up automatically, including on dedicated audit branches."""
        workflows = ROOT / ".github" / "workflows"
        # The public production repository has daily.yml only; the preview workflow exists in the dev repository.
        preview_file = workflows / "draft-preview.yml"
        for name in ("daily.yml", "draft-preview.yml"):
            if not (workflows / name).exists():
                continue
            text = (workflows / name).read_text()
            self.assertIn("node --test tests/*.test.mjs", text, f"{name} must discover every Node test")
            self.assertNotRegex(text, r"node --test tests/[^\n]*\.test\.mjs tests/", f"{name} must not maintain a hand-written test list")
        if preview_file.exists():
            self.assertIn('"audit/**"', preview_file.read_text(), "dedicated audit branches must run the preview checks")

    def test_csp_allows_exactly_the_pages_inline_scripts(self):
        import base64, hashlib, re
        page = '<meta charset="utf-8">\n<script>alert(1)</script><p>hi</p><script>\nlet x = 2;\n</script>'
        meta = build.csp_meta(page)
        for body in ("alert(1)", "\nlet x = 2;\n"):
            digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
            self.assertIn(f"'sha256-{digest}'", meta)
        self.assertNotIn("googleapis", meta, "fonts are served from this site, not a third party")
        self.assertIn("font-src 'self'", meta)
        self.assertNotIn("'unsafe-inline'", re.search(r"script-src([^;]*)", meta).group(1), "scripts never allowed inline wholesale")
        self.assertIn("object-src 'none'", meta)
        static = build.with_csp('<meta charset="utf-8">\n<p>lesson</p>')
        self.assertIn("default-src 'none'", static)
        with self.assertRaises(AssertionError):
            build.with_csp('<meta charset="utf-8">\n<script>x</script>')

    def test_feed_links_other_than_https_are_dropped(self):
        import datetime as dt
        import news
        now = dt.datetime.now(dt.timezone.utc)
        fake = [{"title": f"Ransomware story {i}", "link": link, "date": now, "summary": "", "source": "Test"}
                for i, link in enumerate(["javascript:alert(document.cookie)", "http://plain.example/a", "data:text/html,x", "https://ok.example/story"])]
        real_fetch, real_feeds = news.fetch_feed, news.FEEDS
        news.fetch_feed, news.FEEDS = (lambda feed: fake), [{"name": "Test", "url": "https://test"}]
        try:
            stories = news.collect_news(days=7)
        finally:
            news.fetch_feed, news.FEEDS = real_fetch, real_feeds
        self.assertEqual([s["link"] for s in stories], ["https://ok.example/story"])


class QuizFairness(unittest.TestCase):
    def test_answer_position_is_shuffled_everywhere(self):
        """Most authored answers are option 2, so every quiz must mix its options before showing them."""
        page = build.assemble_template()
        for use in ("mixOptions(pool[", "map(q => mixOptions(q))", "quizBlock(mixOptions(q)", "mixLabSteps(LAB[id])"):  # the daily question picks from a pool, then mixes; evidence labs mix too (answers were B 86% of the time)
            self.assertIn(use, page)


class SecurityTxt(unittest.TestCase):
    """A cyber security site publishes how to report a security problem (RFC 9116), and it never expires on a live site."""

    def test_security_txt(self):
        import datetime as dt
        site = {"url": "https://example.org/", "feedback": "#feedback"}
        txt = build.security_txt(site, today=dt.date(2026, 11, 16))
        self.assertIn("Contact: https://example.org/#feedback\n", txt)
        self.assertIn("Expires: 2027-11-16T00:00:00.000Z\n", txt)
        self.assertIn("Canonical: https://example.org/.well-known/security.txt\n", txt)
        self.assertNotIn("@", txt, "no email address published")
        real = json.loads((ROOT / "content" / "site.json").read_text())
        self.assertRegex(build.security_txt(real), r"Contact: https://")


class FeedbackForm(unittest.TestCase):
    def test_feedback_link_is_wired(self):
        """Feedback is either a public GitHub issue form, or the on-site form (#feedback) that posts to a
        form-to-email relay. Whichever is set must actually work: a real issue template, or a form with a
        submit endpoint, the form markup and a honeypot against bots."""
        import re
        site = content("site.json")
        url = site["feedback"]
        if url.startswith("#"):
            self.assertEqual(url, "#feedback")
            post = site.get("feedbackPost", "")
            self.assertTrue(post.startswith("https://"), "the on-site form needs an https submit endpoint")
            page = build.assemble_template()
            self.assertIn("VIEWS.feedback", page)
            self.assertIn('id="fb-form"', page)
            self.assertIn('name="_gotcha"', page, "the form needs Formspree's honeypot against spam bots")
            self.assertNotIn("@", post, "the endpoint must not contain an email address: it ships in the public page")
            self.assertRegex(post, r"^https://formspree\.io/f/[A-Za-z0-9]+$", "feedback posts to a Formspree form ID")
            # The Python workshop fetches Pyodide from one pinned jsDelivr folder (5 Dec), the one other source allowed.
            self.assertIn(f"connect-src 'self' {build.PYODIDE_SRC} {build.feedback_origin()};", build.csp_meta("<p></p>"),
                          "the security policy must allow exactly the pinned Pyodide folder and the feedback relay's origin")
            self.assertEqual(build.feedback_origin(), "https://formspree.io")
            self.assertIn("DATA.site.feedbackPost", page, "the form must post to the configured endpoint")
            self.assertIn("AbortSignal.timeout(", page, "a stalled relay must not leave the form stuck on Sending")
            for field in re.findall(r'<textarea id="fb-[^>]*>|<input id="fb-email"[^>]*>', page):
                self.assertIn("maxlength=", field, "free-text feedback fields need a length limit")
            self.assertEqual(len(re.findall(r'<textarea id="fb-', page)), 2)
        else:
            self.assertTrue(url.startswith("https://github.com/SamJ-01/patch-notes/issues/new?template="))
            form = ROOT / ".github" / "ISSUE_TEMPLATE" / re.search(r"template=([\w.-]+)", url).group(1)
            self.assertTrue(form.exists(), form.name)
            self.assertIn("public", form.read_text(), "the form must warn that issues are public")


class ThirdPartyCode(unittest.TestCase):
    """A security site shouldn't run code it hasn't pinned (review H4, 5 Dec). The code editor is served from this
    site; the Python engine is the only third-party code, allowed by its versioned folder only, its loader checked
    by an integrity hash."""

    def test_only_the_pinned_python_engine_comes_from_elsewhere(self):
        import re
        policy = build.csp_meta("<script>x</script>")
        self.assertRegex(build.PYODIDE_SRC, r"^https://cdn\.jsdelivr\.net/pyodide/v\d+\.\d+\.\d+/full/$")
        for part in ("script-src", "connect-src"):
            sources = re.search(part + r" ([^;]*);", policy).group(1).split()
            outside = [s for s in sources if s.startswith("https://") and s != build.PYODIDE_SRC]
            if part == "connect-src":
                outside.remove(build.feedback_origin())
            self.assertEqual(outside, [], f"{part} must not allow a whole third-party host")
        self.assertNotIn("jsdelivr", build.FONT_SOURCES, "styles come from this site only")
        page = build.assemble_template()
        hosts = set(re.findall(r"https://cdn\.[a-z.]+/[^\"'` ]*", page))
        self.assertEqual({h for h in hosts if not h.startswith(build.PYODIDE_SRC)}, set(),
                         "load third-party files from static/vendor instead")
        self.assertIn(f'const PYODIDE="{build.PYODIDE_SRC}"', page, "08-python.js and build.py must name the same folder")
        self.assertRegex(page, r'PYODIDE_SRI="sha384-[A-Za-z0-9+/]{64}"')
        self.assertIn("s.integrity=PYODIDE_SRI", page)
        vendor = ROOT / "static" / "vendor" / "codemirror-5.65.16"
        for f in ("lib/codemirror.min.js", "lib/codemirror.min.css", "theme/material-darker.min.css",
                  "mode/python/python.min.js", "addon/edit/matchbrackets.min.js", "addon/edit/closebrackets.min.js", "LICENSE"):
            self.assertTrue((vendor / f).exists(), f)
            if f != "LICENSE":
                self.assertIn(f, page, "every vendored file is one the workshop loads")


class KeptApart(unittest.TestCase):
    """Private preview addresses must never reach the public repository (5 Dec audit, A1). Every tracked file that
    publish.py copies to production is checked for a workers.dev or pages.dev address."""

    def test_no_preview_address_in_a_published_file(self):
        import fnmatch
        import importlib.util
        import re
        import subprocess
        spec = importlib.util.spec_from_file_location("publish", ROOT / "scripts" / "publish.py")
        publish = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(publish)
        try:
            files = subprocess.run(["git", "ls-files"], cwd=ROOT, text=True, capture_output=True, check=True).stdout.split()
        except (OSError, subprocess.CalledProcessError):
            self.skipTest("not a git checkout")
        address = re.compile(r"[a-z0-9-]+\.(?:workers|pages)\.dev", re.I)
        leaks = []
        for f in files:
            if any(fnmatch.fnmatch(f, k) for k in publish.KEEP_APART):
                continue
            path = ROOT / f
            if not path.is_file() or path.suffix in {".webp", ".png", ".jpg", ".mp3", ".woff2", ".ico", ".db"}:
                continue
            try:
                text = path.read_text()
            except UnicodeDecodeError:
                continue
            if address.search(text):
                leaks.append(f)
        self.assertEqual(leaks, [], "move the address out, or add the file to KEEP_APART in scripts/publish.py")


class PageAssembly(unittest.TestCase):
    def test_template_assembles_whole(self):
        """site_template.html holds the HTML; build.py pastes in src/site.css and src/app/*.js. Nothing may be lost."""
        page = build.assemble_template()
        for mark in ("/*__CSS__*/", "/*__APP__*/"):
            self.assertNotIn(mark, page)
        self.assertIn("const DATA = /*__DATA__*/null;", page, "01-core.js must come first: everything else uses DATA")
        self.assertIn("function route()", page)
        self.assertTrue(page.rstrip().endswith("</script>"), "the app script closes the page, as before the split")


class DeviceLibrary(unittest.TestCase):
    def test_inlined_device_library_is_self_contained(self):
        """build.py pastes static/js/hw.js into the page with "export" removed, so it must not import anything."""
        src = (ROOT / "static" / "js" / "hw.js").read_text()
        self.assertNotRegex(src, r"^\s*import ", "hw.js is inlined into the page and can't import")
        self.assertIn("/*__HW__*/", build.assemble_template())

    def test_inlined_email_component_is_self_contained(self):
        """static/js/mail.js is inlined the same way, and keeps everything inside MAIL so it can't clash with page names."""
        src = (ROOT / "static" / "js" / "mail.js").read_text()
        self.assertNotRegex(src, r"^\s*import ", "mail.js is inlined into the page and can't import")
        self.assertEqual(re.findall(r"^export (?:const|function|let) (\w+)", src, re.M), ["MAIL"], "one global: MAIL")
        self.assertIn("/*__MAIL__*/", build.assemble_template())


class ContentIntegrity(unittest.TestCase):
    """Catch broken cross-references before they reach the live site."""

    @classmethod
    def setUpClass(cls):
        cls.lessons = {l["id"]: l for l in content("lessons.json")}
        cls.labs = {l["id"]: l for l in content("labs.json")}
        cls.glossary = content("glossary.json")

    def test_lessons_complete(self):
        for l in self.lessons.values():
            self.assertGreaterEqual(len(l["checks"]), 3, f"{l['id']}: each lesson needs at least 3 check questions")
            for c in l["checks"]:
                self.assertTrue(c["q"] and c["why"], l["id"])
                self.assertEqual(len(set(c["options"])), len(c["options"]), f"{l['id']}: duplicate options")
                self.assertTrue(0 <= c["answer"] < len(c["options"]), l["id"])
                self.assertIn(c.get("see"), {"what", "example", "defend", "diagram", "concept", "xpl"}, l["id"])
                if c["see"] == "diagram":
                    self.assertIn("diagram", l, f"{l['id']}: a question points to a diagram the lesson doesn't have")
                if c["see"] == "xpl":
                    self.assertIn("explainer", l, f"{l['id']}: a question points to a picture the lesson doesn't have")
                if c["see"] == "concept":
                    self.assertIn("concept", l, f"{l['id']}: a question points to a concept visual the lesson doesn't have")
            if "tip" in l:
                self.assertTrue(isinstance(l["tip"], str) and 20 <= len(l["tip"]) <= 320, f"{l['id']}: tip should be a short string")
            self.assertTrue(l["practice"]["url"].startswith(("https://", "http://", "#")), l["id"])
            src = l["example"].get("source")
            if src:
                self.assertTrue(src["url"].startswith("https://"), l["id"])

    def test_lesson_diagrams_use_real_devices(self):
        import re
        kinds = set(re.findall(r"^  (\w+): `", (ROOT / "static" / "js" / "hw.js").read_text(), re.M))
        with_diagram = [l for l in self.lessons.values() if "diagram" in l]
        self.assertGreaterEqual(len(with_diagram), 5)  # ransomware moved to its own explainer (17 Nov)
        for l in with_diagram:
            d = l["diagram"]; ids = {n["id"] for n in d["nodes"]}
            self.assertTrue(2 <= len(d["nodes"]) <= 5, l["id"])
            for n in d["nodes"]:
                self.assertIn(n["kind"], kinds, f"{l['id']}: no device drawing for {n['kind']}")
            for st in d["steps"]:
                self.assertTrue({st["from"], st["to"]} <= ids and st["from"] != st["to"], l["id"])
                self.assertTrue(st["msg"] and st["text"], l["id"])

    def test_lesson_concepts_are_valid(self):
        import re
        icons = set(re.findall(r"^  (\w+):", (ROOT / "static" / "js" / "concept.js").read_text(), re.M))
        with_concept = [l for l in self.lessons.values() if "concept" in l]
        self.assertGreaterEqual(len(with_concept), 12)
        for l in with_concept:
            self.assertNotIn("diagram", l, f"{l['id']}: a lesson should have a flow diagram or a concept visual, not both")
            c = l["concept"]
            self.assertIn(c["type"], {"triad", "cycle", "cards", "matrix", "scene"}, l["id"])
            self.assertTrue(c.get("title"), f"{l['id']}: concept needs a title")
            items = c["items"]
            if c["type"] == "triad":
                self.assertEqual(len(items), 3, f"{l['id']}: a triad needs exactly 3 items")
            elif c["type"] == "cycle":
                self.assertTrue(3 <= len(items) <= 7, f"{l['id']}: a cycle needs 3-7 items")
            else:
                self.assertTrue(2 <= len(items) <= 8, f"{l['id']}: cards need 2-8 items")
            for it in items:
                self.assertTrue(it.get("label"), f"{l['id']}: every item needs a label")
                if it.get("icon"):
                    self.assertIn(it["icon"], icons, f"{l['id']}: no icon '{it['icon']}' in concept.js")
                if c["type"] in ("triad", "cards", "matrix", "scene"):
                    self.assertTrue(it.get("text"), f"{l['id']}: {it['label']} needs text")

    def test_every_case_study_cites_a_primary_source(self):
        """Each lesson's real case links to where the facts come from: a regulator, government, court, the company
        or the researchers, over HTTPS. Wikipedia was the source for 21 of them until 18 Nov (checked one by one)."""
        for l in self.lessons.values():
            src = (l.get("example") or {}).get("source") or {}
            self.assertTrue(src.get("label") and src.get("url"), f"{l['id']}: its case study needs a source")
            self.assertTrue(src["url"].startswith("https://"), l["id"])
            self.assertNotIn("wikipedia.org", src["url"], f"{l['id']}: cite the primary source, not Wikipedia")

    def test_labs_and_missions_point_to_real_lessons(self):
        for x in [*self.labs.values(), *(json.loads(f.read_text()) for f in (ROOT / "content" / "missions").glob("*.json"))]:
            if x.get("lesson"):
                self.assertIn(x["lesson"], self.lessons, x["id"])

    def test_every_lesson_has_a_diagnose_step(self):
        """Each topic runs Understand, Experiment, Diagnose, Prove it. Diagnose is a case to work out: a mission, a shift
        that lists the lesson, or a lab marked stage "diagnose" (its own lesson or `also`). The governance lessons were
        the last without one (18 Nov)."""
        missions = [json.loads(f.read_text()) for f in (ROOT / "content" / "missions").glob("*.json")]
        shifts = [json.loads(f.read_text()) for f in (ROOT / "content" / "agency").glob("*.json")]
        covered = {x for m in missions for x in [m["lesson"], *m.get("also", [])]} | {x for sh in shifts for x in sh.get("lessons", [])}
        covered |= {x for l in self.labs.values() if l.get("stage") == "diagnose" for x in [l["lesson"], *l.get("also", [])]}
        self.assertEqual(sorted(set(self.lessons) - covered), [])

    def test_certification_maps_are_complete_and_honest(self):
        labs = {l["id"] for l in self.labs.values()}
        missions = {json.loads(f.read_text())["id"] for f in (ROOT / "content" / "missions").glob("*.json")}
        shifts = {json.loads(f.read_text())["id"] for f in (ROOT / "content" / "agency").glob("*.json")}
        for f in (ROOT / "content" / "certs").glob("*.json"):
            if f.stem.endswith("-questions"):
                continue
            c = json.loads(f.read_text())
            self.assertRegex(c["exam"], r"^[A-Z0-9]+-\d{3,4}$", f.name)  # N10-009, SY0-701, 220-1201
            self.assertRegex(c["reviewed"], r"^\d{4}-\d{2}-\d{2}$", "record when the objectives were last checked")
            self.assertTrue(c["source"]["url"].startswith("https://"))
            self.assertIn("not a guarantee", c["note"], "say plainly that practice isn't a pass guarantee")
            self.assertEqual(sum(d["weight"] for d in c["domains"]), 100, f.name)
            ids = [o["id"] for d in c["domains"] for o in d["objectives"]]
            self.assertEqual(len(ids), len(set(ids)), "objective ids unique")
            for d in c["domains"]:
                for o in d["objectives"]:
                    self.assertTrue(o["id"].startswith(d["id"][0] + "."), o["id"])
                    self.assertIn(o["coverage"], {"strong", "partial", "none"}, o["id"])
                    if o["coverage"] == "none":
                        self.assertEqual(o["activities"], [], f"{o['id']}: 'not covered' can't list activities")
                    else:
                        self.assertTrue(o["activities"], f"{o['id']}: covered objectives need activities")
                    if o["coverage"] != "strong":
                        self.assertTrue(o.get("gap"), f"{o['id']}: say what's missing")
                    for a in o["activities"]:
                        known = {"lesson": self.lessons, "lab": labs, "mission": missions, "agency": shifts,
                                 "tool": {"subnet-calc", "headers-check", "log-search", "cvss-decode"}}[a["type"]]
                        self.assertIn(a["id"], known, f"{o['id']}: unknown {a['type']} {a['id']}")

    def test_everything_counts_towards_an_exam(self):
        """Every lesson, lab, mission and Agency shift is mapped to at least one exam objective, so nothing that
        teaches an objective is missing from the exams tab and its "Am I ready?" study plan. A lab that lives only
        on a tool path (Linux, Python, Windows) or named as that path's drill is practice with the tool, not an exam objective."""
        mapped = {(a["type"], a["id"]) for f in (ROOT / "content" / "certs").glob("*.json") if not f.stem.endswith("-questions")
                  for d in json.loads(f.read_text())["domains"] for o in d["objectives"] for a in o["activities"]}
        everything = [("lesson", i) for i in self.lessons] + [("lab", i) for i in self.labs] \
            + [("mission", json.loads(f.read_text())["id"]) for f in (ROOT / "content" / "missions").glob("*.json")] \
            + [("agency", json.loads(f.read_text())["id"]) for f in (ROOT / "content" / "agency").glob("*.json")]
        tools = tool_only_labs()
        self.assertEqual([x for x in everything if x not in mapped and not (x[0] == "lab" and x[1] in tools)], [], "map these to the objectives they teach")

    def test_certs_load_in_study_order(self):
        """A+ Core 1 and 2, Network+, Security+, then PenTest+: the exams tab and lessons' "Prove it" reach the gentler exam first."""
        self.assertEqual([c["id"] for c in build.load_certs()][:6], ["a-plus-core-1", "a-plus-core-2", "network-plus", "security-plus", "security-plus-v8", "pentest-plus"])

    def test_a_plus_keeps_other_lessons_prove_it(self):
        """A+ comes first, so a lesson an A+ exam maps would take that lesson's "Prove it" from Network+ or Security+. Both
        A+ exams map shared topics through labs, missions and shifts; a lesson only when no other exam covers it."""
        lessons = lambda f: {a["id"] for d in json.loads(f.read_text())["domains"] for o in d["objectives"] for a in o["activities"] if a["type"] == "lesson"}
        maps = [f for f in (ROOT / "content" / "certs").glob("*.json") if not f.stem.endswith("-questions")]
        others = set().union(*(lessons(f) for f in maps if not f.stem.startswith("a-plus-")))
        for f in maps:
            if f.stem.startswith("a-plus-"):
                self.assertEqual(lessons(f) & others, set(), f.stem)

    def test_practice_questions_are_complete(self):
        banks = sorted((ROOT / "content" / "certs").glob("*-questions.json"))
        self.assertGreaterEqual(len(banks), 2)
        for f in banks:
            with self.subTest(bank=f.name):
                cert = next(c for c in build.load_certs() if c["id"] == f.stem.replace("-questions", ""))  # shared questions included
                self.check_bank({**json.loads(f.read_text()), "questions": cert["questions"]}, cert)

    def check_bank(self, bank, cert):
        objectives = {o["id"] for d in cert["domains"] for o in d["objectives"]}
        self.assertIn("not real exam questions", bank["note"])
        ids = [q["id"] for q in bank["questions"]]
        self.assertEqual(len(ids), len(set(ids)))
        for q in bank["questions"]:
            self.assertIn(q["objective"], objectives, q["id"])
            texts = [o["text"] for o in q["options"]]
            self.assertEqual(len(texts), len(set(texts)), f"{q['id']}: duplicate options")
            right = sum(o["correct"] for o in q["options"])
            self.assertGreaterEqual(right, 1, q["id"])
            if right > 1:
                self.assertIn(f"Choose {['', 'one', 'two', 'three'][right]}", q["stem"].replace("(", "").replace(")", "").replace("TWO", "two"), f"{q['id']}: say how many to choose")
            for o in q["options"]:
                self.assertGreater(len(o["why"]), 10, f"{q['id']}: every option needs an explanation")
        covered = {q["objective"] for q in bank["questions"]}
        self.assertEqual(covered, objectives, "every objective has practice questions")
        # Balanced enough that a weak-objective drill doesn't run dry: at least 3 per objective (18 Nov: a listing cut
        # off at 14 hid two objectives with 1 and 2, and the notes claimed otherwise).
        per = {o: sum(q["objective"] == o for q in bank["questions"]) for o in objectives}
        thin = {o: n for o, n in per.items() if n < 3}
        self.assertEqual(thin, {}, "objectives with fewer than 3 questions")

    def test_lesson_key_ideas(self):
        """Each lesson opens with three short key ideas, each with a picture, that don't just repeat its diagram."""
        js = (ROOT / "src" / "app" / "07-labs.js").read_text() + (ROOT / "static" / "js" / "hw.js").read_text()
        for l in self.lessons.values():
            self.assertEqual(len(l["keys"]), 3, l["id"])
            labels = {k["label"] for k in l["keys"]}
            for k in l["keys"]:
                self.assertLessEqual(len(k["text"].split()), 12, (l["id"], k["text"]))
                self.assertRegex(js, rf"\b{k['icon']}:", (l["id"], k["icon"]))
                self.assertNotIn("—", k["text"])
            parts = {i.get("label") for i in (l.get("concept") or {}).get("items", [])}
            self.assertLess(len(labels & parts), 2, f"{l['id']}: key ideas repeat the diagram")

    def test_lesson_starts_with_why_it_matters(self):
        """15 Dec, the owner: a newcomer to SQL injection was "thrown in the deep end" by the picture. Every lesson says
        what it is, its key ideas and why it matters (`matters`) before any picture, in one plain sentence or two."""
        page = (ROOT / "src" / "app" / "06-learn.js").read_text()
        self.assertLess(page.index("${startHere(l, lseen)}"), page.index("${seeBlock}"), "Start here comes before See it")
        for l in self.lessons.values():
            m = l.get("matters", "")
            self.assertTrue(m, f"{l['id']}: say why it matters")
            self.assertLessEqual(len(m.split()), 35, l["id"])
            self.assertNotIn("—", m)
            self.assertNotEqual(m.strip(), l["hook"].strip())

    def test_glossary_ids_unique_and_links_valid(self):
        ids = [g["id"] for g in self.glossary]
        self.assertEqual(len(ids), len(set(ids)))
        for g in self.glossary:
            if g.get("lesson"):
                self.assertIn(g["lesson"], self.lessons, g["id"])
            for other in g.get("see", []):
                self.assertIn(other, ids, g["id"])

    def test_exam_routes_only_use_what_that_exam_maps(self):
        """A route named after an exam (path "exam") only stops at things mapped to that exam's objectives, and each
        exam has one, so a learner following it is always practising for the exam they chose."""
        certs = {f.stem: json.loads(f.read_text()) for f in (ROOT / "content" / "certs").glob("*.json") if not f.stem.endswith("-questions")}
        routes = {p["exam"]: p for p in content("paths.json") if p.get("exam")}
        self.assertEqual(sorted(routes), sorted(certs), "one route per exam")
        for exam, p in routes.items():
            mapped = {(a["type"], a["id"]) for d in certs[exam]["domains"] for o in d["objectives"] for a in o["activities"]}
            for st in p["steps"]:
                key = ("lab", st["id"]) if st["type"] == "course" else (st["type"], st["id"])  # a guided course is a lab's
                self.assertIn(key, mapped, f"{p['id']}: {st['type']} {st['id']} isn't mapped to {exam}")
            self.assertEqual(len(p["steps"]), len({(st["type"], st["id"]) for st in p["steps"]}), f"{p['id']}: a stop twice")

    def test_quiz_and_paths_reference_real_things(self):
        for q in content("quiz.json"):
            self.assertIn(q["topic"], self.lessons, q["q"])
            self.assertTrue(0 <= q["answer"] < len(q["options"]))
        for p in content("paths.json"):
            for step in p["steps"]:
                if step["type"] == "lesson":
                    self.assertIn(step["id"], self.lessons, p["id"])
                if step["type"] == "lab":
                    self.assertIn(step["id"], self.labs, p["id"])
                if step["type"] == "mission":
                    mission = json.loads((CONTENT / "missions" / f"{step['id']}.json").read_text())
                    self.assertIn(step["mode"], mission["modes"], p["id"])
                if step["type"] == "agency":
                    self.assertTrue((CONTENT / "agency" / f"{step['id']}.json").exists(), p["id"])
                if step["type"] == "path":
                    self.assertTrue(any(x["id"] == step["id"] and x.get("tool") for x in content("paths.json")), f"{p['id']}: {step['id']} is not a tool path")
                    self.assertNotEqual(step["id"], p["id"], p["id"])
                if p.get("drill"):
                    self.assertIn(p["drill"], self.labs, f"{p['id']}: drill")
                    self.assertNotIn(p["drill"], [s.get("id") for s in p["steps"]], f"{p['id']}: the drill is not a stop")
                self.assertIn(step["type"], ("lesson", "course", "lab", "mission", "agency", "game", "flags", "path"), p["id"])

    def test_lab_answers_are_in_the_evidence(self):
        # Labs with their own module (MODULE_LABS in the app) have their own tests in tests/*.test.mjs.
        src = (ROOT / "src" / "app" / "07-labs.js").read_text()
        modules = set(re.findall(r'"(\w+)"', re.search(r"const MODULE_LABS = \[([^\]]*)\]", src).group(1)))
        self.assertIn("journey", modules)
        for lab in self.labs.values():
            if lab.get("kind") in modules:
                continue
            if lab.get("kind") == "cvss":
                for sc in lab["scenarios"]:
                    self.assertEqual(len(sc["target"].split("/")), 8, sc["title"])
                continue
            for step in lab["steps"]:
                # "Show me where" must point at something that's really in the evidence.
                if step.get("where"):
                    self.assertIn(step["where"].lower(), lab["artifact"]["text"].lower(), step["q"])
                if step["type"] == "text":
                    self.assertTrue(any(a.lower() in lab["artifact"]["text"].lower() for a in step["answers"]), step["q"])
                else:
                    self.assertTrue(0 <= step["answer"] < len(step["options"]), step["q"])

    def test_windows_ping_summaries_match_their_replies(self):
        # Windows ping prints whole milliseconds: time<1ms counts as 0, the average is rounded down.
        found = 0
        for lab in self.labs.values():
            text = lab.get("artifact", {}).get("text", "")
            for block in re.findall(r"Pinging (\S+) with 32 bytes of data:\n(.*?)\n\nPing statistics for \1:\n(.*?Average = \d+ms)", text, re.S):
                dest, replies, stats = block
                lines = replies.split("\n")
                times = [0 if "time<1ms" in l else int(re.search(r"time=(\d+)ms", l).group(1)) for l in lines if l.startswith("Reply from")]
                lost = sum(l == "Request timed out." for l in lines)
                self.assertEqual(len(times) + lost, len(lines), dest)
                sent = len(lines)
                self.assertIn(f"Sent = {sent}, Received = {len(times)}, Lost = {lost} ({lost * 100 // sent}% loss)", stats, lab["id"])
                self.assertIn(f"Minimum = {min(times)}ms, Maximum = {max(times)}ms, Average = {sum(times) // len(times)}ms", stats, lab["id"])
                found += 1
        self.assertGreaterEqual(found, 4)

    def test_stack_items_have_matchers(self):
        stack = content("stack.json")
        self.assertEqual(len({s["id"] for s in stack}), len(stack))
        for s in stack:
            self.assertTrue(s["terms"] and s["cpe"], s["id"])

    def test_phishing_examples(self):
        for m in content("phish.json"):
            self.assertIn(m["verdict"], ("phish", "legit"))
            self.assertTrue(m["clues"])
            # Each clue is pinned to the part of the email it's about (static/js/mail.js), or to nothing.
            for c in m["clues"]:
                self.assertIn(c["at"], ("", "from", "replyTo", "subject", "body", "link", "attachment"), c["text"])
                self.assertTrue(c["text"])
                if c["at"] == "link":
                    self.assertTrue(m.get("link"), c["text"])


if __name__ == "__main__":
    unittest.main()


class CardPhotos(unittest.TestCase):
    """Every card photo the page asks for is in static/img/cards, in the card shape (2:1)."""

    def test_card_photos_exist(self):
        js = (Path(__file__).resolve().parent.parent / "src" / "app" / "07-labs.js").read_text()
        ids = re.findall(r'"([\w-]+)"', re.search(r"const CARD_PHOTOS = new Set\(\[(.*?)\]\)", js, re.S).group(1))
        self.assertGreaterEqual(len(ids), 6)
        for i in ids:
            f = Path(__file__).resolve().parent.parent / "static" / "img" / "cards" / f"{i}.webp"
            self.assertTrue(f.exists(), i)
            data = f.read_bytes()
            self.assertEqual(data[:4], b"RIFF"); self.assertEqual(data[8:12], b"WEBP")

    # 6 Dec (the owner's screenshot): "Guard your account" showed the network drawing, because a card with no photo and
    # no drawn scene of its own fell back to SCENE.networking. Command-line stops show a terminal instead (TOOL_PROMPT).
    # The 7 Dec photo batch filled all fourteen missing labs; future additions still need their own picture.
    AWAITING_PHOTO = {"decoy-file", "choose-a-supplier", "save-the-evidence",  # 23 Dec: drawn scenes until photos are made
                      "parts-that-fit", "pull-a-drive", "run-the-cable", "share-and-folder", "clean-the-pc", "lock-the-switch", "which-way-out"}  # 24 Dec

    def test_every_card_has_its_own_picture(self):
        js = (ROOT / "src" / "app" / "07-labs.js").read_text()
        photos = set(re.findall(r'"([\w-]+)"', re.search(r"const CARD_PHOTOS = new Set\(\[(.*?)\]\)", js, re.S).group(1)))
        photos |= set(re.findall(r'"([\w-]+)": "[\w-]+"', re.search(r"const PHOTO_ALIAS = \{(.*?)\}", js, re.S).group(1)))
        start, end = js.index("const SCENE = {"), js.index("function sceneSvg(")
        drawn = set(re.findall(r'^\s+"?([\w-]+)"?: \{', js[start:end], re.M)) | set(re.findall(r'SCENE\["([\w-]+)"\] =', js[start:end]))
        tool = re.compile(r"^(tool-|win-)")
        cards = [x["id"] for x in json.loads((ROOT / "content" / "labs.json").read_text())]
        cards += [x["id"] for x in json.loads((ROOT / "content" / "lessons.json").read_text())]
        cards += [json.loads(f.read_text())["id"] for f in (ROOT / "content" / "missions").glob("*.json")]
        no_photo = sorted(c for c in cards if c not in photos and not tool.match(c))
        self.assertEqual([c for c in no_photo if c not in drawn], [], "these cards would show the network drawing")
        self.assertEqual(sorted(set(no_photo) - self.AWAITING_PHOTO), [], "a new card needs a photo (docs/image-style.md)")
        self.assertEqual(sorted(self.AWAITING_PHOTO - set(no_photo)), [], "photographed now: take it off AWAITING_PHOTO")


class OfflineApp(unittest.TestCase):
    """Installable and offline: the manifest's icons exist, and the service worker only ever handles this site's own
    GET requests (never the feedback relay), network first so a new build is seen straight away."""
    def test_manifest_and_icons(self):
        m = json.loads((ROOT / "static" / "manifest.webmanifest").read_text())
        self.assertEqual(m["display"], "standalone")
        self.assertTrue(any(i.get("purpose") == "maskable" for i in m["icons"]))
        for i in m["icons"]:
            self.assertTrue((ROOT / "static" / i["src"]).exists(), i["src"])
        page = (ROOT / "site_template.html").read_text()
        self.assertIn('rel="manifest" href="manifest.webmanifest"', page)

    def test_service_worker_is_network_first_and_same_site_only(self):
        sw = (ROOT / "static" / "sw.js").read_text()
        self.assertIn('req.method !== "GET" || url.origin !== self.location.origin', sw)
        pages = sw[sw.index("  }))); return; }"):]  # after the files named by their contents, which can't go out of date
        self.assertLess(pages.index("fetch(req)"), pages.index("caches.match(req"), "network first, cache only as the fallback")


class PublishScript(unittest.TestCase):
    """scripts/publish.py: the files kept apart between dev and production, and it never pushes."""
    def test_keeps_dev_only_files_out_and_never_pushes(self):
        src = (ROOT / "scripts" / "publish.py").read_text()
        for f in ("CLAUDE.md", "AI_CONTEXT.md", "wrangler.jsonc", ".github/workflows/draft-preview.yml"):
            self.assertIn(f'"{f}"', src)
        self.assertNotIn('"push"', src, "publishing to production stays a separate, approved step")

    def test_reads_the_last_published_dev_commit(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("publish", ROOT / "scripts" / "publish.py")
        mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
        mod.run = lambda cmd, cwd, **k: "Notes only\x00Looks and feel\n\nPublished from the development repository (dev 8c7a9c7) with\x00older (dev 1111111)\x00"
        self.assertEqual(mod.last_published(Path(".")), "8c7a9c7")


class PhotoScenes(unittest.TestCase):
    """A lesson photo scene's picture must exist at the size it declares, so hotspots (placed in percent) land where they
    were pinned, and the page reserves the right space before the image loads."""
    def test_scene_images_exist_at_their_declared_size(self):
        import struct
        lessons = json.loads((ROOT / "content" / "lessons.json").read_text())
        scenes = [(l["id"], c) for l in lessons for c in (l.get("concept") or {}, l.get("scene") or {}) if c.get("type") == "scene"]
        self.assertGreaterEqual(len(scenes), 5)
        for lid, c in scenes:
            f = ROOT / "static" / c["image"]["src"]
            self.assertTrue(f.exists(), f"{lid}: {c['image']['src']} is missing")
            data = f.read_bytes()
            self.assertEqual(data[:4] + data[8:12], b"RIFFWEBP", f"{lid}: scene image must be WebP")
            if data[12:16] == b"VP8X":
                w = 1 + int.from_bytes(data[24:27], "little"); h = 1 + int.from_bytes(data[27:30], "little")
            elif data[12:16] == b"VP8 ":
                w, h = (v & 0x3FFF for v in struct.unpack("<HH", data[26:30]))
            else:  # VP8L
                b = int.from_bytes(data[21:25], "little"); w = (b & 0x3FFF) + 1; h = ((b >> 14) & 0x3FFF) + 1
            self.assertEqual((w, h), (c["image"]["width"], c["image"]["height"]), lid)



class WrongAnswerNotes(unittest.TestCase):
    """docs/lab-depth-standard.md: a wrong pick says why it's tempting and why it's wrong (a step's `notes`, one per option,
    None at the answer). Every multiple-choice question in every lab has them (all 56 labs, 19 Nov)."""

    def test_every_lab_question_has_notes_that_line_up(self):
        labs = {l["id"]: l for l in json.loads((ROOT / "content" / "labs.json").read_text())}
        for lid, lab in labs.items():
            for k, st in enumerate(lab.get("steps", [])):
                if st.get("type", "choice") != "choice":
                    continue
                notes = st.get("notes")
                self.assertTrue(notes, f"{lid} step {k}: every lab question needs wrong-answer notes")
                self.assertEqual(len(notes), len(st["options"]), f"{lid} step {k}: one note per option")
                self.assertIsNone(notes[st["answer"]], f"{lid} step {k}: no note on the right answer")
                for j, n in enumerate(notes):
                    if j != st["answer"]:
                        self.assertTrue(n and len(n) <= 220 and "\u2014" not in n, f"{lid} step {k} option {j}: a short note, no em dash")
                        right = st["options"][st["answer"]].lower()
                        self.assertFalse(len(right) >= 8 and right in n.lower(), f"{lid} step {k} option {j}: a note says why it's wrong, never what's right")


class LabQuestionHelp(unittest.TestCase):
    """docs/lab-depth-standard.md, 7 Dec: every question in every evidence or document lab has the first two rungs of
    help. A `hint` nudges (where to look or what to compare, never the answer) and a `where` is the exact text "Show me
    where" finds in that lab's own evidence. Before this, 241 questions had no hint, so Stuck? went straight to ruling
    options out or the answer."""

    def test_every_lab_question_has_a_hint_and_a_where(self):
        labs = json.loads((ROOT / "content" / "labs.json").read_text())
        asked = 0
        for lab in labs:
            steps = [s for s in lab.get("steps", []) if "q" in s]
            if not steps:
                continue
            lines = [x.lower() for x in str(lab.get("artifact", {}).get("text", "")).split("\n")]
            for k, st in enumerate(steps):
                asked += 1
                where, hint = st.get("where"), st.get("hint")
                self.assertTrue(hint and len(hint) <= 160 and "\u2014" not in hint, f"{lab['id']} step {k}: a short hint, no em dash")
                answers = [st["options"][st["answer"]]] if st.get("type", "choice") == "choice" else st.get("answers", [])
                for a in answers:
                    self.assertFalse(len(a) >= 4 and a.lower() in hint.lower(), f"{lab['id']} step {k}: the hint gives the answer away")
                self.assertTrue(where and any(where.lower() in x for x in lines), f"{lab['id']} step {k}: '{where}' isn't on one line of the evidence")
        self.assertGreaterEqual(asked, 305)  # 16 Dec: print room (8), the phone pile (8), the office kit (10), safe hands (8) and manner (8) left the question format for visual labs

    def test_every_lab_says_what_it_simplifies(self):
        """Standard point 5: anything simplified says so in `simplification` (the "How this differs from real life" fold).
        47 question labs had none on 7 Dec; most said "simulated" in the evidence, but not what was left out."""
        for lab in json.loads((ROOT / "content" / "labs.json").read_text()):
            note = lab.get("simplification", "")
            self.assertTrue(len(note) >= 20 and "\u2014" not in note, f"{lab['id']}: say what it simplifies")


class LabDepth(unittest.TestCase):
    """docs/lab-depth-standard.md: labs brought up to the standard stay there. Add a lab id here once it meets it."""
    DEEP_LABS = ["vlans", "intervlan", "linux-terminal", "net-detective", "recon-basics", "permissions", "three-ways-to-root"]
    # 30 Nov: the Linux tool stops (terminal.js tips, walks tested in walk.test) and every Windows stop: PowerShell (the
    # 5.1 simulator, tested in powershell.test) and CMD (cmd.exe on Windows 11, tested in cmd.test).
    DEEP_PREFIXES = ("tool-", "win-")

    def test_deep_labs_meet_the_standard(self):
        labs = {l["id"]: l for l in build.load_content()["labs"]} if hasattr(build, "load_content") else None
        if labs is None:
            data = json.loads((ROOT / "content" / "labs.json").read_text())
            labs = {l["id"]: l for l in (data["labs"] if isinstance(data, dict) else data)}
        deep = self.DEEP_LABS + sorted(i for i in labs if i.startswith(self.DEEP_PREFIXES))
        self.assertGreaterEqual(len(deep), 6 + 25 + 17 + 13)
        for lid in deep:
            lab = labs[lid]
            self.assertTrue(lab.get("intro") and lab.get("simplification"), lid)
            for t in lab.get("tasks", []):
                self.assertTrue(t.get("hint"), f"{lid}/{t['id']} needs a hint")
                self.assertTrue(t.get("why"), f"{lid}/{t['id']} needs a why")
                self.assertTrue(t.get("walk"), f"{lid}/{t['id']} needs a walk")
                self.assertTrue(t.get("nudge"), f"{lid}/{t['id']} needs a nudge (hint 1 of 3)")
                for s in t["walk"]:
                    self.assertTrue(len(s) >= 4 and s[3].strip(), f"{lid}/{t['id']}: every walk step says why")
            for st in lab.get("steps", []):
                self.assertTrue(st.get("hint") and st.get("where") and st.get("explain"), f"{lid}: each step needs hint, where, explain")

    # 5 Dec audit A9: the interactive labs (no console, no question steps) were reviewed against the standard on 19 and 30
    # Nov (docs/lab-depth-standard.md) but nothing held them there. Each is listed with the test file that checks its help
    # (hints, wrong-move notes, guided route) and a marker that file must contain (its module, or the rule it tests).
    INTERACTIVE = {
        "osi-model": ("labs.test.mjs", "labs/osi.js"), "topologies": ("labs.test.mjs", "labs/topology.js"),
        "ports-protocols": ("labs.test.mjs", "labs/ports.js"), "subnetting": ("hints.test.mjs", "subnetHints"),
        "cable-wiring": ("hints.test.mjs", "labs/wiring.js"), "port-corridor": ("hints.test.mjs", "labs/corridor.js"),
        "tcp-handshake": ("labs.test.mjs", "labs/handshake.js"), "telnet-ssh": ("labs.test.mjs", "labs/wiretap.js"),
        "bits-on-the-wire": ("guided.test.mjs", "labs/bits.js"), "man-in-the-middle": ("guided.test.mjs", "labs/mitm.js"),
        "syn-flood": ("guided.test.mjs", "labs/synflood.js"), "peel-the-payload": ("guided.test.mjs", "labs/peel.js"),
        "attack-path": ("guided.test.mjs", "labs/attackpath.js"), "write-the-finding": ("guided.test.mjs", "labs/finding.js"),
        "power-on": ("guided.test.mjs", "labs/pcpower.js"), "no-picture": ("pcfault.test.mjs", "labs/pcfault.js"),
        "printer-faults": ("printroom.test.mjs", "labs/printroom.js"),
        "mobile-faults": ("bench.test.mjs", "labs/bench.js"),
        "kit-the-office": ("showroom.test.mjs", "labs/showroom.js"),
        "safe-hands": ("hands.test.mjs", "labs/hands.js"),
        "ticket-manner": ("manner.test.mjs", "labs/manner.js"),
        "decoy-file": ("decoy.test.mjs", "labs/decoy.js"), "choose-a-supplier": ("supplier.test.mjs", "labs/supplier.js"),
        "save-the-evidence": ("evidence.test.mjs", "labs/evidence.js"),
        "parts-that-fit": ("parts.test.mjs", "labs/parts.js"),
        "pull-a-drive": ("raid.test.mjs", "labs/raid.js"),
        "run-the-cable": ("cablerun.test.mjs", "labs/cablerun.js"),
        "share-and-folder": ("shareperms.test.mjs", "labs/shareperms.js"),
        "clean-the-pc": ("cleanpc.test.mjs", "labs/cleanpc.js"),
        "lock-the-switch": ("switchdef.test.mjs", "labs/switchdef.js"),
        "which-way-out": ("routes.test.mjs", "labs/routes.js"),
        "finding-the-server": ("journey.test.mjs", "labs/journey.js"), "one-request": ("journey.test.mjs", "labs/journey.js"),
        "network-builder": ("netbuilder-hints.test.mjs", "applyMove"), "hashing": ("hashing.test.mjs", "labs/hashing.js"),
        "cvss-builder": ("page.test.mjs", "CVSS_CLUES"), "sqli-shop": ("sqli.test.mjs", "nextMove"),
        "talk-to-the-api": ("api.test.mjs", "nextMove"), "guard-your-account": ("account.test.mjs", "labs/account.js"),
        "cia-incidents": ("sort.test.mjs", "labs/sort.js"), "name-the-control": ("sort.test.mjs", "labs/sort.js"),
        "frameworks-which-fits": ("sort.test.mjs", "labs/sort.js"), "controls-what-was-missing": ("sort.test.mjs", "labs/sort.js"),
        "firewall-packet": ("firewall.test.mjs", "hintFor"), "vishing-call": ("vishing.test.mjs", "labs/vishing.js"),
        "system-builder": ("system-builder.test.mjs", "build/system.js"), "security-builder": ("security-builder.test.mjs", "build/security.js"),
        "service-desk-1": ("helpdesk.test.mjs", "labs/helpdesk.js"), "service-desk-2": ("helpdesk.test.mjs", "labs/helpdesk.js"),
        "service-desk-3": ("helpdesk.test.mjs", "labs/helpdesk.js"),
    }

    def test_interactive_labs_are_held_to_the_standard(self):
        data = json.loads((ROOT / "content" / "labs.json").read_text())
        labs = {l["id"]: l for l in (data["labs"] if isinstance(data, dict) else data)}
        console = set(self.DEEP_LABS) | {i for i in labs if i.startswith(self.DEEP_PREFIXES)}
        interactive = sorted(i for i, l in labs.items() if not l.get("steps") and i not in console)
        self.assertEqual(interactive, sorted(self.INTERACTIVE), "list a new interactive lab here once it meets the standard")
        for lid, (test_file, marker) in self.INTERACTIVE.items():
            lab = labs[lid]
            self.assertTrue(lab.get("intro") and lab.get("simplification"), f"{lid}: why first, and what's simplified")
            self.assertIn(marker, (ROOT / "tests" / test_file).read_text(), f"{lid}: {test_file} should test {marker}")
        # Every module lab shows its simplification: in the module, or added by moduleLab when the module doesn't.
        self.assertIn('querySelector(".simplification")', (ROOT / "src" / "app" / "07-labs.js").read_text())


class Coherence(unittest.TestCase):
    """The journey reads as one site (20 Nov, the owner: "coherent from beginning to end"): one name per job, every job
    offered from the front door, and paths that walk learn > practise > investigate. tests/coherence_check.mjs checks the
    pages themselves (repeated choices, dead ends, machine text)."""

    def test_card_lines_do_not_repeat_titles(self):
        """A card's short line under its title must add something, not say the title again (20 Nov: "Who can read this
        file?" twice on the permissions card)."""
        import json as _j
        items = []
        for f in ["labs.json", "lessons.json"]:
            d = _j.loads((ROOT / "content" / f).read_text())
            items += d if isinstance(d, list) else d.get("labs", [])
        for m in sorted((ROOT / "content" / "missions").glob("*.json")): items.append(_j.loads(m.read_text()))
        norm = lambda t: re.sub(r"[^a-z0-9 ]", "", t.lower()).strip()
        for it in items:
            card, title = it.get("card") or "", it.get("title") or ""
            if not card or not title: continue
            for part in re.split(r"[?:]", title):
                p = norm(part)
                if len(p.split()) >= 3: self.assertNotIn(p, norm(card), f"{it.get('id')}: card repeats its title ({card!r})")

    def setUp(self):
        self.careers = json.loads((ROOT / "content" / "careers.json").read_text())["paths"]
        p = json.loads((ROOT / "content" / "paths.json").read_text())
        self.paths = p["paths"] if isinstance(p, dict) else p
        self.labs = {x["id"]: x for x in json.loads((ROOT / "content" / "labs.json").read_text())}

    def test_one_name_per_job(self):
        names = {c["id"]: c["name"] for c in self.careers}
        self.assertEqual(len(set(names.values())), len(names), "each job has its own name")
        for p in self.paths:
            if p.get("career"):
                self.assertEqual(p["title"], f"Path to {names[p['career']]}", f"{p['id']}: a career path is named after its job")
        # Old names for the same jobs must not come back anywhere a learner reads.
        for f in list((ROOT / "src" / "app").glob("*.js")) + list((ROOT / "content").glob("*.json")):
            for old in ("Web Pentester", "Cloud Defender"):
                self.assertNotIn(old, f.read_text(), f"{f.name}: '{old}' is now '{names['pentest' if 'Pent' in old else 'cloud']}'")

    def test_every_job_is_offered_from_the_front_door(self):
        home = (ROOT / "src" / "app" / "04-home.js").read_text()
        roles = home[home.index("const ROLES = ["):home.index("];", home.index("const ROLES = ["))]
        for c in self.careers:
            self.assertIn(f'id: "{c["id"]}"', roles, f"the home page offers the {c['name']} path")
            self.assertTrue(any(p.get("career") == c["id"] for p in self.paths), f"{c['id']} has a learning path")
        self.assertIn('id: "awareness"', roles, "and a start for newcomers")

    def test_lesson_curriculum_categories_cover_every_lesson_in_order(self):
        lessons = json.loads((ROOT / "content" / "lessons.json").read_text())
        expected = {
            "IT foundations": ["computer-anatomy", "linux"],
            "Networking": ["networking", "wireless", "network-modern", "network-ops"],
            "Security foundations": ["cia-triad", "security-controls", "identity", "encryption", "certificates"],
            "Threats & attacks": ["attack-models", "phishing", "malware", "ransomware", "ddos", "zero-day", "supply-chain", "nation-state", "iot-ot", "ai-security", "data-breach"],
            "Defence & operations": ["vuln-management", "cloud", "soc", "incident-response"],
            "Web & application security": ["web-sqli", "web-xss", "web-access"],
            "Governance & risk": ["risk", "frameworks", "law"],
            "Security investigations": ["osint"],
        }
        self.assertEqual({l["id"] for l in lessons}, set(sum(expected.values(), [])), "every lesson belongs to exactly one planned subject area")
        for track, ids in expected.items():
            actual = {l["id"] for l in lessons if l["track"] == track}
            self.assertEqual(actual, set(ids), f"{track}: category membership")
        learn = (ROOT / "src" / "app" / "06-learn.js").read_text()
        for track, ids in expected.items():
            match = re.search(r'"' + re.escape(track) + r'"\s*:\s*\[([^\]]*)\]', learn)
            self.assertIsNotNone(match, f"{track}: ordered in the Learn catalogue")
            actual_order = re.findall(r'"([a-z0-9-]+)"', match.group(1))
            self.assertEqual(actual_order, ids, f"{track}: deliberate learner-facing order")

    def test_network_engineer_path_is_a_connected_existing_asset_journey(self):
        p = next(x for x in self.paths if x["id"] == "network-engineer")
        self.assertEqual(p["title"], "Path to Network Engineer")
        self.assertEqual(p["career"], "network-engineer")
        self.assertTrue(p.get("guided"), "the networking career route reveals one next stop at a time")
        self.assertEqual(p["leadsTo"].get("exam"), "network-plus")
        known = {"lesson": {l["id"] for l in json.loads((ROOT / "content" / "lessons.json").read_text())},
                 "course": set(self.labs), "lab": set(self.labs),
                 "mission": {json.loads(f.read_text())["id"] for f in (ROOT / "content" / "missions").glob("*.json")}}
        for st in p["steps"]:
            self.assertIn(st["id"], known[st["type"]], f"unknown {st['type']} step {st['id']}")
        self.assertEqual(p["steps"][0], {"type": "lesson", "id": "networking"})
        self.assertEqual(p["steps"][1], {"type": "course", "id": "network-builder"})
        last = p["steps"][-1]
        self.assertEqual(last["type"], "lab")
        self.assertEqual(self.labs[last["id"]].get("stage"), "diagnose", "the path ends with a real diagnostic case")
        for lesson_id in ("networking", "wireless", "network-modern", "network-ops"):
            lesson = next(x for x in json.loads((ROOT / "content" / "lessons.json").read_text()) if x["id"] == lesson_id)
            self.assertIn("network-engineer", lesson["job"]["roles"])

    def test_specialist_unplaced_labs_are_integrated_after_their_teaching(self):
        by_id = {p["id"]: p for p in self.paths}
        def ids(path): return [(s.get("type"), s.get("id")) for s in by_id[path]["steps"]]
        self.assertLess(ids("network-engineer").index(("lab", "bits-on-the-wire")), ids("network-engineer").index(("lab", "topologies")))
        self.assertLess(ids("network-engineer").index(("lesson", "network-modern")), ids("network-engineer").index(("lab", "zero-trust-decision")))
        self.assertLess(ids("soc").index(("lesson", "linux")), ids("soc").index(("lesson", "soc")))
        self.assertLess(ids("soc").index(("path", "linux")), ids("soc").index(("lesson", "soc")))
        self.assertLess(ids("soc").index(("lesson", "soc")), ids("soc").index(("lab", "win-ps-users")))
        self.assertLess(ids("soc").index(("lab", "win-ps-users")), ids("soc").index(("lab", "win-ps-process")))
        self.assertLess(ids("soc").index(("lab", "win-ps-process")), ids("soc").index(("lab", "win-ps-events")))
        self.assertLess(ids("soc").index(("lab", "win-ps-events")), ids("soc").index(("lab", "win-ps-defender")))
        self.assertLess(ids("soc").index(("lab", "win-ps-defender")), ids("soc").index(("lab", "log-detective")))
        support_ids = ids("it-support")
        self.assertEqual(len(support_ids), len(set(support_ids)), "IT Support must not repeat the same activity")
        self.assertLess(ids("it-support").index(("lab", "kit-the-office")), ids("it-support").index(("lesson", "networking")))
        self.assertLess(ids("it-support").index(("lab", "mobile-faults")), ids("it-support").index(("lesson", "networking")))
        self.assertLess(ids("it-support").index(("path", "windows")), ids("it-support").index(("lab", "printer-faults")))
        self.assertLess(ids("it-support").index(("lab", "printer-faults")), ids("it-support").index(("lab", "permissions")))
        self.assertLess(ids("soc").index(("lesson", "nation-state")), ids("soc").index(("lab", "apt-or-smash-grab")))
        self.assertLess(ids("pentest").index(("lab", "scope-roe")), ids("pentest").index(("lesson", "linux")))
        self.assertLess(ids("pentest").index(("path", "linux")), ids("pentest").index(("lesson", "osint")))
        self.assertLess(ids("pentest-plus").index(("lab", "linux-terminal")), ids("pentest-plus").index(("lab", "recon-script")))
        self.assertLess(ids("pentest-plus").index(("lab", "recon-script")), ids("pentest-plus").index(("lab", "automation-script")))
        self.assertLess(ids("pentest-plus").index(("lab", "permissions")), ids("pentest-plus").index(("lab", "three-ways-to-root")))
        self.assertLess(ids("pentest").index(("lesson", "osint")), ids("pentest").index(("lab", "what-did-we-leak")))
        self.assertLess(ids("cloud").index(("lesson", "supply-chain")), ids("cloud").index(("lab", "which-dependency")))
        self.assertLess(ids("cloud").index(("lesson", "certificates")), ids("cloud").index(("lab", "why-untrusted")))
        self.assertLess(ids("cloud").index(("lesson", "vuln-management")), ids("cloud").index(("lab", "zero-day-or-known")))
        self.assertLess(ids("grc").index(("lesson", "risk")), ids("grc").index(("lab", "risk-gone-wrong")))
        self.assertLess(ids("grc").index(("lesson", "law")), ids("grc").index(("lab", "which-law-applies")))
        self.assertLess(ids("linux").index(("lab", "linux-terminal")), ids("linux").index(("lab", "tool-move")))
        ot = by_id["ot-security"]
        self.assertTrue(ot.get("optional"))
        self.assertEqual([(s["type"], s["id"]) for s in ot["steps"]], [("lesson", "iot-ot"), ("lab", "factory-scan"), ("lab", "ot-patch-window")])

    def test_every_path_walks_learn_practise_investigate(self):
        """A lesson is always followed by something to do before the next lesson, and every path ends on a realistic
        case (a mission or an Agency shift), so no path is a reading list (20 Nov: three were)."""
        for p in self.paths:
            if p.get("exam"):
                continue  # exam routes follow the exam's objectives instead
            steps = p.get("steps", [])
            # A tool path is practice at a prompt, not a job. It is labs only, and it does not end on a case.
            if p.get("tool"):
                self.assertGreaterEqual(len(steps), 2, f"{p['id']}: a tool path needs more than one stop")
                for st in steps:
                    self.assertEqual(st["type"], "lab", f"{p['id']}: tool paths are practice, not a reading list")
                continue
            for a, b in zip(steps, steps[1:] + [{"type": "end"}]):
                if a["type"] == "lesson":
                    self.assertNotIn(b["type"], ("lesson", "end"), f"{p['id']}: {a['id']} needs practice before {b.get('id', 'the end')}")
            last = steps[-1]
            final_case = last["type"] in ("mission", "agency") or (last["type"] == "lab" and self.labs.get(last["id"], {}).get("stage") == "diagnose")
            self.assertTrue(final_case, f"{p['id']}: ends on a realistic case or a dedicated Diagnose lab")

    def test_routes_after_the_full_audit(self):
        """5 Dec full audit: Security+ practises each lesson and ends on a shift (E2); the Network Builder course is on
        Network+, A+ Core 1 and IT Support as well as Network Engineer (E5); IT Support's whole tool paths are optional
        side trips after a first stop of each (A7); the flag hunt is optional (E6); every Diagnose lab is on a path."""
        by_id = {p["id"]: p for p in self.paths}
        sec = by_id["security-plus"]["steps"]
        for a, b in zip(sec, sec[1:] + [{"type": "end"}]):
            if a["type"] == "lesson":
                self.assertNotIn(b["type"], ("lesson", "end"), f"security-plus: practise {a['id']} before moving on")
        self.assertEqual(sec[-1]["type"], "agency")
        for pid in ("network-plus", "a-plus-core-1", "it-support", "network-engineer"):
            self.assertIn({"type": "course", "id": "network-builder"}, by_id[pid]["steps"], pid)
        it = by_id["it-support"]["steps"]
        self.assertTrue(all(st.get("optional") for st in it if st["type"] == "path"), "tool paths are side trips")
        self.assertIn({"type": "lab", "id": "linux-terminal"}, it)
        self.assertIn({"type": "lab", "id": "win-where"}, it)
        self.assertTrue(all(st.get("optional") for p in self.paths for st in p["steps"] if st["type"] == "flags"))
        for p in self.paths:
            for st in p["steps"]:
                self.assertIn(st.get("optional", False), (True, False), f"{p['id']}: optional is true or absent")
            if not p.get("tool"):
                self.assertTrue(any(not st.get("optional") for st in p["steps"]), p["id"])
        on_a_path = {st.get("id") for p in self.paths for st in p["steps"]} | {p["drill"] for p in self.paths if p.get("drill")}
        self.assertEqual(sorted(set(self.labs) - on_a_path), [], "every lab is a stop (or a tool path's drill) somewhere")

    def test_every_lab_has_a_level_and_paths_climb(self):
        """5 Dec audit E3: every lab has a level, like lessons, so cards and paths can show the climb. Tool path stops are
        Beginner. A career or exam path opens on a Beginner stop, and never drops back to a Beginner lab on a topic it has
        already taken to Intermediate (a new topic starting at Beginner is fine). Optional simulations are exempt."""
        lessons = json.loads((ROOT / "content" / "lessons.json").read_text())
        lessons = {l["id"]: l for l in (lessons["lessons"] if isinstance(lessons, dict) else lessons)}
        tool_stops = {st["id"] for p in self.paths if p.get("tool") for st in p["steps"]}
        for lab_id, lab in self.labs.items():
            self.assertIn(lab.get("level"), ("Beginner", "Intermediate"), lab_id)
            if lab_id in tool_stops:
                self.assertEqual(lab["level"], "Beginner", lab_id)
        def topic_level(st):
            if st["type"] == "lesson":
                return st["id"], lessons[st["id"]]["level"]
            if st["type"] in ("lab", "course"):
                return self.labs[st["id"]].get("lesson"), self.labs[st["id"]]["level"]
            return None, None
        for p in self.paths:
            if p.get("tool") or p.get("optional"):
                continue
            self.assertEqual(topic_level(p["steps"][0])[1], "Beginner", f"{p['id']} opens on a Beginner stop")
            reached = set()
            for st in p["steps"]:
                topic, level = topic_level(st)
                if st["type"] in ("lab", "course") and level == "Beginner":
                    self.assertNotIn(topic, reached, f"{p['id']}: {st['id']} drops back to Beginner on {topic}")
                if level == "Intermediate":
                    reached.add(topic)

    def test_big_topics_group_their_labs(self):
        """5 Dec audit E1: a lab page lists the other experiments in its topic, so a topic with more than ten puts each in
        a `group` (the page then lists only that group). A group is a real sub-topic: two or more labs of one lesson."""
        own = {}
        for lab_id, lab in self.labs.items():
            if lab.get("stage") != "diagnose":
                if lab.get("lesson"):  # tool path stops have no topic strip
                    own.setdefault(lab["lesson"], []).append(lab)
        for lesson, labs in own.items():
            groups = {}
            for lab in labs:
                if lab.get("group"):
                    groups.setdefault(lab["group"], []).append(lab["id"])
            for g, ids in groups.items():
                self.assertGreaterEqual(len(ids), 2, f"{lesson}: group {g!r} has one lab")
            if len(labs) > 10:
                self.assertEqual([l["id"] for l in labs if not l.get("group")], [], f"{lesson}: {len(labs)} labs, so each needs a group")
        for lab in self.labs.values():
            if lab.get("group"):
                self.assertNotEqual(lab.get("stage"), "diagnose", f"{lab['id']}: only Experiment labs are grouped")

    def test_every_lesson_says_who_uses_it_at_work(self):
        """Each lesson has "On the job": real roles from careers.json that have a path, and a short plain line."""
        lessons = json.loads((ROOT / "content" / "lessons.json").read_text())
        lessons = lessons["lessons"] if isinstance(lessons, dict) else lessons
        jobs = {c["id"] for c in self.careers if any(p.get("career") == c["id"] for p in self.paths)}
        for l in lessons:
            j = l.get("job")
            self.assertTrue(j and j.get("roles") and j.get("text"), f"{l['id']}: needs On the job")
            self.assertTrue(set(j["roles"]) <= jobs, f"{l['id']}: unknown job {set(j['roles']) - jobs}")
            self.assertLessEqual(len(j["text"].split()), 40, f"{l['id']}: keep it short")
            self.assertNotIn("—", j["text"])

    def test_attack_defence_is_an_optional_learn_then_attack_then_defend_route(self):
        p = next(x for x in self.paths if x["id"] == "attack-defence")
        ids = [(s["type"], s["id"]) for s in p["steps"]]
        self.assertTrue(p.get("optional"), "the simulation route must not become a core career prerequisite")
        self.assertEqual(ids[:4], [("lesson", "networking"), ("lab", "finding-the-server"), ("lab", "man-in-the-middle"), ("lab", "tcp-handshake")])
        self.assertEqual(len(ids), 22)
        self.assertLess(ids.index(("lab", "tcp-handshake")), ids.index(("lab", "one-request")))
        self.assertLess(ids.index(("lab", "one-request")), ids.index(("lesson", "ddos")))
        self.assertLess(ids.index(("lab", "finding-the-server")), ids.index(("lab", "man-in-the-middle")), "normal ARP must be taught before ARP spoofing")
        self.assertLess(ids.index(("lab", "man-in-the-middle")), ids.index(("lab", "tcp-handshake")))
        self.assertLess(ids.index(("lesson", "ddos")), ids.index(("lab", "syn-flood")))
        self.assertLess(ids.index(("lesson", "wireless")), ids.index(("lab", "rogue-or-misconfig")))
        self.assertLess(ids.index(("lesson", "web-sqli")), ids.index(("lab", "sqli-shop")))
        self.assertLess(ids.index(("lesson", "web-xss")), ids.index(("lab", "xss-review")))
        self.assertEqual(ids[-1], ("lab", "attack-path"), "finish with a cumulative diagnostic incident, not another quiz")
        self.assertEqual(p.get("leadsTo", {}).get("paths"), ["soc"])

    def test_every_path_leads_somewhere(self):
        """A finished path points to what comes next: the exam route that fits the job, or the next job path; and every
        exam is reached from at least one job path (its page lists the jobs it supports)."""
        certs = {f.stem for f in (ROOT / "content" / "certs").glob("*.json") if not f.stem.endswith("-questions")}
        ids = {p["id"] for p in self.paths}
        for p in self.paths:
            if p.get("exam"):
                continue
            lt = p.get("leadsTo") or {}
            exams = lt.get("exams") or ([lt["exam"]] if lt.get("exam") else [])  # IT Support leads to A+ then Network+
            self.assertTrue(exams or lt.get("paths"), f"{p['id']}: needs leadsTo")
            for ex in exams:
                self.assertIn(ex, certs)
                self.assertTrue(any(x.get("exam") == ex for x in self.paths), f"{p['id']}: {ex} has an exam route")
            for n in lt.get("paths", []):
                self.assertIn(n, ids)
        for c in certs - {"security-plus-v8"}:  # the page swaps in the version being studied (certNow)
            leads = lambda lt: lt.get("exams") or ([lt["exam"]] if lt.get("exam") else [])
            self.assertTrue(any(c in leads(p.get("leadsTo") or {}) and p.get("career") for p in self.paths), f"{c}: no job path leads to it")


class ExternalAuditFixes(unittest.TestCase):
    """Claims corrected after the 20 Nov independent audits (Grok and GPT), so they can't come back."""

    def test_claims_stay_correct(self):
        lessons = (ROOT / "content" / "lessons.json").read_text()
        self.assertNotIn("Most breaches start with a message", lessons, "unsourced; the 2025 DBIR ranks phishing third")
        self.assertIn("where feasible, within 72 hours", lessons, "UK GDPR Art. 33: without undue delay and, where feasible, within 72 hours")
        self.assertIn("simply owning a security tool isn't", lessons, "CMA s3A needs intent or belief")
        pt = json.loads((ROOT / "content" / "certs" / "pentest-plus-questions.json").read_text())["questions"]
        q = next(x for x in pt if x["id"] == "pt-1.0-3")
        right = next(o for o in q["options"] if o["correct"])
        self.assertIn("scope", right["text"], "written authorisation is evidence and scope; the Act doesn't require writing")

    def test_security_plus_offers_both_versions(self):
        """23 Dec: SY0-701 until it retires on 11 June 2027, SY0-801 after that. The page asks when you're taking it."""
        old, new = (json.loads((ROOT / "content" / "certs" / f"{i}.json").read_text()) for i in ("security-plus", "security-plus-v8"))
        self.assertEqual([old["exam"], new["exam"]], ["SY0-701", "SY0-801"])
        self.assertEqual(old["name"], new["name"], "one exam, two versions")
        self.assertEqual(old["version"]["retires"], "2027-06-11")
        self.assertIn("11 June 2027", old["version"]["text"])
        self.assertNotIn("retires", new["version"])
        for c in (old, new):
            self.assertEqual(c["version"]["of"], "security-plus")
            self.assertTrue(c["version"]["when"] and c["version"]["url"].startswith("https://www.comptia.org/"))

    def test_versions_share_questions_without_copying_them(self):
        """SY0-801 lists the SY0-701 questions and PBQs it reuses under its own objectives, so a result counts for both and
        nothing is written twice. Both versions keep at least six questions per objective."""
        certs = {c["id"]: c for c in build.load_certs()}
        old, new = certs["security-plus"], certs["security-plus-v8"]
        self.assertEqual([[d["weight"] for d in c["domains"]] for c in (old, new)], [[12, 22, 18, 28, 20], [16, 24, 19, 27, 14]])
        theirs = {q["id"]: q for q in old["questions"]}
        ids = [q["id"] for q in new["questions"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertLessEqual(set(theirs), set(ids), "every SY0-701 question has a home in SY0-801")
        for q in new["questions"]:
            if q["id"] in theirs:
                self.assertEqual({**q, "objective": 0}, {**theirs[q["id"]], "objective": 0})
        for c in (old, new):
            objs = {o["id"] for d in c["domains"] for o in d["objectives"]}
            per = collections.Counter(q["objective"] for q in c["questions"])
            self.assertEqual(set(per), objs)
            self.assertEqual({o: n for o, n in per.items() if n < 6}, {}, c["id"])
            for q in c["pbqs"]:
                self.assertLessEqual(set(q["objectives"]), objs, q["id"])
        self.assertEqual([q["id"] for q in new["pbqs"]] and {q["id"] for q in new["pbqs"]}, {q["id"] for q in old["pbqs"]})
        light, files = build.split_bodies({"labs": [], "missions": [], "agency": [], "certs": [old, new]})
        self.assertFalse({q["id"] for q in files["questions/security-plus-v8.json"]} & set(theirs), "shared questions are written once")
        self.assertTrue(all(set(q) == {"id", "objectives", "_shared"} for q in light["certs"][1]["pbqs"]), "shared PBQs are written once")


class LessonCheckNotes(unittest.TestCase):
    """Lesson questions teach like the labs (20 Nov, after the Grok audit called them recall that gave the answer away):
    every wrong option has a note that explains the pick without naming the answer, and every lesson asks at least one
    "what would you do" question (`kind: scenario`)."""

    def test_every_lesson_question_has_notes_and_every_lesson_a_scenario(self):
        lessons = json.loads((ROOT / "content" / "lessons.json").read_text())
        lessons = lessons["lessons"] if isinstance(lessons, dict) else lessons
        for l in lessons:
            self.assertTrue(any(c.get("kind") == "scenario" for c in l["checks"]), f"{l['id']}: needs a scenario question")
            for k, c in enumerate(l["checks"]):
                n = c.get("notes")
                self.assertTrue(n and len(n) == len(c["options"]), f"{l['id']} Q{k}: one note per option")
                self.assertIsNone(n[c["answer"]], f"{l['id']} Q{k}: no note on the answer")
                right = c["options"][c["answer"]].lower()
                for j, note in enumerate(n):
                    if j == c["answer"]:
                        continue
                    self.assertTrue(note and len(note) <= 220 and "—" not in note, f"{l['id']} Q{k} option {j}")
                    self.assertFalse(len(right) >= 8 and right in note.lower(), f"{l['id']} Q{k} option {j}: names the answer")


class WithoutNotes(unittest.TestCase):
    """The built page leaves the code's comments out (23 Dec audit), and only the comments."""

    def test_only_comments_go(self):
        app, css = build.without_notes('// note\nconst u = "https://x.example"; // kept\n  // note\nf();', 'a { content: "/* kept */"; } /* it\'s a note */\nb { c: url("i//m.png"); }')
        self.assertEqual(app, 'const u = "https://x.example"; // kept\nf();')
        self.assertEqual(css, 'a { content: "/* kept */"; } \nb { c: url("i//m.png"); }')

    def test_no_comment_line_sits_inside_a_template_string(self):
        """A // line inside backticks would be text on the page: none may carry markup, and the script must still parse."""
        import subprocess
        js = "const fs=require('fs'),vm=require('vm');new vm.Script(fs.readFileSync(0,'utf8'))"
        app, css = "".join(p.read_text() for p in sorted((build.SRC / "app").glob("*.js"))), (build.SRC / "site.css").read_text()
        lean, small = build.without_notes(app, css)
        subprocess.run(["node", "-e", js], input=lean, text=True, check=True)
        self.assertEqual(small.count("{"), small.count("}"))
        for line in app.split("\n"):
            if line.lstrip().startswith("//"):
                self.assertNotIn("${", line)
                self.assertNotRegex(line, r"</[a-z0-9]+>")


class SupportPage(unittest.TestCase):
    """Giving is optional and nothing is locked (23 Dec). Until the owner sets a payment page, the site must not ask."""

    def test_the_site_asks_only_when_there_is_somewhere_to_give(self):
        s, page = content("site.json")["support"], build.assemble_template()
        if s["url"]:  # the service can be named before its address is known; without the address nothing links here
            self.assertTrue(s["name"], "a payment page needs its service's name")
            self.assertRegex(s["url"], r"^https://(ko-fi\.com|github\.com/sponsors|buymeacoffee\.com|www\.patreon\.com|opencollective\.com)/[\w.-]+/?$")
        self.assertIn("Nothing is locked for people who can't pay", page)
        self.assertNotIn('href="#support"', (ROOT / "site_template.html").read_text(), "the footer link is added only with a payment page")
        self.assertTrue(1 <= len(s["monthly"]) <= 4 and all(len(x) <= 80 for x in s["monthly"]))


class RecapPictures(unittest.TestCase):
    """Some evidence labs' charts state what the evidence shows, so they answer the questions. Those are a recap: hidden until
    every question is solved (23 Dec audit; they sat in the "How to read this" fold)."""

    def test_a_picture_that_names_a_right_answer_waits_for_the_answers(self):
        for l in json.loads((ROOT / "content" / "labs.json").read_text()):
            v = l.get("visual")
            if not isinstance(v, dict) or v.get("recap"):
                continue
            words = json.dumps(v, ensure_ascii=False).lower()
            for s in l.get("steps", []):
                if s.get("options"):
                    right = s["options"][s["answer"]].lower()
                    self.assertFalse(len(right) >= 20 and right in words, f"{l['id']}: its picture gives away '{right}'")
        by = {l["id"]: l for l in json.loads((ROOT / "content" / "labs.json").read_text())}
        for i in ("rogue-or-misconfig", "encrypted-but-readable", "who-touched-the-file", "slow-network", "ddos-or-busy", "patch-first", "ddos-who-stops-it"):
            self.assertTrue(by[i]["visual"].get("recap"), i)


class FlagHunt(unittest.TestCase):
    """Flag 1's how-to says search the source for flag{ and find it at the top (20 Nov: the comment sat at line 5,424, after
    41 matches for "flag" in the inlined styles, and the owner landed on CSS)."""

    def test_flag_one_is_the_first_match_at_the_top(self):
        # The template only: a built page may be stale when tests run (the publish gate tests before it builds).
        tpl = (ROOT / "site_template.html").read_text()
        self.assertLess(tpl.index("flag{v1ew_s0urce_is_r3con}"), tpl.index("<style>"), "comment comes before the styles")
        self.assertEqual(tpl.index("flag{"), tpl.index("flag{v1ew_s0urce_is_r3con}"), "and is the first flag{ in the page")
