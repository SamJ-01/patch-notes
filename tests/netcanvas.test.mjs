// Tests for the network builder's canvas (14 Dec): link lights at each cable end (net/view.js linkLights), the
// builder drawing (`pro`), and the view maths behind fit, zoom and pan (netbuilder.js fitBox/zoomAt/panBy), plus the
// keyboard shortcuts staying clear of the site's own keys.
// Run with:  node --test tests/netcanvas.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expand, fitBox, zoomAt, panBy, zoomPercent, KEYS, MIN_FIT, ZOOM_LIMITS, W, H } from "../static/js/labs/netbuilder.js";
import * as V from "../static/js/net/view.js";
import * as M from "../static/js/net/model.js";

const lab = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).find(l => l.id === "network-builder");
const scenario = id => expand(lab.scenarios.find(s => s.id === id).network);
const linkOf = (topo, a, pa) => topo.links.find(l => (l.a[0] === a && l.a[1] === pa) || (l.b[0] === a && l.b[1] === pa));
const lightAt = (topo, l, id, port) => { const L = V.linkLights(topo, l); return l.a[0] === id && l.a[1] === port ? L.a : L.b; };

test("link lights: green when up, amber only at the STP alternate end, red at both ends when a port is shut down", () => {
  const { topo } = scenario("redundant");
  const alt = linkOf(topo, "S3", "Gi0/2");
  assert.equal(lightAt(topo, alt, "S3", "Gi0/2"), "blocked", "S3 Gi0/2 is the alternate port");
  const far = alt.a[0] === "S3" ? alt.b : alt.a;
  assert.equal(lightAt(topo, alt, ...far), "up", "the other end of a blocked link still has link");
  const pcLink = topo.links.find(l => topo.devices[l.a[0]].kind === "pc" || topo.devices[l.b[0]].kind === "pc");
  assert.deepEqual(V.linkLights(topo, pcLink), { a: "up", b: "up" });
  topo.devices.S1.ports["Gi0/2"].shutdown = true;
  assert.deepEqual(V.linkLights(topo, linkOf(topo, "S1", "Gi0/2")), { a: "down", b: "down" });
  assert.equal(lightAt(topo, alt, "S3", "Gi0/2"), "up", "with the uplink shut down, the alternate forwards again");
});

test("link lights: an err-disabled port (BPDU Guard) is red at both ends", () => {
  const { topo } = scenario("bpdu-guard");
  assert.deepEqual(V.linkLights(topo, linkOf(topo, "S1", "Fa0/2")), { a: "down", b: "down" });
});

test("the builder drawing has a grid, a light and port name at both ends of every cable, and no glowing platform", () => {
  const { topo, layout } = scenario("redundant");
  const svg = V.svg(topo, { layout, width: W, height: H, interactive: true, pro: true, selected: "S1" });
  assert.match(svg, /class="netview pro"/);
  assert.match(svg, /<pattern id="nv-grid"/);
  assert.equal((svg.match(/class="nv-led /g) || []).length, topo.links.length * 2);
  assert.match(svg, />NIC<\/text>/, "a PC's end is named too");
  assert.match(svg, /nv-led blocked/);
  assert.doesNotMatch(svg, /nv-ring|nv-pool/);
  // The VLAN labs draw as before: no grid, no lights.
  const plain = V.svg(topo, { layout, width: W, height: H });
  assert.doesNotMatch(plain, /nv-grid|nv-led/);
  assert.match(plain, /nv-ring/);
});

test("fit frames every device with room for its labels, never closer than MIN_FIT wide, at the canvas's shape", () => {
  assert.deepEqual(fitBox([]), [0, 0, W, H]);
  const one = fitBox([[450, 300]]);
  assert.equal(one[2], MIN_FIT); assert.ok(Math.abs(one[2] / one[3] - W / H) < 0.01);
  assert.ok(one[0] < 450 && one[0] + one[2] > 450);
  const pts = [[60, 50], [840, 560], [300, 300]], b = fitBox(pts);
  for (const [x, y] of pts) { assert.ok(x - 80 >= b[0] - 1 && x + 80 <= b[0] + b[2] + 1, `x ${x}`); assert.ok(y - 70 >= b[1] - 1 && y + 84 <= b[1] + b[3] + 1, `y ${y}`); }
  assert.ok(Math.abs(b[2] / b[3] - W / H) < 0.01);
});

test("zooming keeps the point under the pointer still and stays within limits", () => {
  const vb = [0, 0, W, H], z = zoomAt(vb, 2, 300, 200);
  assert.equal(z[2], W / 2);
  // 300,200 sits at the same fraction of the view before and after
  assert.ok(Math.abs((300 - z[0]) / z[2] - 300 / W) < 1e-3 && Math.abs((200 - z[1]) / z[3] - 200 / H) < 1e-3);
  assert.equal(zoomPercent(z), 200);
  let v = vb; for (let i = 0; i < 40; i++) v = zoomAt(v, 1.25); assert.equal(v[2], ZOOM_LIMITS[0]);
  v = vb; for (let i = 0; i < 40; i++) v = zoomAt(v, 0.8); assert.equal(v[2], ZOOM_LIMITS[1]);
});

test("panning moves the view but keeps its centre over the floor", () => {
  assert.deepEqual(panBy([0, 0, 600, 400], 50, -20), [50, -20, 600, 400]);
  const far = panBy([0, 0, 600, 400], 5000, 5000);
  assert.equal(far[0] + far[2] / 2, W); assert.equal(far[1] + far[3] / 2, H);
});

test("shortcuts avoid the site's own keys (digits, / and ?)", () => {
  for (const [k, v] of Object.entries(KEYS)) assert.doesNotMatch(v, /^[0-9/?]$/, k);
  const builder = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  assert.match(builder, /aria-keyshortcuts/);
  assert.match(builder, /id="nb-redo"/);
});
