import Link from "next/link";
import { redirect } from "next/navigation";
import { getEmployee } from "@/lib/employee-auth";
import "./timesheet.css";

export const dynamic = "force-dynamic";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") redirect("/");
  const employee = await getEmployee().catch(() => null);
  return (
    <div className="employee-shell">
      <nav className="bp-employee-nav" aria-label="Espace salarié">
        <Link href="/">Bon de pilotage</Link>
        {employee && <Link href="/salarie/heures">Heures et frais</Link>}
      </nav>
      {children}
    </div>
  );
}
