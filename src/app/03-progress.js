/* ---------- progress & XP (stored only in this browser) ---------- */
const PKEY = "patch-notes-progress";
const RANKS = [[0, "guest"], [100, "intern"], [300, "analyst"], [700, "hunter"], [1500, "responder"], [3000, "root"]];
const FRESH = () => ({ xp: 0, done: {}, daily: null, streak: 0, lastDaily: null, best: {}, flags: {}, labs: {}, labSteps: {}, paths: {}, terms: {}, read: {}, badges: {}, stack: null, log: [], days: {}, missions: {}, exam: {}, mocks: {}, mockPrefs: {}, examDates: {}, certVersion: {}, agency: {}, review: {}, pbq: {}, python: {} });
// Progress is untrusted input: it lives in the browser (anyone can edit it) and can be restored from a file.
// Keep only known fields of the right type, and coerce the XP history so nothing in it can become HTML.
function cleanProgress(src) {
  if (!src || typeof src !== "object" || Array.isArray(src) || typeof src.xp !== "number" || !isFinite(src.xp)) throw new Error("not progress");
  const out = FRESH(), extra = { intro: "", egg: "" };  // flags set later in a visit, not in FRESH
  for (const k of [...Object.keys(out), ...Object.keys(extra)]) {
    const v = k in out ? out[k] : extra[k], got = src[k];
    if (got === undefined || got === null) continue;
    const ok = v === null || v === "" ? ["string", "number", "boolean", "object"].includes(typeof got)  // optional fields
      : Array.isArray(v) ? Array.isArray(got) : typeof got === typeof v && !Array.isArray(got);
    if (ok) out[k] = got;
  }
  out.xp = Math.max(0, Math.round(out.xp));
  out.log = out.log.filter(x => x && typeof x === "object").slice(0, 200)
    .map(x => ({ d: String(x.d ?? "").slice(0, 20), why: String(x.why ?? "").slice(0, 120), n: Number(x.n) || 0 }));
  // Mock exam scores per cert: keep only plain numbers and a short date, the last 20 of each.
  out.mocks = Object.fromEntries(Object.entries(out.mocks).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && Array.isArray(v))
    .map(([k, v]) => [k, v.filter(x => x && typeof x === "object").slice(-20).map(x => ({ d: String(x.d ?? "").slice(0, 10), score: Math.max(0, Number(x.score) || 0), total: Math.max(0, Number(x.total) || 0), ...(x.practice ? { practice: 1 } : {}) }))]));
  // Mock exam options (exam.js mockSettings): a length, timed or not, and when feedback shows. Nothing else survives.
  { const m = out.mockPrefs, n = Math.round(Number(m.n)); out.mockPrefs = { ...(n >= 1 && n <= 90 ? { n } : {}), ...(m.timed === false ? { timed: false } : {}), ...(m.feedback === "each" ? { feedback: "each" } : {}) }; }
  // Exam dates the learner has set (cert id -> YYYY-MM-DD), for the week-by-week plan. Anything else is dropped.
  out.examDates = Object.fromEntries(Object.entries(out.examDates).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)).slice(0, 20));
  // Which version of an exam is being studied (exam id -> version id). useVersions checks both are real.
  out.certVersion = Object.fromEntries(Object.entries(out.certVersion).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v)).slice(0, 20));
  // Performance-based questions: the best score (a whole percentage) per PBQ id. Anything else is dropped.
  out.pbq = Object.fromEntries(Object.entries(out.pbq).filter(([k, v]) => /^[a-z0-9-]{1,60}$/.test(k) && Number.isFinite(Number(v)) && v !== "" && v !== null && typeof v !== "boolean").slice(0, 5000)
    .map(([k, v]) => [k, Math.min(100, Math.max(0, Math.round(Number(v))))]));
  // Agency shifts: when one was first completed and the best number of debrief checks passed.
  out.agency = Object.fromEntries(Object.entries(out.agency).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && v && typeof v === "object" && !Array.isArray(v))
    .map(([k, v]) => [k, { d: String(v.d ?? "").slice(0, 10), best: Math.min(20, Math.max(0, Math.round(Number(v.best) || 0))), total: Math.min(20, Math.max(0, Math.round(Number(v.total) || 0))), own: v.own === true }]));
  // Records of what's been done: an id (or a story's link) with the date or flag it happened. Anything else is dropped,
  // so a damaged file can't mark something done with a value nothing understands, or block recording it later.
  const keyOk = k => k.length > 0 && k.length <= 300, plain = v => (typeof v === "string" ? v.slice(0, 40) : typeof v === "number" && isFinite(v) ? v : v === true ? 1 : null);
  const record = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => keyOk(k) && plain(v) !== null).slice(0, 5000).map(([k, v]) => [k, plain(v)]));
  const isMap = v => v && typeof v === "object" && !Array.isArray(v);
  for (const k of ["done", "flags", "labs", "paths", "terms", "read", "badges", "days"]) out[k] = record(out[k]);
  // Python workshop steps (08-python.js): step id -> the date it was first completed. Ids are short lower-case words.
  out.python = Object.fromEntries(Object.entries(record(out.python)).filter(([k]) => /^[a-z]{1,30}$/.test(k)).slice(0, 50));
  out.missions = Object.fromEntries(Object.entries(out.missions).filter(([k, v]) => keyOk(k) && isMap(v)).map(([k, v]) => [k, record(v)]));
  out.exam = Object.fromEntries(Object.entries(out.exam).filter(([k, v]) => keyOk(k) && isMap(v)).slice(0, 5000)
    .map(([k, v]) => [k, { r: Math.max(0, Math.round(Number(v.r) || 0)), w: Math.max(0, Math.round(Number(v.w) || 0)), last: v.last === 1 ? 1 : 0 }]));
  // Review deck (spaced repetition): each card is a schedule of plain numbers, so a damaged file can't inject HTML
  // or absurd intervals. See static/js/review.js.
  out.review = Object.fromEntries(Object.entries(out.review).filter(([k, v]) => keyOk(k) && isMap(v)).slice(0, 5000)
    .map(([k, v]) => [k, { e: Math.min(3, Math.max(1.3, Number(v.e) || 2.5)), i: Math.min(365, Math.max(0, Math.round(Number(v.i) || 0))), due: Math.round(Number(v.due) || 0), reps: Math.min(9999, Math.max(0, Math.round(Number(v.reps) || 0))) }]));
  // Shapes the loop above can't check: the stack is a list of ids, lab steps are lists, best scores are numbers.
  out.stack = Array.isArray(out.stack) ? out.stack.filter(x => typeof x === "string").slice(0, 100) : null;
  out.labSteps = Object.fromEntries(Object.entries(out.labSteps).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.filter(x => ["string", "number"].includes(typeof x)).slice(0, 100)]));
  out.best = Object.fromEntries(Object.entries(out.best).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && Number.isFinite(Number(v)) && v !== "" && typeof v !== "boolean").map(([k, v]) => [k, Math.max(0, Math.round(Number(v)))]));
  return out;
}
const restoreProgress = file => cleanProgress(file && file.app === "patch-notes" ? file.progress : null);
let P = FRESH();
try { const saved = localStorage.getItem(PKEY); if (saved) P = cleanProgress(JSON.parse(saved)); } catch (e) {}
/* Two versions of one exam (Security+ SY0-701 and SY0-801, 23 Dec): the site shows one at a time. Each version's map has
   `version` { of, when, retires?, text }. DATA.certs and DATA.paths hold the chosen version only, so the exam list, the home
   page, routes and "Prove it" need no special cases. Results are kept per question, so they count for both. */
for (const c of ALL_CERTS) {  // shared PBQs come from the older version's copy (build.split_bodies)
  const base = c.version && ALL_CERTS.find(x => x.id === c.version.of);
  c.pbqs = (c.pbqs || []).map(q => q._shared ? { ...base.pbqs.find(x => x.id === q.id), objectives: q.objectives } : q);
}
const openVersions = (versions, today) => versions.filter(c => !c.version.retires || today <= c.version.retires);
// Their saved choice, else the older version for someone already practising it, else the newest. Pure and tested.
function versionFor(versions, { saved, studied, today }) {
  const open = openVersions(versions, today);
  return (open.find(c => c.id === saved) || (studied && open[0]) || open[open.length - 1] || versions[versions.length - 1]).id;
}
const versionsOf = group => ALL_CERTS.filter(c => c.version && c.version.of === group);
const certNow = id => { const c = ALL_CERTS.find(x => x.id === id); return c && c.version ? P.certVersion[c.version.of] || id : id; };
const pathNow = id => { const p = ALL_PATHS.find(x => x.id === id); return p && p.exam ? (ALL_PATHS.find(x => x.exam === certNow(p.exam)) || p).id : id; };
function useVersions() {
  for (const g of new Set(ALL_CERTS.filter(c => c.version).map(c => c.version.of))) {
    const vs = versionsOf(g), studied = vs.some(c => (P.mocks[c.id] || []).length || P.examDates[c.id] || c.questions.some(q => P.exam[q.id]) || c.pbqs.some(q => P.pbq[q.id] != null));
    P.certVersion[g] = versionFor(vs, { saved: P.certVersion[g], studied, today: todayStr() });
  }
  DATA.certs = ALL_CERTS.filter(c => certNow(c.id) === c.id);
  DATA.paths = ALL_PATHS.filter(p => !p.exam || certNow(p.exam) === p.exam);
}
useVersions();
const saveP = () => { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) {} };
const count = o => Object.keys(o || {}).length;
// The run of consecutive days with any practice, counted back from today. A streak stays "alive" through today
// until midnight as long as yesterday counted, so opening the site before doing anything doesn't instantly break it.
// Pure and tested in tests/page.test.mjs; reads the P.days map { "YYYY-MM-DD": 1 }.
function dayBack(str, n) { const d = new Date(str + "T00:00:00"); d.setDate(d.getDate() - n); return dateStr(d); }
function streakInfo(days, today = todayStr()) {
  const has = d => !!(days && days[d]);
  const todayDone = has(today), aliveFrom = todayDone ? today : has(dayBack(today, 1)) ? dayBack(today, 1) : null;
  let streak = 0;
  for (let d = aliveFrom; d && has(d); d = dayBack(d, 1)) streak++;
  return { streak, todayDone, alive: !!aliveFrom };
}
// The last n days as { date, done, isToday }, oldest first, for the habit-tracker dot strip.
function lastDays(days, n, today = todayStr()) {
  return Array.from({ length: n }, (_, i) => { const date = dayBack(today, n - 1 - i); return { date, done: !!(days && days[date]), isToday: date === today }; });
}
function progressChanged() { checkProgress(); saveP(); renderXP(); if (typeof drawTrail === "function") drawTrail(); }  // ticks the route bar's dot
function rank() {
  let i = 0; while (i + 1 < RANKS.length && P.xp >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  return { name: RANKS[i][1], floor: RANKS[i][0], next: next ? next[0] : null, nextName: next ? next[1] : null };
}
function renderXP() {
  const r = rank();
  const prog = r.next ? (P.xp - r.floor) / (r.next - r.floor) : 1;
  $("xp").innerHTML = `<span class="lvl">${esc(r.name)}</span><span class="bar" aria-hidden="true"><i style="width:${Math.round(prog * 100)}%"></i></span><span class="pts">${P.xp} XP</span>`;
  $("xp").title = r.next ? `${r.next - P.xp} XP to ${r.nextName}. Click for your progress.` : "Top rank reached";
  $("xp").setAttribute("aria-label", `Your progress: ${r.name}, ${P.xp} XP`);
  renderStatus();
}

// Toasts queue up so a badge unlocked by the same action doesn't hide the XP message.
// A link to a page that doesn't exist (mistyped, or a page since renamed): show the nearest section and say why.
function notFound(view) { view(); toast("That page doesn't exist, so here's the nearest section instead."); }
const toasts = [];
function toast(text) {
  toasts.push(text);
  if (toasts.length === 1) showToast();
}
function showToast() {
  if (!toasts.length) return;
  const t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status"); t.textContent = toasts[0];
  document.body.appendChild(t);
  setTimeout(() => { t.remove(); toasts.shift(); showToast(); }, 2300);
}
function gain(n, why) { P.xp += n; P.days = P.days || {}; P.days[todayStr()] = 1; P.log.unshift({ d: todayStr(), n, why }); P.log = P.log.slice(0, 40); }
function award(n, why, { quiet = false } = {}) {
  const before = rank().name;
  gain(n, why);
  if (!quiet) toast(`+${n} XP · ${why}`);
  checkProgress();
  const after = rank().name;
  if (after !== before) toast(`Access level raised: ${after}`);
  saveP(); renderXP();
}

const BADGES = [
  { id: "first-steps", name: "First steps", desc: "Finish your first lesson", test: () => count(P.done) >= 1 },
  { id: "scholar", name: "Scholar", desc: "Finish 10 lessons", test: () => count(P.done) >= 10 },
  { id: "graduate", name: "Graduate", desc: "Finish every lesson", test: () => count(P.done) >= DATA.lessons.length },
  { id: "hands-on", name: "Hands-on", desc: "Complete a lab", test: () => count(P.labs) >= 1 },
  { id: "lab-master", name: "Lab master", desc: "Complete every lab", test: () => count(P.labs) >= DATA.labs.length },
  { id: "first-flag", name: "First flag", desc: "Capture a hidden flag", test: () => count(P.flags) >= 1 },
  { id: "ctf", name: "CTF champion", desc: "Capture all 3 flags", test: () => count(P.flags) >= 3 },
  { id: "phish-proof", name: "Phish-proof", desc: "Spot every email in Phish or Legit", test: () => (P.best.phish || 0) >= DATA.phish.length },
  { id: "quiz-ace", name: "Quiz ace", desc: "Score 10/10 in the quiz", test: () => (P.best.quiz || 0) >= 10 },
  { id: "returning", name: "Returning learner", desc: "Practise on 3 different days", test: () => count(P.days) >= 3 },
  { id: "regular", name: "Regular", desc: "Practise on 7 different days", test: () => count(P.days) >= 7 },
  { id: "first-mission", name: "Mission complete", desc: "Finish any mission mode", test: () => Object.values(P.missions || {}).some(m => count(m) > 0) },
  { id: "pathfinder", name: "Pathfinder", desc: "Complete a learning path", test: () => count(P.paths) >= 1 },
  { id: "word-nerd", name: "Word nerd", desc: "Look up 25 glossary terms", test: () => count(P.terms) >= 25 },
  { id: "informed", name: "Informed", desc: "Read 10 story explanations", test: () => count(P.read) >= 10 },
  { id: "know-your-stack", name: "Know your stack", desc: "Set up “Am I affected?”", test: () => !!(P.stack && P.stack.length) },
  { id: "nice-try", name: "Nice try", desc: "Try sudo in the terminal", test: () => !!P.egg },
];
const BADGE_XP = 20, PATH_XP = 100, LAB_XP = 30;

// One place decides what's complete: path bonuses and badges are granted here, never twice.
function pathSteps(p) {
  return p.steps.map(st => {
    if (st.type === "lesson") return { ...st, label: LESSON[st.id]?.title || st.id, href: "#lesson-" + st.id, done: !!P.done[st.id], kind: "lesson", level: LESSON[st.id]?.level };
    if (st.type === "lab") { const l = DATA.labs.find(x => x.id === st.id); return { ...st, label: l ? l.title : st.id, href: "#lab-" + st.id, done: !!P.labs[st.id], kind: "lab", level: l?.level }; }
    if (st.type === "course") { const l = DATA.labs.find(x => x.id === st.id); let done = false; try { done = localStorage.getItem("pn-nb-course-complete-v2") === "1"; } catch {} return { ...st, label: l ? `Guided course: ${l.title}` : st.id, href: "#lab-" + st.id, done, kind: "course", level: l?.level }; }
    if (st.type === "mission") { const m = MISSION(st.id); return { ...st, label: m ? `${m.title} (${m.modes[st.mode]?.label || st.mode} mode)` : st.id, href: "#mission-" + st.id, done: !!(P.missions && P.missions[st.id] && P.missions[st.id][st.mode]), kind: "mission" }; }
    if (st.type === "agency") { const sh = SHIFT(st.id); return { ...st, label: sh ? `PATCH//AGENCY: ${sh.title}` : st.id, href: "#agency-" + st.id, done: !!(P.agency || {})[st.id], kind: "agency" }; }
    if (st.type === "game") return { ...st, label: `Score ${st.min}+ in Phish or Legit`, href: "#play", done: (P.best.phish || 0) >= st.min, kind: "game" };
    if (st.type === "flags") return { ...st, label: `Capture ${st.min} hidden flag${st.min > 1 ? "s" : ""}`, href: "#play", done: count(P.flags) >= st.min, kind: "ctf", flags: true };
    // A tool path inside a path says how many stops it holds, so a "26 stops" path isn't quietly 70 (5 Dec audit, A7).
    if (st.type === "path") { const q = DATA.paths.find(x => x.id === st.id); return { ...st, label: q ? `${q.title} (${q.steps.length} stops)` : st.id, href: "#path-" + st.id, done: !!P.paths[st.id], kind: "path" }; }
    return { ...st, label: st.type, href: "#learn", done: false, kind: st.type };
  });
}
// Optional stops (`optional: true` on a step: a side trip such as a whole tool path, or the flag hunt) are shown but
// don't count: a path's "n of N", its next stop and its completion use the core stops only (5 Dec audit, A7 and E6).
const coreSteps = steps => steps.filter(st => !st.optional);
const pathTally = steps => { const core = coreSteps(steps); return { done: core.filter(st => st.done).length, total: core.length }; };
const nextCore = steps => steps.findIndex(st => !st.done && !st.optional);
// A SOC shift stays shut until the Linux tool path is finished. Anyone who already worked a shift is let through:
// the gate is for a first shift, not a lock on progress saved before this path existed.
// Tool paths run in order. A stop opens when every stop before it is done. A finished stop stays open
// so it can be revised. A path that waits on another path stays shut until that one is finished. Python does not.
function toolStopOpen(done, i, tool, afterDone) {
  if (!tool) return true;
  if (done[i]) return true;
  if (afterDone === false) return false;
  return done.slice(0, i).every(Boolean);
}
function shiftUnlocked(id) {
  if ((P.agency || {})[id]) return true;
  if (Object.keys(P.agency || {}).length) return true;
  const host = DATA.paths.find(p => p.shiftsAfter && (p.steps || []).some(s => s.type === "agency" && s.id === id));
  // The first shift on a gated path is always open (29 Nov, the owner): new visitors can try the desk straight away.
  // Working it opens the rest (the line above), as does finishing the path the others wait for.
  return !host || (host.steps || []).find(s => s.type === "agency").id === id || !!P.paths[host.shiftsAfter];
}
// The always-open first shift on the path that holds this one (or the shift itself).
function firstShiftOf(id) {
  const host = DATA.paths.find(p => p.shiftsAfter && (p.steps || []).some(s => s.type === "agency" && s.id === id));
  return host ? host.steps.find(s => s.type === "agency").id : id;
}
function checkProgress() {
  DATA.paths.forEach(p => {
    if (!P.paths[p.id] && coreSteps(pathSteps(p)).every(st => st.done)) {
      P.paths[p.id] = todayStr(); gain(PATH_XP, `Path complete: ${p.title}`); toast(`Path complete: ${p.title} · +${PATH_XP} XP`);
      setTimeout(() => celebrate("Path complete!", `${p.title} · +${PATH_XP} XP`), 2400);
    }
  });
  BADGES.forEach(b => {
    if (!P.badges[b.id] && b.test()) {
      P.badges[b.id] = todayStr(); gain(BADGE_XP, `Badge: ${b.name}`); toast(`Badge unlocked: ${b.name} · +${BADGE_XP} XP`);
    }
  });
}

/* ---------- celebration: fireworks when a lab, mission, quiz round or path is finished ---------- */
function celebrate(title, sub = "") {
  document.querySelector(".celebrate")?.remove();
  const wrap = document.createElement("div");
  wrap.className = "celebrate";
  wrap.setAttribute("role", "status");
  wrap.innerHTML = `<canvas aria-hidden="true"></canvas><div class="cele-card"><figure class="cele-patch" aria-hidden="true">${PATCH.svg("happy", { size: 76, id: "cele" })}</figure><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>`;
  document.body.appendChild(wrap);
  const stop = () => wrap.remove();
  wrap.addEventListener("click", stop);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setTimeout(stop, 2800); return; }
  const c = wrap.querySelector("canvas"), x = c.getContext("2d"), W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
  c.width = W * dpr; c.height = H * dpr; x.scale(dpr, dpr);
  const colors = ["#3FE0E8", "#FFB000", "#3DDC97", "#FF5470", "#B794FF"];
  const rockets = Array.from({ length: 6 }, (_, i) => ({ x: W * (0.12 + 0.76 * Math.random()), y: H, vy: -(9 + Math.random() * 4), top: H * (0.12 + 0.3 * Math.random()), delay: i * 260, color: colors[i % colors.length] }));
  const sparks = [];
  const t0 = performance.now();
  (function frame(now) {
    if (!wrap.isConnected) return;
    const t = now - t0;
    x.clearRect(0, 0, W, H);
    for (const r of rockets) {
      if (r.burst || t < r.delay) continue;
      r.y += r.vy;
      x.fillStyle = r.color; x.fillRect(r.x - 1.5, r.y, 3, 12);
      if (r.y <= r.top) {
        r.burst = true;
        for (let k = 0; k < 70; k++) { const a = Math.random() * Math.PI * 2, v = 1.2 + Math.random() * 4.8; sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: r.color }); }
      }
    }
    for (const p of sparks) {
      p.vy += 0.06; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.life -= 0.011;
      if (p.life <= 0) continue;
      x.globalAlpha = p.life; x.fillStyle = p.color; x.beginPath(); x.arc(p.x, p.y, 2.2, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    t < 3400 ? requestAnimationFrame(frame) : stop();
  })(t0);
}

/* ---------- shared quiz block ---------- */
function quizBlock(q, { onAnswer, answered } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "stack";
  const draw = choice => {
    const done = choice != null;
    wrap.innerHTML = `<p class="q">${gloss(q.q, 3)}</p><div class="opts">${q.options.map((o, i) => {
      // With wrong-answer notes (lesson checks, 20 Nov), a miss explains that pick and keeps the answer hidden, so "Try again"
      // is still a real try. Without notes (the home quiz), the answer and its why show as before.
      const hide = done && choice !== q.answer && q.notes?.[choice];
      const cls = done ? (i === choice ? (i === q.answer ? " right" : " wrong") : i === q.answer && !hide ? " right" : "") : "";
      return `<button class="opt${cls}" data-i="${i}" ${done ? "disabled" : ""}>${esc(o)}</button>`;
    }).join("")}</div>` + (done ? `<div class="feedback">${choice === q.answer ? `<b class="ok">Correct.</b> ${gloss(q.why, 3)}` : q.notes?.[choice] ? `<b class="no">Not quite.</b> ${gloss(q.notes[choice], 3)}` : `<b class="no">Not quite.</b> ${gloss(q.why, 3)}`}</div>` : "");
  };
  draw(answered);
  wrap.addEventListener("click", e => {
    const b = e.target.closest(".opt"); if (!b || b.disabled) return;
    const i = Number(b.dataset.i); draw(i); onAnswer && onAnswer(i, i === q.answer, wrap);
    if (i !== q.answer) globalThis.PN_miss?.(wrap.parentElement || wrap);
  });
  return wrap;
}

