// "Read this line" (static/js/logread.js) and the field dictionary (static/js/logfields.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseLine, glance, fieldGuide, readerHtml, guideHtml, explain } from "../static/js/logread.js";
import { FIELDS, VALUES, CODED } from "../static/js/logfields.js";

const shifts = readdirSync(new URL("../content/agency/", import.meta.url)).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(`../content/agency/${f}`, import.meta.url), "utf8")));
const logs = shifts.flatMap(s => Object.entries(s.sources).filter(([, src]) => src.kind !== "email" && src.lines?.length).map(([id, src]) => ({ shift: s.id, id, src })));
const isNotes = l => l.id === "notes";

test("every line in every Agency log comes apart and joins back to exactly itself", () => {
  for (const l of logs) for (const line of l.src.lines) assert.equal(parseLine(line).parts.map(p => p.text).join(""), line, `${l.shift}/${l.id}: ${line}`);
});

test("every log line (not the client notes) is recognised, and says when it happened", () => {
  for (const l of logs.filter(x => !isNotes(x))) for (const line of l.src.lines.filter(x => !x.startsWith("..."))) {  // "... 400 more lines ..." summaries are notes
    const r = parseLine(line);
    assert.ok(r.format, `${l.shift}/${l.id} not recognised: ${line}`);
    assert.ok(glance(r).when, `${l.shift}/${l.id}: no when: ${line}`);
  }
});

test("every field name and every coded value in the Agency logs is explained", () => {
  const missing = new Set();
  for (const l of logs) for (const line of l.src.lines) for (const p of parseLine(line).fields) {
    if (!p.known || !p.about) missing.add(`field ${p.key}`);
    if (CODED.includes(p.key) && !p.meaning) missing.add(`value ${p.key}=${p.value} (${l.shift}/${l.id})`);
  }
  assert.deepEqual([...missing], []);
});

test("explanations are short, plain and in house style", () => {
  for (const [k, f] of Object.entries(FIELDS)) {
    for (const t of [f, ...Object.values(f.ctx || {})]) {
      if (t.label) assert.ok(t.label.split(" ").length <= 6, `${k} label too long: ${t.label}`);
      if (t.about) assert.ok(t.about.split(" ").length <= 32, `${k} about too long`);
      assert.ok(!/\u2014/.test(JSON.stringify(t)), `${k}: no em dashes`);
    }
  }
  for (const [k, v] of Object.entries(VALUES)) { assert.ok(v.split(" ").length <= 20, `${k} too long`); assert.ok(!/\u2014/.test(v), `${k}: no em dashes`); }
});

test("the owner's example reads as who did what, when and from where", () => {
  const r = parseLine("2026-10-22 12:55:03 app=mail op=MailItemsAccessed user=r.hughes@fernhollowvets.example src=203.0.113.58 folder=Inbox items=214");
  const g = glance(r);
  assert.equal(g.when.text, "2026-10-22 12:55:03");
  assert.equal(g.who.text, "r.hughes@fernhollowvets.example");
  assert.equal(g.what.text, "MailItemsAccessed");
  assert.match(g.what.meaning, /opened or read emails/);
  assert.equal(g.from.text, "203.0.113.58");
  assert.match(r.fields.find(p => p.key === "src").label, /source/);
  assert.match(r.fields.find(p => p.key === "op").about, /operation/);
});

test("a field is explained for the log it is in", () => {
  assert.equal(explain("rule", "..", ["mail"]).label, "Rule name");
  assert.equal(explain("rule", "x", ["fw"]).label, "Firewall rule");
  assert.equal(explain("query", "a.example", ["dns"]).label, "Name looked up");
  const ua = parseLine("Oct 21 06:13:55 files01 useradd[3101]: new user: name=svcbackup2, UID=1005, GID=1005, home=/home/svcbackup2, shell=/bin/bash, from=/dev/pts/0");
  assert.equal(ua.fields.find(p => p.key === "from").label, "From which terminal");
  assert.equal(ua.fields.find(p => p.key === "name").value, "svcbackup2");
});

test("sudo's command runs to the end of the line; quoted values keep their spaces and quotes", () => {
  const s = parseLine("Oct 21 06:13:55 files01 sudo:  mokafor : TTY=pts/0 ; PWD=/home/mokafor ; USER=root ; COMMAND=/usr/sbin/useradd -m -s /bin/bash svcbackup2");
  assert.equal(s.fields.find(p => p.key === "COMMAND").value, "/usr/sbin/useradd -m -s /bin/bash svcbackup2");
  assert.equal(glance(s).who.text, "mokafor");
  const q = parseLine('2026-12-03 16:51:20 app=edr child="cmd.exe /c echo \\"hi\\" & whoami" note="a b"');
  assert.equal(q.fields.find(p => p.key === "child").value, 'cmd.exe /c echo "hi" & whoami');
  assert.equal(q.fields.find(p => p.key === "note").value, "a b");
  // A key=value inside a quoted value is part of that value, not a field of its own.
  const c = parseLine('2026-11-20 16:30:40 app=entra op="Update user" change="leaveDate=2026-11-20" account=enabled');
  assert.deepEqual(c.fields.map(p => p.key), ["app", "op", "change", "account"]);
});

test("a failed sign-in says why in its result", () => {
  const g = glance(parseLine("2026-10-20 08:57:40 app=vpn result=failure user=a@b.example src=203.0.113.7 country=DE mfa=- reason=bad_password"));
  assert.equal(g.result.text, "failure");
  assert.match(g.result.meaning, /failed: the password was wrong/);
});

test("the reader escapes the line, and a plain note says so", () => {
  const html = readerHtml(parseLine(`2026-11-18 21:40:11 event=review_created user=guest text="<script>fetch('x')</script>"`));
  assert.ok(!html.includes("<script>"));
  assert.match(html, /&lt;script&gt;/);
  assert.match(readerHtml(parseLine("Client: Pellow & Finch Logistics.")), /isn't a log entry/);
});

test("the field guide lists each field once, for every log", () => {
  for (const l of logs.filter(x => !isNotes(x))) {
    const g = fieldGuide(l.src.lines), keys = g.map(f => f.key || f.label);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(guideHtml(l.src.lines).includes("Field guide"), `${l.shift}/${l.id}`);
  }
});

// Evidence labs and missions (10 Dec): the same reader on their logs.
const labsJson = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const labList = Array.isArray(labsJson) ? labsJson : labsJson.labs || Object.values(labsJson);
const labLogs = labList.filter(l => l.artifact?.kind === "log").map(l => ({ id: l.id, lines: l.artifact.text.split("\n") }));
const missionLogs = readdirSync(new URL("../content/missions/", import.meta.url)).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(new URL(`../content/missions/${f}`, import.meta.url), "utf8"))).filter(m => m.log?.lines)
  .map(m => ({ id: m.id, lines: m.log.lines }));

test("lab and mission log lines come apart and join back exactly, and every field and code in them is explained", () => {
  const missing = new Set();
  for (const l of [...labLogs, ...missionLogs]) for (const line of l.lines) {
    const r = parseLine(line);
    assert.equal(r.parts.map(p => p.text).join(""), line, `${l.id}: ${line}`);
    for (const p of r.fields) {
      if (!p.known || !p.about) missing.add(`field ${p.key} (${l.id})`);
      if (CODED.includes(p.key) && !p.meaning) missing.add(`value ${p.key}=${p.value} (${l.id})`);
    }
  }
  assert.deepEqual([...missing], []);
});

test("every mission log line is recognised and says when it happened", () => {
  assert.ok(missionLogs.length >= 2);
  for (const l of missionLogs) for (const line of l.lines) {
    const r = parseLine(line);
    assert.ok(r.format, `${l.id} not recognised: ${line}`);
    assert.ok(glance(r).when, `${l.id}: no when: ${line}`);
  }
});

test("mail server lines: the queue ID, the program's own meaning of a field, and a proxy line", () => {
  const q = parseLine("Oct 21 08:51:13 mail01 postfix/qmgr[1187]: 2B7E41C0A5: from=<proofs@harlowprint.example>, size=14212, nrcpt=1 (queue active)");
  assert.equal(q.parts.find(p => p.label === "queue ID (which email)").text, "2B7E41C0A5");
  assert.equal(q.fields.find(p => p.key === "from").label, "Envelope sender");
  assert.equal(q.fields.find(p => p.key === "from").value, "proofs@harlowprint.example");
  const d = parseLine("Oct 21 09:41:06 mail01 dovecot: imap-login: Login: user=<priya.shah>, method=PLAIN, rip=203.0.113.77, lip=192.0.2.30, mpid=31904, TLS, session=<x9Ql0b0jmpDLcU1N>");
  assert.equal(d.fields.find(p => p.key === "method").label, "How the password was sent");
  assert.deepEqual([glance(d).who.text, glance(d).from.text], ["priya.shah", "203.0.113.77"]);
  const s = parseLine("Oct 21 09:28:55 proxy01 squid[2210]: 1792574935.115  73911 10.0.5.41 TCP_TUNNEL/200 48213 CONNECT login.ashby1ane.example:443 - HIER_DIRECT/203.0.113.77 -");
  assert.equal(s.format, "squid");
  assert.deepEqual([glance(s).from.text, glance(s).what.text], ["10.0.5.41", "login.ashby1ane.example:443"]);
});

// The reader labels a line; it must never answer a lab's question for the learner. The meanings it adds (field "about"
// text and coded values) are checked against every log lab's answers and the words its questions test.
test("the reader never explains a log lab's answer", () => {
  const BANNED = { "slow-network": [/jitter/i], "idor-log": [/doesn't match|ask why|isn't the person/i], "ransomware-timeline": [/first alarm|middle of the night/i] };
  for (const lab of labList.filter(l => l.artifact?.kind === "log")) {
    const said = lab.artifact.text.split("\n").flatMap(line => parseLine(line).fields.map(p => `${p.label} ${p.about} ${p.meaning}`)).join(" ");
    for (const st of lab.steps) {
      const answers = st.type === "choice" ? [st.options[st.answer]] : st.answers;
      for (const a of answers) if (a.split(" ").length >= 4) assert.ok(!said.toLowerCase().includes(a.toLowerCase()), `${lab.id} reader states an answer: ${a}`);
    }
    for (const re of BANNED[lab.id] || []) assert.ok(!re.test(said), `${lab.id}: reader says ${re}`);
  }
});
