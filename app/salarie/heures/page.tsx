import Link from "next/link";
import { loadConvoys } from "@/lib/employee-convoys";
import { requireEmployee } from "@/lib/employee-auth";
import { getEmployeeDays } from "@/lib/work-days";
import {
  addDays,
  monday,
  todayParis,
  emptyDay,
  daySchema,
  dayLabel,
  expenses,
  formatHours,
  formatMoney,
  workMinutes,
} from "@/lib/timesheet";
import { DayEditor } from "../forms";
export default async function Hours({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const employee = await requireEmployee();
  const raw = (await searchParams).date;
  const date = daySchema.shape.date.safeParse(raw).data ?? todayParis();
  const range = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const week = monday(date),
    all = await getEmployeeDays(employee.user_id, date);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(week, i);
    return all.find((d) => d.date === day) ?? emptyDay(day);
  });
  const saved = days.find((d) => d.date === date)!;
  const prefill = await loadConvoys(saved, employee.user_id).catch(() => null);
  const month = all.filter((d) => d.date.slice(0, 7) === date.slice(0, 7));
  return (
    <main className="employee-main">
      <div className="week-heading">
        <h1>Heures et frais</h1>
        {date !== todayParis() && <Link href="/salarie/heures">Aujourd’hui</Link>}
      </div>
      <div className="employee-week">
        <Link href={`?date=${addDays(date, -7)}`} aria-label="Semaine précédente">←</Link>
        <strong>
          {range.formatRange(new Date(week), new Date(addDays(week, 6)))}
        </strong>
        <Link href={`?date=${addDays(date, 7)}`} aria-label="Semaine suivante">→</Link>
      </div>
      <div className="employee-card week-summary">
        <h2>Semaine</h2>
        <div className="employee-totals">
          <strong>
            {formatHours(days.reduce((n, d) => n + workMinutes(d), 0))}
          </strong>
          <strong>
            {formatMoney(days.reduce((n, d) => n + expenses(d), 0))}
          </strong>
        </div>
        <p>
          {new Date(date).toLocaleDateString("fr-FR", {month:"long", timeZone:"UTC"})} ·{" "}
          {formatHours(month.reduce((n, d) => n + workMinutes(d), 0))} ·{" "}
          {formatMoney(month.reduce((n, d) => n + expenses(d), 0))}
        </p>
      </div>
      <nav className="employee-days" aria-label="Jour à modifier">
        {days.map((d) => (
          <Link
            className={d.date === date ? "active" : ""}
            aria-current={d.date === date ? "date" : undefined}
            aria-label={dayLabel(d.date)}
            key={d.date}
            href={`?date=${d.date}`}
          >
            <span>{dayLabel(d.date).split(" ")[0].slice(0, 3)}</span>
            <strong>{d.date.slice(-2)}</strong>
            <small>{d.start && !d.end ? "En cours" : formatHours(workMinutes(d))}</small>
          </Link>
        ))}
      </nav>
      {!prefill && <p role="alert">Bons indisponibles. Vous pouvez saisir les convois manuellement.</p>}
      {prefill && prefill.overflow > 0 && (
        <p role="status">Trois convois sont déjà renseignés. Bons supplémentaires pour cette journée : {prefill.overflow}.</p>
      )}
      <DayEditor key={`${date}:${(prefill?.initial ?? saved).handledBons.join(",")}`} initial={prefill?.initial ?? saved} filled={prefill?.filled ?? []} />
    </main>
  );
}
