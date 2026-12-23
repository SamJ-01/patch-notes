// The print room (16 Dec): the picture is the work. You do a move on the printer.
// A wrong move says why it does not fit. Two misses mark the way on. Pure judge/offers/wayOn.
import { hintLadder } from "./hints.js";
import { room, laser, inkjet, sheet, monitor, text, name, cable, ring, hw } from "./scenekit.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const PARTS = [
  { id: "drum", name: "Follow the line" },
  { id: "fuser", name: "Rub the page" },
  { id: "toner", name: "Open the cartridge" },
  { id: "driver", name: "Read the PC" },
  { id: "spooler", name: "Clear the top job" },
  { id: "heads", name: "Clean the nozzles" },
  { id: "secure", name: "Hold the jobs" },
  { id: "kit", name: "Heed the counter" },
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

// Where each move touches the picture. A move whose part is not in this picture gets no ring (it still has its button).
const LASER = { drum: [279, 262], fuser: [330, 232, 16], toner: [84, 164, 15], driver: [402, 86], spooler: [450, 86], secure: [100, 104, 15], kit: [181, 177] };
const DOT = {
  line: { ...LASER, drum: [281, 208, 15] }, smudge: { ...LASER, drum: [264, 262] }, code: { ...LASER, fuser: [340, 262] }, pale: LASER, kit: LASER, secure: { ...LASER, secure: [300, 258, 17] },
  queue: { toner: [84, 164, 15], fuser: [186, 104], driver: [432, 172], spooler: [434, 101] },
  gaps: { toner: [190, 169, 17], fuser: [334, 244, 16], secure: [84, 200, 15], heads: [58, 176] },
};

// What the ticket's page looks like, in the sheet's own units (122 x 158).
const page = look => {
  if (look === "line") return sheet(246, 126, { rot: -3, body: `<path class="bk-mark" d="M31 4v150"/>` });
  if (look === "smudge") return sheet(246, 126, { rot: -3, body: `<g class="bk-smear"><path d="M20 50q40 14 88 2"/><path d="M16 78q46 12 86 0"/><path d="M34 112q34 12 76-2"/></g><g class="bk-dust">${[[26, 92], [44, 60], [70, 88], [92, 66], [104, 118], [58, 130], [84, 146], [34, 142], [110, 90], [66, 34]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.6}"/>`).join("")}</g><path class="bk-thumb" d="M74 96c0-10 18-10 18 0v14c0 9-18 9-18 0z"/>` });
  if (look === "code") return sheet(246, 126, { rot: -3, ink: false, body: ["%!PS-Adobe-3.0", "%%Title: form", "/F 12 selectfont", "72 700 moveto", "(Ashgrove) show", "showpage"].map((l, i) => text(`bk-code${i ? "" : " first"}`, 8, 26 + i * 19, l)).join("") });
  if (look === "pale") return sheet(246, 126, { rot: -3, cls: "pale" });
  if (look === "gaps") return sheet(246, 126, { rot: -3, body: `<path class="bk-gap" d="${[18.5, 39.5, 52.5, 65.5, 78.5, 99.5, 112.5, 125.5, 138.5].map(y => `M8 ${y}h106`).join("")}"/>` });
  if (look === "secure") return sheet(248, 132, { rot: 5 }) + sheet(230, 142, { rot: -4 });
  return sheet(246, 126, { rot: -3 });
};

function scene(ticket) {
  if (ticket.device === "inkjet") return `${inkjet(28, 112)}${name(125, 238, "Inkjet")}${cable("M236 160C300 60 330 96 372 104")}${page(ticket.look)}${hw("pc", 420, 92, 1.45)}${name(420, 136, "PC")}`;
  if (ticket.look === "queue") {
    const rows = ["Error - Printing", "Waiting", "Waiting", "Waiting"];
    return `${laser(22, 118, { page: false, led: "amber", panel: text("bk-lcd", 34, 21, "WAITING", true) })}${name(120, 270, "Laser")}${cable("M242 190C262 222 300 236 340 232")}
      ${monitor(256, 62, 206, 142, `<rect class="bk-bar" width="192" height="22"/>${text("bk-ui", 8, 15, "Print queue: 14")}${rows.map((r, i) => `<rect class="bk-row${i ? "" : " bad"}" x="6" y="${29 + i * 23}" width="180" height="19" rx="3"/><text class="bk-ui${i ? " dim" : " warn"}" x="13" y="${43 + i * 23}">${r}</text>`).join("")}`)}${name(360, 262, "Print server")}`;
  }
  const kit = ticket.look === "kit", code = ticket.look === "code";
  const panel = kit ? `<rect class="bk-alarm" width="68" height="32"/>${text("bk-lcd on", 34, 14, "KIT DUE", true)}${text("bk-lcd on small", 34, 26, "198,400", true)}` : `${text("bk-lcd", 34, 21, "READY", true)}`;
  return `${cable("M236 178C300 60 330 96 372 104")}${laser(22, 118, { panel, led: kit ? "amber" : "" })}${name(120, 270, "Laser")}${page(ticket.look)}
    <g class="bk-dev ${code ? "warn" : ""}">${hw("pc", 420, 92, 1.45)}</g>${name(420, 136, "PC")}${text(`bk-sub${code ? " warn" : ""}`, 420, 153, code ? "PS driver" : "PCL driver", true)}`;
}

export function stage(ticket, aim, last) {
  const rings = offers(ticket).map(id => { const at = (DOT[ticket.look] || {})[id]; return at ? ring(at[0], at[1], "act", id, mark(ticket, id, aim, last), at[2]) : ""; }).join("");
  return room("prn-svg", ticket.seen, ticket.device === "inkjet" ? "Children's room" : "Front desk", scene(ticket) + rings);
}
const mark = (ticket, id, aim, last) => [aim === id ? "aim" : "", last && last.ticket === ticket.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");

const moves = (ticket, aim, last) => `<div class="prn-moves">${offers(ticket).map(id => {
  const act = PARTS.find(p => p.id === id);
  return `<button type="button" class="kt-move ${mark(ticket, id, aim, last)}" data-act="${act.id}">${esc(act.name)}</button>`;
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
