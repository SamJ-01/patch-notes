
const DATA = /*__DATA__*/null;
/* ---------- device library (static/js/hw.js, inlined by build.py) ---------- */
/*__HW__*/
/* ---------- email component (static/js/mail.js, inlined by build.py) ---------- */
/*__MAIL__*/
/* ---------- service desk component: tickets and staff messages (static/js/desk.js, inlined by build.py) ---------- */
/*__DESK__*/
/* ---------- Patch, the site guide (static/js/patch.js, inlined by build.py) ---------- */
/*__PATCH__*/

/* ---------- helpers ---------- */
// Highlight search terms: match in the raw text, merge overlaps, then escape each piece (same as engine.markText).
function markText(text, terms) {
  const s = String(text ?? ""), low = s.toLowerCase(), hits = [];
  for (const t of terms) {
    const w = String(t || "").toLowerCase(); if (!w) continue;
    for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) hits.push([i, i + w.length]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  const spans = [];
  for (const h of hits) { const last = spans.at(-1); if (last && h[0] <= last[1]) last[1] = Math.max(last[1], h[1]); else spans.push([...h]); }
  let out = "", pos = 0;
  for (const [a, b] of spans) { out += esc(s.slice(pos, a)) + `<mark>${esc(s.slice(a, b))}</mark>`; pos = b; }
  return out + esc(s.slice(pos));
}
// A link to the public feedback form (a GitHub issue form), titled with the page it came from.
// A GitHub issue form gets a title naming what the feedback is about; any other form link (Google, Microsoft) is used as it is.
const feedbackHref = what => { const f = DATA.site.feedback || ""; return /^https:\/\/github\.com\//.test(f) ? `${f}&title=${encodeURIComponent("Feedback: " + what)}` : f; };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const pct = x => x == null ? "—" : (x * 100 < 1 ? (x * 100).toFixed(2) : (x * 100).toFixed(1)) + "%";
DATA.cves = DATA.kev.slice();  // replaced by the full list once data/cves.json arrives
let CVES_READY = false, CVES_FAILED = false;
// IDs the news links to are inlined, so story chips work without downloading the full list.
const CVE_IDS = new Set([...DATA.cves.map(c => c.id), ...(DATA.newsCves || [])]);
const LESSON = Object.fromEntries(DATA.lessons.map(l => [l.id, l]));
const TOPIC_NAME = id => (LESSON[id] ? LESSON[id].title.split(" & ")[0].split(" (")[0] : id);
const dateStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => dateStr(new Date());
// Contextual concept links: keep the full relationship model in data, but show only the few links relevant to this page.
function connectionPanel(entityId, kind) {
  const map = DATA.conceptMap;
  if (!LATE_READY) return `<div class="concept-slot" data-id="${esc(entityId)}" data-kind="${esc(kind)}" hidden></div>`;  // loadLate fills it in
  if (!map || !Array.isArray(map.concepts)) return "";
  const field = kind === "lesson" ? "lessonIds" : "labIds";
  const relevant = map.concepts.filter(c => (c[field] || []).includes(entityId))
    .sort((a, b) => ((a.lessonIds || []).length + (a.labIds || []).length) - ((b.lessonIds || []).length + (b.labIds || []).length))
    .slice(0, 1);
  if (!relevant.length) return "";
  const byId = Object.fromEntries(map.concepts.map(c => [c.id, c]));
  const hrefFor = c => {
    const lesson = (c.lessonIds || []).find(id => !(kind === "lesson" && id === entityId));
    if (lesson) return "#lesson-" + encodeURIComponent(lesson);
    const lab = (c.labIds || []).find(id => !(kind === "lab" && id === entityId));
    return lab ? "#lab-" + encodeURIComponent(lab) : "";
  };
  const link = c => { const href = hrefFor(c); return href ? '<a href="' + esc(href) + '">' + esc(c.name) + '</a>' : '<span>' + esc(c.name) + '</span>'; };
  return '<details class="concept-links panel">' +
    '<summary class="concept-links-head"><div><p class="eyebrow">Learning connections</p><h2>How this connects</h2></div><span class="muted">Explore ' + relevant.length + ' related ' + (relevant.length === 1 ? 'idea' : 'ideas') + '</span></summary>' +
    '<div class="concept-links-body"><div class="concept-links-grid">' + relevant.map(c => {
      const inThisActivity = new Set(relevant.map(x => x.id));
      const req = (c.relationships || []).filter(r => r.type === "requires" && byId[r.target] && !inThisActivity.has(r.target)).slice(0, 1);
      const onward = (c.relationships || []).filter(r => ["builds_on", "explains", "applied_in", "prevents", "contrasts_with"].includes(r.type) && byId[r.target]).slice(0, 1);
      return '<article class="concept-link-item"><h3>' + esc(c.name) + '</h3><p>' + esc(c.problem) + '</p>' +
        (req.length ? '<div class="concept-link-group"><b>You need first</b><ul>' + req.map(r => '<li>' + link(byId[r.target]) + '<span>' + esc(r.why) + '</span></li>').join("") + '</ul></div>' : '') +
        (onward.length ? '<div class="concept-link-group"><b>Builds towards / connects to</b><ul>' + onward.map(r => '<li>' + link(byId[r.target]) + '<span>' + esc(r.why) + '</span></li>').join("") + '</ul></div>' : '') +
        (c.scenario ? '<p class="concept-scenario"><b>Use it:</b> ' + esc(c.scenario) + '</p>' : '') +
        ((c.practice || []).length ? '<div class="concept-link-group concept-practice"><b>Try it in a mixed scenario</b><ul>' + c.practice.slice(0, 1).map(p => {
          const href = p.type === "mission" ? "#mission-" + encodeURIComponent(p.id) : p.type === "agency" ? "#agency-" + encodeURIComponent(p.id) : "";
          const label = p.type === "mission" ? "Mission" : "PATCH//AGENCY shift";
          return href ? '<li><a href="' + esc(href) + '">' + label + '</a><span>' + esc(p.why) + '</span></li>' : '';
        }).join("") + '</ul></div>' : '') + '</article>';
    }).join("") + '</div></div></details>';
}
const dayNumber = () => Math.floor(new Date(todayStr() + "T00:00:00Z").getTime() / 864e5);
function ago(iso) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  return h < 36 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

// Heavy bodies load when first opened (build.py split_bodies): a lesson's text, a lab's evidence or simulator, a mission's
// script, a shift's alerts and logs, a PBQ (data/full/<kind>/<id>.json), and an exam's question text (data/full/questions/<cert>.json).
// They're merged into the light copies already in DATA, so every map and reference to them stays valid. Offline,
// anything opened before comes from the service worker's copy.
const FULL = {};
const ALL_CERTS = DATA.certs || [], ALL_PATHS = DATA.paths || [];  // every version; DATA.certs and DATA.paths hold the chosen ones (03-progress)
const getJson = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); });
// Each file is fetched once; one that failed (no connection) is tried again next time it's needed.
const once = (name, load) => (FULL[name] ||= load().catch(e => { delete FULL[name]; throw e; }));
const fetchFull = name => once(name, () => getJson(`data/full/${name}.json`));
function loadFull(kind, obj) {
  if (!obj || !obj._lazy) return Promise.resolve(obj);
  return fetchFull(kind + "/" + obj.id).then(full => {
    // A PBQ shared by two versions of an exam keeps each version's own objectives.
    if (obj._lazy) { Object.assign(obj, full, obj.objectives ? { objectives: obj.objectives } : {}); delete obj._lazy; }
    return obj;
  });
}
// The glossary's explanations and the concept map, fetched just after the first page is drawn (09-shell) and merged in.
let LATE_READY = false;
const loadLate = () => LATE_READY ? Promise.resolve() : fetchFull("late").then(late => {
  if (LATE_READY) return;
  DATA.glossary.concat(GL_TERMS).forEach(g => Object.assign(g, late.glossary[g.id]));
  DATA.conceptMap = late.conceptMap; LATE_READY = true;
  document.querySelectorAll(".concept-slot").forEach(el => { el.outerHTML = connectionPanel(el.dataset.id, el.dataset.kind); });
});
function loadQuestions(c) {
  if (!c || !c._qlazy) return Promise.resolve(c);
  // A newer version of an exam uses the older one's questions too, under its own objectives (build.load_certs).
  const base = c.version && c.version.of !== c.id ? ALL_CERTS.find(x => x.id === c.version.of) : null;
  return once("bank/" + c.id, () => Promise.all([fetchFull("questions/" + c.id), loadQuestions(base)]).then(([full]) => {
    const byId = Object.fromEntries(c.questions.map(q => [q.id, q]));
    for (const q of [...(base ? base.questions : []), ...full]) if (byId[q.id]) Object.assign(byId[q.id], q, { objective: byId[q.id].objective });
    delete c._qlazy; return c;
  }));
}
const lazyFailHtml = what => `<div class="empty">Couldn't load ${what}. If you're offline, it works offline once you've opened it with a connection.</div>`;

