import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../static/js/net/model.js";
import * as V from "../static/js/net/view.js";
import { createCli } from "../static/js/labs/vlan.js";

function twoPcs() {
  const topo = { devices: {}, links: [] };
  topo.devices.PC1 = M.makePc({ ip: "192.168.1.10", mask: "255.255.255.0" });
  topo.devices.PC2 = M.makePc({ ip: "192.168.1.20", mask: "255.255.255.0" });
  topo.devices.S1 = M.makeSwitch();
  M.connect(topo, "PC1", "S1", "NIC", "Fa0/1");
  M.connect(topo, "PC2", "S1", "NIC", "Fa0/2");
  return topo;
}

test("MAC addresses shown by ipconfig /all are stable, six octets and locally administered", () => {
  const a = M.macOf("PC1");
  assert.match(a, /^02-[0-9A-F]{2}(?:-[0-9A-F]{2}){4}$/);
  assert.equal(a, M.macOf("PC1"));
  assert.notEqual(a, M.macOf("PC2"));
});

test("a successful local ping teaches the switch both source MAC addresses", () => {
  const topo = twoPcs(), cli = createCli(topo);
  assert.deepEqual(M.macTable(topo, "S1"), []);
  const result = cli.exec("PC1", "ping 192.168.1.20");
  assert.equal(result.ping.result, "ok");
  assert.deepEqual(M.macTable(topo, "S1"), [
    { vlan: 1, mac: M.macOf("PC1"), port: "Fa0/1", type: "DYNAMIC" },
    { vlan: 1, mac: M.macOf("PC2"), port: "Fa0/2", type: "DYNAMIC" },
  ].sort((a, b) => a.mac.localeCompare(b.mac)));
  const macLine = cli.exec("PC1", "ipconfig /all").out;
  assert.match(macLine, new RegExp(M.macOf("PC1").replaceAll("-", "-")));
  const show = cli.exec("S1", "show mac-address-table");
  assert.match(show.out, /Mac Address Table/);
  assert.match(show.out, /Fa0\/1/);
  assert.match(show.out, /Fa0\/2/);
});

test("failed or cross-VLAN reachability does not invent learned entries", () => {
  const topo = twoPcs(), cli = createCli(topo);
  topo.devices.S1.vlans[20] = "Guest";
  Object.assign(topo.devices.S1.ports["Fa0/2"], { mode: "access", access: 20 });
  cli.exec("PC1", "ping 192.168.1.20");
  assert.deepEqual(M.macTable(topo, "S1"), []);
});

test("MAC learning follows the switch ports along a two-switch path", () => {
  const topo = twoPcs();
  topo.devices.S2 = M.makeSwitch();
  M.connect(topo, "S1", "S2", "Fa0/24", "Fa0/24");
  // Keep PC2 on S2 instead of S1.
  topo.links = topo.links.filter(l => !(l.a[0] === "PC2" || l.b[0] === "PC2"));
  M.connect(topo, "PC2", "S2", "NIC", "Fa0/2");
  const cli = createCli(topo);
  assert.equal(cli.exec("PC1", "ping 192.168.1.20").ping.result, "ok");
  for (const sw of ["S1", "S2"]) {
    const entries = M.macTable(topo, sw);
    assert.equal(entries.find(x => x.mac === M.macOf("PC1"))?.port, sw === "S1" ? "Fa0/1" : "Fa0/24");
    assert.equal(entries.find(x => x.mac === M.macOf("PC2"))?.port, sw === "S1" ? "Fa0/24" : "Fa0/2");
  }
});
test("first local exchange floods an unknown destination; the next exchange is known unicast", () => {
  const topo = twoPcs(), cli = createCli(topo);
  const first = cli.exec("PC1", "ping 192.168.1.20");
  assert.equal(first.ping.result, "ok");
  assert.match(first.out, /destination unknown; flood out Fa0\/2 \(not Fa0\/1\)/);
  const second = cli.exec("PC1", "ping 192.168.1.20");
  assert.equal(second.ping.result, "ok");
  assert.match(second.out, /destination known; forward from Fa0\/1 to Fa0\/2/);
});

test("a two-switch path traces destination lookup on both switches", () => {
  const topo = twoPcs();
  topo.devices.S2 = M.makeSwitch();
  M.connect(topo, "S1", "S2", "Fa0/24", "Fa0/24");
  topo.links = topo.links.filter(l => !(l.a[0] === "PC2" || l.b[0] === "PC2"));
  M.connect(topo, "PC2", "S2", "NIC", "Fa0/2");
  const cli = createCli(topo);
  const first = cli.exec("PC1", "ping 192.168.1.20");
  assert.match(first.out, /S1 VLAN 1: destination unknown/);
  assert.match(first.out, /S2 VLAN 1: destination unknown/);
  const next = cli.exec("PC1", "ping 192.168.1.20");
  assert.match(next.out, /S1 VLAN 1: destination known/);
  assert.match(next.out, /S2 VLAN 1: destination known/);
});

test("a local ping resolves the destination host into the PC's ARP cache", () => {
  const topo = twoPcs(), cli = createCli(topo);
  const ping = cli.exec("PC1", "ping 192.168.1.20");
  assert.match(ping.out, /ARP resolved\. Local destination 192\.168\.1\.20/);
  const arp = cli.exec("PC1", "arp -a");
  assert.match(arp.out, /192\.168\.1\.20/);
  assert.match(arp.out, new RegExp(M.macOf("PC2")));
  cli.exec("PC1", "arp -d *");
  assert.deepEqual(M.arpTable(topo, "PC1"), []);
});

test("a remote ping resolves the gateway MAC, not the remote PC MAC", () => {
  const topo = { devices: {}, links: [] };
  topo.devices.PC1 = M.makePc({ ip: "192.168.1.10", mask: "255.255.255.0", gw: "192.168.1.1" });
  topo.devices.PC2 = M.makePc({ ip: "192.168.2.20", mask: "255.255.255.0", gw: "192.168.2.1" });
  topo.devices.S1 = M.makeSwitch(); topo.devices.S2 = M.makeSwitch(); topo.devices.R1 = M.makeRouter();
  topo.devices.R1.ports["G0/0"].subs.push({ tag: null, ip: "192.168.1.1", mask: "255.255.255.0" });
  topo.devices.R1.ports["G0/1"].subs.push({ tag: null, ip: "192.168.2.1", mask: "255.255.255.0" });
  M.connect(topo, "PC1", "S1", "NIC", "Fa0/1");
  M.connect(topo, "S1", "R1", "Fa0/24", "G0/0");
  M.connect(topo, "R1", "S2", "G0/1", "Fa0/24");
  M.connect(topo, "S2", "PC2", "Fa0/1", "NIC");
  const cli = createCli(topo);
  const ping = cli.exec("PC1", "ping 192.168.2.20");
  assert.equal(ping.ping.result, "ok");
  assert.match(ping.out, /Remote destination 192\.168\.2\.20; resolve the default gateway 192\.168\.1\.1/);
  const entries = M.arpTable(topo, "PC1");
  assert.deepEqual(entries.map(x => x.ip), ["192.168.1.1"]);
  assert.equal(entries[0].mac, M.macOf("R1:G0/0:native"));
  assert.notEqual(entries[0].mac, M.macOf("PC2"));
  assert.doesNotMatch(cli.exec("PC1", "arp -a").out, /192\.168\.2\.20/);
});

test("switch CLI show spanning-tree reports the root and alternate blocking port", () => {
  const topo = { devices: {}, links: [] };
  for (const id of ["S1", "S2", "S3"]) topo.devices[id] = M.makeSwitch();
  M.connect(topo, "S1", "S2", "Gi0/1", "Gi0/1");
  M.connect(topo, "S1", "S3", "Gi0/2", "Gi0/1");
  M.connect(topo, "S2", "S3", "Gi0/2", "Gi0/2");
  const cli = createCli(topo);
  const root = cli.exec("S1", "show spanning-tree");
  assert.match(root.out, /Root bridge: S1/);
  assert.match(root.out, /Gi0\/1\s+designated\s+forwarding/);
  const blocked = cli.exec("S3", "show spanning-tree");
  assert.match(blocked.out, /Gi0\/2\s+alternate\s+blocking/);
  assert.match(blocked.out, /No BPDUs, timers/);
  topo.devices.S1.ports["Gi0/2"].shutdown = true;
  const after = cli.exec("S3", "show spanning-tree");
  assert.match(after.out, /Gi0\/2\s+root\s+forwarding/);
});

test("BPDU Guard err-disables a protected edge port when a switch is connected", () => {
  const topo = { devices: {}, links: [] };
  topo.devices.PC1 = M.makePc({ ip: "192.168.1.10", mask: "255.255.255.0" });
  topo.devices.PC2 = M.makePc({ ip: "192.168.1.20", mask: "255.255.255.0" });
  topo.devices.S1 = M.makeSwitch();
  topo.devices.S2 = M.makeSwitch();
  M.connect(topo, "PC1", "S1", "NIC", "Fa0/2");
  M.connect(topo, "PC2", "S2", "NIC", "Fa0/1");
  M.connect(topo, "S1", "S2", "Gi0/1", "Gi0/1");
  const cli = createCli(topo);
  for (const line of ["enable", "conf t", "int fa0/1", "spanning-tree portfast", "spanning-tree bpduguard enable", "end"]) cli.exec("S1", line);
  assert.equal(M.bpduGuardState(topo, "S1", "Fa0/1"), null, "an empty edge port remains available");
  M.connect(topo, "S1", "S2", "Fa0/1", "Gi0/2");
  assert.equal(M.bpduGuardState(topo, "S1", "Fa0/1").state, "err-disabled");
  assert.match(cli.exec("S1", "show interfaces status").out, /Fa0\/1\s+\s+err-disabled/);
  const svg = V.svg(topo, { layout: { S1: [150, 100], S2: [450, 100] }, width: 600, height: 300 });
  assert.match(svg, /BPDU GUARD · ERR-DISABLED/);
  assert.match(svg, /nv-wire bpdu-blocked/);
  assert.equal(M.spanningTree(topo).links, 1, "the guarded redundant switch link is excluded from the active tree");
  assert.equal(M.ping(topo, "PC1", "192.168.1.20").result, "ok", "the original uplink keeps the PCs connected");
  assert.match(cli.exec("S1", "show running-config").out, /spanning-tree portfast\n spanning-tree bpduguard enable/);
  cli.exec("S1", "conf t"); cli.exec("S1", "int fa0/1"); cli.exec("S1", "no spanning-tree bpduguard enable");
  assert.equal(M.bpduGuardState(topo, "S1", "Fa0/1"), null);
  assert.equal(M.spanningTree(topo).links, 2, "disabling the guard restores the redundant switch link");
  assert.equal(M.ping(topo, "PC1", "192.168.1.20").result, "ok");
});
