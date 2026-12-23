// The print room (static/js/labs/printroom.js): each ticket is judged from the page you can see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PARTS, judge, offers, progress, wayOn } from "../static/js/labs/printroom.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "printer-faults");
const ids = PARTS.map(p => p.id);

test("every ticket names a real part, and a wrong part is explained", () => {
  assert.equal(lab.kind, "printroom");
  assert.equal(lab.stage, "diagnose");
  assert.equal(lab.faults.length, 8);
  for (const t of lab.faults) {
    assert.ok(ids.includes(t.part), t.id);
    assert.equal(t.hints.length, 3, t.id);
    assert.ok(t.seen && t.said && t.fix && t.fixTitle, t.id);
    assert.ok(!/—/.test(JSON.stringify(t)), `${t.id}: no em dashes`);
    assert.equal(judge(t, t.part).right, true);
    assert.ok(judge(t, t.part).text.length > 20);
    for (const id of ids.filter(x => x !== t.part)) {
      const r = judge(t, id);
      assert.equal(r.right, false, `${t.id}/${id}`);
      assert.ok(r.text.length > 20 && !/^wrong$/i.test(r.text), `${t.id}/${id}`);
    }
    assert.equal(judge(t, "tray"), null);
    const shown = offers(t);
    assert.equal(shown.length, 4, t.id);
    assert.ok(shown.includes(t.part), t.id);
    assert.ok(shown.every(id => ids.includes(id)), t.id);
  }
  assert.ok(lab.faults.some(t => offers(t)[0] !== t.part), "the right move is not always the first");
  assert.equal(wayOn(1), false);
  assert.equal(wayOn(2), true);
  assert.ok(lab.learnt && lab.sits && !/—/.test(lab.learnt + lab.sits));
  assert.deepEqual(progress(lab.faults, []), { done: 0, total: 8, finished: false, next: lab.faults[0].id });
  assert.equal(progress(lab.faults, lab.faults.map(t => t.id)).finished, true);
});
