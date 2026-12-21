import { redirect } from "next/navigation";
import { getEmployee } from "@/lib/employee-auth";
import { EmployeeNavigation } from "./navigation";
import "./timesheet.css";

export const dynamic = "force-dynamic";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") redirect("/");
  const employee = await getEmployee().catch(() => null);
  return (
    <div className="employee-shell">
      <EmployeeNavigation name={employee?.pilot_name} active={employee ? "heures" : undefined} />
      {children}
    </div>
  );
}
