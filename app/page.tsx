import { BonPilotageApp } from "@/components/bon-pilotage-app";
import { getEmployee } from "@/lib/employee-auth";
import { EmployeeNavigation } from "./salarie/navigation";
import "./salarie/timesheet.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") return <BonPilotageApp />;
  const employee = await getEmployee().catch(() => {
    console.error("Employee profile unavailable");
    return null;
  });
  return (
    <>
      <EmployeeNavigation name={employee?.pilot_name} active="bon" />
      <BonPilotageApp key={employee?.user_id ?? "public"} assignedPilot={employee?.pilot_name} />
    </>
  );
}
