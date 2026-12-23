// Draws a network so its structure is obvious at a glance: every broadcast domain (segment) has its own
// colour, links show a stripe for each segment they carry (one for an access link, several for a trunk), and
// devices wear the colours of the segments they're in. Used by the VLAN lab and the network builder.
// Pure string output, so it's cheap to redraw on every change. Colours come from the --seg0..7 CSS tokens.
import * as M from "./model.js";
import { HW } from "../hw.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const SEG_COLOURS = 8;
const segClass = i => `seg${i % SEG_COLOURS}`;
const GLYPH = { switch: "switch", pc: "pc", router: "router" };
const SIZE = { switch: [88, 50], pc: [84, 66], router: [84, 58] };  // the space each device takes on the floor
const ART = { switch: 1.3, pc: 1.05, router: 1.15 };  // how large its drawing is (the hardware is the subject)

// The link light at each end of a cable, as the port's LED shows it: "down" at both ends when either port is shut
// down or err-disabled (no link), "blocked" at an end STP holds as an alternate port on any VLAN, otherwise "up".
const portDown = (topo, [id, port]) => { const d = topo.devices[id]; return d.kind !== "pc" && (!!d.ports[port]?.shutdown || !!M.bpduGuardState(topo, id, port)); };
export function linkLights(topo, l) {
  if (portDown(topo, l.a) || portDown(topo, l.b)) return { a: "down", b: "down" };
  const switchLink = topo.devices[l.a[0]].kind === "switch" && topo.devices[l.b[0]].kind === "switch";
  const vlans = switchLink ? Object.keys(topo.devices[l.a[0]].vlans).map(Number).filter(v => v in topo.devices[l.b[0]].vlans) : [];
  const trees = vlans.map(v => M.spanningTree(topo, v).ports);
  const end = e => trees.some(t => t[e[0] + ":" + e[1]] === "alternate") ? "blocked" : "up";
  return { a: end(l.a), b: end(l.b) };
}
const LIGHT_WORD = { up: "link up", blocked: "blocked by STP", down: "no link" };
// How far from a device's centre its outline is, in the direction (dx, dy): the floor space as an ellipse.
const edge = (kind, dx, dy) => { const [w, h] = SIZE[kind]; return 1 / Math.hypot(dx / (w / 2), dy / (h / 2)); };

// One line per carried segment, offset side by side so a trunk reads as a bundle of coloured wires.
// portAt[pc]: how far along its cable (0 to 1, from the switch) that PC's port name sits; halfway unless a layout says.
function linkSvg(topo, l, pos, seg, focus, pro, portAt = {}) {
  const [x1, y1] = pos[l.a[0]], [x2, y2] = pos[l.b[0]];
  const carried = M.carried(topo, l, seg);
  const switchLink = topo.devices[l.a[0]].kind === "switch" && topo.devices[l.b[0]].kind === "switch";
  const vlanIds = switchLink ? Object.keys(topo.devices[l.a[0]].vlans).map(Number).filter(v => v in topo.devices[l.b[0]].vlans) : [];
  const roles = vlanIds.map(v => ({ vlan: v, a: M.spanningTree(topo, v).ports[l.a[0] + ":" + l.a[1]], b: M.spanningTree(topo, v).ports[l.b[0] + ":" + l.b[1]] }));
  const blocked = roles.filter(r => r.a === "alternate" || r.b === "alternate");
  const bpduBlocked = switchLink && (!!M.bpduGuardState(topo, l.a[0], l.a[1]) || !!M.bpduGuardState(topo, l.b[0], l.b[1]));
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len, gap = 4.5;
  const dim = focus != null && !carried.includes(focus) ? " dim" : "";
  const trunk = topo.devices[l.a[0]].kind === "switch" && topo.devices[l.b[0]].kind === "switch" && M.opMode(topo, ...l.a) === "trunk";
  const lines = carried.length
    ? carried.map((s, i) => { const o = (i - (carried.length - 1) / 2) * gap; return `<line class="nv-wire ${segClass(s)}" x1="${x1 + nx * o}" y1="${y1 + ny * o}" x2="${x2 + nx * o}" y2="${y2 + ny * o}"/>`; }).join("")
    : `<line class="nv-wire ${bpduBlocked ? "bpdu-blocked" : blocked.length ? "stp-blocked" : "dead"}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const tag = `${trunk ? `<text class="nv-tag" x="${mx - nx * 16}" y="${my - ny * 16 + 3}" text-anchor="middle">trunk</text>` : ""}${blocked.map((r, i) => `<text class="nv-stp-tag" x="${mx - nx * (i * 13)}" y="${my - ny * (i * 13) + 16}" text-anchor="middle">ALT · VLAN ${r.vlan}</text>`).join("")}${bpduBlocked ? `<text class="nv-bpdu-tag" x="${mx}" y="${my + 28}" text-anchor="middle">BPDU GUARD · ERR-DISABLED</text>` : ""}`;
  // Port names sit just off the wire, a fixed distance from their device, on the side away from the bundle.
  // A switch port cabled to a PC is labelled halfway along its cable, where cables have fanned out.
  const ends = [[l.a, x1, y1, 1, l.b], [l.b, x2, y2, -1, l.a]];
  const ports = pro ? proEnds(topo, l, ends, pos, len, nx, ny) : ends.map(([[id, p], ax, ay, dir, [otherId]]) => {
    if (topo.devices[id].kind === "pc") return "";
    if (topo.devices[otherId].kind === "pc") { const [ox, oy] = pos[otherId], t = portAt[otherId] ?? 0.5; return `<text class="nv-port" x="${+(ax + (ox - ax) * t).toFixed(1)}" y="${+(ay + (oy - ay) * t + 3).toFixed(1)}" text-anchor="middle">${esc(p)}</text>`; }
    const along = (Math.max(...SIZE[topo.devices[id].kind]) / 2 + 20) * dir, side = 9 + gap * carried.length / 2;
    const px = ax + ((x2 - x1) / len) * along + nx * side, py = ay + ((y2 - y1) / len) * along + ny * side;
    return `<text class="nv-port" x="${px}" y="${py + 3}" text-anchor="middle">${esc(p)}</text>`;
  }).join("");
  // The cable itself lies dark on the floor; the coloured wires are the networks it carries.
  const bed = `<line class="nv-bed" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke-width:${7 + gap * Math.max(0, carried.length - 1)}"/>`;
  return `<g class="nv-link${dim}${blocked.length ? " stp-blocked" : ""}"${blocked.length ? ` aria-label="STP alternate, blocking port on VLAN ${blocked.map(r => r.vlan).join(", ")}"` : ""}>${bed}${lines}${tag}${ports}</g>`;
}

// The builder's ends: a link light just outside each device and the port's name beside it, PCs' "NIC" included.
// The name goes on the side of the cable away from the device's other cables, so names at a busy switch don't collide.
function proEnds(topo, l, ends, pos, len, nx, ny) {
  const [x1, y1] = pos[l.a[0]], [x2, y2] = pos[l.b[0]];
  const lights = linkLights(topo, l), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  return ends.map(([[id, p], ax, ay, dir], i) => {
    const r = edge(topo.devices[id].kind, ux, uy), state = i ? lights.b : lights.a;
    const lean = topo.links.filter(o => o !== l && (o.a[0] === id || o.b[0] === id)).reduce((sum, o) => {
      const other = pos[o.a[0] === id ? o.b[0] : o.a[0]]; if (!other) return sum;
      const ox = other[0] - ax, oy = other[1] - ay, ol = Math.hypot(ox, oy) || 1; return sum + (ox * nx + oy * ny) / ol;
    }, 0);
    const side = lean > 0.05 ? -1 : 1;
    const lx = ax + ux * (r + 6) * dir, ly = ay + uy * (r + 6) * dir;
    const k = topo.devices[id].kind, out = uy * dir, clear = (k === "pc" ? out > 0.3 : out < -0.3) ? 12 : 0;  // past the device's name
    const ox = nx * side, anchor = ox < -0.35 ? "end" : ox > 0.35 ? "start" : "middle";
    let tx = ax + ux * (r + 20 + clear) * dir + ox * 7, ty = ay + uy * (r + 20 + clear) * dir + ny * side * 9;
    // Keep the port name off the device's own name (a busy switch's uplink can land beside it).
    const [cx, cy] = pos[id], [, h] = SIZE[k], nameY = k === "pc" ? cy + h / 2 + 16 : cy - h / 2 - 12;
    const nw = id.length * 7.4 / 2 + 4, pw = p.length * 5.6;
    const [l0, l1] = anchor === "start" ? [tx, tx + pw] : anchor === "end" ? [tx - pw, tx] : [tx - pw / 2, tx + pw / 2];
    if (l1 > cx - nw && l0 < cx + nw && ty + 3 > nameY - 12 && ty - 6 < nameY + 3) {
      if (anchor === "start") tx = Math.max(tx, cx + nw + 10);
      else if (anchor === "end") tx = Math.min(tx, cx - nw - 10);
      else ty = k === "pc" ? nameY + 26 : nameY - 16;
    }
    return `<circle class="nv-led ${state}" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="3.6"><title>${esc(`${id} ${p}: ${LIGHT_WORD[state]}`)}</title></circle>` +
      `<text class="nv-port" x="${tx.toFixed(1)}" y="${(ty + 3).toFixed(1)}" text-anchor="${anchor}">${esc(p)}</text>`;
  }).join("");
}

function deviceSvg(topo, id, [x, y], seg, opts) {
  const d = topo.devices[id], [w, h] = SIZE[d.kind];
  const mine = memberships(topo, id, seg);
  const dim = opts.focus != null && !mine.includes(opts.focus) ? " dim" : "";
  const sel = opts.selected === id ? " sel" : "";
  const ring = d.kind === "pc" && mine.length ? ` ${segClass(mine[0])}` : "";
  // Names: under a PC (with its address); above a switch or router, whose cables leave downwards.
  // A PC stands in a pool of light in its segment's colour, so PCs on the same VLAN visibly match at a glance.
  // Switches and routers carry a small light per segment they're in instead.
  const pool = opts.pro ? (d.kind === "pc" && mine.length ? `<rect class="nv-stripe ${segClass(mine[0])}" x="${-w / 2 + 12}" y="${h / 2 - 3}" width="${w - 24}" height="3" rx="1.5"/>` : "") : d.kind === "pc" && mine.length ? `<ellipse class="nv-pool ${segClass(mine[0])}" cy="${h / 2 - 8}" rx="${w * 0.62}" ry="13"/>` : "";
  const dots = d.kind !== "pc" ? mine.map((s, i) => `<circle class="nv-dot ${segClass(s)}" cx="${-w / 2 + 9 + i * 9}" cy="${h / 2 + 4}" r="4"/>`).join("") : "";  // a row of lights at its foot
  const sub = d.kind === "pc" ? (d.ip || "no IP") : "";  // router and switch details are in the legend
  const r = opts.reach?.[id];
  const badge = r ? `<g class="nv-badge ${r.result === "ok" ? "ok" : "no"}" transform="translate(${w / 2 - 4},${-h / 2 + 4})"><circle r="9"/><text y="4" text-anchor="middle">${r.result === "ok" ? "✓" : "✗"}</text></g>` : "";
  const side = opts.nameSide?.[id];  // "start" or "end": a name moved to a corner, clear of a cable from above
  const a11y = opts.interactive ? ` tabindex="0" role="button" aria-label="${esc(describe(topo, id, seg, r))}" aria-pressed="${opts.selected === id}"` : "";
  return `<g class="nv-dev nv-${d.kind}${dim}${sel}" data-node="${esc(id)}" transform="translate(${x},${y})"${a11y}>
    <rect class="nv-plate${ring}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="9"/>
    <ellipse class="nv-shadow" cy="${h / 2 - 8}" rx="${w * 0.5}" ry="7"/>${pool}
    ${opts.pro ? "" : `<ellipse class="nv-ring" cy="${h / 2 - 8}" rx="${w * 0.66}" ry="15"/>`}
    <g class="hw" transform="translate(0,-6) scale(${ART[d.kind]})">${HW[GLYPH[d.kind]]}</g>${dots}
    <text class="nv-name" x="${side === "start" ? -w / 2 : side === "end" ? w / 2 : 0}" y="${d.kind === "pc" ? h / 2 + 16 : -h / 2 - 12}" text-anchor="${side || "middle"}">${esc(id)}</text>
    ${sub ? `<text class="nv-sub" y="${h / 2 + 30}" text-anchor="middle">${esc(sub)}</text>` : ""}${badge}</g>`;
}
// The segments a device takes part in.
export function memberships(topo, id, seg) {
  const d = topo.devices[id];
  if (d.kind === "pc") { const s = seg.of[`pc:${id}`]; return s == null ? [] : [s]; }
  return [...new Set(Object.entries(seg.of).filter(([k]) => k.startsWith(d.kind === "switch" ? `sw:${id}:` : `r:${id}:`)).map(([, s]) => s))].sort((a, b) => a - b);
}
// One sentence per device, for screen readers and the device's title.
export function describe(topo, id, seg, reach) {
  const d = topo.devices[id], names = memberships(topo, id, seg).map(s => seg.segments[s].name);
  const where = names.length ? `in ${names.join(", ")}` : "not in any working network";
  const own = d.kind === "pc" ? `PC ${id}, ${d.ip ? `${d.ip} ${M.network(d.ip, d.mask)}` : "no IP address"}${d.gw ? `, gateway ${d.gw}` : ""}` : `${d.kind === "switch" ? "Switch" : "Router"} ${id}`;
  return `${own}, ${where}.${reach ? ` ${reach.result === "ok" ? "Reachable" : "Not reachable"}: ${reach.reason}` : ""}`;
}

// The whole picture. opts: { layout: { id: [x, y] }, width, height (or viewBox), focus: segment index, selected: device id,
// reach: { id: pingResult } (badges), interactive: devices are focusable buttons, pro: the builder's canvas (a dot grid
// with the edge of the floor, plain devices with an outline when selected, a light and port name at each cable end) }.
export function svg(topo, opts) {
  const seg = opts.seg || M.segments(topo), pos = opts.layout;
  const ids = Object.keys(topo.devices).filter(id => pos[id]);
  const links = topo.links.filter(l => pos[l.a[0]] && pos[l.b[0]]).map(l => linkSvg(topo, l, pos, seg, opts.focus, opts.pro, opts.portAt)).join("");
  const grid = opts.pro ? `<defs><pattern id="nv-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle class="nv-gdot" cx="10" cy="10" r="1"/></pattern></defs><rect class="nv-grid" x="${-opts.width}" y="${-opts.height}" width="${opts.width * 3}" height="${opts.height * 3}" fill="url(#nv-grid)"/><rect class="nv-floor" x="0" y="0" width="${opts.width}" height="${opts.height}" rx="6"/>` : "";
  const devs = ids.map(id => deviceSvg(topo, id, pos[id], seg, opts)).join("");
  const summary = seg.segments.length ? seg.segments.map(s => `${s.name}: ${[...s.hosts, ...s.routers.map(r => r.id)].join(", ") || "no devices"}`).join(". ") : "No working networks yet";
  return `<svg class="netview${opts.pro ? " pro" : ""}" viewBox="${opts.viewBox || `0 0 ${opts.width} ${opts.height}`}" ${opts.interactive ? 'role="group"' : 'role="img"'} aria-label="${esc(`Network diagram. ${summary}.`)}"${opts.pro ? ' data-pro="1"' : ""}>${grid}${links}${devs}</svg>`;
}

// The key to the colours: one row per broadcast domain with devices in it (who, and which subnets). Domains
// with no devices yet (VLANs carried on a trunk but unused) are listed together underneath.
export function legend(topo, seg = M.segments(topo), focus = null) {
  if (!seg.segments.length) return `<p class="muted">Nothing is connected yet.</p>`;
  const used = seg.segments.filter(s => s.hosts.length || s.routers.length), idle = seg.segments.filter(s => !s.hosts.length && !s.routers.length);
  const row = s => {
    const who = [...s.hosts, ...s.routers.map(r => `${r.id} ${r.port}${r.tag ? "." + r.tag : ""}`)];
    return `<li><button type="button" class="nv-key${focus === s.index ? " on" : ""}" data-seg="${s.index}" aria-pressed="${focus === s.index}">
      <span class="nv-swatch ${segClass(s.index)}" aria-hidden="true"></span><b>${esc(s.name)}</b>
      <span class="muted">${esc(who.join(", "))} · ${s.subnets.length ? esc(s.subnets.join(", ")) : "no addresses yet"}${s.switches.length ? ` · across ${esc(s.switches.join(", "))}` : ""}</span></button></li>`;
  };
  return `<ul class="nv-legend">${used.map(row).join("")}</ul>${idle.length ? `<p class="muted nv-idle">Also carried, with no devices yet: ${idle.map(s => `<button type="button" class="nv-chip${focus === s.index ? " on" : ""}" data-seg="${s.index}" aria-pressed="${focus === s.index}"><span class="nv-swatch ${segClass(s.index)}" aria-hidden="true"></span>${esc(s.name)}</button>`).join(" ")}</p>` : ""}`;
}
