import assert from "node:assert/strict";
import { test } from "node:test";
import { daySchema, dayStatus, emptyDay, hoursError, workMinutes } from "../lib/timesheet";
import { prefillConvoys } from "../lib/prefill-convoys";

const date = "2026-12-21";

test("morning save and net daily hours", () => {
  const started = daySchema.parse({ ...emptyDay(date), start: "08:00" });
  assert.equal(hoursError(started), null);
  assert.equal(dayStatus(started), "En cours");
  assert.equal(workMinutes(started), 0);
  const completed = daySchema.parse({ ...started, end: "17:00", restMinutes: 45 });
  assert.equal(hoursError(completed), null);
  assert.equal(workMinutes(completed), 495);
  assert.equal(dayStatus(completed), "Terminée");
});

test("old records, midnight, and validation", () => {
  const { restMinutes: _rest, ...old } = { ...emptyDay(date), start: "22:00", end: "02:00" };
  const migrated = daySchema.parse(old);
  assert.equal(migrated.restMinutes, 0);
  assert.equal(workMinutes({ ...migrated, restMinutes: 30 }), 210);
  assert.ok(hoursError({ ...migrated, restMinutes: 241 }));
  assert.ok(hoursError({ ...migrated, start: "" }));
  assert.equal(workMinutes({ ...migrated, restMinutes: 241 }), 0);
  assert.equal(daySchema.safeParse({ ...migrated, restMinutes: -1 }).success, false);
  assert.equal(daySchema.safeParse({ ...migrated, restMinutes: 1.5 }).success, false);
});

test("auto-prefill preserves hours, manual convoy and avoids duplicates", () => {
  const day = { ...emptyDay(date), start: "08:00", restMinutes: 30 };
  day.missions[0].transporter = "Saisie manuelle";
  const roster = [{ user_id: "employee", pilot_name: "Pierre" }, { user_id: "other", pilot_name: "Autre" }];
  const bon = {
    id: "00000000-0000-4000-8000-000000000001", employee_id: "employee",
    pilot_name: "Pierre", pilot_names: ["Pierre"], pickup_date: date, pickup_time: "09:00:00",
    end_time: "11:00:00", transporter: "Transport A", departure_city: "Paris", arrival_city: "Lyon",
  };
  const unrelated = { ...bon, id: "00000000-0000-4000-8000-000000000002", employee_id: "other", pilot_name: "Autre", pilot_names: ["Autre"] };
  const first = prefillConvoys(day, [bon, unrelated], "employee", roster);
  assert.equal(first.initial.start, "08:00");
  assert.equal(first.initial.restMinutes, 30);
  assert.equal(first.initial.missions[0].transporter, "Saisie manuelle");
  assert.equal(first.initial.missions[1].transporter, "Transport A");
  assert.equal(first.initial.missions[2].transporter, "");
  assert.deepEqual(first.initial.handledBons, [bon.id]);
  assert.deepEqual(prefillConvoys(first.initial, [bon], "employee", roster).initial, first.initial);
});
