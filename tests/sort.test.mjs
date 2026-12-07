// Card sort (static/js/labs/sort.js): the CIA pilot's cards, bins and help.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check } from "../static/js/labs/sort.js";

const all = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const sorts = (Array.isArray(all) ? all : all.labs).filter(l => l.kind === "sort");

test("check: right, a wrong bin named, and a partial pick told something's missing", () => {
  const card = { bins: ["c", "a"] };
  assert.deepEqual(check(card, ["a", "c"]), { ok: true, extra: [], missing: [] });
  assert.deepEqual(check(card, ["a"]), { ok: false, extra: [], missing: ["c"] });
  assert.deepEqual(check(card, ["i"]), { ok: false, extra: ["i"], missing: ["c", "a"] });
});

test("every sort lab is complete: real bins, a why and hint per card, a note for every wrong bin, a fair final question", () => {
  assert.ok(sorts.length >= 1);
  for (const l of sorts) {
    const ids = l.bins.map(b => b.id);
    assert.ok(l.intro && l.why && l.bins.length >= 2, l.id);
    for (const b of l.bins) assert.ok(b.label && b.meaning, `${l.id}: bin ${b.id}`);
    for (const c of l.cards) {
      assert.ok(c.text && c.why && c.hint && c.bins.length, `${l.id}/${c.id}`);
      assert.ok(c.bins.every(b => ids.includes(b)), `${l.id}/${c.id}: real bins`);
      for (const b of ids.filter(x => !c.bins.includes(x))) assert.ok(c.notes?.[b], `${l.id}/${c.id}: a note for picking ${b}`);
      for (const t of [c.text, c.why, c.hint, ...Object.values(c.notes || {})]) assert.ok(!t.includes("—"), "no em dashes");
      assert.ok(check(c, c.bins).ok);
    }
    if (l.after) {
      assert.equal(l.after.notes.length, l.after.options.length); assert.equal(l.after.notes[l.after.answer], null);
      assert.ok(l.after.hint && l.after.explain);
    }
  }
  const cia = sorts.find(l => l.id === "cia-incidents");
  assert.deepEqual(cia.cards.map(c => c.bins.join("+")), ["c", "a", "i", "i", "c+a"]);
  for (const id of ["name-the-control", "controls-what-was-missing", "frameworks-which-fits"]) {
    const lab = sorts.find(l => l.id === id);
    assert.ok(lab, `${id} is a card sort`);
    assert.ok(lab.cards.length >= 4, `${id}: enough cards to sort`);
    assert.ok(lab.cards.every(c => c.bins.length === 1), `${id}: one bin each, so the incident wording stays on the CIA lab`);
  }
});
