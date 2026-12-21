import "server-only";
import { getBonPilotageTableName, getSupabaseAdminClient } from "@/lib/supabase";
import { prefillConvoys } from "@/lib/prefill-convoys";
import type { WorkDay } from "@/lib/timesheet";

export async function activePilotNames() {
  const { data, error } = await getSupabaseAdminClient().from("bon_pilotage_employees")
    .select("pilot_name").eq("active", true).order("pilot_name");
  if (error) throw error;
  return data.map(row => String(row.pilot_name));
}

export async function loadConvoys(day: WorkDay, employeeId: string) {
  const db = getSupabaseAdminClient();
  const [roster, bons] = await Promise.all([
    db.from("bon_pilotage_employees").select("user_id,pilot_name"),
    db.from(getBonPilotageTableName())
      .select("id,employee_id,pilot_name,pilot_names,pickup_date,pickup_time,end_time,transporter,departure_city,arrival_city")
      .eq("pickup_date", day.date).is("archived_at", null)
      .order("pickup_time").order("id"),
  ]);
  if (roster.error || bons.error) throw roster.error ?? bons.error;
  return prefillConvoys(day, bons.data, employeeId, roster.data);
}

/** Enrich saved days at read time, without duplicating or overwriting declarations. */
export async function enrichSavedDays<T extends { employeeId: string; day: WorkDay }>(
  days: T[],
  roster: { user_id: string; pilot_name: string }[],
): Promise<T[]> {
  if (!days.length) return days;
  const dates = [...new Set(days.map(({ day }) => day.date))];
  const db = getSupabaseAdminClient();
  const byDate = new Map<string, Parameters<typeof prefillConvoys>[1]>();
  const size = 500;
  for (let i = 0; i < dates.length; i += 50) {
    for (let offset = 0; ; offset += size) {
      const { data, error } = await db.from(getBonPilotageTableName())
        .select("id,employee_id,pilot_name,pilot_names,pickup_date,pickup_time,end_time,transporter,departure_city,arrival_city")
        .in("pickup_date", dates.slice(i, i + 50)).is("archived_at", null)
        .order("pickup_time").order("id").range(offset, offset + size - 1);
      if (error) throw error;
      for (const bon of data) {
        const list = byDate.get(bon.pickup_date) ?? [];
        list.push(bon);
        byDate.set(bon.pickup_date, list);
      }
      if (data.length < size) break;
    }
  }
  return days.map(row => ({
    ...row,
    day: prefillConvoys(row.day, byDate.get(row.day.date) ?? [], row.employeeId, roster).initial,
  }));
}
