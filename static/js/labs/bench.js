// The phone pile (16 Dec): the picture is the work. You do a move on the device.
// A wrong move says why it does not fit. Two misses mark the way on. Pure judge/offers/wayOn.
import { hintLadder } from "./hints.js";
import { room, laptop, handset, hwSlab, text, name, shadow, heat, glow, ring, g, bubble } from "./scenekit.js";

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
  swell: { battery: [212, 262, 17], glass: [146, 158] },
  lint: { port: [336, 168, 42], glass: [96, 226] },
  crack: { glass: [345, 102, 19] },
  ads: { app: [273, 91, 18] },
  slots: { ram: [332, 176, 17] },
  byod: { mdm: [279, 170, 26], app: [203, 173, 18] },
  abroad: { cap: [157, 197, 18] },
  headset: { pair: [102, 196, 17] },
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

// An app icon: a rounded tile with a simple mark.
const icon = (x, y, cls, d = "") => `<rect class="bk-app ${cls}" x="${x}" y="${y}" width="24" height="24" rx="6"/>${d ? `<path class="bk-appmark" transform="translate(${x},${y})" d="${d}"/>` : ""}`;
const CAM = "M6 8h12v9h-12zM12 10.5a2 2 0 1 0 .1 0", CHAT = "M6 7h12v8h-7l-3 3v-3h-2z", BOLT = "M13 4l-6 9h5l-1 7 6-9h-5z", MAILM = "M5 7.5h14v10h-14zM5 8l7 5 7-5";

function scene(d) {
  if (d.look === "swell") return laptop(108, 46, 262, `<rect class="bk-bar" width="248" height="16"/><rect class="bk-line" x="12" y="28" width="92" height="7" rx="2"/><rect class="bk-line" x="12" y="42" width="140" height="7" rx="2"/>
    <g transform="translate(180,30)"><rect class="bk-cellbox" width="46" height="24" rx="4"/><rect class="bk-cellbox" x="46" y="7" width="4" height="10" rx="1"/><rect class="bk-cellfill" x="4" y="4" width="11" height="16" rx="1.5"/></g>`, { bulge: 34, deep: 86, lean: 34 });
  if (d.look === "lint") return `${handset(44, 66, 104, 200, `<rect class="bk-line" x="22" y="60" width="46" height="7" rx="2"/>${text("bk-ui dim", 45, 92, "9%", true)}`)}
    <path class="bk-callout" d="M104 262L262 246M112 252L262 90"/><circle class="bk-lens" cx="336" cy="168" r="106"/>
    <svg x="230" y="62" width="212" height="212" viewBox="0 0 212 212"><clipPath id="bk-lens"><circle cx="106" cy="106" r="104"/></clipPath><g clip-path="url(#bk-lens)">
      ${hwSlab(-40, 58, 292, 92, 40, 12)}${[0, 1, 2, 3].map(i => `<circle class="hw-port" cx="${16 + i * 13}" cy="106" r="3.6"/><circle class="hw-port" cx="${158 + i * 13}" cy="106" r="3.6"/>`).join("")}
      <rect class="bk-socket" x="68" y="88" width="76" height="35" rx="17"/><rect class="bk-tongue" x="82" y="102" width="48" height="7" rx="2"/>
      <g class="bk-lint"><path d="M72 112q6-12 14-4t12-3 14 5 13-6 15 3q3 12-9 14h-48q-11 0-11-9z"/><path class="f" d="M76 110q8-9 15 2M96 104q9 12 18 0M118 112q7-10 17-3M84 118q18-7 36 1"/></g></g></svg>
    <g transform="rotate(-24 262 268)"><path class="bk-lead" d="M150 270h70"/>${hwSlab(208, 258, 40, 22, 5, 5)}<rect class="bk-metal" x="248" y="262" width="22" height="14" rx="4"/></g>`;
  if (d.look === "crack") return handset(66, 50, 340, 224, `<rect class="bk-desk" width="326" height="200"/>${[0, 1, 2, 3].map(i => icon(24 + i * 40, 20, "abcd"[i], [CAM, CHAT, MAILM, ""][i])).join("")}
    <circle class="bk-start" cx="86" cy="142" r="30"/>${text("bk-ui big", 86, 147, "Start", true)}<path class="bk-miss" d="M112 124L176 92"/><circle class="bk-tap" cx="190" cy="85" r="13"/><circle class="bk-taphalo" cx="190" cy="85" r="20"/>
    <path class="bk-shard" d="M326 0L262 34 286 66 248 108 270 122 326 60z"/><path class="bk-crack" d="M326 0L262 34 286 66 248 108 262 158M286 66L326 88M262 34L236 10M248 108L206 122M270 122L326 60M306 10L300 44 326 40M262 158L240 200M262 34L300 44 286 66"/>`, { r: 16, edge: 7 });
  if (d.look === "ads") return `${heat(196, 44, 5, 22)}${handset(170, 50, 140, 240, `<rect class="bk-desk" width="126" height="216"/>${icon(12, 16, "a", CAM)}${icon(48, 16, "b", CHAT)}${icon(84, 16, "bad", BOLT)}${icon(12, 52, "c", MAILM)}${icon(48, 52, "d")}
    <rect class="bk-popback" x="14" y="92" width="102" height="98" rx="8"/><rect class="bk-pop" x="8" y="84" width="110" height="104" rx="8"/>${text("bk-ink strong", 63, 108, "SPEED UP", true)}${text("bk-ink", 63, 127, "your phone", true)}<rect class="bk-popbtn" x="22" y="142" width="82" height="30" rx="7"/>${text("bk-ink strong", 63, 162, "Install", true)}`)}${text("bk-tag warn", 326, 96, "Booster")}`;
  if (d.look === "ram") {
    const slot = (x, full) => `<g transform="translate(${x},96)"><rect class="bk-slot" x="0" y="84" width="156" height="15" rx="2"/><path class="bk-latch" d="M-4 24v64M160 24v64"/>${full
      ? `<rect class="bk-pcb" x="6" y="6" width="144" height="82" rx="3"/>${[0, 1, 2, 3].map(i => `<rect class="bk-chip" x="${14 + i * 34}" y="14" width="26" height="30" rx="1.5"/>`).join("")}<rect class="bk-label" x="38" y="50" width="80" height="24" rx="2"/>${text("bk-ink strong", 78, 67, "8 GB", true)}<path class="bk-pins" d="M12 84h56M76 84h68"/>`
      : `<rect class="bk-ghost" x="6" y="6" width="144" height="78" rx="3"/>${text("bk-tag", 78, 50, "empty", true)}<path class="bk-pins off" d="M12 91h56M76 91h68"/>`}</g>`;
    return `${shadow(242, 286, 210, 15)}${hwSlab(36, 60, 400, 214, 14, 12)}<rect class="bk-board" x="50" y="74" width="372" height="186" rx="6"/>
      <path class="bk-trace" d="M66 224h80l14 12h110l12-12h124M66 236h70l14 12h130"/>${slot(64, true)}${slot(254, false)}
      ${[[56, 80], [416, 80], [56, 254], [416, 254]].map(([x, y]) => `<circle class="bk-screw" cx="${x}" cy="${y}" r="3.6"/>`).join("")}<rect class="bk-chip" x="300" y="222" width="92" height="28" rx="2"/>${text("bk-tag small", 144, 90, "SODIMM slots", true)}`;
  }
  if (d.look === "byod") return `${handset(156, 42, 168, 246, `<rect class="bk-half mine" width="77" height="222"/><rect class="bk-half work" x="77" width="77" height="222"/>
    ${[["a", 10, 22], ["b", 42, 22], ["c", 10, 54], ["d", 42, 54]].map(([c, x, y]) => `<g transform="translate(${x},${y})"><rect class="bk-photo ${c}" width="27" height="27" rx="3"/><path class="bk-hill" d="M0 27v-7l8-8 7 8 5-5 7 7v5z"/><circle class="bk-sun" cx="20" cy="7" r="2.6"/></g>`).join("")}${icon(24, 100, "b", CHAT)}
    <g transform="translate(90,30)"><rect class="bk-envelope" width="52" height="36" rx="4"/><path class="bk-flap" d="M0 3l26 19L52 3"/></g><g transform="translate(116,100)"><path class="bk-shackle" d="M-9 0v-9a9 9 0 0 1 18 0v9"/><rect class="bk-padlock" x="-14" y="0" width="28" height="22" rx="4"/><circle class="hw-port" cx="0" cy="10" r="3"/></g>
    <path class="bk-divide" d="M77 0v222"/>`)}${text("bk-name", 82, 122, "Personal", true)}${text("bk-name", 400, 122, "Company", true)}${text("bk-sub", 82, 140, "theirs", true)}${text("bk-sub", 400, 140, "locked, ours", true)}`;
  if (d.look === "cap") return `${handset(62, 46, 132, 242, `<rect class="bk-map" width="118" height="218"/><path class="bk-road" d="M-4 60L60 78 122 40M60 78L50 150 122 172M50 150L-4 176M88 60L104 226"/><path class="bk-route" d="M50 150L60 78 88 62"/>
    <rect class="bk-blank" x="59" y="109" width="59" height="109"/><rect class="bk-blank" y="164" width="59" height="54"/><path class="bk-tile" d="M59 109h59M59 164h59M0 164h59M59 109v109"/><circle class="bk-pin" cx="88" cy="60" r="6"/><circle class="bk-me" cx="50" cy="150" r="6"/><g class="bk-spin"><circle cx="88" cy="138" r="11"/><path d="M88 127a11 11 0 0 1 11 11"/></g>`)}
    ${bubble(222, 84, 224, ["100% of your 10 GB", "allowance is used.", "Speed is reduced."], { size: 20 })}${text("bk-sub", 334, 188, "Text from the carrier", true)}`;
  // The headset: a padded band, two cups in 3/4 view with cushions, a boom mic, and the light on the near cup.
  return `${shadow(170, 270, 128, 12)}<path class="bk-band under" d="M96 170C88 60 244 44 254 160"/><path class="bk-band" d="M96 170C88 60 244 44 254 160"/><path class="bk-bandpad" d="M122 98C146 66 204 62 228 92"/>
    <g><ellipse class="hw-body hw-side" cx="258" cy="206" rx="34" ry="46"/><ellipse class="bk-cushion" cx="244" cy="206" rx="27" ry="42"/><ellipse class="hw-port" cx="240" cy="206" rx="14" ry="26"/></g>
    <g><ellipse class="bk-cushion" cx="118" cy="208" rx="32" ry="48"/><ellipse class="hw-body hw-side" cx="106" cy="208" rx="36" ry="48"/><ellipse class="hw-body" cx="98" cy="208" rx="34" ry="46"/><ellipse class="bk-cupring" cx="96" cy="208" rx="22" ry="31"/></g>
    <path class="bk-boom" d="M92 250C100 288 146 286 168 268"/><ellipse class="bk-mic" cx="174" cy="264" rx="11" ry="7" transform="rotate(-28 174 264)"/>${glow("steady", 102, 196, 9)}
    ${g(318, 86, `<rect class="bk-sheetshade" x="5" y="7" width="132" height="152" rx="3"/><rect class="bk-paper" width="132" height="152" rx="3"/><path class="bk-fold" d="M66 0v152"/>${text("bk-ink strong", 66, 26, "Pairing mode", true)}<circle class="bk-flash" cx="42" cy="64" r="13"/><circle class="bk-flash red" cx="90" cy="64" r="13"/>${text("bk-ink", 66, 104, "flashes blue", true)}${text("bk-ink", 66, 122, "and red", true)}`, 1, "", 3)}${name(384, 268, "The manual")}`;
}

export function stage(d, aim, last) {
  const rings = offers(d).map(id => { const dot = (DOT[d.id] || {})[id]; return dot ? ring(dot[0], dot[1], "move", id, mark(d, id, aim, last), dot[2]) : ""; }).join("");
  return room("bn-svg", d.seen, d.device, scene(d) + rings);
}
const mark = (d, id, aim, last) => [aim === id ? "aim" : "", last && last.device === d.id && last.id === id ? (last.right ? "ok" : "bad") : ""].filter(Boolean).join(" ");

const moves = (d, aim, last) => `<div class="bn-moves">${offers(d).map(id => {
  const move = MOVES.find(m => m.id === id);
  return `<button type="button" class="kt-move ${mark(d, id, aim, last)}" data-move="${move.id}">${esc(move.name)}</button>`;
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
