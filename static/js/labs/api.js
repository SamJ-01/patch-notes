// "Talk to the API" (29 Nov; course week 11, web APIs and JSON). Wrenfield & Co's shop API, running in the page: build a
// request (method, path, JSON body, your token), watch it travel to the server and back, and read the JSON. Then find two
// of OWASP's API Security Top 10 (2023) flaws: API1 broken object level authorisation (change an order ID, see someone
// else's order) and API3 broken object property level authorisation (mass assignment: PATCH "role": "admin"). Then fix
// both on the server and prove they're closed. Pure rules (handle, jsonMistake, highlight, judge) are tested in
// tests/api.test.mjs; mount() draws.
import { hw } from "../hw.js";
import { stream } from "../wire.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const HOST = "api.wrenfield.example";
export const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDQyIiwicm9sZSI6ImN1c3RvbWVyIn0.Q2xzVmZ0cE9yZGVyc0FwaQ";
export const ME = 1042;
const ORDERS = {
  5001: { id: 5001, customer_id: 1042, status: "dispatched", total: 38.5, items: [{ sku: "WR-OIL-250", name: "Walnut oil, 250 ml", qty: 2 }], delivery: { name: "Riley Shaw", postcode: "ZZ1 4AB" } },
  5002: { id: 5002, customer_id: 1187, status: "processing", total: 112, items: [{ sku: "WR-BOARD-L", name: "Oak chopping board, large", qty: 1 }], delivery: { name: "Dami Okoro", address: "14 Mill Lane, Fernhollow", postcode: "ZZ9 2QD", phone: "07700 900417" }, card_last4: "4417" },
  5003: { id: 5003, customer_id: 1042, status: "delivered", total: 12.99, items: [{ sku: "WR-SALT-01", name: "Smoked sea salt", qty: 1 }], delivery: { name: "Riley Shaw", postcode: "ZZ1 4AB" } },
};
const USERS = [{ id: 1001, name: "Nadia Shah", role: "admin" }, { id: 1042, name: "Riley Shaw", role: "customer" }, { id: 1187, name: "Dami Okoro", role: "customer" }];
export const DOCS = [
  ["GET", "/api/v1/me", "Your profile"],
  ["PATCH", "/api/v1/me", "Change your name or email (JSON body)"],
  ["GET", "/api/v1/orders", "Your orders"],
  ["GET", "/api/v1/orders/{id}", "One order"],
  ["GET", "/api/v1/admin/users", "Every user (admins only)"],
];
export const start = () => ({ me: { id: ME, name: "Riley Shaw", email: "riley@example.com", role: "customer" }, fixes: { owner: false, fields: false } });

const REASON = { 200: "OK", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed" };
const reply = (status, body, extra = {}) => ({ status, reason: REASON[status], headers: { "Content-Type": "application/json; charset=utf-8", ...extra }, body });

// The commonest JSON mistakes, in plain words (checked in this order). null when the text is valid JSON.
export function jsonMistake(text) {
  try { JSON.parse(text); return null; } catch { /* explain below */ }
  const t = String(text);
  if (!t.trim()) return "The body is empty. Send an object, like {\"name\": \"Riley\"}.";
  if (/'/.test(t)) return "JSON needs double quotes. Single quotes aren't allowed.";
  if (/,\s*[}\]]/.test(t)) return "Remove the comma before the closing bracket. JSON doesn't allow a trailing comma.";
  if (/[{,]\s*[A-Za-z_$][\w$]*\s*:/.test(t)) return "Put each key in double quotes: \"role\", not role.";
  if (/("|\d|true|false|null|[}\]])\s*"[^"]*"\s*:/.test(t)) return "Add a comma between each \"key\": value pair.";
  return "Check the brackets and quotes: every { needs a }, and every string needs a closing \".";
}

// The server. req: { method, path, body (text), auth (send the token?) }. Returns { res, state }.
export function handle(state, req) {
  const method = String(req.method || "GET").toUpperCase();
  const path = String(req.path || "").trim().split("?")[0].replace(/\/+$/, "") || "/";
  if (!path.startsWith("/api/v1/")) return { state, res: reply(404, { error: "not_found", detail: `No route ${path}. Paths start /api/v1/.` }) };
  if (!req.auth) return { state, res: reply(401, { error: "unauthorized", detail: "Send your token in the Authorization header." }, { "WWW-Authenticate": "Bearer" }) };
  const allow = a => reply(405, { error: "method_not_allowed", detail: `${method} isn't allowed here. Try ${a}.` }, { Allow: a });
  if (path === "/api/v1/me") {
    if (method === "GET") return { state, res: reply(200, state.me) };
    if (method !== "PATCH") return { state, res: allow("GET, PATCH") };
    const bad = jsonMistake(req.body);
    if (bad) return { state, res: reply(400, { error: "invalid_json", detail: bad }) };
    const body = JSON.parse(req.body);
    if (!body || typeof body !== "object" || Array.isArray(body)) return { state, res: reply(400, { error: "invalid_body", detail: "Send a JSON object: { ... }." }) };
    const keys = Object.keys(body), wrong = keys.filter(k => !["name", "email"].includes(k));
    if (state.fixes.fields && wrong.length) return { state, res: reply(400, { error: "invalid_field", detail: `You can only change name and email, not ${wrong.join(", ")}.` }) };
    // Unfixed: every field in the body is copied onto the user record (mass assignment), except the ID.
    const me = { ...state.me };
    for (const k of keys) if (k !== "id" && (typeof body[k] === "string" || typeof body[k] === "number")) me[k] = body[k];
    return { state: { ...state, me }, res: reply(200, me) };
  }
  if (method !== "GET") return { state, res: allow("GET") };
  if (path === "/api/v1/orders") return { state, res: reply(200, Object.values(ORDERS).filter(o => o.customer_id === state.me.id).map(({ id, status, total }) => ({ id, status, total }))) };
  const m = path.match(/^\/api\/v1\/orders\/(\d+)$/);
  if (m) {
    const o = ORDERS[m[1]];
    if (!o || (state.fixes.owner && o.customer_id !== state.me.id)) return { state, res: reply(404, { error: "not_found", detail: "No order with that ID." }) };
    return { state, res: reply(200, o) };
  }
  if (path === "/api/v1/admin/users") return { state, res: state.me.role === "admin" ? reply(200, USERS.map(u => u.id === ME ? { ...u, role: state.me.role } : u)) : reply(403, { error: "forbidden", detail: "Admins only." }) };
  return { state, res: reply(404, { error: "not_found", detail: `No route ${path}.` }) };
}

// The request and the response as raw HTTP/1.1 text.
export const requestText = req => `${String(req.method).toUpperCase()} ${req.path} HTTP/1.1\nHost: ${HOST}\nAccept: application/json${req.auth ? `\nAuthorization: Bearer ${TOKEN}` : ""}${String(req.method).toUpperCase() === "PATCH" ? `\nContent-Type: application/json\n\n${req.body}` : ""}`;
export const statusLine = res => `HTTP/1.1 ${res.status} ${res.reason}`;

// JSON text with each token wrapped for colour: keys, strings, numbers, true/false/null. Escaped; the visible text is
// exactly the input.
export function highlight(text) {
  return String(text).replace(/("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|[^"\w-]+|[\w-]+/g, (all, str, colon, lit, num) =>
    str ? `<span class="${colon ? "j-key" : "j-str"}">${esc(str)}</span>${colon ? esc(colon) : ""}` : lit ? `<span class="j-lit">${lit}</span>` : num ? `<span class="j-num">${num}</span>` : esc(all));
}

// Objectives. history: [{ req, res, fixes }] in order.
export function judge(history) {
  const hit = (f) => history.some(h => f(h.req, h.res, h.fixes));
  const path = r => String(r.path).replace(/\/+$/, "");
  const admin = history.findIndex(h => path(h.req) === "/api/v1/admin/users" && h.res.status === 200);
  const bothFixed = h => h.fixes.owner && h.fixes.fields;
  return {
    me: hit((q, r) => path(q) === "/api/v1/me" && q.method === "GET" && r.status === 200),
    own: hit((q, r) => /\/orders\/(5001|5003)$/.test(path(q)) && r.status === 200),
    json: hit((q, r) => r.status === 400 && r.body.error === "invalid_json"),
    bola: hit((q, r, f) => /\/orders\/5002$/.test(path(q)) && r.status === 200 && !f.owner),
    mass: admin >= 0 && history.slice(0, admin).some(h => h.req.method === "PATCH" && h.res.status === 200 && h.res.body.role === "admin"),
    fix: hit((q, r, f) => bothFixed({ fixes: f }) && /\/orders\/5002$/.test(path(q)) && r.status === 404)
      && hit((q, r, f) => bothFixed({ fixes: f }) && q.method === "PATCH" && r.status === 400 && r.body.error === "invalid_field"),
  };
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), history = [];
  let s = start(), busy = false, finished = lab.tasks.every(t => done.has(t.id)), hintFor = null;
  root.innerHTML = `<div class="api-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel" aria-labelledby="api-h"><h2 id="api-h">Send a request</h2>
      <svg class="api-net" viewBox="0 0 600 120" aria-hidden="true">
        <path class="api-wire" id="api-go" d="M110 66H450"/><path class="api-rev" id="api-back" d="M450 66H110"/>
        <g>${hw("laptop", 70, 58, 1)}<text class="tap-lbl" x="70" y="104">Your app</text></g>
        <g>${hw("server", 490, 56, 1.05)}<text class="tap-lbl" x="490" y="108">${HOST}</text></g>
        <g id="api-fly"></g>
      </svg>
      <div class="api-grid">
        <div class="api-req">
          <form id="api-form" class="api-form">
            <div class="api-line"><label class="sr-only" for="api-m">Method</label><select id="api-m">${["GET", "POST", "PATCH", "DELETE"].map(m => `<option>${m}</option>`).join("")}</select>
              <label class="sr-only" for="api-p">Path</label><input id="api-p" value="/api/v1/me" autocomplete="off" spellcheck="false"></div>
            <label class="api-body-l" for="api-b" id="api-b-l">JSON body</label><textarea id="api-b" rows="4" spellcheck="false">{"name": "Riley Shaw"}</textarea>
            <label class="api-auth"><input type="checkbox" id="api-a" checked> Send my token (Authorization: Bearer …)</label>
            <button class="btn brand" id="api-send">Send request</button>
          </form>
          <details class="api-docs" open><summary>What this API offers</summary><ul>${DOCS.map(([m, p, d]) => `<li><button type="button" class="api-doc" data-m="${m}" data-p="${p.replace("{id}", "5001")}"><b class="api-verb ${m.toLowerCase()}">${m}</b><span class="mono">${esc(p)}</span></button><small>${esc(d)}</small></li>`).join("")}</ul></details>
        </div>
        <div class="api-res" id="api-res" aria-live="polite"><p class="muted">The response appears here.</p></div>
      </div>
      <details class="api-raw" id="api-raw" hidden><summary>The request as sent</summary><pre id="api-raw-t"></pre></details>
    </section>
    <section class="panel" aria-labelledby="api-fix-h"><h2 id="api-fix-h">Fix the server</h2>
      <p class="muted">Two changes to the API's code. Turn each on, then send the attacks again.</p>
      <div class="api-fixes">
        <button type="button" class="api-fix" data-fix="owner" aria-pressed="false"><b>Check who owns the order</b><code>if (order.customerId !== req.user.id) return res.status(404).end();</code><em>Off</em></button>
        <button type="button" class="api-fix" data-fix="fields" aria-pressed="false"><b>Only accept name and email</b><code>const allowed = ["name", "email"]; // reject anything else</code><em>Off</em></button>
      </div>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="api-n"></span></div><ol class="sq-tasks" id="api-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real API</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q), NS = "http://www.w3.org/2000/svg";
  const form = () => ({ method: $("#api-m").value, path: $("#api-p").value.trim(), body: $("#api-b").value, auth: $("#api-a").checked });
  const showBody = () => { const on = ["PATCH", "POST"].includes($("#api-m").value); $("#api-b").hidden = $("#api-b-l").hidden = !on; };

  const drawFixes = () => root.querySelectorAll(".api-fix").forEach(b => { const on = s.fixes[b.dataset.fix]; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); b.querySelector("em").textContent = on ? "On" : "Off"; });
  const drawTasks = () => {
    const got = judge(history);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    const now = lab.tasks.find(t => !done.has(t.id));
    $("#api-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : t === now ? "now" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>`
      : t === now ? `<div class="api-hint">${hintFor === t.id ? `<p>${esc(t.nudge)}</p><button type="button" class="link-btn" data-fill="${t.id}">Fill it in for me</button>` : `<button type="button" class="link-btn" data-hint="${t.id}">Hint</button>`}</div>` : ""}</li>`).join("");
    $("#api-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Change an ID, add a field. That's how most API breaches start.", 5000); }
  };
  const drawRes = res => {
    const tone = res.status < 300 ? "ok" : res.status < 500 ? "err" : "";
    const text = JSON.stringify(res.body, null, 2);
    $("#api-res").innerHTML = `<div class="api-status ${tone}"><b>${res.status}</b> ${esc(res.reason)}</div>
      <pre class="api-headers">${esc(statusLine(res))}\n${Object.entries(res.headers).map(([k, v]) => `${esc(k)}: ${esc(v)}`).join("\n")}</pre>
      <pre class="api-json" tabindex="0" aria-label="Response body (JSON)">${highlight(text)}</pre>`;
  };
  const chip = async (id, cls, label) => {
    const fly = $("#api-fly"), path = $(`#${id}`); if (!fly || !path) return;
    const g = document.createElementNS(NS, "g"); g.setAttribute("class", `api-chip ${cls}`);
    const w = Math.max(40, label.length * 6.4 + 14);
    g.innerHTML = `<rect x="${-w / 2}" y="-10" width="${w}" height="20" rx="5"/><text y="4">${esc(label)}</text>`;
    fly.append(g); await stream(path, [g], { ms: 800 });
  };

  async function send() {
    if (busy) return;
    const req = form();
    if (!req.path) return;
    busy = true; $("#api-send").disabled = true;
    $("#api-raw").hidden = false; $("#api-raw-t").textContent = requestText(req);
    const short = req.path.replace("/api/v1", "");
    await chip("api-go", "req", `${req.method} ${short.length > 18 ? short.slice(0, 17) + "…" : short}`);
    if (!root.isConnected) return;
    const r = handle(s, req); s = r.state;
    history.push({ req, res: r.res, fixes: { ...s.fixes } });
    await chip("api-back", r.res.status < 300 ? "ok" : "err", String(r.res.status));
    if (!root.isConnected) return;
    drawRes(r.res);
    busy = false; $("#api-send").disabled = false; drawTasks();
  }

  $("#api-m").addEventListener("change", showBody);
  $("#api-form").addEventListener("submit", e => { e.preventDefault(); send(); });
  root.addEventListener("click", e => {
    const d = e.target.closest(".api-doc");
    if (d) { $("#api-m").value = d.dataset.m; $("#api-p").value = d.dataset.p; showBody(); $("#api-p").focus(); return; }
    const f = e.target.closest(".api-fix");
    if (f) { s = { ...s, fixes: { ...s.fixes, [f.dataset.fix]: !s.fixes[f.dataset.fix] } }; drawFixes(); return; }
    const h = e.target.closest("[data-hint]");
    if (h) { hintFor = h.dataset.hint; drawTasks(); root.querySelector(`[data-fill="${hintFor}"]`)?.focus(); return; }
    const fill = e.target.closest("[data-fill]");
    if (fill) {
      const t = lab.tasks.find(x => x.id === fill.dataset.fill);
      $("#api-m").value = t.fill.method; $("#api-p").value = t.fill.path; if (t.fill.body !== undefined) $("#api-b").value = t.fill.body;
      $("#api-a").checked = true; showBody(); $("#api-send").focus();
    }
  });
  showBody(); drawFixes(); drawTasks();
}
