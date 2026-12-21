"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminAuthClient } from "@/lib/admin-auth";
import { requireEmployee } from "@/lib/employee-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { daySchema, expenseFields } from "@/lib/timesheet";

export async function logout() {
  const client = await adminAuthClient();
  await client?.auth.signOut({ scope: "local" });
  redirect("/connexion");
}

export async function recordDay(_: string, form: FormData) {
  const employee = await requireEmployee();
  const read = (key: string) => String(form.get(key) ?? "");
  const selectedExpenses = Object.fromEntries(
    expenseFields.map(({ key, rate }) => [key, form.get(key) === "on" ? rate : 0]),
  );
  const result = daySchema.safeParse({
    date: read("date"),
    handledBons: form.getAll("handledBon"),
    start: read("start"),
    end: read("end"),
    missions: Array.from({ length: 3 }, (_, index) => ({
      transporter: read(`transporter${index}`),
      pickup: read(`pickup${index}`),
      dropoff: read(`dropoff${index}`),
      pickupPlace: read(`pickupPlace${index}`),
      dropoffPlace: read(`dropoffPlace${index}`),
    })),
    ...selectedExpenses,
  });
  if (!result.success || Boolean(result.data.start) !== Boolean(result.data.end)) {
    return "Vérifiez les horaires. Renseignez le départ et la fin de journée.";
  }

  const { error } = await getSupabaseAdminClient().from("bon_pilotage_work_days").upsert({
    employee_id: employee.user_id,
    work_date: result.data.date,
    details: result.data,
    updated_at: new Date().toISOString(),
  }, { onConflict: "employee_id,work_date" });

  if (error) return "La journée n’a pas été enregistrée. Réessayez dans quelques instants.";
  revalidatePath("/salarie/heures");
  revalidatePath("/admin/heures");
  return "Journée enregistrée.";
}
