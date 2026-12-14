import { test } from "node:test";
import assert from "node:assert/strict";
import { lastCopy, span, clock, place, assess, plans, BEST, BACKUPS, SITES, TARGETS, FAIL, TICKS } from "../static/js/explore/outage.js";

test("the last copy before the flood and the orders lost", () => {
  assert.deepEqual(lastCopy("nightly"), { at: 60, lost: FAIL - 60 });        // 01:00, 13 h 10 min
  assert.deepEqual(lastCopy("four"), { at: 720, lost: 130 });                 // 12:00, 2 h 10 min
  assert.deepEqual(lastCopy("repl"), { at: 840, lost: 10 });                  // 14:00, 10 min
  assert.equal(lastCopy("nightly", 30).at, -1380, "before the first copy of the day, the last one was the night before");
  assert.equal(lastCopy("nope"), null);
  for (const k of Object.keys(BACKUPS)) { const c = lastCopy(k); assert.ok(c.lost >= 0 && c.lost < BACKUPS[k].every, k); }
});

test("times read as words and clock times", () => {
  assert.equal(span(790), "13 h 10 min"); assert.equal(span(4320), "3 days"); assert.equal(span(1440), "1 day");
  assert.equal(span(15), "15 min"); assert.equal(span(180), "3 h"); assert.equal(span(0), "0 min");
  assert.equal(clock(FAIL), "Monday 14:10"); assert.equal(clock(FAIL + 4320), "Thursday 14:10"); assert.equal(clock(-60), "Sunday 23:00");
});

test("the bars place each tick evenly and never run off either end", () => {
  TICKS.forEach(([m], i) => assert.equal(place(m), i * 100 / (TICKS.length - 1)));
  assert.equal(place(-5), 0); assert.equal(place(99999), 100);
  let prev = -1; for (let m = 0; m <= 5000; m += 7) { const p = place(m); assert.ok(p >= prev, "never goes backwards"); prev = p; }
});

test("only replication with a warm site meets both targets at the lowest cost", () => {
  const ok = plans().filter(p => p.rpoOk && p.rtoOk), low = Math.min(...ok.map(p => p.cost));
  const cheapest = ok.filter(p => p.cost === low);
  assert.deepEqual(cheapest.map(p => [p.backup, p.site]), [[BEST.backup, BEST.site]]);
  assert.equal(assess(BEST.backup, BEST.site).verdict.kind, "good");
  assert.equal(assess("repl", "hot").verdict.kind, "part", "meets both but costs more");
  for (const p of plans()) if (!(p.rpoOk && p.rtoOk)) assert.equal(assess(p.backup, p.site).verdict.kind, "bad", `${p.backup}+${p.site}`);
});

test("a hot site with old data still loses the orders", () => {
  const r = assess("nightly", "hot");
  assert.equal(r.rtoOk, true); assert.equal(r.rpoOk, false);
  assert.match(r.verdict.text, /only with the data it was given/);
});

test("each result names the loss, the downtime and the targets", () => {
  for (const b of Object.keys(BACKUPS)) for (const s of Object.keys(SITES)) {
    const r = assess(b, s);
    assert.equal(r.rows.length, 3);
    assert.match(r.rows[0].text, new RegExp(span(TARGETS.rpo))); assert.match(r.rows[1].text, new RegExp(span(TARGETS.rto)));
    assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|—/);
  }
  assert.equal(assess("x", "warm"), null);
});
