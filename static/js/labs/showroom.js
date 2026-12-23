// Kit out the new office (15 Dec): each request is on the bench. You look at what they need,
// then choose the kit. A wrong choice says why it does not fit. Pure judge/progress; tests/showroom.test.mjs.
import { hintLadder } from "./hints.js";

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

function scene(d) {
  if (d.look === "angles") return `
    <rect class="kt-bezel" x="150" y="44" width="260" height="156" rx="12"/>
    <rect class="kt-screen" x="164" y="58" width="232" height="128" rx="4"/>
    <rect class="kt-photo" x="176" y="70" width="208" height="104"/>
    <rect class="kt-swatch" x="248" y="90" width="64" height="64" rx="6"/>
    <rect class="kt-stand" x="262" y="200" width="36" height="22"/>
    <rect class="kt-foot" x="228" y="222" width="104" height="8" rx="2"/>
    <path class="kt-sight" d="M78 150 L164 110"/>
    <circle class="kt-head" cx="58" cy="158" r="14"/>
    <text class="kt-k kt-mid" x="58" y="196">side</text>
    <path class="kt-sight" d="M482 150 L396 110"/>
    <circle class="kt-head" cx="502" cy="158" r="14"/>
    <text class="kt-k kt-mid" x="502" y="196">front</text>
    <g class="kt-read" transform="translate(36,258)">
      <rect width="220" height="108" rx="12"/>
      <text class="kt-k" x="16" y="28">FROM THE FRONT</text>
      <rect class="kt-swatch" x="16" y="44" width="44" height="44" rx="6"/>
      <text class="kt-u" x="72" y="72">true colour</text>
    </g>
    <g class="kt-read" transform="translate(300,258)">
      <rect width="224" height="108" rx="12"/>
      <text class="kt-k" x="16" y="28">FROM THE SIDE</text>
      <rect class="kt-swatch" x="16" y="44" width="44" height="44" rx="6"/>
      <text class="kt-u" x="72" y="72">must match</text>
    </g>`;
  if (d.look === "blur") return `
    <rect class="kt-bezel" x="28" y="52" width="330" height="210" rx="12"/>
    <rect class="kt-screen" x="42" y="66" width="302" height="182" rx="4"/>
    <text class="kt-k" x="58" y="92">FOOTAGE SCROLLING</text>
    <g class="kt-ghost">
      <rect class="kt-g1" x="86" y="128" width="100" height="78" rx="8"/>
      <rect class="kt-g2" x="118" y="122" width="100" height="84" rx="8"/>
      <rect class="kt-g3" x="152" y="116" width="100" height="90" rx="8"/>
      <rect class="kt-solid" x="196" y="110" width="100" height="96" rx="8"/>
    </g>
    <g class="kt-read" transform="translate(376,72)">
      <rect width="156" height="168" rx="12"/>
      <text class="kt-k" x="16" y="32">REDRAWS</text>
      <text class="kt-n" x="16" y="84">60</text>
      <text class="kt-u" x="16" y="114">times a second</text>
      <text class="kt-warn" x="16" y="146">smeared</text>
    </g>`;
  if (d.look === "dock") return `
    <rect class="kt-bezel" x="20" y="64" width="132" height="88" rx="8"/>
    <rect class="kt-screen" x="30" y="74" width="112" height="68" rx="3"/>
    <rect class="kt-base" x="8" y="152" width="156" height="14" rx="3"/>
    <path class="kt-cable" d="M164 142 H248"/>
    <text class="kt-warn kt-end" x="242" y="126">one cable</text>
    <text class="kt-u" x="20" y="196">it also charges</text>
    <rect class="kt-dock" x="248" y="88" width="52" height="120" rx="8"/>
    <rect class="kt-slot" x="260" y="108" width="28" height="8" rx="2"/>
    <rect class="kt-slot" x="260" y="132" width="28" height="8" rx="2"/>
    <rect class="kt-slot" x="260" y="164" width="28" height="8" rx="2"/>
    <rect class="kt-slot" x="260" y="184" width="28" height="8" rx="2"/>
    <path class="kt-out" d="M300 112 H340 V58 H360"/>
    <path class="kt-out" d="M300 136 H340 V128 H360"/>
    <path class="kt-out" d="M300 186 H360"/>
    <path class="kt-out" d="M300 188 H340 V236 H360"/>
    <rect class="kt-bezel" x="360" y="36" width="172" height="44" rx="4"/>
    <rect class="kt-screen" x="368" y="42" width="156" height="32"/>
    <text class="kt-u" x="378" y="64">screen</text>
    <rect class="kt-bezel" x="360" y="106" width="172" height="44" rx="4"/>
    <rect class="kt-screen" x="368" y="112" width="156" height="32"/>
    <text class="kt-u" x="378" y="134">screen</text>
    <rect class="kt-base" x="360" y="164" width="172" height="36" rx="4"/>
    <text class="kt-u" x="378" y="188">keyboard</text>
    <rect class="kt-portbox" x="360" y="216" width="172" height="40" rx="6"/>
    <text class="kt-u" x="378" y="242">wired network</text>`;
  if (d.look === "tap") return `
    <rect class="kt-phone" x="214" y="28" width="132" height="168" rx="18"/>
    <rect class="kt-screen" x="226" y="46" width="108" height="132" rx="6"/>
    <text class="kt-k kt-mid" x="280" y="118">phone</text>
    <path class="kt-gap" d="M196 206 V188 H364 V206"/>
    <text class="kt-warn kt-mid" x="280" y="230">a few cm</text>
    <rect class="kt-bezel" x="176" y="248" width="208" height="112" rx="12"/>
    <rect class="kt-screen" x="192" y="264" width="176" height="48" rx="4"/>
    <text class="kt-k" x="208" y="294">PAY</text>
    <path class="kt-arc" d="M248 328 q32 -14 64 0"/>
    <path class="kt-arc" d="M236 340 q44 -20 88 0"/>`;
  if (d.look === "hotspot") return `
    <rect class="kt-phone kt-wide" x="36" y="56" width="180" height="250" rx="18"/>
    <rect class="kt-screen" x="50" y="74" width="152" height="214" rx="6"/>
    <text class="kt-k" x="66" y="120">TABLET</text>
    <text class="kt-n" x="66" y="176">no</text>
    <text class="kt-warn" x="66" y="210">SIM</text>
    <path class="kt-share" d="M216 180 H330"/>
    <path class="kt-share" d="M314 168 L334 180 L314 192"/>
    <text class="kt-warn kt-mid" x="274" y="160">shares data</text>
    <rect class="kt-phone" x="344" y="64" width="150" height="234" rx="18"/>
    <rect class="kt-screen" x="358" y="82" width="122" height="198" rx="6"/>
    <text class="kt-k" x="374" y="118">PHONE</text>
    <g class="kt-bars">
      <rect x="378" y="196" width="16" height="28"/>
      <rect x="402" y="184" width="16" height="40"/>
      <rect x="426" y="168" width="16" height="56"/>
      <rect x="450" y="152" width="16" height="72"/>
    </g>
    <text class="kt-u" x="374" y="250">has signal</text>`;
  if (d.look === "mast") return `
    <path class="kt-roof" d="M36 168 L120 108 L204 168"/>
    <rect class="kt-bldg" x="48" y="168" width="144" height="120"/>
    <rect class="kt-door" x="96" y="228" width="40" height="60"/>
    <text class="kt-k kt-mid" x="120" y="200">SHOP</text>
    <path class="kt-dishface" d="M148 132 q26 16 2 34"/>
    <path class="kt-wave" d="M200 168 q50 -28 100 0 q50 28 100 0"/>
    <path class="kt-wave" d="M200 186 q50 -22 100 0 q50 22 100 0"/>
    <text class="kt-n kt-mid" x="330" y="92">4 km</text>
    <rect class="kt-tower" x="456" y="96" width="16" height="192"/>
    <rect class="kt-tower" x="432" y="88" width="64" height="10"/>
    <circle class="kt-led" cx="464" cy="72" r="7"/>
    <text class="kt-k kt-mid" x="464" y="312">MAST</text>
    <line class="kt-dead" x1="48" y1="340" x2="180" y2="340"/>
    <line class="kt-dead" x1="96" y1="322" x2="132" y2="358"/>
    <line class="kt-dead" x1="132" y1="322" x2="96" y2="358"/>
    <text class="kt-u" x="196" y="346">no cable to the site</text>`;
  if (d.look === "sky") return `
    <path class="kt-dishface" d="M48 186 q70 -24 140 0"/>
    <line class="kt-stem" x1="118" y1="184" x2="118" y2="236"/>
    <line class="kt-stem" x1="80" y1="236" x2="156" y2="236"/>
    <line class="kt-beam" x1="150" y1="164" x2="400" y2="64"/>
    <rect class="kt-sat" x="400" y="44" width="56" height="28" rx="4"/>
    <rect class="kt-panel" x="344" y="52" width="56" height="12"/>
    <rect class="kt-panel" x="456" y="52" width="56" height="12"/>
    <text class="kt-k" x="344" y="36">SATELLITE</text>
    <g class="kt-read" transform="translate(200,268)">
      <rect width="280" height="88" rx="12"/>
      <text class="kt-k" x="16" y="30">WHAT IT NEEDS</text>
      <text class="kt-warn" x="16" y="62">a view of the sky</text>
    </g>`;
  if (d.look === "miles") return `
    <rect class="kt-bldg" x="36" y="120" width="150" height="140"/>
    <rect class="kt-win a" x="52" y="140" width="48" height="32"/>
    <rect class="kt-win b" x="112" y="140" width="48" height="32"/>
    <rect class="kt-win c" x="52" y="184" width="108" height="40"/>
    <text class="kt-k kt-mid" x="111" y="286">STUDIO</text>
    <rect class="kt-bldg" x="390" y="72" width="130" height="188"/>
    <rect class="kt-win" x="406" y="92" width="28" height="22"/>
    <rect class="kt-win" x="444" y="92" width="28" height="22"/>
    <rect class="kt-win" x="482" y="92" width="22" height="22"/>
    <rect class="kt-win" x="406" y="126" width="28" height="22"/>
    <rect class="kt-win" x="444" y="126" width="28" height="22"/>
    <rect class="kt-win" x="482" y="126" width="22" height="22"/>
    <rect class="kt-win" x="406" y="160" width="28" height="22"/>
    <rect class="kt-win" x="444" y="160" width="28" height="22"/>
    <rect class="kt-win" x="482" y="160" width="22" height="22"/>
    <text class="kt-k kt-mid" x="455" y="286">HEAD OFFICE</text>
    <path class="kt-link" d="M186 190 H390"/>
    <rect class="kt-pill" x="214" y="164" width="132" height="44" rx="22"/>
    <text class="kt-big kt-mid" x="280" y="193">60 miles</text>`;
  if (d.look === "disks") return `
    <rect class="kt-office" x="36" y="36" width="210" height="52" rx="8"/>
    <text class="kt-k" x="52" y="68">OFFICE NETWORK</text>
    <rect class="kt-server" x="48" y="140" width="72" height="130" rx="6"/>
    <rect class="kt-bay" x="62" y="156" width="44" height="10"/>
    <rect class="kt-bay" x="62" y="174" width="44" height="10"/>
    <rect class="kt-bay" x="62" y="192" width="44" height="10"/>
    <circle class="kt-led" cx="70" cy="248" r="5"/>
    <rect class="kt-server" x="150" y="140" width="72" height="130" rx="6"/>
    <rect class="kt-bay" x="164" y="156" width="44" height="10"/>
    <rect class="kt-bay" x="164" y="174" width="44" height="10"/>
    <rect class="kt-bay" x="164" y="192" width="44" height="10"/>
    <circle class="kt-led" cx="172" cy="248" r="5"/>
    <path class="kt-store" d="M120 190 H300"/>
    <path class="kt-store" d="M222 190 H300"/>
    <rect class="kt-shelf" x="300" y="150" width="220" height="100" rx="8"/>
    <rect class="kt-bay" x="318" y="170" width="36" height="60"/>
    <rect class="kt-bay" x="362" y="170" width="36" height="60"/>
    <rect class="kt-bay" x="406" y="170" width="36" height="60"/>
    <rect class="kt-bay" x="450" y="170" width="36" height="60"/>
    <text class="kt-warn kt-mid" x="410" y="290">storage only</text>
    <text class="kt-u" x="48" y="300">two editing servers</text>`;
  return `
    <rect class="kt-room" x="28" y="48" width="330" height="250" rx="16"/>
    <rect class="kt-oled" x="52" y="70" width="282" height="180" rx="4"/>
    <circle class="kt-lit" cx="150" cy="150" r="32"/>
    <text class="kt-onlit kt-mid" x="150" y="156">lit</text>
    <text class="kt-off" x="200" y="220">pixels off</text>
    <g class="kt-read" transform="translate(376,80)">
      <rect width="156" height="150" rx="12"/>
      <text class="kt-k" x="16" y="32">BACKLIGHT</text>
      <text class="kt-n" x="16" y="84">none</text>
      <text class="kt-u" x="16" y="116">each pixel</text>
      <text class="kt-u" x="16" y="136">makes its light</text>
    </g>`;
}

function stage(d) {
  return `<svg class="kt-svg" viewBox="0 0 560 400" role="img" aria-label="${esc(d.seen)}">
    <rect class="kt-mat" width="560" height="400"/>
    <text class="kt-cap" x="24" y="26">${esc(d.place)}</text>
    ${scene(d)}
  </svg>`;
}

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
