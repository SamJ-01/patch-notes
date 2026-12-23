// The pick-and-see Explore views (static/js/explore/*.js): each model's "good plan" really is good, no single pick
// solves everything, the lessons' points hold (a signed update can still be bad, Cyber Essentials isn't ISO, the
// worm needs patching), picks are cleaned, and the copy is plain and fictional.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPicks, gridHtml } from "../static/js/explore/chooser.js";
import * as FW from "../static/js/explore/frameworks.js";
import * as MW from "../static/js/explore/malware.js";
import * as SC from "../static/js/explore/supplychain.js";
import * as LAW from "../static/js/explore/law.js";
import * as OS from "../static/js/explore/osint.js";
import * as APT from "../static/js/explore/apt.js";
import { createShell } from "../static/js/labs/terminal.js";
import * as LX from "../static/js/explore/linux.js";
import { readFileSync } from "node:fs";

const MODELS = [FW, MW, SC, LAW, OS, APT].map(m => m.MODEL);
const scen = m => Object.keys(m.scenarios);
const kinds = (m, picks) => scen(m).map(k => m.assess(k, picks).verdict.kind);

test("every model is well formed and its good plan is good for each scenario", () => {
  for (const m of MODELS) {
    assert.ok(m.title && m.brief && m.foot && m.optionsLabel, m.kind);
    for (const k of scen(m)) {
      const best = m.best(k);
      assert.deepEqual(cleanPicks(m, best), best, `${m.kind}/${k}: the good plan fits the budget and uses real options`);
      const r = m.assess(k, best);
      assert.ok((m.passKinds || ["good"]).includes(r.verdict.kind), `${m.kind}/${k}: ${r.verdict.title}`);
      for (const row of r.rows) assert.ok(["good", "part", "bad", "none"].includes(row.state) && row.title && row.text, `${m.kind}/${k}: ${row.title}`);
      assert.notEqual(m.assess(k, []).verdict.kind, "good", `${m.kind}/${k}: nothing picked is never good`);
    }
    assert.equal(m.assess("__proto__", []), null, `${m.kind}: unknown scenario`);
  }
});

test("picks are cleaned: unknown names, repeats and anything over budget are dropped", () => {
  assert.deepEqual(cleanPicks(FW.MODEL, ["ce", "toString", "ce", "__proto__", "cis", "iso"]), ["ce", "cis"]);
  assert.equal(cleanPicks(LAW.MODEL, Object.keys(LAW.ACTIONS)).length, Object.keys(LAW.ACTIONS).length, "no budget on the law view");
});

test("frameworks: no single framework fits everyone, and each organisation needs a different pair", () => {
  for (const f of Object.keys(FW.FRAMEWORKS)) assert.ok(kinds(FW.MODEL, [f]).every(k => k !== "good"), f);
  assert.equal(FW.assess("wrenfield", ["ce", "csf"]).verdict.kind, "part", "Cyber Essentials doesn't stand in for ISO certification");
  assert.equal(FW.assess("pellow", ["ce"]).verdict.kind, "part", "Cyber Essentials alone doesn't answer backups and incident response");
  assert.ok(FW.assess("pellow", ["ce", "sp"]).rows.some(r => r.state === "bad" && /1,000/.test(r.text)), "SP 800-53 is too heavy for 40 people");
  assert.equal(new Set(scen(FW.MODEL).map(k => FW.MODEL.best(k).sort().join())).size, 3);
});

test("malware: allowlisting stops most but not the worm; patching stops the worm but not the rest", () => {
  const allow = Object.fromEntries(scen(MW.MODEL).map(k => [k, MW.result(k, ["allow"]).kind]));
  assert.deepEqual(allow, { virus: "stopped", worm: "spread", trojan: "stopped", ransomware: "stopped", infostealer: "stopped" });
  assert.equal(MW.result("worm", ["patch"]).kind, "stopped");
  assert.equal(MW.result("virus", ["patch"]).kind, "spread", "a virus needs a person, not a weakness");
  for (const d of Object.keys(MW.DEFENCES)) assert.ok(kinds(MW.MODEL, [d]).some(k => k !== "good"), `${d} alone isn't enough`);
  const b = MW.result("ransomware", ["backup"]);
  assert.equal(b.kind, "recovered"); assert.match(b.text, /stolen copy/, "backups don't undo theft");
  assert.equal(MW.result("worm", []).hit.length, MW.DEVICES.length, "with no defence the worm reaches every machine");
  assert.equal(MW.result("trojan", ["train", "edr"]).hit.length, 1, "the better of two results counts");
  // The picture is the office drawn with device art (never plain boxes): wide and tall layouts, states per machine.
  const pic = MW.assess("virus", []).picture;
  assert.match(pic, /class="mw-net wide"/); assert.match(pic, /class="mw-net tall"/); assert.match(pic, /hw-k-pc/); assert.match(pic, /hw-k-server/);
  assert.equal((pic.match(/class="mw-dev hit"/g) || []).length, 2 * 4, "PC1, PC3, PC5 and the file server, in both layouts");
  assert.match(pic, /in: USB stick/);
  for (const k of Object.keys(MW.KINDS)) {
    assert.ok(MW.KINDS[k].entry.every(d => MW.DEVICES.includes(d)) && MW.KINDS[k].via, `${k}: a real way in`);
    assert.ok(MW.KINDS[k].entry.every(d => MW.result(k, []).hit.includes(d)), `${k}: with no defence the way in is hit`);
    const best = MW.result(k, MW.MODEL.best(k)), st = MW.deviceStates(k, best);
    if (best.kind === "stopped") assert.ok(MW.KINDS[k].entry.every(d => st[d] === "blocked"), `${k}: a stopped attack shows its way in blocked`);
  }
  assert.deepEqual(Object.values(MW.deviceStates("trojan", MW.result("trojan", ["edr"]))).filter(Boolean), ["iso"], "contained: isolated");
  assert.ok(Object.values(MW.deviceStates("ransomware", MW.result("ransomware", ["backup"]))).includes("rec"));
});

test("supply chain: a valid signature stops nothing, and the vendor's update can't be prevented here", () => {
  assert.ok(scen(SC.MODEL).every(k => SC.result(k, ["sig"]).kind !== "stopped"), "signatures never stop these");
  const all = Object.keys(SC.CONTROLS);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) for (let k = j + 1; k < all.length; k++)
    assert.notEqual(SC.result("vendor", [all[i], all[j], all[k]]).kind, "stopped");
  assert.equal(SC.result("vendor", ["egress"]).kind, "contained");
  assert.equal(SC.result("typo", ["lock"]).kind, "hit", "a lock file pins the typo too");
  assert.equal(SC.result("poisoned", ["lock"]).kind, "stopped");
  assert.equal(SC.result("msp", ["vendor"]).kind, "stopped");
  assert.equal(SC.result("poisoned", ["sbom"]).kind, "late", "an SBOM finds, it doesn't stop");
  for (const c of all) assert.ok(kinds(SC.MODEL, [c]).some(v => v === "bad"), `${c} alone leaves an attack working`);
});

test("law: each incident has its own duties, and the facts rule out the rest", () => {
  const due = k => Object.keys(LAW.CASES[k].must).sort().join();
  assert.equal(due("payroll"), "ico,record,tell");
  assert.equal(due("cards"), "bank");
  assert.equal(due("water"), "nis");
  for (const [k, c] of Object.entries(LAW.CASES)) {
    const covered = new Set([...Object.keys(c.must), ...Object.keys(c.should), ...Object.keys(c.not)]);
    assert.deepEqual([...covered].sort(), Object.keys(LAW.ACTIONS).sort(), `${k}: every action is explained`);
    assert.equal(LAW.assess(k, Object.keys(LAW.ACTIONS)).verdict.kind, "part", `${k}: ticking everything isn't right`);
    assert.equal(LAW.assess(k, Object.keys(c.must)).verdict.kind, "good", `${k}: the duties alone are enough`);
  }
  assert.match(LAW.MODEL.foot, /Not legal advice/);
  assert.ok(Object.values(LAW.CASES).every(c => !c.must.police), "reporting a crime is advised, never a duty here");
  assert.ok(/72 hours/.test(LAW.CASES.payroll.must.ico) && /72 hours/.test(LAW.CASES.water.must.nis));
});

test("OSINT: one plan of three breaks all four attacks, and hiding the email format does nothing", () => {
  const fixes = Object.keys(OS.FIXES), good = [];
  for (let i = 0; i < fixes.length; i++) for (let j = i + 1; j < fixes.length; j++) for (let k = j + 1; k < fixes.length; k++) {
    const p = [fixes[i], fixes[j], fixes[k]];
    if (OS.assess("jess", p).verdict.kind === "good") good.push(p.sort().join());
  }
  assert.deepEqual(good, [["password", "privacy", "verify"].join()]);
  for (const id of Object.keys(OS.ATTACKS)) assert.ok(OS.attackState(id, ["emailfmt"]).works, id);
  for (const a of Object.values(OS.ATTACKS)) for (const n of a.needs) assert.ok(OS.FOOTPRINT[n], n);
  assert.match(OS.assess("jess", ["privacy"]).picture, /os-pill gone/);
  const ms = OS.mapState(["privacy", "verify"]);
  assert.deepEqual([...ms.hidden].sort(), ["gym", "pet"]);
  assert.equal(ms.attacks.invoice.status, "Broken: checked by phone"); assert.equal(ms.attacks.password.works, true);
  assert.ok(ms.links.filter(l => l.from === "pet").every(l => l.state === "cut"));
  assert.ok(ms.links.filter(l => l.to === "password").every(l => l.state === "live"));
});

test("fictional, documentation-safe addresses and plain copy", () => {
  const text = JSON.stringify([FW.ORGS, FW.FRAMEWORKS, MW.KINDS, MW.DEFENCES, SC.ATTACKS, SC.CONTROLS, LAW.CASES, LAW.ACTIONS, OS.FOOTPRINT, OS.FIXES, OS.ATTACKS, MODELS.map(m => [m.brief, m.foot])]);
  assert.ok(!/—/.test(text), "no em dashes");
  for (const m of text.matchAll(/[\w.-]+@([\w-]+(?:\.[\w-]+)*)/g)) assert.match(m[1], /\.example$/, m[0]);
});

test("nation-state: antivirus sees nothing, hunting finds the inside but not the ends, and one plan covers all four", () => {
  assert.ok(scen(APT.MODEL).every(k => APT.result(k, ["av"]).kind === "none"), "living off the land: no malware to match");
  assert.deepEqual(Object.fromEntries(scen(APT.MODEL).map(k => [k, APT.result(k, ["hunt"]).kind])), { edge: "none", lotl: "spotted", dwell: "spotted", ot: "none" });
  assert.equal(APT.assess("ot", ["mfa"]).verdict.kind, "part", "slowed isn't seen");
  assert.ok(kinds(APT.MODEL, APT.MODEL.best()).every(k => k === "good"));
  for (const d of Object.keys(APT.DEFENCES)) assert.ok(kinds(APT.MODEL, [d]).some(k => k !== "good"), `${d} alone isn't enough`);
  // No other plan of three covers every stage: patching and separation are both needed.
  const keys = Object.keys(APT.DEFENCES), good = [];
  for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) for (let c = b + 1; c < keys.length; c++) {
    const p = [keys[a], keys[b], keys[c]]; if (kinds(APT.MODEL, p).every(k => k === "good")) good.push(p.join());
  }
  assert.ok(good.length && good.every(p => p.includes("patch") && p.includes("segment")), good.join(" | "));
});

test("linux lesson: you finish a job by typing the command, not by ticking its name", () => {
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  const lab = labs.find(l => l.id === "linux-terminal");
  const sh = createShell(lab);
  assert.equal(LX.openJob(sh.state), "look");
  sh.run("help");
  assert.equal(LX.met("look", sh.state), false);
  sh.run("ls");
  assert.equal(LX.met("look", sh.state), true);
  assert.match(sh.run("cat notes.txt").out, /auth\.log/);
  assert.equal(LX.met("note", sh.state), true);
  sh.run("ps");
  assert.equal(LX.met("ps", sh.state), false);
  assert.match(sh.run("ps aux").out, /sshd/);
  assert.equal(LX.met("ps", sh.state), true);
  sh.run("grep Failed /var/log/auth.log");
  assert.equal(LX.met("failed", sh.state), false);
  assert.equal(sh.run('grep "Failed password" /var/log/auth.log | wc -l').out.trim(), "4");
  assert.equal(LX.met("failed", sh.state), true);
  sh.run("find /home -name backup.sh");
  assert.equal(LX.met("find", sh.state), false);
  assert.match(sh.run("find / -name backup.sh").out, /\/opt\/backup\/backup\.sh/);
  assert.equal(LX.met("find", sh.state), true);
  assert.equal(LX.fileMode(sh.state)[2], "-");
  assert.equal(LX.met("run", sh.state), false);
  sh.run("chmod +x /opt/backup/backup.sh");
  assert.equal(LX.fileMode(sh.state)[2], "x");
  assert.equal(LX.met("run", sh.state), true);
  assert.equal(LX.openJob(sh.state), null);
  assert.match(sh.run("/opt/backup/backup.sh").out, /Backup complete/);
  const counted = createShell(lab);
  counted.run('grep -c "Failed password" /var/log/auth.log');
  assert.equal(LX.met("failed", counted.state), true);
  const text = JSON.stringify(LX.JOBS);
  assert.ok(!/—/.test(text), "no em dashes");
  assert.equal(LX.JOBS.length, 6);
  for (const j of LX.JOBS) assert.equal(j.hints.length, 3, j.id);
});

test("supply chain picture: each attack drawn as its chain, the outcome on the right device", () => {
  for (const a of Object.keys(SC.ATTACKS)) {
    const c = SC.CHAINS[a];
    assert.ok(c, a); assert.equal(c.nodes[0][0], "attacker"); assert.ok(c.nodes.some(d => d[0] === "firewall"), a);
    const hit = SC.chainStates(a, SC.result(a, []));
    assert.ok(hit.links.every(l => l === "live"), a); assert.equal(hit.nodes.at(-1).badge, "Compromised");
    assert.equal(hit.out, c.out ? "live" : "");
    const pic = SC.assess(a, []).picture;
    assert.match(pic, /np-pic wide/); assert.match(pic, /np-pic tall/);
  }
  // Stopped at the build server, nothing goes back out.
  const lock = SC.chainStates("poisoned", SC.result("poisoned", ["lock"]));
  assert.deepEqual(lock.nodes.at(-1), { state: "safe", badge: "Stopped" }); assert.equal(lock.out, "");
  // Egress lets it in but cuts the way home.
  const eg = SC.chainStates("vendor", SC.result("vendor", ["egress"]));
  assert.equal(eg.nodes.at(-1).badge, "Contained"); assert.equal(eg.out, "cut");
  // The supplier's login is stopped at your remote access, before it reaches your servers.
  const msp = SC.chainStates("msp", SC.result("msp", ["vendor"]));
  assert.equal(msp.nodes[msp.fw].badge, "Stopped"); assert.equal(msp.links.at(-1), "");
  // Found later is still a compromise that got out.
  const sb = SC.chainStates("typo", SC.result("typo", ["sbom"]));
  assert.equal(sb.nodes.at(-1).badge, "Found later"); assert.equal(sb.out, "live");
});

test("nation-state picture: each stage's marker follows the plan", () => {
  assert.deepEqual(APT.stageStates([]), { edge: "hit", lotl: "hit", dwell: "hit", ot: "hit" });
  assert.deepEqual(APT.stageStates(["patch", "segment", "hunt"]), { edge: "safe", lotl: "seen", dwell: "seen", ot: "safe" });
  assert.equal(APT.stageStates(["mfa"]).ot, "part");
  assert.equal(APT.stageStates(["av"]).lotl, "hit");   // antivirus finds nothing to match
  const pic = APT.assess("lotl", ["log"]).picture;
  assert.equal((pic.match(/class="np-mark /g) || []).length, 8);   // four stages, in both layouts
  assert.match(pic, /Stage 2, moving around: spotted/);
  assert.match(pic, />Spotted</);
});

test("coverage grids: frameworks hide unpicked columns, law fills an incident once something is ticked", () => {
  const ks = Object.keys(FW.FRAMEWORKS);
  for (const [org, o] of Object.entries(FW.ORGS)) {
    const blank = FW.grid(org, {});
    assert.ok(blank.rows.every(r => r.cells.every(c => c.v === "hidden")), `${org}: nothing shown before a pick`);
    assert.equal(blank.rows.length, o.needs.length + 1);
    const g = FW.grid(org, { [org]: o.best });
    for (const [i, n] of o.needs.entries()) assert.ok(g.rows[i].cells.some((c, j) => c.v === "full" && o.best.includes(ks[j])), `${org}: ${n.title} met by the best pair`);
    assert.ok(g.rows.at(-1).cells.every(c => c.v !== "heavy"), `${org}: the best pair is the right size`);
    for (const [j, k] of ks.entries()) if (!o.best.includes(k)) assert.equal(g.rows[0].cells[j].v, "hidden");
  }
  const heavy = FW.grid("pellow", { pellow: ["sp"] });
  assert.equal(heavy.rows.at(-1).cells[ks.indexOf("sp")].v, "heavy");
  const ids = Object.keys(LAW.CASES), acts = Object.keys(LAW.ACTIONS);
  assert.ok(LAW.grid("payroll", {}).rows.every(r => r.cells.every(c => c.v === "hidden")));
  const lg = LAW.grid("payroll", { payroll: ["police", "bank"] });
  const col = id => lg.rows.map(r => r.cells[ids.indexOf(id)]);
  assert.deepEqual(col("payroll").map(c => c.v), acts.map(k => LAW.CASES.payroll.must[k] ? "full" : LAW.CASES.payroll.should[k] ? "part" : "no"));
  assert.ok(col("cards").every(c => c.v === "hidden"), "other incidents stay hidden until ticked");
  assert.ok(col("payroll")[acts.indexOf("bank")].mine && col("payroll")[acts.indexOf("bank")].v === "no", "a wrong tick is shown as one");
  const html = gridHtml(lg);
  assert.match(html, /<table/); assert.match(html, /scope="col"/); assert.match(html, /you ticked this/);
  assert.doesNotMatch(gridHtml({ caption: "<x>", cols: [{ label: "<b>" }], rows: [] }), /<b>|<x>/);
});
