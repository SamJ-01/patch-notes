// "Parts that fit" (24 Dec): build one editing PC on a fixed board, press power, and see which part is wrong and how it
// shows. Sockets, memory, M.2 drives, power and the Windows 11 firmware check. Pure rules (run, judge) are tested in
// tests/parts.test.mjs; labkit.js bench() is the page.
import { bench, cleanCfg } from "./labkit.js";
import { room, monitor, hwSlab, text, cable, glow, shadow } from "./scenekit.js";

export const BOARD = { socket: "LGA1700", ram: "DDR5 DIMM", m2: "NVMe (PCIe) only" };
export const WATTS = { cpu: 180, card: 285, rest: 75 };   // the most each can draw
export const LOAD = WATTS.cpu + WATTS.card + WATTS.rest;
export const CHOICES = {
  cpu: { label: "Processor", options: {
    am5: { label: "AM5 processor", sub: "Fast, and on offer" },
    lga1700: { label: "LGA1700 processor", sub: "Up to 180 W" },
    lga1200: { label: "LGA1200 processor", sub: "Same maker, two years older" } } },
  ram: { label: "Memory", options: {
    ddr4: { label: "Two 16 GB DDR4 DIMMs", sub: "From the spares box" },
    sodimm: { label: "Two 16 GB DDR5 SODIMMs", sub: "From a laptop" },
    one: { label: "One 32 GB DDR5 DIMM", sub: "The same total" },
    pair: { label: "Two 16 GB DDR5 DIMMs", sub: "A matched pair" },
    rdimm: { label: "Two 16 GB DDR5 RDIMMs", sub: "Registered ECC, from a server" } } },
  slots: { label: "Memory slots", options: {
    aa: { label: "A1 and A2", sub: "Next to each other" },
    ab: { label: "A2 and B2", sub: "One in each channel" } } },
  drive: { label: "Drive", options: {
    hdd: { label: "3.5-inch hard drive", sub: "SATA, 7,200 rpm" },
    m2sata: { label: "M.2 SATA SSD", sub: "The size of a stick of gum" },
    nvme: { label: "M.2 NVMe SSD", sub: "The same size, PCIe 4.0" },
    sata: { label: "2.5-inch SATA SSD", sub: "Data cable and power cable" } } },
  psu: { label: "Power supply", options: {
    w450: { label: "450 W", sub: "Auto voltage" },
    w550: { label: "550 W", sub: "Auto voltage" },
    old: { label: "750 W, older", sub: "Red switch on the back: 115 V" },
    w750: { label: "750 W, modular", sub: "Auto voltage" } } },
  fw: { label: "Firmware settings", options: {
    legacy: { label: "Legacy BIOS mode", sub: "TPM on, no Secure Boot" },
    notpm: { label: "UEFI, Secure Boot on", sub: "TPM off" },
    full: { label: "UEFI, Secure Boot on", sub: "TPM 2.0 on" } } },
};
export const START = { cpu: "am5", ram: "ddr4", slots: "aa", drive: "hdd", psu: "w450", fw: "notpm" };
const SPEED = { nvme: "about 7,000 MB/s", sata: "about 550 MB/s", hdd: "about 200 MB/s" };
const PSU = { w450: 450, w550: 550, w750: 750, old: 750 };

export function run(raw) {
  const cfg = cleanCfg(CHOICES, START, raw), rows = [], add = (what, state, text) => rows.push({ what, state, text });
  const rest = names => names.forEach(n => add(n, "none", "The PC never got this far."));
  const cpu = cfg.cpu === "lga1700", fits = cfg.ram === "pair" || cfg.ram === "one";
  add("Processor", cpu ? "good" : "bad", cpu ? "It drops into the LGA1700 socket with no force, corner mark to corner mark."
    : cfg.cpu === "am5" ? "AM5 is another maker's socket. It won't sit down in this one, and pushing bends the contacts." : "Same maker, but the socket changed. The notches don't line up, so it won't sit down.");
  add("Memory", fits ? "good" : "bad", { ddr4: "DDR4's notch is in a different place, so it won't go into a DDR5 slot.", sodimm: "SODIMMs are laptop size, about half the length of this slot.", rdimm: "Registered memory is for servers. On DDR5 its notch is in a different place.",
    one: "It fits. Alone, it can only use one of the two channels.", pair: cfg.slots === "ab" ? "They fit, one in each channel." : "They fit, but both are in channel A." }[cfg.ram]);
  const base = { cfg, rows, on: false, booted: false, dual: false, nvme: false, export: null, win: false, bang: false };
  if (!cpu || !fits) { rest(["Power on", "Memory speed", "Start Windows", "Windows 11 check", "Export a film"]);
    return { ...base, said: { kind: "bad", title: "It doesn't go together.", text: "Never force a part. If it won't sit down easily, it's the wrong part or the wrong way round." } }; }
  if (cfg.psu === "old") { add("Power on", "bad", "A bang and a smell. UK sockets give 230 V, and the switch told the supply to expect 115 V."); rest(["Memory speed", "Start Windows", "Windows 11 check", "Export a film"]);
    return { ...base, bang: true, said: { kind: "bad", title: "The power supply is dead.", text: "Check the voltage switch before you plug in, every time there is one. Newer supplies sense it for themselves." } }; }
  add("Power on", "good", "Fans spin, and the memory check passes.");
  const dual = cfg.ram === "pair" && cfg.slots === "ab";
  add("Memory speed", dual ? "good" : "part", dual ? "Dual channel. The processor reads both sticks at once." : cfg.ram === "one" ? "Single channel. One stick means half the memory bandwidth." : "Single channel. Two sticks, but both are waiting in the same queue.");
  const unseen = cfg.drive === "m2sata", oldBoot = cfg.fw === "legacy" && cfg.drive === "nvme";
  if (unseen || oldBoot) { add("Start Windows", "bad", unseen ? "No bootable device. M.2 is only the shape: this drive speaks SATA, and this slot only speaks NVMe." : "No bootable device. Legacy BIOS mode can't start from an NVMe drive. UEFI can."); rest(["Windows 11 check", "Export a film"]);
    return { ...base, on: true, dual, said: { kind: "bad", title: "It runs, but finds nothing to start.", text: "The parts have power. The question is whether the board can talk to the drive." } }; }
  const nvme = cfg.drive === "nvme";
  add("Start Windows", nvme ? "good" : "part", `Windows starts. This drive reads ${SPEED[cfg.drive]}${nvme ? "." : cfg.drive === "hdd" ? ", and it's slower still with lots of small files." : ", as fast as SATA goes."}`);
  const win = cfg.fw === "full";
  add("Windows 11 check", win ? "good" : "bad", win ? "Secure Boot capable, TPM 2.0 found. This PC can run Windows 11." : cfg.fw === "legacy" ? "This PC must support Secure Boot. Legacy mode can't, so switch to UEFI." : "TPM 2.0 must be supported and enabled on this PC. The chip is there; it's switched off.");
  const w = PSU[cfg.psu], pc = Math.round(LOAD / w * 100), exp = w < LOAD ? "bad" : pc > 85 ? "part" : "good";
  add("Export a film", exp, exp === "bad" ? `It switches off part-way. The PC can ask for ${LOAD} W and the supply gives ${w} W.` : exp === "part" ? `It finishes, with the supply at ${pc}%. One short spike and it would switch off.` : `Steady all the way, with the supply at ${pc}%. Quiet, with room for spikes.`);
  const all = dual && nvme && win && exp === "good";
  return { ...base, on: true, booted: true, dual, nvme, win, export: exp, all, said: all ? { kind: "good", title: "That's the one.", text: "Everything fits, and nothing is holding anything else back." }
    : exp === "bad" ? { kind: "bad", title: "Fine until it works hard.", text: "A PC that only dies under load points at power or heat. Add up the watts." } : { kind: "part", title: "It works. Could it work better?", text: "Read the lines marked Works, but. Each one is speed or safety left on the bench." } };
}
export const judge = runs => { const any = f => runs.some(f); return { fit: any(r => r.on), chan: any(r => r.dual), quick: any(r => r.booted && r.nvme), power: any(r => r.export === "good"), win: any(r => r.win && r.booted), whole: any(r => r.all) }; };
const OK = { cpu: "lga1700", ram: "pair" };
export const PLAN = { fit: { ...OK, psu: "w450" }, chan: { ...OK, slots: "ab", psu: "w450" }, quick: { ...OK, drive: "nvme", fw: "notpm", psu: "w450" }, power: { ...OK, drive: "nvme", fw: "notpm", psu: "w750" }, win: { ...OK, drive: "nvme", psu: "w750", fw: "full" },
  whole: { ...OK, slots: "ab", drive: "nvme", psu: "w750", fw: "full" } };

export function picture(raw, r = null) {
  const c = cleanCfg(CHOICES, START, raw), bad = w => r?.rows.find(x => x.what === w)?.state === "bad";
  const lit = r?.on, stick = (x, cls) => `<rect class="pt-stick ${cls}" x="${x}" y="${c.ram === "sodimm" ? 92 : 70}" width="8" height="${c.ram === "sodimm" ? 40 : 84}" rx="1.5"/>`;
  const X = { A1: 190, A2: 206, B1: 222, B2: 238 }, used = c.ram === "one" ? ["A2"] : c.slots === "aa" ? ["A1", "A2"] : ["A2", "B2"], rc = bad("Memory") ? "bad" : r?.dual ? "good" : "";
  const bay = c.drive === "hdd" || c.drive === "sata";
  const show = !r ? "" : r.bang || !r.on ? "" : r.booted ? `<rect class="pt-win" width="112" height="70"/>${text("bk-ui", 56, 32, r.export === "bad" ? "Export 61%" : r.win ? "Windows 11" : "Windows", true)}${text("bk-ui dim", 56, 52, r.export === "bad" ? "signal lost" : r.export === "part" ? "just coping" : "running", true)}` : `${text("bk-ui", 56, 32, "No bootable", true)}${text("bk-ui", 56, 50, "device", true)}`;
  const say = `An open PC case on a bench. On the board: ${CHOICES.cpu.options[c.cpu].label}, ${CHOICES.ram.options[c.ram].label} in ${used.join(" and ")}, ${CHOICES.drive.options[c.drive].label}, a graphics card and a ${CHOICES.psu.options[c.psu].label} power supply. ${!r ? "It is off." : r.bang ? "Smoke comes from the power supply." : r.booted ? "The monitor shows Windows." : r.on ? "The monitor says no bootable device." : "It is off, because parts don't fit."}`;
  return room("pt-svg", say, "Repair bench", `${shadow(170, 300, 150, 12)}${hwSlab(24, 44, 282, 250, 6, 12)}<rect class="bk-recess" x="34" y="54" width="262" height="230" rx="3"/>
    <rect class="pt-board" x="44" y="62" width="216" height="152" rx="3"/><path class="pt-trace" d="M60 200h60l14-14h40M60 190h44M250 170h-40l-12 12"/>
    <rect class="pt-socket" x="100" y="80" width="62" height="62" rx="3"/><rect class="pt-cpu ${bad("Processor") ? "bad" : ""}" x="107" y="87" width="48" height="48" rx="2"${bad("Processor") ? ' transform="rotate(11 131 111)"' : ""}/>
    ${Object.entries(X).map(([, x]) => `<rect class="pt-slot" x="${x}" y="66" width="8" height="92" rx="1.5"/>`).join("")}${used.map(s => stick(X[s], rc)).join("")}
    <rect class="pt-slot" x="60" y="152" width="96" height="16" rx="2"/>${bay ? "" : `<rect class="pt-m2 ${bad("Start Windows") ? "bad" : ""}" x="63" y="154" width="86" height="12" rx="1.5"/><path class="pt-chips" d="M74 156h16v8h-16zM96 156h16v8h-16zM118 156h10v8h-10z"/>`}
    ${hwSlab(56, 178, 196, 30, 3, 7)}<circle class="pt-fan" cx="98" cy="193" r="11"/><circle class="pt-fan" cx="150" cy="193" r="11"/><circle class="pt-fan" cx="202" cy="193" r="11"/>
    ${hwSlab(44, 232, 112, 46, 3, 8)}${text("bk-ui", 100, 260, `${PSU[c.psu]} W`, true)}${c.psu === "old" ? `<rect class="pt-red" x="50" y="238" width="12" height="7" rx="1"/>` : ""}${cable("M156 246C190 246 176 212 214 208")}
    ${bay ? `${hwSlab(196, 236, c.drive === "hdd" ? 82 : 60, c.drive === "hdd" ? 40 : 28, 3, 6)}${c.drive === "hdd" ? `<circle class="pt-fan" cx="228" cy="256" r="14"/>` : ""}` : ""}
    ${r?.bang ? `<g class="bk-heat"><path d="M80 232q-8-10 0-20t0-22"/><path d="M104 232q-8-10 0-20t0-22"/><path d="M128 232q-8-10 0-20t0-22"/></g>` : ""}${glow(r?.bang ? "red" : lit ? "green" : "off", 278, 70, 6)}
    ${cable("M306 200C340 230 350 214 388 206")}${monitor(334, 92, 126, 90, show, { led: lit ? "" : "off" })}`);
}
const M = { attr: "pt", CHOICES, START, PLAN, run, judge, picture, cheer: "It fits, it starts, and it stays on. Lovely build.",
  titles: { pic: "The PC on the bench", set: "Choose the parts", go: "Fit them and press power", out: "What happened" },
  extra: () => `<dl class="bn-spec"><div><dt>Socket</dt><dd>${BOARD.socket}</dd></div><div><dt>Memory</dt><dd>4 slots, ${BOARD.ram}</dd></div><div><dt>M.2 slot</dt><dd>${BOARD.m2}</dd></div><div><dt>Graphics card</dt><dd>up to ${WATTS.card} W</dd></div><div><dt>Everything else</dt><dd>up to ${WATTS.rest} W</dd></div></dl>` };
export const mount = (root, lab, o) => bench(root, lab, M, o);
