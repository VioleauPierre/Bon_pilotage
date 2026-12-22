"use client";

import { useActionState, useState } from "react";
import { createEmployeeInvitation } from "./actions";

export function InviteForm() {
  const [result, action, pending] = useActionState(createEmployeeInvitation, { message: "" });
  const [copyStatus, setCopyStatus] = useState("");
  const link = result.link ? new URL(result.link, window.location.origin).href : "";
  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("Lien copié.");
    } catch {
      setCopyStatus("Sélectionnez le lien pour le copier manuellement.");
    }
  }
  return (
    <form action={action} onSubmit={() => setCopyStatus("")} className="bp-hours-filters">
      <label>Nom du pilote <input name="name" maxLength={120} required /></label>
      <label>E-mail <input name="email" type="email" maxLength={254} required /></label>
      <button className="admin-button" disabled={pending}>Créer le lien d’invitation</button>
      {result.message && <p role="status">{result.message}</p>}
      {result.link && (
        <div className="invitation-result">
          <label>Lien privé
            <input value={link} readOnly onFocus={(event) => event.target.select()} />
          </label>
          <button type="button" className="admin-button" onClick={copyInvitation} disabled={pending}>Copier le lien</button>
          {copyStatus && <p role="status">{copyStatus}</p>}
        </div>
      )}
    </form>
  );
}
