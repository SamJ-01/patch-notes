// "Bits on the wire" (static/js/labs/bits.js) and the shared wire timing (static/js/wire.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, byteOf, encode, fromBits, wave, judge, PLACES } from "../static/js/labs/bits.js";
import { streamPos, streamLength, ease } from "../static/js/wire.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "bits-on-the-wire");

test("characters become the right ASCII numbers, hex and bits", () => {
  assert.deepEqual([byteOf("A").dec, byteOf("A").hex, byteOf("A").bin], [65, "0x41", "01000001"]);
  assert.deepEqual([byteOf("a").dec, byteOf("a").hex, byteOf("a").bin], [97, "0x61", "01100001"]);
  assert.deepEqual([byteOf("7").dec, byteOf("7").hex], [55, "0x37"]);
  assert.equal(byteOf(" ").dec, 32);
  assert.equal(byteOf("~").dec, 126);
  assert.equal(byteOf("é"), null, "not ASCII");
  assert.equal(byteOf("A").sum, "64 + 1");
});

test("upper and lower case differ by exactly the bit worth 32", () => {
  for (const c of "ABCXYZ") assert.equal(byteOf(c.toLowerCase()).dec - byteOf(c).dec, 32);
});

test("every byte reads back the same way it was built", () => {
  for (let n = 0; n < 256; n++) {
    const d = describe(n);
    assert.equal(fromBits([...d.bin].map(Number)), n);
    assert.equal(parseInt(d.hex, 16), n);
    assert.equal(d.bin.length, 8);
    assert.ok(d.ch || d.note, `${n} has a character or a note`);
  }
  assert.equal(describe(255).hex, "0xFF");
  assert.equal(describe(0).sum, "0");
  assert.match(describe(200).note, /ASCII stops at 127/);
  assert.match(describe(10).note, /new line/);
});

test("a message keeps ASCII characters in order and lists the rest once", () => {
  const r = encode("Hi é!é");
  assert.equal(r.bytes.map(b => b.ch).join(""), "Hi !");
  assert.deepEqual(r.bad, ["é"]);
  assert.deepEqual(encode("😀").bad, ["😀"], "an emoji is one character, not two halves");
});

test("the signal is high for 1, low for 0, and only changes level between different bits", () => {
  assert.equal(wave("10000001", { w: 80 }), "M0 10H10V50H20H30H40H50H60H70V10H80");
  const d = wave("01000001", { w: 80 });
  assert.ok(d.startsWith("M0 50H10V10H20V50"), d);
  assert.ok(d.endsWith("V10H80"), d);
  assert.equal((wave("11111111").match(/V/g) || []).length, 0, "all ones never drops");
});

test("objectives are met only by their own move", () => {
  assert.deepEqual(judge([]), { send: false, upper: false, lower: false, digit: false, full: false });
  assert.equal(judge([{ type: "send", bytes: [] }]).send, false);
  assert.equal(judge([{ type: "send", bytes: [72, 105] }]).send, true);
  const j = judge([65, 97, 55, 255].map(dec => ({ type: "byte", dec })));
  assert.deepEqual(j, { send: false, upper: true, lower: true, digit: true, full: true });
  assert.equal(judge([{ type: "send", bytes: [65] }]).upper, false, "sending A isn't building it by hand");
});

test("the lab's tasks match the rules, and each says why", () => {
  assert.ok(lab, "bits-on-the-wire is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  for (const t of lab.tasks) assert.ok(t.why && t.why.length > 30, t.id);
  assert.match(lab.simplification, /UTF-8/);
  assert.equal(PLACES.reduce((a, b) => a + b), 255);
});

test("wire timing: items leave in turn, arrive in turn, and a stream ends when the last arrives", () => {
  const o = { ms: 900, gap: 150 };
  assert.equal(streamPos(0, 0, o), 0);
  assert.equal(streamPos(1, 100, o), null, "the second hasn't left yet");
  assert.equal(streamPos(0, 900, o), 1);
  assert.equal(streamPos(7, streamLength(8, o), o), 1, "the last arrives exactly at the end");
  assert.ok(streamPos(7, streamLength(8, o) - 1, o) < 1);
  assert.equal(streamLength(0, o), 0);
  assert.deepEqual([ease(0), ease(0.5), ease(1)], [0, 0.5, 1]);
});
