import type { ISODate, Qm } from "../types";

const DAY = 86_400_000;
const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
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

/*
 * Week numbers (SEM). Week 1 starts on the first Monday of the year and a week belongs to the year
 * of its Monday: SEM 1 of 2026 = 05/01–11/01/2026, and 01/01–04/01/2026 are SEM 52 of 2025.
 * This is not the ISO week. PKG_CONCILIACION_CC (F_SEMANA_CC, F_ABONO_LUNES) uses the same rule.
 */

/** Monday of week 1 of `year`: the Monday on or before January 7 is always the first one. */
const primerLunes = (year: number): ISODate => weekStart(`${year}-01-07`);

/** Year a week belongs to: the year of its Monday. */
export const anioSemana = (iso: ISODate): number => fromISO(weekStart(iso)).getUTCFullYear();

/** Week number (SEM) of a day. */
export function semNumber(iso: ISODate): number {
  const lunes = weekStart(iso);
  const desde = primerLunes(anioSemana(lunes));
  return Math.round((fromISO(lunes).getTime() - fromISO(desde).getTime()) / (7 * DAY)) + 1;
}

/** Monday of week `week` of `year`. Past the last week it falls in the next year. */
export const lunesSemana = (year: number, week: number): ISODate => addDays(primerLunes(year), (week - 1) * 7);

/** 52 or 53: the weeks whose Monday falls in `year`. */
export const semanasDelAnio = (year: number): number => semNumber(addDays(primerLunes(year + 1), -7));

export const fmtShort = (iso: ISODate) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};
/** Date with its day of the week: "Lun 12/10/2026". */
export const fmtDay = (iso: ISODate) =>
  `${DOW[fromISO(iso).getUTCDay()]} ${fmtShort(iso)}`;
/** Same for a date the API sends as text ("12/10/2026" or "12/10/2026 14:05"): "Lun 12/10/2026 14:05". */
export function fmtDayText(s: string): string {
  const r = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s.trim());
  return r ? `${DOW[fromISO(`${r[3]}-${r[2]}-${r[1]}`).getUTCDay()]} ${s.trim()}` : s;
}
/** Amount with 2 decimals and no currency, for the detail cells of the tables. */
export const fmtNum = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Amount in soles, for totals and figures read on their own: "S/ 1,004,215.04", "-S/ 500.00". */
export const fmtMoney = (n: number) => (n < 0 ? `-S/ ${fmtNum(-n)}` : `S/ ${fmtNum(n)}`);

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

