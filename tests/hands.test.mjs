// Safe hands (static/js/labs/hands.js): each job is judged from the hazard you can see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WAYS, judge, progress } from "../static/js/labs/hands.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "safe-hands");
const ids = WAYS.map(w => w.id);

test("every job names a real safe way, and a wrong one is explained", () => {
  assert.equal(lab.kind, "hands");
  assert.equal(lab.stage, undefined);
  assert.equal(lab.jobs.length, 8);
  assert.equal(lab.steps, undefined);
  assert.equal(lab.artifact, undefined);
  assert.equal(lab.tickets, undefined);
  const looks = new Set(lab.jobs.map(d => d.look));
  assert.equal(looks.size, 8);
  for (const d of lab.jobs) {
    assert.ok(ids.includes(d.move), d.id);
    assert.equal(d.hints.length, 3, d.id);
    assert.ok(d.facts.length >= 2 && d.facts.some(f => f.warn), d.id);
    assert.ok(d.seen && d.said && d.fix && d.fixTitle && d.place, d.id);
    const blob = JSON.stringify(d);
    assert.ok(!/—/.test(blob), `${d.id}: no em dashes`);
    assert.ok(!/color|center|behavior|favori/i.test(blob), `${d.id}: UK spelling`);
    assert.equal(judge(d, d.move).right, true);
    assert.ok(judge(d, d.move).text.length > 20);
    for (const id of ids.filter(x => x !== d.move)) {
      const r = judge(d, id);
      assert.equal(r.right, false, `${d.id}/${id}`);
      assert.ok(r.text && r.text.length > 20 && !/^wrong$/i.test(r.text), `${d.id}/${id}`);
    }
    assert.equal(judge(d, "tray"), null);
  }
  assert.deepEqual(progress(lab.jobs, []), { done: 0, total: 8, finished: false, next: lab.jobs[0].id });
  assert.equal(progress(lab.jobs, lab.jobs.map(d => d.id)).finished, true);
});
