// "The file nobody should open" (23 Dec): a honeytoken lab, defender's view. Set up a decoy on Pellow & Finch's file
// server, replay a week and see who sets it off. The nightly backup reads every file, so the alert needs an exception,
// and the attacker is using the backup's stolen account: ignoring that account everywhere hides the one alert that
// mattered. Ignoring it only from the backup server keeps the trap. Pure rules (replay, judge, respond) are tested in
// tests/decoy.test.mjs; mount() draws them.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives } from "./labkit.js";
import { node, wire, pair } from "../explore/netpic.js";

// The four choices. Each option's sub line says what it is, never which one is right.
export const CHOICES = {
  name: { label: "What is the decoy called?", options: {
    label: { label: "DECOY do not open.xlsx", sub: "Honest about what it is" },
    dull: { label: "Van tyre pressures.docx", sub: "Looks like any other work file" },
    tempt: { label: "Passwords 2026.xlsx", sub: "What a thief would search for" } } },
  place: { label: "Where does it live?", options: {
    staff: { label: "The shared drive", sub: "All 84 staff use it every day" },
    it: { label: "The IT team's folder", sub: "IT know about the decoy; the backup can read it" },
    local: { label: "One person's desktop", sub: "On PC-22 only, not on the server" } } },
  inside: { label: "What is inside it?", options: {
    blank: { label: "Nothing", sub: "An empty sheet" },
    real: { label: "An old password that still works", sub: "Makes it look convincing" },
    fake: { label: "A made-up login, pf-admin2", sub: "Opens nothing, and any attempt to use it raises an alert" } } },
  ignore: { label: "Who should the alert ignore?", options: {
    none: { label: "Nobody", sub: "Anyone who opens it raises an alert" },
    account: { label: "svc-backup, everywhere", sub: "The account that runs the backup" },
    pair: { label: "svc-backup, only from BK01", sub: "The backup account on the backup server" } } },
};
export const START = { name: "label", place: "staff", inside: "blank", ignore: "none" };
export const NIGHTS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const NAME = k => CHOICES.name.options[k].label;

export function clean(cfg) {
  const out = { ...START };
  for (const k of Object.keys(CHOICES)) if (Object.hasOwn(CHOICES[k].options, String(cfg?.[k]))) out[k] = cfg[k];
  return out;
}

// One week. Each event: { id, when, who, from, text, state } with state quiet (nothing raised), false (a false alarm),
// real (an alert about the attacker), miss (the attacker, and no alert) or harm.
export function replay(input) {
  const c = clean(input), onServer = c.place !== "local", events = [];
  const add = (id, when, who, from, state, text) => events.push({ id, when, who, from, state, text });
  if (c.place === "staff" && c.name !== "label") add("staff", "Mon 10:42", "m.oakes", "PC-22", "false", c.name === "tempt" ? "Curious, looking for the van rota. Opens it, and the alert goes off." : "Needs the tyre pressures, so opens it. The alert goes off.");
  else add("staff", "Mon 10:42", "m.oakes", "PC-22", "quiet", c.place === "staff" ? "Reads the name while looking for the van rota, and leaves it alone." : c.place === "it" ? "Can't open the IT team's folder, so never sees it." : "Works around the odd file on the desktop.");
  const spared = c.ignore !== "none";
  add("backup", "Every night 02:00", "svc-backup", "BK01", !onServer || spared ? "quiet" : "false",
    !onServer ? "Backs up the server. The decoy isn't on it." : spared ? "Reads every file, the decoy included. Your exception covers it." : `Reads every file, the decoy included. ${NIGHTS.length} nights, ${NIGHTS.length} false alarms.`);
  const opened = onServer && c.name === "tempt", seen = opened && c.ignore !== "account";
  add("open", "Thu 23:14", "svc-backup", "PC-07", !opened || !seen ? "miss" : "real",
    !onServer ? "An attacker with the backup account's password searches the server for \"password\". Your decoy isn't on the server."
      : c.name === "label" ? "An attacker with the backup account's password searches the server. They read the word DECOY and move on."
      : c.name === "dull" ? "An attacker with the backup account's password searches the server for \"password\". Tyre pressures don't come up."
      : seen ? "An attacker with the backup account's password searches for \"password\" and opens the decoy. Alert."
      : "An attacker with the backup account's password opens the decoy. No alert: you told it to ignore svc-backup.");
  if (opened) add("login", "Thu 23:31", c.inside === "fake" ? "pf-admin2" : "svc-backup", "PC-07", c.inside === "fake" ? "real" : c.inside === "real" ? "harm" : "miss",
    c.inside === "fake" ? "Tries the login from the file. Nobody has a reason to use pf-admin2, so the attempt raises its own alert."
      : c.inside === "real" ? "Tries the password from the file. It still works on the van tracking system. Your trap let them in."
      : "Finds an empty sheet, guesses it's a trap and gets more careful.");
  const falseAlarms = (events[0].state === "false" ? 1 : 0) + (events[1].state === "false" ? NIGHTS.length : 0);
  const harm = events.some(e => e.state === "harm"), second = events.some(e => e.id === "login" && e.state === "real");
  const caught = seen ? "open" : second ? "login" : null;
  const outcome = harm ? "harm" : !caught ? "missed" : falseAlarms ? "buried" : caught === "open" ? "clean" : "late";
  return { cfg: c, events, opened, seen, second, falseAlarms, harm, caught, outcome };
}
export const VERDICT = {
  harm: { kind: "bad", title: "The decoy did damage.", text: "A decoy must never hold anything that works. Assume the attacker will use what they find." },
  missed: { kind: "bad", title: "The attacker walked past.", text: "Nobody was told. Look at Thursday night to see why." },
  buried: { kind: "part", title: "Caught, but buried.", text: "The real alert is in a pile of false ones. By Thursday, who is still reading them?" },
  late: { kind: "part", title: "Caught 17 minutes late.", text: "Only the made-up login gave them away. The alert on the file itself was tuned out." },
  clean: { kind: "good", title: "One alert, and it's the attacker.", text: "Nobody has an honest reason to open this file, so an alert means something." },
};

// The alert has come in. What do you do first?
export const MOVES = {
  open: { label: "Open the decoy to see what they read", right: false, text: "That raises another alert, this time about you, and muddies the record. You already know what's in it." },
  look: { label: "Sign in to PC-07 as an admin and look around", right: false, text: "The attacker is on that PC. Signing in as an admin can leave your password for them to steal." },
  contain: { label: "Isolate PC-07 and disable svc-backup", right: true, text: "It cuts off the computer and the stolen account together. Then tell whoever runs the backups, and find out how the password got out." },
  remove: { label: "Delete the decoy before they come back", right: false, text: "It's your best witness, and the access record goes with it. Leave it where it is." },
};

// runs: [replay results]; moves: ids picked once an alert came in.
export function judge(runs, moves = []) {
  const any = f => runs.some(f);
  return {
    bait: any(r => r.opened && !r.harm),
    cost: any(r => r.opened && r.cfg.ignore === "account" && r.falseAlarms === 0),
    tune: any(r => r.seen && r.falseAlarms === 0 && !r.harm),
    second: any(r => r.seen && r.second && r.falseAlarms === 0),
    respond: moves.includes("contain") && any(r => r.seen),
  };
}
// The guided route: the set-up "Do this step for me" chooses. The learner still presses Replay.
export const PLAN = {
  bait: { name: "tempt", place: "it", inside: "blank", ignore: "none" },
  cost: { name: "tempt", place: "it", inside: "blank", ignore: "account" },
  tune: { name: "tempt", place: "it", inside: "blank", ignore: "pair" },
  second: { name: "tempt", place: "it", inside: "fake", ignore: "pair" },
};

const FILE = (x, y, state) => `<g class="dc-file ${state}" transform="translate(${x},${y})"><path class="p" d="M-11-15h15l7 7v23h-22z"/><path class="f" d="M4-15v7h7"/><path class="l" d="M-7-3h14M-7 3h14M-7 9h9"/></g>`;
// The picture: three computers that touch the file server, the decoy, and the screen the alerts go to.
export function picture(cfg, r = null) {
  const c = clean(cfg), st = id => r?.events.find(e => e.id === id)?.state;
  const w = { false: "slow", real: "live", miss: "live", harm: "live", quiet: "" };
  const total = r ? r.falseAlarms + (r.seen ? 1 : 0) + (r.second ? 1 : 0) : 0, caught = r && (r.seen || r.second);
  const say = `Staff PC-22, the backup server BK01 and PC-07 each connect to the file server FS01. The decoy is ${c.place === "local" ? "on PC-22's desktop" : "on FS01"}. ${r ? `${r.falseAlarms} false alarms, ${caught ? "and the attacker on PC-07 was caught" : "and nothing about the attacker on PC-07"}.` : "Nothing has been replayed yet."}`;
  const fileState = r?.harm ? "bad" : r?.opened ? "hit" : "";
  const draw = tall => {
    const P = tall ? { pc: [56, 62], bk: [170, 62], bad: [284, 62], fs: [170, 208], soc: [170, 346] } : { pc: [74, 42], bk: [74, 144], bad: [74, 262], fs: [320, 150], soc: [560, 150] };
    const from = (a, b) => tall ? [[a[0], a[1] + (a === P.bk ? 58 : 42)], [b[0] + (a[0] - b[0]) * 0.22, b[1] - 30]] : [[a[0] + 38, a[1]], [b[0] - 34, b[1] + (a[1] - b[1]) * 0.12]];
    const badge = { hit: "attacker" }, file = c.place === "local" ? (tall ? [P.pc[0] + 38, P.pc[1] - 26] : [P.pc[0] + 50, P.pc[1] - 26]) : (tall ? [P.fs[0] + 52, P.fs[1] - 6] : [P.fs[0] + 48, P.fs[1] - 24]);
    return { box: tall ? [340, 404] : [640, 308], body: `
      ${wire(...from(P.pc, P.fs), w[st("staff")] || "")}${wire(...from(P.bk, P.fs), w[st("backup")] || "")}${wire(...from(P.bad, P.fs), r ? w[st("open")] : "")}
      ${tall ? wire([P.fs[0], P.fs[1] + 46], [P.soc[0], P.soc[1] - 52], caught ? "seen" : r?.falseAlarms ? "slow" : "") : wire([P.fs[0] + 38, P.fs[1]], [P.soc[0] - 42, P.soc[1]], caught ? "seen" : r?.falseAlarms ? "slow" : "")}
      ${node("pc", P.pc, "PC-22")}${node("server", P.bk, "BK01", { sub: "backup" })}${node("laptop", P.bad, "PC-07", { state: r ? "hit" : "", badge: r ? badge.hit : "" })}
      ${node("server", P.fs, "FS01", { sub: "file server" })}${FILE(...file, fileState)}
      ${node("pc", P.soc, "Your alerts", { state: caught ? "seen" : r?.falseAlarms ? "part" : "", badge: r ? (total === 1 ? "1 alert" : `${total} alerts`) : "" })}` };
  };
  return pair("dc-pic", say, draw(false), draw(true));
}

const TAG = { quiet: "No alert", false: "False alarm", real: "Real alert", miss: "No alert", harm: "Harm done" };
export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  let cfg = { ...START }, last = null, said = null;
  const runs = [], moves = [];
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="dc-n-h"><h2 id="dc-n-h">Pellow &amp; Finch's file server</h2><div id="dc-pic"></div></section>
      <section class="panel" aria-labelledby="dc-s-h"><h2 id="dc-s-h">Set the trap</h2><div id="dc-set" class="dc-set"></div>
        <div class="row dl-go"><button type="button" class="btn brand" id="dc-go">Replay the week</button></div></section>
      <div id="dc-out" aria-live="polite"></div>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "A quiet trap that only the wrong person walks into. Lovely.",
    act: id => {
      if (id === "respond") { if (!runs.some(r => r.seen)) { cfg = { ...PLAN.second }; last = null; draw(); $("#dc-go").focus(); } else $('[data-dcmove="contain"]')?.focus(); return; }
      cfg = { ...PLAN[id] }; last = null; draw(); $("#dc-go").focus();
    } });
  const draw = () => {
    $("#dc-pic").innerHTML = picture(cfg, last);
    $("#dc-set").innerHTML = Object.entries(CHOICES).map(([k, c]) => `<div class="dl-pick" role="group" aria-label="${esc(c.label)}"><h3>${esc(c.label)}</h3>${Object.entries(c.options).map(([v, o]) =>
      `<button type="button" class="dl-opt" data-dc="${k}:${v}" aria-pressed="${cfg[k] === v}"><b>${esc(o.label)}</b><span>${esc(o.sub)}</span></button>`).join("")}</div>`).join("");
    if (!last) { $("#dc-out").innerHTML = ""; return; }
    const v = VERDICT[last.outcome], alert = last.seen;
    $("#dc-out").innerHTML = `<section class="panel" aria-labelledby="dc-w-h"><h2 id="dc-w-h">The week</h2>${saidHtml(v)}
      <ol class="dl-log">${last.events.map(e => `<li class="${e.state}"><span class="mono">${esc(e.when)}</span><div><b>${esc(e.who)}</b> from <b>${esc(e.from)}</b><p>${esc(e.text)}</p></div><em>${TAG[e.state]}</em></li>`).join("")}</ol></section>
      ${alert ? `<section class="panel" aria-labelledby="dc-m-h"><h2 id="dc-m-h">Thursday, 23:15: the alert is yours</h2><p class="muted">svc-backup opened ${esc(NAME(cfg.name))} from PC-07. What do you do first?</p>
        <div class="dl-pick dl-two">${Object.entries(MOVES).map(([k, m]) => `<button type="button" class="dl-opt ${said === k ? (m.right ? "ok" : "no") : ""}" data-dcmove="${k}"><b>${esc(m.label)}</b></button>`).join("")}</div>
        ${said ? saidHtml({ kind: MOVES[said].right ? "good" : "bad", title: MOVES[said].right ? "Yes." : "Not first.", text: MOVES[said].text }) : ""}</section>` : ""}`;
  };
  root.addEventListener("click", e => {
    const o = e.target.closest("[data-dc]"), m = e.target.closest("[data-dcmove]");
    if (o) { const [k, v] = o.dataset.dc.split(":"); cfg = { ...cfg, [k]: v }; last = null; said = null; draw(); $(`[data-dc="${k}:${v}"]`)?.focus(); return; }
    if (m) { said = m.dataset.dcmove; moves.push(said); draw(); obj.check(judge(runs, moves)); $(`[data-dcmove="${said}"]`)?.focus(); return; }
    if (e.target.closest("#dc-go")) { last = replay(cfg); said = null; runs.push(last); draw(); obj.check(judge(runs, moves)); $("#dc-out").scrollIntoView({ block: "nearest" }); }
  });
  draw(); obj.draw();
}
