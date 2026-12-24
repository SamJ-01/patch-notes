// "Clean the PC, and keep it clean" (24 Dec): CompTIA's malware removal steps as moves on one infected home-office PC.
// Each move works or doesn't because of what was done before it: old definitions miss things, a running program puts
// itself back, a restore point keeps a copy. Pure rules (act, judge) are tested in tests/cleanpc.test.mjs.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives } from "./labkit.js";
import { room, monitor, text, cable, glow, hwSlab, shadow } from "./scenekit.js";

export const PATIENCE = 2;   // moves it can stay online before the malware makes use of it
// Grouped by where you'd do them. The order inside a group isn't the answer.
export const GROUPS = [
  ["Look", { browser: "Look at the browser's extensions and proxy", ring: "Ring the number on the warning", tasks: "Look at Task Manager and start-up apps" }],
  ["Change the PC", { restoreoff: "Turn off System Restore", safe: "Restart in Safe Mode", net: "Take it off the network", defs: "Update the scanner from a clean USB stick" }],
  ["Clean", { reset: "Remove the extension, proxy and pop-up permission", close: "Close the warning and carry on", scan: "Run a full scan and remove what it finds" }],
  ["Finish", { teach: "Show Ellis how it got in", restoreon: "Turn on System Restore and make a restore point", updates: "Reconnect, run updates and schedule scans" }],
];
export const ACTIONS = Object.assign({}, ...GROUPS.map(x => x[1]));
export const fresh = () => ({ moves: 0, online: true, leaked: false, restore: "infected", defs: false, safe: false, app: true, helper: true, browser: true, tasksSeen: false, browserSeen: false, updated: false, point: false, taught: false });
export const cleanNow = s => !s.app && !s.helper;

export function act(state, id) {
  if (!Object.hasOwn(ACTIONS, id)) return { state, said: null, refused: true };
  const s = { ...state }, no = (title, text) => ({ state, said: { kind: "part", title, text }, refused: true });
  let said; const say = (kind, title, text) => { said = { kind, title, text }; };
  s.moves++;
  switch (id) {
    case "tasks": s.tasksSeen = true; say("good", "Two things nobody installed on purpose.", "PC Shield Pro, a fake antivirus, runs at start-up. A helper called psupdate.exe starts it again whenever it closes."); break;
    case "browser": s.browserSeen = true; say("good", "Three changes.", "An extension called Search Plus, a proxy set to 127.0.0.1 port 8899, and a website allowed to send notifications. That explains the odd searches and the pop-ups."); break;
    case "ring": say("bad", "That's the scam.", "They'd ask for remote control and a card number. Microsoft never puts a phone number on a warning."); break;
    case "close": say("bad", "It's back within a minute.", "Closing the window doesn't stop the program behind it."); break;
    case "net": if (!s.online) return no("It's already off the network.", "The cable is out and Wi-Fi is off."); s.online = false; say("good", "Quarantined.", "It can't send anything out, download more or reach the other computers. It's still on, so you can work on it."); break;
    case "restoreoff": if (s.restore === "off") return no("It's already off.", "The old restore points have gone."); s.restore = "off"; s.point = false; say("good", "System Restore is off, and its old points are deleted.", "Yesterday's restore point had the malware in it. Rolling back would have brought it home."); break;
    case "defs": if (s.defs) return no("It's already up to date.", "Today's definitions are in."); s.defs = true; say("good", "Definitions updated.", s.online ? "They came from a stick made on a clean PC. The network cable is still in, though." : "They came from a stick made on a clean PC, so this one could stay off the network."); break;
    case "safe": if (s.safe) return no("You're already in Safe Mode.", "Only the basics are running."); s.safe = true; say("good", "Safe Mode.", "Windows starts with only the basics, so PC Shield Pro and its helper aren't running and can't defend themselves."); break;
    case "scan":
      if (cleanNow(s)) return no("Nothing found.", "The scan is clean.");
      s.app = false; if (s.defs) s.helper = false;
      if (!s.safe) { s.app = true; s.helper = true; say("part", "Removed, then back.", "Both programs were running, so each put the other back while the scan worked. Scan when they can't run."); }
      else if (s.helper) { s.app = true; s.safe = false; say("part", "One found, one missed.", "The scanner's list is three months old, so it didn't know the helper. The PC restarted, and the helper fetched the fake antivirus again."); }
      else { s.safe = false; say("good", "Both removed, and they stay gone.", s.restore === "infected" ? "The PC restarted normally. An old restore point still has a copy." : "The PC restarted normally, with nothing extra running."); }
      break;
    case "reset": if (!s.browser) return no("The browser is already clean.", "No extension, no proxy, no pop-ups."); if (!cleanNow(s)) { say("part", "It lasted until the next restart.", "PC Shield Pro puts the proxy back each time it starts. Remove the program first."); break; }
      s.browser = false; say("good", "The browser is itself again.", "Searches go where they should. The pop-ups came from a website that had been allowed to send notifications."); break;
    case "updates": if (!cleanNow(s)) { s.online = true; say("bad", "Back online, and still infected.", "Don't reconnect it until a scan comes back clean."); break; }
      s.online = true; s.updated = true; say("good", "Patched, with a scan every night.", "The updates close the holes, and the schedule means nobody has to remember."); break;
    case "restoreon": if (!cleanNow(s)) { s.restore = "infected"; s.point = false; say("bad", "You saved the malware.", "The new restore point is a copy of an infected PC. Clean first."); break; }
      if (s.restore === "infected") return no("The old point is still there.", "It has the malware in it. Turn System Restore off first, which deletes it."); if (s.point) return no("Already done.", "There's a clean point to go back to."); s.restore = "clean"; s.point = true; say("good", "A clean point to go back to.", "Next time something breaks, there's a good copy of the settings to roll back to."); break;
    case "teach": s.taught = true; say("good", "Ellis knows what to look for.", "It came with a free PDF tool from an advert. Get software from the maker's site, never ring a number in a pop-up, and ask early. No blame."); break;
  }
  if (s.online && !cleanNow(s) && !s.leaked && s.moves > PATIENCE) { s.leaked = true; said = { kind: "bad", title: "It used the connection.", text: `While you worked, it sent out the passwords saved in the browser. They all need changing now. ${said.text}` }; }
  return { state: s, said, refused: false };
}
export const run = ids => ids.reduce((s, id) => act(s, id).state, fresh());
export const judge = s => ({ look: s.tasksSeen && s.browserSeen, cut: !s.leaked && (!s.online || cleanNow(s)) && s.moves > 0, clean: cleanNow(s) && s.restore !== "infected", web: cleanNow(s) && !s.browser, keep: cleanNow(s) && !s.browser && s.updated && s.point && s.taught });
const A = ["tasks", "browser", "net"], B = [...A, "restoreoff", "defs", "safe", "scan"];
export const PLAN = { look: A.slice(0, 2), cut: A, clean: B, web: [...B, "reset"], keep: [...B, "reset", "updates", "restoreon", "teach"] };

export function picture(s) {
  const clean = cleanNow(s), box = (x, y, w, h, cls) => `<rect class="cp-${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`;
  const scr = s.safe ? `<rect class="cp-safe" width="250" height="150"/>${["Safe Mode"].map(t => text("bk-ui", 46, 20, t, true) + text("bk-ui", 204, 142, t, true)).join("")}${text("bk-ui dim", 125, 80, "only the basics running", true)}`
    : `<rect class="cp-desk" width="250" height="150"/>${box(12, 12, 150, 92, "web")}${box(20, 20, 134, 13, "bar")}${text("cp-t", 87, 51, s.browser ? "Search Plus" : "Search", true)}${box(34, 60, 106, 13, "bar")}${clean ? "" : `${box(86, 62, 152, 82, "warn")}${text("cp-w big", 162, 87, "47 threats!", true)}${text("cp-w", 162, 107, "PC Shield Pro", true)}${text("cp-w", 162, 127, "Ring us now", true)}`}`;
  const say = `Ellis's PC on a desk. ${s.safe ? "It is in Safe Mode." : clean ? "The desktop is clear." : "A warning from PC Shield Pro says 47 threats and asks them to ring."} ${s.browser && !s.safe ? "The browser opens on a page called Search Plus." : ""} The network cable is ${s.online ? "in" : "out"}.`;
  return room("cp-svg", say, "Ellis's home office", `${monitor(50, 50, 264, 170, scr, { led: clean ? "" : "red" })}
    ${s.online ? cable("M300 236C340 262 352 250 388 240") : cable("M388 240C360 258 350 278 330 276")}${shadow(412, 254, 40)}${hwSlab(372, 220, 78, 26, 4, 10)}${glow(s.online ? (clean ? "green" : "red") : "off", 390, 233, 6)}${text("rd-n", 411, 280, "router", true)}`);
}

export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  let s = fresh(), said = null, aim = null, used = new Set();
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="cp-h"><div class="panel-title"><h2 id="cp-h">Ellis's PC</h2><button type="button" class="btn ghost sm" id="cp-again">Start again</button></div><div id="cp-pic"></div><ul class="cp-facts" id="cp-facts"></ul></section>
      <section class="panel" aria-labelledby="cp-a-h"><h2 id="cp-a-h">What do you do next?</h2><div id="cp-said" aria-live="polite"></div><div class="cp-groups" id="cp-acts"></div></section>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "Clean, patched, and Ellis knows what to look for. That's the whole job.",
    act: id => { const p = PLAN[id]; s = run(p.slice(0, -1)); used = new Set(p.slice(0, -1)); aim = p.at(-1); said = { kind: "part", title: "Set up for you.", text: "The ticked steps are done. The last one is yours." }; draw(); obj.check(judge(s)); $(`[data-cp="${aim}"]`)?.focus(); } });
  const fact = (label, ok, value) => `<li class="${ok ? "ok" : ""}"><span>${esc(label)}</span><b>${esc(value)}</b></li>`;
  const draw = () => {
    $("#cp-pic").innerHTML = picture(s);
    $("#cp-facts").innerHTML = fact("Network", !s.online || cleanNow(s), s.online ? "Connected" : "Cut off") + fact("Scanner's list", s.defs, s.defs ? "Today's" : "3 months old") + fact("System Restore", s.restore !== "infected", { infected: "On, old point", off: "Off", clean: "On, clean point" }[s.restore]) + fact("Running in", s.safe || cleanNow(s), s.safe ? "Safe Mode" : "Normal mode");
    $("#cp-said").innerHTML = saidHtml(said || { kind: "part", title: "Ellis rings you.", text: "“It says I've got 47 viruses and I have to ring them. And my searches go somewhere odd.” Ellis does the books on this PC, which runs Windows 11 Home." });
    $("#cp-acts").innerHTML = GROUPS.map(([h, a]) => `<div class="dl-pick" role="group" aria-label="${esc(h)}"><h3>${esc(h)}</h3>${Object.entries(a).map(([k, l]) => `<button type="button" class="dl-opt ${used.has(k) ? "used" : ""} ${aim === k ? "aim" : ""}" data-cp="${k}"><b>${used.has(k) ? "✓ " : ""}${esc(l)}</b></button>`).join("")}</div>`).join("");
  };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-cp]");
    if (b) { const r = act(s, b.dataset.cp); s = r.state; said = r.said; aim = null; if (!r.refused) used.add(b.dataset.cp); draw(); obj.check(judge(s)); $(`[data-cp="${b.dataset.cp}"]`)?.focus({ preventScroll: true }); $("#cp-said").scrollIntoView({ block: "nearest" }); return; }
    if (e.target.closest("#cp-again")) { s = fresh(); said = null; aim = null; used = new Set(); draw(); }
  });
  draw(); obj.draw();
}
