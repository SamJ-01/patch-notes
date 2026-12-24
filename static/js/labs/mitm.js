// "Man in the middle" (29 Nov; course weeks 6 and 12): ARP spoofing, watched. An office PC, a switch, the gateway and an
// attacker's laptop on one network. Frames travel the wires (wire.js). Forged ARP replies rewrite the PC's and the
// gateway's ARP caches, and the PC's traffic bends through the attacker. Read `arp -a` (Windows 10 layout) to spot it,
// see what happens when the attacker stops forwarding, then turn on Dynamic ARP Inspection and watch the forged
// replies stop at the switch. Defender's view. Pure rules are tested in tests/mitm.test.mjs; mount() draws.
import { hw } from "../hw.js";
import { stream } from "../wire.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const HOSTS = {
  pc: { ip: "192.168.1.20", mac: "3c-52-82-1a-07-20", name: "Office PC" },
  gw: { ip: "192.168.1.1", mac: "00-1d-a1-6e-40-01", name: "Gateway" },
  att: { ip: "192.168.1.66", mac: "a4-bb-6d-90-11-66", name: "Attacker's laptop" },
};
const { pc, gw, att } = HOSTS;

export const start = () => ({ pcArp: { [gw.ip]: gw.mac, [att.ip]: att.mac }, gwArp: { [pc.ip]: pc.mac, [att.ip]: att.mac }, forward: true, dai: false });
export const poisoned = s => s.pcArp[gw.ip] === att.mac || s.gwArp[pc.ip] === att.mac;

// The attacker sends two forged replies: to the PC "192.168.1.1 is at my MAC", to the gateway "192.168.1.20 is at my MAC".
// With Dynamic ARP Inspection the switch checks each reply against its DHCP snooping table and drops both.
export function spoof(s) {
  if (s.dai) return { state: s, dropped: true };
  return { state: { ...s, pcArp: { ...s.pcArp, [gw.ip]: att.mac }, gwArp: { ...s.gwArp, [pc.ip]: att.mac } }, dropped: false };
}
// Clear both caches (arp -d * on the PC, clear arp-cache on the router). Each asks again and the real owners answer.
export const flush = s => ({ ...s, pcArp: { [gw.ip]: gw.mac }, gwArp: { [pc.ip]: pc.mac } });

// The PC visits a website: where its frames go and back. A frame goes to whichever MAC the sender's cache holds for
// the next hop. The attacker's laptop passes frames on only if forwarding is on; otherwise they stop there.
export function browse(s) {
  const out = ["pc", "sw"], back = [];
  let reached = false, delivered = false;
  if (s.pcArp[gw.ip] === att.mac) { out.push("att"); if (s.forward) out.push("sw", "gw", "net"); }
  else out.push("gw", "net");
  if (out.at(-1) === "net") {
    reached = true;
    back.push("net", "gw", "sw");
    if (s.gwArp[pc.ip] === att.mac) { back.push("att"); if (s.forward) back.push("sw", "pc"); }
    else back.push("pc");
    delivered = back.at(-1) === "pc";
  }
  return { out, back, reached, delivered, seen: out.includes("att") || back.includes("att") };
}

// `arp -a` as Windows 10 prints it for the PC's interface (index 0xb), with the broadcast and an IGMP multicast entry
// Windows adds by itself. rows carries each data line's IP so the page can let the learner pick one.
export function arpA(s) {
  const rows = [...Object.entries(s.pcArp).map(([ip, mac]) => [ip, mac, "dynamic"]),
    ["192.168.1.255", "ff-ff-ff-ff-ff-ff", "static"], ["224.0.0.22", "01-00-5e-00-00-16", "static"]]
    .sort((a, b) => a[0].split(".").map(Number).reduce((x, y) => x * 256 + y) - b[0].split(".").map(Number).reduce((x, y) => x * 256 + y));
  return {
    head: `Interface: ${pc.ip} --- 0xb\n  Internet Address      Physical Address      Type`,
    rows: rows.map(([ip, mac, type]) => ({ ip, line: `  ${ip.padEnd(22)}${mac.padEnd(22)}${type}` })),
  };
}

// What choosing a line of arp -a tells you. right only when the cache is poisoned and the line is the gateway's.
export function spotNote(s, ip) {
  const bad = s.pcArp[gw.ip] === att.mac;
  if (!bad) return { right: false, text: "Nothing is wrong yet: every address has its own physical address. Send the forged replies first, then look again." };
  if (ip === gw.ip) return { right: true, text: "192.168.1.1, your gateway, now has the same physical address as 192.168.1.66. Two IP addresses on one MAC, and one of them is the way out to the internet: that traffic is going to the other laptop." };
  return { right: false, text: ({
    [att.ip]: "That's the other laptop's own entry: its IP with its own MAC looks normal. The clue is that the same MAC appears on another line too.",
    "192.168.1.255": "The broadcast address always maps to ff-ff-ff-ff-ff-ff, and Windows set it itself (static). Nothing changed it.",
    "224.0.0.22": "A multicast address Windows adds for IGMP. Its MAC is worked out from the IP, so ARP replies don't change it.",
  })[ip] || "Look for one physical address used by two IP addresses." };
}

// Which objectives the learner's actions meet. history: { type: "browse", ...browse(), poisoned, forward, dai },
// { type: "spoof", dropped }, { type: "spot", right }.
export function judge(history) {
  const b = history.filter(h => h.type === "browse");
  const dropAt = history.findIndex(h => h.type === "spoof" && h.dropped);
  return {
    normal: b.some(h => !h.poisoned && h.delivered && !h.seen),
    poison: b.some(h => h.poisoned && h.forward && h.delivered && h.seen),
    spot: history.some(h => h.type === "spot" && h.right),
    outage: b.some(h => h.poisoned && !h.forward && !h.delivered),
    defend: dropAt >= 0 && history.slice(dropAt).some(h => h.type === "browse" && h.dai && h.delivered && !h.seen),
  };
}

// The guided route (30 Nov): the set-up actions "Do this step for me" runs for an objective from the current state, and
// the press it leaves to the learner (browse, or the arp line to choose). Pure; tested to meet each objective.
export function planActs(id, s) {
  const acts = [], set = (k, v) => { if (!!s[k] !== v) acts.push(k); };
  if (id === "normal") { if (poisoned(s)) acts.push("flush"); return { acts, last: "browse" }; }
  if (id === "poison" || id === "spot" || id === "outage") {
    set("dai", false); set("forward", id !== "outage");
    if (!poisoned(s)) acts.push("spoof");
    return id === "spot" ? { acts: [...acts, "arp"], last: "row" } : { acts, last: "browse" };
  }
  if (id === "defend") { set("dai", true); acts.push("flush", "spoof"); return { acts, last: "browse" }; }
  return { acts, last: null };
}

// Where each device sits and the wires between them (viewBox 0 0 600 270).
const AT = { pc: [80, 140], sw: [300, 140], gw: [510, 140], net: [510, 42], att: [300, 236] };
const WIRE = { "pc-sw": "M112 146H272", "sw-gw": "M328 146H482", "gw-net": "M510 118V66", "sw-att": "M300 160V210" };
const wireId = (a, b) => WIRE[`${a}-${b}`] ? `${a}-${b}` : `${b}-${a}`;
const reverse = d => {  // these wires are single straight lines: swap their ends
  const m = d.match(/^M([\d.]+) ([\d.]+)([HV])([\d.]+)$/);
  return m[3] === "H" ? `M${m[4]} ${m[2]}H${m[1]}` : `M${m[1]} ${m[4]}V${m[2]}`;
};

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), history = [];
  let s = start(), busy = false, finished = lab.tasks.every(t => done.has(t.id)), shown = null, picked = null;
  root.innerHTML = `<div class="mm-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel mm-main" aria-labelledby="mm-h"><h2 id="mm-h">The office network</h2>
      <div class="mm-grid">
        <svg class="mm-net" viewBox="0 0 600 270" aria-hidden="true">
          ${Object.entries(WIRE).map(([id, d]) => `<path class="mm-wire" id="mm-${id}" d="${d}"/><path class="mm-rev" id="mm-${id}-r" d="${reverse(d)}"/>`).join("")}
          <g>${hw("pc", ...AT.pc, 1.1)}<text class="tap-lbl" x="${AT.pc[0] + 22}" y="186">Office PC .20</text></g>
          <g>${hw("switch", ...AT.sw, 1.1)}<text class="tap-lbl" x="${AT.sw[0] - 44}" y="114">Switch</text><g class="mm-shield" id="mm-shield"><circle cx="336" cy="120" r="13"/><text x="336" y="124">DAI</text></g></g>
          <g>${hw("router", ...AT.gw, 1.05)}<text class="tap-lbl" x="${AT.gw[0]}" y="186">Gateway .1</text></g>
          <g>${hw("cloud", ...AT.net, 0.9)}<text class="tap-lbl" x="${AT.net[0] - 84}" y="46">Internet</text></g>
          <g class="mm-attacker" id="mm-att">${hw("attacker", ...AT.att, 0.95)}<text class="tap-lbl" x="${AT.att[0] + 100}" y="246">Laptop .66</text></g>
          <g id="mm-fly"></g>
        </svg>
        <div class="mm-side">
          <div class="mm-ctl"><h3>Office PC</h3><div class="row"><button type="button" class="btn brand" data-act="browse">Visit a website</button><button type="button" class="btn ghost cmd" data-act="arp">arp -a</button></div></div>
          <div class="mm-ctl mm-bad"><h3>The other laptop</h3><div class="row"><button type="button" class="btn ghost" data-act="spoof">Send forged ARP replies</button>
            <button type="button" class="mm-tog" data-act="forward" aria-pressed="true">Forward traffic <em>On</em></button></div></div>
          <div class="mm-ctl mm-good"><h3>Switch and router</h3><div class="row"><button type="button" class="mm-tog" data-act="dai" aria-pressed="false">Dynamic ARP Inspection <em>Off</em></button>
            <button type="button" class="btn ghost" data-act="flush">Clear the ARP caches</button></div></div>
        </div>
      </div>
      <div class="mm-tables" id="mm-tables"></div>
      <div class="mm-log" id="mm-log" aria-live="polite"></div>
      <div class="mm-arp" id="mm-arp" hidden></div>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="mm-n"></span></div><ol class="sq-tasks" id="mm-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real network</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q), NS = "http://www.w3.org/2000/svg";
  const name = mac => Object.values(HOSTS).find(h => h.mac === mac);
  let lastTables = null;

  const drawTables = () => {
    const card = (title, arp, owner) => `<div class="mm-table"><h3>${title}</h3><table><thead><tr><th scope="col">IP address</th><th scope="col">Physical address</th></tr></thead><tbody>${Object.entries(arp).map(([ip, mac]) => {
      const bad = mac === att.mac && ip !== att.ip, changed = lastTables && lastTables[owner][ip] !== mac;
      return `<tr class="${bad ? "bad" : ""}${changed ? " changed" : ""}"><td class="mono">${ip}</td><td class="mono">${mac}<small>${esc(name(mac)?.name || "")}${bad ? " ⚠ wrong" : ""}</small></td></tr>`;
    }).join("")}</tbody></table></div>`;
    $("#mm-tables").innerHTML = card("Office PC's ARP cache", s.pcArp, "pcArp") + card("Gateway's ARP cache", s.gwArp, "gwArp");
    lastTables = { pcArp: { ...s.pcArp }, gwArp: { ...s.gwArp } };
    root.querySelectorAll(".mm-tog").forEach(b => { const on = !!s[b.dataset.act]; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); b.querySelector("em").textContent = on ? "On" : "Off"; });
    $("#mm-shield").classList.toggle("on", s.dai);
    $("#mm-att").classList.toggle("lurk", poisoned(s));
  };
  const log = (html, tone = "") => { $("#mm-log").innerHTML = `<p class="${tone}">${html}</p>`; };
  // "Do this step for me": run the set-up for this objective, then leave its deciding press to the learner.
  const doStep = async id => {
    if (busy) return;
    const p = planActs(id, s);
    for (const a of p.acts) { await act(a); if (!root.isConnected) return; }
    const target = p.last === "row" ? root.querySelector(`.mm-row[data-ip="${gw.ip}"]`) : root.querySelector('[data-act="browse"]');
    target?.focus(); target?.scrollIntoView?.({ block: "nearest" });
    log(p.last === "row" ? "Set up: the caches are poisoned and arp -a is open. Choose the line that gives it away." : "Set up for this objective. Now press Visit a website.");
  };
  const ladder = hintLadder(root, () => drawTasks(), doStep);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(history);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#mm-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#mm-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Two IPs, one MAC. Now you know what to look for.", 5000); }
  };
  const drawArp = () => {
    if (!shown) { $("#mm-arp").hidden = true; return; }
    const a = arpA(s), note = picked && spotNote(s, picked);
    $("#mm-arp").hidden = false;
    $("#mm-arp").innerHTML = `<p class="mm-arp-q">Which line gives the attack away? Choose it.</p>
      <div class="mm-term" role="group" aria-label="arp -a output"><div class="mm-term-l">C:\\Users\\reception&gt; arp -a</div><div class="mm-term-l">&nbsp;</div><div class="mm-term-l">${esc(a.head).replace("\n", "</div><div class=\"mm-term-l\">")}</div>
      ${a.rows.map(r => `<button type="button" class="mm-term-l mm-row${picked === r.ip ? (note.right ? " right" : " wrong") : ""}" data-ip="${r.ip}" aria-label="Line for ${r.ip}">${esc(r.line)}</button>`).join("")}</div>
      ${note ? `<p class="mm-note ${note.right ? "good" : ""}">${esc(note.text)}</p>` : ""}`;
  };

  // Send one chip along a list of devices, hop by hop. stopAt: device index where it is dropped (DAI).
  async function travel(hops, cls, label, stopAt = -1) {
    const fly = $("#mm-fly"); if (!fly) return;
    const g = document.createElementNS(NS, "g"); g.setAttribute("class", `mm-chip ${cls}`);
    const w = Math.max(44, label.length * 6.6 + 14);
    g.innerHTML = `<rect x="${-w / 2}" y="-10" width="${w}" height="20" rx="5"/><text y="4">${esc(label)}</text>`;
    fly.append(g);
    for (let i = 0; i + 1 < hops.length; i++) {
      const id = wireId(hops[i], hops[i + 1]), fwd = id === `${hops[i]}-${hops[i + 1]}`;
      const path = $(`#mm-${id}${fwd ? "" : "-r"}`); if (!path) break;
      await stream(path, [g], { ms: 620, keep: true });
      if (!root.isConnected) return;
      if (hops[i + 1] === "att") { $("#mm-att").classList.add("seen"); setTimeout(() => $("#mm-att")?.classList.remove("seen"), 700); }
      if (i + 1 === stopAt) { g.classList.add("dropped"); await new Promise(r => setTimeout(r, 700)); break; }
    }
    g.remove();
  }

  async function act(a) {
    if (busy) return;
    if (a === "forward" || a === "dai") { s = { ...s, [a]: !s[a] }; drawTables(); log(a === "dai" ? (s.dai ? "The switch now checks every ARP reply against the addresses it handed out (DHCP snooping). Replies that don't match are dropped." : "Dynamic ARP Inspection is off: the switch passes every ARP reply.") : (s.forward ? "The laptop now passes frames on, so the PC keeps working and notices nothing." : "The laptop now keeps the frames it receives instead of passing them on.")); return; }
    if (a === "arp") { shown = true; picked = null; drawArp(); $("#mm-arp").scrollIntoView?.({ block: "nearest" }); return; }
    busy = true; root.querySelectorAll("[data-act]").forEach(b => b.disabled = true);
    if (a === "spoof") {
      const r = spoof(s);
      log(r.dropped ? "Two forged replies sent. The switch checked them and dropped both." : "Two forged replies sent: to the PC, “192.168.1.1 is at a4-bb-…-66”; to the gateway, “192.168.1.20 is at a4-bb-…-66”. Neither asked. Both believed it.", r.dropped ? "good" : "bad");
      await Promise.all([travel(["att", "sw", "pc"], "arp", ".1 is at :66", r.dropped ? 1 : -1), travel(["att", "sw", "gw"], "arp", ".20 is at :66", r.dropped ? 1 : -1)]);
      s = r.state; history.push({ type: "spoof", dropped: r.dropped });
    } else if (a === "flush") {
      s = flush(s); log("Both caches cleared. Each asked “who has …?” and the real owners answered.", "good");
    } else if (a === "browse") {
      const r = browse(s), was = poisoned(s);
      log(`The PC sends its frames to ${s.pcArp[gw.ip] === att.mac ? "<b>a4-bb-…-66</b>, the address its cache gives for the gateway" : "the gateway's real address"}…`);
      await travel(r.out, "frame", "HTTPS →");
      if (r.reached) await travel(r.back, "frame back", "← reply");
      if (!root.isConnected) return;
      history.push({ type: "browse", ...r, poisoned: was, forward: s.forward, dai: s.dai });
      log(r.delivered && !r.seen ? "Page loaded. The frames went straight to the gateway and back." :
        r.delivered ? "Page loaded, and the PC noticed nothing. But every frame passed through the other laptop: it saw where the PC went (the IP addresses, the site's name in the DNS lookup and the TLS handshake). HTTPS still kept the page itself encrypted." :
        "The page never loads. The frames reached the laptop and stopped there. An outage like this is often how a careless attack gets noticed.", r.delivered && !r.seen ? "good" : "bad");
    }
    busy = false; root.querySelectorAll("[data-act]").forEach(b => b.disabled = false);
    if (a !== "browse") picked = null;  // the caches changed: the old answer no longer describes them
    drawTables(); if (shown) drawArp(); drawTasks();
  }

  root.addEventListener("click", e => {
    const row = e.target.closest(".mm-row");
    if (row) { picked = row.dataset.ip; history.push({ type: "spot", right: spotNote(s, picked).right }); drawArp(); drawTasks(); root.querySelector(`.mm-row[data-ip="${picked}"]`)?.focus(); return; }
    const b = e.target.closest("[data-act]"); if (b) act(b.dataset.act);
  });
  drawTables(); log("Everything is normal: each cache maps each IP address to its real owner. Start by visiting a website."); drawTasks();
}
