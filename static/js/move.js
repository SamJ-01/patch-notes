// Move to another device (15 Dec, the owner's choice: no server and no account). The whole progress record travels
// inside a link: compressed, then base64url, after "#move/". The part of a link after # is never sent to a server, so
// nothing is uploaded. The You page shows the link as a QR code when it is small enough to scan from a screen, and
// always as a link to send or copy. Opening the link shows what it holds and asks before replacing anything
// (`moveView` in 08-you; the record goes through cleanProgress like any restored backup).
import qrcode from "./vendor/qrcode.js";

// A version 30 code (137 modules a side, about 1,700 characters at error correction L) is the most a phone camera
// reads reliably from a laptop screen at the size we draw it. Bigger records are sent as a link instead.
export const QR_MAX_MODULES = 137;
export const LOG_KEPT = 15;  // the You page shows the latest 15 XP entries; older history stays on the old device

const b64url = bytes => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = text => {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error("not base64url");
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  return Uint8Array.from(s, ch => ch.charCodeAt(0));
};
async function through(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

// Pure: what travels. The full record, with the XP history cut to what the You page shows.
export function movePayload(progress) {
  return { app: "patch-notes", version: 1, progress: { ...progress, log: (progress.log || []).slice(0, LOG_KEPT) } };
}

// "1" + deflate-raw when the browser can compress (all current ones), else "0" + the plain JSON.
export async function encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === "function") return "1" + b64url(await through(bytes, new CompressionStream("deflate-raw")));
  return "0" + b64url(bytes);
}
// Throws on anything that isn't a code made by encode(). The caller still cleans what comes out.
export async function decode(code) {
  const kind = String(code || "")[0], body = unb64url(String(code).slice(1));
  if (!body.length) throw new Error("empty");
  let bytes;
  if (kind === "1") {
    if (typeof DecompressionStream !== "function") throw new Error("this browser can't open compressed links");
    bytes = await through(body, new DecompressionStream("deflate-raw"));
  } else if (kind === "0") bytes = body;
  else throw new Error("unknown kind");
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export const moveLink = (base, code) => `${String(base).replace(/#.*$/, "")}#move/${code}`;

// Pure: the drawn size of a code with n modules in `room` pixels: whole pixels per module (fractional ones blur on a
// 1x screen and phone cameras then miss it), at least 3 each, else 0 (too dense here: send the link instead).
export const MIN_PX = 3;
// On a 2x or 3x screen (every phone) two CSS pixels are already four or six real ones, so `min` drops to 2 there.
export function qrPixels(n, room, min = MIN_PX) {
  const k = Math.floor(room / (n + 8));
  return k >= min ? k * (n + 8) : 0;
}

// Pure: the link as an SVG QR code (dark modules on white, four modules of quiet zone), or null when it's too big
// to scan from a screen. Error correction L keeps the code as small as possible; a screen has no smudges.
export function qrSvg(text, label = "QR code") {
  const q = qrcode(0, "L");
  q.addData(text, "Byte");
  try { q.make(); } catch (e) { return null; }  // longer than any QR code holds
  const n = q.getModuleCount();
  if (n > QR_MAX_MODULES) return null;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  const size = n + 8;
  return { modules: n, svg: `<svg class="mv-qrsvg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>` };
}

// Pure: what a record holds, in the words the confirm screen uses.
export function summary(p) {
  const n = o => Object.keys(o || {}).length;
  return { xp: Number(p?.xp) || 0, lessons: n(p?.done), labs: n(p?.labs), shifts: n(p?.agency), paths: n(p?.paths), questions: n(p?.exam) };
}

// The You page panel. ctx: { P, esc, base } (P is the current progress).
export async function mount(box, { P, base }) {
  const link = moveLink(base, await encode(movePayload(P)));
  const made = qrSvg(link, "QR code: open it on your other device to bring your progress across");
  const px = made ? qrPixels(made.modules, Math.min(420, (box.clientWidth || 320) - 20), globalThis.devicePixelRatio >= 2 ? 2 : MIN_PX) : 0, qr = px ? made : null;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  box.innerHTML = `<div class="mv-body">
      ${qr ? `<div class="mv-qr" style="width:${px + 20}px">${qr.svg.replace("<svg ", `<svg width="${px}" height="${px}" `)}</div>` : ""}
      <div class="mv-side">
        <p>${qr ? "Point your other device's camera at this code and open the link it finds. Or send yourself the link." : "There's too much progress here for one code to scan, so send yourself the link instead: by message, email or AirDrop."}</p>
        <div class="row">${canShare ? `<button class="btn brand" type="button" data-mv="share">Send the link</button>` : ""}<button class="btn ${canShare ? "ghost" : "brand"}" type="button" data-mv="copy">Copy the link</button></div>
        <label class="sr-only" for="mv-link">Your move link</label><input id="mv-link" class="mv-link" type="text" readonly value="">
        <p class="muted mv-small">Your progress is inside the link itself. Nothing is uploaded and there's no account. Anyone with the link can copy your progress, so send it only to yourself. The link is a snapshot: make a new one after more practice.</p>
        <p class="muted mv-msg" role="status" aria-live="polite"></p>
      </div></div>`;
  box.querySelector("#mv-link").value = link;
  const msg = box.querySelector(".mv-msg");
  box.addEventListener("click", async e => {
    const act = e.target.closest("[data-mv]")?.dataset.mv;
    if (act === "share") {
      try { await navigator.share({ title: "My Patch Notes progress", url: link }); msg.textContent = "Sent. Open it on your other device."; }
      catch (err) { if (err?.name !== "AbortError") msg.textContent = "Couldn't open sharing here. Copy the link instead."; }
    }
    if (act === "copy") {
      try { await navigator.clipboard.writeText(link); msg.textContent = "Link copied. Send it to yourself and open it on the other device."; }
      catch (err) { const i = box.querySelector("#mv-link"); i.focus(); i.select(); msg.textContent = "Select the link and copy it (Ctrl or Cmd + C)."; }
    }
  });
  return { link, qr: !!qr };
}
