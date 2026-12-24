// "The right cable for the run" (24 Dec): five runs, and the cable and port that suit each. Distance, speed,
// interference and light, with what a tester or show interfaces would say. Pure rules (run, judge) are tested in
// tests/cablerun.test.mjs; labkit.js bench() is the page.
import { bench, cleanCfg, esc } from "./labkit.js";
import { node, wire, pair } from "../explore/netpic.js";

export const JOBS = {
  desk: { label: "A desk", sub: "40 m, 1 Gb/s", m: 40, gb: 1, a: ["pc", "Desk PC"], b: ["switch", "Floor switch"] },
  lift: { label: "Past the lift motor", sub: "30 m, 1 Gb/s", m: 30, gb: 1, noise: true, a: ["pc", "Goods-in PC"], b: ["switch", "Floor switch"] },
  rack: { label: "Inside one cabinet", sub: "2 m, 10 Gb/s", m: 2, gb: 10, a: ["switch", "Core switch"], b: ["server", "File server"] },
  hall: { label: "Across the warehouse", sub: "250 m, 10 Gb/s", m: 250, gb: 10, a: ["switch", "Core switch"], b: ["switch", "Far cabinet"] },
  site: { label: "Office to depot", sub: "4 km, 10 Gb/s", m: 4000, gb: 10, a: ["switch", "Office switch"], b: ["switch", "Depot switch"] },
};
export const CABLES = {
  cat5e: { label: "Cat 5e", sub: "Unshielded copper", copper: true },
  cat6: { label: "Cat 6", sub: "Unshielded copper", copper: true },
  cat6a: { label: "Cat 6A, shielded", sub: "Foil and a drain wire", copper: true, shield: true },
  dac: { label: "Direct attach copper", sub: "SFP+ ends built on" },
  om3: { label: "OM3 fibre", sub: "Multimode, aqua, LC ends" },
  os2: { label: "OS2 fibre", sub: "Single-mode, yellow, LC ends" },
};
export const ENDS = {
  rj45: { label: "The RJ45 port", sub: "Copper network port" },
  bare: { label: "The empty SFP+ slot", sub: "Nothing fitted in it" },
  sr: { label: "SFP+ with an SR module", sub: "Short reach, 850 nm" },
  lr: { label: "SFP+ with an LR module", sub: "Long reach, 1310 nm" },
};
export const CHOICES = { job: { label: "Which run?", options: JOBS }, cable: { label: "Cable", options: CABLES }, end: { label: "Plug it into", options: ENDS } };
export const START = { job: "desk", cable: "om3", end: "rj45" };
const far = m => m >= 1000 ? `${m / 1000} km` : `${m} m`;

export function run(raw) {
  const cfg = cleanCfg(CHOICES, START, raw), j = JOBS[cfg.job], c = CABLES[cfg.cable], rows = [], add = (what, state, text) => rows.push({ what, state, text });
  const stop = (title, text) => { ["Link light", "Speed", "Errors"].slice(rows.length - 1).forEach(n => add(n, "none", "Nothing to measure.")); return { cfg, rows, state: "bad", said: { kind: "bad", title, text } }; };
  // Does it plug in?
  const need = c.copper ? ["rj45"] : cfg.cable === "dac" ? ["bare"] : ["sr", "lr"];
  if (!need.includes(cfg.end)) {
    add("Plug", "bad", c.copper ? "An RJ45 plug doesn't go into an SFP+ slot." : cfg.cable === "dac" ? "Its ends are SFP+ modules already. They need an empty slot." : cfg.end === "rj45" ? "Fibre's LC ends don't go into a copper port." : "The slot is empty. Fibre needs a module that turns electricity into light.");
    return stop("It doesn't plug in.", "Match the end of the cable to the port, or fit a module that has the right socket.");
  }
  add("Plug", "good", c.copper ? "RJ45 plug, RJ45 port. It clicks." : cfg.cable === "dac" ? "Both ends slide into the slots." : "Two LC ends, one to send and one to receive.");
  if (cfg.cable === "om3" && cfg.end === "lr" || cfg.cable === "os2" && cfg.end === "sr") { add("Link light", "bad", cfg.end === "sr" ? "Off. An SR module's light is made for a wide multimode core. Hardly any gets into a single-mode core." : "Off, or on and off. An LR module is made for single-mode. In multimode the light spreads out and blurs.");
    return stop("The light doesn't match the glass.", "Short reach goes with multimode. Long reach goes with single-mode. Check both ends match too."); }
  const reach = { cat5e: 100, cat6: 100, cat6a: 100, dac: 7, om3: 300, os2: 10000 }[cfg.cable];
  if (j.m > reach) { add("Link light", "bad", `Off. ${far(j.m)} is past the ${far(reach)} this cable can do.`);
    return stop("Too far.", c.copper ? "Copper Ethernet stops at 100 m. Past that, use fibre or put a switch in the middle." : cfg.cable === "dac" ? "Direct attach cables are for the same cabinet, or the next one." : "OM3 carries 10 Gb/s for 300 m. For kilometres you need single-mode."); }
  add("Link light", "good", "On at both ends.");
  const max = { cat5e: 1, cat6: j.m <= 55 ? 10 : 1 }[cfg.cable] ?? 10;
  const slow = max < j.gb; add("Speed", slow ? "bad" : "good", slow ? `The cable is only rated for ${max} Gb/s, and this run needs ${j.gb}.` : `${j.gb} Gb/s, as asked.`);
  const noisy = j.noise && c.copper && !c.shield;
  add("Errors", noisy ? "bad" : "good", noisy ? "4,812 input errors, 4,812 CRC, and climbing each time the lift moves. The motor is getting into the copper." : j.noise ? (c.copper ? "0 CRC. The foil carries the noise away to earth." : "0 CRC. Light doesn't notice a motor.") : "0 input errors, 0 CRC.");
  if (slow || noisy) return { cfg, rows, state: "bad", said: { kind: "bad", title: slow ? "Up, but too slow." : "Up, but losing data.", text: slow ? "The link light only says that something is there. Check the speed as well." : "The link light is on, so it looks fine. The error count tells the truth." } };
  const dear = cfg.cable === "os2" && j.m <= 300 || cfg.cable === "om3" && j.m <= 30 || cfg.cable === "om3" && j.gb === 1;
  return { cfg, rows, state: dear ? "part" : "good", said: dear ? { kind: "part", title: "It works, and it costs more than it needs to.", text: j.gb === 1 ? "The PC would need its own fibre card or a converter. Is there a copper cable that would do?" : "Two modules and a fibre for a job something simpler can do. Try again." }
    : { kind: "good", title: "Right cable, right port.", text: { desk: "Ordinary copper, well inside 100 m.", lift: "Shielded copper, earthed, keeps the motor out.", rack: "Cheap and quick, with no modules to buy.", hall: "Too far for copper, easy for multimode.", site: "Single-mode is the only one that goes the distance." }[cfg.job] } };
}
export const judge = runs => Object.fromEntries(Object.keys(JOBS).map(k => [k, runs.some(r => r.cfg.job === k && r.state === "good")]));
export const PLAN = { desk: { job: "desk", cable: "cat6", end: "rj45" }, lift: { job: "lift", cable: "cat6a", end: "rj45" }, rack: { job: "rack", cable: "dac", end: "bare" }, hall: { job: "hall", cable: "om3", end: "sr" }, site: { job: "site", cable: "os2", end: "lr" } };

export function picture(raw, r = null) {
  const cfg = cleanCfg(CHOICES, START, raw), j = JOBS[cfg.job], st = r?.state;
  const w = !r ? "" : st === "bad" ? (r.rows[1].state === "good" ? "slow" : "cut") : "safe";
  const say = `${j.a[1]} and ${j.b[1]}, ${far(j.m)} apart${j.noise ? ", past a lift motor" : ""}. ${CABLES[cfg.cable].label} into ${ENDS[cfg.end].label.toLowerCase()}. ${!r ? "Not tested yet." : r.said.title}`;
  const motor = (x, y) => `<g class="cr-motor" transform="translate(${x},${y})"><rect class="b" x="-24" y="-16" width="42" height="32" rx="6"/><path class="f" d="M-16-16v32M-8-16v32M0-16v32M8-16v32"/><rect class="s" x="18" y="-4" width="12" height="8" rx="2"/>${r ? `<path class="z" d="M-14-24l5-8 5 8 5-8 5 8"/>` : ""}</g>`;
  const strand = (a, b) => `<line class="cr-coat ${cfg.cable}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>${r ? wire(a, b, w) : ""}`;
  const dev = (d, at, side) => node(d[0], at, d[1], { state: !r ? "" : st === "bad" ? "part" : "safe", side });
  const wide = `${strand([112, 100], [528, 100])}${j.noise ? `${motor(320, 60)}<text class="np-name" x="362" y="64">lift motor</text>` : ""}<text class="np-name" x="320" y="${128}" text-anchor="middle">${esc(CABLES[cfg.cable].label)}, ${far(j.m)}</text>${dev(j.a, [76, 100])}${dev(j.b, [564, 100])}`;
  const tall = `${strand([64, 88], [64, 206])}${j.noise ? `${motor(120, 128)}<text class="np-name" x="162" y="132">lift motor</text>` : ""}<text class="np-name" x="${84}" y="${j.noise ? 178 : 150}">${esc(CABLES[cfg.cable].label)}, ${far(j.m)}</text>${dev(j.a, [64, 56], true)}${dev(j.b, [64, 236], true)}`;
  return pair("cr-pic", say, { box: j.noise ? [0, 16, 640, 142] : [0, 58, 640, 100], body: wide }, { box: [0, 16, 300, 256], body: tall });
}
const M = { attr: "cr", CHOICES, START, PLAN, run, judge, picture, tags: { good: "Good", part: "Fair", bad: "Problem", none: "Not tested" }, cheer: "Five runs, five links up, and no money wasted.",
  titles: { pic: "The run", set: "Choose the run, the cable and the port", go: "Plug it in and test", out: "What the tester says" } };
export const mount = (root, lab, o) => bench(root, lab, M, o);
