// The bench labs' drawing kit (23 Dec): the print room, phone pile, office kit, safe hands and manner labs all draw
// from here, so their pictures match the house device drawings (hw.js) and the room standard (docs/diagram-standard.md):
// solid 3/4-view devices with a lit top and shaded side, standing on soft shadows in one dark room, in both themes.
// Pure strings in a 480 x 320 picture. Styles are .bk-* in site.css; devices carry the shared hw-* classes.
// Words in a picture are only what the thing itself would show (a screen, a label on a box); facts sit beside it.
import { hw, hwSlab } from "../hw.js";
export { hw, hwSlab };

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = v => +v.toFixed(1);
export const pts = list => list.map(p => `${n(p[0])} ${n(p[1])}`).join("L");
export const poly = (cls, list) => `<path class="${cls}" d="M${pts(list)}Z"/>`;

// The room: the light and the corner radius are the svg's own CSS background. cls keeps each lab's own class.
export const room = (cls, label, place, body) => `<svg class="bk-svg ${cls}" viewBox="0 0 480 320" role="img" aria-label="${esc(label)}">
  <text class="bk-place" x="18" y="26">${esc(place)}</text>${body}</svg>`;
export const g = (x, y, body, s = 1, cls = "", rot = 0) => `<g${cls ? ` class="${cls}"` : ""} transform="translate(${x},${y})${rot ? ` rotate(${rot})` : ""}${s !== 1 ? ` scale(${s})` : ""}">${body}</g>`;
export const shadow = (cx, cy, rx, ry = rx * 0.13) => `<ellipse class="bk-shadow" cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
export const text = (cls, x, y, s, mid = false) => `<text class="${cls}" x="${x}" y="${y}"${mid ? ' text-anchor="middle"' : ""}>${esc(s)}</text>`;
export const name = (x, y, s) => text("bk-name", x, y, s, true);
// A cable lies on the floor: a dark curve with a thin lit edge.
export const cable = (d, cls = "") => `<path class="bk-cable" d="${d}"/><path class="bk-cable-lit${cls ? " " + cls : ""}" d="${d}"/>`;
export const waves = (x, y, rot = 0, cls = "") => g(x, y, [10, 19, 28].map(r => `<path class="bk-wave ${cls}" d="M${n(-r * 0.7)} ${n(-r * 0.7)}A${r} ${r} 0 0 1 ${n(r * 0.7)} ${n(-r * 0.7)}"/>`).join(""), 1, "", rot);
export const heat = (x, y, count = 3, gap = 16) => `<g class="bk-heat">${Array.from({ length: count }, (_, i) => `<path d="M${x + i * gap} ${y}q-6-7 0-14t0-14"/>`).join("")}</g>`;
export const glow = (cls, cx, cy, r) => `<circle class="bk-glow ${cls}" cx="${cx}" cy="${cy}" r="${r}"/><circle class="bk-lamp ${cls}" cx="${cx}" cy="${cy}" r="${n(r * 0.45)}"/>`;

// What a screen shows: its own little picture, clipped to the glass.
export const screen = (x, y, w, h, body, [vw, vh] = [w, h]) => `<rect class="hw-screen" x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5"/><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}">${body}<path class="bk-glare" d="M${n(vw * 0.62)} 0h${n(vw * 0.2)}l-${n(vh * 0.5)} ${vh}h-${n(vw * 0.2)}z"/></svg>`;

// A monitor on its stand. (x, y) is the top left of the front; the body is drawn at screen size w x h plus its frame.
export const monitor = (x, y, w, h, body = "", { stand = 30, led = "" } = {}) => `${shadow(x + w / 2 + 6, y + h + stand + 6, w * 0.42)}
  <path class="hw-body" d="M${x + w / 2 - 9} ${y + h}h18v${stand - 6}h-18z"/><path class="hw-body hw-top" d="M${x + w / 2 - 38} ${y + h + stand + 4}h72l8-13h-64z"/><path class="hw-body hw-side" d="M${x + w / 2 - 38} ${y + h + stand + 4}h72v4h-72z"/>
  ${hwSlab(x, y, w, h, 6, 8)}${screen(x + 7, y + 7, w - 14, h - 20, body)}<circle class="hw-led ${led}" cx="${x + w - 12}" cy="${y + h - 6.5}" r="1.8"/>`;

// A laptop, lid up. The deck is mapped through at(u, v), so a swollen battery lifts keys, trackpad and edge together.
export function laptop(x, y, w, body = "", { bulge = 0, deep = 62, lid = w * 0.56, lean = 26, peak = 0.62 } = {}) {
  const top = y + lid, lift = (u, v) => bulge * Math.sin(Math.PI * u) * Math.max(0, 1 - Math.abs(v - peak) * 0.9);
  const at = (u, v) => [x + u * w - v * lean, top + v * deep - lift(u, v)], run = (v, dy = 0) => Array.from({ length: 13 }, (_, i) => { const p = at(i / 12, v); return [p[0], p[1] + dy]; });
  const patch = (cls, u0, v0, u1, v1) => { const e = []; for (let i = 0; i <= 6; i++) e.push(at(u0 + (u1 - u0) * i / 6, v0)); for (let i = 6; i >= 0; i--) e.push(at(u0 + (u1 - u0) * i / 6, v1)); return poly(cls, e); };
  let keys = "";
  for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) keys += patch("bk-key", 0.06 + c * 0.0685, 0.07 + r * 0.125, 0.06 + c * 0.0685 + 0.056, 0.07 + r * 0.125 + 0.095);
  const fl = [x - lean, top + deep], fr = [x + w - lean, top + deep], br = [x + w, top];
  const front = run(1), base = [[fr[0], fr[1] + 9], [fl[0], fl[1] + 9]];
  return `${shadow(x + w / 2 - lean / 2, top + deep + 10, w * 0.56)}
    ${poly("hw-body hw-side", [[fr[0], fr[1]], br, [br[0], br[1] + 8], [fr[0], fr[1] + 9]])}
    ${bulge ? `<path class="bk-pouch" d="M${pts(front)}L${n(fr[0])} ${n(fr[1] + 4)}L${n(fl[0])} ${n(fl[1] + 4)}Z"/><path class="hw-body" d="M${n(fl[0])} ${n(fl[1] + 3)}H${n(fr[0])}V${n(fr[1] + 9)}H${n(fl[0])}Z"/>` : poly("hw-body", [...front, ...base])}
    ${poly("hw-body hw-top bk-deck", [...run(0), ...run(1).reverse()])}${keys}${patch("bk-pad", 0.36, 0.64, 0.64, 0.93)}
    ${bulge ? `<path class="bk-strain" d="M${pts(front)}"/>` : ""}
    ${hwSlab(x, y, w, lid, 5, 6)}${screen(x + 7, y + 7, w - 14, lid - 15, body)}`;
}

// A phone or tablet, face on. The screen body is drawn in its own w x h units.
export const handset = (x, y, w, h, body = "", { r = 14, edge = 7, d = 8 } = {}) => `${shadow(x + w / 2 + 4, y + h + 5, w * 0.55)}${hwSlab(x, y, w, h, r, d)}
  ${screen(x + edge, y + edge + 6, w - edge * 2, h - edge * 2 - 12, body)}<circle class="hw-port" cx="${x + w / 2}" cy="${y + edge}" r="2"/><path class="hw-line" d="M${x + w / 2 - 10} ${y + h - edge}h20"/>`;

// An office laser printer: output tray in the lid, panel, toner door, paper drawer. open shows the fuser inside.
export function laser(x, y, { panel = "", led = "", page = true, open = "" } = {}) {
  const T = (u, v) => [x + u + v * 26, y - v * 26];
  return `${shadow(x + 104, y + 128, 118, 13)}${hwSlab(x, y, 194, 124, 7, 26)}
    ${poly("bk-recess", [T(18, 0.14), T(140, 0.14), T(140, 0.86), T(18, 0.86)])}
    ${page ? `${poly("bk-paper", [T(36, 0.2), T(118, 0.2), T(118, 0.78), T(36, 0.78)])}` : ""}
    <path class="hw-vent" d="${[0, 1, 2, 3, 4].map(i => `M${x + 200} ${y + 34 + i * 8}l14-14`).join("")}"/>
    ${open || `<rect class="bk-seam" x="${x + 10}" y="${y + 12}" width="104" height="58" rx="5"/><path class="bk-grip" d="M${x + 44} ${y + 20}h36"/>`}
    ${screen(x + 119, y + 14, 68, 32, panel)}<circle class="hw-led ${led}" cx="${x + 129}" cy="${y + 58}" r="3"/>${[0, 1, 2].map(i => `<circle class="bk-key" cx="${x + 146 + i * 13}" cy="${y + 58}" r="4"/>`).join("")}
    <rect class="bk-seam" x="${x + 7}" y="${y + 80}" width="180" height="36" rx="4"/><path class="bk-grip" d="M${x + 74} ${y + 92}h46"/><rect class="hw-port" x="${x + 172}" y="${y + 86}" width="6" height="22" rx="2"/><rect class="bk-gauge" x="${x + 173}" y="${y + 95}" width="4" height="12" rx="1"/>`;
}
// A home inkjet: low and wide, a scanner lid on top, paper out of the front, four ink tanks behind a window.
export const inkjet = (x, y) => `${shadow(x + 104, y + 100, 120, 13)}${hwSlab(x, y + 14, 194, 80, 10, 28)}${hwSlab(x + 2, y, 190, 17, 6, 27)}<path class="bk-grip" d="M${x + 80} ${y + 10}h36"/>
  <rect class="hw-port" x="${x + 16}" y="${y + 54}" width="112" height="20" rx="3"/>${poly("bk-paper", [[x + 30, y + 64], [x + 114, y + 64], [x + 106, y + 106], [x + 16, y + 106]])}
  <rect class="hw-port" x="${x + 140}" y="${y + 50}" width="44" height="28" rx="3"/>${["k", "c", "m", "y"].map((c, i) => `<rect class="bk-ink ${c}" x="${x + 144 + i * 10}" y="${y + 62}" width="7" height="13" rx="1"/>`).join("")}
  ${screen(x + 16, y + 27, 48, 18, "")}<circle class="hw-led" cx="${x + 176}" cy="${y + 36}" r="3"/>`;

// A printed page held up to read, w x h, with rows of print. fault draws over it (local units).
export const sheet = (x, y, { w = 122, h = 158, rot = 0, body = "", ink = true, cls = "" } = {}) => g(x, y, `<rect class="bk-sheetshade" x="5" y="7" width="${w}" height="${h}" rx="2"/><rect class="bk-paper" width="${w}" height="${h}" rx="2"/>
  ${ink ? `<g class="bk-print"><rect x="12" y="14" width="62" height="9" rx="1.5"/>${[36, 49, 62, 75, 96, 109, 122, 135].map((ly, i) => `<rect x="12" y="${ly}" width="${[98, 92, 98, 58, 98, 88, 96, 44][i]}" height="6.5" rx="1.2"/>`).join("")}</g>` : ""}${body}`, 1, `bk-sheet ${cls}`, rot);

// The site's cast (docs/image-style.md): faceless, matte plaster heads and hands, staff in navy, the public in grey.
// (x, y) is between the feet; about 150 tall at s = 1. pose: stand, arms (thrown up), walk, seat (no legs), reach.
export function person(x, y, { s = 1, wear = "navy", pose = "stand", flip = false } = {}) {
  const arms = { stand: ["M-19-106q-8 24-4 50", "M19-106q8 24 4 50"], arms: ["M-19-107q-19-4-20-32", "M19-107q19-4 20-32"], walk: ["M-18-106q-13 21-5 46", "M18-106q17 17 22 40"], seat: ["M-19-106q-8 24 8 42", "M19-106q16 22 34 26"], reach: ["M-19-106q-8 24-4 50", "M18-104q18 8 42-2"], listen: ["M-19-106q-6 26 14 30", "M19-106q6 26-14 30"] }[pose];
  const hands = { stand: [[-23, -53], [23, -53]], arms: [[-39, -142], [39, -142]], walk: [[-23, -57], [41, -63]], seat: [[-9, -61], [55, -79]], reach: [[-23, -53], [63, -107]], listen: [[-3, -75], [3, -73]] }[pose];
  const legs = pose === "walk" ? "M-7-62q-4 28-17 56M8-62q10 26 16 56" : "M-9-62v56M9-62v56", feet = pose === "walk" ? [[-22, -3], [29, -3]] : [[-11, -3], [11, -3]];
  const legless = pose === "seat";
  return `${legless ? "" : shadow(x, y, 34 * s, 5 * s)}<g class="bk-person ${wear}" transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    ${legless ? "" : `<path class="bk-leg" d="${legs}"/>${feet.map(f => `<ellipse class="bk-shoe" cx="${f[0]}" cy="${f[1]}" rx="9" ry="4"/>`).join("")}`}
    <path class="bk-arm" d="${arms[0]}"/><path class="bk-neck" d="M0-122v10"/>
    <path class="bk-torso" d="M-13-114q13 7 26 0q12 2 13 14l-5 46q-21 7-42 0l-5-46q1-12 13-14z"/><path class="bk-torso-shade" d="M9-112l4-2q12 2 13 14l-5 46q-6 2-12 3z"/>
    <path class="bk-arm" d="${arms[1]}"/><ellipse class="bk-head" cx="0" cy="-134" rx="11.5" ry="14.5"/><path class="bk-head-shade" d="M4-148a11.5 14.5 0 0 1 0 28q7-14 0-28z"/>
    ${hands.map(h => `<circle class="bk-hand" cx="${h[0]}" cy="${h[1]}" r="5"/>`).join("")}</g>`;
}
// A speech bubble with its tail at the bottom left (or right).
export const bubble = (x, y, w, lines, { tail = "left", cls = "", size = 17 } = {}) => { const h = lines.length * size + 14, tx = tail === "left" ? x + 14 : x + w - 26;
  return `<g class="bk-bubble ${cls}"><path d="M${x + 9} ${y}h${w - 18}a9 9 0 0 1 9 9v${h - 18}a9 9 0 0 1-9 9H${tx + 13}l${tail === "left" ? -16 : 3} 9l${tail === "left" ? 4 : -16}-9H${x + 9}a9 9 0 0 1-9-9v-${h - 18}a9 9 0 0 1 9-9z"/>${lines.map((l, i) => text("bk-say", x + w / 2, y + 19 + i * size, l, true)).join("")}</g>`; };
// A cardboard box, solid.
export const carton = (x, y, w, h, label = "", d = 16) => `${shadow(x + w / 2 + 6, y + h + 3, w * 0.6)}<g class="bk-carton">${poly("s", [[x + w, y], [x + w + d, y - d], [x + w + d, y + h - d], [x + w, y + h]])}${poly("t", [[x, y], [x + d, y - d], [x + w + d, y - d], [x + w, y]])}<rect class="f" x="${x}" y="${y}" width="${w}" height="${h}"/>${poly("tape", [[x + w / 2 - 6, y], [x + w / 2 - 6 + d, y - d], [x + w / 2 + 6 + d, y - d], [x + w / 2 + 6, y]])}<rect class="tape" x="${x + w / 2 - 6}" y="${y}" width="12" height="14"/>${label ? text("bk-stamp", x + w / 2, y + h * 0.66, label, true) : ""}</g>`;

// A place on the picture that one of the moves touches. The moves themselves are the buttons under the picture; pressing the
// ring does the same (attr is the lab's own data attribute).
export const ring = (x, y, attr, id, cls = "", r = 13) => `<g class="bk-ring ${cls}" data-${attr}="${id}"><circle class="hit" cx="${x}" cy="${y}" r="${Math.max(20, r)}"/><circle class="o" cx="${x}" cy="${y}" r="${r}"/><circle class="r" cx="${x}" cy="${y}" r="${r}"/></g>`;
