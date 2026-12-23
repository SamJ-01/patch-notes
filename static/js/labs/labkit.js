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
