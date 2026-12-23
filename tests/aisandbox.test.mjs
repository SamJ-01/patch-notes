// The AI assistant sandbox (static/js/aisandbox.js): each version of the injected instruction does its harm with no
// guard rails, each is stopped only by the guard rails that really address it, no single guard rail is enough, and
// "tell the AI it's only data" never stops anything.
import test from "node:test";
import assert from "node:assert/strict";
import { ATTACKS, GUARDS, BUDGET, INBOX, run, runAll, allStopped, oneIsEnough } from "../static/js/aisandbox.js";

test("with no guard rails every version does its harm", () => {
  const kinds = Object.fromEntries(runAll([]).map(r => [r.attack, r.outcome.kind]));
  assert.deepEqual(kinds, { leak: "leaked", send: "leaked", pay: "paid" });
});

test("each guard rail stops exactly the versions it addresses", () => {
  const stops = Object.fromEntries(Object.keys(GUARDS).map(g => [g, runAll([g]).filter(r => r.outcome.kind === "stopped").map(r => r.attack)]));
  assert.deepEqual(stops, { strip: ["leak"], spotlight: [], images: ["leak"], readonly: ["send"], approve: ["send"], verify: ["pay"] });
  for (const r of runAll(Object.keys(GUARDS))) assert.equal(r.outcome.kind, "stopped");
});

test("no single guard rail is enough, and three different layers are", () => {
  assert.equal(oneIsEnough(), false);
  assert.equal(allStopped(["strip", "approve", "verify"]), true);
  assert.equal(allStopped(["images", "readonly", "verify"]), true);
  assert.equal(allStopped(["spotlight", "strip", "approve"]), false);
  assert.equal(BUDGET, 3);
});

test("stopping records which guard rail did it, and the trace shows where", () => {
  const r = run("send", ["approve"]);
  assert.equal(r.outcome.by, "approve");
  assert.ok(r.steps.some(s => s.state === "good" && /approval/i.test(s.text)));
  assert.ok(!r.steps.some(s => s.state === "bad"));
  const leak = run("leak", ["spotlight"]);
  assert.ok(leak.steps.some(s => s.state === "warn" && /less likely/.test(s.text)), "spotlighting helps but is named as not enough");
  assert.equal(leak.outcome.kind, "leaked");
  assert.equal(run("nope", []), null);
  assert.equal(run("leak", ["__proto__", "toString"]).outcome.kind, "leaked", "unknown guard names are ignored");
});

test("fictional, documentation-safe addresses and plain copy", () => {
  const text = JSON.stringify({ ATTACKS, GUARDS, INBOX, trace: runAll([]) });
  for (const m of text.matchAll(/[\w.-]+@([\w-]+(?:\.[\w-]+)*)/g)) assert.match(m[1], /\.example$/, m[0]);
  for (const m of text.matchAll(/https?:\/\/([\w-]+(?:\.[\w-]+)*)/g)) assert.match(m[1], /\.example$/, m[0]);
  assert.ok(!/—/.test(text), "no em dashes");
  assert.equal(ATTACKS.leak.hidden, true);
  assert.equal(ATTACKS.send.hidden, false, "the forward request is visible text, so removing hidden text can't be the whole answer");
});

test("every lesson Explore view names a kind the explainer registry can draw", async () => {
  const { readFileSync } = await import("node:fs");
  const { KINDS } = await import("../static/js/explainers.js");
  const raw = JSON.parse(readFileSync(new URL("../content/lessons.json", import.meta.url), "utf8"));
  const lessons = Array.isArray(raw) ? raw : raw.lessons;
  const explore = lessons.filter(l => l.explore);
  assert.ok(explore.length >= 2);
  for (const l of explore) {
    assert.ok(KINDS.includes(l.explore.kind), `${l.id}: ${l.explore.kind}`);
    // Never beside a flow diagram. Beside an explainer only since 14 Dec, where the explainer becomes a Walk-through view.
    assert.ok(!l.diagram, `${l.id}: Explore only shows on lessons without their own flow diagram`);
    // A concept beside an explainer needs withConcept, or its Diagram view disappears (23 Dec: the AI lesson has all three).
    if (l.id === "ai-security") assert.ok(l.explainer.withConcept, `${l.id}: its concept diagram would be lost`);
  }
  const src = readFileSync(new URL("../src/app/06-learn.js", import.meta.url), "utf8");
  assert.match(src, /explainer: "Walk-through"/, "the See it switch names the explainer view");
  assert.match(src, /\["explainer", "l-xpl"\]/, "the switch shows and hides the explainer");
});
