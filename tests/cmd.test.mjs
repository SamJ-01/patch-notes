// The Command Prompt simulator (static/js/labs/cmd.js), 30 Nov: brought up to the lab depth standard. Real cmd.exe
// layouts and wording on Windows 11, case-insensitive paths, the walks, and plain tips for the usual slips.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCmd } from "../static/js/labs/cmd.js";

const all = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const CMD = (Array.isArray(all) ? all : all.labs).filter(l => l.kind === "cmd" && l.shell !== "powershell");
const lab = { home: "C:/Users/analyst", user: "analyst", host: "PC-04", fs: {
  "C:": { type: "dir" }, "C:/Users": { type: "dir" }, "C:/Users/analyst": { type: "dir" },
  "C:/Users/analyst/ticket.txt": { type: "file", content: "Printer offline\nScanner ready\n" },
  "C:/Users/analyst/Notes": { type: "dir" }, "C:/Users/analyst/Notes/plan.txt": { type: "file", content: "x\n" } } };

test("every CMD stop finishes from its own walk and meets the depth standard", () => {
  assert.equal(CMD.length, 13);
  for (const L of CMD) {
    assert.ok(L.intro && /cmd\.exe|ipconfig here/.test(L.simplification), L.id);
    const sh = createCmd(L);
    for (const t of L.tasks) {
      assert.ok(t.walk?.length && t.why && t.nudge && t.hint && t.found, `${L.id}/${t.id}`);
      assert.ok(!sh.isDone(t.check), `${L.id}/${t.id} isn't done at the start`);
      for (const w of t.walk) { const r = sh.run(w[2]); assert.ok(!r.error, `${L.id}: ${w[2]} -> ${r.out}`); }
      assert.ok(sh.isDone(t.check), `${L.id}/${t.id}`);
    }
  }
});

test("dir, ipconfig and whoami have the real layout", () => {
  const sh = createCmd(lab);
  const d = sh.run("dir").out;
  assert.match(d, /^ Volume in drive C has no label\.\n Volume Serial Number is 1A2B-3C4D\n\n Directory of C:\\Users\\analyst\n\n/);
  assert.match(d, /24\/11\/2026  08:30    <DIR>          \.\n24\/11\/2026  08:30    <DIR>          \.\.\n24\/11\/2026  08:30    <DIR>          Notes\n24\/11\/2026  08:30                32 ticket\.txt\n/);
  assert.match(d, /\n               1 File\(s\)             32 bytes\n               3 Dir\(s\)  48,213,770,240 bytes free$/);
  assert.equal(sh.run("dir /b").out, "Notes\nticket.txt");
  assert.match(sh.run("ipconfig").out, /\nEthernet adapter Ethernet:\n\n   Connection-specific DNS Suffix  \. :\n   Link-local IPv6 Address[ .]+: fe80::/);
  assert.equal(sh.run("whoami").out, "pc-04\\analyst");
  assert.equal(sh.run("echo").out, "ECHO is on.");
  assert.match(sh.run("ver").out, /Microsoft Windows \[Version 10\.0\.22631/);
});

test("errors use cmd.exe's own wording", () => {
  const sh = createCmd(lab);
  assert.equal(sh.run("foo").out, "'foo' is not recognized as an internal or external command,\noperable program or batch file.");
  assert.equal(sh.run("ls").out, "'ls' is not recognized as an internal or external command,\noperable program or batch file.", "a Linux command gets the real error, and a tip under it");
  assert.equal(sh.run("type nope.txt").out, "The system cannot find the file specified.");
  assert.equal(sh.run("cd ticket.txt").out, "The directory name is invalid.");
  assert.equal(sh.run("mkdir Notes").out, "A subdirectory or file Notes already exists.");
  assert.equal(sh.run("findstr offline nope.txt").out, "FINDSTR: Cannot open nope.txt");
  assert.equal(sh.run("del nope.txt").out, "Could Not Find C:\\Users\\analyst\\nope.txt");
  assert.match(sh.run("type my notes.txt").out, /Error occurred while processing: my\.\n[\s\S]*Error occurred while processing: notes\.txt\./);
});

test("Windows ignores case, cd.. works without a space, and mkdir makes folders on the way", () => {
  const sh = createCmd(lab);
  assert.equal(sh.run("TYPE TICKET.TXT").out, "Printer offline\nScanner ready");
  sh.run("cd notes"); assert.equal(sh.prompt(), "C:\\Users\\analyst\\Notes>", "the stored spelling wins");
  sh.run("cd.."); assert.equal(sh.prompt(), "C:\\Users\\analyst>");
  sh.run("cd \\"); assert.equal(sh.prompt(), "C:\\>");
  sh.run("cd Users\\analyst");
  sh.run("mkdir Reports\\2026"); assert.equal(sh.run("dir /b Reports").out, "2026");
  assert.ok(sh.same("cd ..", "cd.."));
  assert.ok(sh.same("type ticket.txt", "TYPE C:\\Users\\analyst\\Ticket.txt"));
  assert.ok(sh.same("mkdir Notes", "md notes"));
  assert.ok(!sh.same("type ticket.txt", "type other.txt"));
});

test("copy and move ask before overwriting; del on a folder deletes nothing", () => {
  const sh = createCmd(lab);
  assert.equal(sh.run("copy ticket.txt Notes").out, "        1 file(s) copied.");
  const again = sh.run("copy ticket.txt Notes");
  assert.ok(again.sim && /Overwrite C:\\Users\\analyst\\Notes\\ticket\.txt\? \(Yes\/No\/All\)/.test(again.out));
  const d = sh.run("del Notes"); assert.ok(d.sim && /Are you sure \(Y\/N\)/.test(d.out));
  assert.ok(sh.state.fs["C:/Users/analyst/Notes/plan.txt"], "nothing was deleted");
  assert.equal(sh.run("move ticket.txt done.txt").out, "        1 file(s) moved.");
  assert.ok(sh.isDone({ moved: { from: "C:/Users/analyst/ticket.txt", to: "C:/Users/analyst/done.txt" } }));
  assert.equal(sh.run("ren done.txt Notes\\x.txt").out, "The syntax of the command is incorrect.");
});

test("real commands the lab doesn't model say so, and never 'not recognized'", () => {
  const sh = createCmd(lab);
  for (const c of ["ping 192.168.1.1", "tasklist", "systeminfo", "dir /?", "ipconfig /release"]) {
    const r = sh.run(c); assert.match(r.out, /^\[Simulator: /, c); assert.doesNotMatch(r.out, /not recognized/, c);
  }
});

test("the usual slips get a plain tip; normal commands get none", () => {
  const sh = createCmd(lab);
  const tip = line => sh.explain(line, sh.run(line));
  assert.match(tip("ls"), /Linux command.*Here it's dir/);
  assert.match(tip("cat ticket.txt"), /Here it's type/);
  assert.match(tip("Get-ChildItem"), /PowerShell cmdlet.*Command Prompt.*dir/);
  assert.match(tip("tpye ticket.txt"), /did you mean type\?/);
  assert.match(tip("findstr ticket.txt offline"), /text first, then the file/);
  assert.match(tip("type plan.txt"), /plan\.txt in C:\\Users\\analyst\\Notes/);
  assert.match(tip("type my notes.txt"), /quotes/);
  assert.match(tip("cd ticket.txt"), /That's a file, not a folder/);
  assert.match(tip("copy ticket.txt"), /Add where it should go/);
  assert.match(tip("mkdir"), /mkdir needs the new folder's name/);
  for (const ok of ["dir", "type ticket.txt", "findstr offline ticket.txt", "cd Notes"]) assert.equal(tip(ok), null, ok);
});

test("a stop's 'What that showed' line agrees with what its walk really prints", async () => {
  const { createPowerShell } = await import("../static/js/labs/powershell.js");
  const WIN = (Array.isArray(all) ? all : all.labs).filter(l => l.id.startsWith("win-"));
  for (const L of WIN) {
    const sh = L.shell === "powershell" ? createPowerShell(L) : createCmd(L);
    for (const t of L.tasks) {
      const out = t.walk.map(w => sh.run(w[2]).out).join("\n");
      for (const [, n] of t.found.matchAll(/\((\d[\d,]*) bytes\)/g)) assert.match(out, new RegExp(`\\b${n}\\b`), `${L.id}/${t.id}: ${n} bytes`);
      for (const ip of t.found.match(/\b\d+\.\d+\.\d+\.\d+\b/g) || []) assert.ok(out.includes(ip), `${L.id}/${t.id}: ${ip}`);
      const files = Object.entries(L.fs).filter(([, v]) => v.type === "file");
      const lines = { one: 1, two: 2, three: 3 }[(t.found.match(/\b(one|two|three) lines?\b/i) || [])[1]?.toLowerCase()];
      if (lines) assert.ok(files.some(([, v]) => v.content.replace(/\n$/, "").split("\n").length === lines), `${L.id}/${t.id}: ${lines} lines`);
    }
  }
});
