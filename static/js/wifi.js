// "Plan the Wi-Fi" (8 Dec): the wireless lesson's Explore view. A small office (Pellow & Finch's depot office,
// fictional), three access points you can drag, and for each a band, channel and power. Every change redraws who
// covers each desk, which radios share or overlap a channel there, whether the signal reaches the car park, and the
// 2.4 GHz band itself, where overlapping channels are visible as overlapping humps. Four goals; a wrong setting says
// why. The rules (hears, spotStatus, evaluate) are pure and tested in tests/wifi.test.mjs; mount() only draws them.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Metres. The building is 30 x 16; the café is next door on the left, the car park on the right.
export const PLAN = {
  w: 30, h: 16,
  spots: [
    { id: "reception", label: "Reception", x: 4, y: 12.5 },
    { id: "meeting", label: "Meeting room", x: 6, y: 3.5 },
    { id: "finance", label: "Finance desk", x: 14, y: 3.5 },
    { id: "kitchen", label: "Kitchen", x: 15, y: 13 },
    { id: "office", label: "Warehouse office", x: 24, y: 4.5 },
    { id: "despatch", label: "Despatch desk", x: 26, y: 12.5 },
  ],
  outside: { id: "carpark", label: "Car park", x: 34, y: 8 },
  // The café's own router: not yours to change, but your desks near that wall can hear it.
  neighbour: { id: "cafe", name: "Café next door", x: -3.5, y: 8, band: "2.4", channel: 11, power: "high", r: 12.5 },
};
// Simplified ranges through an office (metres). 2.4 GHz reaches further than 5 GHz at the same power.
export const RANGE = { "2.4": { low: 7, medium: 11, high: 16 }, "5": { low: 5, medium: 8, high: 11 } };
export const CHANNELS = { "2.4": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], "5": [36, 40, 44, 48] };
export const POWERS = ["low", "medium", "high"];
export const SECURITY = {
  open: { label: "Open", grade: "bad", text: "Nothing is encrypted. Anyone in range can join, and read anything not protected by HTTPS." },
  wep: { label: "WEP", grade: "bad", text: "Broken since 2001: free tools recover the key in minutes. Never use it." },
  wpa2p: { label: "WPA2-Personal", grade: "warn", text: "Encrypted, but everyone shares one password. A captured handshake can be guessed offline, and leavers still know it." },
  wpa3p: { label: "WPA3-Personal", grade: "ok", text: "SAE stops offline guessing. It is still one shared password, so change it when someone leaves." },
  ent: { label: "Enterprise (802.1X)", grade: "best", text: "Every person signs in with their own account, checked by a RADIUS server. A leaver's account is simply switched off." },
};
const COLOURS = ["seg0", "seg1", "seg2"];

// The office as the last supplier left it: every access point on channel 6 at full power, and one shared password.
export function start() {
  return {
    aps: [
      { id: "AP-1", x: 5, y: 8, band: "2.4", channel: 6, power: "high" },
      { id: "AP-2", x: 15, y: 8, band: "2.4", channel: 6, power: "high" },
      { id: "AP-3", x: 25, y: 8, band: "2.4", channel: 6, power: "high" },
    ],
    security: "wpa2p",
  };
}
// One good answer (there are others): 1, 6 and 11, the one by the car park turned down, and Enterprise sign-in.
export function goodPlan() {
  const s = start();
  [[1, "medium"], [6, "medium"], [11, "low"]].forEach(([c, p], i) => Object.assign(s.aps[i], { channel: c, power: p }));
  s.security = "ent";
  return s;
}

export const radius = ap => ap.r ?? RANGE[ap.band]?.[ap.power] ?? 0;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// 2.4 GHz channels are 5 MHz apart but a signal is about 22 MHz wide, so channels fewer than 5 apart overlap.
// 5 GHz channels in this model are 20 MHz wide and 20 MHz apart, so they only clash when equal.
export function clash(a, b) {
  if (a.band !== b.band) return null;
  if (a.channel === b.channel) return "same";
  return a.band === "2.4" && Math.abs(a.channel - b.channel) < 5 ? "overlap" : null;
}
// Which radios (yours, then the café's) reach a point.
export function hears(state, pt) {
  return [...state.aps, PLAN.neighbour].filter(ap => dist(ap, pt) <= radius(ap));
}
// A desk is "good" (one clean radio), "busy" (another radio on the same channel: they take turns), "noisy" (an
// overlapping channel: they garble each other, which is worse) or "none" (no access point of yours reaches it).
export function spotStatus(state, spot) {
  const heard = hears(state, spot), ours = heard.filter(ap => ap !== PLAN.neighbour);
  if (!ours.length) return { state: "none", serving: null, clashes: [] };
  const serving = ours.reduce((a, b) => (dist(b, spot) < dist(a, spot) ? b : a));
  const clashes = heard.filter(ap => ap !== serving).map(ap => ({ ap, kind: clash(serving, ap) })).filter(c => c.kind);
  const state_ = clashes.some(c => c.kind === "overlap") ? "noisy" : clashes.length ? "busy" : "good";
  return { state: state_, serving, clashes };
}
const nameOf = ap => (ap.name || ap.id);
const chan = ap => `${ap.band} GHz channel ${ap.channel}`;
export function explain(state, spot) {
  const s = spotStatus(state, spot);
  if (s.state === "none") return "No access point of yours reaches here.";
  const by = `${nameOf(s.serving)} serves it on ${chan(s.serving)}.`;
  if (s.state === "good") return `${by} Nothing else here shares or overlaps that channel.`;
  const same = s.clashes.filter(c => c.kind === "same").map(c => nameOf(c.ap)), over = s.clashes.filter(c => c.kind === "overlap").map(c => `${nameOf(c.ap)} (channel ${c.ap.channel})`);
  const parts = [];
  if (over.length) parts.push(`${over.join(" and ")} overlap${over.length > 1 ? "" : "s"} it: overlapping channels garble each other, which is worse than sharing.`);
  if (same.length) parts.push(`${same.join(" and ")} use${same.length > 1 ? "" : "s"} the same channel: radios on one channel take turns, so everyone gets less airtime.`);
  return `${by} ${parts.join(" ")}`;
}

export const GOALS = [
  { id: "covered", label: "Every desk gets a signal", hint: "Move an access point closer to the dark desk, or turn its power up. 5 GHz reaches less far than 2.4 GHz." },
  { id: "clean", label: "No desk hears two radios on the same or overlapping channels", hint: "On 2.4 GHz only channels 1, 6 and 11 stay clear of each other. Watch the café on 11, or move a radio to 5 GHz." },
  { id: "contained", label: "The signal stays out of the car park", hint: "Turn down the access point nearest the car park, or move it away from that wall." },
  { id: "secure", label: "Staff Wi-Fi resists password guessing", hint: "WPA3 stops offline guessing; Enterprise mode gives everyone their own login." },
];
export function evaluate(state) {
  const spots = PLAN.spots.map(sp => ({ ...sp, ...spotStatus(state, sp) }));
  const leaks = state.aps.filter(ap => dist(ap, PLAN.outside) <= radius(ap));
  const sec = SECURITY[state.security] || SECURITY.open;
  const goals = {
    covered: spots.every(s => s.state !== "none"),
    clean: spots.every(s => s.state === "good" || s.state === "none"),
    contained: leaks.length === 0,
    secure: sec.grade === "ok" || sec.grade === "best",
  };
  return { spots, leaks, goals, met: GOALS.filter(g => goals[g.id]).length, done: GOALS.every(g => goals[g.id]) };
}
// What someone in the car park could do, given the signal and the lock on it.
export function outside(state) {
  const { leaks } = evaluate(state), sec = SECURITY[state.security] || SECURITY.open;
  if (!leaks.length) return { grade: "good", text: "Out in the car park your Wi-Fi is too faint to use. Staying inside the walls is a control too." };
  const who = leaks.map(nameOf).join(" and ");
  if (sec.grade === "bad") return { grade: "bad", text: `${who} reach${leaks.length > 1 ? "" : "es"} the car park, and with ${sec.label} anyone parked there can get in.` };
  return { grade: "warn", text: `${who} reach${leaks.length > 1 ? "" : "es"} the car park. ${sec.label} keeps them out for now, but they can sit there and try.` };
}
// Keep an access point inside the building, on a valid band, channel and power.
export function place(ap, x, y) {
  ap.x = Math.round(Math.min(PLAN.w - 0.5, Math.max(0.5, x)) * 2) / 2;
  ap.y = Math.round(Math.min(PLAN.h - 0.5, Math.max(0.5, y)) * 2) / 2;
  return ap;
}
export function setBand(ap, band) {
  if (!CHANNELS[band]) return ap;
  ap.band = band;
  if (!CHANNELS[band].includes(ap.channel)) ap.channel = CHANNELS[band][0];
  return ap;
}

// Drawing. The SVG works in metres x 20; the plan runs from x -9 (café) to 39 (car park). On narrow screens it is
// drawn upright (tall: café at the top, car park at the bottom), so it stays big enough to read and drag on a phone.
const S = 20, X0 = -9, Y0 = -1.5, LEN = 48, DEP = 19;
export function view(tall) {
  const P = (x, y) => (tall ? [(y - Y0) * S, (x - X0) * S] : [(x - X0) * S, (y - Y0) * S]).map(v => +v.toFixed(1));
  const toM = (X, Y) => (tall ? { x: Y / S + X0, y: X / S + Y0 } : { x: X / S + X0, y: Y / S + Y0 });
  return { P, toM, W: (tall ? DEP : LEN) * S, H: (tall ? LEN : DEP) * S, tall };
}
function planSvg(state, ev, sel, v) {
  const { P } = v, at = (x, y) => P(x, y).join(" ");
  const rect = (x, y, w, h, attrs) => { const [X1, Y1] = P(x, y), [X2, Y2] = P(x + w, y + h);
    return `<rect ${attrs} x="${Math.min(X1, X2)}" y="${Math.min(Y1, Y2)}" width="${Math.abs(X2 - X1)}" height="${Math.abs(Y2 - Y1)}" rx="6"/>`; };
  const label = (x, y, t) => { const [X, Y] = P(x, y); return `<text class="wf-zone" x="${X}" y="${Y}" text-anchor="middle">${t}</text>`; };
  const circle = (x, y, r, attrs) => { const [X, Y] = P(x, y); return `<circle ${attrs} cx="${X}" cy="${Y}" r="${(r * S).toFixed(1)}"/>`; };
  const n = PLAN.neighbour, leak = ev.leaks.length;
  const circles = state.aps.map((ap, i) => circle(ap.x, ap.y, radius(ap), `class="wf-cover ${COLOURS[i]}${ap.id === sel ? " on" : ""}" data-bleed`)).join("");
  const spot = (x, y, cls, txt, extra = "") => { const [X, Y] = P(x, y); return `<g class="wf-spot ${cls}"${extra}><circle cx="${X}" cy="${Y}" r="13"/><text x="${X}" y="${Y}" dy="0.35em" text-anchor="middle">${txt}</text></g>`; };
  const spots = ev.spots.map((s, k) => spot(s.x, s.y, s.state, k + 1, ` data-spot="${s.id}"`)).join("");
  const box = `<rect x="-15" y="-9" width="30" height="18" rx="4"/>`;
  const aps = state.aps.map((ap, i) => `<g class="wf-ap ${COLOURS[i]}${ap.id === sel ? " on" : ""}" data-ap="${ap.id}" tabindex="0" role="button"
      aria-label="${esc(ap.id)}, ${esc(chan(ap))}, ${esc(ap.power)} power. Arrow keys move it." transform="translate(${at(ap.x, ap.y)})">
      <circle class="wf-ap-hit" r="24"/>${box}<path d="M-7 -13a10 10 0 0 1 14 0M-4 -16.5a14 14 0 0 1 8 0" class="wf-waves"/>
      <text y="30" text-anchor="middle">${esc(ap.id)} · ${ap.channel}</text></g>`).join("");
  const walls = [[10, 0, 10, 7], [0, 7, 10, 7], [20, 0, 20, 7], [20, 10, 20, 16], [10, 10, 20, 10]]
    .map(([a, b, c, d]) => `M${at(a, b)}L${at(c, d)}`).join("");
  return `<svg class="wf-svg${v.tall ? " tall" : ""}" viewBox="0 0 ${v.W} ${v.H}" role="group" aria-label="Office floor plan with three access points, six desks, the café next door and the car park">
    ${rect(-8.5, 2, 7, 12, `class="wf-cafe"`)}${v.tall ? label(-5, 8, "Café next door") : label(-5, 3.2, "Café next door")}
    ${rect(31, 1, 7.5, 14, `class="wf-park${leak ? " leak" : ""}"`)}${v.tall ? label(37.6, 8, "Car park") : label(34.75, 2.4, "Car park")}
    ${rect(0, 0, PLAN.w, PLAN.h, `class="wf-bldg"`)}<path class="wf-wall" d="${walls}"/>
    <g>${circle(n.x, n.y, n.r, `class="wf-cover cafe" data-bleed`)}${circles}</g>
    <g class="wf-ap cafe" transform="translate(${at(n.x, n.y)})" aria-hidden="true">${box}<text y="30" text-anchor="middle">Café · ${n.channel}</text></g>
    ${spot(PLAN.outside.x, PLAN.outside.y, `outside${leak ? " leak" : ""}`, leak ? "!" : "P")}
    ${spots}${aps}</svg>`;
}

// The 2.4 GHz band, channels 1 to 13: each radio is a hump about 22 MHz (4.4 channels) wide, so humps that cross overlap.
function bandSvg(state, narrow) {
  const W = narrow ? 420 : 920, H = 140, L = 40, R = 20, x = c => L + ((c - 1) / 12) * (W - L - R), half = (4.4 / 2 / 12) * (W - L - R), base = 112;
  const radios = [...state.aps.map((ap, i) => ({ ap, cls: COLOURS[i] })), { ap: PLAN.neighbour, cls: "cafe" }].filter(r => r.ap.band === "2.4");
  // Radios on the same channel draw the same hump, so they share one label ("AP-1, AP-2").
  const byChan = {}; radios.forEach(r => (byChan[r.ap.channel] ||= []).push(r.ap.id === "cafe" ? "Café" : r.ap.id));
  const hump = ({ ap, cls }, k) => { const c = x(ap.channel), h = 66 - k * 5;
    return `<path class="wf-hump ${cls}" d="M${(c - half).toFixed(1)} ${base}C${(c - half / 2).toFixed(1)} ${base - h} ${(c + half / 2).toFixed(1)} ${base - h} ${(c + half).toFixed(1)} ${base}Z"/>`; };
  const labels = Object.entries(byChan).map(([ch, names]) => `<text class="wf-hump-l" x="${x(Number(ch)).toFixed(1)}" y="${base - 72}" text-anchor="middle">${esc(names.join(", "))}</text>`).join("");
  const ticks = CHANNELS["2.4"].map(c => `<line x1="${x(c)}" x2="${x(c)}" y1="${base}" y2="${base + 6}"/><text x="${x(c)}" y="${base + 22}" text-anchor="middle" class="${[1, 6, 11].includes(c) ? "key" : ""}">${c}</text>`).join("");
  return `<svg class="wf-band" viewBox="0 0 ${W} ${H}" role="img" aria-label="The 2.4 GHz band: ${radios.map(r => `${nameOf(r.ap)} on channel ${r.ap.channel}`).join(", ") || "no radios"}">
    <text class="wf-band-t" x="${L - 10}" y="14">${narrow ? "2.4 GHz band" : "2.4 GHz band: each radio is a hump about four channels wide"}</text>${radios.map(hump).join("")}
    <line class="wf-axis" x1="${L - 10}" x2="${W - R + 10}" y1="${base}" y2="${base}"/>${ticks}${labels}</svg>`;
}

export function mount(el, { head = true } = {}) {
  let state = start(), sel = "AP-1", spotSel = null, shown = false, praised = false, v = view(false);
  el.innerHTML = `<figure class="xpl wf">
    ${head ? `<div class="xpl-head"><div class="eyebrow">Explore</div><b>Plan the Wi-Fi</b></div>` : ""}
    <p class="wf-brief">Pellow &amp; Finch's office has three access points, all left on channel 6 at full power. Drag them, change their settings, and get every goal ticked.</p>
    <div class="wf-grid">
      <div class="wf-stage"><div class="wf-plan"></div><div class="wf-bandbox"></div></div>
      <div class="wf-side">
        <div class="wf-apset" role="group" aria-label="Access point settings"></div>
        <div class="wf-sec" role="group" aria-label="Security"></div>
        <ol class="wf-goals" aria-label="Goals"></ol>
        <div class="row wf-acts"><button type="button" class="btn ghost sm" data-wf="show">Show me a good plan</button><button type="button" class="btn ghost sm" data-wf="reset">Start again</button></div>
      </div>
    </div>
    <ol class="wf-spots" aria-label="Desks"></ol>
    <p class="wf-out" aria-live="polite"></p>
    <p class="muted xpl-foot">Simplified: real range depends on walls, floors and the devices themselves, and engineers measure it with a site survey. The channel rule here is the classic 22 MHz one (1, 6, 11); in the UK channels 1 to 13 are allowed and some plans use 1, 5, 9, 13 with modern 20 MHz signals. Fictional office.</p>
  </figure>`;
  const q = s => el.querySelector(s);
  const paint = () => {
    const ev = evaluate(state), ap = state.aps.find(a => a.id === sel);
    v = view(el.clientWidth > 0 && el.clientWidth < 560); q(".wf-plan").innerHTML = planSvg(state, ev, sel, v);
    q(".wf-bandbox").innerHTML = bandSvg(state, v.tall);
    q(".wf-apset").innerHTML = `<div class="wf-aptabs">${state.aps.map((a, i) => `<button type="button" class="chip wf-tab" style="--c: var(--${COLOURS[i]})" data-sel="${a.id}" aria-pressed="${a.id === sel}"><span class="wf-dot" aria-hidden="true"></span>${esc(a.id)}</button>`).join("")}</div>
      <label class="wf-f"><span>Band</span><span class="row">${["2.4", "5"].map(b => `<button type="button" class="chip" data-band="${b}" aria-pressed="${ap.band === b}">${b} GHz</button>`).join("")}</span></label>
      <label class="wf-f"><span>Channel</span><select data-chan aria-label="${esc(ap.id)} channel">${CHANNELS[ap.band].map(c => `<option${c === ap.channel ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="wf-f"><span>Power</span><span class="row">${POWERS.map(p => `<button type="button" class="chip" data-power="${p}" aria-pressed="${ap.power === p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</span></label>`;
    const sec = SECURITY[state.security];
    q(".wf-sec").innerHTML = `<span class="eyebrow">Security</span><div class="row">${Object.entries(SECURITY).map(([k, s]) => `<button type="button" class="chip" data-sec="${k}" aria-pressed="${k === state.security}">${esc(s.label)}</button>`).join("")}</div>
      <p class="wf-sec-t ${sec.grade}">${esc(sec.text)}</p>`;
    q(".wf-goals").innerHTML = GOALS.map(g => `<li class="${ev.goals[g.id] ? "met" : ""}"><span class="wf-tick" aria-hidden="true">${ev.goals[g.id] ? "✓" : ""}</span><span><b>${esc(g.label)}</b>${ev.goals[g.id] ? '<span class="sr-only"> (done)</span>' : `<span class="muted"> ${esc(g.hint)}</span>`}</span></li>`).join("");
    q(".wf-spots").innerHTML = ev.spots.map((s, k) => `<li class="${s.state}${s.id === spotSel ? " on" : ""}"><button type="button" class="wf-spotbtn" data-spot="${s.id}" aria-expanded="${s.id === spotSel}"><span class="wf-n">${k + 1}</span><b>${esc(s.label)}</b><span class="wf-st">${{ good: "Clear", busy: "Sharing a channel", noisy: "Overlapping channels", none: "No signal" }[s.state]}</span></button>
      ${s.id === spotSel ? `<p class="wf-why">${esc(explain(state, s))}</p>` : ""}</li>`).join("");
    const out = outside(state);
    q(".wf-out").className = `wf-out ${ev.done ? "good" : out.grade}`;
    q(".wf-out").innerHTML = ev.done ? `<b>${shown ? "That's one good plan." : "Every goal met."}</b> Clear channels, every desk covered, nothing spilling outside, and a lock that resists guessing. ${shown ? "Now change something and watch what breaks." : "This is what a site survey is for."}`
      : `<b>${ev.met} of 4 goals.</b> ${esc(out.text)}`;
    if (ev.done && !shown && !praised && typeof globalThis.PN_patch === "function") { praised = true; globalThis.PN_patch("Clean channels and nothing in the car park. Nicely planned."); }
  };
  const apOf = id => state.aps.find(a => a.id === id);
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-sel],[data-band],[data-power],[data-sec],[data-spot],[data-wf],[data-ap]"); if (!t) return;
    const ap = apOf(sel);
    if (t.dataset.sel || t.dataset.ap) sel = t.dataset.sel || t.dataset.ap;
    else if (t.dataset.band) setBand(ap, t.dataset.band);
    else if (t.dataset.power) ap.power = t.dataset.power;
    else if (t.dataset.sec) state.security = t.dataset.sec;
    else if (t.dataset.spot) spotSel = spotSel === t.dataset.spot ? null : t.dataset.spot;
    else if (t.dataset.wf === "show") { state = goodPlan(); shown = true; }
    else if (t.dataset.wf === "reset") { state = start(); shown = false; spotSel = null; }
    if (t.dataset.band || t.dataset.power || t.dataset.sec) shown = false;
    paint();
    if (t.dataset.ap) el.querySelector(`.wf-ap[data-ap="${t.dataset.ap}"]`)?.focus();
  });
  el.addEventListener("change", e => { if (e.target.matches("[data-chan]")) { apOf(sel).channel = Number(e.target.value); paint(); el.querySelector("[data-chan]")?.focus(); } });
  el.addEventListener("keydown", e => {
    const g = e.target.closest?.(".wf-ap[data-ap]"); if (!g) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = g.dataset.ap; paint(); el.querySelector(`.wf-ap[data-ap="${sel}"]`)?.focus(); return; }
    if (!d) return;
    e.preventDefault(); sel = g.dataset.ap; const ap = apOf(sel), [dx, dy] = v.tall ? [d[1], d[0]] : d; place(ap, ap.x + dx, ap.y + dy); paint();
    el.querySelector(`.wf-ap[data-ap="${sel}"]`)?.focus();
  });
  // Drag an access point. Pointer capture keeps it smooth; the plan redraws as it moves.
  let drag = null;
  el.addEventListener("pointerdown", e => {
    const g = e.target.closest(".wf-ap[data-ap]"); if (!g) return;
    drag = { id: g.dataset.ap }; sel = g.dataset.ap;
    try { el.setPointerCapture(e.pointerId); } catch {}  // the figure stays put while the plan inside it redraws
    e.preventDefault();
  });
  el.addEventListener("pointermove", e => {
    if (!drag) return;
    const r = el.querySelector(".wf-svg").getBoundingClientRect(), k = v.W / r.width;
    const { x, y } = v.toM((e.clientX - r.left) * k, (e.clientY - r.top) * k);
    const ap = apOf(drag.id), was = [ap.x, ap.y]; place(ap, x, y);
    if (ap.x !== was[0] || ap.y !== was[1]) { shown = false; paint(); }
  });
  const end = () => { if (drag) { const id = drag.id; drag = null; paint(); el.querySelector(`.wf-ap[data-ap="${id}"]`)?.focus({ preventScroll: true }); } };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  paint();
  if (typeof ResizeObserver === "function") { let was = v.tall; new ResizeObserver(() => { const t = el.clientWidth > 0 && el.clientWidth < 560; if (t !== was) { was = t; paint(); } }).observe(el); }
  return { get state() { return state; }, evaluate: () => evaluate(state) };
}
