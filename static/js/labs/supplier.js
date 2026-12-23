// "Who gets the payroll?" (23 Dec): choosing a supplier, start to finish. Pellow & Finch wants another company to run its
// payroll. Pick the right kind of request, ask three bidders for proof, rule two out on what they sent back, then write
// the contract and live with it for a year. Pure rules (ruleOut, runYear, judge) are tested in tests/supplier.test.mjs.
import { esc, headHtml, tasksHtml, realHtml, saidHtml, objectives } from "./labkit.js";

export const BIDDERS = { tallis: { name: "Tallis Pay", price: "£310 a month" }, merrow: { name: "Merrow Payroll", price: "£420 a month" }, corbel: { name: "Corbel People", price: "£395 a month" } };

export const REQUESTS = {
  rfi: { label: "RFI: request for information", right: false, text: "An RFI asks what's out there, early on. You already know what you need, so you'd get brochures back." },
  rfp: { label: "RFP: request for proposal", right: true, text: "An RFP says what you need and asks each firm how it would do it, how it would keep it safe and what it costs. You can compare more than the price." },
  rfq: { label: "RFQ: request for quotation", right: false, text: "An RFQ asks for a price for an exact list. You'd get three prices and no idea how anyone looks after payslips." },
};

// What you can ask. Each answer: a (what they sent), v ok | fix (put it in the contract) | out (a reason to rule them
// out) | empty (tells you nothing), and why (shown when you use it to rule the bidder out).
const A = (a, v, why) => ({ a, v, why });
export const ASKS = {
  promise: { q: "Is your service secure?", proof: false, tallis: A("Yes. Security is our top priority.", "empty", "Everyone says this."), merrow: A("Yes. We take it very seriously.", "empty", "Everyone says this."), corbel: A("Yes, fully secure.", "empty", "Everyone says this.") },
  cert: { q: "Send your ISO 27001 certificate, with its scope", proof: true,
    tallis: A("Certified. Scope: the sales office in Leeds.", "out", "The certificate is real, but it covers the sales office. The payroll service you'd be buying isn't in it."),
    merrow: A("Certified. Scope: the payroll platform and its support team.", "ok", "That scope covers what you're buying."), corbel: A("Certified. Scope: the payroll platform.", "ok", "That scope covers what you're buying.") },
  report: { q: "Send an independent report on your controls", proof: true,
    tallis: A("None yet. Happy to fill in a questionnaire.", "out", "A questionnaire is their own word for it. Nobody outside Tallis has checked the service."),
    merrow: A("SOC 2 Type 2, covering the last 12 months.", "ok", "Type 2 means an auditor watched the controls work over time."), corbel: A("SOC 2 Type 1, dated March.", "fix", "Type 1 only looks at one day. It's weaker than Type 2, but you could ask for a Type 2 in the contract.") },
  pentest: { q: "Send a summary of your last penetration test", proof: true,
    tallis: A("The first one is planned for next year.", "out", "They'd hold 84 people's bank details in a service nobody has tested."),
    merrow: A("August. Two medium findings, fixed and retested.", "ok", "Findings are normal. Fixing and retesting them is what you want to see."), corbel: A("June. No high findings left open.", "ok", "Recent, and the worst findings are closed.") },
  data: { q: "Where is our data kept, and who else handles it?", proof: true,
    tallis: A("In the UK, with one hosting company.", "ok", "A clear answer, and nothing against them."), merrow: A("In the UK, with one named hosting company.", "ok", "A clear answer, and nothing against them."), corbel: A("In the UK and Ireland, with two named companies.", "ok", "A clear answer. The UK accepts that EU countries protect data well enough.") },
  owner: { q: "Who owns the company?", proof: true,
    tallis: A("Its two founders.", "ok", "No link to you."), merrow: A("Its staff, through a trust.", "ok", "No link to you."),
    corbel: A("40% belongs to the brother of your finance director.", "out", "That's a conflict of interest. Your finance director is scoring these bids and hasn't said so. Nobody could trust the result, so Corbel can't win this round.") },
  breach: { q: "How soon would you tell us about a breach?", proof: true,
    tallis: A("As soon as we can.", "fix", "Vague, but a contract could set a time."), merrow: A("Within five working days.", "fix", "Too slow, but a contract can set a shorter time."), corbel: A("Within 24 hours.", "ok", "Fast enough for you to act.") },
  exit: { q: "How do we get our data back if we leave?", proof: true,
    tallis: A("As CSV files, on request.", "ok", "Any other system could read that."), merrow: A("In our own file format.", "fix", "That's lock-in: leaving would be hard. A contract can ask for an open format."), corbel: A("As CSV files, on request.", "ok", "Any other system could read that.") },
};
export const PROOF = Object.keys(ASKS).filter(k => ASKS[k].proof);
export const WINNER = "merrow";

// Use an answer as the reason to rule a bidder out.
export function ruleOut(bidder, ask) {
  if (!Object.hasOwn(BIDDERS, bidder) || !Object.hasOwn(ASKS, ask)) return null;
  const c = ASKS[ask][bidder];
  if (c.v === "out") return { right: true, kind: "good", title: `${BIDDERS[bidder].name} is out.`, text: c.why };
  return { right: false, kind: c.v === "fix" ? "part" : "bad", title: c.v === "fix" ? "A weakness, but not the end." : "That doesn't rule them out.", text: c.why };
}

export const CLAUSES = {
  sla: { label: "Service level agreement", sub: "Staff paid by 17:00 on payday, or we get money back", month: "March" },
  never: { label: "A promise never to be breached", sub: "Merrow guarantees perfect security" },
  notice: { label: "Breach notice within 24 hours", sub: "A named person rings us, day or night", month: "June" },
  audit: { label: "Right to audit", sub: "We can ask for fresh proof every year, or inspect", month: "September" },
  blame: { label: "Merrow takes on all our data protection duties", sub: "If anything goes wrong, it's their problem" },
  subs: { label: "No new subcontractors without asking us", sub: "30 days' notice, and we can object", month: "November" },
  exit: { label: "Clean exit", sub: "Our data back as CSV, then deleted and confirmed", month: "February" },
};
export const YEAR = [
  { by: "sla", what: "The payroll system is down on payday.", good: "Merrow switches to its backup process. Staff are paid by 17:00, and you get money back.", bad: "Merrow says sorry. Staff are paid two days late, and nothing in the contract says that's wrong." },
  { by: "notice", what: "An attacker reads 84 payslips at Merrow.", good: "Merrow rings within a day. You warn your staff, and report it to the ICO inside the 72 hours you have from finding out.", bad: "You hear five working days later. Your staff's bank details were out there all week and nobody warned them." },
  { by: "audit", what: "Merrow's SOC 2 report runs out.", good: "You ask for the new one. It arrives, with one new finding that you follow up.", bad: "Merrow says its reports are confidential. You're relying on last year's proof." },
  { by: "subs", what: "Merrow wants to move to cheaper hosting abroad.", good: "You get 30 days' notice, ask where the data would go, and object. It stays in the UK.", bad: "The data moved last month. You find out from a line in a newsletter." },
  { by: "exit", what: "You decide to leave.", good: "You get CSV files the new firm can read, and written confirmation that Merrow's copies are deleted.", bad: "Your records come in a format nobody else can open. You stay another year." },
];
const TRAPS = {
  never: "No firm can promise that, and it does nothing on the day. Ask for what happens when there is a breach.",
  blame: "You can hand over the work, not the responsibility. Under UK GDPR you're still the controller, and your staff will still come to you.",
};
export function runYear(clauses) {
  const has = new Set((clauses || []).filter(k => Object.hasOwn(CLAUSES, k)));
  const rows = YEAR.map(y => ({ by: y.by, month: CLAUSES[y.by].month, what: y.what, ok: has.has(y.by), text: has.has(y.by) ? y.good : y.bad }));
  const traps = Object.keys(TRAPS).filter(k => has.has(k)).map(k => ({ id: k, title: CLAUSES[k].label, text: TRAPS[k] }));
  return { rows, traps, covered: rows.filter(r => r.ok).length, clean: rows.every(r => r.ok) && !traps.length };
}

export function judge({ request = null, asked = [], out = [], year = null } = {}) {
  return { request: request === "rfp", ask: PROOF.every(k => asked.includes(k)), rule: ["tallis", "corbel"].every(b => out.includes(b)), year: !!year?.clean };
}

export function mount(root, lab, { solved = [], onPart, onComplete, backHref, backLabel } = {}) {
  const s = { request: null, asked: [], out: [], clauses: [], year: null };
  let said = {};
  root.innerHTML = `<div class="dl-lab">${headHtml(lab, "Experiment", { backHref, backLabel })}
    <div class="dl-grid"><div class="dl-main" id="sp-main"></div>${tasksHtml}</div>${realHtml(lab)}</div>`;
  const $ = q => root.querySelector(q);
  // Coming back to a half-finished lab: earlier steps count, so their panels open with their results in place.
  if (solved.includes("request")) s.request = "rfp";
  if (solved.includes("ask")) s.asked = Object.keys(ASKS).filter(k => ASKS[k].proof);
  if (solved.includes("rule")) s.out = ["tallis", "corbel"];
  const obj = objectives(root, lab, { solved, onPart, onComplete, cheer: "Proof first, then paper. That's a supplier you can live with.",
    act: id => {
      if (id === "ask") { s.asked = PROOF.slice(0, -1); draw(); $(`[data-ask="${PROOF.at(-1)}"]`)?.focus(); }
      else if (id === "request") $('[data-req="rfp"]')?.focus();
      else if (id === "rule") { if (!s.out.includes("tallis")) $('[data-cell="tallis:cert"]')?.focus(); else $('[data-cell="corbel:owner"]')?.focus(); }
      else { s.clauses = YEAR.map(y => y.by); s.year = null; draw(); $("#sp-go")?.focus(); }
    } });
  const opt = (attr, id, o, on) => `<button type="button" class="dl-opt" data-${attr}="${id}" aria-pressed="${on}"><b>${esc(o.label)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ""}</button>`;
  const table = () => {
    const open = judge(s).ask;
    return `<div class="sp-table"><div class="sp-row sp-top"><span></span>${Object.entries(BIDDERS).map(([k, b]) => `<div class="sp-bid ${s.out.includes(k) ? "out" : ""}"><b>${esc(b.name)}</b><span>${esc(b.price)}</span>${s.out.includes(k) ? "<em>Ruled out</em>" : ""}</div>`).join("")}</div>
      ${s.asked.map(k => `<div class="sp-row"><h3>${esc(ASKS[k].q)}</h3>${Object.entries(BIDDERS).map(([b, d]) => { const gone = s.out.includes(b), c = ASKS[k][b];
        const body = `<span class="sp-who">${esc(d.name)}</span>${esc(c.a)}`;
        return open && !gone && !judge(s).rule ? `<button type="button" class="sp-cell" data-cell="${b}:${k}" aria-label="${esc(d.name)}: ${esc(c.a)} Rule them out on this">${body}</button>` : `<div class="sp-cell ${gone ? "gone" : ""}">${body}</div>`; }).join("")}</div>`).join("")}</div>`;
  };
  const draw = () => {
    const j = judge(s);
    $("#sp-main").innerHTML = `<section class="panel" aria-labelledby="sp-1"><h2 id="sp-1">1. Ask the market</h2>
        <p class="muted">You know what you need: payroll for 84 staff, run by someone else. You want firms to say how they'd do it, keep it safe and what it costs. What do you send out?</p>
        <div class="dl-pick dl-three">${Object.entries(REQUESTS).map(([k, r]) => opt("req", k, r, s.request === k)).join("")}</div>
        ${s.request ? saidHtml({ kind: j.request ? "good" : "bad", title: j.request ? "Three firms reply." : "Not this time.", text: REQUESTS[s.request].text }) : ""}</section>
      ${j.request ? `<section class="panel" aria-labelledby="sp-2"><h2 id="sp-2">2. Ask for proof</h2><p class="muted">${j.rule ? "Merrow Payroll is the only firm left." : j.ask ? "Now rule two firms out. Press the answer that should end their bid." : "Each question goes to all three firms. Ask for things they have to show you."}</p>
        ${Object.keys(ASKS).some(k => !s.asked.includes(k)) && !j.ask ? `<div class="sp-asks" role="group" aria-label="Questions to ask">${Object.entries(ASKS).filter(([k]) => !s.asked.includes(k)).map(([k, a]) => `<button type="button" class="chip" data-ask="${k}">${esc(a.q)}</button>`).join("")}</div>` : ""}
        ${said.ask ? saidHtml(said.ask) : ""}${said.rule ? saidHtml(said.rule) : ""}${!s.asked.length ? "" : j.rule ? `<details class="tbl"><summary>What the three firms sent</summary>${table()}</details>` : table()}</section>` : ""}
      ${j.rule ? `<section class="panel" aria-labelledby="sp-3"><h2 id="sp-3">3. Write the contract</h2><p class="muted">Merrow isn't perfect: it's slow to report a breach and hard to leave. Choose what goes in the contract, then live with it for a year.</p>
        <div class="dl-pick dl-two">${Object.entries(CLAUSES).map(([k, c]) => opt("clause", k, c, s.clauses.includes(k))).join("")}</div>
        <div class="row dl-go"><button type="button" class="btn brand" id="sp-go">Sign it and run the year</button></div>
        <div aria-live="polite">${s.year ? `${saidHtml(s.year.clean ? { kind: "good", title: "Five problems, five answers.", text: "The problems still happened. The contract decided who had to do what, and by when." } : { kind: "part", title: `${s.year.covered} of 5 covered.`, text: "Change the contract and run the year again." })}
          <ol class="dl-log">${s.year.rows.map(r => `<li class="${r.ok ? "ok" : "harm"}"><span class="mono">${esc(r.month)}</span><div><b>${esc(r.what)}</b><p>${esc(r.text)}</p></div><em>${r.ok ? "Covered" : "Not covered"}</em></li>`).join("")}${s.year.traps.map(t => `<li class="false"><span class="mono">Any time</span><div><b>${esc(t.title)}</b><p>${esc(t.text)}</p></div><em>No help</em></li>`).join("")}</ol>` : ""}</div></section>` : ""}`;
  };
  root.addEventListener("click", e => {
    const t = e.target.closest("[data-req],[data-ask],[data-cell],[data-clause],#sp-go"); if (!t) return;
    let focus = null;
    if (t.dataset.req) { if (!judge(s).request) s.request = t.dataset.req; focus = `[data-req="${t.dataset.req}"]`; }
    else if (t.dataset.ask) {
      const k = t.dataset.ask; s.asked.push(k);
      said = { ask: ASKS[k].proof ? null : { kind: "bad", title: "Three firms, one answer.", text: "Everyone says yes. Ask for something an outsider has checked, or something they'd have to show you." } };
      focus = judge(s).ask ? "[data-cell]" : "[data-ask]";
    } else if (t.dataset.cell) {
      const [b, k] = t.dataset.cell.split(":"), r = ruleOut(b, k); said = { rule: r };
      if (r.right && !s.out.includes(b)) s.out.push(b);
      focus = r.right ? (judge(s).rule ? "[data-clause]" : "[data-cell]") : `[data-cell="${t.dataset.cell}"]`;
    } else if (t.dataset.clause) { const k = t.dataset.clause; s.clauses = s.clauses.includes(k) ? s.clauses.filter(x => x !== k) : [...s.clauses, k]; s.year = null; focus = `[data-clause="${k}"]`; }
    else { s.year = runYear(s.clauses); focus = "#sp-go"; }
    draw(); obj.check(judge(s)); $(focus)?.focus({ preventScroll: true });
  });
  draw(); obj.draw();
}
