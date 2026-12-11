import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const home = readFileSync(new URL("../src/app/04-home.js", import.meta.url), "utf8");

test("beginner tool paths are presented in Linux, Windows, Python order", () => {
  const ids = [...home.matchAll(/\{ id: "(linux|windows|python)"/g)].map(match => match[1]);
  assert.deepEqual(ids.slice(0, 3), ["linux", "windows", "python"]);
  for (const id of ["linux", "windows", "python"]) assert.ok(paths.some(path => path.id === id));
});

test("Windows path contains the CMD and PowerShell tracks", () => {
  const windows = paths.find(path => path.id === "windows");
  assert.ok(windows);
  const entries = windows.steps.map(step => labs.find(lab => lab.id === step.id));
  assert.equal(entries.length, 29);
  assert.equal(entries.filter(lab => lab.shell === "powershell").length, 17);
  assert.equal(entries.filter(lab => lab.shell !== "powershell").length, 12);
});

test("terminal lab back links return learners to the tool path they came from", () => {
  const app = readFileSync(new URL("../src/app/07-labs.js", import.meta.url), "utf8");
  const terminal = readFileSync(new URL("../static/js/labs/terminal.js", import.meta.url), "utf8");
  // A guided career course and a tool path own their back link; ordinary labs return to Practise.
  assert.match(app, /DATA\.paths\.find\(p => p\.tool && \(p\.steps \|\| \[\]\)\.some\(step => step\.id === l\.id\)\)/);
  assert.match(app, /const guidedPath = DATA\.paths\.find\(p => p\.guided/);
  assert.match(app, /const ownerPath = guidedPath \|\| toolPath/);
  assert.match(app, /const tab = parseRoute\(\)\.tab;/);
  assert.match(app, /tab === "build" \? "#build" : tab === "service-desk" \? "#service-desk" : ownerPath \? `#path-\$\{esc\(ownerPath\.id\)\}`/);
  assert.match(terminal, /backHref = "#missions", backLabel = "Practise"/);
  assert.match(terminal, /href="\$\{esc\(backHref\)\}"/);
  assert.match(terminal, /← \$\{esc\(backLabel\)\}/);
});

test("Windows path teaches the difference between CMD text and PowerShell objects", () => {
  const comparison = labs.find(lab => lab.id === "win-compare");
  assert.ok(comparison);
  assert.match(comparison.intro, /structured objects/);
  assert.match(comparison.intro, /CMD commonly passes text/);
  assert.match(comparison.intro, /dir ↔ Get-ChildItem/);
  assert.match(comparison.intro, /findstr ↔ Select-String/);
  assert.match(comparison.tasks[0].why, /Where-Object/);
});

test("every Windows tool stop is discoverable from the Windows concept", () => {
  const conceptMap = JSON.parse(readFileSync(new URL("../content/concept-map.json", import.meta.url), "utf8"));
  const windows = paths.find(path => path.id === "windows");
  const concept = conceptMap.concepts.find(item => item.id === "windows-command-line");
  assert.ok(concept);
  assert.deepEqual(new Set(concept.labIds), new Set([...windows.steps.map(step => step.id), windows.drill]));
});

test("IT Support and SOC reuse Windows skills without duplicating or dumping the whole tool path", () => {
  const support = paths.find(path => path.id === "it-support");
  const soc = paths.find(path => path.id === "soc");
  const supportIds = support.steps.map(step => `${step.type}:${step.id}`);
  assert.equal(new Set(supportIds).size, supportIds.length);
  for (const id of ["kit-the-office", "mobile-faults", "printer-faults"]) assert.ok(supportIds.includes(`lab:${id}`));
  const socIds = soc.steps.map(step => `${step.type}:${step.id}`);
  for (const id of ["win-ps-users", "win-ps-process", "win-ps-events", "win-ps-defender"]) assert.ok(socIds.includes(`lab:${id}`));
  assert.ok(!socIds.includes("path:windows"), "SOC should use focused Windows investigation exercises, not add all 29 shell stops");
});
