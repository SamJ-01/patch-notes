// A hint ladder for any lab objective (30 Nov, the owner: "hints across the board"). Each objective in labs.json carries
// "hints": [a nudge, more help, the answer], always three, the last one the exact thing to do. The learner asks for
// one step at a time: Hint, then More help, then Show me the answer. Nothing is hidden for good: someone stuck can
// always finish. Pure markup (ladderHtml, nextLabel) is tested in tests/hints.test.mjs; modules keep the level per
// objective and redraw.

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const STEP_NAMES = ["Hint", "More help", "The answer"];
export const nextLabel = level => (level === 0 ? "Hint" : level === 1 ? "More help" : "Show me the answer");

// level: how many steps are showing (0 to 3). id: the objective's id, for the button. canDo: once the answer shows, offer
// "Do this step for me" (30 Nov, the lab depth standard's guided route): the lab sets its own controls for that
// objective and leaves the last press to the learner.
export function ladderHtml(hints, level, id, canDo = false) {
  if (!Array.isArray(hints) || !hints.length) return "";
  const shown = hints.slice(0, level);
  return `<div class="hl" data-hl="${esc(id)}" aria-live="polite">${shown.map((h, i) => `<p class="hl-step hl-${i}"><b>${STEP_NAMES[i]}:</b> ${esc(h)}</p>`).join("")}${level < hints.length ? `<button type="button" class="link-btn hl-more" data-hlmore="${esc(id)}">${nextLabel(level)}</button>` : canDo ? `<button type="button" class="btn ghost hl-do" data-hldo="${esc(id)}">Do this step for me</button>` : ""}</div>`;
}

// Wire one module: keeps the level per objective, and on a press shows one more step, redraws, and keeps focus on
// the ladder. Returns ladder(task) for the module's objectives list.
// act(task): set the lab up for that objective (optional). Returns ladder(task).
export function hintLadder(root, redraw, act = null) {
  const levels = {};
  root.addEventListener("click", e => {
    const d = e.target.closest("[data-hldo]");
    if (d && act && root.contains(d)) { act(d.dataset.hldo); return; }
    const b = e.target.closest("[data-hlmore]");
    if (!b || !root.contains(b)) return;
    const id = b.dataset.hlmore;
    levels[id] = (levels[id] || 0) + 1;
    redraw();
    const box = root.querySelector(`[data-hl="${CSS.escape(id)}"]`);
    (box?.querySelector("[data-hlmore]") || box?.querySelector(".hl-step:last-of-type"))?.focus?.();
    if (box && !box.querySelector("[data-hlmore]")) { const last = box.querySelector(".hl-step:last-of-type"); if (last) { last.tabIndex = -1; last.focus(); } }
  });
  return task => ladderHtml(task.hints, levels[task.id] || 0, task.id, !!act);
}

// Help on a quiz or drill question (30 Nov, "hints anywhere it makes sense"): one more level per press, kept on the
// question so a redraw doesn't lose it. A level is { label, run(help) -> html }: run can strike an option out
// (help.ruled) or show the answer (help.reveal), and returns what to say (already escaped). A shown answer isn't
// scored: modules check help.reveal before counting a right pick.
export const newHelp = () => ({ k: 0, said: [], ruled: [], reveal: false });
export function useHelp(help, levels) {
  const l = levels[help.k];
  if (!l) return help;
  help.said.push(l.run(help));
  help.k++;
  return help;
}
export const helpHtml = (help, levels, attr) => `<div class="qh" aria-live="polite">${help.said.map(t => `<p tabindex="-1">${t}</p>`).join("")}${help.k < levels.length ? `<button type="button" class="link-btn qh-btn" ${attr}>${esc(levels[help.k].label)}</button>` : ""}</div>`;
// The two levels most choice questions end with: strike out a wrong option (with why, if a note is given), then
// highlight the answer.
export const ruleOutLevel = (options, answer, note = () => "") => ({ label: "Rule one out", run: h => {
  const o = options.find(x => x !== answer && !h.ruled.includes(x));
  if (o == null || options.length - h.ruled.length <= 2) return "Only two are left. Look again at what the question asks.";
  h.ruled.push(o);
  const n = note(o);
  return `<b>Ruled out:</b> ${esc(o)}.${n ? ` ${esc(n)}` : ""}`;
} });
export const revealLevel = text => ({ label: "Show me the answer", run: h => { h.reveal = true; return `<b>The answer is highlighted.</b> ${text || "Choosing it now won't count towards your score."}`; } });
