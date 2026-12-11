// The service desk (8 Dec, the owner: "a dedicated support role where people actually have to deal with tickets from
// users ... 1st, 2nd and 3rd line"). One lab per line (`lab.line`): a queue of tickets from a fictional housing
// association's staff. On each ticket you set the priority (impact x urgency), ask the user questions, look things up
// (the directory, event logs, the status page, the knowledge base), do things your line has the rights for, and close it:
// resolve it, link it to a known incident, or escalate it with a note that has what the next team needs.
// The rules are pure and tested (tests/helpdesk.test.mjs): every action goes through act(lab, state, [kind, ...args]),
// so a saved list of actions can be replayed, and model(lab, id) is a perfect run of each ticket built from its own
// content. mount() only draws the state.

import { DESK } from "../desk.js";
import { MAIL } from "../mail.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gl = t => (globalThis.PN_gloss ? globalThis.PN_gloss(t, 3) : esc(t));
const own = (o, k) => !!o && Object.hasOwn(o, k);

// --- pure rules ---
export const LEVELS = ["high", "medium", "low"];
export const IMPACT = {
  high: "The whole organisation, a whole site, or a security or data risk",
  medium: "A team, a department, or a key service working badly",
  low: "One person",
};
export const URGENCY = {
  high: "They can't work at all, or the harm grows by the minute",
  medium: "They can work around it, slowly",
  low: "It can wait",
};
// The usual impact x urgency matrix: high + high is P1; one step down either way is P2; and so on to P4.
export function priority(impact, urgency) {
  const s = { high: 3, medium: 2, low: 1 };
  if (!own(s, impact) || !own(s, urgency)) return 0;
  const n = s[impact] + s[urgency];
  return n >= 6 ? 1 : n === 5 ? 2 : n === 4 ? 3 : 4;
}
// DESK's priority words for P1..P4.
export const DESK_PRIORITY = { 1: "critical", 2: "high", 3: "medium", 4: "low" };
export const LINE_NAME = { 1: "1st line", 2: "2nd line", 3: "3rd line" };
export const OUTCOMES = { resolve: "Resolve it", link: "Link it to a known incident", escalate: "Escalate it" };
const TIME = { open: 0, impact: 0, urgency: 0, ask: 1, look: 1, do: 3, close: 2 };

const ticket = (lab, id) => (lab.tickets || []).find(t => t.id === id);
const item = (list, id) => (list || []).find(x => x.id === id);
export const toMin = hhmm => { const [h, m] = String(hhmm || "09:00").split(":").map(Number); return h * 60 + (m || 0); };
export const hhmm = min => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function fresh(lab) { return { clock: toMin(lab.start), t: {}, log: [] }; }
const blank = () => ({ impact: "", urgency: "", asked: [], looked: [], did: [], tried: [], facts: [], flags: [], notes: [], closed: null });

// What a step needs before it can happen (facts found so far), and why not if it can't.
function blocked(step, tstate) {
  const missing = (step.needs || []).filter(f => !tstate.facts.includes(f));
  return missing.length ? (step.blocked || "You don't know enough to do that yet.") : "";
}

// One desk action. Returns { state, ok, text }: a new state (the old one is never changed) and what happened, in words.
export function act(lab, state, [kind, id, arg] = []) {
  const t = ticket(lab, id);
  if (!t || !own(TIME, kind)) return { state, ok: false, text: "" };
  const s = structuredClone(state);
  const ts = s.t[id] || (s.t[id] = blank());
  const note = text => ts.notes.push({ at: hhmm(s.clock), text });
  const done = (text, ok = true) => ({ state: s, ok, text });
  const no = text => ({ state, ok: false, text });  // refused without changing anything
  if (ts.closed && kind !== "open") return { state, ok: false, text: "That ticket is closed." };
  if (kind === "open") {
    s.log.push(["open", id]);
    return done("");
  }
  if (kind === "impact" || kind === "urgency") {
    if (!LEVELS.includes(arg)) return { state, ok: false, text: "" };
    ts[kind] = arg;
    const p = priority(ts.impact, ts.urgency);
    if (p) note(`Priority set to P${p} (impact ${ts.impact}, urgency ${ts.urgency}).`);
    return done(p ? `Priority P${p}.` : "");
  }
  const lists = { ask: ["asks", "asked"], look: ["looks", "looked"], do: ["acts", "did"] };
  if (kind in lists) {
    const [from, into] = lists[kind], step = item(t[from], arg);
    if (!step) return { state, ok: false, text: "" };
    if (ts[into].includes(arg)) return { state, ok: true, text: "" };
    const line = Number(step.line) || 1;
    if (kind === "do" && line > (Number(lab.line) || 1)) {
      if (!ts.tried.includes(arg)) ts.tried.push(arg);
      const text = step.refused || `That needs ${LINE_NAME[line]} rights. On ${LINE_NAME[lab.line] || "1st line"}, you'd pass it on.`;
      note(`Couldn't: ${step.label} (needs ${LINE_NAME[line]}).`);
      return done(text, false);
    }
    const why = blocked(step, ts);
    if (why) return no(why);
    ts[into].push(arg);
    for (const f of step.facts || []) if (!ts.facts.includes(f)) ts.facts.push(f);
    if (step.flag && !ts.flags.includes(`${kind}:${arg}`)) ts.flags.push(`${kind}:${arg}`);
    s.clock += Number(step.min) || TIME[kind];
    note(`${kind === "ask" ? "Asked" : kind === "look" ? "Checked" : "Did"}: ${kind === "ask" ? step.q : step.label}`);
    return done("");
  }
  // close: { outcome, cause, team, link, include: [facts], reply: index }
  const c = arg || {};
  if (!priority(ts.impact, ts.urgency)) return no("Set the priority first: impact and urgency.");
  if (!own(OUTCOMES, c.outcome)) return no("Choose how to close it.");
  if (c.outcome === "resolve" && !item(t.close.causes, c.cause)) return no("Choose what the cause was.");
  if (c.outcome === "escalate" && !item(lab.teams, c.team)) return no("Choose the team to send it to.");
  if (c.outcome === "link" && !item(lab.incidents, c.link)) return no("Choose the incident to link it to.");
  const replies = t.close.replies || [];
  if (!(Number.isInteger(c.reply) && c.reply >= 0 && c.reply < replies.length)) return no("Choose what you'll tell the user.");
  ts.closed = {
    outcome: c.outcome, cause: c.outcome === "resolve" ? c.cause : "", team: c.outcome === "escalate" ? c.team : "",
    link: c.outcome === "link" ? c.link : "", include: [...new Set((Array.isArray(c.include) ? c.include : []).filter(f => ts.facts.includes(f)))], reply: c.reply,
  };
  s.clock += TIME.close;
  const target = c.outcome === "resolve" ? "Resolved" : c.outcome === "link" ? `Linked to ${c.link}` : `Escalated to ${item(lab.teams, c.team).name}`;
  note(`${target}.`);
  s.log.push(["close", id]);
  return done(`${target}.`);
}

// Run a saved list of actions through the rules again; anything that doesn't fit is dropped, so an edited save can't do
// more than a learner could.
export function replay(lab, acts = []) {
  let state = fresh(lab);
  const kept = [];
  for (const a of Array.isArray(acts) ? acts.slice(0, 2000) : []) {
    if (!Array.isArray(a)) continue;
    const r = act(lab, state, a);
    if (r.state !== state) { state = r.state; kept.push(a); }
  }
  return { state, acts: kept };
}

// Work one ticket again (10 Dec, the owner): drop every action on that ticket and replay the rest, so the other
// tickets, their marks and the order they were closed in stay as they were. The clock is rebuilt without its time.
export function reopen(lab, acts = [], id) {
  return replay(lab, (Array.isArray(acts) ? acts : []).filter(a => !(Array.isArray(a) && a[1] === id)));
}

const factLabel = (t, f) => (t.facts && t.facts[f]) || f;
const modelPriority = t => priority(t.priority.impact, t.priority.urgency);
const accepted = t => t.priority.accept || [modelPriority(t)];

// The checks on a closed ticket: { checks: [{ ok, label, note }], score, total }.
export function grade(lab, state, id) {
  const t = ticket(lab, id), ts = state.t[id];
  if (!t || !ts?.closed) return null;
  const c = t.close, got = ts.closed, checks = [];
  const add = (ok, label, note = "") => checks.push({ ok: !!ok, label, note: ok ? "" : note });
  const p = priority(ts.impact, ts.urgency), mp = modelPriority(t);
  add(accepted(t).includes(p), `Priority: you set P${p}; the matrix gives P${mp} (impact ${t.priority.impact}, urgency ${t.priority.urgency}).`, t.priority.why);
  const missing = (c.need || []).filter(f => !ts.facts.includes(f));
  add(!missing.length, missing.length ? `Found out first: missed ${missing.map(f => factLabel(t, f)).join("; ")}.` : "Found out what you needed before closing.", c.needWhy || "");
  const right = got.outcome === c.outcome && (c.outcome !== "resolve" || got.cause === c.cause) && (c.outcome !== "escalate" || got.team === c.team) && (c.outcome !== "link" || got.link === c.link);
  const want = c.outcome === "resolve" ? `resolve it (${item(c.causes, c.cause)?.label})` : c.outcome === "link" ? `link it to ${c.link}` : `escalate it to ${item(lab.teams, c.team)?.name}`;
  add(right, right ? `Closed it the right way: ${want}.` : `Closed it the wrong way: the answer was to ${want}.`, (c.outcomeWhy || {})[got.outcome] || c.why || "");
  if (c.outcome === "escalate" && got.outcome === "escalate") {
    const left = (c.need || []).filter(f => !got.include.includes(f));
    add(!left.length, left.length ? `The note left out: ${left.map(f => factLabel(t, f)).join("; ")}.` : "Your note had what the next team needs.", "The next team shouldn't have to ring the user and ask again.");
  }
  for (const a of c.must || []) { const st = item(t.acts, a); add(ts.did.includes(a), `${ts.did.includes(a) ? "Did" : "Didn't"}: ${st?.label}.`, st?.why || ""); }
  for (const a of c.mustNot || []) { if (ts.did.includes(a)) { const st = item(t.acts, a); add(false, `Shouldn't have: ${st?.label}.`, st?.bad || ""); } }
  for (const f of ts.flags) {
    const [kind, sid] = f.split(":"), st = item(kind === "ask" ? t.asks : kind === "look" ? t.looks : t.acts, sid);
    add(false, `Risky: ${kind === "ask" ? `you asked "${st?.q}"` : st?.label}.`, st?.flag || "");
  }
  const reply = (c.replies || [])[got.reply];
  add(reply?.ok, reply?.ok ? "Told the user what happened and what happens next, in plain words." : "What you told the user could be better.", reply?.note || "");
  return { checks, score: checks.filter(x => x.ok).length, total: checks.length };
}

// The P1 on a line (if any) must be the next ticket closed once you've seen it.
export function p1First(lab, state) {
  const p1 = (lab.tickets || []).find(t => modelPriority(t) === 1);
  if (!p1) return null;
  const seen = state.log.findIndex(([k, id]) => k === "open" && id === p1.id);
  if (seen < 0) return false;
  const next = state.log.slice(seen).find(([k]) => k === "close");
  return !!next && next[1] === p1.id;
}

export function report(lab, state) {
  const rows = (lab.tickets || []).map(t => ({ id: t.id, ref: t.ref, title: t.title, g: grade(lab, state, t.id) }));
  const closed = rows.filter(r => r.g);
  const first = p1First(lab, state);
  const score = closed.reduce((n, r) => n + r.g.score, 0) + (first ? 1 : 0);
  const total = closed.reduce((n, r) => n + r.g.total, 0) + (first === null ? 0 : 1);
  return { rows, closed: closed.length, all: rows.length, done: closed.length === rows.length, score, total, p1First: first };
}

// A perfect run of one ticket, from its own content: the steps that find every fact it needs (and the facts its must-do
// steps need), the must-do steps, the matrix priority, then the right close with the full note and the best reply.
export function model(lab, id) {
  const t = ticket(lab, id);
  if (!t) return [];
  const c = t.close, out = [["open", id], ["impact", id, t.priority.impact], ["urgency", id, t.priority.urgency]];
  const have = new Set(), done = new Set(), bad = new Set(c.mustNot || []);
  const steps = [...(t.asks || []).map(s => ["ask", s]), ...(t.looks || []).map(s => ["look", s]), ...(t.acts || []).map(s => ["do", s])]
    .filter(([k, s]) => !s.flag && !bad.has(s.id) && !(k === "do" && (Number(s.line) || 1) > (Number(lab.line) || 1)));
  const run = (k, s, depth) => {
    if (done.has(k + s.id)) return;
    for (const f of s.needs || []) get(f, depth + 1);
    done.add(k + s.id);
    out.push([k, id, s.id]);
    for (const f of s.facts || []) have.add(f);
  };
  const get = (f, depth = 0) => {
    if (have.has(f) || depth > 20) return;
    const src = steps.find(([, s]) => (s.facts || []).includes(f));
    if (src) run(src[0], src[1], depth);
  };
  for (const f of c.need || []) get(f);
  for (const a of c.must || []) { const st = item(t.acts, a); if (st) run("do", st, 0); }
  out.push(["close", id, { outcome: c.outcome, cause: c.cause, team: c.team, link: c.link, include: [...(c.need || [])], reply: c.replies.findIndex(r => r.ok) }]);
  return out;
}

// "Show me how": the model run in words.
export function modelWords(lab, id) {
  const t = ticket(lab, id);
  return model(lab, id).slice(1).map(([k, , a]) => {
    if (k === "impact") return `Set impact ${a} and urgency ${t.priority.urgency}: P${modelPriority(t)}.`;
    if (k === "urgency") return null;
    if (k === "ask") return `Ask: "${item(t.asks, a).q}"`;
    if (k === "look") return `Check: ${item(t.looks, a).label}.`;
    if (k === "do") return `Do: ${item(t.acts, a).label}.`;
    const c = t.close;
    const how = c.outcome === "resolve" ? `Resolve it: ${item(c.causes, c.cause).label}.` : c.outcome === "link" ? `Link it to ${c.link}.` : `Escalate it to ${item(lab.teams, c.team).name}, with ${(c.need || []).map(f => factLabel(t, f)).join("; ")} in the note.`;
    return `${how} Tell the user: "${c.replies.find(r => r.ok).text}"`;
  }).filter(Boolean);
}

// --- on the page ---
// The desk is drawn as the company's own ticketing system (10 Dec, the owner: "the feel of actually using a desktop and
// official system a company would have"): a sign-in screen with the manager's briefing, then an app window with a
// title bar (clock, phone status, who's signed in), the queue, and a ticket record whose activity shows each contact as
// it arrived (a call, an email in the site's mail look, a portal form), every question and answer, and every look-up as
// its own console window. The actions sit beside the record. An original design; not any real product's look.
const LINES = [
  { line: 1, id: "service-desk-1", does: "Takes every call. Logs and prioritises it, fixes the common things, and passes the rest on with good notes." },
  { line: 2, id: "service-desk-2", does: "Takes what 1st line can't fix. Admin rights on PCs, accounts and group policy; visits desks; works out why." },
  { line: 3, id: "service-desk-3", does: "The specialists. Servers, networks and applications; finds the root cause so it stops happening; deals with suppliers." },
];
// Typical resolution targets for each priority. Every organisation sets its own; these are common ones.
const TARGET = { 1: "1 hour", 2: "4 hours", 3: "1 working day", 4: "3 working days" };
const PWORD = { 1: "Critical: drop everything", 2: "High: next, and fast", 3: "Medium: today", 4: "Low: when you can" };
const ICON = {
  Phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3h3l1.5 4.5-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4.5 1.5v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3z"/></svg>',
  Email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/></svg>',
  Portal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 13h6M7 16h9"/></svg>',
};
const icon = ch => ICON[ch] || ICON.Portal;
const saveKey = lab => `pn-desk:${lab.id}`;
const load = lab => { try { return JSON.parse(localStorage.getItem(saveKey(lab)) || "[]"); } catch { return []; } };
const store = (lab, acts) => { try { localStorage.setItem(saveKey(lab), JSON.stringify(acts)); } catch { /* storage blocked: the desk still works for this visit */ } };
const clear = lab => { try { localStorage.removeItem(saveKey(lab)); } catch { /* nothing to clear */ } };
const first = name => String(name || "").split(" ")[0];
const domainOf = lab => (String(lab.org || "").split(/\s/)[0].toLowerCase().replace(/[^a-z]/g, "") || "company") + ".example";
const mailOf = (lab, name) => `${String(name || "").toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".")}@${domainOf(lab)}`;

export function mount(root, lab, { onPart = () => {}, onUnpart = () => {}, onComplete = () => {}, onReset = null, backHref = "#missions", backLabel = "Practise" } = {}) {
  let { state, acts } = replay(lab, load(lab));
  let open = null, say = "", sayAt = "", form = {}, helpLevel = {}, signedIn = acts.length > 0;
  const done = new Set((lab.tickets || []).filter(t => state.t[t.id]?.closed).map(t => t.id));
  let finished = report(lab, state).done;
  const org = String(lab.org || "").replace(/\s*\(fictional\)$/, ""), lineName = LINE_NAME[lab.line] || "1st line";

  const ladder = `<nav class="hd-ladder" aria-label="Support lines"><ol>${LINES.map(l => `<li class="${l.line === lab.line ? "on" : ""}">
    ${l.line === lab.line ? `<b aria-current="page">${LINE_NAME[l.line]}</b>` : `<a href="#lab-${l.id}">${LINE_NAME[l.line]}</a>`}</li>`).join("")}</ol></nav>`;
  // Start again from any point, not only from the report (10 Dec, the owner: "no reset options"). Asks first, because it
  // clears every ticket worked on this line.
  const resetAsk = `<button type="button" class="link-btn" data-askrestart>Start this shift again</button>`;
  // One ticket can be worked again on its own; the rest of the shift stays (asks first, like the reset).
  const redoAsk = t => `<button type="button" class="btn ghost" data-askredo="${esc(t.id)}">Work this ticket again</button>`;
  root.innerHTML = `<div class="hd-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Lab · ${esc(lab.track)} · ${esc(lab.minutes)} min</div><h1>${esc(lab.title)}</h1>
      <p class="hd-intro">${gl(lab.intro)}</p></div>
    <div class="hd-app">
      <div class="hd-titlebar"><span class="hd-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="hd-brand"><b>ServiceDesk</b><span>${esc(org)} IT</span></span>${ladder}
        <span class="hd-tb-end"><span class="hd-phone" aria-live="polite"></span><span class="hd-clock" aria-label="Desk time"></span><span class="hd-me" aria-hidden="true">You</span></span></div>
      <div class="hd-signin" hidden></div>
      <div class="hd-desk" hidden>
        <section class="hd-queue" aria-labelledby="hd-qh"><div class="hd-qhead"><h2 id="hd-qh">My queue</h2><span class="hd-count"></span></div><ol class="hd-list"></ol></section>
        <section class="hd-work" aria-live="polite"></section>
      </div>
      <div class="hd-statusbar"><span>${esc(org)} · ${esc(lab.team || lineName)}</span><span class="hd-sb-end"><span>Saved on this device</span><span class="hd-reset">${resetAsk}</span></span></div>
    </div>
    <section class="hd-report" hidden></section>
  </div>`;
  const $ = s => root.querySelector(s);

  const record = a => {
    const r = act(lab, state, a);
    if (r.state !== state) { state = r.state; acts.push(a); store(lab, acts); }
    say = r.text && !r.ok ? r.text : "";
    sayAt = a[0];
    return r;
  };

  function signin() {
    const lead = lab.lead || { name: "Your manager", role: "Service desk" }, n = (lab.tickets || []).length;
    $(".hd-signin").innerHTML = `<div class="hd-si-card">
        <p class="hd-si-org">${esc(org)} · IT ServiceDesk</p>
        <h2 class="hd-si-h">Start your shift</h2>
        <dl class="hd-si-facts"><div><dt>Role</dt><dd>Service desk, ${esc(lineName)}</dd></div><div><dt>Shift starts</dt><dd>${esc(lab.start || "09:00")}</dd></div><div><dt>In the queue</dt><dd>${n} tickets</dd></div></dl>
        <p class="hd-si-rights"><b>Your rights:</b> ${esc((LINES.find(l => l.line === lab.line) || LINES[0]).does)}</p>
        <button type="button" class="btn brand" data-start>Sign in to the desk</button></div>
      <div class="hd-si-brief"><p class="hd-si-label">From your manager</p>
        <ol class="dk-msgs">${DESK.message({ from: lead.name, role: lead.role, at: lab.start, html: `<p>${gl(lab.briefing || lab.intro)}</p>` })}</ol>
        <ul class="hd-si-how"><li><b>Read</b> each ticket, then set its impact and urgency.</li><li><b>Ask</b> the user and <b>look it up</b> before you act.</li><li><b>Do</b> what your line has the rights for. Anything higher, pass on.</li><li><b>Close</b> it: resolve, link or escalate, then reply.</li></ul></div>`;
  }

  function queue() {
    $(".hd-clock").textContent = hhmm(state.clock);
    const n = (lab.tickets || []).filter(t => state.t[t.id]?.closed).length;
    $(".hd-count").textContent = `${n} of ${lab.tickets.length} closed`;
    const t = ticket(lab, open), live = t && t.channel === "Phone" && !state.t[t.id]?.closed;
    $(".hd-phone").innerHTML = live ? `<span class="hd-live">${icon("Phone")}On a call: ${esc(t.user.name)}</span>` : `<span class="hd-ready">${icon("Phone")}Ready</span>`;
    $(".hd-list").innerHTML = lab.tickets.map(t => {
      const ts = state.t[t.id], p = ts ? priority(ts.impact, ts.urgency) : 0;
      const status = ts?.closed ? (ts.closed.outcome === "escalate" ? "escalated" : "closed") : ts ? "open" : "new";
      return `<li><button type="button" class="hd-qitem${open === t.id ? " on" : ""}${ts ? "" : " unread"}${p ? ` p${p}` : ""}" data-open="${esc(t.id)}" aria-current="${open === t.id}">
        <span class="hd-qtop"><span class="hd-qch" title="${esc(t.channel)}">${icon(t.channel)}<span class="sr-only">${esc(t.channel)}</span></span><span class="dk-ref">${esc(t.ref)}</span>${p ? `<span class="hd-p p${p}">P${p}</span>` : `<span class="hd-untriaged">Not triaged</span>`}${DESK.pill(status)}</span>
        <span class="hd-qtitle">${esc(t.title)}</span><span class="hd-qwho">${esc(t.user.name)} · ${esc(t.at)}</span></button></li>`;
    }).join("");
  }

  // A refused step's reason sits next to the buttons that asked for it.
  const sayHere = kind => (say && sayAt === kind ? `<p class="hd-say" role="status" tabindex="-1">${gl(say)}</p>` : "");
  // A look-up or a command's result, in its own console window.
  const win = (tool, text) => `<figure class="hd-win"><figcaption><span class="hd-dots" aria-hidden="true"><i></i><i></i><i></i></span>${esc(tool)}</figcaption><pre class="evidence" tabindex="0" aria-label="${esc(tool)} output">${esc(text)}</pre></figure>`;

  // How the ticket first arrived, drawn as what it was.
  function contact(t) {
    const when = `${t.at}`;
    if (t.channel === "Email" && MAIL.card) {
      return `<li class="hd-ev hd-ev-mail"><p class="hd-ev-h">${icon("Email")}Email to the service desk · ${esc(when)}</p>
        ${MAIL.card({ fromName: t.user.name, fromAddr: mailOf(lab, t.user.name), to: `IT Service Desk <servicedesk@${domainOf(lab)}>`, subject: t.title, date: when, body: t.says }, { id: `hd-em-${t.id}`, org: domainOf(lab) })}</li>`;
    }
    if (t.channel === "Phone") {
      return `<li class="hd-ev hd-ev-call"><p class="hd-ev-h">${icon("Phone")}Incoming call from ${esc(t.user.site)} · ${esc(when)}</p>
        <ol class="dk-msgs hd-convo">${DESK.message({ from: t.user.name, role: t.user.role, at: when, html: `<p>${esc(t.says)}</p>` })}</ol></li>`;
    }
    return `<li class="hd-ev hd-ev-portal"><p class="hd-ev-h">${icon("Portal")}Logged through the IT self-service portal · ${esc(when)}</p>
      <div class="hd-portal"><div class="hd-pf"><span>Summary</span><p>${esc(t.title)}</p></div><div class="hd-pf"><span>Description</span><p>${esc(t.says)}</p></div>
      <div class="hd-pf hd-pf-row"><span>Raised by</span><p>${esc(t.user.name)}, ${esc(t.user.dept)}</p></div></div></li>`;
  }

  // The record's activity: the contact, a hand-over note if it was passed on, then every step in the order it was taken.
  function activity(t, ts) {
    const out = [contact(t)];
    if (t.passed) out.push(`<li class="hd-ev hd-ev-note"><p class="hd-ev-h">Work note from ${esc(t.from || "the previous line")}</p><p>${esc(t.passed)}</p></li>`);
    const seen = new Set();
    for (const [kind, id, arg] of acts) {
      if (id !== t.id || !["ask", "look", "do"].includes(kind) || seen.has(kind + arg)) continue;
      seen.add(kind + arg);
      if (kind === "ask" && ts.asked.includes(arg)) {
        const q = item(t.asks, arg);
        out.push(`<li class="hd-ev hd-ev-chat"><ol class="dk-msgs hd-convo">${DESK.message({ me: true, html: esc(q.q) })}${DESK.message({ from: t.user.name, role: t.user.role, html: esc(q.a) })}</ol></li>`);
      } else if (kind === "look" && ts.looked.includes(arg)) {
        const l = item(t.looks, arg);
        out.push(`<li class="hd-ev">${win(l.tool || l.label, l.cmd ? `${l.cmd}\n${l.out}` : l.out)}</li>`);
      } else if (kind === "do" && ts.did.includes(arg)) {
        const d = item(t.acts, arg);
        out.push(d.out ? `<li class="hd-ev">${win(d.label, d.cmd ? `${d.cmd}\n${d.out}` : d.out)}</li>` : `<li class="hd-ev hd-ev-sys ok"><p>✓ ${esc(d.label)}</p></li>`);
      } else if (kind === "do" && ts.tried.includes(arg)) {
        const d = item(t.acts, arg);
        out.push(`<li class="hd-ev hd-ev-sys no"><p>✗ Couldn't: ${esc(d.label)}. It needs ${LINE_NAME[Number(d.line) || 1]} rights.</p></li>`);
      }
    }
    if (ts.closed) {
      const c = ts.closed, target = c.outcome === "resolve" ? "Resolved" : c.outcome === "link" ? `Linked to ${c.link}` : `Escalated to ${item(lab.teams, c.team)?.name || "another team"}`;
      out.push(`<li class="hd-ev hd-ev-sys ok"><p><b>${esc(target)}.</b> Reply sent to ${esc(first(t.user.name))}: "${esc(t.close.replies[c.reply]?.text || "")}"</p></li>`);
    }
    return `<ol class="hd-activity" aria-label="Activity on this ticket">${out.join("")}</ol>`;
  }

  function work() {
    const t = ticket(lab, open);
    if (!t) { $(".hd-work").innerHTML = `<div class="hd-empty">${icon("Portal")}<p><b>No ticket open.</b> Pick one from your queue. Read it first: you'll set its priority once you know what it is.</p></div>`; return; }
    const ts = state.t[t.id] || blank(), p = priority(ts.impact, ts.urgency), closed = !!ts.closed;
    const status = closed ? (ts.closed.outcome === "escalate" ? "escalated" : "closed") : "open";
    const sel = (k, opts) => `<label class="hd-sel"><span>${k === "impact" ? "Impact" : "Urgency"}</span><select data-set="${k}"${closed ? " disabled" : ""}><option value="">Choose…</option>${LEVELS.map(v => `<option value="${v}"${ts[k] === v ? " selected" : ""}>${v[0].toUpperCase() + v.slice(1)}: ${esc(opts[v])}</option>`).join("")}</select></label>`;
    const btns = (list, kind, used) => (list || []).filter(s => !used.includes(s.id)).map(s => {
      const line = Number(s.line) || 1, tag = kind === "do" ? `<span class="hd-line l${line}">${LINE_NAME[line]}</span>` : "";
      return `<button type="button" class="hd-step" data-act="${kind}" data-id="${esc(s.id)}"${closed ? " disabled" : ""}>${tag}<span>${esc(kind === "ask" ? s.q : s.label)}</span></button>`;
    }).join("");
    const none = `<p class="hd-small">Nothing left here.</p>`;
    const lvl = helpLevel[t.id] || 0, hints = t.hints || [];
    const help = `<div class="hd-help"><p class="hd-pane-h">Stuck?</p>${lvl > 0 ? hints.slice(0, lvl).map(h => `<p class="hd-hint">${gl(h)}</p>`).join("") : ""}
      ${lvl < hints.length ? `<button type="button" class="btn ghost small" data-hint>${lvl ? "Another hint" : "Hint"}</button>` : ""}
      <details class="hd-show"><summary>Show me how</summary><ol>${modelWords(lab, t.id).map(w => `<li>${esc(w)}</li>`).join("")}</ol></details></div>`;
    const fields = [["Caller", `${t.user.name}, ${t.user.role}`], ["Department", t.user.dept], ["Site", t.user.site], ["Channel", t.channel], ["Opened", t.at], ["Assigned to", `You (${lineName})`]];
    if (t.from) fields.push(["Passed on by", t.from]);
    $(".hd-work").innerHTML = `<article class="hd-rec${p ? ` p${p}` : ""}">
      <header class="hd-rec-head"><div class="hd-rec-top"><span class="dk-kind">${esc(t.kind || "Incident")}</span><span class="dk-ref">${esc(t.ref)}</span>${p ? `<span class="hd-p p${p}">P${p}</span>` : ""}${DESK.pill(status)}</div>
        <h2 id="hd-th" tabindex="-1">${esc(t.title)}</h2>
        <dl class="hd-fields">${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <div class="hd-pri">${sel("impact", IMPACT)}${sel("urgency", URGENCY)}
          <p class="hd-pnow">${p ? `<span class="hd-p p${p}">P${p}</span> ${PWORD[p]}<span class="hd-target">Typical target: fixed within ${TARGET[p]}</span>` : "Set impact and urgency to get the priority."}</p></div></header>
      <div class="hd-rec-body">
        <div class="hd-rec-main"><p class="hd-pane-h">Activity</p>${activity(t, ts)}
          ${closed ? debrief(t) : ""}
          ${ts.notes.length ? `<details class="hd-notes"><summary>Work notes (${ts.notes.length})</summary><ol>${ts.notes.map(n => `<li><span class="mono">${esc(n.at)}</span> ${esc(n.text)}</li>`).join("")}</ol></details>` : ""}</div>
        ${closed ? "" : `<aside class="hd-acts" aria-label="Work this ticket">
          <section class="hd-sec"><h3 id="hd-s-ask" tabindex="-1" class="hd-pane-h">${icon(t.channel)}Ask ${esc(first(t.user.name))}</h3><div class="hd-steps">${btns(t.asks, "ask", ts.asked) || none}</div>${sayHere("ask")}</section>
          <section class="hd-sec"><h3 id="hd-s-look" tabindex="-1" class="hd-pane-h">Look it up</h3><div class="hd-steps">${btns(t.looks, "look", ts.looked) || none}</div>${sayHere("look")}</section>
          <section class="hd-sec"><h3 id="hd-s-do" tabindex="-1" class="hd-pane-h">Do something</h3><div class="hd-steps">${btns(t.acts, "do", ts.did) || none}</div>${sayHere("do")}
            <p class="hd-small">You're on ${lineName}. Steps tagged for a higher line need rights you don't have.</p></section>
          ${closeForm(t, ts)}
          ${help}</aside>`}
      </div></article>`;
    { const em = $(".hd-ev-mail"); if (em && !em.dataset.wired) { em.dataset.wired = "1"; MAIL.wire(em); } }
  }

  function closeForm(t, ts) {
    const f = form[t.id] || (form[t.id] = { outcome: "", cause: "", team: "", link: "", include: [], reply: -1 });
    const radio = (name, val, label, on) => `<label class="hd-opt"><input type="radio" name="${name}" value="${esc(val)}"${on ? " checked" : ""}> <span>${label}</span></label>`;
    const found = ts.facts.filter(x => t.facts && own(t.facts, x));
    const extra = f.outcome === "resolve" ? `<fieldset><legend>Resolution: what was the cause?</legend>${t.close.causes.map(c => radio("hd-cause", c.id, esc(c.label), f.cause === c.id)).join("")}</fieldset>`
      : f.outcome === "link" ? `<fieldset><legend>Parent incident</legend>${(lab.incidents || []).map(i => radio("hd-link", i.id, `<b>${esc(i.id)}</b> ${esc(i.title)}`, f.link === i.id)).join("")}</fieldset>`
      : f.outcome === "escalate" ? `<fieldset><legend>Assignment group: who gets it next?</legend>${lab.teams.map(x => radio("hd-team", x.id, esc(x.name), f.team === x.id)).join("")}</fieldset>
        <fieldset><legend>Work note: what they need to know</legend>${found.length ? found.map(x => `<label class="hd-opt"><input type="checkbox" name="hd-inc" value="${esc(x)}"${f.include.includes(x) ? " checked" : ""}> <span>${esc(t.facts[x])}</span></label>`).join("") : `<p class="hd-small">Nothing found out yet. The next team will need facts, not "it's broken".</p>`}</fieldset>` : "";
    return `<section class="hd-sec hd-close"><h3 class="hd-pane-h">Close it</h3><form class="hd-form">
      <fieldset><legend>How will you close it?</legend>${Object.entries(OUTCOMES).map(([k, v]) => radio("hd-out", k, esc(v), f.outcome === k)).join("")}</fieldset>${extra}
      <fieldset><legend>Reply to ${esc(first(t.user.name))}</legend>${t.close.replies.map((r, i) => radio("hd-reply", i, esc(r.text), f.reply === i)).join("")}</fieldset>
      ${sayHere("close")}<button type="submit" class="btn brand">Close the ticket</button></form></section>`;
  }

  function debrief(t) {
    const g = grade(lab, state, t.id), next = lab.tickets.find(x => !state.t[x.id]?.closed);
    return `<section class="hd-debrief"><h3>Ticket review: ${g.score} of ${g.total}</h3>
      <ul class="hd-checks">${g.checks.map(c => `<li class="${c.ok ? "ok" : "bad"}"><span aria-hidden="true">${c.ok ? "✓" : "✗"}</span><span class="sr-only">${c.ok ? "Good: " : "To improve: "}</span><span>${esc(c.label)}${c.note ? `<small>${gl(c.note)}</small>` : ""}</span></li>`).join("")}</ul>
      <p class="hd-why"><b>What a good technician does:</b> ${gl(t.debrief)}</p>
      <p class="hd-actions">${next ? `<button type="button" class="btn brand" data-open="${esc(next.id)}">Next ticket: ${esc(next.ref)}</button>` : ""}<span class="hd-redo">${redoAsk(t)}</span></p></section>`;
  }

  function finish() {
    const r = report(lab, state), box = $(".hd-report");
    if (!r.done) { box.hidden = true; return; }
    const nextLine = LINES.find(l => l.line === lab.line + 1);
    box.hidden = false;
    box.innerHTML = `<p class="hd-pane-h">End of shift</p><h2>Shift report: ${r.score} of ${r.total}</h2>
      ${r.p1First === null ? "" : `<p class="${r.p1First ? "ok" : "bad"}">${r.p1First ? "✓ You dealt with the P1 as soon as you'd seen it." : "✗ Once you'd seen the P1, it should have been the next ticket you closed. Critical work jumps the queue."}</p>`}
      <ul class="hd-rows">${r.rows.map(x => `<li><button type="button" class="link-btn dk-ref" data-open="${esc(x.id)}" aria-label="Open ${esc(x.ref)} to review it or work it again">${esc(x.ref)}</button> ${esc(x.title)} <b>${x.g.score}/${x.g.total}</b></li>`).join("")}</ul>
      <p>${gl(lab.wrap || "")}</p>
      <p class="hd-actions">${nextLine ? `<a class="btn brand" href="#lab-${nextLine.id}">Move up to ${LINE_NAME[nextLine.line]}</a>` : `<a class="btn brand" href="#service-desk">Back to the service desk</a>`}<button type="button" class="btn ghost" data-restart>Work the shift again</button></p>`;
    if (!finished) { finished = true; onComplete(); globalThis.PN_patch?.(`Shift done: ${r.score} of ${r.total}. The queue's clear.`); }
  }

  const draw = () => {
    $(".hd-signin").hidden = signedIn; $(".hd-desk").hidden = !signedIn;
    if (!signedIn) { signin(); queue(); return; }
    queue(); work(); finish();
  };
  root.addEventListener("click", e => {
    const b = e.target.closest("button, a");
    if (!b || !root.contains(b)) return;
    if (b.hasAttribute("data-start")) {
      signedIn = true; draw();
      root.querySelector(".hd-qitem")?.focus();
    } else if (b.dataset.open) {
      open = b.dataset.open; say = "";
      record(["open", open]);
      draw();
      const h = root.querySelector("#hd-th");
      if (h) { h.focus({ preventScroll: true }); if (matchMedia("(max-width: 900px)").matches) h.scrollIntoView({ block: "start" }); }
    } else if (b.dataset.act) {
      const kind = b.dataset.act;
      record([kind, open, b.dataset.id]);
      draw();
      // Keep keyboard users where they were: the reason it was refused, else the next step of the same kind.
      (root.querySelector(".hd-say") || root.querySelector(`[data-act="${kind}"]`) || root.querySelector(`#hd-s-${kind}`))?.focus();
    } else if (b.hasAttribute("data-hint")) {
      helpLevel[open] = (helpLevel[open] || 0) + 1;
      work();
      root.querySelector(".hd-hint:last-of-type")?.scrollIntoView({ block: "nearest" });
    } else if (b.dataset.askredo) {
      const t = ticket(lab, b.dataset.askredo), box = b.closest(".hd-redo");
      if (!t || !box) return;
      box.innerHTML = `<span role="alert">Clear your work on ${esc(t.ref)} and start it again? Your other tickets stay as they are.</span> <button type="button" class="link-btn" data-redo="${esc(t.id)}">Yes, work it again</button> <button type="button" class="link-btn" data-keepredo="${esc(t.id)}">Keep it</button>`;
      box.querySelector("[data-keepredo]").focus();
    } else if (b.dataset.keepredo) {
      const t = ticket(lab, b.dataset.keepredo), box = b.closest(".hd-redo");
      if (t && box) { box.innerHTML = redoAsk(t); box.querySelector("button").focus(); }
    } else if (b.dataset.redo) {
      const id = b.dataset.redo;
      if (!ticket(lab, id)) return;
      ({ state, acts } = reopen(lab, acts, id)); store(lab, acts);
      delete form[id]; helpLevel[id] = 0; say = "";
      if (done.delete(id)) onUnpart(id);
      finished = report(lab, state).done;
      open = id; record(["open", id]);
      draw();
      const h = root.querySelector("#hd-th");
      if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: "nearest" }); }
    } else if (b.hasAttribute("data-askrestart")) {
      const box = root.querySelector(".hd-reset");
      box.innerHTML = `<span role="alert">Clear every ticket you've worked on this line?</span> <button type="button" class="link-btn" data-restart>Yes, start again</button> <button type="button" class="link-btn" data-keep>Keep my work</button>`;
      box.querySelector("[data-keep]").focus();
    } else if (b.hasAttribute("data-keep")) {
      const box = root.querySelector(".hd-reset");
      box.innerHTML = resetAsk; box.querySelector("button").focus();
    } else if (b.hasAttribute("data-restart")) {
      const rbox = root.querySelector(".hd-reset"); if (rbox) rbox.innerHTML = resetAsk;
      // The closed tickets in saved progress go too, so the service desk page doesn't count a shift you have started again.
      clear(lab);
      if (onReset) { onReset(); return; }
      ({ state, acts } = replay(lab, [])); open = null; say = ""; form = {}; helpLevel = {}; done.clear(); finished = false; signedIn = false;
      draw(); $(".hd-report").hidden = true; root.querySelector(".hd-app")?.scrollIntoView({ block: "start" });
    }
  });
  root.addEventListener("change", e => {
    const el = e.target, t = ticket(lab, open);
    if (!t) return;
    if (el.dataset.set) { const k = el.dataset.set; record([k, open, el.value]); draw(); root.querySelector(`select[data-set="${k}"]`)?.focus(); return; }
    const f = form[open];
    if (!f) return;
    if (el.name === "hd-out") { f.outcome = el.value; work(); root.querySelector(`input[name="hd-out"][value="${el.value}"]`)?.focus(); return; }
    if (el.name === "hd-cause") f.cause = el.value;
    if (el.name === "hd-team") f.team = el.value;
    if (el.name === "hd-link") f.link = el.value;
    if (el.name === "hd-reply") f.reply = Number(el.value);
    if (el.name === "hd-inc") f.include = [...root.querySelectorAll('input[name="hd-inc"]:checked')].map(x => x.value);
  });
  root.addEventListener("submit", e => {
    if (!e.target.closest(".hd-form")) return;
    e.preventDefault();
    const r = record(["close", open, { ...form[open] }]);
    if (r.ok && !done.has(open)) { done.add(open); onPart(open); }
    draw();
    root.querySelector(r.ok ? ".hd-debrief h3" : ".hd-say")?.scrollIntoView({ block: "nearest" });
  });
  draw();
}
