// "Peel the payload" (static/js/labs/peel.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build, start, apply, judge, asText, asHex, reverse, ACTIONS, URL_FOUND } from "../static/js/labs/peel.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "peel-the-payload");
const RIGHT = ["b64", "utf16", "b64", "utf8", "rev"];
const peel = (ops, s = start()) => ops.reduce((acc, op) => apply(acc, op).state, s);

test("the payload really decodes: each layer is the one inside it, encoded", () => {
  const { outer, middle, inner } = build();
  const enc = outer.match(/-EncodedCommand (\S+)$/)[1];
  assert.equal(Buffer.from(enc, "base64").toString("utf16le"), middle, "-EncodedCommand is Base64 of UTF-16LE");
  const b = middle.match(/FromBase64String\('([^']+)'\)/)[1];
  assert.equal(Buffer.from(b, "base64").toString("utf8"), inner);
  const hidden = inner.match(/\$u = '([^']+)'/)[1];
  assert.equal(reverse(hidden), URL_FOUND);
  assert.ok(!outer.includes("203.0.113") && !middle.includes("203.0.113") && !inner.includes("http://"), "the address never appears forwards before the last step");
  assert.match(URL_FOUND, /^http:\/\/203\.0\.113\./, "a documentation range");
});

test("the right recipe peels all five steps and ends on the address", () => {
  let s = start();
  for (const [i, op] of RIGHT.entries()) {
    const r = apply(s, op);
    assert.equal(r.ok, true, `step ${i + 1}: ${op}`);
    s = r.state;
  }
  assert.deepEqual([s.stage, s.value.data, s.trail], [5, URL_FOUND, RIGHT]);
  assert.equal(apply(s, "rev").ok, false, "nothing left to peel");
});

test("UTF-16LE bytes show a dot between letters before decoding; hex shows the zero bytes", () => {
  const s = peel(["b64"]);
  assert.equal(s.value.kind, "bytes");
  assert.ok(asText(s.value.data).startsWith("I·E·X· ·(·"), asText(s.value.data).slice(0, 12));
  assert.equal(asHex(s.value.data, 4), "49 00 45 00");
  const s8 = peel(["b64", "utf16", "b64"]);
  assert.ok(asText(s8.value.data).startsWith("$u = '"), "UTF-8 bytes read straight through");
});

test("each wrong operation leaves the state alone and explains itself", () => {
  const s0 = start();
  for (const op of ["utf16", "utf8", "rev"]) { const r = apply(s0, op); assert.equal(r.ok, false); assert.equal(r.state, s0); assert.ok(r.note.length > 20, op); }
  assert.match(apply(peel(["b64"]), "utf8").note, /pairs: UTF-16LE/);
  assert.match(apply(peel(["b64", "utf16", "b64"]), "utf16").note, /Try UTF-8/);
  assert.match(apply(peel(["b64"]), "b64").note, /already bytes/);
});

test("objectives: each layer, then the right actions and only those", () => {
  assert.deepEqual(judge(start(), []), { first: false, second: false, url: false, act: false });
  assert.equal(judge(peel(RIGHT.slice(0, 2)), []).first, true);
  assert.equal(judge(peel(RIGHT.slice(0, 4)), []).second, true);
  const end = peel(RIGHT), right = ACTIONS.filter(a => a.right).map(a => a.id);
  assert.equal(judge(end, right).act, true);
  assert.equal(judge(end, [...right, "b64"]).act, false, "blocking the Base64 is a weak indicator");
  assert.equal(judge(end, right.slice(1)).act, false, "all three are needed");
  assert.equal(judge(peel(RIGHT.slice(0, 4)), right).act, false, "not before the address is found");
  for (const a of ACTIONS) assert.ok(a.note.length > 30, a.id);
});

test("the lab's tasks match the rules and each says why", () => {
  assert.ok(lab, "peel-the-payload is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge(start(), [])).sort());
  for (const t of lab.tasks) assert.ok(t.why.length > 30, t.id);
  assert.match(lab.simplification, /4104/);
});
