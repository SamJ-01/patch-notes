// Clickable log lines for "Read this line" (10 Dec): the Agency desk, evidence labs and missions all show a log the same
// way. Each line the reader can take apart (logread.js) is a button; the picked one is pressed, arrow keys and Home/End
// move between them, and one row at a time is in the Tab order. The button's text is exactly the line, so the reader
// parses what the learner sees (markText only adds <mark> around search words).
import * as READ from "./logread.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// lines -> HTML for the inside of a <pre class="log-out">. `mark(line)` returns the line's HTML (escaped, with any
// search words marked). With `all`, every line is a button (a log where notes are read too); otherwise lines the reader
// doesn't recognise (titles, notes, command prompts) stay plain text.
export function rowsHtml(lines, { mark = esc, all = false } = {}) {
  return lines.map(l => (all || READ.parseLine(l).format
    ? `<button type="button" class="lr-row" tabindex="-1" aria-pressed="false">${mark(l)}</button>`
    : `<span class="lr-txt">${mark(l) || " "}</span>`)).join("");
}

// Whether any line in a log can be read.
export const readable = lines => (lines || []).some(l => READ.parseLine(l).format);

// One sentence for a screen reader when a line is picked.
export function sayGlance(read) {
  const g = READ.glance(read);
  return [["when", "When"], ["who", "Who"], ["what", "Did what"], ["from", "From"], ["result", "Result"]].filter(([k]) => g[k])
    .map(([k, w]) => `${w}: ${g[k].text}${g[k].meaning ? `, ${g[k].meaning}` : ""}`).join(". ");
}

// Mark `b` as the picked row (or the row whose text is `line`); keeps one row in the Tab order.
export function press(out, b) {
  const rows = [...out.querySelectorAll(".lr-row")];
  if (typeof b === "string") { const line = b; b = rows.find(r => r.textContent === line) || null; }
  rows.forEach(x => { const on = x === b; x.tabIndex = on ? 0 : -1; x.setAttribute("aria-pressed", String(on)); });
  if (!b && rows[0]) rows[0].tabIndex = 0;
  return b;
}

// Clicks and arrow keys on the rows call onRead(row, { key }) after pressing it. Wired once per <pre>.
export function wireRows(out, onRead) {
  if (!out || out.dataset.wired) return;
  out.dataset.wired = "1";
  out.addEventListener("click", e => { const b = e.target.closest(".lr-row"); if (b) { press(out, b); onRead(b, { key: false }); } });
  out.addEventListener("keydown", e => {
    const rows = [...out.querySelectorAll(".lr-row")], i = rows.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (to === undefined || !rows[to]) return;
    e.preventDefault();
    press(out, rows[to]);
    rows[to].focus();
    rows[to].scrollIntoView?.({ block: "nearest" });
    onRead(rows[to], { key: true });
  });
}
