// The pick-and-see Explore views (static/js/explore/*.js): each model's "good plan" really is good, no single pick
// solves everything, the lessons' points hold (a signed update can still be bad, Cyber Essentials isn't ISO, the
// worm needs patching), picks are cleaned, and the copy is plain and fictional.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPicks, esc } from "../static/js/explore/chooser.js";
import * as FW from "../static/js/explore/frameworks.js";
import * as MW from "../static/js/explore/malware.js";
import * as SC from "../static/js/explore/supplychain.js";
import * as LAW from "../static/js/explore/law.js";
import * as OS from "../static/js/explore/osint.js";
import * as APT from "../static/js/explore/apt.js";
import * as LX from "../static/js/explore/linux.js";

const MODELS = [FW, MW, SC, LAW, OS, APT, LX].map(m => m.MODEL);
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
  assert.match(MW.assess("virus", []).picture, /xc-dev hit/);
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
  assert.match(OS.assess("jess", ["privacy"]).picture, /xc-fp gone/);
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

test("linux: each job's answer shows its real command; extras and half answers aren't full marks", () => {
  for (const [k, j] of Object.entries(LX.JOBS)) {
    const r = LX.assess(k, j.answer);
    assert.equal(r.verdict.kind, "good", k); assert.ok(r.picture.includes(esc(j.cmd)) && r.picture.includes(esc(j.out)), k);
    assert.equal(j.answer.length > 1, j.cmd.includes("|"), `${k}: two commands means a pipe`);
    for (const c of j.answer) assert.ok(Object.hasOwn(LX.COMMANDS, c) && j.why[c], `${k}/${c}`);
    for (const c of Object.keys(j.not)) assert.ok(Object.hasOwn(LX.COMMANDS, c) && !j.answer.includes(c), `${k}: not ${c}`);
    assert.doesNotMatch(LX.assess(k, []).picture, new RegExp(j.cmd.split(" ")[0] + " "), `${k}: no answer before a pick`);
  }
  assert.equal(LX.assess("failed", ["grep"]).verdict.kind, "part");
  assert.equal(LX.assess("where", ["find", "ls"]).verdict.kind, "part");
  assert.equal(LX.assess("where", ["grep"]).verdict.kind, "bad");
  assert.match(LX.assess("where", ["grep"]).rows[0].text, /inside files/);
  const ips = Object.values(LX.JOBS).map(j => j.out).join(" ").match(/\b\d+\.\d+\.\d+\.\d+\b/g) || [];
  assert.ok(ips.every(ip => /^(0\.0\.0\.0|203\.0\.113\.|198\.51\.100\.|192\.0\.2\.)/.test(ip)), ips.join());
});
