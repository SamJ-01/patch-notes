// "Hold the door: SYN flood" (static/js/labs/synflood.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate, judge, kernelLine, DEFAULTS, CHOICES, LEGIT, SECONDS } from "../static/js/labs/synflood.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "syn-flood");
const run = o => simulate({ ...DEFAULTS, ...o });

test("no attack: every visitor is served and the queue stays empty", () => {
  const r = run({});
  assert.deepEqual([r.served, r.refused, r.firstFull], [SECONDS * LEGIT, 0, null]);
  assert.ok(r.ticks.every(t => t.used === 0));
});

test("a flood fills the default queue in seconds, then visitors are refused", () => {
  const r = run({ attack: 40 });
  assert.equal(r.firstFull, 6, "256 slots at 40 a second");
  assert.equal(r.firstRefused, 6);
  assert.equal(r.refused, (SECONDS - 6) * LEGIT);
  assert.equal(r.served + r.refused, r.total);
});

test("a bigger queue only buys time", () => {
  const small = run({ attack: 40 }), big = run({ attack: 40, backlog: 1024 });
  assert.ok(big.firstFull > small.firstFull);
  assert.ok(big.refused > 0 && big.refused < small.refused);
});

test("a short timeout holds off a small flood but not a big one", () => {
  const r = run({ attack: 40, timeout: 5 });
  assert.equal(r.refused, 0);
  assert.equal(Math.max(...r.ticks.map(t => t.used)), 200, "40 a second, each held 5 s");
  assert.ok(run({ attack: 400, timeout: 5 }).refused > 0);
  assert.ok(run({ attack: 400, timeout: 5, backlog: 1024 }).refused > 0);
});

test("SYN cookies serve every visitor whatever the attack, without growing the queue", () => {
  for (const attack of CHOICES.attack) for (const backlog of CHOICES.backlog) for (const timeout of CHOICES.timeout) {
    const r = run({ attack, backlog, timeout, cookies: true });
    assert.equal(r.refused, 0, `${attack}/${backlog}/${timeout}`);
    assert.ok(r.ticks.every(t => t.used <= backlog));
  }
  assert.ok(run({ attack: 400, cookies: true }).cookied > 0);
});

test("the kernel line reads as Linux logs it", () => {
  assert.equal(kernelLine(true), "TCP: request_sock_TCP: Possible SYN flooding on port 443. Sending cookies.  Check SNMP counters.");
  assert.match(kernelLine(false), /Dropping request\.  Check SNMP counters\.$/);
});

test("objectives are met only by their own run, and the lab's tasks match", () => {
  const runs = cfgs => cfgs.map(c => ({ cfg: { ...DEFAULTS, ...c }, result: run(c) }));
  assert.deepEqual(Object.values(judge([])).filter(Boolean), []);
  assert.deepEqual(judge(runs([{}])), { normal: true, flood: false, bigger: false, shorter: false, louder: false, cookies: false });
  const all = judge(runs([{}, { attack: 40 }, { attack: 40, backlog: 1024 }, { attack: 40, timeout: 5 }, { attack: 400, timeout: 5 }, { attack: 400, cookies: true }]));
  assert.ok(Object.values(all).every(Boolean), JSON.stringify(all));
  assert.equal(judge(runs([{ attack: 40, timeout: 30 }])).shorter, false, "30 s isn't short enough");
  assert.ok(lab, "syn-flood is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  for (const t of lab.tasks) assert.ok(t.why.length > 30, t.id);
});
