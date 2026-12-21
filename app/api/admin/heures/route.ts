import { getAdminSession, privateError, privateHeaders } from "@/lib/admin-auth";
import { createHoursWorkbook } from "@/lib/hours-xlsx";
import { dayStatus, expenseFields, expenses, formatHours, workMinutes } from "@/lib/timesheet";
import { getTeamHours, hoursFilters, teamTotals } from "@/lib/work-days";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await getAdminSession())) return privateError("Connexion administrateur requise.", 401);
  const params = new URL(request.url).searchParams;
  const { month, employee } = hoursFilters(params.get("month") ?? undefined, params.get("employee") ?? undefined);
  if (params.get("employee") && !employee) return privateError("Salarié invalide.", 400);

  const allMonths = params.get("scope") === "all";
  try {
    const { employees, days } = await getTeamHours(allMonths ? null : month, employee);
    const roster = employee ? employees.filter(({ user_id }) => user_id === employee) : employees;
    if (employee && !roster.length) return privateError("Salarié introuvable.", 404);
    const names = new Map(roster.map(({ user_id, pilot_name }) => [user_id, pilot_name]));
    const totals = teamTotals(days);
    const summary = roster.map(({ user_id, pilot_name }) => {
      const { minutes, cents } = totals.get(user_id) ?? { minutes: 0, cents: 0 };
      return [pilot_name, formatHours(minutes), minutes, cents / 100];
    });
    const details = days.map(({ employeeId, day }) => [
      names.get(employeeId) ?? "",
      day.date,
      day.start,
      day.end,
      day.restMinutes,
      dayStatus(day),
      day.start && day.end ? formatHours(workMinutes(day)) : "",
      day.start && day.end ? workMinutes(day) : "",
      ...day.missions.flatMap(({ transporter, pickup, pickupPlace, dropoff, dropoffPlace }) =>
        [transporter, pickup, pickupPlace, dropoff, dropoffPlace]),
      ...expenseFields.map(({ key }) => day[key] / 100),
      expenses(day) / 100,
    ]);

    const workbook = createHoursWorkbook([
      { name: "Synthèse", rows: [["Salarié", "Temps travaillé", "Minutes travaillées", "Total frais (€)"], ...summary] },
      { name: "Journées", rows: [[
        "Salarié", "Date", "Début de journée de travail", "Fin de journée de travail", "Temps de repos (min)", "Statut", "Temps travaillé", "Minutes travaillées",
        ...[1, 2, 3].flatMap((n) => [
          `Transporteur ${n}`, `Heure de prise en charge ${n}`, `Lieu de prise en charge ${n}`,
          `Heure de dépose ${n}`, `Lieu de dépose ${n}`,
        ]),
        ...expenseFields.map(({ label }) => `${label} (€)`), "Total frais (€)",
      ], ...details] },
    ]);
    return new Response(new Uint8Array(workbook), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="heures-frais-${allMonths ? "historique" : month}.xlsx"`,
      },
    });
  } catch {
    return privateError("Impossible de préparer l’export.", 503);
  }
}
