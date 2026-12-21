"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isAllowedAdminUserId, requireAdmin } from "@/lib/admin-auth";
import { findActiveEmployee } from "@/lib/employee-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

export async function createEmployeeInvitation(_: { message: string; link?: string }, form: FormData) {
  await requireAdmin();
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") return { message: "L’espace salarié est désactivé." };
  const inputs = z.object({
    email: z.string().trim().pipe(z.email().max(254)),
    name: z.string().trim().min(1).max(120),
  }).safeParse({ email: form.get("email"), name: form.get("name") });
  if (!inputs.success) return { message: "Vérifiez le nom et l’adresse e-mail." };

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.auth.admin.generateLink({ type: "invite", email: inputs.data.email });
  if (error || !data.user || !data.properties || isAllowedAdminUserId(data.user.id)) {
    const recovery = await supabase.auth.admin.generateLink({ type: "recovery", email: inputs.data.email });
    const recovered = recovery.data?.user;
    if (recovery.error || !recovered || !recovery.data?.properties
      || isAllowedAdminUserId(recovered.id) || !(await findActiveEmployee(recovered.id))) {
      return { message: "Invitation indisponible. Vérifiez si cette adresse est déjà associée à un compte." };
    }
    const fragment = new URLSearchParams({ token: recovery.data.properties.hashed_token, type: "recovery" });
    return { message: "Copiez le lien de réinitialisation et transmettez-le au salarié.", link: `/salarie/invitation#${fragment}` };
  }

  const { error: saveError } = await supabase.from("bon_pilotage_employees").upsert({
    user_id: data.user.id,
    pilot_name: inputs.data.name,
  }, { onConflict: "user_id", ignoreDuplicates: true });
  if (saveError) return { message: "Le profil salarié n’a pas été enregistré. Réessayez." };

  const fragment = new URLSearchParams({ token: data.properties.hashed_token });
  revalidatePath("/admin/heures");
  return { message: "Copiez le lien et transmettez-le au salarié.", link: `/salarie/invitation#${fragment}` };
}

export async function changeEmployeeAccess(form: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  const active = z.enum(["true", "false"]).parse(form.get("active")) === "true";
  const { error } = await getSupabaseAdminClient().from("bon_pilotage_employees")
    .update({ active }).eq("user_id", id);
  if (error) throw new Error("Impossible de modifier l’accès salarié.");
  revalidatePath("/admin/heures");
}
