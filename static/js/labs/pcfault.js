// Diagnose step for "Inside a computer": one fault on the lesson's own photograph (25 Nov, the owner's next task).
// The case: power and fans fine, monitor "No signal", the DRAM diagnostic light lit. The learner chooses which part to
// check; each check marks that part on the photograph and says what checking it finds. The faulty part shows the fault and
// the fix. No second photograph: the clues are a drawn status panel, the fault is marked on the same picture.
// Pure rules (check, summary) are tested in tests/pcfault.test.mjs; mount() draws.
import { PARTS, PINS, SHOT } from "../computer.js";

import { hintLadder } from "./hints.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// One check: what checking this part finds, and whether it is the fault. Unknown parts are refused.
export function check(lab, id) {
  const c = lab.checks?.[id];
  if (!c || !PINS[id]) return null;
  return { id, found: id === lab.fault, title: c.title || "", text: c.text, fix: id === lab.fault ? c.fix : "" };
}
// After the fault is found: how many checks it took, and which ones the clues already ruled out.
export function summary(lab, picks) {
  const at = picks.indexOf(lab.fault);
  return { found: at >= 0, checks: at >= 0 ? at + 1 : picks.length, wasted: at > 0 ? picks.slice(0, at) : [] };
}

const nameOf = id => PARTS.find(p => p.id === id)?.name || id;

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#build", backLabel = "Build" } = {}) {
  let picks = [], done = solved.includes("found");
  const pins = PARTS.map((p, i) => ({ p, i, pin: PINS[p.id] }));
  root.innerHTML = `<div class="pcf-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel pcf-clues" aria-labelledby="pcf-clues-h"><h2 id="pcf-clues-h">What the computer is telling you</h2>
      <ul>${lab.clues.map(c => `<li class="pcf-clue pcf-${esc(c.state)}"><b>${esc(c.label)}</b>${c.lights ? `<span class="pcf-lights" role="img" aria-label="${esc(c.lights.map(([n, s]) => `${n} ${s}`).join(", "))}">${c.lights.map(([n, s]) => `<span class="pcf-led ${s === "on" ? "lit" : ""}"><i aria-hidden="true"></i>${esc(n)}</span>`).join("")}</span>` : ""}<span>${esc(c.text)}</span></li>`).join("")}</ul>
      <div id="pcf-hint"></div></section>
    <section class="panel pcf-main" aria-labelledby="pcf-q"><h2 id="pcf-q">Which part would you check first?</h2>
      <p class="muted">Choose a numbered part on the photograph or in the list. Each check shows what you would find.</p>
      <div class="pcf-grid">
        <div class="pc-shot pcf-shot"><img src="${SHOT.src}" width="${SHOT.width}" height="${SHOT.height}" alt="${esc(SHOT.alt)}">
          <svg class="pc-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${pins.map(({ p, pin }) => `<line data-part="${p.id}" x1="${pin.label[0]}" y1="${pin.label[1]}" x2="${pin.at[0]}" y2="${pin.at[1]}" />`).join("")}</svg>
          ${pins.map(({ p, i, pin }) => `<span class="pc-dot" data-part="${p.id}" style="left:${pin.at[0]}%;top:${pin.at[1]}%" aria-hidden="true"></span><button type="button" class="pc-pin" data-check="${p.id}" style="left:${pin.label[0]}%;top:${pin.label[1]}%" aria-label="Check ${esc(p.name)}"><span>${i + 1}</span></button>`).join("")}
          <span class="pcf-ring" aria-hidden="true" hidden></span></div>
        <div class="pcf-side">
          <ol class="pcf-list">${pins.map(({ p, i }) => `<li><button type="button" class="pcf-part" data-check="${p.id}"><span>${i + 1}</span>${esc(p.name)}<i class="pcf-mark" aria-hidden="true"></i></button></li>`).join("")}</ol>
          <div class="pcf-result" id="pcf-result" aria-live="polite"></div>
        </div>
      </div></section>
    <details class="tbl simplification"><summary>How this differs from a real repair</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = s => root.querySelector(s);
  // Stuck? Hint, More help, Show me the answer (labs/hints.js), until the fault is found.
  const drawHint = () => { const el = $("#pcf-hint"); if (el) el.innerHTML = done ? "" : ladder({ id: "fault", hints: lab.hints }); };
  const ladder = hintLadder(root, drawHint);
  drawHint();
  const draw = (r) => {
    root.querySelectorAll("[data-check]").forEach(b => {
      const id = b.dataset.check, tried = picks.includes(id);
      b.classList.toggle("tried", tried); b.classList.toggle("bad", tried && id === lab.fault); b.classList.toggle("ok", tried && id !== lab.fault);
      b.classList.toggle("on", r && id === r.id);
      if (b.classList.contains("pcf-part")) b.setAttribute("aria-pressed", String(Boolean(r && id === r.id)));
    });
    root.querySelectorAll(".pc-dot, .pc-lines line").forEach(n => n.classList.toggle("on", Boolean(r && n.dataset.part === r.id)));
    const ring = $(".pcf-ring");
    if (r) { const pin = PINS[r.id]; ring.hidden = false; ring.style.left = `${pin.at[0]}%`; ring.style.top = `${pin.at[1]}%`; ring.className = `pcf-ring ${r.found ? "fault" : "fine"}`; }
    if (!r) { $("#pcf-result").innerHTML = done ? `<p class="muted">You found this fault before. Check any part again to see what you'd find.</p>` : `<p class="muted">Nothing checked yet. Start with what the clues point at.</p>`; return; }
    const s = summary(lab, picks);
    $("#pcf-result").innerHTML = r.found
      ? `<div class="pcf-card fault"><span class="eyebrow">Check ${picks.indexOf(r.id) + 1} · ${esc(nameOf(r.id))}</span><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p><div class="pc-fact"><b>The fix</b><p>${esc(r.fix)}</p></div>
          <p class="pcf-sum">${s.checks === 1 ? "Found on the first check: the DRAM light told you where to look." : `Found on check ${s.checks}. ${esc(s.wasted.map(nameOf).join(", "))} ${s.wasted.length === 1 ? "was" : "were"} already ruled out by the clues.`}</p></div>`
      : `<div class="pcf-card fine"><span class="eyebrow">Check ${picks.indexOf(r.id) + 1} · ${esc(nameOf(r.id))}</span><h3>Nothing wrong here</h3><p>${esc(r.text)}</p><p class="muted">Look back at the clues and choose again.</p></div>`;
  };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-check]"); if (!b) return;
    const r = check(lab, b.dataset.check); if (!r) return;
    if (!picks.includes(r.id)) picks.push(r.id);
    draw(r);
    if (r.found && !done) { done = true; drawHint(); onPart("found"); onComplete(); globalThis.PN_patch?.("Read the lights, check that part. Nice.", 5000); }
  });
  draw(null);
}
