// Mission UI: draws a scenario, animates what the engine reports, and handles controls.
// Reusable pieces: device cards, links, animated packets, speech bubbles, an inspection panel,
// play/pause/step/replay/speed/reset controls and a text transcript of everything shown.
// Nothing here knows about a particular protocol: what devices say, how they look and how the
// challenge opens all come from the scenario's data. Geometry lives in layout.js; rules in engine.js.
import * as engine from "./engine.js";
import * as layout from "./layout.js";
import { HW } from "../hw.js";
import { MAIL } from "../mail.js";
import * as READ from "../logread.js";
import * as LOGV from "../logview.js";

const NS = "http://www.w3.org/2000/svg";
const { CARD } = layout;
const MARGIN = 14;  // space around the stage, in diagram units
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Glossary underlining from the main page (gloss() in src/app/02-glossary.js), or plain escaped text without it.
const gl = (t, n = 3, seen) => (globalThis.PN_gloss ? globalThis.PN_gloss(t, n, seen) : esc(t));
const KIND_LABEL = { Investigate: "Investigate", Test: "Test", Fix: "Fix" };
// A mode with tools is a challenge (investigate and fix); one with a sequence plays messages in order.
const isToolMode = m => Array.isArray(m.tools);

// Hardware drawings come from the shared device library (static/js/hw.js), the same ones every diagram uses.
const STATE_WORDS = { ok: "working", bad: "problem", warn: "warning" };

export function mount(root, scenario, { mode = "guided", doneModes = [], next = null, onComplete = () => {}, reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches } = {}) {
  let state, playing = false, speed = 1, details = false, selected = null, busy = false, runId = 0, modeId = 0;
  // Saving part-way (10 Dec): every learner action goes through act() and is kept as a list on this device
  // (pn-mission:<id>), played back through the rules on return. quick skips the animations while it plays back.
  let acts = [], quick = false;
  const saveKey = `pn-mission:${scenario.id}`;
  const loadSave = () => { try { return JSON.parse(localStorage.getItem(saveKey) || "null"); } catch { return null; } };
  const store = () => { try { localStorage.setItem(saveKey, JSON.stringify({ mode: state.mode, acts })); } catch { /* storage blocked: it still works for this visit */ } };
  const clearSave = () => { try { localStorage.removeItem(saveKey); } catch { /* nothing to clear */ } };
  const act = a => {
    const r = engine.apply(scenario, state, a);
    if (r.state !== state) { acts.push(a); r.state.complete ? clearSave() : store(); }
    return run(r);
  };
  const modes = Object.entries(scenario.modes);
  // "room" scene: the devices stand on one floor with no cards round them, the cable lies on that floor and
  // carries a plain packet, and each device shows its own state. Scenarios opt in with "scene": "room".
  const room = scenario.scene === "room";
  const stageHead = `<div class="stage-head"><span class="sim-tag">Simulation</span><span id="m-stage-title">Modelled in your browser. No real network traffic is sent or captured.</span></div>`;

  root.innerHTML = `<div class="mission">
    <div class="view-head"><a class="link-btn" href="#missions">← Missions</a>
      <div class="eyebrow">Mission · ${esc(scenario.topic)} · ${scenario.minutes} min</div>
      <h1>${esc(scenario.title)}</h1><p>${esc(scenario.summary)}</p></div>
    <div class="row mode-tabs" role="group" aria-label="Mission mode">${modes.map(([k, m]) => `<button class="chip" data-mode="${k}" aria-pressed="false">${doneModes.includes(k) ? "✓ " : ""}${esc(m.label)} <span class="n">+${m.xp} XP</span></button>`).join("")}</div>
    <div class="m-resume" id="m-resume" role="region" aria-label="Carry on where you left off" hidden></div>
    <p class="mode-intro" id="m-intro"></p>
    <section class="panel m-mailview" id="m-mailview" hidden></section>
    <div class="mission-grid">
      <section class="panel stage${room ? " room" : ""}" aria-labelledby="m-stage-title">
        ${room ? "" : stageHead}
        <div class="stage-box"><svg id="m-svg" role="group" aria-label="Network diagram: ${esc(Object.values(scenario.devices).map(d => d.label).join(", "))}"></svg><div class="bubbles" id="m-bubbles" aria-hidden="true"></div></div>
        ${room ? `<div class="m-says" id="m-says" aria-hidden="true"></div><p class="m-caption" id="m-caption" aria-hidden="true"></p>` : ""}
        <div class="row m-controls" id="m-controls">
          <button class="btn brand" id="m-play">▶ Play</button>
          <button class="btn" id="m-step">Step ›</button>
          <button class="btn ghost" id="m-reset">↺ Reset</button>
          <label class="m-speed">Speed <select id="m-speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>
        </div>
        ${room ? stageHead : ""}
        <details class="tbl simplification"><summary>How this simulation differs from a real network</summary><p>${esc(scenario.simplification)} Nothing on this page sends real network traffic.</p></details>
      </section>
      <aside class="stack m-side">
        <section class="panel" id="m-task"></section>
        <section class="panel" id="m-inspect"></section>
      </aside>
    </div>
    <section class="panel m-logview" id="m-logview" hidden></section>
    <section class="panel"><h2>What happened (text version)</h2><ol class="transcript" id="m-log" aria-live="polite"></ol></section>
    <section class="panel debrief" id="m-debrief" hidden></section>
  </div>`;

  const $ = id => root.querySelector("#" + id);
  const svg = $("m-svg"), bubbles = $("m-bubbles");
  const dev = id => scenario.devices[id];
  // With reduced motion, nothing slides: Step is the main control and Play pauses on each message.
  if (reducedMotion) { $("m-step").classList.add("brand"); $("m-play").classList.remove("brand"); }
  let VB = { x: -MARGIN, y: -MARGIN, w: 1, h: 1 };  // the stage's viewBox, in diagram units
  let L, geo = {}, zones = [];  // current layout, card rectangles and network zones
  const center = id => layout.centerOf(scenario, L, id);
  const box = id => geo[id];
  const hasIp = id => layout.hasIp(scenario, id);
  const hasStatus = id => layout.hasStatus(scenario, id);
  const artSize = () => L.art ?? CARD.art;
  // In the room the cable plugs into the foot of each device, not the middle of a card.
  // How far down each drawing its cable plugs in, so the end of the cable is hidden behind the device's body.
  const PLUG = { pc: 0.8, server: 0.84, router: 0.68, switch: 0.6, laptop: 0.8, firewall: 0.78, attacker: 0.8, phone: 0.8 };
  const anchor = id => (room ? { x: box(id).cx, y: box(id).top + artSize() * (PLUG[dev(id).kind] ?? 0.75) } : center(id));
  // A cable between two devices in one column swings towards the middle of the room, and never past its edge.
  const swing = (a, b) => ({ side: (anchor(a).x + anchor(b).x) / 2 > L.w / 2 ? -1 : 1, reach: L.w * 0.21 });
  const route = (a, b) => (room ? layout.curveRoute(anchor(a), anchor(b), 24, swing(a, b)) : layout.route(center(a), center(b)));
  const arrival = (from, to) => (room ? layout.shorten(route(from, to), 0.84) : layout.arrivalRoute(route(from, to), box(to)));
  const links = new Map();  // "a|b" -> its cable, so a cable can light up while a packet is on it
  const cable = (a, b) => links.get(`${a}|${b}`) || links.get(`${b}|${a}`);
  const caption = text => { const c = $("m-caption"); if (c) c.textContent = text; };

  // Real text measurement in the stage's own font.
  function measurer(cls) {
    const probe = document.createElementNS(NS, "text");
    probe.setAttribute("class", cls);
    svg.appendChild(probe);
    return { width: t => { probe.textContent = t; return probe.getComputedTextLength(); }, done: () => probe.remove() };
  }
  // Shrink a single line a little to fit, then cut it with an ellipsis as a last resort.
  function fit(el, text, maxW, minSize) {
    el.textContent = text;
    el.style.fontSize = "";
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.getComputedTextLength() > maxW && size > minSize) { size -= 0.5; el.style.fontSize = size + "px"; }
    let t = text;
    while (t.length > 1 && el.getComputedTextLength() > maxW) { t = t.slice(0, -1); el.textContent = t.trimEnd() + "…"; }
  }

  // ---------- drawing
  function drawTopology() {
    const small = root.clientWidth < 620;
    // A room keeps the desktop arrangement on a phone, like the card pictures do: the same picture, scaled down.
    // Its words are drawn larger (textScale) and its cells wider, so they stay readable at that scale.
    L = layout.chooseLayout(scenario, room ? false : small);
    if (room) Object.assign(L, { art: small ? 130 : 110, compact: small }, small ? { textScale: 1.8, dw: 250 } : {});
    // The larger words need more room between rows of devices: spread the rows apart, keeping the columns.
    if (room && small && L.pos) { const k = 1.22; L.pos = Object.fromEntries(Object.entries(L.pos).map(([id, [x, y]]) => [id, [x, Math.round(y * k)]])); L.h = Math.round(L.h * k); }
    svg.classList.toggle("compact", !!L.compact);
    links.clear();
    svg.setAttribute("viewBox", `${-MARGIN} ${-MARGIN} ${L.w + MARGIN * 2} ${L.h + MARGIN * 2}`);
    svg.innerHTML = "";
    const m = measurer("m-status");
    geo = layout.cardGeometry(scenario, L, m.width);
    m.done();
    VB = { x: -MARGIN, y: -MARGIN, w: L.w + MARGIN * 2, h: L.h + MARGIN * 2 };
    if (room) {
      // The room is cut to what stands in it (no dead floor under the last device), with headroom on a phone
      // so a device at the top can speak above itself rather than over its own cable.
      // (Headroom at both widths: a little less on a desktop, where bubbles are shorter.)
      const head = L.compact ? 0 : 60, foot = Math.max(...Object.values(geo).map(c => c.y + c.h)) + 18;
      VB = { x: -MARGIN, y: -MARGIN - head, w: L.w + MARGIN * 2, h: foot + MARGIN + head };
      svg.setAttribute("viewBox", `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
    }
    zones = layout.zoneRects(scenario, L, geo);
    for (const z of zones) {
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "m-zone");
      g.innerHTML = `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="14"/><text x="${z.x + 14}" y="${z.y + 17}">${esc(z.label)}</text>`;
      svg.appendChild(g);
    }
    for (const [a, b] of scenario.links) {
      const l = document.createElementNS(NS, "path");
      l.setAttribute("d", room ? layout.polyPath(route(a, b)) : layout.roundedPath(route(a, b)));
      l.setAttribute("class", "m-link");
      l.setAttribute("aria-hidden", "true");
      svg.appendChild(l);
      links.set(`${a}|${b}`, l);
    }
    for (const id of Object.keys(scenario.devices)) {
      const b = box(id);
      let y = b.top;
      const art = artSize(), k = art / CARD.art;
      const artY = y + art / 2; y += art + CARD.gap;
      const ts = L.textScale ?? 1;
      const nameY = y + ts * CARD.name / 2; y += ts * CARD.name;
      const ipY = y + ts * CARD.ip / 2; if (hasIp(id)) y += ts * CARD.ip;
      const statusY = y + ts * CARD.statusGap;
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", `m-dev kind-${dev(id).kind}`);
      g.setAttribute("id", "dev-" + id);
      g.setAttribute("role", "img");
      g.innerHTML = `<rect class="m-box" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12"/>
        ${room ? `<ellipse class="m-shadow" cx="${b.cx}" cy="${artY + art * 0.44}" rx="${art * 0.66}" ry="${art * 0.09}"/>` : ""}
        <g class="hw hw-k-${dev(id).kind}" transform="translate(${b.cx},${artY})${room ? ` scale(${k})` : ""}">${HW[dev(id).kind] || ""}${room && dev(id).kind === "pc" ? `<text class="m-screen" x="-11" y="-2.6" text-anchor="middle"></text>` : ""}</g>
        <text class="m-name" x="${b.cx}" y="${nameY}" text-anchor="middle" dominant-baseline="central"></text>
        ${hasStatus(id) ? `<circle class="m-dot" cx="${b.x + b.w - 16}" cy="${b.y + 16}" r="4"/>` : ""}
        ${hasIp(id) ? `<text class="m-ip" x="${b.cx}" y="${ipY}" text-anchor="middle" dominant-baseline="central"><tspan class="m-k">IP</tspan><tspan class="m-v" dx="7"></tspan></text>` : ""}
        ${hasStatus(id) ? `<text class="m-status" x="${b.cx}" y="${statusY}" text-anchor="middle"></text>` : ""}`;
      svg.appendChild(g);
      fit(g.querySelector(".m-name"), dev(id).label, L.compact ? b.w + 8 : b.w - CARD.pad * 2, room ? 9 : 12);  // no card is drawn on a phone, so a name may use its margins
      if (L.compact) {  // ... and a long one at the edge steps back inside the picture
        const nm = g.querySelector(".m-name"), half = nm.getComputedTextLength() / 2 + 2;
        nm.setAttribute("x", Math.max(VB.x + half, Math.min(VB.x + VB.w - half, b.cx)));
      }
    }
    updateDevices();
  }
  // On the PC's own screen the address takes two lines ("192.168." over "1.50"): on one it was 7 px tall.
  const screenIp = ip => { const p = ip.split("."); return [p.slice(0, 2).join(".") + ".", p.slice(2).join(".")].map((t, i) => `<tspan x="-11" y="${i ? 1.2 : -4.6}">${esc(t)}</tspan>`).join(""); };
  function updateDevices() {
    const looks = engine.appearance(scenario, state.devices);
    for (const [id, d] of Object.entries(state.devices)) {
      const g = svg.querySelector("#dev-" + id); if (!g) continue;
      const b = box(id), room = b.w - CARD.pad * 2;
      // The PC shows the address it has been given on its own screen: the moment the mission is about.
      const screen = g.querySelector(".m-screen");
      if (screen) { const got = /^\d/.test(d.ip || ""); screen.innerHTML = got ? screenIp(d.ip) : ""; g.classList.toggle("lit", got); }
      const ip = g.querySelector(".m-v");
      if (ip) fit(ip, d.ip || "—", room - 24, 11);
      const st = g.querySelector(".m-status");
      if (st) {
        const lines = layout.wrapLines(d.status || "", room, t => { st.textContent = t; return st.getComputedTextLength(); }, b.lines);
        const x = st.getAttribute("x"), y0 = parseFloat(st.getAttribute("y"));
        st.innerHTML = lines.map((t, i) => `<tspan x="${x}" y="${y0 + (L.textScale ?? 1) * (CARD.line / 2 + i * CARD.line)}" dominant-baseline="central">${esc(t)}</tspan>`).join("");
      }
      for (const s of Object.keys(STATE_WORDS)) g.classList.toggle(s, looks[id] === s);
      // Screen readers get the whole card as one sentence.
      g.setAttribute("aria-label", [d.label || dev(id).label, d.ip && `IP ${d.ip}`, d.status, STATE_WORDS[looks[id]]].filter(Boolean).join(", "));
    }
  }

  // ---------- speech bubbles (placement rules in layout.placeBubble)
  function bubble(id, text, tone = "") {
    // On a phone the room is drawn small, so what each device says goes in a strip under it, named by speaker,
    // and the picture stays clear. (The text version below the stage carries the same words for screen readers.)
    if (L.compact) {
      const line = document.createElement("p");
      line.className = `m-say ${tone}`;
      line.innerHTML = `<b>${esc(dev(id).label)}</b> ${esc(text)}`;
      $("m-says").appendChild(line);
      return line;
    }
    const d = box(id);
    const b = document.createElement("div");
    b.className = `bubble ${tone}`;
    b.textContent = text;
    bubbles.appendChild(b);
    const area = bubbles.getBoundingClientRect(), k = area.width / VB.w;
    const rectOf = g => ({ l: (g.x - VB.x) * k, t: (g.y - VB.y) * k, r: (g.x + g.w - VB.x) * k, b: (g.y + g.h - VB.y) * k });
    // In the room the cables are part of the picture (and carry the packet), so a bubble keeps off them too.
    const cables = room ? scenario.links.flatMap(([a, c]) => route(a, c).filter((_, i) => i % 3 === 0).map(p => rectOf({ x: p.x - 16, y: p.y - 12, w: 32, h: 24 }))) : [];
    const obstacles = [...Object.values(geo).map(rectOf), ...cables, ...zones.map(z => rectOf(z.labelBox)),
      ...[...bubbles.children].filter(o => o !== b).map(o => ({ l: o.offsetLeft, t: o.offsetTop, r: o.offsetLeft + o.offsetWidth, b: o.offsetTop + o.offsetHeight }))];
    const spot = layout.placeBubble({ w: b.offsetWidth, h: b.offsetHeight }, rectOf(d), obstacles, { width: area.width, height: area.height });
    b.classList.add(spot.side);
    b.style.left = `${spot.x}px`;
    b.style.top = `${spot.y}px`;
    b.style.setProperty("--tail", `${spot.tail}px`);
    return b;
  }
  const clearBubbles = () => { bubbles.innerHTML = ""; const says = $("m-says"); if (says) says.innerHTML = ""; caption(""); };
  // A reaction is either plain text or { text, tone }: "quiet" for bystanders that ignore a message.
  const reaction = r => (typeof r === "string" ? { text: r, tone: "" } : { text: r.text, tone: r.tone || "" });

  // ---------- packet animation
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function packet(msg, msgId) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "m-pkt");
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `Inspect ${msg.name}`);
    // In the room the packet is a plain slab on the cable. Its name is the caption under the scene, and a small
    // tag appears on hover or keyboard focus; the wide clear rectangle keeps it easy to tap.
    // The stage is scaled down on a phone, so the tap area is sized in screen pixels (at least 46 across), not diagram units.
    const hit = Math.max(23, Math.ceil(23 * VB.w / (svg.getBoundingClientRect().width || VB.w)));
    g.innerHTML = room
      ? `<rect class="m-hit" x="${-hit}" y="${-hit}" width="${hit * 2}" height="${hit * 2}"/><rect class="m-slab" x="-15" y="-9" width="30" height="18" rx="4"/><path class="m-slab-edge" d="M-10 -4.5h20"/>
         <g class="m-tag"><rect x="-46" y="-40" width="92" height="22" rx="5"/><text x="0" y="-25" text-anchor="middle">${esc(msg.short || msg.name)}</text></g>`
      : `<rect x="-50" y="-13" width="100" height="26" rx="5"/><text x="0" y="5" text-anchor="middle">${esc(msg.short || msg.name)}</text>`;
    if (room) g.classList.add("slab");
    g.addEventListener("click", () => inspect(msgId));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inspect(msgId); } });
    svg.appendChild(g);
    return g;
  }
  // Packets travel along the cable's route, easing in and out over the whole journey.
  function move(g, pts, ms, token) {
    const place = p => g.setAttribute("transform", `translate(${p.x},${p.y})`);
    const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    const at = dist => {
      for (let i = 0; i < lens.length; i++) {
        if (dist <= lens[i] || i === lens.length - 1) {
          const f = lens[i] ? Math.min(1, dist / lens[i]) : 1, a = pts[i], b = pts[i + 1];
          return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        }
        dist -= lens[i];
      }
    };
    return new Promise(resolve => {
      if (reducedMotion || quick || ms <= 0) { place(pts[pts.length - 1]); return resolve(); }
      const t0 = performance.now();
      const tick = now => {
        if (token !== runId) return resolve();
        const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        place(at(e * total));
        t < 1 ? requestAnimationFrame(tick) : resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  async function animateMessage(id, msg, { noReply = false } = {}) {
    const token = runId;
    const ms = 980 / speed;  // packet travel time; slower so each step is easy to follow
    svg.querySelectorAll(".m-pkt").forEach(p => p.remove());
    clearBubbles();
    bubble(msg.from, msg.say, "say");
    caption(msg.name);
    // A cable glows while a packet is on it, and the device it reaches blinks once.
    const lit = (a, b, on) => cable(a, b)?.classList.toggle("live", on);
    const blink = id => { const g = svg.querySelector("#dev-" + id); if (!g || !room) return; g.classList.add("rx"); setTimeout(() => g.classList.remove("rx"), 700); };
    svg.querySelector("#dev-" + msg.from)?.classList.add("talk");
    const p = packet(msg, id);
    const start = anchor(msg.path[0]);
    p.setAttribute("transform", `translate(${start.x},${start.y})`);
    for (let i = 1; i < msg.path.length; i++) {
      const last = i === msg.path.length - 1 && !msg.flood;
      lit(msg.path[i - 1], msg.path[i], true);
      await move(p, last ? arrival(msg.path[i - 1], msg.path[i]) : route(msg.path[i - 1], msg.path[i]), ms, token);
      lit(msg.path[i - 1], msg.path[i], false);
      if (token === runId) blink(msg.path[i]);
    }
    const hubId = msg.path[msg.path.length - 1], hub = anchor(hubId);
    // A switch floods broadcasts out of every other port: one copy per destination.
    const copies = (msg.flood || []).map((to, i) => { const c = i === 0 ? p : packet(msg, id); c.setAttribute("transform", `translate(${hub.x},${hub.y})`); return [c, to]; });
    copies.forEach(([, to]) => lit(hubId, to, true));
    await Promise.all(copies.map(([c, to]) => move(c, arrival(hubId, to), ms, token)));
    copies.forEach(([, to]) => lit(hubId, to, false));
    if (token !== runId) return;
    copies.forEach(([, to]) => blink(to));
    // Delivered packets fade away so they never sit on top of a card or its label.
    // They also leave the tab order: a faded packet was still a keyboard stop on something nobody could see.
    svg.querySelectorAll(".m-pkt").forEach(c => { c.classList.add("arrived"); c.setAttribute("tabindex", "-1"); c.setAttribute("aria-hidden", "true"); });
    svg.querySelector("#dev-" + msg.from)?.classList.remove("talk");
    if (noReply) bubble((msg.flood || msg.path.slice(-1))[0], "… (no answer)", "quiet");
    else Object.entries(msg.reactions || {}).forEach(([who, r]) => { const { text, tone } = reaction(r); bubble(who, text, tone); });
    if (!reducedMotion && !quick) await wait(700 / speed);
  }

  // ---------- inspector + transcript
  function inspectIdle() {
    $("m-inspect").innerHTML = `<h2>Inspect a message</h2><p class="muted">Select a moving packet, or “inspect” on any line of the text version below, to see what's inside a message.</p>`;
  }
  function inspect(id) {
    selected = id;
    const msg = scenario.messages[id];
    const fields = msg.fields.filter(f => details || f.level === 1);
    $("m-inspect").innerHTML = `<div class="panel-title"><h2>${esc(msg.name)}</h2><label class="m-toggle"><input type="checkbox" id="m-details" ${details ? "checked" : ""}> Protocol details</label></div>
      <p>${gl(msg.explain)}</p>
      <dl class="fields">${fields.map(f => `<div><dt>${esc(f.name)}</dt><dd><code>${esc(f.value)}</code><span>${esc(f.explain)}</span></dd></div>`).join("")}</dl>
      ${details ? wiresharkView(msg) : `<p class="muted" style="font-size:0.85rem">${msg.fields.length - fields.length} more technical fields${msg.wireshark ? ", and how this message looks in Wireshark" : ""}: tick “Protocol details”.</p>`}`;
    $("m-details").addEventListener("change", e => { details = e.target.checked; inspect(id); $("m-details").focus(); });
  }
  // The advanced layer: the same message as Wireshark's packet list and packet details would show it,
  // one protocol layer per row. Clearly labelled as an illustration, with a safe way to see the real thing.
  function wiresharkView(msg) {
    const w = msg.wireshark, meta = scenario.wireshark || {};
    if (!w) return "";
    const layer = l => `<li><code class="ws-line">${esc(l.line)}</code>${l.note ? `<p>${esc(l.note)}</p>` : ""}
      ${l.children?.length ? `<ul class="ws-children">${l.children.map(c => `<li><code>${esc(c)}</code></li>`).join("")}</ul>` : ""}</li>`;
    return `<section class="ws" aria-labelledby="ws-title">
      <div class="ws-head"><span class="sim-tag">Illustration</span><h3 id="ws-title">What you'd see in Wireshark</h3></div>
      ${meta.filter ? `<p class="ws-filter">Display filter <code>${esc(meta.filter)}</code>${meta.filterNote ? ` <span class="muted">${esc(meta.filterNote)}</span>` : ""}</p>` : ""}
      <h4 class="eyebrow">Packet list</h4>
      <dl class="ws-row"><div><dt>Source</dt><dd><code>${esc(w.src)}</code></dd></div><div><dt>Destination</dt><dd><code>${esc(w.dst)}</code></dd></div>
        <div><dt>Protocol</dt><dd><code>${esc(w.protocol)}</code></dd></div><div class="wide"><dt>Info</dt><dd><code>${esc(w.info)}</code></dd></div></dl>
      <h4 class="eyebrow">Packet details, outermost layer first</h4>
      <ol class="ws-tree">${w.layers.map(layer).join("")}</ol>
      ${meta.honesty ? `<p class="ws-note">${esc(meta.honesty)}</p>` : ""}
      ${meta.tryIt ? `<details class="tbl"><summary>See it for real</summary><p class="ws-note">${esc(meta.tryIt)}</p></details>` : ""}
    </section>`;
  }
  function logLine(html, msgId) {
    const li = document.createElement("li");
    li.innerHTML = html;
    if (msgId) {
      const b = document.createElement("button");
      b.className = "link-btn"; b.textContent = "inspect";
      b.setAttribute("aria-label", `Inspect ${scenario.messages[msgId].name}`);
      b.addEventListener("click", () => inspect(msgId));
      li.append(" ", b);
    }
    $("m-log").appendChild(li);
  }
  const who = id => dev(id).label;
  const describe = (msg, noReply) => `<strong>${esc(who(msg.from))}</strong> → ${msg.flood ? "everyone on the network (broadcast)" : esc(who(msg.path.at(-1)))}: <strong>${esc(msg.name)}</strong>. “${esc(msg.say)}”${noReply ? " <em>No reply came back.</em>" : ""}`;

  // ---------- applying engine events
  async function run(result) {
    state = result.state;
    // Switching mode or resetting mid-animation starts afresh: the rest of these events belong to the old run.
    const mode = modeId;
    for (const ev of result.events) {
      if (mode !== modeId) return;
      if (ev.type === "message") { logLine(describe(ev.msg), ev.id); await animateMessage(ev.id, ev.msg); if (mode !== modeId) return; updateDevices(); if (!selected || playing) inspect(ev.id); }
      else if (ev.type === "question") showQuestion(ev);
      else if (ev.type === "answer") showAnswer(ev);
      else if (ev.type === "tool") { await showTool(ev); if (mode !== modeId) return; }
      else if (ev.type === "log") showLog(ev);
      else if (ev.type === "email") showEmail(ev);
      else if (ev.type === "workaround") logLine(`<span class="warnline">Workaround applied. It looks fixed for this device, but is it really solved?</span>`);
      else if (ev.type === "goal") showRootCause(ev);
      else if (ev.type === "evidenceCheck") showEvidenceCheck(ev);
      else if (ev.type === "evidenceResult") showEvidenceResult(ev);
      else if (ev.type === "hint") showHint(ev);
      else if (ev.type === "complete") finish(ev);
    }
    updateDevices();
    updateControls();
  }

  // ---------- guided / practice
  async function stepOnce() {
    if (busy) return; busy = true;
    try { await act(["next"]); } finally { busy = false; }
  }
  async function play() {
    playing = !playing; updateControls();
    while (playing && !state.complete && !state.pending) {
      await stepOnce();
      // Without motion there's nothing to watch between messages, so pause long enough to read each one.
      await wait((reducedMotion ? 2500 : 350) / speed);
    }
    playing = false; updateControls();
  }
  function showQuestion(q) {
    playing = false;
    $("m-task").innerHTML = `<div class="eyebrow">Predict the next step</div><p class="q">${gl(q.q)}</p>
      <div class="opts">${q.options.map((o, i) => `<button class="opt" data-a="${i}">${esc(o)}</button>`).join("")}</div><div id="m-fb" aria-live="polite"></div>`;
    $("m-task").querySelectorAll("[data-a]").forEach(b => b.addEventListener("click", () => act(["answer", Number(b.dataset.a)])));
    $("m-task").querySelector(".opt")?.focus();
  }
  function showAnswer(ev) {
    const fb = root.querySelector("#m-fb");
    if (!fb) return;
    if (ev.correct) {
      root.querySelectorAll("#m-task .opt").forEach(b => b.disabled = true);
      fb.innerHTML = `<div class="feedback"><b class="ok">Correct.</b> ${gl(ev.why)}</div>${ev.id === "rootCause" ? "" : `<button class="btn brand" id="m-cont">Show me ›</button>`}`;
      root.querySelector("#m-cont")?.addEventListener("click", () => { taskIdle(); stepOnce(); });
      root.querySelector("#m-cont")?.focus();
    } else {
      fb.innerHTML = `<div class="feedback"><b class="no">Not quite.</b> ${ev.reveal ? `The answer is “${esc(root.querySelectorAll("#m-task .opt")[ev.correctIndex].textContent)}”. ${esc(ev.why)}` : "Have another look at the network and try again."}</div>`;
    }
  }
  function taskIdle() {
    const m = scenario.modes[state.mode];
    $("m-task").innerHTML = m.checkpoints
      ? `<div class="eyebrow">${esc(m.label)}</div><p>Press <strong>Step</strong> or <strong>Play</strong>. Before each message you'll predict what happens.</p>`
      : `<div class="eyebrow">${esc(m.label)}</div><p class="muted" style="font-size:0.88rem">Steps: ${m.sequence.map(id => esc(scenario.messages[id].short || scenario.messages[id].name)).join(" → ")}</p>`;
  }

  // ---------- challenge
  function challengePanel() {
    const m = scenario.modes[state.mode];
    const groups = [...new Set(m.tools.map(t => t.kind))];
    $("m-task").innerHTML = `<div class="eyebrow">Your tools</div>${scenario.emails ? `<div class="tool-group"><h3 class="eyebrow">Reported emails</h3><div class="row"><button class="chip" type="button" id="m-tomail">Inspect ${scenario.emails.items.length} emails ↓</button></div></div>` : ""}${scenario.log ? `<div class="tool-group"><h3 class="eyebrow">Logs</h3><div class="row"><button class="chip" type="button" id="m-tolog">Search ${esc(scenario.log.name)} ↓</button></div></div>` : ""}
      ${groups.map(g => `<div class="tool-group"><h3 class="eyebrow">${esc(KIND_LABEL[g] || g)}</h3><div class="row">${m.tools.filter(t => t.kind === g).map(t => `<button class="chip" data-tool="${t.id}">${esc(t.label)}</button>`).join("")}</div></div>`).join("")}
      <div class="console-head" id="m-console-label"><span class="sim-tag">Simulated output</span><span>Scripted results that mirror real tools. Nothing runs on your computer.</span></div>
      <pre class="evidence console" id="m-console" tabindex="0" aria-live="polite" aria-labelledby="m-console-label">Waiting for your first command…</pre>
      <div id="m-findings"></div>
      <div class="row"><button class="link-btn" id="m-hint">Need a hint?</button></div><div id="m-hinttext" aria-live="polite"></div>
      <div id="m-rc"></div>`;
    $("m-task").querySelectorAll("[data-tool]").forEach(b => b.addEventListener("click", async () => {
      if (busy) return; busy = true;
      try { await act(["tool", b.dataset.tool]); } finally { busy = false; }
    }));
    $("m-hint").addEventListener("click", () => act(["hint"]));
    $("m-tomail")?.addEventListener("click", () => { $("m-mailview").scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" }); $("m-mailview").querySelector("[data-email]")?.focus({ preventScroll: true }); });
    $("m-tolog")?.addEventListener("click", () => { $("m-logview").scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" }); $("m-logq").focus({ preventScroll: true }); });
  }
  async function showTool(ev) {
    $("m-console").textContent = `$ ${ev.tool.label}\n${ev.output}`;
    logLine(`You: <strong>${esc(ev.tool.label)}</strong>${ev.finding ? ` → ${esc(ev.finding)}` : ""}`);
    renderFindings();
    for (const p of ev.played) { logLine(describe(p.msg, ev.noReply), p.id); await animateMessage(p.id, p.msg, { noReply: ev.noReply }); updateDevices(); }
  }
  // ---------- log viewer (challenge modes of scenarios with a log): search it like grep
  const markTerms = engine.markText;
  // Each line is a button: pick one (or move with the arrow keys) and "Read this line" under the log takes it apart
  // (logread.js, as on the Agency desk). The first line shown is read straight away.
  function drawLog(lines, terms = []) {
    const out = $("m-logout");
    out.innerHTML = lines.length ? LOGV.rowsHtml(lines, { mark: l => markTerms(l, terms), all: true }) : "No lines match. Check the spelling, or try fewer words.";
    const first = out.querySelector(".lr-row");
    if (first) readRow(first); else $("m-read").innerHTML = `<p class="lr-none">Search for something else, or Show all, then pick a line.</p>`;
  }
  function readRow(b, { say = false } = {}) {
    LOGV.press($("m-logout"), b);
    const read = READ.parseLine(b.textContent);
    $("m-read").innerHTML = READ.readerHtml(read, { gloss: t => gl(t, 2) });
    if (say) $("m-said").textContent = LOGV.sayGlance(read);
  }
  function logViewer() {
    const v = $("m-logview"), on = isToolMode(scenario.modes[state.mode]) && !!scenario.log;
    v.hidden = !on; if (!on) return;
    const log = scenario.log;
    v.innerHTML = `<div class="panel-title"><h2>Log viewer: <span class="mono">${esc(log.name)}</span></h2><span class="sim-tag">Simulated log</span></div>
      <p class="muted" style="margin:0">${esc(log.intro)}</p>
      <form class="row log-search" id="m-logform" role="search"><label class="sr-only" for="m-logq">Search the log</label>
        <input type="search" id="m-logq" placeholder="Search like grep: a word, a user or an IP" autocomplete="off" spellcheck="false">
        <button class="btn brand" type="submit">Search</button><button class="btn ghost" type="button" id="m-logall">Show all</button></form>
      <p class="muted log-count" id="m-logcount" aria-live="polite">Showing all ${log.lines.length} lines.</p>
      <pre class="evidence console log-out" id="m-logout" aria-labelledby="m-logcount"></pre>
      <section class="lr" aria-labelledby="m-rh"><h3 class="lr-h" id="m-rh">Read this line <span>Pick any line in the log above</span></h3>
        <div id="m-read"></div><p class="sr-only" id="m-said" aria-live="polite"></p></section>
      ${READ.guideHtml(log.lines, { gloss: t => gl(t, 2) })}`;
    drawLog(log.lines);
    LOGV.wireRows($("m-logout"), b => readRow(b, { say: true }));
    $("m-logform").addEventListener("submit", e => { e.preventDefault(); act(["log", $("m-logq").value]); });
    $("m-logall").addEventListener("click", () => { $("m-logq").value = ""; act(["log", ""]); });
  }
  function showLog(ev) {
    const terms = ev.query ? ev.query.split(" ") : [];
    drawLog(ev.lines, terms);
    $("m-logcount").textContent = ev.query ? `${ev.lines.length} of ${ev.total} lines contain “${ev.query}”.${ev.lines.length && !ev.focused ? " That's most of the log: search for something more specific to record findings." : ""}` : `Showing all ${ev.total} lines. Search to narrow it down.`;
    if (ev.query) logLine(`You searched the log for <strong>${esc(ev.query)}</strong>: ${ev.lines.length} line${ev.lines.length === 1 ? "" : "s"}${ev.found.length ? ` → ${ev.found.map(esc).join(" ")}` : ""}`);
    renderFindings();
  }
  function paintEmail(e) {
    $("m-mailview").querySelectorAll("[data-email]").forEach(b => b.setAttribute("aria-pressed", b.dataset.email === e.id));
    $("m-mail").innerHTML = `${e.note ? `<p class="m-mailnote"><b>${esc(e.reportedBy)}</b> reported it from ${esc(e.folder)}: ${esc(e.note.replace(/^[^:]+:\s*/, ""))}</p>` : ""}
      ${MAIL.card({ headers: e.headers, body: e.body, links: e.links, folder: e.folder }, { id: `m-em-${e.id}`, org: scenario.emails.org, client: true })}`;
  }
  // A mission with reported emails opens on the mailbox, in every mode, showing the first email. The room diagram
  // stays under it: the emails are the evidence, the room is how the mail travelled.
  function emailViewer() {
    const v = $("m-mailview"), on = !!scenario.emails;
    v.hidden = !on; if (!on) return;
    v.innerHTML = `<div class="panel-title"><h2>Reported emails</h2><span class="sim-tag">Simulated email</span></div>
      <p class="muted" style="margin:0">${esc(scenario.emails.intro)}</p>
      <div class="row mail-tabs" role="group" aria-label="Choose a reported email">${scenario.emails.items.map(e => `<button class="chip" type="button" data-email="${esc(e.id)}" aria-pressed="false">${esc(e.label)} <span class="n">${esc(e.reportedBy)}</span></button>`).join("")}</div>
      <div id="m-mail" aria-live="polite"></div>`;
    v.querySelectorAll("[data-email]").forEach(b => b.addEventListener("click", () => act(["email", b.dataset.email])));
    MAIL.wire(v.querySelector("#m-mail"));
    paintEmail(scenario.emails.items[0]);
  }
  // The email itself is the site's shared email (static/js/mail.js): Message, Details (who, route, checks) and Original.
  function showEmail(ev) {
    paintEmail(ev.email);
    logLine(`You inspected <strong>${esc(ev.email.label)}</strong> (reported by ${esc(ev.email.reportedBy)})${ev.found.length ? ` → ${ev.found.map(esc).join(" ")}` : ""}`);
    renderFindings();
  }
  function renderFindings() {
    const box = root.querySelector("#m-findings");
    if (box) box.innerHTML = state.evidence.length ? `<h3 class="eyebrow">Evidence so far</h3><ul class="findings">${state.evidence.map(e => `<li>${esc(e.finding)}</li>`).join("")}</ul>` : "";
  }
  function showHint(ev) { $("m-hinttext").innerHTML = `<div class="feedback">${gl(ev.text)}</div>`; }
  function showRootCause(q) {
    $("m-rc").innerHTML = `<div class="rc"><div class="eyebrow">It works. Now justify it</div><p class="q">${gl(q.q)}</p>
      <div class="opts">${q.options.map((o, i) => `<button class="opt" data-rc="${i}">${esc(o)}</button>`).join("")}</div><div id="m-fb" aria-live="polite"></div></div>`;
    $("m-rc").querySelectorAll("[data-rc]").forEach(b => b.addEventListener("click", () => act(["rc", Number(b.dataset.rc)])));
    $("m-rc").querySelector(".opt")?.focus();
  }
  // After the right answer, the learner shows why: tick the evidence that supports it.
  function showEvidenceCheck(ev) {
    const box = document.createElement("div");
    box.className = "ev";
    box.innerHTML = `<fieldset class="ev-set"><legend class="q">${gl(ev.q)}</legend>
      ${ev.items.map((it, i) => `<div class="ev-item" id="m-ev-${i}"><label><input type="checkbox" value="${i}"><span>${esc(it.text)}</span></label>
        ${it.tool && state.toolsUsed.includes(it.tool) ? `<span class="tag">you ran the related check</span>` : ""}<p class="ev-why" hidden></p></div>`).join("")}
      </fieldset>
      <div class="row"><button class="btn brand" id="m-ev-go">Check my reasoning</button></div><div id="m-ev-fb" aria-live="polite"></div>`;
    $("m-rc").querySelector(".rc").appendChild(box);
    $("m-ev-go").addEventListener("click", () => {
      const chosen = [...box.querySelectorAll("input:checked")].map(i => Number(i.value));
      act(["ev", chosen]);
    });
    box.querySelector("input")?.focus();
  }
  function showEvidenceResult(ev) {
    for (const r of ev.items) {
      const el = $(`m-ev-${r.index}`), why = el.querySelector(".ev-why");
      el.classList.toggle("right", r.ok);
      el.classList.toggle("wrong", !r.ok);
      const verdict = r.ok
        ? (r.supports ? (r.selected ? "Supports it." : "Supports it, but optional.") : "Right to leave out.")
        : (r.supports ? "Missed: this is key evidence." : "Not evidence for this.");
      why.innerHTML = `<b>${verdict}</b> ${gl(r.why)}`;
      why.hidden = false;
    }
    const wrong = ev.items.filter(r => !r.ok).length;
    $("m-ev-fb").innerHTML = ev.pass
      ? `<div class="feedback"><b class="ok">Your reasoning holds up.</b> Every piece you ticked supports the diagnosis, and you left out what doesn't.</div>`
      : `<div class="feedback"><b class="no">${wrong === 1 ? "One choice needs" : `${wrong} choices need`} another look.</b> Read the notes under each item, change your ticks, then check again.</div>`;
    if (ev.pass) { $("m-rc").querySelectorAll(".ev input, #m-ev-go").forEach(i => i.disabled = true); }
  }

  // ---------- completion, controls, modes
  function finish(ev) {
    playing = false;
    const d = $("m-debrief");
    d.hidden = false;
    d.innerHTML = `<div class="eyebrow">Debrief</div><h2 tabindex="-1" id="m-debrief-title">${esc(scenario.modes[state.mode].label)} mode complete</h2><p>${gl(ev.debrief, 4)}</p>
      ${isToolMode(scenario.modes[state.mode]) ? `<p class="muted">Tools used: ${state.toolsUsed.length} · hints: ${state.hintsUsed} · wrong answers: ${state.mistakes}${state.evidenceTries ? ` · reasoning checked ${state.evidenceTries === 1 ? "first time" : `in ${state.evidenceTries} tries`}` : ""}</p>` : ""}
      <div class="row">${next ? `<a class="btn brand" href="#mission-${esc(next.id)}">Next mission: ${esc(next.title)}</a>` : ""}${modes.filter(([k]) => k !== state.mode).map(([k, m]) => `<button class="btn" data-goto="${k}">Try ${esc(m.label)} mode</button>`).join("")}<a class="btn ghost" href="#lesson-${esc(scenario.lesson)}">Related lesson</a></div>`;
    d.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.goto)));
    onComplete(state.mode);
    const tab = root.querySelector(`[data-mode="${state.mode}"]`);
    if (tab && !tab.textContent.startsWith("✓")) tab.prepend("✓ ");
    // Tool modes finish after a question in the side panel, so move focus to the result.
    if (isToolMode(scenario.modes[state.mode])) $("m-debrief-title").focus();
  }
  function updateControls() {
    $("m-controls").hidden = isToolMode(scenario.modes[state.mode]);
    $("m-play").textContent = playing ? "❚❚ Pause" : state.complete ? "▶ Replay" : "▶ Play";
    $("m-step").disabled = state.complete || !!state.pending || playing;
    $("m-play").disabled = !!state.pending;
  }
  function setMode(k) {
    runId++; modeId++; playing = false; selected = null; acts = [];
    state = engine.start(scenario, k);
    const m = scenario.modes[k];
    root.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === k));
    $("m-intro").innerHTML = gl(m.intro);
    $("m-log").innerHTML = ""; $("m-debrief").hidden = true;
    inspectIdle();
    svg.querySelectorAll(".m-pkt").forEach(p => p.remove()); clearBubbles();
    drawTopology();
    isToolMode(m) ? challengePanel() : taskIdle();
    emailViewer();
    logViewer();
    if (m.opening) { bubble(m.opening.device, m.opening.say, "say"); logLine(esc(engine.fill(m.opening.log, state.devices))); }
    updateControls();
  }

  root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
  $("m-play").addEventListener("click", () => { if (state.complete) setMode(state.mode); play(); });
  $("m-step").addEventListener("click", stepOnce);
  $("m-reset").addEventListener("click", () => { clearSave(); $("m-resume").hidden = true; setMode(state.mode); });
  $("m-speed").addEventListener("change", e => { speed = Number(e.target.value); });
  // Offer the saved run, if it still plays through the rules and isn't finished. Carrying on plays it back without
  // animation (each step as it happened: the log, tool output, answers), then hands over.
  const saved = loadSave(), back = saved && engine.replay(scenario, saved);
  setMode(back?.acts.length && !back.state.complete ? saved.mode : mode);
  if (back?.acts.length && !back.state.complete) {
    const box = $("m-resume"), label = scenario.modes[saved.mode].label;
    box.hidden = false;
    box.innerHTML = `<p><b>You were part way through ${esc(label)} mode.</b> <span class="muted">${back.acts.length} step${back.acts.length === 1 ? "" : "s"} saved on this device.</span></p>
      <div class="row"><button class="btn brand" type="button" data-resume="go">Carry on</button><button class="btn ghost" type="button" data-resume="new">Start again</button></div>`;
    box.querySelector('[data-resume="go"]').addEventListener("click", async () => {
      box.hidden = true; busy = true; quick = true;
      try { setMode(saved.mode); for (const a of back.acts) await act(a); } finally { quick = false; busy = false; }
      clearBubbles(); updateControls();
      (root.querySelector("#m-task button, #m-task input") || $("m-intro")).focus?.({ preventScroll: false });
    });
    box.querySelector('[data-resume="new"]').addEventListener("click", () => { clearSave(); box.hidden = true; setMode(saved.mode); $("m-intro").scrollIntoView({ block: "nearest" }); });
  }
  const ro = new ResizeObserver(() => {
    if (!root.isConnected) return ro.disconnect();
    const small = root.clientWidth < 620;
    if (room ? small !== !!L.compact : layout.chooseLayout(scenario, small).narrow !== L.narrow) { runId++; clearBubbles(); drawTopology(); }
  });
  ro.observe(root);
  return { setMode, get state() { return state; } };
}
