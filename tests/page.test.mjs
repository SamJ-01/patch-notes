// Tests for the page's pure logic (CVSS scoring, glossary matching, vector decoding).
// The functions are pulled straight out of the page script (src/app/*.js), so these test the real code.
// Run with:  node --test tests/page.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import vm from "node:vm";

const root = new URL("..", import.meta.url);
// The page script is src/app/*.js, joined in name order by build.py (one shared scope).
const appDir = new URL("src/app/", root);
const template = readdirSync(appDir).filter(f => f.endsWith(".js")).sort().map(f => readFileSync(new URL(f, appDir), "utf8")).join("");
const glossary = JSON.parse(readFileSync(new URL("content/glossary.json", root), "utf8"));

// Return the source of a declaration starting at `start`, up to its matching closing brace.
function extract(start) {
  const i = template.indexOf(start);
  assert.ok(i >= 0, `not found in template: ${start}`);
  const open = template.indexOf("{", i);
  let depth = 0;
  for (let j = open; j < template.length; j++) {
    if (template[j] === "{") depth++;
    else if (template[j] === "}" && --depth === 0) {
      const end = template.slice(j + 1).match(/^\)\(\);|^;|/)[0].length;
      return template.slice(i, j + 1 + end);
    }
  }
  throw new Error("unbalanced: " + start);
}

const ctx = { DATA: { glossary } };
vm.createContext(ctx);
vm.runInContext([
  template.match(/const esc = .*\n/)[0],
  template.match(/const reEsc = .*\n/)[0],
  extract("const MATCH = (() =>"),
  extract("function findTerms(text)"),
  extract("function cvss31(v, v30 = false)"),
  template.match(/const cvssSeverity = .*\n/)[0],
  template.match(/const parseVector = .*\n/)[0],
  extract("function decodeVector(vec)"),
  template.match(/const CVSS_METRICS = \[[\s\S]*?\n\];\n/)[0],
  template.match(/const CVSS4_METRICS = \[[\s\S]*?\n\];\n/)[0],
  extract("function readVector(str)"),
  template.match(/const CVSS_GROUPS = \[[\s\S]*?\n\];\n/)[0],
  extract("function cvssPlain(p)"),
  extract("function markText(text, terms)"),
  "this.api = { findTerms, cvss31, cvssSeverity, parseVector, decodeVector, readVector, markText, CVSS_GROUPS, cvssPlain };",
].join("\n"), ctx);
const { findTerms, cvss31, cvssSeverity, parseVector, decodeVector, readVector, markText, CVSS_GROUPS, cvssPlain } = ctx.api;
// Copy results out of the vm sandbox: its arrays have a different prototype, which strict deep-equal rejects.
const terms = text => JSON.parse(JSON.stringify(findTerms(text).map(h => [text.substr(h.i, h.len), h.id])));

test("CVSS 3.1 scores match the official calculator", () => {
  const cases = {
    "AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H": 9.8,
    "AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N": 5.4,
    "AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H": 7.8,
    "AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H": 10.0,
    "AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N": 5.9,
    "AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N": 0,
  };
  for (const [vec, score] of Object.entries(cases)) assert.equal(cvss31(parseVector(vec)), score, vec);
  assert.equal(cvssSeverity(9.8), "Critical");
  assert.equal(cvssSeverity(5.4), "Medium");
  assert.equal(cvssSeverity(0), "None");
});

test("glossary matches whole words, prefers the longest alias", () => {
  assert.deepEqual(terms("Critical vulnerability in SMA 1000 appliances"), [["SMA 1000", "sonicwall-sma"], ["appliances", "appliance"]]);
  assert.deepEqual(terms("SonicWall SMA hit by SSRF"), [["SonicWall", "sonicwall"], ["SMA", "sonicwall-sma"], ["SSRF", "ssrf"]]);
  assert.deepEqual(terms("Volt Typhoon targets routers"), [["Volt Typhoon", "volt-typhoon"], ["routers", "router"]]);
});

test("glossary respects case and word boundaries", () => {
  assert.deepEqual(terms("the bot was a robot"), []);                 // 'bot' isn't an alias; no partial matches
  assert.deepEqual(terms("SMASHED records, smashing results"), []);   // 'SMA' must be a whole word
  assert.deepEqual(terms("Attackers used an RCE."), [["RCE", "rce"]]);
  assert.deepEqual(terms("rce lowercase is not the acronym"), []);    // uppercase aliases are case-sensitive
  assert.deepEqual(terms("New infostealers spotted"), [["infostealers", "infostealer"]]);
});

test("glossary: acronym plurals match, without swallowing a different acronym", () => {
  assert.deepEqual(terms("Two VLANs and three IPs"), [["VLANs", "vlan"], ["IPs", "ip-address"]]);
  assert.deepEqual(terms("An IPS blocks it"), [["IPS", "ids-ips"]]);     // exact alias wins over IP + s
  assert.deepEqual(terms("Root CAs sign certificates"), [["CAs", "ca"], ["certificates", "certificate"]]);
  assert.deepEqual(terms("FIN7 struck again"), []);                      // FIN must be a whole word
});

test("researcher placeholder names match via regex", () => {
  assert.deepEqual(terms("Group UNC3944 and Storm-0501 return"), [["UNC3944", "scattered-spider"], ["Storm-0501", "unc"]]);
});

test("CVSS vector decodes into plain English", () => {
  const lines = decodeVector("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H");
  assert.ok(lines[0].includes("over the network"));
  assert.ok(lines.includes("No login is needed."));
  assert.ok(lines.at(-1).includes("read sensitive data, change or plant data and crash or shut down the service"));
  assert.equal(decodeVector(null), null);
});

// Two versions of one exam: a saved choice wins, someone already practising stays on the older one, everyone else gets the
// current one, and once the older one retires it's never chosen.
test("exam versions: who sees which", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext([template.match(/const openVersions = .*\n/)[0], template.match(/function versionFor[\s\S]*?\n}\n/)[0], "this.api = { versionFor };"].join("\n"), c);
  const vs = ["security-plus", "security-plus-v8"].map(f => JSON.parse(readFileSync(new URL(`content/certs/${f}.json`, root), "utf8")));
  const pick = (saved, studied, today) => c.api.versionFor(vs, { saved, studied, today });
  assert.equal(pick(undefined, false, "2026-12-23"), "security-plus-v8", "someone new gets the current version");
  assert.equal(pick(undefined, true, "2026-12-23"), "security-plus", "someone part-way through stays where they are");
  assert.equal(pick("security-plus-v8", true, "2026-12-23"), "security-plus-v8", "their own choice wins");
  assert.equal(pick("security-plus", false, "2027-06-11"), "security-plus", "SY0-701 can be taken on its last day");
  assert.equal(pick("security-plus", true, "2027-06-12"), "security-plus-v8", "after that everyone moves on");
  assert.equal(pick("<b>", false, "2026-12-23"), "security-plus-v8", "an unknown version is ignored");
});

// Progress is untrusted (browser storage, restored files): cleanProgress must drop junk and neutralise HTML.
test("progress: restored or stored data is cleaned before use", () => {
  const pctx = {};
  vm.createContext(pctx);
  vm.runInContext([
    template.match(/const FRESH = .*\n/)[0],
    extract("function cleanProgress(src)"),
    template.match(/const restoreProgress = .*\n/)[0],
    "this.api = { cleanProgress, restoreProgress };",
  ].join("\n"), pctx);
  const { cleanProgress, restoreProgress } = pctx.api;
  const evil = '<img src=x onerror=alert(1)>';
  const p = cleanProgress({ xp: 42.6, log: [{ d: "2026-10-15", why: "Lab", n: evil }, "junk", null], done: "nope", intro: 1, hacked: evil });
  assert.equal(p.xp, 43);
  assert.equal(p.log.length, 1);
  assert.equal(p.log[0].n, 0, "a non-number XP value becomes 0, never markup");
  assert.equal(typeof p.done, "object");
  assert.equal(p.hacked, undefined, "unknown fields are dropped");
  const m = cleanProgress({ xp: 1, mocks: { "network-plus": [{ d: evil, score: evil, total: 20 }, "junk"], [evil]: [{ score: 1, total: 1 }], "security-plus": "nope" } });
  assert.deepEqual(Object.keys(m.mocks), ["network-plus"], "only well-formed cert ids with lists survive");
  assert.equal(m.mocks["network-plus"].length, 1);
  assert.equal(m.mocks["network-plus"][0].score, 0, "a non-number score becomes 0, never markup");
  assert.equal(m.mocks["network-plus"][0].d.length, 10, "dates are cut short");
  assert.equal(Object.keys(cleanProgress({ xp: 1 }).mocks).length, 0, "older saves without mocks still load");
  const pm = cleanProgress({ xp: 1, mocks: { "security-plus": [{ d: "2026-11-15", score: 8, total: 10, practice: evil }, { d: "2026-11-15", score: 18, total: 20, practice: 0 }] } });
  assert.deepEqual(pm.mocks["security-plus"].map(x => x.practice), [1, undefined], "the practice flag is 1 or absent, never text");
  const pref = p => JSON.parse(JSON.stringify(cleanProgress({ xp: 1, mockPrefs: p }).mockPrefs));
  assert.deepEqual(pref({ n: 45, timed: false, feedback: "each", extra: evil }), { n: 45, timed: false, feedback: "each" }, "mock options keep only known fields");
  assert.deepEqual(pref({ n: evil, timed: "no", feedback: evil }), {}, "bad mock options fall back to the defaults");
  assert.deepEqual(pref({ n: 9999 }), {}, "a length beyond a full exam is dropped");
  assert.deepEqual(JSON.parse(JSON.stringify(cleanProgress({ xp: 1 }).mockPrefs)), {}, "older saves without mock options still load");
  const ag = cleanProgress({ xp: 1, agency: { "shift-01": { d: evil, best: 999, total: "6", own: "yes" }, [evil]: { best: 1 }, "shift-02": "nope", "shift-03": [1], "shift-04": { best: 3, total: 6, own: true } } });
  assert.deepEqual(JSON.parse(JSON.stringify(ag.agency)), { "shift-01": { d: evil.slice(0, 10), best: 20, total: 6, own: false }, "shift-04": { d: "", best: 3, total: 6, own: true } }, "agency results are clamped numbers, a short date and whether it was done on your own");
  assert.equal(Object.keys(cleanProgress({ xp: 1 }).agency).length, 0, "older saves without agency still load");
  const ed = cleanProgress({ xp: 1, examDates: { "security-plus": "2027-01-12", "network-plus": evil, [evil]: "2027-01-01", "pentest-plus": 20270101 } });
  assert.deepEqual(JSON.parse(JSON.stringify(ed.examDates)), { "security-plus": "2027-01-12" }, "exam dates keep only cert ids with real dates");
  assert.deepEqual(JSON.parse(JSON.stringify(cleanProgress({ xp: 1 }).examDates)), {}, "older saves without exam dates still load");
  const cv = cleanProgress({ xp: 1, certVersion: { "security-plus": "security-plus-v8", a: evil, [evil]: "x", b: 3 } });
  assert.deepEqual(JSON.parse(JSON.stringify(cv.certVersion)), { "security-plus": "security-plus-v8" }, "a chosen exam version is a plain id");
  const pb = cleanProgress({ xp: 1, pbq: { "np-pbq-ports": 75, "sp-pbq-firewall": 140, "pt-pbq-scope": -5, "np-pbq-subnet": "88.6", [evil]: 50, "x-bad": "<b>", "y-bad": null, "z-bad": true } });
  assert.deepEqual(JSON.parse(JSON.stringify(pb.pbq)), { "np-pbq-ports": 75, "sp-pbq-firewall": 100, "pt-pbq-scope": 0, "np-pbq-subnet": 89 }, "PBQ best scores are whole percentages for plain ids");
  assert.deepEqual(JSON.parse(JSON.stringify(cleanProgress({ xp: 1 }).pbq)), {}, "older saves without PBQs still load");
  // Python workshop steps (5 Dec audit, H3): step id -> a short date; anything else is dropped.
  const py = cleanProgress({ xp: 1, python: { hello: "2026-12-05", loops: true, [evil]: "2026-12-05", "Bad-Id": "x", lists: { a: 1 }, errors: evil } });
  assert.deepEqual(JSON.parse(JSON.stringify(py.python)), { hello: "2026-12-05", loops: 1, errors: evil.slice(0, 40) }, "workshop steps are plain ids with a date or flag");
  assert.deepEqual(JSON.parse(JSON.stringify(cleanProgress({ xp: 1 }).python)), {}, "older saves without the workshop still load");
  assert.deepEqual(JSON.parse(JSON.stringify(cleanProgress({ xp: 1, python: "nope" }).python)), {});
  // Review deck (spaced repetition): each card is clamped to sane numbers; junk shapes are dropped.
  const rev = cleanProgress({ xp: 1, review: { http: { e: "2.9", i: 999, due: 1234.7, reps: "3" }, [evil]: { e: 5, i: 2, due: 1, reps: 1 }, bad: "nope", arr: [1] } });
  assert.deepEqual(JSON.parse(JSON.stringify(rev.review.http)), { e: 2.9, i: 365, due: 1235, reps: 3 }, "review cards are clamped numbers");
  assert.ok(rev.review[evil].e <= 3 && rev.review[evil].e >= 1.3, "ease stays in band even for an odd key");
  assert.equal(rev.review.bad, undefined, "non-map review entries are dropped");
  assert.equal(Object.keys(cleanProgress({ xp: 1 }).review).length, 0, "older saves without review still load");
  const sh = cleanProgress({ xp: 1, stack: "abc", labSteps: { vlans: 5, hashing: [0, "a", {}] }, best: { phish: evil, quiz: "7", x: true } });
  assert.equal(sh.stack, null, "a stack that isn't a list is dropped (the home page maps it)");
  assert.deepEqual(JSON.parse(JSON.stringify(sh.labSteps)), { hashing: [0, "a"] }, "lab steps are lists of ids");
  assert.deepEqual(JSON.parse(JSON.stringify(sh.best)), { quiz: 7 }, "best scores are numbers, never markup");
  assert.deepEqual(cleanProgress({ xp: 1, stack: ["a", 2, "b"] }).stack, ["a", "b"]);
  // Records of what's been done keep only ids with a date or flag; a mission is a map of modes; question stats are numbers.
  const rec = cleanProgress({ xp: 1, done: { phishing: "2026-10-22", bad: { x: 1 }, list: [1], flag: true, n: 2 }, read: { "https://example.com/a?b=1": "2026-10-22" },
    missions: { dhcp: "x", dns: { practice: "2026-10-22", odd: {} }, [evil]: { guided: "2026-10-22" } }, exam: { "np-1.1-1": { r: "3", w: evil, last: 1 }, "np-1.1-2": "junk" } });
  assert.deepEqual(JSON.parse(JSON.stringify(rec.done)), { phishing: "2026-10-22", flag: 1, n: 2 }, "objects and lists aren't records");
  assert.ok(rec.read["https://example.com/a?b=1"], "stories are keyed by their link");
  assert.deepEqual(Object.keys(rec.missions).sort(), ["dns", evil].sort(), "a mission saved as text is dropped, so finishing it later still records");
  assert.deepEqual(JSON.parse(JSON.stringify(rec.missions.dns)), { practice: "2026-10-22" });
  assert.deepEqual(JSON.parse(JSON.stringify(rec.exam)), { "np-1.1-1": { r: 3, w: 0, last: 1 } }, "question stats are counts, never markup");
  assert.equal(Object.keys(cleanProgress({ xp: 1, done: Object.fromEntries(Array.from({ length: 6000 }, (_, i) => ["l" + i, "2026-10-22"])) }).done).length, 5000, "capped");
  assert.throws(() => cleanProgress({ xp: "lots" }));
  assert.throws(() => cleanProgress([1, 2]));
  assert.throws(() => restoreProgress({ progress: { xp: 1 } }), "files must say they come from patch-notes");
  assert.equal(restoreProgress({ app: "patch-notes", progress: { xp: 5 } }).xp, 5);
});

// The home page route map: stops snake left-right then right-left, turn on the outside, and fit the drawing.
const rctx = {};
vm.createContext(rctx);
// Whole top-level functions, up to the closing brace at the start of a line (routeLayout has braces in its parameters).
const fn = start => { const i = template.indexOf(start); assert.ok(i >= 0, start); return template.slice(i, template.indexOf("\n}\n", i) + 2); };
vm.runInContext([fn("function routeLayout(n, cols"), fn("function routePath(points, R)"), "this.api = { routeLayout, routePath };"].join("\n"), rctx);
const { routeLayout, routePath } = rctx.api;

test("route map: stops snake across rows and the road turns at the ends", () => {
  const L = routeLayout(11, 6);
  assert.equal(L.stops.length, 11);
  assert.deepEqual(JSON.parse(JSON.stringify(L.stops.slice(0, 6).map(s => s.row))), [0, 0, 0, 0, 0, 0]);
  assert.ok(L.stops[0].x < L.stops[5].x, "row 1 runs left to right");
  assert.equal(L.stops[6].x, L.stops[5].x, "row 2 starts under the end of row 1");
  assert.ok(L.stops[10].x < L.stops[6].x, "row 2 runs right to left");
  for (const s of [L.start, ...L.stops, L.finish]) assert.ok(s.x >= 0 && s.x <= 1000 && s.y > 0 && s.y < L.height, "everything inside the drawing");
  const d = routePath([L.start, ...L.stops, L.finish], L.R);
  assert.equal((d.match(/ A/g) || []).length, 1, "one row change, one turn");
  assert.match(d, new RegExp(` A${L.R} ${L.R} 0 0 1 `), "the first turn bulges right (clockwise)");
});

test("route map: a full last row sends the finish round the turn; phones use two stops a row", () => {
  const L = routeLayout(6, 6);
  assert.equal(L.finish.row, 1);
  assert.equal(L.finish.x, L.stops[5].x);
  const phone = routeLayout(6, 2, { W: 350, rowH: 145, R: 46, pad: 40 });
  assert.deepEqual(JSON.parse(JSON.stringify(phone.stops.map(s => s.row))), [0, 0, 1, 1, 2, 2]);
  for (const s of phone.stops) assert.ok(s.x - 60 >= 0 && s.x + 60 <= 350, "labels have room at phone width");
});

// The practice streak and the week dot strip, counted from the P.days map.
const sctx = {};
vm.createContext(sctx);
vm.runInContext([
  'const dateStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;',
  extract("function dayBack(str, n)"),
  extract("function streakInfo(days, today"),
  extract("function lastDays(days, n, today"),
  "this.api = { streakInfo, lastDays };",
].join("\n"), sctx);
const { streakInfo, lastDays } = sctx.api;
const plain = v => JSON.parse(JSON.stringify(v));  // streakInfo/lastDays build objects in the vm realm

test("streak: counts consecutive days, survives today until midnight, breaks on a gap", () => {
  const today = "2026-10-30";
  assert.deepEqual(plain(streakInfo({ "2026-10-28": 1, "2026-10-29": 1, "2026-10-30": 1 }, today)), { streak: 3, todayDone: true, alive: true });
  // Not practised yet today, but yesterday counted: the streak is still alive, counted up to yesterday.
  assert.deepEqual(plain(streakInfo({ "2026-10-28": 1, "2026-10-29": 1 }, today)), { streak: 2, todayDone: false, alive: true });
  // A missing day breaks it: only yesterday counts, the day before is a gap.
  assert.deepEqual(plain(streakInfo({ "2026-10-27": 1, "2026-10-29": 1 }, today)), { streak: 1, todayDone: false, alive: true });
  // Neither today nor yesterday: the streak is over.
  assert.deepEqual(plain(streakInfo({ "2026-10-25": 1 }, today)), { streak: 0, todayDone: false, alive: false });
  assert.deepEqual(plain(streakInfo({}, today)), { streak: 0, todayDone: false, alive: false });
});

test("tool paths open one stop at a time, and a finished stop stays open", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function toolStopOpen(done, i, tool, afterDone)") + "\nthis.f = toolStopOpen;", c);
  const open = c.f, done = [true, false, false];
  assert.equal(open(done, 2, false), true, "job paths are not gated");
  assert.equal(open(done, 0, true), true);
  assert.equal(open(done, 1, true), true, "the next undone stop is open");
  assert.equal(open(done, 2, true), false);
  assert.equal(open([true, true, true], 2, true), true, "a finished stop can be revised");
  assert.equal(open([false, false], 0, true, false), false, "a tool path that waits on another path stays shut");
  assert.equal(open([true, false], 0, true, false), true, "a stop already done stays open");
});

// Patch the companion only speaks when there's a reason: cards due, or a gentle home nudge; otherwise silence.
const pcx = {};
vm.createContext(pcx);
vm.runInContext(fn("function patchReasonFor({ due, path") + "\nthis.f = patchReasonFor;", pcx);
const patchReasonFor = pcx.f;
test("Patch: pops for review cards, nudges on the home page, stays silent otherwise", () => {
  assert.equal(patchReasonFor({ due: 3, path: "learn/passwords", todayDone: true }).href, "#review");
  assert.match(patchReasonFor({ due: 1, path: "today", todayDone: false }).text, /1 card ready/);
  assert.match(patchReasonFor({ due: 0, path: "today", todayDone: false }).text, /make a start/);
  assert.equal(patchReasonFor({ due: 0, path: "today", todayDone: true }), null);  // already practised
  assert.equal(patchReasonFor({ due: 0, path: "learn/passwords", todayDone: false }), null);  // not a hallway reason
});
test("Patch (14 Dec): an exam within three weeks, then carrying on away from home, in that order after due cards", () => {
  const exam = { name: "Security+", days: 9, href: "#cert-security-plus" }, resume = { why: "Next in IT Support (2 of 8 done)", label: "Networking", href: "#lesson-networking", trail: "it-support" };
  assert.equal(patchReasonFor({ due: 2, path: "learn", todayDone: true, exam, resume }).href, "#review", "due cards still come first");
  const e = patchReasonFor({ due: 0, path: "learn", todayDone: true, exam, resume });
  assert.match(e.text, /9 days to your Security\+ exam/); assert.equal(e.href, "#cert-security-plus");
  assert.match(patchReasonFor({ due: 0, path: "exams", todayDone: true, exam: { ...exam, days: 1 } }).text, /1 day to/);
  const today = patchReasonFor({ due: 0, path: "learn", todayDone: true, exam: { ...exam, days: 0 } });
  assert.match(today.text, /today/); assert.equal(today.href, undefined, "no homework on the day");
  assert.equal(patchReasonFor({ due: 0, path: "learn", todayDone: true, exam: { ...exam, days: 40 } }), null, "too far off to mention");
  const r = patchReasonFor({ due: 0, path: "learn", todayDone: true, resume });
  assert.equal(r.href, "#lesson-networking"); assert.equal(r.trail, "it-support"); assert.match(r.text, /^Next in IT Support/);
  assert.match(patchReasonFor({ due: 0, path: "today", todayDone: false, resume }).text, /make a start/, "home's hero already offers Carry on");
});
const scx = {};
vm.createContext(scx);
vm.runInContext(fn("function struggling(times, now") + "\nthis.f = struggling;", scx);
test("Patch notices a struggle: three misses within five minutes, not three spread over an hour", () => {
  const s = scx.f, now = 1e9;
  assert.equal(s([now - 1000, now - 500], now), false);
  assert.equal(s([now - 60000, now - 1000, now], now), true);
  assert.equal(s([now - 3600000, now - 1800000, now], now), false);
  assert.equal(s([now - 400000, now - 1000, now - 10, now], now), true);
});

test("week strip: last 7 days oldest first, today flagged, practised days marked", () => {
  const today = "2026-10-30";
  const w = lastDays({ "2026-10-28": 1, "2026-10-30": 1 }, 7, today);
  assert.equal(w.length, 7);
  assert.equal(w[0].date, "2026-10-24");
  assert.equal(w[6].date, "2026-10-30");
  assert.ok(w[6].isToday && !w[0].isToday);
  assert.deepEqual(plain(w.map(d => d.done)), [false, false, false, false, true, false, true]);
});

test("CVSS decoder: checks the vector, scores 3.0 and 3.1, decodes 4.0 without inventing a score", () => {
  const r = readVector("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H");
  assert.deepEqual([r.ok, r.version, r.score, r.severity], [true, "3.1", 10, "Critical"]);
  assert.equal(readVector("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:N/A:N").score, 6.5, "matches FIRST's calculator");
  assert.equal(readVector("CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H").score, 9.8);
  // By hand: exploitability 8.22 x 0.55 x 0.44 x 0.27 x 0.62 = 0.333, impact 6.42 x 0.22 = 1.412, total 1.745, rounded up 1.8.
  assert.equal(readVector("  (CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:N/I:N/A:L)  ").score, 1.8, "brackets and spaces are fine");
  const v4 = readVector("CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N");
  assert.deepEqual([v4.ok, v4.version, v4.score], [true, "4.0", null]);
  assert.match(v4.note, /FIRST/);
  assert.equal(readVector("AV:N/AC:L/Au:N/C:P/I:P/A:P").version, "2.0");
  assert.match(readVector("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H").error, /A is missing/);
  assert.match(readVector("CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H").error, /AV:X isn't a valid value/);
  assert.match(readVector("CVSS:3.1/AV:N/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H").error, /appears twice/);
  assert.equal(readVector("hello").ok, false);
});

test("the page's markText matches the engine's (one behaviour everywhere)", async () => {
  const engine = await import("../static/js/missions/engine.js");
  for (const [t, terms] of [['"GET /t" <b>', ["GET", "t"]], ["abcabc", ["bca", "ab"]], ["Failed password for root", ["failed password"]]]) assert.equal(markText(t, terms), engine.markText(t, terms));
});

// Numbered steps keep their numbers when done (a tick badge is added), so a list never reads 1, 2, ✓, 4.
test("numbered steps never swap their number for a tick", async () => {
  const { readdirSync, readFileSync: rf } = await import("node:fs");
  const files = [...readdirSync(new URL("../src/app/", import.meta.url)).map(f => new URL(`../src/app/${f}`, import.meta.url)),
    ...["labs/journey.js"].map(f => new URL(`../static/js/${f}`, import.meta.url))];
  for (const f of files) assert.doesNotMatch(rf(f, "utf8"), /\? "✓" : (i \+ 1|"\d")/, String(f));
});

// The calmer first-visit home page is only for people who haven't started.
test("home: BUILD is a visible destination and the Network Builder is the flagship entry", () => {
  const feature = extract("function buildHomeFeature() ");
  assert.match(feature, /href="#build"/);
  assert.match(feature, /href="#build-network-builder"/);
  assert.match(feature, /Network Builder/);
  assert.equal((template.match(/\$\{buildHomeFeature\(\)\}/g) || []).length, 2, "new and returning visitors both see BUILD");
});

test("guided Hopper journeys stay in the Network Engineer path, not lesson quick practice", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function lessonPracticeLabs(") + "\nthis.filterLabs = lessonPracticeLabs;", c);
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
  const visible = JSON.parse(JSON.stringify(c.filterLabs("networking", labs).map(l => l.id)));
  assert.ok(!visible.includes("finding-the-server"), "Hopper part 1 is not in lesson quick practice");
  assert.ok(!visible.includes("one-request"), "Hopper part 2 is not in lesson quick practice");
  assert.ok(visible.includes("network-builder"), "ordinary Networking practice remains available");
  assert.ok(visible.includes("cable-wiring"), "ordinary Networking practice remains available");
  const networkPath = paths.find(p => p.id === "network-engineer");
  const ids = networkPath.steps.map(s => s.id);
  assert.ok(ids.includes("finding-the-server"), "Hopper part 1 remains in the Network Engineer path");
  assert.ok(ids.includes("one-request"), "Hopper part 2 remains in the Network Engineer path");
  assert.ok(ids.indexOf("finding-the-server") > ids.indexOf("dns"), "Hopper starts after the foundation steps");
  assert.ok(ids.indexOf("one-request") > ids.indexOf("finding-the-server"), "Hopper part 2 follows part 1");
  assert.equal(labs.find(l => l.id === "finding-the-server").next, "one-request");
  assert.equal(labs.find(l => l.id === "one-request").prev, "finding-the-server");
});

test("Hopper journeys explain the fictional app and link to the foundations before the technical steps", () => {
  const journey = readFileSync(new URL("../static/js/labs/journey.js", import.meta.url), "utf8");
  assert.match(journey, /Same networking ideas, a different setting/);
  assert.match(journey, /fictional ride-booking app/);
  assert.match(journey, /introduction, not the whole prerequisite/);
  assert.match(journey, /href="#path-network-engineer"/);
  assert.match(journey, /href="#lesson-networking"/);
  assert.match(journey, /href="#build-network-builder"/);
  assert.match(journey, /Builds on part 1/);
  assert.match(journey, /href="#lab-finding-the-server"/);
});

test("home: a newcomer is someone with no XP and nothing finished", () => {
  const src = template.match(/const isNewcomer = \(\) => .*\n/)[0];
  const check = P => { const ctx = { count: o => Object.keys(o || {}).length }; vm.createContext(ctx); return vm.runInContext(`var P = ${JSON.stringify(P)}; ${src}; isNewcomer()`, ctx); };
  assert.equal(check({ xp: 0, done: {}, labs: {}, missions: {}, agency: {} }), true);
  assert.equal(check({ xp: 20, done: {}, labs: {}, missions: {}, agency: {} }), false, "a daily question answered counts as started");
  assert.equal(check({ xp: 0, done: {}, labs: {}, missions: {}, agency: { "shift-01": { best: 3 } } }), false);
});

// Regression: "Next" used to be the first unfinished step anywhere in the path, so two unfinished lessons
// (phishing, then passwords) pointed back at each other.
test("next step: goes forward through a path, and only goes back for skipped steps at the end", () => {
  const src = template.match(/const afterInPath = [\s\S]*?\n};\n/)[0];
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src + "; this.next = (...a) => JSON.stringify(afterInPath(...a));", ctx);
  const at = id => JSON.stringify({ step: steps.find(s => s.id === id), back: id === "a" });
  const steps = ["a", "b", "c", "d"].map(id => ({ type: "lesson", id, done: false }));
  assert.equal(ctx.next(steps, "lesson", "b"), at("c"), "b leads on to c, not back to a");
  steps[2].done = steps[3].done = true;
  assert.equal(ctx.next(steps, "lesson", "b"), at("a"), "with the rest done, it points at the skipped a");
  steps[0].done = true;
  assert.equal(ctx.next(steps, "lesson", "b"), undefined, "nothing left");
});

// 5 Dec full audit (A7, E6): optional side trips are shown on a path but never counted, offered next or needed to finish.
test("optional stops: not counted, not next, not needed to finish", () => {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(["const coreSteps", "const pathTally", "const nextCore"].map(k => template.match(new RegExp(k + " = .*\\n"))[0]).join("")
    + template.match(/const afterInPath = [\s\S]*?\n};\n/)[0]
    + "this.t = s => JSON.stringify(pathTally(s)); this.n = nextCore; this.a = (...x) => afterInPath(...x)?.step?.id;", ctx);
  const steps = [{ type: "lesson", id: "a", done: true }, { type: "path", id: "linux", optional: true, done: false }, { type: "lab", id: "b", done: false }];
  assert.equal(ctx.t(steps), JSON.stringify({ done: 1, total: 2 }));
  assert.equal(ctx.n(steps), 2, "the next stop skips the side trip");
  assert.equal(ctx.a(steps, "lesson", "a"), "b");
  steps[2].done = true;
  assert.equal(ctx.n(steps), -1, "finished without the side trip");
  assert.equal(ctx.a(steps, "lab", "b"), undefined);
});

test("feedback links: a GitHub issue form gets a title, any other form link is left as it is", () => {
  const line = template.match(/const feedbackHref = .*\n/)[0];
  const href = (feedback, what) => { const c = { DATA: { site: { feedback } } }; vm.createContext(c); vm.runInContext(line + "this.f = feedbackHref;", c); return c.f(what); };
  assert.equal(href("https://github.com/SamJ-01/patch-notes/issues/new?template=feedback.yml", "Lab X"),
    "https://github.com/SamJ-01/patch-notes/issues/new?template=feedback.yml&title=Feedback%3A%20Lab%20X");
  assert.equal(href("https://forms.gle/AbCdEf123", "Lab X"), "https://forms.gle/AbCdEf123");
  assert.equal(href("", "Lab X"), "");
});

test("the route bar: a page's place on a route, with the stops either side", () => {
  const c = {}; vm.createContext(c); vm.runInContext(extract("function trailStop(steps, hash)") + "\nthis.f = trailStop;", c);
  const steps = [{ href: "#lesson-a" }, { href: "#lab-b" }, { href: "#play" }];
  const at = h => JSON.parse(JSON.stringify(c.f(steps, h)));
  assert.deepEqual(at("#lesson-a"), { i: 0, prev: null, next: { href: "#lab-b" } });
  assert.deepEqual(at("#lab-b"), { i: 1, prev: { href: "#lesson-a" }, next: { href: "#play" } });
  assert.deepEqual(at("#play"), { i: 2, prev: { href: "#lab-b" }, next: null });
  assert.equal(c.f(steps, "#lab-zzz"), null, "a page that isn't a stop");
  assert.equal(c.f([], "#lesson-a"), null, "no route");
});

test("page history: going back to the page before pops it, so a back link never ping-pongs", () => {
  const src = template.match(/function noteCrumb\(h\) \{[\s\S]*?\n\}/)[0];
  const c = { sessionStorage: { setItem() {} }, crumbs: [] }; vm.createContext(c);
  vm.runInContext(src.replace("function noteCrumb", "this.note = function"), c);
  for (const h of ["#today", "#lesson-a", "#lab-b"]) c.note(h);
  assert.deepEqual([...c.crumbs], ["#today", "#lesson-a", "#lab-b"]);
  c.note("#lesson-a");   // back to the lesson
  assert.deepEqual([...c.crumbs], ["#today", "#lesson-a"], "the lab is popped, so the lesson's back link points home again");
  c.note("#lesson-a");   // a redraw of the same page
  assert.deepEqual([...c.crumbs], ["#today", "#lesson-a"]);
});

test("chart filters can be used from the keyboard, through the table under each chart", () => {
  const c = { esc: ctx.esc };
  vm.createContext(c);
  vm.runInContext([template.match(/const esc = .*\n/)[0], extract("function barPath("), extract("function rankChart(items, label, linkFn)"), "this.rankChart = rankChart;"].join("\n"), c);
  const html = c.rankChart([{ label: `Cross-site "scripting" <b>`, n: 3, id: "CWE-79" }], "Bug types", it => it.id.toLowerCase());
  const table = html.slice(html.indexOf("<table"));
  assert.match(table, /<button type="button" class="link-btn" data-chart-q="cwe-79" aria-label="Show CVEs for [^"]*">/, "each row's name is a button that carries the same filter as its bar");
  assert.ok(!table.includes("<b>") && !table.includes('"scripting"'), "labels are escaped");
  assert.ok(!c.rankChart([{ label: "Acme", n: 1 }], "Vendors").includes("<button"), "a chart with no filter stays a plain table");
});

test("practise filters: length bands and 'not done yet' (tools and games count as quick)", () => {
  const ctx2 = {}; vm.createContext(ctx2);
  vm.runInContext(extract("function practiseMatch(") + "; this.f = practiseMatch;", ctx2);
  const f = ctx2.f, any = { time: "any", todo: false };
  assert.ok(f({ min: 25 }, any) && f({}, any));
  assert.ok(f({ min: 10 }, { ...any, time: "quick" }) && !f({ min: 15 }, { ...any, time: "quick" }) && f({}, { ...any, time: "quick" }));
  assert.ok(f({ min: 15 }, { ...any, time: "mid" }) && !f({ min: 10 }, { ...any, time: "mid" }) && !f({ min: 25 }, { ...any, time: "mid" }));
  assert.ok(f({ min: 25 }, { ...any, time: "long" }) && !f({ min: 20 }, { ...any, time: "long" }));
  assert.ok(!f({ min: 5, done: true }, { ...any, todo: true }) && f({ min: 5, done: false }, { ...any, todo: true }));
});

test("pick up where you left off: only a known, unfinished activity is offered", () => {
  const c = { DATA: { labs: [{ id: "hashing", title: "Hashing" }, { id: "done-lab", title: "Done" }] }, P: { labs: { "done-lab": "2026-11-16" }, missions: {}, agency: {} },
    MISSION: id => (id === "dns" ? { title: "DNS" } : null), SHIFT: id => (id === "shift-01" ? { title: "Early shift" } : null), count: o => Object.keys(o || {}).length };
  vm.createContext(c);
  vm.runInContext(extract("function lastActivity(raw)") + "; this.f = lastActivity;", c);
  assert.equal(c.f("lab:hashing").href, "#lab-hashing");
  assert.equal(c.f("lab:done-lab"), null, "finished: not offered");
  assert.equal(c.f("mission:dns").label, "DNS");
  assert.equal(c.f("agency:shift-01").kind, "Agency shift");
  for (const bad of ["lab:nope", "lab:<img src=x>", "javascript:alert(1)", "agency:shift-01\nlab:x", "", null, "lesson:phishing"]) assert.equal(c.f(bad), null, String(bad));
});
test("carry on: the last unfinished activity first, then the next stop of the path you're on, else nothing", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function carryOnPick(last, paths, trail)") + "; this.f = carryOnPick;", c);
  const st = (id, done, optional) => ({ href: "#lesson-" + id, label: id, done, optional });
  const soc = { id: "soc", title: "Path to SOC Analyst", steps: [st("a", true), st("side", false, true), st("b", false), st("c", false)] };
  const it = { id: "it", title: "Path to IT Support", steps: [st("x", true), st("y", true), st("z", false)] };
  const fresh = { id: "net", title: "Path to Network Engineer", steps: [st("n", false)] };
  const done = { id: "basics", title: "Basics", steps: [st("q", true)], finished: true };
  const last = { href: "#lab-hashing", label: "Hashing", kind: "Lab" };
  assert.equal(c.f(last, [soc], "soc").href, "#lab-hashing", "an unfinished activity beats the path");
  assert.equal(c.f(last, [], null).trail, null);
  const most = c.f(null, [soc, it, fresh, done], null);
  assert.equal(most.href, "#lesson-z", "the path with the most stops done"); assert.equal(most.trail, "it"); assert.match(most.why, /2 of 3 done/);
  const on = c.f(null, [soc, it], "soc");
  assert.equal(on.href, "#lesson-b", "this visit's route first, skipping optional side trips"); assert.match(on.why, /1 of 3 done/);
  assert.equal(c.f(null, [fresh, done], null), null, "nothing started or everything finished: keep Start with the basics");
  assert.equal(c.f(null, [], "soc"), null);
});
test("safety notes: escaped, steps picked by lab kind, folds only when there is something to fold", () => {
  const safety = JSON.parse(readFileSync(new URL("content/safety.json", root), "utf8"));
  const c = { DATA: { safety: { ...safety, evil: { tone: "warn", title: "<b>x</b>", text: "<img src=x onerror=alert(1)>", more: { summary: "<i>s</i>", items: ["<script>"] } } } }, gloss: (t) => c.esc(t) };
  vm.createContext(c);
  vm.runInContext([template.match(/const esc = .*\n/)[0], template.match(/function safeNote\(key[\s\S]*?\n}\n/)[0], "this.esc = esc; this.f = safeNote;"].join("\n"), c);
  const vlan = c.f("sim", { how: "vlan" });
  assert.match(vlan, /data-safe="sim"/);
  assert.match(vlan, /Show me how/);
  assert.equal((vlan.match(/<li>/g) || []).length, safety.sim.how.vlan.length);
  assert.match(vlan, /On a phone:/);
  assert.doesNotMatch(c.f("sim"), /Show me how/, "no kind, no steps");
  assert.doesNotMatch(c.f("sim", { how: "nope" }), /Show me how/);
  assert.match(c.f("scan"), /class="safe-note warn"/);
  assert.match(c.f("scan"), /href="#lab-scope-roe"/);
  assert.doesNotMatch(c.f("cvss"), /<details/, "a one-line note has no fold");
  assert.equal(c.f("missing"), "");
  const evil = c.f("evil");
  assert.doesNotMatch(evil, /<img|<script|<b>x|<i>s/);
  // Compact (question labs): the title stays in view, the caution and further points fold under "Why"; nothing is lost.
  const small = c.f("attacklog", { compact: true });
  assert.match(small, /class="safe-note compact warn"/);
  assert.match(small, /<p><b>[^<]+<\/b><\/p>\s*<details><summary>Why<\/summary>/);
  assert.ok(small.includes(c.esc(safety.attacklog.more.summary)) && safety.attacklog.more.items.every(i => small.includes(c.esc(i))), "further points kept");
  assert.match(c.f("sim", { how: "vlan", compact: true }), /Show me how/, "a note with steps stays full");
  assert.doesNotMatch(c.f("evil", { compact: true }), /<img|<script|<b>x|<i>s/);
});

test("topic steps: a stage with several items lists them, with Previous and Next in list order", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext([template.match(/const esc = .*\n/)[0], extract('function loopItems(stage, here, label = "This topic\'s steps")'), "this.f = loopItems;"].join("\n"), c);
  const items = n => Array.from({ length: n }, (_, i) => ({ href: `#lab-x${i}`, title: `Lab <${i}>`, done: i === 0 }));
  assert.equal(c.f({ key: "experiment", items: items(1) }, "#lab-x0"), "", "one item: nothing to list");
  const two = c.f({ key: "experiment", items: items(2) }, "#lab-x0");
  assert.match(two, /aria-current="page">✓ Lab &lt;0&gt;/);
  assert.match(two, /href="#lab-x1">Lab &lt;1&gt;<\/a>/, "two: the other one is a chip");
  assert.doesNotMatch(two, /Next:/, "two: no Next button repeating the other chip");
  assert.match(c.f({ key: "experiment", items: items(3) }, "#lab-x0"), /href="#lab-x1">Next: Lab &lt;1&gt; ›/, "three or more: Next");
  assert.doesNotMatch(two, /<0>|<1>/, "titles are escaped");
  const long = c.f({ key: "experiment", items: items(14) }, "#lab-x13");
  assert.match(long, /14 of 14/);
  assert.match(long, /href="#lab-x0">Next: Lab &lt;0&gt; ›/, "Next wraps round at the end");
  assert.match(long, /href="#lab-x12" aria-label="Previous: Lab &lt;12&gt;"/);
  assert.match(long, /<details class="loop-all"><summary>All 14 experiments<\/summary>/);
  assert.match(c.f({ key: "diagnose", items: items(3) }, "#lab-x1", "Where this leaves the topic"), /aria-label="Where this leaves the topic: all cases"/, "the done card's copy has its own name");
  const grouped = c.f({ key: "experiment", items: items(3), group: "Bits <and> addresses" }, "#lab-x1");
  assert.match(grouped, /All 3 experiments in Bits &lt;and&gt; addresses:/, "a group names itself, escaped");
});

// 5 Dec audit E1: a lab in a group of two or more counts and lists only its group, so a networking lab doesn't open on
// "0/17"; a lab with no group, or alone in its group, sees the whole topic.
test("topic steps: a grouped lab sees only its group", () => {
  const c = {}; vm.runInNewContext(extract("const labGroup = ") + "\nthis.f = labGroup;", c);
  const labs = [{ id: "a", group: "G" }, { id: "b", group: "G" }, { id: "c", group: "H" }, { id: "d" }];
  assert.equal(c.f(labs, "#lab-a"), "G");
  assert.equal(c.f(labs, "#lab-c"), "", "alone in its group");
  assert.equal(c.f(labs, "#lab-d"), "");
  assert.equal(c.f(labs, "#lesson-networking"), "");
  assert.equal(c.f(labs, ""), "");
});

// 15 Dec: the lesson's Experiment step stays in one set. Opening a lab remembers that set; with nothing
// remembered, the lesson uses the first set in content order, and the first unfinished lab inside it.
test("experiment sets: the lesson stays in the last set, else the first", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext([
    template.match(/const esc = .*\n/)[0],
    extract("const labGroup = "),
    extract("function experimentSets("),
    extract("function experimentGroup("),
    extract("function groupChoices("),
    "this.group = experimentGroup; this.sets = experimentSets; this.choices = groupChoices;",
  ].join("\n"), c);
  const labs = [
    { id: "osi", group: "Ports and rules" }, { id: "ports", group: "Ports and rules" },
    { id: "bits", group: "Bits and addresses" }, { id: "sub", group: "Bits and addresses" },
    { id: "req", group: "How a request travels" }, { id: "dns", group: "How a request travels" },
  ];
  assert.equal(c.group(labs, "#lesson-networking", ""), "Ports and rules", "nothing remembered: first set in content order");
  assert.equal(c.group(labs, "#lesson-networking", "Bits and addresses"), "Bits and addresses");
  assert.equal(c.group(labs, "#lesson-networking", "gone"), "Ports and rules", "a set that no longer exists falls back");
  assert.equal(c.group(labs, "#lab-dns", "Ports and rules"), "How a request travels", "a lab page uses its own set");
  assert.equal(c.group(labs, "#lab-dns", ""), "How a request travels");
  const sets = c.sets(labs, id => id === "osi");
  assert.equal([...sets].map(s => s.name).join("|"), "Ports and rules|Bits and addresses|How a request travels");
  assert.equal(sets[0].href, "#lab-ports", "first unfinished lab in the set, not one already done");
  assert.equal(sets[0].done, 1);
  assert.equal(sets[1].href, "#lab-bits");
  const html = c.choices({ group: "Bits and addresses", groups: sets });
  assert.match(html, /aria-label="Experiment sets"/);
  assert.match(html, /class="chip on" href="#lab-bits">Bits and addresses/);
  assert.match(html, /href="#lab-ports">Ports and rules/);
  assert.equal(c.choices({ group: "Only", groups: [sets[0]] }), "", "one set: nothing to choose");
});

test("topic steps: a route hides the strip's Next, because the route bar has its own", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext([template.match(/const esc = .*\n/)[0], extract('function loopItems(stage, here, label = "This topic\'s steps")'), "this.f = loopItems; this.trailPath = () => ({ id: 'soc' });"].join("\n"), c);
  const items = Array.from({ length: 3 }, (_, i) => ({ href: `#lab-x${i}`, title: `Lab ${i}`, done: false }));
  assert.doesNotMatch(c.f({ key: "experiment", items, group: "Ports and rules" }, "#lab-x0"), /loop-next/, "on a route, no second Next");
  const long = Array.from({ length: 6 }, (_, i) => ({ href: `#lab-x${i}`, title: `Lab ${i}`, done: false }));
  assert.doesNotMatch(c.f({ key: "experiment", items: long }, "#lab-x1"), /loop-next/);
});

// The browser tab names the page (23 Dec audit: all 270 routes said just "Patch Notes").
const tcx = {}; vm.createContext(tcx);
vm.runInContext(template.match(/const HOME_TITLE = .*/)[0] + "\nthis.HOME = HOME_TITLE;\n" + fn("function titleFor(name, heading)") + "\nthis.f = titleFor;", tcx);
test("every page has its own title, from its name in the data or its heading", () => {
  assert.equal(tcx.f("SQL injection", "x"), "SQL injection · Patch Notes");
  assert.equal(tcx.f(null, "  Exam\n  prep "), "Exam prep · Patch Notes");
  for (const t of [tcx.f("Home", "x"), tcx.f("", "")]) assert.equal(t, tcx.HOME);
  assert.match(tcx.HOME, /^Patch Notes: /);
});

// Support page (23 Dec): the reason to give is what they've already used, and only a real page on a known service is ever linked.
const spcx = { DATA: { site: {} } }; vm.createContext(spcx);
vm.runInContext(template.match(/const supportHref = .*/)[0] + "\n" + fn("function supportUsed(p)") + "\nthis.h = supportHref; this.u = supportUsed;", spcx);
test("support: names what they have finished, and links only to a known payment service", () => {
  assert.equal(spcx.u({}), "");
  assert.equal(spcx.u({ done: { a: 1 } }), "1 lesson");
  assert.equal(spcx.u({ done: { a: 1, b: 1 }, labs: { c: 1 }, agency: { d: 1, e: 1 } }), "2 lessons, 1 lab and 2 shifts");
  assert.equal(spcx.h({ url: "https://ko-fi.com/patchnotes" }), "https://ko-fi.com/patchnotes");
  for (const url of ["", undefined, "http://ko-fi.com/x", "https://ko-fi.com.evil.example/x", "javascript:alert(1)", 'https://ko-fi.com/x"onclick=']) assert.equal(spcx.h({ url }), "", String(url));
  assert.equal(spcx.h(undefined), "");
});

// Patch as a guide (30 Nov): he no longer copies on-page hints; he says what a page is for and points at its help.
const hcx = {}; vm.createContext(hcx);
vm.runInContext(fn("function pageAbout(path") + "\n" + fn("function helpMenu(c = {})") + "\nthis.a = pageAbout; this.m = helpMenu;", hcx);
test("Patch's menu is what only he does: the page, the way to its help, due cards and what next", () => {
  const ids = c => JSON.parse(JSON.stringify(hcx.m(c).map(x => x[0])));
  assert.deepEqual(ids({ about: "x", helpHere: "Take me to the nearest hint", due: 2 }), ["about", "jump", "review", "next"]);
  assert.deepEqual(ids({ due: 0 }), ["next"]);
  assert.deepEqual(ids({ due: 0, tell: true }), ["next", "tell"], "on a lesson, lab or shift: I'm stuck comes last");
  assert.ok(hcx.m({ due: 1 })[0][1].includes("1 due card"));
  for (const bad of ["rule", "where", "hint", "quiz", "recap", "lead"]) assert.ok(!ids({ about: "x", helpHere: "y", due: 1 }).includes(bad), `${bad} is on the page itself now`);
});
test("Patch can say what every kind of page is for, in a short line with no em dashes", () => {
  const paths = ["today", "learn", "learn/networking", "learn/paths/soc", "learn/glossary", "learn/python", "missions", "missions/vlans", "agency", "agency/shift-01",
    "exams", "exams/security-plus", "exams/pbq/x", "tools/log-search", "build", "build/system-builder", "work", "service-desk", "news", "cves", "progress", "review", "careers", "play", "feedback"];
  for (const p of paths) { const t = hcx.a(p); assert.ok(t && t.split(" ").length <= 32, p); assert.doesNotMatch(t, /\u2014/, p); }
  assert.equal(hcx.a("nowhere"), "");
});

test("shuffled options keep their wrong-answer notes with them", () => {
  const src = template.match(/function shuffle\(arr[^\n]*\n/)[0] + template.match(/const mixOptions = [^\n]*\n/)[0];
  const c = {}; vm.createContext(c); vm.runInContext(src + "; this.mix = mixOptions;", c);
  const q = { options: ["a", "b", "c", "d"], answer: 2, notes: ["note a", "note b", null, "note d"] };
  for (let seed = 1; seed < 30; seed++) {
    let s = seed; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const m = c.mix(q, rand);
    m.options.forEach((o, i) => assert.equal(m.notes[i], o === "c" ? null : "note " + o));
    assert.equal(m.options[m.answer], "c");
  }
  assert.equal(c.mix({ options: ["x", "y"], answer: 0 }, Math.random).notes, undefined, "no notes, none added");
});

test("the CVSS builder's three plain questions cover all eight metrics once, and say the picks in words", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(CVSS_GROUPS.flatMap(g => g[2]).sort())), ["A", "AC", "AV", "C", "I", "PR", "S", "UI"]);
  const worst = cvssPlain({ AV: "N", AC: "L", PR: "N", UI: "N", S: "C", C: "H", I: "H", A: "H" });
  assert.equal(worst.reach, "Anyone on the internet, with no login, and nobody has to click anything.");
  assert.equal(worst.effort, "It works reliably, every time.");
  assert.equal(worst.damage, "They can read everything, change anything and take it down. It reaches beyond the vulnerable part (scope changed).");
  const mild = cvssPlain({ AV: "P", AC: "H", PR: "H", UI: "R", S: "U", C: "L", I: "N", A: "N" });
  assert.match(mild.reach, /hands on the device, with an admin account, but a victim has to click/);
  assert.equal(mild.damage, "They can read some data.");
  assert.equal(cvssPlain({ AV: "N", AC: "L", PR: "N", UI: "N", S: "U", C: "N", I: "N", A: "N" }).damage, "Nothing is read, changed or taken down.");
});

test("Python workshop help: every answer passes its own check, no shape does, and nudges hold no code", () => {
  const ctx = {};
  // Sliced by markers, not extract(): the help strings and the check's regexes contain braces.
  const from = template.indexOf("const PY_HELP = {"), to = template.indexOf("VIEWS.python = () => {");
  assert.ok(from > 0 && to > from, "PY_HELP and pyCheck sit together before VIEWS.python");
  vm.runInNewContext(template.slice(from, to) + "\nthis.PY_HELP = PY_HELP; this.pyCheck = pyCheck;", ctx);
  const { PY_HELP, pyCheck } = ctx;
  // The old workshop list (pn-python-completed, { id: true }) moves into P.python once, keeping earlier dates.
  const mig = vm.runInNewContext(template.slice(template.indexOf("const PY_TOPICS = ["), template.indexOf("const PY_HELP = {")) + template.slice(template.indexOf("function pyMigrate("), template.indexOf("\n{\n  let old = null;")) + "\npyMigrate", {});
  assert.deepEqual(JSON.parse(JSON.stringify(mig({ hello: true, loops: "yes", evil: true, lists: true }, { lists: "2026-11-30" }, "2026-12-05"))), { lists: "2026-11-30", hello: "2026-12-05" });
  assert.deepEqual(JSON.parse(JSON.stringify(mig(["hello"], {}, "2026-12-05"))), {});
  assert.deepEqual(JSON.parse(JSON.stringify(mig(null, { hello: "d" }, "x"))), { hello: "d" });
  // What real Python prints for each answer (checked by running them in the workshop; "Ada" typed at the input prompt).
  const OUT = { hello: "Hello, world!", variables: "London", input: "Hello Ada", conditions: "Pass", loops: "1\n2\n3\n4\n5",
    functions: "12", lists: "laptop\nrouter\nserver", dictionaries: "WEB-01", errors: "15" };
  assert.deepEqual(Object.keys(PY_HELP).sort(), Object.keys(OUT).sort(), "help for every exercise");
  for (const [id, h] of Object.entries(PY_HELP)) {
    const state = { code: h.answer, output: OUT[id], ran: true, inputValue: "Ada", debugSeen: true };
    assert.equal(pyCheck(id, state), true, `${id}: the answer shown must complete the exercise`);
    assert.equal(pyCheck(id, { ...state, code: h.shape }), false, `${id}: the shape alone must not`);
    assert.match(h.shape, /____/, `${id}: the shape has blanks`);
    assert.equal(pyCheck(id, { ...state, ran: false }), false, `${id}: code that wasn't run doesn't count`);
    for (const line of h.answer.split("\n").filter(l => l.trim().length > 6)) assert.ok(!h.nudge.includes(line.trim()), `${id}: hint 1 gives away "${line.trim()}"`);
    assert.ok(!/—/.test(h.nudge), `${id}: no em dash`);
  }
  assert.equal(pyCheck("errors", { code: PY_HELP.errors.answer, output: "15", ran: true, debugSeen: false }), false, "Debugging still needs the error seen first");
});

test("Learn's map: one stop per topic area with a dot per lesson, and the next lesson to do", () => {
  const ctx = {}; vm.runInNewContext(extract("function learnMap(") + "\nthis.f = learnMap;", ctx);
  const lessons = [{ id: "a", track: "T1", title: "A" }, { id: "b", track: "T1", title: "B" }, { id: "c", track: "T2", title: "C" }, { id: "d", track: "T3", title: "D" }];
  const m = ctx.f(lessons, { a: "2026-11-01", c: "2026-11-02" }, ["T1", "T2", "T3", "Empty"]);
  assert.deepEqual(m.stops.map(s => [s.track, s.done, s.total]), [["T1", 1, 2], ["T2", 1, 1], ["T3", 0, 1]], "an area with no lessons has no stop");
  assert.equal(m.next, "b", "the first lesson not done, in topic order");
  assert.deepEqual(m.stops[0].dots.map(d => d.done), [true, false]);
  assert.equal(m.stops[1].next, null, "a finished area has nothing next");
  assert.deepEqual([m.done, m.total], [2, 4]);
  assert.equal(ctx.f(lessons, { a: 1, b: 1, c: 1, d: 1 }, ["T1", "T2", "T3"]).next, null, "everything done: no next lesson");
});

test("Practise's featured activity: carry on first, then a starter pick, then the next in topic order", () => {
  const ctx = {}; vm.runInNewContext(extract("function practiseFeature(") + "\nthis.f = practiseFeature;", ctx);
  const items = [{ key: "lab:a", cat: "One", done: true, min: 5 }, { key: "lab:b", cat: "One", done: false, min: 5 },
    { key: "lab:c", cat: "Two", done: false, min: 8 }, { key: "tool:x", cat: "One", done: false }];
  assert.deepEqual({ ...ctx.f("lab:c", items, ["lab:a"], ["One", "Two"]) }, { key: "lab:c", why: "Pick up where you left off", cta: "Continue" });
  assert.equal(ctx.f("lab:a", items, ["lab:a", "lab:c"], ["One", "Two"]).key, "lab:c", "a finished last activity isn't offered; the first unfinished pick is");
  assert.equal(ctx.f(null, items, ["lab:a"], ["One", "Two"]).key, "lab:b", "picks all done: the next unfinished activity with a length, in topic order");
  assert.equal(ctx.f(null, items.map(i => ({ ...i, done: true })), ["lab:a"], ["One", "Two"]), null, "nothing left: no feature");
});

test("Practise groups the source taxonomy into stable learner-facing domains", () => {
  const ctx = {}; vm.runInNewContext(extract("const PRACTISE_CATEGORY =") + "\n" + extract("const practiseCategory =") + "\nthis.f = practiseCategory;", ctx);
  assert.equal(ctx.f("Networking"), "Networking & infrastructure");
  assert.equal(ctx.f("Network security"), "Networking & infrastructure");
  assert.equal(ctx.f("Identity"), "Identity & email");
  assert.equal(ctx.f("Web & cloud"), "Web & cloud security");
  assert.equal(ctx.f("Vulnerabilities"), "Web & cloud security");
  assert.equal(ctx.f("Cryptography"), "Security foundations");
  assert.equal(ctx.f("Governance"), "Governance & risk");
  assert.equal(ctx.f("Ethical hacking"), "Penetration testing");
  assert.equal(ctx.f("Windows"), "Windows", "already coherent source groups stay separate");
});

test("Practise surfaces the curated Attack & Defence, Network Engineer, SOC and OT journeys", () => {
  const source = readFileSync(new URL("src/app/07-labs.js", root), "utf8");
  assert.match(source, /Follow a learning journey/);
  for (const id of ["attack-defence", "network-engineer", "soc", "ot-security"]) assert.ok(source.includes(`"${id}"`), `${id} is a curated entry point`);
  assert.match(source, /p\.optional \? "Optional · simulations" : "Career pathway"/);
  assert.match(source, /href="#path-\$\{esc\(p\.id\)\}"/);
});

test("Exams' dials: the share of an exam's questions answered right last time", () => {
  const ctx = {}; vm.runInNewContext(extract("function examDial(") + "\nthis.f = examDial;", ctx);
  const qs = [{ id: "q1" }, { id: "q2" }, { id: "q3" }, { id: "q4" }];
  assert.deepEqual({ ...ctx.f(qs, {}) }, { right: 0, tried: 0, total: 4, pct: 0 });
  assert.deepEqual({ ...ctx.f(qs, { q1: { last: 1 }, q2: { last: 0 }, q3: { last: 1 } }) }, { right: 2, tried: 3, total: 4, pct: 50 });
  assert.equal(ctx.f([], {}).pct, 0, "an exam with no questions doesn't divide by zero");
});

test("a tool stop waits only for someone walking its own path (5 Dec: the A+ Core 2 route stopped at stop 2)", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function toolGateMode(gate, trail)") + "\nthis.f = toolGateMode;", c);
  const shut = { open: false, reason: "stop", path: { id: "windows" }, need: { href: "#lab-win-where", label: "Where am I?" } };
  assert.equal(c.f({ open: true }, null), "open");
  assert.equal(c.f(shut, "windows"), "shut", "on the Windows path, order holds");
  assert.equal(c.f(shut, "a-plus-core-2"), "soft", "from an exam route it opens with a note");
  assert.equal(c.f(shut, null), "soft", "from an exam page, Practise or a link it opens with a note");
  assert.equal(c.f({ ...shut, reason: "drill" }, null), "shut", "extra drills still wait for their path");
});

test("no shift is locked: every Agency shift is open from the start", () => {
  const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
  assert.deepEqual(paths.filter(p => p.shiftsAfter).map(p => p.id), [], "the owner's call, 5 Dec: open all shifts, show shift 1 as the start");
});

test("the first shift on a gated path is open from the start; the rest open after it or after the path", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function shiftUnlocked(id)") + "\n" + extract("function firstShiftOf(id)") + "\nthis.u = shiftUnlocked; this.f = firstShiftOf;", c);
  c.DATA = { paths: [{ id: "soc", shiftsAfter: "linux", steps: [{ type: "lesson", id: "x" }, { type: "agency", id: "s1" }, { type: "agency", id: "s2" }] }] };
  c.P = { agency: {}, paths: {} };
  assert.equal(c.u("s1"), true, "shift 1 is open for a new visitor");
  assert.equal(c.u("s2"), false, "shift 2 waits");
  assert.equal(c.u("s9"), true, "a shift on no gated path is open");
  assert.equal(c.f("s2"), "s1");
  c.P = { agency: { s1: { best: 3 } }, paths: {} };
  assert.equal(c.u("s2"), true, "working shift 1 opens the rest");
  c.P = { agency: {}, paths: { linux: "2026-11-29" } };
  assert.equal(c.u("s2"), true, "finishing Linux opens them too");
});

test("every lab question has a Stuck? ladder that ends on the answer, with help before it", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(extract("function stuckSteps(st)") + "\nthis.f = stuckSteps;", c);
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  let n = 0;
  for (const l of labs) for (const st of l.steps || []) {
    const seq = c.f(st); n++;
    assert.equal(seq.at(-1), "answer", `${l.id}: ${st.q}`);
    if (st.type === "choice" && st.options.length >= 3) assert.ok(seq.length >= 2, `${l.id}: help before the answer`);
    assert.ok(!seq.includes("where"), "Show me where has its own button on every question that has one (30 Nov: it showed twice)");
  }
  assert.ok(n > 300, `${n} questions checked`);
  assert.equal(JSON.stringify(c.f({ type: "choice", options: ["a", "b", "c"], answer: 0, hint: "h", where: "w" })), '["hint","rule","answer"]');
  assert.equal(JSON.stringify(c.f({ type: "text", answers: ["x"] })), '["answer"]');
});

// Documents read as documents (30 Nov): every doc lab parses without losing a word, "Show me where" lights a part of it,
// tables keep their columns, and code and logs stay monospaced.
test("doc labs read as documents: nothing lost, every 'Show me where' lights a part", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(template.match(/const DOC_ID = [^\n]*\n/)[0] + template.match(/const cutRow = [^\n]*\n/)[0] + extract("function docBlocks(text)")
    + "\nconst esc = s => String(s ?? '').replace(/[&<>\"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[ch]));"
    + extract("function markText(") + "\nconst gloss = (t) => esc(t);\n" + extract("function docHtml(blocks") + "\nthis.b = docBlocks; this.h = docHtml;", c);
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  const docs = labs.filter(l => l.artifact?.kind === "doc" && !l.artifact.mono);
  // 30 Nov: name-the-control, controls-what-was-missing and frameworks-which-fits became card sorts.
  assert.ok(docs.length >= 26, `${docs.length} documents`);
  const words = x => String(x).toLowerCase().match(/[a-z0-9£%]+/g) || [];
  for (const l of docs) {
    const blocks = JSON.parse(JSON.stringify(c.b(l.artifact.text)));
    const flat = JSON.stringify(blocks).toLowerCase();
    for (const w of words(l.artifact.text)) assert.ok(flat.includes(w), `${l.id}: "${w}" was lost`);
    const html = c.h(c.b(l.artifact.text), "", l.artifact.name);
    assert.doesNotMatch(html, /<pre|class="evidence"/, `${l.id}: no terminal box`);
    for (const st of l.steps || []) if (st.where) assert.match(c.h(c.b(l.artifact.text), st.where, l.artifact.name), /class="[^"]*\bhit\b/, `${l.id}: "${st.where}" lights nothing`);
  }
  const bc = JSON.parse(JSON.stringify(c.b(labs.find(l => l.id === "breach-clock").artifact.text)));
  assert.equal(bc[0].type, "title");
  assert.deepEqual(bc.filter(b => b.type === "item").map(b => b.id), ["E1", "E2", "E3", "E4"]);
  assert.deepEqual(bc.find(b => b.id === "E1").meta, ["Mon 7 Dec 17:40"]);
  const log = JSON.parse(JSON.stringify(c.b(labs.find(l => l.id === "cleanup-log").artifact.text))).find(b => b.type === "table");
  assert.equal(log.head[3], "What the testers did");
  assert.match(log.rows.at(-1)[3], /change CHG-2291/, "a wrapped line joins the column it sits under");
  for (const id of ["recon-script", "automation-script"]) assert.equal(labs.find(l => l.id === id).artifact.mono, true, `${id} is code: it stays monospaced`);
});


test("home role cards use distinct imagery for IT Support and Network Engineer", () => {
  const home = readFileSync(new URL("src/app/04-home.js", root), "utf8");
  const it = home.match(/id: "it-support"[^\n]*img: "([^"]+)"/);
  const net = home.match(/id: "network-engineer"[^\n]*img: "([^"]+)"/);
  assert.ok(it && net, "both role cards are defined");
  assert.notEqual(it[1], net[1], "role cards should not reuse the same image");
  const system = home.match(/title:"System builder"[^\n]*image:"img\/cards\/([^"/]+)\.webp"/);
  const security = home.match(/title:"Security builder"[^\n]*image:"img\/cards\/([^"/]+)\.webp"/);
  // 3 Dec: each builder got its own photo (dark room, no logos or text), as WebP like every card.
  assert.equal(system?.[1], "system-builder");
  assert.equal(security?.[1], "security-builder");
  for (const [, image] of [it, net, system, security]) assert.ok(existsSync(new URL(`static/img/cards/${image}.webp`, root)), `${image} image exists`);
});

// 5 Dec audit A9: the CVSS lab's feedback for a wrong metric is a question to ask of the scenario, never the value. Every
// metric has one, and none quotes a metric's own value labels (Network, Adjacent, Low, High...).
test("CVSS lab: every metric has a clue that asks a question without giving the value", () => {
  const c = {}; vm.runInNewContext(template.match(/const CVSS_METRICS = \[[\s\S]*?\n\];\n/)[0] + template.match(/const CVSS_CLUES = \{[\s\S]*?\n\};\n/)[0] + "\nthis.m = CVSS_METRICS; this.k = CVSS_CLUES;", c);
  assert.equal(JSON.stringify(Object.keys(c.k).sort()), JSON.stringify(c.m.map(([k]) => k).sort()));
  for (const [k, , opts] of c.m) {
    assert.match(c.k[k], /\?/, `${k}: the clue is a question`);
    for (const [, label] of opts) assert.ok(!c.k[k].includes(label), `${k}: the clue mustn't quote "${label}"`);
  }
});

test("Work hub: the next service desk line and Agency shift follow saved progress", () => {
  const labs = JSON.parse(readFileSync(new URL("content/labs.json", root), "utf8")).filter(l => l.kind === "helpdesk");
  const c = {}; vm.createContext(c);
  vm.runInContext(fn("function workStatus(") + "; this.w = workStatus;", c);
  const shifts = [{ id: "shift-01" }, { id: "shift-02" }];
  const fresh = c.w(labs, shifts, {}, {});
  assert.equal(fresh.desk.next.id, "service-desk-1"); assert.equal(fresh.desk.line, 1); assert.equal(fresh.agency.next.id, "shift-01");
  assert.equal(fresh.agency.rank, "Trainee analyst");
  const on = c.w(labs, shifts, { "service-desk-1": "2026-12-15" }, { "shift-01": { best: 3 } });
  assert.equal(on.desk.line, 2); assert.equal(on.desk.worked, 1); assert.equal(on.agency.next.id, "shift-02"); assert.equal(on.agency.rank, "Analyst, tier 1");
  const done = c.w(labs, shifts, Object.fromEntries(labs.map(l => [l.id, 1])), { "shift-01": 1, "shift-02": 1 });
  assert.equal(done.desk.next.id, "service-desk-1", "all done: start again at 1st line"); assert.equal(done.agency.worked, 2);
  assert.equal(c.w([], [], {}, {}).desk.next, null);
});

test("I'm stuck: one line, the page and what was pressed; nothing sent without words", () => {
  const you = readFileSync(new URL("src/app/08-you.js", root), "utf8");
  const c = {}; vm.createContext(c);
  const start = you.indexOf("function stuckBody("), end = you.indexOf("\n}\n", start) + 2;
  vm.runInContext(you.slice(start, end) + "; this.b = stuckBody;", c);
  assert.equal(c.b({ hash: "#lab-vlans", title: "VLANs", text: "   " }), null);
  assert.equal(c.b(), null);
  const b = c.b({ hash: "#lab-vlans", title: "Split the office\n with VLANs", where: "Hint (in Objective 2)", text: "  which port?  ", width: 390 });
  assert.equal(b._subject, "Patch Notes: stuck on Split the office with VLANs");
  assert.equal(b["What they said"], "which port?"); assert.equal(b.Page, "#lab-vlans"); assert.equal(b.Screen, "Phone");
  assert.equal(b["Last pressed"], "Hint (in Objective 2)");
  assert.deepEqual(Object.keys(c.b({ hash: "#x", text: "a" })).sort(), ["Page", "Title", "What they said", "_subject"].sort(), "no empty extras");
  assert.equal(c.b({ hash: "#x", text: "y".repeat(900), width: 1400 })["What they said"].length, 500);
  assert.equal(c.b({ hash: "#x", text: "a", width: 1400 }).Screen, "Laptop or desktop");
  assert.match(you, /const STUCK_RE = \/\^#\(lesson\|lab\|mission\|agency\|pbq\|build\)-\//, "lessons, labs, missions, shifts, PBQs and builders");
});

test("service desk hub: the ladder follows saved progress, and ticket text is escaped", () => {
  const labs = JSON.parse(readFileSync(new URL("content/labs.json", root), "utf8")).filter(l => l.kind === "helpdesk");
  const c = { esc: s => String(s ?? "").replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`), safeNote: () => "" };
  vm.createContext(c);
  vm.runInContext(extract("const DESK_LINES = {") + "\n" + template.slice(template.indexOf("const DESK_SAY = ["), template.indexOf("\n];", template.indexOf("const DESK_SAY = [")) + 3) + "\n" + fn("function deskStatus(") + "\n" + fn("function deskHubHtml(") + "; this.st = deskStatus; this.html = deskHubHtml; this.say = DESK_SAY; this.lines = DESK_LINES;", c);
  assert.deepEqual(labs.map(l => l.line).sort(), [1, 2, 3], "one lab per support line");
  const fresh = c.st(labs, {}, {});
  assert.equal(fresh.next.line, 1); assert.equal(fresh.rank, "Trainee"); assert.equal(fresh.worked, 0);
  // Part-way through 1st line: closed tickets counted, unknown or tampered ids ignored.
  const one = labs.find(l => l.line === 1), part = c.st(labs, { [one.id]: [one.tickets[0].id, "nope", one.tickets[0].id], "service-desk-2": "x" }, {});
  assert.equal(part.lines[0].closed, 1); assert.equal(part.lines[1].closed, 0);
  const after = c.st(labs, {}, { [one.id]: "2026-12-09" });
  assert.equal(after.next.line, 2); assert.equal(after.rank, c.lines[1].job);
  const all = c.st(labs, {}, Object.fromEntries(labs.map(l => [l.id, "2026-12-09"])));
  assert.equal(all.next.line, 1, "all worked: back to the start"); assert.equal(all.rank, c.lines[3].job);
  // Every interview line belongs to a real line, and every line has at least one.
  for (const n of [1, 2, 3]) assert.ok(c.say.some(([l]) => l === n), `line ${n} has a talking point`);
  for (const [, text] of c.say) assert.ok(!/—/.test(text), "no em dashes");
  const evil = structuredClone(labs); evil[0].tickets[0].title = "<img src=x onerror=alert(1)>"; evil[0].card = "<script>x</script>";
  const out = c.html(evil, c.st(evil, {}, {}));
  assert.ok(!/<img src=x|<script>/.test(out), "escaped");
  for (const l of labs) assert.ok(out.includes(`href="#lab-${l.id}"`), `links ${l.id}`);
});
