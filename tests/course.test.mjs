// The network builder's step-by-step course (static/js/net/course.js): it can be finished from an empty canvas with
// each step's own action, every step's check is false until that step is done, and the content is complete.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../static/js/net/model.js";
import { createCli } from "../static/js/labs/vlan.js";
import { COURSE, STEPS, freePort } from "../static/js/net/course.js";
import { readFileSync } from "node:fs";

function sandbox() {
  const topo = { devices: {}, links: [] }, cli = createCli(topo);
  const prefix = { pc: "PC", switch: "S", router: "R" };
  const ctx = {
    topo, get ran() { return cli.ran; }, pings: [],
    add: kind => { const id = M.nextId(topo, prefix[kind]); topo.devices[id] = kind === "pc" ? M.makePc() : kind === "switch" ? M.makeSwitch() : M.makeRouter(); return id; },
    connect: (a, b) => { M.connect(topo, a, b, freePort(topo, a), freePort(topo, b)); },
    type: (dev, line) => cli.exec(dev, line),
    prompt: dev => cli.prompt(dev),
    dhcp: (pc, on) => { topo.devices[pc].dhcp = on; if (on) M.dhcpLease(topo, pc); },
  };
  return { topo, cli, ctx };
}

test("the whole course can be finished from an empty canvas, one step's action at a time", () => {
  const { cli, ctx } = sandbox();
  for (const [n, st] of STEPS.entries()) {
    const start = cli.pings.length;
    const view = () => ({ ...ctx, ran: cli.ran, pings: cli.pings.slice(start) });
    assert.equal(st.check(view()), false, `step ${n + 1} (${st.id}) is already done before its action`);
    st.act(view());
    assert.equal(st.check(view()), true, `step ${n + 1} (${st.id}) isn't done by its own action`);
  }
});

test("each step has text, a why and three hints, and ids are unique", () => {
  assert.ok(COURSE.length >= 5);
  for (const chapter of COURSE) assert.ok(chapter.intro && chapter.intro.length > 25, chapter.title);
  assert.equal(new Set(STEPS.map(s => s.id)).size, STEPS.length);
  for (const s of STEPS) {
    assert.ok(s.text.length > 15 && s.why.length > 30, s.id);
    assert.equal(s.hints.length, 3, s.id);
    for (const h of [s.text, s.why, ...s.hints]) assert.ok(!h.includes("—"), `${s.id}: no em dashes`);
  }
});

test("freePort picks the next empty port, and a PC has only one", () => {
  const { topo, ctx } = sandbox();
  const sw = ctx.add("switch"), a = ctx.add("pc"), b = ctx.add("pc");
  ctx.connect(a, sw); ctx.connect(b, sw);
  assert.deepEqual(topo.links.map(l => l.b[1]), ["Fa0/1", "Fa0/2"]);
  assert.equal(freePort(topo, a), null);
});

test("Network Engineer journey uses the builder as its foundation, then deepens each layer", () => {
  const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
  const path = paths.find(item => item.id === "network-engineer");
  const ids = path.steps.map(step => `${step.type}:${step.id}`);
  assert.deepEqual(ids.slice(0, 2), ["lesson:networking", "course:network-builder"]);
  for (const [before, after] of [
    ["course:network-builder", "lab:cable-wiring"],
    ["lab:cable-wiring", "lab:bits-on-the-wire"],
    ["lab:topologies", "lab:subnetting"],
    ["lab:subnetting", "mission:dhcp"],
    ["mission:dhcp", "mission:dns"],
    ["mission:dns", "lab:finding-the-server"],
    ["lab:finding-the-server", "lab:one-request"],
    ["lab:one-request", "lab:tcp-handshake"],
    ["lesson:network-modern", "lab:zero-trust-decision"],
    ["lesson:network-ops", "lab:slow-network"],
    ["lab:slow-network", "lab:change-broke-it"]
  ]) assert.ok(ids.indexOf(before) < ids.indexOf(after), `${before} must precede ${after}`);
  assert.equal(new Set(ids).size, ids.length, "the career route should not repeat an activity");
  assert.equal(path.steps.at(-1).id, "change-broke-it", "finish on an integrated diagnostic case");
});

test("the Network Engineer path advances on completion of the guided course, not optional free-build goals", () => {
  const builder = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  const progress = readFileSync(new URL("../src/app/03-progress.js", import.meta.url), "utf8");
  assert.match(builder, /COURSE_DONE_KEY = "pn-nb-course-complete-v2"/);
  assert.match(builder, /localStorage\.setItem\(COURSE_DONE_KEY, "1"\)/);
  assert.match(builder, /localStorage\.removeItem\(COURSE_DONE_KEY\)/);
  assert.match(progress, /st\.type === "course"[\s\S]*?localStorage\.getItem\("pn-nb-course-complete-v2"\) === "1"/);
});


test("the VLAN finish explains the gateway dependency and the course returns to its owning path", () => {
  const vlan = COURSE.find(c => c.title === "Split the network: VLANs").steps.find(s => s.id === "cut-off");
  assert.match(vlan.why, /separate broadcast domains/);
  assert.match(vlan.why, /gateway on a router or Layer 3 switch/);
  const builder = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  assert.match(builder, /href="\$\{esc\(backHref\)\}"/);
  assert.match(builder, /Return to \$\{esc\(backLabel\)\}/);
});

test("the Network Builder simplification note describes the implemented teaching models", () => {
  const labs = JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8"));
  const note = labs.find(l => l.id === "network-builder").simplification;
  for (const term of ["spanning-tree", "MAC-table", "ARP caches", "DHCP Snooping", "BPDU Guard", "does not animate individual Ethernet frames", "no DHCP relay"]) assert.ok(note.includes(term), term);
  assert.ok(!note.includes("MAC address tables and ARP caches aren't modelled"));
});


test("first Network Builder step points to the actual toolbar and highlights Add PC", () => {
  const first = STEPS[0];
  assert.equal(first.id, "add-pc");
  assert.match(first.text, /Add PC in the toolbar directly below this guide/);
  assert.match(first.hints[0], /toolbar directly below this guide/);
  const builder = readFileSync(new URL("../static/js/labs/netbuilder.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/site.css", import.meta.url), "utf8");
  assert.match(builder, /nb-first-pc.*course\.i === 0.*Object\.keys\(topo\.devices\)\.length/);
  assert.match(builder, /Your network starts here/);
  assert.match(builder, /Select <strong>Add PC<\/strong> in the toolbar above/);
  assert.match(css, /\.nb-first-pc \.nb-toolbar \[data-add="pc"\]/);
  assert.match(css, /prefers-reduced-motion: reduce[^}]*nb-first-pc/s);
});
