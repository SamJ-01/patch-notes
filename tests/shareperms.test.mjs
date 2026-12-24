// "Two locks on one folder" (static/js/labs/shareperms.js): share and NTFS together.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHOICES, PLAN, START, access, judge, picture, run } from "../static/js/labs/shareperms.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "share-and-folder");

test("the guided set-up meets its objective, and the start doesn't", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge([])));
  assert.ok(Object.values(judge([])).every(v => !v), "nothing is met before a test");
  for (const t of lab.tasks) assert.equal(judge([run({ ...START, ...PLAN[t.id] })])[t.id], true, t.id);
});

const every = f => { for (const share of Object.keys(CHOICES.share.options)) for (const staff of Object.keys(CHOICES.staff.options)) for (const managers of Object.keys(CHOICES.managers.options)) for (const temps of Object.keys(CHOICES.temps.options)) f({ share, staff, managers, temps }); };
test("over the network the stricter one wins; at the PC only NTFS counts", () => every(c => { for (const p of ["jess", "owen", "priya", "sam"]) { const a = access(c, p); assert.equal(a.net, Math.min(a.share, a.ntfs)); assert.equal(a.local, a.ntfs); } }));
test("groups add up, Deny beats Allow, and no entry means no access", () => {
  const c = { share: "full", staff: "read", managers: "modify", temps: "deny" };
  assert.equal(access(c, "owen").net, 2);
  assert.deepEqual([access(c, "priya").net, access(c, "priya").denied], [0, true]);
  assert.equal(access({ ...c, temps: "none" }, "priya").net, 1);
  assert.equal(access({ ...c, temps: "none" }, "sam").net, 0);
});
test("least privilege: Change or Full on the share, never Full in NTFS", () => {
  const ok = []; every(c => { const r = run(c); if (r.all) ok.push(c); assert.doesNotMatch(picture(c, r), /undefined|NaN/); assert.ok(r.rows.every(x => x.text)); });
  assert.deepEqual(ok, ["change", "full"].map(share => ({ share, staff: "read", managers: "modify", temps: "none" })));
});
