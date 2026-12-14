// Tests for the network builder's packet view and live tables (static/js/net/trace.js).
// Run with:  node --test tests/nettrace.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expand } from "../static/js/labs/netbuilder.js";
import { createCli } from "../static/js/labs/vlan.js";
import * as T from "../static/js/net/trace.js";
import * as M from "../static/js/net/model.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "network-builder");
const scenario = id => expand(lab.scenarios.find(s => s.id === id).network).topo;
const ipOf = (topo, id) => { const d = topo.devices[id]; return d.kind === "pc" ? d.ip : Object.values(d.ports).flatMap(p => p.subs || []).find(s => s && s.ip)?.ip; };
const linked = (topo, a, b) => topo.links.some(l => (l.a[0] === a && l.b[0] === b) || (l.b[0] === a && l.a[0] === b));

// Two offices joined by a router: PC1 - S1 - R1 - S2 - PC2.
function routed() {
  const topo = { devices: { PC1: M.makePc({ ip: "10.0.10.11", gw: "10.0.10.1" }), PC2: M.makePc({ ip: "10.0.20.12", gw: "10.0.20.1" }), S1: M.makeSwitch(), S2: M.makeSwitch(), R1: M.makeRouter() }, links: [] };
  topo.devices.R1.ports["G0/0"].subs.push({ ip: "10.0.10.1", mask: "255.255.255.0", tag: null });
  topo.devices.R1.ports["G0/1"].subs.push({ ip: "10.0.20.1", mask: "255.255.255.0", tag: null });
  M.connect(topo, "PC1", "S1"); M.connect(topo, "S1", "R1", undefined, "G0/0"); M.connect(topo, "R1", "S2", "G0/1"); M.connect(topo, "PC2", "S2");
  return topo;
}

test("every trace agrees with ping, moves only along cables, and ends where the ping ends", () => {
  const cases = lab.scenarios.map(s => [s.id, scenario(s.id)]).concat([["routed", routed()]]);
  let n = 0;
  for (const [name, topo] of cases) {
    const pcs = Object.keys(topo.devices).filter(id => topo.devices[id].kind === "pc");
    for (const from of pcs) for (const to of Object.keys(topo.devices)) {
      const ip = ipOf(topo, to); if (to === from || !ip) continue;
      const before = JSON.stringify(topo), t = T.trace(topo, from, ip), r = M.ping(topo, from, ip);
      assert.equal(JSON.stringify(topo), before, `${name} ${from}->${to}: the trace changed the network`);
      assert.equal(t.result, r.result, `${name} ${from}->${to}`); assert.equal(t.reason, r.reason);
      assert.ok(t.steps.length >= 1);
      let at = from;
      for (const st of t.steps) {
        assert.ok(topo.devices[st.at], `${name}: ${st.at}`);
        assert.equal(st.leg[0], at, `${name} ${from}->${to}: "${st.title}" starts at ${st.leg[0]}, not where the last step ended (${at})`);
        assert.equal(st.leg.at(-1), st.at);
        for (let i = 1; i < st.leg.length; i++) assert.ok(linked(topo, st.leg[i - 1], st.leg[i]), `${name}: ${st.leg[i - 1]}-${st.leg[i]} isn't cabled`);
        assert.ok(st.title && st.text && !/undefined|NaN/.test(st.title + st.text), `${name}: ${st.title} ${st.text}`);
        at = st.at;
      }
      const end = t.steps.at(-1);
      assert.equal(end.tone, r.result === "ok" ? "ok" : "no", `${name} ${from}->${to}`);
      n++;
    }
  }
  assert.ok(n >= 15, `only ${n} traces`);
});

test("a first ping floods the ARP broadcast, and the echo after it is forwarded, not flooded (switches learned from the reply)", () => {
  const topo = scenario("redundant"), t = T.trace(topo, "PC1", "192.168.1.20");
  const arp = t.steps.findIndex(s => s.kind === "arp" && s.frame?.dst === T.BROADCAST);
  assert.ok(arp >= 0);
  const echoSwitch = t.steps.filter((s, i) => i > arp && s.kind === "switch" && s.packet?.type === "ICMP echo request");
  assert.ok(echoSwitch.length >= 2);
  for (const s of echoSwitch) assert.match(s.text, /forwards out \S+ only/);
});

test("a port STP holds as an alternate is never in a flood", () => {
  const topo = scenario("redundant"), t = T.trace(topo, "PC2", "192.168.1.10");
  const s3 = t.steps.find(s => s.at === "S3" && s.frame?.dst === T.BROADCAST);
  assert.ok(s3); assert.doesNotMatch(s3.text, /Gi0\/2/);
});

test("once the ARP cache has the address, there is no ARP request", () => {
  const topo = scenario("starter"), cli = createCli(topo);
  cli.exec("PC1", "ping 192.168.1.20");
  const t = T.trace(topo, "PC1", "192.168.1.20");
  assert.ok(t.steps.some(s => /already knows/.test(s.title)));
  assert.ok(!t.steps.some(s => s.frame?.dst === T.BROADCAST));
});

test("a routed ping: to the gateway's MAC, a new frame from the router, TTL down by one", () => {
  const topo = routed(), t = T.trace(topo, "PC1", "10.0.20.12");
  assert.equal(t.result, "ok");
  assert.match(t.steps[0].text, /default gateway, 10\.0\.10\.1/);
  const route = t.steps.find(s => s.kind === "route");
  assert.equal(route.at, "R1"); assert.equal(route.packet.ttl, 127);
  const toGw = t.steps.find(s => s.kind === "switch" && s.at === "S1" && s.packet?.type === "ICMP echo request");
  assert.equal(toGw.frame.dst, T.routerMac("R1", "G0/0", null), "PC1 addresses the frame to its gateway, not to PC2");
  assert.equal(toGw.packet.dst, "10.0.20.12", "the packet keeps the far address");
  const end = t.steps.at(-1);
  assert.equal(end.frame.src, T.routerMac("R1", "G0/1", null)); assert.equal(end.packet.ttl, 127);
  topo.devices.PC2.gw = "";
  const broken = T.trace(topo, "PC1", "10.0.20.12");
  assert.equal(broken.steps.at(-1).kind, "drop"); assert.equal(broken.steps.at(-1).at, "PC2");
});

test("routing table: connected and local routes for cabled, addressed ports only", () => {
  const topo = routed();
  assert.deepEqual(T.routeRows(topo, "R1").map(r => `${r.code} ${r.net} ${r.iface}`), ["C 10.0.10.0/24 G0/0", "L 10.0.10.1/32 G0/0", "C 10.0.20.0/24 G0/1", "L 10.0.20.1/32 G0/1"]);
  topo.devices.R1.ports["G0/1"].shutdown = true;
  assert.equal(T.routeRows(topo, "R1").length, 2);
  topo.devices.R1.ports["G0/2"].subs.push({ ip: "10.0.30.1", mask: "255.255.255.0", tag: null });
  assert.equal(T.routeRows(topo, "R1").length, 2, "an uncabled port has no route");
});

test("the builder offers Step through and a Tables tab", () => {
  const src = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  assert.match(src, /data-trace=/); assert.match(src, /"tables"/); assert.match(src, /id="nb-trace"/);
});
