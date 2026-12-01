import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateEngineeringCompletion,
  COMPLETION_CATEGORIES,
  getCompletionContextKey,
} from "./engineeringCompletion.js";
import { loadProjectRevision, saveProjectRevision } from "./projectConfiguration.js";

const allItems = COMPLETION_CATEGORIES.flatMap((category) => category.items);
const entriesFor = (status) => Object.fromEntries(allItems.map(([id]) => [id, { status, notes: "" }]));

test("the complete checklist has unique items and defaults to unknown and RED", () => {
  const result = calculateEngineeringCompletion();
  assert.equal(COMPLETION_CATEGORIES.length, 11);
  assert.equal(allItems.length, 42);
  assert.equal(new Set(allItems.map(([id]) => id)).size, 42);
  assert.equal(result.total, 42);
  assert.equal(result.percentage, 0);
  assert.equal(result.readiness, "RED");
  assert.ok(result.categories.every((category) => category.counts.unknown === category.total));
});

test("scores each status and reports category counts with item-weighted overall progress", () => {
  const result = calculateEngineeringCompletion({
    "vin-build": { status: "legacy-unverified" },
    "year-trim": { status: "user-provided" },
    "vehicle-documents": { status: "verified" },
    gvwr: { status: "verified" },
  });
  const documentation = result.categories[0];
  assert.deepEqual(documentation.counts, {
    unknown: 0, "legacy-unverified": 1, "user-provided": 1, verified: 1,
  });
  assert.equal(documentation.percentage, 58);
  assert.equal(result.percentage, Math.round(2.75 / 42 * 100));
  assert.equal(result.readiness, "RED");
  assert.match(result.rationale, /Tier A/);
});

test("PLANNING requires every Tier A planning item while later stages retain existing rules", () => {
  const entries = {};
  for (const category of COMPLETION_CATEGORIES) {
    if (category.review) continue;
    for (const [id] of category.items) entries[id] = { status: "user-provided" };
  }
  entries["vehicle-documents"] = { status: "unknown" };
  const planning = calculateEngineeringCompletion(entries);
  assert.equal(planning.readiness, "PLANNING");
  assert.match(planning.rationale, /Vehicle Documentation/);
  entries.gvwr = { status: "legacy-unverified" };
  assert.equal(calculateEngineeringCompletion(entries).readiness, "RED");
  entries.gvwr = { status: "verified" };
  entries["vehicle-documents"] = { status: "verified" };
  assert.equal(calculateEngineeringCompletion(entries).readiness, "YELLOW");
});

test("all missing items have tier, rationale, supporting workflow and source guidance", () => {
  const result = calculateEngineeringCompletion();
  assert.equal(result.missingItems.length, 42);
  for (const item of result.missingItems) {
    assert.ok(["A", "B", "C"].includes(item.tier));
    assert.ok(item.why && item.supports && item.source);
  }
  assert.deepEqual(result.topActions.map(({ id }) => id), ["vin-build", "year-trim", "gvwr"]);
  assert.ok(Math.abs(result.topActions[0].gain - 0.5 / 42 * 100) < 1e-10);
});

test("actions prioritize tiers then gain and exclude qualifying entries", () => {
  const entries = entriesFor("user-provided");
  entries["vin-build"] = { status: "legacy-unverified" };
  entries.gvwr = { status: "unknown" };
  entries["battery-capacity"] = { status: "unknown" };
  entries["vehicle-documents"] = { status: "unknown" };
  const result = calculateEngineeringCompletion(entries);
  assert.deepEqual(result.topActions.map(({ id }) => id), ["gvwr", "vin-build", "battery-capacity"]);
  assert.ok(Math.abs(result.topActions[1].gain - 0.25 / 42 * 100) < 1e-10);
  assert.equal(result.missingItems.at(-1).id, "vehicle-documents");
  assert.deepEqual(calculateEngineeringCompletion(entriesFor("verified")).topActions, []);
});

test("YELLOW and GREEN require all planning and review items respectively", () => {
  const entries = entriesFor("user-provided");
  for (const [id] of COMPLETION_CATEGORIES.find((category) => category.review).items) {
    entries[id] = { status: "unknown" };
  }
  assert.equal(calculateEngineeringCompletion(entries).readiness, "YELLOW");
  entries["structural-review"] = { status: "legacy-unverified" };
  assert.equal(calculateEngineeringCompletion(entries).readiness, "YELLOW");
  for (const [id] of COMPLETION_CATEGORIES.find((category) => category.review).items) {
    entries[id] = { status: "verified" };
  }
  const green = calculateEngineeringCompletion(entries);
  assert.equal(green.readiness, "GREEN");
  assert.ok(green.percentage < 100);
  entries.gvwr = { status: "legacy-unverified" };
  assert.equal(calculateEngineeringCompletion(entries).readiness, "RED");
  assert.equal(calculateEngineeringCompletion(entriesFor("verified")).percentage, 100);
});

test("invalid saved statuses are reported and count as unknown", () => {
  const result = calculateEngineeringCompletion({ gvwr: { status: "unsupported", notes: "Keep this" } });
  const ratings = result.categories.find((category) => category.id === "vehicle-ratings");
  assert.deepEqual(ratings.invalidItems, ["GVWR"]);
  assert.equal(ratings.counts.unknown, 3);
  assert.equal(ratings.items[0].notes, "Keep this");
});

test("context identity isolates component selections and survives project revisions", () => {
  const vehicle = { id: "qx60", canonicalId: "infiniti-qx60-2017" };
  const key = getCompletionContextKey(vehicle, { id: "95kwh" }, { id: "hyperdrive250" });
  assert.equal(key, '["infiniti-qx60-2017","95kwh","hyperdrive250"]');
  assert.equal(getCompletionContextKey(vehicle, null, { id: "hyperdrive250" }), null);
  assert.notEqual(key, getCompletionContextKey(vehicle, { id: "75kwh" }, { id: "hyperdrive250" }));
  let id = 0;
  const opts = { now: "2026-01-01T00:00:00Z", createUniqueId: () => `id-${++id}` };
  const draft = { vehicleId: "qx60", batteryId: "95kwh", motorId: "hyperdrive250" };
  const first = saveProjectRevision(null, { ...draft, engineeringCompletionRecords: {
    [key]: { gvwr: { status: "user-provided", notes: "Label photo" } },
  } }, opts);
  const second = saveProjectRevision(first, { ...draft, engineeringCompletionRecords: {
    [key]: { gvwr: { status: "verified", notes: "Reviewed label" } },
  } }, opts);
  assert.equal(second.revision, 2);
  assert.equal(loadProjectRevision(second, 1).engineeringCompletionRecords[key].gvwr.status, "user-provided");
  assert.equal(loadProjectRevision(second, 2).engineeringCompletionRecords[key].gvwr.notes, "Reviewed label");
});
