import Link from "next/link";
import { BonPilotageApp } from "@/components/bon-pilotage-app";
import { requireEmployee } from "@/lib/employee-auth";
import { logout } from "./salarie/actions";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") return <BonPilotageApp />;
  const employee = await requireEmployee();
  return (
    <>
      <nav className="bp-employee-nav" aria-label="Espace salarié">
        <Link href="/">Bon de pilotage</Link>
        <Link href="/salarie/heures">Heures et frais</Link>
        <form action={logout}><button type="submit">Déconnexion</button></form>
      </nav>
      <BonPilotageApp key={employee.user_id} assignedPilot={employee.pilot_name} />
    </>
  );
}
