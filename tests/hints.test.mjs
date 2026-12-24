// Hints across the board (30 Nov): the objective ladder (static/js/labs/hints.js) and its content.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ladderHtml, nextLabel } from "../static/js/labs/hints.js";

const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
// Interactive labs whose objectives use the shared ladder. Add a kind here when its module renders ladder(t).
const LADDER_KINDS = ["bits", "mitm", "synflood", "peel", "attackpath", "finding", "pcpower", "account", "decoy", "supplier", "evidence", "parts", "raid", "cablerun", "shareperms", "cleanpc", "switchdef", "routes"];

test("the ladder shows one more step per press and ends on the answer, with no button left", () => {
  const h = ["nudge", "more", "answer"];
  assert.match(ladderHtml(h, 0, "x"), /data-hlmore="x">Hint</);
  assert.doesNotMatch(ladderHtml(h, 0, "x"), /hl-step/);
  assert.match(ladderHtml(h, 1, "x"), /<b>Hint:<\/b> nudge/);
  assert.match(ladderHtml(h, 1, "x"), />More help</);
  assert.match(ladderHtml(h, 2, "x"), />Show me the answer</);
  const all = ladderHtml(h, 3, "x");
  assert.match(all, /<b>The answer:<\/b> answer/);
  assert.doesNotMatch(all, /data-hlmore/);
  assert.equal(ladderHtml([], 0, "x"), "");
  assert.equal(ladderHtml(["<b>"], 1, "x").includes("&lt;b&gt;"), true, "escaped");
  assert.deepEqual([0, 1, 2].map(nextLabel), ["Hint", "More help", "Show me the answer"]);
});

test("every objective in a ladder lab has three hints, getting more specific, without the nudge giving the answer away", () => {
  const ls = labs.filter(l => LADDER_KINDS.includes(l.kind));
  assert.equal(new Set(ls.map(l => l.kind)).size, LADDER_KINDS.length, "every kind has a lab");
  for (const l of ls) for (const t of l.tasks) {
    assert.ok(Array.isArray(t.hints) && t.hints.length === 3, `${l.id}/${t.id}`);
    for (const h of t.hints) assert.ok(typeof h === "string" && h.length > 15 && !h.includes("—"), `${l.id}/${t.id}: ${h}`);
    assert.notEqual(t.hints[0], t.hints[2]);
    assert.ok(!t.hints[0].includes(t.hints[2]), `${l.id}/${t.id}: the nudge contains the answer`);
  }
  const np = labs.find(l => l.id === "no-picture");
  assert.equal(np.hints.length, 3);
  assert.match(np.hints[2], /memory/i);
});

test("every module that renders objectives uses the ladder", () => {
  for (const k of LADDER_KINDS) {
    const src = readFileSync(new URL(`../static/js/labs/${k}.js`, import.meta.url), "utf8");
    if (/from "\.\/labkit\.js"/.test(src)) { assert.match(src, /(objectives|bench)\(root, lab/, `${k} draws its objectives with labkit.js`); continue; }
    assert.match(src, /hintLadder\(root/, k);
    assert.match(src, /: ladder\(t\)\}/, `${k} shows the ladder on unfinished objectives`);
  }
});

test("the shared lab shell shows the ladder on the objective you're on", () => {
  const src = readFileSync(new URL("../static/js/labs/labkit.js", import.meta.url), "utf8");
  assert.match(src, /hintLadder\(root, draw, act\)/);
  assert.match(src, /on \? ladder\(t\)/);
});

test("question help: one level per press, rule-outs never strike the answer, and a shown answer is flagged", async () => {
  const { newHelp, useHelp, ruleOutLevel, revealLevel } = await import("../static/js/labs/hints.js");
  const opts = ["a", "b", "c", "d"], levels = [ruleOutLevel(opts, "c"), ruleOutLevel(opts, "c"), ruleOutLevel(opts, "c"), revealLevel()];
  const h = newHelp();
  for (const l of levels) useHelp(h, levels);
  assert.deepEqual(h.ruled, ["a", "b"], "stops when two are left");
  assert.ok(!h.ruled.includes("c"));
  assert.equal(h.reveal, true);
  assert.match(h.said[2], /Only two are left/);
  useHelp(h, levels);
  assert.equal(h.said.length, 4, "nothing past the last level");
});

test("subnetting help works the answer out step by step and never gives it before the last step", async () => {
  const { makeQuestion, subnetHints } = await import("../static/js/labs/subnet.js");
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 600; k++) {
    const q = makeQuestion(rng), h = subnetHints(q);
    assert.equal(h.length, 3);
    assert.ok(h[2].includes(q.answer), `${q.type}: the last step has the answer`);
    const early = q.type === "needs" ? [h[0]] : [h[0], h[1]];
    // Small numbers turn up inside the formulas themselves ("2^", "32 − 30"), so for those check it isn't stated as a result.
    const small = /^\d{1,2}$/.test(q.answer);
    for (const t of early) assert.ok(small ? !new RegExp(`(=|is|are) ${q.answer}([.,;]|\\s|$)`).test(t) : !new RegExp(`(^|[^\\d.])${q.answer.replace(/[./]/g, "\\$&")}($|[^\\d.])`).test(t), `${q.type} ${q.ip}/${q.prefix}: "${t}" gives away ${q.answer}`);
  }
});

test("ports, OSI, topology, corridor and wiring help say the right thing", async () => {
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  const P = await import("../static/js/labs/ports.js"), O = await import("../static/js/labs/osi.js"), T = await import("../static/js/labs/topology.js");
  const C = await import("../static/js/labs/corridor.js"), W = await import("../static/js/labs/wiring.js"), { newHelp, useHelp } = await import("../static/js/labs/hints.js");
  const protos = labs.find(l => l.id === "ports-protocols").protocols;
  for (const type of ["port", "proto", "transport", "secure"]) {
    const p = protos.find(x => type !== "secure" || x.secure), q = P.makeQuestion(protos, type, p), lv = P.portLevels(protos, q), h = newHelp();
    for (const _ of lv) useHelp(h, lv);
    assert.ok(P.PORT_NUDGE[type] && h.reveal && !h.ruled.includes(q.answer), type);
  }
  const lower = O.sortLevels({ layer: 2 }), h2 = newHelp(); useHelp(h2, lower); useHelp(h2, lower);
  assert.deepEqual(h2.ruled, [4, 5, 6, 7]);
  const topo = labs.find(l => l.id === "topologies"), tq = topo.quiz[0], tl = T.quizLevels(topo.topologies, tq), h3 = newHelp();
  for (const _ of tl) useHelp(h3, tl);
  assert.ok(!h3.ruled.includes(tq.answer) && h3.reveal);
  assert.match(h3.said[1], / is /, "a ruled-out layout says what it looks like");
  const cor = labs.find(l => l.id === "port-corridor"), host = cor.hosts[0], cl = C.hostLevels(host, cor.doors);
  assert.match(cl[2].run(), new RegExp(host.open.map(String).join(".*")));
  assert.equal(W.nextWire(Array(8).fill(null), "T568B").name, "White / Orange");
  assert.deepEqual(W.nextWire(["wo", "o", "wg", "bl", "wbl", "g", "br", "wbr"], "T568B"), { pin: 7, wire: "wbr", name: "White / Brown", wrong: true });
  assert.equal(W.nextWire(W.T568A, "T568A"), null);
  assert.match(W.wiringLevels("T568A", () => [])[2].run(), /1 White \/ Green, 2 Green/);
});
