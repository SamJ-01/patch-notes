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
  { title: "Build your first network", intro: "A small office has two computers. Before they can share anything, they need a way to connect. Let's build that network first.", steps: [
    { id: "add-pc", text: "Add your first computer: select Add PC in the toolbar directly below this guide.",
      why: "This is PC1. It joins a network through its network interface card (NIC). The NIC is the hardware that sends and receives network traffic. Right now, PC1 is not connected to anything.",
      hints: ["Look at the toolbar directly below this guide.", "Find the button labelled Add PC.", "Select Add PC to add your first computer."],
      check: c => pcs(c.topo).length >= 1, act: c => c.add("pc") },
    { id: "add-switch", text: "The office needs a central place to connect its devices. Add a switch.",
      why: "A switch provides multiple network ports so devices on the same local network can connect to one another. It does not give them internet access by itself.",
      hints: ["Look beside the Add PC button.", "Choose the network device with several ports.", "Press Add switch."],
      check: c => !!first(c.topo, "switch"), act: c => c.add("switch") },
    { id: "cable-pc1", text: "Connect PC1 to the switch. Press Connect, then select PC1 and S1.",
      why: "The cable joins PC1's NIC to a physical switch port. The link is now part of the network. A device needs both a working connection and suitable network configuration to communicate.",
      hints: ["Press Connect to start making a cable.", "Select the two devices you want to join.", "Press Connect, then PC1, then S1."],
      check: c => pcOnSwitch(c.topo, "PC1"), act: c => c.connect("PC1", first(c.topo, "switch")) },
    { id: "add-pc2", text: "Add the second computer and connect it to the same switch.",
      why: "Now both computers have a physical connection to the same switch. The switch gives them a shared local network path. We still need to configure how the computers identify their network addresses before we can test an IP connection.",
      hints: ["Add another computer with Add PC.", "Use Connect and select PC2, then S1.", "Add PC, then Connect: PC2 to S1."],
      check: c => pcs(c.topo).filter(id => pcOnSwitch(c.topo, id)).length >= 2,
      act: c => { const id = pcs(c.topo).find(x => x !== "PC1" && !pcOnSwitch(c.topo, x)) || c.add("pc"); c.connect(id, first(c.topo, "switch")); } },
  ] },
  { title: "Give the computers addresses", intro: "The physical network is connected. Now each computer needs an IP configuration so we can test communication between them.", steps: [
    { id: "pc1-ip", text: "Give PC1 an IP address: 192.168.1.10 with subnet mask 255.255.255.0.",
      why: "An IP address identifies a device at the network layer. The subnet mask tells the computer which addresses are on its local network. Here, both computers will use the 192.168.1.0/24 network.",
      hints: ["Select PC1 in the diagram to open its settings.", "Find IP address and Subnet mask.", "Set IP to 192.168.1.10 and mask to 255.255.255.0."],
      check: c => ipOk(c.topo, "PC1"), act: c => Object.assign(c.topo.devices.PC1, { ip: "192.168.1.10", mask: "255.255.255.0" }) },
    { id: "pc2-ip", text: "Give PC2 a different address on the same network: 192.168.1.20 with mask 255.255.255.0.",
      why: "Each device needs its own address. The first three numbers match because both PCs are in the same /24 network; the final number distinguishes the individual host.",
      hints: ["Select PC2 in the diagram.", "Use the same subnet mask as PC1, but a different IP address.", "Set IP to 192.168.1.20 and mask to 255.255.255.0."],
      check: c => ipOk(c.topo, "PC2") && M.sameNet(c.topo.devices.PC1.ip, c.topo.devices.PC2.ip, c.topo.devices.PC1.mask),
      act: c => Object.assign(c.topo.devices.PC2, { ip: "192.168.1.20", mask: "255.255.255.0", dhcp: false }) },
    { id: "ipconfig", text: "Check PC1's configuration using the command line. Select PC1, open Command line and type ipconfig.",
      why: "ipconfig is a real Windows command. IT support uses it to check a computer's IP address, subnet mask, default gateway and other network settings.",
      hints: ["Select PC1 and open its Command line tab.", "Type a command that displays the IP configuration.", "Type ipconfig and press Enter."],
      check: c => c.ran.some(r => /^PC1:ipconfig/.test(r)), act: c => c.type("PC1", "ipconfig") },
    { id: "ping-pc2", text: "Test the connection: from PC1, ping 192.168.1.20.",
      why: "A successful reply shows that PC1 can reach PC2 over the local network. In this simulator, ping tests reachability using the configured topology and addresses. It does not simulate the underlying ARP exchange or individual Ethernet frames; the next step demonstrates MAC learning as a simplified teaching model.",
      hints: ["Select PC1 and open Command line.", "Use ping followed by PC2's IP address.", "Type ping 192.168.1.20 and press Enter."],
      check: c => pingOk(c, "PC1", "PC2"), act: c => c.type("PC1", "ping 192.168.1.20") },
    { id: "mac-learning", text: "Inspect what the switch learned: select S1, open its command line and type show mac-address-table.",
      why: "An Ethernet switch learns from the source MAC address of frames it receives. It records which MAC address arrived on which port, then uses that table to forward later known-unicast traffic towards the right port. This simulator records the two PCs' learned addresses after a successful local ping. It does not yet animate each frame or model the unknown-destination flooding process.",
      hints: ["Select the switch, not either PC.", "Open S1's Command line tab.", "Type show mac-address-table and press Enter."],
      check: c => c.ran.some(r => /^S1:show mac-address-table$/.test(r)) && M.macTable(c.topo, "S1").length >= 2,
      act: c => c.type("S1", "show mac-address-table") },
    { id: "arp-cache", text: "Now inspect PC1's ARP cache: select PC1, open Command line and type arp -a.",
      why: "The MAC table belongs to the switch: it maps MAC addresses to switch ports. The ARP cache belongs to the PC: it maps local IPv4 next-hop addresses to MAC addresses. When PC1 pinged PC2 on the same network, it needed to discover PC2's MAC address. The simulator records that mapping after a successful ping; it does not animate the ARP request and reply frames yet.",
      hints: ["Select PC1, not S1.", "Open PC1's Command line tab.", "Type arp -a and press Enter."],
      check: c => c.ran.some(r => /^PC1:arp -a$/.test(r)) && M.arpTable(c.topo, "PC1").some(x => x.ip === "192.168.1.20"),
      act: c => c.type("PC1", "arp -a") },
  ] },
  { title: "What if the address changes?", intro: "The computers can communicate while they are on the same IP network. Let's change one setting and see why that matters.", steps: [
    { id: "other-net", text: "Change PC2's address to 192.168.2.20, then ping it again from PC1.",
      why: "The third number changed. With a /24 mask, PC1 now sees PC2 as being on a different IP network. A switch does not route between IP networks, so this communication needs a router and a default gateway.",
      hints: ["Select PC2 and change only the third number in its IP address.", "Use 192.168.2.20, keep the mask 255.255.255.0, then ping it from PC1.", "PC2: 192.168.2.20. PC1: ping 192.168.2.20."],
      check: c => !M.sameNet(c.topo.devices.PC1?.ip, c.topo.devices.PC2?.ip, c.topo.devices.PC1?.mask) && c.pings.some(p => p.from === "PC1" && !p.ok && (p.to === "PC2" || p.to === c.topo.devices.PC2.ip)),
      act: c => { c.topo.devices.PC2.ip = "192.168.2.20"; c.type("PC1", "ping 192.168.2.20"); } },
    { id: "back", text: "Put PC2 back on 192.168.1.20 and confirm the ping works again.",
      why: "The two PCs are back on the same IP network, so the local connection works again. Next we'll add a router and discover how devices communicate beyond their own network.",
      hints: ["Select PC2 and restore its original address.", "Set it to 192.168.1.20, then ping from PC1.", "PC2: 192.168.1.20. PC1: ping 192.168.1.20."],
      check: c => pingOk(c, "PC1", "PC2"), act: c => { c.topo.devices.PC2.ip = "192.168.1.20"; c.type("PC1", "ping 192.168.1.20"); } },
  ] },
  { title: "Reach another network: the router and gateway", intro: "PC2 is back on the local network. Now the office adds a second room with its own network. A switch alone cannot carry traffic between the two IP networks, so let's build the route and watch which MAC address PC1 needs.", steps: [
    { id: "route-router", text: "Add R1 and connect it to S1.", why: "A router joins different IP networks. It has an interface in each network and forwards packets between them. First, connect its first interface to the network PC1 already uses.", hints: ["Add a router from the toolbar.", "Use Connect to join R1 and S1.", "Add router, then Connect R1 to S1."],
      check: c => !!first(c.topo, "router") && linked(c.topo, first(c.topo, "router"), first(c.topo, "switch")), act: c => { const r = c.add("router"); c.connect(r, first(c.topo, "switch")); } },
    { id: "route-switch2", text: "Add a second switch and connect it to R1. This will be the new network in the second room.", why: "The second switch gives the new room its own local connections. The router, not the switch, will move traffic between the two IP networks.", hints: ["Add another switch.", "Connect R1 to S2.", "Add switch, then Connect R1 to S2."],
      check: c => !!c.topo.devices.S2 && linked(c.topo, "R1", "S2"), act: c => { c.add("switch"); c.connect("R1", "S2"); } },
    { id: "route-pc3", text: "Add PC3 to the first room and connect it to S1.", why: "This gives the office another local workstation. We'll keep it here for the next DHCP and VLAN experiments while we add a separate PC in the second room.", hints: ["Add a third PC.", "Connect PC3 to S1.", "Add PC, then Connect PC3 to S1."],
      check: c => !!c.topo.devices.PC3 && linked(c.topo, "PC3", "S1"), act: c => { c.add("pc"); c.connect("PC3", "S1"); } },
    { id: "route-pc4", text: "Add PC4 in the second room and connect it to S2.", why: "PC4 is the remote computer. It will use a different IP network from PC1, even though both rooms belong to the same organisation.", hints: ["Add a fourth PC.", "Connect PC4 to S2.", "Add PC, then Connect PC4 to S2."],
      check: c => !!c.topo.devices.PC4 && linked(c.topo, "PC4", "S2"), act: c => { c.add("pc"); c.connect("PC4", "S2"); } },
    { id: "route-interfaces", text: "Give R1 an address in each network: G0/0 gets 192.168.1.1/24 and G0/1 gets 192.168.2.1/24. Bring both interfaces up.", why: "Each router interface needs an address in the network it connects to. These connected networks tell R1 where to forward packets for each room.", hints: ["Select R1 and open Command line.", "Configure each interface with its IP address and no shutdown.", "Use enable, configure terminal, interface g0/0, ip address 192.168.1.1 255.255.255.0, no shutdown; repeat for g0/1 with 192.168.2.1."],
      check: c => { const r = c.topo.devices.R1; return !!r?.ports["G0/0"].subs.some(x => x.ip === "192.168.1.1") && !!r?.ports["G0/1"].subs.some(x => x.ip === "192.168.2.1") && !r.ports["G0/0"].shutdown && !r.ports["G0/1"].shutdown; },
      act: c => { for (const [p, ip] of [["g0/0", "192.168.1.1"], ["g0/1", "192.168.2.1"]]) for (const line of ["enable", "configure terminal", "interface " + p, "ip address " + ip + " 255.255.255.0", "no shutdown", "end"]) c.type("R1", line); } },
    { id: "route-hosts", text: "Configure PC1 as 192.168.1.10/24 with gateway 192.168.1.1. Configure PC4 as 192.168.2.20/24 with gateway 192.168.2.1.", why: "The default gateway is the local router address a PC sends packets to when the destination is outside its own subnet. Each PC must use the router interface on its own network.", hints: ["Select PC1 and set its Default gateway.", "Select PC4 and set its IP, mask and Default gateway.", "PC1 gateway 192.168.1.1; PC4 IP 192.168.2.20, mask 255.255.255.0, gateway 192.168.2.1."],
      check: c => c.topo.devices.PC1?.gw === "192.168.1.1" && c.topo.devices.PC4?.ip === "192.168.2.20" && c.topo.devices.PC4?.gw === "192.168.2.1" && M.sameNet(c.topo.devices.PC1.ip, "192.168.1.1", c.topo.devices.PC1.mask) && !M.sameNet(c.topo.devices.PC1.ip, c.topo.devices.PC3.ip, c.topo.devices.PC1.mask),
      act: c => { Object.assign(c.topo.devices.PC1, { ip: "192.168.1.10", mask: "255.255.255.0", gw: "192.168.1.1" }); Object.assign(c.topo.devices.PC4, { ip: "192.168.2.20", mask: "255.255.255.0", gw: "192.168.2.1" }); } },
    { id: "route-ping", text: "From PC1, ping PC4 at 192.168.2.20.", why: "PC1 sees that 192.168.2.20 is not local, so it sends the packet to its default gateway. R1 forwards it out G0/1 into the second network. The switches carry frames within each local network; the router moves the IP packet between them.", hints: ["Select PC1 and open Command line.", "Ping PC4's IP address.", "ping 192.168.2.20"],
      check: c => pingOk(c, "PC1", "PC4"), act: c => c.type("PC1", "ping 192.168.2.20") },
    { id: "route-arp", text: "Run arp -a on PC1. Which address did it learn: PC4 or the gateway?", why: "PC1 cannot send an Ethernet frame directly to a remote host on another network. It sends the frame to the next hop, R1 at 192.168.1.1, so PC1's ARP cache contains the gateway's MAC address, not PC4's. R1 handles the next link separately.", hints: ["Select PC1 and open Command line.", "Type arp -a.", "The cache should show 192.168.1.1, not 192.168.2.20."],
      check: c => c.ran.filter(x => /^PC1:arp -a$/.test(x)).length >= 2 && M.arpTable(c.topo, "PC1").some(x => x.ip === "192.168.1.1") && !M.arpTable(c.topo, "PC1").some(x => x.ip === "192.168.2.20"),
      act: c => c.type("PC1", "arp -a") },
  ] },
  { title: "Addresses handed out: DHCP", intro: "R1 already connects the two rooms. As the office grows, configuring every computer by hand becomes slow and error-prone, so we will use that router to provide addresses automatically.", steps: [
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
      hints: ["Add, cable, then tick the DHCP box.", "Add PC, Connect PC3 to S1, then tick DHCP in its settings.", "Add PC → Connect: PC3 to S1 → tick Get an address automatically (DHCP)."],
      check: c => pcs(c.topo).some(id => id !== "PC2" && leased(c.topo, id) && pcOnSwitch(c.topo, id)),
      act: c => { const id = pcs(c.topo).find(x => !["PC1", "PC2"].includes(x)) || c.add("pc"); if (!pcOnSwitch(c.topo, id)) c.connect(id, first(c.topo, "switch")); c.dhcp(id, true); } },
    { id: "binding", text: "See who has which address: on R1's command line, type show ip dhcp binding.",
      why: "The router keeps a list of every lease: which address went to which network card. It's where you'd look to find a device on a big network.",
      hints: ["It's a show command on the router.", "You can run it from configuration mode too, by putting do in front.", "On R1: show ip dhcp binding"],
      check: c => c.ran.some(r => /:show ip dhcp binding$/.test(r)), act: c => { const r = first(c.topo, "router"); if (/\)#$/.test(c.prompt(r))) c.type(r, "end"); c.type(r, "show ip dhcp binding"); } },
  ] },
  { title: "Split the network: VLANs", intro: "The office now has staff and guests using the same switch. We can keep their traffic in separate logical networks without buying separate switches.", steps: [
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
      why: "Different VLANs are separate broadcast domains, so the PCs cannot communicate directly. To route between them, each VLAN needs a gateway on a router or Layer 3 switch. The dedicated VLAN labs return to that next; for now, the learning path continues with cable and data basics.",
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
