// "Talk to the API" (static/js/labs/api.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handle, start, jsonMistake, highlight, judge, requestText, statusLine, TOKEN, DOCS } from "../static/js/labs/api.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "talk-to-the-api");
const ask = (s, method, path, body = "", auth = true) => handle(s, { method, path, body, auth });

test("your own profile and orders come back as JSON with the right status", () => {
  const s = start();
  assert.equal(ask(s, "GET", "/api/v1/me").res.body.id, 1042);
  assert.deepEqual(ask(s, "GET", "/api/v1/orders/").res.body.map(o => o.id), [5001, 5003], "a trailing slash is fine");
  assert.equal(ask(s, "GET", "/api/v1/orders/5001").res.status, 200);
  assert.equal(ask(s, "GET", "/api/v1/orders/9999").res.status, 404);
  assert.equal(ask(s, "GET", "/api/v1/nope").res.status, 404);
  assert.equal(ask(s, "GET", "/me").res.status, 404);
});

test("no token is 401 with a WWW-Authenticate header; the wrong method is 405 with Allow", () => {
  const r = ask(start(), "GET", "/api/v1/me", "", false).res;
  assert.deepEqual([r.status, r.headers["WWW-Authenticate"]], [401, "Bearer"]);
  const d = ask(start(), "DELETE", "/api/v1/me").res;
  assert.deepEqual([d.status, d.headers.Allow], [405, "GET, PATCH"]);
  assert.equal(ask(start(), "POST", "/api/v1/orders").res.headers.Allow, "GET");
});

test("unfixed, any order is readable and any field can be set, role included", () => {
  let s = start();
  const other = ask(s, "GET", "/api/v1/orders/5002").res;
  assert.equal(other.status, 200);
  assert.equal(other.body.customer_id, 1187);
  assert.equal(ask(s, "GET", "/api/v1/admin/users").res.status, 403);
  ({ state: s } = ask(s, "PATCH", "/api/v1/me", '{"name": "Riley Shaw", "role": "admin", "id": 1}'));
  assert.equal(s.me.role, "admin");
  assert.equal(s.me.id, 1042, "the ID never changes");
  const users = ask(s, "GET", "/api/v1/admin/users").res;
  assert.equal(users.status, 200);
  assert.equal(users.body.find(u => u.id === 1042).role, "admin");
});

test("fixed, other people's orders are 404 and extra fields are refused, while normal use still works", () => {
  const s = { ...start(), fixes: { owner: true, fields: true } };
  assert.equal(ask(s, "GET", "/api/v1/orders/5002").res.status, 404, "404, not 403: it doesn't confirm the order exists");
  assert.equal(ask(s, "GET", "/api/v1/orders/5003").res.status, 200);
  const r = ask(s, "PATCH", "/api/v1/me", '{"role": "admin"}');
  assert.deepEqual([r.res.status, r.res.body.error, r.state.me.role], [400, "invalid_field", "customer"]);
  assert.equal(ask(s, "PATCH", "/api/v1/me", '{"name": "R. Shaw"}').state.me.name, "R. Shaw");
});

test("JSON mistakes are explained in plain words", () => {
  assert.equal(jsonMistake('{"a": 1}'), null);
  assert.match(jsonMistake("{'name': 'x'}"), /double quotes/);
  assert.match(jsonMistake('{"a": 1,}'), /trailing comma/);
  assert.match(jsonMistake("{name: \"x\"}"), /key in double quotes/);
  assert.match(jsonMistake('{"a": 1 "b": 2}'), /comma between/);
  assert.match(jsonMistake(""), /empty/);
  assert.match(jsonMistake('{"a": [1, 2}'), /brackets/);
  assert.equal(ask(start(), "PATCH", "/api/v1/me", "[1]").res.body.error, "invalid_body");
});

test("highlighting keeps the text exactly, escapes it, and colours each kind of token", () => {
  const text = JSON.stringify({ id: 5002, note: "<b>&\"x\"", ok: true, none: null, total: -12.5, list: [1, "a"] }, null, 2);
  const html = highlight(text);
  const back = html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  assert.equal(back, text);
  assert.ok(!/<b>/.test(html), "string contents are escaped");
  for (const c of ["j-key", "j-str", "j-num", "j-lit"]) assert.ok(html.includes(c), c);
});

test("raw HTTP text: request line, Host, token only when sent, body only on PATCH", () => {
  const t = requestText({ method: "patch", path: "/api/v1/me", body: '{"a":1}', auth: true });
  assert.equal(t.split("\n")[0], "PATCH /api/v1/me HTTP/1.1");
  assert.ok(t.includes(`Authorization: Bearer ${TOKEN}`));
  assert.ok(t.endsWith('\n\n{"a":1}'));
  assert.ok(!requestText({ method: "GET", path: "/x", auth: false }).includes("Authorization"));
  assert.equal(statusLine(ask(start(), "GET", "/api/v1/me").res), "HTTP/1.1 200 OK");
  const [h, p] = TOKEN.split(".").slice(0, 2).map(x => JSON.parse(Buffer.from(x, "base64url").toString()));
  assert.deepEqual([h.alg, p.sub, p.role], ["HS256", "1042", "customer"], "the token decodes to what it claims");
});

test("every objective can be met by following its own guided route, one move at a time", async () => {
  const { nextMove } = await import("../static/js/labs/api.js");
  assert.ok(lab, "talk-to-the-api is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  let s = start(); const h = [];
  const send = q => { const req = { auth: true, body: "", ...q }; const r = handle(s, req); s = r.state; h.push({ req, res: r.res, fixes: { ...s.fixes } }); };
  for (const t of lab.tasks) {
    assert.ok(t.nudge && t.look && t.found && t.why.length > 30 && t.route?.length, t.id);
    assert.ok(!judge(h)[t.id], `${t.id} isn't done before its route`);
    let move, guard = 0;
    while ((move = nextMove(t, h, s)) && guard++ < 8) {
      if (move.fix) s = { ...s, fixes: { ...s.fixes, [move.fix]: true } };
      else send({ method: move.method, path: move.path, ...(move.body !== undefined ? { body: move.body } : {}) });
    }
    assert.equal(move, null, `${t.id}: route finished`);
    assert.equal(judge(h)[t.id], true, t.id);
  }
  assert.ok(DOCS.every(([m]) => ["GET", "PATCH"].includes(m)));
});

test("the route picks up from wherever the learner is", async () => {
  const { nextMove } = await import("../static/js/labs/api.js");
  const mass = lab.tasks.find(t => t.id === "mass"), fix = lab.tasks.find(t => t.id === "fix");
  let s = start(); const h = [];
  const send = q => { const req = { auth: true, body: "", ...q }; const r = handle(s, req); s = r.state; h.push({ req, res: r.res, fixes: { ...s.fixes } }); };
  assert.equal(nextMove(mass, h, s).method, "PATCH");
  send({ method: "PATCH", path: "/api/v1/me", body: '{"role": "admin", "name": "R"}' });
  assert.equal(nextMove(mass, h, s).path, "/api/v1/admin/users", "their own PATCH with the same fields counts");
  send({ method: "GET", path: "/api/v1/orders/5002" });
  assert.deepEqual(nextMove(fix, h, s), { fix: "owner" }, "an earlier 5002 request before the fixes doesn't count");
  s = { ...s, fixes: { owner: true, fields: false } };
  assert.deepEqual(nextMove(fix, h, s), { fix: "fields" });
  // A request the server refused for want of a token or the wrong method doesn't count as the step done.
  const me = lab.tasks.find(t => t.id === "me"), h2 = [];
  const r = handle(start(), { method: "GET", path: "/api/v1/me", auth: false });
  h2.push({ req: { method: "GET", path: "/api/v1/me", auth: false }, res: r.res, fixes: { owner: false, fields: false } });
  assert.equal(nextMove(me, h2, start()).path, "/api/v1/me", "a 401 leaves the step to do (found in the browser: the fill button vanished)");
});

test("a response that doesn't move you on says why, in plain words", async () => {
  const { tipFor } = await import("../static/js/labs/api.js");
  const T = id => lab.tasks.find(t => t.id === id), off = { owner: false, fields: false };
  const go = (q, f = off) => handle({ ...start(), fixes: f }, { auth: true, body: "", ...q }).res;
  assert.match(tipFor(T("me"), { method: "GET", path: "/api/v1/me" }, handle(start(), { method: "GET", path: "/api/v1/me" }).res, off), /Send my token/);
  assert.match(tipFor(T("me"), { method: "GET", path: "/me" }, go({ method: "GET", path: "/me" }), off), /starts with \/api\/v1\//);
  assert.match(tipFor(T("own"), { method: "DELETE", path: "/api/v1/orders/5001" }, go({ method: "DELETE", path: "/api/v1/orders/5001" }), off), /doesn't take DELETE/);
  assert.match(tipFor(T("json"), { method: "PATCH", path: "/api/v1/me", body: '{"name": "R"}' }, go({ method: "PATCH", path: "/api/v1/me", body: '{"name": "R"}' }), off), /break it/);
  const on = { owner: true, fields: true };
  assert.match(tipFor(T("bola"), { method: "GET", path: "/api/v1/orders/5002" }, go({ method: "GET", path: "/api/v1/orders/5002" }, on), on), /owner check is on/);
  assert.match(tipFor(T("mass"), { method: "GET", path: "/api/v1/admin/users" }, go({ method: "GET", path: "/api/v1/admin/users" }), off), /still a customer/);
  assert.match(tipFor(T("fix"), { method: "GET", path: "/api/v1/orders/5002" }, go({ method: "GET", path: "/api/v1/orders/5002" }), off), /owner check is off/);
  assert.equal(tipFor(T("me"), { method: "GET", path: "/api/v1/me" }, go({ method: "GET", path: "/api/v1/me" }), off), null);
});

test("the made-up people use reserved details", () => {
  const o = ask(start(), "GET", "/api/v1/orders/5002").res.body;
  assert.match(o.delivery.phone, /^07700 900\d{3}$/, "Ofcom's drama range");
  assert.match(ask(start(), "GET", "/api/v1/me").res.body.email, /@example\.com$/);
});
