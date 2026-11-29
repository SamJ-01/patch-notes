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
  assert.ok(source.includes('$p("py-code").value="";if(editor)setCode("");'));
  assert.match(source, /function choose\(id\)/);
});

test("Python exercise completion requires the latest code to have run successfully", () => {
  assert.match(source, /lastRun===code&&lastRunOk/);
  assert.match(source, /lastRunOk=false/);
  assert.match(source, /lastRunOk=true/);
});

test("Python completion progress is saved and restored locally", () => {
  assert.match(source, /localStorage\.getItem\("pn-python-completed"\)/);
  assert.match(source, /localStorage\.setItem\("pn-python-completed"/);
  assert.match(source, /completed\[current\]=true;updateProgress\(\)/);
});

test("Python input state is declared before the runner can reset it", () => {
  assert.match(source, /lastInputValue=""/);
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
  const code = 'devices = ["laptop"]\nfor d in devices:\n    print(d)';
  assert.equal(pyCheck("lists", { code, output: "", ran: true }), false);
  assert.equal(pyCheck("lists", { code, output: "Program finished with no output.", ran: true }), false);
  assert.equal(pyCheck("lists", { code, output: "laptop", ran: true }), true);
});

test("Python debugging requires a reproduced TypeError before the corrected run can complete", () => {
  assert.match(source, /debugSeen=false/);
  assert.match(source, /debugSeen=true/);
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
