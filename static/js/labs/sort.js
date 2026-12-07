// Card sort (30 Nov, the owner: a beginner's first hands-on step shouldn't be reading a terminal-like document). One
// card at a time, three or so big labelled bins to tap; a wrong bin says why it isn't that one, a right one says why it
// is, and the card drops into its column. A card can belong in more than one bin (pick them all, then Check). Each card
// has help one step at a time (a hint, rule a bin out, show me), and a lab can end with one ordinary question.
// Content: lab.bins [{ id, label, meaning, icon }], lab.cards [{ id, meta?, text, bins: [id...], why, hint, notes: { binId:
// note } }], lab.after (optional { q, options, answer, explain, notes, hint }). Pure check() is tested in tests/sort.test.mjs.
import { newHelp, useHelp, helpHtml, ruleOutLevel, revealLevel } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gl = (t, n = 2) => (globalThis.PN_gloss ? globalThis.PN_gloss(t, n) : esc(t));
const ICON = {
  eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/>',
  pencil: '<path d="M5 19l1-4L16 5l3 3L9 18z"/><path d="M14 7l3 3"/>',
  plug: '<path d="M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  hand: '<path d="M7 11V5a1.5 1.5 0 0 1 3 0v6M10 10V4a1.5 1.5 0 0 1 3 0v6M13 10V5a1.5 1.5 0 0 1 3 0v7M16 9a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.5-1.5L7 13"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  alert: '<path d="M12 4l8 14H4z"/><path d="M12 10v4"/><path d="M12 16.5h.01"/>',
  key: '<circle cx="8" cy="15" r="3"/><path d="M11 15h10M17 15v3M20 15v2"/>',
  cycle: '<path d="M4 12a8 8 0 0 1 13.5-5.8"/><path d="M20 12a8 8 0 0 1-13.5 5.8"/><path d="M16 3v4h4M8 21v-4H4"/>',
};
const icon = k => `<svg class="so-ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.list}</svg>`;

// Is this set of bins right for the card? { ok, missing, extra } (a partial pick is told what's missing, not the answer).
export function check(card, picked) {
  const want = new Set(card.bins), got = new Set(picked);
  const extra = [...got].filter(b => !want.has(b)), missing = [...want].filter(b => !got.has(b));
  return { ok: !extra.length && !missing.length, extra, missing };
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), bins = lab.bins, cards = lab.cards, binOf = id => bins.find(b => b.id === id);
  const helps = {}, firstTry = {};
  let picked = [], said = "", afterPick = null, afterHelp = newHelp(), finished = cards.every(c => done.has(c.id)) && (!lab.after || done.has("after"));
  root.innerHTML = `<div class="so-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1></div>
    <section class="lab-brief" aria-label="Your job"><p class="lb-intro">${gl(lab.intro)}</p>${lab.why ? `<p class="lb-why"><b>Why this matters:</b> ${gl(lab.why)}</p>` : ""}<p class="lb-how">Read each card, then tap where it belongs. Stuck? Every card has help.</p></section>
    <section class="panel so-stage" aria-labelledby="so-h"><div class="panel-title"><h2 id="so-h">Sort the cards</h2><span class="mono" id="so-n"></span></div>
      <div id="so-card" aria-live="polite"></div>
      <div class="so-bins" role="group" aria-label="Where does it belong?">${bins.map(b => `<button type="button" class="so-bin" data-bin="${esc(b.id)}" aria-pressed="false">${icon(b.icon)}<b>${esc(b.label)}</b><small>${esc(b.meaning)}</small></button>`).join("")}</div>
      <div id="so-act"></div><div id="so-say" class="so-say" aria-live="polite"></div><div id="so-help"></div>
    </section>
    <section class="panel" aria-labelledby="so-cols-h"><h2 id="so-cols-h">Sorted so far</h2><div class="so-cols">${bins.map(b => `<div class="so-col"><h3>${icon(b.icon)} ${esc(b.label)}</h3><ul id="so-col-${esc(b.id)}"></ul></div>`).join("")}</div></section>
    <section class="panel" id="so-after" hidden></section>
    ${lab.simplification ? `<details class="tbl simplification"><summary>How this differs from real life</summary><p>${esc(lab.simplification)}</p></details>` : ""}
  </div>`;
  const $ = q => root.querySelector(q);
  const current = () => cards.find(c => !done.has(c.id));
  // Hint, then rule out one wrong bin (never a right one, even on a card with two), then show the answer.
  const levelsFor = c => [
    { label: "Hint", run: () => `<b>Hint:</b> ${gl(c.hint)}` },
    { label: "Rule one out", run: h => { const o = bins.find(b => !c.bins.includes(b.id) && !h.ruled.includes(b.id)); if (!o) return "Only the right ones are left."; h.ruled.push(o.id); return `<b>Ruled out:</b> ${esc(o.label)}. ${gl((c.notes || {})[o.id] || "", 3)}`; } },
    revealLevel(c.bins.length > 1 ? "Both are highlighted: choose them both, then Check." : "Choose it to read why."),
  ];
  const drawCols = () => bins.forEach(b => { $(`#so-col-${b.id}`).innerHTML = cards.filter(c => done.has(c.id) && c.bins.includes(b.id)).map(c => `<li><b>${esc(c.id)}</b> ${esc(c.short || c.text)}</li>`).join("") || `<li class="muted">Nothing yet</li>`; });
  const drawCard = () => {
    const c = current();
    $("#so-n").textContent = `${cards.filter(x => done.has(x.id)).length} of ${cards.length} sorted`;
    if (!c) { $("#so-card").innerHTML = `<p class="so-done">All ${cards.length} sorted${Object.keys(firstTry).length ? `, ${Object.values(firstTry).filter(Boolean).length} right first time` : ""}.</p>`; root.querySelectorAll(".so-bin").forEach(b => { b.disabled = true; b.classList.remove("ruled", "reveal"); }); $("#so-act").innerHTML = ""; $("#so-help").innerHTML = ""; drawAfter(); return; }
    const h = (helps[c.id] ||= newHelp()), multi = c.bins.length > 1;
    $("#so-card").innerHTML = `<article class="so-c"><div class="so-ch"><span class="dv-id">${esc(c.id)}</span>${c.meta ? `<span class="dv-meta">${esc(c.meta)}</span>` : ""}</div><p>${gl(c.text)}</p>${multi ? `<p class="so-multi">More than one was hit. Choose every one that applies, then Check.</p>` : ""}</article>`;
    root.querySelectorAll(".so-bin").forEach(b => { const id = b.dataset.bin; b.disabled = h.ruled.includes(id); b.classList.toggle("ruled", h.ruled.includes(id)); b.classList.toggle("reveal", h.reveal && c.bins.includes(id)); b.setAttribute("aria-pressed", String(multi && picked.includes(id))); });
    $("#so-act").innerHTML = multi ? `<button type="button" class="btn brand" id="so-check"${picked.length ? "" : " disabled"}>Check</button>` : "";
    $("#so-say").innerHTML = said;
    $("#so-help").innerHTML = helpHtml(h, levelsFor(c), "data-sohelp");
  };
  const answer = (c, chosen) => {
    const r = check(c, chosen), h = helps[c.id];
    if (!(c.id in firstTry)) firstTry[c.id] = r.ok && !h.reveal;
    if (r.ok) {
      done.add(c.id); onPart(c.id); picked = [];
      said = `<div class="feedback"><b class="ok">Right: ${esc(c.bins.map(id => binOf(id).label).join(" and "))}.</b> ${gl(c.why, 3)}</div>`;
      drawCols(); drawCard();
      if (!current() && !lab.after) finish();
      return;
    }
    const wrong = r.extra[0], note = wrong ? (c.notes || {})[wrong] : null;
    said = `<div class="feedback"><b class="no">${r.extra.length ? `Not ${esc(binOf(wrong).label)}.` : "Right so far, and that's not all."}</b> ${r.extra.length ? gl(note || "Look at the card again: what actually happened?", 3) : "Something else was hit too: read the card again."}</div>`;
    if (c.bins.length === 1) picked = [];
    drawCard();
  };
  const drawAfter = () => {
    const a = lab.after; if (!a) return;
    const box = $("#so-after"); box.hidden = false;
    const ok = afterPick === a.answer, levels = [{ label: "Hint", run: () => `<b>Hint:</b> ${gl(a.hint)}` }, ruleOutLevel(a.options, a.options[a.answer], o => a.notes?.[a.options.indexOf(o)] || ""), revealLevel()];
    box.innerHTML = `<h2>One more</h2><p class="q">${gl(a.q)}</p><div class="opts">${a.options.map((o, i) => `<button class="opt${afterPick === i ? (ok ? " right" : " wrong") : afterHelp.ruled.includes(o) ? " ruled" : afterHelp.reveal && i === a.answer ? " reveal" : ""}" data-after="${i}"${ok || afterHelp.ruled.includes(o) ? " disabled" : ""}>${esc(o)}</button>`).join("")}</div>
      <div class="fb">${afterPick == null ? "" : ok ? `<div class="feedback"><b class="ok">Right.</b> ${gl(a.explain, 3)}</div>` : `<div class="feedback"><b class="no">Not quite.</b> ${gl(a.notes?.[afterPick] || "Look again.", 3)}</div>`}</div>${ok ? "" : helpHtml(afterHelp, levels, "data-afterhelp")}`;
  };
  const finish = () => { if (finished) return; finished = true; onComplete(); globalThis.PN_patch?.("Sorted. Every incident report starts with that question.", 5000); };
  root.addEventListener("click", e => {
    const c = current();
    const b = e.target.closest(".so-bin");
    if (b && c && !b.disabled) {
      if (c.bins.length > 1) { picked = picked.includes(b.dataset.bin) ? picked.filter(x => x !== b.dataset.bin) : [...picked, b.dataset.bin]; said = ""; drawCard(); return; }
      answer(c, [b.dataset.bin]); return;
    }
    if (e.target.closest("#so-check") && c) { answer(c, picked); return; }
    if (e.target.closest("[data-sohelp]") && c) { useHelp(helps[c.id], levelsFor(c)); drawCard(); $("#so-help .qh p:last-of-type")?.focus(); return; }
    const a = e.target.closest("[data-after]");
    if (a) { afterPick = Number(a.dataset.after); if (afterPick === lab.after.answer) { done.add("after"); onPart("after"); finish(); } drawAfter(); return; }
    if (e.target.closest("[data-afterhelp]")) { const lv = [{ label: "Hint", run: () => `<b>Hint:</b> ${gl(lab.after.hint)}` }, ruleOutLevel(lab.after.options, lab.after.options[lab.after.answer], o => lab.after.notes?.[lab.after.options.indexOf(o)] || ""), revealLevel()]; useHelp(afterHelp, lv); drawAfter(); }
  });
  drawCols(); drawCard();
}
