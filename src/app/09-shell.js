/* ---------- status bar ---------- */
function renderStatus() {
  const bar = $("statusbar"); if (!bar) return;
  document.body.classList.add("has-status");
  const r = rank(), mode = parseRoute().tab;
  bar.innerHTML = `<span class="mode">${esc(mode)}</span>
    <span class="live">updated ${esc(DATA.meta.generated)}</span>
    <span class="grow"></span>
    <span class="lvl">uid=${esc(r.name)} · ${P.xp} xp</span>
    <span><button type="button" data-cmd="help">? help</button></span>`;
}

/* ---------- flags (CTF) ---------- */
const FLAG_HASHES = ['8e56d2c0ff602c062fe196851ca7e6d98494aeb046610bd39a249636f73d638d', '82bca24faea43b9cb01f070becad83ea46445f0b53ab5fe7cd2c408e54ce3563', '3cf31ccd9563cd1d76c9ef4da9fe5584181a561e662d66a1ad30bc6a57bafc5e'];
const FLAG_INFO = [
  { name: "Recon", hint: "Every web page has a source. Attackers read it first, and so should you.",
    how: ["On a computer, press Ctrl+U (Windows, Linux) or Option+Cmd+U (Mac). Safari: turn on Settings > Advanced > Show features for web developers first.",
      "A new tab opens with the page's HTML: the raw text your browser turns into this page.",
      "Press Ctrl+F (Cmd+F on a Mac) and search for flag{ (with the curly bracket). The first match is a comment at the very top, above the page's styles.",
      "Copy everything from flag{ to } and paste it in the box below."],
    phone: "On Android Chrome, type view-source: in front of the address. iPhones can't view source; use a computer." },
  { name: "Developer tools", hint: "Developers leave notes in the browser console. This one is base64-encoded, so it needs decoding.",
    how: ["On a computer, press F12 (or Ctrl+Shift+J on Windows, Option+Cmd+J on a Mac) and choose the Console tab.",
      "Look for the PATCH//NOTES message. It has a scrambled-looking line of letters and numbers: that's base64.",
      "Base64 isn't secret, just encoded. Paste it into CyberChef with the From Base64 recipe, or type atob(\"the letters\") in the console yourself.",
      "Paste the result in the box below. (Typing your own atob is fine. Never paste code someone else gives you.)"],
    phone: "Phones don't have a console. Use a computer for this one." },
  { name: "Old-school crypto", hint: "Something at the very bottom of every page has been scrambled with ROT13, a cousin of the 2,000-year-old Caesar cipher.",
    how: ["Scroll to the very bottom of this page, below the footer links. You'll see a line starting rot13 //.",
      "ROT13 swaps each letter for the one 13 places along the alphabet: a becomes n, n becomes a. Doing it twice gets you back where you started.",
      "Decode the part in curly brackets, either by hand or with CyberChef's ROT13 recipe. synt becomes flag.",
      "Paste the decoded flag{...} in the box below."],
    phone: "This one works on a phone too." },
];
async function checkFlag(input) {
  const f = String(input || "").trim();
  if (!/^flag\{[^}]+\}$/.test(f)) return { ok: false, msg: "That doesn't look like a flag. Flags look like flag{something}." };
  if (!crypto?.subtle) return { ok: false, msg: "Can't verify flags here (this browser context has no Web Crypto)." };
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(f));
  const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  const i = FLAG_HASHES.indexOf(hex);
  if (i < 0) return { ok: false, msg: "Wrong flag. Keep hunting." };
  P.flags = P.flags || {};
  if (P.flags[i]) return { ok: true, msg: `Flag ${i + 1} (${FLAG_INFO[i].name}) already captured.` };
  P.flags[i] = todayStr(); award(50, `Flag ${i + 1} captured`);
  if (count(P.flags) === 3) celebrate("All flags captured!", "CTF complete");
  return { ok: true, msg: `Flag ${i + 1} captured: ${FLAG_INFO[i].name}. +50 XP. We checked it by comparing SHA-256 hashes, so the answers aren't stored in this page.` };
}
try {
  console.log("%cStop.", "font: 700 28px sans-serif; color: #FF5470", "\nIf someone told you to paste something here, don't. Code pasted into the console runs as you (\"self-XSS\").\nOn sites with accounts it can take over your login. Typing your own commands to learn is fine.");
  console.log("%cPATCH//NOTES", "font: 700 22px monospace; color: #3FE0E8", "\nLooking around in DevTools? Good instinct.\nFlag 2 of 3, base64-encoded: ZmxhZ3tkM3Z0MDBsc19hcjNfeTB1cl9mcjEzbmR9\nDecode it with atob(\"...\") and submit it: press / on the page, then type submit flag{...}");
} catch (e) {}

/* ---------- command palette ---------- */
const cmdk = $("cmdk"), cmdIn = $("cmdk-input"), cmdOut = $("cmdk-out");
let cmdLog = [], cmdSel = 0, cmdItems = [], sudoTried = false;
const SECTIONS = [["today", "Daily briefing"], ["news", "Security news, explained"], ["cves", "CVE Radar"], ["build", "Build: interactive workspaces"], ["learn", "Lessons & paths"], ["exams", "Exam prep: Network+, Security+ and PenTest+"], ["glossary", "Glossary A–Z"], ["missions", "Practise: missions & labs"], ["work", "Work: the service desk and the Agency"], ["service-desk", "The service desk: 1st, 2nd and 3rd line tickets"], ["agency", "PATCH//AGENCY: SOC shifts"], ["play", "Games & flag hunt"], ["careers", "Career paths & resources"], ["progress", "Your XP, badges & level"], ["review", "Review: spaced repetition"], ["stack", "Am I affected? (your tech)"]];
const HELP = [
  ["help", "show this list"], ["ls", "list sections"], ["cd <section>", "go to a section, e.g. cd news"],
  ["open <lesson>", "open a lesson, e.g. open ransomware"], ["define <term>", "explain a term, e.g. define rce"],
  ["mission <name>", "open a mission, e.g. mission dhcp"], ["lab <name>", "open a lab, e.g. lab log"], ["subnet <ip/cidr>", "subnet calculator, e.g. subnet 10.0.0.0/22"], ["path <name>", "open a learning path, e.g. path soc"], ["news <words>", "search headlines"], ["cve <id|product>", "search the CVE radar"], ["whoami", "your level, XP and progress"],
  ["flags", "hints for the 3 hidden flags"], ["submit flag{...}", "check a flag"], ["clear", "clear this screen"], ["exit", "close (or Esc)"],
];
function openCmd(prefill = "", run = false) {
  if (cmdk.hidden) cmdReturn = document.activeElement !== document.body ? document.activeElement : null;
  cmdk.hidden = false; closePop();
  cmdIn.value = prefill; cmdIn.focus();
  if (run) { runCmd(prefill); cmdIn.value = ""; }
  drawCmd();
}
let cmdReturn = null;
function closeCmd() { if (cmdk.hidden) return; cmdk.hidden = true; if (cmdReturn && cmdReturn.isConnected) cmdReturn.focus(); cmdReturn = null; }
function say(text, cls = "") { cmdLog.push({ text, cls }); if (cmdLog.length > 60) cmdLog.shift(); }
function searchAll(q) {
  q = q.toLowerCase(); const out = [];
  const hit = (str) => str.toLowerCase().includes(q);
  SECTIONS.forEach(([id, label]) => { if (hit(id) || hit(label)) out.push({ k: "section", t: label, h: "#" + id, go: () => go(id) }); });
  DATA.missions.forEach(m => { if (hit(m.title) || hit(m.topic) || hit(m.summary)) out.push({ k: "mission", t: m.title, h: m.minutes + " min", go: () => go("mission-" + m.id) }); });
  (DATA.agency || []).forEach(sh => { if (hit(sh.title) || hit("agency soc shift") || hit(sh.summary)) out.push({ k: "mission", t: "PATCH//AGENCY: " + sh.title, h: sh.minutes + " min", go: () => go("agency-" + sh.id) }); });
  if (hit("email header checker spf dkim dmarc phishing analyse")) out.push({ k: "lab", t: "Email header checker", h: "tool", go: () => go("headers-check") });
  if (hit("log search auth.log access log grep ssh nginx apache")) out.push({ k: "lab", t: "Log search", h: "tool", go: () => go("log-search") });
  if (hit("cvss decoder vector score severity")) out.push({ k: "lab", t: "CVSS decoder", h: "tool", go: () => go("cvss-decode") });
  DATA.labs.forEach(l => { if (hit(l.title) || hit(l.skill)) out.push({ k: "lab", t: l.title, h: l.minutes + " min", go: () => go("lab-" + l.id) }); });
  DATA.paths.forEach(p => { if (hit(p.title) || hit(p.id)) out.push({ k: "path", t: p.title, h: p.steps.length + " steps", go: () => go("path-" + p.id) }); });
  DATA.lessons.forEach(l => { if (hit(l.title) || hit(l.id) || hit(l.hook)) out.push({ k: "lesson", t: l.title, h: l.minutes + " min", go: () => go("lesson-" + l.id) }); });
  DATA.glossary.forEach(g => { if (hit(g.term) || g.aliases.some(hit)) out.push({ k: "term", t: g.term, h: g.kind, go: () => define(g.id) }); });
  if (/^cve-\d{4}-\d+$/i.test(q)) out.push({ k: "cve", t: q.toUpperCase(), h: "radar", go: () => { RS.q = q; RS.prio = "all"; go("cves"); } });
  DATA.news.forEach(n => { if (out.length < 40 && hit(n.title)) out.push({ k: "story", t: n.title, h: n.source, go: () => { NS.q = q; NS.topic = "all"; NS.source = "all"; go("news"); } }); });
  return out.slice(0, 9);
}
function go(id) { closeCmd(); if (location.hash === "#" + id) route(); else location.hash = id; }
function define(id) {
  const g = GLOSS[id];
  if (!g.short) { loadLate().then(() => define(id), () => say("Couldn't load the glossary. Check your connection.", "err")); return; }
  say(`${g.term} [${g.kind}]`, "ok"); say(g.short);
  if (g.lesson && LESSON[g.lesson]) say(`→ open ${g.lesson}   (lesson: ${LESSON[g.lesson].title})`);
}
// The best item for what was typed: exact id, then a word that starts with it, then anywhere in the name.
// ("lab log" should find Log detective, not topo-LOG-ies.)
function bestMatch(items, q) {
  q = q.toLowerCase().trim();
  const text = x => (x.id + " " + x.title).toLowerCase();
  return items.find(x => x.id === q)
    || items.find(x => text(x).split(/[^a-z0-9+]+/).some(w => w.startsWith(q)))
    || items.find(x => text(x).includes(q));
}
// Every word runCmd() answers to, so the palette knows not to treat it as a search (a section name only on its own).
const COMMANDS = new Set(["help", "?", "man", "ls", "cd", "goto", "open", "learn", "define", "whatis", "mission", "missions", "subnet", "ipcalc", "calc",
  "lab", "labs", "path", "paths", "progress", "badges", "news", "cve", "cves", "radar", "whoami", "id", "flags", "hint", "hints", "submit",
  "sudo", "rm", "hack", "nmap", "clear", "cls", "exit", "quit", "q"]);
const isCommand = q => { const [w, ...more] = q.split(/\s+/), c = w.toLowerCase(); return COMMANDS.has(c) || c.startsWith("flag{") || (!more.length && SECTIONS.some(([s]) => s === c)); };
async function runCmd(raw) {
  const line = raw.trim(); if (!line) return;
  say(line, "echo");
  const [cmd, ...rest] = line.split(/\s+/); const arg = rest.join(" "); const c = cmd.toLowerCase();
  if (c === "help" || c === "?" || c === "man" && !arg) HELP.forEach(([a, b]) => say(`${a.padEnd(18)} ${b}`));
  else if (c === "ls") say(SECTIONS.map(([id]) => id + "/").join("   "));
  else if (c === "cd" || c === "goto") {
    const id = arg.replace(/^[~/.]+/, "").replace(/\/$/, "").toLowerCase() || "today";
    const map = { radar: "cves", cve: "cves", home: "today", "..": "today", games: "play", jobs: "careers" };
    const target = map[id] || id;
    if (SECTIONS.some(([s]) => s === target)) go(target); else say(`cd: no such section: ${arg}. Try ls`, "err");
  }
  else if (SECTIONS.some(([s]) => s === c) && !arg) go(c);
  else if (c === "open" || c === "man" || c === "learn") {
    const l = arg && bestMatch(DATA.lessons, arg);
    if (arg && l) go("lesson-" + l.id); else say(`No lesson matches "${arg}". Lessons: ${DATA.lessons.map(l => l.id).join(", ")}`, "err");
  }
  else if (c === "define" || c === "whatis") {
    const m = arg.toLowerCase();
    const g = DATA.glossary.find(g => g.term.toLowerCase() === m || g.aliases.some(a => a.toLowerCase() === m)) || DATA.glossary.find(g => g.term.toLowerCase().includes(m));
    if (m && g) define(g.id); else say(`No glossary entry for "${arg}" yet.`, "err");
  }
  else if (c === "mission" || c === "missions") {
    const ms = arg && bestMatch(DATA.missions, arg);
    if (ms) go("mission-" + ms.id); else if (!arg) go("missions"); else say(`No mission matches "${arg}". Missions: ${DATA.missions.map(x => x.id).join(", ")}`, "err");
  }
  else if (c === "subnet" || c === "ipcalc" || c === "calc") {
    if (!arg) go("subnet-calc");
    else if (/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(arg)) go("subnet-calc/" + arg);
    else say(`Usage: subnet 192.168.1.10/24`, "err");
  }
  else if (c === "lab" || c === "labs") {
    const l = arg && bestMatch(DATA.labs, arg);
    if (l) go("lab-" + l.id); else if (!arg) go("missions"); else say(`No lab matches "${arg}". Labs: ${DATA.labs.map(l => l.id).join(", ")}`, "err");
  }
  else if (c === "path" || c === "paths") {
    const p = arg && bestMatch(DATA.paths, arg);
    if (p) go("path-" + p.id); else if (!arg) go("learn"); else say(`No path matches "${arg}". Paths: ${DATA.paths.map(p => p.id).join(", ")}`, "err");
  }
  else if (c === "progress" || c === "badges") go("progress");
  else if (c === "news") { NS.q = arg; NS.topic = "all"; NS.source = "all"; go("news"); }
  else if (c === "cve" || c === "cves" || c === "radar") { RS.q = arg.toLowerCase(); RS.prio = "all"; RS.onlyWatch = false; go("cves"); }
  else if (c === "whoami" || c === "id") {
    const r = rank();
    say(`uid=${r.name}  xp=${P.xp}${r.next ? `  next=${r.nextName} at ${r.next}` : ""}`, "ok");
    say(`lessons ${Object.keys(P.done).length}/${DATA.lessons.length} · flags ${Object.keys(P.flags || {}).length}/3 · days practised ${count(P.days)}`);
  }
  else if (c === "flags" || c === "hint" || c === "hints") FLAG_INFO.forEach((f, i) => say(`${(P.flags || {})[i] ? "[x]" : "[ ]"} flag ${i + 1} · ${f.name}: ${f.hint}`));
  else if (c === "submit" || c.startsWith("flag{")) { const r = await checkFlag(c === "submit" ? arg : line); say(r.msg, r.ok ? "ok" : "err"); }
  else if (c === "sudo") {
    say("guest is not in the sudoers file. This incident will be reported.", "err");
    if (!sudoTried) { sudoTried = true; if (!P.egg) { P.egg = 1; award(5, "Nice try"); } }
  }
  else if (c === "rm") say("Nice try. Deleting things is a job for incident response, not you.", "err");
  else if (c === "hack" || c === "nmap") say("Only test systems you own or have written permission to test. Try: cd play", "err");
  else if (c === "clear" || c === "cls") cmdLog = [];
  else if (c === "exit" || c === "quit" || c === "q") closeCmd();
  else {
    const r = searchAll(line);
    if (r.length) { r[0].go(); }
    else say(`${cmd}: command not found. Type help`, "err");
  }
  drawCmd();
}
function drawCmd() {
  const q = cmdIn.value.trim();
  cmdItems = q && !isCommand(q) ? searchAll(q) : [];
  if (cmdSel >= cmdItems.length) cmdSel = 0;
  const log = cmdLog.map(l => `<div class="cmdk-line ${l.cls}">${esc(l.text).replace(/→ open (\S+)/, '→ <b>open $1</b>')}</div>`).join("");
  const res = cmdItems.map((it, i) => `<div class="cmdk-res" role="option" data-i="${i}" aria-selected="${i === cmdSel}"><span class="k">${esc(it.k)}</span><span class="t">${esc(it.t)}</span><span class="h">${esc(it.h)}</span></div>`).join("");
  const tip = !q && !cmdLog.length ? `<div class="cmdk-line">Search lessons, terms and headlines, or type <b>help</b> for commands.</div>` : "";
  cmdOut.innerHTML = log + res + tip;
  cmdOut.scrollTop = cmdOut.scrollHeight;
}
cmdIn.addEventListener("input", () => { cmdSel = 0; drawCmd(); });
cmdIn.addEventListener("keydown", e => {
  if (e.key === "ArrowDown" && cmdItems.length) { e.preventDefault(); cmdSel = (cmdSel + 1) % cmdItems.length; drawCmd(); }
  else if (e.key === "ArrowUp" && cmdItems.length) { e.preventDefault(); cmdSel = (cmdSel - 1 + cmdItems.length) % cmdItems.length; drawCmd(); }
  else if (e.key === "Tab" && cmdItems.length) { e.preventDefault(); cmdIn.value = cmdItems[cmdSel].t; drawCmd(); }
  else if (e.key === "Enter") {
    e.preventDefault();
    if (cmdItems.length) { const it = cmdItems[cmdSel]; say(cmdIn.value, "echo"); cmdIn.value = ""; it.go(); drawCmd(); }
    else { const v = cmdIn.value; cmdIn.value = ""; runCmd(v); }
  }
  else if (e.key === "Escape") { e.preventDefault(); closeCmd(); }
});
cmdOut.addEventListener("click", e => { const r = e.target.closest(".cmdk-res"); if (r) { cmdItems[Number(r.dataset.i)].go(); } });
cmdk.addEventListener("click", e => { if (e.target === cmdk) closeCmd(); });
$("cmd-btn").addEventListener("click", () => openCmd());
document.addEventListener("click", e => { const c = e.target.closest("[data-cmd]"); if (c) { e.preventDefault(); openCmd(c.dataset.cmd, true); } });
// A "Prove it" link carries which objective questions to run; stash it before the #cert hash navigation lands.
document.addEventListener("click", e => { const p = e.target.closest("[data-prove]"); if (p) { try { pendingProve = JSON.parse(p.dataset.prove); } catch (err) {} } });
document.addEventListener("keydown", e => {
  const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
  if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); cmdk.hidden ? openCmd() : closeCmd(); return; }
  if (typing || !cmdk.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); openCmd(); }
  else if (e.key === "?") { e.preventDefault(); openCmd("help", true); }
  // Number keys follow the five tabs left to right (1 Learn ... 5 News), then 6 CVE Radar and 7 Build (pages under News
  // and Practise), 8 your progress, 9 feedback, 0 home. The service desk and the Agency sit under Work (15 Dec).
  else if (/^[0-9]$/.test(e.key)) location.hash = ["today", "learn", "missions", "work", "exams", "news", "cves", "build", "progress", "feedback"][Number(e.key)];
});

/* ---------- router ---------- */
// Which tab each route lives under, and what draws it.
const CVE_VIEWS = ["cves", "today/stack"];
// Sections without their own nav tab, and the tab that's highlighted for them.
const NAV_PARENT = { play: "missions", careers: "progress", review: "progress" };
// Five tabs (15 Dec, the owner's choice): pages keep their own route and tab name (back links read it), and light the
// header tab they now live under. Nothing moved address, so every old link still works.
const NAV_TAB = { build: "missions", "service-desk": "work", agency: "work", cves: "news" };
// The tab's own name works as an address too (5 Dec audit: #practise, the natural guess, showed the home page).
const ROUTE_ALIAS = { practise: "missions", practice: "missions", home: "today", exam: "exams", "cve-radar": "cves", radar: "cves", desk: "service-desk", helpdesk: "service-desk", "help-desk": "service-desk", jobs: "work", "on-the-job": "work" };
function parseRoute() {
  const asked = (location.hash || "#today").slice(1), h = ROUTE_ALIAS[asked] || asked;
  if (h.startsWith("move/")) return { tab: "progress", path: "progress/move", draw: () => moveView(h.slice(5)) };
  if (h === "python") return { tab: "learn", path: "learn/python", draw: VIEWS.python };
  if (h.startsWith("lesson-")) return { tab: "learn", path: "learn/" + h.slice(7), draw: () => lessonView(h.slice(7)) };
  // An address for either version of an exam opens the one being studied (03-progress useVersions).
  if (h.startsWith("path-")) return { tab: "learn", path: "learn/paths/" + pathNow(h.slice(5)), draw: () => pathView(pathNow(h.slice(5))) };
  if (h.startsWith("pbq-")) return { tab: "exams", path: "exams/pbq/" + h.slice(4), draw: () => pbqView(h.slice(4)) };
  if (h.startsWith("cert-")) return { tab: "exams", path: "exams/" + certNow(h.slice(5)), draw: () => certView(certNow(h.slice(5))) };
  if (h === "build-network-builder") return { tab: "build", path: "missions/network-builder", draw: () => labView("network-builder") };
  // The builders are labs (5 Dec audit, H6): their Build addresses open the lab, as the Network Builder's does.
  if (h === "build-system-builder") return { tab: "build", path: "missions/system-builder", draw: VIEWS.systemBuilder };
  if (h === "build-security-builder") return { tab: "build", path: "missions/security-builder", draw: VIEWS.securityBuilder };
  // The service desk labs are its shifts, so they sit under its tab (as Agency shifts do under the Agency).
  if (h.startsWith("lab-service-desk-")) return { tab: "service-desk", path: "missions/" + h.slice(4), draw: () => labView(h.slice(4)) };
  if (h.startsWith("lab-")) return { tab: "missions", path: "missions/" + h.slice(4), draw: () => labView(h.slice(4)) };
  if (h.startsWith("agency-")) return { tab: "agency", path: "agency/" + h.slice(7), draw: () => agencyView(h.slice(7)) };
  if (h.startsWith("mission-")) return { tab: "missions", path: "missions/" + h.slice(8), draw: () => missionView(h.slice(8)) };
  if (h === "labs") return { tab: "missions", path: "missions", draw: VIEWS.missions };
  if (h === "headers-check") return { tab: "missions", path: "tools/headers-check", draw: headersToolView };
  if (h === "log-search") return { tab: "missions", path: "tools/log-search", draw: logToolView };
  if (h === "cvss-decode" || h.startsWith("cvss-decode/")) return { tab: "missions", path: "tools/cvss-decode", draw: () => cvssToolView(h) };
  if (h === "subnet-calc" || h.startsWith("subnet-calc/")) return { tab: "missions", path: "tools/subnet-calc", draw: () => calcView(h) };
  if (h === "glossary") return { tab: "learn", path: "learn/glossary", draw: VIEWS.glossary };
  if (h === "stack") return { tab: "today", path: "today/stack", draw: VIEWS.stack };
  const view = VIEWS[h] ? h : "today";
  // An unknown route (a mistyped or retired link) says so, rather than silently showing the home page.
  const unknown = !VIEWS[h] && h !== "main";
  return { tab: NAV_PARENT[view] || view, path: view, draw: unknown ? () => notFound(VIEWS.today) : VIEWS[view] };
}
// The skip link moves focus to the page content. Left to the browser, its "#main" would be read as a route and
// send a keyboard user from any page back to the home page.
document.querySelector(".skip-link")?.addEventListener("click", e => { e.preventDefault(); main.focus(); main.scrollIntoView(); });
let lastHash = location.hash;
function pageName(h) {
  const k = h.slice(1), id = k.slice(k.indexOf("-") + 1);
  if (k === "build-network-builder") return DATA.labs.find(x => x.id === "network-builder")?.title;
  if (k === "build-system-builder") return DATA.labs.find(x => x.id === "system-builder")?.title;
  if (k === "build-security-builder") return DATA.labs.find(x => x.id === "security-builder")?.title;
  if (k.startsWith("lesson-")) return LESSON[id]?.title;
  if (k.startsWith("lab-")) return DATA.labs.find(x => x.id === id)?.title;
  if (k.startsWith("mission-")) return MISSION(id)?.title;
  if (k.startsWith("path-")) return DATA.paths.find(x => x.id === pathNow(id))?.title;
  if (k.startsWith("agency-")) return SHIFT(id)?.title;
  if (k.startsWith("cert-")) return DATA.certs.find(x => x.id === certNow(id))?.name;
  if (k.startsWith("pbq-")) return DATA.certs.flatMap(c => c.pbqs || []).find(x => x.id === id)?.title;
  return { today: "Home", learn: "Learn", build: "Build", missions: "Practise", agency: "The Agency", "service-desk": "The service desk", work: "Work", exams: "Exam prep", feedback: "Feedback", support: "Support Patch Notes" }[k];
}
// The browser tab, the history list and a screen reader all name the page by its title (23 Dec audit: every route said
// just "Patch Notes"). Pure; tested in page.test. `heading` is the page's own h1, for pages with no name in the data.
const HOME_TITLE = "Patch Notes: hands-on cyber security and IT practice";
function titleFor(name, heading) {
  const t = String(name || heading || "").replace(/\s+/g, " ").trim();
  return !t || t === "Home" ? HOME_TITLE : `${t} · Patch Notes`;
}
// A "← Section" link becomes "← The page you came from" (modules render theirs later, so this watches the page).
const SECTION_BACK = new Set(["#today", "#learn", "#build", "#missions", "#service-desk", "#agency", "#work", "#exams"]);
function relabelBack() {
  const prev = crumbs.at(-2), name = prev && pageName(prev);
  if (!name) return;
  main.querySelectorAll("a.link-btn:not([data-back])").forEach(a => {
    const href = a.getAttribute("href");
    if (!SECTION_BACK.has(href) || href === prev || !a.textContent.trim().startsWith("←")) return;
    a.dataset.back = "1"; a.setAttribute("href", prev); a.textContent = "← " + name;
  });
}
// A closed menu can't wrap, so a long choice is cut off. When the chosen one doesn't fit, it's written in full underneath.
const selectPen = document.createElement("canvas").getContext("2d");
function fullChoices() {
  main.querySelectorAll("select").forEach(s => {
    const o = s.selectedOptions[0], note = s.nextElementSibling?.classList.contains("sel-full") ? s.nextElementSibling : null;
    let cut = false;
    if (o && s.value && s.clientWidth) {
      const c = getComputedStyle(s); selectPen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
      cut = selectPen.measureText(o.text).width > s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 18;
    }
    if (!cut) { note?.remove(); return; }
    if (note) { if (note.textContent !== o.text) note.textContent = o.text; return; }
    s.insertAdjacentHTML("afterend", `<span class="sel-full" aria-hidden="true">${esc(o.text)}</span>`);  // the menu itself reads it out
  });
}
main.addEventListener("change", e => { if (e.target.matches?.("select")) fullChoices(); });
addEventListener("resize", fullChoices);
main.addEventListener("click", () => requestAnimationFrame(fullChoices));  // a tab that shows a form changes no elements
new MutationObserver(() => { relabelBack(); armListening(); ensureStuck(); fullChoices(); }).observe(main, { childList: true, subtree: true });
// A quiet "listening…" under a lab prompt once the learner has stopped typing. It clears as soon as they type.
function armListening() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  main.querySelectorAll(".term-in").forEach(form => {
    if (form.dataset.listen) return;
    form.dataset.listen = "1";
    const note = document.createElement("p");
    note.className = "term-listen"; note.hidden = true; note.textContent = "listening…";
    form.insertAdjacentElement("afterend", note);
    const input = form.querySelector("input");
    let timer = 0;
    const bump = () => { note.hidden = true; clearTimeout(timer); timer = setTimeout(() => { if (input && !input.value) note.hidden = false; }, 7000); };
    input?.addEventListener("input", bump);
    form.addEventListener("submit", bump);
    bump();
  });
}
let routed = false;  // the first page keeps the browser's own focus
function route() {
  if (agencyShift?.inProgress && $("agency-root") && location.hash !== lastHash) {
    if (!confirm(LEAVE_SHIFT)) { history.replaceState(null, "", lastHash || "#today"); return; }
  }
  agencyShift = null; lastHash = location.hash;
  helpCtx = null; helpClose(); stuckLast = "";
  if (!location.hash.startsWith("#move/")) noteCrumb(location.hash || "#today");  // a move link holds progress: keep it out of the trail
  noteLastActivity(location.hash);
  const r = parseRoute();
  const navTab = NAV_TAB[r.tab] || r.tab;
  document.querySelectorAll("nav.tabs a, #xp").forEach(a => a.dataset.tab === navTab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  // On narrow screens the tab row scrolls sideways: keep the current tab in view and show which edge has more (26 Nov).
  { const row = document.querySelector(".mast-inner .tabs-inner"), cur = row?.querySelector("a[aria-current]");
    if (row && cur && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2);
    tabEdges(); }
  closePop();
  main.onclick = null;
  if ($("cwd")) $("cwd").textContent = "~/" + r.path;
  document.body.classList.toggle("life", r.path !== "review");
  renderStatus();
  window.scrollTo(0, 0);
  if (CVE_VIEWS.includes(r.path)) loadCves();
  // Following a link moves the reader's place to the new page, so a screen reader starts there, not on a link that has gone.
  if (routed) main.focus({ preventScroll: true });
  const booted = !routed && r.path === "today" && $("boot-hero") && document.documentElement.dataset.boot !== "page";  // the hero was already on screen: redraw it without the fade
  routed = true; delete document.documentElement.dataset.boot;
  r.draw();
  document.title = titleFor(pageName(location.hash || "#today"), main.querySelector("h1")?.textContent);
  drawTrail();
  main.classList.remove("enter"); if (!booted) { void main.offsetWidth; main.classList.add("enter"); }
  revealLater();
}
// Cards and panels below the fold fade up as they scroll into view. Anything already on screen is left alone,
// and the classes are removed afterwards so nothing keeps a transform (which would break fixed-position children).
let revealQueue = [];
function revealCheck() {
  if (!revealQueue.length) return;
  const limit = innerHeight - 30;
  revealQueue = revealQueue.filter(el => {
    if (!el.isConnected) return false;
    if (el.getBoundingClientRect().top > limit) return true;
    el.classList.add("in"); setTimeout(() => el.classList.remove("rv", "in"), 900);
    return false;
  });
}
addEventListener("scroll", revealCheck, { passive: true });
addEventListener("resize", revealCheck);
document.addEventListener("visibilitychange", revealCheck);
function revealLater() {
  revealQueue.forEach(el => el.classList.remove("rv", "in")); revealQueue = [];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const groups = new Map();
  main.querySelectorAll(".lcard, .view > .panel, .split .panel, .changelog, .path, .glance > *").forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    const parent = el.parentElement, k = groups.get(parent) || 0; groups.set(parent, k + 1);
    el.style.setProperty("--rd", `${Math.min(k % 3, 2) * 70}ms`);
    el.classList.add("rv"); revealQueue.push(el);
  });
}
// Redraw the current view in place (no scroll jump), e.g. when the CVE list finishes loading.
function rerender() { const y = scrollY; parseRoute().draw(); scrollTo(0, y); }
document.addEventListener("click", e => {
  const pr = e.target.closest("[data-radar-prio]");
  if (pr) { RS.prio = pr.dataset.radarPrio; RS.onlyWatch = false; RS.q = ""; if (location.hash === "#cves") route(); return; }
  const cv = e.target.closest("[data-cve]");
  if (cv) { RS.q = cv.dataset.cve.toLowerCase(); RS.prio = "all"; RS.onlyWatch = false; RS.onlyNew = false;
    if (location.hash === "#cves") route(); else location.hash = "cves"; return; }
  const ns = e.target.closest("[data-news-stack]");
  if (ns) { NS.stack = true; NS.topic = "all"; NS.q = ""; NS.source = "all"; }
  const pm = e.target.closest("[data-play-mode]");
  if (pm) GS.mode = pm.dataset.playMode;
  const nt = e.target.closest("[data-news-topic]");
  if (nt) { NS.topic = nt.dataset.newsTopic; NS.q = ""; NS.source = "all"; location.hash = "news"; }
});
window.addEventListener("hashchange", route);
// Card photos fade in when they've loaded (load doesn't bubble, so listen while it's on its way down).
document.addEventListener("load", e => { if (e.target.classList?.contains("card-img")) e.target.classList.add("in"); }, true);
document.addEventListener("error", e => { if (e.target.classList?.contains("card-img")) e.target.closest(".card-art")?.classList.add("missing"); }, true);

// Scroll boxes (terminals, logs, raw headers, wide tables) move along one axis per gesture, never diagonally.
// Wheel and trackpad: only the stronger axis moves the box; once the box can't go further that way, the page
// carries on. Touch: CSS leaves up/down to the browser (touch-action: pan-y) and sideways drags move only sideways.
const SCROLL_BOX = ".log-out, .term-out, .evidence, .em-raw, .tap-capture, .pm-ls, .pm-scroll, .jr-code pre, .vl-table, .tbl-wrap, .table-wrap, .chart, .ag-comms";
const canScroll = (el, axis, d) => axis === "x"
  ? (d < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  : (d < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);
document.addEventListener("wheel", e => {
  const el = e.target.closest?.(SCROLL_BOX);
  if (!el || e.ctrlKey) return;
  const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1, dx = e.deltaX * k, dy = e.deltaY * k;
  if (!dx || !dy) return;  // already one axis: the browser's own scrolling is fine
  e.preventDefault();
  if (Math.abs(dx) > Math.abs(dy)) { if (canScroll(el, "x", dx)) el.scrollLeft += dx; }
  else if (canScroll(el, "y", dy)) el.scrollTop += dy;
  else window.scrollBy(0, dy);
}, { passive: false });
let drag = null;
document.addEventListener("touchstart", e => {
  const el = e.touches.length === 1 && e.target.closest?.(SCROLL_BOX);
  drag = el && el.scrollWidth > el.clientWidth + 1 ? { el, x: e.touches[0].clientX, y: e.touches[0].clientY, left: el.scrollLeft, axis: null } : null;
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!drag || e.touches.length !== 1) return;
  const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
  if (!drag.axis && Math.hypot(dx, dy) > 8) drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
  if (drag.axis === "x") drag.el.scrollLeft = drag.left - dx;
}, { passive: true });
document.addEventListener("touchend", () => { drag = null; }, { passive: true });

if ($("ver")) $("ver").textContent = "v" + DATA.meta.version;
$("foot-meta").textContent = `Updated ${DATA.meta.generated}.` + (DATA.site.author ? ` Built by ${DATA.site.author}.` : "");
if (DATA.site.url) $("lessons-link").href = DATA.site.url + "lessons/";
if (supportHref()) $("feedback-link").insertAdjacentHTML("afterend", ' · <a href="#support">Support Patch Notes</a>');
if (DATA.site.feedback) { const fbl = $("feedback-link"); fbl.href = DATA.site.feedback; if (DATA.site.feedback.startsWith("#")) { fbl.removeAttribute("target"); fbl.removeAttribute("rel"); } }
// The full CVE list (~600 KB) is only fetched by the views that use it.
let cvesLoading = null;
function loadCves() {
  if (cvesLoading) return;
  cvesLoading = fetch("data/cves.json")
    .then(r => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)))
    .then(rows => { DATA.cves = rows; rows.forEach(c => CVE_IDS.add(c.id)); CVES_READY = true; })
    .catch(() => { CVES_FAILED = true; })
    .finally(() => { if (CVE_VIEWS.includes(parseRoute().path)) rerender(); renderStatus(); });
}
/* ---------- Patch, the companion ----------
   A small guide in the corner that waves hello and, now and then, offers one useful nudge. Tasteful by design:
   the off switch is remembered, it never pops while you're typing or mid-celebration, and it stays quiet (no
   wave, no bob) under reduced motion. The hidden flag is a plain per-browser preference, not scored progress. */
const PATCH_KEY = "pn-patch";
const patchHidden = () => { try { return localStorage.getItem(PATCH_KEY) === "off"; } catch (e) { return false; } };
const setPatchHidden = off => { try { off ? localStorage.setItem(PATCH_KEY, "off") : localStorage.removeItem(PATCH_KEY); } catch (e) {} };
// Patch earns each pop instead of running on a timer. Does he have a reason to speak right now? Pure, so it's
// tested. In order: review cards due; an exam date you set within three weeks (`exam` { name, days, href }); away from
// the home page (whose hero already says it), the unfinished activity or next path stop you'd carry on with (`resume`,
// from carryOnNow); a gentle home nudge if you've not practised today; else nothing (he stays quiet rather than fill the
// silence). `path` is parseRoute().path. 14 Dec review (the owner: "he hasn't had any input in a while").
function patchReasonFor({ due, path, todayDone, exam = null, resume = null }) {
  const home = path === "today" || path === "";
  if (due > 0) return { text: `${due} card${due === 1 ? "" : "s"} ready to review. Keep it fresh?`, href: "#review", cta: "Review" };
  if (exam && exam.days === 0) return { text: `Your ${exam.name} exam is today. Good luck: read each question twice.` };
  if (exam && exam.days > 0 && exam.days <= 21) return { text: `${exam.days} day${exam.days === 1 ? "" : "s"} to your ${exam.name} exam. A timed mock shows where you stand.`, href: exam.href, cta: "Exam page" };
  if (resume && !home) return { text: `${resume.why}: ${resume.label}.`, href: resume.href, cta: "Carry on", trail: resume.trail || null };
  if (home && !todayDone) return { text: "A few minutes today is enough to make a start.", href: "#learn", cta: "Pick up" };
  return null;
}
// The nearest exam date set on a cert page, if it's today or later.
function patchExam() {
  const today = todayStr(), day = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const soon = Object.entries(P.examDates || {}).filter(([id, d]) => d >= today && DATA.certs.some(x => x.id === id)).sort((a, b) => a[1].localeCompare(b[1]))[0];
  const c = soon && DATA.certs.find(x => x.id === soon[0]);
  return c ? { name: c.name.replace(/^CompTIA /, ""), days: Math.round((day(soon[1]) - day(today)) / 864e5), href: "#cert-" + c.id } : null;
}
function patchReason() {
  const due = typeof reviewDueCount === "function" ? reviewDueCount() : 0, s = streakInfo(P.days);
  let resume = null; try { resume = carryOnNow(); } catch (e) {}
  return patchReasonFor({ due, path: parseRoute().path, todayDone: s.todayDone, exam: patchExam(), resume });
}
// Pops happen only in the "hallways" (the hub and overview pages), never inside a lesson, lab, mission, exam,
// shift, tool or the review itself, where focus matters.
const PATCH_HALLWAY = new Set(["today", "learn", "missions", "service-desk", "agency", "exams", "news", "cves", "progress", "careers"]);
let patchEl = null, patchBubbleTimer = null, patchIdleTimer = null, patchPops = 0, patchLastActive = Date.now(), patchQuietUntil = 0, patchListening = false;
const patchBump = () => { patchLastActive = Date.now(); };
const patchHeloed = () => { try { return sessionStorage.getItem("pn-hello") === "1"; } catch (e) { return false; } };
function patchCanPop() {
  if (!patchEl || patchPops >= 2 || document.hidden || document.querySelector(".celebrate")) return false;
  const ae = document.activeElement;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(ae?.tagName || "") || ae?.isContentEditable) return false;
  return PATCH_HALLWAY.has(parseRoute().path);
}
// Unprompted speech (the greeting, hallway nudges, lab reactions) only shows where the bubble covers nothing to press or
// read (8 Dec review: the greeting sat over a Practise card at 1280 px). Returns whether it showed, so the greeting can
// wait for a clear moment and a nudge isn't counted. A tap on Patch (helpOpen) always answers, wherever he is.
function patchSay(tip, hold = 8000) {
  if (!patchEl || patchEl.classList.contains("open")) return false;
  const fig = patchEl.querySelector(".pn-co-figure"), bubble = patchEl.querySelector(".pn-co-bubble");
  const was = bubble.hidden ? null : bubble.innerHTML;
  bubble.innerHTML = `${gloss(tip.text, 1)}${tip.href ? ` <a href="${esc(tip.href)}"${tip.trail ? ` data-trail="${esc(tip.trail)}"` : ""}>${esc(tip.cta)} →</a>` : ""}${tip.act ? `<div class="pn-co-acts"><button type="button" class="chip" data-help="${esc(tip.act[0])}">${esc(tip.act[1])}</button></div>` : ""}`;
  bubble.hidden = false;
  if (patchCovers(patchHome(bubble), (x, y) => document.elementsFromPoint(x, y), x => patchEl.contains(x))) {
    if (was === null) bubble.hidden = true; else bubble.innerHTML = was;
    return false;
  }
  patchEl.classList.remove("pn-peek");
  fig.innerHTML = PATCH.svg(prefersReduced() ? "happy" : "wave", { size: 66, id: "co" });
  clearTimeout(patchBubbleTimer);
  patchBubbleTimer = setTimeout(() => { if (!patchEl) return; bubble.hidden = true; fig.innerHTML = PATCH.svg("idle", { size: 66, id: "co" }); patchFit(); }, hold);
  return true;
}
/* Patch as a guide (30 Nov, the owner: "Patch is becoming more redundant"). Every question, objective, shift alert and
   lesson now carries its own hints, so Patch no longer copies them. Tap him for what only he does: what this page is for
   and how to use it, where its help lives (he takes you to the nearest help button on screen, HELP_BUTTONS), due review
   cards and "What should I do next?". A page can still register PN_help({ help() }) to name its own button (route()
   clears it). pageAbout and helpMenu are pure (page.test). */
// Every on-page help button: question Stuck?, objective and question ladders, the lead's hint, CLI hint boxes, and the
// network builder, firewall, SQL, privesc and API hints. Add a selector here when a new kind of hint ships.
const HELP_BUTTONS = "[data-stuck], [data-hlmore], [data-hldo], [data-gdo], .qh-btn, #ag-hint, [data-nowhint], [data-more], [data-hint], [data-fill], .nb-hint > summary, #fwg-hint, [data-sqhint], [data-sqfill], [data-sohelp], [data-afterhelp]";
function nearestHelp() {
  const mid = innerHeight / 2;
  const seen = [...document.querySelectorAll("main " + HELP_BUTTONS.split(", ").join(", main "))].filter(b => b.getClientRects().length && !b.disabled);
  const d = el => { const r = el.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - mid); };
  return seen.sort((a, b) => d(a) - d(b))[0] || null;
}
let helpCtx = null;
globalThis.PN_help = ctx => { helpCtx = ctx || null; };
// One line per kind of page: what it's for and how to use it. Paths come from parseRoute().
function pageAbout(path = "") {
  const [top, rest] = [path.split("/")[0], path.split("/").slice(1).join("/")];
  if (top === "learn") {
    if (rest === "glossary") return "Every term the site underlines. Search it, or tap an underlined word anywhere for its meaning.";
    if (rest === "python") return "Write and run Python in the browser. Each task checks your code when you run it.";
    if (rest.startsWith("paths/")) return "A route of stops in order: learn it, practise it, then investigate a real case. The bar at the top follows you.";
    if (rest) return "A lesson. Look at the picture first, read the three key ideas, then try the check at the end. The steps under the title lead to practice.";
    return "Every lesson, grouped by topic. Start with the basics, or follow a path for the job you want.";
  }
  if (top === "missions") {
    if (rest.startsWith("service-desk-")) return "A shift on the service desk. Open a ticket from the queue, set its priority, ask and look things up, then fix it, link it or pass it on. Every ticket has hints.";
    if (rest) return "A hands-on lab. Work through the objectives in order. Every question and objective has its own Stuck? or Hint button.";
    return "Every lab, mission and tool. Filter by time or what you haven't done, or pick up where you left off.";
  }
  if (top === "work") return "Two jobs to try: the IT service desk, and shifts in a security operations centre. Pick one and start.";
  if (top === "service-desk") return "The IT service desk. Climb from 1st to 3rd line: each line is a shift of tickets to prioritise, investigate and fix or pass on.";
  if (top === "agency") return rest ? "A shift on the security desk. Work the queue, search the logs, ask for what you need, then close each alert with evidence. Guided mode adds the lead's hints." : "The security desk. Pick a shift, clock in, and work real-looking alerts for a fictional client.";
  if (top === "exams") return rest.startsWith("pbq/") ? "A performance-based question. Do every part, then Check. Show the answer is there if you're stuck, but it isn't counted." : rest ? "One exam. See what it covers, drill weak objectives, and take a timed mock to check if you're ready." : "Exam prep. Pick an exam to drill its objectives, practise PBQs and sit mocks.";
  if (top === "tools") return "Bring your own evidence. Paste it in: it's read in your browser and never sent anywhere.";
  if (top === "build") return "Build it yourself. Add the parts, connect them, and the checks tell you what works.";
  return ({
    today: "Home. Pick up where you left off, or choose a job and follow its path.",
    news: "Security news from the last few days, each story with a plain-English summary.",
    cves: "Vulnerabilities being reported now. The chart shows what to patch first: high scores that are likely to be exploited.",
    progress: "Your progress, kept in this browser. Scan the code or send yourself the link to move it to another device.",
    review: "Flash cards from what you've learned. Rate each one honestly and the hard ones come back sooner.",
    careers: "The jobs this site trains for, what each one does, and the path to start it.",
    play: "Games and the flag hunt. Learning by poking at things.",
    support: "Why support keeps this free, what it builds, and ways to help that cost nothing.",
    feedback: "Tell the owner what's confusing, broken or missing. It goes straight to them.",
  })[top] || "";
}
// What Patch offers: [id, label] pairs, always ending with "What should I do next?".
function helpMenu(c = {}) {
  const m = [];
  if (c.about) m.push(["about", "What is this page?"]);
  if (c.helpHere) m.push(["jump", c.helpHere]);
  if (c.due > 0) m.push(["review", `Review ${c.due} due card${c.due === 1 ? "" : "s"}`]);
  m.push(["next", "What should I do next?"]);
  if (c.tell) m.push(["tell", "I'm stuck: tell the maker"]);
  return m;
}
function helpNow() {
  const due = typeof reviewDueCount === "function" ? reviewDueCount() : 0, about = pageAbout(parseRoute().path);
  const btn = helpCtx?.help?.() || nearestHelp();
  const label = btn?.id === "ag-hint" ? "Take me to the lead's hint" : "Take me to the nearest hint";
  return { due, about, btn, helpHere: btn ? label : "", tell: STUCK_RE.test(location.hash), title: "Need a hand?" };
}
// The next thing to do: from this page's own next step, else an unfinished lab or shift, else a lesson not yet done.
function helpNext() {
  const r = parseRoute().path, m = /^(learn|missions)\/(.+)$/.exec(r);
  let n = null;
  if (m) n = nextStep(m[1] === "learn" ? "lesson" : LAB[m[2]] ? "lab" : "mission", m[2]);
  if (!n) { let c = null; try { c = carryOnNow(); } catch (e) {} if (c && c.href !== location.hash) n = { label: c.label, href: c.href, why: c.why, trail: c.trail }; }
  if (!n) { const l = DATA.lessons.find(x => !P.done[x.id]); if (l) n = { label: l.title, href: "#lesson-" + l.id, why: "A lesson you haven't done yet" }; }
  return n;
}
function helpOpen(c = helpNow(), lead = "") {
  if (!patchEl) return;
  const bubble = patchEl.querySelector(".pn-co-bubble");
  clearTimeout(patchBubbleTimer);
  patchEl.querySelector(".pn-co-figure").innerHTML = PATCH.svg(prefersReduced() ? "happy" : "wave", { size: 66, id: "co" });
  bubble.innerHTML = `${lead ? `<div class="pn-co-said">${lead}</div>` : ""}<p class="pn-co-title">${esc(c.title)}</p>
    <div class="pn-co-acts">${helpMenu(c).map(([id, label]) => `<button type="button" class="chip" data-help="${id}">${esc(label)}</button>`).join("")}</div>`;
  bubble.hidden = false; patchEl.classList.add("open"); patchEl.classList.remove("pn-peek");
  patchEl.querySelector(".pn-co-figure").setAttribute("aria-expanded", "true");
}
function helpClose() {
  if (!patchEl) return;
  patchEl.querySelector(".pn-co-bubble").hidden = true; patchEl.classList.remove("open");
  patchEl.querySelector(".pn-co-figure").setAttribute("aria-expanded", "false");
  patchEl.querySelector(".pn-co-figure").innerHTML = PATCH.svg("idle", { size: 66, id: "co" });
  patchFit();
}
function helpAct(id) {
  const c = helpNow();
  if (id === "about") return helpOpen(c, esc(c.about));
  if (id === "jump" && c.btn) {
    helpClose();
    c.btn.scrollIntoView({ block: "center", behavior: prefersReduced() ? "auto" : "smooth" });
    c.btn.focus({ preventScroll: true });
    return;
  }
  if (id === "review") { helpClose(); location.hash = "#review"; return; }
  if (id === "tell") { helpClose(); openStuck(); return; }
  if (id === "stuck") {  // his offer after a few wrong picks: press that question's own help button for them
    const b = patchStuckBtn; patchStuckBtn = null; helpClose();
    if (b?.isConnected) { b.scrollIntoView({ block: "center", behavior: prefersReduced() ? "auto" : "smooth" }); b.click(); if (document.activeElement === document.body) b.focus?.({ preventScroll: true }); }
    return;
  }
  if (id === "next") {
    const n = helpNext();
    return helpOpen(c, n ? `${esc(n.why)}: <a href="${esc(n.href)}"${n.trail ? ` data-trail="${esc(n.trail)}"` : ""}>${esc(n.label)} →</a>` : "You've done every lesson. Try a timed mock on the exams tab.");
  }
}
// Bridge so on-demand lab modules (static/js/labs/*.js) can let Patch react in character to a moment in a lab.
// No-ops when Patch is hidden or not mounted, so a lab never depends on it. Kept brief; the lab's own result
// panel carries the real teaching, Patch just adds colour.
globalThis.PN_patch = (text, hold = 7000) => { try { patchSay({ text: String(text) }, hold); } catch (e) {} };
// Noticing a struggle (14 Dec): lab and lesson questions call PN_miss(box) on a wrong pick. Three misses within five
// minutes on one page and Patch offers that question's own help (its Stuck? ladder, or the lesson part to re-read),
// once a page, and only where his bubble covers nothing. Exams and mocks never call it: there, the struggle is the point.
// Pure: struggling(times, now) is tested in page.test.
function struggling(times, now, windowMs = 300000, need = 3) { return times.filter(t => now - t >= 0 && now - t <= windowMs).length >= need; }
let patchMisses = [], patchMissPath = null, patchOffered = null, patchStuckBtn = null;
globalThis.PN_miss = box => {
  try {
    const path = parseRoute().path, now = Date.now();
    if (path !== patchMissPath) { patchMissPath = path; patchMisses = []; }
    patchMisses.push(now); patchMisses = patchMisses.slice(-10);
    if (patchOffered === path || !struggling(patchMisses, now)) return;
    const btn = [...(box?.querySelectorAll?.(`${HELP_BUTTONS}, [data-see]`) || [])].find(b => b.getClientRects().length && !b.disabled);
    if (!btn) return;  // nothing of the question's own to offer (the home quiz): stay quiet
    const see = btn.matches("[data-see]");
    const tip = { text: see ? "That one's a tricky one. The part of the lesson that answers it is close by." : "That one's a tricky one. Its hint is right there.", act: ["stuck", see ? "Show me that part" : "Give me a hint"] };
    patchStuckBtn = btn;
    if (patchSay(tip, 10000)) patchOffered = path;
  } catch (e) {}
};
// Every five seconds, pop only if you've been idle a while, there's a reason, and we're under the cap; then stay
// quiet for a good while. A tap on Patch always answers (and never counts towards the cap or the hallway rule).
function patchTick() {
  if (!patchEl) return;
  const now = Date.now();
  if (now < patchQuietUntil || now - patchLastActive < 20000 || !patchCanPop()) return;
  const r = patchReason();
  if (!r) return;
  if (!patchSay(r)) return;  // nowhere clear to say it: try again on a later tick
  patchPops++; patchQuietUntil = now + 180000; patchLastActive = now;
}
function mountCompanion() {
  if (patchHidden() || patchEl) return;
  patchEl = document.createElement("div");
  patchEl.className = "pn-companion";
  patchEl.innerHTML = `<button class="pn-co-close" aria-label="Hide Patch" title="Hide Patch">×</button>
    <div class="pn-co-bubble" role="status" aria-live="polite" hidden></div>
    <button class="pn-co-figure" aria-label="Patch, your helper: ask for help" aria-expanded="false">${PATCH.svg("idle", { size: 66, id: "co" })}</button>`;
  document.body.appendChild(patchEl);
  patchEl.querySelector(".pn-co-close").addEventListener("click", () => { setPatchHidden(true); unmountCompanion(); toast("Patch hidden. Turn back on in You."); });
  patchEl.querySelector(".pn-co-figure").addEventListener("click", e => {
    patchLastActive = Date.now();
    if (patchEl.classList.contains("open")) return helpClose();
    helpOpen();
    if (e.detail === 0) patchEl.querySelector("[data-help]")?.focus({ preventScroll: true });  // opened from the keyboard
  });
  patchEl.querySelector(".pn-co-bubble").addEventListener("click", e => {
    const h = e.target.closest("[data-help]");
    if (h) { helpAct(h.dataset.help); if (patchEl.classList.contains("open")) patchEl.querySelector(".pn-co-acts button")?.focus({ preventScroll: true }); }
    else if (e.target.closest("a")) helpClose();
  });
  patchEl.addEventListener("keydown", e => { if (e.key === "Escape" && patchEl.classList.contains("open")) { helpClose(); patchEl.querySelector(".pn-co-figure").focus(); } });
  // Wave hello once a session, shortly after you arrive.
  // On a phone the bubble covers most of the width, so it waits until the home page's hero has scrolled away (26 Nov:
  // it sat on the hero's terminal); it checks again every few seconds, still once a session.
  const greet = () => {
    if (!patchEl || document.hidden || patchHeloed()) return;
    const hero = document.querySelector(".home-hero");
    if (innerWidth <= 600 && hero && hero.getBoundingClientRect().bottom > 0) { setTimeout(greet, 4000); return; }
    // Still once a session, but only somewhere it covers nothing; otherwise look again in a few seconds.
    if (!patchSay({ text: "Hey, I'm Patch. Stuck on something? Tap me for a hand." }, 7000)) { setTimeout(greet, 4000); return; }
    try { sessionStorage.setItem("pn-hello", "1"); } catch (e) {}
  };
  if (!patchHeloed()) setTimeout(greet, prefersReduced() ? 1500 : 6000);
  if (!patchListening) { patchListening = true; ["pointerdown", "keydown", "scroll"].forEach(ev => addEventListener(ev, patchBump, { passive: true })); document.addEventListener("visibilitychange", () => { if (!document.hidden) patchBump(); }); }
  patchIdleTimer = setInterval(patchTick, 5000);
}
// The tab row's fades: "more-right" / "more-left" while there are tabs out of view on that side (narrow screens only).
function tabEdges() {
  const row = document.querySelector(".mast-inner .tabs-inner"); if (!row) return;
  const over = row.scrollWidth - row.clientWidth > 2;
  const moreLeft = over && row.scrollLeft > 2, moreRight = over && row.scrollLeft < row.scrollWidth - row.clientWidth - 2;
  row.classList.toggle("more-left", moreLeft);
  row.classList.toggle("more-right", moreRight);
  row.closest("nav.tabs")?.classList.toggle("tabs-more-left", moreLeft);
  row.closest("nav.tabs")?.classList.toggle("tabs-more-right", moreRight);
  if (!row.dataset.edges) { row.dataset.edges = "1"; row.addEventListener("scroll", tabEdges, { passive: true }); addEventListener("resize", tabEdges, { passive: true }); }
}
// On phones Patch would sit over the text being read, so he slides away while the page scrolls down and comes back on any
// scroll up or at the very end of the page (26 Nov). Never while his help menu is open.
let patchLastY = 0;
addEventListener("scroll", () => {
  const y = scrollY, el = document.querySelector(".pn-companion"); if (!el) { patchLastY = y; return; }
  const phone = innerWidth <= 600, atEnd = innerHeight + y >= document.documentElement.scrollHeight - 4;
  if (!phone || el.classList.contains("open") || atEnd || y < 80) el.classList.remove("pn-tucked");
  else if (y > patchLastY + 6) el.classList.add("pn-tucked");
  else if (y < patchLastY - 6) el.classList.remove("pn-tucked");
  patchLastY = y;
  clearTimeout(patchFitTimer); patchFitTimer = setTimeout(patchFit, 150);
}, { passive: true });
// When Patch stops over something to read or press (a card, a "Show all" button, a line of text: the 6 Dec audit), he
// peeks from the screen edge instead, a sliver still tappable in the page gutter; he comes back whenever the corner is
// clear. Phones only, as with tucking; never while his menu or a bubble is showing. Checked once scrolling settles,
// after each page change and on resize, at 25 points where he would stand.
let patchFitTimer = null;
const PATCH_PRESS = "a, button, input, select, textarea, summary, label, [role=button], svg text";
// Does anything to press, or any line of text, sit inside box? Pure enough to test with a fake hit list (page.test):
// hitsAt(x, y) returns the elements under that point, top first; text counts only where its glyphs' line boxes reach
// into box, so a paragraph whose short last line stops before Patch doesn't send him away.
function patchCovers(box, hitsAt, mine) {
  // 4 px of slack: his drawing has a transparent margin, so a line that only touches his box isn't covered.
  const meets = r => r.right > box.left + 4 && r.left < box.right - 4 && r.bottom > box.top + 4 && r.top < box.bottom - 4;
  const at = [0.1, 0.3, 0.5, 0.7, 0.9];
  for (const fx of at) for (const fy of at) {
    const hit = hitsAt(box.left + (box.right - box.left) * fx, box.top + (box.bottom - box.top) * fy).find(x => !mine(x));
    if (!hit) continue;
    if (hit.closest(PATCH_PRESS)) return true;
    for (const n of hit.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      if ([...r.getClientRects()].some(meets)) return true;
    }
  }
  return false;
}
// Where a part of Patch sits when he isn't slid away: its drawn box, less any peek or tuck slide (the matrix's e and f).
function patchHome(node) {
  const r = node.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(node.closest(".pn-companion")).transform);
  return { left: r.left - m.e, right: r.right - m.e, top: r.top - m.f, bottom: r.bottom - m.f };
}
function patchFit() {
  const el = document.querySelector(".pn-companion"); if (!el) return;
  const fig = el.querySelector(".pn-co-figure"), bubble = el.querySelector(".pn-co-bubble");
  if (innerWidth > 600 || el.classList.contains("open") || !bubble.hidden) { el.classList.remove("pn-peek"); return; }
  el.classList.toggle("pn-peek", patchCovers(patchHome(fig), (x, y) => document.elementsFromPoint(x, y), x => el.contains(x)));
}
addEventListener("resize", () => { clearTimeout(patchFitTimer); patchFitTimer = setTimeout(patchFit, 150); }, { passive: true });
addEventListener("hashchange", () => { clearTimeout(patchFitTimer); patchFitTimer = setTimeout(patchFit, 600); });
// A page that grows after it opens (a lazy lab body, fonts, a folded section opening) can slide content under him too.
if ("ResizeObserver" in globalThis) new ResizeObserver(() => { clearTimeout(patchFitTimer); patchFitTimer = setTimeout(patchFit, 250); }).observe(document.body);
function unmountCompanion() { clearInterval(patchIdleTimer); clearTimeout(patchBubbleTimer); patchEl?.remove(); patchEl = null; }

try { sessionStorage.removeItem("pn-reload"); } catch (e) {}  // the app arrived (see the script in site_template.html)
renderXP();
route();
setTimeout(() => loadLate().catch(() => {}), 0);  // tried again when a page needs it
mountCompanion();
setTimeout(patchFit, 800);
document.fonts?.ready.then(() => setTimeout(patchFit, 50));

// Offline support (static/sw.js): network first, so online visits always get the latest build; the copies it keeps
// are only used when there's no connection. Only on a real origin (https, or localhost while testing).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
