// "Man in the middle" (static/js/labs/mitm.js): ARP spoofing rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOSTS, start, poisoned, spoof, flush, browse, arpA, spotNote, judge } from "../static/js/labs/mitm.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "man-in-the-middle");
const { pc, gw, att } = HOSTS;

test("a clean network goes straight to the gateway and back", () => {
  const r = browse(start());
  assert.deepEqual(r.out, ["pc", "sw", "gw", "net"]);
  assert.deepEqual(r.back, ["net", "gw", "sw", "pc"]);
  assert.deepEqual([r.delivered, r.seen], [true, false]);
});

test("forged replies rewrite both caches, and traffic bends through the attacker both ways", () => {
  const s = spoof(start()).state;
  assert.equal(s.pcArp[gw.ip], att.mac);
  assert.equal(s.gwArp[pc.ip], att.mac);
  assert.ok(poisoned(s));
  const r = browse(s);
  assert.deepEqual(r.out, ["pc", "sw", "att", "sw", "gw", "net"]);
  assert.deepEqual(r.back, ["net", "gw", "sw", "att", "sw", "pc"]);
  assert.deepEqual([r.delivered, r.seen], [true, true], "forwarding on: the victim notices nothing");
});

test("without forwarding the victim loses the internet", () => {
  const r = browse({ ...spoof(start()).state, forward: false });
  assert.deepEqual(r.out, ["pc", "sw", "att"]);
  assert.deepEqual([r.reached, r.delivered, r.seen], [false, false, true]);
});

test("Dynamic ARP Inspection drops forged replies but doesn't undo an earlier poisoning; clearing the caches does", () => {
  const on = { ...start(), dai: true };
  assert.deepEqual(spoof(on), { state: on, dropped: true });
  const old = { ...spoof(start()).state, dai: true };
  assert.ok(browse(old).seen, "already poisoned entries stay until they're refreshed");
  const clean = flush(old);
  assert.deepEqual([browse(clean).seen, browse(clean).delivered], [false, true]);
  assert.equal(spoof(clean).dropped, true);
});

test("arp -a looks like Windows 10's and gives the attack away on the gateway's line", () => {
  const a = arpA(spoof(start()).state);
  assert.equal(a.head, "Interface: 192.168.1.20 --- 0xb\n  Internet Address      Physical Address      Type");
  assert.deepEqual(a.rows.map(r => r.ip), ["192.168.1.1", "192.168.1.66", "192.168.1.255", "224.0.0.22"], "sorted by address");
  assert.equal(a.rows[0].line, "  192.168.1.1           a4-bb-6d-90-11-66     dynamic");
  assert.equal(a.rows[0].line.indexOf("a4"), a.head.split("\n")[1].indexOf("Physical"), "columns line up under the headings");
  assert.equal(a.rows.filter(r => r.line.includes(att.mac)).length, 2, "one MAC, two IPs");
  const s = spoof(start()).state;
  assert.equal(spotNote(s, gw.ip).right, true);
  for (const r of a.rows.slice(1)) assert.equal(spotNote(s, r.ip).right, false, r.ip);
  assert.equal(spotNote(start(), gw.ip).right, false, "nothing to spot on a clean network");
  for (const r of a.rows.slice(1)) assert.ok(!/192\.168\.1\.1,/.test(spotNote(s, r.ip).text), "wrong-pick notes don't name the answer");
});

test("objectives are met only by their own move", () => {
  assert.deepEqual(Object.values(judge([])), [false, false, false, false, false]);
  let s = start(); const h = [];
  const go = () => h.push({ type: "browse", ...browse(s), poisoned: poisoned(s), forward: s.forward, dai: s.dai });
  go(); assert.equal(judge(h).normal, true);
  s = spoof(s).state; h.push({ type: "spoof", dropped: false }); go(); assert.equal(judge(h).poison, true);
  h.push({ type: "spot", right: spotNote(s, gw.ip).right }); assert.equal(judge(h).spot, true);
  s = { ...s, forward: false }; go(); assert.equal(judge(h).outage, true);
  s = { ...s, dai: true, forward: true }; go(); assert.equal(judge(h).defend, false, "DAI alone, still poisoned");
  h.push({ type: "spoof", dropped: spoof(s).dropped }); go(); assert.equal(judge(h).defend, false, "still poisoned: clear the caches");
  s = flush(s); go(); assert.equal(judge(h).defend, true);
});

test("the lab's tasks match the rules, each says why, and the addresses are private LAN ones", () => {
  assert.ok(lab, "man-in-the-middle is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  for (const t of lab.tasks) assert.ok(t.why.length > 30, t.id);
  for (const hst of Object.values(HOSTS)) assert.match(hst.ip, /^192\.168\.1\./);
  assert.match(lab.simplification, /DHCP snooping/);
});
