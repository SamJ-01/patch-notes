// Simulator labs save part-way (labs/labsave.js). A save is untrusted: only short lists of short strings survive, and
// playing one back goes through the lab's own shell, so here we check the cleaner and that a replayed list of commands
// rebuilds the same shell state as typing them did.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clean, MAX } from "../static/js/labs/labsave.js";
import { createShell } from "../static/js/labs/terminal.js";
import { createNet } from "../static/js/labs/vlan.js";

const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url))).labs ?? JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url)));
const lab = id => (Array.isArray(labs) ? labs : Object.values(labs)).find(l => l.id === id);

test("an untrusted save is cleaned to a list of short string lists", () => {
  assert.deepEqual(clean("not json"), []);
  assert.deepEqual(clean(null), []);
  assert.deepEqual(clean({ acts: "ls" }), []);
  assert.deepEqual(clean(JSON.stringify({ acts: [["run", "ls -l"], ["run", 5], "ls", [], ["a", "b", "c", "d", "e"], ["run", "x".repeat(5000)], ["run", "pwd"]] })), [["run", "ls -l"], ["run", "pwd"]]);
  assert.equal(clean({ acts: Array.from({ length: MAX + 50 }, () => ["run", "ls"]) }).length, MAX);
});

test("playing a Linux lab's saved commands back finishes the same objectives as typing them", () => {
  const l = lab("linux-terminal");
  const typed = createShell(l), again = createShell(l);
  const lines = l.tasks.flatMap(t => (t.walk || []).map(w => w[2]));
  assert.ok(lines.length, "the lab has a walk to type");
  for (const line of lines) typed.run(line);
  const saved = clean(JSON.stringify({ acts: lines.map(x => ["run", x]) }));
  for (const [, line] of saved) again.run(line);
  for (const t of l.tasks) assert.equal(again.isDone(t.check), typed.isDone(t.check), t.id);
  assert.equal(again.state.cwd, typed.state.cwd);
});

test("playing a VLAN lab's saved commands back, device by device, rebuilds the same network", () => {
  const l = lab("vlans");
  const typed = createNet(l), again = createNet(l), acts = [];
  for (const t of l.tasks) for (const [dev, , cmd] of t.walk || []) { typed.exec(dev, cmd); acts.push(["run", dev, cmd]); }
  for (const [, dev, cmd] of clean({ acts })) again.exec(dev, cmd);
  for (const t of l.tasks) assert.equal(again.isDone(t.check), typed.isDone(t.check), t.id);
});
