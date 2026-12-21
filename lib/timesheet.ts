import { z } from "zod";

const time = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  .or(z.literal(""));
const amount = z.number().int().min(0).max(100000);
const mission = z.object({
  transporter: z.string().trim().max(120),
  pickup: time,
  dropoff: time,
  pickupPlace: z.string().trim().max(120).default(""),
  dropoffPlace: z.string().trim().max(120).default(""),
});
export const daySchema = z.object({
  date: z.iso.date(),
  start: time,
  end: time,
  restMinutes: z.number().int().min(0).max(1439).default(0),
  missions: z.array(mission).length(3),
  handledBons: z.array(z.uuid()).default([]),
  breakfast: amount,
  lunch: amount,
  dinner: amount,
  rf: amount,
});
export type WorkDay = z.infer<typeof daySchema>;
export function emptyDay(date: string): WorkDay {
  return {
    date,
    handledBons: [],
    start: "",
    end: "",
    restMinutes: 0,
    missions: Array.from({ length: 3 }, () => ({
      transporter: "",
      pickup: "",
      dropoff: "",
      pickupPlace: "",
      dropoffPlace: "",
    })),
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    rf: 0,
  };
}
function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function daySpanMinutes(day: Pick<WorkDay, "start" | "end">) {
  return day.start && day.end
    ? (minutes(day.end) - minutes(day.start) + 1440) % 1440
    : 0;
}
export function workMinutes(day: WorkDay) {
  return Math.max(0, daySpanMinutes(day) - day.restMinutes);
}
export function dayStatus(day: Pick<WorkDay, "start" | "end">) {
  return day.start && day.end ? "Terminée" : day.start ? "En cours" : "Horaires non renseignés";
}
export function hoursError(day: WorkDay) {
  if (day.end && !day.start) return "Renseignez le début de la journée avant sa fin.";
  if (day.start && day.end && day.restMinutes > daySpanMinutes(day)) {
    return "Le temps de repos ne peut pas dépasser la durée de la journée.";
  }
  return null;
}
export function expenses(day: WorkDay) {
  return day.breakfast + day.lunch + day.dinner + day.rf;
}
export const formatHours = (value: number) =>
  `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, "0")}`;
export const formatMoney = (value: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    value / 100,
  );
export function addDays(date: string, count: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export function monday(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return addDays(date, -((d.getUTCDay() + 6) % 7));
}
export function todayParis() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));

export const expenseFields = [
  { key: "breakfast", label: "Petit-déjeuner", rate: 914 },
  { key: "lunch", label: "Repas du midi", rate: 1685 },
  { key: "dinner", label: "Repas du soir", rate: 1685 },
  { key: "rf", label: "Nuit", rate: 2789 },
] as const;
