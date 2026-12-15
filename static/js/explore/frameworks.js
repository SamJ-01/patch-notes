// "Which framework fits?" (11 Dec): the frameworks lesson's Explore view. Three fictional organisations, each with
// needs that only some frameworks meet; pick up to two. Pure and tested in tests/explore.test.mjs.
import { mountChooser, cleanPicks } from "./chooser.js";

export const BUDGET = 2;
export const FRAMEWORKS = {
  csf: { tiny: "CSF", short: "CSF 2.0", label: "NIST CSF 2.0", sub: "Organises a programme: Govern, Identify, Protect, Detect, Respond, Recover" },
  iso: { tiny: "ISO", short: "ISO 27001", label: "ISO/IEC 27001:2022", sub: "A management system you can be certified against" },
  cis: { tiny: "CIS", short: "CIS v8.1", label: "CIS Controls v8.1", sub: "18 prioritised controls; start with Implementation Group 1" },
  ce: { tiny: "CE", short: "Cyber Essentials", label: "Cyber Essentials", sub: "The UK baseline: five controls, Plus is audited" },
  sp: { tiny: "800-53", short: "SP 800-53", label: "NIST SP 800-53", sub: "The US government's full control catalogue" },
};
// Each need: who meets it fully (`by`), and notes for frameworks that only partly meet it (`part`).
// `heavy`: a framework that is far too much for this organisation, or not recognised by whoever is asking.
export const ORGS = {
  pellow: {
    label: "Pellow & Finch",
    about: "A 40-person logistics firm with one IT manager. A council tender they want asks for Cyber Essentials, and their insurer asks about backups, logging and incident response.",
    needs: [
      { title: "The tender's certificate", text: "The council asks for Cyber Essentials by name.", by: ["ce"],
        miss: "Nothing you picked gives them the certificate the tender asks for." },
      { title: "The insurer's questions", text: "Backups, logs and an incident plan: CIS IG1 covers all three as safeguards.", by: ["cis"],
        part: { csf: "CSF names Respond and Recover, but leaves the to-do list to you.", iso: "ISO covers them, but a full management system is a lot for one IT manager." },
        miss: "Cyber Essentials' five controls don't include backups, logging or incident response." },
    ],
    heavy: { sp: "Over 1,000 controls and enhancements written for US federal systems: far too much for 40 people." },
    best: ["ce", "cis"],
  },
  wrenfield: {
    label: "Wrenfield & Co",
    about: "An online shop with a small IT team. A large retail partner will only sign if they hold an ISO/IEC 27001 certificate, and the board wants one page on how security is going.",
    needs: [
      { title: "The partner's certificate", text: "Only an accredited ISO/IEC 27001 certificate will do.", by: ["iso"],
        part: { ce: "A UK baseline certificate, not a certified management system. The partner won't accept it." },
        miss: "The partner asked for ISO/IEC 27001 certification. Nothing else counts." },
      { title: "One page for the board", text: "CSF's six functions are the plain summary boards are used to.", by: ["csf"],
        part: { iso: "Its management reviews report to leadership, but there's no ready-made one-page view." },
        miss: "Nothing you picked gives the board a simple shape to report against." },
    ],
    heavy: { sp: "Built for US federal systems. Nobody here is asking for it, and it would swamp a small team." },
    best: ["iso", "csf"],
  },
  corrin: {
    label: "Corrin Data",
    about: "A US company running a records system for a US federal agency. The contract says the system's controls must come from NIST SP 800-53, and the agency wants progress reports.",
    needs: [
      { title: "The contract's controls", text: "Federal systems pick their controls from the SP 800-53 catalogue.", by: ["sp"],
        part: { iso: "A certificate shows good management, but it doesn't replace the agency's required control set." },
        miss: "The contract names SP 800-53. Nothing else meets it." },
      { title: "Progress reports", text: "CSF gives the agency's leaders a shared shape for the reports.", by: ["csf"],
        miss: "Nothing you picked gives the reports a shape both sides know." },
    ],
    heavy: { ce: "A UK scheme. A US federal agency doesn't recognise it." },
    best: ["sp", "csf"],
  },
};

export function assess(org, picks) {
  if (!Object.hasOwn(ORGS, org)) return null; const o = ORGS[org];
  const p = cleanPicks(MODEL, picks);
  const rows = o.needs.map(n => {
    const full = n.by.find(k => p.includes(k));
    if (full) return { state: "good", title: n.title, text: `${FRAMEWORKS[full].label}: ${n.text}` };
    const half = Object.keys(n.part || {}).find(k => p.includes(k));
    if (half) return { state: "part", title: n.title, text: `${FRAMEWORKS[half].label}: ${n.part[half]}` };
    return { state: "bad", title: n.title, text: n.miss };
  });
  for (const k of p) if (o.heavy[k]) rows.push({ state: "bad", title: `Why not ${FRAMEWORKS[k].label}`, text: o.heavy[k] });
  const met = rows.filter(r => r.state === "good").length, bad = rows.some(r => r.state === "bad");
  const verdict = !p.length ? { kind: "bad", title: "Nothing picked yet", text: "Tick up to two frameworks for this organisation." }
    : met === o.needs.length && !bad ? { kind: "good", title: "A good fit", text: "Every need is met by a framework doing its own job. Remember: compliant isn't secure. A certificate is a floor, not proof attackers can't get in." }
    : met ? { kind: "part", title: "Part of the way", text: "Some needs are met. Look at what each framework is for." }
    : { kind: "bad", title: "Not a fit yet", text: "Match each need to the framework whose job it is." };
  return { rows, verdict };
}

// Needs against frameworks for one organisation. A framework's column stays hidden until it is picked, so the grid
// confirms a choice rather than giving the answer away.
export function grid(org, all) {
  if (!Object.hasOwn(ORGS, org)) return null; const o = ORGS[org];
  const p = cleanPicks(MODEL, (all && all[org]) || []), ks = Object.keys(FRAMEWORKS);
  return {
    caption: `${o.label}: what each framework you pick covers`,
    cols: ks.map(k => ({ label: FRAMEWORKS[k].short, tiny: FRAMEWORKS[k].tiny, title: FRAMEWORKS[k].label, on: p.includes(k) })),
    rows: [
      ...o.needs.map(n => ({ label: n.title, cells: ks.map(k => ({ v: !p.includes(k) ? "hidden" : n.by.includes(k) ? "full" : n.part && n.part[k] ? "part" : "no" })) })),
      { label: "Right size for them", cells: ks.map(k => ({ v: !p.includes(k) ? "hidden" : o.heavy[k] ? "heavy" : "fit" })) },
    ],
    words: { no: "doesn't meet it" },
    key: [["full", "meets it"], ["part", "partly"], ["no", "doesn't"], ["heavy", "wrong fit"], ["hidden", "pick to see"]],
  };
}

export const MODEL = {
  kind: "frameworks", title: "Which framework fits?",
  brief: `Three organisations, each with different reasons to use a framework. Pick up to ${BUDGET} for each and see which needs are met.`,
  scenarioLabel: "Which organisation", scenarios: ORGS, optionsLabel: "Frameworks", options: FRAMEWORKS, budget: BUDGET,
  assess, grid, best: k => ORGS[k].best,
  foot: "Fictional organisations, simplified. Real choices also weigh cost, sector rules and what customers ask for.",
  praise: "Each framework doing its own job. That's how it's done.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
