// The network builder's step-by-step course (static/js/net/course.js): it can be finished from an empty canvas with
// each step's own action, every step's check is false until that step is done, and the content is complete.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../static/js/net/model.js";
import { createCli } from "../static/js/labs/vlan.js";
import { COURSE, STEPS, freePort } from "../static/js/net/course.js";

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
