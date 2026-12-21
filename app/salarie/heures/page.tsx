import Link from "next/link";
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
  const week = monday(date),
    all = await getEmployeeDays(employee.user_id, date);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(week, i);
    return all.find((d) => d.date === day) ?? emptyDay(day);
  });
  const month = all.filter((d) => d.date.slice(0, 7) === date.slice(0, 7));
  return (
    <main className="employee-main">
      <h1>Feuille d’heures et frais</h1>
      <div className="employee-week">
        <Link href={`?date=${addDays(date, -7)}`} aria-label="Semaine précédente">←</Link>
        <strong>
          {dayLabel(week)} – {dayLabel(addDays(week, 6))}
        </strong>
        <Link href={`?date=${addDays(date, 7)}`} aria-label="Semaine suivante">→</Link>
      </div>
      <div className="employee-card">
        <h2>Total semaine</h2>
        <div className="employee-totals">
          <strong>
            {formatHours(days.reduce((n, d) => n + workMinutes(d), 0))}
          </strong>
          <strong>
            {formatMoney(days.reduce((n, d) => n + expenses(d), 0))}
          </strong>
        </div>
        <p>
          Total du mois ·{" "}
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
            <small>{formatHours(workMinutes(d))}</small>
          </Link>
        ))}
      </nav>
      <DayEditor key={date} initial={days.find((d) => d.date === date)!} />
    </main>
  );
}
