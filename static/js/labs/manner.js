// Say it better (16 Dec): each visit shows the moment. You choose the professional response.
// A wrong response says why it does not fit. Pure judge/progress; tests/manner.test.mjs.
import { hintLadder } from "./hints.js";
import { room, monitor, handset, hwSlab, text, name, poly, shadow, g, person, bubble, waves } from "./scenekit.js";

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

const desk = (y = 246) => `${poly("hw-body hw-top", [[14, y + 24], [54, y - 14], [426, y - 14], [466, y + 24]])}<rect class="hw-body" x="14" y="${y + 24}" width="452" height="12" rx="2"/><path class="bk-deskleg" d="M36 ${y + 36}V320M444 ${y + 36}V320"/>`;

function scene(v) {
  if (v.look === "slang") return monitor(64, 44, 352, 218, `<rect class="bk-bar" width="338" height="26"/>${text("bk-ui", 12, 18, "Reply to the user")}<rect class="bk-field" x="12" y="38" width="314" height="98" rx="5"/>${text("bk-ui big", 26, 68, "ur NIC was borked lol,")}${text("bk-ui big", 26, 94, "reseated it.")}<path class="bk-caret" d="M146 80v18"/>
    <rect class="bk-popbtn" x="230" y="150" width="96" height="34" rx="6"/>${text("bk-ink strong", 278, 172, "Send", true)}<path class="bk-pointer" d="M312 166l0 24 6-6 5 10 5-2-5-10 9 0z"/>`, { stand: 24 });
  if (v.look === "late") return `<circle class="bk-clockshade" cx="150" cy="166" r="98"/><circle class="hw-body hw-side" cx="153" cy="160" r="98"/><circle class="hw-body hw-top" cx="146" cy="156" r="98"/><circle class="bk-face" cx="146" cy="156" r="86"/>
    <path class="bk-slice" d="M146 156L${(146 + 82 * Math.sin(4 * Math.PI / 3)).toFixed(1)} ${(156 - 82 * Math.cos(4 * Math.PI / 3)).toFixed(1)}A82 82 0 0 1 146 74z"/>${Array.from({ length: 12 }, (_, i) => `<path class="bk-tick${i % 3 ? "" : " big"}" d="M146 ${i % 3 ? 77 : 75}v${i % 3 ? 7 : 12}" transform="rotate(${i * 30} 146 156)"/>`).join("")}
    <path class="bk-hour" d="M146 164V108" transform="rotate(290 146 156)"/><path class="bk-minute" d="M146 168V84" transform="rotate(240 146 156)"/><circle class="bk-hub" cx="146" cy="156" r="6"/>${text("bk-ui huge", 146, 292, "09:40", true)}
    ${handset(300, 54, 128, 222, `<rect class="bk-desk" width="114" height="198"/>${text("bk-ui", 57, 28, "Calendar", true)}<path class="bk-tile" d="M8 44h98M8 88h98M8 154h98"/><rect class="bk-visit" x="7" y="90" width="100" height="62" rx="5"/>${text("bk-ink strong", 57, 114, "10:00", true)}${text("bk-ink", 57, 136, "Desk visit", true)}`)}`;
  if (v.look === "pay") return `${desk()}${monitor(76, 50, 328, 166, `<rect class="bk-sheetbar" width="314" height="25"/>${text("bk-ui big", 10, 18, "Payroll")}<rect class="bk-paper" y="25" width="314" height="131"/>${[["Name", "Pay"], ["A. Cole", "£32,400"], ["B. Shah", "£41,200"], ["C. Adeyemi", "£28,900"]].map(([a, b], i) => `${i ? "" : '<rect class="bk-cellhead" y="25" width="314" height="30"/>'}${text(`bk-ink${i ? "" : " strong"}`, 14, 46 + i * 31, a)}${text(`bk-ink${i ? "" : " strong"}`, 176, 46 + i * 31, b)}`).join("")}<path class="bk-cells" d="M0 55h314M0 86h314M0 117h314M162 25v131"/>`, { stand: 18 })}
    ${poly("hw-body hw-side", [[150, 262], [306, 262], [306, 267], [150, 267]])}${poly("hw-body hw-top", [[150, 262], [306, 262], [296, 244], [164, 244]])}<path class="bk-keyrow" d="M168 249h124M164 254h132M160 259h140"/><ellipse class="hw-body hw-top" cx="338" cy="256" rx="11" ry="7"/>`;
  if (v.look === "upset") return `${person(112, 300, { s: 1.3, wear: "grey", pose: "arms" })}${bubble(166, 54, 140, ["It's been down", "all morning!"], { cls: "hot" })}${bubble(190, 122, 154, ["Are you", "even listening?"], { cls: "hot" })}${bubble(168, 190, 126, ["Just fix it!"], { cls: "hot" })}
    ${person(408, 300, { s: 1.3, pose: "stand", flip: true })}`;
  if (v.look === "part") return `<rect class="bk-sheetshade" x="38" y="58" width="196" height="138" rx="4"/><rect class="bk-paper" x="32" y="50" width="196" height="138" rx="4"/><rect class="bk-calhead" x="32" y="50" width="196" height="30" rx="4"/>${[0, 1, 2, 3, 4].map(i => `<circle class="hw-port" cx="${56 + i * 37}" cy="52" r="4"/>`).join("")}${["Mon", "Tue", "Wed"].map((d, i) => `${i === 2 ? '<rect class="bk-daymark" x="164" y="82" width="62" height="104" rx="3"/>' : ""}${text("bk-ink strong", 65 + i * 65, 104, d, true)}`).join("")}<path class="bk-fold" d="M97 82v104M163 82v104"/>${text("bk-ink", 65, 146, "today", true)}<g transform="translate(180,130)"><path class="bk-pf" d="M0 9l15 8v20L0 29z"/><path class="bk-ps" d="M30 9l-15 8v20l15-8z"/><path class="bk-pt" d="M0 9L15 1l15 8-15 8z"/></g>${text("bk-sub", 130, 212, "The part comes Wednesday", true)}
    ${shadow(356, 282, 110, 12)}${hwSlab(262, 72, 182, 202, 5, 18)}<rect class="bk-black" x="272" y="82" width="162" height="182" rx="3"/><rect class="bk-board" x="282" y="92" width="92" height="162" rx="3"/><rect class="bk-chip" x="296" y="108" width="40" height="40" rx="2"/><rect class="bk-chip" x="296" y="196" width="66" height="9" rx="2"/><rect class="bk-chip" x="296" y="216" width="66" height="9" rx="2"/>${[0, 1].map(i => `<rect class="bk-slot" x="${346 + i * 11}" y="104" width="6" height="66" rx="1"/>`).join("")}
    <rect class="bk-ghost warnline" x="380" y="104" width="48" height="66" rx="3"/>${text("bk-tag small warn", 404, 141, "empty", true)}<rect class="hw-body" x="382" y="194" width="44" height="50" rx="3"/><path class="bk-lead thin" d="M404 194v-14"/><rect class="bk-metal" x="396" y="174" width="16" height="9" rx="1.5"/>${name(352, 306, "The machine")}`;
  if (v.look === "ring") return `${desk()}${monitor(40, 52, 214, 146, `<rect class="bk-bar" width="200" height="20"/>${[0, 1, 2, 3].map(i => `<rect class="bk-line" x="14" y="${34 + i * 20}" width="${[130, 160, 98, 142][i]}" height="8" rx="2"/>`).join("")}`, { stand: 26 })}${name(147, 308, "Their screen")}
    ${g(0, 0, `${waves(302, 156, -90)}${waves(402, 156, 90)}`, 1, "bk-warnwave")}${handset(292, 62, 112, 190, `<rect class="bk-desk" width="98" height="166"/>${text("bk-ui", 49, 28, "Sis", true)}<circle class="bk-avatar" cx="49" cy="62" r="19"/><circle class="bk-avhead" cx="49" cy="57" r="7"/><path class="bk-avhead" d="M37 74q12-16 24 0z"/>${text("bk-ui dim", 49, 104, "calling", true)}<circle class="bk-decline" cx="26" cy="136" r="15"/><circle class="bk-answer" cx="72" cy="136" r="15"/><path class="bk-receiver" d="M18 139q8-7 16 0M65 131q0 11 12 12"/>`)}${name(352, 308, "Your phone")}`;
  if (v.look === "leave") return `<path class="bk-doorframe" d="M330 292V52h120v240"/><path class="bk-doorlight" d="M338 292V60h104v232z"/>${poly("bk-doorleaf", [[442, 60], [470, 44], [470, 308], [442, 292]])}<circle class="bk-screw" cx="463" cy="182" r="3.4"/>${poly("bk-spillight", [[338, 292], [442, 292], [410, 320], [272, 320]])}
    ${monitor(34, 58, 246, 168, `<rect class="bk-bar" width="232" height="24"/>${text("bk-ui", 10, 17, "Ticket")}<rect class="bk-okpill" x="200" y="3" width="24" height="18" rx="9"/><path class="bk-check" d="M206 12l4 4 8-8"/>${text("bk-ui dim", 12, 46, "Looks fixed")}${text("bk-ui dim", 12, 72, "Notes")}<rect class="bk-field" x="12" y="80" width="208" height="58" rx="4"/><path class="bk-caret" d="M22 88v16"/>`, { stand: 26 })}${person(372, 300, { s: 1.24, pose: "walk" })}`;
  return `${monitor(34, 52, 252, 186, `<rect class="bk-bar" width="238" height="24"/>${text("bk-ui", 10, 17, "Set-up")}<rect class="bk-disc" x="14" y="38" width="46" height="46" rx="6"/><circle class="bk-disc in" cx="37" cy="61" r="16"/><circle class="hw-port" cx="37" cy="61" r="5"/>${text("bk-ui", 74, 56, "DrawPro copy")}${text("bk-ui warn", 74, 78, "No licence key")}<path class="bk-tile" d="M0 100h238"/><rect class="bk-popbtn" x="128" y="114" width="96" height="34" rx="6"/>${text("bk-ink strong", 176, 136, "Install", true)}`, { stand: 26 })}
    ${bubble(300, 62, 152, ["Just this once?"], { tail: "right" })}${person(394, 304, { s: 1.24, wear: "grey", pose: "reach", flip: true })}`;
}

export const stage = v => room("tm-svg", v.seen, v.place, scene(v));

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
