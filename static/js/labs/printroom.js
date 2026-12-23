// The print room (16 Dec): the picture is the work. You do a move on the printer.
// A wrong move says why it does not fit. Two misses mark the way on. Pure judge/offers/wayOn.
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const PARTS = [
  { id: "drum", name: "Follow the line", dot: [136, 314] },
  { id: "fuser", name: "Rub the page", dot: [176, 300] },
  { id: "toner", name: "Open the cartridge", dot: [78, 120] },
  { id: "driver", name: "Read the PC", dot: [530, 112] },
  { id: "spooler", name: "Clear the top job", dot: [168, 286] },
  { id: "heads", name: "Clean the nozzles", dot: [168, 204] },
  { id: "secure", name: "Hold the jobs", dot: [150, 290] },
  { id: "kit", name: "Heed the counter", dot: [156, 52] },
];

const GENERIC = {
  drum: "A drum fault marks the same spot on every page. That is not what this one shows.",
  fuser: "A failed fuser leaves toner that rubs off. This page is not doing that.",
  toner: "Low toner fades the whole page evenly. This is not an even fade.",
  driver: "A wrong driver prints the job as code. This page is not code.",
  spooler: "A stuck queue means nothing comes out. A page came out here.",
  heads: "Clogged nozzles leave white gaps, and only an inkjet has nozzles.",
  secure: "Secure print only decides who can collect the page. It does not change the print.",
  kit: "The maintenance kit is due when the page counter says so, not for this symptom.",
};

export function judge(ticket, partId) {
  if (!ticket || !PARTS.some(p => p.id === partId)) return null;
  const right = partId === ticket.part;
  const part = PARTS.find(p => p.id === partId);
  const text = right ? ticket.fix : (ticket.miss?.[partId] || GENERIC[partId]);
  return { id: partId, right, title: right ? ticket.fixTitle : part.name, text };
}

export function offers(ticket) {
  const ids = [ticket?.part, ...Object.keys(ticket?.miss || {})].filter(Boolean);
  const uniq = [...new Set(ids)].filter(id => PARTS.some(p => p.id === id));
  const nudge = (ticket?.ref || "").length;
  return uniq.sort((a, b) => ((a.charCodeAt(0) + nudge) % 17) - ((b.charCodeAt(0) + nudge) % 17) || a.localeCompare(b));
}

export function wayOn(misses) {
  return misses >= 2;
}

export function progress(tickets, solved) {
  const ids = (tickets || []).map(t => t.id);
  const done = ids.filter(id => (solved || []).includes(id));
  return { done: done.length, total: ids.length, finished: ids.length > 0 && done.length === ids.length, next: ids.find(id => !(solved || []).includes(id)) || null };
}

const bars = `<g class="prn-ink" aria-hidden="true"><rect x="16" y="22" width="150" height="7" rx="1"/><rect x="16" y="36" width="168" height="7" rx="1"/><rect x="16" y="50" width="140" height="7" rx="1"/><rect x="16" y="64" width="100" height="7" rx="1"/><rect x="16" y="86" width="168" height="7" rx="1"/><rect x="16" y="100" width="120" height="7" rx="1"/></g>`;
const paper = inner => `<g class="prn-sheet"><rect width="200" height="132" rx="2"/>${inner}</g>`;
const sheet = look => {
  if (look === "line") return paper(`${bars}<rect class="prn-line" x="48" y="10" width="3" height="112"/>`);
  if (look === "smudge") return paper(`${bars}<g class="prn-smudge"><rect x="18" y="34" width="164" height="14" rx="2"/><rect x="14" y="82" width="150" height="16" rx="2"/></g>`);
  if (look === "code") return paper(`<g class="prn-code"><text x="12" y="28">%!PS-Adobe-3.0</text><text x="12" y="48">%%Title: membership</text><text x="12" y="68">100 700 moveto</text><text x="12" y="88">(Ashgrove) show</text><text x="12" y="108">showpage</text></g>`);
  if (look === "pale") return paper(`<g class="prn-pale">${bars}</g>`);
  if (look === "gaps") return paper(`${bars}<g class="prn-gap"><rect x="10" y="32" width="180" height="6"/><rect x="10" y="60" width="180" height="6"/><rect x="10" y="96" width="180" height="6"/></g>`);
  if (look === "secure") return `${paper(bars)}<g transform="translate(16,12)">${paper(bars)}</g>`;
  return paper(bars);
};

function stage(ticket, aim, last) {
  const inkjet = ticket.device === "inkjet";
  const queued = ticket.look === "queue";
  const label = inkjet ? "Children's room inkjet" : "Front desk laser";
  // 22 Dec: the moves are HTML buttons under the picture (readable on a phone, one control each); the picture keeps a ring
  // on the part each move touches, which can be pressed too.
  const rings = offers(ticket).map(id => {
    const act = PARTS.find(p => p.id === id);
    const cls = [aim === id ? "aim" : "", last && last.ticket === ticket.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");
    return `<g class="prn-act ${cls}" data-act="${act.id}"><circle class="prn-hit" cx="${act.dot[0]}" cy="${act.dot[1]}" r="18"/></g>`;
  }).join("");
  return `<svg class="prn-svg" viewBox="0 0 640 420" role="img" aria-label="${esc(ticket.seen)}">
    <rect class="prn-mat" width="640" height="420" rx="12"/>
    <rect class="prn-desk" x="0" y="250" width="640" height="170"/>
    <g class="prn-machine ${inkjet ? "is-ink" : ""}" transform="translate(48,28)">
      <rect class="prn-body" x="0" y="36" width="280" height="150" rx="14"/>
      <rect class="prn-top" x="24" y="8" width="232" height="36" rx="8"/>
      <rect class="prn-glass" x="40" y="16" width="140" height="16" rx="3"/>
      <circle class="prn-led ${ticket.look === "queue" ? "is-bad" : "is-on"}" cx="250" cy="24" r="5"/>
      <rect class="prn-mouth" x="40" y="168" width="200" height="12" rx="2"/>
    </g>
    ${queued ? `<g class="prn-queue" transform="translate(90,250)" aria-hidden="true">${[0, 1, 2, 3].map(i => `<rect class="prn-job ${i === 3 ? "is-stuck" : ""}" x="${i * 8}" y="${70 - i * 16}" width="150" height="22" rx="3"/>`).join("")}</g>` : `<g class="prn-out" transform="translate(88,248)">${sheet(ticket.look)}</g>`}
    <g class="prn-pc" transform="translate(460,70)">
      <rect class="prn-monitor" x="0" y="0" width="140" height="92" rx="8"/>
      <rect class="prn-screen ${ticket.look === "code" ? "is-code" : ""}" x="8" y="8" width="124" height="68" rx="3"/>
      <text class="prn-os" x="16" y="48">${esc(ticket.look === "code" ? "PS driver" : "PCL 6")}</text>
      <rect class="prn-stand" x="56" y="92" width="28" height="36"/>
      <rect class="prn-foot" x="28" y="126" width="84" height="8" rx="2"/>
    </g>
    <text class="prn-cap" x="48" y="24">${esc(label)}</text>
    ${rings}
  </svg>`;
}

const moves = (ticket, aim, last) => `<div class="prn-moves">${offers(ticket).map(id => {
  const act = PARTS.find(p => p.id === id);
  const cls = [aim === id ? "aim" : "", last && last.ticket === ticket.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");
  return `<button type="button" class="kt-move ${cls}" data-act="${act.id}">${esc(act.name)}</button>`;
}).join("")}</div>`;

function meters(ticket) {
  const ink = ticket.device === "inkjet";
  const row = (name, pct, warn) => `<div class="prn-meter ${warn ? "is-warn" : ""}"><span>${esc(name)}</span><span class="prn-bar" style="--p:${pct}%"><i></i></span><b>${pct}%</b></div>`;
  return `<div class="prn-status" aria-label="Printer status">
    <p class="eyebrow">Status · ${esc(ink ? "inkjet" : "FL-4200 laser")}</p>
    ${ink ? row("Black ink", 40, false) : row("Toner", 3, true)}
    ${ink ? `<p class="prn-note">No drum and no fuser. This one sprays ink.</p>` : `${row("Drum life left", 18, false)}${row("Fuser life left", 1, true)}<p class="prn-note">Language: PCL 6 only. Secure print: off. Message: replace the maintenance kit soon.</p>`}
  </div>`;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const tickets = lab.faults || [];
  const closed = new Set(solved.filter(id => tickets.some(t => t.id === id)));
  const wrongs = {};
  let current = tickets.find(t => !closed.has(t.id))?.id || tickets[0]?.id;
  let last = null;
  let aim = null;
  const ladder = hintLadder(root, () => { panel(); }, id => { aim = tickets.find(t => t.id === id)?.part || null; panel(); });

  root.innerHTML = `<div class="prn-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <div class="prn-tickets" role="tablist" aria-label="Tickets"></div>
    <section class="panel prn-grid" aria-labelledby="prn-h">
      <div><h2 id="prn-h" class="sr-only">The printer</h2><div id="prn-stage"></div><div id="prn-said"></div></div>
      <div class="prn-side"><div id="prn-status"></div>
        <p class="muted prn-ask">Do it on the printer.</p>
        <div id="prn-hint"></div>
        <div id="prn-result" aria-live="polite"></div>
      </div>
    </section>
  </div>`;

  const ticket = () => tickets.find(t => t.id === current);
  const tabs = () => {
    root.querySelector(".prn-tickets").innerHTML = tickets.map(t => {
      const on = t.id === current, ok = closed.has(t.id);
      return `<button type="button" class="prn-tab ${on ? "on" : ""} ${ok ? "ok" : ""}" role="tab" aria-selected="${on}" data-ticket="${esc(t.id)}">${ok ? '<span aria-hidden="true">✓ </span>' : ""}${esc(t.ref)}</button>`;
    }).join("");
  };
  const panel = () => {
    const t = ticket(); if (!t) return;
    const guided = aim || (wayOn(wrongs[t.id] || 0) ? t.part : null);
    tabs();
    root.querySelector("#prn-stage").innerHTML = stage(t, guided, last) + moves(t, guided, last);
    root.querySelector("#prn-said").innerHTML = `<p class="prn-said"><b>${esc(t.ref)}</b> ${esc(t.said)}</p>`;
    root.querySelector("#prn-status").innerHTML = meters(t);
    root.querySelector("#prn-hint").innerHTML = closed.has(t.id) ? "" : ladder(t) + (wayOn(wrongs[t.id] || 0) ? `<p class="prn-way"><b>The way on.</b> ${esc(t.hints[2])}</p>` : "");
    const box = root.querySelector("#prn-result");
    if (closed.has(t.id) && !(last && last.ticket === t.id)) box.innerHTML = `<div class="pcf-card"><h3>Already sorted</h3><p>${esc(t.fix)}</p></div>`;
    else if (last && last.ticket === t.id) box.innerHTML = `<div class="pcf-card ${last.right ? "" : "fault"}"><span class="eyebrow">${esc(last.right ? "That's the move" : "Not this")}</span><h3>${esc(last.title)}</h3><p>${esc(last.text)}</p></div>`;
    else box.innerHTML = `<p class="muted">Pick a move under the picture.</p>`;
    const prog = progress(tickets, [...closed]);
    if (prog.finished) box.insertAdjacentHTML("beforeend", `<div class="pcf-card prn-learnt"><h3>What you can now read</h3><p>${esc(lab.learnt || "")}</p><p>${esc(lab.sits || "")}</p></div>`);
  };
  const choose = actId => {
    const t = ticket(); const r = judge(t, actId); if (!r) return;
    last = { ...r, ticket: t.id }; aim = null;
    if (r.right && !closed.has(t.id)) {
      closed.add(t.id); onPart(t.id);
      if (progress(tickets, [...closed]).finished) onComplete();
    } else if (!r.right) wrongs[t.id] = (wrongs[t.id] || 0) + 1;
    panel();
  };
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-ticket]");
    if (tab && root.contains(tab)) { current = tab.dataset.ticket; last = null; aim = null; panel(); return; }
    const b = e.target.closest("[data-act]");
    if (!b || !root.contains(b)) return;
    choose(b.dataset.act);
  });
  root.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const b = e.target.closest("[data-act]");
    if (!b || !root.contains(b)) return;
    e.preventDefault();
    choose(b.dataset.act);
  });
  panel();
}
