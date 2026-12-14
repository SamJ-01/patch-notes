// The network builder's live hints (nextStep), its DHCP goal, and loading saved DHCP settings safely (expand).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../static/js/net/model.js";
import { nextStep, GOALS, expand } from "../static/js/labs/netbuilder.js";
import { createCli } from "../static/js/labs/vlan.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "network-builder");
const scenario = id => expand(lab.scenarios.find(s => s.id === id).network).topo;

test("ping: the hint walks from an empty canvas to the ping, one concrete step at a time", () => {
  const topo = { devices: {}, links: [] };
  assert.match(nextStep(topo, [], "ping").text, /Add a switch: select Add switch in the toolbar above the network diagram/);
  topo.devices.S1 = M.makeSwitch();
  assert.match(nextStep(topo, [], "ping").text, /Add 2 more PCs/);
  topo.devices.PC1 = M.makePc(); topo.devices.PC2 = M.makePc();
  assert.match(nextStep(topo, [], "ping").text, /Cable PC1 to S1/);
  M.connect(topo, "PC1", "S1", "NIC", "Fa0/1"); M.connect(topo, "PC2", "S1", "NIC", "Fa0/2");
  assert.match(nextStep(topo, [], "ping").text, /Give PC1 an address/);
  topo.devices.PC1.ip = "192.168.1.10";
  assert.match(nextStep(topo, [], "ping").text, /Give PC2 an address: .* 192\.168\.1\.11/);
  topo.devices.PC2.ip = "10.0.0.5";
  assert.match(nextStep(topo, [], "ping").text, /different networks/);
  topo.devices.PC2.ip = "192.168.1.11";
  const n = nextStep(topo, [], "ping");
  assert.deepEqual(n.cmd, ["PC1", "ping 192.168.1.11"]);
});

test("split and trunk name the switch, port and VLAN to change", () => {
  const topo = scenario("starter");
  assert.match(nextStep(topo, [], "split").text, /two VLANs on S1/);
  topo.devices.S1.vlans[10] = "Staff"; topo.devices.S1.vlans[20] = "Guest";
  for (const p of ["Fa0/1", "Fa0/2"]) Object.assign(topo.devices.S1.ports[p], { mode: "access", access: 10 });
  const n = nextStep(topo, [], "split");
  assert.match(n.text, /set Fa0\/2 \(to PC2\) to Mode access, Access VLAN 20/);
  assert.match(n.cmd[1], /switchport access vlan 20/);
  const college = scenario("college");
  assert.match(nextStep(college, [], "trunk").text, /isn't a trunk yet\. Select S\d and set \S+ to Mode trunk/);
});

test("route: from the router preset the first hint is the trunk to the router", () => {
  const topo = scenario("router");
  const n = nextStep(topo, [], "route");
  assert.match(n.text, /port to the router .* a trunk/);
  assert.match(n.cmd[1], /switchport mode trunk/);
});

test("dhcp: the hint follows the learner through the pool to the renew, and the goal ticks only for a real lease", () => {
  const topo = scenario("dhcp"), cli = createCli(topo);
  assert.equal(GOALS.dhcp(topo), false, "169.254 addresses don't count");
  assert.match(nextStep(topo, [], "dhcp").text, /Make a DHCP pool on R1/);
  cli.exec("R1", "enable"); cli.exec("R1", "configure terminal"); cli.exec("R1", "ip dhcp pool LAN");
  assert.deepEqual(nextStep(topo, [], "dhcp").cmd, ["R1", "network 192.168.1.0 255.255.255.0"]);
  cli.exec("R1", "network 192.168.1.0 255.255.255.0");
  assert.deepEqual(nextStep(topo, [], "dhcp").cmd, ["R1", "default-router 192.168.1.1"]);
  cli.exec("R1", "default-router 192.168.1.1");
  assert.deepEqual(nextStep(topo, [], "dhcp").cmd, ["PC1", "ipconfig /renew"]);
  assert.ok(!cli.exec("PC1", "ipconfig /renew").error);
  assert.equal(topo.devices.PC1.ip, "192.168.1.2");
  assert.equal(GOALS.dhcp(topo), true);
});

test("every goal has a hint at the start, and the lab's goals match the rules", () => {
  assert.deepEqual(lab.goals.map(g => g.id).sort(), Object.keys(GOALS).sort());
  for (const sc of lab.scenarios) for (const g of lab.goals) assert.ok(nextStep(expand(sc.network).topo, [], g.id).text, `${sc.id} / ${g.id}`);
  for (const g of lab.goals) assert.ok(g.hint && g.why, g.id);
});

test("a saved network's DHCP settings are cleaned on load", () => {
  const { topo } = expand({ devices: {
    R1: { kind: "router", dhcp: { pools: { "LAN": { network: "192.168.1.0", mask: "255.255.255.0", gw: "192.168.1.1" }, "<script>": { network: "x" } }, excluded: [["192.168.1.1", "192.168.1.9"], "junk"], bindings: { "192.168.1.10": "PC1", "nope": "PC1", "192.168.1.11": "<b>" } } },
    PC1: { kind: "pc", ip: "192.168.1.10", dhcp: true, dns: "192.168.1.1", server: "192.168.1.1" }, PC2: { kind: "pc", dhcp: "yes" } }, links: [] });
  assert.deepEqual(Object.keys(topo.devices.R1.dhcp.pools), ["LAN"]);
  assert.deepEqual(topo.devices.R1.dhcp.excluded, [["192.168.1.1", "192.168.1.9"]]);
  assert.deepEqual(topo.devices.R1.dhcp.bindings, { "192.168.1.10": "PC1" });
  assert.equal(topo.devices.PC1.dhcp, true);
  assert.equal(topo.devices.PC2.dhcp, undefined, "only a real true turns DHCP on");
});

test("new devices never land on top of each other, even with the canvas full", async () => {
  const { freeSpotIn } = await import("../static/js/labs/netbuilder.js");
  const taken = [];
  for (let k = 0; k < 30; k++) taken.push(freeSpotIn(taken, ["pc", "pc", "switch", "router"][k % 4]));
  let min = Infinity;
  for (let a = 0; a < taken.length; a++) for (let b = a + 1; b < taken.length; b++) min = Math.min(min, Math.hypot(taken[a][0] - taken[b][0], taken[a][1] - taken[b][1]));
  assert.ok(min > 70, `closest pair ${min.toFixed(0)} px apart`);
  for (const [x, y] of taken) assert.ok(x >= 50 && x <= 850 && y >= 45 && y <= 555, `${x},${y} inside the canvas`);
  const near = freeSpotIn([[700, 280]], "pc", 700);
  assert.ok(Math.abs(near[0] - 700) < 80, "a switch's PCs go under it");
});

// 30 Nov: "Do the next step for me". Each hint's move, applied again and again, reaches its goal from an empty canvas
// and from whatever an earlier goal left behind, never repeating the same move with nothing changing.
import { createCli as _cli } from "../static/js/labs/vlan.js";
import { freePort as _free } from "../static/js/net/course.js";
import * as _M from "../static/js/net/model.js";
const _nb = await import("../static/js/labs/netbuilder.js");
function box() {
  const topo = { devices: {}, links: [] }, cli = _cli(topo), prefix = { pc: "PC", switch: "S", router: "R" };
  const ctx = {
    topo, add: k => { const id = _M.nextId(topo, prefix[k]); topo.devices[id] = k === "pc" ? _M.makePc() : k === "switch" ? _M.makeSwitch() : _M.makeRouter(); return id; },
    connect: (a, b) => _M.connect(topo, a, b, _free(topo, a), _free(topo, b)), type: (d, l) => cli.exec(d, l), prompt: d => cli.prompt(d),
    dhcp: (pc, on) => { topo.devices[pc].dhcp = on; if (on) _M.dhcpLease(topo, pc); },
  };
  return { topo, cli, ctx };
}
const reach = (b, goal) => {
  let last = "", same = 0;
  for (let k = 0; k < 40; k++) {
    if (_nb.GOALS[goal](b.topo, b.cli.pings)) return k;
    const n = _nb.nextStep(b.topo, b.cli.pings, goal);
    assert.ok(n.move, `${goal}: step ${k} has no move ("${n.text}")`);
    const key = JSON.stringify(n.move) + JSON.stringify(b.topo);
    same = key === last ? same + 1 : 0; last = key;
    assert.ok(same < 1, `${goal}: the same move changed nothing (${JSON.stringify(n.move)})`);
    _nb.applyMove(b.ctx, n.move);
  }
  assert.fail(`${goal}: not reached in 40 moves`);
};
test("every goal is reached from an empty canvas by its own next steps", () => {
  for (const g of ["ping", "split", "trunk", "route", "dhcp"]) { const b = box(); const n = reach(b, g); assert.ok(n > 0, g); }
});
test("all five goals in a row on one network, each picking up from what the last left", () => {
  const b = box();
  for (const g of ["ping", "split", "trunk", "route", "dhcp"]) reach(b, g);
});
test("applyMove types real IOS from whatever mode the console is in", () => {
  const b = box(); b.ctx.add("switch");
  b.ctx.type("S1", "enable"); b.ctx.type("S1", "configure terminal"); b.ctx.type("S1", "interface fa0/1");
  const typed = _nb.applyMove(b.ctx, { ios: ["S1", ["vlan 10", "name Staff", "exit"]] });
  assert.deepEqual(typed, ["S1: end", "S1: configure terminal", "S1: vlan 10", "S1: name Staff", "S1: exit", "S1: end"]);
  assert.equal(b.topo.devices.S1.vlans[10], "Staff");
  assert.match(b.cli.prompt("S1"), /#$/);
});
