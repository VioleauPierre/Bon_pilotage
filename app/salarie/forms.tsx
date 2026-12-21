"use client";

import { useActionState, useState } from "react";
import { dayLabel, dayStatus, hoursError, expenseFields, expenses, formatHours, formatMoney, workMinutes, type WorkDay } from "@/lib/timesheet";
import { recordDay } from "./actions";

export function DayEditor({ initial, filled }: { initial: WorkDay; filled: number[] }) {
  const [day, setDay] = useState(initial);
  const [message, action, pending] = useActionState(recordDay, "");
  return (
    <form action={action} className="employee-card employee-form">
      <input type="hidden" name="date" value={day.date} />
      {day.handledBons.map(id => <input key={id} type="hidden" name="handledBon" value={id} />)}
      <h2>{dayLabel(day.date)}</h2>
      <div className="employee-grid">
        <label>
          Début de journée de travail
          <input
            type="time"
            name="start"
            value={day.start}
            onChange={(e) => setDay({ ...day, start: e.target.value })}
          />
        </label>
        <label>
          Fin de journée de travail
          <input
            type="time"
            name="end"
            value={day.end}
            onChange={(e) => setDay({ ...day, end: e.target.value })}
          />
        </label>
        <label>
          Temps de repos (minutes)
          <input type="number" name="restMinutes" min={0} max={1439} step={1}
            value={day.restMinutes || ""}
            placeholder="0"
            onChange={(e) => setDay({ ...day, restMinutes: e.target.value === "" ? 0 : Number(e.target.value) })} />
        </label>
      </div>
      <p role="status">{hoursError(day) ?? (day.start && !day.end ? "Journée en cours : vous pouvez enregistrer maintenant et compléter ce soir." : dayStatus(day))}</p>
      <h3>Transporteurs et convois</h3>
      {day.missions.map((mission, i) => (
        <details className="employee-mission" key={i}
          open={i === 0 || Object.values(initial.missions[i]).some(Boolean)}>
          <summary>Convoi {i + 1}{filled.includes(i) && <small> · Prérempli depuis un bon</small>}</summary>
          <fieldset aria-label={`Convoi ${i + 1}`}>
            <label>
              Transporteur
              <input
                name={`transporter${i}`}
                value={mission.transporter}
                onChange={(e) =>
                  setDay({
                    ...day,
                    missions: day.missions.map((m, j) =>
                      j === i ? { ...m, transporter: e.target.value } : m,
                    ),
                  })
                }
              />
            </label>
            <div className="employee-grid">
              <label>
                Prise en charge
                <input
                  type="time"
                  name={`pickup${i}`}
                  value={mission.pickup}
                  onChange={(e) =>
                    setDay({
                      ...day,
                      missions: day.missions.map((m, j) =>
                        j === i ? { ...m, pickup: e.target.value } : m,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Dépose
                <input
                  type="time"
                  name={`dropoff${i}`}
                  value={mission.dropoff}
                  onChange={(e) =>
                    setDay({
                      ...day,
                      missions: day.missions.map((m, j) =>
                        j === i ? { ...m, dropoff: e.target.value } : m,
                      ),
                    })
                  }
                />
              </label>
            </div>
            <div className="employee-grid">
              <label>Lieu de prise en charge
                <input name={`pickupPlace${i}`} value={mission.pickupPlace} maxLength={120}
                  onChange={(event) => setDay({
                    ...day,
                    missions: day.missions.map((entry, index) =>
                      index === i ? { ...entry, pickupPlace: event.target.value } : entry),
                  })} />
              </label>
              <label>Lieu de dépose
                <input name={`dropoffPlace${i}`} value={mission.dropoffPlace} maxLength={120}
                  onChange={(event) => setDay({
                    ...day,
                    missions: day.missions.map((entry, index) =>
                      index === i ? { ...entry, dropoffPlace: event.target.value } : entry),
                  })} />
              </label>
            </div>
          </fieldset>
        </details>
      ))}
      <h3>Frais de la journée</h3>
      <div className="employee-grid">
        {expenseFields.map(({ key, label, rate }) => (
          <label key={key}>
            {label}
            <span className="employee-expense">
              <input
                name={key}
                type="checkbox"
                checked={day[key] > 0}
                onChange={(event) => setDay({ ...day, [key]: event.target.checked ? rate : 0 })}
              />
              {formatMoney(day[key] || rate)}
            </span>
          </label>
        ))}
      </div>
      <div className="employee-totals">
        <strong>Temps travaillé : {day.start && day.end ? formatHours(workMinutes(day)) : "—"}</strong>
        <strong>{formatMoney(expenses(day))}</strong>
      </div>
      {message && <p role="status">{message}</p>}
      <button disabled={pending || Boolean(hoursError(day))} className="employee-primary">
        {pending ? "Enregistrement…" : day.start && !day.end ? "Enregistrer le début de journée" : "Enregistrer la journée"}
      </button>
    </form>
  );
}
