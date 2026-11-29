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
  assert.equal(sh.run("Get-Content -Path ticket.txt").out, "Printer offline\nScanner ready\n");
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
  assert.match(sh.run("Get-NetFirewallProfile").out, /Public\s+True/);
});
