// "Which way out?" (static/js/labs/routes.js): longest prefix, distance, metric, and a backup that floats.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHOICES, PLAN, QUESTIONS, START, TABLE, answer, best, inNet, judge, keyOf, line, pick, picture, send, tables } from "../static/js/labs/routes.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "which-way-out");

test("the longest matching prefix wins, whatever the numbers say", () => {
  assert.equal(pick(TABLE, "10.20.5.9").net, "10.20.5.0/24"); assert.equal(pick(TABLE, "10.20.6.9").net, "10.20.0.0/16");
  assert.equal(pick(TABLE, "192.0.2.80").net, "0.0.0.0/0"); assert.equal(inNet("10.20.255.255", "10.20.0.0/16"), true); assert.equal(inNet("10.21.0.0", "10.20.0.0/16"), false);
});
test("distance comes before metric", () => { assert.equal(answer("distance").code, "D"); assert.equal(answer("metric").metric, 21); assert.equal(best([{ ad: 110, metric: 1 }, { ad: 90, metric: 9999 }]).ad, 90); });
test("every choice in every question has its own explanation, and only one is right", () => {
  for (const [q, v] of Object.entries(QUESTIONS)) { const keys = v.rows.map(r => keyOf(q, r)); assert.equal(new Set(keys).size, keys.length); for (const k of keys) assert.ok(v.why[k]?.length > 15, `${q} ${k}`); assert.ok(keys.includes(keyOf(q, answer(q)))); }
});
test("a plain static backup takes over a working link; a floating one waits", () => {
  assert.equal(send({ ...START, r1: "one" }).state, "uneven"); assert.equal(send({ ...START, r1: "float" }).state, "main");
  assert.equal(send({ ...START, fibre: "cut" }).state, "isp"); assert.equal(send({ ...START, fibre: "cut", r1: "float" }).state, "oneway"); assert.equal(send({ ...START, fibre: "cut", r1: "float", r2: "float" }).state, "saved");
});
test("an unused address loops until Null0 catches it, and real addresses still work", () => {
  assert.equal(send({ ...START, to: "empty" }).state, "loop"); assert.equal(send({ ...START, to: "empty", drop: "on" }).state, "null"); assert.equal(send({ ...START, drop: "on" }).state, "main");
});
test("tables look like show ip route and hold one route a network", () => {
  assert.equal(line(tables(START).r1[2]), "O IA     10.20.0.0/16 [110/11] via 10.0.12.2, 2d03h, GigabitEthernet0/1");
  assert.equal(line(TABLE[0]), "S*       0.0.0.0/0 [1/0] via 198.51.100.1");
  for (const fibre of ["up", "cut"]) for (const to of ["till", "empty"]) for (const r1 of Object.keys(CHOICES.r1.options)) for (const r2 of ["none", "float"]) for (const drop of ["none", "on"]) {
    const c = { fibre, to, r1, r2, drop }, t = tables(c), r = send(c); for (const x of [t.r1, t.r2]) assert.equal(new Set(x.map(y => y.net)).size, x.length); assert.ok(r.said.text); assert.doesNotMatch(picture(c, r), /undefined|NaN/);
  }
});
test("the guided route meets the building objectives with its last packet", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge([], [])));
  for (const [id, p] of Object.entries(PLAN)) { assert.equal(judge([], p.map(send))[id], true, id); assert.equal(judge([], p.slice(0, -1).map(send))[id], false, id); }
  assert.equal(judge([], [send({ ...START, r1: "one", r2: "float" }), send({ ...START, r1: "one", r2: "float", fibre: "cut" })]).backup, false, "a backup that's always in use isn't a backup");
});
