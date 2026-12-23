// "Who gets the payroll?" (static/js/labs/supplier.js): the third-party risk lab's rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASKS, BIDDERS, CLAUSES, PROOF, REQUESTS, WINNER, YEAR, ruleOut, runYear, judge } from "../static/js/labs/supplier.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "choose-a-supplier");
const five = YEAR.map(y => y.by);

test("two bidders can be ruled out on what they sent, and the winner can't", () => {
  const out = b => Object.keys(ASKS).filter(k => ruleOut(b, k).right);
  assert.deepEqual(out("tallis"), ["cert", "report", "pentest"]);
  assert.deepEqual(out("corbel"), ["owner"]);
  assert.deepEqual(out(WINNER), []);
  assert.equal(ruleOut("nobody", "cert"), null);
  assert.equal(ruleOut("tallis", "constructor"), null);
});

test("every bidder answers every question, and every answer says why it does or doesn't matter", () => {
  for (const [k, a] of Object.entries(ASKS)) for (const b of Object.keys(BIDDERS)) assert.ok(a[b].a && a[b].why && ["ok", "fix", "out", "empty"].includes(a[b].v), `${k}/${b}`);
  assert.deepEqual(Object.keys(ASKS).filter(k => !ASKS[k].proof), ["promise"]);
  assert.equal(PROOF.length, 7, "the objective says seven");
});

test("what the winner was weak on is what the contract can mend", () => {
  const weak = Object.keys(ASKS).filter(k => ASKS[k][WINNER].v === "fix");
  assert.deepEqual(weak, ["breach", "exit"]);
  assert.ok(five.includes("notice") && five.includes("exit"));
});

test("each clause saves its own month and no other; the two big promises save nothing", () => {
  assert.equal(runYear([]).covered, 0);
  for (const k of five) assert.deepEqual(runYear([k]).rows.filter(r => r.ok).map(r => r.by), [k]);
  for (const k of ["never", "blame"]) { const y = runYear([k]); assert.equal(y.covered, 0); assert.equal(y.traps.length, 1); }
  assert.equal(runYear(five).clean, true);
  assert.equal(runYear(Object.keys(CLAUSES)).clean, false, "ticking everything isn't the answer");
  assert.equal(runYear(["constructor"]).covered, 0);
});

test("objectives: only the RFP, all the proof, both bidders and a clean year", () => {
  assert.ok(Object.values(judge()).every(v => !v));
  assert.deepEqual(Object.keys(REQUESTS).filter(request => judge({ request }).request), ["rfp"]);
  assert.equal(judge({ asked: PROOF.slice(1) }).ask, false);
  assert.equal(judge({ asked: PROOF }).ask, true);
  assert.equal(judge({ out: ["tallis"] }).rule, false);
  assert.deepEqual(judge({ request: "rfp", asked: PROOF, out: ["tallis", "corbel"], year: runYear(five) }), { request: true, ask: true, rule: true, year: true });
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge()));
});
