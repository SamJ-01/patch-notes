// Small drawing kit for the Explore views' network pictures (15 Dec design pass: the owner wants device drawings,
// never plain boxes). Devices come from hw.js; links, badges, stage markers and zone outlines are drawn here so the
// supply chain and nation-state views look like the malware office. Pure strings; styles are .np-* in site.css.
import { hw } from "../hw.js";
import { esc } from "./chooser.js";

// A link between two points. state: "" (quiet), live (attack traffic, red and moving), slow (amber, moving),
// seen (cyan: watched), safe (green), cut (dashed, faded).
export const wire = (a, b, state = "", extra = "") =>
  `<line class="np-wire${state ? " " + state : ""}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"${extra}/>`;

// A device with its name under it and an optional badge pill above it. state colours the drawing:
// hit (red), part (amber), seen (cyan), safe (green).
// side: true puts the name, sub line and badge to the right of the device (tall, phone-width layouts).
// bounds [left, right]: keep the badge pill inside the picture (a long badge on an end device was cut off, 15 Dec).
export function node(kind, [x, y], name, { state = "", badge = "", sub = "", s = 0.95, side = false, bounds = null } = {}) {
  const w = Math.max(64, badge.length * 7.4 + 18);
  if (side) {
    const tx = x + 40, pill = badge ? `<g class="np-badge ${state}"><rect x="${tx}" y="${y + (sub ? 17 : 5)}" width="${w}" height="17" rx="8.5"/><text x="${tx + w / 2}" y="${y + (sub ? 29 : 17)}" text-anchor="middle">${esc(badge)}</text></g>` : "";
    return `<g class="np-dev ${state}">${hw(kind, x, y, s)}<text class="np-name" x="${tx}" y="${y - 4}">${esc(name)}</text>${sub ? `<text class="np-sub" x="${tx}" y="${y + 10}">${esc(sub)}</text>` : ""}${pill}</g>`;
  }
  const px = bounds ? Math.min(Math.max(x - w / 2, bounds[0]), bounds[1] - w) : x - w / 2;
  const pill = badge ? `<g class="np-badge ${state}"><rect x="${+px.toFixed(1)}" y="${y - 47}" width="${w}" height="17" rx="8.5"/><text x="${+(px + w / 2).toFixed(1)}" y="${y - 35}" text-anchor="middle">${esc(badge)}</text></g>` : "";
  const subl = sub ? `<text class="np-sub" x="${x}" y="${y + 51}" text-anchor="middle">${esc(sub)}</text>` : "";
  return `<g class="np-dev ${state}">${hw(kind, x, y, s)}<text class="np-name" x="${x}" y="${y + 37}" text-anchor="middle">${esc(name)}</text>${subl}${pill}</g>`;
}

// A route made of points (an elbowed return path), with an arrowhead at its end.
export function route(pts, state = "") {
  const [a, b] = pts.slice(-2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 9, W = 5;
  const p = (d, o) => [b[0] - Math.cos(ang) * d - Math.sin(ang) * o, b[1] - Math.sin(ang) * d + Math.cos(ang) * o].map(n => +n.toFixed(1)).join(" ");
  return `<g class="np-route${state ? " " + state : ""}"><polyline class="np-wire${state ? " " + state : ""}" points="${pts.map(q => q.join(",")).join(" ")}"/><path class="np-head" d="M${b[0]} ${b[1]}L${p(L, W)}L${p(L, -W)}z"/></g>`;
}

// A dashed outline round a zone ("Your company", "OT network") with its name inside one corner: pos is "" (top
// left), "right" (top right) or "bottom" (bottom left), so the name can sit where no link or badge crosses it.
export const zone = (x, y, w, h, name, pos = "") =>
  `<g class="np-zone"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><text x="${pos === "right" ? x + w - 14 : x + 14}" y="${pos === "bottom" ? y + h - 9 : y + 16}"${pos === "right" ? ' text-anchor="end"' : ""}>${esc(name)}</text></g>`;

// A numbered marker on a link (a stage), coloured by its state; the current one gets a ring.
export const marker = ([x, y], n, state = "", current = false) =>
  `<g class="np-mark ${state}${current ? " now" : ""}">${current ? `<circle class="np-ring" cx="${x}" cy="${y}" r="15"/>` : ""}<circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4}" text-anchor="middle">${n}</text></g>`;

// A gate where a link is blocked: a short bar across the line with a cross.
export const gate = ([x, y]) =>
  `<g class="np-gate"><circle cx="${x}" cy="${y}" r="9"/><path d="M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8"/></g>`;

// Both layouts in one go: the wide one shows above 560 px, the tall one below.
// box is [width, height] or [x, y, width, height] (a picture can crop empty space at its top).
const vb = b => (b.length === 4 ? b : [0, 0, ...b]).join(" ");
export const pair = (cls, label, wide, tall) =>
  `<svg class="np-pic wide ${cls}" viewBox="${vb(wide.box)}" role="img" aria-label="${esc(label)}">${wide.body}</svg>` +
  `<svg class="np-pic tall ${cls}" viewBox="${vb(tall.box)}" role="img" aria-label="${esc(label)}">${tall.body}</svg>`;

// A chain of devices (15 Dec): someone sends something along it. nodes [{ kind, name, sub?, state?, badge? }],
// links [{ state?, label?, gate? }] (link i joins node i to i + 1; gate draws a block in its middle), back
// { state, label, gate? } is a return path from the last device to the first (what gets stolen comes back), and
// zone [from, to, name] outlines the devices that are yours. Wide: one row, names under. Tall: one column, names
// beside, the return path up the right. Returns both layouts via pair().
export function chainPic(cls, label, { nodes, links = [], back = null, zone: z = null }) {
  const n = nodes.length;
  const draw = tall => {
    const Y = 100, wx = i => Math.round(70 + i * (500 / (n - 1))), ty = i => Math.round(58 + i * 120), TX = 64;
    const at = i => tall ? [TX, ty(i)] : [wx(i), Y];
    let body = "";
    if (z) {
      const [a, b, name] = z, p = at(a), q = at(b);
      body += tall ? zone(10, p[1] - 44, (back ? 330 : 290) - 10, q[1] - p[1] + 98 + (back && b === n - 1 ? 20 : 0), name, "right")
        : zone(p[0] - 52, 24, q[0] - p[0] + 104, back && b === n - 1 ? 214 : 150, name, "right");
    }
    links.forEach((l, i) => {
      const a = at(i), b = at(i + 1);
      body += tall ? wire([a[0], a[1] + 30], [b[0], b[1] - 28], l.state || "") : wire([a[0] + 36, a[1]], [b[0] - 36, b[1]], l.state || "");
      const m = tall ? [a[0], (a[1] + b[1]) / 2 + 2] : [(a[0] + b[0]) / 2, Y];
      if (l.label) body += tall ? `<text class="np-wl ${l.state || ""}" x="${m[0] + 16}" y="${m[1] + 4}">${esc(l.label)}</text>`
        : `<text class="np-wl ${l.state || ""}" x="${m[0]}" y="${Y - 10}" text-anchor="middle">${esc(l.label)}</text>`;
      if (l.gate) body += gate(tall ? [a[0], m[1] - 14] : [l.label ? Math.round(a[0] + 36 + (b[0] - a[0] - 72) * 0.85) : m[0], Y]);
    });
    if (back) {
      const t = at(n - 1), s = at(0);
      if (tall) {
        const by = t[1] + 50, rx = 326;
        body += route([[t[0], t[1] + 30], [t[0], by], [rx, by], [rx, s[1] - 20], [s[0] + 36, s[1] - 20]], back.state || "");
        body += `<text class="np-out ${back.state || ""}" x="${rx - 8}" y="${by - 8}" text-anchor="end">${esc(back.label)}</text>`;
        if (back.gate) body += gate([rx, (by + s[1]) / 2]);
      } else {
        const by = 196;
        body += route([[t[0], t[1] + 56], [t[0], by], [s[0], by], [s[0], s[1] + 50]], back.state || "");
        body += `<text class="np-out ${back.state || ""}" x="${(t[0] + s[0]) / 2}" y="${by - 8}" text-anchor="middle">${esc(back.label)}</text>`;
        if (back.gate) body += gate([t[0], by - 18]);
      }
    }
    nodes.forEach((d, i) => { body += node(d.kind, at(i), d.name, { state: d.state || "", badge: d.badge || "", sub: d.sub || "", side: tall, bounds: tall ? null : [6, 634] }); });
    // Wide: nothing is drawn above the badges (y 53) unless a zone starts at 24, so crop the empty band.
    const top = z ? 14 : nodes.some(d => d.badge) ? 42 : 60, h = back ? 246 : 160;
    // Tall: a zone that runs to the last device with a return path ends 74 below it, so the picture grows to fit it.
    const zoneEnd = z && back && z[1] === n - 1 ? 80 : 0;
    return { box: tall ? [back ? 340 : 300, ty(n - 1) + Math.max(back ? 68 : 50, zoneEnd)] : [0, top, 640, h - top], body };
  };
  return pair(cls, label, draw(false), draw(true));
}
