// "Parts that fit" (static/js/labs/parts.js): what fits, what starts and what stays on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHOICES, LOAD, PLAN, START, judge, picture, run } from "../static/js/labs/parts.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "parts-that-fit");

test("the guided set-up meets its objective, and the start doesn't", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge([])));
  assert.ok(Object.values(judge([])).every(v => !v), "nothing is met before a test");
  for (const t of lab.tasks) assert.equal(judge([run({ ...START, ...PLAN[t.id] })])[t.id], true, t.id);
});

const good = PLAN.whole;
test("only the matching socket and DDR5 DIMMs go in, and nothing is forced", () => {
  for (const cpu of Object.keys(CHOICES.cpu.options)) for (const ram of Object.keys(CHOICES.ram.options))
    assert.equal(run({ ...good, cpu, ram }).on, cpu === "lga1700" && ["one", "pair"].includes(ram), `${cpu} ${ram}`);
});
test("dual channel needs two sticks in different channels", () => {
  assert.equal(run(good).dual, true);
  assert.equal(run({ ...good, slots: "aa" }).dual, false);
  assert.equal(run({ ...good, ram: "one" }).dual, false);
});
test("an M.2 SATA drive isn't seen, and legacy mode can't start NVMe", () => {
  assert.equal(run({ ...good, drive: "m2sata" }).booted, false);
  assert.equal(run({ ...good, fw: "legacy" }).booted, false);
  assert.equal(run({ ...good, fw: "legacy", drive: "sata" }).booted, true);
});
test("the watts add up: 450 fails, 550 has no room, 750 is comfortable, 115 V kills it", () => {
  assert.equal(LOAD, 540);
  assert.deepEqual(["w450", "w550", "w750"].map(psu => run({ ...good, psu }).export), ["bad", "part", "good"]);
  assert.equal(run({ ...good, psu: "old" }).bang, true);
});
test("one build is right in every line, and every result explains itself", () => {
  let all = 0;
  const O = Object.fromEntries(Object.entries(CHOICES).map(([k, c]) => [k, Object.keys(c.options)]));
  for (const cpu of O.cpu) for (const ram of O.ram) for (const slots of O.slots) for (const drive of O.drive) for (const psu of O.psu) for (const fw of O.fw) {
    const r = run({ cpu, ram, slots, drive, psu, fw }); all += r.all ? 1 : 0; assert.equal(r.rows.length, 7); assert.ok(r.said.text && r.rows.every(x => x.text)); assert.doesNotMatch(picture(r.cfg, r), /undefined|NaN/);
  }
  assert.equal(all, 1);
});
