// "The outage clock" (14 Dec): the Running a network lesson's Explore view. A burst pipe floods Pellow & Finch's server
// room on Monday at 14:10. Pick how often the order system is backed up and what kind of standby site you keep, and
// see the orders lost (against the RPO) and the time down (against the RTO). The business set RPO 1 hour and RTO
// 4 hours; the cheapest plan that meets both is replication every 15 minutes with a warm site. Simplified: one system,
// round recovery times, and costs shown only as cheaper or dearer. Pure model; tests/outage.test.mjs. mount() draws.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gl = s => (typeof globalThis.PN_gloss === "function" ? globalThis.PN_gloss(String(s ?? "")) : esc(s));

export const FAIL = 14 * 60 + 10;                 // Monday 14:10, in minutes after Monday 00:00
export const TARGETS = { rpo: 60, rto: 240 };     // from the business impact analysis
// every: minutes between copies; at: the first copy of the day (minutes after midnight).
export const BACKUPS = {
  nightly: { label: "Nightly backup", sub: "Once a night at 01:00", every: 1440, at: 60, cost: 1 },
  four: { label: "Every 4 hours", sub: "00:00, 04:00, 08:00, 12:00...", every: 240, at: 0, cost: 2 },
  repl: { label: "Replicate every 15 minutes", sub: "Changes copied to the standby site", every: 15, at: 0, cost: 3 },
};
// restore: minutes from the flood to taking orders again.
export const SITES = {
  cold: { label: "Cold site", sub: "Space, power and network. Kit is bought and set up after the disaster.", restore: 3 * 1440, cost: 1 },
  warm: { label: "Warm site", sub: "Servers ready and waiting. Data is loaded and checked when needed.", restore: 180, cost: 2 },
  hot: { label: "Hot site", sub: "A running copy. Staff switch over in minutes.", restore: 15, cost: 3 },
};
export const TICKS = [[0, "0"], [15, "15 min", "15m"], [60, "1 h"], [240, "4 h"], [1440, "1 day", "1d"], [4320, "3 days", "3d"]];  // [minutes, label, short label for phones]

// Pure: when the last copy before the flood was taken, and the time since.
export function lastCopy(key, fail = FAIL) {
  const b = BACKUPS[key]; if (!b) return null;
  const at = fail >= b.at ? b.at + Math.floor((fail - b.at) / b.every) * b.every : b.at - b.every;
  return { at, lost: fail - at };
}
// Pure: minutes as words. 790 -> "13 h 10 min", 4320 -> "3 days".
export function span(min) {
  if (min >= 1440 && min % 1440 === 0) return `${min / 1440} day${min === 1440 ? "" : "s"}`;
  const h = Math.floor(min / 60), m = min % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ") || "0 min";
}
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Pure: minutes after Monday 00:00 as a clock time ("Monday 17:10"; "Sunday 23:00" for a copy before Monday).
export function clock(min) {
  const d = Math.floor(min / 1440), t = ((min % 1440) + 1440) % 1440;
  return `${DAYS[(d % 7 + 7) % 7]} ${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
// Pure: where a number of minutes sits on the bars, as a percentage (evenly spaced ticks, straight lines between).
export function place(min) {
  const last = TICKS.length - 1;
  if (min <= 0) return 0;
  for (let i = 1; i <= last; i++) {
    const [a] = TICKS[i - 1], [b] = TICKS[i];
    if (min <= b) return ((i - 1) + (min - a) / (b - a)) * 100 / last;
  }
  return 100;
}

export function assess(backup, site) {
  if (!Object.hasOwn(BACKUPS, backup) || !Object.hasOwn(SITES, site)) return null;
  const copy = lastCopy(backup), down = SITES[site].restore;
  const rpoOk = copy.lost <= TARGETS.rpo, rtoOk = down <= TARGETS.rto;
  const cost = BACKUPS[backup].cost + SITES[site].cost;
  const cheapest = Math.min(...plans().filter(p => p.rpoOk && p.rtoOk).map(p => p.cost));
  const hotOnOld = site === "hot" && !rpoOk;
  const verdict = rpoOk && rtoOk
    ? cost === cheapest
      ? { kind: "good", title: "Both targets met, at the lowest cost", text: "That's the job: spend only what the targets need." }
      : { kind: "part", title: "Both targets met, but you're overpaying", text: "A cheaper plan would still meet them. Check which part goes further than the target needs." }
    : { kind: "bad", title: [!rpoOk && "Too many orders lost", !rtoOk && "Down for too long"].filter(Boolean).join(" and "),
      text: hotOnOld ? "A hot site restarts fast, but only with the data it was given: the orders since the last copy are still gone."
        : !rpoOk && !rtoOk ? "Neither target is met. Start with the one that's furthest out." : !rpoOk ? "Copy the data more often." : "Keep a standby site that's readier." };
  const rows = [
    { state: rpoOk ? "good" : "bad", title: `Orders lost: ${span(copy.lost)}`,
      text: `Everything since the last copy at ${clock(copy.at)}. The RPO allows ${span(TARGETS.rpo)}.` },
    { state: rtoOk ? "good" : "bad", title: `Down for: ${span(down)}`,
      text: `Taking orders again on ${clock(FAIL + down)}. The RTO allows ${span(TARGETS.rto)}.` },
    { state: "none", title: `Running cost: ${"£".repeat(cost)}`, text: "From ££ (nightly, cold site) to ££££££ (replication, hot site). You pay it every month, disaster or not." },
  ];
  return { lost: copy.lost, down, rpoOk, rtoOk, cost, verdict, rows };
}
// Pure: every plan, scored (for the verdict and for the tests).
export function plans() {
  const out = [];
  for (const b of Object.keys(BACKUPS)) for (const s of Object.keys(SITES)) {
    const lost = lastCopy(b).lost, down = SITES[s].restore;
    out.push({ backup: b, site: s, rpoOk: lost <= TARGETS.rpo, rtoOk: down <= TARGETS.rto, cost: BACKUPS[b].cost + SITES[s].cost });
  }
  return out;
}
export const BEST = { backup: "repl", site: "warm" };

const bar = (label, min, target, ok, key) => `<div class="ox-bar">
    <p class="ox-h"><b>${esc(label)}</b> <span class="ox-v ${ok ? "good" : "bad"}">${esc(span(min))}</span></p>
    <div class="ox-track" role="img" aria-label="${esc(`${label}: ${span(min)}, target ${span(target)}`)}">
      <span class="ox-fill ${ok ? "good" : "bad"}" style="width:${place(min).toFixed(1)}%"></span>
      <span class="ox-target" style="left:${place(target).toFixed(1)}%"><span>${esc(key)} ${esc(span(target))}</span></span>
    </div>
    <div class="ox-ticks" aria-hidden="true">${TICKS.map(([m, t, sh], i) => `<span style="left:${place(m).toFixed(1)}%"${i === 0 ? ' class="first"' : i === TICKS.length - 1 ? ' class="last"' : ""}>${sh ? `<span class="ox-long">${esc(t)}</span><span class="ox-short">${esc(sh)}</span>` : esc(t)}</span>`).join("")}</div>
  </div>`;

export function mount(el, { head = true } = {}) {
  const pick = { backup: "nightly", site: "cold" };
  const group = (name, label, list) => `<section class="ox-opts" aria-labelledby="ox-h-${name}"><h3 class="eyebrow" id="ox-h-${name}">${esc(label)}</h3>
    <div class="xc-list" role="radiogroup" aria-labelledby="ox-h-${name}">${Object.entries(list).map(([k, o]) => `<button type="button" class="xc-o ox-o" role="radio" data-ox="${name}" data-k="${esc(k)}" aria-checked="false"><span class="ox-dot" aria-hidden="true"></span><span><b>${esc(o.label)}</b><span class="xc-sub">${esc(o.sub)}</span><span class="ox-cost" aria-label="cost ${o.cost} of 3">${"£".repeat(o.cost)}</span></span></button>`).join("")}</div></section>`;
  el.innerHTML = `<figure class="xpl xc ox">
    ${head ? `<div class="xpl-head"><div class="eyebrow">Explore</div><b>The outage clock</b></div>` : ""}
    <p class="xc-brief">${gl(`A burst pipe floods Pellow & Finch's server room on ${clock(FAIL)}. The business can lose at most ${span(TARGETS.rpo)} of orders (its RPO) and be down at most ${span(TARGETS.rto)} (its RTO). Which plan did they have?`)}</p>
    <div class="ox-pic"></div>
    <div class="xc-grid">
      <section class="xc-out" aria-live="polite" aria-label="What happens"></section>
      <div class="ox-side">${group("backup", "How often data is copied", BACKUPS)}${group("site", "Where you recover", SITES)}
        <div class="row xc-acts"><button type="button" class="btn ghost sm" data-oxbest>Show me a good plan</button></div></div>
    </div>
    <p class="muted xpl-foot">Simplified: one system, round recovery times, and costs shown only as cheaper or dearer. Real plans also test that the copies restore.</p>
  </figure>`;
  const q = s => el.querySelector(s);
  let praised = false;
  const paint = () => {
    const r = assess(pick.backup, pick.site);
    el.querySelectorAll("[data-ox]").forEach(b => b.setAttribute("aria-checked", String(pick[b.dataset.ox] === b.dataset.k)));
    q(".ox-pic").innerHTML = bar("Orders lost", r.lost, TARGETS.rpo, r.rpoOk, "RPO") + bar("Time down", r.down, TARGETS.rto, r.rtoOk, "RTO");
    q(".xc-out").innerHTML = `<p class="xc-verdict ${r.verdict.kind}"><b>${esc(r.verdict.title)}.</b> ${gl(r.verdict.text)}</p>
      <ul class="xc-rows">${r.rows.map(x => `<li class="xc-row ${x.state}"><span class="xc-mark" aria-hidden="true">${{ good: "✓", bad: "✗", none: "–" }[x.state]}</span><span><b>${esc(x.title)}</b><span class="sr-only"> (${{ good: "within target", bad: "over target", none: "" }[x.state]})</span> ${gl(x.text)}</span></li>`).join("")}</ul>`;
    if (r.verdict.kind === "good" && !praised && typeof globalThis.PN_patch === "function") { praised = true; globalThis.PN_patch("Targets first, then the cheapest way to meet them. That's disaster recovery planning."); }
  };
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-ox],[data-oxbest]"); if (!t) return;
    if (t.dataset.ox) pick[t.dataset.ox] = t.dataset.k; else Object.assign(pick, BEST);
    paint(); if (t.dataset.ox) t.focus();
  });
  // Arrow keys move within a radio group, as a radio group should.
  el.addEventListener("keydown", e => {
    const t = e.target.closest("[data-ox]"); if (!t || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
    const all = [...el.querySelectorAll(`[data-ox="${t.dataset.ox}"]`)], i = all.indexOf(t), n = all[(i + (/Up|Left/.test(e.key) ? -1 : 1) + all.length) % all.length];
    e.preventDefault(); pick[t.dataset.ox] = n.dataset.k; paint(); n.focus();
  });
  paint();
  return { assess: () => assess(pick.backup, pick.site) };
}
