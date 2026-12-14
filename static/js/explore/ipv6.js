// "Read an IPv6 address" (14 Dec): the Modern networks lesson's Explore view, with "Who decides?" beside it for SDN.
// Type or pick an address: it is expanded to its eight groups, split into network prefix and interface ID, named
// (global, documentation, link-local, unique local, multicast, loopback), shortened step by step by the RFC 5952 rules,
// and an interface ID built from a MAC address (EUI-64, ff:fe in the middle) is turned back into that MAC. Mistakes
// (two "::", five hex digits, a stray letter) are explained, never guessed at. Pure; tests/ipv6.test.mjs. mount() draws.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
import { hw } from "../hw.js";
const gl = s => (typeof globalThis.PN_gloss === "function" ? globalThis.PN_gloss(String(s ?? "")) : esc(s));

export const EXAMPLES = [
  { label: "From the lesson", addr: "2001:db8:4a1:10::25" },
  { label: "Written in full", addr: "2001:0db8:04a1:0010:0000:0000:0000:0025" },
  { label: "Built from a MAC", addr: "2001:db8:4a1:10:21a:2bff:fe3c:4d5e" },
  { label: "Link-local (Windows)", addr: "fe80::5efe:2c1a:9b3f:4d21%12" },
  { label: "Unique local", addr: "fd12:3456:789a:1::10" },
  { label: "All devices", addr: "ff02::1" },
  { label: "Loopback", addr: "::1" },
  { label: "Broken", addr: "2001:db8::1::2" },
];

// Pure: text -> { groups (8 x 4 hex), prefix, givenPrefix, zone } or { error, text }.
export function parse(raw) {
  let s = String(raw ?? "").trim().toLowerCase(), prefix = null, zone = null;
  if (!s) return { error: "empty", text: "Type an address, or pick an example." };
  const slash = s.indexOf("/");
  if (slash >= 0) {
    const p = s.slice(slash + 1); s = s.slice(0, slash);
    if (!/^\d{1,3}$/.test(p) || +p > 128) return { error: "prefix", text: `"/${p}" isn't a prefix length. After the slash comes a number from 0 to 128: how many bits are the network.` };
    prefix = +p;
  }
  const pct = s.indexOf("%");
  if (pct >= 0) { zone = s.slice(pct + 1); s = s.slice(0, pct); if (!zone) return { error: "zone", text: "Nothing follows the %. On Windows it's the interface number, such as %12." }; }
  if (/\./.test(s)) return { error: "ipv4", text: "This ends in an IPv4 address (such as ::ffff:192.0.2.1). That's a real format for IPv4 inside IPv6, but this reader only takes hex groups." };
  const bad = s.match(/[^0-9a-f:]/);
  if (bad) return { error: "char", text: `"${bad[0]}" isn't a hex digit. IPv6 uses 0 to 9 and a to f only, with colons between groups.` };
  if (s.includes(":::")) return { error: "colons", text: "Three colons in a row: only two (::) have a meaning." };
  const doubles = (s.match(/::/g) || []).length;
  if (doubles > 1) return { error: "double", text: `"::" appears ${doubles} times. It can stand for zero groups only once, or no one could tell how many zeros each one hides.` };
  let groups;
  if (doubles) {
    const [l, r] = s.split("::"), left = l ? l.split(":") : [], right = r ? r.split(":") : [];
    if ([...left, ...right].some(g => g === "")) return { error: "single", text: "A single colon at the start or end: a group is missing. Use :: for a run of zero groups." };
    const missing = 8 - left.length - right.length;
    if (missing < 1) return { error: "many", text: `That's ${left.length + right.length} groups plus "::". With :: there must be at most 7 written groups, as it stands for at least one zero group.` };
    groups = [...left, ...Array(missing).fill("0"), ...right];
  } else {
    groups = s.split(":");
    if (groups.some(g => g === "")) return { error: "single", text: "A single colon at the start or end: a group is missing. Use :: for a run of zero groups." };
    if (groups.length !== 8) return { error: "count", text: `That's ${groups.length} group${groups.length === 1 ? "" : "s"}. A full address has 8; :: can stand for a run of zero groups.` };
  }
  const long = groups.find(g => g.length > 4);
  if (long) return { error: "long", text: `"${long}" has ${long.length} hex digits. Each group holds at most 4 (16 bits).` };
  return { groups: groups.map(g => g.padStart(4, "0")), prefix: prefix ?? 64, givenPrefix: prefix != null, zone };
}

// Pure: RFC 5952's shortest form. Leading zeros go, the longest run of two or more zero groups (the first if tied)
// becomes "::", and a lone zero group stays "0".
export function compress(groups) {
  const short = groups.map(g => g.replace(/^0+(?=.)/, ""));
  let best = -1, len = 0;
  for (let i = 0; i < 8;) {
    if (short[i] !== "0") { i++; continue; }
    let j = i; while (j < 8 && short[j] === "0") j++;
    if (j - i > len) { best = i; len = j - i; }
    i = j;
  }
  if (len < 2) return short.join(":");
  return short.slice(0, best).join(":") + "::" + short.slice(best + len).join(":");
}

// Pure: the steps from the full form to the shortest.
export function steps(groups) {
  const full = groups.join(":"), noLead = groups.map(g => g.replace(/^0+(?=.)/, "")).join(":"), shortest = compress(groups);
  const out = [{ title: "All 32 hex digits", text: full }];
  if (noLead !== full) out.push({ title: "Drop the leading zeros in each group", text: noLead });
  if (shortest !== noLead) out.push({ title: "Swap the longest run of zero groups for ::", text: shortest });
  return out;
}

// Pure: what kind of address it is.
export function kind(groups) {
  const n = groups.map(g => parseInt(g, 16)), first = n[0];
  if (n.every(x => x === 0)) return { id: "unspecified", label: "Unspecified", text: "\"No address yet\": used while a device is still getting one. Never a destination." };
  if (n.slice(0, 7).every(x => x === 0) && n[7] === 1) return { id: "loopback", label: "Loopback", text: "The device itself, like 127.0.0.1 in IPv4. Traffic to it never leaves the machine." };
  if ((first & 0xffc0) === 0xfe80) return { id: "link-local", label: "Link-local", text: "Every IPv6 interface makes one for itself. It only works on its own segment, so routers never forward it." };
  if ((first & 0xfe00) === 0xfc00) return { id: "ula", label: "Unique local", text: "For private networks, a little like 10.x.x.x in IPv4. Not routed on the internet." };
  if ((first & 0xff00) === 0xff00) return { id: "multicast", label: "Multicast", text: "One packet to a group of devices. ff02::1 reaches every device on the link: IPv6 has no broadcast." };
  if (first === 0x2001 && n[1] === 0x0db8) return { id: "documentation", label: "Global unicast, documentation range", text: "2001:db8::/32 is kept for examples and books and never used on a real network, which is why this site uses it." };
  if ((first & 0xe000) === 0x2000) return { id: "global", label: "Global unicast", text: "Reachable across the internet, like a public IPv4 address. No NAT is needed; a firewall still decides what gets in." };
  return { id: "other", label: "Reserved or special", text: "Not one of the everyday kinds: global (2000::/3), link-local (fe80::/10), unique local (fc00::/7) or multicast (ff00::/8)." };
}

// Pure: an interface ID built from a MAC (EUI-64) has ff:fe in its middle; undo it (flip bit 7 of the first byte).
export function macFrom(groups) {
  const id = groups.slice(4).join("");
  if (id.slice(6, 10) !== "fffe") return null;
  const b = [id.slice(0, 2), id.slice(2, 4), id.slice(4, 6), id.slice(10, 12), id.slice(12, 14), id.slice(14, 16)];
  b[0] = (parseInt(b[0], 16) ^ 0x02).toString(16).padStart(2, "0");
  return b.join("-");
}

// Pure: each group as network, host or split by the prefix length.
export function parts(groups, prefix) {
  return groups.map((g, i) => ({ g, part: (i + 1) * 16 <= prefix ? "net" : i * 16 >= prefix ? "host" : "split" }));
}

export function read(raw) {
  const p = parse(raw);
  if (p.error) return p;
  return { ...p, full: p.groups.join(":"), short: compress(p.groups), steps: steps(p.groups), kind: kind(p.groups), mac: macFrom(p.groups), parts: parts(p.groups, p.prefix) };
}

// SDN: who decides where traffic goes. Pure data; the picture is drawn from it.
export const SDN = {
  old: { label: "Traditional", changes: 3, text: "Each switch decides for itself (its own control plane) and forwards (its data plane). To change a rule, an admin signs in to every device: 3 here, hundreds in a big network." },
  sdn: { label: "Software-defined", changes: 1, text: "One controller decides for every switch and programs them; the switches only forward. Change a rule once and it reaches them all. The catch: the controller now runs the whole network, so protect it." },
};
// Drawn as an architecture diagram in three layers (who manages, who decides, who forwards) with the site's device
// drawings (hw.js). Traditional: a control chip inside each switch, and the admin signs in to each in turn. SDN: one
// controller programs every switch at once. Traffic keeps flowing between the switches in both.
const XS = [100, 222, 344];
const band = (y, h, label) => `<rect class="v6-band" x="4" y="${y}" width="402" height="${h}" rx="10"/><text class="v6-band-t" transform="translate(23,${y + h / 2}) rotate(-90)" text-anchor="middle">${label}</text>`;
const pill = (x, y, t, cls = "") => `<g class="v6-pill${cls}" transform="translate(${x},${y})"><rect x="${-t.length * 3.9 - 10}" y="-11" width="${t.length * 7.8 + 20}" height="22" rx="11"/><text y="4" text-anchor="middle">${t}</text></g>`;
const chip = x => `<g class="v6-chip" transform="translate(${x},150)"><path class="v6-pins" d="M-14-17v-5M-5-17v-5M5-17v-5M14-17v-5M-14 17v5M-5 17v5M5 17v5M14 17v5"/><rect x="-22" y="-17" width="44" height="34" rx="5"/><rect class="v6-die" x="-12" y="-8" width="24" height="16" rx="2"/></g>`;
export function sdnSvg(mode) {
  const sdn = mode === "sdn";
  const switches = XS.map((x, i) => `${hw("switch", x, 262, 1.2, "v6-dev")}<text class="v6-name" x="${x}" y="306" text-anchor="middle">SW${i + 1}</text>`).join("");
  const wires = "M136 264H184M258 264H306";
  const data = `<path class="v6-cable" d="${wires}"/><path class="v6-flow v6-traffic" d="${wires}"/>`;
  const admin = `${hw("laptop", 222, 46, 0.95, "v6-dev")}<text class="v6-name" x="256" y="44">Admin</text>`;
  const body = sdn
    ? `<path class="v6-north" d="M222 66V122"/>${pill(352, 44, "1 sign-in", " good")}
       ${XS.map(x => `<path class="v6-south" d="M222 170C222 212 ${x} 206 ${x} 248"/><path class="v6-flow v6-push" d="M222 170C222 212 ${x} 206 ${x} 248"/>`).join("")}
       ${hw("server", 222, 146, 0.95, "v6-dev v6-ctl")}<text class="v6-name" x="250" y="140">SDN controller</text><text class="v6-sub" x="250" y="158">decides for all three</text>`
    : `${XS.map((x, i) => `<rect class="v6-unit" x="${x - 52}" y="116" width="104" height="200" rx="12"/><path class="v6-internal" d="M${x} 172V250"/><path class="v6-signin s${i}" d="M222 66C222 98 ${x} 94 ${x} 126"/>`).join("")}
       ${XS.map(chip).join("")}${pill(352, 44, "3 sign-ins", " bad")}`;
  return `<svg class="v6-sdn${sdn ? " is-sdn" : ""}" viewBox="0 0 410 330" role="img" aria-label="${esc(sdn ? "One SDN controller in the control plane programs all three switches; the admin signs in once, to the controller. The switches only forward traffic." : "Each of three switches has its own control chip inside it, so the admin signs in to each switch in turn. Traffic flows between the switches.")}">
    ${band(4, 80, "MANAGE")}${band(90, 110, "CONTROL PLANE")}${band(206, 120, "DATA PLANE")}
    ${data}${body}${admin}${switches}</svg>`;
}

export function mount(el, { head = true } = {}) {
  let view = "read", sdn = "old";
  el.innerHTML = `<figure class="xpl xc v6">
    ${head ? `<div class="xpl-head"><div class="eyebrow">Explore</div><b>Read an IPv6 address</b></div>` : ""}
    <div class="row xc-scen" role="group" aria-label="What to explore"><button type="button" class="chip" data-v6v="read" aria-pressed="true">Read an address</button><button type="button" class="chip" data-v6v="sdn" aria-pressed="false">Who decides? (SDN)</button></div>
    <div class="v6-read">
      <label class="v6-in"><span class="eyebrow">IPv6 address</span><input type="text" class="mono" id="v6-addr" spellcheck="false" autocomplete="off" autocapitalize="off" value="${esc(EXAMPLES[0].addr)}"></label>
      <div class="row v6-ex" role="group" aria-label="Examples">${EXAMPLES.map((x, i) => `<button type="button" class="chip" data-v6x="${i}">${esc(x.label)}</button>`).join("")}</div>
      <div class="v6-out" aria-live="polite"></div>
    </div>
    <div class="v6-sdnbox" hidden>
      <div class="row xc-scen" role="group" aria-label="Kind of network">${Object.entries(SDN).map(([k, v]) => `<button type="button" class="chip" data-v6s="${k}" aria-pressed="${k === sdn}">${esc(v.label)}</button>`).join("")}</div>
      <div class="v6-sdnpic"></div>
    </div>
    <p class="muted xpl-foot">Addresses here are from the documentation range or local to a link. Shortened by the RFC 5952 rules, which ipconfig and ip a follow.</p>
  </figure>`;
  const q = s => el.querySelector(s), input = q("#v6-addr");
  const paintRead = () => {
    const r = read(input.value), out = q(".v6-out");
    if (r.error) { out.innerHTML = `<p class="xc-verdict ${r.error === "empty" ? "part" : "bad"}"><b>${r.error === "empty" ? "Nothing yet" : "Not a valid address"}.</b> ${esc(r.text)}</p>`; return; }
    const runs = [];
    for (const x of r.parts) { if (runs.length && runs.at(-1).part === x.part) runs.at(-1).gs.push(x.g); else runs.push({ part: x.part, gs: [x.g] }); }
    const lab = { net: `Network prefix (/${r.prefix})${r.prefix === 64 ? ": the site and subnet" : ""}`, host: "Interface ID: this device", split: "Part network, part device" };
    out.innerHTML = `<div class="v6-halves" role="img" aria-label="${esc(runs.map(x => `${lab[x.part]}: ${x.gs.join(":")}`).join(". "))}">${runs.map(x => `<div class="v6-half ${x.part}"><div class="v6-gs">${x.gs.map(g => `<span class="v6-g">${esc(g)}</span>`).join("")}</div><span class="v6-lab">${esc(lab[x.part])}</span></div>`).join("")}</div>
      ${r.givenPrefix ? "" : `<p class="muted v6-note">No /length given, so /64 is assumed: almost every IPv6 subnet is a /64.</p>`}
      <p class="xc-verdict good"><b>${esc(r.kind.label)}.</b> ${gl(r.kind.text)}</p>
      <ol class="v6-steps">${r.steps.map(s => `<li><span class="eyebrow">${esc(s.title)}</span><code>${esc(s.text).replace(/:/g, ":<wbr>")}</code></li>`).join("")}</ol>
      ${r.steps.length === 1 ? `<p class="muted v6-note">Nothing to shorten: no leading zeros and no run of zero groups.</p>` : ""}
      ${r.mac ? `<p class="v6-note">${gl(`The interface ID has ff:fe in the middle: it was built from the network card's MAC address, ${r.mac} (EUI-64). Anyone who sees it can follow that device between networks, so Windows and phones use random IDs (temporary addresses) for outgoing connections.`)}</p>` : ""}
      ${r.zone ? `<p class="v6-note">${gl(`%${r.zone} is the zone ID: which interface this link-local address belongs to (on Windows, the interface number). It isn't part of the address itself.`)}</p>` : ""}`;
  };
  const paintSdn = () => {
    el.querySelectorAll("[data-v6s]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v6s === sdn)));
    const v = SDN[sdn];
    q(".v6-sdnpic").innerHTML = `${sdnSvg(sdn)}<p class="muted v6-legend"><b>Control plane:</b> decides where traffic goes. <b>Data plane:</b> forwards it.${sdn === "sdn" ? " Here the deciding has moved out of the switches, into one controller." : " Each dashed box is one switch, holding both."}</p><p class="xc-verdict ${sdn === "sdn" ? "good" : "part"}"><b>Places to change a rule: ${v.changes}.</b> ${gl(v.text)}</p>`;
  };
  input.addEventListener("input", paintRead);
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-v6v],[data-v6x],[data-v6s]"); if (!t) return;
    if (t.dataset.v6v) {
      view = t.dataset.v6v;
      el.querySelectorAll("[data-v6v]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v6v === view)));
      q(".v6-read").hidden = view !== "read"; q(".v6-sdnbox").hidden = view !== "sdn";
    } else if (t.dataset.v6x) { input.value = EXAMPLES[+t.dataset.v6x].addr; paintRead(); }
    else { sdn = t.dataset.v6s; paintSdn(); }
  });
  paintRead(); paintSdn();
  return { read: v => { input.value = v; paintRead(); return read(v); } };
}
