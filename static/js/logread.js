// "Read this line" (10 Dec, the owner: someone who searches a log and gets back
// "12:55:03 app=mail op=MailItemsAccessed user=r.hughes@... src=203.0.113.58 folder=Inbox items=214"
// shouldn't have to search the web to know what op or src means). Pure: takes one log line apart into its fields,
// says what each field and each coded value means (logfields.js), and pulls out the five things a reader looks for
// first: when, who, what they did, from where, and whether it worked. The parts join back to exactly the line (tested),
// so the reading can never drift from the evidence. Used by the Agency desk; any log viewer can use it.

import { FIELDS, VALUES } from "./logfields.js";
import { FORMATS } from "./labs/anatomy.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = s => String(s || "").replace(/^./, c => c.toUpperCase());
// A value without its quotes or <angle brackets> (postfix and dovecot write user=<name>).
const unq = v => (/^".*"$/.test(v) ? v.slice(1, -1).replace(/\\"/g, '"') : /^<.*>$/.test(v) ? v.slice(1, -1) : v);
const sp = s => ({ text: s });

// key=value pairs inside a piece of text; anything between them is kept as plain text so nothing is lost.
function splitKV(text, label = null) {
  const re = /([A-Za-z_][\w.-]*)=("(?:[^"\\]|\\.)*"|[^\s,;]+)/g, out = [];
  let at = 0, m;
  while ((m = re.exec(text))) {
    const before = m.index ? text[m.index - 1] : " ";
    if (!/[\s;,]/.test(before)) { re.lastIndex = m.index + 1; continue; }
    if (m.index > at) out.push(/^[\s;,:]+$/.test(text.slice(at, m.index)) ? sp(text.slice(at, m.index)) : { text: text.slice(at, m.index), label: label || "what happened" });
    // sudo's COMMAND= runs to the end of the line, spaces and all.
    const whole = m[1] === "COMMAND" ? text.slice(m.index) : m[0];
    out.push({ text: whole, key: m[1], value: unq(whole.slice(m[1].length + 1)) });
    at = m.index + whole.length;
    re.lastIndex = at;
  }
  if (at < text.length) out.push(/^[\s;,]+$/.test(text.slice(at)) ? sp(text.slice(at)) : { text: text.slice(at), label: label || "what happened" });
  return out;
}

// The line's shape: a SIEM export (date, time, then key=value), sudo in auth.log, or one of the evidence labs' formats.
const SHAPES = [
  { id: "siem", re: /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(\s+)(.*=.*)$/, split: m => [{ text: m[1], label: "when" }, sp(m[2]), ...splitKV(m[3])] },
  { id: "sudo", re: /^([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d)( )(\S+)( )(sudo:)(\s+)(\S+)( : )(.*)$/,
    split: m => [{ text: m[1], label: "when" }, sp(m[2]), { text: m[3], label: "which machine" }, sp(m[4]), { text: m[5], label: "which program (sudo: run as admin)" }, sp(m[6]),
      { text: m[7], label: "who ran it" }, sp(m[8]), ...splitKV(m[9])] },
  // Squid's native access.log line, sent to syslog: time, elapsed, client, result/status, bytes, method, URL, user, peer, type.
  { id: "squid", re: /^([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d)( )(\S+)( )(squid\[\d+\]:)( )(\d+\.\d+)(\s+)(\d+)( )(\S+)( )(\S+\/\d+)( )(\d+)( )(\S+)( )(\S+)( )(\S+)( )(\S+)( )(\S+)$/,
    split: m => [{ text: m[1], label: "when" }, sp(m[2]), { text: m[3], label: "which machine" }, sp(m[4]), { text: m[5], label: "which program (squid: the web proxy)" }, sp(m[6]),
      { text: m[7], label: "when again (Unix time: seconds since 1970)" }, sp(m[8]), { text: m[9], label: "how long it lasted (ms)" }, sp(m[10]),
      { text: m[11], label: "which computer (client IP)" }, sp(m[12]), { text: m[13], label: "result (squid's code / HTTP status)" }, sp(m[14]),
      { text: m[15], label: "size sent (bytes)" }, sp(m[16]), { text: m[17], label: "method (CONNECT opens an HTTPS tunnel)" }, sp(m[18]),
      { text: m[19], label: "what they asked for (site and port)" }, sp(m[20]), { text: m[21], label: "proxy login (- = none)" }, sp(m[22]),
      { text: m[23], label: "how it was fetched / server IP" }, sp(m[24]), { text: m[25], label: "content type (- = unknown)" }] },
];

export function parseLine(line) {
  line = String(line ?? "");
  let format = null, parts = null;
  for (const s of SHAPES) { const m = line.match(s.re); if (m) { format = s.id; parts = s.split(m); break; } }
  if (!parts) for (const f of FORMATS) {
    const m = line.match(f.re);
    if (!m) continue;
    format = f.id;
    // A labelled part that holds key=value pairs (useradd's "name=svcbackup2, UID=1005, ...") is split further.
    parts = f.split(m).flatMap(([text, label]) => (label === null ? [sp(text)] : /\w=/.test(text) ? splitKV(text, label) : [{ text, label }]));
    break;
  }
  // Any other syslog line (auth.log, syslog): when, machine, program, then the message.
  // A mail server's lines start with the email's queue ID (postfix, opendkim), which ties them to one email.
  let prog = "";
  if (!parts) {
    const m = line.match(/^([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d)( )(\S+)( )([\w.\/-]+(?:\[\d+\])?:)(\s+)(.+)$/);
    if (m) {
      format = "syslog"; prog = m[5].replace(/[[/:].*$/, "");
      const q = m[7].match(/^([0-9A-F]{8,12})(: )(.*)$/);
      parts = [{ text: m[1], label: "when" }, sp(m[2]), { text: m[3], label: "which machine" }, sp(m[4]), { text: m[5], label: "which program" }, sp(m[6]),
        ...(q ? [{ text: q[1], label: "queue ID (which email)" }, sp(q[2]), ...splitKV(q[3])] : splitKV(m[7]))];
    }
  }
  if (!parts) return { format: null, line, parts: [sp(line)], fields: [], ctx: [] };
  const val = k => parts.find(p => p.key === k)?.value;
  // The context a field is explained in: the system (app=), what was done (op=), the log's format and the program.
  const ctx = [val("app"), val("op"), format, prog].filter(Boolean);
  for (const p of parts) if (p.key) Object.assign(p, explain(p.key, p.value, ctx));
  return { format, line, parts, ctx, fields: parts.filter(p => p.key) };
}

// What a field means here, and what its value means if it's a code.
export function explain(key, value, ctx = []) {
  const f = Object.hasOwn(FIELDS, key) ? FIELDS[key] : null;
  const over = f?.ctx ? ctx.map(c => (Object.hasOwn(f.ctx, c) ? f.ctx[c] : null)).find(Boolean) : null;
  const k = `${key}:${value}`;
  return { label: over?.label || f?.label || key, about: over?.about || f?.about || "", meaning: Object.hasOwn(VALUES, k) ? VALUES[k] : "", known: !!f };
}

// The five things to read first. Each is { text, meaning } or absent.
const WHO = ["user", "account", "by", "client", "host"], WHAT = ["op", "event", "eventName", "action", "sig"], FROM = ["src", "actor_ip", "ip", "rip", "client-ip", "source"], RESULT = ["result", "verdict", "status"];
export function glance(read) {
  const pick = keys => { for (const k of keys) { const p = read.parts.find(x => x.key === k && !(k === "account" && x.meaning)); if (p) return { text: p.value, meaning: p.meaning }; } return null; };
  // Positional parts keep sshd's "for " and "from " words in the line; the glance drops them.
  // Windows ping's "Reply from 203.0.113.40:" and a program's "sshd[812]:" lose their framing words too.
  const byLabel = re => { const p = read.parts.find(x => !x.key && x.label && re.test(x.label)); return p ? { text: p.text.trim().replace(/^(for (invalid user )?|from |Reply from )/, "").replace(/:$/, ""), meaning: "" } : null; };
  const out = {
    when: byLabel(/^when/),
    system: pick(["app"]) || byLabel(/^which program/),
    who: pick(WHO) || byLabel(/account|who ran|who answered/),
    what: pick(WHAT) || byLabel(/what happened|what they asked/) || byLabel(/^kind of event/),
    from: pick(FROM) || byLabel(/from where|client IP/),
    result: pick(RESULT) || byLabel(/^result/),
  };
  const why = read.parts.find(x => x.key === "reason");
  if (out.result && why) out.result.meaning = [out.result.meaning, why.meaning].filter(Boolean).join(": ");
  return out;
}

// Every field used in a log, once, in the order it first appears, explained for the line it first appears on.
// Logs without key=value pairs (auth.log, web server logs) list their parts by position instead, with an example.
export function fieldGuide(lines) {
  const seen = new Map();
  for (const l of lines || []) for (const p of parseLine(l).parts) {
    const id = p.key || p.label;
    if (!id || seen.has(id)) continue;
    seen.set(id, p.key ? { key: p.key, label: p.label, about: p.about } : { key: null, label: p.label, about: "", example: p.text.trim() });
  }
  return [...seen.values()];
}

// --- drawing (strings only; the caller puts them on the page) ---
// A field from a pasted log that logfields.js doesn't list (every field in the site's own logs is listed; tested).
const UNKNOWN = "Not in this page's list of fields yet. Its name and the value next to it are usually the best clue.";
const GLANCE = [["when", "When"], ["system", "Logged by"], ["who", "Who"], ["what", "Did what"], ["from", "From where"], ["result", "Result"]];

// With `pick`, each part is a button (data-anat-part = its index in read.parts) that the page can use to find that part
// in the log; the caller sets aria-pressed.
export function readerHtml(read, { gloss = esc, pick = false } = {}) {
  if (!read.parts.some(p => p.key || p.label)) return `<p class="lr-none">This line isn't a log entry (it's a note or a summary of lines left out): read it as written.</p>`;
  let n = 0;
  const chips = read.parts.map((p, i) => {
    if (!p.key && !p.label) return `<span class="lr-gap">${esc(p.text)}</span>`;
    const t = p.text.trim(), inner = `<span class="lr-t">${esc(t)}</span><span class="lr-l">${esc(cap(p.label))}</span>`;
    return pick ? `<button type="button" class="lr-chip c${n++ % 8}" data-anat-part="${i}" aria-pressed="false" aria-label="Find ${esc(p.label)} in the log: ${esc(t)}">${inner}</button>`
      : `<span class="lr-chip c${n++ % 8}">${inner}</span>`;
  }).join("");
  const g = glance(read);
  const tiles = GLANCE.filter(([k]) => g[k]).map(([k, h]) => `<div class="lr-tile${g[k].text.length > 28 ? " lr-wide" : ""}"><dt>${h}</dt><dd><span class="mono">${esc(g[k].text)}</span>${g[k].meaning ? `<small>${esc(g[k].meaning)}</small>` : ""}</dd></div>`).join("");
  const rows = read.fields.map(p => `<li><code>${esc(p.key)}</code><div><b>${esc(p.label)}</b>${p.meaning ? `<span class="lr-v"><span class="mono">${esc(p.value)}</span>: ${esc(p.meaning)}</span>` : ""}${p.about ? `<p>${gloss(p.about)}</p>` : `<p>${UNKNOWN}</p>`}</div></li>`).join("");
  return `<p class="lr-line" aria-label="The line taken apart">${chips}</p>
    <dl class="lr-glance">${tiles}</dl>
    ${rows ? `<details class="lr-all"><summary>Every field on this line (${read.fields.length})</summary><ul class="lr-fields">${rows}</ul></details>` : ""}`;
}

export function guideHtml(lines, { gloss = esc } = {}) {
  const list = fieldGuide(lines);
  if (!list.length) return "";
  return `<details class="lr-guide"><summary>Field guide: what the ${list.length} parts of a line in this log mean</summary>
    <dl>${list.map(f => `<div><dt>${f.key ? `<code>${esc(f.key)}</code> ` : ""}${esc(cap(f.label))}</dt><dd>${f.key ? (f.about ? gloss(f.about) : UNKNOWN) : `For example <span class="mono">${esc(f.example)}</span>`}</dd></div>`).join("")}</dl></details>`;
}
