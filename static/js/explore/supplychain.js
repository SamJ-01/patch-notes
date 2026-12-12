// "Trust, but check" (11 Dec): the supply chain lesson's Explore view. Four ways trust in a supplier is abused, against
// a budget of three controls for the whole company. The point of the vendor case: a validly signed update can still
// be malicious, so the signature check stops nothing there, and the best you can do is spot it early.
// Pure and tested in tests/explore.test.mjs. Package names, companies and domains are made up.
import { mountChooser, cleanPicks } from "./chooser.js";

export const BUDGET = 3;
export const CONTROLS = {
  lock: { label: "Lock file and pinned versions", sub: "New versions come in only after a review" },
  approved: { label: "Approved package list", sub: "Only packages someone has vetted can be added" },
  noscripts: { label: "Install packages with scripts turned off", sub: "Install scripts never run on build machines" },
  sig: { label: "Check signatures on every update", sub: "Refuse anything not signed by the vendor" },
  egress: { label: "Only known outbound destinations", sub: "Build machines and PCs can't reach new domains" },
  sbom: { label: "Keep an SBOM for every build", sub: "A list of every component in what you ship" },
  vendor: { label: "Supplier access with MFA, only when booked", sub: "Remote access is off unless work is planned" },
};
const R = (kind, text) => ({ kind, text });
export const ATTACKS = {
  typo: {
    label: "Typosquatted package", about: "A developer types fastcvs-parse instead of fastcsv-parse. The lookalike works the same, and its install script sends the build's secrets to the attacker.",
    none: R("hit", "The CI secrets left in the first build. The attacker can now publish as you."),
    by: {
      approved: R("stopped", "fastcvs-parse isn't on the approved list, so it can't be added."),
      noscripts: R("contained", "Its install script never ran. The code is still in the project: remove it before anyone imports it."),
      egress: R("contained", "The script ran, but couldn't reach the attacker's server. Rotate the secrets anyway."),
      sbom: R("late", "The odd name shows up in the SBOM review, a week after the secrets left."),
      lock: R("none", "No help: the lock file faithfully pins whatever you added, typo included."),
      sig: R("none", "No help: the package is genuinely signed by its publisher. The attacker is the publisher."),
    },
  },
  poisoned: {
    label: "Poisoned update", about: "The maintainer of a popular package has their account taken over. Version 4.2.1 adds a credential stealer that runs at install.",
    none: R("hit", "Every build that pulled the latest version ran the stealer."),
    by: {
      lock: R("stopped", "Builds stay on 4.2.0 until someone reviews the update, and by then the advisory is out."),
      noscripts: R("stopped", "The stealer lives in the install script, which never runs."),
      egress: R("contained", "It ran, but couldn't send what it stole."),
      sbom: R("late", "When the advisory came out, the SBOM showed in minutes which builds had 4.2.1. That's finding it, not stopping it."),
      approved: R("none", "No help: the package is approved. The new version came from the same trusted name."),
      sig: R("none", "No help: it was published from the maintainer's own account, so it's validly signed."),
    },
  },
  vendor: {
    label: "Signed vendor update", about: "Attackers get into a software vendor's build system. The next update of their CAD plug-in carries a back door, signed with the vendor's real key.",
    none: R("hit", "Every customer installed it. The back door calls home to a lookalike domain and waits for instructions."),
    by: {
      egress: R("contained", "The back door can't reach its lookalike domain, and the blocked attempts are your alert."),
      sbom: R("late", "When the vendor's advisory came out, you knew at once which machines had the bad version."),
      sig: R("none", "Passed: it really is signed by the vendor. A signature proves who built it, not that it's safe."),
      lock: R("none", "No help: you'd approve a normal update from your own vendor."),
    },
  },
  msp: {
    label: "Supplier's remote access", about: "Your IT supplier keeps a remote access login into your network. An attacker phishes a technician's password and uses that login.",
    none: R("hit", "The attacker arrived as your trusted supplier, with their admin rights."),
    by: {
      vendor: R("stopped", "The password alone isn't enough, and the access is switched off: no work was booked."),
      egress: R("none", "No help: the supplier's connection is an expected one."),
      sig: R("none", "No help: nothing was installed. They just logged in."),
    },
  },
};
const RANK = { stopped: 0, contained: 1, late: 2, none: 3, hit: 3 };
export function result(attack, picks) {
  if (!Object.hasOwn(ATTACKS, attack)) return null; const a = ATTACKS[attack];
  let best = { ...a.none, by: null };
  for (const c of cleanPicks(MODEL, picks)) { const r = a.by[c]; if (r && RANK[r.kind] < RANK[best.kind]) best = { ...r, by: c }; }
  return best;
}
export function assess(attack, picks) {
  const a = ATTACKS[attack], r = result(attack, picks); if (!r) return null;
  const rows = cleanPicks(MODEL, picks).map(c => {
    const own = a.by[c];
    if (!own) return { state: "none", title: CONTROLS[c].label, text: "No effect on this one." };
    const state = own.kind === "stopped" ? "good" : own.kind === "none" ? "bad" : "part";
    return { state, title: CONTROLS[c].label, text: own.text };
  });
  const verdict = {
    stopped: { kind: "good", title: "Stopped" },
    contained: { kind: "part", title: "Got in, but contained" },
    late: { kind: "part", title: "Found, after the harm" },
  }[r.kind] || { kind: "bad", title: "It worked" };
  verdict.text = r.by ? (r.kind === "stopped" ? `${CONTROLS[r.by].label} stopped it.` : `${CONTROLS[r.by].label} was the best you had here.`) : a.none.text;
  if (attack === "vendor" && r.kind !== "hit") verdict.text += " Nothing in this list prevents a trusted vendor's signed update: plan to spot it early.";
  return { rows: rows.length ? rows : [{ state: "none", title: "No controls picked yet", text: "Tick up to three above to see what each one does to this attack." }], verdict };
}

export const MODEL = {
  kind: "supply", title: "Trust, but check", shared: true, passKinds: ["good", "part"],
  brief: `Four ways attackers abuse the trust you place in suppliers. Pick ${BUDGET} controls for the whole company and see how each attack goes.`,
  scenarioLabel: "Which attack", scenarios: ATTACKS, optionsLabel: "Controls", options: CONTROLS, budget: BUDGET,
  assess, best: () => ["noscripts", "egress", "vendor"],
  foot: "Fictional packages, vendors and suppliers, simplified. The patterns are real: SolarWinds (2020) was a signed vendor update; Kaseya (2021) came through IT suppliers' remote management.",
  praise: "Nothing got through unnoticed. Trust, but check.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
