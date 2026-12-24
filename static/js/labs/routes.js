// "Which way out?" (24 Dec): how a router picks a route, then a backup link that takes over by itself. First four packets
// or offers to judge (longest prefix, default route, administrative distance, metric), then two routers whose tables you
// change: a floating static route, the way back, and a routing loop. Tables are laid out as Cisco IOS 15 show ip route.
// Pure rules (pick, tables, send, judge) are tested in tests/routes.test.mjs.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives, groupHtml, cleanCfg } from "./labkit.js";
import { node, wire, gate, pair } from "../explore/netpic.js";

// ---- Addresses
const toInt = ip => ip.split(".").reduce((n, o) => n * 256 + Number(o), 0);
export const inNet = (ip, net) => { const [a, len] = net.split("/"), size = 2 ** (32 - Number(len)); return Math.floor(toInt(ip) / size) === Math.floor(toInt(a) / size); };
// The rule: the longest matching prefix wins. (Distance and metric decide earlier, when the table is built.)
export const pick = (table, ip) => table.filter(r => inNet(ip, r.net)).sort((a, b) => Number(b.net.split("/")[1]) - Number(a.net.split("/")[1]))[0] || null;
// Between sources for the same network: the lowest distance, then the lowest metric.
export const best = offers => [...offers].sort((a, b) => a.ad - b.ad || a.metric - b.metric)[0];
export const line = r => r.via === "direct" ? `${r.code.padEnd(8)} ${r.net} is directly connected, ${r.on}` : `${r.code.padEnd(8)} ${r.net} [${r.ad}/${r.metric}] via ${r.via}${r.on ? `, 2d03h, ${r.on}` : ""}`;

// ---- Part 1: read the table
export const TABLE = [
  { code: "S*", net: "0.0.0.0/0", ad: 1, metric: 0, via: "198.51.100.1" },
  { code: "C", net: "10.10.0.0/24", via: "direct", on: "GigabitEthernet0/0" },
  { code: "O IA", net: "10.20.0.0/16", ad: 110, metric: 11, via: "10.0.12.2", on: "GigabitEthernet0/1" },
  { code: "S", net: "10.20.5.0/24", ad: 1, metric: 0, via: "10.0.14.2" },
];
const OFFERS = { rip: { code: "R", net: "10.30.0.0/16", ad: 120, metric: 2, via: "10.0.16.2", on: "GigabitEthernet0/3" }, ospf: { code: "O IA", net: "10.30.0.0/16", ad: 110, metric: 11, via: "10.0.12.2", on: "GigabitEthernet0/1" }, eigrp: { code: "D", net: "10.30.0.0/16", ad: 90, metric: 28416, via: "10.0.18.2", on: "GigabitEthernet0/2" } };
const COSTS = { slow: { code: "O", net: "10.40.0.0/16", ad: 110, metric: 65, via: "10.0.12.2", on: "GigabitEthernet0/1" }, quick: { code: "O", net: "10.40.0.0/16", ad: 110, metric: 21, via: "10.0.18.2", on: "GigabitEthernet0/2" }, mid: { code: "O", net: "10.40.0.0/16", ad: 110, metric: 30, via: "10.0.16.2", on: "GigabitEthernet0/3" } };
export const QUESTIONS = {
  read: { ask: "A packet is going to 10.20.5.9. Which line does the router use?", rows: TABLE, why: { "0.0.0.0/0": "That matches everything, but only by its first 0 bits. It's the last resort.", "10.10.0.0/24": "10.20.5.9 isn't in that network at all.", "10.20.0.0/16": "It does match, on the first 16 bits. Is there a line that matches more?", "10.20.5.0/24": "Two lines match, and this one matches more of the address: 24 bits, not 16. The most specific route wins, whatever the numbers in brackets say." } },
  default: { ask: "Another is going to 192.0.2.80, a website. Which line now?", rows: TABLE, why: { "0.0.0.0/0": "Nothing else matches, so it takes the default route to the internet provider. The star marks it.", "10.10.0.0/24": "That's the office's own network. 192.0.2.80 is outside it.", "10.20.0.0/16": "That's the depot. The address starts with 192, not 10.20.", "10.20.5.0/24": "That's the depot's tills. The address starts with 192, not 10.20.5." } },
  distance: { ask: "Three routing protocols offer the same network. Which one goes in the table?", rows: Object.values(OFFERS), why: { R: "RIP's metric of 2 looks small, but it counts hops. Metrics from different protocols can't be compared.", "O IA": "OSPF has a distance of 110. Is anyone trusted more?", D: "The first number is administrative distance: how far the router trusts the source. EIGRP's 90 beats OSPF's 110 and RIP's 120. Its big metric doesn't matter here." } },
  metric: { ask: "Now OSPF offers three ways to one network. Which goes in the table?", rows: Object.values(COSTS), why: { 65: "A cost of 65 is the slowest way there.", 21: "The distance is the same, so the metric decides. OSPF's cost comes from bandwidth, and lower is better.", 30: "Close, but there's a cheaper path." } },
};
export const keyOf = (q, r) => q === "distance" ? r.code : q === "metric" ? String(r.metric) : r.net;
export const answer = q => q === "read" ? pick(TABLE, "10.20.5.9") : q === "default" ? pick(TABLE, "192.0.2.80") : best(QUESTIONS[q].rows);

// ---- Part 2: a backup link. R1 is the head office, R2 the depot.
export const CHOICES = {
  fibre: { label: "The main fibre", options: { up: { label: "Working", sub: "OSPF runs over it" }, cut: { label: "Cut by a digger", sub: "OSPF loses its routes" } } },
  to: { label: "Send a test packet to", options: { till: { label: "10.20.5.9", sub: "A till at the depot" }, empty: { label: "10.20.77.7", sub: "In the depot's range, but nobody uses it" } } },
  r1: { label: "R1's backup route to the depot", options: { none: { label: "None" }, one: { label: "ip route 10.20.0.0 255.255.0.0 10.0.99.2", sub: "Distance 1, the default for a static route" }, float: { label: "ip route 10.20.0.0 255.255.0.0 10.0.99.2 200", sub: "Distance 200" } } },
  r2: { label: "R2's backup route home", options: { none: { label: "None" }, float: { label: "ip route 0.0.0.0 0.0.0.0 10.0.99.1 200", sub: "Distance 200" } } },
  drop: { label: "R2's catch-all for its own range", options: { none: { label: "None" }, on: { label: "ip route 10.20.0.0 255.255.0.0 Null0", sub: "Throws away what no longer prefix claims" } } },
};
export const START = { fibre: "up", to: "till", r1: "none", r2: "none", drop: "none" };
export const DEST = { till: "10.20.5.9", empty: "10.20.77.7" };
const HOME = "10.10.0.0/24";
export function tables(raw) {
  const c = cleanCfg(CHOICES, START, raw), up = c.fibre === "up", r1 = [{ code: "S*", net: "0.0.0.0/0", ad: 1, metric: 0, via: "198.51.100.1" }, { code: "C", net: HOME, via: "direct", on: "GigabitEthernet0/0" }], r2 = [{ code: "C", net: "10.20.5.0/24", via: "direct", on: "GigabitEthernet0/0" }];
  const to = []; if (up) to.push({ code: "O IA", net: "10.20.0.0/16", ad: 110, metric: 11, via: "10.0.12.2", on: "GigabitEthernet0/1" });
  if (c.r1 !== "none") to.push({ code: "S", net: "10.20.0.0/16", ad: c.r1 === "one" ? 1 : 200, metric: 0, via: "10.0.99.2" });
  if (to.length) r1.push(best(to));
  const home = []; if (up) home.push({ code: "O*E2", net: "0.0.0.0/0", ad: 110, metric: 1, via: "10.0.12.1", on: "GigabitEthernet0/1" });
  if (c.r2 === "float") home.push({ code: "S*", net: "0.0.0.0/0", ad: 200, metric: 0, via: "10.0.99.1" });
  if (home.length) r2.unshift(best(home));
  if (c.drop === "on") r2.push({ code: "S", net: "10.20.0.0/16", via: "direct", on: "Null0" });
  return { r1, r2 };
}
const link = r => r.via.startsWith("10.0.12.") ? "fibre" : r.via.startsWith("10.0.99.") ? "backup" : "isp";
// Follow the packet there and the reply back. Returns { cfg, state, out, back, said }.
export function send(raw) {
  const cfg = cleanCfg(CHOICES, START, raw), { r1, r2 } = tables(cfg), ip = DEST[cfg.to], a = pick(r1, ip), out = link(a), end = (state, kind, title, text, back = null) => ({ cfg, state, out, back, said: { kind, title, text } });
  if (out === "isp") return end("isp", "bad", "It went to the internet.", "R1 has no route to the depot, so it used its default. The provider drops private addresses like 10.20.5.9.");
  const b = pick(r2, ip);
  if (!b) return end("dead", "bad", "R2 has nowhere to send it.", "The address isn't in use, and R2 has no other route. It drops the packet and can't tell you, because it has no way home.");
  if (b.on === "Null0") return end("null", "good", "R2 threw it away. Good.", "Nobody uses that address, so R2's catch-all dropped it at once. The till's longer /24 route still wins for real addresses.");
  if (b.via !== "direct") return end("loop", "bad", "It's going round in circles.", "R2 doesn't know that address, so it sends the packet to its default, which is R1. R1 sends it back. Each hop takes one off the TTL until a router drops it: “TTL expired in transit.”");
  const h = pick(r2, "10.10.0.25");
  if (!h) return end("oneway", "bad", "It got there. The reply didn't.", "R2 has no route home, so the till's answer is dropped. On your screen that's “Request timed out”, the same as if nothing had arrived. A route has to work both ways.");
  const back = link(h);
  if (out !== back) return end("uneven", "part", "It works, over the slow link.", "R1's static route has a distance of 1, so it beats OSPF's 110 even though the fibre is fine. The reply takes the fibre: that's asymmetric routing.", back);
  return end(out === "fibre" ? "main" : "saved", "good", out === "fibre" ? "There and back over the fibre." : "There and back over the backup.", out === "fibre" ? "4 ms. OSPF's route is in both tables." : "48 ms over 4G. OSPF's routes went with the fibre, so the distance 200 routes stepped in, at both ends, by themselves.", back);
}
// answered: question ids got right; runs: send() results.
export function judge(answered, runs) {
  const same = (a, b) => a.r1 === b.r1 && a.r2 === b.r2;
  return { ...Object.fromEntries(Object.keys(QUESTIONS).map(k => [k, answered.includes(k)])), backup: runs.some(r => r.state === "saved" && runs.some(q => q.state === "main" && q.cfg.r1 === "float" && same(q.cfg, r.cfg))), loop: runs.some(r => r.state === "loop") && runs.some(r => r.state === "null") };
}
export const PLAN = { backup: [{ ...START, r1: "float", r2: "float" }, { ...START, r1: "float", r2: "float", fibre: "cut" }], loop: [{ ...START, to: "empty" }, { ...START, to: "empty", drop: "on" }] };

export function picture(raw, r = null) {
  const c = cleanCfg(CHOICES, START, raw), cut = c.fibre === "cut", loop = r?.state === "loop";
  const st = k => r && (r.out === k || r.back === k) ? (["main", "saved"].includes(r.state) ? "safe" : r.state === "uneven" ? "slow" : r.state === "null" ? "seen" : "live") : k === "fibre" && cut ? "cut" : "";
  const say = `Head office router R1 and depot router R2 are joined by a fibre${cut ? ", which is cut," : ""} and a 4G backup. R1 also leads to the internet, and R2 to the tills. ${r ? r.said.title : "Nothing sent yet."}`;
  const draw = tall => {
    const P = tall ? { net: [66, 60], r1: [160, 142], r2: [160, 330], till: [160, 452] } : { net: [70, 176], r1: [214, 100], r2: [440, 100], till: [574, 176] };
    const f = tall ? [[136, 192], [136, 304]] : [[252, 86], [404, 86]], b = tall ? [[186, 192], [186, 304]] : [[252, 122], [404, 122]], lab = (x, y, t, a = "middle") => `<text class="np-name" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
    const w1 = tall ? [[96, 78], [132, 116]] : [[106, 164], [180, 118]], w2 = tall ? [[160, 382], [160, 420]] : [[474, 118], [540, 162]], good = r && ["main", "saved", "uneven", "oneway"].includes(r.state);
    return { box: tall ? [320, 504] : [0, 44, 640, 192], body: `${wire(...w1, r?.out === "isp" ? "live" : "")}${wire(...w2, good ? "safe" : "")}${wire(...f, st("fibre"))}${wire(...b, st("backup"))}${cut ? `<g class="rt-cut">${gate([(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2])}</g>` : ""}
      ${tall ? lab(122, 252, "fibre", "end") + lab(200, 252, "4G backup", "start") : lab(328, 74, "fibre") + lab(328, 144, "4G backup")}
      ${loop ? `<path class="rt-loop" d="${tall ? "M148 214a18 36 0 0 0 0 66M174 280a18 36 0 0 0 0-66" : "M300 98a40 9 0 0 1 56 0M356 110a40 9 0 0 1-56 0"}"/>` : ""}
      ${node("cloud", P.net, "Internet")}${node("router", P.r1, "R1", { sub: "head office", state: loop ? "hit" : "" })}${node("router", P.r2, "R2", { sub: "depot", state: loop ? "hit" : "" })}${node("pc", P.till, "Till", { sub: "10.20.5.9", state: good ? "safe" : "" })}` };
  };
  return pair("rt-pic", say, draw(false), draw(true));
}

export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  const ids = Object.keys(QUESTIONS), right = ids.filter(q => solved.includes(q)), runs = [];
  let cur = ids.find(q => !right.includes(q)) || "read", tried = null, cfg = { ...START }, last = null;
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="rt-q-h"><div class="panel-title"><h2 id="rt-q-h">Pick the route</h2><span class="mono" id="rt-qn"></span></div><div id="rt-q"></div></section>
      <section class="panel" aria-labelledby="rt-b-h"><h2 id="rt-b-h">Build a backup that takes over</h2><div id="rt-pic"></div><div id="rt-said" aria-live="polite"></div>
        <div class="dc-set" id="rt-set"></div><div class="row dl-go"><button type="button" class="btn brand" id="rt-go">Send the packet</button></div>
        <div class="rt-tables" id="rt-tables"></div></section>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q), check = () => obj.check(judge(right, runs));
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "Most specific, then most trusted, then cheapest. You think like a router now.",
    act: id => {
      if (QUESTIONS[id]) { cur = id; tried = null; drawQ(); const k = keyOf(id, answer(id)); const b = [...root.querySelectorAll("[data-rtq]")].find(x => x.dataset.rtq === k); b.classList.add("aim"); b.focus(); return; }
      const p = PLAN[id]; for (const q of p.slice(0, -1)) { last = send(q); runs.push(last); } check(); cfg = { ...p.at(-1) }; last = null; draw(); $("#rt-go").focus(); $("#rt-said").innerHTML = saidHtml({ kind: "part", title: "Set up for you.", text: id === "backup" ? "The backup is in, and it stayed out of the way while the fibre worked. Now the fibre is cut. Send the packet." : "That address looped a moment ago. The catch-all is now on R2. Send the packet." });
    } });
  const drawQ = () => {
    const q = QUESTIONS[cur], ok = keyOf(cur, answer(cur)), n = ids.indexOf(cur), done = right.includes(cur);
    $("#rt-qn").textContent = `${n + 1} of ${ids.length}`;
    $("#rt-q").innerHTML = `<p class="rt-ask">${esc(q.ask)}</p><div class="rt-lines" role="group" aria-label="Routes">${q.rows.map(r => { const k = keyOf(cur, r); return `<button type="button" class="dl-opt mono ${tried === k || (done && k === ok) ? (k === ok ? "ok" : "no") : ""}" data-rtq="${esc(k)}">${esc(line(r))}</button>`; }).join("")}</div>
      ${tried || done ? saidHtml({ kind: (tried || ok) === ok ? "good" : "bad", title: (tried || ok) === ok ? "Yes." : "Not that one.", text: q.why[tried || ok] }) : `<p class="muted rt-key">In brackets: distance, then metric. S static, C connected, O OSPF, D EIGRP, R RIP.</p>`}
      <div class="row dl-go">${n > 0 ? `<button type="button" class="btn ghost sm" data-rtn="${ids[n - 1]}">Back</button>` : ""}${done && n < ids.length - 1 ? `<button type="button" class="btn brand sm" data-rtn="${ids[n + 1]}">Next packet</button>` : ""}</div>`;
  };
  const draw = () => {
    const t = tables(cfg);
    $("#rt-pic").innerHTML = picture(cfg, last);
    $("#rt-said").innerHTML = saidHtml(last ? last.said : { kind: "part", title: "Head office and the depot.", text: "A fast fibre joins them, with 4G as a spare. You're at 10.10.0.25 in head office." });
    $("#rt-set").innerHTML = Object.entries(CHOICES).map(([k, c]) => groupHtml("rt", k, c, cfg[k])).join("");
    $("#rt-tables").innerHTML = [["R1", t.r1], ["R2", t.r2]].map(([n, rows]) => `<div><h3>${n}# show ip route</h3><pre class="mono" tabindex="0" aria-label="${n}'s routing table">${esc(rows.map(line).join("\n"))}</pre></div>`).join("");
  };
  root.addEventListener("click", e => {
    const q = e.target.closest("[data-rtq]"), nx = e.target.closest("[data-rtn]"), o = e.target.closest("[data-rt]");
    if (q) { tried = q.dataset.rtq; if (tried === keyOf(cur, answer(cur)) && !right.includes(cur)) right.push(cur); drawQ(); check(); [...root.querySelectorAll("[data-rtq]")].find(x => x.dataset.rtq === tried)?.focus({ preventScroll: true }); return; }
    if (nx) { cur = nx.dataset.rtn; tried = null; drawQ(); root.querySelector("[data-rtq]").focus({ preventScroll: true }); return; }
    if (o) { const [k, v] = o.dataset.rt.split(":"); cfg = { ...cfg, [k]: v }; last = null; draw(); $(`[data-rt="${k}:${v}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest("#rt-go")) { last = send(cfg); runs.push(last); draw(); check(); $("#rt-said").scrollIntoView({ block: "nearest" }); }
  });
  drawQ(); draw(); obj.draw();
}
