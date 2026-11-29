// "Write the finding" (static/js/labs/finding.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cvss31, severity, judge, FIELDS, STEPS, START_ORDER, DEBRIEF, VECTOR, EVIDENCE, NOTES } from "../static/js/labs/finding.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "write-the-finding");
const right = () => Object.fromEntries(FIELDS.map(f => [f.id, f.options.findIndex(o => o.right)]));
const replies = () => DEBRIEF.map(d => d.options.findIndex(o => o.right));

test("CVSS 3.1 scores match FIRST's calculator", () => {
  assert.equal(cvss31("AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"), 9.8);
  assert.equal(cvss31("CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N"), 6.5);
  assert.equal(cvss31("AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N"), 7.5);
  assert.equal(cvss31("AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N"), 8.1);
  assert.equal(cvss31("AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N"), 4.3);
  assert.equal(cvss31("AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N"), 6.1, "reflected XSS, scope changed");
  assert.equal(cvss31("AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H"), 7.8);
  assert.equal(cvss31("AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N"), 0);
  assert.deepEqual([0, 3.9, 4, 6.9, 7, 8.9, 9, 10].map(severity), ["None", "Low", "Medium", "Medium", "High", "High", "Critical", "Critical"]);
});

test("every field has exactly one right option, and every wrong one explains itself", () => {
  for (const f of FIELDS) {
    assert.equal(f.options.filter(o => o.right).length, 1, f.id);
    for (const o of f.options.filter(o => !o.right)) assert.ok(o.note && o.note.length > 20, `${f.id}: ${o.text}`);
    assert.ok(f.why.length > 30, f.id);
  }
  for (const d of DEBRIEF) { assert.equal(d.options.filter(o => o.right).length, 1, d.q); for (const o of d.options.filter(o => !o.right)) assert.ok(o.note.length > 20); }
  assert.equal(cvss31(VECTOR), 6.5);
  for (const o of FIELDS.find(f => f.id === "vector").options.filter(o => !o.right)) assert.notEqual(cvss31(o.text), 6.5, "each wrong vector scores differently");
});

test("the steps start out of order, and only the right order counts", () => {
  assert.ok(START_ORDER.some((s, i) => s !== i));
  assert.deepEqual([...START_ORDER].sort(), [0, 1, 2, 3]);
  assert.equal(STEPS.length, 4);
  assert.equal(judge(right(), START_ORDER, replies()).steps, false);
  assert.equal(judge(right(), [0, 1, 2, 3], replies()).steps, true);
});

test("objectives need their own parts right, and the whole thing completes", () => {
  assert.deepEqual(Object.values(judge({}, START_ORDER, [])).filter(Boolean), []);
  const a = right();
  assert.ok(Object.values(judge(a, [0, 1, 2, 3], replies())).every(Boolean));
  assert.equal(judge({ ...a, affected: 1 }, [0, 1, 2, 3], replies()).title, false, "title needs the affected line too");
  assert.equal(judge({ ...a, redact: 1 }, [0, 1, 2, 3], replies()).fix, false, "a full token in the report isn't right");
  assert.equal(judge(a, [0, 1, 2, 3], [0, 0, 1]).debrief, false);
});

test("the evidence is test data, masked where it should be, and the lab's tasks match", () => {
  assert.match(EVIDENCE, /Test Customer B/);
  assert.match(EVIDENCE, /07700 900\d{3}/, "Ofcom's drama range");
  assert.match(EVIDENCE, /mR3v…/, "the token is cut short");
  assert.match(NOTES, /test accounts/);
  assert.ok(lab, "write-the-finding is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge({}, [], [])).sort());
  for (const t of lab.tasks) assert.ok(t.why.length > 30, t.id);
});
