// Linux permissions lab: who can read this file? People, groups and a few files on a server, with every
// person's access worked out live from the permission bits, the way the Linux kernel decides it:
//   - root passes read and write checks; it can run a file only if at least one execute bit is set
//   - otherwise exactly one class applies: owner if you own it, else group if you're in its group, else others
//     (an owner gets the owner bits even when the group or others bits allow more)
//   - opening anything also needs execute (search) on every directory in its path
// Pure functions are tested in tests/perms.test.mjs; mount() is the on-page lab.

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
import { guide, dock } from "./guide.js";
import * as SAVE from "./labsave.js";
export const CLASSES = ["owner", "group", "others"];
const BITS = { r: 4, w: 2, x: 1 };

// mode is a number 0-0777. "rwxr-x---" and "750" both describe it.
export const octal = mode => mode.toString(8).padStart(3, "0");
export const rwx = mode => [6, 3, 0].map(s => ["r", "w", "x"].map(b => ((mode >> s) & BITS[b] ? b : "-")).join("")).join("");
const shift = { owner: 6, group: 3, others: 0 };
export const has = (mode, cls, bit) => Boolean((mode >> shift[cls]) & BITS[bit]);
export const toggle = (mode, cls, bit) => mode ^ (BITS[bit] << shift[cls]);

// Which class of a file's permissions applies to a user.
export function classOf(world, user, file) {
  if (user === file.owner) return "owner";
  return world.users[user]?.groups.includes(file.group) ? "group" : "others";
}
// The directories above a path, outermost first: "/srv/payroll/salaries.csv" -> ["/srv", "/srv/payroll"].
const parents = path => path.split("/").slice(1, -1).map((_, i, a) => "/" + a.slice(0, i + 1).join("/"));

// Can `user` do `action` to the file or directory at `path`? Returns { ok, why }.
// Actions: read, write, run (files); list, enter, create (directories: ls, cd, make or delete files inside).
// The first folder above `path` that `user` can't go into (no x for their class), or null.
export function blockedBy(world, user, path) {
  if (user === "root") return null;
  for (const dir of parents(path)) { const d = world.files[dir]; if (d && !has(d.mode, classOf(world, user, d), "x")) return dir; }
  return null;
}
export function can(world, user, action, path) {
  const f = world.files[path], dir = blockedBy(world, user, path);
  if (dir) { const d = world.files[dir], c = classOf(world, user, d); return { ok: false, why: `no x on ${dir} (${c} bits ${rwx(d.mode).slice(...span(c))}), so ${user} can't get into the folder at all` }; }
  const cls = user === "root" ? "root" : classOf(world, user, f);
  const need = { read: ["r"], write: ["w"], run: ["x"], list: ["r", "x"], enter: ["x"], create: ["w", "x"] }[action];
  if (cls === "root") {
    if (action === "run" && !/x/.test(rwx(f.mode))) return { ok: false, why: "root skips read and write checks, but can only run a file that has an x bit somewhere" };
    return { ok: true, why: "root skips permission checks" };
  }
  const bits = rwx(f.mode).slice(...span(cls)), ok = need.every(b => has(f.mode, cls, b));
  return { ok, why: `${user} is ${cls === "owner" ? "the owner" : cls === "group" ? `in group ${f.group}` : "neither owner nor in the group"}, so the ${cls} bits apply: ${bits}${ok ? "" : ` (needs ${need.join(" and ")})`}` };
}
const span = cls => ({ owner: [0, 3], group: [3, 6], others: [6, 9] }[cls]);

// "Read the line": one person's access to one file in plain words. Which set of three applies and why, what each of r, w
// and x lets them do here (a folder's letters mean list, add or delete inside, go into), and a folder above that stops
// them reaching it at all (then nothing in this file's line matters). Root skips the checks.
export const WORDS = { file: { r: "read it", w: "change it", x: "run it" }, dir: { r: "list what's inside", w: "add or delete files inside", x: "go into it" } };
export function readFor(world, user, path) {
  const f = world.files[path], words = WORDS[f.dir ? "dir" : "file"];
  if (user === "root") return { cls: "root", bits: rwx(f.mode), who: "root is the superuser", rows: [], blocked: null,
    text: f.dir || /x/.test(rwx(f.mode)) ? "root skips the permission checks." : "root skips the read and write checks, but can't run a file with no x anywhere." };
  const cls = classOf(world, user, f), bits = rwx(f.mode).slice(...span(cls)), blocked = blockedBy(world, user, path);
  const who = cls === "owner" ? `${user} owns it` : cls === "group" ? `${user} isn't the owner, but is in the ${f.group} group` : `${user} isn't the owner (${f.owner}) and isn't in ${f.group}`;
  const rows = ["r", "w", "x"].map((b, i) => ({ bit: b, ok: bits[i] !== "-" && !blocked, text: words[b] }));
  const text = `${who}, so the ${cls} set applies: ${bits}.` + (blocked ? ` But there's no x for ${user} on ${blocked}, so they can't reach it at all.` : "");
  return { cls, bits, who, rows, blocked, text };
}

// ---------- the terminal: ls -l, ls -ld, chmod (octal or symbolic), chown, chgrp, id
// ls -l lines as GNU ls prints them: columns aligned across the listing (owner and group left-aligned, link
// count and size right-aligned), so a single file has no extra padding.
export function lsLines(world, list) {
  const rows = list.map(path => { const f = world.files[path]; return [`${f.dir ? "d" : "-"}${rwx(f.mode)}`, String(f.dir ? 2 : 1), f.owner, f.group, String(f.size), f.date, path.split("/").pop()]; });
  const w = i => Math.max(...rows.map(r => r[i].length));
  return rows.map(r => `${r[0]} ${r[1].padStart(w(1))} ${r[2].padEnd(w(2))} ${r[3].padEnd(w(3))} ${r[4].padStart(w(4))} ${r[5]} ${r[6]}`);
}
export const lsLine = (world, path) => lsLines(world, [path])[0];
// Lab content stores modes as octal strings ("644"); the lab works with numbers.
export function loadWorld(raw) {
  const w = clone(raw);
  for (const f of Object.values(w.files)) f.mode = parseInt(f.mode, 8);
  return w;
}
// Apply a chmod mode argument ("640", "g-w", "u=rwx,go=", "a+r") to a mode. Returns the new mode or null.
// With no who-letter ("+w" rather than "u+w"), GNU chmod acts as if "a" was given but leaves alone any bits set in
// the umask: with the usual umask of 022, "chmod +w" adds write for the owner only (and "=" still clears all).
export function applyChmod(mode, arg, umask = 0o022) {
  if (/^0?[0-7]{3}$/.test(arg)) return parseInt(arg.slice(-3), 8);
  let m = mode;
  for (const part of arg.split(",")) {
    const x = part.match(/^([ugoa]*)([+=-])([rwx]*)$/);
    if (!x) return null;
    const who = (x[1] || "a").replace("a", "ugo"), bits = [...x[3]].reduce((n, b) => n | BITS[b], 0);
    const classes = [...new Set(who)].reduce((n, c) => n | (7 << { u: 6, g: 3, o: 0 }[c]), 0);
    const set = (bits * 0o111) & (x[1] ? classes : ~umask & 0o777);  // the letters, in the classes they apply to
    if (x[2] === "+") m |= set;
    else if (x[2] === "-") m &= ~set;
    else m = (m & (x[1] ? ~classes : 0)) | set;  // "=" with no who-letter clears every bit, umask or not
  }
  return m & 0o777;
}

// Resolve a name typed in the terminal (relative to cwd) to a known path.
const resolve = (world, cwd, name) => { const p = name.startsWith("/") ? name.replace(/\/$/, "") : `${cwd}/${name}`.replace(/\/\.$/, "").replace(/\/$/, ""); return world.files[p] ? p : null; };

export function run(world, cwd, line) {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { out: "" };
  let [cmd, ...args] = words;
  const err = msg => ({ out: msg, error: true });
  // Ubuntu's ll and la shortcuts; whoami and groups; -R (and the harmless -v/-c/-f) on chmod, chown and chgrp.
  if (cmd === "ll" || cmd === "la") { const r = run(world, cwd, ["ls", "-l", ...args].join(" ")); return r.error ? r : { out: r.out + "\n[Simulator: . and .. are left out of this listing.]" }; }
  if (cmd === "whoami") return { out: "root" };
  if (cmd === "groups") {
    const u = args[0] || "root", info = world.users[u];
    if (u === "root") return { out: args[0] ? "root : root" : "root" };
    return info ? { out: `${u} : ${info.groups.join(" ")}` } : err(`groups: '${u}': no such user`);
  }
  let recursive = false;
  if (["chmod", "chown", "chgrp"].includes(cmd)) {
    recursive = args.some(a => /^-[a-zA-Z]*R/.test(a) || a === "--recursive");
    args = args.filter(a => !/^-[Rvcf]+$/.test(a) && a !== "--recursive");
  }
  const under = path => Object.keys(world.files).filter(p => p === path || (recursive && p.startsWith(path + "/")));
  if (cmd === "ls") {
    const flags = args.filter(a => a.startsWith("-")).join(""), names = args.filter(a => !a.startsWith("-"));
    if (!flags.includes("l")) return { out: "[Simulator: use ls -l to see permissions, owners and groups.]" };
    const target = names[0] ? resolve(world, cwd, names[0]) : cwd;
    if (!target) return err(`ls: cannot access '${names[0]}': No such file or directory`);
    if (flags.includes("d") || !world.files[target].dir) return { out: lsLine(world, target) };
    const kids = Object.keys(world.files).filter(p => parents(p).at(-1) === target).sort();
    // "total" is the disk space used, in 1 KiB units: files take whole 4 KiB blocks.
    const total = kids.reduce((n, p) => n + Math.ceil(world.files[p].size / 4096) * 4, 0);
    return { out: [`total ${total}`, ...lsLines(world, kids)].join("\n") };
  }
  if (cmd === "id") {
    const u = args[0] || "root", info = world.users[u];
    if (!info && u !== "root") return err(`id: '${u}': no such user`);
    if (u === "root") return { out: "uid=0(root) gid=0(root) groups=0(root)" };
    return { out: `uid=${info.uid}(${u}) gid=${world.groups[info.groups[0]]}(${info.groups[0]}) groups=${info.groups.map(g => `${world.groups[g]}(${g})`).join(",")}` };
  }
  if (cmd === "chmod") {
    if (args.length !== 2) return err("chmod: missing operand\nTry 'chmod --help' for more information.");
    const path = resolve(world, cwd, args[1]);
    if (!path) return err(`chmod: cannot access '${args[1]}': No such file or directory`);
    if (applyChmod(world.files[path].mode, args[0]) == null) return err(`chmod: invalid mode: '${args[0]}'\nTry 'chmod --help' for more information.`);
    for (const p of under(path)) world.files[p].mode = applyChmod(world.files[p].mode, args[0]);
    return { out: "", changed: path };
  }
  if (cmd === "chown" || cmd === "chgrp") {
    if (args.length !== 2) return err(`${cmd}: missing operand\nTry '${cmd} --help' for more information.`);
    const path = resolve(world, cwd, args[1]);
    if (!path) return err(`${cmd}: cannot access '${args[1]}': No such file or directory`);
    let [owner, group] = cmd === "chgrp" ? [null, args[0]] : args[0].split(":");
    if (owner && !world.users[owner] && owner !== "root") return err(`chown: invalid user: '${args[0]}'`);
    if (group && !(group in world.groups)) return err(`${cmd}: invalid group: '${args[0]}'`);
    for (const p of under(path)) { if (owner) world.files[p].owner = owner; if (group) world.files[p].group = group; }
    return { out: "", changed: path };
  }
  if (cmd === "cd" || cmd === "cat" || cmd === "sudo") return { out: `[Simulator: this lab models permissions only. Try ls -l, chmod, chown or id.]` };
  if (["stat", "touch", "mkdir", "rm", "cp", "mv", "umask", "getfacl", "setfacl", "su", "passwd", "useradd", "usermod", "groupadd", "find", "nano", "vi", "vim", "echo"].includes(cmd))
    return { out: `[Simulator: ${cmd} is a real Linux command, but this lab models permissions only. Try ls -l, chmod, chown or id.]`, error: true };
  return err(`${cmd}: command not found`);
}

// An objective is met when commands were run ({ ran }), a file has a mode ({ mode: [path, "460"] }) or an owner
// ({ owner: [path, "bob"] }), and/or
// every listed access works out as wanted ({ all: [[user, action, path, true|false], ...] }).
export function checkTask(world, ran, c) {
  if (c.ran && !ran.includes(c.ran)) return false;
  if (c.mode && octal(world.files[c.mode[0]].mode) !== c.mode[1]) return false;
  if (c.owner && world.files[c.owner[0]].owner !== c.owner[1]) return false;
  return (c.all || []).every(([u, a, p, want]) => can(world, u, a, p).ok === want);
}

// Guided hints: two commands are "the same" when they're the same command and leave every file the same (chmod 640
// salaries.csv = chmod u=rw,g=r,o= /srv/payroll/salaries.csv). Pure: runs both on copies of the world.
const copy = w => ({ ...w, files: Object.fromEntries(Object.entries(w.files).map(([p, f]) => [p, { ...f }])) });
export function sameEffect(world, cwd, a, b) {
  const ca = String(a).trim().split(/\s+/)[0], cb = String(b).trim().split(/\s+/)[0];
  if (!ca || ca !== cb) return false;
  const wa = copy(world), wb = copy(world), ra = run(wa, cwd, a), rb = run(wb, cwd, b);
  if (ra.error || rb.error) return false;
  if (ca === "ls") return /-\w*l/.test(a) === /-\w*l/.test(b);
  return JSON.stringify(wa.files) === JSON.stringify(wb.files);
}

// Failsafes: chmod and chown only say "invalid mode" or "No such file". explainPerm() says why, in plain words, or warns
// when a change worked but opened a file to everyone. Pure; tested.
const digitsOk = m => /^[0-7]{3,4}$/.test(m);
export function explainPerm(world, cwd, line, res) {
  const w = String(line).trim().split(/\s+/), [cmd, a1, a2] = w;
  if (!cmd) return null;
  const files = Object.keys(world.files).filter(p => world.files[p].show).map(p => p.startsWith(cwd + "/") ? p.slice(cwd.length + 1) : p);
  if (res.error) {
    if (/command not found/.test(res.out) && /^(CHMOD|Chmod|LS|Ls|CHOWN)$/.test(cmd)) return `Commands are lower case on Linux: type ${cmd.toLowerCase()}.`;
    if ((cmd === "chmod" || cmd === "chown" || cmd === "chgrp") && w.length < 3) return `${cmd} needs two things: the ${cmd === "chmod" ? "mode (such as 640)" : cmd === "chown" ? "new owner" : "new group"}, then the file.`;
    if (cmd === "chmod" && /invalid mode/.test(res.out)) return /^\d+$/.test(a1) && !digitsOk(a1) ? `Each octal digit is 0 to 7 (r = 4, w = 2, x = 1, added up), one digit for owner, group and others: ${a1} isn't a valid mode.` : "A mode is three octal digits (640) or letters: who (u, g, o, a), + or - or =, and which bits (r, w, x), for example o-r.";
    if (/No such file or directory/.test(res.out)) return `You're in ${cwd}, so a bare name only finds files there. The files in this lab: ${files.join(", ")}. Use the full path for the others.`;
    if (/invalid user/.test(res.out)) return `The people on this server: ${Object.keys(world.users).join(", ")} (and root).`;
    if (/invalid group/.test(res.out)) return `The groups on this server: ${Object.keys(world.groups).join(", ")}.`;
    return null;
  }
  if (cmd === "chmod" && a2) { const p = resolve(world, cwd, a2), f = p && world.files[p]; if (f && has(f.mode, "others", "w")) return `Careful: others now have w, so anyone on the server can change ${a2}. That's almost never what you want.`; }
  return null;
}

// ---------- the on-page lab
export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, onReset = () => {} } = {}) {
  const world = loadWorld(lab.world), done = new Set(solved), cwd = lab.cwd;
  let finished = lab.tasks.every(t => done.has(t.id)), focus = lab.focus, out = "", who = lab.spotlight;
  const people = Object.keys(world.users), paths = Object.keys(world.files).filter(p => world.files[p].show);
  const groupTone = g => `pg${Object.keys(world.groups).indexOf(g) % 6}`;

  root.innerHTML = `<div class="perm-lab stack">
    <div class="view-head"><a class="link-btn" href="#missions">← Practise</a>
      <div class="eyebrow">Lab · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel pm-read" aria-labelledby="pm-read-h">
      <div class="panel-title"><h2 id="pm-read-h">Read the line</h2><div class="row pm-tabs" role="group" aria-label="Choose a file">${paths.map(p => `<button type="button" class="chip" data-file="${esc(p)}">${esc(p.split("/").pop())}${world.files[p].dir ? "/" : ""}</button>`).join("")}</div></div>
      <div id="pm-anat"></div>
      <details class="pm-fold"><summary>Change it without typing</summary><div id="pm-file"></div></details>
    </section>
    <div class="term-grid">
      <section class="term-shell t-guided" aria-label="Simulated terminal"><div class="vl-now" id="pm-now" aria-live="polite"></div><div class="term-bar"><span>root@${esc(lab.host)}:${esc(cwd)}</span><span class="tag">Simulated</span></div>
        <div class="term-out" id="pm-out" aria-live="polite" tabindex="0" aria-label="Terminal output"></div>
        <form class="term-in" id="pm-form"><label class="sr" for="pm-in">Command</label><span class="term-ps">root@${esc(lab.host)}:${esc(cwd)}#</span><input id="pm-in" autocomplete="off" autocapitalize="off" spellcheck="false"></form></section>
      <aside class="panel term-tasks"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="pm-count"></span></div><ol id="pm-tasks"></ol>
        <div id="pm-hintslot"></div>
        <details class="tbl simplification"><summary>How this differs from a real server</summary><p>${esc(lab.simplification)}</p></details>
        <div class="row"><button class="btn ghost" id="pm-reset" type="button">↺ Reset lab</button></div></aside>
    </div>
    <details class="panel pm-fold pm-all"><summary>Everyone at once: who can do what</summary><div id="pm-matrix"></div></details>
    ${lab.next ? `<section class="panel" id="pm-next" hidden><h2>Take it further</h2><ul>${lab.next.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.label)} ↗</a></li>`).join("")}</ul></section>` : ""}
  </div>`;
  const $ = id => root.querySelector("#" + id);

  // "Read the line" (20 Nov, the owner: a beginner should get it at a glance): the selected file's permissions, big, split
  // into type, owner, group and others; pick a person and their set lights up, with what each letter lets them do.
  function drawAnat() {
    const f = world.files[focus], m = rwx(f.mode), r = readFor(world, who, focus), words = WORDS[f.dir ? "dir" : "file"];
    const seg = (cls, bits, label, name) => `<span class="pm-seg pm-s-${cls}${r.cls === cls ? " on" : ""}"><b>${bits}</b><small>${label}</small><i>${name}</i></span>`;
    $("pm-anat").innerHTML = `<div class="pm-big" role="img" aria-label="${esc(`${f.dir ? "d" : "-"}${m}: type ${f.dir ? "folder" : "file"}, owner ${f.owner} ${m.slice(0, 3)}, group ${f.group} ${m.slice(3, 6)}, others ${m.slice(6)}`)}">
        ${seg("type", f.dir ? "d" : "-", "type", f.dir ? "folder" : "file")}${seg("owner", m.slice(0, 3), "owner", esc(f.owner))}${seg("group", m.slice(3, 6), "group", esc(f.group))}${seg("others", m.slice(6), "others", "everyone else")}</div>
      <p class="pm-key">${["r", "w", "x"].map(b => `<span><b class="mono">${b}</b> ${esc(words[b])}</span>`).join("")}<span><b class="mono">-</b> not allowed</span></p>
      <div class="pm-who" role="group" aria-label="Pick a person">${["root", ...people].map(u => `<button type="button" class="chip" data-u="${esc(u)}" aria-pressed="${u === who}">${esc(u)}<small>${esc(u === "root" ? "superuser" : world.users[u].role)}</small></button>`).join("")}</div>
      <div class="pm-say" aria-live="polite"><p>${esc(r.text)}</p>${r.rows.length ? `<ul>${r.rows.map(x => `<li class="${x.ok ? "yes" : "no"}"><span aria-hidden="true">${x.ok ? "✓" : "✗"}</span> <span class="sr-only">${x.ok ? "Can" : "Can't"}</span>${esc(x.text)}</li>`).join("")}</ul>` : ""}</div>`;
    root.querySelectorAll("[data-file]").forEach(b => b.setAttribute("aria-pressed", b.dataset.file === focus));
  }
  // The selected file: its permission bits as a grid of switches, its owner and group, and the ls -l line.
  function drawFile() {
    const f = world.files[focus];
    root.querySelectorAll("[data-file]").forEach(b => b.setAttribute("aria-pressed", b.dataset.file === focus));
    $("pm-file").innerHTML = `<p class="mono pm-ls" role="region" aria-label="ls -l output" tabindex="0">${esc(lsLine(world, focus))}</p>
      <div class="pm-meta"><label>Owner <select id="pm-owner">${["root", ...people].map(u => `<option${u === f.owner ? " selected" : ""}>${esc(u)}</option>`).join("")}</select></label>
        <label>Group <select id="pm-group">${Object.keys(world.groups).map(g => `<option${g === f.group ? " selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
        <span class="pm-oct">chmod <b class="mono">${octal(f.mode)}</b></span></div>
      <div class="pm-scroll" role="region" aria-label="Permission bits" tabindex="0"><table class="pm-bits"><caption class="sr-only">Permission bits for ${esc(focus)}</caption><thead><tr><th scope="col"><span class="sr-only">Who</span></th>${["r", "w", "x"].map(b => `<th scope="col">${b} <span class="muted">${{ r: f.dir ? "list" : "read", w: f.dir ? "add/delete inside" : "write", x: f.dir ? "enter" : "run" }[b]}</span></th>`).join("")}</tr></thead>
        <tbody>${CLASSES.map(c => `<tr><th scope="row">${c === "owner" ? `owner <span class="muted">(${esc(f.owner)})</span>` : c === "group" ? `group <span class="pm-g ${groupTone(f.group)}">${esc(f.group)}</span>` : "others"}</th>${["r", "w", "x"].map(b => `<td><button type="button" class="pm-bit${has(f.mode, c, b) ? " on" : ""}" data-c="${c}" data-b="${b}" aria-pressed="${has(f.mode, c, b)}" aria-label="${c} ${b}">${has(f.mode, c, b) ? b : "-"}</button></td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="muted pm-note">${esc(world.files[focus].note || "")}</p>`;
    root.querySelectorAll(".pm-bit").forEach(b => b.addEventListener("click", () => { grid(["bit", focus, b.dataset.c, b.dataset.b]); $("pm-file").querySelector(`[data-c="${b.dataset.c}"][data-b="${b.dataset.b}"]`)?.focus(); }));
    $("pm-owner").addEventListener("change", e => grid(["owner", focus, e.target.value]));
    $("pm-group").addEventListener("change", e => grid(["group", focus, e.target.value]));
  }
  // Every person, every relevant action on the selected file, with the class that decided it.
  function drawMatrix() {
    const f = world.files[focus], actions = f.dir ? ["list", "enter", "create"] : ["read", "write", "run"];
    const label = { read: "Read", write: "Change", run: "Run", list: "List", enter: "Enter (cd)", create: "Add or delete files" };
    $("pm-matrix").innerHTML = `<div class="pm-scroll" role="region" aria-label="Permissions table" tabindex="0"><table class="pm-matrix"><caption class="sr-only">Who can do what to ${esc(focus)}</caption><thead><tr><th scope="col">Person</th><th scope="col">Uses</th>${actions.map(a => `<th scope="col">${label[a]}</th>`).join("")}</tr></thead><tbody>
      ${["root", ...people].map(u => { const cls = u === "root" ? "root" : classOf(world, u, f); return `<tr class="pm-${cls}"><th scope="row">${esc(u)}</th><td><span class="pm-cls">${cls === "root" ? "superuser" : `${cls} bits`}</span></td>${actions.map(a => { const r = can(world, u, a, focus); return `<td class="${r.ok ? "yes" : "no"}" title="${esc(r.why)}"><span aria-hidden="true">${r.ok ? "✓" : "✗"}</span><span class="sr-only">${r.ok ? "yes" : "no"}: ${esc(r.why)}</span></td>`; }).join("")}</tr>`; }).join("")}
      </tbody></table></div><p class="muted pm-why" id="pm-why">${esc(whyLine())}</p>`;
  }
  const whyLine = () => { const u = lab.spotlight, a = world.files[focus].dir ? "list" : "read", r = can(world, u, a, focus); return `${u} (${world.users[u].role}): ${r.ok ? "can" : "can't"} ${a} ${focus}. ${r.why[0].toUpperCase()}${r.why.slice(1)}.`; };
  // The switch grid, as an action that can be saved and played back: ["bit", path, class, letter], ["owner" | "group", path, name].
  function grid([kind, path, a, b]) {
    const f = Object.hasOwn(world.files, path) ? world.files[path] : null; if (!f) return;
    if (kind === "bit" && CLASSES.includes(a) && ["r", "w", "x"].includes(b)) { f.mode = toggle(f.mode, a, b); rec.push(["grid", kind, path, a, b]); changed(`chmod ${octal(f.mode)} ${path}`); }
    else if (kind === "owner" && (a === "root" || Object.hasOwn(world.users, a))) { f.owner = a; rec.push(["grid", kind, path, a]); changed(`chown ${a} ${path}`); }
    else if (kind === "group" && Object.hasOwn(world.groups, a)) { f.group = a; rec.push(["grid", kind, path, a]); changed(`chgrp ${a} ${path}`); }
  }
  function changed(cmd) {
    if (cmd) { out += `<div class="muted">(same as: ${esc(cmd)})</div>`; $("pm-out").innerHTML = out; $("pm-out").scrollTop = $("pm-out").scrollHeight; }
    drawAnat(); drawFile(); drawMatrix(); drawTasks(); g.draw();
  }
  function drawTasks() {
    lab.tasks.forEach(t => { if (!done.has(t.id) && check(t.check)) { done.add(t.id); onPart(t.id); } });
    const next = lab.tasks.find(t => !done.has(t.id));
    $("pm-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : t === next ? "now" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ""}</li>`).join("");
    $("pm-count").textContent = `${done.size}/${lab.tasks.length}`;
    if (!next) { if ($("pm-next")) $("pm-next").hidden = false; if (!finished) { finished = true; rec.clear(); onComplete(); } }
  }
  const check = c => checkTask(world, ran, c);
  const ran = [];
  // Three-step hints, Run it and the rescue (guide.js), as in the other command-line labs. A command matches a walk step
  // when it leaves the files the same (sameEffect), so any equivalent mode or path counts.
  const g = guide($("pm-now"), lab, { done, input: $("pm-in"), form: $("pm-form"), same: (a, b) => sameEffect(world, cwd, a, b) });

  root.querySelectorAll("[data-file]").forEach(b => b.addEventListener("click", () => { focus = b.dataset.file; drawAnat(); drawFile(); drawMatrix(); }));
  $("pm-anat").addEventListener("click", e => { const b = e.target.closest("[data-u]"); if (!b) return; who = b.dataset.u; drawAnat(); root.querySelector(`#pm-anat [data-u="${who}"]`)?.focus(); });
  // Saving part-way (labsave.js): commands and switch-grid changes are kept on this device and can be played back.
  const rec = SAVE.recorder(lab.id);
  $("pm-form").addEventListener("submit", e => { e.preventDefault(); exec($("pm-in").value); });
  function exec(line) {
    if (line.trim()) rec.push(["run", line]);
    const pre = g.before(), r = run(world, cwd, line), tip = explainPerm(world, cwd, line, r);
    out += `<div><span class="term-ps">root@${esc(lab.host)}:${esc(cwd)}#</span> ${esc(line)}</div>${r.out ? `<div class="${r.error ? "t-err" : ""}">${esc(r.out)}</div>` : ""}${tip ? `<div class="t-tip">[Tip: ${esc(tip)}]</div>` : ""}`;
    $("pm-out").innerHTML = out; $("pm-out").scrollTop = $("pm-out").scrollHeight; $("pm-in").value = "";
    if (!r.error && line.trim()) ran.push(line.trim().split(/\s+/)[0] + (line.includes(" -l") ? " -l" : ""));
    if (r.changed && world.files[r.changed].show) focus = r.changed;
    drawAnat(); drawFile(); drawMatrix(); drawTasks(); g.after(line, r, pre); g.draw();
  }
  dock($("pm-now"), $("pm-hintslot"), root.querySelector(".term-shell"));  // one hint area: the panel, or above the terminal on a phone
  $("pm-reset").addEventListener("click", onReset);
  out = `<div class="muted">You're root on ${esc(lab.host)} (on a real server you'd use sudo). Try ls -l, chmod, chown and id.</div>`;
  $("pm-out").innerHTML = out;
  // Like the other terminals: a click on the output puts the cursor on the command line (unless text is being selected).
  $("pm-out").addEventListener("click", () => { if (!String(getSelection())) $("pm-in").focus(); });
  changed();
  const saved = SAVE.load(lab.id);
  if (finished) SAVE.clear(lab.id);
  else SAVE.offer(root.querySelector(".term-grid"), lab.id, saved, { what: "change", onGo: list => {
    rec.replay(list, ([kind, ...rest]) => kind === "run" ? exec(rest[0]) : kind === "grid" ? grid(rest) : null);
    $("pm-in").focus({ preventScroll: true });
  } });
}
