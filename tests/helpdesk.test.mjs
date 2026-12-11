// The service desk labs (static/js/labs/helpdesk.js): the rules, and every ticket in content/labs.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { priority, act, replay, fresh, grade, report, model, modelWords, p1First, LEVELS, reopen } from "../static/js/labs/helpdesk.js";

const LABS = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).filter(l => l.kind === "helpdesk");
const run = (lab, acts, state = fresh(lab)) => acts.reduce((s, a) => act(lab, s, a).state, state);

test("there is a lab for each of the three lines", () => {
  assert.deepEqual(LABS.map(l => l.line).sort(), [1, 2, 3]);
  const src = readFileSync(new URL("../static/js/labs/helpdesk.js", import.meta.url), "utf8");
  for (const l of LABS) assert.ok(src.includes(`id: "${l.id}"`), `the line ladder links ${l.id}`);
});

test("priority follows the impact x urgency matrix", () => {
  assert.equal(priority("high", "high"), 1);
  assert.equal(priority("high", "medium"), 2);
  assert.equal(priority("medium", "high"), 2);
  assert.equal(priority("medium", "medium"), 3);
  assert.equal(priority("low", "high"), 3);
  assert.equal(priority("high", "low"), 3);
  assert.equal(priority("low", "medium"), 4);
  assert.equal(priority("low", "low"), 4);
  assert.equal(priority("", "high"), 0);
  assert.equal(priority("toString", "high"), 0);
});

for (const lab of LABS) {
  test(`${lab.id}: every ticket is well formed`, () => {
    const teams = new Set(lab.teams.map(t => t.id)), incidents = new Set((lab.incidents || []).map(i => i.id));
    assert.ok(lab.intro && lab.simplification && lab.org && lab.start && lab.wrap);
    assert.ok(lab.tickets.length >= 3);
    for (const t of lab.tickets) {
      const where = `${lab.id}/${t.id}`, c = t.close;
      assert.ok(t.ref && t.title && t.says && t.user?.name && t.debrief, `${where}: ref, title, says, user, debrief`);
      assert.ok(LEVELS.includes(t.priority.impact) && LEVELS.includes(t.priority.urgency) && t.priority.why, `${where}: priority with a why`);
      assert.ok((t.hints || []).length >= 2, `${where}: at least two hints`);
      const steps = [...(t.asks || []), ...(t.looks || []), ...(t.acts || [])];
      const facts = new Set(steps.flatMap(s => s.facts || []));
      for (const f of facts) assert.ok(Object.hasOwn(t.facts, f), `${where}: fact ${f} has a label`);
      for (const f of c.need || []) assert.ok(facts.has(f), `${where}: needed fact ${f} can be found`);
      for (const s of steps) for (const f of s.needs || []) assert.ok(facts.has(f), `${where}: ${s.id} needs ${f}, which can be found`);
      for (const a of [...(c.must || []), ...(c.mustNot || [])]) assert.ok((t.acts || []).some(x => x.id === a), `${where}: ${a} is an action`);
      for (const a of c.mustNot || []) assert.ok(t.acts.find(x => x.id === a).bad, `${where}: ${a} says why not`);
      for (const a of c.must || []) assert.ok(t.acts.find(x => x.id === a).why, `${where}: ${a} says why`);
      for (const s of t.asks || []) assert.ok(s.q && s.a, `${where}: ${s.id} has a question and an answer`);
      for (const s of t.looks || []) assert.ok(s.label && s.out, `${where}: ${s.id} has output`);
      for (const s of t.acts || []) assert.ok(s.label && (s.out || s.refused || (Number(s.line) || 1) > lab.line), `${where}: ${s.id} has a result`);
      assert.equal(c.replies.filter(r => r.ok).length, 1, `${where}: one good reply`);
      for (const r of c.replies.filter(r => !r.ok)) assert.ok(r.note, `${where}: a weaker reply says why`);
      if (c.outcome === "resolve") assert.ok(c.causes.some(x => x.id === c.cause) && c.causes.length >= 3, `${where}: the cause is one of 3+`);
      if (c.outcome === "escalate") assert.ok(teams.has(c.team), `${where}: escalates to a real team`);
      if (c.outcome === "link") assert.ok(incidents.has(c.link), `${where}: links a real incident`);
      // Public IP addresses in the evidence come from the documentation ranges.
      const text = JSON.stringify(t);
      for (const [, version, ip] of text.matchAll(/(version: )?\b(\d{1,3}(?:\.\d{1,3}){3})\b/g)) {
        if (version) continue;  // a file version (6.2.0.114), not an address
        if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.|255\.|0\.)/.test(ip)) continue;
        assert.ok(/^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(ip), `${where}: ${ip} is a documentation address`);
      }
    }
  });

  test(`${lab.id}: a perfect run of every ticket scores full marks`, () => {
    let state = fresh(lab);
    // The P1 first, then the rest in queue order.
    const order = [...lab.tickets].sort((a, b) => priority(a.priority.impact, a.priority.urgency) - priority(b.priority.impact, b.priority.urgency));
    for (const t of order) {
      for (const a of model(lab, t.id)) {
        const r = act(lab, state, a);
        assert.ok(r.state !== state || a[0] === "open", `${lab.id}/${t.id}: model step ${JSON.stringify(a)} was accepted (${r.text})`);
        assert.notEqual(r.ok, false, `${lab.id}/${t.id}: ${JSON.stringify(a)}: ${r.text}`);
        state = r.state;
      }
      const g = grade(lab, state, t.id);
      assert.equal(g.score, g.total, `${lab.id}/${t.id}: ${g.checks.filter(c => !c.ok).map(c => c.label).join(" | ")}`);
      assert.ok(modelWords(lab, t.id).length >= 3);
    }
    const r = report(lab, state);
    assert.ok(r.done);
    assert.equal(r.score, r.total);
  });

  test(`${lab.id}: closing straight away, without finding anything out, never scores full marks`, () => {
    for (const t of lab.tickets) {
      const c = t.close;
      const s = run(lab, [["open", t.id], ["impact", t.id, t.priority.impact], ["urgency", t.id, t.priority.urgency],
        ["close", t.id, { outcome: c.outcome, cause: c.cause, team: c.team, link: c.link, include: c.need, reply: c.replies.findIndex(r => r.ok) }]]);
      const g = grade(lab, s, t.id);
      assert.ok(g && g.score < g.total, `${lab.id}/${t.id}: guessing the close should lose marks`);
    }
  });
}

test("steps beyond your line are refused and noted, and blocked steps wait for their facts", () => {
  const lab = LABS.find(l => l.line === 1);
  const t = lab.tickets.find(t => t.acts.some(a => (Number(a.line) || 1) > 1));
  const high = t.acts.find(a => (Number(a.line) || 1) > 1);
  const r = act(lab, fresh(lab), ["do", t.id, high.id]);
  assert.equal(r.ok, false);
  assert.match(r.text, /line|rights/);
  assert.deepEqual(r.state.t[t.id].did, []);
  assert.deepEqual(r.state.t[t.id].tried, [high.id]);
  const gated = lab.tickets.flatMap(x => x.acts.filter(a => a.needs?.length && (Number(a.line) || 1) === 1).map(a => [x, a]))[0];
  const start = fresh(lab), b = act(lab, start, ["do", gated[0].id, gated[1].id]);
  assert.equal(b.ok, false);
  assert.ok(b.text);
  assert.equal(b.state, start, "a blocked step changes nothing");
});

test("risky questions and wrong steps cost marks and say why", () => {
  const lab = LABS.find(l => l.line === 1);
  const t = lab.tickets.find(t => t.asks.some(a => a.flag) && t.close.mustNot?.length);
  const flagged = t.asks.find(a => a.flag), wrong = t.close.mustNot[0];
  const plan = model(lab, t.id);
  const close = plan.pop();
  const s = run(lab, [...plan, ["ask", t.id, flagged.id], ["do", t.id, wrong], close]);
  const g = grade(lab, s, t.id);
  const bad = g.checks.filter(c => !c.ok);
  assert.equal(bad.length, 2);
  assert.ok(bad.every(c => c.note));
});

test("the P1 must be the next ticket closed once it's been seen", () => {
  const lab = LABS.find(l => l.line === 1);
  const p1 = lab.tickets.find(t => priority(t.priority.impact, t.priority.urgency) === 1);
  const other = lab.tickets.find(t => t !== p1);
  assert.equal(p1First(lab, fresh(lab)), false);
  const late = run(lab, [["open", p1.id], ...model(lab, other.id), ...model(lab, p1.id)]);
  assert.equal(p1First(lab, late), false);
  const good = run(lab, [...model(lab, other.id), ...model(lab, p1.id)]);
  assert.equal(p1First(lab, good), true);
});

test("replay rebuilds the desk and drops what a learner couldn't have done", () => {
  const lab = LABS.find(l => l.line === 1);
  const t = lab.tickets[0];
  const plan = model(lab, t.id);
  const tampered = [["do", t.id, t.close.must[0]], ...plan, ["close", t.id, plan.at(-1)[2]], ["ask", "nope", "x"], "junk", ["constructor", t.id]];
  const { state, acts } = replay(lab, tampered);
  const g = grade(lab, state, t.id);
  assert.equal(g.score, g.total);
  assert.equal(acts.length, plan.length);
  assert.deepEqual(replay(lab, "not a list").acts, []);
  // A hand-edited close never throws: a note that isn't a list is read as an empty note.
  const close = plan.at(-1)[2];
  for (const include of ["abc", { 0: "x" }, 5, null]) {
    const r = replay(lab, [...plan.slice(0, -1), ["close", t.id, { ...close, include }]]);
    assert.deepEqual(r.state.t[t.id].closed.include, [], String(include));
  }
  for (const arg of [null, 5, "close", []]) assert.doesNotThrow(() => replay(lab, [...plan.slice(0, -1), ["close", t.id, arg]]));
});

test("closing needs a priority, an outcome, its detail and a reply; the note keeps only facts found", () => {
  const lab = LABS.find(l => l.line === 1);
  const t = lab.tickets.find(t => t.close.outcome === "escalate");
  let s = run(lab, [["open", t.id]]);
  assert.match(act(lab, s, ["close", t.id, { outcome: "escalate", team: t.close.team, reply: 0 }]).text, /priority/i);
  s = run(lab, [["impact", t.id, "low"], ["urgency", t.id, "low"]], s);
  assert.match(act(lab, s, ["close", t.id, { outcome: "escalate", reply: 0 }]).text, /team/i);
  assert.match(act(lab, s, ["close", t.id, { outcome: "escalate", team: t.close.team }]).text, /tell/i);
  const r = act(lab, s, ["close", t.id, { outcome: "escalate", team: t.close.team, include: t.close.need, reply: 0 }]);
  assert.deepEqual(r.state.t[t.id].closed.include, []);
  assert.equal(act(lab, r.state, ["ask", t.id, t.asks[0].id]).ok, false);
});

test("one ticket can be worked again without touching the others", () => {
  for (const lab of LABS) {
    const all = lab.tickets.flatMap(t => model(lab, t.id));
    const before = replay(lab, all), [a] = lab.tickets;
    const { state, acts } = reopen(lab, before.acts, a.id);
    assert.equal(state.t[a.id], undefined, `${lab.id}: ${a.ref} starts again`);
    assert.ok(acts.every(x => x[1] !== a.id));
    for (const t of lab.tickets.slice(1)) assert.deepEqual(grade(lab, state, t.id), grade(lab, before.state, t.id), `${lab.id}: ${t.ref} keeps its marks`);
    assert.equal(report(lab, state).done, false);
    const again = replay(lab, [...acts, ...model(lab, a.id)]).state;
    const g = grade(lab, again, a.id);
    assert.equal(g.score, g.total, `${lab.id}: ${a.ref} can be redone in full`);
    assert.ok(state.clock < before.state.clock, "its time comes off the clock");
    assert.deepEqual(reopen(lab, before.acts, "nope").acts, before.acts);
    assert.deepEqual(reopen(lab, "junk", a.id).acts, []);
  }
});
