// The OSI lab's wire step (static/js/labs/osi.js bitsOf): the bits shown are the real ASCII bits of the request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bitsOf } from "../static/js/labs/osi.js";

test("bitsOf gives each character's eight ASCII bits, most significant first", () => {
  assert.equal(bitsOf("G"), "01000111");
  assert.equal(bitsOf("GE"), "0100011101000101");
  assert.equal(bitsOf("GET").length, 24);
  assert.equal(bitsOf(""), "");
});
