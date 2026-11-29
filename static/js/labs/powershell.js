// A deterministic PowerShell simulator for beginner Windows labs.
// It does not launch PowerShell, access the learner's computer or query a real Windows host.
// The file system and system information are fictional and defined by each lab's content.
const clone = value => JSON.parse(JSON.stringify(value));
const normal = value => String(value ?? "").replace(/\\/g, "/").split("/").reduce((parts, bit) => {
  if (!bit || bit === ".") return parts;
  if (bit === "..") parts.pop(); else parts.push(bit);
  return parts;
}, []);
const clean = value => normal(value).join("/");
const winPath = value => clean(value).replace(/\//g, "\\");
function tokens(line) { return String(line).trim().match(/"[^"]*"|'[^']*'|\S+/g)?.map(value => value.replace(/^["']|["']$/g, "")) || []; }
const key = value => String(value).toLowerCase();
export function readPowerShellPrompt(cwd) { return [["PS", "PowerShell"], [winPath(cwd), "current location"], [">", "ready"]]; }
export function createPowerShell(lab) {
  const state = { cwd: clean(lab.home), fs: {}, history: [], events: [] };
  for (const [path, value] of Object.entries(clone(lab.fs || {}))) state.fs[clean(path)] = value;
  const resolve = value => { const raw = String(value || state.cwd).replace(/\\/g, "/"); return clean(/^[A-Za-z]:\//.test(raw) ? raw : state.cwd + "/" + raw); };
  const node = path => state.fs[clean(path)];
  const parent = path => clean(path).slice(0, clean(path).lastIndexOf("/"));
  const base = path => clean(path).split("/").pop();
  const children = path => Object.keys(state.fs).filter(item => parent(item) === clean(path)).sort();
  const record = (cmd, extra = {}) => state.events.push({ cmd, ...extra });
  const error = message => ({ out: message, error: true });
  function run(line) {
    const raw = String(line).trim(); if (!raw) return { out: "" };
    state.history.push(raw);
    const processFilter = raw.match(/^Get-Process\s*\|\s*Where-Object\s*\{\s*\$_.CPU\s+-gt\s+(\d+(?:\.\d+)?)\s*\}$/i);
    if (processFilter) {
      const limit = Number(processFilter[1]);
      record("Get-Process"); record("Where-Object", { property: "CPU", operator: ">", value: limit });
      const rows = [{ name: "explorer", id: 1040, cpu: 14.2 }, { name: "msedge", id: 2216, cpu: 2.1 }, { name: "notepad", id: 3180, cpu: 0.4 }].filter(row => row.cpu > limit);
      return { out: rows.map(row => "ProcessName : " + row.name + "\nId          : " + row.id + "\nCPU         : " + row.cpu).join("\n\n") || "(no matching processes)" };
    }
    const parts = tokens(raw), cmd = key(parts.shift() || ""), args = parts;
    if (cmd === "help") { record("help"); return { out: "Get-Location · Get-ChildItem · Get-Content · New-Item · Remove-Item · Set-Location · Copy-Item · Rename-Item · Select-String · Get-NetIPConfiguration · Get-Process · Get-Service · Get-ComputerInfo · Get-LocalUser · Get-WinEvent · Get-MpComputerStatus · Get-NetFirewallProfile" }; }
    if (cmd === "clear-host" || cmd === "cls") { record("Clear-Host"); return { out: "", clear: true }; }
    if (cmd === "get-location" || cmd === "pwd") { record("Get-Location"); return { out: "\nPath\n----\n" + winPath(state.cwd) }; }
    if (cmd === "get-childitem" || cmd === "gci" || cmd === "dir" || cmd === "ls") {
      const pathArg = args.find(value => !value.startsWith("-")), path = resolve(pathArg || state.cwd), item = node(path);
      if (!item) return error("Get-ChildItem: Cannot find path because it does not exist.");
      record("Get-ChildItem", { path }); if (item.type === "file") return { out: base(path) };
      return { out: children(path).map(child => base(child)).join("\n") || "(empty)" };
    }
    if (cmd === "get-content" || cmd === "gc" || cmd === "cat" || cmd === "type") {
      const pathArg = args.find(value => !value.startsWith("-")); if (!pathArg) return error("Get-Content: supply a path with -Path.");
      const path = resolve(pathArg), item = node(path); if (!item || item.type !== "file") return error("Get-Content: Cannot find the file specified.");
      record("Get-Content", { path }); return { out: item.content || "" };
    }
    if (cmd === "set-location" || cmd === "sl" || cmd === "cd") {
      const target = args.find(value => !value.startsWith("-")); if (!target) return { out: winPath(state.cwd) };
      const path = resolve(target); if (!node(path) || node(path).type !== "dir") return error("Set-Location: Cannot find path because it does not exist.");
      state.cwd = path; record("Set-Location", { path }); return { out: "" };
    }
    if (cmd === "new-item" || cmd === "ni") {
      const typeAt = args.findIndex(value => key(value) === "-itemtype"), nameAt = args.findIndex(value => key(value) === "-name"), pathAt = args.findIndex(value => key(value) === "-path");
      const type = typeAt >= 0 ? args[typeAt + 1] : "File", name = nameAt >= 0 ? args[nameAt + 1] : pathAt >= 0 ? args[pathAt + 1] : "";
      if (!name) return error("New-Item: specify a name with -Name or a path with -Path.");
      const path = resolve(name); if (node(path)) return error("New-Item: An item with the specified name already exists.");
      if (!node(parent(path)) || node(parent(path)).type !== "dir") return error("New-Item: The parent path does not exist.");
      state.fs[path] = { type: key(type) === "directory" || key(type) === "dir" ? "dir" : "file", content: "" }; record("New-Item", { path, itemType: type });
      return { out: "\n    Directory: " + winPath(parent(path)) + "\n\nMode                 Name\n----                 ----\n" + (state.fs[path].type === "dir" ? "d-----" : "-a----") + "                " + base(path) };
    }
    if (cmd === "remove-item" || cmd === "ri" || cmd === "rm" || cmd === "del") {
      const target = args.find(value => !value.startsWith("-")); if (!target) return error("Remove-Item: specify a path.");
      const path = resolve(target); if (!node(path)) return error("Remove-Item: Cannot find path.");
      if (node(path).type === "dir" && children(path).length) return error("Remove-Item: Directory is not empty.");
      delete state.fs[path]; record("Remove-Item", { path }); return { out: "" };
    }
    if (cmd === "copy-item" || cmd === "copy" || cmd === "cp") {
      const pathAt = args.findIndex(value => key(value) === "-path"), destAt = args.findIndex(value => key(value) === "-destination");
      const source = pathAt >= 0 ? args[pathAt + 1] : args[0], destination = destAt >= 0 ? args[destAt + 1] : args[1];
      if (!source || !destination) return error("Copy-Item: use -Path and -Destination.");
      const from = resolve(source), item = node(from); if (!item || item.type !== "file") return error("Copy-Item: Cannot find the source file.");
      let to = resolve(destination); if (node(to)?.type === "dir") to = clean(to + "/" + base(from));
      if (node(to)) return error("Copy-Item: Destination already exists.");
      state.fs[to] = clone(item); record("Copy-Item", { path: to, from }); return { out: "" };
    }
    if (cmd === "rename-item" || cmd === "ren") {
      const pathAt = args.findIndex(value => key(value) === "-path"), nameAt = args.findIndex(value => key(value) === "-newname");
      const fromArg = pathAt >= 0 ? args[pathAt + 1] : args[0], newName = nameAt >= 0 ? args[nameAt + 1] : args[1];
      if (!fromArg || !newName) return error("Rename-Item: use -Path and -NewName.");
      const from = resolve(fromArg), item = node(from); if (!item || item.type !== "file") return error("Rename-Item: Cannot find the file.");
      const to = clean(parent(from) + "/" + newName); if (node(to)) return error("Rename-Item: An item with the new name already exists.");
      state.fs[to] = item; delete state.fs[from]; record("Rename-Item", { from, to }); return { out: "" };
    }
    if (cmd === "select-string" || cmd === "sls") {
      const pathAt = args.findIndex(value => key(value) === "-path"), patternAt = args.findIndex(value => key(value) === "-pattern");
      const pathArg = pathAt >= 0 ? args[pathAt + 1] : args[0], pattern = patternAt >= 0 ? args[patternAt + 1] : args[1];
      if (!pathArg || !pattern) return error("Select-String: use -Path and -Pattern.");
      const path = resolve(pathArg), item = node(path); if (!item || item.type !== "file") return error("Select-String: Cannot find the file.");
      const matches = (item.content || "").split("\n").filter(value => value.toLowerCase().includes(pattern.toLowerCase()));
      record("Select-String", { path, pattern }); return { out: matches.map(value => path + ":" + value).join("\n") || "(no matches)" };
    }
    if (cmd === "get-netipconfiguration") { record("Get-NetIPConfiguration"); return { out: lab.ipconfig || "InterfaceAlias : Ethernet\nIPv4Address    : 192.168.1.50\nIPv4DefaultGateway : 192.168.1.1" }; }
    if (cmd === "get-process") { record("Get-Process"); return { out: " NPM(K)    PM(M)      WS(M)     CPU(s)      Id  ProcessName\n ------    -----      -----     ------      --  -----------\n     12      4.2       18.1       14.2    1040  explorer\n     18     12.4       36.8        2.1    2216  msedge\n      8      2.3        9.7        0.4    3180  notepad" }; }
    if (cmd === "get-service") { record("Get-Service"); return { out: "Status   Name               DisplayName\n------   ----               -----------\nRunning  EventLog           Windows Event Log\nRunning  WinDefend          Microsoft Defender Antivirus Service\nStopped  Spooler            Print Spooler" }; }
    if (cmd === "get-computerinfo") { record("Get-ComputerInfo"); return { out: "CsName: PC-04\nWindowsProductName: Windows 11 Pro\nOsArchitecture: 64-bit" }; }
    if (cmd === "get-localuser") {
      record("Get-LocalUser");
      return { out: "Name          Enabled Description\n----          ------- -----------\nAdministrator True    Built-in account for administering the computer\nanalyst       True    Local IT support account\nGuest         False   Built-in guest account" };
    }
    if (cmd === "get-winevent") {
      record("Get-WinEvent");
      return { out: "TimeCreated          Id LevelDisplayName ProviderName       Message\n-----------          -- ---------------- ------------       -------\n24/11/2026 08:42    7036 Information    Service Control  Windows Update service entered the running state.\n24/11/2026 08:39    6005 Information    EventLog          The Event Log service was started.\n24/11/2026 08:31    1001 Information    Windows Error Rep Windows Error Reporting completed.\n24/11/2026 08:12    7036 Information    Service Control  Print Spooler entered the stopped state.\n24/11/2026 07:58    6006 Information    EventLog          The Event Log service was stopped." };
    }
    if (cmd === "get-mpcomputerstatus") {
      record("Get-MpComputerStatus");
      return { out: "AMServiceEnabled           : True\nAntivirusEnabled            : True\nAntispywareEnabled          : True\nRealTimeProtectionEnabled   : True\nQuickScanAge                : 1\nFullScanAge                 : 7" };
    }
    if (cmd === "get-netfirewallprofile") {
      record("Get-NetFirewallProfile");
      return { out: "Name    Enabled DefaultInboundAction DefaultOutboundAction\n----    ------- -------------------- ---------------------\nDomain  True    Block                Allow\nPrivate True    Block                Allow\nPublic  True    Block                Allow" };
    }
    if (cmd === "echo" || cmd === "write-output") { const value = args.join(" "); record("Write-Output", { text: value }); return { out: value }; }
    return error("The term '" + (parts[0] || cmd) + "' is not recognised as the name of a cmdlet, function, script file, or operable program.");
  }
  function isDone(check) {
    const events = state.events;
    if (check.ran) return check.ran.every(name => events.some(event => event.cmd.toLowerCase() === name.toLowerCase()));
    if (check.read) return events.some(event => event.cmd === "Get-Content" && event.path === clean(check.read));
    if (check.selectString) return events.some(event => event.cmd === "Select-String" && event.path === clean(check.selectString.path) && event.pattern === check.selectString.pattern);
    if (check.pipeline) return events.some(event => event.cmd === "Where-Object" && event.property === check.pipeline.property && event.operator === check.pipeline.operator && event.value === check.pipeline.value);
    if (check.cwd) return state.cwd === clean(check.cwd);
    if (check.exists) return !!node(check.exists);
    if (check.missing) return !node(check.missing);
    if (check.moved) return !!node(check.moved.to) && !node(check.moved.from);
    return false;
  }
  function complete(prefix) {
    const words = tokens(prefix), last = prefix.endsWith(" ") ? "" : (words.pop() || "");
    const path = resolve(last.includes("\\") || last.includes("/") ? last.replace(/[^\\/]*$/, "") : ".");
    const stem = last.includes("\\") || last.includes("/") ? last.slice(Math.max(last.lastIndexOf("\\"), last.lastIndexOf("/")) + 1) : last;
    const options = node(path) ? children(path).map(base).filter(name => name.toLowerCase().startsWith(stem.toLowerCase())) : [];
    if (options.length !== 1) return { line: prefix, options };
    const head = prefix.slice(0, prefix.length - last.length);
    return { line: head + last.slice(0, last.length - stem.length) + options[0], options: [] };
  }
  const flat = line => tokens(line).map((part, index) => index ? clean(part) : part.toLowerCase()).join(" ");
  const same = (left, right) => flat(left) === flat(right);
  function explain(line, result) {
    if (!result?.error) return null;
    const first = tokens(line)[0]?.toLowerCase();
    if (["ls","dir","cat","type","cd","cp","copy","rm","del"].includes(first)) return "That is a familiar alias. PowerShell also accepts the full cmdlet name, which describes the action and object.";
    if (first === "select-string") return "Use -Path for the file and -Pattern for the text to find.";
    return null;
  }
  return { state, run, isDone, complete, same, explain, prompt: () => "PS " + winPath(state.cwd) + ">" };
}
