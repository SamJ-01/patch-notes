import test from "node:test";
import assert from "node:assert/strict";
import { createPowerShell, readPowerShellPrompt } from "../static/js/labs/powershell.js";

const lab = {
  home: "C:/Users/analyst",
  fs: {
    "C:": { type: "dir" },
    "C:/Users": { type: "dir" },
    "C:/Users/analyst": { type: "dir" },
    "C:/Users/analyst/ticket.txt": { type: "file", content: "Printer offline\nScanner ready\n" },
    "C:/Users/analyst/Notes": { type: "dir" }
  }
};

test("PowerShell prompt identifies the shell and current Windows path", () => {
  assert.deepEqual(readPowerShellPrompt("C:/Users/analyst"), [
    ["PS", "PowerShell"], ["C:\\Users\\analyst", "current location"], [">", "ready"]
  ]);
  assert.equal(createPowerShell(lab).prompt(), "PS C:\\Users\\analyst>");
});

test("PowerShell reads locations, folders and file content", () => {
  const sh = createPowerShell(lab);
  assert.match(sh.run("Get-Location").out, /C:\\Users\\analyst/);
  assert.match(sh.run("Get-ChildItem").out, /ticket.txt/);
  assert.equal(sh.run("Get-Content -Path ticket.txt").out, "Printer offline\nScanner ready", "one line per line of the file, as PowerShell prints them");
  assert.ok(sh.isDone({ read: "C:/Users/analyst/ticket.txt" }));
});

test("PowerShell creates, copies and renames files safely", () => {
  const sh = createPowerShell(lab);
  sh.run("New-Item -ItemType Directory -Name Archive");
  assert.ok(sh.isDone({ exists: "C:/Users/analyst/Archive" }));
  sh.run("Copy-Item -Path ticket.txt -Destination Notes");
  assert.equal(sh.state.fs["C:/Users/analyst/Notes/ticket.txt"].content, "Printer offline\nScanner ready\n");
  sh.run("Rename-Item -Path ticket.txt -NewName done.txt");
  assert.ok(sh.isDone({ moved: { from: "C:/Users/analyst/ticket.txt", to: "C:/Users/analyst/done.txt" } }));
});

test("PowerShell search and system information are deterministic simulations", () => {
  const sh = createPowerShell(lab);
  assert.match(sh.run("Select-String -Path ticket.txt -Pattern offline").out, /Printer offline/);
  assert.ok(sh.isDone({ selectString: { path: "C:/Users/analyst/ticket.txt", pattern: "offline" } }));
  assert.match(sh.run("Get-NetIPConfiguration").out, /192\.168\.1\.50/);
  assert.match(sh.run("Get-Process").out, /explorer/);
  assert.match(sh.run("Get-Service").out, /WinDefend/);
});

test("PowerShell rejects unknown commands and remains a local simulation", () => {
  const sh = createPowerShell(lab);
  assert.equal(sh.run("Invoke-Expression bad").error, true);
  assert.equal(sh.state.fs["C:/Users/analyst/ticket.txt"].content, "Printer offline\nScanner ready\n");
});

test("PowerShell object pipeline filters structured process properties", () => {
  const sh = createPowerShell(lab);
  const result = sh.run("Get-Process | Where-Object {$_.CPU -gt 10}");
  assert.match(result.out, /explorer/);
  assert.doesNotMatch(result.out, /msedge|notepad/);
  assert.ok(sh.isDone({ pipeline: { property: "CPU", operator: ">", value: 10 } }));
});

test("PowerShell security and administration commands return clear simulated evidence", () => {
  const sh = createPowerShell(lab);
  assert.match(sh.run("Get-ComputerInfo").out, /Windows 11 Pro/);
  assert.match(sh.run("Get-LocalUser").out, /analyst/);
  assert.match(sh.run("Get-WinEvent -LogName System -MaxEvents 5").out, /Print Spooler/);
  assert.match(sh.run("Get-MpComputerStatus").out, /RealTimeProtectionEnabled\s+: True/);
  assert.match(sh.run("Get-NetFirewallProfile").out, /Name\s+: Public\nEnabled\s+: True/, "a list per profile, as the real cmdlet prints");
});

// 30 Nov: brought up to the lab depth standard. Real Windows PowerShell 5.1 shapes, binding and failsafes.
const labsAll = JSON.parse((await import("node:fs")).readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const PS = (Array.isArray(labsAll) ? labsAll : labsAll.labs).filter(l => l.shell === "powershell");

test("every PowerShell lab finishes from a fresh start by following its own walk, and meets the depth standard", () => {
  assert.equal(PS.length, 17);
  for (const L of PS) {
    assert.ok(L.intro && /PowerShell 5\.1/.test(L.simplification), L.id);
    for (const t of L.tasks) {
      assert.ok(t.walk?.length && t.why && t.nudge && t.hint && t.found, `${L.id}/${t.id}`);
      for (const w of t.walk) assert.ok(!w[2].includes(t.nudge), "the nudge never gives the command");
      const sh = createPowerShell(L);
      assert.ok(!sh.isDone(t.check), `${L.id}/${t.id} isn't done at the start`);
      for (const w of t.walk) { const r = sh.run(w[2]); assert.ok(!r.error, `${L.id}: ${w[2]} -> ${r.out}`); }
      assert.ok(sh.isDone(t.check), `${L.id}/${t.id} done after its walk`);
    }
  }
});

test("output has the real 5.1 layout", () => {
  const sh = createPowerShell(lab);
  const dir = sh.run("Get-ChildItem").out;
  assert.match(dir, /    Directory: C:\\Users\\analyst\n\n\nMode                LastWriteTime         Length Name\n----                -------------         ------ ----\n/);
  assert.match(dir, /d-----       24\/11\/2026     08:30                Notes\n-a----       24\/11\/2026     08:30             32 ticket\.txt/, "folders first; length counts CR LF line ends");
  assert.equal(sh.run("Select-String -Path ticket.txt -Pattern offline").out, "\nticket.txt:1:Printer offline\n", "relative path, line number, text");
  assert.match(sh.run("Get-Process").out, /^\n Handles  NPM\(K\)    PM\(K\)      WS\(K\)     CPU\(s\)     Id  SI ProcessName\n/);
  const piped = sh.run("Get-Process | Where-Object {$_.CPU -gt 10}").out;
  assert.match(piped, /Handles/, "a filtered pipeline prints the same table");
  assert.match(piped, /14\.20   1040   1 explorer/);
  const ev = sh.run("Get-WinEvent -LogName System -MaxEvents 3").out;
  assert.match(ev, /   ProviderName: Service Control Manager\n\nTimeCreated                      Id LevelDisplayName Message/);
  assert.equal((ev.match(/^24\/11\/2026/gm) || []).length, 3, "-MaxEvents limits the count");
  assert.doesNotMatch(ev, /Error Rep/, "only System log events");
});

test("errors use the real layout and wording", () => {
  const sh = createPowerShell(lab);
  const nf = sh.run("Get-Contnet ticket.txt");
  assert.ok(nf.error);
  assert.match(nf.out, /^Get-Contnet : The term 'Get-Contnet' is not recognized as the name of a cmdlet, function, script file, or operable program\./, "US spelling, as PowerShell prints it");
  assert.match(nf.out, /\nAt line:1 char:1\n\+ Get-Contnet ticket\.txt\n\+ ~~~~~~~~~~~\n    \+ CategoryInfo          : ObjectNotFound: \(Get-Contnet:String\) \[\], CommandNotFoundException\n    \+ FullyQualifiedErrorId : CommandNotFoundException$/);
  assert.match(sh.run("Get-Content nope.txt").out, /^Get-Content : Cannot find path 'C:\\Users\\analyst\\nope\.txt' because it does not exist\.[\s\S]*PathNotFound,Microsoft\.PowerShell\.Commands\.GetContentCommand$/);
  assert.match(sh.run("Get-ChildItem -la").out, /A parameter cannot be found that matches parameter name 'la'\.[\s\S]*char:15\n[^\n]*\n\+               ~~~/, "tildes under the bad parameter");
  assert.match(sh.run("Select-String -P offline ticket.txt").out, /parameter name 'P' is ambiguous\. Possible matches include: -Pattern -Path\./);
  assert.match(sh.run("Get-Process nothere").out, /Cannot find a process with the name "nothere"/);
});

test("PowerShell binding: prefixes, positional order, aliases and case-insensitive paths", () => {
  const sh = createPowerShell(lab);
  assert.equal(sh.run("Select-String offline ticket.txt").out, "\nticket.txt:1:Printer offline\n", "the first positional is the pattern");
  assert.equal(sh.run("sls -Patt OFFLINE -path TICKET.TXT").out, "\nticket.txt:1:Printer offline\n", "prefixes, an alias, and case don't matter");
  assert.equal(sh.run("gc ticket.txt -Head 1").out, "Printer offline");
  assert.equal(sh.run("cat ticket.txt -Tail 1").out, "Scanner ready");
  sh.run("cd notes"); assert.equal(sh.prompt(), "PS C:\\Users\\analyst\\Notes>", "the stored spelling wins");
  sh.run("cd .."); assert.equal(sh.prompt(), "PS C:\\Users\\analyst>");
  assert.ok(sh.same("Get-Content -Path ticket.txt", "gc .\\TICKET.txt"));
  assert.ok(sh.same("Select-String -Path ticket.txt -Pattern offline", "sls offline ticket.txt"));
  assert.ok(sh.same("New-Item -ItemType Directory -Name Notes", "ni -Name notes -ItemType directory"));
  assert.ok(sh.same("New-Item -ItemType Directory -Name Notes", "mkdir Notes"));
  assert.ok(sh.same("Get-Process | Where-Object {$_.CPU -gt 10}", "gps | ? { $_.CPU -gt 10 }"));
  assert.ok(sh.same("Get-Process | Where-Object {$_.CPU -gt 10}", "Get-Process | Where-Object CPU -gt 10"));
  assert.ok(!sh.same("Get-Content -Path ticket.txt", "Get-Content -Path other.txt"));
  const short = sh.run("Get-Process | where CPU -gt 10");
  assert.match(short.out, /explorer/); assert.doesNotMatch(short.out, /msedge/);
  assert.match(sh.run("Get-Service | Where-Object {$_.Status -eq 'Stopped'}").out, /Spooler/);
  assert.doesNotMatch(sh.run("Get-LocalUser | Where-Object Enabled -eq $true").out, /Guest/);
});

test("Copy-Item overwrites, Remove-Item asks before a full folder, as in real PowerShell", () => {
  const sh = createPowerShell(lab);
  sh.run("Copy-Item ticket.txt Notes"); sh.run("Copy-Item ticket.txt Notes");
  assert.ok(sh.state.fs["C:/Users/analyst/Notes/ticket.txt"], "a second copy overwrites without an error");
  const r = sh.run("Remove-Item Notes");
  assert.ok(r.sim && /Recurse/.test(r.out)); assert.ok(sh.state.fs["C:/Users/analyst/Notes"], "nothing removed");
  sh.run("Remove-Item Notes -Recurse"); assert.ok(!sh.state.fs["C:/Users/analyst/Notes/ticket.txt"] && !sh.state.fs["C:/Users/analyst/Notes"]);
});

test("real commands the lab doesn't model say so, and never 'not recognized'", () => {
  const sh = createPowerShell(lab);
  for (const c of ["Get-Command", "Stop-Process -Name notepad", "Test-Connection 192.168.1.1", "ipconfig", "Get-Process | Sort-Object CPU"]) {
    const r = sh.run(c);
    assert.match(r.out, /^\[Simulator: .* is a real|^\[Simulator: this lab's pipelines/, c);
    assert.doesNotMatch(r.out, /not recognized/, c);
  }
  assert.equal(sh.run("hostname").out, "PC-04");
  assert.match(sh.run("help").out, /Get-ChildItem/);
});

test("the usual slips get a plain tip; normal commands get none", () => {
  const sh = createPowerShell({ ...lab, fs: { ...lab.fs, "C:/Users/analyst/Notes/plan.txt": { type: "file", content: "x\n" } } });
  const tip = line => sh.explain(line, sh.run(line));
  const g = sh.run("grep offline ticket.txt");
  assert.match(g.out, /^grep : The term 'grep' is not recognized/, "grep isn't in PowerShell, so the real error stands");
  assert.match(sh.explain("grep offline ticket.txt", g), /Linux command.*Select-String/);
  assert.match(tip("findstr offline ticket.txt"), /does work in real PowerShell.*Select-String/);
  assert.match(sh.run("mv a b").out, /mv is PowerShell's alias for Move-Item/);
  sh.run("mkdir Reports"); assert.ok(sh.state.fs["C:/Users/analyst/Reports"]?.type === "dir", "mkdir makes a folder, as the real function does");
  assert.match(tip("Get Content ticket.txt"), /hyphen: Get-Content/);
  assert.match(tip("Get-Contents ticket.txt"), /did you mean Get-Content\?/);
  assert.match(tip("ls -la"), /Linux habit/);
  assert.match(tip("Get-Content plan.txt"), /plan\.txt in C:\\Users\\analyst\\Notes/);
  assert.match(tip("Select-String -P offline ticket.txt"), /few more letters/);
  const gt = "Get-Process | Where-Object {$_.CPU > 10}", r = sh.run(gt);
  assert.equal(r.out, "", "the > slip keeps nothing");
  assert.ok(sh.state.fs["C:/Users/analyst/10"], "and writes a file called 10, as real PowerShell does");
  assert.match(sh.explain(gt, r), /wrote a file called 10.*-gt/);
  assert.ok(!sh.isDone({ pipeline: { property: "CPU", operator: ">", value: 10 } }), "the slip doesn't finish the objective");
  for (const ok of ["Get-ChildItem", "Get-Content ticket.txt", "Get-Process | Where-Object {$_.CPU -gt 10}"]) assert.equal(tip(ok), null, ok);
});


test("Windows event-log exercise correlates service state with a timestamped system timeline", () => {
  const eventsLab = PS.find(l => l.id === "win-ps-events");
  assert.ok(eventsLab);
  const task = eventsLab.tasks[0];
  assert.deepEqual(task.check.ran, ["Get-Service", "Get-WinEvent"]);
  assert.deepEqual(task.walk.map(step => step[2]), [
    "Get-Service -Name Spooler",
    "Get-WinEvent -LogName System -MaxEvents 5"
  ]);
  const sh = createPowerShell(eventsLab);
  assert.ok(!sh.isDone(task.check), "one evidence source alone must not complete the exercise");
  const service = sh.run(task.walk[0][2]);
  assert.match(service.out, /Stopped\s+Spooler\s+Print Spooler/);
  assert.ok(!sh.isDone(task.check));
  const timeline = sh.run(task.walk[1][2]);
  assert.match(timeline.out, /08:39[\s\S]*Print Spooler/);
  assert.ok(sh.isDone(task.check));
  assert.match(task.found, /do not, by themselves, prove why the service stopped/);
});
