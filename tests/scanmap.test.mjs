// The recon lab's scan picture (static/js/labs/nettools.js sweepPlan).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sweepPlan } from "../static/js/labs/nettools.js";

const net = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "recon-basics").net;

test("a /24 sweep covers all 256 addresses in order and lights the hosts that answer", () => {
  const p = sweepPlan(net, "10.10.10.0/24", false);
  assert.equal(p.cells.length, 256);
  assert.deepEqual(p.cells.slice(0, 3), [0, 1, 2]);
  assert.deepEqual(p.up.map(h => h.last), [1, 20, 25, 30]);
  assert.deepEqual(p.up.find(h => h.last === 25).ports, [22, 445]);
  assert.ok(!p.up.some(h => h.ip.startsWith("10.10.20.")), "the out-of-scope host is never shown as found");
});

test("a smaller range or one address only covers those cells; a refused scan covers none", () => {
  assert.equal(sweepPlan(net, "10.10.10.0/25", false).cells.length, 128);
  assert.deepEqual(sweepPlan(net, "10.10.10.20", false).cells, [20]);
  assert.deepEqual(sweepPlan(net, "10.10.10.20", false).up.map(h => h.name), ["web.lab"]);
  assert.deepEqual(sweepPlan(net, "10.10.20.0/24", true), { cells: [], up: [], refused: true });
  assert.deepEqual(sweepPlan({ ...net, scope: null }, "10.10.10.0/24", false).cells, []);
});
