// "Where can it go wrong?" (static/js/explore/aifaults.js): the AI security lesson's walk-through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUDGET, FAULTS, MODEL, NONE, SAFEGUARDS, assess, best, picture } from "../static/js/explore/aifaults.js";

test("every problem is dealt with by its best plan, and goes wrong with nothing in place", () => {
  for (const k of Object.keys(FAULTS)) {
    assert.equal(assess(k, []).verdict.kind, "bad", k);
    assert.equal(assess(k, best(k)).verdict.kind, "good", k);
    assert.ok(best(k).length <= BUDGET);
  }
});

test("every safeguard is the answer to one problem, and none of them covers everything", () => {
  for (const g of Object.keys(SAFEGUARDS)) {
    assert.equal(Object.keys(FAULTS).filter(k => FAULTS[k].good[g]).length, 1, g);
    assert.ok(NONE[g], g);
  }
});

test("a safeguard that only helps says so, and still shows the harm", () => {
  const r = assess("jailbreak", ["attack"]);
  assert.equal(r.verdict.kind, "part");
  assert.equal(r.verdict.text, FAULTS.jailbreak.harm);
  assert.equal(assess("paste", ["signed"]).rows[0].state, "none");
  assert.equal(assess("paste", ["constructor"]).rows[0].title, "No safeguards yet");
});

test("every part of the chain has a problem of its own, and the picture says where it starts", () => {
  assert.deepEqual([...new Set(Object.values(FAULTS).map(f => f.at))].sort(), [0, 1, 2, 3]);
  assert.match(picture("poison", "bad"), /starts at: training data/);
  assert.equal(Object.keys(MODEL.scenarios).length, 8);
});
