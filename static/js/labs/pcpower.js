// Experiment step for "Inside a computer" (26 Nov): change one connection, press power, see what the machine does.
// Same photograph and pins as the lesson. The board checks CPU, then memory, then graphics, then a boot device, and stops
// at the first that fails, lighting that diagnostic light (as boards with CPU / DRAM / VGA / BOOT lights do; others beep).
// Pure rules (powerOn, judge) are tested in tests/pcpower.test.mjs; mount() draws.
import { PARTS, PINS, SHOT } from "../computer.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const ORDER = [["cpuPower", "CPU"], ["ram", "DRAM"], ["gpuPower", "VGA"], ["storage", "BOOT"]];

// What pressing the power button does with these connections (true = connected / seated).
export function powerOn(s) {
  if (!s.psu) return { power: false, fans: false, light: null, screen: "nosignal", say: "Nothing happens: no power light, no fans. The motherboard's main power cable is out, so the board never starts." };
  const fail = ORDER.find(([k]) => !s[k]), light = fail ? fail[1] : null;
  // The board needs CPU, memory and graphics before it can send a picture; a missing boot drive comes after the picture.
  const picture = !light || light === "BOOT";
  const screen = !s.monitor ? "nosignal" : !picture ? "nosignal" : light === "BOOT" ? "noboot" : "signin";
  const say = {
    CPU: "Fans spin, but the CPU light stays on and the screen stays black. The processor's own power cable is out, so start-up stops at the first check.",
    DRAM: "Fans spin, the DRAM light stays on, no picture. Without working memory the board can't finish its checks.",
    VGA: "Fans spin, the VGA light stays on, no picture. The graphics card has no power, so there is nothing to send a picture.",
    BOOT: s.monitor ? "A picture! The firmware screen says no bootable device, and the BOOT light is on. A picture needs no drive; Windows does." : "The board got as far as looking for a drive (BOOT light), but you can't see its message: the monitor cable is out.",
  }[light] || (s.monitor ? "Everything starts: lights go out one by one and the sign-in screen appears." : "Every check passed (all lights out), but the monitor says No signal: its cable is out. The computer is fine.");
  return { power: true, fans: true, light, screen, say };
}

// Objectives, judged from the power-ons so far. Each is reached only by its own experiment.
export function judge(runs) {
  const r = runs.map(x => x.result);
  return {
    normal: r.some(x => x.screen === "signin"),
    dram: r.some(x => x.light === "DRAM"),
    cable: r.some(x => x.power && !x.light && x.screen === "nosignal"),
    noboot: r.some(x => x.screen === "noboot"),
  };
}

export const START = { psu: true, cpuPower: true, ram: true, gpuPower: true, storage: true, monitor: true };
// The guided route (30 Nov): what "Do this step for me" sets for each objective, one part disconnected from a fully
// connected PC. The learner then presses power. Pure; tested to meet each objective.
export const PLAN = { normal: [], dram: ["ram"], cable: ["monitor"], noboot: ["storage"] };
export const plan = id => { const s = { ...START }; for (const k of PLAN[id] || []) s[k] = false; return s; };

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#build", backLabel = "Build" } = {}) {
  const s = { ...START }, runs = [], done = new Set(solved);
  let finished = lab.tasks.every(t => done.has(t.id)), last = null;
  const onPhoto = lab.toggles.filter(t => t.pin);
  const name = id => PARTS.find(p => p.id === id)?.name || id;
  root.innerHTML = `<div class="pcf-lab pcp-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel pcf-main" aria-labelledby="pcp-h"><h2 id="pcp-h">Change one thing, then press power</h2>
      <div class="pcf-grid">
        <div class="pc-shot pcf-shot"><img src="${SHOT.src}" width="${SHOT.width}" height="${SHOT.height}" alt="${esc(SHOT.alt)}">
          <svg class="pc-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${onPhoto.map(t => { const p = PINS[t.pin]; return `<line data-part="${t.pin}" x1="${p.label[0]}" y1="${p.label[1]}" x2="${p.at[0]}" y2="${p.at[1]}" />`; }).join("")}</svg>
          ${onPhoto.map(t => { const p = PINS[t.pin], n = PARTS.findIndex(x => x.id === t.pin) + 1; return `<span class="pc-dot" data-part="${t.pin}" style="left:${p.at[0]}%;top:${p.at[1]}%" aria-hidden="true"></span><button type="button" class="pc-pin" data-toggle="${t.id}" style="left:${p.label[0]}%;top:${p.label[1]}%" aria-label="${esc(t.label)}: connected. Press to disconnect"><span>${n}</span></button>`; }).join("")}</div>
        <div class="pcf-side">
          <ul class="pcp-toggles">${lab.toggles.map(t => `<li><button type="button" class="pcp-t" data-toggle="${t.id}" aria-pressed="true"><span class="pcp-sw" aria-hidden="true"></span><span><b>${esc(t.label)}</b><small>${esc(t.where)}</small></span><em></em></button></li>`).join("")}</ul>
          <div class="row"><button type="button" class="btn brand" id="pcp-go">⏻ Press power</button><button type="button" class="btn ghost" id="pcp-reset">Reconnect everything</button></div>
          <div class="pcp-out" id="pcp-out" aria-live="polite"></div>
        </div>
      </div></section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="pcp-n"></span></div><ol class="sq-tasks" id="pcp-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real computer</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q);
  const drawToggles = () => root.querySelectorAll("[data-toggle]").forEach(b => {
    const t = lab.toggles.find(x => x.id === b.dataset.toggle), on = s[t.id];
    b.classList.toggle("off", !on); if (b.classList.contains("pcp-t")) b.setAttribute("aria-pressed", String(on));
    if (b.classList.contains("pcp-t")) b.querySelector("em").textContent = on ? "Connected" : "Disconnected";
    else b.setAttribute("aria-label", `${t.label}: ${on ? "connected. Press to disconnect" : "disconnected. Press to reconnect"}`);
  });
  const screenHtml = r => ({ nosignal: `<div class="pcp-mon off"><span>No signal</span></div>`, noboot: `<div class="pcp-mon fw"><span>No bootable device found.<br>Insert boot media and press any key.</span></div>`, signin: `<div class="pcp-mon on"><span>Sign in</span></div>` })[r.screen];
  const drawOut = () => {
    if (!last) { $("#pcp-out").innerHTML = `<p class="muted">Everything is connected. Press power to see a normal start, or disconnect one part first.</p>`; return; }
    const r = last.result;
    $("#pcp-out").innerHTML = `<div class="pcp-panel"><div class="pcp-row"><span class="pcp-ind ${r.power ? "lit" : ""}">Power light</span><span class="pcp-ind ${r.fans ? "lit spin" : ""}">Fans</span></div>
      <div class="pcp-row pcf-lights" role="img" aria-label="${esc(`Diagnostic lights: ${r.light ? r.light + " lit" : "all off"}`)}">${ORDER.map(([, n]) => `<span class="pcf-led ${r.light === n ? "lit" : ""}"><i aria-hidden="true"></i>${n}</span>`).join("")}</div>
      ${screenHtml(r)}</div><p class="pcp-say">${esc(r.say)}</p>`;
  };
  // "Do this step for me": connect everything, disconnect what the objective needs, and leave the power press to you.
  const act = id => { if (!PLAN[id]) return; Object.assign(s, plan(id)); drawToggles(); $("#pcp-go").focus(); $("#pcp-out").insertAdjacentHTML("afterbegin", `<p class="api-tip" role="note"><b>Set up:</b> ${esc(PLAN[id].length ? PLAN[id].map(k => lab.toggles.find(t => t.id === k)?.label || k).join(", ") + " disconnected, everything else connected." : "Everything connected.")} Now press power.</p>`); };
  const ladder = hintLadder(root, () => drawTasks(), act);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(runs);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#pcp-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#pcp-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Four symptoms, four causes. That's how a fault gets found.", 5000); }
  };
  root.addEventListener("click", e => {
    const t = e.target.closest("[data-toggle]");
    if (t) { s[t.dataset.toggle] = !s[t.dataset.toggle]; drawToggles(); root.querySelectorAll(".pc-dot, .pc-lines line").forEach(n => n.classList.toggle("on", lab.toggles.some(x => x.pin === n.dataset.part && x.id === t.dataset.toggle))); return; }
    if (e.target.closest("#pcp-go")) { last = { state: { ...s }, result: powerOn(s) }; runs.push(last); drawOut(); drawTasks(); return; }
    if (e.target.closest("#pcp-reset")) { Object.assign(s, START); drawToggles(); return; }
  });
  drawToggles(); drawOut(); drawTasks();
}
