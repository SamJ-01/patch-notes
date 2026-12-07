import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const root = new URL("../site/", import.meta.url).pathname;
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require("playwright"); } catch { return require(execSync("npm root -g").toString().trim() + "/playwright"); } })();
const types = { ".html":"text/html", ".js":"text/javascript", ".json":"application/json", ".css":"text/css", ".webp":"image/webp", ".svg":"image/svg+xml" };
const server = createServer((q,r) => { let f=join(root,normalize(decodeURIComponent(q.url.split("?")[0]))); if(f.endsWith("/")) f+="index.html"; if(!existsSync(f)){r.writeHead(404);return r.end();} r.writeHead(200,{"content-type":types[extname(f)]||"application/octet-stream"});r.end(readFileSync(f)); }).listen(0);
const base = "http://localhost:"+server.address().port+"/";
const exe = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/Applications/Chromium.app/Contents/MacOS/Chromium"].find(existsSync);
const browser = await chromium.launch(exe ? {executablePath:exe} : {});
const errors=[];
const paths=JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
const progressed={xp:0,done:{},missions:{},agency:{},
 paths:Object.fromEntries(paths.filter(p=>p.tool).map(p=>[p.id,"2026-12-01"])),
 labs:Object.fromEntries(paths.filter(p=>p.tool).flatMap(p=>(p.steps||[]).filter(s=>s.type==="lab").map(s=>[s.id,"2026-12-01"])))};
for (const [width,theme] of [[1280,"dark"],[390,"light"]]) {
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
 page.on("pageerror",e=>errors.push(width+" page error: "+e.message));
 page.on("response",r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(width+" HTTP "+r.status()+" "+r.url());});
 await page.addInitScript(([t,pr])=>{localStorage.setItem("pn-theme",t);localStorage.setItem("patch-notes-progress",JSON.stringify(pr));},[theme,progressed]);
 for (const route of [
  "#lesson-networking","#lesson-wireless","#lab-subnetting","#lab-vlans","#lab-slow-network","#lab-wifi-survey",
  "#lesson-computer-anatomy","#lesson-linux","#lesson-identity","#lesson-phishing","#lesson-cloud","#lesson-web-sqli",
  "#lesson-risk","#lesson-ai-security","#lesson-iot-ot","#lab-finding-the-server","#lab-scope-roe","#lab-talk-to-the-api","#lab-vm-or-cloud","#lab-cvss-builder","#lab-win-ps-events","#lab-tool-py-run","#lab-open-bucket","#lab-sqli-shop"
]) {
  await page.goto(base+route); await page.waitForTimeout(180);
  const state=await page.evaluate(()=>({panels:document.querySelectorAll("main .concept-links").length, text:document.querySelector("main .concept-links")?.innerText||"", overflow:document.documentElement.scrollWidth-innerWidth, data:!!DATA.conceptMap}));
  if(!state.data) errors.push(route+" conceptMap missing from client data");
  if(state.panels!==1) errors.push(route+" expected one concept panel, found "+state.panels);
  if(!state.text.includes("How this connects")) errors.push(route+" panel heading missing");
  if(state.overflow>0) errors.push(route+" horizontal overflow "+state.overflow+"px at "+width);
  const links=await page.locator("main .concept-links a").count();
  if(!links) errors.push(route+" panel has no working internal links");
  if(route==="#lab-subnetting" && !(await page.locator('main .concept-links a[href="#mission-dhcp"]').count())) errors.push(route+" does not link the addressing concept to its DHCP mission");
  if(route==="#lesson-identity" && !(await page.locator('main .concept-links a[href="#agency-shift-02"]').count())) errors.push(route+" does not link identity learning to the integrated MFA/mailbox shift");
 }
 await page.close();
}
await browser.close();server.close();
if(errors.length){console.error(errors.join("\n"));process.exit(1);}
console.log("Concept panel browser checks passed: 24 lesson/lab pages across networking, security, operating systems, cloud and IT support × desktop dark and mobile light; panels, links, data and overflow.");
