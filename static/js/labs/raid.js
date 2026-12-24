// "Pull a drive" (24 Dec): a four-bay server where you choose the RAID level, break drives and see what survives.
// Striping, mirroring and parity are drawn as blocks on the drives. A replacement rebuilds; a deleted folder is gone
// from every drive at once, which is why RAID isn't a backup. Pure rules (act, judge) are tested in tests/raid.test.mjs.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives } from "./labkit.js";
import { room, hwSlab, text, glow, shadow, carton } from "./scenekit.js";

export const TB = 4;   // each drive
export const LEVELS = {
  0: { label: "RAID 0", sub: "Striping, no spare copy", bays: 4, usable: 16 },
  1: { label: "RAID 1", sub: "A mirrored pair", bays: 2, usable: 4 },
  5: { label: "RAID 5", sub: "Striping with one drive of parity", bays: 4, usable: 12 },
  6: { label: "RAID 6", sub: "Striping with two drives of parity", bays: 4, usable: 8 },
  10: { label: "RAID 10", sub: "Two mirrored pairs, striped", bays: 4, usable: 8 },
};
// What each drive holds: letters are data, P and Q are parity.
export const BLOCKS = {
  0: [["A1", "B1", "C1"], ["A2", "B2", "C2"], ["A3", "B3", "C3"], ["A4", "B4", "C4"]],
  1: [["A", "B", "C"], ["A", "B", "C"]],
  5: [["A1", "B1", "C1"], ["A2", "B2", "P"], ["A3", "P", "C2"], ["P", "B3", "C3"]],
  6: [["A1", "B1", "P"], ["A2", "P", "Q"], ["P", "Q", "C1"], ["Q", "B2", "C2"]],
  10: [["A1", "B1", "C1"], ["A1", "B1", "C1"], ["A2", "B2", "C2"], ["A2", "B2", "C2"]],
};
// Do the drives that are left still hold everything?
export function survives(level, dead) {
  if (level === 0) return dead.length === 0;
  if (level === 1 || level === 5) return dead.length <= 1;
  if (level === 6) return dead.length <= 2;
  return !(dead.includes(0) && dead.includes(1)) && !(dead.includes(2) && dead.includes(3));
}
export const fresh = (level = 0) => ({ level, dead: [], lost: false, folder: "here", copied: false, ticket: false, seen: [] });
// The ticket: RAID 5, bay 3 has failed and bay 2 is healthy but noisy.
export const ticket = () => ({ ...fresh(5), dead: [2], ticket: true });
export const status = s => s.lost ? "failed" : s.dead.length ? "degraded" : "healthy";

// Moves: ["level", n], ["pull", bay], ["swap", bay], ["delete"], ["backup"], ["restore"], ["ticket"].
export function act(state, [kind, arg]) {
  const s = { ...state, dead: [...state.dead], seen: [...state.seen] }, L = LEVELS[s.level], bay = `Bay ${arg + 1}`, say = (k, title, text) => ({ state: s, said: { kind: k, title, text } });
  const no = (title, text) => ({ state, said: { kind: "part", title, text }, refused: true });
  if (kind === "level") return Object.hasOwn(LEVELS, arg) ? { state: { ...fresh(Number(arg)), seen: s.seen }, said: { kind: "part", title: `${LEVELS[arg].label}: ${LEVELS[arg].usable} TB to use.`, text: { 0: "Every file is cut into pieces across all four drives. Fast, and all the space is yours.", 1: "The second drive is an exact copy of the first. Half the space, and simple.", 5: "Data on three drives' worth of space. Parity, a kind of checksum, takes up the fourth.", 6: "Two different sets of parity, so half of these four drives goes on safety.", 10: "Each pair is a mirror, and the data is striped across the two pairs." }[arg] } } : { state, said: null, refused: true };
  if (kind === "ticket") return { state: { ...ticket(), seen: s.seen }, said: { kind: "part", title: "Ticket: the server is beeping.", text: "Bay 3 has a red light: it clicked, then dropped out. S.M.A.R.T. says bay 2 is healthy, though it's the noisy one. The array is RAID 5 and still running." } };
  if (kind === "pull") {
    if (!(arg >= 0 && arg < L.bays)) return no("That bay is empty.", "Pick a bay with a drive in it.");
    if (s.dead.includes(arg)) return no(`${bay} is already out.`, "Fit a new drive there, or pull another.");
    if (s.lost) return no("The array has already failed.", "Choose a RAID level to start again.");
    s.dead.push(arg); s.dead.sort();
    if (survives(s.level, s.dead)) { s.seen.push(`${s.level}:up${s.dead.length}`); return say("good", s.dead.length === 1 ? "Still running, degraded." : "Two down, and still running.", { 1: "The mirror has everything. There's no second copy until you replace the drive.", 5: "The missing blocks are worked out from the others and the parity. One more loss and it's over.", 6: s.dead.length === 1 ? "Parity fills the gap, and there's still a second set in hand." : "The second set of parity covers it. Any two drives can go.", 10: s.dead.length === 1 ? "Its twin has the same data." : "They were in different pairs, so each still has a twin. That was luck, not design." }[s.level]); }
    s.lost = true; s.seen.push(`${s.level}:lost${s.dead.length}`);
    return say("bad", "Everything is gone.", s.ticket ? "That was a healthy drive. RAID 5 can only lose one, and bay 3 had gone already. Read the light, then check the serial number, before you pull." : { 0: "Every file had a piece on that drive. RAID 0 has nothing to rebuild from.", 1: "Both copies have gone.", 5: "Parity can work out one missing drive, not two.", 6: "Three drives is one more than two sets of parity can cover.", 10: "Those two were each other's mirror, so half of every file has gone." }[s.level]);
  }
  if (kind === "swap") {
    if (s.lost) return no("Too late for that.", "A new drive needs something to rebuild from. This job is now a restore from backup.");
    if (!s.dead.includes(arg)) return no(`${bay} doesn't need one.`, "Its light is green.");
    s.dead = s.dead.filter(x => x !== arg); s.seen.push(`${s.level}:rebuilt`); if (s.ticket) s.seen.push("ticket:fixed");
    return say("good", `${bay} is rebuilding.`, s.level === 1 || s.level === 10 ? "It copies its twin. The array runs while it works." : "Every other drive is read from end to end to work out the missing blocks. That takes hours, and it's hard on tired drives.");
  }
  if (kind === "backup") { if (s.lost || s.folder === "gone") return no("There's nothing left to copy.", "A backup has to be made before you need it."); s.copied = true; return say("good", "Copied to a drive in another building.", "It's separate, so nothing that happens to this server can touch it."); }
  if (kind === "delete") { if (s.lost) return no("The array has already failed.", "Choose a RAID level to start again."); if (s.folder === "gone") return no("It's already gone.", "From every drive."); s.folder = "gone"; s.seen.push("deleted"); return say("bad", "Gone from every drive.", "RAID did its job and kept every drive in step, mistake included. Ransomware works the same way."); }
  if (kind === "restore") { if (s.folder === "here" && !s.lost) return no("Nothing needs restoring.", "The folder is still there."); if (!s.copied) return no("There's no backup.", "RAID kept the server running. It never kept an old copy."); s.folder = "here"; s.lost = false; s.dead = []; s.seen.push("restored"); return say("good", "Back from the backup.", "You lose whatever changed since the copy was made, and nothing else."); }
  return { state, said: null, refused: true };
}
export const run = moves => moves.reduce((s, m) => act(s, m).state, fresh());
export const judge = s => ({ zero: s.seen.includes("0:lost1"), five: s.seen.includes("5:up1") && s.seen.includes("5:rebuilt"), two: s.seen.includes("6:up2"), ten: s.seen.includes("10:up2") && s.seen.includes("10:lost2"), ticket: s.seen.includes("ticket:fixed"), backup: s.seen.includes("restored") && s.seen.includes("deleted") });
export const PLAN = {
  zero: [["level", 0], ["pull", 1]], five: [["level", 5], ["pull", 2], ["swap", 2]], two: [["level", 6], ["pull", 0], ["pull", 1]],
  ten: [["level", 10], ["pull", 0], ["pull", 2], ["level", 10], ["pull", 0], ["pull", 1]], ticket: [["ticket"], ["swap", 2]], backup: [["level", 1], ["backup"], ["delete"], ["restore"]],
};

export function picture(s) {
  const L = LEVELS[s.level], st = status(s), blocks = BLOCKS[s.level];
  const say = `A four-bay server set up as ${L.label}. ${[0, 1, 2, 3].map(i => `Bay ${i + 1} ${i >= L.bays ? "is empty" : s.dead.includes(i) ? "has failed" : "is working"}`).join(", ")}. The array is ${st}.`;
  const bay = i => { const x = 60 + i * 84, out = i >= L.bays, dead = s.dead.includes(i);
    return `<rect class="hw-port" x="${x}" y="74" width="74" height="164" rx="4"/>${out ? text("bk-sub", x + 37, 160, "empty", true) : `<g${dead ? ' transform="translate(0,14)"' : ""}>${hwSlab(x + 4, 80, 66, 150, 4, 5, dead ? " rd-dead" : "")}
      ${blocks[i].map((b, n) => `<rect class="rd-b ${/^[PQ]$/.test(b) ? "par" : `d${b[0]}`} ${dead || s.lost ? "out" : ""}" x="${x + 13}" y="${90 + n * 30}" width="48" height="24" rx="3"/>${text(`rd-t${dead || s.lost ? " out" : ""}`, x + 37, 107 + n * 30, b, true)}`).join("")}
      <path class="hw-line" d="M${x + 16} 192h42"/>${glow(dead ? "red" : s.lost ? "amber" : "green", x + 37, 210, 6)}</g>`}${text("rd-n", x + 37, 262, `Bay ${i + 1}`, true)}`; };
  return room("rd-svg", say, `${L.label}: ${L.usable} TB of ${L.bays * TB} TB`, `${shadow(236, 292, 210, 12)}${hwSlab(44, 60, 356, 216, 8, 20)}${[0, 1, 2, 3].map(bay).join("")}
    ${s.copied ? carton(428, 246, 34, 30, "", 8) + text("rd-n", 444, 298, "backup", true) : ""}`);
}

export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  let s = fresh(5), said = null, aim = null;
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="rd-h"><div class="panel-title"><h2 id="rd-h">The server</h2><span class="tag" id="rd-st"></span></div>
        <div class="dl-pick rd-levels" id="rd-levels" role="group" aria-label="RAID level"></div><div id="rd-pic"></div><div id="rd-said" aria-live="polite"></div></section>
      <section class="panel" aria-labelledby="rd-a-h"><h2 id="rd-a-h">Do something to it</h2><div class="rd-bays" id="rd-bays"></div><div class="dl-pick dl-two" id="rd-more"></div></section>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "RAID keeps it running. The backup gets it back. You need both.",
    act: id => { const p = PLAN[id]; for (const m of p.slice(0, -1)) s = act(s, m).state; obj.check(judge(s)); aim = p.at(-1).join(":"); said = { kind: "part", title: "Set up for you.", text: "The last step is yours. It has a bright outline." }; draw(); root.querySelector(`[data-rd="${aim}"]`)?.focus(); } });
  const btn = (move, label, sub, extra = "") => `<button type="button" class="dl-opt ${aim === move ? "aim" : ""}" data-rd="${move}"${extra}><b>${esc(label)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</button>`;
  const draw = () => {
    const L = LEVELS[s.level], st = status(s);
    $("#rd-st").textContent = st[0].toUpperCase() + st.slice(1); $("#rd-st").className = `tag rd-${st}`;
    $("#rd-pic").innerHTML = picture(s);
    $("#rd-levels").innerHTML = Object.entries(LEVELS).map(([k, l]) => btn(`level:${k}`, l.label, l.sub, ` aria-pressed="${s.level === Number(k)}"`)).join("");
    $("#rd-said").innerHTML = saidHtml(said || { kind: "part", title: "Four bays, 4 TB drives.", text: "Letters are pieces of your files. P and Q are parity, used to work out a missing piece." });
    $("#rd-bays").innerHTML = Array.from({ length: L.bays }, (_, i) => s.dead.includes(i) ? btn(`swap:${i}`, `Bay ${i + 1}: fit a new drive`, "") : btn(`pull:${i}`, `Bay ${i + 1}: pull the drive`, "")).join("");
    $("#rd-more").innerHTML = btn("backup", "Copy it all to a backup", "A drive in another building") + btn("delete", "Delete the photos folder", "By mistake, on a Friday") + btn("restore", "Restore from the backup", "If there is one") + btn("ticket", "Take the ticket", "A server that's beeping");
  };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-rd]"); if (!b) return;
    const [kind, arg] = b.dataset.rd.split(":"), r = act(s, arg === undefined ? [kind] : [kind, Number(arg)]);
    s = r.state; said = r.said; aim = null; draw(); obj.check(judge(s));
    (root.querySelector(`[data-rd="${b.dataset.rd}"]`) || root.querySelector(`[data-rd$=":${arg}"]`))?.focus({ preventScroll: true }); $("#rd-said").scrollIntoView({ block: "nearest" });
  });
  draw(); obj.draw();
}
