// "The right cable for the run" (static/js/labs/cablerun.js): distance, speed, noise and light.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CABLES, ENDS, JOBS, PLAN, START, judge, picture, run } from "../static/js/labs/cablerun.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "run-the-cable");

test("the guided set-up meets its objective, and the start doesn't", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge([])));
  assert.ok(Object.values(judge([])).every(v => !v), "nothing is met before a test");
  for (const t of lab.tasks) assert.equal(judge([run({ ...START, ...PLAN[t.id] })])[t.id], true, t.id);
});

const every = f => { for (const job of Object.keys(JOBS)) for (const cable of Object.keys(CABLES)) for (const end of Object.keys(ENDS)) f(run({ job, cable, end }), job, cable, end); };
test("the limits are the standard ones", () => {
  const st = (job, cable, end) => run({ job, cable, end }).state;
  assert.equal(st("rack", "cat6", "rj45"), "good", "Cat 6 does 10 Gb/s inside 55 m");
  assert.equal(st("rack", "cat5e", "rj45"), "bad", "Cat 5e is a 1 Gb/s cable");
  assert.equal(st("hall", "cat6a", "rj45"), "bad", "copper stops at 100 m");
  assert.equal(st("site", "om3", "sr"), "bad", "OM3 stops at 300 m");
  assert.equal(st("hall", "dac", "bare"), "bad");
});
test("short reach goes with multimode, long reach with single-mode", () => {
  every((r, job, cable, end) => { if (cable === "om3" && end === "lr" || cable === "os2" && end === "sr") assert.equal(r.rows.find(x => x.what === "Link light").state, "bad"); });
});
test("a motor troubles unshielded copper only, with the link light still on", () => {
  for (const c of ["cat5e", "cat6"]) { const r = run({ job: "lift", cable: c, end: "rj45" }); assert.equal(r.rows[1].state, "good"); assert.match(r.rows[3].text, /CRC/); assert.equal(r.state, "bad"); }
  assert.equal(run({ job: "lift", cable: "cat6a", end: "rj45" }).state, "good");
});
test("every combination explains itself and draws", () => every(r => { assert.equal(r.rows.length, 4); assert.ok(r.said.text && r.rows.every(x => x.text)); assert.doesNotMatch(picture(r.cfg, r), /undefined|NaN/); }));
