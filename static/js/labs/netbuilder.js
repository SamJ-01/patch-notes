// Network builder: a sandbox like Packet Tracer, built for seeing. Add PCs, switches and routers, cable them,
// set IP addresses, VLANs, trunks and router subinterfaces (with forms or the command line), and the diagram
// redraws every broadcast domain in its own colour as you go. Pick a PC to see who it can reach, and why not.
// Pure parts (expand, sanitize, goals) are tested in tests/netbuilder.test.mjs; the model is net/model.js.
import * as M from "../net/model.js";
import * as V from "../net/view.js";
import { createCli, parseList, compress } from "./vlan.js";
import { COURSE, STEPS } from "../net/course.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
export const W = 900, H = 600, LIMIT = { devices: 30, links: 60, subs: 8 };
const MODES = ["access", "trunk", "dynamic auto", "dynamic desirable"];
const ID = /^(PC|S|R)\d{1,3}$/;
const str = (v, n = 40) => (typeof v === "string" ? v.slice(0, n) : "");
const vid = v => (Number.isInteger(v) && v >= 1 && v <= 4094 ? v : null);

// Build full devices from a compact description (only what differs from a fresh device), dropping anything
// that isn't valid. Used for the starting networks in content/labs.json and for networks saved in the browser,
// which anyone can edit, so nothing is trusted.
export function expand(raw) {
  const topo = { devices: {}, links: [] }, layout = {};
  const devices = raw && typeof raw.devices === "object" && !Array.isArray(raw.devices) ? raw.devices : {};
  for (const [id, d] of Object.entries(devices).slice(0, LIMIT.devices)) {
    if (!ID.test(id) || !d || typeof d !== "object") continue;
    if (d.kind === "pc") topo.devices[id] = M.makePc({ ip: str(d.ip, 15), mask: str(d.mask, 15) || "255.255.255.0", gw: str(d.gw, 15), ...(d.dhcp === true ? { dhcp: true, dns: str(d.dns, 15), server: str(d.server, 15) } : {}) });
    else if (d.kind === "switch") {
      const sw = M.makeSwitch();
      for (const [v, name] of Object.entries(d.vlans || {})) {
        const n = Number(v);  // normal-range VLANs only: 1-1001 (1002-1005 are reserved)
        if (vid(n) && n <= 1001) sw.vlans[n] = n === 1 ? "default" : str(name, 32) || `VLAN${String(n).padStart(4, "0")}`;
      }
      for (const [p, cfg] of Object.entries(d.ports || {})) {
        if (!sw.ports[p] || !cfg || typeof cfg !== "object") continue;
        const port = sw.ports[p];
        if (MODES.includes(cfg.mode)) port.mode = cfg.mode;
        for (const k of ["access", "native"]) if (vid(cfg[k])) port[k] = cfg[k];
        if (vid(cfg.voice)) port.voice = cfg.voice;
        if (Array.isArray(cfg.allowed)) port.allowed = cfg.allowed.filter(vid).slice(0, 4094);
        port.shutdown = cfg.shutdown === true;
        port.portfast = cfg.portfast === true;
        port.bpduGuard = cfg.bpduGuard === true;
        port.dhcpTrusted = cfg.dhcpTrusted === true;
      }
      if (d.dhcpSnooping && typeof d.dhcpSnooping === "object") {
        sw.dhcpSnooping.enabled = d.dhcpSnooping.enabled === true;
        sw.dhcpSnooping.vlans = Array.isArray(d.dhcpSnooping.vlans) ? d.dhcpSnooping.vlans.filter(vid).slice(0, 128) : [];
      }
      topo.devices[id] = sw;
    } else if (d.kind === "router") {
      const r = M.makeRouter();
      for (const [p, cfg] of Object.entries(d.ports || {})) {
        if (!r.ports[p] || !cfg || typeof cfg !== "object") continue;
        r.ports[p].shutdown = cfg.shutdown === true;
        r.ports[p].subs = (Array.isArray(cfg.subs) ? cfg.subs : []).slice(0, LIMIT.subs).filter(s => s && typeof s === "object")
          .map(s => ({ tag: vid(s.tag), ip: str(s.ip, 15), mask: str(s.mask, 15) || "255.255.255.0" }));
      }
      // DHCP pools from a saved network: untrusted, so only well-formed names and addresses, and few of them.
      const dh = d.dhcp && typeof d.dhcp === "object" ? d.dhcp : null;
      if (dh) {
        const ip = v => (M.ipNum(str(v, 15)) != null ? str(v, 15) : "");
        r.dhcp = M.makeDhcp();
        for (const [name, pl] of Object.entries(dh.pools || {}).slice(0, LIMIT.subs)) if (/^[\w.-]{1,32}$/.test(name) && pl && typeof pl === "object")
          r.dhcp.pools[name] = { network: ip(pl.network), mask: M.prefixOf(str(pl.mask, 15)) != null ? str(pl.mask, 15) : "", gw: ip(pl.gw), dns: ip(pl.dns) };
        r.dhcp.excluded = (Array.isArray(dh.excluded) ? dh.excluded : []).slice(0, 16).filter(Array.isArray).map(([a, b]) => [ip(a), ip(b) || ip(a)]).filter(([a]) => a);
        for (const [k, v] of Object.entries(dh.bindings || {}).slice(0, 254)) if (ip(k) && typeof v === "string" && ID.test(v)) r.dhcp.bindings[k] = v;
      }
      topo.devices[id] = r;
    } else continue;
    const [x, y] = Array.isArray(raw.layout?.[id]) ? raw.layout[id].map(Number) : [];
    layout[id] = [Number.isFinite(x) ? Math.min(W - 50, Math.max(50, x)) : W / 2, Number.isFinite(y) ? Math.min(H - 45, Math.max(45, y)) : H / 2];
  }
  for (const l of (Array.isArray(raw?.links) ? raw.links : []).slice(0, LIMIT.links)) {
    const ok = end => Array.isArray(end) && topo.devices[end[0]] && M.portsOf(topo.devices[end[0]]).includes(end[1]) && !M.linkOf(topo, end[0], end[1]);
    if (l && ok(l.a) && ok(l.b) && l.a[0] !== l.b[0]) topo.links.push({ a: [l.a[0], l.a[1]], b: [l.b[0], l.b[1]] });
  }
  return { topo, layout };
}

// Somewhere clear for a new device (pure, tested): routers along the top, switches in the middle, PCs along the bottom,
// nearest the middle (or nearX, to keep a switch's PCs under it). Searches the whole canvas; when it's full, the least
// crowded spot rather than on top of something.
export function freeSpotIn(taken, kind, nearX = W / 2) {
  const row = { router: 100, switch: 280, pc: 480 }[kind], spots = [];
  for (let y = 50; y <= H - 45; y += 70) for (let x = 60; x <= W - 60; x += 78) spots.push([x, y]);
  const room = ([x, y]) => Math.min(Infinity, ...taken.map(([tx, ty]) => Math.hypot(tx - x, ty - y)));
  const cost = ([x, y]) => Math.abs(y - row) * 2 + Math.abs(x - nearX);
  const free = spots.filter(p => room(p) > 85).sort((a, b) => cost(a) - cost(b));
  return free[0] || spots.sort((a, b) => room(b) - room(a))[0];
}

// The goals: optional challenges that award the lab's XP. Each is checked against the live network and the
// pings run so far ({ from, to, result, routed }).
export const GOALS = {
  ping: (topo, pings) => pings.some(p => p.result === "ok" && topo.devices[p.to]?.kind === "pc" && p.to !== p.from),
  split: topo => Object.entries(topo.devices).some(([id, d]) => {
    if (d.kind !== "switch") return false;
    const seg = M.segments(topo);
    const used = new Set(topo.links.filter(l => l.a[0] === id || l.b[0] === id).map(l => (l.a[0] === id ? l.b[0] : l.a[0])).filter(o => topo.devices[o].kind === "pc").map(o => seg.of[`pc:${o}`]).filter(s => s != null));
    return used.size >= 2;
  }),
  trunk: topo => {
    const seg = M.segments(topo);
    return topo.links.some(l => topo.devices[l.a[0]].kind === "switch" && topo.devices[l.b[0]].kind === "switch" && M.carried(topo, l, seg).filter(s => seg.segments[s].hosts.length).length >= 2);
  },
  route: (topo, pings) => pings.some(p => p.result === "ok" && (p.routed || /^Routed/.test(p.reason || "")) && topo.devices[p.to]?.kind === "pc"),
  dhcp: topo => Object.values(topo.devices).some(d => d.kind === "pc" && d.dhcp && d.ip && d.server && !/^169\.254\./.test(d.ip)),
};

// The next thing to do for a goal, worked out from the network as it is now: { text, cmd?: [device, command] }.
// A hint that only repeats the plan doesn't help someone who is stuck part-way; this names the step they're on.
export function nextStep(topo, pings, goal) {
  const ids = k => Object.keys(topo.devices).filter(id => topo.devices[id].kind === k).sort();
  const pcs = ids("pc"), sws = ids("switch"), rts = ids("router");
  const peers = id => topo.links.filter(l => l.a[0] === id || l.b[0] === id).map(l => (l.a[0] === id ? l.b : l.a));
  const portTo = (sw, id) => topo.links.map(l => (l.a[0] === sw && l.b[0] === id ? l.a[1] : l.b[0] === sw && l.a[0] === id ? l.b[1] : null)).find(Boolean);
  const seg = M.segments(topo), segOf = id => seg.of[`pc:${id}`];
  const addr = id => topo.devices[id].ip && M.hostOk(topo.devices[id].ip, topo.devices[id].mask);
  // Each step carries a `move` (30 Nov, "Do the next step for me"): what applyMove does for the learner, through the
  // builder's own actions and the devices' real command lines.
  const need = (n, kind, label) => ({ text: `Add ${n === 1 ? `a ${label}` : `${n} more ${label}s`}: select + ${label === "PC" ? "PC" : label[0].toUpperCase() + label.slice(1)} in the toolbar above the network diagram.`, move: { add: kind } });
  const cable = (a, b) => ({ text: `Cable ${a} to ${b}: press Connect, then click ${a}, then ${b}. (Or select ${a} and use "Connect to" in its settings.)`, move: { cable: [a, b] } });
  const giveIp = (pc, ip, gw) => ({ text: `Give ${pc} an address: select it and, in Settings, type IP ${ip} and mask 255.255.255.0${gw ? `, gateway ${gw}` : ""}.`, move: { set: [pc, { ip, mask: "255.255.255.0", dhcp: false, ...(gw ? { gw } : {}) }] } });
  const ios = (dev, lines) => ({ ios: [dev, lines] });
  const suggest = (base, n) => { const o = pcs.map(id => topo.devices[id].ip).find(ip => ip && M.hostOk(ip, "255.255.255.0")); return o ? o.split(".").slice(0, 3).concat(String(10 + n)).join(".") : `${base}.${10 + n}`; };
  const vlansOn = sw => Object.keys(topo.devices[sw].vlans).map(Number).filter(v => v !== 1);
  const switchPcs = sw => peers(sw).filter(([o]) => topo.devices[o].kind === "pc").map(([o]) => o);
  const bothVlans = sw => ios(sw, ["vlan 10", "name Staff", "exit", "vlan 20", "name Guest", "exit"]);
  const access = (sw, port, v) => ios(sw, [`interface ${port}`, "switchport mode access", `switchport access vlan ${v}`, "exit"]);
  // The VLAN a PC's switch port puts it in (1 when it's on a switch's default, null when it isn't on a switch).
  const pcVlan = id => { const sw = peers(id).map(([o]) => o).find(o => topo.devices[o].kind === "switch"); if (!sw) return null; const pt = topo.devices[sw].ports[portTo(sw, id)]; return pt?.mode === "trunk" ? null : pt?.access ?? 1; };

  if (goal === "ping" || goal === "split") {
    if (!sws.length) return need(1, "switch", "switch");
    const sw = sws.find(s => switchPcs(s).length >= 2) || sws[0];
    if (pcs.length < 2) return need(2 - pcs.length, "pc", "PC");
    const loose = pcs.find(id => !peers(id).length);
    if (switchPcs(sw).length < 2 && loose) return cable(loose, sw);
    if (switchPcs(sw).length < 2) return { text: `Put two PCs on ${sw}: add a PC and cable it there.`, move: { pcOn: sw } };
    const [a, b] = switchPcs(sw);
    if (goal === "split") {
      const v = vlansOn(sw);
      if (v.length < 2) return { text: `Make ${v.length ? "one more VLAN" : "two VLANs"} on ${sw}: select it and use New VLAN (say ${v.includes(10) ? 20 : 10}, named ${v.includes(10) ? "Guest" : "Staff"}).`, cmd: [sw, `vlan ${v.includes(10) ? 20 : 10}`], move: bothVlans(sw) };
      const pa = portTo(sw, a), pb = portTo(sw, b), va = topo.devices[sw].ports[pa].access, vb = topo.devices[sw].ports[pb].access;
      if (va === vb) { const to = v.find(x => x !== va) ?? v[0]; return { text: `${a} and ${b} are both in VLAN ${va}. Select ${sw} and set ${pb} (to ${b}) to Mode access, Access VLAN ${to}.`, cmd: [sw, `interface ${pb.toLowerCase()} → switchport mode access → switchport access vlan ${to}`], move: access(sw, pb, to) }; }
      return { text: "Look at the colours: two VLANs, two broadcast domains. If the goal hasn't ticked, check both ports are in Mode access.", move: ios(sw, [`interface ${pa}`, "switchport mode access", `switchport access vlan ${va}`, "exit", `interface ${pb}`, "switchport mode access", `switchport access vlan ${vb}`, "exit"]) };
    }
    for (const id of [a, b]) if (!addr(id) && !topo.devices[id].dhcp) return giveIp(id, suggest("192.168.1", [a, b].indexOf(id)));
    if (topo.devices[b].dhcp && !addr(b)) return { text: `${b} is set to DHCP but has no address. Turn DHCP off and give it one by hand.`, move: { set: [b, { dhcp: false, ip: suggest("192.168.1", 1), mask: "255.255.255.0" }] } };
    if (!M.sameNet(topo.devices[a].ip, topo.devices[b].ip, topo.devices[a].mask)) { const ip = topo.devices[a].ip.split(".").slice(0, 3).concat(topo.devices[a].ip.endsWith(".20") ? "21" : "20").join("."); return { text: `${a} (${topo.devices[a].ip}) and ${b} (${topo.devices[b].ip}) are in different networks. Change ${b} to an address in ${M.network(topo.devices[a].ip, topo.devices[a].mask)}.`, move: { set: [b, { ip, mask: topo.devices[a].mask, dhcp: false }] } }; }
    if (segOf(a) !== segOf(b)) return { text: `${a} and ${b} are in different VLANs (different colours), so they can't reach each other without a router. Put both switch ports in the same VLAN.`, move: access(sw, portTo(sw, b), topo.devices[sw].ports[portTo(sw, a)].access ?? 1) };
    return { text: `Select ${a} and press Ping next to ${b}, or type it on ${a}'s command line.`, cmd: [a, `ping ${topo.devices[b].ip}`], move: { ping: [a, topo.devices[b].ip] } };
  }
  if (goal === "trunk") {
    if (sws.length < 2) return need(2 - sws.length, "switch", "switch");
    const [s1, s2] = sws, link = topo.links.find(l => sws.includes(l.a[0]) && sws.includes(l.b[0]));
    if (!link) return cable(s1, s2);
    const [x, y] = link.a[0] === s1 || link.a[0] === s2 ? [link.a, link.b] : [link.b, link.a];
    for (const [sw, p] of [x, y]) if (M.opMode(topo, sw, p) !== "trunk") return { text: `The cable between the switches isn't a trunk yet. Select ${sw} and set ${p} to Mode trunk.`, cmd: [sw, `interface ${p.toLowerCase()} → switchport mode trunk`], move: ios(sw, [`interface ${p}`, "switchport mode trunk", "exit"]) };
    for (const sw of [x[0], y[0]]) if (vlansOn(sw).length < 2) return { text: `${sw} needs both VLANs: select it and add VLAN 10 and VLAN 20 (a trunk only carries VLANs that exist on both switches).`, cmd: [sw, "vlan 10 → vlan 20"], move: bothVlans(sw) };
    for (const sw of [x[0], y[0]]) if (switchPcs(sw).length < 1) return { text: `Put a PC on ${sw}: add one and cable it, then set its port to an access VLAN.`, move: { pcOn: sw } };
    const pa = switchPcs(x[0])[0], pb = switchPcs(y[0])[0];
    const move = pcVlan(pa) !== 10 ? access(x[0], portTo(x[0], pa), 10) : pcVlan(pb) !== 20 ? access(y[0], portTo(y[0], pb), 20) : null;
    return { text: "Put the PCs on each switch into VLANs 10 and 20 (Mode access, Access VLAN). The trunk turns into a bundle of colours when it carries both.", ...(move ? { move } : {}) };
  }
  if (goal === "route") {
    if (!rts.length) return need(1, "router", "router");
    const r = rts[0], [rSw] = peers(r).find(([o]) => topo.devices[o].kind === "switch") || [];
    if (!sws.length) return need(1, "switch", "switch");
    if (!rSw) return cable(r, sws[0]);
    const swPort = portTo(rSw, r);
    const v = vlansOn(rSw);
    // The router joins two VLANs, so the switch needs two with a PC in each first: borrow the split goal's next step.
    const split = sw => { const t = topo.devices[sw]; return switchPcs(sw).map(pcVlan).filter(x => x != null && x !== 1 && vlansOn(sw).includes(x)); };
    if (v.length < 2 || new Set(split(rSw)).size < 2) {
      const pcsOn = switchPcs(rSw);
      if (pcsOn.length < 2) return { text: `${rSw} needs two PCs, one for each VLAN.`, move: pcs.find(id => !peers(id).length) ? { cable: [pcs.find(id => !peers(id).length), rSw] } : { pcOn: rSw } };
      if (v.length < 2) return { text: `${rSw} needs two VLANs with a PC in each first (the split goal).`, move: bothVlans(rSw) };
      const [p1, p2] = pcsOn;
      return { text: `${rSw} needs a PC in VLAN 10 and one in VLAN 20: set their switch ports to those access VLANs.`, move: pcVlan(p1) !== 10 ? access(rSw, portTo(rSw, p1), 10) : access(rSw, portTo(rSw, p2), 20) };
    }
    if (M.opMode(topo, rSw, swPort) !== "trunk") return { text: `Make ${rSw}'s port to the router (${swPort}) a trunk, so one cable carries both VLANs to ${r}.`, cmd: [rSw, `interface ${swPort.toLowerCase()} → switchport mode trunk`], move: ios(rSw, [`interface ${swPort}`, "switchport mode trunk", "exit"]) };
    const rp = topo.links.map(l => (l.a[0] === r ? l.a[1] : l.b[0] === r ? l.b[1] : null)).find(Boolean);
    const subs = topo.devices[r].ports[rp]?.subs || [];
    const used = [...new Set(split(rSw))].slice(0, 2);
    for (const vl of used) if (!subs.some(s => s.tag === vl && s.ip)) return { text: `${r} needs an address in VLAN ${vl}: select it and, on ${rp}, add VLAN tag ${vl} with IP 10.0.${vl}.1 mask 255.255.255.0.`, cmd: [r, `interface ${rp.toLowerCase()}.${vl} → encapsulation dot1q ${vl} → ip address 10.0.${vl}.1 255.255.255.0`], move: ios(r, [`interface ${rp}`, "no shutdown", "exit", `interface ${rp}.${vl}`, `encapsulation dot1q ${vl}`, `ip address 10.0.${vl}.1 255.255.255.0`, "exit"]) };
    const onVlan = pcs.filter(id => used.includes(pcVlan(id)));
    for (const [k, id] of onVlan.entries()) {
      const pc = topo.devices[id], mine = subs.find(s => s.tag === pcVlan(id) && s.ip), gw = mine && pc.ip && M.sameNet(mine.ip, pc.ip, mine.mask) ? mine : null;
      const want = mine ? `${mine.ip.split(".").slice(0, 3).join(".")}.${11 + k}` : null;
      if (!pc.ip || (!gw && !pc.dhcp)) { if (!pc.ip) return giveIp(id, want, mine.ip); return { text: `${id} (${pc.ip}) isn't in its VLAN's network. Give it an address in ${M.network(mine.ip, mine.mask)}, the network of ${r}'s address in VLAN ${pcVlan(id)}.`, move: { set: [id, { ip: want, mask: "255.255.255.0", gw: mine.ip, dhcp: false }] } }; }
      if (pc.gw !== gw.ip) return { text: `Set ${id}'s default gateway to ${gw.ip}, ${r}'s address in its VLAN: that's where it sends traffic for other networks.`, move: { set: [id, { gw: gw.ip }] } };
    }
    const a = onVlan[0], far = onVlan.find(id => pcVlan(id) !== pcVlan(a));
    return far ? { text: `Ping across: select ${a} and ping ${far} (${topo.devices[far].ip}).`, cmd: [a, `ping ${topo.devices[far].ip}`], move: { ping: [a, topo.devices[far].ip] } } : { text: "Put a PC in each VLAN, then ping from one to the other." };
  }
  if (goal === "dhcp") {
    if (!rts.length) return { text: "Load \"DHCP: hand out addresses\" under Start from for a head start, or add a router: press + Router.", move: { add: "router" } };
    const r = rts[0];
    if (!peers(r).length) return sws[0] || pcs[0] ? cable(r, sws[0] || pcs[0]) : need(1, "switch", "switch");
    const ifs = Object.entries(topo.devices[r].ports).flatMap(([p, x]) => x.subs.filter(s => s.ip).map(s => ({ p, ...s })));
    const rp = topo.links.map(l => (l.a[0] === r ? l.a[1] : l.b[0] === r ? l.b[1] : null)).find(Boolean);
    if (!ifs.length) return { text: `${r} needs an address on the port facing the PCs: select it and give ${rp} IP 192.168.1.1 mask 255.255.255.0.`, cmd: [r, `interface ${rp.toLowerCase()} → ip address 192.168.1.1 255.255.255.0 → no shutdown`], move: ios(r, [`interface ${rp}`, "ip address 192.168.1.1 255.255.255.0", "no shutdown", "exit"]) };
    const f = ifs[0], net = M.network(f.ip, f.mask).split("/")[0], pools = Object.entries(topo.devices[r].dhcp?.pools || {});
    const pe = pools.find(([, p]) => p.network && M.sameNet(p.network, f.ip, p.mask)), pool = pe?.[1], name = pe?.[0] || pools[0]?.[0] || "LAN";
    if (!pools.length) return { text: `Make a DHCP pool on ${r}. On its command line: enable, configure terminal, then ip dhcp pool LAN.`, cmd: [r, "enable → configure terminal → ip dhcp pool LAN"], move: ios(r, [`ip dhcp excluded-address ${f.ip}`, "ip dhcp pool LAN", "exit"]) };
    if (!pool) return { text: `${r}'s pool needs a network that matches its interface (${f.ip}). In the pool: network ${net} ${f.mask}.`, cmd: [r, `network ${net} ${f.mask}`], move: ios(r, [`ip dhcp pool ${name}`, `network ${net} ${f.mask}`, "exit"]) };
    if (!pool.gw) return { text: `Tell the PCs their gateway: in the pool, default-router ${f.ip}. Without it they get an address but can't leave their network.`, cmd: [r, `default-router ${f.ip}`], move: ios(r, [`ip dhcp pool ${name}`, `default-router ${f.ip}`, "exit"]) };
    const reach = id => peers(id).length > 0;
    const want = pcs.find(id => topo.devices[id].dhcp && reach(id) && (!topo.devices[id].server || /^169\.254\./.test(topo.devices[id].ip)));
    if (want) return { text: `${want} is set to DHCP. Ask for an address: on its command line, ipconfig /renew.`, cmd: [want, "ipconfig /renew"], move: { pcCmd: [want, "ipconfig /renew"] } };
    const pc = pcs.find(id => !topo.devices[id].dhcp && reach(id));
    if (pc) return { text: `Set ${pc} to get its address automatically: select it and tick "Get an address automatically (DHCP)".`, move: { dhcp: pc } };
    return { text: "Add a PC, cable it to the switch, and tick \"Get an address automatically (DHCP)\" in its settings.", move: { pcOn: sws[0] || r } };
  }
  return { text: "" };
}

// Carry out one move through the builder's own actions (ctx: add, connect, type, prompt, dhcp; the same ones the course
// uses). IOS lines run from global configuration, getting there from whatever mode the device's console is in, exactly as
// typed. Returns the lines typed, so the page can show them. Pure apart from ctx; tested in netbuilder-hints.test.
export function applyMove(ctx, move) {
  const typed = [], type = (d, l) => { ctx.type(d, l); typed.push(`${d}: ${l}`); };
  if (!move) return typed;
  if (move.add) ctx.add(move.add);
  else if (move.cable) ctx.connect(...move.cable);
  else if (move.set) Object.assign(ctx.topo.devices[move.set[0]], move.set[1]);
  else if (move.dhcp) ctx.dhcp(move.dhcp, true);
  else if (move.pcOn) { const id = ctx.add("pc"); ctx.connect(id, move.pcOn); }
  else if (move.ping) type(move.ping[0], `ping ${move.ping[1]}`);
  else if (move.pcCmd) type(...move.pcCmd);
  else if (move.ios) {
    const [d, lines] = move.ios;
    let p = ctx.prompt(d);
    if (/>$/.test(p)) { type(d, "enable"); p = ctx.prompt(d); }
    if (/\(config/.test(p)) type(d, "end");
    type(d, "configure terminal");
    for (const l of lines) type(d, l);
    type(d, "end");
  }
  return typed;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const KEY = "pn-netbuilder";
  const ac = new AbortController(), alive = () => root.isConnected || (ac.abort(), false);  // window listeners end with the page
  const done = new Set(solved);
  let finished = lab.goals.every(g => done.has(g.id));
  const hintsOpen = new Set();
  const topo = { devices: {}, links: [] };
  let layout = {}, cli, pings = [], selected = null, focus = null, connectFrom = null, connecting = false, tab = "settings";
  const undo = [], outs = {};

  // ---------- load / save / undo
  function load(raw, quiet) {
    const x = expand(raw);
    topo.devices = x.topo.devices; topo.links = x.topo.links; layout = x.layout;
    cli = createCli(topo); pings = cli.pings;
    for (const k of Object.keys(outs)) delete outs[k];
    selected = null; focus = null; connectFrom = null;
    if (!quiet) { save(); drawAll(); }
  }
  // A form edit changes a router behind its command line's back: let the command line re-read it.
  const refreshRouters = () => { for (const [id, d] of Object.entries(topo.devices)) if (d.kind === "router") cli.refresh(id); };
  const snapshot = () => clone({ devices: topo.devices, links: topo.links, layout });
  function save() { try { localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch (e) {} }
  function change(fn) {  // every edit: remember the previous state, apply, save, redraw
    undo.push(snapshot()); if (undo.length > 60) undo.shift();
    fn(); refreshRouters(); save();
  }
  function undoLast() {
    const prev = undo.pop(); if (!prev) return say("Nothing to undo.");
    const sel = selected; load(prev, true); selected = topo.devices[sel] ? sel : null; save(); drawAll(); say("Undone.");
  }

  // ---------- step by step (net/course.js) and the two modes
  const CKEY = "pn-nb-course-v2", MKEY = "pn-nb-mode", COURSE_DONE_KEY = "pn-nb-course-complete-v2";
  const stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
  let course = (() => { try { const c = JSON.parse(stored(CKEY)); if (c && Number.isInteger(c.i) && c.i >= 0 && c.i <= STEPS.length) return { i: c.i, done: c.done === true, started: c.started === true }; } catch {} return { i: 0, done: false, started: false }; })();
  let mode = ["step", "free"].includes(stored(MKEY)) ? stored(MKEY) : stored(KEY) ? "free" : "step";
  let stepStart = 0;
  const saveCourse = () => { try { localStorage.setItem(CKEY, JSON.stringify(course)); localStorage.setItem(MKEY, mode); } catch {} };
  const ctx = () => ({ topo, ran: cli.ran, pings: cli.pings.slice(Math.min(stepStart, cli.pings.length)), add: k => add(k), connect: (a, b) => cable(a, b),
    type: (d, l) => runCmd(d, l), prompt: d => cli.prompt(d), dhcp: (pc, on) => setDhcp(pc, on) });
  function drawCourse() {
    const box = $("nb-course"); if (!box) return;
    const labRoot = root.querySelector(".nb-lab");
    labRoot.classList.toggle("nb-stepmode", mode === "step");
    labRoot.classList.toggle("nb-first-pc", mode === "step" && course.i === 0 && !course.done && !Object.keys(topo.devices).length);
    root.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    box.hidden = mode !== "step";
    if (mode !== "step") return;
    if (course.i >= STEPS.length) {
      try { localStorage.setItem(COURSE_DONE_KEY, "1"); } catch {}
      box.innerHTML = `<p class="nb-c-done"><b>✓ Course finished.</b> You built a local network, configured and tested computers, reached another IP network, used DHCP and separated traffic with VLANs. You have seen the foundations; the later labs will return to the details and protections.</p>
        <div class="row"><a class="btn brand" href="${esc(backHref)}">Return to ${esc(backLabel)} →</a><button type="button" class="btn ghost" data-c="free">Continue in Free build</button><button type="button" class="btn ghost" data-c="again">Start the course again</button></div>`;
      return;
    }
    const st = STEPS[course.i];
    if (!course.started && !Object.keys(topo.devices).length) { course.started = true; saveCourse(); }
    if (course.started && !course.done && st.check(ctx())) { course.done = true; saveCourse(); }
    const fresh = !course.started;
    box.innerHTML = `<div class="nb-c-top"><span class="eyebrow">Chapter ${st.chapter + 1} of ${COURSE.length}: ${esc(st.chapterTitle)}</span><span class="mono">Step ${course.i + 1} of ${STEPS.length}</span></div>
      <p class="nb-c-intro">${esc(COURSE[st.chapter].intro || "")}</p>
      <div class="nb-c-bar" aria-hidden="true"><i style="width:${Math.round((course.i + (course.done ? 1 : 0)) / STEPS.length * 100)}%"></i></div>
      ${fresh ? `<p class="nb-c-fresh">${course.i ? "Your canvas has changed since this step." : "The course starts from an empty canvas."} <button type="button" class="btn ghost" data-c="fresh">Clear the canvas and start${course.i ? " again" : ""}</button></p>` : ""}
      ${course.done ? `<p class="nb-c-done"><b>✓ Done.</b> ${esc(st.why)}</p><div class="row"><button type="button" class="btn brand" data-c="next">${course.i + 1 < STEPS.length ? "Next step →" : "Finish"}</button></div>`
        : `<p class="nb-c-text">${esc(st.text)}</p>${courseLadder({ id: `c-${st.id}`, hints: st.hints })}<div class="row nb-c-act"><button type="button" class="btn ghost" data-c="do">Do this step for me</button>${course.i ? `<button type="button" class="link-btn" data-c="back">Back a step</button>` : ""}</div>`}`;
  }
  let courseLadder = () => "";
  function setMode(m) { mode = m; saveCourse(); if (m === "step") stepStart = cli.pings.length; drawCourse(); say(m === "step" ? "Step by step: follow the guide above the network diagram. The highlighted toolbar button shows the next action." : "Free build: add anything, as many as you like."); }
  function courseAction(c) {
    const st = STEPS[course.i];
    if (c === "next") { course = { i: course.i + 1, done: false, started: true }; if (course.i >= STEPS.length) { try { localStorage.setItem(COURSE_DONE_KEY, "1"); } catch {} } stepStart = cli.pings.length; saveCourse(); drawCourse(); $("nb-course").querySelector(".nb-c-text, .nb-c-done")?.setAttribute("tabindex", "-1"); $("nb-course").querySelector(".nb-c-text, .nb-c-done")?.focus(); return; }
    if (c === "back") { course = { i: Math.max(0, course.i - 1), done: false, started: true }; stepStart = cli.pings.length; saveCourse(); drawCourse(); return; }
    if (c === "do") { if (!course.started) return; st.act(ctx()); save(); drawAll(); say(`Done for you: ${st.text}`); return; }
    if (c === "fresh") { try { localStorage.removeItem(COURSE_DONE_KEY); } catch {} load(lab.scenarios.find(x => x.id === "blank").network); course = { i: 0, done: false, started: true }; stepStart = 0; saveCourse(); drawAll(); return; }
    if (c === "free") return setMode("free");
    if (c === "again") { try { localStorage.removeItem(COURSE_DONE_KEY); } catch {} load(lab.scenarios.find(x => x.id === "blank").network); course = { i: 0, done: false, started: true }; stepStart = 0; saveCourse(); drawAll(); }
  }
  // Add several of one kind at once; Quick build makes a switch with PCs already cabled and addressed.
  function addMany(kind, n) {
    const made = [];
    for (let k = 0; k < n; k++) { if (Object.keys(topo.devices).length >= LIMIT.devices) break; made.push(add(kind)); }
    say(made.length ? `Added ${made.join(", ")}.${made.length < n ? ` That's the limit of ${LIMIT.devices} devices.` : ""}` : `That's the limit of ${LIMIT.devices} devices.`);
  }
  function quickBuild(n, how, firstIp) {
    if (how === "static" && (M.ipNum(firstIp) == null || !M.hostOk(firstIp, "255.255.255.0"))) return say(`${firstIp} isn't a usable address. Try something like 192.168.1.10.`);
    if (Object.keys(topo.devices).length + n + 1 > LIMIT.devices) return say(`That would go over the limit of ${LIMIT.devices} devices.`);
    const sw = add("switch"), made = [];
    for (let k = 0; k < n; k++) {
      const id = add("pc", layout[sw][0]); cable(id, sw); made.push(id);
      if (how === "static") { const ip = M.ipNum(firstIp) + k; if (M.hostOk([24, 16, 8, 0].map(b => Math.floor(ip / 2 ** b) % 256).join("."), "255.255.255.0")) change(() => Object.assign(topo.devices[id], { ip: [24, 16, 8, 0].map(b => Math.floor(ip / 2 ** b) % 256).join("."), mask: "255.255.255.0" })); }
      else setDhcp(id, true);
    }
    selected = sw; drawAll(); root.querySelector(".nb-quick")?.removeAttribute("open");
    say(`Built ${sw} with ${made.length} PCs (${made[0]} to ${made.at(-1)}), ${how === "static" ? `addresses from ${firstIp}` : "set to DHCP: add a router with a pool, then ipconfig /renew on each"}.`);
  }

  // ---------- layout of the page
  root.innerHTML = `<div class="nb-lab stack">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Lab · ${esc(lab.track)} · sandbox</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <div class="nb-modes" role="group" aria-label="How do you want to build?"><button type="button" class="chip" data-mode="step" aria-pressed="false">Step by step</button><button type="button" class="chip" data-mode="free" aria-pressed="false">Free build</button></div>
    <section class="panel nb-course" id="nb-course" aria-label="Step by step course" hidden></section>
    <div class="nb-toolbar row" role="toolbar" aria-label="Network builder tools">
      <button class="btn" type="button" data-add="pc">+ PC</button><button class="btn" type="button" data-add="switch">+ Switch</button><button class="btn" type="button" data-add="router">+ Router</button>
      <button class="btn ghost" type="button" id="nb-connect" aria-pressed="false">Connect</button>
      <button class="btn ghost" type="button" id="nb-undo">Undo</button>
      <span class="nb-free row">
        <span class="nb-bulk"><label>Add <input type="number" id="nb-n" min="1" max="10" value="3" aria-label="How many to add"></label><select id="nb-kind" aria-label="What to add"><option value="pc">PCs</option><option value="switch">switches</option><option value="router">routers</option></select><button class="btn ghost" type="button" id="nb-addn">Add</button></span>
        <details class="nb-quick"><summary>Quick build</summary><div class="nb-quick-f"><label>A switch with <input type="number" id="nb-qn" min="1" max="12" value="4"> PCs,</label>
          <label><input type="radio" name="nb-qa" value="static" checked> fixed addresses from <input id="nb-qip" value="192.168.1.10" size="13" spellcheck="false" aria-label="First address"></label>
          <label><input type="radio" name="nb-qa" value="dhcp"> set to DHCP</label><button class="btn" type="button" id="nb-qgo">Build it</button></div></details>
        <label class="nb-scen">Start from <select id="nb-scenario">${lab.scenarios.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("")}</select></label>
        <button class="btn ghost" type="button" id="nb-load">Load</button>
      </span>
    </div>
    <p class="muted nb-help" id="nb-help"></p>
    <div class="nb-grid">
      <section class="panel nb-canvas" aria-labelledby="nb-canvas-h"><h2 class="sr-only" id="nb-canvas-h">Your network</h2>
        <div id="nb-svg"></div><svg class="nb-fx" id="nb-fx" aria-hidden="true"></svg></section>
      <div class="stack">
        <aside class="panel nb-side" id="nb-side" aria-label="Selected device"></aside>
        <section class="panel nb-goals nb-free-only"><div class="panel-title"><h2>Goals</h2><span class="mono" id="nb-count"></span></div><ol id="nb-goals"></ol><p class="nb-goalmsg" id="nb-goalmsg" aria-live="polite"></p>
          <details class="tbl simplification"><summary>How this differs from real networks</summary><p>${esc(lab.simplification)}</p></details></section>
      </div>
    </div>
    <div class="nb-grid2">
      <section class="panel"><h2>Who can talk to whom</h2><div id="nb-legend"></div></section>
      <section class="panel"><h2>Things to check</h2><div id="nb-issues"></div></section>
    </div>
    <p class="sr-only" id="nb-say" aria-live="polite"></p>
  </div>`;
  const $ = id => root.querySelector("#" + id);
  const say = text => { $("nb-say").textContent = ""; setTimeout(() => { $("nb-say").textContent = text; }, 30); $("nb-help").textContent = text; };

  // ---------- drawing
  function reachFrom(id) {
    if (!id || topo.devices[id]?.kind !== "pc") return null;
    const seg = M.segments(topo), out = {};
    for (const [other, d] of Object.entries(topo.devices)) {
      if (other === id) continue;
      if (d.kind === "pc" && d.ip) out[other] = M.ping(topo, id, d.ip, seg);
      if (d.kind === "router") { const sub = Object.values(d.ports).flatMap(p => p.subs).find(s => s.ip && M.sameNet(s.ip, topo.devices[id].ip, topo.devices[id].mask)) || Object.values(d.ports).flatMap(p => p.subs).find(s => s.ip); if (sub) out[other] = M.ping(topo, id, sub.ip, seg); }
    }
    return out;
  }
  // Frame what's been built: the devices' bounding box plus room for labels, never smaller than a third of the
  // canvas, at the canvas's shape. Kept still while a device is being dragged so the view doesn't chase it.
  let frozen = null;
  function viewBox() {
    if (frozen) return frozen;
    const pts = Object.values(layout);
    if (!pts.length) return `0 0 ${W} ${H}`;
    let [x0, y0, x1, y1] = [Math.min(...pts.map(p => p[0])) - 80, Math.min(...pts.map(p => p[1])) - 70, Math.max(...pts.map(p => p[0])) + 80, Math.max(...pts.map(p => p[1])) + 84];  // room below for the name and address under each device
    let w = Math.max(x1 - x0, W / 3), h = Math.max(y1 - y0, H / 3);
    if (w / h > W / H) h = w * H / W; else w = h * W / H;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return `${Math.round(cx - w / 2)} ${Math.round(cy - h / 2)} ${Math.round(w)} ${Math.round(h)}`;
  }
  function drawCanvas() {
    const seg = M.segments(topo), vb = viewBox();
    $("nb-fx").setAttribute("viewBox", vb);
    if (focus != null && !seg.segments[focus]) focus = null;
    $("nb-svg").innerHTML = Object.keys(topo.devices).length
      ? V.svg(topo, { layout, width: W, height: H, viewBox: vb, seg, focus, selected, reach: reachFrom(selected), interactive: true })
      : `<div class="empty nb-empty"><b>Your network starts here.</b><span>Select <strong>+ PC</strong> in the toolbar above to add your first computer.</span></div>`;
    const stp = M.spanningTree(topo, 1);
    const alternate = Object.entries(stp.ports).filter(([, role]) => role === "alternate").map(([key]) => { const parts = key.split(":"); return { id: parts[0], port: parts[1] }; });
    const switchCount = Object.keys(topo.devices).filter(id => topo.devices[id].kind === "switch").length;
    const stpPanel = switchCount >= 2 && stp.links
      ? '<section class="nb-stp-summary" aria-label="Spanning Tree status"><div><span class="eyebrow">LOOP PROTECTION · VLAN 1</span><b>Root bridge: ' + esc(stp.root || "None") + '</b><p>' +
        (alternate.length ? alternate.map(x => esc(x.id) + ' ' + esc(x.port) + ' is an alternate port and is not forwarding.').join(" ") : 'STP has no alternate port in the blocking role.') +
        '</p><small>Inspect the roles with <code>show spanning-tree</code>. To test recovery, shut down a forwarding uplink in Settings, then inspect the roles again.</small></div>' +
        Object.keys(topo.devices).filter(id => topo.devices[id].kind === "switch").map(id => '<button type="button" class="btn ghost" data-stp-inspect="' + esc(id) + '">Inspect ' + esc(id) + '</button>').join("") + '</section>'
      : "";
    $("nb-legend").innerHTML = V.legend(topo, seg, focus) + stpPanel;
    const iss = M.issues(topo, seg);
    $("nb-issues").innerHTML = iss.length ? `<ul class="nb-issues">${iss.map(i => `<li><button type="button" class="link-btn" data-pick="${esc(i.id)}">${esc(i.id)}</button> ${esc(i.text.replace(new RegExp(`^${i.id}:? `), ""))}</li>`).join("")}</ul>` : `<p class="muted">Nothing looks wrong.</p>`;
    if (connecting) root.querySelectorAll(".nv-dev").forEach(g => g.classList.toggle("nb-from", g.dataset.node === connectFrom));
    drawGoals();
  }
  function drawGoals() {
    for (const g of lab.goals) if (!done.has(g.id) && GOALS[g.id](topo, pings)) { done.add(g.id); onPart(g.id); $("nb-goalmsg").textContent = `Goal reached: ${g.text}`; }
    // An unfinished goal offers a hint (the steps in words); its open state survives the redraw after every change.
    $("nb-goals").innerHTML = lab.goals.map(g => `<li class="${done.has(g.id) ? "got" : ""}">${done.has(g.id) ? "✓ " : ""}${esc(g.text)}${done.has(g.id) ? `<span class="vl-why">${esc(g.why)}</span>`
      : (() => { const n = nextStep(topo, pings, g.id); return `<details class="nb-hint" data-g="${esc(g.id)}"${hintsOpen.has(g.id) ? " open" : ""}><summary>Hint</summary>${n.text ? `<p class="nb-next"><b>Next step:</b> ${esc(n.text)}</p>` : ""}${n.cmd ? `<p class="nb-cli">On ${esc(n.cmd[0])}'s command line: <span class="mono">${esc(n.cmd[1])}</span></p>` : ""}${n.move ? `<button type="button" class="btn ghost nb-gdo" data-gdo="${esc(g.id)}">Do the next step for me</button>` : ""}${g.hint ? `<details class="nb-plan"><summary>The whole plan</summary><p>${esc(g.hint)}</p></details>` : ""}</details>`; })()}</li>`).join("");
    $("nb-goals").querySelectorAll(".nb-hint").forEach(d => d.addEventListener("toggle", () => { d.open ? hintsOpen.add(d.dataset.g) : hintsOpen.delete(d.dataset.g); }));
    $("nb-count").textContent = `${lab.goals.filter(g => done.has(g.id)).length}/${lab.goals.length}`;
    if (!finished && lab.goals.every(g => done.has(g.id))) { finished = true; onComplete(); }
    drawCourse();
  }
  function drawAll() { drawCanvas(); drawSide(); }

  // ---------- the side panel: settings or command line for the selected device
  function drawSide() {
    const side = $("nb-side"), d = topo.devices[selected];
    if (!d) {
      side.innerHTML = `<h2>Nothing selected</h2><p class="muted">Click a device (or Tab to it and press Enter) to change its settings, open its command line, or see who it can reach. Drag devices to tidy the picture; arrow keys move the selected one.</p>`;
      return;
    }
    side.innerHTML = `<div class="panel-title"><h2>${esc(selected)}</h2><button class="link-btn" type="button" id="nb-del">Delete</button></div>
      <div class="row" role="tablist" aria-label="${esc(selected)} views">${["settings", "console"].map(t => `<button type="button" role="tab" class="chip" data-tab="${t}" aria-selected="${tab === t}">${t === "settings" ? "Settings" : "Command line"}</button>`).join("")}</div>
      <div id="nb-pane"></div>`;
    side.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { tab = b.dataset.tab; drawSide(); }));
    $("nb-del").addEventListener("click", () => { const id = selected; change(() => { M.removeDevice(topo, id); delete layout[id]; cli.forget(id); }); selected = null; drawAll(); say(`${id} deleted.`); });
    if (tab === "console") return drawConsole();
    const pane = $("nb-pane");
    pane.innerHTML = (d.kind === "pc" ? pcForm(d) : d.kind === "switch" ? switchForm(d) : routerForm(d)) + linksList();
    wireForm(pane, d);
  }
  const portLabel = (id, p) => { const l = M.linkOf(topo, id, p), o = l && (l.a[0] === id ? l.b : l.a); return o ? `${o[0]} ${o[1] === "NIC" ? "" : o[1]}`.trim() : "nothing"; };
  function linksList() {
    const mine = topo.links.filter(l => l.a[0] === selected || l.b[0] === selected);
    const others = Object.keys(topo.devices).filter(id => id !== selected);
    return `<h3 class="eyebrow">Cables</h3>${mine.length ? `<ul class="nb-cables">${mine.map((l, i) => { const [me, o] = l.a[0] === selected ? [l.a, l.b] : [l.b, l.a]; return `<li>${esc(me[1])} → ${esc(o[0])} ${o[1] === "NIC" ? "" : esc(o[1])} <button type="button" class="link-btn" data-unplug="${i}">Unplug</button></li>`; }).join("")}</ul>` : `<p class="muted">Not connected.</p>`}
      ${others.length ? `<div class="row nb-plug"><label>Connect to <select id="nb-plug-to">${others.map(o => `<option>${esc(o)}</option>`).join("")}</select></label><button type="button" class="btn ghost" id="nb-plug">Connect</button></div>` : ""}`;
  }
  const field = (k, label, v, hint = "") => `<label class="nb-field">${label}<input data-k="${k}" value="${esc(v)}" spellcheck="false" autocomplete="off" inputmode="decimal">${hint ? `<span class="muted">${hint}</span>` : ""}</label>`;
  function pcForm(d) {
    const others = Object.entries(topo.devices).filter(([id, x]) => id !== selected && (x.kind === "pc" ? x.ip : x.kind === "router"));
    const r = reachFrom(selected) || {};
    const auto = !!d.dhcp;
    return `<label class="nb-check nb-dhcp"><input type="checkbox" id="nb-dhcp"${auto ? " checked" : ""}> Get an address automatically (DHCP)</label>
      ${auto ? `<p class="muted nb-dhcp-say">${d.server && !/^169\.254\./.test(d.ip) ? `Leased from the DHCP server at ${esc(d.server)}.` : /^169\.254\./.test(d.ip) ? "No DHCP server answered, so Windows gave itself a link-local (169.254) address. Set up a pool on the router, then run ipconfig /renew." : "Waiting for an address: run ipconfig /renew on this PC's command line."}</p>` : ""}
      <div class="nb-form${auto ? " nb-auto" : ""}">${field("ip", "IP address", d.ip, d.ip && M.ipNum(d.ip) != null && M.prefixOf(d.mask) != null ? `Network ${M.network(d.ip, d.mask)}` : "")}${field("mask", "Subnet mask", d.mask)}${field("gw", "Default gateway", d.gw, "The router address this PC sends other networks' traffic to")}</div>
      ${others.length ? `<h3 class="eyebrow">Can ${esc(selected)} reach them?</h3><ul class="nb-reach">${others.map(([id]) => r[id] ? `<li class="${r[id].result === "ok" ? "ok" : "no"}"><b>${r[id].result === "ok" ? "✓" : "✗"} ${esc(id)}</b> <span>${esc(r[id].reason)}</span> <button type="button" class="link-btn" data-ping="${esc(id)}">Ping</button></li>` : "").join("")}</ul>` : ""}`;
  }
  function switchForm(d) {
    const vl = Object.entries(d.vlans).map(([v, n]) => [Number(v), n]).sort((a, b) => a[0] - b[0]);
    const used = Object.keys(d.ports).filter(p => M.linkOf(topo, selected, p));
    const opt = (sel) => vl.map(([v, n]) => `<option value="${v}"${v === sel ? " selected" : ""}>${v} ${esc(n)}</option>`).join("");
    return `<h3 class="eyebrow">VLANs</h3><ul class="nb-vlans">${vl.map(([v, n]) => `<li><b>${v}</b> ${v === 1 ? "default" : `<input data-vname="${v}" value="${esc(n)}" aria-label="Name of VLAN ${v}" maxlength="32"> <button type="button" class="link-btn" data-vdel="${v}" aria-label="Delete VLAN ${v}">Delete</button>`}</li>`).join("")}</ul>
      <div class="row nb-addv"><label>New VLAN <input id="nb-newv" inputmode="numeric" placeholder="10" size="5"></label><label>Name <input id="nb-newn" placeholder="Staff" maxlength="32" size="10"></label><button type="button" class="btn ghost" id="nb-addv">Add</button></div>
      <h3 class="eyebrow">Connected ports</h3>${used.length ? `<div class="nb-ports">${used.map(p => { const x = d.ports[p], op = M.opMode(topo, selected, p); return `<fieldset class="nb-port"><legend><b>${esc(p)}</b> → ${esc(portLabel(selected, p))} <span class="tag">${op === "trunk" ? "trunking" : "access"}</span></legend>
        <label>Mode <select data-port="${p}" data-pk="mode">${MODES.map(m => `<option${m === x.mode ? " selected" : ""}>${m}</option>`).join("")}</select></label>
        ${op === "trunk" ? `<label>Native VLAN <select data-port="${p}" data-pk="native">${opt(x.native)}</select></label><label>Allowed VLANs <input data-port="${p}" data-pk="allowed" value="${x.allowed ? compress(x.allowed) || "none" : "all"}" spellcheck="false"></label>` : `<label>VLAN <select data-port="${p}" data-pk="access">${opt(x.access)}</select></label>`}
        <label class="nb-check"><input type="checkbox" data-port="${p}" data-pk="portfast"${x.portfast ? " checked" : ""}> Edge port (PortFast)</label>
        <label class="nb-check"><input type="checkbox" data-port="${p}" data-pk="bpduGuard"${x.bpduGuard ? " checked" : ""}> BPDU Guard</label>
        <label class="nb-check"><input type="checkbox" data-port="${p}" data-pk="dhcpTrusted"${x.dhcpTrusted ? " checked" : ""}> Trust DHCP server traffic</label>
        <p class="nb-port-alert">${M.bpduGuardState(topo, selected, p) ? "Err-disabled: BPDU Guard detected another switch on this edge port." : ""}</p>
        <label class="nb-check"><input type="checkbox" data-port="${p}" data-pk="shutdown"${x.shutdown ? " checked" : ""}> Shut down</label></fieldset>`; }).join("")}</div>` : `<p class="muted">No cables yet. Unused ports aren't shown.</p>`}`;
  }
  function routerForm(d) {
    return `<p class="muted">Give a port an address on each network it should route for. For one cable carrying several VLANs (router on a stick), add an address per VLAN and set the switch port to trunk.</p>
      ${Object.entries(d.ports).map(([p, x]) => `<fieldset class="nb-port"><legend><b>${esc(p)}</b> → ${esc(portLabel(selected, p))}</legend>
        ${x.subs.map((s, i) => `<div class="nb-sub"><label>VLAN tag <input data-sub="${p}|${i}" data-sk="tag" value="${s.tag ?? ""}" placeholder="none" size="4" inputmode="numeric"></label><label>IP <input data-sub="${p}|${i}" data-sk="ip" value="${esc(s.ip)}" size="13" spellcheck="false"></label><label>Mask <input data-sub="${p}|${i}" data-sk="mask" value="${esc(s.mask)}" size="13" spellcheck="false"></label><button type="button" class="link-btn" data-subdel="${p}|${i}">Remove</button></div>`).join("")}
        <div class="row"><button type="button" class="btn ghost" data-subadd="${p}">+ Address</button><label class="nb-check"><input type="checkbox" data-rshut="${p}"${x.shutdown ? " checked" : ""}> Shut down</label></div></fieldset>`).join("")}
      <h3 class="eyebrow">DHCP pools</h3>${Object.keys(d.dhcp?.pools || {}).length ? `<ul class="nb-pools">${Object.entries(d.dhcp.pools).map(([n, p]) => `<li><b class="mono">${esc(n)}</b> ${p.network ? `${esc(M.network(p.network, p.mask))}` : "no network yet"}${p.gw ? `, gateway ${esc(p.gw)}` : ""} · ${Object.keys(d.dhcp.bindings).filter(ip => p.network && M.sameNet(ip, p.network, p.mask)).length} leased</li>`).join("")}</ul>`
        : `<p class="muted">None yet. Set one up on the Command line tab: <span class="mono">ip dhcp pool LAN</span>, then <span class="mono">network</span> and <span class="mono">default-router</span>.</p>`}`;
  }
  // Settings edits apply as you type, so the picture changes live. Structural edits redraw the panel too.
  function wireForm(pane, d) {
    let typing = false;
    const live = fn => { if (!typing) { undo.push(snapshot()); typing = true; } fn(); refreshRouters(); save(); drawCanvas(); };
    if (d.kind === "pc" && d.dhcp) pane.querySelectorAll("[data-k]").forEach(i => { i.readOnly = true; });
    $("nb-dhcp")?.addEventListener("change", e => {
      const on = e.target.checked, id = selected;
      const r = setDhcp(id, on);
      drawAll(); $("nb-dhcp")?.focus();
      say(!on ? `${id} now has a fixed address: edit it below.` : r.ok ? `${id} got ${r.ip} from ${r.router}'s pool ${r.pool}.` : `No DHCP server answered ${id}, so it gave itself ${d.ip}. Set up a pool on a router in its network.`);
    });
    pane.querySelectorAll("[data-k]").forEach(i => {
      i.addEventListener("input", () => live(() => { d[i.dataset.k] = i.value.trim().slice(0, 15); }));
      // "change" fires as focus leaves (Tab to the next box): redraw once focus has landed, and keep it where it went.
      // (Refocusing the changed box sent the mask into the IP address box when tabbing from one to the other.)
      i.addEventListener("change", () => {
        typing = false;
        setTimeout(() => {
          const k = document.activeElement?.dataset?.k, inPane = $("nb-pane")?.contains(document.activeElement);
          drawSide();
          if (inPane && k) $("nb-pane").querySelector(`[data-k="${k}"]`)?.focus();
        }, 0);
      });
    });
    pane.querySelectorAll("[data-vname]").forEach(i => i.addEventListener("input", () => live(() => { d.vlans[i.dataset.vname] = i.value.trim().slice(0, 32) || `VLAN${i.dataset.vname.padStart(4, "0")}`; })));
    pane.querySelectorAll("[data-vdel]").forEach(b => b.addEventListener("click", () => { change(() => { delete d.vlans[b.dataset.vdel]; }); drawAll(); say(`VLAN ${b.dataset.vdel} deleted. Ports still assigned to it are now inactive.`); }));
    $("nb-addv")?.addEventListener("click", () => {
      const v = Number($("nb-newv").value), n = $("nb-newn").value.trim().slice(0, 32);
      if (!Number.isInteger(v) || v < 2 || v > 1001) return say("Use a VLAN number from 2 to 1001 (1 always exists).");
      change(() => { d.vlans[v] = n || `VLAN${String(v).padStart(4, "0")}`; }); drawAll(); say(`VLAN ${v} added to ${selected}.`);
    });
    pane.querySelectorAll("[data-port]").forEach(i => i.addEventListener("change", () => {
      const port = d.ports[i.dataset.port], k = i.dataset.pk;
      // Allowed VLANs take what IOS takes: all, none, or a list with ranges (10,20-25).
      const list = k === "allowed" ? i.value.trim().toLowerCase() : "";
      const parsed = k !== "allowed" || list === "all" || !list || list === "none" ? true : parseList(list, 1, 4094);
      if (!parsed) { drawAll(); say(`${selected} ${i.dataset.port}: "${list}" isn't a VLAN list. Use all, none, or numbers and ranges like 10,20-25.`); return; }
      change(() => {
        if (k === "shutdown") port.shutdown = i.checked;
        else if (k === "portfast" || k === "bpduGuard" || k === "dhcpTrusted") port[k] = i.checked;
        else if (k === "allowed") port.allowed = list === "all" || !list ? null : list === "none" ? [] : parsed;
        else if (k === "mode") port.mode = i.value;
        else port[k] = Number(i.value);
      });
      drawAll(); say(`${selected} ${i.dataset.port}: ${k} changed.`);
    }));
    pane.querySelectorAll("[data-sub]").forEach(i => i.addEventListener("input", () => {
      const [p, n] = i.dataset.sub.split("|"), s = d.ports[p].subs[Number(n)];
      live(() => { if (i.dataset.sk === "tag") s.tag = vid(Number(i.value)) && i.value.trim() ? Number(i.value) : null; else s[i.dataset.sk] = i.value.trim().slice(0, 15); });
    }));
    pane.querySelectorAll("[data-subadd]").forEach(b => b.addEventListener("click", () => { const p = d.ports[b.dataset.subadd]; if (p.subs.length >= LIMIT.subs) return; change(() => { p.subs.push({ tag: null, ip: "", mask: "255.255.255.0" }); }); drawSide(); }));
    pane.querySelectorAll("[data-subdel]").forEach(b => b.addEventListener("click", () => { const [p, n] = b.dataset.subdel.split("|"); change(() => { d.ports[p].subs.splice(Number(n), 1); }); drawAll(); }));
    pane.querySelectorAll("[data-rshut]").forEach(i => i.addEventListener("change", () => { change(() => { d.ports[i.dataset.rshut].shutdown = i.checked; }); drawAll(); }));
    pane.querySelectorAll("[data-ping]").forEach(b => b.addEventListener("click", () => pingTo(b.dataset.ping)));
    pane.querySelectorAll("[data-unplug]").forEach(b => b.addEventListener("click", () => { const mine = topo.links.filter(l => l.a[0] === selected || l.b[0] === selected), l = mine[Number(b.dataset.unplug)]; change(() => M.disconnect(topo, l)); drawAll(); say("Cable unplugged."); }));
    $("nb-plug")?.addEventListener("click", () => cable(selected, $("nb-plug-to").value));
  }

  // Type a line on a device's command line (the console form, and the course's "Do this step for me").
  function runCmd(id, line) {
    undo.push(snapshot());
    const ps = cli.prompt(id), res = cli.exec(id, line);
    outs[id] ??= "";
    outs[id] += `<div><span class="term-ps">${esc(ps)}</span>${esc(line)}</div>${res.out ? `<div class="${res.error ? "t-err" : ""}">${esc(res.out)}</div>` : ""}`;
    const out = $("nb-out");
    if (out && selected === id) { out.innerHTML = outs[id]; out.scrollTop = out.scrollHeight; }
    if ($("nb-ps") && selected === id) $("nb-ps").textContent = cli.prompt(id);
    if (res.ping) markPing(id, res.ping);
    save(); drawCanvas();
    return res;
  }
  // DHCP on or off for a PC (its settings checkbox, and the course). On asks for an address straight away, as Windows does.
  function setDhcp(id, on) {
    const d = topo.devices[id]; let r = null;
    change(() => {
      d.dhcp = on;
      if (on) r = M.dhcpLease(topo, id);
      else { for (const x of Object.values(topo.devices)) if (x.kind === "router" && x.dhcp) for (const [ip, h] of Object.entries(x.dhcp.bindings)) if (h === id) delete x.dhcp.bindings[ip]; delete d.server; delete d.dns; }
    });
    return r;
  }
  // ---------- the command line in the side panel
  function drawConsole() {
    const pane = $("nb-pane"), kind = topo.devices[selected].kind;
    outs[selected] ??= `<div class="muted">${kind === "pc" ? "Windows command prompt: ipconfig, ping." : kind === "switch" ? "Cisco IOS: enable, configure terminal, vlan, interface… Type ? for help." : "Routers are set up in Settings here."}</div>`;
    pane.innerHTML = `<div class="term-shell nb-term"><div class="term-out" id="nb-out" aria-live="polite" tabindex="0" aria-label="Console output">${outs[selected]}</div>
      <form class="term-in" id="nb-form"><label class="sr" for="nb-in">Command for ${esc(selected)}</label><span class="term-ps" id="nb-ps">${esc(cli.prompt(selected))}</span><input id="nb-in" autocomplete="off" autocapitalize="off" spellcheck="false"></form></div>`;
    const out = $("nb-out"), input = $("nb-in");
    out.scrollTop = out.scrollHeight;
    $("nb-form").addEventListener("submit", e => {
      e.preventDefault();
      runCmd(selected, input.value);
      input.value = "";
    });
    let h = null;
    input.addEventListener("keydown", e => {
      const hist = cli.history(selected);
      if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); h = h == null ? hist.length - 1 : Math.max(0, h - 1); input.value = hist[h]; }
      else if (e.key === "ArrowDown" && h != null) { e.preventDefault(); h = Math.min(hist.length, h + 1); input.value = hist[h] || ""; if (h >= hist.length) h = null; }
      else if (e.key === "Tab" && input.value) { e.preventDefault(); input.value = cli.complete(selected, input.value); }
    });
    input.focus();
  }

  // ---------- pings: run from the Settings list, animated along the real path
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function pingTo(target) {
    const d = topo.devices[target], ip = d.kind === "pc" ? d.ip : Object.values(d.ports).flatMap(p => p.subs).find(s => s.ip)?.ip;
    const res = cli.exec(selected, `ping ${ip}`);
    outs[selected] = (outs[selected] || "") + `<div><span class="term-ps">C:\\&gt;</span>ping ${esc(ip)}</div><div>${esc(res.out)}</div>`;
    if (res.ping) markPing(selected, res.ping);
    drawCanvas(); drawSide();
  }
  function markPing(from, r) {
    const last = pings.at(-1);
    if (last) last.routed = r.result === "ok" && /^Routed/.test(r.reason || "");
    const hops = [from, ...(r.via || [])];
    const path = hops.slice(1).reduce((acc, h) => [...acc, ...M.route(topo, acc.at(-1), h).slice(1)], [from]);
    say(`${r.result === "ok" ? "Reply" : "No reply"}: ${r.reason}`);
    animate(path, r.result === "ok");
    drawGoals();
  }
  function animate(path, ok) {
    const fx = $("nb-fx"), pts = path.map(id => layout[id]).filter(Boolean);
    if (pts.length < 2) return;
    const line = `<polyline class="nb-path ${ok ? "ok" : "no"}" points="${pts.map(p => p.join(",")).join(" ")}"/>`;
    if (reduced) { fx.innerHTML = line; setTimeout(() => { fx.innerHTML = ""; }, 1800); return; }
    fx.innerHTML = `${line}<circle class="nb-pkt ${ok ? "ok" : "no"}" r="7"/>`;
    const dot = fx.querySelector("circle"), seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = seg.reduce((a, b) => a + b, 0) || 1;
    const t0 = performance.now(), dur = 300 + total * 2.2;
    const step = now => {
      let d = Math.min(1, (now - t0) / dur) * total, i = 0;
      while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const f = seg[i] ? d / seg[i] : 0, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
      dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      if (now - t0 < dur) requestAnimationFrame(step); else setTimeout(() => { fx.innerHTML = ""; }, 700);
    };
    requestAnimationFrame(step);
  }

  // ---------- adding, cabling, selecting and moving devices
  function add(kind, nearX) {
    if (Object.keys(topo.devices).length >= LIMIT.devices) return say(`That's the limit of ${LIMIT.devices} devices.`);
    const id = M.nextId(topo, { pc: "PC", switch: "S", router: "R" }[kind]);
    change(() => {
      topo.devices[id] = kind === "pc" ? M.makePc() : kind === "switch" ? M.makeSwitch() : M.makeRouter();
      layout[id] = freeSpot(kind, nearX);
    });
    selected = id; tab = "settings"; drawAll(); say(`${id} added. Connect it with the Connect button or from its Cables list.`);
    return id;
  }
  // Somewhere clear for a new device: routers along the top, switches in the middle, PCs along the bottom.
  const freeSpot = (kind, nearX) => freeSpotIn(Object.values(layout), kind, nearX);
  function cable(a, b) {
    if (topo.links.length >= LIMIT.links) return say(`That's the limit of ${LIMIT.links} cables.`);
    let r;
    change(() => { r = M.connect(topo, a, b); });
    if (r.error) { undo.pop(); return say(r.error); }
    drawAll(); say(`Cabled ${r.link.a[0]} ${r.link.a[1]} to ${r.link.b[0]} ${r.link.b[1]}.`);
  }
  function pick(id) {
    if (connecting) {
      if (!connectFrom) { connectFrom = id; drawCanvas(); return say(`Connecting from ${id}: now pick the device to cable it to (Esc to stop).`); }
      const from = connectFrom; connectFrom = null; cable(from, id);
      // Step by step: one cable, then back to selecting, so the next instruction ("select PC1") works as it reads.
      if (mode === "step") { setConnecting(false); say(`Cabled ${from} to ${id}. Connect is off again: press it for another cable.`); }
      return;
    }
    if (selected !== id) { selected = id; tab = "settings"; drawAll(); }
    say(V.describe(topo, id, M.segments(topo)));
  }
  function setConnecting(on) { connecting = on; connectFrom = null; $("nb-connect").setAttribute("aria-pressed", on); root.querySelector(".nb-canvas").classList.toggle("connecting", on); drawCanvas(); say(on ? "Connect mode: pick two devices to cable together." : "Connect mode off."); }

  const svgPoint = e => { const s = $("nb-svg").querySelector("svg"), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(s.getScreenCTM().inverse()); };
  let drag = null;
  $("nb-svg").addEventListener("pointerdown", e => {
    const g = e.target.closest(".nv-dev"); if (!g) return;
    const id = g.dataset.node, p = svgPoint(e);
    drag = { id, dx: layout[id][0] - p.x, dy: layout[id][1] - p.y, moved: false, start: snapshot() };
    frozen = viewBox();
    e.preventDefault();
  });
  window.addEventListener("pointermove", e => {
    if (!alive() || !drag) return;
    const p = svgPoint(e), x = Math.min(W - 45, Math.max(45, p.x + drag.dx)), y = Math.min(H - 40, Math.max(40, p.y + drag.dy));
    if (!drag.moved && Math.hypot(x - layout[drag.id][0], y - layout[drag.id][1]) < 4) return;
    drag.moved = true; layout[drag.id] = [x, y]; drawCanvas();
  }, { signal: ac.signal });
  window.addEventListener("pointerup", () => {
    if (!alive() || !drag) return;
    const d = drag; drag = null; frozen = null;
    if (d.moved) { undo.push(d.start); save(); drawCanvas(); } else pick(d.id);
  }, { signal: ac.signal });
  $("nb-svg").addEventListener("keydown", e => {
    const g = e.target.closest(".nv-dev"); if (!g) return;
    const id = g.dataset.node;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(id); $("nb-svg").querySelector(`[data-node="${id}"]`)?.focus(); return; }
    const step = e.shiftKey ? 40 : 10, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); change(() => { layout[id] = [Math.min(W - 45, Math.max(45, layout[id][0] + mv[0])), Math.min(H - 40, Math.max(40, layout[id][1] + mv[1]))]; }); drawCanvas(); $("nb-svg").querySelector(`[data-node="${id}"]`)?.focus(); }
    if (e.key === "Delete") { e.preventDefault(); selected = id; $("nb-del")?.click(); }
  });
  // Clicking empty canvas, or Escape, lets go of the selection.
  $("nb-svg").addEventListener("click", e => { if (!e.target.closest(".nv-dev") && !connecting && selected) { selected = null; drawAll(); } });
  root.addEventListener("keydown", e => {
    if (e.key === "Escape" && !connecting && selected && !e.target.matches("input, select, textarea")) { selected = null; drawAll(); }
    if (e.key === "Escape" && connecting) setConnecting(false); if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.target.matches("input, textarea")) { e.preventDefault(); undoLast(); } });
  // "Do the next step for me" on a goal: carry out the step its hint names (one per press), through the same actions the
  // learner has, typing IOS into the device's own command line so they can see it. Undo takes it back.
  function goalStep(id) {
    const n = nextStep(topo, pings, id); if (!n.move) return;
    const ios = n.move.ios || n.move.ping || n.move.pcCmd;
    if (!ios) undo.push(snapshot());
    const typed = applyMove(ctx(), n.move);
    if (n.move.set) { const d = n.move.set[0]; if (topo.devices[d].dhcp) setDhcp(d, true); }
    if (ios) { selected = ios[0]; tab = "console"; }
    else if (n.move.set || n.move.dhcp) { selected = n.move.set?.[0] || n.move.dhcp; tab = "settings"; }
    hintsOpen.add(id); save(); drawAll();
    say(`Done for you: ${n.text.split(/[.:]\s/)[0]}.${typed.length ? ` Typed on ${typed[0].split(":")[0]}: ${typed.map(t => t.split(": ").slice(1).join(": ")).join(", ")}.` : ""}`);
    root.querySelector(`[data-gdo="${CSS.escape(id)}"]`)?.focus();
  }
  root.addEventListener("click", e => {
    const gd = e.target.closest("[data-gdo]"); if (gd) { goalStep(gd.dataset.gdo); return; }
    const stp = e.target.closest("[data-stp-inspect]");
    if (stp && topo.devices[stp.dataset.stpInspect]) {
      selected = stp.dataset.stpInspect; tab = "console"; drawSide(); runCmd(selected, "show spanning-tree"); drawSide(); return;
    }
    const k = e.target.closest("[data-seg]"); if (k) { focus = focus === Number(k.dataset.seg) ? null : Number(k.dataset.seg); drawCanvas(); root.querySelector(`#nb-legend [data-seg="${k.dataset.seg}"]`)?.focus(); }
    const p = e.target.closest("[data-pick]"); if (p && topo.devices[p.dataset.pick]) { selected = p.dataset.pick; tab = "settings"; drawAll(); }
  });
  root.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => add(b.dataset.add)));
  $("nb-connect").addEventListener("click", () => setConnecting(!connecting));
  $("nb-undo").addEventListener("click", undoLast);
  courseLadder = hintLadder($("nb-course"), drawCourse);
  root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
  $("nb-course").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) courseAction(b.dataset.c); });
  $("nb-addn").addEventListener("click", () => addMany($("nb-kind").value, Math.max(1, Math.min(10, Number($("nb-n").value) || 1))));
  $("nb-qgo").addEventListener("click", () => quickBuild(Math.max(1, Math.min(12, Number($("nb-qn").value) || 1)), root.querySelector('input[name="nb-qa"]:checked').value, $("nb-qip").value.trim()));
  $("nb-load").addEventListener("click", () => {
    const s = lab.scenarios.find(x => x.id === $("nb-scenario").value);
    undo.push(snapshot()); load(s.network); say(`Loaded: ${s.label}. ${s.about}`);
  });

  // Start from what this browser saved last time, or the first scenario.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  const blank = lab.scenarios.find(x => x.id === "blank").network;
  const hasSaved = saved && Object.keys(saved.devices || {}).length;
  // Step by step starts on an empty canvas; Free build starts from the first example (or the saved network).
  load(hasSaved ? saved : mode === "step" ? blank : lab.scenarios[0].network, true);
  if (!hasSaved && mode === "step") course.started = true;
  drawAll();
  say(hasSaved ? "Your saved network is back." : mode === "step" ? "Step by step: follow the guide above the network diagram. The highlighted toolbar button shows the next action. Switch to Free build any time." : lab.scenarios[0].about);
  return { topo, cli: () => cli };
}
