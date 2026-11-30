// "Guard your account" (30 Nov; the basics route's hands-on stop after the passwords lesson, in place of a sign-in log
// that suited analysts, not beginners). Three things that keep an account safe, each tried for yourself: a password
// that holds up, a different password for every site, and saying no to an MFA prompt you didn't ask for. Pure rules
// (estimate, attack, judge, plan) are tested in tests/account.test.mjs; mount() draws.
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Passwords people really use (from published breach lists), plus the obvious local ones.
export const COMMON = ["123456", "password", "123456789", "12345678", "qwerty", "abc123", "password1", "password123", "iloveyou", "111111",
  "123123", "admin", "letmein", "welcome", "monkey", "football", "dragon", "sunshine", "princess", "qwerty123", "1234567890", "000000",
  "liverpool", "arsenal", "chelsea", "superman", "passw0rd", "trustno1", "login", "starwars"];
// Guessing speeds (illustrative, stated in the lab's simplification): a stolen file of slow hashes (bcrypt and similar,
// how sites should store passwords) and of fast hashes (how some still do).
export const SLOW = 1e5, FAST = 1e10, WORDLIST = 7776;
const YEAR = 365.25 * 24 * 3600;

// How long, on average, to guess this password. A passphrase (four or more words, letters only, spaces or hyphens
// between) is costed as random words from a 7,776-word list; a common password or a word with a number tacked on
// falls to the first guesses an attacker tries; anything else is costed by its length and the kinds of character in it.
export function estimate(pw) {
  const p = String(pw || "");
  if (!p) return null;
  const lower = p.toLowerCase(), words = p.trim().split(/[\s-]+/).filter(Boolean);
  if (COMMON.includes(lower) || COMMON.includes(lower.replace(/[!?.]+$/, ""))) return { kind: "common", guesses: 1, slow: 0, fast: 0 };
  if (/^[a-z]{2,12}\d{1,4}[!?.]?$/i.test(p)) return { kind: "pattern", guesses: 2e6, slow: 2e6 / 2 / SLOW, fast: 2e6 / 2 / FAST };
  if (words.length >= 2 && words.every(w => /^[a-z]{3,}$/i.test(w))) {
    const g = WORDLIST ** words.length;
    return { kind: "phrase", words: words.length, guesses: g, slow: g / 2 / SLOW, fast: g / 2 / FAST };
  }
  const pool = (/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/\d/.test(p) ? 10 : 0) + (/[^a-zA-Z0-9]/.test(p) ? 33 : 0);
  const g = pool ** p.length;
  return { kind: "chars", guesses: g, slow: g / 2 / SLOW, fast: g / 2 / FAST };
}
// Seconds in plain words.
export function plainTime(s) {
  if (s < 1) return "instantly";
  const units = [[YEAR * 1e6, "million years"], [YEAR * 1000, "thousand years"], [YEAR * 100, "centuries"], [YEAR, "years"], [86400 * 30, "months"], [86400, "days"], [3600, "hours"], [60, "minutes"], [1, "seconds"]];
  if (s >= YEAR * 1e9) return "longer than the universe has existed";
  const [u, name] = units.find(([u]) => s >= u);
  if (name === "centuries") return "centuries";
  const n = Math.round(s / u);
  return `about ${n.toLocaleString("en-GB")} ${n === 1 ? name.replace(/s$/, "") : name}`;
}

// The accounts in the reuse part. The bank has MFA on; the others don't.
export const ACCOUNTS = [
  { id: "email", name: "Email", mfa: false },
  { id: "bank", name: "Fenwick Bank", mfa: true },
  { id: "shop", name: "Online shop", mfa: false },
];
// Credential stuffing: the garden centre's leak (your email and password) tried on every other site.
export function attack(reuse) {
  return ACCOUNTS.map(a => ({ id: a.id, result: !reuse[a.id] ? "safe" : a.mfa ? "mfa" : "opened" }));
}

// Which objectives what the learner has done meets. history: { type: "check", est }, { type: "run", reuse, result },
// { type: "mfa", choice }.
export function judge(history) {
  const checks = history.filter(h => h.type === "check").map(h => h.est).filter(Boolean), runs = history.filter(h => h.type === "run");
  return {
    weak: checks.some(e => e.kind === "common" || e.kind === "pattern"),
    phrase: checks.some(e => e.kind === "phrase" && e.words >= 4 && e.slow > 100 * YEAR),
    stuffed: runs.some(r => r.result.some(x => x.result === "opened")),
    unique: runs.some(r => r.result.every(x => x.result === "safe")),
    mfa: history.some(h => h.type === "mfa" && h.choice === "report"),
  };
}
// The guided route: what "Do this step for me" sets up for each objective; the learner makes the last press.
export const PLAN = {
  weak: { password: "password123" },
  phrase: { password: "copper lantern otter meadow" },
  stuffed: { reuse: { email: true, bank: true, shop: true } },
  unique: { reuse: { email: false, bank: false, shop: false } },
  mfa: { mfa: true },
};

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), history = [], reuse = { email: true, bank: true, shop: true };
  let finished = lab.tasks.every(t => done.has(t.id)), mfaState = "ring";
  root.innerHTML = `<div class="ga-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="ga-1"><h2 id="ga-1">1 · A password that holds up</h2>
      <p class="muted">Type a password (a made-up one, never your real one) and check how long it would take to guess.</p>
      <form class="ga-pw row" id="ga-form" autocomplete="off"><label class="sr-only" for="ga-in">Password to test</label><input id="ga-in" type="text" spellcheck="false" autocapitalize="off" placeholder="Try one people really use, then four random words"><button class="btn brand" id="ga-check">Check it</button></form>
      <div id="ga-est" aria-live="polite"></div>
    </section>
    <section class="panel" aria-labelledby="ga-2"><h2 id="ga-2">2 · One leak, every account?</h2>
      <p class="muted">Hollin Garden Centre (fictional) was breached: your email address and password are now on a list criminals share. They try it on every popular site. Which of your accounts use that same password?</p>
      <div class="ga-accts">${ACCOUNTS.map(a => `<div class="ga-acct" data-acct="${a.id}"><b>${esc(a.name)}</b>${a.mfa ? '<small class="ga-mfa">MFA on</small>' : '<small class="muted">No MFA</small>'}
        <div class="sf-seg" role="group" aria-label="${esc(a.name)} password"><button type="button" data-reuse="${a.id}:1">Same password</button><button type="button" data-reuse="${a.id}:0">Its own password</button></div><p class="ga-res" id="ga-r-${a.id}" aria-live="polite"></p></div>`).join("")}</div>
      <div class="row"><button type="button" class="btn brand" id="ga-run">Replay the attack</button></div>
      <p class="ga-say" id="ga-say" aria-live="polite"></p>
    </section>
    <section class="panel" aria-labelledby="ga-3"><h2 id="ga-3">3 · The 2am prompt</h2>
      <p class="muted">Your bank password was the leaked one, so the attacker has it. Your phone lights up in the night.</p>
      <div class="ga-phone" id="ga-phone" aria-live="polite"></div>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="ga-n"></span></div><ol class="sq-tasks" id="ga-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from real life</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q);
  const drawEst = e => {
    if (!e) { $("#ga-est").innerHTML = ""; return; }
    const say = { common: "That's on every list of the most-used passwords: attackers try it first, so it falls instantly, however the site stored it.",
      pattern: "A word with a number on the end is one of the first patterns attackers try. It falls in seconds.",
      phrase: e.words >= 4 ? `${e.words} random words: easy to remember, and each word multiplies the guesses by 7,776.` : `${e.words} words: good start. Each extra word makes it 7,776 times harder.`,
      chars: "Costed by its length and the kinds of character in it. Length helps far more than swapping letters for symbols." }[e.kind];
    $("#ga-est").innerHTML = `<dl class="ga-times"><div><dt>If the site stored it properly (slow hash)</dt><dd>${esc(plainTime(e.slow))}</dd></div><div><dt>If the site stored it badly (fast hash)</dt><dd>${esc(plainTime(e.fast))}</dd></div></dl><p class="ga-note">${esc(say)}</p>`;
  };
  const drawReuse = () => root.querySelectorAll("[data-reuse]").forEach(b => { const [id, v] = b.dataset.reuse.split(":"); b.setAttribute("aria-pressed", String(reuse[id] === (v === "1"))); });
  const drawPhone = () => {
    const P = $("#ga-phone");
    if (mfaState === "ring") P.innerHTML = `<div class="ga-notif"><b>Fenwick Bank</b><p>Approve sign-in? Location: unknown. 02:13</p><div class="row"><button type="button" class="btn ghost" data-mfa="approve">Approve</button><button type="button" class="btn ghost" data-mfa="deny">Deny</button><button type="button" class="btn ghost" data-mfa="report">Deny and report it</button></div></div>`;
    else P.innerHTML = `<p class="ga-out ${mfaState === "report" ? "good" : "bad"}">${esc({
      approve: "You let them in. MFA only works if you say no: approving a prompt you didn't start hands over the account. This trick, sending prompt after prompt until someone taps Approve, is called MFA fatigue.",
      deny: "Good: denied, so they're still locked out. But they have your password and will keep trying. Tell the bank, and change the password.",
      report: "Right. You denied it and reported it, so the bank can block the attacker and help you change the password. A prompt you didn't start means someone has your password.",
    }[mfaState])}</p><button type="button" class="link-btn" data-mfa="again">Ring again</button>`;
  };
  const act = id => {
    const p = PLAN[id]; if (!p) return;
    if (p.password) { $("#ga-in").value = p.password; $("#ga-check").focus(); return; }
    if (p.reuse) { Object.assign(reuse, p.reuse); drawReuse(); $("#ga-run").focus(); return; }
    if (p.mfa) { mfaState = "ring"; drawPhone(); $('[data-mfa="report"]').focus(); }
  };
  const ladder = hintLadder(root, () => drawTasks(), act);
  const drawTasks = () => {
    const got = judge(history);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#ga-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#ga-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Long passphrase, one per site, and say no to prompts you didn't start. That's most of it.", 6000); }
  };
  $("#ga-form").addEventListener("submit", e => { e.preventDefault(); const est = estimate($("#ga-in").value); history.push({ type: "check", est }); drawEst(est); drawTasks(); });
  root.addEventListener("click", e => {
    const r = e.target.closest("[data-reuse]");
    if (r) { const [id, v] = r.dataset.reuse.split(":"); reuse[id] = v === "1"; drawReuse(); return; }
    if (e.target.closest("#ga-run")) {
      const result = attack(reuse); history.push({ type: "run", reuse: { ...reuse }, result });
      for (const x of result) $(`#ga-r-${x.id}`).textContent = { opened: "Opened: they're in.", mfa: "Password worked, but MFA asked for a second step.", safe: "Safe: the leaked password doesn't work here." }[x.result];
      const opened = result.filter(x => x.result === "opened").length;
      $("#ga-say").textContent = opened ? `One leak opened ${opened} other account${opened === 1 ? "" : "s"}. That's credential stuffing: it only works when a password is reused.` : result.some(x => x.result === "mfa") ? "Nothing opened, but your bank password worked: only MFA stood in the way. See part 3." : "Nothing opened: every account has its own password. A password manager makes that easy.";
      drawTasks(); return;
    }
    const m = e.target.closest("[data-mfa]");
    if (m) { if (m.dataset.mfa === "again") { mfaState = "ring"; drawPhone(); $('[data-mfa="approve"]').focus(); return; } mfaState = m.dataset.mfa; history.push({ type: "mfa", choice: m.dataset.mfa }); drawPhone(); drawTasks(); $("#ga-phone .link-btn")?.focus(); }
  });
  drawReuse(); drawPhone(); drawTasks();
}
