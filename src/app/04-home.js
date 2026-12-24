/* ---------- views ---------- */
const VIEWS = {};
const main = $("main");


/* ---------- theme ---------- */
const SUN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
function paintThemeBtn() {
  const light = document.documentElement.dataset.theme === "light", b = $("theme-btn");
  b.innerHTML = light ? MOON_ICON : SUN_ICON;
  b.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
  b.title = b.getAttribute("aria-label");
}
$("theme-btn").addEventListener("click", () => {
  const light = document.documentElement.dataset.theme !== "light";
  if (light) document.documentElement.dataset.theme = "light"; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("pn-theme", light ? "light" : "dark"); } catch (e) {}
  paintThemeBtn();
});
paintThemeBtn();

/* THE ROUTE: the chosen learning path drawn as a winding road with numbered stops, like a transit map.
   Done stops are ticked, the next one is highlighted, and the road is coloured as far as you've got. */
// Positions for n stops in rows of `cols`, snaking left-right then right-left, plus the start and finish markers.
// Pure (tested in tests/page.test.mjs). Units are pixels: the map is drawn at its real width W, so text stays
// true size; rows are rowH apart and turn with radius R.
function routeLayout(n, cols, { W = 1000, rowH = 150, top = 70, R = rowH / 2, pad = 50 } = {}) {
  const m = R + pad, dx = cols > 1 ? (W - 2 * m) / (cols - 1) : 0;
  const at = i => { const row = Math.floor(i / cols), col = i % cols; return { x: row % 2 ? W - m - col * dx : m + col * dx, y: top + row * rowH, row }; };
  const stops = Array.from({ length: n }, (_, i) => at(i));
  const last = stops[n - 1] || at(0), dir = last.row % 2 ? -1 : 1;
  const finish = n % cols ? { x: last.x + dir * Math.min(dx * 0.75, 90), y: last.y, row: last.row } : at(n);
  // Tall enough for the last stop's label (up to three lines) and the finish marker, and no taller.
  return { stops, start: { x: Math.max(26, m - 70), y: top, row: 0 }, finish, height: Math.max(last.y + 112, finish.y + 40), R };
}
// The road through a list of positions: straight along a row, a half-circle at each end where it turns.
function routePath(points, R) {
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (b.row === a.row) { d += ` L${b.x} ${b.y}`; continue; }
    const right = a.row % 2 === 0;  // even rows run left to right, so they turn on the right
    d += ` A${R} ${R} 0 0 ${right ? 1 : 0} ${a.x} ${b.y} L${b.x} ${b.y}`;
  }
  return d;
}
const routeWrap = (text, max) => text.split(" ").reduce((lines, w) => { const l = lines[lines.length - 1]; if (l && (l + " " + w).length <= max) lines[lines.length - 1] = l + " " + w; else lines.push(w); return lines; }, []).slice(0, 3);
const KIND_WORD = { lesson: "Lesson", lab: "Lab", mission: "Mission", agency: "Agency", game: "Game", ctf: "Flags", prove: "Exam" };
let routeId = null;
function routePathChoice() {
  if (!routeId) { try { routeId = localStorage.getItem("pn-route"); } catch (e) {} }
  const started = DATA.paths.find(p => !P.paths[p.id] && pathSteps(p).some(st => st.done));
  return DATA.paths.find(p => p.id === routeId) || started || DATA.paths.find(p => p.id === "awareness") || DATA.paths[0];
}
function drawRoute() {
  const box = $("route"); if (!box) return;
  const p = routePathChoice(), steps = pathSteps(p), next = nextCore(steps), { done, total } = pathTally(steps);
  box.dataset.trail = p.id;  // a stop or Start link here puts you on this route
  const W = Math.max(300, box.clientWidth), cols = W < 520 ? 2 : W < 820 ? 4 : 6, maxCh = cols <= 2 ? 16 : 17;
  const L = routeLayout(steps.length, cols, cols <= 2 ? { W, rowH: 145, R: 46, pad: 40 } : { W });
  routeWidth = box.clientWidth;
  const reached = next === -1 ? [L.start, ...L.stops, L.finish] : [L.start, ...L.stops.slice(0, next + 1)];
  const short = t => t.replace(/^Path to /, "");
  const now = next === -1
    ? `<header class="route-now"><h1 id="route-h">Route complete</h1><p class="muted">${esc(short(p.title))}. Pick another below.</p></header>`
    : `<header class="route-now"><p class="eyebrow">${esc(short(p.title))} · ${done} of ${total}</p><h1 id="route-h">${esc(steps[next].label)}</h1><a class="btn brand" href="${steps[next].href}">${done ? "Continue" : "Start"} →</a></header>`;
  box.innerHTML = `${now}
    ${isNewcomer() ? "" : `<div class="row route-paths" role="group" aria-label="Choose a route">${DATA.paths.map(x => `<button type="button" class="chip" data-route="${esc(x.id)}" aria-pressed="${x.id === p.id}">${esc(short(x.title))}</button>`).join("")}</div>`}
    <svg class="route-map" viewBox="0 0 ${W} ${L.height}" role="group" aria-label="${esc(`${p.title}: ${total} stops, ${done} done.`)}">
      <path class="route-road" d="${routePath([L.start, ...L.stops, L.finish], L.R)}"/>
      <path class="route-road done" pathLength="1" d="${routePath(reached, L.R)}"/>
      <g class="route-start" transform="translate(${L.start.x},${L.start.y})" aria-hidden="true"><rect x="-22" y="-22" width="44" height="44" rx="10"/><text y="5" text-anchor="middle">GO</text></g>
      ${steps.map((st, i) => { const s = L.stops[i], state = (st.done ? "done" : i === next ? "next" : "todo") + (st.optional ? " opt" : "");
        return `<a href="${st.href}" class="route-stop ${state}" aria-label="${esc(`Stop ${i + 1} of ${steps.length}: ${st.label} (${KIND_WORD[st.kind] || st.kind})${st.optional ? ", optional" : ""}${st.done ? ", done" : i === next ? ", next" : ""}`)}">
          <g transform="translate(${s.x},${s.y})"><circle class="route-dot" r="19"/>
          <text class="route-n" y="5" text-anchor="middle">${i + 1}</text>${st.done ? '<g class="route-tick" transform="translate(14,-14)"><circle r="8"/><path d="M-3.5 0 l2.5 2.5 l4.5 -5"/></g>' : ""}
          <text class="route-kind" y="38" text-anchor="middle">${esc((st.optional ? "OPTIONAL " : "") + (KIND_WORD[st.kind] || st.kind).toUpperCase())}</text>
          ${routeWrap(st.label, maxCh).map((ln, k) => `<text class="route-lbl" y="${56 + k * 17}" text-anchor="middle">${esc(ln)}</text>`).join("")}</g></a>`; }).join("")}
      <g class="route-finish${next === -1 ? " done" : ""}" transform="translate(${L.finish.x},${L.finish.y})" aria-hidden="true"><rect x="-26" y="-22" width="52" height="44" rx="10"/><text y="5" text-anchor="middle">${next === -1 ? "★" : "FINISH"}</text></g>
    </svg>
    <p class="muted"><a href="#path-${esc(p.id)}">All ${steps.length} stops</a></p>`;
  box.querySelectorAll("[data-route]").forEach(b => b.addEventListener("click", () => {
    routeId = b.dataset.route; try { localStorage.setItem("pn-route", routeId); } catch (e) {}
    drawRoute(); box.querySelector(`[data-route="${routeId}"]`)?.focus();
  }));
}
// The map is drawn at its real width, so redraw when that changes (once the resizing settles).
let routeWidth = 0, routeTimer = null;
addEventListener("resize", () => { clearTimeout(routeTimer); routeTimer = setTimeout(() => { const b = $("route"); if (b && Math.abs(b.clientWidth - routeWidth) > 8) drawRoute(); }, 120); });

/* TODAY */
// Someone who hasn't done anything yet gets a calmer home page: four ways in, their route, a beginner question,
// and the news as one line. Once they've earned any XP or finished anything, the full page returns.
const isNewcomer = () => !P.xp && !count(P.done) && !count(P.labs) && !count(P.missions) && !count(P.agency);
// Carry on (12 Dec, the owner): someone coming back gets "Carry on" as the hero's first button instead of "Start with
// the basics". Pure: the unfinished activity they last opened (lastActivity) comes first; otherwise the next core stop
// of the path they're on (this visit's trail first, then the started path with the most stops done). Null for a
// first visit, or when every started path is finished, so the basics button stays.
function carryOnPick(last, paths, trail) {
  if (last) return { href: last.href, label: last.label, why: `${last.kind} you started`, trail: null };
  const live = paths.map(p => ({ p, core: p.steps.filter(st => !st.optional) }))
    .map(x => ({ ...x, done: x.core.filter(st => st.done).length }))
    .filter(x => x.done > 0 && x.done < x.core.length && !x.p.finished);
  const pick = live.find(x => x.p.id === trail) || live.sort((a, b) => b.done - a.done)[0];
  if (!pick) return null;
  const st = pick.core.find(s => !s.done);
  return { href: st.href, label: st.label, why: `Next in ${pick.p.title} (${pick.done} of ${pick.core.length} done)`, trail: pick.p.id };
}
// Shared with Patch (09-shell), so the hero's Carry on and his "What should I do next?" never disagree.
function carryOnNow() {
  let raw = null; try { raw = localStorage.getItem(LAST_KEY); } catch (e) {}
  return carryOnPick(lastActivity(raw), DATA.paths.map(p => ({ id: p.id, title: p.title, steps: pathSteps(p), finished: !!P.paths[p.id] })), trailId());
}
function carryOnHtml() {
  const c = carryOnNow();
  if (!c) return null;
  return { cta: `<a class="btn brand lg" href="${esc(c.href)}"${c.trail ? ` data-trail="${esc(c.trail)}"` : ""}>Carry on&nbsp;→</a>`,
    line: `<p class="hh-resume"><span>${esc(c.why)}:</span> <b>${esc(c.label)}</b></p>` };
}
// The journey: pick a role (or start with the basics) and follow its ladder. Certs live under Exams, not here, so the
// list answers one question — "who do you want to become?" — instead of mixing roles, exams and levels.
// Every job on the site has one name, from content/careers.json (`name`); the path and the careers page use it too (20 Nov,
// the owner's "coherent from beginning to end": the home page had 3 jobs and two other names for them).
const ROLES = [
  { id: "awareness", eyebrow: "New here", title: "Start with the basics", text: "No experience needed. Spot scams, protect your accounts and build the base.", cta: "Start the basics", img: "cia-triad" },
  { id: "it-support", eyebrow: "Fixer", text: "The most common way in: networks, Linux, Wi-Fi and fixing what breaks.", img: "networking" },
  { id: "network-engineer", eyebrow: "Engineer", text: "Design, configure and troubleshoot the networks organisations rely on.", img: "topologies" },
  { id: "soc", eyebrow: "Defender", text: "The most common first security job: watch alerts, investigate, respond.", img: "soc" },
  { id: "pentest", eyebrow: "Breaker", text: "Break web apps with permission, then explain the risk and the fix.", img: "recon-basics" },
  { id: "cloud", eyebrow: "Builder", text: "Lock down cloud accounts, keys and the software supply chain.", img: "open-bucket" },
  { id: "grc", eyebrow: "Adviser", text: "Risk, rules and frameworks: help a business make security decisions.", img: "risk" },
];
const jobName = id => DATA.careers?.paths?.find(c => c.id === id)?.name;
// How the site fits together, in the order a learner meets it; each step opens where that happens.
const HOW = [
  ["learn", "Learn", "A short lesson: one picture, one idea.", "#learn", '<path d="M3 5.5c2.5-1 5.5-1 9 1 3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5V20"/>'],
  ["practise", "Practise", "Try it in a lab: a terminal, a log, a real-looking page.", "#missions", '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>'],
  ["investigate", "Investigate", "Work a realistic case: alerts, logs and people.", "#agency", '<circle cx="10.5" cy="10.5" r="6"/><path d="M20 20l-5-5"/>'],
  ["job", "On the job", "The jobs it leads to, and the path and exam that get you there.", "#careers", '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/>'],
];
// Four tiles in the order a learner meets them (20 Nov: square tiles, no numbers, arrows or footnote, the owner's call).
function howItWorks() {
  return `<section class="how" aria-labelledby="how-h"><h2 id="how-h" class="eyebrow how-label">How it works</h2>
    <ol class="how-steps">${HOW.map(([k, t, d, h, ic]) => `<li class="how-${k}"><a href="${h}"><span class="how-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ic}</svg></span><b>${t}</b><span class="how-d">${d}</span><span class="how-go" aria-hidden="true">Open →</span></a></li>`).join("")}</ol></section>`;
}
// A visible route into BUILD, using the existing Network Builder as the flagship practical environment.
// This is a signpost to existing experiences, not a new learning product or duplicate catalogue.
function buildHomeFeature() {
  return `<section class="home-build" aria-labelledby="home-build-h">
    <div class="home-build-copy"><p class="eyebrow">BUILD · INTERACTIVE WORKSHOPS</p>
      <h2 id="home-build-h">Don't just read about it. <em>Build it.</em></h2>
      <p>Connect devices, configure systems and experiment with the technology behind the lessons. Start with a network and watch it grow as you learn.</p>
      <div class="home-build-links"><a class="btn brand" href="#build">Explore BUILD →</a><a class="link-btn" href="#build-network-builder">Open Network Builder ↗</a></div>
    </div>
    <a class="home-build-feature" href="#build-network-builder" aria-label="Open Network Builder: build your first network">
      <span class="home-build-art" aria-hidden="true"><img src="img/build-network-feature.webp" alt="" loading="lazy"></span>
      <span class="home-build-feature-copy"><span class="eyebrow">FLAGSHIP EXPERIENCE · NETWORKING</span><b>Network Builder</b><span>Start with two computers. Build towards switches, routers, VLANs and network security.</span><strong>Build your first network →</strong></span>
    </a>
  </section>`;
}
// Exam prep as five cards, each with its own drawn emblem (20 Nov; A+ Core 1 and Core 2 added 26 Nov). Not CompTIA's logos: their certification marks are
// for certified people, and a learning site showing them could look endorsed. A+ violet, Network+ cyan, Security+ green, PenTest+ red.
const EXAMS = {
  "a-plus-core-1": { mono: "A+", tone: "ap", line: "Hardware, networking basics and fixing faults: where IT support starts.",
    art: '<g class="xa-pat"><rect x="30" y="40" width="56" height="56" rx="6"/><path d="M42 40v-14M58 40v-14M74 40v-14M42 96v14M58 96v14M74 96v14M30 56h-14M30 80h-14M86 56h14M86 80h14"/><path d="M300 150h40v-30h40M300 170h60M320 40h-40v30h-30M360 60v40"/><circle cx="380" cy="120" r="4"/><circle cx="250" cy="70" r="4"/><circle cx="360" cy="170" r="4"/></g>' },
  "a-plus-core-2": { mono: "A+", tone: "ap", line: "Windows, Linux, security and the day job. Take it with Core 1.",
    art: '<g class="xa-pat"><rect x="26" y="34" width="84" height="58" rx="6"/><path d="M26 48h84M36 41h4M46 41h4M56 41h4"/><path d="M40 66l10 8-10 8M58 82h22"/><path d="M300 40h70v50h-70zM300 56h70M318 120l17-10 17 10v18c0 12-8 20-17 24-9-4-17-12-17-24z"/></g>' },
  "network-plus": { mono: "N+", tone: "net", line: "How networks work, and how to fix them when they don't.",
    art: '<g class="xa-pat"><path d="M40 40L110 70L70 140L150 160M110 70L190 40M300 50L350 110L330 170L250 150M350 110L380 60"/><circle cx="40" cy="40" r="4"/><circle cx="110" cy="70" r="4"/><circle cx="70" cy="140" r="4"/><circle cx="150" cy="160" r="4"/><circle cx="190" cy="40" r="4"/><circle cx="300" cy="50" r="4"/><circle cx="350" cy="110" r="4"/><circle cx="330" cy="170" r="4"/><circle cx="250" cy="150" r="4"/><circle cx="380" cy="60" r="4"/></g>' },
  "security-plus": { mono: "S+", tone: "sec", line: "The core security exam, and a common bar for a first security job.",
    art: '<g class="xa-pat"><path d="M60 30l40 14v34c0 26-18 40-40 48-22-8-40-22-40-48V44z"/><path d="M340 70l34 12v28c0 22-15 34-34 40-19-6-34-18-34-40V82z"/><path d="M40 170h60M300 30h80M20 110h20M360 175h30"/></g>' },
  "pentest-plus": { mono: "P+", tone: "pen", line: "Testing systems with permission. Best taken after Security+.",
    art: '<g class="xa-pat"><circle cx="70" cy="70" r="38"/><circle cx="70" cy="70" r="18"/><path d="M70 20v22M70 98v22M20 70h22M98 70h22"/><circle cx="335" cy="140" r="30"/><path d="M335 100v18M335 162v18M295 140h18M357 140h18"/></g>' },
};
function examCards() {
  const card = c => {
    const x = EXAMS[c.version ? c.version.of : c.id]; if (!x) return "";
    const objs = c.domains.reduce((n, d) => n + d.objectives.length, 0);
    return `<a class="xcard xc-${x.tone}" href="#cert-${esc(c.id)}">
      <svg class="xa" viewBox="0 0 400 200" aria-hidden="true">${x.art}<g class="xa-badge" transform="translate(200 100)"><path class="xa-hex" d="M0-62L54-31V31L0 62L-54 31V-31z"/><path class="xa-hex2" d="M0-50L43-25V25L0 50L-43 25V-25z"/><text class="xa-mono" y="10" text-anchor="middle">${x.mono}</text></g></svg>
      <span class="xc-code">${esc(c.exam)}</span><h3>${esc(c.name.replace(/^CompTIA /, ""))}</h3><p>${esc(x.line)}</p>
      <span class="xc-meta">${objs} objectives · ${(c.questions || []).length} questions${(c.pbqs || []).length ? ` · ${c.pbqs.length} PBQs` : ""}</span><span class="xc-go">Start prep →</span></a>`;
  };
  return `<section class="how exams-home" aria-labelledby="xh-h"><h2 id="xh-h" class="how-title">Going for a certificate?</h2>
    <div class="xgrid">${DATA.certs.map(card).join("")}</div></section>`;
}
// One card for a job path, on the home page and on Learn (26 Nov: Learn had its own plainer card for the same paths).
function roleCard(r, featured = false) {
  const p = DATA.paths.find(x => x.id === r.id);
  if (!p) return "";
  const { done: n, total } = pathTally(pathSteps(p)), done = P.paths[r.id];
  const cta = done ? "Look again" : n ? "Continue" : r.cta || "Start the path";
  return `<a class="lcard art-card start-card role-card${featured ? " role-feature" : ""}" href="#path-${esc(r.id)}" data-trail="${esc(r.id)}">${cardArt(r.img)}
      ${done ? '<span class="done">DONE</span>' : ""}<span class="eyebrow">${esc(r.eyebrow)}</span><h3>${esc(r.title || jobName(r.id) || p.title)}</h3><p>${esc(r.text)}</p>
      <span class="role-meta">${done ? total + " stops, finished" : n ? n + " of " + total + " stops" : total + " stops"}</span><span class="start-cta">${esc(cta)} →</span></a>`;
}
function roleCards() {
  const [starter, ...paths] = ROLES;
  return `<section class="start roles" aria-labelledby="roles-h"><h2 id="roles-h" class="how-title">Where are you headed?</h2>
    <div class="role-starter">${roleCard(starter, true)}</div>
    <div class="role-paths-heading"><h3>Choose a direction</h3><span class="muted">Six career paths</span></div>
    <div class="start-grid">${paths.map(r => roleCard(r)).join("")}</div></section>`;
}
// The tools are not jobs, and the cards are not job cards: a prompt, not a photograph.
const TOOLS = [
  { id: "linux", title: "Linux", text: "Sit at a prompt and finish the task. No list of commands to copy.", prompt: "analyst@web-01:~$ " },
  { id: "windows", title: "Windows", text: "Open Windows Terminal, then practise CMD and PowerShell for files, system checks and troubleshooting.", prompt: "C:\\Users\\analyst> ", host: "PC-04" },
  { id: "python", title: "Python", text: "Read a script, change an if, then type one of your own. You can start here without Linux.", prompt: "analyst@web-01:~$ python3 " },
];
function toolCards() {
  const card = r => {
    const p = DATA.paths.find(x => x.id === r.id);
    if (!p) return "";
    const steps = (p.steps || []).length, done = P.paths[r.id];
    const nDone = (p.steps || []).filter(s => s.type === "lab" && (P.labs || {})[s.id]).length;
    const locked = p.after && !P.paths[p.after];
    const drillLeft = p.drill && done && !(P.labs || {})[p.drill];
    const cta = locked ? "See what it is" : drillLeft ? "One more" : done ? "Look again" : nDone ? "Continue" : "Start the path";
    const content = `
      <span class="tool-screen" aria-hidden="true"><span class="tool-top"><i></i><i></i><i></i><span>${esc(r.host || "web-01")}</span></span><span class="tool-line"><span class="ps">${esc(r.prompt)}</span><span class="cur"></span></span>${locked ? '<span class="tool-lock">Finish Linux first</span>' : ""}</span>
      ${done ? '<span class="done">DONE</span>' : ""}<h3>${esc(r.title)}</h3><p>${esc(r.text)}</p>
      <span class="role-meta">${locked ? "Locked until Linux is finished" : done ? steps + " stops, finished" : nDone ? nDone + " of " + steps + " stops" : steps + " stops"}</span><span class="start-cta">${esc(cta)} →</span>`;
    const href = drillLeft ? "#lab-" + esc(p.drill) : "#path-" + esc(r.id);
    if (r.id === "python") return `<article class="tool-card tool-card-python"><a class="tool-card-main" href="${href}" data-trail="${esc(r.id)}">${content}</a>
      <a class="tool-workshop-link" href="#python">Open the Python workshop · ${pyDone() ? `${pyDone()} of ${PY_TOPICS.length} lessons done` : "nine guided lessons"} →</a></article>`;
    return `<a class="tool-card${locked ? " locked" : ""}" href="${href}" data-trail="${esc(r.id)}">${content}</a>`;
  };
  return `<section class="start tools-home" aria-labelledby="tools-h"><h2 id="tools-h" class="how-title">The tools</h2>
    <div class="start-grid">${TOOLS.map(card).join("")}</div></section>`;
}
VIEWS.today = () => {
  const news = DATA.news, m = DATA.meta;
  const kev = DATA.kev.slice().sort((a, b) => b.kev.added.localeCompare(a.kev.added));
  const sources = new Set(news.map(n => n.source)).size;
  const counts = {};
  news.forEach(n => n.topics.forEach(t => counts[t] = (counts[t] || 0) + 1));
  const trend = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const top = trend[0];
  const featured = news.filter(n => n.topics.length);

  // The desk photo's monitor shows a live terminal (static/js/hero.js), warped onto the screen's corners.
  // One of its scenes asks a lesson's own question: today's lesson, so only that one's text is fetched.
  const today = DATA.lessons[dayNumber() % DATA.lessons.length];
  const liveHero = () => Promise.all([import("./js/hero.js"), loadFull("lessons", today).catch(() => {})]).then(([m]) => { const el = main.querySelector(".home-hero"); if (el) m.mount(el, { kev: DATA.kev, news: DATA.news, lessons: DATA.lessons }); }).catch(() => {});
  const carry = carryOnHtml();
  const cta = `${carry ? carry.line : ""}<div class="hh-cta">${carry ? carry.cta : '<a class="btn brand lg" href="#path-awareness" data-trail="awareness">Start with the basics&nbsp;→</a>'}<a class="btn ghost lg" href="#learn">Browse every topic</a></div>`;
  const photoHero = `<section class="home-hero"><div class="hh-bg" aria-hidden="true"><img class="hh-img" src="img/hero-desk.webp" srcset="img/hero-desk-800.webp 800w, img/hero-desk.webp 1914w" sizes="100vw" alt="" width="1914" height="822" decoding="async" fetchpriority="high"><div class="hh-scrim"></div></div>
    <div class="hh-inner">
      <p class="hh-eyebrow">Hands-on cyber security &amp; IT</p>
      <h1 class="hh-title">Learn it. Break it. <em class="accent">Understand it.</em></h1>
      <p class="hh-sub">See how real attacks work, learn to defend against them, and understand the news behind every headline. Free, visual, and built for real exams.</p>
      ${cta}
      <p class="hh-trust">No account needed · progress stays in your browser</p>
    </div></section>`;
  // The hero is a screen (19 Nov, the owner's choice over the desk photo): a monitor bezel, the headline on its glass and the
  // live terminal in a window beside it; no stand. ?hero=photo still shows the desk photo version.
  const screenHero = `<section class="home-hero hh-monitor"><div class="hm-frame"><div class="hm-glass">
    <div class="hh-inner">
      <p class="hh-eyebrow">Hands-on cyber security &amp; IT</p>
      <h1 class="hh-title">Learn it. Break it. <em class="accent">Understand it.</em></h1>
      <p class="hh-sub">See how real attacks work, learn to defend against them, and understand the news behind every headline. Free, visual, and built for real exams.</p>
      ${cta}
      <p class="hh-trust">No account needed · progress stays in your browser</p>
    </div>
      <div class="hm-term" aria-hidden="true"></div></div>
      <div class="hm-chin" aria-hidden="true"><span class="hm-brand">PATCH<i>//</i>NOTES</span><span class="hm-led"></span></div></div></section>`;
  const hero = new URLSearchParams(location.search).get("hero") === "photo" ? photoHero : screenHero;
  if (isNewcomer()) {
    main.innerHTML = `<div class="view home">
      ${hero}
      ${howItWorks()}
      ${buildHomeFeature()}
      ${roleCards()}
    ${toolCards()}
    ${examCards()}
      <div class="split"><section class="panel" id="daily"></section>
        <aside class="panel news-line"><div class="eyebrow">This week</div><p><b>${news.length} stories</b> from ${sources} outlets, each linked to a lesson that explains it.</p><a class="btn ghost" href="#news">Read the news →</a></aside></div>
    </div>`;
    renderDaily(); animateBriefing(); liveHero();
    return;
  }
  main.innerHTML = `<div class="view home">
    ${hero}
    ${howItWorks()}
    ${buildHomeFeature()}
    ${roleCards()}
    ${toolCards()}
    ${examCards()}
    <div class="split">
      <div class="stack" style="gap:18px">
        <section class="changelog" aria-labelledby="today-h">
          <div class="win-bar"><b>this-week.log</b><span>v${esc(m.version)} · ${esc(m.dateLong)}</span></div>
          <div class="win-body">
          <div class="ver"><span class="ps">guest@patchnotes</span>:<i style="font-style:normal;color:var(--sun)">~$</i> <span class="cmd">patchnotes --since ${m.days}d --explain</span></div>
          <h2 id="today-h">This week in security</h2>
          <ul>
            <li><span class="mk add">+</span><span><a href="#news"><span class="count" data-to="${news.length}">${news.length}</span> stories</a> from ${sources} outlets, each linked to a lesson that explains it.</span></li>
            <li><span class="mk warn">!</span><span><a href="#cves" data-radar-prio="1"><span class="count" data-to="${kev.length}">${kev.length}</span> ${kev.length === 1 ? "vulnerability" : "vulnerabilities"}</a> newly confirmed as actively exploited. These get patched first.</span></li>
            <li><span class="mk add">+</span><span><a href="#cves"><span class="count" data-to="${m.cveCount}">${m.cveCount.toLocaleString()}</span> new CVEs</a> published in the last ${m.days} days.</span></li>
            ${top ? `<li><span class="mk trend">~</span><span>Most-covered topic: <a href="#lesson-${esc(top[0])}">${esc(TOPIC_NAME(top[0]))}</a>, in <span class="count" data-to="${top[1]}">${top[1]}</span> stories.</span></li>` : ""}
          </ul>
          </div>
        </section>
        <section class="panel">
          <div class="panel-title"><h2>Top stories</h2><a class="link-btn" href="#news">All ${news.length} stories →</a></div>
          <div class="stories">${featured.slice(0, 3).map(storyHtml).join("")}</div>
        </section>
      </div>
      <aside class="stack" style="gap:18px">
        <section class="panel" id="daily"></section>
        ${stackItems().length ? stackCard() : ""}
        <section class="panel">
          <div class="panel-title"><h2>Patch these first</h2><a class="link-btn" href="#cves" data-radar-prio="1">Radar →</a></div>
          <div class="kev-list">${kev.slice(0, 5).map(c => `<div class="kev-item"><b>${esc(c.kev.name)}</b><span>${esc(c.id)} · added ${esc(c.kev.added)}${c.kev.ransomware ? " · used by ransomware" : ""}</span></div>`).join("") || '<p class="muted">None this week.</p>'}</div>
        </section>
      </aside>
    </div>
  </div>`;
  renderDaily();
  drawRoute();
  animateBriefing(); liveHero();
};

// BUILD: a dedicated home for interactive construction and configuration experiences.
VIEWS.build = () => {
  const cards = [
    {n:"01",title:"Inside a computer",kind:"PC BUILDER · IT FOUNDATIONS",desc:"Explore a desktop PC's parts, see how they connect, then test your assembly knowledge.",meta:"PC components · Assembly challenge",href:"#lesson-computer-anatomy",cta:"Open experience",state:"AVAILABLE",image:"img/cards/computer-anatomy.webp",alt:"An open desktop PC case showing its motherboard, cooler, memory and graphics card"},
    {n:"02",title:"Network builder",kind:"NETWORKING",desc:"Connect PCs, switches and routers. Set IP addresses, split networks with VLANs, create trunks, and route between networks.",meta:"Live topology · VLANs · Trunks · Routing",href:"#build-network-builder",cta:"Open builder",state:"AVAILABLE",image:"img/cards/network-builder.webp",alt:"A small network switch on a desk with four patch cables plugged in"},
    {n:"03",title:"System builder",kind:"OPERATING SYSTEMS",desc:"Secure a workstation: disable unused accounts, configure services, set file permissions, and test who can access each file.",meta:"Accounts · Services · Permissions · Access tests",href:"#build-system-builder",cta:"Open builder",state:"AVAILABLE",image:"img/cards/system-builder.webp",alt:"A small form-factor workstation with its lid removed, showing storage, memory and cooling"},
    {n:"04",title:"Security builder",kind:"DEFENSIVE CONFIGURATION",desc:"Harden a workstation with firewall rules, endpoint protection and MFA. Test which network connections are allowed.",meta:"Firewall · Endpoint protection · MFA · Attack surface",href:"#build-security-builder",cta:"Open builder",state:"AVAILABLE",image:"img/cards/security-builder.webp",alt:"A physical security key beside a compact network appliance"},
  ];
  main.innerHTML = `<div class="view build-view">
    <header class="view-head"><h1>Build it. Understand it.</h1><p>Assemble, connect and configure things, then see what happens.</p></header>
    <section class="build-grid" aria-label="Build experiences">${cards.map(c => `<article class="build-card build-card-${c.n} ${c.state === "AVAILABLE" ? "is-ready" : "is-planned"}">
      <div class="build-card-media">${c.prompt ? `<span class="tool-screen build-prompt" aria-hidden="true"><span class="tool-top"><i></i><i></i><i></i><span>${esc(c.prompt[0])}</span></span><span class="tool-line"><span class="ps">${esc(c.prompt[1])} </span><span class="cur"></span></span></span>` : `<img src="${c.image}" alt="${c.alt}" loading="lazy">`}<span class="build-card-number">${c.n}</span>${c.state === "AVAILABLE" ? "" : `<span class="build-state">${c.state}</span>`}</div>
      <div class="build-card-body"><p class="eyebrow">${c.kind}</p><h2>${c.title}</h2><p>${c.desc}</p><div class="build-meta">${c.meta}</div>
      ${c.state === "AVAILABLE" ? `<a class="btn brand" href="${c.href}">${c.cta}<span class="sr-only">: ${c.title}</span> →</a>` : `<span class="build-soon">${c.cta}</span>`}</div>
    </article>`).join("")}</section>
  </div>`;
};

// Bring the daily briefing to life on open: the command types out and the headline numbers count up.
// Both respect reduced motion by jumping straight to the final state.
const prefersReduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
function countUp(el, ms = 900) {
  const to = Number(el.dataset.to); if (!Number.isFinite(to)) return;
  if (prefersReduced() || to <= 0) { el.textContent = to.toLocaleString("en-GB"); return; }
  const t0 = performance.now();
  const step = now => { const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(to * e).toLocaleString("en-GB"); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function typeLine(el, ms = 30) {
  const full = el.textContent; if (!full || prefersReduced()) return;
  el.textContent = ""; el.classList.add("typing"); let i = 0;
  const tick = () => { el.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(tick, ms); else el.classList.remove("typing"); };
  setTimeout(tick, 220);
}
function animateBriefing() {
  main.querySelectorAll(".changelog .count").forEach(el => countUp(el));
  const cmd = main.querySelector(".changelog .ver .cmd"); if (cmd) typeLine(cmd);
}

document.addEventListener("click", e => { const r = e.target.closest?.("[data-reset-lab]"); if (r) resetLab(r.dataset.resetLab); });

/* STACK ("Am I affected?") */
const STACK = Object.fromEntries(DATA.stack.map(s => [s.id, s]));
const stackItems = () => (P.stack || []).map(id => STACK[id]).filter(Boolean);
const stackHits = text => { const t = text.toLowerCase(); return stackItems().filter(s => s.terms.some(w => t.includes(w))); };
// Vulnerabilities match on the affected product names (vendor + product), not on description text,
// so a library bug that merely mentions Windows doesn't tell a Windows user to update.
const stackHitsCve = c => {
  const prod = " " + c.products.join(" | ").toLowerCase() + " ", d = c.description.toLowerCase();
  return stackItems().filter(s => s.cpe.some(w => prod.includes(" " + w)) || (s.desc || []).some(w => d.includes(w)));
};
function stackCard() {
  if (!stackItems().length) return `<section class="panel stack-cta"><div class="eyebrow">Am I affected?</div><h2>Personal alerts</h2>
    <p class="muted">Pick your phone, browser and router. We'll flag what affects you.</p>
    <a class="btn brand" href="#stack" style="justify-self:start">Set up · +10 XP</a></section>`;
  const stories = DATA.news.filter(n => stackHits(n.title + " " + n.snippet).length);
  const vulns = DATA.cves.filter(c => (c.kev || c.priority <= 3) && stackHitsCve(c).length).sort((a, b) => a.priority - b.priority);
  const advice = vulns.slice(0, 3).map(c => {
    const what = stackHitsCve(c).map(s => s.label).join(", ");
    return `<div class="kev-item ${c.kev ? "" : "soft"}"><b>${c.kev ? "Update now" : "Update soon"}: ${esc(what)}</b><span>${esc(c.id)} · ${c.kev ? "being exploited" : PRIO[c.priority].label.toLowerCase()} · <a href="#cves" data-cve="${esc(c.id)}">details</a></span></div>`;
  }).join("");
  return `<section class="panel"><div class="panel-title"><h2>Your stack</h2><a class="link-btn" href="#stack">Edit</a></div>
    <p class="muted" style="font-size:0.9rem">${stackItems().map(s => esc(s.label)).join(" · ")}</p>
    <p><strong>${stories.length}</strong> ${stories.length === 1 ? "story mentions" : "stories mention"} your tech this week${stories.length ? ` · <a href="#news" data-news-stack="1">show them</a>` : ""}.</p>
    ${advice || `<p class="muted" style="font-size:0.9rem">No exploited or critical vulnerabilities for your stack ${CVES_READY ? "this week" : "in the exploited list"}. Nice.</p>`}
  </section>`;
}
VIEWS.stack = () => {
  const chosen = new Set(P.stack || []);
  const groups = [...new Set(DATA.stack.map(s => s.group))];
  main.innerHTML = `<div class="view"><div class="view-head"><a class="link-btn" href="#today">← Today</a><div class="eyebrow">Am I affected?</div><h1>What do you use?</h1>
</div>
    <div class="stack" id="stack-pick">${groups.map(g => `<section class="stack" style="gap:8px"><h2 class="eyebrow">${esc(g)}</h2><div class="row">${DATA.stack.filter(s => s.group === g).map(s => `<button class="chip" data-stack="${esc(s.id)}" aria-pressed="${chosen.has(s.id)}">${esc(s.label)}</button>`).join("")}</div></section>`).join("")}</div>
    <div class="row"><button class="btn brand" id="stack-save">Save my stack</button><span class="muted" id="stack-n">${chosen.size} selected</span></div></div>`;
  $("stack-pick").addEventListener("click", e => {
    const b = e.target.closest("[data-stack]"); if (!b) return;
    chosen.has(b.dataset.stack) ? chosen.delete(b.dataset.stack) : chosen.add(b.dataset.stack);
    b.setAttribute("aria-pressed", chosen.has(b.dataset.stack)); $("stack-n").textContent = `${chosen.size} selected`;
  });
  $("stack-save").addEventListener("click", () => {
    const first = !(P.stack && P.stack.length);
    P.stack = [...chosen];
    if (first && P.stack.length) award(10, "Stack set up"); else progressChanged();
    location.hash = "today";
  });
};

function renderDaily() {
  const box = $("daily"); if (!box) return;
  // Until a few lessons are done, the daily question comes from the everyday-security route's topics
  // (phishing, passwords, breaches...), not technical ones like CVSS.
  const basics = new Set((DATA.paths.find(p => p.id === "awareness")?.steps || []).filter(st => st.type === "lesson").map(st => st.id));
  const easy = DATA.quiz.filter(x => basics.has(x.topic));
  const pool = count(P.done) < 3 && easy.length ? easy : DATA.quiz;
  const q = mixOptions(pool[dayNumber() % pool.length], seededRand(dayNumber() + 7));
  const today = todayStr();
  const answered = P.daily && P.daily.date === today ? P.daily.choice : null;
  box.innerHTML = `<div class="panel-title"><div class="eyebrow">Daily challenge</div><span class="eyebrow">Days practised: ${count(P.days)}</span></div>`;
  box.appendChild(quizBlock(q, {
    answered,
    onAnswer: (choice, correct) => {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yStr = dateStr(y);
      P.streak = P.lastDaily === yStr ? (P.streak || 0) + 1 : 1;
      P.lastDaily = today; P.daily = { date: today, choice };
      saveP();
      if (correct) award(20, "Daily challenge"); else renderXP();
      box.querySelector(".eyebrow:last-child").textContent = `Days practised: ${count(P.days)}`;
      const more = document.createElement("p");
      more.className = "muted"; more.style.fontSize = "0.88rem";
      more.innerHTML = `New question tomorrow. ${LESSON[q.topic] ? `Brush up: <a href="#lesson-${esc(q.topic)}">${esc(LESSON[q.topic].title)}</a>` : ""}`;
      box.appendChild(more);
    }
  }));
}

function storyHtml(s) {
  const seen = new Set();
  return `<article class="story">
    <div class="meta"><span>${esc(s.source)}</span><span>${ago(s.date)}</span><a class="read" href="${esc(s.link)}" target="_blank" rel="noopener">Read the story ↗</a></div>
    <h3>${gloss(s.title, 1, seen)}</h3>
    ${s.snippet ? `<p class="snip">${gloss(s.snippet, 2, seen)}</p>` : ""}
    ${DATA.explainers && DATA.explainers[s.link] ? `<details class="eli" data-read="${esc(s.link)}"><summary>What this means</summary><p>${gloss(DATA.explainers[s.link], 4)}</p><p class="ai-note">AI-written explanation, fact-checked against the original article and official vulnerability records. Read the full story for details.</p></details>` : ""}
    ${s.topics.length || s.cves.length ? `<div class="row">${s.topics.filter(t => LESSON[t]).map(t => `<a class="topic" href="#lesson-${esc(t)}">Learn: ${esc(TOPIC_NAME(t))}</a>`).join("")}${s.cves.map(c => CVE_IDS.has(c) ? `<button class="cvetag" data-cve="${esc(c)}" title="Open on the CVE Radar">${esc(c)}</button>` : `<a class="cvetag" href="https://nvd.nist.gov/vuln/detail/${esc(c)}" target="_blank" rel="noopener" title="Open on NVD">${esc(c)} ↗</a>`).join("")}</div>` : ""}
  </article>`;
}

