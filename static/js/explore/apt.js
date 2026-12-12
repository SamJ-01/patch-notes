// "Catch the quiet intruder" (11 Dec): the nation-state lesson's Explore view. A state-backed group works through
// four stages at Ashcombe Water (fictional): in through the VPN gateway, around the network with Windows' own tools,
// months of quiet copying, then a foothold beside the treatment controls. One plan of three defences for all four.
// The lesson's points hold: antivirus finds nothing (no malware to match), threat hunting finds the inside work but
// not the appliance or the OT side, and only patching and separation stop the two ends. Pure; tests/explore.test.mjs.
import { mountChooser, cleanPicks } from "./chooser.js";

export const BUDGET = 3;
export const DEFENCES = {
  av: { label: "Antivirus on every PC", sub: "Matches known malicious files" },
  patch: { label: "Patch internet-facing kit within 48 hours", sub: "VPN, firewalls, mail gateways" },
  log: { label: "Log PowerShell and admin tools centrally", sub: "Command lines kept where attackers can't wipe them" },
  segment: { label: "Separate the OT network", sub: "Treatment controls reachable only from one jump host" },
  hunt: { label: "Monthly threat hunt", sub: "Assume breach and go looking inside the IT network" },
  egress: { label: "Alert on unusual outbound traffic", sub: "Against a baseline of what each server normally sends" },
  mfa: { label: "MFA on admin and remote logins", sub: "A stolen password alone isn't enough" },
};
const RANK = { stopped: 0, spotted: 1, slowed: 2, none: 3 };
export const STAGES = {
  edge: {
    label: "1 · Getting in", about: "They exploit a flaw in the internet-facing VPN gateway, published in a vendor advisory nine days earlier, and add a local account on it.",
    none: "Nothing notices: the gateway is trusted, and nobody reads its local accounts.",
    by: {
      patch: { kind: "stopped", text: "Patched within 48 hours of the advisory, so the flaw was gone before they tried. A true zero-day would still get in." },
      mfa: { kind: "none", text: "No effect: the exploit skips the login page, so MFA never comes into it." },
      av: { kind: "none", text: "No effect: antivirus doesn't run on the appliance." },
      hunt: { kind: "none", text: "No effect: the hunt looks inside the IT network, and the gateway sends it no logs." },
    },
  },
  lotl: {
    label: "2 · Moving around", about: "From the gateway they reach a domain controller and use Windows' own tools: ntdsutil to copy the password database, netsh to open a hidden route.",
    none: "Unnoticed: every tool they ran is part of Windows, used by admins every day.",
    by: {
      av: { kind: "none", text: "No effect: there is no malware to match. These are Windows' own signed tools." },
      log: { kind: "spotted", text: "Spotted: the central log shows ntdsutil run on a domain controller at 02:10, by an account that never uses it." },
      hunt: { kind: "spotted", text: "Spotted: the hunt asks which machines have a netsh port proxy set, and finds one nobody configured." },
      mfa: { kind: "slowed", text: "Slowed: admin logins need MFA, so they take longer to find a way to use the stolen hashes. Nobody sees them doing it." },
      segment: { kind: "none", text: "No effect here: this all happens on the IT network." },
    },
  },
  dwell: {
    label: "3 · Staying quiet", about: "For five months a file server sends a few hundred megabytes a night to a rented server abroad: plans, maintenance schedules, staff lists.",
    none: "Unnoticed for five months: small, steady and at night.",
    by: {
      egress: { kind: "spotted", text: "Spotted: that file server has never sent data out before, so the first night's 300 MB stands out against its baseline." },
      hunt: { kind: "spotted", text: "Spotted: the hunt looks for internal servers talking to new addresses abroad." },
      log: { kind: "none", text: "No effect: copying files over HTTPS uses no admin tools." },
      av: { kind: "none", text: "No effect: the copying uses an ordinary, legitimate sync program." },
    },
  },
  ot: {
    label: "4 · Getting into position", about: "Finally they try to reach the network that runs the treatment controls. They don't act yet: the aim is to be ready.",
    none: "In position: they can reach the controls and wait for a reason to use them.",
    by: {
      segment: { kind: "stopped", text: "Stopped: the OT network only accepts connections from its jump host, and their foothold isn't it." },
      mfa: { kind: "slowed", text: "Slowed: the jump host asks for MFA, so they look for another way in." },
      hunt: { kind: "none", text: "No effect: the monthly hunt covers the IT network, not the OT side." },
      log: { kind: "none", text: "No effect: the OT network sends no logs to the central store." },
    },
  },
};

export function result(stage, picks) {
  if (!Object.hasOwn(STAGES, stage)) return null;
  const s = STAGES[stage];
  let best = { kind: "none", text: s.none, by: null };
  for (const d of cleanPicks(MODEL, picks)) { const r = s.by[d]; if (r && RANK[r.kind] < RANK[best.kind]) best = { ...r, by: d }; }
  return best;
}
export function assess(stage, picks) {
  const s = STAGES[stage], r = result(stage, picks); if (!r) return null;
  const p = cleanPicks(MODEL, picks);
  const rows = p.map(d => {
    const own = s.by[d];
    if (!own) return { state: "none", title: DEFENCES[d].label, text: "No effect at this stage." };
    const state = own.kind === "none" ? "none" : d === r.by && own.kind !== "slowed" ? "good" : "part";
    return { state, title: DEFENCES[d].label, text: own.text };
  });
  const verdict = {
    stopped: { kind: "good", title: "Stopped", text: `${DEFENCES[r.by]?.label} stopped it here.` },
    spotted: { kind: "good", title: "Spotted", text: `${DEFENCES[r.by]?.label} found them at this stage.` },
    slowed: { kind: "part", title: "Slowed, but not seen", text: "They took longer, but nobody knows they're there." },
  }[r.kind] || { kind: "bad", title: "Unnoticed", text: s.none };
  return { rows: rows.length ? rows : [{ state: "none", title: "No defences picked yet", text: `Tick up to ${BUDGET} above to see what each does at this stage.` }], verdict };
}

export const MODEL = {
  kind: "apt", title: "Catch the quiet intruder", shared: true,
  brief: `A state-backed group works through Ashcombe Water in four stages. Pick ${BUDGET} defences for the whole company and see where each stage is stopped, spotted or missed.`,
  scenarioLabel: "Stage", scenarios: STAGES,
  optionsLabel: "Defences", options: DEFENCES, budget: BUDGET,
  assess, best: () => ["patch", "segment", "hunt"],
  foot: "A fictional water company, simplified. The stages follow published advisories about state-backed groups living off the land.",
  praise: "Every stage stopped or seen. Against a patient attacker, finding them is as important as keeping them out.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
