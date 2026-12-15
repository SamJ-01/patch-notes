// Move to another device (static/js/move.js): the record survives the trip, damaged links are refused, the QR code
// only appears when it can be scanned, and the confirm screen counts what each side holds.
import test from "node:test";
import assert from "node:assert/strict";
import { encode, decode, movePayload, moveLink, qrSvg, qrPixels, summary, QR_MAX_MODULES, LOG_KEPT, MIN_PX } from "../static/js/move.js";
import qrcode from "../static/js/vendor/qrcode.js";

const P = { xp: 420, done: { networking: "2026-12-01", phishing: "2026-12-02" }, labs: { vlans: "2026-12-03" }, agency: { "shift-01": { d: "2026-12-04", best: 9, total: 10, own: true } },
  paths: {}, exam: { "np-1": { r: 2, w: 0, last: 1 } }, log: Array.from({ length: 40 }, (_, i) => ({ d: "2026-12-05", why: "Lab " + i, n: 30 })), note: "Café ✓" };

test("a move code round-trips the record, with the XP history cut to what the You page shows", async () => {
  const code = await encode(movePayload(P));
  assert.match(code, /^1[A-Za-z0-9_-]+$/, "compressed, URL-safe, no padding");
  const back = await decode(code);
  assert.equal(back.app, "patch-notes"); assert.equal(back.version, 1);
  assert.deepEqual(back.progress.done, P.done); assert.equal(back.progress.note, "Café ✓", "non-ASCII survives");
  assert.equal(back.progress.log.length, LOG_KEPT); assert.equal(back.progress.log[0].why, "Lab 0", "newest first, as saved");
  assert.equal(P.log.length, 40, "the device's own record is left alone");
});

test("the uncompressed form opens too", async () => {
  const plain = "0" + Buffer.from(JSON.stringify({ app: "patch-notes", version: 1, progress: { xp: 5 } })).toString("base64url");
  assert.equal((await decode(plain)).progress.xp, 5);
});

test("damaged or foreign links are refused, never half-read", async () => {
  const code = await encode(movePayload(P));
  for (const bad of ["", "1", "2abc", "1@@@", code.slice(0, code.length / 2), "1" + "A".repeat(40), "0" + Buffer.from("not json").toString("base64url")])
    await assert.rejects(decode(bad), `refused: ${bad.slice(0, 12)}`);
});

test("the link keeps the page and replaces any hash", () => {
  assert.equal(moveLink("https://example.com/", "1abc"), "https://example.com/#move/1abc");
  assert.equal(moveLink("https://example.com/app/#progress", "1abc"), "https://example.com/app/#move/1abc");
});

test("a QR code is drawn only when it's small enough to scan from a screen", async () => {
  const link = moveLink("https://patchnoteslab.com/", await encode(movePayload(P)));
  const q = qrSvg(link);
  assert.ok(q, "a light record fits"); assert.ok(q.modules <= QR_MAX_MODULES);
  assert.match(q.svg, /^<svg class="mv-qrsvg" viewBox="0 0 (\d+) \1" role="img" aria-label="QR code"/);
  assert.match(q.svg, /fill="#fff".*fill="#000"/, "dark on white in either theme");
  // The drawing is the library's matrix, module for module (offset by the 4-module quiet zone).
  const ref = qrcode(0, "L"); ref.addData(link, "Byte"); ref.make();
  const dark = (q.svg.match(/M\d+ \d+h1/g) || []).length;
  let want = 0; for (let r = 0; r < ref.getModuleCount(); r++) for (let c = 0; c < ref.getModuleCount(); c++) want += ref.isDark(r, c) ? 1 : 0;
  assert.equal(dark, want);
  assert.equal(qrSvg("https://patchnoteslab.com/#move/1" + "x".repeat(2200)), null, "too big to scan");
  assert.equal(qrSvg("y".repeat(4000)), null, "bigger than any QR code holds");
});

test("the confirm screen counts each side", () => {
  assert.deepEqual(summary(P), { xp: 420, lessons: 2, labs: 1, shifts: 1, paths: 0, questions: 1 });
  assert.deepEqual(summary(null), { xp: 0, lessons: 0, labs: 0, shifts: 0, paths: 0, questions: 0 });
});

test("each module is a whole number of pixels, at least three, or there's no code", () => {
  assert.equal(qrPixels(29, 300), 37 * 8);
  assert.equal(qrPixels(85, 300), 93 * 3);
  assert.equal(qrPixels(93, 300), 0, "too dense for a phone-width panel");
  assert.equal(qrPixels(93, 300, 2), 101 * 2, "a 2x phone screen can take two CSS pixels a module");
  assert.equal(qrPixels(133, 420), 0); assert.equal(qrPixels(129, 420), 137 * 3);
  for (let n = 21; n <= 177; n += 4) for (const room of [280, 320, 420]) { const px = qrPixels(n, room); assert.ok(px === 0 || (px % (n + 8) === 0 && px / (n + 8) >= MIN_PX && px <= room)); }
});
