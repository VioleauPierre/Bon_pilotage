"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { dayLabel, dayStatus, expenseFields, formatHours, formatMoney, type WorkDay } from "@/lib/timesheet";

type Entry = Pick<WorkDay, "date" | "start" | "end" | "restMinutes" | "breakfast" | "lunch" | "dinner" | "rf"> & {
  minutes: number;
  cents: number;
};
type Person = { id: string; name: string; entries: Record<string, Entry> };

export function MonthlyCalendar({ month, people, today, employee }: {
  month: string;
  people: Person[];
  today: string;
  employee?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<{ name: string; entry: Entry }>();
  const first = new Date(month + "-01T12:00:00Z");
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const dates = Array.from({ length: count }, (_, index) => {
    const date = month + "-" + String(index + 1).padStart(2, "0");
    const weekday = (first.getUTCDay() + index) % 7;
    const style = date === today ? "is-today" : weekday === 0 || weekday === 6 ? "is-weekend" : "";
    return { date, style, weekday: ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"][weekday] };
  });
  const title = first.toLocaleDateString("fr-FR", {month:"long", year:"numeric", timeZone:"UTC"});
  function monthLink(delta: number) {
    const next = new Date(first);
    next.setUTCMonth(first.getUTCMonth() + delta);
    const query = new URLSearchParams({ month: next.toISOString().slice(0, 7) });
    if (employee) query.set("employee", employee);
    return "?" + query;
  }

  return (
    <section className="admin-panel calendar" aria-label="Calendrier des heures et frais">
      <div className="calendar-head">
        <div>
          <h2>{title}</h2>
          <p>Choisissez une journée renseignée pour voir les frais.</p>
        </div>
        <div className="admin-inline-actions">
          <Link className="admin-button" aria-label="Mois précédent" href={monthLink(-1)}>‹</Link>
          <Link className="admin-button" aria-label="Mois suivant" href={monthLink(1)}>›</Link>
        </div>
      </div>
      <div className="calendar-scroll" tabIndex={0} role="region" aria-label="Calendrier mensuel défilant">
        <table>
          <thead><tr>
            <th scope="col">Salarié <small>Total du mois</small></th>
            {dates.map(({date, style, weekday}) => <th key={date} scope="col" className={style}>
              <small>{weekday}</small>{date.slice(-2)}
            </th>)}
          </tr></thead>
          <tbody>{people.map(({id, name, entries}) => {
            const values = Object.values(entries);
            return <tr key={id}>
              <th scope="row">
                <Link href={`?month=${month}&employee=${id}`}>{name}</Link>
                <small>{formatHours(values.reduce((sum, item) => sum + item.minutes, 0))}</small>
                <small>{formatMoney(values.reduce((sum, item) => sum + item.cents, 0))}</small>
              </th>
              {dates.map(({date, style}) => {
                const entry = entries[date];
                return <td key={date} className={style}>
                  {entry ? <button type="button" aria-haspopup="dialog"
                    aria-label={`${name}, ${dayLabel(date)}, ${entry.start && !entry.end ? "En cours" : formatHours(entry.minutes)}, ${formatMoney(entry.cents)}`}
                    onClick={() => {
                      setDetail({name, entry});
                      dialog.current?.showModal();
                    }}>
                    {entry.start && !entry.end ? "En cours" : formatHours(entry.minutes)}
                    <small>{formatMoney(entry.cents)}</small>
                  </button> : <span aria-label="Aucune saisie">—</span>}
                </td>;
              })}
            </tr>;
          })}</tbody>
        </table>
      </div>
      {people.length === 0 && <p className="admin-empty">Aucun salarié à afficher.</p>}
      <dialog ref={dialog} aria-labelledby="calendar-title">
        <form method="dialog"><button className="admin-button" aria-label="Fermer">×</button></form>
        {detail && <>
          <h2 id="calendar-title">{detail.name}</h2>
          <p>{dayLabel(detail.entry.date)} · {dayStatus(detail.entry)}{detail.entry.end ? ` · ${formatHours(detail.entry.minutes)}` : ""}</p>
          {detail.entry.start && <p>{detail.entry.start} – {detail.entry.end || "à compléter"}</p>}
          <p>Temps de repos : {formatHours(detail.entry.restMinutes)}</p>
          <dl>
            {expenseFields.map(({key, label}) => <div key={key}><dt>{label}</dt><dd>{formatMoney(detail.entry[key])}</dd></div>)}
            <div><dt>Total des frais</dt><dd>{formatMoney(detail.entry.cents)}</dd></div>
          </dl>
        </>}
      </dialog>
    </section>
  );
}
