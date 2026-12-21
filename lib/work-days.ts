import "server-only";
import { z } from "zod";
import { enrichSavedDays } from "@/lib/employee-convoys";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { addDays, daySchema, monday, todayParis, expenses, workMinutes } from "@/lib/timesheet";

function monthBounds(month: string) {
  const first = `${month}-01`;
  const last = new Date(`${first}T12:00:00Z`);
  last.setUTCMonth(last.getUTCMonth() + 1);
  return { first, next: last.toISOString().slice(0, 10) };
}

export function hoursFilters(month?: string, employee?: string) {
  return {
    month: month && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? month : todayParis().slice(0, 7),
    employee: z.uuid().safeParse(employee).data,
  };
}

export async function getEmployeeDays(employee: string, date: string) {
  const { first, next } = monthBounds(date.slice(0, 7));
  const week = monday(date);
  const end = addDays(week, 7);
  const { data, error } = await getSupabaseAdminClient().from("bon_pilotage_work_days")
    .select("details").eq("employee_id", employee)
    .gte("work_date", week < first ? week : first)
    .lt("work_date", end > next ? end : next)
    .order("work_date");
  if (error) throw error;
  return data.map(({ details }) => daySchema.parse(details));
}

export async function getTeamHours(month: string | null, employee?: string) {
  const db = getSupabaseAdminClient();
  const period = month ? monthBounds(month) : null;
  const roster = db.from("bon_pilotage_employees").select("user_id,pilot_name,active")
    .order("pilot_name").order("user_id");
  const employees = [];
  const days = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await roster.range(offset, offset + pageSize - 1);
    if (error) throw error;
    employees.push(...data);
    if (data.length < pageSize) break;
  }
  for (let offset = 0; ; offset += pageSize) {
    const query = db.from("bon_pilotage_work_days").select("employee_id,details")
      .order("work_date").order("employee_id").range(offset, offset + pageSize - 1);
    if (period) query.gte("work_date", period.first).lt("work_date", period.next);
    if (employee) query.eq("employee_id", employee);
    const { data, error } = await query;
    if (error) throw error;
    days.push(...data.map((row) => ({ employeeId: row.employee_id as string, day: daySchema.parse(row.details) })));
    if (data.length < pageSize) break;
  }
  // A new bon appears in administration and Excel even before the employee saves again.
  const enriched = await enrichSavedDays(days, employees);
  return { employees, days: enriched };
}

export function teamTotals(days: Awaited<ReturnType<typeof getTeamHours>>["days"]) {
  const totals = new Map<string, { minutes: number; cents: number }>();
  for (const { employeeId, day } of days) {
    const total = totals.get(employeeId) ?? { minutes: 0, cents: 0 };
    total.minutes += workMinutes(day);
    total.cents += expenses(day);
    totals.set(employeeId, total);
  }
  return totals;
}
