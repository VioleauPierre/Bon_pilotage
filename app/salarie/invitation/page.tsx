import { redirect } from "next/navigation";
import { EmployeeInvitationForm } from "./invitation-form";

export default function EmployeeInvitation() {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") redirect("/");
  return <main className="employee-main"><EmployeeInvitationForm /></main>;
}
