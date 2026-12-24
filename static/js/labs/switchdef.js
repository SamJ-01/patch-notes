// "Lock down the switch" (24 Dec): five attacks from inside the office and the access switch settings that stop each,
// with what they break when set wrongly. Port security, DTP and native VLAN, DHCP snooping, dynamic ARP inspection and
// 802.1X, in Cisco IOS words. Pure rules (applied, run, judge, config) are tested in tests/switchdef.test.mjs;
// labkit.js bench() is the page.
import { bench, cleanCfg, esc } from "./labkit.js";
import { node, wire, gate, pair } from "../explore/netpic.js";

export const ATTACKS = {
  flood: { label: "MAC flooding", sub: "From PC-09, a staff PC they control" },
  hop: { label: "VLAN hopping", sub: "From PC-09, to reach the servers' VLAN" },
  dhcp: { label: "A rogue DHCP server", sub: "From PC-09, handing out settings" },
  arp: { label: "ARP poisoning", sub: "From PC-09, posing as the gateway" },
  plug: { label: "A strange laptop", sub: "Plugged into the meeting room wall" },
};
export const CHOICES = {
  attack: { label: "The attack", options: ATTACKS },
  mode: { label: "Desk ports", options: {
    auto: { label: "As it came", sub: "Ports may turn into trunks, native VLAN 1" },
    access: { label: "Fixed as access ports", sub: "DTP off, still in VLAN 1" },
    vlan: { label: "Access ports in VLAN 10", sub: "DTP off, native VLAN moved to unused 999" } } },
  sec: { label: "Port security", options: { off: { label: "Off", sub: "Any number of addresses" }, one: { label: "One address a port", sub: "Violation: restrict" }, two: { label: "Two addresses a port", sub: "Violation: restrict" } } },
  snoop: { label: "DHCP snooping", options: { off: { label: "Off" }, bare: { label: "On", sub: "No port trusted" }, trust: { label: "On, uplink trusted", sub: "Gi0/1 leads to the real server" } } },
  dai: { label: "Dynamic ARP inspection", options: { off: { label: "Off" }, on: { label: "On, uplink trusted", sub: "Checks replies against snooping's list" } } },
  nac: { label: "802.1X", options: { off: { label: "Off", sub: "A socket is all you need" }, on: { label: "On", sub: "Sign in before the port opens" } } },
};
export const START = { attack: "flood", mode: "auto", sec: "off", snoop: "off", dai: "off", nac: "off" };

// IOS refuses port security and 802.1X on a port that may turn into a trunk.
export const applied = cfg => ({ ...cfg, sec: cfg.mode === "auto" ? "off" : cfg.sec, nac: cfg.mode === "auto" ? "off" : cfg.nac });
// What the honest users notice: null, or what broke.
export function broken(c) {
  if (c.dai === "on" && c.snoop === "off") return "Nobody can reach the gateway. ARP inspection checks DHCP snooping's list, and with snooping off that list is empty, so every ARP reply is dropped.";
  if (c.snoop === "bare") return "Nobody new gets an address. With no trusted port, the switch drops the real DHCP server's offers too.";
  if (c.sec === "one") return "Desk PCs go dead. Each desk has a phone with a PC plugged into it, so each port has two honest addresses.";
  return null;
}
export function attack(c) {
  switch (c.attack) {
    case "flood": return c.sec !== "off" ? { state: "good", text: `PC-09 sends frames from thousands of made-up addresses. The port accepts ${c.sec === "one" ? "one" : "two"}, drops the rest and counts the violation.` }
      : { state: "bad", text: "Thousands of made-up addresses fill the MAC table. The switch can't learn new ones, so it sends those frames out of every port in the VLAN, and PC-09 listens." };
    case "hop": return c.mode === "auto" ? { state: "bad", text: "PC-09 speaks DTP and says it's a switch. The port turns into a trunk, and every VLAN is open to it." }
      : c.mode === "access" ? { state: "bad", text: "The trunk trick fails, so it tags a frame twice. VLAN 1 is the trunk's native VLAN, so the first switch strips the outer tag and the next one delivers to VLAN 20. One way only, but that can be enough." }
        : { state: "good", text: "The port won't become a trunk, and nobody sits in the native VLAN, so a double tag has nowhere to start." };
    case "dhcp": return c.snoop !== "off" ? { state: "good", text: "DHCP offers may only arrive on a trusted port. PC-09's are dropped at the switch." } : { state: "bad", text: "PC-09 answers first. New arrivals get its address as their gateway and DNS server, so their traffic goes through it." };
    case "arp": return c.dai === "on" ? { state: "good", text: c.snoop === "off" ? "PC-09's false ARP replies are dropped, along with everyone else's." : "PC-09 claims to be 10.0.10.1. The list says that port holds 10.0.10.29, so the reply is dropped and logged." } : { state: "bad", text: "PC-09 tells everyone it's the gateway, and they believe it. Their traffic goes through PC-09 on its way out." };
    default: return c.nac === "on" ? { state: "good", text: "The port asks who's there. The laptop has no account and no certificate, so the port stays shut to everything but the sign-in." } : { state: "bad", text: `The laptop gets a link and an address. It's now a member of the office network${c.sec !== "off" ? ". Port security counts addresses, it doesn't ask who they belong to" : ""}.` };
  }
}
export function run(raw) {
  const cfg = cleanCfg(CHOICES, START, raw), c = applied(cfg), a = attack(c), b = broken(c), refused = ["sec", "nac"].filter(k => cfg[k] !== c[k]);
  const rows = [{ what: ATTACKS[c.attack].label, state: a.state, tag: a.state === "good" ? "Stopped" : "Gets in", text: a.text }, { what: "Everyone else", state: b ? "bad" : "good", text: b || "Phones, PCs and new arrivals carry on as normal." }];
  if (refused.length) rows.push({ what: "Not switched on", state: "part", text: `The switch refused ${refused.map(k => ({ sec: "port security", nac: "802.1X" })[k]).join(" and ")}. A port that may turn into a trunk can't have it. Fix the port as an access port first.` });
  const ok = a.state === "good" && !b, all = ok && c.mode === "vlan" && c.sec === "two" && c.snoop === "trust" && c.dai === "on" && c.nac === "on";
  return { cfg, c, attack: a.state, users: !b, ok, all, rows, said: all ? { kind: "good", title: "All five doors shut, and nobody noticed.", text: "Each setting stops a different trick. That's defence in depth on one switch." } : ok ? { kind: "good", title: "Stopped, and nobody else noticed.", text: "That's the test of a good setting. It blocks the attack and leaves the honest users alone." }
    : a.state === "good" ? { kind: "part", title: "Stopped, but you broke the office.", text: "The help desk phone is ringing. A defence nobody can work with gets switched off." } : { kind: "bad", title: "The attack works.", text: "Read what it relies on, then take that away." } };
}
export const judge = runs => { const did = a => runs.some(r => r.c.attack === a && r.ok); return { flood: did("flood"), hop: did("hop"), dhcp: did("dhcp"), arp: did("arp"), plug: did("plug"), all: runs.some(r => r.all) }; };
export const PLAN = { flood: { attack: "flood", mode: "access", sec: "two", snoop: "off", dai: "off", nac: "off" }, hop: { attack: "hop", mode: "vlan", sec: "off", snoop: "off", dai: "off", nac: "off" }, dhcp: { attack: "dhcp", mode: "vlan", sec: "off", snoop: "trust", dai: "off", nac: "off" },
  arp: { attack: "arp", mode: "vlan", sec: "off", snoop: "trust", dai: "on", nac: "off" }, plug: { attack: "plug", mode: "vlan", sec: "off", snoop: "off", dai: "off", nac: "on" }, all: { attack: "arp", mode: "vlan", sec: "two", snoop: "trust", dai: "on", nac: "on" } };

// The settings as IOS 15 commands on a Catalyst 2960, grouped as a running config would group them.
export function config(raw) {
  const c = applied(cleanCfg(CHOICES, START, raw)), g = [], port = [], up = ["interface GigabitEthernet0/1", " switchport mode trunk"];
  if (c.nac === "on") g.push("aaa new-model", "aaa authentication dot1x default group radius", "dot1x system-auth-control");
  if (c.snoop !== "off") g.push("ip dhcp snooping", `ip dhcp snooping vlan ${c.mode === "vlan" ? 10 : 1}`);
  if (c.dai === "on") g.push(`ip arp inspection vlan ${c.mode === "vlan" ? 10 : 1}`);
  if (c.mode !== "auto") { if (c.mode === "vlan") port.push(" switchport access vlan 10"); port.push(" switchport mode access", " switchport nonegotiate"); }
  if (c.sec !== "off") { if (c.sec === "two") port.push(" switchport port-security maximum 2"); port.push(" switchport port-security violation restrict", " switchport port-security"); }
  if (c.nac === "on") port.push(...(c.mode === "auto" ? [] : [" authentication host-mode multi-auth", " authentication port-control auto", " dot1x pae authenticator"]));
  if (c.mode === "vlan") up.splice(1, 0, " switchport trunk native vlan 999");
  if (c.dai === "on") up.push(" ip arp inspection trust"); if (c.snoop === "trust") up.push(" ip dhcp snooping trust");
  return [...g, "interface range FastEthernet0/1 - 24", ...(port.length ? port : [" ! no settings"]), ...up].join("\n");
}

export function picture(raw, r = null) {
  const cfg = cleanCfg(CHOICES, START, raw), plug = cfg.attack === "plug", hit = r && r.attack === "bad", brk = r && !r.users;
  const target = { flood: "switch", hop: "server", dhcp: "pc", arp: "pc", plug: "switch" }[cfg.attack];
  const say = `${plug ? "A strange laptop" : "PC-09, controlled by an attacker,"} and a desk with a phone and PC connect to the access switch, which leads to the gateway and servers. ${!r ? "Not tried yet." : `The attack ${hit ? "works" : "is stopped"}. Honest users are ${brk ? "cut off" : "fine"}.`}`;
  const draw = tall => {
    const P = tall ? { bad: [76, 58], pc: [246, 58], sw: [160, 190], gw: [76, 322], srv: [246, 322] } : { bad: [76, 70], pc: [76, 188], sw: [320, 124], gw: [560, 70], srv: [560, 188] };
    const from = (a, b) => tall ? (a[1] < b[1] ? [[a[0] + (b[0] - a[0]) * 0.3, a[1] + 60], [b[0] + (a[0] - b[0]) * 0.25, b[1] - 22]] : [[a[0], a[1] - 26], [b[0] + (a[0] - b[0]) * 0.25, b[1] + 44]]) : [[a[0] + (a[0] < b[0] ? 40 : -40), a[1]], [b[0] + (a[0] < b[0] ? -38 : 36), b[1] + (a[1] - b[1]) * 0.12]];
    const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = from(P.bad, P.sw);
    return { box: tall ? [322, 376] : [0, 14, 640, 236], body: `${wire(...L, !r ? "" : hit ? "live" : "cut")}${wire(...from(P.pc, P.sw), !r ? "" : brk ? "cut" : hit && target === "pc" ? "live" : "safe")}${wire(...from(P.gw, P.sw), !r ? "" : brk ? "cut" : "safe")}${wire(...from(P.srv, P.sw), !r ? "" : hit && target === "server" ? "live" : brk ? "cut" : "safe")}
      ${r && !hit ? gate(mid(L)) : ""}${node(plug ? "laptop" : "pc", P.bad, plug ? "Unknown" : "PC-09", { state: "hit" })}${node("pc", P.pc, "Desk 4", { state: !r ? "" : brk || (hit && target === "pc") ? "part" : "safe", sub: "phone and PC" })}
      ${node("switch", P.sw, "Access switch", { state: !r ? "" : hit && target === "switch" ? "hit" : "seen" })}${node("router", P.gw, "Gateway")}${node("server", P.srv, "Servers", { state: r && hit && target === "server" ? "hit" : "", sub: "VLAN 20" })}` };
  };
  return pair("sd-pic", say, draw(false), draw(true));
}
const M = { attr: "sd", CHOICES, START, PLAN, run, judge, picture, tags: { good: "Fine", part: "Refused", bad: "Trouble", none: "" }, cheer: "Five tricks, five locks, and the phones still work.",
  titles: { pic: "The office network", set: "Pick an attack, then set the switch", go: "Try the attack", out: "What happened" },
  extra: cfg => `<details class="tbl sd-cfg"><summary>These settings as switch commands</summary><pre class="mono">${esc(config(cfg))}</pre></details>` };
export const mount = (root, lab, o) => bench(root, lab, M, o);
