// A deterministic PowerShell simulator for the beginner Windows labs (30 Nov: brought up to the lab depth standard).
// It imitates Windows PowerShell 5.1, the version built into Windows 11, with an en-GB date format. It never launches
// PowerShell, touches the learner's computer or queries a real Windows host: the files and system details are fictional
// and come from each lab's content. What it models, it models the way PowerShell does:
// - cmdlet names, aliases and parameter names ignore case; a parameter can be any unambiguous prefix (-Pat for -Pattern);
// - positional parameters bind as the real cmdlets bind them (Select-String's first is the pattern, not the file);
// - paths ignore case, as on Windows; errors use the real 5.1 layout (message, At line:1, CategoryInfo, error id);
// - Get-Process, Get-Service and Get-LocalUser return objects, so Where-Object can filter a property;
// - a real command it doesn't model says "[Simulator: ...]" instead of pretending it doesn't exist.
// explain() adds one plain [Tip: ...] for the usual slips (Linux and CMD habits, a space for the hyphen, > for -gt).
const clone = value => JSON.parse(JSON.stringify(value));
const normal = value => String(value ?? "").replace(/\\/g, "/").split("/").reduce((parts, bit) => {
  if (!bit || bit === ".") return parts;
  if (bit === "..") { if (parts.length > 1) parts.pop(); } else parts.push(bit);
  return parts;
}, []);
const clean = value => normal(value).join("/");
const winPath = value => { const p = clean(value).replace(/\//g, "\\"); return /^[A-Za-z]:$/.test(p) ? p + "\\" : p; };
const low = value => String(value ?? "").toLowerCase();
// Words as PowerShell splits them: quoted strings stay whole, { ... } stays one script block, | is its own word.
export function tokens(line) {
  const out = []; let i = 0; const s = String(line);
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "|") { out.push("|"); i++; continue; }
    if (c === "{") { let depth = 0, j = i; for (; j < s.length; j++) { if (s[j] === "{") depth++; if (s[j] === "}" && --depth === 0) break; } out.push(s.slice(i, j + 1)); i = j + 1; continue; }
    if (c === '"' || c === "'") { const j = s.indexOf(c, i + 1); const end = j < 0 ? s.length : j; out.push(s.slice(i + 1, end)); i = end + 1; continue; }
    let j = i; while (j < s.length && !/[\s|]/.test(s[j])) j++;
    out.push(s.slice(i, j)); i = j;
  }
  return out;
}
export function readPowerShellPrompt(cwd) { return [["PS", "PowerShell"], [winPath(cwd), "current location"], [">", "ready"]]; }

// The cmdlets this simulator models: canonical name, aliases, parameters (in positional order first), and switches.
const CMDLETS = {
  "Get-Location": { aliases: ["gl", "pwd"], params: [], switches: [] },
  "Get-ChildItem": { aliases: ["gci", "dir", "ls"], params: ["Path", "Filter"], switches: ["Name", "File", "Directory", "Recurse", "Force"] },
  "Get-Content": { aliases: ["gc", "cat", "type"], params: ["Path", "TotalCount", "Tail"], switches: [], alias: { Head: "TotalCount", First: "TotalCount", Last: "Tail" }, noPosition: ["TotalCount", "Tail"] },
  "Set-Location": { aliases: ["sl", "cd", "chdir"], params: ["Path"], switches: [] },
  "New-Item": { aliases: ["ni"], params: ["Path", "Name", "ItemType", "Value"], switches: ["Force"], noPosition: ["Name", "ItemType", "Value"] },
  "mkdir": { aliases: ["md"], params: ["Path"], switches: ["Force"] },
  "Remove-Item": { aliases: ["ri", "rm", "del", "erase", "rd", "rmdir"], params: ["Path"], switches: ["Recurse", "Force"] },
  "Copy-Item": { aliases: ["cpi", "copy", "cp"], params: ["Path", "Destination"], switches: ["Recurse", "Force"] },
  "Rename-Item": { aliases: ["rni", "ren"], params: ["Path", "NewName"], switches: ["Force"] },
  "Select-String": { aliases: ["sls"], params: ["Pattern", "Path"], switches: ["SimpleMatch", "CaseSensitive", "NotMatch"] },
  "Get-NetIPConfiguration": { aliases: ["gip"], params: [], switches: ["All", "Detailed"] },
  "Get-Process": { aliases: ["gps", "ps"], params: ["Name", "Id"], switches: [], noPosition: ["Id"] },
  "Get-Service": { aliases: ["gsv"], params: ["Name"], switches: [] },
  "Get-ComputerInfo": { aliases: [], params: [], switches: [] },
  "Get-LocalUser": { aliases: [], params: ["Name"], switches: [] },
  "Get-WinEvent": { aliases: [], params: ["LogName", "MaxEvents"], switches: [], noPosition: ["MaxEvents"] },
  "Get-MpComputerStatus": { aliases: [], params: [], switches: [] },
  "Get-NetFirewallProfile": { aliases: [], params: ["Name"], switches: [], noPosition: ["Name"] },
  "Write-Output": { aliases: ["echo", "write"], params: ["InputObject"], switches: [], rest: true },
  "Clear-Host": { aliases: ["cls", "clear"], params: [], switches: [] },
  "Where-Object": { aliases: ["where", "?"], params: [], switches: [], rest: true },
  // Native Windows programs that also run in PowerShell.
  "hostname": { aliases: [], params: [], switches: [], native: true },
  "whoami": { aliases: [], params: [], switches: [], native: true },
  // The simulator's own command list.
  "help": { aliases: ["get-help", "man"], params: [], switches: [], rest: true },
};
const NAME = {};
for (const [name, def] of Object.entries(CMDLETS)) { NAME[low(name)] = name; for (const a of def.aliases) NAME[low(a)] = name; }
// Real commands people try that this lab doesn't model: said so plainly, never "not recognized".
const UNMODELLED = ["Get-Command", "Get-Member", "Get-History", "Get-Date", "Get-Item", "Get-ItemProperty", "Move-Item", "Set-Content", "Add-Content",
  "Out-File", "Select-Object", "Sort-Object", "Format-Table", "Format-List", "Measure-Object", "ForEach-Object", "Stop-Process", "Start-Process",
  "Start-Service", "Stop-Service", "Restart-Service", "Set-Service", "Test-Connection", "Test-NetConnection", "Resolve-DnsName", "Get-NetAdapter",
  "Get-NetIPAddress", "Get-NetTCPConnection", "Get-LocalGroup", "Get-LocalGroupMember", "New-LocalUser", "Disable-LocalUser", "Get-EventLog",
  "Get-ExecutionPolicy", "Set-ExecutionPolicy", "Get-HotFix", "Update-Help", "Restart-Computer", "Stop-Computer", "Set-NetFirewallProfile",
  "Start-MpScan", "Update-MpSignature", "Get-MpThreat", "Invoke-WebRequest", "Get-FileHash", "Compress-Archive", "Expand-Archive"];
const UNMODELLED_NATIVE = ["ipconfig", "ping", "tracert", "nslookup", "netstat", "systeminfo", "tasklist", "net", "netsh", "sfc", "chkdsk", "gpupdate", "notepad", "findstr"];
const UNMOD = new Map([...UNMODELLED, ...UNMODELLED_NATIVE].map(n => [low(n), n]));
for (const a of ["mv", "move", "mi"]) UNMOD.set(a, "Move-Item");  // real aliases of a cmdlet this lab doesn't model

// The fixed objects the system cmdlets return (fictional PC-04).
const PROCESSES = [
  { Handles: 2780, NPM: 104, PM: 62436, WS: 121880, CPU: 14.2, Id: 1040, SI: 1, ProcessName: "explorer" },
  { Handles: 1564, NPM: 61, PM: 88412, WS: 152304, CPU: 2.1, Id: 2216, SI: 1, ProcessName: "msedge" },
  { Handles: 243, NPM: 14, PM: 2952, WS: 15808, CPU: 0.41, Id: 3180, SI: 1, ProcessName: "notepad" },
  { Handles: 1032, NPM: 33, PM: 7356, WS: 22432, CPU: null, Id: 812, SI: 0, ProcessName: "svchost" },
];
const SERVICES = [
  { Status: "Running", Name: "EventLog", DisplayName: "Windows Event Log" },
  { Status: "Stopped", Name: "Spooler", DisplayName: "Print Spooler" },
  { Status: "Running", Name: "WinDefend", DisplayName: "Microsoft Defender Antivirus Service" },
  { Status: "Running", Name: "wuauserv", DisplayName: "Windows Update" },
];
const USERS = [
  { Name: "Administrator", Enabled: false, Description: "Built-in account for administering the computer/domain" },
  { Name: "analyst", Enabled: true, Description: "Local IT support account" },
  { Name: "Guest", Enabled: false, Description: "Built-in account for guest access to the computer/domain" },
];
// System log, newest first: a restart at 08:29, then the print spooler stopped and Windows Update started.
const EVENTS = [
  { TimeCreated: "24/11/2026 08:42:10", Id: 7036, Level: "Information", Provider: "Service Control Manager", Message: "The Windows Update service entered the running state." },
  { TimeCreated: "24/11/2026 08:39:55", Id: 7036, Level: "Information", Provider: "Service Control Manager", Message: "The Print Spooler service entered the stopped state." },
  { TimeCreated: "24/11/2026 08:30:12", Id: 6013, Level: "Information", Provider: "EventLog", Message: "The system uptime is 41 seconds." },
  { TimeCreated: "24/11/2026 08:30:05", Id: 6005, Level: "Information", Provider: "EventLog", Message: "The Event log service was started." },
  { TimeCreated: "24/11/2026 08:29:40", Id: 6006, Level: "Information", Provider: "EventLog", Message: "The Event log service was stopped." },
];
const STAMP = "24/11/2026     08:30";

const padL = (v, n) => String(v).padStart(n), padR = (v, n) => String(v).padEnd(n);
const list = rows => { const w = Math.max(...rows.map(r => r[0].length)); return rows.map(([k, v]) => padR(k, w) + " : " + v).join("\n"); };
const procTable = rows => [" Handles  NPM(K)    PM(K)      WS(K)     CPU(s)     Id  SI ProcessName", " -------  ------    -----      -----     ------     --  -- -----------",
  ...rows.map(p => padL(p.Handles, 8) + padL(p.NPM, 8) + padL(p.PM, 9) + padL(p.WS, 11) + padL(p.CPU == null ? "" : p.CPU.toFixed(2), 11) + padL(p.Id, 7) + padL(p.SI, 4) + " " + p.ProcessName)].join("\n");
const svcTable = rows => ["Status   Name               DisplayName", "------   ----               -----------", ...rows.map(s => padR(s.Status, 9) + padR(s.Name, 19) + s.DisplayName)].join("\n");
const userTable = rows => ["Name          Enabled Description", "----          ------- -----------", ...rows.map(u => padR(u.Name, 14) + padR(u.Enabled ? "True" : "False", 8) + u.Description)].join("\n");
const FORMAT = { process: procTable, service: svcTable, user: userTable };

export function createPowerShell(lab) {
  const state = { cwd: clean(lab.home), fs: {}, history: [], events: [] };
  for (const [path, value] of Object.entries(clone(lab.fs || {}))) state.fs[clean(path)] = value;
  // Windows paths ignore case: find the stored spelling.
  const real = path => { const p = clean(path); if (state.fs[p]) return p; const k = Object.keys(state.fs).find(x => low(x) === low(p)); return k || p; };
  const resolve = value => { const raw = String(value ?? "").replace(/\\/g, "/"); if (!raw || raw === "~") return raw === "~" ? clean(lab.home) : state.cwd; return real(/^[A-Za-z]:/.test(raw) ? raw : state.cwd + "/" + raw); };
  const node = path => state.fs[real(path)];
  const parent = path => { const p = clean(path); return p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : p; };
  const base = path => clean(path).split("/").pop();
  const children = path => Object.keys(state.fs).filter(item => item !== clean(path) && low(parent(item)) === low(clean(path))).sort((a, b) => (node(a).type === "dir" ? 0 : 1) - (node(b).type === "dir" ? 0 : 1) || low(a).localeCompare(low(b)));
  const record = (cmd, extra = {}) => state.events.push({ cmd, ...extra });
  const size = item => new TextEncoder().encode((item.content || "").replace(/\r?\n/g, "\r\n")).length;  // Windows files end lines with CR LF

  // The real 5.1 error layout. at: the text under the tildes (defaults to the whole line).
  const fail = (line, who, msg, cat, target, exc, id, at, shown = who) => {
    const start = at ? Math.max(0, line.indexOf(at)) : 0, len = at ? at.length : line.length;
    return { error: true, out: `${shown ? shown + " : " : ""}${msg}\nAt line:1 char:${start + 1}\n+ ${line}\n+ ${" ".repeat(start)}${"~".repeat(Math.max(1, len))}\n    + CategoryInfo          : ${cat}: (${target}) [${who}], ${exc}\n    + FullyQualifiedErrorId : ${id}` };
  };
  const cmdId = who => who.replace("-", "") + "Command";
  const notFound = (line, who, path) => fail(line, who, `Cannot find path '${winPath(path)}' because it does not exist.`, "ObjectNotFound", winPath(path) + ":String", "ItemNotFoundException", `PathNotFound,Microsoft.PowerShell.Commands.${cmdId(who)}`);
  const simNote = text => ({ out: `[Simulator: ${text}]`, sim: true, error: true });

  // Bind words to parameters the way PowerShell does: -Name value, -Switch, prefixes, then positional words in order.
  function bind(line, who, words) {
    const def = CMDLETS[who], all = [...def.params, ...def.switches, ...Object.keys(def.alias || {})], named = {}, loose = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (/^-[A-Za-z]/.test(w) && !def.rest) {
        const given = w.slice(1).replace(/:$/, ""), exact = all.find(p => low(p) === low(given)), hits = exact ? [exact] : all.filter(p => low(p).startsWith(low(given)));
        if (!hits.length) return { err: fail(line, who, `A parameter cannot be found that matches parameter name '${given}'.`, "InvalidArgument", ":", "ParameterBindingException", `NamedParameterNotFound,Microsoft.PowerShell.Commands.${cmdId(who)}`, w) };
        if (hits.length > 1) return { err: fail(line, who, `Parameter cannot be processed because the parameter name '${given}' is ambiguous. Possible matches include: ${hits.map(h => "-" + h).join(" ")}.`, "InvalidArgument", ":", "ParameterBindingException", `AmbiguousParameter,Microsoft.PowerShell.Commands.${cmdId(who)}`, w) };
        const p = def.alias?.[hits[0]] || hits[0];
        if (def.switches.includes(p)) { named[p] = true; continue; }
        if (i + 1 >= words.length) return { err: fail(line, who, `Missing an argument for parameter '${p}'. Specify a parameter of type 'System.String' and try again.`, "InvalidArgument", ":", "ParameterBindingException", `MissingArgument,Microsoft.PowerShell.Commands.${cmdId(who)}`, w) };
        named[p] = words[++i];
      } else loose.push(w);
    }
    if (def.rest) return { named: { ...named, rest: loose.join(" ") } };
    const open = def.params.filter(p => !(p in named) && !(def.noPosition || []).includes(p));
    for (const w of loose) {
      const p = open.shift();
      if (!p) return { err: fail(line, who, `A positional parameter cannot be found that accepts argument '${w}'.`, "InvalidArgument", ":", "ParameterBindingException", `PositionalParameterNotFound,Microsoft.PowerShell.Commands.${cmdId(who)}`, w) };
      named[p] = w;
    }
    return { named };
  }
  // A mandatory parameter left out: real PowerShell stops and asks for it.
  const asks = (who, p) => simNote(`real PowerShell now stops and asks: "cmdlet ${who} at command pipeline position 1 / Supply values for the following parameters: ${p}". Run it again with -${p} and a value`);

  // Where-Object: { $_.Prop -op value }, the short form Prop -op value, and the > slip (a redirect, not a comparison).
  function whereFilter(line, words, rows) {
    const block = words[0]?.startsWith("{") ? words[0].slice(1, -1).trim() : words.join(" ");
    if (/^\$_\.\w+\s*>\s*\S+$/.test(block)) {  // > inside the block writes each value to a file and keeps nothing
      const [, prop, file] = block.match(/^\$_\.(\w+)\s*>\s*(\S+)$/);
      const path = resolve(file); state.fs[path] = { type: "file", content: rows.map(r => r[prop] ?? "").pop() + "\n" }; record("Redirect", { path });
      return { rows: [], wrote: path };
    }
    const m = block.match(/^(?:\$_\.)?(\w+)\s+-(eq|ne|gt|ge|lt|le|like)\s+(.+)$/i);
    if (!m) return { err: simNote("this lab's Where-Object understands one comparison, such as {$_.CPU -gt 10} or Status -eq 'Running'") };
    const [, prop, op, rawVal] = m, val = rawVal.trim().replace(/^["']|["']$/g, "");
    const want = /^\$true$/i.test(val) ? true : /^\$false$/i.test(val) ? false : val !== "" && !isNaN(Number(val)) ? Number(val) : val;
    const key = rows[0] && Object.keys(rows[0]).find(k => low(k) === low(prop));
    if (rows.length && !key) return { rows: [], prop, op: low(op), want };  // no such property: PowerShell keeps nothing, silently
    const test = v => { if (v == null) return op === "ne"; const a = typeof want === "number" ? Number(v) : typeof v === "string" ? low(v) : v, b = typeof want === "string" ? low(want) : want;
      return ({ eq: a === b, ne: a !== b, gt: a > b, ge: a >= b, lt: a < b, le: a <= b, like: new RegExp("^" + String(b).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i").test(String(v)) })[low(op)]; };
    return { rows: rows.filter(r => test(r[key])), prop: key || prop, op: low(op), want };
  }

  function one(line, words, input) {
    const typed = words[0], who = NAME[low(typed)];
    if (!who) {
      if (UNMOD.has(low(typed))) { const real = UNMOD.get(low(typed)), alias = low(real) !== low(typed) ? `${typed} is PowerShell's alias for ${real}, a real cmdlet` : UNMODELLED_NATIVE.includes(real) ? `${real} is a real Windows program that also runs in PowerShell` : `${real} is a real PowerShell cmdlet`; return simNote(`${alias}, but this lab doesn't model it. Type help to see what it does model`); }
      return fail(line, "", `The term '${typed}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, "ObjectNotFound", typed + ":String", "CommandNotFoundException", "CommandNotFoundException", typed, typed);
    }
    const b = bind(line, who, words.slice(1)); if (b.err) return b.err;
    const a = b.named;
    switch (who) {
      case "help": record("help"); return { out: "[Simulator: this lab models these commands]\n" + Object.keys(CMDLETS).filter(n => n !== "help").join(" · ") + "\nAliases work too (dir, ls, cat, type, cd, cp, ren, gps, sls...), and so do parameter prefixes (-Pat for -Pattern)." };
      case "Clear-Host": record("Clear-Host"); return { out: "", clear: true };
      case "hostname": record("hostname"); return { out: lab.host || "PC-04" };
      case "whoami": record("whoami"); return { out: low(lab.host || "PC-04") + "\\" + (lab.user || "analyst") };
      case "Write-Output": record("Write-Output", { text: a.rest }); return { out: a.rest };
      case "Get-Location": record("Get-Location"); return { out: "\nPath\n----\n" + winPath(state.cwd) + "\n" };
      case "Set-Location": {
        if (!a.Path) { record("Set-Location", { path: state.cwd }); return { out: "" }; }
        const path = resolve(a.Path); if (!node(path)) return notFound(line, who, path);
        if (node(path).type !== "dir") return fail(line, who, `Cannot find path '${winPath(path)}' because it does not exist.`, "ObjectNotFound", winPath(path) + ":String", "ItemNotFoundException", `PathNotFound,Microsoft.PowerShell.Commands.SetLocationCommand`);
        state.cwd = real(path); record("Set-Location", { path: state.cwd }); return { out: "" };
      }
      case "Get-ChildItem": {
        const path = resolve(a.Path), item = node(path); if (!item) return notFound(line, who, path);
        const dirs = item.type === "file" ? [parent(path)] : a.Recurse ? [real(path), ...Object.keys(state.fs).filter(k => node(k).type === "dir" && low(k).startsWith(low(real(path)) + "/")).sort()] : [real(path)];
        const pick = d => (item.type === "file" ? [real(path)] : children(d)).filter(c => (!a.File || node(c).type === "file") && (!a.Directory || node(c).type === "dir") && (!a.Filter || new RegExp("^" + a.Filter.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i").test(base(c))));
        record("Get-ChildItem", { path: real(path) });
        if (a.Name) return { out: dirs.flatMap(d => pick(d).map(c => a.Recurse ? clean(c).slice(real(path).length + 1).replace(/\//g, "\\") : base(c))).join("\n") };
        const out = dirs.map(d => { const items = pick(d); if (!items.length) return ""; return `\n    Directory: ${winPath(d)}\n\n\nMode                LastWriteTime         Length Name\n----                -------------         ------ ----\n` + items.map(c => { const n = node(c); return (n.type === "dir" ? "d-----" : "-a----") + "       " + STAMP + " " + padL(n.type === "dir" ? "" : size(n), 14) + " " + base(c); }).join("\n"); }).filter(Boolean).join("\n");
        return { out: out ? out + "\n" : "" };
      }
      case "Get-Content": {
        if (!a.Path) return asks(who, "Path[0]");
        const path = resolve(a.Path), item = node(path); if (!item) return notFound(line, who, path);
        if (item.type === "dir") return fail(line, who, `Access to the path '${winPath(path)}' is denied.`, "PermissionDenied", winPath(path) + ":String", "UnauthorizedAccessException", "GetContentReaderUnauthorizedAccessError,Microsoft.PowerShell.Commands.GetContentCommand");
        let rows = (item.content || "").replace(/\n$/, "").split("\n");
        if (a.TotalCount) rows = rows.slice(0, Number(a.TotalCount)); if (a.Tail) rows = rows.slice(-Number(a.Tail));
        record("Get-Content", { path: real(path) }); return { out: rows.join("\n") };
      }
      case "New-Item": {
        if (!a.Path && !a.Name) return asks(who, "Path[0]");
        const path = resolve(a.Name ? (a.Path ? a.Path + "/" + a.Name : a.Name) : a.Path), type = low(a.ItemType || "File");
        if (!["file", "directory"].includes(type)) return fail(line, who, `The type is not a known type for the file system. Only "file" and "directory" can be created.`, "InvalidArgument", ":", "ArgumentException", "NewItemTypeNotSupported,Microsoft.PowerShell.Commands.NewItemCommand", a.ItemType);
        if (node(path) && !a.Force) return fail(line, who, `An item with the specified name ${winPath(path)} already exists.`, "ResourceExists", winPath(path) + ":String", "IOException", `${type === "directory" ? "DirectoryExist" : "NewItemIOError"},Microsoft.PowerShell.Commands.NewItemCommand`);
        if (!node(parent(path)) || node(parent(path)).type !== "dir") return fail(line, who, `Could not find a part of the path '${winPath(path)}'.`, "WriteError", winPath(path) + ":String", "DirectoryNotFoundException", "NewItemIOError,Microsoft.PowerShell.Commands.NewItemCommand");
        state.fs[path] = { type: type === "directory" ? "dir" : "file", content: a.Value ? a.Value + "\n" : "" }; record("New-Item", { path, itemType: a.ItemType || "File" });
        const n = state.fs[path];
        return { out: `\n    Directory: ${winPath(parent(path))}\n\n\nMode                LastWriteTime         Length Name\n----                -------------         ------ ----\n${n.type === "dir" ? "d-----" : "-a----"}       ${STAMP} ${padL(n.type === "dir" ? "" : size(n), 14)} ${base(path)}\n` };
      }
      case "mkdir": {  // a built-in function: New-Item -ItemType Directory
        if (!a.Path) return asks("New-Item", "Path[0]");
        return one(line, ["New-Item", "-ItemType", "Directory", "-Path", a.Path, ...(a.Force ? ["-Force"] : [])], input);
      }
      case "Remove-Item": {
        if (!a.Path) return asks(who, "Path[0]");
        const path = resolve(a.Path); if (!node(path)) return notFound(line, who, path);
        const kids = Object.keys(state.fs).filter(k => low(k).startsWith(low(real(path)) + "/"));
        if (node(path).type === "dir" && kids.length && !a.Recurse) return simNote(`real PowerShell now asks: "The item at ${winPath(path)} has children and the Recurse parameter was not specified. If you continue, all children will be removed with the item. Are you sure you want to continue?" Nothing was removed. Add -Recurse if you really mean the folder and everything in it`);
        for (const k of kids) delete state.fs[k];
        delete state.fs[real(path)]; record("Remove-Item", { path: real(path) }); return { out: "" };
      }
      case "Copy-Item": {
        if (!a.Path) return asks(who, "Path[0]");
        const from = resolve(a.Path), item = node(from); if (!item) return notFound(line, who, from);
        if (item.type === "dir" && !a.Recurse) return simNote("copying a folder without -Recurse copies only the empty folder in real PowerShell. This lab copies files; add -Recurse if you meant the folder and its contents");
        let to = a.Destination ? resolve(a.Destination) : state.cwd; if (node(to)?.type === "dir") to = clean(real(to) + "/" + base(from));
        if (!node(parent(to)) || node(parent(to)).type !== "dir") return fail(line, who, `Could not find a part of the path '${winPath(to)}'.`, "WriteError", winPath(to) + ":String", "DirectoryNotFoundException", "CopyItemIOError,Microsoft.PowerShell.Commands.CopyItemCommand");
        if (low(to) === low(real(from))) return fail(line, who, `Cannot overwrite the item ${winPath(from)} with itself.`, "WriteError", winPath(from) + ":String", "IOException", "CopyError,Microsoft.PowerShell.Commands.CopyItemCommand");
        state.fs[real(to)] = clone(item); record("Copy-Item", { path: real(to), from: real(from) }); return { out: "" };  // an existing file is overwritten, as in real PowerShell
      }
      case "Rename-Item": {
        if (!a.Path) return asks(who, "Path");
        if (!a.NewName) return asks(who, "NewName");
        const from = resolve(a.Path), item = node(from); if (!item) return fail(line, who, `Cannot rename because item at '${winPath(from)}' does not exist.`, "InvalidOperation", ":", "PSInvalidOperationException", "InvalidOperation,Microsoft.PowerShell.Commands.RenameItemCommand");
        if (/[\\/]/.test(a.NewName)) return fail(line, who, "Cannot rename the specified target, because it represents a path or device name.", "InvalidArgument", ":", "PSArgumentException", "Argument,Microsoft.PowerShell.Commands.RenameItemCommand", a.NewName);
        const to = clean(parent(real(from)) + "/" + a.NewName);
        if (node(to) && low(to) !== low(real(from))) return fail(line, who, "Cannot create a file when that file already exists.", "WriteError", winPath(from) + ":String", "IOException", "RenameItemIOError,Microsoft.PowerShell.Commands.RenameItemCommand");
        const f = real(from); for (const k of Object.keys(state.fs).filter(k => low(k).startsWith(low(f) + "/"))) { state.fs[to + k.slice(f.length)] = state.fs[k]; delete state.fs[k]; }
        delete state.fs[f]; state.fs[to] = item; record("Rename-Item", { from: f, to }); return { out: "" };
      }
      case "Select-String": {
        if (!a.Pattern) return asks(who, "Pattern[0]");
        if (!a.Path) return simNote("Select-String also needs the file to search: add -Path and the file name (in real PowerShell, with no file it waits for input from a pipe)");
        const path = resolve(a.Path), item = node(path); if (!item) return notFound(line, who, path);
        let re; try { re = new RegExp(a.SimpleMatch ? a.Pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : a.Pattern, a.CaseSensitive ? "" : "i"); } catch (e) { return fail(line, who, `The string ${a.Pattern} is not a valid regular expression.`, "InvalidArgument", ":", "ArgumentException", "InvalidRegex,Microsoft.PowerShell.Commands.SelectStringCommand", a.Pattern); }
        const shown = low(real(path)).startsWith(low(state.cwd) + "/") ? real(path).slice(state.cwd.length + 1).replace(/\//g, "\\") : winPath(path);
        const hits = (item.content || "").replace(/\n$/, "").split("\n").map((t, i) => [i + 1, t]).filter(([, t]) => re.test(t) !== !!a.NotMatch);
        record("Select-String", { path: real(path), pattern: a.Pattern });
        return { out: hits.length ? "\n" + hits.map(([n, t]) => `${shown}:${n}:${t}`).join("\n") + "\n" : "" };
      }
      case "Get-NetIPConfiguration": record("Get-NetIPConfiguration"); return { out: "\n" + (lab.netip || list([["InterfaceAlias", "Ethernet"], ["InterfaceIndex", "12"], ["InterfaceDescription", "Intel(R) Ethernet Connection (17) I219-LM"], ["NetProfile.Name", "Network"], ["IPv4Address", "192.168.1.50"], ["IPv6DefaultGateway", ""], ["IPv4DefaultGateway", "192.168.1.1"], ["DNSServer", "192.168.1.1"]]).replace(/ $/gm, "")) + "\n" };
      case "Get-Process": {
        let rows = PROCESSES.slice();
        if (a.Name) { rows = rows.filter(p => new RegExp("^" + a.Name.replace(/\*/g, ".*") + "$", "i").test(p.ProcessName)); if (!rows.length) return fail(line, who, `Cannot find a process with the name "${a.Name}". Verify the process name and call the cmdlet again.`, "ObjectNotFound", `${a.Name}:String`, "ProcessCommandException", "NoProcessFoundForGivenName,Microsoft.PowerShell.Commands.GetProcessCommand"); }
        if (a.Id) { rows = rows.filter(p => String(p.Id) === String(a.Id)); if (!rows.length) return fail(line, who, `Cannot find a process with the process identifier ${a.Id}.`, "ObjectNotFound", `${a.Id}:Int32`, "ProcessCommandException", "NoProcessFoundForGivenId,Microsoft.PowerShell.Commands.GetProcessCommand"); }
        record("Get-Process"); return { rows, type: "process" };
      }
      case "Get-Service": {
        let rows = SERVICES.slice();
        if (a.Name) { rows = rows.filter(s => new RegExp("^" + a.Name.replace(/\*/g, ".*") + "$", "i").test(s.Name)); if (!rows.length) return fail(line, who, `Cannot find any service with service name '${a.Name}'.`, "ObjectNotFound", `${a.Name}:String`, "ServiceCommandException", "NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand"); }
        record("Get-Service"); return { rows, type: "service" };
      }
      case "Get-LocalUser": {
        let rows = USERS.slice();
        if (a.Name) { rows = rows.filter(u => low(u.Name) === low(a.Name)); if (!rows.length) return fail(line, who, `User ${a.Name} was not found.`, "ObjectNotFound", `${a.Name}:String`, "UserNotFoundException", "UserNotFound,Microsoft.PowerShell.Commands.GetLocalUserCommand"); }
        record("Get-LocalUser"); return { rows, type: "user" };
      }
      case "Get-ComputerInfo": record("Get-ComputerInfo"); return { out: "\n" + list([["CsName", lab.host || "PC-04"], ["CsManufacturer", "Fictional Systems Ltd"], ["CsModel", "Desk 400"], ["CsTotalPhysicalMemory", "17045651456"], ["OsName", "Microsoft Windows 11 Pro"], ["OsVersion", "10.0.22631"], ["OsBuildNumber", "22631"], ["OsArchitecture", "64-bit"], ["OsLastBootUpTime", "24/11/2026 08:29:58"], ["TimeZone", "(UTC+00:00) Dublin, Edinburgh, Lisbon, London"]]) + "\n" };
      case "Get-WinEvent": {
        const log = a.LogName || "";
        if (!log) return simNote("with no -LogName, real Get-WinEvent reads every log on the computer, thousands of events. Try -LogName System -MaxEvents 5");
        if (low(log) === "security") return fail(line, who, "Attempted to perform an unauthorized operation.", "NotSpecified", ":", "UnauthorizedAccessException", "Attempted to perform an unauthorized operation.,Microsoft.PowerShell.Commands.GetWinEventCommand");
        if (low(log) !== "system") return simNote(`${log} is a real log, but this lab only models the System log`);
        const n = a.MaxEvents ? Number(a.MaxEvents) : EVENTS.length;
        if (!(n >= 1)) return fail(line, who, `Cannot validate argument on parameter 'MaxEvents'. The ${a.MaxEvents} argument is less than the minimum allowed range of 1.`, "InvalidData", ":", "ParameterBindingValidationException", "ParameterArgumentValidationError,Microsoft.PowerShell.Commands.GetWinEventCommand", a.MaxEvents);
        const rows = EVENTS.slice(0, n), groups = [];
        for (const e of rows) { if (!groups.length || groups.at(-1).p !== e.Provider) groups.push({ p: e.Provider, es: [] }); groups.at(-1).es.push(e); }
        record("Get-WinEvent", { log: "System", count: rows.length });
        return { out: groups.map(g => `\n   ProviderName: ${g.p}\n\nTimeCreated                      Id LevelDisplayName Message\n-----------                      -- ---------------- -------\n` + g.es.map(e => padR(e.TimeCreated, 25) + padL(e.Id, 9) + " " + padR(e.Level, 16) + " " + e.Message).join("\n")).join("\n") + (rows.length === EVENTS.length && !a.MaxEvents ? "\n\n[Simulator: a real System log holds thousands of events. This lab keeps the latest five]" : "") + "\n" };
      }
      case "Get-MpComputerStatus": record("Get-MpComputerStatus"); return { out: "\n" + list([["AMEngineVersion", "1.1.24090.11"], ["AMServiceEnabled", "True"], ["AntispywareEnabled", "True"], ["AntispywareSignatureAge", "0"], ["AntivirusEnabled", "True"], ["AntivirusSignatureAge", "0"], ["BehaviorMonitorEnabled", "True"], ["FullScanAge", "7"], ["IoavProtectionEnabled", "True"], ["IsTamperProtected", "True"], ["NISEnabled", "True"], ["OnAccessProtectionEnabled", "True"], ["QuickScanAge", "1"], ["RealTimeProtectionEnabled", "True"]]) + "\n\n[Simulator: the real list is longer; this keeps the protection and scan lines]\n" };
      case "Get-NetFirewallProfile": {
        const names = ["Domain", "Private", "Public"].filter(n => !a.Name || low(n) === low(a.Name));
        if (!names.length) return fail(line, who, `No MSFT_NetFirewallProfile objects found with property 'Name' equal to '${a.Name}'.  Verify the value of the property and retry.`, "ObjectNotFound", `${a.Name}:String`, "CimJobException", "CmdletizationQuery_NotFound_Name,Get-NetFirewallProfile");
        record("Get-NetFirewallProfile");
        return { out: names.map(n => "\n" + list([["Name", n], ["Enabled", "True"], ["DefaultInboundAction", "NotConfigured"], ["DefaultOutboundAction", "NotConfigured"], ["AllowInboundRules", "NotConfigured"], ["NotifyOnListen", "True"], ["LogFileName", "%systemroot%\\system32\\LogFiles\\Firewall\\pfirewall.log"], ["LogBlocked", "False"]])).join("\n") + "\n\n[Simulator: the real list for each profile is longer]\n" };
      }
      case "Where-Object": {
        if (!input) return simNote("Where-Object filters what comes in from a pipe, for example Get-Process | Where-Object {$_.CPU -gt 10}");
        const w = whereFilter(line, words.slice(1), input.rows); if (w.err) return w.err;
        record("Where-Object", { property: w.prop, operator: ({ gt: ">", ge: ">=", lt: "<", le: "<=", eq: "==", ne: "!=", like: "like" })[w.op], value: w.want, wrote: w.wrote });
        return { rows: w.rows, type: input.type, wrote: w.wrote };
      }
    }
    return { out: "" };
  }

  function run(line) {
    const raw = String(line).trim(); if (!raw) return { out: "" };
    state.history.push(raw);
    const words = tokens(raw), stages = [];
    let cur = []; for (const w of words) { if (w === "|") { stages.push(cur); cur = []; } else cur.push(w); } stages.push(cur);
    if (stages.some(s => !s.length)) return fail(raw, "", "An empty pipe element is not allowed.", "ParserError", ":", "ParentContainsErrorRecordException", "EmptyPipeElement");
    let res = null;
    for (const [i, s] of stages.entries()) {
      const who = NAME[low(s[0])];
      if (i > 0 && who !== "Where-Object") {
        if (UNMOD.has(low(s[0]))) return simNote(`${UNMOD.get(low(s[0]))} is a real cmdlet, but this lab's pipelines only model Where-Object after Get-Process, Get-Service or Get-LocalUser`);
        if (!who) return one(raw, s, res);
        return simNote(`this lab's pipelines only model Where-Object after Get-Process, Get-Service or Get-LocalUser`);
      }
      if (i > 0 && !res?.rows) return simNote(`this lab's pipelines only model Where-Object after Get-Process, Get-Service or Get-LocalUser`);
      res = one(raw, s, res);
      if (res.error) return res;
    }
    if (res.rows) return { out: res.rows.length ? "\n" + FORMAT[res.type](res.rows) + "\n" : "", wrote: res.wrote };
    return res;
  }

  function isDone(check) {
    const events = state.events;
    if (check.ran) return check.ran.every(name => events.some(event => low(event.cmd) === low(name)));
    if (check.read) return events.some(event => event.cmd === "Get-Content" && low(event.path) === low(clean(check.read)));
    if (check.selectString) return events.some(event => event.cmd === "Select-String" && low(event.path) === low(clean(check.selectString.path)) && low(event.pattern) === low(check.selectString.pattern));
    if (check.pipeline) return events.some(event => event.cmd === "Where-Object" && low(event.property) === low(check.pipeline.property) && event.operator === check.pipeline.operator && event.value === check.pipeline.value);
    if (check.cwd) return low(state.cwd) === low(clean(check.cwd));
    if (check.exists) return !!node(check.exists);
    if (check.missing) return !node(check.missing);
    if (check.moved) return !!node(check.moved.to) && !node(check.moved.from) && low(real(check.moved.to)) === low(clean(check.moved.to));
    return false;
  }
  function complete(prefix) {
    const words = tokens(prefix), last = /\s$/.test(prefix) ? "" : (words.pop() || "");
    if (!words.length && last) {  // the command word: cmdlet names, as Tab does
      const opts = Object.keys(CMDLETS).filter(n => n !== "help" && low(n).startsWith(low(last)));
      return opts.length === 1 ? { line: opts[0] + " ", options: [] } : { line: prefix, options: opts };
    }
    const slash = Math.max(last.lastIndexOf("\\"), last.lastIndexOf("/")), dir = slash >= 0 ? last.slice(0, slash + 1) : "", stem = last.slice(slash + 1);
    const at = resolve(dir || ".");
    const options = node(at) ? children(at).map(base).filter(name => low(name).startsWith(low(stem))) : [];
    if (options.length !== 1) return { line: prefix, options };
    return { line: prefix.slice(0, prefix.length - last.length) + dir + options[0], options: [] };
  }
  // Two commands are the same when they bind to the same cmdlet, parameters and resolved paths (aliases, prefixes and
  // positional forms included), so typing any equivalent moves the walk on.
  function canon(line) {
    const stages = []; let cur = [];
    for (const w of tokens(line)) { if (w === "|") { stages.push(cur); cur = []; } else cur.push(w); } stages.push(cur);
    return stages.map(s => {
      const who = NAME[low(s[0])]; if (!who) return low(s.join(" "));
      if (who === "Where-Object") { const block = s[1]?.startsWith("{") ? s[1].slice(1, -1) : s.slice(1).join(" "); return "where " + low(block.replace(/\$_\./g, "").replace(/\s+/g, " ").trim()); }
      const b = bind(line, who, s.slice(1)); if (b.err) return low(s.join(" "));
      const n = b.named, pathy = ["Path", "Destination"];
      if (who === "mkdir") return "New-Item" + JSON.stringify([["ItemType", "directory"], ["Path", low(resolve(n.Path))]]);
      if (who === "New-Item" && n.Name) { n.Path = clean(resolve(n.Path ? n.Path + "/" + n.Name : n.Name)); delete n.Name; }
      for (const p of pathy) if (n[p] != null) n[p] = low(resolve(n[p]));
      if (who === "New-Item" && n.Path) n.Path = low(n.Path);
      return who + JSON.stringify(Object.keys(n).sort().map(k => [k, typeof n[k] === "string" && !pathy.includes(k) ? low(n[k]) : n[k]]));
    }).join(" | ");
  }
  const same = (left, right) => canon(left) === canon(right);

  // One plain [Tip: ...] for the usual slips. Real PowerShell errors say what failed; this says why, and what to type.
  function explain(line, result) {
    if (!result?.error && !result?.wrote) return null;
    if (result.wrote) return `> in PowerShell sends output to a file, so that wrote a file called ${base(result.wrote)} and kept nothing. Compare with -gt (greater than), -lt, -eq or -ne.`;
    const words = tokens(line), first = low(words[0]);
    const linux = { grep: "Select-String -Path <file> -Pattern <text>", touch: "New-Item -Name <file>", sudo: "a PowerShell window opened with Run as administrator", ifconfig: "Get-NetIPConfiguration", nano: "Get-Content to read it (this lab has no editor)", vim: "Get-Content to read it (this lab has no editor)", head: "Get-Content <file> -Head 5", tail: "Get-Content <file> -Tail 5" };
    if (linux[first]) return `${words[0]} is a Linux command, so PowerShell doesn't have it. Use ${linux[first]}.`;
    const native = { findstr: "Select-String", ipconfig: "Get-NetIPConfiguration", tasklist: "Get-Process", systeminfo: "Get-ComputerInfo" };
    if (native[first]) return `${words[0]} does work in real PowerShell, but it prints text. This lab teaches the cmdlet, ${native[first]}, which returns objects you can filter.`;
    if (["mv", "move", "mi"].includes(first)) return "To change a file's name where it is, use Rename-Item -Path <old> -NewName <new>.";
    if (words[1] && /^[A-Za-z]+$/.test(words[0]) && /^[A-Za-z]+$/.test(words[1]) && NAME[low(words[0] + "-" + words[1])]) return `Cmdlet names join the verb and the noun with a hyphen: ${NAME[low(words[0] + "-" + words[1])]}.`;
    if (/is not recognized/.test(result.out)) {
      const near = Object.keys(CMDLETS).filter(n => n !== "help").map(n => [n, dist(low(n), first)]).sort((x, y) => x[1] - y[1])[0];
      if (near && near[1] <= 3) return `Check the spelling: did you mean ${near[0]}? Cmdlet names are a verb, a hyphen and a singular noun (Get-Content, not Get-Contents).`;
      return "PowerShell doesn't know that command. Cmdlet names are a verb, a hyphen and a noun, such as Get-Content. Type help to see what this lab models.";
    }
    if (/matches parameter name '(\w+)'/.test(result.out)) {
      const p = result.out.match(/matches parameter name '(\w+)'/)[1];
      if (/^[a-z]{1,3}$/.test(p) && ["get-childitem", "gci", "dir", "ls"].includes(first)) return `-${p} is a Linux habit (ls -${p}). Get-ChildItem shows details already; add -Force to include hidden items.`;
      return `${NAME[first] || words[0]} has no -${p} parameter. Parameter names come after a single hyphen, such as -Path or -Pattern. Type the command with -? in real PowerShell to list them.`;
    }
    if (/is ambiguous/.test(result.out)) return "Two parameters start with those letters. Type a few more letters so only one matches.";
    if (/positional parameter cannot be found/.test(result.out)) return "There's a word PowerShell can't place. Name each value with its parameter (-Path, -Pattern...), and put quotes round text with spaces in it.";
    if (/Cannot find path|does not exist|Could not find a part/.test(result.out)) {
      const name = (result.out.match(/'([^']+)'/) || [])[1] || "", leaf = low(name.split("\\").pop());
      const elsewhere = Object.keys(state.fs).find(k => low(base(k)) === leaf && low(parent(k)) !== low(state.cwd));
      if (elsewhere) return `There's a ${base(elsewhere)} in ${winPath(parent(elsewhere))}, not here. Use its full path, or Set-Location to that folder first.`;
      return `Nothing called ${name.split("\\").pop()} is here. Get-ChildItem lists what is in this folder; Tab completes names you've started typing.`;
    }
    if (result.sim) return null;
    return null;
  }
  return { state, run, isDone, complete, same, explain, prompt: () => "PS " + winPath(state.cwd) + ">" };
}
// Letters to change to turn one word into another (for "did you mean").
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
