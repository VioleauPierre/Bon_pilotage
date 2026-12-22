"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { setInitialPassword } from "./actions";

function subscribeToFragment(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

export function InvitationForm() {
  const [visible, setVisible] = useState(false);
  const [error, submit, pending] = useActionState(setInitialPassword, "");
  // Le fragment reste dans le navigateur tant que le formulaire n’est pas envoyé.
  const fragment = useSyncExternalStore(subscribeToFragment, () => window.location.hash, () => "");
  const link = new URLSearchParams(fragment.slice(1));

  const recovery = link.get("type") === "recovery";
  return (
    <section className="admin-panel admin-login" aria-labelledby="invitation-title">
      <h1 id="invitation-title">{recovery ? "Réinitialiser le mot de passe" : "Choisir un mot de passe"}</h1>
      <p className="admin-muted">Choisissez un mot de passe d’au moins 12 caractères pour votre compte administrateur.</p>
      <form action={submit} className="admin-login-form">
        <input type="hidden" name="token_hash" value={link.get("token_hash") ?? ""} />
        <input type="hidden" name="type" value={link.get("type") ?? ""} />
        <label>Nouveau mot de passe
          <input type={visible ? "text" : "password"} name="password" autoCapitalize="none" spellCheck={false} autoComplete="new-password" minLength={12} maxLength={72} required />
        </label>
        <label>Confirmer le mot de passe
          <input type={visible ? "text" : "password"} name="confirm" autoCapitalize="none" spellCheck={false} autoComplete="new-password" minLength={12} maxLength={72} required />
        </label>
        <button type="button" className="admin-button" onClick={() => setVisible(!visible)}>
          {visible ? "Masquer les mots de passe" : "Afficher les mots de passe"}
        </button>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <button className="admin-button admin-primary" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer et me connecter"}
        </button>
      </form>
      <p><Link href="/connexion">J’ai déjà un mot de passe</Link></p>
    </section>
  );
}
