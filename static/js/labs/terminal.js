// Simulated Linux terminal: a small set of real commands over a file system defined in content/labs.json.
// createShell() is pure logic (tested in tests/labs.test.mjs); mount() is the on-page terminal.

import { guide, dock } from "./guide.js";
import * as SAVE from "./labsave.js";
import { createCmd, readCmdPrompt } from "./cmd.js";
import { createPowerShell, readPowerShellPrompt } from "./powershell.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = v => JSON.parse(JSON.stringify(v));

const MAN = {
  help: "help: list the commands this terminal supports",
  pwd: "pwd: print the folder you're in (print working directory)",
  whoami: "whoami: print the user you're logged in as",
  ls: "ls [-a] [-l] [path]: list a folder. -a shows hidden files (names starting with .), -l shows permissions, owner and size. Flags combine: ls -la. On Ubuntu, ll is short for ls -alF",
  cd: "cd [path]: change folder. cd .. goes up one, cd ~ (or just cd) goes home, cd - goes back",
  cat: "cat file...: print a file's contents",
  grep: "grep [-i] [-n] [-v] [-c] [-r] pattern file: print lines containing pattern. -i ignores case, -n numbers lines, -v shows lines that don't match, -c counts, -r searches a whole folder",
  find: "find [path] -name pattern: search for files by name. * matches anything, e.g. find / -name \"*.sh\"",
  mkdir: "mkdir [-p] folder: make a new folder",
  touch: "touch file: create an empty file (or update its time)",
  rm: "rm [-r] path: delete a file (-r to delete a folder and everything in it). There is no recycle bin",
  chmod: "chmod mode file: change permissions, e.g. chmod +x script.sh or chmod 755 script.sh",
  echo: "echo text: print text",
  history: "history: list the commands you've typed",
  clear: "clear: clear the screen",
  man: "man command: a one-line manual for a command",
  head: "head [-n N] [file]: print the first N lines (default 10). Often used after a pipe: grep Failed auth.log | head -n 3",
  tail: "tail [-n N] [file]: print the last N lines (default 10). Logs grow at the bottom, so tail shows the newest entries",
  wc: "wc -l [file]: count lines. grep Failed auth.log | wc -l counts the failed logins",
  sort: "sort [-r] [-n] [file]: sort lines (-r reverses, -n sorts by number)",
  uniq: "uniq [-c] [file]: collapse repeated neighbouring lines (-c counts them). Run sort first so repeats sit together",
  cut: "cut -d ' ' -f N [file]: print field N of each line, splitting on the -d character",
  awk: "awk '{print $N}' [file]: print field N of each line (split on spaces). $NF is the last field, $(NF-1) the one before",
  less: "less file: read a file a screen at a time (here it prints the whole file, like cat)",
  id: "id: show your user ID and groups",
  ps: "ps: list the processes running now. ps aux is the usual form. Pipe it into grep to keep one line",
  sed: "sed -i 's/old/new/' file: replace the first old with new, in that file. This terminal only does that one form",
  cp: "cp source dest: copy a file. The original stays. cp file folder puts the copy inside that folder. This terminal does not copy a folder.",
  mv: "mv source dest: move or rename a file. The original name is gone. This terminal does not move a folder.",
};
// Beginner-friendly command lessons shown by help <command> and man <command>.
// Keep examples runnable in this simulator; explain each part, not just the syntax.
const TEACH = {
  ps: `ps - show running processes

A process is a program that is currently running. ps takes a snapshot of the processes the system can see.

Try: ps
Then: ps aux

What does aux mean?
  a  include processes belonging to other users
  u  use a user-oriented table (USER, %CPU, %MEM, and more)
  x  include processes without a controlling terminal

These letters are the traditional BSD-style options used by Linux's procps ps command. They are not three separate commands.

Read the columns:
  USER     account running the process
  PID      process ID, a number identifying this process
  %CPU     recent share of CPU time
  %MEM     share of physical memory
  VSZ      virtual memory size
  RSS      resident memory currently in RAM
  TTY      controlling terminal, or ? if there is none
  STAT     process state
  START    when it began
  TIME     CPU time used
  COMMAND  program and its arguments

To find one process:
  ps aux | grep sshd

The | pipe sends ps output into grep. grep sshd keeps lines containing the text sshd (the SSH server). The result is easier to scan than the full process list.

Note: grep matches its own line too (grep --color=auto sshd), because it is running while ps takes its snapshot. Check the COMMAND column rather than assuming every matching line is the target.`,
  grep: `grep - search text for matching lines

grep reads text and prints the lines containing a pattern.

Shape: grep [options] pattern file

Example: grep Failed /var/log/auth.log
  grep                       the search command
  Failed                     the text to find
  /var/log/auth.log           the file to search

Useful options:
  -i  ignore upper/lower case
  -n  show each matching line's number
  -v  show lines that do NOT match
  -c  print only the number of matching lines
  -r  search files inside a folder recursively

Quotes keep a phrase together:
  grep "Failed password" auth.log

A pipe sends one command's output to another:
  grep Failed auth.log | wc -l

This finds matching lines first, then counts them. The second command receives the first command's output; it does not read the file again.`,
  pipe: `The pipe character | connects commands

A pipe takes the output from the command on its left and gives it to the command on its right as input.

Example:
  grep Failed auth.log | wc -l

Step 1: grep reads auth.log and prints only lines containing Failed.
Step 2: | passes those matching lines onwards.
Step 3: wc -l counts the lines it receives.

Think of it as a small production line: filter first, count second.

Both sides need a command. "grep Failed auth.log |" is incomplete.`,
  ls: `ls - list files and folders

Try: ls
It lists the visible items in your current folder.

Useful options:
  -a  include hidden names (names beginning with a dot)
  -l  show a long listing with permissions, owner, size and date
  -h  show file sizes in a readable form when used with -l

Examples:
  ls -a
  ls -l
  ls -lah /var/log

A path after the options tells ls which folder to list. If you leave it out, ls uses your current folder.`,
  cd: `cd - change directory (folder)

A directory is another name for a folder. cd changes the terminal's current location.

Examples:
  cd /var/log   go to /var/log
  cd ..         go up one folder
  cd ~          go to your home folder
  cd            also go home
  cd -          return to the previous folder

Use pwd afterwards to check where you are. Relative paths start from your current folder; absolute paths start at /, the root of the Linux file system.`,
  pwd: `pwd - print working directory

The working directory is the folder the terminal is currently using. pwd prints its full path.

Try:
  pwd
  cd /var/log
  pwd

The second result should be /var/log. Commands that use a relative filename look in this folder unless you give them another path.`,
  cat: `cat - display a file's contents

cat prints a file's text directly in the terminal.

Example:
  cat notes.txt

You can give it more than one filename. cat joins their contents together. It does not edit the file.

For a very long file, use less to read it a screen at a time. This simulator prints the whole file for less, so paging is simplified.`,
  find: `find - search for files and folders by name

Shape: find starting-folder -name pattern

Example:
  find / -name backup.sh

  find       search the file system
  /          start at the root folder
  -name      match the item's name
  backup.sh  the name to look for

Use quotes around patterns containing * so the shell does not expand them first:
  find / -name "*.log"

* means any number of characters. Searching from / can take longer on a real machine; narrow the starting folder when you can.`,
  chmod: `chmod - change file permissions

Linux permissions control who can read (r), write (w) or execute (x) a file.

Example:
  chmod +x backup.sh

This adds execute permission. It does not run the script; it only allows it to be run.

Numeric permissions use three digits: owner, group, everyone else.
  4 = read, 2 = write, 1 = execute
  7 = 4+2+1 = rwx
  5 = 4+1   = r-x
  4         = r--

Example: chmod 755 backup.sh gives the owner rwx and everyone else r-x.

Be careful: changing permissions can expose files or prevent programs from working.`,
  wc: `wc - count lines, words or bytes

wc reports counts from a file or from input sent through a pipe.

Options:
  -l  count lines
  -w  count words
  -c  count bytes

Examples:
  wc -l auth.log
  grep Failed auth.log | wc -l

In the second example, grep supplies only matching lines and wc -l counts those lines. The number is a count, not the matching text itself.`,
  head: `head - show the beginning of a file or input

By default, head prints the first 10 lines.

Examples:
  head auth.log
  head -n 3 auth.log
  grep Failed auth.log | head -n 3

-n 3 means show three lines. With a pipe, head takes the first three lines produced by the command on its left.`,
  tail: `tail - show the end of a file or input

By default, tail prints the last 10 lines. This is useful because new log entries are usually added at the end.

Examples:
  tail auth.log
  tail -n 5 auth.log

On a real Linux system, tail -f auth.log keeps watching and prints new lines as they arrive. This simulator does not keep a live file open.`,
  wget: `wget - download a file from a URL

wget is a real Linux command-line downloader. It requests a URL and saves the response as a file.

Example:
  wget https://example.com/file.zip

This lab does not simulate wget downloads. In the "What is running?" scenario, wget appears in the process list because the web server's account, www-data, is downloading a script. You are identifying that running process, not starting a download.

In that lab, use ps aux to list processes, then grep wget to narrow the output.`,
};
const HELP_INDEX = [
  "Navigation: pwd, cd, ls",
  "Read and search: cat, less, head, tail, grep, find",
  "Process and system: ps, whoami, id",
  "Files and permissions: touch, mkdir, cp, mv, rm, chmod",
  "Text and pipelines: echo, wc, sort, uniq, cut, awk, sed",
  "Other: history, clear, man",
];

// Ubuntu's default ~/.bashrc defines ll, la and l. dir is a real GNU coreutils command: ls -C in columns (5 Dec
// audit: it was answered "command not found" with a Windows tip, but Ubuntu has it).
const ALIASES = { ll: "ls -alF", la: "ls -A", l: "ls -CF", dir: "ls -C" };
// Real commands this terminal doesn't model: say so, rather than "command not found", which suggests they don't exist.
const REAL = ["nano", "vi", "vim", "top", "htop", "kill", "uname", "df", "du", "free", "ip", "ifconfig", "ping", "ssh", "scp", "curl", "wget",
  "apt", "apt-get", "systemctl", "journalctl", "chown", "chgrp", "tar", "zip", "unzip", "who", "w", "last", "which", "file", "stat", "diff", "tr", "tee",
  "xargs", "su", "passwd", "useradd", "crontab", "netstat", "ss", "lsof", "dig", "nslookup", "more", "tree", "ln"];

export const normalize = parts => {
  const out = [];
  for (const p of parts) { if (!p || p === ".") continue; if (p === "..") out.pop(); else out.push(p); }
  return "/" + out.join("/");
};
const parent = p => (p === "/" ? "/" : normalize(p.split("/").slice(0, -1)));
const base = p => p.split("/").filter(Boolean).pop() || "/";

// Split a command line into words, keeping "quoted strings" together.
export function tokenize(line) {
  const out = []; let cur = "", q = null, has = false;
  for (const ch of line) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (cur || has) out.push(cur); cur = ""; has = false; continue; }
    cur += ch;
  }
  if (cur || has) out.push(cur);
  return out;
}

// Split on | outside quotes: "grep x f | head" -> ["grep x f ", " head"].
export function splitPipes(line) {
  const out = [""]; let q = null;
  for (const ch of line) {
    if (q) { if (ch === q) q = null; }
    else if (ch === '"' || ch === "'") q = ch;
    else if (ch === "|") { out.push(""); continue; }
    out[out.length - 1] += ch;
  }
  return out;
}

const glob = pat => new RegExp("^" + pat.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");

function applyMode(mode, spec) {
  if (/^[0-7]{3}$/.test(spec)) {
    return [...spec].map(d => { const n = Number(d); return (n & 4 ? "r" : "-") + (n & 2 ? "w" : "-") + (n & 1 ? "x" : "-"); }).join("");
  }
  const m = spec.match(/^([ugoa]*)([+-])([rwx]+)$/);
  if (!m) return null;
  const who = m[1] && m[1] !== "a" ? m[1] : "ugo";
  const chars = mode.split("");
  for (const w of who) {
    const off = { u: 0, g: 3, o: 6 }[w];
    for (const p of m[3]) { const i = off + "rwx".indexOf(p); chars[i] = m[2] === "+" ? p : "-"; }
  }
  return chars.join("");
}

// A teaching subset: names, text, numbers, print, one for-loop that reads a file,
// if "text" in name:, if name == "text":, if name != "text":, and else: under that if.
// No elif and no and. Anything else is refused.
function runPy(src, readFile) {
  const lines = src.replace(/\r/g, "").split("\n");
  const env = {};
  const out = [];
  const indentOf = s => (s.match(/^[ ]*/) || [""])[0].length;
  const atom = s => {
    s = s.trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
    if (/^-?\d+$/.test(s)) return Number(s);
    if (Object.prototype.hasOwnProperty.call(env, s)) return env[s];
    throw new Error(`NameError: name '${s}' is not defined`);
  };
  function block(from, min, until) {
    let i = from;
    while (i < until) {
      const line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) { i++; continue; }
      const at = indentOf(line);
      if (at < min) break;
      if (at !== min) throw new Error("IndentationError");
      const t = line.trim();
      i++;
      let m;
      if ((m = t.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/))) {
        const rhs = m[2].trim();
        const inc = rhs.match(/^([A-Za-z_]\w*)\s*\+\s*1$/);
        env[m[1]] = inc ? Number(atom(inc[1])) + 1 : atom(rhs);
      } else if ((m = t.match(/^print\((.*)\)$/))) {
        out.push(String(atom(m[1])));
      } else if ((m = t.match(/^for\s+([A-Za-z_]\w*)\s+in\s+open\((.+)\)\s*:$/))) {
        const v = m[1], path = String(atom(m[2]));
        const text = readFile(path);
        if (text == null) throw new Error(`FileNotFoundError: ${path}`);
        const body = i;
        let end = i;
        while (end < until) {
          const next = lines[end];
          if (!next.trim()) { end++; continue; }
          if (indentOf(next) <= at) break;
          end++;
        }
        for (const row of text.split("\n")) { env[v] = row; block(body, at + 4, end); }
        i = end;
      } else if ((m = t.match(/^if\s+([A-Za-z_]\w*)\s*!=\s*(.+)\s*:$/)) || (m = t.match(/^if\s+([A-Za-z_]\w*)\s*==(?!=)\s*(.+)\s*:$/)) || (m = t.match(/^if\s+(.+)\s+in\s+([A-Za-z_]\w*)\s*:$/))) {
        const ne = /^if\s+[A-Za-z_]\w*\s*!=/.test(t);
        const eq = !ne && /^if\s+[A-Za-z_]\w*\s*==(?!=)/.test(t);
        const left = eq || ne ? atom(m[1]) : String(atom(m[1]));
        const matched = ne ? left !== atom(m[2]) : eq ? left === atom(m[2]) : String(env[m[2]] ?? "").includes(left);
        const body = i;
        let end = i;
        while (end < until) {
          const next = lines[end];
          if (!next.trim()) { end++; continue; }
          if (indentOf(next) <= at) break;
          end++;
        }
        if (matched) block(body, at + 4, end);
        i = end;
        if (i < until && indentOf(lines[i]) === at && lines[i].trim() === "else:") {
          i++;
          const ebody = i;
          let eend = i;
          while (eend < until) {
            const next = lines[eend];
            if (!next.trim()) { eend++; continue; }
            if (indentOf(next) <= at) break;
            eend++;
          }
          if (!matched) block(ebody, at + 4, eend);
          i = eend;
        }
      } else if (t === "else:") {
        throw new Error("else has to follow an if, on the same indent");
      } else throw new Error(`This terminal's Python doesn't know this line yet: ${t}`);
    }
  }
  try { block(0, 0, lines.length); return { out: out.join("\n") }; }
  catch (e) { return { error: e.message }; }
}

export function createShell(lab) {
  const state = { cwd: lab.home, prev: lab.home, fs: clone(lab.fs), history: [], events: [] };
  const home = lab.home, user = lab.user;

  const resolve = p => {
    if (!p || p === "~") return home;
    if (p.startsWith("~/")) p = home + p.slice(1);
    return normalize((p.startsWith("/") ? p : state.cwd + "/" + p).split("/"));
  };
  const node = p => state.fs[p];
  const children = dir => Object.keys(state.fs).filter(p => p !== dir && parent(p) === dir).sort();
  // You can write where you own the folder, in your home, or in /tmp (world-writable).
  // Like Linux: the owner gets the first three permission bits, everyone else the last three (groups aren't modelled).
  const may = (n, what) => (n.owner === user ? n.mode.slice(0, 3) : n.mode.slice(6, 9)).includes(what);
  const canWrite = dir => { const d = node(dir); return d && (d.owner === user || dir === "/tmp" || dir.startsWith(home)); };
  const short = p => (p === home ? "~" : p.startsWith(home + "/") ? "~" + p.slice(home.length) : p);
  const log = ev => state.events.push(ev);

  const sizeOf = n => (n.type === "dir" ? 4096 : (n.content || "").length);
  const longLine = (p, n) => `${n.type === "dir" ? "d" : "-"}${n.mode} 1 ${n.owner.padEnd(7)} ${n.owner.padEnd(7)} ${String(sizeOf(n)).padStart(5)} Oct 14 09:12 ${base(p)}`;

  const err = msg => ({ out: msg, error: true });

  // A pipeline runs left to right; each command's output becomes the next one's input (stdin).
  function run(line) {
    const raw = line.trim();
    if (!raw) return { out: "" };
    state.history.push(raw);
    const segs = splitPipes(raw).map(x => x.trim());
    if (segs.some(x => !x)) return err("bash: syntax error near unexpected token `|'");
    state.pipeline = segs;
    let res = null;
    for (let i = 0; i < segs.length; i++) {
      res = exec(segs[i], i ? res.out : null, i < segs.length - 1);
      if (res.error || res.clear) return res;
    }
    if (segs.length > 1) log({ cmd: "pipe", cmds: segs.map(x => tokenize(x)[0]), segments: segs, out: res.out });
    return res;
  }

  // Text to filter: piped input if there is no file argument, otherwise the file(s).
  function input(name, files, stdin) {
    if (!files.length) return stdin === null ? err(`${name}: no input. Give a file, or pipe something in: cat file | ${name}`) : { text: stdin };
    const outs = [];
    for (const w of files) {
      const p = resolve(w), n = node(p);
      if (!n) return err(`${name}: ${w}: No such file or directory`);
      if (n.type === "dir") return err(`${name}: ${w}: Is a directory`);
      if (!may(n, "r")) return err(`${name}: ${w}: Permission denied`);
      outs.push(n.content || "");
    }
    return { text: outs.join("\n") };
  }
  const lines = t => (t === "" ? [] : t.replace(/\n$/, "").split("\n"));
  // -n 5, -n5 or -5
  function count(args, dflt) {
    const i = args.indexOf("-n");
    if (i >= 0) return { n: Number(args[i + 1]), rest: args.filter((_, j) => j !== i && j !== i + 1) };
    const short = args.find(a => /^-n?\d+$/.test(a));
    if (short) return { n: Number(short.replace(/^-n?/, "")), rest: args.filter(a => a !== short) };
    return { n: dflt, rest: args };
  }

  function exec(raw, stdin, piped = false) {
    let [cmd, ...args] = tokenize(raw);
    if (ALIASES[cmd]) { const [c, ...a] = tokenize(ALIASES[cmd]); cmd = c; args = [...a, ...args]; }
    if (cmd === "more") cmd = "less";
    const flags = args.filter(a => /^-[a-zA-Z]+$/.test(a)).join("").replace(/-/g, "");
    const words = args.filter(a => !/^-[a-zA-Z]+$/.test(a));
    if (args.includes("--help") && (TEACH[cmd] || MAN[cmd])) return { out: TEACH[cmd] || `Usage: ${MAN[cmd]}\nThis is a short simulator reference, not the full manual.` };

    // Running a program by path: ./script.sh or /opt/backup/backup.sh
    if (cmd.includes("/")) {
      const p = resolve(cmd), n = node(p);
      log({ cmd: "exec", path: p, ok: false });
      if (!n) return err(`bash: ${cmd}: No such file or directory`);
      if (n.type === "dir") return err(`bash: ${cmd}: Is a directory`);
      if (!may(n, "x")) return err(`bash: ${cmd}: Permission denied`);
      state.events[state.events.length - 1].ok = true;
      const out = (n.content || "").split("\n").map(l => l.match(/^echo\s+["']?(.*?)["']?$/)).filter(Boolean).map(m => m[1]).join("\n");
      return { out };
    }

    switch (cmd) {
      case "help": {
        if (words[0]) {
          const name = words[0].toLowerCase();
          if (TEACH[name]) return { out: TEACH[name] };
          if (MAN[name]) return { out: `${MAN[name]}\n\nTry "help ${name}" or "man ${name}" for a fuller explanation.\nExample: ${name} --help` };
          if (REAL.includes(name)) return { out: `${name} is a real Linux command, but this learning terminal does not simulate it.\n\nFor example, wget downloads files from a URL. This lab may show wget in process output, but cannot run a real download.\n\nTry help ps to learn how to inspect running processes.` };
          return err(`No help available for ${name}. Type help to see the commands this terminal supports.`);
        }
        return { out: `Commands you can practise\n\n${HELP_INDEX.join("\n")}\n\nType help <command> to learn what it does, what its options mean and how to use it.\nExample: help ps\n\nType help pipe to learn how | connects commands. Run a command with --help for its quick reference.` };
      }
      case "man": return words[0] && (TEACH[words[0].toLowerCase()] || MAN[words[0].toLowerCase()])
        ? { out: TEACH[words[0].toLowerCase()] || MAN[words[0].toLowerCase()] }
        : err(`No manual entry for ${words[0] || "(nothing)"}. Try help for the supported commands.`);
      case "pwd": log({ cmd }); return { out: state.cwd };
      case "whoami": log({ cmd }); return { out: user };
      case "id": log({ cmd }); return { out: `uid=1000(${user}) gid=1000(${user}) groups=1000(${user})` };
      case "echo": return { out: words.join(" ") };
      case "type": {  // bash's builtin, as on Ubuntu 22.04 (usrmerge: commands live in /usr/bin; .bashrc colours ls and grep)
        if (!words.length) return { out: "" };
        const BUILT = ["cd", "pwd", "echo", "history", "type", "help", "exit", "export", "alias", "kill"];
        const COLOUR = { ls: "ls --color=auto", grep: "grep --color=auto" };
        const lines = [], miss = [];
        for (const w of words) {
          if (COLOUR[w]) lines.push(`${w} is aliased to \`${COLOUR[w]}'`);
          else if (w === "dir") lines.push("dir is /usr/bin/dir");
          else if (ALIASES[w]) lines.push(`${w} is aliased to \`${ALIASES[w]}'`);
          else if (BUILT.includes(w)) lines.push(`${w} is a shell builtin`);
          else if (MAN[w] || REAL.includes(w) || ["sudo", "python3"].includes(w)) lines.push(`${w} is /usr/bin/${w}`);
          else miss.push(`bash: type: ${w}: not found`);
        }
        return miss.length ? { out: [...lines, ...miss].join("\n"), error: true } : { out: lines.join("\n") };
      }
      case "history": return { out: state.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join("\n") };
      case "clear": return { out: "", clear: true };
      case "sudo": return err(`${user} is not in the sudoers file. This incident will be reported.`);
      case "exit": return { out: "logout (not really: this terminal stays open)" };
      case "cd": {
        const target = words[0] === "-" ? state.prev : resolve(words[0]);
        const n = node(target);
        if (!n) return err(`bash: cd: ${words[0]}: No such file or directory`);
        if (n.type !== "dir") return err(`bash: cd: ${words[0]}: Not a directory`);
        state.prev = state.cwd; state.cwd = target; log({ cmd, path: target });
        return { out: words[0] === "-" ? target : "" };
      }
      case "ls": {
        const target = resolve(words[0] || ".");
        const n = node(target);
        if (!n) return err(`ls: cannot access '${words[0]}': No such file or directory`);
        log({ cmd, path: target, flags });
        // -F marks folders with / and runnable files with *; -A shows hidden files but not . and ..
        const mark = (p, x) => (!flags.includes("F") ? "" : x.type === "dir" ? "/" : /x/.test(x.mode) ? "*" : "");
        if (n.type === "file") return { out: (flags.includes("l") ? longLine(target, n) : base(target)) + mark(target, n) };
        let names = children(target);
        const dots = flags.includes("a");
        if (!dots && !flags.includes("A")) names = names.filter(p => !base(p).startsWith("."));
        if (flags.includes("l")) return { out: [`total ${names.length * 4}`, ...(dots ? [longLine(".", n).replace(/ \.$/, " .") + (flags.includes("F") ? "/" : ""), longLine("..", node(parent(target))).replace(/ \.\.$/, " ..") + (flags.includes("F") ? "/" : "")] : []), ...names.map(p => longLine(p, node(p)) + mark(p, node(p)))].join("\n"), dirs: names.filter(p => node(p).type === "dir").map(base) };
        const listed = (dots ? [".", ".."] : []).concat(names.map(p => base(p) + mark(p, node(p))));
        return { out: listed.join(piped ? "\n" : "  "), dirs: [".", "..", ...names.filter(p => node(p).type === "dir").map(base)] };
      }
      case "cat": {
        if (!words.length) return err("cat: missing file name");
        const outs = [];
        for (const w of words) {
          const p = resolve(w), n = node(p);
          if (!n) return err(`cat: ${w}: No such file or directory`);
          if (n.type === "dir") return err(`cat: ${w}: Is a directory`);
          if (!may(n, "r")) return err(`cat: ${w}: Permission denied`);
          log({ cmd, path: p }); outs.push(n.content || "");
        }
        return { out: outs.join("\n") };
      }
      case "grep": {
        if (words.length < (stdin === null ? 2 : 1)) return err("Usage: grep [-i] [-n] [-v] [-c] [-r] pattern file");
        const [pattern, ...targets] = words;
        const ci = flags.includes("i"), invert = flags.includes("v"), rec = /[rR]/.test(flags);
        const hit = l => (ci ? l.toLowerCase().includes(pattern.toLowerCase()) : l.includes(pattern)) !== invert;
        // Each source: { shown (the path as grep prints it), p, text } or an error line. -r walks a folder's files.
        const sources = [];
        if (!targets.length) sources.push({ shown: null, p: null, text: stdin });
        for (const t of targets) {
          const p = resolve(t), n = node(p);
          if (!n) return err(`grep: ${t}: No such file or directory`);
          if (n.type === "dir") {
            if (!rec) return err(`grep: ${t}: Is a directory`);
            const pre = t.replace(/\/+$/, "");
            for (const q of Object.keys(state.fs).filter(q => q.startsWith(p === "/" ? "/" : p + "/") && state.fs[q].type === "file").sort())
              sources.push(may(state.fs[q], "r") ? { shown: `${pre}/${q.slice(p === "/" ? 1 : p.length + 1)}`, p: q, text: state.fs[q].content || "" } : { error: `grep: ${pre}/${q.slice(p === "/" ? 1 : p.length + 1)}: Permission denied` });
          } else sources.push(may(n, "r") ? { shown: t, p, text: n.content || "" } : { error: `grep: ${t}: Permission denied` });
        }
        const many = rec || targets.length > 1, out = [];
        for (const src of sources) {
          if (src.error) { out.push(src.error); continue; }
          const hits = src.text.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => hit(l));
          log({ cmd, path: src.p, pattern, ci, matched: invert ? 0 : hits.length });
          const tag = many ? `${src.shown}:` : "";
          if (flags.includes("l")) { if (hits.length) out.push(src.shown ?? "(standard input)"); }
          else if (flags.includes("c")) out.push(`${tag}${hits.length}`);
          else out.push(...hits.map(([i, l]) => tag + (flags.includes("n") ? `${i}:` : "") + l));
        }
        return { out: out.join("\n"), highlight: invert ? "" : pattern, ci };
      }
      case "find": {
        const iName = args.indexOf("-name");
        const start = resolve(args[0] && args[0] !== "-name" ? args[0] : ".");
        if (!node(start)) return err(`find: '${args[0]}': No such file or directory`);
        const re = iName >= 0 && args[iName + 1] ? glob(args[iName + 1]) : null;
        const found = Object.keys(state.fs).filter(p => (p === start || p.startsWith(start === "/" ? "/" : start + "/")) && (!re || re.test(base(p)))).sort();
        log({ cmd, start, found });
        return { out: found.join("\n") };
      }
      case "mkdir": {
        if (!words.length) return err("mkdir: missing operand");
        for (const w of words) {
          const p = resolve(w);
          if (node(p)) { if (flags.includes("p")) continue; return err(`mkdir: cannot create directory '${w}': File exists`); }
          if (!node(parent(p))) return err(`mkdir: cannot create directory '${w}': No such file or directory`);
          if (!canWrite(parent(p))) return err(`mkdir: cannot create directory '${w}': Permission denied`);
          state.fs[p] = { type: "dir", owner: user, mode: "rwxr-xr-x" }; log({ cmd, path: p });
        }
        return { out: "" };
      }
      case "touch": {
        if (!words.length) return err("touch: missing file operand");
        for (const w of words) {
          const p = resolve(w);
          if (node(p)) continue;
          if (!node(parent(p))) return err(`touch: cannot touch '${w}': No such file or directory`);
          if (!canWrite(parent(p))) return err(`touch: cannot touch '${w}': Permission denied`);
          state.fs[p] = { type: "file", owner: user, mode: "rw-r--r--", content: "" }; log({ cmd, path: p });
        }
        return { out: "" };
      }
      case "rm": {
        if (!words.length) return err("rm: missing operand");
        for (const w of words) {
          const p = resolve(w), n = node(p);
          if (!n) return err(`rm: cannot remove '${w}': No such file or directory`);
          if (n.type === "dir" && !flags.includes("r")) return err(`rm: cannot remove '${w}': Is a directory`);
          if (!canWrite(parent(p)) || p === home || p === "/") return err(`rm: cannot remove '${w}': Permission denied`);
          Object.keys(state.fs).filter(q => q === p || q.startsWith(p + "/")).forEach(q => delete state.fs[q]);
          log({ cmd, path: p });
        }
        return { out: "" };
      }
      case "cp": {
        if (words.length < 2) return err("cp: missing file operand");
        const src = resolve(words[0]), n = node(src);
        if (!n || n.type !== "file") return err(`cp: cannot stat '${words[0]}': No such file or directory`);
        if (!may(n, "r")) return err(`cp: cannot open '${words[0]}' for reading: Permission denied`);
        let dest = resolve(words[1]);
        if (node(dest)?.type === "dir") dest = (dest === "/" ? "" : dest) + "/" + base(src);
        if (!node(parent(dest)) || !canWrite(parent(dest))) return err(`cp: cannot create regular file '${words[1]}': Permission denied`);
        state.fs[dest] = { type: "file", owner: user, mode: n.mode, content: n.content || "" };
        log({ cmd, path: dest, from: src });
        return { out: "" };
      }
      case "mv": {
        if (words.length < 2) return err("mv: missing file operand");
        const src = resolve(words[0]), n = node(src);
        if (!n || n.type !== "file") return err(`mv: cannot stat '${words[0]}': No such file or directory`);
        if (!canWrite(parent(src))) return err(`mv: cannot move '${words[0]}': Permission denied`);
        let dest = resolve(words[1]);
        if (node(dest)?.type === "dir") dest = (dest === "/" ? "" : dest) + "/" + base(src);
        if (node(dest)) return err(`mv: cannot overwrite '${words[1]}'`);
        if (!node(parent(dest)) || !canWrite(parent(dest))) return err(`mv: cannot move '${words[0]}': No such file or directory`);
        state.fs[dest] = n;
        delete state.fs[src];
        log({ cmd, path: dest, from: src });
        return { out: "" };
      }
      case "chmod": {
        if (words.length < 2) return err("Usage: chmod mode file (e.g. chmod +x script.sh)");
        const [spec, file] = words;
        const p = resolve(file), n = node(p);
        if (!n) return err(`chmod: cannot access '${file}': No such file or directory`);
        if (n.owner !== user) return err(`chmod: changing permissions of '${file}': Operation not permitted`);
        const mode = applyMode(n.mode, spec);
        if (!mode) return err(`chmod: invalid mode: '${spec}'`);
        n.mode = mode; log({ cmd, path: p, mode });
        return { out: "" };
      }
      case "ps": {
        const rows = lab.procs || [
          "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND",
          "root           1  0.0  0.1  16840  2048 ?        Ss   Oct14   0:01 /sbin/init",
          "root         640  0.0  0.1  12300  1800 ?        Ss   Oct14   0:00 /usr/sbin/sshd",
          "analyst     1450  0.0  0.1  14820  3200 pts/0    Ss   08:47   0:00 -bash",
        ];
        // Like real ps: the list includes ps itself and, in a pipeline, the commands running beside it (grep shows as
        // Ubuntu's default alias, grep --color=auto). That is why the help warns that grep can match its own line.
        const top = Math.max(...rows.slice(1).map(r => Number(r.split(/\s+/)[1]) || 0));
        const mine = (pid, stat, command) => `${user.padEnd(8)} ${String(pid).padStart(7)}  0.0  0.0  10072  3412 pts/0    ${stat.padEnd(4)} 08:52   0:00 ${command}`;
        const pipe = (state.pipeline || []).length > 1 ? state.pipeline : [];
        const own = pipe.map((seg, i) => { const t = tokenize(seg); return mine(top + 52 + i, i ? "S+" : "R+", t[0] === "grep" ? ["grep", "--color=auto", ...t.slice(1)].join(" ") : t.join(" ")); });
        log({ cmd: "ps" });
        if (!args.length) {  // bare ps: only this terminal's processes, in ps's short layout (procps-ng)
          const short = [...rows.slice(1), ...(own.length ? own : [mine(top + 52, "R+", "ps")])].map(r => r.split(/\s+/)).filter(f => f[6] === "pts/0");
          return { out: ["    PID TTY          TIME CMD", ...short.map(f => `${f[1].padStart(7)} ${f[6].padEnd(8)} 00:00:00 ${f[10].replace(/^-/, "")}`)].join("\n") };
        }
        return { out: [...rows, ...(own.length ? own : [mine(top + 52, "R+", ["ps", ...args].join(" "))])].join("\n") };
      }
      case "sed": {
        // One form only: sed -i 's/old/new/' file. Anything else is refused rather than half-done.
        const spec = words.find(w => w.startsWith("s/"));
        const file = words.find(w => w !== spec);
        const m = spec && spec.match(/^s\/([^/]*)\/([^/]*)\/$/);
        if (!flags.includes("i") || !m || !file) return err("[Simulator: this terminal's sed only changes one value: sed -i 's/old/new/' file]");
        const p = resolve(file), n = node(p);
        if (!n || n.type !== "file") return err(`sed: can't read ${file}: No such file or directory`);
        if (n.owner !== user || !may(n, "w")) return err(`sed: ${file}: Permission denied`);
        if (!(n.content || "").includes(m[1])) return err(`sed: ${file}: that text is not in the file`);
        n.content = (n.content || "").replace(m[1], m[2]);
        log({ cmd: "sed", path: p });
        return { out: "" };
      }
      case "head": case "tail": {
        const { n, rest } = count(args, 10);
        if (!Number.isInteger(n) || n < 0) return err(`${cmd}: invalid number of lines`);
        const inp = input(cmd, rest, stdin); if (inp.error) return inp;
        const ls = lines(inp.text);
        log({ cmd, n, path: rest[0] ? resolve(rest[0]) : null });
        return { out: (cmd === "head" ? ls.slice(0, n) : ls.slice(Math.max(0, ls.length - n))).join("\n") };
      }
      case "wc": {
        const inp = input(cmd, words, stdin); if (inp.error) return inp;
        const ls = lines(inp.text);
        const w = inp.text.split(/\s+/).filter(Boolean).length, c = inp.text.length;
        log({ cmd, path: words[0] ? resolve(words[0]) : null, n: ls.length });
        return { out: flags.includes("l") ? String(ls.length) : `${ls.length} ${w} ${c}` };
      }
      case "sort": {
        const inp = input(cmd, words, stdin); if (inp.error) return inp;
        let ls = lines(inp.text).slice();
        ls.sort(flags.includes("n") ? (a, b) => parseFloat(a) - parseFloat(b) : (a, b) => (a < b ? -1 : a > b ? 1 : 0));
        if (flags.includes("r")) ls.reverse();
        const out = ls.join("\n");
        log({ cmd, out }); return { out };
      }
      case "uniq": {
        const inp = input(cmd, words, stdin); if (inp.error) return inp;
        const groups = [];
        for (const l of lines(inp.text)) { const g = groups[groups.length - 1]; if (g && g[0] === l) g[1]++; else groups.push([l, 1]); }
        log({ cmd }); return { out: groups.map(([l, k]) => (flags.includes("c") ? `${String(k).padStart(7)} ` : "") + l).join("\n") };
      }
      case "cut": {
        const di = args.indexOf("-d"), fi = args.indexOf("-f");
        if (fi < 0 || !/^\d+$/.test(args[fi + 1] || "")) return err("Usage: cut -d ' ' -f N file (e.g. cut -d ' ' -f 11)");
        const delim = di >= 0 ? (args[di + 1] ?? "\t") : "\t", f = Number(args[fi + 1]);
        const files = args.filter((_, j) => ![di, di + 1, fi, fi + 1].includes(j));
        const inp = input(cmd, files, stdin); if (inp.error) return inp;
        const out = lines(inp.text).map(l => l.split(delim)[f - 1] ?? "").join("\n");
        log({ cmd, out }); return { out };
      }
      case "less": {
        if (!words.length) return err("Missing filename (\"less --help\" for help)");
        return exec(["cat", ...words].join(" "), stdin, piped);
      }
      case "awk": {
        // Only the everyday form: awk [-F sep] '{print $1, $NF, $(NF-3)}' [file].
        let i = 0, sep = null;
        if (args[i] === "-F") { sep = args[i + 1]; i += 2; } else if (/^-F./.test(args[i] || "")) { sep = args[i].slice(2); i += 1; }
        const prog = args[i] || "", files = args.slice(i + 1);
        const m = prog.match(/^\{\s*print\s+(.+?)\s*;?\s*\}$/);
        const items = m && m[1].split(/\s*,\s*/);
        if (!items || !items.every(x => /^\$(\d+|NF|\(NF-\d+\))$/.test(x)))
          return err(`[Simulator: this terminal's awk only prints fields, e.g. awk '{print $1}' or awk '{print $(NF-3)}'. Real awk can do far more.]`);
        const inp = input(cmd, files, stdin); if (inp.error) return inp;
        const field = (f, x) => { if (x === "$0") return f.join(" "); const k = x === "$NF" ? f.length : x.startsWith("$(") ? f.length - Number(x.match(/\d+/)[0]) : Number(x.slice(1)); return k === 0 ? f.join(" ") : f[k - 1] ?? ""; };
        log({ cmd });
        return { out: lines(inp.text).map(l => { const f = sep == null ? l.trim().split(/\s+/) : l.split(sep); return items.map(x => field(f, x)).join(" "); }).join("\n") };
      }
      default: {
        if (cmd === "python3") {
          if (!words.length) return err("Usage: python3 script.py");
          const p = resolve(words[0]), n = node(p);
          if (!n || n.type !== "file") return err(`python3: can't open file '${words[0]}'`);
          if (!may(n, "r")) return err(`python3: ${words[0]}: Permission denied`);
          const result = runPy(n.content || "", file => { const f = state.fs[file]; return f && f.type === "file" && may(f, "r") ? (f.content || "") : null; });
          log({ cmd: "python3", path: p, ok: !result.error, out: result.out || "", src: n.content || "" });
          if (result.error) return err(result.error);
          return { out: result.out };
        }
        if (REAL.includes(cmd)) return err(`[Simulator: ${cmd} is a real Linux command, but this terminal doesn't model it. Type help to see the ones it does.]`);
        return err(`${cmd}: command not found. Type help to see the commands this terminal supports.`);
      }
    }
  }

  // Each task's check is data in labs.json; this decides whether it's been met.
  function isDone(check) {
    const ev = state.events;
    if (check.ran) return check.ran.every(c => ev.some(e => e.cmd === c));
    if (check.ls) return ev.some(e => e.cmd === "ls" && e.path === check.ls.dir && e.flags.includes(check.ls.flag));
    if (check.read) return ev.some(e => e.cmd === "cat" && e.path === check.read);
    if (check.cwd) return state.cwd === check.cwd;
    if (check.grep) return ev.some(e => e.cmd === "grep" && e.path === check.grep.file && e.matched > 0 && (e.ci ? check.grep.match.toLowerCase().includes(e.pattern.toLowerCase()) || e.pattern.toLowerCase().includes(check.grep.match.toLowerCase()) : e.pattern.includes(check.grep.match)));
    if (check.piped) {
      const usedPipe = ev.some(e => e.cmd === "pipe" && e.cmds.length === check.piped.length && check.piped.every((c, i) => e.cmds[i] === c));
      if (!usedPipe) return false;
      if (check.pipedCount !== undefined) {
        return ev.some(e => {
          if (e.cmd !== "pipe" || e.out !== String(check.pipedCount) || e.segments?.length !== 2) return false;
          const [search, counter] = e.segments.map(tokenize);
          return search[0] === "grep" && search[1] === check.pipedPattern && search.some(arg => resolve(arg) === check.pipedFile)
            && counter[0] === "wc" && counter.includes("-l");
        });
      }
      return true;
    }
    if (check.found) return ev.some(e => e.cmd === "find" && e.found.includes(check.found));
    if (check.tried) return ev.some(e => e.cmd === "exec" && e.path === check.tried);
    if (check.executed) return ev.some(e => e.cmd === "exec" && e.path === check.executed && e.ok);
    if (check.pyOut) return ev.some(e => e.cmd === "python3" && e.path === check.pyOut.path && e.ok && e.out === check.pyOut.out);
    if (check.py) return ev.some(e => e.cmd === "python3" && e.path === check.py && e.ok);
    // The file they typed, as it is now, and a run of that exact text. Editing after a good run means running it again.
    if (check.wrote) {
      const spec = check.wrote, n = state.fs[spec.path];
      if (!n || n.type !== "file") return false;
      const src = n.content || "";
      if ((spec.has || []).some(s => !src.includes(s))) return false;
      return ev.some(e => e.cmd === "python3" && e.path === spec.path && e.ok && e.out === spec.out && e.src === src);
    }
    if (check.ps) return ev.some(e => {
      if (e.cmd !== "pipe" || e.cmds.join("|") !== "ps|grep|grep" || e.segments?.length !== 3) return false;
      const [list, search, exclude] = e.segments.map(tokenize);
      return list[0] === "ps" && search[0] === "grep" && search.includes(check.ps)
        && exclude[0] === "grep" && exclude.includes("-v") && exclude.includes("grep")
        && e.out.split("\n").some(line => line.includes(check.ps))
        && !e.out.split("\n").some(line => line.includes("grep"));
    });
    if (check.tail) return ev.some(e => e.cmd === "tail" && e.path === check.tail.file && e.n === check.tail.n);
    if (check.head) return ev.some(e => e.cmd === "head" && e.path === check.head.file && e.n === check.head.n);
    if (check.wc) return ev.some(e => e.cmd === "wc" && e.path === check.wc.file && e.n === check.wc.n);
    if (check.sorted) return ev.some(e => e.cmd === "sort" && e.out === check.sorted);
    if (check.fields) return ev.some(e => e.cmd === "cut" && e.out === check.fields);
    if (check.copied) { const a = state.fs[check.copied.from], b = state.fs[check.copied.to]; return !!a && !!b && a.content === b.content; }
    if (check.moved) return !!state.fs[check.moved.to] && !state.fs[check.moved.from];
    if (check.mode) { const n = state.fs[check.mode.path]; return !!n && n.mode === check.mode.mode; }
    if (check.contains) return (state.fs[check.contains.path]?.content || "").includes(check.contains.text);
    if (check.exists) return !!state.fs[check.exists];
    if (check.missing) return !state.fs[check.missing] && (!check.keep || !!state.fs[check.keep]);
    return false;
  }

  function complete(prefix) {
    const words = tokenize(prefix), last = prefix.endsWith(" ") ? "" : words.pop() || "";
    const dirPart = last.includes("/") ? last.slice(0, last.lastIndexOf("/") + 1) : "";
    const dir = resolve(dirPart || ".");
    const opts = node(dir) ? children(dir).map(base).filter(n => n.startsWith(last.slice(dirPart.length))) : [];
    if (opts.length !== 1) return { line: prefix, options: opts };
    const full = dirPart + opts[0] + (node(normalize((dir + "/" + opts[0]).split("/"))).type === "dir" ? "/" : "");
    return { line: prefix.slice(0, prefix.length - last.length) + full, options: [] };
  }

  // Guided mode: does a typed line do the same as a walk step? Paths are compared once resolved (cat notes.txt in your
  // home is cat ~/notes.txt), quotes and spacing don't count, and a bare ls means ls of the folder you're in.
  function canon(line) {
    return splitPipes(String(line).trim()).map(seg => {
      let [cmd, ...args] = tokenize(seg.trim()); if (!cmd) return "";
      if (ALIASES[cmd]) { const [c, ...a] = tokenize(ALIASES[cmd]); cmd = c; args = [...a, ...args]; }
      const flags = args.filter(a => /^-[a-zA-Z]+$/.test(a)).join("").replace(/-/g, "").split("").sort().join("");
      let words = args.filter(a => !/^-[a-zA-Z]+$/.test(a));
      const pathy = (w, i) => w === "~" || w === "." || w === ".." || /[\/~]/.test(w) || (i > 0 || cmd !== "grep") && !!node(resolve(w));
      if (cmd === "ls" && !words.length) words = ["."];
      if (cmd.includes("/") || cmd.startsWith(".")) cmd = resolve(cmd);
      return [cmd, flags && "-" + flags, ...words.map((w, i) => (cmd === "find" && words[i - 1] === "-name") || cmd === "chmod" && i === 0 ? w : pathy(w, i) ? resolve(w) : w)].filter(Boolean).join(" ");
    }).join(" | ");
  }
  const same = (a, b) => canon(a) === canon(b);

  // Failsafes: bash's own error says what failed, not why. explain() adds one plain line for the usual slips, or null.
  // Call it straight after run(line) returned res (it reads the state as it is now). Pure; tested in tests/walk.test.mjs.
  const KNOWN = [...Object.keys(MAN), ...Object.keys(ALIASES), ...REAL];
  const WINDOWS = { cls: "clear", copy: "cp", del: "rm", move: "mv", ipconfig: "ip a", md: "mkdir", "cd..": "cd ..", findstr: "grep" };
  // PowerShell habits (5 Dec audit): the same kind of tip as Windows commands, not a bare "command not found".
  const POWERSHELL = { "get-childitem": "ls", "get-content": "cat", "set-location": "cd", "get-location": "pwd", "get-process": "ps aux",
    "select-string": "grep", "copy-item": "cp", "move-item": "mv", "remove-item": "rm", "new-item": "touch (a file) or mkdir (a folder)",
    "clear-host": "clear", "get-netipconfiguration": "ip a", "write-output": "echo", "measure-object": "wc" };
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 1 || a === b) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)); };
  function explain(line, res) {
    const raw = String(line).trim(); if (!raw || !res || !res.error) return null;
    const msg = res.out || "", toks = tokenize(splitPipes(raw)[0] || ""), cmd = toks[0] || "", here = short(state.cwd);
    if (/syntax error near unexpected token `\|'/.test(msg)) return "A pipe needs a command on both sides, for example grep Failed auth.log | wc -l.";
    if (cmd.toLowerCase() === "type") return "In Windows, type shows a file. In bash, type says what kind of command a name is. To read a file on Linux, use cat.";
    if (/command not found/.test(msg)) {
      if (WINDOWS[cmd.toLowerCase()]) return `${cmd} is a Windows command. On Linux it's ${WINDOWS[cmd.toLowerCase()]}.`;
      if (POWERSHELL[cmd.toLowerCase()]) return `${cmd} is a PowerShell command. In this Linux terminal (bash) it's ${POWERSHELL[cmd.toLowerCase()]}.`;
      if (cmd !== cmd.toLowerCase() && KNOWN.includes(cmd.toLowerCase())) return `Linux commands are lower case, and so are most file names: type ${cmd.toLowerCase()}.`;
      const f = node(resolve(cmd)); if (f && f.type === "file") return `bash doesn't run programs from the folder you're in unless you say so. Type ./${cmd} (./ means "in this folder").`;
      const guess = Object.keys(MAN).find(k => near(cmd, k)); if (guess) return `Did you mean ${guess}?`;
      return null;
    }
    if (cmd === "sudo") return "You don't need sudo in this lab: everything it asks for is in folders you own or can read. On a real server, sudo is for when you must act as root.";
    if (/^bash: .*: Permission denied$/.test(msg)) { const n = node(resolve(cmd)); return n && n.owner === user ? `The script isn't marked as runnable (no x in its permissions; ls -l ${cmd} shows them). You own it, so chmod +x ${cmd} fixes that.` : "You can't run this file: its permissions don't allow it, and you don't own it."; }
    if (/^bash: .*: Is a directory$/.test(msg)) return "That's a folder, not a program. cd goes into it; ls lists what's inside.";
    if (cmd === "cd" && /Not a directory/.test(msg)) return `${toks[1]} is a file, so cd can't go into it. To read it, use cat ${toks[1]}.`;
    if (cmd === "rm" && /Is a directory/.test(msg)) return "rm deletes files. A folder needs rm -r, which deletes everything inside it too: check with ls first.";
    if (cmd === "chmod" && /invalid mode/.test(msg)) return "To make a file runnable, use chmod +x file. + adds and - removes; r, w and x are read, write and execute.";
    if (cmd === "chmod" && /not permitted/.test(msg)) return "Only a file's owner (or root) can change its permissions. ls -l shows who owns it.";
    if (/Permission denied/.test(msg)) return "Your user isn't allowed to do that here. ls -l shows a file's owner and permissions; your home folder and /tmp are yours to write in.";
    if ((cmd === "mkdir" || cmd === "touch") && /No such file or directory/.test(msg)) return "The folder it goes in doesn't exist yet. Make that folder first with mkdir (mkdir -p makes every folder in the path).";
    if (cmd === "grep" && toks.length > 3 && /No such file or directory/.test(msg) && !/["']/.test(raw)) return `grep took ${toks[2]} as a file name. To search for a phrase with a space in it, put it in quotes: grep "${toks[1]} ${toks[2]}" ${toks.slice(3).join(" ")}.`;
    const m = msg.match(/(?:'([^']+)'|: ([^:]+): No such file or directory)/), bad = m && (m[1] || m[2]);
    if (bad && /No such file or directory/.test(msg)) {
      const p = resolve(bad), lower = Object.keys(state.fs).find(q => q.toLowerCase() === p.toLowerCase());
      if (lower) return `Names are case-sensitive on Linux: it's ${base(lower)}, not ${base(p)}.`;
      const elsewhere = Object.keys(state.fs).filter(q => base(q) === base(p) && state.fs[q].type === "file");
      if (elsewhere.length === 1) return `There's no ${base(p)} in ${here}. It's at ${elsewhere[0]}: use that full path, or cd to its folder first.`;
      return `Nothing called ${bad} in ${here}. ls shows what's here, and Tab completes names so typos can't creep in.`;
    }
    return null;
  }

  // The script box writes one file. Not a command: the learner types, then runs python3 themselves.
  function writeFile(abs, content) {
    const p = resolve(abs);
    const dir = node(parent(p));
    if (!dir || dir.type !== "dir") return err(`${abs}: No such file or directory`);
    const n = node(p);
    if (n && n.type !== "file") return err(`${abs}: Is a directory`);
    if (n && n.owner !== user) return err(`${abs}: Permission denied`);
    if (!n) state.fs[p] = { type: "file", owner: user, mode: "rw-r--r--", content: "" };
    state.fs[p].content = String(content ?? "");
    return { out: "" };
  }

  return { state, run, isDone, complete, same, canon, explain, writeFile, prompt: () => `${user}@${lab.host}:${short(state.cwd)}$` };
}

// "Read the prompt" and "Read a command" (20 Nov, the owner: the idea at a glance before the terminal). Pure, tested.
// The prompt as bash shows it, split into who, which machine, where and the ready sign; ~ is spelt out as the home folder.
export function readPrompt(user, host, cwd, home) {
  const where = cwd === home ? "~" : cwd.startsWith(home + "/") ? "~" + cwd.slice(home.length) : cwd, root = user === "root";
  return [[user, "who you are"], ["@", null], [host, "which machine"], [":", null],
    [where, "where you are"], [root ? "#" : "$", root ? "ready (as root)" : "ready"]];
}
const CMD_WORDS = { "Get-Location": "show the current location", "Get-ChildItem": "list files and folders", "Get-Content": "read a file", "New-Item": "create a file or folder", "Get-NetIPConfiguration": "inspect network adapters", "Select-String": "search text in a file", "Get-Process": "list running processes", "Get-Service": "list Windows services", "Get-ComputerInfo": "show operating-system and device details", "Get-LocalUser": "list local Windows accounts", "Get-WinEvent": "read Windows event logs", "Get-MpComputerStatus": "check Microsoft Defender protection", "Get-NetFirewallProfile": "inspect Windows Firewall profiles", "Copy-Item": "copy a file or folder", "Rename-Item": "rename an item", "Where-Object": "filter objects by their properties", ls: "list files", cd: "change folder", pwd: "print where you are", whoami: "print who you are", cat: "show a file",
  less: "read a long file", grep: "find lines containing", wc: "count lines, words or bytes", find: "search for files", chmod: "change permissions",
  chown: "change owner", mkdir: "make a folder", touch: "make an empty file", rm: "delete", cp: "copy", mv: "move or rename", head: "show the first lines",
  tail: "show the last lines", echo: "print text", id: "show your user and groups", sort: "sort lines", uniq: "drop repeated lines", awk: "pick out columns", sudo: "run as root", ps: "list running processes", sed: "change text in a file", python3: "run a Python script" };
// What an option means depends on its command (ls -l is long format, wc -l counts lines).
const OPT_WORDS = { "Get-Content -Path": "choose the file to read", "New-Item -ItemType": "choose the kind of item to create", "New-Item -Name": "name the new item", "Select-String -Path": "choose the file to search", "Select-String -Pattern": "text to look for", "Copy-Item -Path": "choose the source item", "Copy-Item -Destination": "choose where the copy goes", "Rename-Item -Path": "choose the existing item", "Rename-Item -NewName": "give it its new name", "ls -a": "include hidden files", "ls -l": "long format, one per line", "ls -la": "long format, hidden files too", "ls -al": "long format, hidden files too",
  "ls -lh": "long format, human sizes", "grep -c": "count matching lines", "grep -i": "ignore upper and lower case", "grep -r": "every file in every folder inside",
  "grep -v": "lines that don't match", "grep -n": "show line numbers", "wc -l": "count lines", "wc -w": "count words", "find -name": "match a file name",
  "mkdir -p": "make parent folders too", "rm -r": "a folder and everything in it", "rm -f": "no questions asked", "rm -rf": "a folder and everything in it, no questions",
  "chmod +x": "add permission to run", "chmod -x": "take away permission to run", "head -n": "how many lines", "tail -n": "how many lines", "tail -f": "keep showing new lines" };
// A command line split into its parts: the command (and what it does), options, what it works on, pipes and redirects.
export function readCommand(line) {
  const toks = String(line || "").match(/"[^"]*"|'[^']*'|\S+/g) || [];
  let cmd = null, pattern = false;
  return toks.map(t => {
    if (t === "|") { cmd = null; pattern = false; return [t, "pipe: send the output into the next command"]; }
    if (t === ">" || t === ">>") { return [t, t === ">" ? "write the output to a file" : "add the output to the end of a file"]; }
    if (!cmd) { cmd = t; return [t, CMD_WORDS[t] ? `command: ${CMD_WORDS[t]}` : "command"]; }
    if (/^[-+]/.test(t) && !/^-?\d/.test(t)) { const w = OPT_WORDS[`${cmd} ${t}`]; return [t, w ? `option: ${w}` : "option: changes how it works"]; }
    if (/^["']/.test(t) || (cmd === "grep" && !pattern)) { pattern = true; return [t, /^["']/.test(t) ? "what to look for (quoted)" : "what to look for"]; }
    if (t.includes("/") || t.includes("\\") || /\.\w+$/.test(t) || t === "~" || t === ".." || t === ".") return [t, "which file or folder"];
    return [t, "what it works on"];
  });
}


function toolDiagram(lab) {
  const diagrams = {
    "tool-perms": { title: "Who can read this file?", caption: "The nine permission bits show what you, your group and everyone else can do.", kind: "perms" },
    "tool-pipe": { title: "Follow the output", caption: "grep keeps the failed lines, then wc -l counts them.", kind: "pipe" },
    "win-ip": { title: "Where is this PC on the network?", caption: "ipconfig shows this PC's address and the gateway it uses.", kind: "ip" },
  };
  return diagrams[lab.id] || null;
}

function diagramPanel(lab) {
  const d = toolDiagram(lab);
  if (!d) return "";
  return '<section class="panel term-diagram" aria-label="' + esc(d.title) + '">' +
    '<div class="panel-title"><h2>' + esc(d.title) + '</h2></div>' +
    '<div id="t-diagram-art"></div><p class="muted">' + esc(d.caption) + '</p></section>';
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, onReset = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const isCmd = lab.shell === "cmd" || (lab.kind === "cmd" && lab.shell !== "powershell");
  const isPowerShell = lab.shell === "powershell" || lab.kind === "powershell";
  const sh = isCmd ? createCmd(lab) : isPowerShell ? createPowerShell(lab) : createShell(lab);
  const done = new Set(solved);
  let histI = null;
  let finished = lab.tasks.every(t => done.has(t.id));  // celebrate only when the last objective is met, not on every visit

  root.innerHTML = `<div class="term-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Lab · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel t-read" aria-label="How to read the terminal">
      <div><h2>Read the prompt</h2><div class="pm-big t-prompt" id="t-pr"></div><p class="muted t-cmd-note" id="t-pr-note"></p></div>
      <div><h2>Read a command</h2><p class="muted t-cmd-note" id="t-cmd-note"></p><div class="ln-parts" id="t-cmd"></div></div>
    </section>
    ${diagramPanel(lab)}
    ${lab.editor && lab.editor.path ? `<section class="panel term-editor" aria-label="Write the script">
      <div class="panel-title"><h2>Write the script</h2><span class="mono" id="ed-path">${esc(lab.editor.path)}</span></div>
      <p class="muted">${esc(lab.editor.note || "")}</p>
      <label class="sr" for="ed-src">Script</label>
      <textarea id="ed-src" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
      <div class="row"><button type="button" class="btn" id="ed-save">Save</button><span class="muted" id="ed-note"></span></div>
    </section>` : ""}
    <div class="term-grid">
      <section class="term-shell t-guided" aria-label="Simulated terminal">
        <div class="vl-now" id="t-now" aria-live="polite"></div>
        <div class="term-bar"><span>${esc(lab.user)}@${esc(lab.host)}</span><span class="tag">Simulated</span></div>
        <div class="term-out" id="t-out" aria-live="polite" tabindex="0" aria-label="Terminal output"></div>
        <form class="term-in" id="t-form"><label class="sr" for="t-in">Command</label><span class="term-ps" id="t-ps"></span><input id="t-in" autocomplete="off" autocapitalize="off" spellcheck="false"></form>
      </section>
      <aside class="panel term-tasks"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="t-count"></span></div><ol id="t-tasks"></ol>
        <div id="t-hintslot"></div>
        <div class="row"><button class="btn ghost" id="t-reset">↺ Reset lab</button></div></aside>
    </div>
    ${lab.simplification ? `<details class="simplification"><summary>How this simulation differs from the real thing</summary><p>${esc(lab.simplification)}</p></details>` : ""}
    ${Array.isArray(lab.next) && lab.next.length ? `<section class="panel" id="t-next" hidden><h2>Ready for a real terminal?</h2><p class="muted">This one only knows a handful of commands. Practise on the real thing:</p>
      <ul>${lab.next.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.label)} ↗</a></li>`).join("")}</ul></section>` : ""}
  </div>`;
  const $ = id => root.querySelector("#" + id);
  const out = $("t-out"), input = $("t-in");
  const diagram = toolDiagram(lab);

  function drawToolDiagram() {
    if (!diagram) return;
    const host = $("t-diagram-art");
    if (!host) return;
    if (diagram.kind === "perms") {
      const file = sh.state.fs["/home/analyst/secret.txt"];
      const mode = String(file && file.mode || "rw-r--r--").replace(/[^rwx-]/g, "-").padEnd(9, "-").slice(0, 9);
      const labels = ["YOU", "GROUP", "EVERYONE"];
      const centres = [260, 420, 580];
      const cells = [...mode].map((bit, i) => {
        const x = 220 + (i % 3) * 40 + Math.floor(i / 3) * 160;
        const problem = i === 8 && bit === "r";
        const colour = problem ? "var(--bad)" : bit === "-" ? "var(--line)" : "var(--brand)";
        const ink = bit === "-" ? "var(--muted)" : "var(--ink)";
        return '<rect x="' + (x - 16) + '" y="57" width="32" height="42" rx="7" fill="' + colour + '" opacity="' + (bit === "-" ? ".38" : "1") + '"/>' +
          '<text x="' + x + '" y="85" text-anchor="middle" font-size="20" font-weight="700" fill="' + ink + '">' + esc(bit) + '</text>';
      }).join("");
      const status = mode[8] === "r" ? ["Everyone else can still read it", "var(--bad)"] : ["Everyone else's read permission is removed", "var(--good)"];
      host.innerHTML = '<svg viewBox="0 0 680 142" role="img" aria-label="File permissions: ' + esc(mode.slice(0,3)) + ' for you, ' + esc(mode.slice(3,6)) + ' for the group, and ' + esc(mode.slice(6,9)) + ' for everyone else" width="100%">' +
        '<g font-family="inherit" font-size="12" font-weight="700" fill="var(--muted)" text-anchor="middle">' +
        labels.map((label, i) => '<text x="' + centres[i] + '" y="35">' + label + '</text>').join("") + '</g>' + cells +
        '<text x="340" y="127" text-anchor="middle" font-size="13" font-weight="600" fill="' + status[1] + '">' + status[0] + '</text></svg>';
    } else if (diagram.kind === "pipe") {
      const counted = sh.state.events.some(e => e.cmd === "pipe" && e.cmds && e.cmds[0] === "grep" && e.cmds[1] === "wc");
      host.innerHTML = '<svg viewBox="0 0 640 156" role="img" aria-label="A pipe sends grep failed lines into wc minus l, which counts them" width="100%">' +
        '<rect x="24" y="22" width="220" height="108" rx="12" fill="none" stroke="var(--brand)" stroke-width="2"/>' +
        '<text x="134" y="61" text-anchor="middle" font-size="22" font-weight="700" fill="var(--ink)">grep</text>' +
        '<text x="134" y="88" text-anchor="middle" font-size="13" fill="var(--muted)">the Failed lines</text>' +
        '<path d="M258 76 H372 M356 62 L372 76 L356 90" fill="none" stroke="var(--brand)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="396" y="22" width="220" height="108" rx="12" fill="none" stroke="var(--line)" stroke-width="2"/>' +
        '<text x="506" y="56" text-anchor="middle" font-size="21" font-weight="700" fill="var(--ink)">wc -l</text>' +
        '<text x="506" y="80" text-anchor="middle" font-size="12" fill="var(--muted)">a number</text>' +
        '<text x="506" y="111" text-anchor="middle" font-size="22" font-weight="700" fill="' + (counted ? "var(--good)" : "var(--muted)") + '">' + (counted ? "4" : "") + '</text></svg>';
    } else if (diagram.kind === "ip") {
      const shown = sh.state.events.some(e => e.cmd === "ipconfig");
      const nodes = [
        { x: 12, title: "THIS PC", name: "PC-04", address: shown ? "192.168.1.50" : "?", colour: "var(--brand)" },
        { x: 230, title: "GATEWAY", name: "Default route", address: shown ? "192.168.1.1" : "?", colour: "var(--brand)" },
        { x: 448, title: "PRINTER", name: "Network device", address: "No address", colour: "var(--muted)" },
      ];
      host.innerHTML = '<svg viewBox="0 0 648 142" role="img" aria-label="PC-04 ' + (shown ? "192.168.1.50" : "address unknown") + ', gateway ' + (shown ? "192.168.1.1" : "address unknown") + ', printer has no address shown" width="100%">' +
        '<path d="M198 66 H224 M214 57 L224 66 L214 75 M416 66 H442 M432 57 L442 66 L432 75" fill="none" stroke="var(--line)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        nodes.map(n => '<rect x="' + n.x + '" y="12" width="188" height="108" rx="11" fill="none" stroke="' + n.colour + '" stroke-width="2"/>' +
          '<text x="' + (n.x + 94) + '" y="37" text-anchor="middle" font-size="11" font-weight="700" fill="var(--muted)">' + n.title + '</text>' +
          '<text x="' + (n.x + 94) + '" y="60" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)">' + n.name + '</text>' +
          '<text x="' + (n.x + 94) + '" y="91" text-anchor="middle" font-size="' + (n.address.length > 12 ? "12" : "19") + '" font-weight="700" fill="' + (n.address === "?" ? "var(--sun)" : n.colour) + '">' + n.address + '</text>').join("") +
        '</svg>';
    }
  }

  function print(html) { out.insertAdjacentHTML("beforeend", html); out.scrollTop = out.scrollHeight; }
  function format(res) {
    if (res.error) return `<div class="t-err">${esc(res.out)}</div>`;
    if (!res.out) return "";
    let html = esc(res.out);
    if (res.highlight) html = html.replace(new RegExp(esc(res.highlight).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), res.ci ? "gi" : "g"), m => `<mark>${m}</mark>`);
    if (res.dirs) for (const d of res.dirs) html = html.replace(new RegExp(`(^|\\s)${d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "gm"), `$1<span class="t-dir">${esc(d)}</span>`);
    return `<div>${html}</div>`;
  }
  function renderTasks() {
    lab.tasks.forEach(t => { if (!done.has(t.id) && sh.isDone(t.check)) { done.add(t.id); onPart(t.id); } });
    const next = lab.tasks.find(t => !done.has(t.id));
    $("t-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : t === next ? "now" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}</li>`).join("");
    $("t-count").textContent = `${done.size}/${lab.tasks.length}`;
    if (!next) { const more = $("t-next"); if (more) more.hidden = false; if (!finished) { finished = true; rec.clear(); onComplete(); } }
  }
  const ps = () => { $("t-ps").textContent = sh.prompt(); drawPrompt(); };
  // "Read the prompt" follows the folder you're in; "Read a command" takes apart the last command you ran (an example first).
  const drawPrompt = () => {
    if (isPowerShell) {
      $("t-pr").innerHTML = readPowerShellPrompt(sh.state.cwd).map(([t, l]) => l
        ? `<span class="pm-seg"><b>${esc(t)}</b><i>${esc(l)}</i></span>` : `<span class="pm-seg t-sep" aria-hidden="true"><b>${esc(t)}</b></span>`).join("");
      $("t-pr-note").textContent = "PS marks a PowerShell prompt; the path shows your current location.";
      return;
    }
    if (isCmd) {
      $("t-pr").innerHTML = readCmdPrompt(sh.prompt().slice(0, -1)).map(([t, l]) => l
        ? `<span class="pm-seg"><b>${esc(t)}</b><i>${esc(l)}</i></span>` : `<span class="pm-seg t-sep" aria-hidden="true"><b>${esc(t)}</b></span>`).join("");
      $("t-pr-note").textContent = "The prompt is the folder you are in, then >.";
      return;
    }
    $("t-pr").innerHTML = readPrompt(lab.user, lab.host, sh.state.cwd, lab.home).map(([t, l]) => l
    ? `<span class="pm-seg"><b>${esc(t)}</b><i>${esc(l)}</i></span>` : `<span class="pm-seg t-sep" aria-hidden="true"><b>${esc(t)}</b></span>`).join("");
    $("t-pr-note").textContent = `~ means your home folder (${lab.home}). $ turns into # when you're root.`; };
  const drawCmd = (line, example) => {
    $("t-cmd-note").textContent = example ? "An example. Run a command and yours is taken apart here. Type help <command> to learn it." : "Your last command. Type help <command> to learn more.";
    $("t-cmd").innerHTML = readCommand(line).map(([t, l]) => `<span class="ln-p"><code title="${esc(t)}">${esc(t)}</code><small>${esc(l)}</small></span>`).join("");
  };
  drawCmd(isCmd ? "type ticket.txt" : isPowerShell ? "Get-Location" : 'grep "Failed password" /var/log/auth.log', true);

  // Objective strip, on-demand hints with Run it, tips and the rescue: static/js/labs/guide.js (shared with the network tools labs).
  const g = guide($("t-now"), lab, { done, input, form: $("t-form"), same: sh.same });

  // Saving part-way (labsave.js): every command (and every script saved in the editor) is kept on this device.
  const rec = SAVE.recorder(lab.id);
  function exec(line) {
    if (line.trim()) rec.push(["run", line]);
    print(`<div><span class="term-ps">${esc(sh.prompt())}</span> ${esc(line)}</div>`);
    const pre = g.before();
    const res = sh.run(line);
    if (res.clear) out.innerHTML = ""; else print(format(res));
    const tip = sh.explain(line, res);  // bash says what failed; this says why, in plain words
    if (tip) print(`<div class="t-tip">[Tip: ${esc(tip)}]</div>`);
    input.value = ""; histI = null;
    if (line.trim()) drawCmd(line, false);
    ps(); renderTasks(); g.after(line, res, pre); g.draw(); drawToolDiagram();
  }
  $("t-form").addEventListener("submit", e => { e.preventDefault(); exec(input.value); });
  input.addEventListener("keydown", e => {
    const h = sh.state.history;
    if (e.key === "ArrowUp" && h.length) { e.preventDefault(); histI = histI == null ? h.length - 1 : Math.max(0, histI - 1); input.value = h[histI]; }
    else if (e.key === "ArrowDown" && histI != null) { e.preventDefault(); histI = Math.min(h.length, histI + 1); input.value = h[histI] || ""; if (histI >= h.length) histI = null; }
    else if (e.key === "Tab") {
      e.preventDefault();
      const r = sh.complete(input.value);
      input.value = r.line;
      if (r.options.length > 1) print(`<div><span class="term-ps">${esc(sh.prompt())}</span> ${esc(input.value)}</div><div>${r.options.map(esc).join("  ")}</div>`);
    }
    else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); out.innerHTML = ""; }
  });
  out.addEventListener("click", () => input.focus());
  dock($("t-now"), $("t-hintslot"), root.querySelector(".term-shell"));  // one hint area: the panel, or above the terminal on a phone
  $("t-reset").addEventListener("click", onReset);
  if (lab.editor && lab.editor.path) {
    const area = $("ed-src");
    area.value = sh.state.fs[lab.editor.path]?.content || "";
    area.addEventListener("keydown", e => {
      if (e.key !== "Tab") return;
      e.preventDefault();
      const start = area.selectionStart ?? area.value.length;
      area.value = area.value.slice(0, start) + "    " + area.value.slice(area.selectionEnd ?? start);
      area.selectionStart = area.selectionEnd = start + 4;
    });
    const saveScript = text => {
      const saved = sh.writeFile(lab.editor.path, text);
      if (!saved.error) rec.push(["file", text]);
      $("ed-note").textContent = saved.error ? saved.out : "Saved. Run it at the prompt.";
      renderTasks();
    };
    $("ed-save").addEventListener("click", () => saveScript(area.value));
  }

  print(`<div class="muted">Welcome to ${esc(lab.host)}. Type <b>help</b> for a command map, then <b>help ps</b> (or another command) to learn what it does, its options and examples. ↑/↓ for history, Tab to complete names.</div>`);
  ps(); renderTasks(); g.draw(); drawToolDiagram();
  // A save from last time: offer to carry on (played back through this shell), unless the lab is already finished.
  const saved = SAVE.load(lab.id);
  if (finished) SAVE.clear(lab.id);
  else SAVE.offer(root.querySelector(".term-grid"), lab.id, saved, { onGo: list => {
    rec.replay(list, ([kind, text]) => {
      if (kind === "run") exec(text);
      else if (kind === "file" && lab.editor?.path) { const area = $("ed-src"); area.value = text; $("ed-save").click(); }
    });
    input.focus({ preventScroll: true });
  } });
}
