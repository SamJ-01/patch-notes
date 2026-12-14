// A ping, one step at a time (14 Dec, the network builder's packet view): what each device does with it and why.
// Pure: reads the model (net/model.js) and the MAC and ARP tables the simulator has learned so far, and never changes
// them. The outcome always agrees with M.ping (the same verdict and reason), so the steps only explain how it got there.
// Each step: { at, leg, kind, tone, title, text, frame?, packet? } where `leg` is the devices the packet crosses to
// reach `at` (for the animation), `frame` { src, dst, vlan?, tagged? } is the Ethernet header on the wire and `packet`
// { src, dst, ttl, type } the IP header inside it.
// Also the live tables for the builder's side panel: MAC table (switch), ARP cache (PC) and routing table (router).
import * as M from "./model.js";

export const BROADCAST = "FF-FF-FF-FF-FF-FF";
export const routerMac = (id, port, tag) => M.macOf(`${id}:${port}:${tag ?? "native"}`);
const macFor = o => (o.router ? routerMac(o.id, o.port, o.tag) : M.macOf(o.id));
const portTo = (topo, dev, peerId) => { const l = topo.links.find(x => (x.a[0] === dev && x.b[0] === peerId) || (x.b[0] === dev && x.a[0] === peerId)); return l ? (l.a[0] === dev ? l.a[1] : l.b[1]) : null; };

// The devices from a to b over links that carry broadcast domain `segIdx` (frames never leave their domain).
export function pathIn(topo, a, b, segIdx, seg = M.segments(topo)) {
  const prev = { [a]: null }, queue = [a];
  const links = topo.links.filter(l => M.carried(topo, l, seg).includes(segIdx));
  while (queue.length) {
    const cur = queue.shift(); if (cur === b) break;
    for (const l of links) {
      const next = l.a[0] === cur ? l.b[0] : l.b[0] === cur ? l.a[0] : null;
      if (next && !(next in prev)) { prev[next] = cur; queue.push(next); }
    }
  }
  if (!(b in prev)) return [];
  const out = []; for (let c = b; c != null; c = prev[c]) out.unshift(c); return out;
}
// The VLAN a switch carries a domain on.
const vlanAt = (seg, sw, segIdx) => seg.segments[segIdx]?.vlans.find(v => seg.of[`sw:${sw}:${v}`] === segIdx) ?? null;

// What one switch does with one frame: learn the sender, then forward, flood or (broadcast) flood.
// `learned` holds what switches pick up during this trace (sw|vlan|mac -> port), on top of their saved tables.
// A port STP holds as an alternate forwards nothing, so it's left out of floods.
function switchStep(topo, seg, segIdx, sw, prevId, nextId, frame, packet, leg, what, learned) {
  const ingress = portTo(topo, sw, prevId), egress = nextId ? portTo(topo, sw, nextId) : null, vlan = vlanAt(seg, sw, segIdx);
  const known = learned.get(`${sw}|${vlan}|${frame.dst}`) ?? (topo.macTables?.[sw] || []).find(x => x.vlan === vlan && x.mac === frame.dst)?.port;
  const entry = known ? { port: known } : null;
  learned.set(`${sw}|${vlan}|${frame.src}`, ingress);
  const stp = M.spanningTree(topo, vlan).ports;
  const others = M.portsInVlan(topo, sw, vlan).filter(p => p !== ingress && stp[`${sw}:${p}`] !== "alternate");
  const look = frame.dst === BROADCAST ? `It's a broadcast, so ${sw} sends a copy out every other port in VLAN ${vlan}: ${others.join(", ") || "none"}.`
    : entry && entry.port !== ingress ? `Its MAC address table says ${frame.dst} is on ${entry.port}, so it forwards out ${entry.port} only.`
      : `${frame.dst} isn't in its MAC address table yet, so it floods out every other port in VLAN ${vlan} (${others.join(", ") || "none"}). Only the right device keeps it.`;
  const trunk = egress && topo.devices[sw].kind === "switch" && M.opMode(topo, sw, egress) === "trunk";
  const native = trunk ? topo.devices[sw].ports[egress].native ?? 1 : null;
  const out = trunk ? (vlan === native ? ` ${egress} is a trunk and VLAN ${vlan} is its native VLAN, so the frame leaves untagged.` : ` ${egress} is a trunk, so the frame leaves with an 802.1Q tag: VLAN ${vlan}.`) : "";
  return { at: sw, leg, kind: "switch", tone: "info", title: `${sw} switches the frame${what ? ` (${what})` : ""}`,
    text: `Arrives on ${ingress} in VLAN ${vlan}. ${sw} notes that ${frame.src} is on ${ingress}. ${look}${out}`,
    frame: { ...frame, vlan, tagged: trunk && vlan !== native }, packet };
}
// A frame's trip across one broadcast domain: a step per switch, then arrival at `to`.
function crossDomain(topo, seg, segIdx, from, to, frame, packet, what, learned) {
  const path = pathIn(topo, from, to, segIdx, seg), steps = [];
  if (path.length < 2) return { path, steps };
  let leg = [from];
  for (let i = 1; i < path.length - 1; i++) {
    leg.push(path[i]);
    if (topo.devices[path[i]].kind === "switch") { steps.push(switchStep(topo, seg, segIdx, path[i], path[i - 1], path[i + 1], frame, packet, leg, what, learned)); leg = [path[i]]; }
  }
  leg.push(to);
  return { path, steps, leg };
}
// A reply crossing back: each switch on the way learns where its sender is (no steps shown).
function learnBack(topo, seg, segIdx, path, srcMac, learned) {
  for (let i = path.length - 2; i > 0; i--) if (topo.devices[path[i]].kind === "switch") learned.set(`${path[i]}|${vlanAt(seg, path[i], segIdx)}|${srcMac}`, portTo(topo, path[i], path[i + 1]));
}

export function trace(topo, from, ip) {
  const seg = M.segments(topo), r = M.ping(topo, from, ip, seg), pc = topo.devices[from], steps = [], learned = new Map();
  const done = (step, result = r) => { steps.push(step); return { result: result.result, reason: result.reason, steps }; };
  const ttl0 = 128, echo = { src: pc.ip, dst: ip, ttl: ttl0, type: "ICMP echo request" };
  // Problems found before anything leaves the PC.
  if (r.result === "general") return done({ at: from, leg: [from], kind: "drop", tone: "no", title: `${from} can't send it`, text: r.reason, packet: pc.ip ? echo : undefined });
  if (ip === pc.ip) return done({ at: from, leg: [from], kind: "deliver", tone: "ok", title: `${from} answers itself`, text: r.reason, packet: echo });
  const here = seg.of[`pc:${from}`], local = M.sameNet(pc.ip, ip, pc.mask), hopIp = local ? ip : pc.gw;
  steps.push({ at: from, leg: [from], kind: "decide", tone: "info", title: `${from} builds the ping`,
    text: local ? `${ip} is on ${from}'s own network (${M.network(pc.ip, pc.mask)}), so ${from} can deliver it directly.`
      : `${ip} isn't on ${from}'s network (${M.network(pc.ip, pc.mask)}), so ${from} sends it to its default gateway, ${pc.gw}. The packet keeps ${ip} as its destination.`,
    packet: echo });
  // ARP: the MAC address of the next hop (the target, or the gateway).
  const owner = M.owners(topo, hopIp).find(o => seg.of[o.key] === here);
  const cached = (topo.arpCaches?.[from] || []).find(x => x.ip === hopIp);
  if (cached && owner) steps.push({ at: from, leg: [from], kind: "arp", tone: "info", title: `${from} already knows ${hopIp}'s MAC address`, text: `Its ARP cache has ${hopIp} at ${cached.mac}, so no ARP request is needed.`, packet: echo });
  else {
    const ask = { src: M.macOf(from), dst: BROADCAST };
    steps.push({ at: from, leg: [from], kind: "arp", tone: "info", title: `${from} asks: who has ${hopIp}?`, text: `${from} doesn't know the MAC address for ${hopIp}, so it broadcasts an ARP request to everything in its broadcast domain.`, frame: ask, packet: { type: "ARP request", src: pc.ip, dst: hopIp } });
    if (!owner) return done({ at: from, leg: [from], kind: "drop", tone: "no", title: "No ARP reply", text: r.reason, frame: ask });
    const out = crossDomain(topo, seg, here, from, owner.id, ask, { type: "ARP request", src: pc.ip, dst: hopIp }, "ARP request", learned);
    steps.push(...out.steps);
    learnBack(topo, seg, here, out.path, macFor(owner), learned);
    const via = out.path.filter(id => topo.devices[id].kind === "switch");
    steps.push({ at: from, leg: [...(out.leg || [from, owner.id]), ...[...(out.path || [from, owner.id])].reverse().slice(1)], kind: "arp", tone: "ok", title: `${owner.id} replies: ${hopIp} is at ${macFor(owner)}`, text: `${owner.id} owns ${hopIp}, so it answers ${from} directly (unicast). ${via.length ? `On the way back, ${via.length > 1 ? via.slice(0, -1).join(", ") + " and " + via.at(-1) : via[0]} learn${via.length === 1 ? "s" : ""} which port ${owner.id} is on. ` : ""}${from} saves the answer in its ARP cache.`, frame: { src: macFor(owner), dst: M.macOf(from) }, packet: { type: "ARP reply", src: hopIp, dst: pc.ip } });
  }
  // The ping itself, to the next hop.
  const frame1 = { src: M.macOf(from), dst: macFor(owner) };
  const first = crossDomain(topo, seg, here, from, owner.id, frame1, echo, undefined, learned);
  steps.push(...first.steps);
  if (local) {
    const t = M.owners(topo, ip).find(o => seg.of[o.key] === here);
    if (r.result === "timeout") return done({ at: t.id, leg: first.leg, kind: "drop", tone: "no", title: `${t.id} gets it, but the reply goes astray`, text: r.reason, frame: frame1, packet: echo });
    return done({ at: t.id, leg: first.leg, kind: "deliver", tone: "ok", title: `${t.id} receives the ping and replies`, text: `The frame is addressed to ${t.id}'s MAC and the packet to its IP, so ${t.id} keeps it and sends an ICMP echo reply back the same way. ${r.reason}`, frame: frame1, packet: echo });
  }
  // Routed: the gateway takes the frame apart and decides where the packet goes next.
  const gw = owner, router = topo.devices[gw.id], gwWhere = `${gw.port}${gw.tag != null ? "." + (gw.sub ?? gw.tag) : ""}`;
  const into = (r.acl || []).find(a => a.where === `${gw.id} ${gwWhere}`);
  const outSub = Object.entries(router.ports).flatMap(([p, port]) => (port.shutdown ? [] : port.subs.map(s => ({ ...s, port: p, id: gw.id, router: true, key: `r:${gw.id}:${p}:${s.tag ?? "-"}` })))).find(s => M.sameNet(s.ip, ip, s.mask));
  const aclLine = into ? ` Its inbound access list ${into.name} ${into.permit ? `permits it${into.seq != null ? ` (line ${into.seq})` : ""}` : "drops it"}.` : "";
  if (into && !into.permit && r.blocked === into) return done({ at: gw.id, leg: first.leg, kind: "drop", tone: "no", title: `${gw.id} drops the ping`, text: `The frame arrives on ${gwWhere}.${aclLine} ${r.reason}`, frame: frame1, packet: echo });
  if (r.result === "net") return done({ at: gw.id, leg: first.leg, kind: "drop", tone: "no", title: `${gw.id} has no route`, text: `${r.reason} It sends ${from} "Destination net unreachable" instead.`, frame: frame1, packet: echo });
  if (outSub.ip === ip) return done({ at: gw.id, leg: first.leg, kind: "deliver", tone: "ok", title: `${gw.id} receives the ping and replies`, text: `${ip} is ${gw.id}'s own address on ${outSub.port}.${aclLine} It sends an echo reply back to ${from}.`, frame: frame1, packet: echo });
  const ttl1 = { ...echo, ttl: ttl0 - 1 }, outDom = seg.of[outSub.key];
  steps.push({ at: gw.id, leg: first.leg, kind: "route", tone: "info", title: `${gw.id} routes the packet`,
    text: `The frame arrives on ${gwWhere}; ${gw.id} removes it and reads the packet.${aclLine} Its routing table has ${M.network(outSub.ip, outSub.mask)} directly connected on ${outSub.port}${outSub.tag != null ? "." + (outSub.sub ?? outSub.tag) : ""}, so it sends it there. The TTL drops from ${ttl0} to ${ttl0 - 1}, and the packet gets a new frame: from ${gw.id}'s MAC to the target's.`,
    packet: ttl1 });
  const t = M.owners(topo, ip).find(o => seg.of[o.key] === outDom);
  if (!t) return done({ at: gw.id, leg: [gw.id], kind: "drop", tone: "no", title: "No ARP reply on the far side", text: `${gw.id} asks with ARP who has ${ip}. ${r.reason}`, packet: ttl1 });
  { const ask = pathIn(topo, gw.id, t.id, outDom, seg); for (let i = 1; i < ask.length - 1; i++) if (topo.devices[ask[i]].kind === "switch") learned.set(`${ask[i]}|${vlanAt(seg, ask[i], outDom)}|${routerMac(gw.id, outSub.port, outSub.tag)}`, portTo(topo, ask[i], ask[i - 1])); learnBack(topo, seg, outDom, ask, macFor(t), learned); }
  steps.push({ at: gw.id, leg: [gw.id], kind: "arp", tone: "info", title: `${gw.id} finds ${t.id}'s MAC address`, text: `${gw.id} uses ARP on ${outSub.port}${outSub.tag != null ? "." + (outSub.sub ?? outSub.tag) : ""}, just as ${from} did: ${ip} is at ${macFor(t)}.`, frame: { src: routerMac(gw.id, outSub.port, outSub.tag), dst: BROADCAST }, packet: { type: "ARP request", src: outSub.ip, dst: ip } });
  const frame2 = { src: routerMac(gw.id, outSub.port, outSub.tag), dst: macFor(t) };
  const second = crossDomain(topo, seg, outDom, gw.id, t.id, frame2, ttl1, undefined, learned);
  steps.push(...second.steps);
  if (r.result !== "ok") return done({ at: t.id, leg: second.leg, kind: "drop", tone: "no", title: `${t.id} gets it, but the reply never arrives`, text: r.reason, frame: frame2, packet: ttl1 });
  return done({ at: t.id, leg: second.leg, kind: "deliver", tone: "ok", title: `${t.id} receives the ping and replies`, text: `${t.id} keeps the frame (its MAC) and the packet (its IP), and sends an echo reply to ${pc.ip} through its own gateway. ${r.reason}`, frame: frame2, packet: ttl1 });
}

// ---------- live tables
export const macRows = (topo, sw) => M.macTable(topo, sw);
export const arpRows = (topo, pc) => M.arpTable(topo, pc);
// A router's routing table: connected (C) and local (L) routes, as "show ip route" lists them. Routers here only know
// the networks they have an address on (no static or dynamic routes), which is what the model routes with.
export function routeRows(topo, id) {
  const d = topo.devices[id], rows = [];
  for (const [p, port] of Object.entries(d.ports)) {
    if (port.shutdown) continue;
    for (const s of port.subs) {
      if (M.ipNum(s.ip) == null || M.prefixOf(s.mask) == null) continue;
      const iface = `${p}${s.tag != null ? "." + (s.sub ?? s.tag) : ""}`, up = !!M.linkOf(topo, id, p);
      if (!up) continue;  // a connected route only appears once the interface is up (cabled)
      rows.push({ code: "C", net: M.network(s.ip, s.mask), iface }, { code: "L", net: `${s.ip}/32`, iface });
    }
  }
  return rows.sort((a, b) => M.ipNum(a.net.split("/")[0]) - M.ipNum(b.net.split("/")[0]) || (a.code < b.code ? -1 : 1));
}
