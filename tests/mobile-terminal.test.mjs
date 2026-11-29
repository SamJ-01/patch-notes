import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/site.css", import.meta.url), "utf8");

test("mobile terminal command input uses 16px text to prevent iOS focus zoom", () => {
  assert.match(css, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.term-in,\s*\.term-in input\s*\{\s*font-size:\s*16px;/);
});
