// The opening pictures of three command-line labs (static/js/labs/toolpics.js) say what the shell says.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import * as PIC from "../static/js/labs/toolpics.js";
import { vpnMapPhone } from "../static/js/explainers.js";
const LABS = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")), lab = id => LABS.find(l => l.id === id);
const label = s => s.match(/aria-label="([^"]*)"/)[1];

test("permissions: a screen shows the file only for someone with r (it used to say read was removed while r was lit)", () => {
  const before = PIC.perms("rw-r--r--"), after = PIC.perms("rw-r-----"), locks = s => s.split('class="tl-lock"').length - 1;
  assert.equal(locks(before), 0); assert.equal(locks(after), 1);
  assert.match(label(before), /everyone else can read it/); assert.match(label(after), /everyone else cannot read it/);
  assert.equal(locks(PIC.perms("---------")), 3);
  assert.doesNotMatch(PIC.perms('"><script>'), /<script>/);
  assert.equal(lab("tool-perms").tasks[0].check.mode.mode, "rw-r-----");
});
test("pipe: the lines drawn are the lab's log, and the count is the real one, shown only once run", () => {
  const log = lab("tool-pipe").fs["/var/log/auth.log"].content.split("\n").map(l => l.match(/(Failed|Accepted)/)[1]), svg = PIC.pipe(true);
  assert.deepEqual([...svg.matchAll(/tl-row (?:yes|no)"[^>]*>(\w+)</g)].map(m => m[1]), log);
  const n = log.filter(w => w === "Failed").length;
  assert.equal(n, lab("tool-pipe").tasks[0].check.pipedCount);
  assert.equal(svg.split('class="tl-slip"').length - 1, n); assert.match(svg, new RegExp(`tl-count on"[^>]*>${n}<`));
  assert.doesNotMatch(PIC.pipe(false), />4</);
});
test("address: nothing is known until ipconfig runs, then it matches the lab's own answer", () => {
  assert.doesNotMatch(PIC.address(false), /192\.168/);
  for (const ip of ["192.168.1.50", "192.168.1.1"]) { assert.ok(PIC.address(true).includes(ip)); assert.ok(lab("win-ip").tasks[0].found.includes(ip)); }
});
test("the VLAN labs' phone layout places every device once, inside its frame, with no two on top of each other", () => {
  for (const id of ["vlans", "intervlan"]) {
    const l = lab(id), at = Object.entries(l.layoutPhone);
    assert.deepEqual(Object.keys(l.layoutPhone).sort(), Object.keys(l.layout).sort(), id);
    for (const [d, [x, y]] of at) { assert.ok(x >= 44 && x <= 316 && y >= 30 && y <= 440, `${id} ${d}`);
      for (const [e, [u, v]] of at) assert.ok(d === e || Math.abs(x - u) >= 88 || Math.abs(y - v) >= 80, `${id} ${d} over ${e}`); }
  }
});
test("the VPN map has its own crop on a phone, with larger names", () => {
  const src = readFileSync(new URL("../static/js/explainers.js", import.meta.url), "utf8"), map = src.slice(src.indexOf('<svg viewBox="0 0 760 551"'), src.indexOf("</svg>", src.indexOf('<svg viewBox="0 0 760 551"')) + 6), p = vpnMapPhone(map);
  assert.match(p, /viewBox="196 50 552 500"/); assert.doesNotMatch(p, /NORTH SEA|Ireland/);
  assert.equal(p.split("scale(1.42)").length - 1, p.split('class="vpn-chip').length - 1, "every name is enlarged");
});
