// The subnetting lab's failsafes (13 Dec, lab depth standard rule 4): a malformed answer is explained and never marked,
// and a wrong answer says what it most likely mixed up, without repeating the answer.
import test from "node:test";
import assert from "node:assert/strict";
import { makeQuestion, check, formatProblem, mistake, subnetInfo, QTYPES } from "../static/js/labs/subnet.js";

const q = (type, ip, prefix) => ({ type, ip, prefix, q: QTYPES[type], answer: String(subnetInfo(ip, prefix)[type]) });

test("malformed answers are explained, well-formed ones are not", () => {
  const net = q("network", "192.168.10.77", 26);
  for (const bad of ["192.168.10", "192.168.10.256", "abc", "192.168.10.64/26"]) assert.ok(formatProblem(net, bad), bad);
  for (const ok of ["192.168.10.64", "10.0.0.0", " 192.168.10.0 "]) assert.equal(formatProblem(net, ok), null, ok);
  assert.match(formatProblem(q("mask", "10.1.2.3", 26), "/26"), /prefix/);
  assert.ok(formatProblem(q("hosts", "10.1.2.3", 26), "sixty"));
  assert.equal(formatProblem(q("hosts", "10.1.2.3", 26), "62"), null);
  const needs = { type: "needs", n: 50, prefix: 26, answer: "/26" };
  assert.ok(formatProblem(needs, "255.255.255.192"));
  assert.ok(formatProblem(needs, "/40"));
  assert.equal(formatProblem(needs, "26"), null);
});

test("common slips are named", () => {
  const i = subnetInfo("192.168.10.77", 26);  // network .64, broadcast .127
  assert.match(mistake(q("network", "192.168.10.77", 26), i.broadcast), /broadcast address/);
  assert.match(mistake(q("network", "192.168.10.77", 26), i.first), /first usable host/);
  assert.match(mistake(q("network", "192.168.10.77", 26), "192.168.10.77"), /address you were given/);
  assert.match(mistake(q("network", "192.168.10.77", 26), "192.168.10.0"), /\/24/);
  assert.match(mistake(q("network", "192.168.10.77", 26), "192.168.10.128"), /neighbouring block/);
  assert.match(mistake(q("broadcast", "192.168.10.77", 26), i.last), /last usable host/);
  assert.match(mistake(q("first", "192.168.10.77", 26), i.network), /network address/);
  assert.match(mistake(q("last", "192.168.10.77", 26), i.broadcast), /broadcast address/);
  assert.match(mistake(q("hosts", "192.168.10.77", 26), "64"), /network and broadcast/);
  assert.match(mistake(q("hosts", "192.168.10.77", 26), "63"), /two, not one/);
  assert.match(mistake(q("mask", "192.168.10.77", 26), "255.255.255.128"), /\/25/);
  assert.match(mistake(q("mask", "192.168.10.77", 26), "0.0.0.63"), /wildcard/);
  const needs = { type: "needs", n: 50, prefix: 26, answer: "/26" };
  assert.match(mistake(needs, "/27"), /only 30/);
  assert.match(mistake(needs, "/24"), /isn't the smallest/);
});

test("mistake() is quiet on right answers and malformed ones, and never gives the answer away", () => {
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const x = makeQuestion(rng);
    assert.equal(mistake(x, x.answer), null);
    assert.equal(mistake(x, "not an answer"), null);
    if (x.ip) for (const field of ["network", "broadcast", "first", "last"]) {
      const v = subnetInfo(x.ip, x.prefix)[field];
      if (check(x, v)) continue;
      const m = mistake(x, v);
      if (m) assert.ok(!m.includes(x.answer), `${m} gives away ${x.answer}`);
    }
  }
});
