// "Save the evidence before it goes" (static/js/labs/evidence.js): the order of volatility, by rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTIONS, ITEMS, PLAN, act, fresh, hashes, judge, picture, run } from "../static/js/labs/evidence.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "save-the-evidence");

test("turning it off first loses the memory and the connections, but not the drive", () => {
  const s = run(["off"]);
  assert.deepEqual([s.conns, s.mem], ["lost", "lost"]);
  assert.equal(act(s, "memory").refused, true);
  assert.equal(run(["off", "image"]).disk, "saved");
});

test("left connected, the attacker clears up; cut off in time, they can't", () => {
  assert.equal(run(["logs", "memory"]).wiped, true);
  assert.equal(run(["live", "memory"]).wiped, false);
  assert.equal(run(["isolate", "memory", "logs"]).wiped, false);
  assert.equal(judge(run(["logs", "memory", "isolate"])).cut, false);
});

test("the connection list goes stale a few minutes after the network is cut", () => {
  assert.equal(run(["isolate", "live"]).conns, "saved");
  assert.equal(run(["isolate", "memory"]).conns, "faded");
  assert.equal(run(["isolate", "memory", "live"]).conns, "faded");
});

test("a scan, a restart or opening the file changes the drive, and matching hashes don't undo that", () => {
  for (const bad of ["scan", "restart", "open"]) {
    const s = run(["live", "isolate", "memory", bad, "off", "image", "hash"]);
    assert.equal(s.disk, "changed", bad);
    assert.equal(judge(s).disk, false, bad);
    const h = hashes(s);
    assert.equal(h.drive, h.copy);
    assert.notEqual(h.drive, h.asLeft);
  }
  assert.match(hashes(fresh()).drive, /^[0-9a-f]{64}$/);
});

test("steps out of order are refused with a reason, and cost no time", () => {
  for (const [before, id] of [[[], "image"], [[], "hash"], [[], "bag"], [["off"], "restart"], [["live"], "live"]]) {
    const s = run(before), r = act(s, id);
    assert.equal(r.refused, true, id); assert.equal(r.state, s); assert.ok(r.said.text.length > 10);
  }
  assert.equal(act(fresh(), "constructor").refused, true);
});

test("the guided route meets each objective with its last press, never before", () => {
  for (const [id, p] of Object.entries(PLAN)) {
    assert.equal(judge(run(p))[id], true, id);
    assert.equal(judge(run(p.slice(0, -1)))[id], false, `${id}: the last step is the learner's`);
    assert.equal(run(p).done.length, p.length, `${id}: nothing refused`);
  }
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge(fresh())));
});

test("a run is never a dead end: every action says something, and the page doesn't show the answer's order", () => {
  for (const id of Object.keys(ACTIONS)) assert.ok(act(fresh(), id).said.text, id);
  assert.notDeepEqual(Object.keys(ITEMS), ["conns", "mem", "disk", "logs"]);
  assert.match(picture(run(PLAN.whole)), /switched off, sealed in an evidence bag.*unplugged.*connections, memory, drive copy, logs/);
});
