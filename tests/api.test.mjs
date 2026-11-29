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

test("every objective can be met from the lab's own hints, in order", () => {
  assert.ok(lab, "talk-to-the-api is in labs.json");
  assert.deepEqual(lab.tasks.map(t => t.id).sort(), Object.keys(judge([])).sort());
  let s = start(); const h = [];
  const send = q => { const r = handle(s, { auth: true, body: "", ...q }); s = r.state; h.push({ req: { auth: true, body: "", ...q }, res: r.res, fixes: { ...s.fixes } }); };
  for (const t of lab.tasks) {
    assert.ok(t.nudge && t.why.length > 30, t.id);
    if (t.id === "mass") { send(t.fill); send({ method: "GET", path: "/api/v1/admin/users" }); }
    else if (t.id === "fix") { s = { ...s, fixes: { owner: true, fields: true } }; send(t.fill); send(lab.tasks.find(x => x.id === "mass").fill); }
    else send(t.fill);
    assert.equal(judge(h)[t.id], true, t.id);
  }
  assert.ok(DOCS.every(([m]) => ["GET", "PATCH"].includes(m)));
});

test("the made-up people use reserved details", () => {
  const o = ask(start(), "GET", "/api/v1/orders/5002").res.body;
  assert.match(o.delivery.phone, /^07700 900\d{3}$/, "Ofcom's drama range");
  assert.match(ask(start(), "GET", "/api/v1/me").res.body.email, /@example\.com$/);
});
