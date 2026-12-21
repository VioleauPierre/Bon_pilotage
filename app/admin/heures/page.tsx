import { MonthlyCalendar } from "./calendar";
import { requireAdmin } from "@/lib/admin-auth";
import { dayLabel, dayStatus, expenseFields, expenses, formatHours, formatMoney, todayParis, workMinutes } from "@/lib/timesheet";
import { getTeamHours, hoursFilters } from "@/lib/work-days";
import { changeEmployeeAccess } from "./actions";
import { InviteForm } from "./invite-form";

export default async function TeamHours({
  searchParams,
}: { searchParams: Promise<{ month?: string; employee?: string }> }) {
  await requireAdmin();
  const search = await searchParams;
  const { month, employee } = hoursFilters(search.month, search.employee);
  const { employees, days } = await getTeamHours(month, employee);
  const selected = employees.find(({ user_id }) => user_id === employee);
  const people = employees.filter(person => !employee || person.user_id === employee).map(person => ({
    id: person.user_id,
    name: person.pilot_name + (person.active ? "" : " · Inactif"),
    entries: Object.fromEntries(days.filter(row => row.employeeId === person.user_id).map(({ day }) => {
      const { date, start, end, restMinutes, breakfast, lunch, dinner, rf } = day;
      return [date, { date, start, end, restMinutes, breakfast, lunch, dinner, rf, minutes: workMinutes(day), cents: expenses(day) }];
    })),
  }));
  const exportQuery = new URLSearchParams({ month });
  if (employee) exportQuery.set("employee", employee);
  const allMonthsQuery = new URLSearchParams(exportQuery);
  allMonthsQuery.set("scope", "all");

  return (
    <div className="admin-hours">
      <div className="admin-page-heading">
        <h1>Heures et frais</h1>
        {process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" &&
          <a className="admin-button admin-primary" href="#inviter">Inviter un salarié</a>}
      </div>

      <section className="admin-panel admin-list" aria-label="Période et exports">
        <form key={exportQuery.toString()} className="admin-hours-filters">
          <label>Mois <input type="month" name="month" defaultValue={month} required /></label>
          <label>Salarié <select name="employee" defaultValue={employee ?? ""}>
            <option value="">Toute l’équipe</option>
            {employees.map((person) => <option key={person.user_id} value={person.user_id}>
              {person.pilot_name}{person.active ? "" : " (inactif)"}
            </option>)}
          </select></label>
          <button className="admin-button">Afficher</button>
        </form>
        <div className="admin-inline-actions admin-hours-exports">
          <a className="admin-button" href={`/api/admin/heures?${exportQuery}`}>Exporter le mois (.xlsx)</a>
          <a className="admin-button" href={`/api/admin/heures?${allMonthsQuery}`}>Exporter l’historique (.xlsx)</a>
        </div>
      </section>

      <dl className="admin-metrics admin-hours-metrics">
        <div className="admin-panel"><dt>Heures déclarées</dt><dd>{formatHours(days.reduce((n, { day }) => n + workMinutes(day), 0))}</dd></div>
        <div className="admin-panel"><dt>Frais déclarés</dt><dd>{formatMoney(days.reduce((n, { day }) => n + expenses(day), 0))}</dd></div>
        <div className="admin-panel"><dt>Journées saisies</dt><dd>{days.length}</dd></div>
      </dl>

      <MonthlyCalendar month={month} today={todayParis()} people={people} employee={employee} />

      {selected && <section className="admin-panel admin-list">
        <div className="admin-hours-section-heading">
          <h2>{selected?.pilot_name ?? "Équipe"}</h2>
          {selected && (
            <form action={changeEmployeeAccess}>
              <input type="hidden" name="id" value={selected.user_id} />
              <input type="hidden" name="active" value={String(!selected.active)} />
              <button className="admin-button">{selected.active ? "Désactiver l’accès" : "Réactiver l’accès"}</button>
            </form>
          )}
        </div>
        {days.length === 0 && <p className="admin-empty">Aucune journée enregistrée sur cette période.</p>}
        {employee && days.length > 0 && (
          <div className="admin-hours-days">
            {days.map(({ day }) => (
              <details key={day.date}>
                <summary>
                  <strong>{dayLabel(day.date)}</strong>
                  <span>{day.start && !day.end ? "En cours" : formatHours(workMinutes(day))} · {formatMoney(expenses(day))}</span>
                </summary>
                <div className="admin-hours-day-detail">
                  <p>{dayStatus(day)}{day.start ? ` · ${day.start} – ${day.end || "à compléter"}` : ""}</p>
                  <p>Temps de repos : {formatHours(day.restMinutes)}</p>
                  {day.missions.filter(({ transporter, pickup, dropoff, pickupPlace, dropoffPlace }) =>
                    transporter || pickup || dropoff || pickupPlace || dropoffPlace)
                    .map(({ transporter, pickup, dropoff, pickupPlace, dropoffPlace }, index) =>
                      <p key={index}><strong>{transporter || `Convoi ${index + 1}`}</strong> {pickup} {pickupPlace} → {dropoff} {dropoffPlace}</p>)}
                  <dl className="admin-detail-fields">
                    {expenseFields.map(({ key, label }) => <div key={key}><dt>{label}</dt><dd>{formatMoney(day[key])}</dd></div>)}
                  </dl>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>}

      {process.env.PILOTAGE_EMPLOYEE_LOGIN === "1" && (
        <section id="inviter" className="admin-panel admin-list admin-invite-section">
          <h2>Inviter un salarié</h2>
          <InviteForm />
        </section>
      )}
    </div>
  );
}
