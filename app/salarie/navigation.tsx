import Link from "next/link";
import { logout } from "./actions";

export function EmployeeNavigation({
  name,
  active,
  admin = false,
}: { admin?: boolean; name?: string; active?: "bon" | "heures" | "connexion" }) {
  return (
    <header className="employee-header">
      <div className="employee-header-inner">
        <div className="employee-identity">
          <span className="employee-brand"><span aria-hidden="true">EG</span> ELITE GUIDAGE</span>
          {name && <span className="employee-name">{name}</span>}
        </div>
        {admin ? (
          <Link className="employee-session-link" href="/admin">Administration</Link>
        ) : name ? (
          <form action={logout}><button className="employee-session-link">Déconnexion</button></form>
        ) : active === "bon" ? (
          <Link className="employee-session-link" href="/connexion">Se connecter</Link>
        ) : <Link className="employee-session-link" href="/">Créer un bon sans compte</Link>}
      </div>
      {name && (
        <nav className="employee-tabs" aria-label="Espace salarié">
          <Link href="/" aria-current={active === "bon" ? "page" : undefined}>Bon de pilotage</Link>
          <Link href="/salarie/heures" aria-current={active === "heures" ? "page" : undefined}>Heures et frais</Link>
        </nav>
      )}
    </header>
  );
}
