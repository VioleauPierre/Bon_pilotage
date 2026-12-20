import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { adminAuthClient } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

export async function findActiveEmployee(userId: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("bon_pilotage_employees")
    .select("user_id,pilot_name")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export const getEmployee = cache(async () => {
  const client = await adminAuthClient(true);
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return findActiveEmployee(data.user.id);
});

export async function requireEmployee() {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") redirect("/");
  const employee = await getEmployee();
  if (!employee) redirect("/salarie");
  return employee;
}
