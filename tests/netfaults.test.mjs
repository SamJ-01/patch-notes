// Tests for the network builder's broken networks to fix (static/js/net/faults.js, network-builder `faults`).
// Run with:  node --test tests/netfaults.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expand } from "../static/js/labs/netbuilder.js";
import * as F from "../static/js/net/faults.js";
import * as T from "../static/js/net/trace.js";
import * as M from "../static/js/net/model.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "network-builder");
const faults = lab.faults;
const start = f => expand(f.network).topo;
const fixed = f => { const topo = start(f); for (const pc of F.applyFix(topo, f)) M.dhcpLease(topo, pc); return topo; };

test("tickets are well formed, in order of difficulty, with three hints that end in the fix", () => {
  assert.ok(faults.length >= 8);
  const order = ["Easy", "Medium", "Hard"];
  let last = 0;
  const ids = new Set(), refs = new Set();
  for (const f of faults) {
    assert.match(f.id, /^[a-z-]+$/); assert.ok(!ids.has(f.id)); ids.add(f.id);
    assert.match(f.ref, /^NET-\d{4}$/); assert.ok(!refs.has(f.ref)); refs.add(f.ref);
    const lv = order.indexOf(f.level); assert.ok(lv >= last, `${f.id}: ${f.level} after a harder ticket`); last = lv;
    assert.ok(f.title && f.from?.name && f.from?.role && f.ticket && f.cause, f.id);
    assert.equal(f.hints.length, 3, f.id);
    assert.ok(f.done.length >= 1 && f.done.every(c => c.text && (c.ping || c.apart || c.field)), f.id);
    assert.ok(f.fix.length >= 1, f.id);
    for (const s of [f.title, f.ticket, f.cause, ...f.hints, ...f.done.map(c => c.text)]) assert.doesNotMatch(s, /—/, `${f.id}: em dash`);
    // The first hint points at where to look, never at the answer.
    for (const { at, value } of f.fix) if (typeof value === "string" && value.length > 3) assert.ok(!f.hints[0].includes(String(value)), `${f.id}: hint 1 gives away ${value}`);
  }
});

test("every network loads whole: no device or cable dropped by the builder's own loader", () => {
  for (const f of faults) {
    const topo = start(f);
    assert.deepEqual(Object.keys(topo.devices).sort(), Object.keys(f.network.devices).sort(), f.id);
    assert.equal(topo.links.length, f.network.links.length, f.id);
    for (const id of Object.keys(f.network.devices)) assert.ok(f.network.layout[id], `${f.id}: ${id} has no place on the canvas`);
  }
});

test("every ticket starts broken, and its fix (with any DHCP renewals) mends it", () => {
  for (const f of faults) {
    const before = F.checks(start(f), f);
    assert.ok(before.some(c => !c.ok), `${f.id} is already fixed at the start`);
    // The ticket's complaint is real: the first check fails at the start.
    assert.equal(before[0].ok, false, `${f.id}: "${before[0].text}" already holds`);
    const after = F.checks(fixed(f), f);
    assert.ok(after.every(c => c.ok), `${f.id}: still failing after the fix: ${after.filter(c => !c.ok).map(c => c.text).join("; ")}`);
  }
});

test("the step-through agrees with ping on every broken network and every fixed one", () => {
  for (const f of faults) for (const topo of [start(f), fixed(f)]) {
    for (const [from, d] of Object.entries(topo.devices)) if (d.kind === "pc") for (const c of f.done.filter(c => c.ping)) {
      const ip = c.ping[1], r = M.ping(topo, from, ip), t = T.trace(topo, from, ip);
      assert.equal(t.result, r.result, `${f.id} ${from}->${ip}`);
    }
  }
});

test("shortcuts that hide the problem don't count", () => {
  const byId = Object.fromEntries(faults.map(f => [f.id, f]));
  // Putting everyone in the guest VLAN makes the ping work, but puts staff with guests.
  { const f = byId["wrong-vlan"], topo = start(f); topo.devices.S1.ports["Fa0/1"].access = 20; assert.equal(F.isFixed(topo, f), false); }
  // Moving Repairs into the staff VLAN on both floors gets a reply, but merges the two teams.
  { const f = byId["trunk-pruned"], topo = start(f); for (const s of ["S1", "S2"]) topo.devices[s].ports["Fa0/2"].access = 10; for (const pc of ["PC3", "PC4"]) topo.devices[pc].ip = pc === "PC3" ? "10.0.10.13" : "10.0.10.14"; assert.equal(F.isFixed(topo, f), false); }
  // Giving each PC the right gateway by hand leaves the DHCP pool wrong for the next PC that renews.
  { const f = byId["dhcp-gateway"], topo = start(f); for (const pc of ["PC1", "PC2"]) topo.devices[pc].gw = "10.0.10.1"; assert.equal(F.isFixed(topo, f), false); }
  // Fixing the pool without renewing leaves the PCs on their old lease.
  { const f = byId["dhcp-gateway"], topo = start(f); F.applyFix(topo, f); assert.equal(F.isFixed(topo, f), false); }
  // Deleting the PC that complained doesn't close the ticket.
  for (const f of faults) { const topo = start(f), pc = f.done.find(c => c.ping).ping[0]; M.removeDevice(topo, pc); assert.equal(F.isFixed(topo, f), false, f.id); }
});

test("pick opens the asked ticket, else the first unfixed one", () => {
  assert.equal(F.pick(faults, new Set(), null), faults[0].id);
  assert.equal(F.pick(faults, new Set([`fix-${faults[0].id}`]), null), faults[1].id);
  assert.equal(F.pick(faults, new Set(), faults[3].id), faults[3].id);
  assert.equal(F.pick(faults, new Set(faults.map(f => `fix-${f.id}`)), "nope"), faults[0].id);
});
