// "What gives you away?" (11 Dec): the OSINT lesson's Explore view, from the defender's side. One fictional
// employee's public footprint, four attacks it makes possible, and a budget of three fixes. Each attack works only
// while every piece it needs is still public and nothing breaks it. Hiding the email format is offered and does
// nothing (it's easy to guess and customers need it). Pure and tested in tests/explore.test.mjs.
import { mountChooser, cleanPicks, esc } from "./chooser.js";
import { pair } from "./netpic.js";

export const BUDGET = 3;
// What anyone can find about Jess Okafor, accounts assistant at Halstead & Rowe (fictional).
export const FOOTPRINT = {
  role: { label: "Job title", text: "Networking profile: \"Accounts assistant, paying supplier invoices\"", short: "Accounts assistant, pays invoices" },
  supplier: { label: "Suppliers", text: "Company case study names its print supplier", short: "Names the print supplier" },
  email: { label: "Email format", text: "Site lists first.last@halstead-rowe.example", short: "first.last@ address on the site" },
  badge: { label: "Badge photo", text: "\"First day!\" post showing her staff badge", short: "\"First day!\" post with her badge" },
  gym: { label: "Routine", text: "Gym check-ins at 07:30, next door to the office", short: "Gym at 07:30, next door" },
  pet: { label: "Dog's name", text: "Public posts about Biscuit, with his birthday", short: "Biscuit, and his birthday" },
  breach: { label: "Old breach", text: "Her email and password Biscuit2019! in a 2021 forum breach", short: "Biscuit2019! in a 2021 breach" },
};
export const FIXES = {
  privacy: { label: "Make personal posts friends-only", sub: "Routine and dog's name no longer public", hides: ["gym", "pet"], short: "posts private" },
  badge: { label: "Delete the badge photo", sub: "And a rule: badges stay off social media", hides: ["badge"], short: "photo gone" },
  password: { label: "Change reused passwords, turn on MFA", sub: "The breached password stops working", hides: ["breach"], short: "new password, MFA" },
  verify: { label: "Check bank changes by phone", sub: "Finance calls the supplier on a known number", breaks: ["invoice"], short: "checked by phone" },
  callback: { label: "Service desk calls staff back", sub: "No security questions over the phone", breaks: ["pretext"], short: "IT calls back" },
  doors: { label: "One badge, one person at the door", sub: "Staff challenge anyone following them in", breaks: ["tailgate"], short: "door challenge" },
  emailfmt: { label: "Remove the email format from the site", sub: "Customers will have to guess", hides: [], short: "format hidden" },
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
  return { rows, verdict, picture: mapSvg(p) };
}

// The picture (15 Dec design pass): Jess's public footprint on the left, the four attacks on the right, and a line
// from each piece to every attack that needs it. A fix either makes pieces private (their lines go) or breaks an
// attack at its last step (the attack turns green while its pieces stay public). Pure (tested): mapState.
export function mapState(picks) {
  const p = cleanPicks(MODEL, picks), hidden = new Set(p.flatMap(f => FIXES[f].hides || []));
  const attacks = {};
  for (const id of Object.keys(ATTACKS)) {
    const s = attackState(id, p);
    attacks[id] = { works: s.works, status: s.works ? "Still works" : s.breaker ? `Broken: ${FIXES[s.breaker].short}` : `Missing: ${s.gone.map(n => FOOTPRINT[n].label.toLowerCase()).join(", ")}` };
  }
  const links = Object.entries(ATTACKS).flatMap(([id, a]) => a.needs.map(n => ({ from: n, to: id, state: hidden.has(n) ? "cut" : attacks[id].works ? "live" : "quiet" })));
  return { hidden, attacks, links };
}
function mapSvg(picks) {
  const st = mapState(picks), F = Object.keys(FOOTPRINT), A = Object.keys(ATTACKS);
  const draw = tall => {
    const L = tall ? { box: [300, 352], px: 6, pw: 124, ph: 30, py: i => 12 + i * 48, ax: 184, aw: 110, ah: 54, ay: i => 22 + i * 82 }
      : { box: [640, 300], px: 12, pw: 236, ph: 34, py: i => 10 + i * 41, ax: 424, aw: 204, ah: 52, ay: i => 18 + i * 70 };
    const pc = k => L.py(F.indexOf(k)) + L.ph / 2, ac = k => L.ay(A.indexOf(k)) + L.ah / 2, x1 = L.px + L.pw, x2 = L.ax, mx = (x1 + x2) / 2;
    let b = st.links.map(l => `<path class="os-link ${l.state}" d="M${x1} ${pc(l.from)}C${mx} ${pc(l.from)} ${mx} ${ac(l.to)} ${x2} ${ac(l.to)}"/>`).join("");
    b += F.map((k, i) => { const y = L.py(i), off = st.hidden.has(k), f = FOOTPRINT[k];
      return `<g class="os-pill${off ? " gone" : ""}"><rect x="${L.px}" y="${y}" width="${L.pw}" height="${L.ph}" rx="8"/>
        <text class="os-pl" x="${L.px + 10}" y="${y + (tall ? 19 : 14)}">${esc(f.label)}</text>${tall ? "" : `<text class="os-ps" x="${L.px + 10}" y="${y + 27}">${esc(f.short)}</text>`}
        ${!off ? "" : tall ? `<g class="os-priv"><circle cx="${L.px + L.pw - 13}" cy="${y + L.ph / 2}" r="7"/><path class="os-tick" d="M${L.px + L.pw - 16.5} ${y + L.ph / 2}l2.5 2.5l4.5-5"/></g>`
          : `<g class="os-priv"><rect x="${L.px + L.pw - 62}" y="${y + L.ph / 2 - 8}" width="54" height="16" rx="8"/><text x="${L.px + L.pw - 35}" y="${y + L.ph / 2 + 3.5}" text-anchor="middle">Private</text></g>`}</g>`; }).join("");
    b += A.map((k, i) => { const y = L.ay(i), a = st.attacks[k], words = ATTACKS[k].label.split(" ");
      const title = tall ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [ATTACKS[k].label];
      return `<g class="os-atk ${a.works ? "works" : "stopped"}"><rect x="${L.ax}" y="${y}" width="${L.aw}" height="${L.ah}" rx="10"/>
        ${title.map((t, j) => `<text class="os-al" x="${L.ax + 10}" y="${y + 18 + j * 14}">${esc(t)}</text>`).join("")}
        ${tall ? "" : `<text class="os-as" x="${L.ax + 10}" y="${y + 38}">${esc(a.status)}</text>`}
        <circle class="os-dot" cx="${L.ax + L.aw - 14}" cy="${y + 14}" r="5"/></g>`; }).join("");
    return { box: L.box, body: b };
  };
  const said = A.map(k => `${ATTACKS[k].label}: ${st.attacks[k].status.toLowerCase()}`).join(". ");
  const priv = [...st.hidden].map(k => FOOTPRINT[k].label.toLowerCase());
  return pair("os-map", `What's public about Jess: ${F.filter(k => !st.hidden.has(k)).map(k => FOOTPRINT[k].text).join("; ")}.${priv.length ? ` Now private: ${priv.join(", ")}.` : ""} ${said}.`, draw(false), draw(true));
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
