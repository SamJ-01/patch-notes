// Network builder: a sandbox like Packet Tracer, built for seeing. Add PCs, switches and routers, cable them,
// set IP addresses, VLANs, trunks and router subinterfaces (with forms or the command line), and the diagram
// redraws every broadcast domain in its own colour as you go. Pick a PC to see who it can reach, and why not.
// Pure parts (expand, sanitize, goals) are tested in tests/netbuilder.test.mjs; the model is net/model.js.
import * as M from "../net/model.js";
import * as V from "../net/view.js";
import { createCli, parseList, compress } from "./vlan.js";
import { COURSE, STEPS } from "../net/course.js";
import * as TR from "../net/trace.js";
import * as FX from "../net/faults.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
export const W = 900, H = 600, LIMIT = { devices: 30, links: 60, subs: 8 };
// The canvas view (14 Dec, "a professional application"): a viewBox [x, y, w, h] over the 900 x 600 floor. Fit frames the
// devices with room for their labels, never closer than MIN_FIT wide so a lone PC is drawn at its real size and about ten
// devices fit; zooming keeps the point under the pointer still; panning keeps the view's centre over the floor.
export const MIN_FIT = 640, ZOOM_LIMITS = [W / 6, W * 1.6];
export function fitBox(pts, minW = MIN_FIT, aspect = W / H) {
  if (!pts.length) return aspect === W / H ? [0, 0, W, H] : fitBox([[W / 2, H / 2]], W, aspect);
  const [x0, y0, x1, y1] = [Math.min(...pts.map(p => p[0])) - 80, Math.min(...pts.map(p => p[1])) - 70, Math.max(...pts.map(p => p[0])) + 80, Math.max(...pts.map(p => p[1])) + 84];
  let w = Math.max(x1 - x0, minW), h = Math.max(y1 - y0, minW / aspect);
  if (w / h > aspect) h = w / aspect; else w = h * aspect;
  return [Math.round((x0 + x1) / 2 - w / 2), Math.round((y0 + y1) / 2 - h / 2), Math.round(w), Math.round(h)];
}
export function zoomAt([x, y, w, h], factor, fx = x + w / 2, fy = y + h / 2) {
  const nw = Math.min(ZOOM_LIMITS[1], Math.max(ZOOM_LIMITS[0], w / factor)), k = nw / w;
  return clampView([fx - (fx - x) * k, fy - (fy - y) * k, nw, h * k]);
}
export function panBy([x, y, w, h], dx, dy) { return clampView([x + dx, y + dy, w, h]); }
function clampView([x, y, w, h]) {
  const cx = Math.min(W, Math.max(0, x + w / 2)), cy = Math.min(H, Math.max(0, y + h / 2));
  return [cx - w / 2, cy - h / 2, w, h].map(n => Math.round(n * 10) / 10);
}
export const zoomPercent = vb => Math.round(W / vb[2] * 100);
// Keyboard shortcuts, one place for the toolbar's titles and the handler. Never digits, "/" or "?" (the site's own).
export const KEYS = { pc: "P", switch: "S", router: "R", connect: "C", del: "Delete", undo: "Ctrl+Z", redo: "Ctrl+Shift+Z", zin: "+", zout: "-", fit: "F", copy: "Ctrl+C", paste: "Ctrl+V", dup: "Ctrl+D", all: "Ctrl+A" };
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

// ---------- editing comforts (pure, tested in netedit.test)
const numIp = n => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join(".");
const PREFIX = { pc: "PC", switch: "S", router: "R" };
// A device's ports with no cable in them, in the device's own order.
export const freePorts = (topo, id) => (topo.devices[id] ? M.portsOf(topo.devices[id]).filter(p => !M.linkOf(topo, id, p)) : []);
// Every address in use (PCs and router interfaces).
function usedIps(topo) {
  const out = new Set();
  for (const d of Object.values(topo.devices)) {
    if (d.kind === "pc" && d.ip) out.add(d.ip);
    if (d.kind === "router") for (const port of Object.values(d.ports)) for (const sub of port.subs) if (sub.ip) out.add(sub.ip);
  }
  return out;
}
// The next host address after ip on its own network that nobody has; null when the network is full.
export function nextFreeIp(ip, mask, used) {
  const n = M.ipNum(ip), pre = M.prefixOf(mask);
  if (n == null || pre == null) return null;
  const size = 2 ** (32 - pre), net = n - (n % size);
  for (let k = 1; k < size; k++) { const c = numIp(net + ((n - net + k) % size)); if (M.hostOk(c, mask) && !used.has(c)) return c; }
  return null;
}
// Copy devices with the cables between them (cables to devices left behind stay behind).
export function copyDevices(topo, layout, ids) {
  const keep = ids.filter(id => topo.devices[id]);
  return { devices: Object.fromEntries(keep.map(id => [id, clone(topo.devices[id])])), layout: Object.fromEntries(keep.map(id => [id, [...(layout[id] || [W / 2, H / 2])]])),
    links: topo.links.filter(l => keep.includes(l.a[0]) && keep.includes(l.b[0])).map(clone) };
}
// Paste a copy as new devices, `shift` down and right of the originals. Two devices can't share an address, so a pasted
// PC takes the next free one on its network (a DHCP PC asks again), and a pasted router keeps its settings but not its
// addresses or leases. Returns { made, map } or { error } (over the lab's limits).
export function pasteDevices(topo, layout, clip, shift = 40) {
  const ids = Object.keys(clip?.devices || {});
  if (!ids.length) return { made: [], map: {} };
  if (Object.keys(topo.devices).length + ids.length > LIMIT.devices) return { error: `That would go over the limit of ${LIMIT.devices} devices.` };
  if (topo.links.length + clip.links.length > LIMIT.links) return { error: `That would go over the limit of ${LIMIT.links} cables.` };
  const map = {}, used = usedIps(topo);
  for (const id of ids) {
    const d = clone(clip.devices[id]), nid = M.nextId(topo, PREFIX[d.kind] || "PC");
    if (d.kind === "pc") {
      if (d.dhcp) Object.assign(d, { ip: "", gw: "", dns: "", server: "" });
      else if (d.ip) { d.ip = nextFreeIp(d.ip, d.mask, used) || ""; if (d.ip) used.add(d.ip); }
    }
    if (d.kind === "router") { for (const port of Object.values(d.ports)) for (const sub of port.subs) sub.ip = ""; if (d.dhcp) d.dhcp.bindings = {}; }
    topo.devices[nid] = d; map[id] = nid;
    const [x, y] = clip.layout[id] || [W / 2, H / 2];
    layout[nid] = [Math.min(W - 50, Math.max(50, x + shift)), Math.min(H - 45, Math.max(45, y + shift))];
  }
  for (const l of clip.links) topo.links.push({ a: [map[l.a[0]], l.a[1]], b: [map[l.b[0]], l.b[1]] });
  return { made: ids.map(i => map[i]), map };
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
  const need = (n, kind, label) => ({ text: `Add ${n === 1 ? `a ${label}` : `${n} more ${label}s`}: select Add ${label} in the toolbar above the network diagram.`, move: { add: kind } });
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
    if (!rts.length) return { text: "Load \"DHCP: hand out addresses\" under Start from for a head start, or add a router: press Add router.", move: { add: "router" } };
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
  const undo = [], redo = [], outs = {};
  let view = null;  // null: follow what's built (fit); otherwise the viewBox the learner zoomed or panned to
  const remember = (snap = snapshot()) => { undo.push(snap); if (undo.length > 60) undo.shift(); redo.length = 0; };

  // ---------- load / save / undo
  function load(raw, quiet) {
    const x = expand(raw);
    topo.devices = x.topo.devices; topo.links = x.topo.links; layout = x.layout;
    delete topo.macTables; delete topo.arpCaches; closeTrace(true);
    cli = createCli(topo); pings = cli.pings;
    for (const k of Object.keys(outs)) delete outs[k];
    selected = null; focus = null; connectFrom = null; view = null;
    if (!quiet) { save(); drawAll(); }
  }
  // A form edit changes a router behind its command line's back: let the command line re-read it.
  const refreshRouters = () => { for (const [id, d] of Object.entries(topo.devices)) if (d.kind === "router") cli.refresh(id); };
  const snapshot = () => clone({ devices: topo.devices, links: topo.links, layout });
  // Free build and the course share one saved canvas; Fix it keeps its own (the ticket being worked), so neither overwrites the other.
  function save() { try { if (mode === "fix") localStorage.setItem(FKEY, JSON.stringify({ id: fixId, helped: fixHelped, net: snapshot() })); else localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch (e) {} }
  function change(fn) {  // every edit: remember the previous state, apply, save, redraw
    remember(); closeTrace(true);
    fn(); refreshRouters(); save();
  }
  function undoLast() {
    const prev = undo.pop(); if (!prev) return say("Nothing to undo.");
    redo.push(snapshot());
    const sel = selected, v = view; load(prev, true); view = v; selected = topo.devices[sel] ? sel : null; save(); drawAll(); say("Undone.");
  }
  function redoLast() {
    const next = redo.pop(); if (!next) return say("Nothing to redo.");
    undo.push(snapshot());
    const sel = selected, v = view; load(next, true); view = v; selected = topo.devices[sel] ? sel : null; save(); drawAll(); say("Redone.");
  }

  // ---------- step by step (net/course.js) and the two modes
  const CKEY = "pn-nb-course-v2", MKEY = "pn-nb-mode", COURSE_DONE_KEY = "pn-nb-course-complete-v2", FKEY = "pn-nb-fix";
  const faults = Array.isArray(lab.faults) ? lab.faults : [];
  let fixId = null, fixHint = 0, fixHelped = false;
  const stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
  // Several devices can be selected at once (multi holds them all; selected is the one the side panel would open).
  const multi = new Set();
  let clip = null, pasteN = 0, autoPorts = stored("pn-nb-autoport") === "1";
  let course = (() => { try { const c = JSON.parse(stored(CKEY)); if (c && Number.isInteger(c.i) && c.i >= 0 && c.i <= STEPS.length) return { i: c.i, done: c.done === true, started: c.started === true }; } catch {} return { i: 0, done: false, started: false }; })();
  let mode = ["step", "free", ...(faults.length ? ["fix"] : [])].includes(stored(MKEY)) ? stored(MKEY) : stored(KEY) ? "free" : "step";
  let stepStart = 0;
  const saveCourse = () => { try { localStorage.setItem(CKEY, JSON.stringify(course)); localStorage.setItem(MKEY, mode); } catch {} };
  const ctx = () => ({ topo, ran: cli.ran, pings: cli.pings.slice(Math.min(stepStart, cli.pings.length)), add: k => add(k), connect: (a, b) => cable(a, b),
    type: (d, l) => runCmd(d, l), prompt: d => cli.prompt(d), dhcp: (pc, on) => setDhcp(pc, on) });
  function drawCourse() {
    const box = $("nb-course"); if (!box) return;
    const labRoot = root.querySelector(".nb-lab");
    labRoot.classList.toggle("nb-stepmode", mode === "step");
    labRoot.classList.toggle("nb-fixmode", mode === "fix");
    drawFix();
    labRoot.classList.toggle("nb-first-pc", mode === "step" && course.i === 0 && !course.done && !Object.keys(topo.devices).length);
    root.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    box.hidden = mode !== "step";
    if (mode !== "step") return;
    if (course.i >= STEPS.length) {
      try { localStorage.setItem(COURSE_DONE_KEY, "1"); } catch {}
      box.innerHTML = `<p class="nb-c-done"><b>✓ Course finished.</b> You built a local network, configured and tested computers, reached another IP network, used DHCP and separated traffic with VLANs. You have seen the foundations; the later labs will return to the details and protections.</p>
        <div class="row"><a class="btn brand" href="${esc(backHref)}">Return to ${esc(backLabel)} →</a><button type="button" class="btn ghost" data-c="free">Continue in Free build</button><button type="button" class="btn ghost" data-c="again">Start the course again</button></div>`;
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
  function setMode(m) {
    const prev = mode; mode = m; saveCourse();
    if (m === "fix" && prev !== "fix") { const s = storedFix(); return openFix(FX.pick(faults, done, s?.id), false, true); }
    if (prev === "fix" && m !== "fix") { let s = null; try { s = JSON.parse(stored(KEY) || "null"); } catch {} load(s && Object.keys(s.devices || {}).length ? s : m === "step" ? lab.scenarios.find(x => x.id === "blank").network : lab.scenarios[0].network, true); drawAll(); }
    if (m === "step") stepStart = cli.pings.length;
    drawCourse(); say(m === "step" ? "Step by step: follow the guide above the network diagram. The highlighted toolbar button shows the next action." : "Free build: add anything, as many as you like.");
  }

  // ---------- Fix it: broken networks from user tickets (net/faults.js). Solved only by your own fix, checked live.
  const storedFix = () => { try { const s = JSON.parse(stored(FKEY) || "null"); return s && typeof s.id === "string" && s.net && typeof s.net === "object" ? s : null; } catch { return null; } };
  function openFix(id, fresh, announce) {
    const f = faults.find(x => x.id === id) || faults[0], s = storedFix();
    const resume = !fresh && s?.id === f.id;
    fixId = f.id; fixHint = 0; fixHelped = resume && s.helped === true; lastFixHtml = "";
    undo.length = 0; redo.length = 0;  // undo stays inside this ticket
    load(resume ? s.net : f.network, true); save(); drawAll(); drawCourse();
    if (announce !== false) say(`${f.ref}: ${f.title}. ${resume ? "Your work on it is back." : "Read the ticket, then find the fault."}`);
  }
  let lastFixHtml = "";
  function drawFix() {
    const box = $("nb-fix"); if (!box) return;
    box.hidden = mode !== "fix"; if (mode !== "fix" || !fixId) return;
    const f = faults.find(x => x.id === fixId), cs = FX.checks(topo, f), ok = cs.every(c => c.ok), key = `fix-${f.id}`;
    if (ok && !fixHelped && !done.has(key)) { done.add(key); onPart(key); say(`Fixed: ${f.ref} closed.`); globalThis.PN_patch?.("Ticket closed. That's real troubleshooting."); }
    const got = x => done.has(`fix-${x.id}`), nFixed = faults.filter(got).length;
    const next = faults.slice(faults.indexOf(f) + 1).find(x => !got(x)) || faults.find(x => !got(x) && x !== f);
    const html = `<div class="nb-fx-top"><span class="eyebrow">Fix it · ${nFixed} of ${faults.length} fixed</span>
      <div class="nb-fx-list" role="group" aria-label="Tickets">${faults.map(x => `<button type="button" class="chip" data-fx-open="${esc(x.id)}" aria-pressed="${x.id === f.id}" title="${esc(x.title)}">${got(x) ? "✓ " : ""}${esc(x.ref)}</button>`).join("")}</div></div>
      <article class="nb-fx-ticket${ok ? " ok" : ""}" aria-labelledby="nb-fx-h">
        <header><span class="mono">${esc(f.ref)}</span><span class="nb-fx-lv">${esc(f.level)}</span><span class="nb-fx-st">${ok ? "Fixed" : "Open"}</span></header>
        <h2 id="nb-fx-h">${esc(f.title)}</h2>
        <p class="nb-fx-from">From <b>${esc(f.from.name)}</b>, ${esc(f.from.role)}</p>
        <blockquote>${esc(f.ticket)}</blockquote>
      </article>
      <div class="nb-fx-done"><h3>Fixed when</h3><ul>${cs.map(c => `<li class="${c.ok ? "ok" : ""}"><span aria-hidden="true">${c.ok ? "✓" : "○"}</span> ${esc(c.text)}<span class="sr-only">${c.ok ? " (done)" : " (not yet)"}</span></li>`).join("")}</ul></div>
      ${ok ? `<div class="nb-fx-win" role="status"><p><b>${fixHelped ? "Fixed for you." : "✓ Fixed."}</b> ${esc(f.cause)}</p>${fixHelped ? `<p class="muted">Start this ticket again to find the fault yourself: only your own fix counts.</p>` : ""}
          <div class="row">${next ? `<button type="button" class="btn brand" data-fx-open="${esc(next.id)}">Next ticket: ${esc(next.ref)} →</button>` : `<a class="btn brand" href="${esc(backHref)}">All ${faults.length} fixed. Return to ${esc(backLabel)} →</a>`}<button type="button" class="btn ghost" data-fx="again">Start this ticket again</button></div></div>`
      : `<div class="nb-fx-help">${f.hints.slice(0, fixHint).map((h, i) => `<p class="nb-fx-hint" tabindex="-1"><b>Hint ${i + 1} of ${f.hints.length}</b> ${esc(h)}</p>`).join("")}
          <div class="row">${fixHint < f.hints.length ? `<button type="button" class="btn ghost" data-fx="hint">${fixHint ? "Another hint" : "Hint"}</button>` : ""}<button type="button" class="btn ghost" data-fx="do">Fix it for me</button><button type="button" class="link-btn" data-fx="again">Start this ticket again</button></div>
          <p class="muted nb-fx-how">Work it as you would on the job: ping, Step through, the Tables tab and each device's command line all work here. Things to check is off.</p></div>`}`;
    if (html !== lastFixHtml) { box.innerHTML = html; lastFixHtml = html; }
  }
  function fixAction(a) {
    const f = faults.find(x => x.id === fixId); if (!f) return;
    if (a === "hint") { fixHint = Math.min(f.hints.length, fixHint + 1); drawFix(); [...$("nb-fix").querySelectorAll(".nb-fx-hint")].at(-1)?.focus(); return; }
    if (a === "again") return openFix(f.id, true);
    if (a === "do") {
      fixHelped = true; let renew = [];
      change(() => { renew = FX.applyFix(topo, f); });
      for (const pc of renew) runCmd(pc, "ipconfig /renew");
      save(); drawAll(); say(`Fixed for you. ${f.fix.length === 1 ? "One setting" : "The settings"} changed${renew.length ? `, then ipconfig /renew on ${renew.join(" and ")}` : ""}.`);
    }
  }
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
  const ICON = {"pc": "<rect x=\"2.5\" y=\"3\" width=\"11\" height=\"7.5\" rx=\"1\"/><path d=\"M6 13.5h4M8 10.5v3\"/>", "switch": "<rect x=\"1.5\" y=\"5\" width=\"13\" height=\"6\" rx=\"1\"/><path d=\"M4 8h1M7 8h1M10 8h1\"/>", "router": "<rect x=\"1.5\" y=\"7\" width=\"13\" height=\"5\" rx=\"1\"/><path d=\"M5 7 3.5 3M11 7l1.5-4M5 9.5h1\"/>", "connect": "<circle cx=\"3.5\" cy=\"12.5\" r=\"1.8\"/><circle cx=\"12.5\" cy=\"3.5\" r=\"1.8\"/><path d=\"M5 11 11 5\"/>", "undo": "<path d=\"M5.5 4 2.5 7l3 3\"/><path d=\"M2.5 7h7a3.5 3.5 0 0 1 0 7H7\"/>", "redo": "<path d=\"M10.5 4l3 3-3 3\"/><path d=\"M13.5 7h-7a3.5 3.5 0 0 0 0 7H9\"/>", "zin": "<circle cx=\"7\" cy=\"7\" r=\"4.5\"/><path d=\"M10.5 10.5 14 14M5 7h4M7 5v4\"/>", "zout": "<circle cx=\"7\" cy=\"7\" r=\"4.5\"/><path d=\"M10.5 10.5 14 14M5 7h4\"/>", "fit": "<path d=\"M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4\"/>"};
  const icon = k => `<svg class="nb-ico" viewBox="0 0 16 16" aria-hidden="true">${ICON[k]}</svg>`;
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
  const keyWord = k => (mac ? KEYS[k].replace("Ctrl+Shift+", "⇧⌘").replace("Ctrl+", "⌘") : KEYS[k]);
  const ariaKey = k => KEYS[k].replace("Ctrl+", "Control+");
  const tool = (attrs, ico, label, key) => `<button class="btn ghost nb-tool" type="button" ${attrs} title="${esc(label)} (${esc(keyWord(key))})" aria-keyshortcuts="${esc(ariaKey(key))}">${icon(ico)}<span>${esc(label)}</span><kbd aria-hidden="true">${esc(keyWord(key))}</kbd></button>`;
  const ZB = { zout: "Zoom out", zin: "Zoom in", fit: "Fit to screen" };
  root.innerHTML = `<div class="nb-lab stack">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Lab · ${esc(lab.track)} · sandbox</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <div class="nb-modes" role="group" aria-label="How do you want to build?"><button type="button" class="chip" data-mode="step" aria-pressed="false">Step by step</button><button type="button" class="chip" data-mode="free" aria-pressed="false">Free build</button>${faults.length ? `<button type="button" class="chip" data-mode="fix" aria-pressed="false">Fix it</button>` : ""}</div>
    <section class="panel nb-course" id="nb-course" aria-label="Step by step course" hidden></section>
    <section class="panel nb-fix" id="nb-fix" aria-label="Broken network to fix" hidden></section>
    <div class="nb-toolbar row" role="toolbar" aria-label="Network builder tools">
      <span class="nb-tgroup">${tool('data-add="pc"', "pc", "Add PC", "pc")}${tool('data-add="switch"', "switch", "Add switch", "switch")}${tool('data-add="router"', "router", "Add router", "router")}</span>
      <span class="nb-tgroup">${tool('id="nb-connect" aria-pressed="false"', "connect", "Connect", "connect")}</span>
      <span class="nb-tgroup">${tool('id="nb-undo"', "undo", "Undo", "undo")}${tool('id="nb-redo"', "redo", "Redo", "redo")}</span>
      <span class="nb-free row">
        <span class="nb-bulk"><label>Add <input type="number" id="nb-n" min="1" max="10" value="3" aria-label="How many to add"></label><select id="nb-kind" aria-label="What to add"><option value="pc">PCs</option><option value="switch">switches</option><option value="router">routers</option></select><button class="btn ghost" type="button" id="nb-addn">Add</button></span>
        <details class="nb-quick"><summary>Quick build</summary><div class="nb-quick-f"><label>A switch with <input type="number" id="nb-qn" min="1" max="12" value="4"> PCs,</label>
          <label><input type="radio" name="nb-qa" value="static" checked> fixed addresses from <input id="nb-qip" value="192.168.1.10" size="13" spellcheck="false" aria-label="First address"></label>
          <label><input type="radio" name="nb-qa" value="dhcp"> set to DHCP</label><button class="btn" type="button" id="nb-qgo">Build it</button></div></details>
        <label class="nb-scen">Start from <select id="nb-scenario">${lab.scenarios.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("")}</select></label>
        <button class="btn ghost" type="button" id="nb-load">Load</button>
      </span>
    </div>
    <div class="nb-grid">
      <section class="panel nb-canvas" aria-labelledby="nb-canvas-h"><h2 class="sr-only" id="nb-canvas-h">Your network</h2>
        <div class="nb-stage"><div id="nb-svg"></div><svg class="nb-fx" id="nb-fx" aria-hidden="true"></svg>
          <div class="nb-zoom" role="group" aria-label="Zoom">${["zout", "zin", "fit"].map(k => `<button type="button" class="nb-zb" id="nb-${k}" title="${ZB[k]} (${KEYS[k]})" aria-label="${ZB[k]}" aria-keyshortcuts="${ariaKey(k)}">${icon(k)}</button>`).join("")}</div>
          <div class="nb-menu" id="nb-menu" role="menu" hidden></div>
          <div class="nb-pp" id="nb-pp" role="group" aria-labelledby="nb-pp-h" hidden></div></div>
        <section class="nb-trace" id="nb-trace" aria-label="Packet view" hidden></section>
        <div class="nb-status"><p class="nb-help" id="nb-help"></p><span class="nb-st" id="nb-st-mode"></span><span class="nb-st" id="nb-st-counts"></span><span class="nb-st nb-st-sel" id="nb-st-sel"></span><span class="nb-st" id="nb-st-zoom" title="Ctrl + scroll or pinch to zoom; drag empty space to move around"></span><button type="button" class="nb-st nb-st-ports" id="nb-st-ports" title="When you connect two devices on the canvas: choose each end's port, or let the builder take the next free one"></button><button type="button" class="nb-st nb-st-prob" id="nb-st-prob"></button></div></section>
      <div class="stack">
        <aside class="panel nb-side" id="nb-side" aria-label="Selected device"></aside>
        <section class="panel nb-goals nb-free-only"><div class="panel-title"><h2>Goals</h2><span class="mono" id="nb-count"></span></div><ol id="nb-goals"></ol><p class="nb-goalmsg" id="nb-goalmsg" aria-live="polite"></p>
          <details class="tbl simplification"><summary>How this differs from real networks</summary><p>${esc(lab.simplification)}</p></details></section>
      </div>
    </div>
    <div class="nb-grid2">
      <section class="panel"><h2>Who can talk to whom</h2><div id="nb-legend"></div></section>
      <section class="panel nb-check-panel"><h2 tabindex="-1">Things to check</h2><div id="nb-issues"></div></section>
    </div>
    <p class="sr-only" id="nb-say" aria-live="polite"></p>
  </div>`;
  const $ = id => root.querySelector("#" + id);
  const say = (text, quiet) => { if (!quiet) { $("nb-say").textContent = ""; setTimeout(() => { $("nb-say").textContent = text; }, 30); } $("nb-help").textContent = text; };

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
  // What the canvas shows: the learner's own zoom and pan, else what's built framed (fitBox). Kept still while a
  // device is dragged so the view doesn't chase it.
  let frozen = null;
  // A phone's canvas is square and framed closer, so a network reads at a usable size without zooming first.
  const narrow = () => ($("nb-svg")?.clientWidth || 999) < 560;
  const vbNow = () => frozen || view || (narrow() ? fitBox(Object.values(layout), 420, 1) : fitBox(Object.values(layout)));
  const viewBox = () => vbNow().join(" ");
  // Zooming and panning only move the viewBox: no redraw.
  function applyView() {
    const vb = viewBox();
    $("nb-svg").querySelector("svg")?.setAttribute("viewBox", vb); $("nb-fx").setAttribute("viewBox", vb);
    drawStatus();
  }
  function setView(vb) { view = vb; applyView(); }
  function zoomBy(f, fx, fy) { setView(zoomAt(vbNow(), f, fx, fy)); say(`Zoom ${zoomPercent(vbNow())}%.`, true); }
  function fit() { view = null; applyView(); say("Fitted to your network.", true); }
  function drawStatus() {
    const n = Object.keys(topo.devices).length, c = topo.links.length, iss = M.issues(topo, M.segments(topo)).length;
    $("nb-st-counts").textContent = `${n} device${n === 1 ? "" : "s"} · ${c} cable${c === 1 ? "" : "s"}`;
    $("nb-st-sel").textContent = !selected ? "Nothing selected" : multi.size > 1 ? `Selected: ${multi.size} devices` : `Selected: ${selected}`;
    const pp = $("nb-st-ports"); pp.hidden = mode === "step"; pp.textContent = `Ports: ${autoPorts ? "automatic" : "you pick"}`; pp.setAttribute("aria-pressed", String(!autoPorts));
    $("nb-st-mode").textContent = connecting ? (connectFrom ? `Connect: pick the second device` : "Connect: pick the first device") : "Select";
    $("nb-st-mode").classList.toggle("on", connecting);
    $("nb-st-zoom").textContent = `${zoomPercent(vbNow())}%`;
    const prob = $("nb-st-prob");
    prob.textContent = iss ? `${iss} to check` : "No problems";
    prob.classList.toggle("warn", !!iss);
    prob.setAttribute("aria-label", iss ? `${iss} thing${iss === 1 ? "" : "s"} to check: go to the list` : "Nothing to check: go to the list");
  }
  const sel = () => [...multi].filter(id => topo.devices[id]);
  // Keep the selection honest: gone devices drop out, and a single selection is a group of one.
  function normalize() {
    for (const id of [...multi]) if (!topo.devices[id]) multi.delete(id);
    if (selected && !topo.devices[selected]) selected = null;
    if (!selected) multi.clear(); else if (!multi.has(selected)) { multi.clear(); multi.add(selected); }
  }
  function drawCanvas() {
    normalize();
    const seg = M.segments(topo), vb = viewBox();
    $("nb-fx").setAttribute("viewBox", vb);
    if (focus != null && !seg.segments[focus]) focus = null;
    $("nb-svg").innerHTML = Object.keys(topo.devices).length
      ? V.svg(topo, { layout, width: W, height: H, viewBox: vb, seg, focus, selected, reach: multi.size > 1 ? null : reachFrom(selected), interactive: true, pro: true })
      : `<div class="empty nb-empty"><b>Your network starts here.</b><span>Select <strong>Add PC</strong> in the toolbar above, or press P, to add your first computer.</span></div>`;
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
    for (const id of multi) { const g = $("nb-svg").querySelector(`[data-node="${CSS.escape(id)}"]`); g?.classList.add("sel"); g?.setAttribute("aria-pressed", "true"); }
    if (connecting) root.querySelectorAll(".nv-dev").forEach(g => g.classList.toggle("nb-from", g.dataset.node === connectFrom));
    if (tr) $("nb-svg").querySelector(`[data-node="${CSS.escape(tr.steps[tr.i].at)}"]`)?.classList.add("nb-at");
    drawStatus(); drawGoals();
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
    normalize();
    const side = $("nb-side"), d = topo.devices[selected];
    const pasteBtn = clip ? `<button type="button" class="btn ghost" data-grp="paste">Paste ${Object.keys(clip.devices).length === 1 ? Object.keys(clip.devices)[0] : `${Object.keys(clip.devices).length} devices`}</button>` : "";
    if (!d) {
      side.innerHTML = `<h2>Nothing selected</h2><p class="muted">Click a device (or Tab to it and press Enter) to change its settings, open its command line, or see who it can reach. Drag devices to tidy the picture; arrow keys move the selected one. Shift+click or Shift+drag selects several.</p>${pasteBtn ? `<div class="row">${pasteBtn}</div>` : ""}`;
      return;
    }
    if (multi.size > 1) {
      const ids = sel();
      side.innerHTML = `<div class="panel-title"><h2>${ids.length} devices selected</h2></div>
        <div class="row nb-group" role="group" aria-label="Open one of them">${ids.map(id => `<button type="button" class="chip" data-one="${esc(id)}">${esc(id)}</button>`).join("")}</div>
        <div class="row"><button type="button" class="btn ghost" data-grp="dup">Duplicate</button><button type="button" class="btn ghost" data-grp="copy">Copy</button>${pasteBtn}<button type="button" class="btn ghost nb-delall" data-grp="del">Delete all ${ids.length}</button></div>
        <p class="muted">Drag any of them to move them together; arrow keys nudge them all. A copy brings the cables between them. Shift or Ctrl+click adds or removes one.</p>`;
      return;
    }
    side.innerHTML = `<div class="panel-title"><h2>${esc(selected)}</h2><button class="link-btn" type="button" id="nb-del">Delete</button></div>
      <div class="row" role="tablist" aria-label="${esc(selected)} views">${["settings", "console", "tables"].map(t => `<button type="button" role="tab" class="chip" data-tab="${t}" aria-selected="${tab === t}">${{ settings: "Settings", console: "Command line", tables: "Tables" }[t]}</button>`).join("")}</div>
      <div id="nb-pane"></div>`;
    side.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { tab = b.dataset.tab; drawSide(); }));
    $("nb-del").addEventListener("click", delSel);
    if (tab === "console") return drawConsole();
    if (tab === "tables") return drawTables();
    const pane = $("nb-pane");
    pane.innerHTML = (d.kind === "pc" ? pcForm(d) : d.kind === "switch" ? switchForm(d) : routerForm(d)) + linksList();
    wireForm(pane, d);
  }
  const portLabel = (id, p) => { const l = M.linkOf(topo, id, p), o = l && (l.a[0] === id ? l.b : l.a); return o ? `${o[0]} ${o[1] === "NIC" ? "" : o[1]}`.trim() : "nothing"; };
  function linksList() {
    const mine = topo.links.filter(l => l.a[0] === selected || l.b[0] === selected);
    const others = Object.keys(topo.devices).filter(id => id !== selected);
    return `<h3 class="eyebrow">Cables</h3>${mine.length ? `<ul class="nb-cables">${mine.map((l, i) => { const [me, o] = l.a[0] === selected ? [l.a, l.b] : [l.b, l.a]; return `<li>${esc(me[1])} → ${esc(o[0])} ${o[1] === "NIC" ? "" : esc(o[1])} <button type="button" class="link-btn" data-unplug="${i}">Unplug</button></li>`; }).join("")}</ul>` : `<p class="muted">Not connected.</p>`}
      ${others.length ? `<div class="row nb-plug"><label>Connect to <select id="nb-plug-to">${others.map(o => `<option>${esc(o)}</option>`).join("")}</select></label>${portPick("nb-plug-pa", selected, "From port")}<span id="nb-plug-pbw"></span><button type="button" class="btn ghost" id="nb-plug">Connect</button></div>` : ""}`;
  }
  // A port list for one end of a new cable: only when there's a real choice (a PC has one NIC).
  function portPick(elId, id, label, other) {
    const d = topo.devices[id]; if (!d || d.kind === "pc") return "";
    const free = freePorts(topo, id); if (free.length < 2) return "";
    const def = other ? M.freePort(topo, id, other) : null;
    return `<label>${esc(label)} <select id="${elId}"><option value="">Next free${def ? ` (${esc(def)})` : ""}</option>${free.map(p => `<option>${esc(p)}</option>`).join("")}</select></label>`;
  }
  const field = (k, label, v, hint = "") => `<label class="nb-field">${label}<input data-k="${k}" value="${esc(v)}" spellcheck="false" autocomplete="off" inputmode="decimal">${hint ? `<span class="muted">${hint}</span>` : ""}</label>`;
  function pcForm(d) {
    const others = Object.entries(topo.devices).filter(([id, x]) => id !== selected && (x.kind === "pc" ? x.ip : x.kind === "router"));
    const r = reachFrom(selected) || {};
    const auto = !!d.dhcp;
    return `<label class="nb-check nb-dhcp"><input type="checkbox" id="nb-dhcp"${auto ? " checked" : ""}> Get an address automatically (DHCP)</label>
      ${auto ? `<p class="muted nb-dhcp-say">${d.server && !/^169\.254\./.test(d.ip) ? `Leased from the DHCP server at ${esc(d.server)}.` : /^169\.254\./.test(d.ip) ? "No DHCP server answered, so Windows gave itself an APIPA address (169.254.x.x, link-local: it only reaches this network, with no gateway). Set up a pool on the router, then run ipconfig /renew." : "Waiting for an address: run ipconfig /renew on this PC's command line."}</p>` : ""}
      <div class="nb-form${auto ? " nb-auto" : ""}">${field("ip", "IP address", d.ip, d.ip && M.ipNum(d.ip) != null && M.prefixOf(d.mask) != null ? `Network ${M.network(d.ip, d.mask)}` : "")}${field("mask", "Subnet mask", d.mask)}${field("gw", "Default gateway", d.gw, "The router address this PC sends other networks' traffic to")}</div>
      ${others.length ? `<h3 class="eyebrow">Can ${esc(selected)} reach them?</h3><ul class="nb-reach">${others.map(([id]) => r[id] ? `<li class="${r[id].result === "ok" ? "ok" : "no"}"><b>${r[id].result === "ok" ? "✓" : "✗"} ${esc(id)}</b> <span>${esc(r[id].reason)}</span> <button type="button" class="link-btn" data-ping="${esc(id)}">Ping</button> <button type="button" class="link-btn" data-trace="${esc(id)}">Step through</button></li>` : "").join("")}</ul>` : ""}`;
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
    const live = fn => { if (!typing) { remember(); typing = true; } fn(); refreshRouters(); save(); drawCanvas(); if (d.kind === "pc") freshReach(); };
    // Typing a new address changes who this PC reaches: redraw that list (and the network hint) without touching the boxes being typed in.
    function freshReach() {
      const tmp = document.createElement("div"); tmp.innerHTML = pcForm(d);
      const was = pane.querySelector(".nb-reach"), now = tmp.querySelector(".nb-reach");
      if (was && now) { was.replaceWith(now); wireReach(now); }
      const lab = pane.querySelector('[data-k="ip"]')?.closest("label"), hint = tmp.querySelector('[data-k="ip"]')?.closest("label")?.querySelector("span.muted");
      if (lab) { lab.querySelector("span.muted")?.remove(); if (hint) lab.append(hint); }
    }
    if (d.kind === "pc" && d.dhcp) pane.querySelectorAll("[data-k]").forEach(i => { i.readOnly = true; });
    $("nb-dhcp")?.addEventListener("change", e => {
      const on = e.target.checked, id = selected;
      const r = setDhcp(id, on);
      drawAll(); $("nb-dhcp")?.focus();
      say(!on ? `${id} now has a fixed address: edit it below.` : r.ok ? `${id} got ${r.ip} from ${r.router}'s pool ${r.pool}.` : `No DHCP server answered ${id}, so it gave itself the APIPA address ${d.ip}. Set up a pool on a router in its network.`);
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
    wireReach(pane);
    pane.querySelectorAll("[data-unplug]").forEach(b => b.addEventListener("click", () => { const mine = topo.links.filter(l => l.a[0] === selected || l.b[0] === selected), l = mine[Number(b.dataset.unplug)]; change(() => M.disconnect(topo, l)); drawAll(); say("Cable unplugged."); }));
    const theirs = () => { const w = $("nb-plug-pbw"); if (w) w.innerHTML = portPick("nb-plug-pb", $("nb-plug-to").value, "Their port", selected); };
    $("nb-plug-to")?.addEventListener("change", theirs); theirs();
    $("nb-plug")?.addEventListener("click", () => cable(selected, $("nb-plug-to").value, $("nb-plug-pa")?.value || undefined, $("nb-plug-pb")?.value || undefined));
  }
  function wireReach(scope) {
    scope.querySelectorAll("[data-ping]").forEach(b => b.addEventListener("click", () => pingTo(b.dataset.ping)));
    scope.querySelectorAll("[data-trace]").forEach(b => b.addEventListener("click", () => startTrace(selected, b.dataset.trace)));
  }

  // Type a line on a device's command line (the console form, and the course's "Do this step for me").
  function runCmd(id, line) {
    remember();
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
  function markPing(from, r, quiet) {
    const last = pings.at(-1);
    if (last) last.routed = r.result === "ok" && /^Routed/.test(r.reason || "");
    const hops = [from, ...(r.via || [])];
    const path = hops.slice(1).reduce((acc, h) => [...acc, ...M.route(topo, acc.at(-1), h).slice(1)], [from]);
    if (!quiet) { say(`${r.result === "ok" ? "Reply" : "No reply"}: ${r.reason}`); animate(path, r.result === "ok"); }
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

  // ---------- the packet view: a ping one step at a time (net/trace.js), in a strip under the canvas
  const ipOf = id => { const d = topo.devices[id]; return d.kind === "pc" ? d.ip : Object.values(d.ports).flatMap(p => p.subs).find(s => s.ip)?.ip; };
  let tr = null;  // { from, ip, to, steps, i, sent }
  function startTrace(from, to) {
    const ip = ipOf(to); if (!ip) return;
    tr = { from, to, ip, steps: TR.trace(topo, from, ip).steps, i: 0, sent: false };
    drawTrace(); root.querySelector("#nb-trace [data-tr=next]")?.focus();
    root.querySelector(".nb-canvas").scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }
  function closeTrace(quiet) {
    if (!tr) return;
    tr = null; const box = $("nb-trace"); if (box) { box.hidden = true; box.innerHTML = ""; }
    root.querySelectorAll(".nv-dev.nb-at").forEach(g => g.classList.remove("nb-at"));
    if (!quiet) say("Packet view closed.", true);
  }
  // Reaching the last step sends the real ping: the console shows it, goals count it, and the tables learn from it.
  function sendTraced() {
    if (tr.sent) return; tr.sent = true;
    const res = cli.exec(tr.from, `ping ${tr.ip}`);
    outs[tr.from] = (outs[tr.from] || "") + `<div><span class="term-ps">C:\\&gt;</span>ping ${esc(tr.ip)}</div><div>${esc(res.out)}</div>`;
    if (res.ping) markPing(tr.from, res.ping, true);
    save(); drawSide();
  }
  const hdr = (label, rows) => `<div class="nb-tr-hdr"><span class="eyebrow">${label}</span>${rows.map(([k, v]) => `<span><i>${esc(k)}</i> <b class="mono">${esc(v)}</b></span>`).join("")}</div>`;
  function drawTrace() {
    const box = $("nb-trace"); if (!tr) return;
    const st = tr.steps[tr.i], last = tr.i === tr.steps.length - 1, f = st.frame, p = st.packet;
    if (last) sendTraced();
    box.hidden = false;
    box.innerHTML = `<div class="nb-tr-top"><b>${esc(tr.from)} → ${esc(tr.to)}</b> <span class="mono">ping ${esc(tr.ip)}</span><span class="nb-tr-n">Step ${tr.i + 1} of ${tr.steps.length}</span><button type="button" class="nb-tr-x" data-tr="close" aria-label="Close the packet view">×</button></div>
      <div class="nb-tr-body" aria-live="polite"><h3 class="nb-tr-t ${st.tone}">${st.tone === "ok" ? "✓ " : st.tone === "no" ? "✗ " : ""}${esc(st.title)}</h3><p>${esc(st.text)}</p></div>
      ${f || p ? `<div class="nb-tr-hdrs">${f ? hdr("Ethernet frame", [["from", f.src], ["to", f.dst === TR.BROADCAST ? `${f.dst} (everyone)` : f.dst], ...(f.vlan != null ? [["VLAN", `${f.vlan}${f.tagged ? ", 802.1Q tagged" : ""}`]] : [])]) : ""}${p ? hdr(p.type || "IP packet", [["from", p.src || "none"], ["to", p.dst], ...(p.ttl ? [["TTL", String(p.ttl)]] : [])]) : ""}</div>` : ""}
      <div class="row nb-tr-nav"><button type="button" class="btn ghost" data-tr="back"${tr.i ? "" : " disabled"}>← Back</button><button type="button" class="btn brand" data-tr="next"${last ? " disabled" : ""}>Next step →</button>${last ? `<button type="button" class="btn ghost" data-tr="again">Step through again</button><span class="muted nb-tr-sent">Sent for real: see ${esc(tr.from)}'s command line and Tables.</span>` : ""}</div>`;
    root.querySelectorAll(".nv-dev.nb-at").forEach(g => g.classList.remove("nb-at"));
    $("nb-svg").querySelector(`[data-node="${CSS.escape(st.at)}"]`)?.classList.add("nb-at");
    if (st.leg.length > 1) animate(st.leg, st.tone !== "no");
    say(`Step ${tr.i + 1} of ${tr.steps.length}: ${st.title}.`, true);
  }
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-tr]"); if (!b || !tr) return;
    const a = b.dataset.tr;
    if (a === "close") { const from = tr.from; closeTrace(); $("nb-svg").querySelector(`[data-node="${CSS.escape(from)}"]`)?.focus(); return; }
    if (a === "next" && tr.i < tr.steps.length - 1) tr.i++;
    if (a === "back" && tr.i > 0) tr.i--;
    if (a === "again") { const { from, to } = tr; startTrace(from, to); return; }
    drawTrace();
    const keep = root.querySelector(`#nb-trace [data-tr="${a}"]:not([disabled])`) || root.querySelector("#nb-trace [data-tr=again], #nb-trace [data-tr=back]");
    keep?.focus();
  });

  // ---------- live tables: what the selected device has learned (MAC table, ARP cache) or knows (routes)
  const seenRows = {};
  function whoHas(mac) {
    for (const [id, d] of Object.entries(topo.devices)) {
      if (d.kind === "pc" && M.macOf(id) === mac) return id;
      if (d.kind === "router") for (const [p, port] of Object.entries(d.ports)) for (const sub of port.subs) if (TR.routerMac(id, p, sub.tag) === mac) return `${id} ${p}${sub.tag != null ? "." + (sub.sub ?? sub.tag) : ""}`;
    }
    return "";
  }
  function drawTables() {
    const pane = $("nb-pane"), d = topo.devices[selected], first = !seenRows[selected], seen = seenRows[selected] ||= new Set();
    const table = (cap, head, rows, keyOf) => rows.length ? `<table class="nb-tbl"><caption>${cap}</caption><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => { const k = keyOf(r), isNew = !first && !seen.has(k); seen.add(k); return `<tr${isNew ? ' class="new"' : ""}>${r.cells.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`; }).join("")}</tbody></table>` : "";
    let html;
    if (d.kind === "switch") {
      const rows = TR.macRows(topo, selected).map(x => ({ ...x, cells: [String(x.vlan), x.mac, whoHas(x.mac) || "?", x.port] }));
      html = `<p class="muted nb-tbl-why">${esc(selected)} learns which port each device is on from the <b>source</b> address of frames it receives, then sends frames for that address out of that port only.</p>`
        + (table("MAC address table", ["VLAN", "MAC address", "Belongs to", "Port"], rows, x => `${x.vlan}|${x.mac}|${x.port}`) || `<p class="nb-tbl-empty">Empty: no frames have crossed ${esc(selected)} yet. Ping between two PCs (or use Step through) and look again.</p>`)
        + (rows.length ? `<p class="nb-tbl-clear"><button type="button" class="link-btn" data-clear="mac">Clear the table</button> (like <span class="mono">clear mac address-table dynamic</span>)</p>` : "");
    } else if (d.kind === "pc") {
      const rows = TR.arpRows(topo, selected).map(x => ({ ...x, cells: [x.ip, x.mac, whoHas(x.mac) || "?", x.type] }));
      html = `<p class="muted nb-tbl-why">The ARP cache: IP addresses ${esc(selected)} has already turned into MAC addresses. For another network it holds the <b>gateway's</b> MAC, never the far device's.</p>`
        + (table("ARP cache", ["IP address", "MAC address", "Belongs to", "Type"], rows, x => `${x.ip}|${x.mac}`) || `<p class="nb-tbl-empty">Empty: ${esc(selected)} hasn't needed anyone's MAC address yet. Ping something and look again.</p>`)
        + (rows.length ? `<p class="nb-tbl-clear"><button type="button" class="link-btn" data-clear="arp">Clear the cache</button> (like <span class="mono">arp -d *</span>)</p>` : "");
    } else {
      const rows = TR.routeRows(topo, selected).map(x => ({ ...x, cells: [x.code, x.net, x.iface] }));
      html = `<p class="muted nb-tbl-why">The routing table: <b>C</b> is a network ${esc(selected)} is connected to, <b>L</b> its own address there. A packet for any other network has no route here and is dropped.</p>`
        + (table("Routing table", ["Code", "Network", "Interface"], rows, x => `${x.code}|${x.net}|${x.iface}`) || `<p class="nb-tbl-empty">No routes yet: give a cabled port an address in Settings.</p>`);
    }
    pane.innerHTML = `<div class="nb-tables">${html}<p class="muted nb-tbl-note">New rows since you last looked are highlighted. Tables are learned from traffic and aren't saved with your network.</p></div>`;
    pane.querySelector("[data-clear]")?.addEventListener("click", e => {
      if (e.currentTarget.dataset.clear === "mac") delete topo.macTables?.[selected]; else delete topo.arpCaches?.[selected];
      seenRows[selected] = new Set(); drawSide(); say("Cleared. The next ping has to learn it all again.");
    });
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
  function cable(a, b, pa, pb) {
    if (topo.links.length >= LIMIT.links) return say(`That's the limit of ${LIMIT.links} cables.`);
    let r;
    change(() => { r = M.connect(topo, a, b, pa, pb); });
    if (r.error) { undo.pop(); return say(r.error); }
    drawAll(); say(`Cabled ${r.link.a[0]} ${r.link.a[1]} to ${r.link.b[0]} ${r.link.b[1]}.`);
  }
  function pick(id, ev) {
    if (connecting) {
      if (!connectFrom) { connectFrom = id; drawCanvas(); return say(`Connecting from ${id}: now pick the device to cable it to (Esc to stop).`); }
      const from = connectFrom; connectFrom = null;
      if (mode !== "step" && !autoPorts && from !== id && [from, id].some(x => topo.devices[x].kind !== "pc" && freePorts(topo, x).length > 1)) { drawCanvas(); return openPorts(from, id); }
      cable(from, id);
      // Step by step: one cable, then back to selecting, so the next instruction ("select PC1") works as it reads.
      if (mode === "step") { setConnecting(false); say(`Cabled ${from} to ${id}. Connect is off again: press it for another cable.`); }
      return;
    }
    if (ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey)) {  // add to or take out of the selection
      if (multi.has(id) && multi.size > 1) { multi.delete(id); selected = [...multi].at(-1); }
      else if (multi.has(id)) { multi.clear(); selected = null; }
      else { if (!selected) multi.clear(); multi.add(id); selected = id; }
      drawAll(); return say(multi.size > 1 ? `${multi.size} devices selected: ${sel().join(", ")}.` : selected ? `${selected} selected.` : "Nothing selected.");
    }
    if (selected !== id || multi.size > 1) { multi.clear(); selected = id; if (tab !== "tables") tab = "settings"; drawAll(); }
    say(V.describe(topo, id, M.segments(topo)));
  }
  function delSel() {
    const ids = sel(); if (!ids.length) return;
    change(() => { for (const id of ids) { M.removeDevice(topo, id); delete layout[id]; cli.forget(id); } });
    selected = null; multi.clear(); drawAll(); say(ids.length === 1 ? `${ids[0]} deleted.` : `${ids.length} devices deleted: ${ids.join(", ")}.`);
  }
  const many = (n, one) => (n === 1 ? one : `${n} devices`);
  function copySel() {
    const ids = sel(); if (!ids.length) return say("Select a device to copy first.");
    clip = copyDevices(topo, layout, ids); pasteN = 0; drawSide();
    say(`Copied ${many(ids.length, ids[0])}${clip.links.length ? ` and the ${clip.links.length === 1 ? "cable" : `${clip.links.length} cables`} between them` : ""}. Paste with ${keyWord("paste")}.`);
  }
  function putCopy(c, shift) {
    let r; change(() => { r = pasteDevices(topo, layout, c, shift); });
    if (r.error) { undo.pop(); return say(r.error); }
    multi.clear(); r.made.forEach(x => multi.add(x)); selected = r.made.at(-1); tab = "settings"; drawAll();
    const pcs = r.made.filter(x => topo.devices[x].kind === "pc"), rt = r.made.some(x => topo.devices[x].kind === "router");
    say(`Added ${r.made.join(", ")}.${pcs.length ? ` ${pcs.some(x => topo.devices[x].dhcp) ? "DHCP PCs need ipconfig /renew. " : ""}${pcs.some(x => topo.devices[x].ip) ? "Fixed addresses moved on to the next free ones." : ""}` : ""}${rt ? " The router copy has no addresses yet: two routers can't share one." : ""}`);
  }
  function pasteClip() { if (!clip) return say("Nothing copied yet."); pasteN++; putCopy(clip, 40 * pasteN); }
  function dupSel() { const ids = sel(); if (!ids.length) return say("Select a device to duplicate first."); putCopy(copyDevices(topo, layout, ids), 40); }
  function selectAll() { const ids = Object.keys(topo.devices); if (!ids.length) return; multi.clear(); ids.forEach(x => multi.add(x)); selected = ids.at(-1); drawAll(); say(`All ${ids.length} devices selected.`); }

  // Choosing ports: Connect on the canvas opens this beside the two devices, each end's usual port already chosen.
  let ppFor = null;
  function openPorts(a, b) {
    const box = $("nb-pp"), st = root.querySelector(".nb-stage").getBoundingClientRect();
    const end = (id, other) => { const d = topo.devices[id]; if (d.kind === "pc") return `<p class="nb-pp-pc"><b>${esc(id)}</b> NIC (its only port)</p>`;
      const free = freePorts(topo, id), def = M.freePort(topo, id, other);
      return `<label><span><b>${esc(id)}</b> port</span><select data-pp="${esc(id)}">${free.map(p => `<option${p === def ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>`; };
    box.innerHTML = `<form><h3 id="nb-pp-h">Cable ${esc(a)} to ${esc(b)}</h3>${end(a, b)}${end(b, a)}
      <p class="muted">On these switches Fa ports run at up to 100 Mbit/s and Gi ports at 1 Gbit/s, so switches are usually linked on Gi.</p>
      <label class="nb-check"><input type="checkbox" id="nb-pp-auto"> Always use the next free port</label>
      <div class="row"><button type="submit" class="btn brand">Connect</button><button type="button" class="btn ghost" data-pp-cancel>Cancel</button></div></form>`;
    ppFor = [a, b]; box.hidden = false;
    const at = id => { const r = $("nb-svg").querySelector(`[data-node="${CSS.escape(id)}"]`)?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : [st.left + st.width / 2, st.top + st.height / 2]; };
    const [ax, ay] = at(a), [bx, by] = at(b), w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = `${Math.max(4, Math.min(st.width - w - 4, (ax + bx) / 2 - st.left - w / 2))}px`;
    box.style.top = `${Math.max(4, Math.min(st.height - h - 4, (ay + by) / 2 - st.top - h / 2))}px`;
    (box.querySelector("select") || box.querySelector("[type=submit]")).focus();
    say(`Cable ${a} to ${b}: pick a port for each end, then Connect.`, true);
  }
  function closePorts(refocus) {
    const box = $("nb-pp"); if (!box || box.hidden) return;
    box.hidden = true; const f = ppFor; ppFor = null;
    if (refocus && f) $("nb-svg").querySelector(`[data-node="${CSS.escape(f[1])}"]`)?.focus();
  }
  function setAuto(on) { autoPorts = on; try { localStorage.setItem("pn-nb-autoport", on ? "1" : "0"); } catch {} drawStatus(); }
  function setConnecting(on) { connecting = on; connectFrom = null; $("nb-connect").setAttribute("aria-pressed", on); root.querySelector(".nb-canvas").classList.toggle("connecting", on); drawCanvas(); say(on ? "Connect mode: pick two devices to cable together." : "Connect mode off."); }

  const svgPoint = e => { const s = $("nb-svg").querySelector("svg"), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(s.getScreenCTM().inverse()); };
  let drag = null, pan = null, panned = false, band = null;
  const touches = new Map();  // pointers down on the canvas, for a two-finger pinch
  $("nb-svg").addEventListener("pointerdown", e => {
    closeMenu();
    const g = e.target.closest(".nv-dev");
    if (!g) {  // empty space: drag to pan, two fingers to pinch
      if (!$("nb-svg").querySelector("svg") || e.button > 0) return;
      if (e.shiftKey && e.pointerType !== "touch") { const p = svgPoint(e); band = { x: p.x, y: p.y, base: new Set(multi) }; panned = false; e.preventDefault(); return; }
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      pan = { x: e.clientX, y: e.clientY, vb: vbNow(), moved: false, pinch: touches.size > 1 ? null : undefined };
      panned = false;
      return;
    }
    if (e.button > 0) return;
    const id = g.dataset.node, p = svgPoint(e);
    const group = multi.has(id) && multi.size > 1 ? sel() : [id];
    drag = { id, dx: layout[id][0] - p.x, dy: layout[id][1] - p.y, moved: false, start: snapshot(), mod: e.shiftKey || e.ctrlKey || e.metaKey, from: Object.fromEntries(group.map(x => [x, [...layout[x]]])) };
    frozen = viewBox();
    e.preventDefault();
  });
  window.addEventListener("pointermove", e => {
    if (!alive()) return;
    if (pan && touches.has(e.pointerId)) {
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      const svgEl = $("nb-svg").querySelector("svg"), rect = svgEl.getBoundingClientRect(), vb = vbNow(), per = vb[2] / rect.width;
      if (touches.size >= 2) {  // pinch: the gap between two fingers sets the zoom, around their midpoint
        const [[ax, ay], [bx, by]] = [...touches.values()], gap = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (pan.pinch) { const m = svgPoint({ clientX: mx, clientY: my }); setView(panBy(zoomAt(vb, gap / pan.pinch.gap, m.x, m.y), (pan.pinch.mx - mx) * per, (pan.pinch.my - my) * per)); }
        pan.pinch = { gap: gap || 1, mx, my }; pan.moved = panned = true; return;
      }
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dy) < 5) return;
      pan.moved = panned = true; $("nb-svg").classList.add("panning");
      setView(panBy(pan.vb, -dx * pan.vb[2] / rect.width, -dy * pan.vb[3] / rect.height));
      return;
    }
    if (band) {
      const p = svgPoint(e), [x, y, w, h] = [Math.min(band.x, p.x), Math.min(band.y, p.y), Math.abs(p.x - band.x), Math.abs(p.y - band.y)];
      band.box = [x, y, w, h];
      let r = $("nb-fx").querySelector(".nb-band"); if (!r) { $("nb-fx").insertAdjacentHTML("beforeend", `<rect class="nb-band" rx="3"/>`); r = $("nb-fx").querySelector(".nb-band"); }
      r.setAttribute("x", x); r.setAttribute("y", y); r.setAttribute("width", w); r.setAttribute("height", h);
      return;
    }
    if (!drag) return;
    const p = svgPoint(e), [sx, sy] = drag.from[drag.id];
    const ddx = p.x + drag.dx - sx, ddy = p.y + drag.dy - sy;
    if (!drag.moved && Math.hypot(ddx, ddy) < 4) return;
    drag.moved = true;
    for (const [id, [ox, oy]] of Object.entries(drag.from)) layout[id] = [Math.min(W - 45, Math.max(45, ox + ddx)), Math.min(H - 40, Math.max(40, oy + ddy))];
    drawCanvas();
  }, { signal: ac.signal });
  const endPan = e => {
    if (!alive() || !pan) return false;
    touches.delete(e.pointerId);
    if (touches.size) { pan.pinch = null; const [[x, y]] = [...touches.values()]; Object.assign(pan, { x, y, vb: vbNow() }); return true; }
    pan = null; $("nb-svg").classList.remove("panning"); return true;
  };
  let wasNarrow = null;
  window.addEventListener("resize", () => { if (!alive()) return; const n = narrow(); if (n !== wasNarrow) { wasNarrow = n; if (!view) applyView(); } }, { signal: ac.signal });
  window.addEventListener("pointercancel", endPan, { signal: ac.signal });
  window.addEventListener("pointerup", e => {
    if (band && alive()) {  // Shift+drag on empty space: select everything inside the box, added to what was selected
      const b = band; band = null; $("nb-fx").querySelector(".nb-band")?.remove();
      if (!b.box || b.box[2] < 4 && b.box[3] < 4) return;
      const [x, y, w, h] = b.box, inside = Object.keys(topo.devices).filter(id => { const [px, py] = layout[id] || [-1, -1]; return px >= x && px <= x + w && py >= y && py <= y + h; });
      panned = true;
      if (!inside.length) return say("Nothing inside that box.", true);
      multi.clear(); b.base.forEach(id => multi.add(id)); inside.forEach(id => multi.add(id)); selected = inside.at(-1); drawAll();
      return say(multi.size > 1 ? `${multi.size} devices selected: ${sel().join(", ")}.` : `${selected} selected.`);
    }
    if (endPan(e)) return;
    if (!alive() || !drag) return;
    const d = drag; drag = null; frozen = null;
    if (d.moved) { remember(d.start); save(); drawCanvas(); } else pick(d.id, { shiftKey: d.mod });
  }, { signal: ac.signal });
  $("nb-svg").addEventListener("keydown", e => {
    const g = e.target.closest(".nv-dev"); if (!g) return;
    const id = g.dataset.node;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(id, e); $("nb-svg").querySelector(`[data-node="${id}"]`)?.focus(); return; }
    const step = e.shiftKey ? 40 : 10, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); const ids = multi.has(id) && multi.size > 1 ? sel() : [id]; change(() => { for (const x of ids) layout[x] = [Math.min(W - 45, Math.max(45, layout[x][0] + mv[0])), Math.min(H - 40, Math.max(40, layout[x][1] + mv[1]))]; }); drawCanvas(); $("nb-svg").querySelector(`[data-node="${id}"]`)?.focus(); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (!multi.has(id)) { selected = id; multi.clear(); } delSel(); return; }
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); const r = g.getBoundingClientRect(); if (!multi.has(id)) { selected = id; if (tab !== "tables") tab = "settings"; drawAll(); } openMenu(id, r.left + r.width / 2, r.top + r.height / 2); }
  });
  // Ctrl + scroll (and a trackpad pinch, which browsers send as Ctrl + wheel) zooms around the pointer. A plain scroll
  // still scrolls the page: the canvas sits in a long page, and hijacking the wheel would trap the learner in it.
  $("nb-svg").addEventListener("wheel", e => {
    if (!(e.ctrlKey || e.metaKey) || !$("nb-svg").querySelector("svg")) return;
    e.preventDefault();
    const p = svgPoint(e); zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01), p.x, p.y);
  }, { passive: false });
  // Clicking empty canvas, or Escape, lets go of the selection.
  $("nb-svg").addEventListener("click", e => { if (panned) { panned = false; return; } if (!e.target.closest(".nv-dev") && !connecting && selected) { selected = null; drawAll(); } });
  // Shortcuts work anywhere on the page except while typing (KEYS). The console, forms and the menu keep their own keys.
  document.addEventListener("keydown", e => {
    if (!alive() || e.defaultPrevented) return;
    const t = e.target, typing = t.closest?.("input, select, textarea, [contenteditable]");
    if (t !== document.body && !root.contains(t)) return;
    if (e.key === "Escape") {
      if (!$("nb-menu").hidden) { closeMenu(true); return; }
      if (!$("nb-pp").hidden) { closePorts(true); return; }
      if (tr) { const from = tr.from; closeTrace(); $("nb-svg").querySelector(`[data-node="${CSS.escape(from)}"]`)?.focus(); return; }
      if (connecting) { setConnecting(false); return; }
      if (selected && !typing) { selected = null; drawAll(); }
      return;
    }
    if (typing || e.altKey) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod) {
      if (k === "z" && e.shiftKey || k === "y") { e.preventDefault(); redoLast(); }
      else if (k === "z") { e.preventDefault(); undoLast(); }
      else if ("acvd".includes(k) && k.length === 1 && !e.shiftKey && (t.closest?.(".nb-grid") || selected) && !t.closest?.(".nb-menu, .nb-pp")) {
        if (k === "c" && (!selected || String(getSelection?.() || ""))) return;  // leave the page's own copy alone
        if (k === "v" && !clip) return;
        e.preventDefault(); ({ a: selectAll, c: copySel, v: pasteClip, d: dupSel })[k]();
      }
      return;
    }
    const act = { p: () => add("pc"), s: () => add("switch"), r: () => add("router"), c: () => setConnecting(!connecting),
      "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8), f: () => fit(),
      delete: () => delSel(), backspace: () => delSel() }[k];
    if (!act || t.closest(".nb-menu")) return;
    if ((k === "delete" || k === "backspace") && !selected) return;
    e.preventDefault(); act();
  }, { signal: ac.signal });

  // Right-click (or the menu key, or Shift+F10) on a device: the things you do to one device.
  const MENU = [["settings", "Open settings"], ["console", "Open command line"], ["connect", "Connect from here"], ["delete", "Delete"]];
  let menuFor = null;
  function openMenu(id, x, y) {
    const m = $("nb-menu"), box = root.querySelector(".nb-stage").getBoundingClientRect();
    menuFor = id;
    const n = multi.has(id) ? multi.size : 1;
    const items = n > 1 ? [["dup", `Duplicate ${n}`], ["copy", `Copy ${n}`], ["delete", `Delete ${n} devices`]]
      : topo.devices[id].kind === "pc" ? [...MENU.slice(0, 2), ["trace", "Step through a ping"], ["tables", "Show tables"], MENU[2], ["dup", "Duplicate"], MENU[3]] : [...MENU.slice(0, 2), ["tables", "Show tables"], MENU[2], ["dup", "Duplicate"], MENU[3]];
    m.innerHTML = `<p class="nb-menu-h" aria-hidden="true">${esc(n > 1 ? `${n} devices` : id)}</p>` + items.map(([a, label]) => `<button type="button" role="menuitem" tabindex="-1" data-menu="${a}"${a === "delete" ? ' class="bad"' : ""}>${esc(label)}</button>`).join("");
    m.setAttribute("aria-label", n > 1 ? `Actions for ${n} devices` : `${id} actions`);
    m.hidden = false;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(4, Math.min(box.width - w - 4, x - box.left))}px`;
    m.style.top = `${Math.max(4, Math.min(box.height - h - 4, y - box.top))}px`;
    m.querySelector("[role=menuitem]").focus();
  }
  function closeMenu(refocus) {
    const m = $("nb-menu"); if (!m || m.hidden) return;
    m.hidden = true; const id = menuFor; menuFor = null;
    if (refocus && id) $("nb-svg").querySelector(`[data-node="${CSS.escape(id)}"]`)?.focus();
  }
  $("nb-svg").addEventListener("contextmenu", e => {
    const g = e.target.closest(".nv-dev"); if (!g) return;
    e.preventDefault(); if (connecting) setConnecting(false);
    if (!multi.has(g.dataset.node)) { selected = g.dataset.node; multi.clear(); if (tab !== "tables") tab = "settings"; drawAll(); }
    openMenu(g.dataset.node, e.clientX, e.clientY);
  });
  $("nb-menu").addEventListener("keydown", e => {
    const items = [...$("nb-menu").querySelectorAll("[role=menuitem]")], i = items.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to != null) { e.preventDefault(); items[(to + items.length) % items.length].focus(); }
    if (e.key === "Tab") { e.preventDefault(); closeMenu(true); }
  });
  $("nb-menu").addEventListener("click", e => {
    const b = e.target.closest("[data-menu]"), id = menuFor; if (!b || !topo.devices[id]) return;
    closeMenu();
    const a = b.dataset.menu;
    if (["trace", "settings", "console", "tables"].includes(a)) multi.clear();
    if (a === "trace") { selected = id; tab = "settings"; drawAll(); const b = $("nb-side").querySelector("[data-trace]"); if (b) b.focus(); else say(`${id} has nothing to ping yet: give it an address and another device one too.`); return; }
    if (a === "settings" || a === "console" || a === "tables") { selected = id; tab = a; drawAll(); (a === "console" ? $("nb-in") : $("nb-side").querySelector("input, select, button"))?.focus(); say(`${id}: ${{ console: "command line", settings: "settings", tables: "tables" }[a]} open.`); }
    else if (a === "connect") { setConnecting(true); connectFrom = id; drawCanvas(); say(`Connecting from ${id}: now pick the device to cable it to (Esc to stop).`); }
    else if (a === "delete") delSel();
    else if (a === "dup") dupSel();
    else if (a === "copy") copySel();
  });
  window.addEventListener("pointerdown", e => { if (alive() && !e.target.closest?.(".nb-menu, .nv-dev")) closeMenu(); if (alive() && !e.target.closest?.(".nb-pp")) closePorts(); }, { signal: ac.signal });
  $("nb-pp").addEventListener("submit", e => {
    e.preventDefault(); const f = ppFor; if (!f) return;
    const pick = id => $("nb-pp").querySelector(`[data-pp="${CSS.escape(id)}"]`)?.value || undefined;
    const pa = pick(f[0]), pb = pick(f[1]);
    if ($("nb-pp-auto").checked) setAuto(true);
    closePorts(); if (topo.devices[f[0]] && topo.devices[f[1]]) cable(f[0], f[1], pa, pb);
    $("nb-svg").querySelector(`[data-node="${CSS.escape(f[1])}"]`)?.focus();
  });
  $("nb-pp").addEventListener("click", e => { if (e.target.closest("[data-pp-cancel]")) { closePorts(true); say("No cable added.", true); } });
  $("nb-st-ports").addEventListener("click", () => { setAuto(!autoPorts); say(autoPorts ? "Ports: automatic. Each cable takes the next free port." : "Ports: you pick. Connecting two devices asks which port to use at each end."); });
  $("nb-side").addEventListener("click", e => {
    const one = e.target.closest("[data-one]"); if (one && topo.devices[one.dataset.one]) { multi.clear(); selected = one.dataset.one; tab = "settings"; drawAll(); $("nb-side").querySelector("h2")?.setAttribute("tabindex", "-1"); $("nb-side").querySelector("h2")?.focus(); return; }
    const g = e.target.closest("[data-grp]"); if (!g) return;
    ({ dup: dupSel, copy: copySel, paste: pasteClip, del: delSel })[g.dataset.grp]?.();
  });
  // "Do the next step for me" on a goal: carry out the step its hint names (one per press), through the same actions the
  // learner has, typing IOS into the device's own command line so they can see it. Undo takes it back.
  function goalStep(id) {
    const n = nextStep(topo, pings, id); if (!n.move) return;
    const ios = n.move.ios || n.move.ping || n.move.pcCmd;
    if (!ios) remember();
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
  $("nb-redo").addEventListener("click", redoLast);
  $("nb-zin").addEventListener("click", () => zoomBy(1.25));
  $("nb-zout").addEventListener("click", () => zoomBy(0.8));
  $("nb-fit").addEventListener("click", fit);
  $("nb-st-prob").addEventListener("click", () => { const box = $("nb-issues"); box.closest("section").scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" }); (box.querySelector("button") || box.closest("section").querySelector("h2")).focus({ preventScroll: true }); });
  courseLadder = hintLadder($("nb-course"), drawCourse);
  root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
  $("nb-course").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) courseAction(b.dataset.c); });
  $("nb-addn").addEventListener("click", () => addMany($("nb-kind").value, Math.max(1, Math.min(10, Number($("nb-n").value) || 1))));
  $("nb-qgo").addEventListener("click", () => quickBuild(Math.max(1, Math.min(12, Number($("nb-qn").value) || 1)), root.querySelector('input[name="nb-qa"]:checked').value, $("nb-qip").value.trim()));
  $("nb-fix").addEventListener("click", e => {
    const o = e.target.closest("[data-fx-open]"); if (o) return openFix(o.dataset.fxOpen);
    const b = e.target.closest("[data-fx]"); if (b) fixAction(b.dataset.fx);
  });
  $("nb-load").addEventListener("click", () => {
    const s = lab.scenarios.find(x => x.id === $("nb-scenario").value);
    remember(); load(s.network); say(`Loaded: ${s.label}. ${s.about}`);
  });

  // Start from what this browser saved last time, or the first scenario.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  const blank = lab.scenarios.find(x => x.id === "blank").network;
  const hasSaved = saved && Object.keys(saved.devices || {}).length;
  // Step by step starts on an empty canvas; Free build starts from the first example (or the saved network).
  load(hasSaved ? saved : mode === "step" ? blank : lab.scenarios[0].network, true);
  if (!hasSaved && mode === "step") course.started = true;
  if (mode === "fix") { const s = storedFix(); openFix(FX.pick(faults, done, s?.id), false, false); return { topo, cli: () => cli }; }
  drawAll();
  say(hasSaved ? "Your saved network is back." : mode === "step" ? "Step by step: follow the guide above the network diagram. The highlighted toolbar button shows the next action. Switch to Free build any time." : lab.scenarios[0].about);
  return { topo, cli: () => cli };
}
