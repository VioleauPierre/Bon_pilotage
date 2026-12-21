"use client";

import { useActionState } from "react";
import { createEmployeeInvitation } from "./actions";

export function InviteForm() {
  const [result, action, pending] = useActionState(createEmployeeInvitation, { message: "" });
  return (
    <form action={action} className="bp-hours-filters">
      <label>Nom du pilote <input name="name" maxLength={120} required /></label>
      <label>E-mail <input name="email" type="email" maxLength={254} required /></label>
      <button className="admin-button" disabled={pending}>Créer le lien d’invitation</button>
      {result.message && <p role="status">{result.message}</p>}
      {result.link && (
        <label>Lien privé
          <input value={new URL(result.link, window.location.origin).href} readOnly onFocus={(event) => event.target.select()} />
        </label>
      )}
    </form>
  );
}
