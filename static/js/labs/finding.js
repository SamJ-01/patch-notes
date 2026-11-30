// "Write the finding" (29 Nov; course weeks 10 and 15: documenting, report components, findings and remediation, risk
// scoring, client debrief). The evidence from a test of Wrenfield & Co's API (the flaw from "Talk to the API", found
// with two test accounts the client supplied) becomes a finding: title, what's affected, a CVSS 3.1 vector, impact for a
// business reader, steps to reproduce in order, the fix and how to handle the evidence. A report preview fills in as
// you choose, and a gauge swings to the score. Then the client's IT lead asks three questions in the debrief.
// Pure rules (cvss31, severity, judge) are tested in tests/finding.test.mjs; mount() draws.

import { hintLadder } from "./hints.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// CVSS 3.1 base score, from FIRST's specification (section 7 and appendix A's Roundup).
const W = { AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }, AC: { L: 0.77, H: 0.44 }, UI: { N: 0.85, R: 0.62 }, CIA: { H: 0.56, L: 0.22, N: 0 } };
const roundup = x => { const i = Math.round(x * 100000); return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10; };
export function cvss31(vector) {
  const m = Object.fromEntries(String(vector).replace(/^CVSS:3\.1\//, "").split("/").map(p => p.split(":")));
  const changed = m.S === "C";
  const pr = { N: 0.85, L: changed ? 0.68 : 0.62, H: changed ? 0.5 : 0.27 }[m.PR];
  const iss = 1 - (1 - W.CIA[m.C]) * (1 - W.CIA[m.I]) * (1 - W.CIA[m.A]);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
  const exploit = 8.22 * W.AV[m.AV] * W.AC[m.AC] * pr * W.UI[m.UI];
  if (impact <= 0) return 0;
  return roundup(Math.min(changed ? 1.08 * (impact + exploit) : impact + exploit, 10));
}
export const severity = s => s === 0 ? "None" : s < 4 ? "Low" : s < 7 ? "Medium" : s < 9 ? "High" : "Critical";

export const EVIDENCE = `GET /api/v1/orders/5002 HTTP/1.1
Host: api.wrenfield.example
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAxIn0.mR3v…  (test account pt-a)

HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"id": 5002, "customer_id": 9002, "status": "processing",
 "delivery": {"name": "Test Customer B", "address": "1 Test Street, Fernhollow",
              "postcode": "ZZ9 9ZZ", "phone": "07700 900123"},
 "card_last4": "0005"}`;
export const NOTES = "Tested 21 Nov 2026 with the two test accounts Wrenfield supplied: pt-a owns orders 5001 and 5003, pt-b owns 5002. Signed in as pt-a, every order from 5000 to 5100 came back. Order IDs run in sequence; the live shop holds about 38,000 orders. Nothing was changed: the endpoint only reads.";

// Each part of the finding: one right option, the rest with a note on why not. why: shown once it's right.
export const FIELDS = [
  { id: "title", label: "Title", options: [
    { text: "Any customer can read other customers' orders (broken object level authorisation)", right: true },
    { text: "IDOR", note: "A bare acronym tells a reader nothing. The title should say what someone could do." },
    { text: "Critical: the API has been hacked", note: "Nobody has been hacked: this is a test finding. Overstating it costs you the client's trust." },
    { text: "Orders endpoint returns 200 for ID 5002", note: "That's the evidence, not the finding: say what it lets someone do." },
  ], why: "Lead with what an attacker could do, in words a manager understands; the technical name can follow in brackets." },
  { id: "affected", label: "Affected", options: [
    { text: "GET /api/v1/orders/{id} on api.wrenfield.example", right: true },
    { text: "The whole Wrenfield website", note: "Too vague: the developers need to know exactly which endpoint to fix and re-test." },
    { text: "Order 5002", note: "That's one example. Every order ID is affected." },
  ], why: "Name the host and endpoint exactly, so the fix and the re-test hit the same thing." },
  { id: "vector", label: "CVSS 3.1 vector", options: [
    { text: "AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N", right: true },
    { text: "AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N", note: "PR:N means no account needed. Here you must be signed in as a customer: PR:L." },
    { text: "AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N", note: "I:H means data can be changed. The endpoint only reads: I:N." },
    { text: "AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N", note: "C:L is for a little, limited information. Every customer's personal details is High: C:H." },
  ], why: "6.5, Medium. Score the flaw as tested, then give your own risk call too: many testers would rate this High for the business because of the number of customers, and say why." },
  { id: "impact", label: "Impact (for the business)", options: [
    { text: "Any signed-in customer can read any other customer's name, address, phone number and the last four digits of their card by changing one number in a request. Order IDs run in sequence, so all of the shop's 38,000 orders could be read in minutes. This is personal data under UK GDPR.", right: true },
    { text: "Broken object level authorisation (OWASP API1:2023) via direct object reference on the orders resource.", note: "Accurate, but written for testers. The impact is for the people who decide and pay for the fix." },
    { text: "Attackers can take over every account and steal all card numbers.", note: "Overstated: it reads orders, it doesn't take over accounts, and only the last four card digits show." },
    { text: "Customers might occasionally see an order that isn't theirs.", note: "Understated: anyone can read every order on purpose, not by accident." },
  ], why: "Say who could do what, to how many, and why it matters (here, UK GDPR), with no jargon and no exaggeration." },
  { id: "fix", label: "Remediation", options: [
    { text: "On every request, check the order belongs to the signed-in customer and answer 404 if not. Add an automated test for it, and check the other /api/v1 endpoints for the same mistake.", right: true },
    { text: "Change order IDs to random UUIDs.", note: "Harder to guess, but anyone who learns an ID can still read the order. Worth doing as well, not instead." },
    { text: "Put a web application firewall in front of the API.", note: "A firewall can't know who owns an order. The check belongs in the code." },
    { text: "Rate-limit the orders endpoint.", note: "That slows a mass download, but one request still leaks one customer." },
  ], why: "Fix the cause (the missing ownership check), prove it with a test, and look for the same pattern elsewhere." },
  { id: "redact", label: "The evidence in the report", options: [
    { text: "Include the request and response, with the token cut short and personal details masked", right: true },
    { text: "Include the full token so the developers can reproduce it", note: "A report gets forwarded. A full token is a live key: cut it short, and tell them how to get their own." },
    { text: "Leave the evidence out to keep the report short", note: "Without evidence the developers can't reproduce it and the finding can be disputed." },
  ], why: "Evidence proves the finding; masking keeps the report from becoming a leak itself, even with test data." },
];
export const STEPS = [
  "Sign in to the shop as test account pt-a.",
  "List pt-a's orders with GET /api/v1/orders and note the IDs (5001 and 5003).",
  "Send GET /api/v1/orders/5002, an order belonging to test account pt-b, with pt-a's token.",
  "The API answers 200 OK with pt-b's name, address, phone number and card digits.",
];
export const START_ORDER = [2, 0, 3, 1];
export const DEBRIEF = [
  { q: "Has anyone actually used this?", options: [
    { text: "Testing can't tell us. Your API logs can: look for one account asking for many order IDs it doesn't own, back to when the endpoint went live.", right: true },
    { text: "No, we'd have seen it.", note: "A tester only sees their own traffic, and only during the test." },
    { text: "Almost certainly, yes.", note: "There's no evidence for that. Say what would show it instead of guessing." },
  ] },
  { q: "How quickly do we need to fix it?", options: [
    { text: "Before anything else in the report: it exposes customer data today and the fix is a small code change. We'll re-test as soon as it's live.", right: true },
    { text: "In your next quarterly release is fine.", note: "Three months of every customer's data being readable is too long for a small fix." },
    { text: "Take the shop offline until it's fixed.", note: "Out of proportion when a small fix can ship today, and closing the shop is the client's call, not the tester's." },
  ] },
  { q: "Do we have to report this to anyone?", options: [
    { text: "If your logs show someone read other customers' data, that's a personal data breach and you'd have 72 hours from becoming aware to tell the ICO. Your data protection lead decides, with the facts; we're not your lawyers.", right: true },
    { text: "No, it's only a test finding.", note: "The finding alone isn't reportable, but evidence of real access would be. Check the logs first." },
    { text: "Yes, report it to the ICO today.", note: "That depends on whether a breach happened, and it's their data protection lead's decision, not yours." },
  ] },
];

export const VECTOR = FIELDS.find(f => f.id === "vector").options.find(o => o.right).text;
const isRight = (f, i) => i !== undefined && !!f.options[i]?.right;
// answers: { fieldId: optionIndex }, order: [step indexes as arranged], replies: [optionIndex per debrief question].
export function judge(answers, order, replies) {
  const ok = id => isRight(FIELDS.find(f => f.id === id), answers[id]);
  return {
    title: ok("title") && ok("affected"),
    score: ok("vector"),
    impact: ok("impact"),
    steps: order.every((s, i) => s === i),
    fix: ok("fix") && ok("redact"),
    debrief: DEBRIEF.every((d, i) => d.options[replies[i]]?.right),
  };
}

// The guided route (30 Nov): which fields each objective needs. "Do this step for me" fills all but the last and points at
// the right choice for that one; puts the steps in order bar one swap; answers the debrief up to its last question. The
// learner always makes the final press. Pure helpers; tested to meet each objective.
export const TASK_FIELDS = { title: ["title", "affected"], score: ["vector"], impact: ["impact"], fix: ["fix", "redact"] };
export const rightIndex = id => FIELDS.find(f => f.id === id).options.findIndex(o => o.right);
export const nearlyOrdered = n => { const o = [...Array(n).keys()]; if (n > 1) [o[n - 2], o[n - 1]] = [o[n - 1], o[n - 2]]; return o; };
export const replyIndex = q => DEBRIEF[q].options.findIndex(o => o.right);
export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), answers = {}, replies = [];
  let order = [...START_ORDER], finished = lab.tasks.every(t => done.has(t.id));
  const radios = (name, opts, sel) => opts.map((o, i) => `<label class="fd-opt${sel === i ? (o.right ? " right" : " wrong") : ""}"><input type="radio" name="${name}" value="${i}"${sel === i ? " checked" : ""}> <span>${esc(o.text)}</span></label>`).join("");
  root.innerHTML = `<div class="fd-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Diagnose · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="fd-ev-h"><h2 id="fd-ev-h">Your evidence</h2>
      <pre class="fd-ev" tabindex="0">${esc(EVIDENCE)}</pre><p class="fd-notes">${esc(NOTES)}</p></section>
    <div class="fd-grid">
      <section class="panel fd-form" aria-labelledby="fd-f-h"><h2 id="fd-f-h">Write the finding</h2><div id="fd-fields"></div>
        <fieldset class="fd-field"><legend>Steps to reproduce: put them in order</legend><ol class="fd-steps" id="fd-steps"></ol><p class="fd-note" id="fd-steps-note" aria-live="polite"></p></fieldset></section>
      <aside class="panel fd-doc" aria-labelledby="fd-d-h"><h2 id="fd-d-h">The report</h2><div id="fd-doc"></div></aside>
    </div>
    <section class="panel fd-debrief" aria-labelledby="fd-db-h"><h2 id="fd-db-h">The debrief</h2>
      <p class="muted">Nadia Shah, Wrenfield's IT lead, has read your finding. Answer her questions.</p><div id="fd-chat" aria-live="polite"></div></section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="fd-n"></span></div><ol class="sq-tasks" id="fd-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real report</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q);
  const drawFields = () => {
    $("#fd-fields").innerHTML = FIELDS.map(f => {
      const sel = answers[f.id], o = sel !== undefined ? f.options[sel] : null;
      return `<fieldset class="fd-field"><legend>${esc(f.label)}</legend>${radios(`fd-${f.id}`, f.options, sel)}${o ? `<p class="fd-note ${o.right ? "good" : "bad"}">${esc(o.right ? f.why : o.note)}${o.right && f.id === "vector" ? "" : ""}</p>` : ""}</fieldset>`;
    }).join("");
  };
  const drawSteps = () => {
    $("#fd-steps").innerHTML = order.map((s, i) => `<li><span>${esc(STEPS[s])}</span><span class="fd-move"><button type="button" class="btn ghost" data-up="${i}" aria-label="Move step up"${i ? "" : " disabled"}>↑</button><button type="button" class="btn ghost" data-down="${i}" aria-label="Move step down"${i < order.length - 1 ? "" : " disabled"}>↓</button></span></li>`).join("");
    const ok = order.every((s, i) => s === i);
    $("#fd-steps-note").textContent = ok ? "In order: anyone can follow these and see the same result." : "";
    $("#fd-steps-note").className = `fd-note ${ok ? "good" : ""}`;
  };
  const gauge = score => {
    const a = -90 + score * 18;  // 0 to 10 across a half circle
    return `<svg class="fd-gauge" viewBox="0 0 160 112" role="img" aria-label="CVSS ${score.toFixed(1)}, ${severity(score)}">
      ${[[0, 4, "low"], [4, 7, "med"], [7, 9, "high"], [9, 10, "crit"]].map(([f, t, c]) => { const p = v => { const r = (-180 + v * 18) * Math.PI / 180; return `${(80 + 64 * Math.cos(r)).toFixed(1)} ${(84 + 64 * Math.sin(r)).toFixed(1)}`; }; return `<path class="fd-band ${c}" d="M${p(f)} A64 64 0 0 1 ${p(t)}"/>`; }).join("")}
      <g class="fd-needle" style="transform: rotate(${a}deg)"><path d="M80 84 L80 30"/></g><circle cx="80" cy="84" r="5" class="fd-hub"/>
      <text x="80" y="108" class="fd-score">${score.toFixed(1)}</text></svg>`;
  };
  const drawDoc = () => {
    const pick = id => { const f = FIELDS.find(x => x.id === id), i = answers[id]; return i === undefined ? null : f.options[i]; };
    const v = pick("vector"), score = v ? cvss31(v.text) : 0;
    const row = (label, o, extra = "") => `<div class="fd-sec${o ? " in" : ""}"><h3>${label}</h3>${o ? `<p class="${o.right ? "" : "fd-off"}">${esc(o.text)}</p>${extra}` : `<p class="muted">Not written yet</p>`}</div>`;
    $("#fd-doc").innerHTML = `<div class="fd-docbody"><div class="fd-dochead"><span class="mono">WR-API-01</span>${v ? `<span class="fd-sev ${severity(score).toLowerCase()}">${severity(score)}</span>` : ""}</div>
      ${row("Title", pick("title"))}${row("Affected", pick("affected"))}
      <div class="fd-sec${v ? " in" : ""}"><h3>Severity</h3>${gauge(score)}${v ? `<p class="mono fd-vec">CVSS:3.1/${esc(v.text)}</p>` : ""}</div>
      ${row("Impact", pick("impact"))}
      <div class="fd-sec in"><h3>Steps to reproduce</h3><ol>${order.map(s => `<li>${esc(STEPS[s])}</li>`).join("")}</ol></div>
      ${row("Remediation", pick("fix"))}${row("Evidence", pick("redact"))}</div>`;
  };
  const drawChat = () => {
    const at = DEBRIEF.findIndex((d, i) => !d.options[replies[i]]?.right);
    const upto = at < 0 ? DEBRIEF.length : at + 1;
    $("#fd-chat").innerHTML = DEBRIEF.slice(0, upto).map((d, i) => {
      const r = replies[i], o = r !== undefined ? d.options[r] : null;
      return `<div class="fd-msg them"><img src="img/agency/nadia.webp" alt="" width="36" height="36"><p><b>Nadia Shah</b>${esc(d.q)}</p></div>
        ${o?.right ? `<div class="fd-msg you"><p><b>You</b>${esc(o.text)}</p></div>` : `<div class="fd-replies" role="group" aria-label="Your reply">${d.options.map((x, k) => `<button type="button" class="fd-reply${r === k ? " wrong" : ""}" data-reply="${i}:${k}">${esc(x.text)}</button>`).join("")}</div>${o ? `<p class="fd-note bad">${esc(o.note)}</p>` : ""}`}`;
    }).join("") + (at < 0 ? `<div class="fd-msg them"><img src="img/agency/nadia.webp" alt="" width="36" height="36"><p><b>Nadia Shah</b>Clear, thank you. I'll get the developers on the fix and pull the logs today.</p></div>` : "");
  };
  const point = el => { if (!el) return; root.querySelectorAll(".fd-next").forEach(n => n.classList.remove("fd-next")); el.closest("label, button")?.classList.add("fd-next"); el.focus(); el.scrollIntoView?.({ block: "center" }); };
  const act = id => {
    if (TASK_FIELDS[id]) {
      const fs = TASK_FIELDS[id];
      fs.slice(0, -1).forEach(f => { answers[f] = rightIndex(f); });
      drawFields(); drawDoc(); drawTasks();
      const last = fs[fs.length - 1];
      point(root.querySelector(`input[name="fd-${last}"][value="${rightIndex(last)}"]`));
      return;
    }
    if (id === "steps") { order = nearlyOrdered(STEPS.length); drawSteps(); drawDoc(); drawTasks(); point(root.querySelector(`[data-down="${STEPS.length - 2}"]`)); return; }
    if (id === "debrief") {
      for (let q = 0; q < DEBRIEF.length - 1; q++) replies[q] = replyIndex(q);
      drawChat(); drawTasks();
      const q = DEBRIEF.length - 1; point(root.querySelector(`[data-reply="${q}:${replyIndex(q)}"]`));
    }
  };
  const ladder = hintLadder(root, () => drawTasks(), act);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(answers, order, replies);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#fd-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#fd-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Clear title, honest score, a fix they can ship. That's a finding people act on.", 5000); }
  };
  root.addEventListener("change", e => {
    const r = e.target.closest('input[type="radio"]'); if (!r) return;
    const id = r.name.replace(/^fd-/, ""); answers[id] = Number(r.value);
    drawFields(); drawDoc(); drawTasks();
    root.querySelector(`input[name="${r.name}"][value="${r.value}"]`)?.focus();
  });
  root.addEventListener("click", e => {
    const up = e.target.closest("[data-up]"), down = e.target.closest("[data-down]");
    if (up || down) {
      const i = Number((up || down).dataset[up ? "up" : "down"]), j = up ? i - 1 : i + 1;
      [order[i], order[j]] = [order[j], order[i]]; drawSteps(); drawDoc(); drawTasks();
      root.querySelector(`[data-${up ? "up" : "down"}="${j}"]:not([disabled])`)?.focus() || root.querySelector(`[data-${up ? "down" : "up"}="${j}"]`)?.focus();
      return;
    }
    const rep = e.target.closest("[data-reply]");
    if (rep) { const [q, k] = rep.dataset.reply.split(":").map(Number); replies[q] = k; drawChat(); drawTasks(); root.querySelector("#fd-chat [data-reply]")?.focus(); }
  });
  drawFields(); drawSteps(); drawDoc(); drawChat(); drawTasks();
}
