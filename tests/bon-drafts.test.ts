import assert from "node:assert/strict";
import { test } from "node:test";
import { bonDraftSchema, draftSnapshot, draftStorageKey, mergeDrafts, parseDraftStorage } from "../lib/bon-drafts";
import { createInitialDraft } from "../lib/format";

const id = "00000000-0000-4000-8000-000000000001";
const partial = { ...createInitialDraft(), transporter: "Transport A", endTime: "", arrivalCity: "", itinerary: [
  { date: "2026-12-21", departureCity: "Paris", departureTime: "08:00", arrivalCity: "Lyon", arrivalTime: "17:00", km: "450" },
  { date: "2026-12-22", departureCity: "Lyon", departureTime: "", arrivalCity: "", arrivalTime: "", km: "" },
] };
const first = bonDraftSchema.parse({ id, draft: partial, step: 3, updatedAt: "2026-12-21T18:00:00.000Z" });

test("incomplete multi-day draft retains every field and the current step", () => {
  const storage = parseDraftStorage(JSON.stringify({ records: [first], removed: [] }));
  assert.deepEqual(storage.records[0], first);
  assert.equal(storage.records[0].draft.itinerary[0].arrivalCity, "Lyon");
  assert.equal(storage.records[0].draft.endTime, "");
  assert.equal(storage.records[0].step, 3);
  assert.equal(draftSnapshot(first.draft, first.step), draftSnapshot(storage.records[0].draft, storage.records[0].step));
});

test("supports several drafts and merging a newer saved version", () => {
  const later = { ...first, updatedAt: "2026-12-22T18:00:00.000Z", draft: { ...partial, endTime: "18:00" } };
  const another = { ...first, id: "00000000-0000-4000-8000-000000000002" };
  assert.deepEqual(mergeDrafts([first, another], [later]), [later, another]);
  assert.deepEqual(mergeDrafts([first, another], [later], [first.id]), [another]);
});

test("isolates device storage by user and rejects malformed records", () => {
  assert.notEqual(draftStorageKey("employee1"), draftStorageKey("employee2"));
  assert.notEqual(draftStorageKey("employee1"), draftStorageKey("public"));
  assert.deepEqual(parseDraftStorage("invalid"), { records: [], removed: [] });
  assert.equal(bonDraftSchema.safeParse({ ...first, step: 99 }).success, false);
  assert.equal(bonDraftSchema.safeParse({ ...first, draft: { ...partial, itinerary: Array(7).fill(partial.itinerary[0]) } }).success, false);
});
