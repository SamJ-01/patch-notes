// "Hold the door: SYN flood" (29 Nov; course week 11). A web server's queue of half-open connections (SYN-RECV), drawn
// as slots. Real visitors send a SYN, get a SYN-ACK, answer with an ACK, and free their slot at once. Spoofed SYNs never
// answer, so each holds a slot until the server gives up. Fill the queue and real visitors are turned away. Try a bigger
// queue, a shorter timeout, a louder attack, then SYN cookies, and watch what each buys. Defender's view.
// Pure rules (simulate, judge) are tested in tests/synflood.test.mjs; mount() draws.
import { hw } from "../hw.js";
import { stream, reducedMotion } from "../wire.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const LEGIT = 4;          // real visitors' new connections a second
export const SECONDS = 40;       // one run
export const DEFAULTS = { attack: 0, backlog: 256, timeout: 60, cookies: false };
export const CHOICES = { attack: [0, 40, 400], backlog: [256, 1024], timeout: [60, 30, 5] };

// One run, second by second. Spoofed SYNs arrive first each second (they come far faster), each taking a free slot
// until it times out. Then the real visitors: a free slot means a normal handshake (the slot frees straight away);
// a full queue means refused, unless SYN cookies are on, when the server answers without keeping any state.
export function simulate({ attack = 0, backlog = 256, timeout = 60, cookies = false } = {}, seconds = SECONDS) {
  let queue = [];  // expiry second of each spoofed half-open entry
  const ticks = [];
  let served = 0, refused = 0, cookied = 0, firstRefused = null, firstFull = null;
  for (let t = 0; t < seconds; t++) {
    queue = queue.filter(exp => exp > t);
    const room = backlog - queue.length, held = Math.min(attack, room);
    for (let i = 0; i < held; i++) queue.push(t + timeout);
    const full = queue.length >= backlog;
    if (full && firstFull === null) firstFull = t;
    let s = 0, r = 0, c = 0;
    for (let i = 0; i < LEGIT; i++) {
      if (!full) s++;
      else if (cookies) { s++; c++; }
      else r++;
    }
    served += s; refused += r; cookied += c;
    if (r && firstRefused === null) firstRefused = t;
    ticks.push({ t, used: queue.length, served: s, refused: r, cookied: c, full });
  }
  return { ticks, served, refused, cookied, firstRefused, firstFull, total: seconds * LEGIT };
}

// The line the Linux kernel logs (dmesg) once the queue overflows on port 443.
export const kernelLine = cookies => `TCP: request_sock_TCP: Possible SYN flooding on port 443. ${cookies ? "Sending cookies" : "Dropping request"}.  Check SNMP counters.`;

// Which objectives a list of runs meets. runs: [{ cfg, result }].
export function judge(runs) {
  const any = f => runs.some(({ cfg, result }) => f(cfg, result));
  return {
    normal: any((c, r) => !c.attack && !r.refused),
    flood: any((c, r) => c.attack && !c.cookies && c.backlog === 256 && c.timeout === 60 && r.refused > 0),
    bigger: any((c, r) => c.attack && !c.cookies && c.backlog === 1024 && r.refused > 0),
    shorter: any((c, r) => c.attack === 40 && !c.cookies && c.timeout === 5 && !r.refused),
    louder: any((c, r) => c.attack === 400 && !c.cookies && c.timeout === 5 && r.refused > 0),
    cookies: any((c, r) => c.attack && c.cookies && !r.refused),
  };
}

// The guided route (30 Nov): the settings "Do this step for me" picks for each objective. The learner then presses Run.
// Pure; tested to meet each objective through simulate() and judge().
export const PLAN = {
  normal: { attack: 0, backlog: 256, timeout: 60, cookies: false },
  flood: { attack: 40, backlog: 256, timeout: 60, cookies: false },
  bigger: { attack: 40, backlog: 1024, timeout: 60, cookies: false },
  shorter: { attack: 40, backlog: 256, timeout: 5, cookies: false },
  louder: { attack: 400, backlog: 256, timeout: 5, cookies: false },
  cookies: { attack: 400, backlog: 256, timeout: 60, cookies: true },
};
const LABEL = { attack: a => a ? `${a} a second` : "Off", backlog: b => `${b} slots`, timeout: t => `${t} s`, };
const CELLS = 64;  // the queue is drawn as 64 cells, each a 64th of it

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), runs = [], cfg = { ...DEFAULTS };
  let finished = lab.tasks.every(t => done.has(t.id)), running = false;
  const pick = (k, name) => `<div class="sf-pick"><span id="sf-${k}-l">${name}</span><div class="sf-seg" role="group" aria-labelledby="sf-${k}-l">${CHOICES[k].map(v => `<button type="button" data-set="${k}" data-v="${v}" aria-pressed="false">${esc(LABEL[k](v))}</button>`).join("")}</div></div>`;
  root.innerHTML = `<div class="sf-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="sf-h"><h2 id="sf-h">The web server under load</h2>
      <div class="sf-grid">
        <svg class="sf-net" viewBox="0 0 600 230" aria-hidden="true">
          <path class="sf-wire" id="sf-p0" d="M96 46 C 280 46, 360 118, 470 118"/>
          <path class="sf-wire" id="sf-p1" d="M96 112 C 280 112, 360 118, 470 118"/>
          <path class="sf-wire bad" id="sf-p2" d="M96 190 C 280 190, 360 118, 470 118"/>
          <g>${hw("laptop", 60, 40, 0.9)}<text class="tap-lbl" x="60" y="74">Visitor</text></g>
          <g>${hw("phone", 60, 104, 0.9)}<text class="tap-lbl" x="60" y="142">Visitor</text></g>
          <g>${hw("attacker", 60, 184, 0.85)}<text class="tap-lbl" x="60" y="222">Spoofed SYNs</text></g>
          <g>${hw("server", 520, 112, 1.2)}<text class="tap-lbl" x="520" y="172">Web server :443</text></g>
          <g id="sf-fly"></g>
        </svg>
        <div class="sf-side">
          <div class="sf-q"><div class="sf-q-h"><b>Half-open queue</b><span class="mono" id="sf-used">0 / 256</span></div>
            <div class="sf-cells" id="sf-cells" role="img" aria-label="Half-open queue: empty">${"<i></i>".repeat(CELLS)}</div></div>
          <div class="sf-stats"><div><span>Visitors served</span><b id="sf-served">0</b></div><div><span>Visitors refused</span><b id="sf-refused">0</b></div><div><span>Clock</span><b id="sf-clock" class="mono">0:00</b></div></div>
          <div class="sf-hist" id="sf-hist" aria-hidden="true">${"<i></i>".repeat(SECONDS)}</div>
        </div>
      </div>
      <div class="sf-ctl">${pick("attack", "Attack")}${pick("backlog", "Queue size")}${pick("timeout", "Give up on a half-open after")}
        <div class="sf-pick"><span id="sf-c-l">SYN cookies</span><div class="sf-seg" role="group" aria-labelledby="sf-c-l"><button type="button" data-set="cookies" data-v="0" aria-pressed="true">Off</button><button type="button" data-set="cookies" data-v="1" aria-pressed="false">On</button></div></div>
        <button type="button" class="btn brand" id="sf-run">Run ${SECONDS} seconds</button></div>
      <pre class="sf-log" id="sf-log" hidden></pre>
      <p class="sf-say" id="sf-say" aria-live="polite"></p>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="sf-n"></span></div><ol class="sq-tasks" id="sf-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real server</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q), NS = "http://www.w3.org/2000/svg";

  const drawCfg = () => root.querySelectorAll("[data-set]").forEach(b => {
    const k = b.dataset.set, v = k === "cookies" ? !!+b.dataset.v : +b.dataset.v;
    b.setAttribute("aria-pressed", String(cfg[k] === v)); b.disabled = running;
  });
  const drawQueue = (used, backlog) => {
    const n = Math.round(used / backlog * CELLS);
    root.querySelectorAll("#sf-cells i").forEach((c, i) => c.classList.toggle("on", i < n));
    $("#sf-used").textContent = `${used} / ${backlog}`;
    $("#sf-cells").setAttribute("aria-label", `Half-open queue: ${used} of ${backlog} slots taken`);
    $("#sf-cells").classList.toggle("full", used >= backlog);
  };
  const act = id => { if (!PLAN[id] || running) return; Object.assign(cfg, PLAN[id]); drawCfg(); $("#sf-run").focus(); $("#sf-say").textContent = "Settings chosen for this objective. Press Run to see what happens."; };
  const ladder = hintLadder(root, () => drawTasks(), act);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(runs);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#sf-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#sf-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("A bigger queue buys time. Cookies buy the door back.", 5000); }
  };
  const chip = (wire, cls, label) => {
    const fly = $("#sf-fly"), path = $(`#sf-p${wire}`); if (!fly || !path) return Promise.resolve();
    const g = document.createElementNS(NS, "g"); g.setAttribute("class", `sf-chip ${cls}`);
    g.innerHTML = `<rect x="-17" y="-8" width="34" height="16" rx="4"/><text y="3.5">${label}</text>`;
    fly.append(g);
    return stream(path, [g], { ms: 700 });
  };
  const summary = (c, r) => !c.attack ? `No attack: all ${r.served} visitors were served. Each held a slot for a moment, then freed it.`
    : c.cookies ? `${r.refused ? `${r.refused} refused.` : "Nobody was refused."} The queue filled after ${r.firstFull ?? "-"} s, then SYN cookies answered ${r.cookied} visitors without using a slot.`
    : r.refused ? `The queue filled after ${r.firstFull} s. From then on, ${r.refused} of ${r.total} visitors were refused: the slots were all waiting on replies that will never come.`
    : `The queue never filled: ${c.attack} spoofed SYNs a second, each held ${c.timeout} s, needs ${c.attack * c.timeout} slots at most, and there are ${c.backlog}. Every visitor got in.`;

  async function run() {
    if (running) return;
    running = true; $("#sf-run").disabled = true; drawCfg();
    const c = { ...cfg }, r = simulate(c), reduced = reducedMotion();
    const hist = root.querySelectorAll("#sf-hist i");
    hist.forEach(h => { h.className = ""; });
    $("#sf-log").hidden = true; $("#sf-say").textContent = "";
    let served = 0, refused = 0;
    for (const k of r.ticks) {
      if (!root.isConnected) return;
      served += k.served; refused += k.refused;
      drawQueue(k.used, c.backlog);
      $("#sf-served").textContent = served; $("#sf-refused").textContent = refused;
      $("#sf-clock").textContent = `0:${String(k.t + 1).padStart(2, "0")}`;
      hist[k.t].className = k.refused ? "bad" : k.cookied ? "cookie" : "ok";
      if (k.full && $("#sf-log").hidden) { $("#sf-log").hidden = false; $("#sf-log").textContent = `$ dmesg | tail -1\n[${String(4211 + k.t).padStart(5, " ")}.${String(k.t * 37919 % 1000000).padStart(6, "0")}] ${kernelLine(c.cookies)}`; }
      if (!reduced) {
        if (c.attack) chip(2, "spoof", "SYN");
        if (k.t % 2 === 0) chip(k.t % 4 ? 1 : 0, k.refused ? "refused" : "syn", "SYN");
      }
      await new Promise(res => setTimeout(res, reduced ? 60 : 220));
    }
    runs.push({ cfg: c, result: r });
    $("#sf-say").textContent = summary(c, r);
    running = false; $("#sf-run").disabled = false; drawCfg(); drawTasks();
  }

  root.addEventListener("click", e => {
    const b = e.target.closest("[data-set]");
    if (b && !running) { const k = b.dataset.set; cfg[k] = k === "cookies" ? !!+b.dataset.v : +b.dataset.v; drawCfg(); drawQueue(0, cfg.backlog); return; }
    if (e.target.closest("#sf-run")) run();
  });
  drawCfg(); drawQueue(0, cfg.backlog); drawTasks();
}
