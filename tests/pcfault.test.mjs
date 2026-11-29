// "No picture" fault lab for Inside a computer (static/js/labs/pcfault.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check, summary } from "../static/js/labs/pcfault.js";
import { PARTS, PINS } from "../static/js/computer.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "no-picture");

test("the fault lab fills the lesson's Diagnose step and has a check for every part on the photograph", () => {
  assert.equal(lab.stage, "diagnose"); assert.equal(lab.lesson, "computer-anatomy");
  assert.deepEqual(Object.keys(lab.checks).sort(), PARTS.map(p => p.id).sort());
  assert.ok(PINS[lab.fault], "the fault is a pinned part");
  assert.ok(lab.checks[lab.fault].fix && lab.checks[lab.fault].title);
  for (const [id, c] of Object.entries(lab.checks)) { assert.ok(c.text.length > 20, id); assert.ok(!/—/.test(c.text + (c.fix || "")), `${id}: no em dashes`); }
});

test("the clues point at the fault: power and fans fine, DRAM light lit", () => {
  const debug = lab.clues.find(c => c.lights);
  assert.deepEqual(debug.lights.filter(([, s]) => s === "on").map(([n]) => n), ["DRAM"]);
  assert.equal(lab.fault, "ram");
});

test("check and summary", () => {
  assert.equal(check(lab, "psu").found, false); assert.equal(check(lab, "psu").fix, "");
  assert.equal(check(lab, "ram").found, true); assert.ok(check(lab, "ram").fix);
  assert.equal(check(lab, "keyboard"), null);
  assert.deepEqual(summary(lab, ["ram"]), { found: true, checks: 1, wasted: [] });
  assert.deepEqual(summary(lab, ["ports", "psu", "ram"]), { found: true, checks: 3, wasted: ["ports", "psu"] });
  assert.equal(summary(lab, ["psu"]).found, false);
});
