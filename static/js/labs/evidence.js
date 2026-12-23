// "Save the evidence" (23 Dec): the order of volatility, with a clock. A laptop at Fernhollow Vets is running malware and
// someone is connected to it. Some evidence lasts minutes, some lasts until the power goes, some lasts for days, and
// several helpful-looking moves destroy it. Each action happens at once and can't be undone. Pure rules (act, judge)
// are tested in tests/evidence.test.mjs; mount() draws the desk with scenekit.js.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives } from "./labkit.js";
import { room, laptop, hwSlab, text, cable, glow } from "./scenekit.js";
import { sha256 } from "./sqli.js";

export const DEADLINE = 15;   // minutes until the attacker, still connected, clears up after themselves
export const FADE = 5;        // minutes the connection list stays useful once the network is cut
// The actions, in an order that isn't the answer. min: how long each takes.
export const ACTIONS = {
  off: { label: "Pull the power", min: 1 },
  image: { label: "Copy the whole drive through a write blocker", min: 90 },
  scan: { label: "Run a full antivirus scan", min: 40 },
  live: { label: "Save the live connections and running programs", min: 2 },
  hold: { label: "Ask for a legal hold on the mailbox and logs", min: 5 },
  open: { label: "Open the strange file to see what it does", min: 2 },
  isolate: { label: "Isolate it from the network, still running", min: 1 },
  bag: { label: "Seal the laptop in a bag and sign the custody form", min: 5 },
  memory: { label: "Copy the memory (RAM)", min: 10 },
  hash: { label: "Hash the drive and the copy", min: 15 },
  restart: { label: "Restart it", min: 3 },
  logs: { label: "Export the firewall and email logs", min: 10 },
};
// What there is to save. Shown in this order, which isn't the answer either; `lasts` appears once its fate is known.
export const ITEMS = {
  disk: { label: "The drive", holds: "Files, the malware, deleted items", lasts: "Lasts until something writes over it" },
  mem: { label: "Memory (RAM)", holds: "Running malware, keys, passwords", lasts: "Lasts until the power goes" },
  logs: { label: "Firewall and email logs", holds: "Who it talked to, how it got in", lasts: "Lasts for days, on other machines" },
  conns: { label: "Live connections", holds: "Who is connected right now", lasts: "Lasts for minutes" },
};
export const fresh = () => ({ t: 0, on: true, online: true, isolatedAt: null, isolatedLive: false, wiped: false, changed: false, conns: "here", mem: "here", disk: "here", logs: "here", hold: false, imaged: false, imageClean: false, hashed: false, bagged: false, done: [] });

// Do one action. Returns { state, said: { kind, title, text }, refused }. A refused action costs no time.
export function act(state, id) {
  if (!Object.hasOwn(ACTIONS, id)) return { state, said: null, refused: true };
  const s = { ...state, done: [...state.done] }, no = (title, text) => ({ state, said: { kind: "part", title, text }, refused: true });
  if (s.done.includes(id) && id !== "open") return no("Already done.", "Once is enough.");
  if (s.bagged && !["logs", "hold"].includes(id)) return no("It's sealed.", "Breaking the seal needs a reason and another line on the form. Start again to try a different order.");
  if (!s.on && ["live", "memory", "isolate", "scan", "open", "restart", "off"].includes(id)) return no("The laptop is off.", id === "live" || id === "memory" ? "What was in memory went with the power." : id === "isolate" ? "It's already cut off." : "Turning it back on would change the drive.");
  if (id === "image" && s.on) return no("Not while it's running.", "The drive changes every second it's on. Take what's live first, then cut the power and copy it.");
  if (id === "hash" && !s.imaged) return no("Nothing to compare yet.", "A hash proves the copy matches the drive. Make the copy first.");
  if (id === "bag" && s.on) return no("It's still running.", "A sealed bag is for a laptop that's off and finished with.");
  s.t += ACTIONS[id].min; s.done.push(id);
  let said;
  const late = s.online && s.on && !s.wiped && s.t > DEADLINE;   // the attacker acts while this is going on
  if (late) { s.wiped = true; s.changed = true; }
  if (s.conns === "here" && s.isolatedAt !== null && s.t - s.isolatedAt > FADE && id !== "live") s.conns = "faded";
  switch (id) {
    case "isolate": s.online = false; s.isolatedAt = s.t; s.isolatedLive = !s.wiped;
      said = { kind: "good", title: "Cut off, still running.", text: "The attacker has lost their connection, and nothing in memory is lost. The list of connections will start to go stale." }; break;
    case "live":
      if (s.conns === "faded") said = { kind: "part", title: "Mostly gone.", text: "The network was cut a while ago, so the live connections have timed out. Memory may still hold traces." };
      else { s.conns = "saved"; said = { kind: "good", title: "Caught in the act.", text: "An outside address, 203.0.113.77, connected to a program called update.exe. In a few minutes this would have been gone." }; } break;
    case "memory": s.mem = "saved"; said = { kind: "good", title: "Memory saved.", text: "The running malware, its settings and any passwords it had collected. None of that is on the drive." }; break;
    case "off": if (s.conns !== "saved") s.conns = "lost"; { const had = s.mem === "saved"; if (!had) s.mem = "lost"; s.on = false; s.online = false;
      said = had ? { kind: "good", title: "Off, and nothing lost.", text: "You already had the memory. Pulling the power stops anything running a clean-up as it shuts down." } : { kind: "bad", title: "Memory is gone.", text: "It only exists while the power is on. The running malware and its keys went with it." }; } break;
    case "restart": if (s.conns !== "saved") s.conns = "lost"; if (s.mem !== "saved") s.mem = "lost"; s.changed = true;
      said = { kind: "bad", title: "That cleared the scene.", text: "A restart empties memory, drops every connection and writes to the drive as it starts." }; break;
    case "scan": s.changed = true; said = { kind: "bad", title: "It moved the evidence.", text: "The scan quarantined the malware and touched thousands of files. The drive no longer looks the way the attacker left it." }; break;
    case "open": s.changed = true; said = { kind: "bad", title: "You ran it again.", text: "Opening the file changed the drive and may have started the malware a second time. Test files from a copy, on a machine made for it." }; break;
    case "image": s.imaged = true; s.imageClean = !s.changed; s.disk = s.changed ? "changed" : "saved";
      said = s.changed ? { kind: "part", title: "Copied, but not as the attacker left it.", text: "The copy is exact. The drive had already been changed, so it can't show what happened before." } : { kind: "good", title: "Every bit copied.", text: "Deleted files and empty space too. The write blocker lets you read the drive but never write to it. Work from the copy from now on." }; break;
    case "hash": s.hashed = true; said = s.imageClean ? { kind: "good", title: "The hashes match.", text: "The copy is the drive, bit for bit. Anyone can check that again later." } : { kind: "part", title: "They match, but look what they prove.", text: "A match says the copy equals the drive as you left it. It can't undo what changed before the copy." }; break;
    case "logs": s.logs = "saved"; said = { kind: "good", title: "Logs exported.", text: "They live on other machines, so they'd have kept for days. Now they won't be written over." }; break;
    case "hold": s.hold = true; said = { kind: "good", title: "Nothing gets deleted.", text: "The mailbox clears itself after 30 days and the firewall log after 7. A legal hold stops both until someone lifts it." }; break;
    case "bag": s.bagged = true; said = { kind: s.hashed ? "good" : "part", title: s.hashed ? "Sealed and signed." : "Sealed, with a gap.", text: s.hashed ? "The form says who has it, when, where and why. Every person who takes it adds a line, so nobody can say it was tampered with." : "The form starts well, but you haven't made a copy and hashed it, so you'd have to break the seal to do the work." }; break;
  }
  if (late) said = { kind: "bad", title: "The attacker cleaned up.", text: `Still connected after ${DEADLINE} minutes, they deleted their tools from the drive. ${said.text}` };
  return { state: s, said, refused: false };
}
export const run = ids => ids.reduce((s, id) => act(s, id).state, fresh());

export function judge(s) {
  const clean = !s.changed && !s.wiped;
  return {
    live: s.conns === "saved" && s.mem === "saved",
    cut: s.isolatedLive && s.isolatedAt <= DEADLINE,
    disk: s.disk === "saved" && s.imageClean && s.hashed,
    keep: s.logs === "saved" && s.hold,
    whole: clean && s.conns === "saved" && s.mem === "saved" && s.isolatedLive && s.imageClean && s.hashed && s.logs === "saved" && s.hold && s.bagged,
  };
}
// The guided route: from a fresh start, everything but the last press, which is left to the learner.
export const PLAN = {
  live: ["live", "memory"], cut: ["live", "isolate"], disk: ["live", "isolate", "memory", "off", "image", "hash"],
  keep: ["live", "isolate", "memory", "logs", "hold"], whole: ["live", "isolate", "memory", "off", "image", "hash", "logs", "hold", "bag"],
};

// A short text stands in for the drive, so the hashes on the page are real SHA-256.
export const hashes = s => { const d = sha256(`fernhollow-laptop-07 drive${s.changed ? " (changed after the incident)" : ""}`); return { drive: d, copy: d, asLeft: sha256("fernhollow-laptop-07 drive") }; };

export function picture(s) {
  const scr = s.on ? `<rect class="ev-desk" width="196" height="106"/>${[0, 1, 2, 3, 4, 5].map(i => `<g transform="translate(${14 + (i % 3) * 26},${12 + Math.floor(i / 3) * 34})"><rect class="ev-icon" width="15" height="19" rx="1.5"/><path class="ev-lock" d="M4 12h7v5h-7zM5.5 12v-2a2 2 0 0 1 4 0v2"/></g>`).join("")}<rect class="ev-win" x="98" y="16" width="84" height="58" rx="3"/>${text("ev-warn", 140, 40, "Your files", true)}${text("ev-warn", 140, 56, "are locked", true)}` : `<rect class="bk-black" width="196" height="106"/>`;
  const got = [["conns", "Connections"], ["mem", "Memory"], ["disk", "Drive copy"], ["logs", "Logs"]].filter(([k]) => s[k] === "saved" || (k === "disk" && s.imaged));
  const tag = (label, x, y) => `<g transform="translate(${x},${y})">${hwSlab(0, 0, 92, 34, 4, 6)}<rect class="bk-label" x="6" y="7" width="80" height="20" rx="2"/>${text("bk-ink small", 46, 21, label, true)}</g>`;
  const seen = `A laptop on a desk, ${s.on ? "running, with a message that its files are locked" : "switched off"}${s.bagged ? ", sealed in an evidence bag" : ""}. ${s.bagged ? "It is unplugged" : `Its network connection is ${s.online ? "live" : "cut off"}`}. On the evidence shelf: ${got.length ? got.map(x => x[1].toLowerCase()).join(", ") : "nothing yet"}.`;
  return room("ev-svg", seen, "Fernhollow Vets, reception", `
    <path class="ev-shelf" d="M346 268h118v8H346z"/>${got.map(([, l], i) => tag(l, 356, 228 - i * 46)).join("")}${got.length ? "" : text("bk-sub", 405, 258, "evidence shelf", true)}
    ${s.bagged ? "" : `${cable("M300 236C330 262 322 300 352 312")}${glow(s.online ? "red" : "green", 300, 236, 7)}`}
    ${laptop(70, 56, 214, scr)}${s.bagged ? `<rect class="ev-bag" x="34" y="44" width="270" height="236" rx="8"/><rect class="ev-seal" x="34" y="44" width="270" height="18"/>${text("bk-ink small", 169, 57, "EVIDENCE  sealed and signed", true)}` : ""}`);
}

const FATE = { here: "Still there", saved: "Saved", lost: "Lost", faded: "Faded", changed: "Copied, but changed" };
const clock = t => { const m = 9 * 60 + 12 + t; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  let s = fresh(), said = null, aim = null;
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="ev-h"><div class="panel-title"><h2 id="ev-h">The laptop</h2><span class="mono" id="ev-clock"></span></div>
        <div class="ev-top"><div id="ev-pic"></div><ul class="ev-items" id="ev-items"></ul></div></section>
      <section class="panel" aria-labelledby="ev-a-h"><div class="panel-title"><h2 id="ev-a-h">What do you do next?</h2><button type="button" class="btn ghost sm" id="ev-again">Start again</button></div>
        <div id="ev-said" aria-live="polite"></div><div class="dl-pick dl-two" id="ev-acts"></div></section>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "First what fades, then what lasts. That's evidence you can stand behind.",
    act: id => { const p = PLAN[id]; s = run(p.slice(0, -1)); aim = p.at(-1); said = { kind: "part", title: "Set up for you.", text: `Done so far: ${p.slice(0, -1).map(x => ACTIONS[x].label.toLowerCase()).join(", then ")}. The last step is yours.` }; draw(); $(`[data-ev="${aim}"]`)?.focus(); } });
  const draw = () => {
    $("#ev-clock").textContent = clock(s.t);
    $("#ev-pic").innerHTML = picture(s);
    $("#ev-items").innerHTML = Object.entries(ITEMS).map(([k, i]) => `<li class="${s[k]}"><b>${esc(i.label)}</b><em>${FATE[s[k]]}</em><span>${esc(s[k] === "here" ? i.holds : i.lasts)}</span></li>`).join("");
    const h = s.hashed ? hashes(s) : null;
    $("#ev-said").innerHTML = (said ? saidHtml(said) : `<p class="dl-said"><b>09:12.</b> Reception's laptop shows a ransom note. It's on, it's online, and someone may still be connected. The police and the insurer will want evidence.</p>`)
      + (h ? `<dl class="ev-hash"><dt>Drive</dt><dd class="mono">${h.drive}</dd><dt>Copy</dt><dd class="mono">${h.copy}</dd></dl>` : "");
    $("#ev-acts").innerHTML = Object.entries(ACTIONS).map(([k, a]) => `<button type="button" class="dl-opt ${s.done.includes(k) ? "used" : ""} ${aim === k ? "aim" : ""}" data-ev="${k}"><b>${s.done.includes(k) ? "✓ " : ""}${esc(a.label)}</b><span>${a.min} min</span></button>`).join("");
  };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-ev]");
    if (b) { const r = act(s, b.dataset.ev); s = r.state; said = r.said; aim = null; draw(); obj.check(judge(s)); $(`[data-ev="${b.dataset.ev}"]`)?.focus({ preventScroll: true }); $("#ev-said").scrollIntoView({ block: "nearest" }); return; }
    if (e.target.closest("#ev-again")) { s = fresh(); said = null; aim = null; draw(); }
  });
  draw(); obj.draw();
}
