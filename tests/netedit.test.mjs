// Tests for the network builder's editing comforts (14 Dec): copy, paste and duplicate (netbuilder.js copyDevices /
// pasteDevices / nextFreeIp), and the port lists offered when cabling (freePorts, model.js freePort).
// Run with:  node --test tests/netedit.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expand, copyDevices, pasteDevices, nextFreeIp, freePorts, KEYS, LIMIT, W, H } from "../static/js/labs/netbuilder.js";
import * as M from "../static/js/net/model.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "network-builder");
const scenario = id => expand(lab.scenarios.find(s => s.id === id).network);
const allIps = topo => Object.values(topo.devices).flatMap(d => d.kind === "pc" ? [d.ip] : d.kind === "router" ? Object.values(d.ports).flatMap(p => p.subs.map(s => s.ip)) : []).filter(Boolean);

test("copying a switch with its PCs brings the cables between them, and none to devices left behind", () => {
  const { topo, layout } = scenario("router");
  const clip = copyDevices(topo, layout, ["S1", "PC1", "PC2"]);
  assert.deepEqual(Object.keys(clip.devices).sort(), ["PC1", "PC2", "S1"]);
  assert.ok(clip.links.length >= 2, "both PC cables come");
  for (const l of clip.links) assert.ok(clip.devices[l.a[0]] && clip.devices[l.b[0]], "no cable to R1");
  clip.devices.PC1.ip = "changed";
  assert.notEqual(topo.devices.PC1.ip, "changed", "the copy is a copy");
});

test("pasting makes new devices with new names, the same cables, and moves them clear of the originals", () => {
  const { topo, layout } = scenario("router");
  const before = topo.links.length, clip = copyDevices(topo, layout, ["S1", "PC1", "PC2"]);
  const r = pasteDevices(topo, layout, clip, 40);
  assert.equal(r.made.length, 3);
  for (const id of r.made) assert.ok(!clip.devices[id], `${id} is a new name`);
  assert.equal(topo.links.length, before + clip.links.length);
  for (const l of topo.links.slice(before)) assert.ok(r.made.includes(l.a[0]) && r.made.includes(l.b[0]));
  for (const [old, nid] of Object.entries(r.map)) {
    assert.notDeepEqual(layout[nid], layout[old]);
    assert.ok(layout[nid][0] >= 50 && layout[nid][0] <= W - 50 && layout[nid][1] >= 45 && layout[nid][1] <= H - 45);
  }
});

test("pasted PCs never share an address: fixed ones take the next free host, DHCP ones ask again", () => {
  const { topo, layout } = scenario("router");
  pasteDevices(topo, layout, copyDevices(topo, layout, ["PC1", "PC2"]));
  pasteDevices(topo, layout, copyDevices(topo, layout, ["PC1", "PC2"]));
  const ips = allIps(topo);
  assert.equal(new Set(ips).size, ips.length, `no duplicates in ${ips.join(", ")}`);
  for (const d of Object.values(topo.devices)) if (d.kind === "pc" && d.ip) assert.ok(M.hostOk(d.ip, d.mask), d.ip);
  const dh = scenario("dhcp");
  dh.topo.devices.PC1.dhcp = true; dh.topo.devices.PC1.ip = "192.0.2.20"; dh.topo.devices.PC1.server = "192.0.2.1";
  const r = pasteDevices(dh.topo, dh.layout, copyDevices(dh.topo, dh.layout, ["PC1"]));
  const pc = dh.topo.devices[r.made[0]];
  assert.equal(pc.dhcp, true); assert.equal(pc.ip, ""); assert.equal(pc.server, "");
});

test("a pasted router keeps its settings but not its addresses or leases", () => {
  const { topo, layout } = scenario("dhcp");
  const r = pasteDevices(topo, layout, copyDevices(topo, layout, ["R1"]));
  const nr = topo.devices[r.made[0]];
  assert.equal(r.made[0], "R2");
  for (const p of Object.values(nr.ports)) for (const s of p.subs) assert.equal(s.ip, "");
  if (nr.dhcp) { assert.deepEqual(nr.dhcp.bindings, {}); assert.deepEqual(Object.keys(nr.dhcp.pools), Object.keys(topo.devices.R1.dhcp.pools)); }
  const ips = allIps(topo); assert.equal(new Set(ips).size, ips.length);
});

test("pasting stops at the lab's limits and changes nothing when it would go over", () => {
  const { topo, layout } = scenario("college");
  const ids = Object.keys(topo.devices), clip = copyDevices(topo, layout, ids);
  let r;
  while (!(r = pasteDevices(topo, layout, clip)).error) assert.ok(Object.keys(topo.devices).length <= LIMIT.devices);
  const n = Object.keys(topo.devices).length, l = topo.links.length;
  assert.match(r.error, /limit/);
  assert.equal(pasteDevices(topo, layout, clip).error, r.error);
  assert.equal(Object.keys(topo.devices).length, n); assert.equal(topo.links.length, l);
  assert.deepEqual(pasteDevices(topo, layout, { devices: {}, layout: {}, links: [] }), { made: [], map: {} });
});

test("nextFreeIp walks the subnet, skips used and reserved addresses, and gives up when it's full", () => {
  assert.equal(nextFreeIp("192.0.2.10", "255.255.255.0", new Set(["192.0.2.10", "192.0.2.11"])), "192.0.2.12");
  assert.equal(nextFreeIp("192.0.2.254", "255.255.255.0", new Set(["192.0.2.254"])), "192.0.2.1", "wraps past the broadcast and network addresses");
  assert.equal(nextFreeIp("192.0.2.1", "255.255.255.252", new Set(["192.0.2.1", "192.0.2.2"])), null);
  assert.equal(nextFreeIp("not an ip", "255.255.255.0", new Set()), null);
});

test("cabling: freePorts lists only empty ports, and a chosen port is used (or refused when taken)", () => {
  const { topo } = scenario("college");
  const free = freePorts(topo, "S1");
  for (const p of free) assert.equal(M.linkOf(topo, "S1", p), null);
  assert.ok(!free.some(p => M.linkOf(topo, "S1", p)));
  assert.deepEqual(freePorts(topo, "PC1"), []);
  topo.devices.S9 = M.makeSwitch();
  const want = freePorts(topo, "S9").at(-3);
  const r = M.connect(topo, "S9", "S1", want, free[0]);
  assert.deepEqual([r.link.a, r.link.b], [["S9", want], ["S1", free[0]]]);
  assert.match(M.connect(topo, "S9", "S1", want).error, /no free port called/);
  assert.equal(M.freePort(topo, "S9", "S1"), freePorts(topo, "S9").find(p => p.startsWith("Gi")), "switch to switch prefers Gi");
});

test("the new shortcuts are the usual ones and stay clear of the site's own keys", () => {
  assert.deepEqual([KEYS.copy, KEYS.paste, KEYS.dup, KEYS.all], ["Ctrl+C", "Ctrl+V", "Ctrl+D", "Ctrl+A"]);
  for (const v of Object.values(KEYS)) assert.doesNotMatch(v, /^[0-9/?]$/);
});
