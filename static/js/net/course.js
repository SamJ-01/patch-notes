// "Step by step" (30 Nov, the owner): a guided course through the network builder for complete beginners. One PC with
// an address typed by hand, then a switch, then two PCs talking, then a router handing out addresses with DHCP, then
// VLANs. Each step is checked against the live network; each has a why, three hints, and an action ("Do this step for
// me") so nobody is stuck for good. Pure: checks and actions take a context, tested in tests/course.test.mjs by running
// the whole course from an empty canvas with the actions alone.
// ctx = { topo, ran: ["PC1:ipconfig", ...], pings: [{ from, to, ok, result }] made since the step began,
//         add(kind) -> id, connect(a, b), type(dev, line), prompt(dev), dhcp(pc, on) }
import * as M from "./model.js";

const pcs = t => Object.keys(t.devices).filter(id => t.devices[id].kind === "pc").sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const first = (t, kind) => Object.keys(t.devices).filter(id => t.devices[id].kind === kind).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0];
const linked = (t, a, b) => t.links.some(l => (l.a[0] === a && l.b[0] === b) || (l.a[0] === b && l.b[0] === a));
const pcOnSwitch = (t, pc) => { const sw = first(t, "switch"); return !!sw && linked(t, pc, sw); };
const ipOk = (t, id) => { const d = t.devices[id]; return !!d && M.hostOk(d.ip, d.mask) && !/^169\.254\./.test(d.ip); };
const pingOk = (c, a, b) => c.pings.some(p => p.from === a && p.ok && (p.to === b || p.to === c.topo.devices[b]?.ip));
const rIf = (t, r) => Object.values(t.devices[r]?.ports || {}).flatMap(p => p.subs).find(s => s.tag == null && s.ip);
const pool = (t, r) => Object.values(t.devices[r]?.dhcp?.pools || {}).find(p => p.network && p.gw);
const leased = (t, id) => { const d = t.devices[id]; return !!d?.dhcp && !!d.server && !/^169\.254\./.test(d.ip || ""); };

export const COURSE = [
  { title: "One computer", steps: [
    { id: "add-pc", text: "Add a PC: press + PC above the picture.",
      why: "A PC joins a network through its network card (NIC). On its own it can't talk to anything yet.",
      hints: ["Look at the buttons above the picture.", "The first button adds a computer.", "Press + PC."],
      check: c => pcs(c.topo).length >= 1, act: c => c.add("pc") },
    { id: "set-ip", text: "Give PC1 an address by hand: select it and, in Settings, type IP 192.168.1.10 and mask 255.255.255.0.",
      why: "The IP address says who the PC is; the mask says which part is the network (192.168.1) and which part is this PC (.10). Typing it in is called a static address.",
      hints: ["Click PC1 in the picture to open its settings on the right.", "Fill in the IP address and Subnet mask boxes.", "IP address 192.168.1.10, Subnet mask 255.255.255.0."],
      check: c => ipOk(c.topo, "PC1"), act: c => Object.assign(c.topo.devices.PC1, { ip: "192.168.1.10", mask: "255.255.255.0" }) },
    { id: "ipconfig", text: "Check it the way an IT person would: open PC1's Command line tab and type ipconfig.",
      why: "ipconfig shows what Windows thinks its address, mask and gateway are. It's the first thing to check when a computer can't connect.",
      hints: ["Each device has a Settings tab and a Command line tab.", "Select PC1, open Command line, and type one word.", "Type ipconfig and press Enter."],
      check: c => c.ran.some(r => /^PC1:ipconfig/.test(r)), act: c => c.type("PC1", "ipconfig") },
    { id: "ping-alone", text: "Try to reach another computer: on PC1's command line, type ping 192.168.1.20.",
      why: "General failure means PC1 can't even send: its cable isn't plugged into anything. An address alone doesn't connect you.",
      hints: ["ping sends a small message and waits for a reply.", "Type ping, a space, then the address 192.168.1.20.", "On PC1's command line: ping 192.168.1.20"],
      check: c => c.pings.some(p => p.from === "PC1" && !p.ok), act: c => c.type("PC1", "ping 192.168.1.20") },
  ] },
  { title: "Add a switch", steps: [
    { id: "add-switch", text: "Add a switch: press + Switch.",
      why: "A switch joins computers in one place, like an office. Each cable goes into one of its ports.",
      hints: ["It's next to the + PC button.", "Press the button that adds a switch.", "Press + Switch."],
      check: c => !!first(c.topo, "switch"), act: c => c.add("switch") },
    { id: "cable-pc1", text: "Plug PC1 into the switch: press Connect, click PC1, then click S1.",
      why: "The cable lands in a switch port (Fa0/1). The line between them is the link; a port with something plugged in comes up.",
      hints: ["Connect lets you draw a cable between two devices.", "Press Connect, then click the two devices you want to join.", "Connect, then PC1, then S1. (Or select PC1 and use Connect to in its settings.)"],
      check: c => pcOnSwitch(c.topo, "PC1"), act: c => c.connect("PC1", first(c.topo, "switch")) },
    { id: "ping-wired", text: "Ping 192.168.1.20 from PC1 again, and compare the answer.",
      why: "This time PC1 can send: it asked who has 192.168.1.20 and nobody answered. A different failure tells you something different: the cable works, the other computer isn't there.",
      hints: ["Same command as before, on PC1's command line.", "Use the up arrow to bring back your last command.", "On PC1: ping 192.168.1.20"],
      check: c => c.pings.some(p => p.from === "PC1" && !p.ok && p.result !== "general"), act: c => c.type("PC1", "ping 192.168.1.20") },
  ] },
  { title: "Two computers talk", steps: [
    { id: "add-pc2", text: "Add a second PC and plug it into the switch too.",
      why: "Two computers on one switch share a network: what one sends to everyone (a broadcast) reaches the other.",
      hints: ["Same as PC1: add one, then cable it.", "Press + PC, then Connect, PC2, S1.", "+ PC, then Connect: PC2 to S1."],
      check: c => pcs(c.topo).filter(id => pcOnSwitch(c.topo, id)).length >= 2,
      act: c => { const id = pcs(c.topo).find(x => x !== "PC1" && !pcOnSwitch(c.topo, x)) || c.add("pc"); c.connect(id, first(c.topo, "switch")); } },
    { id: "pc2-ip", text: "Give PC2 the address PC1 was looking for: 192.168.1.20, mask 255.255.255.0.",
      why: "Same first three numbers and the same mask: both PCs are on network 192.168.1.0/24.",
      hints: ["Select PC2 and use its Settings.", "It's the address you pinged earlier.", "IP 192.168.1.20, mask 255.255.255.0."],
      check: c => ipOk(c.topo, "PC2") && M.sameNet(c.topo.devices.PC1.ip, c.topo.devices.PC2.ip, c.topo.devices.PC1.mask),
      act: c => Object.assign(c.topo.devices.PC2, { ip: "192.168.1.20", mask: "255.255.255.0", dhcp: false }) },
    { id: "ping-pc2", text: "Ping PC2 from PC1.",
      why: "Reply from 192.168.1.20: PC1 found PC2's network card with ARP, then sent the ping straight to it through the switch.",
      hints: ["On PC1's command line.", "ping and PC2's address.", "On PC1: ping 192.168.1.20"],
      check: c => pingOk(c, "PC1", "PC2"), act: c => c.type("PC1", `ping ${c.topo.devices.PC2.ip}`) },
    { id: "other-net", text: "Now change PC2 to 192.168.2.20 and ping it again from PC1.",
      why: "One number changed and the ping fails: PC1's mask says 192.168.2.20 is on another network, so it would need a router (a default gateway) to reach it.",
      hints: ["Change only the third number of PC2's address.", "Set PC2 to 192.168.2.20, then ping that address from PC1.", "PC2: 192.168.2.20. On PC1: ping 192.168.2.20"],
      check: c => !M.sameNet(c.topo.devices.PC1?.ip, c.topo.devices.PC2?.ip, c.topo.devices.PC1?.mask) && c.pings.some(p => p.from === "PC1" && !p.ok && (p.to === "PC2" || p.to === c.topo.devices.PC2.ip)),
      act: c => { c.topo.devices.PC2.ip = "192.168.2.20"; c.type("PC1", "ping 192.168.2.20"); } },
    { id: "back", text: "Put PC2 back on 192.168.1.20 and check the ping works again.",
      why: "Back on the same network, back in touch. Most \"it won't connect\" problems are an address or mask like this.",
      hints: ["Undo your change to PC2's address.", "Set PC2 to 192.168.1.20, then ping it.", "PC2: 192.168.1.20. On PC1: ping 192.168.1.20"],
      check: c => pingOk(c, "PC1", "PC2"), act: c => { c.topo.devices.PC2.ip = "192.168.1.20"; c.type("PC1", "ping 192.168.1.20"); } },
  ] },
  { title: "Addresses handed out: DHCP", steps: [
    { id: "add-router", text: "Typing addresses doesn't scale. Add a router and plug it into the switch.",
      why: "In most networks the router hands out addresses (DHCP) as well as connecting you to other networks.",
      hints: ["Add it like the others, then cable it.", "Press + Router, then Connect it to S1.", "+ Router, then Connect: R1 to S1."],
      check: c => { const r = first(c.topo, "router"); return !!r && linked(c.topo, r, first(c.topo, "switch")); },
      act: c => { const r = first(c.topo, "router") || c.add("router"); c.connect(r, first(c.topo, "switch")); } },
    { id: "router-ip", text: "Give the router an address on this network: select R1 and, on the port to the switch, press + Address and type 192.168.1.1 with mask 255.255.255.0.",
      why: "The router is the way out of this network, so it needs an address on it. .1 is a common choice for the gateway.",
      hints: ["Select R1: its settings list its ports.", "On the port that's cabled to S1, add an address with no VLAN tag.", "R1, G0/0: + Address, IP 192.168.1.1, mask 255.255.255.0. (Command line: interface g0/0, ip address 192.168.1.1 255.255.255.0.)"],
      check: c => { const s = rIf(c.topo, first(c.topo, "router")); return !!s && M.sameNet(s.ip, "192.168.1.10", "255.255.255.0"); },
      act: c => { const r = first(c.topo, "router"); c.type(r, "enable"); c.type(r, "configure terminal"); c.type(r, "interface g0/0"); c.type(r, "ip address 192.168.1.1 255.255.255.0"); c.type(r, "no shutdown"); c.type(r, "end"); } },
    { id: "pool", text: "Make a DHCP pool on R1. On its command line: enable, configure terminal, ip dhcp pool LAN, network 192.168.1.0 255.255.255.0, default-router 192.168.1.1.",
      why: "The pool says which addresses to hand out (the network) and what gateway to tell each PC. Real Cisco routers are set up with exactly these commands.",
      hints: ["Select R1 and open its Command line tab.", "Get into configuration mode, then create the pool and give it a network and a default router.", "enable → configure terminal → ip dhcp pool LAN → network 192.168.1.0 255.255.255.0 → default-router 192.168.1.1"],
      check: c => !!pool(c.topo, first(c.topo, "router")),
      act: c => { const r = first(c.topo, "router"); for (const l of ["enable", "configure terminal", "ip dhcp excluded-address 192.168.1.1 192.168.1.20", "ip dhcp pool LAN", "network 192.168.1.0 255.255.255.0", "default-router 192.168.1.1", "end"]) c.type(r, l); } },
    { id: "pc2-dhcp", text: "Switch PC2 to DHCP: select it and tick \"Get an address automatically (DHCP)\".",
      why: "PC2 shouted \"is there a DHCP server?\" to the whole network, R1 answered with an address, a mask and a gateway, and wrote down the lease.",
      hints: ["The setting is at the top of PC2's settings.", "Tick the DHCP box. (On the command line, ipconfig /renew asks again.)", "Select PC2 and tick Get an address automatically (DHCP)."],
      check: c => leased(c.topo, "PC2"), act: c => c.dhcp("PC2", true) },
    { id: "pc3", text: "Add PC3, plug it into the switch and set it to DHCP straight away.",
      why: "No typing and no mistakes: every new device gets a free address. That's why almost every network uses DHCP.",
      hints: ["Add, cable, then tick the DHCP box.", "+ PC, Connect PC3 to S1, then tick DHCP in its settings.", "+ PC → Connect: PC3 to S1 → tick Get an address automatically (DHCP)."],
      check: c => pcs(c.topo).some(id => id !== "PC2" && leased(c.topo, id) && pcOnSwitch(c.topo, id)),
      act: c => { const id = pcs(c.topo).find(x => !["PC1", "PC2"].includes(x)) || c.add("pc"); if (!pcOnSwitch(c.topo, id)) c.connect(id, first(c.topo, "switch")); c.dhcp(id, true); } },
    { id: "binding", text: "See who has which address: on R1's command line, type show ip dhcp binding.",
      why: "The router keeps a list of every lease: which address went to which network card. It's where you'd look to find a device on a big network.",
      hints: ["It's a show command on the router.", "You can run it from configuration mode too, by putting do in front.", "On R1: show ip dhcp binding"],
      check: c => c.ran.some(r => /:show ip dhcp binding$/.test(r)), act: c => { const r = first(c.topo, "router"); if (/\)#$/.test(c.prompt(r))) c.type(r, "end"); c.type(r, "show ip dhcp binding"); } },
  ] },
  { title: "Split the network: VLANs", steps: [
    { id: "vlans", text: "Make two VLANs on the switch: select S1 and add VLAN 10 (Staff) and VLAN 20 (Guest).",
      why: "A VLAN is a separate network inside one switch. Guests and staff can share the hardware without sharing traffic.",
      hints: ["Select S1: its settings have a VLANs section.", "Add two: a number and a name each.", "VLAN 10 named Staff, VLAN 20 named Guest. (Command line: vlan 10, name Staff, exit, vlan 20, name Guest.)"],
      check: c => { const s = first(c.topo, "switch"); return !!s && Object.keys(c.topo.devices[s].vlans).filter(v => v !== "1").length >= 2; },
      act: c => { const s = first(c.topo, "switch"); for (const l of ["enable", "configure terminal", "vlan 10", "name Staff", "exit", "vlan 20", "name Guest", "end"]) c.type(s, l); } },
    { id: "move-pc", text: "Move PC3 into the Guest VLAN: on S1, set PC3's port to Mode access, Access VLAN 20. Watch its colour change.",
      why: "PC3 is now in a different broadcast domain (a different colour): it can't hear PC1 any more, even on the same switch.",
      hints: ["Select S1 and find PC3's port under Connected ports.", "Set that port to access mode in VLAN 20.", "S1: PC3's port → Mode access, Access VLAN 20. (Command line: interface fa0/4, switchport mode access, switchport access vlan 20.)"],
      check: c => { const seg = M.segments(c.topo), p = pcs(c.topo).find(id => !["PC1", "PC2"].includes(id)); return !!p && seg.of[`pc:${p}`] != null && seg.of[`pc:${p}`] !== seg.of["pc:PC1"]; },
      act: c => { const s = first(c.topo, "switch"), p = pcs(c.topo).find(id => !["PC1", "PC2"].includes(id)), port = c.topo.links.map(l => (l.a[0] === s && l.b[0] === p ? l.a[1] : l.b[0] === s && l.a[0] === p ? l.b[1] : null)).find(Boolean); for (const l of ["enable", "configure terminal", `interface ${port.toLowerCase()}`, "switchport mode access", "switchport access vlan 20", "end"]) c.type(s, l); } },
    { id: "cut-off", text: "Ping PC3 from PC1 and see the split for yourself.",
      why: "Different VLANs, no reply. To join them again you'd need a router between the VLANs: that's the next level, in Free build's Router between two VLANs.",
      hints: ["Use PC1's command line.", "Ping PC3's address (select PC3 to see it).", `On PC1: ping followed by PC3's address.`],
      check: c => { const p = pcs(c.topo).find(id => !["PC1", "PC2"].includes(id)); return !!p && c.pings.some(x => x.from === "PC1" && !x.ok && (x.to === p || x.to === c.topo.devices[p].ip)); },
      act: c => { const p = pcs(c.topo).find(id => !["PC1", "PC2"].includes(id)); c.type("PC1", `ping ${c.topo.devices[p].ip}`); } },
  ] },
];
export const STEPS = COURSE.flatMap((ch, ci) => ch.steps.map((s, si) => ({ ...s, chapter: ci, chapterTitle: ch.title, inChapter: si })));

// The next free port on a device for a new cable (PCs have one network card).
export function freePort(topo, id) {
  const d = topo.devices[id];
  return M.portsOf(d).find(p => !M.linkOf(topo, id, p)) || null;
}
