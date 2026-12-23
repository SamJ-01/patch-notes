// The phone pile (16 Dec): the picture is the work. You do a move on the device.
// A wrong move says why it does not fit. Two misses mark the way on. Pure judge/offers/wayOn.
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const MOVES = [
  { id: "battery", name: "Power it off" },
  { id: "port", name: "Pick the lint out" },
  { id: "glass", name: "Fit a new glass" },
  { id: "app", name: "Remove Booster" },
  { id: "ram", name: "Fill the empty slot" },
  { id: "mdm", name: "Enrol the company half" },
  { id: "cap", name: "Wait out the allowance" },
  { id: "pair", name: "Hold until it flashes" },
];

const SHOW = {
  swell: ["battery", "port", "glass", "ram"],
  lint: ["port", "battery", "glass", "app"],
  crack: ["glass", "app", "port", "ram"],
  ads: ["app", "cap", "ram", "battery"],
  slots: ["ram", "battery", "app", "cap"],
  byod: ["mdm", "app", "cap", "ram"],
  abroad: ["cap", "app", "pair", "mdm"],
  headset: ["pair", "battery", "cap", "port"],
};

// A ring only where that part is actually on this picture.
const DOT = {
  swell: { battery: [198, 330], glass: [198, 124] },
  lint: { port: [252, 329], glass: [252, 170] },
  crack: { glass: [448, 150] },
  ads: { app: [286, 114] },
  slots: { ram: [400, 132] },
  byod: { mdm: [324, 155], app: [270, 274] },
  abroad: { cap: [290, 156] },
  headset: { pair: [120, 190] },
};

const GENERIC = {
  battery: "A battery fault is a short runtime or a cell that has swollen. That is not what this shows.",
  port: "A blocked port only fails while a cable is plugged in. This is not a charging fault.",
  glass: "A damaged digitiser puts touches in the wrong place. Touches are not the problem here.",
  app: "Malware shows up as new software and strange behaviour. Nothing new was installed.",
  ram: "Running out of memory shows up as the machine using nearly all of its RAM. This is not that.",
  mdm: "MDM is for company data on a phone the company does not own. This is not a policy question.",
  cap: "A used-up data allowance slows the connection. Nothing here says the allowance is gone.",
  pair: "Bluetooth pairing is about a headset light and a search. This is not a headset.",
};

export function judge(device, moveId) {
  if (!device || !MOVES.some(m => m.id === moveId)) return null;
  const right = moveId === device.move;
  const move = MOVES.find(m => m.id === moveId);
  const text = right ? device.fix : (device.miss?.[moveId] || GENERIC[moveId]);
  return { id: moveId, right, title: right ? device.fixTitle : move.name, text };
}

export function offers(device) {
  const ids = (SHOW[device?.id] || []).filter(id => MOVES.some(m => m.id === id));
  const nudge = (device?.ref || "").length;
  return [...ids].sort((a, b) => ((a.charCodeAt(0) + nudge) % 17) - ((b.charCodeAt(0) + nudge) % 17) || a.localeCompare(b));
}

export function wayOn(misses) {
  return misses >= 2;
}

export function progress(devices, solved) {
  const ids = (devices || []).map(d => d.id);
  const done = ids.filter(id => (solved || []).includes(id));
  return { done: done.length, total: ids.length, finished: ids.length > 0 && done.length === ids.length, next: ids.find(id => !(solved || []).includes(id)) || null };
}

const keys = (x, y, cols, rows) => {
  let s = "";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += `<rect class="bn-key" x="${x + c * 16}" y="${y + r * 12}" width="13" height="8" rx="1.5"/>`;
  return s;
};

function scene(d) {
  if (d.look === "swell") return `
    <rect class="bn-chassis" x="48" y="48" width="300" height="156" rx="12"/>
    <rect class="bn-screen" x="64" y="62" width="268" height="124" rx="4"/>
    <rect class="bn-window" x="78" y="76" width="110" height="8" rx="2"/>
    <rect class="bn-hinge" x="130" y="204" width="140" height="8" rx="2"/>
    <rect class="bn-chassis" x="40" y="212" width="316" height="64" rx="6"/>
    ${keys(58, 224, 14, 3)}
    <path class="bn-bow" d="M40 276 C120 236 250 228 356 276 L356 348 Q198 372 40 348 Z"/>
    <ellipse class="bn-pad" cx="198" cy="312" rx="46" ry="20"/>
    <g class="bn-read" transform="translate(390,64)">
      <rect width="142" height="108" rx="12"/>
      <text class="bn-k" x="16" y="28">FULL CHARGE</text>
      <text class="bn-n" x="16" y="68">21</text>
      <text class="bn-u" x="70" y="68">of 54 Wh</text>
      <rect class="bn-track" x="16" y="82" width="110" height="10" rx="5"/>
      <rect class="bn-fill is-warn" x="16" y="82" width="43" height="10" rx="5"/>
    </g>`;
  if (d.look === "lint") return `
    <rect class="bn-chassis bn-phone" x="168" y="36" width="168" height="312" rx="24"/>
    <rect class="bn-screen" x="182" y="56" width="140" height="248" rx="6"/>
    <rect class="bn-port" x="230" y="322" width="44" height="14" rx="3"/>
    <g class="bn-lint">
      <circle cx="242" cy="328" r="3"/><circle cx="252" cy="331" r="2.4"/><circle cx="262" cy="327" r="2.8"/>
      <circle cx="248" cy="334" r="2"/><circle cx="258" cy="333" r="2.2"/>
    </g>
    <path class="bn-cable" d="M118 372 L214 336"/>
    <rect class="bn-plug" x="196" y="322" width="22" height="16" rx="3" transform="rotate(-28 207 330)"/>
    <circle class="bn-glassring" cx="252" cy="329" r="36"/>`;
  if (d.look === "crack") return `
    <rect class="bn-chassis" x="36" y="48" width="488" height="300" rx="18"/>
    <rect class="bn-screen" x="52" y="64" width="456" height="268" rx="8"/>
    <path class="bn-crack" d="M508 72 L430 140 L468 190 L392 248"/>
    <path class="bn-crack" d="M508 72 L470 160"/>
    <circle class="bn-btn" cx="170" cy="250" r="36"/>
    <text class="bn-btnlabel" x="170" y="256">Start</text>
    <path class="bn-miss" d="M202 228 L270 172"/>
    <circle class="bn-tap" cx="288" cy="156" r="16"/>
    <text class="bn-taplabel" x="288" y="122">tap landed here</text>`;
  if (d.look === "ads") return `
    <rect class="bn-chassis bn-phone" x="150" y="28" width="200" height="340" rx="26"/>
    <rect class="bn-screen" x="164" y="48" width="172" height="292" rx="8"/>
    <g class="bn-heat"><path d="M178 70 q8 -10 16 0 q8 10 16 0"/><path d="M214 70 q8 -10 16 0 q8 10 16 0"/><path d="M250 70 q8 -10 16 0"/></g>
    <g class="bn-apps">
      <rect x="176" y="96" width="36" height="36" rx="8"/><rect x="222" y="96" width="36" height="36" rx="8"/>
      <rect class="is-bad" x="268" y="96" width="36" height="36" rx="8"/>
      <text class="bn-app" x="286" y="148">Booster</text>
    </g>
    <g class="bn-popup">
      <rect x="184" y="168" width="148" height="120" rx="10"/>
      <text class="bn-pop" x="258" y="198">SPEED UP</text>
      <text class="bn-pop2" x="258" y="220">your phone</text>
      <rect x="214" y="240" width="88" height="28" rx="8"/>
      <text class="bn-pop3" x="258" y="259">Install</text>
    </g>`;
  if (d.look === "ram") return `
    <rect class="bn-underside" x="36" y="48" width="488" height="220" rx="14"/>
    <text class="bn-k" x="56" y="80">SODIMM SLOTS</text>
    <rect class="bn-slot is-full" x="56" y="100" width="200" height="64" rx="6"/>
    <text class="bn-slotlabel" x="156" y="138">8 GB</text>
    <rect class="bn-slot" x="300" y="100" width="200" height="64" rx="6"/>
    <text class="bn-slotempty" x="400" y="138">empty</text>
    <text class="bn-k" x="56" y="300">MEMORY IN USE</text>
    <rect class="bn-track bn-wide" x="56" y="314" width="400" height="16" rx="8"/>
    <rect class="bn-fill is-warn" x="56" y="314" width="368" height="16" rx="8"/>
    <text class="bn-pct" x="470" y="328">92%</text>`;
  if (d.look === "byod") return `
    <rect class="bn-chassis bn-phone" x="150" y="24" width="240" height="348" rx="26"/>
    <rect class="bn-screen" x="164" y="44" width="212" height="308" rx="8"/>
    <line class="bn-split" x1="270" y1="64" x2="270" y2="228"/>
    <text class="bn-side" x="217" y="84">Personal</text>
    <rect class="bn-photo a" x="184" y="100" width="28" height="28" rx="4"/>
    <rect class="bn-photo b" x="218" y="100" width="28" height="28" rx="4"/>
    <rect class="bn-photo c" x="184" y="134" width="28" height="28" rx="4"/>
    <text class="bn-side" x="323" y="84">Company</text>
    <rect class="bn-mail" x="292" y="104" width="64" height="44" rx="6"/>
    <path class="bn-lock" d="M312 164 h24 v22 h-24 z"/>
    <path class="bn-lockshackle" d="M316 164 v-8 a8 8 0 0 1 16 0 v8"/>
    <rect class="bn-policybar" x="178" y="248" width="184" height="58" rx="8"/>
    <text class="bn-policy" x="270" y="272">Wipe company data</text>
    <text class="bn-policy2" x="270" y="292">if this phone is lost</text>`;
  if (d.look === "cap") return `
    <rect class="bn-chassis bn-phone" x="48" y="48" width="160" height="280" rx="22"/>
    <rect class="bn-screen dim" x="62" y="66" width="132" height="236" rx="6"/>
    <path class="bn-road" d="M80 120 H160 M90 160 H170 M76 210 H150"/>
    <g class="bn-read" transform="translate(240,64)">
      <rect width="280" height="200" rx="14"/>
      <text class="bn-k" x="20" y="32">CARRIER TEXT</text>
      <text class="bn-n" x="20" y="92">100%</text>
      <text class="bn-u" x="20" y="122">of the 10 GB allowance</text>
      <text class="bn-k" x="20" y="156">SPEED NOW</text>
      <rect class="bn-track" x="20" y="168" width="160" height="12" rx="6"/>
      <rect class="bn-fill is-warn" x="20" y="168" width="22" height="12" rx="6"/>
    </g>`;
  return `
    <path class="bn-band" d="M120 150 Q200 40 280 150"/>
    <circle class="bn-cup" cx="120" cy="190" r="54"/>
    <circle class="bn-cup" cx="280" cy="190" r="54"/>
    <circle class="bn-led is-steady" cx="120" cy="190" r="10"/>
    <g class="bn-read" transform="translate(360,80)">
      <rect width="170" height="150" rx="12"/>
      <text class="bn-k" x="16" y="28">THE MANUAL</text>
      <text class="bn-u" x="16" y="58">Pairing mode</text>
      <circle class="bn-led is-flash" cx="36" cy="96" r="10"/>
      <circle class="bn-led is-flash red" cx="68" cy="96" r="10"/>
      <text class="bn-u" x="88" y="101">flashes</text>
      <text class="bn-steady" x="16" y="132">This light is steady</text>
    </g>`;
}


function stage(d, aim, last) {
  // 22 Dec: moves are HTML buttons under the picture (readable on a phone); rings on the picture stay pressable.
  const rings = offers(d).map(id => {
    const dot = (DOT[d.look] || {})[id]; if (!dot) return "";
    const cls = [aim === id ? "aim" : "", last && last.device === d.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");
    return `<g class="bn-act ${cls}" data-move="${id}"><circle class="bn-hit" cx="${dot[0]}" cy="${dot[1]}" r="16"/></g>`;
  }).join("");
  return `<svg class="bn-svg" viewBox="0 0 560 400" role="img" aria-label="${esc(d.seen)}">
    <rect class="bn-mat" width="560" height="400" rx="12"/>
    <text class="bn-cap" x="24" y="26">${esc(d.device)}</text>
    ${scene(d)}
    ${rings}
  </svg>`;
}

const moves = (d, aim, last) => `<div class="bn-moves">${offers(d).map(id => {
  const move = MOVES.find(m => m.id === id);
  const cls = [aim === id ? "aim" : "", last && last.device === d.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");
  return `<button type="button" class="kt-move ${cls}" data-move="${move.id}">${esc(move.name)}</button>`;
}).join("")}</div>`;

function facts(d) {
  return `<div class="bn-status" aria-label="What you can measure">
    <p class="eyebrow">${esc(d.ref)}</p>
    ${d.facts.map(f => `<div class="bn-fact ${f.warn ? "is-warn" : ""}"><span>${esc(f.name)}</span><b>${esc(f.value)}</b></div>`).join("")}
  </div>`;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const devices = lab.devices || [];
  const closed = new Set(solved.filter(id => devices.some(d => d.id === id)));
  const wrongs = {};
  let current = devices.find(d => !closed.has(d.id))?.id || devices[0]?.id;
  let last = null;
  let aim = null;
  const ladder = hintLadder(root, () => { panel(); }, id => { aim = devices.find(d => d.id === id)?.move || null; panel(); });

  root.innerHTML = `<div class="bn-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <div class="bn-tabs" role="tablist" aria-label="Devices"></div>
    <section class="panel bn-grid" aria-labelledby="bn-h">
      <div><h2 id="bn-h" class="sr-only">The device</h2><div id="bn-stage"></div><div id="bn-said"></div></div>
      <div class="bn-side"><div id="bn-status"></div>
        <p class="muted bn-ask">Do it on the device.</p>
        <div id="bn-hint"></div>
        <div id="bn-result" aria-live="polite"></div>
      </div>
    </section>
  </div>`;

  const device = () => devices.find(d => d.id === current);
  const tabs = () => {
    root.querySelector(".bn-tabs").innerHTML = devices.map(d => {
      const on = d.id === current, ok = closed.has(d.id);
      return `<button type="button" class="bn-tab ${on ? "on" : ""} ${ok ? "ok" : ""}" role="tab" aria-selected="${on}" data-device="${esc(d.id)}">${ok ? '<span aria-hidden="true">✓ </span>' : ""}${esc(d.ref)}</button>`;
    }).join("");
  };
  const panel = () => {
    const d = device(); if (!d) return;
    const guided = aim || (wayOn(wrongs[d.id] || 0) ? d.move : null);
    tabs();
    root.querySelector("#bn-stage").innerHTML = stage(d, guided, last) + moves(d, guided, last);
    root.querySelector("#bn-said").innerHTML = `<p class="bn-said"><b>${esc(d.ref)}</b> ${esc(d.said)}</p>`;
    root.querySelector("#bn-status").innerHTML = facts(d);
    root.querySelector("#bn-hint").innerHTML = closed.has(d.id) ? "" : ladder(d) + (wayOn(wrongs[d.id] || 0) ? `<p class="bn-way"><b>The way on.</b> ${esc(d.hints[2])}</p>` : "");
    const box = root.querySelector("#bn-result");
    if (closed.has(d.id) && !(last && last.device === d.id)) box.innerHTML = `<div class="pcf-card"><h3>Already sorted</h3><p>${esc(d.fix)}</p></div>`;
    else if (last && last.device === d.id) box.innerHTML = `<div class="pcf-card ${last.right ? "" : "fault"}"><span class="eyebrow">${esc(last.right ? "That's the move" : "Not this")}</span><h3>${esc(last.title)}</h3><p>${esc(last.text)}</p></div>`;
    else box.innerHTML = `<p class="muted">Pick a move under the picture.</p>`;
    if (progress(devices, [...closed]).finished) box.insertAdjacentHTML("beforeend", `<div class="pcf-card bn-learnt"><h3>What you can now read</h3><p>${esc(lab.learnt || "")}</p><p>${esc(lab.sits || "")}</p></div>`);
  };
  const choose = moveId => {
    const d = device(); const r = judge(d, moveId); if (!r) return;
    last = { ...r, device: d.id }; aim = null;
    if (r.right && !closed.has(d.id)) {
      closed.add(d.id); onPart(d.id);
      if (progress(devices, [...closed]).finished) onComplete();
    } else if (!r.right) wrongs[d.id] = (wrongs[d.id] || 0) + 1;
    panel();
  };
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-device]");
    if (tab && root.contains(tab)) { current = tab.dataset.device; last = null; aim = null; panel(); return; }
    const b = e.target.closest("[data-move]");
    if (!b || !root.contains(b)) return;
    choose(b.dataset.move);
  });
  root.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const b = e.target.closest("[data-move]");
    if (!b || !root.contains(b)) return;
    e.preventDefault();
    choose(b.dataset.move);
  });
  panel();
}
