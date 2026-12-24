// "Lock down the switch" (static/js/labs/switchdef.js): which setting stops which attack, and what it breaks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATTACKS, CHOICES, PLAN, START, config, judge, picture, run } from "../static/js/labs/switchdef.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "lock-the-switch");

test("the guided set-up meets its objective, and the start doesn't", () => {
  assert.deepEqual(lab.tasks.map(t => t.id), Object.keys(judge([])));
  assert.ok(Object.values(judge([])).every(v => !v), "nothing is met before a test");
  for (const t of lab.tasks) assert.equal(judge([run({ ...START, ...PLAN[t.id] })])[t.id], true, t.id);
});

test("as it came, every attack works; with the whole set, none does and users are fine", () => {
  for (const attack of Object.keys(ATTACKS)) { assert.equal(run({ ...START, attack }).attack, "bad", attack); const r = run({ ...PLAN.all, attack }); assert.ok(r.ok && r.all, attack); }
});
test("each setting stops its own attack and no other", () => {
  const base = { ...START, mode: "vlan" }, one = { flood: { sec: "two" }, hop: {}, dhcp: { snoop: "trust" }, arp: { snoop: "trust", dai: "on" }, plug: { nac: "on" } };
  for (const [a, set] of Object.entries(one)) for (const attack of Object.keys(ATTACKS)) {
    const stops = run({ ...base, ...set, attack }).attack === "good", expected = attack === a || attack === "hop" || (a === "arp" && attack === "dhcp");
    assert.equal(stops, expected, `${a} setting against ${attack}`);
  }
});
test("set wrongly, a defence breaks the office", () => {
  assert.equal(run({ ...PLAN.flood, sec: "one" }).users, false);
  assert.equal(run({ ...PLAN.dhcp, snoop: "bare" }).users, false);
  assert.equal(run({ ...PLAN.arp, snoop: "off" }).users, false);
  assert.equal(run({ ...PLAN.hop, mode: "access" }).attack, "bad", "a double tag still gets in from the native VLAN");
});
test("IOS refuses port security and 802.1X on a port that can trunk", () => {
  const r = run({ ...PLAN.all, mode: "auto" }); assert.deepEqual([r.c.sec, r.c.nac], ["off", "off"]); assert.match(r.rows[2].text, /port security and 802\.1X/);
  assert.doesNotMatch(config({ ...PLAN.all, mode: "auto" }), /port-security|dot1x/);
});
test("the commands follow the settings", () => {
  const t = config(PLAN.all);
  for (const c of ["ip dhcp snooping vlan 10", "ip arp inspection vlan 10", " switchport nonegotiate", " switchport port-security maximum 2", " switchport trunk native vlan 999", " ip dhcp snooping trust", " authentication port-control auto"]) assert.ok(t.split("\n").includes(c), c);
  assert.doesNotMatch(config({ ...PLAN.all, snoop: "bare" }), /snooping trust/);
  for (const a of Object.keys(CHOICES.attack.options)) assert.doesNotMatch(picture({ ...START, attack: a }, run({ ...START, attack: a })), /undefined|NaN/);
});
