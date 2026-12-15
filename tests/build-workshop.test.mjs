import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/app/04-home.js", import.meta.url), "utf8");

test("BUILD is a separate landing page with the computer anatomy experience", () => {
  assert.match(source, /VIEWS\.build\s*=\s*\(\)\s*=>/);
  assert.match(source, /title:"Inside a computer"/);
  assert.match(source, /href:"#lesson-computer-anatomy"/);
});

test("BUILD exposes the existing interactive network builder without duplicating it", () => {
  assert.match(source, /title:"Network builder"/);
  assert.match(source, /href:"#build-network-builder"/);
  assert.match(source, /Live topology · VLANs · Trunks · Routing/);
});

test("BUILD marks only workspaces that aren't ready yet, and the Python workshop stays reachable", () => {
  // 26 Nov, the owner: the "05 experiences available" counter and an AVAILABLE badge on every card were filler. A card
  // that isn't available still shows its state.
  assert.match(source, /c\.state === "AVAILABLE" \? "" : `<span class="build-state">\$\{c\.state\}<\/span>`/);
  // 3 Dec (GPT, merged 5 Dec): the workshop moved from a BUILD card to the home page's Python tool card.
  assert.match(source, /href="#python">Open the Python workshop/);
});

test("BUILD has keyboard shortcut 7 and preserves progress and feedback shortcuts", () => {
  const shell = readFileSync(new URL("../src/app/09-shell.js", import.meta.url), "utf8");
  assert.match(shell, /1 Learn \.\.\. 5 News\), then 6 CVE Radar and 7 Build/);
  assert.match(shell, /h === "build-network-builder"/);
  assert.match(shell, /tab: "build", path: "missions\/network-builder"/);
  assert.match(shell, /k === "build-network-builder".*network-builder/);
  assert.match(shell, /\["today", "learn", "missions", "work", "exams", "news", "cves", "build", "progress", "feedback"\]/);
  assert.match(shell, /\^\[0-9\]\$/);
});

test("the Network Builder returns to BUILD when launched from BUILD", () => {
  const app = readFileSync(new URL("../src/app/07-labs.js", import.meta.url), "utf8");
  const module = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  // BUILD retains its own return route; guided career/tool paths own the back link everywhere else.
  assert.match(app, /const guidedPath = DATA\.paths\.find\(p => p\.guided/);
  assert.match(app, /const ownerPath = guidedPath \|\| toolPath/);
  assert.match(app, /const tab = parseRoute\(\)\.tab;/);
  assert.match(app, /tab === "build" \? "#build" : tab === "service-desk" \? "#service-desk" : ownerPath \? `#path-\$\{esc\(ownerPath\.id\)\}`/);
  assert.match(module, /backHref = "#missions", backLabel = "Practise"/);
  assert.match(module, /href="\$\{esc\(backHref\)\}"/);
});

test("System Builder is a third available BUILD experience with its own route", () => {
  const shell = readFileSync(new URL("../src/app/09-shell.js", import.meta.url), "utf8");
  const view = readFileSync(new URL("../src/app/08-system-builder.js", import.meta.url), "utf8");
  assert.match(source, /title:"System builder".*href:"#build-system-builder".*state:"AVAILABLE"/);
  assert.match(shell, /h === "build-system-builder".*tab: "build".*missions\/system-builder/);
  assert.match(view, /VIEWS\.systemBuilder = \(\) => labView\("system-builder"\)/, "the Build address opens the lab (5 Dec audit, H6)");
});

test("Security Builder is the fourth available BUILD experience", () => {
  const shell = readFileSync(new URL("../src/app/09-shell.js", import.meta.url), "utf8");
  const view = readFileSync(new URL("../src/app/08-security-builder.js", import.meta.url), "utf8");
  assert.match(source, /title:"Security builder".*href:"#build-security-builder".*state:"AVAILABLE"/);
  assert.match(shell, /h === "build-security-builder".*tab: "build".*missions\/security-builder/);
  assert.match(view, /VIEWS\.securityBuilder = \(\) => labView\("security-builder"\)/, "the Build address opens the lab (5 Dec audit, H6)");
});

test("Python workshop copy shows real quotes, not backslash escapes", () => {
  // 26 Nov, the owner: the first hint read print(\"Hello, world!\"), and typing it gave a SyntaxError. In a JS string a
  // quote needs one backslash; \\\" puts a visible backslash on the page.
  const view = readFileSync(new URL("../src/app/08-python.js", import.meta.url), "utf8");
  assert.doesNotMatch(view, /\\\\\\"/, "a doubled escape before a quote shows a backslash to the learner");
});
