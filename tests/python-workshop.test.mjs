import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src/app/08-python.js", import.meta.url), "utf8");

test("Python workshop offers nine beginner topics and starts with a blank editor", () => {
  assert.equal((source.match(/^  \["(?:hello|variables|input|conditions|loops|functions|lists|dictionaries|errors)"/gm) || []).length, 9);
  assert.match(source, /placeholder="# Type your Python code here"/);
  assert.doesNotMatch(source, /PY_EXAMPLES|PY_STARTER/);
});

test("switching Python topics clears the editor instead of inserting a solution", () => {
  assert.match(source, /\$p\("py-code"\)\.value = ""; if \(editor\) setCode\(""\);/);
  assert.match(source, /function choose\(id\)/);
});

test("Python exercise completion requires the latest code to have run successfully", () => {
  assert.match(source, /lastRun === code && lastRunOk/);
  assert.match(source, /lastRunOk\s*=\s*false/);
  assert.match(source, /lastRunOk\s*=\s*true/);
});

// 5 Dec audit (H3): steps are saved in progress (P.python), so they export and restore with everything else; the old
// pn-python-completed list is read once to move it across, then removed, and never written again.
test("Python completion progress is saved with the rest of progress", () => {
  assert.match(source, /localStorage\.getItem\("pn-python-completed"/);
  assert.match(source, /localStorage\.removeItem\("pn-python-completed"\)/);
  assert.doesNotMatch(source, /localStorage\.setItem\("pn-python-completed"/);
  assert.match(source, /P\.python\[current\] = todayStr\(\); award\(PY_XP/);
  assert.match(source, /updateProgress\(\);/);
});

test("Python input state is declared before the runner can reset it", () => {
  assert.match(source, /lastInputValue\s*=\s*""/);
  assert.match(source, /lastInputValue=value===null\?"":value/);
});

test("Python debugging highlights the line reported by the traceback", () => {
  assert.ok(source.includes('const match=message.match(/<student>.*line (\\d+)/);'));
  assert.match(source, /addLineClass\(line,"background","py-error-line"\)/);
});

test("Python debugging asks learners to reproduce a TypeError before fixing it", () => {
  assert.match(source, /First type number = 10 and text =/);
  assert.match(source, /Read the last line of a traceback first/);
  assert.match(source, /converting text to an integer/);
});

// The exercise checks live in pure pyCheck (26 Nov), so these test what they guard, not how the source is written.
const pyCheck = (() => {
  const from = source.indexOf("function pyCheck("), to = source.indexOf("VIEWS.python = () => {");
  assert.ok(from > 0 && to > from, "pyCheck sits before VIEWS.python");
  const ctx = {}; vm.runInNewContext(source.slice(from, to) + "\nthis.pyCheck = pyCheck;", ctx); return ctx.pyCheck;
})();

test("clearing the output cannot accidentally complete a Python exercise", () => {
  const code = 'devices = ["laptop", "router", "server"]\nfor d in devices:\n    print(d)';
  assert.equal(pyCheck("lists", { code, output: "", ran: true }), false);
  assert.equal(pyCheck("lists", { code, output: "Program finished with no output.", ran: true }), false);
  assert.equal(pyCheck("lists", { code, output: "laptop\nrouter\nserver", ran: true }), true);
});

test("Python debugging requires a reproduced TypeError before the corrected run can complete", () => {
  assert.match(source, /debugSeen\s*=\s*false/);
  assert.match(source, /debugSeen\s*=\s*true/);
  const fixed = 'number = 10\ntext = "5"\nprint(number + int(text))';
  assert.equal(pyCheck("errors", { code: fixed, output: "15", ran: true, debugSeen: false }), false, "the error must be seen first");
  assert.equal(pyCheck("errors", { code: fixed, output: "15", ran: true, debugSeen: true }), true);
  assert.match(source, /First run the broken calculation and inspect the TypeError/);
});

test("Python exercises verify the values learners actually print and use", () => {
  assert.equal(pyCheck("variables", { code: 'city = "Leeds"\nprint(city)', output: "London", ran: true }), false, "printed value must be the variable's");
  assert.equal(pyCheck("variables", { code: 'city = "Leeds"\nprint(city)', output: "Leeds", ran: true }), true);
  const ask = 'name = input("Name? ")\nprint("Hello", name)';
  assert.equal(pyCheck("input", { code: ask, output: "Hello there", ran: true, inputValue: "Ada" }), false, "the typed answer must be printed");
  assert.equal(pyCheck("input", { code: ask, output: "Hello Ada", ran: true, inputValue: "Ada" }), true);
  assert.equal(pyCheck("dictionaries", { code: 'device = {"hostname": "WEB-01"}\nprint(device)', output: "{'hostname': 'WEB-01'}", ran: true }), false, "must read the hostname key");
});

test("Python exercises reject output that contains only a partial or unrelated success", () => {
  const loop = 'for number in range(1, 6):\n    print(number)';
  assert.equal(pyCheck("loops", { code: loop, output: "1\n5", ran: true }), false, "missing middle values must fail");
  assert.equal(pyCheck("loops", { code: loop, output: "1\n2\n3\n4\n5\n99", ran: true }), false, "extra output must fail");
  const fn = 'def double(number):\n    return number * 2\nprint(double(6))';
  assert.equal(pyCheck("functions", { code: fn, output: "not 12", ran: true }), false);
  assert.equal(pyCheck("functions", { code: fn, output: "12\n99", ran: true }), false);
  const list = 'devices = ["laptop", "router", "server"]\nfor device in devices:\n    print(device)';
  assert.equal(pyCheck("lists", { code: list, output: "laptop", ran: true }), false, "all three items must be printed in order");
  assert.equal(pyCheck("lists", { code: list, output: "laptop\nrouter\nserver\nextra", ran: true }), false);
  const dictionary = 'device = {"hostname": "WEB-01"}\nprint(device["hostname"])';
  assert.equal(pyCheck("dictionaries", { code: dictionary, output: "anything", ran: true }), false);
  assert.equal(pyCheck("dictionaries", { code: dictionary, output: "WEB-01", ran: true }), true);
});

test("Python greetings, conditions, and input must produce the requested output exactly", () => {
  assert.equal(pyCheck("hello", { code: 'print("Hello, world!")', output: "Hello, world!\nextra", ran: true }), false);
  const condition = 'score = 72\nif score >= 50:\n    print("Pass")\nelse:\n    print("Try again")';
  assert.equal(pyCheck("conditions", { code: condition, output: "Pass\nTry again", ran: true }), false);
  const ask = 'name = input("Name? ")\nprint("Hello", name)';
  assert.equal(pyCheck("input", { code: ask, output: "Ada", ran: true, inputValue: "Ada" }), false);
  assert.equal(pyCheck("input", { code: ask, output: "Hello Ada", ran: true, inputValue: "Ada" }), true);
});
