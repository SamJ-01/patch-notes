// "47 threats found" (static/js/labs/cleanpc.js): malware removal, where the order matters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTIONS, PLAN, act, cleanNow, fresh, judge, picture, run } from "../static/js/labs/cleanpc.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "clean-the-pc");

const prep = ["net", "restoreoff", "defs", "safe"];
test("a scan only works with new definitions, in Safe Mode", () => {
  assert.equal(cleanNow(run([...prep, "scan"])), true);
  for (const skip of ["defs", "safe"]) assert.equal(cleanNow(run([...prep.filter(x => x !== skip), "scan"])), false, skip);
});
test("an old restore point still holds the malware", () => {
  assert.equal(judge(run([...prep.filter(x => x !== "restoreoff"), "scan"])).clean, false);
  const s = run(["net", "restoreoff", "restoreon"]); assert.equal(s.restore, "infected", "a point made before cleaning saves the malware");
});
test("left online for more than two moves, it sends the passwords out", () => {
  assert.equal(run(["tasks", "browser", "net"]).leaked, false);
  assert.equal(run(["tasks", "browser", "ring"]).leaked, true);
  assert.equal(run(["net", "updates", "tasks"]).leaked, true, "reconnected while infected");
});
test("the browser changes come back while the program is there", () => {
  assert.equal(run(["net", "reset"]).browser, true); assert.equal(run([...PLAN.web]).browser, false);
});
test("the guided route follows CompTIA's order and meets each objective with its last move", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge(fresh())));
  for (const [id, p] of Object.entries(PLAN)) { assert.equal(judge(run(p))[id], true, id); assert.equal(judge(run(p.slice(0, -1)))[id], false, id); }
  const at = x => PLAN.keep.indexOf(x);
  const order = ["tasks", "net", "restoreoff", "defs", "safe", "scan", "updates", "restoreon", "teach"]; for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), order[i]);
});
test("never a dead end: every move answers, and the job can be finished after any mistake", () => {
  for (const id of Object.keys(ACTIONS)) {
    assert.ok(act(fresh(), id).said.text, id); assert.doesNotMatch(picture(run([id])), /undefined|NaN/);
    const s = [id, ...PLAN.keep].reduce((x, a) => act(x, a).state, fresh()); assert.equal(judge(s).keep, true, `after ${id}`);
  }
  assert.equal(act(fresh(), "constructor").refused, true);
});
