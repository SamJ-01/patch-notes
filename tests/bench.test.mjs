// The phone and laptop pile (static/js/labs/bench.js): each device is judged from what you can see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOVES, judge, offers, progress, wayOn } from "../static/js/labs/bench.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "mobile-faults");
const ids = MOVES.map(m => m.id);

test("every device names a real job, and a wrong job is explained", () => {
  assert.equal(lab.kind, "bench");
  assert.equal(lab.stage, "diagnose");
  assert.equal(lab.devices.length, 8);
  const looks = new Set(lab.devices.map(d => d.look));
  assert.equal(looks.size, 8);
  for (const d of lab.devices) {
    assert.ok(ids.includes(d.move), d.id);
    assert.equal(d.hints.length, 3, d.id);
    assert.ok(d.facts.length >= 2 && d.facts.some(f => f.warn), d.id);
    assert.ok(d.seen && d.said && d.fix && d.fixTitle && d.device, d.id);
    assert.ok(!/—/.test(JSON.stringify(d)), `${d.id}: no em dashes`);
    assert.equal(judge(d, d.move).right, true);
    assert.ok(judge(d, d.move).text.length > 20);
    for (const id of ids.filter(x => x !== d.move)) {
      const r = judge(d, id);
      assert.equal(r.right, false, `${d.id}/${id}`);
      assert.ok(r.text.length > 20 && !/^wrong$/i.test(r.text), `${d.id}/${id}`);
    }
    assert.equal(judge(d, "tray"), null);
    const shown = offers(d);
    assert.equal(shown.length, 4, d.id);
    assert.ok(shown.includes(d.move), d.id);
  }
  assert.ok(lab.devices.some(d => offers(d)[0] !== d.move), "the right move is not always the first");
  assert.equal(wayOn(1), false);
  assert.equal(wayOn(2), true);
  assert.ok(lab.learnt && lab.sits && !/—/.test(lab.learnt + lab.sits));
  assert.deepEqual(progress(lab.devices, []), { done: 0, total: 8, finished: false, next: lab.devices[0].id });
  assert.equal(progress(lab.devices, lab.devices.map(d => d.id)).finished, true);
});
