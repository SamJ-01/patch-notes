// The opening pictures of three command-line labs (23 Dec), drawn from the house kit (scenekit.js) in place of the plain
// boxes they had: who can read a file, what a pipe carries, and where a PC sits on its network. Each is a pure function of
// what the learner has done so far, so the picture answers the command. Styles are .tl-* and .bk-* in site.css.
import { esc, g, hw, hwSlab, shadow, text, name, cable, screen, monitor, laser, sheet, person } from "./scenekit.js";

const pic = (h, label, body) => `<svg class="bk-svg tl-svg" viewBox="0 0 480 ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;
const padlock = `<g class="tl-lock"><path d="M-9-3v-7a9 9 0 0 1 18 0v7"/><rect x="-14" y="-3" width="28" height="21" rx="4"/><path d="M0 5v5"/></g>`;
const page = w => [9, 19, 29, 39].map((y, i) => `<rect class="tl-line" x="7" y="${y}" width="${[w - 26, w - 14, w - 20, w - 34][i]}" height="4.5" rx="1.5"/>`).join("");

// Who can read this file? One person per set of three letters: the file is open on their screen, or locked.
export function perms(mode) {
  const m = String(mode || "rw-r--r--").replace(/[^rwx-]/g, "-").padEnd(9, "-").slice(0, 9);
  const who = [["You", "navy"], ["Your group", "navy"], ["Everyone else", "grey"]];
  const body = who.map(([label, wear], i) => {
    const x = 84 + i * 156, bits = m.slice(i * 3, i * 3 + 3), can = bits[0] === "r";
    const chips = [...bits].map((b, k) => `<g class="tl-bit ${b === "-" ? "off" : i === 2 ? "open" : "on"}"><rect x="${x - 49 + k * 34}" y="190" width="30" height="32" rx="7"/><text x="${x - 34 + k * 34}" y="212" text-anchor="middle">${b}</text></g>`).join("");
    return person(x - 40, 168, { s: 0.82, wear }) + monitor(x - 12, 66, 78, 62, can ? page(64) : g(32, 20, padlock, 0.85), { stand: 24, led: can ? "" : "off" }) + chips + name(x, 248, label);
  }).join("");
  const say = i => m[i * 3] === "r" ? "can read it" : "cannot read it";
  return pic(262, `secret.txt has the permissions ${m}. You ${say(0)}, your group ${say(1)}, and everyone else ${say(2)}.`, body);
}

// Follow the output: the log's lines, the ones grep lets through, and the count.
const LOG = ["Failed", "Failed", "Failed", "Accepted", "Failed"];
export function pipe(ran) {
  const rows = LOG.map((w, i) => `<text class="bk-ink tl-row ${w === "Failed" ? "yes" : "no"}" x="12" y="${28 + i * 21}">${w}</text><rect class="tl-rest" x="72" y="${22 + i * 21}" width="28" height="5" rx="1.5"/>`).join("");
  const slips = ran ? [0, 1, 2, 3].map(i => `<rect class="tl-slip" x="${285 + i * 14}" y="98" width="9" height="20" rx="1.5"/>`).join("") : "";
  const body = `${shadow(78, 178, 66)}${sheet(20, 34, { w: 112, h: 136, ink: false, body: rows })}
    ${cable("M134 108H172")}
    ${shadow(222, 176, 58)}${hwSlab(172, 62, 92, 104, 8, 12)}${screen(182, 74, 72, 30, `<text class="bk-lcd small" x="36" y="20" text-anchor="middle">Failed</text>`)}<rect class="hw-port" x="186" y="118" width="64" height="9" rx="3"/><path class="bk-grip" d="M196 144h44"/>
    <path class="tl-pipe" d="M276 108H352"/>${slips}
    ${shadow(402, 176, 58)}${hwSlab(352, 62, 96, 104, 8, 12)}${screen(364, 76, 72, 48, `<text class="tl-count${ran ? " on" : ""}" x="36" y="36" text-anchor="middle">${ran ? "4" : "-"}</text>`)}<circle class="hw-led${ran ? "" : " off"}" cx="372" cy="146" r="3"/><path class="bk-grip" d="M388 146h44"/>
    ${name(76, 204, "auth.log")}${name(220, 204, "grep Failed")}${name(314, 204, "|")}${name(402, 204, "wc -l")}`;
  return pic(220, `Five lines of auth.log go to grep, which keeps the ones containing Failed and passes them through the pipe to wc -l${ran ? ", which counts 4" : ". The counter is empty until you run it"}.`, body);
}

// Where is this PC on the network? The PC, its gateway and the printer it can't reach.
export function address(shown) {
  const ip = shown ? "192.168.1.50" : "address?", gw = shown ? "192.168.1.1" : "address?", tone = shown ? "tl-known" : "tl-ask";
  const body = `${cable("M112 150C150 178 176 172 214 150", shown ? "on" : "")}${cable("M262 150C300 176 322 172 350 150", "off")}
    ${monitor(28, 44, 118, 82, `<rect class="tl-win" x="8" y="8" width="88" height="46" rx="3"/><text class="tl-prompt" x="14" y="26">C:\\&gt;</text>${shown ? [34, 42].map((y, i) => `<rect class="tl-line" x="14" y="${y}" width="${i ? 40 : 62}" height="4" rx="1.5"/>`).join("") : ""}`)}
    ${shadow(238, 156, 46)}${hw("router", 238, 126, 1.75)}
    <g class="tl-later">${g(342, 74, laser(0, 0, { page: false }), 0.56)}</g>
    ${name(87, 196, "PC-04")}${text(`bk-sub ${tone}`, 87, 214, ip, true)}${name(238, 196, "Gateway")}${text(`bk-sub ${tone}`, 238, 214, gw, true)}${name(400, 196, "Printer")}${text("bk-sub", 400, 214, "not checked", true)}`;
  return pic(230, `PC-04 is cabled to its gateway, and the printer is further along. ${shown ? "The PC is 192.168.1.50 and its gateway is 192.168.1.1" : "The PC's address and gateway are not known yet"}. The printer has not been checked.`, body);
}
