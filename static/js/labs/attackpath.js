// "The attack path" (29 Nov; course week 14: persistence, lateral movement, exfiltration). Defender's view. An intrusion
// crosses Halstead & Rowe's office network in five stages (each with its MITRE ATT&CK ID), drawn as a marker hopping
// host to host along the wires. You can afford two detections: pick them, replay, and see where it's caught and what was
// lost. Then the attacker tries again with a link instead of an attachment, so a good pair has to back each other up.
// Pure rules (replay, judge) are tested in tests/attackpath.test.mjs; mount() draws.
import { hw } from "../hw.js";
import { stream, reducedMotion } from "../wire.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const BUDGET = 2;
// The stages, in order. at: where it happens (for the picture); hop: the wire it crosses to get there.
export const STAGES = [
  { id: "access", time: "09:12", at: "pc", hop: ["net", "fw", "pc"], name: "Initial access", tech: { attach: "T1566.001", link: "T1566.002" }, text: { attach: "Reception opens an invoice attachment; it runs a script.", link: "Reception clicks an invoice link and runs the download." } },
  { id: "persist", time: "09:14", at: "pc", name: "Persistence", tech: "T1053.005", text: "A scheduled task restarts the attacker's program at every logon." },
  { id: "creds", time: "11:40", at: "pc", name: "Credential access", tech: "T1003.001", text: "It reads LSASS memory and finds an IT admin's password hash from an earlier support visit." },
  { id: "lateral", time: "13:05", at: "fs", hop: ["pc", "sw", "fs"], name: "Lateral movement", tech: "T1021.001", text: "With the admin's credentials it opens Remote Desktop from the reception PC to the file server." },
  { id: "exfil", time: "16:30", at: "cloud", hop: ["fs", "sw", "fw", "cloud"], name: "Exfiltration", tech: "T1567.002", text: "Client files are zipped and uploaded to a cloud storage site: 4.2 GB." },
];
// What you can buy. stops: stage id -> "block" (prevents it) or "alert" (an analyst stops it there).
// variants: the first stage only fires for these (sandboxing reads attachments, not links).
export const DEFENCES = [
  { id: "sandbox", name: "Attachment sandboxing", text: "Opens email attachments in a sandbox first and quarantines ones that run scripts.", stops: { access: "block" }, variants: ["attach"] },
  { id: "tasks", name: "Alert on new scheduled tasks", text: "EDR alert when a scheduled task is created on a workstation by anything but IT's tools.", stops: { persist: "alert" } },
  { id: "lsass", name: "LSASS protection", text: "Credential Guard and an EDR rule that blocks and alerts on reading LSASS memory.", stops: { creds: "block" } },
  { id: "rdp", name: "Alert on workstation-to-server RDP", text: "Admins only use Remote Desktop from the jump host, so RDP from any desk PC to a server raises an alert.", stops: { lateral: "alert" } },
  { id: "dlp", name: "Alert on large uploads", text: "Alert when a server uploads over 500 MB to a cloud storage site the firm doesn't use.", stops: { exfil: "alert" } },
  { id: "vpn", name: "MFA on the VPN", text: "Staff need a second factor to connect from home.", stops: {} },
];

// Replay the intrusion against a set of defences. Returns each stage's state (done / blocked / caught / never), where it
// stopped, and what was lost. An alert on exfiltration catches it part-way: some data has already gone.
export function replay(picks, variant = "attach") {
  const chosen = DEFENCES.filter(d => picks.includes(d.id));
  let stoppedAt = null, how = null;
  const steps = STAGES.map((st, i) => {
    if (stoppedAt !== null) return { id: st.id, state: "never" };
    const d = chosen.find(x => x.stops[st.id] && (!x.variants || x.variants.includes(variant)));
    if (!d) return { id: st.id, state: "done" };
    stoppedAt = i; how = d.stops[st.id];
    return { id: st.id, state: how === "block" ? "blocked" : "caught", by: d.id };
  });
  const lost = stoppedAt === null ? "4.2 GB of client files" : STAGES[stoppedAt].id === "exfil" ? "about 600 MB, before the upload was stopped" : "nothing";
  return { steps, stoppedAt, how, lost, outcome: stoppedAt === null ? "missed" : STAGES[stoppedAt].id === "exfil" ? "late" : stoppedAt <= 1 ? "early" : "contained" };
}
// Why a chosen defence never fired, in plain words.
export const idleWhy = (id, variant, r) => id === "vpn" ? "the attacker never used the VPN"
  : id === "sandbox" && variant === "link" ? "a link isn't an attachment, so there was nothing to sandbox"
  : "the intrusion was stopped before it got that far";
export const unused = (picks, variant) => picks.filter(p => !replay(picks, variant).steps.some(s => s.by === p));

// Objectives. runs: [{ picks, variant, result }].
export function judge(runs) {
  const any = f => runs.some(r => f(r));
  const bothBeforeExfil = picks => ["attach", "link"].every(v => { const r = replay(picks, v); return r.stoppedAt !== null && r.stoppedAt < 4; });
  return {
    watch: any(r => !r.picks.length && r.result.outcome === "missed"),
    late: any(r => r.result.outcome === "late"),
    early: any(r => r.variant === "attach" && r.result.outcome === "early"),
    both: any(r => r.variant === "link" && r.result.stoppedAt !== null && r.result.stoppedAt < 4 && bothBeforeExfil(r.picks)),
  };
}

// The guided route (30 Nov): the defences and opening "Do this step for me" picks for each objective. The learner then
// presses Replay. Pure; tested to meet each objective through replay() and judge().
export const PLAN = { watch: { picks: [], variant: "attach" }, late: { picks: ["dlp"], variant: "attach" }, early: { picks: ["sandbox"], variant: "attach" }, both: { picks: ["sandbox", "tasks"], variant: "link" } };

// The picture (viewBox 0 0 640 250).
const AT = { net: [60, 60], fw: [180, 60], sw: [320, 140], pc: [180, 196], fs: [470, 196], cloud: [580, 60] };
const LABEL = { net: "Internet", fw: "Firewall", sw: "Switch", pc: "Reception PC", fs: "File server", cloud: "Cloud storage" };
const EDGES = [["net", "fw"], ["fw", "pc"], ["pc", "sw"], ["sw", "fs"], ["fs", "sw"], ["sw", "fw"], ["fw", "cloud"]];
const line = (a, b) => `M${AT[a][0]} ${AT[a][1]}L${AT[b][0]} ${AT[b][1]}`;
const DEVICE = { net: "cloud", fw: "firewall", sw: "switch", pc: "pc", fs: "server", cloud: "cloud" };

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), runs = [];
  let picks = [], variant = "attach", running = false, finished = lab.tasks.every(t => done.has(t.id));
  root.innerHTML = `<div class="ap-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="ap-h"><h2 id="ap-h">Halstead &amp; Rowe's network</h2>
      <svg class="ap-net" viewBox="0 0 640 250" aria-hidden="true">
        ${[...new Set(EDGES.map(([a, b]) => [a, b].sort().join("-")))].map(k => { const [a, b] = k.split("-"); return `<path class="ap-wire" d="${line(a, b)}"/>`; }).join("")}
        ${Object.keys(AT).map(k => `<path class="ap-hop" id="ap-${k}" d=""/>`).join("")}
        ${Object.entries(AT).map(([k, [x, y]]) => `<g class="ap-node" id="ap-n-${k}">${hw(DEVICE[k], x, y, k === "sw" ? 0.9 : 1)}<text class="tap-lbl" x="${x}" y="${y + (k === "net" || k === "cloud" || k === "fw" ? -30 : 36)}">${LABEL[k]}</text><g class="ap-shield" id="ap-s-${k}" transform="translate(${x + 28} ${y - 22})"><circle r="10"/><path d="M-4 0l3 3l6 -6"/></g></g>`).join("")}
        <g id="ap-fly"></g>
      </svg>
      <ol class="ap-stages" id="ap-stages"></ol>
    </section>
    <section class="panel" aria-labelledby="ap-d-h"><div class="panel-title"><h2 id="ap-d-h">Your defences</h2><span class="mono" id="ap-left"></span></div>
      <p class="muted">You can afford ${BUDGET}. Choose, then replay the intrusion.</p>
      <div class="ap-defs" role="group" aria-label="Defences">${DEFENCES.map(d => `<button type="button" class="ap-def" data-def="${d.id}" aria-pressed="false"><b>${esc(d.name)}</b><span>${esc(d.text)}</span></button>`).join("")}</div>
      <div class="ap-run row"><div class="sf-seg" role="group" aria-label="How it starts"><button type="button" data-variant="attach" aria-pressed="true">Email attachment</button><button type="button" data-variant="link" aria-pressed="false">Email link</button></div>
        <button type="button" class="btn brand" id="ap-go">Replay the intrusion</button></div>
      <div class="ap-result" id="ap-result" aria-live="polite"></div>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="ap-n"></span></div><ol class="sq-tasks" id="ap-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real intrusion</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q), NS = "http://www.w3.org/2000/svg";
  const where = d => ({ sandbox: "fw", tasks: "pc", lsass: "pc", rdp: "fs", dlp: "fw", vpn: "fw" })[d];
  const drawDefs = () => {
    root.querySelectorAll(".ap-def").forEach(b => { const on = picks.includes(b.dataset.def); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); b.disabled = running || (!on && picks.length >= BUDGET); });
    root.querySelectorAll("[data-variant]").forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.variant === variant)); b.disabled = running; });
    $("#ap-left").textContent = `${picks.length} of ${BUDGET}`;
    Object.keys(AT).forEach(k => $(`#ap-s-${k}`).classList.toggle("on", picks.some(p => where(p) === k)));
    $("#ap-go").disabled = running;
  };
  const drawStages = (r = null, upto = STAGES.length) => {
    $("#ap-stages").innerHTML = STAGES.map((st, i) => {
      const s = r && i < upto ? r.steps[i] : null, state = s ? s.state : "";
      const label = { done: "Happened", blocked: "Blocked", caught: "Caught", never: "Never happened" }[state] || "";
      return `<li class="${state}"><span class="ap-time mono">${st.time}</span><div><b>${esc(st.name)}</b> <span class="mono ap-tech">${typeof st.tech === "string" ? st.tech : st.tech[variant]}</span><p>${esc(typeof st.text === "string" ? st.text : st.text[variant])}</p>${label ? `<em>${label}${s.by ? `: ${esc(DEFENCES.find(d => d.id === s.by).name)}` : ""}</em>` : ""}</div></li>`;
    }).join("");
  };
  const act = id => { if (!PLAN[id] || running) return; picks = [...PLAN[id].picks]; variant = PLAN[id].variant; drawDefs(); drawStages(); $("#ap-go").focus(); $("#ap-result").innerHTML = `<p class="muted">Defences and opening chosen for this objective. Press Replay to watch it.</p>`; };
  const ladder = hintLadder(root, () => drawTasks(), act);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(runs);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#ap-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#ap-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Catch it early, and have a second chance if the first one misses.", 5000); }
  };
  async function go() {
    if (running) return;
    running = true; drawDefs();
    const r = replay(picks, variant);
    $("#ap-result").innerHTML = "";
    root.querySelectorAll(".ap-node").forEach(n => n.classList.remove("hit", "stop"));
    const mark = document.createElementNS(NS, "g"); mark.setAttribute("class", "ap-mark"); mark.innerHTML = `<circle r="9"/>`;
    $("#ap-fly").replaceChildren(mark);
    let at = "net";
    for (const [i, st] of STAGES.entries()) {
      drawStages(r, i + 1);
      const s = r.steps[i];
      if (st.hop && !reducedMotion()) {
        for (let k = 0; k + 1 < st.hop.length; k++) {
          const p = $(`#ap-${st.hop[k]}`); if (!p) return;
          p.setAttribute("d", line(st.hop[k], st.hop[k + 1]));
          await stream(p, [mark], { ms: 650, keep: true });
          if (!root.isConnected) return;
          if (s.state !== "done" && st.id === "access" && k === 0) break;  // sandboxing stops it at the firewall
          if (s.state !== "done" && st.id === "exfil" && k === 1) break;   // the upload is cut off part-way
        }
      } else { const [x, y] = AT[st.at]; mark.setAttribute("transform", `translate(${x} ${y})`); }
      at = st.at;
      if (s.state !== "done") { $(`#ap-n-${st.id === "access" ? "fw" : st.id === "exfil" ? "fw" : st.at}`)?.classList.add("stop"); mark.classList.add("stopped"); break; }
      $(`#ap-n-${at}`)?.classList.add("hit");
      await new Promise(res => setTimeout(res, reducedMotion() ? 150 : 350));
    }
    drawStages(r);
    runs.push({ picks: [...picks], variant, result: r });
    const idle = unused(picks, variant);
    const head = { missed: "Missed. The intrusion ran from start to finish.", late: "Caught, but late.", early: "Caught early.", contained: "Contained before the data left." }[r.outcome];
    $("#ap-result").innerHTML = `<p class="ap-out ${r.outcome}"><b>${head}</b> Data lost: ${esc(r.lost)}.</p>${idle.map(id => `<p class="muted">${esc(DEFENCES.find(d => d.id === id).name)} never fired: ${esc(idleWhy(id, variant, r))}.</p>`).join("")}`;
    running = false; drawDefs(); drawTasks();
  }
  root.addEventListener("click", e => {
    const d = e.target.closest("[data-def]");
    if (d && !running) { const id = d.dataset.def; picks = picks.includes(id) ? picks.filter(p => p !== id) : picks.length < BUDGET ? [...picks, id] : picks; drawDefs(); return; }
    const v = e.target.closest("[data-variant]");
    if (v && !running) { variant = v.dataset.variant; drawDefs(); drawStages(); return; }
    if (e.target.closest("#ap-go")) go();
  });
  drawDefs(); drawStages(); drawTasks();
}
