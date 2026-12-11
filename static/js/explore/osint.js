// "What gives you away?" (11 Dec): the OSINT lesson's Explore view, from the defender's side. One fictional
// employee's public footprint, four attacks it makes possible, and a budget of three fixes. Each attack works only
// while every piece it needs is still public and nothing breaks it. Hiding the email format is offered and does
// nothing (it's easy to guess and customers need it). Pure and tested in tests/explore.test.mjs.
import { mountChooser, cleanPicks, esc } from "./chooser.js";

export const BUDGET = 3;
// What anyone can find about Jess Okafor, accounts assistant at Halstead & Rowe (fictional).
export const FOOTPRINT = {
  role: { label: "Job title", text: "Networking profile: \"Accounts assistant, paying supplier invoices\"" },
  supplier: { label: "Suppliers", text: "Company case study names its print supplier" },
  email: { label: "Email format", text: "Site lists first.last@halstead-rowe.example" },
  badge: { label: "Badge photo", text: "\"First day!\" post showing her staff badge" },
  gym: { label: "Routine", text: "Gym check-ins at 07:30, next door to the office" },
  pet: { label: "Dog's name", text: "Public posts about Biscuit, with his birthday" },
  breach: { label: "Old breach", text: "Her email and password Biscuit2019! in a 2021 forum breach" },
};
export const FIXES = {
  privacy: { label: "Make personal posts friends-only", sub: "Routine and dog's name no longer public", hides: ["gym", "pet"] },
  badge: { label: "Delete the badge photo", sub: "And a rule: badges stay off social media", hides: ["badge"] },
  password: { label: "Change reused passwords, turn on MFA", sub: "The breached password stops working", hides: ["breach"] },
  verify: { label: "Check bank changes by phone", sub: "Finance calls the supplier on a known number", breaks: ["invoice"] },
  callback: { label: "Service desk calls staff back", sub: "No security questions over the phone", breaks: ["pretext"] },
  doors: { label: "One badge, one person at the door", sub: "Staff challenge anyone following them in", breaks: ["tailgate"] },
  emailfmt: { label: "Remove the email format from the site", sub: "Customers will have to guess", hides: [] },
};
export const ATTACKS = {
  invoice: { label: "Fake invoice email", needs: ["role", "supplier", "email"], text: "An email to jess.okafor 'from' the print supplier asks her to pay to new bank details." },
  password: { label: "Password guessing", needs: ["breach"], text: "The breached password, or a guess from it, opens her webmail." },
  tailgate: { label: "Following her in", needs: ["badge", "gym"], text: "Someone with a lookalike badge follows her through the door at 07:55." },
  pretext: { label: "Fake call to IT", needs: ["role", "pet"], text: "A caller 'is Jess', locked out, and answers the security question: her dog's name." },
};

export function attackState(id, picks) {
  const a = ATTACKS[id], p = cleanPicks(MODEL, picks);
  const hidden = new Set(p.flatMap(f => FIXES[f].hides || []));
  const breaker = p.find(f => (FIXES[f].breaks || []).includes(id));
  const gone = a.needs.filter(n => hidden.has(n));
  return { works: !breaker && !gone.length, breaker, gone };
}
export function assess(who, picks) {
  if (who !== "jess") return null;
  const p = cleanPicks(MODEL, picks);
  const rows = Object.entries(ATTACKS).map(([id, a]) => {
    const s = attackState(id, p);
    if (s.works) return { state: "bad", title: a.label, text: `${a.text} Needs: ${a.needs.map(n => FOOTPRINT[n].label.toLowerCase()).join(", ")}.` };
    return { state: "good", title: a.label, text: s.breaker ? `Broken: ${FIXES[s.breaker].label.toLowerCase()}.` : `No longer possible: the ${s.gone.map(n => FOOTPRINT[n].label.toLowerCase()).join(" and ")} ${s.gone.length > 1 ? "aren't" : "isn't"} public.` };
  });
  if (p.includes("emailfmt")) rows.push({ state: "bad", title: "Removing the email format", text: "Wasted: the format is easy to guess from any email the company sends, and customers need to reach people." });
  const open = rows.filter(r => r.state === "bad" && Object.values(ATTACKS).some(a => a.label === r.title)).length;
  const verdict = open === 0 ? { kind: "good", title: "Nothing left to use", text: "Every attack is broken. Note what made the difference: a few habits and processes, not hiding everything." }
    : open === 4 ? { kind: "bad", title: "Four ways in", text: "Each attack needs certain pieces. Take one away, or break the attack at its last step." }
    : { kind: "part", title: `${open} still possible`, text: "Look at what each remaining attack needs." };
  const hidden = new Set(p.flatMap(f => FIXES[f].hides || []));
  const picture = `<ul class="xc-foot" aria-label="What's public about Jess">${Object.entries(FOOTPRINT).map(([k, f]) => `<li class="xc-fp${hidden.has(k) ? " gone" : ""}"><b>${esc(f.label)}</b><span>${esc(f.text)}</span>${hidden.has(k) ? '<span class="sr-only"> (no longer public)</span>' : ""}</li>`).join("")}</ul>`;
  return { rows, verdict, picture };
}

export const MODEL = {
  kind: "osint", title: "What gives you away?",
  brief: `Everything here about Jess, an accounts assistant at Halstead & Rowe, is public. Pick ${BUDGET} fixes and see which attacks still work.`,
  scenarioLabel: "Who", scenarios: { jess: { label: "Jess Okafor", about: "Four attacks someone could plan from this, without touching a single system." } },
  optionsLabel: "Fixes", options: FIXES, budget: BUDGET,
  assess, best: () => ["privacy", "password", "verify"],
  foot: "A fictional person and company. Look only at your own organisation's footprint, or with written permission.",
  praise: "Three habits, four attacks gone. That's OSINT for defenders.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
