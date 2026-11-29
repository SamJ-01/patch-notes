// A small Windows command prompt. The file names are stored with forward slashes.
// It is not cmd.exe: findstr searches one file, there are no pipes, and ipconfig is a fixed reply.

const clone = v => JSON.parse(JSON.stringify(v));
const slash = p => String(p).replace(/\\/g, "/");
const toWin = p => p.replace(/\//g, "\\");

function clean(p) {
  const parts = [];
  for (const bit of slash(p).split("/")) {
    if (!bit || bit === ".") continue;
    if (bit === "..") parts.pop();
    else parts.push(bit);
  }
  if (parts.length && /^[A-Za-z]:$/.test(parts[0])) parts[0] = parts[0].toUpperCase();
  return parts.join("/");
}

export function readCmdPrompt(cwd) {
  return [[cwd, "the folder you are in"], [">", "ready"]];
}

export function createCmd(lab) {
  const fs = {};
  for (const [k, v] of Object.entries(clone(lab.fs || {}))) fs[clean(k)] = v;
  const home = clean(lab.home);
  const state = { cwd: home, fs, history: [], events: [] };
  const node = p => state.fs[clean(p)];
  const parent = p => { const c = clean(p); const i = c.lastIndexOf("/"); return i < 0 ? c : c.slice(0, i); };
  const base = p => { const c = clean(p); return c.slice(c.lastIndexOf("/") + 1); };
  const resolve = raw => {
    if (!raw) return state.cwd;
    const s = slash(raw);
    if (/^[A-Za-z]:/.test(s)) return clean(s);
    return clean(state.cwd + "/" + s);
  };
  const children = dir => Object.keys(state.fs).filter(p => parent(p) === dir).sort();
  const log = ev => state.events.push(ev);
  const err = out => ({ out, error: true });
  const toksOf = line => String(line).trim().match(/"[^"]*"|'[^']*'|\S+/g) || [];

  function run(line) {
    const raw = String(line).trim();
    if (!raw) return { out: "" };
    state.history.push(raw);
    const toks = toksOf(raw);
    const cmd = toks[0].toLowerCase();
    const args = toks.slice(1).map(t => t.replace(/^["']|["']$/g, ""));
    if (cmd === "help") { log({ cmd }); return { out: "Commands: cd, dir, type, findstr, echo, whoami, hostname, mkdir, del, copy, move, cls, ipconfig, help" }; }
    if (cmd === "cls") { log({ cmd }); return { out: "", clear: true }; }
    if (cmd === "cd") {
      if (!args.length) { log({ cmd, path: state.cwd }); return { out: toWin(state.cwd) }; }
      const p = resolve(args[0]);
      if (!node(p) || node(p).type !== "dir") return err("The system cannot find the path specified.");
      state.cwd = p; log({ cmd, path: p }); return { out: "" };
    }
    if (cmd === "dir") {
      const p = args.length ? resolve(args[0]) : state.cwd;
      const n = node(p);
      if (!n) return err("File Not Found");
      log({ cmd, path: p });
      if (n.type === "file") return { out: ` Directory of ${toWin(parent(p))}\n\n${base(p)}` };
      return { out: ` Directory of ${toWin(p)}\n\n${children(p).map(base).join("\n")}` };
    }
    if (cmd === "type") {
      if (!args.length) return err("The syntax of the command is incorrect.");
      const p = resolve(args[0]);
      const n = node(p);
      if (!n || n.type !== "file") return err("The system cannot find the file specified.");
      log({ cmd: "type", path: p });
      return { out: n.content || "" };
    }
    if (cmd === "mkdir" || cmd === "md") {
      if (!args.length) return err("The syntax of the command is incorrect.");
      const p = resolve(args[0]);
      if (node(p)) return err("A subdirectory or file already exists.");
      if (!node(parent(p))) return err("The system cannot find the path specified.");
      state.fs[p] = { type: "dir" }; log({ cmd: "mkdir", path: p }); return { out: "" };
    }
    if (cmd === "del" || cmd === "erase") {
      if (!args.length) return err("The syntax of the command is incorrect.");
      const p = resolve(args[0]);
      const n = node(p);
      if (!n) return err("Could Not Find " + toWin(resolve(args[0])));
      if (n.type === "dir") return err("The directory name is invalid.");
      delete state.fs[p]; log({ cmd: "del", path: p }); return { out: "" };
    }
    if (cmd === "copy") {
      if (args.length < 2) return err("The syntax of the command is incorrect.");
      const src = resolve(args[0]);
      const n = node(src);
      if (!n || n.type !== "file") return err("The system cannot find the file specified.");
      let dest = resolve(args[1]);
      if (node(dest)?.type === "dir") dest = clean(dest + "/" + base(src));
      state.fs[dest] = { type: "file", content: n.content || "" };
      log({ cmd: "copy", path: dest });
      return { out: "        1 file(s) copied." };
    }
    if (cmd === "echo") { const text = args.join(" "); log({ cmd, text }); return { out: text }; }
    if (cmd === "whoami") { log({ cmd }); return { out: lab.user || "analyst" }; }
    if (cmd === "hostname") { log({ cmd }); return { out: lab.host || "PC-04" }; }
    if (cmd === "move" || cmd === "ren") {
      if (args.length < 2) return err("The syntax of the command is incorrect.");
      const src = resolve(args[0]), n = node(src);
      if (!n || n.type !== "file") return err("The system cannot find the file specified.");
      let dest = resolve(args[1]);
      if (node(dest)?.type === "dir") dest = clean(dest + "/" + base(src));
      if (node(dest)) return err("Cannot create a file when that file already exists.");
      const parentNode = node(parent(dest));
      if (!parentNode || parentNode.type !== "dir") return err("The system cannot find the path specified.");
      state.fs[dest] = n;
      delete state.fs[src];
      log({ cmd: "move", path: dest, from: src });
      return { out: "" };
    }
    if (cmd === "findstr") {
      let ci = false;
      const rest = [];
      for (const a of args) { if (/^\/i$/i.test(a)) ci = true; else rest.push(a); }
      if (rest.length < 2) return err("The syntax of the command is incorrect.");
      const needle = rest[0], p = resolve(rest[1]), n = node(p);
      if (!n || n.type !== "file") return err("The system cannot find the file specified.");
      const lines = (n.content || "").split(/\n/).filter(line => {
        const hay = ci ? line.toLowerCase() : line, nd = ci ? needle.toLowerCase() : needle;
        return line && hay.includes(nd);
      });
      log({ cmd, path: p, text: needle });
      return { out: lines.join("\n") };
    }
    if (cmd === "ipconfig") {
      log({ cmd });
      return { out: lab.ipconfig || "Windows IP Configuration\n\nEthernet adapter Ethernet:\n   IPv4 Address. . . . . . . . . . . : 192.168.1.50\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : 192.168.1.1" };
    }
    const linux = { ls: "dir", cat: "type", rm: "del", pwd: "cd", cp: "copy", mv: "move", grep: "findstr" };
    if (linux[cmd]) return err(`${toks[0]} is not a Windows command. Use ${linux[cmd]}.`);
    return err(`'${toks[0]}' is not recognized as an internal or external command. Type help.`);
  }

  function isDone(check) {
    const ev = state.events;
    if (check.ran) return check.ran.every(c => ev.some(e => e.cmd === c));
    if (check.cwd) return state.cwd === clean(check.cwd);
    if (check.read) return ev.some(e => e.cmd === "type" && e.path === clean(check.read));
    if (check.findstr) return ev.some(e => e.cmd === "findstr" && e.path === clean(check.findstr.path) && e.text === check.findstr.text);
    if (check.exists) return !!state.fs[clean(check.exists)];
    if (check.missing) return !state.fs[clean(check.missing)];
    if (check.echo) return ev.some(e => e.cmd === "echo" && e.text === check.echo);
    if (check.moved) return !!state.fs[clean(check.moved.to)] && !state.fs[clean(check.moved.from)];
    return false;
  }

  function complete(prefix) {
    const words = toksOf(prefix);
    const last = prefix.endsWith(" ") ? "" : (words.pop() || "");
    const dir = resolve(last.includes("\\") || last.includes("/") ? last.replace(/[^\\/]*$/, "") : ".");
    const stem = last.includes("\\") || last.includes("/") ? last.slice(Math.max(last.lastIndexOf("\\"), last.lastIndexOf("/")) + 1) : last;
    const opts = node(dir) ? children(dir).map(base).filter(n => n.toLowerCase().startsWith(stem.toLowerCase())) : [];
    if (opts.length !== 1) return { line: prefix, options: opts };
    const head = prefix.slice(0, prefix.length - last.length);
    return { line: head + last.slice(0, last.length - stem.length) + opts[0], options: [] };
  }

  const flat = line => {
    const t = toksOf(line);
    if (!t.length) return "";
    return [t[0].toLowerCase(), ...t.slice(1).map(w => clean(w.replace(/^["']|["']$/g, "")))].join(" ");
  };
  const same = (a, b) => flat(a) === flat(b);

  function explain(line, res) {
    if (!res || !res.error) return null;
    const cmd = (toksOf(line)[0] || "").toLowerCase();
    const linux = { ls: "dir", cat: "type", rm: "del", pwd: "cd", cp: "copy", mv: "move", grep: "findstr" };
    if (linux[cmd]) return `${cmd} is a Linux command. Here it's ${linux[cmd]}.`;
    if (cmd === "findstr") return "The word comes first, then the file.";
    return null;
  }

  return { state, run, isDone, complete, same, explain, prompt: () => toWin(state.cwd) + ">" };
}
