// DHCP on the simulated Cisco router and Windows PCs (static/js/net/model.js dhcp*, static/js/labs/vlan.js), and the
// router keeping configuration it didn't set itself (the network builder's forms and saved networks).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../static/js/net/model.js";
import { createCli } from "../static/js/labs/vlan.js";

// Router on a stick: S1 Fa0/1-2 in VLAN 10 and 20, Gi0/1 trunk to R1 G0/0 with .10 and .20 subinterfaces.
function office({ dhcpPcs = true } = {}) {
  const topo = { devices: { S1: M.makeSwitch(), R1: M.makeRouter(), PC1: M.makePc({ dhcp: dhcpPcs }), PC2: M.makePc({ dhcp: dhcpPcs }), PC3: M.makePc({ dhcp: dhcpPcs }) }, links: [] };
  Object.assign(topo.devices.S1.vlans, { 10: "Staff", 20: "Guest" });
  Object.assign(topo.devices.S1.ports["Fa0/1"], { mode: "access", access: 10 });
  Object.assign(topo.devices.S1.ports["Fa0/2"], { mode: "access", access: 10 });
  Object.assign(topo.devices.S1.ports["Fa0/3"], { mode: "access", access: 20 });
  Object.assign(topo.devices.S1.ports["Gi0/1"], { mode: "trunk" });
  topo.devices.R1.ports["G0/0"].subs = [{ tag: 10, ip: "192.168.10.1", mask: "255.255.255.0" }, { tag: 20, ip: "192.168.20.1", mask: "255.255.255.0" }];
  M.connect(topo, "S1", "PC1", "Fa0/1", "NIC"); M.connect(topo, "S1", "PC2", "Fa0/2", "NIC"); M.connect(topo, "S1", "PC3", "Fa0/3", "NIC"); M.connect(topo, "S1", "R1", "Gi0/1", "G0/0");
  return topo;
}
const typeAll = (cli, dev, lines) => lines.map(l => { const r = cli.exec(dev, l); assert.ok(!r.error, `${dev}> ${l}: ${r.out}`); return r; });
const POOL = ["enable", "configure terminal", "ip dhcp excluded-address 192.168.10.1 192.168.10.9", "ip dhcp pool STAFF", "network 192.168.10.0 255.255.255.0", "default-router 192.168.10.1", "dns-server 192.168.10.1", "end"];

test("a router's pool hands each PC in its VLAN the next free address, skipping the excluded range", () => {
  const topo = office(), cli = createCli(topo);
  typeAll(cli, "R1", POOL);
  const a = cli.exec("PC1", "ipconfig /renew"), b = cli.exec("PC2", "ipconfig /renew");
  assert.ok(!a.error && !b.error, a.out + b.out);
  assert.equal(topo.devices.PC1.ip, "192.168.10.10");
  assert.equal(topo.devices.PC2.ip, "192.168.10.11");
  assert.deepEqual([topo.devices.PC1.mask, topo.devices.PC1.gw, topo.devices.PC1.dns], ["255.255.255.0", "192.168.10.1", "192.168.10.1"]);
  assert.match(a.out, /IPv4 Address\. \. \. \. \. \. \. \. \. \. \. : 192\.168\.10\.10\n   Subnet Mask/);
  assert.equal(M.ping(topo, "PC1", "192.168.10.11").result, "ok", "the two DHCP PCs reach each other");
  assert.equal(cli.exec("PC1", "ipconfig /renew").out.includes("192.168.10.10"), true, "renewing keeps the same lease");
});

test("a PC in a VLAN with no pool times out and gives itself a link-local (APIPA) address", () => {
  const topo = office(), cli = createCli(topo);
  typeAll(cli, "R1", POOL);
  const r = cli.exec("PC3", "ipconfig /renew");
  assert.equal(r.error, true);
  assert.match(r.out, /An error occurred while renewing interface Ethernet : unable to contact your DHCP server\. Request has timed out\./);
  assert.match(topo.devices.PC3.ip, /^169\.254\.\d+\.\d+$/);
  assert.equal(topo.devices.PC3.mask, "255.255.0.0");
  assert.match(cli.exec("PC3", "ipconfig").out, /Autoconfiguration IPv4 Address\. \. : 169\.254\./);
  typeAll(cli, "R1", ["conf t", "ip dhcp pool GUEST", "network 192.168.20.0 /24", "default-router 192.168.20.1", "end"]);
  assert.ok(!cli.exec("PC3", "ipconfig /renew").error);
  assert.equal(topo.devices.PC3.ip, "192.168.20.2", "the /24 form works and .1 (the router) is skipped");
});

test("show ip dhcp binding, show ip dhcp pool and the running-config agree with what was handed out", () => {
  const topo = office(), cli = createCli(topo);
  typeAll(cli, "R1", POOL);
  cli.exec("PC1", "ipconfig /renew");
  const bind = cli.exec("R1", "show ip dhcp binding").out.split("\n");
  assert.equal(bind[0], "Bindings from all pools not associated with VRF:");
  assert.match(bind.at(-1), /^192\.168\.10\.10\s+010050\.56/);
  assert.match(bind.at(-1), /Automatic  Active     GigabitEthernet0\/0\.10$/);
  const pool = cli.exec("R1", "show ip dhcp pool").out;
  assert.match(pool, /Pool STAFF :/);
  assert.match(pool, /Total addresses\s+: 254/);
  assert.match(pool, /Leased addresses\s+: 1/);
  const run = cli.exec("R1", "show running-config").out;
  for (const line of ["ip dhcp excluded-address 192.168.10.1 192.168.10.9", "ip dhcp pool STAFF", " network 192.168.10.0 255.255.255.0", " default-router 192.168.10.1", " dns-server 192.168.10.1"])
    assert.ok(run.split("\n").includes(line), line);
  assert.ok(run.indexOf("ip dhcp pool") < run.indexOf("interface GigabitEthernet0/0"), "DHCP comes before the interfaces, as in IOS");
});

test("mistakes get IOS's own answers, and the prompt shows the pool mode", () => {
  const topo = office(), cli = createCli(topo);
  typeAll(cli, "R1", ["en", "conf t", "ip dhcp pool STAFF"]);
  assert.equal(cli.prompt("R1"), "R1(dhcp-config)#");
  assert.equal(cli.exec("R1", "network 192.168.10.5 255.255.255.0").out, "% 192.168.10.5/24 is an invalid network.");
  assert.match(cli.exec("R1", "default-router banana").out, /Invalid input/);
  typeAll(cli, "R1", ["exit"]);
  assert.equal(cli.prompt("R1"), "R1(config)#");
  assert.match(cli.exec("R1", "ip dhcp excluded-address 192.168.10.9 192.168.10.1").out, /Low address/);
  assert.equal(cli.exec("R1", "no ip dhcp pool NOPE").out, "%Pool NOPE not found");
  assert.ok(!cli.exec("R1", "ip dh po STAFF").error, "IOS abbreviations work");
  assert.equal(cli.prompt("R1"), "R1(dhcp-config)#");
  assert.ok(!cli.exec("R1", "interface g0/0").error, "a global command from pool mode moves to that mode, as IOS does");
  assert.equal(cli.prompt("R1"), "R1(config-if)#");
});

test("a PC with a fixed address refuses to renew; release and /all behave like Windows", () => {
  const topo = office({ dhcpPcs: false }), cli = createCli(topo);
  assert.match(cli.exec("PC1", "ipconfig /renew").out, /The operation failed as no adapter is in the state permissible for\nthis operation\./);
  const t2 = office(), c2 = createCli(t2);
  typeAll(c2, "R1", POOL); c2.exec("PC1", "ipconfig /renew");
  const all = c2.exec("PC1", "ipconfig /all").out;
  for (const re of [/Host Name . . . . . . . . . . . . : PC1/, /DHCP Enabled. . . . . . . . . . . : Yes/, /IPv4 Address. . . . . . . . . . . : 192\.168\.10\.10\(Preferred\)/, /DHCP Server . . . . . . . . . . . : 192\.168\.10\.1/, /DNS Servers . . . . . . . . . . . : 192\.168\.10\.1/, /Physical Address. . . . . . . . . : 00-50-56-[0-9A-F]{2}-[0-9A-F]{2}-[0-9A-F]{2}/])
    assert.match(all, re);
  c2.exec("PC1", "ipconfig /release");
  assert.equal(t2.devices.PC1.ip, "");
  assert.equal(Object.keys(t2.devices.R1.dhcp.bindings).length, 0, "the lease goes back to the pool");
});

test("a router keeps the addresses it was given outside the command line", () => {
  const topo = office(), cli = createCli(topo);
  const run = cli.exec("R1", "en") && cli.exec("R1", "show running-config").out;
  assert.ok(run.includes("interface GigabitEthernet0/0.10") && run.includes(" encapsulation dot1Q 10") && run.includes(" ip address 192.168.10.1 255.255.255.0"), run);
  typeAll(cli, "R1", ["conf t", "int g0/0.30", "encapsulation dot1q 30", "ip address 192.168.30.1 255.255.255.0", "end"]);
  const subs = topo.devices.R1.ports["G0/0"].subs.map(s => s.tag).sort((a, b) => a - b);
  assert.deepEqual(subs, [10, 20, 30], "adding a subinterface doesn't wipe the ones already there");
  topo.devices.R1.ports["G0/0"].subs.push({ tag: 40, ip: "192.168.40.1", mask: "255.255.255.0" });
  cli.refresh("R1");
  assert.ok(cli.exec("R1", "show running-config").out.includes("interface GigabitEthernet0/0.40"), "refresh picks up a change made in the form");
});

test("show running-config on a router works in a network with no access lists", () => {
  const topo = office(); delete topo.acls;
  const cli = createCli(topo);
  cli.exec("R1", "enable");
  assert.ok(!cli.exec("R1", "show running-config").error);
});
