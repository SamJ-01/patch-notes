import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const map = JSON.parse(readFileSync(new URL("../content/concept-map.json", import.meta.url), "utf8"));
const lessons = new Set(JSON.parse(readFileSync(new URL("../content/lessons.json", import.meta.url), "utf8")).map(x => x.id));
const labs = new Set(JSON.parse(readFileSync(new URL("../content/labs.json", import.meta.url), "utf8")).map(x => x.id));
const missions = new Set(readdirSync(new URL("../content/missions/", import.meta.url)).filter(x => x.endsWith(".json")).map(x => JSON.parse(readFileSync(new URL("../content/missions/" + x, import.meta.url), "utf8")).id));
const agency = new Set(readdirSync(new URL("../content/agency/", import.meta.url)).filter(x => x.endsWith(".json")).map(x => JSON.parse(readFileSync(new URL("../content/agency/" + x, import.meta.url), "utf8")).id));
const ids = new Set(map.concepts.map(x => x.id));

test("concept map has unique stable IDs and a controlled relationship vocabulary", () => {
  assert.equal(ids.size, map.concepts.length);
  assert.deepEqual([...new Set(map.relationshipTypes)].sort(), [...map.relationshipTypes].sort());
  assert.ok(map.relationshipTypes.includes("requires"));
  assert.ok(map.relationshipTypes.includes("applied_in"));
  for (const c of map.concepts) {
    assert.ok(c.name && c.problem && c.scenario, c.id);
    assert.ok(Array.isArray(c.lessonIds) && Array.isArray(c.labIds), c.id);
    assert.ok(Array.isArray(c.relationships), c.id);
    assert.ok(Array.isArray(c.practice), c.id);
  }
});

test("every concept reference resolves to an existing lesson, lab or concept", () => {
  for (const c of map.concepts) {
    for (const id of c.lessonIds) assert.ok(lessons.has(id), `${c.id}: unknown lesson ${id}`);
    for (const id of c.labIds) assert.ok(labs.has(id), `${c.id}: unknown lab ${id}`);
    for (const r of c.relationships) {
      assert.ok(map.relationshipTypes.includes(r.type), `${c.id}: unknown relation ${r.type}`);
      assert.ok(ids.has(r.target), `${c.id}: unknown target ${r.target}`);
      assert.ok(r.why, `${c.id} → ${r.target}: explain the relationship`);
    }
  }
});

test("prerequisite relationships are acyclic", () => {
  const visiting = new Set(), visited = new Set(), byId = Object.fromEntries(map.concepts.map(c => [c.id, c]));
  const visit = id => {
    if (visiting.has(id)) throw new Error(`prerequisite cycle at ${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const r of byId[id].relationships.filter(x => x.type === "requires")) visit(r.target);
    visiting.delete(id); visited.add(id);
  };
  for (const id of ids) visit(id);
});


test("every lesson and every lab is connected to at least one concept", () => {
  const mappedLessons = new Set(map.concepts.flatMap(c => c.lessonIds));
  const mappedLabs = new Set(map.concepts.flatMap(c => c.labIds));
  assert.deepEqual([...lessons].filter(id => !mappedLessons.has(id)), [], "unmapped lessons");
  assert.deepEqual([...labs].filter(id => !mappedLabs.has(id)), [], "unmapped labs");
});


test("every mapped prerequisite appears before the activity that uses it in each learning path", () => {
  const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
  const conceptFor = (step) => map.concepts.filter(c =>
    step.type === "lesson" ? c.lessonIds.includes(step.id) :
    step.type === "lab" ? c.labIds.includes(step.id) : false
  );
  const gaps = [];
  for (const path of paths) {
    const seen = new Set();
    for (const [index, step] of path.steps.entries()) {
      const current = conceptFor(step), currentIds = new Set(current.map(c => c.id));
      for (const c of current) for (const r of c.relationships) {
        if (r.type === "requires" && !seen.has(r.target) && !currentIds.has(r.target))
          gaps.push(path.id + " step " + (index + 1) + " " + step.id + " needs " + r.target);
      }
      current.forEach(c => seen.add(c.id));
    }
  }
  assert.deepEqual(gaps, [], "path prerequisite order gaps");
});


test("mixed-practice links resolve to real missions and Agency shifts", () => {
  for (const c of map.concepts) for (const p of c.practice) {
    assert.ok(p.why && p.why.length > 20, `${c.id}: explain why this practice is relevant`);
    if (p.type === "mission") assert.ok(missions.has(p.id), `${c.id}: unknown mission ${p.id}`);
    else if (p.type === "agency") assert.ok(agency.has(p.id), `${c.id}: unknown Agency shift ${p.id}`);
    else assert.fail(`${c.id}: unknown practice type ${p.type}`);
  }
  assert.ok(map.concepts.some(c => c.practice.some(p => p.type === "agency")), "integrated Agency practice is linked");
  assert.ok(map.concepts.some(c => c.practice.some(p => p.type === "mission")), "focused missions are linked");
});

// 5 Dec audit A10: 23 concepts had no mixed scenario. Those a mission or shift really exercises now link it; the rest
// (radio, Python, OT, AI and others no scenario touches yet) wait for one. This only stops the count creeping back up.
test("most concepts offer a mixed scenario, and the gap doesn't grow", () => {
  const without = map.concepts.filter(c => !c.practice.length).map(c => c.id);
  assert.ok(without.length <= 12, `concepts without a mission or shift: ${without.join(", ")}`);
  for (const id of ["osi-troubleshooting", "endpoint-troubleshooting", "threat-modelling-and-attack-paths", "network-operations-and-change"])
    assert.ok(map.concepts.find(c => c.id === id).practice.length, id);
});

test("career and optional scenario paths do not repeat the same activity", () => {
  const paths = JSON.parse(readFileSync(new URL("../content/paths.json", import.meta.url), "utf8"));
  for (const path of paths.filter(item => !item.tool && !item.exam)) {
    const activities = path.steps.filter(step => step.id).map(step => `${step.type}:${step.id}`);
    assert.equal(new Set(activities).size, activities.length, `${path.id}: repeated activity`);
  }
});
