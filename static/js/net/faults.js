// Broken networks to fix (the network builder's "Fix it" mode). Pure: no DOM.
// A fault (content/labs.json, network-builder `faults`) is a ticket from a user, a broken starting network, and `done`:
// the checks that say it's fixed, read from the live network the same way the builder does (net/model.js), so any
// fix that really works counts, and fixes that break something else (or hide the problem) don't:
//   { ping: [pc, ip], want: "ok" | "fail", text }   what that ping must do
//   { apart: [pcA, pcB], text }                      the two PCs must stay in different broadcast domains
//   { field: [device, [path...], value], text }      a setting that must hold (e.g. the DHCP pool's gateway)
// `fix` is the change that mends it ({ at: [device, ...path], value }), and `renew` the PCs that must ask DHCP again.
import * as M from "./model.js";

const get = (o, path) => path.reduce((x, k) => (x == null ? undefined : x[k]), o);

export function checks(topo, fault, seg = M.segments(topo)) {
  return (fault.done || []).map(c => {
    let ok = false;
    if (c.ping) { const [from, ip] = c.ping; ok = !!topo.devices[from] && topo.devices[from].kind === "pc" && (M.ping(topo, from, ip, seg).result === "ok") === (c.want !== "fail"); }
    else if (c.apart) { const [a, b] = c.apart.map(id => (topo.devices[id] ? M.segmentOf(topo, id, seg) : undefined)); ok = a !== undefined && b !== undefined && (a == null || b == null || a !== b); }
    else if (c.field) { const [dev, path, value] = c.field; ok = topo.devices[dev] != null && get(topo.devices[dev], path) === value; }
    return { text: c.text, ok };
  });
}
export const isFixed = (topo, fault) => checks(topo, fault).every(c => c.ok);

// Apply the model fix (for "Fix it for me" and the tests). Returns the PCs to renew; the caller renews them its own way
// (the builder types ipconfig /renew so the command line shows it).
export function applyFix(topo, fault) {
  for (const { at: [dev, ...path], value } of fault.fix || []) {
    const parent = get(topo.devices[dev], path.slice(0, -1));
    if (parent && typeof parent === "object") parent[path.at(-1)] = value;
  }
  return (fault.renew || []).filter(id => topo.devices[id]?.kind === "pc");
}

// Which ticket to open: the one asked for, else the first not yet fixed, else the first.
export function pick(faults, solved, want) {
  if (want && faults.some(f => f.id === want)) return want;
  return (faults.find(f => !solved.has(`fix-${f.id}`)) || faults[0])?.id ?? null;
}
