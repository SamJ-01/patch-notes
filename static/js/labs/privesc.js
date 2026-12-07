// "Three ways to root" (29 Nov; course week 12, host-based exploits). Defender's view of Linux privilege escalation.
// A pen test report says any user on web-01 could become root three ways. You are jo, an admin (in the sudo group):
// find a program that shouldn't have the SUID bit, a script root runs from cron that anyone can edit, and a sudo rule
// that hands out a program which can start a shell; close each one. A picture shows the three paths from "any user"
// to root, with a pulse running along each open path until you close it.
// A small shell of its own (Ubuntu 22.04 output; only what this lab needs). Pure rules (createBox, run, paths, judge)
// are tested in tests/privesc.test.mjs; mount() draws.
import { stream, reducedMotion } from "../wire.js";
import { shape } from "./walk.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const USER = "jo", HOST = "web-01", HOME = "/home/jo";
const CRONTAB = `# /etc/crontab: system-wide crontab
# Unlike any other crontab you don't have to run the \`crontab'
# command to install the new version when you edit this file
# and files in /etc/cron.d. These files also have username fields,
# that none of the other crontabs do.

SHELL=/bin/sh
# You can also override PATH, but by default, newer versions inherit it from the environment
#PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin

# Example of job definition:
# .---------------- minute (0 - 59)
# |  .------------- hour (0 - 23)
# |  |  .---------- day of month (1 - 31)
# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...
# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat
# |  |  |  |  |
# *  *  *  *  * user-name command to be executed
17 *\t* * *\troot    cd / && run-parts --report /etc/cron.hourly
25 6\t* * *\troot\ttest -x /usr/sbin/anacron || ( cd / && run-parts --report /etc/cron.daily )
47 6\t* * 7\troot\ttest -x /usr/sbin/anacron || ( cd / && run-parts --report /etc/cron.weekly )
52 6\t1 * *\troot\ttest -x /usr/sbin/anacron || ( cd / && run-parts --report /etc/cron.monthly )
#
*/5 *\t* * *\troot\t/opt/scripts/cleanup.sh
`;
const SUID_OK = ["/usr/bin/chfn", "/usr/bin/chsh", "/usr/bin/fusermount3", "/usr/bin/gpasswd", "/usr/bin/mount", "/usr/bin/newgrp", "/usr/bin/passwd", "/usr/bin/su", "/usr/bin/sudo", "/usr/bin/umount", "/usr/lib/openssh/ssh-keysign", "/usr/libexec/polkit-agent-helper-1"];
// Real commands people try that this lab doesn't model: said so, never "command not found".
const REAL = ["grep", "head", "tail", "less", "more", "chown", "chgrp", "stat", "getcap", "setcap", "systemctl", "crontab", "ps", "top", "apt", "echo", "touch", "mkdir", "cp", "mv", "su", "passwd", "ln", "which", "file", "awk", "sed", "ssh", "ip", "ss", "kill", "usermod", "deluser", "groups", "last", "journalctl", "lsattr", "chattr", "diff", "wc", "sort"];
export const BAD = { suid: "/usr/bin/find", cron: "/opt/scripts/cleanup.sh", sudo: "/etc/sudoers.d/dev" };

const D = (owner = "root", mode = "rwxr-xr-x", group = owner) => ({ type: "dir", owner, group, mode, size: 4096, date: "Nov  2 10:14" });
const F = (mode, size, date, content = "", owner = "root", group = owner) => ({ type: "file", owner, group, mode, size, date, content });
export function createBox() {
  const fs = {
    "/": D(), "/etc": D(), "/etc/sudoers.d": D("root", "rwxr-x---"), "/home": D(), "/home/jo": D("jo", "rwxr-x---"), "/home/dev": D("dev", "rwxr-x---"),
    "/opt": D(), "/opt/scripts": D(), "/root": D("root", "rwx------"), "/tmp": D("root", "rwxrwxrwt"), "/usr": D(), "/usr/bin": D(), "/usr/lib": D(),
    "/usr/lib/openssh": D(), "/usr/libexec": D(), "/var": D(), "/var/tmp": D("root", "rwxrwxrwt"), "/var/www": D(), "/var/www/uploads": D("www-data", "rwxr-xr-x"),
    "/etc/crontab": F("rw-r--r--", 1136, "Feb 22  2022", CRONTAB),
    "/etc/passwd": F("rw-r--r--", 1876, "Nov  2 10:14", "root:x:0:0:root:/root:/bin/bash\njo:x:1000:1000:Jo Mensah:/home/jo:/bin/bash\ndev:x:1001:1001:Developer:/home/dev:/bin/bash\n"),
    "/etc/sudoers.d/README": F("r--r-----", 1096, "Feb  8  2022", "#\n# The default /etc/sudoers file created on installation of the\n# sudo  package now includes the directive:\n#\n# \t@includedir /etc/sudoers.d\n#\n# This will cause sudo to read and parse any files in the /etc/sudoers.d\n# directory that do not end in '~' or contain a '.' character.\n"),
    "/etc/sudoers.d/dev": F("r--r-----", 86, "Oct 30 16:41", "# Let the developer edit the web server config\ndev ALL=(ALL) NOPASSWD: /usr/bin/vim\n"),
    "/opt/scripts/cleanup.sh": F("rwxrwxrwx", 118, "Oct 12 11:03", "#!/bin/bash\n# Delete uploads older than a week (runs every 5 minutes from /etc/crontab)\nfind /var/www/uploads -type f -mtime +7 -delete\n"),
    "/usr/bin/find": F("rwsr-xr-x", 224848, "Mar 23  2022"), "/usr/bin/vim.basic": F("rwxr-xr-x", 3486648, "Oct 20 13:28"), "/usr/bin/ls": F("rwxr-xr-x", 138208, "Feb  7  2022"),
    "/usr/bin/cat": F("rwxr-xr-x", 35280, "Feb  7  2022"), "/usr/bin/chmod": F("rwxr-xr-x", 59392, "Feb  7  2022"),
  };
  SUID_OK.forEach((p, i) => { fs[p] = F(p.includes("polkit") ? "rwsr-xr-x" : "rwsr-xr-x", [72712, 72072, 35200, 72072, 47480, 40496, 59976, 55672, 232416, 35192, 338536, 18736][i], "Feb  6  2023"); });
  fs["/home/jo/report.txt"] = F("rw-r-----", 402, "Nov 28 17:20", "Pen test summary, web-01\nA low-privileged user (we used dev) could become root in three ways:\n  1. A program that runs as root for anyone (SUID) and can run other programs.\n  2. A script that root runs every 5 minutes, which anyone can change.\n  3. A sudo rule that lets dev run a program that can open a shell.\nFix all three, then re-test.\n", "jo");
  return { fs, cwd: HOME, events: [], sudoAsked: false };
}

// The open paths to root, from the files' state.
export function paths(box) {
  const f = box.fs;
  return { suid: !!f[BAD.suid] && /s/.test(f[BAD.suid].mode.slice(0, 3)), cron: !!f[BAD.cron] && f[BAD.cron].mode[7] === "w", sudo: !!f[BAD.sudo] && /vim/.test(f[BAD.sudo].content) };
}

// Permissions: 9 characters with s/S in the owner's x place (setuid), t/T in others' (sticky).
export function chmodSpec(mode, spec) {
  if (/^[0-7]{3,4}$/.test(spec)) {
    const d = spec.padStart(4, "0").split("").map(Number), out = [];
    for (let k = 1; k < 4; k++) { const n = d[k]; out.push(n & 4 ? "r" : "-", n & 2 ? "w" : "-", n & 1 ? "x" : "-"); }
    if (d[0] & 4) out[2] = out[2] === "x" ? "s" : "S";
    if (d[0] & 1) out[8] = out[8] === "x" ? "t" : "T";
    return out.join("");
  }
  const parts = spec.split(","), m = mode.split("");
  for (const part of parts) {
    const g = part.match(/^([ugoa]*)([+\-=])([rwxst]*)$/);
    if (!g) return null;
    const who = !g[1] || g[1].includes("a") ? "ugo" : g[1];
    for (const w of who) {
      const off = { u: 0, g: 3, o: 6 }[w];
      const has = { r: m[off] === "r", w: m[off + 1] === "w", x: /[xst]/.test(m[off + 2]), s: w === "u" && /[sS]/.test(m[2]), t: w === "o" && /[tT]/.test(m[8]) };
      for (const p of "rwxst") {
        if (g[2] === "=") has[p] = g[3].includes(p) && (p !== "s" || w === "u") && (p !== "t" || w === "o");
        else if (g[3].includes(p)) has[p] = g[2] === "+";
      }
      m[off] = has.r ? "r" : "-"; m[off + 1] = has.w ? "w" : "-";
      const special = (w === "u" && has.s) || (w === "o" && has.t);
      m[off + 2] = special ? (has.x ? (w === "u" ? "s" : "t") : (w === "u" ? "S" : "T")) : has.x ? "x" : "-";
    }
  }
  return m.join("");
}

// What -perm asks for: setuid, others-writable, or nothing we model.
const PERM = { "-4000": "suid", "-u=s": "suid", "/4000": "suid", "/u=s": "suid", "-u+s": "suid", "-o+w": "ow", "-o=w": "ow", "-0002": "ow", "-002": "ow", "/o+w": "ow", "/o=w": "ow", "/002": "ow", "-2": "ow" };
const glob = g => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
const base = p => p.split("/").pop() || "/";
const norm = parts => { const out = []; for (const s of parts) { if (!s || s === ".") continue; if (s === "..") out.pop(); else out.push(s); } return "/" + out.join("/"); };

export const prompt = box => `${USER}@${HOST}:${box.cwd === HOME ? "~" : box.cwd.startsWith(HOME + "/") ? "~" + box.cwd.slice(HOME.length) : box.cwd}$`;

// Run one line. Returns { out, error, tip }. Changes box in place (like a real shell changes the machine).
export function run(box, line) {
  const raw = String(line).trim();
  if (!raw) return { out: "" };
  let quiet = false;
  const toks = raw.replace(/\s2>\s*\/dev\/null\b/, () => { quiet = true; return ""; }).trim().split(/\s+/);
  let root = false;
  if (toks[0] === "sudo") {
    if (toks[1] === "-l") return sudoList(box, toks);
    toks.shift(); root = true;
    if (!toks.length) return { out: "usage: sudo command", error: true };
  }
  const first = root && !box.sudoAsked ? (box.sudoAsked = true, `[sudo] password for ${USER}: \n[Simulator: sudo asks for your own password here. This lab skips it.]\n`) : "";
  const r = cmd(box, toks, root, quiet);
  box.events.push({ line: raw, root, cmd: toks[0], ...(r.ev || {}) });
  return { ...r, out: first + (r.out ?? ""), ev: undefined };
}

function sudoList(box, toks) {
  if (toks[2] && toks[2] !== "-U") return { out: `sudo: ${toks[2]}: command not found`, error: true, tip: `With a name after -l, sudo checks whether you may run a command called ${toks[2]}. To ask what a user may run, put -U before the name: sudo -l -U ${toks[2]}.` };
  const who = toks[2] === "-U" ? toks[3] : USER;
  const defaults = `Matching Defaults entries for ${who} on ${HOST}:\n    env_reset, mail_badpass,\n    secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin\\:/snap/bin,\n    use_pty\n\n`;
  box.events.push({ line: toks.join(" "), cmd: "sudo-l", who });
  if (who === USER) return { out: defaults + `User ${USER} may run the following commands on ${HOST}:\n    (ALL : ALL) ALL` };
  if (who === "dev") return /vim/.test(box.fs[BAD.sudo]?.content || "") ? { out: defaults + `User dev may run the following commands on ${HOST}:\n    (ALL) NOPASSWD: /usr/bin/vim` } : { out: `User dev is not allowed to run sudo on ${HOST}.` };
  return { out: `sudo: unknown user ${who}`, error: true };
}

function cmd(box, toks, root, quiet) {
  const [c, ...args] = toks, fs = box.fs;
  const res = p => { if (!p || p === "~") return HOME; if (p.startsWith("~/")) p = HOME + p.slice(1); return norm((p.startsWith("/") ? p : box.cwd + "/" + p).split("/")); };
  const can = (n, what) => root || (n.owner === USER ? n.mode.slice(0, 3) : n.mode.slice(6, 9)).replace(/[sS]/, "x").includes(what);
  const words = args.filter(a => !/^-/.test(a)), flags = args.filter(a => /^-[a-zA-Z]+$/.test(a)).join("");
  const err = (out, tip) => ({ out, error: true, tip });
  const denied = (out, n) => err(out, n && n.owner === "root" && !root ? "That belongs to root. You're an admin on this server, so put sudo in front of the command." : null);
  const long = (n, shown, w = 0, ow = 0) => `${n.type === "dir" ? "d" : "-"}${n.mode} ${n.type === "dir" ? 2 : 1} ${n.owner.padEnd(ow)} ${n.group.padEnd(ow)} ${String(n.size).padStart(w)} ${n.date} ${shown}`;
  switch (c) {
    case "whoami": return { out: root ? "root" : USER };
    case "id": return { out: root ? "uid=0(root) gid=0(root) groups=0(root)" : "uid=1000(jo) gid=1000(jo) groups=1000(jo),27(sudo)" };
    case "pwd": return { out: box.cwd };
    case "help": return { out: "[Simulator: this lab models these commands]\nls (and ls -l, ls -a), cat, cd, pwd, find (with -perm, -type, -name), chmod, rm, sudo, sudo -l, sudo -l -U <user>, whoami, id, clear.\n↑ and ↓ bring back earlier commands." };
    case "clear": return { out: "", clear: true };
    case "cd": { const p = res(words[0] || "~"), n = fs[p]; if (!n) return err(`bash: cd: ${words[0]}: No such file or directory`); if (n.type !== "dir") return err(`bash: cd: ${words[0]}: Not a directory`); if (!can(n, "x")) return denied(`bash: cd: ${words[0]}: Permission denied`, n); box.cwd = p; return { out: "" }; }
    case "cat": {
      if (!words.length) return err("cat: missing file name");
      const out = [];
      for (const w of words) { const p = res(w), n = fs[p], dir = fs[p.slice(0, p.lastIndexOf("/")) || "/"]; if (!n) return dir && !can(dir, "x") ? denied(`cat: ${w}: Permission denied`, dir) : err(`cat: ${w}: No such file or directory`); if (n.type === "dir") return err(`cat: ${w}: Is a directory`); if (!can(n, "r") || (dir && !can(dir, "x"))) return denied(`cat: ${w}: Permission denied`, n); out.push(n.content || "[Simulator: a program, not text. cat would print unreadable bytes.]"); }
      return { out: out.join("").replace(/\n$/, ""), ev: { read: words.map(res) } };
    }
    case "ls": {
      const shown = words[0] || ".", p = res(shown), n = fs[p];
      if (!n) return err(`ls: cannot access '${shown}': No such file or directory`);
      if (n.type === "file") return { out: flags.includes("l") ? long(n, shown) : shown, ev: { listed: [p] } };
      if (!can(n, "r")) return denied(`ls: cannot open directory '${shown}': Permission denied`, n);
      const kids = Object.keys(fs).filter(k => k !== p && k.slice(0, k.lastIndexOf("/") || 1) === p && (flags.includes("a") || !base(k).startsWith("."))).sort();
      const w = Math.max(0, ...kids.map(k => String(fs[k].size).length)), ow = Math.max(0, ...kids.map(k => fs[k].owner.length));
      return { out: flags.includes("l") ? [`total ${kids.length * 4}`, ...kids.map(k => long(fs[k], base(k), w, ow))].join("\n") : kids.map(base).join("  "), ev: { listed: kids } };
    }
    case "find": {
      const start = res(args[0] && !args[0].startsWith("-") ? args[0] : ".");
      if (!fs[start]) return err(`find: '${args[0]}': No such file or directory`);
      const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
      const permArg = opt("-perm"), type = opt("-type"), name = opt("-name"), want = permArg ? PERM[permArg] : null;
      if (permArg && !want) return err(`[Simulator: this lab understands -perm -4000 (or -u=s) for SUID and -perm -o+w (or -0002) for "anyone can write". ${permArg} isn't modelled.]`);
      const under = k => k === start || k.startsWith(start === "/" ? "/" : start + "/");
      const hidden = k => !root && Object.keys(fs).some(d => fs[d].type === "dir" && d !== "/" && k.startsWith(d + "/") && !can(fs[d], "x"));
      const match = k => { const n = fs[k], m = n.mode; return (!type || n.type === (type === "d" ? "dir" : "file")) && (!name || glob(name).test(base(k))) && (!want || (want === "suid" ? /[sS]/.test(m[2]) : m[7] === "w")); };
      const found = Object.keys(fs).filter(k => under(k) && !hidden(k) && match(k)).sort();
      const errs = quiet || root ? [] : Object.keys(fs).filter(d => under(d) && fs[d].type === "dir" && !can(fs[d], "r") && !hidden(d)).map(d => `find: '${d}': Permission denied`);
      const out = [...found, ...errs].sort((a, b) => a.replace(/^find: '/, "").localeCompare(b.replace(/^find: '/, ""))).join("\n");
      return { out, tip: errs.length ? "The \"Permission denied\" lines are folders find can't look inside as you. Add 2>/dev/null to hide error lines, or run it with sudo." : null, ev: { found, want, start } };
    }
    case "chmod": {
      if (words.length < 2) return err("chmod: missing operand\nTry 'chmod --help' for more information.");
      const [spec, file] = [args.find(a => !/^-R$/.test(a)), words[words.length - 1]];
      const p = res(file), n = fs[p];
      if (!n) return err(`chmod: cannot access '${file}': No such file or directory`);
      const mode = chmodSpec(n.mode, spec);
      if (!mode) return err(`chmod: invalid mode: '${spec}'\nTry 'chmod --help' for more information.`);
      if (!root && n.owner !== USER) return denied(`chmod: changing permissions of '${file}': Operation not permitted`, n);
      n.mode = mode;
      const tip = SUID_OK.includes(p) && !/[sS]/.test(mode[2]) ? `${base(p)} is meant to be SUID: it lets ordinary users do one safe job as root (like changing their own password). Put it back with sudo chmod u+s ${p}.`
        : p === BAD.cron && !/x/.test(mode[2]) ? "cron runs this script, so its owner (root) still needs x. Try chmod 755: rwx for root, r-x for everyone else."
        : p === BAD.cron && mode[7] === "w" ? "Others can still write to it (the w in the last three letters), so anyone can still change what root runs. Try chmod 755."
        : mode[7] === "w" && n.type === "file" ? `That lets everyone change ${base(p)}. On a server, files almost never need w for others.` : null;
      return { out: "", tip, ev: { path: p, mode } };
    }
    case "rm": {
      if (!words.length) return err("rm: missing operand");
      const p = res(words[0]), n = fs[p], dir = fs[p.slice(0, p.lastIndexOf("/")) || "/"];
      if (!n) return dir && !can(dir, "x") ? denied(`rm: cannot remove '${words[0]}': Permission denied`, dir) : err(`rm: cannot remove '${words[0]}': No such file or directory`);
      if (n.type === "dir") return err(`rm: cannot remove '${words[0]}': Is a directory`);
      if (!root && !(dir && dir.owner === USER)) return denied(`rm: cannot remove '${words[0]}': Permission denied`, dir);
      if (!p.startsWith("/etc/sudoers.d/") && !p.startsWith(HOME)) return err(`[Simulator: this lab only lets you delete files in /etc/sudoers.d or your home, so the server keeps working.]`);
      delete fs[p];
      return { out: "", ev: { removed: p } };
    }
    case "vim": case "vi": case "nano": case "visudo": case "sudoedit":
      return err(`[Simulator: ${c} is real, but this lab has no editor. To take away a sudoers drop-in rule here, delete its file with sudo rm.]`);
    default: {
      // dir and type exist on Linux too (GNU dir; bash's type builtin), so they get a Simulator note, not "command not found" (5 Dec audit).
      if (c === "dir") return err("[Simulator: dir is a real Linux command (GNU's ls -C), but this lab doesn't model it.]", "Use ls -l here: it also shows owners and permissions, which this lab is about.");
      if (c === "type") return err("[Simulator: type is a bash builtin that says what kind of command a name is; this lab doesn't model it.]", "In Windows, type shows a file. On Linux, read a file with cat.");
      const win = { cls: "clear", del: "rm", copy: "cp", ipconfig: "ip a", findstr: "grep" };
      if (win[c]) return err(`${c}: command not found`, `${c} is a Windows command. On Linux it's ${win[c]}${["ls", "cat", "clear", "rm"].includes(win[c]) ? "" : " (not in this lab)"}.`);
      if (REAL.includes(c)) return err(`[Simulator: ${c} is a real Linux command, but this lab doesn't model it. Type help to see what it does model.]`);
      return err(`${c}: command not found`, /^[A-Z]/.test(c) && ["Ls", "Cat", "Cd", "Find", "Sudo", "Chmod", "Rm"].includes(c) ? `Linux commands are lower case: ${c.toLowerCase()}.` : "Type help to see the commands this lab models.");
    }
  }
}

// Objectives from what was run and the state of the box.
export function judge(box) {
  const ev = box.events, open = paths(box);
  const suidOk = SUID_OK.every(p => /[sS]/.test(box.fs[p].mode[2]));
  return {
    hunt: ev.some(e => e.cmd === "find" && e.want === "suid" && e.start === "/" && (e.found || []).includes(BAD.suid)),
    suid: !open.suid && suidOk,
    look: ev.some(e => (e.read || []).includes("/etc/crontab")) && ev.some(e => (e.listed || []).includes(BAD.cron)),
    cron: !open.cron && /x/.test(box.fs[BAD.cron].mode[2]),
    rule: ev.some(e => (e.cmd === "sudo-l" && e.who === "dev") || (e.read || []).includes(BAD.sudo)),
    sudo: !open.sudo,
  };
}

// The picture: any user on the left, root on the right, three paths between.
// [key, label, wire, label y, the point halfway along (where the tick sits when it closes)]
const PATHS = [["suid", "SUID find", "M112 88 C 220 20, 360 20, 474 88", 16, 37], ["cron", "Cron script", "M114 100H472", 90, 100], ["sudo", "sudo vim", "M112 112 C 220 180, 360 180, 474 112", 186, 163]];

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const box = createBox(), done = new Set(solved);
  let finished = lab.tasks.every(t => done.has(t.id)), hint = { id: null, level: 0 }, pulsing = true;
  root.innerHTML = `<div class="pe-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="pe-map-h"><h2 id="pe-map-h">Paths to root</h2>
      <svg class="pe-map" viewBox="0 0 600 200" aria-hidden="true">
        <g class="pe-node"><circle cx="80" cy="100" r="34"/><text x="80" y="96">any</text><text x="80" y="112">user</text></g>
        <g class="pe-node root"><circle cx="510" cy="100" r="38"/><text x="510" y="96">root</text><text x="510" y="112" class="pe-sm">everything</text></g>
        ${PATHS.map(([k, label, d, ly, my]) => `<g class="pe-path" id="pe-${k}"><path d="${d}"/><text x="293" y="${ly}">${label}</text><g class="pe-block"><circle cx="293" cy="${my}" r="10"/><path d="M288 ${my}l4 4l7 -8"/></g></g>`).join("")}
        <g id="pe-fly"></g>
      </svg>
      <ul class="pe-legend" id="pe-legend" aria-live="polite"></ul>
    </section>
    <section class="panel pe-shell" aria-labelledby="pe-sh-h"><h2 id="pe-sh-h">jo@web-01</h2>
      <div class="pe-out" id="pe-out" role="log" aria-label="Terminal output"><div class="pe-l muted">Ubuntu 22.04.3 LTS. You're jo, an admin on web-01. Start with: cat report.txt</div></div>
      <form class="pe-in" id="pe-form"><label for="pe-cmd" class="pe-prompt" id="pe-prompt">${esc(prompt(box))}</label><input id="pe-cmd" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="pe-prompt"></form>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="pe-n"></span></div><ol class="sq-tasks" id="pe-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real server</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q), NS = "http://www.w3.org/2000/svg";
  const print = (text, cls = "") => { const d = document.createElement("div"); d.className = `pe-l ${cls}`; d.textContent = text; $("#pe-out").append(d); $("#pe-out").scrollTop = $("#pe-out").scrollHeight; };

  const drawMap = () => {
    const open = paths(box);
    PATHS.forEach(([k]) => $(`#pe-${k}`).classList.toggle("shut", !open[k]));
    $("#pe-legend").innerHTML = PATHS.map(([k, label]) => `<li class="${open[k] ? "open" : "shut"}">${open[k] ? "Open" : "Closed"}: ${esc(label)}</li>`).join("");
  };
  // A pulse runs along each open path, again and again, until it's closed.
  const pulse = async () => {
    while (pulsing && root.isConnected) {
      const open = paths(box), live = PATHS.filter(([k]) => open[k]);
      if (!live.length || reducedMotion()) { await new Promise(r => setTimeout(r, 1500)); continue; }
      await Promise.all(live.map(async ([k]) => {
        const fly = $("#pe-fly"), path = $(`#pe-${k} > path`); if (!fly || !path) return;
        const g = document.createElementNS(NS, "g"); g.setAttribute("class", "pe-dot"); g.innerHTML = `<circle r="6"/>`; fly.append(g);
        await stream(path, [g], { ms: 1600 });
      }));
      await new Promise(r => setTimeout(r, 700));
    }
  };
  // The next command in a task's walk that hasn't been run yet (the cron task needs two).
  const step = t => { const cmds = t.walk.map(w => w[2]); return cmds.find(c => !box.events.some(e => e.line === c)) || cmds[cmds.length - 1]; };
  const drawTasks = () => {
    const got = judge(box);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    const now = lab.tasks.find(t => !done.has(t.id));
    if (hint.id && hint.id !== now?.id) hint = { id: null, level: 0 };
    $("#pe-tasks").innerHTML = lab.tasks.map(t => {
      const sh = shape(step(t));
      const box2 = t !== now ? "" : `<div class="pe-hint">${hint.id === t.id ? `${hint.level >= 1 ? `<p>${esc(t.nudge)}</p>` : ""}${hint.level >= 2 && sh ? `<p class="mono">${esc(sh)}</p>` : ""}${hint.level >= 3 ? `<p class="mono">${esc(step(t))}</p><button type="button" class="btn ghost" data-runit>Run it</button>` : ""}` : ""}${hint.level < 3 || hint.id !== t.id ? `<button type="button" class="link-btn" data-hint>${hint.id === t.id ? "More help" : "Hint"}</button>` : ""}</div>`;
      return `<li class="${done.has(t.id) ? "got" : t === now ? "now" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${t.found ? `<b>What that showed:</b> ${esc(t.found)} ` : ""}${esc(t.why)}</span>` : box2}</li>`;
    }).join("");
    $("#pe-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; pulsing = false; onComplete(); globalThis.PN_patch?.("Three paths, three fixes. That's a privilege escalation audit.", 5000); }
  };
  const hist = []; let back = 0, misses = 0;
  const go = line => {
    print(`${prompt(box)} ${line}`, "cmd");
    hist.push(line); back = hist.length;
    const before = done.size, r = run(box, line);
    if (r.clear) { $("#pe-out").innerHTML = ""; }
    else if (r.out) print(r.out, r.error ? "err" : "");
    if (r.tip) print(`[Tip: ${r.tip}]`, "tip");
    $("#pe-prompt").textContent = prompt(box);
    drawMap(); drawTasks();
    // Two mistakes in a row open the hint at the command's shape (rejected commands never move the objectives on).
    misses = done.size > before ? 0 : r.error ? misses + 1 : 0;
    const now = lab.tasks.find(t => !done.has(t.id));
    if (misses >= 2 && now && (hint.id !== now.id || hint.level < 2)) { hint = { id: now.id, level: shape(step(now)) ? 2 : 3 }; drawTasks(); print("[Tip: Stuck? The hint under the current objective now shows the shape of the command.]", "tip"); }
  };
  $("#pe-cmd").addEventListener("keydown", e => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault(); back = Math.max(0, Math.min(hist.length, back + (e.key === "ArrowUp" ? -1 : 1)));
    $("#pe-cmd").value = hist[back] || "";
  });
  $("#pe-form").addEventListener("submit", e => { e.preventDefault(); const v = $("#pe-cmd").value; $("#pe-cmd").value = ""; if (v.trim()) go(v); });
  root.addEventListener("click", e => {
    const now = lab.tasks.find(t => !done.has(t.id)); if (!now) return;
    if (e.target.closest("[data-hint]")) { const sh = shape(step(now)); hint = { id: now.id, level: hint.id === now.id ? (hint.level === 1 && sh ? 2 : 3) : 1 }; drawTasks(); root.querySelector("[data-hint], [data-runit]")?.focus(); return; }
    if (e.target.closest("[data-runit]")) { go(step(now)); $("#pe-cmd").focus(); }
  });
  drawMap(); drawTasks(); pulse();
}
