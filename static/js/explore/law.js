// "Who do we have to tell?" (11 Dec): the law lesson's Explore view. Three fictional incidents; tick what the
// organisation should do and see which duties apply and why. `must` are the duties, `should` the sensible extras
// that aren't legal duties; anything else ticked is explained as not applying. Not legal advice (said on the page).
// Pure and tested in tests/explore.test.mjs.
import { mountChooser, cleanPicks } from "./chooser.js";

export const ACTIONS = {
  record: { short: "Breach log", label: "Record it in the breach log", sub: "UK GDPR: every personal data breach is recorded" },
  ico: { short: "ICO, 72 h", label: "Report to the ICO within 72 hours", sub: "When a personal data breach risks people's rights" },
  tell: { short: "Tell people", label: "Tell the people affected", sub: "When the risk to them is high" },
  bank: { short: "Card provider", label: "Follow the card provider's rules", sub: "PCI DSS: a contract with your bank and the card brands" },
  nis: { short: "Regulator, 72 h", label: "Report to the sector regulator within 72 hours", sub: "NIS: operators of essential services" },
  police: { short: "Police", label: "Report the crime to the police", sub: "Computer Misuse Act offences" },
};
export const CASES = {
  payroll: {
    short: "Payroll",
    label: "Payroll export",
    about: "Pellow & Finch, a logistics firm. A leaver's account was never disabled. Last night it signed in and exported payroll for 219 staff: names, bank details and National Insurance numbers.",
    must: { record: "Every personal data breach goes in the log, reported or not.",
      ico: "Bank details and NI numbers put people at risk of fraud, so it's reportable: 72 hours from becoming aware.",
      tell: "The risk is high (fraud, identity theft), so staff must be told without undue delay, with what to watch for." },
    should: { police: "Using an account after leaving, without permission, is an offence under the Computer Misuse Act. Reporting isn't a legal duty, but it should be done." },
    not: { bank: "No card data was involved.", nis: "A logistics firm this size isn't an operator of an essential service." },
  },
  cards: {
    short: "Cards",
    label: "Card numbers on a share",
    about: "A shop's audit finds a spreadsheet of 41 card numbers with their security codes on a staff share. Access logs show only the two phone-order staff ever opened it. It is deleted the same day.",
    must: { bank: "Storing security codes after a payment is never allowed under PCI DSS. Your card provider's rules say what happens next, so ask them." },
    should: { record: "Card numbers with names are personal data. Record what happened and why you decided not to report it." },
    not: { ico: "Only the staff who took the orders opened it, and it's gone: unlikely to put anyone at risk, so not reportable. Record the decision.",
      tell: "No high risk to the card holders, so there's no duty to tell them.",
      nis: "A shop isn't an operator of an essential service.",
      police: "Nobody broke in. It's a mistake in how orders were taken: fix the process." },
  },
  water: {
    short: "Water",
    label: "Water works ransomware",
    about: "Ashmere Water, which supplies drinking water. Ransomware stops the treatment works' control screens for six hours; staff run it by hand. No personal data is touched.",
    must: { nis: "A water supplier is an operator of an essential service. A serious incident is reported to its regulator within 72 hours." },
    should: { police: "Ransomware is an offence under the Computer Misuse Act (impairing a computer). Report it, and call the NCSC too." },
    not: { record: "No personal data was involved, so there's nothing for the breach log.",
      ico: "No personal data was involved, so the ICO has no breach to hear about.",
      tell: "No personal data was involved. Customers may still need public updates about their water, but that's not a GDPR duty.",
      bank: "No card data was involved." },
  },
};

export function assess(id, picks) {
  if (!Object.hasOwn(CASES, id)) return null; const c = CASES[id];
  const p = cleanPicks(MODEL, picks), rows = [];
  for (const k of Object.keys(ACTIONS)) {
    const on = p.includes(k), label = ACTIONS[k].label;
    if (c.must[k]) rows.push({ state: on ? "good" : "bad", title: on ? label : `Missed: ${label}`, text: c.must[k] });
    else if (c.should[k]) rows.push({ state: on ? "good" : "part", title: on ? label : `Worth doing: ${label}`, text: c.should[k] });
    else if (on) rows.push({ state: "bad", title: `Doesn't apply: ${label}`, text: c.not[k] });
  }
  const missed = Object.keys(c.must).filter(k => !p.includes(k)).length, wrong = p.filter(k => c.not[k]).length;
  const verdict = !p.length ? { kind: "bad", title: "Nothing ticked yet", text: "Tick everything you think this organisation should do." }
    : !missed && !wrong ? { kind: "good", title: "Right duties", text: "Every duty that applies, and nothing that doesn't." }
    : { kind: "part", title: `${missed ? `${missed} missed` : ""}${missed && wrong ? ", " : ""}${wrong ? `${wrong} that don't apply` : ""}`, text: "Read each line: the facts decide which rules apply." };
  return { rows, verdict };
}

// Duties against incidents. An incident's column shows once something is ticked for it (as the rows do), so the
// three can be compared: why the ICO hears about the payroll export but not the cards.
export function grid(shown, all) {
  if (!Object.hasOwn(CASES, shown)) return null;
  const ids = Object.keys(CASES), picked = Object.fromEntries(ids.map(id => [id, cleanPicks(MODEL, (all && all[id]) || [])]));
  return {
    caption: "Duties by incident · ringed: what you ticked",
    cols: ids.map(id => ({ label: CASES[id].short, title: CASES[id].label, on: id === shown })),
    rows: Object.keys(ACTIONS).map(k => ({ label: ACTIONS[k].short, cells: ids.map(id => {
      const c = CASES[id], open = picked[id].length > 0;
      return { v: !open ? "hidden" : c.must[k] ? "full" : c.should[k] ? "part" : "no", mine: open && picked[id].includes(k) };
    }) })),
    words: { full: "a legal duty", part: "worth doing", no: "doesn't apply" },
    key: [["full", "a duty"], ["part", "worth doing"], ["no", "doesn't apply"], ["hidden", "tick to see"]],
  };
}

export const MODEL = {
  kind: "law", title: "Who do we have to tell?",
  brief: "Three incidents. For each, tick what the organisation should do, then see which duties really apply and why.",
  scenarioLabel: "Which incident", scenarios: CASES, optionsLabel: "What they should do", options: ACTIONS, budget: 0,
  assess, grid, best: k => [...Object.keys(CASES[k].must), ...Object.keys(CASES[k].should)],
  foot: "Not legal advice. Fictional organisations, simplified UK rules: real decisions involve your data protection officer and legal team.",
  praise: "Facts first, then duties. That's how it's decided.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
