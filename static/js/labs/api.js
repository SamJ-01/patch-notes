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

// The guided route (30 Nov, the lab depth standard): each objective's `route` is a list of moves, a request
// { method, path, body?, fixed? } or a fix to switch on { fix }. The next move is the first one not done yet, reading the
// history in order (a request marked fixed only counts once both fixes are on), so "Fill in the next step" can walk any
// objective from wherever the learner is. null when the route is done.
const samePath = (a, b) => String(a || "").trim().split("?")[0].replace(/\/+$/, "") === b;
export function nextMove(task, history, state) {
  let at = -1;
  for (const step of task.route || []) {
    if (step.fix) { if (!state.fixes[step.fix]) return step; continue; }
    const i = history.findIndex((h, k) => k > at && h.res.status !== 401 && h.res.status !== 405 && String(h.req.method).toUpperCase() === step.method && samePath(h.req.path, step.path)
      && (step.body === undefined || h.req.method.toUpperCase() !== "PATCH" || (jsonMistake(step.body) ? !!jsonMistake(h.req.body) : !jsonMistake(h.req.body) && sameKeys(h.req.body, step.body)))
      && (!step.fixed || (h.fixes.owner && h.fixes.fields)));
    if (i < 0) return step;
    at = i;
  }
  return null;
}
const sameKeys = (a, b) => { try { return Object.keys(JSON.parse(a)).sort().join() === Object.keys(JSON.parse(b)).sort().join(); } catch { return false; } };

// Why this response didn't move the current objective on, in plain words, or null when it did (or nothing's wrong).
export function tipFor(task, req, res, fixes) {
  const m = String(req.method).toUpperCase(), path = String(req.path || "");
  if (res.status === 401) return "The server didn't get your token, so it doesn't know who you are. Tick \"Send my token\" and send it again.";
  if (res.status === 404 && !path.startsWith("/api/v1/")) return "Every path here starts with /api/v1/. Pick one from \"What this API offers\" to get it right.";
  if (res.status === 405) return `That path doesn't take ${m}. "What this API offers" shows which method each path uses.`;
  if (!task) return null;
  if (task.id === "json" && m === "PATCH" && res.status === 200) return "That JSON was valid, so the change went through. To see the error, break it: 'single quotes', or a comma before the }.";
  if (task.id === "bola" && res.status === 404 && fixes.owner) return "The owner check is on, so the server hides the order. Turn it off to see the flaw first; you'll fix it at the end.";
  if (task.id === "mass" && samePath(path, "/api/v1/admin/users") && res.status === 403) return "You're still a customer. First PATCH /api/v1/me with \"role\": \"admin\" in the body, then ask again.";
  if (task.id === "mass" && m === "PATCH" && res.status === 400 && res.body.error === "invalid_field") return "The field allow-list is on, so role is refused. Turn it off to see the flaw first.";
  if (task.id === "mass" && m === "PATCH" && res.status === 200 && res.body.role !== "admin") return "That changed your name, but your role is still customer. Add \"role\": \"admin\" to the JSON.";
  if (task.id === "fix" && /\/orders\/5002$/.test(path) && res.status === 200) return "Order 5002 still came back: the owner check is off. Turn on \"Check who owns the order\" and send it again.";
  if (task.id === "fix" && m === "PATCH" && res.status === 200 && /role/.test(req.body || "")) return "The role change still worked: the field allow-list is off. Turn on \"Only accept name and email\" and send it again.";
  return null;
}

export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), history = [];
  let s = start(), busy = false, finished = lab.tasks.every(t => done.has(t.id)), hint = { id: null, level: 0 }, misses = 0;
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
  // Three steps, one more per press: the idea, then the request to send, then "Fill in the next step", which can be
  // pressed again for each move on the objective's route (some need two requests, or the fixes switched on).
  // Never a dead end: if the route looks finished but the objective isn't, offer its last request again.
  const moveFor = t => nextMove(t, history, s) || [...t.route].reverse().find(m => !m.fix) || null;
  const hintBox = t => {
    const lv = hint.id === t.id ? hint.level : 0, move = moveFor(t);
    const fillLabel = !move ? "" : move.fix ? `Turn on "${move.fix === "owner" ? "Check who owns the order" : "Only accept name and email"}" for me` : (t.route.length > 1 ? "Fill in the next step for me" : "Fill it in for me");
    return `<div class="api-hint" aria-live="polite">${lv >= 1 ? `<p><b>Hint:</b> ${esc(t.nudge)}</p>` : ""}${lv >= 2 ? `<p><b>More help:</b> ${esc(t.look)}</p>` : ""}${
      lv < 2 ? `<button type="button" class="link-btn" data-hint="${t.id}">${lv ? "More help" : "Hint"}</button>` : move ? `<button type="button" class="link-btn" data-fill="${t.id}">${esc(fillLabel)}</button>` : ""}</div>`;
  };
  const drawTasks = () => {
    const got = judge(history);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    const now = lab.tasks.find(t => !done.has(t.id));
    if (hint.id && hint.id !== now?.id) hint = { id: null, level: 0 };
    $("#api-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : t === now ? "now" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${t.found ? `<b>What that showed:</b> ${esc(t.found)} ` : ""}${esc(t.why)}</span>`
      : t === now ? hintBox(t) : ""}</li>`).join("");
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
    const before = done.size, task = lab.tasks.find(t => !done.has(t.id));
    busy = false; $("#api-send").disabled = false; drawTasks();
    const tip = done.size > before ? null : tipFor(task, req, r.res, s.fixes);
    if (tip) $("#api-res").insertAdjacentHTML("beforeend", `<p class="api-tip" role="note"><b>Tip:</b> ${esc(tip)}</p>`);
    // Two sends in a row that don't move you on open the hint at "More help" by themselves.
    misses = done.size > before ? 0 : misses + (tip || r.res.status >= 400 ? 1 : 0);
    if (misses >= 2 && task && !done.has(task.id) && (hint.id !== task.id || hint.level < 2)) { hint = { id: task.id, level: 2 }; drawTasks(); }
  }

  $("#api-m").addEventListener("change", showBody);
  $("#api-form").addEventListener("submit", e => { e.preventDefault(); send(); });
  root.addEventListener("click", e => {
    const d = e.target.closest(".api-doc");
    if (d) { $("#api-m").value = d.dataset.m; $("#api-p").value = d.dataset.p; showBody(); $("#api-p").focus(); return; }
    const f = e.target.closest(".api-fix");
    if (f) { s = { ...s, fixes: { ...s.fixes, [f.dataset.fix]: !s.fixes[f.dataset.fix] } }; drawFixes(); drawTasks(); return; }
    const h = e.target.closest("[data-hint]");
    if (h) { hint = { id: h.dataset.hint, level: hint.id === h.dataset.hint ? hint.level + 1 : 1 }; drawTasks(); root.querySelector("#api-tasks .api-hint button")?.focus(); return; }
    const fill = e.target.closest("[data-fill]");
    if (fill) {
      const t = lab.tasks.find(x => x.id === fill.dataset.fill), move = moveFor(t);
      if (!move) return;
      if (move.fix) { s = { ...s, fixes: { ...s.fixes, [move.fix]: true } }; drawFixes(); drawTasks(); root.querySelector("#api-tasks .api-hint button")?.focus(); return; }
      $("#api-m").value = move.method; $("#api-p").value = move.path; if (move.body !== undefined) $("#api-b").value = move.body;
      $("#api-a").checked = true; showBody(); $("#api-send").focus();
    }
  });
  showBody(); drawFixes(); drawTasks();
}
