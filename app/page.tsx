import { redirect } from "next/navigation";
import { BonPilotageApp } from "@/components/bon-pilotage-app";
import { activePilotNames } from "@/lib/employee-convoys";
import { getAdminSession } from "@/lib/admin-auth";
import { getEmployee } from "@/lib/employee-auth";
import { EmployeeNavigation } from "./salarie/navigation";
import "./salarie/timesheet.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const admin = Boolean(await getAdminSession());
  const employee = process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" ? await getEmployee().catch(() => {
    console.error("Employee profile unavailable");
    return null;
  }) : null;
  if (!admin && !employee) redirect("/connexion");
  const teammates = (employee || admin) && process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" ? await activePilotNames().catch(() => []) : [];
  return (
    <>
      <EmployeeNavigation admin={admin} name={employee?.pilot_name} active="bon" />
      <BonPilotageApp key={employee?.user_id ?? "public"} assignedPilot={employee?.pilot_name} employeeId={employee?.user_id} teammates={teammates} />
    </>
  );
}
