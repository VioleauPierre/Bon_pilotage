import { pilotKey } from "./pilot-names";
import { daySchema, type WorkDay } from "./timesheet";

type Bon = {
  id: string;
  employee_id: string | null;
  pilot_name: string;
  pilot_names: string[];
  pickup_date: string;
  pickup_time: string;
  end_time: string;
  transporter: string;
  departure_city: string;
  arrival_city: string;
};

export function prefillConvoys(day: WorkDay, bons: Bon[], employeeId: string, roster: {user_id: string; pilot_name: string}[]) {
  const employee = roster.find(person => person.user_id === employeeId);
  const name = employee && pilotKey(employee.pilot_name);
  const unique = name && roster.filter(person => pilotKey(person.pilot_name) === name).length === 1;
  const missions = [...day.missions];
  const known = new Set(day.handledBons);
  const matched = new Set<number>();
  const filled: number[] = [];
  let overflow = 0;

  for (const bon of bons) {
    if (bon.pickup_date !== day.date || known.has(bon.id)) continue;
    if (bon.employee_id !== employeeId) {
      if (!unique) continue;
      const names = bon.pilot_names?.length ? bon.pilot_names : bon.pilot_name.split(",");
      // The first pilot of an authenticated bon is its owner, identified by UUID.
      const companions = bon.employee_id ? names.slice(1) : names;
      if (!companions.some(person => pilotKey(person) === name)) continue;
    }
    const candidate = daySchema.shape.missions.element.safeParse({
      transporter: bon.transporter,
      pickup: bon.pickup_time.slice(0, 5),
      dropoff: bon.end_time?.slice(0, 5) ?? "",
      pickupPlace: bon.departure_city,
      dropoffPlace: bon.arrival_city,
    });
    if (!candidate.success) continue;
    const mission = candidate.data;
    const existing = missions.findIndex((entry, index) =>
      !matched.has(index) && entry.transporter.trim().toLowerCase() === mission.transporter.toLowerCase()
      && entry.pickup === mission.pickup && entry.dropoff === mission.dropoff);
    if (existing >= 0) {
      matched.add(existing);
      known.add(bon.id);
      continue;
    }
    const slot = missions.findIndex(entry => !Object.values(entry).some(Boolean));
    if (slot < 0) {
      overflow++;
      continue;
    }
    missions[slot] = mission;
    matched.add(slot);
    filled.push(slot);
    known.add(bon.id);
  }
  return { initial: { ...day, missions, handledBons: [...known] }, filled, overflow };
}
