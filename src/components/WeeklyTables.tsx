import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addDays, fmtDay, semNumber, todayISO, weekStart } from '../lib/utils';
import type { ISODate } from '../types';
import { GroupedTable, totalsRow, type Cell, type ColKind, type HeadCell } from './GroupedTable';

/** View of the week detail panel: the days, or the extra view (e.g. the breakdown per operator). */
export type VistaDetalle = 'dia' | 'extra';

/** Second tab of the week detail, next to "POR DÍA" (e.g. the breakdown per operator). */
export interface DetalleExtra {
  label: string;
  render: (monday: ISODate) => ReactNode;
}

/** Column at the right of the weekly table whose data only exists per week, so the table by day does not have it. */
export interface ColumnaSemana {
  head: HeadCell;
  kind: ColKind;
  valor: (monday: ISODate) => Cell;
}

interface Props {
  from: ISODate; // Monday of the oldest week
  to: ISODate; // Sunday of the newest week
  /** Header rows of the data columns only: SEM, DEL / AL and FECHA are added here. */
  head: HeadCell[][];
  /** Kinds of the data columns only. */
  cols: ColKind[];
  /** Data cells of one day; null where there is no data. */
  cellsFor: (fecha: ISODate) => Cell[];
  /** Fills in the data cells worked out from others (e.g. a %), in the days and in every total. */
  completar?: (cells: Cell[]) => Cell[];
  /** Class of the SEM, DEL / AL and FECHA headers. */
  leadClass?: string;
  /** True when the period has no data at all: shows a message instead of the tables. */
  empty?: boolean;
  columnaSemana?: ColumnaSemana;
  detalleExtra?: DetalleExtra;
  /** State badge shown next to the week number (e.g. ✓ cuadra, ✕ falta abonar). */
  marcaSemana?: (monday: ISODate) => ReactNode;
  /**
   * Content above the weekly table (the indicators), for the week opened in the table
   * or, while none is open, the week searched (the newest one).
   */
  beforeWeeks?: (monday: ISODate) => ReactNode;
  /** Content between the weekly table and the week detail. */
  afterWeeks?: ReactNode;
}

/** Column kinds of the weekly table: like the ones by day, with the percentages in bold. */
export const colsSemanales = (cols: ColKind[]): ColKind[] => cols.map((k) => (k === 'pct' ? 'pctBold' : k));
/** The totals row of the weekly table leaves its percentages blank (the one by day shows them). */
export const sinPorcentajes = (row: Cell[], kinds: ColKind[]): Cell[] => row.map((v, i) => (kinds[i] === 'pctBold' ? '' : v));

/** Marks the week that has not ended yet: its totals are still partial. */
function EnCurso() {
  return (
    <span
      className="ml-1.5 inline-block rounded-full bg-amber-100 px-1.5 py-px align-middle text-[10px] font-semibold text-amber-800"
      title="La semana todavía no termina: sus montos son parciales."
    >
      EN CURSO
    </span>
  );
}

/**
 * Weekly table plus one detail panel for the week the user opens, with the days and,
 * when detalleExtra is given, a second tab (e.g. the breakdown per operator).
 */
export function WeeklyTables({ from, to, head, cols, cellsFor, completar = (c) => c, leadClass = 'bg-white text-slate-900', empty, columnaSemana, detalleExtra, marcaSemana, beforeWeeks, afterWeeks }: Props) {
  // Week opened and its view; null = closed (with a single week the detail opens by itself)
  const [sel, setSel] = useState<{ monday: ISODate; vista: VistaDetalle } | null>(null);
  const detalleRef = useRef<HTMLElement>(null);

  // Opening a week brings its detail into view when it opens below the visible area (long tables)
  useEffect(() => {
    const el = detalleRef.current;
    if (!sel || !el) return;
    if (el.getBoundingClientRect().top > window.innerHeight - 120) {
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
    }
  }, [sel?.monday]); // only when another week opens, not when the view changes
  if (empty) return <p className="text-sm text-slate-600">No hay información para las semanas seleccionadas.</p>;

  const span = (h: HeadCell): HeadCell => ({ ...h, rowSpan: head.length });
  const lead = (label: string) => span({ label, className: leadClass });
  // DEL and AL share one column, both dates in one line: "Lun 14/12/2026 - Dom 20/12/2026"
  const weekHead = [[lead('SEM'), lead('DEL / AL'), ...head[0], ...(columnaSemana ? [span(columnaSemana.head)] : [])], ...head.slice(1)];
  const dayHead = [[lead('FECHA'), ...head[0]], ...head.slice(1)];
  const weekCols: ColKind[] = ['text', 'shortDate', ...colsSemanales(cols), ...(columnaSemana ? [columnaSemana.kind] : [])];
  const dayCols: ColKind[] = ['date', ...cols];

  /** Totals row whose worked-out data cells come from the totals themselves, not from a sum. */
  const totales = (label: string, rows: Cell[][], kinds: ColKind[]) => {
    const row = totalsRow(label, rows, kinds);
    const n = kinds === weekCols ? 2 : 1; // SEM and DEL / AL, or FECHA
    const fin = n + cols.length; // the column that only exists per week, if any, comes after the data
    return [...row.slice(0, n), ...completar(row.slice(n, fin)), ...row.slice(fin)];
  };

  const weeks: { del: ISODate; al: ISODate; days: Cell[][]; row: Cell[] }[] = [];
  for (let monday = from; monday <= to; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((f) => [f, ...completar(cellsFor(f))]);
    // A week's values are the sums of its days (the label slot is dropped)
    const sums = totales('', days, dayCols).slice(1);
    weeks.push({ del: monday, al: addDays(monday, 6), days, row: [String(semNumber(monday)), monday, ...sums, ...(columnaSemana ? [columnaSemana.valor(monday)] : [])] });
  }

  const unica = weeks.length === 1;
  const week = weeks.find((w) => w.del === sel?.monday) ?? (unica ? weeks[0] : undefined);
  const extra = detalleExtra;
  const vista: VistaDetalle = extra && sel?.vista === 'extra' && week?.del === sel.monday ? 'extra' : 'dia';
  const abrir = (monday: ISODate, v: VistaDetalle) => setSel({ monday, vista: v });
  const weekRows = weeks.map((w) => w.row);
  const current = weekStart(todayISO()); // Monday of the week in progress
  const tab = (activa: boolean) =>
    `border-b-2 px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${
      activa ? 'border-sem text-sem' : 'border-transparent text-slate-600 hover:text-slate-900'
    }`;

  // Week of the indicators: the one opened in the table, else the one searched (the newest)
  const elegida = week?.del ?? weeks[weeks.length - 1].del;

  return (
    <div className="space-y-5">
      {beforeWeeks?.(elegida)}
      <section className="space-y-2">
        <p className="text-center text-xs text-slate-600">
          {!unica && 'Haz clic en una semana para ver su detalle. '}Montos en soles (S/).
        </p>
        <GroupedTable
          headRows={weekHead}
          cols={weekCols}
          rows={weekRows}
          footer={weekRows.length > 1 ? sinPorcentajes(totales('Total', weekRows, weekCols), weekCols) : undefined}
          // Changing week keeps the view the user was on
          onRowClick={(i) => abrir(weeks[i].del, vista)}
          activeRow={week ? weeks.indexOf(week) : undefined}
          renderCell={(r, c, v) => {
            const monday = weeks[r].del;
            if (c === 1) return `${fmtDay(monday)} - ${fmtDay(weeks[r].al)}`;
            if (c !== 0) return undefined;
            // The week in progress already says EN CURSO: no badge for it
            return monday === current ? <>{v}<EnCurso /></> : <>{v}{marcaSemana?.(monday)}</>;
          }}
        />
      </section>
      {afterWeeks}
      {week && (
        // scroll-mt: room for the fixed page header when scrolled into view
        <section ref={detalleRef} className="scroll-mt-44 space-y-3 rounded border border-slate-300 bg-white p-3" aria-label="Detalle de la semana">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
            <h2 className="text-sm font-semibold">
              DETALLE · SEM {semNumber(week.del)}: {fmtDay(week.del)} AL {fmtDay(week.al)}
              {week.del === current && <EnCurso />}
            </h2>
            <div className="flex items-center gap-2">
              {extra && (
                <div role="tablist" aria-label="Vista del detalle" className="flex">
                  <button type="button" role="tab" aria-selected={vista === 'dia'} className={tab(vista === 'dia')} onClick={() => abrir(week.del, 'dia')}>
                    POR DÍA
                  </button>
                  <button type="button" role="tab" aria-selected={vista === 'extra'} className={tab(vista === 'extra')} onClick={() => abrir(week.del, 'extra')}>
                    {extra.label}
                  </button>
                </div>
              )}
              {!unica && (
                <button
                  type="button"
                  onClick={() => setSel(null)}
                  className="mb-1 rounded border border-slate-300 bg-white px-2.5 py-0.5 text-sm hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
                >
                  Cerrar
                </button>
              )}
            </div>
          </div>
          {vista === 'extra' && extra ? (
            extra.render(week.del)
          ) : (
            <GroupedTable headRows={dayHead} cols={dayCols} rows={week.days} footer={totales('Total semana', week.days, dayCols)} />
          )}
        </section>
      )}
    </div>
  );
}
