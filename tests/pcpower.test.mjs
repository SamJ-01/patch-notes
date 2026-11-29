// "Press power" experiment for Inside a computer (static/js/labs/pcpower.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { powerOn, judge, START, ORDER } from "../static/js/labs/pcpower.js";
import { PINS } from "../static/js/computer.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "power-on");
const off = k => ({ ...START, [k]: false });

test("everything connected starts to the sign-in screen with every light out", () => {
  assert.deepEqual([powerOn(START).screen, powerOn(START).light], ["signin", null]);
});
test("each missing part gives its own symptom, stopping at the first failed check", () => {
  assert.equal(powerOn(off("psu")).power, false); assert.equal(powerOn(off("psu")).fans, false);
  assert.equal(powerOn(off("cpuPower")).light, "CPU"); assert.equal(powerOn(off("ram")).light, "DRAM");
  assert.equal(powerOn(off("gpuPower")).light, "VGA");
  assert.deepEqual([powerOn(off("storage")).light, powerOn(off("storage")).screen], ["BOOT", "noboot"]);
  assert.deepEqual([powerOn(off("monitor")).light, powerOn(off("monitor")).screen], [null, "nosignal"]);
  assert.equal(powerOn({ ...START, ram: false, gpuPower: false }).light, "DRAM", "the earlier check wins");
  for (const k of ["cpuPower", "ram", "gpuPower"]) assert.equal(powerOn(off(k)).screen, "nosignal", k);
  assert.deepEqual(ORDER.map(x => x[1]), ["CPU", "DRAM", "VGA", "BOOT"]);
});
test("each objective is reached only by its own experiment", () => {
  const run = st => ({ state: st, result: powerOn(st) });
  assert.deepEqual(judge([run(START)]), { normal: true, dram: false, cable: false, noboot: false });
  assert.deepEqual(judge([run(off("ram"))]), { normal: false, dram: true, cable: false, noboot: false });
  assert.deepEqual(judge([run(off("monitor"))]), { normal: false, dram: false, cable: true, noboot: false });
  assert.deepEqual(judge([run(off("storage"))]), { normal: false, dram: false, cable: false, noboot: true });
  assert.equal(judge([run(off("psu"))]).cable, false, "a dead machine isn't the cable case");
});
test("the content's toggles and tasks match the rules and the photograph's pins", () => {
  assert.deepEqual(lab.toggles.map(t => t.id).sort(), Object.keys(START).sort());
  for (const t of lab.toggles) if (t.pin) assert.ok(PINS[t.pin], t.id);
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  assert.equal(lab.stage, undefined, "an Experiment, not a Diagnose");
});
