// "Pull a drive" (static/js/labs/raid.js): what each RAID level survives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BLOCKS, LEVELS, PLAN, act, fresh, judge, picture, run, status, survives, ticket } from "../static/js/labs/raid.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "pull-a-drive");

// The rule is checked against the blocks on the page: a stripe survives if every data block can be read or worked out.
test("survives() agrees with the blocks drawn on the drives, for every set of losses", () => {
  for (const [k, L] of Object.entries(LEVELS)) for (let m = 0; m < 1 << L.bays; m++) {
    const dead = [...Array(L.bays).keys()].filter(i => m >> i & 1), level = Number(k);
    const ok = [0, 1, 2].every(row => {
      const cells = BLOCKS[k].map(d => d[row]), left = cells.filter((_, i) => !dead.includes(i)), data = [...new Set(cells.filter(c => !/^[PQ]$/.test(c)))], lost = data.filter(d => !left.includes(d));
      return lost.length <= left.filter(c => /^[PQ]$/.test(c)).length;
    });
    assert.equal(survives(level, dead), ok, `RAID ${k} without ${dead}`);
  }
});
test("the space is right for 4 TB drives", () => {
  for (const [k, L] of Object.entries(LEVELS)) { const cells = BLOCKS[k].flat(), data = new Set(cells.filter(c => !/^[PQ]$/.test(c))).size; assert.equal(L.usable, L.bays * 4 * data / cells.length, k); }
});
test("a new drive rebuilds a degraded array, never a failed one", () => {
  let s = run([["level", 5], ["pull", 0]]); assert.equal(status(s), "degraded"); s = act(s, ["swap", 0]).state; assert.equal(status(s), "healthy");
  s = run([["level", 5], ["pull", 0], ["pull", 1]]); assert.equal(status(s), "failed"); assert.equal(act(s, ["swap", 0]).refused, true);
});
test("the ticket: pulling a healthy drive loses everything", () => {
  assert.equal(act(ticket(), ["pull", 1]).state.lost, true); assert.equal(judge(act(ticket(), ["swap", 2]).state).ticket, true);
});
test("RAID keeps no old copy; only a backup made first does", () => {
  assert.equal(act(run([["level", 1], ["delete"]]), ["restore"]).refused, true);
  assert.equal(act(run([["level", 1], ["delete"]]), ["backup"]).refused, true);
  assert.equal(run(PLAN.backup).folder, "here");
});
test("the guided route meets each objective with its last move, never before", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge(fresh())));
  for (const [id, p] of Object.entries(PLAN)) { assert.equal(judge(run(p))[id], true, id); assert.equal(judge(run(p.slice(0, -1)))[id], false, id); }
  for (const k of Object.keys(LEVELS)) assert.doesNotMatch(picture(run([["level", Number(k)], ["pull", 0], ["backup"]])), /undefined|NaN/);
  assert.equal(act(fresh(), ["constructor"]).refused, true);
});
