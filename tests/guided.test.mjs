// "Do this step for me" (30 Nov, the lab depth standard's guided route) in the seven November labs. Each lab's plan is
// run through the lab's own rules, plus the one press the learner is left to make, and must meet that objective.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ladderHtml } from "../static/js/labs/hints.js";

const all = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const LABS = Array.isArray(all) ? all : all.labs, lab = id => LABS.find(l => l.id === id);

test("the ladder offers 'Do this step for me' only once the answer shows, and only where a lab can do it", () => {
  const h = ["a", "b", "c"];
  for (const lv of [0, 1, 2]) assert.doesNotMatch(ladderHtml(h, lv, "x", true), /data-hldo/);
  assert.match(ladderHtml(h, 3, "x", true), /data-hldo="x">Do this step for me/);
  assert.doesNotMatch(ladderHtml(h, 3, "x", false), /data-hldo/);
});

test("PC power: each plan, then power, meets its objective", async () => {
  const P = await import("../static/js/labs/pcpower.js");
  for (const t of lab("power-on").tasks) assert.ok(P.judge([{ result: P.powerOn(P.plan(t.id)) }])[t.id], t.id);
});

test("Bits: the preset plus the one switch left makes each byte", async () => {
  const B = await import("../static/js/labs/bits.js");
  for (const [id, dec] of Object.entries(B.TARGET)) {
    const { preset, last } = B.planByte(dec);
    assert.notEqual(B.fromBits(preset), dec, `${id}: not done before the learner's press`);
    const bits = [...preset]; bits[last] = 1;
    assert.ok(B.judge([{ type: "byte", dec: B.fromBits(bits) }])[id], id);
  }
  assert.deepEqual(Object.keys(B.TARGET).sort(), lab("bits-on-the-wire").tasks.map(t => t.id).filter(i => i !== "send").sort());
});

test("SYN flood: each plan, run, meets its objective", async () => {
  const S = await import("../static/js/labs/synflood.js");
  for (const t of lab("syn-flood").tasks) { const cfg = S.PLAN[t.id]; assert.ok(S.judge([{ cfg, result: S.simulate(cfg) }])[t.id], t.id); }
});

test("Attack path: each plan, replayed, meets its objective", async () => {
  const A = await import("../static/js/labs/attackpath.js");
  for (const t of lab("attack-path").tasks) { const p = A.PLAN[t.id]; assert.ok(A.judge([{ picks: p.picks, variant: p.variant, result: A.replay(p.picks, p.variant) }])[t.id], t.id); }
});

test("Man in the middle: each plan's set-up, then the learner's press, meets its objective from any earlier state", async () => {
  const M = await import("../static/js/labs/mitm.js");
  const run = (s, history, a) => {
    if (a === "forward" || a === "dai") return { ...s, [a]: !s[a] };
    if (a === "flush") return M.flush(s);
    if (a === "spoof") { const r = M.spoof(s); history.push({ type: "spoof", dropped: r.dropped }); return r.state; }
    return s;
  };
  const press = (id, s, history, last) => {
    if (last === "row") history.push({ type: "spot", right: M.spotNote(s, "192.168.1.1").right });
    else { const was = M.poisoned(s), r = M.browse(s); history.push({ type: "browse", ...r, poisoned: was, forward: s.forward, dai: s.dai }); }
  };
  const starts = [M.start(), M.spoof(M.start()).state, { ...M.spoof(M.start()).state, forward: false }, { ...M.start(), dai: true }];
  for (const t of lab("man-in-the-middle").tasks) for (const [k, s0] of starts.entries()) {
    let s = s0; const history = [];
    const p = M.planActs(t.id, s);
    for (const a of p.acts) s = run(s, history, a);
    press(t.id, s, history, p.last);
    assert.ok(M.judge(history)[t.id], `${t.id} from start ${k}`);
  }
});

test("Peel the payload: following the next operation peels every layer, and the ticked actions pass", async () => {
  const P = await import("../static/js/labs/peel.js");
  let s = P.start(), guard = 0;
  while (P.nextOp(s) && guard++ < 10) { const r = P.apply(s, P.nextOp(s)); assert.ok(r.ok, P.nextOp(s)); s = r.state; }
  const got = P.judge(s, P.RIGHT_ACTIONS);
  for (const t of lab("peel-the-payload").tasks) assert.ok(got[t.id], t.id);
});

test("Write the finding: the right answers, the last swap and the last reply meet every objective", async () => {
  const F = await import("../static/js/labs/finding.js");
  const answers = {}; for (const fs of Object.values(F.TASK_FIELDS)) for (const f of fs) answers[f] = F.rightIndex(f);
  const order = F.nearlyOrdered(F.STEPS.length), n = order.length; [order[n - 2], order[n - 1]] = [order[n - 1], order[n - 2]];
  const replies = F.DEBRIEF.map((_, q) => F.replyIndex(q));
  const got = F.judge(answers, order, replies);
  for (const t of lab("write-the-finding").tasks) assert.ok(got[t.id], t.id);
  assert.ok(!F.judge(answers, F.nearlyOrdered(n), replies).steps, "one swap is left for the learner");
});
