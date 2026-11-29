import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSystemState, evaluateSystem, testSystemAccess } from "../static/js/build/system.js";

test("new workstations start with six deliberate configuration gaps", () => {
  const state = createSystemState();
  assert.equal(evaluateSystem(state).filter(item => item.done).length, 0);
});

test("the intended secure configuration satisfies all six objectives", () => {
  const state = createSystemState();
  state.users.guest = false;
  state.services.firewall = true;
  state.services.defender = true;
  state.services.remote = false;
  state.files.incident.analyst = "read";
  state.files.payroll.analyst = "none";
  assert.equal(evaluateSystem(state).filter(item => item.done).length, 6);
});

test("read-only access permits reading but denies writing", () => {
  const state = createSystemState();
  state.files.incident.analyst = "read";
  assert.equal(testSystemAccess(state, "analyst", "incident", "read").allowed, true);
  assert.equal(testSystemAccess(state, "analyst", "incident", "write").allowed, false);
});

test("disabled accounts cannot access files even when a permission exists", () => {
  const state = createSystemState();
  state.users.guest = false;
  assert.equal(testSystemAccess(state, "guest", "briefing", "read").allowed, false);
});

test("unknown files and missing permissions default to denied", () => {
  const state = createSystemState();
  assert.equal(testSystemAccess(state, "analyst", "missing.txt", "read").allowed, false);
});

test("saved System Builder settings are restored into the visible controls on mount", () => {
  const source = readFileSync(new URL("../static/js/build/system.js", import.meta.url), "utf8");
  assert.match(source, /function syncControls\(\)/);
  assert.match(source, /el\.checked = state\.users\[el\.dataset\.user\]/);
  assert.match(source, /el\.checked = state\.services\[el\.dataset\.service\]/);
  assert.match(source, /el\.value = state\.files\[el\.dataset\.file\]\[el\.dataset\.user\]/);
  assert.match(source, /syncControls\(\);\s*renderChecks\(\);\s*\}\s*$/);
});
