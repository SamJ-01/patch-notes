import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSecurityState, evaluateSecurity, testSecurityTraffic } from "../static/js/build/security.js";

test("new security scenarios retain HTTPS and start with seven hardening gaps", () => {
  const state = createSecurityState();
  assert.equal(evaluateSecurity(state).filter(item => item.done).length, 1);
});

test("a complete hardening baseline satisfies all eight objectives", () => {
  const state = createSecurityState();
  state.controls.firewall = true;
  state.controls.defender = true;
  state.controls.mfa = true;
  state.controls.updates = true;
  state.controls.logging = true;
  state.rules.https = "allow";
  state.rules.rdp = "block";
  state.rules.smb = "block";
  assert.equal(evaluateSecurity(state).filter(item => item.done).length, 8);
});

test("a disabled firewall does not filter traffic even when a rule says block", () => {
  const state = createSecurityState();
  state.rules.rdp = "block";
  const result = testSecurityTraffic(state, "rdp");
  assert.equal(result.allowed, true);
  assert.equal(result.filtered, false);
});

test("an enabled firewall allows HTTPS and blocks Remote Desktop when configured", () => {
  const state = createSecurityState();
  state.controls.firewall = true;
  state.rules.rdp = "block";
  assert.equal(testSecurityTraffic(state, "https").allowed, true);
  assert.equal(testSecurityTraffic(state, "rdp").allowed, false);
});

test("SMB can be blocked while outbound DNS remains allowed", () => {
  const state = createSecurityState();
  state.controls.firewall = true;
  state.rules.smb = "block";
  assert.equal(testSecurityTraffic(state, "smb").allowed, false);
  assert.equal(testSecurityTraffic(state, "dns").allowed, true);
});

test("unknown services are denied", () => {
  const state = createSecurityState();
  assert.equal(testSecurityTraffic(state, "unknown").allowed, false);
});

test("saved Security Builder settings are restored into the visible controls on mount", () => {
  const source = readFileSync(new URL("../static/js/build/security.js", import.meta.url), "utf8");
  assert.match(source, /function syncControls\(\)/);
  assert.match(source, /el\.checked = state\.controls\[el\.dataset\.control\]/);
  assert.match(source, /el\.value = state\.rules\[el\.dataset\.rule\]/);
  assert.match(source, /syncControls\(\);\s*renderChecks\(\);\s*\}\s*$/);
});
