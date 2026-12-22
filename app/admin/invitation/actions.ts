"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminAuthClient, allowAdminLogin, getSecondAdminUserId } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";

const invitation = z.object({
  token_hash: z.string().regex(/^[a-zA-Z0-9_-]{32,128}$/),
  type: z.enum(["invite", "recovery"]),
});

const invalidInvitation = "Le lien est invalide, expiré ou déjà utilisé. Si votre mot de passe a été créé, connectez-vous. Sinon, demandez un nouveau lien.";
const unavailable = "Impossible d’enregistrer le mot de passe pour le moment. Réessayez dans quelques minutes.";

export async function setInitialPassword(_previous: string, form: FormData): Promise<string> {
  const password = form.get("password");
  if (typeof password !== "string" || [...password].length < 12 || Buffer.byteLength(password) > 72) {
    return "Choisissez un mot de passe d’au moins 12 caractères. Raccourcissez-le s’il dépasse la longueur maximale.";
  }
  if (password !== form.get("confirm")) return "Les deux mots de passe doivent être identiques.";

  const invitedId = getSecondAdminUserId();
  const link = invitation.safeParse({ token_hash: form.get("token_hash"), type: form.get("type") });
  if (!invitedId || !link.success) return invalidInvitation;

  let email: string | undefined;
  try {
    if (!(await allowAdminLogin())) return "Trop de tentatives. Réessayez dans quelques minutes.";

    const client = getSupabaseAdminClient();
    const recovery = link.data.type === "recovery";
    const digest = createHash("sha256")
      .update(recovery ? `recovery:${link.data.token_hash}` : link.data.token_hash)
      .digest("hex");

    if (recovery) {
      // Consume a recovery link atomically before accessing the existing account.
      // Its digest has a separate prefix from the initial single-use invitation.
      const consumedAt = new Date().toISOString();
      const { data: consumed, error: consumeError } = await client
        .from("bon_pilotage_admin_invitations")
        .update({ activated_at: consumedAt })
        .eq("user_id", invitedId).eq("token_digest", digest)
        .is("activated_at", null).is("claim_id", null)
        .gt("expires_at", consumedAt)
        .select("user_id").maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return invalidInvitation;

      const { data, error } = await client.auth.admin.updateUserById(invitedId, { password, email_confirm: true });
      if (error?.code === "weak_password" || error?.code === "same_password") {
        // The password update was rejected by Auth, so the same link can be retried.
        const { error: releaseError } = await client.from("bon_pilotage_admin_invitations")
          .update({ activated_at: null })
          .eq("user_id", invitedId).eq("token_digest", digest).eq("activated_at", consumedAt);
        if (releaseError) return "Le mot de passe n’a pas été accepté. Demandez un nouveau lien.";
        return "Choisissez un autre mot de passe, plus difficile à deviner.";
      }
      if (error) return "Le mot de passe n’a pas pu être réinitialisé. Demandez un nouveau lien.";
      email = data.user.email;
    } else {
      const claimId = randomUUID();
      const { data: claimed, error: claimError } = await client.rpc("bp_admin_claim_invitation", {
        p_user: invitedId, p_digest: digest, p_claim: claimId,
      });
      if (claimError) throw claimError;
      if (claimed !== true) return invalidInvitation;

      let activatedAt: string | null = null;
      try {
        const { data, error } = await client.auth.admin.updateUserById(invitedId, { password, email_confirm: true });
        if (error?.code === "weak_password" || error?.code === "same_password") {
          return "Choisissez un autre mot de passe, plus difficile à deviner.";
        }
        if (error) return unavailable;
        activatedAt = new Date().toISOString();
        email = data.user.email;
      } finally {
        const { error } = await client.from("bon_pilotage_admin_invitations")
          .update({ claim_id: null, claim_until: null, activated_at: activatedAt })
          .eq("user_id", invitedId).eq("claim_id", claimId);
        if (error) console.error("Unable to release admin invitation");
      }
    }
  } catch {
    console.error("Admin password setup unavailable");
    return unavailable;
  }

  // Verify the new credentials through the normal password login and save the session.
  let signedIn = false;
  try {
    const auth = await adminAuthClient();
    if (auth && email) {
      const { data, error } = await auth.auth.signInWithPassword({ email, password });
      signedIn = !error && data.user?.id === invitedId && Boolean(data.session);
    }
  } catch {
    console.error("Admin automatic sign-in after password setup unavailable");
  }

  redirect(signedIn ? "/admin?notice=password-set" : "/connexion?notice=password-set");
}
