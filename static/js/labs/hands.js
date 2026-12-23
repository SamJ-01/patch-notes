// Safe hands (15 Dec): each job shows the hazard. You choose the safe way. A wrong way says why
// it does not fit. Pure judge/progress; tests/hands.test.mjs.
import { hintLadder } from "./hints.js";
import { room, laptop, screen, hwSlab, text, name, poly, cable, shadow, heat, glow, g, person, carton } from "./scenekit.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const WAYS = [
  { id: "strap", name: "Wrist strap to the case" },
  { id: "swap", name: "Replace the power supply" },
  { id: "cool", name: "Let the fuser cool" },
  { id: "vacuum", name: "Toner vacuum" },
  { id: "recycle", name: "Recycle the battery" },
  { id: "sheet", name: "Safety data sheet" },
  { id: "ups", name: "A UPS" },
  { id: "lift", name: "Lift with your legs" },
];

const GENERIC = {
  strap: "A wrist strap is for static while you handle chips. This hazard is not a spark.",
  swap: "A faulty power supply is replaced whole, not opened. This is not a buzzing supply.",
  cool: "The fuser is left to cool after a long run. Nothing here is a hot roller.",
  vacuum: "Toner is lifted with a toner vacuum and cold water. This is not a powder spill.",
  recycle: "A swollen cell is stored safely and recycled. This is not a battery.",
  sheet: "A safety data sheet is how you handle a chemical. This is not a new product.",
  ups: "A UPS carries a device through a dip in the mains. The power here is not dipping.",
  lift: "A heavy lift is done with the legs, the load close. This is not a weight to carry.",
};

export function judge(job, wayId) {
  if (!job || !WAYS.some(w => w.id === wayId)) return null;
  const right = wayId === job.move;
  const way = WAYS.find(w => w.id === wayId);
  const text = right ? job.fix : (job.miss?.[wayId] || GENERIC[wayId]);
  return { id: wayId, right, title: right ? job.fixTitle : way.name, text };
}

export function progress(jobs, solved) {
  const ids = (jobs || []).map(j => j.id);
  const done = ids.filter(id => (solved || []).includes(id));
  return { done: done.length, total: ids.length, finished: ids.length > 0 && done.length === ids.length, next: ids.find(id => !(solved || []).includes(id)) || null };
}

// A PC with its side off, lying on its feet: the metal case, and whatever is drawn inside it.
const openCase = (x, y, w, h, inside) => `${shadow(x + w / 2 + 8, y + h + 6, w * 0.58)}${hwSlab(x, y, w, h, 5, 18)}<rect class="bk-black" x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" rx="3"/>${inside}`;
const board = (x, y, w, h) => `<rect class="bk-board" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>${[[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]].map(([a, b]) => `<circle class="bk-screw" cx="${x + a}" cy="${y + b}" r="2.4"/>`).join("")}`;
const powder = (list, k = 1) => `<g class="bk-powder">${list.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r * k}" ry="${r * k * 0.5}"/>`).join("")}</g>`;
const SPECKS = Array.from({ length: 90 }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i / 90); return [Math.round((208 + Math.cos(a) * d * 158) * 10) / 10, Math.round((262 + Math.sin(a) * d * 26) * 10) / 10, 1 + (i % 4) * 0.5]; });

function scene(j) {
  if (j.look === "static") return `${poly("bk-rug", [[36, 312], [78, 226], [424, 226], [462, 312]])}<path class="bk-pile" d="${[238, 252, 268, 286, 304].map((y, i) => `M${74 - i * 8} ${y}H${428 + i * 8}`).join("")}"/>${text("bk-sub", 250, 302, "carpet", true)}
    ${openCase(66, 52, 248, 212, `${board(84, 70, 152, 176)}<rect class="bk-chip" x="102" y="92" width="50" height="50" rx="2"/><circle class="bk-fan" cx="127" cy="117" r="20"/><path class="bk-fanblade" d="M127 97v40M107 117h40M113 103l28 28M141 103l-28 28"/>${[0, 1].map(i => `<rect class="bk-slot" x="${168 + i * 14}" y="86" width="7" height="92" rx="1.5"/>`).join("")}<rect class="bk-pcb" x="167" y="80" width="9" height="96" rx="1"/>
      <rect class="bk-chip" x="102" y="188" width="110" height="9" rx="2"/><rect class="bk-chip" x="102" y="208" width="110" height="9" rx="2"/><rect class="hw-body" x="246" y="74" width="52" height="60" rx="3"/><rect class="hw-body" x="246" y="146" width="52" height="34" rx="3"/><rect class="hw-body" x="246" y="190" width="52" height="34" rx="3"/>`)}
    <g transform="rotate(10 222 118)"><rect class="bk-pcb" x="206" y="62" width="17" height="100" rx="1.5"/>${[0, 1, 2, 3].map(i => `<rect class="bk-chip" x="209" y="${69 + i * 21}" width="11" height="15" rx="1"/>`).join("")}<path class="bk-pinsv" d="M206 66v92"/></g>
    <g transform="translate(-50,-14)"><path class="bk-sleeve" d="M529 226C464 226 390 186 330 148"/><path class="bk-cuff" d="M345 158l-15-10"/><path class="bk-reach" d="M330 148L300 128"/><path class="bk-fingers" d="M306 132L276 116M306 134L276 126M308 138L282 138"/><circle class="bk-hand" cx="308" cy="134" r="11"/></g>
    <circle class="bk-glow amber" cx="197" cy="148" r="15"/><path class="bk-spark" d="M208 140l-11 3 4 5-15 6 9-10-5-3 13-6z"/>`;
  if (j.look === "buzz") return `${heat(286, 50, 4, 24)}${openCase(70, 72, 330, 196, `${board(90, 92, 146, 156)}<rect class="bk-chip" x="108" y="112" width="46" height="46" rx="2"/><rect class="bk-chip" x="108" y="186" width="106" height="9" rx="2"/><rect class="bk-chip" x="108" y="206" width="106" height="9" rx="2"/>${[0, 1, 2].map(i => `<rect class="bk-slot" x="${172 + i * 14}" y="108" width="7" height="60" rx="1.5"/>`).join("")}
      ${cable("M262 150C240 150 244 172 228 176")}${cable("M262 160C246 162 248 200 214 202")}<rect class="bk-psu" x="258" y="90" width="124" height="128" rx="4"/><circle class="bk-fan" cx="320" cy="146" r="42"/><path class="bk-grille" d="M320 104v84M278 146h84M290 116l60 60M350 116l-60 60"/><circle class="bk-grillering" cx="320" cy="146" r="28"/><circle class="bk-grillering" cx="320" cy="146" r="14"/>
      ${[[267, 99], [373, 99], [267, 209], [373, 209]].map(([x, y]) => `<circle class="bk-screw" cx="${x}" cy="${y}" r="4"/>`).join("")}<rect class="bk-label" x="284" y="194" width="72" height="18" rx="1.5"/>${text("bk-ink small", 320, 207, "SEALED", true)}`)}
    <path class="bk-buzz" d="M250 122q-7 7 0 14t0 14 0 14M240 128q-6 6 0 12t0 12 0 8M390 122q7 7 0 14t0 14 0 14M400 128q6 6 0 12t0 12 0 8"/>${name(330, 294, "Power supply")}`;
  if (j.look === "hot") return `${heat(150, 56, 3, 26)}${shadow(246, 276, 196, 16)}${hwSlab(66, 92, 330, 176, 8, 32)}<rect class="bk-black" x="82" y="106" width="226" height="116" rx="5"/>${poly("hw-body hw-top", [[82, 222], [308, 222], [296, 246], [94, 246]])}
    <rect class="bk-roller cold" x="98" y="172" width="194" height="22" rx="11"/><rect class="bk-roller" x="94" y="124" width="202" height="34" rx="17"/>${text("bk-lcd on fuser", 195, 146, "FUSER", true)}
    <path class="bk-paper" d="M212 160q8-10 18 0t18 0 18 0 14 2l-4 50q-10 8-18-1t-18 3-18-3-12 1z"/><path class="bk-crumple" d="M224 166l8 40M242 162l-4 48M260 168l4 38"/>
    ${screen(322, 108, 60, 34, `<rect class="bk-alarm" width="60" height="34"/>${text("bk-lcd on", 30, 22, "JAM", true)}`)}<circle class="hw-led amber" cx="328" cy="156" r="3"/>${[0, 1, 2].map(i => `<circle class="bk-key" cx="${346 + i * 14}" cy="156" r="4.4"/>`).join("")}<rect class="bk-seam" x="320" y="176" width="66" height="74" rx="4"/><path class="bk-grip" d="M338 190h30"/>`;
  if (j.look === "spill") return `<ellipse class="bk-floor" cx="236" cy="262" rx="222" ry="50"/>${hwSlab(256, 58, 180, 130, 7, 26)}${shadow(352, 196, 108, 9)}${hwSlab(256, 58, 180, 130, 7, 26)}<rect class="bk-black" x="268" y="74" width="120" height="58" rx="4"/><circle class="hw-led amber" cx="412" cy="84" r="3"/><rect class="bk-seam" x="264" y="142" width="164" height="36" rx="4"/><path class="bk-grip" d="M322 154h46"/>
    ${powder(SPECKS)}<g transform="rotate(-9 150 190)">${shadow(150, 216, 96, 10)}${hwSlab(62, 160, 176, 46, 6, 20)}<rect class="bk-black" x="76" y="170" width="148" height="22" rx="4"/><path class="bk-tonerheap" d="M80 192q24-20 48-10t44-4 48 14z"/><path class="bk-grip" d="M130 200h40"/></g>
    ${powder(Array.from({ length: 70 }, (_, i) => [84 + (i * 37) % 30 + (i % 7), 210 + (i * 23) % 44, 0.9 + (i % 3) * 0.5]))}<path class="bk-pile2" d="M52 270q10-6 24-9 10-15 24-17 8-4 18 1 18 4 28 13 24 3 40 12-60 9-134 0z"/><path class="bk-pilelit" d="M76 261q10-15 24-17 8-4 18 1-14 4-20 14-8 6-22 2z"/>${powder(Array.from({ length: 60 }, (_, i) => [48 + (i * 53) % 150, 263 + (i * 7) % 15, 1 + (i % 3) * 0.6]))}${text("bk-tag small", 112, 134, "Toner tray", true)}${text("bk-sub", 300, 304, "fine powder", true)}`;
  if (j.look === "cell") return `${shadow(236, 296, 210, 12)}${poly("hw-body hw-top", [[34, 286], [92, 214], [388, 214], [446, 286]])}${poly("bk-black", [[56, 280], [102, 220], [378, 220], [424, 280]])}
    ${laptop(122, 40, 236, `<path class="bk-line" d="M0 0"/>`, { bulge: 46, deep: 92, lean: 30, peak: 0.36 })}<rect class="hw-body" x="34" y="284" width="412" height="26" rx="4"/><path class="bk-grip" d="M212 297h56"/>`;
  if (j.look === "spray") return `<path class="bk-shelf" d="M24 274h432v12H24z"/>${shadow(118, 276, 62, 8)}<path class="bk-bottle" d="M78 160q0-22 24-28h22q26 6 26 28v106q0 8-8 8H86q-8 0-8-8z"/><path class="bk-liquid" d="M82 196h64v68q0 6-6 6H88q-6 0-6-6z"/><path class="hw-body hw-top" d="M100 134v-20h26v20z"/><path class="hw-body" d="M82 92h52l14 10v14h-34l-8 2v18l-10-4v-16H82q-6-12 0-24z"/><path class="hw-body hw-side" d="M72 96h10v14H72z"/>
    <rect class="bk-label" x="84" y="186" width="60" height="54" rx="3"/>${text("bk-ink strong small", 114, 208, "SCREEN", true)}${text("bk-ink small", 114, 226, "cleaner", true)}
    ${g(228, 46, `<rect class="bk-sheetshade" x="6" y="8" width="196" height="222" rx="2"/><rect class="bk-paper" width="196" height="222" rx="2"/>${text("bk-ink strong", 98, 28, "Safety data sheet", true)}<path class="bk-fold" d="M16 40h164"/>${["Hazards", "Handling", "Storage", "First aid", "Disposal"].map((l, i) => `<text class="bk-ink" x="18" y="${65 + i * 34}">${l}</text><path class="bk-copy" d="M104 ${58 + i * 34}h74M104 ${66 + i * 34}h${[58, 70, 44, 66, 52][i]}"/>`).join("")}`)}`;
  if (j.look === "dip") return `<rect class="bk-scope" x="34" y="48" width="412" height="104" rx="6"/><path class="bk-grid" d="${[0, 1, 2].map(i => `M34 ${74 + i * 26}h412`).join("")}${Array.from({ length: 9 }, (_, i) => `M${75 + i * 41} 48v104`).join("")}"/><path class="bk-mains" d="M34 100${Array.from({ length: 24 }, (_, i) => { const x = 34 + i * 17.1667, low = i >= 10 && i < 14, a = low ? 6 : 52; return `Q${(x + 8.58).toFixed(1)} ${100 + (i % 2 ? a : -a)} ${(x + 17.17).toFixed(1)} 100`; }).join("")}"/>
    <path class="bk-dipmark" d="M206 56v88M274 56v88"/>${text("bk-tag warn", 240, 84, "dip", true)}${text("bk-name", 34, 172, "Mains")}<path class="bk-callout" d="M240 154v40"/>
    ${shadow(246, 282, 178, 13)}${hwSlab(82, 206, 316, 68, 4, 20)}${Array.from({ length: 24 }, (_, i) => `<rect class="hw-port" x="${100 + (i % 12) * 18}" y="${222 + Math.floor(i / 12) * 24}" width="14" height="14" rx="1.5"/><circle class="hw-led off" cx="${107 + (i % 12) * 18}" cy="${218 + Math.floor(i / 12) * 42}" r="1.6"/>`).join("")}${glow("amber", 342, 226, 6)}${text("bk-tag warn", 356, 258, "restart", true)}${name(240, 306, "Switch")}`;
  // The van with its back doors open, the box on its floor, and one person.
  return `${shadow(172, 280, 160, 13)}<path class="hw-body hw-side" d="M296 62l34 24v158l-34 28z"/><path class="hw-body hw-top" d="M36 62l26-20h240l28 44-34-24z"/><rect class="hw-body" x="36" y="62" width="260" height="196" rx="8"/><rect class="bk-black" x="50" y="78" width="232" height="152" rx="4"/>${poly("bk-vanfloor", [[50, 230], [282, 230], [252, 204], [80, 204]])}
    ${poly("hw-body hw-side", [[50, 78], [18, 92], [18, 246], [50, 232]])}<rect class="hw-port" x="44" y="258" width="244" height="12" rx="3"/><rect class="bk-tyre" x="58" y="262" width="30" height="24" rx="5"/><rect class="bk-tyre" x="244" y="262" width="30" height="24" rx="5"/><circle class="bk-glow red" cx="43" cy="240" r="4"/><circle class="bk-glow red" cx="289" cy="240" r="4"/>
    ${carton(104, 128, 116, 92, "25 kg", 22)}${person(392, 288, { s: 1.24, flip: true })}`;
}

export const stage = j => room("sh-svg", j.seen, j.place, scene(j));

function facts(j) {
  return `<div class="sh-status" aria-label="What you can see">
    <p class="eyebrow">${esc(j.ref)}</p>
    ${j.facts.map(f => `<div class="sh-fact ${f.warn ? "is-warn" : ""}"><span>${esc(f.name)}</span><b>${esc(f.value)}</b></div>`).join("")}
  </div>`;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const jobs = lab.jobs || [];
  const closed = new Set(solved.filter(id => jobs.some(j => j.id === id)));
  let current = jobs.find(j => !closed.has(j.id))?.id || jobs[0]?.id;
  let last = null;
  let aim = null;
  const ladder = hintLadder(root, () => { panel(); }, id => { aim = jobs.find(j => j.id === id)?.move || null; panel(); });

  root.innerHTML = `<div class="sh-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1>
      <p>${esc(lab.intro)}</p>${lab.why ? `<p class="sh-why"><b>Why this matters.</b> ${esc(lab.why)}</p>` : ""}</div>
    <div class="sh-tabs" role="tablist" aria-label="Jobs"></div>
    <section class="panel sh-grid" aria-labelledby="sh-h">
      <div><h2 id="sh-h" class="sr-only">The job</h2><div id="sh-stage"></div><div id="sh-said"></div></div>
      <div class="sh-col"><div id="sh-status"></div>
        <p class="muted sh-ask">What is the safe way?</p>
        <div class="sh-moves" id="sh-moves"></div>
        <div id="sh-hint"></div>
        <div id="sh-result" aria-live="polite"></div>
      </div>
    </section>
  </div>`;

  const job = () => jobs.find(j => j.id === current);
  const tabs = () => {
    root.querySelector(".sh-tabs").innerHTML = jobs.map(j => {
      const on = j.id === current, ok = closed.has(j.id);
      return `<button type="button" class="sh-tab ${on ? "on" : ""} ${ok ? "ok" : ""}" role="tab" aria-selected="${on}" data-job="${esc(j.id)}">${ok ? '<span aria-hidden="true">✓ </span>' : ""}${esc(j.ref)}</button>`;
    }).join("");
  };
  const panel = () => {
    const j = job(); if (!j) return;
    tabs();
    root.querySelector("#sh-stage").innerHTML = stage(j);
    root.querySelector("#sh-said").innerHTML = `<p class="sh-said"><b>${esc(j.ref)}</b> ${esc(j.said)}</p>`;
    root.querySelector("#sh-status").innerHTML = facts(j);
    root.querySelector("#sh-moves").innerHTML = WAYS.map(m => `<button type="button" class="sh-move ${aim === m.id ? "aim" : ""} ${last && last.job === j.id && last.id === m.id ? (last.right ? "ok" : "bad") : ""}" data-move="${m.id}">${esc(m.name)}</button>`).join("");
    root.querySelector("#sh-hint").innerHTML = closed.has(j.id) ? "" : ladder(j);
    const box = root.querySelector("#sh-result");
    if (closed.has(j.id) && !(last && last.job === j.id)) box.innerHTML = `<div class="pcf-card"><h3>Already sorted</h3><p>${esc(j.fix)}</p></div>`;
    else if (last && last.job === j.id) box.innerHTML = `<div class="pcf-card ${last.right ? "" : "fault"}"><span class="eyebrow">${esc(last.right ? "That's the safe way" : "Not this")}</span><h3>${esc(last.title)}</h3><p>${esc(last.text)}</p></div>`;
    else box.innerHTML = `<p class="muted">Look at the hazard, then the notes. Pick the safe way.</p>`;
    const prog = progress(jobs, [...closed]);
    if (prog.finished) box.insertAdjacentHTML("beforeend", `<p class="pcf-sum">All ${prog.total} jobs sorted.</p>`);
  };
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-job]");
    if (tab && root.contains(tab)) { current = tab.dataset.job; last = null; aim = null; panel(); return; }
    const b = e.target.closest("[data-move]");
    if (!b || !root.contains(b)) return;
    const j = job(); const r = judge(j, b.dataset.move); if (!r) return;
    last = { ...r, job: j.id }; aim = null;
    if (r.right && !closed.has(j.id)) {
      closed.add(j.id); onPart(j.id);
      if (progress(jobs, [...closed]).finished) onComplete();
    }
    panel();
  });
  panel();
}
