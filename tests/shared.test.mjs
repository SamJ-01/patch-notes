// Shared responsibility (static/js/shared.js) and the address-class ruler (static/js/labs/subnet.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYERS, MODELS, owner, yours, patchesOs } from "../static/js/shared.js";
import { CLASS_BANDS, classMarker, ipToInt, ipClass } from "../static/js/labs/subnet.js";

test("the line moves up the stack from on-premises to SaaS, and your data never moves", () => {
  assert.deepEqual(MODELS.map(m => yours(m.id).length), [9, 5, 3, 2]);
  for (const m of MODELS) { assert.equal(owner(m.id, "Your data"), "you"); assert.equal(owner(m.id, "Accounts and access"), "you"); }
  assert.equal(owner("saas", "Physical data centre"), "provider");
  assert.equal(owner("onprem", "Physical data centre"), "you");
  assert.deepEqual([patchesOs("onprem"), patchesOs("iaas"), patchesOs("paas"), patchesOs("saas")], ["You do", "You do", "The provider does", "The provider does"]);
  assert.equal(LAYERS.length, 9);
});

test("the class bands cover 0 to 255 with no gaps, agree with ipClass, and the marker sits in the right band", () => {
  let next = 0;
  for (const [, f, t] of CLASS_BANDS) { assert.equal(f, next); next = t + 1; }
  assert.equal(next, 256);
  for (const ip of ["10.0.0.1", "127.0.0.1", "172.16.5.4", "192.168.1.1", "224.0.0.22", "250.1.1.1"]) {
    const a = ipToInt(ip), first = a >>> 24, band = CLASS_BANDS.find(([, f, t]) => first >= f && first <= t);
    assert.equal(band[0], ipClass(a).cls, ip);
    const pct = classMarker(a);
    assert.ok(pct >= band[1] / 256 * 100 && pct <= (band[2] + 1) / 256 * 100, ip);
  }
});
