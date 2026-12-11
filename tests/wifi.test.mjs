// The Wi-Fi planner's rules (static/js/wifi.js): what the start teaches, that a good plan exists and meets every
// goal, and that each goal can fail on its own for the reason its hint names.
import test from "node:test";
import assert from "node:assert/strict";
import { view, PLAN, RANGE, CHANNELS, SECURITY, GOALS, start, goodPlan, clash, hears, spotStatus, explain, evaluate, outside, place, setBand, radius } from "../static/js/wifi.js";

test("channels overlap the way the lesson teaches: only 1, 6 and 11 are clear on 2.4 GHz", () => {
  const r = (band, channel) => ({ band, channel });
  assert.equal(clash(r("2.4", 1), r("2.4", 6)), null);
  assert.equal(clash(r("2.4", 6), r("2.4", 11)), null);
  assert.equal(clash(r("2.4", 1), r("2.4", 4)), "overlap");
  assert.equal(clash(r("2.4", 6), r("2.4", 6)), "same");
  assert.equal(clash(r("5", 36), r("5", 40)), null);
  assert.equal(clash(r("5", 36), r("5", 36)), "same");
  assert.equal(clash(r("2.4", 6), r("5", 36)), null);
  assert.ok(RANGE["2.4"].high > RANGE["5"].high, "2.4 GHz reaches further than 5 GHz");
  assert.deepEqual(CHANNELS["2.4"], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);  // UK allows 1 to 13
});

test("the start is the classic mistake: every desk covered, but shared channels, a leak and a shared password", () => {
  const ev = evaluate(start());
  assert.deepEqual(ev.goals, { covered: true, clean: false, contained: false, secure: false });
  assert.ok(ev.spots.some(s => s.state === "busy"), "same-channel radios are heard together");
  assert.ok(!ev.done);
  assert.equal(outside(start()).grade, "warn");
});

test("the model plan meets every goal", () => {
  const ev = evaluate(goodPlan());
  assert.ok(ev.done, JSON.stringify(ev.goals));
  assert.ok(ev.spots.every(s => s.state === "good"));
  assert.equal(outside(goodPlan()).grade, "good");
});

test("each goal fails on its own", () => {
  const dark = goodPlan(); setBand(dark.aps[1], "5"); dark.aps[1].power = "low"; place(dark.aps[1], 15, 1);
  assert.equal(evaluate(dark).goals.covered, false, "a 5 GHz, low-power radio by the far wall leaves the kitchen dark");
  assert.equal(evaluate(dark).spots.find(s => s.id === "kitchen").state, "none");
  const neighbour = goodPlan(); neighbour.aps[0].channel = 11;
  const ev = evaluate(neighbour);
  assert.equal(ev.goals.clean, false, "the café on 11 shares a channel with AP-1 at reception");
  assert.equal(ev.spots.find(s => s.id === "reception").state, "busy");
  const overlap = goodPlan(); overlap.aps[1].channel = 3;
  assert.equal(spotStatus(overlap, PLAN.spots.find(s => s.id === "finance")).state, "noisy", "1 and 3 overlap at the finance desk");
  assert.match(explain(overlap, PLAN.spots.find(s => s.id === "finance")), /overlap/);
  const leak = goodPlan(); leak.aps[2].power = "medium";
  assert.equal(evaluate(leak).goals.contained, false);
  leak.security = "wep";
  assert.equal(outside(leak).grade, "bad");
  for (const k of ["open", "wep", "wpa2p"]) { const s = goodPlan(); s.security = k; assert.equal(evaluate(s).goals.secure, false, k); }
  for (const k of ["wpa3p", "ent"]) { const s = goodPlan(); s.security = k; assert.equal(evaluate(s).goals.secure, true, k); }
});

test("the café's radio can't serve a desk, only disturb one", () => {
  const s = goodPlan(); s.aps[0].x = 29; s.aps[1].x = 29; s.aps[2].x = 29;
  const st = spotStatus(s, PLAN.spots.find(sp => sp.id === "reception"));
  assert.ok(hears(s, PLAN.spots.find(sp => sp.id === "reception")).includes(PLAN.neighbour));
  assert.equal(st.state, "none");
});

test("access points stay inside the building and on a valid channel", () => {
  const ap = { x: 5, y: 5, band: "2.4", channel: 6, power: "high" };
  place(ap, -40, 99); assert.deepEqual([ap.x, ap.y], [0.5, PLAN.h - 0.5]);
  place(ap, 12.26, 3.74); assert.deepEqual([ap.x, ap.y], [12.5, 3.5]);
  setBand(ap, "5"); assert.equal(ap.channel, 36);
  setBand(ap, "60"); assert.equal(ap.band, "5");
  assert.equal(radius({ band: "x", power: "high" }), 0);
});

test("copy is short and every goal has a hint; security labels match the lesson", () => {
  for (const g of GOALS) { assert.ok(g.hint.split(/\s+/).length <= 30, g.id); assert.ok(!/—/.test(g.hint + g.label)); }
  for (const s of Object.values(SECURITY)) assert.ok(!/—/.test(s.text));
  assert.equal(SECURITY.wep.grade, "bad");
});

test("the plan maps both ways, wide and upright, so a drag lands where the finger is", () => {
  for (const tall of [false, true]) {
    const v = view(tall);
    for (const [x, y] of [[0, 0], [12.5, 3.5], [30, 16], [-9, -1.5]]) {
      const [X, Y] = v.P(x, y), m = v.toM(X, Y);
      assert.ok(Math.abs(m.x - x) < 0.01 && Math.abs(m.y - y) < 0.01, `${tall} ${x},${y}`);
      assert.ok(X >= 0 && X <= v.W && Y >= 0 && Y <= v.H, "inside the drawing");
    }
  }
  assert.ok(view(true).H > view(true).W, "upright on phones");
});
