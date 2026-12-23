// Safe hands (15 Dec): each job shows the hazard. You choose the safe way. A wrong way says why
// it does not fit. Pure judge/progress; tests/hands.test.mjs.
import { hintLadder } from "./hints.js";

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

const dots = (n, x0, y0, cols) => {
  let s = "";
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    s += `<circle class="sh-speck" cx="${x0 + c * 18 + (r % 2) * 8}" cy="${y0 + r * 16}" r="${2 + (i % 3)}"/>`;
  }
  return s;
};

function scene(j) {
  if (j.look === "static") return `
    <rect class="sh-case" x="36" y="52" width="250" height="196" rx="10"/>
    <rect class="sh-board" x="56" y="72" width="190" height="140" rx="4"/>
    <rect class="sh-stick" x="76" y="100" width="18" height="84"/>
    <rect class="sh-stick" x="102" y="100" width="18" height="84"/>
    <rect class="sh-stick is-out" x="150" y="88" width="18" height="84" transform="rotate(-16 159 130)"/>
    <path class="sh-spark" d="M186 108 l12 18 l-14 4 l16 22"/>
    <circle class="sh-hand" cx="214" cy="168" r="16"/>
    <path class="sh-arm" d="M228 176 C270 196 300 188 330 170"/>
    <rect class="sh-rug" x="24" y="252" width="320" height="88" rx="6"/>
    <g class="sh-carpet">${[0, 1, 2, 3, 4].map(i => `<line x1="36" y1="${268 + i * 14}" x2="330" y2="${268 + i * 14}"/>`).join("")}</g>
    <text class="sh-k" x="36" y="324">carpet</text>
    <g class="sh-read" transform="translate(360,64)">
      <rect width="170" height="120" rx="12"/>
      <text class="sh-k" x="16" y="32">THE AIR</text>
      <text class="sh-warn" x="16" y="72">dry</text>
      <text class="sh-u" x="16" y="100">winter office</text>
    </g>`;
  if (j.look === "buzz") return `
    <rect class="sh-case" x="48" y="100" width="280" height="180" rx="10"/>
    <rect class="sh-psu" x="230" y="124" width="78" height="132" rx="4"/>
    <circle class="sh-screw" cx="246" cy="142" r="4"/>
    <circle class="sh-screw" cx="292" cy="142" r="4"/>
    <circle class="sh-screw" cx="246" cy="238" r="4"/>
    <circle class="sh-screw" cx="292" cy="238" r="4"/>
    <text class="sh-k sh-mid" x="269" y="196">supply</text>
    <path class="sh-heat" d="M238 92 q18 -24 32 0 q18 24 32 0"/>
    <path class="sh-heat" d="M246 66 q16 -22 28 0 q16 22 28 0"/>
    <path class="sh-heat" d="M254 42 q14 -18 24 0 q14 18 24 0"/>
    <g class="sh-read" transform="translate(360,80)">
      <rect width="168" height="160" rx="12"/>
      <text class="sh-k" x="16" y="32">SOUND</text>
      <text class="sh-warn" x="16" y="64">buzzing</text>
      <text class="sh-k" x="16" y="100">SMELL</text>
      <text class="sh-warn" x="16" y="132">hot</text>
    </g>`;
  if (j.look === "hot") return `
    <rect class="sh-printer" x="36" y="56" width="320" height="188" rx="14"/>
    <rect class="sh-board" x="54" y="74" width="284" height="108" rx="6"/>
    <rect class="sh-fuser" x="196" y="108" width="124" height="36" rx="8"/>
    <text class="sh-onhot sh-mid" x="258" y="132">FUSER</text>
    <path class="sh-heat" d="M210 96 q16 -16 28 0 q16 16 28 0"/>
    <rect class="sh-mouth" x="68" y="198" width="130" height="18" rx="3"/>
    <g transform="rotate(7 110 207)">
      <rect class="sh-paper" x="78" y="206" width="64" height="92" rx="2"/>
      <path class="sh-fold" d="M88 232 h44 M88 248 h44"/>
    </g>
    <text class="sh-warn" x="78" y="330">jam</text>
    <g class="sh-read" transform="translate(376,80)">
      <rect width="156" height="150" rx="12"/>
      <text class="sh-k" x="16" y="32">THE ROLLER</text>
      <text class="sh-n" x="16" y="84">hot</text>
      <text class="sh-u" x="16" y="116">just printed</text>
    </g>`;
  if (j.look === "spill") return `
    <rect class="sh-floor" x="36" y="118" width="280" height="210" rx="8"/>
    <rect class="sh-tray" x="48" y="56" width="220" height="40" rx="4"/>
    <text class="sh-k" x="64" y="82">toner tray</text>
    ${dots(6, 168, 66, 3)}
    ${dots(32, 56, 148, 8)}
    <text class="sh-warn" x="48" y="312">fine powder</text>
    <g class="sh-read" transform="translate(340,72)">
      <rect width="190" height="140" rx="12"/>
      <text class="sh-k" x="16" y="32">ON THE FLOOR</text>
      <text class="sh-warn" x="16" y="72">toner</text>
      <text class="sh-u" x="16" y="104">melts if heated</text>
    </g>`;
  if (j.look === "cell") return `
    <rect class="sh-case" x="36" y="48" width="250" height="100" rx="10"/>
    <rect class="sh-screen" x="50" y="60" width="222" height="76" rx="4"/>
    <rect class="sh-hinge" x="110" y="148" width="90" height="8" rx="2"/>
    <path class="sh-bow" d="M28 168 C100 118 250 114 330 168 L316 230 Q174 248 42 230 Z"/>
    <rect class="sh-cell" x="148" y="186" width="78" height="26" rx="8"/>
    <g class="sh-keys">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => {
      const lift = Math.round(36 * Math.sin((i / 7) * Math.PI));
      return `<rect x="${52 + i * 32}" y="${162 - lift}" width="24" height="11" rx="2"/>`;
    }).join("")}</g>
    <text class="sh-k" x="36" y="268">keyboard lifted</text>
    <g class="sh-read" transform="translate(340,56)">
      <rect width="190" height="120" rx="12"/>
      <text class="sh-k" x="16" y="30">THE CELL</text>
      <text class="sh-warn" x="16" y="68">swollen</text>
      <text class="sh-u" x="16" y="98">keyboard lifted</text>
    </g>`;
  if (j.look === "spray") return `
    <rect class="sh-lid" x="78" y="64" width="36" height="28" rx="4"/>
    <rect class="sh-bottle" x="64" y="90" width="64" height="150" rx="10"/>
    <text class="sh-k sh-mid" x="96" y="170">cleaner</text>
    <rect class="sh-sheet" x="200" y="56" width="200" height="250" rx="4"/>
    <rect class="sh-sheethead" x="200" y="56" width="200" height="40"/>
    <text class="sh-onhot sh-mid" x="300" y="82">SDS</text>
    <text class="sh-line" x="220" y="128">Hazards</text>
    <text class="sh-line" x="220" y="156">Handling</text>
    <text class="sh-line" x="220" y="184">Storage</text>
    <text class="sh-line" x="220" y="212">First aid</text>
    <text class="sh-line" x="220" y="240">Disposal</text>
    <text class="sh-k" x="200" y="340">the sheet that comes with it</text>`;
  if (j.look === "dip") return `
    <text class="sh-k" x="48" y="64">MAINS</text>
    <polyline class="sh-trace" points="48,140 150,140 176,210 210,128 360,128"/>
    <text class="sh-warn" x="156" y="242">dip</text>
    <rect class="sh-switch" x="400" y="88" width="120" height="90" rx="10"/>
    <circle class="sh-led is-off" cx="460" cy="124" r="10"/>
    <text class="sh-k sh-mid" x="460" y="158">restarted</text>
    <g class="sh-read" transform="translate(48,280)">
      <rect width="280" height="80" rx="12"/>
      <text class="sh-k" x="16" y="32">THE SWITCH</text>
      <text class="sh-u" x="16" y="58">drops out when the power dips</text>
    </g>`;
  return `
    <rect class="sh-van" x="36" y="70" width="220" height="170" rx="8"/>
    <rect class="sh-door" x="200" y="90" width="16" height="130"/>
    <rect class="sh-box" x="64" y="108" width="120" height="112" rx="4"/>
    <text class="sh-kg sh-mid" x="124" y="162">25</text>
    <text class="sh-u sh-mid" x="124" y="198">kg</text>
    <circle class="sh-head" cx="340" cy="118" r="16"/>
    <path class="sh-body" d="M340 136 v80 M308 158 h64 M340 216 l-22 50 M340 216 l22 50"/>
    <text class="sh-k sh-mid" x="340" y="292">one person</text>
    <g class="sh-read" transform="translate(390,80)">
      <rect width="146" height="120" rx="12"/>
      <text class="sh-k" x="16" y="32">TO MOVE</text>
      <text class="sh-warn" x="16" y="70">van</text>
      <text class="sh-u" x="16" y="98">to the cupboard</text>
    </g>`;
}

function stage(j) {
  return `<svg class="sh-svg" viewBox="0 0 560 400" role="img" aria-label="${esc(j.seen)}">
    <rect class="sh-mat" width="560" height="400"/>
    <text class="sh-cap" x="24" y="26">${esc(j.place)}</text>
    ${scene(j)}
  </svg>`;
}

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
