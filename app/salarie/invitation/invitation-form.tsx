"use client";

import { useActionState, useSyncExternalStore } from "react";
import { activateEmployee } from "./actions";

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

export function EmployeeInvitationForm() {
  const fragment = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const link = new URLSearchParams(fragment.slice(1));
  const token = link.get("token") ?? "";
  const [message, action, pending] = useActionState(activateEmployee, "");
  return (
    <form action={action} className="employee-card employee-form employee-login">
      <h1>Activer mon compte salarié</h1>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="type" value={link.get("type") ?? "invite"} />
      <label>Mot de passe <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
      <label>Confirmation <input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
      {message && <p role="alert">{message}</p>}
      <button className="employee-primary" disabled={pending}>Enregistrer mon mot de passe</button>
    </form>
  );
}
