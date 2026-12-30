import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getEmployee } from "@/lib/employee-auth";
import { LoginForm } from "../admin/login-form";
import { EmployeeNavigation } from "../salarie/navigation";
import "../admin/admin.css";
import "../salarie/timesheet.css";

export default async function LoginPage({
  searchParams,
}: { searchParams: Promise<{ notice?: string }> }) {
  if (await getAdminSession()) redirect("/admin");
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" && await getEmployee()) redirect("/");
  return (
    <div className="admin-shell">
      <EmployeeNavigation active="connexion" />
      <main className="admin-main">
        <LoginForm passwordSet={(await searchParams).notice === "password-set"} />
      </main>
    </div>
  );
}
