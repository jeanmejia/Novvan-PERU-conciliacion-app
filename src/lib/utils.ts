import type { ISODate, Qm } from "../types";

const DAY = 86_400_000;
const DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const pad = (n: number) => String(n).padStart(2, "0");

export const fromISO = (iso: ISODate) => new Date(`${iso}T00:00:00Z`);
export const toISO = (d: Date): ISODate => d.toISOString().slice(0, 10);
export const addDays = (iso: ISODate, n: number): ISODate =>
  toISO(new Date(fromISO(iso).getTime() + n * DAY));
export const todayISO = (): ISODate => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Lunes de la semana (lunes a domingo) que contiene la fecha. */
export function weekStart(iso: ISODate): ISODate {
  const dow = (fromISO(iso).getUTCDay() + 6) % 7; // lunes = 0
  return addDays(iso, -dow);
}
export const weekDates = (iso: ISODate): ISODate[] =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

/**
 * Número de semana (SEM). La semana 1 empieza el primer lunes del año:
 * así SEM 22 = 01–07 jun 2026, como en Formato_CC.xlsx (no es semana ISO).
 */
/** SEM = ISO 8601 week number (same as the SEMANA field returned by the APIs). */
export function semNumber(iso: ISODate): number {
  const thursday = addDays(weekStart(iso), 3); // the ISO week belongs to the year of its Thursday
  const jan1 = `${fromISO(thursday).getUTCFullYear()}-01-01`;
  return (
    Math.floor(
      (fromISO(thursday).getTime() - fromISO(jan1).getTime()) / (7 * DAY),
    ) + 1
  );
}

export const fmtShort = (iso: ISODate) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};
export const fmtDay = (iso: ISODate) =>
  `${DOW[fromISO(iso).getUTCDay()]} ${fmtShort(iso)}`;
export const fmtMoney = (n: number) =>
  `S/.${n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const qm = (x?: Qm): (number | null)[] => [
  x?.cant ?? null,
  x?.monto ?? null,
];

/** Range covering `weeks` whole weeks (Monday to Sunday) that ends with the week of `day`. */
export function weekRange(day: ISODate, weeks: number): { from: ISODate; to: ISODate } {
  const to = addDays(weekStart(day), 6);
  return { from: addDays(to, -(weeks * 7 - 1)), to };
}

/** Monday of ISO week `week` of `year` (January 4 always falls in week 1). */
export const isoWeekMonday = (year: number, week: number): ISODate =>
  addDays(weekStart(`${year}-01-04`), (week - 1) * 7);

/** ISO year of a day: the year of the Thursday of its week (29/12/2025 belongs to 2026). */
export const isoYear = (iso: ISODate): number => fromISO(addDays(weekStart(iso), 3)).getUTCFullYear();

/** 52 or 53: December 28 always falls in the last ISO week of its year. */
export const isoWeeksInYear = (year: number): number => semNumber(`${year}-12-28`);
