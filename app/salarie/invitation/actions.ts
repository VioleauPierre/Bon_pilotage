"use server";

import { redirect } from "next/navigation";
import { adminAuthClient, allowAdminLogin } from "@/lib/admin-auth";
import { findActiveEmployee } from "@/lib/employee-auth";

export async function activateEmployee(_previous: string, form: FormData) {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") return "L’espace salarié est désactivé.";
  const password = form.get("password");
  const type = form.get("type");
  if (type !== "invite" && type !== "recovery") return "Lien d’invitation invalide.";
  const token = form.get("token");
  if (typeof password !== "string" || [...password].length < 12 || Buffer.byteLength(password) > 72) {
    return "Choisissez un mot de passe d’au moins 12 caractères, dans la limite de 72 octets.";
  }
  if (password !== form.get("confirm")) return "Les mots de passe doivent être identiques.";
  if (typeof token !== "string" || !/^[\w-]{32,128}$/.test(token)) return "Lien d’invitation invalide.";

  try {
    const client = await adminAuthClient();
    if (!client || !(await allowAdminLogin())) return "Activation indisponible. Réessayez plus tard.";
    const { data, error } = await client.auth.verifyOtp({ type, token_hash: token });
    if (error || !data.user) return "Ce lien est invalide, expiré ou déjà utilisé.";
    if (!(await findActiveEmployee(data.user.id))) {
      await client.auth.signOut({ scope: "local" });
      return "Ce compte salarié est inactif.";
    }
    const { error: passwordError } = await client.auth.updateUser({ password });
    if (passwordError) {
      await client.auth.signOut({ scope: "local" });
      return "Le mot de passe n’a pas été enregistré. Demandez un nouveau lien à l’administration.";
    }
  } catch {
    return "Activation indisponible. Réessayez plus tard.";
  }
  redirect("/");
}
