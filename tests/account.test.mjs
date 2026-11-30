// "Guard your account" (static/js/labs/account.js): honest crack-time estimates, credential stuffing, the MFA prompt,
// and the guided route.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimate, plainTime, attack, judge, PLAN, SLOW, FAST, ACCOUNTS } from "../static/js/labs/account.js";

const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const lab = (Array.isArray(labs) ? labs : labs.labs).find(l => l.id === "guard-your-account");
const YEAR = 365.25 * 86400;

test("estimates: common and word-plus-number passwords fall at once; four random words take centuries if stored properly", () => {
  for (const p of ["password123", "Qwerty", "letmein!"]) assert.equal(estimate(p).kind, "common", p);
  assert.equal(estimate("Fluffy2026!").kind, "pattern");
  assert.ok(estimate("Fluffy2026!").slow < 60);
  const four = estimate("copper lantern otter meadow");
  assert.equal(four.kind, "phrase"); assert.equal(four.words, 4);
  assert.equal(four.guesses, 7776 ** 4);
  assert.ok(four.slow > 100 * YEAR, "centuries against a slow hash");
  assert.ok(four.fast < 30 * 86400, "but days against a fast hash: the lab says both");
  assert.equal(plainTime(four.slow), "centuries");
  assert.equal(plainTime(0.2), "instantly");
  assert.equal(estimate("x1").kind, "chars");
  assert.equal(estimate(""), null);
  assert.equal(SLOW, 1e5); assert.equal(FAST, 1e10);
  assert.match(lab.simplification, /100,000 guesses a second/); assert.match(lab.simplification, /10 billion/);
});

test("credential stuffing opens reused accounts without MFA; MFA holds; unique passwords open nothing", () => {
  const all = attack({ email: true, bank: true, shop: true });
  assert.deepEqual(all.map(x => x.result), ["opened", "mfa", "opened"]);
  assert.ok(ACCOUNTS.find(a => a.id === "bank").mfa);
  assert.ok(attack({ email: false, bank: false, shop: false }).every(x => x.result === "safe"));
});

test("every objective is met by its own plan plus the learner's press, and not before", () => {
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(PLAN).sort());
  const h = [];
  for (const t of lab.tasks) {
    assert.ok(t.hints?.length === 3 && t.why, t.id);
    assert.ok(!judge(h)[t.id], `${t.id} isn't done before its step`);
    const p = PLAN[t.id];
    if (p.password) h.push({ type: "check", est: estimate(p.password) });
    if (p.reuse) h.push({ type: "run", reuse: p.reuse, result: attack(p.reuse) });
    if (p.mfa) h.push({ type: "mfa", choice: "report" });
    assert.ok(judge(h)[t.id], t.id);
  }
  assert.ok(!judge([{ type: "mfa", choice: "approve" }]).mfa, "approving never counts");
});
