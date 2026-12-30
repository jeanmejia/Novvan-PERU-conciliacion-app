import type { ISODate } from '../types';
import { addDays, fmtDay, fmtShort, lunesSemana, semanasDelAnio, anioSemana, semNumber, todayISO, weekRange, weekStart } from '../lib/utils';
import { Desplegable } from './Desplegable';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem';
const btn = `rounded border border-slate-300 bg-white px-2.5 py-1 text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white ${focus}`;
const field = `w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm ${focus}`;
const etiqueta = 'block text-xs font-medium text-slate-500';

/** The sales APIs return data from 2026 onwards. */
const PRIMER_ANIO = 2026;

/** Options of "Semanas a mostrar". */
export const SEMANAS_OPCIONES = [1, 2, 4, 8];

interface Props {
  day: ISODate;
  onChange: (d: ISODate) => void;
  weeks: number;
  onWeeksChange: (n: number) => void;
}

/** "48" or "52/2025" when the range crosses years. */
const semLabel = (iso: ISODate, conAnio: boolean) => `${semNumber(iso)}${conAnio ? `/${anioSemana(iso)}` : ''}`;

/** "SEM 48" or "SEM 45 – 48" of the weeks shown. */
export function semanasTexto(day: ISODate, weeks: number) {
  const { from, to } = weekRange(day, weeks);
  const cruzaAnio = anioSemana(from) !== anioSemana(to);
  const a = semLabel(from, cruzaAnio);
  const b = semLabel(to, cruzaAnio);
  return `SEM ${a === b ? a : `${a} – ${b}`}`;
}

function CalendarioIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="12" rx="1.5" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Week search, shared by every tab: a button with the weeks shown that opens a panel to pick
 * the week (by number or by day) and how many weeks to show. Changes apply as they are made.
 */
export function WeekPicker({ day, onChange, weeks, onWeeksChange }: Props) {
  const { from, to } = weekRange(day, weeks);
  const today = todayISO();
  const isLatest = weekStart(day) >= weekStart(today); // already in the current week
  const pick = (d: ISODate) => onChange(d > today ? today : d); // never past today

  const anio = anioSemana(day);
  const semana = semNumber(day);
  const anioActual = anioSemana(today);
  const primero = Math.min(PRIMER_ANIO, anio, anioActual); // includes the chosen year if ‹ went back further
  const anios = Array.from({ length: anioActual - primero + 1 }, (_, i) => primero + i);
  // Weeks of the chosen year up to the current one (no future weeks)
  const ultimaSemana = anio === anioActual ? semNumber(today) : semanasDelAnio(anio);
  const semanas = Array.from({ length: ultimaSemana }, (_, i) => i + 1);

  /** Same week number in the new year, or its last available week. */
  const cambiarAnio = (y: number) => {
    const max = y === anioActual ? semNumber(today) : semanasDelAnio(y);
    pick(lunesSemana(y, Math.min(semana, max)));
  };

  const rango = `${fmtDay(from)} al ${fmtDay(to)}`;

  return (
    <div className="flex items-center gap-1">
      <button className={`${btn} border-transparent bg-transparent px-2`} aria-label="Semana anterior" onClick={() => pick(addDays(day, -7))}>
        ‹
      </button>
      <Desplegable
        etiqueta={`Buscar semana. Mostrando ${semanasTexto(day, weeks)}: ${rango}`}
        className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        boton={
          <>
            <span className="text-slate-500">
              <CalendarioIcon />
            </span>
            <span className="whitespace-nowrap font-semibold text-sem">{semanasTexto(day, weeks)}</span>
            {/* At xl the header holds everything in one row: there the range is shortened, and left out when
                the weeks already carry their year ("SEM 52/2025 – 3/2026") and the row is full */}
            <span className="hidden whitespace-nowrap text-slate-600 md:inline xl:hidden min-[1700px]:inline">{rango}</span>
            <span className={`hidden whitespace-nowrap text-slate-600 min-[1700px]:hidden ${anioSemana(from) === anioSemana(to) ? 'xl:inline' : 'min-[1360px]:inline'}`}>
              {fmtShort(from).slice(0, 5)} – {fmtShort(to).slice(0, 5)}
            </span>
            <span className="text-xs text-slate-400" aria-hidden="true">▾</span>
          </>
        }
      >
        {(cerrar) => (
          <div className="w-80 space-y-3 p-4">
            <div className="grid grid-cols-[1fr_5.5rem] gap-2">
              <label>
                <span className={etiqueta}>Semana</span>
                <select value={semana} onChange={(e) => pick(lunesSemana(anio, Number(e.target.value)))} className={`${field} mt-1`}>
                  {semanas.map((s) => {
                    const lunes = lunesSemana(anio, s);
                    return (
                      <option key={s} value={s}>
                        SEM {s} · {fmtShort(lunes).slice(0, 5)} al {fmtShort(addDays(lunes, 6)).slice(0, 5)}
                      </option>
                    );
                  })}
                </select>
              </label>
              <label>
                <span className={etiqueta}>Año</span>
                <select value={anio} onChange={(e) => cambiarAnio(Number(e.target.value))} className={`${field} mt-1`}>
                  {anios.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className={etiqueta}>O la semana de un día</span>
              <input type="date" max={today} value={day} onChange={(e) => e.target.value && pick(e.target.value)} className={`${field} mt-1`} />
            </label>
            <label className="block">
              <span className={etiqueta}>Semanas a mostrar</span>
              <select value={weeks} onChange={(e) => onWeeksChange(Number(e.target.value))} className={`${field} mt-1`}>
                {SEMANAS_OPCIONES.map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? '1 semana' : `${n} semanas hasta la elegida`}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                className={btn}
                disabled={isLatest}
                title={isLatest ? 'Ya estás en la semana actual' : `Ir a la SEM ${semNumber(today)}`}
                onClick={() => pick(today)}
              >
                Semana actual
              </button>
              <button className={`rounded bg-sem px-3 py-1 text-sm font-medium text-white hover:bg-sem/90 ${focus}`} onClick={cerrar}>
                Listo
              </button>
            </div>
          </div>
        )}
      </Desplegable>
      <button className={`${btn} border-transparent bg-transparent px-2`} aria-label="Semana siguiente" disabled={isLatest} onClick={() => pick(addDays(day, 7))}>
        ›
      </button>
    </div>
  );
}
