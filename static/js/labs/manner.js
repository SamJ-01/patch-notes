// Say it better (16 Dec): each visit shows the moment. You choose the professional response.
// A wrong response says why it does not fit. Pure judge/progress; tests/manner.test.mjs.
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const MOVES = [
  { id: "plain", name: "Plain words" },
  { id: "early", name: "Tell them you're late" },
  { id: "shut", name: "Ask them to close it" },
  { id: "listen", name: "Listen, then reflect" },
  { id: "when", name: "Set the timeline" },
  { id: "later", name: "Call back later" },
  { id: "confirm", name: "Confirm, then note it" },
  { id: "refuse", name: "Decline the copy" },
];

const GENERIC = {
  plain: "Plain words are for a reply the user will not follow. This moment is not a draft.",
  early: "Telling someone you are late is for a visit that is about to slip. Nobody is waiting on a time.",
  shut: "Asking them to close a screen is for private data you do not need. Nothing private is open.",
  listen: "Listening and reflecting is for an upset person talking over you. That is not this moment.",
  when: "A timeline is for a delay they have not been told. There is no part still to come.",
  later: "Calling back later is for a personal phone during a visit. No personal phone is ringing.",
  confirm: "Confirming with them, then writing the ticket, is for a job that looks finished. This is not that.",
  refuse: "Declining a copy is for an unlicensed install. Nobody has asked for software.",
};

export function judge(visit, moveId) {
  if (!visit || !MOVES.some(m => m.id === moveId)) return null;
  const right = moveId === visit.move;
  const move = MOVES.find(m => m.id === moveId);
  const text = right ? visit.fix : (visit.miss?.[moveId] || GENERIC[moveId]);
  return { id: moveId, right, title: right ? visit.fixTitle : move.name, text };
}

export function progress(visits, solved) {
  const ids = (visits || []).map(v => v.id);
  const done = ids.filter(id => (solved || []).includes(id));
  return { done: done.length, total: ids.length, finished: ids.length > 0 && done.length === ids.length, next: ids.find(id => !(solved || []).includes(id)) || null };
}

function scene(v) {
  if (v.look === "slang") return `
    <rect class="tm-panel" x="36" y="56" width="300" height="270" rx="12"/>
    <text class="tm-k" x="56" y="88">DRAFT REPLY</text>
    <rect class="tm-bubble" x="56" y="104" width="260" height="140" rx="10"/>
    <text class="tm-warn" x="72" y="142">ur NIC was</text>
    <text class="tm-warn" x="72" y="172">borked lol,</text>
    <text class="tm-u" x="72" y="210">reseated it.</text>
    <rect class="tm-send" x="56" y="264" width="128" height="36" rx="8"/>
    <text class="tm-on" x="88" y="288">Send</text>
    <g class="tm-read" transform="translate(360,72)">
      <rect width="176" height="150" rx="12"/>
      <text class="tm-k" x="16" y="32">THE DRAFT</text>
      <text class="tm-warn" x="16" y="68">slang</text>
      <text class="tm-u" x="16" y="100">jargon</text>
      <text class="tm-k" x="16" y="132">about to send</text>
    </g>`;
  if (v.look === "late") return `
    <circle class="tm-face" cx="150" cy="156" r="78"/>
    <circle class="tm-hub" cx="150" cy="156" r="5"/>
    <path class="tm-hand" d="M150 156 L100 185"/>
    <path class="tm-hand tm-hour" d="M150 156 L114 143"/>
    <text class="tm-n tm-mid" x="150" y="278">09:40</text>
    <rect class="tm-chip" x="40" y="300" width="230" height="64" rx="8"/>
    <text class="tm-k" x="56" y="326">DESK VISIT</text>
    <text class="tm-warn" x="56" y="352">10:00 · 30 min late</text>
    <g class="tm-read" transform="translate(360,72)">
      <rect width="176" height="170" rx="12"/>
      <text class="tm-k" x="16" y="32">NOW</text>
      <text class="tm-n" x="16" y="72">09:40</text>
      <text class="tm-k" x="16" y="108">VISIT</text>
      <text class="tm-warn" x="16" y="140">10:00</text>
    </g>`;
  if (v.look === "pay") return `
    <rect class="tm-bezel" x="28" y="48" width="320" height="210" rx="12"/>
    <rect class="tm-screen" x="44" y="64" width="288" height="178" rx="4"/>
    <text class="tm-warn" x="60" y="98">PAYROLL</text>
    <text class="tm-u" x="60" y="136">A. Cole</text><text class="tm-u" x="210" y="136">£32,400</text>
    <text class="tm-u" x="60" y="168">B. Shah</text><text class="tm-u" x="210" y="168">£41,200</text>
    <text class="tm-u" x="60" y="200">C. Adeyemi</text><text class="tm-u" x="200" y="200">£28,900</text>
    <rect class="tm-stand" x="158" y="258" width="36" height="22"/>
    <rect class="tm-foot" x="120" y="280" width="112" height="10" rx="3"/>
    <g class="tm-read" transform="translate(364,64)">
      <rect width="176" height="150" rx="12"/>
      <text class="tm-k" x="16" y="32">ON SCREEN</text>
      <text class="tm-warn" x="16" y="68">payroll</text>
      <text class="tm-k" x="16" y="108">YOU NEED IT</text>
      <text class="tm-warn" x="16" y="140">no</text>
    </g>`;
  if (v.look === "upset") return `
    <circle class="tm-head" cx="78" cy="108" r="20"/>
    <path class="tm-body" d="M78 128 v62 M78 148 l-26 -22 M78 148 l26 -22 M78 190 l-16 40 M78 190 l16 40"/>
    <path class="tm-ring" d="M52 74 l10 12 M104 74 l-10 12"/>
    <rect class="tm-bubble" x="140" y="64" width="196" height="44" rx="10"/>
    <text class="tm-u" x="156" y="92">it's been down</text>
    <rect class="tm-bubble" x="150" y="120" width="186" height="44" rx="10"/>
    <text class="tm-warn" x="166" y="148">are you listening</text>
    <rect class="tm-bubble" x="140" y="176" width="160" height="44" rx="10"/>
    <text class="tm-u" x="156" y="204">just fix it</text>
    <rect class="tm-panel" x="36" y="268" width="180" height="78" rx="8"/>
    <text class="tm-k" x="52" y="300">YOUR WORK</text>
    <text class="tm-warn" x="52" y="328">paused</text>
    <g class="tm-read" transform="translate(364,64)">
      <rect width="176" height="150" rx="12"/>
      <text class="tm-k" x="16" y="32">THE USER</text>
      <text class="tm-warn" x="16" y="68">upset</text>
      <text class="tm-k" x="16" y="108">WHILE YOU WORK</text>
      <text class="tm-u" x="16" y="136">interrupting</text>
    </g>`;
  if (v.look === "part") return `
    <rect class="tm-panel" x="28" y="56" width="96" height="118" rx="8"/>
    <text class="tm-k tm-mid" x="76" y="84">TODAY</text>
    <text class="tm-u tm-mid" x="76" y="124">waiting</text>
    <rect class="tm-panel" x="136" y="56" width="96" height="118" rx="8"/>
    <text class="tm-k tm-mid" x="184" y="84">+1 DAY</text>
    <text class="tm-u tm-mid" x="184" y="124">still out</text>
    <rect class="tm-chip" x="244" y="56" width="108" height="118" rx="8"/>
    <text class="tm-k tm-mid" x="298" y="84">+2 DAYS</text>
    <rect class="tm-parcel" x="266" y="100" width="64" height="40" rx="4"/>
    <text class="tm-on tm-mid" x="298" y="126">part</text>
    <rect class="tm-bezel" x="28" y="200" width="324" height="140" rx="10"/>
    <rect class="tm-bay" x="52" y="228" width="110" height="80" rx="6"/>
    <text class="tm-warn tm-mid" x="107" y="274">empty</text>
    <text class="tm-k" x="180" y="258">THE MACHINE</text>
    <text class="tm-u" x="180" y="286">still waiting</text>
    <g class="tm-read" transform="translate(372,64)">
      <rect width="168" height="140" rx="12"/>
      <text class="tm-k" x="16" y="32">THE PART</text>
      <text class="tm-warn" x="16" y="68">in 2 days</text>
      <text class="tm-u" x="16" y="104">not here yet</text>
    </g>`;
  if (v.look === "ring") return `
    <rect class="tm-screen" x="48" y="64" width="180" height="120" rx="8"/>
    <text class="tm-k tm-mid" x="138" y="120">their screen</text>
    <text class="tm-u tm-mid" x="138" y="148">you are here</text>
    <rect class="tm-panel" x="64" y="190" width="148" height="16" rx="3"/>
    <rect class="tm-phone" x="250" y="120" width="62" height="112" rx="10"/>
    <text class="tm-warn tm-mid" x="281" y="176">ring</text>
    <path class="tm-ring" d="M320 148 a16 16 0 0 1 0 28"/>
    <path class="tm-ring" d="M334 136 a22 22 0 0 1 0 52"/>
    <text class="tm-k" x="248" y="260">personal</text>
    <g class="tm-read" transform="translate(392,72)">
      <rect width="148" height="160" rx="12"/>
      <text class="tm-k" x="16" y="32">THE CALL</text>
      <text class="tm-warn" x="16" y="68">personal</text>
      <text class="tm-k" x="16" y="108">YOU ARE</text>
      <text class="tm-u" x="16" y="136">with the user</text>
    </g>`;
  if (v.look === "leave") return `
    <rect class="tm-bezel" x="28" y="52" width="300" height="168" rx="12"/>
    <rect class="tm-screen" x="44" y="68" width="268" height="136" rx="4"/>
    <path class="tm-tick" d="M108 140 l32 32 l64 -68"/>
    <text class="tm-k tm-mid" x="178" y="188">looks fixed</text>
    <rect class="tm-panel" x="28" y="240" width="300" height="120" rx="10"/>
    <text class="tm-k" x="48" y="270">TICKET NOTES</text>
    <path class="tm-blank" d="M48 296 h210 M48 322 h160"/>
    <text class="tm-warn" x="48" y="348">blank</text>
    <g class="tm-read" transform="translate(352,64)">
      <rect width="188" height="150" rx="12"/>
      <text class="tm-k" x="16" y="32">THE FAULT</text>
      <text class="tm-u" x="16" y="60">looks fixed</text>
      <text class="tm-k" x="16" y="100">THE TICKET</text>
      <text class="tm-warn" x="16" y="132">blank</text>
    </g>`;
  return `
    <rect class="tm-panel" x="36" y="52" width="300" height="200" rx="12"/>
    <text class="tm-k" x="56" y="84">INSTALL</text>
    <text class="tm-u" x="56" y="124">This copy has</text>
    <text class="tm-warn" x="56" y="160">no licence</text>
    <rect class="tm-send" x="56" y="184" width="140" height="40" rx="8"/>
    <text class="tm-on" x="88" y="210">Install</text>
    <rect class="tm-bubble" x="36" y="272" width="240" height="56" rx="12"/>
    <text class="tm-warn" x="56" y="306">just this once</text>
    <g class="tm-read" transform="translate(360,64)">
      <rect width="176" height="160" rx="12"/>
      <text class="tm-k" x="16" y="32">THE COPY</text>
      <text class="tm-warn" x="16" y="68">no licence</text>
      <text class="tm-k" x="16" y="108">THE ASK</text>
      <text class="tm-u" x="16" y="136">just once</text>
    </g>`;
}

function stage(v) {
  return `<svg class="tm-svg" viewBox="0 0 560 400" role="img" aria-label="${esc(v.seen)}">
    <rect class="tm-mat" width="560" height="400"/>
    <text class="tm-cap" x="24" y="26">${esc(v.place)}</text>
    ${scene(v)}
  </svg>`;
}

function facts(v) {
  return `<div class="tm-status" aria-label="What you can see">
    <p class="eyebrow">${esc(v.ref)}</p>
    ${v.facts.map(f => `<div class="tm-fact ${f.warn ? "is-warn" : ""}"><span>${esc(f.name)}</span><b>${esc(f.value)}</b></div>`).join("")}
  </div>`;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const visits = lab.visits || [];
  const closed = new Set(solved.filter(id => visits.some(v => v.id === id)));
  let current = visits.find(v => !closed.has(v.id))?.id || visits[0]?.id;
  let last = null;
  let aim = null;
  const ladder = hintLadder(root, () => { panel(); }, id => { aim = visits.find(v => v.id === id)?.move || null; panel(); });

  root.innerHTML = `<div class="tm-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1>
      <p>${esc(lab.intro)}</p>${lab.why ? `<p class="tm-why"><b>Why this matters.</b> ${esc(lab.why)}</p>` : ""}</div>
    <div class="tm-tabs" role="tablist" aria-label="Visits"></div>
    <section class="panel tm-grid" aria-labelledby="tm-h">
      <div><h2 id="tm-h" class="sr-only">The visit</h2><div id="tm-stage"></div><div id="tm-said"></div></div>
      <div class="tm-col"><div id="tm-status"></div>
        <p class="muted tm-ask">What is the professional response?</p>
        <div class="tm-moves" id="tm-moves"></div>
        <div id="tm-hint"></div>
        <div id="tm-result" aria-live="polite"></div>
      </div>
    </section>
  </div>`;

  const visit = () => visits.find(v => v.id === current);
  const tabs = () => {
    root.querySelector(".tm-tabs").innerHTML = visits.map(v => {
      const on = v.id === current, ok = closed.has(v.id);
      return `<button type="button" class="tm-tab ${on ? "on" : ""} ${ok ? "ok" : ""}" role="tab" aria-selected="${on}" data-visit="${esc(v.id)}">${ok ? '<span aria-hidden="true">✓ </span>' : ""}${esc(v.ref)}</button>`;
    }).join("");
  };
  const panel = () => {
    const v = visit(); if (!v) return;
    tabs();
    root.querySelector("#tm-stage").innerHTML = stage(v);
    root.querySelector("#tm-said").innerHTML = `<p class="tm-said"><b>${esc(v.ref)}</b> ${esc(v.said)}</p>`;
    root.querySelector("#tm-status").innerHTML = facts(v);
    root.querySelector("#tm-moves").innerHTML = MOVES.map(m => `<button type="button" class="tm-move ${aim === m.id ? "aim" : ""} ${last && last.visit === v.id && last.id === m.id ? (last.right ? "ok" : "bad") : ""}" data-move="${m.id}">${esc(m.name)}</button>`).join("");
    root.querySelector("#tm-hint").innerHTML = closed.has(v.id) ? "" : ladder(v);
    const box = root.querySelector("#tm-result");
    if (closed.has(v.id) && !(last && last.visit === v.id)) box.innerHTML = `<div class="pcf-card"><h3>Already handled</h3><p>${esc(v.fix)}</p></div>`;
    else if (last && last.visit === v.id) box.innerHTML = `<div class="pcf-card ${last.right ? "" : "fault"}"><span class="eyebrow">${esc(last.right ? "That's the professional way" : "Not this")}</span><h3>${esc(last.title)}</h3><p>${esc(last.text)}</p></div>`;
    else box.innerHTML = `<p class="muted">Look at the moment, then the notes. Pick the response.</p>`;
    const prog = progress(visits, [...closed]);
    if (prog.finished) box.insertAdjacentHTML("beforeend", `<p class="pcf-sum">All ${prog.total} visits handled.</p>`);
  };
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-visit]");
    if (tab && root.contains(tab)) { current = tab.dataset.visit; last = null; aim = null; panel(); return; }
    const b = e.target.closest("[data-move]");
    if (!b || !root.contains(b)) return;
    const v = visit(); const r = judge(v, b.dataset.move); if (!r) return;
    last = { ...r, visit: v.id }; aim = null;
    if (r.right && !closed.has(v.id)) {
      closed.add(v.id); onPart(v.id);
      if (progress(visits, [...closed]).finished) onComplete();
    }
    panel();
  });
  panel();
}
