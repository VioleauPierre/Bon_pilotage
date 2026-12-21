import { redirect } from "next/navigation";
import { getEmployee } from "@/lib/employee-auth";
import { Login } from "./forms";

export default async function EmployeeLogin() {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") redirect("/");
  if (await getEmployee()) redirect("/");
  return <main className="employee-main"><Login /></main>;
}
