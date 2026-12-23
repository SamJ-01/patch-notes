// "The file nobody should open" (static/js/labs/decoy.js): the honeytoken lab's rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHOICES, START, PLAN, MOVES, VERDICT, clean, replay, judge, picture } from "../static/js/labs/decoy.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "decoy-file");
const all = Object.keys(CHOICES).reduce((list, k) => list.flatMap(c => Object.keys(CHOICES[k].options).map(v => ({ ...c, [k]: v }))), [{}]);

test("only a tempting name, on the server, gets the attacker to open it", () => {
  for (const c of all) assert.equal(replay(c).opened, c.name === "tempt" && c.place !== "local", JSON.stringify(c));
});

test("ignoring the stolen account everywhere hides the attacker; ignoring it only from the backup server doesn't", () => {
  const at = ignore => replay({ ...PLAN.bait, ignore });
  assert.deepEqual([at("none").falseAlarms, at("none").seen], [5, true]);
  assert.deepEqual([at("account").falseAlarms, at("account").seen], [0, false]);
  assert.deepEqual([at("pair").falseAlarms, at("pair").seen], [0, true]);
  assert.equal(at("account").outcome, "missed");
  assert.equal(at("none").outcome, "buried");
  assert.equal(at("pair").outcome, "clean");
});

test("a real password in the decoy always does harm, and a made-up login is a second chance", () => {
  for (const c of all) { const r = replay(c); assert.equal(r.outcome === "harm", r.opened && c.inside === "real"); assert.ok(VERDICT[r.outcome]); }
  assert.equal(replay({ ...PLAN.second, ignore: "account" }).outcome, "late");
  assert.ok(judge([replay({ ...PLAN.tune, inside: "real" })]).tune === false, "a decoy that works for the thief doesn't count");
});

test("every set-up that catches the attacker cleanly is one the lab would recommend", () => {
  for (const c of all.filter(x => replay(x).outcome === "clean")) assert.deepEqual([c.name, c.place, c.ignore], ["tempt", "it", "pair"]);
});

test("each objective needs its own run, and the guided route meets them all", () => {
  assert.ok(Object.values(judge([])).every(v => !v));
  assert.ok(Object.values(judge([replay(START)], ["contain"])).every(v => !v), "the opening set-up meets nothing");
  for (const [id, cfg] of Object.entries(PLAN)) assert.ok(judge([replay(cfg)])[id], id);
  assert.equal(judge([replay(PLAN.tune)], ["open", "look", "remove"]).respond, false);
  assert.equal(judge([replay(PLAN.tune)], ["contain"]).respond, true);
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
});

test("every wrong first move says why, and only one is right", () => {
  assert.deepEqual(Object.keys(MOVES).filter(k => MOVES[k].right), ["contain"]);
  for (const m of Object.values(MOVES)) assert.ok(m.text.length > 40);
});

test("made-up settings fall back to real ones, and the picture says what happened", () => {
  assert.deepEqual(clean({ name: "constructor", place: "<b>", inside: null }), START);
  assert.match(picture(PLAN.tune, replay(PLAN.tune)), /0 false alarms, and the attacker on PC-07 was caught/);
  assert.match(picture(PLAN.cost, replay(PLAN.cost)), /nothing about the attacker/);
});
