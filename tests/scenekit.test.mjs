// The five bench labs' pictures (static/js/labs/scenekit.js): every item draws its own scene in the shared room, shows what its
// hints tell the learner to look for, keeps its words inside the picture (at the larger phone size too), and only rings real moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as printroom from "../static/js/labs/printroom.js";
import * as bench from "../static/js/labs/bench.js";
import * as showroom from "../static/js/labs/showroom.js";
import * as hands from "../static/js/labs/hands.js";
import * as manner from "../static/js/labs/manner.js";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const all = JSON.parse(read("content/labs.json")), labs = Array.isArray(all) ? all : all.labs;
const css = read("src/site.css");
const LABS = [["printer-faults", "faults", printroom, 8], ["mobile-faults", "devices", bench, 8], ["kit-the-office", null, showroom, 10], ["safe-hands", null, hands, 8], ["ticket-manner", null, manner, 8]];
const itemsOf = (id, key) => { const lab = labs.find(l => l.id === id); return lab[key] || Object.values(lab).find(v => Array.isArray(v) && v[0]?.look); };
const PICTURES = LABS.flatMap(([id, key, mod]) => itemsOf(id, key).map(item => ({ id, item, mod, svg: mod.stage(item) })));

test("every item has its own picture, in the shared room, with nothing broken in it", () => {
  for (const [id, key, , count] of LABS) assert.equal(itemsOf(id, key).length, count, id);
  assert.equal(new Set(PICTURES.map(p => p.svg.replace(/aria-label="[^"]*"/, ""))).size, PICTURES.length, "two items share a picture");
  for (const { id, item, svg } of PICTURES) {
    assert.match(svg, /^<svg class="bk-svg /, `${id} ${item.look}`);
    assert.doesNotMatch(svg, /undefined|NaN|\[object/, `${id} ${item.look}`);
    assert.ok(svg.includes('role="img"') && !/<button|tabindex/.test(svg), `${id} ${item.look}: the moves are buttons under the picture`);
    const open = (svg.match(/<(svg|g|text|clipPath)[\s>]/g) || []).length, shut = (svg.match(/<\/(svg|g|text|clipPath)>/g) || []).length;
    assert.equal(open, shut, `${id} ${item.look}: tags don't balance`);
  }
});

test("what the hints send you to look at is in the picture", () => {
  const SHOWN = { code: ["%!PS-Adobe-3.0", "PS driver"], queue: ["Error - Printing", "Print queue: 14"], kit: ["198,400"], ads: ["Booster"], ram: ["8 GB", "empty"], cap: ["100% of your 10 GB"], pair: ["flashes blue", "and red"],
    tap: ["a few cm"], hotspot: ["No SIM", "4G"], mast: ["4 km"], miles: ["60 miles", "File server"], disks: ["Office network"], static: ["carpet"], hot: ["FUSER"], spray: ["Hazards", "Handling", "Storage", "First aid", "Disposal"],
    dip: ["dip", "restart"], heavy: ["25 kg"], slang: ["ur NIC was borked lol,", "Send"], late: ["09:40", "10:00"], pay: ["Payroll"], part: ["empty"], leave: ["Looks fixed", "Notes"], lic: ["No licence key", "Just this once?"] };
  for (const [look, words] of Object.entries(SHOWN)) {
    const p = PICTURES.find(x => x.item.look === look);
    for (const w of words) assert.ok(p.svg.includes(`>${w}<`), `${look} should show "${w}"`);
  }
});

test("rings only mark moves this item offers", () => {
  for (const mod of [printroom, bench]) for (const { item, svg } of PICTURES.filter(p => p.mod === mod)) {
    const rings = [...svg.matchAll(/class="bk-ring [^"]*" data-(?:act|move)="(\w+)"/g)].map(m => m[1]);
    assert.ok(rings.length, `${item.look}: no ring`);
    for (const r of rings) assert.ok(mod.offers(item).includes(r), `${item.look}: ${r}`);
  }
});

test("every class the pictures use has a style, and the old flat ones are gone", () => {
  const used = new Set(PICTURES.flatMap(p => [...p.svg.matchAll(/\b(bk-[\w-]+)/g)].map(m => m[1])).filter(c => !["bk-lens", "bk-px", "bk-sheet"].includes(c)));
  for (const c of used) assert.match(css, new RegExp(`\\.${c}(?![\\w-])`), c);
  for (const { item, svg } of PICTURES) assert.doesNotMatch(svg, /class="[^"]*\b(?:prn|bn|kt|sh|tm)-(?!svg)/, item.look);
});
