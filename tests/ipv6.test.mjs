import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, compress, steps, kind, macFrom, parts, read, EXAMPLES, SDN, sdnSvg } from "../static/js/explore/ipv6.js";

const G = s => parse(s).groups;

test("parses full, shortened, zoned and prefixed addresses", () => {
  assert.deepEqual(G("2001:db8:4a1:10::25"), ["2001", "0db8", "04a1", "0010", "0000", "0000", "0000", "0025"]);
  assert.deepEqual(G("::1"), ["0000", "0000", "0000", "0000", "0000", "0000", "0000", "0001"]);
  assert.deepEqual(G("::"), Array(8).fill("0000"));
  assert.deepEqual(G("fe80::"), ["fe80", ...Array(7).fill("0000")]);
  const z = parse("FE80::5EFE:2C1A:9B3F:4D21%12");
  assert.equal(z.zone, "12"); assert.equal(z.groups[0], "fe80");
  assert.equal(parse("2001:db8::/48").prefix, 48); assert.equal(parse("2001:db8::").prefix, 64); assert.equal(parse("2001:db8::").givenPrefix, false);
});

test("mistakes are explained, never guessed at", () => {
  for (const [bad, error] of [["2001:db8::1::2", "double"], ["2001:db8:12345::1", "long"], ["2001:db8::g1", "char"], ["1:2:3:4:5:6:7", "count"],
    ["1:2:3:4:5:6:7:8:9", "count"], ["1:2:3:4::5:6:7:8", "many"], [":1:2:3:4:5:6:7", "single"], ["1:::2", "colons"], ["::ffff:192.0.2.1", "ipv4"],
    ["2001:db8::/129", "prefix"], ["fe80::1%", "zone"], ["", "empty"]]) {
    const r = parse(bad);
    assert.equal(r.error, error, bad); assert.ok(r.text.length > 10, bad); assert.equal(r.groups, undefined, bad);
  }
});

test("shortest form follows RFC 5952", () => {
  assert.equal(compress(G("2001:0db8:0000:0000:0000:ff00:0042:8329")), "2001:db8::ff00:42:8329");
  assert.equal(compress(G("2001:db8:0:1:0:0:0:1")), "2001:db8:0:1::1", "the longest run wins");
  assert.equal(compress(G("2001:db8:0:0:1:0:0:1")), "2001:db8::1:0:0:1", "the first of two equal runs");
  assert.equal(compress(G("2001:db8:0:1:1:1:1:1")), "2001:db8:0:1:1:1:1:1", "a single zero group stays 0");
  assert.equal(compress(G("::")), "::"); assert.equal(compress(G("::1")), "::1"); assert.equal(compress(G("fe80::")), "fe80::");
  for (const x of EXAMPLES) { const p = parse(x.addr); if (p.groups) assert.deepEqual(parse(compress(p.groups)).groups, p.groups, `${x.addr} survives a round trip`); }
});

test("shortening is shown step by step, ending on the shortest form", () => {
  const s = steps(G("2001:0db8:04a1:0010:0000:0000:0000:0025"));
  assert.deepEqual(s.map(x => x.text), ["2001:0db8:04a1:0010:0000:0000:0000:0025", "2001:db8:4a1:10:0:0:0:25", "2001:db8:4a1:10::25"]);
  assert.equal(steps(G("2001:db8:1:2:3:4:5:6")).length, 2);
  assert.equal(steps(G("2001:1db8:1111:2222:3333:4444:5555:6666")).length, 1, "nothing to shorten");
});

test("names each kind of address", () => {
  const k = s => kind(G(s)).id;
  assert.equal(k("2001:db8::1"), "documentation"); assert.equal(k("2a00:1450::1"), "global"); assert.equal(k("fe80::1"), "link-local");
  assert.equal(k("febf::1"), "link-local"); assert.equal(k("fec0::1"), "other"); assert.equal(k("fd12:3456::10"), "ula"); assert.equal(k("fc00::1"), "ula");
  assert.equal(k("ff02::1"), "multicast"); assert.equal(k("::1"), "loopback"); assert.equal(k("::"), "unspecified"); assert.equal(k("4000::1"), "other");
});

test("an EUI-64 interface ID gives back its MAC address, a random one doesn't", () => {
  assert.equal(macFrom(G("2001:db8:4a1:10:21a:2bff:fe3c:4d5e")), "00-1a-2b-3c-4d-5e");
  assert.equal(macFrom(G("fe80::a00:27ff:fe4e:66a1")), "08-00-27-4e-66-a1");
  assert.equal(macFrom(G("fe80::5efe:2c1a:9b3f:4d21")), null);
});

test("the prefix splits the groups into network and interface", () => {
  assert.deepEqual(parts(G("2001:db8::1"), 64).map(x => x.part), ["net", "net", "net", "net", "host", "host", "host", "host"]);
  assert.deepEqual(parts(G("2001:db8::1"), 56).map(x => x.part), ["net", "net", "net", "split", "host", "host", "host", "host"]);
  assert.ok(read("2001:db8::1/48").parts.filter(x => x.part === "net").length === 3);
});

test("every example reads, except the broken one, which says why", () => {
  for (const x of EXAMPLES) {
    const r = read(x.addr);
    if (x.label === "Broken") { assert.equal(r.error, "double"); continue; }
    assert.ok(r.short && r.kind && r.steps.length, x.addr);
    const ip = r.groups.map(g => parseInt(g, 16));
    assert.ok(ip[0] === 0x2001 && ip[1] === 0x0db8 || ["link-local", "ula", "multicast", "loopback"].includes(r.kind.id), `${x.addr} is a documentation or local address`);
  }
});

test("SDN: one place to change a rule instead of one per device, both drawn", () => {
  assert.equal(SDN.old.changes, 3); assert.equal(SDN.sdn.changes, 1);
  for (const m of ["old", "sdn"]) { const s = sdnSvg(m); assert.match(s, /role="img"/); assert.equal((s.match(/hw-k-switch/g) || []).length, 3, "three switches in the house drawing"); assert.equal((s.match(/v6-traffic/g) || []).length, 1, "traffic still flows"); }
  assert.equal((sdnSvg("sdn").match(/hw-k-server/g) || []).length, 1, "one controller");
  assert.equal((sdnSvg("sdn").match(/class="v6-chip"/g) || []).length, 0, "switches keep no control chip under SDN");
  assert.equal((sdnSvg("old").match(/class="v6-chip"/g) || []).length, 3, "a control chip inside each switch");
  assert.equal((sdnSvg("old").match(/v6-signin/g) || []).length, 3, "three sign-ins");
  assert.doesNotMatch(sdnSvg("old") + sdnSvg("sdn"), /<animate/, "CSS animation only (compat)");
});
