// A shared "pick and see" Explore view (11 Dec) for lessons whose See it was only cards. Each model is pure and tested
// (static/js/explore/*.js): scenarios to choose between, options to tick (optionally up to a budget), and
// assess(scenario, picks) returning { rows: [{ state, title, text }], verdict: { kind, title, text }, picture? }, or a
// `grid(scenario, picksByScenario)` spec drawn by gridHtml above the results.
// state is good | part | bad | none (no effect); kind is good | part | bad. Results update as you tick; "Show me a good plan" ticks model.best(scenario).
// A `shared` model keeps one set of picks for every scenario and shows a tally of them all; otherwise each scenario
// keeps its own picks. This file only draws.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gl = s => (typeof globalThis.PN_gloss === "function" ? globalThis.PN_gloss(String(s ?? "")) : esc(s));  // PN_gloss escapes its input

// Keep only real option keys, once each, within the budget: picks may come from a click handler or a test.
export function cleanPicks(model, picks) {
  const out = [];
  for (const k of picks || []) if (Object.hasOwn(model.options, k) && !out.includes(k)) out.push(k);
  return model.budget ? out.slice(0, model.budget) : out;
}

// A coverage grid (15 Dec) for views whose answer is a pattern across options or scenarios (frameworks against needs,
// duties against incidents). spec { caption, cols: [{ label, title?, on? }], rows: [{ label, cells: [{ v, mine? }] }],
// key: [[v, words]] }; a column's `tiny` label replaces its label on phones (screen readers keep the full one); v is full | part | no | hidden | heavy | fit. A real table, so it reads row by row.
const CELL = { full: "meets it", part: "partly", no: "doesn't apply", hidden: "not shown yet", heavy: "a poor fit", fit: "fine" };
export function gridHtml(g) {
  const say = (v, mine) => `${(g.words && g.words[v]) || CELL[v] || ""}${mine ? ", you ticked this" : ""}`;
  const cell = c => `<td class="xg-td${c.mine ? " mine" : ""}"><span class="xg-c ${esc(c.v)}" aria-hidden="true"></span><span class="sr-only">${esc(say(c.v, c.mine))}</span></td>`;
  return `<div class="xg"><table class="xg-t"><caption>${esc(g.caption)}</caption>
    <thead><tr><td></td>${g.cols.map(c => `<th scope="col" class="${c.on ? "on" : ""}"${c.title ? ` title="${esc(c.title)}"` : ""}>${c.tiny ? `<span class="xg-wide">${esc(c.label)}</span><span class="xg-tiny" aria-hidden="true">${esc(c.tiny)}</span>` : esc(c.label)}</th>`).join("")}</tr></thead>
    <tbody>${g.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${r.cells.map(cell).join("")}</tr>`).join("")}</tbody></table>
    ${g.key ? `<p class="xg-key" aria-hidden="true">${g.key.map(([v, w]) => `<span><span class="xg-c ${esc(v)}"></span>${esc(w)}</span>`).join("")}</p>` : ""}</div>`;
}

export function mountChooser(el, model, { head = true } = {}) {
  const keys = Object.keys(model.scenarios);
  let shown = keys[0], praised = false;
  const picks = {};
  const get = () => picks[model.shared ? "_" : shown] || (picks[model.shared ? "_" : shown] = new Set());
  el.innerHTML = `<figure class="xpl xc xc-${esc(model.kind)}">
    ${head ? `<div class="xpl-head"><div class="eyebrow">Explore</div><b>${esc(model.title)}</b></div>` : ""}
    <p class="xc-brief">${gl(model.brief)}</p>
    ${keys.length > 1 ? `<div class="row xc-scen" role="group" aria-label="${esc(model.scenarioLabel)}">${keys.map(k => `<button type="button" class="chip" data-xs="${esc(k)}" aria-pressed="${k === shown}">${esc(model.scenarios[k].label)}</button>`).join("")}</div>` : ""}
    <p class="xc-about"></p>
    <div class="xc-pic"></div>
    <div class="xc-grid">
      <section class="xc-out" aria-live="polite" aria-label="What happens"></section>
      <section class="xc-opts" aria-labelledby="xc-h-${esc(model.kind)}"><h3 class="eyebrow" id="xc-h-${esc(model.kind)}">${esc(model.optionsLabel)} <span class="xc-count"></span></h3>
        <div class="xc-list" role="group" aria-label="${esc(model.optionsLabel)}">${Object.entries(model.options).map(([k, o]) => `<button type="button" class="xc-o" data-xo="${esc(k)}" aria-pressed="false"><span class="ai-box" aria-hidden="true"></span><span><b>${esc(o.label)}</b>${o.sub ? `<span class="xc-sub">${esc(o.sub)}</span>` : ""}</span></button>`).join("")}</div>
        <div class="row xc-acts"><button type="button" class="btn ghost sm" data-xbest>Show me a good plan</button><button type="button" class="btn ghost sm" data-xclear>Start again</button></div>
      </section>
    </div>
    ${model.foot ? `<p class="muted xpl-foot">${esc(model.foot)}</p>` : ""}
  </figure>`;
  const q = s => el.querySelector(s);
  const paint = () => {
    const set = get(), list = [...set], r = model.assess(shown, list);
    q(".xc-about").innerHTML = gl(model.scenarios[shown].about);
    el.querySelectorAll("[data-xs]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.xs === shown)));
    el.querySelectorAll("[data-xo]").forEach(b => { const on = set.has(b.dataset.xo); b.setAttribute("aria-pressed", String(on)); b.disabled = !on && !!model.budget && set.size >= model.budget; });
    q(".xc-count").textContent = model.budget ? `${set.size} of ${model.budget}` : set.size ? `${set.size} picked` : "";
    const tally = model.shared && keys.length > 1 ? `<div class="xc-tally" role="group" aria-label="Every case with this plan">${keys.map(k => { const v = model.assess(k, list).verdict; return `<button type="button" class="xc-res ${v.kind}" data-xs="${esc(k)}" aria-pressed="${k === shown}"><span class="eyebrow">${esc(model.scenarios[k].label)}</span><b>${esc(v.title)}</b></button>`; }).join("")}</div>` : "";
    const all = model.grid ? Object.fromEntries(keys.map(k => [k, [...(picks[model.shared ? "_" : k] || [])]])) : null;
    q(".xc-pic").innerHTML = r.picture || (model.grid ? gridHtml(model.grid(shown, all)) : "");
    q(".xc-out").innerHTML = `<p class="xc-verdict ${r.verdict.kind}"><b>${esc(r.verdict.title)}.</b> ${gl(r.verdict.text)}</p>
      <ul class="xc-rows">${r.rows.map(x => `<li class="xc-row ${x.state}"><span class="xc-mark" aria-hidden="true">${{ good: "✓", part: "~", bad: "✗", none: "–" }[x.state] || ""}</span><span><b>${esc(x.title)}</b><span class="sr-only"> (${{ good: "fine", part: "partly", bad: "problem", none: "no effect" }[x.state]})</span> ${gl(x.text)}</span></li>`).join("")}</ul>
      ${tally}`;
    const ok = v => (model.passKinds || ["good"]).includes(v.kind);
    const won = model.shared ? keys.every(k => ok(model.assess(k, list).verdict)) : ok(r.verdict);
    if (won && model.praise && !praised && typeof globalThis.PN_patch === "function") { praised = true; globalThis.PN_patch(model.praise); }
  };
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-xs],[data-xo],[data-xbest],[data-xclear]"); if (!t || t.disabled) return;
    const set = get();
    if (t.dataset.xs) shown = t.dataset.xs;
    else if (t.dataset.xo) { const k = t.dataset.xo; if (set.has(k)) set.delete(k); else if (!model.budget || set.size < model.budget) set.add(k); }
    else if (t.hasAttribute("data-xbest")) { set.clear(); for (const k of model.best(shown)) set.add(k); }
    else if (t.hasAttribute("data-xclear")) set.clear();
    paint();
    // The pressed button is kept, but its attributes change: keep focus on it, or on its twin in the tally/chips.
    const sel = t.dataset.xs ? `${t.closest(".xc-tally") ? ".xc-tally " : ".xc-scen "}[data-xs="${t.dataset.xs}"]` : null;
    if (sel) el.querySelector(sel)?.focus();
  });
  paint();
  return { pick: k => { get().add(k); paint(); }, assess: () => model.assess(shown, [...get()]) };
}
