// Kit out the new office (15 Dec): each request is on the bench. You look at what they need,
// then choose the kit. A wrong choice says why it does not fit. Pure judge/progress; tests/showroom.test.mjs.
import { hintLadder } from "./hints.js";
import { room, laptop, handset, monitor, screen, hw, hwSlab, text, name, poly, cable, shadow, waves, glow, g } from "./scenekit.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const PICKS = [
  { id: "ips", name: "IPS panel" },
  { id: "hz", name: "Higher refresh rate" },
  { id: "dock", name: "USB-C dock" },
  { id: "nfc", name: "NFC" },
  { id: "tether", name: "Tether to the phone" },
  { id: "wisp", name: "Wireless ISP" },
  { id: "sat", name: "Satellite" },
  { id: "wan", name: "Wide area network" },
  { id: "san", name: "Storage network" },
  { id: "oled", name: "OLED" },
];

const GENERIC = {
  ips: "An IPS panel is about colour staying true from the side. This request is not about a viewing angle.",
  hz: "Refresh rate is how often a screen redraws, for fast motion. Nothing here is smearing.",
  dock: "A USB-C dock is one cable for power, screens, a keyboard and network. This is not a desk of peripherals.",
  nfc: "NFC is a tap at a few centimetres, such as paying at a reader. This is not a tap.",
  tether: "Tethering shares a phone's mobile data with a device that has none. No one here is short of a SIM.",
  wisp: "A wireless ISP is a radio link from a nearby mast. This is not a mast.",
  sat: "Satellite needs a view of the sky and no cable to the site. This is not that.",
  wan: "A wide area network joins places that are far apart. These are not two distant sites.",
  san: "A storage network is disks on their own network for servers. This is not shared disks.",
  oled: "OLED pixels make their own light, so black is fully off. This is not about black level.",
};

export function judge(request, pickId) {
  if (!request || !PICKS.some(p => p.id === pickId)) return null;
  const right = pickId === request.move;
  const pick = PICKS.find(p => p.id === pickId);
  const text = right ? request.fix : (request.miss?.[pickId] || GENERIC[pickId]);
  return { id: pickId, right, title: right ? request.fixTitle : pick.name, text };
}

export function progress(requests, solved) {
  const ids = (requests || []).map(r => r.id);
  const done = ids.filter(id => (solved || []).includes(id));
  return { done: done.length, total: ids.length, finished: ids.length > 0 && done.length === ids.length, next: ids.find(id => !(solved || []).includes(id)) || null };
}

// The studio's photo: a sunset over hills, with the orange swatch it is matched against. side: how a panel that shifts
// off to one side shows the same picture (washed out).
const photo = side => `<g class="${side ? "bk-washed" : ""}"><rect class="bk-sky" width="180" height="104"/><circle class="bk-orange" cx="112" cy="50" r="19"/><path class="bk-hillfar" d="M0 74l34-22 30 17 36-26 40 28 40-18v51H0z"/><path class="bk-hillnear" d="M0 92l44-20 46 18 52-22 38 16v20H0z"/><rect class="bk-orange swatch" x="10" y="10" width="34" height="34" rx="3"/></g>`;
// A racing car seen side on, for the footage.
const car = `<path class="bk-car" d="M0 26q2-12 16-13l14-11h30l16 12q18 1 20 12v5H0z"/><path class="bk-carglass" d="M22 13l11-8h24l10 8z"/><circle class="bk-wheel" cx="20" cy="32" r="8"/><circle class="bk-wheel" cx="76" cy="32" r="8"/>`;
// The farm shop: a small barn with a lit window, side on, roof going back.
const barn = (x, y) => `${shadow(x + 76, y + 104, 98, 12)}<path class="hw-body hw-side" d="M${x + 128} ${y + 30}l28-16v72l-28 16z"/><path class="hw-body" d="M${x} ${y + 30}L${x + 64} ${y - 14}L${x + 128} ${y + 30}V${y + 102}H${x}Z"/><path class="hw-body hw-top" d="M${x - 8} ${y + 35}L${x + 64} ${y - 14}l28-16 72 49-28 16-72-49-64 44z"/><path class="hw-body hw-top" d="M${x + 64} ${y - 14}l28-16 72 48-28 17z"/>
  <rect class="bk-doorway" x="${x + 50}" y="${y + 58}" width="30" height="44"/><rect class="bk-window" x="${x + 14}" y="${y + 52}" width="24" height="20"/><rect class="bk-window" x="${x + 92}" y="${y + 52}" width="24" height="20"/><rect class="bk-sign" x="${x + 34}" y="${y + 24}" width="60" height="20" rx="2"/>${text("bk-ink strong", x + 64, y + 39, "SHOP", true)}`;
const dish = (x, y, s, rot) => g(x, y, `<path class="hw-line" d="M4 6v30M-8 36h24"/><g transform="rotate(${rot})"><ellipse class="hw-body hw-side" cx="3" cy="0" rx="11" ry="26"/><ellipse class="bk-dish" cx="0" cy="0" rx="11" ry="26"/><path class="hw-line" d="M-2-14L-24 0L-2 14M0 0h-22"/><circle class="hw-body hw-top" cx="-25" cy="0" r="4"/></g>`, s);
const stars = list => `<g class="bk-stars">${list.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.4}"/>`).join("")}</g>`;
// An office block with lit and dark windows.
const block = (x, y, w, h, cols, rows, dark = 3) => `${shadow(x + w / 2 + 8, y + h + 2, w * 0.7, 9)}${hwSlab(x, y, w, h, 2, 16)}${Array.from({ length: cols * rows }, (_, i) => `<rect class="bk-window${i % dark === 1 ? " off" : ""}" x="${x + 9 + (i % cols) * ((w - 12) / cols)}" y="${y + 11 + Math.floor(i / cols) * 22}" width="${Math.round((w - 12) / cols - 7)}" height="13"/>`).join("")}`;

function scene(d) {
  if (d.look === "angles") {
    // Straight on, then the same monitor turned away: the frame narrows and this panel's colour washes out.
    return `${monitor(32, 76, 206, 142, `<svg width="192" height="122" viewBox="0 0 180 104" preserveAspectRatio="none">${photo(false)}</svg>`)}${name(140, 284, "From the front")}
      ${shadow(370, 254, 62, 9)}<path class="hw-body" d="M360 214h15v32h-15z"/><path class="hw-body hw-top" d="M330 256h68l10-13h-60z"/>
      <path class="hw-body hw-side" d="M424 60l12 5v134l-12 12z"/><path class="hw-body" d="M312 84L424 60V211L312 222z"/>
      <g transform="matrix(0.533 -0.114 0 1 319 91)"><svg width="184" height="112" viewBox="0 0 180 104" preserveAspectRatio="none">${photo(true)}</svg></g>${name(372, 284, "From the side")}`;
  }
  if (d.look === "blur") return `${monitor(76, 48, 328, 210, `<rect class="bk-track" width="314" height="190"/><path class="bk-kerb" d="M0 118h314M0 152h314"/><path class="bk-dashline" d="M0 136h314"/><path class="bk-hillnear" d="M0 74l60-24 70 20 80-30 104 34v14H0z"/>
    ${[0.14, 0.24, 0.42].map((o, i) => `<g opacity="${o}">${g(56 + i * 32, 92, car, 1.15)}</g>`).join("")}<path class="bk-streak" d="M20 102h96M34 116h92M12 128h100"/>${g(156, 92, car, 1.15)}
    <rect class="bk-bar" y="166" width="314" height="24"/><path class="bk-frames" d="M8 178h298"/><path class="bk-playhead" d="M172 162v28"/>${text("bk-ui", 12, 20, "60 Hz")}`)}`;
  if (d.look === "dock") return `${cable("M150 204C176 226 186 226 204 218", "live")}${cable("M268 206C296 196 300 120 326 104")}${cable("M272 212C330 214 344 190 352 176")}${cable("M262 228C290 262 306 268 328 268")}${cable("M250 232C250 276 420 300 436 236")}
    ${laptop(46, 104, 116, `<rect class="bk-bar" width="102" height="12"/><path class="bk-bolt" d="M54 18l-10 15h8l-2 11 10-15h-8z"/>`, { deep: 44, lean: 18 })}${name(92, 252, "One cable")}
    ${shadow(240, 236, 44, 7)}${hwSlab(200, 200, 72, 30, 4, 14)}${[0, 1, 2, 3].map(i => `<rect class="hw-port" x="${208 + i * 14}" y="211" width="10" height="7" rx="1.5"/>`).join("")}<circle class="hw-led" cx="266" cy="223" r="1.8"/>${name(238, 182, "Dock")}
    ${monitor(322, 40, 112, 78, `<rect class="bk-line" x="10" y="10" width="60" height="7" rx="2"/><rect class="bk-line" x="10" y="24" width="40" height="7" rx="2"/>`, { stand: 12 })}${monitor(346, 128, 112, 74, `<path class="bk-route" d="M8 40l20-14 18 8 24-22 20 10"/>`, { stand: 12 })}
    ${shadow(366, 288, 56, 6)}${poly("hw-body hw-side", [[310, 280], [414, 280], [414, 286], [310, 286]])}${poly("hw-body hw-top", [[310, 280], [414, 280], [430, 258], [326, 258]])}${[0, 1, 2].map(r => Array.from({ length: 10 }, (_, c) => poly("bk-key", [[320 + c * 9.6 + r * 4.6, 276 - r * 6.4], [327 + c * 9.6 + r * 4.6, 276 - r * 6.4], [330 + c * 9.6 + r * 4.6, 272 - r * 6.4], [323 + c * 9.6 + r * 4.6, 272 - r * 6.4]])).join("")).join("")}
    ${hwSlab(438, 238, 30, 34, 3, 5)}<path class="hw-port" d="M446 262v-14h14v14z"/>${text("bk-sub", 452, 290, "LAN", true)}`;
  if (d.look === "tap") return `${shadow(236, 288, 108, 13)}${hwSlab(150, 176, 170, 106, 12, 20)}${screen(166, 192, 138, 44, text("bk-ui big", 69, 28, "£12.40", true))}${Array.from({ length: 8 }, (_, i) => `<rect class="bk-key" x="${168 + (i % 4) * 35}" y="${246 + Math.floor(i / 4) * 15}" width="29" height="10" rx="2.5"/>`).join("")}${name(238, 306, "Card reader")}
    ${g(266, 142, waves(0, 0), 1)}<g transform="rotate(-16 250 84)">${hwSlab(172, 52, 156, 62, 12, 8)}${screen(184, 59, 132, 48, `<rect class="bk-paycard" x="24" y="8" width="84" height="32" rx="4"/><path class="bk-paystripe" d="M24 18h84"/><circle class="bk-flash2" cx="96" cy="32" r="4"/>`)}</g>
    <path class="bk-dim" d="M350 122v36M343 122h14M343 158h14"/>${text("bk-tag warn", 366, 145, "a few cm")}`;
  if (d.look === "hotspot") return `${handset(34, 66, 196, 190, `<rect class="bk-map" width="182" height="166"/><path class="bk-road" d="M-4 50L80 66 190 30M80 66L64 170"/><path class="bk-tile" d="M91 0v166M0 83h182"/><rect class="bk-bar" y="52" width="182" height="60"/><path class="bk-nosim" d="M50 68h14l8 8v22H50zM44 62l34 42"/>${text("bk-ui big", 90, 88, "No SIM")}`)}${name(132, 290, "Tablet")}
    ${handset(338, 52, 104, 204, `<rect class="bk-desk" width="90" height="180"/>${[0, 1, 2, 3].map(i => `<rect class="bk-bar4" x="${19 + i * 14}" y="${66 - i * 11}" width="10" height="${14 + i * 11}" rx="1.5"/>`).join("")}${text("bk-ui big", 45, 108, "4G", true)}<g transform="translate(45,150)"><circle class="bk-me" r="4"/><path class="bk-wave" d="M-10-8a13 13 0 0 0 0 16M10-8a13 13 0 0 1 0 16"/></g>`)}${name(390, 290, "Phone")}${g(278, 156, `${[0, 14, 28].map(x => `<path class="bk-wave" d="M${20 - x}-${10 + x / 2}q-${7 + x / 3} ${10 + x / 2} 0 ${20 + x}"/>`).join("")}`)}`;
  if (d.look === "mast") return `<path class="bk-ground" d="M0 262q120-14 240-6t240-34v98H0z"/>${barn(34, 146)}${dish(186, 138, 0.8, 180)}
    ${shadow(420, 234, 34, 6)}<path class="bk-lattice" d="M402 234L416 84h8L438 234M405 206l28-24M435 206l-28-24M409 172l20-20M431 172l-20-20M412 142l16-18M428 142l-16-18M404 206h32M408 172h24M412 142h17"/><rect class="hw-body hw-top" x="406" y="88" width="8" height="26" rx="2"/><rect class="hw-body hw-top" x="426" y="88" width="8" height="26" rx="2"/>${glow("red", 420, 76, 6)}${name(420, 258, "Mast")}
    ${g(388, 102, `<path class="bk-wave" d="M-2-12a18 18 0 0 0 0 24M-13-19a28 28 0 0 0 0 38M-24-26a38 38 0 0 0 0 52"/>`)}<path class="bk-beam" d="M222 134L350 108"/>${text("bk-ui huge warn", 284, 92, "4 km", true)}`;
  if (d.look === "sky") return `${stars([[40, 60], [96, 44], [150, 84], [206, 52], [250, 30], [300, 112], [352, 26], [448, 40], [460, 128], [384, 158], [230, 118], [58, 108], [424, 190], [330, 66]])}<path class="bk-ground" d="M0 276q140-16 260-6t220-12v62H0z"/>${barn(24, 168)}
    ${shadow(262, 272, 34, 6)}${dish(258, 224, 1.25, 142)}${name(262, 298, "Dish")}
    <path class="bk-beam" d="M300 188L372 110"/>${g(396, 84, `<path class="hw-line" d="M-26 0h52"/>${[-58, 26].map(x => `<rect class="bk-solar" x="${x}" y="-11" width="32" height="22"/><path class="bk-solarline" d="M${x + 8}-11v22M${x + 16}-11v22M${x + 24}-11v22M${x} 0h32"/>`).join("")}${hwSlab(-12, -13, 24, 26, 3, 6)}<path class="bk-dish" d="M-9 16a10 7 0 0 0 18 0z"/>`, 1, "", -24)}${name(398, 146, "Satellite")}`;
  if (d.look === "miles") return `<path class="bk-ground" d="M0 236q120-10 240-4t240-6v94H0z"/><path class="bk-wayroad" d="M92 252C170 290 280 238 378 254"/><path class="bk-waydash" d="M92 252C170 290 280 238 378 254"/>
    ${block(34, 164, 112, 74, 3, 2, 5)}${name(96, 296, "Studio")}${block(330, 74, 96, 166, 3, 6)}${name(378, 296, "Head office")}<g class="bk-dev">${hw("server", 298, 212, 1.05)}</g>${text("bk-sub", 276, 176, "File server", true)}
    ${text("bk-ui huge warn", 243, 128, "60 miles", true)}<path class="bk-dim" d="M164 142h158M164 136v12M322 136v12"/>`;
  if (d.look === "disks") return `<path class="bk-zone" d="M20 46h440v58H20z"/>${text("bk-tag small", 34, 80, "Office network")}${hw("switch", 250, 74, 0.9)}${hw("pc", 338, 74, 0.8)}${hw("laptop", 412, 74, 0.8)}
    ${cable("M112 178C170 178 180 206 226 208", "live")}${cable("M112 256C170 258 180 232 226 226", "live")}${hw("server", 92, 168, 1.35)}${hw("server", 92, 252, 1.35)}${name(92, 310, "Editing servers")}
    ${shadow(338, 268, 126, 12)}${hwSlab(222, 156, 214, 104, 5, 20)}${Array.from({ length: 12 }, (_, i) => `<g transform="translate(${234 + (i % 6) * 32},${168 + Math.floor(i / 6) * 42})"><rect class="hw-port" width="27" height="36" rx="2"/><path class="hw-line" d="M6 9h15"/><circle class="hw-led" cx="21" cy="29" r="1.8"/></g>`).join("")}${name(330, 288, "Shared disks")}`;
  // OLED: a dark room, a lit shape on a black screen, and a close look at the pixels making their own light.
  return `${shadow(190, 272, 120, 11)}<path class="hw-body hw-top" d="M130 270h112l10-12h-100z"/><path class="hw-body" d="M178 238h24v22h-24z"/>${hwSlab(38, 60, 296, 180, 4, 5)}<rect class="bk-black" x="43" y="65" width="286" height="170"/><circle class="bk-moonglow" cx="142" cy="136" r="46"/><circle class="bk-moon" cx="142" cy="136" r="36"/><path class="bk-crater" d="M128 122a6 6 0 1 0 .1 0M152 142a8 8 0 1 0 .1 0M134 150a4 4 0 1 0 .1 0"/>
    <path class="bk-callout" d="M176 124L364 96M176 150L364 248"/><circle class="bk-lens" cx="384" cy="172" r="78"/><svg x="308" y="96" width="152" height="152" viewBox="0 0 152 152"><clipPath id="bk-px"><circle cx="76" cy="76" r="74"/></clipPath><g clip-path="url(#bk-px)"><rect class="bk-black" width="152" height="152"/>${Array.from({ length: 25 }, (_, i) => { const cx = i % 5, cy = Math.floor(i / 5), on = cx + cy < 4; return `<g transform="translate(${6 + cx * 29},${6 + cy * 29})" class="bk-px${on ? " on" : ""}"><rect class="r" width="7" height="23" rx="2"/><rect class="g" x="8.5" width="7" height="23" rx="2"/><rect class="b" x="17" width="7" height="23" rx="2"/></g>`; }).join("")}</g></svg>${name(384, 276, "Its pixels")}`;
}

export const stage = d => room("kt-svg", d.seen, d.place, scene(d));

function facts(d) {
  return `<div class="kt-status" aria-label="What you can see">
    <p class="eyebrow">${esc(d.ref)}</p>
    ${d.facts.map(f => `<div class="kt-fact ${f.warn ? "is-warn" : ""}"><span>${esc(f.name)}</span><b>${esc(f.value)}</b></div>`).join("")}
  </div>`;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const requests = lab.requests || [];
  const closed = new Set(solved.filter(id => requests.some(d => d.id === id)));
  let current = requests.find(d => !closed.has(d.id))?.id || requests[0]?.id;
  let last = null;
  let aim = null;
  const ladder = hintLadder(root, () => { panel(); }, id => { aim = requests.find(d => d.id === id)?.move || null; panel(); });

  root.innerHTML = `<div class="kt-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <div class="kt-tabs" role="tablist" aria-label="Requests"></div>
    <section class="panel kt-grid" aria-labelledby="kt-h">
      <div><h2 id="kt-h" class="sr-only">The request</h2><div id="kt-stage"></div><div id="kt-said"></div></div>
      <div class="kt-col"><div id="kt-status"></div>
        <p class="muted kt-ask">What does this one need?</p>
        <div class="kt-moves" id="kt-moves"></div>
        <div id="kt-hint"></div>
        <div id="kt-result" aria-live="polite"></div>
      </div>
    </section>
  </div>`;

  const request = () => requests.find(d => d.id === current);
  const tabs = () => {
    root.querySelector(".kt-tabs").innerHTML = requests.map(d => {
      const on = d.id === current, ok = closed.has(d.id);
      return `<button type="button" class="kt-tab ${on ? "on" : ""} ${ok ? "ok" : ""}" role="tab" aria-selected="${on}" data-request="${esc(d.id)}">${ok ? '<span aria-hidden="true">✓ </span>' : ""}${esc(d.ref)}</button>`;
    }).join("");
  };
  const panel = () => {
    const d = request(); if (!d) return;
    tabs();
    root.querySelector("#kt-stage").innerHTML = stage(d);
    root.querySelector("#kt-said").innerHTML = `<p class="kt-said"><b>${esc(d.ref)}</b> ${esc(d.said)}</p>`;
    root.querySelector("#kt-status").innerHTML = facts(d);
    root.querySelector("#kt-moves").innerHTML = PICKS.map(m => `<button type="button" class="kt-move ${aim === m.id ? "aim" : ""} ${last && last.request === d.id && last.id === m.id ? (last.right ? "ok" : "bad") : ""}" data-move="${m.id}">${esc(m.name)}</button>`).join("");
    root.querySelector("#kt-hint").innerHTML = closed.has(d.id) ? "" : ladder(d);
    const box = root.querySelector("#kt-result");
    if (closed.has(d.id) && !(last && last.request === d.id)) box.innerHTML = `<div class="pcf-card"><h3>Already sorted</h3><p>${esc(d.fix)}</p></div>`;
    else if (last && last.request === d.id) box.innerHTML = `<div class="pcf-card ${last.right ? "" : "fault"}"><span class="eyebrow">${esc(last.right ? "That's the one" : "Not this")}</span><h3>${esc(last.title)}</h3><p>${esc(last.text)}</p></div>`;
    else box.innerHTML = `<p class="muted">Look at the picture, then the notes. Pick what it needs.</p>`;
    const prog = progress(requests, [...closed]);
    if (prog.finished) box.insertAdjacentHTML("beforeend", `<p class="pcf-sum">All ${prog.total} requests sorted.</p>`);
  };
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-request]");
    if (tab && root.contains(tab)) { current = tab.dataset.request; last = null; aim = null; panel(); return; }
    const b = e.target.closest("[data-move]");
    if (!b || !root.contains(b)) return;
    const d = request(); const r = judge(d, b.dataset.move); if (!r) return;
    last = { ...r, request: d.id }; aim = null;
    if (r.right && !closed.has(d.id)) {
      closed.add(d.id); onPart(d.id);
      if (progress(requests, [...closed]).finished) onComplete();
    }
    panel();
  });
  panel();
}
