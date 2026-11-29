// "The attack path" (static/js/labs/attackpath.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replay, judge, unused, STAGES, DEFENCES, BUDGET } from "../static/js/labs/attackpath.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "attack-path");
const run = (picks, variant = "attach") => ({ picks, variant, result: replay(picks, variant) });

test("with nothing in place the whole intrusion runs and everything is lost", () => {
  const r = replay([]);
  assert.deepEqual(r.steps.map(s => s.state), ["done", "done", "done", "done", "done"]);
  assert.deepEqual([r.outcome, r.lost], ["missed", "4.2 GB of client files"]);
});

test("the first defence on the path stops it, and nothing after it happens", () => {
  const r = replay(["rdp", "dlp"]);
  assert.deepEqual(r.steps.map(s => s.state), ["done", "done", "done", "caught", "never"]);
  assert.deepEqual([r.outcome, r.lost, r.steps[3].by], ["contained", "nothing", "rdp"]);
  assert.deepEqual(unused(["rdp", "dlp"], "attach"), ["dlp"]);
  assert.equal(replay(["lsass"]).steps[2].state, "blocked");
});

test("an upload alert is late: some data has already gone", () => {
  const r = replay(["dlp"]);
  assert.equal(r.outcome, "late");
  assert.match(r.lost, /600 MB/);
});

test("sandboxing stops attachments but not links; the VPN never comes into it", () => {
  assert.equal(replay(["sandbox"], "attach").steps[0].state, "blocked");
  assert.equal(replay(["sandbox"], "link").outcome, "missed");
  assert.equal(replay(["vpn"]).outcome, "missed");
  assert.deepEqual(unused(["vpn", "tasks"], "link"), ["vpn"]);
});

test("objectives: each needs its own run", () => {
  assert.deepEqual(Object.values(judge([])).filter(Boolean), []);
  assert.equal(judge([run([])]).watch, true);
  assert.equal(judge([run(["dlp"])]).late, true);
  assert.equal(judge([run(["sandbox"])]).early, true);
  assert.equal(judge([run(["sandbox"], "link")]).both, false, "sandboxing alone misses the link");
  assert.equal(judge([run(["sandbox", "dlp"], "link")]).both, false, "the upload alert is too late");
  assert.equal(judge([run(["sandbox", "rdp"], "link")]).both, true);
  assert.equal(judge([run(["sandbox", "rdp"], "attach")]).both, false, "it has to be tried against the link");
});

test("every pair that stops both versions before the data leaves is accepted, and there are several", () => {
  const ids = DEFENCES.map(d => d.id), good = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const p = [ids[i], ids[j]];
    if (["attach", "link"].every(v => { const r = replay(p, v); return r.stoppedAt !== null && r.stoppedAt < 4; })) good.push(p.join("+"));
  }
  assert.ok(good.length >= 3, good.join(", "));
  assert.ok(!good.some(p => p === "sandbox+vpn" || p === "dlp+vpn"));
  assert.equal(BUDGET, 2);
});

test("the content is sound: ATT&CK IDs, times in order, and the lab's tasks match", () => {
  for (const s of STAGES) for (const t of typeof s.tech === "string" ? [s.tech] : Object.values(s.tech)) assert.match(t, /^T\d{4}\.\d{3}$/);
  assert.deepEqual(STAGES.map(s => s.time), [...STAGES.map(s => s.time)].sort());
  for (const d of DEFENCES) assert.ok(d.text.length > 20, d.id);
  assert.ok(lab, "attack-path is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  for (const t of lab.tasks) assert.ok(t.why.length > 30, t.id);
});

test("each defence that never fired says why", async () => {
  const { idleWhy } = await import("../static/js/labs/attackpath.js");
  assert.match(idleWhy("vpn", "attach", replay(["vpn"])), /VPN/);
  assert.match(idleWhy("sandbox", "link", replay(["sandbox"], "link")), /isn't an attachment/);
  assert.match(idleWhy("dlp", "attach", replay(["rdp", "dlp"])), /stopped before/);
});
