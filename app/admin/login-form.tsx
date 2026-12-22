"use client";

import { useActionState, useState } from "react";
import { signIn } from "./actions";

export function LoginForm({ passwordSet = false }: { passwordSet?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [error, action, pending] = useActionState(signIn, "");
  return (
    <section className="admin-panel admin-login" aria-labelledby="login-title">
      <h1 id="login-title">Connexion</h1>
      {passwordSet && <p role="status" className="admin-banner">Mot de passe enregistré. Vous pouvez vous connecter.</p>}
      <form action={action} className="admin-login-form">
        <label>Adresse e-mail
          <input type="email" name="email" autoComplete="username" autoCapitalize="none" maxLength={254} required />
        </label>
        <div>
          <label htmlFor="login-password">Mot de passe</label>
          <div className="login-password">
            <input id="login-password" type={visible ? "text" : "password"} name="password" autoComplete="current-password" maxLength={256} required />
            <button type="button" aria-controls="login-password" onClick={() => setVisible(!visible)}>
              {visible ? "Masquer" : "Afficher"}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <button className="admin-button admin-primary" disabled={pending}>
          {pending ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </section>
  );
}
