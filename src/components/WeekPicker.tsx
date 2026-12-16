import type { ISODate } from '../types';
import { addDays, fmtShort, isoWeekMonday, isoWeeksInYear, isoYear, semNumber, todayISO, weekRange, weekStart } from '../lib/utils';

const btn =
  'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem';
const field =
  'rounded border border-slate-300 bg-white px-2 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem';

/** The sales APIs return data from 2026 onwards. */
const PRIMER_ANIO = 2026;

interface Props {
  day: ISODate;
  onChange: (d: ISODate) => void;
  weeks: number;
  onWeeksChange: (n: number) => void;
}

/** "SEM 48" or "SEM 52/2025" when the range crosses years. */
const semLabel = (iso: ISODate, conAnio: boolean) => `${semNumber(iso)}${conAnio ? `/${isoYear(iso)}` : ''}`;

/** Week search (by week number, or by day) and number of weeks shown, shared by every tab. */
export function WeekPicker({ day, onChange, weeks, onWeeksChange }: Props) {
  const { from, to } = weekRange(day, weeks);
  const today = todayISO();
  const isLatest = weekStart(day) >= weekStart(today); // already in the current week
  const pick = (d: ISODate) => onChange(d > today ? today : d); // never past today

  const anio = isoYear(day);
  const semana = semNumber(day);
  const anioActual = isoYear(today);
  const primero = Math.min(PRIMER_ANIO, anio, anioActual); // includes the chosen year if ‹ went back further
  const anios = Array.from({ length: anioActual - primero + 1 }, (_, i) => primero + i);
  // Weeks of the chosen year up to the current one (no future weeks)
  const ultimaSemana = anio === anioActual ? semNumber(today) : isoWeeksInYear(anio);
  const semanas = Array.from({ length: ultimaSemana }, (_, i) => i + 1);

  /** Same week number in the new year, or its last available week. */
  const cambiarAnio = (y: number) => {
    const max = y === anioActual ? semNumber(today) : isoWeeksInYear(y);
    pick(isoWeekMonday(y, Math.min(semana, max)));
  };

  const cruzaAnio = isoYear(from) !== isoYear(to);
  const semFrom = semLabel(from, cruzaAnio);
  const semTo = semLabel(to, cruzaAnio);

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button className={btn} aria-label="Semana anterior" onClick={() => pick(addDays(day, -7))}>
        ‹
      </button>
      <label className="flex items-center gap-2 text-sm font-medium">
        SEMANA
        <select value={semana} onChange={(e) => pick(isoWeekMonday(anio, Number(e.target.value)))} className={field}>
          {semanas.map((s) => {
            const lunes = isoWeekMonday(anio, s);
            return (
              <option key={s} value={s}>
                SEM {s} · {fmtShort(lunes).slice(0, 5)} al {fmtShort(addDays(lunes, 6)).slice(0, 5)}
              </option>
            );
          })}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        de
        <select value={anio} onChange={(e) => cambiarAnio(Number(e.target.value))} className={field} aria-label="Año">
          {anios.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <button className={btn} aria-label="Semana siguiente" disabled={isLatest} onClick={() => pick(addDays(day, 7))}>
        ›
      </button>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        O DÍA
        <input
          type="date"
          max={today}
          value={day}
          onChange={(e) => e.target.value && pick(e.target.value)}
          className={field}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        SEMANAS A MOSTRAR
        <select value={weeks} onChange={(e) => onWeeksChange(Number(e.target.value))} className={field}>
          {[1, 2, 4, 8].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? '1 semana' : `${n} semanas hasta la elegida`}
            </option>
          ))}
        </select>
      </label>
      <span className="text-sm font-medium text-slate-700">
        SEM {semFrom === semTo ? semFrom : `${semFrom} – ${semTo}`}: {fmtShort(from)} al {fmtShort(to)}
      </span>
    </div>
  );
}
