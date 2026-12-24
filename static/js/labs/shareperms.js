// "Who can open the rota?" (24 Dec): share permissions and NTFS permissions on one Windows folder. NTFS adds up across
// groups, Deny beats Allow, and over the network the stricter of the two wins. Pure rules (access, run, judge) are
// tested in tests/shareperms.test.mjs; labkit.js bench() is the page.
import { bench, cleanCfg } from "./labkit.js";
import { node, wire, gate, pair } from "../explore/netpic.js";

export const LEVEL = { none: 0, read: 1, change: 2, modify: 2, full: 3 };
export const NAMES = ["No access", "Read", "Change", "Full control"];
// What each person should be able to do.
export const PEOPLE = {
  jess: { name: "Jess", job: "Staff", groups: ["staff"], need: 1, want: "read it" },
  owen: { name: "Owen", job: "Staff and Managers", groups: ["staff", "managers"], need: 2, want: "read and change it" },
  priya: { name: "Priya", job: "Staff, once a temp", groups: ["staff", "temps"], need: 1, want: "read it" },
  sam: { name: "Sam", job: "Temps", groups: ["temps"], need: 0, want: "stay out" },
};
export const CHOICES = {
  share: { label: "Share permission for Everyone", options: { read: { label: "Read", sub: "Checked over the network only" }, change: { label: "Change", sub: "Read and save" }, full: { label: "Full Control", sub: "Leaves it all to NTFS" } } },
  staff: { label: "NTFS permission for Staff", options: { read: { label: "Read", sub: "Open and copy" }, modify: { label: "Modify", sub: "Open, save and delete" } } },
  managers: { label: "NTFS permission for Managers", options: { none: { label: "No entry", sub: "Neither allowed nor denied" }, modify: { label: "Modify", sub: "Open, save and delete" }, full: { label: "Full control", sub: "And change who has access" } } },
  temps: { label: "NTFS permission for Temps", options: { deny: { label: "Deny", sub: "Beats any allow" }, none: { label: "No entry", sub: "Neither allowed nor denied" } } },
};
export const START = { share: "read", staff: "modify", managers: "none", temps: "deny" };

// One person's access: { ntfs, share, net, local, denied }. At the PC itself the share isn't involved.
export function access(raw, id) {
  const cfg = cleanCfg(CHOICES, START, raw), gs = PEOPLE[id].groups;
  const denied = gs.some(x => cfg[x] === "deny"), ntfs = denied ? 0 : Math.max(0, ...gs.map(x => LEVEL[cfg[x]] ?? 0)), share = LEVEL[cfg.share];
  return { ntfs, share, net: Math.min(ntfs, share), local: ntfs, denied };
}
export function run(raw) {
  const cfg = cleanCfg(CHOICES, START, raw), got = Object.fromEntries(Object.keys(PEOPLE).map(k => [k, access(cfg, k)]));
  const rows = Object.entries(PEOPLE).map(([k, p]) => { const a = got[k], ok = a.net === p.need && a.local === p.need, state = a.net < p.need || a.net > p.need ? "bad" : ok ? "good" : "part";
    const why = a.denied ? `A Deny on Temps applies to ${p.name}, and Deny beats every allow.` : a.ntfs === 0 ? "No group of theirs has an entry, and no entry means no access." : a.net < a.local ? `NTFS allows ${NAMES[a.ntfs]}, the share only ${NAMES[a.share]}. Over the network the stricter one wins.`
      : p.groups.length > 1 && k === "owen" && cfg.managers !== "none" ? "Staff and Managers add up, so Owen gets the higher of the two." : "NTFS decides, and the share lets it through.";
    return { what: `${p.name} (${p.job})`, state, text: `Should ${p.want}. Over the network: ${NAMES[a.net]}. At the PC itself: ${NAMES[a.local]}. ${why}` }; });
  const all = rows.every(r => r.state === "good"), over = Object.keys(PEOPLE).some(k => got[k].net > PEOPLE[k].need || got[k].local > PEOPLE[k].need);
  return { cfg, got, rows, all, said: all ? { kind: "good", title: "Everyone has what they need, and no more.", text: "That's least privilege. NTFS does the deciding, and the share stays out of its way." }
    : over ? { kind: "part", title: "Someone can do too much.", text: "Nobody complains about having too much access, so you have to look for it." } : { kind: "bad", title: "Someone is locked out.", text: "Work out which of the two permissions is stopping them." } };
}
export const judge = runs => { const any = f => runs.some(f); return {
  see: any(r => Object.values(r.got).some(a => a.local > a.net)), gate: any(r => r.got.owen.net >= 2), deny: any(r => r.got.priya.net >= 1 && r.got.sam.net === 0), least: any(r => r.all) }; };
export const PLAN = { see: { ...START }, gate: { ...START, share: "change" }, deny: { ...START, share: "change", temps: "none" }, least: { share: "change", staff: "read", managers: "modify", temps: "none" } };

export function picture(raw, r = null) {
  const cfg = cleanCfg(CHOICES, START, raw), ids = Object.keys(PEOPLE), W = ["cut", "seen", "safe", "slow"], S = ["", "seen", "safe", "part"];
  const say = `Four people reach a shared folder on PC-01 over the network. ${r ? ids.map(k => `${PEOPLE[k].name}: ${NAMES[r.got[k].net]}`).join(". ") : "Not tested yet"}.`;
  const folder = (x, y) => `<g class="sr-folder" transform="translate(${x},${y})"><path class="b" d="M-24-16h17l5 6h26v28h-48z"/><path class="f" d="M-24-5h48l-3 23h-42z"/></g>`;
  const draw = tall => {
    const at = i => tall ? [58, 52 + i * 92] : [84 + i * 157, 58], fs = tall ? [266, 190] : [320, 214];
    const line = (i, k) => { const a = at(i), p = tall ? [a[0] + 38, a[1]] : [a[0], a[1] + 60], q = tall ? [fs[0] - 40, fs[1] + (i - 1.5) * 9] : [fs[0] + (i - 1.5) * 16, fs[1] - 32], n = r?.got[k].net; return wire(p, q, r ? W[n] : "") + (r && n === 0 ? gate([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) : ""); };
    const label = (i, k) => { const a = at(i), n = r?.got[k].net; return node("laptop", a, PEOPLE[k].name, { state: r ? S[n] : "" }) + (r ? `<text class="np-sub sr-l${n}" x="${a[0]}" y="${a[1] + 51}" text-anchor="middle">${NAMES[n]}</text>` : ""); };
    return { box: tall ? [330, 392] : [0, 26, 640, 244], body: `${ids.map((k, i) => line(i, k)).join("")}${ids.map((k, i) => label(i, k)).join("")}${node("pc", fs, "PC-01")}${tall ? folder(fs[0], fs[1] - 60) : folder(fs[0] + 70, fs[1])}<text class="np-name" x="${tall ? fs[0] : fs[0] + 70}" y="${tall ? fs[1] - 88 : fs[1] + 37}" text-anchor="middle">Rota</text>` };
  };
  return pair("sr-pic", say, draw(false), draw(true));
}
const M = { attr: "sr", CHOICES, START, PLAN, run, judge, picture, tags: { good: "Right", part: "Too much at the PC", bad: "Wrong", none: "" }, cheer: "Two locks, one folder, and you know which one is shut.",
  titles: { pic: "The shared folder", set: "Set the permissions", go: "Test all four people", out: "Who gets what" } };
export const mount = (root, lab, o) => bench(root, lab, M, o);
