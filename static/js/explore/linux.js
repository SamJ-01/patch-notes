// The Linux lesson's See it (15 Dec): a prompt, not a list of commands to tick. Six jobs on web-01.
// You type. The shell is the same one as the Linux terminal lab (createShell), so ls, grep and chmod
// really change the machine. A job is done only when that happened. Pure met/openJob/fileMode; tests/explore.test.mjs.
import { createShell, readPrompt, readCommand } from "../labs/terminal.js";
import { hintLadder } from "../labs/hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const SCRIPT = "/opt/backup/backup.sh";

export const JOBS = [
  {
    id: "look", label: "Look around", ask: "List what is in your home folder.", cmd: "ls",
    hints: ["Listing a folder is one short command.", "You are already in your home folder, so you do not need a path.", "Type ls and press Enter."],
    why: "ls prints the names in this folder. notes.txt is the night shift's handover.",
  },
  {
    id: "note", label: "Read the note", ask: "Read the note the night shift left.", cmd: "cat notes.txt",
    hints: ["One command prints a whole file to the screen.", "The file is notes.txt, in this folder.", "Type cat notes.txt and press Enter."],
    why: "cat prints the file. The note points at the log and at the backup script.",
  },
  {
    id: "ps", label: "What's running", ask: "Show every process, in the full table.", cmd: "ps aux",
    hints: ["The process list is ps.", "aux is the usual full table: every user, with CPU and the command.", "Type ps aux and press Enter."],
    why: "ps aux is a snapshot. sshd is the program listening for SSH logins.",
  },
  {
    id: "failed", label: "Count failures", ask: "How many failed SSH passwords are in /var/log/auth.log?", cmd: 'grep "Failed password" /var/log/auth.log | wc -l',
    hints: ["Search the log for Failed password, then count those lines.", "grep keeps the lines. A pipe | hands them to wc -l.", 'Type grep "Failed password" /var/log/auth.log | wc -l and press Enter.'],
    why: "grep keeps the failed lines. The pipe | hands them to wc -l, which prints the count.",
  },
  {
    id: "find", label: "Find the script", ask: "Somewhere on this server is backup.sh. Where?", cmd: "find / -name backup.sh",
    hints: ["Searching by file name is find, not grep.", "Start at / so the search covers the whole server, and add -name.", "Type find / -name backup.sh and press Enter."],
    why: "find / walks from the top of the disk. -name backup.sh keeps that name.",
  },
  {
    id: "run", label: "Let it run", ask: "backup.sh is yours, but it will not run. Give yourself permission to run it.", cmd: "chmod +x /opt/backup/backup.sh",
    hints: ["Changing who can run a file is chmod.", "+x adds permission to run. You own /opt/backup/backup.sh.", "Type chmod +x /opt/backup/backup.sh and press Enter."],
    why: "chmod +x, with nothing before the plus, adds an x for you, the group and everyone else. Those x bits are why the script can start.",
  },
];

export function fileMode(state) {
  const n = state && state.fs && state.fs[SCRIPT];
  return String(n && n.mode || "---------").replace(/[^rwx-]/g, "-").padEnd(9, "-").slice(0, 9);
}

const MET = {
  look: state => state.events.some(e => e.cmd === "ls" && e.path === "/home/analyst"),
  note: state => state.events.some(e => ["cat", "less", "head", "tail"].includes(e.cmd) && e.path === "/home/analyst/notes.txt"),
  ps: state => state.history.some(h => /^\s*ps\b/.test(h) && /(^|\s)aux(\s|$)/.test(h)),
  failed: state => state.history.some(h => /Failed/.test(h) && /\bgrep\b/.test(h) && /auth\.log/.test(h) && (/\|\s*wc\b/.test(h) && /\s-l(\s|$)/.test(h) || /(^|\s)-[A-Za-z]*c(\s|$)/.test(h))),
  find: state => state.events.some(e => e.cmd === "find" && (e.found || []).includes(SCRIPT)),
  run: state => fileMode(state)[2] === "x",
};

export function met(id, state) {
  const fn = MET[id];
  return !!(fn && state && fn(state));
}
export function doneIds(state) { return JOBS.filter(j => met(j.id, state)).map(j => j.id); }
export function openJob(state) {
  const j = JOBS.find(j => !met(j.id, state));
  return j ? j.id : null;
}

const WHO = ["You", "Group", "Everyone else"];

function bits(mode) {
  return WHO.map((name, i) => `<div class="lx-who"><b>${name}</b><span>${[...mode.slice(i * 3, i * 3 + 3)].map(bit => {
    const on = bit !== "-";
    return `<i class="lx-bit${on ? " on" : ""}${bit === "x" ? " x" : ""}">${esc(bit)}</i>`;
  }).join("")}</span></div>`).join("");
}

function sayMode(mode) {
  const word = (s, i) => `${{ r: "read", w: "change", x: "run" }[s] || ""}`.trim() || "nothing";
  const part = i => [...mode.slice(i * 3, i * 3 + 3)].map(word).filter(w => w !== "nothing").join(", ") || "nothing";
  return `backup.sh: ${part(0)} for you, ${part(1)} for the group, ${part(2)} for everyone else.`;
}

export function mount(el, { lab, head = true } = {}) {
  if (!lab || !lab.fs) { el.innerHTML = `<p class="muted">The server didn't load.</p>`; return null; }
  const sh = createShell(lab);
  let selected = openJob(sh.state) || JOBS[0].id;
  let histI = null;
  el.innerHTML = `<figure class="lx">
    ${head ? `<div class="xpl-head"><div class="eyebrow">Explore</div><b>Type it on web-01</b></div>` : ""}
    <p class="lx-brief">Type at the prompt. A job is done when the command actually does the work.</p>
    <div class="lx-top">
      <div class="lx-jobs" role="group" aria-label="Jobs"></div>
      <div class="lx-stage">
        <div class="lx-read"><h3 class="eyebrow">Read the prompt</h3><div class="pm-big t-prompt" id="lx-pr"></div></div>
        <div class="lx-file" id="lx-file"></div>
        <section class="term-shell lx-shell" aria-label="Simulated terminal">
          <div class="term-bar"><span>${esc(lab.user)}@${esc(lab.host)}</span><span class="tag">Simulated</span></div>
          <div class="term-out" id="lx-out" tabindex="0" aria-label="Terminal output"></div>
          <form class="term-in" id="lx-form"><label class="sr" for="lx-in">Command</label><span class="term-ps" id="lx-ps"></span><input id="lx-in" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"></form>
        </section>
        <div class="lx-parts" id="lx-parts" hidden></div>
        <p class="lx-note" id="lx-note" aria-live="polite"></p>
        <div id="lx-hints"></div>
      </div>
    </div>
    <p class="muted xpl-foot">Same simulated server as the <a href="#lab-linux-terminal">Linux terminal lab</a>. Type help to see the commands. ss, sudo and tail -f are not in this one.</p>
  </figure>`;
  const q = s => el.querySelector(s);
  const jobs = q(".lx-jobs"), out = q("#lx-out"), input = q("#lx-in"), note = q("#lx-note");
  jobs.innerHTML = JOBS.map(j => `<button type="button" class="lx-job" data-job="${esc(j.id)}" aria-pressed="false"><b>${esc(j.label)}</b><span></span></button>`).join("");
  const jobBy = id => JOBS.find(j => j.id === id);
  const ladder = hintLadder(el, () => paint(), id => {
    const job = jobBy(id); if (!job) return;
    input.value = job.cmd; input.focus();
    note.textContent = "The command is in the prompt. Press Enter to run it.";
    note.className = "lx-note";
  });
  function print(html) { out.insertAdjacentHTML("beforeend", html); out.scrollTop = out.scrollHeight; }
  function paint() {
    const open = openJob(sh.state), mode = fileMode(sh.state), job = jobBy(selected) || JOBS[0];
    const n = doneIds(sh.state).length;
    jobs.querySelectorAll(".lx-job").forEach(b => {
      const id = b.dataset.job, done = met(id, sh.state);
      b.classList.toggle("got", done); b.classList.toggle("on", id === selected);
      b.setAttribute("aria-pressed", String(id === selected));
      b.querySelector("span").textContent = done ? "Done" : (id === open ? "Now" : "");
    });
    q("#lx-pr").innerHTML = readPrompt(lab.user, lab.host, sh.state.cwd, lab.home).map(([t, l]) => l
      ? `<span class="pm-seg"><b>${esc(t)}</b><i>${esc(l)}</i></span>` : `<span class="pm-seg t-sep" aria-hidden="true"><b>${esc(t)}</b></span>`).join("");
    q("#lx-ps").textContent = sh.prompt();
    const runs = mode[2] === "x";
    const can = !runs ? "It will not run yet. Your three bits have no x."
      : mode[5] === "x" && mode[8] === "x" ? "You, the group and everyone else can run it."
      : "You can run it.";
    q("#lx-file").innerHTML = `<p class="lx-ls"><code>${esc("-" + mode)}</code> <span class="mono">${esc(SCRIPT)}</span></p>
      <div class="lx-bits" aria-hidden="true">${bits(mode)}</div>
      <p class="lx-can">${esc(can)}</p>`;
    q("#lx-file").setAttribute("aria-label", sayMode(mode) + " " + can);
    q(".lx-jobs").setAttribute("aria-label", `Jobs, ${n} of ${JOBS.length} done`);
    const ask = q(".lx-ask") || document.createElement("p");
    if (!ask.classList.contains("lx-ask")) { ask.className = "lx-ask"; q(".lx-stage").insertBefore(ask, q(".lx-read")); }
    ask.innerHTML = `<b>${esc(job.label)}.</b> ${esc(met(job.id, sh.state) ? job.why : job.ask)}`;
    q("#lx-hints").innerHTML = met(job.id, sh.state) ? "" : ladder(job);
  }
  function parts(line) {
    const box = q("#lx-parts");
    box.hidden = false;
    box.innerHTML = `<p class="muted t-cmd-note">Your last command.</p><div class="ln-parts">${readCommand(line).map(([t, l]) => `<span class="ln-p"><code>${esc(t)}</code><small>${esc(l)}</small></span>`).join("")}</div>`;
  }
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-job]"); if (!b || !el.contains(b)) return;
    selected = b.dataset.job; paint();
  });
  q("#lx-form").addEventListener("submit", e => {
    e.preventDefault();
    const line = input.value; input.value = ""; histI = null;
    if (!line.trim()) return;
    const before = doneIds(sh.state);
    print(`<div><span class="term-ps">${esc(sh.prompt())}</span> ${esc(line)}</div>`);
    const res = sh.run(line);
    if (res.clear) out.innerHTML = "";
    else if (res.out) print(`<div class="${res.error ? "t-err" : ""}">${esc(res.out)}</div>`);
    if (line.trim()) parts(line.trim());
    const just = JOBS.filter(j => !before.includes(j.id) && met(j.id, sh.state));
    const next = openJob(sh.state);
    if (just.length) {
      if (next) selected = next;
      note.className = "lx-note good";
      note.textContent = just.map(j => j.why).join(" ") + (next ? ` Next: ${jobBy(next).label}.` : " That's the set. The terminal lab continues on this same server.");
    } else if (res.error) { note.className = "lx-note bad"; note.textContent = "The server refused that. Read the line above."; }
    else if (line.trim()) { note.className = "lx-note"; note.textContent = "That ran. This job is still open."; }
    paint();
    input.focus();
  });
  input.addEventListener("keydown", e => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    const h = sh.state.history; if (!h.length) return;
    e.preventDefault();
    if (e.key === "ArrowUp") histI = histI === null ? h.length - 1 : Math.max(0, histI - 1);
    else histI = Math.min(h.length, (histI === null ? h.length : histI) + 1);
    input.value = histI >= h.length ? "" : h[histI];
  });
  print(`<div class="muted">web-01. You are ${esc(lab.user)}. Type a command and press Enter.</div>`);
  paint();
  return { shell: sh };
}
