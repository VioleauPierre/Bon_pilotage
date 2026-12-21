import Link from "next/link";
import { InviteForm } from "./invite-form";
import { changeEmployeeAccess } from "./actions";
import { requireAdmin } from "@/lib/admin-auth";
import { expenseFields, expenses, formatHours, formatMoney, workMinutes } from "@/lib/timesheet";
import { getTeamHours, hoursFilters, teamTotals } from "@/lib/work-days";

export default async function TeamHours({
  searchParams,
}: { searchParams: Promise<{ month?: string; employee?: string }> }) {
  await requireAdmin();
  const search = await searchParams;
  const { month, employee } = hoursFilters(search.month, search.employee);
  const { employees, days } = await getTeamHours(month, employee);
  const selected = employees.find(({ user_id }) => user_id === employee);
  const totals = teamTotals(days);
  const exportQuery = new URLSearchParams({ month });
  if (employee) exportQuery.set("employee", employee);
  const allMonthsQuery = new URLSearchParams(exportQuery);
  allMonthsQuery.set("scope", "all");

  return (
    <section className="admin-panel">
      <h1>Heures et frais</h1>
      <form className="bp-hours-filters">
        <label>Mois <input type="month" name="month" defaultValue={month} required /></label>
        <label>Salarié <select name="employee" defaultValue={employee ?? ""}>
          <option value="">Toute l’équipe</option>
          {employees.map((person) => <option key={person.user_id} value={person.user_id}>
            {person.pilot_name}{person.active ? "" : " (inactif)"}
          </option>)}
        </select></label>
        <button className="admin-button">Afficher</button>
        <a className="admin-button" href={`/api/admin/heures?${exportQuery}`}>Excel du mois</a>
        <a className="admin-button" href={`/api/admin/heures?${allMonthsQuery}`}>Excel de tout l’historique</a>
      </form>
      {process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" && (
        <section className="admin-invite-section">
          <h2>Inviter un salarié</h2>
          <InviteForm />
        </section>
      )}
      <h2>{selected?.pilot_name ?? "Équipe"}</h2>
      {selected && <form action={changeEmployeeAccess}>
        <input type="hidden" name="id" value={selected.user_id} />
        <input type="hidden" name="active" value={String(!selected.active)} />
        <button className="admin-button">{selected.active ? "Désactiver l’accès" : "Réactiver l’accès"}</button>
      </form>}
      <p>{formatHours(days.reduce((sum, { day }) => sum + workMinutes(day), 0))} · {formatMoney(days.reduce((sum, { day }) => sum + expenses(day), 0))}</p>
      {!employee && <ul>
        {employees.map((person) => {
          const total = totals.get(person.user_id);
          return <li key={person.user_id}>
            <Link href={`?month=${month}&employee=${person.user_id}`}>{person.pilot_name}</Link>
            {" · "}{formatHours(total?.minutes ?? 0)}{" · "}{formatMoney(total?.cents ?? 0)}
          </li>;
        })}
      </ul>}
      {days.length === 0 && <p>Aucune journée enregistrée sur cette période.</p>}
      {employee && days.length > 0 && <div className="bp-hours-table">
        <table>
          <thead><tr>
            <th>Date</th><th>Départ</th><th>Fin</th><th>Durée</th><th>Convois</th>
            {expenseFields.map(({ key, label }) => <th key={key}>{label}</th>)}
            <th>Total frais</th>
          </tr></thead>
          <tbody>{days.map(({ day }) => <tr key={day.date}>
            <td>{day.date}</td><td>{day.start}</td><td>{day.end}</td><td>{formatHours(workMinutes(day))}</td>
            <td>{day.missions.filter(({ transporter, pickup, dropoff, pickupPlace, dropoffPlace }) =>
              transporter || pickup || dropoff || pickupPlace || dropoffPlace)
              .map(({ transporter, pickup, dropoff, pickupPlace, dropoffPlace }, index) =>
                <div key={index}>{transporter} {pickup} {pickupPlace} → {dropoff} {dropoffPlace}</div>)}</td>
            {expenseFields.map(({ key }) => <td key={key}>{formatMoney(day[key])}</td>)}
            <td>{formatMoney(expenses(day))}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  );
}
