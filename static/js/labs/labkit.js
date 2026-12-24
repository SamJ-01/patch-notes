// The shell shared by the decoy, supplier and evidence labs (23 Dec): the heading, the objectives list with its hint
// ladder (labs/hints.js) and the finish. Each lab keeps its own pure rules and its own page; this only draws.
import { hintLadder } from "./hints.js";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const gl = s => (typeof globalThis.PN_gloss === "function" ? globalThis.PN_gloss(String(s ?? "")) : esc(s));  // PN_gloss escapes its input

export const headHtml = (lab, stage, { backHref = "#missions", backLabel = "Practise" } = {}) => `<div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
  <div class="eyebrow">${esc(stage)} · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${gl(lab.intro)}</p></div>`;
export const tasksHtml = `<section class="panel dl-side" aria-labelledby="dl-t-h"><div class="panel-title"><h2 id="dl-t-h">Objectives</h2><span class="mono dl-n"></span></div><ol class="sq-tasks dl-tasks"></ol></section>`;
export const realHtml = lab => `<details class="tbl simplification"><summary>How this differs from real life</summary><p>${esc(lab.simplification)}</p></details>`;

// What just happened: kind good | part | bad.
export const saidHtml = s => `<p class="dl-said ${esc(s.kind)}"><b>${esc(s.title)}</b> ${gl(s.text)}</p>`;

// The objectives list. check(got) takes { taskId: true } from the lab's own judge(), marks what's newly met and
// finishes the lab once. Only the objective you're on shows its hints, so the list stays short. act(id) sets the lab up for an objective.
export function objectives(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, act = null, cheer = "" } = {}) {
  const done = new Set(solved.filter(id => lab.tasks.some(t => t.id === id)));
  let finished = lab.tasks.every(t => done.has(t.id));
  const now = () => lab.tasks.find(t => !done.has(t.id))?.id || null;
  let latest = null;  // narrow screens keep only the newest "why" open, so the list stays short
  const draw = () => {
    root.querySelector(".dl-tasks").innerHTML = lab.tasks.map(t => {
      const got = done.has(t.id), on = t.id === now();
      return `<li class="${got ? `got${t.id === latest ? " latest" : ""}` : on ? "now" : ""}">${got ? "✓ " : ""}${esc(t.text)}${got ? `<span class="vl-why">${gl(t.why)}</span>` : on ? ladder(t) : ""}</li>`;
    }).join("");
    root.querySelector(".dl-n").textContent = `${done.size}/${lab.tasks.length}`;
  };
  const ladder = hintLadder(root, draw, act);
  return {
    done, now, draw,
    check(got) {
      for (const t of lab.tasks) if (got[t.id] && !done.has(t.id)) { done.add(t.id); latest = t.id; onPart(t.id); }
      draw();
      if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); if (cheer) globalThis.PN_patch?.(cheer, 5000); }
    },
  };
}

// One group of choices, one picked. choices: { key: { label, options: { value: { label, sub } } } }.
export const groupHtml = (attr, key, c, picked) => `<div class="dl-pick" role="group" aria-label="${esc(c.label)}"><h3>${esc(c.label)}</h3>${Object.entries(c.options).map(([v, o]) =>
  `<button type="button" class="dl-opt" data-${attr}="${key}:${v}" aria-pressed="${picked === v}"><b>${esc(o.label)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ""}</button>`).join("")}</div>`;
export const TAGS = { good: "Works", part: "Works, but", bad: "Fails", none: "Not reached" };
// What happened, one line per part: rows [{ what, state, text }].
export const rowsHtml = (rows, tags = TAGS) => `<ol class="dl-rows">${rows.map(r => `<li class="${r.state}"><b>${esc(r.what)}</b><em>${esc(r.tag || tags[r.state])}</em><p>${gl(r.text)}</p></li>`).join("")}</ol>`;
// Only keep values the lab offers.
export const cleanCfg = (choices, start, cfg) => Object.fromEntries(Object.keys(choices).map(k => [k, Object.hasOwn(choices[k].options, cfg?.[k]) ? cfg[k] : start[k]]));

// A bench (24 Dec): choose settings, press one button, see what happens. Used by the parts, cable, permissions and
// switch labs. Each brings its own pure rules: m = { attr, CHOICES, START, PLAN, run(cfg), judge(runs), picture(cfg, result),
// titles: { pic, set, go, out }, extra?(cfg, result), tags?, cheer }. Nothing is judged until the button is pressed.
export function bench(root, lab, m, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  let cfg = { ...m.START }, last = null;
  const runs = [], id = m.attr;
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main">
      <section class="panel" aria-labelledby="bn-p-h"><h2 id="bn-p-h">${esc(m.titles.pic)}</h2><div class="bn-pic" id="${id}-pic"></div><div id="bn-extra"></div></section>
      <section class="panel" aria-labelledby="bn-s-h"><h2 id="bn-s-h">${esc(m.titles.set)}</h2><div class="dc-set" id="bn-set"></div>
        <div class="row dl-go"><button type="button" class="btn brand" id="bn-go">${esc(m.titles.go)}</button></div></section>
      <div id="bn-out" class="bn-out" aria-live="polite"></div>
    </div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: m.cheer,
    act: t => { cfg = { ...cfg, ...(typeof m.PLAN[t] === "function" ? m.PLAN[t](runs) : m.PLAN[t]) }; last = null; draw(); $("#bn-go").focus(); } });
  const draw = () => {
    $(`#${id}-pic`).innerHTML = m.picture(cfg, last);
    $("#bn-extra").innerHTML = m.extra ? m.extra(cfg, last) : "";
    $("#bn-set").innerHTML = Object.entries(m.CHOICES).map(([k, c]) => groupHtml(id, k, c, cfg[k])).join("");
    $("#bn-out").innerHTML = last ? `<section class="panel" aria-labelledby="bn-o-h"><h2 id="bn-o-h">${esc(m.titles.out)}</h2>${saidHtml(last.said)}${rowsHtml(last.rows, m.tags)}</section>` : "";
  };
  root.addEventListener("click", e => {
    const o = e.target.closest(`[data-${id}]`);
    if (o) { const [k, v] = o.dataset[id].split(":"); cfg = { ...cfg, [k]: v }; last = null; draw(); $(`[data-${id}="${k}:${v}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest("#bn-go")) { last = m.run(cfg); runs.push(last); draw(); obj.check(m.judge(runs)); $("#bn-out").scrollIntoView({ block: "nearest" }); }
  });
  draw(); obj.draw();
}
