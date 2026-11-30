// A small Windows command prompt (30 Nov: brought up to the lab depth standard). It imitates cmd.exe on Windows 11 with a
// UK date format, over a fictional file system from each lab's content. File names are stored with forward slashes.
// Like Windows, it ignores case in commands and paths. Output and errors use cmd.exe's own wording; a real command it
// doesn't model says "[Simulator: ...]" instead. explain() adds one plain [Tip: ...] for the usual slips.

const clone = v => JSON.parse(JSON.stringify(v));
const slash = p => String(p).replace(/\\/g, "/");
const toWin = p => { const w = p.replace(/\//g, "\\"); return /^[A-Za-z]:$/.test(w) ? w + "\\" : w; };
const low = s => String(s ?? "").toLowerCase();

function clean(p) {
  const parts = [];
  for (const bit of slash(p).split("/")) {
    if (!bit || bit === ".") continue;
    if (bit === "..") { if (parts.length > 1) parts.pop(); }
    else parts.push(bit);
  }
  if (parts.length && /^[A-Za-z]:$/.test(parts[0])) parts[0] = parts[0].toUpperCase();
  return parts.join("/");
}

export function readCmdPrompt(cwd) {
  return [[cwd, "the folder you are in"], [">", "ready"]];
}

const STAMP = "24/11/2026  08:30";
const MODELLED = ["cd", "chdir", "dir", "type", "findstr", "echo", "whoami", "hostname", "mkdir", "md", "del", "erase", "copy", "move", "ren", "rename", "cls", "ipconfig", "ver", "help"];
// Real commands people try that this lab doesn't model: said so plainly, never "not recognized".
const UNMODELLED = ["ping", "tracert", "nslookup", "netstat", "systeminfo", "tasklist", "taskkill", "net", "netsh", "sfc", "chkdsk", "tree", "attrib",
  "xcopy", "robocopy", "rd", "rmdir", "set", "date", "time", "title", "color", "more", "sort", "find", "where", "powershell", "pwsh", "notepad",
  "gpupdate", "gpresult", "shutdown", "arp", "route", "pathping", "getmac", "fc", "comp", "diskpart", "format", "cipher", "icacls", "runas", "sc", "wmic", "start", "exit"];
const LINUX = { ls: "dir", cat: "type", rm: "del", pwd: "cd", cp: "copy", mv: "move", grep: "findstr", touch: "type nul > <file>", clear: "cls", ifconfig: "ipconfig", man: "<command> /?", sudo: "a Command Prompt opened with Run as administrator", nano: "type to read it (this lab has no editor)", head: "type", less: "type" };
const PS = { "get-childitem": "dir", "get-content": "type", "set-location": "cd", "get-location": "cd", "select-string": "findstr", "new-item": "mkdir", "remove-item": "del", "copy-item": "copy", "rename-item": "ren", "move-item": "move", "get-netipconfiguration": "ipconfig", "write-output": "echo", "clear-host": "cls" };

export function createCmd(lab) {
  const fs = {};
  for (const [k, v] of Object.entries(clone(lab.fs || {}))) fs[clean(k)] = v;
  const home = clean(lab.home);
  const state = { cwd: home, fs, history: [], events: [] };
  // Windows ignores case: find the stored spelling of a path.
  const real = p => { const c = clean(p); if (state.fs[c]) return c; return Object.keys(state.fs).find(k => low(k) === low(c)) || c; };
  const node = p => state.fs[real(p)];
  const parent = p => { const c = clean(p); const i = c.lastIndexOf("/"); return i < 0 ? c : c.slice(0, i); };
  const base = p => { const c = clean(p); return c.slice(c.lastIndexOf("/") + 1); };
  const resolve = raw => {
    if (!raw) return state.cwd;
    const s = slash(raw);
    if (/^[A-Za-z]:/.test(s)) return real(s);
    if (s.startsWith("/")) return real(state.cwd.slice(0, 2) + s);  // \Users means from the top of this drive
    return real(state.cwd + "/" + s);
  };
  const children = dir => Object.keys(state.fs).filter(p => p !== dir && low(parent(p)) === low(dir)).sort((a, b) => low(base(a)).localeCompare(low(base(b))));
  const log = ev => state.events.push(ev);
  const err = out => ({ out, error: true });
  const sim = text => ({ out: `[Simulator: ${text}]`, error: true, sim: true });
  const toksOf = line => String(line).trim().match(/"[^"]*"|'[^']*'|\S+/g) || [];
  const size = n => new TextEncoder().encode((n.content || "").replace(/\r?\n/g, "\r\n")).length;  // Windows files end lines with CR LF
  const num = n => n.toLocaleString("en-GB");

  function dirListing(p, bare) {
    const n = node(p), items = n.type === "file" ? [real(p)] : children(real(p));
    if (bare) return items.map(base).join("\n");
    const rows = [];
    if (n.type === "dir") rows.push(`${STAMP}    <DIR>          .`, `${STAMP}    <DIR>          ..`);
    let files = 0, bytes = 0, dirs = n.type === "dir" ? 2 : 0;
    for (const c of items) {
      const m = node(c);
      if (m.type === "dir") { dirs++; rows.push(`${STAMP}    <DIR>          ${base(c)}`); }
      else { files++; bytes += size(m); rows.push(`${STAMP}    ${num(size(m)).padStart(14)} ${base(c)}`); }
    }
    return ` Volume in drive ${state.cwd.slice(0, 1)} has no label.\n Volume Serial Number is 1A2B-3C4D\n\n Directory of ${toWin(n.type === "file" ? parent(real(p)) : real(p))}\n\n${rows.join("\n")}\n${String(files).padStart(16)} File(s) ${num(bytes).padStart(14)} bytes\n${String(dirs).padStart(16)} Dir(s)  48,213,770,240 bytes free`;
  }

  function run(line) {
    const raw = String(line).trim();
    if (!raw) return { out: "" };
    state.history.push(raw);
    let toks = toksOf(raw);
    // cd.. and cd\ work without a space in real cmd.exe
    const glued = /^(cd|chdir)([.\\/].*)$/i.exec(toks[0]);
    if (glued) toks = [glued[1], glued[2], ...toks.slice(1)];
    const cmd = low(toks[0]);
    const args = toks.slice(1).map(t => t.replace(/^["']|["']$/g, ""));
    const words = args.filter(a => !/^\/\S/.test(a)), flags = args.filter(a => /^\/\S/.test(a)).map(low);
    if (flags.includes("/?") && MODELLED.includes(cmd)) return sim(`in real cmd.exe, ${cmd} /? prints its help. Type help here for what this lab models`);
    if (cmd === "help") { log({ cmd }); return { out: "[Simulator: this lab models these commands]\ncd · dir (and dir /b) · type · findstr (and /i) · echo · whoami · hostname · mkdir · del · copy · move · ren · cls · ipconfig · ver\nCommand and file names ignore capitals, as on Windows. Tab completes names." }; }
    if (cmd === "cls") { log({ cmd }); return { out: "", clear: true }; }
    if (cmd === "ver") { log({ cmd }); return { out: "\nMicrosoft Windows [Version 10.0.22631.4460]" }; }
    if (cmd === "cd" || cmd === "chdir") {
      const target = words.join(" ");  // cd doesn't need quotes round a name with spaces
      if (!target) { log({ cmd: "cd", path: state.cwd }); return { out: toWin(state.cwd) }; }
      const p = resolve(target), n = node(p);
      if (!n) return err("The system cannot find the path specified.");
      if (n.type !== "dir") return err("The directory name is invalid.");
      state.cwd = real(p); log({ cmd: "cd", path: state.cwd }); return { out: "" };
    }
    if (cmd === "dir") {
      const p = words.length ? resolve(words[0]) : state.cwd;
      if (!node(p)) return err(` Volume in drive ${state.cwd.slice(0, 1)} has no label.\n Volume Serial Number is 1A2B-3C4D\n\n Directory of ${toWin(parent(p))}\n\nFile Not Found`);
      log({ cmd: "dir", path: real(p) });
      return { out: dirListing(p, flags.includes("/b")) };
    }
    if (cmd === "type") {
      if (!words.length) return err("The syntax of the command is incorrect.");
      if (words.length > 1 && !node(resolve(words.join(" "))) && words.every(w => !node(resolve(w)))) return err(words.map(w => `The system cannot find the file specified.\nError occurred while processing: ${w}.`).join("\n"));
      const p = resolve(words.length > 1 && node(resolve(words.join(" "))) ? words.join(" ") : words[0]), n = node(p);
      if (!n) return err("The system cannot find the file specified.");
      if (n.type !== "file") return err("Access is denied.");
      log({ cmd: "type", path: real(p) });
      return { out: (n.content || "").replace(/\n$/, "") };
    }
    if (cmd === "mkdir" || cmd === "md") {
      if (!words.length) return err("The syntax of the command is incorrect.");
      const p = resolve(words[0]);
      if (node(p)) return err(`A subdirectory or file ${words[0]} already exists.`);
      // cmd.exe makes any missing folders on the way, as long as the drive exists
      const parts = clean(p).split("/");
      for (let i = 2; i <= parts.length; i++) { const q = parts.slice(0, i).join("/"); if (!node(q)) state.fs[q] = { type: "dir" }; else if (node(q).type !== "dir") return err("The system cannot find the path specified."); }
      log({ cmd: "mkdir", path: clean(p) }); return { out: "" };
    }
    if (cmd === "del" || cmd === "erase") {
      if (!words.length) return err("The syntax of the command is incorrect.");
      const p = resolve(words[0]), n = node(p);
      if (!n) return err("Could Not Find " + toWin(p));
      if (n.type === "dir") return sim(`real cmd.exe now asks "${toWin(real(p))}\\*, Are you sure (Y/N)?" and, on Y, deletes the files inside but keeps the folder. Nothing was deleted. del is for files; name the file you mean`);
      delete state.fs[real(p)]; log({ cmd: "del", path: real(p) }); return { out: "" };
    }
    if (cmd === "copy") {
      if (words.length < 1) return err("The syntax of the command is incorrect.");
      const src = resolve(words[0]), n = node(src);
      if (!n) return err("The system cannot find the file specified.\n        0 file(s) copied.");
      if (n.type !== "file") return sim("copying a folder's files needs a wildcard or xcopy/robocopy in real cmd.exe. This lab copies one file: name it");
      let dest = words[1] ? resolve(words[1]) : state.cwd;
      if (node(dest)?.type === "dir") dest = clean(real(dest) + "/" + base(src));
      if (low(dest) === low(real(src))) return err("The file cannot be copied onto itself.\n        0 file(s) copied.");
      if (!node(parent(dest))) return err("The system cannot find the path specified.\n        0 file(s) copied.");
      if (node(dest)) return sim(`real cmd.exe now asks "Overwrite ${toWin(real(dest))}? (Yes/No/All):". Nothing was copied. Choose a new name, or delete the old copy first`);
      state.fs[dest] = { type: "file", content: n.content || "" };
      log({ cmd: "copy", path: dest });
      return { out: "        1 file(s) copied." };
    }
    if (cmd === "echo") {
      if (!args.length) return { out: "ECHO is on." };
      const text = raw.replace(/^echo\s+/i, "");
      log({ cmd: "echo", text }); return { out: text };
    }
    if (cmd === "whoami") { log({ cmd }); return { out: low(lab.host || "PC-04") + "\\" + (lab.user || "analyst") }; }
    if (cmd === "hostname") { log({ cmd }); return { out: lab.host || "PC-04" }; }
    if (cmd === "ren" || cmd === "rename") {
      if (words.length < 2) return err("The syntax of the command is incorrect.");
      if (/[\\/]/.test(words[1])) return err("The syntax of the command is incorrect.");  // ren's new name is a name, not a path
      const src = resolve(words[0]), n = node(src);
      const dest = clean(parent(real(src)) + "/" + words[1]);
      if (!n || (node(dest) && low(dest) !== low(real(src)))) return err("A duplicate file name exists, or the file\ncannot be found.");
      delete state.fs[real(src)]; state.fs[dest] = n;  // also changes only the case of a name, as Windows allows
      log({ cmd: "move", path: dest, from: real(src) }); return { out: "" };
    }
    if (cmd === "move") {
      if (words.length < 2) return err("The syntax of the command is incorrect.");
      const src = resolve(words[0]), n = node(src);
      if (!n) return err("The system cannot find the file specified.");
      let dest = resolve(words[1]);
      if (node(dest)?.type === "dir") dest = clean(real(dest) + "/" + base(src));
      if (node(dest) && low(dest) !== low(real(src))) return sim(`real cmd.exe now asks "Overwrite ${toWin(real(dest))}? (Yes/No/All):". Nothing was moved. Choose a new name, or delete the old file first`);
      const parentNode = node(parent(dest));
      if (!parentNode || parentNode.type !== "dir") return err("The system cannot find the path specified.");
      for (const k of Object.keys(state.fs).filter(k => low(k).startsWith(low(real(src)) + "/"))) { state.fs[dest + k.slice(real(src).length)] = state.fs[k]; delete state.fs[k]; }
      delete state.fs[real(src)]; state.fs[dest] = n;
      log({ cmd: "move", path: dest, from: real(src) });
      return { out: n.type === "dir" ? "        1 dir(s) moved." : "        1 file(s) moved." };
    }
    if (cmd === "findstr") {
      const ci = flags.includes("/i");
      if (words.length < 2) return words.length ? sim("findstr also needs the file to search, after the text: findstr <text> <file>. With no file, real findstr waits for typed input") : err("FINDSTR: Bad command line");
      const p = resolve(words[words.length - 1]), n = node(p);
      if (!n || n.type !== "file") return err(`FINDSTR: Cannot open ${words[words.length - 1]}`);
      const needles = words.slice(0, -1).join(" ").split(/\s+/);  // findstr treats each word as its own search (any can match)
      const hits = (n.content || "").replace(/\n$/, "").split(/\n/).filter(l => needles.some(nd => (ci ? low(l) : l).includes(ci ? low(nd) : nd)));
      log({ cmd: "findstr", path: real(p), text: needles.join(" ") });
      return { out: hits.join("\n") };
    }
    if (cmd === "ipconfig") {
      if (flags.length && !flags.every(f => f === "/all")) return sim(`ipconfig ${flags.join(" ")} is real, but this lab only shows the PC's settings (ipconfig and ipconfig /all)`);
      log({ cmd });
      if (lab.ipconfig) return { out: lab.ipconfig };
      return { out: "\nWindows IP Configuration\n\n\nEthernet adapter Ethernet:\n\n   Connection-specific DNS Suffix  . :\n   Link-local IPv6 Address . . . . . : fe80::1c4a:7e2b:9d10:3f5a%12\n   IPv4 Address. . . . . . . . . . . : 192.168.1.50\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : 192.168.1.1" + (flags.includes("/all") ? "\n\n[Simulator: real ipconfig /all also lists the adapter's MAC address, DHCP and DNS servers]" : "") };
    }
    if (UNMODELLED.includes(cmd)) return sim(`${toks[0]} is a real Windows command, but this lab doesn't model it. Type help to see what it does`);
    return err(`'${toks[0]}' is not recognized as an internal or external command,\noperable program or batch file.`);
  }

  function isDone(check) {
    const ev = state.events;
    if (check.ran) return check.ran.every(c => ev.some(e => e.cmd === c));
    if (check.cwd) return low(state.cwd) === low(clean(check.cwd));
    if (check.read) return ev.some(e => e.cmd === "type" && low(e.path) === low(clean(check.read)));
    if (check.findstr) return ev.some(e => e.cmd === "findstr" && low(e.path) === low(clean(check.findstr.path)) && low(e.text) === low(check.findstr.text));
    if (check.exists) return !!node(check.exists);
    if (check.missing) return !node(check.missing);
    if (check.echo) return ev.some(e => e.cmd === "echo" && e.text === check.echo);
    if (check.moved) return !!node(check.moved.to) && !node(check.moved.from);
    return false;
  }

  function complete(prefix) {
    const words = toksOf(prefix);
    const last = /\s$/.test(prefix) ? "" : (words.pop() || "");
    const dir = resolve(last.includes("\\") || last.includes("/") ? last.replace(/[^\\/]*$/, "") : ".");
    const stem = last.includes("\\") || last.includes("/") ? last.slice(Math.max(last.lastIndexOf("\\"), last.lastIndexOf("/")) + 1) : last;
    const opts = node(dir) ? children(real(dir)).map(base).filter(n => low(n).startsWith(low(stem))) : [];
    if (opts.length !== 1) return { line: prefix, options: opts };
    const head = prefix.slice(0, prefix.length - last.length);
    const name = opts[0].includes(" ") ? `"${last.slice(0, last.length - stem.length)}${opts[0]}"` : last.slice(0, last.length - stem.length) + opts[0];
    return { line: head + name, options: [] };
  }

  // Two commands are the same once names, case and paths are resolved (cd.. = cd .., md = mkdir, ren = move for a rename).
  const ALIAS = { chdir: "cd", md: "mkdir", erase: "del", rename: "ren" };
  const flat = line => {
    let t = toksOf(line);
    const g = /^(cd|chdir)([.\\/].*)$/i.exec(t[0] || ""); if (g) t = [g[1], g[2], ...t.slice(1)];
    if (!t.length) return "";
    const c = ALIAS[low(t[0])] || low(t[0]);
    if (c === "echo") return "echo " + line.trim().replace(/^echo\s+/i, "");
    return [c, ...t.slice(1).map(w => /^\/\S/.test(w) ? low(w) : low(resolve(w.replace(/^["']|["']$/g, ""))))].join(" ");
  };
  const same = (a, b) => flat(a) === flat(b);

  // One plain [Tip: ...] for the usual slips. cmd.exe's own errors say what failed; this says why, and what to type.
  function explain(line, res) {
    if (!res || !res.error || res.sim) return null;
    const t = toksOf(line), cmd = low(t[0]);
    if (LINUX[cmd]) return `${t[0]} is a Linux command, so the Windows Command Prompt doesn't know it. Here it's ${LINUX[cmd]}.`;
    if (PS[cmd]) return `${t[0]} is a PowerShell cmdlet, and this is the Command Prompt (CMD). Here it's ${PS[cmd]}, or open PowerShell instead.`;
    if (/is not recognized/.test(res.out)) {
      const near = MODELLED.filter(m => m !== "help").map(m => [m, dist(m, cmd)]).sort((a, b) => a[1] - b[1])[0];
      return near && near[1] <= 2 ? `Check the spelling: did you mean ${near[0]}?` : "The Command Prompt doesn't know that word. Type help to see what this lab models.";
    }
    if (cmd === "findstr" && /Cannot open/.test(res.out)) {
      const first = t.slice(1).find(w => !/^\//.test(w));
      if (first && node(resolve(first.replace(/"/g, "")))) return "findstr takes the text first, then the file: findstr <text> <file>.";
    }
    if (/Error occurred while processing/.test(res.out)) return "A name with a space needs quotes round it, or cmd reads it as two names: type \"my notes.txt\".";
    if (/cannot find the (file|path) specified|Could Not Find|File Not Found|Cannot open/.test(res.out)) {
      const name = low((t.slice(1).filter(w => !/^\//.test(w))[cmd === "findstr" ? t.slice(1).filter(w => !/^\//.test(w)).length - 1 : 0] || "").replace(/"/g, "").split(/[\\/]/).pop());
      const elsewhere = name && Object.keys(state.fs).find(k => low(base(k)) === name && low(parent(k)) !== low(state.cwd));
      if (elsewhere) return `There's a ${base(elsewhere)} in ${toWin(parent(elsewhere))}, not in this folder. Use cd to go there, or give the full path.`;
      return "Nothing by that name is in this folder. dir lists what is here; Tab completes a name you've started.";
    }
    if (/copied onto itself/.test(res.out)) return "With no destination, copy puts the copy in this folder, where the file already is. Add where it should go: copy <file> <folder>.";
    if (/directory name is invalid/.test(res.out)) return "That's a file, not a folder. cd only goes into folders; use type to read a file.";
    if (/already exists/.test(res.out)) return "That name is taken in this folder. Pick another, or use the one that's there.";
    if (/duplicate file name/.test(res.out)) return "Either the old name isn't here, or the new name is already taken. dir shows which.";
    if (/syntax of the command is incorrect/.test(res.out)) return ({ type: "type needs the file to print: type <file>.", mkdir: "mkdir needs the new folder's name: mkdir <name>.", md: "md needs the new folder's name: md <name>.", del: "del needs the file to delete: del <file>.", copy: "copy needs the file, then where the copy goes: copy <file> <folder>.", move: "move needs the file, then its new name or folder: move <old> <new>.", ren: "ren takes the old name, then just the new name (no folder): ren <old> <new>." })[cmd] || null;
    return null;
  }

  return { state, run, isDone, complete, same, explain, prompt: () => toWin(state.cwd) + ">" };
}
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
