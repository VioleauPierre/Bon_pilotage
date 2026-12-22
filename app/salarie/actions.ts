"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminAuthClient } from "@/lib/admin-auth";
import { requireEmployee } from "@/lib/employee-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { loadConvoys } from "@/lib/employee-convoys";
import { daySchema, expenseFields, hoursError } from "@/lib/timesheet";

export async function logout() {
  const client = await adminAuthClient();
  await client?.auth.signOut({ scope: "local" });
  redirect("/connexion");
}

export async function recordDay(form: FormData) {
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
    restMinutes: Number(read("restMinutes") || 0),
    missions: Array.from({ length: 3 }, (_, index) => ({
      transporter: read(`transporter${index}`),
      pickup: read(`pickup${index}`),
      dropoff: read(`dropoff${index}`),
      pickupPlace: read(`pickupPlace${index}`),
      dropoffPlace: read(`dropoffPlace${index}`),
    })),
    ...selectedExpenses,
  });
  if (!result.success) return { ok: false, message: "Vérifiez les horaires et le temps de repos (minutes entières positives)." };
  const errorMessage = hoursError(result.data);
  if (errorMessage) return { ok: false, message: errorMessage };

  // Retrieve any new bons submitted since the form was opened.
  const prefill = await loadConvoys(result.data, employee.user_id).catch(() => null);
  const day = prefill?.initial ?? result.data;

  const { error } = await getSupabaseAdminClient().from("bon_pilotage_work_days").upsert({
    employee_id: employee.user_id,
    work_date: result.data.date,
    details: day,
    updated_at: new Date().toISOString(),
  }, { onConflict: "employee_id,work_date" });

  if (error) return { ok: false, message: "La journée n’a pas été enregistrée. Réessayez dans quelques instants." };
  revalidatePath("/salarie/heures");
  revalidatePath("/admin/heures");
  return { ok: true, message: day.start && !day.end ? "Début de journée enregistré. Vous pourrez compléter la fiche ce soir." : "Journée enregistrée." };
}
