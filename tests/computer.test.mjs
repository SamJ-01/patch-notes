import { test } from "node:test";
import assert from "node:assert/strict";
import { PARTS, BUILD, BOOT, SYSTEM_LAYERS, PINS, part, isBuildCorrect } from "../static/js/computer.js";

test("computer anatomy covers the main desktop components with useful explanations", () => {
  const ids = PARTS.map(p => p.id);
  assert.equal(ids.length, 10);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of PARTS) {
    assert.ok(p.name && p.short && p.job && p.connects && p.example && p.fault, p.id);
  }
  for (const id of ["motherboard", "cpu", "ram", "gpu", "storage", "psu", "cooling", "nic", "ports", "case"]) {
    assert.ok(ids.includes(id), "missing " + id);
  }
  assert.match(part("ram").job, /temporary/i);
  assert.match(part("storage").job, /when the computer is switched off/i);
  assert.match(part("cpu").connects, /socket/i);
});

test("the assembly challenge maps each component to one correct motherboard connection", () => {
  assert.equal(BUILD.length, 5);
  const ids = BUILD.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const x of BUILD) {
    assert.ok(x.label && x.slot && x.why, x.id);
    assert.ok(isBuildCorrect(x.id, x.id), x.id);
    for (const other of ids.filter(id => id !== x.id)) assert.equal(isBuildCorrect(x.id, other), false, x.id + " in " + other);
  }
  assert.ok(ids.includes("cpu") && ids.includes("ram") && ids.includes("storage") && ids.includes("gpu") && ids.includes("psu"));
});

test("the start-up sequence is in the right order", () => {
  assert.equal(BOOT.length, 6);
  assert.deepEqual(BOOT.map(s => s.title), ["Power on", "Firmware starts", "Hardware checks", "Find a boot device", "Load the operating system", "Ready to use"]);
  assert.match(BOOT[1].text, /firmware/i);
  assert.match(BOOT[2].text, /Power-On Self-Test/);
  assert.match(BOOT[4].text, /kernel/i);
  assert.match(BOOT[5].text, /sign-in/i);
  assert.ok(BOOT.every(s => s.note && s.label), "each stage has a teaching note");
});

test("computer lesson distinguishes hardware, firmware, operating systems, drivers and applications", () => {
  assert.deepEqual(SYSTEM_LAYERS.map(x => x.id), ["hardware", "firmware", "operating-system", "drivers", "applications"]);
  for (const layer of SYSTEM_LAYERS) assert.ok(layer.summary && layer.examples && layer.role, layer.id);
  assert.match(SYSTEM_LAYERS.find(x => x.id === "drivers").role, /operating system/i);
  assert.match(SYSTEM_LAYERS.find(x => x.id === "applications").role, /hardware resources/i);
});

test("every part has a callout on the open-case photograph", () => {
  for (const p of PARTS) {
    const pin = PINS[p.id];
    assert.ok(pin && pin.at && pin.label, p.id);
    for (const spot of [pin.at, pin.label]) assert.ok(spot[0] > 0 && spot[0] < 100 && spot[1] > 0 && spot[1] < 100, p.id);
    assert.notDeepEqual(pin.at, pin.label, p.id);
  }
});
