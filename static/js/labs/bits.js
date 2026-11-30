// "Bits on the wire" (29 Nov): binary, hex and ASCII, seen moving. Type a word and watch each character become a number,
// the number become eight bits, and the bits cross a cable as high and low signals before the far end rebuilds the word.
// Then build bytes by hand with eight switches, each labelled with its place value, and see the same byte as binary,
// hex (one digit per four bits) and a character. Course: Week 1 "Binary, Hex, ASCII"; the bits feed subnetting next.
// Pure rules (byteOf, encode, describe, fromBits, wave, judge) are tested in tests/bits.test.mjs; mount() draws.
import { hw } from "../hw.js";
import { stream, reducedMotion } from "../wire.js";
import { hintLadder } from "./hints.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];

const bin8 = n => n.toString(2).padStart(8, "0");
const hex2 = n => "0x" + n.toString(16).toUpperCase().padStart(2, "0");

// One byte, every way of writing it. ch is the character for printable ASCII (32 to 126), otherwise null with a note.
export function describe(dec) {
  const ch = dec >= 32 && dec <= 126 ? String.fromCharCode(dec) : null;
  const note = ch === " " ? "A space: it's a character too, number 32."
    : ch ? null
    : dec < 32 ? "A control character (0 to 31): not printed, it tells the receiver to do something, like start a new line (10)."
    : dec === 127 ? "DEL, a control character: not printed."
    : "Not ASCII: ASCII stops at 127. In UTF-8 a byte this high is only ever part of a longer character.";
  return { dec, hex: hex2(dec), bin: bin8(dec), ch, note, sum: PLACES.filter(p => dec & p).join(" + ") || "0" };
}
export const byteOf = ch => {
  const c = ch.codePointAt(0);
  return c >= 32 && c <= 126 ? describe(c) : null;
};
// A message as bytes; characters ASCII can't carry are listed in bad (in UTF-8 they take two to four bytes).
export function encode(text) {
  const bytes = [], bad = [];
  for (const ch of [...String(text)]) { const b = byteOf(ch); b ? bytes.push(b) : bad.includes(ch) || bad.push(ch); }
  return { bytes, bad };
}
export const fromBits = bits => bits.reduce((n, b, i) => n + (b ? PLACES[i] : 0), 0);

// The signal for one byte, most significant bit first: high for 1, low for 0, held for the whole bit (NRZ).
// Returns an SVG path from x0, w wide, between y hi and lo.
export function wave(bin, { x0 = 0, w = 320, hi = 10, lo = 50 } = {}) {
  const cell = w / bin.length, y = b => b === "1" ? hi : lo;
  let d = `M${x0} ${y(bin[0])}`;
  [...bin].forEach((b, i) => {
    if (i && b !== bin[i - 1]) d += `V${y(b)}`;
    d += `H${+(x0 + cell * (i + 1)).toFixed(2)}`;
  });
  return d;
}

// Which objectives a learner's actions meet. history: { type: "send", bytes: [dec...] } and { type: "byte", dec }.
export function judge(history) {
  const made = new Set(history.filter(h => h.type === "byte").map(h => h.dec));
  return {
    send: history.some(h => h.type === "send" && h.bytes.length),
    upper: made.has(65),
    lower: made.has(97),
    digit: made.has(55),
    full: made.has(255),
  };
}

// The guided route (30 Nov): the byte each objective needs. "Do this step for me" turns on every switch it needs but the
// last, so the learner's own press makes the byte. Pure; tested to meet each objective.
export const TARGET = { upper: 65, lower: 97, digit: 55, full: 255 };
export function planByte(dec) {
  const want = [...dec.toString(2).padStart(8, "0")].map(Number), last = want.lastIndexOf(1);
  return { preset: want.map((b, i) => (i === last ? 0 : b)), last };
}
export function mount(root, lab, { solved = [], onPart = () => {}, onComplete = () => {}, backHref = "#missions", backLabel = "Practise" } = {}) {
  const done = new Set(solved), history = [], bits = [0, 0, 0, 0, 0, 0, 0, 0];
  let finished = lab.tasks.every(t => done.has(t.id)), busy = false;
  root.innerHTML = `<div class="bw-lab">
    <div class="view-head"><a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
      <div class="eyebrow">Experiment · ${esc(lab.track)} · ${lab.minutes} min</div><h1>${esc(lab.title)}</h1><p>${esc(lab.intro)}</p></div>
    <section class="panel bw-send" aria-labelledby="bw-send-h"><h2 id="bw-send-h">Send a word down the wire</h2>
      <form class="bw-form" id="bw-form"><label for="bw-text">Message</label><input id="bw-text" maxlength="12" value="Hi" autocomplete="off" spellcheck="false"><button class="btn brand" id="bw-go">Send →</button></form>
      <p class="bw-bad" id="bw-bad" hidden></p>
      <div class="bw-stage">
        <svg class="bw-wire" viewBox="0 56 600 104" aria-hidden="true">
          <path class="bw-cable-shadow" d="M118 118 C 230 160, 370 160, 482 118"/>
          <path class="bw-cable" id="bw-path" d="M118 118 C 230 160, 370 160, 482 118"/>
          <g>${hw("laptop", 80, 98, 1.25)}<text class="tap-lbl" x="80" y="148">Sender</text></g>
          <g>${hw("laptop", 520, 98, 1.25)}<text class="tap-lbl" x="520" y="148">Receiver</text></g>
          <g id="bw-fly"></g>
        </svg>
        <div class="bw-now" id="bw-now" aria-hidden="true"></div>
      </div>
      <div class="bw-ends">
        <div><h3>What the sender turns it into</h3><table class="bw-tbl"><thead><tr><th scope="col">Character</th><th scope="col">Number</th><th scope="col">Hex</th><th scope="col">Bits</th></tr></thead><tbody id="bw-rows"></tbody></table></div>
        <div><h3>What arrives</h3><div class="bw-recv" id="bw-recv"><span class="muted">Nothing yet</span></div><div class="bw-rbyte" id="bw-rbyte" aria-hidden="true"></div></div>
      </div>
      <p class="sr-only" aria-live="polite" id="bw-say"></p>
    </section>
    <section class="panel bw-build" aria-labelledby="bw-build-h"><h2 id="bw-build-h">Build a byte</h2>
      <p class="muted">Each switch is one bit, worth the number above it. Add up the ones that are on.</p>
      <div class="bw-switches" role="group" aria-label="Eight bits, most significant first">${PLACES.map((p, i) => `<button type="button" class="bw-sw" data-bit="${i}" aria-pressed="false" aria-label="Bit worth ${p}"><small>${p}</small><b>0</b></button>`).join("")}</div>
      <div class="bw-read" id="bw-read" aria-live="polite"></div>
      <div class="row"><button type="button" class="btn ghost" id="bw-sendbyte">Send this byte</button><button type="button" class="btn ghost" id="bw-clear">All off</button></div>
    </section>
    <section class="panel"><div class="panel-title"><h2>Objectives</h2><span class="mono" id="bw-n"></span></div><ol class="sq-tasks" id="bw-tasks"></ol></section>
    <details class="tbl simplification"><summary>How this differs from a real network</summary><p>${esc(lab.simplification)}</p></details>
  </div>`;
  const $ = q => root.querySelector(q);
  const NS = "http://www.w3.org/2000/svg";
  const say = t => { $("#bw-say").textContent = t; };

  const act = id => {
    if (id === "send") { $("#bw-text").value = "Hi"; $("#bw-go").focus(); return; }
    if (!(id in TARGET) || busy) return;
    const p = planByte(TARGET[id]); p.preset.forEach((b, i) => { bits[i] = b; }); drawBuild();
    const sw = root.querySelector(`.bw-sw[data-bit="${p.last}"]`); sw.focus(); sw.classList.add("bw-next");
    say(`Switches set except the one worth ${PLACES[p.last]}. Press it to finish ${TARGET[id]}.`);
  };
  const ladder = hintLadder(root, () => drawTasks(), act);  // Hint, More help, Show me the answer, Do this step for me (labs/hints.js)
  const drawTasks = () => {
    const got = judge(history);
    lab.tasks.forEach(t => { if (got[t.id] && !done.has(t.id)) { done.add(t.id); onPart(t.id); } });
    $("#bw-tasks").innerHTML = lab.tasks.map(t => `<li class="${done.has(t.id) ? "got" : ""}">${done.has(t.id) ? "✓ " : ""}${esc(t.text)}${done.has(t.id) ? `<span class="vl-why">${esc(t.why)}</span>` : ladder(t)}</li>`).join("");
    $("#bw-n").textContent = `${done.size}/${lab.tasks.length}`;
    if (!finished && lab.tasks.every(t => done.has(t.id))) { finished = true; onComplete(); globalThis.PN_patch?.("Bits, bytes, hex and text: the same thing written four ways.", 5000); }
  };

  // The byte in flight, drawn as its signal: one cell per bit, lit as that bit leaves.
  const drawNow = (b, sent = -1) => {
    $("#bw-now").innerHTML = b ? `<div class="bw-now-h"><b>${esc(b.ch === " " ? "space" : b.ch ?? b.hex)}</b><span>${b.dec} · ${b.hex}</span></div>
      <svg viewBox="0 0 320 64" class="bw-sig"><path class="bw-sig-base" d="M0 50H320"/><path class="bw-sig-line" d="${wave(b.bin)}"/>
      ${[...b.bin].map((x, i) => `<rect class="bw-cell${i <= sent ? " gone" : ""}" x="${i * 40}" y="2" width="40" height="52"/><text class="bw-cell-t" x="${i * 40 + 20}" y="62">${x}</text>`).join("")}</svg>` : "";
  };
  const drawRecv = (text, partial = []) => {
    $("#bw-recv").innerHTML = text ? `<span class="bw-rtext">${esc(text)}</span>` : `<span class="muted">Nothing yet</span>`;
    $("#bw-rbyte").innerHTML = partial.length ? `<span class="mono">${partial.join("")}${"·".repeat(8 - partial.length)}</span>` : "";
  };

  async function send(bytes) {
    if (busy || !bytes.length) return;
    busy = true; $("#bw-go").disabled = $("#bw-sendbyte").disabled = true;
    history.push({ type: "send", bytes: bytes.map(b => b.dec) });
    $("#bw-rows").innerHTML = bytes.map((b, i) => `<tr data-row="${i}"><td class="mono">${esc(b.ch === " " ? "space" : b.ch ?? "·")}</td><td>${b.dec}</td><td class="mono">${b.hex}</td><td class="mono">${b.bin.slice(0, 4)} ${b.bin.slice(4)}</td></tr>`).join("");
    let got = "";
    drawRecv(got);
    for (const [k, b] of bytes.entries()) {
      root.querySelectorAll("#bw-rows tr").forEach(r => r.classList.toggle("now", +r.dataset.row === k));
      drawNow(b);
      const fly = $("#bw-fly"), path = $("#bw-path"), partial = [];
      if (!fly) break;
      const els = [...b.bin].map(x => {
        const g = document.createElementNS(NS, "g"); g.setAttribute("class", `bw-bit ${x === "1" ? "one" : "zero"}`);
        g.innerHTML = `<rect x="-11" y="-11" width="22" height="22" rx="5"/><text y="4.5">${x}</text>`;
        fly.append(g); return g;
      });
      let left = 0;
      const tick = setInterval(() => { drawNow(b, left++); if (left >= 8) clearInterval(tick); }, reducedMotion() ? 120 : 150);
      await stream(path, els, { ms: 900, gap: 150, onArrive: i => { partial.push(b.bin[i]); drawRecv(got, partial); } });
      clearInterval(tick);
      if (!root.isConnected) return;
      got += b.ch ?? "·"; drawRecv(got);
      $("#bw-recv").classList.remove("bw-popped"); void $("#bw-recv").offsetWidth; $("#bw-recv").classList.add("bw-popped");
    }
    say(`Sent ${bytes.length} byte${bytes.length === 1 ? "" : "s"}. Received: ${got}`);
    root.querySelectorAll("#bw-rows tr").forEach(r => r.classList.remove("now"));
    drawNow(null);
    busy = false; $("#bw-go").disabled = $("#bw-sendbyte").disabled = false;
    drawTasks();
  }

  const drawBuild = () => {
    const d = describe(fromBits(bits));
    root.querySelectorAll(".bw-sw").forEach((b, i) => { b.classList.toggle("on", !!bits[i]); b.setAttribute("aria-pressed", String(!!bits[i])); b.querySelector("b").textContent = bits[i]; });
    $("#bw-read").innerHTML = `<div class="bw-nib"><span><b class="mono">${d.bin.slice(0, 4)}</b><i>${d.hex[2]}</i></span><span><b class="mono">${d.bin.slice(4)}</b><i>${d.hex[3]}</i></span></div>
      <dl class="bw-dl"><div><dt>Number</dt><dd>${d.dec}<small>${esc(d.sum)}</small></dd></div><div><dt>Hex</dt><dd class="mono">${d.hex}<small>one hex digit per four bits</small></dd></div>
      <div><dt>Character</dt><dd class="mono">${d.ch === " " ? "(space)" : d.ch ? esc(d.ch) : "none"}<small>${esc(d.note || "ASCII")}</small></dd></div></dl>`;
    $("#bw-sendbyte").disabled = busy || !d.ch;
  };

  root.addEventListener("click", e => {
    const sw = e.target.closest(".bw-sw");
    if (sw) { root.querySelectorAll(".bw-next").forEach(n => n.classList.remove("bw-next")); const i = +sw.dataset.bit; bits[i] = bits[i] ? 0 : 1; history.push({ type: "byte", dec: fromBits(bits) }); drawBuild(); drawTasks(); return; }
    if (e.target.closest("#bw-clear")) { bits.fill(0); drawBuild(); return; }
    if (e.target.closest("#bw-sendbyte")) { const d = describe(fromBits(bits)); if (d.ch) send([d]); }
  });
  $("#bw-form").addEventListener("submit", e => {
    e.preventDefault();
    const { bytes, bad } = encode($("#bw-text").value);
    $("#bw-bad").hidden = !bad.length;
    $("#bw-bad").textContent = bad.length ? `${bad.join(" ")} ${bad.length === 1 ? "isn't" : "aren't"} ASCII, so ${bad.length === 1 ? "it was" : "they were"} left out. In UTF-8 such characters take two to four bytes each.` : "";
    send(bytes);
  });
  drawRecv(""); drawBuild(); drawTasks();
}
