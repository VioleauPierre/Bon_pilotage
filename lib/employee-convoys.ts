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
