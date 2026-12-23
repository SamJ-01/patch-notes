// Kit out the new office (static/js/labs/showroom.js): each request is judged from what you can see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PICKS, judge, progress } from "../static/js/labs/showroom.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "kit-the-office");
const ids = PICKS.map(p => p.id);

test("every request names a real piece of kit, and a wrong one is explained", () => {
  assert.equal(lab.kind, "showroom");
  assert.equal(lab.stage, undefined);
  assert.equal(lab.requests.length, 10);
  assert.equal(lab.steps, undefined);
  assert.equal(lab.artifact, undefined);
  const looks = new Set(lab.requests.map(d => d.look));
  assert.equal(looks.size, 10);
  for (const d of lab.requests) {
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
  assert.deepEqual(progress(lab.requests, []), { done: 0, total: 10, finished: false, next: lab.requests[0].id });
  assert.equal(progress(lab.requests, lab.requests.map(d => d.id)).finished, true);
});
