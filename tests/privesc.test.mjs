// "Three ways to root" (static/js/labs/privesc.js): the small shell and the privilege escalation audit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createBox, run, paths, judge, chmodSpec, prompt, BAD } from "../static/js/labs/privesc.js";
import { shape } from "../static/js/labs/walk.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "three-ways-to-root");

test("chmod modes: numbers with a special digit, and symbols including s", () => {
  assert.equal(chmodSpec("rwxr-xr-x", "4755"), "rwsr-xr-x");
  assert.equal(chmodSpec("rwsr-xr-x", "755"), "rwxr-xr-x");
  assert.equal(chmodSpec("rwsr-xr-x", "u-s"), "rwxr-xr-x");
  assert.equal(chmodSpec("rwxr-xr-x", "u+s"), "rwsr-xr-x");
  assert.equal(chmodSpec("rw-r--r--", "u+s"), "rwSr--r--", "SUID without x shows a capital S");
  assert.equal(chmodSpec("rwxrwxrwx", "o-w"), "rwxrwxr-x");
  assert.equal(chmodSpec("rwxrwxrwx", "go-w"), "rwxr-xr-x");
  assert.equal(chmodSpec("rwxrwxrwx", "1777"), "rwxrwxrwt");
  assert.equal(chmodSpec("rwxr-xr-x", "a=r"), "r--r--r--");
  assert.equal(chmodSpec("rwxr-xr-x", "u-x,g+w"), "rw-rwxr-x");
  assert.equal(chmodSpec("rwxr-xr-x", "q+w"), null);
});

test("all three paths start open and the box looks like Ubuntu", () => {
  const b = createBox();
  assert.deepEqual(paths(b), { suid: true, cron: true, sudo: true });
  assert.equal(prompt(b), "jo@web-01:~$");
  assert.equal(run(b, "id").out, "uid=1000(jo) gid=1000(jo) groups=1000(jo),27(sudo)");
  assert.equal(run(b, "sudo whoami").out.split("\n").pop(), "root");
  assert.match(run(b, "cat /etc/crontab").out, /^\*\/5 \*\t\* \* \*\troot\t\/opt\/scripts\/cleanup\.sh$/m);
});

test("find: SUID search lists Ubuntu's own plus find; without 2>/dev/null it shows unreadable folders", () => {
  const b = createBox();
  const quiet = run(b, "find / -perm -4000 -type f 2>/dev/null").out.split("\n");
  assert.ok(quiet.includes("/usr/bin/find") && quiet.includes("/usr/bin/passwd") && quiet.includes("/usr/bin/sudo"));
  assert.ok(quiet.every(l => l.startsWith("/")), "no error lines");
  const noisy = run(b, "find / -perm -u=s -type f");
  assert.ok(noisy.out.includes("find: '/root': Permission denied"));
  assert.match(noisy.tip, /2>\/dev\/null/);
  assert.deepEqual(run(b, "find / -perm -o+w -type f 2>/dev/null").out.split("\n"), ["/opt/scripts/cleanup.sh"]);
  assert.match(run(b, "find / -perm 777").out, /isn't modelled/);
});

test("root's files need sudo, and the error says so", () => {
  const b = createBox();
  const r = run(b, "chmod u-s /usr/bin/find");
  assert.equal(r.out, "chmod: changing permissions of '/usr/bin/find': Operation not permitted");
  assert.match(r.tip, /sudo/);
  assert.equal(run(b, "cat /etc/sudoers.d/dev").out, "cat: /etc/sudoers.d/dev: Permission denied");
  assert.match(run(b, "ls /etc/sudoers.d").out, /Permission denied/);
  assert.match(run(b, "sudo cat /etc/sudoers.d/dev").out, /dev ALL=\(ALL\) NOPASSWD: \/usr\/bin\/vim/);
  assert.match(run(createBox(), "sudo ls").out, /^\[sudo\] password for jo:/, "the first sudo mentions the password prompt");
});

test("ls -l lines up like coreutils", () => {
  const b = createBox();
  assert.equal(run(b, "ls -l /opt/scripts/cleanup.sh").out, "-rwxrwxrwx 1 root root 118 Oct 12 11:03 /opt/scripts/cleanup.sh");
  run(b, "sudo whoami");
  const dir = run(b, "sudo ls -l /etc/sudoers.d").out.split("\n");
  assert.equal(dir[0], "total 8");
  assert.equal(dir[1].indexOf("Oct"), dir[2].indexOf("Feb"), "dates line up");
});

test("sudo -l for yourself and for dev, before and after the fix", () => {
  const b = createBox();
  assert.match(run(b, "sudo -l").out, /\(ALL : ALL\) ALL$/);
  assert.match(run(b, "sudo -l -U dev").out, /User dev may run the following commands on web-01:\n {4}\(ALL\) NOPASSWD: \/usr\/bin\/vim$/);
  run(b, "sudo rm /etc/sudoers.d/dev");
  assert.equal(run(b, "sudo -l -U dev").out, "User dev is not allowed to run sudo on web-01.");
});

test("wrong fixes are explained and don't count", () => {
  const b = createBox();
  assert.match(run(b, "sudo chmod u-s /usr/bin/passwd").tip, /meant to be SUID/);
  run(b, "sudo chmod u-s /usr/bin/find");
  assert.equal(judge(b).suid, false, "breaking passwd isn't a fix");
  run(b, "sudo chmod u+s /usr/bin/passwd");
  assert.equal(judge(b).suid, true);
  assert.match(run(b, "sudo chmod 644 /opt/scripts/cleanup.sh").tip, /still needs x/);
  assert.equal(judge(b).cron, false);
  assert.match(run(b, "sudo rm /usr/bin/find").out, /only lets you delete/);
  assert.match(run(b, "sudo vim /etc/sudoers.d/dev").out, /no editor/);
});

test("every objective can be done from the lab's own hints, in order, and each closes its path", () => {
  assert.ok(lab, "three-ways-to-root is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge(createBox())).sort());
  const b = createBox();
  assert.deepEqual(Object.values(judge(b)).filter(Boolean), []);
  for (const t of lab.tasks) {
    assert.ok(t.nudge && t.why.length > 30, t.id);
    for (const [, , cmd] of t.walk) { assert.ok(!run(b, cmd).error, cmd); assert.ok(!t.nudge.includes(cmd), `${t.id}: the nudge doesn't give the command away`); shape(cmd); }
    assert.equal(judge(b)[t.id], true, t.id);
  }
  assert.deepEqual(paths(b), { suid: false, cron: false, sudo: false });
  assert.ok(!b.fs[BAD.sudo]);
});

// 30 Nov: the lab depth standard. Real bash errors, Simulator notes, tips, and found lines that match the output.
test("mistakes get bash's own error and a plain tip; real commands it lacks say so", async () => {
  const P = await import("../static/js/labs/privesc.js");
  const b = P.createBox();
  const win = P.run(b, "cls");
  assert.equal(win.out, "cls: command not found"); assert.match(win.tip, /Windows command.*clear/);
  // dir and type are real on Linux (GNU dir, bash's type), so they never get "command not found" (5 Dec audit).
  for (const c of ["dir", "type"]) { const r = P.run(b, c); assert.match(r.out, /^\[Simulator: /); assert.doesNotMatch(r.out, /command not found/); }
  assert.match(P.run(b, "Ls").tip, /lower case: ls/);
  const g = P.run(b, "grep root /etc/crontab");
  assert.match(g.out, /^\[Simulator: grep is a real Linux command/); assert.doesNotMatch(g.out, /command not found/);
  assert.equal(P.run(b, "frobnicate").out, "frobnicate: command not found");
  const l = P.run(b, "sudo -l dev");
  assert.equal(l.out, "sudo: dev: command not found"); assert.match(l.tip, /sudo -l -U dev/);
  const w = P.run(b, "sudo chmod 777 /opt/scripts/cleanup.sh");
  assert.match(w.tip, /anyone can still change what root runs/);
  assert.ok(P.paths(b).cron, "777 leaves the path open");
});

test("each objective's 'What that showed' line agrees with the shell's real output", async () => {
  const P = await import("../static/js/labs/privesc.js");
  const b = P.createBox();
  const suid = P.run(b, "find / -perm -4000 -type f 2>/dev/null").out.split("\n");
  assert.equal(suid.length, 13); assert.ok(suid.includes("/usr/bin/find"));
  const t = lab.tasks.find(x => x.id === "hunt"); assert.match(t.found, /^Thirteen SUID programs\. Twelve/);
  assert.match(P.run(b, "ls -l /opt/scripts/cleanup.sh").out, /^-rwxrwxrwx/);
  assert.match(P.run(b, "sudo -l -U dev").out, /\(ALL\) NOPASSWD: \/usr\/bin\/vim$/);
  for (const x of lab.tasks) assert.ok(x.hint && x.found && x.nudge && x.walk?.length, x.id);
});
