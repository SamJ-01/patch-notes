import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));

test("every Linux, Windows and Python tool-path stop resolves to one unique lab", () => {
  for (const id of ["linux", "windows", "python"]) {
    const path = paths.find(item => item.id === id);
    assert.ok(path, "missing " + id + " tool path");
    const stopIds = path.steps.filter(step => step.type === "lab").map(step => step.id);
    assert.ok(stopIds.length > 0, id + " has no learning stops");
    assert.equal(new Set(stopIds).size, stopIds.length, id + " contains duplicate stops");
    for (const stopId of stopIds) assert.ok(labs.some(lab => lab.id === stopId), id + " references missing lab " + stopId);
  }
});

test("Linux log-reading exercise teaches both head and tail on the same file", () => {
  const linux = paths.find(path => path.id === "linux");
  assert.ok(linux.steps.some(step => step.id === "tool-head"));
  const lab = labs.find(item => item.id === "tool-head");
  assert.ok(lab);
  assert.deepEqual(lab.tasks.map(task => Object.keys(task.check)[0]), ["head", "tail"]);
  assert.equal(lab.tasks[0].check.head.file, lab.tasks[1].check.tail.file);
  assert.equal(lab.tasks[0].check.head.n, 5);
  assert.equal(lab.tasks[1].check.tail.n, 5);
});
